/**
 * 対象Workspaceの変更・差分と、パスを選ぶステージ操作を表示する。
 * @responsibility 選択した作業領域の差分を表示し、利用者が指定したパスのGit操作を送信する。
 * @packageDocumentation
 * @trace ARCH-000012
 * @boundary 検査済みの同Origin応答と、明示操作の同Origin要求だけを扱う。
 */
import type { RegisteredWorkspaceChanges } from "@qual-lab/crdd-server";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { readWorkbenchConnectionGeneration } from "../api/connection.ts";
import {
  requestRepositoryMutation,
  requestWorkspaceGitOperation,
  requestWorkspaceSubmoduleExpand,
  type WorkspaceGitBlockedReason,
  type WorkspaceGitOperation,
  type WorkspaceGitOperationResult,
  type WorkspaceSubmoduleExpansion,
} from "../api/mutations.ts";
import {
  createWorkspaceCommitSubmission,
  createWorkspaceIndexSubmission,
  createWorkspacePushSubmission,
  readWorkspaceGitResult,
  readWorkspaceStagingDiff,
  readWorkspaceTree,
  retiredSubmoduleMessage,
  workspaceGitRejectionMessage,
} from "../api/repository.ts";
import {
  readWorkspaceChanges,
  readWorkspaceDiff,
  readWorkspaceStatus,
  readWorkspaceSubmodules,
  type WorkspaceSubmoduleRow,
  type WorkspaceSubmodules as WorkspaceSubmoduleList,
} from "../api/view.ts";
import { GitHostConnectionLink } from "./connection.tsx";

type WorkspaceReadContext = Readonly<{
  repositoryId: string;
  browserSession: boolean;
  connection: number;
}>;
type DiffSelection = Readonly<{
  comparison: "committed" | "staged" | "unstaged";
  path: string;
}>;

/** 作業領域のGit操作が止まった理由ごとの、利用者向けの対処の案内。 @trace ARCH-000012 */
export const workspaceGitReasonMessages: Readonly<
  Record<WorkspaceGitBlockedReason, string>
> = {
  commit_merge_input_invalid:
    "取り込みの指定が正しくありません。作業領域を選び直してください。",
  retrieval_input_invalid: "取得の指定が正しくありません。",
  workspace_submodule_invalid_input:
    "子の指定が正しくありません。パス・URL・版の書き方を確認してください。",
  retrieval_not_authorized:
    "この取得先から取得する権限を確認できませんでした。Gitホストの連携と、取得先のリポジトリへのアクセス権を確認してください。",
  workspace_submodule_not_found:
    "指定した子は見つかりませんでした。子の一覧を更新してください。",
  commit_merge_source_changed:
    "取り込み元のコミットが表示した後に変わったため、取り込んでいません。変更一覧を更新してからやり直してください。",
  commit_merge_target_changed:
    "取り込み先の状態が表示した後に変わったため、取り込んでいません。変更一覧を更新してからやり直してください。",
  commit_merge_in_progress:
    "取り込み先はマージの途中です。競合したファイルを直してステージし、コミットしてマージを完了してからやり直してください。",
  commit_merge_conflict:
    "競合したため、取り込み先の作業ツリーにマージの途中の状態を残しました。競合したファイルを直してステージし、コミットするとマージが完了します（通常の単発Task（Objectiveに属さないTask）で直すこともできます）。",
  commit_merge_driver_unsupported:
    "この作業領域に設定されたマージの方法（merge driver）には対応していないため、取り込んでいません。",
  commit_merge_worktree_changes:
    "取り込み先に未コミットの変更があり、マージで上書きされるため取り込んでいません。先に取り込み先の変更をコミットしてからやり直してください。",
  retrieval_upstream_not_configured:
    "この作業領域のブランチに同名の上流ブランチが設定されていないため、取得していません。",
  workspace_submodule_conflict:
    "同じパスまたは名前の子（中断・競合で残った手元のコピーを含む）がすでにあるか、名前が別の子を含むため、処置していません。",
  workspace_submodule_changed:
    "子に未コミットの変更があるため、処置していません。子の中の変更を片付けてからやり直してください。",
  workspace_submodule_declaration_unsupported:
    "この子の宣言（.gitmodules）の書き方には対応していないため、処置していません。",
  retrieval_url_unsupported:
    "このURLからは取得できません。共有では連携済みホストのHTTPS URLと相対URL（./ や ../ で始まる）、単体ではhttps・ssh・相対URLが使えます。",
  retrieval_revision_unavailable:
    "指定した版が取得先に見つかりませんでした。完全なコミットIDか、取得先のブランチ名を確認してください。",
  retrieval_rejected:
    "取得先が通信を拒否したか、取得先を使えませんでした。URLと権限を確認してください。",
  remote_host_unverified:
    "接続先のホストを確認できないため、通信していません。手元の端末で一度そのホストへ接続し、ホストを確認してからやり直してください（例: ssh -T git@github.com）。",
  remote_authentication_failed:
    "接続先で認証できなかったため、通信していません。SSH鍵をssh-agentに登録しているか、接続先の資格情報を確認してください。",
  workspace_submodule_unconfirmed:
    "子の状態を確かめられなかったため、処置していません。子の.gitがディレクトリの従来形式の場合は扱えません。子の状態を確認してください。",
  git_commit_identity_unavailable:
    "コミットの名義（名前とメール）を確認できなかったため、取り込んでいません。共有ではGitHubの連携、単体では git config の user.name と user.email を確認してください。",
};

const workspaceGitOutcomeMessages = {
  git_host_link_required:
    "このセッションではGitHubが未連携です。操作は実行していません。",
  busy: "作業領域が使用中のため始まりませんでした。少し待ってから再試行できます。",
  missing: "作業領域が見つかりませんでした。作業領域一覧を更新してください。",
  rejected: "操作は拒否されました。権限と現在の状態を確認してください。",
  unavailable:
    "作業領域を確認できませんでした。再送せず、現在の状態を確認してください。",
  unknown:
    "結果を確認できません。同じ操作を再送せず、変更一覧・子の一覧と git status で現在の状態を確認してください。",
} as const;

/** 作業領域のGit操作の結果を、利用者向けの一文にする。 @trace ARCH-000012 */
export function workspaceGitResultMessage(
  kind: WorkspaceGitOperation["kind"],
  result: WorkspaceGitOperationResult,
): string {
  switch (result.status) {
    case "blocked":
      return result.conflict
        ? `${workspaceGitReasonMessages[result.reason]}衝突した子: ${result.conflict.name}${result.conflict.path === null ? "（手元のコピーだけが残っています）" : `（パス ${result.conflict.path}）`}`
        : workspaceGitReasonMessages[result.reason];
    case "merged": {
      const done =
        kind === "pull"
          ? "上流のコミットを取り込みました。"
          : "表示中のコミットを取り込み先へ取り込みました。";
      return [
        done,
        result.staleSubmodules.length > 0
          ? `次の子は新しい版へそろえていません（取り込む前に別の版だった、または新しい版が手元にない）: ${result.staleSubmodules.join(", ")}`
          : "",
        retiredSubmoduleMessage(result.retiredSubmodules),
      ].join("");
    }
    case "already_integrated":
      return kind === "pull"
        ? "上流のコミットはすでに取り込まれています。"
        : "表示中のコミットはすでに取り込み先に取り込まれています。";
    case "fetched":
      return `上流（${result.branch}）を取得しました。上流の先端は ${result.revision} です。作業ツリーは変えていません。取り込むにはプルしてください。`;
    case "completed":
      return kind === "addSubmodule"
        ? "子を追加しました。ステージはしていません。.gitmodules と子のパスをステージしてコミットしてください（コミットするまで、この作業領域ではTaskを始められません）。"
        : kind === "updateSubmodule"
          ? `子の版を ${result.head ?? ""} に切り替えました。親のステージはしていません。子のパスをステージしてコミットし、必要なら同じ作業領域の通常の単発Taskで親側を手直ししてください。`
          : kind === "removeSubmodule"
            ? "子を外しました（作業ツリーの子と手元のコピーも消しました）。ステージはしていません。.gitmodules と子のパスの削除をステージしてコミットしてください。"
            : "子の記録された版を手元のコピーへ取得しました。「記録された版へ展開」で展開できます。";
    default:
      return workspaceGitOutcomeMessages[result.status];
  }
}

export function WorkspaceDiffView({
  repositoryId,
  workspaceId,
  browserSession,
  connection,
  actionToken,
  canCommit,
  canPush,
  refreshRepository,
  mergeTargets,
  onMerge,
}: WorkspaceReadContext &
  Readonly<{
    workspaceId: string;
    actionToken?: string;
    canCommit?: boolean;
    canPush?: boolean;
    refreshRepository?: (signal: AbortSignal) => Promise<void>;
    /** 取り込み先に選べる作業領域（自分以外）。先頭が既定。 */
    mergeTargets?: readonly Readonly<{ workspaceId: string; label: string }>[];
    onMerge?: (targetWorkspaceId: string, sourceCommit: string) => void;
  }>) {
  const [mergeTarget, setMergeTarget] = useState("");
  const selectedMergeTarget = mergeTargets?.some(
    ({ workspaceId: id }) => id === mergeTarget,
  )
    ? mergeTarget
    : (mergeTargets?.[0]?.workspaceId ?? "");
  const [revision, setRevision] = useState(0);
  const [observed, setObserved] = useState<{
    revision: number;
    value: RegisteredWorkspaceChanges | null;
  }>();
  const [selection, setSelection] = useState<DiffSelection | null>(null);
  const [indexBusy, setIndexBusy] = useState(false);
  const [indexNotice, setIndexNotice] = useState("");
  const [linkRequired, setLinkRequired] = useState(false);
  const [commitMessage, setCommitMessage] = useState("");
  const [publication, setPublication] = useState<{
    revision: number;
    target: Awaited<
      ReturnType<typeof readWorkspaceStatus>
    >["publicationTarget"];
  }>();
  const target =
    publication?.revision === revision ? publication.target : undefined;
  const confirmedTarget =
    target?.status === "available" &&
    target.destination &&
    target.destinationIdentity &&
    target.branch &&
    target.branch === target.localBranch &&
    target.destination !== "." &&
    target.revisionIdentity
      ? {
          destination: target.destination,
          destinationIdentity: target.destinationIdentity,
          branch: target.branch,
          revisionIdentity: target.revisionIdentity,
        }
      : null;
  // 取得・プルは、ブランチと同名の上流が観測できる場合だけ（pushと同じ上流の条件）。
  const upstreamBranch =
    target?.status === "available" &&
    target.branch &&
    target.branch === target.localBranch
      ? target.branch
      : null;
  const indexRequest = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => indexRequest.current?.abort(), []);
  /** 子の追加・切替え等で作業領域が変わった後に、変更一覧と（Directなら）リポジトリの表示を読み直す。 */
  const refreshAfterChange = async (signal: AbortSignal) => {
    setSelection(null);
    setRevision((value) => value + 1);
    if (workspaceId !== "direct" || !refreshRepository) return;
    try {
      await refreshRepository(signal);
    } catch {
      if (!signal.aborted && connection === readWorkbenchConnectionGeneration())
        setIndexNotice(
          (notice) =>
            `${notice} リポジトリの現在の状態を取得できませんでした。`,
        );
    }
  };
  const submitWorkspaceGit = async (operation: WorkspaceGitOperation) => {
    if (
      !actionToken ||
      indexRequest.current ||
      connection !== readWorkbenchConnectionGeneration()
    )
      return;
    const owned = new AbortController();
    indexRequest.current = owned;
    setIndexBusy(true);
    setIndexNotice(
      operation.kind === "fetch"
        ? "上流を取得しています。"
        : "上流をプルしています。",
    );
    setLinkRequired(false);
    const result = await requestWorkspaceGitOperation(
      repositoryId,
      operation,
      actionToken,
      owned.signal,
      browserSession,
    );
    if (
      owned.signal.aborted ||
      connection !== readWorkbenchConnectionGeneration()
    ) {
      indexRequest.current = null;
      return;
    }
    setLinkRequired(result.status === "git_host_link_required");
    setIndexNotice(workspaceGitResultMessage(operation.kind, result));
    await refreshAfterChange(owned.signal);
    indexRequest.current = null;
    if (connection === readWorkbenchConnectionGeneration()) setIndexBusy(false);
  };
  const submitGit = async (
    operation: "prepare" | "unprepare" | "commit" | "push",
    input: string,
  ) => {
    if (
      !actionToken ||
      (operation === "push" && !confirmedTarget) ||
      indexRequest.current ||
      connection !== readWorkbenchConnectionGeneration()
    )
      return;
    const owned = new AbortController();
    indexRequest.current = owned;
    setIndexBusy(true);
    setIndexNotice("");
    setLinkRequired(false);
    let status: "completed" | "blocked" | "unknown" = "unknown";
    let refusalMessage: string | null = null;
    let unlinked = false;
    let retired = "";
    try {
      const submission =
        operation === "commit"
          ? createWorkspaceCommitSubmission(
              repositoryId,
              workspaceId,
              input,
              actionToken,
            )
          : operation === "push" && confirmedTarget
            ? createWorkspacePushSubmission(
                repositoryId,
                workspaceId,
                confirmedTarget,
                actionToken,
                browserSession,
              )
            : createWorkspaceIndexSubmission(
                operation === "unprepare" ? "unprepare" : "prepare",
                repositoryId,
                workspaceId,
                input,
                actionToken,
              );
      const response = await requestRepositoryMutation(
        submission.request,
        owned.signal,
        browserSession,
      );
      const result = await readWorkspaceGitResult(submission, response);
      status = result.status;
      refusalMessage = workspaceGitRejectionMessage(result.reason);
      retired = retiredSubmoduleMessage(result.retiredSubmodules ?? []);
      unlinked = result.reason === "git_host_link_required";
    } catch {
      // 更新が不明でも自動再送せず、同じ作業領域の現在の状態を読み直す。
    }
    const currentConnection = () =>
      !owned.signal.aborted &&
      connection === readWorkbenchConnectionGeneration();
    if (!currentConnection()) {
      indexRequest.current = null;
      return;
    }
    const commit = operation === "commit";
    setLinkRequired(unlinked);
    if (status === "completed" && commit) setCommitMessage("");
    setIndexNotice(
      refusalMessage ??
        (status === "completed"
          ? commit
            ? `コミットしました。${retired}`
            : operation === "push"
              ? "送信先への反映を確認しました。"
              : "ステージの変更を反映しました。"
          : status === "blocked"
            ? commit
              ? "コミットは拒否されました。"
              : operation === "push"
                ? "コミットの送信は拒否されました。"
                : "ステージの変更は拒否されました。"
            : "結果を確認できませんでした。再送せず、変更一覧を更新します。"),
    );
    setSelection(null);
    setRevision((value) => value + 1);
    if (commit && status !== "blocked" && refreshRepository) {
      try {
        await refreshRepository(owned.signal);
      } catch {
        if (currentConnection())
          setIndexNotice(
            (notice) => `${notice} 公開先の現在状態を取得できませんでした。`,
          );
      }
    }
    indexRequest.current = null;
    if (currentConnection()) setIndexBusy(false);
  };
  useEffect(() => {
    if (connection !== readWorkbenchConnectionGeneration()) return;
    const abort = new AbortController();
    const publish = (value: RegisteredWorkspaceChanges | null) => {
      if (
        !abort.signal.aborted &&
        connection === readWorkbenchConnectionGeneration()
      )
        setObserved({ revision, value });
    };
    void readWorkspaceChanges(
      repositoryId,
      workspaceId,
      abort.signal,
      browserSession,
    ).then(publish, () => publish(null));
    return () => abort.abort();
  }, [repositoryId, workspaceId, browserSession, connection, revision]);
  useEffect(() => {
    if (!canPush) return;
    const abort = new AbortController();
    void readWorkspaceStatus(
      repositoryId,
      workspaceId,
      abort.signal,
      browserSession,
    ).then(
      ({ publicationTarget }) => {
        if (
          !abort.signal.aborted &&
          connection === readWorkbenchConnectionGeneration()
        )
          setPublication({ revision, target: publicationTarget });
      },
      () => {},
    );
    return () => abort.abort();
  }, [
    canPush,
    repositoryId,
    workspaceId,
    browserSession,
    connection,
    revision,
  ]);
  const current = observed?.revision === revision ? observed : undefined;
  const changes = current?.value;
  const categories = changes
    ? ([
        {
          label: "コミット済み",
          paths: changes.committedPaths,
          comparison: "committed",
          indexOperation: null,
        },
        {
          label: "ステージ済み",
          paths: changes.stagedPaths,
          comparison: "staged",
          indexOperation: "unprepare",
        },
        {
          label: "未ステージ",
          paths: changes.workingPaths,
          comparison: "unstaged",
          indexOperation: "prepare",
        },
        {
          label: "未追跡",
          paths: changes.untrackedPaths,
          comparison: null,
          indexOperation: "prepare",
        },
      ] as const)
    : [];
  return (
    <section>
      <h3>作業領域の変更</h3>
      {indexNotice && (
        <p role="status">
          {indexNotice}
          {linkRequired && (
            <>
              {" "}
              <GitHostConnectionLink />
            </>
          )}
        </p>
      )}
      <button
        type="button"
        onClick={() => {
          setSelection(null);
          setRevision((value) => value + 1);
        }}
      >
        変更一覧を更新
      </button>
      {!current ? (
        <p>変更一覧を取得しています。</p>
      ) : !changes ? (
        <p>変更一覧を確認できません。</p>
      ) : (
        <>
          <p>
            作業領域のコミット: <code>{changes.head}</code>
          </p>
          <p>
            未コミットの差分はHEADから作業ツリーまでの正味です。未追跡ファイルの本文は表示しません。
          </p>
          {canCommit && actionToken && changes.stagedPaths.length > 0 && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!indexBusy && commitMessage.trim())
                  void submitGit("commit", commitMessage);
              }}
            >
              <label>
                コミットメッセージ
                <textarea
                  maxLength={4096}
                  required
                  value={commitMessage}
                  disabled={indexBusy}
                  onChange={(event) => setCommitMessage(event.target.value)}
                />
              </label>
              <button
                type="submit"
                disabled={indexBusy || !commitMessage.trim()}
              >
                ステージ済みの変更をコミット
              </button>
            </form>
          )}
          {onMerge && mergeTargets && mergeTargets.length > 0 && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!indexBusy && selectedMergeTarget)
                  onMerge(selectedMergeTarget, changes.head);
              }}
            >
              <label>
                取り込み先
                <select
                  value={selectedMergeTarget}
                  disabled={indexBusy}
                  onChange={(event) => setMergeTarget(event.target.value)}
                >
                  {mergeTargets.map(({ workspaceId: id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" disabled={indexBusy}>
                取り込む
              </button>
              <p>
                表示中のコミットを、選んだ作業領域へ通常のマージで取り込みます。競合した場合は、取り込み先の作業ツリーに途中の状態が残ります。
              </p>
            </form>
          )}
          {canPush &&
            actionToken &&
            (confirmedTarget?.revisionIdentity === changes.head ? (
              <form
                key={JSON.stringify(confirmedTarget)}
                onSubmit={(event) => {
                  event.preventDefault();
                  if (
                    browserSession ||
                    new FormData(event.currentTarget).get("humanConfirmed") ===
                      "yes"
                  )
                    void submitGit("push", "");
                }}
              >
                <p>
                  送信先:{" "}
                  <code>
                    {confirmedTarget.destination}/{confirmedTarget.branch}
                  </code>
                </p>
                {browserSession ? (
                  <p>登録済みoriginの実行時点の上流ブランチへ送信します。</p>
                ) : (
                  <label>
                    <input
                      type="checkbox"
                      name="humanConfirmed"
                      value="yes"
                      required
                    />
                    表示中のコミットをこの送信先へ送ることを確認しました
                  </label>
                )}
                <button type="submit" disabled={indexBusy}>
                  コミットを送信
                </button>
              </form>
            ) : (
              <p>この作業領域のブランチに対応する送信先を確認できません。</p>
            ))}
          {canPush &&
            actionToken &&
            target &&
            (upstreamBranch ? (
              <div>
                <p>
                  上流: <code>{upstreamBranch}</code>
                  （作業領域のブランチと同名の上流ブランチ）
                </p>
                <button
                  type="button"
                  disabled={indexBusy}
                  onClick={() =>
                    void submitWorkspaceGit({ kind: "fetch", workspaceId })
                  }
                >
                  リモートから取得
                </button>
                <button
                  type="button"
                  disabled={indexBusy}
                  onClick={() =>
                    void submitWorkspaceGit({
                      kind: "pull",
                      workspaceId,
                      revisionIdentity: changes.head,
                    })
                  }
                >
                  プル
                </button>
                <p>
                  「リモートから取得」は上流の最新を取得するだけで、作業ツリーは変えません。「プル」は取得した上流を表示中のコミット（
                  <code>{changes.head}</code>
                  ）へ通常のマージで取り込みます。競合した場合は作業ツリーに途中の状態が残ります。
                </p>
              </div>
            ) : (
              <p>
                この作業領域のブランチと同名の上流ブランチを確認できないため、取得・プルはできません。
              </p>
            ))}
          {categories.map(({ label, paths, comparison, indexOperation }) => (
            <section key={label}>
              <h4>{label}</h4>
              {paths.length === 0 ? (
                <p>変更なし</p>
              ) : (
                <ul>
                  {paths.map((path) => (
                    <li key={path}>
                      {comparison ? (
                        <button
                          type="button"
                          onClick={() => setSelection({ comparison, path })}
                        >
                          {path}
                        </button>
                      ) : (
                        <code>{path}</code>
                      )}
                      {actionToken && indexOperation && (
                        <button
                          type="button"
                          disabled={indexBusy}
                          onClick={() => void submitGit(indexOperation, path)}
                        >
                          {indexOperation === "prepare"
                            ? "ステージ"
                            : "ステージを解除"}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
          {selection && (
            <WorkspaceDiffPatch
              key={JSON.stringify([selection.comparison, selection.path])}
              repositoryId={repositoryId}
              browserSession={browserSession}
              connection={connection}
              changes={changes}
              selection={selection}
            />
          )}
        </>
      )}
      <WorkspaceFileTree
        repositoryId={repositoryId}
        workspaceId={workspaceId}
        browserSession={browserSession}
        connection={connection}
        revision={revision}
      />
      <WorkspaceSubmodules
        repositoryId={repositoryId}
        workspaceId={workspaceId}
        browserSession={browserSession}
        connection={connection}
        refresh={revision}
        {...(actionToken && { actionToken })}
        canRetrieve={!!canPush}
        onChanged={(signal) => refreshAfterChange(signal)}
      />
    </section>
  );
}

/**
 * 選択した作業領域のファイルツリーと、選んだファイルのステージ境界の差分を表示する。
 * @trace ARCH-000012
 */
function WorkspaceFileTree({
  repositoryId,
  workspaceId,
  browserSession,
  connection,
  revision,
}: WorkspaceReadContext & Readonly<{ workspaceId: string; revision: number }>) {
  const [location, setLocation] = useState({ directory: "", cursor: "" });
  const [file, setFile] = useState("");
  const scope = JSON.stringify([location, revision]);
  const [tree, setTree] = useState<{
    scope: string;
    value: Awaited<ReturnType<typeof readWorkspaceTree>>["tree"] | null;
  }>();
  useEffect(() => {
    if (connection !== readWorkbenchConnectionGeneration()) return;
    const abort = new AbortController();
    const publish = (
      value: Awaited<ReturnType<typeof readWorkspaceTree>>["tree"] | null,
    ) => {
      if (
        !abort.signal.aborted &&
        connection === readWorkbenchConnectionGeneration()
      )
        setTree({ scope, value });
    };
    void readWorkspaceTree(
      repositoryId,
      workspaceId,
      location.directory,
      location.cursor,
      abort.signal,
      browserSession,
    ).then(
      ({ tree }) => publish(tree),
      () => publish(null),
    );
    return () => abort.abort();
  }, [repositoryId, workspaceId, browserSession, connection, location, scope]);
  const current = tree?.scope === scope ? tree : undefined;
  const open = (directory: string, cursor = "") => {
    setFile("");
    setLocation({ directory, cursor });
  };
  return (
    <section className="repository-browser">
      <h4>ファイルツリー</h4>
      {!current ? (
        <p>ファイルツリーを取得しています。</p>
      ) : !current.value ? (
        <p>ファイルツリーを確認できません。空として扱いません。</p>
      ) : (
        <>
          <nav className="repository-breadcrumb">
            {current.value.directory ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const directory = current.value?.directory ?? "";
                    open(
                      directory.slice(
                        0,
                        Math.max(0, directory.lastIndexOf("/")),
                      ),
                    );
                  }}
                >
                  ← 親フォルダ
                </button>
                <strong>{current.value.directory}</strong>
              </>
            ) : (
              <strong>作業領域のルート</strong>
            )}
          </nav>
          {current.value.entries.length === 0 ? (
            <p>このフォルダの表示対象は0件です。</p>
          ) : (
            <ul className="repository-tree">
              {current.value.entries.map((entry) => (
                <li key={entry.path}>
                  <button
                    type="button"
                    onClick={() =>
                      entry.kind === "directory"
                        ? open(entry.path)
                        : setFile(entry.path)
                    }
                  >
                    <span aria-hidden="true">
                      {entry.kind === "directory" ? "▸" : "·"}
                    </span>
                    <code>{entry.name}</code>
                  </button>
                  <small>
                    {[
                      entry.prepared ? "ステージ済み" : "",
                      entry.working ? "未ステージ" : "",
                      entry.unregistered ? "未追跡" : "",
                    ]
                      .filter(Boolean)
                      .join(" / ") || "変更なし"}
                  </small>
                </li>
              ))}
            </ul>
          )}
          {current.value.nextCursor !== null && (
            <button
              type="button"
              onClick={() =>
                open(location.directory, current.value?.nextCursor ?? "")
              }
            >
              次の項目
            </button>
          )}
        </>
      )}
      {file && (
        <WorkspaceStagingPatch
          key={JSON.stringify([file, revision])}
          repositoryId={repositoryId}
          workspaceId={workspaceId}
          browserSession={browserSession}
          connection={connection}
          path={file}
        />
      )}
    </section>
  );
}

function WorkspaceStagingPatch({
  repositoryId,
  workspaceId,
  browserSession,
  connection,
  path,
}: WorkspaceReadContext & Readonly<{ workspaceId: string; path: string }>) {
  const [diff, setDiff] = useState<Awaited<
    ReturnType<typeof readWorkspaceStagingDiff>
  > | null>();
  useEffect(() => {
    if (connection !== readWorkbenchConnectionGeneration()) return;
    const abort = new AbortController();
    const publish = (
      value: Awaited<ReturnType<typeof readWorkspaceStagingDiff>> | null,
    ) => {
      if (
        !abort.signal.aborted &&
        connection === readWorkbenchConnectionGeneration()
      )
        setDiff(value);
    };
    void readWorkspaceStagingDiff(
      repositoryId,
      workspaceId,
      path,
      abort.signal,
      browserSession,
    ).then(publish, () => publish(null));
    return () => abort.abort();
  }, [repositoryId, workspaceId, path, browserSession, connection]);
  return (
    <section className="repository-diff">
      <h5>
        <code>{path}</code>
      </h5>
      {diff === undefined ? (
        <p>差分を取得しています。</p>
      ) : diff === null ? (
        <p>差分を観測できません。</p>
      ) : (
        <>
          {diff.untracked && (
            <p>
              未追跡ファイルの本文は表示しません。ステージしてから差分を確認してください。
            </p>
          )}
          <h6>ステージ済み</h6>
          <pre className="table-scroll">{diff.stagedPatch || "差分なし"}</pre>
          <h6>未ステージ</h6>
          <pre className="table-scroll">{diff.unstagedPatch || "差分なし"}</pre>
        </>
      )}
    </section>
  );
}

const submoduleStateLabels: Readonly<
  Record<WorkspaceSubmoduleRow["state"], string>
> = {
  expanded: "展開済み",
  different: "展開済み（記録と別の版）",
  unexpanded: "未展開",
  fetch_required: "未展開（記録された版が手元にない。取得してから展開します）",
};

const submoduleExpansionNotices: Readonly<
  Record<WorkspaceSubmoduleExpansion, string>
> = {
  expanded: "子を記録された版へ展開しました。",
  fetch_required:
    "記録された版が手元にありません。この子の「リモートから取得」で取得してから展開し直してください。",
  changed:
    "子に未コミットの変更があるため、記録された版へそろえていません。変更を片付けてから展開し直してください。",
  missing: "指定した子は見つかりませんでした。一覧を更新してください。",
  busy: "作業領域が使用中のため展開は始まりませんでした。少し待ってから再試行できます。",
  git_host_link_required:
    "このセッションではGitHubが未連携です。展開は実行していません。",
  rejected: "展開は拒否されました。権限と現在の状態を確認してください。",
  unknown:
    "子の状態または展開の結果を確認できません。再送せず、一覧で現在の状態を確認してください。子の`.git`がディレクトリの従来形式の場合は展開できないため、子の中で記録された版へ切り替えるなど手で直してください。Directで`.gitmodules`やインデックスがHEADと違う場合は、元に戻すかコミットしてからやり直してください。",
};

type SubmoduleOperation = Extract<
  WorkspaceGitOperation,
  {
    kind:
      | "addSubmodule"
      | "updateSubmodule"
      | "removeSubmodule"
      | "fetchSubmodule";
  }
>;
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

/**
 * 子（サブモジュール）の一覧と、展開・取得・版の切替え・外し・追加を表示する。
 * @trace ARCH-000012
 * @effect 利用者が押した一件だけを処置する。ステージ・コミットはしない。
 */
function WorkspaceSubmodules({
  repositoryId,
  workspaceId,
  browserSession,
  connection,
  refresh,
  actionToken,
  canRetrieve,
  onChanged,
}: WorkspaceReadContext &
  Readonly<{
    workspaceId: string;
    refresh: number;
    actionToken?: string;
    canRetrieve: boolean;
    onChanged: (signal: AbortSignal) => Promise<void>;
  }>) {
  const [revision, setRevision] = useState(0);
  const scope = JSON.stringify([refresh, revision]);
  const [list, setList] = useState<{
    scope: string;
    value: WorkspaceSubmoduleList | null;
  }>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [linkRequired, setLinkRequired] = useState(false);
  const [switching, setSwitching] = useState<{
    path: string;
    revision: string;
  }>();
  const [addition, setAddition] = useState({
    path: "",
    url: "",
    revision: "",
    name: "",
  });
  const pending = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (connection !== readWorkbenchConnectionGeneration()) return;
    const abort = new AbortController();
    const publish = (value: WorkspaceSubmoduleList | null) => {
      if (
        !abort.signal.aborted &&
        connection === readWorkbenchConnectionGeneration()
      )
        setList({ scope, value });
    };
    void readWorkspaceSubmodules(
      repositoryId,
      workspaceId,
      abort.signal,
      browserSession,
    ).then(publish, () => publish(null));
    return () => abort.abort();
  }, [repositoryId, workspaceId, browserSession, connection, scope]);
  const current = list?.scope === scope ? list.value : undefined;
  const start = () => {
    if (pending.current || connection !== readWorkbenchConnectionGeneration())
      return null;
    const owned = new AbortController();
    pending.current = owned;
    setBusy(true);
    setNotice("");
    setLinkRequired(false);
    return owned;
  };
  const finish = (owned: AbortController) => {
    if (pending.current !== owned || owned.signal.aborted) return false;
    pending.current = null;
    setBusy(false);
    return connection === readWorkbenchConnectionGeneration();
  };
  const expand = async (path: string) => {
    if (!actionToken) return;
    const owned = start();
    if (!owned) return;
    const result = await requestWorkspaceSubmoduleExpand(
      repositoryId,
      workspaceId,
      path,
      actionToken,
      owned.signal,
      browserSession,
    );
    if (!finish(owned)) return;
    setNotice(submoduleExpansionNotices[result]);
    setLinkRequired(result === "git_host_link_required");
    setRevision((value) => value + 1);
  };
  const change = async (
    operation: DistributiveOmit<SubmoduleOperation, "workspaceId">,
  ) => {
    if (!actionToken) return;
    const owned = start();
    if (!owned) return;
    setNotice("子を処置しています。");
    const request = { ...operation, workspaceId } as SubmoduleOperation;
    const result = await requestWorkspaceGitOperation(
      repositoryId,
      request,
      actionToken,
      owned.signal,
      browserSession,
    );
    if (!finish(owned)) return;
    setNotice(workspaceGitResultMessage(request.kind, result));
    setLinkRequired(result.status === "git_host_link_required");
    if (result.status === "completed") {
      if (request.kind === "updateSubmodule") setSwitching(undefined);
      if (request.kind === "addSubmodule")
        setAddition({ path: "", url: "", revision: "", name: "" });
    }
    // 結果が不明・拒否でも、作業領域と子の現在の状態を読み直す。
    await onChanged(owned.signal);
  };
  const deleted = new Set(
    (current?.uncommitted ?? [])
      .filter(({ change }) => change === "deleted")
      .map(({ path }) => path),
  );
  const startBlocked =
    !!current &&
    (current.uncommitted.length > 0 ||
      current.submodules.some(
        ({ path, state }) =>
          !deleted.has(path) &&
          (state === "unexpanded" || state === "fetch_required"),
      ));
  const additionName = addition.name.trim();
  return (
    <section className="workspace-submodules">
      <h4>子（サブモジュール）</h4>
      {notice && (
        <p role="status">
          {notice}
          {linkRequired && (
            <>
              {" "}
              <GitHostConnectionLink />
            </>
          )}
        </p>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => setRevision((value) => value + 1)}
      >
        子の一覧を更新
      </button>
      {current === undefined ? (
        <p>子の一覧を取得しています。</p>
      ) : current === null ? (
        <p>子の一覧を確認できません。</p>
      ) : (
        <>
          {startBlocked && (
            <p>
              {[
                current.submodules.some(
                  ({ path, state }) =>
                    !deleted.has(path) &&
                    (state === "unexpanded" || state === "fetch_required"),
                ) && "未展開の子",
                current.uncommitted.length > 0 &&
                  "コミットしていない子の追加・削除",
              ]
                .filter(Boolean)
                .join("と")}
              があるため、この作業領域ではTaskを始められません。
            </p>
          )}
          {current.submodules.length === 0 ? (
            <p>記録された子はありません。</p>
          ) : (
            <ul>
              {current.submodules.map((row) => (
                <li key={row.path}>
                  <code>{row.path}</code>{" "}
                  {deleted.has(row.path)
                    ? "外した（未コミット）"
                    : submoduleStateLabels[row.state]}
                  {actionToken &&
                    !deleted.has(row.path) &&
                    (row.state === "unexpanded" ||
                      row.state === "different") && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void expand(row.path)}
                      >
                        記録された版へ展開
                      </button>
                    )}
                  {actionToken && canRetrieve && !deleted.has(row.path) && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void change({
                            kind: "fetchSubmodule",
                            path: row.path,
                          })
                        }
                      >
                        リモートから取得
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setSwitching({ path: row.path, revision: "" })
                        }
                      >
                        版を切り替え
                      </button>
                    </>
                  )}
                  {actionToken && !deleted.has(row.path) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm(
                            `子「${row.path}」を作業ツリーと .gitmodules から外します。手元のコピーも消えるため、リモートへ送っていない子のコミットも失われ得ます。子の中の無視対象のファイル（.gitignore の対象）も消えます。子に未コミットの変更がある場合は外しません。元に戻せません。続けますか？`,
                          )
                        )
                          void change({
                            kind: "removeSubmodule",
                            path: row.path,
                          });
                      }}
                    >
                      外す
                    </button>
                  )}
                  {switching?.path === row.path && (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        const revisionName = switching.revision.trim();
                        if (!busy && revisionName)
                          void change({
                            kind: "updateSubmodule",
                            path: row.path,
                            revision: revisionName,
                          });
                      }}
                    >
                      <label>
                        切り替える版（完全なコミットIDか、取得先のブランチ名）
                        <input
                          value={switching.revision}
                          disabled={busy}
                          onChange={(event) =>
                            setSwitching({
                              path: row.path,
                              revision: event.target.value,
                            })
                          }
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={busy || !switching.revision.trim()}
                      >
                        この版へ切り替え
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setSwitching(undefined)}
                      >
                        閉じる
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
          {current.uncommitted.length > 0 && (
            <>
              <h5>コミットしていない子の追加・削除</h5>
              <p>
                .gitmodules
                と子のパスをステージしてコミットすると、Taskを始められるようになります。
              </p>
              <ul>
                {current.uncommitted.map((row) => (
                  <li key={`${row.change}:${row.path}`}>
                    <code>{row.path}</code>{" "}
                    {row.change === "added"
                      ? "追加（未コミット）"
                      : "削除（未コミット）"}
                  </li>
                ))}
              </ul>
            </>
          )}
          {actionToken && canRetrieve && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const path = addition.path.trim();
                const url = addition.url.trim();
                const revisionName = addition.revision.trim();
                if (!busy && path && url && revisionName)
                  void change({
                    kind: "addSubmodule",
                    path,
                    url,
                    revision: revisionName,
                    ...(additionName && { name: additionName }),
                  });
              }}
            >
              <fieldset disabled={busy}>
                <legend>子を追加</legend>
                <label>
                  パス（作業領域のルートからの相対パス）
                  <input
                    value={addition.path}
                    onChange={(event) =>
                      setAddition({ ...addition, path: event.target.value })
                    }
                  />
                </label>
                <label>
                  取得先のURL
                  <input
                    value={addition.url}
                    onChange={(event) =>
                      setAddition({ ...addition, url: event.target.value })
                    }
                  />
                </label>
                <label>
                  版（完全なコミットIDか、取得先のブランチ名）
                  <input
                    value={addition.revision}
                    onChange={(event) =>
                      setAddition({
                        ...addition,
                        revision: event.target.value,
                      })
                    }
                  />
                </label>
                <label>
                  名前（任意。省略時はパスと同じ）
                  <input
                    value={addition.name}
                    onChange={(event) =>
                      setAddition({ ...addition, name: event.target.value })
                    }
                  />
                </label>
                <button
                  type="submit"
                  disabled={
                    !addition.path.trim() ||
                    !addition.url.trim() ||
                    !addition.revision.trim()
                  }
                >
                  子を追加
                </button>
                <p>
                  子を手元のコピーへ取得して展開し、.gitmodules
                  へ書きます。ステージ・コミットはしません。
                </p>
              </fieldset>
            </form>
          )}
        </>
      )}
    </section>
  );
}

function WorkspaceDiffPatch({
  repositoryId,
  browserSession,
  connection,
  changes,
  selection,
}: WorkspaceReadContext & {
  changes: RegisteredWorkspaceChanges;
  selection: DiffSelection;
}) {
  const { comparison, path } = selection;
  const [patch, setPatch] = useState<{
    patch: string;
    binary: boolean;
  } | null>();
  useEffect(() => {
    if (connection !== readWorkbenchConnectionGeneration()) return;
    const abort = new AbortController();
    const publish = (value: { patch: string; binary: boolean } | null) => {
      if (
        !abort.signal.aborted &&
        connection === readWorkbenchConnectionGeneration()
      )
        setPatch(value);
    };
    const currentPatch =
      comparison === "committed"
        ? readWorkspaceDiff(
            repositoryId,
            changes,
            comparison,
            path,
            abort.signal,
            browserSession,
          )
        : readWorkspaceStagingDiff(
            repositoryId,
            changes.workspaceId,
            path,
            abort.signal,
            browserSession,
          ).then((response) => {
            if (response.head !== changes.head) return null;
            const patch =
              comparison === "staged"
                ? response.stagedPatch
                : response.unstagedPatch;
            return {
              patch,
              binary: /^Binary files .+ differ\r?$/mu.test(patch),
            };
          });
    void currentPatch.then(publish, () => publish(null));
    return () => abort.abort();
  }, [repositoryId, changes, comparison, path, browserSession, connection]);
  return (
    <section>
      <h4>
        {comparison === "committed"
          ? "コミット済みの差分"
          : comparison === "staged"
            ? "ステージ済みの差分"
            : "未ステージの差分"}
        : <code>{path}</code>
      </h4>
      {patch === undefined ? (
        <p>ファイル差分を取得しています。</p>
      ) : patch === null ? (
        <p>現在の差分を確認できません。変更一覧を更新してください。</p>
      ) : patch.binary ? (
        <p>バイナリファイルの変更です。</p>
      ) : patch.patch ? (
        <pre className="table-scroll">{patch.patch}</pre>
      ) : (
        <p>差分はありません。</p>
      )}
    </section>
  );
}
