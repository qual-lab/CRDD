/**
 * Workbenchの実行状況、操作の履歴、AI履歴を描画する。
 * @packageDocumentation
 * @responsibility 検査済み表示値と既存の操作境界を使い、当該画面・部品を構成する。
 * @trace ARCH-000012
 * @boundary 非秘密の表示ModelとBrowser DOM。
 * @security Reactのtext escapingと既存の資格非永続化を維持する。
 */
import type {
  AiHistoryPage,
  WorkHistoryPage,
  WorkObjectivePage,
  WorkObjectiveProgress,
} from "@qual-lab/crdd-server";
import {
  type ReactElement,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { readWorkbenchConnectionGeneration } from "../api/connection.ts";
import {
  requestWorkExecutionAction,
  type WorkExecutionAction,
} from "../api/mutations.ts";
import {
  workHistoryOperationLabels,
  workHistoryOutcomeLabels,
} from "../api/response.ts";
import {
  readAiHistoryPage,
  readMilestoneIds,
  readWorkObjectivePage,
  readWorkObjectiveProgress,
  readWorkHistoryPage,
} from "../api/view.ts";
import { EmptyState, WorkbenchPanel } from "./elements.ts";
import {
  useWorkDefinitionDetail,
  workDefinitionChangeMessages,
  type WorkDefinitionChangeResult,
  WorkDefinitionControls,
} from "./work-definition-controls.tsx";
import {
  actionMessages,
  EXECUTOR_REPORTED_FAILURE_LABEL,
  workAttemptReasonLabel,
  workAttemptStatusLabel,
  StandaloneTaskActivity,
  WorkAttemptRecoveryGuidance,
  WorkAttemptReviewDisclosure,
  WorkWorkspaceStart,
  workAttemptReviewLabel,
} from "./task-attempt-panel.tsx";

/** 明示の画面更新・対象・履歴ページごとに活動だけを取り直す。 */
export function RepositoryExecutionActivity({
  repositoryId,
  projectId,
  actionToken,
  browserSession,
  cursor,
  workHistoryCursor,
  refresh,
  historyRefresh,
  workspaceRefresh = 0,
  canWrite = false,
}: {
  repositoryId: string;
  projectId: string;
  actionToken: string;
  browserSession: boolean;
  cursor: string;
  workHistoryCursor: string;
  refresh: string;
  historyRefresh: string;
  workspaceRefresh?: number;
  canWrite?: boolean;
}): ReactElement {
  const generation = readWorkbenchConnectionGeneration();
  const scope = JSON.stringify([
    repositoryId,
    projectId,
    browserSession,
    cursor,
    historyRefresh,
    generation,
  ]);
  const [observed, setObserved] = useState<{
    scope: string;
    value: AiHistoryPage | null;
  } | null>(null);
  useEffect(() => {
    const owner = new AbortController();
    const publish = (value: AiHistoryPage | null) => {
      if (!owner.signal.aborted) setObserved({ scope, value });
    };
    void readAiHistoryPage(
      repositoryId,
      cursor,
      owner.signal,
      browserSession,
    ).then(publish, () => publish(null));
    return () => owner.abort();
  }, [repositoryId, browserSession, cursor, scope]);
  const current = observed?.scope === scope ? observed : null;
  return (
    <WorkbenchPanel
      id="runtime-activity"
      eyebrow="Runtime activity"
      title="現在の実行状況"
      status={null}
    >
      <ObjectiveActivity
        key={JSON.stringify([repositoryId, browserSession])}
        repositoryId={repositoryId}
        actionToken={actionToken}
        browserSession={browserSession}
        refresh={refresh}
        canWrite={canWrite}
        workspaceRefresh={workspaceRefresh}
      />
      <StandaloneTaskActivity
        key={JSON.stringify([
          repositoryId,
          browserSession,
          canWrite,
          generation,
        ])}
        repositoryId={repositoryId}
        actionToken={actionToken}
        browserSession={browserSession}
        canWrite={canWrite}
        refresh={refresh}
        generation={generation}
        workspaceRefresh={workspaceRefresh}
      />
      <ExecutionHistory
        observation={current?.value ?? null}
        waiting={current === null}
        repositoryId={browserSession ? repositoryId : null}
        workHistoryCursor={workHistoryCursor}
      />
      <WorkHistory
        repositoryId={repositoryId}
        browserSession={browserSession}
        cursor={workHistoryCursor}
        activityCursor={cursor}
        refresh={historyRefresh}
        generation={generation}
      />
    </WorkbenchPanel>
  );
}

const stageRoleLabels = { executor: "編集", reviewer: "レビュー" } as const;

/**
 * 選択中のリポジトリのAI履歴（各段）を新しい順に表示する。
 * @responsibility Objectiveの現在状態を推定せず、履歴の確認不能と空を区別する。
 * @trace ARCH-000012
 * @input 専用APIから受理したAI履歴と、取得中かどうか。
 * @returns Runtime Panelを返す。
 * @precondition Eventはリポジトリの範囲と上限をServerで確定済みである。
 * @postcondition 観測不能と0件を区別する。
 * @effect N/A: 表示要素の構築だけを行う。
 * @failure unknownをidleまたはcompletedへ畳まない。
 * @invariant Runtime AuthorityをBrowserで所有しない。
 * @boundary Runtime Activity Read ModelとBrowser表示の境界。
 * @security Host Path、Credential、生Provider出力を表示しない。
 * @concurrency Serverが確定したSnapshot順序を保つ。
 */
function ExecutionHistory({
  observation,
  waiting = false,
  repositoryId = null,
  workHistoryCursor = "",
}: {
  observation: AiHistoryPage | null;
  waiting?: boolean;
  repositoryId?: string | null;
  workHistoryCursor?: string;
}): ReactElement {
  return (
    <>
      {observation === null ? (
        <EmptyState>
          {waiting
            ? "実行履歴を取得しています。"
            : "実行履歴を確認できません。"}
        </EmptyState>
      ) : null}
      {observation && (
        <section>
          <h3>選択リポジトリのAI履歴</h3>
          {observation.stages.length === 0 ? (
            <EmptyState>記録されたAI実行はありません。</EmptyState>
          ) : (
            <ul>
              {observation.stages.map((stage) => (
                <li key={stage.stageId}>
                  <strong>{stage.status}</strong> {stageRoleLabels[stage.role]}
                  {stage.round > 0 ? `（是正${stage.round}周目）` : ""}{" "}
                  {stage.provider ?? "Provider不明"} /{" "}
                  {stage.model ?? "Model不明"} /{" "}
                  {stage.reasoningEffort ?? "推論量不明"}
                  {stage.failureCategory ? ` / ${stage.failureCategory}` : ""}
                  <small>
                    {stage.startedAt} /{" "}
                    {stage.elapsedMs === null
                      ? "所要時間未観測"
                      : `${stage.elapsedMs}ms`}{" "}
                    / トークン・費用は
                    {stage.inputTokens === null &&
                    stage.outputTokens === null &&
                    stage.cacheReadTokens === null &&
                    stage.cacheWriteTokens === null &&
                    stage.cost === null
                      ? "未観測"
                      : `入力${stage.inputTokens ?? "未観測"}・出力${stage.outputTokens ?? "未観測"}・キャッシュ読取り${stage.cacheReadTokens ?? "未観測"}・キャッシュ書込み${stage.cacheWriteTokens ?? "未観測"}・費用${
                          stage.cost === null
                            ? "未観測"
                            : `${stage.cost.amount} ${stage.cost.unit}${stage.cost.source === "estimated" ? "（推定）" : "（Provider報告）"}`
                        }`}{" "}
                    / Provider報告の所要時間
                    {stage.providerDurationMs === null
                      ? "未観測"
                      : `${stage.providerDurationMs}ms`}{" "}
                    / {stage.objectiveId ?? "単発Task"} / {stage.taskId} /{" "}
                    {stage.attemptId}
                  </small>
                </li>
              ))}
            </ul>
          )}
          {observation.nextCursor === null ? null : (
            <a
              className="page-link"
              href={`/?${new URLSearchParams({ ...(repositoryId !== null && { repositoryId }), ...(workHistoryCursor && { workHistoryCursor }), activityCursor: observation.nextCursor })}#runtime-activity`}
            >
              次の実行履歴
            </a>
          )}
        </section>
      )}
    </>
  );
}

/** 操作の履歴の読取りとページ送りはAI履歴の取得結果に依存しない。 */
function WorkHistory({
  repositoryId,
  browserSession,
  cursor,
  activityCursor,
  refresh,
  generation,
}: {
  repositoryId: string;
  browserSession: boolean;
  cursor: string;
  activityCursor: string;
  refresh: string;
  generation: number;
}): ReactElement {
  const scope = JSON.stringify([
    repositoryId,
    browserSession,
    cursor,
    refresh,
    generation,
  ]);
  const [observed, setObserved] = useState<{
    scope: string;
    page: WorkHistoryPage | null;
  } | null>(null);
  useEffect(() => {
    const owner = new AbortController();
    const publish = (page: WorkHistoryPage | null) => {
      if (!owner.signal.aborted) setObserved({ scope, page });
    };
    void readWorkHistoryPage(
      repositoryId,
      cursor,
      owner.signal,
      browserSession,
    ).then(publish, () => publish(null));
    return () => owner.abort();
  }, [repositoryId, browserSession, cursor, scope]);
  const current = observed?.scope === scope ? observed : null;
  const page = current?.page;
  return (
    <section id="work-history">
      <h3>選択リポジトリの操作の履歴</h3>
      {!page ? (
        <EmptyState>
          {current === null
            ? "操作の履歴を取得しています。"
            : "操作の履歴を確認できません。"}
        </EmptyState>
      ) : page.entries.length === 0 ? (
        <EmptyState>記録された操作はありません。</EmptyState>
      ) : (
        <ul>
          {page.entries.map(
            ({
              entryId,
              occurredAt,
              principalId,
              operation,
              outcome,
              target,
            }) => (
              <li key={entryId}>
                <strong>{workHistoryOutcomeLabels[outcome]}</strong>{" "}
                {workHistoryOperationLabels[operation]}
                <small>
                  <time dateTime={occurredAt}>{occurredAt}</time> /{" "}
                  {principalId}
                  {target.objectiveId && ` / Objective ${target.objectiveId}`}
                  {target.taskId && ` / Task ${target.taskId}`}
                  {target.attemptId && ` / 試行 ${target.attemptId}`}
                  {target.decisionId && ` / 判断 ${target.decisionId}`}
                  {target.workspaceId && ` / 作業領域 ${target.workspaceId}`}
                  {target.sourceWorkspaceId &&
                    ` / 取込元 ${target.sourceWorkspaceId}`}
                </small>
              </li>
            ),
          )}
        </ul>
      )}
      {page?.continuation && (
        <a
          className="page-link"
          href={`/?${new URLSearchParams({ ...(browserSession && { repositoryId }), ...(activityCursor && { activityCursor }), workHistoryCursor: page.continuation })}#work-history`}
        >
          次の操作の履歴
        </a>
      )}
    </section>
  );
}

const coordinationLabels = {
  idle: "未開始",
  waiting: "待機中",
  running: "進行中",
  paused: "一時停止中",
  ended: "調停終了",
};
function ObjectiveActivity({
  repositoryId,
  actionToken,
  browserSession,
  refresh,
  canWrite,
  workspaceRefresh,
}: {
  repositoryId: string;
  actionToken: string;
  browserSession: boolean;
  refresh: string;
  canWrite: boolean;
  workspaceRefresh: number;
}) {
  const [pageSelection, setPageSelection] = useState({
    cursor: "",
    revision: 0,
  });
  const { cursor } = pageSelection;
  const [selection, setSelection] = useState({ id: "", revision: 0 });
  const [selectedTask, setSelectedTask] = useState<{
    objectiveId: string;
    taskId: string;
  }>();
  const displayedGeneration = readWorkbenchConnectionGeneration();
  const actionScope = JSON.stringify([
    repositoryId,
    browserSession,
    canWrite,
    displayedGeneration,
    cursor,
    selection.id,
    selection.revision,
  ]);
  const activeAction = useRef<{
    scope: string;
    objectiveId: string;
    recovery: boolean;
    controller: AbortController;
  } | null>(null);
  const [notice, setNotice] = useState<{
    scope: string;
    objectiveId: string;
    generation: number;
    status: keyof typeof actionMessages;
  }>();
  const [definitionNotice, setDefinitionNotice] = useState<{
    scope: string;
    objectiveId: string;
    result: WorkDefinitionChangeResult;
    taskId?: string;
  }>();
  useLayoutEffect(
    () => () => {
      const active = activeAction.current;
      if (active?.scope === actionScope) {
        activeAction.current = null;
        active.controller.abort();
      }
    },
    [actionScope],
  );
  const [page, setPage] = useState<{
    scope: string;
    value: WorkObjectivePage | null;
  }>();
  const [progress, setProgress] = useState<{
    scope: string;
    value: WorkObjectiveProgress | null;
  }>();
  const scope = JSON.stringify([
    repositoryId,
    browserSession,
    displayedGeneration,
    cursor,
    pageSelection.revision,
    refresh,
  ]);
  useEffect(() => {
    const owner = new AbortController();
    const publish = (value: WorkObjectivePage | null) => {
      if (
        !owner.signal.aborted &&
        displayedGeneration === readWorkbenchConnectionGeneration()
      )
        setPage({ scope, value });
    };
    void readWorkObjectivePage(
      repositoryId,
      cursor,
      owner.signal,
      browserSession,
    ).then(publish, () => publish(null));
    return () => owner.abort();
  }, [repositoryId, browserSession, displayedGeneration, cursor, scope]);
  const current = page?.scope === scope ? page : undefined;
  const candidates = current?.value?.objectives ?? [];
  const [roadmapRevision, setRoadmapRevision] = useState(0);
  const [roadmap, setRoadmap] = useState<{
    scope: string;
    ids: ReadonlySet<string> | null;
  }>();
  const roadmapScope = JSON.stringify([
    repositoryId,
    browserSession,
    displayedGeneration,
    refresh,
    roadmapRevision,
  ]);
  const hasAssignedMilestone = candidates.some(
    (candidate) => "milestoneId" in candidate,
  );
  const roadmapForDisplay =
    roadmap?.scope === roadmapScope ? roadmap.ids : null;
  const needsRoadmap = hasAssignedMilestone && roadmap?.scope !== roadmapScope;
  useEffect(() => {
    if (!needsRoadmap) return;
    const owner = new AbortController();
    const publish = (ids: ReadonlySet<string> | null) => {
      if (
        !owner.signal.aborted &&
        displayedGeneration === readWorkbenchConnectionGeneration()
      )
        setRoadmap({ scope: roadmapScope, ids });
    };
    void readMilestoneIds(repositoryId, owner.signal, browserSession).then(
      publish,
      () => publish(null),
    );
    return () => owner.abort();
  }, [
    browserSession,
    displayedGeneration,
    needsRoadmap,
    repositoryId,
    roadmapScope,
  ]);
  const chosen =
    candidates.find(({ objectiveId }) => objectiveId === selection.id) ??
    (selection.id === "" && candidates.length === 1
      ? candidates[0]
      : undefined);
  const objectiveId = chosen?.objectiveId;
  const deletion = chosen && "deleting" in chosen ? chosen : undefined;
  const chosenMilestone =
    chosen && "milestoneId" in chosen ? chosen.milestoneId : undefined;
  const isMissingMilestone = (id: string | undefined) =>
    id !== undefined &&
    roadmapForDisplay !== null &&
    !roadmapForDisplay.has(id);
  useLayoutEffect(() => {
    const active = activeAction.current;
    if (
      current &&
      active &&
      !active.recovery &&
      active.objectiveId !== objectiveId
    ) {
      activeAction.current = null;
      active.controller.abort();
    }
  }, [current, objectiveId]);
  const progressScope = JSON.stringify([
    scope,
    objectiveId,
    selection.revision,
  ]);
  const definitionScope = {
    repositoryId,
    browserSession,
    generation: displayedGeneration,
    revision: progressScope,
  };
  const objectiveDetail = useWorkDefinitionDetail(
    {
      ...definitionScope,
      kind: "objective",
      id: objectiveId ?? "",
    },
    Boolean(canWrite && objectiveId && !deletion),
  );
  const taskId =
    selectedTask?.objectiveId === objectiveId
      ? selectedTask?.taskId
      : undefined;
  const taskDetail = useWorkDefinitionDetail(
    {
      ...definitionScope,
      kind: "task",
      id: taskId ?? "",
    },
    Boolean(canWrite && taskId && !deletion),
  );
  useEffect(() => {
    if (!objectiveId || deletion) return;
    const owner = new AbortController();
    const publish = (value: WorkObjectiveProgress | null) => {
      if (
        !owner.signal.aborted &&
        displayedGeneration === readWorkbenchConnectionGeneration()
      )
        setProgress({ scope: progressScope, value });
    };
    void readWorkObjectiveProgress(
      repositoryId,
      objectiveId,
      owner.signal,
      browserSession,
    ).then(publish, () => publish(null));
    return () => owner.abort();
  }, [
    repositoryId,
    browserSession,
    displayedGeneration,
    objectiveId,
    deletion,
    progressScope,
  ]);
  const observed = progress?.scope === progressScope ? progress : undefined;
  const currentNotice =
    notice?.scope === actionScope &&
    (notice.objectiveId === objectiveId ||
      (notice.status === "deleted" && !objectiveId)) &&
    notice.generation === displayedGeneration
      ? notice
      : undefined;
  const busy = currentNotice?.status === "pending";
  const refreshPage = () =>
    setPageSelection((previous) => ({
      ...previous,
      revision: previous.revision + 1,
    }));
  const refreshAfterDefinitionChange = (
    result: WorkDefinitionChangeResult,
    taskId?: string,
  ) => {
    if (!objectiveId) return;
    setDefinitionNotice({
      scope: actionScope,
      objectiveId,
      result,
      ...(taskId && { taskId }),
    });
    refreshPage();
  };
  const execute = async (action: WorkExecutionAction) => {
    const recovery =
      action.kind === "deleteObjective" &&
      deletion?.objectiveId === action.objectiveId;
    const offeredDeletion =
      action.kind === "deleteObjective" &&
      objectiveDetail?.id === action.objectiveId &&
      objectiveDetail.availableActions.includes("delete");
    if (
      !canWrite ||
      activeAction.current ||
      !objectiveId ||
      (!recovery &&
        (deletion ||
          (action.kind === "deleteObjective"
            ? !offeredDeletion
            : !observed?.value)))
    )
      return;
    const targetObjective = recovery ? action.objectiveId : objectiveId;
    if (!targetObjective) return;
    const generation = readWorkbenchConnectionGeneration();
    if (generation !== displayedGeneration) return;
    const entry = {
      scope: actionScope,
      objectiveId: targetObjective,
      recovery,
      controller: new AbortController(),
    };
    activeAction.current = entry;
    setDefinitionNotice(undefined);
    setNotice({
      scope: actionScope,
      objectiveId: targetObjective,
      generation,
      status: "pending",
    });
    let status: keyof typeof actionMessages;
    try {
      status = await requestWorkExecutionAction(
        repositoryId,
        action,
        actionToken,
        entry.controller.signal,
        browserSession,
      );
    } catch {
      status = "unknown";
    }
    if (activeAction.current !== entry || entry.controller.signal.aborted)
      return;
    activeAction.current = null;
    if (generation !== readWorkbenchConnectionGeneration()) {
      setNotice((previous) =>
        previous?.generation === generation ? undefined : previous,
      );
      return;
    }
    setNotice({
      scope: actionScope,
      objectiveId: targetObjective,
      generation,
      status,
    });
    // 受付・明示拒否・応答不明で共通。操作は再度送らず正本の現在値を読み直す。
    refreshPage();
  };
  const next = current?.value?.continuation;
  const select = (id: string) => {
    const active = activeAction.current;
    activeAction.current = null;
    active?.controller.abort();
    setSelection((previous) => ({ id, revision: previous.revision + 1 }));
  };
  const openPage = (newCursor: string) => {
    select("");
    setPageSelection((previous) => ({
      cursor: newCursor,
      revision: previous.revision + 1,
    }));
  };
  const state = observed?.value?.coordinationState;
  return (
    <section>
      <h3>実行目標（Objective）</h3>
      {!current ? (
        <EmptyState>実行目標を取得しています。</EmptyState>
      ) : !current.value ? (
        <EmptyState>
          実行目標の保存先が未準備か、現在確認できません。
        </EmptyState>
      ) : candidates.length === 0 ? (
        <EmptyState>
          {cursor
            ? "このページに実行目標はありません。"
            : "登録済みの実行目標はありません。"}
        </EmptyState>
      ) : (
        <label>
          実行目標
          <select
            value={objectiveId ?? ""}
            onChange={(event) => select(event.target.value)}
          >
            <option value="">実行目標を選択</option>
            {candidates.map((candidate) => (
              <option key={candidate.objectiveId} value={candidate.objectiveId}>
                {candidate.title}
                {candidates.some(
                  (other) =>
                    other.objectiveId !== candidate.objectiveId &&
                    other.title === candidate.title,
                )
                  ? ` (${candidate.objectiveId})`
                  : ""}
                {" / "}
                {"deleting" in candidate
                  ? "削除中"
                  : coordinationLabels[candidate.coordinationState]}
                {"milestoneId" in candidate &&
                isMissingMilestone(candidate.milestoneId)
                  ? " / ⚠ ロードマップにない版"
                  : null}
              </option>
            ))}
          </select>
        </label>
      )}
      {isMissingMilestone(chosenMilestone) && (
        <p>
          <span aria-hidden="true">⚠ </span>版 {chosenMilestone}{" "}
          はロードマップの一覧にありません。
        </p>
      )}
      {current?.value && cursor && (
        <button type="button" onClick={() => openPage("")}>
          実行目標の一覧の先頭へ
        </button>
      )}
      {next && (
        <button type="button" onClick={() => openPage(next)}>
          次の実行目標
        </button>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setRoadmapRevision((value) => value + 1);
          refreshPage();
        }}
      >
        実行目標を更新
      </button>
      {currentNotice && (
        <p role="status">
          {currentNotice.status === "unknown" && deletion
            ? "削除が中断しました。一覧の削除中の対象から続行できます。"
            : actionMessages[currentNotice.status]}
        </p>
      )}
      {definitionNotice?.scope === actionScope &&
        (!objectiveId || definitionNotice.objectiveId === objectiveId) &&
        (!definitionNotice.taskId ||
          (selectedTask?.taskId === definitionNotice.taskId &&
            selectedTask.objectiveId === definitionNotice.objectiveId)) && (
          <p role="status">
            {workDefinitionChangeMessages[definitionNotice.result]}
          </p>
        )}
      {canWrite && deletion && (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            const { objectiveId } = deletion;
            if (
              window.confirm(
                `Objective「${deletion.title}」（${objectiveId}）の削除を続けます。残りの所属Taskも削除されます。続けますか？`,
              )
            )
              void execute({
                kind: "deleteObjective",
                objectiveId,
              });
          }}
        >
          中断した削除を再開
        </button>
      )}
      {current?.value && selection.id && !objectiveId ? (
        <EmptyState>選択した実行目標は現在の一覧にありません。</EmptyState>
      ) : null}
      {canWrite && objectiveId && !deletion && (
        <WorkDefinitionControls
          key={objectiveId}
          {...definitionScope}
          actionToken={actionToken}
          detail={objectiveDetail}
          busy={busy}
          onResult={refreshAfterDefinitionChange}
          onDelete={() =>
            void execute({ kind: "deleteObjective", objectiveId })
          }
        />
      )}
      {objectiveId &&
        !deletion &&
        (observed?.value ? (
          <>
            <p>
              {coordinationLabels[observed.value.coordinationState]} /{" "}
              {observed.value.workspaceId ?? "作業領域未指定"}
            </p>
            {observed.value.pauseReason === "start_authorization_lapsed" && (
              <p role="status">
                開始した利用者の権限が失効した（ログアウト・権限の取消・Serverの再起動など）ため、一時停止しました。続ける場合は継続し、やめる場合は終了してください。
              </p>
            )}
            {canWrite && (state === "idle" || state === "ended") && (
              <WorkWorkspaceStart
                key={JSON.stringify([progressScope, workspaceRefresh])}
                repositoryId={repositoryId}
                browserSession={browserSession}
                busy={busy}
                label="Objectiveを開始"
                onStart={(workspaceId) =>
                  void execute({ kind: "start", objectiveId, workspaceId })
                }
              />
            )}
            {canWrite && observed.value.availableActions?.includes("pause") && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void execute({ kind: "pause", objectiveId })}
              >
                調停を一時停止
              </button>
            )}
            {canWrite &&
              observed.value.availableActions?.includes("resume") && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void execute({ kind: "resume", objectiveId })}
                >
                  調停を継続
                </button>
              )}
            {canWrite && observed.value.availableActions?.includes("end") && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void execute({ kind: "end", objectiveId })}
              >
                調停を終了
              </button>
            )}
            <ul>
              {observed.value.tasks.map(
                ({ taskId, title, attempt }, _, tasks) => (
                  <li key={taskId}>
                    {title}
                    {tasks.some(
                      (other) =>
                        other.taskId !== taskId && other.title === title,
                    )
                      ? ` (${taskId})`
                      : ""}
                    :{" "}
                    {attempt
                      ? `${workAttemptStatusLabel(attempt)} / ${attempt.attemptId}`
                      : "未試行"}
                    {attempt?.state === "terminal" &&
                      attempt.review &&
                      ` / ${workAttemptReviewLabel(attempt.review, attempt.reason)}`}
                    {attempt?.state === "terminal" &&
                      attempt.reason === "independent_review_not_approved" &&
                      " / 独立レビューで未承認"}
                    {attempt?.state === "terminal" &&
                      attempt.reason === "executor_reported_failure" &&
                      ` / ${EXECUTOR_REPORTED_FAILURE_LABEL}`}
                    {attempt && workAttemptReasonLabel(attempt)}
                    {attempt && (
                      <WorkAttemptRecoveryGuidance attempt={attempt} />
                    )}
                    {attempt?.state === "terminal" &&
                      (attempt.review ||
                        attempt.reason === "executor_reported_failure") && (
                        <WorkAttemptReviewDisclosure
                          key={JSON.stringify([
                            progressScope,
                            taskId,
                            attempt.attemptId,
                          ])}
                          repositoryId={repositoryId}
                          taskId={taskId}
                          attemptId={attempt.attemptId}
                          browserSession={browserSession}
                          generation={displayedGeneration}
                        />
                      )}
                    {canWrite && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          aria-expanded={
                            selectedTask?.objectiveId === objectiveId &&
                            selectedTask.taskId === taskId
                          }
                          onClick={() => {
                            setDefinitionNotice(undefined);
                            setSelectedTask((previous) =>
                              previous?.objectiveId === objectiveId &&
                              previous.taskId === taskId
                                ? undefined
                                : { objectiveId, taskId },
                            );
                          }}
                        >
                          {title}の定義の操作
                        </button>
                        {selectedTask?.objectiveId === objectiveId &&
                          selectedTask.taskId === taskId && (
                            <WorkDefinitionControls
                              key={taskId}
                              {...definitionScope}
                              actionToken={actionToken}
                              detail={taskDetail}
                              busy={busy}
                              onResult={(result) =>
                                refreshAfterDefinitionChange(result, taskId)
                              }
                            />
                          )}
                      </>
                    )}
                    {canWrite &&
                      (attempt?.state === "dispatching" ||
                        attempt?.state === "paused") &&
                      attempt.availableActions?.includes("cancel") && (
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`${taskId}の試行の取消を要求`}
                          onClick={() =>
                            void execute({
                              kind: "cancel",
                              taskId,
                              attemptId: attempt.attemptId,
                            })
                          }
                        >
                          試行の取消を要求
                        </button>
                      )}
                  </li>
                ),
              )}
            </ul>
          </>
        ) : (
          <EmptyState>
            {observed
              ? "選択した実行目標の進捗を確認できません。"
              : "進捗を取得しています。"}
          </EmptyState>
        ))}
    </section>
  );
}
