/**
 * 試行の終端状態・清掃・結果公開の共同条件を反証する。
 * @packageDocumentation
 * @responsibility 元回復参照と五清掃条件の終端投影を検査する。
 * @trace ERB-UT-023
 * @level UT
 * @scope 実宣言の純粋な値投影。実Process・Docker・保存なし。
 * @boundary Executorの試行終端結果。
 */
import assert from "node:assert/strict";
import test from "node:test";
import type { StartResult } from "../../src/index.ts";
import {
  createCompletionResult,
  createStartResult,
} from "../../src/lifecycle/attempt.ts";
import type { CompletionResultInput } from "../../src/lifecycle/types.ts";

/**
 * 選択三項目の全存在／全不存在を型検査で固定する。
 * @responsibility 実Factoryが作らない部分的な選択情報を公開型が許容しない。
 * @trace ERB-UT-023
 * @precondition 型検査ではexpect-errorを必ず消費し、実行時は局所値だけを扱う。
 * @stimulus 全存在・全不存在と、六つの部分集合。
 * @observation 正例の型成立と、各部分集合のコンパイル拒否。
 * @oracle 一項目又は二項目だけの選択値はStartResultにならない。
 * @cleanup N/A: 外部資源なし。
 * @boundary ERB-UT-023=N/A: 型・合成値・有限依存の検査。実AI・Docker・保存なし。

 */
test("選択三項目の部分集合を明示結果型が拒否する", () => {
  const base = {
    kind: "attempt" as const,
    status: "blocked" as const,
    reason: "synthetic",
    controlCapability: null,
    completion: null,
    operationId: null,
    recoveryId: null,
    cleanupConfirmed: true,
    manualRecoveryRequired: false,
    dockerEffectStarted: false as const,
    providerRequestStarted: false as const,
    normalizedResult: null,
    rawOutputReported: false as const,
    untrustedProviderTextReported: false as const,
    credentialAbsenceVerified: false as const,
    hostPathReported: false as const,
    proxyCredentialReported: false as const,
  };
  const absent: StartResult<"attempt"> = base;
  const present: StartResult<"attempt"> = {
    ...base,
    selectionNotice: null,
    selectedModel: null,
    selectedEffort: null,
  };
  // @ts-expect-error 選択の通知だけを持つ結果は契約外。
  const noticeOnly: StartResult<"attempt"> = { ...base, selectionNotice: null };
  // @ts-expect-error 選択モデルだけを持つ結果は契約外。
  const modelOnly: StartResult<"attempt"> = { ...base, selectedModel: null };
  // @ts-expect-error 推論強度だけを持つ結果は契約外。
  const effortOnly: StartResult<"attempt"> = { ...base, selectedEffort: null };
  // @ts-expect-error 推論強度を欠く選択は契約外。
  const noEffort: StartResult<"attempt"> = {
    ...base,
    selectionNotice: null,
    selectedModel: null,
  };
  // @ts-expect-error モデルを欠く選択は契約外。
  const noModel: StartResult<"attempt"> = {
    ...base,
    selectionNotice: null,
    selectedEffort: null,
  };
  // @ts-expect-error 通知を欠く選択は契約外。
  const noNotice: StartResult<"attempt"> = {
    ...base,
    selectedModel: null,
    selectedEffort: null,
  };
  assert.equal(Object.hasOwn(absent, "selectedModel"), false);
  assert.equal(Object.hasOwn(present, "selectedModel"), true);
  void [noticeOnly, modelOnly, effortOnly, noEffort, noModel, noNotice];
});

/**
 * 明示型の開始成功結果で、実行Ownerの参照を保持する。
 * @responsibility Factoryが制御やPromiseを生成し直さないことを検査する。
 * @trace ERB-UT-023
 * @precondition 合成のControlと未実行Promise。
 * @stimulus 開始成功と既存選択metadataを渡す。
 * @observation status、exact参照、固定field、凍結。
 * @oracle 同じControlとPromiseを返し、Provider開始・清掃完了を推定しない。
 * @cleanup N/A: 実行も外部資源も作らない。
 * @boundary ERB-UT-023=N/A: 型・合成値・有限依存の検査。実AI・Docker・保存なし。

 */
test("開始成功と拒否は同じFactoryから生成し元のControlとPromiseを保つ", () => {
  const control = Object.freeze({});
  const completion = Promise.resolve(null as never);
  const started: StartResult<"attempt"> = createStartResult({
    status: "started",
    controlCapability: control,
    completion,
    operationId: "OP-123456",
    recoveryId: "exact-recovery",
    preparationFailed: false,
    selection: { notice: null, model: "synthetic", effort: null },
  });
  assert.equal(started.status, "started");
  assert.equal(started.controlCapability, control);
  assert.equal(started.completion, completion);
  assert.equal(started.providerRequestStarted, false);
  assert.equal(started.normalizedResult, null);
  assert.equal(started.selectedModel, "synthetic");
  assert.equal(Object.isFrozen(started), true);
  assert.equal(Object.hasOwn(started, "cleanupConfirmed"), false);
  const blocked: StartResult<"attempt"> = createStartResult({
    status: "blocked",
    reason: "synthetic",
  });
  assert.equal(blocked.status, "blocked");
  assert.equal(blocked.completion, null);
  assert.equal(Object.hasOwn(blocked, "selectedModel"), false);
});

/**
 * 開始拒否の清掃・回復参照・下位義務を全組合せで照合する。
 * @responsibility Effect前拒否を清掃成功や回復不要と混同しない。
 * @trace ERB-UT-023
 * @precondition 合成のreasonと回復参照だけを使用する。
 * @stimulus 三条件の八組合せを渡す。
 * @observation 清掃・manualRecoveryRequired・元参照・非公開field。
 * @oracle 下位義務、清掃不明、回復参照ありのいずれでもmanualを維持する。
 * @cleanup N/A: 値生成だけ。
 * @boundary ERB-UT-023=Direct Boundary: 開始拒否結果。

 */
test("開始拒否は清掃と元回復参照と下位義務を独立に保持する", () => {
  for (const clean of [false, true])
    for (const id of [null, "exact-recovery"])
      for (const lowerManual of [false, true]) {
        const result = createStartResult({
          status: "blocked",
          reason: "synthetic",
          cleanupConfirmed: clean,
          recoveryId: id,
          manualRecoveryRequired: lowerManual,
        });
        assert.ok(result.status === "blocked");
        assert.equal(result.cleanupConfirmed, clean);
        assert.equal(result.recoveryId, id);
        assert.equal(
          result.manualRecoveryRequired,
          lowerManual || !clean || id !== null,
        );
        assert.equal(result.dockerEffectStarted, false);
        assert.equal(result.completion, null);
        assert.equal(result.normalizedResult, null);
      }
});

/**
 * 四つの物理清掃条件と保存受理の全組合せを照合する。
 * @responsibility 一条件の欠測も成功や結果公開へ丸めないことを反証する。
 * @trace ERB-UT-023
 * @precondition Executor内の終端結果を組み立てる実関数を使う。
 * @stimulus 32組合せとcompleted／blocked／cancelledを渡す。
 * @observation 状態、元回復参照、本文とHash、回復Capabilityを照合する。
 * @oracle 全条件成立時だけ清掃確定し、本文公開はさらにcompletedを要する。
 * @cleanup N/A: 実Process、保存、Dockerを操作しない。
 * @boundary ERB-UT-023=Direct Boundary: Controller終端の相関不変条件。

 */
test("終端結果は技術清掃と上位保存の全32組合せを区別し、上位判断を所有しない", () => {
  const finding = {
    severity: "medium",
    path: "file.txt",
    category: "acceptance_criterion_not_met",
    criterionNumber: 1,
  } as const;
  const value = Object.freeze({
    decision: "changes_requested" as const,
    findingCount: 1,
    findingDiagnostics: [finding],
  });
  const findings = Object.freeze([
    { ...finding, message: "Synthetic finding." },
  ]);
  const capability = Object.freeze({});
  const usage = Object.freeze({
    provider: "claude",
    source: "claude_result_envelope",
    inputTokens: 1,
    outputTokens: 2,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    costUsd: 0.01,
    providerDurationMs: 3,
  } as const);
  for (let bits = 0; bits < 32; bits++) {
    const flags = {
      processTreeTerminationConfirmed: Boolean(bits & 1),
      containersAbsent: Boolean(bits & 2),
      networksAbsent: Boolean(bits & 4),
      homeLeaseReleased: Boolean(bits & 8),
      recoveryCompleted: Boolean(bits & 16),
    };
    for (const status of ["completed", "blocked", "cancelled"] as const) {
      const input: CompletionResultInput & {
        recoveryCompleted: boolean;
        recoveryFinalizationCapability: object;
      } = {
        status,
        reason:
          status === "completed"
            ? "provider_operation_completed"
            : status === "cancelled"
              ? "provider_operation_cancelled"
              : "executor_attempt_failed_closed",
        operationId: "OP-000001",
        recoveryId: "exact-recovery",
        ...flags,
        providerRequestStarted: true,
        cancellationRequested: status === "cancelled",
        resultSha256: "hash",
        resultBytes: 4,
        normalizedResult: value,
        reviewFindings: findings,
        providerExecutionObservation: value,
        providerTurnObservation: value,
        providerUsageObservation: usage,
        subscriptionAuthConfirmed: true,
        recoveryFinalizationCapability: capability,
      };
      const result = createCompletionResult(input);
      const clean = (bits & 15) === 15;
      assert.equal(result.cleanupConfirmed, clean);
      assert.equal(result.status, clean ? status : "blocked");
      assert.equal(result.recoveryId, "exact-recovery");
      assert.equal(result.manualRecoveryRequired, !clean);
      assert.equal(
        result.normalizedResult,
        clean && status === "completed" ? value : null,
      );
      assert.equal(
        result.resultSha256,
        clean && status === "completed" ? "hash" : null,
      );
      assert.equal(result.resultBytes, clean && status === "completed" ? 4 : 0);
      assert.equal(
        Object.hasOwn(result, "recoveryFinalizationCapability"),
        false,
      );
      assert.equal(
        result.providerExecutionObservation,
        clean && status === "completed" ? value : null,
      );
      assert.equal(
        result.providerTurnObservation,
        clean && status === "completed" ? value : null,
      );
      // 使用量は消費済みの事実であり、清掃確認後は状態にかかわらず返す。
      assert.equal(result.providerUsageObservation, clean ? usage : null);
      assert.equal(
        result.reviewFindings,
        clean && status === "completed" ? findings : null,
      );
      assert.equal("remediationCapability" in result, false);
      assert.equal(result.rawOutputReported, false);
    }
  }
});
