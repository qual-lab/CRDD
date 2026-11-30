/**
 * HTTPサーバーの起動・終了契約。
 * @responsibility 共有する構成・起動ハンドルと公開入力の形を所有する。
 * @trace ARCH-000012
 */

import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import type { PortfolioProjection } from "@qual-lab/crdd-document-model";
import type { Repository } from "@qual-lab/crdd-version-control";
import type { AccessViewResponse } from "../service/access.ts";
import type { AiRequestSnapshot, AiRequests } from "../service/ai-request.ts";
import type { AiSelectionView } from "../service/configuration.ts";
import type { GitHostConfiguration } from "../service/git-host.ts";
import type { LoginProviderConfiguration } from "../service/login-providers.ts";
import type {
  ArtifactViewResponse,
  ProjectDetailResponse,
  ProjectViewData,
} from "../service/project-context.ts";
import type { RepositoryActionRequest } from "../service/repository.ts";
import type { RecordDetailResponse } from "../service/records.ts";
import type { EmbeddedMcpOAuthOptions } from "./mcp-types.ts";

export const SERVER_HEALTH_PATH = "/health";
export const SERVER_HEALTH_CONTRACT = "crdd/server/health/v1";

/** REST受付が返す固定エラーコード。下位の例外本文や処置結果とは別契約。 */
type ApiErrorCode =
  | "ai_request_outcome_unconfirmed"
  | "ai_request_rejected"
  | "ai_selection_outcome_unconfirmed"
  | "ai_selection_request_rejected"
  | "ai_selection_state_changed"
  | "artifact_access_unavailable"
  | "artifact_input_invalid"
  | "artifact_unavailable"
  | "execution_activity_unavailable"
  | "execution_access_unavailable"
  | "execution_conflict"
  | "execution_input_invalid"
  | "execution_owner_unavailable"
  | "execution_state_unavailable"
  | "execution_result_unconfirmed"
  | "repository_files_unavailable"
  | "repository_action_outcome_unconfirmed"
  | "request_body_capacity_unavailable"
  | "repository_action_rejected"
  | "execution_definition_unavailable"
  | "execution_definition_conflict"
  | "git_host_connection_required"
  | "git_host_revocation_unconfirmed"
  | "invalid_content_type"
  | "invalid_request"
  | "login_required"
  | "method_not_allowed"
  | "management_result_unavailable"
  | "management_read_rejected"
  | "management_revision_conflict"
  | "management_write_rejected"
  | "management_session_required"
  | "project_context_unavailable"
  | "record_unavailable"
  | "record_write_conflict"
  | "record_write_unconfirmed"
  | "publication_revision_changed"
  | "resource_not_found"
  | "request_body_too_large"
  | "request_failed"
  | "request_rejected"
  | "session_unavailable"
  | "shared_session_capacity_reached"
  | "workbench_context_unavailable"
  | "workspace_outcome_unconfirmed"
  | "workspace_conflict"
  | "workspace_operation_rejected"
  | "coordinator_workspace_generation_conflict"
  | "workspace_request_unavailable"
  | "workspace_unavailable";

export type ApiErrorResponse = Readonly<{
  error: ApiErrorCode;
  details?: object;
}>;

/** Workbenchの公開先とRepository接続・任意の利用側機能の構成。 */
export type WorkbenchStartRequest = Readonly<{
  workingDirectory: string;
  publicOrigin?: string;
  port?: number;
  apiDocumentation?: true;
  portfolio?: PortfolioProjection;
  sharedAccessRoot?: FilesystemStoreRoot;
  loginProviders?: LoginProviderConfiguration;
  gitHosts?: readonly GitHostConfiguration[];
  sharedRepositoryRoots?: readonly string[];
  sharedSessionLimits?: import("../service/session.ts").SharedSessionLimits;
  aiRequests?: AiRequests;
  sharedAiRequestsFactory?: (
    root: Repository,
    projectId: string,
    principalId: string,
    authorize: () => boolean,
  ) => AiRequests;
}>;

/** 共有でHTTPとMCPを同じ待受へ接続する構成。 @trace ARCH-000012 */
export type CrddServerStartRequest = WorkbenchStartRequest &
  Readonly<{
    sharedAccessRoot: FilesystemStoreRoot;
    mcpPublicOrigin?: string;
    mcpOAuth?: EmbeddedMcpOAuthOptions;
  }>;

/** 起動済みWorkbenchのURLと所有Listenerを閉じる操作。 */
export type WorkbenchHandle = Readonly<{
  contract: "crdd/workbench/v1";
  baseUrl: string;
  publicUrl: string;
  healthUrl: string;
  close: () => Promise<void>;
}>;

/**
 * 主画面と起動が共有する接続形態の表示値。
 * @responsibility 単体と横断表示の既存区別だけを保持する。
 * @trace ARCH-000012
 * @shape repositoryまたはportfolio_available。
 * @invariant 認証・認可結果または内容公開のAuthorityとして使わない。
 * @boundary 起動Compositionと主画面投影。
 * @security 資格・Rootを含まない。
 * @compatibility Serverと同じ版のUIが読む。
 */
export type WorkbenchConnectionState = "repository" | "portfolio_available";

/**
 * 一つの起動中だけ共有する表示値と直前結果。
 * @responsibility 既存変数の読取り・更新時点を変えず、操作受付と表示の間で保持する。
 * @trace ARCH-000012
 * @shape 現在投影、単体操作結果、単体AI表示ID・Snapshot。
 * @invariant 保存・clone・汎用更新APIを追加せず、共有AI Sessionと混在しない。
 * @boundary Server内の実Consumerだけで共有する型。
 * @security 認証資格や許可済みRootを表示状態のAuthorityとして保持しない。
 * @compatibility 既存のメモリ内変数だけをまとめ、通信・永続Schemaを変更しない。
 */
export type WorkbenchPresentationState = {
  projectSurface: ProjectViewData | undefined;
  pendingRecordRefresh?: object;
  currentAiRequestId: string | null;
  aiRequestSnapshot: AiRequestSnapshot | null;
};

/**
 * Repository単体または同Host共有接続の公開表示値。
 * @responsibility 接続状態と非秘密の結果だけを表示する。
 * @trace ARCH-000012
 * @shape stateだけで構成する。
 * @input N/A: 型宣言である。
 * @returns N/A: 型宣言である。
 * @precondition 同Hostの直接接続をServerが構成している。
 * @postcondition 接続先URLや資格を含まない。
 * @effect N/A: 型宣言である。
 * @failure unavailableをavailableへ畳まない。
 * @invariant 接続Authorityを所有しない。
 * @boundary Workbench ServerとBrowser表示の境界。
 * @security 接続資格を含めない。
 * @compatibility Client Model revision 1内で使用する。
 * @concurrency N/A: 不変Snapshotである。
 */
type WorkbenchConnectionView = Readonly<{
  state: WorkbenchConnectionState;
}>;

/**
 * Workbenchの主画面用の概要応答。
 * @responsibility 概要固有の投影・用途限定Token・操作可否の形を所有する。
 * @trace ARCH-000012
 * @shape contract、view、actionToken、概要の投影と表示用能力。記録一覧とAI選定は別資源。
 * @invariant viewはmainで、正本やApplication関数を所有しない。
 * @boundary Workbench Node ServerとMain Browser ScreenのJSON境界。
 * @security Remote Bearer、verifier、Private Key、Host Pathおよび永続Authorityを含めない。
 * @compatibility contract `crdd/workbench/view/v1`のmain variantである。
 */
export type MainViewResponse = Readonly<{
  contract: "crdd/workbench/view/v1";
  view: "main";
  actionToken: string;
  projectData: ProjectViewData;
  portfolioAvailable: boolean;
  connection: WorkbenchConnectionView;
  selectedRepositoryId: string | null;
  recordActionsConfigured: boolean;
  repositoryActions: readonly RepositoryActionRequest["operation"][];
  workspaceAccess?: "read" | "write" | "unavailable";
  aiSelectionCatalog: AiSelectionView["catalog"] | null;
  aiSelectionManagement: Readonly<{
    allowed: boolean;
  }>;
  aiRequest: Readonly<{
    configured: boolean;
    additionalHosts: readonly string[] | null;
    snapshot: AiRequestSnapshot | null;
    notice: string | null;
  }>;
}>;

/**
 * Workbench Browserが描画できる全View ModelのUnion。
 * @responsibility view discriminantと対応する表示Modelの閉集合を定義する。
 * @trace ARCH-000012
 * @shape access、main、project-detail、record-detailおよびartifactの判別可能Unionである。
 * @invariant 全variantが同じcontract revisionを使用する。
 * @boundary JSON Runtime InspectorとWorkbenchAppの判別境界。
 * @security 未知viewをUnionへ受理しない。
 * @compatibility contract `crdd/workbench/view/v1`に固定する。
 */
export type ViewResponse =
  | ArtifactViewResponse
  | AccessViewResponse
  | MainViewResponse
  | ProjectDetailResponse
  | RecordDetailResponse;
