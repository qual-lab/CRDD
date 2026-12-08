/**
 * 外部ログインとHTTP APIのクライアントセッションを接続する。
 * @responsibility ブラウザーのログイン・ログアウト・Git連携を受け付け、対応するCookieを扱う。
 * @trace ARCH-000012
 * @boundary HTTP専用。MCP資格・管理書込みの許可は発行しない。
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  type AccountBinding,
  describeManagementPermissions,
} from "@qual-lab/crdd-access-management";
import {
  type GitHostLinkFlow,
  gitHostConfigurationFailure,
  type ReadGitHost,
} from "../git-host/host.ts";
import {
  clientLoginPaths,
  clientSessionOperations,
  gitConnectionOperations,
  gitHostConnectionPaths,
} from "../transport/catalog.ts";
import {
  type ApiErrorResponse,
  closeRejectedSharedBody,
  createJsonReply,
  createSessionCookieHeader,
  hasRequestBody,
  managementCookie,
  matchesRequestHost,
  matchesRequestOrigin,
  readActionForm,
  readRouteMethod,
  requestFailureStatus,
  secureCookieName,
  sendResponseBody,
  setResponseHeaders,
} from "../transport/http.ts";
import type { SharedAccessSession } from "./access.ts";
import type { LoginFlow, LoginStart, PublicLoginProvider } from "./login.ts";
import {
  type AccountObservation,
  clientSessionLifetimeSeconds,
  createBrowserSessions,
  digestInvitation,
  type InvitationProof,
  type ManagementSessionChange,
  type ManagementSessionObservation,
  type SessionGitHost,
  type VerifiedIdentity,
} from "./session.ts";

/** HTTP側が利用するセッションの読取り・切替・Cookie処置。 */
export interface ClientSessionAccess {
  readonly readSharedAccessSession: (
    request: IncomingMessage,
  ) => SharedAccessSession | null;
  readonly readManagement: (
    request: IncomingMessage,
  ) => ManagementSessionObservation | null;
  readonly changeManagement: (
    request: IncomingMessage,
    operation: "open" | "close",
    isActive: () => boolean,
  ) => ManagementSessionChange;
  readonly clearInvalidCookies: (
    request: IncomingMessage,
    response: ServerResponse,
    callback?: { path: string; provider: string },
  ) => void;
}

const clientLoginPatterns = [
  { path: clientSessionOperations.login.path, endpoint: undefined },
  { path: clientSessionOperations.invitation.path, endpoint: "invitation" },
  { path: clientSessionOperations.callback.path, endpoint: "callback" },
].map(({ path, endpoint }) => ({
  pattern: browserPathPattern(path, ":provider", "[a-z0-9-]+"),
  endpoint,
}));

const gitConnectionPatterns = [
  gitConnectionOperations.read.path,
  gitConnectionOperations.callback.path,
].map((path) => browserPathPattern(path, ":hostConnectionId", "[a-z0-9.-]+"));

const bindingCookie = "crdd-client-login";
const sessionCookie = "crdd-client-session";
const opaqueToken = /^[A-Za-z0-9_-]{43}$/u;

/** 登録済みの経路に各Providerの識別子の書式だけを適用する。 */
function browserPathPattern(path: string, segment: string, grammar: string) {
  return new RegExp(`^${path.replace(segment, `(${grammar})`)}$`, "u");
}

function matchClientLoginPath(path: string) {
  for (const { pattern, endpoint } of clientLoginPatterns) {
    const provider = pattern.exec(path)?.[1];
    if (provider !== undefined) return { provider, endpoint };
  }
  return null;
}

function matchGitConnectionPath(path: string) {
  for (const pattern of gitConnectionPatterns) {
    const id = pattern.exec(path)?.[1];
    if (id !== undefined) return id;
  }
  return undefined;
}

function readCookie(request: IncomingMessage, origin: URL, name: string) {
  const expected = secureCookieName(origin, name);
  let value: string | undefined;
  for (const header of request.headersDistinct.cookie ?? []) {
    for (const field of header.split(";")) {
      const parameter = field.trim();
      if (!parameter.startsWith(`${expected}=`)) continue;
      const candidate = parameter.slice(expected.length + 1);
      if (value !== undefined || !opaqueToken.test(candidate)) return null;
      value = candidate;
    }
  }
  return value;
}

/** 固定Originへ外部ログインと短命のサーバー側セッションを登録する。 @trace ARCH-000012 */
export function createClientSessionHandler(
  origin: URL,
  logins: Readonly<Record<string, LoginFlow>>,
  readAccount: (
    identity: VerifiedIdentity,
    session?: AccountBinding,
  ) => AccountObservation,
  display: Readonly<{
    actionToken: string;
    loginProviders: readonly PublicLoginProvider[];
  }>,
  gitHostOptions?: readonly (Omit<SessionGitHost, "cancelPending"> & {
    id: string;
    displayName: string;
    linkFlow: GitHostLinkFlow;
  })[],
  acceptInvitation?: (
    identity: VerifiedIdentity,
    proof: InvitationProof,
  ) => AccountObservation,
  invalidateMcpAccount?: (userId: string) => void,
  readGitHost: ReadGitHost = () => undefined,
  repositoryScope: import("../service/scope.ts").RepositoryScope = () => false,
  isAdditionalReturnPath: (path: string) => boolean = () => false,
  sessionLimits?: import("./session.ts").SharedSessionLimits,
) {
  const providers = new Map(Object.entries(logins));
  const gitHosts = new Map(gitHostOptions?.map((host) => [host.host, host]));
  const gitHostsById = new Map(gitHostOptions?.map((host) => [host.id, host]));
  if (
    gitHosts.size !== gitHostsById.size ||
    gitHosts.size !== (gitHostOptions?.length ?? 0) ||
    new Set(gitHostOptions?.map(({ links }) => links)).size !== gitHosts.size ||
    new Set(gitHostOptions?.map(({ linkFlow }) => linkFlow)).size !==
      gitHosts.size
  )
    throw gitHostConfigurationFailure("git_hosts_configuration_invalid");
  const browser = createBrowserSessions({
    readAccount,
    acceptInvitation,
    invalidateMcpAccount,
    readGitHost,
    repositoryScope,
    ...(sessionLimits && { limits: sessionLimits }),
    gitHosts: new Map(
      [...gitHosts].map(([name, { linkFlow, ...host }]) => [
        name,
        {
          host: host.host,
          links: host.links,
          cancelPending: (id: string) => linkFlow.cancel(id),
          ...(host.observePermission && {
            observePermission: host.observePermission,
          }),
        },
      ]),
    ),
  });
  const cookie = (name: string, value: string, path: string, seconds: number) =>
    createSessionCookieHeader(origin, name, value, path, seconds);
  const providerBindingCookie = (provider: string) =>
    origin.protocol === "https:"
      ? `${bindingCookie}-${provider}`
      : bindingCookie;
  const clearInvalidCookies = (
    request: IncomingMessage,
    response: ServerResponse,
    callback?: { path: string; provider: string },
  ) => {
    if (!matchesRequestHost(request, origin.host)) return;
    const invalid = [sessionCookie, managementCookie]
      .filter((name) => readCookie(request, origin, name) === null)
      .map((name) => cookie(name, "", "/api", 0));
    if (callback) {
      const binding = providerBindingCookie(callback.provider);
      if (readCookie(request, origin, binding) === null)
        invalid.push(cookie(binding, "", callback.path, 0));
    }
    if (invalid.length) response.setHeader("Set-Cookie", invalid);
  };
  const reject = (
    response: ServerResponse,
    status: number,
    reason:
      | "session_unavailable"
      | "invalid_request"
      | "git_host_revocation_unconfirmed" = "session_unavailable",
  ) =>
    createJsonReply(response)(status, {
      error: reason,
    } satisfies ApiErrorResponse);
  const rejectCapacity = (response: ServerResponse) => {
    response.setHeader("Retry-After", "30");
    return createJsonReply(response)(503, {
      error: "shared_session_capacity_reached",
      details: {
        message:
          "利用者が上限に達しています。Workbenchに戻り、しばらくしてから再度ログインしてください。",
      },
    } satisfies ApiErrorResponse);
  };
  const redirect = (response: ServerResponse, location: string) => {
    setResponseHeaders(response);
    response.statusCode = 303;
    response.setHeader("Location", location);
    response.end();
  };

  const safeReturn = (path: string) =>
    path === "/" || isAdditionalReturnPath(path);
  const begin = async (
    provider: string | undefined,
    request: IncomingMessage,
    response: ServerResponse,
    signal: AbortSignal,
    returnTo: string,
    invitationDigest?: string,
  ) => {
    if (signal.aborted) return;
    if (
      !safeReturn(returnTo) ||
      request.method !== "POST" ||
      !matchesRequestHost(request, origin.host) ||
      !matchesRequestOrigin(request, origin.origin)
    )
      return reject(response, 403);
    const login = provider === undefined ? undefined : providers.get(provider);
    if (!login || provider === undefined) return reject(response, 404);
    if (
      !browser.canBeginLogin(
        sessionToken(request),
        invitationDigest !== undefined,
      )
    )
      return rejectCapacity(response);
    const { callback } = clientLoginPaths(provider);
    let started: LoginStart;
    try {
      started = await login.start(returnTo, invitationDigest);
    } catch {
      if (!signal.aborted && !response.destroyed) reject(response, 503);
      return;
    }
    if (signal.aborted || response.destroyed) return;
    response.setHeader(
      "Set-Cookie",
      cookie(
        providerBindingCookie(provider),
        started.browserBinding,
        callback,
        300,
      ),
    );
    if (returnTo === "/") response.setHeader("Vary", "Accept");
    if (returnTo === "/" && request.headers.accept === "application/json") {
      return createJsonReply(response)(200, {
        location: started.location.href,
      });
    }
    redirect(response, started.location.href);
  };
  const sessionToken = (request: IncomingMessage) =>
    matchesRequestHost(request, origin.host)
      ? (readCookie(request, origin, sessionCookie) ?? undefined)
      : undefined;
  const readCurrent = (
    request: IncomingMessage,
    discardRejectedSession = true,
  ) => browser.readCurrent(sessionToken(request), discardRejectedSession);
  const handleGitConnection = async (
    request: IncomingMessage,
    response: ServerResponse,
    signal: AbortSignal,
  ) => {
    const url = new URL(request.url ?? "/", origin);
    const list =
      url.pathname === gitConnectionOperations.list.path &&
      readRouteMethod(request.method) === "GET";
    const id = matchGitConnectionPath(url.pathname);
    const gitHost = id && gitHostsById.get(id);
    if (!gitHost && !list) return reject(response, 404);
    const paths = gitHost ? gitHostConnectionPaths(gitHost.id) : null;
    if (
      url.username ||
      url.password ||
      url.hash ||
      (url.pathname !== paths?.callback &&
        ((!list && url.pathname !== paths?.connection) || url.search))
    )
      return reject(response, 400);
    const method =
      paths?.callback === url.pathname
        ? request.method
        : readRouteMethod(request.method);
    if (
      (method === "POST" || method === "DELETE") &&
      !matchesRequestOrigin(request, origin.origin)
    )
      return reject(response, 403);
    if (method === "DELETE" && hasRequestBody(request)) {
      closeRejectedSharedBody(request, response);
      return reject(response, 400, "invalid_request");
    }
    clearInvalidCookies(request, response);
    const account = browser.readGitAccount(sessionToken(request));
    if (account.status !== "completed")
      return reject(response, account.status === "unavailable" ? 503 : 401);
    if (signal.aborted) return;
    if (list)
      return sendResponseBody(
        response,
        "application/json; charset=utf-8",
        JSON.stringify({
          hosts: [...gitHostsById.values()].map(
            ({ id, host, displayName }) => ({
              id,
              host,
              displayName,
              connected: account.connected(host),
            }),
          ),
        }),
      );
    if (!gitHost || !paths) return reject(response, 404);
    if (url.pathname === paths.callback && method === "GET") {
      const approved = await gitHost.linkFlow.complete(
        url.searchParams,
        account.id,
        account.isCurrent,
        signal,
      );
      if (signal.aborted || response.destroyed) return;
      if (!account.save(gitHost.host, approved)) return reject(response, 403);
      return redirect(response, "/");
    }
    if (url.pathname !== paths.connection) return reject(response, 405);
    if (method === "POST") {
      const location = gitHost.linkFlow.begin(account.id);
      if (!location) return reject(response, 503);
      return redirect(response, location.href);
    }
    if (method === "DELETE") {
      const result = await account.disconnect(gitHost.host);
      if (signal.aborted || response.destroyed) return;
      if (result === "unconfirmed")
        return reject(response, 502, "git_host_revocation_unconfirmed");
      if (result === "absent")
        return sendResponseBody(
          response,
          "text/plain; charset=utf-8",
          "git_host_link_absent\n",
        );
      setResponseHeaders(response);
      response.statusCode = 204;
      response.end();
      return;
    }
    if (method !== "GET") return reject(response, 405);
    const connected = account.connected(gitHost.host);
    return sendResponseBody(
      response,
      "application/json; charset=utf-8",
      JSON.stringify({
        connected,
      }),
    );
  };
  const handle = async (
    request: IncomingMessage,
    response: ServerResponse,
    signal: AbortSignal,
  ) => {
    const url = new URL(request.url ?? "/", origin);
    const method =
      url.pathname === clientSessionOperations.read.path
        ? readRouteMethod(request.method)
        : request.method;
    const route = matchClientLoginPath(url.pathname);
    const provider = route?.provider;
    const login = provider === undefined ? undefined : providers.get(provider);
    const endpoint = route?.endpoint;
    if (
      (!route && url.pathname !== clientSessionOperations.read.path) ||
      !matchesRequestHost(request, origin.host) ||
      url.username ||
      url.password ||
      url.hash ||
      (endpoint !== "callback" && url.search)
    )
      return reject(response, 400);
    if (
      (method === "POST" || method === "DELETE") &&
      !matchesRequestOrigin(request, origin.origin)
    )
      return reject(response, 403);
    if (method === "DELETE" && hasRequestBody(request)) {
      closeRejectedSharedBody(request, response);
      return reject(response, 400, "invalid_request");
    }
    clearInvalidCookies(
      request,
      response,
      endpoint === "callback" && provider
        ? { path: url.pathname, provider }
        : undefined,
    );

    if (route && !login) return reject(response, 404);
    if (route && endpoint === undefined && method === "POST")
      return begin(provider, request, response, signal, "/");

    if (endpoint === "invitation" && method === "POST" && acceptInvitation) {
      let form: URLSearchParams;
      try {
        form = await readActionForm(request, 256);
      } catch (error) {
        if (!signal.aborted && !response.destroyed)
          reject(response, requestFailureStatus(error, response));
        return;
      }
      if (signal.aborted || response.destroyed) return;
      const token = form.get("invitation");
      if ([...form.keys()].length !== 1 || !token || !opaqueToken.test(token))
        return reject(response, 400);
      return begin(
        provider,
        request,
        response,
        signal,
        "/",
        digestInvitation(token),
      );
    }

    const token = sessionToken(request);
    if (endpoint === "callback" && method === "GET" && provider && login) {
      const bindingName = providerBindingCookie(provider);
      const binding = readCookie(request, origin, bindingName) ?? undefined;
      const loggedIn = await login.complete(url.searchParams, binding, signal);
      if (signal.aborted || response.destroyed) return;
      if (!loggedIn || !safeReturn(loggedIn.returnTo))
        return reject(response, 403);
      const { identity, returnTo, invitation } = loggedIn;
      const completed = browser.completeLogin(identity, invitation, token);
      if (completed.status === "capacity_unavailable")
        return rejectCapacity(response);
      if (completed.status !== "started")
        return reject(response, completed.status === "unavailable" ? 503 : 403);
      response.setHeader("Set-Cookie", [
        cookie(bindingName, "", url.pathname, 0),
        cookie(
          sessionCookie,
          completed.id,
          "/api",
          clientSessionLifetimeSeconds,
        ),
        cookie(managementCookie, "", "/api", 0),
      ]);
      return redirect(response, returnTo);
    }
    if (url.pathname !== clientSessionOperations.read.path)
      return reject(response, 405);
    if (method === "DELETE") {
      response.setHeader("Set-Cookie", [
        cookie(sessionCookie, "", "/api", 0),
        cookie(managementCookie, "", "/api", 0),
      ]);
      const status = await browser.signOut(token);
      if (signal.aborted || response.destroyed) return;
      if (status === "unavailable") return reject(response, 503);
      if (status === "rejected") return reject(response, 401);
      if (status === "revocation_unavailable")
        return reject(response, 502, "git_host_revocation_unconfirmed");
      setResponseHeaders(response);
      response.statusCode = 204;
      response.end();
      return;
    }
    if (method !== "GET") return reject(response, 405);
    const reply = createJsonReply(response, {
      head: request.method === "HEAD",
      signal,
    });
    if (!matchesRequestOrigin(request, origin.origin, "optional"))
      return reply(403, { error: "request_rejected" });
    const current = readCurrent(request);
    if (current.status === "unavailable")
      return reply(503, { error: "session_unavailable" });
    const entry = { mode: "shared" as const, ...display };
    if (current.status === "rejected")
      return reply(401, { error: "login_required", details: entry });
    return reply(200, {
      ...entry,
      username: current.account.username,
      role: current.account.role,
      management: describeManagementPermissions(current.account.role),
    });
  };
  return Object.freeze({
    handle,
    handleGitConnection,
    readCurrent,
    readManagement: (request: IncomingMessage) =>
      browser.readManagement(
        sessionToken(request),
        readCookie(request, origin, managementCookie),
      ),
    changeManagement: (
      request: IncomingMessage,
      operation: "open" | "close",
      isActive: () => boolean,
    ) => browser.changeManagement(sessionToken(request), operation, isActive),
    readSharedAccessSession: (request: IncomingMessage) =>
      browser.readSharedAccessSession(sessionToken(request)),
    readMcpReferences: (request: IncomingMessage) =>
      browser.readMcpReferences(sessionToken(request)),
    clearInvalidCookies,
    begin,
    close: browser.close,
  });
}
