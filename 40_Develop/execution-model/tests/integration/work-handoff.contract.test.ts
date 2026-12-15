/**
 * 待ち行列の取出し・再送・作業領域の実行枠を実ファイルで検証する。
 * @responsibility 取出し後に同じAttemptを待機へ戻さず、未確定時は元の実行枠を保全する。
 * @trace PRL-IT-013
 * @trace EST-IT-004
 * @level IT
 * @boundary 実ファイルと実Lock。外部Executor実行や清掃完了は対象外。
 * @boundary EST-IT-004=Related 2 Blocks: 作業領域の確認→再認可→試行の引渡し
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test from "node:test";
import { acquireLock } from "@qual-lab/crdd-lock";
import {
  admitAuthorizedWorkAttempt,
  cancelAuthorizedWorkAttempt,
} from "../../src/attempt/crud.ts";
import {
  cancelWaitingWork,
  continueWorkAttempt,
} from "../../src/attempt/delivery.ts";
import {
  prepareAuthorizedWorkHandoff,
  readWorkDispatchHead,
} from "../../src/attempt/handoff.ts";
import {
  readWorkInterruptionTarget,
  reconcileInterruptedWorkLaunch,
} from "../../src/attempt/interruption.ts";
import { scanOwnedWorkLaunches } from "../../src/attempt/observation.ts";
import {
  readWorkAttemptDetail,
  readWorkAttemptState,
} from "../../src/attempt/query.ts";
import { deleteAuthorizedWorkDefinition } from "../../src/definition/crud.ts";
import {
  advanceAuthorizedWorkObjective,
  endAuthorizedWorkObjective,
  prepareAuthorizedWorkObjectiveResume,
  setAuthorizedWorkObjectivePaused,
  updateWorkObjectivePause,
  writeAuthorizedObjectiveStep,
} from "../../src/objective/control.ts";
import {
  advanceWorkObjective,
  readAuthorizedWorkObjectiveContinuation,
  resumeWorkObjective,
} from "../../src/objective/coordination.ts";
import {
  readAuthorizedWorkObjectiveDetail,
  readAuthorizedWorkObjectiveProgress,
} from "../../src/objective/query.ts";
import {
  loadObjective,
  type ObjectiveCoordination,
} from "../../src/objective/record.ts";
import { saveWorkHostRecord } from "../../src/recovery/host-record.ts";
import { readWorkWriteRecovery } from "../../src/recovery/work-write.ts";
import { publish, readSettledWorkRecord } from "../../src/store/codec.ts";
import { workDefinitionLocations } from "../../src/store/layout.ts";
import {
  finishWorkLock,
  scopeName,
  withWorkScope,
  workLockIdentity,
  workOwnerLockName,
} from "../../src/store/lock.ts";
import { observeWorkRecords } from "../../src/store/observation.ts";
import { hostRecordName } from "../../src/store/recovery-record-name.ts";
import {
  isStorageContention,
  retryWhile,
  STORAGE_CONTENTION,
  waitForWorkTimer,
} from "../../src/store/retry.ts";
import { loadTask } from "../../src/task/record.ts";
import {
  deleteAuthorizedWorkWorkspace,
  observeWorkStore,
} from "../../src/workspace/crud.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import {
  admitFixtureWork,
  fixtureWriteRecoveryId,
  locateFixtureWriteRecoveryFile,
} from "../support/work-admission-fixture.ts";

const isolated = "12345678-0000-4000-8000-000000000001";

/** 指定間隔に達するまでは処置を再発行せず、結果不明を競合と扱わない。 @trace PRL-IT-013 */
test("短期保存の待ち直しは既定間隔を使い、競合以外では再発行しない", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.timers.reset();
    syncBuiltinESMExports();
  });
  const contention = { status: "blocked", reason: "lock_contended" } as const;
  const unconfirmed = {
    status: "unconfirmed",
    reason: "lock_contended",
  } as const;
  const intervals = [25, 100, 250, 500];
  let calls = 0;
  const result = retryWhile(
    contention,
    STORAGE_CONTENTION,
    isStorageContention,
    () => {
      calls++;
      return calls === intervals.length ? unconfirmed : contention;
    },
  );
  for (const [index, interval] of intervals.entries()) {
    t.mock.timers.tick(interval - 1);
    await waitForWorkTimer("next_turn");
    assert.equal(calls, index);
    t.mock.timers.tick(1);
    await waitForWorkTimer("next_turn");
    assert.equal(calls, index + 1);
  }
  assert.equal(await result, unconfirmed);
  assert.equal(
    await retryWhile(unconfirmed, STORAGE_CONTENTION, isStorageContention, () =>
      assert.fail("unconfirmed_is_not_contention"),
    ),
    unconfirmed,
  );
});

/** 待機中の取消と明示打切りは、直前の結果を保持し再発行しない。 @trace PRL-IT-013 */
test("短期保存の取消と再試行の打切りは直前の結果を保持する", async () => {
  const contention = { status: "blocked", reason: "lock_contended" };
  const controller = new AbortController();
  const pending = retryWhile(
    contention,
    STORAGE_CONTENTION,
    isStorageContention,
    () => assert.fail("cancelled_retry_must_not_run"),
    controller.signal,
  );
  controller.abort();
  assert.equal(await pending, contention);
  assert.equal(
    await retryWhile(contention, [0], isStorageContention, () => null),
    contention,
  );
  assert.equal(await waitForWorkTimer("next_turn", contention), contention);
});

function resumeFromFixture(
  access: unknown,
  coordination: ObjectiveCoordination,
  previous: typeof first | { taskId: string; attemptId: string },
  activeOnly: boolean,
  canWrite: () => boolean,
) {
  return writeAuthorizedObjectiveStep(
    access,
    coordination,
    undefined,
    (store, coordination, check, capture) =>
      resumeWorkObjective(
        store,
        coordination,
        previous,
        () => canWrite() && check(),
        capture,
        activeOnly,
      ),
  );
}

function resumeFixtureWork(
  root: string,
  item: Parameters<typeof continueWorkAttempt>[1],
) {
  return continueWorkAttempt(
    observeWorkStore(root, item.workspaceId),
    item,
    () => true,
  );
}

function setWorkObjectivePaused(
  root: string,
  expectation: ObjectiveCoordination,
  pause: boolean,
) {
  const result = updateWorkObjectivePause(
    observeWorkRecords(root),
    expectation.objectiveId,
    pause,
    () => true,
    expectation,
  );
  return result.status === "done"
    ? ({ status: "saved", state: result.value.state } as const)
    : result;
}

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
    assert.deepEqual(contended, { status: "busy", reason: "lock_contended" });
    return "saved";
  });
  assert.deepEqual(success, {
    status: "done",
    value: { status: "returned", value: "saved" },
  });
  assert.equal(fs.existsSync(file), false);
  const unavailable = withWorkScope(
    { ...store, lockDirectory: path.join(fixture.path, "missing") },
    name,
    () => assert.fail("取得障害時に処置を開始した"),
  );
  assert.deepEqual(unavailable, {
    status: "blocked",
    reason: "storage_unavailable",
  });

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
  assert.equal(uncertain.status, "unconfirmed");
  assert.equal(uncertain.reason, "lock_release_unconfirmed");
  assert.deepEqual(uncertain.value, { status: "threw", error: primary });
  assert.equal(uncertain.retained.publication, "unconfirmed");
  assert.equal(uncertain.retained.recoveryId, undefined);
  assert.equal(
    uncertain.retained.locks[0].generation,
    JSON.parse(fs.readFileSync(file, "utf8")).generation,
  );

  const initialized = scopeName("queue", "fault-at-acquisition");
  const seal = t.mock.method(fs, "fsyncSync", () => {
    throw new Error("fixture_lock_write_failed");
  });
  const initializationFailure = (() => {
    try {
      return withWorkScope(store, initialized, () =>
        assert.fail("取得が確定する前に処置を実行した"),
      );
    } finally {
      seal.mock.restore();
    }
  })();
  assert.equal(initializationFailure.status, "unconfirmed");
  assert.equal(initializationFailure.reason, "lock_acquisition_unconfirmed");
  assert.equal(initializationFailure.value, null);
  assert.equal(initializationFailure.retained.publication, "not_issued");
  assert.equal(initializationFailure.retained.recoveryId, undefined);
  const createdLock = path.join(fixture.path, initialized);
  assert.equal(initializationFailure.retained.locks.length, 1);
  const [retained] = initializationFailure.retained.locks;
  assert.ok(retained);
  assert.equal(
    retained.generation,
    JSON.parse(fs.readFileSync(createdLock, "utf8")).generation,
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
  await waitForWorkTimer(60);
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

test("Windows Only: Windowsの置換競合は同じ保存だけ一度再試行し、失効・差替えでは止める", {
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
              throw Object.assign(new Error("fixture_access"), {
                code: "EIO",
              });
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
const testRequester = {
  kind: "local",
  principalId: "test-work-owner",
} as const;
const objective = {
  requester: testRequester,
  kind: "objective",
  objectiveId: "00000000-0000-4000-8000-000000bcde07",
  firstTaskId: "00000000-0000-4000-8000-000000bcde05",
  attemptId: "first-attempt",
  workspaceId: "direct",
} as const;
const single = {
  requester: testRequester,
  kind: "task",
  taskId: "00000000-0000-4000-8000-000000bcde0b",
  attemptId: "single-attempt",
  workspaceId: "direct",
} as const;
const first = { taskId: objective.firstTaskId, attemptId: objective.attemptId };

async function readFixtureLaunch(store: ReturnType<typeof observeWorkStore>) {
  for await (const launch of scanOwnedWorkLaunches(
    {
      directory: store.repositoryRoot,
      binding: store.binding,
      isCurrent: store.check,
    },
    new AbortController().signal,
  ))
    return launch;
  return undefined;
}

/** 実行枠を保持したまま回収世代を確定し、中断再入で同じ世代だけを閉じる。 @trace PRL-IT-013 */
test("Serverの中断回収は旧起動を止め、同じ回収世代で未発行のHostと実行枠を閉じる", async (t) => {
  const { root, target } = fixture(t);
  const origin = {
    instanceId: randomUUID(),
    hostId: "a".repeat(64),
    address: "127.0.0.1",
    port: 1234,
  } as const;
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
    launchOwner: origin,
    confirmWorkspace: () => true,
  };
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  const prepared = await prepareAuthorizedWorkHandoff(access, "direct");
  assert.equal(prepared.status, "prepared");
  const originalCleanup = prepared.bindCleanup(() => true);
  assert.ok(originalCleanup);
  const store = observeWorkStore(root, "direct");
  const launch = await readFixtureLaunch(store);
  assert.ok(launch);
  assert.deepEqual(launch.owner, origin);
  const pass = {
    directory: root,
    owner: { ...origin, instanceId: randomUUID() },
    isCurrent: () => true,
  };
  const file = store.taskFile(launch.taskId);
  const dispatch = target("lock", scopeName("dispatch", "direct"));
  const oldBytes = fs.readFileSync(dispatch);
  const saved = () =>
    loadTask(file, launch.taskId, workDefinitionLocations(root)).task
      .attempts[0];
  assert.equal(
    reconcileInterruptedWorkLaunch(
      { ...pass, owner: { ...pass.owner, hostId: "b".repeat(64) } },
      launch,
      true,
    ),
    "unconfirmed",
  );
  assert.equal(
    reconcileInterruptedWorkLaunch(pass, launch, false),
    "unconfirmed",
  );
  assert.equal(saved()?.interruption, undefined);

  const queue = scopeName("queue", "direct");
  const held = acquireLock({
    directory: store.lockDirectory,
    name: queue,
    identity: workLockIdentity(store.binding, queue),
  });
  assert.equal(held.status, "acquired");
  let generation: string | undefined;
  try {
    fs.writeFileSync(
      store.queueFile,
      `${JSON.stringify([prepared.item], null, 2)}\n`,
    );
    assert.equal(
      reconcileInterruptedWorkLaunch(pass, launch, true),
      "recovering",
    );
    generation = saved()?.interruption?.generation;
    assert.ok(generation);
    assert.notEqual(generation, launch.launchGeneration);
    assert.equal(prepared.launch.assertLive(), false);
    assert.equal(originalCleanup.bindHostOperation("OP-123456"), null);
    assert.deepEqual(fs.readFileSync(dispatch), oldBytes);
  } finally {
    assert.equal(held.lock.release(), true);
  }
  assert.equal(
    reconcileInterruptedWorkLaunch(pass, launch, false),
    "interrupted",
  );
  assert.equal(saved()?.outcome, "interrupted");
  assert.deepEqual(saved()?.interruption, { generation, phase: "settled" });
  assert.equal(saved()?.launchGeneration, launch.launchGeneration);
  assert.equal(fs.existsSync(dispatch), false);
  assert.equal(
    reconcileInterruptedWorkLaunch(pass, launch, false),
    "interrupted",
  );
  assert.deepEqual(
    prepared.settle({ cleanup: "confirmed", outcome: "completed" }),
    { status: "blocked", reason: "stale_launch" },
  );
  assert.equal(saved()?.outcome, "interrupted");
});

/** 一時停止の理由は、取り出し役の失効による一時停止の記録にだけ認める。 @trace PRL-IT-013 */
test("一時停止の理由は一時停止の記録にだけ読み、ほかの状態や未知の理由は記録を不正とする", (t) => {
  const directory = createRepositoryTestDirectory("objective-pause-reason-");
  t.after(directory.cleanup);
  const objectiveId = randomUUID();
  const taskId = randomUUID();
  const file = path.join(directory.path, `${objectiveId}.json`);
  const write = (fields: Record<string, unknown>) =>
    fs.writeFileSync(
      file,
      `${JSON.stringify(
        {
          id: objectiveId,
          title: "一時停止の理由",
          definition: { purpose: "確認", acceptanceCriteria: ["確認"] },
          taskIds: [taskId],
          workspaceId: "direct",
          first: { taskId, attemptId: randomUUID() },
          requester: testRequester,
          ...fields,
        },
        null,
        2,
      )}\n`,
    );
  write({ state: "paused", pauseReason: "start_authorization_lapsed" });
  const loaded = loadObjective(file, objectiveId).objective;
  assert.equal(
    loaded.state === "paused" ? loaded.pauseReason : undefined,
    "start_authorization_lapsed",
  );
  write({ state: "paused" });
  assert.equal(
    "pauseReason" in loadObjective(file, objectiveId).objective,
    false,
  );
  write({ state: "paused", pauseReason: "user_requested" });
  assert.throws(
    () => loadObjective(file, objectiveId),
    /work_objective_unconfirmed/,
  );
  write({ state: "running", pauseReason: "start_authorization_lapsed" });
  assert.throws(
    () => loadObjective(file, objectiveId),
    /work_objective_unconfirmed/,
  );
});

/** 開始後のObjectiveは開始者を必須とし、欠けた旧形式を変換せず不正な記録とする。 @trace PRL-IT-013 */
test("開始後のObjectiveに開始者がない記録は、変換せず不正な記録として拒否する", (t) => {
  const directory = createRepositoryTestDirectory("objective-requester-");
  t.after(directory.cleanup);
  const objectiveId = randomUUID();
  const taskId = randomUUID();
  const file = path.join(directory.path, `${objectiveId}.json`);
  const record = (fields: Record<string, unknown>) => ({
    id: objectiveId,
    title: "開始者",
    definition: { purpose: "確認", acceptanceCriteria: ["確認"] },
    taskIds: [taskId],
    ...fields,
  });
  const started = {
    workspaceId: "direct",
    first: { taskId, attemptId: randomUUID() },
  };
  for (const state of ["waiting", "running", "paused", "ended"]) {
    const missing = `${JSON.stringify(record({ state, ...started }), null, 2)}\n`;
    fs.writeFileSync(file, missing);
    assert.throws(
      () => loadObjective(file, objectiveId),
      /work_objective_unconfirmed/,
      state,
    );
    // 拒否した記録を書き換えない。
    assert.equal(fs.readFileSync(file, "utf8"), missing);
    fs.writeFileSync(
      file,
      `${JSON.stringify(record({ state, ...started, requester: testRequester }), null, 2)}\n`,
    );
    assert.deepEqual(
      loadObjective(file, objectiveId).objective.requester,
      testRequester,
    );
  }
  // 開始前の記録は開始者を持たなくてよい。
  fs.writeFileSync(
    file,
    `${JSON.stringify(record({ state: "idle" }), null, 2)}\n`,
  );
  assert.equal(loadObjective(file, objectiveId).objective.requester, undefined);
});

test("先頭Taskが起動前に失敗して開始前へ戻すと、一時停止の理由を残さない", async (t) => {
  const { root, read, target: fileAt } = fixture(t);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  // 開始者の失効で一時停止した状態を作る。
  const objectiveFile = fileAt(
    "works",
    "objectives",
    `${objective.objectiveId}.json`,
  );
  fs.writeFileSync(
    objectiveFile,
    `${JSON.stringify(
      {
        ...(read(
          "works",
          "objectives",
          `${objective.objectiveId}.json`,
        ) as object),
        state: "paused",
        pauseReason: "start_authorization_lapsed",
      },
      null,
      2,
    )}\n`,
  );
  assert.equal(
    prepared.settle({
      cleanup: "confirmed",
      outcome: "failed",
      failureReason: "work_host_creation_failed",
    }).status,
    "settled",
  );
  const saved = read(
    "works",
    "objectives",
    `${objective.objectiveId}.json`,
  ) as Record<string, unknown>;
  assert.equal(saved.state, "idle");
  assert.equal("pauseReason" in saved, false);
});

/** 起動中の確認が覚えた判定を、記録の書換えで使い続けない。 @trace PRL-IT-013 */
test("同じ実体へのその場の書換えでも、起動中の確認は記録を読み直して判定する", async (t) => {
  const { root } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
    launchOwner: {
      instanceId: randomUUID(),
      hostId: "a".repeat(64),
      address: "127.0.0.1" as const,
      port: 1234,
    },
    confirmWorkspace: () => true,
  };
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  const prepared = await prepareAuthorizedWorkHandoff(access, "direct");
  assert.equal(prepared.status, "prepared");
  assert.equal(prepared.launch.assertLive(), true);
  assert.equal(prepared.launch.assertLive(), true);
  const store = observeWorkStore(root, "direct");
  const launch = await readFixtureLaunch(store);
  assert.ok(launch);
  const file = store.taskFile(launch.taskId);
  const original = fs.readFileSync(file);
  const before = fs.statSync(file, { bigint: true });
  const record = JSON.parse(original.toString("utf8"));
  record.attempts[0].launchGeneration = randomUUID();
  fs.writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
  assert.equal(fs.statSync(file, { bigint: true }).ino, before.ino);
  assert.equal(prepared.launch.assertLive(), false);
  fs.writeFileSync(file, original);
  assert.equal(prepared.launch.assertLive(), true);
});

/** Queueの同じ待機行だけに及ぶ、元版と途中版を照合する。 @trace PRL-IT-013 */
test("中断回収は待機行除去の同じ途中版だけを短期ロック処置後に確定する", async (t) => {
  const { root } = fixture(t);
  const { prepared, store, launch, pass } = await prepareOwnedFixture(root);
  const pending = `${store.queueFile}.pending`;
  const other = { ...prepared.item, attemptId: "other-attempt" };
  fs.writeFileSync(
    store.queueFile,
    `${JSON.stringify([prepared.item, other], null, 2)}\n`,
  );
  const original = fs.readFileSync(store.queueFile);
  prepared.settle({ cleanup: "unconfirmed" });
  const rename = fs.renameSync;
  const fault = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (args[0] === pending)
        throw Error("fixture_queue_publication_interrupted");
      return rename(...args);
    },
  );
  try {
    assert.equal(
      reconcileInterruptedWorkLaunch(pass, launch, true),
      "unconfirmed",
    );
  } finally {
    fault.mock.restore();
  }
  const candidate = fs.readFileSync(pending);
  const saved = () =>
    loadTask(store.taskFile(launch.taskId), launch.taskId, store).task
      .attempts[0];
  const generation = saved()?.interruption?.generation;
  assert.ok(generation);
  assert.deepEqual(JSON.parse(candidate.toString("utf8")), [other]);
  assert.equal(
    reconcileInterruptedWorkLaunch(pass, launch, false),
    "recovering",
  );
  assert.deepEqual(fs.readFileSync(store.queueFile), original);
  // 試験が生成した札だけを停止下の処置の代役として除く。
  fs.unlinkSync(path.join(store.lockDirectory, scopeName("queue", "direct")));
  fs.writeFileSync(pending, "[]\n");
  assert.equal(
    reconcileInterruptedWorkLaunch(pass, launch, false),
    "unconfirmed",
  );
  assert.deepEqual(fs.readFileSync(store.queueFile), original);
  assert.equal(fs.readFileSync(pending, "utf8"), "[]\n");
  assert.equal(saved()?.state, "dispatching");
  fs.writeFileSync(pending, candidate);
  assert.equal(
    reconcileInterruptedWorkLaunch(pass, launch, false),
    "interrupted",
  );
  assert.equal(fs.existsSync(pending), false);
  assert.deepEqual(JSON.parse(fs.readFileSync(store.queueFile, "utf8")), [
    other,
  ]);
  assert.deepEqual(saved()?.interruption, { generation, phase: "settled" });
});

/** Hostの準備を確保済みなら、記録が見えないだけでは技術資源を確定しない。 @trace PRL-IT-013 */
test("Serverの中断回収は結合済みHostの証拠がない場合に元の札を保持する", async (t) => {
  const { root, target } = fixture(t);
  const origin = {
    instanceId: randomUUID(),
    hostId: "a".repeat(64),
    address: "127.0.0.1",
    port: 1234,
  } as const;
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  const prepared = await prepareAuthorizedWorkHandoff(
    {
      root: { directory: root },
      principalId: "test-work-owner",
      revalidate: () => true,
      launchOwner: origin,
      confirmWorkspace: () => true,
    },
    "direct",
  );
  assert.equal(prepared.status, "prepared");
  assert.ok(prepared.bindCleanup(() => true)?.bindHostOperation("OP-123456"));
  const store = observeWorkStore(root, "direct");
  const launch = await readFixtureLaunch(store);
  assert.ok(launch);
  const pass = {
    directory: root,
    owner: { ...origin, instanceId: randomUUID() },
    isCurrent: () => true,
  };
  try {
    assert.equal(
      reconcileInterruptedWorkLaunch(pass, launch, true),
      "unconfirmed",
    );
    const saved = loadTask(store.taskFile(single.taskId), single.taskId, store)
      .task.attempts[0];
    assert.equal(saved?.launchHostOperation, "OP-123456");
    assert.equal(saved?.interruption?.phase, "unconfirmed");
    assert.equal(saved?.state, "dispatching");
    assert.equal(
      fs.existsSync(target("lock", scopeName("dispatch", "direct"))),
      true,
    );
  } finally {
    prepared.settle({ cleanup: "unconfirmed" });
  }
});

async function prepareOwnedFixture(
  root: string,
  workspaceId: string = "direct",
  intent: typeof single | typeof objective = single,
) {
  const owner = {
    instanceId: randomUUID(),
    hostId: "a".repeat(64),
    address: "127.0.0.1",
    port: 1234,
  } as const;
  assert.equal(
    admitFixtureWork(root, { ...intent, workspaceId }, () => true).status,
    "queued",
  );
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
    launchOwner: owner,
    confirmWorkspace: () => true,
  };
  const prepared = await prepareAuthorizedWorkHandoff(access, workspaceId);
  assert.equal(prepared.status, "prepared");
  const store = observeWorkStore(root, workspaceId);
  const launch = await readFixtureLaunch(store);
  assert.ok(launch);
  const pass = {
    directory: root,
    owner: { ...owner, instanceId: randomUUID() },
    isCurrent: () => true,
  };
  return { prepared, store, launch, pass, access };
}

/** 長期札の引継ぎは元の取得と、同一回収世代の現在担当だけに限る。 @trace PRL-IT-013 */
test("中断回収は元のHostとHomeの札を保持して使い、別世代のHomeと旧担当を拒否する", async (t) => {
  const { root } = fixture(t);
  const { prepared, store, launch, pass } = await prepareOwnedFixture(root);
  const operationId = "OP-123456";
  assert.ok(prepared.bindCleanup(() => true)?.bindHostOperation(operationId));
  const host = {
    directory: store.lockDirectory,
    name: `coordinator.host-operation.${operationId}.lock`,
    identity: `host-operation:${operationId}`,
  };
  const homeBinding = "a".repeat(64);
  const home = {
    directory: store.lockDirectory,
    name: `executor.provider-home.${homeBinding}.lock`,
    identity: `provider-home:${homeBinding}`,
  };
  const recoveryId = `docker-task.${randomUUID()}`;
  assert.ok(prepared.bindDockerStage(recoveryId));
  const acquiredHost = prepared.acquireTechnicalLock(() => acquireLock(host));
  const acquiredHome = prepared.acquireTechnicalLock(
    () => acquireLock(home),
    recoveryId,
  );
  assert.equal(acquiredHost.status, "acquired");
  assert.equal(acquiredHome.status, "acquired");
  const oldHost = acquiredHost.lock;
  const oldHome = acquiredHome.lock;
  // 正常に解放された後、認証などの別操作が同じHomeを取得した場合。
  assert.equal(oldHome.release(), true);
  const unrelated = acquireLock(home);
  assert.equal(unrelated.status, "acquired");
  let unrelatedOpen = true;
  t.after(() => {
    if (unrelatedOpen) assert.ok(unrelated.lock.release());
  });
  const oldBytes = fs.readFileSync(path.join(host.directory, host.name));
  const guardName = scopeName(
    "technical-lock",
    `${launch.taskId}.${launch.attemptId}`,
  );
  const guard = acquireLock({
    directory: store.lockDirectory,
    name: guardName,
    identity: workLockIdentity(store.binding, guardName),
  });
  assert.equal(guard.status, "acquired");
  try {
    assert.equal(
      reconcileInterruptedWorkLaunch(pass, launch, true, undefined, true),
      "unconfirmed",
    );
    assert.equal(
      loadTask(store.taskFile(launch.taskId), launch.taskId, store).task
        .attempts[0]?.interruption,
      undefined,
    );
    assert.equal(oldHost.assertLive(), true);
  } finally {
    assert.ok(guard.lock.release());
  }
  assert.equal(
    reconcileInterruptedWorkLaunch(pass, launch, true, undefined, true),
    "needs_resources",
  );
  const current = readWorkInterruptionTarget(pass, launch);
  assert.ok(current);
  assert.equal(oldHost.release(), false);
  assert.deepEqual(
    fs.readFileSync(path.join(host.directory, host.name)),
    oldBytes,
  );
  assert.equal(
    current.acquireTechnicalLock(home, recoveryId).status,
    "blocked",
  );
  assert.equal(unrelated.lock.assertLive(), true);
  const inheritedHost = current.acquireTechnicalLock(host);
  assert.equal(inheritedHost.status, "acquired");
  assert.equal(
    inheritedHost.lock.reference.generation,
    acquiredHost.lock.reference.generation,
  );
  const successor = {
    ...pass,
    owner: { ...pass.owner, instanceId: randomUUID() },
  };
  assert.equal(
    reconcileInterruptedWorkLaunch(successor, launch, true, undefined, true),
    "unconfirmed",
  );
  assert.equal(inheritedHost.lock.assertLive(), true);
  const takeover = { ...successor, previousResourceOwner: pass.owner };
  assert.equal(
    reconcileInterruptedWorkLaunch(takeover, launch, false, undefined, true),
    "needs_resources",
  );
  assert.equal(inheritedHost.lock.assertLive(), false);
  assert.equal(inheritedHost.lock.release(), false);
  const resumed = readWorkInterruptionTarget(takeover, launch);
  assert.ok(resumed);
  assert.equal(resumed.recoveryGeneration, current.recoveryGeneration);
  assert.ok(unrelated.lock.release());
  unrelatedOpen = false;
  const freshHome = resumed.acquireTechnicalLock(home, recoveryId);
  assert.equal(freshHome.status, "acquired");
  assert.notEqual(
    freshHome.lock.reference.generation,
    unrelated.lock.reference.generation,
  );
  assert.equal(freshHome.lock.release(true), true);
  const reusedHome = resumed.acquireTechnicalLock(home, recoveryId);
  assert.equal(reusedHome.status, "acquired");
  assert.equal(
    reusedHome.lock.reference.generation,
    freshHome.lock.reference.generation,
  );
  assert.equal(reusedHome.lock.release(), true);
  const resumedHost = resumed.acquireTechnicalLock(host);
  assert.equal(resumedHost.status, "acquired");
  assert.equal(resumedHost.lock.release(), true);
  assert.equal(fs.existsSync(path.join(host.directory, host.name)), false);
  assert.equal(
    loadTask(store.taskFile(launch.taskId), launch.taskId, store).task
      .attempts[0]?.state,
    "dispatching",
  );
  prepared.settle({ cleanup: "unconfirmed" });
});

/** Hostをまだ確保していなくてもDocker環境の処置が不明なら完了しない。 @trace PRL-IT-013 */
test("Serverの中断回収は終了未確認のDocker環境起動を保全する", async (t) => {
  const { root } = fixture(t);
  const { prepared, store, launch, pass } = await prepareOwnedFixture(root);
  try {
    assert.equal(prepared.setDockerStartupPending(true), true);
    const queueBefore = fs.readFileSync(store.queueFile);
    assert.equal(
      reconcileInterruptedWorkLaunch(pass, launch, true),
      "unconfirmed",
    );
    const attempt = loadTask(
      store.taskFile(launch.taskId),
      launch.taskId,
      store,
    ).task.attempts[0];
    assert.equal(attempt?.dockerStartupPending, true);
    assert.equal(attempt?.interruption?.phase, "unconfirmed");
    assert.equal(attempt?.outcome, undefined);
    assert.equal(
      fs.existsSync(
        path.join(store.lockDirectory, scopeName("dispatch", "direct")),
      ),
      true,
    );
    assert.deepEqual(fs.readFileSync(store.queueFile), queueBefore);
    assert.equal(prepared.setDockerStartupPending(false), false);
  } finally {
    prepared.settle({ cleanup: "unconfirmed" });
  }
});

/** 回収世代と元版を保持し、同じ回収の出版だけを進める。 @trace PRL-IT-013 */
test("回収状態の同じ途中版だけを元の試行と実行枠に結び付けて進める", async (t) => {
  for (const phase of ["recovering", "release_ready", "settled"] as const) {
    await t.test(phase, async (t) => {
      const { root } = fixture(t);
      const { prepared, store, launch, pass, access } =
        await prepareOwnedFixture(root);
      prepared.settle({ cleanup: "unconfirmed" });
      const file = store.taskFile(launch.taskId);
      const pending = `${file}.pending`;
      const rename = fs.renameSync;
      const fault = t.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof rename>) => {
          if (
            args[0] === pending &&
            JSON.parse(fs.readFileSync(pending, "utf8")).attempts[0]
              .interruption?.phase === phase
          )
            throw Error("fixture_task_recovery_publish_interrupted");
          return rename(...args);
        },
      );
      try {
        assert.equal(
          reconcileInterruptedWorkLaunch(pass, launch, true),
          "unconfirmed",
        );
      } finally {
        fault.mock.restore();
      }
      const original = fs.readFileSync(file);
      const candidate = fs.readFileSync(pending);
      assert.equal(
        JSON.parse(candidate.toString("utf8")).attempts[0].interruption.phase,
        phase,
      );
      const observed = await readFixtureLaunch(store);
      assert.ok(observed);
      assert.equal(
        reconcileInterruptedWorkLaunch(pass, observed, true),
        "unconfirmed",
      );
      assert.deepEqual(fs.readFileSync(file), original);
      const lock = path.join(
        store.lockDirectory,
        workOwnerLockName(launch.taskId, null),
      );
      // 試験の短期札だけを停止下の処置として外す。
      fs.unlinkSync(lock);
      const wrong = JSON.parse(candidate.toString("utf8"));
      wrong.title = "元の回収以外の変更";
      fs.writeFileSync(pending, `${JSON.stringify(wrong, null, 2)}\n`);
      assert.equal(
        reconcileInterruptedWorkLaunch(pass, observed, true),
        "unconfirmed",
      );
      assert.deepEqual(fs.readFileSync(file), original);
      fs.writeFileSync(pending, candidate);
      const read = readWorkAttemptDetail(
        access,
        launch.taskId,
        launch.attemptId,
        () => true,
      );
      assert.equal(read.status, "available");
      assert.equal(read.value.executionObservation, "unconfirmed");
      assert.equal(read.value.recoveryId, undefined);
      if (phase === "recovering") {
        assert.equal(
          reconcileInterruptedWorkLaunch(pass, observed, false),
          "unconfirmed",
        );
        assert.deepEqual(fs.readFileSync(file), original);
      }
      assert.equal(
        reconcileInterruptedWorkLaunch(pass, observed, true),
        phase === "settled" ? "interrupted" : "recovering",
      );
      assert.equal(fs.existsSync(pending), false);
      if (phase !== "settled") {
        const resumed = await readFixtureLaunch(store);
        assert.ok(resumed);
        assert.equal(
          reconcileInterruptedWorkLaunch(pass, resumed, false),
          "interrupted",
        );
      }
      const final = loadTask(file, launch.taskId, workDefinitionLocations(root))
        .task.attempts[0];
      assert.equal(final?.outcome, "interrupted");
      assert.equal(final.interruption?.phase, "settled");
      assert.equal(
        final.interruption?.generation,
        JSON.parse(candidate.toString("utf8")).attempts[0].interruption
          .generation,
      );
    });
  }
  await t.test(
    "Objectiveの進捗も最初の途中版を普通の実行中として返さない",
    async (t) => {
      const { root } = fixture(t);
      const { prepared, store, launch, pass, access } =
        await prepareOwnedFixture(root, "direct", objective);
      prepared.settle({ cleanup: "unconfirmed" });
      const file = store.taskFile(launch.taskId);
      const rename = fs.renameSync;
      const fault = t.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof rename>) => {
          if (args[0] === `${file}.pending`)
            throw Error("fixture_recovery_interrupted");
          return rename(...args);
        },
      );
      try {
        assert.equal(
          reconcileInterruptedWorkLaunch(pass, launch, true),
          "unconfirmed",
        );
      } finally {
        fault.mock.restore();
      }
      const progress = () =>
        readAuthorizedWorkObjectiveProgress(access, objective.objectiveId);
      const unconfirmedProgress = {
        status: "blocked",
        reason: "storage_unavailable",
      };
      assert.deepEqual(progress(), unconfirmedProgress);
      // 所属の短期札を停止下で片付けた後も、途中版付きの部分進捗を返さない。
      fs.unlinkSync(
        path.join(
          store.lockDirectory,
          workOwnerLockName(launch.taskId, objective.objectiveId),
        ),
      );
      assert.equal(fs.existsSync(`${file}.pending`), true);
      assert.deepEqual(progress(), unconfirmedProgress);
    },
  );
});

/** 記録された親を見失った場合、別の親で見た不存在を解放とみなさない。 @trace PRL-IT-013 */
test("Serverの中断回収は実行枠の親を差し替えられた場合にTaskとQueueを変更しない", async (t) => {
  const { root } = fixture(t);
  const { prepared, store, launch, pass } = await prepareOwnedFixture(root);
  prepared.settle({ cleanup: "unconfirmed" });
  const original = `${store.lockDirectory}.fixture-original`;
  const file = store.taskFile(launch.taskId);
  const taskBefore = fs.readFileSync(file);
  const queueBefore = fs.readFileSync(store.queueFile);
  fs.renameSync(store.lockDirectory, original);
  fs.mkdirSync(store.lockDirectory);
  try {
    const replacedStore = observeWorkStore(root, "direct");
    const replacedLaunch = await readFixtureLaunch(replacedStore);
    assert.ok(replacedLaunch);
    assert.equal(
      reconcileInterruptedWorkLaunch(pass, replacedLaunch, true),
      "unconfirmed",
    );
    assert.deepEqual(fs.readFileSync(file), taskBefore);
    assert.deepEqual(fs.readFileSync(store.queueFile), queueBefore);
    assert.equal(
      fs.existsSync(path.join(original, scopeName("dispatch", "direct"))),
      true,
    );
  } finally {
    fs.rmdirSync(store.lockDirectory);
    fs.renameSync(original, store.lockDirectory);
  }
});

/** 元の実行枠を外した直後に結果を失っても、解放義務と同じ終端候補を再開できる。 @trace PRL-IT-013 */
test("Serverの中断回収は実行枠解放直後に中断しても同じ結果を確定する", async (t) => {
  const { root } = fixture(t);
  const { prepared, store, launch, pass, access } = await prepareOwnedFixture(
    root,
    isolated,
  );
  prepared.settle({ cleanup: "unconfirmed" });
  const dispatch = path.join(
    store.lockDirectory,
    scopeName("dispatch", isolated),
  );
  const unlink = fs.unlinkSync;
  const fault = t.mock.method(
    fs,
    "unlinkSync",
    (file: Parameters<typeof unlink>[0]) => {
      if (file === dispatch) {
        const current = loadTask(
          store.taskFile(launch.taskId),
          launch.taskId,
          store,
        ).task.attempts[0];
        assert.equal(current?.state, "terminal");
        assert.equal(current?.interruption?.phase, "release_ready");
        unlink(file);
        throw Error("fixture_dispatch_unlink_result_lost");
      }
      unlink(file);
    },
  );
  try {
    assert.equal(
      reconcileInterruptedWorkLaunch(pass, launch, true),
      "unconfirmed",
    );
  } finally {
    fault.mock.restore();
  }
  const pending = readWorkAttemptDetail(
    access,
    launch.taskId,
    launch.attemptId,
    () => true,
  );
  assert.equal(pending.status, "available");
  assert.equal(pending.value.state, "dispatching");
  assert.equal(pending.value.executionObservation, "recovering");
  const name = scopeName("dispatch", isolated);
  const otherGeneration = acquireLock({
    directory: store.lockDirectory,
    name,
    identity: workLockIdentity(store.binding, name),
  });
  assert.equal(otherGeneration.status, "acquired");
  try {
    const contents = fs.readFileSync(dispatch);
    const before = fs.readFileSync(store.taskFile(launch.taskId));
    assert.equal(
      reconcileInterruptedWorkLaunch(pass, launch, false),
      "unconfirmed",
    );
    assert.deepEqual(fs.readFileSync(store.taskFile(launch.taskId)), before);
    assert.deepEqual(fs.readFileSync(dispatch), contents);
    assert.equal(otherGeneration.lock.assertLive(), true);
  } finally {
    assert.equal(otherGeneration.lock.release(), true);
  }
  let prepares = 0;
  const discard = () =>
    deleteAuthorizedWorkWorkspace(
      root,
      isolated,
      () => true,
      () => {
        prepares++;
        return { status: "blocked", reason: "fixture_prepared" };
      },
    );
  discard();
  assert.equal(prepares, 0);
  const generation = loadTask(
    store.taskFile(launch.taskId),
    launch.taskId,
    store,
  ).task.attempts[0]?.interruption?.generation;
  assert.ok(generation);
  assert.equal(
    reconcileInterruptedWorkLaunch(pass, launch, false),
    "interrupted",
  );
  assert.deepEqual(
    loadTask(store.taskFile(launch.taskId), launch.taskId, store).task
      .attempts[0]?.interruption,
    { generation, phase: "settled" },
  );
  discard();
  assert.equal(prepares, 1);
});

/** 解放と同じ呼出しで別世代の枠が現れても、元の試行を先に確定しない。 @trace PRL-IT-013 */
test("見回りは元の実行枠を外した直後に別世代が入ると確定しない", async (t) => {
  const { root } = fixture(t);
  const { prepared, store, launch, pass } = await prepareOwnedFixture(root);
  prepared.settle({ cleanup: "unconfirmed" });
  const name = scopeName("dispatch", launch.workspaceId);
  const dispatch = path.join(store.lockDirectory, name);
  const unlink = fs.unlinkSync;
  let replacement: ReturnType<typeof acquireLock> | undefined;
  const fault = t.mock.method(
    fs,
    "unlinkSync",
    (file: Parameters<typeof unlink>[0]) => {
      unlink(file);
      if (file === dispatch)
        replacement = acquireLock({
          directory: store.lockDirectory,
          name,
          identity: workLockIdentity(store.binding, name),
        });
    },
  );
  try {
    assert.equal(
      reconcileInterruptedWorkLaunch(pass, launch, true),
      "unconfirmed",
    );
  } finally {
    fault.mock.restore();
  }
  assert.equal(replacement?.status, "acquired");
  try {
    assert.equal(replacement.lock.assertLive(), true);
    assert.equal(
      loadTask(store.taskFile(launch.taskId), launch.taskId, store).task
        .attempts[0]?.interruption?.phase,
      "release_ready",
    );
    assert.equal(
      fs.existsSync(`${store.taskFile(launch.taskId)}.pending`),
      false,
    );
  } finally {
    assert.equal(replacement.lock.release(), true);
  }
  assert.equal(
    reconcileInterruptedWorkLaunch(pass, launch, false),
    "interrupted",
  );
});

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
    assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
    const handoff = await prepareWorkHandoff(root, "direct");
    assert.equal(handoff.status, "prepared");
    const read = () =>
      readWorkAttemptState(access, single.taskId, single.attemptId);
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
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
  const second = {
    taskId: "00000000-0000-4000-8000-000000bcde0a",
    attemptId: "second-attempt",
  };
  const head = { taskId: single.taskId, attemptId: single.attemptId };
  write(["works", "tasks", "00000000-0000-4000-8000-000000bcde0a.json"], {
    id: second.taskId,
    objectiveId: null,
    attempts: [],
  });
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  assert.equal(
    admitFixtureWork(root, { ...single, ...second }, () => true).status,
    "queued",
  );
  const files = [
    target("works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json"),
    target("works", "tasks", "00000000-0000-4000-8000-000000bcde0a.json"),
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
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  const foreignQueue = ["workspaces", isolated, "queue.json"];
  write(foreignQueue, [expected]);
  const files = [
    target("works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json"),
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
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  const observe = () => ({
    task: fs.readFileSync(storage("works", "tasks", `${taskId}.json`)),
    queue: fs.readFileSync(storage("workspaces", workspaceId, "queue.json")),
    recovery: fs.readdirSync(storage("recovery")),
    locks: fs.readdirSync(storage("lock")),
  });
  const beforeMissing = observe();
  assert.deepEqual(readWorkAttemptState(access, taskId, "../escape"), {
    status: "blocked",
    reason: "invalid_input",
  });
  assert.deepEqual(readWorkAttemptState(access, taskId, "not-a-real-attempt"), {
    status: "missing",
  });
  const queued = readWorkAttemptState(access, taskId, attemptId);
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
    const result = readWorkAttemptDetail(
      access,
      taskId,
      attemptId,
      canOfferActions,
    );
    assert.equal(result.status, "available");
    return result.value;
  };
  assert.deepEqual(value(() => true).availableActions, ["cancel"]);
  // 先頭で実行枠も空いている試行は待機理由を持たない。再受付の操作は提供しない。
  assert.equal(value(() => true).waitingReason, undefined);
  assert.deepEqual(value(() => false).availableActions, []);
  assert.deepEqual(cancelAuthorizedWorkAttempt(access, target), {
    status: "cancelled",
    taskId,
    attemptId,
  });
  assert.deepEqual(readWorkAttemptState(access, taskId, attemptId), {
    status: "available",
    value: { ...target, state: "terminal", outcome: "cancelled" },
  });
  assert.deepEqual(value(() => true).availableActions, []);
  assert.deepEqual(read("workspaces", workspaceId, "queue.json"), []);
  const next = { ...single, attemptId: "next-attempt" };
  assert.equal(admitFixtureWork(root, next, () => true).status, "queued");
  const previousDetail = readWorkAttemptDetail(access, taskId, attemptId);
  const latestDetail = readWorkAttemptDetail(access, taskId, undefined);
  assert.equal(previousDetail.status, "available");
  assert.equal(previousDetail.value.attemptId, attemptId);
  assert.equal(latestDetail.status, "available");
  assert.equal(latestDetail.value.attemptId, next.attemptId);
  assert.deepEqual(readWorkAttemptDetail(access, taskId, "latest"), {
    status: "missing",
  });
  assert.deepEqual(
    Reflect.apply(readWorkAttemptState, undefined, [access, taskId]),
    {
      status: "blocked",
      reason: "invalid_input",
    },
  );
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
test("Windows Only: Windowsの上位bit付きIDでも分割保存の開始前取消を再読できる", {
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
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  assert.deepEqual(cancelAuthorizedWorkAttempt(access, item), {
    status: "cancelled",
    taskId,
    attemptId,
  });
  assert.deepEqual(readWorkAttemptState(access, taskId, attemptId), {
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
                    ? "00000000-0000-4000-8000-000000bcde08"
                    : objective.objectiveId,
                first:
                  mode === "objective-later-coordination"
                    ? { taskId, attemptId: "later-coordination" }
                    : exact,
              }
            : undefined;
      assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
      write(["works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json"], {
        id: taskId,
        objectiveId: objectiveAttempt ? objective.objectiveId : null,
        attempts: [
          {
            id: attemptId,
            ...(objectiveAttempt
              ? { origin: "objective", coordination: exact }
              : { origin: "task" }),
            workspaceId,
            requester: { kind: "local", principalId: "test-work-owner" },
            state: "dispatching",
            launchGeneration: "previous-launch",
          },
        ],
      });
      const files = [
        target("works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json"),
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
      const savedId = fixtureWriteRecoveryId(recordName);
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
      } else if (mode === "revoked") {
        assert.deepEqual(result, { status: "unconfirmed" });
        assert.deepEqual(
          readWorkWriteRecovery({ ...access, purpose: "recovery" }, savedId),
          { status: "unconfirmed" },
        );
        allowed = true;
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

test("引渡しの回復参照は元と一致する確定版か途中版がある場合だけ返す", async (t) => {
  for (const mode of [
    "absent",
    "unmatched",
    "occupied",
    "pending",
    "written",
    "reappeared",
  ] as const) {
    await t.test(mode, async (child) => {
      const { root, target, read, write } = fixture(child);
      const { taskId, attemptId, workspaceId } = single;
      const item = { taskId, attemptId };
      assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
      write(["works", "tasks", `${taskId}.json`], {
        id: taskId,
        objectiveId: null,
        attempts: [
          {
            id: attemptId,
            origin: "task",
            workspaceId,
            requester: { kind: "local", principalId: "test-work-owner" },
            state: "dispatching",
            launchGeneration: "previous-launch",
          },
        ],
      });
      const task = target("works", "tasks", `${taskId}.json`);
      const before = fs.readFileSync(task);
      const recovery = target("recovery");
      const isRecovery = (file: fs.PathLike) =>
        typeof file === "string" &&
        path.dirname(file) === recovery &&
        path.basename(file).startsWith("work-write.");
      const open = fs.openSync;
      const rename = fs.renameSync;
      const unrelated = Buffer.from("unrelated recovery bytes\n");
      let originalPending: Buffer | undefined;
      const faultOpen = child.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          if (isRecovery(args[0]) && args[1] === "wx") {
            if (mode === "unmatched") {
              const fd = open(...args);
              try {
                fs.writeFileSync(fd, "unrelated pending bytes\n");
              } finally {
                fs.closeSync(fd);
              }
            }
            if (mode === "absent" || mode === "unmatched")
              throw Error("fixture_recovery_not_written");
          }
          return open(...args);
        },
      );
      const faultRename = child.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof rename>) => {
          if (!isRecovery(args[1])) return rename(...args);
          if (mode === "occupied" || mode === "reappeared")
            originalPending = fs.readFileSync(args[0]);
          if (mode === "occupied") {
            fs.writeFileSync(args[1], unrelated, { flag: "wx" });
          }
          if (mode === "reappeared") {
            rename(...args);
            fs.writeFileSync(args[0], unrelated, { flag: "wx" });
            return;
          }
          if (mode === "written") rename(...args);
          throw Error("fixture_recovery_rename_unconfirmed");
        },
      );
      const result = await (async () => {
        try {
          return await prepareWorkHandoff(root, workspaceId, item);
        } finally {
          faultOpen.mock.restore();
          faultRename.mock.restore();
        }
      })();
      assert.equal(result.status, "unconfirmed");
      assert.deepEqual(result.item, item);
      assert.ok(result.reference);
      const names = fs.readdirSync(recovery);
      const [name, ...extra] = names;
      if (mode !== "occupied" && mode !== "reappeared")
        assert.deepEqual(extra, []);
      if (mode === "absent") assert.equal(name, undefined);
      else if (mode === "unmatched") {
        assert.ok(name);
        assert.ok(name.endsWith(".json.pending"));
        assert.equal(
          fs.readFileSync(target("recovery", name), "utf8"),
          "unrelated pending bytes\n",
        );
      } else if (mode === "occupied" || mode === "reappeared") {
        const pendingName = names.find((entry) =>
          entry.endsWith(".json.pending"),
        );
        assert.ok(pendingName);
        const committedName = pendingName.slice(0, -".pending".length);
        assert.deepEqual(names.sort(), [committedName, pendingName]);
        assert.ok(originalPending);
        assert.deepEqual(
          fs.readFileSync(target("recovery", pendingName)),
          mode === "occupied" ? originalPending : unrelated,
        );
        assert.deepEqual(
          fs.readFileSync(target("recovery", committedName)),
          mode === "occupied" ? unrelated : originalPending,
        );
      } else {
        assert.ok(name);
        const marker = mode === "written" ? ".json" : ".json.pending";
        assert.ok(name.endsWith(marker));
        assert.equal(result.recoveryId, fixtureWriteRecoveryId(name));
        assert.ok(result.recoveryId);
        const observed = readWorkWriteRecovery(
          {
            root: { directory: root },
            purpose: "recovery",
            revalidate: () => true,
          },
          result.recoveryId,
        );
        assert.equal(
          observed.status,
          mode === "written" ? "recorded" : "unconfirmed",
        );
        const saved = JSON.parse(
          fs.readFileSync(target("recovery", name), "utf8"),
        );
        assert.deepEqual(saved.source, {
          kind: "attempt",
          ...item,
          workspaceId,
        });
        assert.equal(saved.locks[0].generation, result.reference.generation);
      }
      if (mode !== "written" && mode !== "pending")
        assert.equal(result.recoveryId, undefined);
      assert.deepEqual(fs.readFileSync(task), before);
      assert.deepEqual(read("workspaces", workspaceId, "queue.json"), [item]);
      assert.deepEqual(fs.readdirSync(target("lock")), [result.reference.name]);
      assert.equal(
        JSON.parse(
          fs.readFileSync(target("lock", result.reference.name), "utf8"),
        ).generation,
        result.reference.generation,
      );
    });
  }
});

test("不一致後の枠解放が不明なら、別の試行へ結び付けず同じ実行枠を保全する", async (t) => {
  const { root, target } = fixture(t);
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  const files = [
    target("works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json"),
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
  let generation: string | undefined;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (
        typeof args[0] === "string" &&
        path.basename(args[0]).startsWith("execution-model.dispatch.")
      ) {
        lockFile = args[0];
        generation = JSON.parse(fs.readFileSync(lockFile, "utf8")).generation;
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
  assert.ok(lockFile);
  assert.ok(generation);
  assert.equal(
    JSON.parse(fs.readFileSync(lockFile, "utf8")).generation,
    generation,
  );
  assert.deepEqual(fs.readdirSync(target("lock")), [path.basename(lockFile)]);
  assert.deepEqual(fs.readdirSync(target("recovery")), []);
  assert.deepEqual(bytes(), before);
  allowed = true;
  assert.deepEqual(await prepareAuthorizedWorkHandoff(access, "direct"), {
    status: "blocked",
    reason: "workspace_busy",
  });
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
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
    assert.deepEqual(readWorkAttemptState(access, taskId, attemptId), {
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
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
  assert.deepEqual(readWorkAttemptState(access, taskId, attemptId), {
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

/** 取消再送がQueueだけを確定した後の照合失敗は、未実施の拒否にしない。 @trace PRL-IT-013 */
test("取消再送で待機行を確定除去した後の観測不能は元の試行に結び付ける", (t) => {
  const { root, target, read } = fixture(t);
  const { taskId, attemptId, workspaceId } = single;
  const selected = { taskId, attemptId, workspaceId };
  const proceed = () => true;
  assert.equal(admitFixtureWork(root, single, proceed).status, "queued");
  const queueLock = scopeName("queue", workspaceId);
  const occupied = acquireLock({
    directory: target("lock"),
    name: queueLock,
    identity: "fixture-queue-owner",
  });
  assert.equal(occupied.status, "acquired");
  const store = observeWorkStore(root, workspaceId);
  try {
    assert.equal(
      cancelWaitingWork(store, selected, proceed).status,
      "unconfirmed",
    );
    assert.deepEqual(read("workspaces", workspaceId, "queue.json"), [
      { taskId, attemptId },
    ]);
  } finally {
    assert.equal(occupied.lock.release(), true);
  }
  const taskBefore = fs.readFileSync(store.taskFile(taskId));
  const remove = fs.rmSync;
  let queueReleased = false;
  let observationFailed = false;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      remove(...args);
      if (path.basename(String(args[0])) === queueLock) queueReleased = true;
    },
  );
  try {
    const result = cancelWaitingWork(
      {
        ...store,
        check: () => {
          if (queueReleased && !observationFailed) {
            observationFailed = true;
            throw Error("fixture_queue_observation_failed");
          }
          return store.check();
        },
      },
      selected,
      proceed,
    );
    assert.equal(observationFailed, true);
    assert.equal(result.status, "unconfirmed");
    assert.equal(result.reason, "queue_unconfirmed");
    assert.deepEqual(result.retained.item, selected);
  } finally {
    fault.mock.restore();
  }
  assert.deepEqual(read("workspaces", workspaceId, "queue.json"), []);
  assert.deepEqual(fs.readFileSync(store.taskFile(taskId)), taskBefore);
  assert.deepEqual(cancelWaitingWork(store, selected, proceed), {
    status: "done",
    value: { status: "cancelled", taskId, attemptId },
  });
});

test("選択直後に取消が先に確定したら引渡しを始めず、元の実行枠を解放する", async (t) => {
  const { root, read } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const { taskId, attemptId, workspaceId } = single;
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
    assert.equal(admitFixtureWork(root, next, () => true).status, "queued");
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

/** 引渡しの書込み前後で取消を分け、認可失効は従来どおり保全する。 @trace PRL-IT-013 */
test("引渡しの最初の書込み後はQueueを片付けてから取消を確定する", async (t) => {
  for (const mode of [
    "before",
    "before-write",
    "task-written",
    "objective-written",
    "authorization-lost",
  ] as const) {
    await t.test(mode, async (context) => {
      const { root, target, read } = fixture(context);
      const admission = mode === "objective-written" ? objective : single;
      const item =
        admission.kind === "objective"
          ? first
          : { taskId: admission.taskId, attemptId: admission.attemptId };
      const workspaceId = admission.workspaceId;
      const taskFile = target("works", "tasks", `${item.taskId}.json`);
      const firstPublication =
        admission.kind === "task"
          ? taskFile
          : target("works", "objectives", `${admission.objectiveId}.json`);
      const controller = new AbortController();
      let authorized = true;
      assert.equal(
        admitFixtureWork(root, admission, () => true).status,
        "queued",
      );
      const dispatchLock = target("lock", scopeName("dispatch", workspaceId));
      const taskLock = target("lock", scopeName("task", item.taskId));
      const queue = () => read("workspaces", workspaceId, "queue.json");
      const attempt = () =>
        loadTask(taskFile, item.taskId, workDefinitionLocations(root)).task
          .attempts[0];
      const before = fs.readFileSync(taskFile);
      if (mode === "before") controller.abort();
      const open = fs.openSync;
      let lockedReads = 0;
      let pendingWrites = 0;
      const observeOpen = context.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          if (args[0] === `${taskFile}.pending` && args[1] === "wx")
            pendingWrites++;
          if (
            mode === "before-write" &&
            args[0] === taskFile &&
            args[1] === "r" &&
            fs.existsSync(taskLock) &&
            ++lockedReads === 2
          )
            controller.abort();
          return open(...args);
        },
      );
      const rename = fs.renameSync;
      let observed = false;
      const observePublication = context.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof rename>) => {
          rename(...args);
          if (args[1] !== firstPublication || observed) return;
          observed = true;
          if (mode === "authorization-lost") authorized = false;
          else controller.abort();
        },
      );
      const access = {
        root: { directory: root },
        principalId: "test-work-owner",
        revalidate: () => authorized,
        confirmWorkspace: () => true,
      };
      const handoff = await prepareAuthorizedWorkHandoff(
        access,
        workspaceId,
        item,
        admission.kind === "objective"
          ? { objectiveId: admission.objectiveId, first, firstLaunch: true }
          : "standalone",
        controller.signal,
      ).finally(() => {
        observePublication.mock.restore();
        observeOpen.mock.restore();
      });
      if (mode === "before" || mode === "before-write") {
        assert.equal(observed, false);
        assert.equal(controller.signal.aborted, true);
        assert.equal(pendingWrites, 0);
        assert.deepEqual(handoff, {
          status: "blocked",
          reason: "not_authorized",
        });
        assert.deepEqual(fs.readFileSync(taskFile), before);
        assert.equal(attempt()?.state, "accepted");
        assert.deepEqual(queue(), [item]);
        assert.equal(fs.existsSync(dispatchLock), false);
        assert.equal(fs.existsSync(taskLock), false);
        assert.deepEqual(fs.readdirSync(target("recovery")), []);
        return;
      }
      assert.equal(observed, true);
      assert.equal(attempt()?.state, "dispatching");
      if (mode === "authorization-lost") {
        assert.deepEqual(handoff, { status: "unconfirmed" });
        assert.deepEqual(queue(), [item]);
        assert.equal(fs.existsSync(dispatchLock), true);
        const records = fs.readdirSync(target("recovery"));
        assert.equal(records.length, 1);
        const [record] = records;
        assert.ok(record);
        const generation = attempt()?.launchGeneration;
        assert.ok(generation);
        assert.equal(
          (read("lock", path.basename(dispatchLock)) as { generation: string })
            .generation,
          generation,
        );
        const retained = read("recovery", record) as {
          locks: { name: string; generation: string }[];
        };
        assert.equal(retained.locks[0]?.name, path.basename(dispatchLock));
        assert.equal(retained.locks[0]?.generation, generation);
        assert.deepEqual(
          readWorkWriteRecovery(
            { purpose: "recovery", root: access.root, revalidate: () => true },
            fixtureWriteRecoveryId(record),
          ),
          {
            status: "recorded",
            lockCount: 1,
            gitIgnoreRecoveryRequired: false,
            attempt: { kind: "attempt", ...item, workspaceId },
          },
        );
        return;
      }
      assert.equal(controller.signal.aborted, true);
      assert.equal(handoff.status, "prepared");
      assert.deepEqual(handoff.item, item);
      assert.equal(
        attempt()?.launchGeneration,
        handoff.launch.reference.generation,
      );
      assert.deepEqual(queue(), []);
      const cleanup = handoff.bindCleanup(() => true);
      assert.ok(cleanup);
      assert.deepEqual(cleanup.settleBeforeHost("cancelled").result, {
        status: "settled",
        state: "terminal",
        item,
      });
      const terminal = attempt();
      assert.ok(terminal?.state === "terminal");
      assert.equal(terminal.outcome, "cancelled");
      assert.equal(fs.existsSync(dispatchLock), false);
      assert.deepEqual(fs.readdirSync(target("recovery")), []);
    });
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
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const a = await prepareWorkHandoff(root, "direct");
  assert.equal(a.status, "prepared");
  const firstBefore = read(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000bcde05.json",
  );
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
  assert.deepEqual(
    read("works", "tasks", "00000000-0000-4000-8000-000000bcde05.json"),
    firstBefore,
  );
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
});

test("停止の保存後に失効と解放不明が重なっても元のObjectiveの回復参照だけを残す", async (t) => {
  const { root, target, read } = fixture(t);
  let current = true;
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => current,
  };
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const launched = await prepareWorkHandoff(root, "direct");
  assert.equal(launched.status, "prepared");
  const before = read(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000bcde05.json",
  );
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
  assert.deepEqual(
    read("works", "tasks", "00000000-0000-4000-8000-000000bcde05.json"),
    before,
  );
  const [record, ...others] = fs.readdirSync(target("recovery"));
  assert.ok(record);
  assert.deepEqual(others, []);
  const recoveryAccess = { ...access, purpose: "recovery" };
  const id = fixtureWriteRecoveryId(record);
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
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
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
      fixtureWriteRecoveryId(file),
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
        { taskId: first.taskId, title: "試験の表示名", attempt },
        {
          taskId: "00000000-0000-4000-8000-000000bcde06",
          title: "試験の表示名",
          attempt: null,
        },
      ],
    },
  });
  write(["works", "tasks", "00000000-0000-4000-8000-000000bcde06.json"], {
    id: "00000000-0000-4000-8000-000000bcde06",
    objectiveId: objective.objectiveId,
    attempts: [
      {
        id: "old-solo",
        workspaceId: "direct",
        requester: { kind: "local", principalId: "test-work-owner" },
        origin: "task",
        state: "terminal",
        launchGeneration: "old-gen",
        outcome: "completed",
      },
    ],
  });
  assert.deepEqual(progress(), summarize("idle", null));
  assert.deepEqual(actions(), ["rename", "update"]);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const firstAttempt = { attemptId: first.attemptId };
  assert.deepEqual(
    progress(),
    summarize("waiting", { ...firstAttempt, state: "accepted" }),
  );
  const launched = await prepareWorkHandoff(root, "direct");
  assert.equal(launched.status, "prepared");
  assert.deepEqual(actions(), ["rename", "pause"]);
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
  assert.deepEqual(actions(), ["rename", "pause", "end", "resume"]);
  assert.deepEqual(actions(false), ["rename", "pause", "end"]);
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
    `${target("works", "tasks", "00000000-0000-4000-8000-000000bcde06.json")}.pending`,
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
    value: { ...detail.value, progress: null, definitionActions: [] },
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
  fs.unlinkSync(
    `${target("works", "tasks", "00000000-0000-4000-8000-000000bcde06.json")}.pending`,
  );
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
  assert.deepEqual(actions(), ["rename", "update"]);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  assert.deepEqual(end(), { status: "blocked", reason: "attempt_in_progress" });
  const launch = await prepareWorkHandoff(root, "direct");
  assert.equal(launch.status, "prepared");
  assert.deepEqual(actions(), ["rename", "pause"]);
  assert.deepEqual(end(), { status: "blocked", reason: "workspace_busy" });
  assert.equal(launch.launch.assertLive(), true);
  assert.equal(
    setAuthorizedWorkObjectivePaused(access, objective.objectiveId, true)
      .status,
    "saved",
  );
  const whileRunning = prepareAuthorizedWorkObjectiveResume(
    access,
    objective.objectiveId,
  );
  assert.equal(whileRunning.status, "available");
  assert.ok(whileRunning.value?.activeOnly);
  const taskBeforeResume = fs.readFileSync(
    target("works", "tasks", `${first.taskId}.json`),
  );
  assert.deepEqual(whileRunning.value.resume(access.revalidate), {
    status: "continued",
  });
  assert.deepEqual(
    fs.readFileSync(target("works", "tasks", `${first.taskId}.json`)),
    taskBeforeResume,
  );
  assert.equal(launch.launch.assertLive(), true);
  assert.equal(
    launch.settle({ cleanup: "confirmed", outcome: "failed" }).status,
    "settled",
  );
  assert.deepEqual(actions(), ["rename", "pause", "end"]);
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
            title: "試験の表示名",
            attempt: {
              attemptId: first.attemptId,
              state: "terminal",
              outcome: "failed",
            },
          },
          {
            taskId: "00000000-0000-4000-8000-000000bcde06",
            title: "試験の表示名",
            attempt: null,
          },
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
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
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
  assert.ok("discloseReadRetention" in result);
  assert.equal(result.discloseReadRetention?.(recovery), null);
  authorized = true;
  assert.equal({ ...result }.discloseReadRetention, undefined);
  const copy = Object.defineProperties(
    {},
    Object.getOwnPropertyDescriptors(result),
  );
  assert.equal(result.discloseReadRetention?.call(copy, recovery), null);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { ...result });
  assert.equal(
    result.discloseReadRetention?.({
      ...recovery,
      root: { directory: other.root },
    }),
    null,
  );
  const evidence = result.discloseReadRetention?.(recovery);
  assert.ok(evidence);
  assert.equal(
    evidence.targetId,
    `objective-progress.${objective.objectiveId}`,
  );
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
    observeWorkStore(root, coordination.workspaceId),
    coordination,
    {
      ...prepared.item,
      launchGeneration: prepared.launch.reference.generation,
    },
    revalidate,
  );
}

function queuedObjectiveStep(result: ReturnType<typeof advanceWorkObjective>) {
  assert.equal(result.status, "done");
  assert.equal(result.value.kind, "queued");
  return { taskId: result.value.taskId, attemptId: result.value.attemptId };
}

/** 取消と再搬送の確定後に元の保存先を見失っても、同じ試行の回復義務を保全する。 @trace PRL-IT-013 */
test("取消のロック解放時に保存先が差し替わると結果を開示しない", async (t) => {
  for (const kind of ["cancel"] as const) {
    await t.test(kind, (context) => {
      const { root, target, read } = fixture(context);
      const access = {
        root: { directory: root },
        principalId: "test-work-owner",
        revalidate: () => true,
      };
      const item = {
        taskId: "00000000-0000-4000-8000-000000bcde0b",
        attemptId: "original-attempt",
        workspaceId: "direct",
      };
      assert.equal(
        admitFixtureWork(
          root,
          { requester: testRequester, kind: "task", ...item },
          () => true,
        ).status,
        "queued",
      );
      const tasks = target("works", "tasks");
      const original = target("works", "tasks-original");
      const admission = target(
        "lock",
        scopeName("workspace-admission", "direct"),
      );
      const remove = fs.rmSync;
      let replaced = false;
      const replace = context.mock.method(
        fs,
        "rmSync",
        (...args: Parameters<typeof remove>) => {
          remove(...args);
          if (args[0] === admission && !replaced) {
            fs.renameSync(tasks, original);
            fs.mkdirSync(tasks);
            replaced = true;
          }
        },
      );
      try {
        const result = cancelAuthorizedWorkAttempt(access, item);
        assert.deepEqual(result, { status: "unconfirmed" });
      } finally {
        replace.mock.restore();
      }
      assert.equal(replaced, true);
      assert.deepEqual(fs.readdirSync(tasks), []);
      const stored = JSON.parse(
        fs.readFileSync(path.join(original, `${item.taskId}.json`), "utf8"),
      ).attempts;
      assert.equal(stored.length, 1);
      assert.equal(stored[0].id, item.attemptId);
      assert.equal(stored[0].state, "terminal");
      assert.equal(stored[0].outcome, "cancelled");
      assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
      const [recovery, ...others] = fs.readdirSync(target("recovery"));
      assert.ok(recovery);
      assert.deepEqual(others, []);
      assert.deepEqual(
        (read("recovery", recovery) as { source: unknown }).source,
        { kind: "attempt", ...item },
      );
      assert.deepEqual(fs.readdirSync(target("lock")), []);
    });
  }
});

/** 入口の認可確認後も、呼出し時の同じ試行だけに処置する。 @trace PRL-IT-013 */
test("取消は途中で変更された入力で別のQueueを選ばず、書込み前の失効を拒否する", (t) => {
  const { root, target, read } = fixture(t);
  const item = {
    taskId: "00000000-0000-4000-8000-000000bcde0b",
    attemptId: "original-attempt",
    workspaceId: "direct",
  };
  assert.equal(
    admitFixtureWork(
      root,
      { requester: testRequester, kind: "task", ...item },
      () => true,
    ).status,
    "queued",
  );
  let checks = 0;
  assert.deepEqual(
    cancelAuthorizedWorkAttempt(
      {
        root: { directory: root },
        principalId: "test-work-owner",
        revalidate: () => ++checks === 1,
      },
      item,
    ),
    { status: "blocked", reason: "not_authorized" },
  );
  assert.equal(checks, 2);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [
    { taskId: item.taskId, attemptId: item.attemptId },
  ]);
  checks = 0;
  const mutable = { ...item };
  assert.deepEqual(
    cancelAuthorizedWorkAttempt(
      {
        root: { directory: root },
        principalId: "test-work-owner",
        revalidate: () => {
          if (++checks === 2)
            Object.assign(mutable, {
              taskId: "00000000-0000-4000-8000-000000bcde02",
              attemptId: "different-attempt",
              workspaceId: isolated,
            });
          return true;
        },
      },
      mutable,
    ),
    { status: "cancelled", taskId: item.taskId, attemptId: item.attemptId },
  );
  assert.equal(mutable.workspaceId, isolated);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  assert.deepEqual(fs.readdirSync(target("lock")), []);
});

/** 元の回復先を失った場合は、別の保存先に回復の権限を残さない。 @trace PRL-IT-013 */
test("取消のロック解放時に回復先が差し替わっても新しい場所に書かない", (t) => {
  const { root, target, read } = fixture(t);
  const item = {
    taskId: "00000000-0000-4000-8000-000000bcde0b",
    attemptId: "original-attempt",
    workspaceId: "direct",
  };
  assert.equal(
    admitFixtureWork(
      root,
      { requester: testRequester, kind: "task", ...item },
      () => true,
    ).status,
    "queued",
  );
  const recovery = target("recovery");
  const original = target("recovery-original");
  const admission = target("lock", scopeName("workspace-admission", "direct"));
  const remove = fs.rmSync;
  let replaced = false;
  const replace = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      remove(...args);
      if (args[0] === admission && !replaced) {
        fs.renameSync(recovery, original);
        fs.mkdirSync(recovery);
        replaced = true;
      }
    },
  );
  try {
    assert.deepEqual(
      cancelAuthorizedWorkAttempt(
        {
          root: { directory: root },
          principalId: "test-work-owner",
          revalidate: () => true,
        },
        item,
      ),
      { status: "unconfirmed" },
    );
  } finally {
    replace.mock.restore();
  }
  assert.equal(replaced, true);
  assert.deepEqual(fs.readdirSync(recovery), []);
  assert.deepEqual(fs.readdirSync(original), []);
  assert.deepEqual(fs.readdirSync(target("lock")), []);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  assert.equal(
    loadTask(
      target("works", "tasks", `${item.taskId}.json`),
      item.taskId,
      workDefinitionLocations(root),
    ).task.attempts[0]?.outcome,
    "cancelled",
  );
});

/** 未発行の回復記録を公開せず、元ロックを保全する。 @trace PRL-IT-013 */
test("調停停止の短期ロック解放不明で回復先が消えたら回復IDを返さない", async (t) => {
  for (const afterCheck of [false, true])
    await t.test(
      afterCheck ? "回復先の最初の確認後" : "回復先の確認前",
      async (t) => {
        const { root, target } = fixture(t);
        assert.equal(
          admitFixtureWork(root, objective, () => true).status,
          "queued",
        );
        const start = await prepareWorkHandoff(root, "direct");
        assert.equal(start.status, "prepared");
        assert.equal(
          start.settle({ cleanup: "confirmed", outcome: "completed" }).status,
          "settled",
        );
        const name = scopeName("objective", objective.objectiveId);
        const lock = target("lock", name);
        const recovery = target("recovery");
        const original = target("recovery-original");
        const remove = fs.rmSync;
        const stat = fs.lstatSync;
        let releasing = false;
        let moved = false;
        const moveRecovery = () => {
          fs.renameSync(recovery, original);
          moved = true;
        };
        const observe = t.mock.method(
          fs,
          "lstatSync",
          (...args: Parameters<typeof stat>) => {
            if (
              afterCheck &&
              releasing &&
              !moved &&
              args[0] === recovery &&
              args[1] === undefined
            )
              moveRecovery();
            return stat(...args);
          },
        );
        const fault = t.mock.method(
          fs,
          "rmSync",
          (...args: Parameters<typeof remove>) => {
            if (args[0] === lock) {
              releasing = true;
              if (!afterCheck) moveRecovery();
              throw Error("test_release_unconfirmed");
            }
            return remove(...args);
          },
        );
        try {
          assert.deepEqual(
            setAuthorizedWorkObjectivePaused(
              {
                root: { directory: root },
                principalId: "test-work-owner",
                revalidate: () => true,
              },
              objective.objectiveId,
              true,
            ),
            { status: "unconfirmed", reason: "lock_unconfirmed" },
          );
        } finally {
          fault.mock.restore();
          observe.mock.restore();
        }
        assert.equal(moved, true);
        assert.equal(fs.existsSync(recovery), false);
        assert.deepEqual(fs.readdirSync(original), []);
        assert.deepEqual(fs.readdirSync(target("lock")), [name]);
        assert.equal(
          loadObjective(
            target("works", "objectives", `${objective.objectiveId}.json`),
            objective.objectiveId,
          ).objective.state,
          "paused",
        );
      },
    );
});

/** 同じ公開理由でも、調停の確定版・途中版と元ロックの実体は別々に照合する。 @trace PRL-IT-013 */
test("調停停止は解放不明でも未発行・途中版・確定版を区別する", async (t) => {
  for (const mode of ["not_issued", "unconfirmed", "confirmed"] as const) {
    await t.test(mode, async (t) => {
      const { root, target } = fixture(t);
      const pass = () => true;
      assert.equal(admitFixtureWork(root, objective, pass).status, "queued");
      const start = await prepareWorkHandoff(root, "direct");
      assert.equal(start.status, "prepared");
      assert.equal(
        start.settle({ cleanup: "confirmed", outcome: "completed" }).status,
        "settled",
      );
      const { objectiveId } = objective;
      const file = target("works", "objectives", `${objectiveId}.json`);
      const lock = target("lock", scopeName("objective", objectiveId));
      const rm = fs.rmSync;
      const rename = fs.renameSync;
      const release = t.mock.method(
        fs,
        "rmSync",
        (...args: Parameters<typeof rm>) => {
          if (args[0] === lock)
            throw Error("fixture_objective_release_unconfirmed");
          return rm(...args);
        },
      );
      const publish = t.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof rename>) => {
          if (mode === "unconfirmed" && args[1] === file)
            throw Error("fixture_objective_publication_unconfirmed");
          return rename(...args);
        },
      );
      try {
        const result = updateWorkObjectivePause(
          observeWorkRecords(root),
          objectiveId,
          mode !== "not_issued",
          pass,
        );
        assert.equal(result.status, "unconfirmed");
        assert.equal(result.reason, "lock_unconfirmed");
        assert.equal(result.retained.publication, mode);
        assert.equal(result.retained.locks.length, 1);
        assert.equal(result.retained.locks[0]?.name, path.basename(lock));
        assert.equal(
          result.retained.locks[0]?.generation,
          JSON.parse(fs.readFileSync(lock, "utf8")).generation,
        );
      } finally {
        release.mock.restore();
        publish.mock.restore();
      }
      assert.equal(fs.existsSync(lock), true);
      assert.equal(fs.existsSync(`${file}.pending`), mode === "unconfirmed");
      assert.equal(
        JSON.parse(fs.readFileSync(file, "utf8")).state,
        mode === "confirmed" ? "paused" : "running",
      );
    });
  }
});

/** 下見で特定したWorkspace以外へ調停の終了を送らない。 @trace PRL-IT-013 */
test("調停の下見後にWorkspaceだけが差し替わると終端を発行しない", async (t) => {
  const { root, target, read } = fixture(t);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const first = await prepareWorkHandoff(root, "direct");
  assert.equal(first.status, "prepared");
  assert.equal(
    first.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  queuedObjectiveStep(advanceFrom(root, first));
  const last = await prepareWorkHandoff(root, "direct");
  assert.equal(last.status, "prepared");
  assert.equal(
    last.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  const file = target("works", "objectives", `${objective.objectiveId}.json`);
  const original = target("workspaces", "direct-original");
  const workspace = target("workspaces", "direct");
  const openFile = fs.openSync;
  let readTarget = false;
  let replaced = false;
  const observe = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof openFile>) => {
      const value = openFile(...args);
      if (args[0] === file) readTarget = true;
      return value;
    },
  );
  try {
    const result = endAuthorizedWorkObjective(
      {
        root: { directory: root },
        principalId: "test-work-owner",
        revalidate: () => {
          if (readTarget && !replaced) {
            fs.renameSync(workspace, original);
            fs.mkdirSync(workspace);
            fs.copyFileSync(
              path.join(original, "queue.json"),
              path.join(workspace, "queue.json"),
            );
            replaced = true;
          }
          return true;
        },
      },
      objective.objectiveId,
    );
    assert.deepEqual(result, {
      status: "blocked",
      reason: "storage_unavailable",
    });
  } finally {
    observe.mock.restore();
  }
  assert.equal(replaced, true);
  assert.equal(
    (
      read("works", "objectives", `${objective.objectiveId}.json`) as {
        state: string;
      }
    ).state,
    "running",
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  assert.deepEqual(read("workspaces", "direct-original", "queue.json"), []);
  assert.deepEqual(fs.readdirSync(target("lock")), []);
  assert.deepEqual(fs.readdirSync(target("recovery")), []);
});

/** 調停終端の回復参照は末尾試行でなく元Objectiveのまま保つ。 @trace PRL-IT-013 */
test("調停の終端後に保存先が差し替わると結果を開示しない", async (t) => {
  const { root, target, read } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const first = await prepareWorkHandoff(root, "direct");
  assert.equal(first.status, "prepared");
  assert.equal(
    first.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  queuedObjectiveStep(advanceFrom(root, first));
  const last = await prepareWorkHandoff(root, "direct");
  assert.equal(last.status, "prepared");
  assert.equal(
    last.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  const objectives = target("works", "objectives");
  const original = target("works", "objectives-original");
  const dispatch = target("lock", scopeName("dispatch", "direct"));
  const remove = fs.rmSync;
  let replaced = false;
  const replace = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      remove(...args);
      if (args[0] === dispatch && !replaced) {
        fs.renameSync(objectives, original);
        fs.mkdirSync(objectives);
        replaced = true;
      }
    },
  );
  try {
    assert.deepEqual(
      endAuthorizedWorkObjective(access, objective.objectiveId),
      { status: "unconfirmed" },
    );
  } finally {
    replace.mock.restore();
  }
  assert.equal(replaced, true);
  assert.deepEqual(fs.readdirSync(objectives), []);
  assert.equal(
    JSON.parse(
      fs.readFileSync(
        path.join(original, `${objective.objectiveId}.json`),
        "utf8",
      ),
    ).state,
    "ended",
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  const [recovery, ...others] = fs.readdirSync(target("recovery"));
  assert.ok(recovery);
  assert.deepEqual(others, []);
  const { source } = read("recovery", recovery) as {
    source: {
      kind: string;
      objectiveId: string;
      publication: { state: string };
    };
  };
  assert.equal(source.kind, "objective-control");
  assert.equal(source.objectiveId, objective.objectiveId);
  assert.equal(source.publication.state, "ended");
  assert.deepEqual(fs.readdirSync(target("lock")), []);
});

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
        assert.equal(
          admitFixtureWork(root, objective, () => true).status,
          "queued",
        );
        const first = await prepareWorkHandoff(root, "direct");
        assert.equal(first.status, "prepared");
        assert.equal(
          first.settle({ cleanup: "confirmed", outcome: "completed" }).status,
          "settled",
        );
        queuedObjectiveStep(advanceFrom(root, first));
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
        const id = fixtureWriteRecoveryId(file);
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
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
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
  const next = queuedObjectiveStep(advanceFrom(root, started));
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
  const target = (...parts: string[]) =>
    parts[0] === "recovery" && parts.length === 2 && parts[1]
      ? locateFixtureWriteRecoveryFile(
          path.join(root, ".crdd", "recovery"),
          parts[1],
        )
      : path.join(root, ".crdd", ...parts);
  const write = (parts: string[], value: unknown) => {
    const stored =
      parts[0] === "works" &&
      (parts[1] === "tasks" || parts[1] === "objectives") &&
      value &&
      typeof value === "object"
        ? {
            title: "試験の表示名",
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
  write(["works", "objectives", "00000000-0000-4000-8000-000000bcde07.json"], {
    id: "00000000-0000-4000-8000-000000bcde07",
    taskIds: [
      "00000000-0000-4000-8000-000000bcde05",
      "00000000-0000-4000-8000-000000bcde06",
    ],
    state: "idle",
  });
  for (const [id, objectiveId] of [
    [
      "00000000-0000-4000-8000-000000bcde05",
      "00000000-0000-4000-8000-000000bcde07",
    ],
    [
      "00000000-0000-4000-8000-000000bcde06",
      "00000000-0000-4000-8000-000000bcde07",
    ],
    ["00000000-0000-4000-8000-000000bcde0b", null],
  ])
    write(["works", "tasks", `${id}.json`], { id, objectiveId, attempts: [] });
  return { root, target, read, write };
}

/**
 * 作業領域の確認中の認可失効を検証する。
 * @responsibility 書込み前の引渡し拒否とTask・Queueの維持を確認する。
 * @trace PRL-IT-013
 * @trace EST-IT-004
 * @boundary EST-IT-004=Related 2 Blocks: 作業領域の確認→再認可→試行の引渡し
 */
test("Worktreeの確認は実行枠内かつ短期保存ロック外で行い、失効後は引き渡さない", async (t) => {
  const { root, read, target } = fixture(t);
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  const before = read(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000bcde0b.json",
  );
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
  assert.deepEqual(
    read("works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json"),
    before,
  );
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
      if (
        String(args[1]) ===
        target("works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json")
      )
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
  const [recordName, ...extra] = fs.readdirSync(target("recovery"));
  assert.deepEqual(extra, []);
  assert.ok(recordName);
  const recoveryId = fixtureWriteRecoveryId(recordName);
  const recoveryAccess = { ...access, purpose: "recovery" };
  assert.deepEqual(readWorkWriteRecovery(recoveryAccess, recoveryId), {
    status: "unconfirmed",
  });
  allowed = true;
  const attempt = {
    kind: "attempt",
    taskId: single.taskId,
    attemptId: single.attemptId,
    workspaceId: "direct",
  };
  assert.deepEqual(readWorkWriteRecovery(recoveryAccess, recoveryId), {
    status: "recorded",
    lockCount: 1,
    gitIgnoreRecoveryRequired: false,
    attempt,
  });
  const lockName = scopeName("dispatch", "direct");
  const saved = JSON.parse(
    fs.readFileSync(target("recovery", recordName), "utf8"),
  );
  assert.deepEqual(fs.readdirSync(target("lock")), [lockName]);
  assert.equal(
    JSON.parse(fs.readFileSync(target("lock", lockName), "utf8")).generation,
    saved.locks[0].generation,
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
    assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
    const before = read(
      "works",
      "tasks",
      "00000000-0000-4000-8000-000000bcde0b.json",
    );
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
      assert.deepEqual(
        read("works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json"),
        before,
      );
      assert.deepEqual(read("workspaces", "direct", "queue.json"), beforeQueue);
      assert.deepEqual(fs.readdirSync(lockDirectory), []);
    } finally {
      observer.mock.restore();
    }
  }
});

test("一回の取出しでObjective所有を確定し、遅い再送はQueueに戻さない", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  try {
    assert.deepEqual(prepared.item, first);
    assert.equal(prepared.launch.assertLive(), true);
    assert.deepEqual(
      read("works", "objectives", "00000000-0000-4000-8000-000000bcde07.json"),
      {
        title: "試験の表示名",
        definition: objectiveDefinition,
        id: "00000000-0000-4000-8000-000000bcde07",
        taskIds: [
          "00000000-0000-4000-8000-000000bcde05",
          "00000000-0000-4000-8000-000000bcde06",
        ],
        requester: testRequester,
        state: "running",
        workspaceId: "direct",
        first,
      },
    );
    assert.deepEqual(
      read("works", "tasks", "00000000-0000-4000-8000-000000bcde05.json"),
      {
        title: "試験の表示名",
        definition: taskDefinition,
        id: "00000000-0000-4000-8000-000000bcde05",
        objectiveId: "00000000-0000-4000-8000-000000bcde07",
        attempts: [
          {
            id: first.attemptId,
            workspaceId: "direct",
            requester: testRequester,
            state: "dispatching",
            origin: "objective",
            coordination: first,
            launchGeneration: prepared.launch.reference.generation,
          },
        ],
      },
    );
    assert.deepEqual(
      admitFixtureWork(root, objective, () => true),
      {
        status: "blocked",
        reason: "task_in_use",
      },
    );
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
  write(["works", "objectives", "00000000-0000-4000-8000-000000bcde07.json"], {
    id: "00000000-0000-4000-8000-000000bcde07",
    taskIds: [
      "00000000-0000-4000-8000-000000bcde06",
      "00000000-0000-4000-8000-000000bcde05",
    ],
    dependencies: [
      {
        taskId: "00000000-0000-4000-8000-000000bcde06",
        requires: "00000000-0000-4000-8000-000000bcde05",
      },
    ],
    state: "idle",
  });
  const prior = {
    id: "previous-attempt",
    workspaceId: "direct",
    requester: { kind: "local", principalId: "test-work-owner" },
    origin: "objective",
    coordination: {
      taskId: "00000000-0000-4000-8000-000000bcde05",
      attemptId: "previous-first-attempt",
    },
    state: "terminal",
    launchGeneration: "previous-launch",
    outcome: "completed",
  };
  write(["works", "tasks", "00000000-0000-4000-8000-000000bcde06.json"], {
    id: "00000000-0000-4000-8000-000000bcde06",
    objectiveId: "00000000-0000-4000-8000-000000bcde07",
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
    admitFixtureWork(
      root,
      { ...objective, firstTaskId: "00000000-0000-4000-8000-000000bcde06" },
      () => true,
    ),
    {
      status: "blocked",
      reason: "dependencies_pending",
    },
  );
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  const start = await prepareWorkHandoff(root, "direct");
  assert.equal(start.status, "prepared");
  assert.deepEqual(start.definition, taskDefinition);
  assert.deepEqual(advanceFrom(root, start), {
    status: "busy",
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

  const next = queuedObjectiveStep(advanceFrom(root, start));
  assert.equal(next.taskId, "00000000-0000-4000-8000-000000bcde06");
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
  assert.deepEqual(advanceFrom(root, successor), {
    status: "done",
    value: { kind: "ended" },
  });
  assert.deepEqual(advanceFrom(root, successor), {
    status: "done",
    value: { kind: "ended" },
  });
  assert.equal(
    Object.hasOwn(
      read(
        "works",
        "objectives",
        "00000000-0000-4000-8000-000000bcde07.json",
      ) as object,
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
  write(["works", "objectives", "00000000-0000-4000-8000-000000bcde07.json"], {
    id: "00000000-0000-4000-8000-000000bcde07",
    taskIds: [
      "00000000-0000-4000-8000-000000bcde05",
      "00000000-0000-4000-8000-000000bcde06",
      "00000000-0000-4000-8000-000000bcde0c",
    ],
    dependencies: [
      {
        taskId: "00000000-0000-4000-8000-000000bcde06",
        requires: "00000000-0000-4000-8000-000000bcde05",
      },
      {
        taskId: "00000000-0000-4000-8000-000000bcde0c",
        requires: "00000000-0000-4000-8000-000000bcde06",
      },
    ],
    state: "idle",
  });
  write(["works", "tasks", "00000000-0000-4000-8000-000000bcde0c.json"], {
    id: "00000000-0000-4000-8000-000000bcde0c",
    objectiveId: "00000000-0000-4000-8000-000000bcde07",
    attempts: [],
  });
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const a = await prepareWorkHandoff(root, "direct");
  assert.equal(a.status, "prepared");
  assert.equal(
    a.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  const second = advanceFrom(root, a);
  queuedObjectiveStep(second);
  assert.deepEqual(advanceFrom(root, a), second);
  const b = await prepareWorkHandoff(root, "direct");
  assert.equal(b.status, "prepared");
  assert.equal(
    b.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  const stale = { status: "blocked", reason: "stale_completion" };
  const before = read(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000bcde0c.json",
  );
  assert.deepEqual(advanceFrom(root, a), stale);
  assert.deepEqual(
    advanceWorkObjective(
      observeWorkStore(root, advance.workspaceId),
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
  assert.deepEqual(
    read("works", "tasks", "00000000-0000-4000-8000-000000bcde0c.json"),
    before,
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  const thirdRecord = () =>
    read("works", "tasks", "00000000-0000-4000-8000-000000bcde0c.json") as {
      attempts: { id: string }[];
    };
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
  assert.equal(third.taskId, "00000000-0000-4000-8000-000000bcde0c");
  assert.equal(third.attemptId, savedThird);
  assert.deepEqual(queuedObjectiveStep(advanceFrom(root, b)), {
    taskId: third.taskId,
    attemptId: third.attemptId,
  });
  assert.deepEqual(advanceFrom(root, a), stale);
  const c = await prepareWorkHandoff(root, "direct");
  assert.equal(c.status, "prepared");
  assert.equal(
    c.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.deepEqual(advanceFrom(root, c), {
    status: "done",
    value: { kind: "ended" },
  });
});

test("調停停止中は後続を選ばず、再開後のQueue競合は同じAttemptだけを再登録する", async (t) => {
  const { root, read, target } = fixture(t);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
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
    assert.equal(
      interrupted.retained.item?.taskId,
      "00000000-0000-4000-8000-000000bcde06",
    );
    assert.equal(interrupted.retained.publication, "confirmed");
    assert.deepEqual(interrupted.retained.locks, []);
    assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  } finally {
    assert.equal(guard.lock.release(), true);
  }
  const retained = interrupted.retained.item;
  assert.ok(retained);
  assert.equal(retained.workspaceId, "direct");
  const item = { taskId: retained.taskId, attemptId: retained.attemptId };
  assert.deepEqual(queuedObjectiveStep(advanceFrom(root, prepared)), item);
  assert.deepEqual(queuedObjectiveStep(advanceFrom(root, prepared)), item);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [item]);
  const later = await prepareWorkHandoff(root, "direct");
  assert.equal(later.status, "prepared");
  assert.equal(
    later.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  const saved = read(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000bcde06.json",
  );
  assert.deepEqual(advanceFrom(root, prepared), {
    status: "blocked",
    reason: "stale_completion",
  });
  assert.deepEqual(
    read("works", "tasks", "00000000-0000-4000-8000-000000bcde06.json"),
    saved,
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
});

test("Task失敗で後続の投入もObjective所有権の解放もしない", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
  assert.deepEqual(
    read("works", "tasks", "00000000-0000-4000-8000-000000bcde06.json"),
    {
      title: "試験の表示名",
      definition: taskDefinition,
      id: "00000000-0000-4000-8000-000000bcde06",
      objectiveId: "00000000-0000-4000-8000-000000bcde07",
      attempts: [],
    },
  );
});

/** 公開した下見の値は再開権限の根拠にしない。 @trace PRL-IT-013 */
test("Objective再開は下見の表示を変更しても元の末尾だけを処置する", async (t) => {
  const { root, read } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const failed = await prepareWorkHandoff(root, "direct");
  assert.equal(failed.status, "prepared");
  assert.equal(
    failed.settle({ cleanup: "confirmed", outcome: "failed" }).status,
    "settled",
  );
  const resume = prepareAuthorizedWorkObjectiveResume(
    access,
    objective.objectiveId,
  );
  assert.equal(resume.status, "available");
  const { value } = resume;
  assert.deepEqual(value.previous, failed.item);
  const result = value.resume(() => {
    Object.assign(value.previous, {
      taskId: "00000000-0000-4000-8000-000000bcde0b",
      attemptId: "unrelated",
    });
    Object.assign(value.coordination.first, {
      taskId: "00000000-0000-4000-8000-000000bcde09",
    });
    return true;
  });
  assert.equal(result.status, "queued");
  assert.equal(result.taskId, failed.item.taskId);
  assert.notEqual(result.attemptId, failed.item.attemptId);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [
    { taskId: result.taskId, attemptId: result.attemptId },
  ]);
  assert.deepEqual(read("workspaces", isolated, "queue.json"), []);
  assert.deepEqual(
    value.resume(() => true),
    { status: "blocked", reason: "attempt_not_retryable" },
  );
});

test("取り残された受付を別の利用者が継続すると、起動前の試行に限り継続した利用者を開始者にする", async (t) => {
  const { root, read, target: fileAt } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const first = await prepareWorkHandoff(root, "direct");
  assert.equal(first.status, "prepared");
  assert.equal(
    first.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  const next = queuedObjectiveStep(advanceFrom(root, first));
  // 後続のTaskの保存だけが確定し、待機行列への登録が失われた状態を作る。
  fs.writeFileSync(fileAt("workspaces", "direct", "queue.json"), "[]\n");
  const resume = prepareAuthorizedWorkObjectiveResume(
    access,
    objective.objectiveId,
  );
  assert.equal(resume.status, "available");
  const other = { kind: "local", principalId: "other-work-owner" } as const;
  const result = resume.value.resume(() => true, other);
  assert.equal(result.status, "queued");
  const task = read("works", "tasks", `${next.taskId}.json`) as {
    attempts: { id: string; requester?: unknown; launchGeneration?: string }[];
  };
  const resumed = task.attempts.find(({ id }) => id === next.attemptId);
  assert.equal(task.attempts.length, 1);
  assert.deepEqual(resumed?.requester, other);
  assert.equal(resumed?.launchGeneration, undefined);
  // 起動済みの試行は付け替えない。
  const launched = read("works", "tasks", `${first.item.taskId}.json`) as {
    attempts: { id: string; requester?: unknown }[];
  };
  assert.deepEqual(
    launched.attempts.find(({ id }) => id === first.item.attemptId)?.requester,
    testRequester,
  );
  assert.deepEqual(
    (
      read("works", "objectives", `${objective.objectiveId}.json`) as {
        requester?: unknown;
      }
    ).requester,
    other,
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [next]);
});

test("待機行列に載ったまま起動していない試行も、別の利用者の継続で継続した利用者を開始者にする", async (t) => {
  const { root, read } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const first = await prepareWorkHandoff(root, "direct");
  assert.equal(first.status, "prepared");
  assert.equal(
    first.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  const next = queuedObjectiveStep(advanceFrom(root, first));
  // 後続の試行は待機行列に載ったまま、まだ起動していない。
  const queue = read("workspaces", "direct", "queue.json");
  assert.deepEqual(queue, [next]);
  const resume = prepareAuthorizedWorkObjectiveResume(
    access,
    objective.objectiveId,
  );
  assert.equal(resume.status, "available");
  const other = { kind: "local", principalId: "other-work-owner" } as const;
  const result = resume.value.resume(() => true, other);
  assert.equal(result.status, "queued", JSON.stringify(result));
  const task = read("works", "tasks", `${next.taskId}.json`) as {
    attempts: { id: string; requester?: unknown; launchGeneration?: string }[];
  };
  const resumed = task.attempts.find(({ id }) => id === next.attemptId);
  assert.equal(task.attempts.length, 1);
  assert.deepEqual(resumed?.requester, other);
  assert.equal(resumed?.launchGeneration, undefined);
  // 待機行列は変えない。
  assert.deepEqual(read("workspaces", "direct", "queue.json"), queue);
});

test("起動の引渡しは、評価時に読んだ開始者と保存済みの開始者が違えば起動しない", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  const task = read("works", "tasks", `${single.taskId}.json`);
  const queue = read("workspaces", "direct", "queue.json");
  const handoff = await prepareAuthorizedWorkHandoff(
    {
      root: { directory: root },
      principalId: "test-work-owner",
      revalidate: () => true,
      confirmWorkspace: () => true,
    },
    "direct",
    { taskId: single.taskId, attemptId: single.attemptId },
    "standalone",
    undefined,
    undefined,
    undefined,
    { kind: "local", principalId: "other-work-owner" },
  );
  assert.deepEqual(handoff, {
    status: "blocked",
    reason: "attempt_generation_changed",
  });
  assert.deepEqual(read("works", "tasks", `${single.taskId}.json`), task);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), queue);
  // 同じ開始者なら、同じ試行をそのまま引き渡す。
  const same = await prepareAuthorizedWorkHandoff(
    {
      root: { directory: root },
      principalId: "test-work-owner",
      revalidate: () => true,
      confirmWorkspace: () => true,
    },
    "direct",
    { taskId: single.taskId, attemptId: single.attemptId },
    "standalone",
    undefined,
    undefined,
    undefined,
    testRequester,
  );
  assert.equal(same.status, "prepared");
  assert.equal(
    same.settle({ cleanup: "confirmed", outcome: "cancelled" }).status,
    "settled",
  );
});

test("失効で閉じる処理も、評価時に読んだ開始者と保存済みの開始者が違えば何も書かない", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  const task = read("works", "tasks", `${single.taskId}.json`);
  const queue = read("workspaces", "direct", "queue.json");
  const close = (expectedRequester: { kind: "local"; principalId: string }) =>
    prepareAuthorizedWorkHandoff(
      {
        root: { directory: root },
        principalId: "test-work-owner",
        revalidate: () => true,
        confirmWorkspace: () => ({ refused: "start_authorization_lapsed" }),
      },
      "direct",
      { taskId: single.taskId, attemptId: single.attemptId },
      "standalone",
      undefined,
      undefined,
      undefined,
      expectedRequester,
    );
  // 評価の後に開始者を付け替えた試行は、前の開始者の失効で閉じない。
  assert.deepEqual(
    await close({ kind: "local", principalId: "other-work-owner" }),
    {
      status: "blocked",
      reason: "attempt_generation_changed",
    },
  );
  assert.deepEqual(read("works", "tasks", `${single.taskId}.json`), task);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), queue);
  // 同じ開始者なら、同じ試行を失効の失敗で閉じる。
  assert.deepEqual(await close(testRequester), {
    status: "blocked",
    reason: "workspace_unavailable",
    failureReason: "start_authorization_lapsed",
  });
  const closed = read("works", "tasks", `${single.taskId}.json`) as {
    attempts: { state: string; failureReason?: string }[];
  };
  assert.equal(closed.attempts[0]?.state, "terminal");
  assert.equal(closed.attempts[0]?.failureReason, "start_authorization_lapsed");
});

test("停止中のObjectiveの再開は失敗した同じ末尾から一件だけ採番する", async (t) => {
  const { root, read, target: fileAt } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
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
  const target = prepareAuthorizedWorkObjectiveResume(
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
  const failedTask = loadTask(
    taskFile,
    previous.taskId,
    workDefinitionLocations(root),
  ).task;
  const beforeObjective = loadObjective(
    objectiveFile,
    objective.objectiveId,
  ).objective;
  const peer = { ...single, workspaceId: isolated };
  assert.equal(admitFixtureWork(root, peer, () => true).status, "queued");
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
  const resumed = queuedObjectiveStep(
    resumeWorkObjective(
      observeWorkStore(root, coordination.workspaceId),
      coordination,
      previous,
      access.revalidate,
      () => {},
    ),
  );
  assert.equal(resumed.taskId, previous.taskId);
  assert.notEqual(resumed.attemptId, previous.attemptId);
  assert.deepEqual(
    resumeWorkObjective(
      observeWorkStore(root, coordination.workspaceId),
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
  const retried = loadTask(
    taskFile,
    previous.taskId,
    workDefinitionLocations(root),
  ).task;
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
    const interruption = resumeFromFixture(
      access,
      coordination,
      resumed,
      false,
      () => true,
    );
    assert.equal(interruption.status, "unconfirmed");
    recoveryId =
      "recoveryId" in interruption ? interruption.recoveryId : undefined;
  } finally {
    fault.mock.restore();
  }
  const durable = prepareAuthorizedWorkObjectiveResume(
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
    observeWorkStore(root, durable.value.coordination.workspaceId),
    durable.value.coordination,
    durable.value.previous,
    access.revalidate,
    () => {},
  );
  assert.deepEqual(queuedObjectiveStep(replay), durable.value.previous);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), [
    durable.value.previous,
  ]);
});

/** 確定したTaskと途中のObjectiveを区別し、Queueを発行せず同じ試行に結び付ける。 @trace PRL-IT-013 */
test("再開でTask確定後にObjectiveの出版が止まれば同じ試行を保全する", async (t) => {
  for (const boundary of ["storage", "public"] as const) {
    await t.test(boundary, async (t) => {
      const { root, target, read } = fixture(t);
      const access = {
        root: { directory: root },
        principalId: "test-work-owner",
        revalidate: () => true,
      };
      assert.equal(
        admitFixtureWork(root, objective, access.revalidate).status,
        "queued",
      );
      const run = await prepareWorkHandoff(root, "direct");
      assert.equal(run.status, "prepared");
      assert.equal(
        run.settle({ cleanup: "confirmed", outcome: "failed" }).status,
        "settled",
      );
      const { objectiveId } = objective;
      assert.equal(
        setAuthorizedWorkObjectivePaused(access, objectiveId, true).status,
        "saved",
      );
      const file = target("works", "objectives", `${objectiveId}.json`);
      const taskFile = target("works", "tasks", `${run.item.taskId}.json`);
      const queue = target("workspaces", "direct", "queue.json");
      const queueBefore = fs.readFileSync(queue);
      const open = fs.openSync;
      let queuePublications = 0;
      const countQueuePublications = t.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          if (args[0] === `${queue}.pending` && args[1] === "wx")
            queuePublications++;
          return open(...args);
        },
      );
      const rename = fs.renameSync;
      const stop = t.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof rename>) => {
          if (args[1] === file)
            throw Error("fixture_objective_resume_unconfirmed");
          return rename(...args);
        },
      );
      try {
        const result =
          boundary === "storage"
            ? resumeWorkObjective(
                observeWorkStore(root, "direct"),
                advance,
                run.item,
                access.revalidate,
                () => {},
              )
            : resumeFromFixture(
                access,
                advance,
                run.item,
                false,
                access.revalidate,
              );
        assert.equal(result.status, "unconfirmed");
        assert.ok("reason" in result);
        assert.equal(result.reason, "publication_unconfirmed");
        const { attempts } = loadTask(
          taskFile,
          run.item.taskId,
          workDefinitionLocations(root),
        ).task;
        assert.equal(attempts.length, 2);
        const successor = attempts.at(-1);
        assert.equal(successor?.state, "accepted");
        assert.notEqual(successor.id, run.item.attemptId);
        const item = {
          taskId: run.item.taskId,
          attemptId: successor.id,
          workspaceId: "direct",
        };
        if (boundary === "storage") {
          assert.ok("retained" in result);
          assert.deepEqual(result.retained.item, item);
          assert.equal(result.retained.publication, "unconfirmed");
          assert.deepEqual(result.retained.locks, []);
        } else {
          assert.ok(!("retained" in result));
          assert.ok(result.recoveryId);
          const recovery = readWorkWriteRecovery(
            { ...access, purpose: "recovery" },
            result.recoveryId,
          );
          assert.equal(recovery.status, "recorded");
          assert.deepEqual(recovery.attempt, { kind: "attempt", ...item });
          assert.equal(recovery.objectiveControl?.objectiveId, objectiveId);
          assert.equal(
            recovery.objectiveControl?.publication?.state,
            "running",
          );
        }
      } finally {
        stop.mock.restore();
        countQueuePublications.mock.restore();
      }
      assert.equal(loadObjective(file, objectiveId).objective.state, "paused");
      assert.equal(
        JSON.parse(fs.readFileSync(`${file}.pending`, "utf8")).state,
        "running",
      );
      assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
      assert.deepEqual(fs.readFileSync(queue), queueBefore);
      assert.equal(queuePublications, 0);
      assert.equal(fs.existsSync(`${queue}.pending`), false);
    });
  }
});

test("Objectiveの進行復帰後にWorkspace実行枠の解放が不明なら同じ出版とロックを照会できる", async (t) => {
  const { root, target } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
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
  const resume = prepareAuthorizedWorkObjectiveResume(
    access,
    objective.objectiveId,
  );
  assert.equal(resume.status, "available");
  assert.ok(resume.value);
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
  let result: ReturnType<typeof resume.value.resume>;
  try {
    result = resume.value.resume(() => true);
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
  ) => resumeFromFixture(access, coordination, previous, false, () => true);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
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
    target("works", "tasks", "00000000-0000-4000-8000-000000bcde05.json"),
    first.taskId,
    workDefinitionLocations(root),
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
  assert.deepEqual(retry(next), { status: "queued", ...next });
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
  // 停止した末尾は、継続判断と同じく停止世代を指定した調停の再開で戻す。
  assert.equal(
    setAuthorizedWorkObjectivePaused(access, coordination.objectiveId, true)
      .status,
    "saved",
  );
  assert.deepEqual(
    writeAuthorizedObjectiveStep(
      access,
      coordination,
      undefined,
      (store, coordination, check, capture) =>
        resumeWorkObjective(
          store,
          coordination,
          next,
          check,
          capture,
          false,
          firstLaunch.launch.reference.generation,
        ),
    ),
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
  const following = queuedObjectiveStep(advanceFrom(root, recovered));
  assert.equal(following.taskId, "00000000-0000-4000-8000-000000bcde06");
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
  assert.deepEqual(advanceFrom(root, last), {
    status: "done",
    value: { kind: "ended" },
  });
  const state = loadObjective(
    target("works", "objectives", "00000000-0000-4000-8000-000000bcde07.json"),
    coordination.objectiveId,
  ).objective;
  assert.equal(state.state, "ended");
  assert.deepEqual(state.first, first);
  assert.deepEqual(
    loadTask(
      target("works", "tasks", "00000000-0000-4000-8000-000000bcde06.json"),
      "00000000-0000-4000-8000-000000bcde06",
      workDefinitionLocations(root),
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
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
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
    const result = resumeFromFixture(
      access,
      coordination,
      first,
      false,
      () => true,
    );
    assert.equal(result.status, "unconfirmed");
    assert.ok("recoveryId" in result && result.recoveryId);
    const saved = loadTask(
      target("works", "tasks", "00000000-0000-4000-8000-000000bcde05.json"),
      first.taskId,
      workDefinitionLocations(root),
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
  const file = ["works", "tasks", "00000000-0000-4000-8000-000000bcde05.json"];
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const failed = await prepareWorkHandoff(root, "direct");
  assert.equal(failed.status, "prepared");
  assert.equal(
    failed.settle({ cleanup: "confirmed", outcome: "failed" }).status,
    "settled",
  );
  const next = resumeFromFixture(access, scope, first, false, () => true);
  assert.equal(next.status, "queued");
  const saved = loadTask(
    target(...file),
    first.taskId,
    workDefinitionLocations(root),
  ).task;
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
  write(["works", "objectives", "00000000-0000-4000-8000-000000bcde07.json"], {
    id: "00000000-0000-4000-8000-000000bcde07",
    taskIds: [
      "00000000-0000-4000-8000-000000bcde05",
      "00000000-0000-4000-8000-000000bcde06",
    ],
    dependencies: [
      {
        taskId: "00000000-0000-4000-8000-000000bcde06",
        requires: "00000000-0000-4000-8000-000000bcde0b",
      },
    ],
    state: "idle",
  });
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  assert.deepEqual(
    admitFixtureWork(root, objective, () => true),
    {
      status: "blocked",
      reason: "dependencies_pending",
    },
  );
  const dependency = await prepareWorkHandoff(root, "direct");
  assert.equal(dependency.status, "prepared");
  assert.equal(dependency.item.taskId, single.taskId);
  assert.equal(
    dependency.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  assert.equal(
    prepared.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.equal(
    admitFixtureWork(
      root,
      { ...single, attemptId: "new-external-attempt" },
      () => true,
    ).status,
    "queued",
  );
  queuedObjectiveStep(advanceFrom(root, prepared));
  const next = await prepareWorkHandoff(root, "direct");
  assert.equal(next.status, "prepared");
  assert.equal(next.item.taskId, "00000000-0000-4000-8000-000000bcde06");
  assert.equal(
    next.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
});

test("前回調停から遅れた停止・再開は同じWorkspaceで始めた次の調停を変更しない", async (t) => {
  const { root, write } = fixture(t);
  write(["works", "objectives", "00000000-0000-4000-8000-000000bcde07.json"], {
    id: "00000000-0000-4000-8000-000000bcde07",
    taskIds: ["00000000-0000-4000-8000-000000bcde05"],
    state: "idle",
  });
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const start = await prepareWorkHandoff(root, "direct");
  assert.equal(start.status, "prepared");
  assert.equal(
    start.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  assert.deepEqual(advanceFrom(root, start), {
    status: "done",
    value: { kind: "ended" },
  });
  assert.equal(
    admitFixtureWork(
      root,
      { ...objective, attemptId: "second-round" },
      () => true,
    ).status,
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
      assert.equal(
        admitFixtureWork(root, objective, () => true).status,
        "queued",
      );
    else
      fs.writeFileSync(
        target(
          "works",
          "tasks",
          "00000000-0000-4000-8000-000000bcde05.json.pending",
        ),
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
          ? admitFixtureWork(root, objective, () => true)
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
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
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
    assert.deepEqual(
      admitFixtureWork(root, objective, () => true),
      {
        status: "blocked",
        reason: "task_in_use",
      },
    );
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

test("Queue除去の待機中に実行枠を確認できなくなったら元Attemptを保全し、別Workspaceは続けられる", async (t) => {
  const { root, target, read, write } = fixture(t);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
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
    const pending = prepareWorkHandoff(root, "direct");
    const dispatch = target("lock", scopeName("dispatch", "direct"));
    assert.ok(fs.existsSync(dispatch));
    const lstat = fs.lstatSync;
    let observations = 0;
    const fault = t.mock.method(
      fs,
      "lstatSync",
      (...args: Parameters<typeof lstat>) => {
        if (args[0] === dispatch) {
          observations += 1;
          throw Error("fixture_dispatch_unobservable");
        }
        return lstat(...args);
      },
    );
    const failed = await pending.finally(() => fault.mock.restore());
    assert.ok(observations > 0);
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
      admitFixtureWork(root, { ...single, workspaceId: isolated }, () => true)
        .status,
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
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
      fixtureWriteRecoveryId(name),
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

test("再試行の認可確認中に期限へ達したら元のQueue行を除去しない", async (t) => {
  const { root, target, read } = fixture(t);
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  const queueName = scopeName("queue", "direct");
  const guard = acquireLock({
    directory: target("lock"),
    name: queueName,
    identity: "fixture-contender",
  });
  assert.equal(guard.status, "acquired");
  const open = fs.openSync;
  let queueOpens = 0;
  const attempt = { taskId: single.taskId, attemptId: single.attemptId };
  const observedOpen = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === target("lock", queueName) && args[1] === "wx+")
        queueOpens++;
      return open(...args);
    },
  );
  const now = performance.now.bind(performance);
  let elapsed = 0;
  let released = false;
  const clock = t.mock.method(performance, "now", () => now() + elapsed);
  try {
    const result = await prepareAuthorizedWorkHandoff(
      {
        root: { directory: root },
        principalId: "test-work-owner",
        revalidate: () => {
          if (queueOpens === 1 && !released) {
            released = guard.lock.release();
            assert.equal(released, true);
            elapsed = 10_000;
          }
          return true;
        },
        confirmWorkspace: () => true,
      },
      "direct",
      attempt,
    );
    if (result.status === "prepared")
      result.settle({ cleanup: "confirmed", outcome: "failed" });
    assert.equal(released, true);
    assert.equal(queueOpens, 1);
    assert.equal(result.status, "unconfirmed");
    assert.deepEqual(result.item, attempt);
    assert.ok(result.reference);
    assert.ok(result.recoveryId);
    assert.deepEqual(read("workspaces", "direct", "queue.json"), [attempt]);
  } finally {
    clock.mock.restore();
    observedOpen.mock.restore();
    if (!released) assert.equal(guard.lock.release(), true);
  }
});

/** Objectiveの引渡しはロック待ちの失効を成功に変えず、元の試行だけを回復に結ぶ。 @trace PRL-IT-013 */
test("Objectiveの引渡しがQueue待機中に失効しても元の試行と回復を保全する", async (t) => {
  const { root, target, read } = fixture(t);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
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
      fixtureWriteRecoveryId(name),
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
  write(["works", "objectives", "00000000-0000-4000-8000-000000bcde08.json"], {
    id: "00000000-0000-4000-8000-000000bcde08",
    taskIds: ["00000000-0000-4000-8000-000000bcde0a"],
    state: "idle",
  });
  write(["works", "tasks", "00000000-0000-4000-8000-000000bcde0a.json"], {
    id: "00000000-0000-4000-8000-000000bcde0a",
    objectiveId: "00000000-0000-4000-8000-000000bcde08",
    attempts: [],
  });
  const second = {
    ...objective,
    objectiveId: "00000000-0000-4000-8000-000000bcde08",
    firstTaskId: "00000000-0000-4000-8000-000000bcde0a",
    attemptId: "second-attempt",
  };
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  assert.equal(admitFixtureWork(root, second, () => true).status, "queued");
  const observeSecond = () => ({
    objective: read(
      "works",
      "objectives",
      "00000000-0000-4000-8000-000000bcde08.json",
    ),
    task: read("works", "tasks", "00000000-0000-4000-8000-000000bcde0a.json"),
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
  write(["works", "objectives", "00000000-0000-4000-8000-000000bcde07.json"], {
    id: "00000000-0000-4000-8000-000000bcde07",
    taskIds: [
      "00000000-0000-4000-8000-000000bcde05",
      "00000000-0000-4000-8000-000000bcde06",
    ],
    state: "paused",
    workspaceId: "direct",
    requester: { kind: "local", principalId: "test-work-owner" },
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
  const before = read(
    "works",
    "objectives",
    "00000000-0000-4000-8000-000000bcde07.json",
  );
  assert.equal(
    admitFixtureWork(
      root,
      { ...single, taskId: "00000000-0000-4000-8000-000000bcde06" },
      () => true,
    ).status,
    "queued",
  );
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  try {
    assert.deepEqual(
      read("works", "objectives", "00000000-0000-4000-8000-000000bcde07.json"),
      before,
    );
  } finally {
    assert.equal(
      prepared.settle({ cleanup: "confirmed", outcome: "completed" }).status,
      "settled",
    );
  }
});

test("別Objectiveの読取り中の置換は出版前に止まり、Workspace実行枠を残さない", async (t) => {
  const { root, target, read, write } = fixture(t);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const other = {
    id: "00000000-0000-4000-8000-000000bcde08",
    taskIds: ["00000000-0000-4000-8000-000000bcde09"],
    state: "idle",
  };
  write(
    ["works", "objectives", "00000000-0000-4000-8000-000000bcde08.json"],
    other,
  );
  write(["00000000-0000-4000-8000-000000bcde01.json"], {
    ...other,
    title: "試験の表示名",
    definition: { ...objectiveDefinition, purpose: "別の定義" },
  });
  const open = fs.openSync;
  let replaced = false;
  fs.openSync = ((...args: Parameters<typeof fs.openSync>) => {
    if (
      args[0] ===
        target(
          "works",
          "objectives",
          "00000000-0000-4000-8000-000000bcde08.json",
        ) &&
      args[1] === "r"
    ) {
      fs.openSync = open;
      fs.renameSync(
        target("00000000-0000-4000-8000-000000bcde01.json"),
        args[0],
      );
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
  const parts = [
    "works",
    "objectives",
    "00000000-0000-4000-8000-000000bcde08.json.pending",
  ];
  const pending = {
    title: "試験の表示名",
    definition: objectiveDefinition,
    id: "00000000-0000-4000-8000-000000bcde08",
    taskIds: ["00000000-0000-4000-8000-000000bcde09"],
    state: "running",
    requester: { kind: "local", principalId: "test-work-owner" },
    workspaceId: "direct",
    first: {
      taskId: "00000000-0000-4000-8000-000000bcde09",
      attemptId: "other-attempt",
    },
  };
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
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
  write(
    [
      "works",
      "objectives",
      "00000000-0000-4000-8000-000000bcde03.json.pending",
    ],
    {
      id: "00000000-0000-4000-8000-000000bcde03",
      taskIds: [],
      state: "idle",
    },
  );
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
  const file = [
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000bcde04.json.pending",
  ];
  const draft = {
    id: "00000000-0000-4000-8000-000000bcde04",
    objectiveId: null,
    attempts: [],
  };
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
        requester: { kind: "local", principalId: "test-work-owner" },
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
test("Host Process: 別プロセスから同じWorkspaceを取っても一件しか引渡しを準備しない", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  const moduleUrl = new URL("../../src/attempt/handoff.ts", import.meta.url)
    .href;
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

test("Host Process: 実子の停止確認後に同じAttemptを再開し、古い起動通知では新しい実行枠を解放しない", async (t) => {
  const { root, target, read } = fixture(t);
  const item = { taskId: single.taskId, attemptId: single.attemptId };
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
    target("works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json"),
    single.taskId,
    workDefinitionLocations(root),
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
      resumeFixtureWork(root, { ...item, workspaceId: "direct" }),
      { status: "done", value: { status: "queued", ...item } },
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
  const file = target(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000bcde0b.json",
  );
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
  assert.deepEqual(
    read("works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json"),
    {
      title: "試験の表示名",
      definition: taskDefinition,
      id: "00000000-0000-4000-8000-000000bcde0b",
      objectiveId: null,
      attempts: [
        {
          id: item.attemptId,
          workspaceId: "direct",
          requester: testRequester,
          state: "terminal",
          origin: "task",
          launchGeneration: second.launch.reference.generation,
          outcome: "completed",
        },
      ],
    },
  );
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  const files = [
    file,
    target("works", "tasks", "00000000-0000-4000-8000-000000bcde05.json"),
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
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  const { item, launch } = prepared;
  const before = read(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000bcde0b.json",
  );
  const stopped = prepared.settle({ cleanup: "unconfirmed" });
  assert.equal(stopped.status, "unconfirmed");
  assert.ok(stopped.recoveryId);
  assert.deepEqual(stopped, {
    status: "unconfirmed",
    item,
    reference: launch.reference,
    recoveryId: stopped.recoveryId,
  });
  assert.deepEqual(
    read("works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json"),
    before,
  );
  assert.deepEqual(
    readWorkAttemptState(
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
  assert.deepEqual(
    resumeFixtureWork(root, { ...item, workspaceId: "direct" }),
    {
      status: "blocked",
      reason: "attempt_not_resumable",
    },
  );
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
    assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
    const prepared = await prepareWorkHandoff(root, "direct");
    assert.equal(prepared.status, "prepared");
    const before = read(
      "works",
      "tasks",
      "00000000-0000-4000-8000-000000bcde0b.json",
    );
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
    assert.deepEqual(
      read("works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json"),
      before,
    );
    assert.deepEqual(
      readWorkAttemptState(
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
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
  const before = read(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000bcde0b.json",
  );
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
  assert.deepEqual(
    read("works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json"),
    before,
  );
  assert.equal(cleanup.isCurrent(), true);
  authorized = true;
  tryHostReservation = () =>
    assert.equal(cleanup.bindHostOperation("OP-000101"), null);
  assert.deepEqual(cleanup.settleBeforeHost("failed").result, {
    status: "settled",
    state: "terminal",
    item: prepared.item,
  });
  const saved = read(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000bcde0b.json",
  ) as {
    attempts: { outcome?: string }[];
  };
  assert.equal(saved.attempts[0]?.outcome, "failed");
  assert.equal(prepared.launch.assertLive(), false);
});

function refuseWorkHandoff(
  root: string,
  requested: Parameters<typeof prepareAuthorizedWorkHandoff>[2],
  reason: string,
  requiredOrigin?: Parameters<typeof prepareAuthorizedWorkHandoff>[3],
) {
  return prepareAuthorizedWorkHandoff(
    {
      root: { directory: root },
      principalId: "test-work-owner",
      revalidate: () => true,
      confirmWorkspace: () => ({ refused: reason }),
    },
    "direct",
    requested,
    requiredOrigin,
  );
}

test("待機で解消しない拒否は指定の単発試行を起動せず失敗で閉じ、待機行列から外す", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  const pair = { taskId: single.taskId, attemptId: single.attemptId };
  // 指定がなければ誰の試行も閉じない。
  assert.deepEqual(
    await prepareAuthorizedWorkHandoff(
      {
        root: { directory: root },
        principalId: "test-work-owner",
        revalidate: () => true,
        confirmWorkspace: () => ({ refused: "workspace_unavailable" }),
      },
      "direct",
    ),
    { status: "blocked", reason: "workspace_unavailable" },
  );
  // 形式に合わない理由は失敗理由として扱わない。
  assert.deepEqual(await refuseWorkHandoff(root, pair, "Not A Code"), {
    status: "blocked",
    reason: "workspace_unavailable",
  });
  assert.deepEqual(
    await refuseWorkHandoff(root, pair, "workspace_submodule_unexpanded"),
    {
      status: "blocked",
      reason: "workspace_unavailable",
      failureReason: "workspace_submodule_unexpanded",
    },
  );
  const saved = read("works", "tasks", `${single.taskId}.json`) as {
    attempts: {
      state: string;
      outcome?: string;
      failureReason?: string;
      launchGeneration?: string;
    }[];
  };
  assert.equal(saved.attempts[0]?.state, "terminal");
  assert.equal(saved.attempts[0]?.outcome, "failed");
  assert.equal(
    saved.attempts[0]?.failureReason,
    "workspace_submodule_unexpanded",
  );
  assert.equal(saved.attempts[0]?.launchGeneration, undefined);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  const observed = readWorkAttemptState(
    {
      root: { directory: root },
      principalId: "test-work-owner",
      revalidate: () => true,
    },
    single.taskId,
    single.attemptId,
  );
  assert.equal(observed.status, "available");
  assert.equal(
    observed.status === "available" &&
      observed.value.state === "terminal" &&
      observed.value.failureReason,
    "workspace_submodule_unexpanded",
  );
  // 同じ試行は再び取り出されず、二度目の拒否でも書き換えない。
  assert.deepEqual(await refuseWorkHandoff(root, pair, "workspace_changed"), {
    status: "blocked",
    reason: "empty",
  });
});

test("開始待ちの先頭を失敗で閉じるとObjectiveは開始前へ戻り、最後の試行と理由を示して再開始できる", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  assert.deepEqual(
    await refuseWorkHandoff(root, first, "workspace_changed", {
      objectiveId: objective.objectiveId,
      first,
      firstLaunch: true,
    }),
    {
      status: "blocked",
      reason: "workspace_unavailable",
      failureReason: "workspace_changed",
    },
  );
  const saved = read(
    "works",
    "objectives",
    `${objective.objectiveId}.json`,
  ) as {
    state: string;
    workspaceId?: string;
    first?: unknown;
    released?: unknown;
  };
  assert.equal(saved.state, "idle");
  assert.equal(saved.workspaceId, undefined);
  assert.equal(saved.first, undefined);
  assert.equal(saved.released, true);
  const progress = readAuthorizedWorkObjectiveProgress(
    access,
    objective.objectiveId,
  );
  assert.equal(progress.status, "available");
  const shown =
    progress.status === "available" &&
    progress.value.tasks.find((task) => task.taskId === first.taskId)?.attempt;
  assert.ok(shown && shown.state === "terminal");
  assert.equal(shown.outcome, "failed");
  assert.equal(shown.failureReason, "workspace_changed");
  // 開始前へ戻ったので、同じObjectiveを新しい試行で開始でき、解放済みの印は消える。
  assert.equal(
    admitFixtureWork(
      root,
      { ...objective, attemptId: "second-attempt" },
      () => true,
    ).status,
    "queued",
  );
  const restarted = read(
    "works",
    "objectives",
    `${objective.objectiveId}.json`,
  ) as { state: string; released?: unknown };
  assert.equal(restarted.state, "waiting");
  assert.equal(restarted.released, undefined);
});

test("引渡し後に起動前で失敗したObjectiveの先頭は、実行枠を解放する前に開始前へ戻る", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  assert.deepEqual(prepared.item, first);
  assert.equal(
    (
      read("works", "objectives", `${objective.objectiveId}.json`) as {
        state: string;
      }
    ).state,
    "running",
  );
  assert.deepEqual(
    prepared.settle({
      cleanup: "confirmed",
      outcome: "failed",
      failureReason: "work_execution_plan_unavailable",
    }),
    { status: "settled", state: "terminal", item: first },
  );
  const saved = read(
    "works",
    "objectives",
    `${objective.objectiveId}.json`,
  ) as {
    state: string;
    workspaceId?: string;
    first?: unknown;
    released?: unknown;
  };
  assert.equal(saved.state, "idle");
  assert.equal(saved.workspaceId, undefined);
  assert.equal(saved.first, undefined);
  assert.equal(saved.released, true);
  // 開始前へ戻ったので、同じObjectiveを新しい試行で開始できる。
  assert.equal(
    admitFixtureWork(
      root,
      { ...objective, attemptId: "second-attempt" },
      () => true,
    ).status,
    "queued",
  );
});

test("理由のない起動後の失敗では、Objectiveの先頭を開始前へ戻さない", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  assert.equal(
    prepared.settle({ cleanup: "confirmed", outcome: "failed" }).status,
    "settled",
  );
  const saved = read(
    "works",
    "objectives",
    `${objective.objectiveId}.json`,
  ) as { state: string; workspaceId?: string; released?: unknown };
  assert.equal(saved.state, "running");
  assert.equal(saved.workspaceId, "direct");
  assert.equal(saved.released, undefined);
});

test("先頭を開始前へ戻す書込みだけが中断した一時停止中のObjectiveは、開始前へ戻すときに一時停止の理由を残さない", async (t) => {
  const { root, read, write } = fixture(t);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  const objectiveFile = [
    "works",
    "objectives",
    `${objective.objectiveId}.json`,
  ];
  const running = read(...objectiveFile) as Record<string, unknown>;
  assert.equal(
    prepared.settle({
      cleanup: "confirmed",
      outcome: "failed",
      failureReason: "work_execution_plan_unavailable",
    }).status,
    "settled",
  );
  // Taskの終端だけが残り、Objectiveは理由付きの一時停止のまま止まった状態を再現する。
  write(objectiveFile, {
    ...running,
    state: "paused",
    pauseReason: "start_authorization_lapsed",
  });
  assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
    status: "blocked",
    reason: "empty",
  });
  const released = read(...objectiveFile) as {
    state: string;
    released?: unknown;
    pauseReason?: unknown;
  };
  assert.equal(released.state, "idle");
  assert.equal(released.released, true);
  assert.equal("pauseReason" in released, false);
});

test("先頭を開始前へ戻す書込みだけが中断した実行中のObjectiveは、新しい試行で開始し直せる", async (t) => {
  const { root, read, write } = fixture(t);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  const objectiveFile = [
    "works",
    "objectives",
    `${objective.objectiveId}.json`,
  ];
  const running = read(...objectiveFile);
  assert.equal(
    prepared.settle({
      cleanup: "confirmed",
      outcome: "failed",
      failureReason: "work_execution_plan_unavailable",
    }).status,
    "settled",
  );
  // Taskの終端だけが残り、Objectiveは実行中のまま止まった状態を再現する。
  write(objectiveFile, running);
  // 取り出し役の先頭読取りは途中停止を示し、記録は変更しない。
  const reader = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  assert.deepEqual(readWorkDispatchHead(reader, "direct"), {
    status: "stranded",
    coordination: {
      objectiveId: objective.objectiveId,
      workspaceId: "direct",
      first,
    },
  });
  assert.deepEqual(read(...objectiveFile), running);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  // 取り出しの評価は、実行枠を解放したまま開始前へ戻す。
  assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
    status: "blocked",
    reason: "empty",
  });
  const released = read(...objectiveFile) as {
    state: string;
    released?: unknown;
  };
  assert.equal(released.state, "idle");
  assert.equal(released.released, true);
  assert.deepEqual(readWorkDispatchHead(reader, "direct"), { status: "empty" });
  // 修復前の状態からでも、新しい試行で開始し直せる。
  write(objectiveFile, running);
  assert.equal(
    admitFixtureWork(
      root,
      { ...objective, attemptId: "second-attempt" },
      () => true,
    ).status,
    "queued",
  );
  const restarted = read(...objectiveFile) as {
    state: string;
    first?: unknown;
  };
  assert.equal(restarted.state, "waiting");
  assert.deepEqual(restarted.first, {
    taskId: first.taskId,
    attemptId: "second-attempt",
  });
});

test("開始者は形式を検査し、受付の本人と一致しない開始者を拒否する", async (t) => {
  const { root, read } = fixture(t);
  const before = read("works", "tasks", `${single.taskId}.json`);
  for (const requester of [
    { kind: "local", principalId: "Not A Principal" },
    { kind: "local", principalId: "test-work-owner", extra: true },
    { kind: "shared", principalId: "test-work-owner" },
    { kind: "other", principalId: "test-work-owner" },
  ])
    assert.deepEqual(
      admitFixtureWork(
        root,
        { ...single, requester } as unknown as typeof single,
        () => true,
      ),
      { status: "blocked", reason: "invalid_input" },
    );
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  assert.deepEqual(
    admitAuthorizedWorkAttempt(
      access,
      {
        requester: { kind: "local", principalId: "another-owner" },
        kind: "task",
        taskId: single.taskId,
        workspaceId: "direct",
      },
      () => true,
    ),
    { status: "blocked", reason: "not_authorized" },
  );
  assert.deepEqual(read("works", "tasks", `${single.taskId}.json`), before);
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
});

test("取り出し役の先頭は、待機行列・実行枠・所有Objectiveから求め、記録を変更しない", async (t) => {
  const { root, read, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  assert.deepEqual(readWorkDispatchHead(access, "direct"), {
    status: "empty",
  });
  assert.deepEqual(readWorkDispatchHead(access, "../escape"), {
    status: "blocked",
    reason: "unavailable",
  });
  assert.deepEqual(
    readWorkDispatchHead({ ...access, revalidate: () => false }, "direct"),
    { status: "blocked", reason: "not_authorized" },
  );
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  assert.deepEqual(readWorkDispatchHead(access, "direct"), {
    status: "head",
    item: first,
    requester: testRequester,
    origin: { objectiveId: objective.objectiveId, first, firstLaunch: true },
  });
  const queue = read("workspaces", "direct", "queue.json");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  try {
    assert.deepEqual(readWorkDispatchHead(access, "direct"), {
      status: "waiting",
      reason: "workspace_busy",
    });
  } finally {
    assert.equal(
      prepared.settle({ cleanup: "confirmed", outcome: "completed" }).status,
      "settled",
    );
  }
  // 先頭の完了後は、保存済み末尾からの継続を指す。
  assert.deepEqual(readWorkDispatchHead(access, "direct"), {
    status: "continue",
    coordination: {
      objectiveId: objective.objectiveId,
      workspaceId: "direct",
      first,
    },
    requester: testRequester,
  });
  const objectiveFile = [
    "works",
    "objectives",
    `${objective.objectiveId}.json`,
  ];
  const running = read(...objectiveFile) as Record<string, unknown>;
  write(objectiveFile, { ...running, state: "paused" });
  assert.deepEqual(readWorkDispatchHead(access, "direct"), {
    status: "waiting",
    reason: "objective_paused",
  });
  write(objectiveFile, running);
  // 読取りは待機行列を変更しない（引渡しと終結保存の変更だけが残る）。
  assert.deepEqual(read("workspaces", "direct", "queue.json"), []);
  assert.equal(Array.isArray(queue), true);
});

test("取り出し役の先頭は、単発Taskの開始者と起動前の状態を返す", (t) => {
  const { root } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  assert.deepEqual(readWorkDispatchHead(access, "direct"), {
    status: "head",
    item: { taskId: single.taskId, attemptId: single.attemptId },
    requester: testRequester,
    origin: "standalone",
  });
});

test("待機理由は照会時に待機行列・所有Objective・実行枠から求め、記録を変更しない", async (t) => {
  const { root, read, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const reason = (taskId: string, attemptId: string) => {
    const result = readWorkAttemptDetail(access, taskId, attemptId);
    assert.equal(result.status, "available");
    return result.status === "available"
      ? (result.value as { waitingReason?: string }).waitingReason
      : "unavailable";
  };
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  // 先頭で実行枠も空いている。
  assert.equal(reason(single.taskId, single.attemptId), undefined);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  // 開始待ちのObjectiveはまだ作業領域を所有しない。待機行列の順に先頭を選ぶ。
  assert.equal(reason(single.taskId, single.attemptId), undefined);
  assert.equal(reason(first.taskId, first.attemptId), "attempt_not_next");
  const objectiveFile = [
    "works",
    "objectives",
    `${objective.objectiveId}.json`,
  ];
  const waiting = read(...objectiveFile) as Record<string, unknown>;
  write(objectiveFile, { ...waiting, state: "paused" });
  const queue = read("workspaces", "direct", "queue.json");
  const tasks = [single.taskId, first.taskId].map((id) =>
    read("works", "tasks", `${id}.json`),
  );
  // 一時停止したObjectiveが所有する間、単発Taskは先頭にならない。
  assert.equal(reason(first.taskId, first.attemptId), "objective_paused");
  assert.equal(reason(single.taskId, single.attemptId), "attempt_not_next");
  write(objectiveFile, waiting);
  // 照会は待機行列と試行を書き換えない。
  assert.deepEqual(read("workspaces", "direct", "queue.json"), queue);
  assert.deepEqual(
    [single.taskId, first.taskId].map((id) =>
      read("works", "tasks", `${id}.json`),
    ),
    tasks,
  );
});

test("単発Taskの待機理由は、先行の引渡し中に実行枠の使用中を返す", async (t) => {
  const { root, write } = fixture(t);
  const access = {
    root: { directory: root },
    principalId: "test-work-owner",
    revalidate: () => true,
  };
  const other = {
    ...single,
    taskId: "00000000-0000-4000-8000-000000bcde0c",
    attemptId: "other-attempt",
  };
  write(["works", "tasks", `${other.taskId}.json`], {
    id: other.taskId,
    objectiveId: null,
    attempts: [],
  });
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  assert.equal(admitFixtureWork(root, other, () => true).status, "queued");
  const reason = () => {
    const detail = readWorkAttemptDetail(access, other.taskId, other.attemptId);
    assert.equal(detail.status, "available");
    return detail.status === "available"
      ? (detail.value as { waitingReason?: string }).waitingReason
      : "unavailable";
  };
  assert.equal(reason(), "attempt_not_next");
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  try {
    assert.equal(reason(), "workspace_busy");
  } finally {
    assert.equal(
      prepared.settle({ cleanup: "confirmed", outcome: "completed" }).status,
      "settled",
    );
  }
  assert.equal(reason(), undefined);
});

test("待機中の理由は失敗で閉じる理由より優先し、試行を書き換えない", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
  const before = read("works", "tasks", `${single.taskId}.json`);
  assert.deepEqual(
    await refuseWorkHandoff(
      root,
      { taskId: single.taskId, attemptId: "other-attempt" },
      "workspace_changed",
    ),
    { status: "blocked", reason: "attempt_not_next" },
  );
  assert.deepEqual(read("works", "tasks", `${single.taskId}.json`), before);
});

test("Host発行前の失敗は理由を添えて保存し、不正な理由や失敗以外への理由は書かない", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
  const cleanup = prepared.bindCleanup(() => true);
  assert.ok(cleanup);
  const file = ["works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json"];
  const before = read(...file);
  // 失敗以外への理由や形式に合わない理由は、保存へ進めない。
  assert.deepEqual(
    cleanup.settleBeforeHost("cancelled", "workspace_changed").result,
    { status: "blocked", reason: "not_authorized" },
  );
  assert.deepEqual(read(...file), before);
  assert.notEqual(
    cleanup.settleBeforeHost("failed", "Workspace Changed").result.status,
    "settled",
  );
  assert.deepEqual(read(...file), before);
});

test("Host発行前の失敗理由は終端の試行へ保存され、照会でも返る", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
  const cleanup = prepared.bindCleanup(() => true);
  assert.ok(cleanup);
  assert.deepEqual(
    cleanup.settleBeforeHost("failed", "workspace_submodule_unexpanded").result,
    { status: "settled", state: "terminal", item: prepared.item },
  );
  const saved = read(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000bcde0b.json",
  ) as { attempts: { outcome?: string; failureReason?: string }[] };
  assert.equal(saved.attempts[0]?.outcome, "failed");
  assert.equal(
    saved.attempts[0]?.failureReason,
    "workspace_submodule_unexpanded",
  );
});

test("Host発行前でも元の実行先を確認できなければ試行と実行枠を保全する", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
  const before = read(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000bcde0b.json",
  );
  targetCurrent = false;
  const { result, contended } = cleanup.settleBeforeHost("failed");
  assert.equal(contended, false);
  assert.equal(result.status, "unconfirmed");
  assert.deepEqual(result.reference, prepared.launch.reference);
  assert.ok(result.recoveryId);
  assert.deepEqual(
    read("works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json"),
    before,
  );
  assert.deepEqual(await prepareWorkHandoff(root, "direct"), {
    status: "blocked",
    reason: "workspace_busy",
  });
});

test("別Host・複製証跡・判別できないDocker途中記録では実行枠を解放しない", async (t) => {
  const { root, target, read } = fixture(t);
  assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
  const beforeHostRecord = read(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000bcde0b.json",
  );
  assert.deepEqual(cleanup.settleBeforeHost("cancelled").result, {
    status: "blocked",
    reason: "not_authorized",
  });
  assert.deepEqual(
    read("works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json"),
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
    tmpIdentity: null,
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
    assert.equal(admitFixtureWork(root, single, () => true).status, "queued");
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
      tmpIdentity: null,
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
    const hostFile = target(
      "recovery",
      hostRecordName(single.taskId, operationId),
    );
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
      admitFixtureWork(
        root,
        action === "resume" ? single : objective,
        () => true,
      ).status,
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
        ? target("works", "tasks", "00000000-0000-4000-8000-000000bcde0b.json")
        : target(
            "works",
            "objectives",
            "00000000-0000-4000-8000-000000bcde07.json",
          );
    fs.writeFileSync(`${file}.pending`, "partial", { flag: "wx" });
    const before = fs.readFileSync(file);
    const rm = fs.rmSync;
    const retainedGenerations = new Map<string, string>();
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
        const { generation } = JSON.parse(fs.readFileSync(args[0], "utf8")) as {
          generation: string;
        };
        retainedGenerations.set(args[0], generation);
        throw new Error("test_release_unconfirmed");
      }
      return rm(...args);
    }) as typeof fs.rmSync;
    try {
      const result =
        action === "resume"
          ? resumeFixtureWork(root, { ...prepared.item, workspaceId: "direct" })
          : setWorkObjectivePaused(root, advance, true);
      assert.ok(retainedGenerations.size > 0);
      assert.equal(result.status, "unconfirmed");
      assert.equal(result.reason, "lock_unconfirmed");
      const locks = result.retained.locks;
      const lock = locks.find(
        (entry) =>
          retainedGenerations.get(path.join(entry.directory, entry.name)) ===
          entry.generation,
      );
      assert.ok(lock);
      assert.equal(fs.existsSync(path.join(lock.directory, lock.name)), true);
      assert.deepEqual(fs.readFileSync(file), before);
    } finally {
      fs.rmSync = rm;
    }
  }
});

test("調停の一時停止は待機Objectiveに所有権を与えず、実行中Attemptを変更しない", async (t) => {
  const { root, read } = fixture(t);
  assert.equal(admitFixtureWork(root, objective, () => true).status, "queued");
  assert.deepEqual(setWorkObjectivePaused(root, advance, true), {
    status: "blocked",
    reason: "objective_not_owner",
  });
  const prepared = await prepareWorkHandoff(root, "direct");
  assert.equal(prepared.status, "prepared");
  const before = read(
    "works",
    "tasks",
    "00000000-0000-4000-8000-000000bcde05.json",
  );
  assert.deepEqual(setWorkObjectivePaused(root, advance, true), {
    status: "saved",
    state: "paused",
  });
  assert.deepEqual(
    read("works", "tasks", "00000000-0000-4000-8000-000000bcde05.json"),
    before,
  );
  assert.equal(prepared.launch.assertLive(), true);
  assert.equal(
    prepared.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
});
