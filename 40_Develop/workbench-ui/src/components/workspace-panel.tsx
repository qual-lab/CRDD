/**
 * 継続作業領域の確認と通常コミットの明示マージを表示する。
 * @responsibility 一覧・変更確認・通常マージを同じ対象へ結合する。
 * @trace ARCH-000012
 * @trace ARCH-000015
 * @boundary CSRと同Origin Workspace API。
 * @security Root・資格・任意commandを入力させずReact Textで表示する。
 */
import {
  type ReactElement,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { readWorkbenchConnectionGeneration } from "../api/connection.ts";
import {
  requestWorkspaceAction,
  requestWorkspaceGitOperation,
  type WorkspaceAction,
} from "../api/mutations.ts";
import { GIT_OBJECT_ID } from "../api/path.ts";
import { readWorkWorkspacePage, WorkspaceAccessDenied } from "../api/view.ts";
import { GitHostConnectionLink } from "./connection.tsx";
import { WorkbenchPanel } from "./elements.ts";
import {
  WorkspaceDiffView,
  workspaceGitResultMessage,
} from "./workspace-diff.tsx";

type RegistrationCreate = Extract<WorkspaceAction, { kind: "create" }>;
type DeleteAction = Extract<WorkspaceAction, { kind: "delete" }>;
type RegistrationPage = Awaited<ReturnType<typeof readWorkWorkspacePage>>;

type WorkspaceRegistrationPanelProps = Readonly<{
  repositoryId: string;
  actionToken: string;
  canCommit?: boolean;
  canPush?: boolean;
  refreshRepository?: (signal: AbortSignal) => Promise<void>;
  initialHead: string;
  initialBaseBranch: string;
  readOnly: boolean;
  browserSession: boolean;
  onRegistryChanged?: () => void;
}>;

/** 作業領域の一覧と選択した作業領域の操作を表示する。 @trace ARCH-000012 */
export function WorkspaceRegistrationPanel(
  props: WorkspaceRegistrationPanelProps,
): ReactElement {
  const connection = readWorkbenchConnectionGeneration();
  return (
    <WorkspaceRegistrationControls
      key={JSON.stringify([
        props.repositoryId,
        props.browserSession,
        props.readOnly,
        connection,
      ])}
      {...props}
      connection={connection}
    />
  );
}

function WorkspaceRegistrationControls({
  repositoryId,
  actionToken,
  canCommit,
  canPush,
  refreshRepository,
  initialHead,
  initialBaseBranch,
  readOnly,
  browserSession,
  onRegistryChanged,
  connection,
}: WorkspaceRegistrationPanelProps & { connection: number }): ReactElement {
  const [request, setRequest] = useState({ cursor: "" });
  const [page, setPage] = useState<{
    request: typeof request;
    connection: number;
    value: RegistrationPage | null;
    denial?: WorkspaceAccessDenied["reason"];
  }>();
  const [selected, setSelected] = useState("");
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [base, setBase] = useState<string>();
  const [branch, setBranch] = useState<string>();
  const [pendingCreate, setPendingCreate] = useState<RegistrationCreate>();
  const [deleteRetry, setDeleteRetry] = useState<DeleteAction>();
  const [notice, setNotice] = useState("");
  const [linkRequired, setLinkRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useLayoutEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [],
  );
  useEffect(() => {
    const abort = new AbortController();
    const publish = (
      value: RegistrationPage | null,
      denial?: WorkspaceAccessDenied["reason"],
    ) => {
      if (
        !abort.signal.aborted &&
        connection === readWorkbenchConnectionGeneration()
      )
        setPage({
          request,
          connection,
          value,
          ...(denial && { denial }),
        });
    };
    void readWorkWorkspacePage(
      repositoryId,
      request.cursor,
      abort.signal,
      browserSession,
    ).then(publish, (error: unknown) =>
      publish(
        null,
        error instanceof WorkspaceAccessDenied ? error.reason : undefined,
      ),
    );
    return () => abort.abort();
  }, [repositoryId, browserSession, request, connection]);
  const current =
    page?.request === request && page.connection === connection
      ? page
      : undefined;
  const workspaces = current?.value?.workspaces ?? [];
  const inspectable =
    selected !== "" &&
    workspaces.some(({ workspaceId }) => workspaceId === selected);
  const isolationSelected = inspectable && selected !== "direct";
  const baseCommit = pendingCreate?.baseCommit ?? base ?? initialHead;
  const baseBranch = pendingCreate?.baseBranch ?? branch ?? initialBaseBranch;
  const [draftName, setDraftName] = useState("");
  const [edit, setEdit] = useState<{ workspaceId: string; name: string }>();
  const name = pendingCreate?.name ?? draftName.trim();
  const openPage = (cursor: string) => {
    setEdit(undefined);
    setSelected("");
    setDeleteConfirmed(false);
    setPendingCreate(undefined);
    setRequest({ cursor });
  };
  const submit = async (action: WorkspaceAction) => {
    const retryingDelete = action.kind === "delete" && action === deleteRetry;
    if (
      readOnly ||
      (!retryingDelete && !current?.value) ||
      active.current ||
      connection !== readWorkbenchConnectionGeneration() ||
      (action.kind === "delete" &&
        !retryingDelete &&
        (!isolationSelected ||
          !deleteConfirmed ||
          selected !== action.workspaceId)) ||
      (action.kind === "update" &&
        !workspaces.some(
          ({ workspaceId }) => workspaceId === action.workspaceId,
        ))
    )
      return;
    const abort = new AbortController();
    active.current = abort;
    setBusy(true);
    setLinkRequired(false);
    setNotice("作業領域を処置しています。");
    const result = await requestWorkspaceAction(
      repositoryId,
      action,
      actionToken,
      abort.signal,
      browserSession,
    );
    if (active.current !== abort || abort.signal.aborted) return;
    active.current = null;
    setBusy(false);
    if (connection !== readWorkbenchConnectionGeneration()) return;
    if (result.status === "git_host_link_required") {
      setLinkRequired(true);
      setNotice(
        "このセッションではGitHubが未連携です。作業領域の操作は実行していません。",
      );
      return;
    }
    if (result.status === "busy") {
      setNotice(
        "作業領域の処置は混雑のため始まりませんでした。少し待ってから再試行できます。",
      );
      return;
    }
    if (result.status === "confirm_exclusion" && action.kind === "create") {
      setPendingCreate(action);
      setNotice(
        "未コミットの変更は引き継がれません。確認してから作成してください。",
      );
      return;
    }
    if (action.kind === "delete" && result.status === "unknown") {
      setDeleteRetry(action);
      setNotice(
        "削除結果を確認できません。同じ作業領域の削除を再試行できます。",
      );
    } else if (result.status === "delete_target_missing") {
      if (deleteRetry?.workspaceId === action.workspaceId)
        setDeleteRetry(undefined);
      setNotice("対象の作業領域が見つからないか、現在は変更できません。");
    } else if (result.status === "created")
      setNotice(`独立作業領域を作成しました: ${action.workspaceId}`);
    else if (result.status === "discarded") {
      if (deleteRetry?.workspaceId === action.workspaceId)
        setDeleteRetry(undefined);
      setNotice("独立作業領域を削除しました。");
    } else if (result.status === "renamed")
      setNotice("作業領域の表示名を変更しました。");
    else if (result.status === "rejected")
      setNotice(
        "作業領域の処置が拒否されました。権限と現在の状態を確認してください。",
      );
    else
      setNotice(
        `処置結果を確認できません。同じ要求を再送せず、一覧で ${action.workspaceId} を確認してください。`,
      );
    openPage("");
    if (result.status !== "rejected") onRegistryChanged?.();
  };
  // 取り込み先は自分以外の作業領域。既定はDirect（一覧のページにない場合も選べる）。
  const mergeTargets = inspectable
    ? [
        ...(selected !== "direct" &&
        !workspaces.some(({ workspaceId }) => workspaceId === "direct")
          ? [{ workspaceId: "direct", name: "Direct" }]
          : []),
        ...workspaces.filter(({ workspaceId }) => workspaceId !== selected),
      ]
        .sort((a, b) =>
          a.workspaceId === "direct" ? -1 : b.workspaceId === "direct" ? 1 : 0,
        )
        .map(({ workspaceId, name }) => ({
          workspaceId,
          label:
            workspaceId === "direct"
              ? `${name}（リポジトリの作業ツリー）`
              : `${name}（${workspaceId}）`,
        }))
    : [];
  const merge = async (targetWorkspaceId: string, sourceCommit: string) => {
    if (
      readOnly ||
      !current?.value ||
      active.current ||
      !inspectable ||
      targetWorkspaceId === selected ||
      !mergeTargets.some(
        ({ workspaceId }) => workspaceId === targetWorkspaceId,
      ) ||
      connection !== readWorkbenchConnectionGeneration()
    )
      return;
    const abort = new AbortController();
    active.current = abort;
    setBusy(true);
    setLinkRequired(false);
    setNotice("取り込んでいます。");
    const result = await requestWorkspaceGitOperation(
      repositoryId,
      {
        kind: "merge",
        workspaceId: targetWorkspaceId,
        sourceWorkspaceId: selected,
        sourceCommit,
      },
      actionToken,
      abort.signal,
      browserSession,
    );
    if (active.current !== abort || abort.signal.aborted) return;
    if (connection !== readWorkbenchConnectionGeneration()) {
      // 接続の世代が変わった後も操作を受け付けられるよう、処理中を解く（F10）。
      active.current = null;
      setBusy(false);
      return;
    }
    setLinkRequired(result.status === "git_host_link_required");
    let message = workspaceGitResultMessage("merge", result);
    // 取り込み先の変更・競合を確認できるよう、取り込み先を表示する。
    if (
      result.status !== "rejected" &&
      result.status !== "git_host_link_required" &&
      result.status !== "busy" &&
      workspaces.some(({ workspaceId }) => workspaceId === targetWorkspaceId)
    ) {
      setSelected(targetWorkspaceId);
      setDeleteConfirmed(false);
    }
    if (targetWorkspaceId === "direct" && refreshRepository)
      try {
        await refreshRepository(abort.signal);
      } catch {
        message = `${message} リポジトリの現在の状態を取得できませんでした。`;
      }
    if (active.current !== abort) return;
    active.current = null;
    setBusy(false);
    if (connection !== readWorkbenchConnectionGeneration()) return;
    setNotice(message);
    if (result.status !== "rejected") onRegistryChanged?.();
  };
  return (
    <WorkbenchPanel
      id="workspaces"
      eyebrow="Workspace"
      title="作業領域"
      status={readOnly ? "閲覧のみ" : busy ? "処理中" : "明示操作"}
    >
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
      <p>
        作業領域ごとにファイル・差分・子（サブモジュール）を確認し、ステージ・コミット・送信・上流の取得・プルができます。表示中のコミットは別の作業領域（DirectとIsolationのどちらも）へ取り込めます。
      </p>
      {!current ? (
        <p>作業領域の一覧を確認しています。</p>
      ) : !current.value ? (
        <p>
          {current.denial === "repository_manifest_missing"
            ? "リポジトリにCRDDのManifest（.crdd/config/repository-manifest.json）がないため、作業領域を表示できません。"
            : current.denial === "git_principal_unavailable"
              ? "Gitのメール（user.email）が未設定のため、作業領域を表示できません。git config user.email を設定してから再読込してください。"
              : "作業領域一覧を確認できません。"}
        </p>
      ) : workspaces.length === 0 ? (
        <p>このページに作業領域はありません。</p>
      ) : (
        <ul>
          {workspaces.map(({ workspaceId, name }) => (
            <li key={workspaceId}>
              {workspaceId === "direct"
                ? `${name}（リポジトリの作業ツリー）`
                : `${name}（${workspaceId}）`}
              {!readOnly && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setEdit({ workspaceId, name })}
                >
                  表示名を変更
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <fieldset disabled={busy}>
        {!readOnly && edit && (
          <fieldset>
            <legend>作業領域の改名</legend>
            <label>
              新しい表示名
              <input
                value={edit.name}
                onChange={(event) =>
                  setEdit({ ...edit, name: event.target.value })
                }
              />
            </label>
            <button
              type="button"
              disabled={!edit.name.trim() || [...edit.name.trim()].length > 128}
              onClick={() =>
                void submit({
                  kind: "update",
                  workspaceId: edit.workspaceId,
                  name: edit.name.trim(),
                })
              }
            >
              表示名を保存
            </button>
            <button type="button" onClick={() => setEdit(undefined)}>
              閉じる
            </button>
          </fieldset>
        )}
        {!readOnly && deleteRetry && (
          <fieldset>
            <legend>中断した削除の再試行</legend>
            <p>対象: {deleteRetry.workspaceId}</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void submit(deleteRetry)}
            >
              削除を再試行
            </button>
          </fieldset>
        )}
        <button type="button" onClick={() => openPage(request.cursor)}>
          作業領域一覧を更新
        </button>
        {request.cursor && (
          <button type="button" onClick={() => openPage("")}>
            作業領域一覧の先頭へ
          </button>
        )}
        {current?.value?.continuation && (
          <button
            type="button"
            onClick={() => openPage(current.value?.continuation ?? "")}
          >
            次の作業領域
          </button>
        )}
        {current?.value && (
          <label>
            確認する作業領域
            <select
              value={selected}
              onChange={(event) => {
                setSelected(event.target.value);
                setDeleteConfirmed(false);
              }}
            >
              <option value="">選択してください</option>
              {workspaces.map(({ workspaceId, name }) => (
                <option key={workspaceId} value={workspaceId}>
                  {name}（{workspaceId}）
                </option>
              ))}
            </select>
          </label>
        )}
        {inspectable && (
          <WorkspaceDiffView
            key={selected}
            repositoryId={repositoryId}
            workspaceId={selected}
            browserSession={browserSession}
            connection={connection}
            {...(!readOnly && { actionToken })}
            {...(canCommit && { canCommit })}
            {...(canPush && { canPush })}
            {...(refreshRepository && { refreshRepository })}
            {...(!readOnly &&
              mergeTargets.length > 0 && {
                mergeTargets,
                onMerge: (targetWorkspaceId: string, sourceCommit: string) =>
                  void merge(targetWorkspaceId, sourceCommit),
              })}
          />
        )}
        {!readOnly && current?.value && (
          <>
            <fieldset>
              <legend>独立作業領域の作成</legend>
              <label>
                作業領域名
                <input
                  value={pendingCreate?.name ?? draftName}
                  onChange={(event) => {
                    setDraftName(event.target.value);
                    setPendingCreate(undefined);
                  }}
                />
              </label>
              <label>
                基点のブランチ
                <input
                  value={baseBranch}
                  onChange={(event) => {
                    setBranch(event.target.value);
                    setPendingCreate(undefined);
                  }}
                />
              </label>
              <label>
                基点のコミット
                <input
                  value={baseCommit}
                  onChange={(event) => {
                    setBase(event.target.value);
                    setPendingCreate(undefined);
                  }}
                />
              </label>
              <button
                type="button"
                disabled={
                  !!pendingCreate ||
                  !name ||
                  [...name].length > 128 ||
                  !baseBranch ||
                  !GIT_OBJECT_ID.test(baseCommit)
                }
                onClick={() =>
                  void submit({
                    kind: "create",
                    workspaceId: crypto.randomUUID(),
                    name,
                    baseBranch,
                    baseCommit,
                  })
                }
              >
                独立作業領域を作成
              </button>
              {pendingCreate && (
                <>
                  <p>確認対象の作業領域: {pendingCreate.workspaceId}</p>
                  <button
                    type="button"
                    onClick={() =>
                      void submit({
                        ...pendingCreate,
                        acceptUncommittedChangesExcluded: true,
                      })
                    }
                  >
                    変更を引き継がずに作成
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingCreate(undefined);
                      setNotice("作業領域は作成していません。");
                    }}
                  >
                    作成しない
                  </button>
                </>
              )}
            </fieldset>
            <fieldset>
              <legend>独立作業領域の削除</legend>
              {isolationSelected && (
                <label>
                  <input
                    type="checkbox"
                    checked={deleteConfirmed}
                    onChange={(event) =>
                      setDeleteConfirmed(event.target.checked)
                    }
                  />
                  未コミットの変更も消えることを確認しました
                </label>
              )}
              <button
                type="button"
                disabled={!isolationSelected || !deleteConfirmed}
                onClick={() =>
                  void submit({ kind: "delete", workspaceId: selected })
                }
              >
                独立作業領域を削除
              </button>
            </fieldset>
          </>
        )}
      </fieldset>
    </WorkbenchPanel>
  );
}

/** HTTPのWorkspace表示で使う値だけを保持する。 @trace ARCH-000012 */
