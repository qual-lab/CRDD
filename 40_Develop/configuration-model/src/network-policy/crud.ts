/**
 * 選択Repositoryの現在の追加通信設定だけを読み取る。
 * @responsibility 固定Path・実体・不存在と障害を確認する。
 * @trace ARCH-000011
 */

import type { NetworkPolicyReadResult } from "./types.ts";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_NETWORK_POLICY,
  parseNetworkPolicyDocument,
} from "./validation.ts";
import {
  type ConfigurationFileRead,
  configurationPaths,
  readConfigurationFile,
} from "../storage/store.ts";

/**
 * 検証済みRootの現在設定を一回固定する。
 * @responsibility 親chainの前後同一性を確認し、Fileは設定共通の読取り条件で読む。
 * @trace ARCH-000011
 * @input repositoryRoot: 上位で確認したRepository Root。
 * @returns 不変設定・由来または固定停止理由。
 * @precondition 呼出し側が確認した絶対ディレクトリを渡す。
 * @postcondition 別Repositoryの値をCache・継承しない。
 * @effect 固定PathのmetadataとFileを読み、descriptorを閉じる。書込みは0。
 * @failure 不正内容はinvalid、読取り・実体確認不能はunavailable。
 * @invariant 不在だけ既定値。設定の取得は利用許可ではない。
 * @boundary 検証済みRepository内のconfigだけ。
 * @security Link・hardlink・差替え・任意Path入力を拒否する。
 * @concurrency 観測後の変更を返却済みSnapshotへ反映しない。
 */
export function readNetworkPolicy(
  repositoryRoot: string | null,
): NetworkPolicyReadResult {
  try {
    const paths = configurationPaths(repositoryRoot);
    if (!paths) throw new Error("root");
    const parents: { file: string; stat: fs.BigIntStats }[] = [];
    let missing: string | null = null;
    for (const file of [paths.repositoryRoot, paths.root, paths.config]) {
      try {
        const stat = fs.lstatSync(file, { bigint: true });
        if (
          !stat.isDirectory() ||
          stat.isSymbolicLink() ||
          fs.realpathSync.native(file) !== file
        )
          throw new Error("parent");
        parents.push({ file, stat });
      } catch (error) {
        if (file === paths.repositoryRoot) throw error;
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        missing = file;
        break;
      }
    }
    const file = path.join(paths.config, "network-policy.json");
    const read: ConfigurationFileRead =
      missing === null ? readConfigurationFile(file) : { status: "missing" };
    if (read.status === "missing") missing ??= file;
    let policy = DEFAULT_NETWORK_POLICY;
    let sourceFileHash: string | null = null;
    if (read.status === "file_invalid" || read.status === "changed")
      throw new Error("file");
    if (read.status !== "missing") {
      const parsed =
        read.status === "read" ? parseNetworkPolicyDocument(read.value) : null;
      if (read.status !== "read" || !parsed)
        return Object.freeze({
          status: "blocked",
          reason: "network_policy_invalid",
        });
      policy = parsed;
      sourceFileHash = read.sha256;
    } else {
      if (missing === null) throw new Error("missing");
      try {
        fs.lstatSync(missing);
        throw new Error("appeared");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
    for (const { file: parent, stat } of parents) {
      const after = fs.lstatSync(parent, { bigint: true });
      if (
        !after.isDirectory() ||
        after.isSymbolicLink() ||
        after.dev !== stat.dev ||
        after.ino !== stat.ino ||
        after.birthtimeNs !== stat.birthtimeNs ||
        fs.realpathSync.native(parent) !== parent
      )
        throw new Error("parent_changed");
    }
    return sourceFileHash === null
      ? Object.freeze({
          status: "ready",
          source: "default",
          policy,
          sourceFileHash: null,
        })
      : Object.freeze({
          status: "ready",
          source: "file",
          policy,
          sourceFileHash,
        });
  } catch {
    return Object.freeze({
      status: "blocked",
      reason: "network_policy_unavailable",
    });
  }
}
