/**
 * 専用WorktreeとBranchの作成・観測・明示終了を所有する。
 * @responsibility 専用WorktreeとBranchの作成・観測・明示終了を所有する。
 * @trace ARCH-000002
 * @trace ARCH-000009
 */
import type {
  WorktreeGitContext,
  WorktreeResult,
  WorktreeObservation,
  WorktreeTarget,
  WorktreeCreateRequest,
  WorktreeRemoveRequest,
} from "./types.ts";
import { executeGit } from "../git/execute.ts";
import {
  checkedBranchConfiguration,
  isBranchName,
  matchesBranchCommit,
  readDirectBranchOid,
} from "../git/read.ts";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
  deinitializeLocalSubmodules,
  expandLocalSubmodules,
  hasLocalSubmoduleCheckout,
  prepareLocalSubmodules,
} from "./submodule.ts";
import {
  observeVerifiedRepositoryLayout,
  observeExactRepositoryLayout,
  resolveVerifiedRepositoryRoot,
  type Repository,
} from "../repository/location.ts";
import {
  isEnoent,
  observeLinkedWorktreeRegistration,
  readLooseBranchOid,
  resolveRepositoryGitLayout,
  type EntitySnapshot,
  type RepositoryGitLayout,
  verifyEntitySnapshot,
  verifySnapshot,
} from "../repository/layout.ts";

/** Git worktree一覧から得た登録対象の内部表現。 */
type RecordEntry = {
  root: string;
  head: string | null;
  branch: string | null;
  locked: boolean;
  prunable: boolean;
  bare: boolean;
};

/** Workspace IDを専用Worktreeの固定パスとブランチへ写す。 @trace ARCH-000009 */
export function workspaceWorktreeTarget(workspaceId: string): WorktreeTarget {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(workspaceId))
    throw Error("worktree_id_invalid");
  return Object.freeze({
    relativePath: `.crdd/workspaces/${workspaceId}/worktree`,
    branch: `crdd/workspace/${workspaceId}`,
  });
}

/** 所属と実体を確かめたWorkspaceのGit管理先。差分比較を行う場合だけ指定HEADも保持する。 @trace ARCH-000009 */
export function observeWorkspaceGitTarget(
  repository: Repository,
  workspaceId: string,
  head?: string,
) {
  const owner = observeVerifiedRepositoryLayout(repository);
  const target = workspaceWorktreeTarget(workspaceId);
  if (owner?.layout.kind !== "normal_worktree")
    throw new Error("worktree_target_mismatch");
  const directory = path.join(owner.root, target.relativePath);
  const reference = `refs/heads/${target.branch}`;
  const tree = observeExactRepositoryLayout(directory);
  if (
    tree?.kind !== "linked_worktree" ||
    tree.root.realPath !== directory ||
    tree.commonDirectory.realPath !== owner.layout.commonDirectory.realPath ||
    tree.headReference !== reference
  )
    throw new Error("worktree_target_mismatch");
  const registered = observeLinkedWorktreeRegistration(tree);
  if (!registered) throw new Error("worktree_target_mismatch");
  const membership = [
    ...new Set([
      ...owner.layout.structuralGraph,
      ...tree.structuralGraph,
      registered,
    ]),
  ];
  const check = () => {
    for (const snapshot of membership) {
      if (snapshot.identity.type === "directory")
        verifyEntitySnapshot(snapshot);
      else verifySnapshot(snapshot);
    }
    if (head === undefined) return;
    const current =
      readLooseBranchOid(tree, reference) ??
      readDirectBranchOid(reference, (args) => {
        const result = executeGit(owner.root, args, {
          gitDirectory: owner.layout.gitDirectory.realPath,
        });
        if (result.error || result.signal)
          throw new Error("worktree_ref_unavailable");
        return {
          status: result.status,
          stdout: result.stdout.toString("utf8"),
          stderr: result.stderr.toString("utf8"),
        };
      });
    if (current !== head) throw new Error("worktree_target_mismatch");
  };
  check();
  return { directory, gitDirectory: tree.gitDirectory.realPath, check };
}

/** 同じ配置のDirectory実体かを、内容変更に依存せず照合する。 @trace ARCH-000009 */
function sameLayoutEntity(before: EntitySnapshot, after: EntitySnapshot) {
  return (
    before.realPath === after.realPath &&
    before.identity.dev === after.identity.dev &&
    before.identity.ino === after.identity.ino &&
    before.identity.birthtimeNs === after.identity.birthtimeNs
  );
}

/** 単件読取りの前後と各Git起動を同じ作業領域に結ぶ。 @trace ARCH-000009 */
function sameFileLayout(
  before: RepositoryGitLayout,
  after: RepositoryGitLayout,
) {
  return (
    before.kind === after.kind &&
    (["root", "gitDirectory", "commonDirectory"] as const).every((key) =>
      sameLayoutEntity(before[key], after[key]),
    )
  );
}

/**
 * 一要求のGit起動・一覧と固定配置を作る。
 * @responsibility 親Git設定の遮断、所属Root解決、Pathの限定。
 * @trace ARCH-000009
 * @input capability: 既存Root、targetInput: 上位確定の相対PathとBranch。
 * @returns 寿命が一要求に閉じる技術操作。
 * @precondition 認可と非使用の調停は上位が所有する。
 * @postcondition 所属Rootの固定Pathだけが操作候補となる。
 * @effect 期限付きのGit読取りのみ。
 * @failure 不正・別Root・外部filter・観測不能はthrow。
 * @invariant 新台帳・独自Lockなし。
 * @boundary ローカルGit子Process。
 * @security hook・親Git環境・lazy fetchを無効にする。
 * @concurrency 非協調Host変更の原子性は保証しない。
 */
export function createWorktreeGitContext(
  capability: Repository,
  targetInput?: WorktreeTarget,
  purpose:
    | "operation"
    | "commit"
    | "merge"
    | "create"
    | "file-read"
    | "selection-read"
    | "target-read" = "operation",
  checkedConfiguration: EntitySnapshot | null = null,
): WorktreeGitContext {
  const selectedCommit = purpose === "commit";
  const selectionRead = purpose === "selection-read";
  const fileRead = purpose === "file-read";
  const targetedFileRead = fileRead && targetInput !== undefined;
  const targetRead = purpose === "target-read";
  if (
    targetInput &&
    (typeof targetInput.relativePath !== "string" ||
      !targetInput.relativePath ||
      targetInput.relativePath
        .split("/")
        .some(
          (segment) =>
            !segment ||
            segment === "." ||
            segment === ".." ||
            segment.toLowerCase() === ".git" ||
            /[\\:\x00-\x1f\x7f*?\[\]]/u.test(segment) ||
            /[. ]$/u.test(segment),
        ) ||
      typeof targetInput.branch !== "string" ||
      !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/u.test(targetInput.branch) ||
      (targetRead && !isBranchName(targetInput.branch)))
  )
    throw new Error("worktree_target_invalid");
  const observed = observeVerifiedRepositoryLayout(capability);
  if (observed === null) throw new Error("worktree_repository_invalid");
  const { root, layout } = observed;
  const normalMerge =
    purpose === "merge" &&
    !targetInput &&
    checkedConfiguration === null &&
    layout.kind === "normal_worktree" &&
    layout.commonDirectory === layout.gitDirectory;
  const deadline = performance.now() + 30_000;
  let commandRoot = root;
  let reuseNormalMergeLayout = false;
  let fileTarget: {
    directory: string;
    layout: RepositoryGitLayout;
    registration: EntitySnapshot;
  } | null = null;
  const verifyFileRegistration = (registration: EntitySnapshot) => {
    try {
      verifySnapshot(registration);
    } catch {
      throw new Error("worktree_repository_invalid");
    }
  };
  const mergeDirectory = () => {
    const gitDirectory = layout.gitDirectory.realPath;
    const requireAbsent = (file: string) => {
      try {
        fs.lstatSync(file);
      } catch (error) {
        if (isEnoent(error)) return;
        throw error;
      }
      throw new Error("worktree_repository_invalid");
    };
    try {
      for (const snapshot of layout.structuralGraph) {
        if (snapshot.identity.type === "directory")
          verifyEntitySnapshot(snapshot);
        else verifySnapshot(snapshot);
      }
      requireAbsent(path.join(gitDirectory, "commondir"));
      if (layout.excludeSnapshot) verifySnapshot(layout.excludeSnapshot);
      else if (layout.infoDirectory)
        requireAbsent(path.join(layout.infoDirectory.realPath, "exclude"));
      else requireAbsent(path.join(gitDirectory, "info"));
      return gitDirectory;
    } catch {
      // 従来から観測不能・不正な配置として失敗する場合は、その理由を維持する。
      resolveRepositoryGitLayout(root);
      throw new Error("worktree_repository_invalid");
    }
  };
  const run = (
    at: string,
    args: readonly string[],
    {
      reuseMergeLayout,
      ...options
    }: NonNullable<Parameters<WorktreeGitContext["run"]>[2]> = {},
    observedOwner?: RepositoryGitLayout,
  ) => {
    const timeout = selectionRead
      ? 30_000
      : Math.ceil(deadline - performance.now());
    if (timeout <= 0) throw new Error("worktree_deadline_exceeded");
    const atMergeRoot = normalMerge && pathKey(at) === pathKey(root);
    const pinned = atMergeRoot && reuseNormalMergeLayout;
    let gitDirectory =
      pinned && reuseMergeLayout ? mergeDirectory() : undefined;
    if (!gitDirectory) {
      const currentLayout = observedOwner ?? resolveRepositoryGitLayout(at);
      if (fileTarget) {
        if (pathKey(at) === pathKey(fileTarget.directory)) {
          if (!sameFileLayout(fileTarget.layout, currentLayout))
            throw new Error("worktree_repository_invalid");
          verifyFileRegistration(fileTarget.registration);
        } else if (
          pathKey(at) === pathKey(root) &&
          !sameFileLayout(layout, currentLayout)
        )
          throw new Error("worktree_repository_invalid");
      }
      // 準備の最初の一覧から、同じ通常Root・管理領域にだけ接続する。
      if (
        atMergeRoot &&
        (currentLayout.kind !== "normal_worktree" ||
          currentLayout.commonDirectory !== currentLayout.gitDirectory ||
          !(["root", "gitDirectory"] as const).every((key) =>
            sameLayoutEntity(layout[key], currentLayout[key]),
          ))
      )
        throw new Error("worktree_repository_invalid");
      gitDirectory = pinned
        ? mergeDirectory()
        : currentLayout.gitDirectory.realPath;
    }
    const raw = executeGit(at, args, {
      ...options,
      gitDirectory,
      timeout,
    });
    if (raw.error || raw.signal)
      throw new Error("worktree_git_outcome_unknown");
    const result = {
      ...raw,
      stdout: raw.stdout.toString("utf8"),
      stderr: raw.stderr.toString("utf8"),
    };
    return result;
  };
  const list = () => {
    const result = run(commandRoot, ["worktree", "list", "--porcelain", "-z"]);
    if (result.status !== 0) throw new Error("worktree_list_unavailable");
    const entries: RecordEntry[] = [];
    let entry: RecordEntry | null = null;
    for (const field of result.stdout.split("\0")) {
      if (field === "") {
        if (entry) entries.push(entry);
        entry = null;
        continue;
      }
      const separator = field.indexOf(" ");
      const key = separator < 0 ? field : field.slice(0, separator);
      const value = separator < 0 ? "" : field.slice(separator + 1);
      if (key === "worktree") {
        if (entry || !path.isAbsolute(value))
          throw new Error("worktree_list_invalid");
        entry = {
          root: path.resolve(value),
          head: null,
          branch: null,
          locked: false,
          prunable: false,
          bare: false,
        };
      } else if (!entry) throw new Error("worktree_list_invalid");
      else if (key === "HEAD" && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u.test(value))
        entry.head = /^0+$/u.test(value) ? null : value;
      else if (key === "branch" && value.startsWith("refs/heads/"))
        entry.branch = value.slice(11);
      else if (key === "locked") entry.locked = true;
      else if (key === "prunable") entry.prunable = true;
      else if (key === "bare") entry.bare = true;
      else if (key !== "detached") throw new Error("worktree_list_invalid");
    }
    if (
      entry ||
      entries.length === 0 ||
      new Set(entries.map((item) => pathKey(item.root))).size !== entries.length
    )
      throw new Error("worktree_list_invalid");
    return entries;
  };
  const initialEntries = list();
  const primary = initialEntries[0];
  if (!primary || primary.bare) throw new Error("worktree_owner_invalid");
  const sameRootMerge = normalMerge && pathKey(primary.root) === pathKey(root);
  const owner = sameRootMerge
    ? layout
    : resolveRepositoryGitLayout(primary.root, checkedConfiguration !== null);
  if (
    pathKey(owner.commonDirectory.realPath) !==
      pathKey(layout.commonDirectory.realPath) ||
    owner.kind === "linked_worktree"
  )
    throw new Error("worktree_owner_invalid");
  commandRoot = owner.root.realPath;
  const relativePath =
    targetInput?.relativePath ??
    (path.relative(owner.root.realPath, root).split(path.sep).join("/") || ".");
  const target = path.join(owner.root.realPath, ...relativePath.split("/"));
  if (targetedFileRead) {
    if (
      pathKey(root) !== pathKey(commandRoot) ||
      !sameFileLayout(layout, owner) ||
      !initialEntries.some(
        (entry) => pathKey(entry.root) === pathKey(target),
      ) ||
      !safeDirectoryPath(commandRoot, target)
    )
      throw new Error("worktree_target_mismatch");
    const targetLayout = observeExactRepositoryLayout(target);
    if (
      targetLayout?.kind !== "linked_worktree" ||
      !sameLayoutEntity(owner.commonDirectory, targetLayout.commonDirectory)
    )
      throw new Error("worktree_target_mismatch");
    const registration = observeLinkedWorktreeRegistration(targetLayout);
    if (!registration) throw new Error("worktree_target_mismatch");
    fileTarget = { directory: target, layout: targetLayout, registration };
  }
  if (
    !targetRead &&
    !(sameRootMerge && owner.plainConfig) &&
    (!checkedConfiguration ||
      !isDeepStrictEqual(checkedConfiguration, owner.configSnapshot))
  ) {
    const filters = run(fileTarget?.directory ?? root, [
      "config",
      "--includes",
      "--null",
      "--name-only",
      "--get-regexp",
      purpose === "merge"
        ? "^(filter\\..*\\.(clean|smudge|process)|merge\\..*\\.driver)$"
        : "^filter\\..*\\.(clean|smudge|process)$",
    ]);
    if (filters.status !== 1 || filters.stdout !== "") {
      if (
        purpose === "merge" &&
        filters.status === 0 &&
        filters.stderr === "" &&
        filters.stdout.endsWith("\0") &&
        filters.stdout
          .slice(0, -1)
          .split("\0")
          .every((key) => /^merge\..*\.driver$/u.test(key))
      )
        throw new Error("commit_merge_driver_unsupported");
      throw new Error("worktree_external_filter_unsupported");
    }
  }
  const current = (
    !sameRootMerge && (purpose === "operation" || purpose === "merge")
      ? list()
      : initialEntries
  ).find(
    (entry) => pathKey(entry.root) === pathKey(fileTarget?.directory ?? root),
  );
  if (!current) throw new Error("worktree_target_mismatch");
  const branch = targetInput?.branch ?? current.branch ?? "";
  if (
    !selectionRead &&
    !targetRead &&
    branch &&
    !(sameRootMerge && isBranchName(branch)) &&
    run(commandRoot, ["check-ref-format", `refs/heads/${branch}`]).status !== 0
  )
    throw new Error("worktree_branch_invalid");
  const requireDirectBranch = () => {
    const symbolic = run(commandRoot, [
      "symbolic-ref",
      "--quiet",
      `refs/heads/${branch}`,
    ]);
    if (branch && (symbolic.status !== 1 || symbolic.stdout !== ""))
      throw new Error("worktree_branch_not_direct");
  };
  const inspect = (
    phase?: "before-create" | "after-create" | "discard-changes",
    requireExclusiveBranch = false,
  ): WorktreeObservation => {
    const entries =
      targetRead || phase === "before-create" ? initialEntries : list();
    if (
      requireExclusiveBranch &&
      entries.some(
        (entry) =>
          entry.branch === branch && pathKey(entry.root) !== pathKey(target),
      )
    )
      throw new Error("worktree_branch_in_use");
    // 選択Commitでは準備中の二度目の一覧を省き、処置前後の新しい一覧で受付Rootも確認する。
    if (
      selectedCommit &&
      !entries.some((entry) => pathKey(entry.root) === pathKey(root))
    )
      throw new Error("worktree_target_mismatch");
    const registered = entries.find(
      (entry) => pathKey(entry.root) === pathKey(target),
    );
    const freshOwner = resolveRepositoryGitLayout(owner.root.realPath);
    if (
      freshOwner.root.identity.dev !== owner.root.identity.dev ||
      freshOwner.root.identity.ino !== owner.root.identity.ino ||
      freshOwner.root.identity.birthtimeNs !==
        owner.root.identity.birthtimeNs ||
      freshOwner.commonDirectory.identity.dev !==
        owner.commonDirectory.identity.dev ||
      freshOwner.commonDirectory.identity.ino !==
        owner.commonDirectory.identity.ino ||
      freshOwner.commonDirectory.identity.birthtimeNs !==
        owner.commonDirectory.identity.birthtimeNs
    )
      throw new Error("worktree_repository_invalid");
    if (
      !targetInput &&
      !fileRead &&
      resolveVerifiedRepositoryRoot(capability) !== root
    )
      throw new Error("worktree_repository_invalid");
    const present = targetInput
      ? safeDirectoryPath(owner.root.realPath, target)
      : true;
    const targetReadLayout =
      targetRead && present && registered?.branch === branch
        ? resolveRepositoryGitLayout(target)
        : null;
    let branchHead: string | null = null;
    let branchExists = false;
    if (phase === "before-create") {
      if (!registered && !present) {
        const ignored = run(commandRoot, [
          "check-ignore",
          "--quiet",
          "--no-index",
          "--",
          relativePath,
        ]);
        if (ignored.status !== 0) throw Error("worktree_runtime_not_ignored");
      }
      // OIDや参照種別は不要。参照先が欠けた間接Refも同名衝突に含める。
      const ref = run(commandRoot, [
        "show-ref",
        "--exists",
        `refs/heads/${branch}`,
      ]);
      if (ref.status === 0 && ref.stdout === "" && ref.stderr === "")
        branchExists = true;
      else if (ref.status !== 2 || ref.stdout !== "")
        throw Error("worktree_ref_unavailable");
    } else if (phase === "after-create") {
      // ここで返すBranchとHEADは同じ登録行から取得し、別のRef読取りは行わない。
      branchHead = registered?.branch === branch ? registered.head : null;
    } else if (selectionRead || fileRead || targetRead || selectedCommit) {
      if (branch) {
        const reference = `refs/heads/${branch}`;
        if (
          targetReadLayout?.kind === "linked_worktree" &&
          sameLayoutEntity(
            freshOwner.commonDirectory,
            targetReadLayout.commonDirectory,
          ) &&
          targetReadLayout.headReference === reference &&
          observeLinkedWorktreeRegistration(targetReadLayout)
        )
          branchHead = readLooseBranchOid(targetReadLayout, reference);
        branchHead ??= readDirectBranchOid(
          `refs/heads/${branch}`,
          (args) =>
            run(
              commandRoot,
              args,
              undefined,
              fileRead ? freshOwner : undefined,
            ),
          fileRead ? "commit" : undefined,
        );
        // 未解決の間接Refは一覧から省かれるため、不存在とみなす前に照合する。
        if ((targetRead || fileRead || selectedCommit) && branchHead === null)
          requireDirectBranch();
      }
    } else {
      requireDirectBranch();
      const ref = run(commandRoot, [
        "rev-parse",
        "--verify",
        "--quiet",
        `refs/heads/${branch}`,
      ]);
      if (
        ref.status === 0 &&
        /^(?:[0-9a-f]{40}|[0-9a-f]{64})\r?\n$/u.test(ref.stdout)
      )
        branchHead = ref.stdout.trim();
      else if (branch && (ref.status !== 1 || ref.stdout !== ""))
        throw new Error("worktree_ref_unavailable");
    }
    if (registered && (registered.branch ?? "") !== branch)
      throw new Error("worktree_target_mismatch");
    if (
      entries.some(
        (entry) =>
          branch !== "" &&
          entry.branch === branch &&
          pathKey(entry.root) !== pathKey(target),
      )
    )
      throw new Error("worktree_branch_in_use");
    if (branchExists) throw Error("worktree_target_exists");
    let dirty: boolean | null = null;
    if (present && registered) {
      const targetLayout =
        targetReadLayout ??
        (fileTarget
          ? observeExactRepositoryLayout(target)
          : fileRead
            ? observeVerifiedRepositoryLayout(capability)?.layout
            : resolveRepositoryGitLayout(target));
      if (
        !targetLayout ||
        (fileRead &&
          (!sameFileLayout(fileTarget?.layout ?? layout, targetLayout) ||
            !sameLayoutEntity(
              freshOwner.commonDirectory,
              targetLayout.commonDirectory,
            )))
      )
        throw new Error("worktree_repository_invalid");
      if (targetReadLayout) verifySnapshot(targetReadLayout.headSnapshot);
      if (fileTarget) verifyFileRegistration(fileTarget.registration);
      if (
        pathKey(targetLayout.commonDirectory.realPath) !==
        pathKey(owner.commonDirectory.realPath)
      )
        throw new Error("worktree_target_mismatch");
      if (
        !selectionRead &&
        !fileRead &&
        !targetRead &&
        !selectedCommit &&
        phase !== "after-create" &&
        phase !== "discard-changes"
      ) {
        const result = run(target, [
          "status",
          "--porcelain=v1",
          "-z",
          "--untracked-files=all",
          "--ignored=matching",
        ]);
        if (result.status !== 0) throw new Error("worktree_status_unavailable");
        dirty = result.stdout.length > 0;
      }
    }
    return {
      registered: !!registered,
      directoryPresent: present,
      branchHead,
      head: registered?.head ?? null,
      locked: registered?.locked ?? false,
      prunable: registered?.prunable ?? false,
      dirty,
    };
  };
  // 準備完了後、登録された主Root自身を使うMergeに限り再利用する。
  reuseNormalMergeLayout = sameRootMerge;
  return {
    root: commandRoot,
    owner: owner.root.realPath,
    target,
    relativePath,
    branch,
    run,
    inspect,
    ...(reuseNormalMergeLayout ? { mergeDirectory } : {}),
  };
}

/**
 * OSのPath比較規則へ正規化する。
 * @responsibility Git表示とFilesystem Pathの照合。
 * @trace ARCH-000009
 * @input value: 絶対Path。
 * @returns 比較用文字列。
 * @precondition Pathは実体検証と併用する。
 * @postcondition 表記差だけを吸収する。
 * @effect N/A: 局所計算。
 * @failure N/A: 独自失敗なし。
 * @invariant 文字列比較を実体保証にしない。
 * @boundary N/A: 同一Process。
 * @security 操作許可を発行しない。
 * @concurrency N/A: 共有状態なし。
 */
function pathKey(value: string) {
  const normalized = path.resolve(value);
  return process.platform === "win32" ? normalized.toLowerCase() : normalized;
}

/**
 * 所属Rootから対象までのDirectoryを非追従で検証する。
 * @responsibility 不存在と観測不能、祖先linkを区別する。
 * @trace ARCH-000009
 * @input root: 検証済みRoot、target: 固定子Path。
 * @returns 全Directoryが存在する場合true。
 * @precondition targetはroot配下。
 * @postcondition link・非Directoryは拒否。
 * @effect Filesystem読取り。
 * @failure ENOENT以外は上位へ保持。
 * @invariant 他Rootを操作しない。
 * @boundary ローカルFilesystem。
 * @security symlink／junction経由の削除を防ぐ。
 * @concurrency 非協調差替えの原子性は保証しない。
 */
function safeDirectoryPath(root: string, target: string) {
  const relative = path.relative(root, target);
  if (relative.startsWith("..") || path.isAbsolute(relative))
    throw new Error("worktree_path_invalid");
  let cursor = root;
  for (const segment of relative.split(path.sep)) {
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
      pathKey(fs.realpathSync.native(cursor)) !== pathKey(cursor)
    )
      throw new Error("worktree_path_invalid");
  }
  return true;
}

/**
 * 展開済み・観測不能のsubmoduleと入れ子Gitを含む削除を拒否する。
 * @responsibility force削除を専用作業Treeだけへ限定する。
 * @trace ARCH-000009
 * @input context: 一要求の固定対象。
 * @returns N/A: 検証のみ。
 * @precondition 登録と実体は検証済み。
 * @postcondition gitlinkのPathは不存在または空、入れ子Gitなし。
 * @effect Filesystem／Git読取り。
 * @failure 不明は拒否。
 * @invariant 入れ子Repositoryを再帰削除しない。
 * @boundary 専用Worktree。
 * @security linkは追従しない。
 * @concurrency 上位の利用調停が必要。
 */
function rejectNestedRepositories(ctx: WorktreeGitContext) {
  const tracked = ctx.run(ctx.target, ["ls-files", "--stage", "-z"]);
  if (
    tracked.status !== 0 ||
    tracked.stderr !== "" ||
    (tracked.stdout !== "" && !tracked.stdout.endsWith("\0"))
  )
    throw new Error("worktree_nested_repository_unsupported");
  const gitlinks = tracked.stdout
    .split("\0")
    .filter((line) => line.startsWith("160000 "));
  for (const entry of gitlinks) {
    const tab = entry.indexOf("\t");
    const segments = entry.slice(tab + 1).split("/");
    if (
      tab < 0 ||
      !/^160000 (?:[0-9a-f]{40}|[0-9a-f]{64}) 0$/u.test(entry.slice(0, tab)) ||
      segments.some(
        (part) =>
          !part ||
          part === "." ||
          part === ".." ||
          part.toLowerCase() === ".git" ||
          /[\\:\u0000-\u001f\u007f]/u.test(part) ||
          /[. ]$/u.test(part),
      )
    )
      throw Error("worktree_nested_repository_unsupported");
    const target = path.join(ctx.target, ...segments);
    if (
      safeDirectoryPath(ctx.target, target) &&
      fs.readdirSync(target).length > 0
    )
      throw Error("worktree_nested_repository_unsupported");
  }
  const directories = [ctx.target];
  while (directories.length) {
    const current = directories.pop();
    if (!current) break;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.name.toLowerCase() === ".git") {
        if (current !== ctx.target)
          throw new Error("worktree_nested_repository_unsupported");
        continue;
      }
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) directories.push(path.join(current, entry.name));
    }
  }
}

/**
 * 一操作を実行し、失敗後も同対象と確定済み段階を返す。
 * @responsibility 全return／throwの部分Effect保持。
 * @trace ARCH-000009
 * @input Root、ID、期待Commitと操作。
 * @returns 非秘密のWorktreeResult。
 * @precondition 呼出し元が認可・利用調停を維持する。
 * @postcondition unknownを不存在へ変換しない。
 * @effect 渡された固定操作のGit／Filesystem更新。
 * @failure 生stderrやHost Pathを公開せず一次分類を保持。
 * @invariant 自動Rollback・別対象retryなし。
 * @boundary Packageと技術操作。
 * @security 入力値はAuthorityではない。
 * @concurrency 同期処理、一要求内の30秒枠。
 */
function operate(
  capability: Repository,
  targetInput: WorktreeTarget | undefined,
  expectedCommit: string | null,
  action: (
    ctx: WorktreeGitContext,
    result: {
      effectIssued: boolean;
      worktreeRemoved: boolean | null;
      branchRemoved: boolean | null;
      parentDirectoryRetained: boolean | null;
    },
  ) => WorktreeObservation,
  purpose: "operation" | "create" | "target-read" = "operation",
  observedBase?: WorktreeCreateRequest["observedBase"],
): WorktreeResult {
  let ctx: WorktreeGitContext | null = null;
  const progress = {
    effectIssued: false,
    worktreeRemoved: null as boolean | null,
    branchRemoved: null as boolean | null,
    parentDirectoryRetained: null as boolean | null,
  };
  try {
    if (
      expectedCommit !== null &&
      !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u.test(expectedCommit)
    )
      throw new Error("worktree_commit_invalid");
    ctx = createWorktreeGitContext(
      capability,
      targetInput,
      purpose,
      purpose === "create" && expectedCommit !== null
        ? checkedBranchConfiguration(observedBase, capability, expectedCommit)
        : null,
    );
    const observation = action(ctx, progress);
    return {
      status: "completed",
      reason: "worktree_operation_completed",
      relativePath: ctx.relativePath,
      branch: ctx.branch,
      expectedCommit,
      ...progress,
      observation,
    };
  } catch (error) {
    const reason =
      error instanceof Error && /^worktree_[a-z_]+$/u.test(error.message)
        ? error.message
        : "worktree_observation_or_effect_failed";
    return {
      status: "blocked",
      reason,
      relativePath: ctx?.relativePath ?? null,
      branch: ctx?.branch ?? null,
      expectedCommit,
      ...progress,
      observation: null,
    };
  }
}

/**
 * 固定Commitから専用Branch／Worktreeを作る。
 * @responsibility 衝突拒否、共有dirty非継承、作成後照合。
 * @trace ARCH-000009
 * @input 検証済みRoot、相対Path・Branch・full baseCommit。
 * @returns 作成結果又は同対象の部分失敗。
 * @precondition 上位が作成許可を確認する。
 * @postcondition HEAD・Branch・登録・実体を照合する。作成直後の変更有無は観測しない。
 * @effect 固定Directory、専用BranchとGit登録を作成。
 * @failure 衝突・外部filter・不明は停止。部分生成を消さない。
 * @invariant 元Tree／Branchをresetしない。
 * @boundary ローカルGitとRepository-local領域。
 * @security fixed Path／Baseのみ。
 * @concurrency Git標準排他を使用する。
 */
export function createWorktree(
  capability: Repository,
  request: WorktreeCreateRequest,
) {
  return operate(
    capability,
    request,
    request.baseCommit,
    (ctx, progress) => {
      const before = ctx.inspect("before-create");
      if (before.registered || before.directoryPresent || before.branchHead)
        throw new Error("worktree_target_exists");
      if (request.observedBase !== undefined) {
        if (
          !matchesBranchCommit(
            request.observedBase,
            capability,
            request.baseCommit,
          )
        )
          throw Error("worktree_commit_invalid");
      } else {
        const base = ctx.run(ctx.root, [
          "rev-parse",
          "--verify",
          `${request.baseCommit}^{commit}`,
        ]);
        if (base.status !== 0 || base.stdout.trim() !== request.baseCommit)
          throw Error("worktree_commit_invalid");
      }
      const submodules = request.expandLocalSubmodules
        ? prepareLocalSubmodules(
            capability,
            ctx.owner,
            request.baseCommit,
            request.isCurrent,
          )
        : null;
      const parent = path.dirname(ctx.target);
      safeDirectoryPath(ctx.owner, parent);
      const beforeEffect = () => {
        if (request.isCurrent && !request.isCurrent())
          throw Error("worktree_create_unconfirmed");
        progress.effectIssued = true;
      };
      // 上位指定の相対Pathの祖先を一階層ずつ検証する。
      let cursor = ctx.owner;
      for (const segment of path
        .relative(ctx.owner, parent)
        .split(path.sep)
        .slice(0, -1)) {
        cursor = path.join(cursor, segment);
        if (!safeDirectoryPath(ctx.owner, cursor)) {
          beforeEffect();
          fs.mkdirSync(cursor);
        }
        safeDirectoryPath(ctx.owner, cursor);
      }
      if (!safeDirectoryPath(ctx.owner, parent)) {
        beforeEffect();
        fs.mkdirSync(parent);
      }
      if (!safeDirectoryPath(ctx.owner, parent))
        throw new Error("worktree_path_invalid");
      beforeEffect();
      const added = ctx.run(ctx.owner, [
        "-c",
        "submodule.recurse=false",
        "worktree",
        "add",
        "--no-track",
        "-b",
        ctx.branch,
        "--",
        ctx.target,
        request.baseCommit,
      ]);
      if (added.status !== 0) throw new Error("worktree_create_failed");
      const after = ctx.inspect("after-create");
      if (
        !after.registered ||
        !after.directoryPresent ||
        after.head !== request.baseCommit ||
        after.branchHead !== request.baseCommit
      )
        throw new Error("worktree_create_unconfirmed");
      if (submodules) {
        expandLocalSubmodules(ctx.target, submodules, request.isCurrent);
        const confirmed = ctx.inspect("after-create");
        if (
          !confirmed.registered ||
          !confirmed.directoryPresent ||
          confirmed.head !== request.baseCommit ||
          confirmed.branchHead !== request.baseCommit
        )
          throw Error("worktree_create_unconfirmed");
        return confirmed;
      }
      return after;
    },
    "create",
    request.observedBase,
  );
}

/**
 * 同じ対象の登録・実体・Branchを観測し、必要なときだけdirtyを取得する。
 * @responsibility 作成／削除途中を通常の観測で再発見する。
 * @trace ARCH-000009
 * @input 検証済みRoot、任意の技術対象、観測範囲（既定は変更状況も含む）。
 * @returns 独立観測又はblocked。
 * @precondition 上位が閲覧許可を確認する。
 * @postcondition 不明を不存在へ補完しない。
 * @effect 期限付きのGit読取りとFilesystemの読取りのみ。
 * @failure 対象不一致・観測不能は停止。
 * @invariant Worktree／Branch更新0。target観測ではdirtyは未観測のnullを返す。
 * @boundary ローカル実Git。
 * @security Host Path／生stderr非公開。
 * @concurrency 結果は現在観測であり将来状態の予約ではない。
 */
export function getWorktree(
  capability: Repository,
  targetInput?: WorktreeTarget,
  observation: "working-changes" | "target" = "working-changes",
): WorktreeResult {
  return operate(
    capability,
    targetInput,
    null,
    (ctx) => ctx.inspect(),
    observation === "target" ? "target-read" : "operation",
  );
}

/**
 * 明示終了した専用WorktreeとBranchを順に削除する。
 * @responsibility exact期待HEAD、破棄範囲と段階別不存在確認。
 * @trace ARCH-000009
 * @input 検証済みRoot、相対Path・Branch、期待HEAD、discardChanges（既定false）。
 * @returns 部分削除も同対象で返す。
 * @precondition 上位が採否・成果保全・非使用を処置期間中保証する。
 * @postcondition completedでは登録／Worktree／専用Ref不存在。
 * @effect 対象Worktreeと指定Branch Refだけを削除。
 * @failure dirty未許可・lock・別HEAD・入れ子Git・不明は停止。
 * @invariant Mainと指定外のWorktree／Branchは削除しない。
 * @boundary 標準Gitのworktree removeと期待値付きupdate-ref。
 * @security forceは明示破棄時一指定のみ。lock突破なし。
 * @concurrency Git Ref期待値比較と上位利用調停を併用する。
 */
export function removeWorktree(
  capability: Repository,
  request: WorktreeRemoveRequest,
) {
  return operate(capability, request, request.expectedHead, (ctx, progress) => {
    if (pathKey(ctx.target) === pathKey(ctx.owner))
      throw new Error("worktree_main_not_removable");
    const beforeEffect = () => {
      if (request.isCurrent && !request.isCurrent())
        throw Error("worktree_remove_unconfirmed");
      progress.effectIssued = true;
    };
    // 明示破棄ではdirtyの有無を判定に使わない。登録・HEAD・実体の照合は行う。
    const inspect = () =>
      ctx.inspect(
        request.discardChanges === true ? "discard-changes" : undefined,
        true,
      );
    let state = inspect();
    if (state.branchHead !== null && state.branchHead !== request.expectedHead)
      throw new Error("worktree_head_changed");
    if (state.registered !== state.directoryPresent || state.prunable)
      throw new Error("worktree_target_mismatch");
    if (state.locked) throw new Error("worktree_locked");
    if (state.registered) {
      if (
        state.head !== request.expectedHead ||
        state.branchHead !== request.expectedHead
      )
        throw new Error("worktree_head_changed");
      if (state.dirty !== false && request.discardChanges !== true)
        throw new Error("worktree_changes_not_discarded");
      // 処置直前にもGit登録・HEADと実体を再観測する。
      state = inspect();
      if (
        state.head !== request.expectedHead ||
        state.branchHead !== request.expectedHead ||
        state.locked ||
        state.prunable ||
        !state.registered ||
        !state.directoryPresent
      )
        throw new Error("worktree_target_changed");
      if (state.dirty !== false && request.discardChanges !== true)
        throw new Error("worktree_changes_not_discarded");
      // gitlinkがIndexから消えていても、forceで管理情報を巻き込まない。
      const admin = resolveRepositoryGitLayout(ctx.target).gitDirectory
        .realPath;
      if (hasLocalSubmoduleCheckout(admin)) {
        if (request.discardChanges !== true)
          throw Error("worktree_changes_not_discarded");
        deinitializeLocalSubmodules(
          ctx.target,
          request.expectedHead,
          () => {
            progress.effectIssued = true;
          },
          request.isCurrent,
        );
      }
      try {
        fs.lstatSync(path.join(admin, "modules"));
        throw Error("worktree_nested_repository_unsupported");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
      rejectNestedRepositories(ctx);
      beforeEffect();
      const removed = ctx.run(ctx.owner, [
        "worktree",
        "remove",
        ...(request.discardChanges === true ? ["--force"] : []),
        "--",
        ctx.target,
      ]);
      if (removed.status !== 0) throw new Error("worktree_remove_failed");
    }
    state = ctx.inspect(undefined, true);
    if (state.registered || state.directoryPresent)
      throw new Error("worktree_remove_unconfirmed");
    progress.worktreeRemoved = true;
    if (state.branchHead !== null) {
      if (state.branchHead !== request.expectedHead)
        throw new Error("worktree_head_changed");
      beforeEffect();
      const removed = ctx.run(ctx.owner, [
        "update-ref",
        "--no-deref",
        "-d",
        `refs/heads/${ctx.branch}`,
        request.expectedHead,
      ]);
      if (removed.status !== 0)
        throw new Error("worktree_branch_remove_failed");
    }
    state = ctx.inspect(undefined, true);
    if (state.branchHead !== null || state.registered || state.directoryPresent)
      throw new Error("worktree_branch_remove_unconfirmed");
    progress.branchRemoved = true;
    const parent = path.dirname(ctx.target);
    progress.parentDirectoryRetained = safeDirectoryPath(ctx.owner, parent);
    return state;
  });
}
