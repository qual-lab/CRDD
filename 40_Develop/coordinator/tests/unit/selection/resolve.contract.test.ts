/**
 * Repository別AI選択の閉形式と優先順位を検証する。
 * @packageDocumentation
 * @responsibility 四役割・分類・技術対応と、保存選定の閉形式・現在Catalog非依存復元を反証する。
 * @trace RCM-UT-001
 * @trace ERB-UT-023
 * @level UT
 * @scope Coordinatorの新規選定と実行前照合、実行モデルの保存値検査、AI Adapterの技術選定。
 * @boundary 同一Process内。保存・認証・外部AI・Dockerを使用しない。
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  availableAiSelection,
  resolveFixtureExecutionSelection,
  resolveFixtureTaskSelections,
} from "../../fixtures/ai-selection.ts";
import { checkTestAiSelectionConfig } from "../../support/ai-selection-config.ts";

/** 試行の受付と同じ入口で、検査済みの設定断面から二役を選定する。 */
function resolvePair(
  checked: ReturnType<typeof snapshot>,
  request: Readonly<{ workType?: string; choice?: unknown }>,
) {
  return resolveFixtureTaskSelections(availableAiSelection(checked), request);
}

/**
 * 二役選定は受付時に捕捉した設定断面を使い、役割別の技術照合を省略しない。
 * @responsibility 設定の捕捉後の変更が選定へ波及せず、非対応の明示指定を補完しないことを確認する。
 * @trace RCM-UT-001
 * @precondition 利用側と同じ設定検査を一回だけ通した断面と、実際のAD検査を使う。
 * @stimulus 二役要求、非対応の明示指定と元設定の途中変更を与える。
 * @observation 選定結果と拒否理由。
 * @oracle 元値変更の影響がなく、非対応の明示指定は固定理由で拒否する。
 * @cleanup メモリ内だけ。外部実行・保存なし。
 * @boundary 公開の環境組立て→試行の二役選定。
 */
test("二役選定は捕捉した設定断面を使い役割別の技術照合を維持する", () => {
  const original = config();
  const checked = snapshot(original);
  original.roleDefaults.independent_reviewer.model = "mutated-after-capture";
  const expected = resolvePair(snapshot(config()), { workType: "coding" });
  assert.equal(expected.status, "resolved");
  assert.deepEqual(resolvePair(checked, { workType: "coding" }), expected);
  assert.deepEqual(
    resolvePair(checked, {
      choice: { provider: "codex", model: "not-in-catalog", effort: "medium" },
    }),
    {
      status: "blocked",
      value: null,
      reason: "ai_selection_choice_unsupported",
    },
  );
});

/**
 * 編集と独立レビューを同じ受付時設定へ固定する。
 * @responsibility 後の設定編集・再選定が返却済みの組へ波及しないことを反証する。
 * @trace RCM-UT-001
 * @precondition 技術対応済みの合成設定を利用側と同じ検査へ通して利用する。
 * @stimulus 分類・明示choiceと、返却後の設定変更を与える。
 * @observation 役割、選定元、内容Identityと旧値の独立性。
 * @oracle 明示choiceは編集担当だけ、レビューは同じ設定から導き、未知分類でfallbackしない。
 * @cleanup N/A: 値だけを生成する。
 * @boundary Task受付の同期選定。
 */
test("Task選定組は同じ設定から二役割を固定し明示指定を編集担当だけへ適用する", () => {
  const source = config();
  const result = resolvePair(snapshot(source), {
    workType: "coding",
    choice: { provider: "codex", model: "gpt-5.5", effort: "high" },
  });
  assert.equal(result.status, "resolved");
  assert.ok(result.value);
  const { executor, reviewer } = result.value;
  assert.equal(Object.isFrozen(result.value), true);
  assert.equal(Object.isFrozen(executor), true);
  assert.equal(Object.isFrozen(reviewer), true);
  assert.equal(executor.role, "executor");
  assert.equal(executor.source, "explicit");
  assert.equal(executor.reasoningEffort, "high");
  assert.equal(reviewer.role, "independent_reviewer");
  assert.equal(reviewer.source, "role_default");
  assert.equal(reviewer.reasoningEffort, "medium");
  assert.equal(executor.configIdentity, reviewer.configIdentity);
  assert.equal(executor.catalogIdentity, reviewer.catalogIdentity);
  source.roleDefaults.independent_reviewer.model = "changed";
  assert.equal(reviewer.modelIdentifier, "gpt-5.5");
  assert.equal(
    resolvePair(snapshot(config()), { workType: "unknown" }).status,
    "blocked",
  );
});

/** @trace RCM-UT-001 保存できる過去モデルでも、現在の新規選定に補完しない。 */
test("現在の選定は廃止済みモデルを別モデルへ補完しない", () => {
  const fresh = resolveFixtureExecutionSelection(config(), {
    role: "executor",
    workType: "coding",
    choice: { provider: "claude", model: "retired-model", effort: "max" },
  });
  assert.equal(fresh.status, "blocked");
});

/** 試験用の設定検査を通した断面を作る。設定規則そのものは設定モデルの試験が所有する。 @trace RCM-UT-001 */
function snapshot(value: unknown) {
  const checked = checkTestAiSelectionConfig(value);
  if (checked.status !== "valid") throw Error("fixture_ai_selection_invalid");
  return checked.value;
}

/**
 * 実Model採用を行わず、現在技術カタログ内の組で合成設定を作る。
 * @responsibility 二役割の選択値と分類を独立生成する。
 * @trace RCM-UT-001
 * @precondition 試験専用の値であり本体設定へ保存しない。
 * @stimulus 各Caseが必要な変更を加える。
 * @observation 検証・解決の値結果。
 * @oracle 既定値は検証済み技術用途と一致する。
 * @cleanup N/A: 局所値のみ。
 * @boundary 合成設定と選択処理。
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
 * 選定優先順位と二役割の用途を固定する。
 * @responsibility 明示指定、分類上書き、役割既定値が混在しないことを検証する。
 * @trace RCM-UT-001
 * @precondition 有効な合成設定。
 * @stimulus 二役割と上書き・明示選択を渡す。
 * @observation Model、Effort、用途、alias、選定元、内容Identity。
 * @oracle 指定順を保持しAuthorityを生成しない。
 * @cleanup N/A: 値処理のみ。
 * @boundary Coordinator方針と技術Catalog。
 */
test("二役割は明示指定・分類上書き・既定値の順で固定する", () => {
  const source = config();
  for (const role of Object.keys(source.roleDefaults)) {
    const result = resolveFixtureExecutionSelection(source, {
      role,
      workType: "3d_modeling",
    });
    assert.equal(result.status, "resolved");
    if (result.status !== "resolved") assert.fail("selection required");
    assert.equal(result.value.source, "role_default");
    assert.equal(result.value.purpose, "task");
    assert.equal(result.value.reasoningEffort, "medium");
    assert.match(result.value.configIdentity, /^[a-f0-9]{64}$/u);
    assert.match(result.value.catalogIdentity, /^[a-f0-9]{64}$/u);
    assert.ok(Object.isFrozen(result.value));
    assert.equal("authority" in result.value, false);
  }
  const override = resolveFixtureExecutionSelection(source, {
    role: "executor",
    workType: "coding",
  });
  assert.equal(override.value?.source, "work_type_override");
  assert.equal(override.value?.modelIdentifier, "opus");
  assert.equal(override.value?.identifierKind, "alias");
  const explicit = resolveFixtureExecutionSelection(source, {
    role: "executor",
    workType: "coding",
    choice: { provider: "codex", model: "gpt-5.5", effort: "low" },
  });
  assert.equal(explicit.value?.source, "explicit");
  assert.equal(explicit.value?.modelIdentifier, "gpt-5.5");
  assert.equal(explicit.value?.reasoningEffort, "low");
  assert.equal(
    resolveFixtureExecutionSelection(source, {
      role: "executor",
      workType: "constructor",
    }).value?.source,
    "role_default",
  );
  assert.equal(
    resolveFixtureExecutionSelection(source, {
      role: "independent_reviewer",
      workType: null,
    }).value?.workType,
    null,
  );
  source.roleDefaults.executor.model = "changed";
  assert.equal(explicit.value?.modelIdentifier, "gpt-5.5");
});

/**
 * 未知設定や不正な明示指定をfallbackせず拒否する。
 * @responsibility 選定要求の参照・役割・技術用途とEffortを検証する。設定全体の拒否規則は設定モデルの試験が所有する。
 * @trace RCM-UT-001
 * @precondition 合成設定と独立した負対照。
 * @stimulus 欠落、旧Profile、未知分類、非対応Model／Effort、明示undefinedを渡す。
 * @observation blockedと値なし。
 * @oracle 明示指定の不正を下位の既定値で隠さない。
 * @cleanup N/A: 外部資源なし。
 * @boundary 新設定と実行選定。
 */
test("未知・欠落・技術不対応と分類参照欠落を補完しない", () => {
  const source = config();
  for (const request of [
    { role: "unknown", workType: null },
    { role: "coordinator", workType: null },
    { role: "result_integration", workType: null },
    {
      role: "executor",
      workType: "unknown",
      choice: { provider: "codex", model: "gpt-5.5", effort: "medium" },
    },
    { role: "executor", workType: null, choice: undefined },
    {
      role: "executor",
      workType: null,
      choice: { provider: "codex", model: "gpt-5.6-sol", effort: "medium" },
    },
    {
      role: "executor",
      workType: null,
      choice: { provider: "codex", model: "gpt-5.5", effort: "xhigh" },
    },
    { role: "executor", workType: null, extra: true },
  ]) {
    const result = resolveFixtureExecutionSelection(source, request);
    assert.equal(result.status, "blocked");
    assert.equal(result.value, null);
  }
});
