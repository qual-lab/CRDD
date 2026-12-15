/**
 * Codex実行計画の契約・診断投影・結果Schema資産を検証する。
 * @packageDocumentation
 * @responsibility Codex計画契約、引数診断と、Imageへ収録する結果Schemaの内容・期待Hashを所有側で確認する。
 * @trace ERB-UT-042
 * @level UT
 * @scope 計画契約の値と同Packageの資産bytesのみ。Process・Docker・通信なし。
 * @boundary 結果Schemaの構文・期待Hashは本試験で確認し、ビルド入力との照合はイメージの準備手順で行う。
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import test from "node:test";
import { projectCodexExecutionBoundary } from "../../../src/codex/plan.ts";
import { getModelCatalog } from "../../../src/catalog/resolve.ts";
import { planExecution } from "../../../src/provider/plan.ts";

/**
 * Image収録の期待Hash。実際のビルド入力はDocker Isolationの準備手順で照合する。
 * Schemaを変更した場合は、Image準備手順に従って同JSONと本試験の期待値を同時に更新する。
 */
const CODEX_SCHEMA_SHA256: Readonly<Record<string, string>> = Object.freeze({
  "codex-executor-result.json":
    "1dc5da72ab7eedae6ef54a3e853082ca1ecd42ccee9e4b13f72cd3a6cc236627",
  "codex-reviewer-result.json":
    "673413342fcc405ed2db11553b28d97c659358717c6e8fbd16ab1cece09c1abd",
});

/**
 * Codex固有の診断分類と不正入力拒否を確認する。
 * @responsibility 承認優先順と最初のsandbox値を固定する。
 * @trace ERB-UT-042
 * @precondition Docker包装を含まない非秘密の引数を使う。
 * @stimulus 固定組合せと不正配列をAI Adapter公開入口へ渡す。
 * @observation 非秘密の二分類とgetter呼出数。
 * @oracle 承認優先順・欠測分類を維持し、不正値は空配列相当に閉じる。
 * @cleanup N/A: 外部Effectなし。
 * @boundary ERB-UT-042=N/A: 外部実行境界なし。AI Adapter Test Source→Codex計画の診断投影。
 */
test("Codex境界診断はpayloadの承認優先順と最初のsandbox値を保持する", () => {
  for (const [argv, approvalModeConfigured, sandboxModeConfigured] of [
    [[], "other", "implicit"],
    [
      ["--approve-for-me", 'approval_policy="never"', "--sandbox", "read-only"],
      "approve_for_me",
      "read_only",
    ],
    [['approval_policy="never"'], "never", "implicit"],
    [["--sandbox"], "other", "implicit"],
    [["--sandbox", "other", "--sandbox", "read-only"], "other", "other"],
    [["--sandbox=read-only"], "other", "implicit"],
  ] as const)
    assert.deepEqual(projectCodexExecutionBoundary(argv), {
      approvalModeConfigured,
      sandboxModeConfigured,
    });
  let reads = 0;
  const accessor = Object.defineProperty([], "0", {
    enumerable: true,
    get() {
      reads += 1;
      return "--approve-for-me";
    },
  });
  for (const input of [null, [12], new Proxy([], {}), accessor])
    assert.deepEqual(projectCodexExecutionBoundary(input), {
      approvalModeConfigured: "other",
      sandboxModeConfigured: "implicit",
    });
  assert.equal(reads, 0);
  const maximum = ["--approve-for-me", ...Array(255).fill("value")];
  assert.deepEqual(projectCodexExecutionBoundary(maximum), {
    approvalModeConfigured: "approve_for_me",
    sandboxModeConfigured: "implicit",
  });
  assert.deepEqual(projectCodexExecutionBoundary([...maximum, "extra"]), {
    approvalModeConfigured: "other",
    sandboxModeConfigured: "implicit",
  });
});

/**
 * 結果SchemaをImage収録の期待Hashへ結合する。
 * @responsibility 編集役とレビュー役の結果Schemaの期待Hashと構文を所有側で確認する。
 * @trace ERB-UT-042
 * @precondition 同Packageの固定資産だけを読む。
 * @stimulus 各SchemaをLFへ正規化してHashし、JSONとして解析する。
 * @observation 各Hashと解析可否。
 * @oracle Image収録の期待Hashと一致し、JSONとして解析できる。
 * @cleanup N/A: 読取りだけ。
 * @boundary ERB-UT-042=N/A: 外部実行境界なし。AI Adapter資産とImage収録の期待Hashを照合する。
 */
test("Codex結果SchemaはImage収録の期待Hashへ結合する", () => {
  for (const [name, expected] of Object.entries(CODEX_SCHEMA_SHA256)) {
    const text = fs
      .readFileSync(
        new URL(`../../../src/codex/${name}`, import.meta.url),
        "utf8",
      )
      .replace(/\r\n/gu, "\n");
    assert.equal(
      createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex"),
      expected,
      name,
    );
    assert.doesNotThrow(() => JSON.parse(text), name);
  }
});

/**
 * 一般Task SchemaはExecutorとReviewerのexact出力を分離するを検証する。
 *
 * @responsibility 一般Task SchemaはExecutorとReviewerのexact出力を分離するの合否判定を所有する。
 * @trace ERB-UT-042
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 一般Task SchemaはExecutorとReviewerのexact出力を分離するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-UT-042=N/A: 外部実行境界なし。AI Adapter Test Source→Codex計画契約
 */
test("一般Task SchemaはExecutorとReviewerのexact出力を分離する", () => {
  const executor = JSON.parse(
    fs.readFileSync(
      new URL("../../../src/codex/codex-executor-result.json", import.meta.url),
      "utf8",
    ),
  );
  const reviewer = JSON.parse(
    fs.readFileSync(
      new URL("../../../src/codex/codex-reviewer-result.json", import.meta.url),
      "utf8",
    ),
  );
  assert.deepEqual(executor.required, [
    "status",
    "summary",
    "changedPaths",
    "verification",
  ]);
  assert.deepEqual(reviewer.required, ["decision", "summary", "findings"]);
  assert.deepEqual(reviewer.properties.findings.items.required, [
    "severity",
    "path",
    "category",
    "criterionNumber",
    "message",
  ]);
  assert.equal(executor.additionalProperties, false);
  assert.equal(reviewer.additionalProperties, false);
  assert.equal("uniqueItems" in executor.properties.changedPaths, false);
  assert.deepEqual(executor.properties.status.enum, ["completed", "failed"]);
  assert.equal("const" in executor.properties.status, false);
});

/**
 * Codex Structured Output Schemaは公式対応部分集合だけを搬送するを検証する。
 *
 * @responsibility Codex Structured Output Schemaは公式対応部分集合だけを搬送するの合否判定を所有する。
 * @trace ERB-UT-042
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Codex Structured Output Schemaは公式対応部分集合だけを搬送するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-UT-042=N/A: 外部実行境界なし。AI Adapter Test Source→Codex計画契約
 */
test("Codex Structured Output Schemaは公式対応部分集合だけを搬送する", () => {
  const schemaPaths = [
    "../../../src/codex/codex-executor-result.json",
    "../../../src/codex/codex-reviewer-result.json",
  ];
  const unsupportedKeywords = new Set([
    "allOf",
    "dependentRequired",
    "dependentSchemas",
    "if",
    "then",
    "else",
    "not",
    "patternProperties",
    "uniqueItems",
  ]);
  /**
   * assertSupportedSubsetのTest準備責務を実行する。
   *
   * @responsibility assertSupportedSubsetがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
   * @trace ERB-UT-042
   * @precondition 呼出し元Test Caseが必要な入力を渡す。
   * @stimulus assertSupportedSubsetを呼び出す。
   * @observation 返却値、生成fixtureまたは観測値を取得する。
   * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
   * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
   * @boundary ERB-UT-042=N/A: 外部実行境界なし。AI Adapter Test Source→Codex計画契約
   */
  function assertSupportedSubset(value: unknown): void {
    if (Array.isArray(value)) {
      for (const item of value) assertSupportedSubset(item);
      return;
    }
    if (value === null || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      assert.equal(
        unsupportedKeywords.has(key),
        false,
        `Codex Structured Output Schema keyword is unsupported: ${key}`,
      );
      assertSupportedSubset(child);
    }
  }
  for (const schemaPath of schemaPaths) {
    assertSupportedSubset(
      JSON.parse(fs.readFileSync(new URL(schemaPath, import.meta.url), "utf8")),
    );
  }
});

/**
 * Codex TaskのModel対応とcode modeをCatalogのModel定義へ結合する。
 * @responsibility Task対応Modelとcode modeの要否を計画側の固定値で二重定義しないことを確認する。
 * @trace ERB-UT-042
 * @precondition 同梱Catalogと公開計画入口だけを使う。
 * @stimulus Catalogの各Codex ModelでTask計画を作る。
 * @observation 計画の可否、argvのcode mode設定、課金条件。
 * @oracle Task対応ModelだけがreadyになりCatalogの`codex_code_mode`の有無とargvが一致する。API課金は禁止のまま。
 * @cleanup N/A: 値の生成だけ。
 * @boundary ERB-UT-042=N/A: 外部実行境界なし。AI Adapter Test Source→Codex計画
 */
test("Codex TaskのModel対応とcode modeはCatalogの定義に従う", () => {
  const codex = getModelCatalog().catalog.models.filter(
    (model) => model.provider === "codex",
  );
  assert.ok(codex.some((model) => model.executionFeatures.length > 0));
  for (const model of codex) {
    const planned = planExecution({
      provider: "codex",
      purpose: "task",
      input: {
        provider: "codex",
        mode: "isolated_task",
        effort: "medium",
        taskRole: "executor",
      },
      modelSelection: {
        provider: "codex",
        modelIdentifier: model.modelIdentifier,
        identifierKind: model.identifierKind,
        reasoningEffort: "medium",
      },
    });
    if (!model.supportedPurposes.includes("task")) {
      assert.equal(planned.status, "blocked", model.modelIdentifier);
      continue;
    }
    assert.equal(planned.status, "ready", model.modelIdentifier);
    const codeMode = model.executionFeatures.includes("codex_code_mode");
    assert.ok(
      planned.plan?.argv.includes(`features.code_mode=${codeMode}`),
      model.modelIdentifier,
    );
    assert.equal(planned.plan?.apiKeyAllowed, false);
    assert.equal(planned.plan?.paidApiFallbackAllowed, false);
  }
});
