/**
 * RepositoryのGit配置・実体・構成を検査し、用途限定の観測結果を返す。
 * @responsibility RepositoryのGit配置・実体・構成を検査し、用途限定の観測結果を返す。
 * @trace ARCH-000002
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { TextDecoder, types } from "node:util";

/**
 * Exact Repository Rootを読み取る。
 *
 * @responsibility Exact Repository Rootの読取り元、上限、読取不能時の結果境界を所有する。
 * @trace ARCH-000002
 * @input value: unknown
 * @returns string | nullを返す。
 * @precondition 「value: unknown」がreadExactRepositoryRootの入力契約を満たす。
 * @postcondition readExactRepositoryRootの責務を完了した結果だけを返す。
 * @effect N/A: readExactRepositoryRootは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure readExactRepositoryRootは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant readExactRepositoryRootは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: readExactRepositoryRootはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: readExactRepositoryRootは共有非同期状態を持たない同期処理である。
 */
function readExactRepositoryRoot(value: unknown): string | null {
  try {
    if (
      !value ||
      typeof value !== "object" ||
      types.isProxy(value) ||
      Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))
    )
      return null;
    const descriptors = Object.getOwnPropertyDescriptors(value);
    if (Reflect.ownKeys(descriptors).length !== 1) return null;
    const descriptor = descriptors.repositoryRoot;
    if (
      !descriptor ||
      !Object.hasOwn(descriptor, "value") ||
      descriptor.get !== undefined ||
      descriptor.set !== undefined ||
      descriptor.enumerable !== true
    )
      return null;
    const candidate = descriptor.value;
    return typeof candidate === "string" &&
      candidate.length > 0 &&
      path.isAbsolute(candidate) &&
      !/[\u0000-\u001f\u007f]/u.test(candidate)
      ? candidate
      : null;
  } catch {
    return null;
  }
}

/**
 * responseを決定する。
 *
 * @responsibility responseの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000002
 * @input status: S、reason: string、layout: T | null
 * @returns responseの計算結果を返す。
 * @precondition 「status: S、reason: string、layout: T | null」がresponseの入力契約を満たす。
 * @postcondition responseの責務を完了した結果だけを返す。
 * @effect N/A: responseは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: responseは独自の失敗分岐を所有しない。
 * @invariant responseは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: responseはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: responseは共有非同期状態を持たない同期処理である。
 */
function response<const S extends string, T>(
  status: S,
  reason: string,
  layout: T | null = null,
) {
  return Object.freeze({
    status,
    reason,
    layout,
    pathsRecorded: false,
    gitMetadataWriteIssued: false,
    runtimeCapabilityIssued: false,
  });
}

/**
 * Git Repository Layout 候補を観測する。
 *
 * @responsibility Git Repository Layout 候補の観測対象、取得根拠、観測不能結果の境界を所有する。
 * @trace ARCH-000002
 * @input rawInput: unknown
 * @returns inspectGitRepositoryLayoutの計算結果を返す。
 * @precondition 「rawInput: unknown」がinspectGitRepositoryLayoutの入力契約を満たす。
 * @postcondition inspectGitRepositoryLayoutの責務を完了した結果だけを返す。
 * @effect Filesystemの配置・実体・構成を読み取る。書込みやProcess起動は行わない。
 * @failure inspectGitRepositoryLayoutは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant inspectGitRepositoryLayoutは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: inspectGitRepositoryLayoutはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: inspectGitRepositoryLayoutは共有非同期状態を持たない同期処理である。
 */
export function inspectGitRepositoryLayout(rawInput: unknown) {
  const repositoryRoot = readExactRepositoryRoot(rawInput);
  if (repositoryRoot === null)
    return response("blocked", "repository_git_layout_input_invalid");
  try {
    const layout = resolveRepositoryGitLayout(repositoryRoot);
    return response(
      "candidate",
      "repository_git_layout_resolved_candidate",
      summarizeRepositoryGitLayout(layout),
    );
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error ? error.code : null;
    const message = error instanceof Error ? error.message : "";
    if (code === "ENOENT")
      return response("blocked", "repository_worktree_required");
    if (
      [
        "repository_git_marker_link_rejected",
        "repository_git_file_invalid",
        "repository_git_marker_invalid",
        "repository_git_config_unsupported",
      ].includes(message)
    )
      return response("blocked", message);
    return response("blocked", "repository_git_layout_invalid");
  }
}

const utf8Decoder = new TextDecoder("utf-8", { fatal: true });

const OBJECT_ID = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u;

const SAFE_REF = /^refs\/(?:heads|tags)\/[A-Za-z0-9._/-]{1,1024}$/u;

/**
 * repository-layoutで使用するEntity Typeの値契約を定義する。
 *
 * @responsibility Entity TypeのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000002
 * @shape EntityTypeが表すProperty、識別子およびRelationを型として固定する。
 * @invariant EntityTypeで宣言した値と責務の対応を維持する。
 * @boundary N/A: EntityTypeの宣言は外部境界を開かない。
 * @security N/A: EntityTypeはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility EntityTypeの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type EntityType = "file" | "directory";

/**
 * repository-layoutで使用するLayout Kindの値契約を定義する。
 *
 * @responsibility Layout KindのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000002
 * @shape LayoutKindが表すProperty、識別子およびRelationを型として固定する。
 * @invariant LayoutKindで宣言した値と責務の対応を維持する。
 * @boundary N/A: LayoutKindの宣言は外部境界を開かない。
 * @security N/A: LayoutKindはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility LayoutKindの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type LayoutKind = "normal_worktree" | "gitfile_worktree" | "linked_worktree";

/**
 * repository-layoutで使用するEntity Identityの値契約を定義する。
 *
 * @responsibility Entity IdentityのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000002
 * @shape EntityIdentityが表すProperty、識別子およびRelationを型として固定する。
 * @invariant EntityIdentityで宣言した値と責務の対応を維持する。
 * @boundary N/A: EntityIdentityの宣言は外部境界を開かない。
 * @security N/A: EntityIdentityはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility EntityIdentityの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type EntityIdentity = Readonly<{
  type: EntityType;
  dev: bigint;
  ino: bigint;
  birthtimeNs: bigint;
  size: bigint;
  mode: bigint;
  mtimeNs: bigint;
  ctimeNs: bigint;
}>;

/**
 * repository-layoutで使用するEntity Snapshotの値契約を定義する。
 *
 * @responsibility Entity SnapshotのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000002
 * @shape EntitySnapshotが表すProperty、識別子およびRelationを型として固定する。
 * @invariant EntitySnapshotで宣言した値と責務の対応を維持する。
 * @boundary N/A: EntitySnapshotの宣言は外部境界を開かない。
 * @security N/A: EntitySnapshotはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility EntitySnapshotの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type EntitySnapshot = Readonly<{
  realPath: string;
  identity: EntityIdentity;
}>;
type RepositoryConfigSnapshot = EntitySnapshot &
  Readonly<{ contentSha256?: string }>;

/**
 * repository-layoutで使用するRepository Git Layoutの値契約を定義する。
 *
 * @responsibility Repository Git LayoutのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000002
 * @shape RepositoryGitLayoutが表すProperty、識別子およびRelationを型として固定する。
 * @invariant RepositoryGitLayoutで宣言した値と責務の対応を維持する。
 * @boundary N/A: RepositoryGitLayoutの宣言は外部境界を開かない。
 * @security N/A: RepositoryGitLayoutはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility RepositoryGitLayoutの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type RepositoryGitLayout = Readonly<{
  kind: LayoutKind;
  root: EntitySnapshot;
  gitDirectory: EntitySnapshot;
  commonDirectory: EntitySnapshot;
  headReference: string | null;
  headSnapshot: EntitySnapshot;
  configSnapshot: RepositoryConfigSnapshot;
  plainConfig: boolean;
  infoDirectory: EntitySnapshot | null;
  excludeSnapshot: EntitySnapshot | null;
  excludeContents?: Buffer;
  structuralGraph: readonly EntitySnapshot[];
}>;

/**
 * repository-layoutで使用するStable File Bytesの値契約を定義する。
 *
 * @responsibility Stable File BytesのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000002
 * @shape StableFileBytesが表すProperty、識別子およびRelationを型として固定する。
 * @invariant StableFileBytesで宣言した値と責務の対応を維持する。
 * @boundary N/A: StableFileBytesの宣言は外部境界を開かない。
 * @security N/A: StableFileBytesはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility StableFileBytesの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type StableFileBytes = Readonly<{ value: Buffer; snapshot: EntitySnapshot }>;

/**
 * Enoentかを判定する。
 *
 * @responsibility Enoentの判定条件とtrue／false境界を所有する。
 * @trace ARCH-000002
 * @input error: unknown
 * @returns booleanを返す。
 * @precondition 「error: unknown」がisEnoentの入力契約を満たす。
 * @postcondition isEnoentの責務を完了した結果だけを返す。
 * @effect N/A: isEnoentは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isEnoentは独自の失敗分岐を所有しない。
 * @invariant isEnoentは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isEnoentはProcess内の同一Subsystemで完結する。
 * @security N/A: isEnoentはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: isEnoentは共有非同期状態を持たない同期処理である。
 */
export function isEnoent(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

/**
 * identityを決定する。
 *
 * @responsibility identityの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000002
 * @input metadata: fs.BigIntStats、expectedType: EntityType
 * @returns EntityIdentityを返す。
 * @precondition 「metadata: fs.BigIntStats、expectedType: EntityType」がidentityの入力契約を満たす。
 * @postcondition identityの責務を完了した結果だけを返す。
 * @effect N/A: identityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure identityは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant identityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: identityはProcess内の同一Subsystemで完結する。
 * @security N/A: identityはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: identityは共有非同期状態を持たない同期処理である。
 */
export function identity(
  metadata: fs.BigIntStats,
  expectedType: EntityType,
): EntityIdentity {
  // Windowsの64bit File IDはNodeのBigInt64Arrayで負値になり得る。
  const ino =
    process.platform === "win32" &&
    typeof metadata.ino === "bigint" &&
    metadata.ino >= -(1n << 63n) &&
    metadata.ino < 0n
      ? BigInt.asUintN(64, metadata.ino)
      : metadata.ino;
  const isTypeValid =
    expectedType === "file" ? metadata.isFile() : metadata.isDirectory();
  if (
    !isTypeValid ||
    metadata.isSymbolicLink() ||
    typeof ino !== "bigint" ||
    metadata.dev <= 0n ||
    ino <= 0n ||
    metadata.birthtimeNs <= 0n
  )
    throw new Error("repository_git_layout_invalid");
  return Object.freeze({
    type: expectedType,
    dev: metadata.dev,
    ino,
    birthtimeNs: metadata.birthtimeNs,
    size: metadata.size,
    mode: metadata.mode,
    mtimeNs: metadata.mtimeNs,
    ctimeNs: metadata.ctimeNs,
  });
}

/**
 * Identityが同一かを判定する。
 *
 * @responsibility Identityの同一性Propertyと一致／不一致境界を所有する。
 * @trace ARCH-000002
 * @input left: EntityIdentity、right: EntityIdentity
 * @returns booleanを返す。
 * @precondition 「left: EntityIdentity、right: EntityIdentity」がsameIdentityの入力契約を満たす。
 * @postcondition sameIdentityの責務を完了した結果だけを返す。
 * @effect N/A: sameIdentityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: sameIdentityは独自の失敗分岐を所有しない。
 * @invariant sameIdentityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: sameIdentityはProcess内の同一Subsystemで完結する。
 * @security N/A: sameIdentityはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: sameIdentityは共有非同期状態を持たない同期処理である。
 */
export function sameIdentity(
  left: EntityIdentity,
  right: EntityIdentity,
): boolean {
  return (
    left.type === right.type &&
    left.dev === right.dev &&
    left.ino === right.ino &&
    left.birthtimeNs === right.birthtimeNs &&
    left.size === right.size &&
    left.mode === right.mode &&
    left.mtimeNs === right.mtimeNs &&
    left.ctimeNs === right.ctimeNs
  );
}

/**
 * 自己生成の一時Directory・Git管理fileの実体照合値を作る。
 * @responsibility 名前が同じ別実体の誤回収・途中差替えの見逃しを避ける。
 * @trace ARCH-000009
 * @input info: lstat結果。
 * @returns 非秘密の照合Hash。
 * @precondition 呼出し側が対象を確定済みのlstat／fstat結果。
 * @postcondition Authorityは発行しない。
 * @effect N/A: 局所計算。
 * @failure 計算失敗を呼出し元へ返す。
 * @invariant Pathだけに依存しない。
 * @boundary 同一Process。
 * @security dev・ino・生成時刻を使用する。
 * @concurrency 内容更新によって変わらない識別属性だけを使う。
 */
export function temporaryIdentity(info: fs.Stats): string {
  return createHash("sha256")
    .update(JSON.stringify([info.dev, info.ino, info.birthtimeMs]))
    .digest("hex");
}

/**
 * Snapshotを検証する。
 *
 * @responsibility Snapshotの検証根拠、成立条件、観測不能時の拒否境界を所有する。
 * @trace ARCH-000002
 * @input snapshot: EntitySnapshot
 * @returns N/A: verifySnapshotは戻り値を返さない。
 * @precondition 「snapshot: EntitySnapshot」がverifySnapshotの入力契約を満たす。
 * @postcondition verifySnapshotの責務を完了して呼出し元へ制御を戻す。
 * @effect verifySnapshotはFilesystemの読取りまたは書込みを実行する。
 * @failure verifySnapshotは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant verifySnapshotは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security N/A: verifySnapshotはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: verifySnapshotは共有非同期状態を持たない同期処理である。
 */
export function verifySnapshot(snapshot: EntitySnapshot): void {
  const current = identity(
    fs.lstatSync(snapshot.realPath, { bigint: true }),
    snapshot.identity.type,
  );
  if (
    !sameIdentity(snapshot.identity, current) ||
    fs.realpathSync.native(snapshot.realPath) !== snapshot.realPath
  ) {
    throw new Error("repository_git_layout_changed");
  }
}

/**
 * Entity Snapshotを検証する。
 *
 * @responsibility Entity Snapshotの検証根拠、成立条件、観測不能時の拒否境界を所有する。
 * @trace ARCH-000002
 * @input snapshot: EntitySnapshot
 * @returns N/A: verifyEntitySnapshotは戻り値を返さない。
 * @precondition 「snapshot: EntitySnapshot」がverifyEntitySnapshotの入力契約を満たす。
 * @postcondition verifyEntitySnapshotの責務を完了して呼出し元へ制御を戻す。
 * @effect verifyEntitySnapshotはFilesystemの読取りまたは書込みを実行する。
 * @failure verifyEntitySnapshotは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant verifyEntitySnapshotは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security N/A: verifyEntitySnapshotはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: verifyEntitySnapshotは共有非同期状態を持たない同期処理である。
 */
export function verifyEntitySnapshot(snapshot: EntitySnapshot): void {
  const current = identity(
    fs.lstatSync(snapshot.realPath, { bigint: true }),
    snapshot.identity.type,
  );
  if (
    snapshot.identity.type !== current.type ||
    snapshot.identity.dev !== current.dev ||
    snapshot.identity.ino !== current.ino ||
    snapshot.identity.birthtimeNs !== current.birthtimeNs ||
    fs.realpathSync.native(snapshot.realPath) !== snapshot.realPath
  ) {
    throw new Error("repository_git_layout_changed");
  }
}

/**
 * Snapshotsを検証する。
 *
 * @responsibility Snapshotsの検証根拠、成立条件、観測不能時の拒否境界を所有する。
 * @trace ARCH-000002
 * @input snapshots: readonly EntitySnapshot[]
 * @returns N/A: verifySnapshotsは戻り値を返さない。
 * @precondition 「snapshots: readonly EntitySnapshot[]」がverifySnapshotsの入力契約を満たす。
 * @postcondition verifySnapshotsの責務を完了して呼出し元へ制御を戻す。
 * @effect Git管理領域・制御File・Path実体をFilesystemから読み取り、配置の変化を確認する。書込みは行わない。
 * @failure N/A: verifySnapshotsは独自の失敗分岐を所有しない。
 * @invariant verifySnapshotsは入力から導いた結果以外の共有状態を変更しない。
 * @boundary Filesystem上のGit管理領域・制御Fileと検証結果の境界。
 * @security N/A: verifySnapshotsはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: verifySnapshotsは共有非同期状態を持たない同期処理である。
 */
function verifySnapshots(snapshots: readonly EntitySnapshot[]): void {
  for (const snapshot of snapshots) {
    if (snapshot.identity.type === "directory") verifyEntitySnapshot(snapshot);
    else verifySnapshot(snapshot);
  }
}

/**
 * Layout For Writeを検証する。
 *
 * @responsibility Layout For Writeの検証根拠、成立条件、観測不能時の拒否境界を所有する。
 * @trace ARCH-000002
 * @input layout: RepositoryGitLayout
 * @returns N/A: verifyLayoutForWriteは戻り値を返さない。
 * @precondition 「layout: RepositoryGitLayout」がverifyLayoutForWriteの入力契約を満たす。
 * @postcondition verifyLayoutForWriteの責務を完了して呼出し元へ制御を戻す。
 * @effect Git管理領域・制御File・Path実体をFilesystemから読み取り、配置の変化を確認する。書込みは行わない。
 * @failure N/A: verifyLayoutForWriteは独自の失敗分岐を所有しない。
 * @invariant verifyLayoutForWriteは入力から導いた結果以外の共有状態を変更しない。
 * @boundary Filesystem上のGit管理領域・制御Fileと検証結果の境界。
 * @security N/A: verifyLayoutForWriteはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: verifyLayoutForWriteは共有非同期状態を持たない同期処理である。
 */
export function verifyLayoutForWrite(layout: RepositoryGitLayout): void {
  for (const snapshot of layout.structuralGraph) {
    if (snapshot === layout.infoDirectory) verifyEntitySnapshot(snapshot);
    else verifySnapshot(snapshot);
  }
}

/**
 * directory Realpathを決定する。
 *
 * @responsibility directory Realpathの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000002
 * @input target: string
 * @returns EntitySnapshotを返す。
 * @precondition 「target: string」がdirectoryRealpathの入力契約を満たす。
 * @postcondition directoryRealpathの責務を完了した結果だけを返す。
 * @effect directoryRealpathはFilesystemの読取りまたは書込みを実行する。
 * @failure directoryRealpathは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant directoryRealpathは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security N/A: directoryRealpathはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: directoryRealpathは共有非同期状態を持たない同期処理である。
 */
function directoryRealpath(target: string): EntitySnapshot {
  const before = identity(fs.lstatSync(target, { bigint: true }), "directory");
  const realPath = fs.realpathSync.native(target);
  const resolved =
    realPath === target
      ? null
      : identity(fs.lstatSync(realPath, { bigint: true }), "directory");
  const after = identity(fs.lstatSync(target, { bigint: true }), "directory");
  if (
    (resolved !== null && !sameIdentity(before, resolved)) ||
    !sameIdentity(before, after)
  ) {
    throw new Error("repository_git_layout_changed");
  }
  return Object.freeze({ realPath, identity: before });
}

/**
 * Stable File Bytesを読み取る。
 *
 * @responsibility Stable File Bytesの読取り元、実体、読取不能時の結果境界を所有する。
 * @trace ARCH-000002
 * @input target: string、parentSnapshots: readonly EntitySnapshot[]、shouldAllowEmpty
 * @returns StableFileBytesを返す。
 * @precondition 「target: string、parentSnapshots: readonly EntitySnapshot[]、shouldAllowEmpty」がreadStableFileBytesの入力契約を満たす。
 * @postcondition readStableFileBytesの責務を完了した結果だけを返す。
 * @effect readStableFileBytesはFilesystemの読取りまたは書込みを実行する。
 * @failure readStableFileBytesは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant readStableFileBytesは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security N/A: readStableFileBytesはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: readStableFileBytesは共有非同期状態を持たない同期処理である。
 */
export function readStableFileBytes(
  target: string,
  parentSnapshots: readonly EntitySnapshot[] = [],
  shouldAllowEmpty = false,
  maxBytes = Number.MAX_SAFE_INTEGER,
): StableFileBytes {
  verifySnapshots(parentSnapshots);
  if (fs.realpathSync.native(target) !== target) {
    throw new Error("repository_git_file_boundary_invalid");
  }
  const pathBefore = identity(fs.lstatSync(target, { bigint: true }), "file");
  if (
    (!shouldAllowEmpty && pathBefore.size <= 0n) ||
    pathBefore.size > BigInt(maxBytes) ||
    !Number.isSafeInteger(Number(pathBefore.size))
  ) {
    throw new Error("repository_git_file_size_invalid");
  }
  const noFollow =
    process.platform === "win32" ? 0 : (fs.constants.O_NOFOLLOW ?? 0);
  let descriptor: number | null = null;
  let failure: unknown = null;
  let result: StableFileBytes | null = null;
  try {
    descriptor = fs.openSync(target, fs.constants.O_RDONLY | noFollow);
    const before = identity(fs.fstatSync(descriptor, { bigint: true }), "file");
    if (!sameIdentity(pathBefore, before)) {
      throw new Error("repository_git_file_changed");
    }
    const buffer = Buffer.alloc(Number(before.size));
    let offset = 0;
    while (offset < buffer.length) {
      const count = fs.readSync(
        descriptor,
        buffer,
        offset,
        buffer.length - offset,
        null,
      );
      if (count === 0) break;
      offset += count;
    }
    if (BigInt(offset) !== before.size)
      throw new Error("repository_git_file_changed");
    if (fs.readSync(descriptor, Buffer.alloc(1), 0, 1, null) !== 0)
      throw new Error("repository_git_file_changed");
    const after = identity(fs.fstatSync(descriptor, { bigint: true }), "file");
    const pathAfter = identity(fs.lstatSync(target, { bigint: true }), "file");
    if (
      !sameIdentity(before, after) ||
      !sameIdentity(before, pathAfter) ||
      fs.realpathSync.native(target) !== target
    ) {
      throw new Error("repository_git_file_changed");
    }
    result = Object.freeze({
      value: Buffer.from(buffer.subarray(0, offset)),
      snapshot: Object.freeze({
        realPath: fs.realpathSync.native(target),
        identity: after,
      }),
    });
  } catch (error) {
    failure = error;
  } finally {
    if (descriptor !== null) {
      try {
        fs.closeSync(descriptor);
      } catch (error) {
        failure ??= error;
      }
    }
  }
  if (failure || !result)
    throw failure ?? new Error("repository_git_file_invalid");
  verifySnapshots(parentSnapshots);
  verifySnapshot(result.snapshot);
  return result;
}

/**
 * Utf8を検証済み値へ復号する。
 *
 * @responsibility Utf8の入力形式、復号結果、不正byte列の拒否境界を所有する。
 * @trace ARCH-000002
 * @input bytes: Uint8Array、reason: string
 * @returns stringを返す。
 * @precondition 「bytes: Uint8Array、reason: string」がdecodeUtf8の入力契約を満たす。
 * @postcondition decodeUtf8の責務を完了した結果だけを返す。
 * @effect N/A: decodeUtf8は入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure decodeUtf8は入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant decodeUtf8は入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: decodeUtf8はProcess内の同一Subsystemで完結する。
 * @security N/A: decodeUtf8はAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: decodeUtf8は共有非同期状態を持たない同期処理である。
 */
export function decodeUtf8(bytes: Uint8Array, reason: string): string {
  const text = utf8Decoder.decode(bytes);
  if (text.charCodeAt(0) === 0xfeff || text.includes("\u0000"))
    throw new Error(reason);
  return text;
}

/**
 * Control Fileを読み取る。
 *
 * @responsibility Control Fileの読取り元、上限、読取不能時の結果境界を所有する。
 * @trace ARCH-000002
 * @input target: string、parentSnapshots: readonly EntitySnapshot[]
 * @returns Readonly<{ line: string; snapshot: EntitySnapshot }>を返す。
 * @precondition 「target: string、parentSnapshots: readonly EntitySnapshot[]」がreadControlFileの入力契約を満たす。
 * @postcondition readControlFileの責務を完了した結果だけを返す。
 * @effect Git管理領域・制御File・Path実体をFilesystemから読み取り、配置の変化を確認する。書込みは行わない。
 * @failure readControlFileは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant readControlFileは入力から導いた結果以外の共有状態を変更しない。
 * @boundary Filesystem上のGit管理領域・制御Fileと検証結果の境界。
 * @security N/A: readControlFileはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: readControlFileは共有非同期状態を持たない同期処理である。
 */
function readControlFile(
  target: string,
  parentSnapshots: readonly EntitySnapshot[] = [],
): Readonly<{ line: string; snapshot: EntitySnapshot }> {
  const bytes = readStableFileBytes(target, parentSnapshots);
  const decoded = decodeUtf8(
    bytes.value,
    "repository_git_control_file_invalid",
  );
  const line = decoded.endsWith("\r\n")
    ? decoded.slice(0, -2)
    : decoded.endsWith("\n")
      ? decoded.slice(0, -1)
      : decoded;
  if (line.length === 0 || /[\u0000-\u001f\u007f]/u.test(line)) {
    throw new Error("repository_git_control_file_invalid");
  }
  return Object.freeze({ line, snapshot: bytes.snapshot });
}

/**
 * ENOENTを、リンク先の欠落ではなく正規のloose refの不存在と確認する。
 * @trace ARCH-000002
 * @precondition Git管理先と検査済みの参照名を、同じ同期読取りから渡す。
 * @failure 不正な実体や観測不能をpackedへの切替条件にしない。
 */
export function isLooseRefAbsent(
  commonDirectory: EntitySnapshot,
  reference: string,
): boolean {
  if (!isValidRef(reference)) return false;
  const parts = reference.split("/");
  try {
    const parents = [commonDirectory];
    let parent = commonDirectory.realPath;
    for (const [index, part] of parts.entries()) {
      const target = path.join(parent, part);
      const info = fs.lstatSync(target, { throwIfNoEntry: false });
      if (!info) {
        verifySnapshots(parents);
        return true;
      }
      if (
        info.isSymbolicLink() ||
        index === parts.length - 1 ||
        !info.isDirectory()
      )
        return false;
      const directory = directoryRealpath(target);
      if (directory.realPath !== target) return false;
      parents.push(directory);
      parent = directory.realPath;
    }
  } catch {
    return false;
  }
  return false;
}

/** ファイルBackendの直接Branchだけを観測する。looseの真の不存在はGit側で解決する。 */
export function readLooseBranchOid(
  layout: RepositoryGitLayout,
  reference: string,
): string | null {
  if (
    !reference.startsWith("refs/heads/") ||
    !isValidRef(reference) ||
    reference
      .split("/")
      .some((part) => part.startsWith(".") || part.endsWith(".lock")) ||
    reference.endsWith(".")
  )
    throw new Error("worktree_branch_not_direct");
  let bytes: StableFileBytes;
  try {
    bytes = readStableFileBytes(
      path.join(layout.commonDirectory.realPath, ...reference.split("/")),
      layout.structuralGraph,
      false,
      128,
    );
  } catch (error) {
    if (isEnoent(error) && isLooseRefAbsent(layout.commonDirectory, reference))
      return null;
    throw new Error("worktree_ref_unavailable");
  }
  const value = bytes.value.toString("utf8").replace(/\r?\n$/u, "");
  if (!OBJECT_ID.test(value)) throw new Error("worktree_branch_not_direct");
  return value;
}

/** Linked固有の管理先が同じ作業領域の .git に戻ることを確かめる。 @trace ARCH-000009 */
export function observeLinkedWorktreeRegistration(
  layout: RepositoryGitLayout,
): EntitySnapshot | null {
  if (
    layout.kind !== "linked_worktree" ||
    path.relative(
      path.join(layout.commonDirectory.realPath, "worktrees"),
      path.dirname(layout.gitDirectory.realPath),
    ) !== ""
  )
    return null;
  try {
    const registration = readControlFile(
      path.join(layout.gitDirectory.realPath, "gitdir"),
      [layout.gitDirectory],
    );
    const marker = path.resolve(
      layout.gitDirectory.realPath,
      registration.line,
    );
    return path.relative(path.join(layout.root.realPath, ".git"), marker) === ""
      ? registration.snapshot
      : null;
  } catch {
    return null;
  }
}

/**
 * Narrow Repository Configを構造化値へ解析する。
 *
 * @responsibility Narrow Repository Configの入力文法、解析結果、不正文法の拒否境界を所有する。
 * @trace ARCH-000002
 * @input target: string、commonDirectory: EntitySnapshot
 * @returns Readonly<{ snapshot: EntitySnapshot; objectFormat: "sha1" | "sha256"; worktree: string | null; }>を返す。
 * @precondition 「target: string、commonDirectory: EntitySnapshot」がparseNarrowRepositoryConfigの入力契約を満たす。
 * @postcondition parseNarrowRepositoryConfigの責務を完了した結果だけを返す。
 * @effect N/A: parseNarrowRepositoryConfigは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure parseNarrowRepositoryConfigは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant parseNarrowRepositoryConfigは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: parseNarrowRepositoryConfigはProcess内の同一Subsystemで完結する。
 * @security N/A: parseNarrowRepositoryConfigはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: parseNarrowRepositoryConfigは共有非同期状態を持たない同期処理である。
 */
function parseNarrowRepositoryConfig(
  target: string,
  commonDirectory: EntitySnapshot,
  withContent = false,
): Readonly<{
  snapshot: RepositoryConfigSnapshot;
  objectFormat: "sha1" | "sha256";
  worktree: string | null;
  plainConfig: boolean;
}> {
  const bytes = readStableFileBytes(target, [commonDirectory]);
  const text = decodeUtf8(bytes.value, "repository_git_config_unsupported");
  if (/\r(?!\n)/u.test(text))
    throw new Error("repository_git_config_unsupported");
  let section = null;
  let isSubsection = false;
  let formatVersion = null;
  let bare = null;
  let worktree: string | null = null;
  let objectFormat = null;
  let compatibilityObjectFormat = null;
  let plainConfig = true;
  for (const rawLine of text.split(/\r?\n/u)) {
    if (!/^[\t\x20-\x7e]*$/u.test(rawLine) || /\\/u.test(rawLine))
      plainConfig = false;
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#") || line.startsWith(";")) continue;
    const sectionMatch = /^\[([A-Za-z0-9.-]+)(\s+"[^"\r\n]*")?\]$/u.exec(line);
    if (sectionMatch) {
      const sectionName = sectionMatch[1];
      if (sectionName === undefined)
        throw new Error("repository_git_config_unsupported");
      section = sectionName.toLocaleLowerCase("en-US");
      isSubsection = sectionMatch[2] !== undefined;
      // 普通の設定だけを当てる。未知の構文・節はGit自身による検査へ戻す。
      if (!/^(?:core|user|remote|branch)$/u.test(section)) plainConfig = false;
      if (section === "include" || section === "includeif") {
        throw new Error("repository_git_config_unsupported");
      }
      continue;
    }
    if (section === null || /\\\s*$/u.test(line))
      throw new Error("repository_git_config_unsupported");
    const assignment = /^([A-Za-z][A-Za-z0-9.-]*)\s*(?:=\s*)?(.*?)$/u.exec(
      line,
    );
    if (!assignment) throw new Error("repository_git_config_unsupported");
    const assignmentKey = assignment[1];
    const assignmentValue = assignment[2];
    if (assignmentKey === undefined || assignmentValue === undefined) {
      throw new Error("repository_git_config_unsupported");
    }
    const key = assignmentKey.toLocaleLowerCase("en-US");
    const rawValue = assignmentValue.trim();
    if (
      /"/u.test(rawValue) ||
      !/^[A-Za-z][A-Za-z0-9.-]*\s*=\s*[^#;]*$/u.test(line)
    )
      plainConfig = false;
    const value = rawValue.toLocaleLowerCase("en-US");
    if (
      section === "core" &&
      !isSubsection &&
      key === "repositoryformatversion"
    ) {
      if (formatVersion !== null)
        throw new Error("repository_git_config_unsupported");
      formatVersion = value;
    }
    if (section === "core" && !isSubsection && key === "bare") {
      if (bare !== null) throw new Error("repository_git_config_unsupported");
      bare = value;
    }
    if (section === "core" && !isSubsection && key === "worktree") {
      if (worktree !== null || rawValue.length === 0)
        throw new Error("repository_git_config_unsupported");
      worktree = rawValue;
    }
    if (section === "extensions" && !isSubsection && key === "objectformat") {
      if (objectFormat !== null)
        throw new Error("repository_git_config_unsupported");
      objectFormat = value;
    }
    if (
      section === "extensions" &&
      !isSubsection &&
      key === "compatobjectformat"
    ) {
      if (compatibilityObjectFormat !== null)
        throw new Error("repository_git_config_unsupported");
      compatibilityObjectFormat = value;
    }
    if (
      section === "extensions" &&
      (isSubsection || (key !== "objectformat" && key !== "compatobjectformat"))
    ) {
      throw new Error("repository_git_config_unsupported");
    }
  }
  const detectedObjectFormat =
    formatVersion === "0" &&
    bare === "false" &&
    objectFormat === null &&
    compatibilityObjectFormat === null
      ? "sha1"
      : formatVersion === "1" &&
          bare === "false" &&
          objectFormat === "sha256" &&
          (compatibilityObjectFormat === null ||
            compatibilityObjectFormat === "sha1")
        ? "sha256"
        : null;
  if (!detectedObjectFormat) {
    throw new Error("repository_git_config_unsupported");
  }
  return Object.freeze({
    snapshot: withContent
      ? Object.freeze({
          ...bytes.snapshot,
          contentSha256: createHash("sha256").update(bytes.value).digest("hex"),
        })
      : bytes.snapshot,
    objectFormat: detectedObjectFormat,
    worktree,
    plainConfig,
  });
}

/**
 * Valid Refかを判定する。
 *
 * @responsibility Valid Refの判定条件とtrue／false境界を所有する。
 * @trace ARCH-000002
 * @input value: string
 * @returns booleanを返す。
 * @precondition 「value: string」がisValidRefの入力契約を満たす。
 * @postcondition isValidRefの責務を完了した結果だけを返す。
 * @effect N/A: isValidRefは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isValidRefは独自の失敗分岐を所有しない。
 * @invariant isValidRefは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isValidRefはProcess内の同一Subsystemで完結する。
 * @security N/A: isValidRefはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: isValidRefは共有非同期状態を持たない同期処理である。
 */
function isValidRef(value: string): boolean {
  return (
    SAFE_REF.test(value) &&
    !value.includes("..") &&
    !value.includes("//") &&
    !value.endsWith("/")
  );
}

/**
 * Revision Hex Lengthを観測する。
 *
 * @responsibility Revision Hex Lengthの観測対象、取得根拠、観測不能結果の境界を所有する。
 * @trace ARCH-000002
 * @input gitDirectory: EntitySnapshot、commonDirectory: EntitySnapshot、snapshots: EntitySnapshot[]
 * @returns 40 | 64を返す。
 * @precondition 「gitDirectory: EntitySnapshot、commonDirectory: EntitySnapshot、snapshots: EntitySnapshot[]」がinspectRevisionHexLengthの入力契約を満たす。
 * @postcondition inspectRevisionHexLengthの責務を完了した結果だけを返す。
 * @effect N/A: inspectRevisionHexLengthは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure inspectRevisionHexLengthは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant inspectRevisionHexLengthは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: inspectRevisionHexLengthはProcess内の同一Subsystemで完結する。
 * @security N/A: inspectRevisionHexLengthはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: inspectRevisionHexLengthは共有非同期状態を持たない同期処理である。
 */
function inspectRevisionHexLength(
  gitDirectory: EntitySnapshot,
  commonDirectory: EntitySnapshot,
  snapshots: EntitySnapshot[],
): 40 | 64 {
  const head = readControlFile(path.join(gitDirectory.realPath, "HEAD"), [
    gitDirectory,
  ]);
  snapshots.push(head.snapshot);
  let revision = head.line;
  if (revision.startsWith("ref: ")) {
    const ref = revision.slice("ref: ".length);
    if (!isValidRef(ref)) throw new Error("repository_git_revision_invalid");
    try {
      const loose = readControlFile(
        path.join(commonDirectory.realPath, ...ref.split("/")),
        [commonDirectory],
      );
      snapshots.push(loose.snapshot);
      revision = loose.line;
    } catch (error) {
      if (!isEnoent(error) || !isLooseRefAbsent(commonDirectory, ref))
        throw error;
      const packed = readStableFileBytes(
        path.join(commonDirectory.realPath, "packed-refs"),
        [commonDirectory],
      );
      snapshots.push(packed.snapshot);
      const text = decodeUtf8(packed.value, "repository_git_revision_invalid");
      if (/\r(?!\n)/u.test(text))
        throw new Error("repository_git_revision_invalid");
      const matches = text
        .split(/\r?\n/u)
        .filter((line) => !line.startsWith("#") && !line.startsWith("^"))
        .map((line) => line.split(" "))
        .filter((parts) => parts.length === 2 && parts[1] === ref);
      if (matches.length !== 1)
        throw new Error("repository_git_revision_invalid");
      revision = matches[0]?.[0] ?? "";
    }
  }
  if (!OBJECT_ID.test(revision))
    throw new Error("repository_git_revision_invalid");
  return revision.length as 40 | 64;
}

/**
 * Object Format Matches Revisionを表明どおりか検査する。
 *
 * @responsibility Object Format Matches Revisionの必須条件と違反時の停止境界を所有する。
 * @trace ARCH-000002
 * @input objectFormat: "sha1" | "sha256"、revisionHexLength: 40 | 64
 * @returns N/A: assertObjectFormatMatchesRevisionは戻り値を返さない。
 * @precondition 「objectFormat: "sha1" | "sha256"、revisionHexLength: 40 | 64」がassertObjectFormatMatchesRevisionの入力契約を満たす。
 * @postcondition assertObjectFormatMatchesRevisionの責務を完了して呼出し元へ制御を戻す。
 * @effect N/A: assertObjectFormatMatchesRevisionは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure assertObjectFormatMatchesRevisionは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant assertObjectFormatMatchesRevisionは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: assertObjectFormatMatchesRevisionはProcess内の同一Subsystemで完結する。
 * @security N/A: assertObjectFormatMatchesRevisionはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: assertObjectFormatMatchesRevisionは共有非同期状態を持たない同期処理である。
 */
function assertObjectFormatMatchesRevision(
  objectFormat: "sha1" | "sha256",
  revisionHexLength: 40 | 64,
): void {
  if (
    (objectFormat === "sha1" && revisionHexLength !== 40) ||
    (objectFormat === "sha256" && revisionHexLength !== 64)
  ) {
    throw new Error("repository_git_object_format_inconsistent");
  }
}

/**
 * Configured Worktree Matches Rootを表明どおりか検査する。
 *
 * @responsibility Configured Worktree Matches Rootの必須条件と違反時の停止境界を所有する。
 * @trace ARCH-000002
 * @input configuredWorktree: string | null、commonDirectory: EntitySnapshot、root: EntitySnapshot
 * @returns voidを返す。
 * @precondition 「configuredWorktree: string | null、commonDirectory: EntitySnapshot、root: EntitySnapshot」がassertConfiguredWorktreeMatchesRootの入力契約を満たす。
 * @postcondition assertConfiguredWorktreeMatchesRootの責務を完了した結果だけを返す。
 * @effect assertConfiguredWorktreeMatchesRootはFilesystemの読取りまたは書込みを実行する。
 * @failure assertConfiguredWorktreeMatchesRootは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant assertConfiguredWorktreeMatchesRootは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security N/A: assertConfiguredWorktreeMatchesRootはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: assertConfiguredWorktreeMatchesRootは共有非同期状態を持たない同期処理である。
 */
function assertConfiguredWorktreeMatchesRoot(
  configuredWorktree: string | null,
  commonDirectory: EntitySnapshot,
  root: EntitySnapshot,
): void {
  if (configuredWorktree === null) return;
  const configuredPath = path.isAbsolute(configuredWorktree)
    ? configuredWorktree
    : path.resolve(commonDirectory.realPath, configuredWorktree);
  const actualWorktree = fs.realpathSync.native(configuredPath);
  const doesWorktreeMatch =
    process.platform === "win32"
      ? actualWorktree.toLocaleLowerCase("en-US") ===
        root.realPath.toLocaleLowerCase("en-US")
      : actualWorktree === root.realPath;
  if (!doesWorktreeMatch) throw new Error("repository_git_worktree_mismatch");
}

/**
 * Repository Git Object Format 候補を観測する。
 *
 * @responsibility Repository Git Object Format 候補の観測対象、取得根拠、観測不能結果の境界を所有する。
 * @trace ARCH-000002
 * @input repositoryRoot: unknown
 * @returns inspectRepositoryGitObjectFormatの計算結果を返す。
 * @precondition 「repositoryRoot: unknown」がinspectRepositoryGitObjectFormatの入力契約を満たす。
 * @postcondition inspectRepositoryGitObjectFormatの責務を完了した結果だけを返す。
 * @effect Git構成とRevisionの形式をFilesystemから読み取る。書込みは行わない。
 * @failure inspectRepositoryGitObjectFormatは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant inspectRepositoryGitObjectFormatは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security N/A: inspectRepositoryGitObjectFormatはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: inspectRepositoryGitObjectFormatは共有非同期状態を持たない同期処理である。
 */
export function inspectRepositoryGitObjectFormat(repositoryRoot: unknown) {
  try {
    if (typeof repositoryRoot !== "string" || repositoryRoot.length === 0)
      return null;
    const snapshots: EntitySnapshot[] = [];
    const root = directoryRealpath(repositoryRoot);
    snapshots.push(root);
    const marker = path.join(root.realPath, ".git");
    const markerMetadata = fs.lstatSync(marker, { bigint: true });
    if (markerMetadata.isSymbolicLink()) return null;
    let gitDirectory: EntitySnapshot;
    if (markerMetadata.isDirectory()) {
      gitDirectory = directoryRealpath(marker);
    } else if (markerMetadata.isFile()) {
      const control = readControlFile(marker, [root]);
      snapshots.push(control.snapshot);
      if (!control.line.startsWith("gitdir: ")) return null;
      const value = control.line.slice("gitdir: ".length);
      if (!value || /[\u0000-\u001f\u007f]/u.test(value)) return null;
      gitDirectory = directoryRealpath(
        path.isAbsolute(value) ? value : path.resolve(root.realPath, value),
      );
    } else return null;
    snapshots.push(gitDirectory);
    const commonDirectory =
      optionalCommonDirectory(gitDirectory, snapshots) ?? gitDirectory;
    if (commonDirectory !== gitDirectory) snapshots.push(commonDirectory);
    const config = parseNarrowRepositoryConfig(
      path.join(commonDirectory.realPath, "config"),
      commonDirectory,
    );
    snapshots.push(config.snapshot);
    assertConfiguredWorktreeMatchesRoot(config.worktree, commonDirectory, root);
    const revisionHexLength = inspectRevisionHexLength(
      gitDirectory,
      commonDirectory,
      snapshots,
    );
    assertObjectFormatMatchesRevision(config.objectFormat, revisionHexLength);
    verifySnapshots(snapshots);
    return Object.freeze({
      status: "candidate" as const,
      objectFormat: config.objectFormat,
      revisionHexLength,
      repositoryPathReported: false,
    });
  } catch {
    return null;
  }
}

/**
 * optional Common Directoryを決定する。
 *
 * @responsibility optional Common Directoryの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000002
 * @input gitDirectory: EntitySnapshot、entitySnapshots: EntitySnapshot[]
 * @returns EntitySnapshot | nullを返す。
 * @precondition 「gitDirectory: EntitySnapshot、entitySnapshots: EntitySnapshot[]」がoptionalCommonDirectoryの入力契約を満たす。
 * @postcondition optionalCommonDirectoryの責務を完了した結果だけを返す。
 * @effect Git管理領域・制御File・Path実体をFilesystemから読み取り、配置の変化を確認する。書込みは行わない。
 * @failure optionalCommonDirectoryは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant optionalCommonDirectoryは入力から導いた結果以外の共有状態を変更しない。
 * @boundary Filesystem上のGit管理領域・制御Fileと検証結果の境界。
 * @security N/A: optionalCommonDirectoryはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: optionalCommonDirectoryは共有非同期状態を持たない同期処理である。
 */
function optionalCommonDirectory(
  gitDirectory: EntitySnapshot,
  entitySnapshots: EntitySnapshot[],
): EntitySnapshot | null {
  try {
    const control = readControlFile(
      path.join(gitDirectory.realPath, "commondir"),
      [gitDirectory],
    );
    entitySnapshots.push(control.snapshot);
    return directoryRealpath(
      path.isAbsolute(control.line)
        ? control.line
        : path.resolve(gitDirectory.realPath, control.line),
    );
  } catch (error) {
    if (isEnoent(error)) return null;
    throw error;
  }
}

/**
 * Exclude Boundaryを一意に解決する。
 *
 * @responsibility Exclude Boundaryの候補集合、解決規則、曖昧時の拒否境界を所有する。
 * @trace ARCH-000002
 * @input commonDirectory: EntitySnapshot、entitySnapshots: EntitySnapshot[]
 * @returns Readonly<{ infoDirectory: EntitySnapshot | null; excludeSnapshot: EntitySnapshot | null; }>を返す。
 * @precondition 「commonDirectory: EntitySnapshot、entitySnapshots: EntitySnapshot[]」がresolveExcludeBoundaryの入力契約を満たす。
 * @postcondition resolveExcludeBoundaryの責務を完了した結果だけを返す。
 * @effect Git管理領域・制御File・Path実体をFilesystemから読み取り、配置の変化を確認する。書込みは行わない。
 * @failure resolveExcludeBoundaryは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant resolveExcludeBoundaryは入力から導いた結果以外の共有状態を変更しない。
 * @boundary Filesystem上のGit管理領域・制御Fileと検証結果の境界。
 * @security N/A: resolveExcludeBoundaryはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: resolveExcludeBoundaryは共有非同期状態を持たない同期処理である。
 */
function resolveExcludeBoundary(
  commonDirectory: EntitySnapshot,
  entitySnapshots: EntitySnapshot[],
  captureContents: boolean,
): Readonly<{
  infoDirectory: EntitySnapshot | null;
  excludeSnapshot: EntitySnapshot | null;
  excludeContents?: Buffer;
}> {
  let infoDirectory: EntitySnapshot;
  try {
    infoDirectory = directoryRealpath(
      path.join(commonDirectory.realPath, "info"),
    );
    entitySnapshots.push(infoDirectory);
  } catch (error) {
    if (isEnoent(error))
      return Object.freeze({ infoDirectory: null, excludeSnapshot: null });
    throw error;
  }
  try {
    const bytes = readStableFileBytes(
      path.join(infoDirectory.realPath, "exclude"),
      [commonDirectory, infoDirectory],
      true,
    );
    return Object.freeze({
      infoDirectory,
      excludeSnapshot: bytes.snapshot,
      ...(captureContents ? { excludeContents: bytes.value } : {}),
    });
  } catch (error) {
    if (isEnoent(error))
      return Object.freeze({ infoDirectory, excludeSnapshot: null });
    throw error;
  }
}

/**
 * Repository Git Layoutを一意に解決する。
 *
 * @responsibility Repository Git Layoutの候補集合、解決規則、曖昧時の拒否境界を所有する。
 * @trace ARCH-000002
 * @input repositoryRoot: unknown
 * @returns RepositoryGitLayoutを返す。
 * @precondition 「repositoryRoot: unknown」がresolveRepositoryGitLayoutの入力契約を満たす。
 * @postcondition resolveRepositoryGitLayoutの責務を完了した結果だけを返す。
 * @effect Filesystemの配置・実体・構成を読み取る。書込みやProcess起動は行わない。
 * @failure resolveRepositoryGitLayoutは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant resolveRepositoryGitLayoutは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security N/A: resolveRepositoryGitLayoutはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: resolveRepositoryGitLayoutは共有非同期状態を持たない同期処理である。
 */
export function resolveRepositoryGitLayout(
  repositoryRoot: unknown,
  observeConfigContent = false,
  captureExcludeContents = false,
): RepositoryGitLayout {
  if (typeof repositoryRoot !== "string" || repositoryRoot.length === 0) {
    throw new Error("repository_git_root_required");
  }
  const entitySnapshots: EntitySnapshot[] = [];
  const root = directoryRealpath(repositoryRoot);
  entitySnapshots.push(root);
  const marker = path.join(root.realPath, ".git");
  const markerMetadata = fs.lstatSync(marker, { bigint: true });
  if (markerMetadata.isSymbolicLink())
    throw new Error("repository_git_marker_link_rejected");
  let gitDirectory: EntitySnapshot;
  let kind: LayoutKind;
  if (markerMetadata.isDirectory()) {
    gitDirectory = directoryRealpath(marker);
    kind = "normal_worktree";
  } else if (markerMetadata.isFile()) {
    const control = readControlFile(marker, [root]);
    entitySnapshots.push(control.snapshot);
    if (!control.line.startsWith("gitdir: "))
      throw new Error("repository_git_file_invalid");
    const value = control.line.slice("gitdir: ".length);
    if (!value || /[\u0000-\u001f\u007f]/u.test(value))
      throw new Error("repository_git_file_invalid");
    gitDirectory = directoryRealpath(
      path.isAbsolute(value) ? value : path.resolve(root.realPath, value),
    );
    kind = "gitfile_worktree";
  } else throw new Error("repository_git_marker_invalid");
  entitySnapshots.push(gitDirectory);
  const commonDirectory =
    optionalCommonDirectory(gitDirectory, entitySnapshots) ?? gitDirectory;
  if (commonDirectory !== gitDirectory) entitySnapshots.push(commonDirectory);
  const head = readControlFile(path.join(gitDirectory.realPath, "HEAD"), [
    gitDirectory,
  ]);
  entitySnapshots.push(head.snapshot);
  const config = parseNarrowRepositoryConfig(
    path.join(commonDirectory.realPath, "config"),
    commonDirectory,
    observeConfigContent,
  );
  if (config.objectFormat !== "sha1")
    throw new Error("repository_git_object_format_unsupported");
  assertConfiguredWorktreeMatchesRoot(config.worktree, commonDirectory, root);
  entitySnapshots.push(config.snapshot);
  const boundary = resolveExcludeBoundary(
    commonDirectory,
    entitySnapshots,
    captureExcludeContents,
  );
  verifySnapshots(entitySnapshots);
  if (boundary.excludeSnapshot) verifySnapshot(boundary.excludeSnapshot);
  if (kind === "gitfile_worktree" && commonDirectory !== gitDirectory)
    kind = "linked_worktree";
  return Object.freeze({
    kind,
    root,
    gitDirectory,
    commonDirectory,
    headReference: head.line.startsWith("ref: ") ? head.line.slice(5) : null,
    headSnapshot: head.snapshot,
    configSnapshot: config.snapshot,
    plainConfig: config.plainConfig,
    infoDirectory: boundary.infoDirectory,
    excludeSnapshot: boundary.excludeSnapshot,
    ...(boundary.excludeContents
      ? { excludeContents: boundary.excludeContents }
      : {}),
    structuralGraph: Object.freeze([...entitySnapshots]),
  });
}

/**
 * Repository Git Layoutを要約する。
 *
 * @responsibility Repository Git Layoutの集計対象、要約規則、公開結果境界を所有する。
 * @trace ARCH-000002
 * @input layout: RepositoryGitLayout
 * @returns Readonly<{ kind: LayoutKind; commonMetadataResolved: true; supportedRepositoryFormat: "version_0_without_extensions_or_includes"; excludeBackend: "common_git_directory_info_exclude"; referencedRepositoriesModified: false; }>を返す。
 * @precondition 「layout: RepositoryGitLayout」がsummarizeRepositoryGitLayoutの入力契約を満たす。
 * @postcondition summarizeRepositoryGitLayoutの責務を完了した結果だけを返す。
 * @effect N/A: summarizeRepositoryGitLayoutは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: summarizeRepositoryGitLayoutは独自の失敗分岐を所有しない。
 * @invariant summarizeRepositoryGitLayoutは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: summarizeRepositoryGitLayoutはProcess内の同一Subsystemで完結する。
 * @security N/A: summarizeRepositoryGitLayoutはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: summarizeRepositoryGitLayoutは共有非同期状態を持たない同期処理である。
 */
function summarizeRepositoryGitLayout(layout: RepositoryGitLayout): Readonly<{
  kind: LayoutKind;
  commonMetadataResolved: true;
  supportedRepositoryFormat: "version_0_without_extensions_or_includes";
  excludeBackend: "common_git_directory_info_exclude";
  referencedRepositoriesModified: false;
}> {
  return Object.freeze({
    kind: layout.kind,
    commonMetadataResolved: true,
    supportedRepositoryFormat: "version_0_without_extensions_or_includes",
    excludeBackend: "common_git_directory_info_exclude",
    referencedRepositoriesModified: false,
  });
}
