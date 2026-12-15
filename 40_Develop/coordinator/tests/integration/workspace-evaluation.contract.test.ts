/**
 * 作業領域の先頭を一回評価する操作が、開始者の判定に応じて記録を一つだけ進めることを確認する。
 * @responsibility 途中停止の修復、失効による終結、判定不能の据置きを、起動を伴わずに区別する。
 * 一回の評価の同期の子プロセス呼出しと保存先の再確認は、待機件数に比例しない。
 * @trace PRL-IT-005
 * @trace PRL-IT-013
 * @level IT
 * @boundary 合成リポジトリの分割保存だけを使い、Provider・Dockerは起動しない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire, syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test, { type TestContext } from "node:test";
import {
  admitAuthorizedWorkAttempt,
  createAuthorizedWorkDefinition,
  prepareAuthorizedWorkHandoff,
  readAuthorizedWorkObjectiveProgress,
  setAuthorizedWorkObjectivePaused,
} from "@qual-lab/crdd-execution-model";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { evaluateWorkspaceHead } from "../../src/index.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage-fixture.ts";
import { createObservedTestRepositoryEnvironment } from "../support/repository-environment.ts";

const workspaceId = "direct";

function fixture(t: TestContext) {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "workspace-evaluation-",
  );
  t.after(cleanup);
  const access = {
    root: { directory: root },
    principalId: "fixture-owner",
    revalidate: () => true,
  };
  assert.equal(prepareFixtureWorkStorage(access).status, "ready");
  const area = path.join(root, ".crdd");
  const readJson = (...segments: string[]) =>
    JSON.parse(fs.readFileSync(path.join(area, ...segments), "utf8"));
  const createTask = (objectiveId: string | null) => {
    const created = createAuthorizedWorkDefinition(
      access,
      {
        kind: "task",
        title: "先頭の評価を確認するTask",
        objectiveId,
        definition: {
          instruction: "合成試験",
          acceptanceCriteria: ["確認"],
          allowedPaths: ["result.txt"],
          readPaths: [],
        },
      },
      () => true,
    );
    assert.equal(created.status, "created");
    return created.id;
  };
  return { root, access, readJson, createTask };
}

const requester = { kind: "local", principalId: "fixture-owner" } as const;

/** 判定を呼ばれてはならない評価の判定役。 */
const unexpectedJudge = () => assert.fail("authorization_requested");

test("先頭がなければ判定せず、空を返す", async (t) => {
  const { access } = fixture(t);
  assert.deepEqual(
    await evaluateWorkspaceHead(
      access,
      createObservedTestRepositoryEnvironment(access.root.directory),
      workspaceId,
      new AbortController().signal,
      unexpectedJudge,
    ),
    { status: "empty" },
  );
});

test("開始者の判定が不能なら記録を変えずに据え置き、失効なら起動前に終結させる", async (t) => {
  const { access, readJson, createTask } = fixture(t);
  const taskId = createTask(null);
  const admitted = admitAuthorizedWorkAttempt(
    access,
    { requester, kind: "task", taskId, workspaceId },
    () => true,
  );
  assert.equal(admitted.status, "queued");
  const item = { taskId, attemptId: admitted.attemptId };
  const taskBefore = readJson("works", "tasks", `${taskId}.json`);
  const queueBefore = readJson("workspaces", workspaceId, "queue.json");
  const judged: unknown[] = [];
  const units: unknown[] = [];
  assert.deepEqual(
    await evaluateWorkspaceHead(
      access,
      createObservedTestRepositoryEnvironment(access.root.directory),
      workspaceId,
      new AbortController().signal,
      (received, _signal, unit) => {
        judged.push(received);
        units.push(unit);
        return { status: "unknown" };
      },
    ),
    { status: "deferred" },
  );
  assert.deepEqual(judged, [requester]);
  // 単発Taskの資格は、そのTaskを受付の単位として判定する。
  assert.deepEqual(units, [{ kind: "task", taskId }]);
  assert.deepEqual(readJson("works", "tasks", `${taskId}.json`), taskBefore);
  assert.deepEqual(
    readJson("workspaces", workspaceId, "queue.json"),
    queueBefore,
  );
  // 判定役の例外も失効にせず、据え置く。
  assert.deepEqual(
    await evaluateWorkspaceHead(
      access,
      createObservedTestRepositoryEnvironment(access.root.directory),
      workspaceId,
      new AbortController().signal,
      () => {
        throw Error("fixture_authorization_failure");
      },
    ),
    { status: "deferred" },
  );
  assert.deepEqual(readJson("works", "tasks", `${taskId}.json`), taskBefore);
  const closed = await evaluateWorkspaceHead(
    access,
    createObservedTestRepositoryEnvironment(access.root.directory),
    workspaceId,
    new AbortController().signal,
    () => ({ status: "denied" }),
  );
  assert.equal(closed.status, "closed");
  // 閉じた試行のIDを、取り出し役が操作の履歴へ使える形で返す。
  assert.ok(
    closed.status === "closed" &&
      closed.taskId === taskId &&
      closed.attemptId === item.attemptId,
  );
  const [attempt] = readJson("works", "tasks", `${taskId}.json`).attempts;
  assert.equal(attempt.id, item.attemptId);
  assert.equal(attempt.state, "terminal");
  assert.equal(attempt.outcome, "failed");
  assert.equal(attempt.failureReason, "start_authorization_lapsed");
  assert.deepEqual(readJson("workspaces", workspaceId, "queue.json"), []);
  assert.deepEqual(
    await evaluateWorkspaceHead(
      access,
      createObservedTestRepositoryEnvironment(access.root.directory),
      workspaceId,
      new AbortController().signal,
      unexpectedJudge,
    ),
    { status: "empty" },
  );
});

test("判定の間に開始者が付け替えられた試行は、前の開始者の失効で閉じない", async (t) => {
  const { root, access, readJson, createTask } = fixture(t);
  const taskId = createTask(null);
  const admitted = admitAuthorizedWorkAttempt(
    access,
    { requester, kind: "task", taskId, workspaceId },
    () => true,
  );
  assert.equal(admitted.status, "queued");
  const taskFile = path.join(root, ".crdd", "works", "tasks", `${taskId}.json`);
  const other = { kind: "local", principalId: "other-owner" } as const;
  let changed: unknown;
  const result = await evaluateWorkspaceHead(
    access,
    createObservedTestRepositoryEnvironment(access.root.directory),
    workspaceId,
    new AbortController().signal,
    () => {
      // 判定役が失効を返す直前に、別の利用者の継続で開始者が付け替えられた状態を作る。
      const task = readJson("works", "tasks", `${taskId}.json`);
      task.attempts[0].requester = other;
      fs.writeFileSync(taskFile, `${JSON.stringify(task, null, 2)}\n`);
      changed = readJson("works", "tasks", `${taskId}.json`);
      return { status: "denied" };
    },
  );
  assert.deepEqual(result, {
    status: "blocked",
    reason: "attempt_generation_changed",
  });
  // 付け替えた後の記録を書き換えず、待機行列からも外さない。
  assert.deepEqual(readJson("works", "tasks", `${taskId}.json`), changed);
  assert.deepEqual(readJson("workspaces", workspaceId, "queue.json"), [
    { taskId, attemptId: admitted.attemptId },
  ]);
  // 次の見回りは付け替え後の開始者を読み直し、その本人を判定して進める（取り残さない）。
  const judged: unknown[] = [];
  const next = await evaluateWorkspaceHead(
    access,
    createObservedTestRepositoryEnvironment(access.root.directory),
    workspaceId,
    new AbortController().signal,
    (received) => {
      judged.push(received);
      return { status: "denied" };
    },
  );
  assert.deepEqual(judged, [other]);
  assert.equal(next.status, "closed");
  const [attempt] = readJson("works", "tasks", `${taskId}.json`).attempts;
  assert.equal(attempt.state, "terminal");
  assert.equal(attempt.failureReason, "start_authorization_lapsed");
  assert.deepEqual(readJson("workspaces", workspaceId, "queue.json"), []);
});

test("先頭の開始前への書込みだけが中断したObjectiveは、判定せずに開始前へ戻す", async (t) => {
  const { root, access, readJson, createTask } = fixture(t);
  const objective = createAuthorizedWorkDefinition(
    access,
    {
      kind: "objective",
      title: "途中停止を修復するObjective",
      definition: { purpose: "修復を確認する", acceptanceCriteria: ["完了"] },
    },
    () => true,
  );
  assert.equal(objective.status, "created");
  const objectiveId = objective.id;
  createTask(objectiveId);
  assert.equal(
    admitAuthorizedWorkAttempt(
      access,
      { requester, kind: "objective", objectiveId, workspaceId },
      () => true,
    ).status,
    "queued",
  );
  const objectiveFile = path.join(
    root,
    ".crdd",
    "works",
    "objectives",
    `${objectiveId}.json`,
  );
  const handoff = await prepareAuthorizedWorkHandoff(
    { ...access, confirmWorkspace: () => true },
    workspaceId,
  );
  assert.equal(handoff.status, "prepared");
  const running = fs.readFileSync(objectiveFile);
  assert.equal(
    handoff.settle({
      cleanup: "confirmed",
      outcome: "failed",
      failureReason: "work_execution_plan_unavailable",
    }).status,
    "settled",
  );
  // Taskの終端だけが残り、Objectiveは実行中のまま止まった状態を再現する。
  fs.writeFileSync(objectiveFile, running);
  assert.deepEqual(
    await evaluateWorkspaceHead(
      access,
      createObservedTestRepositoryEnvironment(access.root.directory),
      workspaceId,
      new AbortController().signal,
      unexpectedJudge,
    ),
    { status: "advanced" },
  );
  const released = readJson("works", "objectives", `${objectiveId}.json`);
  assert.equal(released.state, "idle");
  assert.equal(released.released.workspaceId, workspaceId);
  assert.deepEqual(
    await evaluateWorkspaceHead(
      access,
      createObservedTestRepositoryEnvironment(access.root.directory),
      workspaceId,
      new AbortController().signal,
      unexpectedJudge,
    ),
    { status: "empty" },
  );
});

test("後続を作る段階で開始者が失効していれば、理由付きで一時停止にし、継続で理由を外す", async (t) => {
  const { access, readJson, createTask } = fixture(t);
  const objective = createAuthorizedWorkDefinition(
    access,
    {
      kind: "objective",
      title: "後続の失効を確認するObjective",
      definition: { purpose: "失効を確認する", acceptanceCriteria: ["完了"] },
    },
    () => true,
  );
  assert.equal(objective.status, "created");
  const objectiveId = objective.id;
  createTask(objectiveId);
  createTask(objectiveId);
  assert.equal(
    admitAuthorizedWorkAttempt(
      access,
      { requester, kind: "objective", objectiveId, workspaceId },
      () => true,
    ).status,
    "queued",
  );
  // Objective配下の先頭の資格は、Objectiveを受付の単位として判定する。
  const units: unknown[] = [];
  assert.deepEqual(
    await evaluateWorkspaceHead(
      access,
      createObservedTestRepositoryEnvironment(access.root.directory),
      workspaceId,
      new AbortController().signal,
      (_received, _signal, unit) => {
        units.push(unit);
        return { status: "unknown" };
      },
    ),
    { status: "deferred" },
  );
  const handoff = await prepareAuthorizedWorkHandoff(
    { ...access, confirmWorkspace: () => true },
    workspaceId,
  );
  assert.equal(handoff.status, "prepared");
  assert.equal(
    handoff.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  const before = readJson("works", "objectives", `${objectiveId}.json`);
  assert.equal(before.state, "running");
  // 判定不能なら記録を変えない。
  assert.deepEqual(
    await evaluateWorkspaceHead(
      access,
      createObservedTestRepositoryEnvironment(access.root.directory),
      workspaceId,
      new AbortController().signal,
      () => ({ status: "unknown" }),
    ),
    { status: "deferred" },
  );
  assert.deepEqual(
    readJson("works", "objectives", `${objectiveId}.json`),
    before,
  );
  const judged: unknown[] = [];
  assert.deepEqual(
    await evaluateWorkspaceHead(
      access,
      createObservedTestRepositoryEnvironment(access.root.directory),
      workspaceId,
      new AbortController().signal,
      (received, _signal, unit) => {
        judged.push(received);
        units.push(unit);
        return { status: "denied" };
      },
    ),
    { status: "advanced" },
  );
  assert.deepEqual(judged, [requester]);
  // 後続を作る段階（継続）も、同じObjectiveを受付の単位として判定する。
  assert.deepEqual(units, [
    { kind: "objective", objectiveId },
    { kind: "objective", objectiveId },
  ]);
  const paused = readJson("works", "objectives", `${objectiveId}.json`);
  assert.equal(paused.state, "paused");
  assert.equal(paused.pauseReason, "start_authorization_lapsed");
  assert.equal(paused.workspaceId, workspaceId);
  // 後続の試行は作らない。
  assert.deepEqual(readJson("workspaces", workspaceId, "queue.json"), []);
  assert.deepEqual(
    await evaluateWorkspaceHead(
      access,
      createObservedTestRepositoryEnvironment(access.root.directory),
      workspaceId,
      new AbortController().signal,
      unexpectedJudge,
    ),
    { status: "waiting", reason: "objective_paused" },
  );
  const progress = readAuthorizedWorkObjectiveProgress(access, objectiveId);
  assert.equal(progress.status, "available");
  assert.equal(progress.value.pauseReason, "start_authorization_lapsed");
  // 別の開始者に変わった調停には、評価時の失効を当てはめない。
  assert.equal(
    setAuthorizedWorkObjectivePaused(access, objectiveId, false).status,
    "saved",
  );
  const resumed = readJson("works", "objectives", `${objectiveId}.json`);
  assert.equal(resumed.state, "running");
  assert.equal("pauseReason" in resumed, false);
  assert.deepEqual(
    setAuthorizedWorkObjectivePaused(access, objectiveId, true, {
      reason: "start_authorization_lapsed",
      coordination: {
        objectiveId,
        workspaceId,
        first: before.first,
      },
      requester: {
        kind: "local",
        principalId: "other-owner",
      },
      tail: before.first,
    }),
    { status: "blocked", reason: "objective_not_owner" },
  );
  // 評価後に末尾が変わった調停にも、評価時の失効を当てはめない。
  assert.deepEqual(
    setAuthorizedWorkObjectivePaused(access, objectiveId, true, {
      reason: "start_authorization_lapsed",
      coordination: {
        objectiveId,
        workspaceId,
        first: before.first,
      },
      requester,
      tail: { taskId: before.first.taskId, attemptId: "other-attempt" },
    }),
    { status: "blocked", reason: "objective_not_owner" },
  );
  assert.equal(
    readJson("works", "objectives", `${objectiveId}.json`).state,
    "running",
  );
});

test("末尾が成功で終わっていない調停は、開始者が失効していても一時停止にしない", async (t) => {
  const { access, readJson, createTask } = fixture(t);
  const objective = createAuthorizedWorkDefinition(
    access,
    {
      kind: "objective",
      title: "末尾の失敗を確認するObjective",
      definition: { purpose: "失敗を確認する", acceptanceCriteria: ["完了"] },
    },
    () => true,
  );
  assert.equal(objective.status, "created");
  const objectiveId = objective.id;
  createTask(objectiveId);
  createTask(objectiveId);
  assert.equal(
    admitAuthorizedWorkAttempt(
      access,
      { requester, kind: "objective", objectiveId, workspaceId },
      () => true,
    ).status,
    "queued",
  );
  const handoff = await prepareAuthorizedWorkHandoff(
    { ...access, confirmWorkspace: () => true },
    workspaceId,
  );
  assert.equal(handoff.status, "prepared");
  assert.equal(
    handoff.settle({
      cleanup: "confirmed",
      outcome: "failed",
      failureReason: "provider_process_exit_nonzero",
    }).status,
    "settled",
  );
  const before = readJson("works", "objectives", `${objectiveId}.json`);
  const head = await evaluateWorkspaceHead(
    access,
    createObservedTestRepositoryEnvironment(access.root.directory),
    workspaceId,
    new AbortController().signal,
    () => ({ status: "denied" }),
  );
  assert.deepEqual(head, { status: "empty" });
  assert.deepEqual(
    readJson("works", "objectives", `${objectiveId}.json`),
    before,
  );
});

test("起動前に失敗終端を保存できた試行は閉じた結果を返し、次の試行は待機のまま残す", async (t) => {
  const { access, readJson, createTask } = fixture(t);
  const items = [createTask(null), createTask(null)].map((taskId) => {
    const admitted = admitAuthorizedWorkAttempt(
      access,
      { requester, kind: "task", taskId, workspaceId },
      () => true,
    );
    assert.equal(admitted.status, "queued");
    return { taskId, attemptId: admitted.attemptId };
  });
  // 合成リポジトリにはAI選定がないため、起動前に実行計画を確定できず失敗で閉じる。
  assert.deepEqual(
    await evaluateWorkspaceHead(
      access,
      createObservedTestRepositoryEnvironment(access.root.directory),
      workspaceId,
      new AbortController().signal,
      () => ({ status: "allowed", access }),
    ),
    {
      status: "closed",
      failureReason: "work_execution_plan_unavailable",
      taskId: items[0]?.taskId,
      attemptId: items[0]?.attemptId,
    },
  );
  const [first] = readJson(
    "works",
    "tasks",
    `${items[0]?.taskId}.json`,
  ).attempts;
  assert.equal(first.outcome, "failed");
  assert.equal(first.failureReason, "work_execution_plan_unavailable");
  assert.deepEqual(readJson("workspaces", workspaceId, "queue.json"), [
    items[1],
  ]);
});

test("取消済みの評価は先頭を読まず、判定もしない", async (t) => {
  const { access, createTask, readJson } = fixture(t);
  const taskId = createTask(null);
  assert.equal(
    admitAuthorizedWorkAttempt(
      access,
      { requester, kind: "task", taskId, workspaceId },
      () => true,
    ).status,
    "queued",
  );
  const before = readJson("works", "tasks", `${taskId}.json`);
  const result = await evaluateWorkspaceHead(
    access,
    createObservedTestRepositoryEnvironment(access.root.directory),
    workspaceId,
    AbortSignal.abort(),
    unexpectedJudge,
  );
  assert.equal(result.status, "blocked");
  assert.deepEqual(readJson("works", "tasks", `${taskId}.json`), before);
});

/** 同期の子プロセス呼出し（Gitを含む）を数える試験用の差込み。終了時に元へ戻す。 */
function countSynchronousChildProcesses(t: TestContext) {
  const childProcess = createRequire(import.meta.url)("node:child_process");
  const original = childProcess.spawnSync;
  const counter = { calls: 0 };
  childProcess.spawnSync = (...args: unknown[]) => {
    counter.calls++;
    return original(...args);
  };
  syncBuiltinESMExports();
  t.after(() => {
    childProcess.spawnSync = original;
    syncBuiltinESMExports();
  });
  return counter;
}

test("待機件数が増えても、一回の評価の同期呼出しと再確認の回数は変わらない", async (t) => {
  const { access, createTask } = fixture(t);
  const spawned = countSynchronousChildProcesses(t);
  const admit = () => {
    const admitted = admitAuthorizedWorkAttempt(
      access,
      { requester, kind: "task", taskId: createTask(null), workspaceId },
      () => true,
    );
    assert.equal(admitted.status, "queued");
  };
  const measure = async () => {
    let revalidated = 0;
    const counted = {
      ...access,
      revalidate: () => {
        revalidated++;
        return true;
      },
    };
    const before = spawned.calls;
    assert.deepEqual(
      await evaluateWorkspaceHead(
        counted,
        createObservedTestRepositoryEnvironment(counted.root.directory),
        workspaceId,
        new AbortController().signal,
        () => ({ status: "unknown" }),
      ),
      { status: "deferred" },
    );
    return { spawned: spawned.calls - before, revalidated };
  };
  admit();
  const single = await measure();
  // 比較が空振りしないよう、評価が保存先を再確認していることを先に確かめる。
  assert.ok(single.revalidated > 0);
  for (let index = 0; index < 4; index++) admit();
  assert.deepEqual(await measure(), single);
});
