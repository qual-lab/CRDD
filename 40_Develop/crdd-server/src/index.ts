/**
 * CRDD Serverのクライアント向け型を公開する。
 *
 * @packageDocumentation
 * @responsibility Workbenchが利用するHTTP応答の型だけを既存の所有元から公開する。
 * @trace ARCH-000012
 * @boundary パッケージの型専用入口。実行時の公開入口は ./cli に限る。
 */
export type { ExecutionActivityObservation } from "@qual-lab/crdd-coordinator";
export type {
  WorkAttemptReviewDetails,
  WorkObjectivePage,
  WorkObjectiveProgress,
  WorkTaskPage,
} from "@qual-lab/crdd-execution-model";
export type { ManagementResult, ManagementView } from "./service/access.ts";
export type { AiSelectionView } from "./service/configuration.ts";
export type {
  OwnerArtifactCatalog,
  ProjectPageResponse,
} from "./service/project-context.ts";
export type { WorkspaceGitStatus } from "./service/repository.ts";
export type {
  RegisteredWorkspaceChanges,
  RegisteredWorkspaceDiff,
  RegisteredWorkspaceTree,
  WorkspaceStagingDiffResponse,
} from "./service/workspace.ts";
export type { WorkbenchHttpRoute } from "./transport/api-server.ts";
export type {
  AiSelectionResourceResponse,
  ViewResponse,
} from "./transport/api-types.ts";
