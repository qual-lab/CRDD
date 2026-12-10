/**
 * Workbenchの起動構成と本番HTTP接続。
 *
 * @packageDocumentation
 * @responsibility 検証済み起動構成から表示・操作のOwnerとHTTP受付を接続し、終了を所有する。
 * @trace ARCH-000005
 * @trace ARCH-000004
 * @trace ARCH-000007
 * @trace ARCH-000009
 * @trace ARCH-000010
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @trace ARCH-000015
 * @trace ARCH-000017
 * @boundary CLI配下の内部起動とloopback HTTP・既存専門Ownerの構成境界。
 * @effect localhost Listenerを開始・終了し、承認済みBrand Assetを読取る。
 * @security 外部Bind、任意Filesystem参照、Force Pushおよび未確認公開を許可せず、Credential管理は検証済み管理Contextの注入時だけ許可する。
 */

import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import type {
  IncomingMessage,
  RequestListener,
  ServerResponse,
} from "node:http";
import path from "node:path";
import {
  acceptInvitation,
  type FilesystemStoreRoot,
  readAccount,
  readFilesystemStoreDirectory,
} from "@qual-lab/crdd-access-management";
import { retireCompletedWorkRecords } from "@qual-lab/crdd-execution-model";
import { acquireLock, type LockResult } from "@qual-lab/crdd-lock";
import {
  getRepository,
  resolveVerifiedRepositoryRootFromWorkingDirectory,
} from "@qual-lab/crdd-version-control";
import {
  createGitHostConnections,
  type GitHostRuntime,
  gitHostConfigurationFailure,
  openGitHostExecutionAccess,
  type ReadGitHost,
} from "./git-host/host.ts";
import { ConfiguredGitHosts } from "./git-host/configuration.ts";
import {
  createWorkAttemptRuns,
  type WorkAttemptRuns,
} from "./service/attempt.ts";
import { inspectServerPublicOrigin } from "./service/configuration.ts";
import {
  captureWorkServerHost,
  identifyWorkServer,
  observeWorkServerOwner,
} from "./service/attempt-owner.ts";
import { readLocalProjectContextDocument } from "./service/project-context.ts";
import { captureLocalRepositoryFilesTarget } from "./service/repository.ts";
import {
  createLocalWorkDispatchRepositories,
  createLocalWorkObservationScope,
  createRepositoryScope,
  createSharedWorkDispatchRepositories,
  createSharedWorkObservationScope,
  type RepositoryScope,
} from "./service/scope.ts";
import {
  type ClientSessionAccess,
  createClientSessionHandler,
} from "./session/api-session.ts";
import { configureLoginProviders } from "./session/login-providers.ts";
import {
  type ConfiguredLoginProvider,
  createLogin,
  loginFailure,
  type PublicLoginProvider,
} from "./session/login.ts";
import type {
  EmbeddedMcpOAuthOptions,
  InspectMcpToken,
} from "./session/mcp-oauth.ts";
import {
  clientLoginPaths,
  gitHostConnectionPaths,
  healthOperation,
} from "./transport/catalog.ts";
import {
  type ApiServer,
  type CrddServerStartRequest,
  closeRejectedSharedBody,
  createApiApplication,
  createApiServer,
  createArtifactResourceHandler,
  createExecutionActivityHandler,
  createExecutionDefinitionHandler,
  createJsonReply,
  createManagementSessionHandler,
  createManagementSessionLifecycleHandler,
  createProjectContextHandler,
  createSharedBodyAdmission,
  createSingleSessionHandler,
  createTopicMeetingHandler,
  handleAiSelection,
  handleRepositoryAction,
  isAiSelectionPath,
  isApiPath,
  isRepositoryWritePath,
  matchesPublicDeploymentHeaders,
  type ReserveSharedBody,
  serveWorkbenchAsset,
  setResponseHeaders,
  type WorkbenchHandle,
  type WorkbenchStartRequest,
} from "./transport/http.ts";

const HOST = "127.0.0.1";
const CONTRACT: WorkbenchHandle["contract"] = "crdd/workbench/v1";

/** HTTP前段から個別処理へ渡す、要求内だけの接続情報。 */
interface PreparedRequest {
  readonly incoming: IncomingMessage;
  readonly response: ServerResponse;
  readonly requestSignal: AbortSignal;
  readonly method: string;
  readonly requestUrl: URL;
  readonly requestPath: string;
  readonly actionToken: string;
  readonly repositoryRoot: string;
  readonly sharedAccessRoot: WorkbenchStartRequest["sharedAccessRoot"];
  readonly origin: string | null;
}

type ServerShutdownHooks = Readonly<{
  bindListener?: (isCurrent: () => boolean) => void;
  stopStdio?: () => Promise<void>;
  onListenerLost?: () => void;
}>;

/**
 * Workbenchのlocalhost Production Shellを開始する。
 *
 * @responsibility 固定表示Route、公式ロゴ、Token付きRepository操作および任意構成のCredential管理だけを127.0.0.1へ公開し、ListenerとConnectionの終了を所有する。
 * @trace ARCH-000012
 * @input requestにRepository内の作業Directoryと任意Portを受け取る。
 * @returns 起動URL、Health URLおよび冪等な終了操作を持つHandleを返す。
 * @precondition workingDirectoryから検証済みRepository Rootを一意に解決できる。
 * @postcondition 成功時はloopback Listenerが一つ存在し、close後は所有Connectionを含めて終了する。
 * @effect localhost Listenerを開始し、公式Logo Assetを読取り、明示操作時だけ当該Repositoryを変更し得る。
 * @failure Root不正、Asset欠落、Bind失敗または観測不能時はErrorとし、未所有資源を残さない。
 * @invariant 任意Path、Directory一覧、Force Push、暗黙再送および未検証ContextからのCredential管理を提供しない。
 * @boundary BrowserとWorkbench Serverの直接境界。
 * @security hostは127.0.0.1固定であり、書込みRouteは起動ごとのTokenと固定Form Schemaを要求する。
 * @concurrency 複数Requestは独立処理し、closeが全所有Connectionを終了する。
 */
export async function startWorkbench(
  request: WorkbenchStartRequest,
  workAttemptRuns = createWorkAttemptRuns(),
  shutdownHooks?: ServerShutdownHooks,
): Promise<WorkbenchHandle> {
  if (request.sharedAccessRoot !== undefined)
    throw new Error("mcp_oauth_configuration_required");
  return startOwnedHttpServer(
    request,
    workAttemptRuns,
    undefined,
    shutdownHooks,
  );
}

/**
 * HTTPとMCPを一つのloopback Listenerへ明示接続する。
 * @responsibility 同じHostとOriginを確定し、各Protocolの正式受付へ生要求を排他的に渡す。
 * @trace ARCH-000012
 * @boundary Browser HTTP、MCP SDKおよび既存Host認証。
 * @security BearerとWorkbenchの許可を相互代用せず、異なるOrigin設定・Host欠測なら起動しない。
 * @concurrency 共通Listenerの停止・取消・joinは既存のHTTP起動Ownerが所有する。
 */
export async function startCrddServer(
  request: CrddServerStartRequest,
  shutdownHooks?: ServerShutdownHooks,
): Promise<WorkbenchHandle> {
  const { mcpPublicOrigin, mcpOAuth, ...http } = request;
  if (!http.sharedAccessRoot)
    throw new Error("workbench_shared_access_required");
  if (
    inspectServerPublicOrigin(http.publicOrigin, "workbench")?.origin !==
    inspectServerPublicOrigin(mcpPublicOrigin, "mcp")?.origin
  )
    throw new Error("crdd_server_public_origin_mismatch");
  if (mcpOAuth === undefined)
    throw new Error("mcp_oauth_configuration_required");
  if (!mcpOAuth || !http.loginProviders)
    throw new Error("mcp_oauth_configuration_invalid");
  if (!ConfiguredGitHosts.count(http.gitHosts))
    throw gitHostConfigurationFailure("git_hosts_configuration_required");
  return startOwnedHttpServer(
    http,
    createWorkAttemptRuns(),
    mcpOAuth,
    shutdownHooks,
  );
}

class StartupCleanupUnconfirmed extends Error {}

/** 認可状態を共有するServerだけが、保存領域を終了確定まで占有する。 */
async function startOwnedHttpServer(
  request: WorkbenchStartRequest,
  workAttemptRuns: WorkAttemptRuns,
  mcpOAuth?: EmbeddedMcpOAuthOptions,
  shutdownHooks?: ServerShutdownHooks,
): Promise<WorkbenchHandle> {
  if (request.sharedAccessRoot === undefined)
    return startHttpServer(
      request,
      workAttemptRuns,
      mcpOAuth,
      undefined,
      shutdownHooks,
    );
  let acquired: LockResult;
  try {
    acquired = acquireLock({
      directory: readFilesystemStoreDirectory(request.sharedAccessRoot),
      name: "shared-server.lock",
      identity: "crdd-server:shared-server",
    });
  } catch {
    throw new Error("shared_server_lock_unavailable");
  }
  if (acquired.status !== "acquired")
    throw new Error(
      acquired.reason === "lock_exists"
        ? "shared_server_lock_occupied"
        : "shared_server_lock_unavailable",
    );
  const { lock } = acquired;
  let handle: WorkbenchHandle;
  try {
    handle = await startHttpServer(
      request,
      workAttemptRuns,
      mcpOAuth,
      () => lock.assertLive(),
      shutdownHooks,
    );
  } catch (error) {
    if (!lock.release(error instanceof StartupCleanupUnconfirmed))
      throw new Error("shared_server_lock_cleanup_unconfirmed");
    throw error;
  }
  let closing: Promise<void> | undefined;
  return Object.freeze({
    ...handle,
    close: () => {
      closing ??= (async () => {
        try {
          await handle.close();
        } catch (error) {
          if (!lock.release(true))
            throw new Error("shared_server_lock_cleanup_unconfirmed");
          throw error;
        }
        if (!lock.release())
          throw new Error("shared_server_lock_cleanup_unconfirmed");
      })();
      return closing;
    },
  });
}

/** リポジトリと明示された公開設定を、待受開始前に確定する。 @trace ARCH-000012 */
function inspectStartup(
  request: WorkbenchStartRequest,
  mcpOAuth?: EmbeddedMcpOAuthOptions,
) {
  const allowedStartFields = new Set([
    "workingDirectory",
    "publicOrigin",
    "port",
    "apiDocumentation",
    "portfolio",
    "sharedAccessRoot",
    "loginProviders",
    "gitHosts",
    "sharedRepositoryRoots",
    "sharedSessionLimits",
  ]);
  if (Object.keys(request).some((field) => !allowedStartFields.has(field)))
    throw new Error("workbench_configuration_invalid");
  const publicOrigin = inspectServerPublicOrigin(
    request.publicOrigin,
    "workbench",
  );
  if (
    request.apiDocumentation !== undefined &&
    (request.apiDocumentation !== true ||
      publicOrigin !== null ||
      request.sharedAccessRoot !== undefined)
  )
    throw new Error("crdd_api_documentation_requires_local_mode");
  if (publicOrigin && request.sharedAccessRoot === undefined)
    throw new Error("workbench_shared_access_required");
  const port = request.port ?? 0;
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw new Error("workbench_port_invalid");
  if (
    mcpOAuth !== undefined &&
    (!request.loginProviders || request.sharedAccessRoot === undefined)
  )
    throw new Error("mcp_oauth_configuration_invalid");
  if (
    request.loginProviders !== undefined &&
    (!request.loginProviders ||
      request.sharedAccessRoot === undefined ||
      (!publicOrigin && port === 0))
  )
    throw loginFailure("login_configuration_invalid");
  const loginProviders =
    request.loginProviders === undefined
      ? undefined
      : configureLoginProviders(request.loginProviders);
  const gitHosts = request.gitHosts;
  const gitHostingEnabled = ConfiguredGitHosts.count(gitHosts) > 0;
  if (gitHostingEnabled && loginProviders === undefined)
    throw gitHostConfigurationFailure(
      "git_host_connection_requires_client_login",
    );
  const repositoryScope = gitHostingEnabled
    ? createRepositoryScope(request.sharedRepositoryRoots ?? [])
    : () => false;
  const gitRuntimes = ConfiguredGitHosts.createHosts(gitHosts);
  const gitHostByName = new Map(gitRuntimes.map((host) => [host.host, host]));
  const readGitHost = (host: string) => gitHostByName.get(host);
  if (request.sharedAccessRoot !== undefined && request.portfolio !== undefined)
    throw new Error("server_shared_sources_conflicting");
  const repositoryRoot = resolveVerifiedRepositoryRootFromWorkingDirectory(
    request.workingDirectory,
  );
  return {
    publicOrigin,
    port,
    loginProviders,
    repositoryScope,
    gitRuntimes,
    readGitHost,
    repositoryRoot,
  };
}

/** 固定の配布物を読む。欠落時は待受を開始しない。 @trace ARCH-000012 */
async function readWorkbenchAssets() {
  const logoPath = new URL(
    "../../../04_UI/assets/brand/crdd-brand-icon-512x512.jpg",
    import.meta.url,
  );
  const logo = await readFile(logoPath).catch(() => null);
  if (logo === null) throw new Error("workbench_official_logo_unavailable");
  const clientDistribution = path.join(
    import.meta.dirname,
    "..",
    "..",
    "workbench-ui",
    "dist",
    "client",
  );
  const assets = await Promise.all([
    readFile(path.join(clientDistribution, "index.html")),
    readFile(path.join(clientDistribution, "workbench.css")),
    readFile(path.join(clientDistribution, "assets", "workbench-client.js")),
  ])
    .then(([document, stylesheet, clientScript]) => ({
      document,
      stylesheet,
      clientScript,
      logo,
    }))
    .catch(() => null);
  if (assets === null) throw new Error("workbench_client_asset_unavailable");
  return assets;
}

/** HTTP起動と、明示構成された場合だけMCPへの分岐を所有する。 @trace ARCH-000012 */
async function startHttpServer(
  request: WorkbenchStartRequest,
  workAttemptRuns: WorkAttemptRuns,
  mcpOAuth?: EmbeddedMcpOAuthOptions,
  sharedServerIsCurrent?: () => boolean,
  shutdownHooks?: ServerShutdownHooks,
): Promise<WorkbenchHandle> {
  const {
    publicOrigin,
    port,
    loginProviders,
    repositoryScope,
    gitRuntimes,
    readGitHost,
    repositoryRoot,
  } = inspectStartup(request, mcpOAuth);
  const assets = await readWorkbenchAssets();
  const verification = getRepository(repositoryRoot);
  if (verification.status !== "completed")
    throw new Error("workbench_repository_root_invalid");
  const initialProjectContext =
    request.sharedAccessRoot === undefined
      ? await readLocalProjectContextDocument(repositoryRoot)
      : undefined;
  const localFilesTarget = captureLocalRepositoryFilesTarget(
    repositoryRoot,
    initialProjectContext,
  );
  const portfolio = request.portfolio;
  const actionToken = randomBytes(32).toString("base64url");
  const transport = createApiServer();
  const server = transport.server;
  const publicLoginProviders = loginProviders?.map(({ id, displayName }) =>
    Object.freeze({ id, displayName }),
  );
  const accessRoot = request.sharedAccessRoot;
  const readMaintenanceScope = accessRoot
    ? sharedServerIsCurrent &&
      createSharedWorkObservationScope(
        accessRoot,
        repositoryScope,
        sharedServerIsCurrent,
      )
    : createLocalWorkObservationScope(repositoryRoot);
  // 取り出し役の見回りは、作業観測の紐付けや起動時の保存先の有無に依存しない。
  const readDispatchRepositories = accessRoot
    ? sharedServerIsCurrent &&
      createSharedWorkDispatchRepositories(
        accessRoot,
        repositoryScope,
        sharedServerIsCurrent,
      )
    : createLocalWorkDispatchRepositories(
        verification.capability,
        repositoryRoot,
      );
  const reserveSharedBody = createSharedBodyAdmission();
  const shared =
    loginProviders && publicLoginProviders && accessRoot && mcpOAuth
      ? await createSharedTransport({
          transport,
          accessRoot,
          origin: publicOrigin ?? new URL(`http://${HOST}:${port}`),
          publicOrigin,
          loginProviders,
          publicLoginProviders,
          actionToken,
          gitRuntimes,
          readGitHost,
          repositoryScope,
          sessionLimits: request.sharedSessionLimits,
          mcpOAuth,
          workAttemptRuns,
          reserveSharedBody,
        })
      : undefined;
  const readSharedSession = shared?.session.readSharedAccessSession;
  const readManagementSession = shared?.session.readManagement;
  const clearInvalidSessionCookies = shared?.session.clearInvalidCookies;
  /**
   * 個別Routeより先に既存の要求前段を実行する。
   * @responsibility Artifact入力・資格抽出・接続確認・通常認証・共有AI／GET・共有操作経路の順序を保持する。
   * @trace ARCH-000012
   * @input 当該要求・応答とHTTP Ownerの要求専用Signal。
   * @returns 個別処理へ継続する局所入力、または処理済みを表すundefined。
   * @precondition Applicationが公開Originと同じURL解釈を確認済みである。
   * @postcondition 処理済み要求を後続へ渡さず、別要求の資格・Rootを再利用しない。
   * @effect 当該要求の接続確認、認可観測、共有GET・明示共有AI操作が発生し得る。
   * @failure 現行の固定拒否または取消を維持し、未確認を成功へ補完しない。
   * @invariant 接続専用操作を通常認証の後ろへ移動しない。
   * @boundary Applicationの要求前段と個別Route。
   * @security Body・Owner操作の前に用途別入力と現在認可を確認する。
   * @concurrency 前段の待機も同じ要求Promiseに含め、共有GET等の結果公開前に取消・現在認可を再確認する。
   */
  const prepareRequest = async (
    incoming: IncomingMessage,
    response: ServerResponse,
    requestSignal: AbortSignal,
  ): Promise<PreparedRequest | undefined> => {
    const method = incoming.method ?? "";
    const requestUrl = new URL(incoming.url ?? "/", `http://${HOST}`);
    const requestPath = requestUrl.pathname;
    const rejectRepositoryAccess = () => {
      if (isApiPath(requestPath))
        return createJsonReply(response, { head: method === "HEAD" })(403, {
          error: "request_rejected",
        });
      setResponseHeaders(response);
      response.statusCode = 403;
      response.end(
        method === "HEAD" ? undefined : "local_repository_access_unavailable\n",
      );
    };
    if (request.sharedAccessRoot !== undefined) {
      const repositoryWrite = isRepositoryWritePath(method, requestPath);
      if (
        serveWorkbenchAsset({
          response,
          requestSignal,
          method,
          requestPath,
          mode: "shared",
          assets,
        })
      )
        return;
      const sharedActionRoute =
        ((method === "GET" || method === "HEAD" || method === "PUT") &&
          isAiSelectionPath(requestPath)) ||
        repositoryWrite;
      if (!sharedActionRoute) {
        rejectRepositoryAccess();
        return;
      }
    }
    const address = server.address();
    return {
      incoming,
      response,
      requestSignal,
      method,
      requestUrl,
      requestPath,
      actionToken,
      repositoryRoot,
      sharedAccessRoot: request.sharedAccessRoot,
      origin:
        publicOrigin?.origin ??
        (address && typeof address !== "string"
          ? `http://${HOST}:${address.port}`
          : null),
    };
  };
  /**
   * 既存の起動Ownerと当該要求を単体表示受付へ接続する。
   * @responsibility 起動済みの同じOwner・設定・表示状態を渡し、入力や状態を複製しない。
   * @trace ARCH-000012
   * @input 共通前段を終えた当該要求。
   * @returns 表示受付の終了を待つPromise。
   * @precondition HTTP Ownerが同じ要求の取消と終了を追跡している。
   * @postcondition 受付が既存表示値を同じ参照から読む。
   * @effect 既存表示受付を一回呼ぶ。
   * @failure 既存受付の例外を外側HTTP Ownerへ伝播する。
   * @invariant Owner・Session・設定を新設せず、Root公開APIを増やさない。
   * @boundary 起動Compositionと単体表示受付。
   * @security 資格・認可を新しい共有状態へ保存しない。
   * @concurrency 同じ要求Promiseで表示受付の終了を待つ。
   */
  /**
   * 表示・観測と静的配信、未知入力の固定処置を実行する。
   * @responsibility 移管済み操作を二重実行せず、表示・観測と固定拒否を維持する。
   * @trace ARCH-000012
   * @input 当該要求の前段を完了した入力Context。
   * @returns 表示・観測と応答の終了を待つPromise。
   * @precondition 接続専用操作・共有GET等で応答済みの場合は呼ばれない。
   * @postcondition 現行の表示・観測と未知Method／Pathの拒否を保持する。
   * @effect 表示用Readerと既存AI Ownerの観測、GET通知の消費、HTTP応答が発生し得る。
   * @failure 表示・観測の既存拒否を維持し、外側が予期しない例外を固定500へ変換する。
   * @invariant fallbackの存在をRoute移行完了とは表示しない。
   * @boundary Workbench受付と表示GET／HEAD・静的配信・固定拒否。
   * @security 前段の当該要求資格だけを使用し、起動Rootへ暗黙に権限を補完しない。
   * @concurrency 同じ要求SignalとOwner joinを継続し、遅延応答を現在の成功へ変換しない。
   */
  const handleFallback = async (context: PreparedRequest): Promise<void> => {
    const { response, method } = context;
    if (serveWorkbenchAsset({ ...context, mode: "repository", assets })) return;
    setResponseHeaders(response);
    response.statusCode = 404;
    response.end(method === "HEAD" ? undefined : "not_found\n");
  };
  /**
   * 共通前段と個別操作を一つのHTTP lifecycleへ接続する。
   * @responsibility 前段が応答済みなら終了し、継続時だけ選択したHandlerを一回呼ぶ。
   * @trace ARCH-000012
   * @input 当該要求の局所入力を処理する非同期Handler。
   * @returns HTTP Ownerの取消・joinに接続済みの要求Listener。
   * @precondition Handlerは操作処理の終了を同じPromiseで待つ。
   * @postcondition 前段と個別処理の待機を一回だけ追跡し、二重応答・二重配送を起こさない。
   * @effect 当該要求の前段と選択操作を実行するListenerを生成する。
   * @failure 前段・操作の拒否を維持し、予期しない例外はHTTP Ownerへ伝播する。
   * @invariant 前段の資格Contextを次要求や永続状態へ保持しない。
   * @boundary Express RouteとWorkbench要求前段・操作。
   * @security 現在認可を通らない個別操作の接続を作らない。
   * @concurrency 同じ要求Controller・Promiseを使い、取消後のOwner終了を待つ。
   */
  const bindRequest = (handler: (context: PreparedRequest) => Promise<void>) =>
    transport.handleRequest(async (incoming, response, requestSignal) => {
      const prepared = await prepareRequest(incoming, response, requestSignal);
      if (
        prepared !== undefined &&
        !requestSignal.aborted &&
        !response.destroyed
      ) {
        await handler(prepared);
      }
    });
  const getOrigin = () => {
    const address = server.address();
    return (
      publicOrigin ??
      (address && typeof address !== "string"
        ? new URL(`http://${HOST}:${address.port}`)
        : null)
    );
  };
  const app = createApiApplication(
    {
      executionDefinition: transport.handleRequest(
        createExecutionDefinitionHandler({
          getOrigin,
          capability: verification.capability,
          accessRoot,
          readSharedSession,
          reserveSharedBody,
          workAttemptRuns,
          actionToken,
          localFilesTarget,
        }),
      ),
      view: bindRequest(handleFallback),
      aiSelection: bindRequest((context) =>
        handleAiSelection({
          ...context,
          capability: verification.capability,
          localRepositoryId: initialProjectContext?.repositoryId,
          readSharedSession,
          readManagementSession,
          reserveSharedBody,
        }),
      ),
      repository: bindRequest((context) =>
        handleRepositoryAction({
          ...context,
          readSharedSession,
          localRepositoryId: initialProjectContext?.repositoryId,
          capability: verification.capability,
          reserveSharedBody,
        }),
      ),
      ...shared?.routes,
      ...(accessRoot === undefined && {
        singleSession: transport.handleRequest(
          createSingleSessionHandler({
            getOrigin,
            capability: verification.capability,
            repositoryRoot,
            repositoryId: initialProjectContext?.repositoryId,
            actionToken,
            portfolioAvailable: portfolio !== undefined,
          }),
        ),
      }),
      topicMeeting: transport.handleRequest(
        createTopicMeetingHandler({
          getOrigin,
          repositoryRoot,
          accessRoot,
          localContext: initialProjectContext,
          readSession: readSharedSession,
          reserveSharedBody,
        }),
      ),
      projectContext: transport.handleRequest(
        createProjectContextHandler({
          getOrigin,
          repositoryRoot,
          accessRoot,
          portfolio,
          startupContext: initialProjectContext,
          readSession: readSharedSession,
        }),
      ),
      artifact: transport.handleRequest(
        createArtifactResourceHandler({
          getOrigin,
          repositoryRoot,
          repository: verification.capability,
          accessRoot,
          localContext: initialProjectContext,
          readSession: readSharedSession,
        }),
      ),
      executionActivity: transport.handleRequest(
        createExecutionActivityHandler({
          getOrigin,
          repositoryRoot,
          accessRoot,
          readSession: readSharedSession,
        }),
      ),
      fallback: bindRequest(handleFallback),
    },
    publicOrigin,
    accessRoot !== undefined,
    clearInvalidSessionCookies,
  );
  const documentation =
    request.apiDocumentation === true
      ? await (
          await import("./transport/openapi.ts")
        ).createOpenApiDocumentation()
      : undefined;
  let draining = false;
  server.on("request", (incoming, response) => {
    if (!draining && !server.listening) stopAfterListenerLoss();
    const healthRead =
      URL.parse(incoming.url ?? "/", `http://${HOST}`)?.pathname ===
        healthOperation.path &&
      (incoming.method === "GET" || incoming.method === "HEAD");
    if (draining && !healthRead) {
      setResponseHeaders(response);
      response.setHeader("Connection", "close");
      response.statusCode = 503;
      response.end();
      return;
    }
    if (shared?.dispatch(incoming, response)) return;
    if (documentation?.(incoming, response)) return;
    app(incoming, response);
  });
  if (sharedServerIsCurrent && !sharedServerIsCurrent())
    throw new Error("shared_server_lock_unavailable");
  const hostId = await captureWorkServerHost();
  if (sharedServerIsCurrent && !sharedServerIsCurrent())
    throw new Error("shared_server_lock_unavailable");
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, HOST, () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    try {
      await transport.close();
    } catch {
      throw new StartupCleanupUnconfirmed(
        "shared_server_startup_cleanup_unconfirmed",
      );
    }
    throw new Error("workbench_address_unavailable");
  }
  const baseUrl = `http://${HOST}:${address.port}`;
  let closeOperation: Promise<void> | undefined;
  let closingListener = false;
  let listenerLost = false;
  const close = () => {
    if (closeOperation) return closeOperation;
    let completed!: () => void;
    let failed!: (reason: unknown) => void;
    closeOperation = new Promise<void>((resolve, reject) => {
      completed = resolve;
      failed = reject;
    });
    draining = true;
    // 停止通知は同じturnで発行する。入力・試行・見回りを互いのjoinの後に止めない。
    const requestsClosed = transport.drainRequests();
    const attemptsClosed = (async () => workAttemptRuns.close())();
    const stdioClosed = (async () => shutdownHooks?.stopStdio?.())();
    void (async () => {
      const ended = await Promise.allSettled([
        requestsClosed,
        attemptsClosed,
        stdioClosed,
      ]);
      closingListener = true;
      if (server.listening || !listenerLost) await transport.close();
      if (listenerLost) throw Error("workbench_listener_lost");
      if (ended.some((result) => result.status === "rejected"))
        throw Error("workbench_task_close_unconfirmed");
    })().then(completed, failed);
    return closeOperation;
  };
  const stopAfterListenerLoss = () => {
    if (closingListener || listenerLost) return;
    listenerLost = true;
    void close().catch(() => {});
    // プロセス全体を所有する入口だけが終了を決める。回収の確定にはしない。
    shutdownHooks?.onListenerLost?.();
  };
  const listenerIsCurrent = () => {
    if (!server.listening && !closingListener) stopAfterListenerLoss();
    return server.listening && !listenerLost;
  };
  server.on("error", stopAfterListenerLoss);
  server.on("close", stopAfterListenerLoss);
  const launchOwner = identifyWorkServer(hostId, address);
  workAttemptRuns.bindListener?.(listenerIsCurrent, launchOwner);
  shutdownHooks?.bindListener?.(listenerIsCurrent);
  // 保存の整理を許すのは起動済みServerだけ。要求や観測スコープ自体には許可を持たせない。
  if (readMaintenanceScope)
    workAttemptRuns.startMaintenance(
      () => {
        if (!listenerIsCurrent()) return null;
        const scope = readMaintenanceScope();
        return (
          scope && {
            ...scope,
            isCurrent: () => listenerIsCurrent() && scope.isCurrent(),
          }
        );
      },
      {
        retire: retireCompletedWorkRecords,
        ...(readDispatchRepositories && {
          readDispatchRepositories: () =>
            listenerIsCurrent() ? readDispatchRepositories() : [],
        }),
        ...(launchOwner && {
          recovery: {
            owner: launchOwner,
            observe: (owner, signal) =>
              observeWorkServerOwner(
                owner,
                launchOwner,
                listenerIsCurrent,
                signal,
              ),
          },
        }),
        ...(process.platform === "win32" && {
          observe: async (pid) =>
            (
              await import("@qual-lab/crdd-coordinator")
            ).observeExecutionProcess(pid),
        }),
      },
    );
  return Object.freeze({
    contract: CONTRACT,
    baseUrl,
    publicUrl: publicOrigin?.origin ?? baseUrl,
    healthUrl: `${baseUrl}${healthOperation.path}`,
    close,
  });
}

interface SharedTransport {
  readonly session: ClientSessionAccess;
  readonly routes: Readonly<{
    clientSession: RequestListener;
    changeManagementSession: RequestListener;
    managementSession: RequestListener;
    gitConnection?: RequestListener;
  }>;
  dispatch(request: IncomingMessage, response: ServerResponse): boolean;
}

/** 現行の認可を各入口に渡し、発行・照会は別の契約として接続する。 */
async function createSharedTransport({
  transport,
  accessRoot,
  origin,
  publicOrigin,
  loginProviders,
  publicLoginProviders,
  actionToken,
  gitRuntimes,
  readGitHost,
  repositoryScope,
  mcpOAuth,
  workAttemptRuns,
  reserveSharedBody,
  sessionLimits,
}: Readonly<{
  transport: ApiServer;
  accessRoot: FilesystemStoreRoot;
  origin: URL;
  publicOrigin: URL | null;
  loginProviders: readonly ConfiguredLoginProvider[];
  publicLoginProviders: readonly PublicLoginProvider[];
  actionToken: string;
  gitRuntimes: readonly GitHostRuntime[];
  readGitHost: ReadGitHost;
  repositoryScope: RepositoryScope;
  mcpOAuth: EmbeddedMcpOAuthOptions;
  workAttemptRuns: WorkAttemptRuns;
  reserveSharedBody: ReserveSharedBody;
  sessionLimits?:
    | import("./session/session.ts").SharedSessionLimits
    | undefined;
}>): Promise<SharedTransport> {
  const [
    {
      createMcpIntrospection,
      createMcpOAuthEndpoint,
      createMcpOAuthInteraction,
      createMcpOAuthProvider,
      createMcpTokenObserver,
      isMcpBrowserReturnPath,
      mcpScope,
      verifyMcpBearer,
    },
    { createMcpOAuthStore },
    { readMcpAccountSubject },
  ] = await Promise.all([
    import("./session/mcp-oauth.ts"),
    import("./session/mcp-oauth-store.ts"),
    import("./session/access.ts"),
  ]);
  const gitHostingEnabled = gitRuntimes.length > 0;
  const oauthState = createMcpOAuthStore();
  const logins = Object.fromEntries(
    await Promise.all(
      loginProviders.map(
        async (provider) =>
          [
            provider.id,
            await createLogin(provider, {
              callback: new URL(clientLoginPaths(provider.id).callback, origin),
            }),
          ] as const,
      ),
    ),
  );
  const gitHostSessions = gitRuntimes.map(
    ({
      id,
      host,
      displayName,
      createLinkFlow,
      revokeUserToken,
      observePermission,
    }) => ({
      host,
      id,
      displayName,
      linkFlow: createLinkFlow(
        new URL(gitHostConnectionPaths(id).callback, origin),
      ),
      links: createGitHostConnections(
        () => oauthState.collectGrantHostReferences(host),
        revokeUserToken,
      ),
      ...(observePermission && { observePermission }),
    }),
  );
  const gitHostsByName = new Map(
    gitHostSessions.map((host) => [host.host, host]),
  );
  const browser = createClientSessionHandler(
    origin,
    logins,
    (identity, session) => readAccount(accessRoot, identity, session),
    { actionToken, loginProviders: publicLoginProviders },
    gitHostSessions,
    (identity, { digest, email, emailVerified }) =>
      acceptInvitation(
        accessRoot,
        { ...identity, email, emailVerified },
        digest,
      ),
    oauthState.invalidateUser,
    readGitHost,
    repositoryScope,
    isMcpBrowserReturnPath,
    sessionLimits,
  );
  const routes = {
    clientSession: transport.handleRequest(browser.handle),
    changeManagementSession: transport.handleRequest(
      createManagementSessionLifecycleHandler(origin, browser.changeManagement),
    ),
    managementSession: transport.handleRequest(
      createManagementSessionHandler(
        origin,
        accessRoot,
        browser.readManagement,
        gitHostingEnabled,
        (incoming) =>
          browser.readSharedAccessSession(incoming)?.principal ?? null,
        (incoming) => browser.readCurrent(incoming, false),
        repositoryScope,
      ),
    ),
    ...(gitHostingEnabled && {
      gitConnection: transport.handleRequest(browser.handleGitConnection),
    }),
  };
  transport.server.once("close", browser.close);
  const [{ createOAuthMcpAccess }, { createMcpHttpRequestHandler }] =
    await Promise.all([
      import("./transport/mcp.ts"),
      import("./transport/mcp-http.ts"),
    ]);
  const resource = new URL("/mcp", origin);
  const provider = createMcpOAuthProvider(
    {
      ...mcpOAuth,
      issuer: origin,
      resource,
    },
    oauthState,
  );
  const oauthEndpoint = createMcpOAuthEndpoint(
    provider,
    resource,
    createMcpOAuthInteraction(
      provider,
      resource,
      browser,
      publicLoginProviders,
      browser.readMcpReferences,
      oauthState,
    ),
    oauthState,
  );
  // 同じListenerの起動後にDiscoveryする。失敗を旧Bearer認証へは回さない。
  let discovery: Promise<InspectMcpToken> | undefined;
  const inspect = async (token: string, signal: AbortSignal) => {
    discovery ??= createMcpIntrospection({
      issuer: origin,
      resource,
      clientId: mcpOAuth.verifier.id,
      clientSecret: mcpOAuth.verifier.secret,
    });
    const pending = discovery;
    const verifier = await pending.catch((error: unknown) => {
      if (discovery === pending) discovery = undefined;
      throw error;
    });
    return verifier(token, signal);
  };
  const access = createOAuthMcpAccess(
    accessRoot,
    createMcpTokenObserver(resource, inspect),
    oauthState.hasCurrentToken,
    gitHostingEnabled
      ? {
          readGrantHostReference: oauthState.readGrantHostReference,
          readGitHost,
          repositoryScope,
          read: (host, reference, binding) =>
            gitHostsByName.get(host)?.links.read(reference, binding) ?? null,
          readCommitIdentity: (host, reference, binding) =>
            gitHostsByName
              .get(host)
              ?.links.readCommitIdentity(reference, binding) ?? null,
          open: (host, reference, binding) =>
            openGitHostExecutionAccess(
              gitHostsByName.get(host),
              reference,
              binding,
            ),
        }
      : undefined,
    workAttemptRuns,
  );
  const mcp = createMcpHttpRequestHandler(
    {
      ...access,
      authenticate: (header, signal) =>
        verifyMcpBearer(
          header,
          resource,
          inspect,
          signal,
          oauthEndpoint.metadata.href,
        ),
    },
    {
      ...(publicOrigin ? { publicOrigin: publicOrigin.origin } : {}),
      resourceMetadataUrl: oauthEndpoint.metadata,
      requiredScopes: [mcpScope],
      closeRejectedSharedBody,
      matchesPublicDeploymentHeaders,
      reserveBody: (auth) => {
        const subject = auth.extra?.subject;
        const account =
          typeof subject === "string" ? readMcpAccountSubject(subject) : null;
        return account ? reserveSharedBody(account.userId) : undefined;
      },
    },
  );
  const handleMcp = transport.handleRequest(mcp.handle);
  const handleOAuth = transport.handleRequest(oauthEndpoint.handle);
  return {
    session: browser,
    routes,
    dispatch(incoming, response) {
      if (incoming.url === mcp.endpoint) handleMcp(incoming, response);
      else if (oauthEndpoint.matches(incoming.url))
        handleOAuth(incoming, response);
      else return false;
      return true;
    },
  };
}
