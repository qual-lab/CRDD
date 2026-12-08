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
import { hasLocalSubmoduleCheckout } from "./submodule.ts";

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

/** 受付と実行直前で同じ配置条件を使う。短期保存中の再確認はGitを起動しない。 @trace ARCH-000009 */
export function observeWorkspacePlacement(
  root: string,
  workspaceId: string,
  purpose: "coordination" | "standalone_task" = "coordination",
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
    // 子の読取り専用供給と現在認可の接続までは、親マウントへ渡さない。
    if (
      linked &&
      hasLocalSubmoduleCheckout(
        resolveRepositoryGitLayout(directory).gitDirectory.realPath,
      )
    )
      return null;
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
      canStillAdmit: () => directoryIsCurrent() && mergeIsCurrent(),
      canStillLaunch: () =>
        directoryIsCurrent() &&
        (!target || readEligibleHead() === head) &&
        (conflict
          ? conflict.current()
          : observeWorkspaceMerge(worktree).status === "clear"),
    };
  } catch {
    return null;
  }
}
