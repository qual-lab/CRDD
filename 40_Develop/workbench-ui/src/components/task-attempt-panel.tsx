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
  readWorkTaskStartAvailability,
  readWorkWorkspacePage,
} from "../api/view.ts";
import { EmptyState } from "./elements.ts";

const attemptLabels = {
  accepted: "受付済み",
  dispatching: "引渡し中",
  interrupted: "実行プロセスの中断を検出（回収未確認）",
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

export function workAttemptReviewLabel(
  review: Readonly<{
    decision: "approved" | "changes_requested";
    findingCount: number;
    roundCount: number;
  }>,
) {
  const decision = review.decision === "approved" ? "承認" : "変更要求";
  return `独立レビュー: ${decision}（指摘 ${review.findingCount} 件・${review.roundCount} 周）`;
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

/** Objectiveの一覧は要約のまま、利用者の操作で対象試行だけを照会する。 */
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
    { report: WorkAttemptReviewDetails | null } | null | undefined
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
        publish(value ? { report: value.reviewDetails ?? null } : null),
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
        {open ? "レビュー詳細を閉じる" : "レビュー詳細を表示"}
      </button>
      {open &&
        (read === undefined ? (
          <p role="status">レビュー詳細を取得しています。</p>
        ) : read === null ? (
          <p>レビュー詳細を取得できません。</p>
        ) : read.report ? (
          <WorkAttemptReviewReport report={read.report} />
        ) : (
          <p>レビュー詳細は保存されていません。</p>
        ))}
    </>
  );
}

export const actionMessages = {
  pending: "操作を送信しています。",
  cancelled: "試行を取り消しました。",
  accepted: "受け付けました。起動・完了は進捗で確認してください。",
  resumed:
    "元の試行を待機行列に戻しました。起動・完了は最新状態で確認してください。",
  paused: "調停を一時停止しました。引渡し済みの試行は続行します。",
  ended: "調停を終了し、作業領域を解放しました。Taskの結果は変わりません。",
  deleted: "Objectiveと所属するTaskを削除しました。",
  cancellation_requested:
    "取消を要求しました。停止の確定は試行の状態で確認してください。",
  rejected:
    "要求は受け付けられませんでした。権限と最新の進捗を確認してください。",
  busy: "混雑のため操作は始まりませんでした。少し待ってから再試行できます。",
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
            onChange={(event) => setSelected(event.target.value)}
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
      {chosen && (
        <StandaloneTaskAttempt
          key={chosen.taskId}
          {...props}
          taskId={chosen.taskId}
          title={chosen.title}
        />
      )}
    </section>
  );
}

function StandaloneTaskAttempt({
  repositoryId,
  browserSession,
  refresh,
  canWrite,
  workspaceRefresh,
  generation,
  taskId,
  title,
}: TaskPanelContext & { taskId: string; title: string }) {
  const [revision, setRevision] = useState(0);
  const scope = JSON.stringify([revision, refresh]);
  const [attempt, setAttempt] = useState<{
    scope: string;
    value: Awaited<ReturnType<typeof readLatestWorkTaskAttempt>> | undefined;
    canStartNew: boolean;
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
      canStartNew = false,
    ) => {
      if (
        !controller.signal.aborted &&
        generation === readWorkbenchConnectionGeneration()
      )
        setAttempt({ scope, value, canStartNew });
    };
    void readLatestWorkTaskAttempt(
      repositoryId,
      taskId,
      controller.signal,
      browserSession,
    ).then(
      async (value) => {
        publish(value);
        if (!canWrite || (value !== null && value.state !== "terminal")) return;
        if (
          await readWorkTaskStartAvailability(
            repositoryId,
            taskId,
            controller.signal,
            browserSession,
          ).catch(() => false)
        )
          publish(value, true);
      },
      () => publish(undefined),
    );
    return () => controller.abort();
  }, [repositoryId, taskId, scope, browserSession, generation, canWrite]);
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
            ` / ${workAttemptReviewLabel(value.review)}`}
          {value.state === "terminal" &&
            value.reason === "independent_review_not_approved" &&
            " / 独立レビューで未承認"}
        </p>
      )}
      {value?.state === "terminal" && value.reviewDetails && (
        <details>
          <summary>レビュー詳細</summary>
          <WorkAttemptReviewReport report={value.reviewDetails} />
        </details>
      )}
      {notice && <p role="status">{actionMessages[notice]}</p>}
      <button type="button" disabled={busy} onClick={refreshAttempt}>
        試行を更新
      </button>
      {canWrite && current?.canStartNew && (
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
      {canWrite && value?.availableActions.includes("start") && (
        <>
          <p id="waiting-task-start-help">
            未引渡しなら同じ試行を起動します。すでに終了していれば、新しい試行を受け付けます。
          </p>
          <button
            type="button"
            disabled={busy}
            aria-describedby="waiting-task-start-help"
            onClick={() =>
              void send({
                kind: "startTask",
                taskId,
                workspaceId: value.workspaceId,
              })
            }
          >
            Taskを開始
          </button>
        </>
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
