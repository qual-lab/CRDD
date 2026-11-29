/**
 * 現在Worktreeへ固定CommitをMergeし、親順序・Tree・途中状態を確認する。
 * @responsibility 業務採否やRef命名を持たずGit標準Mergeの技術結果だけを返す。
 * @trace ARCH-000009
 */
import fs from "node:fs";
import path from "node:path";
import { createWorktreeGitContext, getWorktree } from "../worktree/crud.ts";
import { isBranchName, readDirectBranchOid } from "../git/read.ts";
import { executeGit } from "../git/execute.ts";
import {
  readLooseBranchOid,
  resolveRepositoryGitLayout,
  verifyEntitySnapshot,
  verifySnapshot,
  type RepositoryGitLayout,
} from "./layout.ts";
import { temporaryIdentity, isCommitId } from "./commit.ts";
import {
  observeVerifiedRepositoryLayout,
  type Repository,
} from "./location.ts";
import type {
  WorkspaceCommitMergeRequest,
  CommitMergeResult,
} from "./types.ts";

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
        maxBuffer: 2 * 1024 * 1024,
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

/** 通常のGitマージを一度だけ発行し、Gitの途中状態と履歴だけで結果を区別する。 */
export function mergeWorkspaceCommit(
  repository: Repository,
  request: WorkspaceCommitMergeRequest,
): CommitMergeResult & { targetParent?: string } {
  const { baseCommit, sourceCommit, targetBranch, expectedHead } = request;
  let effectIssued = false;
  const blocked = (reason: string): CommitMergeResult => ({
    status: "blocked",
    reason,
    commitId: null,
    sourceCommit,
    effectIssued,
    targetEffectIssued: effectIssued,
  });
  try {
    if (
      ![baseCommit, sourceCommit, expectedHead].every(isCommitId) ||
      baseCommit.length !== sourceCommit.length ||
      sourceCommit.length !== expectedHead.length ||
      !isBranchName(targetBranch) ||
      /^crdd(?:\/|$)/iu.test(targetBranch) ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(
        request.operationId,
      )
    )
      return blocked("commit_merge_input_invalid");
    const ctx = createWorktreeGitContext(repository, undefined, "merge");
    if (ctx.owner !== ctx.target)
      return blocked("commit_merge_target_mismatch");
    const run = (args: readonly string[]) =>
      ctx.run(ctx.target, args, { reuseMergeLayout: true });
    const reference = `refs/heads/${targetBranch}`;
    const readHead = () => {
      const directory =
        ctx.mergeDirectory?.() ??
        resolveRepositoryGitLayout(ctx.target).gitDirectory.realPath;
      const layout = observeVerifiedRepositoryLayout(repository)?.layout;
      if (
        !layout ||
        layout.gitDirectory.realPath !== directory ||
        layout.headReference !== reference
      )
        throw Error("commit_merge_target_mismatch");
      return readPrimaryDirectOid(layout, reference, false, run);
    };
    const mergeDirectory = () =>
      ctx.mergeDirectory?.() ??
      resolveRepositoryGitLayout(ctx.target).gitDirectory.realPath;
    const marker = `CRDD Workspace merge ${request.operationId}`;
    const integrated = (ancestor: string, head: string) => {
      if (ancestor === head) return true;
      const result = run(["merge-base", "--is-ancestor", ancestor, head]);
      if (result.status !== 0 && result.status !== 1)
        throw Error("commit_merge_ancestry_unavailable");
      return result.status === 0;
    };
    const readResult = (head: string) => {
      const history = run([
        "log",
        "--first-parent",
        "--fixed-strings",
        `--grep=${marker}`,
        "--no-notes",
        "--no-decorate",
        "--no-show-signature",
        "--format=%H%x00%P%x00%s",
        head,
        "--",
      ]);
      if (history.status !== 0) throw Error("commit_merge_unconfirmed");
      // grepは本文にも一致するため、Git側で件数を切ると確定コミットを隠せる。
      const matches = history.stdout
        .split(/\r?\n/u)
        .filter(Boolean)
        .map((row) => row.split("\0"))
        .filter((fields) => fields.length === 3 && fields[2] === marker);
      if (matches.length > 1) throw Error("commit_merge_unconfirmed");
      const found = matches[0];
      if (!found) return null;
      const [commit, parents] = found;
      const [targetParent, sourceParent, ...other] = (parents ?? "").split(" ");
      if (
        !isCommitId(commit) ||
        !isCommitId(targetParent) ||
        sourceParent !== sourceCommit ||
        other.length !== 0
      )
        throw Error("commit_merge_unconfirmed");
      return { commit, targetParent };
    };
    if (readHead() !== expectedHead)
      return blocked("commit_merge_target_changed");
    if (readCommitMergeHead(mergeDirectory()) !== null)
      return blocked("commit_merge_in_progress");
    if (integrated(sourceCommit, expectedHead)) {
      const prior = readResult(expectedHead);
      if (!prior && request.observeOnly)
        return blocked("commit_merge_target_changed");
      if (
        prior &&
        (!integrated(baseCommit, sourceCommit) ||
          !integrated(baseCommit, prior.targetParent))
      )
        return blocked("commit_merge_unconfirmed");
      if (readHead() !== expectedHead)
        return blocked("commit_merge_target_changed");
      return {
        status: "completed",
        sourceCommit,
        commitId: prior?.commit ?? null,
        effectIssued: false,
        targetEffectIssued: false,
        reason: prior
          ? "commit_merge_existing_confirmed"
          : "commit_merge_already_integrated",
        ...(prior ? { targetParent: prior.targetParent } : {}),
      };
    }
    if (request.observeOnly) return blocked("commit_merge_target_changed");
    // 結果保存前の切断でも、別のローカルBranchやreflogで確認できる処置を再発行しない。
    const elsewhere = run([
      "log",
      "--branches",
      "--reflog",
      "--fixed-strings",
      `--grep=${marker}`,
      "--format=%s",
      "--no-notes",
      "--no-decorate",
      "--no-show-signature",
      "--",
    ]);
    if (elsewhere.status !== 0) return blocked("commit_merge_unconfirmed");
    if (elsewhere.stdout.split(/\r?\n/u).includes(marker))
      return blocked("commit_merge_target_changed");
    const observed = getWorktree(repository, request.worktree, "target");
    if (
      observed.status !== "completed" ||
      !observed.observation?.registered ||
      !observed.observation.directoryPresent ||
      observed.observation.locked ||
      observed.observation.prunable
    )
      return blocked("commit_merge_source_unavailable");
    if (
      observed.observation.head !== sourceCommit ||
      observed.observation.branchHead !== sourceCommit
    )
      return blocked("commit_merge_source_changed");
    // base自身も入力に含めるため、共通祖先がbaseなら両方の組を一度に確認できる。
    // 不一致は従来の個別確認で分類し、失敗を「祖先ではない」へ読み替えない。
    const common =
      baseCommit !== sourceCommit && baseCommit !== expectedHead
        ? run([
            "merge-base",
            "--octopus",
            baseCommit,
            sourceCommit,
            expectedHead,
          ])
        : null;
    if (common?.status !== 0 || common.stdout.trim() !== baseCommit) {
      if (!integrated(baseCommit, sourceCommit))
        return blocked("commit_merge_source_base_mismatch");
      if (!integrated(baseCommit, expectedHead))
        return blocked("commit_merge_base_not_integrated");
    }
    if (readHead() !== expectedHead)
      return blocked("commit_merge_target_changed");
    if (readCommitMergeHead(mergeDirectory()) !== null)
      return blocked("commit_merge_in_progress");
    effectIssued = true;
    const merged = run([
      "-c",
      "merge.renormalize=false",
      "merge",
      "--no-ff",
      "--commit",
      "--no-edit",
      "--no-autostash",
      "--no-gpg-sign",
      "-m",
      marker,
      sourceCommit,
    ]);
    if (merged.status !== 0) {
      const directory = mergeDirectory();
      if (
        readHead() === expectedHead &&
        readCommitMergeHead(directory) === sourceCommit &&
        readMergeControlFile(directory, "MERGE_MSG", 16_384)?.split(
          /\r?\n/u,
          1,
        )[0] === marker
      ) {
        const index = run(["ls-files", "--unmerged", "-z"]);
        if (
          index.status === 0 &&
          index.stdout.length > 0 &&
          index.stdout.endsWith("\0")
        )
          return blocked("commit_merge_conflict");
      }
      return blocked("commit_merge_failed");
    }
    const head = readHead();
    const result = head && head !== expectedHead ? readResult(head) : null;
    if (
      !result ||
      result.commit !== head ||
      result.targetParent !== expectedHead ||
      readHead() !== head ||
      readCommitMergeHead(mergeDirectory()) !== null
    )
      return blocked("commit_merge_unconfirmed");
    return {
      status: "completed",
      reason: "commit_merge_completed",
      sourceCommit,
      commitId: result.commit,
      targetParent: result.targetParent,
      effectIssued: true,
      targetEffectIssued: true,
    };
  } catch (error) {
    return blocked(
      error instanceof Error &&
        /^(?:commit_merge|worktree)_[a-z_]+$/u.test(error.message)
        ? error.message
        : "commit_merge_outcome_unknown",
    );
  }
}

/** Gitが未完了のマージを持つ作業ツリーを、Direct実行に渡さないための観測。 */
export function observeGitMergeState(
  repository: Repository,
): "clear" | "in_progress" | "unconfirmed" {
  try {
    const layout = observeVerifiedRepositoryLayout(repository)?.layout;
    if (!layout) return "unconfirmed";
    const pending = readCommitMergeHead(layout.gitDirectory.realPath);
    verifyEntitySnapshot(layout.gitDirectory);
    verifySnapshot(layout.headSnapshot);
    return pending === null ? "clear" : "in_progress";
  } catch {
    return "unconfirmed";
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
  const value = readMergeControlFile(directory, "MERGE_HEAD", 256);
  if (value === null) return null;
  const matched = /^([a-f0-9]{40}|[a-f0-9]{64})(?:\r?\n)?$/u.exec(value);
  if (!matched?.[1]) throw new Error("commit_merge_in_progress");
  return matched[1];
}

function readMergeControlFile(
  directory: string,
  name: "MERGE_HEAD" | "MERGE_MSG",
  maxBytes: number,
): string | null {
  const file = path.join(directory, name);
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
    info.size > maxBytes
  )
    throw new Error("commit_merge_in_progress");
  const descriptor = fs.openSync(file, "r");
  try {
    const before = fs.fstatSync(descriptor);
    const bytes = Buffer.alloc(maxBytes + 1);
    const length = fs.readSync(descriptor, bytes, 0, bytes.length, 0);
    const after = fs.fstatSync(descriptor);
    if (
      temporaryIdentity(info) !== temporaryIdentity(before) ||
      temporaryIdentity(before) !== temporaryIdentity(after) ||
      before.size !== length ||
      after.size !== length ||
      info.mtimeMs !== before.mtimeMs ||
      before.mtimeMs !== after.mtimeMs
    )
      throw new Error("commit_merge_state_unavailable");
    return bytes.subarray(0, length).toString("utf8");
  } finally {
    fs.closeSync(descriptor);
  }
}
