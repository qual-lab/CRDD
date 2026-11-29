/**
 * 継続作業領域の確認と通常コミットの明示マージを表示する。
 * @responsibility 一覧・変更確認・通常マージを同じ対象へ結合する。
 * @trace ARCH-000012
 * @trace ARCH-000015
 * @boundary CSRと同Origin Workspace API。
 * @security Root・資格・任意commandを入力させずReact Textで表示する。
 */
import { type ReactElement, useEffect, useRef, useState } from "react";

import { requestWorkspace } from "../api/mutations.ts";
import { readOperationResponse } from "../api/response.ts";
import { WorkbenchPanel } from "./elements.ts";

/** HTTPのWorkspace表示で使う値だけを保持する。 @trace ARCH-000012 */
type WorkspaceView = Readonly<{
  workspaceId: string;
  name: string | null;
  generation: number;
  baseCommit: string;
  head: string;
  phase: "creating" | "ready" | "discarding";
  holdUntil: string | null;
  primaryFailure: string | null;
  merge: Readonly<{
    operationId: string;
    queueId: string;
    sourceCommit: string;
    targetBranch: string;
    expectedTargetHead: string;
    mergeCommit: string;
  }> | null;
}>;

/** Workspace画面が利用する操作入力。 @trace ARCH-000012 */
type WorkspaceCommand =
  | Readonly<{
      operation: "list";
      projectId: string;
      cursor: string | null;
      limit: number;
    }>
  | (Readonly<{ projectId: string; queueId: string; workspaceId: string }> &
      (
        | { operation: "get" }
        | { operation: "inspect"; path: string }
        | { operation: "merge"; sourceCommit: string }
        | (Readonly<{ expectedGeneration: number }> &
            (
              | {
                  operation: "create";
                  baseBranch: string;
                  baseCommit: string;
                  name: string | null;
                  acceptUncommittedChangesExcluded?: boolean;
                }
              | { operation: "select" }
              | { operation: "rename"; name: string | null }
              | { operation: "hold"; until: string | null }
              | {
                  operation: "discard";
                  expectedHead: string;
                  discardChanges: boolean;
                }
            ))
      ));

/**
 * 画面から取得する一fileの確認値。
 * @responsibility 対象Pathと表示したHEADを結び付ける。
 * @trace ARCH-000012
 * @shape Base・HEAD・selection・本文・patchとbinary状態。
 * @invariant 未確認fileを選択しない。
 * @boundary APIと画面memory。
 * @security HTMLを解釈しない。
 * @compatibility マージ時はServerが取込元コミットを再照合する。
 */
type FilePreview = Readonly<{
  baseCommit: string;
  head: string;
  path: string;
  blobId: string | null;
  committed: boolean;
  content: string | null;
  patch: string;
  binary: boolean;
}>;

/**
 * 公開Workspace投影の表示に使う型を検査する。
 * @responsibility 不正応答を現在の正常状態にしない。
 * @trace ARCH-000012
 * @input APIの未知値。
 * @returns 検査した投影又は例外。
 * @precondition JSON decode後。
 * @postcondition 内部記録を表示へ追加しない。
 * @effect N/A: 値検査。
 * @failure 型不一致はthrow。
 * @invariant nullと未知を区別する。
 * @boundary Browser API応答。
 * @security 非文字値をReact Textへ渡さない。
 * @concurrency N/A: 局所検査。
 */
function readWorkspace(value: unknown): WorkspaceView | null {
  if (value === null) return null;
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("workspace_response_invalid");
  const w = value as WorkspaceView;
  if (
    Object.keys(w).sort().join(",") !==
      "baseCommit,generation,head,holdUntil,merge,name,phase,primaryFailure,workspaceId" ||
    !(w.primaryFailure === null || typeof w.primaryFailure === "string") ||
    typeof w.workspaceId !== "string" ||
    !/^[a-f0-9-]{36}$/u.test(w.workspaceId) ||
    !Number.isSafeInteger(w.generation) ||
    typeof w.baseCommit !== "string" ||
    typeof w.head !== "string" ||
    !(w.name === null || typeof w.name === "string") ||
    !["creating", "ready", "discarding"].includes(w.phase) ||
    !(w.holdUntil === null || typeof w.holdUntil === "string")
  )
    throw new Error("workspace_response_invalid");
  if (
    w.merge !== null &&
    (!w.merge ||
      typeof w.merge !== "object" ||
      Array.isArray(w.merge) ||
      Object.keys(w.merge).sort().join(",") !==
        "expectedTargetHead,mergeCommit,operationId,queueId,sourceCommit,targetBranch" ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(
        w.merge.operationId,
      ) ||
      typeof w.merge.queueId !== "string" ||
      typeof w.merge.targetBranch !== "string" ||
      ![
        w.merge.sourceCommit,
        w.merge.expectedTargetHead,
        w.merge.mergeCommit,
      ].every(
        (id) =>
          typeof id === "string" && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(id),
      ))
  )
    throw new Error("workspace_response_invalid");
  return w;
}

/**
 * 作業領域の選択と通常マージを別の明示操作として描画する。
 * @responsibility 自動再送・Task完了からの採用を行わない。
 * @trace ARCH-000012
 * @trace ARCH-000015
 * @input 選択Repository・Project・同Origin Tokenと現在Git表示値。
 * @returns 既存Visual Baselineを使うPanel。
 * @precondition 各要求はServerが現在認可を再確認する。
 * @postcondition 接続・対象変更時に旧応答を採用しない。
 * @effect 明示POST、一覧読取り、取消と監視解除。
 * @failure 操作応答喪失は結果未確認、再観測へ案内。
 * @invariant 固定と取込を別操作に保つ。
 * @boundary Browser memoryとWorkspace Owner。
 * @security 資格は既存connection Ownerだけが搬送する。
 * @concurrency 同時送信を同期guardで拒否し終了時に所有fetchを取消す。
 */
export function WorkspacePanel({
  repositoryId,
  projectId,
  initialHead,
  initialBaseBranch,
  readOnly = false,
  browserSession = false,
}: Readonly<{
  repositoryId: string;
  projectId: string;
  initialHead: string;
  initialBaseBranch: string;
  readOnly?: boolean;
  browserSession?: boolean;
}>): ReactElement {
  const [rows, setRows] = useState<
    readonly {
      queueId: string;
      state: string;
      workspace: WorkspaceView | null;
    }[]
  >([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [queueId, setQueueId] = useState("");
  const [workspace, setWorkspace] = useState<WorkspaceView | null>(null);
  const [observedHead, setObservedHead] = useState<string | null>(null);
  const [paths, setPaths] = useState<readonly string[]>([]);
  const [preview, setPreview] = useState<FilePreview | null>(null);
  const [name, setName] = useState("");
  const [baseOverride, setBase] = useState<string | null>(null);
  const [baseBranchOverride, setBaseBranch] = useState<string | null>(null);
  const base = baseOverride ?? initialHead;
  const baseBranch = baseBranchOverride ?? initialBaseBranch;
  const [pendingCreate, setPendingCreate] = useState<Extract<
    WorkspaceCommand,
    { operation: "create" }
  > | null>(null);
  const [sourceCommit, setSourceCommit] = useState("");
  const [until, setUntil] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [discardConfirmed, setDiscardConfirmed] = useState(false);
  const [notice, setNotice] = useState(
    "作業計画の受付一覧を取得してください。",
  );
  const [busy, setBusy] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [selectedExisting, setSelectedExisting] = useState("");
  const createId = useRef<string | null>(null);
  const flight = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
      controller.current?.abort();
    },
    [],
  );
  const common = workspace
    ? {
        projectId,
        queueId,
        workspaceId: workspace.workspaceId,
        expectedGeneration: workspace.generation,
      }
    : null;
  const call = async (command: WorkspaceCommand) => {
    if (
      flight.current ||
      (readOnly && command.operation !== "list") ||
      (needsRefresh && !["list", "get"].includes(command.operation))
    )
      return;
    flight.current = true;
    setBusy(true);
    const current = ++generation.current;
    const abort = new AbortController();
    controller.current = abort;
    const reading =
      command.operation === "list" ||
      command.operation === "get" ||
      command.operation === "inspect";
    let httpStatus: number | undefined;
    try {
      const response = await requestWorkspace(
        repositoryId,
        command,
        abort.signal,
        browserSession,
      );
      httpStatus = response.status;
      if (reading && httpStatus !== 200)
        throw new Error("workspace_outcome_unconfirmed");
      const result = await readOperationResponse(response);
      if (current !== generation.current || abort.signal.aborted) return;
      if (
        result === null ||
        typeof result !== "object" ||
        !("contract" in result) ||
        result.contract !== "crdd-server/workspace-surface/v2" ||
        !("projectId" in result) ||
        result.projectId !== projectId ||
        !("operation" in result) ||
        result.operation !== command.operation ||
        !("data" in result) ||
        !result.data ||
        typeof result.data !== "object"
      )
        throw new Error("workspace_response_invalid");
      const data = result.data as Record<string, unknown>;
      if (command.operation === "list") {
        if (
          !Array.isArray(data.entries) ||
          data.entries.length > 50 ||
          !(data.nextCursor === null || typeof data.nextCursor === "string")
        )
          throw new Error("workspace_response_invalid");
        const entries = data.entries.map(
          (row: { queueId: unknown; state: unknown; workspace: unknown }) => {
            if (
              typeof row.queueId !== "string" ||
              typeof row.state !== "string"
            )
              throw new Error("workspace_response_invalid");
            const workspace = readWorkspace(row.workspace);
            if (row.workspace !== null && workspace === null)
              throw new Error("workspace_response_invalid");
            return {
              queueId: row.queueId,
              state: row.state,
              workspace,
            };
          },
        );
        setRows(entries);
        setCursor(data.nextCursor);
        setWorkspace(
          entries.find((row: { queueId: string }) => row.queueId === queueId)
            ?.workspace ?? null,
        );
        setPaths([]);
        setPreview(null);
        setObservedHead(null);
        setSourceCommit("");
        setNeedsRefresh(false);
        setPendingCreate(null);
        createId.current = null;
        setNotice(
          entries.length
            ? "受付を選択して、作業領域を確認してください。"
            : "受付なし。既存の作業計画を登録した後に再取得してください。",
        );
      } else if (command.operation === "inspect") {
        const selection = data.selection as
          | { path?: unknown; blobId?: unknown; mode?: unknown }
          | undefined;
        if (
          data.baseCommit !== workspace?.baseCommit ||
          data.head !== (observedHead ?? workspace?.head) ||
          data.path !== command.path ||
          data.committed !== (data.head !== workspace?.head) ||
          typeof data.patch !== "string" ||
          typeof data.binary !== "boolean" ||
          !(data.content === null || typeof data.content === "string") ||
          (data.committed
            ? data.content !== null || selection !== undefined
            : !selection ||
              selection.path !== command.path ||
              !(
                selection.blobId === null ||
                typeof selection.blobId === "string"
              ) ||
              ![null, "100644", "100755"].includes(
                selection.mode as string | null,
              ))
        )
          throw new Error("workspace_response_invalid");
        setPreview({
          ...(data as Omit<FilePreview, "blobId">),
          blobId:
            typeof selection?.blobId === "string" ? selection.blobId : null,
        });
        setNotice(
          data.committed
            ? "コミット済みの差分です。ステージ済み・未コミットの変更は含まれません。"
            : "差分を確認できます。取り込む変更はWorkspaceでステージしてコミットしてください。",
        );
      } else {
        const next = readWorkspace(data.workspace);
        if (
          (data.workspace !== null && next === null) ||
          (next !== null && next.workspaceId !== command.workspaceId)
        )
          throw new Error("workspace_response_invalid");
        if (command.operation === "get") {
          if (
            next === null ||
            typeof data.observedHead !== "string" ||
            !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(data.observedHead) ||
            !Array.isArray(data.changedPaths) ||
            data.changedPaths.some((p: unknown) => typeof p !== "string")
          )
            throw new Error("workspace_response_invalid");
          setPaths(data.changedPaths);
          setObservedHead(data.observedHead);
          setSourceCommit(
            data.observedHead !== next.head ? data.observedHead : "",
          );
          setNeedsRefresh(false);
          setNotice("現在の作業領域と変更を取得しました。");
        } else {
          setObservedHead(null);
          if (
            (data.status !== "completed" &&
              data.status !== "blocked" &&
              data.status !== "unknown") ||
            typeof data.reason !== "string" ||
            !/^[a-z][a-z0-9_]*$/u.test(data.reason) ||
            (data.status === "completed"
              ? httpStatus !== (command.operation === "create" ? 201 : 200)
              : data.status === "unknown"
                ? httpStatus !== 503
                : httpStatus < 400 || (httpStatus >= 500 && httpStatus !== 503))
          )
            throw new Error("workspace_response_invalid");
          setPaths([]);
          if (httpStatus === 503) {
            setNeedsRefresh(true);
            setPendingCreate(null);
            setWorkspace(null);
            setPreview(null);
            setConfirmed(false);
            setDiscardConfirmed(false);
            setNotice(
              command.operation === "merge" &&
                data.manualRecoveryRequired !== true
                ? "マージの結果を確認できません。正本のGit履歴と競合の有無を確認してください。CRDDは自動で再実行しません。"
                : data.manualRecoveryRequired === true
                  ? `操作結果は未確認です: ${data.reason}。回復が必要です。再送しないでください。`
                  : `操作結果は未確認です: ${data.reason}。再送せず、同じ対象を再取得してください。`,
            );
            return;
          }
          if (command.operation === "create") {
            setPendingCreate(null);
            if (
              data.reason === "workspace_creation_confirmation_required" &&
              data.status === "blocked" &&
              next === null &&
              data.gitEffectIssued === false &&
              data.manualRecoveryRequired === false &&
              data.releaseFailure === null
            ) {
              setPendingCreate(command);
              setNotice(
                "未コミットの変更は新しい作業領域に引き継がれません。含めたい場合は、コミットしてから作成してください。",
              );
              return;
            }
            if (data.reason === "workspace_creation_branch_head_changed") {
              setNeedsRefresh(true);
              setNotice(
                "指定したブランチのHEADを確認できません。ブランチと現在のHEADを確認してから作成してください。",
              );
              return;
            }
          }
          if (httpStatus === 409) setNeedsRefresh(true);
          setNotice(
            data.reason === "commit_merge_conflict" ||
              data.reason === "commit_merge_in_progress"
              ? "正本にマージの途中状態が残っています。競合を解消してステージし、既定のメッセージのまま git merge --continue で完了して、同じコミットを再確認してください。中止する場合は git merge --abort を使ってください。"
              : `${data.status === "completed" ? "操作完了" : "操作停止"}: ${data.reason}。変更一覧は再取得してください。`,
          );
        }
        setWorkspace(next);
        setPreview(null);
        setConfirmed(false);
        setDiscardConfirmed(false);
      }
    } catch {
      if (current === generation.current && !abort.signal.aborted) {
        if (browserSession || (reading && httpStatus === 404)) {
          setRows([]);
          setCursor(null);
          setQueueId("");
          setWorkspace(null);
        }
        if (browserSession || (httpStatus !== undefined && httpStatus >= 400))
          setPaths([]);
        setNeedsRefresh(true);
        setNotice(
          reading && httpStatus === 404
            ? "対象の作業領域を取得できません。一覧から対象を確認してください。"
            : reading && httpStatus === 409
              ? "作業領域の対象が変わりました。現在の一覧を再取得してください。"
              : reading && httpStatus === 503
                ? "現在の作業領域を確認できません。時間をおいて再取得してください。"
                : httpStatus !== undefined &&
                    httpStatus >= 400 &&
                    httpStatus < 500
                  ? "要求は拒否されました。現在の一覧を再取得し、対象と操作権限を確認してください。"
                  : browserSession
                    ? "現在の結果を確認できません。古い内容は非表示にしました。再送せず、一覧を再取得してください。"
                    : "結果未確認です。表示は最後に取得した値です。操作は自動再送せず、同じ対象を再取得してください。",
        );
        setPreview(null);
      }
    } finally {
      if (current === generation.current) {
        flight.current = false;
        controller.current = null;
        setBusy(false);
      }
    }
  };
  if (readOnly)
    return (
      <WorkbenchPanel
        id="workspaces"
        eyebrow="Workspace"
        title="作業領域"
        status="閲覧のみ"
      >
        <p role="status" aria-live="polite">
          {notice}
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void call({ operation: "list", projectId, cursor: null, limit: 20 })
          }
        >
          受付一覧を再取得
        </button>
        {cursor ? (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void call({ operation: "list", projectId, cursor, limit: 20 })
            }
          >
            次の20件
          </button>
        ) : null}
        <ul>
          {rows.map((row) => (
            <li key={row.queueId}>
              {row.workspace?.name ?? row.queueId} — {row.state}
            </li>
          ))}
        </ul>
      </WorkbenchPanel>
    );
  return (
    <WorkbenchPanel
      id="workspaces"
      eyebrow="Workspace"
      title="作業領域とマージ"
      status={busy ? "処理中" : "明示操作"}
    >
      <p role="status" aria-live="polite">
        {notice}
      </p>
      <p>
        独立した作業領域の変更は、コミットしてから別操作で正本にマージします。
      </p>
      <fieldset disabled={busy}>
        <button
          type="button"
          onClick={() =>
            void call({ operation: "list", projectId, cursor: null, limit: 20 })
          }
        >
          受付一覧を再取得
        </button>
        {cursor ? (
          <button
            type="button"
            onClick={() =>
              void call({ operation: "list", projectId, cursor, limit: 20 })
            }
          >
            次の20件
          </button>
        ) : null}
        <label>
          作業計画の受付
          <select
            value={queueId}
            onChange={(e) => {
              const q = rows.find((r) => r.queueId === e.target.value);
              setQueueId(e.target.value);
              setPendingCreate(null);
              setWorkspace(q?.workspace ?? null);
              setObservedHead(null);
              setSourceCommit("");
              setPaths([]);
              setPreview(null);
              setConfirmed(false);
              setDiscardConfirmed(false);
            }}
          >
            <option value="">選択してください</option>
            {rows.map((row) => (
              <option key={row.queueId} value={row.queueId}>
                {row.workspace?.name ?? row.queueId} — {row.state}
              </option>
            ))}
          </select>
        </label>
        {!workspace ? (
          <fieldset disabled={needsRefresh}>
            <label>
              作業領域名
              <input
                value={name}
                maxLength={120}
                onChange={(e) => {
                  setName(e.target.value);
                  setPendingCreate(null);
                }}
              />
            </label>
            <label>
              基準ブランチ
              <input
                value={baseBranch}
                onChange={(e) => {
                  setBaseBranch(e.target.value);
                  setPendingCreate(null);
                }}
              />
            </label>
            <label>
              選択したブランチのHEAD
              <input
                value={base}
                onChange={(e) => {
                  setBase(e.target.value);
                  setPendingCreate(null);
                }}
              />
            </label>
            <button
              type="button"
              disabled={
                !queueId || !base || !baseBranch || pendingCreate !== null
              }
              onClick={() => {
                createId.current ??= crypto.randomUUID();
                void call({
                  operation: "create",
                  projectId,
                  queueId,
                  workspaceId: createId.current,
                  expectedGeneration: 0,
                  baseBranch,
                  baseCommit: base,
                  name: name || null,
                });
              }}
            >
              独立した作業領域を作成
            </button>
            {pendingCreate ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    void call({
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
                    setPendingCreate(null);
                    setNotice("作業領域は作成していません。");
                  }}
                >
                  作成を取り消す
                </button>
              </>
            ) : null}
            <label>
              既存の作業領域
              <select
                value={selectedExisting}
                onChange={(e) => setSelectedExisting(e.target.value)}
              >
                <option value="">選択してください</option>
                {rows.flatMap((row) =>
                  row.workspace === null
                    ? []
                    : [
                        <option
                          key={row.queueId}
                          value={row.workspace.workspaceId}
                        >
                          {row.workspace.name ?? row.workspace.workspaceId}
                        </option>,
                      ],
                )}
              </select>
            </label>
            <button
              type="button"
              disabled={!queueId || !selectedExisting}
              onClick={() => {
                const w = rows.find(
                  (row) => row.workspace?.workspaceId === selectedExisting,
                )?.workspace;
                if (w)
                  void call({
                    operation: "select",
                    projectId,
                    queueId,
                    workspaceId: w.workspaceId,
                    expectedGeneration: w.generation,
                  });
              }}
            >
              選択した受付でこの作業領域を使う
            </button>
          </fieldset>
        ) : null}
        {workspace && common ? (
          <>
            <dl>
              <dt>作業領域</dt>
              <dd>{workspace.name ?? workspace.workspaceId}</dd>
              <dt>ID／世代</dt>
              <dd>
                {workspace.workspaceId}／{workspace.generation}
              </dd>
              <dt>Base／HEAD</dt>
              <dd>
                {workspace.baseCommit}
                <br />
                {observedHead ?? workspace.head}
              </dd>
              <dt>状態</dt>
              <dd>
                {workspace.phase}
                {workspace.holdUntil ? `・保持期限 ${workspace.holdUntil}` : ""}
              </dd>
            </dl>
            <button
              type="button"
              onClick={() =>
                void call({
                  operation: "get",
                  projectId,
                  queueId,
                  workspaceId: workspace.workspaceId,
                })
              }
            >
              状態・変更一覧を再取得
            </button>
            <label>
              新しい表示名
              <input
                value={name}
                maxLength={120}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <button
              type="button"
              onClick={() =>
                void call({
                  ...common,
                  operation: "rename",
                  name: name || null,
                })
              }
            >
              表示名を変更
            </button>
            <label>
              調査保持期限（ISO日時）
              <input value={until} onChange={(e) => setUntil(e.target.value)} />
            </label>
            <button
              type="button"
              disabled={!until}
              onClick={() => void call({ ...common, operation: "hold", until })}
            >
              明示保持
            </button>
            <button
              type="button"
              onClick={() =>
                void call({ ...common, operation: "hold", until: null })
              }
            >
              保持解除
            </button>
            {workspace.phase === "ready"
              ? (() => {
                  const source = sourceCommit;
                  const oid = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;
                  return (
                    <fieldset>
                      <legend>Workspaceのコミットをマージ</legend>
                      <p>
                        確認したコミットIDを指定すると、現在の正本ブランチへマージします。競合時は作業ツリーに途中状態を残します。
                      </p>
                      <label>
                        WorkspaceのコミットID
                        <input
                          value={source}
                          onChange={(e) => {
                            setSourceCommit(e.target.value);
                            setConfirmed(false);
                          }}
                        />
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={confirmed}
                          onChange={(e) => setConfirmed(e.target.checked)}
                        />
                        このコミットを正本へ取り込むことを確認しました
                      </label>
                      <button
                        type="button"
                        disabled={
                          busy ||
                          needsRefresh ||
                          !confirmed ||
                          !oid.test(source)
                        }
                        onClick={() =>
                          void call({
                            projectId,
                            queueId,
                            workspaceId: workspace.workspaceId,
                            operation: "merge",
                            sourceCommit: source,
                          })
                        }
                      >
                        指定コミットをマージ
                      </button>
                    </fieldset>
                  );
                })()
              : null}
            <h3>変更内容を確認</h3>
            <div className="table-scroll">
              <ul>
                {paths.map((p) => (
                  <li key={p}>
                    <button
                      type="button"
                      onClick={() =>
                        void call({
                          operation: "inspect",
                          projectId,
                          queueId,
                          workspaceId: workspace.workspaceId,
                          path: p,
                        })
                      }
                    >
                      {p}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {preview ? (
              <>
                <p>
                  {preview.path} —{" "}
                  {preview.committed
                    ? preview.head
                    : (preview.blobId ?? "明示削除")}
                </p>
                <pre
                  style={{
                    maxHeight: "24rem",
                    overflow: "auto",
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                  }}
                >
                  {preview.patch ||
                    preview.content ||
                    (preview.binary
                      ? "binaryファイル。内容は表示していません。"
                      : "削除又は差分なし")}
                </pre>
              </>
            ) : null}
            <label>
              <input
                type="checkbox"
                checked={discardConfirmed}
                onChange={(e) => setDiscardConfirmed(e.target.checked)}
              />
              作業領域内の未採用変更も破棄することを確認しました
            </label>
            <button
              type="button"
              disabled={!discardConfirmed}
              onClick={() =>
                void call({
                  ...common,
                  operation: "discard",
                  expectedHead: workspace.head,
                  discardChanges: true,
                })
              }
            >
              この独立作業領域を終了・破棄
            </button>
          </>
        ) : null}
      </fieldset>
    </WorkbenchPanel>
  );
}
