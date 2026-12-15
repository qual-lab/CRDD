/**
 * 固定Seccomp実行物の技術定義と実体照合を所有する。
 *
 * @responsibility 共通Lifecycleに渡す固定技術値とSeccomp同一性の確認を所有する。
 * @trace ARCH-000004
 * @trace ARCH-000008
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const executorSeccompProfilePath = fileURLToPath(
  new URL("./provider-task-seccomp.json", import.meta.url),
);

/**
 * 固定ExecutorのSeccomp実物を同一性・容量・Hashで照合する。
 *
 * @responsibility 固定実行役Seccomp Profile（Codex・Claude共用）の候補集合、解決規則、曖昧時の拒否境界を所有する。
 * @trace ARCH-000004
 * @input expectedSha256: string、expectedBytes: number
 * @returns resolveFixedExecutorSeccompProfileの計算結果を返す。
 * @precondition 「expectedSha256: string、expectedBytes: number」がresolveFixedExecutorSeccompProfileの入力契約を満たす。
 * @postcondition resolveFixedExecutorSeccompProfileの責務を完了した結果だけを返す。
 * @effect resolveFixedExecutorSeccompProfileは固定Artifactのmetadataと本文だけを読み取る。
 * @failure resolveFixedExecutorSeccompProfileは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant resolveFixedExecutorSeccompProfileは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security resolveFixedExecutorSeccompProfileはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: resolveFixedExecutorSeccompProfileは共有非同期状態を持たない同期処理である。
 */
export function resolveFixedExecutorSeccompProfile(
  expectedSha256: string,
  expectedBytes: number,
) {
  try {
    const before = fs.lstatSync(executorSeccompProfilePath, {
      bigint: true,
    });
    if (
      !before.isFile() ||
      before.isSymbolicLink() ||
      before.size !== BigInt(expectedBytes) ||
      fs.realpathSync.native(executorSeccompProfilePath) !==
        executorSeccompProfilePath
    ) {
      return null;
    }
    const bytes = fs.readFileSync(executorSeccompProfilePath);
    const after = fs.lstatSync(executorSeccompProfilePath, {
      bigint: true,
    });
    if (
      before.dev !== after.dev ||
      before.ino !== after.ino ||
      before.size !== after.size ||
      before.mtimeNs !== after.mtimeNs ||
      createHash("sha256").update(bytes).digest("hex") !== expectedSha256
    ) {
      return null;
    }
    return executorSeccompProfilePath;
  } catch {
    return null;
  }
}
