/**
 * 作業領域で上流を取得し、取得したコミットを取り込む（プル）。
 * @responsibility 上流の取得（fetch.ts）と取り込み（merge.ts）を、取り込むコミットを一度だけ確定してつなぐ。取得・取り込みの判定そのものは各所有者に残す。
 * @trace ARCH-000009
 * @boundary ローカルGitと、Gitが行う外部通信（https・ssh）。認可と排他は上位が所有する。
 * @security URL・トークン・Gitの出力を応答と例外へ含めない。
 */
import { isCommitId, readWorkingDeclaration } from "./read.ts";
import {
  fetchUpstream,
  type GitRetrievalCredential,
  type RetrievalFailure,
  retrieveSubmoduleSource,
} from "./fetch.ts";
import type { Repository } from "./location.ts";
import { mergeCommitIntoWorkspace, type SubmoduleRetrieval } from "./merge.ts";
import { readCurrentRemoteTarget, selectRemoteWorktree } from "./remote.ts";
import type { WorkspaceMergeResult } from "./types.ts";
import { isCommitIdentity } from "./user.ts";

/** プルの結果。取り込みの結果（/mergeと同じ形）か、取得を止めた理由。 */
export type WorkspacePullResult = WorkspaceMergeResult | RetrievalFailure;

const targetUnavailable = Object.freeze({
  status: "blocked",
  reason: "retrieval_target_unavailable",
}) as RetrievalFailure;

/**
 * 作業領域で上流を取得し、取得したコミットを既存のマージ処理で取り込む（git pull は使わない）。
 * @responsibility 取得の後に取り込むコミットを一度だけ確定し、/mergeと同じ判定・子の追従・名義で取り込む。
 * @trace ARCH-000009
 * @input request.revisionIdentity: 利用者が見ていた作業領域のHEAD。identity: マージの名義。
 * @returns /mergeと同じ形（merged・already_integrated・blocked・unconfirmed）か、取得を止めた理由。
 *   追従する子のうち手元にない版は、同じ資格で自動取得し（Q10）、できなかった子はstaleSubmodulesで返す。
 * @precondition 上位が作業領域（と子を取得・追従する場合はDirect）の書込みと排他している。
 * @effect 上流の追跡参照、作業領域のGit状態、追従する子とDirectの子の手元のコピーへ書き込む。外部と通信する。
 * @failure 取得・取り込みの結果を確かめられない場合はunconfirmed。
 */
export function pullWorkspaceUpstream(
  repository: Repository,
  request: Readonly<{
    workspaceId: string;
    revisionIdentity: string;
    identity: Readonly<{ name: string; email: string }>;
  }>,
  credential: GitRetrievalCredential,
  authorize: () => boolean,
): WorkspacePullResult {
  if (
    typeof request?.workspaceId !== "string" ||
    !isCommitId(request.revisionIdentity) ||
    !isCommitIdentity(request.identity)
  )
    return { status: "blocked", reason: "commit_merge_input_invalid" };
  let current: ReturnType<typeof selectRemoteWorktree>;
  try {
    current = selectRemoteWorktree(repository, request.workspaceId);
  } catch {
    return targetUnavailable;
  }
  if (
    readCurrentRemoteTarget(current.run, false).revisionIdentity !==
    request.revisionIdentity
  )
    return { status: "blocked", reason: "commit_merge_target_changed" };
  const fetched = fetchUpstream(
    repository,
    request.workspaceId,
    credential,
    authorize,
  );
  if (fetched.status !== "fetched") return fetched;
  const directRoot =
    request.workspaceId === "direct"
      ? fetched.directory
      : selectRemoteWorktree(repository, "direct").directory;
  // 追従する子の取得先は、取り込み後の作業ツリーの宣言のURL（N2・N3）。
  const retrieveChild: SubmoduleRetrieval = ({
    name,
    relativePath,
    objectId,
  }) => {
    const declared = readWorkingDeclaration(fetched.directory)?.get(name);
    if (!declared || declared.path !== relativePath) return;
    retrieveSubmoduleSource(
      directRoot,
      { name, declaredUrl: declared.url, revision: objectId },
      credential,
      authorize,
    );
  };
  return mergeCommitIntoWorkspace(
    repository,
    request.workspaceId,
    fetched.revision,
    request.identity,
    () => "current",
    authorize,
    retrieveChild,
    request.revisionIdentity,
  );
}
