/**
 * Docker Isolationの公開構成から固定資産と配置を取り出す試験補助。
 * @responsibility 下流の内部入口へ依存せず、公開のdescribeIsolationConfigurationだけで値を得る。
 * @trace ERB-IT-004
 * @level IT
 * @scope 固定構成の値取得だけ。実Docker・Filesystem操作なし。
 * @boundary Docker Isolationの公開入口。未知slotの拒否など内部入口の契約は同Packageの試験が所有する。
 */
import {
  describeIsolationConfiguration,
  type IsolationConfiguration,
} from "@qual-lab/crdd-docker-isolation";

/**
 * 公開構成からProviderの固定資産を取得する。
 * @responsibility Docker Isolationの公開入口だけを使う。
 * @trace ERB-IT-004
 * @boundary 公開構成の値取得だけ。
 */
export function describeDockerProviderAssets(
  provider: "codex",
): IsolationConfiguration<"codex">["assets"];
export function describeDockerProviderAssets(
  provider: "claude",
): IsolationConfiguration<"claude">["assets"];
export function describeDockerProviderAssets(
  provider: "codex" | "claude",
): IsolationConfiguration<"codex" | "claude">["assets"];
export function describeDockerProviderAssets(provider: "codex" | "claude") {
  return describeIsolationConfiguration(provider).assets;
}

/**
 * 公開構成からProviderの配置を取得する。
 * @responsibility Codexの二配置とClaudeの単一配置を公開構成のslotで選ぶ。
 * @trace ERB-IT-004
 * @boundary 公開構成の値取得だけ。Claudeのalternateは存在しないためprimaryを返す。
 */
export function describeDockerProviderExecutionLocations(
  provider: "codex" | "claude",
  profile: "primary" | "alternate",
) {
  const configuration = describeIsolationConfiguration(provider);
  return profile === "alternate" && configuration.provider === "codex"
    ? configuration.locations.alternate
    : configuration.locations.primary;
}
