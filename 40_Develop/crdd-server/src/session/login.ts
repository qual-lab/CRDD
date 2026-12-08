/**
 * 外部ログインから、検証済みの外部主体だけを取得する。
 * @responsibility 提供元との共通契約、OIDCの往復、一度限りの相関と固定診断。
 * @trace ARCH-000012
 * @boundary OIDCの検証結果は本人確認だけ。CRDDのロール・管理許可ではない。
 */
import type { Configuration, IDToken } from "openid-client";
import { matchesSecret } from "./secret.ts";
import type { InvitationProof, VerifiedIdentity } from "./session.ts";

/** 外部ログイン・管理者設定の失敗を固定コードで搬送する。 @trace ARCH-000012 */
type LoginFailureCode =
  | "login_configuration_invalid"
  | "login_provider_unavailable"
  | "host_login_origin_invalid"
  | "host_administrator_unavailable"
  | "host_initialization_unavailable";

class LoginFailure extends Error {
  readonly code: LoginFailureCode;

  constructor(code: LoginFailureCode) {
    super(code);
    this.code = code;
  }
}

export function loginFailure(code: LoginFailureCode): Error {
  return new LoginFailure(code);
}

export function readLoginFailure(cause: unknown): LoginFailureCode | undefined {
  return cause instanceof LoginFailure ? cause.code : undefined;
}

export type PublicLoginProvider = Readonly<{ id: string; displayName: string }>;
export function isLoginProviderName(id: string): boolean {
  return /^[a-z][a-z0-9-]{0,63}$/u.test(id);
}

type Discovery = Readonly<{
  issuer: URL;
  clientId: string;
  clientSecret: string;
}>;

export type LoginProviderDefinition<C, Id extends string = string> = Readonly<{
  id: Id;
  displayName: string;
  environmentNames: readonly string[];
  readConfiguration(environment: NodeJS.ProcessEnv): C;
  parseConfiguration(value: unknown): C | null;
  discovery(configuration: C): Discovery;
  validateDiscoveryIssuer?(issuer: string, configuration: C): boolean;
  validateIssuer(issuer: string, configuration: C): boolean;
  acceptsTenant?(claims: IDToken, configuration: C): boolean;
  invitationScope: string;
  readVerifiedEmail(claims: IDToken): string | null;
  accountSelectionPrompt?: string;
}>;

export type ConfiguredLoginProvider = PublicLoginProvider &
  Readonly<{
    discovery: Discovery;
    validateDiscoveryIssuer(issuer: string): boolean;
    acceptsIssuer(issuer: string): boolean;
    acceptsTenant(claims: IDToken): boolean;
    invitationScope: string;
    readVerifiedEmail(claims: IDToken): string | null;
    accountSelectionPrompt?: string;
  }>;

export function defineLoginProvider<C, const Id extends string>(
  definition: LoginProviderDefinition<C, Id>,
) {
  if (!isLoginProviderName(definition.id))
    throw loginFailure("login_configuration_invalid");
  return Object.freeze({
    id: definition.id,
    displayName: definition.displayName,
    environmentNames: definition.environmentNames,
    readConfiguration: definition.readConfiguration,
    configure(input: unknown): ConfiguredLoginProvider {
      const config = definition.parseConfiguration(input);
      if (!config) throw loginFailure("login_configuration_invalid");
      return {
        id: definition.id,
        displayName: definition.displayName,
        discovery: definition.discovery(config),
        validateDiscoveryIssuer: (issuer) =>
          definition.validateDiscoveryIssuer?.(issuer, config) ??
          definition.validateIssuer(issuer, config),
        acceptsIssuer: (issuer) => definition.validateIssuer(issuer, config),
        acceptsTenant: (claims) =>
          definition.acceptsTenant?.(claims, config) ?? true,
        invitationScope: definition.invitationScope,
        readVerifiedEmail: definition.readVerifiedEmail,
        ...(definition.accountSelectionPrompt && {
          accountSelectionPrompt: definition.accountSelectionPrompt,
        }),
      };
    },
  });
}

const loginLifetime = 5 * 60_000;
const maximumPendingLogins = 128;

/** ブラウザー受付とHost CLIが利用する一回限りの外部ログイン。 @trace ARCH-000012 */
export interface LoginFlow {
  start(returnTo: string, invitationDigest?: string): Promise<LoginStart>;
  complete(
    search: URLSearchParams,
    browserBinding: string | undefined,
    signal: AbortSignal,
  ): Promise<LoginCompletion | null>;
}

export interface LoginStart {
  readonly location: URL;
  readonly browserBinding: string;
}

interface LoginCompletion {
  readonly identity: VerifiedIdentity;
  readonly returnTo: string;
  readonly invitation?: InvitationProof;
  readonly verifiedAccountLabel?: string;
}

type PendingLogin = Readonly<{
  browserBinding: string;
  verifier: string;
  nonce: string;
  expiresAt: number;
  returnTo: string;
  invitationDigest?: string;
}>;

/**
 * 起動時に選択した提供元とコールバックだけを使う。
 * @input Serverの非公開設定。クライアント本文・Hostヘッダーから組み立てない。
 * @returns ログインを開始し、同じブラウザーから一度だけ完了する操作。
 * @effect 提供元のメタデータ取得と、正しい相関を持つ応答のコード交換。
 * @security コード・外部トークン・秘密を結果やエラーに転記しない。
 */
export async function createLogin(
  provider: ConfiguredLoginProvider,
  input: {
    callback: URL;
    chooseAccount?: true;
    accountLabel?: true;
  },
): Promise<LoginFlow> {
  const callback = new URL(input.callback.href);
  const { issuer, clientId, clientSecret } = provider.discovery;
  const loopback =
    callback.protocol === "http:" && callback.hostname === "127.0.0.1";
  if (
    (!loopback && callback.protocol !== "https:") ||
    callback.username ||
    callback.password ||
    callback.search ||
    callback.hash ||
    issuer.protocol !== "https:" ||
    issuer.username ||
    issuer.password ||
    issuer.search ||
    issuer.hash ||
    issuer.pathname.includes("/.well-known/") ||
    !clientId ||
    !clientSecret
  )
    throw loginFailure("login_configuration_invalid");

  const oidc = await import("openid-client");
  let configuration: Configuration;
  try {
    configuration = await oidc.discovery(
      issuer,
      clientId,
      clientSecret,
      undefined,
      { execute: [oidc.enableNonRepudiationChecks], timeout: 5 },
    );
  } catch {
    throw loginFailure("login_provider_unavailable");
  }
  if (!provider.validateDiscoveryIssuer(configuration.serverMetadata().issuer))
    throw loginFailure("login_provider_unavailable");
  const pending = new Map<string, PendingLogin>();

  return Object.freeze({
    async start(returnTo: string, invitationDigest?: string) {
      const state = oidc.randomState();
      const nonce = oidc.randomNonce();
      const verifier = oidc.randomPKCECodeVerifier();
      const browserBinding = oidc.randomState();
      const location = oidc.buildAuthorizationUrl(configuration, {
        redirect_uri: callback.href,
        scope:
          invitationDigest || input.accountLabel
            ? provider.invitationScope
            : "openid",
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
        code_challenge_method: "S256",
        state,
        nonce,
        ...(input.chooseAccount && provider.accountSelectionPrompt
          ? { prompt: provider.accountSelectionPrompt }
          : {}),
      });
      const now = Date.now();
      for (const [key, login] of pending) {
        if (login.expiresAt <= now) pending.delete(key);
      }
      if (pending.size >= maximumPendingLogins)
        throw loginFailure("login_provider_unavailable");
      pending.set(state, {
        browserBinding,
        verifier,
        nonce,
        expiresAt: now + loginLifetime,
        returnTo,
        ...(invitationDigest ? { invitationDigest } : {}),
      });
      return { location, browserBinding };
    },

    async complete(
      search: URLSearchParams,
      browserBinding: string | undefined,
      signal: AbortSignal,
    ) {
      const ownedSearch = new URLSearchParams(search);
      const state = ownedSearch.get("state");
      if (
        signal.aborted ||
        !state ||
        new Set(ownedSearch.keys()).size !== [...ownedSearch.keys()].length
      )
        return null;
      const login = pending.get(state);
      if (!login || !matchesSecret(browserBinding, login.browserBinding))
        return null;
      // awaitより先に消費する。提供元拒否や通信失敗でも元の応答を再送しない。
      pending.delete(state);
      if (login.expiresAt <= Date.now()) return null;

      const received = new URL(callback.href);
      received.search = ownedSearch.toString();
      try {
        const tokens = await oidc.authorizationCodeGrant(
          configuration,
          received,
          {
            expectedState: state,
            expectedNonce: login.nonce,
            pkceCodeVerifier: login.verifier,
            idTokenExpected: true,
          },
        );
        const claims = tokens.claims();
        if (
          signal.aborted ||
          login.expiresAt <= Date.now() ||
          !claims ||
          typeof claims.iss !== "string" ||
          !provider.acceptsIssuer(claims.iss) ||
          !provider.acceptsTenant(claims) ||
          typeof claims.sub !== "string" ||
          !claims.sub ||
          claims.sub.length > 255
        )
          return null;
        const email =
          login.invitationDigest || input.accountLabel
            ? provider.readVerifiedEmail(claims)
            : null;
        const invitation = login.invitationDigest
          ? email !== null
            ? {
                digest: login.invitationDigest,
                email,
                emailVerified: true as const,
              }
            : null
          : undefined;
        if (invitation === null) return null;
        return Object.freeze({
          identity: { issuer: claims.iss, subject: claims.sub },
          returnTo: login.returnTo,
          ...(invitation ? { invitation } : {}),
          ...(input.accountLabel && email && { verifiedAccountLabel: email }),
        });
      } catch {
        return null;
      }
    },
  });
}
