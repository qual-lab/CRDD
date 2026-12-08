/**
 * coordinator:integration:coordinator-task-processの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:integration:coordinator-task-processが所有する検証責務を実行する。
 * @trace ERB-IT-003
 * @level IT
 * @scope coordinator、host、cleanup
 * @boundary ERB-IT-003=Direct Boundary: Host清掃Owner→実Filesystem。
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";
import {
  captureOwnedOperationCleanupVerification,
  getOwnedHostRecoveryId,
  readOwnedHostOnlyCleanupReceipt,
  verifyOwnedOperationCleanupOutcome,
  verifyOwnedOperationManagementCapability,
} from "../../src/lifecycle/host.ts";
import { startFixtureTaskHost } from "../support/task-host-fixture.ts";

/**
 * 清掃結果の照合試験のHost保存先を自己生成Repositoryへ閉じる。
 * @responsibility 現行Host受付へ検証済みRootと現在性を渡す。
 * @trace ERB-IT-003
 * @boundary Git配置は有限fixture。実Git実行・AI・Dockerなし。
 */
function hostFixture() {
  const directory = createRepositoryTestDirectory("task-process-");
  const root = directory.path;
  fs.mkdirSync(path.join(root, ".git", "refs", "heads"), { recursive: true });
  fs.mkdirSync(path.join(root, ".git", "info"));
  fs.writeFileSync(path.join(root, ".git", "HEAD"), "ref: refs/heads/main\n");
  fs.writeFileSync(
    path.join(root, ".git", "refs", "heads", "main"),
    `${"1".repeat(40)}\n`,
  );
  fs.writeFileSync(
    path.join(root, ".git", "config"),
    "[core]\nrepositoryformatversion = 0\nbare = false\n",
  );
  fs.writeFileSync(path.join(root, ".git", "info", "exclude"), ".crdd/\n");
  return directory;
}

/**
 * 真正なHost清掃結果を元操作だけへ結合する。
 * @responsibility 別操作の真正結果と偽造結果を清掃確認として拒否する。
 * @trace ERB-IT-003
 * @precondition 同じDirectで順に引き渡した二試行だけを使用する。
 * @stimulus 両操作を実清掃し、別の試行を確定した後も結果を同一・別対象へ照合する。
 * @observation 結果分類、操作Owner失効、作業領域不存在を確認する。
 * @oracle 同じ対象だけcompletedとなり、別対象と偽造結果はnullとなる。
 * @cleanup 未清掃の自己生成操作だけを登録hookで閉じる。
 * @boundary ERB-IT-003=Direct Boundary: Host清掃Owner→真正結果と実Filesystem。
 */
test("Host清掃結果はOwner失効後も元操作だけへ結合する", async (t) => {
  const host = hostFixture();
  const onExit: (() => void)[] = [];
  t.after(() => {
    for (const close of onExit.toReversed()) close();
    host.cleanup();
  });
  const {
    owned: first,
    managementCapability: management,
    finish: finishFirst,
  } = await startFixtureTaskHost(host.path, "first-cleanup", onExit);
  const verifyCleanup = captureOwnedOperationCleanupVerification(management);
  assert.ok(verifyCleanup);
  assert.equal(verifyCleanup({}), null);
  const recoveryId = getOwnedHostRecoveryId(first);
  assert.match(recoveryId, /^host-operation\.OP-[0-9]{6,}$/u);
  const lockFile = path.join(
    host.path,
    ".crdd",
    "lock",
    `coordinator.host-operation.${recoveryId.slice("host-operation.".length)}.lock`,
  );
  assert.equal(fs.existsSync(lockFile), true);
  const firstOutcome = finishFirst();
  const { owned: second, finish: finishSecond } = await startFixtureTaskHost(
    host.path,
    "second-cleanup",
    onExit,
  );
  const secondOutcome = finishSecond();
  assert.throws(() => fs.lstatSync(lockFile), { code: "ENOENT" });
  assert.throws(() => verifyOwnedOperationManagementCapability(management));
  assert.equal(captureOwnedOperationCleanupVerification(management), null);
  assert.equal(verifyCleanup(firstOutcome), "completed");
  assert.equal(verifyCleanup(secondOutcome), null);
  assert.equal(
    verifyOwnedOperationCleanupOutcome(firstOutcome, first),
    "completed",
  );
  assert.equal(
    verifyOwnedOperationCleanupOutcome(secondOutcome, second),
    "completed",
  );
  assert.equal(verifyOwnedOperationCleanupOutcome(firstOutcome, second), null);
  assert.equal(verifyOwnedOperationCleanupOutcome(secondOutcome, first), null);
  assert.equal(
    verifyOwnedOperationCleanupOutcome({ ...firstOutcome }, first),
    null,
  );
  const copied = Object.defineProperties(
    {},
    Object.getOwnPropertyDescriptors(firstOutcome),
  );
  assert.equal(verifyCleanup(copied), null);
  assert.equal(verifyOwnedOperationCleanupOutcome(copied, first), null);
  assert.ok(readOwnedHostOnlyCleanupReceipt(firstOutcome, first));
  assert.equal(readOwnedHostOnlyCleanupReceipt(secondOutcome, first), null);
  assert.equal(readOwnedHostOnlyCleanupReceipt(copied, first), null);
  const wrapped = new Proxy(firstOutcome, {
    get: () => assert.fail("清掃結果のProxyを評価しない"),
    getPrototypeOf: () => assert.fail("清掃結果のProxyの型を評価しない"),
    getOwnPropertyDescriptor: () =>
      assert.fail("清掃結果のProxyの記述子を評価しない"),
  });
  assert.equal(verifyCleanup(wrapped), null);
  assert.equal(verifyOwnedOperationCleanupOutcome(wrapped, first), null);
  assert.equal(readOwnedHostOnlyCleanupReceipt(wrapped, first), null);
  assert.equal(Object.isFrozen(firstOutcome), true);
  assert.deepEqual(firstOutcome, { kind: "owned_operation_cleanup_outcome" });
  assert.deepEqual(JSON.parse(JSON.stringify(firstOutcome)), {
    ...firstOutcome,
  });
});
