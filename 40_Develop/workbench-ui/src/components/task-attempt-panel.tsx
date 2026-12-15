/**
 * 単発Taskの保存済み試行を照会し、利用者が選んだ実行操作だけを送る。
 * @responsibility 試行状態・レビュー結果・実行可能な操作を表示し、明示された操作だけを送信する。
 * @packageDocumentation
 * @trace ARCH-000012
 * @boundary 同一オリジンの登録・実行API。別対象への切替や再送はしない。
 */
import type {
  WorkAttemptReviewDetails,
  WorkObjectiveProgress,
} from "@qual-lab/crdd-server";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { readWorkbenchConnectionGeneration } from "../api/connection.ts";
import {
  requestWorkExecutionAction,
  type WorkExecutionAction,
} from "../api/mutations.ts";
import {
  readLatestWorkTaskAttempt,
  readWorkTaskAttempt,
  readWorkTaskPage,
  readWorkWorkspacePage,
} from "../api/view.ts";
import { EmptyState } from "./elements.ts";
import {
  useWorkDefinitionDetail,
  workDefinitionChangeMessages,
  type WorkDefinitionChangeResult,
  WorkDefinitionControls,
} from "./work-definition-controls.tsx";

const attemptLabels = {
  accepted: "受付済み",
  dispatching: "引渡し中",
  interrupted: "実行プロセスの中断を検出（回収未確認）",
  recovering: "中断を検出（回収中）",
  unconfirmed: "自動回収を確認できません",
  paused: "停止確認済み",
  completed: "完了",
  failed: "失敗",
  cancelled: "取消済み",
};

export function workAttemptStatusLabel(
  attempt: NonNullable<WorkObjectiveProgress["tasks"][number]["attempt"]>,
) {
  if (attempt.state === "terminal")
    return attempt.outcome === "interrupted"
      ? "中断確定（回収済み）"
      : attemptLabels[attempt.outcome];
  return attemptLabels[attempt.executionObservation ?? attempt.state];
}

const failureReasonLabels: Readonly<Record<string, string>> = {
  workspace_submodule_fetch_required:
    "子リポジトリに必要なコミットがありません",
  workspace_submodule_unexpanded: "未展開の子リポジトリがあります",
  workspace_submodule_uncommitted:
    "子リポジトリの追加・削除がコミットされていません",
  workspace_unavailable: "作業領域を使えません",
  workspace_changed: "起動直前に作業領域が変わりました",
  start_authorization_lapsed: "開始した利用者の権限が失効しました",
  start_authorization_unobservable:
    "開始した利用者または作業領域を再確認できず、起動を中止しました",
  work_execution_plan_unavailable: "AIの選定または実行環境を確定できません",
  work_host_creation_failed: "実行環境を作成できませんでした",
  work_execution_mount_unavailable: "作業領域を実行環境へ接続できませんでした",
};
const waitingReasonLabels: Readonly<Record<string, string>> = {
  workspace_busy: "作業領域が使用中のため待機中",
  attempt_not_next: "先に実行する試行があるため待機中",
  objective_paused: "Objectiveが一時停止中のため待機中",
};

/** 起動できなかった理由、又は待ち直している理由を表示用の文へ変える。未知の理由はコードのまま示す。 */
export function workAttemptReasonLabel(
  attempt: NonNullable<WorkObjectiveProgress["tasks"][number]["attempt"]>,
) {
  if (attempt.state === "terminal" && attempt.failureReason)
    return ` / ${failureReasonLabels[attempt.failureReason] ?? "起動前に停止"}（${attempt.failureReason}）`;
  const waiting =
    attempt.state === "accepted" && "waitingReason" in attempt
      ? attempt.waitingReason
      : undefined;
  return typeof waiting === "string"
    ? ` / ${waitingReasonLabels[waiting] ?? waiting}`
    : "";
}

/** 回収未確認の観測だけに、再実行ではなく既存の回復手順を案内する。 */
export function WorkAttemptRecoveryGuidance({
  attempt,
}: Readonly<{
  attempt: NonNullable<WorkObjectiveProgress["tasks"][number]["attempt"]>;
}>) {
  if (attempt.state === "terminal" && attempt.executionEffects === "unknown")
    return (
      <p>試行の中断は確定しました。外部送信や書込みが発生したかは不明です。</p>
    );
  if (
    attempt.state === "dispatching" &&
    attempt.executionObservation === "recovering"
  )
    return <p>元の試行を回収しています。同じ作業を再実行しないでください。</p>;
  if (
    attempt.state !== "dispatching" ||
    (attempt.executionObservation !== "interrupted" &&
      attempt.executionObservation !== "unconfirmed")
  )
    return null;
  return (
    <p>
      同じ作業を再実行せず、試行ID（{attempt.attemptId}
      ）を管理担当者に伝え、既存の回復手順で確認を依頼してください。
      {attempt.recoveryId ? (
        <>
          管理担当者は停止状態を確認してから
          <code>coordinator recovery inspect {attempt.recoveryId}</code>{" "}
          を使います。
        </>
      ) : (
        "回復IDを確認できないため、管理担当者に回復記録の確認を依頼してください。"
      )}
      回収の完了や外部送信・書込みの有無は確認できていません。
    </p>
  );
}

/** レビューの周回番号。初回のレビューを周回0とし、是正のたびに1増える（保存済みの周回数）。 */
export function workAttemptReviewRoundLabel(roundCount: number) {
  return `周回${roundCount}のレビュー`;
}

/**
 * 保存済みのレビュー要約を周回番号付きで示す。
 * 是正の段で実行役が失敗を報告した試行では、要約は今回の判定ではなく前の周回のものと明示する。
 */
export function workAttemptReviewLabel(
  review: Readonly<{
    decision: "approved" | "changes_requested";
    findingCount: number;
    roundCount: number;
  }>,
  reason?: string,
) {
  const decision = review.decision === "approved" ? "承認" : "変更要求";
  const round = workAttemptReviewRoundLabel(review.roundCount);
  const summary = `${decision}（指摘 ${review.findingCount} 件）`;
  return reason === "executor_reported_failure"
    ? `前の周回の独立レビュー（${round}）: ${summary}。今回の周回はレビューしていない`
    : `独立レビュー（${round}）: ${summary}`;
}

const findingSeverityLabels = {
  critical: "重大",
  high: "高",
  medium: "中",
  low: "低",
  info: "参考",
} satisfies Record<
  WorkAttemptReviewDetails["findings"][number]["severity"],
  string
>;
const findingCategoryLabels = {
  acceptance_criterion_not_met: "受入条件の未達",
  implementation_defect: "実装の不備",
  verification_defect: "検証の不備",
  security_or_authority_defect: "安全性・権限の不備",
} satisfies Record<
  WorkAttemptReviewDetails["findings"][number]["category"],
  string
>;

/** 所見は外部モデルの文字列なので、リンクやHTMLに変換しない。 */
export function WorkAttemptReviewReport({
  report,
}: Readonly<{ report: WorkAttemptReviewDetails }>) {
  const occurrences = new Map<string, number>();
  const rows = report.findings.map((finding) => {
    const identity = JSON.stringify([
      finding.path,
      finding.criterionNumber,
      finding.category,
      finding.severity,
      finding.message,
    ]);
    const ordinal = (occurrences.get(identity) ?? 0) + 1;
    occurrences.set(identity, ordinal);
    return { finding, key: `${identity}:${ordinal}` };
  });
  return (
    <section aria-label="独立レビューの詳細">
      <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
        {report.summary}
      </p>
      {rows.length > 0 && (
        <ol>
          {rows.map(({ finding, key }) => (
            <li key={key}>
              {findingSeverityLabels[finding.severity]} /{" "}
              {findingCategoryLabels[finding.category]} / 受入条件{" "}
              {finding.criterionNumber} / <code>{finding.path}</code>
              <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                {finding.message}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export const EXECUTOR_REPORTED_FAILURE_LABEL =
  "実行役のAIが完了できなかったと報告（レビューせずに停止）";

/** 理由はAIが書いた文字列なので、リンクやHTMLに変換しない。 */
export function WorkAttemptExecutorFailureReport({
  report,
}: Readonly<{ report: Readonly<{ summary: string }> }>) {
  return (
    <section aria-label="実行役が報告した理由">
      <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
        {report.summary}
      </p>
    </section>
  );
}

/** Objectiveの一覧は要約のまま、利用者の操作で対象試行だけを照会する。レビューの本文と実行役の理由のどちらかを表示する。 */
export function WorkAttemptReviewDisclosure({
  repositoryId,
  taskId,
  attemptId,
  browserSession,
  generation,
}: Readonly<{
  repositoryId: string;
  taskId: string;
  attemptId: string;
  browserSession: boolean;
  generation: number;
}>) {
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState<
    | {
        report: WorkAttemptReviewDetails | null;
        roundCount: number | null;
        executorFailure: Readonly<{ summary: string }> | null;
      }
    | null
    | undefined
  >();
  useEffect(() => {
    if (!open || generation !== readWorkbenchConnectionGeneration()) return;
    const owner = new AbortController();
    const publish = (value: typeof read) => {
      if (
        !owner.signal.aborted &&
        generation === readWorkbenchConnectionGeneration()
      )
        setRead(value);
    };
    void readWorkTaskAttempt(
      repositoryId,
      taskId,
      attemptId,
      owner.signal,
      browserSession,
    ).then(
      (value) =>
        publish(
          value
            ? {
                report: value.reviewDetails ?? null,
                roundCount:
                  value.state === "terminal" && value.review
                    ? value.review.roundCount
                    : null,
                executorFailure: value.executorFailureDetails ?? null,
              }
            : null,
        ),
      () => publish(null),
    );
    return () => owner.abort();
  }, [open, repositoryId, taskId, attemptId, browserSession, generation]);
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setRead(undefined);
          setOpen(!open);
        }}
      >
        {open ? "結果の詳細を閉じる" : "結果の詳細を表示"}
      </button>
      {open &&
        (read === undefined ? (
          <p role="status">結果の詳細を取得しています。</p>
        ) : read === null ? (
          <p>結果の詳細を取得できません。</p>
        ) : read.report ? (
          <>
            <p>
              独立レビューの詳細
              {read.roundCount !== null &&
                `（${workAttemptReviewRoundLabel(read.roundCount)}）`}
            </p>
            <WorkAttemptReviewReport report={read.report} />
          </>
        ) : read.executorFailure ? (
          <>
            <p>実行役が報告した理由</p>
            <WorkAttemptExecutorFailureReport report={read.executorFailure} />
          </>
        ) : (
          <p>結果の詳細は保存されていません。</p>
        ))}
    </>
  );
}

export const actionMessages = {
  pending: "操作を送信しています。",
  cancelled: "試行を取り消しました。",
  accepted: "受け付けました。起動・完了は進捗で確認してください。",
  paused: "調停を一時停止しました。引渡し済みの試行は続行します。",
  ended: "調停を終了し、作業領域を解放しました。Taskの結果は変わりません。",
  deleted: "Objectiveと所属するTaskを削除しました。",
  cancellation_requested:
    "取消を要求しました。停止の確定は試行の状態で確認してください。",
  rejected:
    "要求は受け付けられませんでした。権限と最新の進捗を確認してください。",
  busy: "混雑のため操作は始まりませんでした。少し待ってから再試行できます。",
  workspace_submodule_fetch_required:
    "サブモジュールの子に必要なコミットが手元にありません。作業領域の「子（サブモジュール）」で「リモートから取得」し、展開してから開始し直してください。",
  workspace_submodule_unexpanded:
    "未展開のサブモジュールの子があります。作業領域の「子（サブモジュール）」で展開してから開始し直してください。",
  workspace_submodule_uncommitted:
    "サブモジュールの子の追加・削除がコミットされていません。作業領域で `.gitmodules` と子のパスをステージしてコミットしてから開始し直してください。",
  unknown:
    "操作結果を確認できません。同じ要求を再送せず、最新の進捗を確認してください。",
};

export function WorkWorkspaceStart({
  repositoryId,
  browserSession,
  busy,
  label,
  onStart,
}: {
  repositoryId: string;
  browserSession: boolean;
  busy: boolean;
  label: string;
  onStart: (workspaceId: string) => void;
}) {
  const [request, setRequest] = useState({ cursor: "", revision: 0 });
  const [page, setPage] = useState<{
    request: typeof request;
    value: Awaited<ReturnType<typeof readWorkWorkspacePage>> | null;
  }>();
  const [selection, setSelection] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    const generation = readWorkbenchConnectionGeneration();
    const publish = (
      value: Awaited<ReturnType<typeof readWorkWorkspacePage>> | null,
    ) => {
      if (
        !abort.signal.aborted &&
        generation === readWorkbenchConnectionGeneration()
      )
        setPage({ request, value });
    };
    void readWorkWorkspacePage(
      repositoryId,
      request.cursor,
      abort.signal,
      browserSession,
    ).then(publish, () => publish(null));
    return () => abort.abort();
  }, [repositoryId, browserSession, request]);
  const current = page?.request === request ? page : undefined;
  const workspaces = current?.value?.workspaces ?? [];
  const workspaceId = workspaces.some(
    ({ workspaceId }) => workspaceId === selection,
  )
    ? selection
    : "";
  const next = current?.value?.continuation;
  const openPage = (cursor: string) => {
    setSelection("");
    setRequest((previous) => ({ cursor, revision: previous.revision + 1 }));
  };
  return (
    <fieldset disabled={busy}>
      <legend>実行を開始する作業領域</legend>
      {!current ? (
        <EmptyState>作業領域の一覧を確認しています。</EmptyState>
      ) : !current.value ? (
        <EmptyState>作業領域の一覧を確認できません。</EmptyState>
      ) : workspaces.length === 0 ? (
        <EmptyState>
          {request.cursor
            ? "このページに作業領域はありません。"
            : "作業領域はありません。"}
        </EmptyState>
      ) : (
        <label>
          作業領域
          <select
            value={workspaceId}
            onChange={(event) => setSelection(event.target.value)}
          >
            <option value="">作業領域を選択</option>
            {workspaces.map(({ workspaceId, name }) => (
              <option key={workspaceId} value={workspaceId}>
                {workspaceId === "direct"
                  ? `${name}（リポジトリの作業ツリー）`
                  : `${name}（${workspaceId}）`}
              </option>
            ))}
          </select>
        </label>
      )}
      {request.cursor && (
        <button type="button" onClick={() => openPage("")}>
          作業領域の一覧の先頭へ
        </button>
      )}
      {next && (
        <button type="button" onClick={() => openPage(next)}>
          次の作業領域
        </button>
      )}
      <button type="button" onClick={() => openPage(request.cursor)}>
        作業領域の一覧を更新
      </button>
      <button
        type="button"
        disabled={!workspaceId}
        onClick={() => {
          if (workspaceId) onStart(workspaceId);
        }}
      >
        {label}
      </button>
    </fieldset>
  );
}

type TaskPanelContext = Readonly<{
  repositoryId: string;
  actionToken: string;
  browserSession: boolean;
  refresh: string;
  canWrite: boolean;
  workspaceRefresh: number;
  generation: number;
}>;

export function StandaloneTaskActivity(props: TaskPanelContext) {
  const { repositoryId, browserSession, refresh, generation } = props;
  const [cursor, setCursor] = useState("");
  const [selected, setSelected] = useState("");
  const [revision, setRevision] = useState(0);
  const actionScope = JSON.stringify([
    repositoryId,
    browserSession,
    generation,
    selected,
    cursor,
    props.canWrite,
  ]);
  const [definitionNotice, setDefinitionNotice] = useState<{
    scope: string;
    result: WorkDefinitionChangeResult;
  }>();
  const scope = JSON.stringify([cursor, revision, refresh]);
  const [page, setPage] = useState<{
    scope: string;
    value: Awaited<ReturnType<typeof readWorkTaskPage>> | null;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    const publish = (
      value: Awaited<ReturnType<typeof readWorkTaskPage>> | null,
    ) => {
      if (
        !controller.signal.aborted &&
        generation === readWorkbenchConnectionGeneration()
      )
        setPage({ scope, value });
    };
    void readWorkTaskPage(
      repositoryId,
      cursor,
      controller.signal,
      browserSession,
    ).then(publish, () => publish(null));
    return () => controller.abort();
  }, [repositoryId, cursor, scope, browserSession, generation]);
  const current = page?.scope === scope ? page : undefined;
  const tasks =
    current?.value?.tasks.filter((task) => task.objectiveId === null) ?? [];
  const chosen = tasks.find((task) => task.taskId === selected);
  const openPage = (next: string) => {
    setSelected("");
    setCursor(next);
  };
  return (
    <section>
      <h3>単発Task（Objectiveに未所属）</h3>
      {!current ? (
        <EmptyState>Task一覧を取得しています。</EmptyState>
      ) : !current.value ? (
        <EmptyState>Task一覧を確認できません。</EmptyState>
      ) : !tasks.length ? (
        <EmptyState>このページに単発Taskはありません。</EmptyState>
      ) : (
        <label>
          単発Task
          <select
            value={chosen?.taskId ?? ""}
            onChange={(event) => {
              setDefinitionNotice(undefined);
              setSelected(event.target.value);
            }}
          >
            <option value="">Taskを選択</option>
            {tasks.map((task) => (
              <option key={task.taskId} value={task.taskId}>
                {task.title}
                {tasks.some(
                  (other) =>
                    other.taskId !== task.taskId && other.title === task.title,
                )
                  ? ` (${task.taskId})`
                  : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      {cursor && (
        <button type="button" onClick={() => openPage("")}>
          Task一覧の先頭へ
        </button>
      )}
      {current?.value?.continuation && (
        <button
          type="button"
          onClick={() => openPage(current.value?.continuation ?? "")}
        >
          次のTask
        </button>
      )}
      <button type="button" onClick={() => setRevision((value) => value + 1)}>
        Task一覧を更新
      </button>
      {definitionNotice?.scope === actionScope && (
        <p role="status">
          {workDefinitionChangeMessages[definitionNotice.result]}
        </p>
      )}
      {chosen && (
        <StandaloneTaskAttempt
          key={chosen.taskId}
          {...props}
          taskId={chosen.taskId}
          title={chosen.title}
          onDefinitionChange={(result) => {
            setDefinitionNotice({ scope: actionScope, result });
            setRevision((value) => value + 1);
          }}
        />
      )}
    </section>
  );
}

function StandaloneTaskAttempt({
  repositoryId,
  actionToken,
  browserSession,
  refresh,
  canWrite,
  workspaceRefresh,
  generation,
  taskId,
  title,
  onDefinitionChange,
}: TaskPanelContext & {
  taskId: string;
  title: string;
  onDefinitionChange: (result: WorkDefinitionChangeResult) => void;
}) {
  const [revision, setRevision] = useState(0);
  const scope = JSON.stringify([revision, refresh]);
  const [attempt, setAttempt] = useState<{
    scope: string;
    value: Awaited<ReturnType<typeof readLatestWorkTaskAttempt>> | undefined;
  }>();
  const [notice, setNotice] = useState<keyof typeof actionMessages>();
  const active = useRef<AbortController | null>(null);
  useLayoutEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [],
  );
  useEffect(() => {
    const controller = new AbortController();
    const publish = (
      value: Awaited<ReturnType<typeof readLatestWorkTaskAttempt>> | undefined,
    ) => {
      if (
        !controller.signal.aborted &&
        generation === readWorkbenchConnectionGeneration()
      )
        setAttempt({ scope, value });
    };
    void readLatestWorkTaskAttempt(
      repositoryId,
      taskId,
      controller.signal,
      browserSession,
    ).then(publish, () => publish(undefined));
    return () => controller.abort();
  }, [repositoryId, taskId, scope, browserSession, generation]);
  const detail = useWorkDefinitionDetail(
    {
      repositoryId,
      browserSession,
      generation,
      kind: "task",
      id: taskId,
      revision: scope,
    },
    canWrite,
  );
  const current = attempt?.scope === scope ? attempt : undefined;
  const value = current?.value;
  const busy = notice === "pending";
  const refreshAttempt = () => setRevision((number) => number + 1);
  const send = async (action: WorkExecutionAction) => {
    if (
      !canWrite ||
      value === undefined ||
      active.current ||
      generation !== readWorkbenchConnectionGeneration()
    )
      return;
    const controller = new AbortController();
    active.current = controller;
    setNotice("pending");
    const result = await requestWorkExecutionAction(
      repositoryId,
      action,
      actionToken,
      controller.signal,
      browserSession,
    ).catch(() => "unknown" as const);
    if (
      active.current !== controller ||
      controller.signal.aborted ||
      generation !== readWorkbenchConnectionGeneration()
    )
      return;
    active.current = null;
    setNotice(result);
    refreshAttempt();
  };
  return (
    <section>
      <h4>{title}の最新試行</h4>
      {!current ? (
        <p>試行を確認しています。</p>
      ) : value === undefined ? (
        <p>試行を確認できません。</p>
      ) : value === null ? (
        <p>保存済みの試行はありません。</p>
      ) : (
        <p>
          {workAttemptStatusLabel(value)} / {value.attemptId} /{" "}
          {value.workspaceId}
          {value.state === "terminal" &&
            value.review &&
            ` / ${workAttemptReviewLabel(value.review, value.reason)}`}
          {value.state === "terminal" &&
            value.reason === "independent_review_not_approved" &&
            " / 独立レビューで未承認"}
          {value.state === "terminal" &&
            value.reason === "executor_reported_failure" &&
            ` / ${EXECUTOR_REPORTED_FAILURE_LABEL}`}
          {workAttemptReasonLabel(value)}
        </p>
      )}
      {value?.state === "terminal" && value.reviewDetails && (
        <details>
          <summary>
            独立レビューの詳細
            {value.review &&
              `（${workAttemptReviewRoundLabel(value.review.roundCount)}）`}
          </summary>
          <WorkAttemptReviewReport report={value.reviewDetails} />
        </details>
      )}
      {value?.state === "terminal" && value.executorFailureDetails && (
        <details>
          <summary>実行役が報告した理由</summary>
          <WorkAttemptExecutorFailureReport
            report={value.executorFailureDetails}
          />
        </details>
      )}
      {value && <WorkAttemptRecoveryGuidance attempt={value} />}
      {notice && <p role="status">{actionMessages[notice]}</p>}
      <button type="button" disabled={busy} onClick={refreshAttempt}>
        試行を更新
      </button>
      {canWrite && (
        <WorkDefinitionControls
          {...{
            repositoryId,
            actionToken,
            browserSession,
            generation,
            detail,
            busy,
            onResult: onDefinitionChange,
          }}
        />
      )}
      {canWrite &&
        (value === null || value?.state === "terminal") &&
        detail?.availableActions.some((action) => action === "start") && (
          <WorkWorkspaceStart
            key={JSON.stringify([scope, workspaceRefresh])}
            repositoryId={repositoryId}
            browserSession={browserSession}
            busy={busy}
            label={value === null ? "Taskを開始" : "新しい試行を開始"}
            onStart={(workspaceId) =>
              void send({ kind: "startTask", taskId, workspaceId })
            }
          />
        )}
      {canWrite && value?.availableActions.includes("cancel") && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void send({ kind: "cancel", taskId, attemptId: value.attemptId })
          }
        >
          単発試行の取消を要求
        </button>
      )}
    </section>
  );
}
