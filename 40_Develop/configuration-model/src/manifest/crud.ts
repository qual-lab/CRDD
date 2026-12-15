/**
 * Repository Manifestの固定配置と検証済み読取りを所有する。
 * @responsibility 同じ読取り本文から宣言と非Authorityの内容Identityを返す。
 * @trace ARCH-000011
 * @boundary 検証済みRepository内の固定config。読取りのみで作成・認可は行わない。
 */
import fs from "node:fs";
import path from "node:path";
import { configurationPaths, readConfigurationFile } from "../storage/store.ts";
import { inspectRepositoryManifest } from "./validation.ts";
import type { RepositoryManifestReadResult } from "./types.ts";

export const REPOSITORY_MANIFEST_RELATIVE_PATH =
  ".crdd/config/repository-manifest.json" as const;

/**
 * 固定Manifestだけを読み、真正不存在・不正内容・観測不能を分離する。
 * @responsibility 親の前後実体を確認し、Fileは設定共通の読取り条件で読んで既存Schemaを確認する。
 * @trace ARCH-000011
 * @input repositoryRoot: 呼出し側が確認した絶対ディレクトリ。
 * @returns readyはManifestと読み取ったbytesのSHA256、その他は閉じた停止理由。
 * @precondition 利用許可と処置直前の再確認は呼出し元が所有する。
 * @postcondition 同じ読取りの値とHashだけを返し、状態をcacheしない。
 * @effect 読取りdescriptorを開閉するだけ。Directory・File・Lockを作成しない。
 * @failure ENOENTだけmissing。空・不正UTF-8・重複key・Schema不正はinvalid、
 *   hardlink・symlink・途中変更・close失敗・観測不能はunavailable。
 * @invariant 正常UTF-8のManifestでは、Identityは従来の復号本文のSHA256と同じ値になる。
 * @security Path・生本文・例外・認可を結果へ含めない。
 * @concurrency 観測後の変更は利用側が同じ入口を再読取りして確認する。
 */
export function readRepositoryManifest(
  repositoryRoot: string | null,
): RepositoryManifestReadResult {
  try {
    const paths = configurationPaths(repositoryRoot);
    if (!paths) throw new Error("root");
    const parents: { file: string; stat: fs.BigIntStats }[] = [];
    const unchanged = () => {
      for (const { file, stat } of parents) {
        const after = fs.lstatSync(file, { bigint: true });
        if (
          !after.isDirectory() ||
          after.isSymbolicLink() ||
          after.dev !== stat.dev ||
          after.ino !== stat.ino ||
          after.birthtimeNs !== stat.birthtimeNs ||
          fs.realpathSync.native(file) !== file
        )
          throw new Error("parent_changed");
      }
    };
    const absent = (file: string): RepositoryManifestReadResult => {
      try {
        fs.lstatSync(file);
        throw new Error("appeared");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
      unchanged();
      return Object.freeze({
        status: "missing",
        reason: "repository_manifest_missing",
      });
    };
    for (const file of [paths.repositoryRoot, paths.root, paths.config]) {
      let stat: fs.BigIntStats;
      try {
        stat = fs.lstatSync(file, { bigint: true });
      } catch (error) {
        if (
          file !== paths.repositoryRoot &&
          (error as NodeJS.ErrnoException).code === "ENOENT"
        )
          return absent(file);
        throw error;
      }
      if (
        !stat.isDirectory() ||
        stat.isSymbolicLink() ||
        fs.realpathSync.native(file) !== file
      )
        throw new Error("parent");
      parents.push({ file, stat });
    }
    const file = path.join(paths.config, "repository-manifest.json");
    const read = readConfigurationFile(file);
    if (read.status === "missing") return absent(file);
    if (read.status === "file_invalid" || read.status === "changed")
      throw new Error("file");
    unchanged();
    const manifest =
      read.status === "read" ? inspectRepositoryManifest(read.value) : null;
    if (read.status !== "read" || !manifest)
      return Object.freeze({
        status: "blocked",
        reason: "repository_manifest_invalid",
      });
    return Object.freeze({
      status: "ready",
      manifest,
      identity: read.sha256,
    });
  } catch {
    return Object.freeze({
      status: "blocked",
      reason: "repository_manifest_unavailable",
    });
  }
}
