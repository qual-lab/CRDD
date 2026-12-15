/**
 * 保護マウント元の実体観測を所有する。
 *
 * @responsibility マウント元の実体を観測し、置換・Link・観測不能を同一実体へ補完しない。
 * @trace ARCH-000008
 */
import fs from "node:fs";

/**
 * 使用Directoryの元実体を識別する。
 *
 * @responsibility Linkや観測不能を同一実体へ補完しない。
 * @trace ARCH-000008
 * @input directory: 利用許可を確認したcanonicalなDirectory所在。
 * @returns 実体metadataの相関。
 * @precondition 所在の利用許可は上位が確認する。
 * @postcondition 実体を作成・変更しない。
 * @effect Filesystem metadataを読む。
 * @failure 非Directory・Link・不明Identityは例外。
 * @invariant 名前だけで同一性を認定しない。
 * @boundary 借用所在と現在Filesystem。
 * @security 認証値を読取らない。
 * @concurrency 各使用前に再観測する。
 */
export function observeDockerDirectoryIdentity(directory: string): string {
  if (fs.realpathSync(directory) !== directory)
    throw new Error("docker_effect_filesystem_identity_invalid");
  const metadata = fs.lstatSync(directory, { bigint: true });
  if (
    !metadata.isDirectory() ||
    metadata.isSymbolicLink() ||
    metadata.dev <= 0n ||
    metadata.ino <= 0n ||
    metadata.birthtimeNs <= 0n
  )
    throw new Error("docker_effect_filesystem_identity_invalid");
  return `${metadata.dev}:${metadata.ino}:${metadata.birthtimeNs}`;
}

/**
 * 保護用のFile／Directoryの元実体を捕捉する。
 * @responsibility 通常MountのDirectory条件を広げず、元型とFileの後発変更を再確認する。
 * @trace ARCH-000008
 * @input source: 確定した保護Mount元。
 * @returns 元型・metadataの相関。Link・観測不能は例外。
 * @effect Filesystem metadataの読取りだけ。
 * @invariant 任意Fileを他のMount用途へ許可しない。
 */
export function observeDockerProtectedMountIdentity(source: string): string {
  if (fs.realpathSync(source) !== source)
    throw Error("docker_effect_filesystem_identity_invalid");
  const metadata = fs.lstatSync(source, { bigint: true });
  if (
    metadata.isSymbolicLink() ||
    metadata.dev <= 0n ||
    metadata.ino <= 0n ||
    metadata.birthtimeNs <= 0n
  )
    throw Error("docker_effect_filesystem_identity_invalid");
  if (metadata.isDirectory())
    return `directory:${observeDockerDirectoryIdentity(source)}`;
  if (!metadata.isFile())
    throw Error("docker_effect_filesystem_identity_invalid");
  return `file:${metadata.dev}:${metadata.ino}:${metadata.birthtimeNs}:${metadata.mtimeNs}:${metadata.size}`;
}

/** Reviewerの固定覆いが空の同種実体であることを、現在のIdentityと結合する。 */
export function observeDockerEmptyMountIdentity(
  source: string,
  kind: "file" | "directory",
): string {
  const identity = observeDockerProtectedMountIdentity(source);
  if (
    !identity.startsWith(`${kind}:`) ||
    (kind === "directory"
      ? fs.readdirSync(source).length !== 0
      : fs.lstatSync(source, { bigint: true }).size !== 0n) ||
    observeDockerProtectedMountIdentity(source) !== identity
  )
    throw Error("docker_isolation_reviewer_mask_invalid");
  return identity;
}
