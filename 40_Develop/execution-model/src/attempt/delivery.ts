/**
 * 受付済み・停止済みの元試行を再搬送または取り消す。
 * @responsibility 同じTask・試行・作業領域を確認し、待機行列への再搬送と試行の更新を既存の排他下で行う。
 * @trace ARCH-000008
 * @boundary 実行中の停止、後始末および実行枠の終端を代行しない。
 */

import type { LockReference } from "@qual-lab/crdd-lock";
import { hasAppliedWorkReviewResume } from "../decision/crud.ts";
import { observeWorkCoordinationProgress } from "../objective/coordination.ts";
import { cancelUnpublishedWorkMember } from "../objective/member-creation.ts";
import { readIndexedWorkGraph } from "../objective/membership.ts";
import {
  loadObjective,
  type ObjectiveCoordination,
  withoutPauseReason,
} from "../objective/record.ts";
import { absent, trackWorkPublication } from "../store/codec.ts";
import { isWorkspaceId, usableRecordId } from "../store/layout.ts";
import {
  acquireWorkOwnerLock,
  finishWorkLock,
  isWorkLockContention,
  scopeName,
  withWorkScope,
  workOwnerLockName,
} from "../store/lock.ts";
import {
  blocked,
  busy,
  done,
  type Outcome,
  type PublicationState,
  type Unconfirmed,
  unconfirmed,
} from "../store/outcome.ts";
import { isResourceId } from "../store/value.ts";
import { loadTask } from "../task/record.ts";
import {
  type observeWorkStore,
  registerWaitingAttempt,
  withWorkWorkspaceAdmission,
} from "../workspace/crud.ts";
import {
  findQueueItemMatch,
  type QueueItem,
  sameWorkItem,
} from "../workspace/identity.ts";
import { readQueue } from "../workspace/queue.ts";
import {
  canCancelSavedWorkAttempt,
  cancelWorkAttempt,
  canDeliverSavedWorkAttempt,
  isInitialDelivery,
  resumeWorkAttempt,
  type SavedDeliveryMode,
  stopWorkAttemptReview,
} from "./transition.ts";

type Store = ReturnType<typeof observeWorkStore>;
type WorkPublication = ReturnType<typeof trackWorkPublication>;
type SavedAttempt = ReturnType<typeof loadTask>["task"]["attempts"][number];
type WorkDeliveryTarget = QueueItem & Readonly<{ workspaceId: string }>;
type DeliveredAttempt =
  | Readonly<{ status: "queued" | "cancelled" } & QueueItem>
  | Readonly<{ status: "review_stopped"; stoppedAt: string } & QueueItem>;
type DeliveryContention = "workspace_busy" | "work_contended";
export type WorkAttemptUncertainty =
  | "lock_unconfirmed"
  | "publication_unconfirmed"
  | "queue_unconfirmed";
type DeliveryOutcome<T, R extends string> = Outcome<
  T,
  DeliveryContention,
  R | "invalid_input" | "storage_unavailable",
  Unconfirmed<WorkAttemptUncertainty, WorkDeliveryTarget>
>;
type DeliveryWrite<T, R extends string> = (
  store: Store,
  check: () => boolean,
  publication: WorkPublication,
) => DeliveryOutcome<T, R>;

/** 停止確認済みの同じAttemptを再受付する。新しいAttemptや起動権限を作らない。 @trace ARCH-000008 */
export function resumePausedWork(
  store: Store,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean,
) {
  return deliverSavedAttempt(store, input, revalidate, "resume");
}

/** 保存済みで未引渡しのAttemptだけを元のQueueへ登録する。 @trace ARCH-000008 */
export function redeliverAcceptedWork(
  store: Store,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean,
) {
  return deliverSavedAttempt(store, input, revalidate, "redeliver");
}

/** 停止済みの再開と、保存済み待機の再搬送を同じ排他内で選ぶ。 @trace ARCH-000008 */
export function continueWorkAttempt(
  store: Store,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean,
  objective?: ObjectiveCoordination,
  expectedLaunchGeneration?: string,
) {
  return deliverSavedAttempt(
    store,
    input,
    revalidate,
    "continue",
    objective,
    expectedLaunchGeneration,
  );
}

function deliverSavedAttempt(
  store: Store,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean,
  mode: SavedDeliveryMode,
  objective?: ObjectiveCoordination,
  expectedLaunchGeneration?: string,
) {
  return withWorkspaceAttempt(
    store,
    input,
    revalidate,
    (store, check, publication) =>
      deliverWorkspaceAttempt(
        store,
        input,
        check,
        publication,
        mode,
        objective,
        expectedLaunchGeneration,
      ),
  );
}

function unconfirmedDelivery(
  target: WorkDeliveryTarget,
  reason: WorkAttemptUncertainty,
  publication: PublicationState,
  locks: readonly LockReference[] = [],
) {
  return unconfirmed(reason, { locks, item: target, publication }, target);
}

function withWorkspaceAttempt<T extends DeliveredAttempt, R extends string>(
  store: Store,
  input: WorkDeliveryTarget,
  revalidate: () => boolean,
  write: DeliveryWrite<T, R>,
  requireDispatch = false,
  admissionMode?: "review_resume",
): DeliveryOutcome<T, R> {
  const { taskId, attemptId, workspaceId } = input;
  const target = { taskId, attemptId, workspaceId };
  if (
    !usableRecordId(taskId) ||
    !isResourceId(attemptId) ||
    !isWorkspaceId(workspaceId)
  )
    return blocked("invalid_input");
  const publication = trackWorkPublication();
  const unavailable = () =>
    publication.state === "not_issued"
      ? blocked("storage_unavailable")
      : unconfirmedDelivery(
          target,
          "publication_unconfirmed",
          publication.state,
        );
  try {
    const pending = (
      locks: readonly LockReference[],
      operation?: DeliveryOutcome<T, R>,
    ) =>
      unconfirmedDelivery(
        target,
        "lock_unconfirmed",
        publication.state,
        operation?.status === "unconfirmed"
          ? [...locks, ...operation.retained.locks]
          : locks,
      );
    const admit = (current: () => boolean): DeliveryOutcome<T, R> => {
      const guarded = withWorkWorkspaceAdmission(
        store,
        workspaceId,
        current,
        (check) => write(store, check, publication),
        admissionMode,
      );
      if (guarded.status === "done") return guarded.value;
      if (guarded.status === "busy") return busy("work_contended");
      if (guarded.status === "blocked") return guarded;
      return pending(guarded.retained.locks, guarded.value);
    };
    if (!requireDispatch) return admit(revalidate);
    if (!store.check() || !revalidate()) return blocked("storage_unavailable");
    const scope = withWorkScope(
      store,
      scopeName("dispatch", workspaceId),
      (live) => admit(() => revalidate() && live()),
    );
    if (scope.status === "busy") return busy("workspace_busy");
    if (scope.status === "blocked") return pending([]);
    if (scope.status === "unconfirmed")
      return pending(
        scope.retained.locks,
        scope.value?.status === "returned" ? scope.value.value : undefined,
      );
    if (scope.value.status !== "returned") return unavailable();
    return scope.value.value;
  } catch {
    return unavailable();
  }
}

/** 未引渡し又は停止確認済みの元Attemptだけを終端にする。 @trace ARCH-000008 */
export function cancelWaitingWork(
  store: Store,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean,
  expectedLaunchGeneration?: string,
  expectedObjective?: ObjectiveCoordination,
) {
  const { taskId, attemptId, workspaceId } = input;
  if (
    expectedObjective &&
    (expectedObjective.workspaceId !== workspaceId ||
      !isResourceId(expectedLaunchGeneration))
  )
    return blocked("invalid_input");
  const item = { taskId, attemptId };
  return withWorkspaceAttempt(
    store,
    input,
    revalidate,
    (store, current, publication) => {
      let publicationAttempted = false;
      let retained: LockReference | null = null;
      const unknown = (
        reason: WorkAttemptUncertainty,
        locks: readonly LockReference[] = [],
      ) =>
        unconfirmedDelivery(
          { ...item, workspaceId },
          reason,
          publication.state,
          locks,
        );
      try {
        const file = store.taskFile(taskId);
        if (!absent(`${file}.pending`)) throw Error("work_cancel_pending");
        if (
          absent(file) &&
          current() &&
          absent(`${file}.pending`) &&
          absent(file)
        )
          return blocked("attempt_missing");
        const membership = loadTask(file, taskId).task.objectiveId;
        if (!current()) throw Error("work_cancel_unconfirmed");
        const acquired = acquireWorkOwnerLock(store, taskId, membership);
        if (acquired.status !== "acquired")
          return isWorkLockContention(acquired)
            ? busy("work_contended")
            : unknown(
                "lock_unconfirmed",
                acquired.reference ? [acquired.reference] : [],
              );
        const { lock } = acquired;
        let reason:
          | "attempt_missing"
          | "attempt_not_cancellable"
          | "membership_changed"
          | null = null;
        try {
          const check = () => current() && lock.assertLive();
          if (membership !== null)
            cancelUnpublishedWorkMember(store, membership, check);
          if (!check() || !absent(`${file}.pending`))
            throw Error("work_cancel_unconfirmed");
          const { task, bytes } = loadTask(file, taskId);
          const attempt = task.attempts.find((entry) => entry.id === attemptId);
          const coordination =
            expectedObjective ??
            (attempt?.reviewWait && attempt.origin === "objective" && membership
              ? {
                  objectiveId: membership,
                  workspaceId,
                  first: attempt.coordination,
                }
              : undefined);
          if (membership !== task.objectiveId) reason = "membership_changed";
          else if (!attempt || attempt.workspaceId !== workspaceId)
            reason = "attempt_missing";
          else if (
            attempt.reviewResume &&
            !hasAppliedWorkReviewResume(
              store.repositoryRoot,
              store.binding,
              task,
              attemptId,
              attempt.reviewResume.wait.decisionId,
              attempt.reviewResume.wait.respondentPrincipalId,
              check,
            )
          )
            reason = "attempt_not_cancellable";
          else if (
            expectedLaunchGeneration !== undefined &&
            (attempt.launchGeneration !== expectedLaunchGeneration ||
              attempt.state !== "paused")
          )
            reason = "attempt_not_cancellable";
          else if (
            coordination
              ? matchesPausedObjectiveTail(
                  store,
                  coordination,
                  item,
                  task.objectiveId,
                )
              : canCancelSavedWorkAttempt(attempt)
          ) {
            publicationAttempted = true;
            publication.write(
              file,
              bytes,
              {
                ...task,
                attempts: task.attempts.map((entry) =>
                  entry === attempt ? cancelWorkAttempt(attempt) : entry,
                ),
              },
              check,
            );
          } else if (
            expectedObjective ||
            attempt.origin !== "task" ||
            attempt.state !== "terminal" ||
            attempt.outcome !== "cancelled"
          )
            reason = "attempt_not_cancellable";
        } finally {
          const finished = finishWorkLock(lock);
          if (finished.status !== "released") retained = finished.reference;
        }
        if (retained) return unknown("lock_unconfirmed", [retained]);
        if (reason) return blocked(reason);
        if (!current()) return unknown("queue_unconfirmed");
        const name = scopeName("queue", workspaceId);
        const scope = withWorkScope(store, name, (assertLive) => {
          const check = () => current() && assertLive();
          if (!check() || !absent(`${store.queueFile}.pending`))
            throw Error("work_cancel_queue_unconfirmed");
          const { queue, bytes } = readQueue(store.queueFile);
          const match = findQueueItemMatch(queue, item);
          if (match.status === "alias")
            throw Error("work_cancel_queue_unconfirmed");
          if (match.status === "exact")
            publication.write(
              store.queueFile,
              bytes,
              queue.filter((candidate) => candidate !== match.entry),
              check,
            );
        });
        if (scope.status === "busy") return unknown("queue_unconfirmed");
        if (scope.status === "blocked") return unknown("lock_unconfirmed");
        if (scope.status === "unconfirmed")
          return unknown("lock_unconfirmed", scope.retained.locks);
        if (scope.value.status === "threw") return unknown("queue_unconfirmed");
        return current()
          ? done({ status: "cancelled", ...item } as const)
          : unknown("queue_unconfirmed");
      } catch {
        if (retained) return unknown("lock_unconfirmed", [retained]);
        if (publicationAttempted) return unknown("publication_unconfirmed");
        return publication.state === "not_issued"
          ? blocked("storage_unavailable")
          : unknown("queue_unconfirmed");
      }
    },
    expectedObjective !== undefined,
  );
}

/** 上限判断の停止だけを失敗として確定する。次の試行やQueueの行は作らない。 @trace ARCH-000008 */
export function stopWorkReview(
  store: Store,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean,
  basis: Readonly<{
    decisionId: string;
    respondentPrincipalId: string;
    launchGeneration: string;
    coordination?: ObjectiveCoordination;
  }>,
) {
  const { taskId, attemptId, workspaceId } = input;
  const item = { taskId, attemptId };
  const wrong = blocked("decision_basis_unavailable");
  return withWorkspaceAttempt(
    store,
    input,
    revalidate,
    (store, current, publication) => {
      const file = store.taskFile(taskId);
      const pending = `${file}.pending`;
      const unavailable = () =>
        unconfirmedDelivery(
          { ...item, workspaceId },
          "publication_unconfirmed",
          publication.state,
        );
      if (!current()) return unavailable();
      if (absent(file)) return absent(pending) ? wrong : unavailable();
      const membership = loadTask(file, taskId).task.objectiveId;
      const scoped = withWorkScope(
        store,
        workOwnerLockName(taskId, membership),
        (live) => {
          const check = () => current() && live();
          if (!check()) return unavailable();
          if (membership !== null)
            cancelUnpublishedWorkMember(store, membership, check);
          const checkedTask = loadTask(file, taskId);
          const { task, bytes } = checkedTask;
          const attempt = task.attempts.find(({ id }) => id === attemptId);
          if (
            task.objectiveId !== membership ||
            !attempt ||
            attempt.workspaceId !== workspaceId ||
            attempt.launchGeneration !== basis.launchGeneration
          )
            return wrong;
          const stopped = (stoppedAt: string) =>
            done({ status: "review_stopped", stoppedAt, ...item } as const);
          if (attempt.state === "terminal") {
            if (!absent(pending)) return unavailable();
            return attempt.reviewStop?.decisionId === basis.decisionId
              ? stopped(attempt.reviewStop.stoppedAt)
              : wrong;
          }
          if (
            attempt.state !== "paused" ||
            attempt.reviewWait?.decisionId !== basis.decisionId ||
            attempt.reviewWait.respondentPrincipalId !==
              basis.respondentPrincipalId ||
            (basis.coordination
              ? !matchesPausedObjectiveTail(
                  store,
                  basis.coordination,
                  item,
                  membership,
                  checkedTask,
                )
              : attempt.origin !== "task" || membership !== null)
          )
            return wrong;
          let stoppedAt: string;
          const replay = !absent(pending);
          if (replay) {
            const pendingAttempt = loadTask(pending, taskId).task.attempts.find(
              ({ id }) => id === attemptId,
            );
            if (pendingAttempt?.reviewStop?.decisionId !== basis.decisionId)
              return unavailable();
            stoppedAt = pendingAttempt.reviewStop.stoppedAt;
          } else stoppedAt = new Date().toISOString();
          const stoppedAttempt = stopWorkAttemptReview(
            attempt,
            attempt.reviewWait,
            {
              decisionId: basis.decisionId,
              stoppedAt,
            },
          );
          const next = {
            ...task,
            attempts: task.attempts.map((entry) =>
              entry === attempt ? stoppedAttempt : entry,
            ),
          };
          if (replay) publication.finish(file, bytes, next, check);
          else publication.write(file, bytes, next, check);
          return check() ? stopped(stoppedAt) : unavailable();
        },
      );
      if (scoped.status === "busy") return busy("work_contended");
      if (scoped.status !== "done")
        return unconfirmedDelivery(
          { ...item, workspaceId },
          "lock_unconfirmed",
          publication.state,
          scoped.status === "unconfirmed" ? scoped.retained.locks : [],
        );
      return scoped.value.status === "returned"
        ? scoped.value.value
        : unavailable();
    },
    true,
  );
}

function matchesPausedObjectiveTail(
  store: Store,
  expected: ObjectiveCoordination,
  item: QueueItem,
  membership: string | null,
  checkedTask?: ReturnType<typeof loadTask>,
) {
  if (membership !== expected.objectiveId) return false;
  const file = store.objectiveFile(expected.objectiveId);
  if (!absent(`${file}.pending`)) throw Error("work_cancel_unconfirmed");
  const { objective } = loadObjective(file, expected.objectiveId);
  if (
    objective.state !== "paused" ||
    objective.workspaceId !== expected.workspaceId ||
    !sameWorkItem(objective.first, expected.first)
  )
    return false;
  const { latest } = observeWorkCoordinationProgress(
    store,
    objective,
    checkedTask,
  );
  return sameWorkItem(
    { taskId: latest.taskId, attemptId: latest.attempt.id },
    item,
  );
}

/** 上限判断の「もう一度回す」だけを、同じTaskと同じQueue行へ搬送する。 @trace ARCH-000008 */
export function resumeWorkReview(
  store: Store,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean,
  basis: Readonly<{
    decisionId: string;
    respondentPrincipalId: string;
    launchGeneration: string;
    coordination?: ObjectiveCoordination;
  }>,
  initialRecoveryClear: (attempt: SavedAttempt) => boolean,
) {
  const { taskId, attemptId, workspaceId } = input;
  const item = { taskId, attemptId };
  const deliveryTarget = { ...item, workspaceId };
  const wrong = blocked("decision_basis_unavailable");
  return withWorkspaceAttempt(
    store,
    input,
    revalidate,
    (store, current, publication) => {
      const unavailable = () =>
        unconfirmedDelivery(
          deliveryTarget,
          "publication_unconfirmed",
          publication.state,
        );
      const file = store.taskFile(taskId);
      const pending = `${file}.pending`;
      if (!current()) return unavailable();
      if (absent(file)) return absent(pending) ? wrong : unavailable();
      const membership = loadTask(file, taskId).task.objectiveId;
      const scoped = withWorkScope(
        store,
        workOwnerLockName(taskId, membership),
        (live) => {
          const check = () => current() && live();
          if (!check()) return unavailable();
          if (membership !== null)
            cancelUnpublishedWorkMember(store, membership, check);
          let checked = loadTask(file, taskId);
          const attempt = checked.task.attempts.find(
            ({ id }) => id === attemptId,
          );
          if (
            !attempt ||
            checked.task.objectiveId !== membership ||
            attempt.workspaceId !== workspaceId ||
            attempt.launchGeneration !== basis.launchGeneration
          )
            return wrong;
          if (
            !absent(`${store.queueFile}.pending`) &&
            !attempt.reviewResume?.ready
          )
            return unavailable();
          const wait = attempt.reviewWait ?? attempt.reviewResume?.wait;
          if (
            !wait ||
            wait.decisionId !== basis.decisionId ||
            wait.respondentPrincipalId !== basis.respondentPrincipalId ||
            wait.review.roundCount > Number.MAX_SAFE_INTEGER - wait.roundLimit
          )
            return wrong;
          const target = basis.coordination;
          if (
            target
              ? membership !== target.objectiveId ||
                target.workspaceId !== workspaceId ||
                attempt.origin !== "objective" ||
                !sameWorkItem(attempt.coordination, target.first)
              : attempt.origin !== "task" || membership !== null
          )
            return wrong;
          const publishTask = (nextAttempt: SavedAttempt) => {
            const next = {
              ...checked.task,
              attempts: checked.task.attempts.map((entry) =>
                entry.id === attemptId ? nextAttempt : entry,
              ),
            };
            if (absent(pending))
              publication.write(file, checked.bytes, next, check);
            else publication.finish(file, checked.bytes, next, check);
            checked = loadTask(file, taskId);
          };
          if (attempt.state === "paused") {
            if (!attempt.reviewWait || !initialRecoveryClear(attempt))
              return unavailable();
            if (
              target &&
              !matchesPausedObjectiveTail(
                store,
                target,
                item,
                membership,
                checked,
              )
            )
              return wrong;
            publishTask(
              resumeWorkAttempt(attempt, {
                wait,
                previousLaunchGeneration: basis.launchGeneration,
                ready: !target,
              }),
            );
          } else if (attempt.state !== "accepted" || !attempt.reviewResume)
            return wrong;
          const prepared = checked.task.attempts.find(
            ({ id }) => id === attemptId,
          );
          if (!prepared?.reviewResume) return unavailable();
          if (target && !prepared.reviewResume.ready) {
            const objectiveFile = store.objectiveFile(target.objectiveId);
            const observed = loadObjective(objectiveFile, target.objectiveId);
            const { objective } = observed;
            if (
              (objective.state !== "paused" && objective.state !== "running") ||
              objective.workspaceId !== workspaceId ||
              !sameWorkItem(objective.first, target.first)
            )
              return unavailable();
            const { latest } = observeWorkCoordinationProgress(
              store,
              objective,
              checked,
            );
            if (
              !sameWorkItem(item, {
                taskId: latest.taskId,
                attemptId: latest.attempt.id,
              })
            )
              return unavailable();
            if (objective.state === "paused") {
              const next = {
                ...withoutPauseReason(objective),
                state: "running",
              };
              if (absent(`${objectiveFile}.pending`))
                publication.write(objectiveFile, observed.bytes, next, check);
              else
                publication.finish(objectiveFile, observed.bytes, next, check);
            } else if (!absent(`${objectiveFile}.pending`))
              return unavailable();
            publishTask({
              ...prepared,
              reviewResume: { ...prepared.reviewResume, ready: true },
            });
          } else {
            if (!absent(pending)) return unavailable();
            if (target) {
              const objectiveFile = store.objectiveFile(target.objectiveId);
              if (!absent(`${objectiveFile}.pending`)) return unavailable();
              readIndexedWorkGraph(
                store,
                loadObjective(objectiveFile, target.objectiveId).objective,
              );
            }
          }
          return check() ? done(prepared.origin) : unavailable();
        },
      );
      if (scoped.status === "busy") return busy("work_contended");
      if (scoped.status !== "done")
        return unconfirmedDelivery(
          deliveryTarget,
          "lock_unconfirmed",
          publication.state,
          scoped.status === "unconfirmed" ? scoped.retained.locks : [],
        );
      if (scoped.value.status !== "returned") return unavailable();
      const result = scoped.value.value;
      if (result.status !== "done") return result;
      const delivery = registerWaitingAttempt(
        store,
        workspaceId,
        item,
        result.value,
        current,
        { expected: basis.launchGeneration },
        basis.decisionId,
        publication,
      );
      return delivery.status === "done" && delivery.value === "queued"
        ? done({ status: "queued", ...item } as const)
        : unconfirmedQueueDelivery(deliveryTarget, publication.state, delivery);
    },
    true,
    "review_resume",
  );
}

function unconfirmedQueueDelivery(
  target: WorkDeliveryTarget,
  publication: PublicationState,
  delivery: ReturnType<typeof registerWaitingAttempt>,
) {
  if (delivery.status !== "unconfirmed")
    return unconfirmedDelivery(target, "queue_unconfirmed", publication);
  return unconfirmedDelivery(
    target,
    delivery.reason,
    publication,
    delivery.retained.locks,
  );
}

function deliverWorkspaceAttempt(
  store: Store,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean,
  publication: WorkPublication,
  mode: SavedDeliveryMode,
  expectedObjective?: ObjectiveCoordination,
  expectedLaunchGeneration?: string,
) {
  const { taskId, attemptId, workspaceId } = input;
  const item = { taskId, attemptId };
  const target = { ...item, workspaceId };
  const wrongState =
    mode === "continue"
      ? "attempt_not_resumable"
      : mode === "resume"
        ? "attempt_not_paused"
        : "attempt_not_accepted";
  let publicationAttempted = false;
  let unreleased: LockReference | undefined;
  try {
    if (absent(store.queueFile) || !absent(`${store.queueFile}.pending`))
      return blocked("storage_unavailable");
    const file = store.taskFile(taskId);
    const membership = loadTask(file, taskId).task.objectiveId;
    if (!revalidate() || !store.check()) return blocked("storage_unavailable");
    const acquired = acquireWorkOwnerLock(store, taskId, membership);
    if (acquired.status !== "acquired")
      return isWorkLockContention(acquired)
        ? busy("work_contended")
        : unconfirmedDelivery(
            target,
            "lock_unconfirmed",
            publication.state,
            acquired.reference ? [acquired.reference] : [],
          );
    const { lock } = acquired;
    let refusal:
      | "membership_changed"
      | "attempt_not_paused"
      | "attempt_not_accepted"
      | "attempt_not_resumable"
      | "objective_inactive"
      | null = null;
    let origin: "task" | "objective" | undefined;
    let launchGeneration: string | undefined;
    let released = false;
    try {
      const check = () => revalidate() && store.check() && lock.assertLive();
      if (membership !== null)
        cancelUnpublishedWorkMember(store, membership, check);
      if (!check() || !absent(`${file}.pending`))
        throw new Error("work_resume_unconfirmed");
      const { task, bytes } = loadTask(file, taskId);
      const attempt = task.attempts.find((a) => a.id === attemptId);
      if (task.objectiveId !== membership) refusal = "membership_changed";
      else if (
        mode === "continue" &&
        (expectedObjective
          ? membership !== expectedObjective.objectiveId ||
            workspaceId !== expectedObjective.workspaceId ||
            attempt?.origin !== "objective" ||
            !sameWorkItem(attempt.coordination, expectedObjective.first)
          : attempt?.origin === "objective")
      )
        refusal = "attempt_not_resumable";
      else if (
        !attempt ||
        attempt.reviewWait !== undefined ||
        attempt.reviewResume !== undefined ||
        attempt.workspaceId !== workspaceId ||
        (expectedLaunchGeneration !== undefined &&
          (attempt.launchGeneration !== expectedLaunchGeneration ||
            attempt.state !== "paused")) ||
        !canDeliverSavedWorkAttempt(attempt, mode)
      )
        refusal = wrongState;
      else {
        if (membership !== null) {
          const objectiveFile = store.objectiveFile(membership);
          if (!absent(`${objectiveFile}.pending`))
            throw new Error("objective_pending");
          const { objective } = loadObjective(objectiveFile, membership);
          if (attempt.origin === "objective")
            readIndexedWorkGraph(store, objective);
          if (!objective.taskIds.includes(taskId))
            refusal = "membership_changed";
          else if (expectedObjective && objective.state !== "running")
            refusal = "objective_inactive";
          else if (
            attempt.origin === "objective"
              ? (objective.state !== "running" &&
                  objective.state !== "paused" &&
                  !(
                    isInitialDelivery(attempt, mode) &&
                    objective.state === "waiting" &&
                    sameWorkItem(objective.first, item)
                  )) ||
                objective.workspaceId !== workspaceId ||
                !sameWorkItem(objective.first, attempt.coordination)
              : objective.state !== "idle" && objective.state !== "ended"
          )
            refusal = "objective_inactive";
        } else if (attempt.origin !== "task") refusal = "membership_changed";
        if (!refusal) {
          origin = attempt.origin;
          launchGeneration = attempt.launchGeneration;
          if (attempt.state === "paused") {
            publicationAttempted = true;
            publication.write(
              file,
              bytes,
              {
                ...task,
                attempts: task.attempts.map((a) =>
                  a === attempt ? resumeWorkAttempt(attempt) : a,
                ),
              },
              check,
            );
          }
        }
      }
    } finally {
      released = finishWorkLock(lock).status === "released";
      if (!released) unreleased = lock.reference;
    }
    if (!released)
      return unconfirmedDelivery(
        target,
        "lock_unconfirmed",
        publication.state,
        [lock.reference],
      );
    if (refusal || !origin) return blocked(refusal ?? wrongState);
    const delivery = registerWaitingAttempt(
      store,
      workspaceId,
      item,
      origin,
      revalidate,
      { expected: launchGeneration },
      undefined,
      publication,
    );
    if (delivery.status === "done" && delivery.value === "queued")
      return done({ status: "queued", ...item } as const);
    if (delivery.status === "done" && !publicationAttempted)
      return blocked(wrongState);
    return unconfirmedQueueDelivery(target, publication.state, delivery);
  } catch {
    if (unreleased)
      return unconfirmedDelivery(
        target,
        "lock_unconfirmed",
        publication.state,
        [unreleased],
      );
    return publicationAttempted
      ? unconfirmedDelivery(
          target,
          "publication_unconfirmed",
          publication.state,
        )
      : blocked("storage_unavailable");
  }
}
