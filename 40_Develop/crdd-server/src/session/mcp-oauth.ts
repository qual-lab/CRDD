/**
 * 共有MCP向けのOAuth発行・照会の境界を構成する。
 * @responsibility クライアント認可、ブラウザー同意、トークン照会をそれぞれの受付へ接続する。
 * @trace ARCH-000012
 * @boundary 発行側は標準の認可サーバー。MCP側は発行側のCookieや保存実体を参照しない。
 */
import { randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  type AuthInfo,
  buildOAuthProtectedResourceMetadata,
  checkResourceAllowed,
  getOAuthProtectedResourceMetadataUrl,
  OAuthError,
  OAuthErrorCode,
  verifyBearerToken,
} from "@modelcontextprotocol/server";
import Provider, {
  type ClientMetadata,
  type Configuration,
  errors,
} from "oidc-provider";
import * as oidc from "openid-client";
import {
  type AsyncHttpHandler,
  matchesPublicDeploymentHeaders,
  matchesRequestHost,
  matchesRequestOrigin,
  readActionForm,
  requestFailureStatus,
  sendResponseBody,
  setResponseHeaders,
} from "../transport/http.ts";
import { readMcpAccountSubject } from "./access.ts";
import type { PublicLoginProvider } from "./login.ts";
import {
  createMcpOAuthStore,
  type McpOAuthStore,
  maximumPending,
  mcpConsentedSessionLifetimeSeconds,
} from "./mcp-oauth-store.ts";
import { matchesSecret } from "./secret.ts";

/** 起動時に発行側へ与える、非公開のOAuth構成。 */
export interface EmbeddedMcpOAuthOptions {
  readonly clients: readonly Readonly<{
    id: string;
    redirects: readonly string[];
  }>[];
  readonly verifier: Readonly<{ id: string; secret: string }>;
  readonly jwks: NonNullable<Configuration["jwks"]>;
  readonly cookieKeys: readonly string[];
}

/** 資源サーバーが発行側の状態を参照せずに使うトークン照会契約。 */
export type McpTokenVerifier = (
  token: string,
  signal: AbortSignal,
) => Promise<
  | Readonly<{ status: "completed"; subject: string; expiresAt: number }>
  | Readonly<{ status: "rejected" | "unavailable" }>
>;

export const mcpScope = "mcp:access";

/** 共有Listenerへ認可サーバーの公開経路を結び付ける契約。 */
interface McpOAuthEndpoint {
  readonly metadata: URL;
  matches(requestUrl: string | undefined): boolean;
  readonly handle: AsyncHttpHandler;
}

const interactionLifetimeSeconds = 300;

const accessTokenSeconds = 300;
const bearerPattern = /^[A-Za-z0-9._~+/-]{1,4096}={0,2}$/u;
const interactionPath = /^\/api\/session\/mcp\/([A-Za-z0-9_-]{1,128})$/u;
export const isMcpBrowserReturnPath = (path: string) =>
  interactionPath.exec(path)?.[0] === path;
const issuerRoutes = Object.freeze({
  authorization: "/oauth/authorize",
  token: "/oauth/token",
  introspection: "/oauth/introspect",
  revocation: "/oauth/revoke",
  jwks: "/oauth/jwks",
});

function httpsOrLoopback(url: URL) {
  return (
    (url.protocol === "https:" ||
      (url.protocol === "http:" && url.hostname === "127.0.0.1")) &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash
  );
}

function validateMcpOAuthOrigins(resource: URL, issuer: URL) {
  if (
    !httpsOrLoopback(resource) ||
    resource.pathname !== "/mcp" ||
    !httpsOrLoopback(issuer)
  )
    throw new Error("mcp_oauth_configuration_invalid");
}

/** 組み込み認可サーバーだけをMCPの発行先として案内する。 @trace ARCH-000012 */
export function createMcpResourceMetadata(resource: URL, issuer: URL) {
  validateMcpOAuthOrigins(resource, issuer);
  const document = buildOAuthProtectedResourceMetadata({
    oauthMetadata: {
      issuer: issuer.href,
      authorization_endpoint: new URL(issuerRoutes.authorization, issuer).href,
      token_endpoint: new URL(issuerRoutes.token, issuer).href,
      response_types_supported: ["code"],
    },
    resourceServerUrl: resource,
    scopesSupported: [mcpScope],
  });
  return {
    metadata: new URL(getOAuthProtectedResourceMetadataUrl(resource)),
    document: {
      resource: document.resource,
      authorization_servers: document.authorization_servers,
      scopes_supported: document.scopes_supported,
      bearer_methods_supported: ["header"],
    },
  };
}

/** CRDDに組み込む発行側。Googleログイン・同意画面は構成側の明示接続が必要。 @trace ARCH-000012 */
export function createMcpOAuthProvider(
  input: EmbeddedMcpOAuthOptions & {
    issuer: URL;
    resource: URL;
  },
  state = createMcpOAuthStore(),
) {
  validateMcpOAuthOrigins(input.resource, input.issuer);
  if (
    input.issuer.pathname !== "/" ||
    input.issuer.origin !== input.resource.origin ||
    !input.verifier.id ||
    input.verifier.secret.length < 32 ||
    !input.cookieKeys.length ||
    input.cookieKeys.some((key) => key.length < 32) ||
    !input.clients.length ||
    input.clients.some((client) => client.id === input.verifier.id)
  )
    throw new Error("mcp_oauth_configuration_invalid");
  const verifierId = input.verifier.id;
  const audience = input.resource.href;
  return new Provider(input.issuer.href, {
    adapter: state,
    jwks: input.jwks,
    clients: [
      ...input.clients.map<ClientMetadata>(({ id, redirects }) => ({
        client_id: id,
        redirect_uris: [...redirects],
        application_type: "native" as const,
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code"],
        response_types: ["code"],
      })),
      {
        client_id: verifierId,
        client_secret: input.verifier.secret,
        token_endpoint_auth_method: "client_secret_basic",
        grant_types: [],
        response_types: [],
      },
    ],
    cookies: { keys: [...input.cookieKeys] },
    responseTypes: ["code"],
    ttl: {
      Interaction: interactionLifetimeSeconds,
      // 同意前のSessionだけはOAuth保存層で5分に制限する。
      Session: mcpConsentedSessionLifetimeSeconds,
      Grant: 1800,
      AuthorizationCode: 90,
      AccessToken: accessTokenSeconds,
    },
    pkce: { required: () => true },
    // SubjectにはCRDD利用者IDとその外部ログイン結合IDだけを渡す。
    findAccount: (_context, id) => ({
      accountId: id,
      claims: () => ({ sub: id }),
    }),
    routes: issuerRoutes,
    interactions: {
      url: (_context, interaction) => `/api/session/mcp/${interaction.uid}`,
    },
    features: {
      devInteractions: { enabled: false },
      userinfo: { enabled: false },
      rpInitiatedLogout: { enabled: false },
      introspection: {
        enabled: true,
        allowedPolicy: (_context, client) => client.clientId === verifierId,
      },
      revocation: {
        enabled: true,
        allowedPolicy: (_context, client, token) =>
          client.clientId === token.clientId,
      },
      resourceIndicators: {
        enabled: true,
        defaultResource: () => audience,
        useGrantedResource: () => true,
        getResourceServerInfo: (_context, requested) => {
          if (requested !== audience) throw new errors.InvalidTarget();
          return {
            scope: mcpScope,
            audience,
            accessTokenFormat: "opaque",
            accessTokenTTL: accessTokenSeconds,
          };
        },
      },
    },
  });
}

/**
 * メタデータと発行ルートを、既存Listenerに載せる受付を作る。
 * @precondition proxy構成では、既存の信頼済みTLS終端だけが転送Headerを設定する。
 * @security 発行ルートを明示列挙し、WorkbenchやMCP本体にフォールスルーさせない。
 * @concurrency Listener側のHTTP要求Ownerが終了まで待機する。
 * @trace ARCH-000012
 */
export function createMcpOAuthEndpoint(
  provider: Provider,
  resource: URL,
  interact: AsyncHttpHandler,
  state?: McpOAuthStore,
): McpOAuthEndpoint {
  const issuer = new URL(provider.issuer);
  const { metadata, document } = createMcpResourceMetadata(resource, issuer);
  const knownPaths = new Set<string>([
    ...Object.values(issuerRoutes),
    metadata.pathname,
    "/.well-known/oauth-authorization-server",
    "/.well-known/openid-configuration",
  ]);
  const resumePath = /^\/oauth\/authorize\/[A-Za-z0-9_-]{1,128}$/u;
  provider.proxy = issuer.protocol === "https:";
  const receive = provider.callback();
  const pathname = (raw: string | undefined) => raw?.split("?", 1)[0] ?? "";
  return Object.freeze({
    metadata,
    matches(raw: string | undefined) {
      const path = pathname(raw);
      return (
        knownPaths.has(path) ||
        interactionPath.test(path) ||
        resumePath.test(path)
      );
    },
    async handle(
      request: IncomingMessage,
      response: ServerResponse,
      signal: AbortSignal,
    ) {
      const path = pathname(request.url);
      const reject = (status: number) =>
        sendResponseBody(
          response,
          "text/plain; charset=utf-8",
          "oauth_request_rejected\n",
          false,
          status,
        );
      if (
        !(provider.proxy
          ? matchesPublicDeploymentHeaders(request, issuer)
          : matchesRequestHost(request, issuer.host)) ||
        !matchesRequestOrigin(request, issuer.origin, "optional")
      )
        return reject(421);
      if (signal.aborted || response.destroyed) return;
      if (path === issuerRoutes.authorization && state && !state.canStart())
        return reject(503);
      setResponseHeaders(response);
      if (path === metadata.pathname) {
        if (request.method !== "GET" || request.url !== path)
          return reject(405);
        return sendResponseBody(
          response,
          "application/json; charset=utf-8",
          JSON.stringify(document),
        );
      }
      if (
        !knownPaths.has(path) &&
        !resumePath.test(path) &&
        !interactionPath.test(path)
      )
        return reject(404);
      const handle = async () => {
        if (interactionPath.test(path))
          return interact(request, response, signal);
        await receive(request, response);
      };
      await (state ? state.runRequest(handle) : handle());
    },
  });
}

const escaped = (value: string) =>
  value.replace(
    /[&<>"]/gu,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
      })[character] ?? "",
  );

type ConsentAccountObservation =
  | Readonly<{
      status: "completed";
      account: Readonly<{
        userId: string;
        accountBindingId: string;
        username: string;
      }>;
    }>
  | Readonly<{ status: "rejected" | "unavailable" }>;

/** 現在のブラウザー本人確認と明示的なMCP利用同意を、発行側へ一度ずつ渡す。 @trace ARCH-000012 */
export function createMcpOAuthInteraction(
  provider: Provider,
  resource: URL,
  browser: Readonly<{
    readCurrent: (request: IncomingMessage) => ConsentAccountObservation;
    begin: (
      provider: string,
      request: IncomingMessage,
      response: ServerResponse,
      signal: AbortSignal,
      returnTo: string,
    ) => Promise<void>;
  }>,
  loginProviders: readonly PublicLoginProvider[],
  readMcpReferences?: (request: IncomingMessage) => ReadonlyMap<string, string>,
  state?: McpOAuthStore,
) {
  const origin = new URL(provider.issuer).origin;
  const loginActions = new Map<string, PublicLoginProvider>(
    loginProviders.map(
      ({ id, displayName }) => [`login:${id}`, { id, displayName }] as const,
    ),
  );
  const unavailable = (response: ServerResponse, status: number) =>
    sendResponseBody(
      response,
      "text/plain; charset=utf-8",
      "oauth_interaction_unavailable\n接続を最初からやり直してください。\n",
      false,
      status,
    );
  const active = new Set<string>();
  const displayed = new Map<
    string,
    {
      userId: string;
      subject: string;
      confirmation: string;
      references: ReadonlyMap<string, string>;
      expiresAt: number;
    }
  >();
  const sameReferences = (
    a: ReadonlyMap<string, string>,
    b: ReadonlyMap<string, string>,
  ) =>
    a.size === b.size &&
    [...a.entries()].every(([host, ref]) => b.get(host) === ref);
  const handle = async (
    request: IncomingMessage,
    response: ServerResponse,
    signal: AbortSignal,
  ) => {
    const path = request.url ?? "";
    const matched = interactionPath.exec(path);
    const method = request.method;
    if (!matched || (method !== "GET" && method !== "POST"))
      return unavailable(response, 400);
    if (method === "POST" && !matchesRequestOrigin(request, origin))
      return unavailable(response, 403);
    let action: string | null = null;
    let confirmation: string | null = null;
    let details: Awaited<ReturnType<Provider["interactionDetails"]>>;
    try {
      if (method === "POST") {
        const form = await readActionForm(request, 512);
        action = form.get("action");
        confirmation = form.get("confirmation");
        const decision = action === "allow" || action === "deny";
        if (
          [...form.keys()].length !== (decision ? 2 : 1) ||
          !action ||
          (decision
            ? !confirmation || !/^[A-Za-z0-9_-]{43}$/u.test(confirmation)
            : !loginActions.has(action))
        )
          return unavailable(response, 400);
      }
      if (signal.aborted || response.destroyed) return;
      details = await provider.interactionDetails(request, response);
    } catch (error) {
      if (!signal.aborted && !response.destroyed) {
        const status = requestFailureStatus(error, response);
        unavailable(response, status === 413 ? status : 403);
      }
      return;
    }
    if (signal.aborted || response.destroyed) return;
    if (
      details.uid !== matched[1] ||
      details.result ||
      typeof details.params.client_id !== "string" ||
      state?.hasPendingInteraction(details.uid) === false
    )
      return unavailable(response, 403);

    const account = browser.readCurrent(request);
    if (account.status === "unavailable") return unavailable(response, 503);
    const current = account.status === "completed" ? account.account : null;
    const subject = current && `${current.userId}:${current.accountBindingId}`;
    if (
      subject &&
      (!readMcpAccountSubject(subject) ||
        state?.observeSubject(subject) === false)
    )
      return unavailable(response, 403);
    const page = (content: string) =>
      sendResponseBody(
        response,
        "text/html; charset=utf-8",
        `<!doctype html><html lang="ja"><meta charset="utf-8"><title>MCP 接続の確認</title><h1>MCP 接続の確認</h1>${content}</html>`,
      );
    const form = (buttons: string) =>
      `<form method="post" action="${escaped(path)}">${buttons}</form>`;
    const button = (value: string, label: string) =>
      `<button name="action" value="${escaped(value)}">${escaped(label)}</button>`;
    const finish = async (
      result: Parameters<Provider["interactionFinished"]>[2],
      abandon?: () => Promise<unknown>,
    ) => {
      try {
        await provider.interactionFinished(request, response, result);
      } catch (error) {
        if (
          !(error instanceof errors.SessionNotFound) &&
          !(
            error instanceof Error &&
            error.message === "mcp_oauth_interaction_unavailable"
          )
        )
          throw error;
        await abandon?.();
        if (!signal.aborted && !response.destroyed) unavailable(response, 403);
      }
    };

    if (details.prompt.name === "login") {
      const selected = action && loginActions.get(action);
      if (method === "POST" && !selected) return unavailable(response, 400);
      if (!subject) {
        if (selected)
          return browser.begin(selected.id, request, response, signal, path);
        return page(
          form(
            Array.from(loginActions, ([value, { displayName }]) =>
              button(value, `${displayName}でログイン`),
            ).join(""),
          ),
        );
      }
      await finish({
        login: { accountId: subject, remember: false },
      });
      return;
    }
    if (
      details.prompt.name !== "consent" ||
      !current ||
      !subject ||
      details.session?.accountId !== subject
    )
      return unavailable(response, 403);
    const references =
      readMcpReferences?.(request) ?? new Map<string, string>();
    if (method === "GET") {
      const now = Date.now();
      for (const [uid, pending] of displayed)
        if (
          pending.expiresAt <= now ||
          state?.hasPendingInteraction(uid) === false
        )
          displayed.delete(uid);
      const previous = displayed.get(details.uid);
      if (previous && previous.userId !== current.userId)
        return unavailable(response, 403);
      if (!previous && displayed.size >= maximumPending)
        return unavailable(response, 503);
      const proof = randomBytes(32).toString("base64url");
      displayed.set(details.uid, {
        userId: current.userId,
        subject,
        confirmation: proof,
        references: new Map(references),
        expiresAt: now + interactionLifetimeSeconds * 1_000,
      });
      const consentForm = form(
        `<input type="hidden" name="confirmation" value="${proof}">${button("allow", "許可する")}${button("deny", "許可しない")}`,
      );
      return page(
        `<p>${escaped(current.username)} として、${escaped(details.params.client_id)} にMCP接続を許可しますか？ CRDDの権限に応じて内容の閲覧・変更や実行の操作ができます。管理情報は権限がある場合に閲覧できますが、MCPから変更はできません。</p>${references.size ? "<p>この接続には現在のGitホスト連携も使います。連携が必要なリポジトリでは、閲覧・変更にGitホスト側の権限も必要です。</p>" : ""}${consentForm}`,
      );
    }
    const shown = displayed.get(details.uid);
    if (
      !shown ||
      !confirmation ||
      shown.subject !== subject ||
      shown.expiresAt <= Date.now() ||
      !matchesSecret(confirmation, shown.confirmation)
    )
      return unavailable(response, 403);
    displayed.delete(details.uid);
    if (action === "deny") {
      await finish({
        error: "access_denied",
      });
      return;
    }
    if (action !== "allow") return unavailable(response, 400);
    if (!sameReferences(shown.references, references))
      return unavailable(response, 403);
    const grant = new provider.Grant({
      accountId: subject,
      clientId: details.params.client_id,
    });
    grant.addResourceScope(resource.href, mcpScope);
    const grantId = await grant.save();
    const fresh = browser.readCurrent(request);
    if (
      signal.aborted ||
      response.destroyed ||
      fresh.status !== "completed" ||
      fresh.account.userId !== current.userId ||
      fresh.account.accountBindingId !== current.accountBindingId ||
      !sameReferences(readMcpReferences?.(request) ?? new Map(), references) ||
      (state
        ? !state.bindGrantHosts(grantId, subject, references)
        : references.size > 0)
    ) {
      await grant.destroy();
      if (!signal.aborted && !response.destroyed)
        unavailable(response, fresh.status === "unavailable" ? 503 : 403);
      return;
    }
    await finish({ consent: { grantId } }, () => grant.destroy());
  };
  return async (
    request: IncomingMessage,
    response: ServerResponse,
    signal: AbortSignal,
  ) => {
    const uid = interactionPath.exec(request.url ?? "")?.[1];
    if (!uid || active.has(uid)) return unavailable(response, uid ? 409 : 400);
    active.add(uid);
    try {
      await handle(request, response, signal);
    } finally {
      active.delete(uid);
    }
  };
}

type McpIntrospectionOptions = Readonly<{
  issuer: URL;
  resource: URL;
  clientId: string;
  clientSecret: string;
}>;

export type InspectMcpToken = (
  token: string,
  signal: AbortSignal,
) => Promise<AuthInfo>;

/** 標準のトークン照会だけを使い、発行側のストアへ依存しない。 @trace ARCH-000012 */
export async function createMcpIntrospection(
  input: McpIntrospectionOptions,
): Promise<InspectMcpToken> {
  validateMcpOAuthOrigins(input.resource, input.issuer);
  const audience = input.resource.href;
  const expectedIssuer = input.issuer.href;
  let configuration: oidc.Configuration;
  let issuer: string;
  try {
    configuration = await oidc.discovery(
      input.issuer,
      input.clientId,
      undefined,
      oidc.ClientSecretBasic(input.clientSecret),
      {
        timeout: 5,
        ...(input.issuer.protocol === "http:"
          ? { execute: [oidc.allowInsecureRequests] }
          : {}),
      },
    );
    const metadata = configuration.serverMetadata();
    configuration.timeout = 5;
    issuer = metadata.issuer;
    if (
      new URL(issuer).href !== expectedIssuer ||
      !metadata.introspection_endpoint ||
      !httpsOrLoopback(new URL(metadata.introspection_endpoint)) ||
      new URL(metadata.introspection_endpoint).origin !== input.issuer.origin
    )
      throw new Error("mcp_oauth_configuration_invalid");
  } catch {
    throw new Error("mcp_oauth_unavailable");
  }
  return async (token: string, signal: AbortSignal) => {
    if (signal.aborted || !bearerPattern.test(token))
      throw new OAuthError(OAuthErrorCode.InvalidToken, "Invalid token");
    const result = await oidc.tokenIntrospection(configuration, token, {
      token_type_hint: "access_token",
    });
    const reportedAudience = Array.isArray(result.aud)
      ? result.aud.length === 1
        ? result.aud[0]
        : undefined
      : result.aud;
    if (
      signal.aborted ||
      !result.active ||
      result.iss !== issuer ||
      typeof reportedAudience !== "string" ||
      // SDKの範囲照合は子パスも許す。CRDDの対象は完全一致の識別子だけ。
      reportedAudience !== audience ||
      !checkResourceAllowed({
        requestedResource: reportedAudience,
        configuredResource: audience,
      }) ||
      typeof result.token_type !== "string" ||
      result.token_type.toLowerCase() !== "bearer" ||
      typeof result.exp !== "number" ||
      !Number.isSafeInteger(result.exp) ||
      result.exp <= Math.floor(Date.now() / 1_000) ||
      typeof result.sub !== "string" ||
      !result.sub ||
      typeof result.client_id !== "string" ||
      !result.client_id
    )
      throw new OAuthError(OAuthErrorCode.InvalidToken, "Invalid token");
    return {
      token,
      clientId: result.client_id,
      resource: new URL(reportedAudience),
      scopes: typeof result.scope === "string" ? result.scope.split(" ") : [],
      expiresAt: result.exp,
      extra: { subject: result.sub },
    };
  };
}

/** SDKのBearer検証を、要求単位の照会と取消へ接続する。 @trace ARCH-000012 */
export function verifyMcpBearer(
  authorization: string | undefined,
  resource: URL,
  inspect: InspectMcpToken,
  signal: AbortSignal,
  resourceMetadataUrl?: string,
) {
  // 固定SDKはトークン後ろの余剰語を無視する。ヘッダー全体を確定してから渡す。
  const match = authorization?.match(/^Bearer (\S+)$/iu);
  if (
    signal.aborted ||
    (authorization !== undefined &&
      (match?.[0] !== authorization ||
        !match?.[1] ||
        !bearerPattern.test(match[1])))
  )
    throw new OAuthError(
      OAuthErrorCode.InvalidToken,
      "Invalid Authorization header",
    );
  return verifyBearerToken(authorization, {
    verifier: {
      verifyAccessToken: (token) => inspect(token, signal),
    },
    expectedResource: resource,
    requiredScopes: [mcpScope],
    ...(resourceMetadataUrl && { resourceMetadataUrl }),
  });
}

/** 接続時と同じ検証で、実行中に必須な本人と失効時刻だけを再観測する。 */
export function createMcpTokenObserver(
  resource: URL,
  inspect: InspectMcpToken,
): McpTokenVerifier {
  return async (token, signal) => {
    try {
      const auth = await verifyMcpBearer(
        `Bearer ${token}`,
        resource,
        inspect,
        signal,
      );
      if (
        signal.aborted ||
        typeof auth.extra?.subject !== "string" ||
        typeof auth.expiresAt !== "number"
      )
        return { status: "rejected" };
      return {
        status: "completed",
        subject: auth.extra.subject,
        expiresAt: auth.expiresAt * 1_000,
      };
    } catch (error) {
      return {
        status: error instanceof OAuthError ? "rejected" : "unavailable",
      };
    }
  };
}
