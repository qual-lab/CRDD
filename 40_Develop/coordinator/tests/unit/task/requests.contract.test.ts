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
import fs from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";
import { compileFunction } from "node:vm";
import { sourceDeclaration } from "../../../../execution-model/tests/support/source-declaration.ts";

/**
 * 現行の試行が二役の選定に同じ設定を一度だけ読むことを確認する。
 * @responsibility 元のRepository・設定拒否と明示選択を補完せず搬送する。
 * @trace PRL-UT-006
 * @precondition 実選定関数の宣言と有限のReader／Resolverを使う。
 * @stimulus Repository拒否、設定欠測、選定拒否とReader例外。
 * @observation Root・Catalog・設定・要求の参照、呼出し順と件数。
 * @oracle Repository拒否は設定を読まず、正規入力は一度だけ読み、拒否理由を保持する。
 * @cleanup 局所値のみ。実保存・AI・Dockerなし。
 * @boundary 検証済みRepositoryの選定受付。
 */
test("試行の二役は同じリポジトリの設定から一度だけ解決する", () => {
  const source = fs.readFileSync(
    new URL("../../../src/lifecycle/selection.ts", import.meta.url),
    "utf8",
  );
  const root = Object.freeze({ root: "synthetic" });
  const catalog = Object.freeze({ catalog: "synthetic" });
  const snapshot = Object.freeze({
    config: Object.freeze({}),
    identity: "synthetic",
  });
  const pair = Object.freeze({ executor: Object.freeze({ role: "executor" }) });
  const selection = { status: "resolved", reason: null, value: pair };
  const choice = Object.freeze({ provider: "synthetic" });
  let authorized = true;
  let available = true;
  let resolved = true;
  let fail = false;
  const failure = Error("selection_reader_failure");
  const order: string[] = [];
  const run = compileFunction(
    `return (${stripTypeScriptTypes(sourceDeclaration(source, "resolveRepositoryTaskSelections"))});`,
    [
      "getRepository",
      "resolveVerifiedRepositoryRoot",
      "readRepositoryAiSelection",
      "getModelCatalog",
      "resolveCheckedTaskExecutionSelections",
    ],
  )(
    (received: unknown) => {
      assert.equal(received, root);
      return authorized
        ? { status: "completed", capability: root }
        : { status: "blocked", reason: "repository_unavailable" };
    },
    (received: unknown) => {
      assert.equal(received, root);
      return "fixture-directory";
    },
    (receivedRoot: unknown, receivedCatalog: unknown) => {
      order.push("read");
      assert.equal(receivedRoot, "fixture-directory");
      assert.equal(receivedCatalog, catalog);
      if (fail) throw failure;
      return available
        ? { status: "available", snapshot }
        : { status: "unavailable", reason: "ai_selection_config_invalid" };
    },
    () => ({ catalog }),
    (
      received: unknown,
      request: { role?: string; workType: string; choice: unknown },
    ) => {
      order.push("task");
      assert.equal(received, snapshot);
      assert.equal(request.role, undefined);
      assert.equal(request.workType, "coding");
      assert.equal(request.choice, choice);
      return resolved
        ? selection
        : {
            status: "blocked",
            value: null,
            reason: "ai_selection_choice_unsupported",
          };
    },
  ) as (root: object, command: object) => unknown;
  const request = { workType: "coding", choice };
  authorized = false;
  assert.deepEqual(run(root, request), {
    status: "blocked",
    value: null,
    reason: "repository_unavailable",
  });
  assert.deepEqual(order, []);
  authorized = true;
  assert.strictEqual(run(root, request), selection);
  assert.deepEqual(order, ["read", "task"]);
  resolved = false;
  assert.deepEqual(run(root, request), {
    status: "blocked",
    value: null,
    reason: "ai_selection_choice_unsupported",
  });
  resolved = true;
  available = false;
  order.length = 0;
  assert.deepEqual(run(root, request), {
    status: "blocked",
    value: null,
    reason: "ai_selection_config_invalid",
  });
  assert.deepEqual(order, ["read"]);
  available = true;
  fail = true;
  assert.throws(
    () => run(root, request),
    (error) => error === failure,
  );
});
