/** 合成資格を製品のHTTP境界へ渡す試験fixture。 */
import {
  type AuthInfo,
  OAuthError,
  OAuthErrorCode,
} from "@modelcontextprotocol/server";
import { mcpScope, verifyMcpBearer } from "../../src/session/mcp-oauth.ts";
import {
  closeRejectedSharedBody,
  createApiServer,
  createSharedBodyAdmission,
  matchesPublicDeploymentHeaders,
} from "../../src/transport/http.ts";
import {
  createOAuthMcpAccess,
  type McpAuthenticatedHttpOptions,
  type McpServerFactory,
} from "../../src/transport/mcp.ts";
import { createMcpHttpRequestHandler } from "../../src/transport/mcp-http.ts";

const ENDPOINT = "/mcp";
const MCP_COORDINATOR_STREAMABLE_HTTP_CONTRACT =
  "crdd-mcp/streamable-http-transport/v1" as const;

type FixtureResolver = (
  token: string,
  signal: AbortSignal,
) => McpServerFactory | null | Promise<McpServerFactory | null>;

const fixtureResource = new URL("http://127.0.0.1/mcp");
const authenticatedFixtureAccounts = new WeakMap<McpServerFactory, AuthInfo>();

/** 本番と同じ共有構成へ、合成トークンの照会結果を接続する。 */
type OAuthAccessParameters = Parameters<typeof createOAuthMcpAccess>;

export function createFixtureOAuthResolver(
  root: OAuthAccessParameters[0],
  verify: OAuthAccessParameters[1],
  hostAccess?: NonNullable<OAuthAccessParameters[3]> & {
    hasCurrentToken: OAuthAccessParameters[2];
  },
  workAttemptRuns?: OAuthAccessParameters[4],
): FixtureResolver {
  const access = createOAuthMcpAccess(
    root,
    verify,
    hostAccess?.hasCurrentToken ?? (() => true),
    hostAccess,
    workAttemptRuns,
  );
  return async (token, signal) => {
    if (signal.aborted) return null;
    const verified = await verify(token, signal);
    if (verified.status !== "completed" || signal.aborted) return null;
    const auth = {
      token,
      clientId: "fixture",
      scopes: [mcpScope],
      resource: fixtureResource,
      expiresAt: Math.floor(verified.expiresAt / 1_000),
      extra: { subject: verified.subject },
    };
    if (!access.admit(auth)) return null;
    const factory = { createServer: access.factory.createServer };
    authenticatedFixtureAccounts.set(factory, auth);
    return factory;
  };
}

/** 直接試験でも、共有認可済みの主体をSDKへ渡す。 */
export function readFixtureMcpAuth(source: McpServerFactory) {
  return authenticatedFixtureAccounts.get(source);
}

/** 合成の照会・操作を、製品と同じBearer検証とHTTP経路に接続する。 */
export function fixtureMcpHttpAccess(resolve: FixtureResolver) {
  const requests = new WeakMap<AuthInfo, McpServerFactory>();
  return {
    authenticate: (header: string | undefined, signal: AbortSignal) =>
      verifyMcpBearer(
        header,
        fixtureResource,
        async (token) => {
          const factory = await resolve(token, signal);
          if (!factory || signal.aborted)
            throw new OAuthError(OAuthErrorCode.InvalidToken, "Invalid token");
          const auth = authenticatedFixtureAccounts.get(factory) ?? {
            token,
            clientId: "fixture",
            scopes: [mcpScope],
            resource: fixtureResource,
            expiresAt: Math.floor(Date.now() / 1_000) + 60,
          };
          requests.set(auth, factory);
          return auth;
        },
        signal,
      ),
    admit: (auth: AuthInfo) => requests.has(auth),
    factory: {
      createServer(request, signal, observe, auth) {
        const source = auth && requests.get(auth);
        if (!source) throw new Error("Fixture authentication unavailable");
        return source.createServer(request, signal, observe, auth);
      },
    } satisfies McpServerFactory,
  };
}

/** 合成認証だけを差し替え、待受・取消・終了は製品のHTTP Ownerを使う。 */
export async function startMcpAuthenticatedStreamableHttp(
  resolver: FixtureResolver,
  options: McpAuthenticatedHttpOptions,
) {
  if (
    !Number.isInteger(options.port) ||
    options.port < 0 ||
    options.port > 65_535
  )
    throw new Error("mcp_http_configuration_invalid");
  const transport = createApiServer();
  const { server } = transport;
  const reserve = createSharedBodyAdmission();
  const { handle } = createMcpHttpRequestHandler(
    fixtureMcpHttpAccess(resolver),
    {
      ...options,
      closeRejectedSharedBody,
      matchesPublicDeploymentHeaders,
      reserveBody: (auth) =>
        reserve(
          typeof auth.extra?.subject === "string"
            ? auth.extra.subject
            : auth.clientId,
        ),
    },
  );
  server.on("request", transport.handleRequest(handle));
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    await transport.close();
    throw new Error("mcp_http_address_unavailable");
  }
  let closing:
    | Promise<Readonly<{ status: "completed"; cleanupConfirmed: true }>>
    | undefined;
  const close = () =>
    (closing ??= transport.close().then(() =>
      Object.freeze({
        status: "completed" as const,
        cleanupConfirmed: true as const,
      }),
    ));
  return Object.freeze({
    contract: MCP_COORDINATOR_STREAMABLE_HTTP_CONTRACT,
    host: "127.0.0.1" as const,
    port: address.port,
    endpoint: ENDPOINT,
    close,
  });
}
