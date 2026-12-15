/**
 * 選定値の純粋検査と内容Hashの共有Ownerを検証する。
 * @packageDocumentation
 * @responsibility Coordinator非読込、閉形式拒否、入力独立性と既存Hash byteを反証する。
 * @trace RCM-UT-002
 * @level UT
 * @scope ai-selection/validationの明示選択と保存値Identity。
 * @boundary Domain Rootと同期値検査。外部AI・Docker・保存I/Oは使わない。
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import {
  type AiSelectionCatalog,
  validateAiSelectionConfig,
} from "../../../src/index.ts";

const catalog = {
  models: [
    {
      provider: "codex",
      modelIdentifier: "gpt-5.6-sol",
      supportedEfforts: ["medium"],
      supportedPurposes: ["advice"],
    },
    {
      provider: "codex",
      modelIdentifier: "gpt-5.5",
      supportedEfforts: ["medium", "high", "xhigh"],
      supportedPurposes: ["task"],
    },
    {
      provider: "claude",
      modelIdentifier: "opus",
      supportedEfforts: ["high"],
      supportedPurposes: ["task"],
    },
  ],
} as const satisfies AiSelectionCatalog;

/**
 * 実行機構なしで明示選択を検査できることを確認する。
 * @responsibility Coordinatorへの推移的な読込を子Processで拒否する。
 * @trace RCM-UT-002
 * @precondition Node標準のModule hookが利用可能。
 * @stimulus Coordinator importを拒否してDomain Rootから検査する。
 * @observation 子Process終了値と検査結果。
 * @oracle Coordinatorなしで同じ選択値を返す。
 * @cleanup 子Processは同期joinされ、試験Fileは作らない。
 * @boundary 子ProcessとDomain Root。
 */
test("Host Process: 選択値の検査はCoordinatorを読込み不能にしても成立する", () => {
  const root = new URL("../../../src/index.ts", import.meta.url).href;
  execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      `import { registerHooks } from "node:module";
     import assert from "node:assert/strict";
     registerHooks({ resolve(specifier, context, next) {
       if (specifier.includes("coordinator/")) throw new Error("coordinator_unavailable");
       return next(specifier, context);
     }});
     const domain = await import(${JSON.stringify(root)});
     assert.deepEqual(domain.validateAiSelectionConfig(null, { models: [] }),
       {status:"blocked",value:null,reason:"ai_selection_config_invalid"});`,
    ],
    { stdio: "pipe", timeout: 30_000 },
  );
});

/**
 * 未信頼の選択値を実行せず閉じた選択値へ固定する。
 * @responsibility 設定内の選択値について、Getter・Proxy・過剰field拒否と入力独立性を検証する。
 * @trace RCM-UT-002
 * @precondition 合成の選択値だけを使用。
 * @stimulus 元値変更、不正field、Getter、Proxyを設定の役割既定値へ渡す。
 * @observation 独立Snapshot、拒否とhook呼出し数。
 * @oracle 正常値以外はblockedでhook呼出し零。
 * @cleanup N/A: 同期値だけ。
 * @boundary 未信頼ObjectとDomain検査。
 */
test("明示選択は閉形式と不変Snapshotを維持する", () => {
  const source = config();
  const result = validateAiSelectionConfig(source, catalog);
  assert.equal(result.status, "valid");
  const saved = result.value?.config.roleDefaults.executor;
  assert.ok(saved && Object.isFrozen(saved));
  source.roleDefaults.executor.model = "changed";
  assert.equal(saved.model, "gpt-5.5");
  const choice = { provider: "codex", model: "gpt-5.5", effort: "medium" };
  let effects = 0;
  const getter = { ...choice };
  Object.defineProperty(getter, "model", {
    enumerable: true,
    get() {
      effects++;
      return "gpt-5.5";
    },
  });
  const proxy = new Proxy(choice, {
    ownKeys() {
      effects++;
      return [];
    },
  });
  for (const value of [
    getter,
    proxy,
    { ...choice, authority: true },
    { ...choice, effort: "invalid" },
    { ...choice, provider: "other" },
    null,
  ]) {
    const candidate = config();
    Object.assign(candidate.roleDefaults, { executor: value });
    assert.equal(
      validateAiSelectionConfig(candidate, catalog).status,
      "blocked",
    );
  }
  assert.equal(effects, 0);
});

/**
 * 合成Catalog内の組だけで、二役割と分類・上書きを持つ設定を作る。
 * @trace RCM-UT-001
 * @cleanup N/A: 局所値のみ。
 */
function config() {
  const task = { provider: "codex", model: "gpt-5.5", effort: "medium" };
  return {
    roleDefaults: {
      executor: { ...task },
      independent_reviewer: { ...task },
    },
    workTypes: {
      coding: { label: "コード" },
      "3d_modeling": { label: "3Dモデル" },
      constructor: { label: "任意の分類" },
    },
    overrides: {
      executor: {
        coding: { provider: "claude", model: "opus", effort: "high" },
      },
    },
  };
}

/**
 * 未知・欠落・役割と用途の不一致・技術不対応を補完せず拒否する。
 * @responsibility 設定全体、役割、分類参照、技術用途の検査を確認する。
 * @trace RCM-UT-001
 * @stimulus 欠落、旧Profile、未知field・役割・分類参照、用途違い、Catalog外Modelを渡す。
 * @oracle すべてblocked。
 * @cleanup N/A: 外部資源なし。
 * @boundary 設定の値検査。
 */
test("未知・欠落・技術不対応と分類参照欠落の設定を拒否する", () => {
  const source = config();
  assert.equal(validateAiSelectionConfig(source, catalog).status, "valid");
  const changed = config();
  changed.roleDefaults.independent_reviewer.model = "changed";
  // task用途を持たないModelは、どの役割にも設定できない。
  const advice = { provider: "codex", model: "gpt-5.6-sol", effort: "medium" };
  for (const candidate of [
    null,
    { contract: "crdd/ai-profile-catalog" },
    // 版の欄を含む旧形式は未知fieldとして拒否し、自動変換しない。
    { contract: "crdd/ai-selection", revision: 1, ...source },
    { ...source, extra: true },
    {
      ...source,
      roleDefaults: {
        ...source.roleDefaults,
        developer: advice,
      },
    },
    { ...source, overrides: { unknown: {} } },
    // 撤去した調停・結果統合の役割は、既定値・上書きとも未知の役割として拒否する。
    {
      ...source,
      roleDefaults: { ...source.roleDefaults, coordinator: advice },
    },
    {
      ...source,
      roleDefaults: { ...source.roleDefaults, result_integration: advice },
    },
    { ...source, overrides: { result_integration: {} } },
    { ...source, workTypes: {} },
    {
      ...source,
      roleDefaults: {
        ...source.roleDefaults,
        executor: advice,
      },
    },
    changed,
  ])
    assert.equal(
      validateAiSelectionConfig(candidate, catalog).status,
      "blocked",
    );
});

/**
 * 入力の実行可能Propertyと元入力変更を設定へ持ち込まない。
 * @responsibility 深い不変化、キー順正規化、任意分類を検証する。
 * @trace RCM-UT-001
 * @stimulus キー順・元入力・Getter・Proxyと多数・長い分類を与える。
 * @observation Identity、返却Snapshot、hook回数。
 * @oracle キー順だけでIdentityは変わらずhook0、独自件数・表示名長制限なし。
 * @cleanup N/A: 外部資源なし。
 * @boundary 未信頼Objectと不変設定。
 */
test("設定はキー順を正規化し入力から独立して固定する", () => {
  const source = config();
  const first = validateAiSelectionConfig(source, catalog);
  const reordered = {
    ...source,
    workTypes: Object.fromEntries(Object.entries(source.workTypes).reverse()),
  };
  assert.equal(
    validateAiSelectionConfig(reordered, catalog).value?.identity,
    first.value?.identity,
  );
  source.workTypes.coding.label = "変更";
  assert.equal(first.value?.config.workTypes.coding?.label, "コード");
  const many = {
    ...config(),
    workTypes: {
      ...config().workTypes,
      ...Object.fromEntries(
        Array.from({ length: 1001 }, (_, i) => [
          `custom_${i}`,
          { label: "日".repeat(1001) },
        ]),
      ),
    },
  };
  assert.equal(validateAiSelectionConfig(many, catalog).status, "valid");
  let hooks = 0;
  const getter = config();
  Object.defineProperty(getter.workTypes, "coding", {
    enumerable: true,
    get() {
      hooks++;
      return { label: "不正" };
    },
  });
  const proxy = new Proxy(config().workTypes, {
    ownKeys() {
      hooks++;
      return ["coding"];
    },
  });
  assert.equal(validateAiSelectionConfig(getter, catalog).status, "blocked");
  assert.equal(
    validateAiSelectionConfig({ ...config(), workTypes: proxy }, catalog)
      .status,
    "blocked",
  );
  assert.equal(hooks, 0);
});
