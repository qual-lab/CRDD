/**
 * ServerのHTTP接続、RESTの経路と公開応答を所有する。
 * @packageDocumentation
 * @responsibility 受付・認可・取消の順序を保ち、操作表と各機能の所有元へ接続する。
 * @trace ARCH-000009
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @boundary Node HTTPとExpress、要求別業務操作およびWorkBench静的配信。
 * @security 公開Originの検査より先に処置や本文受信を始めない。
 */

import {
  createServer,
  type IncomingMessage,
  type RequestListener,
  type Server,
  type ServerResponse,
} from "node:http";
import { isIP, type Socket } from "node:net";
import { waitForWorkTimer } from "@qual-lab/crdd-execution-model";
import {
  type AccessRole,
  type AccountAccessPrincipal,
  describeManagementPermissions,
  type FilesystemStoreRoot,
  type ManagementOperationOutcome,
  readCurrentAccess,
  readManagementState,
  readManagementUsersForDisplay,
} from "@qual-lab/crdd-access-management";
import { getModelCatalog } from "@qual-lab/crdd-ai-adapter";
import {
  type AiSelectionReadResult,
  type AiSelectionSaveResult,
  readNetworkPolicy,
  readRepositoryAiSelection,
} from "@qual-lab/crdd-configuration-model";
import {
  MILESTONE_ID,
  type PortfolioProjection,
  type ProjectOperationRecordKind,
  type RepositoryProjectContext,
  type TopicMeetingDocument,
  type TopicMeetingListQuery,
  type TopicMeetingRelation,
} from "@qual-lab/crdd-document-model";
import { recordIdPatterns } from "@qual-lab/crdd-document-model/record-identity";
import {
  type ChangesResult,
  getRepository,
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import express from "express";
import type { ConfiguredGitHosts } from "../git-host/configuration.ts";
import { readExecutionActivity } from "../service/activity.ts";
import {
  prepareWorkAttemptReply,
  type WorkAttemptRuns,
} from "../service/attempt.ts";
import { prepareWorkDefinitionReply } from "../service/definition.ts";
import { prepareWorkDecisionReply } from "../service/decision.ts";
import {
  type AiSelectionView,
  resolveAiSelectionAccess,
  updateAiSelection,
} from "../service/configuration.ts";
import {
  type ResolvedWorkAccess,
  evaluateWorkRequestPermission,
  observeLocalWorkAccess,
} from "../service/work-access.ts";
import {
  type ArtifactViewResponse,
  createPortfolioPage,
  observeSharedProjectPortfolio,
  type ProjectDetailResponse,
  type ProjectPageResponse,
  readArtifactMarkdown,
  readArtifactSelection,
  readAuthorizedOwnerArtifactCatalog,
  readLocalProjectPortfolio,
  summarizeProjectPortfolio,
} from "../service/project-context.ts";
import {
  createLocalRecordOperations,
  createSharedRecordOperations,
} from "../service/record-access.ts";
import {
  executePublicRepositoryAction,
  isWorkspaceFilePath,
  projectRepositoryActionResult,
  type RepositoryActionRequest,
  readSharedWorkspacePushAction,
  readWorkspaceCommitAction,
  readWorkspaceIndexAction,
} from "../service/repository.ts";
import {
  bindLocalMilestoneRepository,
  readRepositoryMilestones,
} from "../service/roadmap.ts";
import type { WorkspaceFileResult } from "../service/workspace.ts";
import {
  isWorkspaceDiffComparison,
  isWorkspaceDiffPath,
} from "../service/workspace-request.ts";
import {
  type AccessViewResponse,
  BrowserPrincipalRejected,
  executeManagementOperation,
  GitHostLinkRequired,
  issueUserInvitation,
  observeAuthorizedManifest,
  readSharedGitHostLink,
  registerSharedRepository,
  resolveSharedDevelopmentAccess,
  resolveSharedRepositories,
  type SharedAccessSession,
} from "../session/access.ts";
import type { ClientSessionAccess } from "../session/api-session.ts";
import type { LoginProviderConfiguration } from "../session/login-providers.ts";
import type { EmbeddedMcpOAuthOptions } from "../session/mcp-oauth.ts";
import { matchesSecret } from "../session/secret.ts";
import { managementSessionLifetimeSeconds } from "../session/session.ts";
import {
  activityReadOperation,
  aiSelectionOperations,
  artifactInputFailure,
  artifactOperations,
  healthContract,
  healthOperation,
  clientSessionOperations,
  executionHttpOperations,
  gitConnectionOperations,
  hasExecutionRequestBody,
  managementOperations,
  managementSessionOperations,
  milestoneFailures,
  milestoneOperations,
  projectContextOperations,
  readPageDefault,
  readRecordWrite,
  readWorkDecisionCommand,
  readWorkDecisionListQuery,
  recordListQueryKeys,
  requestBodyCapacityUnavailable,
  topicMeetingOperations,
  validReadPageLimit,
  workDecisionListFields,
  workspaceGitWriteOperations,
} from "./catalog.ts";
import {
  classifyAiSelectionFailure,
  classifyManagementWriteFailure,
  classifyRecordWriteFailure,
  classifyRepositoryActionFailure,
  projectWorkAttemptOutcome,
  projectWorkDecisionOutcome,
  projectWorkDefinitionOutcome,
  workContentionOutcome,
} from "./outcome.ts";
import {
  GIT_OBJECT_ID,
  parseUnambiguousJsonDocument,
  RESOURCE_ID,
  RESOURCE_ID_SOURCE,
  UUID,
  UUID_V4,
} from "./parse-json.ts";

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
  | "repository_manifest_missing"
  | "git_principal_unavailable"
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
  | "workspace_submodule_changed"
  | "workspace_submodule_fetch_required"
  | "workspace_submodule_invalid_input"
  | "workspace_submodule_not_authorized"
  | "workspace_submodule_secret_detected"
  | "workspace_submodule_unconfirmed"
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
  gitHosts?: ConfiguredGitHosts;
  sharedRepositoryRoots?: readonly string[];
  sharedSessionLimits?: import("../session/session.ts").SharedSessionLimits;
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
/**
 * Browserへ公開できる一件のTopic／Meeting本文とRelation。
 * @responsibility 本文とRelationを同一Record Identityで表示する。
 * @trace ARCH-000012
 * @shape kind、id、documentおよびrelationsで構成する。
 * @input N/A: 型宣言である。
 * @returns N/A: 型宣言である。
 * @precondition Serverで公開可能性を確定済みである。
 * @postcondition Browserは読取り表示値だけを受け取る。
 * @effect N/A: 型宣言である。
 * @failure N/A: 失敗はServer応答で表す。
 * @invariant Record正本を所有しない。
 * @boundary Project OperationとBrowser表示の境界。
 * @security Serverが許可した内容だけを含む。
 * @compatibility Client Model revision 1内で使用する。
 * @concurrency N/A: 不変Snapshotである。
 */
type RecordDocumentView = Readonly<{
  kind: ProjectOperationRecordKind;
  id: string;
  document: TopicMeetingDocument;
  relations: readonly TopicMeetingRelation[];
}>;
/**
 * Topic／MeetingのCanonical本文と許可済み処置を表示するRead Model。
 * @responsibility Record Detailと明示POSTに必要な用途限定値を運ぶ。
 * @trace ARCH-000012
 * @shape contract、view、repositoryIdおよびrecordで構成する。
 * @invariant viewはrecord-detailである。
 * @boundary Project Operation RecordとRecord Detail ScreenのJSON境界。
 * @security 操作可否は表示用であり、書込み時に改めて認可する。
 * @compatibility contract `crdd/workbench/view/v1`のrecord-detail variantである。
 */
type RecordDetailResponse = Readonly<{
  contract: "crdd/workbench/view/v1";
  view: "record-detail";
  repositoryId: string | null;
  operationRepositoryId: string;
  record: RecordDocumentView;
  recordActionsConfigured: boolean;
}>;

export type ServerViewResponse =
  | ArtifactViewResponse
  | AccessViewResponse
  | ProjectDetailResponse
  | RecordDetailResponse;

export type ReserveSharedBody = (userId: string) => (() => void) | undefined;

export type AsyncHttpHandler = (
  request: IncomingMessage,
  response: ServerResponse,
  signal: AbortSignal,
) => Promise<void>;

type HttpRoute<Method extends string, Path extends string> = readonly [
  Uppercase<Method>,
  Path,
];

type RegisteredHttpRoute<T> = T extends {
  method: infer Method extends string;
  path: infer Path extends string;
}
  ? HttpRoute<Method, Path>
  : never;

/** 画面から利用するHTTP経路。値の正本はExpressが参照する登録表。 */
export type WorkbenchHttpRoute =
  | RegisteredHttpRoute<
      | (typeof executionHttpOperations)[number]
      | (typeof workspaceGitWriteOperations)[number]
      | (typeof aiSelectionOperations)[keyof typeof aiSelectionOperations]
      | (typeof artifactOperations)[keyof typeof artifactOperations]
      | Exclude<
          (typeof clientSessionOperations)[keyof typeof clientSessionOperations],
          { head: false }
        >
      | (typeof managementSessionOperations)[keyof typeof managementSessionOperations]
      | (typeof managementOperations)[number]
      | (typeof topicMeetingOperations)[number]
      | Exclude<
          (typeof gitConnectionOperations)[keyof typeof gitConnectionOperations],
          { head: false }
        >
    >
  | HttpRoute<"GET", typeof activityReadOperation.path>
  | HttpRoute<
      "GET",
      (typeof milestoneOperations)[keyof typeof milestoneOperations]["path"]
    >
  | HttpRoute<
      "GET",
      (typeof projectContextOperations)[keyof typeof projectContextOperations]["path"]
    >;

/** 起動時に読み終えた固定のWorkbench配信物。 @trace ARCH-000012 */
type WorkbenchAssets = Readonly<{
  document: Buffer;
  stylesheet: Buffer;
  logo: Buffer;
  clientScript: Buffer;
}>;

/** 起動側へ渡すHTTP待受と、要求・終了の所有契約。 */
export interface ApiServer {
  readonly server: Server;
  handleRequest(handler: AsyncHttpHandler): RequestListener;
  drainRequests(): Promise<void>;
  close(): Promise<void>;
}

// HTTP受信上限は内部State容量と分離する。
const maximumSharedExecutionBytes = 4 * 1024 * 1024;

const maximumWorkspaceRegistrationBytes = 16 * 1024;

const definitionPatterns = executionHttpOperations.map((route) => ({
  ...route,
  pattern: resourcePathPattern(route.path),
}));

/** HTTPでのGit操作の選択はメソッドとリソースに固定する。 */
const repositoryWritePaths = workspaceGitWriteOperations.map((route) => ({
  ...route,
  pattern: resourcePathPattern(route.path),
}));

const CSS_PATH = "/workbench.css";

const LOGO_PATH = "/assets/crdd-brand-icon.jpg";

const CLIENT_ASSET_PATH = "/assets/workbench-client.js";

const workbenchPagePaths: readonly string[] = [
  "/",
  "/index.html",
  "/project",
  "/topic",
  "/meeting",
  "/change",
  "/owner-artifact",
];

const executionActivityPath = resourcePathPattern(activityReadOperation.path);

const aiSelectionPath = resourcePathPattern(aiSelectionOperations.read.path);

const projectDetailPath = resourcePathPattern(
  projectContextOperations.read.path,
);

const projectResourcePath = resourcePathPattern(
  projectContextOperations.project.path,
);

const changeArtifactPath = resourcePathPattern(artifactOperations.change.path);

const ownerArtifactPath = resourcePathPattern(artifactOperations.owner.path);

const milestonePaths = Object.values(milestoneOperations).map(
  ({ path, selection }) => ({
    match: resourcePathPattern(path),
    selection,
  }),
);

const topicMeetingPaths = topicMeetingOperations.map((route) => ({
  ...route,
  match: resourcePathPattern(route.path),
}));

const managementPatterns = managementOperations.map((resource) => ({
  resource,
  pattern: resourcePathPattern(resource.path),
}));

export const managementCookie = "crdd-management-session";

export function createApiError(
  error: ApiErrorResponse["error"],
  details?: object,
): ApiErrorResponse {
  return details === undefined ? { error } : { error, details };
}

export function resourcePathPattern(path: string) {
  return new RegExp(
    `^${path.replace(/:(\w+)/gu, `(?<$1>${RESOURCE_ID_SOURCE})`)}$`,
    "u",
  );
}

/** 共有の書込みを本文受信前に拒否した接続は再利用しない。 @trace ARCH-000012 */
export function closeRejectedSharedBody(
  incoming: IncomingMessage,
  response: ServerResponse,
) {
  const method = readRouteMethod(incoming.method);
  if (
    !incoming.complete &&
    (method === "POST" ||
      method === "PUT" ||
      method === "PATCH" ||
      method === "DELETE")
  )
    response.setHeader("Connection", "close");
}

/** 本文を持たない経路で、受信前にHTTPの本文フレーミングを検査する。 */
export function hasRequestBody(incoming: IncomingMessage): boolean {
  const length = incoming.headers["content-length"];
  return (
    incoming.headers["transfer-encoding"] !== undefined ||
    (length !== undefined && length !== "0")
  );
}

/** 共有Server一つの本文受付で、通信方式をまたいで本人単位の処理枠を共有する。 */
export function createSharedBodyAdmission(): ReserveSharedBody {
  const receivingByUser = new Map<string, number>();
  return (userId: string): (() => void) | undefined => {
    const count = receivingByUser.get(userId) ?? 0;
    if (count >= 2) return undefined;
    receivingByUser.set(userId, count + 1);
    return () => {
      const remaining = (receivingByUser.get(userId) ?? 1) - 1;
      if (remaining === 0) receivingByUser.delete(userId);
      else receivingByUser.set(userId, remaining);
    };
  };
}

/**
 * HTTP要求の取消・終了とHandler接続を構成する。
 * @responsibility HTTP接続と保留要求を追跡し、取消通知と実際の処理終了を分離する。
 * @trace ARCH-000012
 * @input N/A: 所有するServerと要求集合を新規構成する。
 * @returns 未listenのNode HTTP Server、Handler接続関数、その接続・要求をjoinする終了操作。
 * @precondition Handlerは要求ごとの認証・入力検査をEffect前に行い、実処理の終了まで待つ。
 * @postcondition close成功後は所有Socketが閉じ、登録済み要求の処理がsettledしている。
 * @effect HTTP Serverを構成し、close時にはそのSocketだけを終了する。
 * @failure 要求例外は非秘密の固定500へ変換し、close失敗はjoin後に再送出する。
 * @invariant Signal発火を保存rollback・Provider終了・Owner closeの証明にしない。
 * @boundary Node HTTP・Express・既存Workbench要求処理。
 * @security Body解析・静的配信・信頼Proxy・Session保存を追加しない。未送信時だけ共通保護Headerを設定し、切断・取消済み要求へ失敗応答を送らない。
 * @concurrency 要求専用Controllerを使い、接続終了後も全保留処理をjoinして監視を解除する。
 */
export function createApiServer(): ApiServer {
  const connections = new Set<Socket>();
  const pendingRequests = new Set<Promise<void>>();
  const controllers = new Set<AbortController>();
  let closing = false;
  const server = createServer();
  /**
   * 操作別Handlerを当該HTTP Ownerの取消・joinへ接続する。
   * @responsibility 要求前段と操作本体のPromiseを同じ保留集合へ一回だけ登録する。
   * @trace ARCH-000012
   * @input 未読の要求・応答・要求専用Signalを受ける非同期Handler。
   * @returns Expressへ直接登録できるNode HTTP要求Listener。
   * @precondition Handlerは前段から実処理の終了まで一つのPromiseで待つ。
   * @postcondition 完了・例外・取消後に保留登録と当該要求の監視を解除する。
   * @effect 要求専用Controllerと監視を構成し、同じ処理のPromiseだけを追跡する。
   * @failure 同期throwと非同期拒否を固定500へ変換し、取消・切断済みの応答は抑止する。
   * @invariant 応答終了からOwner終了を推定せず、Handlerのsettlementを待つ。
   * @boundary Expressの要求ListenerとWorkbench非同期処理。
   * @security 資格・URL・自由なError本文を記録せず、別要求の取消へ触れない。
   * @concurrency 各要求で一回生成し、Listenerを使う複数要求のControllerを混在させない。
   */
  const handleRequest =
    (handler: AsyncHttpHandler): RequestListener =>
    (incoming, response) => {
      if (closing) {
        incoming.destroy();
        return;
      }
      const controller = new AbortController();
      controllers.add(controller);
      /**
       * 未完了の要求Stream終了を当該要求の取消へ結合する。
       * @responsibility 当該要求だけへ中断を通知する。
       * @trace ARCH-000012
       * @input N/A: 所有IncomingMessageのaborted通知。
       * @returns N/A: 所有Controllerを更新する。
       * @precondition 要求専用Controllerを生成済みである。
       * @postcondition 待機後に同じSignalで取消を観測できる。
       * @effect 当該要求のSignalをabortする。
       * @failure N/A: AbortControllerの同期通知だけ。
       * @invariant 通知からEffect取消や処理終了を推定しない。
       * @boundary HTTP要求Streamと要求Handler。
       * @security 他要求の資格や状態を変更しない。
       * @concurrency 重複通知は冪等、要求settlement後に監視を解除する。
       */
      const requestAborted = () => controller.abort();
      /**
       * 応答未完了の接続終了だけを要求取消へ結合する。
       * @responsibility 正常な応答終了と途中切断を区別する。
       * @trace ARCH-000012
       * @input N/A: 所有ServerResponseのclose通知。
       * @returns N/A: 必要時だけControllerを更新する。
       * @precondition Responseと要求Controllerを一対一で保持する。
       * @postcondition 完了済み応答では取消を発行しない。
       * @effect 未完了の場合だけ要求Signalをabortする。
       * @failure N/A: 同期状態確認だけ。
       * @invariant 切断を保存rollback完了へ変換しない。
       * @boundary HTTP応答と当該要求の処理。
       * @security 別要求や別Ownerへ取消を発行しない。
       * @concurrency 要求settlement後に監視を解除する。
       */
      const responseClosed = () => {
        if (!response.writableFinished) controller.abort();
      };
      incoming.once("aborted", requestAborted);
      response.once("close", responseClosed);
      const pending = (async () => {
        await handler(incoming, response, controller.signal);
      })().catch(() => {
        if (
          !response.destroyed &&
          !response.writableEnded &&
          !controller.signal.aborted
        ) {
          if (response.headersSent) {
            response.destroy();
            return;
          }
          const pathname = URL.parse(
            incoming.url ?? "/",
            "http://127.0.0.1",
          )?.pathname;
          if (pathname && isApiPath(pathname)) {
            createJsonReply(response, { head: incoming.method === "HEAD" })(
              500,
              { error: "request_failed" },
            );
            return;
          }
          setResponseHeaders(response);
          response.statusCode = 500;
          response.end("workbench_request_failed\n");
        }
      });
      pendingRequests.add(pending);
      void pending.finally(() => {
        pendingRequests.delete(pending);
        controllers.delete(controller);
        incoming.removeListener("aborted", requestAborted);
        response.removeListener("close", responseClosed);
      });
    };
  server.on("connection", (socket) => {
    if (closing) {
      socket.destroy();
      return;
    }
    connections.add(socket);
    socket.once("close", () => connections.delete(socket));
  });
  const drainRequests = async () => {
    const pending = [...pendingRequests];
    const activeConnections = [...connections];
    for (const controller of controllers) controller.abort();
    // 本文の残りを送らない相手がいても、既存の処理の終了待ちを閉じられるようにする。
    // Listenerは残すので、呼出し側が停止中も許す /health は再接続で取得できる。
    for (const connection of activeConnections) connection.destroy();
    await Promise.allSettled(pending);
  };
  return Object.freeze({
    server,
    handleRequest,
    drainRequests,
    /**
     * 所有接続を閉じてから保留要求の終了を待つ。
     * @responsibility Listener停止と要求joinを同じHTTP Ownerの終了へ結合する。
     * @trace ARCH-000012
     * @input N/A: 生成したServer・Socket・保留要求集合だけを使用する。
     * @returns 全登録要求のsettlement確認後に完了するPromise。
     * @precondition 起動Ownerが新規受付の終了を指示する。
     * @postcondition 正常完了ではListener・Socketが閉じ、保留要求がsettledする。
     * @effect 所有Serverとその接続だけを終了する。
     * @failure Listener close失敗は保留要求join後に再送出する。
     * @invariant 下位AI OwnerのcloseとEffect確定は上位Ownerが別に確認する。
     * @boundary HTTP基盤と起動Ownerの終了契約。
     * @security 他Listener・Docker・Repositoryを操作しない。
     * @concurrency 公開Workbench Handleが一つの終了Promiseへ直列化する。
     */
    close: async () => {
      closing = true;
      let primaryFailure: unknown = null;
      const drained = drainRequests();
      try {
        await new Promise<void>((resolve, reject) => {
          server.close((error) =>
            error === undefined ? resolve() : reject(error),
          );
        });
      } catch (error) {
        primaryFailure = error;
      }
      await drained;
      if (primaryFailure !== null) throw primaryFailure;
    },
  });
}

/**
 * 共有配置の公開Origin境界をraw Headerから確認する。
 * @responsibility Host・転送案内・Originの重複と不一致を資格・Body観測前に拒否する。
 * @trace ARCH-000012
 * @input 当該HTTP要求と、起動時に検査した公開Originまたは単体配置null。
 * @returns 現行の配置Header条件を満たす場合だけtrue。
 * @precondition publicOriginは既存構成Readerで検査済みである。
 * @postcondition 正規化で重複Headerを消さず、POSTではOriginの一致を必須にする。
 * @effect N/A: 要求Headerの同期検査だけ。
 * @failure 不一致・重複・欠測をfalseで返し、認証不成立と混同しない。
 * @invariant trueを利用者認証・内容認可・実TLS終端の証明へ変換しない。
 * @boundary 公開Origin配置案内とHTTP前段。
 * @security Body・資格保存・Domain Ownerを観測せず、raw Headerを照合する。
 * @concurrency 当該要求の同期入力だけを使用する。
 */
export function validatePublicOriginRequest(
  incoming: IncomingMessage,
  publicOrigin: URL | null,
): boolean {
  if (publicOrigin === null) return true;
  return (
    matchesPublicDeploymentHeaders(incoming, publicOrigin) &&
    matchesRequestOrigin(
      incoming,
      publicOrigin.origin,
      incoming.method === "POST" ? "required" : "optional",
    )
  );
}

/** 公開配置のHostと転送情報だけを照合し、Originの方針・拒否応答は各入口へ残す。 */
export function matchesPublicDeploymentHeaders(
  incoming: IncomingMessage,
  publicOrigin: URL,
): boolean {
  const proto = incoming.headersDistinct["x-forwarded-proto"];
  const host = incoming.headersDistinct["x-forwarded-host"];
  return (
    matchesRequestHost(incoming, publicOrigin.host) &&
    proto?.length === 1 &&
    proto[0] === "https" &&
    host?.length === 1 &&
    host[0] === publicOrigin.host
  );
}

/**
 * Workbench Responseへ共通Security Headerを付ける。
 *
 * @responsibility localhost ResponseのCache、MIME解釈、Frame埋込みおよびReferrerを制約する。
 * @trace ARCH-000012
 * @input responseに未送信のHTTP Responseを受け取る。
 * @returns N/A: Responseを直接更新するため戻り値を持たない。
 * @precondition Headerがまだ送信されていない。
 * @postcondition 共通Security Headerが設定される。
 * @effect HTTP Response Headerを変更する。
 * @failure N/A: Nodeの同期Header設定だけを行う。
 * @invariant Credential、Host Pathおよび内部実装情報を追加しない。
 * @boundary Workbench ServerとBrowserのHTTP境界。
 * @security CSP、nosniff、deny frame、no-referrerおよびno-storeを設定する。
 * @concurrency RequestごとのResponseだけを変更する。
 */
export function setResponseHeaders(response: ServerResponse): void {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; frame-ancestors 'none'",
  );
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
}

/**
 * 完成済みHTTP応答を、既存の保護Headerと正しいバイト数で返す。
 * @responsibility HEADでも本文の長さを保ち、本文自体は送らない。
 * @trace ARCH-000012
 * @boundary 応答の認可・取消は呼出し元が確定してから送る。
 */
export function sendResponseBody(
  response: ServerResponse,
  contentType: string,
  body: string | Buffer,
  head = false,
  status = 200,
): void {
  setResponseHeaders(response);
  response.statusCode = status;
  response.setHeader("Content-Type", contentType);
  response.setHeader("Content-Length", Buffer.byteLength(body));
  response.end(head ? undefined : body);
}

/** JSONの送信だけを担当する。要求の認可とHEADの選択は呼出し側に残す。 */
export function createJsonReply(
  response: ServerResponse,
  options: Readonly<{ signal?: AbortSignal; head?: boolean }> = {},
) {
  return (status: number, value: unknown): void => {
    if (options.signal && (options.signal.aborted || response.destroyed))
      return;
    sendResponseBody(
      response,
      "application/json; charset=utf-8",
      JSON.stringify(value),
      options.head,
      status,
    );
  };
}

/** 受付で確定したHostに対して、単一のHostヘッダーだけを受け付ける。 */
export function matchesRequestHost(
  incoming: IncomingMessage,
  expected: string,
): boolean {
  return (
    incoming.headersDistinct.host?.length === 1 &&
    incoming.headers.host === expected
  );
}

/** 省略を明示的に許した経路でも、Originがあれば単一の同一Originに限る。 */
export function matchesRequestOrigin(
  incoming: IncomingMessage,
  expected: string,
  presence: "required" | "optional" = "required",
): boolean {
  const origins = incoming.headersDistinct.origin;
  return origins === undefined
    ? presence === "optional"
    : origins.length === 1 && origins[0] === expected;
}

/** 操作トークンの重複を拒否し、単一の値を既存の秘密値比較に渡す。 */
export function matchesActionToken(
  incoming: IncomingMessage,
  expected: string,
): boolean {
  const tokens = incoming.headersDistinct["x-crdd-action-token"];
  return tokens?.length === 1 && matchesSecret(tokens[0], expected);
}

/** 重複したContent-Typeを拒否し、媒体型の前後のHTTP空白を除いて比較する。 @trace ARCH-000012 */
export function hasContentType(
  incoming: IncomingMessage,
  expected: "application/json" | "application/x-www-form-urlencoded",
): boolean {
  const values = incoming.headersDistinct["content-type"];
  return (
    values?.length === 1 &&
    values[0]?.split(";", 1)[0]?.replace(/^[ \t]+|[ \t]+$/gu, "") === expected
  );
}

/**
 * Workbench操作Formを上限付きで読取る。
 *
 * @responsibility localhost HTTP Bodyを固定上限内のURL encoded Formへ変換し、過大入力を拒否する。
 * @trace ARCH-000012
 * @input incomingに未読のHTTP Request、maxBytesに用途別の固定上限を受け取る。
 * @returns URLSearchParamsを返すPromiseを返す。
 * @precondition Content-Typeはapplication/x-www-form-urlencodedである。
 * @postcondition Body全体が指定上限（通常16KiB）以下の場合だけ解析済みFormを返す。
 * @effect Request streamを終端まで消費する。
 * @failure 過大Body、Stream失敗または不正Content-TypeをErrorで拒否する。
 * @invariant 部分BodyからRepository Effectを開始しない。
 * @boundary Browser HTTP RequestとWorkbench Application入力の境界。
 * @security 入力上限を固定し、Multipart、JSONおよび任意Binaryを受け付けない。
 * @concurrency RequestごとのStreamだけを所有する。
 */
export async function readActionForm(
  incoming: IncomingMessage,
  maxBytes = 16 * 1_024,
): Promise<URLSearchParams> {
  if (!hasContentType(incoming, "application/x-www-form-urlencoded"))
    throw new Error("workbench_action_content_type_invalid");
  return new URLSearchParams(
    (await readRequestBody(incoming, maxBytes)).toString("utf8"),
  );
}

/** 指定した上限までの要求本文を、解析せず一回だけ捕捉する。 */
export class RequestBodyTooLarge extends Error {
  constructor() {
    super("workbench_action_body_too_large");
  }
}

export class SharedBodyAdmissionUnavailable extends Error {}

/** 上限超過で読取りを打ち切った接続は次の要求へ再利用しない。 */
export function requestFailureStatus(
  error: unknown,
  response: ServerResponse,
): 400 | 413 {
  if (!(error instanceof RequestBodyTooLarge)) return 400;
  response.setHeader("Connection", "close");
  return 413;
}

/** HEADは照会ルート選定だけGETと同じにし、生のRequestは変更しない。 */
export function readRouteMethod(method: string | undefined) {
  return method === "HEAD" ? "GET" : method;
}

/** RESTのパスを画面、静的資産、MCPと区別する。 @trace ARCH-000012 */
export function isApiPath(pathname: string) {
  return pathname === "/api" || pathname.startsWith("/api/");
}

async function readRequestBody(
  incoming: IncomingMessage,
  maxBytes: number,
): Promise<Buffer> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0)
    throw new Error("workbench_action_body_limit_invalid");
  const declaredLength = incoming.headers["content-length"];
  if (declaredLength !== undefined && Number(declaredLength) > maxBytes)
    throw new RequestBodyTooLarge();
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of incoming.iterator({ destroyOnReturn: false })) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.byteLength;
    if (size > maxBytes) throw new RequestBodyTooLarge();
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

/** 前段確認済みのJSON本文を、指定の上限と既存の厳密な構文条件で一度だけ読む。 */
export async function readJsonRequestBody(
  incoming: IncomingMessage,
  maxBytes: number,
) {
  const bytes = await readRequestBody(incoming, maxBytes);
  return parseUnambiguousJsonDocument(
    new TextDecoder("utf-8", { fatal: true }).decode(bytes),
  );
}

/** 確認済みの本人の枠を本文の解析が終わるまでだけ保持する。 */
export async function readAdmittedJsonRequestBody(
  incoming: IncomingMessage,
  maxBytes: number,
  userId: string | undefined,
  reserve: ReserveSharedBody,
) {
  const release = userId === undefined ? undefined : reserve(userId);
  if (userId !== undefined && !release)
    throw new SharedBodyAdmissionUnavailable();
  try {
    return await readJsonRequestBody(incoming, maxBytes);
  } finally {
    release?.();
  }
}

function replyWorkFailure(
  response: ServerResponse,
  reply: ReturnType<typeof createJsonReply>,
  http: {
    readonly status: number;
    readonly error: Parameters<typeof createApiError>[0];
    readonly details?: object;
    readonly retryAfterSeconds?: number;
  },
) {
  if (http.retryAfterSeconds !== undefined)
    response.setHeader("Retry-After", String(http.retryAfterSeconds));
  return reply(http.status, createApiError(http.error, http.details));
}

function replyWorkspaceFile(
  reply: ReturnType<typeof createJsonReply>,
  result: WorkspaceFileResult,
) {
  if (result.status === "available") return reply(200, result.value);
  if (result.status === "missing")
    return reply(404, createApiError("resource_not_found"));
  if (result.reason === "workspace_file_secret_detected")
    return reply(403, createApiError(result.reason));
  return reply(503, createApiError("workspace_unavailable"));
}

/**
 * 定義照会又は明示保存を同じDomain操作へ一度だけ配送する。
 * @responsibility 保存不明を無保存へ変換せず、既知結果と現在公開認可を分ける。
 * @trace ARCH-000012
 * @input メソッドとパスで指定された対象、同一オリジンのJSON、現在の接続資格。
 * @returns 当該応答又は開始済み同期保存の終了まで待機する。
 * @precondition 起動時に確定したリポジトリまたは共有の管理領域を使う。
 * @postcondition 定義操作だけを許し、受付・承認・実行は発行しない。
 * @effect 明示した変更操作だけが既存Domain Writerで保存する。
 * @failure 閉入力400、認可やオリジン403、形式415、処置後の結果搬送不能503。再送しない。
 * @invariant Domain自身の検査・CAS・対象Hashを省略しない。
 * @boundary WorkbenchとCore定義のOwner。
 * @security Host Path・Error本文・Credentialを公開しない。
 * @concurrency 要求内認可だけを保持し、待機後に再確認する。
 */
export function createExecutionDefinitionHandler({
  getOrigin,
  capability,
  accessRoot,
  readSharedSession,
  reserveSharedBody = createSharedBodyAdmission(),
  workAttemptRuns,
  actionToken,
}: Readonly<{
  getOrigin: () => URL | null;
  capability: Repository;
  accessRoot: FilesystemStoreRoot | undefined;
  reserveSharedBody?: ReturnType<typeof createSharedBodyAdmission>;
  workAttemptRuns?: WorkAttemptRuns;
  actionToken?: string;
  readSharedSession:
    | ((request: IncomingMessage) => SharedAccessSession | null)
    | undefined;
}>) {
  return async (
    incoming: IncomingMessage,
    response: ServerResponse,
    signal: AbortSignal,
  ) => {
    const send = createJsonReply(response, {
      head: incoming.method === "HEAD",
      signal,
    });
    const reply: typeof send = (status, payload) => {
      if (accessRoot && status >= 400)
        closeRejectedSharedBody(incoming, response);
      return send(status, payload);
    };
    const listenerIsCurrent = () =>
      workAttemptRuns?.isListenerCurrent?.() ?? true;
    const alive = () =>
      !signal.aborted && !response.destroyed && listenerIsCurrent();
    if (!alive()) return;
    const origin = getOrigin();
    if (!origin)
      return reply(503, createApiError("execution_definition_unavailable"));
    if (
      !matchesRequestHost(incoming, origin.host) ||
      !matchesRequestOrigin(incoming, origin.origin, "optional")
    )
      return reply(403, createApiError("request_rejected"));
    const url = new URL(incoming.url ?? "/", origin);
    const route = definitionPatterns.find(
      ({ method, pattern }) =>
        readRouteMethod(incoming.method)?.toLowerCase() === method &&
        pattern.test(url.pathname),
    );
    const ids = route?.pattern.exec(url.pathname)?.groups;
    if (!route || !ids?.repositoryId)
      return reply(400, createApiError("invalid_request"));
    const { repositoryId } = ids;
    const write = route.method !== "get";
    const bodyless = write && !hasExecutionRequestBody(route);
    const hosted = accessRoot ? readSharedSession?.(incoming) : null;
    if (accessRoot && !hosted)
      return reply(401, createApiError("login_required"));
    const scope =
      accessRoot && hosted
        ? ({ kind: "shared", root: accessRoot, session: hosted } as const)
        : ({ kind: "local", repository: capability } as const);
    const activeAttempt =
      route.operation === "cancel" && ids.taskId && ids.attemptId
        ? workAttemptRuns?.capture(repositoryId, {
            taskId: ids.taskId,
            attemptId: ids.attemptId,
          })
        : null;
    let access: ResolvedWorkAccess | null = null;
    let input: Record<string, unknown>;
    if (write) {
      if (!matchesRequestOrigin(incoming, origin.origin))
        return reply(403, createApiError("request_rejected"));
      if (
        route.resource === "decision" &&
        (!actionToken || !matchesActionToken(incoming, actionToken))
      )
        return reply(403, createApiError("request_rejected"));
      if (url.search) return reply(400, createApiError("invalid_request"));
      if (!bodyless && !hasContentType(incoming, "application/json"))
        return reply(415, createApiError("invalid_content_type"));
      const release =
        hosted && !bodyless
          ? reserveSharedBody(hosted.principal.userId)
          : undefined;
      if (hosted && !bodyless && !release) {
        response.setHeader("Connection", "close");
        return reply(503, createApiError(requestBodyCapacityUnavailable));
      }
      try {
        try {
          const observed = await evaluateWorkRequestPermission(
            scope,
            repositoryId,
            true,
            signal,
            undefined,
            listenerIsCurrent,
          );
          if (!alive()) return;
          if (observed.status === "unavailable")
            return reply(
              503,
              createApiError("execution_definition_unavailable"),
            );
          if (observed.status === "ready") access = observed.access;
          if (!access?.authorizeWorkWrite())
            return reply(
              403,
              createApiError(
                (observed.status === "denied" && observed.reason) ||
                  "execution_definition_unavailable",
              ),
            );
        } catch (error) {
          if (!alive()) return;
          if (error instanceof GitHostLinkRequired) {
            closeRejectedSharedBody(incoming, response);
            return reply(403, createApiError(error.reason));
          }
          return reply(503, createApiError("execution_definition_unavailable"));
        }
        if (bodyless) {
          if (hasRequestBody(incoming)) {
            closeRejectedSharedBody(incoming, response);
            return reply(400, createApiError("invalid_request"));
          }
          input = {};
        } else {
          const body = await readJsonRequestBody(
            incoming,
            route.operation === "createWorkspace" ||
              route.operation === "updateWorkspace" ||
              route.operation === "addWorkspaceIgnore" ||
              route.operation === "removeWorkspaceIgnore" ||
              route.operation === "expandWorkspaceSubmodule"
              ? maximumWorkspaceRegistrationBytes
              : maximumSharedExecutionBytes,
          );
          if (!body || typeof body !== "object" || Array.isArray(body))
            return reply(400, createApiError("invalid_request"));
          input = { ...body };
        }
      } catch (error) {
        if (alive()) {
          if (error instanceof RequestBodyTooLarge) {
            response.setHeader("Connection", "close");
            return reply(413, createApiError("request_body_too_large"));
          }
          reply(400, createApiError("invalid_request"));
        }
        return;
      } finally {
        release?.();
      }
    } else {
      if (
        [...url.searchParams.keys()].some(
          (name) =>
            (route.operation === "list"
              ? name !== "limit" &&
                name !== "cursor" &&
                (name !== "milestoneId" || route.resource === "workspace")
              : route.operation === "listDecisions"
                ? !Object.hasOwn(workDecisionListFields, name)
                : route.operation === "registeredWorkspaceDiff"
                  ? name !== "path" && name !== "comparison"
                  : route.operation === "registeredWorkspaceFile" ||
                      route.operation === "checkWorkspaceIgnore"
                    ? name !== "path"
                    : route.operation === "registeredWorkspaceTree"
                      ? name !== "directory" &&
                        name !== "cursor" &&
                        name !== "ignored"
                      : true) || url.searchParams.getAll(name).length !== 1,
        )
      )
        return reply(400, createApiError("invalid_request"));
      input = Object.fromEntries(url.searchParams);
    }
    let dispatched = false;
    try {
      const requestedDiff =
        route.operation === "registeredWorkspaceDiff" &&
        isWorkspaceDiffComparison(input.comparison) &&
        isWorkspaceDiffPath(input.path, input.comparison)
          ? ({
              kind: "diff",
              comparison: input.comparison,
              path: input.path,
            } as const)
          : null;
      if (route.operation === "registeredWorkspaceDiff" && !requestedDiff)
        return reply(400, createApiError("invalid_request"));
      const requestedFile =
        route.operation === "registeredWorkspaceFile" &&
        isWorkspaceFilePath(input.path)
          ? ({ kind: "file", path: input.path } as const)
          : null;
      if (route.operation === "registeredWorkspaceFile" && !requestedFile)
        return reply(400, createApiError("invalid_request"));
      if (
        route.operation === "registeredWorkspaceTree" &&
        input.ignored !== undefined &&
        input.ignored !== "true" &&
        input.ignored !== "false"
      )
        return reply(400, createApiError("invalid_request"));
      if (!write) {
        dispatched = scope.kind === "shared";
        const observed = await evaluateWorkRequestPermission(
          scope,
          repositoryId,
          false,
          signal,
          undefined,
          listenerIsCurrent,
        );
        if (observed.status === "unavailable")
          return reply(503, createApiError("execution_definition_unavailable"));
        if (observed.status === "ready") access = observed.access;
        else if (observed.reason)
          return reply(403, createApiError(observed.reason));
      }
      if (!alive()) return;
      if (!access)
        return reply(403, createApiError("execution_definition_unavailable"));
      {
        const id = route.resource === "task" ? ids.taskId : ids.objectiveId;
        // 定義の部分更新はtitleだけ・definitionだけ・両方を同じWriterで検査する。
        if (route.operation === "create" && Object.hasOwn(input, "kind"))
          return reply(400, createApiError("invalid_request"));
        const authorized = write
          ? access.authorizeWorkWrite
          : access.authorizeWorkRead;
        if (
          route.resource !== "attempt" &&
          route.operation !== "list" &&
          !authorized()
        )
          return reply(403, createApiError("request_rejected"));
        if (
          route.operation === "listWorkspaceIgnores" ||
          route.operation === "checkWorkspaceIgnore" ||
          route.operation === "addWorkspaceIgnore" ||
          route.operation === "removeWorkspaceIgnore"
        ) {
          const request =
            route.operation === "listWorkspaceIgnores"
              ? ({ kind: "list" } as const)
              : route.operation === "checkWorkspaceIgnore"
                ? typeof input.path === "string"
                  ? ({ kind: "check", path: input.path } as const)
                  : null
                : Object.keys(input).length === 1 &&
                    typeof input.pattern === "string"
                  ? ({
                      kind:
                        route.operation === "addWorkspaceIgnore"
                          ? "add"
                          : "remove",
                      pattern: input.pattern,
                    } as const)
                  : null;
          if (!ids.workspaceId || !request)
            return reply(400, createApiError("invalid_request"));
          dispatched = true;
          const { executeRegisteredWorkspaceIgnore } = await import(
            "../service/workspace.ts"
          );
          if (!alive()) return;
          const result = executeRegisteredWorkspaceIgnore(
            access,
            ids.workspaceId,
            request,
          );
          if (!alive()) return;
          if (result.status === "available" || result.status === "completed")
            return reply(200, result);
          if (result.status === "missing")
            return reply(404, createApiError("resource_not_found"));
          if (result.reason === "lock_contended")
            return replyWorkFailure(
              response,
              reply,
              workContentionOutcome.http,
            );
          if (result.reason === "workspace_busy")
            return reply(409, createApiError("workspace_conflict", result));
          const status =
            result.reason === "workspace_ignore_invalid_input"
              ? 400
              : result.reason === "workspace_ignore_protected_path" ||
                  result.reason === "workspace_ignore_secret_detected" ||
                  result.reason === "workspace_ignore_not_authorized"
                ? 403
                : result.reason === "workspace_ignore_unmanaged"
                  ? 409
                  : 503;
          return reply(status, createApiError(result.reason, result));
        }
        if (
          route.operation === "listWorkspaceSubmodules" ||
          route.operation === "expandWorkspaceSubmodule"
        ) {
          const request =
            route.operation === "listWorkspaceSubmodules"
              ? ({ kind: "list" } as const)
              : Object.keys(input).length === 1 &&
                  typeof input.path === "string"
                ? ({ kind: "expand", path: input.path } as const)
                : null;
          if (!ids.workspaceId || !request)
            return reply(400, createApiError("invalid_request"));
          dispatched = true;
          const { executeWorkspaceSubmodules } = await import(
            "../service/workspace.ts"
          );
          if (!alive()) return;
          const result = executeWorkspaceSubmodules(
            access,
            ids.workspaceId,
            request,
          );
          if (!alive()) return;
          if (result.status === "available" || result.status === "completed")
            return reply(200, result);
          if (result.status === "missing")
            return reply(404, createApiError("resource_not_found"));
          if (result.reason === "workspace_busy")
            return reply(409, createApiError("workspace_conflict", result));
          const status =
            result.reason === "workspace_submodule_invalid_input"
              ? 400
              : result.reason === "workspace_submodule_not_authorized" ||
                  result.reason === "workspace_submodule_secret_detected"
                ? 403
                : result.reason === "workspace_submodule_fetch_required" ||
                    result.reason === "workspace_submodule_changed"
                  ? 409
                  : 503;
          return reply(status, createApiError(result.reason, result));
        }
        if (route.resource === "decision") {
          const rawLimit = input.limit;
          if (
            rawLimit !== undefined &&
            (typeof rawLimit !== "string" || !/^\d{1,2}$/u.test(rawLimit))
          )
            return reply(400, createApiError("invalid_request"));
          const operation =
            route.operation === "listDecisions"
              ? (() => {
                  const query = readWorkDecisionListQuery({
                    ...input,
                    limit:
                      rawLimit === undefined ? undefined : Number(rawLimit),
                  });
                  return query ? ({ kind: "list", query } as const) : null;
                })()
              : route.operation === "readDecision"
                ? ids.decisionId && UUID_V4.test(ids.decisionId)
                  ? ({ kind: "read", id: ids.decisionId } as const)
                  : null
                : readWorkDecisionCommand(
                    route.operation,
                    ids.decisionId,
                    input,
                  );
          if (!operation) return reply(400, createApiError("invalid_request"));
          dispatched = true;
          const publish = await prepareWorkDecisionReply(
            scope,
            workAttemptRuns,
            repositoryId,
            access,
            operation,
          );
          if (!alive()) return;
          if (!authorized())
            return write
              ? reply(503, createApiError("execution_definition_unavailable"))
              : reply(403, createApiError("request_rejected"));
          const outcome = projectWorkDecisionOutcome(publish(), write);
          if (outcome.kind === "decision" && outcome.http.status === 201)
            response.setHeader(
              "Location",
              `/api/repositories/${encodeURIComponent(repositoryId)}/decisions/${outcome.value.id}`,
            );
          return outcome.kind === "failure"
            ? replyWorkFailure(response, reply, outcome.http)
            : reply(outcome.http.status, outcome.value);
        }
        if (route.operation === "mergeRegisteredWorkspace") {
          if (
            !ids.workspaceId ||
            Object.keys(input).length !== 1 ||
            typeof input.sourceCommit !== "string"
          )
            return reply(400, createApiError("invalid_request"));
          dispatched = true;
          const {
            executeWorkspaceRegistrationMutation,
            canPublishWorkspaceRegistrationResult,
          } = await import("../service/workspace.ts");
          if (!alive()) return;
          const result = executeWorkspaceRegistrationMutation(
            access,
            ids.workspaceId,
            { kind: "merge", sourceCommit: input.sourceCommit },
          );
          if (!alive()) return;
          if (!canPublishWorkspaceRegistrationResult(access, "write", result))
            return reply(503, createApiError("workspace_outcome_unconfirmed"));
          if (result.status === "blocked" && result.reason === "not_authorized")
            return reply(403, createApiError("request_rejected"));
          if (result.status === "unconfirmed")
            return reply(503, createApiError("workspace_outcome_unconfirmed"));
          if (result.status === "blocked") {
            if (
              result.reason === "invalid_input" ||
              result.reason === "commit_merge_input_invalid"
            )
              return reply(400, createApiError("invalid_request"));
            if (result.reason === "workspace_missing")
              return reply(404, createApiError("resource_not_found"));
            return reply(409, createApiError("workspace_conflict", result));
          }
          return reply(200, result);
        }
        if (
          route.operation === "workspaceDetails" ||
          route.operation === "registeredWorkspaceChanges" ||
          route.operation === "workspaceGitStatus" ||
          route.operation === "registeredWorkspaceTree" ||
          route.operation === "registeredWorkspaceFile" ||
          route.operation === "registeredWorkspaceDiff"
        ) {
          const workspaceId = ids.workspaceId;
          const request =
            route.operation === "workspaceDetails"
              ? ({ kind: "details" } as const)
              : route.operation === "registeredWorkspaceChanges"
                ? ({ kind: "changes" } as const)
                : route.operation === "workspaceGitStatus"
                  ? ({ kind: "status" } as const)
                  : route.operation === "registeredWorkspaceTree"
                    ? ({
                        kind: "tree",
                        ignored: input.ignored === "true",
                        directory:
                          typeof input.directory === "string"
                            ? input.directory
                            : "",
                        cursor:
                          typeof input.cursor === "string"
                            ? input.cursor
                            : undefined,
                      } as const)
                    : (requestedFile ?? requestedDiff);
          if (!workspaceId || !request)
            return reply(400, createApiError("invalid_request"));
          dispatched = true;
          const {
            readRegisteredWorkspace,
            canPublishWorkspaceRegistrationResult,
          } = await import("../service/workspace.ts");
          if (!alive()) return;
          const result = readRegisteredWorkspace(
            access,
            repositoryId,
            workspaceId,
            request,
          );
          if (!alive()) return;
          if (!canPublishWorkspaceRegistrationResult(access, "read", result))
            return reply(503, createApiError("workspace_unavailable"));
          if (result.status === "available") return reply(200, result.value);
          if (result.status === "missing")
            return reply(404, createApiError("resource_not_found"));
          if (result.reason === "invalid_input")
            return reply(400, createApiError("invalid_request"));
          if (result.reason === "not_authorized")
            return reply(403, createApiError("request_rejected"));
          if (result.reason === "workspace_file_secret_detected")
            return replyWorkspaceFile(reply, result);
          return reply(503, createApiError("workspace_unavailable", result));
        }
        if (
          route.operation === "createWorkspace" ||
          route.operation === "updateWorkspace" ||
          route.operation === "deleteWorkspace"
        ) {
          const create = route.operation === "createWorkspace";
          const workspaceId = create ? input.workspaceId : ids.workspaceId;
          if (typeof workspaceId !== "string")
            return reply(400, createApiError("invalid_request"));
          const fields = { ...input };
          if (create) delete fields.workspaceId;
          dispatched = true;
          const {
            executeWorkspaceRegistrationMutation,
            canPublishWorkspaceRegistrationResult,
          } = await import("../service/workspace.ts");
          if (!alive()) return;
          const result = executeWorkspaceRegistrationMutation(
            access,
            workspaceId,
            {
              kind: create
                ? "create"
                : route.operation === "updateWorkspace"
                  ? "update"
                  : "delete",
              fields,
            },
          );
          if (!alive()) return;
          if (!canPublishWorkspaceRegistrationResult(access, "write", result))
            return reply(503, createApiError("workspace_outcome_unconfirmed"));
          if (result.status === "blocked" && result.reason === "not_authorized")
            return reply(403, createApiError("request_rejected"));
          if (result.status === "created") return reply(201, result);
          if (result.status === "renamed" || result.status === "discarded")
            return reply(200, result);
          if (result.status === "unconfirmed")
            return reply(
              503,
              createApiError(
                "workspace_outcome_unconfirmed",
                result.workspaceId ? result : undefined,
              ),
            );
          if (result.status === "blocked") {
            switch (result.reason) {
              case "invalid_input":
                return reply(400, createApiError("invalid_request"));
              case "workspace_missing":
                return reply(404, createApiError("resource_not_found"));
              case "lock_contended":
                return replyWorkFailure(
                  response,
                  reply,
                  workContentionOutcome.http,
                );
              default:
                return reply(409, createApiError("workspace_conflict", result));
            }
          }
          return reply(503, createApiError("workspace_outcome_unconfirmed"));
        }
        if (route.operation === "list") {
          const limit = input.limit ?? "20";
          const cursor = input.cursor;
          const milestoneId = input.milestoneId;
          if (
            typeof limit !== "string" ||
            !/^[1-9][0-9]?$/u.test(limit) ||
            Number(limit) > 50 ||
            (cursor !== undefined &&
              (typeof cursor !== "string" ||
                (route.resource === "workspace"
                  ? cursor !== "direct" && !UUID.test(cursor)
                  : !RESOURCE_ID.test(cursor))))
          )
            return reply(400, createApiError("invalid_request"));
          dispatched = true;
          const publish = await prepareWorkDefinitionReply(
            access,
            {
              kind:
                route.resource === "workspace"
                  ? "listWorkspaces"
                  : route.resource === "task"
                    ? "listTasks"
                    : "list",
              limit: Number(limit),
              ...(typeof cursor === "string" && { cursor }),
              ...(typeof milestoneId === "string" && { milestoneId }),
            },
            repositoryId,
            workAttemptRuns,
          );
          if (!alive()) return;
          if (!authorized())
            return reply(
              503,
              createApiError("execution_definition_unavailable"),
            );
          const outcome = projectWorkDefinitionOutcome(publish());
          return outcome.kind === "failure"
            ? replyWorkFailure(response, reply, outcome.http)
            : reply(outcome.http.status, outcome.value);
        }
        if (route.resource === "attempt") {
          const start = route.operation === "start";
          const latest = route.operation === "latest";
          const objective = "objective" in route;
          const taskId = ids.taskId ?? "";
          if (
            (objective ? !ids.objectiveId : !taskId) ||
            (!objective && !start && !latest && !ids.attemptId)
          )
            return reply(400, createApiError("invalid_request"));
          const workspace =
            typeof input.workspaceId === "string" ? input.workspaceId : null;
          if (
            start
              ? Object.keys(input).length !== 1 ||
                workspace === null ||
                (workspace !== "direct" && !UUID.test(workspace))
              : Object.keys(input).length !== 0
          )
            return reply(400, createApiError("invalid_request"));
          dispatched = true;
          const publish = await prepareWorkAttemptReply(
            scope,
            workAttemptRuns,
            repositoryId,
            access,
            route.operation === "progress" ||
              route.operation === "pauseObjective" ||
              route.operation === "endObjective" ||
              route.operation === "resumeObjective"
              ? { kind: route.operation, objectiveId: ids.objectiveId ?? "" }
              : route.operation === "start"
                ? {
                    kind: "admit",
                    input: objective
                      ? {
                          kind: "objective",
                          objectiveId: ids.objectiveId ?? "",
                          workspaceId: workspace ?? "",
                        }
                      : { kind: "task", taskId, workspaceId: workspace ?? "" },
                  }
                : route.operation === "latest"
                  ? { kind: "latest", taskId }
                  : {
                      kind: route.operation,
                      taskId,
                      attemptId: ids.attemptId ?? "",
                    },
            signal,
            activeAttempt,
          );
          if (!alive()) return;
          const result = publish();
          if (result.kind === "cancelled") return;
          if (result.kind === "withheld")
            return reply(
              503,
              createApiError("execution_definition_unavailable"),
            );
          const outcome = projectWorkAttemptOutcome(
            result.value,
            objective
              ? "objective"
              : route.operation === "cancel"
                ? "cancel"
                : "task",
          );
          if (outcome.kind === "objective_accepted") {
            response.setHeader(
              "Location",
              `/api/repositories/${encodeURIComponent(repositoryId)}/objectives/${encodeURIComponent(ids.objectiveId ?? "")}/progress`,
            );
          } else if (outcome.kind === "attempt_accepted") {
            const { taskId, attemptId } = outcome.value;
            response.setHeader(
              "Location",
              `/api/repositories/${encodeURIComponent(repositoryId)}/tasks/${encodeURIComponent(taskId)}/attempts/${encodeURIComponent(attemptId)}`,
            );
          }
          if (outcome.kind === "failure")
            return replyWorkFailure(response, reply, outcome.http);
          return reply(outcome.http.status, outcome.value);
        }
        const operation =
          route.operation === "create"
            ? ({
                kind: "create",
                definition: { ...input, kind: route.resource },
              } as const)
            : id
              ? route.operation === "update"
                ? ({
                    kind: "update",
                    resource: route.resource,
                    id,
                    definition: input,
                  } as const)
                : ({
                    kind: route.operation === "delete" ? "delete" : "read",
                    resource: route.resource,
                    id,
                  } as const)
              : null;
        if (!operation) return reply(400, createApiError("invalid_request"));
        dispatched = true;
        const publish = await prepareWorkDefinitionReply(
          access,
          operation,
          repositoryId,
          workAttemptRuns,
        );
        if (!alive()) return;
        if (!authorized())
          return reply(503, createApiError("execution_definition_unavailable"));
        const outcome = projectWorkDefinitionOutcome(publish());
        if (outcome.kind === "failure")
          return replyWorkFailure(response, reply, outcome.http);
        if (outcome.kind === "created")
          response.setHeader(
            "Location",
            `${url.pathname}/${encodeURIComponent(outcome.value.id)}`,
          );
        return reply(outcome.http.status, outcome.value);
      }
    } catch (error) {
      if (alive() && error instanceof GitHostLinkRequired)
        return reply(403, createApiError(error.reason));
      if (alive())
        return reply(
          dispatched ? 503 : 403,
          createApiError(
            route.operation === "registeredWorkspaceDiff" && dispatched
              ? "workspace_unavailable"
              : "execution_definition_unavailable",
          ),
        );
    }
  };
}

function matchRepositoryWrite(method: string, path: string) {
  for (const route of repositoryWritePaths) {
    if (route.method.toUpperCase() !== method) continue;
    const groups = route.pattern.exec(path)?.groups;
    if (groups?.repositoryId)
      return {
        route,
        operation: route.operation,
        repositoryId: groups.repositoryId,
        workspaceId: groups.workspaceId,
      };
  }
  return null;
}

/** 共有認可の前段から通すGit書込み経路。 */
export function isRepositoryWritePath(method: string, path: string): boolean {
  return matchRepositoryWrite(method, path) !== null;
}

/** JSON本体からは各リソース固有の値だけを取り、URLの操作・IDを上書きさせない。 */
export function readRepositoryWrite(
  method: string,
  path: string,
  value: unknown,
  shared = false,
): Readonly<{ repositoryId: string; request: RepositoryActionRequest }> {
  const matched = matchRepositoryWrite(method, path);
  if (!matched || !value || typeof value !== "object" || Array.isArray(value))
    throw new Error("repository_action_input_invalid");
  const { operation, repositoryId, workspaceId } = matched;
  const { route } = matched;
  const fields = Object.keys(
    route.operation === "push_commit" && !shared
      ? route.localHttpBody
      : route.operation === "unprepare"
        ? route.query
        : route.body,
  );
  const body = value as Record<string, unknown>;
  if (Object.keys(body).length !== fields.length)
    throw new Error("repository_action_input_invalid");
  for (const field of fields) {
    if (!Object.hasOwn(body, field))
      throw new Error("repository_action_input_invalid");
    const fieldValue = body[field];
    if (
      field === "humanConfirmed"
        ? fieldValue !== true
        : typeof fieldValue !== "string"
    )
      throw new Error("repository_action_input_invalid");
  }
  let request: RepositoryActionRequest;
  if (operation === "prepare" || operation === "unprepare") {
    const selection = readWorkspaceIndexAction(
      operation,
      workspaceId,
      body.path,
    );
    if (!selection) throw new Error("repository_action_input_invalid");
    request = selection;
  } else if (operation === "create_commit") {
    const commit = readWorkspaceCommitAction(workspaceId, body.message);
    if (!commit) throw new Error("repository_action_input_invalid");
    request = commit;
  } else if (shared) {
    const push = readSharedWorkspacePushAction(
      workspaceId,
      body.revisionIdentity,
    );
    if (!push) throw new Error("repository_action_input_invalid");
    request = push;
  } else {
    const { destination, destinationIdentity, branch, revisionIdentity } = body;
    if (
      typeof workspaceId !== "string" ||
      (workspaceId !== "direct" && !UUID.test(workspaceId)) ||
      typeof revisionIdentity !== "string" ||
      !GIT_OBJECT_ID.test(revisionIdentity) ||
      typeof destinationIdentity !== "string" ||
      !/^[0-9a-f]{64}$/u.test(destinationIdentity) ||
      typeof destination !== "string" ||
      typeof branch !== "string" ||
      [destination, branch].some(
        (value) =>
          value.length === 0 ||
          value.length > 4096 ||
          value.startsWith("-") ||
          /[\u0000-\u0020\u007f]/u.test(value),
      )
    )
      throw new Error("repository_action_input_invalid");
    request = Object.freeze({
      operation,
      workspaceId,
      destination,
      destinationIdentity,
      branch,
      revisionIdentity,
      humanConfirmed: true,
    });
  }
  return { repositoryId, request };
}

/**
 * 当該要求のRepository操作を実行する。
 * @responsibility 共有のfresh認可と単体の現在Tree操作を区別し、公開前再確認と投影更新を維持する。
 * @trace ARCH-000009
 * @trace ARCH-000012
 * @input 当該HTTP要求、応答、Signal、検査済みURLとOrigin、既存Ownerと必要な表示状態。
 * @returns 応答と当該Owner処理の終了を待つPromise。
 * @precondition 公開Originと接続形態ごとの共通前段を実行済みであり、共有操作の現在認可は本処理で確認する。
 * @postcondition 処置の結果を返し、後続の表示用読取りの成否と混ぜない。
 * @effect Git処置を既存Version Controlへ一回配送する。概要や作業ツリー資源の読取りは行わない。
 * @failure 共有は配送前400／配送後503、単体は既存400を維持する。
 * @invariant 通信失敗を未処置やrollbackへ変換せず、自動再送しない。
 * @boundary Browser HTTPから既存専門Ownerへの直接接続。
 * @security 現在認可を省略せず、内部例外・資格・Rootを応答へ追加しない。
 * @concurrency 同じ要求の取消と終了待機を維持する。
 */
export async function handleRepositoryAction({
  incoming,
  response,
  requestSignal,
  requestUrl,
  origin,
  actionToken,
  sharedAccessRoot,
  readSharedSession,
  localRepositoryId,
  capability,
  reserveSharedBody = createSharedBodyAdmission(),
}: Readonly<{
  incoming: IncomingMessage;
  response: ServerResponse;
  requestSignal: AbortSignal;
  requestUrl: URL;
  origin: string | null;
  actionToken: string;
  sharedAccessRoot: FilesystemStoreRoot | undefined;
  readSharedSession:
    | ((request: IncomingMessage) => SharedAccessSession | null)
    | undefined;
  localRepositoryId: string | undefined;
  capability: Repository;
  reserveSharedBody?: ReserveSharedBody;
}>): Promise<void> {
  const reply = createJsonReply(response, { signal: requestSignal });
  let input: ReturnType<typeof readRepositoryWrite>;
  let admitted: Awaited<ReturnType<typeof resolveSharedDevelopmentAccess>> =
    null;
  let principalId: string | undefined;
  const replyResult = (
    operation: RepositoryActionRequest["operation"],
    result: ChangesResult,
  ) => {
    if (result.status === "completed")
      return reply(operation === "create_commit" ? 201 : 200, result);
    const failure = classifyRepositoryActionFailure(result);
    return reply(
      failure.status,
      createApiError(
        failure.error,
        failure.includeDetails ? result : undefined,
      ),
    );
  };
  try {
    const method = incoming.method ?? "";
    const route = matchRepositoryWrite(method, requestUrl.pathname);
    const unstage = route?.operation === "unprepare";
    if (
      !origin ||
      (!unstage && requestUrl.search) ||
      !matchesRequestHost(incoming, new URL(origin).host) ||
      !matchesRequestOrigin(incoming, origin) ||
      !matchesActionToken(incoming, actionToken)
    )
      return reply(403, createApiError("repository_action_rejected"));
    if (!unstage && !hasContentType(incoming, "application/json"))
      return reply(415, createApiError("invalid_content_type"));
    const session = sharedAccessRoot ? readSharedSession?.(incoming) : null;
    if (sharedAccessRoot) {
      if (!route) {
        closeRejectedSharedBody(incoming, response);
        return reply(403, createApiError("repository_action_rejected"));
      }
      if (!session) {
        closeRejectedSharedBody(incoming, response);
        return reply(401, createApiError("login_required"));
      }
      principalId = session.principal.userId;
      try {
        admitted = await resolveSharedDevelopmentAccess(
          sharedAccessRoot,
          session,
          route.repositoryId,
          true,
          requestSignal,
          {
            reuseOriginConfiguration: true,
            ...(route.operation === "push_commit" && {
              admitPublication: true,
            }),
            ...(route.operation === "create_commit" && { admitCommit: true }),
          },
        );
      } catch (error) {
        closeRejectedSharedBody(incoming, response);
        if (error instanceof GitHostLinkRequired)
          return reply(403, createApiError(error.reason));
        return error instanceof BrowserPrincipalRejected
          ? reply(403, createApiError("repository_action_rejected"))
          : reply(503, createApiError("workspace_unavailable"));
      }
      if (!admitted?.authorize()) {
        closeRejectedSharedBody(incoming, response);
        return reply(403, createApiError("repository_action_rejected"));
      }
      if (requestSignal.aborted || response.destroyed) return;
    }
    if (unstage) {
      if (hasRequestBody(incoming)) {
        closeRejectedSharedBody(incoming, response);
        return reply(400, createApiError("repository_action_rejected"));
      }
      const path = requestUrl.searchParams.get("path");
      if (path === null || requestUrl.searchParams.size !== 1)
        return reply(400, createApiError("repository_action_rejected"));
      input = readRepositoryWrite(method, requestUrl.pathname, { path });
    } else {
      input = readRepositoryWrite(
        method,
        requestUrl.pathname,
        await readAdmittedJsonRequestBody(
          incoming,
          16 * 1024,
          session?.principal.userId,
          reserveSharedBody,
        ),
        sharedAccessRoot !== undefined,
      );
    }
    if (requestSignal.aborted || response.destroyed) return;
  } catch (error) {
    if (!requestSignal.aborted && !response.destroyed) {
      if (error instanceof SharedBodyAdmissionUnavailable) {
        closeRejectedSharedBody(incoming, response);
        return reply(503, createApiError("request_body_capacity_unavailable"));
      }
      reply(
        requestFailureStatus(error, response),
        createApiError(
          error instanceof RequestBodyTooLarge
            ? "request_body_too_large"
            : "repository_action_rejected",
        ),
      );
    }
    return;
  }
  if (sharedAccessRoot !== undefined) {
    let dispatched = false;
    try {
      const access = admitted;
      if (!access) throw new Error("workbench_repository_access_unavailable");
      await waitForWorkTimer(0);
      if (requestSignal.aborted || response.destroyed) return;
      const verification = getRepository(access.ownerRoot);
      if (verification.status !== "completed" || !access.authorize())
        throw new Error("workbench_repository_access_unavailable");
      if (requestSignal.aborted || response.destroyed) return;
      dispatched = true;
      const result = projectRepositoryActionResult(
        input.request,
        await executePublicRepositoryAction(
          verification.capability,
          input.request,
          () => !requestSignal.aborted && access.authorize(),
          principalId,
          access.publication,
          access.commitIdentity,
        ),
      );
      if (
        result.status === "blocked" &&
        result.reason === "repository_action_not_authorized"
      )
        return replyResult(input.request.operation, result);
      await waitForWorkTimer(0);
      if (requestSignal.aborted || response.destroyed) return;
      if (
        resolveVerifiedRepositoryRoot(verification.capability) !==
          access.ownerRoot ||
        !access.authorize()
      )
        throw new Error("workbench_repository_publication_unavailable");
      replyResult(input.request.operation, result);
    } catch {
      if (!requestSignal.aborted && !response.destroyed) {
        reply(
          dispatched ? 503 : 403,
          createApiError(
            dispatched
              ? "repository_action_outcome_unconfirmed"
              : "repository_action_rejected",
          ),
        );
      }
    }
    return;
  }
  let dispatched = false;
  try {
    if (input.repositoryId !== localRepositoryId)
      throw new Error("workbench_repository_access_unavailable");
    const { request } = input;
    if (requestSignal.aborted || response.destroyed) return;
    // 単体の書込みも読取り・MCPと同じ前提（ManifestとGitのメール）で認可する。
    const observed = observeLocalWorkAccess(
      capability,
      localRepositoryId,
      requestSignal,
    );
    if (observed.status === "unavailable")
      return reply(503, createApiError("execution_definition_unavailable"));
    if (observed.status !== "ready")
      return reply(
        403,
        createApiError(observed.reason ?? "repository_action_rejected"),
      );
    const { access } = observed;
    if (!access.authorizeWorkWrite())
      return reply(403, createApiError("repository_action_rejected"));
    dispatched = true;
    const rawResult = await executePublicRepositoryAction(
      capability,
      request,
      () => !requestSignal.aborted && access.authorizeWorkWrite(),
      access.principalId,
    );
    if (
      rawResult.status === "blocked" &&
      (rawResult.reason === "coordinator_lease_unavailable" ||
        rawResult.reason === "repository_action_not_authorized")
    )
      return replyResult(request.operation, rawResult);
    if (requestSignal.aborted || response.destroyed) return;
    const result = projectRepositoryActionResult(request, rawResult);
    replyResult(request.operation, result);
  } catch {
    if (requestSignal.aborted || response.destroyed) return;
    reply(
      dispatched ? 503 : 403,
      createApiError(
        dispatched
          ? "repository_action_outcome_unconfirmed"
          : "repository_action_rejected",
      ),
    );
  }
  return;
}

function serializeServerHealth(mode: "repository" | "shared"): string {
  return JSON.stringify({
    contract: healthContract,
    status: "ready",
    mode,
  });
}

/** AI選定を、起動先または明示された共有リポジトリの設定へ送る。 */
export function isAiSelectionPath(path: string): boolean {
  return aiSelectionPath.test(path);
}

function matchMilestonePath(path: string) {
  for (const { match, selection } of milestonePaths) {
    const groups = match.exec(path)?.groups;
    if (groups)
      return {
        repositoryId: groups.repositoryId,
        milestoneId: selection === "current" ? "current" : groups.milestoneId,
      };
  }
  return null;
}

/**
 * 固定URLから起動時に取得済みの配信物を選ぶ。
 * @trace ARCH-000012
 * @security 要求URLをFilesystemのPathへ変換せず、追加のI/Oを行わない。
 */
function readStaticAsset(
  requestPath: string,
  assets: WorkbenchAssets,
): Readonly<{ body: Buffer; contentType: string }> | null {
  if (requestPath === CSS_PATH)
    return { body: assets.stylesheet, contentType: "text/css; charset=utf-8" };
  if (requestPath === LOGO_PATH)
    return { body: assets.logo, contentType: "image/jpeg" };
  if (requestPath === CLIENT_ASSET_PATH)
    return {
      body: assets.clientScript,
      contentType: "text/javascript; charset=utf-8",
    };
  return null;
}

/**
 * 既存の要求前段を保つ操作別Express Applicationを構成する。
 * @responsibility Routeの選択だけを所有し、管理・Workspace・Repository・Record・AI・鍵操作の意味は専用Handlerへ委譲する。
 * @trace ARCH-000012
 * @input HTTP終了Ownerへ接続済みの操作別Handler、既存処理用fallback、検査済み公開Origin。
 * @returns 生Header・URL前段から固定Express Routeへ接続するHTTP要求Listener。
 * @precondition 各Handlerが同じ要求前段・取消・joinを経由し、Listener開始前に登録する。
 * @postcondition 公開Origin検査の後にURL解釈し、管理HEADをGETへ暗黙変換しない。
 * @effect ExpressのRouteを構成し、要求時は当該URLのpathname・searchを照合に使用する。
 * @failure 公開配置拒否は421、URL解釈失敗は非秘密の固定500、その他は既存fallbackへ委譲する。
 * @invariant 未移管のfallbackを移行完了とは扱わず、処理済み要求を別Handlerへ流さない。
 * @boundary Node HTTPからExpressとWorkbench要求Ownerへの接続。
 * @security 生Header検査をBody・資格観測より先に行い、Express情報・etag・自動Body解析を追加しない。
 * @concurrency 同期前段後に一つのlifecycle付きHandlerだけを呼び、要求Contextを持ち越さない。
 */
export function createApiApplication(
  handlers: Readonly<{
    executionDefinition?: RequestListener;
    repository: RequestListener;
    aiSelection: RequestListener;
    executionActivity: RequestListener;
    clientSession?: RequestListener;
    singleSession?: RequestListener;
    changeManagementSession?: RequestListener;
    managementSession?: RequestListener;
    topicMeeting?: RequestListener;
    projectContext: RequestListener;
    artifact?: RequestListener;
    gitConnection?: RequestListener;
    view: RequestListener;
    fallback: RequestListener;
  }>,
  publicOrigin: URL | null,
  shared = false,
  clearInvalidSessionCookies?: (
    request: IncomingMessage,
    response: ServerResponse,
  ) => void,
): RequestListener {
  const app = express();
  app.disable("x-powered-by");
  app.disable("etag");
  app.set("query parser", false);
  app.set("trust proxy", false);
  app.enable("case sensitive routing");
  app.enable("strict routing");
  type RouteMethod = "get" | "head" | "post" | "put" | "patch" | "delete";
  const routes = new Map<string, Set<RouteMethod>>();
  const methodNotAllowed = (
    incoming: IncomingMessage,
    response: ServerResponse,
    methods: Iterable<string>,
  ) => {
    setResponseHeaders(response);
    response.statusCode = 405;
    response.setHeader(
      "Allow",
      [...methods].map((method) => method.toUpperCase()).join(", "),
    );
    if (isApiPath(new URL(incoming.url ?? "/", "http://127.0.0.1").pathname))
      return createJsonReply(response, { head: incoming.method === "HEAD" })(
        405,
        createApiError("method_not_allowed"),
      );
    response.end("method_not_allowed\n");
  };
  const register = (
    method: RouteMethod,
    path: string,
    handler: RequestListener,
    readOnly = true,
  ) => {
    const allowed = routes.get(path) ?? new Set<RouteMethod>();
    routes.set(path, allowed);
    allowed.add(method);
    if (method === "get") {
      if (readOnly) allowed.add("head");
      app.head(
        path,
        readOnly
          ? handler
          : (incoming, response) =>
              methodNotAllowed(incoming, response, allowed),
      );
    }
    app[method](path, handler);
  };
  const registerOperations = (
    operations: readonly {
      method: Exclude<RouteMethod, "head">;
      path: string;
      head?: false;
    }[],
    handler: RequestListener | undefined,
  ) => {
    if (!handler) return;
    for (const { method, path, head } of operations)
      register(method, path, handler, head !== false);
  };
  registerOperations(executionHttpOperations, handlers.executionDefinition);
  registerOperations(workspaceGitWriteOperations, handlers.repository);
  registerOperations(
    Object.values(aiSelectionOperations),
    handlers.aiSelection,
  );
  registerOperations([activityReadOperation], handlers.executionActivity);
  registerOperations(
    Object.values(clientSessionOperations),
    handlers.clientSession,
  );
  if (!shared)
    registerOperations([clientSessionOperations.read], handlers.singleSession);
  registerOperations(
    Object.values(managementSessionOperations),
    handlers.changeManagementSession,
  );
  registerOperations(managementOperations, handlers.managementSession);
  registerOperations(
    Object.values(projectContextOperations),
    handlers.projectContext,
  );
  registerOperations(Object.values(artifactOperations), handlers.artifact);
  registerOperations(Object.values(milestoneOperations), handlers.artifact);
  registerOperations(topicMeetingOperations, handlers.topicMeeting);
  registerOperations(
    Object.values(gitConnectionOperations),
    handlers.gitConnection,
  );
  for (const path of [
    ...workbenchPagePaths,
    CSS_PATH,
    LOGO_PATH,
    CLIENT_ASSET_PATH,
  ]) {
    register("get", path, handlers.view);
  }
  register(healthOperation.method, healthOperation.path, handlers.view);
  for (const [path, allowed] of routes)
    app.all(path, (incoming, response) =>
      methodNotAllowed(incoming, response, allowed),
    );
  app.use((incoming, response) => {
    if (!isApiPath(incoming.path)) {
      handlers.fallback(incoming, response);
      return;
    }
    createJsonReply(response, { head: incoming.method === "HEAD" })(
      404,
      createApiError("resource_not_found"),
    );
  });
  app.use(
    (
      error: unknown,
      incoming: express.Request,
      response: express.Response,
      next: express.NextFunction,
    ) => {
      if (!isApiPath(incoming.path) || response.headersSent) return next(error);
      const invalid = error instanceof URIError;
      createJsonReply(response, { head: incoming.method === "HEAD" })(
        invalid ? 400 : 500,
        createApiError(invalid ? "invalid_request" : "request_failed"),
      );
    },
  );
  return (incoming, response) => {
    if (!validatePublicOriginRequest(incoming, publicOrigin)) {
      if (shared) closeRejectedSharedBody(incoming, response);
      setResponseHeaders(response);
      response.statusCode = 421;
      response.end("workbench_tls_boundary_invalid\n");
      return;
    }
    let isApi = false;
    try {
      const url = new URL(incoming.url ?? "/", "http://127.0.0.1");
      isApi = isApiPath(url.pathname);
      if (
        shared &&
        isApi &&
        incoming.headersDistinct.authorization !== undefined
      ) {
        closeRejectedSharedBody(incoming, response);
        setResponseHeaders(response);
        response.statusCode = 403;
        response.setHeader("Content-Type", "application/json; charset=utf-8");
        response.end(
          incoming.method === "HEAD"
            ? undefined
            : JSON.stringify(createApiError("request_rejected")),
        );
        return;
      }
      if (isApi) clearInvalidSessionCookies?.(incoming, response);
      incoming.url = url.href;
    } catch {
      if (isApi) {
        if (shared) closeRejectedSharedBody(incoming, response);
        return createJsonReply(response, { head: incoming.method === "HEAD" })(
          500,
          createApiError("request_failed"),
        );
      }
      setResponseHeaders(response);
      response.statusCode = 500;
      response.end("workbench_request_failed\n");
      return;
    }
    app(incoming, response);
  };
}

function readTopicMeetingQuery(parameters: URLSearchParams) {
  for (const field of new Set(parameters.keys()))
    if (
      !recordListQueryKeys.has(field) ||
      (field !== "states" && parameters.getAll(field).length !== 1)
    )
      return null;
  const cursor = parameters.get("cursor");
  const limit = parameters.get("limit");
  const pendingOnly = parameters.get("pendingOnly");
  const sort = parameters.get("sort");
  if (
    (limit !== null && !validReadPageLimit(limit)) ||
    (pendingOnly !== null && pendingOnly !== "true" && pendingOnly !== "false")
  )
    return null;
  const states = parameters.getAll("states");
  const query = {
    ...(states.length ? { states } : {}),
    ...Object.fromEntries(
      ["query", "owner", "relation", "occurredFrom", "occurredTo"].flatMap(
        (field) =>
          parameters.has(field) ? [[field, parameters.get(field)]] : [],
      ),
    ),
    ...(pendingOnly === null ? {} : { pendingOnly: pendingOnly === "true" }),
    ...(sort === null
      ? {}
      : { sort: sort as NonNullable<TopicMeetingListQuery["sort"]> }),
  };
  return {
    ...(cursor === null ? {} : { cursor }),
    ...(limit === null ? {} : { limit: Number(limit) }),
    ...(Object.keys(query).length ? { query } : {}),
  };
}

/** 活動の独立したHTTP読取り。画面用投影は組み立てない。 @trace ARCH-000012 */
export function createExecutionActivityHandler(input: {
  getOrigin: () => URL | null;
  repositoryRoot: string;
  accessRoot: FilesystemStoreRoot | undefined;
  readSession?:
    | ((incoming: IncomingMessage) => SharedAccessSession | null)
    | undefined;
}) {
  return async (
    incoming: IncomingMessage,
    response: ServerResponse,
    signal: AbortSignal,
  ) => {
    const reply = createJsonReply(response, { signal });
    const { failures, query } = activityReadOperation;
    const origin = input.getOrigin();
    if (signal.aborted) return;
    if (
      !origin ||
      !matchesRequestHost(incoming, origin.host) ||
      !matchesRequestOrigin(incoming, origin.origin, "optional")
    )
      return reply(
        failures.denied.status,
        createApiError(failures.denied.reason),
      );
    const url = new URL(incoming.url ?? "/", origin);
    const repositoryId = executionActivityPath.exec(url.pathname)?.groups
      ?.repositoryId;
    const limitText = url.searchParams.get("limit");
    const cursor = url.searchParams.get("cursor");
    if (
      !repositoryId ||
      readRouteMethod(incoming.method) !== "GET" ||
      [...url.searchParams.keys()].some(
        (name) =>
          !Object.hasOwn(query, name) ||
          url.searchParams.getAll(name).length !== 1,
      ) ||
      (limitText !== null && !validReadPageLimit(limitText))
    )
      return reply(
        failures.invalid.status,
        createApiError(failures.invalid.reason),
      );
    try {
      const hosted = input.accessRoot && input.readSession?.(incoming);
      if (input.accessRoot && !hosted)
        return reply(
          failures.unauthenticated.status,
          createApiError(failures.unauthenticated.reason),
        );
      const observation = await readExecutionActivity(
        repositoryId,
        {
          limit: limitText === null ? readPageDefault : Number(limitText),
          ...(cursor === null ? {} : { cursor }),
        },
        input.accessRoot && hosted
          ? {
              scope: "shared",
              credentials: { root: input.accessRoot, hosted },
            }
          : { scope: "local", repositoryRoot: input.repositoryRoot },
        signal,
      );
      if (observation === null)
        return reply(
          failures.missing.status,
          createApiError(failures.missing.reason),
        );
      return reply(200, observation);
    } catch (error) {
      if (error instanceof GitHostLinkRequired)
        return reply(
          failures.unlinked.status,
          createApiError(failures.unlinked.reason),
        );
      return reply(
        failures.unavailable.status,
        createApiError(failures.unavailable.reason),
      );
    }
  };
}

/** 単体画面に、起動先に結び付いた操作トークンと操作可否だけを返す。 @trace ARCH-000012 */
export function createSingleSessionHandler(input: {
  getOrigin: () => URL | null;
  capability: Repository;
  repositoryRoot: string;
  repositoryId: string | undefined;
  actionToken: string;
  portfolioAvailable: boolean;
}) {
  return async (
    incoming: IncomingMessage,
    response: ServerResponse,
    signal: AbortSignal,
  ) => {
    const reply = createJsonReply(response, {
      signal,
      head: incoming.method === "HEAD",
    });
    if (signal.aborted || response.destroyed) return;
    const origin = input.getOrigin();
    if (
      !origin ||
      !matchesRequestHost(incoming, origin.host) ||
      !matchesRequestOrigin(incoming, origin.origin, "optional")
    )
      return reply(403, createApiError("request_rejected"));
    const url = new URL(incoming.url ?? "/", origin);
    if (url.pathname !== clientSessionOperations.read.path || url.search)
      return reply(400, createApiError("invalid_request"));
    if (
      !input.repositoryId ||
      resolveVerifiedRepositoryRoot(input.capability) !== input.repositoryRoot
    )
      return reply(503, createApiError("project_context_unavailable"));
    const recordActionsConfigured = !input.portfolioAvailable;
    return reply(200, {
      mode: "single",
      repositoryId: input.repositoryId,
      actionToken: input.actionToken,
      recordActionsConfigured,
      repositoryActions: recordActionsConfigured
        ? workspaceGitWriteOperations.map(({ operation }) => operation)
        : [],
    } satisfies SingleSessionResponse);
  };
}

/** 対象認可済みのリポジトリから文書資源を取得する。 @trace ARCH-000016 */
export function createArtifactResourceHandler(input: {
  getOrigin: () => URL | null;
  repositoryRoot: string;
  repository: Repository;
  accessRoot: FilesystemStoreRoot | undefined;
  localContext: RepositoryProjectContext | undefined;
  readSession:
    | ((incoming: IncomingMessage) => SharedAccessSession | null)
    | undefined;
}) {
  const localMilestoneRepository =
    input.accessRoot === undefined
      ? bindLocalMilestoneRepository(input.repositoryRoot, input.repository)
      : undefined;
  return async (
    incoming: IncomingMessage,
    response: ServerResponse,
    signal: AbortSignal,
  ) => {
    const reply = createJsonReply(response, {
      signal,
      head: incoming.method === "HEAD",
    });
    const origin = input.getOrigin();
    if (
      !origin ||
      !matchesRequestHost(incoming, origin.host) ||
      !matchesRequestOrigin(incoming, origin.origin, "optional")
    )
      return reply(403, createApiError("request_rejected"));
    const url = new URL(incoming.url ?? "/", origin);
    const change = changeArtifactPath.exec(url.pathname)?.groups;
    const owner = ownerArtifactPath.exec(url.pathname)?.groups;
    const milestoneRequest = matchMilestonePath(url.pathname);
    const milestoneId = milestoneRequest?.milestoneId;
    const repositoryId =
      change?.repositoryId ??
      owner?.repositoryId ??
      milestoneRequest?.repositoryId;
    const listsArtifacts = owner !== undefined && url.search === "";
    if (
      !repositoryId ||
      readRouteMethod(incoming.method) !== "GET" ||
      (milestoneId !== undefined &&
        milestoneId !== "current" &&
        !MILESTONE_ID.test(milestoneId)) ||
      (change || milestoneRequest
        ? url.search !== ""
        : !listsArtifacts &&
          (url.searchParams.size !== 1 || !url.searchParams.has("path")))
    )
      return reply(
        artifactInputFailure.status,
        createApiError(artifactInputFailure.reason),
      );
    if (milestoneRequest) {
      const session = input.accessRoot
        ? input.readSession?.(incoming)
        : undefined;
      const reject = ({
        status,
        reason,
      }: (typeof milestoneFailures)[keyof typeof milestoneFailures]) =>
        reply(status, createApiError(reason));
      if (input.accessRoot && !session)
        return reject(milestoneFailures.unauthenticated);
      const scope =
        input.accessRoot && session
          ? ({ kind: "shared", root: input.accessRoot, session } as const)
          : localMilestoneRepository;
      if (!scope) return reject(milestoneFailures.unavailable);
      const result = await readRepositoryMilestones(
        scope,
        repositoryId,
        milestoneId,
        signal,
      ).catch((error: unknown) => {
        if (error instanceof GitHostLinkRequired)
          return { status: "unlinked" } as const;
        throw error;
      });
      if (result.status === "available") return reply(200, result.value);
      return reject(
        milestoneFailures[
          result.status === "blocked" ? "denied" : result.status
        ],
      );
    }
    let selection: ReturnType<typeof readArtifactSelection> | null;
    try {
      selection = change
        ? readArtifactSelection("change", change.changeId ?? "")
        : listsArtifacts
          ? null
          : readArtifactSelection("owner", url.searchParams.get("path") ?? "");
    } catch {
      return reply(
        artifactInputFailure.status,
        createApiError(artifactInputFailure.reason),
      );
    }
    class ArtifactAuthorizationRejected extends Error {}
    const stillReadable = () => {
      if (signal.aborted || response.destroyed)
        throw new ArtifactAuthorizationRejected();
    };
    let authorizedObservation = false;
    try {
      stillReadable();
      if (input.accessRoot === undefined) {
        const context = input.localContext;
        if (
          context?.repositoryId !== repositoryId ||
          resolveVerifiedRepositoryRoot(input.repository) !==
            input.repositoryRoot
        )
          return reply(403, createApiError("artifact_access_unavailable"));
        authorizedObservation = true;
        const catalog =
          selection?.kind === "change"
            ? null
            : await readAuthorizedOwnerArtifactCatalog(
                input.repositoryRoot,
                context,
                stillReadable,
              );
        if (selection === null) {
          if (
            resolveVerifiedRepositoryRoot(input.repository) !==
            input.repositoryRoot
          )
            return reply(403, createApiError("artifact_access_unavailable"));
          return reply(200, { repositoryId, catalog });
        }
        const markdown = await readArtifactMarkdown(
          input.repositoryRoot,
          selection,
          catalog,
          stillReadable,
        );
        if (
          resolveVerifiedRepositoryRoot(input.repository) !==
          input.repositoryRoot
        )
          return reply(403, createApiError("artifact_access_unavailable"));
        return markdown === null
          ? reply(404, createApiError("artifact_unavailable"))
          : reply(200, {
              repositoryId,
              scope: "single",
              ...selection,
              markdown,
            });
      }
      const session = input.readSession?.(incoming);
      if (!session) return reply(401, createApiError("login_required"));
      const hosted = await resolveSharedRepositories(
        input.accessRoot,
        session,
        signal,
        repositoryId,
        "read",
        { captureOriginConfiguration: true },
      );
      const selected = hosted?.repositories[0];
      if (!hosted || !selected || selected.repositoryId !== repositoryId)
        return reply(403, createApiError("artifact_access_unavailable"));
      authorizedObservation = true;
      const checkAuthorization = (check: () => void) => {
        try {
          check();
        } catch {
          throw new ArtifactAuthorizationRejected();
        }
      };
      const assertReadable = () => {
        stillReadable();
        checkAuthorization(() => hosted.assertDirectory(selected));
      };
      const assertCurrent = () => {
        assertReadable();
        const observed = observeAuthorizedManifest(selected);
        if (observed === "unavailable")
          throw new Error("artifact_observation_unavailable");
        if (observed === "target_changed")
          throw new ArtifactAuthorizationRejected();
        checkAuthorization(() => hosted.assertCurrent([selected], true));
      };
      const catalog =
        selection?.kind !== "change"
          ? await readAuthorizedOwnerArtifactCatalog(
              selected.root,
              selected.manifest,
              assertReadable,
            )
          : null;
      if (catalog !== null) assertCurrent();
      if (selection === null) return reply(200, { repositoryId, catalog });
      const markdown = await readArtifactMarkdown(
        selected.root,
        selection,
        catalog,
        assertReadable,
      );
      assertCurrent();
      return markdown === null
        ? reply(403, createApiError("artifact_access_unavailable"))
        : reply(200, { repositoryId, scope: "shared", ...selection, markdown });
    } catch (error) {
      if (signal.aborted || response.destroyed) return;
      if (error instanceof GitHostLinkRequired)
        return reply(403, createApiError(error.reason));
      if (
        error instanceof ArtifactAuthorizationRejected ||
        !authorizedObservation
      )
        return reply(403, createApiError("artifact_access_unavailable"));
      reply(503, createApiError("artifact_unavailable"));
    }
  };
}

/** Projectの汎用読取りをMCPと同じ投影へ接続する。 @trace ARCH-000012 */
export function createProjectContextHandler(input: {
  getOrigin: () => URL | null;
  repositoryRoot: string;
  accessRoot: FilesystemStoreRoot | undefined;
  portfolio?: PortfolioProjection | undefined;
  startupContext?: RepositoryProjectContext | undefined;
  readSession:
    | ((incoming: IncomingMessage) => SharedAccessSession | null)
    | undefined;
}) {
  return async (
    incoming: IncomingMessage,
    response: ServerResponse,
    signal: AbortSignal,
  ) => {
    const reply = createJsonReply(response, { signal });
    const { failures } = projectContextOperations.read;
    const { query: listQuery } = projectContextOperations.list;
    const origin = input.getOrigin();
    if (
      !origin ||
      !matchesRequestHost(incoming, origin.host) ||
      !matchesRequestOrigin(incoming, origin.origin, "optional")
    )
      return reply(
        failures.denied.status,
        createApiError(failures.denied.reason),
      );
    const url = new URL(incoming.url ?? "/", origin);
    const repositoryId = projectDetailPath.exec(url.pathname)?.groups
      ?.repositoryId;
    const projectId = projectResourcePath.exec(url.pathname)?.groups?.projectId;
    const list = url.pathname === projectContextOperations.list.path;
    const query = url.searchParams;
    const selectedRepository = list ? query.get("repositoryId") : null;
    const search = query.get("q") ?? "";
    const state = query.get("state") ?? "";
    const cursor = query.get("cursor") ?? "";
    const requestedLimit = query.get("limit");
    const paged = ["q", "state", "cursor", "limit"].some((key) =>
      query.has(key),
    );
    const target =
      repositoryId !== undefined
        ? { repositoryId }
        : projectId !== undefined
          ? { projectId }
          : selectedRepository === null
            ? undefined
            : { repositoryId: selectedRepository };
    if (
      readRouteMethod(incoming.method) !== "GET" ||
      (!list &&
        (url.search ||
          (repositoryId === undefined && projectId === undefined))) ||
      (list &&
        ([...query.keys()].some(
          (key) =>
            !Object.hasOwn(listQuery, key) || query.getAll(key).length !== 1,
        ) ||
          (selectedRepository !== null &&
            !RESOURCE_ID.test(selectedRepository)) ||
          (state !== "" && !listQuery.state.enum.includes(state)) ||
          (requestedLimit !== null && !validReadPageLimit(requestedLimit))))
    )
      return reply(
        failures.invalid.status,
        createApiError(failures.invalid.reason),
      );
    const browserListing = list && selectedRepository === null;
    const browserResource = browserListing || repositoryId !== undefined;
    try {
      let portfolio: PortfolioProjection;
      let workspaceAccess: "read" | "write" | undefined;
      let session: SharedAccessSession | null = null;
      if (!input.accessRoot) {
        portfolio =
          target?.repositoryId === undefined && input.portfolio
            ? input.portfolio
            : await readLocalProjectPortfolio(
                input.repositoryRoot,
                signal,
                target,
                repositoryId === undefined ? undefined : input.startupContext,
              );
      } else {
        session = input.readSession?.(incoming) ?? null;
        if (!session)
          return reply(
            failures.unauthenticated.status,
            createApiError(failures.unauthenticated.reason),
          );
        ({ portfolio, workspaceAccess } = await observeSharedProjectPortfolio(
          input.accessRoot,
          session,
          signal,
          target,
          {
            ...(browserResource && { rejectRevokedPrincipal: true }),
            ...(list && { listing: true }),
          },
        ));
      }
      if (session?.isCurrent?.() === false)
        return browserResource
          ? reply(
              failures.unauthenticated.status,
              createApiError(failures.unauthenticated.reason),
            )
          : reply(
              failures.denied.status,
              createApiError(failures.denied.reason),
            );
      if (list) {
        if (!paged) return reply(200, summarizeProjectPortfolio(portfolio));
        const page = createPortfolioPage(
          portfolio,
          {
            query: search,
            state,
            cursor,
            ...(selectedRepository !== null && {
              repositoryId: selectedRepository,
            }),
          },
          requestedLimit === null ? readPageDefault : Number(requestedLimit),
        );
        return reply(200, {
          ...summarizeProjectPortfolio(page.portfolio),
          nextCursor: page.nextCursor,
          cursorInvalid: page.cursorInvalid,
        } satisfies ProjectPageResponse);
      }
      const project =
        repositoryId !== undefined
          ? portfolio.projects.find(
              ({ sources }) =>
                sources.length === 1 &&
                sources[0]?.repositoryId === repositoryId,
            )
          : portfolio.projects.find((entry) => entry.projectId === projectId);
      if (!project)
        return reply(
          failures.missing.status,
          createApiError(failures.missing.reason),
        );
      if (repositoryId !== undefined && workspaceAccess !== undefined)
        response.setHeader("X-CRDD-Workspace-Access", workspaceAccess);
      return reply(200, project);
    } catch (error) {
      if (error instanceof GitHostLinkRequired)
        return reply(
          failures.unlinked.status,
          createApiError(failures.unlinked.reason),
        );
      if (error instanceof BrowserPrincipalRejected)
        return reply(
          failures.unauthenticated.status,
          createApiError(failures.unauthenticated.reason),
        );
      return reply(
        failures.unavailable.status,
        createApiError(failures.unavailable.reason),
      );
    }
  };
}

/** 共有の文書操作をMCPと同じ外部ホスト認可へ接続する。 */
export function createTopicMeetingHandler(input: {
  getOrigin: () => URL | null;
  repositoryRoot: string;
  accessRoot: FilesystemStoreRoot | undefined;
  localContext?: RepositoryProjectContext | undefined;
  reserveSharedBody?: ReserveSharedBody;
  readSession:
    | ((incoming: IncomingMessage) => SharedAccessSession | null)
    | undefined;
}) {
  const reserve = input.reserveSharedBody ?? createSharedBodyAdmission();
  return async (
    incoming: IncomingMessage,
    response: ServerResponse,
    signal: AbortSignal,
  ) => {
    const reply = createJsonReply(response);
    if (signal.aborted || response.destroyed) return;
    const origin = input.getOrigin();
    if (
      !origin ||
      !matchesRequestHost(incoming, origin.host) ||
      !matchesRequestOrigin(incoming, origin.origin, "optional")
    )
      return reply(403, createApiError("request_rejected"));
    const url = new URL(incoming.url ?? "/", origin);
    const record = topicMeetingPaths.find(
      ({ method, match }) =>
        method.toUpperCase() === readRouteMethod(incoming.method) &&
        match.test(url.pathname),
    );
    const fields = record?.match.exec(url.pathname)?.groups;
    const repositoryId = fields?.repositoryId;
    const recordId = fields?.topicId ?? fields?.meetingId;
    if (
      !record ||
      !repositoryId ||
      (recordId !== undefined &&
        (url.search || !recordIdPatterns[record.kind].test(recordId)))
    )
      return reply(400, createApiError("invalid_request"));
    const { kind, operation } = record;
    const session = input.accessRoot ? input.readSession?.(incoming) : null;
    const resolve = (
      admittedWrite?: NonNullable<
        Awaited<ReturnType<typeof resolveSharedDevelopmentAccess>>
      >,
    ) => {
      if (!input.accessRoot)
        return createLocalRecordOperations(
          input.repositoryRoot,
          repositoryId,
          signal,
          input.localContext,
        );
      if (!session) return null;
      return createSharedRecordOperations(
        input.accessRoot,
        session,
        repositoryId,
        signal,
        admittedWrite,
      );
    };
    try {
      if (operation !== "list" && operation !== "get") {
        if (url.search) return reply(400, createApiError("invalid_request"));
        if (!matchesRequestOrigin(incoming, origin.origin))
          return reply(403, createApiError("request_rejected"));
        if (
          operation !== "delete" &&
          !hasContentType(incoming, "application/json")
        )
          return reply(415, createApiError("invalid_content_type"));
        let admittedWrite: Awaited<
          ReturnType<typeof resolveSharedDevelopmentAccess>
        > = null;
        if (input.accessRoot) {
          if (!session) {
            closeRejectedSharedBody(incoming, response);
            return reply(401, createApiError("login_required"));
          }
          admittedWrite = await resolveSharedDevelopmentAccess(
            input.accessRoot,
            session,
            repositoryId,
            true,
            signal,
          );
          if (signal.aborted || response.destroyed) return;
          if (!admittedWrite?.authorize()) {
            closeRejectedSharedBody(incoming, response);
            return reply(404, createApiError("record_unavailable"));
          }
        }
        const pathFields = Object.fromEntries(
          Object.entries(record.pathFields).map(([name, arg]) => [
            arg,
            fields?.[name],
          ]),
        );
        let body: unknown = {};
        try {
          if (operation === "delete") {
            if (hasRequestBody(incoming)) {
              closeRejectedSharedBody(incoming, response);
              return reply(400, createApiError("invalid_request"));
            }
          } else {
            body = await readAdmittedJsonRequestBody(
              incoming,
              16 * 1_024,
              session?.principal.userId,
              reserve,
            );
          }
        } catch (error) {
          if (!signal.aborted && !response.destroyed) {
            if (error instanceof SharedBodyAdmissionUnavailable) {
              closeRejectedSharedBody(incoming, response);
              return reply(
                503,
                createApiError("request_body_capacity_unavailable"),
              );
            }
            reply(
              requestFailureStatus(error, response),
              createApiError("invalid_request"),
            );
          }
          return;
        }
        if (signal.aborted || response.destroyed) return;
        if (
          !body ||
          typeof body !== "object" ||
          Array.isArray(body) ||
          Object.keys(pathFields).some((key) => Object.hasOwn(body, key))
        )
          return reply(400, createApiError("invalid_request"));
        const action = readRecordWrite(kind, operation, {
          ...body,
          ...pathFields,
        });
        if (!action) return reply(400, createApiError("invalid_request"));
        if (admittedWrite && !admittedWrite.authorize())
          return reply(404, createApiError("record_unavailable"));
        const records = resolve(admittedWrite ?? undefined);
        if (!records) return reply(401, createApiError("login_required"));
        const result = await records.write(action).finally(() => {});
        if (signal.aborted || response.destroyed) return;
        if (!result) return reply(404, createApiError("record_unavailable"));
        if (result.status === "completed") return reply(record.success, result);
        const failure = classifyRecordWriteFailure(result.reason);
        return reply(
          failure.status,
          createApiError(
            failure.error,
            failure.includeDetails ? result : undefined,
          ),
        );
      }
      const reader = resolve();
      if (!reader) return reply(401, createApiError("login_required"));
      {
        if (recordId !== undefined) {
          const result = await reader.get(kind, recordId, true);
          if (signal.aborted || response.destroyed) return;
          return result?.status === "completed"
            ? reply(200, result)
            : reply(404, createApiError("record_unavailable"));
        }
        const input = readTopicMeetingQuery(url.searchParams);
        if (!input) return reply(400, createApiError("invalid_request"));
        const result = await reader.list({ kind, ...input });
        if (signal.aborted || response.destroyed) return;
        return result.status === "complete"
          ? reply(200, result.page)
          : result.status === "invalid"
            ? reply(400, createApiError("invalid_request"))
            : reply(404, createApiError("record_unavailable"));
      }
    } catch (error) {
      if (
        !signal.aborted &&
        !response.destroyed &&
        error instanceof GitHostLinkRequired
      ) {
        closeRejectedSharedBody(incoming, response);
        return reply(403, createApiError(error.reason));
      }
      if (!signal.aborted && !response.destroyed)
        reply(503, createApiError("record_unavailable"));
    }
  };
}

/** 同じ保存結果は、対象リソースによらず同じHTTP応答へ写す。 */
function replyManagementWrite(
  reply: (status: number, body: unknown) => void,
  result: ManagementOperationOutcome,
  success: 200 | 201,
) {
  if (result.status === "completed") return reply(success, result);
  const failure = classifyManagementWriteFailure(result);
  const details =
    result.status === "unavailable" &&
    result.primaryFailure === "management_state_observation_unavailable"
      ? undefined
      : result;
  return reply(failure.status, createApiError(failure.error, details));
}

/** HTTPで短命の管理セッションを開始・終了し、ブラウザーにCookieを返す。 @trace ARCH-000012 */
export function createManagementSessionLifecycleHandler(
  origin: URL,
  changeManagement: ClientSessionAccess["changeManagement"],
) {
  return async (
    request: IncomingMessage,
    response: ServerResponse,
    signal: AbortSignal,
  ) => {
    const active = () => !signal.aborted && !response.destroyed;
    if (!active()) return;
    const reject = (status: number) =>
      createJsonReply(response)(status, createApiError("session_unavailable"));
    const url = new URL(request.url ?? "/", origin);
    if (
      url.pathname !== managementSessionOperations.open.path ||
      !matchesRequestHost(request, origin.host) ||
      url.username ||
      url.password ||
      url.hash ||
      url.search
    )
      return reject(400);
    if (request.method !== "POST" && request.method !== "DELETE")
      return reject(405);
    if (!matchesRequestOrigin(request, origin.origin)) return reject(403);
    if (request.method === "DELETE" && hasRequestBody(request)) {
      closeRejectedSharedBody(request, response);
      return createJsonReply(response)(400, createApiError("invalid_request"));
    }
    const result = changeManagement(
      request,
      request.method === "POST" ? "open" : "close",
      active,
    );
    if (!active() || result.status === "cancelled") return;
    if (result.status === "no_session") return reject(401);
    if (result.status === "rejected") return reject(403);
    if (result.status === "unavailable") return reject(503);
    response.setHeader(
      "Set-Cookie",
      createSessionCookieHeader(
        origin,
        managementCookie,
        result.status === "opened" ? result.id : "",
        "/api",
        result.status === "opened" ? managementSessionLifetimeSeconds : 0,
      ),
    );
    setResponseHeaders(response);
    response.statusCode = 204;
    response.end();
  };
}

/** ブラウザーの短命管理セッションを既存の管理保存へ接続する。 */
export function createManagementSessionHandler(
  origin: URL,
  root: FilesystemStoreRoot,
  readManagement: (request: IncomingMessage) => {
    principal: AccountAccessPrincipal;
    formToken: string;
    readGitHost: import("../git-host/host.ts").ReadGitHost;
    readHostToken: (host: string) => string | null;
  } | null,
  gitHostingEnabled: boolean,
  readPrincipal: (request: IncomingMessage) => AccountAccessPrincipal | null,
  observeSessionBinding: (
    request: IncomingMessage,
  ) =>
    | { status: "completed"; account: { role: AccessRole } }
    | { status: "rejected" | "unavailable" },
  repositoryScope: import("../service/scope.ts").RepositoryScope = () => false,
) {
  return async (
    incoming: IncomingMessage,
    response: ServerResponse,
    signal: AbortSignal,
  ) => {
    const reply = createJsonReply(response);
    if (signal.aborted || response.destroyed) return;
    const url = new URL(incoming.url ?? "/", origin);
    const method = readRouteMethod(incoming.method)?.toLowerCase();
    const matched = managementPatterns.find(
      ({ resource, pattern }) =>
        resource.method === method && pattern.test(url.pathname),
    );
    if (!matched || url.search)
      return reply(400, createApiError("invalid_request"));
    const route = matched.resource;
    const targets = matched.pattern.exec(url.pathname)?.groups ?? {};
    const targetId = targets.userId;
    if (targetId && !UUID_V4.test(targetId))
      return reply(400, createApiError("invalid_request"));
    if (!matchesRequestOrigin(incoming, origin.origin, "optional"))
      return reply(403, createApiError("request_rejected"));
    const session = readManagement(incoming);
    if ("view" in route && route.view === "current") {
      const principal = session?.principal ?? readPrincipal(incoming);
      if (!principal) return reply(401, createApiError("login_required"));
      const result = readCurrentAccess(root, principal);
      if (result.status !== "completed")
        return result.reason === "current_access_authentication_rejected"
          ? reply(401, createApiError("login_required"))
          : reply(503, createApiError("management_result_unavailable"));
      return reply(
        200,
        session
          ? {
              ...result,
              formToken: session.formToken,
              management: describeManagementPermissions(result.user.role),
            }
          : result,
      );
    }
    if (!session)
      return reply(401, createApiError("management_session_required"));
    const { principal } = session;
    if ("view" in route) {
      const result =
        route.view === "users"
          ? readManagementUsersForDisplay(root, principal)
          : readManagementState(root, principal, route.view);
      if (result.status === "completed")
        return reply(200, { ...result, formToken: session.formToken });
      return result.reason === "management_read_rejected"
        ? reply(403, createApiError("management_read_rejected"))
        : reply(503, createApiError("management_result_unavailable"));
    }
    if (!matchesRequestOrigin(incoming, origin.origin))
      return reply(403, createApiError("request_rejected"));
    const bodyless = route.method === "delete";
    if (!bodyless && !hasContentType(incoming, "application/json"))
      return reply(415, createApiError("invalid_content_type"));
    let input: unknown;
    try {
      if (bodyless) {
        if (hasRequestBody(incoming)) {
          closeRejectedSharedBody(incoming, response);
          return reply(400, createApiError("invalid_request"));
        }
        const tokens = incoming.headersDistinct["x-crdd-action-token"];
        const operations = incoming.headersDistinct["x-crdd-operation-id"];
        if (tokens?.length !== 1 || operations?.length !== 1)
          return reply(400, createApiError("invalid_request"));
        input = { formToken: tokens[0], operationId: operations[0] };
      } else input = await readJsonRequestBody(incoming, 4_096);
    } catch (error) {
      if (!signal.aborted && !response.destroyed)
        reply(
          requestFailureStatus(error, response),
          createApiError("invalid_request"),
        );
      return;
    }
    if (signal.aborted || response.destroyed) return;
    if (
      !input ||
      typeof input !== "object" ||
      Array.isArray(input) ||
      Object.keys(input).length !== route.fields.length + 2 ||
      !route.fields.every((field) => Object.hasOwn(input, field)) ||
      !("formToken" in input) ||
      typeof input.formToken !== "string" ||
      !("operationId" in input) ||
      typeof input.operationId !== "string" ||
      !UUID_V4.test(input.operationId)
    )
      return reply(400, createApiError("invalid_request"));
    // 本文の待機中に終了したセッションを使って保存しない。
    const current = readManagement(incoming);
    if (
      !current ||
      current.principal.userId !== principal.userId ||
      current.principal.accountBindingId !== principal.accountBindingId ||
      !matchesSecret(current.formToken, session.formToken) ||
      !matchesSecret(input.formToken, current.formToken)
    )
      return reply(401, createApiError("login_required"));
    const publishManagementResult = (
      status: ManagementOperationOutcome["status"],
    ) => {
      if (
        !matchesSecret(readManagement(incoming)?.formToken, current.formToken)
      ) {
        reply(401, createApiError("management_session_required"));
        return false;
      }
      if (status !== "rejected") {
        const { status: binding } = observeSessionBinding(incoming);
        if (binding !== "completed") {
          reply(
            binding === "rejected" ? 401 : 503,
            createApiError("management_result_unavailable"),
          );
          return false;
        }
      }
      return true;
    };
    if (route.operation === "registerRepository") {
      if (!gitHostingEnabled)
        return reply(403, createApiError("git_host_connection_required"));
      if (
        !("repositoryId" in input) ||
        typeof input.repositoryId !== "string" ||
        !RESOURCE_ID.test(input.repositoryId) ||
        !("directory" in input) ||
        typeof input.directory !== "string"
      )
        return reply(400, createApiError("invalid_request"));
      const result = await registerSharedRepository(
        root,
        current.principal,
        {
          repositoryId: input.repositoryId,
          directory: input.directory,
          operationId: input.operationId,
        },
        current.readGitHost,
        current.readHostToken,
        () => {
          const fresh = readManagement(incoming);
          return matchesSecret(fresh?.formToken, current.formToken);
        },
        signal,
        repositoryScope,
      );
      if (signal.aborted || response.destroyed) return;
      if (result === null) {
        if (!publishManagementResult("unavailable")) return;
        return reply(503, createApiError("management_result_unavailable"));
      }
      if (!publishManagementResult(result.status)) return;
      return replyManagementWrite(reply, result, 201);
    }
    if (route.operation !== "invite" && route.operation !== "renew") {
      const result = executeManagementOperation(
        { root, principal: current.principal },
        route.operation,
        { ...input, ...targets },
        input.operationId,
      );
      if (signal.aborted || response.destroyed) return;
      // 自己降格も変更前のRoleで成立する。セッションの喪失と新Roleは別扱い。
      if (!publishManagementResult(result.status)) return;
      return replyManagementWrite(reply, result, 200);
    }
    const target = targetId
      ? { userId: targetId }
      : "username" in input &&
          typeof input.username === "string" &&
          "role" in input &&
          typeof input.role === "string"
        ? { username: input.username, role: input.role }
        : null;
    if (!target || !("email" in input) || typeof input.email !== "string")
      return reply(400, createApiError("invalid_request"));
    const { result, invitation } = issueUserInvitation(
      root,
      current.principal,
      {
        ...target,
        email: input.email,
        operationId: input.operationId,
      },
    );
    if (signal.aborted || response.destroyed) return;
    if (!invitation) {
      if (
        result.reason === "management_revision_conflict" &&
        !publishManagementResult(result.status)
      )
        return;
      return replyManagementWrite(reply, result, 201);
    }
    const inviteUrl = new URL("/", origin);
    inviteUrl.hash = `invite=${invitation.token}`;
    return reply(201, {
      result,
      invitation: { url: inviteUrl.href, expiresAt: invitation.expiresAt },
    });
  };
}

/** 設定文字列をそのままブラウザーへ転送せず、表示できるDNS名だけを返す。 */
function projectAiSelectionNetworkHosts(repositoryRoot: string) {
  const network = readNetworkPolicy(repositoryRoot);
  if (network.status !== "ready") return null;
  const hosts = network.policy.allowedHosts;
  if (
    !hosts.every((host) => {
      const labels = host.split(".");
      if (
        host.length > 253 ||
        labels.length < 2 ||
        !labels.every((label) =>
          /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/u.test(label),
        )
      )
        return false;
      try {
        const canonical = new URL(`https://${host}/`).hostname;
        return canonical === host.toLowerCase() && isIP(canonical) === 0;
      } catch {
        return false;
      }
    })
  )
    return null;
  return hosts;
}

/**
 * 現在設定の取得又は一回のCAS保存を処理する。
 * @responsibility 入力拒否・既知保存・不明な出版と取消を混同しない。
 * @trace ARCH-000012
 * @input 検査済み前段の要求・応答・Origin・Token・Root・現在資格。
 * @returns 応答又は取消後の保存Owner終了まで待つPromise。
 * @precondition 既存HTTP前段とBody上限を維持する。
 * @postcondition 公開前に現在認可を再確認する。
 * @effect GET／HEADは読取りのみ、PUTは設定Ownerへ一回だけ保存を委譲する。
 * @failure 処置前拒否400、配送後応答不明503。自動再送なし。
 * @invariant 設定欠測を既定Modelで補完しない。
 * @boundary Browser HTTPとRepository設定正本。
 * @security 秘密値・Path・任意CLIを受け取らない。
 * @concurrency 同じSignalと同期保存の終了を維持する。
 */
export async function handleAiSelection({
  incoming,
  response,
  requestSignal,
  requestUrl,
  origin,
  actionToken,
  capability,
  sharedAccessRoot,
  localRepositoryId,
  readSharedSession,
  readManagementSession,
  reserveSharedBody = createSharedBodyAdmission(),
}: Readonly<{
  incoming: IncomingMessage;
  response: ServerResponse;
  requestSignal: AbortSignal;
  requestUrl: URL;
  origin: string | null;
  actionToken: string;
  capability: Repository;
  sharedAccessRoot: FilesystemStoreRoot | undefined;
  localRepositoryId: string | undefined;
  readSharedSession: ClientSessionAccess["readSharedAccessSession"] | undefined;
  readManagementSession: ClientSessionAccess["readManagement"] | undefined;
  reserveSharedBody?: ReserveSharedBody;
}>): Promise<void> {
  let dispatched = false;
  let readingSelection = false;
  try {
    const write = incoming.method === "PUT";
    const repositoryId = aiSelectionPath.exec(requestUrl.pathname)?.groups
      ?.repositoryId;
    if (!repositoryId || requestUrl.search !== "")
      return createJsonReply(response, { head: incoming.method === "HEAD" })(
        400,
        createApiError("ai_selection_request_rejected"),
      );
    const session = readSharedSession?.(incoming) ?? null;
    const management = write ? readManagementSession?.(incoming) : undefined;
    if (sharedAccessRoot !== undefined && !session) {
      if (write) closeRejectedSharedBody(incoming, response);
      return createJsonReply(response, { head: incoming.method === "HEAD" })(
        401,
        createApiError("login_required"),
      );
    }
    const acceptedOrigin =
      !write ||
      (origin &&
        matchesRequestHost(incoming, new URL(origin).host) &&
        matchesRequestOrigin(incoming, origin) &&
        matchesActionToken(incoming, actionToken));
    const acceptedContent =
      !write || hasContentType(incoming, "application/json");
    if (
      sharedAccessRoot !== undefined &&
      session &&
      write &&
      (!management ||
        management.principal.userId !== session.principal.userId ||
        management.principal.accountBindingId !==
          session.principal.accountBindingId)
    ) {
      if (acceptedOrigin && acceptedContent)
        readSharedGitHostLink(sharedAccessRoot, session, requestSignal);
      return createJsonReply(response, { head: incoming.method === "HEAD" })(
        403,
        createApiError("ai_selection_request_rejected"),
      );
    }
    if (!acceptedOrigin)
      return createJsonReply(response)(403, createApiError("request_rejected"));
    if (!acceptedContent)
      return createJsonReply(response)(
        415,
        createApiError("invalid_content_type"),
      );
    const access = await resolveAiSelectionAccess(
      capability,
      sharedAccessRoot,
      repositoryId,
      localRepositoryId,
      requestSignal,
      readSharedSession && {
        session,
        confirmManagement: management
          ? () =>
              matchesSecret(
                readManagementSession?.(incoming)?.formToken,
                management.formToken,
              )
          : null,
      },
    );
    if (requestSignal.aborted || response.destroyed) return;
    if (!access.authorize()) throw new Error("ai_selection_access_unavailable");
    let submission: Readonly<{
      config: unknown;
    }> | null = null;
    if (write) {
      const json = await readAdmittedJsonRequestBody(
        incoming,
        3 * 1_024 * 1_024 + 16 * 1_024,
        sharedAccessRoot ? session?.principal.userId : undefined,
        reserveSharedBody,
      );
      if (
        !json ||
        typeof json !== "object" ||
        Array.isArray(json) ||
        Object.keys(json).length !== 1 ||
        !Object.hasOwn(json, "config")
      )
        throw new Error("ai_selection_input_invalid");
      const { config } = json as Record<string, unknown>;
      if (config === null) throw new Error("ai_selection_input_invalid");
      submission = { config };
    }
    await waitForWorkTimer(0);
    if (requestSignal.aborted || response.destroyed) return;
    if (write && !access.authorize())
      throw new Error("ai_selection_access_unavailable");
    let result: AiSelectionReadResult | AiSelectionSaveResult;
    let selectionResource:
      | Omit<AiSelectionResourceResponse, "canSave">
      | undefined;
    let writeRepository: Repository | null = null;
    const catalog = getModelCatalog();
    if (submission) {
      const verification = getRepository(access.repositoryRoot);
      if (verification.status !== "completed")
        throw new Error("ai_selection_access_unavailable");
      writeRepository = verification.capability;
      dispatched = true;
      result = updateAiSelection(
        access,
        writeRepository,
        submission,
        catalog.catalog,
      );
    } else {
      readingSelection = true;
      const selection = readRepositoryAiSelection(
        access.repositoryRoot,
        catalog.catalog,
      );
      result = selection;
      readingSelection = false;
      selectionResource = {
        selection,
        catalog,
        additionalHosts: projectAiSelectionNetworkHosts(access.repositoryRoot),
      };
    }
    await waitForWorkTimer(0);
    if (requestSignal.aborted || response.destroyed) return;
    const currentManagement =
      selectionResource && sharedAccessRoot && access.canWrite
        ? readManagementSession?.(incoming)
        : undefined;
    const canSave =
      access.canWrite &&
      (sharedAccessRoot === undefined ||
        (session !== null &&
          currentManagement !== undefined &&
          currentManagement !== null &&
          currentManagement.principal.userId === session.principal.userId &&
          currentManagement.principal.accountBindingId ===
            session.principal.accountBindingId));
    if (!access.authorize(writeRepository ?? undefined))
      throw new Error("ai_selection_access_unavailable");
    const reply = createJsonReply(response, {
      head: incoming.method === "HEAD",
    });
    const failure = classifyAiSelectionFailure(
      result.status,
      "reason" in result ? result.reason : undefined,
      Boolean(writeRepository),
      "setupFailure" in result ||
        ("recoveryId" in result && result.recoveryId !== undefined),
    );
    if (failure)
      return reply(
        failure.status,
        createApiError(
          failure.error,
          failure.includeDetails ? result : undefined,
        ),
      );
    return reply(
      200,
      selectionResource ? { ...selectionResource, canSave } : result,
    );
  } catch (error) {
    if (requestSignal.aborted || response.destroyed) return;
    if (error instanceof GitHostLinkRequired) {
      closeRejectedSharedBody(incoming, response);
      return createJsonReply(response, { head: incoming.method === "HEAD" })(
        403,
        createApiError(error.reason),
      );
    }
    if (error instanceof SharedBodyAdmissionUnavailable) {
      closeRejectedSharedBody(incoming, response);
      return createJsonReply(response)(
        503,
        createApiError("request_body_capacity_unavailable"),
      );
    }
    if (error instanceof RequestBodyTooLarge) {
      response.setHeader("Connection", "close");
      return sendResponseBody(
        response,
        "application/json; charset=utf-8",
        JSON.stringify(createApiError("request_body_too_large")),
        false,
        413,
      );
    }
    const denied =
      error instanceof Error &&
      error.message === "ai_selection_access_unavailable";
    createJsonReply(response, { head: incoming.method === "HEAD" })(
      dispatched || readingSelection
        ? 503
        : incoming.method === "PUT" && !denied
          ? 400
          : 403,
      createApiError(
        dispatched || readingSelection
          ? "ai_selection_outcome_unconfirmed"
          : "ai_selection_request_rejected",
      ),
    );
  }
}

/** HTMLと固定資産だけを配信し、文脈・認可は専用APIに任せる。 @trace ARCH-000012 */
export function serveWorkbenchAsset({
  response,
  requestSignal,
  method,
  requestPath,
  mode,
  assets,
}: Readonly<{
  response: ServerResponse;
  requestSignal: AbortSignal;
  method: string;
  requestPath: string;
  mode: "repository" | "shared";
  assets: WorkbenchAssets;
}>): boolean {
  if (method !== "GET" && method !== "HEAD") return false;
  if (requestSignal.aborted || response.destroyed) return true;
  const asset = readStaticAsset(requestPath, assets);
  if (asset) {
    sendResponseBody(
      response,
      asset.contentType,
      asset.body,
      method === "HEAD",
    );
  } else if (workbenchPagePaths.includes(requestPath)) {
    sendResponseBody(
      response,
      "text/html; charset=utf-8",
      assets.document,
      method === "HEAD",
    );
  } else if (requestPath === healthOperation.path) {
    sendResponseBody(
      response,
      "application/json; charset=utf-8",
      serializeServerHealth(mode),
      method === "HEAD",
    );
  } else {
    return false;
  }
  return true;
}

export function secureCookieName(origin: URL, name: string): string {
  return origin.protocol === "https:" ? `__Host-${name}` : name;
}

/** 同じCookie属性を通常ログイン・管理セッション・ログアウトで使う。 */
export function createSessionCookieHeader(
  origin: URL,
  name: string,
  value: string,
  path: string,
  seconds: number,
) {
  const secure = origin.protocol === "https:";
  return `${secureCookieName(origin, name)}=${value}; Path=${secure ? "/" : path}; Max-Age=${seconds}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}
