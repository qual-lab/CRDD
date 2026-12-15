/**
 * Repository内AI実行の実効通信条件を純粋に組み立てる。
 * @responsibility Provider固定集合と追加Hostの技術検査・合成・Hashを所有する。
 * @trace ARCH-000004
 * @trace ARCH-000008
 */
import { createHash } from "node:crypto";
import net from "node:net";
import { types } from "node:util";

const PROVIDER_HOSTS = Object.freeze({
  codex: Object.freeze(["auth.openai.com", "chatgpt.com"]),
  claude: Object.freeze([
    "api.anthropic.com",
    "claude.ai",
    "platform.claude.com",
  ]),
});

/**
 * 一回のRepository内実行に使う技術設定を表す。
 * @responsibility 実効集合と同じ意味のHashを所有する。
 * @trace ARCH-000004
 * @shape 用途・Provider・Host・port・method・Hash。
 * @invariant Host配列を含め凍結する。
 * @boundary 上位の確認値と後続Proxy構成。
 * @security Authorityではなく、接続・DNS検証の成立も証明しない。
 * @compatibility ログイン用途へ追加集合を渡さない。
 */
export type DockerNetworkPolicy = Readonly<{
  purpose: "repository_ai_execution";
  provider: "codex" | "claude";
  allowedHosts: readonly string[];
  allowedPort: 443;
  allowedMethod: "CONNECT";
  policyHash: string;
}>;

/**
 * 実効設定の構成可否を返す。
 * @responsibility 不正入力から部分的な許可集合を返さない。
 * @trace ARCH-000004
 * @shape ready/policyまたはblocked/reason。
 * @invariant blockedにはpolicyがない。
 * @boundary 上位入力と技術検査。
 * @security 生入力・秘密値を理由へ複製しない。
 * @compatibility 正常でも通信許可・起動を発行しない。
 */
export type DockerNetworkPolicyResult =
  | Readonly<{ status: "ready"; policy: DockerNetworkPolicy }>
  | Readonly<{ status: "blocked"; reason: "docker_network_policy_invalid" }>;

/**
 * Provider固定Hostと一Repositoryの追加集合を合成する。
 * @responsibility Host文法・上限・不変性と実効Hashを固定する。
 * @trace ARCH-000004
 * @input provider: 対象Provider、additionalHosts: 最大32追加Host。
 * @returns 不変Policyまたは固定停止結果。
 * @precondition 上位がRepositoryと当該依頼の認可を別途結合する。
 * @postcondition 元配列を保持せず、整列した集合からHashを生成する。
 * @effect N/A: Process内の純粋計算。
 * @failure 不正Provider・配列・DNS名・重複・上限超過はblocked。
 * @invariant Role別設定やRepository探索を持たない。
 * @boundary 未信頼の値とDocker技術入力。
 * @security accessor・Proxy・疎配列を評価せず、IP直接指定を拒否する。
 * @concurrency N/A: 同期局所値だけ。
 */
export function prepareDockerNetworkPolicy(
  provider: unknown,
  additionalHosts: unknown,
): DockerNetworkPolicyResult {
  try {
    if (
      (provider !== "codex" && provider !== "claude") ||
      !Array.isArray(additionalHosts) ||
      types.isProxy(additionalHosts) ||
      Object.getPrototypeOf(additionalHosts) !== Array.prototype
    )
      throw new Error("input");
    if (
      additionalHosts.length > 32 ||
      Reflect.ownKeys(additionalHosts).length !== additionalHosts.length + 1
    )
      throw new Error("array");
    const additions = new Set<string>();
    for (let index = 0; index < additionalHosts.length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(
        additionalHosts,
        String(index),
      );
      if (
        !descriptor ||
        !Object.hasOwn(descriptor, "value") ||
        typeof descriptor.value !== "string" ||
        !/^[\x00-\x7f]*$/u.test(descriptor.value)
      )
        throw new Error("entry");
      const host = descriptor.value.toLowerCase();
      if (
        host.length === 0 ||
        host.length > 253 ||
        !/^[a-z0-9.-]+$/u.test(host) ||
        net.isIP(host) !== 0 ||
        host
          .split(".")
          .some(
            (label) =>
              label.length === 0 ||
              label.length > 63 ||
              !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/u.test(label),
          ) ||
        additions.has(host)
      )
        throw new Error("hostname");
      const canonicalHostname = new URL(`https://${host}/`).hostname;
      if (canonicalHostname !== host || net.isIP(canonicalHostname) !== 0)
        throw new Error("hostname");
      additions.add(host);
    }
    const allowedHosts = Object.freeze(
      [...new Set([...PROVIDER_HOSTS[provider], ...additions])].sort(),
    );
    const policyHash = createHash("sha256")
      .update("crdd-docker-network-policy\0")
      .update(
        JSON.stringify([
          "repository_ai_execution",
          provider,
          allowedHosts,
          443,
          "CONNECT",
        ]),
      )
      .digest("hex");
    return Object.freeze({
      status: "ready",
      policy: Object.freeze({
        purpose: "repository_ai_execution",
        provider,
        allowedHosts,
        allowedPort: 443,
        allowedMethod: "CONNECT",
        policyHash,
      }),
    });
  } catch {
    return Object.freeze({
      status: "blocked",
      reason: "docker_network_policy_invalid",
    });
  }
}
