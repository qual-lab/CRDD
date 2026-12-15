/**
 * 単発依頼の入力と現行試行の選定を検証する。
 * @packageDocumentation
 * @responsibility 単発依頼の入力境界と、同じ設定からの二役選定を確認する。
 * @trace PRL-UT-006
 * @level UT
 * @scope 値検査のみ。
 * @boundary Surface入力と単発Owner。
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  availableAiSelection,
  resolveFixtureTaskSelections,
  selectionConfig,
} from "../../fixtures/ai-selection.ts";
import { checkTestAiSelectionConfig } from "../../support/ai-selection-config.ts";

/**
 * 現行の試行が二役の選定に同じ設定を一度だけ読むことを確認する。
 * @responsibility 元のRepository・設定拒否と明示選択を補完せず搬送する。
 * @trace PRL-UT-006
 * @precondition 公開の環境組立てへ、Rootと設定読取りだけを持つ合成操作を渡す。
 * @stimulus Repository拒否、設定欠測、選定拒否とReader例外。
 * @observation Root・設定の参照、呼出し順と件数、選定結果。
 * @oracle Repository拒否は設定を読まず、正規入力は一度だけ読み、拒否理由を保持する。
 * @cleanup 局所値のみ。実保存・AI・Dockerなし。
 * @boundary 公開の環境組立て→試行の二役選定。
 */
test("試行の二役は同じリポジトリの設定から一度だけ解決する", () => {
  const checked = checkTestAiSelectionConfig(selectionConfig());
  assert.equal(checked.status, "valid");
  if (checked.status !== "valid") return;
  const snapshot = checked.value;
  const choice = Object.freeze({
    provider: "codex",
    model: "gpt-5.5",
    effort: "high",
  });
  let authorized = true;
  let available = true;
  let fail = false;
  const failure = Error("selection_reader_failure");
  const order: string[] = [];
  const run = (request: Readonly<{ workType?: string; choice?: unknown }>) =>
    resolveFixtureTaskSelections(
      (root) => {
        order.push("read");
        assert.equal(root, "fixture-repository");
        if (fail) throw failure;
        return available
          ? availableAiSelection(snapshot)
          : Object.freeze({
              status: "blocked",
              snapshot: null,
              reason: "ai_selection_config_invalid",
            });
      },
      request,
      () => {
        order.push("observe");
        return authorized ? "fixture-repository" : null;
      },
    );
  const request = { workType: "coding", choice };
  authorized = false;
  assert.deepEqual(run(request), {
    status: "blocked",
    value: null,
    reason: "repository_root_invalid",
  });
  assert.deepEqual(order, ["observe"]);
  authorized = true;
  order.length = 0;
  const resolved = run(request);
  assert.equal(resolved.status, "resolved");
  assert.ok(resolved.value);
  assert.equal(resolved.value.executor.source, "explicit");
  assert.equal(resolved.value.executor.reasoningEffort, "high");
  assert.equal(resolved.value.reviewer.source, "role_default");
  assert.equal(
    resolved.value.executor.configIdentity,
    resolved.value.reviewer.configIdentity,
  );
  assert.deepEqual(order, ["observe", "read"]);
  assert.deepEqual(
    run({
      workType: "coding",
      choice: { provider: "codex", model: "not-in-catalog", effort: "medium" },
    }),
    {
      status: "blocked",
      value: null,
      reason: "ai_selection_choice_unsupported",
    },
  );
  available = false;
  order.length = 0;
  assert.deepEqual(run(request), {
    status: "blocked",
    value: null,
    reason: "ai_selection_config_invalid",
  });
  assert.deepEqual(order, ["observe", "read"]);
  available = true;
  fail = true;
  assert.throws(
    () => run(request),
    (error) => error === failure,
  );
});
