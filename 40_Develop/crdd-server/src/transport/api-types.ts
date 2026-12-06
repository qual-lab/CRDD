/**
 * HTTPサーバーの起動・終了契約。
 * @responsibility 共有する構成・起動ハンドルと公開入力の形を所有する。
 * @trace ARCH-000012
 */

import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import type { PortfolioProjection } from "@qual-lab/crdd-document-model";
import type { AccessViewResponse } from "../service/access.ts";
import type { AiSelectionView } from "../service/configuration.ts";
import type { GitHostConfiguration } from "../service/git-host.ts";
import type { LoginProviderConfiguration } from "../service/login-providers.ts";
import type {
  ArtifactViewResponse,
  ProjectDetailResponse,
} from "../service/project-context.ts";
import type { RecordDetailResponse } from "../service/records.ts";
import type { RepositoryActionRequest } from "../service/repository.ts";
import type { EmbeddedMcpOAuthOptions } from "./mcp-types.ts";

export const SERVER_HEALTH_PATH = "/health";
export const SERVER_HEALTH_CONTRACT = "crdd/server/health/v1";

/** REST受付が返す固定エラーコード。下位の例外本文や処置結果とは別契約。 */
type ApiErrorCode =
  | "ai_selection_outcome_unconfirmed"
  | "ai_selection_request_rejected"
  | "ai_selection_state_changed"
  | "artifact_access_unavailable"
  | "artifact_input_invalid"
  | "artifact_unavailable"
  | "milestone_unavailable"
  | "execution_activity_unavailable"
  | "repository_files_unavailable"
  | "repository_action_outcome_unconfirmed"
  | "git_commit_identity_unavailable"
  | "git_host_link_required"
  | "request_body_capacity_unavailable"
  | "repository_action_rejected"
  | "execution_definition_unavailable"
  | "lock_contended"
  | "work_definition_not_found"
  | "work_attempt_not_found"
  | "work_attempt_not_cancellable"
  | "work_attempt_not_ready"
  | "work_definition_conflict"
  | "work_decision_conflict"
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
  | "publication_target_unavailable"
  | "resource_not_found"
  | "request_body_too_large"
  | "workspace_file_secret_detected"
  | "prepare_secret_detected"
  | "workspace_ignore_invalid_input"
  | "workspace_ignore_not_authorized"
  | "workspace_ignore_protected_path"
  | "workspace_ignore_secret_detected"
  | "workspace_ignore_unconfirmed"
  | "workspace_ignore_unmanaged"
  | "request_failed"
  | "request_rejected"
  | "session_unavailable"
  | "shared_session_capacity_reached"
  | "workspace_outcome_unconfirmed"
  | "workspace_conflict"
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

/** 単体Workbenchの起動先と操作可否。接続鍵や永続認可を含めない。 @trace ARCH-000012 */
export type SingleSessionResponse = Readonly<{
  mode: "single";
  repositoryId: string;
  actionToken: string;
  recordActionsConfigured: boolean;
  repositoryActions: readonly RepositoryActionRequest["operation"][];
}>;

/** リポジトリ別AI選定GETの投影。通信先の観測だけが不明ならnull。 @trace ARCH-000012 */
export type AiSelectionResourceResponse = AiSelectionView &
  Readonly<{
    additionalHosts: readonly string[] | null;
    canSave: boolean;
  }>;

/**
 * Browserが使う詳細表示と接続の型。
 * @responsibility view discriminantと対応する表示Modelの閉集合を定義する。
 * @trace ARCH-000012
 * @shape access、project-detail、record-detailおよびartifactの判別可能Unionである。
 * @invariant 全variantが同じcontract revisionを使用する。
 * @boundary JSON Runtime InspectorとWorkbenchAppの判別境界。
 * @security 未知viewをUnionへ受理しない。
 * @compatibility contract `crdd/workbench/view/v1`に固定する。
 */
export type ViewResponse =
  | ArtifactViewResponse
  | AccessViewResponse
  | ProjectDetailResponse
  | RecordDetailResponse;
