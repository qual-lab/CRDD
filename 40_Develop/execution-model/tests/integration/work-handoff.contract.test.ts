/**
 * 新配置候補の取出し・再送・Workspace実行枠を実ファイルで検証する。
 * @responsibility 取出し後に同じAttemptを待機へ戻さず、未確定時は元の実行枠を保全する。
 * @trace PRL-IT-013
 * @level IT
 * @boundary 実ファイルと実Lock。外部Executor実行や清掃完了は対象外。
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { acquireLock } from "@qual-lab/crdd-lock";
import {
  admitWork,
  advanceAuthorizedWorkObjective,
  cancelAuthorizedWorkAttempt,
  endAuthorizedWorkObjective,
  readAuthorizedWorkAttempt,
  redeliverAuthorizedWorkAttempt,
  resumeAuthorizedWorkObjective,
  resumeAuthorizedWorkObjectiveAttempt,
  setAuthorizedWorkObjectivePaused,
} from "../../src/work/admission.ts";
import { publish, readSettledWorkRecord } from "../../src/work/codec.ts";
import {
  deleteAuthorizedWorkDefinition,
  readWorkWriteRecovery,
} from "../../src/work/definition.ts";
import {
  observeWorkHandoffUncertainty,
  prepareAuthorizedWorkHandoff,
} from "../../src/work/handoff.ts";
import { saveWorkHostRecord } from "../../src/work/host-record.ts";
import {
  resumePausedWork,
  setWorkObjectivePaused,
} from "../../src/work/lifecycle.ts";
import {
  finishWorkLock,
  scopeName,
  withWorkScope,
} from "../../src/work/lock.ts";
import {
  advanceWorkObjective,
  readAuthorizedWorkObjectiveContinuation,
  readAuthorizedWorkObjectiveDetail,
  readAuthorizedWorkObjectiveProgress,
  readAuthorizedWorkObjectiveResumeTarget,
  resumeWorkObjective,
} from "../../src/work/objective.ts";
import {
  deleteAuthorizedWorkWorkspace,
  loadObjective,
  loadTask,
  type ObjectiveCoordination,
  observeWorkRecoveryReadLocks,
} from "../../src/work/storage.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

const isolated = "12345678-0000-4000-8000-000000000001";

test("ロックの解放・明示保全・解放未確認を混同しない", (t) => {
  const fixture = createRepositoryTestDirectory("work-lock-finish-");
  t.after(fixture.cleanup);
  for (const mode of ["released", "retained", "unconfirmed"] as const) {
    const name = scopeName("dispatch", mode);
    const target = path.join(fixture.path, name);
    const acquired = acquireLock({
      directory: fixture.path,
      name,
      identity: mode,
    });
    assert.equal(acquired.status, "acquired");
    const before = fs.readFileSync(target);
    const remove = fs.rmSync;
    const failure = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        if (mode === "unconfirmed" && args[0] === target)
          throw new Error("fixture_remove_unconfirmed");
        return remove(...args);
      },
    );
    const result = (() => {
      try {
        return finishWorkLock(
          acquired.lock,
          mode === "retained" ? "retain" : "release",
        );
      } finally {
        failure.mock.restore();
      }
    })();
    assert.equal(acquired.lock.assertLive(), false);
    if (mode === "released") {
      assert.deepEqual(result, { status: "released" });
      assert.equal(fs.existsSync(target), false);
    } else {
      assert.deepEqual(result, {
        status: mode,
        reference: acquired.lock.reference,
      });
      assert.deepEqual(fs.readFileSync(target), before);
    }
  }
});

test("短期処置を一度だけ実行し、競合・処置失敗・解放未確認を区別する", (t) => {
  const fixture = createRepositoryTestDirectory("work-lock-scope-");
  t.after(fixture.cleanup);
  const store = { lockDirectory: fixture.path, binding: "fixture" };
  const name = scopeName("queue", "direct");
  const file = path.join(fixture.path, name);
  const success = withWorkScope(store, name, (assertLive) => {
    assert.equal(assertLive(), true);
    const contended = withWorkScope(store, name, () =>
      assert.fail("混雑時に処置を開始した"),
    );
    assert.equal(contended.acquired, false);
    assert.equal(contended.contended, true);
    return "saved";
  });
  assert.deepEqual(success, {
    acquired: true,
    result: { status: "returned", value: "saved" },
    release: { status: "released" },
  });
  assert.equal(fs.existsSync(file), false);
  const unavailable = withWorkScope(
    { ...store, lockDirectory: path.join(fixture.path, "missing") },
    name,
    () => assert.fail("取得障害時に処置を開始した"),
  );
  assert.equal(unavailable.acquired, false);
  assert.equal(unavailable.contended, false);

  const primary = new Error("fixture_action_failed");
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === file) throw new Error("fixture_remove_failed");
      return remove(...args);
    },
  );
  const uncertain = (() => {
    try {
      return withWorkScope(store, name, () => {
        throw primary;
      });
    } finally {
      fault.mock.restore();
    }
  })();
  assert.equal(uncertain.acquired, true);
  assert.deepEqual(uncertain.result, { status: "threw", error: primary });
  assert.equal(uncertain.release.status, "unconfirmed");
  assert.equal(
    uncertain.release.reference.generation,
    JSON.parse(fs.readFileSync(file, "utf8")).generation,
  );
});

test("確定記録の読取りは不存在と途中保存・読取り不能を区別する", (t) => {
  const fixture = createRepositoryTestDirectory("work-record-observation-");
  t.after(fixture.cleanup);
  const file = path.join(fixture.path, "work.json");
  const pending = `${file}.pending`;
  assert.deepEqual(readSettledWorkRecord(file), { status: "missing" });
  assert.deepEqual(
    readSettledWorkRecord(file, () => false),
    { status: "unconfirmed" },
  );
  fs.writeFileSync(pending, "in progress");
  assert.deepEqual(readSettledWorkRecord(file), { status: "unconfirmed" });
  fs.unlinkSync(pending);
  fs.writeFileSync(file, '{"round":1,"round":2}\n');
  assert.throws(() => readSettledWorkRecord(file), /work_record_ambiguous/u);
  fs.unlinkSync(file);
  const expected = publish(file, null, { round: 1 }, () => true);
  assert.deepEqual(readSettledWorkRecord(file), {
    status: "recorded",
    value: { round: 1 },
    bytes: expected,
  });
  const read = fs.readSync;
  const interrupt = t.mock.method(
    fs,
    "readSync",
    (...args: Parameters<typeof read>) => {
      const count = read(...args);
      fs.writeFileSync(pending, "in progress");
      return count;
    },
  );
  try {
    assert.deepEqual(readSettledWorkRecord(file), { status: "unconfirmed" });
  } finally {
    interrupt.mock.restore();
  }
  assert.deepEqual(fs.readFileSync(file), expected);
  assert.equal(fs.readFileSync(pending, "utf8"), "in progress");
});

test("分割記録は旧容量を超えて保存と再読取りができ、元の版を照合する", (t) => {
  const fixture = createRepositoryTestDirectory("work-record-whole-");
  t.after(fixture.cleanup);
  const file = path.join(fixture.path, "work.json");
  const body = "x".repeat(16 * 1024 * 1024 + 1);
  const initial = publish(file, null, { body, revision: 1 }, () => true);
  const confirmed = readSettledWorkRecord(file);
  assert.equal(confirmed.status, "recorded");
  assert.deepEqual(confirmed.value, { body, revision: 1 });
  const updated = publish(file, initial, { body, revision: 2 }, () => true);
  assert.throws(
    () => publish(file, initial, { body, revision: 3 }, () => true),
    /work_publication_unconfirmed/u,
  );
  assert.throws(() => fs.lstatSync(`${file}.pending`), { code: "ENOENT" });
  assert.ok(fs.readFileSync(file).equals(updated));
});

test("再発行した同名ファイルは作成時刻でなく開いた実体と照合する", async (t) => {
  const fixture = createRepositoryTestDirectory("work-rename-identity-");
  t.after(fixture.cleanup);
  const file = path.join(fixture.path, "record.json");
  fs.writeFileSync(file, "previous");
  fs.unlinkSync(file);
  await delay(60);
  let captured: string | undefined;
  assert.deepEqual(
    publish(
      file,
      null,
      { next: true },
      () => true,
      undefined,
      (identity) => {
        captured = identity;
      },
    ),
    fs.readFileSync(file),
  );
  const committed = fs.lstatSync(file, { bigint: true });
  assert.equal(
    captured,
    `${committed.dev}:${committed.ino}:${committed.birthtimeNs}`,
  );
  fs.unlinkSync(file);

  const rename = fs.renameSync;
  const redirected = path.join(fixture.path, "original-after-rename.json");
  const fault = t.mock.method(
    fs,
    "renameSync",
    (source: fs.PathLike, destination: fs.PathLike) => {
      rename(source, destination);
      if (destination === file) {
        rename(file, redirected);
        fs.writeFileSync(file, fs.readFileSync(redirected), { flag: "wx" });
      }
    },
  );
  captured = undefined;
  try {
    assert.throws(
      () =>
        publish(
          file,
          null,
          { next: true },
          () => true,
          undefined,
          (identity) => {
            captured = identity;
          },
        ),
      /work_publication_unconfirmed/u,
    );
  } finally {
    fault.mock.restore();
  }
  assert.equal(captured, undefined);
  assert.deepEqual(fs.readFileSync(file), fs.readFileSync(redirected));
});

test("Windowsの置換競合は同じ保存だけ一度再試行し、失効・差替えでは止める", {
  skip: process.platform !== "win32",
}, async (t) => {
  for (const mode of [
    "released",
    "held",
    "revoked",
    "current-replaced",
    "pending-replaced",
    "pending-edited",
    "first-write",
    "other-error",
  ] as const) {
    await t.test(mode, (child) => {
      const fixture = createRepositoryTestDirectory("work-rename-");
      child.after(fixture.cleanup);
      const file = path.join(fixture.path, "record.json");
      const pending = `${file}.pending`;
      const before =
        mode === "first-write" ? null : Buffer.from('{"previous":true}');
      if (before) fs.writeFileSync(file, before);
      let descriptor = before ? fs.openSync(file, "r") : undefined;
      const close = () => {
        if (descriptor !== undefined) {
          fs.closeSync(descriptor);
          descriptor = undefined;
        }
      };
      let authorized = true;
      let renames = 0;
      let preparations = 0;
      const rename = fs.renameSync;
      const fault = child.mock.method(
        fs,
        "renameSync",
        (source: fs.PathLike, destination: fs.PathLike) => {
          assert.deepEqual([source, destination], [pending, file]);
          renames++;
          if (mode === "first-write")
            throw Object.assign(new Error("fixture_create_refused"), {
              code: "EPERM",
            });
          try {
            return rename(source, destination);
          } catch (error) {
            assert.equal((error as NodeJS.ErrnoException).code, "EPERM");
            if (mode === "other-error")
              throw Object.assign(new Error("fixture_access"), { code: "EIO" });
            if (mode !== "held") close();
            if (mode === "revoked") authorized = false;
            if (mode === "pending-edited")
              fs.writeFileSync(pending, "edited in place");
            if (mode === "current-replaced" || mode === "pending-replaced") {
              const replaced = mode === "current-replaced" ? file : pending;
              const replacement = path.join(fixture.path, "replacement.json");
              fs.writeFileSync(replacement, fs.readFileSync(replaced));
              rename(replacement, replaced);
            }
            throw error;
          }
        },
      );
      let expected: Buffer | undefined;
      const write = () =>
        publish(
          file,
          before,
          { next: true },
          () => authorized,
          (bytes) => {
            preparations++;
            expected = bytes;
          },
        );
      try {
        if (mode === "released") assert.deepEqual(write(), expected);
        else
          assert.throws(write, {
            code: mode === "other-error" ? "EIO" : "EPERM",
          });
      } finally {
        fault.mock.restore();
        close();
      }
      assert.equal(preparations, 1);
      assert.equal(renames, mode === "released" || mode === "held" ? 2 : 1);
      if (before)
        assert.deepEqual(
          fs.readFileSync(file),
          mode === "released" ? expected : before,
        );
      else assert.equal(fs.existsSync(file), false);
      if (mode === "released") assert.equal(fs.existsSync(pending), false);
      else
        assert.deepEqual(
          fs.readFileSync(pending),
          mode === "pending-edited" ? Buffer.from("edited in place") : expected,
        );
    });
  }
});

function prepareWorkHandoff(
  root: string,
  workspaceId: string,
  expected?: Parameters<typeof prepareAuthorizedWorkHandoff>[2],
) {
  return prepareAuthorizedWorkHandoff(
    {
      root: { directory: root },
      principalId: "test-work-owner",
      revalidate: () => true,
      confirmWorkspace: () => true,
    },
    workspaceId,
    expected,
  );
}
const objective = {
  kind: "objective",
  objectiveId: "objective-a",
  firstTaskId: "first-task",
  attemptId: "first-attempt",
  workspaceId: "direct",
} as const;
const single = {
  kind: "task",
  taskId: "single-task",
  attemptId: "single-attempt",
  workspaceId: "direct",
} as const;
const first = { taskId: objective.firstTaskId, attemptId: objective.attemptId };

/** @trace PRL-IT-013 同じ試行の終端と最終レビューを同じ保存で公開する。 */
test("独立レビューの要約は元の試行の終端にだけ保存し、非承認で完了させない", async (t) => {
  for (const scenario of [
    {
      outcome: "completed",
      review: { decision: "approved", findingCount: 0, roundCount: 0 },
    },
    {
      outcome: "failed",
      review: { decision: "changes_requested", findingCount: 2, roundCount: 3 },
    },
    {
      outcome: "completed",
      review: { decision: "changes_requested", findingCount: 0, roundCount: 0 },
    },
  ] as const) {
    const { root, target } = fixture(t);
    const access = {
      root: { directory: root },
      principalId: "work-editor",
      revalidate: () => true,
    };
    assert.equal(admitWork(root, single).status, "queued");
    const handoff = await prepareWorkHandoff(root, "direct");
    assert.equal(handoff.status, "prepared");
    const read = () =>
      readAuthorizedWorkAttempt(access, single.taskId, single.attemptId);
    const before = read();
    assert.equal(before.status, "available");
    assert.equal(before.value.state, "dispatching");
    assert.ok(!("review" in before.value));
    const outcome = handoff.settle({ cleanup: "confirmed", ...scenario });
    const rejected =
      scenario.outcome === "completed" &&
      scenario.review.decision !== "approved";
    if (rejected) {
      assert.equal(outcome.status, "unconfirmed");
      assert.deepEqual(read(), before);
      assert.ok(fs.existsSync(target("lock", scopeName("dispatch", "direct"))));
    } else {
      assert.equal(outcome.status, "settled");
      assert.deepEqual(read(), {
        status: "available",
        value: {
          taskId: single.taskId,
          attemptId: single.attemptId,
          workspaceId: "direct",
          state: "terminal",
          ...scenario,
        },
      });
      assert.equal(
        fs.existsSync(target("lock", scopeName("dispatch", "direct"))),
        false,
      );
    }
  }
});

test("実行枠が消えた直後に解放結果を失っても、終端済みTaskを先に削除できない", async (t) => {
  const { root, target } = fixture(t);
  assert.equal(admitWork(root, single).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  const dispatch = target("lock", scopeName("dispatch", "direct"));
  const taskFile = target("works", "tasks", `${single.taskId}.json`);
  const access = {
    root: { directory: root },
    principalId: "work-editor",
    revalidate: () => true,
  };
  const remove = fs.rmSync;
  let checkedDuringRelease = false;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      remove(...args);
      if (args[0] !== dispatch) return;
      checkedDuringRelease = true;
      assert.equal(fs.existsSync(dispatch), false);
      const before = fs.readFileSync(taskFile);
      assert.equal(JSON.parse(before.toString()).attempts[0].state, "terminal");
      assert.equal(
        deleteAuthorizedWorkDefinition(access, "task", single.taskId).status,
        "blocked",
      );
      assert.deepEqual(fs.readFileSync(taskFile), before);
      throw Error("fixture_dispatch_release_observation_lost");
    },
  );
  try {
    const result = prepared.settle({
      cleanup: "confirmed",
      outcome: "completed",
    });
    assert.equal(result.status, "unconfirmed");
    assert.ok(checkedDuringRelease);
    assert.ok(result.recoveryId);
    assert.deepEqual(
      readWorkWriteRecovery(
        { ...access, purpose: "recovery" },
        result.recoveryId,
      ),
      {
        status: "recorded",
        lockCount: 1,
        gitIgnoreRecoveryRequired: false,
        attempt: {
          kind: "attempt",
          taskId: single.taskId,
          attemptId: single.attemptId,
          workspaceId: "direct",
        },
      },
    );
    assert.deepEqual(
      deleteAuthorizedWorkDefinition(access, "task", single.taskId),
      { status: "blocked", reason: "definition_in_use" },
    );
    assert.deepEqual(fs.readdirSync(target("lock")), []);
  } finally {
    fault.mock.restore();
  }
});

test("解放と回復保存の両方が不明ならTaskのロックを残す", async (t) => {
  const { root, target } = fixture(t);
  assert.equal(admitWork(root, single).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  const dispatch = target("lock", scopeName("dispatch", "direct"));
  const remove = fs.rmSync;
  const rename = fs.renameSync;
  const release = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      remove(...args);
      if (args[0] === dispatch)
        throw Error("fixture_dispatch_release_observation_lost");
    },
  );
  const recovery = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (
        typeof args[1] === "string" &&
        path.basename(args[1]).startsWith("work-write.")
      )
        throw Error("fixture_recovery_publication_failed");
      rename(...args);
    },
  );
  try {
    const result = prepared.settle({
      cleanup: "confirmed",
      outcome: "completed",
    });
    assert.equal(result.status, "unconfirmed");
    assert.equal(result.recoveryId, undefined);
    assert.deepEqual(fs.readdirSync(target("lock")), [
      scopeName("task", single.taskId),
    ]);
    assert.equal(
      fs.existsSync(target("works", "tasks", `${single.taskId}.json`)),
      true,
    );
  } finally {
    release.mock.restore();
    recovery.mock.restore();
  }
});

test("実行枠とTaskロックの解放がともに未確認なら、両世代を持つ回復を返す", async (t) => {
  const { root, target } = fixture(t);
  assert.equal(admitWork(root, single).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  const dispatch = target("lock", scopeName("dispatch", "direct"));
  const taskLock = target("lock", scopeName("task", single.taskId));
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === taskLock) throw Error("fixture_task_lock_release_failed");
      remove(...args);
      if (args[0] === dispatch)
        throw Error("fixture_dispatch_release_observation_lost");
    },
  );
  try {
    const result = prepared.settle({
      cleanup: "confirmed",
      outcome: "completed",
    });
    assert.equal(result.status, "unconfirmed");
    assert.ok(result.recoveryId);
    assert.deepEqual(
      readWorkWriteRecovery(
        {
          purpose: "recovery",
          root: { directory: root },
          revalidate: () => true,
        },
        result.recoveryId,
      ),
      {
        status: "recorded",
        lockCount: 2,
        gitIgnoreRecoveryRequired: false,
        attempt: {
          kind: "attempt",
          taskId: single.taskId,
          attemptId: single.attemptId,
          workspaceId: "direct",
        },
      },
    );
    assert.equal(fs.existsSync(taskLock), true);
  } finally {
    fault.mock.restore();
  }
});

test("実行枠の解放中に作業先が変わったら終端確定を返さない", async (t) => {
  const { root, target } = fixture(t);
  assert.equal(admitWork(root, single).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  let targetCurrent = true;
  const cleanup = prepared.bindCleanup(() => targetCurrent);
  assert.ok(cleanup);
  const dispatch = target("lock", scopeName("dispatch", "direct"));
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      remove(...args);
      if (args[0] === dispatch) targetCurrent = false;
    },
  );
  try {
    const { result } = cleanup.settleBeforeHost("cancelled");
    assert.equal(result.status, "unconfirmed");
    assert.ok(result.recoveryId);
    assert.equal(targetCurrent, false);
    assert.equal(fs.existsSync(dispatch), false);
  } finally {
    fault.mock.restore();
  }
});

test("対象指定は現在の順番と両IDを変えず、別のTaskやAttemptを取り出さない", async (t) => {
  const { root, target, write } = fixture(t);
  const second = { taskId: "second-task", attemptId: "second-attempt" };
  const head = { taskId: single.taskId, attemptId: single.attemptId };
  write(["works", "tasks", "second-task.json"], {
    id: second.taskId,
    objectiveId: null,
    attempts: [],
  });
  assert.equal(admitWork(root, single).status, "queued");
  assert.equal(admitWork(root, { ...single, ...second }).status, "queued");
  const files = [
    target("works", "tasks", "single-task.json"),
    target("works", "tasks", "second-task.json"),
    target("workspaces", "direct", "queue.json"),
  ];
  const readBytes = () => files.map((file) => fs.readFileSync(file));
  const before = readBytes();
  let boundaryCalls = 0;
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => {
      boundaryCalls++;
      return true;
    },
    confirmWorkspace: () => {
      boundaryCalls++;
      return true;
    },
  };
  for (const expected of [
    { ...head, attemptId: "../invalid" },
    {
      ...head,
      get taskId() {
        boundaryCalls++;
        return second.taskId;
      },
    },
    new Proxy(head, {
      ownKeys() {
        boundaryCalls++;
        return ["taskId", "attemptId"];
      },
    }),
  ]) {
    assert.deepEqual(
      await prepareAuthorizedWorkHandoff(access, "direct", expected),
      {
        status: "blocked",
        reason: "invalid_attempt",
      },
    );
  }
  assert.equal(boundaryCalls, 0);
  assert.deepEqual(readBytes(), before);
  assert.deepEqual(fs.readdirSync(target("lock")), []);
  for (const expected of [
    second,
    { ...head, attemptId: "older-attempt" },
    { ...head, taskId: "SINGLE-TASK" },
  ]) {
    assert.deepEqual(await prepareWorkHandoff(root, "direct", expected), {
      status: "blocked",
      reason: "attempt_not_next",
    });
    assert.deepEqual(readBytes(), before);
    assert.deepEqual(fs.readdirSync(target("lock")), []);
  }
  // Worktree照合中に呼出側の値が変わっても、最初に指定した対象は変えない。
  const changing = { ...second };
  assert.deepEqual(
    await prepareAuthorizedWorkHandoff(
      {
        root: { directory: root },
        principalId: "test-work-owner",
        revalidate: () => true,
        confirmWorkspace: () => {
          Object.assign(changing, head);
          return true;
        },
      },
      "direct",
      changing,
    ),
    { status: "blocked", reason: "attempt_not_next" },
  );
  assert.deepEqual(readBytes(), before);
  const started = await prepareWorkHandoff(root, "direct", head);
  assert.equal(started.status, "prepared");
  assert.deepEqual(started.item, head);
  assert.equal(
    started.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  const following = await prepareWorkHandoff(root, "direct", second);
  assert.equal(following.status, "prepared");
  assert.deepEqual(following.item, second);
  assert.equal(
    following.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
});

/** 待機列に同じIDがあっても、別の作業領域の試行は引き渡さない。 @trace PRL-IT-013 */
test("同じTaskと試行が別WorkspaceのQueueにある場合は実行しない", async (t) => {
  const { root, target, write } = fixture(t);
  const expected = { taskId: single.taskId, attemptId: single.attemptId };
  assert.equal(admitWork(root, single).status, "queued");
  const foreignQueue = ["workspaces", isolated, "queue.json"];
  write(foreignQueue, [expected]);
  const files = [
    target("works", "tasks", "single-task.json"),
    target("workspaces", "direct", "queue.json"),
    target(...foreignQueue),
  ];
  const readFiles = () => files.map((file) => fs.readFileSync(file));
  const before = readFiles();
  const declined = await prepareWorkHandoff(root, isolated, expected);
  assert.equal(declined.status, "unconfirmed");
  assert.equal(declined.item, null);
  assert.deepEqual(readFiles(), before);
  assert.deepEqual(fs.readdirSync(target("lock")), []);
  assert.deepEqual(fs.readdirSync(target("recovery")), []);

  const prepared = await prepareWorkHandoff(root, "direct", expected);
  assert.equal(prepared.status, "prepared");
  assert.deepEqual(prepared.item, expected);
  assert.equal(
    prepared.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.deepEqual(fs.readFileSync(target(...foreignQueue)), before[2]);
});

test("取消は元の試行だけを終端にし、古い要求は新しい試行を取り消さない", async (t) => {
  const { root, read, target: storage } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const { taskId, attemptId, workspaceId } = single;
  const target = { taskId, attemptId, workspaceId };
  assert.equal(admitWork(root, single).status, "queued");
  const observe = () => ({
    task: fs.readFileSync(storage("works", "tasks", `${taskId}.json`)),
    queue: fs.readFileSync(storage("workspaces", workspaceId, "queue.json")),
    recovery: fs.readdirSync(storage("recovery")),
    locks: fs.readdirSync(storage("lock")),
  });
  const beforeMissing = observe();
  assert.deepEqual(readAuthorizedWorkAttempt(access, taskId, "../escape"), {
    status: "blocked",
    reason: "invalid_input",
  });
  assert.deepEqual(
    readAuthorizedWorkAttempt(access, taskId, "not-a-real-attempt"),
    { status: "missing" },
  );
  const queued = readAuthorizedWorkAttempt(access, taskId, attemptId);
  assert.equal(queued.status, "available");
  assert.equal(queued.value.taskId, taskId);
  assert.equal(queued.value.attemptId, attemptId);
  assert.equal(queued.value.workspaceId, workspaceId);
  assert.deepEqual(observe(), beforeMissing);
  assert.deepEqual(
    cancelAuthorizedWorkAttempt(access, {
      ...target,
      attemptId: "not-a-real-attempt",
    }),
    { status: "blocked", reason: "attempt_missing" },
  );
  assert.deepEqual(observe(), beforeMissing);
  const value = (canOfferActions: () => boolean) => {
    const result = readAuthorizedWorkAttempt(
      access,
      taskId,
      attemptId,
      canOfferActions,
    );
    assert.equal(result.status, "available");
    return result.value;
  };
  assert.deepEqual(value(() => true).availableActions, ["cancel"]);
  const managed = readAuthorizedWorkAttempt(
    access,
    taskId,
    attemptId,
    () => true,
    true,
  );
  assert.equal(managed.status, "available");
  assert.deepEqual(managed.value.availableActions, ["cancel", "start"]);
  assert.deepEqual(value(() => false).availableActions, []);
  assert.deepEqual(cancelAuthorizedWorkAttempt(access, target), {
    status: "cancelled",
    taskId,
    attemptId,
  });
  assert.deepEqual(readAuthorizedWorkAttempt(access, taskId, attemptId), {
    status: "available",
    value: { ...target, state: "terminal", outcome: "cancelled" },
  });
  assert.deepEqual(value(() => true).availableActions, []);
  assert.deepEqual(read("workspaces", workspaceId, "queue.json"), []);
  const next = { ...single, attemptId: "next-attempt" };
  assert.equal(admitWork(root, next).status, "queued");
  assert.equal(cancelAuthorizedWorkAttempt(access, target).status, "cancelled");
  assert.deepEqual(read("workspaces", workspaceId, "queue.json"), [
    { taskId, attemptId: next.attemptId },
  ]);
  const running = await prepareWorkHandoff(root, workspaceId);
  assert.equal(running.status, "prepared");
  const nextTarget = { ...target, attemptId: next.attemptId };
  assert.deepEqual(cancelAuthorizedWorkAttempt(access, nextTarget), {
    status: "blocked",
    reason: "attempt_not_cancellable",
  });
  assert.equal(
    running.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  assert.equal(
    cancelAuthorizedWorkAttempt(access, nextTarget).status,
    "cancelled",
  );
  assert.equal((await prepareWorkHandoff(root, workspaceId)).status, "blocked");
});

/** 上位bitを持つ実体IDでも受付・取消・終端の再読を維持する。 @trace PRL-IT-013 */
test("Windowsの上位bit付きIDでも分割保存の開始前取消を再読できる", {
  skip: process.platform !== "win32",
}, async (t) => {
  const { root, read, target } = fixture(t);
  const observed = { lstatSync: 0, fstatSync: 0 };
  for (const name of ["lstatSync", "fstatSync"] as const) {
    const original = fs[name];
    t.mock.method(fs, name, (...args: unknown[]) => {
      const result = Reflect.apply(original, fs, args) as
        | fs.BigIntStats
        | fs.Stats
        | undefined;
      if (
        result &&
        typeof result.ino === "bigint" &&
        (name === "fstatSync" ||
          (typeof args[0] === "string" &&
            args[0].startsWith(`${target()}${path.sep}`)))
      ) {
        result.ino = BigInt.asIntN(64, result.ino | (1n << 63n));
        observed[name]++;
      }
      return result;
    });
  }
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const { taskId, attemptId, workspaceId } = single;
  const item = { taskId, attemptId, workspaceId };
  assert.equal(admitWork(root, single).status, "queued");
  assert.deepEqual(cancelAuthorizedWorkAttempt(access, item), {
    status: "cancelled",
    taskId,
    attemptId,
  });
  assert.deepEqual(readAuthorizedWorkAttempt(access, taskId, attemptId), {
    status: "available",
    value: { ...item, state: "terminal", outcome: "cancelled" },
  });
  assert.equal((await prepareWorkHandoff(root, workspaceId)).status, "blocked");
  assert.deepEqual(read("workspaces", workspaceId, "queue.json"), []);
  assert.deepEqual(fs.readdirSync(target("lock")), []);
  assert.ok(observed.lstatSync > 0 && observed.fstatSync > 0);
});

test("既に引渡し未確定の試行は回復記録と実行枠を残し、別試行や失効後には返さない", async (t) => {
  for (const mode of [
    "exact",
    "different",
    "revoked",
    "objective-exact",
    "objective-standalone",
    "objective-other",
    "objective-later-coordination",
  ] as const) {
    await t.test(mode, async (child) => {
      const { root, target, write } = fixture(child);
      const { taskId, attemptId, workspaceId } = single;
      const exact = { taskId, attemptId };
      const objectiveAttempt = mode.startsWith("objective-");
      const origin =
        mode === "objective-standalone"
          ? ("standalone" as const)
          : objectiveAttempt
            ? {
                objectiveId:
                  mode === "objective-other"
                    ? "objective-b"
                    : objective.objectiveId,
                first:
                  mode === "objective-later-coordination"
                    ? { taskId, attemptId: "later-coordination" }
                    : exact,
              }
            : undefined;
      assert.equal(admitWork(root, single).status, "queued");
      write(["works", "tasks", "single-task.json"], {
        id: taskId,
        objectiveId: objectiveAttempt ? objective.objectiveId : null,
        attempts: [
          {
            id: attemptId,
            ...(objectiveAttempt
              ? { origin: "objective", coordination: exact }
              : { origin: "task" }),
            workspaceId,
            state: "dispatching",
            launchGeneration: "previous-launch",
          },
        ],
      });
      const files = [
        target("works", "tasks", "single-task.json"),
        target("workspaces", workspaceId, "queue.json"),
      ];
      const snapshot = () => files.map((file) => fs.readFileSync(file));
      const before = snapshot();
      let allowed = true;
      const access = {
        root: { directory: root },
        principalId: "test-work-owner",
        revalidate: () => allowed,
        confirmWorkspace: () => true,
      };
      const open = fs.openSync;
      const fault = child.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          const descriptor = open(...args);
          if (mode === "revoked" && args[0] === files[0] && args[1] === "r")
            allowed = false;
          return descriptor;
        },
      );
      const result = await (async () => {
        try {
          return await prepareAuthorizedWorkHandoff(
            access,
            workspaceId,
            mode === "different"
              ? { taskId, attemptId: "another-attempt" }
              : exact,
            origin,
          );
        } finally {
          fault.mock.restore();
        }
      })();
      assert.equal(result.status, "unconfirmed");
      assert.deepEqual(snapshot(), before);
      const lock = scopeName("dispatch", workspaceId);
      assert.deepEqual(fs.readdirSync(target("lock")), [lock]);
      const [recordName] = fs.readdirSync(target("recovery"));
      assert.ok(recordName);
      const savedId = path.basename(recordName, ".json");
      const readRecord = (file: string) =>
        JSON.parse(fs.readFileSync(file, "utf8"));
      assert.equal(
        readRecord(target("recovery", recordName)).locks[0].generation,
        readRecord(target("lock", lock)).generation,
      );
      if (
        mode === "different" ||
        (objectiveAttempt && mode !== "objective-exact")
      ) {
        assert.equal(result.item, null);
        assert.equal(result.reference, null);
        assert.equal(result.recoveryId, undefined);
        assert.equal(observeWorkHandoffUncertainty(access, result), null);
      } else if (mode === "revoked") {
        assert.deepEqual(result, { status: "unconfirmed" });
        assert.equal(observeWorkHandoffUncertainty(access, result), null);
        allowed = true;
        assert.equal(
          observeWorkHandoffUncertainty(
            { ...access, principalId: "other" },
            result,
          ),
          null,
        );
        assert.equal(
          observeWorkHandoffUncertainty(access, result)?.recoveryId,
          savedId,
        );
      } else {
        assert.deepEqual(result.item, exact);
        assert.equal(result.recoveryId, savedId);
      }
      assert.deepEqual(
        readWorkWriteRecovery({ ...access, purpose: "recovery" }, savedId),
        {
          status: "recorded",
          lockCount: 1,
          gitIgnoreRecoveryRequired: false,
          attempt: { kind: "attempt", ...exact, workspaceId },
        },
      );
      assert.deepEqual(await prepareWorkHandoff(root, workspaceId), {
        status: "blocked",
        reason: "workspace_busy",
      });
    });
  }
});

test("不一致後の枠解放が不明なら、元のロック世代を同じ再認可主体だけが確認できる", async (t) => {
  const { root, target } = fixture(t);
  assert.equal(admitWork(root, single).status, "queued");
  const files = [
    target("works", "tasks", "single-task.json"),
    target("workspaces", "direct", "queue.json"),
  ];
  const bytes = () => files.map((file) => fs.readFileSync(file));
  const before = bytes();
  let allowed = true;
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => allowed,
    confirmWorkspace: () => true,
  };
  const remove = fs.rmSync;
  let lockFile: string | undefined;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (
        typeof args[0] === "string" &&
        path.basename(args[0]).startsWith("execution-model.dispatch.")
      ) {
        lockFile = args[0];
        allowed = false;
        throw Error("fixture_dispatch_release_unknown");
      }
      return remove(...args);
    },
  );
  const result = await (async () => {
    try {
      return await prepareAuthorizedWorkHandoff(access, "direct", {
        taskId: single.taskId,
        attemptId: "older-attempt",
      });
    } finally {
      fault.mock.restore();
    }
  })();
  assert.deepEqual(result, { status: "unconfirmed" });
  assert.equal(observeWorkHandoffUncertainty(access, result), null);
  assert.ok(lockFile);
  allowed = true;
  assert.equal(
    observeWorkHandoffUncertainty({ ...access, principalId: "other" }, result),
    null,
  );
  const confirmed = observeWorkHandoffUncertainty(access, result);
  assert.equal(confirmed?.item, null);
  assert.equal(
    confirmed?.reference?.generation,
    JSON.parse(fs.readFileSync(lockFile, "utf8")).generation,
  );
  assert.deepEqual(bytes(), before);
});

test("Queue競合のとき取消済みの試行を起動せず、競合解消後に同じ行だけを除く", async (t) => {
  const { root, target, read } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const { taskId, attemptId, workspaceId } = single;
  const item = { taskId, attemptId };
  const selected = { ...item, workspaceId };
  assert.equal(admitWork(root, single).status, "queued");
  const queue = target("workspaces", workspaceId, "queue.json");
  const name = scopeName("queue", workspaceId);
  const occupied = acquireLock({
    directory: target("lock"),
    name,
    identity: "fixture-queue-owner",
  });
  assert.equal(occupied.status, "acquired");
  try {
    const cancelled = cancelAuthorizedWorkAttempt(access, selected);
    assert.equal(cancelled.status, "unconfirmed");
    assert.equal(cancelled.reason, "queue_unconfirmed");
    assert.ok("recoveryId" in cancelled && cancelled.recoveryId);
    assert.equal("reference" in cancelled, false);
    assert.deepEqual(read("workspaces", workspaceId, "queue.json"), [item]);
    assert.equal(fs.existsSync(`${queue}.pending`), false);
    assert.deepEqual(readAuthorizedWorkAttempt(access, taskId, attemptId), {
      status: "available",
      value: { ...selected, state: "terminal", outcome: "cancelled" },
    });
    assert.equal(occupied.lock.assertLive(), true);
  } finally {
    assert.equal(occupied.lock.release(), true);
  }
  assert.notEqual(
    (await prepareWorkHandoff(root, workspaceId)).status,
    "prepared",
  );
  assert.equal(
    cancelAuthorizedWorkAttempt(access, selected).status,
    "cancelled",
  );
  assert.deepEqual(read("workspaces", workspaceId, "queue.json"), []);
});

test("取消後に待機行列の更新が止まっても、同じ試行を起動せず取消を再照合できる", async (t) => {
  const { root, target, read } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const { taskId, attemptId, workspaceId } = single;
  const selected = { taskId, attemptId, workspaceId };
  assert.equal(admitWork(root, single).status, "queued");
  const queue = target("workspaces", workspaceId, "queue.json");
  const rename = fs.renameSync;
  const fault = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (String(args[1]) === queue)
        throw Error("fixture_cancel_queue_unconfirmed");
      return rename(...args);
    },
  );
  try {
    const result = cancelAuthorizedWorkAttempt(access, selected);
    assert.equal(result.status, "unconfirmed");
    assert.ok("recoveryId" in result && result.recoveryId);
  } finally {
    fault.mock.restore();
  }
  assert.deepEqual(readAuthorizedWorkAttempt(access, taskId, attemptId), {
    status: "available",
    value: { ...selected, state: "terminal", outcome: "cancelled" },
  });
  assert.notEqual(
    (await prepareWorkHandoff(root, workspaceId)).status,
    "prepared",
  );
  // 試験が故障注入で作った途中ファイルだけを退避した前提。
  fs.unlinkSync(`${queue}.pending`);
  assert.equal(
    cancelAuthorizedWorkAttempt(access, selected).status,
    "cancelled",
  );
  assert.deepEqual(read("workspaces", workspaceId, "queue.json"), []);
});

test("選択直後に取消が先に確定したら引渡しを始めず、元の実行枠を解放する", async (t) => {
  const { root, read } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const { taskId, attemptId, workspaceId } = single;
  assert.equal(admitWork(root, single).status, "queued");
  const open = fs.openSync;
  let cancelled: ReturnType<typeof cancelAuthorizedWorkAttempt> | undefined;
  const intercept = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (
        typeof args[0] === "string" &&
        path.basename(args[0]).startsWith("execution-model.task.") &&
        args[1] === "wx+"
      ) {
        intercept.mock.restore();
        cancelled = cancelAuthorizedWorkAttempt(access, {
          taskId,
          attemptId,
          workspaceId,
        });
      }
      return open(...args);
    },
  );
  try {
    assert.deepEqual(await prepareWorkHandoff(root, workspaceId), {
      status: "blocked",
      reason: "attempt_not_next",
    });
    assert.equal(cancelled?.status, "cancelled");
    assert.deepEqual(read("workspaces", workspaceId, "queue.json"), []);
    const next = { ...single, attemptId: "after-cancellation" };
    assert.equal(admitWork(root, next).status, "queued");
    const handoff = await prepareWorkHandoff(root, workspaceId);
    assert.equal(handoff.status, "prepared");
    assert.equal(handoff.item.attemptId, next.attemptId);
    assert.equal(
      handoff.settle({ cleanup: "confirmed", outcome: "completed" }).status,
      "settled",
    );
  } finally {
    intercept.mock.restore();
  }
});

test("単発取消でQueueの解放に失敗したら元ロックの世代を回復記録に残す", (t) => {
  const { root, target, read } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const { taskId, attemptId, workspaceId } = single;
  const selected = { taskId, attemptId, workspaceId };
  assert.equal(admitWork(root, single).status, "queued");
  const remove = fs.rmSync;
  let retained: string | undefined;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      const file = args[0];
      if (
        typeof file === "string" &&
        path.basename(file).startsWith("execution-model.queue.")
      ) {
        retained = file;
        throw Error("fixture_cancel_queue_release_unconfirmed");
      }
      return remove(...args);
    },
  );
  const cancellation = (() => {
    try {
      return cancelAuthorizedWorkAttempt(access, selected);
    } finally {
      fault.mock.restore();
    }
  })();
  assert.equal(cancellation.status, "unconfirmed");
  assert.equal(cancellation.reason, "lock_unconfirmed");
  assert.ok("recoveryId" in cancellation && cancellation.recoveryId);
  assert.ok(retained);
  const lock = JSON.parse(fs.readFileSync(retained, "utf8"));
  const record = JSON.parse(
    fs.readFileSync(
      target("recovery", `${cancellation.recoveryId}.json`),
      "utf8",
    ),
  );
  assert.equal(record.locks.length, 1);
  assert.equal(record.locks[0].name, path.basename(retained));
  assert.equal(record.locks[0].generation, lock.generation);
  assert.deepEqual(read("workspaces", workspaceId, "queue.json"), []);
  fs.unlinkSync(retained);
  assert.equal(
    cancelAuthorizedWorkAttempt(access, selected).status,
    "cancelled",
  );
});
const taskDefinition = {
  instruction: "変更を検証する",
  acceptanceCriteria: ["試験が通る"],
  allowedPaths: ["src/code.ts"],
  readPaths: ["README.md"],
};
const objectiveDefinition = {
  purpose: "品質を維持する",
  acceptanceCriteria: ["回帰が通る"],
};
const advance = {
  objectiveId: objective.objectiveId,
  workspaceId: "direct",
  first,
};

test("認可付き停止は実行中の試行を止めず、継続は元の末尾から進む", async (t) => {
  const { root, read } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  assert.equal(admitWork(root, objective).status, "queued");
  const a = await prepareWorkHandoff(root, "direct");
  assert.equal(a.status, "prepared");
  const firstBefore = read("works", "tasks", "first-task.json");
  assert.deepEqual(
    setAuthorizedWorkObjectivePaused(
      { ...access, revalidate: () => false },
      advance.objectiveId,
      true,
    ),
    { status: "blocked", reason: "not_authorized" },
  );
  const pause = () =>
    setAuthorizedWorkObjectivePaused(access, advance.objectiveId, true);
  const resume = () =>
    setAuthorizedWorkObjectivePaused(access, advance.objectiveId, false);
  const tail = () => readAuthorizedWorkObjectiveContinuation(access, advance);
  assert.deepEqual(tail(), {
    status: "available",
    value: { kind: "in_progress" },
  });
  assert.deepEqual(pause(), {
    status: "saved",
    state: "paused",
    coordination: advance,
  });
  assert.deepEqual(pause(), {
    status: "saved",
    state: "paused",
    coordination: advance,
  });
  assert.deepEqual(read("works", "tasks", "first-task.json"), firstBefore);
  assert.equal(
    a.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.deepEqual(tail(), {
    status: "available",
    value: { kind: "inactive" },
  });
  assert.deepEqual(resume(), {
    status: "saved",
    state: "running",
    coordination: advance,
  });
  const selected = tail();
  assert.equal(selected.status, "available");
  assert.equal(selected.value.kind, "advance");
  assert.deepEqual(selected.value.completion, {
    ...a.item,
    launchGeneration: a.launch.reference.generation,
  });
  const next = advanceAuthorizedWorkObjective(
    access,
    advance,
    selected.value.completion,
  );
  assert.equal(next.status, "queued");
  const item = { taskId: next.taskId, attemptId: next.attemptId };
  assert.deepEqual(tail(), {
    status: "available",
    value: { kind: "deliver", item },
  });
  assert.equal(pause().status, "saved");
  assert.deepEqual(
    resumeAuthorizedWorkObjectiveAttempt(access, advance, item),
    { status: "blocked", reason: "objective_inactive" },
  );
  assert.equal(resume().status, "saved");
  assert.deepEqual(
    resumeAuthorizedWorkObjectiveAttempt(access, advance, item),
    { status: "queued", ...item },
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [item]);
  const b = await prepareWorkHandoff(root, "direct", item);
  assert.equal(b.status, "prepared");
  assert.equal(
    b.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  assert.deepEqual(tail(), {
    status: "available",
    value: { kind: "resume", item },
  });
  assert.deepEqual(
    resumeAuthorizedWorkObjectiveAttempt(access, advance, item),
    { status: "queued", ...item },
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [item]);
});

test("停止の保存後に失効と解放不明が重なっても元のObjectiveの回復参照だけを残す", async (t) => {
  const { root, target, read } = fixture(t);
  let current = true;
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => current,
  };
  assert.equal(admitWork(root, objective).status, "queued");
  const launched = await prepareWorkHandoff(root, "direct");
  assert.equal(launched.status, "prepared");
  const before = read("works", "tasks", "first-task.json");
  const name = scopeName("objective", objective.objectiveId);
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === target("lock", name)) {
        current = false;
        throw Error("objective_pause_release_unconfirmed");
      }
      return remove(...args);
    },
  );
  try {
    assert.deepEqual(
      setAuthorizedWorkObjectivePaused(access, objective.objectiveId, true),
      { status: "unconfirmed" },
    );
  } finally {
    fault.mock.restore();
  }
  assert.deepEqual(read("works", "tasks", "first-task.json"), before);
  const [record, ...others] = fs.readdirSync(target("recovery"));
  assert.ok(record);
  assert.deepEqual(others, []);
  const recoveryAccess = { ...access, purpose: "recovery" };
  const id = record.slice(0, -".json".length);
  assert.deepEqual(readWorkWriteRecovery(recoveryAccess, id), {
    status: "unconfirmed",
  });
  current = true;
  assert.deepEqual(readWorkWriteRecovery(recoveryAccess, id), {
    status: "recorded",
    lockCount: 1,
    gitIgnoreRecoveryRequired: false,
    objectiveControl: {
      kind: "objective-control",
      objectiveId: objective.objectiveId,
      publication: {
        workspaceId: "direct",
        first,
        state: "paused",
        generation: (read("lock", name) as { generation: string }).generation,
      },
    },
  });
  const stored = read("recovery", record) as {
    locks: { name: string; generation: string }[];
  };
  assert.equal(stored.locks[0]?.name, name);
  assert.equal(
    stored.locks[0]?.generation,
    (read("lock", name) as { generation: string }).generation,
  );
});

test("ロック解放後の停止と継続の保存不明を別々の書込みとして追跡する", async (t) => {
  const { root, target, read } = fixture(t);
  let current = true;
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => current,
  };
  assert.equal(admitWork(root, objective).status, "queued");
  const attempt = await prepareWorkHandoff(root, "direct");
  assert.equal(attempt.status, "prepared");
  const name = scopeName("objective", objective.objectiveId);
  const remove = fs.rmSync;
  const generations: string[] = [];
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      const isControl = args[0] === target("lock", name);
      if (isControl)
        generations.push(
          (read("lock", name) as { generation: string }).generation,
        );
      remove(...args);
      if (isControl) current = false;
    },
  );
  try {
    for (const pause of [true, false]) {
      current = true;
      assert.deepEqual(
        setAuthorizedWorkObjectivePaused(access, objective.objectiveId, pause),
        { status: "unconfirmed" },
      );
    }
    current = true;
    assert.deepEqual(
      setAuthorizedWorkObjectivePaused(access, objective.objectiveId, false),
      { status: "blocked", reason: "not_authorized" },
    );
  } finally {
    fault.mock.restore();
  }
  assert.equal(fs.existsSync(target("lock", name)), false);
  const files = fs.readdirSync(target("recovery"));
  assert.equal(files.length, 2);
  current = true;
  const recovered = files.map((file) =>
    readWorkWriteRecovery(
      { ...access, purpose: "recovery" },
      file.slice(0, -".json".length),
    ),
  );
  for (const [index, state] of (["paused", "running"] as const).entries()) {
    assert.ok(
      recovered.some(
        (record) =>
          record.status === "recorded" &&
          record.lockCount === 0 &&
          "objectiveControl" in record &&
          record.objectiveControl?.publication?.state === state &&
          record.objectiveControl.publication.generation === generations[index],
      ),
    );
  }
  assert.equal(
    attempt.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
});

test("Objective進捗は今回の試行を保存から読み、Queueと過去の実行を使わない", async (t) => {
  const { root, target, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const progress = () =>
    readAuthorizedWorkObjectiveProgress(access, objective.objectiveId);
  const actions = (hasExecutionOwner = true) => {
    const result = readAuthorizedWorkObjectiveProgress(
      access,
      objective.objectiveId,
      () => true,
      hasExecutionOwner,
    );
    assert.equal(result.status, "available");
    return result.value.availableActions;
  };
  const summarize = (coordinationState: string, attempt: object | null) => ({
    status: "available",
    value: {
      objectiveId: objective.objectiveId,
      coordinationState,
      workspaceId: coordinationState === "idle" ? null : "direct",
      tasks: [
        { taskId: first.taskId, attempt },
        { taskId: "later-task", attempt: null },
      ],
    },
  });
  write(["works", "tasks", "later-task.json"], {
    id: "later-task",
    objectiveId: objective.objectiveId,
    attempts: [
      {
        id: "old-solo",
        workspaceId: "direct",
        origin: "task",
        state: "terminal",
        launchGeneration: "old-gen",
        outcome: "completed",
      },
    ],
  });
  assert.deepEqual(progress(), summarize("idle", null));
  assert.deepEqual(actions(), []);
  assert.equal(admitWork(root, objective).status, "queued");
  const firstAttempt = { attemptId: first.attemptId };
  assert.deepEqual(
    progress(),
    summarize("waiting", { ...firstAttempt, state: "accepted" }),
  );
  const launched = await prepareWorkHandoff(root, "direct");
  assert.equal(launched.status, "prepared");
  assert.deepEqual(actions(), ["pause"]);
  const queue = target("workspaces", "direct", "queue.json");
  fs.renameSync(queue, `${queue}.retained`);
  try {
    assert.deepEqual(
      progress(),
      summarize("running", { ...firstAttempt, state: "dispatching" }),
    );
  } finally {
    fs.renameSync(`${queue}.retained`, queue);
  }
  assert.equal(
    launched.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.deepEqual(
    progress(),
    summarize("running", {
      ...firstAttempt,
      state: "terminal",
      outcome: "completed",
    }),
  );
  assert.deepEqual(actions(), ["pause", "end", "resume"]);
  assert.deepEqual(actions(false), ["pause", "end"]);
  const detail = readAuthorizedWorkObjectiveDetail(
    access,
    objective.objectiveId,
    () => true,
    () => true,
    true,
  );
  assert.equal(detail.status, "available");
  assert.equal(detail.value.definition.id, objective.objectiveId);
  assert.deepEqual(detail.value.progress?.availableActions, actions());
  fs.writeFileSync(
    `${target("works", "tasks", "later-task.json")}.pending`,
    "unconfirmed",
  );
  assert.deepEqual(progress(), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  const writableDetail = () =>
    readAuthorizedWorkObjectiveDetail(
      access,
      objective.objectiveId,
      () => true,
      () => true,
      true,
    );
  assert.deepEqual(writableDetail(), {
    status: "available",
    value: { ...detail.value, progress: null },
  });
  fs.writeFileSync(
    `${target("works", "objectives", `${objective.objectiveId}.json`)}.pending`,
    "unconfirmed",
  );
  assert.deepEqual(writableDetail(), {
    status: "available",
    value: { ...detail.value, progress: null },
  });
  const readOnlyDetail = readAuthorizedWorkObjectiveDetail(
    access,
    objective.objectiveId,
    () => true,
    () => false,
  );
  assert.equal(readOnlyDetail.status, "available");
  assert.deepEqual(readOnlyDetail.value.definition, detail.value.definition);
  assert.equal(readOnlyDetail.value.progress, null);
  assert.deepEqual(
    readAuthorizedWorkObjectiveDetail(
      access,
      objective.objectiveId,
      () => false,
      () => true,
    ),
    { status: "blocked", reason: "definition_not_permitted" },
  );
  assert.deepEqual(
    readAuthorizedWorkObjectiveProgress(
      { ...access, revalidate: () => false },
      objective.objectiveId,
    ),
    { status: "blocked", reason: "not_authorized" },
  );
  fs.unlinkSync(`${target("works", "tasks", "later-task.json")}.pending`);
  fs.unlinkSync(
    `${target("works", "objectives", `${objective.objectiveId}.json`)}.pending`,
  );
  write(["works", "tasks", `${first.taskId}.json`], {
    id: first.taskId,
    objectiveId: objective.objectiveId,
    attempts: [],
  });
  assert.deepEqual(writableDetail(), {
    status: "available",
    value: { ...detail.value, progress: null },
  });
  const unavailable = { status: "blocked", reason: "storage_unavailable" };
  assert.deepEqual(progress(), unavailable);
  assert.deepEqual(
    readAuthorizedWorkObjectiveContinuation(access, {
      objectiveId: objective.objectiveId,
      workspaceId: "direct",
      first,
    }),
    unavailable,
  );
});

test("Objectiveの明示終了は元の実行を止めず、終了済みの試行と未着手をそのまま残す", async (t) => {
  const { root, target } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const end = () => endAuthorizedWorkObjective(access, objective.objectiveId);
  const actions = (canOfferActions: () => boolean = () => true) => {
    const result = readAuthorizedWorkObjectiveProgress(
      access,
      objective.objectiveId,
      canOfferActions,
    );
    assert.equal(result.status, "available");
    return result.value.availableActions;
  };
  assert.deepEqual(end(), { status: "blocked", reason: "objective_inactive" });
  assert.deepEqual(actions(), []);
  assert.equal(admitWork(root, objective).status, "queued");
  assert.deepEqual(end(), { status: "blocked", reason: "attempt_in_progress" });
  const launch = await prepareWorkHandoff(root, "direct");
  assert.equal(launch.status, "prepared");
  assert.deepEqual(actions(), ["pause"]);
  assert.deepEqual(end(), { status: "blocked", reason: "workspace_busy" });
  assert.equal(launch.launch.assertLive(), true);
  assert.equal(
    setAuthorizedWorkObjectivePaused(access, objective.objectiveId, true)
      .status,
    "saved",
  );
  const whileRunning = readAuthorizedWorkObjectiveResumeTarget(
    access,
    objective.objectiveId,
  );
  assert.equal(whileRunning.status, "available");
  assert.ok(whileRunning.value?.activeOnly);
  const taskBeforeResume = fs.readFileSync(
    target("works", "tasks", `${first.taskId}.json`),
  );
  assert.deepEqual(
    resumeWorkObjective(
      root,
      whileRunning.value.coordination,
      whileRunning.value.previous,
      access.revalidate,
      () => {},
      true,
    ),
    { status: "continued" },
  );
  assert.deepEqual(
    fs.readFileSync(target("works", "tasks", `${first.taskId}.json`)),
    taskBeforeResume,
  );
  assert.equal(launch.launch.assertLive(), true);
  assert.equal(
    launch.settle({ cleanup: "confirmed", outcome: "failed" }).status,
    "settled",
  );
  assert.deepEqual(actions(), ["pause", "end"]);
  assert.deepEqual(
    actions(() => false),
    [],
  );
  const taskFile = target("works", "tasks", `${first.taskId}.json`);
  const queue = target("workspaces", "direct", "queue.json");
  const stopped = fs.readFileSync(taskFile);
  const beforeQueue = fs.readFileSync(queue);
  assert.deepEqual(end(), { status: "ended" });
  assert.deepEqual(end(), { status: "ended" });
  assert.deepEqual(fs.readFileSync(taskFile), stopped);
  assert.deepEqual(fs.readFileSync(queue), beforeQueue);
  assert.deepEqual(
    readAuthorizedWorkObjectiveProgress(access, objective.objectiveId),
    {
      status: "available",
      value: {
        objectiveId: objective.objectiveId,
        coordinationState: "ended",
        workspaceId: "direct",
        tasks: [
          {
            taskId: first.taskId,
            attempt: {
              attemptId: first.attemptId,
              state: "terminal",
              outcome: "failed",
            },
          },
          { taskId: "later-task", attempt: null },
        ],
      },
    },
  );
  assert.deepEqual(fs.readdirSync(target("lock")), []);
});

test("明示終了の出版前に実行枠の解放が不明なら、先頭試行ではなく元のObjectiveを回復対象にする", (t) => {
  const { root, target } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  assert.equal(admitWork(root, objective).status, "queued");
  const paths = [
    target("works", "objectives", `${objective.objectiveId}.json`),
    target("works", "tasks", `${first.taskId}.json`),
    target("workspaces", "direct", "queue.json"),
  ];
  const before = paths.map((file) => fs.readFileSync(file));
  const remove = fs.rmSync;
  let dispatch: string | undefined;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (
        typeof args[0] === "string" &&
        path.basename(args[0]).startsWith("execution-model.dispatch.")
      ) {
        dispatch = args[0];
        throw Error("fixture_dispatch_release_failed");
      }
      return remove(...args);
    },
  );
  try {
    const result = endAuthorizedWorkObjective(access, objective.objectiveId);
    assert.equal(result.status, "unconfirmed");
    assert.ok("recoveryId" in result && result.recoveryId);
    assert.ok(dispatch);
    const recovery = readWorkWriteRecovery(
      { purpose: "recovery", root: access.root, revalidate: () => true },
      result.recoveryId,
    );
    assert.deepEqual(recovery, {
      status: "recorded",
      lockCount: 1,
      gitIgnoreRecoveryRequired: false,
      objectiveControl: {
        kind: "objective-control",
        objectiveId: objective.objectiveId,
        workspaceId: "direct",
      },
    });
    const saved = JSON.parse(
      fs.readFileSync(target("recovery", `${result.recoveryId}.json`), "utf8"),
    );
    const lock = JSON.parse(fs.readFileSync(dispatch, "utf8"));
    assert.deepEqual(
      saved.locks.map((entry: { name: string; generation: string }) => ({
        name: entry.name,
        generation: entry.generation,
      })),
      [{ name: path.basename(dispatch), generation: lock.generation }],
    );
    assert.deepEqual(
      paths.map((file) => fs.readFileSync(file)),
      before,
    );
  } finally {
    fault.mock.restore();
  }
});

test("Objective進捗の解放不明は元のロックを同じ保存先の回復にだけ結び付ける", (t) => {
  const { root, target } = fixture(t);
  const other = fixture(t);
  const lockName = scopeName("objective", objective.objectiveId);
  const pathToLock = target("lock", lockName);
  let authorized = true;
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => authorized,
  };
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === pathToLock) {
        authorized = false;
        throw Error("progress_release_unknown");
      }
      return remove(...args);
    },
  );
  let result: ReturnType<typeof readAuthorizedWorkObjectiveProgress>;
  try {
    result = readAuthorizedWorkObjectiveProgress(access, objective.objectiveId);
  } finally {
    fault.mock.restore();
  }
  assert.deepEqual(result, { status: "blocked", reason: "not_authorized" });
  const recovery = { ...access, purpose: "recovery" };
  assert.equal(observeWorkRecoveryReadLocks(recovery, result), null);
  authorized = true;
  assert.equal(observeWorkRecoveryReadLocks(recovery, { ...result }), null);
  assert.equal(
    observeWorkRecoveryReadLocks(
      { ...recovery, root: { directory: other.root } },
      result,
    ),
    null,
  );
  const evidence = observeWorkRecoveryReadLocks(recovery, result);
  assert.ok(evidence);
  assert.equal(evidence.locks.length, 1);
  assert.equal(evidence.locks[0]?.name, lockName);
  assert.equal(
    evidence.locks[0]?.generation,
    JSON.parse(fs.readFileSync(pathToLock, "utf8")).generation,
  );
});

function advanceFrom(
  root: string,
  prepared: Extract<
    Awaited<ReturnType<typeof prepareWorkHandoff>>,
    { status: "prepared" }
  >,
  coordination: ObjectiveCoordination = advance,
  revalidate = () => true,
) {
  return advanceWorkObjective(
    root,
    coordination,
    {
      ...prepared.item,
      launchGeneration: prepared.launch.reference.generation,
    },
    revalidate,
  );
}

test("調停の終端後に失効したら、最後のAttemptではなく元のObjectiveを回復対象にする", async (t) => {
  for (const retain of [false, true]) {
    await t.test(
      retain ? "三つの排他を保全" : "すべて解放済み",
      async (caseContext) => {
        const { root, target, read } = fixture(caseContext);
        let current = true;
        const access = {
          root: { directory: root },
          principalId: "test-work-owner",
          revalidate: () => current,
        };
        assert.equal(admitWork(root, objective).status, "queued");
        const first = await prepareWorkHandoff(root, "direct");
        assert.equal(first.status, "prepared");
        assert.equal(
          first.settle({ cleanup: "confirmed", outcome: "completed" }).status,
          "settled",
        );
        const next = advanceFrom(root, first);
        assert.equal(next.status, "queued");
        const last = await prepareWorkHandoff(root, "direct");
        assert.equal(last.status, "prepared");
        assert.equal(
          last.settle({ cleanup: "confirmed", outcome: "completed" }).status,
          "settled",
        );
        const completion = {
          ...last.item,
          launchGeneration: last.launch.reference.generation,
        };
        const task = read("works", "tasks", `${last.item.taskId}.json`);
        const queue = read("workspaces", "direct", "queue.json");
        const objectiveLock = scopeName("objective", objective.objectiveId);
        const dispatchLock = scopeName("dispatch", "direct");
        const lockNames = new Set([
          objectiveLock,
          dispatchLock,
          scopeName("workspace-admission", "direct"),
        ]);
        const generations = new Map<string, string>();
        const remove = fs.rmSync;
        const fault = caseContext.mock.method(
          fs,
          "rmSync",
          (...args: Parameters<typeof remove>) => {
            if (
              typeof args[0] === "string" &&
              path.dirname(args[0]) === target("lock")
            ) {
              const name = path.basename(args[0]);
              if (lockNames.has(name)) {
                generations.set(
                  name,
                  (read("lock", name) as { generation: string }).generation,
                );
                if (name === dispatchLock) current = false;
                if (retain) throw new Error("fixture_release_unconfirmed");
              }
            }
            return remove(...args);
          },
        );
        try {
          assert.deepEqual(
            advanceAuthorizedWorkObjective(access, advance, completion),
            { status: "unconfirmed" },
          );
        } finally {
          fault.mock.restore();
        }
        assert.equal(
          (
            read("works", "objectives", `${objective.objectiveId}.json`) as {
              state: string;
            }
          ).state,
          "ended",
        );
        assert.deepEqual(
          read("works", "tasks", `${last.item.taskId}.json`),
          task,
        );
        assert.deepEqual(read("workspaces", "direct", "queue.json"), queue);
        const [file, ...others] = fs.readdirSync(target("recovery"));
        assert.ok(file);
        assert.match(file, /^work-write\./u);
        assert.deepEqual(others, []);
        const id = path.basename(file, ".json");
        const recovery = { ...access, purpose: "recovery" };
        assert.deepEqual(readWorkWriteRecovery(recovery, id), {
          status: "unconfirmed",
        });
        current = true;
        const generation = generations.get(objectiveLock);
        assert.ok(generation);
        assert.deepEqual(readWorkWriteRecovery(recovery, id), {
          status: "recorded",
          lockCount: retain ? 3 : 0,
          gitIgnoreRecoveryRequired: false,
          objectiveControl: {
            kind: "objective-control",
            objectiveId: objective.objectiveId,
            publication: {
              workspaceId: "direct",
              first: advance.first,
              state: "ended",
              generation,
            },
          },
        });
        assert.deepEqual(
          new Set(fs.readdirSync(target("lock"))),
          retain ? lockNames : new Set(),
        );
        if (retain) {
          const record = read("recovery", file) as {
            locks: { name: string; generation: string }[];
          };
          assert.deepEqual(
            new Map(record.locks.map((lock) => [lock.name, lock.generation])),
            generations,
          );
        }
      },
    );
  }
});

test("Objectiveの先頭・後続は単発取消で変更せず元の調停で進める", async (t) => {
  const { root, read } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  assert.equal(admitWork(root, objective).status, "queued");
  const refuse = (item: Readonly<{ taskId: string; attemptId: string }>) => {
    const before = read("works", "objectives", `${objective.objectiveId}.json`);
    const queue = read("workspaces", "direct", "queue.json");
    assert.deepEqual(
      cancelAuthorizedWorkAttempt(access, { ...item, workspaceId: "direct" }),
      { status: "blocked", reason: "attempt_not_cancellable" },
    );
    assert.deepEqual(
      read("works", "objectives", `${objective.objectiveId}.json`),
      before,
    );
    assert.deepEqual(read("workspaces", "direct", "queue.json"), queue);
  };
  refuse(first);
  const started = await prepareWorkHandoff(root, "direct");
  assert.equal(started.status, "prepared");
  assert.equal(
    started.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  const next = advanceFrom(root, started);
  assert.equal(next.status, "queued");
  refuse({ taskId: next.taskId, attemptId: next.attemptId });
  const later = await prepareWorkHandoff(root, "direct");
  assert.equal(later.status, "prepared");
  assert.equal(
    later.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
});

function fixture(t: test.TestContext) {
  const directory = createRepositoryTestDirectory("work-handoff-");
  t.after(directory.cleanup);
  const root = directory.path;
  const target = (...parts: string[]) => path.join(root, ".crdd", ...parts);
  const write = (parts: string[], value: unknown) => {
    const stored =
      parts[0] === "works" && value && typeof value === "object"
        ? {
            definition:
              parts[1] === "tasks" ? taskDefinition : objectiveDefinition,
            ...value,
          }
        : value;
    fs.writeFileSync(target(...parts), `${JSON.stringify(stored, null, 2)}\n`);
  };
  const read = (...parts: string[]): unknown =>
    JSON.parse(fs.readFileSync(target(...parts), "utf8"));
  for (const parts of [
    ["lock"],
    ["recovery"],
    ["works", "objectives"],
    ["works", "tasks"],
    ["workspaces", "direct"],
    ["workspaces", isolated, "worktree"],
  ])
    fs.mkdirSync(target(...parts), { recursive: true });
  for (const workspace of ["direct", isolated])
    write(["workspaces", workspace, "queue.json"], []);
  write(["workspaces", isolated, "workspace.json"], { name: "Isolation" });
  write(["works", "objectives", "objective-a.json"], {
    id: "objective-a",
    taskIds: ["first-task", "later-task"],
    state: "idle",
  });
  for (const [id, objectiveId] of [
    ["first-task", "objective-a"],
    ["later-task", "objective-a"],
    ["single-task", null],
  ])
    write(["works", "tasks", `${id}.json`], { id, objectiveId, attempts: [] });
  return { root, target, read, write };
}

test("Worktreeの確認は実行枠内かつ短期保存ロック外で行い、失効後は引き渡さない", async (t) => {
  const { root, read, target } = fixture(t);
  assert.equal(admitWork(root, single).status, "queued");
  const before = read("works", "tasks", "single-task.json");
  let allowed = true;
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => allowed,
    confirmWorkspace: () => {
      const locked = fs.readdirSync(target("lock"));
      assert.equal(locked.length, 1);
      assert.ok(locked[0]);
      assert.match(locked[0], /^execution-model\.dispatch\./u);
      allowed = false;
      return true;
    },
  };
  assert.deepEqual(await prepareAuthorizedWorkHandoff(access, "direct"), {
    status: "blocked",
    reason: "not_authorized",
  });
  assert.deepEqual(read("works", "tasks", "single-task.json"), before);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [
    { taskId: single.taskId, attemptId: single.attemptId },
  ]);
  assert.deepEqual(fs.readdirSync(target("lock")), []);
  allowed = true;
  const realRename = fs.renameSync;
  const realOpen = fs.openSync;
  let postRevocationLock = false;
  const observeOpen = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof realOpen>) => {
      if (!allowed && args[1] === "wx+" && String(args[0]).endsWith(".lock"))
        postRevocationLock = true;
      return realOpen(...args);
    },
  );
  const fault = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof realRename>) => {
      realRename(...args);
      if (String(args[1]) === target("works", "tasks", "single-task.json"))
        allowed = false;
    },
  );
  const result = await (async () => {
    try {
      return await prepareAuthorizedWorkHandoff(
        { ...access, confirmWorkspace: () => true },
        "direct",
      );
    } finally {
      fault.mock.restore();
      observeOpen.mock.restore();
    }
  })();
  assert.equal(postRevocationLock, false);
  assert.deepEqual(result, { status: "unconfirmed" });
  assert.equal(observeWorkHandoffUncertainty(access, result), null);
  allowed = true;
  assert.equal(
    observeWorkHandoffUncertainty(
      { ...access, principalId: "different-owner" },
      result,
    ),
    null,
  );
  assert.equal(observeWorkHandoffUncertainty(access, { ...result }), null);
  const original = observeWorkHandoffUncertainty(access, result);
  assert.equal(original?.item?.attemptId, single.attemptId);
  assert.ok(original?.reference);
  assert.equal(
    fs.existsSync(
      path.join(original.reference.directory, original.reference.name),
    ),
    true,
  );
  assert.deepEqual(
    await prepareAuthorizedWorkHandoff(
      { ...access, confirmWorkspace: () => true },
      "direct",
    ),
    { status: "blocked", reason: "workspace_busy" },
  );
});

test("プロセス観測中の認可失効と保存先差替えでは実行枠を取得しない", async (t) => {
  for (const cause of ["authorization", "storage"] as const) {
    const { root, read, target } = fixture(t);
    assert.equal(admitWork(root, single).status, "queued");
    const before = read("works", "tasks", "single-task.json");
    const beforeQueue = read("workspaces", "direct", "queue.json");
    const lockDirectory = target("lock");
    const open = fs.openSync;
    let acquired = false;
    let authorized = true;
    const observer = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof open>) => {
        acquired ||=
          args[1] === "wx+" && path.dirname(String(args[0])) === lockDirectory;
        return open(...args);
      },
    );
    try {
      assert.deepEqual(
        await prepareAuthorizedWorkHandoff(
          {
            root: { directory: root },
            principalId: "principal-a",
            revalidate: () => authorized,
            confirmWorkspace: () => assert.fail("引渡しに進まない"),
            captureLaunchProcess: async () => {
              if (cause === "authorization") authorized = false;
              else {
                fs.renameSync(lockDirectory, `${lockDirectory}.previous`);
                fs.mkdirSync(lockDirectory);
              }
              return {
                pid: process.pid,
                host: "a".repeat(64),
                boot: "100",
                started: "120",
              };
            },
          },
          "direct",
        ),
        {
          status: "blocked",
          reason:
            cause === "authorization"
              ? "not_authorized"
              : "storage_unavailable",
        },
      );
      assert.equal(acquired, false);
      assert.deepEqual(read("works", "tasks", "single-task.json"), before);
      assert.deepEqual(read("workspaces", "direct", "queue.json"), beforeQueue);
      assert.deepEqual(fs.readdirSync(lockDirectory), []);
    } finally {
      observer.mock.restore();
    }
  }
});

test("一回の取出しでObjective所有を確定し、遅い再送はQueueに戻さない", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitWork(root, objective).status, "queued");
  assert.equal(admitWork(root, single).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  try {
    assert.deepEqual(prepared.item, first);
    assert.equal(prepared.launch.assertLive(), true);
    assert.deepEqual(read("works", "objectives", "objective-a.json"), {
      definition: objectiveDefinition,
      id: "objective-a",
      taskIds: ["first-task", "later-task"],
      state: "running",
      workspaceId: "direct",
      first,
    });
    assert.deepEqual(read("works", "tasks", "first-task.json"), {
      definition: taskDefinition,
      id: "first-task",
      objectiveId: "objective-a",
      attempts: [
        {
          id: first.attemptId,
          workspaceId: "direct",
          state: "dispatching",
          origin: "objective",
          coordination: first,
          launchGeneration: prepared.launch.reference.generation,
        },
      ],
    });
    assert.deepEqual(admitWork(root, objective), {
      status: "blocked",
      reason: "task_in_use",
    });
    assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
      status: "blocked",
      reason: "workspace_busy",
    });
    assert.deepEqual(read("workspaces", "direct", "queue.json"), [
      {
        taskId: single.taskId,
        attemptId: single.attemptId,
      },
    ]);
  } finally {
    // 試験では外部実行を発行しない。
    assert.equal(
      prepared.settle({ cleanup: "confirmed", outcome: "completed" }).status,
      "settled",
    );
  }
  assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
    status: "blocked",
    reason: "empty",
  });
});

test("今回の依存完了だけで後続Taskを投入し、全件完了後に他の待機項目を実行可能にする", async (t) => {
  const { root, read, write } = fixture(t);
  const laterDefinition = {
    instruction: "後続Task固有の指示",
    acceptanceCriteria: ["後続Task固有の条件"],
    allowedPaths: ["src/later.ts"],
    readPaths: ["docs/later.md"],
  };
  write(["works", "objectives", "objective-a.json"], {
    id: "objective-a",
    taskIds: ["later-task", "first-task"],
    dependencies: [{ taskId: "later-task", requires: "first-task" }],
    state: "idle",
  });
  const prior = {
    id: "previous-attempt",
    workspaceId: "direct",
    origin: "objective",
    coordination: { taskId: "first-task", attemptId: "previous-first-attempt" },
    state: "terminal",
    launchGeneration: "previous-launch",
    outcome: "completed",
  };
  write(["works", "tasks", "later-task.json"], {
    id: "later-task",
    objectiveId: "objective-a",
    definition: laterDefinition,
    attempts: [
      prior,
      {
        ...prior,
        id: "standalone-attempt",
        origin: "task",
        coordination: undefined,
      },
    ],
  });
  assert.deepEqual(
    admitWork(root, { ...objective, firstTaskId: "later-task" }),
    {
      status: "blocked",
      reason: "dependencies_pending",
    },
  );
  assert.equal(admitWork(root, objective).status, "queued");
  assert.equal(admitWork(root, single).status, "queued");
  const start = await prepareWorkHandoff(root, "direct");
  assert.equal(start.status, "prepared");
  assert.deepEqual(start.definition, taskDefinition);
  assert.deepEqual(advanceFrom(root, start), {
    status: "blocked",
    reason: "workspace_busy",
  });
  assert.equal(
    start.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
    status: "blocked",
    reason: "empty",
  });

  const next = advanceFrom(root, start);
  assert.equal(next.status, "queued");
  assert.equal(next.taskId, "later-task");
  assert.notEqual(next.attemptId, prior.id);
  assert.deepEqual(
    await prepareWorkHandoff(root, "direct", {
      taskId: single.taskId,
      attemptId: single.attemptId,
    }),
    {
      status: "blocked",
      reason: "attempt_not_next",
    },
  );
  const successor = await prepareWorkHandoff(root, "direct", {
    taskId: next.taskId,
    attemptId: next.attemptId,
  });
  assert.equal(successor.status, "prepared");
  assert.deepEqual(successor.item, {
    taskId: next.taskId,
    attemptId: next.attemptId,
  });
  assert.deepEqual(successor.definition, laterDefinition);
  assert.ok(Object.isFrozen(successor.definition));
  assert.ok(Object.isFrozen(successor.definition.readPaths));
  assert.equal(
    successor.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.deepEqual(
    advanceFrom(root, start, { ...advance, first: prior.coordination }),
    {
      status: "blocked",
      reason: "objective_inactive",
    },
  );
  assert.deepEqual(advanceFrom(root, start), {
    status: "blocked",
    reason: "stale_completion",
  });
  assert.deepEqual(advanceFrom(root, successor), { status: "ended" });
  assert.deepEqual(advanceFrom(root, successor), { status: "ended" });
  assert.equal(
    Object.hasOwn(
      read("works", "objectives", "objective-a.json") as object,
      "achievement",
    ),
    false,
  );
  const standalone = await prepareWorkHandoff(root, "direct");
  assert.equal(standalone.status, "prepared");
  assert.equal(standalone.item.taskId, single.taskId);
  assert.equal(
    standalone.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
});

test("古い完了や別世代では三つ目を投入せず、直前の完了だけを使う", async (t) => {
  const { root, read, write } = fixture(t);
  write(["works", "objectives", "objective-a.json"], {
    id: "objective-a",
    taskIds: ["first-task", "later-task", "third-task"],
    dependencies: [
      { taskId: "later-task", requires: "first-task" },
      { taskId: "third-task", requires: "later-task" },
    ],
    state: "idle",
  });
  write(["works", "tasks", "third-task.json"], {
    id: "third-task",
    objectiveId: "objective-a",
    attempts: [],
  });
  assert.equal(admitWork(root, objective).status, "queued");
  const a = await prepareWorkHandoff(root, "direct");
  assert.equal(a.status, "prepared");
  assert.equal(
    a.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  const second = advanceFrom(root, a);
  assert.equal(second.status, "queued");
  assert.deepEqual(advanceFrom(root, a), second);
  const b = await prepareWorkHandoff(root, "direct");
  assert.equal(b.status, "prepared");
  assert.equal(
    b.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  const stale = { status: "blocked", reason: "stale_completion" };
  const before = read("works", "tasks", "third-task.json");
  assert.deepEqual(advanceFrom(root, a), stale);
  assert.deepEqual(
    advanceWorkObjective(
      root,
      advance,
      {
        ...b.item,
        launchGeneration: a.launch.reference.generation,
      },
      () => true,
    ),
    stale,
  );
  const authority = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const completed = {
    ...b.item,
    launchGeneration: b.launch.reference.generation,
  };
  assert.deepEqual(
    advanceAuthorizedWorkObjective(
      { ...authority, revalidate: () => false },
      advance,
      completed,
    ),
    { status: "blocked", reason: "not_authorized" },
  );
  assert.deepEqual(read("works", "tasks", "third-task.json"), before);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  const thirdRecord = () =>
    read("works", "tasks", "third-task.json") as { attempts: { id: string }[] };
  const revokeAfterPublication = {
    ...authority,
    revalidate: () => thirdRecord().attempts.length === 0,
  };
  assert.deepEqual(
    advanceAuthorizedWorkObjective(revokeAfterPublication, advance, completed),
    { status: "unconfirmed" },
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  const savedThird = thirdRecord().attempts[0]?.id;
  assert.ok(savedThird);
  const third = advanceAuthorizedWorkObjective(authority, advance, completed);
  assert.equal(third.status, "queued");
  assert.equal(third.taskId, "third-task");
  assert.equal(third.attemptId, savedThird);
  assert.deepEqual(advanceFrom(root, b), third);
  assert.deepEqual(advanceFrom(root, a), stale);
  const c = await prepareWorkHandoff(root, "direct");
  assert.equal(c.status, "prepared");
  assert.equal(
    c.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.deepEqual(advanceFrom(root, c), { status: "ended" });
});

test("調停停止中は後続を選ばず、再開後のQueue競合は同じAttemptだけを再登録する", async (t) => {
  const { root, read, target } = fixture(t);
  assert.equal(admitWork(root, objective).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  setWorkObjectivePaused(root, advance, true);
  assert.equal(
    prepared.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.deepEqual(advanceFrom(root, prepared), {
    status: "blocked",
    reason: "objective_paused",
  });
  setWorkObjectivePaused(root, advance, false);
  const key = createHash("sha256").update("direct").digest("hex");
  const guard = acquireLock({
    directory: target("lock"),
    name: `execution-model.queue.${key}.lock`,
    identity: "work-handoff-test",
  });
  assert.equal(guard.status, "acquired");
  const interrupted = advanceFrom(root, prepared);
  try {
    assert.equal(interrupted.status, "unconfirmed");
    assert.equal(interrupted.reason, "queue_unconfirmed");
    assert.equal(interrupted.item?.taskId, "later-task");
    assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  } finally {
    assert.equal(guard.lock.release(), true);
  }
  assert.ok(interrupted.item);
  setWorkObjectivePaused(root, advance, true);
  const access = {
    root: { directory: root },
    principalId: "principal-a",
    revalidate: () => true,
  };
  assert.deepEqual(
    redeliverAuthorizedWorkAttempt(access, {
      ...interrupted.item,
      workspaceId: "direct",
    }),
    {
      status: "queued",
      ...interrupted.item,
    },
  );
  assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
    status: "blocked",
    reason: "objective_paused",
  });
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [
    interrupted.item,
  ]);
  setWorkObjectivePaused(root, advance, false);
  assert.deepEqual(advanceFrom(root, prepared), {
    status: "queued",
    ...interrupted.item,
  });
  assert.deepEqual(advanceFrom(root, prepared), {
    status: "queued",
    ...interrupted.item,
  });
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [
    interrupted.item,
  ]);
  const later = await prepareWorkHandoff(root, "direct");
  assert.equal(later.status, "prepared");
  assert.equal(
    later.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  const resumeGuard = acquireLock({
    directory: target("lock"),
    name: `execution-model.queue.${key}.lock`,
    identity: "work-handoff-resume-test",
  });
  assert.equal(resumeGuard.status, "acquired");
  const targetAttempt = { ...later.item, workspaceId: "direct" };
  try {
    assert.equal(resumePausedWork(root, targetAttempt).status, "unconfirmed");
  } finally {
    assert.equal(resumeGuard.lock.release(), true);
  }
  const saved = read("works", "tasks", "later-task.json");
  assert.deepEqual(advanceFrom(root, prepared), {
    status: "blocked",
    reason: "stale_completion",
  });
  assert.deepEqual(read("works", "tasks", "later-task.json"), saved);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  assert.deepEqual(resumePausedWork(root, targetAttempt), {
    status: "queued",
    ...later.item,
  });
});

test("Task失敗で後続の投入もObjective所有権の解放もしない", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitWork(root, objective).status, "queued");
  assert.equal(admitWork(root, single).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  assert.equal(
    prepared.settle({ cleanup: "confirmed", outcome: "failed" }).status,
    "settled",
  );
  assert.deepEqual(advanceFrom(root, prepared), {
    status: "blocked",
    reason: "task_unsuccessful",
  });
  assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
    status: "blocked",
    reason: "empty",
  });
  assert.deepEqual(read("works", "tasks", "later-task.json"), {
    definition: taskDefinition,
    id: "later-task",
    objectiveId: "objective-a",
    attempts: [],
  });
});

test("停止中のObjectiveの再開は失敗した同じ末尾から一件だけ採番する", async (t) => {
  const { root, read, target: fileAt } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  assert.equal(admitWork(root, objective).status, "queued");
  const launched = await prepareWorkHandoff(root, "direct");
  assert.equal(launched.status, "prepared");
  assert.equal(
    launched.settle({ cleanup: "confirmed", outcome: "failed" }).status,
    "settled",
  );
  assert.equal(
    setAuthorizedWorkObjectivePaused(access, objective.objectiveId, true)
      .status,
    "saved",
  );
  const target = readAuthorizedWorkObjectiveResumeTarget(
    access,
    objective.objectiveId,
  );
  assert.equal(target.status, "available");
  assert.ok(target.value);
  const { coordination, previous } = target.value;
  const taskFile = fileAt("works", "tasks", `${previous.taskId}.json`);
  const objectiveFile = fileAt(
    "works",
    "objectives",
    `${objective.objectiveId}.json`,
  );
  const failedTask = loadTask(taskFile, previous.taskId).task;
  const beforeObjective = loadObjective(
    objectiveFile,
    objective.objectiveId,
  ).objective;
  const peer = { ...single, workspaceId: isolated };
  assert.equal(admitWork(root, peer).status, "queued");
  const otherQueue = read("workspaces", isolated, "queue.json");
  assert.deepEqual(otherQueue, [
    { taskId: peer.taskId, attemptId: peer.attemptId },
  ]);
  const peerTask = read("works", "tasks", `${peer.taskId}.json`);
  assert.ok(
    failedTask.attempts.some(
      (attempt) =>
        attempt.id === previous.attemptId &&
        attempt.state === "terminal" &&
        attempt.outcome === "failed",
    ),
  );
  const resumed = resumeWorkObjective(
    root,
    coordination,
    previous,
    access.revalidate,
    () => {},
  );
  assert.equal(resumed.status, "queued");
  assert.equal(resumed.taskId, previous.taskId);
  assert.notEqual(resumed.attemptId, previous.attemptId);
  assert.deepEqual(
    resumeWorkObjective(
      root,
      coordination,
      previous,
      access.revalidate,
      () => {},
    ),
    {
      status: "blocked",
      reason: "attempt_not_retryable",
    },
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [
    { taskId: resumed.taskId, attemptId: resumed.attemptId },
  ]);
  const retried = loadTask(taskFile, previous.taskId).task;
  const afterObjective = loadObjective(
    objectiveFile,
    objective.objectiveId,
  ).objective;
  assert.deepEqual(retried.definition, failedTask.definition);
  assert.deepEqual(retried.attempts.slice(0, -1), failedTask.attempts);
  assert.equal(retried.attempts.at(-1)?.id, resumed.attemptId);
  assert.deepEqual(afterObjective.definition, beforeObjective.definition);
  assert.deepEqual(afterObjective.taskIds, beforeObjective.taskIds);
  assert.deepEqual(afterObjective.dependencies, beforeObjective.dependencies);
  assert.deepEqual(read("workspaces", isolated, "queue.json"), otherQueue);
  assert.deepEqual(read("works", "tasks", `${peer.taskId}.json`), peerTask);
  const progress = readAuthorizedWorkObjectiveProgress(
    access,
    objective.objectiveId,
  );
  assert.equal(progress.status, "available");
  assert.equal(progress.value.coordinationState, "running");
  const second = await prepareWorkHandoff(root, "direct");
  assert.equal(second.status, "prepared");
  assert.equal(
    second.settle({ cleanup: "confirmed", outcome: "failed" }).status,
    "settled",
  );
  assert.equal(
    setAuthorizedWorkObjectivePaused(access, objective.objectiveId, true)
      .status,
    "saved",
  );
  const pending = `${fileAt("works", "objectives", `${objective.objectiveId}.json`)}.pending`;
  const open = fs.openSync;
  const fault = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (String(args[0]) === pending && args[1] === "wx")
        throw Error("interrupted before objective publication");
      return open(...args);
    },
  );
  let recoveryId: string | undefined;
  try {
    const interruption = resumeAuthorizedWorkObjective(
      access,
      coordination,
      resumed,
      false,
    );
    assert.equal(interruption.status, "unconfirmed");
    recoveryId =
      "recoveryId" in interruption ? interruption.recoveryId : undefined;
  } finally {
    fault.mock.restore();
  }
  const durable = readAuthorizedWorkObjectiveResumeTarget(
    access,
    objective.objectiveId,
  );
  assert.equal(durable.status, "available");
  assert.ok(durable.value);
  assert.notEqual(durable.value.previous.attemptId, resumed.attemptId);
  assert.ok(recoveryId);
  const observed = readWorkWriteRecovery(
    { ...access, purpose: "recovery" },
    recoveryId,
  );
  assert.equal(observed.status, "recorded");
  assert.deepEqual(observed.attempt, {
    kind: "attempt",
    ...durable.value.previous,
    workspaceId: "direct",
  });
  assert.equal(observed.objectiveControl?.objectiveId, objective.objectiveId);
  assert.equal(observed.objectiveControl?.publication?.state, "running");
  assert.deepEqual(observed.objectiveControl?.publication?.first, first);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  const replay = resumeWorkObjective(
    root,
    durable.value.coordination,
    durable.value.previous,
    access.revalidate,
    () => {},
  );
  assert.deepEqual(replay, { status: "queued", ...durable.value.previous });
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [
    durable.value.previous,
  ]);
});

test("Objectiveの進行復帰後にWorkspace実行枠の解放が不明なら同じ出版とロックを照会できる", async (t) => {
  const { root, target } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  assert.equal(admitWork(root, objective).status, "queued");
  const launched = await prepareWorkHandoff(root, "direct");
  assert.equal(launched.status, "prepared");
  assert.equal(
    launched.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  assert.equal(
    setAuthorizedWorkObjectivePaused(access, objective.objectiveId, true)
      .status,
    "saved",
  );
  const resume = readAuthorizedWorkObjectiveResumeTarget(
    access,
    objective.objectiveId,
  );
  assert.equal(resume.status, "available");
  assert.ok(resume.value);
  const { coordination, previous } = resume.value;
  const removed = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof removed>) => {
      if (String(args[0]) === target("lock", scopeName("dispatch", "direct")))
        throw Error("dispatch release unavailable");
      return removed(...args);
    },
  );
  let result: ReturnType<typeof resumeAuthorizedWorkObjective>;
  try {
    result = resumeAuthorizedWorkObjective(
      access,
      coordination,
      previous,
      false,
    );
  } finally {
    fault.mock.restore();
  }
  assert.equal(result.status, "unconfirmed");
  assert.ok("recoveryId" in result && result.recoveryId);
  const recorded = readWorkWriteRecovery(
    { ...access, purpose: "recovery" },
    result.recoveryId,
  );
  assert.equal(recorded.status, "recorded");
  assert.equal(recorded.lockCount, 1);
  assert.equal(recorded.attempt, undefined);
  assert.equal(recorded.objectiveControl?.publication?.state, "running");
});

test("調停の同じTaskだけを新世代で再試行し、登録未確定でも旧試行から複製しない", async (t) => {
  const { root, target } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const coordination = {
    objectiveId: objective.objectiveId,
    workspaceId: "direct",
    first,
  };
  const retry = (
    previous: typeof first | { taskId: string; attemptId: string },
  ) => resumeAuthorizedWorkObjective(access, coordination, previous, false);
  assert.equal(admitWork(root, objective).status, "queued");
  const failed = await prepareWorkHandoff(root, "direct");
  assert.equal(failed.status, "prepared");
  assert.deepEqual(retry(first), {
    status: "blocked",
    reason: "workspace_busy",
  });
  assert.equal(
    failed.settle({ cleanup: "confirmed", outcome: "failed" }).status,
    "settled",
  );
  assert.equal(
    setAuthorizedWorkObjectivePaused(access, coordination.objectiveId, true)
      .status,
    "saved",
  );
  const queueGuard = acquireLock({
    directory: target("lock"),
    name: scopeName("queue", "direct"),
    identity: "retry-test",
  });
  assert.equal(queueGuard.status, "acquired");
  try {
    assert.equal(retry(first).status, "unconfirmed");
  } finally {
    assert.equal(queueGuard.lock.release(), true);
  }
  const saved = loadTask(
    target("works", "tasks", "first-task.json"),
    first.taskId,
  ).task.attempts;
  assert.equal(saved.length, 2);
  const [original, retried] = saved;
  assert.ok(original && retried);
  assert.equal(original.outcome, "failed");
  assert.deepEqual(retried.predecessor, first);
  const next = { taskId: first.taskId, attemptId: retried.id };
  assert.notEqual(next.attemptId, first.attemptId);
  assert.deepEqual(retry(first), {
    status: "blocked",
    reason: "attempt_not_retryable",
  });
  assert.deepEqual(
    readAuthorizedWorkObjectiveContinuation(access, coordination),
    { status: "available", value: { kind: "deliver", item: next } },
  );
  assert.deepEqual(
    resumeAuthorizedWorkObjectiveAttempt(access, coordination, next),
    { status: "queued", ...next },
  );
  const firstLaunch = await prepareAuthorizedWorkHandoff(
    { ...access, confirmWorkspace: () => true },
    "direct",
    next,
    { ...coordination, firstLaunch: true },
  );
  assert.equal(firstLaunch.status, "prepared");
  assert.equal(
    firstLaunch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  assert.deepEqual(
    resumeAuthorizedWorkObjectiveAttempt(access, coordination, next),
    { status: "queued", ...next },
  );
  assert.deepEqual(
    await prepareAuthorizedWorkHandoff(
      { ...access, confirmWorkspace: () => true },
      "direct",
      next,
      { ...coordination, firstLaunch: true },
    ),
    { status: "blocked", reason: "attempt_not_next" },
  );
  const recovered = await prepareWorkHandoff(root, "direct", next);
  assert.equal(recovered.status, "prepared");
  assert.equal(
    recovered.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.deepEqual(retry(next), { status: "continued" });
  assert.deepEqual(advanceFrom(root, failed), {
    status: "blocked",
    reason: "stale_completion",
  });
  const following = advanceFrom(root, recovered);
  assert.equal(following.status, "queued");
  assert.equal(following.taskId, "later-task");
  let current: { taskId: string; attemptId: string } = {
    taskId: following.taskId,
    attemptId: following.attemptId,
  };
  for (const outcome of ["cancelled", "failed"] as const) {
    const prepared = await prepareWorkHandoff(root, "direct", current);
    assert.equal(prepared.status, "prepared");
    assert.equal(
      prepared.settle({ cleanup: "confirmed", outcome }).status,
      "settled",
    );
    const queued = retry(current);
    assert.equal(queued.status, "queued");
    assert.equal(queued.taskId, current.taskId);
    assert.notEqual(queued.attemptId, current.attemptId);
    assert.deepEqual(retry(current), {
      status: "blocked",
      reason: "attempt_not_retryable",
    });
    current = { taskId: queued.taskId, attemptId: queued.attemptId };
  }
  const last = await prepareWorkHandoff(root, "direct", current);
  assert.equal(last.status, "prepared");
  assert.equal(
    last.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.deepEqual(advanceFrom(root, last), { status: "ended" });
  const state = loadObjective(
    target("works", "objectives", "objective-a.json"),
    coordination.objectiveId,
  ).objective;
  assert.equal(state.state, "ended");
  assert.deepEqual(state.first, first);
  assert.deepEqual(
    loadTask(
      target("works", "tasks", "later-task.json"),
      "later-task",
    ).task.attempts.map(({ outcome }) => outcome),
    ["cancelled", "failed", "completed"],
  );
});

test("再試行の搬送後に解放できなかった三つの元ロックを回復照会で読み戻す", async (t) => {
  const { root, target, read } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const coordination = {
    objectiveId: objective.objectiveId,
    workspaceId: "direct",
    first,
  };
  assert.equal(admitWork(root, objective).status, "queued");
  const failed = await prepareWorkHandoff(root, "direct");
  assert.equal(failed.status, "prepared");
  assert.equal(
    failed.settle({ cleanup: "confirmed", outcome: "failed" }).status,
    "settled",
  );
  const names = [
    scopeName("dispatch", "direct"),
    scopeName("workspace-admission", "direct"),
    scopeName("queue", "direct"),
  ];
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (names.some((name) => args[0] === target("lock", name)))
        throw Error("fixture_retry_release_unconfirmed");
      return remove(...args);
    },
  );
  try {
    const result = resumeAuthorizedWorkObjective(
      access,
      coordination,
      first,
      false,
    );
    assert.equal(result.status, "unconfirmed");
    assert.ok("recoveryId" in result && result.recoveryId);
    const saved = loadTask(
      target("works", "tasks", "first-task.json"),
      first.taskId,
    ).task.attempts.at(-1);
    assert.ok(saved);
    assert.notEqual(saved.id, first.attemptId);
    assert.deepEqual(
      readWorkWriteRecovery(
        { ...access, purpose: "recovery" },
        result.recoveryId,
      ),
      {
        status: "recorded",
        lockCount: 3,
        gitIgnoreRecoveryRequired: false,
        attempt: {
          kind: "attempt",
          taskId: first.taskId,
          attemptId: saved.id,
          workspaceId: "direct",
        },
      },
    );
    const record = read("recovery", `${result.recoveryId}.json`) as {
      locks: { name: string; generation: string }[];
    };
    assert.deepEqual(record.locks.map(({ name }) => name).sort(), names.sort());
    for (const { name, generation } of record.locks) {
      assert.equal(
        (read("lock", name) as { generation: string }).generation,
        generation,
      );
    }
  } finally {
    fault.mock.restore();
  }
});

test("調停の再試行は分岐・配列逆転・正常完了後の同じTask再登場を進捗として扱わない", async (t) => {
  const { root, write, target } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const scope = {
    objectiveId: objective.objectiveId,
    workspaceId: "direct",
    first,
  };
  const file = ["works", "tasks", "first-task.json"];
  assert.equal(admitWork(root, objective).status, "queued");
  const failed = await prepareWorkHandoff(root, "direct");
  assert.equal(failed.status, "prepared");
  assert.equal(
    failed.settle({ cleanup: "confirmed", outcome: "failed" }).status,
    "settled",
  );
  const next = resumeAuthorizedWorkObjective(access, scope, first, false);
  assert.equal(next.status, "queued");
  const saved = loadTask(target(...file), first.taskId).task;
  const [original, retried] = saved.attempts;
  assert.ok(original && retried);
  for (const attempts of [
    [original, retried, { ...retried, id: "forked-attempt" }],
    [retried, original],
    [{ ...original, outcome: "completed" }, retried],
    [
      original,
      {
        ...retried,
        predecessor: { ...first, taskId: first.taskId.toUpperCase() },
      },
    ],
  ]) {
    write(file, { ...saved, attempts });
    assert.deepEqual(readAuthorizedWorkObjectiveContinuation(access, scope), {
      status: "blocked",
      reason: "storage_unavailable",
    });
    assert.deepEqual(
      readAuthorizedWorkObjectiveProgress(access, scope.objectiveId),
      { status: "blocked", reason: "storage_unavailable" },
    );
  }
});

test("Graph外の依存を受付で確認し、同じWorkspaceの依存先を妨げない", async (t) => {
  const { root, write } = fixture(t);
  write(["works", "objectives", "objective-a.json"], {
    id: "objective-a",
    taskIds: ["first-task", "later-task"],
    dependencies: [{ taskId: "later-task", requires: "single-task" }],
    state: "idle",
  });
  assert.equal(admitWork(root, single).status, "queued");
  assert.deepEqual(admitWork(root, objective), {
    status: "blocked",
    reason: "dependencies_pending",
  });
  const dependency = await prepareWorkHandoff(root, "direct");
  assert.equal(dependency.status, "prepared");
  assert.equal(dependency.item.taskId, single.taskId);
  assert.equal(
    dependency.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.equal(admitWork(root, objective).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  assert.equal(
    prepared.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.equal(
    admitWork(root, { ...single, attemptId: "new-external-attempt" }).status,
    "queued",
  );
  assert.equal(advanceFrom(root, prepared).status, "queued");
  const next = await prepareWorkHandoff(root, "direct");
  assert.equal(next.status, "prepared");
  assert.equal(next.item.taskId, "later-task");
  assert.equal(
    next.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
});

test("前回調停から遅れた停止・再開は同じWorkspaceで始めた次の調停を変更しない", async (t) => {
  const { root, write } = fixture(t);
  write(["works", "objectives", "objective-a.json"], {
    id: "objective-a",
    taskIds: ["first-task"],
    state: "idle",
  });
  assert.equal(admitWork(root, objective).status, "queued");
  const start = await prepareWorkHandoff(root, "direct");
  assert.equal(start.status, "prepared");
  assert.equal(
    start.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.equal(advanceFrom(root, start).status, "ended");
  assert.equal(
    admitWork(root, { ...objective, attemptId: "second-round" }).status,
    "queued",
  );
  const next = await prepareWorkHandoff(root, "direct");
  assert.equal(next.status, "prepared");
  const second = { ...advance, first: next.item };
  for (const pause of [true, false]) {
    assert.deepEqual(setWorkObjectivePaused(root, advance, pause), {
      status: "blocked",
      reason: "objective_not_owner",
    });
    assert.deepEqual(setWorkObjectivePaused(root, second, pause), {
      status: "saved",
      state: pause ? "paused" : "running",
    });
  }
  assert.equal(
    next.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
});

test("受付と取出しの解放不明は元の短期ロック参照を失わない", async (t) => {
  for (const operation of ["admit", "claim", "dequeue"] as const) {
    const { root, target } = fixture(t);
    if (operation !== "admit")
      assert.equal(admitWork(root, objective).status, "queued");
    else
      fs.writeFileSync(
        target("works", "tasks", "first-task.json.pending"),
        "partial",
      );
    const prefix =
      operation === "dequeue"
        ? "execution-model.queue."
        : "execution-model.objective.";
    const rm = fs.rmSync;
    fs.rmSync = ((...args: Parameters<typeof fs.rmSync>) => {
      if (
        typeof args[0] === "string" &&
        path.dirname(args[0]) === target("lock") &&
        path.basename(args[0]).startsWith(prefix)
      )
        throw new Error("test_release_unconfirmed");
      return rm(...args);
    }) as typeof fs.rmSync;
    try {
      const result =
        operation === "admit"
          ? admitWork(root, objective)
          : await prepareWorkHandoff(root, "direct");
      assert.equal(result.status, "unconfirmed");
      const reference =
        "shortLockReference" in result
          ? result.shortLockReference
          : result.reference;
      assert.ok(reference);
      assert.ok(reference.name.startsWith(prefix));
      assert.ok(reference.generation);
      assert.equal(
        fs.existsSync(path.join(reference.directory, reference.name)),
        true,
      );
      if (operation !== "admit")
        assert.ok(
          result.reference?.name.startsWith("execution-model.dispatch."),
        );
    } finally {
      fs.rmSync = rm;
    }
  }
});

test("Queueロック取得直前まで進んだ受付再送を、先行した取出しが追い越しても再登録しない", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitWork(root, objective).status, "queued");
  const open = fs.openSync;
  let prepared: ReturnType<typeof prepareWorkHandoff> | undefined;
  fs.openSync = ((...args: Parameters<typeof fs.openSync>) => {
    if (
      !prepared &&
      typeof args[0] === "string" &&
      path.basename(args[0]).startsWith("execution-model.queue.") &&
      args[1] === "wx+"
    ) {
      fs.openSync = open;
      prepared = prepareWorkHandoff(root, "direct");
    }
    return open(...args);
  }) as typeof fs.openSync;
  try {
    assert.deepEqual(admitWork(root, objective), {
      status: "blocked",
      reason: "task_in_use",
    });
    assert.equal((await prepared)?.status, "prepared");
    assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  } finally {
    fs.openSync = open;
    const launch = await prepared;
    if (launch?.status === "prepared")
      assert.equal(
        launch.settle({ cleanup: "confirmed", outcome: "completed" }).status,
        "settled",
      );
  }
});

test("Queue除去できない場合は実行枠と元Attemptを保全し、別Workspaceは続けられる", async (t) => {
  const { root, target, read, write } = fixture(t);
  assert.equal(admitWork(root, objective).status, "queued");
  const row = { attemptId: first.attemptId, taskId: first.taskId };
  write(["workspaces", "direct", "queue.json"], [row]);
  const key = createHash("sha256").update("direct").digest("hex");
  const guard = acquireLock({
    directory: target("lock"),
    name: `execution-model.queue.${key}.lock`,
    identity: "work-handoff-test",
  });
  assert.equal(guard.status, "acquired");
  try {
    const failed = await prepareWorkHandoff(root, "direct");
    assert.equal(failed.status, "unconfirmed");
    assert.deepEqual(failed.item, first);
    assert.ok(failed.reference);
    assert.ok(failed.recoveryId);
    const saved = JSON.parse(
      fs.readFileSync(target("recovery", `${failed.recoveryId}.json`), "utf8"),
    );
    assert.equal(saved.locks[0].generation, failed.reference.generation);
    assert.deepEqual(
      readWorkWriteRecovery(
        {
          root: { directory: root },
          purpose: "recovery",
          revalidate: () => true,
        },
        failed.recoveryId,
      ),
      {
        status: "recorded",
        lockCount: 1,
        gitIgnoreRecoveryRequired: false,
        attempt: { kind: "attempt", ...first, workspaceId: "direct" },
      },
    );
    assert.equal(
      fs.existsSync(
        path.join(failed.reference.directory, failed.reference.name),
      ),
      true,
    );
    assert.deepEqual(read("workspaces", "direct", "queue.json"), [first]);
    assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
      status: "blocked",
      reason: "workspace_busy",
    });
    assert.equal(
      admitWork(root, { ...single, workspaceId: isolated }).status,
      "queued",
    );
    const other = await prepareWorkHandoff(root, isolated);
    assert.equal(other.status, "prepared");
    assert.equal(
      other.settle({ cleanup: "confirmed", outcome: "completed" }).status,
      "settled",
    );
    // 片方の処置不明は別Workspaceの待機項目を作り直さない。
    assert.deepEqual(read("workspaces", isolated, "queue.json"), []);
    assert.deepEqual(read("workspaces", "direct", "queue.json"), [first]);
    assert.equal(guard.lock.assertLive(), true);
  } finally {
    assert.equal(guard.lock.release(), true);
  }
  // 保全された取出しは、Queue側の短期ロックを解放しただけでは再発行しない。
  assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
    status: "blocked",
    reason: "workspace_busy",
  });
});

test("一時的なQueue競合は短期ロックを持たず同じ実行枠で待ち直す", async (t) => {
  const { root, target, read } = fixture(t);
  assert.equal(admitWork(root, single).status, "queued");
  const locks = target("lock");
  const queueName = scopeName("queue", "direct");
  const dispatchName = scopeName("dispatch", "direct");
  const guard = acquireLock({
    directory: locks,
    name: queueName,
    identity: "fixture-contender",
  });
  assert.equal(guard.status, "acquired");
  const pending = prepareWorkHandoff(root, "direct");
  let generation: string;
  try {
    assert.deepEqual(
      fs.readdirSync(locks).sort(),
      [dispatchName, queueName].sort(),
    );
    assert.deepEqual(read("workspaces", "direct", "queue.json"), [
      { taskId: single.taskId, attemptId: single.attemptId },
    ]);
    generation = JSON.parse(
      fs.readFileSync(target("lock", dispatchName), "utf8"),
    ).generation;
    assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
      status: "blocked",
      reason: "workspace_busy",
    });
  } finally {
    assert.equal(guard.lock.release(), true);
  }
  const prepared = await pending;
  assert.equal(prepared.status, "prepared");
  assert.equal(prepared.launch.reference.generation, generation);
  assert.deepEqual(prepared.item, {
    taskId: single.taskId,
    attemptId: single.attemptId,
  });
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  assert.deepEqual(fs.readdirSync(target("recovery")), []);
  assert.equal(
    prepared.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.deepEqual(fs.readdirSync(locks), []);
});

test("Queue待機中の失効は再取得せず、同じ試行の回復記録だけを保全する", async (t) => {
  const { root, target, read } = fixture(t);
  assert.equal(admitWork(root, single).status, "queued");
  const queueName = scopeName("queue", "direct");
  const guard = acquireLock({
    directory: target("lock"),
    name: queueName,
    identity: "fixture-contender",
  });
  assert.equal(guard.status, "acquired");
  let allowed = true;
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => allowed,
    confirmWorkspace: () => true,
  };
  const pending = prepareAuthorizedWorkHandoff(access, "direct");
  try {
    allowed = false;
    assert.deepEqual(await pending, { status: "unconfirmed" });
  } finally {
    assert.equal(guard.lock.release(), true);
  }
  const [name] = fs.readdirSync(target("recovery"));
  assert.ok(name);
  assert.deepEqual(
    readWorkWriteRecovery(
      { purpose: "recovery", root: access.root, revalidate: () => true },
      path.basename(name, ".json"),
    ),
    {
      status: "recorded",
      lockCount: 1,
      gitIgnoreRecoveryRequired: false,
      attempt: {
        kind: "attempt",
        taskId: single.taskId,
        attemptId: single.attemptId,
        workspaceId: "direct",
      },
    },
  );
  assert.equal(
    (read("workspaces", "direct", "queue.json") as unknown[]).length,
    1,
  );
});

/** Objectiveの引渡しはロック待ちの失効を成功に変えず、元の試行だけを回復に結ぶ。 @trace PRL-IT-013 */
test("Objectiveの引渡しがQueue待機中に失効しても元の試行と回復を保全する", async (t) => {
  const { root, target, read } = fixture(t);
  assert.equal(admitWork(root, objective).status, "queued");
  const guard = acquireLock({
    directory: target("lock"),
    name: scopeName("queue", "direct"),
    identity: "objective-queue-contender",
  });
  assert.equal(guard.status, "acquired");
  const objectiveFile = target(
    "works",
    "objectives",
    `${objective.objectiveId}.json`,
  );
  let allowed = true;
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => allowed,
    confirmWorkspace: () => true,
  };
  const pending = prepareAuthorizedWorkHandoff(access, "direct", first, {
    objectiveId: objective.objectiveId,
    first,
    firstLaunch: true,
  });
  const committedObjective = fs.readFileSync(objectiveFile);
  assert.equal(
    JSON.parse(committedObjective.toString("utf8")).state,
    "running",
  );
  try {
    allowed = false;
    assert.deepEqual(await pending, { status: "unconfirmed" });
  } finally {
    assert.equal(guard.lock.release(), true);
  }
  const names = fs.readdirSync(target("recovery"));
  assert.equal(names.length, 1);
  const [name] = names;
  assert.ok(name);
  assert.deepEqual(
    readWorkWriteRecovery(
      { purpose: "recovery", root: access.root, revalidate: () => true },
      path.basename(name, ".json"),
    ),
    {
      status: "recorded",
      lockCount: 1,
      gitIgnoreRecoveryRequired: false,
      attempt: { kind: "attempt", ...first, workspaceId: "direct" },
    },
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [first]);
  assert.deepEqual(fs.readFileSync(objectiveFile), committedObjective);
});

test("別Objectiveを同じWorkspaceへ受け付けても一時停止中の所有者を追い越さない", async (t) => {
  const { root, read, write } = fixture(t);
  write(["works", "objectives", "objective-b.json"], {
    id: "objective-b",
    taskIds: ["second-task"],
    state: "idle",
  });
  write(["works", "tasks", "second-task.json"], {
    id: "second-task",
    objectiveId: "objective-b",
    attempts: [],
  });
  const second = {
    ...objective,
    objectiveId: "objective-b",
    firstTaskId: "second-task",
    attemptId: "second-attempt",
  };
  assert.equal(admitWork(root, objective).status, "queued");
  assert.equal(admitWork(root, second).status, "queued");
  const observeSecond = () => ({
    objective: read("works", "objectives", "objective-b.json"),
    task: read("works", "tasks", "second-task.json"),
  });
  const secondBefore = observeSecond();
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  assert.deepEqual(prepared.item, first);
  assert.equal(
    prepared.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.deepEqual(observeSecond(), secondBefore);
  write(["works", "objectives", "objective-a.json"], {
    id: "objective-a",
    taskIds: ["first-task", "later-task"],
    state: "paused",
    workspaceId: "direct",
    first,
  });
  assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
    status: "blocked",
    reason: "objective_paused",
  });
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [
    {
      taskId: second.firstTaskId,
      attemptId: second.attemptId,
    },
  ]);
});

test("所属するTaskを単発で取り出してもObjective所有は開始しない", async (t) => {
  const { root, read } = fixture(t);
  const before = read("works", "objectives", "objective-a.json");
  assert.equal(
    admitWork(root, { ...single, taskId: "later-task" }).status,
    "queued",
  );
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  try {
    assert.deepEqual(read("works", "objectives", "objective-a.json"), before);
  } finally {
    assert.equal(
      prepared.settle({ cleanup: "confirmed", outcome: "completed" }).status,
      "settled",
    );
  }
});

test("別Objectiveの読取り中の置換は出版前に止まり、Workspace実行枠を残さない", async (t) => {
  const { root, target, read, write } = fixture(t);
  assert.equal(admitWork(root, objective).status, "queued");
  const other = { id: "objective-b", taskIds: ["other-task"], state: "idle" };
  write(["works", "objectives", "objective-b.json"], other);
  write(["changed-objective.json"], {
    ...other,
    definition: { ...objectiveDefinition, purpose: "別の定義" },
  });
  const open = fs.openSync;
  let replaced = false;
  fs.openSync = ((...args: Parameters<typeof fs.openSync>) => {
    if (
      args[0] === target("works", "objectives", "objective-b.json") &&
      args[1] === "r"
    ) {
      fs.openSync = open;
      fs.renameSync(target("changed-objective.json"), args[0]);
      replaced = true;
    }
    return open(...args);
  }) as typeof fs.openSync;
  try {
    assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
      status: "unconfirmed",
      workspaceId: "direct",
      item: null,
      reference: null,
    });
  } finally {
    fs.openSync = open;
  }
  assert.equal(replaced, true);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [first]);
  const retry = await prepareWorkHandoff(root, "direct");
  assert.equal(retry.status, "prepared");
  assert.equal(
    retry.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
});

test("所有権が同じWorkspaceか不明な途中記録なら取出しを止める", async (t) => {
  const { root, read, write } = fixture(t);
  const parts = ["works", "objectives", "objective-b.json.pending"];
  const pending = {
    definition: objectiveDefinition,
    id: "objective-b",
    taskIds: ["other-task"],
    state: "running",
    workspaceId: "direct",
    first: { taskId: "other-task", attemptId: "other-attempt" },
  };
  assert.equal(admitWork(root, objective).status, "queued");
  for (const value of [pending, { ...pending, workspaceId: null }]) {
    write(parts, value);
    assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
      status: "unconfirmed",
      workspaceId: "direct",
      item: null,
      reference: null,
    });
    assert.deepEqual(read("workspaces", "direct", "queue.json"), [first]);
    assert.deepEqual(read(...parts), value);
  }
  write(parts, { ...pending, workspaceId: isolated });
  write(["works", "objectives", "draft-objective.json.pending"], {
    id: "draft-objective",
    taskIds: [],
    state: "idle",
  });
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  assert.equal(
    prepared.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
});

test("Isolationの退役は無関係な途中定義を残し、対象に結び付く途中受付で止まる", (t) => {
  const { root, target, write } = fixture(t);
  write(["workspaces", isolated, "workspace.json"], { name: "Isolation" });
  const file = ["works", "tasks", "draft-task.json.pending"];
  const draft = { id: "draft-task", objectiveId: null, attempts: [] };
  write(file, draft);
  const bytes = fs.readFileSync(target(...file));
  let preparations = 0;
  const discard = () =>
    deleteAuthorizedWorkWorkspace(
      root,
      isolated,
      () => true,
      () => {
        preparations++;
        return { status: "blocked", reason: "fixture_prepared" };
      },
    );
  assert.deepEqual(discard(), {
    status: "completed",
    value: { status: "blocked", reason: "fixture_prepared" },
  });
  assert.equal(preparations, 1);
  assert.deepEqual(fs.readFileSync(target(...file)), bytes);
  write(file, {
    ...draft,
    attempts: [
      {
        id: "pending-attempt",
        origin: "task",
        workspaceId: isolated,
        state: "accepted",
      },
    ],
  });
  assert.equal(discard().status, "unconfirmed");
  assert.equal(preparations, 1);
  assert.ok(fs.existsSync(target("workspaces", isolated, "worktree")));
});

test("同じWorkspaceの破棄を表示名記録のフラグから再開する", (t) => {
  const { root, target, read, write } = fixture(t);
  const metadata = ["workspaces", isolated, "workspace.json"];
  write(metadata, { name: "Isolation" });
  const completed = {
    status: "completed",
    effectIssued: false,
    worktreeRemoved: true,
    branchRemoved: true,
  } as const;
  const interrupted = deleteAuthorizedWorkWorkspace(
    root,
    isolated,
    () => true,
    (phase) => ({
      status: "ready",
      remove: () => {
        assert.equal(phase, "initial");
        assert.deepEqual(read(...metadata), {
          name: "Isolation",
          deleting: true,
        });
        fs.rmdirSync(target("workspaces", isolated, "worktree"));
        throw Error("interrupted after Git removal");
      },
    }),
  );
  assert.equal(interrupted.status, "unconfirmed");
  assert.deepEqual(read(...metadata), { name: "Isolation", deleting: true });
  assert.deepEqual(fs.readdirSync(target("recovery")), []);
  const resumed = deleteAuthorizedWorkWorkspace(
    root,
    isolated,
    () => true,
    (phase) => {
      assert.equal(phase, "deleting");
      return { status: "ready", remove: () => completed };
    },
  );
  assert.deepEqual(resumed, {
    status: "completed",
    value: { status: "observed", git: completed },
  });
  assert.ok(!fs.existsSync(target("workspaces", isolated)));
  // メタデータの削除後に止まっても、残る空フォルダを閉じられる。
  fs.mkdirSync(target("workspaces", isolated));
  const tail = deleteAuthorizedWorkWorkspace(
    root,
    isolated,
    () => true,
    (phase) => {
      assert.equal(phase, "empty");
      return { status: "ready", remove: () => completed };
    },
  );
  assert.deepEqual(tail, resumed);
  assert.ok(!fs.existsSync(target("workspaces", isolated)));
});

/** 同一作業領域を別プロセスから二重に実行できない。 @trace PRL-IT-011 */
test("別プロセスから同じWorkspaceを取っても一件しか引渡しを準備しない", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitWork(root, single).status, "queued");
  const moduleUrl = new URL("../../src/work/handoff.ts", import.meta.url).href;
  const source = `
    import { prepareAuthorizedWorkHandoff } from ${JSON.stringify(moduleUrl)};
    let result;
    process.on("message", async (message) => {
      if (message === "start") {
        result = await prepareAuthorizedWorkHandoff({root:{directory:${JSON.stringify(root)}},principalId:"test-work-owner",revalidate:()=>true,confirmWorkspace:()=>true}, "direct");
        process.send(result.status);
      } else {
        if (result?.status === "prepared" && result.settle({cleanup:"confirmed",outcome:"completed"}).status !== "settled") process.exitCode = 2;
        process.disconnect();
      }
    });
    process.send("ready");
  `;
  const children = Array.from({ length: 2 }, () =>
    spawn(process.execPath, ["--input-type=module", "-e", source], {
      stdio: ["ignore", "ignore", "inherit", "ipc"],
      windowsHide: true,
      timeout: 10_000,
    }),
  );
  const closed = children.map((child) => once(child, "close"));
  try {
    const ready = await Promise.all(
      children.map((child) => once(child, "message")),
    );
    assert.deepEqual(
      ready.map(([message]) => message),
      ["ready", "ready"],
    );
    const outcomes = children.map((child) => once(child, "message"));
    for (const child of children) child.send("start");
    const observed = (await Promise.all(outcomes)).map(([message]) => message);
    assert.deepEqual(observed.sort(), ["blocked", "prepared"]);
    assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  } finally {
    for (const child of children) if (child.connected) child.send("stop");
    for (const [code] of await Promise.all(closed)) assert.equal(code, 0);
  }
});

test("実子の停止確認後に同じAttemptを再開し、古い起動通知では新しい実行枠を解放しない", async (t) => {
  const { root, target, read } = fixture(t);
  const item = { taskId: single.taskId, attemptId: single.attemptId };
  assert.equal(admitWork(root, single).status, "queued");
  const access = {
    root: { directory: root },
    principalId: "principal-a",
    revalidate: () => true,
    confirmWorkspace: () => true,
  };
  const launchProcess = {
    pid: process.pid,
    host: "a".repeat(64),
    boot: "100",
    started: "120",
  };
  const prepared = await prepareAuthorizedWorkHandoff(
    {
      ...access,
      captureLaunchProcess: async () => {
        assert.deepEqual(fs.readdirSync(target("lock")), []);
        return launchProcess;
      },
    },
    "direct",
  );
  assert.equal(prepared.status, "prepared");
  const first = loadTask(
    target("works", "tasks", "single-task.json"),
    single.taskId,
  ).task.attempts[0];
  assert.equal(first?.launchGeneration, prepared.launch.reference.generation);
  assert.deepEqual(first?.launchProcess, launchProcess);
  const child = spawn(
    process.execPath,
    ["-e", 'process.send("running"); setInterval(()=>{}, 5000)'],
    {
      stdio: ["ignore", "ignore", "inherit", "ipc"],
      windowsHide: true,
      timeout: 10_000,
    },
  );
  const closed = once(child, "close");
  try {
    const [message] = await once(child, "message");
    assert.equal(message, "running");
    assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
      status: "blocked",
      reason: "workspace_busy",
    });
    assert.equal(child.kill(), true);
    await closed;
    assert.deepEqual(
      prepared.settle({ cleanup: "confirmed", outcome: "paused" }),
      { status: "settled", state: "paused", item },
    );
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await closed;
  }
  for (let i = 0; i < 2; i++)
    assert.deepEqual(
      resumePausedWork(root, { ...item, workspaceId: "direct" }),
      { status: "queued", ...item },
    );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [item]);
  assert.deepEqual(
    await prepareAuthorizedWorkHandoff(access, "direct", item, "standalone"),
    { status: "blocked", reason: "attempt_not_next" },
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [item]);
  const second = await prepareAuthorizedWorkHandoff(
    access,
    "direct",
    item,
    "standalone",
    undefined,
    prepared.launch.reference.generation,
  );
  assert.equal(second.status, "prepared");
  assert.notEqual(
    second.launch.reference.generation,
    prepared.launch.reference.generation,
  );
  const file = target("works", "tasks", "single-task.json");
  const bytes = fs.readFileSync(file);
  assert.deepEqual(
    prepared.settle({ cleanup: "confirmed", outcome: "completed" }),
    { status: "blocked", reason: "stale_launch" },
  );
  assert.deepEqual(fs.readFileSync(file), bytes);
  assert.equal(second.launch.assertLive(), true);
  assert.deepEqual(
    second.settle({ cleanup: "confirmed", outcome: "completed" }),
    { status: "settled", state: "terminal", item },
  );
  assert.equal(
    fs.existsSync(
      path.join(
        second.launch.reference.directory,
        second.launch.reference.name,
      ),
    ),
    false,
  );
  assert.deepEqual(read("works", "tasks", "single-task.json"), {
    definition: taskDefinition,
    id: "single-task",
    objectiveId: null,
    attempts: [
      {
        id: item.attemptId,
        workspaceId: "direct",
        state: "terminal",
        origin: "task",
        launchGeneration: second.launch.reference.generation,
        outcome: "completed",
      },
    ],
  });
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  const files = [
    file,
    target("works", "tasks", "first-task.json"),
    target("workspaces", "direct", "queue.json"),
  ];
  const observeTerminal = () => ({
    files: files.map((name) => fs.readFileSync(name)),
    recovery: fs.readdirSync(target("recovery")),
    locks: fs.readdirSync(target("lock")),
  });
  const terminal = observeTerminal();
  assert.deepEqual(
    second.settle({ cleanup: "confirmed", outcome: "completed" }),
    { status: "blocked", reason: "stale_launch" },
  );
  assert.deepEqual(observeTerminal(), terminal);
});

test("停止不明なら元の起動世代と物理実行枠を保全し、再開できない", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitWork(root, single).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  const { item, launch } = prepared;
  const before = read("works", "tasks", "single-task.json");
  const stopped = prepared.settle({ cleanup: "unconfirmed" });
  assert.equal(stopped.status, "unconfirmed");
  assert.ok(stopped.recoveryId);
  assert.deepEqual(stopped, {
    status: "unconfirmed",
    item,
    reference: launch.reference,
    recoveryId: stopped.recoveryId,
  });
  assert.deepEqual(read("works", "tasks", "single-task.json"), before);
  assert.deepEqual(
    readAuthorizedWorkAttempt(
      {
        root: { directory: root },
        principalId: "work-reader",
        revalidate: () => true,
      },
      item.taskId,
      item.attemptId,
    ),
    {
      status: "available",
      value: { ...item, workspaceId: "direct", state: "dispatching" },
    },
  );
  assert.equal(
    fs.existsSync(path.join(launch.reference.directory, launch.reference.name)),
    true,
  );
  assert.deepEqual(resumePausedWork(root, { ...item, workspaceId: "direct" }), {
    status: "blocked",
    reason: "attempt_not_paused",
  });
  assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
    status: "blocked",
    reason: "workspace_busy",
  });
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
});

test("未知または欠落した終了結果を出版せず元の実行枠を保全する", async (t) => {
  for (const invalid of [
    { cleanup: "confirmed", outcome: "unexpected" },
    { cleanup: "confirmed" },
  ]) {
    const { root, read } = fixture(t);
    assert.equal(admitWork(root, single).status, "queued");
    const prepared = await prepareWorkHandoff(root, "direct");
    assert.equal(prepared.status, "prepared");
    const before = read("works", "tasks", "single-task.json");
    const settle = prepared.settle;
    const boundary = settle as (value: unknown) => ReturnType<typeof settle>;
    const result = boundary(invalid);
    assert.equal(result.status, "unconfirmed");
    assert.ok(result.recoveryId);
    assert.deepEqual(result, {
      status: "unconfirmed",
      item: prepared.item,
      reference: prepared.launch.reference,
      recoveryId: result.recoveryId,
    });
    assert.deepEqual(read("works", "tasks", "single-task.json"), before);
    assert.deepEqual(
      readAuthorizedWorkAttempt(
        {
          root: { directory: root },
          principalId: "work-reader",
          revalidate: () => true,
        },
        prepared.item.taskId,
        prepared.item.attemptId,
      ),
      {
        status: "available",
        value: {
          ...prepared.item,
          workspaceId: "direct",
          state: "dispatching",
        },
      },
    );
    assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
      status: "blocked",
      reason: "workspace_busy",
    });
  }
});

test("清掃用の照合は取得し直せず、偽のDocker終端では元の試行を変更しない", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitWork(root, single).status, "queued");
  let authorized = true;
  let reenter: (() => void) | undefined;
  const prepared = await prepareAuthorizedWorkHandoff(
    {
      root: { directory: root },
      principalId: "test-work-owner",
      revalidate: () => {
        const callback = reenter;
        reenter = undefined;
        callback?.();
        return authorized;
      },
      confirmWorkspace: () => true,
    },
    "direct",
  );
  assert.equal(prepared.status, "prepared");
  reenter = () =>
    assert.equal(
      prepared.bindCleanup(() => true),
      null,
    );
  let tryHostReservation: (() => void) | undefined;
  const cleanup = prepared.bindCleanup(() => {
    assert.equal(
      prepared.bindCleanup(() => true),
      null,
    );
    tryHostReservation?.();
    return true;
  });
  assert.ok(cleanup);
  const before = read("works", "tasks", "single-task.json");
  authorized = false;
  assert.equal(prepared.launch.assertLive(), false);
  assert.equal(cleanup.isCurrent(), true);
  assert.deepEqual(
    cleanup.settleWithoutDocker(
      { status: "saved", cleanup: "confirmed" },
      "cancelled",
    ).result,
    {
      status: "blocked",
      reason: "not_authorized",
    },
  );
  assert.deepEqual(
    cleanup.settleDocker({ status: "saved", outcome: "completed" }),
    {
      result: { status: "blocked", reason: "not_authorized" },
      contended: false,
    },
  );
  assert.deepEqual(read("works", "tasks", "single-task.json"), before);
  assert.equal(cleanup.isCurrent(), true);
  authorized = true;
  tryHostReservation = () =>
    assert.equal(cleanup.bindHostOperation("OP-000101"), null);
  assert.deepEqual(cleanup.settleBeforeHost("failed").result, {
    status: "settled",
    state: "terminal",
    item: prepared.item,
  });
  const saved = read("works", "tasks", "single-task.json") as {
    attempts: { outcome?: string }[];
  };
  assert.equal(saved.attempts[0]?.outcome, "failed");
  assert.equal(prepared.launch.assertLive(), false);
});

test("Host発行前でも元の実行先を確認できなければ試行と実行枠を保全する", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitWork(root, single).status, "queued");
  const prepared = await prepareAuthorizedWorkHandoff(
    {
      root: { directory: root },
      principalId: "test-work-owner",
      revalidate: () => true,
      confirmWorkspace: () => true,
    },
    "direct",
  );
  assert.equal(prepared.status, "prepared");
  let targetCurrent = true;
  const cleanup = prepared.bindCleanup(() => targetCurrent);
  assert.ok(cleanup);
  const before = read("works", "tasks", "single-task.json");
  targetCurrent = false;
  const { result, contended } = cleanup.settleBeforeHost("failed");
  assert.equal(contended, false);
  assert.equal(result.status, "unconfirmed");
  assert.deepEqual(result.reference, prepared.launch.reference);
  assert.ok(result.recoveryId);
  assert.deepEqual(read("works", "tasks", "single-task.json"), before);
  assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
    status: "blocked",
    reason: "workspace_busy",
  });
});

test("別Host・複製証跡・判別できないDocker途中記録では実行枠を解放しない", async (t) => {
  const { root, target, read } = fixture(t);
  assert.equal(admitWork(root, single).status, "queued");
  let reenter: (() => void) | undefined;
  const prepared = await prepareAuthorizedWorkHandoff(
    {
      root: { directory: root },
      principalId: "test-work-owner",
      confirmWorkspace: () => true,
      revalidate: () => {
        const callback = reenter;
        reenter = undefined;
        callback?.();
        return true;
      },
    },
    "direct",
  );
  assert.equal(prepared.status, "prepared");
  const cleanup = prepared.bindCleanup(() => true);
  assert.ok(cleanup);
  const operationId = "OP-000101";
  let reserved: object | null | undefined;
  reenter = () => {
    reserved = cleanup.bindHostOperation(operationId);
  };
  assert.equal(cleanup.bindHostOperation("OP-000102"), null);
  assert.ok(reserved);
  const beforeHostRecord = read("works", "tasks", "single-task.json");
  assert.deepEqual(cleanup.settleBeforeHost("cancelled").result, {
    status: "blocked",
    reason: "not_authorized",
  });
  assert.deepEqual(
    read("works", "tasks", "single-task.json"),
    beforeHostRecord,
  );
  assert.equal(prepared.launch.assertLive(), true);
  const host = {
    kind: "host_operation",
    operationId,
    recoveryId: `host-operation.${operationId}`,
    purpose: "task",
    resources: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    phase: "preparing",
    rootIdentity: null,
    childIdentities: {},
    cleanup: "not_requested",
  } as const;
  const access = {
    root: { directory: root },
    revalidate: (name: string, target: { operationId: string }) =>
      name === "operation.record" && target.operationId === operationId,
  };
  const otherId = "OP-000102";
  const other = {
    ...host,
    operationId: otherId,
    recoveryId: `host-operation.${otherId}`,
  };
  assert.deepEqual(saveWorkHostRecord(access, other, null, reserved), {
    status: "blocked",
    reason: "invalid_input",
  });
  assert.deepEqual(saveWorkHostRecord(access, host, null, { ...reserved }), {
    status: "blocked",
    reason: "invalid_input",
  });
  const initial = saveWorkHostRecord(access, host, null, reserved);
  assert.equal(initial.status, "saved");
  assert.deepEqual(saveWorkHostRecord(access, host, null, reserved), {
    status: "blocked",
    reason: "invalid_input",
  });
  const terminal = saveWorkHostRecord(
    access,
    { ...host, phase: "terminal", cleanup: "confirmed" },
    initial.version,
  );
  assert.equal(terminal.status, "saved");
  assert.deepEqual(
    cleanup.settleWithoutDocker({ ...terminal }, "cancelled").result,
    {
      status: "blocked",
      reason: "not_authorized",
    },
  );
  fs.writeFileSync(
    target(
      "recovery",
      `docker-task.${"a".repeat(64)}.${"b".repeat(64)}.json.pending`,
    ),
    "unconfirmed",
  );
  const before = read("works", "tasks", `${single.taskId}.json`);
  const { result: settled, contended } = cleanup.settleWithoutDocker(
    terminal,
    "cancelled",
  );
  assert.equal(contended, false);
  assert.equal(settled.status, "unconfirmed");
  assert.ok(settled.recoveryId);
  assert.deepEqual(read("works", "tasks", `${single.taskId}.json`), before);
  assert.deepEqual(fs.readdirSync(target("lock")), [
    scopeName("dispatch", "direct"),
  ]);
});

test("Hostのみの確定終了を保存し、終了証跡の書込み失敗でも結果を覆さない", async (t) => {
  for (const mode of ["published", "publication-fault"] as const) {
    const { root, target } = fixture(t);
    assert.equal(admitWork(root, single).status, "queued");
    const started = await prepareAuthorizedWorkHandoff(
      {
        root: { directory: root },
        principalId: "test-work-owner",
        confirmWorkspace: () => true,
        revalidate: () => true,
      },
      "direct",
    );
    assert.equal(started.status, "prepared");
    const cleanup = started.bindCleanup(() => true);
    assert.ok(cleanup);
    const operationId = "OP-000105";
    const hostId = `host-operation.${operationId}`;
    const reservation = cleanup.bindHostOperation(operationId);
    assert.ok(reservation);
    const access = {
      root: { directory: root },
      revalidate: () => true,
    };
    const host = {
      kind: "host_operation",
      operationId,
      recoveryId: hostId,
      purpose: "task",
      resources: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      phase: "preparing",
      rootIdentity: null,
      childIdentities: {},
      cleanup: "not_requested",
    } as const;
    const initial = saveWorkHostRecord(access, host, null, reservation);
    assert.equal(initial.status, "saved");
    const terminal = saveWorkHostRecord(
      access,
      { ...host, phase: "terminal", cleanup: "confirmed" },
      initial.version,
    );
    assert.equal(terminal.status, "saved");
    const hostFile = target("recovery", `${hostId}.json`);
    const receipt = target("recovery", `work-completion.${operationId}.json`);
    const hostBytes = fs.readFileSync(hostFile);
    const originalRename = fs.renameSync;
    let observedSettledPublication = false;
    const rename = t.mock.method(
      fs,
      "renameSync",
      (from: fs.PathLike, to: fs.PathLike) => {
        if (to === receipt) {
          assert.equal(started.launch.assertLive(), false);
          assert.equal(
            JSON.parse(
              fs.readFileSync(
                target("works", "tasks", `${single.taskId}.json`),
                "utf8",
              ),
            ).attempts[0].outcome,
            "cancelled",
          );
          observedSettledPublication = true;
          if (mode === "publication-fault")
            throw Error("fixture_receipt_unconfirmed");
        }
        return originalRename(from, to);
      },
    );
    const before = Date.now();
    try {
      assert.equal(
        cleanup.settleWithoutDocker(terminal, "cancelled").result.status,
        "settled",
      );
    } finally {
      rename.mock.restore();
    }
    assert.equal(observedSettledPublication, true);
    assert.deepEqual(fs.readFileSync(hostFile), hostBytes);
    assert.equal(fs.existsSync(receipt), mode === "published");
    if (mode === "published") {
      const evidence = JSON.parse(fs.readFileSync(receipt, "utf8"));
      assert.deepEqual(evidence.attempt, {
        ...started.item,
        workspaceId: "direct",
        launchGeneration: started.launch.reference.generation,
      });
      assert.equal(evidence.hostPayloadSha256, terminal.version.payloadSha256);
      assert.equal(evidence.docker, null);
      assert.ok(Date.parse(evidence.completedAt) >= before);
      assert.ok(Date.parse(evidence.completedAt) <= Date.now());
    }
  }
});

test("出版前の観測失敗と短期ロック解放不明が重なれば残存参照を返す", async (t) => {
  for (const action of ["resume", "objective-pause"] as const) {
    const { root, target } = fixture(t);
    assert.equal(
      admitWork(root, action === "resume" ? single : objective).status,
      "queued",
    );
    const prepared = await prepareWorkHandoff(root, "direct");
    assert.equal(prepared.status, "prepared");
    assert.equal(
      prepared.settle({ cleanup: "confirmed", outcome: "paused" }).status,
      "settled",
    );
    const file =
      action === "resume"
        ? target("works", "tasks", "single-task.json")
        : target("works", "objectives", "objective-a.json");
    fs.writeFileSync(`${file}.pending`, "partial", { flag: "wx" });
    const before = fs.readFileSync(file);
    const rm = fs.rmSync;
    let injected = false;
    fs.rmSync = ((...args: Parameters<typeof fs.rmSync>) => {
      if (
        typeof args[0] === "string" &&
        path.dirname(args[0]) === target("lock") &&
        path
          .basename(args[0])
          .startsWith(
            action === "resume"
              ? "execution-model.task."
              : "execution-model.objective.",
          )
      ) {
        injected = true;
        throw new Error("test_release_unconfirmed");
      }
      return rm(...args);
    }) as typeof fs.rmSync;
    try {
      const result =
        action === "resume"
          ? resumePausedWork(root, { ...prepared.item, workspaceId: "direct" })
          : setWorkObjectivePaused(root, advance, true);
      assert.equal(injected, true);
      assert.equal(result.status, "unconfirmed");
      assert.equal(result.reason, "lock_unconfirmed");
      assert.ok("reference" in result && result.reference);
      assert.equal(
        fs.existsSync(
          path.join(result.reference.directory, result.reference.name),
        ),
        true,
      );
      assert.deepEqual(fs.readFileSync(file), before);
    } finally {
      fs.rmSync = rm;
    }
  }
});

test("調停の一時停止は待機Objectiveに所有権を与えず、実行中Attemptを変更しない", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitWork(root, objective).status, "queued");
  assert.deepEqual(setWorkObjectivePaused(root, advance, true), {
    status: "blocked",
    reason: "objective_not_owner",
  });
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  const before = read("works", "tasks", "first-task.json");
  assert.deepEqual(setWorkObjectivePaused(root, advance, true), {
    status: "saved",
    state: "paused",
  });
  assert.deepEqual(read("works", "tasks", "first-task.json"), before);
  assert.equal(prepared.launch.assertLive(), true);
  assert.equal(
    prepared.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  assert.equal(
    resumePausedWork(root, { ...first, workspaceId: "direct" }).status,
    "queued",
  );
  assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
    status: "blocked",
    reason: "objective_paused",
  });
  assert.deepEqual(setWorkObjectivePaused(root, advance, false), {
    status: "saved",
    state: "running",
  });
  const resumed = await prepareWorkHandoff(root, "direct");
  assert.equal(resumed.status, "prepared");
  assert.deepEqual(resumed.item, first);
  assert.equal(
    resumed.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
});
