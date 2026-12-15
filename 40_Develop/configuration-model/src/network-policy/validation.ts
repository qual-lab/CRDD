/**
 * Repository追加通信設定の値とJSON文法を所有する。
 * @responsibility 閉じたキー集合・配列・上限を確認し、技術通信許可は判定しない。
 * @trace ARCH-000011
 */

import type { NetworkPolicy } from "./types.ts";

export const DEFAULT_NETWORK_POLICY: NetworkPolicy = Object.freeze({
  allowedHosts: Object.freeze([
    "registry.npmjs.org",
    "pypi.org",
    "files.pythonhosted.org",
  ]),
});

/**
 * JSONの閉じた設定文法を検査する。
 * @responsibility 未知・欠落項目と値を拒否する。重複keyは設定共通のReaderが拒否済み。
 * @trace ARCH-000011
 * @input value: 設定共通のReaderが重複keyなしで解析した値。
 * @returns 不変設定またはnull。
 * @precondition 呼出し元が設定Fileの読取り境界を確認する。
 * @postcondition 元配列への参照を保持しない。
 * @effect N/A: 局所計算だけ。
 * @failure Key・要素・上限の不正はnull。版の欄を含む旧形式も未知Keyとしてnull。
 * @invariant Hostnameの技術判断を含めない。
 * @boundary JSON本文と値契約。
 * @security 設定をAuthorityへ昇格しない。
 * @concurrency N/A: 同期局所計算。
 */
export function parseNetworkPolicyDocument(
  value: unknown,
): NetworkPolicy | null {
  try {
    if (!value || typeof value !== "object" || Array.isArray(value))
      return null;
    const keys = Object.keys(value);
    if (keys.length !== 1 || !keys.includes("allowedHosts")) return null;
    const record = value as Record<string, unknown>;
    if (
      !Array.isArray(record.allowedHosts) ||
      record.allowedHosts.length > 32 ||
      record.allowedHosts.some(
        (host: unknown) => typeof host !== "string" || host.length > 253,
      )
    )
      return null;
    return Object.freeze({
      allowedHosts: Object.freeze([...record.allowedHosts] as string[]),
    });
  } catch {
    return null;
  }
}
