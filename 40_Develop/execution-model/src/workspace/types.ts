/**
 * Workspaceと確定マージ結果の保存値と操作契約を定義する。
 * @responsibility 完成操作と検査が共有する型の正本を持つ。
 * @trace ARCH-000008
 */

import type { WORKSPACE_MERGE_RECEIPT_CONTRACT } from "./validation.ts";

/**
 * Isolated Workspaceの現在値を表す。
 * @responsibility 同UUIDの作成・利用・破棄途中と現在世代を保持する。
 * @trace ARCH-000004
 * @shape ID、世代、Base、HEAD、状態、保留、処置、技術結果。
 * @invariant Task終端で自動除去しない。Task一覧を重複保持しない。
 * @boundary 同じRepositoryのstate.json。
 * @security この記録だけで実行・削除を許可しない。
 * @compatibility 新Snapshot専用。旧形式の補完なし。
 */
export type WorkspaceRecord = Readonly<{
  workspaceId: string;
  name: string | null;
  /** 通常Workspaceコミットの確定結果。 */
  merge?: WorkspaceMergeRecord | null;
  generation: number;
  baseCommit: string;
  head: string;
  phase: "creating" | "ready" | "discarding";
  holdUntil: string | null;
  pending: Readonly<{
    operationId: string;
    kind: "create" | "discard";
    expectedHead: string;
    discardChanges: boolean;
  }> | null;
  lastResult: RepositoryWorktreeResult | null;
  primaryFailure: string | null;
}>;

export type WorkspaceMergeRecord = Readonly<{
  operationId: string;
  queueId: string;
  sourceCommit: string;
  targetBranch: string;
  expectedTargetHead: string;
  mergeCommit: string;
}>;

export type WorkspaceMergeReceipt = Readonly<
  Omit<WorkspaceMergeRecord, "queueId"> & {
    recordKind: "workspace-merge";
    workspaceId: string;
    baseCommit: string;
  }
>;

/**
 * 通常マージの確定結果を保存する。
 *
 * @responsibility 確定マージと品質受入の結合を結果区画に保持する。
 * @trace ARCH-000005
 * @shape contract、四つの結合ID、identity、contentHash、value。
 * @invariant 保存成功を受領・既読へ読み替えない。
 * @boundary 通常マージと現在状態保存。
 * @security 保護DecisionやAuthorityを追加しない。
 * @compatibility 確定マージだけを受け入れる。
 */
export type WorkspaceMergeReceiptRecord = Readonly<{
  contract: typeof WORKSPACE_MERGE_RECEIPT_CONTRACT;
  repositoryBindingId: string;
  projectId: string;
  milestoneId: string | null;
  queueId: string;
  identity: string;
  contentHash: string;
  value: WorkspaceMergeReceipt;
}>;

/** Workspace記録へ保持するGit Worktreeの技術結果。 */
export type RepositoryWorktreeResult = Readonly<{
  status: "completed" | "blocked";
  reason: string;
  workspaceId: string;
  relativePath: string | null;
  branch: string | null;
  expectedCommit: string | null;
  effectIssued: boolean;
  worktreeRemoved: boolean | null;
  branchRemoved: boolean | null;
  workspaceDirectoryRetained: boolean | null;
  observation: RepositoryWorktreeObservation | null;
}>;

/** 保存に用いるWorktree登録・実体・Revisionの技術観測。 */
export type RepositoryWorktreeObservation = Readonly<{
  registered: boolean;
  directoryPresent: boolean;
  branchHead: string | null;
  head: string | null;
  locked: boolean;
  prunable: boolean;
  dirty: boolean | null;
}>;
