/**
 * 現在Worktreeへ固定CommitをMergeし、親順序・Tree・途中状態を確認する。
 * @responsibility 業務採否やRef命名を持たずGit標準Mergeの技術結果だけを返す。
 * @trace ARCH-000009
 */
import fs from "node:fs";
import path from "node:path";
import { executeGit } from "../git/execute.ts";
import { isBranchName, readDirectBranchOid } from "../git/read.ts";
import {
  createWorktreeGitContext,
  getWorktree,
  workspaceWorktreeTarget,
} from "./worktree-target.ts";
import { isCommitId, temporaryIdentity } from "./commit.ts";
import {
  identity,
  type RepositoryGitLayout,
  readLooseBranchOid,
  verifyEntitySnapshot,
  verifySnapshot,
} from "./layout.ts";
import {
  observeVerifiedRepositoryLayout,
  type Repository,
} from "./location.ts";
import type { WorkspaceMergeResult } from "./types.ts";
import {
  missingWorkspaceSubmoduleCommits,
  observeWorkspaceSubmodules,
  workingDeclarationMatches,
  type WorkspaceSubmodule,
} from "../worktree/submodule.ts";
import { observeCommittedSubmodules } from "./submodule.ts";

/** 主作業ツリーの直接Branchと現在HEADを取込み時点で観測する。 @trace ARCH-000009 */
export function readPrimaryMergeTarget(repository: Repository) {
  const observed = observeVerifiedRepositoryLayout(repository);
  if (!observed || observed.layout.kind === "linked_worktree")
    throw Error("commit_merge_target_mismatch");
  const { layout } = observed;
  const reference = layout.headReference ?? "";
  const targetBranch = reference.slice("refs/heads/".length);
  if (
    !reference.startsWith("refs/heads/") ||
    !isBranchName(targetBranch) ||
    /^crdd(?:\/|$)/iu.test(targetBranch)
  )
    throw Error("commit_merge_target_mismatch");
  let expectedTargetHead: string | null;
  try {
    expectedTargetHead = readPrimaryDirectOid(layout, reference, true);
  } catch (error) {
    throw Error(
      error instanceof Error && error.message === "worktree_branch_not_direct"
        ? "commit_merge_target_mismatch"
        : "commit_merge_target_unavailable",
    );
  }
  if (expectedTargetHead === null)
    throw Error("commit_merge_target_unavailable");
  return { targetBranch, expectedTargetHead };
}

function readPrimaryDirectOid(
  layout: RepositoryGitLayout,
  reference: string,
  verifyCommit = false,
  runInContext?: Parameters<typeof readDirectBranchOid>[1],
) {
  const run =
    runInContext ??
    ((args: readonly string[]) => {
      const observed = executeGit(layout.root.realPath, args, {
        gitDirectory: layout.gitDirectory.realPath,
      });
      if (observed.error || observed.signal)
        throw Error("commit_merge_target_unavailable");
      return {
        status: observed.status,
        stdout: observed.stdout.toString("utf8"),
        stderr: observed.stderr.toString("utf8"),
      };
    });
  const loose = readLooseBranchOid(layout, reference);
  const commit = loose ?? readDirectBranchOid(reference, run, "commit");
  if (verifyCommit && loose) {
    const kind = run(["cat-file", "-t", loose]);
    if (kind.status !== 0 || kind.stdout.trim() !== "commit")
      throw Error("commit_merge_target_unavailable");
  }
  verifyEntitySnapshot(layout.root);
  verifyEntitySnapshot(layout.commonDirectory);
  verifySnapshot(layout.headSnapshot);
  verifySnapshot(layout.configSnapshot);
  return commit;
}

/** 登録済みの独立作業領域の確定先端を、通常のGitマージで現在の正本へ取り込む。 @trace ARCH-000009 */
export function mergeRegisteredWorkspaceCommit(
  repository: Repository,
  workspaceId: string,
  sourceCommit: string,
  authorizeBeforeIssue: () => boolean,
): WorkspaceMergeResult {
  let started = false;
  const unknown = {
    status: "unconfirmed",
    reason: "commit_merge_outcome_unknown",
  } as const;
  const blocked = (
    reason: Extract<WorkspaceMergeResult, { status: "blocked" }>["reason"],
  ) => ({ status: "blocked", reason }) as const;
  try {
    if (!isCommitId(sourceCommit)) return blocked("commit_merge_input_invalid");
    if (!authorizeBeforeIssue()) return blocked("not_authorized");
    const target = workspaceWorktreeTarget(workspaceId);
    const primary = readPrimaryMergeTarget(repository);
    if (primary.expectedTargetHead.length !== sourceCommit.length)
      return blocked("commit_merge_input_invalid");
    const ctx = createWorktreeGitContext(repository, undefined, "merge");
    if (ctx.owner !== ctx.target) return blocked("commit_merge_target_changed");
    const run = (args: readonly string[]) =>
      ctx.run(ctx.target, args, { reuseMergeLayout: true });
    const reference = `refs/heads/${primary.targetBranch}`;
    const readTarget = () => {
      const layout = observeVerifiedRepositoryLayout(repository)?.layout;
      if (
        !layout ||
        layout.headReference !== reference ||
        layout.gitDirectory.realPath !== ctx.mergeDirectory?.()
      )
        return null;
      const head = readPrimaryDirectOid(layout, reference, false, run);
      return head ? { head, directory: layout.gitDirectory.realPath } : null;
    };
    const source = getWorktree(repository, target, "target");
    const observed = source.observation;
    if (
      source.status !== "completed" ||
      source.relativePath !== target.relativePath ||
      !observed?.registered ||
      !observed.directoryPresent ||
      observed.locked ||
      observed.prunable
    )
      return unknown;
    if (observed.head !== sourceCommit || observed.branchHead !== sourceCommit)
      return blocked("commit_merge_source_changed");
    const before = readTarget();
    if (!before || before.head !== primary.expectedTargetHead)
      return blocked("commit_merge_target_changed");
    if (readCommitMergeHead(before.directory) !== null)
      return blocked("commit_merge_in_progress");
    // 取り込み前にgitlinkどおりだった子だけを、取り込み後の版へ追従させる。
    const childrenBefore = observeWorkspaceSubmodules(
      repository,
      ctx.target,
      before.directory,
      before.head,
      false,
    )?.submodules;
    if (!authorizeBeforeIssue()) return blocked("not_authorized");
    started = true;
    const result = run([
      "-c",
      "merge.renormalize=false",
      // 子の作業ツリーはマージで動かさず、下の追従で条件付きで合わせる。
      "-c",
      "submodule.recurse=false",
      "merge",
      "--no-edit",
      "--no-autostash",
      "--no-gpg-sign",
      sourceCommit,
    ]);
    const after = readTarget();
    if (!after) return unknown;
    const pending = readCommitMergeHead(after.directory);
    if (result.status !== 0) {
      if (after.head === before.head && pending === sourceCommit) {
        const unmerged = run(["ls-files", "--unmerged", "-z"]);
        if (unmerged.status === 0 && unmerged.stdout.endsWith("\0"))
          return blocked("commit_merge_conflict");
      }
      return unknown;
    }
    if (pending !== null) return unknown;
    if (after.head === before.head) {
      const ancestry = run([
        "merge-base",
        "--is-ancestor",
        sourceCommit,
        after.head,
      ]);
      return ancestry.status === 0
        ? ({ status: "already_integrated", head: after.head } as const)
        : unknown;
    }
    if (after.head !== sourceCommit) {
      const parents = run([
        "show",
        "-s",
        "--no-notes",
        "--no-show-signature",
        "--format=%P",
        after.head,
        "--",
      ]);
      if (
        parents.status !== 0 ||
        parents.stdout.trim() !== `${before.head} ${sourceCommit}`
      )
        return unknown;
    }
    const staleSubmodules = followMergedSubmodules(
      repository,
      ctx.target,
      after.directory,
      before.head,
      after.head,
      childrenBefore ?? null,
      authorizeBeforeIssue,
    );
    return {
      status: "merged",
      head: after.head,
      ...(staleSubmodules.length > 0 && { staleSubmodules }),
    } as const;
  } catch (error) {
    if (
      !started &&
      error instanceof Error &&
      error.message === "commit_merge_in_progress"
    )
      return blocked("commit_merge_in_progress");
    if (
      !started &&
      error instanceof Error &&
      error.message === "commit_merge_driver_unsupported"
    )
      return blocked("commit_merge_driver_unsupported");
    return unknown;
  }
}

/** 作業ツリー自身のGit管理領域から、マージの有無を観測する。 */
export function observeGitMergeState(
  repository: Repository,
): "clear" | "in_progress" | "unconfirmed" {
  return observeWorkspaceMerge(repository).status;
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
function readCommitMergeHead(directory: string): string | null {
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
 * マージ後、gitlinkが変わった子のうち取り込み前にgitlinkどおりだった子を手元のコピーから追従させる。
 * @responsibility 人が別の版へ動かした子・手元に無い版・観測不能な子は動かさず、未更新として返す。
 * @trace ARCH-000009
 * @returns 追従を観測で確認できなかった子の相対Path。マージ結果は変えない。
 * @effect Directの子の作業ツリーとその管理領域へ書き込む。通信しない。
 * @invariant マージ前の版に無かった子（新しく追加された子）は、利用者の手動の展開に委ねて対象にしない。
 */
function followMergedSubmodules(
  repository: Repository,
  root: string,
  gitDirectory: string,
  beforeHead: string,
  afterHead: string,
  before: readonly WorkspaceSubmodule[] | null,
  authorize: () => boolean,
) {
  const previous = observeCommittedSubmodules(repository, beforeHead);
  const next = observeCommittedSubmodules(repository, afterHead);
  if (previous.status !== "observed" || next.status !== "observed")
    return (before ?? []).map(({ relativePath }) => relativePath);
  const changed = next.modules
    .filter((module) => {
      const old = previous.modules.find(({ path }) => path === module.path);
      return old !== undefined && old.objectId !== module.objectId;
    })
    .map(({ path }) => path);
  if (changed.length === 0) return [];
  // マージ前の子を観測できなかった場合は、どの子も動かさない。
  if (!before) return changed;
  // 作業ツリーの宣言がマージ後のHEADと違う場合は、名前の対応を確かめられないため追従しない。
  const followable = workingDeclarationMatches(repository, root, afterHead)
    ? changed.filter(
        (relativePath) =>
          before.find(
            (row) =>
              row.relativePath === relativePath &&
              // 子の中にある従来形式の`.git`の設定は検査していないため、追従しない。
              row.gitKind === "file",
          )?.state === "matching",
      )
    : [];
  if (followable.length > 0) {
    const current = observeWorkspaceSubmodules(
      repository,
      root,
      gitDirectory,
      afterHead,
      false,
    )?.submodules;
    const ready = followable.filter((relativePath) => {
      const row = current?.find((entry) => entry.relativePath === relativePath);
      try {
        // 手元のコピーにない版や、外部コマンドを起動し得る設定の子は追従しない。
        return (
          row !== undefined &&
          !missingWorkspaceSubmoduleCommits(root, [
            { ...row, state: "different" },
          ])
        );
      } catch {
        return false;
      }
    });
    // 追従の書込みの直前に認可を確かめ直す。失効していれば動かさず未更新として返す。
    if (ready.length > 0 && authorize())
      executeGit(root, [
        "-c",
        "protocol.allow=never",
        "-c",
        "protocol.file.allow=never",
        "-c",
        "submodule.recurse=false",
        "submodule",
        "update",
        "--no-fetch",
        "--checkout",
        "--",
        ...ready,
      ]);
  }
  // 終了値ではなく、子の版がgitlinkと一致したことを観測して追従済みとする。
  const after = observeWorkspaceSubmodules(
    repository,
    root,
    gitDirectory,
    afterHead,
    false,
  )?.submodules;
  // マージ前に未展開だった子は、利用者の手動の展開に委ねて未更新に含めない。
  return changed.filter(
    (relativePath) =>
      before.find((row) => row.relativePath === relativePath)?.state !==
        "unexpanded" &&
      after?.find((row) => row.relativePath === relativePath)?.state !==
        "matching",
  );
}
