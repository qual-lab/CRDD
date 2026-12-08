/**
 * サーバーで許可するログイン提供元を構成する。
 * @responsibility 組み込みの提供元一覧を起動時のログイン設定へ結び付ける。
 * @trace ARCH-000012
 * @boundary 認可・Cookie・外部通信はここで所有しない。
 */
import { googleLogin, type GoogleLoginSettings } from "./google.ts";
import {
  type ConfiguredLoginProvider,
  defineLoginProvider,
  loginFailure,
} from "./login.ts";

type Registration = Readonly<{
  configure(input: unknown): ConfiguredLoginProvider;
}>;

export type LoginProviderId = keyof typeof loginProviderRegistry;
/** 起動時に選んだ提供元だけを検査するログイン設定。 */
export type LoginProviderConfiguration = Readonly<{
  google?: GoogleLoginSettings;
}>;

export const loginProviderRegistry = Object.freeze({
  [googleLogin.id]: defineLoginProvider(googleLogin),
});

export function isLoginProviderId(value: unknown): value is LoginProviderId {
  return (
    typeof value === "string" && Object.hasOwn(loginProviderRegistry, value)
  );
}

/**
 * 起動入力を登録済みのログイン提供元へ対応付け、各提供元に詳細を検査させる。
 * 空・不正・未登録の構成と、返却IDの不一致を固定理由で拒否する。ログインは開始しない。
 */
export function configureLoginProviders(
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
