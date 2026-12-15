/**
 * Workspace試験の回復開始・候補検査診断を、同じTaskと有限な安全結果へ結合する。
 * @trace ERB-IT-021
 * @level IT
 * @scope 固定診断・stderr透過・終了時復元。外部AIと実Dockerは使用しない。
 * @boundary 受動通知→検証Toolの結果記録。AI Adapterは公開の計画・解析だけを使う。
 * @packageDocumentation
 * @responsibility Workspace試験の回復開始・候補検査診断を、同じTaskと有限な安全結果へ結合する。
 */

import assert from "node:assert/strict";
import { Writable } from "node:stream";
import test from "node:test";
import {
  type ExecutionPlan,
  parseProviderResult,
  planExecution,
} from "@qual-lab/crdd-ai-adapter";
import { inspectTaskStageDiagnostic } from "../support/task-diagnostic.ts";
import {
  captureWorkspaceTaskDiagnostic,
  parseWorkspaceDiagnosticJson,
} from "../support/workspace-task-diagnostic.ts";

const correlation = "11111111-2222-4333-8444-555555555555";
const foreignAttempt = "aaaaaaaa-bbbb-4ccc-addd-eeeeeeeeeeee";
const recoveryId = "docker-task.00000000-0000-4000-8000-aaaaaaaaaaaa";
/**
 * Task相関を持つ診断event候補を構築する。
 * @responsibility Task相関を持つ診断event候補を構築する
 * @trace ERB-IT-021
 * @precondition 固定診断・stderr透過・終了時復元。外部AIと実Dockerは使用しない。
 * @stimulus Task相関を持つ診断event候補を構築する。
 * @observation 構築した候補、有限応答または検出した例外。
 * @oracle 呼出し元の対照試験へ固定入力・観測を渡し、実処理の成功を捏造しない。
 * @cleanup 実資源の所有は呼出し元Caseに残し、構築した合成値自体に解放処理はない。
 * @boundary 受動通知→検証Toolの結果記録。
 */
const event = (overrides: Record<string, unknown> = {}) => ({
  event: "coordinator_task_stage_observed",
  provider: "codex",
  taskRole: "executor",
  operationId: "OP-123456",
  taskAttempt: 0,
  recoveryCorrelationId: correlation,
  diagnostic: {
    taskRole: "executor",
    result: { reportedPathCount: 0, providerExecutionObservation: null },
  },
  ...overrides,
});
/**
 * 診断候補を試験用JSON frameへ符号化する。
 * @responsibility 診断候補を試験用JSON frameへ符号化する
 * @trace ERB-IT-021
 * @precondition 固定診断・stderr透過・終了時復元。外部AIと実Dockerは使用しない。
 * @stimulus 診断候補を試験用JSON frameへ符号化する。
 * @observation 構築した候補、有限応答または検出した例外。
 * @oracle 呼出し元の対照試験へ固定入力・観測を渡し、実処理の成功を捏造しない。
 * @cleanup 実資源の所有は呼出し元Caseに残し、構築した合成値自体に解放処理はない。
 * @boundary 受動通知→検証Toolの結果記録。
 */
const frame = (value: object) =>
  `[Coordinator lifecycle] ${JSON.stringify(value)}\n`;
const identity = {
  provider: "codex" as const,
  taskRole: "executor" as const,
  taskAttempt: 0 as const,
  operationId: "OP-123456",
  recoveryCorrelationId: correlation,
  recoveryId,
};
const stagesFor = (rounds: readonly number[], swapped = false) =>
  rounds.flatMap((round) =>
    (["executor", "reviewer"] as const).map((taskRole) => ({
      ...identity,
      provider:
        (taskRole === "executor") === swapped
          ? ("claude" as const)
          : ("codex" as const),
      taskRole,
      taskAttempt: round,
      recoveryId: `docker-task.00000000-0000-4000-8000-${(2 * round + (taskRole === "reviewer" ? 1 : 0)).toString(16).padStart(12, "0")}`,
    })),
  );

/**
 * 診断の件数・通知byte量では正規情報を失わない。
 * @responsibility 同じTaskの全通知を保持し相関・復元を維持する。
 * @trace ERB-IT-021
 * @precondition 自己生成のWritableと正規診断だけを使う。
 * @stimulus 17通知と4KiB超の正規通知を同じCollectorへ渡す。
 * @observation 全件・末尾Identity、captured、元write復元。
 * @oracle 量だけで失敗へ変換せず、不正文法の既存負例は拒否する。
 * @cleanup finishで元stream.writeへ復元し、外部Processを作らない。
 * @boundary Process内の受動診断。AI・Dockerなし。
 */
test("診断Collectorは17通知と4KiB超の正規通知を全量保持する", () => {
  const stream = new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
  });
  const original = stream.write;
  const collector = captureWorkspaceTaskDiagnostic(stream);
  const identities = Array.from({ length: 17 }, (_, index) => ({
    ...identity,
    operationId:
      index === 16 ? `OP-${"1".repeat(5000)}` : `OP-${123456 + index}`,
    recoveryId: `docker-task.00000000-0000-4000-8000-${(index + 1).toString(16).padStart(12, "0")}`,
  }));
  for (const item of identities) {
    const text = frame(event({ operationId: item.operationId }));
    if (item === identities[16]) assert.ok(Buffer.byteLength(text) > 4096);
    stream.write(text);
  }
  const result = collector.finish(
    correlation,
    identities.map((item) => item.recoveryId),
    identities,
  );
  assert.equal(result.stages.captureStatus, "captured");
  assert.equal(result.stages.events.length, 17);
  assert.equal(
    result.stages.events[16]?.operationId,
    identities[16]?.operationId,
  );
  assert.equal(result.closed, true);
  assert.equal(stream.write, original);
});

/**
 * Codex実行者の合成出力をAI Adapterの公開解析へ渡し、実行観測だけを取り出す。
 * @responsibility 段階診断の入力を、Coordinatorが本番で受け取る公開解析の結果から作る。
 * @trace ERB-IT-021
 * @precondition 合成JSONLだけを使い、Providerを起動しない。
 * @stimulus 固定の計画と合成出力を公開の解析へ渡す。
 * @observation 計画・解析の状態と実行観測。
 * @oracle 計画がready、解析がconfirmedで実行観測を持つ。
 * @cleanup 合成値だけで解放する資源はない。
 * @boundary Coordinator試験→AI Adapter公開入口。
 */
function observeCodexExecutorOutput(raw: string) {
  const plan = planExecution({
    provider: "codex",
    purpose: "task",
    modelSelection: {
      provider: "codex",
      modelIdentifier: "gpt-6.1-sol",
      identifierKind: "exact",
      reasoningEffort: "medium",
    },
    input: {
      provider: "codex",
      mode: "isolated_task",
      taskRole: "executor",
      effort: "medium",
    },
  });
  assert.equal(plan.status, "ready");
  const parsed = parseProviderResult(plan as ExecutionPlan, {
    stdout: raw,
    stderr: "",
    exitCode: 0,
  });
  assert.equal(parsed.status, "confirmed");
  assert.ok(parsed.providerExecutionObservation);
  return parsed.providerExecutionObservation;
}

/** 境界終端は既存一次失敗だけを保存し、本文・別試行・不完全相関を受理しない。
 * @trace ERB-IT-021
 * @boundary 合成通知→同じ有限collector。AI・Docker・Filesystemなし。
 * @responsibility 境界終端診断は要求・応答・Receiptの停止点を完全相関で搬送する
 * @precondition 固定診断・stderr透過・終了時復元。外部AIと実Dockerは使用しない。
 * @stimulus 境界終端診断は要求・応答・Receiptの停止点を完全相関で搬送するの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 境界終端診断は要求・応答・Receiptの停止点を完全相関で搬送するという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 */
test("境界終端診断は要求・応答・Receiptの停止点を完全相関で搬送する", () => {
  for (const stage of [
    "command_start",
    "command_wait",
    "resource_receipt_record",
  ] as const) {
    for (const mode of [
      "valid",
      "null",
      "missing",
      "foreign",
      "attempt",
      "recovery",
      "duplicate",
      "extra",
      "raw-primary",
      "foreign-many",
    ] as const) {
      let forwarded = 0;
      const stream = new Writable({
        write(_c, _e, done) {
          forwarded++;
          done();
        },
      });
      const original = stream.write;
      const collector = captureWorkspaceTaskDiagnostic(stream);
      const value = {
        event: "coordinator_provider_boundary_settled",
        ...identity,
        providerContainerCreatedObserved: false,
        providerProcessStartedObserved: false,
        providerProcessCompletionObserved: false,
        providerProcessExitStatusClass: "not_observed",
        processTreeTerminationObserved: false,
        containersAbsentObserved: false,
        networksAbsentObserved: true,
        cleanupConfirmed: false,
        primaryFailure:
          mode === "null"
            ? null
            : {
                purpose: "create_subscription_auth_probe",
                stage,
                reason: "executor_attempt_failed_closed",
                exceptionCode: null,
                commandHandleObtained: stage !== "command_start",
                responseObserved: stage === "resource_receipt_record",
                receiptRecorded: false,
                commandObservation:
                  stage === "resource_receipt_record"
                    ? { exitCode: 0, stdoutBytes: 65, stderrBytes: 0 }
                    : null,
                ...(mode === "raw-primary" ? { raw: "DO_NOT_RETAIN" } : {}),
              },
        ...(mode === "foreign"
          ? {
              recoveryCorrelationId: foreignAttempt,
            }
          : {}),
        ...(mode === "attempt" ? { taskAttempt: 1 } : {}),
        ...(mode === "recovery"
          ? {
              recoveryId: "docker-task.00000000-0000-4000-8000-dddddddddddd",
            }
          : {}),
        ...(mode === "extra" ? { text: "DO_NOT_RETAIN" } : {}),
      };
      if (mode !== "missing") stream.write(frame(value));
      if (mode === "duplicate") stream.write(frame(value));
      if (mode === "foreign-many")
        for (let i = 1; i <= 16; i++)
          stream.write(
            frame({
              ...value,
              operationId: `OP-${123456 + i}`,
              recoveryId: `docker-task.00000000-0000-4000-8000-${i.toString(16).padStart(12, "0")}`,
            }),
          );
      const result = collector.finish(
        correlation,
        [recoveryId],
        [identity],
        [],
        false,
        true,
      );
      assert.equal(stream.write, original);
      assert.equal(result.boundary.closed, true);
      assert.equal(
        result.boundary.captureStatus,
        mode === "valid" || mode === "null"
          ? "captured"
          : mode === "missing"
            ? "missing"
            : "invalid",
      );
      assert.equal(
        result.boundary.events.length,
        mode === "valid" || mode === "null" ? 1 : 0,
      );
      if (mode === "valid")
        assert.equal(result.boundary.events[0]?.primaryFailure?.stage, stage);
      if (mode === "null")
        assert.equal(result.boundary.events[0]?.primaryFailure, null);
      assert.equal(JSON.stringify(result).includes("DO_NOT_RETAIN"), false);
      assert.equal(forwarded > 0, mode !== "missing");
    }
  }
});

/** 退役後の履歴帰属は完全Identity確認と区別し、exact参照欠落を推測しない。
 * @trace ERB-IT-021
 * @boundary 合成の履歴参照→既存collector。保存や実資源の操作なし。
 * @responsibility 境界終端の履歴のみ帰属は同exact参照一件に限定する
 * @precondition 固定診断・stderr透過・終了時復元。外部AIと実Dockerは使用しない。
 * @stimulus 境界終端の履歴のみ帰属は同exact参照一件に限定するの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 境界終端の履歴のみ帰属は同exact参照一件に限定するという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 */
test("境界終端の履歴のみ帰属は同exact参照一件に限定する", () => {
  for (const mode of [
    "valid",
    "missing",
    "duplicate",
    "recovery",
    "task",
    "operation",
    "provider",
  ] as const) {
    const stream = new Writable({
      write(_c, _e, done) {
        done();
      },
    });
    const collector = captureWorkspaceTaskDiagnostic(stream);
    stream.write(
      frame({
        event: "coordinator_provider_boundary_settled",
        ...identity,
        ...(mode === "provider" && { provider: "claude" }),
        providerContainerCreatedObserved: false,
        providerProcessStartedObserved: false,
        providerProcessCompletionObserved: false,
        providerProcessExitStatusClass: "not_observed",
        processTreeTerminationObserved: false,
        containersAbsentObserved: false,
        networksAbsentObserved: true,
        cleanupConfirmed: false,
        primaryFailure: null,
      }),
    );
    const history = {
      operationId: mode === "operation" ? "OP-999999" : identity.operationId,
      recoveryCorrelationId: mode === "task" ? foreignAttempt : correlation,
      recoveryId:
        mode === "recovery"
          ? "docker-task.00000000-0000-4000-8000-dddddddddddd"
          : recoveryId,
    };
    const result = collector.finish(
      correlation,
      [],
      [],
      mode === "missing"
        ? []
        : mode === "duplicate"
          ? [history, history]
          : [history],
      false,
      true,
    );
    assert.equal(
      result.boundary.captureStatus,
      mode === "valid" ? "task_history_only" : "invalid",
    );
    assert.equal(result.boundary.events.length, mode === "valid" ? 1 : 0);
    assert.equal(result.boundary.closed, true);
  }
});

/**
 * 四段階は同じ取得器で相関し、復元・不正入力拒否と本文非保存を維持する。
 * @responsibility 段階診断は初回・是正の編集とレビューを本文なしで搬送する
 * @trace ERB-IT-021
 * @precondition 固定診断・stderr透過・終了時復元。外部AIと実Dockerは使用しない。
 * @stimulus 段階診断は初回・是正の編集とレビューを本文なしで搬送するの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 段階診断は初回・是正の編集とレビューを本文なしで搬送するという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 * @boundary 受動通知→検証Toolの結果記録。
 */
test("段階診断は初回・是正の編集とレビューを本文なしで搬送する", () => {
  for (const mode of [
    "valid",
    "foreign",
    "duplicate",
    "extra",
    "missing-category",
    "role-mismatch",
    "foreign-many",
  ] as const) {
    const stream = new Writable({
      write(_c, _e, done) {
        done();
      },
    });
    const original = stream.write;
    const collector = captureWorkspaceTaskDiagnostic(stream);
    for (const attempt of [0, 1, 2])
      for (const role of ["executor", "reviewer"] as const) {
        const diagnostic =
          role === "executor"
            ? {
                taskRole: role,
                result: {
                  reportedPathCount: 0,
                  providerExecutionObservation: null,
                },
              }
            : {
                taskRole: role,
                decision: "changes_requested",
                findingCount: 1,
                categoryCounts: [1, 0, 0, 0],
              };
        const value = {
          ...event(),
          event: "coordinator_task_stage_observed",
          taskRole: role,
          provider: role === "executor" ? "codex" : "claude",
          taskAttempt: attempt,
          diagnostic:
            mode === "extra"
              ? { ...diagnostic, text: "DO_NOT_RETAIN" }
              : mode === "missing-category" && role === "reviewer"
                ? { ...diagnostic, categoryCounts: [0, 0, 0, 0] }
                : diagnostic,
          ...(mode === "foreign"
            ? {
                recoveryCorrelationId: foreignAttempt,
              }
            : {}),
          ...(mode === "role-mismatch"
            ? { taskRole: role === "executor" ? "reviewer" : "executor" }
            : {}),
        };
        stream.write(frame(value));
        if (mode === "duplicate") stream.write(frame(value));
        if (mode === "foreign-many")
          for (let i = 0; i < 17; i++)
            stream.write(
              frame({
                ...value,
                operationId: `OP-${200000 + attempt * 100 + (role === "reviewer" ? 50 : 0) + i}`,
              }),
            );
      }
    const expected = stagesFor([0, 1, 2]);
    const result = collector.finish(
      correlation,
      expected.map((stage) => stage.recoveryId),
      expected,
      [],
      true,
    );
    assert.equal(result.closed, true);
    assert.equal(stream.write, original);
    assert.equal(
      result.stages.captureStatus,
      mode === "valid" ? "captured" : "invalid",
    );
    assert.equal(result.stages.events.length, mode === "valid" ? 6 : 0);
    assert.equal(JSON.stringify(result).includes("DO_NOT_RETAIN"), false);
  }
  for (const result of [
    { reportedPathCount: 0 },
    {
      reportedPathCount: 0,
      providerExecutionObservation: null,
      rawPath: "DO_NOT_RETAIN",
    },
    { reportedPathCount: -1, providerExecutionObservation: null },
  ]) {
    assert.equal(
      inspectTaskStageDiagnostic({ taskRole: "executor", result }),
      null,
    );
  }
  assert.equal(
    inspectTaskStageDiagnostic({
      taskRole: "reviewer",
      decision: "approved",
      findingCount: 1,
      categoryCounts: [1, 0, 0, 0],
    }),
    null,
  );
});

/**
 * 公開解析が返した内部エラー件数を段階診断へ搬送し、本文を保持しない。
 * 観測そのものの版・欠測・部分集合の検査はAI Adapterの試験が所有する。
 * @responsibility 内部エラー観測の件数は段階診断へ本文なしで搬送する
 * @trace ERB-IT-021
 * @precondition 固定診断・stderr透過・終了時復元。外部AIと実Dockerは使用しない。
 * @stimulus 内部エラーと既知警告を含む合成出力を公開解析へ渡し、段階診断へ投影する。
 * @observation 投影の件数と本文の不在。
 * @oracle 件数が投影され、元の本文を含まない。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 * @boundary 受動通知→検証Toolの結果記録。
 */
test("内部エラー観測の件数は段階診断へ本文なしで搬送する", () => {
  const raw = [
    {
      type: "item.completed",
      item: {
        type: "error",
        message: "Code Mode host spawn failed: permission denied DO_NOT_RETAIN",
      },
    },
    {
      type: "item.completed",
      item: {
        type: "agent_message",
        text: JSON.stringify({
          status: "completed",
          summary: "synthetic",
          changedPaths: [],
          verification: [],
        }),
      },
    },
    { type: "turn.completed" },
  ]
    .map((entry) => JSON.stringify(entry))
    .join("\n");
  const projection = inspectTaskStageDiagnostic({
    taskRole: "executor",
    result: {
      reportedPathCount: 0,
      providerExecutionObservation: observeCodexExecutorOutput(raw),
    },
  });
  assert.ok(projection);
  assert.equal(
    JSON.stringify(projection).includes('"itemErrorHostMentionCount":1'),
    true,
  );
  assert.equal(JSON.stringify(projection).includes("DO_NOT_RETAIN"), false);
  const warning =
    "Under-development features enabled: code_mode. Under-development features are incomplete and may behave unpredictably. To suppress this warning, set `suppress_unstable_features_warning = true` in /DO_NOT_RETAIN/config.toml.";
  const warningProjection = inspectTaskStageDiagnostic({
    taskRole: "executor",
    result: {
      reportedPathCount: 0,
      providerExecutionObservation: observeCodexExecutorOutput(
        raw.replace(
          "Code Mode host spawn failed: permission denied DO_NOT_RETAIN",
          warning,
        ),
      ),
    },
  });
  assert.ok(warningProjection);
  assert.equal(
    JSON.stringify(warningProjection).includes(
      '"itemErrorKnownWarningTextCount":1',
    ),
    true,
  );
  assert.equal(
    JSON.stringify(warningProjection).includes('"itemErrorCount":1'),
    true,
  );
  assert.equal(
    JSON.stringify(warningProjection).includes(
      '"itemErrorUnclassifiedCount":1',
    ),
    true,
  );
  assert.equal(
    JSON.stringify(warningProjection).includes("DO_NOT_RETAIN"),
    false,
  );
});

/**
 * 完了を期待する段階の欠測・逆順は、Task成功や取得成功へ補完しない。
 * @responsibility 段階取得は完了時の二段階・四段階と欠測・逆順を区別する
 * @trace ERB-IT-021
 * @precondition 固定診断・stderr透過・終了時復元。外部AIと実Dockerは使用しない。
 * @stimulus 段階取得は完了時の二段階・四段階と欠測・逆順を区別するの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 段階取得は完了時の二段階・四段階と欠測・逆順を区別するという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 * @boundary 受動通知→検証Toolの結果記録。
 */
test("段階取得は同じ試行の保存順序と件数から完了・欠測・逆順を区別する", () => {
  for (const { rounds, swap, order, missing } of [
    { rounds: [0], swap: false, order: [0, 1], missing: false },
    { rounds: [0, 1], swap: false, order: [0, 1, 2, 3], missing: false },
    {
      rounds: [0, 1, 2],
      swap: true,
      order: [0, 1, 2, 3, 4, 5],
      missing: false,
    },
    { rounds: [3], swap: true, order: [0, 1], missing: false },
    { rounds: [0], swap: false, order: [], missing: true },
    { rounds: [0], swap: false, order: [0], missing: true },
    { rounds: [0], swap: false, order: [1, 0], missing: true },
  ]) {
    const stream = new Writable({
      write(_c, _e, done) {
        done();
      },
    });
    const collector = captureWorkspaceTaskDiagnostic(stream);
    const expected = stagesFor(rounds, swap);
    for (const index of order) {
      const stage = expected[index];
      assert.ok(stage);
      const role = stage.taskRole;
      stream.write(
        frame({
          ...event(),
          event: "coordinator_task_stage_observed",
          taskRole: role,
          provider: stage.provider,
          taskAttempt: stage.taskAttempt,
          diagnostic:
            role === "executor"
              ? {
                  taskRole: role,
                  result: {
                    reportedPathCount: 0,
                    providerExecutionObservation: null,
                  },
                }
              : {
                  taskRole: role,
                  decision: "approved",
                  findingCount: 0,
                  categoryCounts: [0, 0, 0, 0],
                },
        }),
      );
    }
    const result = collector.finish(
      correlation,
      expected.map((stage) => stage.recoveryId),
      expected,
      [],
      true,
    );
    assert.equal(result.stages.captureStatus, missing ? "missing" : "captured");
    assert.equal(result.stages.closed, true);
  }
});

/**
 * 診断の件数・一致関係と既存コマンド観測を共通検査へ接続する。
 * @responsibility 診断frameは重複key・異なるevent・非objectを保持しない
 * @trace ERB-IT-021
 * @precondition 固定診断・stderr透過・終了時復元。外部AIと実Dockerは使用しない。
 * @stimulus 診断frameは重複key・異なるevent・非objectを保持しないの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 診断frameは重複key・異なるevent・非objectを保持しないという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 * @boundary 受動通知→検証Toolの結果記録。
 */
test("診断frameは重複key・異なるevent・非objectを保持しない", () => {
  const value = event();
  for (const suffix of [
    ',"event":"wrong"}',
    ',"event":null}',
    "}",
    "[]",
    "null",
  ]) {
    const stream = new Writable({
      write(_c, _e, done) {
        done();
      },
    });
    const collector = captureWorkspaceTaskDiagnostic(stream);
    const json = JSON.stringify(value);
    const text = suffix.startsWith(",")
      ? json.slice(0, -1) + suffix
      : json.slice(0, json.indexOf(",")) + suffix;
    stream.write(`[Coordinator lifecycle] ${text}\n`);
    const result = collector.finish(correlation, [recoveryId], [identity]);
    assert.equal(result.stages.captureStatus, "invalid");
    assert.deepEqual(result.stages.events, []);
    assert.equal(result.closed, true);
  }
});

test("診断の解析は128階層を超える本文を受理せず元ストリームの出力を変えない", () => {
  const markers = JSON.stringify({ text: `\\"${"[{".repeat(130)}` });
  assert.deepEqual(parseWorkspaceDiagnosticJson(markers), JSON.parse(markers));
  const nested = (depth: number) =>
    `${"[".repeat(depth)}true${"]".repeat(depth)}`;
  assert.deepEqual(
    parseWorkspaceDiagnosticJson(nested(128)),
    JSON.parse(nested(128)),
  );
  assert.equal(parseWorkspaceDiagnosticJson(nested(129)), null);

  const observed: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, done) {
      observed.push(String(chunk));
      done();
    },
  });
  const collector = captureWorkspaceTaskDiagnostic(stream);
  const payload = `[Coordinator lifecycle] {"event":"coordinator_task_stage_observed","diagnostic":${nested(128)}}\n`;
  stream.write(payload);
  const result = collector.finish(correlation, [recoveryId], [identity]);
  assert.deepEqual(observed, [payload]);
  assert.equal(result.stages.captureStatus, "invalid");
  assert.deepEqual(result.stages.events, []);
  assert.equal(result.closed, true);
});

/**
 * 元write・callbackを透過し、検査済みイベントだけを同じTaskへ返す。
 * @responsibility 段階・境界Collectorは元stderrを透過し同じTaskだけ取得する
 * @trace ERB-IT-021
 * @precondition 固定診断・stderr透過・終了時復元。外部AIと実Dockerは使用しない。
 * @stimulus 段階・境界Collectorは元stderrを透過し同じTaskだけ取得するの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 段階・境界Collectorは元stderrを透過し同じTaskだけ取得するという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 * @boundary 受動通知→検証Toolの結果記録。
 */
test("段階・境界Collectorは元stderrを透過し同じTaskだけ取得する", async () => {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, done) {
      chunks.push(chunk.toString());
      done();
    },
  });
  const original = stream.write;
  const collector = captureWorkspaceTaskDiagnostic(stream);
  assert.equal(collector.available, true);
  stream.write("arbitrary private output\n");
  await new Promise<void>((resolve, reject) => {
    stream.write(frame(event()), (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
  const result = collector.finish(correlation, [recoveryId], [identity]);
  assert.equal(result.stages.captureStatus, "captured");
  assert.equal(result.closed, true);
  assert.deepEqual(result.stages.events, [event()]);
  assert.equal(stream.write, original);
  assert.equal(chunks.join(""), `arbitrary private output\n${frame(event())}`);
  assert.equal(
    JSON.stringify(result).includes("arbitrary private output"),
    false,
  );
});

/**
 * 欠測・拒否・余分なField・別相関・重複を成功診断へ丸めない。
 * @responsibility 段階・境界Collectorは欠測・不正・別Taskを区別する
 * @trace ERB-IT-021
 * @precondition 固定診断・stderr透過・終了時復元。外部AIと実Dockerは使用しない。
 * @stimulus 段階・境界Collectorは欠測・不正・別Taskを区別する対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 段階・境界Collectorは欠測・不正・別Taskを区別するという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 * @boundary 受動通知→検証Toolの結果記録。
 */
test("段階・境界Collectorは欠測・不正・別Taskを区別する", () => {
  for (const scenario of [
    "empty-success",
    "missing",
    "split",
    "coalesced",
    "invalid-stage-value",
    "extra",
    "foreign-correlation",
    "foreign-operation",
    "duplicate",
    "foreign-many",
    "extra-field-large",
    "double-install",
  ]) {
    const stream = new Writable({
      write(_chunk, _encoding, done) {
        done();
      },
    });
    const original = stream.write;
    const collector = captureWorkspaceTaskDiagnostic(stream);
    let expected = "invalid";
    if (scenario === "empty-success") expected = "captured";
    else if (scenario === "missing" || scenario === "split") {
      expected = "missing";
      if (scenario === "split") {
        const text = frame(event());
        stream.write(text.slice(0, 10));
        stream.write(text.slice(10));
      }
    } else if (scenario === "coalesced")
      stream.write(`${frame(event())}other\n`);
    else if (scenario === "invalid-stage-value")
      stream.write(frame(event({ diagnostic: { taskRole: "executor" } })));
    else if (scenario === "extra")
      stream.write(frame(event({ path: "private" })));
    else if (scenario === "foreign-correlation")
      stream.write(
        frame(
          event({
            recoveryCorrelationId: correlation.replace("11111111", "99999999"),
          }),
        ),
      );
    else if (scenario === "foreign-operation")
      stream.write(frame(event({ operationId: "OP-999999" })));
    else if (scenario === "duplicate") {
      stream.write(frame(event()));
      stream.write(frame(event()));
    } else if (scenario === "foreign-many") {
      expected = "invalid";
      for (let n = 0; n < 17; n++)
        stream.write(frame(event({ operationId: `OP-${123456 + n}` })));
    } else if (scenario === "extra-field-large") {
      expected = "invalid";
      stream.write(frame(event({ padding: "x".repeat(5000) })));
    } else if (scenario === "double-install") {
      expected = "captured";
      const second = captureWorkspaceTaskDiagnostic(stream);
      assert.equal(second.available, false);
      assert.equal(
        second.finish(correlation, []).stages.captureStatus,
        "collector_unavailable",
      );
    }
    const result = collector.finish(
      correlation,
      [recoveryId],
      [identity],
      [],
      scenario === "missing" || scenario === "split",
    );
    assert.equal(result.stages.captureStatus, expected, scenario);
    assert.deepEqual(result.stages.events, [], scenario);
    assert.equal(result.closed, true, scenario);
    assert.equal(stream.write, original, scenario);
  }
});

/** 現行の段階通知では同じTaskの別操作・別役割／試行を取り違えない。 @trace ERB-IT-021 */
test("段階通知は現在の操作・提供元・役割・試行の一致を要求する", () => {
  for (const [data, accepted] of [
    [{}, true],
    [{ provider: "claude" }, false],
    [{ taskRole: "reviewer" }, false],
    [
      {
        taskRole: "reviewer",
        diagnostic: {
          taskRole: "reviewer",
          decision: "approved",
          findingCount: 0,
          categoryCounts: [0, 0, 0, 0],
        },
      },
      false,
    ],
    [{ taskAttempt: 1 }, false],
    [{ operationId: "OP-999999" }, false],
    [{ recoveryCorrelationId: `operation-${correlation}` }, false],
  ] as const) {
    const stream = new Writable({
      write(_chunk, _encoding, done) {
        done();
      },
    });
    const collector = captureWorkspaceTaskDiagnostic(stream);
    stream.write(frame(event(data)));
    const result = collector.finish(correlation, [recoveryId], [identity]);
    assert.equal(
      result.stages.captureStatus,
      accepted ? "captured" : "invalid",
    );
    assert.equal(result.stages.events.length, accepted ? 1 : 0);
    assert.ok(result.closed);
  }
});

/**
 * 復元できない場合は同Processで新しい取得を許可しない。
 * @responsibility 段階・境界Collectorは復元不能後の再設置を拒否する
 * @trace ERB-IT-021
 * @precondition 固定診断・stderr透過・終了時復元。外部AIと実Dockerは使用しない。
 * @stimulus 段階・境界Collectorは復元不能後の再設置を拒否するの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 段階・境界Collectorは復元不能後の再設置を拒否するという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 * @boundary 受動通知→検証Toolの結果記録。
 */
test("段階・境界Collectorは復元不能後の再設置を拒否する", () => {
  const stream = new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
  });
  const collector = captureWorkspaceTaskDiagnostic(stream);
  /**
   * 元Writerと異なる関数を用意して復元失敗を刺激する。
   * @responsibility 元Writerと異なる関数を用意して復元失敗を刺激する
   * @trace ERB-IT-021
   * @precondition 固定診断・stderr透過・終了時復元。外部AIと実Dockerは使用しない。
   * @stimulus 元Writerと異なる関数を用意して復元失敗を刺激する。
   * @observation 構築した候補、有限応答または検出した例外。
   * @oracle 呼出し元の対照試験へ固定入力・観測を渡し、実処理の成功を捏造しない。
   * @cleanup 実資源の所有は呼出し元Caseに残し、構築した合成値自体に解放処理はない。
   * @boundary 受動通知→検証Toolの結果記録。
   */
  const foreignWrite = (() => true) as typeof stream.write;
  stream.write = foreignWrite;
  const result = collector.finish(correlation, []);
  assert.equal(result.closed, false);
  assert.equal(stream.write, foreignWrite);
  assert.equal(result.stages.captureStatus, "invalid");
  assert.equal(result.boundary.captureStatus, "invalid");
  assert.equal(result.boundary.closed, false);
  const next = captureWorkspaceTaskDiagnostic(stream);
  assert.equal(next.available, false);
  assert.equal(
    next.finish(correlation, []).stages.captureStatus,
    "collector_unavailable",
  );
});

/**
 * writeの復元代入自体が失敗しても同じProcessのlatchを解除しない。
 * @responsibility 段階・境界Collectorは復元代入の拒否と無反映を保持する
 * @trace ERB-IT-021
 * @precondition 固定診断・stderr透過・終了時復元。外部AIと実Dockerは使用しない。
 * @stimulus 段階・境界Collectorは復元代入の拒否と無反映を保持するの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 段階・境界Collectorは復元代入の拒否と無反映を保持するという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 * @boundary 受動通知→検証Toolの結果記録。
 */
test("段階・境界Collectorは復元代入の拒否と無反映を保持する", async () => {
  for (const mode of ["throw", "ignored"] as const) {
    // 復元不能の所有フラグは意図的に残るので、故障条件ごとに実モジュールを分離する。
    const diagnostic: typeof import("../support/workspace-task-diagnostic.ts") =
      await import(
        new URL(
          `../support/workspace-task-diagnostic.ts?restore=${mode}`,
          import.meta.url,
        ).href
      );
    const stream = new Writable({
      write(_chunk, _encoding, callback) {
        callback();
      },
    });
    const original = stream.write;
    let current = original;
    let assignments = 0;
    Object.defineProperty(stream, "write", {
      get: () => current,
      set: (value: typeof original) => {
        if (++assignments > 1) {
          if (mode === "throw") throw new Error("restore denied");
          return;
        }
        current = value;
      },
    });
    const collector = diagnostic.captureWorkspaceTaskDiagnostic(stream);
    assert.equal(collector.available, true);
    const installedWriter = stream.write;
    assert.notEqual(installedWriter, original);
    const result = collector.finish(null, []);
    assert.equal(assignments, 2);
    assert.equal(stream.write, installedWriter);
    assert.equal(result.closed, false);
    assert.equal(result.stages.captureStatus, "invalid");
    assert.equal(result.boundary.captureStatus, "invalid");
    assert.equal(result.boundary.closed, false);
    assert.equal(
      diagnostic.captureWorkspaceTaskDiagnostic(stream).available,
      false,
    );
    assert.equal(assignments, 2);
  }
});
