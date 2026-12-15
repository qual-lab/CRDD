/**
 * Worktree固有IndexからのCommitを生成し、確定したHEADを確認する。
 * @responsibility Commitの技術結果。採用・Ref命名・結果保存は所有しない。
 * @trace ARCH-000009
 */
import { executeGit } from "./execute.ts";
import { isCommitId } from "./read.ts";
import {
  type RetiredSubmodule,
  retireUndeclaredSubmodules,
} from "./submodule.ts";
import { resolveRepositoryGitLayout } from "./layout.ts";
import { resolveVerifiedRepositoryRoot, type Repository } from "./location.ts";
import type { ChangesCommitRequest, ChangesResult } from "./types.ts";
import { isCommitIdentity } from "./user.ts";
import { observeWorkspaceGitTarget } from "./worktree.ts";

/**
 * 確認されたMessageで現在IndexをCommitし、Commit IDの読戻しまで結果へ含める。
 * コミットの成功後、宣言から外れた子の作業ツリーの残りと手元のコピーを取り込み・プルと同じ条件で消し、retiredSubmodulesで返す（H8）。
 * @trace ARCH-000009
 * @precondition Directのコミットでは、上位がDirectの実行枠と登録の排他を保持している（手元のコピーを消し得るため）。
 * @input authorize: 呼出し側の現在の認可（必須）。コミットの発行直前と、子を消す直前に確かめる。
 * @failure コミット発行前に認可が切れればEffectなしのblocked。コミット後に切れた場合、子は消さずkept_unauthorizedで返す。
 */
export function commitChanges(
  repository: Repository,
  request: ChangesCommitRequest,
  authorize: () => boolean,
): ChangesResult {
  const workspace =
    request.workspaceId === undefined
      ? null
      : observeWorkspaceGitTarget(repository, request.workspaceId);
  const root =
    workspace?.directory ?? resolveVerifiedRepositoryRoot(repository);
  if (root === null) throw Error("verified_repository_root_required");
  if (
    typeof request.message !== "string" ||
    request.message.trim().length === 0 ||
    /[\u0000\u007f]/u.test(request.message)
  )
    throw Error("change_publication_message_invalid");
  const identity = request.identity;
  if (identity !== undefined && !isCommitIdentity(identity))
    throw Error("change_publication_identity_invalid");
  const options = {
    configuration: "repository",
    ...(workspace && { gitDirectory: workspace.gitDirectory }),
  } as const;
  // 宣言から外れた子の整理（H8）に使う、コミット前のHEAD。未作成・観測不能はnull。
  const headBefore = executeGit(
    root,
    ["rev-parse", "--quiet", "--verify", "HEAD^{commit}"],
    options,
  );
  const beforeHead =
    !headBefore.error &&
    !headBefore.signal &&
    headBefore.status === 0 &&
    isCommitId(headBefore.stdout.toString("ascii").trim())
      ? headBefore.stdout.toString("ascii").trim()
      : null;
  if (!authorize())
    return Object.freeze({
      status: "blocked",
      reason: "repository_action_not_authorized",
      effectIssued: false,
      revisionIdentity: null,
    });
  const execution = executeGit(
    root,
    [
      "commit",
      "--quiet",
      ...(identity ? [`--author=${identity.name} <${identity.email}>`] : []),
      "--message",
      request.message,
    ],
    {
      ...options,
      ...(identity && {
        commitIdentity: { name: identity.name, email: identity.email },
      }),
    },
  );
  let current = true;
  try {
    workspace?.check();
  } catch {
    current = false;
  }
  const unknown = !current || !!execution.error || !!execution.signal;
  let status: ChangesResult["status"] = unknown
    ? "unknown"
    : execution.status === 0
      ? "completed"
      : "blocked";
  let reason = unknown
    ? "revision_creation_unknown"
    : execution.status === 0
      ? "revision_created"
      : "revision_creation_rejected";
  let revisionIdentity: string | null = null;
  if (status === "completed") {
    try {
      const observed = executeGit(root, ["rev-parse", "HEAD"], options);
      const value = observed.stdout.toString("utf8").trim();
      workspace?.check();
      if (
        observed.error ||
        observed.signal ||
        observed.status !== 0 ||
        !isCommitId(value)
      )
        throw new Error("revision_identity_unknown");
      revisionIdentity = value;
    } catch {
      status = "unknown";
      reason = "revision_identity_unknown";
    }
  }
  // コミットの成功後、コミット前のHEADで宣言され新しいHEADで宣言されない子の残りと手元のコピーを、
  // 取り込み・プルと同じ条件で消す（H8）。コミットの結果は変えない。
  let retiredSubmodules: readonly RetiredSubmodule[] = [];
  if (status === "completed" && revisionIdentity !== null) {
    const stillCurrent = () => {
      try {
        if (workspace) workspace.check();
        else if (resolveVerifiedRepositoryRoot(repository) !== root)
          return false;
        return true;
      } catch {
        return false;
      }
    };
    try {
      retiredSubmodules = retireUndeclaredSubmodules(
        {
          directory: root,
          gitDirectory:
            workspace?.gitDirectory ??
            resolveRepositoryGitLayout(root).gitDirectory.realPath,
          linked: workspace !== null,
        },
        beforeHead,
        revisionIdentity,
        authorize,
        stillCurrent,
      );
    } catch {
      retiredSubmodules = [];
    }
  }
  return Object.freeze({
    status,
    reason,
    effectIssued: true,
    revisionIdentity,
    ...(retiredSubmodules.length > 0 && { retiredSubmodules }),
  });
}
