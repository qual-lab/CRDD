/**
 * 起動設定から静的に登録されたGitホスト提供元を選ぶ。
 * @responsibility 設定を一度検査し、Server固有の接続を組み立てる。
 * @trace ARCH-000012
 * @boundary 現在の認可、外部通信、セッションの保管は行わない。
 */
import { gitHubProvider } from "./github.ts";
import {
  type ConfiguredGitHost,
  createGitHostRuntime,
  defineGitHostProvider,
  gitHostConfigurationFailure,
  type GitHostIdentity,
  type GitHostRuntime,
  type ReadGitHostSecret,
  type RegisteredGitHostProvider,
} from "./host.ts";

const providers: ReadonlyMap<string, RegisteredGitHostProvider> = new Map([
  [gitHubProvider.id, defineGitHostProvider(gitHubProvider)],
]);

/** 設定の資格だけを子プロセス等へ引き継がない。 */
export function isGitHostCredentialEnvironment(name: string) {
  const key = name.toUpperCase();
  if (!/^[A-Z0-9_]+$/u.test(key)) return false;
  if (key.startsWith("CRDD_GIT_HOST_") && key.length > "CRDD_GIT_HOST_".length)
    return true;
  return [...providers.values()].some(
    ({ credentialEnvironmentPrefix }) =>
      credentialEnvironmentPrefix !== undefined &&
      key.startsWith(credentialEnvironmentPrefix) &&
      key.length > credentialEnvironmentPrefix.length,
  );
}

/**
 * 共有の起動入力を検査して、登録済みのGitホスト構成を組み立てる。
 * 不正・重複・未対応の構成は固定理由で拒否する。資格の読取りは提供元へ委ね、通信は開始しない。
 */
export function configureGitHosts(
  value: unknown,
  registered: ReadonlyMap<string, RegisteredGitHostProvider>,
  readValue?: ReadGitHostSecret,
): ConfiguredGitHost[] {
  if (!Array.isArray(value))
    throw gitHostConfigurationFailure("git_hosts_configuration_invalid");
  const count = value.length;
  if (!Number.isSafeInteger(count) || count < 0 || count > 16)
    throw gitHostConfigurationFailure("git_hosts_configuration_invalid");
  const hosts = new Set<string>();
  const configurations: ConfiguredGitHost[] = [];
  for (let index = 0; index < count; index++) {
    const entry: unknown = value[index];
    if (
      !entry ||
      typeof entry !== "object" ||
      Array.isArray(entry) ||
      Object.keys(entry).some(
        (key) => !["host", "provider", "apiBase", "providerData"].includes(key),
      )
    )
      throw gitHostConfigurationFailure("git_hosts_configuration_invalid");
    const {
      host,
      provider: providerId,
      apiBase,
      providerData,
    } = entry as Partial<GitHostIdentity & { providerData: unknown }>;
    const provider =
      typeof providerId === "string" ? registered.get(providerId) : undefined;
    if (
      typeof host !== "string" ||
      host.length > 253 ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(
        host,
      ) ||
      !provider ||
      provider.id !== providerId ||
      !/^[a-z0-9][a-z0-9-]{0,31}$/u.test(providerId) ||
      !provider.acceptsHost(host) ||
      hosts.has(host) ||
      (apiBase !== undefined &&
        (typeof apiBase !== "string" ||
          provider.acceptsApiBase?.(apiBase, host) !== true))
    )
      throw gitHostConfigurationFailure("git_hosts_configuration_invalid");
    const identity: GitHostIdentity = {
      host,
      provider: provider.id,
      ...(apiBase !== undefined && { apiBase }),
    };
    hosts.add(host);
    configurations.push({
      provider,
      configuration: Object.freeze(identity),
      operations: provider.configure(identity, providerData, readValue),
    });
  }
  return configurations;
}

/** 検査した起動設定を資格や生入力と区別して、Serverの組立てへ直接渡す。 */
export class ConfiguredGitHosts {
  readonly #entries: readonly ConfiguredGitHost[];

  constructor(value: unknown, readValue?: ReadGitHostSecret) {
    this.#entries = configureGitHosts(value, providers, readValue);
    Object.freeze(this);
  }

  static #readEntries(value: unknown): readonly ConfiguredGitHost[] {
    if (value === undefined) return [];
    if (value !== null && typeof value === "object" && #entries in value)
      return value.#entries;
    throw gitHostConfigurationFailure("git_hosts_configuration_invalid");
  }

  static count(value: unknown): number {
    return ConfiguredGitHosts.#readEntries(value).length;
  }

  /** 検査をやり直さず、Server固有の接続先と観測状態を組み立てる。 */
  static createHosts(value: unknown): readonly GitHostRuntime[] {
    return ConfiguredGitHosts.#readEntries(value).map(createGitHostRuntime);
  }
}
