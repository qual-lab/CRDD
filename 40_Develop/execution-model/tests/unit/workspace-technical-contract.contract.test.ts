/**
 * DomainがWorkspace保存契約を所有し、Git技術要求と区別することを確認する。
 * @packageDocumentation
 * @responsibility 確定マージの保存形状・業務ID・表示名を検査する。
 * @trace PRL-UT-007
 * @level UT
 * @scope 確定マージの保存値。
 * @boundary 同一Processの値検査。Git・保存Effectなし。
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { encodeStateValue } from "../../src/composition/validation.ts";
import {
  WORKSPACE_MERGE_RECEIPT_CONTRACT,
  isWorkspaceCommitId,
  validWorkspaceMergeReceiptRecord,
  validWorkspaceDisplayName,
  validWorkspaceMerge,
} from "../../src/workspace/validation.ts";

/** 完了したGitマージだけを現行の保存値として受理する。 @trace PRL-UT-007 */
test("Workspaceマージ保存は確定OIDと閉じた形を要求する", () => {
  const merge = {
    operationId: "00000000-0000-4000-8000-000000000001",
    queueId: "queue-a",
    sourceCommit: "a".repeat(40),
    targetBranch: "main",
    expectedTargetHead: "b".repeat(40),
    mergeCommit: "c".repeat(40),
  };
  assert.equal(validWorkspaceMerge(merge), true);
  assert.equal(validWorkspaceMerge({ ...merge, mergeCommit: null }), false);
  assert.equal(
    validWorkspaceMerge({ ...merge, mergeCommit: "c".repeat(41) }),
    false,
  );
  assert.equal(validWorkspaceMerge({ ...merge, operationId: "" }), false);
  assert.equal(validWorkspaceMerge({ ...merge, unexpected: true }), false);
  assert.equal(isWorkspaceCommitId("a".repeat(64)), true);
  assert.equal(isWorkspaceCommitId("a".repeat(63)), false);
  assert.equal(validWorkspaceDisplayName("変更作業"), true);
  assert.equal(validWorkspaceDisplayName("改行\n"), false);
  const receiptRecord = (value: object) => ({
    contract: WORKSPACE_MERGE_RECEIPT_CONTRACT,
    identity: `workspace-merge-${merge.operationId}`,
    repositoryBindingId: "binding-a",
    projectId: "project-a",
    milestoneId: null,
    queueId: merge.queueId,
    value,
    contentHash: createHash("sha256")
      .update(encodeStateValue(value))
      .digest("hex"),
  });
  const validateReceipt = (value: object) =>
    validWorkspaceMergeReceiptRecord(receiptRecord(value));
  const { queueId: _queueId, ...record } = merge;
  const receipt = {
    ...record,
    recordKind: "workspace-merge",
    workspaceId: "00000000-0000-4000-8000-000000000002",
    baseCommit: "d".repeat(40),
  };
  assert.equal(validateReceipt(receipt), true);
  assert.equal(
    validWorkspaceMergeReceiptRecord({
      ...receiptRecord(receipt),
      kind: "adoption",
    }),
    false,
  );
  assert.equal(
    validWorkspaceMergeReceiptRecord({
      ...receiptRecord(receipt),
      contract: "crdd-coordinator/integration/v1",
    }),
    false,
  );
  assert.equal(validateReceipt({ ...receipt, mergeCommit: null }), false);
  assert.equal(
    validateReceipt({ ...receipt, recordKind: "unexpected" }),
    false,
  );
  assert.equal(validateReceipt({ ...receipt, queueId: merge.queueId }), false);
  assert.equal(
    validateReceipt({ ...receipt, workspaceId: "legacy-id" }),
    false,
  );
  assert.equal(validateReceipt({ ...receipt, baseCommit: null }), false);
});
