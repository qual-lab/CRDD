/**
 * 対象Worktreeの変更を読み取り、明示選択を固有Indexへ反映する。ステージでは子（サブモジュール）のgitlinkも確定する。
 * @responsibility 四区分の変更観測とStage／Unstageの結果分類。ステージでは所有する子だけをgitlinkとして登録・削除し、宣言のない埋め込みリポジトリを拒否する。内容の採否は上位が所有する。
 * @trace ARCH-000002
 * @trace ARCH-000009
 * @boundary ローカルGit。子の中身は読まず、子のHEADだけを観測する。
 */
import type { SpawnSyncReturns } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  isCommitId,
  runGitReadCommand,
  readGitlinks,
  readWorkingDeclaration,
} from "./read.ts";
import {
  executeGit,
  type GitExecutionOptions,
  inspectGitExternalFilters,
} from "./execute.ts";
import { observeWorkspaceGitTarget } from "./worktree.ts";
import { childPath, controlName } from "./checkout.ts";
import { resolveRepositoryGitLayout } from "./layout.ts";
import { readWorktreeFileBytes } from "./files.ts";
import { resolveVerifiedRepositoryRoot, type Repository } from "./location.ts";
import type { ChangesResult, PathsRequest, WorkingChanges } from "./types.ts";

type StageInspection = Readonly<{
  authorize: () => boolean;
  containsSecret: (bytes: Uint8Array) => boolean;
}>;

/** ステージで扱う子の処置。registerは子のHEADを登録、removeはIndexから外す。 */
type GitlinkStage = Readonly<
  | { path: string; action: "register"; objectId: string }
  | { path: string; action: "remove" }
>;

/** 選択Path以外を追加せず、Root逸脱・option・重複をEffect前に拒否する。 */
function changePaths(
  repository: Repository,
  request: PathsRequest,
  stage: boolean,
  inspect?: StageInspection,
): ChangesResult {
  if (
    !Array.isArray(request.paths) ||
    request.paths.length === 0 ||
    new Set(request.paths).size !== request.paths.length ||
    request.paths.some(
      (entry) =>
        typeof entry !== "string" ||
        entry.length === 0 ||
        entry.startsWith("-") ||
        entry.startsWith("/") ||
        entry.includes("\\") ||
        /[\u0000-\u001f\u007f]/u.test(entry) ||
        entry
          .split("/")
          .some((part) => part === "" || part === "." || part === ".."),
    )
  )
    throw Error("change_publication_paths_invalid");
  const workspace =
    request.workspaceId === undefined
      ? null
      : observeWorkspaceGitTarget(repository, request.workspaceId);
  const root =
    workspace?.directory ?? resolveVerifiedRepositoryRoot(repository);
  if (root === null) throw Error("verified_repository_root_required");
  const started = performance.now();
  const deadline = started + 30_000;
  const options = {
    configuration: "repository",
    ...(workspace && { gitDirectory: workspace.gitDirectory }),
  } as const;
  const rejected = (reason: string, rejectedPath?: string): ChangesResult =>
    Object.freeze({
      status: "blocked",
      reason,
      ...(rejectedPath !== undefined && { rejectedPath }),
      effectIssued: false,
      revisionIdentity: null,
    });
  let selected: readonly string[] | undefined;
  // 子（サブモジュール）は中身を読まず、所有する子のHEADをgitlinkとして登録する。
  let gitlinks: readonly GitlinkStage[] = [];
  if (stage) {
    try {
      const gitDirectory =
        workspace?.gitDirectory ??
        resolveRepositoryGitLayout(root).gitDirectory.realPath;
      const planned = planGitlinkStage(
        root,
        gitDirectory,
        workspace !== null,
        request.paths,
        options,
      );
      if ("rejected" in planned)
        return rejected("prepare_rejected", planned.rejected);
      gitlinks = planned.stages;
      const declared = new Set(
        [...(readWorkingDeclaration(root) ?? [])].map(
          ([, entry]) => entry.path,
        ),
      );
      const listed = listStagePaths(root, request.paths, deadline, options);
      const filtered = excludeGitlinkEntries(listed, gitlinks, declared);
      if ("rejected" in filtered)
        return rejected("prepare_rejected", filtered.rejected);
      if (
        inspect ||
        gitlinks.length > 0 ||
        filtered.files.length !== listed.length
      )
        selected = filtered.files;
      if (
        selected &&
        !request.paths.every(
          (candidate) =>
            selected?.some(
              (file) => file === candidate || file.startsWith(`${candidate}/`),
            ) ||
            [...declared, ...gitlinks.map(({ path }) => path)].some(
              (child) =>
                child === candidate || child.startsWith(`${candidate}/`),
            ),
        )
      )
        return rejected("prepare_rejected");
    } catch {
      return rejected("prepare_inspection_unavailable");
    }
  }
  if (stage && inspect && selected) {
    try {
      for (const file of selected) {
        if (performance.now() >= deadline)
          return rejected("prepare_inspection_unavailable");
        // ENOENTは追跡済みの削除。リンクや辿り直せないファイルは検査済みにしない。
        const bytes = readWorktreeFileBytes(root, file);
        if (bytes !== null && inspect.containsSecret(bytes))
          return rejected("prepare_secret_detected", file);
      }
    } catch {
      return rejected("prepare_inspection_unavailable");
    }
  }
  if (
    stage &&
    !stageFiltersAreSafe(root, request.paths, deadline, options, selected)
  )
    return Object.freeze({
      status: "blocked",
      reason: "prepare_external_filter_unavailable",
      effectIssued: false,
      revisionIdentity: null,
    });
  const timeout = stage ? Math.ceil(deadline - performance.now()) : 30_000;
  if (timeout <= 0)
    return Object.freeze({
      status: "blocked",
      reason: "prepare_external_filter_unavailable",
      effectIssued: false,
      revisionIdentity: null,
    });
  if (stage) workspace?.check();
  if (inspect && !inspect.authorize())
    return rejected("repository_action_not_authorized");
  const skipAdd = stage && selected !== undefined && selected.length === 0;
  const execution = skipAdd
    ? ({ status: 0, error: undefined, signal: null } as const)
    : executeGit(
        root,
        stage
          ? selected
            ? ["add", "--pathspec-from-file=-", "--pathspec-file-nul"]
            : ["add", "--", ...request.paths]
          : ["reset", "--quiet", "HEAD", "--", ...request.paths],
        {
          ...options,
          timeout,
          ...(selected && { input: Buffer.from(`${selected.join("\0")}\0`) }),
        },
      );
  // gitlinkは通常のファイルの追加が成功した後に登録し、Indexで確かめる。
  const gitlinksApplied =
    !stage ||
    gitlinks.length === 0 ||
    execution.status !== 0 ||
    applyGitlinkStage(root, gitlinks, options);
  let current = true;
  try {
    workspace?.check();
  } catch {
    current = false;
  }
  const unknown =
    !current || !!execution.error || !!execution.signal || !gitlinksApplied;
  const operation = stage ? "prepare" : "unprepare";
  return Object.freeze({
    status: unknown
      ? "unknown"
      : execution.status === 0
        ? "completed"
        : "blocked",
    reason: unknown
      ? "repository_effect_unknown"
      : `${operation}_${execution.status === 0 ? "completed" : "rejected"}`,
    effectIssued: true,
    revisionIdentity: null,
  });
}

/** Directory指定もGit自身のliteral Path選択でFile集合へ展開する。 */
function listStagePaths(
  root: string,
  paths: readonly string[],
  deadline: number,
  options: Parameters<typeof inspectGitExternalFilters>[1],
) {
  const timeout = Math.ceil(deadline - performance.now());
  if (timeout <= 0) throw Error("prepare_inspection_unavailable");
  const files = executeGit(
    root,
    [
      "ls-files",
      "--cached",
      "--others",
      "--exclude-standard",
      "-z",
      "--",
      ...paths,
    ],
    { ...options, timeout },
  );
  if (files.error || files.signal || files.status !== 0)
    throw Error("prepare_inspection_unavailable");
  const source = new TextDecoder("utf8", {
    fatal: true,
    ignoreBOM: true,
  }).decode(files.stdout);
  if (source !== "" && !source.endsWith("\0"))
    throw Error("prepare_inspection_unavailable");
  const selected = [...new Set(source.split("\0").filter(Boolean))];
  // 埋め込みリポジトリ（子を含む）は`sub/`で列挙される。区切りを除いた形で検査し、扱いは呼出し元が決める。
  validatePaths(
    selected.map((entry) => (entry.endsWith("/") ? entry.slice(0, -1) : entry)),
    "stage_filters",
  );
  return selected;
}

/** 同じ有効設定で、今回追加するPathに外部clean／processが適用されないことを確認する。 */
function stageFiltersAreSafe(
  root: string,
  paths: readonly string[],
  deadline: number,
  options: Parameters<typeof inspectGitExternalFilters>[1],
  inspected?: readonly string[],
): boolean {
  try {
    const filters = inspectGitExternalFilters(root, {
      ...options,
      timeout: Math.max(1, Math.ceil(deadline - performance.now())),
    });
    if (filters.error || filters.signal || performance.now() >= deadline)
      return false;
    if (filters.status === 1 && filters.stdout.byteLength === 0) return true;
    if (filters.status !== 0) return false;
    const decode = (bytes: Buffer) =>
      new TextDecoder("utf8", { fatal: true }).decode(bytes);
    const names = decode(filters.stdout);
    if (!names.endsWith("\0")) return false;
    const drivers = new Set<string>();
    for (const name of names.slice(0, -1).split("\0")) {
      const match = /^filter\.(.+)\.(?:clean|process)$/u.exec(name);
      if (!match?.[1]) return false;
      drivers.add(match[1]);
    }
    const selected =
      inspected ?? listStagePaths(root, paths, deadline, options);
    if (selected.length === 0) return performance.now() < deadline;
    const remaining = Math.ceil(deadline - performance.now());
    if (remaining <= 0) return false;
    const attributes = executeGit(
      root,
      ["check-attr", "-z", "--stdin", "filter"],
      {
        ...options,
        timeout: remaining,
        input: Buffer.from(`${selected.join("\0")}\0`),
      },
    );
    if (
      attributes.error ||
      attributes.signal ||
      attributes.status !== 0 ||
      performance.now() >= deadline
    )
      return false;
    const text = decode(attributes.stdout);
    if (!text.endsWith("\0")) return false;
    const fields = text.slice(0, -1).split("\0");
    if (fields.length !== selected.length * 3) return false;
    for (let index = 0; index < selected.length; index++) {
      const value = fields[index * 3 + 2];
      if (
        fields[index * 3] !== selected[index] ||
        fields[index * 3 + 1] !== "filter" ||
        value === undefined ||
        value.length === 0 ||
        drivers.has(value)
      )
        return false;
    }
    // 予約表示値と同名driverも一致なら拒否する。未設定と明示文字列を混同しない。
    return true;
  } catch {
    return false;
  }
}

/**
 * 指定WorktreeのIndexへ明示Pathだけを追加する。
 * @input inspect: 呼出し側の現在の認可と機密の検査（必須）。認可はIndexの変更の直前に確かめる。
 */
export function stagePaths(
  repository: Repository,
  request: PathsRequest,
  inspect: StageInspection,
): ChangesResult {
  return changePaths(repository, request, true, inspect);
}

/**
 * 指定Worktreeの明示PathだけをHEADのStage状態へ戻す。作業Fileは変更しない。
 * @input authorize: 呼出し側の現在の認可（必須）。Indexの変更の直前に確かめる。
 */
export function unstagePaths(
  repository: Repository,
  request: PathsRequest,
  authorize: () => boolean,
): ChangesResult {
  // 解除はIndexからPathを外すだけで新しい内容を取り込まないため、機密の検査は行わない。
  return changePaths(repository, request, false, {
    authorize,
    containsSecret: () => false,
  });
}

/**
 * Pathsを構造化値へ解析する。
 *
 * @responsibility Pathsの入力文法、解析結果、不正文法の拒否境界を所有する。
 * @trace ARCH-000002
 * @input result: SpawnSyncReturns<Buffer>、phase: string
 * @returns readonly string[]を返す。
 * @precondition 「result: SpawnSyncReturns<Buffer>、phase: string」がparsePathsの入力契約を満たす。
 * @postcondition parsePathsの責務を完了した結果だけを返す。
 * @effect N/A: parsePathsは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure parsePathsは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant parsePathsは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: parsePathsはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: parsePathsは共有非同期状態を持たない同期処理である。
 */
function parsePaths(
  result: SpawnSyncReturns<Buffer>,
  phase: string,
): readonly string[] {
  if (result.error !== undefined || result.status !== 0)
    throw new Error(`local_change_set_observation_failed:${phase}`);
  return Object.freeze(
    new TextDecoder("utf-8", { fatal: true })
      .decode(result.stdout)
      .split("\0")
      .filter(Boolean),
  );
}

/**
 * Comparison Baseの契約を検証する。
 *
 * @responsibility Comparison Baseの必須Property、拒否条件、検証結果の境界を所有する。
 * @trace ARCH-000002
 * @input value: unknown
 * @returns asserts value is stringを返す。
 * @precondition 「value: unknown」がvalidateComparisonBaseの入力契約を満たす。
 * @postcondition validateComparisonBaseの責務を完了した結果だけを返す。
 * @effect N/A: validateComparisonBaseは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure validateComparisonBaseは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant validateComparisonBaseは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: validateComparisonBaseはProcess内の同一Subsystemで完結する。
 * @security N/A: validateComparisonBaseはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: validateComparisonBaseは共有非同期状態を持たない同期処理である。
 */
function validateComparisonBase(value: unknown): asserts value is string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 1_024 ||
    /[\u0000-\u001f\u007f]/u.test(value) ||
    value.startsWith("-")
  )
    throw new Error("change_comparison_base_invalid");
}

/**
 * Pathsの契約を検証する。
 *
 * @responsibility Pathsの必須Property、拒否条件、検証結果の境界を所有する。
 * @trace ARCH-000002
 * @input paths: readonly string[]、phase: string
 * @returns N/A: validatePathsは戻り値を返さない。
 * @precondition 「paths: readonly string[]、phase: string」がvalidatePathsの入力契約を満たす。
 * @postcondition validatePathsの責務を完了して呼出し元へ制御を戻す。
 * @effect N/A: validatePathsは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure validatePathsは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant validatePathsは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: validatePathsはProcess内の同一Subsystemで完結する。
 * @security N/A: validatePathsはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: validatePathsは共有非同期状態を持たない同期処理である。
 */
function validatePaths(paths: readonly string[], phase: string): void {
  if (
    paths.some(
      (entry) =>
        entry.length === 0 ||
        entry.includes("\\") ||
        entry.startsWith("/") ||
        /^[A-Za-z]:/u.test(entry) ||
        entry
          .split("/")
          .some(
            (segment) => segment === "" || segment === "." || segment === "..",
          ),
    )
  )
    throw new Error(`local_change_set_observation_invalid:${phase}`);
}

/**
 * Sortedを重複のない順序へ正規化する。
 *
 * @responsibility Sortedの重複判定、順序規則、結果集合境界を所有する。
 * @trace ARCH-000002
 * @input groups: readonly (readonly string[])[]
 * @returns readonly string[]を返す。
 * @precondition 「groups: readonly (readonly string[])[]」がuniqueSortedの入力契約を満たす。
 * @postcondition uniqueSortedの責務を完了した結果だけを返す。
 * @effect N/A: uniqueSortedは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: uniqueSortedは独自の失敗分岐を所有しない。
 * @invariant uniqueSortedは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: uniqueSortedはProcess内の同一Subsystemで完結する。
 * @security N/A: uniqueSortedはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: uniqueSortedは共有非同期状態を持たない同期処理である。
 */
function uniqueSorted(
  groups: readonly (readonly string[])[],
): readonly string[] {
  return Object.freeze(
    [...new Set(groups.flat())].sort((left, right) =>
      left < right ? -1 : left > right ? 1 : 0,
    ),
  );
}

/**
 * 現在WorktreeのRevision間・Index・作業内容・未追跡の変更を読む。
 * @responsibility 固定Git実装に直結し、四観測のどれかが不明なら部分集合を返さない。
 * @trace ARCH-000002
 * @effect 検証済みRootで有界なGit読取りを行い、Index・HEADは変更しない。
 * @failure 入力不正、Process失敗、Path不正は例外。
 */
export function readWorkingChanges(
  capability: Repository,
  comparisonBase: unknown,
  workspace?: Readonly<{ workspaceId: string; expectedHead: string }>,
): WorkingChanges {
  validateComparisonBase(comparisonBase);
  if (workspace && !isCommitId(workspace.expectedHead))
    throw new Error("change_comparison_base_invalid");
  const pinned =
    workspace &&
    observeWorkspaceGitTarget(
      capability,
      workspace.workspaceId,
      workspace.expectedHead,
    );
  if (
    workspace &&
    (!isCommitId(comparisonBase) ||
      comparisonBase.length !== workspace.expectedHead.length)
  )
    throw new Error("change_comparison_base_invalid");
  const repositoryRoot =
    pinned?.directory ?? resolveVerifiedRepositoryRoot(capability);
  if (repositoryRoot === null)
    throw new Error("verified_repository_root_required");
  const runCommand = (args: readonly string[]) => {
    pinned?.check();
    const result = runGitReadCommand(repositoryRoot, args);
    pinned?.check();
    return result;
  };
  const observed = Object.freeze({
    revisionChanges: parsePaths(
      runCommand([
        "diff",
        "--no-ext-diff",
        "--no-textconv",
        "--name-only",
        "--no-renames",
        "-z",
        ...(workspace
          ? [comparisonBase, workspace.expectedHead, "--"]
          : [`${comparisonBase}...HEAD`]),
      ]),
      "revision_changes",
    ),
    preparedChanges: parsePaths(
      runCommand([
        "diff",
        "--no-ext-diff",
        "--no-textconv",
        "--cached",
        "--name-only",
        "--no-renames",
        "-z",
        workspace?.expectedHead ?? "HEAD",
      ]),
      "prepared_changes",
    ),
    workingChanges: parsePaths(
      runCommand([
        "diff",
        "--no-ext-diff",
        "--no-textconv",
        "--name-only",
        "--no-renames",
        "-z",
      ]),
      "working_changes",
    ),
    unregisteredPaths: parsePaths(
      runCommand(["ls-files", "--others", "--exclude-standard", "-z"]),
      "unregistered_paths",
    ),
  });
  validatePaths(observed.revisionChanges, "revision_changes");
  validatePaths(observed.preparedChanges, "prepared_changes");
  validatePaths(observed.workingChanges, "working_changes");
  validatePaths(observed.unregisteredPaths, "unregistered_paths");
  return Object.freeze({
    revisionChanges: uniqueSorted([observed.revisionChanges]),
    preparedChanges: uniqueSorted([observed.preparedChanges]),
    workingChanges: uniqueSorted([observed.workingChanges]),
    unregisteredPaths: uniqueSorted([observed.unregisteredPaths]),
    changedPaths: uniqueSorted([
      observed.revisionChanges,
      observed.preparedChanges,
      observed.workingChanges,
      observed.unregisteredPaths,
    ]),
    observationComplete: true,
    repositoryPathReported: false,
  });
}

/** 選択パスがその子を含むか。 */
function covers(selected: string, child: string) {
  return selected === child || child.startsWith(`${selected}/`);
}

/** Indexにあるgitlinkのパスと版（ステージ0）。 */
function indexedGitlinks(root: string, options: GitExecutionOptions) {
  return readGitlinks(root, ["ls-files", "--stage", "-z"], options);
}

/** 子の`.git`ファイルが、作業領域の所有する管理領域を指すか。指せばその管理領域。 */
function ownedAdmin(
  root: string,
  gitDirectory: string,
  linked: boolean,
  name: string,
  relativePath: string,
) {
  const child = childPath(root, relativePath);
  const file = path.join(child, ".git");
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 4096) return null;
  const match = /^gitdir: (.+?)\r?\n?$/u.exec(fs.readFileSync(file, "utf8"));
  if (!match?.[1]) return null;
  const expected = linked
    ? path.join(gitDirectory, controlName, ".git", "modules", name)
    : path.join(gitDirectory, "modules", name);
  const pointed = fs.realpathSync.native(path.resolve(child, match[1]));
  return pointed === expected ? { child, admin: expected } : null;
}

/** 子のディレクトリが存在しないか空か。 */
function emptyOrAbsent(directory: string) {
  try {
    const stat = fs.lstatSync(directory);
    return (
      stat.isDirectory() &&
      !stat.isSymbolicLink() &&
      fs.readdirSync(directory).length === 0
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return true;
    throw error;
  }
}

/**
 * 選択パスが含む子の処置を決める。宣言済みで所有する子はHEADを登録し、宣言から外れて空になった子はIndexから外す。
 * @trace ARCH-000009
 * @returns 処置の一覧。所有を確かめられない子があれば、そのパスを rejected に返す。観測できない場合は例外。
 */
function planGitlinkStage(
  root: string,
  gitDirectory: string,
  linked: boolean,
  paths: readonly string[],
  options: GitExecutionOptions,
):
  | Readonly<{ stages: readonly GitlinkStage[] }>
  | Readonly<{ rejected: string }> {
  const indexed = indexedGitlinks(root, options);
  if (!indexed) throw Error("prepare_inspection_unavailable");
  const declaration = readWorkingDeclaration(root);
  if (!declaration) {
    // 宣言を読めない場合は、選択が子（Indexのgitlink）か宣言自体を含むときだけ止める（R1）。
    if (
      paths.some(
        (selected) =>
          covers(selected, ".gitmodules") ||
          [...indexed.keys()].some(
            (child) => covers(selected, child) || covers(child, selected),
          ),
      )
    )
      throw Error("prepare_inspection_unavailable");
    return { stages: [] };
  }
  const stages: GitlinkStage[] = [];
  const declaredPaths = new Map(
    [...declaration].map(([name, entry]) => [entry.path, name] as const),
  );
  const candidates = new Set([...declaredPaths.keys(), ...indexed.keys()]);
  for (const relativePath of [...candidates].sort()) {
    if (!paths.some((selected) => covers(selected, relativePath))) continue;
    const name = declaredPaths.get(relativePath);
    if (name !== undefined) {
      if (emptyOrAbsent(path.join(root, relativePath))) {
        // 宣言だけで中身のない子（未展開）は、既存のgitlinkを変えない。
        continue;
      }
      const owned = ownedAdmin(root, gitDirectory, linked, name, relativePath);
      if (!owned) return { rejected: relativePath };
      const head = executeGit(
        owned.child,
        ["rev-parse", "--verify", "--quiet", "HEAD^{commit}"],
        { gitDirectory: owned.admin },
      );
      const objectId = head.stdout.toString("ascii").trim();
      if (
        head.error ||
        head.signal ||
        head.status !== 0 ||
        !/^[0-9a-f]{40}$/u.test(objectId)
      )
        return { rejected: relativePath };
      stages.push({ path: relativePath, action: "register", objectId });
      continue;
    }
    // 宣言から外れた子は、作業ツリーから外れている場合だけIndexから外す。
    if (!emptyOrAbsent(path.join(root, relativePath)))
      return { rejected: relativePath };
    stages.push({ path: relativePath, action: "remove" });
  }
  return { stages };
}

/** ステージのファイル一覧から、子と埋め込みリポジトリの項目を除く。宣言のない埋め込みリポジトリは拒否する。 */
function excludeGitlinkEntries(
  selected: readonly string[],
  stages: readonly GitlinkStage[],
  declared: ReadonlySet<string>,
) {
  const children = new Set([...stages.map(({ path }) => path), ...declared]);
  const files: string[] = [];
  for (const entry of selected) {
    const normalized = entry.endsWith("/") ? entry.slice(0, -1) : entry;
    if (children.has(normalized)) continue;
    // `ls-files --others` は埋め込みリポジトリを `sub/` で返す。宣言のないものは登録しない。
    if (entry.endsWith("/")) return { rejected: normalized };
    if ([...children].some((child) => entry.startsWith(`${child}/`))) continue;
    files.push(entry);
  }
  return { files };
}

/**
 * 処置をIndexへ反映し、`ls-files -s`でmodeと版を確かめる。
 * @trace ARCH-000009
 * @returns 反映を確かめた場合はtrue。発行の失敗・不一致はfalse。
 * @effect Indexへ書き込む。
 */
function applyGitlinkStage(
  root: string,
  stages: readonly GitlinkStage[],
  options: GitExecutionOptions,
) {
  for (const stage of stages) {
    const result = executeGit(
      root,
      stage.action === "register"
        ? [
            "update-index",
            "--add",
            "--cacheinfo",
            `160000,${stage.objectId},${stage.path}`,
          ]
        : ["update-index", "--force-remove", "--", stage.path],
      options,
    );
    if (result.error || result.signal || result.status !== 0) return false;
  }
  const after = indexedGitlinks(root, options);
  if (!after) return false;
  return stages.every((stage) =>
    stage.action === "register"
      ? after.get(stage.path) === stage.objectId
      : !after.has(stage.path),
  );
}
