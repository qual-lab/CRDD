/**
 * Gitの除外設定（Repository-localの`.git/info/exclude`と、選択Worktreeの管理された`.gitignore`）を読む・更新する。
 * @responsibility Repository-local除外登録の実体・所有Lock・読戻し付きの更新と、Worktreeの`.gitignore`の区画・Gitの判定・同じFileへの原子的な更新を所有する。
 * @trace ARCH-000002
 * @trace ARCH-000009
 * @boundary ローカルGitとFilesystem。認可とWorkspace実行枠は上位が所有する。
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { types } from "node:util";
import {
  type EntitySnapshot,
  type RepositoryGitLayout,
  decodeUtf8,
  identity,
  isEnoent,
  readStableFileBytes,
  sameIdentity,
  verifyEntitySnapshot,
  verifyLayoutForWrite,
  verifySnapshot,
} from "./layout.ts";
import {
  observeVerifiedRepositoryLayout,
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "./location.ts";
import { executeGit } from "./execute.ts";
import { observeWorkspaceGitTarget } from "./worktree.ts";

/**
 * repository-local-ignore-adapterで使用するRepository Local Exclude Write 結果の値契約を定義する。
 *
 * @responsibility Repository Local Exclude Write 結果のProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000002
 * @shape RepositoryLocalExcludeWriteResultが表すProperty、識別子およびRelationを型として固定する。
 * @invariant RepositoryLocalExcludeWriteResultで宣言した値と責務の対応を維持する。
 * @boundary N/A: RepositoryLocalExcludeWriteResultの宣言は外部境界を開かない。
 * @security N/A: RepositoryLocalExcludeWriteResultはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility RepositoryLocalExcludeWriteResultの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type RepositoryLocalExcludeWriteResult =
  | Readonly<{
      status: "completed";
      changed: boolean;
      beforeContentIdentity: string;
      afterContentIdentity: string;
      effectIssued: boolean;
      effectConfirmation: "confirmed";
      cleanupConfirmed: true;
    }>
  | Readonly<{
      status: "blocked";
      reason: "repository_local_ignore_update_blocked";
      effectIssued: boolean;
      effectConfirmation: "not_issued" | "unknown";
      cleanupConfirmed: boolean;
    }>;

/**
 * repository-local-ignoreで使用するRepository Local Exclude Phaseの値契約を定義する。
 *
 * @responsibility Repository Local Exclude PhaseのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000002
 * @shape RepositoryLocalExcludePhaseが表すProperty、識別子およびRelationを型として固定する。
 * @invariant RepositoryLocalExcludePhaseで宣言した値と責務の対応を維持する。
 * @boundary N/A: RepositoryLocalExcludePhaseの宣言は外部境界を開かない。
 * @security N/A: RepositoryLocalExcludePhaseはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility RepositoryLocalExcludePhaseの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type RepositoryLocalExcludePhase =
  | "lock_open"
  | "write"
  | "fsync"
  | "close"
  | "rename"
  | "post_rename_readback"
  | "post_readback";

export type WorkspaceIgnoreRequest =
  | Readonly<{ kind: "list" }>
  | Readonly<{ kind: "check"; path: string }>
  | Readonly<{ kind: "add" | "remove"; pattern: string }>;

type IgnoreMatch = Readonly<{
  pattern: string;
  section: "user" | "standard" | null;
  line: number;
}>;

export type WorkspaceIgnoreResult =
  | Readonly<{ status: "available"; patterns: readonly string[] }>
  | Readonly<{
      status: "available";
      path: string;
      ignored: boolean;
      match: IgnoreMatch | null;
      blockedByParent: string | null;
    }>
  | Readonly<{ status: "completed"; changed: boolean }>
  | Readonly<{
      status: "blocked";
      reason:
        | "workspace_ignore_invalid_input"
        | "workspace_ignore_unmanaged"
        | "workspace_ignore_protected_path"
        | "workspace_ignore_secret_detected"
        | "lock_contended"
        | "workspace_ignore_not_authorized";
    }>
  | Readonly<{ status: "unknown"; reason: "workspace_ignore_unconfirmed" }>;

/**
 * Excludeを検証済み値へ復号する。
 *
 * @responsibility Excludeの入力形式、復号結果、不正byte列の拒否境界を所有する。
 * @trace ARCH-000002
 * @input bytes: Uint8Array
 * @returns stringを返す。
 * @precondition 「bytes: Uint8Array」がdecodeExcludeの入力契約を満たす。
 * @postcondition decodeExcludeの責務を完了した結果だけを返す。
 * @effect N/A: decodeExcludeは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure decodeExcludeは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant decodeExcludeは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: decodeExcludeはProcess内の同一Subsystemで完結する。
 * @security N/A: decodeExcludeはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: decodeExcludeは共有非同期状態を持たない同期処理である。
 */
function decodeExclude(bytes: Uint8Array): string {
  const text = decodeUtf8(bytes, "repository_git_exclude_invalid");
  if (/\r(?!\n)/u.test(text)) throw new Error("repository_git_exclude_invalid");
  return text;
}

/**
 * Entry Presentが完全一致するか判定する。
 *
 * @responsibility Entry Presentの比較対象、完全一致条件、判定結果境界を所有する。
 * @trace ARCH-000002
 * @input text: string、entry: string
 * @returns booleanを返す。
 * @precondition 「text: string、entry: string」がexactEntryPresentの入力契約を満たす。
 * @postcondition exactEntryPresentの責務を完了した結果だけを返す。
 * @effect N/A: exactEntryPresentは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: exactEntryPresentは独自の失敗分岐を所有しない。
 * @invariant exactEntryPresentは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: exactEntryPresentはProcess内の同一Subsystemで完結する。
 * @security N/A: exactEntryPresentはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: exactEntryPresentは共有非同期状態を持たない同期処理である。
 */
function exactEntryPresent(text: string, entry: string): boolean {
  return text.split(/\r?\n/u).some((line) => line === entry);
}

/**
 * desired Exclude Bytesを決定する。
 *
 * @responsibility desired Exclude Bytesの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000002
 * @input existing: 元の除外File、entries: 追加する重複のない除外行。
 * @returns Readonly<{ changed: boolean; bytes: Buffer }>を返す。
 * @precondition 「existing: Buffer、entry: string」がdesiredExcludeBytesの入力契約を満たす。
 * @postcondition desiredExcludeBytesの責務を完了した結果だけを返す。
 * @effect N/A: desiredExcludeBytesは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure desiredExcludeBytesは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant desiredExcludeBytesは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: desiredExcludeBytesはProcess内の同一Subsystemで完結する。
 * @security N/A: desiredExcludeBytesはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: desiredExcludeBytesは共有非同期状態を持たない同期処理である。
 */
function desiredExcludeBytes(
  existing: Buffer,
  entries: readonly string[],
): Readonly<{ changed: boolean; bytes: Buffer }> {
  const text = decodeExclude(existing);
  const missing = entries.filter((entry) => !exactEntryPresent(text, entry));
  if (missing.length === 0)
    return Object.freeze({ changed: false, bytes: Buffer.from(existing) });
  const separator =
    existing.length === 0 || existing.at(-1) === 0x0a ? "" : "\n";
  const bytes = Buffer.concat([
    existing,
    Buffer.from(`${separator}${missing.join("\n")}\n`, "utf8"),
  ]);
  return Object.freeze({ changed: true, bytes });
}

/**
 * Unlink 所有を安全条件の下で処理する。
 *
 * @responsibility Unlink 所有の安全条件、拒否条件、終了結果境界を所有する。
 * @trace ARCH-000002
 * @input target: string、snapshot: EntitySnapshot
 * @returns booleanを返す。
 * @precondition 「target: string、snapshot: EntitySnapshot」がsafeUnlinkOwnedの入力契約を満たす。
 * @postcondition safeUnlinkOwnedの責務を完了した結果だけを返す。
 * @effect safeUnlinkOwnedはFilesystemの読取りまたは書込みを実行する。
 * @failure safeUnlinkOwnedは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant safeUnlinkOwnedは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security N/A: safeUnlinkOwnedはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: safeUnlinkOwnedは共有非同期状態を持たない同期処理である。
 */
function safeUnlinkOwned(target: string, snapshot: EntitySnapshot): boolean {
  try {
    verifyEntitySnapshot(snapshot);
    fs.unlinkSync(target);
    return true;
  } catch {
    return false;
  }
}

/**
 * RepositoryGitExcludeUpdateErrorが担う状態と操作を提供する。
 *
 * @responsibility RepositoryGitExcludeUpdateErrorに属する状態と操作の所有境界をまとめる。
 * @trace ARCH-000002
 * @construction RepositoryGitExcludeUpdateErrorの生成に必要な依存と初期状態をConstructor契約で固定する。
 * @lifecycle RepositoryGitExcludeUpdateErrorが所有する状態と資源を生成から終了まで同じInstanceで管理する。
 * @effect N/A: RepositoryGitExcludeUpdateErrorの宣言自体は実行時Effectを発行しない。
 * @failure N/A: RepositoryGitExcludeUpdateErrorの宣言自体は実行時失敗を所有しない。
 * @invariant RepositoryGitExcludeUpdateErrorで宣言した値と責務の対応を維持する。
 * @boundary N/A: RepositoryGitExcludeUpdateErrorの宣言は外部境界を開かない。
 * @security N/A: RepositoryGitExcludeUpdateErrorはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: RepositoryGitExcludeUpdateErrorは共有非同期状態を持たない同期処理である。
 */
class RepositoryGitExcludeUpdateError extends Error {
  readonly writeIssued: boolean;
  readonly cleanupConfirmed: boolean;

  constructor(hasWriteIssued: boolean, cleanupConfirmed: boolean) {
    super("repository_git_exclude_update_blocked");
    this.writeIssued = hasWriteIssued;
    this.cleanupConfirmed = cleanupConfirmed;
  }
}

/**
 * content Identityを決定する。
 *
 * @responsibility content Identityの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000002
 * @input bytes: Uint8Array
 * @returns stringを返す。
 * @precondition 「bytes: Uint8Array」がcontentIdentityの入力契約を満たす。
 * @postcondition contentIdentityの責務を完了した結果だけを返す。
 * @effect N/A: contentIdentityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: contentIdentityは独自の失敗分岐を所有しない。
 * @invariant contentIdentityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: contentIdentityはProcess内の同一Subsystemで完結する。
 * @security N/A: contentIdentityはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: contentIdentityは共有非同期状態を持たない同期処理である。
 */
function contentIdentity(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Repository Local Exclude Internalを書き込む。
 *
 * @responsibility Repository Local Exclude Internalの書込み先、確定条件、部分書込みの失敗境界を所有する。
 * @trace ARCH-000002
 * @input layout: 照合済みGit配置、entries: 重複のない除外行、phaseHook: 試験の観測点、authorize: 除外Fileの置換直前に照合する現在の認可。
 * @returns Exclude<RepositoryLocalExcludeWriteResult, { status: "blocked" }>を返す。
 * @precondition entriesには検査済みの除外行が少なくとも1件ある。
 * @postcondition writeRepositoryLocalExcludeInternalの責務を完了した結果だけを返す。
 * @effect writeRepositoryLocalExcludeInternalはFilesystemの読取りまたは書込みを実行する。
 * @failure writeRepositoryLocalExcludeInternalは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant writeRepositoryLocalExcludeInternalは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security 指定された現在の認可が置換直前に失われていれば、元の除外Fileを変更しない。
 * @concurrency N/A: writeRepositoryLocalExcludeInternalは共有非同期状態を持たない同期処理である。
 */
function writeRepositoryLocalExcludeInternal(
  layout: RepositoryGitLayout,
  entries: readonly string[],
  phaseHook: ((phase: RepositoryLocalExcludePhase) => void) | null,
  authorize: (() => boolean) | null,
): Exclude<RepositoryLocalExcludeWriteResult, { status: "blocked" }> {
  if (entries.length === 0 || entries.some((entry) => entry.length === 0)) {
    throw new Error("repository_git_exclude_entry_required");
  }
  if (!layout.infoDirectory)
    throw new Error("repository_git_info_directory_required");
  verifyLayoutForWrite(layout);
  const excludePath = path.join(layout.infoDirectory.realPath, "exclude");
  let existing: Buffer<ArrayBufferLike> = Buffer.alloc(0);
  let originalSnapshot: EntitySnapshot | null = null;
  try {
    const read =
      layout.excludeSnapshot && layout.excludeContents !== undefined
        ? { snapshot: layout.excludeSnapshot, value: layout.excludeContents }
        : readStableFileBytes(
            excludePath,
            [layout.commonDirectory, layout.infoDirectory],
            true,
          );
    if (layout.excludeContents !== undefined) verifySnapshot(read.snapshot);
    existing = read.value;
    originalSnapshot = read.snapshot;
    if (
      layout.excludeSnapshot &&
      !sameIdentity(layout.excludeSnapshot.identity, originalSnapshot.identity)
    ) {
      throw new Error("repository_git_exclude_changed");
    }
  } catch (error) {
    if (!isEnoent(error) || layout.excludeSnapshot) throw error;
  }
  const desired = desiredExcludeBytes(existing, entries);
  if (!desired.changed) {
    verifyLayoutForWrite(layout);
    if (originalSnapshot) verifySnapshot(originalSnapshot);
    const identity = contentIdentity(existing);
    return Object.freeze({
      status: "completed" as const,
      changed: false,
      beforeContentIdentity: identity,
      afterContentIdentity: identity,
      effectIssued: false,
      effectConfirmation: "confirmed" as const,
      cleanupConfirmed: true as const,
    });
  }
  const lockPath = path.join(
    layout.infoDirectory.realPath,
    ".crdd-runtime-exclude.lock",
  );
  let descriptor: number | null = null;
  let lockCreated = false;
  let lockSnapshot: EntitySnapshot | null = null;
  let hasRenamed = false;
  let failure: unknown = null;
  try {
    const mode = originalSnapshot
      ? Number(originalSnapshot.identity.mode & 0o777n)
      : 0o600;
    phaseHook?.("lock_open");
    descriptor = fs.openSync(
      lockPath,
      fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL,
      mode,
    );
    lockCreated = true;
    const opened = identity(fs.fstatSync(descriptor, { bigint: true }), "file");
    const openedPath = identity(
      fs.lstatSync(lockPath, { bigint: true }),
      "file",
    );
    if (!sameIdentity(opened, openedPath))
      throw new Error("repository_git_exclude_lock_changed");
    lockSnapshot = Object.freeze({
      realPath: fs.realpathSync.native(lockPath),
      identity: opened,
    });
    let offset = 0;
    phaseHook?.("write");
    while (offset < desired.bytes.length) {
      const count = fs.writeSync(
        descriptor,
        desired.bytes,
        offset,
        desired.bytes.length - offset,
        null,
      );
      if (count <= 0) throw new Error("repository_git_exclude_write_failed");
      offset += count;
    }
    phaseHook?.("fsync");
    fs.fsyncSync(descriptor);
    const after = identity(fs.fstatSync(descriptor, { bigint: true }), "file");
    const pathAfter = identity(
      fs.lstatSync(lockPath, { bigint: true }),
      "file",
    );
    // This handle has written the file, so timestamps are not final yet.
    // Both observations must still describe the original object/permissions
    // and exact size; content and final timestamps are checked after close.
    for (const observed of [after, pathAfter]) {
      if (
        observed.type !== opened.type ||
        observed.dev !== opened.dev ||
        observed.ino !== opened.ino ||
        observed.birthtimeNs !== opened.birthtimeNs ||
        observed.mode !== opened.mode ||
        observed.size !== BigInt(desired.bytes.length)
      ) {
        throw new Error("repository_git_exclude_write_changed");
      }
    }
    const writtenPath = fs.realpathSync.native(lockPath);
    if (writtenPath !== lockSnapshot.realPath) {
      throw new Error("repository_git_exclude_write_changed");
    }
    lockSnapshot = Object.freeze({
      realPath: writtenPath,
      identity: after,
    });
  } catch (error) {
    failure = error;
  } finally {
    if (descriptor !== null) {
      try {
        phaseHook?.("close");
      } catch (error) {
        failure ??= error;
      }
      try {
        fs.closeSync(descriptor);
      } catch (error) {
        failure ??= error;
      }
    }
  }
  if (!failure && lockSnapshot) {
    try {
      verifyLayoutForWrite(layout);
      // A write handle's final timestamps may become visible only at close.
      // Bind the closed snapshot to this exact owned file and exact bytes;
      // never refresh Repository or original-exclude identities here.
      verifyEntitySnapshot(lockSnapshot);
      const closed = readStableFileBytes(
        lockPath,
        [layout.commonDirectory],
        true,
      );
      if (
        closed.snapshot.identity.type !== lockSnapshot.identity.type ||
        closed.snapshot.identity.dev !== lockSnapshot.identity.dev ||
        closed.snapshot.identity.ino !== lockSnapshot.identity.ino ||
        closed.snapshot.identity.birthtimeNs !==
          lockSnapshot.identity.birthtimeNs ||
        closed.snapshot.identity.mode !== lockSnapshot.identity.mode ||
        closed.snapshot.identity.size !== lockSnapshot.identity.size ||
        closed.snapshot.realPath !== lockSnapshot.realPath ||
        !closed.value.equals(desired.bytes)
      ) {
        throw new Error("repository_git_exclude_write_changed");
      }
      verifyEntitySnapshot(lockSnapshot);
      lockSnapshot = closed.snapshot;
      if (originalSnapshot) verifySnapshot(originalSnapshot);
      else {
        try {
          fs.lstatSync(excludePath);
          throw new Error("repository_git_exclude_changed");
        } catch (error) {
          if (!isEnoent(error)) throw error;
        }
      }
      verifySnapshot(lockSnapshot);
      phaseHook?.("rename");
      if (authorize !== null && !authorize())
        throw Error("repository_local_ignore_not_authorized");
      fs.renameSync(lockPath, excludePath);
      hasRenamed = true;
      phaseHook?.("post_rename_readback");
      verifyEntitySnapshot(layout.infoDirectory);
      const verified = readStableFileBytes(
        excludePath,
        [layout.commonDirectory],
        true,
      );
      const published = decodeExclude(verified.value);
      if (
        !verified.value.equals(desired.bytes) ||
        !entries.every((entry) => exactEntryPresent(published, entry))
      ) {
        throw new Error(
          "repository_git_exclude_post_write_verification_failed",
        );
      }
      verifyEntitySnapshot(layout.infoDirectory);
      verifyLayoutForWrite(layout);
      phaseHook?.("post_readback");
      return Object.freeze({
        status: "completed" as const,
        changed: true,
        beforeContentIdentity: contentIdentity(existing),
        afterContentIdentity: contentIdentity(verified.value),
        effectIssued: true,
        effectConfirmation: "confirmed" as const,
        cleanupConfirmed: true as const,
      });
    } catch (error) {
      failure = error;
    }
  }
  const cleanupConfirmed =
    hasRenamed ||
    !lockCreated ||
    (lockSnapshot !== null && safeUnlinkOwned(lockPath, lockSnapshot));
  throw new RepositoryGitExcludeUpdateError(hasRenamed, cleanupConfirmed);
}

/**
 * Repository Local Excludeを書き込む。
 *
 * @responsibility Repository Local Excludeの書込み先、確定条件、部分書込みの失敗境界を所有する。
 * @trace ARCH-000002
 * @input layout: 照合済みGit配置、entry: 単一または複数の除外行、phaseHook: 試験の観測点、authorize: 置換直前に照合する現在の認可。
 * @returns RepositoryLocalExcludeWriteResultを返す。
 * @precondition entryは検査済みの空でない除外行。複数の場合は重複を除いて渡す。
 * @postcondition writeRepositoryLocalExcludeの責務を完了した結果だけを返す。
 * @effect 既存の内部更新処理でGit除外Fileを観測・更新し、所有Lockの回収と更新後の読戻しを行う。
 * @failure writeRepositoryLocalExcludeは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant writeRepositoryLocalExcludeは入力から導いた結果以外の共有状態を変更しない。
 * @boundary Git管理領域の除外File更新とEffect・cleanup結果の境界。
 * @security 製品の呼出しで指定されたauthorizeを置換前に照合する。
 * @concurrency N/A: writeRepositoryLocalExcludeは共有非同期状態を持たない同期処理である。
 */
export function writeRepositoryLocalExclude(
  layout: RepositoryGitLayout,
  entry: string | readonly string[],
  phaseHook: ((phase: RepositoryLocalExcludePhase) => void) | null = null,
  authorize: (() => boolean) | null = null,
): RepositoryLocalExcludeWriteResult {
  try {
    return writeRepositoryLocalExcludeInternal(
      layout,
      typeof entry === "string" ? [entry] : entry,
      phaseHook,
      authorize,
    );
  } catch (error) {
    const effectIssued =
      error instanceof RepositoryGitExcludeUpdateError && error.writeIssued;
    return Object.freeze({
      status: "blocked" as const,
      reason: "repository_local_ignore_update_blocked" as const,
      effectIssued,
      effectConfirmation: effectIssued
        ? ("unknown" as const)
        : ("not_issued" as const),
      cleanupConfirmed:
        error instanceof RepositoryGitExcludeUpdateError
          ? error.cleanupConfirmed
          : true,
    });
  }
}

/** Root相対のパスを全件検査し、入力順を保った除外登録の対象を確定する。 @trace ARCH-000002 */
function captureLocalIgnoreEntries(input: unknown): readonly string[] {
  const invalid = () => Error("repository_local_ignore_entry_invalid");
  if (types.isProxy(input)) throw invalid();
  const candidates: readonly unknown[] = Array.isArray(input) ? input : [input];
  const entries = new Set<string>();
  for (let index = 0; index < candidates.length; index++) {
    const candidate = Object.getOwnPropertyDescriptor(
      candidates,
      String(index),
    );
    const entry: unknown =
      candidate && Object.hasOwn(candidate, "value")
        ? candidate.value
        : undefined;
    if (
      typeof entry !== "string" ||
      entry.length === 0 ||
      entry.includes("\\") ||
      entry.startsWith("/") ||
      /[\u0000-\u001f\u007f]/u.test(entry) ||
      entry
        .split("/")
        .some(
          (segment, index, segments) =>
            (segment === "" && index !== segments.length - 1) ||
            segment === "." ||
            segment === "..",
        )
    )
      throw invalid();
    entries.add(entry);
  }
  if (entries.size === 0) throw invalid();
  return [...entries];
}

/**
 * 検証済みRepositoryのローカル除外を、Repository Root直下だけに効く行として登録する。
 * @responsibility 入力検査・実更新・読戻し・失敗後の回復情報を完成操作として返す。
 * @trace ARCH-000002
 * @input entry: 一つまたは複数のRepository Root相対パス（先頭`/`・`\\`・`.`／`..`・制御文字は不正）。
 * @effect Git共通管理領域の除外Fileへ、足りないRoot固定の行（例: `/.crdd/`）を既存Lockと一度の原子的置換で追記する。先頭`/`のない既存行は書き換えない。
 * @input authorize: 呼出し側の現在の認可（必須）。書込みの直前に確かめ、切れていれば発行前拒否とする。
 * @failure 発行前拒否と発行後不明を区別し、再試行可否とexact回復参照を保持する。
 */
export function registerRepositoryLocalIgnore(
  capability: Repository,
  entry: unknown,
  authorize: () => boolean,
) {
  const entries = captureLocalIgnoreEntries(entry);
  const observed = observeVerifiedRepositoryLayout(capability, false, true);
  if (observed === null) throw new Error("verified_repository_root_required");
  const { root: repositoryRoot, layout } = observed;
  let result: RepositoryLocalExcludeWriteResult;
  try {
    // 認可が切れていれば、除外Fileを書き始める前に止める（Effectなし）。
    if (!authorize()) throw Error("repository_local_ignore_not_authorized");
    // Root直下だけに効かせるため、Gitの除外行は先頭`/`で固定する。
    result = writeRepositoryLocalExclude(
      layout,
      entries.map((entry) => `/${entry}`),
      null,
      authorize,
    );
  } catch {
    result = {
      status: "blocked",
      reason: "repository_local_ignore_update_blocked",
      effectIssued: false,
      effectConfirmation: "not_issued",
      cleanupConfirmed: true,
    };
  }
  return result.status === "completed"
    ? Object.freeze({
        status: "registered" as const,
        changed: result.changed,
        beforeContentIdentity: result.beforeContentIdentity,
        afterContentIdentity: result.afterContentIdentity,
        effectIssued: result.effectIssued,
        effectConfirmation: result.effectConfirmation,
        cleanupConfirmed: result.cleanupConfirmed,
        registrationVerified: true as const,
        repositoryPathReported: false as const,
      })
    : Object.freeze({
        status: "blocked" as const,
        reason: result.reason,
        effectIssued: result.effectIssued,
        effectConfirmation: result.effectConfirmation,
        effectStateUnknown: result.effectConfirmation === "unknown",
        cleanupConfirmed: result.cleanupConfirmed,
        retryAllowed:
          result.effectConfirmation === "not_issued" && result.cleanupConfirmed,
        recoveryReference:
          result.effectConfirmation === "unknown" || !result.cleanupConfirmed
            ? `repository-local-ignore.${createHash("sha256")
                .update(repositoryRoot)
                .update("\0")
                .update(entries.join("\0"))
                .digest("hex")}`
            : null,
        repositoryPathReported: false as const,
      });
}

const userStart = "# ---- user ----";

const userEnd = "# ---- end user ----";

const standardStart =
  "# ---- CRDD standard (managed by CRDD; do not edit) ----";

const standardEnd = "# ---- end CRDD standard ----";

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

const unmanaged = {
  status: "blocked",
  reason: "workspace_ignore_unmanaged",
} as const;

const unknown = {
  status: "unknown",
  reason: "workspace_ignore_unconfirmed",
} as const;

const invalid = {
  status: "blocked",
  reason: "workspace_ignore_invalid_input",
} as const;

const unauthorized = {
  status: "blocked",
  reason: "workspace_ignore_not_authorized",
} as const;

function lineValue(line: string) {
  return line.replace(/\r?\n$/u, "");
}

function readSections(text: string) {
  if (/\r(?!\n)/u.test(text)) return null;
  const lines = text.split(/(?<=\n)/u);
  const values = lines.map(lineValue);
  const markers = [userStart, userEnd, standardStart, standardEnd];
  const indexes = markers.map((marker) => values.indexOf(marker));
  if (
    indexes.some(
      (index, i) =>
        index < 0 || values.lastIndexOf(markers[i] as string) !== index,
    )
  )
    return null;
  const [first = -1, last = -1, standardFirst = -1, standardLast = -1] =
    indexes;
  if (
    first >= last ||
    last >= standardFirst ||
    standardFirst >= standardLast ||
    [
      ...values.slice(0, first),
      ...values.slice(last + 1, standardFirst),
      ...values.slice(standardLast + 1),
    ].some((line) => line.trim() !== "")
  )
    return null;
  return { lines, first, last, standardFirst, standardLast };
}

function isPattern(pattern: string) {
  return (
    pattern.length <= 4096 &&
    pattern.trim() !== "" &&
    !pattern.startsWith("#") &&
    !/[\u0000-\u001f\u007f]/u.test(pattern)
  );
}

function protectsInternalPaths(pattern: string) {
  if (!pattern.startsWith("!")) return true;
  const path = pattern.slice(1);
  // 非固定の先頭要素や場所を限定しない否定行は、内部領域に当たらないと確認できない。
  // 内部領域は`.git`・管理状態の`.crdd`・使い捨ての`.crdd-tmp`。いずれも否定行で追跡対象へ戻さない。
  const first = /^\/?([A-Za-z0-9._-]+)(?:\/|$)/u.exec(path)?.[1];
  return (
    first !== undefined &&
    (path.startsWith("/") || path.replace(/\/$/u, "").includes("/")) &&
    !/^\.(?:\.?|crdd|crdd-tmp|git)$/iu.test(first) &&
    !first.endsWith(".")
  );
}

function isIgnorePath(path: string) {
  return (
    path.length <= 4096 &&
    !/^(?:[:/]|[A-Za-z]:)/u.test(path) &&
    !/[\\\u0000-\u001f\u007f]/u.test(path) &&
    path
      .split("/")
      .every((part) => part !== "" && part !== "." && part !== "..")
  );
}

function readIgnoreFile(file: string) {
  try {
    const observed = fs.lstatSync(file);
    if (!observed.isFile() || observed.nlink !== 1) return null;
  } catch (error) {
    if (isEnoent(error)) return null;
    throw error;
  }
  const content = readStableFileBytes(file, [], true);
  if (fs.lstatSync(file).nlink !== 1) return null;
  return {
    ...content,
    sections: readSections(utf8.decode(content.value)),
  };
}

function checkPath(
  directory: string,
  gitDirectory: string,
  selectedPath: string,
  sections: NonNullable<ReturnType<typeof readSections>>,
): WorkspaceIgnoreResult {
  const segments = selectedPath.split("/");
  const paths = segments.map((_, i) => segments.slice(0, i + 1).join("/"));
  const read = executeGit(
    directory,
    [
      "check-ignore",
      "--no-index",
      "--verbose",
      "--non-matching",
      "-z",
      "--stdin",
    ],
    {
      gitDirectory,
      input: Buffer.from(`${paths.join("\0")}\0`, "utf8"),
    },
  );
  if (read.error || read.signal || (read.status !== 0 && read.status !== 1))
    return unknown;
  const output = utf8.decode(read.stdout);
  if (!output.endsWith("\0")) return unknown;
  const fields = output.slice(0, -1).split("\0");
  if (fields.length !== paths.length * 4) return unknown;
  let match: IgnoreMatch | null = null;
  let blockedByParent: string | null = null;
  for (const [i, target] of paths.entries()) {
    const [source, number, pattern, observed] = fields.slice(i * 4, i * 4 + 4);
    if (
      observed !== target ||
      source === undefined ||
      number === undefined ||
      pattern === undefined
    )
      return unknown;
    if (source === "" && number === "" && pattern === "") continue;
    const line = Number(number);
    if (
      !source ||
      !pattern ||
      !/^[1-9][0-9]*$/u.test(number) ||
      !Number.isSafeInteger(line)
    )
      return unknown;
    if (target !== selectedPath) {
      if (blockedByParent === null && !pattern.startsWith("!"))
        blockedByParent = target;
      continue;
    }
    const index = line - 1;
    const section =
      source === ".gitignore"
        ? index > sections.first && index < sections.last
          ? "user"
          : index > sections.standardFirst && index < sections.standardLast
            ? "standard"
            : null
        : null;
    match = { pattern, section, line };
  }
  return {
    status: "available",
    path: selectedPath,
    ignored:
      blockedByParent !== null ||
      (match !== null && !match.pattern.startsWith("!")),
    match,
    blockedByParent,
  };
}

/** 許可済みの利用者区画だけを編集し、既存の標準区画はバイト単位で残す。 */
export function accessWorkspaceIgnore(
  repository: Repository,
  workspaceId: string,
  request: WorkspaceIgnoreRequest,
  authorized: () => boolean,
): WorkspaceIgnoreResult {
  if (request.kind === "check" && !isIgnorePath(request.path)) return invalid;
  if (request.kind === "add" || request.kind === "remove") {
    if (!isPattern(request.pattern)) return invalid;
    if (request.kind === "add" && !protectsInternalPaths(request.pattern))
      return { status: "blocked", reason: "workspace_ignore_protected_path" };
  }
  let temporary: EntitySnapshot | undefined;
  let result: WorkspaceIgnoreResult = unknown;
  try {
    result = ((): WorkspaceIgnoreResult => {
      if (!authorized()) return unauthorized;
      const local = observeVerifiedRepositoryLayout(repository);
      if (!local) return unknown;
      const linked =
        workspaceId === "direct"
          ? null
          : observeWorkspaceGitTarget(repository, workspaceId);
      const directory = linked?.directory ?? local.root;
      const file = path.join(directory, ".gitignore");
      const confirm = () => {
        linked?.check();
        return (
          resolveVerifiedRepositoryRoot(repository) === local.root &&
          authorized()
        );
      };
      const captured = readIgnoreFile(file);
      const sections = captured?.sections;
      if (!captured || !sections) return unmanaged;
      if (request.kind === "check") {
        const outcome = checkPath(
          directory,
          linked?.gitDirectory ?? local.layout.gitDirectory.realPath,
          request.path,
          sections,
        );
        verifySnapshot(captured.snapshot);
        return confirm() ? outcome : unauthorized;
      }
      const { lines, first, last } = sections;
      const original = lines.slice(first + 1, last);
      if (request.kind === "list") {
        return confirm()
          ? {
              status: "available",
              patterns: original.map(lineValue).filter(isPattern),
            }
          : unauthorized;
      }
      const matches = original.some(
        (line) => lineValue(line) === request.pattern,
      );
      if (matches === (request.kind === "add"))
        return confirm()
          ? { status: "completed", changed: false }
          : unauthorized;
      const ending = lines[first]?.endsWith("\r\n") ? "\r\n" : "\n";
      const entries =
        request.kind === "add"
          ? [...original, `${request.pattern}${ending}`]
          : original.filter((line) => lineValue(line) !== request.pattern);
      const bytes = Buffer.from(
        [...lines.slice(0, first + 1), ...entries, ...lines.slice(last)].join(
          "",
        ),
        "utf8",
      );
      const lock = `${file}.lock`;
      let descriptor: number;
      try {
        descriptor = fs.openSync(
          lock,
          "wx",
          Number(captured.snapshot.identity.mode & 0o777n),
        );
      } catch (error) {
        if (
          error instanceof Error &&
          "code" in error &&
          error.code === "EEXIST"
        )
          return { status: "blocked", reason: "lock_contended" };
        throw error;
      }
      try {
        temporary = {
          realPath: lock,
          identity: identity(
            fs.fstatSync(descriptor, { bigint: true }),
            "file",
          ),
        };
        fs.writeFileSync(descriptor, bytes);
        fs.fsyncSync(descriptor);
      } finally {
        fs.closeSync(descriptor);
      }
      if (!confirm()) return unauthorized;
      verifySnapshot(captured.snapshot);
      verifyEntitySnapshot(temporary);
      fs.renameSync(lock, file);
      temporary = undefined;
      const after = readIgnoreFile(file);
      if (!after?.value.equals(bytes) || !confirm()) return unknown;
      return { status: "completed", changed: true };
    })();
  } catch {
    result = unknown;
  } finally {
    if (temporary) {
      try {
        verifyEntitySnapshot(temporary);
        fs.unlinkSync(temporary.realPath);
      } catch {
        result = unknown;
      }
    }
  }
  return result;
}
