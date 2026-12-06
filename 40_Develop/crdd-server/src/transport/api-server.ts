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
import { isIP } from "node:net";
import { setTimeout } from "node:timers/promises";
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
  type RepositoryProjectContext,
  type TopicMeetingListQuery,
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
  executeManagementOperation,
  GitHostLinkRequired,
  issueUserInvitation,
  observeAuthorizedManifest,
  readSharedGitHostLink,
  registerSharedRepository,
  resolveSharedDevelopmentAccess,
  resolveSharedRepositories,
  type SharedAccessSession,
} from "../service/access.ts";
import {
  resolveAiSelectionAccess,
  updateAiSelection,
} from "../service/configuration.ts";
import { readRepositoryExecutionActivity } from "../service/execution-activity.ts";
import {
  RESOURCE_ID,
  RESOURCE_ID_SOURCE,
  UUID_V4,
} from "../service/identity.ts";
import {
  bindLocalMilestoneRepository,
  createPortfolioPage,
  observeSharedProjectPortfolio,
  type ProjectPageResponse,
  readArtifactMarkdown,
  readArtifactSelection,
  readAuthorizedOwnerArtifactCatalog,
  readAuthorizedRepositoryMilestone,
  readLocalProjectPortfolio,
  summarizeProjectPortfolio,
} from "../service/project-context.ts";
import {
  createLocalRecords,
  createSharedRecords,
  readRecordWrite,
} from "../service/records.ts";
import { matchesSecret } from "../service/secret.ts";
import { managementSessionLifetimeSeconds } from "../service/session.ts";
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
  classifyAiSelectionFailure,
  classifyManagementWriteFailure,
  classifyRecordWriteFailure,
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
  type AiSelectionResourceResponse,
  SERVER_HEALTH_CONTRACT,
  SERVER_HEALTH_PATH,
  type SingleSessionResponse,
} from "./api-types.ts";
import {
  aiSelectionRoute,
  artifactResources,
  executionActivityRoute,
  projectContextRoutes,
  RECORD_PAGE_LIMIT,
  repositoryResourcePath,
  repositoryWriteRoutes,
  topicMeetingResources,
  workDefinitionResources,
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
const workbenchPagePaths: readonly string[] = [
  "/",
  "/index.html",
  "/project",
  "/topic",
  "/meeting",
  "/change",
  "/owner-artifact",
];
const aiSelectionResources = [
  { method: "get", path: aiSelectionRoute },
  { method: "put", path: aiSelectionRoute },
] as const;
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

/** 画面から利用するHTTP経路。値の正本はExpressが参照する登録表。 */
export type WorkbenchHttpRoute =
  | RegisteredHttpRoute<
      | (typeof workDefinitionResources)[number]
      | (typeof repositoryWriteRoutes)[number]
      | (typeof aiSelectionResources)[number]
      | (typeof clientSessionResources)[number]
      | (typeof managementSessionLifecycleResources)[number]
      | (typeof managementSessionResources)[number]
      | (typeof topicMeetingResources)[number]
      | (typeof gitConnectionResources)[number]
    >
  | HttpRoute<"GET", typeof executionActivityRoute>
  | HttpRoute<"GET", (typeof artifactResources)[keyof typeof artifactResources]>
  | HttpRoute<
      "GET",
      (typeof projectContextRoutes)[keyof typeof projectContextRoutes]
    >;
const executionActivityPath = resourcePathPattern(executionActivityRoute);
const aiSelectionPath = resourcePathPattern(aiSelectionRoute);
/** AI選定を、起動先または明示された共有リポジトリの設定へ送る。 */
export function isAiSelectionPath(path: string): boolean {
  return aiSelectionPath.test(path);
}
const projectDetailPath = resourcePathPattern(projectContextRoutes.detail);
const projectResourcePath = resourcePathPattern(projectContextRoutes.project);
const changeArtifactPath = resourcePathPattern(artifactResources.change);
const ownerArtifactPath = resourcePathPattern(artifactResources.owner);
const milestoneListPath = resourcePathPattern(artifactResources.milestones);
const milestonePath = resourcePathPattern(artifactResources.milestone);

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
  if (handlers.executionDefinition) {
    for (const { method, path } of [...workDefinitionResources]) {
      register(method, path, handlers.executionDefinition);
    }
  }
  for (const { method, path } of repositoryWriteRoutes)
    register(method, path, handlers.repository);
  for (const { method, path } of aiSelectionResources)
    register(method, path, handlers.aiSelection);
  register("get", executionActivityRoute, handlers.executionActivity);
  if (handlers.clientSession) {
    const clientSession = handlers.clientSession;
    for (const { method, path } of clientSessionResources)
      register(method, path, clientSession);
    register("get", `${clientLoginRoute}/callback`, clientSession, false);
  }
  if (!shared && handlers.singleSession)
    register("get", clientSessionPaths.session, handlers.singleSession);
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
    ...workbenchPagePaths,
    CSS_PATH,
    LOGO_PATH,
    CLIENT_ASSET_PATH,
    SERVER_HEALTH_PATH,
  ]) {
    register("get", path, handlers.view);
  }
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
    } catch (error) {
      if (error instanceof GitHostLinkRequired)
        return reply(403, createApiError(error.reason));
      return reply(503, createApiError("execution_activity_unavailable"));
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
    if (url.pathname !== clientSessionPaths.session || url.search)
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
        ? repositoryWriteRoutes.map(({ operation }) => operation)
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
    const milestoneList = milestoneListPath.exec(url.pathname)?.groups;
    const milestoneDetail = milestonePath.exec(url.pathname)?.groups;
    const milestoneRequest = milestoneList ?? milestoneDetail;
    const milestoneId = milestoneDetail?.milestoneId;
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
      return reply(400, createApiError("artifact_input_invalid"));
    if (milestoneRequest) {
      const session = input.accessRoot
        ? input.readSession?.(incoming)
        : undefined;
      if (input.accessRoot && !session)
        return reply(401, createApiError("login_required"));
      const scope =
        input.accessRoot && session
          ? ({ kind: "shared", root: input.accessRoot, session } as const)
          : localMilestoneRepository;
      if (!scope) return reply(503, createApiError("milestone_unavailable"));
      const result = await readAuthorizedRepositoryMilestone(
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
      if (result.status === "unlinked")
        return reply(403, createApiError("git_host_link_required"));
      if (result.status === "blocked")
        return reply(403, createApiError("artifact_access_unavailable"));
      return reply(
        result.status === "missing" ? 404 : 503,
        createApiError("milestone_unavailable"),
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
        if (!session) return reply(401, createApiError("login_required"));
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
      if (!project)
        return reply(404, createApiError("project_context_unavailable"));
      if (repositoryId !== undefined && workspaceAccess !== undefined)
        response.setHeader("X-CRDD-Workspace-Access", workspaceAccess);
      return reply(200, project);
    } catch (error) {
      if (error instanceof GitHostLinkRequired)
        return reply(403, createApiError(error.reason));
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
        const result = await records.write(action).finally(() => {});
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
    await setTimeout(0);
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
    await setTimeout(0);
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
  } else if (requestPath === SERVER_HEALTH_PATH) {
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
