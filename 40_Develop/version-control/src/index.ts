/**
 * Gitの完成した技術操作を提供する公開境界。
 * @packageDocumentation
 * @responsibility Git Repository、Worktree、Working Directory、Commit、Reference、Remoteの技術操作を提供する。
 * @trace ARCH-000002
 * @boundary Git実装とCRDD Domain利用側の境界。
 * @effect 明示操作ではローカル除外・出力先・Worktree／Branch・共有Git情報を更新し、確認済みの通常PushでRemoteへ送信し得る。
 */

export {
  readCommitDiff,
  readCommitMergeBase,
  readWorkspaceStagingDiff,
} from "./diff.ts";
export { commitChanges } from "./commit.ts";
export {
  readRepositoryEntries,
  readRepositorySubmodules,
  type UncommittedSubmodule,
} from "./read.ts";
export {
  readCommitFile,
  readFile,
  readTree,
  readWorktreeFileContents,
} from "./files.ts";
export {
  accessWorkspaceIgnore,
  registerRepositoryLocalIgnore,
  type WorkspaceIgnoreRequest,
  type WorkspaceIgnoreResult,
} from "./ignore.ts";
export {
  getRepository,
  getRepositoryFromWorkingDirectory,
  resolveVerifiedRepositoryRoot,
  resolveVerifiedRepositoryRootFromWorkingDirectory,
} from "./location.ts";
export {
  mergeWorkspaceCommit,
  readPrimaryMergeTarget,
  type WorkspaceMergeRequest,
} from "./merge.ts";
export { readWorktreeCreationSource } from "./reference.ts";
export {
  pushAuthorizedWorkspaceRevision,
  pushRepositoryRevision,
} from "./push.ts";
export {
  readOriginHttpsRemote,
  readRemoteTarget,
} from "./remote.ts";
export {
  fetchWorkspaceUpstream,
  type GitRetrievalCredential,
  type RetrievalBlockReason,
  type RetrievalFailure,
  type SubmoduleRetrievalResult,
  type WorkspaceFetchResult,
} from "./fetch.ts";
export {
  pullWorkspaceUpstream,
  type WorkspacePullResult,
} from "./pull.ts";
export {
  type FixedRevisionIdentity,
  type RepositoryRevisionObservation,
  readRepositoryLocation,
  readRepositoryRevision,
  readRepositorySnapshot,
} from "./revision.ts";
export type {
  ChangesCommitRequest,
  ChangesResult,
  CommitDiff,
  CommitDiffRequest,
  CommitFile,
  CommitFileReadRequest,
  CommitFileReadResult,
  CommitSelection,
  WorkspaceStagingDiff,
  FileReadRequest,
  GitUserResult,
  PathsRequest,
  RemoteTarget,
  Repository,
  RepositoryPushRequest,
  RepositoryResult,
  TreePage,
  WorkingChanges,
  WorkingFile,
  WorkspaceMergeResult,
  WorktreeCreateRequest,
  WorktreeRemoveRequest,
  WorktreeResult,
  WorktreeTarget,
} from "./types.ts";
export { isCommitIdentity, readGitUser } from "./user.ts";
export {
  readWorkingChanges,
  stagePaths,
  unstagePaths,
} from "./stage.ts";
export {
  getWorktree,
  workspaceWorktreeTarget,
} from "./worktree.ts";
export { createWorktree, removeWorktree } from "./checkout.ts";
export {
  assessWorkspacePlacement,
  expandWorkspaceSubmoduleAt,
  listWorkspaceSubmodules,
  type WorkspaceSubmoduleState,
  type WorkspacePlacement,
  type WorkspacePlacementRefusal,
  type WorkspaceSubmoduleBlock,
} from "./placement.ts";
export {
  addWorkspaceSubmodule,
  fetchWorkspaceSubmodule,
  removeWorkspaceSubmodule,
  type RetiredSubmodule,
  type RetiredSubmoduleResult,
  type SubmoduleChangeBlockReason,
  type SubmoduleChangeResult,
  type SubmoduleConflictDetails,
  updateWorkspaceSubmodule,
} from "./submodule.ts";
