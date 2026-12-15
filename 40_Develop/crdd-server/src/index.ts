/**
 * CRDD Serverのクライアント向け型を公開する。
 *
 * @packageDocumentation
 * @responsibility Workbenchが利用するHTTP応答の型だけを既存の所有元から公開する。
 * @trace ARCH-000012
 * @boundary パッケージの型専用入口。実行時の公開入口は ./cli に限る。
 */
export type {
  AiHistoryAttempt,
  AiHistoryPage,
  AiHistoryStage,
} from "@qual-lab/crdd-coordinator";
export type {
  WorkAttemptReviewDetails,
  WorkHistoryEntry,
  WorkHistoryPage,
  WorkObjectivePage,
  WorkObjectiveProgress,
  WorkTaskPage,
} from "@qual-lab/crdd-execution-model";
export type { AiSelectionView } from "./service/configuration.ts";
export type {
  OwnerArtifactCatalog,
  ProjectPageResponse,
} from "./service/project-context.ts";
export type { WorkspaceGitStatus } from "./service/repository.ts";
export type { MilestoneReleasePlan } from "./service/roadmap.ts";
export type {
  RegisteredWorkspaceChanges,
  RegisteredWorkspaceDiff,
  RegisteredWorkspaceTree,
  WorkspaceStagingDiffResponse,
} from "./service/workspace.ts";
export type { ManagementResult, ManagementView } from "./session/access.ts";
export type {
  AiSelectionResourceResponse,
  ServerViewResponse,
  WorkbenchHttpRoute,
} from "./transport/http.ts";
