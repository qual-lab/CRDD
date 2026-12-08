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
  WorkAttemptProcess,
} from "../workspace/identity.ts";
import { readWorkAttemptProcess } from "./observation.ts";
import {
  canCancelSavedWorkAttempt,
  canDeliverSavedWorkAttempt,
} from "./transition.ts";
import type { WorkReviewFinding } from "./types.ts";
import { projectTerminalWorkReview } from "./validation.ts";

/** 指定IDと、同じTaskの最後に保存された試行を区別する。 */
type AttemptSelection = Readonly<{ id: string }> | "latest";

/** 指定した試行の保存状態だけを返す。操作案内・起動元通知は扱わない。 @trace ARCH-000008 */
export function readWorkAttemptState(
  access: unknown,
  taskId: string,
  attemptId: string,
) {
  return readWorkAttempt(access, taskId, { id: attemptId }, (task, attempt) =>
    projectWorkAttempt(task, attempt, undefined, false),
  );
}

export type WorkAttemptReviewDetails = Readonly<{
  summary: string;
  findings: readonly Omit<WorkReviewFinding, "messageSha256">[];
}>;

/** 個別または同じTaskの最新の詳細を照会する。認可が失効した場合は通知・本文の開示を止める。 @trace ARCH-000008 */
export function readWorkAttemptDetail(
  access: unknown,
  taskId: string,
  attemptId: string | undefined,
  canOfferActions?: () => boolean,
  hasExecutionOwner = false,
  captureProcess?: CaptureWorkAttemptProcess,
) {
  let candidate: WorkAttemptProcess | undefined;
  const result = readWorkAttempt(
    access,
    taskId,
    attemptId === undefined ? "latest" : { id: attemptId },
    (task, attempt, store) => {
      if (captureProcess)
        candidate = readWorkAttemptProcess(store, task.id, attempt);
      const projection = projectWorkAttempt(
        task,
        attempt,
        canOfferActions,
        hasExecutionOwner,
      );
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
  hasExecutionOwner: boolean,
) {
  const actions: ("cancel" | "start")[] = [];
  if (canOfferActions?.()) {
    if (canCancelSavedWorkAttempt(attempt)) actions.push("cancel");
    if (
      hasExecutionOwner &&
      task.objectiveId === null &&
      attempt.origin === "task" &&
      canDeliverSavedWorkAttempt(attempt, "redeliver")
    )
      actions.push("start");
  }
  return {
    status: "available",
    value: {
      taskId: task.id,
      attemptId: attempt.id,
      workspaceId: attempt.workspaceId,
      state: attempt.state,
      ...(attempt.state === "terminal" && { outcome: attempt.outcome }),
      ...(attempt.state === "terminal" && projectTerminalWorkReview(attempt)),
      ...(canOfferActions && { availableActions: actions }),
    },
  } as const;
}

type AttemptProjection<T> = (
  task: AttemptTask,
  attempt: SavedWorkAttempt,
  store: ReturnType<typeof observeWorkRecords>,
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
      const { task } = loadTask(file, taskId);
      const attempt =
        selection === "latest"
          ? task.attempts.at(-1)
          : task.attempts.find(({ id }) => id === selection.id);
      if (!current()) return unavailable;
      if (!attempt) return { status: "missing" } as const;
      return project(task, attempt, store);
    },
    reportObservation && { reportObservation },
  );
}
