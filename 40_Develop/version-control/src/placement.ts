/**
 * 実行に使える正本と専用作業ツリーの配置を観測する。
 * @responsibility Gitと物理ディレクトリを照合し、指定された作業領域を実行先として確認する。
 * @trace ARCH-000009
 * @boundary Gitと物理配置の読取りだけ。登録の認可・排他・保存は上位が所有する。
 */
import fs from "node:fs";
import path from "node:path";
import { identity, resolveRepositoryGitLayout } from "./layout.ts";
import {
  getRepository,
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "./location.ts";
import { readRepositoryLocation } from "./revision.ts";
import {
  getWorktree,
  observeWorkspaceMerge,
  workspaceWorktreeTarget,
} from "./worktree.ts";
import {
  captureDeclarationFile,
  observeUncommittedSubmodules,
} from "./read.ts";
import {
  expandWorkspaceSubmodule,
  missingWorkspaceSubmoduleCommits,
  observeWorkspaceSubmodules,
  type WorkspaceSubmodule,
} from "./checkout.ts";

function captureWorkspaceDirectory(directory: string) {
  const observe = () => {
    if (fs.realpathSync.native(directory) !== directory) return null;
    return identity(fs.lstatSync(directory, { bigint: true }), "directory");
  };
  const before = observe();
  if (!before) return null;
  return () => {
    try {
      const current = observe();
      return (
        current !== null &&
        current.dev === before.dev &&
        current.ino === before.ino &&
        current.birthtimeNs === before.birthtimeNs
      );
    } catch {
      return false;
    }
  };
}

/** 子の状態から起動を止める理由。利用者への案内に使う。 */
export type WorkspaceSubmoduleBlock =
  | "workspace_submodule_fetch_required"
  | "workspace_submodule_unexpanded"
  | "workspace_submodule_uncommitted";

/**
 * 子の状態からTaskを始められるかを判定する。DirectとIsolationで同じ規則を使う。
 * 版違いの子は人が選んだ版として戻さずに渡す。未展開の子があれば止め、版が手元になければ取得待ちとする。
 */
function assessSubmodules(
  rows: readonly WorkspaceSubmodule[],
  root: string,
): WorkspaceSubmoduleBlock | null {
  const pending = rows.filter(({ state }) => state === "unexpanded");
  if (pending.length === 0) return null;
  return missingWorkspaceSubmoduleCommits(root, pending)
    ? "workspace_submodule_fetch_required"
    : "workspace_submodule_unexpanded";
}

/** 配置を使えない理由。子の状態による理由のほかは、まとめて作業領域を使えないとする。 */
export type WorkspacePlacementRefusal =
  | WorkspaceSubmoduleBlock
  | "workspace_unavailable";

/** 作業領域の作業ツリー・Git管理場所・HEADを照合する。DirectとIsolationの違いは配置だけ。 @trace ARCH-000009 */
export function resolveWorkspaceTree(root: string, workspaceId: string) {
  try {
    const repository = getRepository(root, "placement");
    if (
      repository.status !== "completed" ||
      repository.placement.directory !== root ||
      repository.placement.linked
    )
      return null;
    const capability = repository.capability;
    const target =
      workspaceId === "direct" ? null : workspaceWorktreeTarget(workspaceId);
    const directory = target ? path.join(root, target.relativePath) : root;
    const directoryIsCurrent = captureWorkspaceDirectory(directory);
    if (!directoryIsCurrent) return null;
    const readEligibleHead = () => {
      if (!target) return null;
      const observed = getWorktree(capability, target, "target");
      const facts = observed.observation;
      return observed.status === "completed" &&
        observed.relativePath === target.relativePath &&
        facts?.registered &&
        facts.directoryPresent &&
        !facts.locked &&
        !facts.prunable &&
        facts.head &&
        facts.head === facts.branchHead &&
        directoryIsCurrent()
        ? facts.head
        : null;
    };
    const linkedHead = target && readEligibleHead();
    if (target && !linkedHead) return null;
    const placement = readRepositoryLocation(directory, "placement_and_head");
    if (
      !placement?.head ||
      placement.directory !== directory ||
      placement.linked !== (target !== null) ||
      (target && placement.head !== linkedHead) ||
      !directoryIsCurrent()
    )
      return null;
    const linked = target && getRepository(directory, "placement");
    if (
      linked &&
      (linked.status !== "completed" ||
        !linked.placement.linked ||
        linked.placement.directory !== directory)
    )
      return null;
    const worktree = linked ? linked.capability : capability;
    const gitDirectory =
      resolveRepositoryGitLayout(directory).gitDirectory.realPath;
    return {
      capability,
      target,
      directory,
      directoryIsCurrent,
      readEligibleHead,
      placement: { ...placement, head: placement.head },
      worktree,
      gitDirectory,
    };
  } catch {
    return null;
  }
}

/** 配置を観測する。子の状態で止まる場合だけ、その理由をrefuseへ渡す。 */
function readWorkspacePlacement(
  root: string,
  workspaceId: string,
  purpose: "coordination" | "standalone_task",
  refuse: (reason: WorkspaceSubmoduleBlock) => void,
) {
  try {
    const tree = resolveWorkspaceTree(root, workspaceId);
    if (!tree) return null;
    const {
      target,
      directory,
      directoryIsCurrent,
      readEligibleHead,
      placement,
      worktree,
      gitDirectory,
    } = tree;
    const parentHead = placement.head;
    // 子の追加・削除が未コミットなら、どの子の判定よりも先に止める（Q9）。
    const declarationIsCurrent = captureDeclarationFile(directory);
    const uncommitted = observeUncommittedSubmodules(directory, parentHead);
    if (!declarationIsCurrent || !uncommitted) return null;
    if (uncommitted.length > 0) {
      refuse("workspace_submodule_uncommitted");
      return null;
    }
    const children = observeWorkspaceSubmodules(
      worktree,
      directory,
      gitDirectory,
      parentHead,
      target !== null,
    );
    if (!children) return null;
    const { submodules } = children;
    const blocked = assessSubmodules(submodules, root);
    if (blocked) {
      refuse(blocked);
      return null;
    }
    const merge = observeWorkspaceMerge(
      worktree,
      purpose === "standalone_task",
    );
    if (merge.status === "unconfirmed") return null;
    const conflict = merge.status === "in_progress" ? merge.conflict : null;
    // 競合パスがない未完了マージには、解消用Taskで編集する対象がない。
    if (merge.status === "in_progress" && !conflict?.paths.length) return null;
    const mergeIsCurrent =
      merge.status === "clear" ? merge.current : merge.conflict?.current;
    if (!mergeIsCurrent) return null;
    const head = placement.head;
    return {
      placement: { ...placement, head },
      directoryIsCurrent,
      mergeConflictPaths: conflict?.paths ?? null,
      submodules: submodules.flatMap(({ relativePath, gitKind, state }) =>
        gitKind === null
          ? []
          : [
              Object.freeze({
                relativePath,
                gitKind,
                gitlinkMatches: state === "matching",
              }),
            ],
      ),
      canStillAdmit: () => directoryIsCurrent() && mergeIsCurrent(),
      canStillLaunch: () =>
        directoryIsCurrent() &&
        declarationIsCurrent() &&
        (!target || readEligibleHead() === head) &&
        // Indexのgitlinkも、受付と同じ観測で未コミットの子の追加・削除がないことを確かめ直す（L6）。
        observeUncommittedSubmodules(directory, head)?.length === 0 &&
        children.current() &&
        (conflict
          ? conflict.current()
          : observeWorkspaceMerge(worktree).status === "clear"),
    };
  } catch {
    return null;
  }
}

/**
 * 受付・引渡し・起動直前で同じ配置条件を使う。短期保存中の再確認はGitを起動しない。
 * @trace ARCH-000009
 * @returns 使える場合は配置。使えない場合は理由。子の状態による理由以外はworkspace_unavailable。
 * @effect 読取りだけ。展開・書込みは返した配置の操作を呼んだ場合だけ行う。
 */
export function assessWorkspacePlacement(
  root: string,
  workspaceId: string,
  purpose: "coordination" | "standalone_task" = "coordination",
) {
  let reason: WorkspacePlacementRefusal = "workspace_unavailable";
  const placement = readWorkspacePlacement(
    root,
    workspaceId,
    purpose,
    (refused) => {
      reason = refused;
    },
  );
  return placement
    ? ({ status: "ready", placement } as const)
    : ({ status: "blocked", reason } as const);
}

/** 使える作業領域の配置。 */
export type WorkspacePlacement = NonNullable<
  ReturnType<typeof readWorkspacePlacement>
>;

/** 子の一覧で示す状態。expandedはgitlinkどおり。fetch_requiredは未展開で版が手元にない。 */
export type WorkspaceSubmoduleState =
  | "expanded"
  | "different"
  | "unexpanded"
  | "fetch_required";

/**
 * 作業領域の子を状態付きで一覧する。DirectとIsolationで同じ状態を返す。
 * 行に加え、未コミットの子の追加・削除（uncommitted、Q9）を返す。
 * @trace ARCH-000009
 * @returns 観測できない場合はnull。
 * @effect 読取りとGitの参照解決だけ。展開・取得・書換えをしない。
 */
export function listWorkspaceSubmodules(root: string, workspaceId: string) {
  try {
    const tree = resolveWorkspaceTree(root, workspaceId);
    if (!tree) return null;
    const children = observeWorkspaceSubmodules(
      tree.worktree,
      tree.directory,
      tree.gitDirectory,
      tree.placement.head,
      tree.target !== null,
    );
    if (!children) return null;
    const submodules = children.submodules.map((row) =>
      Object.freeze({
        path: row.relativePath,
        gitlink: row.gitlink,
        head: row.head,
        state: (row.state === "matching"
          ? "expanded"
          : row.state === "different"
            ? "different"
            : missingWorkspaceSubmoduleCommits(root, [row])
              ? "fetch_required"
              : "unexpanded") satisfies WorkspaceSubmoduleState,
      }),
    );
    const uncommitted = observeUncommittedSubmodules(
      tree.directory,
      tree.placement.head,
    );
    if (!uncommitted) return null;
    return tree.directoryIsCurrent() && children.current()
      ? Object.freeze({
          head: tree.placement.head,
          submodules,
          uncommitted,
        })
      : null;
  } catch {
    return null;
  }
}

/**
 * 指定した子を手元のコピーからgitlinkの版へ展開する。版違いの子もそろえる。ステージ・コミットはしない。
 * @trace ARCH-000009
 * @precondition 上位が同じ作業領域のGit書込みと排他している。
 * @returns "expanded"・"missing"（版が手元にない）・"changed"（子に変更がある）・"not_found"・"unavailable"（観測できない）。
 * @effect 指定した子の作業ツリーと管理領域へ書き込む。通信しない。
 */
export function expandWorkspaceSubmoduleAt(
  repository: Repository,
  workspaceId: string,
  relativePath: string,
  authorize: () => boolean,
) {
  const root = resolveVerifiedRepositoryRoot(repository);
  if (root === null) return "unavailable" as const;
  const tree = resolveWorkspaceTree(root, workspaceId);
  if (!tree) return "unavailable" as const;
  const children = observeWorkspaceSubmodules(
    tree.worktree,
    tree.directory,
    tree.gitDirectory,
    tree.placement.head,
    tree.target !== null,
  );
  if (!children || !tree.directoryIsCurrent()) return "unavailable" as const;
  const result = expandWorkspaceSubmodule(
    tree.capability,
    root,
    tree.directory,
    tree.gitDirectory,
    tree.placement.head,
    children.submodules,
    tree.target !== null,
    relativePath,
    () => authorize() && tree.directoryIsCurrent(),
  );
  if (result !== "expanded") return result;
  // 終了値ではなく、子の版がgitlinkと一致したことを観測して展開済みとする。
  const after = listWorkspaceSubmodules(root, workspaceId);
  return after?.submodules.find(({ path }) => path === relativePath)?.state ===
    "expanded"
    ? ("expanded" as const)
    : ("unavailable" as const);
}
