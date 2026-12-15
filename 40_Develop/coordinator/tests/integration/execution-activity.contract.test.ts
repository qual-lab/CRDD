/**
 * 実保存からのAI履歴（試行と各段）の投影・並び・続きの位置・絞り込みを検証する。
 * @packageDocumentation
 * @responsibility 模擬Readerを使わずEIの日ごとFileから一リポジトリのAI履歴を読むことを検証する。
 * @trace PPR-IT-012
 * @level IT
 * @scope Coordinator履歴Owner、実Filesystem、Git、EI
 * @boundary PPR-IT-012=Adjacent 1 Block: 実Store Reader→AI履歴投影。
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  admitAuthorizedWorkAttempt,
  createAuthorizedWorkDefinition,
  prepareAuthorizedWorkHandoff,
} from "@qual-lab/crdd-execution-model";
import {
  closeWorkAttemptAiHistory,
  executeRepositoryWorkDecision,
  getAiHistory,
  listAiHistory,
} from "../../src/index.ts";
import { prepareWorkAttemptAiHistory } from "../../src/lifecycle/environment.ts";
import {
  ensureRepositoryExecutionDataArea,
  requireReadyRepositoryExecutionDataArea,
} from "../../src/lifecycle/host.ts";
import { deriveCoordinatorRepositoryBindingId } from "../../src/lifecycle/validation.ts";
import { storeFixtureAttempt } from "../fixtures/execution-intelligence.ts";
import { getTestRepository } from "../support/git-repository.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage-fixture.ts";
import {
  createTestRepositoryEnvironmentFrom,
  testEnvironmentOf,
} from "../support/repository-environment.ts";

/**
 * 実Git Repositoryを今回試験領域へ作る。
 * @responsibility 既存Root検証と試験終了後の清掃を一つのFixtureへ閉じる。
 * @trace PPR-IT-012
 * @cleanup 登録済みhookで今回Fixtureを削除し不存在を確認する。
 */
function repository(t: test.TestContext) {
  const base = path.resolve(import.meta.dirname, "../../../..");
  const checked = getTestRepository(base);
  assert.equal(checked.status, "completed");
  if (checked.status !== "completed") throw new Error("fixture_root_invalid");
  const area = requireReadyRepositoryExecutionDataArea(
    ensureRepositoryExecutionDataArea(
      testEnvironmentOf(checked.capability),
      "tests",
    ),
    "fixture_area_invalid",
  );
  const root = fs.mkdtempSync(path.join(area.directory, "ai-history-"));
  t.after(() => {
    assert.ok(
      path.resolve(root).startsWith(path.resolve(area.directory) + path.sep),
    );
    fs.rmSync(root, { recursive: true, force: true });
    assert.equal(fs.existsSync(root), false);
  });
  execFileSync("git", ["init", "--quiet", root], { windowsHide: true });
  const verification = getTestRepository(root);
  assert.equal(verification.status, "completed");
  if (verification.status !== "completed")
    throw new Error("fixture_root_invalid");
  return {
    root,
    capability: verification.capability,
    environment: testEnvironmentOf(verification.capability),
  };
}

const stage = (
  role: "executor" | "reviewer",
  round: number,
  startedAt: string,
  extra: Partial<
    Parameters<typeof storeFixtureAttempt>[1]["stages"][number]
  > = {},
) => ({
  role,
  round,
  startedAt,
  end: {
    endedAt: startedAt,
    elapsedMs: 1200,
    status: "completed" as const,
  },
  ...extra,
});

/** 二試行・四段を置き、一覧の順序・続きの位置・投影の値を確認する。
 * @trace PPR-IT-012
 */
test("AI履歴は段を新しい順に返し、続きの位置から欠落・重複なく辿れる", (t) => {
  const a = repository(t);
  storeFixtureAttempt(a.capability, {
    attemptId: "attempt-1",
    taskId: "task-1",
    objectiveId: "objective-1",
    startedAt: "2026-10-12T00:00:00.000Z",
    end: { endedAt: "2026-10-12T00:10:00.000Z", status: "completed" },
    stages: [
      stage("executor", 0, "2026-10-12T00:01:00.000Z"),
      stage("reviewer", 0, "2026-10-12T00:02:00.000Z", {
        provider: "claude",
        model: "claude-opus",
        reasoningEffort: "high",
      }),
      stage("executor", 1, "2026-10-12T00:03:00.000Z", {
        end: {
          endedAt: "2026-10-12T00:04:00.000Z",
          elapsedMs: 60000,
          status: "blocked",
          failureCategory: "provider_process_exit_nonzero",
        },
      }),
    ],
  });
  storeFixtureAttempt(a.capability, {
    attemptId: "attempt-2",
    taskId: "task-2",
    objectiveId: null,
    startedAt: "2026-10-13T00:00:00.000Z",
    stages: [
      { role: "executor", round: 0, startedAt: "2026-10-13T00:01:00.000Z" },
    ],
  });
  const seen: string[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 5; page++) {
    const result = listAiHistory(a.environment, {
      limit: 3,
      ...(cursor && { cursor }),
    });
    seen.push(...result.stages.map((s) => s.stageId));
    if (result.nextCursor === null) break;
    cursor = result.nextCursor;
  }
  assert.deepEqual(seen, [
    "attempt-2.executor.0",
    "attempt-1.executor.1",
    "attempt-1.reviewer.0",
    "attempt-1.executor.0",
  ]);
  const first = listAiHistory(a.environment, { limit: 2 });
  assert.notEqual(first.nextCursor, null);
  assert.deepEqual(first.stages[0], {
    stageId: "attempt-2.executor.0",
    attemptId: "attempt-2",
    taskId: "task-2",
    objectiveId: null,
    role: "executor",
    round: 0,
    provider: "codex",
    model: "fixture-model",
    reasoningEffort: "medium",
    startedAt: "2026-10-13T00:01:00.000Z",
    endedAt: null,
    elapsedMs: null,
    status: "open",
    failureCategory: null,
    inputTokens: null,
    outputTokens: null,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    providerDurationMs: null,
    cost: null,
  });
  assert.deepEqual(
    {
      status: first.stages[1]?.status,
      failureCategory: first.stages[1]?.failureCategory,
      elapsedMs: first.stages[1]?.elapsedMs,
    },
    {
      status: "blocked",
      failureCategory: "provider_process_exit_nonzero",
      elapsedMs: 60000,
    },
  );
});

/** 状態・Provider・Model・役割・期間で絞り込み、条件外を含めないことを確認する。
 * @trace PPR-IT-012
 */
test("AI履歴は状態・Provider・Model・役割・期間で絞り込む", (t) => {
  const a = repository(t);
  storeFixtureAttempt(a.capability, {
    attemptId: "attempt-1",
    taskId: "task-1",
    objectiveId: null,
    startedAt: "2026-10-12T00:00:00.000Z",
    stages: [
      stage("executor", 0, "2026-10-12T00:01:00.000Z"),
      stage("reviewer", 0, "2026-10-12T00:02:00.000Z", {
        provider: "claude",
        model: "claude-opus",
      }),
      stage("executor", 1, "2026-10-14T00:03:00.000Z", {
        end: {
          endedAt: "2026-10-14T00:04:00.000Z",
          elapsedMs: 1,
          status: "cancelled",
        },
      }),
    ],
  });
  const ids = (query: Parameters<typeof listAiHistory>[1]) =>
    listAiHistory(a.environment, query).stages.map((s) => s.stageId);
  assert.deepEqual(ids({ limit: 10, role: "reviewer" }), [
    "attempt-1.reviewer.0",
  ]);
  assert.deepEqual(ids({ limit: 10, provider: "claude" }), [
    "attempt-1.reviewer.0",
  ]);
  assert.deepEqual(ids({ limit: 10, model: "fixture-model" }), [
    "attempt-1.executor.1",
    "attempt-1.executor.0",
  ]);
  assert.deepEqual(ids({ limit: 10, status: "cancelled" }), [
    "attempt-1.executor.1",
  ]);
  assert.deepEqual(
    ids({
      limit: 10,
      from: "2026-10-12T00:00:00.000Z",
      to: "2026-10-13T00:00:00.000Z",
    }),
    ["attempt-1.reviewer.0", "attempt-1.executor.0"],
  );
  assert.deepEqual(ids({ limit: 10, from: "2026-10-13T00:00:00.000Z" }), [
    "attempt-1.executor.1",
  ]);
});

/** 一試行の詳細はGroupと全段（古い順）を返し、記録が無ければnullとする。
 * @trace PPR-IT-012
 */
test("AI履歴の詳細は試行と全段を返し、無い試行はnull", (t) => {
  const a = repository(t);
  assert.equal(getAiHistory(a.environment, "attempt-1"), null);
  assert.deepEqual(listAiHistory(a.environment, { limit: 10 }), {
    stages: [],
    nextCursor: null,
  });
  storeFixtureAttempt(a.capability, {
    attemptId: "attempt-1",
    taskId: "task-1",
    objectiveId: "objective-1",
    startedAt: "2026-10-12T00:00:00.000Z",
    end: { endedAt: "2026-10-12T00:10:00.000Z", status: "failed" },
    stages: Array.from({ length: 105 }, (_, round) =>
      stage(
        "executor",
        round,
        new Date(Date.parse("2026-10-12T00:01:00.000Z") + round).toISOString(),
      ),
    ),
  });
  const detail = getAiHistory(a.environment, "attempt-1");
  assert.ok(detail);
  assert.deepEqual(
    {
      attemptId: detail.attemptId,
      taskId: detail.taskId,
      objectiveId: detail.objectiveId,
      startedAt: detail.startedAt,
      endedAt: detail.endedAt,
      status: detail.status,
    },
    {
      attemptId: "attempt-1",
      taskId: "task-1",
      objectiveId: "objective-1",
      startedAt: "2026-10-12T00:00:00.000Z",
      endedAt: "2026-10-12T00:10:00.000Z",
      status: "failed",
    },
  );
  assert.equal(detail.stages.length, 105);
  assert.equal(detail.stages[0]?.round, 0);
  assert.equal(detail.stages.at(-1)?.round, 104);
  assert.equal(getAiHistory(a.environment, "attempt-other"), null);
});

/** 不正な条件・取消・破損を、全件取得や空結果へ丸めないことを確認する。
 * @trace PPR-IT-012
 */
test("AI履歴の不正な条件・取消・破損を正常な結果へ丸めない", (t) => {
  const a = repository(t);
  storeFixtureAttempt(a.capability, {
    attemptId: "attempt-1",
    taskId: "task-1",
    objectiveId: null,
    startedAt: "2026-10-12T00:00:00.000Z",
    stages: [],
  });
  for (const query of [
    { limit: 0 },
    { limit: 101 },
    { limit: 1, cursor: "!" },
    { limit: 1, cursor: "e30" },
    { limit: 1, role: "coordinator" },
    { limit: 1, status: "done" },
    { limit: 1, from: "yesterday" },
    {
      limit: 1,
      from: "2026-10-13T00:00:00.000Z",
      to: "2026-10-12T00:00:00.000Z",
    },
    { limit: 1, projectId: "other" },
  ]) {
    assert.throws(
      () =>
        listAiHistory(
          a.environment,
          query as Parameters<typeof listAiHistory>[1],
        ),
      /ai_history_query_invalid/u,
    );
  }
  assert.throws(
    () => getAiHistory(a.environment, "../attempt"),
    /ai_history_query_invalid/u,
  );
  const controller = new AbortController();
  controller.abort();
  assert.throws(
    () => listAiHistory(a.environment, { limit: 1 }, controller.signal),
    /ai_history_cancelled/u,
  );
  const directory = path.join(a.root, ".crdd", "execution-intelligence");
  fs.writeFileSync(
    path.join(directory, `${new Date().toISOString().slice(0, 10)}.jsonl`),
    "broken\n",
    { flag: "a" },
  );
  assert.throws(
    () => listAiHistory(a.environment, { limit: 1 }),
    /ai_history_unavailable/u,
  );
});

/**
 * 試行のGroupは作成の一時失敗の後も段の前に同じ開始時刻で作り直し、再開では既存のGroupを使い、
 * どの経路で終端しても一度だけ閉じる（中断はblocked）。
 * @trace PPR-IT-012
 */
test("試行のGroupは作成失敗の後に作り直し、再開で再利用し、終端の経路で一度だけ閉じる", (t) => {
  const a = repository(t);
  fs.mkdirSync(path.join(a.root, ".crdd", "config"), { recursive: true });
  fs.writeFileSync(
    path.join(a.root, ".crdd", "config", "repository-manifest.json"),
    `${JSON.stringify({ projectId: "fixture-project" })}\n`,
  );
  const directory = path.join(a.root, ".crdd", "execution-intelligence");
  const attempt = {
    taskId: "task-1",
    attemptId: "attempt-1",
    objectiveId: null,
  };
  const selection = {
    provider: "codex",
    modelIdentifier: "fixture-model",
    reasoningEffort: "medium",
    workType: null,
  };
  // 最初のGroupの追記だけを失敗させる。
  const open = fs.openSync;
  let appends = 0;
  const fault = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (
        path.dirname(String(args[0])) === directory &&
        args[1] !== "r" &&
        ++appends === 1
      )
        throw Error("fixture_group_append_failed");
      return open(...args);
    },
  );
  const first = prepareWorkAttemptAiHistory(a.environment, attempt);
  assert.ok(first);
  assert.equal(appends, 1);
  assert.equal(getAiHistory(a.environment, attempt.attemptId), null);
  fault.mock.restore();
  const endFirst = first.startStage({
    role: "executor",
    round: 0,
    selection,
  } as Parameters<typeof first.startStage>[0]);
  endFirst({ status: "completed" } as Parameters<typeof endFirst>[0]);
  const created = getAiHistory(a.environment, attempt.attemptId);
  assert.ok(created);
  assert.equal(created.status, "open");
  assert.equal(created.stages.length, 1);
  // 一時停止からの再開は同じGroupと開始時刻を使い、記録の衝突を起こさない。
  const resumed = prepareWorkAttemptAiHistory(a.environment, attempt);
  assert.ok(resumed);
  const endSecond = resumed.startStage({
    role: "executor",
    round: 1,
    selection,
  } as Parameters<typeof resumed.startStage>[0]);
  endSecond({ status: "completed" } as Parameters<typeof endSecond>[0]);
  const continued = getAiHistory(a.environment, attempt.attemptId);
  assert.ok(continued);
  assert.equal(continued.startedAt, created.startedAt);
  assert.equal(continued.status, "open");
  assert.equal(continued.stages.length, 2);
  // 実行中でない経路（一時停止中の取消・回復での確定など）からも閉じる。中断はblockedとして記録する。
  closeWorkAttemptAiHistory(a.environment, attempt.attemptId, "interrupted");
  const closed = getAiHistory(a.environment, attempt.attemptId);
  assert.ok(closed);
  assert.equal(closed.status, "blocked");
  assert.ok(closed.endedAt && closed.endedAt >= closed.startedAt);
  const day = fs.readdirSync(directory);
  const bytes = day.map((name) => fs.readFileSync(path.join(directory, name)));
  // 閉じた後の別の経路からの終了は記録を変えない。
  closeWorkAttemptAiHistory(a.environment, attempt.attemptId, "cancelled");
  resumed.complete("completed");
  assert.deepEqual(
    day.map((name) => fs.readFileSync(path.join(directory, name))),
    bytes,
  );
  // AIの段を一度も記録していない試行には、Groupを作らない。
  closeWorkAttemptAiHistory(a.environment, "attempt-unknown", "failed");
  assert.equal(getAiHistory(a.environment, "attempt-unknown"), null);
});

/**
 * 停止した試行の継続判断で取消を適用すると、判断の適用経路からAI履歴のGroupを一度だけcancelledで閉じる。
 * レビュー上限で停止した試行の取消（failed）は、上限停止を作る保存試験（coordinator-state-storage）で確認する。
 * @responsibility 公開の判断入口がAI履歴のGroupを閉じ、再適用や別の終了経路で記録を変えないことを確認する。
 * @trace PPR-IT-012
 * @precondition 実保存の単発Taskを一時停止させ、AIの段を一つ記録したGroupを開く。
 * @stimulus 継続判断を要求し、取消を回答して、元Repositoryと適用者を渡して適用する。同じ適用を繰り返す。
 * @observation AI履歴の試行の状態と、日ごとFileのbyte。
 * @oracle 一回目の適用でcancelledになり、再適用・別経路の終了ではbyteが変わらない。
 * @cleanup 登録済みhookで今回Fixtureを削除する。
 * @boundary 公開の判断入口→実行モデルの判断適用→AI履歴の終了。
 */
test("継続判断の取消を適用すると、AI履歴のGroupを一度だけcancelledで閉じる", async (t) => {
  const a = repository(t);
  fs.mkdirSync(path.join(a.root, ".crdd", "config"), { recursive: true });
  fs.writeFileSync(
    path.join(a.root, ".crdd", "config", "repository-manifest.json"),
    `${JSON.stringify({ projectId: "fixture-project" })}\n`,
  );
  const access = {
    root: { directory: a.root },
    principalId: "fixture-starter",
    revalidate: () => true,
  };
  assert.equal(prepareFixtureWorkStorage(access).status, "ready");
  const task = createAuthorizedWorkDefinition(
    access,
    {
      kind: "task",
      title: "取消の判断を確認するTask",
      objectiveId: null,
      definition: {
        instruction: "合成試験",
        acceptanceCriteria: ["確認"],
        allowedPaths: ["result.txt"],
        readPaths: [],
      },
    },
    () => true,
  );
  assert.equal(task.status, "created");
  const admitted = admitAuthorizedWorkAttempt(
    access,
    {
      requester: { kind: "local", principalId: access.principalId },
      kind: "task",
      taskId: task.id,
      workspaceId: "direct",
    },
    () => true,
  );
  assert.equal(admitted.status, "queued");
  const basis = { taskId: task.id, attemptId: admitted.attemptId };
  const launch = await prepareAuthorizedWorkHandoff(
    { ...access, confirmWorkspace: () => true },
    "direct",
    basis,
  );
  assert.equal(launch.status, "prepared");
  const history = prepareWorkAttemptAiHistory(a.environment, {
    ...basis,
    objectiveId: null,
  });
  assert.ok(history);
  const endStage = history.startStage({
    role: "executor",
    round: 0,
    selection: {
      provider: "codex",
      modelIdentifier: "fixture-model",
      reasoningEffort: "medium",
      workType: null,
    },
  } as Parameters<typeof history.startStage>[0]);
  endStage({ status: "completed" } as Parameters<typeof endStage>[0]);
  assert.equal(
    launch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  assert.equal(getAiHistory(a.environment, basis.attemptId)?.status, "open");
  const requested = executeRepositoryWorkDecision(access, {
    kind: "request",
    input: {
      kind: "continuation",
      target: { kind: "task", id: task.id },
      basis,
      question: "試行を続けるか",
    },
  });
  assert.ok("decision" in requested, JSON.stringify(requested));
  const id = requested.decision.id;
  assert.equal(
    executeRepositoryWorkDecision(access, {
      kind: "answer",
      id,
      input: { selectedOption: "cancel", comment: null },
    }).status,
    "saved",
  );
  const owner = {
    canQueue: false,
    onQueued: () => assert.fail("取消で試行を起動してはならない"),
    requester: { kind: "local", principalId: access.principalId },
    environment: a.environment,
  } as const;
  const applied = executeRepositoryWorkDecision(
    access,
    { kind: "apply", id },
    owner,
  );
  assert.equal(applied.status, "applied", JSON.stringify(applied));
  const closed = getAiHistory(a.environment, basis.attemptId);
  assert.ok(closed);
  assert.equal(closed.status, "cancelled");
  assert.ok(closed.endedAt && closed.endedAt >= closed.startedAt);
  const directory = path.join(a.root, ".crdd", "execution-intelligence");
  const day = fs.readdirSync(directory);
  const bytes = day.map((name) => fs.readFileSync(path.join(directory, name)));
  // 同じ適用の再送と、別の経路からの終了は記録を変えない。
  assert.equal(
    executeRepositoryWorkDecision(access, { kind: "apply", id }, owner).status,
    "applied",
  );
  closeWorkAttemptAiHistory(a.environment, basis.attemptId, "failed");
  history.complete("completed");
  assert.deepEqual(
    day.map((name) => fs.readFileSync(path.join(directory, name))),
    bytes,
  );
});

/** 履歴のない試行を閉じても保存領域を作らず、無効な領域も変更しない。 @trace PPR-IT-012 */
test("AI履歴の終了は、存在しない保存先を初期化しない", (t) => {
  const fixture = repository(t);
  const diagnostics: unknown[] = [];
  const environment = createTestRepositoryEnvironmentFrom(
    fixture.capability,
    fixture.root,
    {
      diagnostics: {
        lifecycle: async () => assert.fail("unexpected_lifecycle_notice"),
        activity: async (observation) => {
          diagnostics.push(observation);
        },
      },
    },
  );
  const config = path.join(fixture.root, ".crdd", "config");
  const directory = path.join(fixture.root, ".crdd", "execution-intelligence");
  fs.mkdirSync(config, { recursive: true });
  fs.writeFileSync(
    path.join(config, "repository-manifest.json"),
    `${JSON.stringify({ projectId: "fixture-project" })}\n`,
  );
  assert.throws(() => fs.lstatSync(directory), { code: "ENOENT" });
  closeWorkAttemptAiHistory(environment, "never-started", "cancelled");
  assert.throws(() => fs.lstatSync(directory), { code: "ENOENT" });
  assert.deepEqual(diagnostics, []);

  fs.writeFileSync(directory, "unavailable-directory-fixture", { flag: "wx" });
  closeWorkAttemptAiHistory(environment, "never-started", "cancelled");
  assert.equal(fs.lstatSync(directory).isFile(), true);
  assert.equal(
    fs.readFileSync(directory, "utf8"),
    "unavailable-directory-fixture",
  );
  assert.deepEqual(diagnostics, [
    {
      status: "unknown",
      reason: "split_work_activity_recording_unavailable",
      recordId: "never-started",
      effectState: "unknown",
      cleanupConfirmed: false,
    },
  ]);
});

/**
 * 保存Bindingの既知byte互換を確認する。
 * @responsibility 期待値を新helperから生成せず固定Goldenと照合する。
 * @trace PPR-IT-012
 */
test("保存Bindingは既存の固定byte契約を維持する", () => {
  assert.equal(
    deriveCoordinatorRepositoryBindingId("C:/fixture/repository"),
    "binding-d5a79868193da147c72219dac4a616eb24f197c3",
  );
});
