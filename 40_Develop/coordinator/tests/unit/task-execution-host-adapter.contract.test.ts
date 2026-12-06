/**
 * coordinator:unit:task-execution-host-adapterの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:unit:task-execution-host-adapterが所有する検証責務を実行する。
 * @trace PRL-UT-014
 * @level UT
 * @scope Identity値と既存保存・Process安全状態への局所接続。
 * @boundary PRL-UT-014=N/A: Coordinator Application Portは外部実行境界を持たない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { sourceDeclaration } from "../../../execution-model/tests/support/source-declaration.ts";
import {
  createExecutionProcessRecoveryIdentity,
  getExecutionProcessInstanceIdentity,
  inspectExecutionProcessRecoveryIdentity,
} from "../../src/lifecycle/host.ts";
import {
  createCoordinatorStableId,
  hashCoordinatorContent,
} from "../../src/lifecycle/validation.ts";

/**
 * 元の相関IDと内容Hashの値契約を検証する。
 *
 * @responsibility prefix、入力順、NUL区切り、40桁と64桁の使い分けを固定vectorで照合する。
 * @trace PRL-UT-014
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 空・複数要素・日本語の入力と内容差を純粋関数へ渡す。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-014=Direct Boundary: coordinator Test Source→対象契約
 */
test("相関IDと内容Hashは元の区切り・順序・桁数を維持する", () => {
  const vectors: readonly [readonly string[], string][] = [
    [[], "e3b0c44298fc1c149afbf4c8996fb92427ae41e4"],
    [[""], "e3b0c44298fc1c149afbf4c8996fb92427ae41e4"],
    [["project", "task", "1"], "3465ddaaaffd5bd57c04d4cf1709fd6e8eb40fcf"],
    [["task", "project", "1"], "ad1db0ae9a58a7750f9dbe6af9b61889a0551ffb"],
    [["日本語", "実行"], "7e4a502f9d7fcd2d77e96ff96d0f757cfc51c8a9"],
    [["projecttask", "1"], "02ef8505705b26e1910732935549d020429c7d07"],
    [["project", "task1"], "2778d7c308fb1c04a466ff84f41b957e2d25a07d"],
  ];
  for (const [parts, digest] of vectors) {
    assert.equal(
      createCoordinatorStableId("attempt", parts),
      `attempt-${digest}`,
    );
    assert.equal(createCoordinatorStableId("queue", parts), `queue-${digest}`);
  }
  assert.equal(
    hashCoordinatorContent("content"),
    "ed7002b439e9ac845f22357d822bac1444730fbdb6016d3ec9432297b9ec9f73",
  );
  assert.equal(
    createCoordinatorStableId("attempt", ["project", "task", "1"]),
    createCoordinatorStableId("attempt", ["project", "task", "1"]),
  );
  assert.notEqual(
    createCoordinatorStableId("attempt", ["project", "task", "1"]),
    createCoordinatorStableId("attempt", ["project", "task", "2"]),
  );
  assert.match(
    createCoordinatorStableId("attempt", ["project", "task", "1"]),
    /^attempt-[0-9a-f]{40}$/u,
  );
  assert.match(hashCoordinatorContent("content"), /^[0-9a-f]{64}$/u);
  assert.notEqual(
    hashCoordinatorContent("content"),
    hashCoordinatorContent("changed"),
  );
});

/**
 * Process世代と回復参照の照合・停止Ownerへの直接接続を検証する。
 *
 * @responsibility 元のProcess世代と相関を保ち、停止通知を既存Ownerへ一回渡す。
 * @trace PRL-UT-014
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 実Identity生成と照合を行い、実停止処理を独立した状態で呼ぶ。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-014=Direct Boundary: coordinator Test Source→対象契約
 */
test("同じProcess世代の回復照合と既存停止Ownerへの直接接続を維持する", () => {
  const recoveryId = createExecutionProcessRecoveryIdentity(
    "attempt-12345678",
    "operation-12345678",
  );
  assert.match(getExecutionProcessInstanceIdentity(), /^[0-9a-f-]{36}$/u);
  assert.deepEqual(
    inspectExecutionProcessRecoveryIdentity(
      recoveryId,
      "attempt-12345678",
      "operation-12345678",
    ),
    {
      processIdentity: recoveryId.split(".")[1],
      recoveryId,
    },
  );

  const source = fs.readFileSync(
    new URL("../../src/lifecycle/host.ts", import.meta.url),
    "utf8",
  );
  const state = new Function(
    `${sourceDeclaration(source, "processCleanupUnknown")}
    ${sourceDeclaration(source, "poisonExecutionProcessAfterCleanupUnknown")}
    ${sourceDeclaration(source, "isExecutionProcessPoisoned")}
    return { poisonExecutionProcessAfterCleanupUnknown, isExecutionProcessPoisoned };`,
  )() as {
    poisonExecutionProcessAfterCleanupUnknown(): void;
    isExecutionProcessPoisoned(): boolean;
  };
  assert.equal(state.isExecutionProcessPoisoned(), false);
  state.poisonExecutionProcessAfterCleanupUnknown();
  assert.equal(state.isExecutionProcessPoisoned(), true);
});
