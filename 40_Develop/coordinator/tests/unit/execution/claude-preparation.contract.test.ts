/**
 * 未発行の参照を持つClaudeの準備要求の拒否を検証する。
 *
 * @packageDocumentation
 * @responsibility 計画・操作参照の発行前に拒否することを確かめる。
 * @trace PRL-UT-014
 * @level UT
 * @scope Claudeの準備と未発行の操作参照。
 * @boundary 準備段階の入力と拒否結果。外部実行は発行しない。
 */

import assert from "node:assert/strict";
import test from "node:test";
import { prepareProviderAttempt } from "../../../src/lifecycle/selection.ts";

/**
 * 現行のTask準備と取消が、発行元のない参照を受け入れないことを確認する。
 * @trace PRL-UT-014
 * @precondition 発行済みの操作、マウント、制御参照を持たない。
 * @stimulus Workspace試行と同じ準備関数へ未発行の参照を渡す。
 * @observation 拒否理由、計画、操作参照および発行の有無。
 * @oracle 計画・操作参照の生成前に拒否し、処置を発行しない。
 * @cleanup N/A: 計画も資源も作られない。
 * @boundary CoordinatorのTask準備。
 */
test("Task準備は未発行の操作参照を拒否する", () => {
  const prepared = prepareProviderAttempt("claude", {
    purpose: "task",
    packetCapability: {},
    managementCapability: {},
    mountCapability: {},
    providerHome: {
      provider: "claude",
      providerHomeSourcePath: "C:\\home",
      providerHomeIdentityHash: "a".repeat(64),
      stableLogicalHomeBindingHash: "b".repeat(64),
    },
    packetRef: "TASKPKT-00112233445566778899AABBCCDDEEFF",
    taskAttempt: 0,
    recoveryCorrelationId: null,
    consumer: "coordinator",
  });
  assert.equal(prepared.status, "blocked");
  assert.equal(
    prepared.reason,
    "claude_docker_runtime_task_preparation_failed_closed",
  );
  assert.equal(prepared.plan, null);
  assert.equal(prepared.operationId, null);
  assert.equal(prepared.dockerEffectIssued, false);
  assert.equal(prepared.processEffectIssued, false);
  assert.equal(prepared.providerRequestIssued, false);
});
