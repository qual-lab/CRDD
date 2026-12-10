/**
 * 実行に使える正本と専用作業ツリーの配置を観測する。
 * @responsibility Gitと物理ディレクトリを照合し、指定された作業領域を実行先として確認する。
 * @trace ARCH-000009
 * @boundary Gitと物理配置の読取りだけ。登録の認可・排他・保存は上位が所有する。
 */
import fs from "node:fs";
import path from "node:path";
import { identity, resolveRepositoryGitLayout } from "../repository/layout.ts";
import { getRepository } from "../repository/location.ts";
import { observeWorkspaceMerge } from "../repository/merge.ts";
import { readRepositoryLocation } from "../repository/revision.ts";
import {
  getWorktree,
  workspaceWorktreeTarget,
} from "../repository/worktree-target.ts";
import {
  expandMissingWorkspaceSubmodules,
  missingWorkspaceSubmoduleCommits,
  observeWorkspaceSubmodules,
  type WorkspaceSubmodule,
  workspaceSubmoduleHasChanges,
} from "./submodule.ts";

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
  | "workspace_submodule_version_mismatch"
  | "workspace_submodule_head_missing";

/**
 * 子を読取り専用で渡せるか、起動前の展開で渡せるか、止めるかを判定する。
 * Isolationはgitlinkと違う子・未展開の子を固定版へ合わせる。変更のある子は戻さず止める。
 * Directは人が動かした版を尊重し、未展開だけを展開する。HEADのない子は人が直すまで止める。
 */
function assessSubmodules(
  rows: readonly WorkspaceSubmodule[],
  linked: boolean,
  root: string,
  directory: string,
  gitDirectory: string,
):
  | Readonly<{ kind: "ready" | "expand" }>
  | Readonly<{ kind: "blocked"; reason: WorkspaceSubmoduleBlock }> {
  if (rows.some(({ state }) => state === "head_missing"))
    return { kind: "blocked", reason: "workspace_submodule_head_missing" };
  const pending = rows.filter(({ state }) =>
    linked ? state !== "matching" : state === "unexpanded",
  );
  if (pending.length === 0) return { kind: "ready" };
  if (
    linked &&
    pending.some(
      (row) =>
        row.state === "different" &&
        workspaceSubmoduleHasChanges(directory, gitDirectory, row, true),
    )
  )
    return { kind: "blocked", reason: "workspace_submodule_version_mismatch" };
  return missingWorkspaceSubmoduleCommits(root, pending)
    ? { kind: "blocked", reason: "workspace_submodule_fetch_required" }
    : { kind: "expand" };
}

/** 配置を使えない理由。子の状態による理由のほかは、まとめて作業領域を使えないとする。 */
export type WorkspacePlacementRefusal =
  | WorkspaceSubmoduleBlock
  | "workspace_unavailable";

/** 配置を観測する。子の状態で止まる場合だけ、その理由をrefuseへ渡す。 */
function readWorkspacePlacement(
  root: string,
  workspaceId: string,
  purpose: "coordination" | "standalone_task",
  refuse: (reason: WorkspaceSubmoduleBlock) => void,
) {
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
    const parentHead = placement.head;
    const children = observeWorkspaceSubmodules(
      worktree,
      directory,
      gitDirectory,
      parentHead,
      target !== null,
    );
    if (!children) return null;
    const { submodules } = children;
    const assessment = assessSubmodules(
      submodules,
      target !== null,
      root,
      directory,
      gitDirectory,
    );
    if (assessment.kind === "blocked") {
      refuse(assessment.reason);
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
      /** 未展開の子があり、起動前に手元のコピーから展開する必要がある。 */
      submodulesPending: assessment.kind === "expand",
      /**
       * 未展開の子を手元のコピーから展開する。呼出し元は同じ作業領域のGit書込みと排他する。
       * 展開後は配置を観測し直して使う。
       */
      expandSubmodules: (authorize: () => boolean) =>
        assessment.kind === "expand"
          ? expandMissingWorkspaceSubmodules(
              capability,
              root,
              directory,
              parentHead,
              submodules,
              target !== null,
              authorize,
            )
          : ("expanded" as const),
      canStillAdmit: () => directoryIsCurrent() && mergeIsCurrent(),
      canStillLaunch: () =>
        directoryIsCurrent() &&
        (!target || readEligibleHead() === head) &&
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

/** 理由を必要としない呼出し元向けに、使える配置だけを返す。 @trace ARCH-000009 */
export function observeWorkspacePlacement(
  root: string,
  workspaceId: string,
  purpose: "coordination" | "standalone_task" = "coordination",
) {
  const assessed = assessWorkspacePlacement(root, workspaceId, purpose);
  return assessed.status === "ready" ? assessed.placement : null;
}

/** 使える作業領域の配置。 */
export type WorkspacePlacement = NonNullable<
  ReturnType<typeof readWorkspacePlacement>
>;
