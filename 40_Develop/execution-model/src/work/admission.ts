/**
 * 分割保存候補のObjective／Task受付を、所属別の短期排他へ結び付ける。
 * @responsibility Workを受付の正本とし、Workspace Queueへ同じAttemptを搬送する。
 * @trace ARCH-000008
 * @boundary 現行Snapshotとは並走させない内部候補。公開入口・実行権限は持たない。
 */

import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { type LockReference, observeLockGeneration } from "@qual-lab/crdd-lock";
import { isResourceId } from "../identity/validation.ts";
import { observeWorkDefinitionRepository } from "../storage/lock.ts";
import { absent, publish } from "./codec.ts";
import {
  completeAuthorizedContinuationDecisionApplication,
  prepareAuthorizedContinuationDecisionApplication,
  readAuthorizedWorkDecision,
  type WorkDecision,
  writeAuthorizedWorkDecision,
  writePausedWorkReviewDecision,
} from "./decision.ts";
import {
  captureWorkWriteRecovery,
  findWorkDecisionApplicationRecovery,
  observeAttemptDispatch,
  observeAttemptWriteRecovery,
  type WorkWriteRecoverySource,
} from "./definition.ts";
import {
  findReadyWorkTask,
  hasAcyclicWorkGraph,
  listExternalWorkDependencies,
  type WorkGraph,
} from "./graph.ts";
import {
  type CaptureWorkAttemptProcess,
  type QueueItem,
  sameWorkItem,
  type WorkAttemptProcess,
} from "./identity.ts";
import {
  canCancelSavedWorkAttempt,
  cancelWaitingWork,
  canDeliverSavedWorkAttempt,
  continueWorkAttempt,
  type ObjectiveControlPublication,
  redeliverAcceptedWork,
  type resumePausedWork,
  resumeWorkReview,
  stopWorkReview,
  updateWorkObjectivePause,
} from "./lifecycle.ts";
import {
  acquireWorkLock,
  finishWorkLock,
  isWorkLockContention,
  scopeName,
  withWorkScope,
  workLockIdentity,
  workOwnerLockName,
} from "./lock.ts";
import {
  advanceWorkObjective,
  endWorkObjective,
  readAuthorizedWorkObjectiveEndTarget,
  resumeWorkObjective,
  type WorkAttemptCompletion,
} from "./objective.ts";
import {
  type captureWorkTaskDefinition,
  isWorkspaceId,
  loadObjective,
  loadTask,
  type ObjectiveCoordination,
  observeWorkRecords,
  observeWorkStore,
  projectTerminalWorkReview,
  type WorkReviewFinding,
  readIndexedWorkGraph,
  readQueue,
  readWorkAttemptProcess,
  readWorkspaceObjectiveOwner,
  registerWaitingAttempt,
  usableRecordId,
  WorkMembershipChanged,
  withWorkWorkspaceAdmission,
} from "./storage.ts";

type WorkTaskDefinition = NonNullable<
  ReturnType<typeof captureWorkTaskDefinition>
>;

type Admission = Readonly<{ attemptId: string; workspaceId: string }> &
  (
    | Readonly<{
        kind: "task";
        taskId: string;
        reuseWaiting?: true;
        onlyIfIdle?: true;
        standaloneOnly?: true;
        originalDefinition?: WorkTaskDefinition;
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

type Result =
  | Readonly<{ status: "queued"; resumed?: true } & QueueItem>
  | Readonly<{ status: "blocked"; reason: BlockReason }>
  | Readonly<
      {
        status: "unconfirmed";
        reason:
          | "publication_unconfirmed"
          | "queue_unconfirmed"
          | "lock_unconfirmed";
        reference?: LockReference;
        references?: readonly LockReference[];
      } & (QueueItem | { taskId?: never; attemptId?: never })
    >;

/**
 * 正式なWorkspace登録・認可の確認済み入力を受ける内部受付候補。
 * @trace ARCH-000008
 * @precondition 新規候補領域だけ。通常のObjective受付はGraphから先頭を選ぶ。
 * @concurrency Workの排他を解放してからQueueを取得する。
 * @failure 受付・Queueの途中結果は同じAttemptへ相関し、未確定を成功にしない。
 */
export function admitWork(
  root: string,
  input: Admission,
  revalidate: () => boolean = () => true,
): Result {
  const taskId = input.kind === "task" ? input.taskId : input.firstTaskId;
  const { attemptId, workspaceId } = input;
  if (
    ((input.kind === "task" || taskId !== undefined) &&
      !usableRecordId(taskId)) ||
    !isResourceId(attemptId) ||
    !isWorkspaceId(workspaceId) ||
    (input.kind === "objective" && !usableRecordId(input.objectiveId))
  )
    return { status: "blocked", reason: "invalid_input" };
  try {
    const store = observeWorkStore(root, workspaceId);
    const admit = (authorized: () => boolean): Result => {
      const guarded = withWorkWorkspaceAdmission(
        store,
        workspaceId,
        authorized,
        (check) => admitWorkspaceAttempt(store, input, check),
      );
      if (guarded.status === "completed") return guarded.value;
      if (guarded.status === "blocked") return guarded;
      const existing =
        guarded.value?.status === "unconfirmed"
          ? guarded.value.reference
          : undefined;
      const references = [
        guarded.reference,
        ...(guarded.relatedReferences ?? []),
        existing,
      ].filter((lock) => lock != null);
      const value = guarded.value;
      const selected =
        value && value.status !== "blocked" && value.taskId !== undefined
          ? { taskId: value.taskId, attemptId: value.attemptId }
          : taskId === undefined ||
              (input.kind === "task" && input.reuseWaiting)
            ? {}
            : { taskId, attemptId };
      return {
        status: "unconfirmed",
        reason: "lock_unconfirmed",
        ...selected,
        ...(references.length === 1 && references[0]
          ? { reference: references[0] }
          : { references }),
      };
    };
    if (input.kind !== "task" || !input.onlyIfIdle) return admit(revalidate);
    if (!revalidate() || !store.check())
      return { status: "blocked", reason: "storage_unavailable" };
    // 待機列から取り出し済みの試行は、既存の実行枠で競合を判定する。
    const dispatch = withWorkScope(
      store,
      scopeName("dispatch", workspaceId),
      (live) => admit(() => live() && revalidate()),
    );
    if (!dispatch.acquired)
      return dispatch.contended
        ? { status: "blocked", reason: "workspace_busy" }
        : {
            status: "unconfirmed",
            reason: "lock_unconfirmed",
            ...(dispatch.failure.reference && {
              reference: dispatch.failure.reference,
            }),
          };
    const observed =
      dispatch.result.status === "returned" ? dispatch.result.value : undefined;
    if (dispatch.release.status === "released")
      return observed ?? { status: "blocked", reason: "storage_unavailable" };
    const references = [
      dispatch.release.reference,
      ...(observed?.status === "unconfirmed"
        ? [
            ...(observed.references ?? []),
            ...(observed.reference ? [observed.reference] : []),
          ]
        : []),
    ];
    return {
      status: "unconfirmed",
      reason: "lock_unconfirmed",
      references,
      ...(observed &&
      observed.status !== "blocked" &&
      observed.taskId !== undefined
        ? { taskId: observed.taskId, attemptId: observed.attemptId }
        : {}),
    };
  } catch {
    return { status: "blocked", reason: "storage_unavailable" };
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
): Result {
  const requestedTaskId =
    input.kind === "task" ? input.taskId : input.firstTaskId;
  const { attemptId, workspaceId } = input;
  let item: QueueItem | undefined =
    requestedTaskId === undefined
      ? undefined
      : { taskId: requestedTaskId, attemptId };
  let publicationAttempted = false;
  let selectedSavedFirst = false;
  let reusedWaiting = false;
  const reuseWaiting = input.kind === "task" && input.reuseWaiting === true;
  let unreleased: LockReference | undefined;

  try {
    if (absent(store.queueFile) || !absent(`${store.queueFile}.pending`))
      return { status: "blocked", reason: "storage_unavailable" };
    const requireIdle = input.kind === "task" && input.onlyIfIdle;
    if (requireIdle && readWorkspaceObjectiveOwner(store, workspaceId))
      return { status: "blocked", reason: "workspace_busy" };
    const queueHead = requireIdle
      ? readQueue(store.queueFile).queue[0]
      : undefined;
    if (queueHead && queueHead.taskId !== requestedTaskId)
      return { status: "blocked", reason: "workspace_busy" };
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
    if (
      (requireIdle || (input.kind === "task" && input.standaloneOnly)) &&
      membership !== null
    )
      return { status: "blocked", reason: "task_in_use" };
    const name =
      input.kind === "task"
        ? workOwnerLockName(input.taskId, membership)
        : scopeName("objective", input.objectiveId);
    if (!revalidate() || !checkStore())
      return { status: "blocked", reason: "storage_unavailable" };
    const result = acquireWorkLock({ lockDirectory, binding }, name);
    if (result.status !== "acquired")
      return isWorkLockContention(result)
        ? { status: "blocked", reason: "lock_contended" }
        : {
            status: "unconfirmed",
            reason: "lock_unconfirmed",
            ...(!reuseWaiting && item),
            ...(result.reference && { reference: result.reference }),
          };
    let workFailure: BlockReason | null = null;
    try {
      const check = () =>
        revalidate() && checkStore() && result.lock.assertLive();
      let beforeObjective: ReturnType<typeof loadObjective> | undefined;
      let indexed: ReturnType<typeof readIndexedWorkGraph> | undefined;
      if (input.kind === "objective") {
        const file = objectiveFile(input.objectiveId);
        if (!check() || !absent(`${file}.pending`))
          throw new Error("work_pending");
        if (absent(file)) workFailure = "objective_missing";
        else beforeObjective = loadObjective(file, input.objectiveId);
        if (beforeObjective && !item) {
          const { objective } = beforeObjective;
          if (
            objective.state === "waiting" &&
            objective.workspaceId === workspaceId
          ) {
            item = objective.first;
            selectedSavedFirst = true;
          } else if (objective.state !== "idle" && objective.state !== "ended")
            workFailure = "objective_in_use";
          else if (!hasAcyclicWorkGraph(objective))
            workFailure = "graph_invalid";
          else {
            indexed = readIndexedWorkGraph(store, objective);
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
        else if (
          requireIdle &&
          (task.attempts.length > 1 ||
            task.attempts[0]?.state === "terminal" ||
            (input.kind === "task" &&
              input.originalDefinition !== undefined &&
              !isDeepStrictEqual(task.definition, input.originalDefinition)))
        )
          workFailure = "task_in_use";
        else {
          const active = task.attempts.find(
            (attempt) => attempt.state !== "terminal",
          );
          // 自動取り出し導入時に撤去: 単発の開始から元の初回搬送だけをやり直す。
          if (
            reuseWaiting &&
            membership === null &&
            active?.origin === "task" &&
            active.workspaceId === workspaceId &&
            canDeliverSavedWorkAttempt(active, "redeliver")
          ) {
            item = { taskId, attemptId: active.id };
            reusedWaiting = true;
          }
          const selectedItem = item;
          if (
            requireIdle &&
            queueHead &&
            (!reusedWaiting || !sameWorkItem(queueHead, selectedItem))
          )
            workFailure = "workspace_busy";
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
            if (!objective.taskIds.includes(taskId))
              workFailure = "membership_changed";
            else if (
              input.kind === "task" &&
              objective.state !== "idle" &&
              objective.state !== "ended"
            )
              workFailure = "objective_in_use";
            else if (input.kind === "objective") {
              if (objective.state === "waiting") {
                if (
                  objective.workspaceId !== workspaceId ||
                  objective.first.taskId !== taskId ||
                  objective.first.attemptId !== selectedAttemptId
                )
                  workFailure = "objective_in_use";
              } else if (
                objective.state !== "idle" &&
                objective.state !== "ended"
              ) {
                workFailure = "objective_in_use";
              } else {
                indexed ??= readIndexedWorkGraph(store, objective);
                for (const { task: observed } of indexed.tasks) {
                  if (observed.objectiveId !== membership) {
                    workFailure = "membership_changed";
                    break;
                  }
                  if (
                    observed.attempts.some(
                      (attempt) => attempt.state !== "terminal",
                    )
                  ) {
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
                  publish(
                    file,
                    objectiveBytes,
                    {
                      ...objective,
                      state: "waiting",
                      workspaceId,
                      first: selectedItem,
                    },
                    check,
                    () => {
                      publicationAttempted = true;
                    },
                  );
                }
              }
            }
          }
          if (!workFailure) {
            if (!known) {
              publish(
                taskFile(taskId),
                bytes,
                {
                  ...task,
                  attempts: [
                    ...task.attempts,
                    {
                      id: selectedAttemptId,
                      workspaceId,
                      state: "accepted",
                      ...(input.kind === "objective"
                        ? { origin: "objective", coordination: selectedItem }
                        : { origin: "task" }),
                    },
                  ],
                },
                check,
                () => {
                  publicationAttempted = true;
                },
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
      return {
        status: "unconfirmed",
        reason: "lock_unconfirmed",
        reference: unreleased,
        ...(publicationAttempted ||
        selectedSavedFirst ||
        reusedWaiting ||
        (!reuseWaiting && requestedTaskId !== undefined)
          ? item
          : undefined),
      };
    if (workFailure) return { status: "blocked", reason: workFailure };
    if (!item) return { status: "blocked", reason: "storage_unavailable" };

    const delivery = registerWaitingAttempt(
      store,
      workspaceId,
      item,
      input.kind,
      revalidate,
      { expected: undefined },
    );
    if (delivery.status === "queued")
      return {
        status: "queued",
        ...item,
        ...(reusedWaiting && { resumed: true as const }),
      };
    if (delivery.status === "taken")
      return publicationAttempted
        ? { status: "unconfirmed", reason: "queue_unconfirmed", ...item }
        : { status: "blocked", reason: "task_in_use" };
    return {
      status: "unconfirmed",
      reason:
        delivery.status === "queue_contended"
          ? "queue_unconfirmed"
          : delivery.status,
      ...item,
      ...(delivery.reference ? { reference: delivery.reference } : {}),
    };
  } catch (error) {
    if (unreleased)
      return {
        status: "unconfirmed",
        reason: "lock_unconfirmed",
        reference: unreleased,
        ...(publicationAttempted ||
        selectedSavedFirst ||
        reusedWaiting ||
        (!reuseWaiting && requestedTaskId !== undefined)
          ? item
          : undefined),
      };
    if (publicationAttempted || reusedWaiting)
      return {
        status: "unconfirmed",
        reason: reusedWaiting ? "queue_unconfirmed" : "publication_unconfirmed",
        ...item,
      };
    return {
      status: "blocked",
      reason:
        error instanceof WorkMembershipChanged
          ? "membership_changed"
          : "storage_unavailable",
    };
  }
}

export type WorkAttemptRequest =
  | Readonly<{
      kind: "task";
      taskId: string;
      workspaceId: string;
      onlyIfIdle?: true;
      standaloneOnly?: true;
      originalDefinition?: WorkTaskDefinition;
    }>
  | Readonly<{
      kind: "objective";
      objectiveId: string;
      workspaceId: string;
    }>;

type WorkAuthority = NonNullable<
  ReturnType<typeof observeWorkDefinitionRepository>
>;

const reviewCleanupIsConfirmed: Parameters<
  typeof writePausedWorkReviewDecision
>[3] = (authority, taskId, attempt) =>
  observeAttemptWriteRecovery(authority, taskId, [attempt]) === "none";

/** 現在の対象の判断を登録する。レビュー待ちでは元の判断だけを公開する。 @trace ARCH-000008 */
export function registerAuthorizedWorkDecision(
  access: unknown,
  input: unknown,
  permitsText: (text: string) => boolean = () => true,
) {
  return writeAuthorizedWorkDecision(
    access,
    input,
    permitsText,
    reviewCleanupIsConfirmed,
  );
}

/** 実行枠の読戻しと未解決の書込み回復の両方を照合して判断を公開する。 @trace ARCH-000008 */
export function publishPausedWorkReviewDecision(
  access: unknown,
  input: Parameters<typeof writePausedWorkReviewDecision>[1],
  permitsText: (text: string) => boolean,
) {
  return writePausedWorkReviewDecision(
    access,
    input,
    permitsText,
    reviewCleanupIsConfirmed,
  );
}

/** 同じObjectiveの調停状態だけを操作する。Taskの取消や起動は発行しない。 @trace ARCH-000008 */
export function setAuthorizedWorkObjectivePaused(
  access: unknown,
  objectiveId: string,
  pause: boolean,
) {
  const authority = observeWorkDefinitionRepository(access);
  const denied = { status: "blocked", reason: "not_authorized" } as const;
  if (!authority) return denied;
  if (!usableRecordId(objectiveId) || typeof pause !== "boolean")
    return { status: "blocked", reason: "invalid_input" } as const;
  const preserve = captureWorkWriteRecovery(authority);
  const result = updateWorkObjectivePause(
    authority.repositoryRoot,
    objectiveId,
    pause,
    authority.revalidate,
  );
  const publication = "publication" in result ? result.publication : undefined;
  const source = {
    kind: "objective-control",
    objectiveId,
    ...(publication && { publication }),
  } as const;
  if (result.status === "unconfirmed") {
    const recoveryId =
      publication || result.reference ? preserve?.(result, source) : undefined;
    return authority.revalidate()
      ? ({
          status: "unconfirmed",
          reason: result.reason,
          ...(recoveryId && { recoveryId }),
        } as const)
      : ({ status: "unconfirmed" } as const);
  }
  if (authority.revalidate())
    return result.status === "saved"
      ? ({
          status: result.status,
          state: result.state,
          coordination: result.coordination,
        } as const)
      : result;
  if (result.status === "blocked" || !publication) return denied;
  preserve?.({ status: "unconfirmed" }, source);
  return { status: "unconfirmed" } as const;
}

/** 調停の継続を現在認可と元の保存実体に結び付ける。 @trace ARCH-000008 */
export function advanceAuthorizedWorkObjective(
  access: unknown,
  input: ObjectiveCoordination,
  completion: WorkAttemptCompletion,
) {
  const previous = { ...completion };
  return writeAuthorizedObjectiveStep(
    access,
    input,
    previous,
    (root, coordination, check, onEnd) =>
      advanceWorkObjective(root, coordination, previous, check, onEnd),
  );
}

/** 実行中の試行を止めず、終端済みの元調停だけ明示終了する。 @trace ARCH-000008 */
export function endAuthorizedWorkObjective(
  access: unknown,
  objectiveId: string,
) {
  const current = readAuthorizedWorkObjectiveEndTarget(access, objectiveId);
  if (current.status !== "available") return current;
  const { coordination } = current.value;
  if (!coordination)
    return { status: "blocked", reason: "objective_inactive" } as const;
  return writeAuthorizedObjectiveStep(
    access,
    coordination,
    undefined,
    endWorkObjective,
  );
}

/** 同じ調停の既知の末尾から続行する。 @trace ARCH-000008 */
export function resumeAuthorizedWorkObjective(
  access: unknown,
  input: ObjectiveCoordination,
  previous: QueueItem,
  activeOnly: boolean,
  canWrite: () => boolean = () => true,
) {
  return writeAuthorizedObjectiveStep(
    access,
    input,
    undefined,
    (root, coordination, check, capture) =>
      resumeWorkObjective(
        root,
        coordination,
        previous,
        () => check() && canWrite(),
        capture,
        activeOnly,
      ),
  );
}

function writeAuthorizedObjectiveStep(
  access: unknown,
  input: ObjectiveCoordination,
  previous: QueueItem | undefined,
  write: (
    root: string,
    coordination: ObjectiveCoordination,
    check: () => boolean,
    onEnd: (publication: ObjectiveControlPublication) => void,
  ) => ReturnType<typeof advanceWorkObjective>,
  decisionApplicationId?: string,
) {
  const { objectiveId, workspaceId } = input;
  const first = { ...input.first };
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  const preserve = captureWorkWriteRecovery(authority);
  let publication: ObjectiveControlPublication | undefined;
  const result = write(
    authority.repositoryRoot,
    { objectiveId, workspaceId, first },
    authority.revalidate,
    (end) => {
      publication = end;
    },
  );
  const objectiveControl = publication
    ? ({ kind: "objective-control", objectiveId, publication } as const)
    : undefined;
  if (result.status !== "unconfirmed") {
    if (authority.revalidate()) return result;
    if (result.status === "blocked")
      return { status: "blocked", reason: "not_authorized" } as const;
    if (result.status === "ended" || result.status === "continued") {
      if (objectiveControl)
        preserve?.({ status: "unconfirmed" }, objectiveControl);
    } else {
      const { taskId, attemptId } = result;
      preserve?.(
        { status: "unconfirmed" },
        {
          kind: "attempt",
          taskId,
          attemptId,
          workspaceId,
          ...(objectiveControl && { objectiveControl }),
          ...(decisionApplicationId && { decisionApplicationId }),
        },
      );
    }
    return { status: "unconfirmed" } as const;
  }
  const item =
    result.item ??
    (objectiveControl && !decisionApplicationId ? undefined : previous);
  const recoveryId = preserve?.(
    { status: "unconfirmed", references: result.references ?? [] },
    item
      ? {
          kind: "attempt",
          taskId: item.taskId,
          attemptId: item.attemptId,
          workspaceId,
          ...(objectiveControl && { objectiveControl }),
          ...(decisionApplicationId && { decisionApplicationId }),
        }
      : (objectiveControl ?? {
          kind: "objective-control",
          objectiveId,
          workspaceId,
        }),
  );
  return authority.revalidate()
    ? ({
        status: "unconfirmed",
        reason: result.reason,
        ...(recoveryId && { recoveryId }),
      } as const)
    : ({ status: "unconfirmed" } as const);
}

function writeAuthorizedAttempt<
  T extends
    | Result
    | ReturnType<typeof resumePausedWork>
    | ReturnType<typeof cancelWaitingWork>
    | ReturnType<typeof stopWorkReview>,
>(
  authority: WorkAuthority,
  taskId: string,
  attemptId: string,
  workspaceId: string,
  write: (check: () => boolean) => T,
  decisionApplicationId?: string,
  publicationOwner: "attempt" | "decision" = "attempt",
) {
  if (
    !usableRecordId(taskId) ||
    !isResourceId(attemptId) ||
    !isWorkspaceId(workspaceId)
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  const preserve = captureWorkWriteRecovery(authority);
  const source = {
    kind: "attempt",
    taskId,
    attemptId,
    workspaceId,
    ...(decisionApplicationId && { decisionApplicationId }),
  } as const;
  const result = write(authority.revalidate);
  return exposeAuthorizedAttemptWrite(
    authority,
    preserve,
    result,
    source,
    publicationOwner,
  );
}

function exposeAuthorizedAttemptWrite<
  T extends
    | Result
    | ReturnType<typeof resumePausedWork>
    | ReturnType<typeof cancelWaitingWork>
    | ReturnType<typeof stopWorkReview>,
>(
  authority: WorkAuthority,
  preserve: ReturnType<typeof captureWorkWriteRecovery>,
  result: T,
  source: WorkWriteRecoverySource | undefined,
  publicationOwner: "attempt" | "decision" = "attempt",
) {
  // 適用中の判断に元の確定根拠がある場合、本文の再入場記録を重ねない。
  // ロックそのものの確認不能は、同じ回復参照を引き続き保全する。
  const rememberPublication =
    publicationOwner === "attempt" ||
    (result.status === "unconfirmed" && result.reason === "lock_unconfirmed");
  const recoveryId =
    result.status === "unconfirmed" && rememberPublication
      ? preserve?.(result, source)
      : undefined;
  if (!authority.revalidate()) {
    if (
      rememberPublication &&
      (result.status === "queued" ||
        result.status === "cancelled" ||
        result.status === "review_stopped")
    )
      preserve?.({ status: "unconfirmed" }, source);
    return result.status === "blocked"
      ? ({ status: "blocked", reason: "not_authorized" } as const)
      : ({ status: "unconfirmed" } as const);
  }
  if (result.status === "unconfirmed")
    return {
      status: result.status,
      reason: result.reason,
      ...(source?.kind === "attempt" && {
        taskId: source.taskId,
        attemptId: source.attemptId,
      }),
      ...(recoveryId && { recoveryId }),
    } as const;
  return result;
}

/** 元の試行だけを取り消す。外部Processの停止を発行しない。 @trace ARCH-000008 */
export function cancelAuthorizedWorkAttempt(
  access: unknown,
  input: QueueItem &
    Readonly<{ workspaceId: string; onlyBeforeDispatch?: true }>,
  expectedLaunchGeneration?: string,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  return writeAuthorizedAttempt(
    authority,
    input.taskId,
    input.attemptId,
    input.workspaceId,
    (check) =>
      cancelWaitingWork(
        authority.repositoryRoot,
        input,
        check,
        expectedLaunchGeneration,
        undefined,
        input.onlyBeforeDispatch === true,
      ),
  );
}

/** 元の試行へ引き渡す内部受付結果。レビュー継続だけは同じ未引渡しを再通知できる。 @trace ARCH-000008 */
export type WorkDecisionResume = QueueItem &
  Readonly<{
    workspaceId: string;
    previousLaunchGeneration: string;
    reviewDecisionId?: string;
    coordination?: ObjectiveCoordination;
  }>;

/** 継続判断の回答を、停止を確認した同じ起動に一度だけ届ける。 @trace ARCH-000008 */
export function applyAuthorizedWorkContinuationDecision(
  access: unknown,
  id: unknown,
  permitsDecision?: (decision: WorkDecision) => boolean,
  resumeOwner?: Readonly<{
    canQueue: boolean;
    onQueued: (receipt: WorkDecisionResume) => void;
  }>,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  const fixed = {
    root: { directory: authority.repositoryRoot },
    principalId: authority.principalId,
    revalidate: authority.revalidate,
  };
  const preserve = captureWorkWriteRecovery(authority);
  let reviewRecoveryId: string | undefined;
  const preserveReviewLock = (
    reference: LockReference,
    decision: WorkDecision,
  ) => {
    if (decision.continuation?.reviewLimit !== true) return;
    reviewRecoveryId = preserve?.(
      { status: "unconfirmed", reference },
      {
        kind: "attempt",
        ...decision.basis,
        workspaceId: decision.continuation.workspaceId,
        decisionApplicationId: decision.id,
      },
    );
  };
  const prepared = prepareAuthorizedContinuationDecisionApplication(
    fixed,
    id,
    permitsDecision,
    resumeOwner?.canQueue,
    preserveReviewLock,
  );
  if (
    prepared.status === "unconfirmed" &&
    reviewRecoveryId &&
    authority.revalidate()
  )
    return { ...prepared, recoveryId: reviewRecoveryId } as const;
  const applyReviewResume = (
    decision: WorkDecision & { status: "applying" | "applied" },
  ) => {
    const basis = decision.continuation;
    if (
      !basis?.reviewLimit ||
      decision.answer.selectedOption !== "resume" ||
      decision.applicationId !== decision.id
    )
      return;
    const input = { ...decision.basis, workspaceId: basis.workspaceId };
    const coordination = basis.coordination && {
      ...basis.coordination,
      workspaceId: basis.workspaceId,
    };
    return writeAuthorizedAttempt(
      authority,
      input.taskId,
      input.attemptId,
      input.workspaceId,
      (check) =>
        resumeWorkReview(
          authority.repositoryRoot,
          input,
          check,
          {
            decisionId: decision.id,
            respondentPrincipalId: decision.respondentPrincipalId,
            launchGeneration: basis.launchGeneration,
            ...(coordination && { coordination }),
          },
          (attempt) =>
            observeAttemptWriteRecovery(authority, input.taskId, [attempt]) ===
            "none",
        ),
      decision.applicationId,
      "decision",
    );
  };
  const notifyReviewResume = (
    decision: WorkDecision & { status: "applied" },
  ) => {
    const basis = decision.continuation;
    if (!basis || !resumeOwner?.canQueue || !authority.revalidate()) return;
    const coordination = basis.coordination && {
      ...basis.coordination,
      workspaceId: basis.workspaceId,
    };
    resumeOwner.onQueued({
      ...decision.basis,
      workspaceId: basis.workspaceId,
      previousLaunchGeneration: basis.launchGeneration,
      reviewDecisionId: decision.id,
      ...(coordination && { coordination }),
    });
  };
  if (prepared.status === "saved" && prepared.decision.status === "applied") {
    if (
      prepared.decision.continuation?.reviewLimit &&
      prepared.decision.answer.selectedOption === "resume" &&
      resumeOwner?.canQueue
    ) {
      const repeated = applyReviewResume(prepared.decision);
      if (repeated?.status === "queued") notifyReviewResume(prepared.decision);
      else if (repeated?.status === "unconfirmed") return repeated;
    }
    return { status: "applied", decision: prepared.decision } as const;
  }
  if (
    prepared.status === "unconfirmed" &&
    "applicationId" in prepared &&
    prepared.applicationId
  ) {
    const observed = readAuthorizedWorkDecision(fixed, id, "application");
    if (
      observed.status === "available" &&
      observed.decision.status === "applying" &&
      observed.decision.applicationId === prepared.applicationId &&
      observed.decision.continuation
    ) {
      const recoveryId = findWorkDecisionApplicationRecovery(
        { ...fixed, purpose: "recovery" },
        {
          ...observed.decision.basis,
          workspaceId: observed.decision.continuation.workspaceId,
          decisionApplicationId: prepared.applicationId,
        },
      );
      if (!authority.revalidate()) return { status: "unconfirmed" } as const;
      if (recoveryId) return { ...prepared, recoveryId } as const;
    }
    return authority.revalidate()
      ? prepared
      : ({ status: "unconfirmed" } as const);
  }
  if (prepared.status !== "prepared") return prepared;
  const { decision } = prepared;
  const basis = decision.continuation;
  const option = decision.answer.selectedOption;
  if (basis?.reviewLimit && option === "resume" && !resumeOwner?.canQueue)
    return {
      status: "blocked",
      reason: "attempt_dispatch_unavailable",
    } as const;
  const unconfirmed = () =>
    authority.revalidate()
      ? ({
          status: "unconfirmed",
          decisionId: decision.id,
          applicationId: decision.applicationId,
        } as const)
      : ({ status: "unconfirmed" } as const);
  if (
    !basis ||
    (option !== "resume" && option !== "cancel") ||
    (basis.reviewLimit && decision.applicationId !== decision.id) ||
    !authority.revalidate()
  )
    return unconfirmed();
  const input = { ...decision.basis, workspaceId: basis.workspaceId };
  const coordination = basis.coordination
    ? { ...basis.coordination, workspaceId: basis.workspaceId }
    : undefined;
  const result = basis.reviewLimit
    ? option === "resume"
      ? applyReviewResume(decision)
      : writeAuthorizedAttempt(
          authority,
          input.taskId,
          input.attemptId,
          input.workspaceId,
          (check) =>
            stopWorkReview(authority.repositoryRoot, input, check, {
              decisionId: decision.id,
              respondentPrincipalId: decision.respondentPrincipalId,
              launchGeneration: basis.launchGeneration,
              ...(coordination && { coordination }),
            }),
          decision.applicationId,
          "decision",
        )
    : coordination && option === "resume"
      ? writeAuthorizedObjectiveStep(
          fixed,
          coordination,
          input,
          (root, coordination, check, capture) =>
            resumeWorkObjective(
              root,
              coordination,
              input,
              check,
              capture,
              false,
              basis.launchGeneration,
            ),
          decision.applicationId,
        )
      : writeAuthorizedAttempt(
          authority,
          input.taskId,
          input.attemptId,
          input.workspaceId,
          (check) =>
            option === "resume"
              ? continueWorkAttempt(
                  authority.repositoryRoot,
                  input,
                  check,
                  undefined,
                  basis.launchGeneration,
                )
              : cancelWaitingWork(
                  authority.repositoryRoot,
                  input,
                  check,
                  basis.launchGeneration,
                  coordination,
                ),
          decision.applicationId,
        );
  if (!result) return unconfirmed();
  if (result.status === "unconfirmed") {
    const pending = unconfirmed();
    return "applicationId" in pending &&
      "recoveryId" in result &&
      result.recoveryId
      ? ({ ...pending, recoveryId: result.recoveryId } as const)
      : pending;
  }
  if (
    result.status !== "blocked" &&
    result.status !== "queued" &&
    result.status !== "cancelled" &&
    result.status !== "review_stopped"
  )
    return unconfirmed();
  // 競合・観測不能では適用IDを失わない。終端の直後でも同じ判断で再試行する。
  if (
    basis.reviewLimit &&
    result.status === "blocked" &&
    result.reason !== "decision_basis_unavailable"
  )
    return result;
  const completion = completeAuthorizedContinuationDecisionApplication(
    fixed,
    decision.id,
    decision.applicationId,
    result.status !== "blocked",
    result.status === "review_stopped" ? result.stoppedAt : undefined,
    preserveReviewLock,
  );
  if (completion.status !== "saved") {
    const pending = unconfirmed();
    return reviewRecoveryId && authority.revalidate()
      ? ({ ...pending, recoveryId: reviewRecoveryId } as const)
      : pending;
  }
  if (result.status === "blocked") return result;
  if (completion.decision.status !== "applied") return unconfirmed();
  if (result.status === "queued" && option === "resume" && basis.reviewLimit)
    notifyReviewResume(completion.decision);
  else if (result.status === "queued" && option === "resume")
    resumeOwner?.onQueued({
      ...input,
      previousLaunchGeneration: basis.launchGeneration,
      ...(coordination && { coordination }),
    });
  return { status: "applied", decision: completion.decision } as const;
}

/** 採番済みの同じAttemptを待機行列へ搬送する。実行先の起動はしない。 @trace ARCH-000008 */
export function admitAuthorizedWorkAttempt(
  access: unknown,
  request: WorkAttemptRequest,
  canWrite: () => boolean = () => true,
) {
  const { workspaceId } = request;
  const input =
    request.kind === "objective"
      ? { kind: request.kind, objectiveId: request.objectiveId, workspaceId }
      : {
          kind: request.kind,
          taskId: request.taskId,
          workspaceId,
          ...(request.onlyIfIdle === true && { onlyIfIdle: true as const }),
          ...(request.standaloneOnly === true && {
            standaloneOnly: true as const,
          }),
          ...(request.onlyIfIdle === true &&
            request.originalDefinition && {
              originalDefinition: request.originalDefinition,
            }),
        };
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  const canAdmit = () => authority.revalidate() && canWrite();
  const attemptId = randomUUID();
  if (input.kind === "objective") {
    const preserve = captureWorkWriteRecovery(authority);
    const result = admitWork(
      authority.repositoryRoot,
      { ...input, attemptId },
      canAdmit,
    );
    const source =
      result.status !== "blocked" && result.taskId !== undefined
        ? {
            kind: "attempt" as const,
            taskId: result.taskId,
            attemptId: result.attemptId,
            workspaceId,
          }
        : result.status === "unconfirmed"
          ? {
              kind: "objective-admission" as const,
              objectiveId: input.objectiveId,
              workspaceId,
            }
          : undefined;
    return exposeAuthorizedAttemptWrite(authority, preserve, result, source);
  }
  const preserve = captureWorkWriteRecovery(authority);
  const result = admitWork(
    authority.repositoryRoot,
    { ...input, attemptId, reuseWaiting: true },
    canAdmit,
  );
  const source =
    result.status !== "blocked" &&
    result.taskId !== undefined &&
    result.attemptId !== undefined
      ? {
          kind: "attempt" as const,
          taskId: result.taskId,
          attemptId: result.attemptId,
          workspaceId,
        }
      : input.onlyIfIdle && result.status === "unconfirmed"
        ? {
            kind: "workspace-admission" as const,
            taskId: input.taskId,
            workspaceId,
          }
        : undefined;
  return exposeAuthorizedAttemptWrite(authority, preserve, result, source);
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
    (check) =>
      continueWorkAttempt(
        authority.repositoryRoot,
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
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  return writeAuthorizedAttempt(
    authority,
    input.taskId,
    input.attemptId,
    input.workspaceId,
    (check) => redeliverAcceptedWork(authority.repositoryRoot, input, check),
  );
}

/** Task正本の現在状態だけを返す。Queue到達や実行開始の証拠に置き換えない。 @trace ARCH-000008 */
export function readAuthorizedWorkAttempt(
  access: unknown,
  taskId: string,
  attemptId: string,
  canOfferActions?: () => boolean,
  hasExecutionOwner = false,
  captureProcess?: CaptureWorkAttemptProcess,
) {
  return readProjectedWorkAttempt(
    access,
    taskId,
    attemptId,
    canOfferActions,
    hasExecutionOwner,
    captureProcess,
  );
}

/** 応答を失った受付を同じTaskの最後の試行から確認する。 @trace ARCH-000008 */
export function readLatestAuthorizedWorkAttempt(
  access: unknown,
  taskId: string,
  canOfferActions?: () => boolean,
  hasExecutionOwner = false,
  captureProcess?: CaptureWorkAttemptProcess,
) {
  return readProjectedWorkAttempt(
    access,
    taskId,
    undefined,
    canOfferActions,
    hasExecutionOwner,
    captureProcess,
  );
}

export type WorkAttemptReviewDetails = Readonly<{
  summary: string;
  findings: readonly Omit<WorkReviewFinding, "messageSha256">[];
}>;

/** HTTP/MCPの認可付き個別試行本文だけを返す。 @trace ARCH-000008 */
export function readAuthorizedWorkAttemptDetail(
  access: unknown,
  taskId: string,
  attemptId: string,
  canOfferActions?: () => boolean,
  hasExecutionOwner = false,
  captureProcess?: CaptureWorkAttemptProcess,
) {
  return readWorkAttemptDetail(
    access,
    taskId,
    attemptId,
    canOfferActions,
    hasExecutionOwner,
    captureProcess,
  );
}

/** HTTP/MCPの認可付き最新試行本文だけを返す。 @trace ARCH-000008 */
export function readLatestAuthorizedWorkAttemptDetail(
  access: unknown,
  taskId: string,
  canOfferActions?: () => boolean,
  hasExecutionOwner = false,
  captureProcess?: CaptureWorkAttemptProcess,
) {
  return readWorkAttemptDetail(
    access,
    taskId,
    undefined,
    canOfferActions,
    hasExecutionOwner,
    captureProcess,
  );
}

function readWorkAttemptDetail(
  access: unknown,
  taskId: string,
  attemptId: string | undefined,
  canOfferActions: (() => boolean) | undefined,
  hasExecutionOwner: boolean,
  captureProcess: CaptureWorkAttemptProcess | undefined,
) {
  let candidate: WorkAttemptProcess | undefined;
  const result = readWorkAttempt(
    access,
    taskId,
    attemptId,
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
  );
  if (candidate && result.status === "available") captureProcess?.(candidate);
  return result;
}

/** CLIの単発要求の再送を、別経路の再実行や未回収の終端から区別する。 @trace ARCH-000008 */
export function readLocalTaskRequestAttempt(
  access: unknown,
  taskId: string,
  workspaceId: string,
  originalDefinition: WorkTaskDefinition,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  return readWorkAttempt(access, taskId, undefined, (task, attempt, store) => {
    if (
      task.objectiveId !== null ||
      !isDeepStrictEqual(task.definition, originalDefinition)
    )
      return { status: "blocked", reason: "task_definition_changed" } as const;
    if (task.attempts.length !== 1)
      return { status: "blocked", reason: "task_attempt_ambiguous" } as const;
    if (attempt.workspaceId !== workspaceId)
      return { status: "blocked", reason: "task_workspace_changed" } as const;
    const reviewWait =
      attempt.state === "paused" &&
      attempt.origin === "task" &&
      attempt.launchGeneration &&
      attempt.reviewWait?.respondentPrincipalId === authority.principalId
        ? attempt.reviewWait
        : undefined;
    if (attempt.state === "terminal" || reviewWait) {
      const current = () => authority.revalidate() && store.check();
      const lockName = workOwnerLockName(taskId, null);
      const ownerReleased = () =>
        observeLockGeneration({
          directory: store.lockDirectory,
          name: lockName,
          identity: workLockIdentity(store.binding, lockName),
        }).status === "missing";
      // 終端・レビュー停止はTaskロック中に先に保存される。後処理と回復記録の観測を
      // そのロックがないことの確認で挟み、元の実行世代を照合する。
      const ownerWasReleased = ownerReleased();
      const dispatch = observeAttemptDispatch(store, [attempt]);
      let recoveryId: string | undefined;
      const recovery = observeAttemptWriteRecovery(
        authority,
        taskId,
        [attempt],
        (id) => {
          recoveryId ??= id;
        },
      );
      if (!current())
        return { status: "blocked", reason: "not_authorized" } as const;
      if (
        !ownerWasReleased ||
        dispatch !== "none" ||
        recovery !== "none" ||
        !ownerReleased() ||
        (reviewWait && !absent(`${store.taskFile(taskId)}.pending`))
      )
        return {
          status: "unconfirmed",
          reason: "task_attempt_settlement_unconfirmed",
          attemptId: attempt.id,
          ...(recoveryId && { recoveryId }),
        } as const;
      if (reviewWait) {
        const observed = readAuthorizedWorkDecision(
          access,
          reviewWait.decisionId,
          "display",
        );
        if (!current())
          return { status: "blocked", reason: "not_authorized" } as const;
        const decision =
          observed.status === "available" ? observed.decision : undefined;
        const published =
          decision?.kind === "continuation" &&
          decision.target.kind === "task" &&
          decision.target.id === taskId &&
          decision.basis.taskId === taskId &&
          decision.basis.attemptId === attempt.id &&
          decision.continuation?.workspaceId === workspaceId &&
          decision.continuation.launchGeneration === attempt.launchGeneration &&
          decision.continuation.reviewLimit === true;
        const projected = projectWorkAttempt(task, attempt, undefined, false);
        return {
          ...projected,
          value: {
            ...projected.value,
            reviewDecision: published ? "published" : "publication_unconfirmed",
          },
        } as const;
      }
    }
    return projectWorkAttempt(task, attempt, undefined, false);
  });
}

type AttemptTask = ReturnType<typeof loadTask>["task"];
type SavedWorkAttempt = AttemptTask["attempts"][number];

function readProjectedWorkAttempt(
  access: unknown,
  taskId: string,
  attemptId: string | undefined,
  canOfferActions: (() => boolean) | undefined,
  hasExecutionOwner: boolean,
  captureProcess: CaptureWorkAttemptProcess | undefined,
) {
  let candidate: WorkAttemptProcess | undefined;
  const result = readWorkAttempt(
    access,
    taskId,
    attemptId,
    (task, attempt, store) => {
      if (captureProcess)
        candidate = readWorkAttemptProcess(store, task.id, attempt);
      return projectWorkAttempt(
        task,
        attempt,
        canOfferActions,
        hasExecutionOwner,
      );
    },
  );
  if (candidate && result.status === "available") captureProcess?.(candidate);
  return result;
}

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

function readWorkAttempt<T>(
  access: unknown,
  taskId: string,
  attemptId: string | undefined,
  project: (
    task: AttemptTask,
    attempt: SavedWorkAttempt,
    store: ReturnType<typeof observeWorkRecords>,
  ) => T,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  if (
    !usableRecordId(taskId) ||
    (attemptId !== undefined && !isResourceId(attemptId))
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  const unavailable = {
    status: "blocked",
    reason: "storage_unavailable",
  } as const;
  try {
    const store = observeWorkRecords(authority.repositoryRoot);
    const current = () => authority.revalidate() && store.check();
    if (store.binding !== authority.repositoryBinding) return unavailable;
    const file = store.taskFile(taskId);
    if (!current()) return unavailable;
    if (absent(file) && current() && absent(file))
      return { status: "missing" } as const;
    const { task } = loadTask(file, taskId);
    const attempt =
      attemptId === undefined
        ? task.attempts.at(-1)
        : task.attempts.find(({ id }) => id === attemptId);
    if (!current()) return unavailable;
    if (!attempt) return { status: "missing" } as const;
    return project(task, attempt, store);
  } catch {
    return unavailable;
  }
}
