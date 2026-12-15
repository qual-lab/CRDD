/**
 * 作業ツリーの取得・Git実行の土台（実行先の解決）。
 * @responsibility 固定対象の解決、実体確認、Git実行の文脈、管理領域と状態の観測を所有し、作業ツリーの作成・削除（checkout.ts）と分ける。
 * @trace ARCH-000002
 * @trace ARCH-000009
 * @boundary ローカルGitとFilesystem。どの書込みを発行するかは各操作が所有する。
 */

import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { executeGit, inspectGitExternalFilters } from "./execute.ts";
import {
  checkedBranchConfiguration,
  isBranchName,
  type ObservedBranchCommit,
  readDirectBranchOid,
} from "./read.ts";
import {
  identity,
  isEnoent,
  observeLinkedWorktreeRegistration,
  readLooseBranchOid,
  resolveRepositoryGitLayout,
  type EntitySnapshot,
  type RepositoryGitLayout,
  temporaryIdentity,
  verifyEntitySnapshot,
  verifySnapshot,
} from "./layout.ts";
import {
  observeVerifiedRepositoryLayout,
  observeExactRepositoryLayout,
  resolveVerifiedRepositoryRoot,
  type Repository,
} from "./location.ts";
import type {
  WorktreeObservation,
  WorktreeResult,
  WorktreeTarget,
} from "./types.ts";

/** 対象WorktreeのGit管理領域と、そのHEAD・Indexへの内部接続。 */
export type WorktreeGitContext = {
  root: string;
  owner: string;
  target: string;
  relativePath: string;
  branch: string;
  run: (
    at: string,
    args: readonly string[],
    options?: {
      indexFile?: string;
      input?: string | Buffer;
      reuseMergeLayout?: true;
      commitIdentity?: Readonly<{ name: string; email: string }>;
      locale?: "C";
    },
  ) => { status: number | null; stdout: string; stderr: string };
  mergeDirectory?: () => string;
  inspect: (
    phase?: "before-create" | "after-create" | "discard-changes",
    requireExclusiveBranch?: boolean,
  ) => WorktreeObservation;
};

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
 * @effect 構築時は期限付きのGit読取りのみ。返した実行接続で発行する操作は呼出し側が選ぶ。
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
    const atMergeRoot =
      normalMerge && worktreePathKey(at) === worktreePathKey(root);
    const pinned = atMergeRoot && reuseNormalMergeLayout;
    let gitDirectory =
      pinned && reuseMergeLayout ? mergeDirectory() : undefined;
    if (!gitDirectory) {
      const currentLayout = observedOwner ?? resolveRepositoryGitLayout(at);
      if (fileTarget) {
        if (worktreePathKey(at) === worktreePathKey(fileTarget.directory)) {
          if (!sameFileLayout(fileTarget.layout, currentLayout))
            throw new Error("worktree_repository_invalid");
          verifyFileRegistration(fileTarget.registration);
        } else if (
          worktreePathKey(at) === worktreePathKey(root) &&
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
      new Set(entries.map((item) => worktreePathKey(item.root))).size !==
        entries.length
    )
      throw new Error("worktree_list_invalid");
    return entries;
  };
  const initialEntries = list();
  const primary = initialEntries[0];
  if (!primary || primary.bare) throw new Error("worktree_owner_invalid");
  const sameRootMerge =
    normalMerge && worktreePathKey(primary.root) === worktreePathKey(root);
  const owner = sameRootMerge
    ? layout
    : resolveRepositoryGitLayout(primary.root, checkedConfiguration !== null);
  if (
    worktreePathKey(owner.commonDirectory.realPath) !==
      worktreePathKey(layout.commonDirectory.realPath) ||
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
      worktreePathKey(root) !== worktreePathKey(commandRoot) ||
      !sameFileLayout(layout, owner) ||
      !initialEntries.some(
        (entry) => worktreePathKey(entry.root) === worktreePathKey(target),
      ) ||
      !observeWorktreeDirectoryPresence(commandRoot, target)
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
    (entry) =>
      worktreePathKey(entry.root) ===
      worktreePathKey(fileTarget?.directory ?? root),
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
          entry.branch === branch &&
          worktreePathKey(entry.root) !== worktreePathKey(target),
      )
    )
      throw new Error("worktree_branch_in_use");
    // 選択Commitでは準備中の二度目の一覧を省き、処置前後の新しい一覧で受付Rootも確認する。
    if (
      selectedCommit &&
      !entries.some(
        (entry) => worktreePathKey(entry.root) === worktreePathKey(root),
      )
    )
      throw new Error("worktree_target_mismatch");
    const registered = entries.find(
      (entry) => worktreePathKey(entry.root) === worktreePathKey(target),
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
      ? observeWorktreeDirectoryPresence(owner.root.realPath, target)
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
          worktreePathKey(entry.root) !== worktreePathKey(target),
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
        worktreePathKey(targetLayout.commonDirectory.realPath) !==
        worktreePathKey(owner.commonDirectory.realPath)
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
export function worktreePathKey(value: string) {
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
export function observeWorktreeDirectoryPresence(root: string, target: string) {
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
      worktreePathKey(fs.realpathSync.native(cursor)) !==
        worktreePathKey(cursor)
    )
      throw new Error("worktree_path_invalid");
  }
  return true;
}

/** 作成受付用にcheckoutを含むfilterを確認し、通常Indexを変えず変更の有無を返す。 @trace ARCH-000009 */
export function readWorktreeCreationDirty(repository: Repository): boolean {
  const root = resolveVerifiedRepositoryRoot(repository);
  if (root === null) throw Error("verified_repository_root_required");
  const filters = inspectGitExternalFilters(root, {}, true);
  if (
    filters.error ||
    filters.signal ||
    filters.status !== 1 ||
    filters.stdout.length !== 0 ||
    filters.stderr.length !== 0
  )
    throw Error("working_tree_status_unavailable");
  const result = executeGit(root, [
    "status",
    "--porcelain=v1",
    "-z",
    "--untracked-files=normal",
  ]);
  if (
    result.error ||
    result.signal ||
    result.status !== 0 ||
    result.stderr.length !== 0
  )
    throw Error("working_tree_status_unavailable");
  return result.stdout.length > 0;
}

/** 単発Taskに必要な場合だけ、同じマージとインデックスに属する競合パスを読む。 */
export function observeWorkspaceMerge(
  repository: Repository,
  includePaths = false,
) {
  const unknown = { status: "unconfirmed" } as const;
  try {
    const layout = observeVerifiedRepositoryLayout(repository)?.layout;
    if (!layout) return unknown;
    const directory = layout.gitDirectory.realPath;
    const mergeHead = readCommitMergeHead(directory);
    const marker = layout.structuralGraph.find(
      (entry) => entry.realPath === path.join(layout.root.realPath, ".git"),
    );
    const layoutIsCurrent = () => {
      verifyEntitySnapshot(layout.root);
      verifyEntitySnapshot(layout.gitDirectory);
      if (marker?.identity.type === "file") verifySnapshot(marker);
      verifySnapshot(layout.headSnapshot);
    };
    layoutIsCurrent();
    const sameMerge = () => {
      layoutIsCurrent();
      return readCommitMergeHead(directory) === mergeHead;
    };
    if (mergeHead === null)
      return {
        status: "clear",
        current: () => {
          try {
            return sameMerge();
          } catch {
            return false;
          }
        },
      } as const;
    if (!includePaths)
      return { status: "in_progress", conflict: null } as const;
    const indexPath = path.join(directory, "index");
    const index = {
      realPath: indexPath,
      identity: identity(fs.lstatSync(indexPath, { bigint: true }), "file"),
    };
    const output = executeGit(
      layout.root.realPath,
      ["ls-files", "--unmerged", "-z"],
      {
        gitDirectory: directory,
      },
    );
    if (output.error || output.signal || output.status !== 0) return unknown;
    const current = () => {
      try {
        verifySnapshot(index);
        return sameMerge();
      } catch {
        return false;
      }
    };
    if (!current()) return unknown;
    const rows = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
      .decode(output.stdout)
      .split("\0");
    if (rows.pop() !== "") return unknown;
    const paths = new Set<string>();
    for (const row of rows) {
      const delimiter = row.indexOf("\t");
      if (
        delimiter === -1 ||
        delimiter === row.length - 1 ||
        !/^[0-7]{6} [a-f0-9]{40} [123]$/u.test(row.slice(0, delimiter))
      )
        return unknown;
      paths.add(row.slice(delimiter + 1));
    }
    return {
      status: "in_progress",
      conflict: { paths: Object.freeze([...paths]), current },
    } as const;
  } catch {
    return unknown;
  }
}

/**
 * Git管理領域のMerge親を一行の実fileとして読む。
 * @responsibility rev-parseが先頭OIDだけを返す場合も複数親を拒否する。
 * @trace ARCH-000009
 * @input directory: この時点で確認済みのGit管理領域。
 * @returns 不存在又は単一OID。
 * @precondition 既存採用排他下。
 * @postcondition 欠測・不明・複数行を候補一致へ丸めない。
 * @effect 有界Filesystem読取りだけ。
 * @failure link・多重親・変化・読取り失敗はthrow。
 * @invariant Merge状態を自動修正しない。
 * @boundary Git管理領域。
 * @security 通常単linkfileだけを読む。
 * @concurrency descriptor前後の実体・更新を照合する。
 */
export function readCommitMergeHead(directory: string): string | null {
  const file = path.join(directory, "MERGE_HEAD");
  let info: fs.Stats;
  try {
    info = fs.lstatSync(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw new Error("commit_merge_state_unavailable");
  }
  if (
    !info.isFile() ||
    info.isSymbolicLink() ||
    info.nlink !== 1 ||
    info.size > 256
  )
    throw new Error("commit_merge_in_progress");
  const descriptor = fs.openSync(file, "r");
  try {
    const before = fs.fstatSync(descriptor);
    const size = info.size;
    const bytes = Buffer.alloc(size);
    let length = 0;
    while (length < size) {
      const count = fs.readSync(
        descriptor,
        bytes,
        length,
        size - length,
        length,
      );
      if (count === 0) break;
      length += count;
    }
    const after = fs.fstatSync(descriptor);
    const named = fs.lstatSync(file);
    if (
      temporaryIdentity(info) !== temporaryIdentity(before) ||
      temporaryIdentity(before) !== temporaryIdentity(after) ||
      temporaryIdentity(after) !== temporaryIdentity(named) ||
      length !== size ||
      before.size !== info.size ||
      after.size !== info.size ||
      named.size !== after.size ||
      info.mtimeMs !== before.mtimeMs ||
      before.mtimeMs !== after.mtimeMs ||
      after.mtimeMs !== named.mtimeMs
    )
      throw new Error("commit_merge_state_unavailable");
    const matched = /^([a-f0-9]{40}|[a-f0-9]{64})(?:\r?\n)?$/u.exec(
      bytes.toString("utf8"),
    );
    if (!matched?.[1]) throw new Error("commit_merge_in_progress");
    return matched[1];
  } finally {
    fs.closeSync(descriptor);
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
export function runWorktreeOperation(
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
  observedBase?: ObservedBranchCommit,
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
  return runWorktreeOperation(
    capability,
    targetInput,
    null,
    (ctx) => ctx.inspect(),
    observation === "target" ? "target-read" : "operation",
  );
}
