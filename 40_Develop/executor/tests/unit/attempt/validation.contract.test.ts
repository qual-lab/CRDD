/**
 * 単発実行の技術理由集合・一次故障の固定診断と選定値の捕捉を検査する。
 * @packageDocumentation
 * @responsibility 発行理由の一意性・用途対応、未知理由と不正な報告値・動的な選定値の拒否を確認する。
 * @trace ERB-UT-023
 * @level UT
 * @scope 固定理由・合成診断だけ。保存・回復処置は行わない。
 * @boundary Executorの技術理由・検証用診断。EMとの列一致はCoの接続試験が所有する。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { planExecution } from "@qual-lab/crdd-ai-adapter";
import type { IsolationCommandResult } from "@qual-lab/crdd-docker-isolation";
import { isPrimaryFailureDiagnostic } from "../../support/provider-diagnostic.ts";
import {
  ATTEMPT_COMPLETION_REASONS,
  convertCommandResult,
  isAttemptFailureReason,
  PURPOSES,
  parseModelSelection,
  SETUP_COMMAND_FAILURE_REASONS,
} from "../../../src/lifecycle/attempt.ts";

/** 非0終了の観測に対応するDocker Isolation公開分類の固定値。分類規則自体はDocker Isolationの試験が所有する。 */
function nonzeroExitClassification(
  observation: Readonly<{ stdout: string; stderr: string }>,
): IsolationCommandResult["classification"] {
  return Object.freeze({
    category: "nonzero_exit" as const,
    stdoutBytes: Buffer.byteLength(observation.stdout, "utf8"),
    stderrBytes: Buffer.byteLength(observation.stderr, "utf8"),
  });
}

test("Claude助言の非0終了だけに固定診断を搬送し自由文を拒否する", () => {
  const plan = planExecution({
    provider: "claude",
    purpose: "advice",
    modelSelection: {
      provider: "claude",
      modelIdentifier: "opus",
      identifierKind: "alias",
      reasoningEffort: "low",
    },
    allowedReferences: ["synthetic-reference"],
  });
  assert.equal(plan.status, "ready");
  const observation = {
    status: 1,
    signal: null,
    stdout: '{"type":"untrusted-marker"}',
    stderr: "",
    outputExceeded: false,
  };
  const purpose = "start_provider_attached";
  const failure = convertCommandResult(
    observation,
    purpose,
    "claude",
    nonzeroExitClassification(observation),
    plan,
  );
  assert.deepEqual(failure, {
    ok: false,
    reason: "provider_process_exit_nonzero",
    claudeFailureOutput: "not_result",
  });
  for (const candidate of [
    convertCommandResult(
      observation,
      purpose,
      "codex",
      nonzeroExitClassification(observation),
      plan,
    ),
    convertCommandResult(
      observation,
      "create_provider",
      "claude",
      nonzeroExitClassification(observation),
      plan,
    ),
  ])
    assert.equal(Object.hasOwn(candidate, "claudeFailureOutput"), false);
  const diagnostic = {
    purpose,
    stage: "execution_classification",
    reason: failure.reason,
    exceptionCode: null,
    commandHandleObtained: true,
    responseObserved: true,
    receiptRecorded: false,
    commandObservation: {
      exitCode: 1,
      stdoutBytes: observation.stdout.length,
      stderrBytes: 0,
    },
    claudeFailureOutput: "not_result",
  };
  assert.equal(isPrimaryFailureDiagnostic(diagnostic), true);
  assert.equal(
    isPrimaryFailureDiagnostic({
      ...diagnostic,
      claudeFailureOutput: "untrusted-marker",
    }),
    false,
  );
  assert.equal(
    isPrimaryFailureDiagnostic({
      ...diagnostic,
      commandObservation: { ...diagnostic.commandObservation, exitCode: 0 },
    }),
    false,
  );
});

/**
 * ターン数の不正報告診断をProvider側の現行条件へ照合する。
 * @responsibility 上限2を再導入せず、正常な報告を不正診断として受け付けない。
 * @trace ERB-UT-023
 * @precondition 非秘密の合成診断だけ。
 * @stimulus safe integer境界、小数、零、非canonical数値文字列。
 * @observation 診断の受理可否。
 * @oracle 不正報告の数値条件はsafe integerかつ1以上の否定と一致する。
 * @cleanup N/A: 外部資源なし。
 * @boundary ERB-UT-023=N/A: 型・合成値・有限依存の検査。実AI・Docker・保存なし。

 */
test("ターン不正診断は上限比較ではなく報告値の形式条件に一致する", () => {
  const diagnostic = {
    purpose: "start_provider_attached",
    stage: "provider_result_normalization",
    reason: "ai_adapter_advice_claude_turn_count_invalid",
    exceptionCode: null,
    commandHandleObtained: true,
    responseObserved: true,
    receiptRecorded: false,
    commandObservation: { exitCode: 0, stdoutBytes: 1, stderrBytes: 0 },
  };
  for (const [numberText, expected] of [
    ["1", false],
    ["3", false],
    ["100", false],
    ["1.5", true],
    ["0", true],
    ["-1", true],
    ["9007199254740992", true],
    ["01", false],
    ["1.0", false],
    ["NaN", false],
    ["Infinity", false],
  ] as const)
    assert.equal(
      isPrimaryFailureDiagnostic({
        ...diagnostic,
        turnCountDiagnostic: { valueType: "number", numberText },
      }),
      expected,
      numberText,
    );
});
/**
 * 技術理由の一意性・用途対応・未知拒否を純粋値で確認する。
 * @responsibility 発行元の値規則だけを確認し、EMとの対応は上位へ分離する。
 * @trace ERB-UT-023
 * @precondition 固定の発行理由と用途Mapを取得する。
 * @stimulus 全要素と未知・欠測・余剰の診断を照合する。
 * @observation 集合の一致と理由検査の受理結果。
 * @oracle 片側だけの理由や未知値を黙って受理しない。
 * @cleanup N/A: 保存処理・回復処置を呼ばない。
 * @boundary ERB-UT-023=N/A: 型・合成値・有限依存の検査。実AI・Docker・保存なし。
 */
test("技術理由は一意な用途Mapに対応し未知・欠測・余剰を拒否する", () => {
  for (const value of [
    ATTEMPT_COMPLETION_REASONS,
    PURPOSES,
    SETUP_COMMAND_FAILURE_REASONS,
  ])
    assert.equal(Object.isFrozen(value), true);
  assert.deepEqual(
    Object.keys(SETUP_COMMAND_FAILURE_REASONS),
    PURPOSES.filter((purpose) => purpose !== "start_provider_attached"),
  );
  for (const reason of Object.values(SETUP_COMMAND_FAILURE_REASONS))
    assert.equal(isAttemptFailureReason(reason), true);
  assert.equal(
    new Set(ATTEMPT_COMPLETION_REASONS).size,
    ATTEMPT_COMPLETION_REASONS.length,
  );
  for (const reason of ATTEMPT_COMPLETION_REASONS)
    assert.equal(isAttemptFailureReason(reason), true);
  for (const reason of [
    null,
    undefined,
    "",
    "unknown",
    ...ATTEMPT_COMPLETION_REASONS.map((r) => r.toUpperCase()),
  ])
    assert.equal(isAttemptFailureReason(reason), false);
});

/**
 * Setup失敗Mapの未知用途と継承Propertyを固定の一般理由へ閉じる。
 * @responsibility 関数のinline化で用途判定を部分一致やprototype参照へ変えない。
 * @trace ERB-UT-023
 * @precondition 合成の非0終了観測のみ。
 * @stimulus 全Setup用途と未知値・prototype名を渡す。
 * @observation 元の固定理由とfallback。
 * @oracle 所有keyだけを採用し、継承値を理由へ昇格しない。
 * @cleanup N/A: 外部資源なし。
 * @boundary ERB-UT-023=N/A: 型・合成値・有限依存の検査。実AI・Docker・保存なし。

 */
test("Setup失敗の変換はMap自身の用途だけを扱い未知・継承名を拒否する", () => {
  const observation = {
    status: 1,
    signal: null,
    stdout: "",
    stderr: "",
    outputExceeded: false,
  };
  const classification = nonzeroExitClassification(observation);
  for (const [purpose, reason] of Object.entries(SETUP_COMMAND_FAILURE_REASONS))
    assert.equal(
      convertCommandResult(observation, purpose, "claude", classification)
        .reason,
      reason,
    );
  for (const purpose of [
    "unknown",
    "__proto__",
    "constructor",
    "toString",
    "create_proxy_extra",
  ])
    assert.equal(
      convertCommandResult(observation, purpose, "claude", classification)
        .reason,
      "docker_setup_command_failed",
    );
});

/**
 * 用途限定の選定値の捕捉を動的値から分離し技術五項目だけを固定する。
 * @responsibility Domain非依存化で選定値の拒否条件を欠落させない。Coordinatorの準備入力捕捉は同名のCo試験が所有する。
 * @trace ERB-UT-023
 * @precondition 合成値のみ。
 * @stimulus 各field欠測・余剰・prototype・getter・Proxy・不正値・完全選定の識別値・alias／max不許可の組合せを渡す。
 * @observation null又は独立した凍結値、getter／trap零。
 * @oracle 保存元情報を受けず、実行Propertyを評価しない。
 * @cleanup N/A: 外部資源なし。
 * @boundary ERB-UT-023=N/A: 合成値の検査。実AI・Docker・保存なし。
 */
test("用途限定入力は動的値・完全選定・欠測を拒否し技術五項目だけを固定する", () => {
  let calls = 0;
  const selection = {
    provider: "codex",
    modelIdentifier: "gpt-6.1-sol",
    identifierKind: "exact",
    reasoningEffort: "medium",
    purpose: "task",
  };
  assert.ok(parseModelSelection(selection));
  for (const key of Object.keys(selection)) {
    const missing: Record<string, unknown> = { ...selection };
    delete missing[key];
    assert.equal(parseModelSelection(missing), null);
    const dynamic = Object.defineProperty({ ...selection }, key, {
      get() {
        calls++;
        return "injected";
      },
      enumerable: true,
    });
    assert.equal(parseModelSelection(dynamic), null);
    const hidden = Object.defineProperty({ ...selection }, key, {
      value: "injected",
      enumerable: false,
    });
    assert.equal(parseModelSelection(hidden), null);
  }
  for (const bad of [
    { ...selection, extra: true },
    { ...selection, [Symbol("x")]: true },
    Object.assign(Object.create({ inherited: true }), selection),
    new Proxy(selection, {
      ownKeys() {
        calls++;
        throw Error("must_not_read");
      },
    }),
  ])
    assert.equal(parseModelSelection(bad), null);
  for (const key of Object.keys(selection))
    for (const bad of [null, "", {}, [], true])
      assert.equal(parseModelSelection({ ...selection, [key]: bad }), null);
  assert.equal(parseModelSelection({ ...selection, role: "executor" }), null);
  assert.equal(
    parseModelSelection({ ...selection, catalogIdentity: "a".repeat(64) }),
    null,
  );
  assert.equal(
    parseModelSelection({ ...selection, configIdentity: "b".repeat(64) }),
    null,
  );
  const captured = parseModelSelection(selection);
  assert.ok(captured && Object.isFrozen(captured));
  assert.notEqual(captured, selection);
  assert.deepEqual(
    Reflect.ownKeys(captured).sort(),
    Reflect.ownKeys(selection).sort(),
  );
  assert.equal(
    parseModelSelection({ ...selection, identifierKind: "alias" }),
    null,
  );
  assert.equal(
    parseModelSelection({
      ...selection,
      provider: "claude",
      modelIdentifier: "opus",
      identifierKind: "alias",
      reasoningEffort: "max",
    }),
    null,
  );
  assert.equal(calls, 0);
});
