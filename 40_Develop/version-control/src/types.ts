/**
 * Gitの完成操作が受け渡す要求と技術結果。
 * @responsibility 業務上の採否・保存・命名を含めず、技術対象（Worktreeの作成・削除要求を含む）を定義し、発行前拒否と発行後不明を区別する。
 * @trace ARCH-000002
 * @trace ARCH-000009
 */
import type { RetiredSubmodule } from "./submodule.ts";
import type { REPOSITORY_LOCATION_CONTRACT } from "./location.ts";
import type { ObservedBranchCommit } from "./read.ts";

export type WorktreeTarget = Readonly<{ relativePath: string; branch: string }>;

/** Worktree登録・実Directory・BranchとHEAD・Lock・dirtyの個別観測。 */
export type WorktreeObservation = Readonly<{
  registered: boolean;
  directoryPresent: boolean;
  branchHead: string | null;
  head: string | null;
  locked: boolean;
  prunable: boolean;
  dirty: boolean | null;
}>;

/** Worktree操作の発行有無、部分削除、実体観測と停止理由。 */
export type WorktreeResult = Readonly<{
  status: "completed" | "blocked";
  reason: string;
  relativePath: string | null;
  branch: string | null;
  expectedCommit: string | null;
  effectIssued: boolean;
  worktreeRemoved: boolean | null;
  branchRemoved: boolean | null;
  parentDirectoryRetained: boolean | null;
  observation: WorktreeObservation | null;
}>;

/** Git設定の読取り結果。未設定と観測不能を区別し、認証主体とは扱わない。 */
export type GitUserResult =
  | Readonly<{ status: "completed"; name: string | null; email: string | null }>
  | Readonly<{
      status: "blocked" | "unknown";
      reason: "repository_root_invalid" | "git_user_configuration_unavailable";
    }>;

/** 対象Worktreeと操作する相対Path集合を指定する。 */
export type PathsRequest = Readonly<{
  paths: readonly string[];
  /** 起点Repositoryに属する専用Worktree。省略時は起点自身のIndex。 */
  workspaceId?: string;
}>;

/** 指定WorktreeのIndexにある変更だけを、メッセージ付きでCommitする。 */
export type ChangesCommitRequest = Readonly<{
  message: string;
  workspaceId?: string;
  /** 呼出し側が確定させた著者・コミッター共通の名義。 */
  identity?: Readonly<{ name: string; email: string }>;
}>;

/** Git変更の発行・確認を、操作の意味上の完了と分離する。 */
export type ChangesResult = Readonly<{
  status: "completed" | "blocked" | "unknown";
  reason: string;
  rejectedPath?: string;
  effectIssued: boolean;
  revisionIdentity: string | null;
  /** コミットで宣言から外れた子と、その作業ツリーの残り・手元のコピーの処置（H8）。ない場合は欄を省く。 */
  retiredSubmodules?: readonly RetiredSubmodule[];
}>;

/** 送信Revisionと確認済み公開先を照合するPush要求。 */
export type RepositoryPushRequest = Readonly<{
  workspaceId: string;
  destination: string;
  destinationIdentity?: string;
  branch: string;
  revisionIdentity: string;
  humanConfirmed: true;
}>;

/** 現在Branchの上流参照とRemote側Revisionの観測結果。 */
export type RemoteTarget = Readonly<{
  status: "available" | "not_configured" | "unknown";
  reason:
    | "publication_target_observed"
    | "publication_upstream_not_configured"
    | "publication_target_observation_failed";
  destination: string | null;
  destinationIdentity: string | null;
  branch: string | null;
  localBranch: string | null;
  revisionIdentity: string | null;
}>;

/** 検証済みのRepository。値の正当性は発行元の私有結合と現在実体で確認する。 */
export type Repository = Readonly<{
  contract: typeof REPOSITORY_LOCATION_CONTRACT;
}>;

/** Repository取得の結果。観測不能を取得成功や不存在へ読み替えない。 */
export type RepositoryResult =
  | Readonly<{
      status: "completed";
      reason: "repository_root_verified";
      capability: Repository;
    }>
  | Readonly<{
      status: "blocked";
      reason: "repository_root_invalid";
      capability: null;
    }>
  | Readonly<{
      status: "blocked";
      reason: "repository_object_format_unsupported";
      capability: null;
      /** 読取り専用の形式診断。操作用Rootの成立を表さない。 */
      objectFormat: "sha256";
    }>;

/** 現在Worktreeの四区分の変更観測。部分観測はこの型を返さない。 */
export type WorkingChanges = Readonly<{
  revisionChanges: readonly string[];
  preparedChanges: readonly string[];
  workingChanges: readonly string[];
  unregisteredPaths: readonly string[];
  changedPaths: readonly string[];
  observationComplete: true;
  repositoryPathReported: false;
}>;

/** Tree一覧と選択File差分の完成した観測値。 */
export type TreeEntry = Readonly<{
  path: string;
  name: string;
  kind: "directory" | "file";
  prepared: boolean;
  working: boolean;
  unregistered: boolean;
}>;

/** 指定Tree内の項目と読取り範囲を返す。 */
export type TreePage = Readonly<{
  directory: string;
  entries: readonly TreeEntry[];
  nextCursor: string | null;
}>;

/** 一Fileの取得済み差分全体と未追跡状態を返す。 */
export type WorkspaceStagingDiff = Readonly<{
  path: string;
  stagedPatch: string;
  unstagedPatch: string;
  untracked: boolean;
}>;

/** 固定Commit内の一Fileを、作業Treeに依存せず読み取る。 */
export type CommitFileReadRequest = Readonly<{
  commit: string;
  path: string;
}>;

/** 固定Commitから得た一Fileの内容・形式と取得結果。 */
export type CommitFile = Readonly<{
  status: "read";
  revisionIdentity: string;
  relativePath: string;
  mode: "100644" | "100755";
  blobId: string;
  bytes: Buffer;
  sha256: string;
  repositoryPathReported: false;
}>;

/** 固定Commitの一Fileの内容、確認できた不在、又は読取り不能。 */
export type CommitFileReadResult =
  | CommitFile
  | Readonly<{ status: "missing" | "unavailable" }>;

/** 確認したraw Blob又は明示削除。Indexや業務状態を含めない。 */
export type CommitSelection = Readonly<{
  path: string;
  blobId: string | null;
  mode: "100644" | "100755" | null;
}>;

/** 通常のマージで確認したHEAD、Gitが残した競合・拒否、または結果不明。 */
export type WorkspaceMergeResult =
  | Readonly<{
      status: "merged";
      head: string;
      /** gitlinkが変わったが、新しい版へ追従しなかった子の相対Path。 */
      staleSubmodules?: readonly string[];
      /** 宣言から外れた子と、その作業ツリーの残り・手元のコピーの処置（H1）。ない場合は欄を省く。 */
      retiredSubmodules?: readonly RetiredSubmodule[];
    }>
  | Readonly<{ status: "already_integrated"; head: string }>
  | Readonly<{
      status: "blocked";
      reason:
        | "not_authorized"
        | "commit_merge_input_invalid"
        | "commit_merge_source_changed"
        | "commit_merge_target_changed"
        | "commit_merge_in_progress"
        | "commit_merge_conflict"
        | "commit_merge_driver_unsupported"
        | "commit_merge_worktree_changes";
    }>
  | Readonly<{
      status: "unconfirmed";
      reason: "commit_merge_outcome_unknown";
    }>;

/** 現在Fileを読む。比較基準の省略時は同じ観測のHEADを使う。 */
export type FileReadRequest = Readonly<{
  baseCommit?: string | undefined;
  path: string;
  worktree?: Readonly<WorktreeTarget & { expectedHead: string }>;
  trackedOnly?: true;
}>;

/** 現在Worktreeから読んだFile内容と比較・取得結果。 */
export type WorkingFile = Readonly<{
  baseCommit: string;
  head: string;
  selection: CommitSelection;
  content: string | null;
  binary: boolean;
  patch: string;
}>;

/** 比較するCommitと差分の対象範囲を指定する。 */
export type CommitDiffRequest = Readonly<{
  baseCommit: string;
  commitId: string;
  path?: string | undefined;
  /** 差分の本文は生成せず、変更Pathだけを読む。 */
  pathsOnly?: boolean;
  /** 固定Commitがこの既知の改訂から前進したことを確認する。 */
  expectedAncestor?: string;
}>;

/** Commit間の変更集合と差分取得の結果。 */
export type CommitDiff = Readonly<{
  baseCommit: string;
  commitId: string;
  path: string | null;
  changedPaths: readonly string[];
  binary: boolean;
  patch: string;
}>;

/** 生成対象のWorktreeと開始Commitを指定する。確認済みの場合は同じRepositoryの観測を渡せる。 */
export type WorktreeCreateRequest = WorktreeTarget &
  Readonly<{
    baseCommit: string;
    observedBase?: ObservedBranchCommit;
    expandLocalSubmodules?: true;
    /** 書込みの直前に確認する作業領域の現在性。利用者の認可ではない。 */
    isCurrent: () => boolean;
  }>;

/** 削除対象の期待HEADと変更破棄の明示条件を指定する。 */
export type WorktreeRemoveRequest = WorktreeTarget &
  Readonly<{
    expectedHead: string;
    discardChanges?: boolean;
    /** 書込みの直前に確認する作業領域の現在性。利用者の認可ではない。 */
    isCurrent: () => boolean;
  }>;
