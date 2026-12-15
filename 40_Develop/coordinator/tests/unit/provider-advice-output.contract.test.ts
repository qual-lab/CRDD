/**
 * 読取り専用のAI実行結果を取り出す契約を確認する。
 *
 * @packageDocumentation
 * @responsibility Provider出力抽出と、発行する理由集合をEM保存語彙へ結合し、未知通知・失敗・曖昧出力を拒否する。
 * @trace ERB-UT-023
 * @level UT
 * @scope coordinator、contract、node_process
 * @boundary Provider固有Transportと共通助言Normalizerの局所境界。
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  type ExecutionPlan,
  type ExecutionRequest,
  parseProviderResult,
  planExecution,
} from "@qual-lab/crdd-ai-adapter";
import { workAttemptExecutionFailureReasons } from "@qual-lab/crdd-execution-model";
import type { AttemptFailureReason } from "@qual-lab/crdd-executor";
import { coordinatorTaskPublicReasons } from "../../src/lifecycle/validation.ts";

/** 二つの型が双方向に厳密一致する場合だけtrueになる型。 */
type ExactlyEqual<Left, Right> =
  (<Probe>() => Probe extends Left ? 1 : 2) extends <
    Probe,
  >() => Probe extends Right ? 1 : 2
    ? true
    : false;

/** EMの公開保存語彙の要素型。 */
type PublicCompletionReason =
  (typeof workAttemptExecutionFailureReasons)[number];

/** 保存が引き続き読むが、現行Executorは発行しない理由。 */
type StoredOnlyCompletionReason =
  | "provider_task_result_turn_limit_mismatch"
  | "repository_revision_changed";

/** 保存専用と明示した値以外の追加・欠落で型検査が失敗する。 */
const executorReasonsMatchPublicReasons: ExactlyEqual<
  AttemptFailureReason | StoredOnlyCompletionReason,
  PublicCompletionReason
> = true;
/** 一方が汎用stringへ広がって一致を空にしていないことの型検査。 */
const executorReasonsAreLiteral: ExactlyEqual<AttemptFailureReason, string> =
  false;
const publicReasonsAreLiteral: ExactlyEqual<PublicCompletionReason, string> =
  false;

/**
 * 発行する技術理由と保存受理する理由の集合をexact照合する。
 * @responsibility Executorが発行する理由に保存専用の2件を加えた集合がEMの保存語彙に一致することを確認する。
 * @trace ERB-UT-023
 * @precondition Executor公開型AttemptFailureReasonとEMの公開保存語彙。
 * @stimulus 両者の要素型を型検査で双方向比較し、EM列を実行時に検査する。
 * @observation 型の厳密一致、literal型であること、EM列の重複なし・空文字なし。
 * @oracle 発行元・保存先の語彙差の追加は型検査で、重複・空要素は実行時に拒否する。順序は比較しない。
 * @cleanup 局所値のみ。保存・実行・回復処置なし。
 * @boundary Executor発行語彙とEM保存受理語彙の接続。
 */
test("Executor技術理由は既知の保存専用語彙を除いてEM保存受理集合と一致する", () => {
  assert.equal(executorReasonsMatchPublicReasons, true);
  assert.equal(executorReasonsAreLiteral, false);
  assert.equal(publicReasonsAreLiteral, false);
  assert.equal(
    new Set(workAttemptExecutionFailureReasons).size,
    workAttemptExecutionFailureReasons.length,
  );
  for (const reason of workAttemptExecutionFailureReasons)
    assert.match(reason, /^[a-z][a-z0-9_]*$/u);
});

/**
 * 助言抽出の全拒否理由を閉じた公開語彙へ接続する。
 *
 * @responsibility 各独立した拒否入力から実際の理由集合を取得し、宣言集合と公開集合の欠落を検出する。
 * @trace ERB-UT-023
 * @precondition 不正入力、JSONL、Tool EventおよびClaude Envelopeの固定反例を用意する。
 * @stimulus 各反例を実抽出器へ渡して拒否理由を取得する。
 * @observation 状態、理由、結果本文の不存在と公開Registryのexact inclusionを観測する。
 * @oracle 観測した全理由が宣言集合と一致し、全件が公開可能で、同prefix自由文は含まれない。
 * @cleanup N/A: 文字列と不変Registryだけを扱い外部資源を作らない。
 * @boundary ERB-UT-023=Direct Boundary: Provider出力抽出→固定診断語彙
 */
test("助言抽出の全拒否理由を閉じた公開語彙へ接続する", () => {
  const cases = [
    ["codex", ""],
    ["codex", "not-json"],
    ["codex", JSON.stringify({ type: "turn.failed" })],
    [
      "codex",
      [
        { type: "item.completed", item: { type: "unknown_item" } },
        { type: "turn.completed" },
      ]
        .map((event) => JSON.stringify(event))
        .join("\n"),
    ],
    ["codex", JSON.stringify({ type: "turn.completed" })],
    ["claude", "null"],
    ["claude", "{}"],
    ["claude", '{"type":"result","subtype":"success","is_error":false}'],
    [
      "claude",
      '{"type":"result","subtype":"success","is_error":false,"num_turns":1}',
    ],
    [
      "claude",
      '{"type":"result","subtype":"success","is_error":false,"num_turns":1,"total_cost_usd":0}',
    ],
  ] as const;
  const observed = new Set<string>();
  for (const [provider, raw] of cases) {
    const plan = planExecution({
      provider,
      purpose: "advice",
      modelSelection: {
        provider,
        modelIdentifier: provider === "claude" ? "opus" : "gpt-5.6-sol",
        identifierKind: provider === "claude" ? "alias" : "exact",
        reasoningEffort: "medium",
      },
      allowedReferences: ["PROJECT_CONTEXT.md"],
    } as ExecutionRequest);
    assert.equal(plan.status, "ready");
    const result = parseProviderResult(plan as ExecutionPlan, {
      stdout: raw,
      stderr: "",
      exitCode: 0,
    });
    assert.equal(result.status, "blocked");
    assert.equal(result.normalizedResult, null);
    assert.ok(typeof result.reason === "string");
    observed.add(result.reason);
  }
  // 抽出器が返す理由集合と宣言集合のexact一致、本文・生出力の非公開は
  // ai-adapter/tests/unit/provider/advice-result.contract.test.ts「助言抽出の拒否理由は宣言集合と一致し本文を返さない」で検証する。
  assert.equal(observed.size, 10);
  const publicReasons = new Set<string>(workAttemptExecutionFailureReasons);
  for (const reason of observed)
    assert.equal(publicReasons.has(reason), true, reason);
  for (const reason of observed)
    assert.equal(
      new Set<string>(coordinatorTaskPublicReasons).has(reason),
      true,
      reason,
    );
  assert.equal(
    publicReasons.has("ai_adapter_advice_caller_controlled_secret"),
    false,
  );
});
