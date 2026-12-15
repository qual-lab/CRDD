/**
 * 試行の公開照会を扱う。
 * @responsibility 現在認可と保存済みの試行を照合し、公開操作・レビュー所見・試行結果を組み立てる。
 * @trace ARCH-000008
 * @boundary Queueの更新・実行開始・回復処置は行わない。
 */

import { withWorkRecordRead } from "../store/access.ts";
import { absent } from "../store/codec.ts";
import { usableRecordId } from "../store/layout.ts";
import {
  observeWorkDefinitionRepository,
  type WorkRecordAuthority,
} from "../store/lock.ts";
import { observeWorkRecords } from "../store/observation.ts";
import { isResourceId } from "../store/value.ts";
import { loadTask } from "../task/record.ts";
import type {
  CaptureWorkAttemptProcess,
  OwnedWorkLaunch,
  WorkAttemptProcess,
} from "../workspace/identity.ts";
import { deriveWorkAttemptWaitingReason } from "./handoff.ts";
import {
  type CaptureWorkRecoveryReference,
  isWorkOwnerUnconfirmed,
  projectWorkInterruption,
  readWorkAttemptProcess,
} from "./observation.ts";
import { canCancelSavedWorkAttempt } from "./transition.ts";
import type { WorkReviewFinding } from "./types.ts";
import {
  projectTerminalWorkFailure,
  projectTerminalWorkReview,
} from "./validation.ts";

/** 指定IDと、同じTaskの最後に保存された試行を区別する。 */
type AttemptSelection = Readonly<{ id: string }> | "latest";

/** 指定した試行の保存状態だけを返す。操作案内・起動元通知は扱わない。 @trace ARCH-000008 */
export function readWorkAttemptState(
  access: unknown,
  taskId: string,
  attemptId: string,
) {
  return readWorkAttempt(access, taskId, { id: attemptId }, (task, attempt) =>
    projectWorkAttempt(task, attempt, undefined),
  );
}

export type WorkAttemptReviewDetails = Readonly<{
  summary: string;
  findings: readonly WorkReviewFinding[];
}>;

/** 実行役が報告した失敗の理由。機密検査を通った本文を保存した場合だけ返す。 */
type WorkAttemptExecutorFailureDetails = Readonly<{ summary: string }>;

/** 個別または同じTaskの最新の詳細を照会する。認可が失効した場合は通知・本文の開示を止める。 @trace ARCH-000008 */
export function readWorkAttemptDetail(
  access: unknown,
  taskId: string,
  attemptId: string | undefined,
  canOfferActions?: () => boolean,
  captureProcess?: CaptureWorkAttemptProcess,
  ownerUnconfirmed?: (owner: OwnedWorkLaunch) => boolean,
  captureReference?: CaptureWorkRecoveryReference,
) {
  let candidate: WorkAttemptProcess | undefined;
  const result = readWorkAttempt(
    access,
    taskId,
    attemptId === undefined ? "latest" : { id: attemptId },
    (task, attempt, store, source) => {
      if (captureProcess)
        candidate = readWorkAttemptProcess(store, task.id, attempt);
      const projection = projectWorkAttempt(
        task,
        attempt,
        canOfferActions,
        isWorkOwnerUnconfirmed(store, task.id, attempt, ownerUnconfirmed),
        store,
        source,
        captureReference,
      );
      const failureSummary =
        attempt.state === "terminal"
          ? attempt.executorFailure?.summary
          : undefined;
      if (failureSummary !== undefined) {
        const executorFailureDetails: WorkAttemptExecutorFailureDetails = {
          summary: failureSummary,
        };
        return {
          ...projection,
          value: { ...projection.value, executorFailureDetails },
        };
      }
      const stored =
        attempt.state === "terminal" ? attempt.reviewDetails : undefined;
      if (!stored) return projection;
      const reviewDetails: WorkAttemptReviewDetails = {
        summary: stored.summary,
        findings: stored.findings.map(
          ({ severity, path, category, criterionNumber, message }) => ({
            severity,
            path,
            category,
            criterionNumber,
            message,
          }),
        ),
      };
      return { ...projection, value: { ...projection.value, reviewDetails } };
    },
    captureProcess &&
      (() => {
        if (!candidate) return false;
        captureProcess(candidate);
        return true;
      }),
  );
  return result;
}

type AttemptTask = ReturnType<typeof loadTask>["task"];
type SavedWorkAttempt = AttemptTask["attempts"][number];

function projectWorkAttempt(
  task: AttemptTask,
  attempt: SavedWorkAttempt,
  canOfferActions: (() => boolean) | undefined,
  ownerUnconfirmed = false,
  store?: ReturnType<typeof observeWorkRecords>,
  source?: ReturnType<typeof loadTask>,
  captureReference?: CaptureWorkRecoveryReference,
) {
  const actions: "cancel"[] = [];
  const releasePending = attempt.interruption?.phase === "release_ready";
  if (canOfferActions?.()) {
    if (
      !attempt.interruption &&
      !ownerUnconfirmed &&
      canCancelSavedWorkAttempt(attempt)
    )
      actions.push("cancel");
  }
  // 待機理由は詳細照会だけで求める。保存せず、照会ごとの観測値とする。
  const waitingReason =
    store && attempt.state === "accepted"
      ? deriveWorkAttemptWaitingReason(store.repositoryRoot, task.id, attempt)
      : undefined;
  return {
    status: "available",
    value: {
      taskId: task.id,
      attemptId: attempt.id,
      workspaceId: attempt.workspaceId,
      state: releasePending ? ("dispatching" as const) : attempt.state,
      ...(waitingReason && { waitingReason }),
      ...projectWorkInterruption(
        attempt,
        ownerUnconfirmed,
        store && source && { store, taskId: task.id, source, captureReference },
      ),
      ...(attempt.state === "terminal" &&
        !releasePending && { outcome: attempt.outcome }),
      ...(attempt.state === "terminal" &&
        !releasePending &&
        projectTerminalWorkReview(attempt)),
      ...(attempt.state === "terminal" &&
        !releasePending &&
        projectTerminalWorkFailure(attempt)),
      ...(canOfferActions && { availableActions: actions }),
    },
  } as const;
}

type AttemptProjection<T> = (
  task: AttemptTask,
  attempt: SavedWorkAttempt,
  store: ReturnType<typeof observeWorkRecords>,
  source: ReturnType<typeof loadTask>,
) => T;
type AttemptReadResult = Readonly<{ status: string; reason?: string }>;

function readWorkAttempt<T extends AttemptReadResult>(
  access: unknown,
  taskId: string,
  selection: AttemptSelection,
  project: AttemptProjection<T>,
  reportObservation?: () => boolean,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  return readScopedWorkAttempt(
    authority,
    taskId,
    selection,
    project,
    reportObservation,
  );
}

function readScopedWorkAttempt<T extends AttemptReadResult>(
  authority: WorkRecordAuthority,
  taskId: string,
  selection: AttemptSelection,
  project: AttemptProjection<T>,
  reportObservation?: () => boolean,
) {
  if (
    !usableRecordId(taskId) ||
    (selection !== "latest" && !isResourceId(selection.id))
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  const unavailable = {
    status: "blocked",
    reason: "storage_unavailable",
  } as const;
  return withWorkRecordRead(
    authority,
    observeWorkRecords,
    (store, current) => {
      const file = store.taskFile(taskId);
      if (absent(file) && current() && absent(file))
        return { status: "missing" } as const;
      const source = loadTask(file, taskId, store);
      const { task } = source;
      const attempt =
        selection === "latest"
          ? task.attempts.at(-1)
          : task.attempts.find(({ id }) => id === selection.id);
      if (!current()) return unavailable;
      if (!attempt) return { status: "missing" } as const;
      return project(task, attempt, store, source);
    },
    reportObservation && { reportObservation },
  );
}
