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
import { inspectTaskRunRequest } from "../../../src/lifecycle/validation.ts";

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

/**
 * 固定ContextとmodeごとのPath条件を照合する。
 * @responsibility 作業指示のPathを技術的ACLや任意Root許可にしない。
 * @trace PRL-UT-006
 * @precondition 合成の非秘密入力だけを使う。
 * @stimulus mode、対象、同意、余剰field、getterとProxyを変更する。
 * @observation 閉じたSnapshot又はnullとgetter呼出し0。
 * @oracle 明示した入力だけを受理し、未定義の操作・項目を拒否する。
 * @cleanup Process内値だけ。
 * @boundary 公開要求値の固定。
 */
test("単発Taskの入力は越境・未定義の操作・余剰値を拒否する", () => {
  const command = {
    requestId: "request-fixture-7940",
    mode: "workspace_edit",
    workType: null,
    prompt: "合成入力",
    contextReferences: ["PROJECT_CONTEXT.md"],
    allowedPaths: ["source.txt"],
    workspaceId: null,
  };
  assert.ok(inspectTaskRunRequest(command));
  const choice = inspectTaskRunRequest({
    ...command,
    choice: { effort: "medium", model: "synthetic", provider: "codex" },
  });
  assert.ok(choice?.choice);
  assert.equal(Object.isFrozen(choice.choice), true);
  assert.deepEqual(Object.keys(choice.choice), ["provider", "model", "effort"]);
  assert.deepEqual(
    choice,
    inspectTaskRunRequest({
      ...command,
      choice: { provider: "codex", model: "synthetic", effort: "medium" },
    }),
  );
  assert.ok(
    inspectTaskRunRequest({ ...command, prompt: "合成".repeat(16001) }),
  );
  assert.ok(
    inspectTaskRunRequest({
      ...command,
      mode: "workspace_edit",
      allowedPaths: Array.from(
        { length: 1025 },
        (_, index) => `src/file-${index}.ts`,
      ),
    }),
  );
  assert.ok(
    inspectTaskRunRequest({
      ...command,
      mode: "workspace_edit",
      allowedPaths: ["src/file.ts"],
    }),
  );
  for (const invalid of [
    { ...command, mode: "unknown_operation" },
    { ...command, extra: undefined },
    { ...command, extra: "unknown" },
    { ...command, contextReferences: ["secret.txt"] },
    { ...command, allowedPaths: [] },
    { ...command, mode: "workspace_edit", allowedPaths: ["../other"] },
    { ...command, mode: "workspace_edit", allowedPaths: ["C:/other"] },
    { ...command, mode: "workspace_edit", allowedPaths: ["src", "src"] },
    { ...command, workspaceId: "wrong" },
    { ...command, choice: { provider: "codex" } },
    new Proxy(command, {}),
  ])
    assert.equal(inspectTaskRunRequest(invalid), null);
  let reads = 0;
  const getter = { ...command };
  Object.defineProperty(getter, "prompt", {
    enumerable: true,
    get: () => {
      reads++;
      return "not_read";
    },
  });
  assert.equal(inspectTaskRunRequest(getter), null);
  assert.equal(reads, 0);
});
