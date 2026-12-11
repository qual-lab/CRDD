/**
 * 専用WorktreeとBranchの作成・明示終了を所有する。
 * @responsibility 検証された対象にだけ作成・削除・サブモジュール処置を発行する。
 * @trace ARCH-000002
 * @trace ARCH-000009
 */

import fs from "node:fs";
import path from "node:path";
import { matchesBranchCommit } from "../git/read.ts";
import { resolveRepositoryGitLayout } from "../repository/layout.ts";
import type { Repository } from "../repository/location.ts";
import {
  observeWorktreeDirectoryPresence,
  runWorktreeOperation,
  worktreePathKey,
  type WorktreeGitContext,
} from "../repository/worktree-target.ts";
import {
  deinitializeLocalSubmodules,
  expandLocalSubmodules,
  hasLocalSubmoduleCheckout,
  prepareLocalSubmodules,
} from "./submodule.ts";
import type { WorktreeCreateRequest, WorktreeRemoveRequest } from "./types.ts";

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
      observeWorktreeDirectoryPresence(ctx.target, target) &&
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
  return runWorktreeOperation(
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
        ? // 手元に無い子があっても作成は止めず、未展開のまま利用者の手動の展開に委ねる。
          prepareLocalSubmodules(
            capability,
            ctx.owner,
            request.baseCommit,
            request.isCurrent,
            "skip",
          )
        : null;
      const parent = path.dirname(ctx.target);
      observeWorktreeDirectoryPresence(ctx.owner, parent);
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
        if (!observeWorktreeDirectoryPresence(ctx.owner, cursor)) {
          beforeEffect();
          fs.mkdirSync(cursor);
        }
        observeWorktreeDirectoryPresence(ctx.owner, cursor);
      }
      if (!observeWorktreeDirectoryPresence(ctx.owner, parent)) {
        beforeEffect();
        fs.mkdirSync(parent);
      }
      if (!observeWorktreeDirectoryPresence(ctx.owner, parent))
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
  return runWorktreeOperation(
    capability,
    request,
    request.expectedHead,
    (ctx, progress) => {
      if (worktreePathKey(ctx.target) === worktreePathKey(ctx.owner))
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
      if (
        state.branchHead !== null &&
        state.branchHead !== request.expectedHead
      )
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
      if (
        state.branchHead !== null ||
        state.registered ||
        state.directoryPresent
      )
        throw new Error("worktree_branch_remove_unconfirmed");
      progress.branchRemoved = true;
      const parent = path.dirname(ctx.target);
      progress.parentDirectoryRetained = observeWorktreeDirectoryPresence(
        ctx.owner,
        parent,
      );
      return state;
    },
  );
}
