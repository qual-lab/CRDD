/**
 * Coordinatorと実行モデルのリソースID境界を確認する。
 * @packageDocumentation
 * @responsibility 通常IDの最大長と技術回復参照の区別を維持する。
 * @trace PRL-UT-014
 * @level UT
 * @boundary 値検証。物理資源や外部処理には触れない。
 */
import assert from "node:assert/strict";
import {
  isResourceId,
  parseDockerTaskRecoveryId,
} from "@qual-lab/crdd-execution-model";
import test from "node:test";
import { validIdentity } from "../../src/lifecycle/validation.ts";

/** 両パッケージのリソースID境界を同じ判定で守る。 @trace PRL-UT-014 */
test("リソースIDは128文字を受理し129文字を拒否する", () => {
  assert.strictEqual(validIdentity, isResourceId);
  for (const validate of [isResourceId, validIdentity]) {
    assert.equal(validate(`r${"a".repeat(127)}`), true);
    assert.equal(validate(`r${"a".repeat(128)}`), false);
    assert.equal(validate("-resource"), false);
  }
  const recoveryId = "docker-task.00000000-0000-4000-8000-aaaaaaaaaaaa";
  assert.equal(isResourceId(recoveryId), true);
  assert.equal(parseDockerTaskRecoveryId(recoveryId)?.token, recoveryId);
  assert.equal(
    parseDockerTaskRecoveryId("resource-without-recovery-owner"),
    null,
  );
});
