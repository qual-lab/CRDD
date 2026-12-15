/**
 * Repositoryの現在作業内容のTree読取り。
 * @responsibility Main／Linkedの共通Git読取り、Path・Cursor検査とページングを所有する。
 * @trace ARCH-000002
 * @trace ARCH-000009
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { types } from "node:util";
import { readGitCommitFile } from "./objects.ts";
import { isCommitId, isCommitPath, runGitReadCommand } from "./read.ts";
import { createWorktreeGitContext } from "./worktree.ts";
import {
  identity,
  inspectRepositoryGitObjectFormat,
  readStableFileBytes,
  sameIdentity,
} from "./layout.ts";
import {
  observeVerifiedRepositoryLayout,
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "./location.ts";
import { readRepositoryFormat } from "./revision.ts";
import type {
  CommitFileReadRequest,
  CommitFileReadResult,
  FileReadRequest,
  TreeEntry,
  TreePage,
  WorkingFile,
} from "./types.ts";

/**
 * Git管理下と未追跡のPathを同じWorktreeから読む。
 * @responsibility TreeとFile差分の存在確認。Package内部専用。
 * @trace ARCH-000002
 * @failure Git失敗・不正UTF-8を空集合へ補完しない。
 */
function readRepositoryPaths(
  root: string,
  selectedPath?: string,
  ignored = false,
): readonly string[] {
  const result = runGitReadCommand(root, [
    "ls-files",
    ignored ? "--ignored" : "--cached",
    "--others",
    "--exclude-standard",
    "-z",
    ...(selectedPath === undefined ? [] : ["--", selectedPath]),
  ]);
  if (result.error !== undefined || result.status !== 0)
    throw new Error("repository_worktree_observation_failed");
  return Object.freeze(
    new TextDecoder("utf-8", { fatal: true })
      .decode(result.stdout)
      .split("\0")
      .filter(Boolean),
  );
}

/**
 * Worktree内のFile祖先を確認し、明示的な不存在と観測失敗を分ける。
 * @responsibility 親Directoryごとの削除を扱い、Link・別Repositoryを拒否する。
 * @trace ARCH-000009
 * @input root: 検証済みWorktree、relativePath: 検査済み相対File Path。
 * @returns 全祖先が通常Directoryならtrue、最初のENOENTだけfalse。
 * @effect Filesystem読取りのみ。
 * @failure Link、非Directory、別Repository、ENOENT以外の観測失敗は例外。
 * @boundary 内部の現在File読取りと選択Commit生成。
 */
function inspectWorktreeFileAncestors(
  root: string,
  relativePath: string,
): boolean {
  let cursor = root;
  for (const segment of relativePath.split("/").slice(0, -1)) {
    cursor = path.join(cursor, segment);
    let info: fs.Stats;
    try {
      info = fs.lstatSync(cursor);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
      throw error;
    }
    if (
      !info.isDirectory() ||
      info.isSymbolicLink() ||
      fs.existsSync(path.join(cursor, ".git"))
    )
      throw Error("commit_create_path_invalid");
  }
  return true;
}

/** 通常の作業ファイルだけを開き、同じ実体・版から本文を読む。 */
export function readWorktreeFileBytes(root: string, relativePath: string) {
  if (!inspectWorktreeFileAncestors(root, relativePath)) return null;
  const file = path.join(root, ...relativePath.split("/"));
  const stat = () => fs.lstatSync(file, { bigint: true });
  let before: ReturnType<typeof stat>;
  try {
    before = stat();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  if (!before.isFile() || before.nlink !== 1n)
    throw Error("repository_file_path_invalid");
  const { value, snapshot } = readStableFileBytes(file, [], true);
  const after = stat();
  if (
    !sameIdentity(identity(before, "file"), snapshot.identity) ||
    after.nlink !== 1n ||
    !sameIdentity(identity(after, "file"), snapshot.identity)
  )
    throw Error("repository_file_observation_unavailable");
  return value;
}

/** Treeと同じGit列挙に現れるファイルの本文。差分・コミット本文は読まない。 @trace ARCH-000009 */
export function readWorktreeFileContents(
  capability: Repository,
  relativePath: string,
) {
  const selectedPath = validateRelativePath(relativePath, false);
  const root = resolveVerifiedRepositoryRoot(capability);
  if (root === null) throw Error("verified_repository_root_required");
  if (!readRepositoryPaths(root, selectedPath).includes(selectedPath))
    return null;
  return readWorktreeFileBytes(root, selectedPath);
}

/** HEAD・Index・Working Treeで区別する変更Path集合。 */
type ChangePathSets = Readonly<{
  prepared: ReadonlySet<string>;
  working: ReadonlySet<string>;
  unregistered: ReadonlySet<string>;
}>;

/**
 * Repository相対Pathの公開契約を検証する。
 *
 * @responsibility 絶対Path、親遡及、制御文字および空Segmentを拒否し、区切りを正規化する。
 * @trace ARCH-000002
 * @input value: 未信頼Path候補、isRootAllowed: 空文字Rootを許可するか。
 * @returns 検証済みRepository相対Path。
 * @precondition N/A: 任意値を受け付ける。
 * @postcondition 返却値は`/`区切りで末尾Slashを持たない。
 * @effect N/A: 文字列検証だけを行う。
 * @failure 契約外Pathは固定Errorで拒否する。
 * @invariant Root許可を子Pathの緩和へ流用しない。
 * @boundary 未信頼入力とRepository Worktree ViewのPath境界。
 * @security Root外参照と制御文字を拒否する。
 * @concurrency N/A: 共有状態を持たない同期処理である。
 */
export function validateRelativePath(
  value: unknown,
  isRootAllowed: boolean,
): string {
  if (typeof value !== "string")
    throw new Error("repository_worktree_path_invalid");
  const normalized = value.replaceAll("\\", "/");
  if (
    (!isRootAllowed && normalized.length === 0) ||
    normalized.startsWith("/") ||
    /^[A-Za-z]:/u.test(normalized) ||
    normalized
      .split("/")
      .some(
        (segment) =>
          segment === "." ||
          segment === ".." ||
          (!isRootAllowed && segment.length === 0),
      ) ||
    /[\u0000-\u001f\u007f]/u.test(normalized)
  )
    throw new Error("repository_worktree_path_invalid");
  return normalized.replace(/\/$/u, "");
}

/**
 * Tree CursorをDirectoryへ拘束して復号する。
 *
 * @responsibility Cursorの形、Directory BindingおよびPath契約を一度に検証する。
 * @trace ARCH-000002
 * @input value: 未信頼Cursor、directory: 現在の一覧Directory。
 * @returns 検証済みの直前Path、または初回を表すnull。
 * @precondition directoryは検証済みRepository相対Pathである。
 * @postcondition 非null結果は同じdirectoryへ結合したRepository相対Pathである。
 * @effect N/A: Cursorを復号・検証するだけである。
 * @failure 不正Encoding、Schema、DirectoryまたはPathを固定Errorで拒否する。
 * @invariant 別DirectoryのCursorを再利用しない。
 * @boundary Client CursorとWorktree Paginationの境界。
 * @security Cursorから任意Pathへの移動を許可しない。
 * @concurrency N/A: 共有状態を持たない同期処理である。
 */
function decodeCursor(
  value: unknown,
  directory: string,
  ignored: boolean,
): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string")
    throw new Error("repository_worktree_cursor_invalid");
  try {
    const decoded = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    );
    if (
      !Array.isArray(decoded) ||
      decoded.length !== (ignored ? 3 : 2) ||
      (ignored && decoded[2] !== true) ||
      decoded[0] !== directory ||
      typeof decoded[1] !== "string"
    )
      throw new Error("repository_worktree_cursor_invalid");
    return validateRelativePath(decoded[1], false);
  } catch {
    throw new Error("repository_worktree_cursor_invalid");
  }
}

/**
 * Path集合から指定Directoryの直下要素だけを導出する。
 *
 * @responsibility Flat Path集合と変更集合を一段のTree Entryへ決定論的に投影する。
 * @trace ARCH-000002
 * @input paths: 観測Path集合、directory: 対象Directory、changes: 変更区分集合。
 * @returns 対象Directory直下の一意なWorktree Entry集合。
 * @precondition 全PathとdirectoryはRepository相対Pathとして検証済みである。
 * @postcondition EntryはPath順で一意になり、子孫を直下Directoryへ畳む。
 * @effect N/A: 入力集合を変更しない。
 * @failure N/A: 検証済み入力だけを扱う。
 * @invariant Prepared、Working、Unregisteredの区分を失わない。
 * @boundary Git観測のFlat Path集合とWorkbench Tree表示の境界。
 * @security Host絶対Pathを生成または公開しない。
 * @concurrency N/A: 共有状態を持たない同期処理である。
 */
function immediateEntries(
  paths: readonly string[],
  directory: string,
  changes: ChangePathSets,
): readonly TreeEntry[] {
  const prefix = directory.length === 0 ? "" : `${directory}/`;
  const entries = new Map<string, "directory" | "file">();
  for (const path of paths) {
    if (!path.startsWith(prefix)) continue;
    const remaining = path.slice(prefix.length);
    const [name] = remaining.split("/", 1);
    if (name === undefined || name.length === 0) continue;
    const childPath = `${prefix}${name}`;
    const kind = remaining.includes("/") ? "directory" : "file";
    if (entries.get(childPath) !== "directory") entries.set(childPath, kind);
  }
  const hasChangedDescendant = (path: string, set: ReadonlySet<string>) =>
    set.has(path) ||
    [...set].some((candidate) => candidate.startsWith(`${path}/`));
  return Object.freeze(
    [...entries.entries()]
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([path, kind]) =>
        Object.freeze({
          path,
          name: path.slice(prefix.length),
          kind,
          prepared: hasChangedDescendant(path, changes.prepared),
          working: hasChangedDescendant(path, changes.working),
          unregistered: hasChangedDescendant(path, changes.unregistered),
        }),
      ),
  );
}

/**
 * Repository Treeの一Directoryを上限付きで観測する。
 *
 * @responsibility Directory単位の遅延展開、変更状態およびQuery拘束Cursorを所有する。
 * @trace ARCH-000009
 * @input capability、変更Path集合、Directory、Cursor、上限を受け取る。
 * @returns 直下Entryと継続Cursorを返す。
 * @precondition capabilityは検証済みRepository Rootである。
 * @postcondition EntryはRepository相対Pathだけを含み、上限を超えない。
 * @effect Repositoryの追跡済み・未追跡Pathを読取る。
 * @failure Path、Cursor、上限またはGit観測が不正なら例外で拒否する。
 * @invariant Directoryを再帰全展開せず、Cursorは別Directoryへ再利用できない。
 * @boundary Workbench Tree要求とVersion Controlの境界。
 * @security PathをCommand optionやFilesystem Authorityへ昇格しない。
 * @concurrency 一回のGit読取り内だけでPageを構成する。
 */
export function readTree(
  capability: Repository,
  changes: Readonly<{
    preparedChanges: readonly string[];
    workingChanges: readonly string[];
    unregisteredPaths: readonly string[];
  }> | null,
  directoryValue: unknown,
  cursorValue: unknown,
  limitValue: unknown,
): TreePage {
  const root = resolveVerifiedRepositoryRoot(capability);
  if (root === null) throw new Error("verified_repository_root_required");
  const directory = validateRelativePath(directoryValue ?? "", true);
  const ignored = changes === null;
  const cursor = decodeCursor(cursorValue, directory, ignored);
  const internal = (relativePath: string) =>
    relativePath
      .split("/")
      .some((segment) => /^\.(?:git|crdd)$/iu.test(segment));
  if (ignored && (internal(directory) || (cursor !== null && internal(cursor))))
    throw new Error("repository_worktree_directory_not_found");
  const limit = limitValue === undefined ? 50 : Number(limitValue);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
    throw new Error("repository_worktree_limit_invalid");
  const paths = Object.freeze(
    [
      ...new Set(
        readRepositoryPaths(root, undefined, ignored)
          .filter((path) => !ignored || !internal(path))
          .map((path) => validateRelativePath(path, false)),
      ),
    ].sort(),
  );
  if (
    directory.length > 0 &&
    !paths.some((path) => path.startsWith(`${directory}/`))
  )
    throw new Error("repository_worktree_directory_not_found");
  const entries = immediateEntries(paths, directory, {
    prepared: new Set(changes?.preparedChanges),
    working: new Set(changes?.workingChanges),
    unregistered: new Set(changes?.unregisteredPaths),
  });
  const remainingEntries =
    cursor === null ? entries : entries.filter((entry) => entry.path > cursor);
  const pageEntries = remainingEntries.slice(0, limit);
  const nextCursor =
    remainingEntries.length > limit
      ? Buffer.from(
          JSON.stringify(
            ignored
              ? [directory, pageEntries.at(-1)?.path, true]
              : [directory, pageEntries.at(-1)?.path],
          ),
          "utf8",
        ).toString("base64url")
      : null;
  return Object.freeze({
    directory,
    entries: Object.freeze(pageEntries),
    nextCursor,
  });
}

/** Named Requestを実行前に固定し、Accessorを操作として呼ばない。 */
function captureFileRequest(
  value: unknown,
  keys: readonly string[],
): Readonly<Record<string, unknown>> | null {
  try {
    if (
      !value ||
      typeof value !== "object" ||
      types.isProxy(value) ||
      Array.isArray(value)
    )
      return null;
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return null;
    const descriptors = Object.getOwnPropertyDescriptors(value);
    if (
      Reflect.ownKeys(descriptors).some(
        (k) => typeof k !== "string" || !keys.includes(k),
      )
    )
      return null;
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(descriptors)) {
      const descriptor = descriptors[key];
      if (!descriptor || !("value" in descriptor)) return null;
      result[key] = descriptor.value;
    }
    return Object.freeze(result);
  } catch {
    return null;
  }
}

/**
 * 固定CommitのFileを既存Object Readerで読み取る。
 * @responsibility Root原本・Commit・Path・mode・bytes・checksumを同じ結果へ結合する。
 * @trace ARCH-000002
 * @effect Git Objectの読取りのみ。作業TreeとIndexは変更しない。
 * @returns 正常Fileはread、固定Tree内でPathの不在を確認できた場合だけmissing。
 * @failure 不正Request、欠測Object、型不一致、読取り不能はunavailable。Rootや生診断を返さない。
 */
export function readCommitFile(
  repository: Repository,
  request: CommitFileReadRequest,
): CommitFileReadResult {
  const unavailable = Object.freeze({ status: "unavailable" as const });
  try {
    const observed = observeVerifiedRepositoryLayout(repository);
    if (observed === null) return unavailable;
    const input = captureFileRequest(request, ["commit", "path"]);
    if (
      !input ||
      typeof input.commit !== "string" ||
      typeof input.path !== "string"
    )
      return unavailable;
    const result = readGitCommitFile({
      commonDirectory: observed.layout.commonDirectory.realPath,
      revision: input.commit,
      relativePath: input.path,
    });
    const format = readRepositoryFormat(repository);
    if (format === null || result === null) return unavailable;
    if (result.status === "missing") return result;
    return Object.freeze({
      status: "read",
      revisionIdentity: result.revision,
      relativePath: result.relativePath,
      mode: result.mode,
      blobId: createHash(format.objectFormat)
        .update(`blob ${result.bytes.length}\0`)
        .update(result.bytes)
        .digest("hex"),
      bytes: result.bytes,
      sha256: result.sha256,
      repositoryPathReported: false,
    });
  } catch {
    return unavailable;
  }
}

/**
 * 現在Worktreeの内容・比較差分・raw Blob値を同じ対象から読む。
 * @responsibility 省略時の比較HEADを一度確定し、明示Baseと同じ前後照合を行う。
 * @trace ARCH-000002
 * @trace ARCH-000009
 * @failure HEADなし・不正Base・形式不一致・内容／HEAD変更は拒否する。
 * @security Path・link・期限の既存検査を維持し、読取りを採用許可にしない。
 */
export function readFile(
  capability: Repository,
  request: FileReadRequest,
): WorkingFile {
  const { baseCommit: requestedBase, path: selectedPath, worktree } = request;
  if (
    (requestedBase !== undefined && !isCommitId(requestedBase)) ||
    !isCommitPath(selectedPath) ||
    (worktree !== undefined && !isCommitId(worktree.expectedHead))
  )
    throw Error("repository_file_input_invalid");
  const ctx = createWorktreeGitContext(capability, worktree, "file-read");
  const observeHead = () => {
    const current = ctx.inspect();
    if (
      !current.registered ||
      !current.directoryPresent ||
      current.locked ||
      current.prunable ||
      !current.head ||
      (worktree && current.head !== worktree.expectedHead) ||
      (ctx.branch !== "" && current.branchHead !== current.head)
    )
      throw new Error("repository_file_worktree_mismatch");
    if (ctx.branch === "") {
      const commit = ctx.run(ctx.target, [
        "rev-parse",
        "--verify",
        `${current.head}^{commit}`,
      ]);
      if (commit.status !== 0 || commit.stdout.trim() !== current.head)
        throw new Error("repository_file_worktree_mismatch");
    }
    return current.head;
  };
  const head = observeHead();
  const format = worktree
    ? inspectRepositoryGitObjectFormat(ctx.target)
    : readRepositoryFormat(capability);
  if (format === null)
    throw new Error("repository_file_observation_unavailable");
  const oidLength = format.objectFormat === "sha1" ? 40 : 64;
  if (head.length !== oidLength)
    throw new Error("repository_file_worktree_mismatch");
  const baseCommit = requestedBase ?? head;
  if (baseCommit.length !== oidLength)
    throw new Error("repository_file_input_invalid");
  const trackedMode = request.trackedOnly
    ? (() => {
        const tracked = ctx.run(ctx.owner, [
          "ls-tree",
          "-z",
          head,
          "--",
          selectedPath,
        ]);
        if (tracked.status !== 0)
          throw new Error("repository_file_observation_unavailable");
        const headMode = /^(100(?:644|755)) blob [0-9a-f]+\t/u.exec(
          tracked.stdout,
        )?.[1];
        if (headMode && tracked.stdout.endsWith(`\t${selectedPath}\0`))
          return headMode;
        const index = ctx.run(ctx.target, [
          "ls-files",
          "--stage",
          "-z",
          "--",
          selectedPath,
        ]);
        if (index.status !== 0)
          throw new Error("repository_file_observation_unavailable");
        for (const entry of index.stdout.split("\0")) {
          const stagedMode = /^(100(?:644|755)) [0-9a-f]+ [0-3]\t/u.exec(
            entry,
          )?.[1];
          if (stagedMode && entry.endsWith(`\t${selectedPath}`))
            return stagedMode;
        }
        throw new Error("repository_file_not_found");
      })()
    : undefined;
  const segments = selectedPath.split("/");
  let parentsPresent: boolean;
  try {
    parentsPresent = inspectWorktreeFileAncestors(ctx.target, selectedPath);
  } catch {
    throw Error("repository_file_path_invalid");
  }
  const file = path.join(ctx.target, ...segments);
  let bytes: Buffer | null = null;
  let mode: "100644" | "100755" | null = null;
  if (parentsPresent)
    try {
      const info = fs.lstatSync(file);
      if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1)
        throw new Error("repository_file_path_invalid");
      bytes = fs.readFileSync(file);
      const tracked = trackedMode
        ? null
        : ctx.run(ctx.owner, ["ls-tree", baseCommit, "--", selectedPath]);
      if (tracked && tracked.status !== 0)
        throw new Error("repository_file_observation_unavailable");
      mode = (
        process.platform === "win32"
          ? trackedMode === "100755" || tracked?.stdout.startsWith("100755 ")
          : (info.mode & 0o111) !== 0
      )
        ? "100755"
        : "100644";
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  if (bytes === null && !trackedMode) {
    const tracked = ctx.run(ctx.owner, [
      "ls-tree",
      "-z",
      baseCommit,
      "--",
      selectedPath,
    ]);
    if (
      tracked.status !== 0 ||
      !/^100(?:644|755) blob [0-9a-f]+\t/u.test(tracked.stdout)
    )
      throw Error("repository_file_not_found");
  }
  const diff = ctx.run(ctx.target, [
    "diff",
    "--no-ext-diff",
    "--no-textconv",
    "--no-renames",
    baseCommit,
    "--",
    selectedPath,
  ]);
  if (diff.status !== 0)
    throw new Error("repository_file_observation_unavailable");
  if (observeHead() !== head)
    throw new Error("repository_file_worktree_mismatch");
  try {
    if (
      inspectWorktreeFileAncestors(ctx.target, selectedPath) !== parentsPresent
    )
      throw Error("repository_file_content_changed");
  } catch {
    throw Error("repository_file_content_changed");
  }
  if (bytes !== null) {
    const fresh = fs.lstatSync(file);
    if (
      !fresh.isFile() ||
      fresh.isSymbolicLink() ||
      fresh.nlink !== 1 ||
      !fs.readFileSync(file).equals(bytes)
    )
      throw new Error("repository_file_content_changed");
  } else {
    try {
      fs.lstatSync(file);
      throw new Error("repository_file_content_changed");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  const blobId =
    bytes === null
      ? null
      : createHash(format.objectFormat)
          .update(`blob ${bytes.length}\0`)
          .update(bytes)
          .digest("hex");
  let content: string | null = null;
  let binary = false;
  if (bytes !== null) {
    try {
      content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      binary = bytes.includes(0);
    } catch {
      binary = true;
    }
    if (binary) content = null;
  }
  return {
    baseCommit,
    head,
    selection: {
      path: selectedPath,
      blobId,
      mode,
    },
    content,
    binary,
    patch: diff.stdout,
  };
}
