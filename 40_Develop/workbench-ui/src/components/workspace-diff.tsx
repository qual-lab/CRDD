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
  requestWorkspaceSubmoduleExpand,
  type WorkspaceSubmoduleExpansion,
} from "../api/mutations.ts";
import {
  createWorkspaceCommitSubmission,
  createWorkspaceIndexSubmission,
  createWorkspacePushSubmission,
  readWorkspaceGitResult,
  readWorkspaceStagingDiff,
  readWorkspaceTree,
  workspaceGitRejectionMessage,
} from "../api/repository.ts";
import {
  readWorkspaceChanges,
  readWorkspaceDiff,
  readWorkspaceStatus,
  readWorkspaceSubmodules,
  type WorkspaceSubmoduleRow,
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

export function WorkspaceDiffView({
  repositoryId,
  workspaceId,
  browserSession,
  connection,
  actionToken,
  canCommit,
  canPush,
  refreshRepository,
  onMerge,
}: WorkspaceReadContext &
  Readonly<{
    workspaceId: string;
    actionToken?: string;
    canCommit?: boolean;
    canPush?: boolean;
    refreshRepository?: (signal: AbortSignal) => Promise<void>;
    onMerge?: (sourceCommit: string) => void;
  }>) {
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
  const indexRequest = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => indexRequest.current?.abort(), []);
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
            ? "コミットしました。"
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
          {onMerge && changes.head !== changes.baseCommit && (
            <button
              type="button"
              disabled={indexBusy}
              onClick={() => onMerge(changes.head)}
            >
              表示中のコミットを正本へマージ
            </button>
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
        canExpand={!!actionToken}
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
  fetch_required: "未展開（記録された版が手元にない）",
};

const submoduleExpansionNotices: Readonly<
  Record<WorkspaceSubmoduleExpansion, string>
> = {
  expanded: "子を記録された版へ展開しました。",
  fetch_required:
    "記録された版が手元にありません。子で取得（git fetch）してから展開し直してください。",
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

/**
 * 子（サブモジュール）の一覧と、手元のコピーからの手動展開を表示する。
 * @trace ARCH-000012
 * @effect 利用者が押した一件だけを展開する。ステージ・コミットはしない。
 */
function WorkspaceSubmodules({
  repositoryId,
  workspaceId,
  browserSession,
  connection,
  canExpand,
}: WorkspaceReadContext &
  Readonly<{ workspaceId: string; canExpand: boolean }>) {
  const [revision, setRevision] = useState(0);
  const [rows, setRows] = useState<{
    revision: number;
    value: readonly WorkspaceSubmoduleRow[] | null;
  }>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const pending = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (connection !== readWorkbenchConnectionGeneration()) return;
    const abort = new AbortController();
    const publish = (value: readonly WorkspaceSubmoduleRow[] | null) => {
      if (
        !abort.signal.aborted &&
        connection === readWorkbenchConnectionGeneration()
      )
        setRows({ revision, value });
    };
    void readWorkspaceSubmodules(
      repositoryId,
      workspaceId,
      abort.signal,
      browserSession,
    ).then(publish, () => publish(null));
    return () => abort.abort();
  }, [repositoryId, workspaceId, browserSession, connection, revision]);
  const current = rows?.revision === revision ? rows.value : undefined;
  const expand = async (path: string) => {
    if (pending.current || connection !== readWorkbenchConnectionGeneration())
      return;
    const owned = new AbortController();
    pending.current = owned;
    setBusy(true);
    setNotice("");
    const result = await requestWorkspaceSubmoduleExpand(
      repositoryId,
      workspaceId,
      path,
      owned.signal,
      browserSession,
    );
    if (pending.current !== owned || owned.signal.aborted) return;
    pending.current = null;
    setBusy(false);
    if (connection !== readWorkbenchConnectionGeneration()) return;
    setNotice(submoduleExpansionNotices[result]);
    setRevision((value) => value + 1);
  };
  return (
    <section className="workspace-submodules">
      <h4>子（サブモジュール）</h4>
      {notice && <p role="status">{notice}</p>}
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
      ) : current.length === 0 ? (
        <p>子はありません。</p>
      ) : (
        <>
          {current.some(
            ({ state }) => state === "unexpanded" || state === "fetch_required",
          ) && (
            <p>未展開の子があるため、この作業領域ではTaskを始められません。</p>
          )}
          <ul>
            {current.map((row) => (
              <li key={row.path}>
                <code>{row.path}</code> {submoduleStateLabels[row.state]}
                {canExpand && row.state !== "expanded" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void expand(row.path)}
                  >
                    記録された版へ展開
                  </button>
                )}
              </li>
            ))}
          </ul>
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
