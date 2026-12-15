/**
 * 現在Worktreeへ固定CommitをMergeし、親順序・Tree・途中状態を確認する。
 * @responsibility 業務採否やRef命名を持たずGit標準Mergeの技術結果だけを返す。
 * @trace ARCH-000009
 */
import { executeGit } from "./execute.ts";
import {
  isBranchName,
  isCommitId,
  readDirectBranchOid,
  observeCommittedSubmodules,
} from "./read.ts";
import {
  createWorktreeGitContext,
  getWorktree,
  observeWorkspaceGitTarget,
  readCommitMergeHead,
  workspaceWorktreeTarget,
} from "./worktree.ts";
import {
  type RepositoryGitLayout,
  readLooseBranchOid,
  verifyEntitySnapshot,
  verifySnapshot,
} from "./layout.ts";
import {
  getRepository,
  observeVerifiedRepositoryLayout,
  type Repository,
} from "./location.ts";
import type { WorkspaceMergeResult } from "./types.ts";
import { isCommitIdentity } from "./user.ts";
import {
  expandLocalSubmodules,
  missingWorkspaceSubmoduleCommits,
  observeWorkspaceSubmodules,
  prepareLocalSubmodules,
  workingDeclarationMatches,
  type WorkspaceSubmodule,
} from "./checkout.ts";
import { retireUndeclaredSubmodules } from "./submodule.ts";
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

/** 取り込みの入力。workspaceIdは取り込み先、sourceWorkspaceIdは取り込み元。 */
export type WorkspaceMergeRequest = Readonly<{
  workspaceId: string;
  sourceWorkspaceId: string;
  sourceCommit: string;
  /** マージコミットの作成者とコミッター（共有は連携した本人、単体はローカルのGit設定）。 */
  identity: Readonly<{ name: string; email: string }>;
}>;

/** 取り込み元の作業領域の先端が、指定したコミットのままかを観測する。 */
function observeMergeSource(
  repository: Repository,
  sourceWorkspaceId: string,
  sourceCommit: string,
): "current" | "changed" | "unknown" {
  if (sourceWorkspaceId === "direct") {
    // DirectはHEADが直接ブランチを指し、その先端が指定コミットであることを求める。
    try {
      return readPrimaryMergeTarget(repository).expectedTargetHead ===
        sourceCommit
        ? "current"
        : "changed";
    } catch (error) {
      return error instanceof Error &&
        error.message === "commit_merge_target_mismatch"
        ? "changed"
        : "unknown";
    }
  }
  const target = workspaceWorktreeTarget(sourceWorkspaceId);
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
    return "unknown";
  return observed.head === sourceCommit && observed.branchHead === sourceCommit
    ? "current"
    : "changed";
}

/** 取込先の作業ツリー・Git管理場所・HEADを読む文脈。DirectとIsolationの違いは配置とブランチの規則だけ。 */
function openMergeTarget(repository: Repository, workspaceId: string) {
  if (workspaceId === "direct") {
    const primary = readPrimaryMergeTarget(repository);
    const ctx = createWorktreeGitContext(repository, undefined, "merge");
    if (ctx.owner !== ctx.target) return null;
    const reference = `refs/heads/${primary.targetBranch}`;
    const run: MergeRun = (args, options) =>
      ctx.run(ctx.target, args, { reuseMergeLayout: true, ...options });
    return {
      directory: ctx.target,
      directRoot: ctx.owner,
      linked: false,
      worktree: repository,
      expectedHead: primary.expectedTargetHead,
      run,
      readTarget: () => {
        const layout = observeVerifiedRepositoryLayout(repository)?.layout;
        if (
          !layout ||
          layout.headReference !== reference ||
          layout.gitDirectory.realPath !== ctx.mergeDirectory?.()
        )
          return null;
        const head = readPrimaryDirectOid(layout, reference, false, (args) =>
          run(args),
        );
        return head ? { head, directory: layout.gitDirectory.realPath } : null;
      },
    };
  }
  // Isolationは専用ブランチ（crdd/workspace/<id>）のlinked worktreeを取込先にする。
  const target = workspaceWorktreeTarget(workspaceId);
  const ctx = createWorktreeGitContext(repository, target, "merge");
  const linked = getRepository(ctx.target, "placement");
  if (
    linked.status !== "completed" ||
    !linked.placement.linked ||
    linked.placement.directory !== ctx.target
  )
    return null;
  const run: MergeRun = (args, options) => ctx.run(ctx.target, args, options);
  const readTarget = () => {
    const observed = getWorktree(repository, target, "target");
    const facts = observed.observation;
    if (
      observed.status !== "completed" ||
      observed.relativePath !== target.relativePath ||
      !facts?.registered ||
      !facts.directoryPresent ||
      facts.locked ||
      facts.prunable ||
      !facts.head ||
      facts.head !== facts.branchHead
    )
      return null;
    const workspace = observeWorkspaceGitTarget(
      repository,
      workspaceId,
      facts.head,
    );
    return workspace.directory === ctx.target
      ? { head: facts.head, directory: workspace.gitDirectory }
      : null;
  };
  const before = readTarget();
  if (!before) return null;
  return {
    directory: ctx.target,
    directRoot: ctx.owner,
    linked: true,
    worktree: linked.capability,
    expectedHead: before.head,
    run,
    readTarget,
  };
}

type MergeRun = (
  args: readonly string[],
  options?: Readonly<{
    commitIdentity?: Readonly<{ name: string; email: string }>;
    locale?: "C";
  }>,
) => { status: number | null; stdout: string; stderr: string };

/** Gitがマージを始める前に、未コミットの変更とぶつかって止めたことを示す既知の文言（LC_ALL=C）。 */
const overwrittenByMerge =
  /^error: (?:Your local changes to the following files|The following untracked working tree files) would be overwritten by merge:$/mu;

/**
 * 指定した作業領域へ、別の作業領域（またはpullで取得した）コミットを通常のGitマージで取り込む。
 * @responsibility 取込先の配置・HEAD・途中マージを照合し、一度だけマージを発行して観測で結果を決める。
 * @trace ARCH-000009
 * @input workspaceId: 取込先。sourceCommit: 取り込むコミット。sourceIsCurrent: 取り込み元の先端の照合（pullでは取得済みの固定コミット）。
 *   retrieveChild: 手元にない子の版の取得（pullだけ）。expectedHead: 取込先のHEADの期待値（pullだけ）。
 * @returns merged・already_integrated・blocked・unconfirmed。
 * @effect 取込先の作業ツリー・Index・HEAD・ブランチと、追従する子の作業ツリーへ書き込む。通信しない（子の自動取得は呼出し元が渡した場合だけ）。
 * @failure 観測不能・結果を確かめられない場合はunconfirmed。
 */
export function mergeCommitIntoWorkspace(
  repository: Repository,
  workspaceId: string,
  sourceCommit: string,
  identity: Readonly<{ name: string; email: string }>,
  sourceIsCurrent: () => "current" | "changed" | "unknown",
  authorizeBeforeIssue: () => boolean,
  retrieveChild?: SubmoduleRetrieval,
  expectedHead?: string,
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
    if (!isCommitId(sourceCommit) || !isCommitIdentity(identity))
      return blocked("commit_merge_input_invalid");
    if (!authorizeBeforeIssue()) return blocked("not_authorized");
    const target = openMergeTarget(repository, workspaceId);
    if (!target) return blocked("commit_merge_target_changed");
    // pullでは利用者が見ていたHEADのままであることを取り込みの条件にする。
    if (expectedHead !== undefined && target.expectedHead !== expectedHead)
      return blocked("commit_merge_target_changed");
    if (target.expectedHead.length !== sourceCommit.length)
      return blocked("commit_merge_input_invalid");
    const { run, readTarget } = target;
    const source = sourceIsCurrent();
    if (source === "unknown") return unknown;
    if (source === "changed") return blocked("commit_merge_source_changed");
    const before = readTarget();
    if (!before || before.head !== target.expectedHead)
      return blocked("commit_merge_target_changed");
    if (readCommitMergeHead(before.directory) !== null)
      return blocked("commit_merge_in_progress");
    const indexBefore = run(["ls-files", "--stage", "-z"]);
    if (indexBefore.status !== 0) return unknown;
    // 取り込み前にgitlinkどおりだった子だけを、取り込み後の版へ追従させる。
    const childrenBefore = observeWorkspaceSubmodules(
      target.worktree,
      target.directory,
      before.directory,
      before.head,
      target.linked,
    )?.submodules;
    if (!authorizeBeforeIssue()) return blocked("not_authorized");
    started = true;
    const result = run(
      [
        "-c",
        "merge.renormalize=false",
        "-c",
        "merge.verifySignatures=false",
        // 子の作業ツリーはマージで動かさず、下の追従で条件付きで合わせる。
        "-c",
        "submodule.recurse=false",
        "merge",
        "--no-edit",
        "--no-autostash",
        "--no-gpg-sign",
        sourceCommit,
      ],
      { commitIdentity: identity, locale: "C" },
    );
    const after = readTarget();
    if (!after) return unknown;
    const pending = readCommitMergeHead(after.directory);
    if (result.status !== 0) {
      if (after.head === before.head && pending === sourceCommit) {
        const unmerged = run(["ls-files", "--unmerged", "-z"]);
        if (unmerged.status === 0 && unmerged.stdout.endsWith("\0"))
          return blocked("commit_merge_conflict");
      }
      // 未コミットの変更とぶつかってGitが始める前に止めた場合は、HEAD・MERGE_HEAD・Indexの内容が
      // 変わらないことを確かめたときだけ拒否とする（Indexのファイルは状態の更新で書き直され得る）。
      if (
        after.head === before.head &&
        pending === null &&
        overwrittenByMerge.test(result.stderr)
      ) {
        const indexAfter = run(["ls-files", "--stage", "-z"]);
        if (indexAfter.status === 0 && indexAfter.stdout === indexBefore.stdout)
          return blocked("commit_merge_worktree_changes");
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
    // 宣言から外れた子の残りと手元のコピーを、子の追従（Q10）より先に消す（H1）。
    const retiredSubmodules = retireUndeclaredSubmodules(
      {
        directory: target.directory,
        gitDirectory: after.directory,
        linked: target.linked,
      },
      before.head,
      after.head,
      authorizeBeforeIssue,
    );
    const staleSubmodules = followMergedSubmodules(
      {
        repository,
        worktree: target.worktree,
        directRoot: target.directRoot,
        root: target.directory,
        gitDirectory: after.directory,
        linked: target.linked,
      },
      before.head,
      after.head,
      childrenBefore ?? null,
      authorizeBeforeIssue,
      retrieveChild,
    );
    return {
      status: "merged",
      head: after.head,
      ...(staleSubmodules.length > 0 && { staleSubmodules }),
      ...(retiredSubmodules.length > 0 && { retiredSubmodules }),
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

/**
 * 作業領域どうしの取り込み。パスの作業領域（取込先）へ、別の作業領域の確定した先端を通常のGitマージで取り込む。
 * @responsibility DirectとIsolationを区別せず、取り込み元の先端の照合・取込先のブランチ規則・名義を揃える。
 * @trace ARCH-000009
 * @input request: 取込先・取り込み元・取り込むコミット・名義。authorizeBeforeIssue: 発行直前の認可。
 * @returns merged（staleSubmodulesは追従しなかった子、retiredSubmodulesは宣言から外れて残りと手元のコピーを処置した子）・
 *   already_integrated・blocked・unconfirmed。
 *   blockedの理由: not_authorized・commit_merge_input_invalid（同一の作業領域を含む）・commit_merge_source_changed・
 *   commit_merge_target_changed・commit_merge_in_progress・commit_merge_conflict・commit_merge_driver_unsupported・
 *   commit_merge_worktree_changes（未コミットの変更とぶつかりGitが始める前に止めた）。
 * @precondition 上位が取込先（とDirectの子を追従する場合はDirect）の書込みと排他している。
 * @effect 取込先のGit状態と追従する子の作業ツリーへ書き込む。宣言から外れた子の作業ツリーの残りと手元のコピーを消す（H1）。通信しない。
 * @failure 結果を観測で確かめられない場合はunconfirmed（commit_merge_outcome_unknown）。
 * @security 応答にURL・絶対パス・Gitの出力を含めない。
 */
export function mergeWorkspaceCommit(
  repository: Repository,
  request: WorkspaceMergeRequest,
  authorizeBeforeIssue: () => boolean,
): WorkspaceMergeResult {
  if (
    typeof request?.workspaceId !== "string" ||
    typeof request.sourceWorkspaceId !== "string" ||
    request.workspaceId === request.sourceWorkspaceId
  )
    return { status: "blocked", reason: "commit_merge_input_invalid" };
  try {
    if (request.workspaceId !== "direct")
      workspaceWorktreeTarget(request.workspaceId);
    if (request.sourceWorkspaceId !== "direct")
      workspaceWorktreeTarget(request.sourceWorkspaceId);
  } catch {
    return { status: "blocked", reason: "commit_merge_input_invalid" };
  }
  return mergeCommitIntoWorkspace(
    repository,
    request.workspaceId,
    request.sourceCommit,
    request.identity,
    () =>
      observeMergeSource(
        repository,
        request.sourceWorkspaceId,
        request.sourceCommit,
      ),
    authorizeBeforeIssue,
  );
}

/**
 * 手元のコピーにない子の版を取得する関数（pullの子の自動取得、Q10）。
 * name・relativePath・objectIdは取り込み後のHEADの宣言とgitlink。成否は呼出し後の観測で決める。
 */
export type SubmoduleRetrieval = (
  module: Readonly<{ name: string; relativePath: string; objectId: string }>,
) => void;

/** 追従の対象となる取込先の配置。 */
type FollowTarget = Readonly<{
  repository: Repository;
  worktree: Repository;
  directRoot: string;
  root: string;
  gitDirectory: string;
  linked: boolean;
}>;

/**
 * マージ後、gitlinkが変わった子のうち取り込み前にgitlinkどおりだった子を手元のコピーから追従させる。
 * @responsibility 人が別の版へ動かした子・手元に無い版・観測不能な子は動かさず、未更新として返す。
 * @trace ARCH-000009
 * @returns 追従を観測で確認できなかった子の相対Path。マージ結果は変えない。
 * @effect 取込先の子の作業ツリーとその管理領域（DirectはDirectの手元のコピー、Isolationは専用の管理領域）へ書き込む。
 *   追従自体は通信しない。retrieveが渡された場合だけ、手元にない版をその関数で取得する。
 * @invariant マージ前の版に無かった子（新しく追加された子）は、利用者の手動の展開に委ねて対象にしない。
 */
function followMergedSubmodules(
  target: FollowTarget,
  beforeHead: string,
  afterHead: string,
  before: readonly WorkspaceSubmodule[] | null,
  authorize: () => boolean,
  retrieve?: SubmoduleRetrieval,
) {
  const { repository, worktree, directRoot, root, gitDirectory, linked } =
    target;
  const previous = observeCommittedSubmodules(worktree, beforeHead);
  const next = observeCommittedSubmodules(worktree, afterHead);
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
  const followable = workingDeclarationMatches(worktree, root, afterHead)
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
  const readCurrent = () =>
    observeWorkspaceSubmodules(worktree, root, gitDirectory, afterHead, linked)
      ?.submodules;
  const isMissing = (row: WorkspaceSubmodule | undefined) => {
    try {
      return (
        row === undefined ||
        missingWorkspaceSubmoduleCommits(directRoot, [
          { ...row, state: "different" },
        ])
      );
    } catch {
      return true;
    }
  };
  if (followable.length > 0 && retrieve) {
    // pullでは、手元にない版の子だけを本人の資格で取得する（失敗した子は未更新として返る）。
    const current = readCurrent();
    for (const relativePath of followable) {
      const row = current?.find((entry) => entry.relativePath === relativePath);
      if (!row || !isMissing(row) || !authorize()) continue;
      try {
        retrieve({
          name: row.name,
          relativePath: row.relativePath,
          objectId: row.gitlink,
        });
      } catch {
        // 取得できなかった子は追従しない。
      }
    }
  }
  if (followable.length > 0) {
    const current = readCurrent();
    const ready = followable.filter((relativePath) => {
      const row = current?.find((entry) => entry.relativePath === relativePath);
      // 手元のコピーにない版や、外部コマンドを起動し得る設定の子は追従しない。
      return row !== undefined && !isMissing(row);
    });
    // 追従の書込みの直前に認可を確かめ直す。失効していれば動かさず未更新として返す。
    if (ready.length > 0 && authorize()) {
      if (linked) {
        // Isolationは専用の管理領域を通して、Directの手元のコピーから子を合わせる。
        let prepared: ReturnType<typeof prepareLocalSubmodules> = null;
        try {
          prepared = prepareLocalSubmodules(
            repository,
            directRoot,
            afterHead,
            authorize,
          );
        } catch {
          prepared = null;
        }
        for (const relativePath of ready) {
          if (!prepared || !authorize()) break;
          try {
            expandLocalSubmodules(
              root,
              directRoot,
              prepared,
              authorize,
              relativePath,
            );
          } catch {
            // 観測で未更新として返す。
          }
        }
      } else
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
  }
  // 終了値ではなく、子の版がgitlinkと一致したことを観測して追従済みとする。
  const after = readCurrent();
  // マージ前に未展開だった子は、利用者の手動の展開に委ねて未更新に含めない。
  return changed.filter(
    (relativePath) =>
      before.find((row) => row.relativePath === relativePath)?.state !==
        "unexpanded" &&
      after?.find((row) => row.relativePath === relativePath)?.state !==
        "matching",
  );
}
