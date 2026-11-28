/** 提供元固有の設定と発行者検査を、共通のログイン設定へ結合する。 @trace ARCH-000012 */
import type { IDToken } from "openid-client";
import { loginFailure } from "./login-error.ts";
import { googleLogin } from "./login-google.ts";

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

type Registration = Readonly<{
  configure(input: unknown): ConfiguredLoginProvider;
}>;

export const loginProviderRegistry = Object.freeze({
  [googleLogin.id]: defineLoginProvider(googleLogin),
});

export type LoginProviderId = keyof typeof loginProviderRegistry;
export type LoginProviderConfiguration = Readonly<{
  [Id in LoginProviderId]?: ReturnType<
    (typeof loginProviderRegistry)[Id]["readConfiguration"]
  >;
}>;

export function isLoginProviderId(value: unknown): value is LoginProviderId {
  return (
    typeof value === "string" && Object.hasOwn(loginProviderRegistry, value)
  );
}

/** 未登録の提供元を使わず、設定の詳細は対応する提供元だけが検査する。 */
export function configuredLoginProviders(
  config: unknown,
  registry: Readonly<Record<string, Registration>> = loginProviderRegistry,
): ConfiguredLoginProvider[] {
  if (!config || typeof config !== "object" || Array.isArray(config))
    throw loginFailure("login_configuration_invalid");
  const entries = Object.entries(config);
  if (!entries.length) throw loginFailure("login_configuration_invalid");
  return entries.map(([id, value]) => {
    const definition = Object.hasOwn(registry, id) ? registry[id] : undefined;
    if (!definition) throw loginFailure("login_configuration_invalid");
    const provider = definition.configure(value);
    if (provider.id !== id) throw loginFailure("login_configuration_invalid");
    return provider;
  });
}
