/**
 * Git Worktreeの作成・削除要求。
 * @responsibility 業務IDや保存状態を持たず技術対象だけを定義する。
 * @trace ARCH-000009
 */
import type { ObservedBranchCommit } from "../git/read.ts";
import type { WorktreeTarget } from "../repository/types.ts";

/** 生成対象のWorktreeと開始Commitを指定する。確認済みの場合は同じRepositoryの観測を渡せる。 */
export type WorktreeCreateRequest = WorktreeTarget &
  Readonly<{
    baseCommit: string;
    observedBase?: ObservedBranchCommit;
    expandLocalSubmodules?: true;
    isCurrent?: () => boolean;
  }>;
/** 削除対象の期待HEADと変更破棄の明示条件を指定する。 */
export type WorktreeRemoveRequest = WorktreeTarget &
  Readonly<{
    expectedHead: string;
    discardChanges?: boolean;
    isCurrent?: () => boolean;
  }>;
