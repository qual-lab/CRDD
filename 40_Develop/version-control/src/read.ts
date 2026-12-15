/**
 * Gitの読取り（入れ子のリポジトリ・子の一覧、.gitmodules・gitlinkの読取りを含む）。
 * @responsibility 親Git環境による対象変更と読取り時の外部変換・任意更新を抑止した固定Git読取りと、Branch名・コミットID・コミット対象Pathの文法検査を所有する。
 *   入れ子Repository・子の一覧の有限な観測、`.gitmodules`の宣言とgitlinkの作業ツリー・Index・HEADの違いの読取り（未コミットの子の追加・削除の判定、Q9）、一つのコミットのgitlinkと宣言の照合を含む。
 * @trace ARCH-000002
 * @trace ARCH-000009
 * @boundary Version Control内部からローカルGit子Process。読取りだけで、展開・通信・認可・書込みを行わない。
 * @security 公開API・認可・保存・Lockを追加しない。宣言はリンクに従わずに読む。
 */
import path from "node:path";
import fs from "node:fs";
import {
  executeGit,
  inspectGitExternalFilters,
  type GitExecutionOptions,
} from "./execute.ts";
import {
  type Repository,
  getRepositoryFromWorkingDirectory,
  resolveVerifiedRepositoryRoot,
  observeVerifiedRepositoryLayout,
} from "./location.ts";
import { type EntitySnapshot, verifySnapshot } from "./layout.ts";

export type { ObservedBranchCommit };

// Repositoryの一覧と宣言されたsubmoduleを技術値として観測する。

/**
 * Git Commandを実行する。
 *
 * @responsibility Git Commandの実行条件、Effect範囲、終了結果の境界を所有する。
 * @trace ARCH-000002
 * @input root: string、commandArguments: readonly string[]
 * @returns runGitCommandの計算結果を返す。
 * @precondition 「root: string、commandArguments: readonly string[]」がrunGitCommandの入力契約を満たす。
 * @postcondition runGitCommandの責務を完了した結果だけを返す。
 * @effect runGitCommandは外部ProcessまたはRuntime境界の操作を呼び出す。
 * @failure N/A: runGitCommandは独自の失敗分岐を所有しない。
 * @invariant runGitCommandは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security N/A: runGitCommandはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: runGitCommandは共有非同期状態を持たない同期処理である。
 */
type GitObservationResult = {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: NodeJS.ErrnoException;
};

/**
 * checker-repository-observation-adapterで使用するRepository Entry Observationの値契約を定義する。
 *
 * @responsibility Repository Entry ObservationのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000002
 * @shape RepositoryEntryObservationが表すProperty、識別子およびRelationを型として固定する。
 * @invariant RepositoryEntryObservationで宣言した値と責務の対応を維持する。
 * @boundary N/A: RepositoryEntryObservationの宣言は外部境界を開かない。
 * @security N/A: RepositoryEntryObservationはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility RepositoryEntryObservationの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type RepositoryEntryObservation = Readonly<{
  relativePath: string;
  kind: "file" | "nested_repository";
  contentIdentity: string | null;
  conflicted: boolean;
}>;

/** 宣言名ごとのパスとURL。 */
export type SubmoduleDeclaration = ReadonlyMap<
  string,
  Readonly<{ path: string; url: string }>
>;

/** 未コミットの子の追加・削除（作業ツリーの宣言かIndexのgitlinkが、HEADと違う子）。 */
export type UncommittedSubmodule = Readonly<{
  path: string;
  name: string | null;
  change: "added" | "deleted";
}>;

type CommittedSubmodule = Readonly<{
  path: string;
  name: string;
  objectId: string;
  declaredUrl: string;
}>;

/** HEAD配下のBranch名の文法だけを検査する。登録と参照の有無は別に観測する。 @trace ARCH-000009 */
export function isBranchName(branch: unknown): branch is string {
  return (
    typeof branch === "string" &&
    branch.length !== 0 &&
    !/[\u0000-\u0020\u007f\\:*?[~^]/u.test(branch) &&
    !branch.includes("..") &&
    !branch.includes("@{") &&
    !branch.endsWith(".") &&
    !branch
      .split("/")
      .some((part) => !part || part.startsWith(".") || part.endsWith(".lock"))
  );
}

/**
 * 完全なコミットID（SHA-1の40桁かSHA-256の64桁の小文字16進）の文法だけを判定する。存在・認可へ昇格しない。
 * @trace ARCH-000009
 * @effect N/A: 値の検査だけ。
 */
export function isCommitId(value: unknown): value is string {
  return (
    typeof value === "string" && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(value)
  );
}

/** 固定選択で使用する相対File Pathの閉形式。文法だけを判定し、存在・認可へ昇格しない。 @trace ARCH-000009 */
export function isCommitPath(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    !value
      .split("/")
      .some(
        (segment) =>
          !segment ||
          segment === "." ||
          segment === ".." ||
          segment.trim() !== segment ||
          /[. ]$/u.test(segment) ||
          /^\.(?:git|crdd)$/iu.test(segment) ||
          /[\\:\x00-\x1f\x7f*?[\]]/u.test(segment),
      )
  );
}

/** 完全一致する直接Branch Refだけを一つのGit出力から読む。 @trace ARCH-000009 */
export function readDirectBranchOid(
  name: string,
  run: (args: readonly string[]) => {
    status: number | null;
    stdout: string;
    stderr: string;
  },
  requiredType?: "commit",
): string | null {
  const result = run([
    "for-each-ref",
    `--format=%(refname)%00%(objectname)%00%(symref)${requiredType ? "%00%(objecttype)" : ""}`,
    "--",
    name,
  ]);
  if (result.status !== 0 || result.stderr !== "")
    throw Error("worktree_ref_unavailable");
  let oid: string | null = null;
  for (const row of result.stdout.split(/\r?\n/u)) {
    const [key, value, symbolic, ...extra] = row.split("\0");
    if (key !== name) continue;
    if (symbolic) throw Error("worktree_branch_not_direct");
    if (
      oid !== null ||
      (requiredType
        ? extra.length !== 1 || extra[0] !== requiredType
        : extra.length !== 0) ||
      symbolic !== "" ||
      !value ||
      !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u.test(value)
    )
      throw Error("worktree_ref_unavailable");
    oid = value;
  }
  return oid;
}

const branchCommitKey = Symbol("branch commit observation");

/** 同じRepositoryへの作成要求に渡せる、VCが観測した固定Commit。 @trace ARCH-000009 */
class ObservedBranchCommit {
  readonly #repository: Repository;
  readonly #commitId: string;
  readonly #checkedConfiguration: EntitySnapshot | null;

  constructor(
    key: typeof branchCommitKey,
    repository: Repository,
    commitId: string,
    checkedConfiguration: EntitySnapshot | null,
  ) {
    if (key !== branchCommitKey) throw Error("worktree_commit_invalid");
    this.#repository = repository;
    this.#commitId = commitId;
    this.#checkedConfiguration = checkedConfiguration;
    Object.freeze(this);
  }

  get commitId(): string {
    return this.#commitId;
  }

  static matches(value: unknown, repository: Repository, oid: string): boolean {
    return (
      typeof value === "object" &&
      value !== null &&
      #repository in value &&
      value.#repository === repository &&
      value.#commitId === oid
    );
  }

  static configuration(
    value: unknown,
    repository: Repository,
    oid: string,
  ): EntitySnapshot | null {
    return typeof value === "object" &&
      value !== null &&
      #checkedConfiguration in value &&
      ObservedBranchCommit.matches(value, repository, oid)
      ? value.#checkedConfiguration
      : null;
  }
}
Object.freeze(ObservedBranchCommit);
Object.freeze(ObservedBranchCommit.prototype);

/** 同じGit応答で直接RefとCommit種別が成立した場合だけ、固定基準を発行する。 @trace ARCH-000009 */
export function observeBranchCommit(
  repository: Repository,
  name: string,
  run: Parameters<typeof readDirectBranchOid>[1],
  checkedConfiguration: EntitySnapshot | null,
): ObservedBranchCommit | null {
  const oid = readDirectBranchOid(name, run, "commit");
  return oid === null
    ? null
    : new ObservedBranchCommit(
        branchCommitKey,
        repository,
        oid,
        checkedConfiguration,
      );
}

export const matchesBranchCommit = ObservedBranchCommit.matches;

export const checkedBranchConfiguration = ObservedBranchCommit.configuration;

/**
 * 内容読取りと固定コミットの祖先確認を同じ条件で実行する。
 * @responsibility 固定Root、非対話、外部変換なしの同期子Processを所有する。
 * @trace ARCH-000002
 * @trace ARCH-000009
 * @input repositoryRoot: 検証済みRoot、args: 固定diff／ls-files・祖先照会の引数。
 * @returns 元子Processのstatus・error・stdout等。意味上の結果は利用側が分類する。
 * @precondition 呼出し元がRootと選択Path・比較Revisionを検証する。
 * @postcondition 親GIT_*を継承せず、指定した作業Treeで読取りを完了または失敗する。
 * @effect ローカルGit読取り。diffでは検証済みの単純な設定を前後照合し、なければ従来どおりGitで設定を確認する。Lock・履歴・状態は保存しない。
 * @failure 不正commandは拒否し、起動失敗・期限・I/O失敗は元結果へ保持する。
 * @invariant 独自の出力容量上限を設けず、失敗を正常な空出力へ補わない。
 * @boundary Git CLIのdiff／ls-filesと固定OID間の祖先確認・共通祖先観測に限定する。
 * @security 外部Diff・textconv・fsmonitor・pager・遅延fetch・任意index更新を抑止する。
 * @concurrency 同期子の終了まで待ち、共有Stateを所有しない。
 */
export function runGitReadCommand(
  repositoryRoot: string,
  args: readonly string[],
  plainConfig?: EntitySnapshot,
  gitDirectory?: string,
) {
  const ancestry =
    args.length === 4 &&
    args[0] === "merge-base" &&
    (args[1] === "--is-ancestor" || args[1] === "--all") &&
    args.slice(2).every((id) => /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(id));
  if (args[0] !== "diff" && args[0] !== "ls-files" && !ancestry)
    throw new Error("git_read_command_unsupported");
  const placement = gitDirectory === undefined ? {} : { gitDirectory };
  const started = performance.now();
  if (args[0] === "diff" && plainConfig) verifySnapshot(plainConfig);
  if (args[0] === "diff" && !plainConfig) {
    const filters = inspectGitExternalFilters(repositoryRoot, placement);
    if (
      filters.error ||
      filters.signal ||
      filters.status !== 1 ||
      filters.stdout.byteLength !== 0
    )
      return {
        ...filters,
        status: null,
        stdout: Buffer.alloc(0),
        error:
          filters.error ?? new Error("git_read_external_filter_unavailable"),
      };
  }
  const timeout = 30_000 - Math.ceil(performance.now() - started);
  if (timeout <= 0)
    return {
      pid: 0,
      output: [],
      stdout: Buffer.alloc(0),
      stderr: Buffer.alloc(0),
      status: null,
      signal: null,
      error: Object.assign(new Error("git_read_deadline_exceeded"), {
        code: "ETIMEDOUT",
      }),
    };
  const result = executeGit(repositoryRoot, args, {
    timeout,
    ...placement,
  });
  if (args[0] === "diff" && plainConfig) verifySnapshot(plainConfig);
  return result;
}

/** Rootを再検証して固定Git観測を発行し、終了不明を成功へ補完しない。 */
function runGitCommand(
  root: string,
  commandArguments: readonly string[],
): GitObservationResult {
  const repository = getRepositoryFromWorkingDirectory(root);
  const actual =
    repository.status === "completed"
      ? resolveVerifiedRepositoryRoot(repository.capability)
      : null;
  if (actual === null) return { status: null, stdout: "", stderr: "" };
  const result = executeGit(actual, commandArguments);
  return {
    status: result.error || result.signal ? null : result.status,
    stdout: result.stdout?.toString("utf8") ?? "",
    stderr: result.stderr?.toString("utf8") ?? "",
    ...(result.error ? { error: result.error } : {}),
  };
}

/**
 * failure Reasonを決定する。
 *
 * @responsibility failure Reasonの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000002
 * @input result: GitObservationResult
 * @returns stringを返す。
 * @precondition 「result: GitObservationResult」がfailureReasonの入力契約を満たす。
 * @postcondition failureReasonの責務を完了した結果だけを返す。
 * @effect N/A: failureReasonは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: failureReasonは独自の失敗分岐を所有しない。
 * @invariant failureReasonは入力から導いた結果以外の共有状態を変更しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security N/A: failureReasonはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: failureReasonは共有非同期状態を持たない同期処理である。
 */
function failureReason(result: GitObservationResult): string {
  if (result.error && "code" in result.error && result.error.code === "ENOENT")
    return "version_control_not_installed";
  if (/not a git repository/iu.test(result.stderr || ""))
    return "repository_not_found";
  return "repository_observation_failed";
}

/**
 * Declared Nested Repository Pathsを観測する。
 *
 * @responsibility Declared Nested Repository Pathsの観測対象、取得根拠、観測不能結果の境界を所有する。
 * @trace ARCH-000002
 * @input configPath: string
 * @returns | Readonly<{ status: "completed"; paths: readonly string[] }> | Readonly<{ status: "unavailable"; paths: readonly string[] }>を返す。
 * @precondition 「configPath: string」がreadRepositorySubmodulesの入力契約を満たす。
 * @postcondition readRepositorySubmodulesの責務を完了した結果だけを返す。
 * @effect ローカルGit子Processで宣言を読み取る。書込み・外部送信は行わない。
 * @failure N/A: readRepositorySubmodulesは独自の失敗分岐を所有しない。
 * @invariant readRepositorySubmodulesは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security N/A: readRepositorySubmodulesはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: readRepositorySubmodulesは共有非同期状態を持たない同期処理である。
 */
export function readRepositorySubmodules(
  repositoryRoot: string,
):
  | Readonly<{ status: "completed"; paths: readonly string[] }>
  | Readonly<{ status: "unavailable"; paths: readonly string[] }> {
  const raw = executeGit(repositoryRoot, [
    "config",
    "-z",
    "--file",
    path.join(repositoryRoot, ".gitmodules"),
    "--get-regexp",
    "^submodule\\..*\\.path$",
  ]);
  const result = {
    status: raw.error || raw.signal ? null : raw.status,
    stdout: raw.stdout?.toString("utf8") ?? "",
  };
  if (result.status === 1)
    return Object.freeze({ status: "completed", paths: Object.freeze([]) });
  if (result.status !== 0)
    return Object.freeze({ status: "unavailable", paths: Object.freeze([]) });
  const paths: string[] = [];
  for (const entry of result.stdout.split("\0").filter(Boolean)) {
    const separator = entry.indexOf("\n");
    if (separator < 0)
      return Object.freeze({
        status: "unavailable",
        paths: Object.freeze([]),
      });
    paths.push(entry.slice(separator + 1));
  }
  return Object.freeze({
    status: "completed",
    paths: Object.freeze([...new Set(paths)]),
  });
}

/**
 * Repository Entriesを観測する。
 *
 * @responsibility Repository Entriesの観測対象、取得根拠、観測不能結果の境界を所有する。
 * @trace ARCH-000002
 * @input scopeRoot: string
 * @returns ファイル一覧、入れ子リポジトリの観測可否、確認できた追跡パス。観測不能時は固定理由を返す。
 * @precondition 「scopeRoot: string」がreadRepositoryEntriesの入力契約を満たす。
 * @postcondition readRepositoryEntriesの責務を完了した結果だけを返す。
 * @effect ローカルGit子Processで対象Entryを観測する。書込み・外部送信は行わない。
 * @failure リポジトリ・対象境界・ファイル一覧を確認できなければ unavailable。インデックスの詳細だけを確認できない場合は、入れ子の観測を未確認としてファイル一覧を返す。
 * @invariant readRepositoryEntriesは入力から導いた結果以外の共有状態を変更しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security N/A: readRepositoryEntriesはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: readRepositoryEntriesは共有非同期状態を持たない同期処理である。
 */
export function readRepositoryEntries(scopeRoot: string):
  | Readonly<{
      status: "completed";
      entries: readonly RepositoryEntryObservation[];
      nestedRepositoryObservationComplete: boolean;
      trackedFilePaths: readonly string[] | null;
      repositoryPathReported: false;
    }>
  | Readonly<{
      status: "unavailable";
      reason: string;
      entries: readonly RepositoryEntryObservation[];
      repositoryPathReported: false;
    }> {
  const rootResult = runGitCommand(scopeRoot, ["rev-parse", "--show-toplevel"]);
  if (rootResult.status !== 0)
    return Object.freeze({
      status: "unavailable",
      reason: failureReason(rootResult),
      entries: Object.freeze([]),
      repositoryPathReported: false,
    });
  const repositoryRoot = path.resolve(rootResult.stdout.trim());
  const relativeScope = path.relative(repositoryRoot, path.resolve(scopeRoot));
  if (relativeScope.startsWith("..") || path.isAbsolute(relativeScope))
    return Object.freeze({
      status: "unavailable",
      reason: "repository_boundary_invalid",
      entries: Object.freeze([]),
      repositoryPathReported: false,
    });
  const selector = relativeScope === "" ? "." : relativeScope;
  const files = runGitCommand(repositoryRoot, [
    "ls-files",
    "--cached",
    "--others",
    "--exclude-standard",
    "-z",
    "--",
    selector,
  ]);
  const staged = runGitCommand(repositoryRoot, [
    "ls-files",
    "--stage",
    "-z",
    "--",
    selector,
  ]);
  if (files.status !== 0)
    return Object.freeze({
      status: "unavailable",
      reason: "repository_entries_observation_failed",
      entries: Object.freeze([]),
      repositoryPathReported: false,
    });
  const result = new Map<string, RepositoryEntryObservation>();
  for (const repositoryRelative of files.stdout.split("\0").filter(Boolean)) {
    const absolute = path.resolve(repositoryRoot, repositoryRelative);
    const scopeRelative = path
      .relative(path.resolve(scopeRoot), absolute)
      .replaceAll("\\", "/");
    if (scopeRelative.startsWith("../") || path.isAbsolute(scopeRelative))
      continue;
    result.set(scopeRelative, {
      relativePath: scopeRelative,
      kind: "file",
      contentIdentity: null,
      conflicted: false,
    });
  }
  if (staged.status !== 0)
    return Object.freeze({
      status: "completed",
      entries: Object.freeze([...result.values()]),
      nestedRepositoryObservationComplete: false,
      trackedFilePaths: null,
      repositoryPathReported: false,
    });
  const nested = new Map<
    string,
    { contentIdentity: string | null; conflicted: boolean }
  >();
  const trackedFilePaths = new Set<string>();
  const scopePrefix = relativeScope
    ? `${relativeScope.split(path.sep).join("/")}/`
    : "";
  for (const entry of staged.stdout.split("\0").filter(Boolean)) {
    const separator = entry.indexOf("\t");
    const metadata =
      separator < 0
        ? null
        : /^(\d{6}) ([0-9a-f]{40,64}) ([0-3])$/iu.exec(
            entry.slice(0, separator),
          );
    if (!metadata)
      return Object.freeze({
        status: "completed",
        entries: Object.freeze([...result.values()]),
        nestedRepositoryObservationComplete: false,
        trackedFilePaths: null,
        repositoryPathReported: false,
      });
    const gitPath = entry.slice(separator + 1);
    if (metadata[1] !== "160000") {
      const prefix = gitPath.slice(0, scopePrefix.length);
      const withinScope =
        process.platform === "win32"
          ? prefix.toLowerCase() === scopePrefix.toLowerCase()
          : prefix === scopePrefix;
      if (withinScope) trackedFilePaths.add(gitPath.slice(scopePrefix.length));
      continue;
    }
    const absolute = path.resolve(repositoryRoot, gitPath);
    const scopeRelative = path
      .relative(path.resolve(scopeRoot), absolute)
      .replaceAll("\\", "/");
    if (scopeRelative.startsWith("../") || path.isAbsolute(scopeRelative))
      continue;
    const existing = nested.get(scopeRelative);
    nested.set(scopeRelative, {
      contentIdentity:
        metadata[3] === "0"
          ? (metadata[2]?.toLowerCase() ?? null)
          : (existing?.contentIdentity ?? null),
      conflicted: metadata[3] !== "0" || existing?.conflicted === true,
    });
  }
  for (const [relativePath, value] of nested)
    result.set(relativePath, {
      relativePath,
      kind: "nested_repository",
      ...value,
    });
  return Object.freeze({
    status: "completed",
    entries: Object.freeze(
      [...result.values()].sort((left, right) =>
        left.relativePath.localeCompare(right.relativePath),
      ),
    ),
    nestedRepositoryObservationComplete: true,
    trackedFilePaths: Object.freeze([...trackedFilePaths].sort()),
    repositoryPathReported: false,
  });
}

/**
 * `git config --null --list`の出力から、submodule.<name>.path・urlを名前ごとに組む。
 * @trace ARCH-000009
 * @returns 重複・欠け・制御文字を含む宣言はnull。
 */
function parseDeclaration(bytes: Buffer): SubmoduleDeclaration | null {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  if (text !== "" && !text.endsWith("\0")) return null;
  const partial = new Map<string, { path?: string; url?: string }>();
  for (const row of text.split("\0").filter(Boolean)) {
    const newline = row.indexOf("\n");
    const key = newline < 0 ? row : row.slice(0, newline);
    const field = /^submodule\.(.+)\.(path|url)$/u.exec(key);
    if (!field?.[1] || !field[2]) continue;
    if (newline < 0 || /\p{Cc}/u.test(field[1])) return null;
    const value = row.slice(newline + 1);
    if (value.trim() === "" || /\p{Cc}/u.test(value)) return null;
    const entry = partial.get(field[1]) ?? {};
    const kind = field[2] as "path" | "url";
    if (entry[kind] !== undefined) return null;
    entry[kind] = value;
    partial.set(field[1], entry);
  }
  const result = new Map<string, Readonly<{ path: string; url: string }>>();
  for (const [name, entry] of partial) {
    if (!entry.path || !entry.url) return null;
    result.set(name, Object.freeze({ path: entry.path, url: entry.url }));
  }
  return result;
}

/** `.gitmodules`が通常のファイルとして存在するか。ない場合はfalse、リンク・hardlink等はnull。 */
function regularDeclarationFile(file: string) {
  try {
    const stat = fs.lstatSync(file);
    return stat.isFile() &&
      !stat.isSymbolicLink() &&
      stat.nlink === 1 &&
      fs.realpathSync.native(file) === file
      ? true
      : null;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT" ? false : null;
  }
}

/**
 * 作業ツリーの`.gitmodules`の宣言を、名前ごとにパスとURLへ読む。ない場合は空。
 * @trace ARCH-000009
 * @returns 読めない・リンク・重複・欠けた宣言はnull。
 * @security `git config -f`はリンクをたどるため、通常のファイルだけを読む。
 */
export function readWorkingDeclaration(
  directory: string,
): SubmoduleDeclaration | null {
  try {
    const file = path.join(directory, ".gitmodules");
    const present = regularDeclarationFile(file);
    if (present === null) return null;
    if (!present) return new Map();
    const listed = executeGit(directory, [
      "config",
      "--null",
      "--no-includes",
      "--file",
      file,
      "--list",
    ]);
    if (listed.error || listed.signal || listed.status !== 0) return null;
    return parseDeclaration(listed.stdout);
  } catch {
    return null;
  }
}

/** コミットの`.gitmodules`の宣言を読む。ない場合は空、読めない場合はnull。 @trace ARCH-000009 */
export function readCommittedDeclaration(
  directory: string,
  head: string,
): SubmoduleDeclaration | null {
  const entry = executeGit(directory, [
    "ls-tree",
    "-z",
    "--full-tree",
    head,
    "--",
    ".gitmodules",
  ]);
  if (entry.error || entry.signal || entry.status !== 0) return null;
  const text = entry.stdout.toString("utf8");
  if (text === "") return new Map() as SubmoduleDeclaration;
  const match = /^100644 blob ([0-9a-f]{40})\t\.gitmodules\0$/u.exec(text);
  if (!match?.[1]) return null;
  const listed = executeGit(directory, [
    "config",
    "--null",
    "--no-includes",
    "--blob",
    match[1],
    "--list",
  ]);
  if (listed.error || listed.signal || listed.status !== 0) return null;
  return parseDeclaration(listed.stdout);
}

/**
 * `ls-files --stage -z`・`ls-tree -z`の出力から、gitlink（mode 160000）のパスと版を読む。
 * 行はバイト列のまま切り出し、gitlinkの行だけを文字列にする（他のファイル名の符号化に左右されない）。
 * @trace ARCH-000009
 * @returns 観測できない・gitlinkの行が不正な場合はnull。
 */
export function readGitlinks(
  directory: string,
  args: readonly string[],
  options: GitExecutionOptions = {},
): ReadonlyMap<string, string> | null {
  const listed = executeGit(directory, args, options);
  if (listed.error || listed.signal || listed.status !== 0) return null;
  const output = listed.stdout;
  if (output.length > 0 && output[output.length - 1] !== 0) return null;
  const marker = Buffer.from("160000 ");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const rows = new Map<string, string>();
  let start = 0;
  while (start < output.length) {
    const end = output.indexOf(0, start);
    const row = output.subarray(start, end);
    start = end + 1;
    if (!row.subarray(0, marker.length).equals(marker)) continue;
    const tab = row.indexOf(9);
    if (tab < 0) return null;
    let text: string;
    try {
      text = decoder.decode(row);
    } catch {
      return null;
    }
    const match =
      /^160000 (?:commit )?([0-9a-f]{40})(?: [0-3])?\t([^\0]+)$/u.exec(text);
    if (!match?.[1] || !match[2]) return null;
    rows.set(match[2], match[1]);
  }
  return rows;
}

/**
 * 作業ツリーの宣言とIndexのgitlinkを、HEADと比べて未コミットの子の追加・削除を返す（Q9）。
 * 両方になし・両方で同じ（名前とパス）は一致。HEADだけは削除、作業ツリー（またはIndex）だけは追加。
 * @trace ARCH-000009
 * @input directory: 作業領域の作業ツリーの根。head: 作業領域のHEAD。
 * @returns 一致なら空配列。観測できない場合はnull。
 * @effect 読取りだけ。
 */
export function observeUncommittedSubmodules(
  directory: string,
  head: string,
): readonly UncommittedSubmodule[] | null {
  try {
    const indexed = readGitlinks(directory, ["ls-files", "--stage", "-z"]);
    const tracked = readGitlinks(directory, [
      "ls-tree",
      "-r",
      "-z",
      "--full-tree",
      head,
    ]);
    if (!indexed || !tracked) return null;
    // gitlinkがどこにもなく、`.gitmodules`もなければ子はない（宣言を読まずに一致とする、R2）。
    if (
      indexed.size === 0 &&
      tracked.size === 0 &&
      regularDeclarationFile(path.join(directory, ".gitmodules")) === false
    ) {
      const entry = executeGit(directory, [
        "ls-tree",
        "-z",
        "--full-tree",
        head,
        "--",
        ".gitmodules",
      ]);
      if (entry.error || entry.signal || entry.status !== 0) return null;
      if (entry.stdout.length === 0) return Object.freeze([]);
    }
    const working = readWorkingDeclaration(directory);
    const committed = readCommittedDeclaration(directory, head);
    if (!working || !committed) return null;
    const rows = new Map<string, UncommittedSubmodule>();
    const add = (row: UncommittedSubmodule) => {
      const key = `${row.change}\0${row.path}`;
      if (!rows.has(key) || rows.get(key)?.name === null) rows.set(key, row);
    };
    for (const [name, entry] of working) {
      const before = committed.get(name);
      if (!before || before.path !== entry.path)
        add({ path: entry.path, name, change: "added" });
    }
    for (const [name, entry] of committed) {
      const after = working.get(name);
      if (!after || after.path !== entry.path)
        add({ path: entry.path, name, change: "deleted" });
    }
    const nameOf = (declaration: SubmoduleDeclaration, relativePath: string) =>
      [...declaration].find(([, entry]) => entry.path === relativePath)?.[0] ??
      null;
    for (const relativePath of indexed.keys())
      if (!tracked.has(relativePath))
        add({
          path: relativePath,
          name: nameOf(working, relativePath),
          change: "added",
        });
    for (const relativePath of tracked.keys())
      if (!indexed.has(relativePath))
        add({
          path: relativePath,
          name: nameOf(committed, relativePath),
          change: "deleted",
        });
    return Object.freeze(
      [...rows.values()]
        .sort((left, right) =>
          left.path === right.path
            ? left.change.localeCompare(right.change)
            : left.path < right.path
              ? -1
              : 1,
        )
        .map((row) => Object.freeze(row)),
    );
  } catch {
    return null;
  }
}

/**
 * 作業ツリーの`.gitmodules`の状態（実体・大きさ・更新時刻・中身）を写し取り、後で同じかを確かめる。Gitを起動しない。
 * @trace ARCH-000009
 * @returns 観測できない場合はnull。
 */
export function captureDeclarationFile(directory: string) {
  const file = path.join(directory, ".gitmodules");
  const read = () => {
    const present = regularDeclarationFile(file);
    if (present === null) return null;
    if (!present) return "absent";
    const stat = fs.lstatSync(file, { bigint: true });
    return `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeNs}:${fs
      .readFileSync(file)
      .toString("base64")}`;
  };
  try {
    const before = read();
    if (before === null) return null;
    return () => {
      try {
        return read() === before;
      } catch {
        return false;
      }
    };
  } catch {
    return null;
  }
}

const unavailable = Object.freeze({ status: "unavailable" as const });

const fullObjectId = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u;

const treeRow = /^([0-7]{6}) (blob|commit|tree) ([0-9a-f]+)\t([\s\S]+)$/u;

const submoduleField = /^submodule\.(.+)\.(path|url)$/u;

const control = /\p{Cc}/u;

// ホストのパス別名になり得る場合、後続が元の名前と取り違えないようにする。
const reserved = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu;

function exactPath(value: string) {
  return value
    .split("/")
    .every(
      (segment) =>
        segment.length > 0 &&
        segment !== "." &&
        segment !== ".." &&
        !/^\.(?:git|crdd)$/iu.test(segment) &&
        !/["*:<>?\\|~]|[. ]$/u.test(segment) &&
        !control.test(segment) &&
        !reserved.test(segment),
    );
}

function nulRows(bytes: Buffer) {
  if (bytes.length === 0) return [];
  const rows = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
    .decode(bytes)
    .split("\0");
  if (rows.pop() !== "" || rows.includes("")) throw Error("git_rows_invalid");
  return rows;
}

function sameEntity(left: EntitySnapshot, right: EntitySnapshot) {
  return (
    left.realPath === right.realPath &&
    left.identity.type === right.identity.type &&
    left.identity.dev === right.identity.dev &&
    left.identity.ino === right.identity.ino &&
    left.identity.birthtimeNs === right.identity.birthtimeNs
  );
}

function readTreeGitlinks(rows: readonly string[], oidLength: number) {
  const gitlinks = new Map<string, string>();
  const names = new Map<
    string,
    Readonly<{ path: string; kind: string }> | null
  >();
  let declaration: string | null = null;
  for (const row of rows) {
    const entry = treeRow.exec(row);
    if (!entry) return null;
    const [, mode, kind, oid, relativePath] = entry;
    if (!oid || oid.length !== oidLength || !relativePath) return null;
    const folded = relativePath.toUpperCase();
    names.set(
      folded,
      names.has(folded) ? null : { path: relativePath, kind: kind ?? "" },
    );
    if (folded === ".GITMODULES") {
      if (
        relativePath !== ".gitmodules" ||
        kind !== "blob" ||
        (mode !== "100644" && mode !== "100755") ||
        declaration !== null
      )
        return null;
      declaration = oid;
    }
    if (mode === "160000") {
      if (kind !== "commit" || !exactPath(relativePath)) return null;
      gitlinks.set(relativePath, oid);
    } else if (kind === "commit") return null;
  }
  for (const target of gitlinks.keys()) {
    // 親を含む同名のTree／通常File／Gitlinkをcase別名で取り違えない。
    if (names.get(target.toUpperCase())?.path !== target) return null;
    let prefix = "";
    for (const segment of target.split("/").slice(0, -1)) {
      prefix = prefix === "" ? segment : `${prefix}/${segment}`;
      const parent = names.get(prefix.toUpperCase());
      if (parent?.path !== prefix || parent.kind !== "tree") return null;
    }
  }
  return { declaration, gitlinks };
}

function correlateDeclarations(
  rows: readonly string[],
  gitlinks: ReadonlyMap<string, string>,
) {
  const declarations = new Map<string, { path?: string; url?: string }>();
  for (const row of rows) {
    const newline = row.indexOf("\n");
    const key = newline < 0 ? row : row.slice(0, newline);
    const field = submoduleField.exec(key);
    if (!field) continue;
    const [, name, property] = field;
    if (!name || control.test(name) || newline < 0) return null;
    const value = row.slice(newline + 1);
    if (value.trim().length === 0 || control.test(value)) return null;
    const declaration = declarations.get(name) ?? {};
    if (property === "path") {
      if (declaration.path !== undefined || !exactPath(value)) return null;
      declaration.path = value;
    } else {
      if (declaration.url !== undefined) return null;
      declaration.url = value;
    }
    declarations.set(name, declaration);
  }
  const result: CommittedSubmodule[] = [];
  const seen = new Set<string>();
  for (const [name, declaration] of declarations) {
    const { path, url } = declaration;
    if (!path || !url || seen.has(path)) return null;
    const objectId = gitlinks.get(path);
    if (!objectId) return null;
    seen.add(path);
    result.push(Object.freeze({ path, name, objectId, declaredUrl: url }));
  }
  return seen.size === gitlinks.size ? Object.freeze(result) : null;
}

/**
 * 検証済みリポジトリから、固定コミットのGitlinkと同版の宣言を観測する。
 * @trace ARCH-000002
 * @trace ARCH-000009
 * @effect 固定Git読取りのみ。作業ツリー、Index、設定、履歴を書き換えない。
 * @failure 不正・欠測・対応不明を空の正常結果にしない。
 * @security 宣言URLは未解決の文字列。通信先、許可または子実体の証明ではない。
 * @invariant 現在HEAD、作業ツリーの.gitmodules、include、子の作業内容を使わない。
 */
export function observeCommittedSubmodules(
  repository: Repository,
  commit: string,
) {
  try {
    if (typeof commit !== "string" || !fullObjectId.test(commit))
      return unavailable;
    const observed = observeVerifiedRepositoryLayout(repository);
    if (!observed) return unavailable;
    const { root, layout } = observed;
    const read = (args: readonly string[]) => {
      const value = executeGit(root, args, {
        gitDirectory: layout.gitDirectory.realPath,
      });
      if (
        value.error ||
        value.signal ||
        value.status !== 0 ||
        value.stderr.length !== 0
      )
        throw Error("git_submodule_observation_failed");
      return value.stdout;
    };
    const resolved = read(["rev-parse", "--verify", `${commit}^{commit}`]);
    if (resolved.toString("ascii").trim() !== commit) return unavailable;
    const tree = readTreeGitlinks(
      nulRows(read(["ls-tree", "--full-tree", "-r", "-t", "-z", commit, "--"])),
      commit.length,
    );
    if (!tree) return unavailable;
    const modules = correlateDeclarations(
      tree.declaration
        ? nulRows(
            read([
              "config",
              "--null",
              "--no-includes",
              `--blob=${tree.declaration}`,
              "--list",
            ]),
          )
        : [],
      tree.gitlinks,
    );
    const current = observeVerifiedRepositoryLayout(repository)?.layout;
    return modules &&
      current &&
      sameEntity(layout.root, current.root) &&
      sameEntity(layout.gitDirectory, current.gitDirectory) &&
      sameEntity(layout.commonDirectory, current.commonDirectory)
      ? Object.freeze({ status: "observed" as const, commit, modules })
      : unavailable;
  } catch {
    return unavailable;
  }
}
