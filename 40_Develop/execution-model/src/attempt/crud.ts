/**
 * 試行の定義を受付・再受付・取消の処置へ結び付ける。
 * @responsibility 待機行列への初回搬送と、現在認可・未確認結果の境界を所有する。
 * @trace ARCH-000008
 * @boundary 試行や調停の保存結果を返し、実行役への起動・停止は発行しない。
 */

import { randomUUID } from "node:crypto";
import type { LockReference } from "@qual-lab/crdd-lock";
import {
  findReadyWorkTask,
  hasAcyclicWorkGraph,
  listExternalWorkDependencies,
  type WorkGraph,
} from "../objective/graph.ts";
import { cancelUnpublishedWorkMember } from "../objective/member-creation.ts";
import {
  isStrandedWaitingObjective,
  readIndexedWorkGraph,
  WorkMembershipChanged,
} from "../objective/membership.ts";
import {
  loadObjective,
  rejectTaskStartInObjective,
  type ObjectiveCoordination,
} from "../objective/record.ts";
import {
  captureWorkWriteRecovery,
  observeDisclosableWorkRecovery,
  type WorkWriteRecoverySource,
} from "../recovery/work-write.ts";
import {
  bindWorkRecordAccess,
  type WorkRecordAccess,
  withWorkRecordWrite,
} from "../store/access.ts";
import { absent, trackWorkPublication } from "../store/codec.ts";
import { isWorkspaceId, usableRecordId } from "../store/layout.ts";
import {
  acquireWorkLock,
  finishWorkLock,
  isWorkLockContention,
  observeWorkDefinitionRepository,
  scopeName,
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
import { findIncompleteTaskAttempt, loadTask } from "../task/record.ts";
import {
  observeWorkStore,
  registerWaitingAttempt,
  withWorkWorkspaceAdmission,
} from "../workspace/crud.ts";
import { type QueueItem, sameWorkItem } from "../workspace/identity.ts";
import {
  cancelWaitingWork,
  continueWorkAttempt,
  redeliverAcceptedWork,
  type WorkAttemptUncertainty,
} from "./delivery.ts";
import { createAcceptedWorkAttempt } from "./transition.ts";
import type { WorkRequester } from "./types.ts";
import { captureWorkRequester } from "./validation.ts";

type Admission = Readonly<{
  attemptId: string;
  workspaceId: string;
  requester: WorkRequester;
}> &
  (
    | Readonly<{
        kind: "task";
        taskId: string;
        standaloneOnly?: true;
      }>
    | Readonly<{ kind: "objective"; objectiveId: string; firstTaskId?: string }>
  );

type BlockReason =
  | "invalid_input"
  | "storage_unavailable"
  | "lock_contended"
  | "workspace_busy"
  | "task_in_use"
  | "objective_missing"
  | "objective_in_use"
  | "dependencies_pending"
  | "graph_invalid"
  | "membership_changed";

type QueuedAttempt = Readonly<{ status: "queued" } & QueueItem>;
type AdmissionContention = "lock_contended" | "workspace_busy";
type AttemptWriteOutcome<T, B extends string, R extends string> = Outcome<
  T,
  B,
  R,
  Unconfirmed<WorkAttemptUncertainty, unknown>
>;
type AdmissionOutcome = AttemptWriteOutcome<
  QueuedAttempt,
  AdmissionContention,
  Exclude<BlockReason, AdmissionContention>
>;
type AttemptWriteSuccess =
  | QueuedAttempt
  | Readonly<{ status: "cancelled" } & QueueItem>
  | Readonly<{ status: "review_stopped"; stoppedAt: string } & QueueItem>;

function blockedAdmission(reason: BlockReason) {
  return reason === "lock_contended" || reason === "workspace_busy"
    ? busy(reason)
    : blocked(reason);
}

function unconfirmedAdmission(
  reason: WorkAttemptUncertainty,
  publication: PublicationState,
  workspaceId: string,
  item?: QueueItem,
  locks: readonly LockReference[] = [],
) {
  return unconfirmed(
    reason,
    { locks, publication, ...(item && { item: { ...item, workspaceId } }) },
    null,
  );
}

function admissionItem(result: AdmissionOutcome | undefined) {
  if (result?.status === "done") {
    const { taskId, attemptId } = result.value;
    return { taskId, attemptId };
  }
  return result?.status === "unconfirmed" ? result.retained.item : undefined;
}

/**
 * 正式なWorkspace登録・認可の確認済み入力を受ける内部受付候補。
 * @trace ARCH-000008
 * @precondition 新規候補領域だけ。通常のObjective受付はGraphから先頭を選ぶ。
 * @concurrency Workの排他を解放してからQueueを取得する。
 * @failure 受付・Queueの途中結果は同じAttemptへ相関し、未確定を成功にしない。
 */
export function admitStoredWork(
  input: Admission,
  revalidate: () => boolean,
  openStore: () => ReturnType<typeof observeWorkStore>,
): AdmissionOutcome {
  const taskId = input.kind === "task" ? input.taskId : input.firstTaskId;
  const { attemptId, workspaceId } = input;
  if (
    ((input.kind === "task" || taskId !== undefined) &&
      !usableRecordId(taskId)) ||
    !isResourceId(attemptId) ||
    !isWorkspaceId(workspaceId) ||
    !captureWorkRequester(input.requester) ||
    (input.kind === "objective" && !usableRecordId(input.objectiveId))
  )
    return blocked("invalid_input");
  try {
    const store = openStore();
    const admit = (authorized: () => boolean): AdmissionOutcome => {
      const guarded = withWorkWorkspaceAdmission(
        store,
        workspaceId,
        authorized,
        (check) => admitWorkspaceAttempt(store, input, check),
      );
      if (guarded.status === "done") return guarded.value;
      if (guarded.status === "busy" || guarded.status === "blocked")
        return guarded;
      const value = guarded.value;
      const inner =
        value?.status === "unconfirmed" ? value.retained : undefined;
      const selected =
        admissionItem(value) ??
        (taskId === undefined ? undefined : { taskId, attemptId });
      return unconfirmedAdmission(
        "lock_unconfirmed",
        value?.status === "done"
          ? "confirmed"
          : (inner?.publication ?? guarded.retained.publication),
        workspaceId,
        selected,
        [...guarded.retained.locks, ...(inner?.locks ?? [])],
      );
    };
    return admit(revalidate);
  } catch {
    return blocked("storage_unavailable");
  }
}

/** 外部依存は論理所有権の取得前に確認し、後続の調停中は待ち直さない。 @trace ARCH-000008 */
function externalDependenciesReady(
  store: Pick<ReturnType<typeof observeWorkStore>, "taskFile">,
  objective: WorkGraph,
) {
  for (const taskId of listExternalWorkDependencies(objective)) {
    const file = store.taskFile(taskId);
    if (!absent(`${file}.pending`)) throw new Error("dependency_pending");
    const latest = loadTask(file, taskId).task.attempts.at(-1);
    if (latest?.state !== "terminal" || latest.outcome !== "completed")
      return false;
  }
  return true;
}

function admitWorkspaceAttempt(
  store: ReturnType<typeof observeWorkStore>,
  input: Admission,
  revalidate: () => boolean,
): AdmissionOutcome {
  const requestedTaskId =
    input.kind === "task" ? input.taskId : input.firstTaskId;
  const { attemptId, workspaceId } = input;
  let item: QueueItem | undefined =
    requestedTaskId === undefined
      ? undefined
      : { taskId: requestedTaskId, attemptId };
  const publication = trackWorkPublication();
  const issued = () => publication.state !== "not_issued";
  // Queueまで確定する前に取得・書込みが途切れた場合、前段だけの確定を受付全体の確定にしない。
  const partialPublication = () => (issued() ? "unconfirmed" : "not_issued");
  let selectedSavedFirst = false;
  const requester = captureWorkRequester(input.requester);
  // 開始者を記録できない受付は、ロックや保存より前に入力不正として拒否する。
  if (!requester) return blocked("invalid_input");
  let unreleased: LockReference | undefined;

  try {
    if (absent(store.queueFile) || !absent(`${store.queueFile}.pending`))
      return blocked("storage_unavailable");
    const {
      binding,
      lockDirectory,
      taskFile,
      objectiveFile,
      check: checkStore,
    } = store;

    const membership =
      input.kind === "task"
        ? loadTask(taskFile(input.taskId), input.taskId).task.objectiveId
        : input.objectiveId;
    if (input.kind === "task" && input.standaloneOnly && membership !== null)
      return blocked("task_in_use");
    const name =
      input.kind === "task"
        ? workOwnerLockName(input.taskId, membership)
        : scopeName("objective", input.objectiveId);
    if (!revalidate() || !checkStore()) return blocked("storage_unavailable");
    const result = acquireWorkLock({ lockDirectory, binding }, name);
    if (result.status !== "acquired")
      return isWorkLockContention(result)
        ? busy("lock_contended")
        : unconfirmedAdmission(
            "lock_unconfirmed",
            "not_issued",
            workspaceId,
            item,
            result.reference ? [result.reference] : [],
          );
    let workFailure: BlockReason | null = null;
    try {
      if (!requester) throw Error("work_requester_unconfirmed");
      const check = () =>
        revalidate() && checkStore() && result.lock.assertLive();
      if (membership !== null)
        cancelUnpublishedWorkMember(store, membership, check);
      let beforeObjective: ReturnType<typeof loadObjective> | undefined;
      let indexed: ReturnType<typeof readIndexedWorkGraph> | undefined;
      if (input.kind === "objective") {
        const file = objectiveFile(input.objectiveId);
        if (!check() || !absent(`${file}.pending`))
          throw new Error("work_pending");
        if (absent(file)) workFailure = "objective_missing";
        else beforeObjective = loadObjective(file, input.objectiveId);
        if (beforeObjective)
          indexed = readIndexedWorkGraph(store, beforeObjective.objective);
        if (beforeObjective && !item) {
          const { objective } = beforeObjective;
          if (
            objective.state === "waiting" &&
            objective.workspaceId === workspaceId &&
            !isStrandedWaitingObjective(objective, indexed)
          ) {
            item = objective.first;
            selectedSavedFirst = true;
          } else if (
            objective.state !== "idle" &&
            objective.state !== "ended" &&
            !isStrandedWaitingObjective(objective, indexed)
          )
            workFailure = "objective_in_use";
          else if (!hasAcyclicWorkGraph(objective))
            workFailure = "graph_invalid";
          else {
            if (!indexed) throw Error("task_membership_unconfirmed");
            const taskId = findReadyWorkTask(
              indexed.graph,
              indexed.graph.taskIds,
              (id) => id,
              new Set(),
            );
            if (taskId) item = { taskId, attemptId };
            else workFailure = "dependencies_pending";
          }
        }
      }
      if (item && !workFailure) {
        const { taskId } = item;
        if (!check() || !absent(`${taskFile(taskId)}.pending`))
          throw new Error("work_pending");
        const { task, bytes } =
          indexed?.tasks.find(({ task }) => task.id === taskId) ??
          loadTask(taskFile(taskId), taskId);
        if (task.objectiveId !== membership) workFailure = "membership_changed";
        else {
          const active = findIncompleteTaskAttempt(task);
          const selectedItem = item;
          const selectedAttemptId = selectedItem.attemptId;
          const known = task.attempts.find(
            (attempt) => attempt.id === selectedAttemptId,
          );
          if (
            !workFailure &&
            ((known &&
              (known.state !== "accepted" ||
                known.origin !== input.kind ||
                (known.origin === "objective" &&
                  !sameWorkItem(known.coordination, selectedItem)) ||
                known.workspaceId !== workspaceId)) ||
              (active && active.id !== selectedAttemptId))
          )
            workFailure = "task_in_use";
          if (!workFailure && membership !== null) {
            const file = objectiveFile(membership);
            if (!absent(`${file}.pending`)) throw new Error("work_pending");
            const { objective, bytes: objectiveBytes } =
              beforeObjective ?? loadObjective(file, membership);
            if (input.kind === "task")
              workFailure = rejectTaskStartInObjective(objective, taskId);
            else if (!objective.taskIds.includes(taskId))
              workFailure = "membership_changed";
            else {
              if (!indexed) throw Error("task_membership_unconfirmed");
              if (
                objective.state === "waiting" &&
                !isStrandedWaitingObjective(objective, indexed)
              ) {
                if (
                  objective.workspaceId !== workspaceId ||
                  objective.first.taskId !== taskId ||
                  objective.first.attemptId !== selectedAttemptId
                )
                  workFailure = "objective_in_use";
              } else if (
                objective.state !== "idle" &&
                objective.state !== "ended" &&
                !isStrandedWaitingObjective(objective, indexed)
              ) {
                workFailure = "objective_in_use";
              } else {
                for (const { task: observed } of indexed.tasks) {
                  if (observed.objectiveId !== membership) {
                    workFailure = "membership_changed";
                    break;
                  }
                  if (findIncompleteTaskAttempt(observed)) {
                    workFailure = "task_in_use";
                    break;
                  }
                }
                if (!workFailure && !hasAcyclicWorkGraph(indexed.graph))
                  workFailure = "graph_invalid";
                if (
                  !workFailure &&
                  (findReadyWorkTask(
                    indexed.graph,
                    [taskId],
                    (id) => id,
                    new Set(),
                  ) === undefined ||
                    !externalDependenciesReady(store, indexed.graph))
                )
                  workFailure = "dependencies_pending";
                if (!workFailure) {
                  // 開始前へ戻した時の直前の開始対象は、新しい開始で消す。
                  const { released: _released, ...current } =
                    objective as typeof objective & { released?: unknown };
                  publication.write(
                    file,
                    objectiveBytes,
                    {
                      ...current,
                      state: "waiting",
                      workspaceId,
                      first: selectedItem,
                      requester,
                    },
                    check,
                  );
                }
              }
            }
          }
          if (!workFailure) {
            if (!known) {
              publication.write(
                taskFile(taskId),
                bytes,
                {
                  ...task,
                  attempts: [
                    ...task.attempts,
                    createAcceptedWorkAttempt(
                      selectedAttemptId,
                      workspaceId,
                      requester,
                      input.kind === "objective" ? selectedItem : undefined,
                    ),
                  ],
                },
                check,
              );
            }
          }
        }
      }
    } finally {
      const finished = finishWorkLock(result.lock);
      if (finished.status !== "released") unreleased = finished.reference;
    }
    if (unreleased)
      return unconfirmedAdmission(
        "lock_unconfirmed",
        partialPublication(),
        workspaceId,
        issued() || selectedSavedFirst || requestedTaskId !== undefined
          ? item
          : undefined,
        [unreleased],
      );
    if (workFailure) return blockedAdmission(workFailure);
    if (!item) return blocked("storage_unavailable");

    const delivery = registerWaitingAttempt(
      store,
      workspaceId,
      item,
      input.kind,
      revalidate,
      { expected: undefined },
    );
    if (delivery.status === "done" && delivery.value === "queued")
      return done({ status: "queued" as const, ...item });
    if (delivery.status === "done")
      return issued()
        ? unconfirmedAdmission(
            "queue_unconfirmed",
            "unconfirmed",
            workspaceId,
            item,
          )
        : blocked("task_in_use");
    return unconfirmedAdmission(
      delivery.status === "unconfirmed" ? delivery.reason : "queue_unconfirmed",
      delivery.status === "unconfirmed" &&
        delivery.retained.publication === "confirmed"
        ? "confirmed"
        : "unconfirmed",
      workspaceId,
      item,
      delivery.status === "unconfirmed" ? delivery.retained.locks : [],
    );
  } catch (error) {
    if (unreleased)
      return unconfirmedAdmission(
        "lock_unconfirmed",
        partialPublication(),
        workspaceId,
        issued() || selectedSavedFirst || requestedTaskId !== undefined
          ? item
          : undefined,
        [unreleased],
      );
    if (issued())
      return unconfirmedAdmission(
        "publication_unconfirmed",
        partialPublication(),
        workspaceId,
        item,
      );
    return blocked(
      error instanceof WorkMembershipChanged
        ? "membership_changed"
        : "storage_unavailable",
    );
  }
}

export type WorkAttemptRequest = Readonly<{ requester: WorkRequester }> &
  (
    | Readonly<{
        kind: "task";
        taskId: string;
        workspaceId: string;
        standaloneOnly?: true;
      }>
    | Readonly<{
        kind: "objective";
        objectiveId: string;
        workspaceId: string;
      }>
  );

type WorkAuthority = NonNullable<
  ReturnType<typeof observeWorkDefinitionRepository>
>;

const hiddenWriteResult: Readonly<{
  status: "unconfirmed";
  reason?: never;
  recoveryId?: never;
}> = {
  status: "unconfirmed",
};

export function writeAuthorizedAttempt<
  T extends AttemptWriteSuccess,
  B extends string,
  R extends string,
>(
  authority: WorkAuthority,
  taskId: string,
  attemptId: string,
  workspaceId: string,
  write: (
    store: ReturnType<typeof observeWorkStore>,
    check: () => boolean,
  ) => AttemptWriteOutcome<T, B, R>,
  decisionApplicationId?: string,
  publicationOwner: "attempt" | "decision" = "attempt",
  bound?: Readonly<{
    store: ReturnType<typeof observeWorkStore>;
    preserve: ReturnType<typeof captureWorkWriteRecovery>;
  }>,
) {
  if (
    !usableRecordId(taskId) ||
    !isResourceId(attemptId) ||
    !isWorkspaceId(workspaceId) ||
    (bound && bound.store.workspaceId !== workspaceId)
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  const source = {
    kind: "attempt",
    taskId,
    attemptId,
    workspaceId,
    ...(decisionApplicationId && { decisionApplicationId }),
  } as const;
  const preserve = bound ? bound.preserve : captureWorkWriteRecovery(authority);
  return withWorkRecordWrite(
    authority,
    (root) => bound?.store ?? observeWorkStore(root, workspaceId),
    (store, access) => {
      const result = write(store, () => access.effect() && access.cleanup());
      return exposeAuthorizedAttemptWrite(
        access,
        preserve,
        result,
        source,
        publicationOwner,
      );
    },
  );
}

function exposeAuthorizedAttemptWrite<
  T extends AttemptWriteSuccess,
  B extends string,
  R extends string,
>(
  access: WorkRecordAccess,
  preserve: ReturnType<typeof captureWorkWriteRecovery>,
  result: AttemptWriteOutcome<T, B, R>,
  source: WorkWriteRecoverySource | undefined,
  publicationOwner: "attempt" | "decision" = "attempt",
) {
  // 適用中の判断に元の確定根拠がある場合、本文の再入場記録を重ねない。
  // ロックそのものの確認不能は、同じ回復参照を引き続き保全する。
  const rememberPublication =
    publicationOwner === "attempt" ||
    (result.status === "unconfirmed" && result.reason === "lock_unconfirmed");
  const recovery =
    result.status === "unconfirmed" && rememberPublication
      ? preserve?.(result.retained, source)
      : undefined;
  const disclosure = access.disclose();
  if (disclosure !== "allowed") {
    if (rememberPublication && result.status === "done")
      preserve?.({ locks: [], publication: "confirmed" }, source);
    return result.status === "blocked" || result.status === "busy"
      ? ({
          status: "blocked",
          reason: disclosure,
        } as const)
      : hiddenWriteResult;
  }
  if (result.status === "unconfirmed") {
    const observed =
      recovery &&
      observeDisclosableWorkRecovery(
        recovery,
        () => access.disclose() === "allowed",
      );
    if (observed?.status === "hidden") return hiddenWriteResult;
    return {
      status: result.status,
      reason: result.reason,
      ...(source?.kind === "attempt" && {
        taskId: source.taskId,
        attemptId: source.attemptId,
      }),
      ...(observed?.status === "current" && { recoveryId: observed.id }),
    } as const;
  }
  return result.status === "done"
    ? result.value
    : ({ status: "blocked", reason: result.reason } as const);
}

/** 元の試行だけを取り消す。外部Processの停止を発行しない。 @trace ARCH-000008 */
export function cancelAuthorizedWorkAttempt(
  access: unknown,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  expectedLaunchGeneration?: string,
) {
  const target = { ...input };
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  return writeAuthorizedAttempt(
    authority,
    target.taskId,
    target.attemptId,
    target.workspaceId,
    (store, check) =>
      cancelWaitingWork(store, target, check, expectedLaunchGeneration),
  );
}

/** 採番済みの同じAttemptを待機行列へ搬送する。実行先の起動はしない。 @trace ARCH-000008 */
export function admitAuthorizedWorkAttempt(
  access: unknown,
  request: WorkAttemptRequest,
  canWrite: () => boolean,
) {
  const { workspaceId } = request;
  const requester = captureWorkRequester(request.requester);
  const input =
    request.kind === "objective"
      ? {
          kind: request.kind,
          objectiveId: request.objectiveId,
          workspaceId,
          requester,
        }
      : {
          kind: request.kind,
          taskId: request.taskId,
          workspaceId,
          requester,
          ...(request.standaloneOnly === true && {
            standaloneOnly: true as const,
          }),
        };
  const authority = observeWorkDefinitionRepository(access);
  // 開始者は受付の本人に限る。別人の名義で待機行列へ積まない。
  if (
    !authority ||
    typeof canWrite !== "function" ||
    requester?.principalId !== authority.principalId
  )
    return { status: "blocked", reason: "not_authorized" } as const;
  const attemptId = randomUUID();
  const preserve = captureWorkWriteRecovery(authority);
  let store: ReturnType<typeof observeWorkStore> | undefined;
  const recordAccess = bindWorkRecordAccess(
    authority.revalidate,
    () => store === undefined || store.check(),
  );
  const canAdmit = () => recordAccess.effect() && canWrite() === true;
  const result = admitStoredWork(
    { ...input, requester, attemptId },
    canAdmit,
    () => {
      const original = observeWorkStore(authority.repositoryRoot, workspaceId);
      if (original.binding !== authority.repositoryBinding)
        throw Error("work_storage_unavailable");
      store = original;
      if (recordAccess.admission() === "allowed") return original;
      store = undefined;
      throw Error("work_storage_unavailable");
    },
  );
  const item = admissionItem(result);
  const source = item
    ? {
        kind: "attempt" as const,
        taskId: item.taskId,
        attemptId: item.attemptId,
        workspaceId,
        ...(input.kind === "objective" && { objectiveId: input.objectiveId }),
      }
    : result.status === "unconfirmed" && input.kind === "objective"
      ? {
          kind: "objective-admission" as const,
          objectiveId: input.objectiveId,
          workspaceId,
        }
      : result.status === "unconfirmed" && input.kind === "task"
        ? {
            kind: "workspace-admission" as const,
            taskId: input.taskId,
            workspaceId,
          }
        : undefined;
  return exposeAuthorizedAttemptWrite(
    recordAccess,
    preserve,
    result,
    source,
    "attempt",
  );
}

/** 停止確認済み又は待機中の同じ調停試行だけを元のQueueに戻す。 @trace ARCH-000008 */
export function resumeAuthorizedWorkObjectiveAttempt(
  access: unknown,
  input: ObjectiveCoordination,
  item: QueueItem,
  expectedLaunchGeneration?: string,
) {
  const { objectiveId, workspaceId } = input;
  const coordination = { objectiveId, workspaceId, first: { ...input.first } };
  const { taskId, attemptId } = item;
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  return writeAuthorizedAttempt(
    authority,
    taskId,
    attemptId,
    workspaceId,
    (store, check) =>
      continueWorkAttempt(
        store,
        { taskId, attemptId, workspaceId },
        check,
        coordination,
        expectedLaunchGeneration,
      ),
  );
}

/** 初回の搬送だけを同じAttemptでやり直す。Taskの更新や実行先の起動はしない。 @trace ARCH-000008 */
export function redeliverAuthorizedWorkAttempt(
  access: unknown,
  input: QueueItem & Readonly<{ workspaceId: string }>,
) {
  const target = { ...input };
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  return writeAuthorizedAttempt(
    authority,
    target.taskId,
    target.attemptId,
    target.workspaceId,
    (store, check) => redeliverAcceptedWork(store, target, check),
  );
}
