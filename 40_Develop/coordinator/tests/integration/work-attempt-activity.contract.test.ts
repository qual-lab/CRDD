/**
 * 分割試行のAI履歴（試行＝Group、各段＝実行）の記録を実Storeと故障注入で確認する。
 * @packageDocumentation
 * @responsibility 段ごとの役割・Provider・Model・推論の強さ・実測時間・結果の分類、固定診断値の不在、
 *   保存先の回復情報と試行結果の分離を検証する。
 * @trace ERP-IT-008
 * @level IT
 * @scope 合成Repository、実Store、保存先の故障。実AI・Dockerは使わない。
 * @boundary Coordinatorの試行記録から実行分析のStoreと診断へ。
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  type Execution,
  getGroup,
  listExecutions,
  type ReadResult,
  type StoreOptions,
} from "@qual-lab/crdd-execution-intelligence";
import { ExecutionStorageBlockedError } from "@qual-lab/crdd-execution-model";
import { prepareWorkAttemptAiHistory } from "../../src/lifecycle/environment.ts";
import { getExecutionIntelligenceStore } from "../../src/lifecycle/host.ts";
import { getTestRepository } from "../support/git-repository.ts";
import {
  createTestRepositoryEnvironmentFrom,
  testEnvironmentOf,
} from "../support/repository-environment.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

const work = {
  taskId: "task-fixture",
  attemptId: "attempt-fixture",
  objectiveId: "objective-fixture",
} as const;
const selection = {
  provider: "codex",
  modelIdentifier: "fixture-model",
  reasoningEffort: "medium",
  workType: null,
} as const;
const executionId = "attempt-fixture.executor.0";
const manifest = {
  projectId: "project.fixture",
  repositoryId: "repository.fixture",
  repositoryRole: "development",
};

function repository(t: test.TestContext) {
  const directory = createRepositoryTestDirectory("work-attempt-activity-");
  t.after(directory.cleanup);
  const root = directory.path;
  execFileSync("git", ["init", "--quiet", root], { windowsHide: true });
  const result = getTestRepository(root);
  assert.equal(result.status, "completed");
  const config = path.join(root, ".crdd", "config");
  const file = path.join(config, "repository-manifest.json");
  fs.mkdirSync(config, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(manifest));
  return { root, capability: result.capability, file };
}

test("試行をGroup、各段を実行として記録し、実測時間と分類だけを残す", (t) => {
  const { capability } = repository(t);
  const history = prepareWorkAttemptAiHistory(
    testEnvironmentOf(capability),
    work,
  );
  assert.ok(history);
  const store = getExecutionIntelligenceStore(
    testEnvironmentOf(capability),
    false,
  );
  assert.ok(store);
  const group = getGroup(store, work.attemptId);
  assert.equal(group.status, "completed");
  assert.equal(group.value?.state, "open");
  const endExecutor = history.startStage({
    role: "executor",
    round: 0,
    selection,
  });
  const opened = readExecution(store, executionId);
  assert.equal(opened.status, "completed");
  assert.equal(opened.value?.state, "open");
  endExecutor({
    status: "completed",
    reason: "completed",
    manualRecoveryRequired: false,
    finishedAt: performance.now(),
  });
  const endReviewer = history.startStage({
    role: "reviewer",
    round: 0,
    selection: { ...selection, provider: "claude", reasoningEffort: "high" },
  });
  endReviewer({
    status: "blocked",
    reason: "provider_process_exit_nonzero",
    manualRecoveryRequired: true,
  });
  endReviewer({
    status: "completed",
    reason: "completed",
    manualRecoveryRequired: false,
  });
  history.complete("failed");
  history.complete("completed");
  const executor = readExecution(store, executionId);
  assert.equal(executor.status, "completed");
  const value = executor.value;
  assert.ok(value?.completion);
  assert.equal(value.groupId, work.attemptId);
  assert.equal(value.role, "executor");
  assert.deepEqual(
    { ...value.metadata },
    {
      projectId: manifest.projectId,
      taskId: work.taskId,
      attemptId: work.attemptId,
      objectiveId: work.objectiveId,
      round: 0,
    },
  );
  assert.equal(value.configuration?.provider?.state, "observed");
  assert.equal(value.configuration?.model?.state, "observed");
  assert.equal(value.configuration?.reasoningEffort?.state, "observed");
  assert.equal(value.completion.elapsedMs.state, "observed");
  assert.equal(value.completion.outcome.status, "completed");
  assert.equal(value.completion.outcome.failureCategory, undefined);
  assert.equal(value.completion.usage?.inputTokens?.state, "not_observed");
  assert.equal(value.completion.usage?.cost?.state, "not_observed");
  // 固定の診断値（清掃済み・手動回復不要など）を記録しない。
  assert.equal(value.completion.diagnostic, undefined);
  assert.equal(value.completion.retention, "standard");
  const reviewer = readExecution(store, "attempt-fixture.reviewer.0");
  assert.equal(reviewer.status, "completed");
  assert.equal(reviewer.value?.completion?.outcome.status, "blocked");
  assert.equal(
    reviewer.value?.completion?.outcome.failureCategory,
    "provider_process_exit_nonzero",
  );
  assert.equal(reviewer.value?.completion?.retention, "unresolved");
  const closed = getGroup(store, work.attemptId);
  assert.equal(closed.status, "completed");
  assert.equal(closed.value?.completion?.status, "failed");
});

/**
 * Executorが搬送したProvider報告の使用量を、読めた項目だけ観測値として記録する。
 * @trace ERP-IT-008
 * @precondition 合成Repositoryと実Store。使用量は合成値。
 * @stimulus Claude（全項目）とCodex（トークンだけ）の使用量を段の終端へ渡す。
 * @observation 各実行のusage・providerDurationMsの状態・値・出所。
 * @oracle 報告値だけがobserved（出所はProviderの報告元）、費用はUSD・currency・reported、他はnot_observed。0で埋めない。
 * @cleanup 合成Repositoryを試験後に削除する。
 * @boundary 実Provider出力の形式はAI Adapterの試験が所有する。
 */
test("Provider報告の使用量を読めた項目だけ観測値として記録する", (t) => {
  const { capability } = repository(t);
  const history = prepareWorkAttemptAiHistory(
    testEnvironmentOf(capability),
    work,
  );
  assert.ok(history);
  const store = getExecutionIntelligenceStore(
    testEnvironmentOf(capability),
    false,
  );
  assert.ok(store);
  history.startStage({ role: "executor", round: 0, selection })({
    status: "completed",
    reason: "completed",
    manualRecoveryRequired: false,
    usage: {
      provider: "codex",
      source: "codex_turn_completed_usage",
      inputTokens: 2400,
      outputTokens: 90,
      cacheReadTokens: 2000,
      cacheWriteTokens: null,
      costUsd: null,
      providerDurationMs: null,
    },
  });
  history.startStage({
    role: "reviewer",
    round: 0,
    selection: { ...selection, provider: "claude" },
  })({
    status: "completed",
    reason: "completed",
    manualRecoveryRequired: false,
    usage: {
      provider: "claude",
      source: "claude_result_envelope",
      inputTokens: 10,
      outputTokens: 20,
      cacheReadTokens: 30,
      cacheWriteTokens: 40,
      costUsd: 0.12,
      providerDurationMs: 2500,
    },
  });
  // 保存値はnull prototypeで返るため、JSON値として比較する。
  const completionOf = (id: string) => {
    const read = readExecution(store, id);
    assert.equal(read.status, "completed");
    return JSON.parse(JSON.stringify(read.value?.completion ?? null));
  };
  const codex = completionOf(executionId);
  assert.ok(codex);
  const codexSource = "codex_turn_completed_usage";
  assert.deepEqual(codex.usage?.inputTokens, {
    state: "observed",
    value: 2400,
    source: codexSource,
  });
  assert.deepEqual(codex.usage?.outputTokens, {
    state: "observed",
    value: 90,
    source: codexSource,
  });
  assert.deepEqual(codex.usage?.cacheReadTokens, {
    state: "observed",
    value: 2000,
    source: codexSource,
  });
  assert.equal(codex.usage?.cacheWriteTokens?.state, "not_observed");
  assert.equal(codex.usage?.cost?.state, "not_observed");
  assert.equal(codex.providerDurationMs?.state, "not_observed");
  const claude = completionOf("attempt-fixture.reviewer.0");
  assert.ok(claude);
  const claudeSource = "claude_result_envelope";
  assert.deepEqual(claude.usage?.cacheWriteTokens, {
    state: "observed",
    value: 40,
    source: claudeSource,
  });
  assert.deepEqual(claude.usage?.cost, {
    state: "observed",
    value: { amount: 0.12, unit: "USD", kind: "currency", source: "reported" },
    source: claudeSource,
  });
  assert.deepEqual(claude.providerDurationMs, {
    state: "observed",
    value: 2500,
    source: claudeSource,
  });
});

test("受付時からManifestが変われば別Projectに試行を記録しない", (t) => {
  const { capability, file } = repository(t);
  const history = prepareWorkAttemptAiHistory(
    testEnvironmentOf(capability),
    work,
  );
  assert.ok(history);
  const store = getExecutionIntelligenceStore(
    testEnvironmentOf(capability),
    false,
  );
  assert.ok(store);
  fs.writeFileSync(
    file,
    JSON.stringify({ ...manifest, projectId: "project.other" }),
  );
  history.startStage({ role: "executor", round: 0, selection })({
    status: "completed",
    reason: "completed",
    manualRecoveryRequired: false,
  });
  assert.deepEqual(readExecution(store, executionId), {
    status: "completed",
    value: null,
  });
});

function observeFailure(
  t: test.TestContext,
  cause: unknown,
  failAppend = false,
  report: () => Promise<unknown> = () => {
    throw Error("fixture_diagnostic_unavailable");
  },
) {
  const observed: Array<Record<string, unknown>> = [];
  const { capability, root } = repository(t);
  if (failAppend) {
    // 日ごとFileを書込み用に開いたdescriptorのfsyncだけを失敗させる（Lockは対象外）。
    const open = fs.openSync,
      fsync = fs.fsyncSync,
      descriptors = new Set<number>();
    t.mock.method(fs, "openSync", (...args: Parameters<typeof open>) => {
      const fd = open(...args);
      if (/\d{4}-\d\d-\d\d\.jsonl$/u.test(String(args[0])) && args[1] !== "r")
        descriptors.add(fd);
      return fd;
    });
    t.mock.method(fs, "fsyncSync", (fd: number) => {
      if (descriptors.has(fd)) throw Error("fixture_private_reason");
      return fsync(fd);
    });
  }
  const history = prepareWorkAttemptAiHistory(
    createTestRepositoryEnvironmentFrom(capability, root, {
      diagnostics: {
        lifecycle: async () => assert.fail("unexpected_lifecycle_notice"),
        activity(event) {
          observed.push(event);
          return report();
        },
      },
      ...(!failAppend && {
        readExecutionIntelligenceConfig() {
          throw cause;
        },
      }),
    }),
    work,
  );
  assert.ok(history);
  assert.doesNotThrow(() => history.complete("completed"));
  history.complete("failed");
  if (!failAppend)
    assert.equal(
      getExecutionIntelligenceStore(testEnvironmentOf(capability), false),
      null,
    );
  return observed.map((value) => structuredClone(value));
}

test("保存先の拒否は書込みを発行せず、同じ記録ID・元の回復参照・失敗の内訳を渡す", (t) => {
  const cause = new ExecutionStorageBlockedError({
    status: "blocked",
    reason: "repository_runtime_data_ignore_registration_blocked",
    effectIssued: true,
    effectStateUnknown: false,
    effectConfirmation: "unknown",
    cleanupConfirmed: false,
    retryAllowed: true,
    recoveryReference: "fixture-original-recovery",
    repositoryPathReported: false,
  });
  const expected = {
    status: "blocked",
    recordId: work.attemptId,
    reason: cause.reason,
    effectState: "settled",
    effectIssued: true,
    effectStateUnknown: false,
    cleanupConfirmed: false,
    retryAllowed: true,
    manualRecoveryRequired: true,
    residualArtifactIds: [],
    recoveryReference: "fixture-original-recovery",
  };
  // Groupの開始と終了の二回とも同じ内訳を渡す。
  assert.deepEqual(observeFailure(t, cause), [expected, expected]);
});

test("未知エラーは本文や推測した回復参照を診断に含めない", (t) => {
  const unavailable = {
    status: "unknown",
    reason: "split_work_activity_recording_unavailable",
    recordId: work.attemptId,
    effectState: "unknown",
    cleanupConfirmed: false,
  };
  assert.deepEqual(
    observeFailure(t, Error("fixture private /test/internal/path")),
    [unavailable, unavailable],
  );
});

test("履歴記録の処理は診断を待たずに戻り、即時と後着の診断拒否を隔離する", async (t) => {
  let rejectLate!: (reason: Error) => void;
  const late = new Promise<void>((_resolve, reject) => {
    rejectLate = reject;
  });
  const unavailable = {
    status: "unknown",
    reason: "split_work_activity_recording_unavailable",
    recordId: work.attemptId,
    effectState: "unknown",
    cleanupConfirmed: false,
  };
  assert.deepEqual(
    observeFailure(t, Error("fixture"), false, () =>
      Promise.reject(Error("fixture_diagnostic_immediate_rejection")),
    ),
    [unavailable, unavailable],
  );
  assert.deepEqual(
    observeFailure(t, Error("fixture"), false, () => late),
    [unavailable, unavailable],
  );
  rejectLate(Error("fixture_diagnostic_late_rejection"));
  await new Promise<void>((resolve) => setImmediate(resolve));
});

test("履歴の追記失敗は元のIDと回復参照を保持し、理由を固定する", (t) => {
  const observed = observeFailure(t, undefined, true)[0];
  assert.equal(observed?.status, "blocked");
  assert.equal(observed.reason, "split_work_activity_recording_unavailable");
  assert.equal(observed.recordId, work.attemptId);
  assert.equal(observed.recoveryReference, work.attemptId);
  assert.equal(observed.effectState, "unknown");
  assert.equal(observed.effectIssued, true);
  assert.equal(observed.effectStateUnknown, true);
  assert.equal(observed.manualRecoveryRequired, true);
});

/** 公開の一覧から指定IDの実行を一件取り出す。正常な不存在はnull、一覧の拒否はそのまま返す。 */
function readExecution(
  store: StoreOptions,
  executionId: string,
): ReadResult<Execution | null> {
  const listed = listExecutions(store, { limit: Number.MAX_SAFE_INTEGER });
  return listed.status === "completed"
    ? {
        status: "completed",
        value:
          listed.value.executions.find((e) => e.executionId === executionId) ??
          null,
      }
    : listed;
}
