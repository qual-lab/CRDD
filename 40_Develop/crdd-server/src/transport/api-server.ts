/**
 * WorkbenchのExpress構成、HTTP要求受付とListenerの終了を扱う。
 *
 * @packageDocumentation
 * @responsibility 公開Origin検査を先行し、従来と同じURL解釈から明示Routeと未移管の処理へ接続する。
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @boundary HTTP前段・Express Route・既存Workbench要求処理。
 * @effect 解析済みURLを絶対URLとして保持し、Pathの再解釈を避けて許可されたHandlerへ一回渡す。
 * @security Body解析・認可Cache・Session・静的fallbackを追加せず、未知入力は既存の拒否へ接続する。
 */

import type {
  IncomingMessage,
  RequestListener,
  ServerResponse,
} from "node:http";
import { setTimeout } from "node:timers/promises";
import {
  type AccessRole,
  type AccountAccessPrincipal,
  type AuthorizedRepository,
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
  readRepositoryAiSelection,
} from "@qual-lab/crdd-configuration-model";
import type {
  PortfolioProjection,
  TopicMeetingListQuery,
} from "@qual-lab/crdd-document-model";
import { recordIdPatterns } from "@qual-lab/crdd-document-model/record-identity";
import {
  getRepository,
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import express from "express";
import {
  BrowserPrincipalRejected,
  createAccessViewResponse,
  executeManagementOperation,
  issueUserInvitation,
  observeAuthorizedManifest,
  registerSharedRepository,
  resolveSharedDevelopmentAccess,
  resolveSharedRepositories,
  type SharedAccessSession,
  type SharedRepositoryAccess,
  type SharedRepositoryTarget,
} from "../service/access.ts";
import {
  type AiRequestSnapshot,
  type AiRequests,
  type AiSession,
  type AiSessionOperation,
  type ObservedAiSelection,
  prepareAiRequestStart,
} from "../service/ai-request.ts";
import {
  canManageAiSelection,
  resolveAiSelectionAccess,
  updateAiSelection,
} from "../service/configuration.ts";
import { readRepositoryExecutionActivity } from "../service/execution-activity.ts";
import {
  RESOURCE_ID,
  RESOURCE_ID_SOURCE,
  UUID_V4,
} from "../service/identity.ts";
import type { PublicLoginProvider } from "../service/login-providers.ts";
import {
  createPortfolioPage,
  type ProjectPageResponse,
  type ProjectViewData,
  readArtifactMarkdown,
  readArtifactSelection,
  readAuthorizedOwnerArtifactCatalog,
  readLocalProjectPortfolio,
  readProjectViewData,
  readSharedProjectPortfolio,
  summarizeProjectPortfolio,
} from "../service/project-context.ts";
import { resolveLocalWorkspaceAccess } from "../service/repository-scope.ts";
import { matchesSecret } from "../service/secret.ts";
import { managementSessionLifetimeSeconds } from "../service/session.ts";
import {
  createLocalRecords,
  createSharedRecords,
  readRecordWrite,
} from "../service/records.ts";
import { prepareWorkspaceOperation } from "../service/workspace-dispatch.ts";
import {
  isWorkspaceRead,
  WorkspaceObservationFailure,
} from "../service/workspace-request.ts";
import {
  closeRejectedSharedBody,
  createApiError,
  createJsonReply,
  createSharedBodyAdmission,
  hasContentType,
  hasRequestBody,
  isApiPath,
  matchesActionToken,
  matchesRequestHost,
  matchesRequestOrigin,
  RequestBodyTooLarge,
  type ReserveSharedBody,
  readAdmittedJsonRequestBody,
  readJsonRequestBody,
  readRouteMethod,
  requestFailureStatus,
  resourcePathPattern,
  SharedBodyAdmissionUnavailable,
  sendResponseBody,
  setResponseHeaders,
  validatePublicOriginRequest,
} from "./api-http.ts";
import {
  classifyAiRequestStartFailure,
  classifyAiSelectionFailure,
  classifyManagementWriteFailure,
  classifyRecordWriteFailure,
  classifyWorkspaceWriteFailure,
  classifyWorkspaceObservationFailure,
} from "./api-outcome.ts";
import {
  type ClientSessionAccess,
  clientLoginRoute,
  clientSessionPaths,
  createSessionCookieHeader,
  gitConnectionRoute,
  gitConnectionsRoute,
  managementCookie,
} from "./api-session.ts";
import {
  type MainViewResponse,
  SERVER_HEALTH_CONTRACT,
  SERVER_HEALTH_PATH,
  type WorkbenchConnectionState,
  type WorkbenchPresentationState,
} from "./api-types.ts";
import {
  aiRequestReadRoutes,
  aiRequestWriteRoutes,
  aiSelectionRoute,
  artifactResources,
  executionActivityRoute,
  executionDefinitionResources,
  executionStateRoute,
  executionWriteRoutes,
  projectContextRoutes,
  RECORD_PAGE_LIMIT,
  repositoryFilesRoutes,
  repositoryResourcePath,
  repositoryWriteRoutes,
  topicMeetingResources,
  workbenchContextPath,
  workspaceResources,
} from "./operation-catalog.ts";

function serializeServerHealth(mode: "repository" | "shared"): string {
  return JSON.stringify({
    contract: SERVER_HEALTH_CONTRACT,
    status: "ready",
    mode,
  });
}

const CSS_PATH = "/workbench.css";
const LOGO_PATH = "/assets/crdd-brand-icon.jpg";
const CLIENT_ASSET_PATH = "/assets/workbench-client.js";
const workbenchViewResource = {
  method: "get",
  path: "/api/workbench/overview",
} as const;
/** 概要はRepository指定だけを受ける。空指定と重複を拒否する。 */
function overviewRepositoryId(url: URL, required: boolean) {
  const query = url.searchParams;
  if (
    [...query.keys()].some((name) => name !== "repositoryId") ||
    query.getAll("repositoryId").length > 1
  )
    return undefined;
  const candidate = query.get("repositoryId");
  return candidate === null
    ? required
      ? undefined
      : null
    : RESOURCE_ID.test(candidate)
      ? candidate
      : undefined;
}
const aiSelectionResources = [
  { method: "get", path: aiSelectionRoute },
  { method: "put", path: aiSelectionRoute },
] as const;
const aiRequestReadResources = Object.values(aiRequestReadRoutes).map(
  (path) => ({ method: "get", path }) as const,
);
const clientSessionResources = [
  { method: "post", path: clientLoginRoute },
  { method: "post", path: `${clientLoginRoute}/invitation` },
  { method: "get", path: clientSessionPaths.session },
  { method: "delete", path: clientSessionPaths.session },
] as const;
const managementSessionLifecycleResources = [
  { method: "post", path: clientSessionPaths.management },
  { method: "delete", path: clientSessionPaths.management },
] as const;
const gitConnectionResources = [
  { method: "get", path: gitConnectionsRoute },
  { method: "get", path: gitConnectionRoute },
  { method: "post", path: gitConnectionRoute },
  { method: "delete", path: gitConnectionRoute },
] as const;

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

/** Workspace操作と受付のメソッド・パスを対応付けるクライアント向けの型。 */
export type WorkspaceHttpRoutes = {
  readonly [Route in (typeof workspaceResources)[number] as Route["operation"]]: RegisteredHttpRoute<Route>;
};

/** 画面から利用するHTTP経路。値の正本はExpressが参照する登録表。 */
export type WorkbenchHttpRoute =
  | RegisteredHttpRoute<
      | (typeof workspaceResources)[number]
      | (typeof repositoryWriteRoutes)[number]
      | (typeof aiSelectionResources)[number]
      | (typeof aiRequestReadResources)[number]
      | (typeof aiRequestWriteRoutes)[number]
      | (typeof clientSessionResources)[number]
      | (typeof managementSessionLifecycleResources)[number]
      | (typeof managementSessionResources)[number]
      | (typeof topicMeetingResources)[number]
      | (typeof gitConnectionResources)[number]
      | typeof workbenchViewResource
    >
  | HttpRoute<"GET", typeof workbenchContextPath>
  | HttpRoute<"GET", typeof executionActivityRoute>
  | HttpRoute<
      "GET",
      (typeof repositoryFilesRoutes)[keyof typeof repositoryFilesRoutes]
    >
  | HttpRoute<"GET", (typeof artifactResources)[keyof typeof artifactResources]>
  | HttpRoute<
      "GET",
      (typeof projectContextRoutes)[keyof typeof projectContextRoutes]
    >;
const executionActivityPath = resourcePathPattern(executionActivityRoute);
const aiSelectionPath = resourcePathPattern(aiSelectionRoute);
const currentAiRequestPath = resourcePathPattern(aiRequestReadRoutes.current);
const aiRequestDetailPath = resourcePathPattern(aiRequestReadRoutes.detail);
const aiRequestWritePaths = aiRequestWriteRoutes.map((route) => ({
  ...route,
  pattern: resourcePathPattern(route.path),
}));

/** AI依頼のリソース別書込みだけを既存の認可前段へ通す。 */
export function isAiRequestWritePath(method: string, path: string): boolean {
  return aiRequestWritePaths.some(
    (entry) =>
      entry.method.toUpperCase() === method && entry.pattern.test(path),
  );
}

/** AI依頼の照会用URLだけを表示や書込みの受付と分ける。 */
export function isAiRequestReadPath(path: string): boolean {
  return currentAiRequestPath.test(path) || aiRequestDetailPath.test(path);
}

/** AI選定を、起動先または明示された共有リポジトリの設定へ送る。 */
export function isAiSelectionPath(path: string): boolean {
  return aiSelectionPath.test(path);
}
const projectDetailPath = resourcePathPattern(projectContextRoutes.detail);
const projectResourcePath = resourcePathPattern(projectContextRoutes.project);
const changeArtifactPath = resourcePathPattern(artifactResources.change);
const ownerArtifactPath = resourcePathPattern(artifactResources.owner);

const topicMeetingPaths = topicMeetingResources.map((route) => ({
  ...route,
  match: resourcePathPattern(route.path),
}));

/** 起動時に読み終えた固定のWorkbench配信物。 @trace ARCH-000012 */
type WorkbenchAssets = Readonly<{
  document: Buffer;
  stylesheet: Buffer;
  logo: Buffer;
  clientScript: Buffer;
}>;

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
    workspaceResource?: RequestListener;
    executionDefinition?: RequestListener;
    repository: RequestListener;
    aiSelection: RequestListener;
    aiRequestObservation: RequestListener;
    aiRequestWrite: RequestListener;
    execution: RequestListener;
    executionActivity: RequestListener;
    repositoryFiles: RequestListener;
    clientSession?: RequestListener;
    changeManagementSession?: RequestListener;
    managementSession?: RequestListener;
    topicMeeting?: RequestListener;
    projectContext: RequestListener;
    artifact?: RequestListener;
    workbenchContext?: RequestListener;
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
  if (handlers.workspaceResource) {
    for (const { method, path } of workspaceResources) {
      register(method, path, handlers.workspaceResource);
    }
  }
  if (handlers.executionDefinition) {
    for (const { method, path } of Object.values(
      executionDefinitionResources,
    )) {
      register(method, path, handlers.executionDefinition);
    }
  }
  for (const { method, path } of repositoryWriteRoutes)
    register(method, path, handlers.repository);
  for (const { method, path } of aiSelectionResources)
    register(method, path, handlers.aiSelection);
  for (const { method, path } of aiRequestReadResources)
    register(method, path, handlers.aiRequestObservation);
  for (const { method, path } of aiRequestWriteRoutes)
    register(method, path, handlers.aiRequestWrite);
  register("get", executionStateRoute, handlers.execution);
  register("get", executionActivityRoute, handlers.executionActivity);
  for (const route of Object.values(repositoryFilesRoutes))
    register("get", route, handlers.repositoryFiles);
  for (const { path } of executionWriteRoutes)
    register("post", path, handlers.execution);
  if (handlers.clientSession) {
    const clientSession = handlers.clientSession;
    for (const { method, path } of clientSessionResources)
      register(method, path, clientSession);
    register("get", `${clientLoginRoute}/callback`, clientSession, false);
  }
  if (handlers.changeManagementSession) {
    for (const { method, path } of managementSessionLifecycleResources)
      register(method, path, handlers.changeManagementSession);
  }
  if (handlers.managementSession) {
    for (const { method, path } of managementSessionResources) {
      register(method, path, handlers.managementSession);
    }
  }
  for (const route of Object.values(projectContextRoutes)) {
    register("get", route, handlers.projectContext);
  }
  if (handlers.artifact)
    for (const route of Object.values(artifactResources))
      register("get", route, handlers.artifact);
  if (handlers.workbenchContext)
    register("get", workbenchContextPath, handlers.workbenchContext);
  if (handlers.topicMeeting)
    for (const { method, path } of topicMeetingResources) {
      register(method, path, handlers.topicMeeting);
    }
  if (handlers.gitConnection) {
    const gitConnection = handlers.gitConnection;
    for (const { method, path } of gitConnectionResources)
      register(method, path, gitConnection);
    register("get", `${gitConnectionRoute}/callback`, gitConnection, false);
  }
  for (const path of [
    "/",
    "/index.html",
    "/project",
    "/topic",
    "/meeting",
    "/change",
    "/owner-artifact",
    CSS_PATH,
    LOGO_PATH,
    CLIENT_ASSET_PATH,
    SERVER_HEALTH_PATH,
  ]) {
    register("get", path, handlers.view);
  }
  register(
    workbenchViewResource.method,
    workbenchViewResource.path,
    handlers.view,
  );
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
  const allowed = new Set([
    "cursor",
    "limit",
    "query",
    "states",
    "owner",
    "relation",
    "occurredFrom",
    "occurredTo",
    "pendingOnly",
    "sort",
  ]);
  for (const field of new Set(parameters.keys()))
    if (
      !allowed.has(field) ||
      (field !== "states" && parameters.getAll(field).length !== 1)
    )
      return null;
  const cursor = parameters.get("cursor");
  const limit = parameters.get("limit");
  const pendingOnly = parameters.get("pendingOnly");
  const sort = parameters.get("sort");
  if (
    (limit !== null &&
      (!/^[1-9][0-9]?$/u.test(limit) || Number(limit) > RECORD_PAGE_LIMIT)) ||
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

const workspaceResourcePatterns = workspaceResources.map(
  ({ method, path, operation }) => ({
    method,
    operation,
    match: new RegExp(
      `^${path.replace(":repositoryId", `(?<repositoryId>${RESOURCE_ID_SOURCE})`).replace(":workspaceId", "(?<workspaceId>[a-f0-9-]{36})")}$`,
      "u",
    ),
  }),
);

/** WorkspaceのHTTP操作をPathとMethodで決め、MCPと同じOwnerへ接続する。 */
export function createWorkspaceResourceHandler({
  getOrigin,
  repositoryRoot,
  accessRoot,
  readSharedSession,
  reserveSharedBody = createSharedBodyAdmission(),
}: Readonly<{
  getOrigin: () => URL | null;
  repositoryRoot: string;
  accessRoot: FilesystemStoreRoot | undefined;
  reserveSharedBody?: ReturnType<typeof createSharedBodyAdmission>;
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
    });
    const reply: typeof send = (status, payload) => {
      if (accessRoot && status >= 400)
        closeRejectedSharedBody(incoming, response);
      return send(status, payload);
    };
    if (signal.aborted || response.destroyed) return;
    const origin = getOrigin();
    if (!origin)
      return reply(503, createApiError("workspace_request_unavailable"));
    if (
      !matchesRequestHost(incoming, origin.host) ||
      !matchesRequestOrigin(incoming, origin.origin, "optional")
    )
      return reply(403, createApiError("request_rejected"));
    const url = new URL(incoming.url ?? "/", origin);
    const method = readRouteMethod(incoming.method)?.toLowerCase();
    const route = workspaceResourcePatterns.find(
      (entry) => entry.method === method && entry.match.test(url.pathname),
    );
    const groups = route?.match.exec(url.pathname)?.groups;
    if (!route || !groups?.repositoryId)
      return reply(400, createApiError("invalid_request"));
    const { repositoryId, workspaceId } = groups;
    const { operation } = route;
    const write = !isWorkspaceRead(operation);
    const discard = operation === "discard";
    let admittedWorkspace: Awaited<
      ReturnType<typeof resolveSharedDevelopmentAccess>
    > = null;
    let input: Record<string, unknown>;
    if (write) {
      if (
        (!discard && url.search) ||
        !matchesRequestOrigin(incoming, origin.origin)
      )
        return reply(403, createApiError("request_rejected"));
      const hosted = accessRoot ? readSharedSession?.(incoming) : null;
      if (accessRoot && !hosted) {
        response.setHeader("Connection", "close");
        return reply(401, createApiError("login_required"));
      }
      if (!discard && !hasContentType(incoming, "application/json"))
        return reply(415, createApiError("invalid_content_type"));
      const release =
        hosted && !discard
          ? reserveSharedBody(hosted.principal.userId)
          : undefined;
      if (hosted && !discard && !release) {
        response.setHeader("Connection", "close");
        return reply(503, createApiError("workspace_request_unavailable"));
      }
      try {
        if (accessRoot && hosted) {
          try {
            admittedWorkspace = await resolveSharedDevelopmentAccess(
              accessRoot,
              hosted,
              repositoryId,
              true,
              signal,
            );
          } catch {
            admittedWorkspace = null;
          }
          if (signal.aborted || response.destroyed) return;
          if (!admittedWorkspace?.authorize()) {
            response.setHeader("Connection", "close");
            return reply(404, createApiError("workspace_unavailable"));
          }
        }
        if (discard) {
          const queueId = url.searchParams.get("queueId");
          if (
            hasRequestBody(incoming) ||
            url.searchParams.size > (queueId === null ? 0 : 1)
          ) {
            closeRejectedSharedBody(incoming, response);
            return reply(400, createApiError("invalid_request"));
          }
          input = queueId === null ? {} : { queueId };
        } else {
          const body = await readJsonRequestBody(incoming, 16 * 1_024);
          if (!body || typeof body !== "object" || Array.isArray(body))
            return reply(400, createApiError("invalid_request"));
          input = { ...body };
        }
      } catch (error) {
        if (!signal.aborted && !response.destroyed)
          reply(
            requestFailureStatus(error, response),
            createApiError(
              error instanceof RequestBodyTooLarge
                ? "request_body_too_large"
                : "invalid_request",
            ),
          );
        return;
      } finally {
        release?.();
      }
    } else {
      if (
        [...new Set(url.searchParams.keys())].some(
          (key) => url.searchParams.getAll(key).length !== 1,
        )
      )
        return reply(400, createApiError("invalid_request"));
      input = Object.fromEntries(url.searchParams);
      if (operation === "list") {
        const limit = url.searchParams.get("limit");
        if (limit !== null && !/^[1-9]\d?$/u.test(limit))
          return reply(400, createApiError("invalid_request"));
        input.limit = limit === null ? 20 : Number(limit);
        input.cursor = url.searchParams.get("cursor");
      }
    }
    if (
      Object.hasOwn(input, "operation") ||
      Object.hasOwn(input, "repositoryId") ||
      Object.hasOwn(input, "projectId") ||
      (workspaceId && Object.hasOwn(input, "workspaceId"))
    )
      return reply(400, createApiError("invalid_request"));
    try {
      const hosted =
        accessRoot && !write ? readSharedSession?.(incoming) : null;
      if (accessRoot && !write && !hosted)
        return reply(401, createApiError("login_required"));
      const access = accessRoot
        ? write
          ? admittedWorkspace
          : hosted
            ? await resolveSharedDevelopmentAccess(
                accessRoot,
                hosted,
                repositoryId,
                write,
                signal,
              )
            : null
        : resolveLocalWorkspaceAccess(repositoryRoot, repositoryId, signal);
      if (signal.aborted || response.destroyed) return;
      if (!access) return reply(404, createApiError("workspace_unavailable"));
      const prepared = await prepareWorkspaceOperation(
        {
          ...input,
          ...(workspaceId && { workspaceId }),
          operation,
          projectId: access.projectId,
        },
        signal,
        undefined,
        "rest",
      );
      if (signal.aborted || response.destroyed) return;
      if (!prepared) return reply(400, createApiError("invalid_request"));
      const result = await (async () => {
        try {
          return await prepared.executeWorkspace(
            access.ownerRoot,
            access.projectId,
            prepared.command,
            access.authorize,
            signal,
          );
        } catch (error) {
          if (error instanceof WorkspaceObservationFailure) return error;
          throw error;
        }
      })();
      await setTimeout(0);
      if (signal.aborted || response.destroyed) return;
      if (!access.authorize()) throw new Error("workspace_result_unavailable");
      if (result instanceof WorkspaceObservationFailure) {
        const failure = classifyWorkspaceObservationFailure(result.reason);
        return reply(failure.status, createApiError(failure.error));
      }
      const { data } = result;
      if (write && data && typeof data === "object" && "status" in data) {
        if (data.status === "completed")
          return reply(operation === "create" ? 201 : 200, result);
        const failure = classifyWorkspaceWriteFailure(data);
        return reply(
          failure.status,
          createApiError(
            failure.error,
            failure.includeDetails ? result : undefined,
          ),
        );
      }
      reply(200, result);
    } catch {
      if (!signal.aborted && !response.destroyed)
        reply(
          503,
          createApiError(
            write ? "workspace_outcome_unconfirmed" : "workspace_unavailable",
          ),
        );
    }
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
    const origin = input.getOrigin();
    if (signal.aborted) return;
    if (
      !origin ||
      !matchesRequestHost(incoming, origin.host) ||
      !matchesRequestOrigin(incoming, origin.origin, "optional")
    )
      return reply(403, createApiError("request_rejected"));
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
          (name !== "limit" && name !== "cursor") ||
          url.searchParams.getAll(name).length !== 1,
      ) ||
      (limitText !== null && !/^(?:[1-9]|[1-4][0-9]|50)$/u.test(limitText))
    )
      return reply(400, createApiError("invalid_request"));
    try {
      const hosted = input.accessRoot && input.readSession?.(incoming);
      if (input.accessRoot && !hosted)
        return reply(401, createApiError("login_required"));
      const observation = await readRepositoryExecutionActivity(
        repositoryId,
        {
          limit: limitText === null ? 20 : Number(limitText),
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
        return reply(404, createApiError("execution_activity_unavailable"));
      return reply(200, observation);
    } catch {
      return reply(503, createApiError("execution_activity_unavailable"));
    }
  };
}

/** 概要やGitホストを読まずに単体の起動先と共有のログイン案内を返す。 @trace ARCH-000012 */
export function createWorkbenchContextHandler(input: {
  getOrigin: () => URL | null;
  accessRoot: FilesystemStoreRoot | undefined;
  localRepositoryId: string | undefined;
  actionToken: string;
  loginProviders: readonly PublicLoginProvider[] | undefined;
  readSession:
    | ((request: IncomingMessage) => SharedAccessSession | null)
    | undefined;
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
    if (url.pathname !== workbenchContextPath || url.search)
      return reply(400, createApiError("invalid_request"));
    const contract = "crdd/workbench/context/v1";
    if (input.accessRoot === undefined) {
      return input.localRepositoryId
        ? reply(200, {
            contract,
            mode: "single",
            repositoryId: input.localRepositoryId,
          })
        : reply(503, createApiError("project_context_unavailable"));
    }
    const signedIn = readBrowserAuthentication(
      input.accessRoot,
      input.readSession?.(incoming),
    );
    if (signedIn === null)
      return reply(503, createApiError("workbench_context_unavailable"));
    return reply(200, {
      contract,
      mode: "shared",
      access: createAccessViewResponse(
        input.actionToken,
        signedIn,
        input.loginProviders,
      ),
    });
  };
}

/** 本人確認の結果だけを返す。Gitホストや登録先の内容は観測しない。 */
function readBrowserAuthentication(
  root: FilesystemStoreRoot,
  session: SharedAccessSession | null | undefined,
): boolean | null {
  if (!session || session.isCurrent?.() === false) return false;
  const access = readCurrentAccess(root, session.principal);
  if (session.isCurrent?.() === false) return false;
  if (access.status === "completed") return true;
  return access.reason === "current_access_authentication_rejected"
    ? false
    : null;
}

/** 成果物の選択、認可および本文取得を画面取得から分離する。 @trace ARCH-000016 */
export function createArtifactResourceHandler(input: {
  getOrigin: () => URL | null;
  repositoryRoot: string;
  repository: Repository;
  accessRoot: FilesystemStoreRoot | undefined;
  localSurface: () => ProjectViewData | undefined;
  readSession:
    | ((incoming: IncomingMessage) => SharedAccessSession | null)
    | undefined;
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
    const repositoryId = change?.repositoryId ?? owner?.repositoryId;
    if (
      !repositoryId ||
      readRouteMethod(incoming.method) !== "GET" ||
      (change
        ? url.search !== ""
        : url.searchParams.size !== 1 || !url.searchParams.has("path"))
    )
      return reply(400, createApiError("artifact_input_invalid"));
    let selection: ReturnType<typeof readArtifactSelection>;
    try {
      selection = change
        ? readArtifactSelection("change", change.changeId ?? "")
        : readArtifactSelection("owner", url.searchParams.get("path") ?? "");
    } catch {
      return reply(400, createApiError("artifact_input_invalid"));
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
        const surface = input.localSurface();
        if (
          surface?.context.repositoryId !== repositoryId ||
          resolveVerifiedRepositoryRoot(input.repository) !==
            input.repositoryRoot
        )
          return reply(403, createApiError("artifact_access_unavailable"));
        authorizedObservation = true;
        const markdown = await readArtifactMarkdown(
          input.repositoryRoot,
          selection,
          surface.ownerArtifacts,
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
        selection.kind === "owner"
          ? await readAuthorizedOwnerArtifactCatalog(
              selected.root,
              selected.manifest,
              assertReadable,
            )
          : null;
      if (catalog !== null) assertCurrent();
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
      if (
        !authorizedObservation ||
        error instanceof ArtifactAuthorizationRejected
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
    const origin = input.getOrigin();
    if (
      !origin ||
      !matchesRequestHost(incoming, origin.host) ||
      !matchesRequestOrigin(incoming, origin.origin, "optional")
    )
      return reply(403, createApiError("request_rejected"));
    const url = new URL(incoming.url ?? "/", origin);
    const repositoryId = projectDetailPath.exec(url.pathname)?.groups
      ?.repositoryId;
    const projectId = projectResourcePath.exec(url.pathname)?.groups?.projectId;
    const list = url.pathname === projectContextRoutes.list;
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
            !["repositoryId", "q", "state", "cursor", "limit"].includes(key) ||
            query.getAll(key).length !== 1,
        ) ||
          (selectedRepository !== null &&
            !RESOURCE_ID.test(selectedRepository)) ||
          (state !== "" &&
            !["complete", "partial", "conflicting"].includes(state)) ||
          (requestedLimit !== null &&
            !/^(?:[1-9]|[1-4][0-9]|50)$/u.test(requestedLimit))))
    )
      return reply(400, createApiError("invalid_request"));
    const browserListing = list && selectedRepository === null;
    try {
      let portfolio: PortfolioProjection;
      let session: SharedAccessSession | null = null;
      if (!input.accessRoot) {
        portfolio =
          target?.repositoryId === undefined && input.portfolio
            ? input.portfolio
            : await readLocalProjectPortfolio(
                input.repositoryRoot,
                signal,
                target,
              );
      } else {
        session = input.readSession?.(incoming) ?? null;
        if (!session) return reply(401, createApiError("login_required"));
        portfolio = await readSharedProjectPortfolio(
          input.accessRoot,
          session,
          signal,
          target,
          browserListing ? { rejectRevokedPrincipal: true } : undefined,
        );
      }
      if (session?.isCurrent?.() === false)
        return browserListing
          ? reply(401, createApiError("login_required"))
          : reply(403, createApiError("request_rejected"));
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
          requestedLimit === null ? 20 : Number(requestedLimit),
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
      return project
        ? reply(200, project)
        : reply(404, createApiError("project_context_unavailable"));
    } catch (error) {
      if (error instanceof BrowserPrincipalRejected)
        return reply(401, createApiError("login_required"));
      return reply(503, createApiError("project_context_unavailable"));
    }
  };
}

/** 共有の文書操作をMCPと同じ外部ホスト認可へ接続する。 */
export function createTopicMeetingHandler(input: {
  getOrigin: () => URL | null;
  repositoryRoot: string;
  accessRoot: FilesystemStoreRoot | undefined;
  localContext?: ProjectViewData["context"] | undefined;
  onLocalWrite?: () => void;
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
    const outcomeId = fields?.outcomeId;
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
        return createLocalRecords(
          input.repositoryRoot,
          repositoryId,
          signal,
          input.localContext,
        );
      if (!session) return null;
      return createSharedRecords(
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
        const pathFields =
          operation === "promote"
            ? { topicId: recordId }
            : operation === "treat-outcome"
              ? { meetingId: recordId, outcomeId }
              : recordId
                ? { id: recordId }
                : {};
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
        const result = await records.write(action).finally(() => {
          if (!input.accessRoot) input.onLocalWrite?.();
        });
        if (signal.aborted || response.destroyed) return;
        if (!result) return reply(404, createApiError("record_unavailable"));
        if (result.status === "completed")
          return reply(operation === "create" ? 201 : 200, result);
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
    } catch {
      if (!signal.aborted && !response.destroyed)
        reply(503, createApiError("record_unavailable"));
    }
  };
}

/** 管理セッションを利用する読み取りと操作を、メソッドと対象リソースで固定する。 */
const managementSessionResources = [
  { method: "get", path: "/api/access/me", view: "current" },
  { method: "get", path: "/api/users", view: "users" },
  { method: "get", path: "/api/repositories", view: "registeredRepositories" },
  {
    method: "post",
    path: "/api/users",
    operation: "invite",
    fields: ["username", "role", "email"],
  },
  {
    method: "post",
    path: "/api/users/:userId/invitations",
    operation: "renew",
    fields: ["email"],
  },
  {
    method: "post",
    path: "/api/repositories",
    operation: "registerRepository",
    fields: ["repositoryId", "directory"],
  },
  {
    method: "patch",
    path: "/api/users/:userId",
    operation: "updateUserName",
    fields: ["username"],
  },
  {
    method: "put",
    path: "/api/users/:userId/role",
    operation: "updateUserRole",
    fields: ["currentRole", "nextRole"],
  },
  {
    method: "delete",
    path: repositoryResourcePath,
    operation: "unregisterRepository",
    fields: [],
  },
] as const;
const managementPatterns = managementSessionResources.map((resource) => ({
  resource,
  pattern: new RegExp(
    `^${resource.path.replace(/:(\w+)/gu, `(?<$1>${RESOURCE_ID_SOURCE})`)}$`,
    "u",
  ),
}));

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
      url.pathname !== clientSessionPaths.management ||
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
    readGitHost: import("../service/git-host.ts").ReadGitHost;
    readHostToken: (host: string) => string | null;
  } | null,
  gitHostingEnabled: boolean,
  readPrincipal: (request: IncomingMessage) => AccountAccessPrincipal | null,
  observeSessionBinding: (
    request: IncomingMessage,
  ) =>
    | { status: "completed"; account: { role: AccessRole } }
    | { status: "rejected" | "unavailable" },
  repositoryScope: import("../service/repository-scope.ts").RepositoryScope = () =>
    false,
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

/**
 * 起動済みのAI依頼一件の観測だけを応答する。
 * @trace ARCH-000015
 * @boundary 当該HTTP要求と既存AI依頼Owner。起動・取消・画面構築は実行しない。
 * @security 対象なしと未許可を区別して公開しない。結果は保存せず、取消後は応答しない。
 */
async function sendAiRequestObservation(
  response: ServerResponse,
  signal: AbortSignal,
  method: string,
  observe: () => Promise<ObservedAiSelection | null>,
): Promise<void> {
  if (signal.aborted || response.destroyed) return;
  setResponseHeaders(response);
  if (readRouteMethod(method) !== "GET") {
    response.setHeader("Allow", "GET, HEAD");
    createJsonReply(response)(405, createApiError("method_not_allowed"));
    return;
  }
  response.setHeader("Cache-Control", "no-store");
  let snapshot: AiRequestSnapshot | null;
  try {
    const result = await observe();
    if (signal.aborted || response.destroyed) return;
    snapshot = result?.canPublish() ? result.snapshot : null;
  } catch {
    if (signal.aborted || response.destroyed) return;
    createJsonReply(response, { head: method === "HEAD" })(
      503,
      createApiError("ai_request_outcome_unconfirmed"),
    );
    return;
  }
  if (signal.aborted || response.destroyed) return;
  if (snapshot === null) {
    createJsonReply(response, { head: method === "HEAD" })(
      403,
      createApiError("ai_request_rejected"),
    );
    return;
  }
  sendResponseBody(
    response,
    "application/json; charset=utf-8",
    JSON.stringify(snapshot),
    method === "HEAD",
  );
}

/** 固定された対象・資格で現在または指定した依頼を観測する。 @trace ARCH-000015 */
export async function handleAiRequestObservation({
  response,
  requestSignal,
  requestUrl,
  method,
  sharedAccessRoot,
  localRepositoryId,
  loginRequired,
  openSharedAiSession,
  aiRequests,
  presentation,
}: Readonly<{
  response: ServerResponse;
  requestSignal: AbortSignal;
  requestUrl: URL;
  method: string;
  sharedAccessRoot: FilesystemStoreRoot | undefined;
  localRepositoryId: string | undefined;
  loginRequired?: boolean;
  openSharedAiSession?:
    | ((
        repositoryId: string,
        operation: AiSessionOperation,
        signal: AbortSignal,
        observedRequestId?: string,
        expectedTarget?: SharedRepositoryTarget,
      ) => Promise<AiSession | null>)
    | undefined;
  aiRequests: AiRequests | undefined;
  presentation: Pick<WorkbenchPresentationState, "currentAiRequestId">;
}>): Promise<void> {
  if (loginRequired) {
    if (!requestSignal.aborted && !response.destroyed)
      createJsonReply(response, { head: method === "HEAD" })(
        401,
        createApiError("login_required"),
      );
    return;
  }
  await sendAiRequestObservation(response, requestSignal, method, async () => {
    if (requestUrl.search !== "") return null;
    const current = currentAiRequestPath.exec(requestUrl.pathname)?.groups;
    const target =
      current ?? aiRequestDetailPath.exec(requestUrl.pathname)?.groups;
    const repositoryId = target?.repositoryId;
    if (!repositoryId) return null;
    const session = openSharedAiSession
      ? await openSharedAiSession(
          repositoryId,
          current ? "view" : "read",
          requestSignal,
          target?.requestId,
        )
      : null;
    const owner = sharedAccessRoot
      ? session?.owner
      : repositoryId === localRepositoryId
        ? aiRequests
        : undefined;
    const readCurrentId = () =>
      sharedAccessRoot ? session?.currentId : presentation.currentAiRequestId;
    const requestId = current ? readCurrentId() : target?.requestId;
    if (!owner || !requestId) return null;
    const snapshot = await owner.observe(requestId, requestSignal);
    if (
      snapshot.requestId !== requestId ||
      (!current &&
        (snapshot.mode === null ||
          snapshot.reason === "coordinator_task_not_available"))
    )
      return null;
    return {
      snapshot,
      canPublish: () =>
        (!current || readCurrentId() === requestId) &&
        (!sharedAccessRoot || session?.authorize() === true),
    };
  });
}

/** 同じAI依頼Ownerへ、開始・現在表示への選択・取消を一回だけ配送する。 @trace ARCH-000015 */
export async function handleAiRequestWrite({
  incoming,
  response,
  requestSignal,
  requestUrl,
  origin,
  actionToken,
  sharedAccessRoot,
  localRepositoryId,
  openSharedAiSession,
  aiRequests,
  presentation,
  readSharedSession,
  reserveSharedBody = createSharedBodyAdmission(),
}: Parameters<typeof handleAiRequestObservation>[0] &
  Readonly<{
    incoming: IncomingMessage;
    origin: string | null;
    actionToken: string;
    readSharedSession?:
      | ClientSessionAccess["readSharedAccessSession"]
      | undefined;
    reserveSharedBody?: ReserveSharedBody;
    presentation: Pick<
      WorkbenchPresentationState,
      "currentAiRequestId" | "aiRequestSnapshot"
    >;
  }>): Promise<void> {
  let dispatched = false;
  const reply = createJsonReply(response, { signal: requestSignal });
  try {
    const route = aiRequestWritePaths.find(
      ({ method, pattern }) =>
        method.toUpperCase() === incoming.method &&
        pattern.test(requestUrl.pathname),
    );
    const path = route?.pattern.exec(requestUrl.pathname)?.groups;
    const repositoryId = path?.repositoryId;
    if (!route || !repositoryId || requestUrl.search)
      return reply(400, createApiError("ai_request_rejected"));
    if (
      !origin ||
      !matchesRequestOrigin(incoming, origin) ||
      !matchesRequestHost(incoming, new URL(origin).host)
    )
      return reply(403, createApiError("ai_request_rejected"));
    const intakeSession = sharedAccessRoot
      ? readSharedSession?.(incoming)
      : null;
    if (sharedAccessRoot && !intakeSession) {
      closeRejectedSharedBody(incoming, response);
      return reply(401, createApiError("login_required"));
    }
    if (!matchesActionToken(incoming, actionToken))
      return reply(403, createApiError("ai_request_rejected"));
    if (!hasContentType(incoming, "application/json"))
      return reply(415, createApiError("invalid_content_type"));
    const admitted =
      sharedAccessRoot && intakeSession
        ? await resolveSharedDevelopmentAccess(
            sharedAccessRoot,
            intakeSession,
            repositoryId,
            false,
            requestSignal,
          )
        : null;
    if (sharedAccessRoot) {
      if (requestSignal.aborted || response.destroyed) return;
      if (!admitted?.authorize()) {
        closeRejectedSharedBody(incoming, response);
        return reply(403, createApiError("ai_request_rejected"));
      }
    }
    const value = await readAdmittedJsonRequestBody(
      incoming,
      16 * 1024,
      intakeSession?.principal.userId,
      reserveSharedBody,
    );
    if (!value || typeof value !== "object" || Array.isArray(value))
      return reply(400, createApiError("ai_request_rejected"));
    const body = value as Record<string, unknown>;
    const { operation } = route;
    let command: Parameters<AiRequests["start"]>[0] | undefined;
    let requestId = path?.requestId;
    if (operation === "start") {
      if (
        Object.keys(body).some(
          (key) =>
            ![
              "requestId",
              "mode",
              "workType",
              "prompt",
              "allowedPaths",
              "workspaceId",
              "choice",
            ].includes(key),
        ) ||
        typeof body.mode !== "string" ||
        typeof body.prompt !== "string" ||
        (body.workType != null && typeof body.workType !== "string") ||
        (body.workspaceId != null && typeof body.workspaceId !== "string") ||
        (body.allowedPaths != null && typeof body.allowedPaths !== "string")
      )
        return reply(400, createApiError("ai_request_rejected"));
      command = prepareAiRequestStart(
        {
          requestId: typeof body.requestId === "string" ? body.requestId : "",
          mode: body.mode,
          prompt: body.prompt,
          workType: body.workType ?? null,
          workspaceId: body.workspaceId ?? null,
          allowedPaths: body.allowedPaths ?? "",
          explicitChoice: body.choice,
        },
        sharedAccessRoot ? "shared" : "local",
      );
    } else if (operation === "select") {
      if (Object.keys(body).length !== 1 || typeof body.requestId !== "string")
        return reply(400, createApiError("ai_request_rejected"));
      requestId = body.requestId;
    } else if (Object.keys(body).length !== 0) {
      return reply(400, createApiError("ai_request_rejected"));
    }
    if (!RESOURCE_ID.test(command?.requestId ?? requestId ?? ""))
      return reply(400, createApiError("ai_request_rejected"));
    if (requestSignal.aborted || response.destroyed) return;
    if (admitted && !admitted.authorize())
      return reply(403, createApiError("ai_request_rejected"));
    const session = openSharedAiSession
      ? await openSharedAiSession(
          repositoryId,
          command?.mode ?? (operation === "select" ? "select" : "cancel"),
          requestSignal,
          undefined,
          admitted ?? undefined,
        )
      : null;
    const owner = sharedAccessRoot
      ? session?.owner
      : repositoryId === localRepositoryId
        ? aiRequests
        : undefined;
    if (!owner) return reply(403, createApiError("ai_request_rejected"));
    const isCurrent = () =>
      !sharedAccessRoot ||
      (session?.authorize() === true && admitted?.authorize() === true);
    if (!isCurrent()) return reply(403, createApiError("ai_request_rejected"));
    const select = (id: string, snapshot: AiRequestSnapshot | null) => {
      if (session) session.currentId = id;
      else {
        presentation.currentAiRequestId = id;
        presentation.aiRequestSnapshot = snapshot;
      }
    };
    const locate = (id: string) =>
      response.setHeader(
        "Location",
        aiRequestReadRoutes.detail
          .replace(":repositoryId", encodeURIComponent(repositoryId))
          .replace(":requestId", encodeURIComponent(id)),
      );
    if (command) {
      dispatched = true;
      const result = await owner.start(command, requestSignal);
      if (!isCurrent())
        return reply(503, createApiError("ai_request_outcome_unconfirmed"));
      if (
        result.status === "accepted" &&
        result.requestId === command.requestId &&
        result.reason === null
      ) {
        // 切断は結果の公開だけを止め、Ownerが受理した同じ依頼の再照会を妨げない。
        select(result.requestId, null);
        if (!requestSignal.aborted && !response.destroyed)
          locate(result.requestId);
        return reply(202, result);
      }
      const failure = classifyAiRequestStartFailure(result, command.requestId);
      return reply(
        failure.status,
        createApiError(
          failure.error,
          failure.includeDetails ? result : undefined,
        ),
      );
    }
    if (!requestId) return reply(400, createApiError("ai_request_rejected"));
    const previous = await owner.observe(requestId, requestSignal);
    if (
      previous.requestId !== requestId ||
      previous.mode === null ||
      previous.reason === "coordinator_task_not_available" ||
      requestSignal.aborted ||
      response.destroyed ||
      !isCurrent()
    )
      return reply(403, createApiError("ai_request_rejected"));
    if (operation === "select") {
      select(requestId, previous);
      return reply(200, previous);
    }
    if (session && previous.mode === "workspace_edit" && !session.canWrite)
      return reply(403, createApiError("ai_request_rejected"));
    dispatched = true;
    const cancelled = await owner.cancel(requestId, requestSignal);
    if (
      cancelled.requestId !== requestId ||
      cancelled.mode === null ||
      cancelled.reason === "coordinator_task_not_available" ||
      !isCurrent()
    )
      return reply(503, createApiError("ai_request_outcome_unconfirmed"));
    const currentId = session
      ? session.currentId
      : presentation.currentAiRequestId;
    if (currentId === null || currentId === requestId)
      select(requestId, cancelled);
    if (!requestSignal.aborted && !response.destroyed) locate(requestId);
    return reply(202, cancelled);
  } catch (error) {
    if (
      !requestSignal.aborted &&
      !response.destroyed &&
      error instanceof SharedBodyAdmissionUnavailable
    ) {
      closeRejectedSharedBody(incoming, response);
      return reply(503, createApiError("request_body_capacity_unavailable"));
    }
    if (
      !requestSignal.aborted &&
      !response.destroyed &&
      error instanceof RequestBodyTooLarge
    )
      return reply(
        requestFailureStatus(error, response),
        createApiError("request_body_too_large"),
      );
    return dispatched
      ? reply(503, createApiError("ai_request_outcome_unconfirmed"))
      : reply(400, createApiError("ai_request_rejected"));
  }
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
    if (
      sharedAccessRoot !== undefined &&
      session &&
      write &&
      (!management ||
        management.principal.userId !== session.principal.userId ||
        management.principal.accountBindingId !==
          session.principal.accountBindingId)
    )
      return createJsonReply(response, { head: incoming.method === "HEAD" })(
        403,
        createApiError("ai_selection_request_rejected"),
      );
    if (
      write &&
      (!origin ||
        !matchesRequestHost(incoming, new URL(origin).host) ||
        !matchesRequestOrigin(incoming, origin) ||
        !matchesActionToken(incoming, actionToken))
    )
      return createJsonReply(response)(403, createApiError("request_rejected"));
    if (write && !hasContentType(incoming, "application/json"))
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
    await setTimeout(0);
    if (requestSignal.aborted || response.destroyed) return;
    if (write && !access.authorize())
      throw new Error("ai_selection_access_unavailable");
    let result: AiSelectionReadResult | AiSelectionSaveResult;
    let writeRepository: Repository | null = null;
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
        getModelCatalog().catalog,
      );
    } else {
      readingSelection = true;
      result = readRepositoryAiSelection(
        access.repositoryRoot,
        getModelCatalog().catalog,
      );
      readingSelection = false;
    }
    await setTimeout(0);
    if (requestSignal.aborted || response.destroyed) return;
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
    return reply(200, result);
  } catch (error) {
    if (requestSignal.aborted || response.destroyed) return;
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

/**
 * 単体表示・固定配信を元のGET／HEAD契約で処理する。
 * @responsibility Owner観測・表示構築・応答の順序と現在状態の参照を維持する。
 * @trace ARCH-000012
 * @input 当該要求の応答・Signal・URL、既存の表示値・Owner・設定と読取り済みAsset。
 * @returns 表示処理と当該Ownerの終了を待つPromise。
 * @precondition 共通Origin・Artifact Query・接続形態ごとの前段を元の順序で実行済みである。
 * @postcondition 操作の成否は操作の応答で伝え、表示要求では消費しない。
 * @effect 既存Reader・AI Ownerの観測とHTTP応答。
 * @failure 元の拒否・観測不能・例外を維持し、資格や自由なError本文を公開しない。
 * @invariant 観測不能を正常空へ補完せず、結果不明から再送やrollbackを推定しない。
 * @boundary Workbench HTTPから既存の表示・観測Ownerへの接続。
 * @security 現在認可の読取り時点と公開前照合を維持し、起動Rootへ権限を補完しない。
 * @concurrency 同じ要求Signalと終了Promiseを維持し、await後は現在の設定・状態を同じ参照から読む。
 */
export async function handleRepositoryView({
  response,
  requestSignal,
  method,
  requestUrl,
  requestPath,
  repositoryRoot,
  capability,
  portfolio,
  connectionState,
  presentation: currentPresentation,
  aiRequests,
  actionToken,
  configuration,
  assets,
}: Readonly<{
  response: ServerResponse;
  requestSignal: AbortSignal;
  method: string;
  requestUrl: URL;
  requestPath: string;
  repositoryRoot: string;
  capability: Repository;
  portfolio: PortfolioProjection | undefined;
  connectionState: WorkbenchConnectionState;
  presentation: WorkbenchPresentationState;
  aiRequests: AiRequests | undefined;
  actionToken: string;
  configuration: Readonly<{ sharedAccessRoot?: FilesystemStoreRoot }>;
  assets: WorkbenchAssets;
}>): Promise<void> {
  const staticAsset = readStaticAsset(requestPath, assets);
  const presentation =
    method === "HEAD" ? { ...currentPresentation } : currentPresentation;
  let body: string | Buffer;
  let contentType: string;
  if (requestPath === "/api/workbench/overview") {
    const selected = overviewRepositoryId(requestUrl, false);
    if (selected === undefined)
      return createJsonReply(response, {
        signal: requestSignal,
        head: method === "HEAD",
      })(400, createApiError("invalid_request"));
    if (presentation.projectSurface === undefined)
      throw new Error("workbench_repository_access_unavailable");
    if (
      selected !== null &&
      selected !== presentation.projectSurface.context.repositoryId
    )
      return createJsonReply(response, {
        signal: requestSignal,
        head: method === "HEAD",
      })(404, createApiError("workbench_context_unavailable"));
    // 更新印はサーバー内の投影キャッシュを更新するためのもの。利用者向け通知ではない。
    // 並行GETは同じ更新を観測でき、後から立った別の印は先行GETで消さない。
    const pendingRecordRefresh = presentation.pendingRecordRefresh;
    let currentProjectSurface = presentation.projectSurface;
    if (pendingRecordRefresh !== undefined) {
      currentProjectSurface = await readProjectViewData(repositoryRoot);
      if (requestSignal.aborted || response.destroyed) return;
      if (presentation.pendingRecordRefresh === pendingRecordRefresh) {
        presentation.projectSurface = currentProjectSurface;
        delete presentation.pendingRecordRefresh;
      }
    }
    if (aiRequests !== undefined && presentation.currentAiRequestId !== null) {
      try {
        presentation.aiRequestSnapshot = await aiRequests.observe(
          presentation.currentAiRequestId,
        );
      } catch {
        presentation.aiRequestSnapshot = Object.freeze({
          requestId: presentation.currentAiRequestId,
          mode: presentation.aiRequestSnapshot?.mode ?? "read_only_advice",
          executionSelection:
            presentation.aiRequestSnapshot?.executionSelection ?? null,
          status: "unknown",
          resultAvailable: false,
          reason: "observation_failed",
          facts: Object.freeze([]),
          sharedAnalysis: Object.freeze([]),
          additionalInferences: Object.freeze([]),
          nextOptions: Object.freeze([]),
        });
      }
    }
    const selectedRepositoryId = undefined;
    const baseModel = readMainViewData(
      currentProjectSurface,
      portfolio !== undefined,
      actionToken,
      connectionState,
      getModelCatalog(),
      true,
      aiRequests,
      presentation.aiRequestSnapshot,
      selectedRepositoryId,
    );
    let network = null;
    if (aiRequests !== undefined) {
      const owner = await import("@qual-lab/crdd-coordinator");
      if (requestSignal.aborted || response.destroyed) return;
      if (resolveVerifiedRepositoryRoot(capability) !== repositoryRoot)
        throw new Error("workbench_repository_unavailable");
      network = owner.readRepositoryNetworkHosts(capability);
    }
    const clientModel = {
      ...baseModel,
      aiRequest: {
        ...baseModel.aiRequest,
        additionalHosts:
          network?.status === "ready" ? network.additionalHosts : null,
      },
    };
    body = JSON.stringify(clientModel);
    contentType = "application/json; charset=utf-8";
  } else if (
    requestPath === "/" ||
    requestPath === "/index.html" ||
    requestPath === "/project" ||
    requestPath === "/topic" ||
    requestPath === "/meeting"
  ) {
    body = assets.document;
    contentType = "text/html; charset=utf-8";
  } else if (requestPath === "/change") {
    body = assets.document;
    contentType = "text/html; charset=utf-8";
  } else if (requestPath === "/owner-artifact") {
    body = assets.document;
    contentType = "text/html; charset=utf-8";
  } else if (staticAsset !== null) {
    body = staticAsset.body;
    contentType = staticAsset.contentType;
  } else if (requestPath === SERVER_HEALTH_PATH) {
    body = serializeServerHealth(
      configuration.sharedAccessRoot === undefined ? "repository" : "shared",
    );
    contentType = "application/json; charset=utf-8";
  } else {
    setResponseHeaders(response);
    response.statusCode = 404;
    response.end(method === "HEAD" ? undefined : "not_found\n");
    return;
  }
  sendResponseBody(response, contentType, body, method === "HEAD");
}

/**
 * 共有表示を処理し、未処理の場合だけ元の受付へ返す。
 * @responsibility 既存の現在集合・本文・活動・AI観測と公開前認可の順序を維持する。
 * @trace ARCH-000012
 * @input 当該要求の応答・Signal・URL、既存の表示値・Owner・設定と読取り済みAsset。
 * @returns 応答済みまたは取消・切断終了ならtrue、未知Pathで未処理ならfalse。
 * @precondition 共通Origin・Artifact Query・接続形態ごとの前段を元の順序で実行済みである。
 * @postcondition 未知Pathは元の共有Allowlistへ戻し、正常表示や404へ置換しない。
 * @effect 既存Reader・AI Ownerの観測とHTTP応答。単体表示の通知は消費しない。
 * @failure 元の拒否・観測不能・例外を維持し、資格や自由なError本文を公開しない。
 * @invariant 観測不能を正常空へ補完せず、結果不明から再送やrollbackを推定しない。
 * @boundary Workbench HTTPから既存の表示・観測Ownerへの接続。
 * @security 現在認可の読取り時点と公開前照合を維持し、起動Rootへ権限を補完しない。
 * @concurrency 同じ要求Signalと終了Promiseを維持し、await後は現在の設定・状態を同じ参照から読む。
 */
export async function handleSharedView({
  response,
  requestSignal,
  method,
  requestUrl,
  requestPath,
  shared,
  actionToken,
  configuration,
  observeSharedAiSelection,
  assets,
}: Readonly<{
  response: ServerResponse;
  requestSignal: AbortSignal;
  method: string;
  requestUrl: URL;
  requestPath: string;
  shared?:
    | Readonly<{
        root: FilesystemStoreRoot;
        session: SharedAccessSession;
        hasManagementSession: () => boolean;
      }>
    | undefined;
  actionToken: string;
  configuration: Readonly<{
    sharedAiRequestsFactory?: unknown;
  }>;
  observeSharedAiSelection?:
    | ((
        session: SharedAccessSession,
        target: AuthorizedRepository,
        signal: AbortSignal,
      ) => Promise<ObservedAiSelection | null>)
    | undefined;
  assets: WorkbenchAssets;
}>): Promise<boolean> {
  const staticAsset = readStaticAsset(requestPath, assets);
  let localBody: string | Buffer | undefined;
  let localContentType = "text/html; charset=utf-8";
  if (
    requestPath === "/" ||
    requestPath === "/index.html" ||
    requestPath === "/project" ||
    requestPath === "/topic" ||
    requestPath === "/meeting" ||
    requestPath === "/change" ||
    requestPath === "/owner-artifact" ||
    requestPath === "/api/workbench/overview"
  ) {
    const selectedId =
      requestPath === "/api/workbench/overview"
        ? overviewRepositoryId(requestUrl, true)
        : null;
    const unavailable = () => {
      if (isApiPath(requestPath))
        return createJsonReply(response, { head: method === "HEAD" })(
          403,
          createApiError("workbench_context_unavailable"),
        );
      setResponseHeaders(response);
      response.statusCode = 403;
      response.end(
        method === "HEAD" ? undefined : "local_repository_access_unavailable\n",
      );
    };
    if (selectedId === undefined) {
      createJsonReply(response, {
        signal: requestSignal,
        head: method === "HEAD",
      })(400, createApiError("invalid_request"));
      return true;
    }
    let hosted: SharedRepositoryAccess | null = null;
    let repositories: readonly AuthorizedRepository[] = [];
    const requireCurrentSharedAccess = (reuseOriginConfiguration = false) => {
      if (!hosted) return;
      for (const repository of hosted.repositories) {
        hosted.assertDirectory(repository);
        if (observeAuthorizedManifest(repository) !== "current")
          throw new Error("workbench_selected_content_unavailable");
      }
      hosted.assertCurrent(hosted.repositories, reuseOriginConfiguration);
    };
    if (shared && selectedId !== null) {
      try {
        const access = await resolveSharedRepositories(
          shared.root,
          shared.session,
          requestSignal,
          selectedId,
          "read",
          { captureOriginConfiguration: true },
        );
        hosted = access;
        if (!access) throw new Error("workbench_selected_content_unavailable");
        repositories = access.repositories;
      } catch {
        if (!requestSignal.aborted && !response.destroyed) unavailable();
        return true;
      }
    }
    let selectedAi: ObservedAiSelection | null = null;
    let model: MainViewResponse | undefined;
    if (
      requestPath === "/api/workbench/overview" &&
      selectedId !== null &&
      selectedId !== ""
    ) {
      try {
        if (!shared || !hosted)
          throw new Error("workbench_selected_content_unavailable");
        const selected =
          repositories.find((entry) => entry.repositoryId === selectedId) ??
          null;
        if (!selected)
          throw new Error("workbench_selected_content_unavailable");
        requireCurrentSharedAccess(true);
        const write = hosted.canWrite(selectedId);
        const root = selected.root;
        const verification = getRepository(root);
        if (verification.status !== "completed")
          throw new Error("workbench_selected_content_unavailable");
        const assertReadable = () => {
          if (requestSignal.aborted || response.destroyed)
            throw new Error("workbench_selected_content_unavailable");
          hosted.assertDirectory(selected);
        };
        const assertCurrentReadAccess = () => {
          if (requestSignal.aborted || response.destroyed)
            throw new Error("workbench_selected_content_unavailable");
          requireCurrentSharedAccess(true);
        };
        const projectData = await readProjectViewData(
          root,
          assertReadable,
          assertCurrentReadAccess,
        );
        if (requestSignal.aborted || response.destroyed) return true;
        assertReadable();
        if (
          projectData.context.repositoryId !== selected.repositoryId ||
          projectData.context.projectId !== selected.manifest.projectId
        )
          throw new Error("workbench_selected_content_unavailable");
        await setTimeout(0);
        if (requestSignal.aborted || response.destroyed) return true;
        assertCurrentReadAccess();
        selectedAi =
          (await observeSharedAiSelection?.(
            shared.session,
            selected,
            requestSignal,
          )) ?? null;
        if (requestSignal.aborted || response.destroyed) return true;
        assertCurrentReadAccess();
        const mayReadSelection = canManageAiSelection(
          shared.root,
          shared.session,
        );
        const canManageSelection =
          mayReadSelection && write && shared.hasManagementSession();
        model = readMainViewData(
          projectData,
          true,
          actionToken,
          "portfolio_available",
          mayReadSelection ? getModelCatalog() : null,
          canManageSelection,
          undefined,
          null,
          selectedId,
          write,
          write ? ["prepare", "unprepare"] : [],
        );
        if (requestSignal.aborted || response.destroyed) return true;
        model = {
          ...model,
          workspaceAccess: write ? "write" : "read",
          aiRequest: {
            additionalHosts: null,
            configured: configuration.sharedAiRequestsFactory !== undefined,
            snapshot: null,
            notice: null,
          },
        };
        if (resolveVerifiedRepositoryRoot(verification.capability) !== root)
          throw new Error("workbench_selected_content_unavailable");
      } catch {
        if (requestSignal.aborted || response.destroyed) return true;
        unavailable();
        return true;
      }
    }
    if (requestSignal.aborted || response.destroyed) return true;
    if (requestPath === "/api/workbench/overview") {
      try {
        requireCurrentSharedAccess();
        if (selectedAi?.canPublish() && model)
          model = {
            ...model,
            aiRequest: { ...model.aiRequest, snapshot: selectedAi.snapshot },
          };
      } catch {
        if (!requestSignal.aborted && !response.destroyed) unavailable();
        return true;
      }
      if (model) localBody = JSON.stringify(model);
    } else {
      localBody = assets.document;
    }
    if (requestPath === "/api/workbench/overview")
      localContentType = "application/json; charset=utf-8";
  } else if (staticAsset !== null) {
    localBody = staticAsset.body;
    localContentType = staticAsset.contentType;
  } else if (requestPath === SERVER_HEALTH_PATH) {
    localBody = serializeServerHealth("shared");
    localContentType = "application/json; charset=utf-8";
  }
  if (localBody !== undefined) {
    if (requestSignal.aborted || response.destroyed) return true;
    sendResponseBody(response, localContentType, localBody, method === "HEAD");
    return true;
  }
  return false;
}

/**
 * 本番Readerを同じ位置で呼び、主画面の非秘密Modelを構築する。
 * @responsibility Record本文・Relationと観測済みの表示状態を結合する。
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @input 既存のProject投影、ページ・検索条件、表示用Owner／結果。
 * @returns 現行の固定契約に従う主画面Model。
 * @precondition 呼出し側が対象Repositoryの入力・現在認可を検査する。
 * @effect N/A: 概要の値を組み立てるだけ。
 * @failure Reader例外を呼出し側へ伝播する。
 * @invariant Snapshotを認可根拠へ昇格せず、観測結果を別要求へcacheしない。
 * @boundary 本番ReaderとBrowserへの表示Model。
 * @security 資格・内部保存情報・Root AuthorityをModelへ追加しない。
 * @concurrency 同じ引数の読取り順を維持し、先行観測や並列化を追加しない。
 */
function readMainViewData(
  projectData: ProjectViewData,
  portfolioAvailable: boolean,
  actionToken: string,
  connectionState: WorkbenchConnectionState,
  aiSelectionCatalog: MainViewResponse["aiSelectionCatalog"],
  aiSelectionManagementAllowed: boolean,
  aiRequests: AiRequests | undefined,
  aiRequestSnapshot: AiRequestSnapshot | null,
  selectedRepositoryId?: string,
  recordActionsConfigured = connectionState === "repository",
  repositoryActions: MainViewResponse["repositoryActions"] = connectionState ===
  "repository"
    ? repositoryWriteRoutes.map(({ operation }) => operation)
    : [],
): MainViewResponse {
  return Object.freeze({
    contract: "crdd/workbench/view/v1",
    view: "main",
    actionToken,
    projectData,
    portfolioAvailable,
    connection: Object.freeze({
      state: connectionState,
    }),
    selectedRepositoryId: selectedRepositoryId ?? null,
    recordActionsConfigured,
    repositoryActions,
    aiSelectionCatalog,
    aiSelectionManagement: Object.freeze({
      allowed: aiSelectionManagementAllowed,
    }),
    aiRequest: Object.freeze({
      configured: aiRequests !== undefined,
      additionalHosts: null,
      snapshot: aiRequestSnapshot,
      notice: null,
    }),
  });
}
