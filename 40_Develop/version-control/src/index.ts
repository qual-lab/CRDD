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
} from "./repository/changes.ts";
export { commitChanges } from "./repository/commit.ts";
export {
  readRepositoryEntries,
  readRepositorySubmodules,
} from "./repository/discovery.ts";
export {
  readCommitFile,
  readFile,
  readTree,
  readWorktreeFileContents,
} from "./repository/files.ts";
export { registerRepositoryLocalIgnore } from "./repository/ignore.ts";
export {
  getRepository,
  getRepositoryFromWorkingDirectory,
  resolveVerifiedRepositoryRoot,
  resolveVerifiedRepositoryRootFromWorkingDirectory,
} from "./repository/location.ts";
export {
  mergeRegisteredWorkspaceCommit,
  observeGitMergeState,
  readPrimaryMergeTarget,
} from "./repository/merge.ts";
export {
  readWorktreeCreationSource,
  removeReference,
} from "./repository/reference.ts";
export {
  pushAuthorizedWorkspaceRevision,
  pushRepositoryRevision,
  readOriginHttpsRemote,
  readRemoteTarget,
} from "./repository/remote.ts";
export type {
  FixedRevisionIdentity,
  RepositoryRevisionObservation,
} from "./repository/revision.ts";
export {
  readRepositoryFormat,
  readRepositoryLocation,
  readRepositoryRevision,
  readRepositorySnapshot,
  readRepositoryStorageIdentity,
} from "./repository/revision.ts";
export type {
  ChangesCommitRequest,
  ChangesResult,
  CommitDiff,
  CommitDiffRequest,
  CommitFile,
  CommitFileReadRequest,
  CommitSelection,
  CommitTemporary,
  WorkspaceStagingDiff,
  FileReadRequest,
  GitUserResult,
  PathsRequest,
  ReferenceRemoveRequest,
  ReferenceResult,
  RemoteTarget,
  Repository,
  RepositoryPushRequest,
  RepositoryResult,
  TreePage,
  WorkingChanges,
  WorkingFile,
  WorkspaceMergeResult,
  WorktreeResult,
  WorktreeTarget,
} from "./repository/types.ts";
export { readGitUser } from "./repository/user.ts";
export {
  readWorkingChanges,
  stagePaths,
  unstagePaths,
} from "./repository/working-directory.ts";
export {
  getWorktree,
  workspaceWorktreeTarget,
} from "./repository/worktree-target.ts";
export { createWorktree, removeWorktree } from "./worktree/crud.ts";
export {
  assessWorkspacePlacement,
  expandWorkspaceSubmoduleAt,
  listWorkspaceSubmodules,
  observeWorkspacePlacement,
  type WorkspaceSubmoduleState,
  type WorkspacePlacement,
  type WorkspacePlacementRefusal,
  type WorkspaceSubmoduleBlock,
} from "./worktree/placement.ts";
export {
  accessWorkspaceIgnore,
  type WorkspaceIgnoreRequest,
  type WorkspaceIgnoreResult,
} from "./worktree/ignore.ts";
export type {
  WorktreeCreateRequest,
  WorktreeRemoveRequest,
} from "./worktree/types.ts";
