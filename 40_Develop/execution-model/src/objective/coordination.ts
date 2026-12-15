/**
 * Objective Graphから次のTaskを選び、同じWorkspaceの調停を進める。
 * @responsibility 今回のAttemptだけを進捗とし、全Task完了時に論理所有権を解放する。
 * @trace ARCH-000008
 * @boundary 分割保存の調停記録。達成の受入判断、Executor起動、技術回復は所有しない。
 */

import { randomUUID } from "node:crypto";
import type { Lock, LockReference } from "@qual-lab/crdd-lock";
import {
  type CaptureWorkRecoveryReference,
  isWorkOwnerUnconfirmed,
  projectWorkInterruption,
  readWorkAttemptProcess,
} from "../attempt/observation.ts";
import {
  createAcceptedWorkAttempt,
  isWorkFailedBeforeLaunch,
  resumeWorkAttempt,
} from "../attempt/transition.ts";
import type { WorkAttemptOutcome, WorkRequester } from "../attempt/types.ts";
import {
  captureWorkRequester,
  projectTerminalWorkFailure,
  projectTerminalWorkReview,
  type TerminalWorkReview,
} from "../attempt/validation.ts";
import type {
  WorkDefinitionAction,
  WorkDefinitionContent,
} from "../definition/types.ts";
import { findReadyWorkTask } from "../objective/graph.ts";
import { cancelUnpublishedWorkMember } from "../objective/member-creation.ts";
import { readIndexedWorkGraph } from "../objective/membership.ts";
import {
  isWorkMilestoneFilter,
  loadObjective,
  matchesWorkMilestone,
  type ObjectiveCoordination,
  type WorkObjectivePauseReason,
  type WorkObjectiveRecord,
  withoutPauseReason,
} from "../objective/record.ts";
import type { ObjectiveControlPublication } from "../recovery/work-write.ts";
import { withWorkRecordRead } from "../store/access.ts";
import { absent, trackWorkPublication } from "../store/codec.ts";
import { isWorkspaceId, isWorkUuid, usableRecordId } from "../store/layout.ts";
import {
  acquireWorkScopeLock,
  finishWorkLock,
  isWorkLockContention,
  observeWorkDefinitionRepository,
  type WorkRecordAuthority,
} from "../store/lock.ts";
import { observeWorkRecords } from "../store/observation.ts";
import {
  blocked,
  busy,
  done,
  type Outcome,
  type PublicationState,
  type Unconfirmed,
  unconfirmed,
} from "../store/outcome.ts";
import {
  type WorkReadRetention,
  withWorkReadRetention,
} from "../store/read-retention.ts";
import { readWorkRecordPage } from "../store/records.ts";
import { isResourceId } from "../store/value.ts";
import {
  findIncompleteTaskAttempt,
  isIncompleteTaskAttempt,
  type loadTask,
} from "../task/record.ts";
import {
  type observeWorkStore,
  registerWaitingAttempt,
  withWorkWorkspaceAdmission,
} from "../workspace/crud.ts";
import {
  type CaptureWorkAttemptProcess,
  type OwnedWorkLaunch,
  type QueueItem,
  queueItemKey,
  sameWorkItem,
  type WorkAttemptProcess,
} from "../workspace/identity.ts";

type WorkRecords = ReturnType<typeof observeWorkRecords>;
type Store = ReturnType<typeof observeWorkStore>;
type Objective = ReturnType<typeof loadObjective>["objective"];
type TaskAttempt = ReturnType<typeof loadTask>["task"]["attempts"][number];

export type WorkObjectivePage = Readonly<{
  objectives: readonly (
    | Readonly<{
        objectiveId: string;
        title: string;
        coordinationState: Objective["state"];
        workspaceId: string | null;
        milestoneId?: string;
      }>
    | Readonly<{ objectiveId: string; title: string; deleting: true }>
  )[];
  continuation: string | null;
}>;

/** Objectiveの選択に必要な値だけを、Task・Queueを読まずに返す。 @trace ARCH-000008 */
export function listAuthorizedWorkObjectives(
  access: unknown,
  page: Readonly<{ limit: number; cursor?: string; milestoneId?: string }>,
  mayDiscoverDeletion?: () => boolean,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  const { limit, cursor, milestoneId } = page;
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    !isWorkMilestoneFilter(milestoneId) ||
    (cursor !== undefined && !isWorkUuid(cursor))
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  return withWorkRecordRead(
    authority,
    observeWorkRecords,
    (store, canDisclose) => {
      let canDiscoverDeletion: boolean | undefined;
      const { rows: objectives, continuation } = readWorkRecordPage<
        WorkObjectivePage["objectives"][number]
      >(store.objectives, limit, cursor, (file, id) => {
        const { objective } = loadObjective(file, id, true);
        if (
          !matchesWorkMilestone(milestoneId, objective.definition.milestoneId)
        )
          return null;
        if (objective.deleting) {
          canDiscoverDeletion ??= mayDiscoverDeletion?.() === true;
          return canDiscoverDeletion
            ? {
                objectiveId: objective.id,
                title: objective.title,
                deleting: true,
              }
            : null;
        }
        return {
          objectiveId: objective.id,
          title: objective.title,
          coordinationState: objective.state,
          workspaceId:
            objective.state === "idle" ? null : objective.workspaceId,
          ...(objective.definition.milestoneId !== undefined && {
            milestoneId: objective.definition.milestoneId,
          }),
        };
      });
      // limit+1件目も、削除中の対象があることを次ページの有無で開示する。
      if (canDiscoverDeletion === true) {
        if (!canDisclose())
          return { status: "blocked", reason: "storage_unavailable" } as const;
        if (mayDiscoverDeletion?.() !== true)
          return { status: "blocked", reason: "not_authorized" } as const;
      }
      const value: WorkObjectivePage = { objectives, continuation };
      return { status: "available", value } as const;
    },
  );
}
type StepRefusal =
  | "invalid_input"
  | "storage_unavailable"
  | "objective_inactive"
  | "objective_paused"
  | "stale_completion"
  | "attempt_not_retryable"
  | "attempt_in_progress"
  | "task_unsuccessful"
  | "dependencies_pending";
type StepContention = "workspace_busy" | "work_contended" | "lock_contended";
type StepUncertainty =
  | "publication_unconfirmed"
  | "queue_unconfirmed"
  | "lock_unconfirmed";
type StepOutcome<T> = Outcome<
  T,
  StepContention,
  StepRefusal,
  Unconfirmed<StepUncertainty, undefined>
>;
type FinishStep = Readonly<{ kind: "ended" | "continued" }>;
type WorkSelection = StepOutcome<
  FinishStep | Readonly<{ kind: "selected"; item: QueueItem }>
>;
type ObjectiveStepOutcome = StepOutcome<
  FinishStep | Readonly<{ kind: "queued" } & QueueItem>
>;
type WorkPublication = ReturnType<typeof trackWorkPublication>;

export type WorkAttemptCompletion = Readonly<
  QueueItem & { launchGeneration: string }
>;

type ObjectiveStep =
  | Readonly<{ kind: "advance"; previous: WorkAttemptCompletion }>
  | Readonly<{
      kind: "resume";
      previous: QueueItem;
      activeOnly?: true;
      expectedLaunchGeneration?: string;
      /** 再開した利用者。省略時はObjectiveの開始者を維持する。 */
      requester?: WorkRequester;
    }>
  | Readonly<{ kind: "end" }>;

function collectCoordinatedTasks(
  store: WorkRecords,
  objective: Exclude<Objective, { state: "idle" }>,
  indexed = readIndexedWorkGraph(store, objective),
) {
  const { workspaceId, first } = objective;
  const admitted = new Map<string, { taskId: string; attempt: TaskAttempt }>();
  const successors = new Map<string, string>();
  const tasks = indexed.tasks.map((loaded) => {
    const taskId = loaded.task.id;
    let attempt: TaskAttempt | undefined;
    for (const entry of loaded.task.attempts) {
      if (
        entry.origin !== "objective" ||
        !sameWorkItem(entry.coordination, first)
      )
        continue;
      const key = queueItemKey({ taskId, attemptId: entry.id });
      const root = sameWorkItem({ taskId, attemptId: entry.id }, first);
      const predecessor = entry.predecessor;
      if (
        entry.workspaceId !== workspaceId ||
        admitted.has(key) ||
        (root
          ? attempt !== undefined || predecessor !== undefined
          : predecessor === undefined) ||
        (attempt
          ? !predecessor ||
            !sameWorkItem(predecessor, { taskId, attemptId: attempt.id })
          : !root && predecessor?.taskId === taskId)
      )
        throw new Error("attempt_unconfirmed");
      admitted.set(key, { taskId, attempt: entry });
      if (predecessor) {
        const parent = queueItemKey(predecessor);
        if (successors.has(parent)) throw new Error("multiple_successors");
        successors.set(parent, key);
      }
      attempt = entry;
    }
    const active = findIncompleteTaskAttempt(loaded.task);
    if (objective.state !== "ended" && active && active !== attempt)
      throw new Error("attempt_unconfirmed");
    return { loaded, attempt };
  });
  return { tasks, admitted, successors };
}

function readCoordinatedTasks(
  store: WorkRecords,
  objective: Exclude<Objective, { state: "idle" }>,
  indexed = readIndexedWorkGraph(store, objective),
) {
  const { tasks, admitted, successors } = collectCoordinatedTasks(
    store,
    objective,
    indexed,
  );
  const { first } = objective;
  let tail = queueItemKey(first);
  let count = 1;
  for (let next = successors.get(tail); next; next = successors.get(tail)) {
    const parent = admitted.get(tail);
    const successor = admitted.get(next);
    if (
      count >= admitted.size ||
      !successor ||
      parent?.attempt.state !== "terminal" ||
      isIncompleteTaskAttempt(parent.attempt) ||
      !successor.attempt.predecessor ||
      !sameWorkItem(successor.attempt.predecessor, {
        taskId: parent.taskId,
        attemptId: parent.attempt.id,
      }) ||
      (parent.taskId === successor.taskId
        ? (!parent.attempt.launchGeneration &&
            parent.attempt.failureReason === undefined) ||
          !wasUnsuccessful(parent.attempt)
        : parent.attempt.outcome !== "completed")
    )
      throw new Error("successor_unconfirmed");
    tail = next;
    count++;
  }
  if (count !== admitted.size || !admitted.has(tail))
    throw new Error("successor_unconfirmed");
  return { tasks, admitted, successors, tail, graph: indexed.graph };
}

/** 同じObjective排他下で、判断が見る現在の調停末尾と終端を返す。 */
export function observeWorkCoordinationProgress(
  store: WorkRecords,
  objective: Exclude<Objective, { state: "idle" }>,
  checkedTask?: ReturnType<typeof loadTask>,
) {
  const { admitted, tail, tasks } = readCoordinatedTasks(
    store,
    objective,
    checkedTask &&
      readIndexedWorkGraph(store, objective, "coordination", checkedTask),
  );
  const latest = admitted.get(tail);
  if (!latest) throw Error("attempt_unconfirmed");
  return {
    latest,
    settled: coordinatedAttemptsSettled(admitted),
    tasks: tasks.map(({ loaded, attempt }) => ({
      taskId: loaded.task.id,
      attempt,
    })),
  };
}

function wasUnsuccessful(attempt: TaskAttempt) {
  return (
    attempt.state === "terminal" &&
    !isIncompleteTaskAttempt(attempt) &&
    (attempt.outcome === "failed" ||
      attempt.outcome === "cancelled" ||
      attempt.outcome === "interrupted")
  );
}

function acquisitionFailure(
  acquired: Exclude<
    ReturnType<typeof acquireWorkScopeLock>,
    { status: "acquired" }
  >,
  contention: "workspace_busy" | "work_contended",
) {
  return isWorkLockContention(acquired)
    ? busy(contention)
    : unconfirmedStep(
        "lock_unconfirmed",
        "not_issued",
        acquired.reference ? [acquired.reference] : [],
      );
}

function unconfirmedStep(
  reason: StepUncertainty,
  publication: PublicationState,
  locks: readonly LockReference[],
  item?: QueueItem & { workspaceId: string },
) {
  return unconfirmed(
    reason,
    { publication, locks, ...(item && { item }) },
    undefined,
  );
}

function collectUnreleasedLock(lock: Lock, unreleased: LockReference[]) {
  const finished = finishWorkLock(lock);
  if (finished.status !== "released") unreleased.push(finished.reference);
}

function selectWork(
  store: Store,
  input: ObjectiveCoordination,
  previous: WorkAttemptCompletion,
  check: () => boolean,
  publication: WorkPublication,
  beforePublication: (event: QueueItem | "ended") => void,
): WorkSelection {
  const { objectiveId, workspaceId, first } = input;
  const file = store.objectiveFile(objectiveId);
  if (!check() || !absent(`${file}.pending`))
    throw new Error("objective_unconfirmed");
  const { objective, bytes } = loadObjective(file, objectiveId);
  if (
    objective.state === "idle" ||
    objective.state === "waiting" ||
    objective.workspaceId !== workspaceId ||
    !sameWorkItem(objective.first, first)
  )
    return blocked("objective_inactive");
  if (objective.state === "paused") return blocked("objective_paused");

  const completed = new Set<string>();
  const remaining: ReturnType<typeof loadTask>[] = [];
  let accepted: QueueItem | undefined;
  let stopped: "attempt_in_progress" | "task_unsuccessful" | undefined;
  let previousVerified = false;
  const { tasks, admitted, successors, tail, graph } = readCoordinatedTasks(
    store,
    objective,
  );
  for (const { loaded, attempt } of tasks) {
    const taskId = loaded.task.id;
    if (
      taskId === previous.taskId &&
      attempt?.id === previous.attemptId &&
      attempt.launchGeneration === previous.launchGeneration &&
      !isIncompleteTaskAttempt(attempt)
    )
      previousVerified = true;
    if (!attempt) remaining.push(loaded);
    else if (attempt.state === "accepted") {
      if (accepted) throw new Error("multiple_accepted_attempts");
      accepted = { taskId, attemptId: attempt.id };
    } else if (isIncompleteTaskAttempt(attempt))
      stopped = "attempt_in_progress";
    else if (attempt.outcome !== "completed") stopped = "task_unsuccessful";
    else completed.add(taskId);
  }
  const previousKey = queueItemKey(previous);
  const acceptedSuccessor =
    accepted !== undefined &&
    successors.get(previousKey) === queueItemKey(accepted) &&
    admitted.get(queueItemKey(accepted))?.attempt.launchGeneration ===
      undefined;
  if (!previousVerified || (!acceptedSuccessor && previousKey !== tail))
    return blocked("stale_completion");
  if (stopped) return blocked(stopped);
  if (objective.state === "ended") {
    if (accepted) throw new Error("objective_unconfirmed");
    return done({ kind: "ended" });
  }
  if (accepted)
    return acceptedSuccessor
      ? done({ kind: "selected", item: accepted })
      : blocked("stale_completion");
  if (remaining.length === 0) {
    publication.write(
      file,
      bytes,
      { ...withoutPauseReason(objective), state: "ended" },
      check,
      () => beforePublication("ended"),
    );
    return done({ kind: "ended" });
  }

  const next = findReadyWorkTask(
    graph,
    remaining,
    ({ task }) => task.id,
    completed,
  );
  if (!next) return blocked("dependencies_pending");
  return publishObjectiveAttempt(
    store,
    input,
    next,
    previous,
    check,
    publication,
    beforePublication,
    objective.requester,
  );
}

function publishObjectiveAttempt(
  store: Store,
  input: ObjectiveCoordination,
  next: ReturnType<typeof loadTask>,
  previous: QueueItem,
  check: () => boolean,
  publication: WorkPublication,
  beforePublication: (item: QueueItem) => void,
  requester: WorkRequester,
): WorkSelection {
  const item = { taskId: next.task.id, attemptId: randomUUID() };
  publication.write(
    store.taskFile(item.taskId),
    next.bytes,
    {
      ...next.task,
      attempts: [
        ...next.task.attempts,
        createAcceptedWorkAttempt(
          item.attemptId,
          input.workspaceId,
          requester,
          input.first,
          {
            taskId: previous.taskId,
            attemptId: previous.attemptId,
          },
        ),
      ],
    },
    check,
    () => beforePublication(item),
  );
  return done({ kind: "selected", item });
}

export type WorkObjectiveProgress = Readonly<{
  objectiveId: string;
  coordinationState: WorkObjectiveRecord["state"];
  /** 取り出し役が開始者の失効で一時停止にした場合だけ返す。 */
  pauseReason?: WorkObjectivePauseReason;
  workspaceId: string | null;
  availableActions?: readonly (
    | WorkDefinitionAction
    | "pause"
    | "end"
    | "resume"
  )[];
  tasks: readonly Readonly<{
    taskId: string;
    title: string;
    attempt:
      | Readonly<{
          attemptId: string;
          state: "accepted" | "dispatching" | "paused";
          availableActions?: readonly "cancel"[];
          executionObservation?: "interrupted" | "recovering" | "unconfirmed";
          recoveryId?: string;
        }>
      | (Readonly<{
          attemptId: string;
          state: "terminal";
          outcome: WorkAttemptOutcome;
          executionEffects?: "unknown";
          failureReason?: string;
        }> &
          TerminalWorkReview)
      | null;
  }>[];
}>;

type ReadObjectiveDefinitionActions = (
  authority: WorkRecordAuthority,
  store: WorkRecords,
  objective: Objective,
  current: () => boolean,
) => WorkDefinitionAction[];

/** 同じ調停の保存断面を返す。 @trace ARCH-000008 */
export function readWorkObjectiveProgressSnapshot(
  access: unknown,
  objectiveId: string,
  canOfferActions?: () => boolean,
  hasExecutionOwner = false,
  captureProcess?: CaptureWorkAttemptProcess,
  readDefinitionActions?: ReadObjectiveDefinitionActions,
  ownerUnconfirmed?: (launch: OwnedWorkLaunch) => boolean,
  captureReference?: CaptureWorkRecoveryReference,
) {
  let candidate: WorkAttemptProcess | undefined;
  const result = readAuthorizedObjectiveRecord(
    access,
    objectiveId,
    "objective-progress",
    (store, objective, current, authority) =>
      projectObjectiveProgress(
        store,
        objective,
        canOfferActions,
        hasExecutionOwner,
        undefined,
        captureProcess
          ? (process) => {
              candidate = process;
            }
          : undefined,
        canOfferActions?.()
          ? readDefinitionActions?.(authority, store, objective, current)
          : undefined,
        ownerUnconfirmed,
        captureReference,
      ),
    false,
    captureProcess &&
      (() => {
        if (!candidate) return false;
        captureProcess(candidate);
        return true;
      }),
  );
  return result;
}

/** 定義と調停の操作案内を同じ保存断面で取得する。 @trace ARCH-000008 */
export function readWorkObjectiveDetailSnapshot(
  access: unknown,
  objectiveId: string,
  inspectDefinition: (value: WorkDefinitionContent) => boolean,
  canOfferActions: () => boolean,
  hasExecutionOwner = false,
  readDefinitionActions?: ReadObjectiveDefinitionActions,
) {
  const result = readAuthorizedObjectiveRecord(
    access,
    objectiveId,
    "objective-progress",
    (store, objective, canDisclose, authority) => {
      const indexed = readIndexedWorkGraph(store, objective, "definition");
      const definition = Object.freeze({
        kind: "objective" as const,
        id: objective.id,
        title: objective.title,
        definition: objective.definition,
        ...indexed.graph,
      });
      if (!canDisclose()) throw Error("objective_definition_unavailable");
      if (!inspectDefinition(definition)) return { permitted: false } as const;
      let progress: WorkObjectiveProgress | null = null;
      let definitionActions: readonly WorkDefinitionAction[] = [];
      if (canOfferActions()) {
        try {
          definitionActions =
            readDefinitionActions?.(authority, store, objective, canDisclose) ??
            [];
          if (
            absent(`${store.objectiveFile(objectiveId)}.pending`) &&
            objective.taskIds.every((id) =>
              absent(`${store.taskFile(id)}.pending`),
            )
          )
            progress = projectObjectiveProgress(
              store,
              objective,
              () => true,
              hasExecutionOwner,
              undefined,
              undefined,
              definitionActions,
            );
        } catch {
          // 定義は照合済み。調停結果を確認できない場合は操作案内だけを控える。
        }
      }
      return {
        permitted: true,
        definition,
        progress,
        definitionActions,
      } as const;
    },
    true,
  );
  if (result.status !== "available") return result;
  return result.value.permitted
    ? ({ status: "available", value: result.value } as const)
    : ({ status: "blocked", reason: "definition_not_permitted" } as const);
}

export type WorkObjectiveContinuation =
  | Readonly<{ kind: "inactive" | "in_progress" | "unsuccessful" }>
  | Readonly<{ kind: "deliver" | "resume"; item: QueueItem }>
  | Readonly<{ kind: "advance"; completion: WorkAttemptCompletion }>;

/** 元の調停に属する一つの試行だけを継続候補にする。起動も保存も行わない。 @trace ARCH-000008 */
export function readAuthorizedWorkObjectiveContinuation(
  access: unknown,
  expected: ObjectiveCoordination,
) {
  const { objectiveId, workspaceId, first } = expected;
  const original = { ...first };
  return readAuthorizedObjectiveRecord(
    access,
    objectiveId,
    "objective-continuation",
    (store, objective): WorkObjectiveContinuation => {
      if (
        objective.state !== "running" ||
        objective.workspaceId !== workspaceId ||
        !sameWorkItem(objective.first, original)
      )
        return { kind: "inactive" };
      const { tasks, tail } = readCoordinatedTasks(store, objective);
      const member = tasks.find(
        ({ loaded, attempt }) =>
          attempt &&
          queueItemKey({ taskId: loaded.task.id, attemptId: attempt.id }) ===
            tail,
      );
      if (!member?.attempt) throw new Error("objective_unconfirmed");
      const { attempt } = member;
      const item = { taskId: member.loaded.task.id, attemptId: attempt.id };
      switch (attempt.state) {
        case "accepted":
          return {
            kind: attempt.launchGeneration === undefined ? "deliver" : "resume",
            item,
          };
        case "paused":
          return { kind: "resume", item };
        case "dispatching":
          return { kind: "in_progress" };
        case "terminal":
          if (attempt.outcome !== "completed") return { kind: "unsuccessful" };
          if (!attempt.launchGeneration)
            throw new Error("objective_unconfirmed");
          return {
            kind: "advance",
            completion: { ...item, launchGeneration: attempt.launchGeneration },
          };
      }
    },
  );
}

function readAuthorizedObjectiveRecord<T>(
  access: unknown,
  objectiveId: string,
  observation: "objective-progress" | "objective-continuation",
  project: (
    store: WorkRecords,
    objective: Objective,
    canDisclose: () => boolean,
    authority: WorkRecordAuthority,
  ) => T,
  definitionOnly = false,
  reportObservation?: () => boolean,
  projectionIsCurrent?: (value: T) => boolean,
  prepareForWrite = false,
) {
  const authority = observeWorkDefinitionRepository(access);
  const denied: Readonly<{ status: "blocked"; reason: "not_authorized" }> &
    WorkReadRetention = { status: "blocked", reason: "not_authorized" };
  const unavailable: Readonly<{
    status: "blocked";
    reason: "storage_unavailable";
  }> &
    WorkReadRetention = {
    status: "blocked",
    reason: "storage_unavailable",
  };
  if (!authority) return denied;
  if (!usableRecordId(objectiveId))
    return { status: "blocked", reason: "invalid_input" } as const;
  try {
    const store = observeWorkRecords(authority.repositoryRoot);
    const current = () => authority.revalidate() && store.check();
    if (store.binding !== authority.repositoryBinding || !current())
      return unavailable;
    const retain = <T extends object>(
      result: T,
      locks: readonly LockReference[],
    ) =>
      withWorkReadRetention(
        result,
        store.binding,
        `${observation}.${objectiveId}`,
        locks,
      );
    const acquired = acquireWorkScopeLock(store, "objective", objectiveId);
    if (acquired.status !== "acquired") {
      if (
        observation === "objective-continuation" &&
        isWorkLockContention(acquired)
      )
        return { status: "blocked", reason: "work_contended" } as const;
      return acquired.reference &&
        (!acquired.cleanupConfirmed || !acquired.descriptorClosed)
        ? retain(unavailable, [acquired.reference])
        : unavailable;
    }
    const lock = acquired.lock;
    const unreleased: LockReference[] = [];
    let value: T | null | undefined;
    try {
      const file = store.objectiveFile(objectiveId);
      if (prepareForWrite)
        cancelUnpublishedWorkMember(
          store,
          objectiveId,
          () => current() && lock.assertLive(),
        );
      const readable = () =>
        current() &&
        lock.assertLive() &&
        (definitionOnly || absent(`${file}.pending`));
      if (readable()) {
        const observed = absent(file)
          ? null
          : project(
              store,
              loadObjective(file, objectiveId).objective,
              readable,
              authority,
            );
        if (readable()) value = observed;
      }
    } catch {
      // 観測不能を不存在や部分進捗に変えない。ロックは下で必ず解放する。
    } finally {
      collectUnreleasedLock(lock, unreleased);
    }
    if (!authority.revalidate()) return retain(denied, unreleased);
    if (unreleased.length || value === undefined || !store.check())
      return retain(unavailable, unreleased);
    if (value !== null && reportObservation?.()) {
      if (!authority.revalidate()) return denied;
      if (!store.check()) return unavailable;
    }
    if (value !== null && projectionIsCurrent && !projectionIsCurrent(value))
      return unavailable;
    return value !== null
      ? ({ status: "available", value } as const)
      : ({ status: "missing" } as const);
  } catch {
    return unavailable;
  }
}

function projectObjectiveProgress(
  store: WorkRecords,
  objective: Objective,
  canOfferActions: (() => boolean) | undefined,
  hasExecutionOwner: boolean,
  indexed = readIndexedWorkGraph(store, objective),
  captureProcess?: CaptureWorkAttemptProcess,
  definitionActions: readonly WorkDefinitionAction[] = [],
  ownerUnconfirmed?: (launch: OwnedWorkLaunch) => boolean,
  captureReference?: CaptureWorkRecoveryReference,
): WorkObjectiveProgress {
  const actions: (WorkDefinitionAction | "pause" | "end" | "resume")[] = [
    ...definitionActions,
  ];
  const base = {
    objectiveId: objective.id,
    coordinationState: objective.state,
    ...(objective.state === "paused" &&
      objective.pauseReason !== undefined && {
        pauseReason: objective.pauseReason,
      }),
    ...(canOfferActions && { availableActions: actions }),
  };
  if (objective.state === "idle")
    return {
      ...base,
      workspaceId: null,
      // 起動前の失敗で開始前へ戻った場合だけ、各Taskの最後の試行を示す。操作案内は付けない。
      tasks: indexed.tasks.map((loaded) =>
        objective.released
          ? projectCoordinatedTask(
              store,
              loaded,
              loaded.task.attempts.at(-1),
              false,
              ownerUnconfirmed,
              captureReference,
            )
          : { taskId: loaded.task.id, title: loaded.task.title, attempt: null },
      ),
    };
  if (objective.state === "ended") {
    // 終了後の表示は現存するTaskだけを読む。削除された試行を実行の根拠にしない。
    const { tasks, admitted } = collectCoordinatedTasks(
      store,
      objective,
      indexed,
    );
    if (!coordinatedAttemptsSettled(admitted))
      throw Error("objective_unconfirmed");
    return {
      ...base,
      workspaceId: objective.workspaceId,
      tasks: tasks.map(({ loaded: { task }, attempt }) => {
        const summary = { taskId: task.id, title: task.title };
        if (!attempt) return { ...summary, attempt: null };
        if (attempt.state !== "terminal" || !attempt.outcome)
          throw Error("attempt_unconfirmed");
        return {
          ...summary,
          attempt: {
            attemptId: attempt.id,
            state: attempt.state,
            outcome: attempt.outcome,
            ...projectTerminalWorkReview(attempt),
            ...projectTerminalWorkFailure(attempt),
            ...(attempt.interruption?.phase === "settled" && {
              executionEffects: "unknown" as const,
            }),
          },
        };
      }),
    };
  }
  const { tasks, admitted, tail } = readCoordinatedTasks(
    store,
    objective,
    indexed,
  );
  const latest = admitted.get(tail);
  if (captureProcess && latest) {
    const candidate = readWorkAttemptProcess(
      store,
      latest.taskId,
      latest.attempt,
    );
    if (candidate) captureProcess(candidate);
  }
  if (
    objective.state === "waiting" &&
    (admitted.size !== 1 ||
      !isWaitingFirst(admitted.get(queueItemKey(objective.first))?.attempt))
  )
    throw new Error("objective_unconfirmed");
  const canControl = canOfferActions?.() === true;
  const projectTask = (
    loaded: ReturnType<typeof loadTask>,
    attempt: TaskAttempt | undefined,
    control: boolean,
  ) =>
    projectCoordinatedTask(
      store,
      loaded,
      attempt,
      control,
      ownerUnconfirmed,
      captureReference,
    );
  if (
    canControl &&
    (objective.state === "running" || objective.state === "paused")
  ) {
    if (objective.state === "running") actions.push("pause");
    if (coordinatedAttemptsSettled(admitted)) actions.push("end");
    if (
      hasExecutionOwner &&
      classifyObjectiveResume(objective.state, admitted.get(tail)?.attempt) !==
        null
    )
      actions.push("resume");
  }
  return {
    ...base,
    workspaceId: objective.workspaceId,
    tasks: tasks.map(({ loaded, attempt }) =>
      projectTask(loaded, attempt, canControl),
    ),
  };
}

/**
 * 待機中の先頭は受付済みに限る。起動前に理由付きで失敗した先頭は、
 * 開始前へ戻す書込みが中断した場合だけ残り、次の開始で修復する。
 */
function isWaitingFirst(attempt: TaskAttempt | undefined) {
  return (
    attempt?.state === "accepted" ||
    (attempt !== undefined &&
      attempt.launchGeneration === undefined &&
      isWorkFailedBeforeLaunch(attempt))
  );
}

function projectCoordinatedTask(
  store: WorkRecords,
  loaded: ReturnType<typeof loadTask>,
  attempt: TaskAttempt | undefined,
  canControl: boolean,
  ownerUnconfirmed: ((launch: OwnedWorkLaunch) => boolean) | undefined,
  captureReference: CaptureWorkRecoveryReference | undefined,
) {
  const { task } = loaded;
  const summary = { taskId: task.id, title: task.title };
  if (!attempt) return { ...summary, attempt: null };
  const detail = { attemptId: attempt.id, state: attempt.state };
  if (
    attempt.state !== "terminal" ||
    attempt.interruption?.phase === "release_ready"
  )
    return {
      ...summary,
      attempt: {
        ...detail,
        state: attempt.state === "terminal" ? "dispatching" : attempt.state,
        ...projectWorkInterruption(
          attempt,
          isWorkOwnerUnconfirmed(store, task.id, attempt, ownerUnconfirmed),
          { store, taskId: task.id, source: loaded, captureReference },
        ),
        ...(canControl &&
          attempt.state === "paused" &&
          attempt.reviewWait && { availableActions: ["cancel"] as const }),
      },
    };
  if (!attempt.outcome) throw new Error("attempt_unconfirmed");
  return {
    ...summary,
    attempt: {
      attemptId: attempt.id,
      state: "terminal" as const,
      outcome: attempt.outcome,
      ...projectTerminalWorkReview(attempt),
      ...projectTerminalWorkFailure(attempt),
      ...(attempt.interruption?.phase === "settled" && {
        executionEffects: "unknown" as const,
      }),
    },
  };
}

function classifyObjectiveResume(
  state: "running" | "paused",
  tail: TaskAttempt | undefined,
): "continue" | "retry" | null {
  if (
    !tail ||
    tail.interruption?.phase === "release_ready" ||
    (tail.state === "dispatching" && tail.interruption !== undefined) ||
    tail.reviewWait ||
    (tail.reviewResume && !tail.reviewResume.ready)
  )
    return null;
  // 起動前に理由付きで失敗した末尾も、同じTaskの新しい試行で再開できる。
  if (wasUnsuccessful(tail))
    return tail.launchGeneration || tail.failureReason !== undefined
      ? "retry"
      : null;
  if (state === "running" && tail.state === "dispatching") return null;
  return "continue";
}

type ObjectiveResumeSelection = Readonly<{
  coordination: ObjectiveCoordination;
  previous: QueueItem;
  activeOnly: boolean;
}>;

/** 調停を読み、短期ロックを解放する前に再開の元実体を結び付ける。 @trace ARCH-000008 */
export function readWorkObjectiveResumeTarget<
  T extends Readonly<{ storageIsCurrent: () => boolean }>,
>(
  access: unknown,
  objectiveId: string,
  bind: (
    authority: WorkRecordAuthority,
    records: WorkRecords,
    selection: ObjectiveResumeSelection,
  ) => T,
) {
  return readAuthorizedObjectiveRecord(
    access,
    objectiveId,
    "objective-continuation",
    (store, objective, _canDisclose, authority) => {
      if (objective.state !== "running" && objective.state !== "paused")
        return null;
      const { admitted, tail } = readCoordinatedTasks(store, objective);
      const previous = admitted.get(tail);
      if (!previous) throw Error("objective_unconfirmed");
      return bind(authority, store, {
        coordination: {
          objectiveId,
          workspaceId: objective.workspaceId,
          first: { ...objective.first },
        },
        previous: { taskId: previous.taskId, attemptId: previous.attempt.id },
        activeOnly:
          objective.state === "paused" &&
          previous.attempt.state === "dispatching",
      });
    },
    false,
    undefined,
    (value) => value?.storageIsCurrent() === true,
    true,
  );
}

/** 同じ調停だけを続行し、末尾が失敗・取消なら試行を一つだけ保存する。 @trace ARCH-000008 */
export function resumeWorkObjective(
  store: Store,
  input: ObjectiveCoordination,
  previous: QueueItem,
  revalidate: () => boolean,
  capturePublication: (publication: ObjectiveControlPublication) => void,
  activeOnly = false,
  expectedLaunchGeneration?: string,
  requester?: WorkRequester,
): ObjectiveStepOutcome {
  if (
    (expectedLaunchGeneration !== undefined &&
      (activeOnly || !isResourceId(expectedLaunchGeneration))) ||
    (requester !== undefined && !captureWorkRequester(requester))
  )
    return blocked("invalid_input");
  return changeWorkObjective(
    store,
    input,
    {
      kind: "resume",
      previous: { taskId: previous.taskId, attemptId: previous.attemptId },
      ...(activeOnly && { activeOnly: true }),
      ...(expectedLaunchGeneration !== undefined && {
        expectedLaunchGeneration,
      }),
      ...(requester && { requester }),
    },
    revalidate,
    capturePublication,
  );
}

function selectObjectiveResume(
  store: Store,
  input: ObjectiveCoordination,
  previous: QueueItem,
  check: () => boolean,
  publication: WorkPublication,
  beforePublication: (event: QueueItem | "running") => void,
  activeOnly = false,
  expectedLaunchGeneration?: string,
  requester?: WorkRequester,
): WorkSelection {
  const file = store.objectiveFile(input.objectiveId);
  if (!check() || !absent(`${file}.pending`))
    throw Error("objective_unconfirmed");
  const { objective, bytes } = loadObjective(file, input.objectiveId);
  if (
    (objective.state !== "running" && objective.state !== "paused") ||
    objective.workspaceId !== input.workspaceId ||
    !sameWorkItem(objective.first, input.first)
  )
    return blocked("objective_inactive");
  const { tasks, admitted, tail } = readCoordinatedTasks(store, objective);
  if (queueItemKey(previous) !== tail) return blocked("attempt_not_retryable");
  const tailAttempt = admitted.get(tail)?.attempt;
  if (
    tailAttempt?.reviewWait ||
    (tailAttempt?.reviewResume && !tailAttempt.reviewResume.ready)
  )
    return blocked("attempt_not_retryable");
  if (expectedLaunchGeneration !== undefined) {
    if (
      objective.state !== "paused" ||
      tailAttempt?.state !== "paused" ||
      tailAttempt.launchGeneration !== expectedLaunchGeneration
    )
      return blocked("attempt_not_retryable");
    const task = tasks.find(({ loaded }) => loaded.task.id === previous.taskId);
    if (!task || !check()) throw Error("objective_unconfirmed");
    // 継続判断の適用者を、停止した試行（起動済みを含む）と以後の試行の開始者にする。
    const nextRequester = requester ?? objective.requester;
    // 同じ調停のTaskを待機へ戻してから調停を開く。途中で停止しても別試行は作らない。
    publication.write(
      store.taskFile(previous.taskId),
      task.loaded.bytes,
      {
        ...task.loaded.task,
        attempts: task.loaded.task.attempts.map((attempt) =>
          attempt === tailAttempt
            ? {
                ...resumeWorkAttempt(attempt),
                ...(requester && { requester }),
              }
            : attempt,
        ),
      },
      check,
      () => beforePublication(previous),
    );
    publication.write(
      file,
      bytes,
      {
        ...withoutPauseReason(objective),
        state: "running",
        requester: nextRequester,
      },
      check,
      () => beforePublication("running"),
    );
    return done({ kind: "selected", item: previous });
  }
  if (
    activeOnly &&
    (objective.state !== "paused" || tailAttempt?.state !== "dispatching")
  )
    return blocked("attempt_not_retryable");
  const resume = classifyObjectiveResume(objective.state, tailAttempt);
  if (!resume) return blocked("attempt_not_retryable");
  // 再開した利用者を、以後に作る試行の開始者にする。
  const nextRequester = requester ?? objective.requester;
  let result: WorkSelection = done({ kind: "continued" });
  if (resume === "retry") {
    const task = tasks.find(({ loaded }) => loaded.task.id === previous.taskId);
    if (!task || !check()) throw Error("objective_unconfirmed");
    result = publishObjectiveAttempt(
      store,
      input,
      task.loaded,
      previous,
      check,
      publication,
      beforePublication,
      nextRequester,
    );
  } else if (
    tailAttempt?.state === "accepted" &&
    tailAttempt.launchGeneration === undefined
  ) {
    // 先の受付がTask保存だけで止まった場合も、同じ試行を待機列へ搬送する。
    // 一度も起動していない試行に限り、継続した利用者を開始者として保存し直す。
    if (
      JSON.stringify(nextRequester) !== JSON.stringify(tailAttempt.requester)
    ) {
      const task = tasks.find(
        ({ loaded }) => loaded.task.id === previous.taskId,
      );
      if (!task || !check()) throw Error("objective_unconfirmed");
      publication.write(
        store.taskFile(previous.taskId),
        task.loaded.bytes,
        {
          ...task.loaded.task,
          attempts: task.loaded.task.attempts.map((attempt) =>
            attempt === tailAttempt
              ? { ...attempt, requester: nextRequester }
              : attempt,
          ),
        },
        check,
        () => beforePublication(previous),
      );
    } else beforePublication(previous);
    result = done({ kind: "selected", item: previous });
  }
  const requesterChanged =
    JSON.stringify(nextRequester) !== JSON.stringify(objective.requester);
  if (objective.state === "paused" || requesterChanged) {
    publication.write(
      file,
      bytes,
      {
        ...withoutPauseReason(objective),
        state: "running",
        requester: nextRequester,
      },
      check,
      () => beforePublication("running"),
    );
  }
  return result;
}

/** 前の物理実行枠が解放された後だけ、同じ調停を進める。 @trace ARCH-000008 */
export function advanceWorkObjective(
  store: Store,
  input: ObjectiveCoordination,
  previous: WorkAttemptCompletion,
  revalidate: () => boolean,
  captureEndPublication?: (publication: ObjectiveControlPublication) => void,
): ObjectiveStepOutcome {
  if (!isResourceId(previous.launchGeneration)) return blocked("invalid_input");
  return changeWorkObjective(
    store,
    input,
    { kind: "advance", previous: { ...previous } },
    revalidate,
    captureEndPublication,
  );
}

/** 実行枠の不在と元の調停を確認し、未完了試行がなければ所有だけを解放する。 @trace ARCH-000008 */
export function endWorkObjective(
  store: Store,
  input: ObjectiveCoordination,
  revalidate: () => boolean,
  captureEndPublication: (publication: ObjectiveControlPublication) => void,
): ObjectiveStepOutcome {
  return changeWorkObjective(
    store,
    input,
    { kind: "end" },
    revalidate,
    captureEndPublication,
  );
}

function selectObjectiveEnd(
  store: Store,
  { objectiveId, workspaceId, first }: ObjectiveCoordination,
  check: () => boolean,
  publication: WorkPublication,
  beforePublication: (event: "ended") => void,
): WorkSelection {
  const file = store.objectiveFile(objectiveId);
  if (!check() || !absent(`${file}.pending`))
    throw Error("objective_unconfirmed");
  const { objective, bytes } = loadObjective(file, objectiveId);
  if (
    objective.state === "idle" ||
    objective.workspaceId !== workspaceId ||
    !sameWorkItem(objective.first, first)
  )
    return blocked("objective_inactive");
  const { admitted } = readCoordinatedTasks(store, objective);
  if (!coordinatedAttemptsSettled(admitted))
    return blocked("attempt_in_progress");
  if (objective.state !== "ended") {
    publication.write(
      file,
      bytes,
      { ...withoutPauseReason(objective), state: "ended" },
      check,
      () => beforePublication("ended"),
    );
  }
  return done({ kind: "ended" });
}

function coordinatedAttemptsSettled(
  admitted: ReadonlyMap<string, { attempt: TaskAttempt }>,
): boolean {
  for (const { attempt } of admitted.values()) {
    if (
      attempt.state !== "terminal" ||
      attempt.interruption?.phase === "release_ready"
    )
      return false;
  }
  return true;
}

function changeWorkObjective(
  store: Store,
  input: ObjectiveCoordination,
  step: ObjectiveStep,
  revalidate: () => boolean,
  captureEndPublication?: (publication: ObjectiveControlPublication) => void,
): ObjectiveStepOutcome {
  const { workspaceId, objectiveId, first } = input;
  if (
    !isWorkspaceId(workspaceId) ||
    !usableRecordId(objectiveId) ||
    !usableRecordId(first.taskId) ||
    !isResourceId(first.attemptId) ||
    (step.kind !== "end" &&
      (!usableRecordId(step.previous.taskId) ||
        !isResourceId(step.previous.attemptId)))
  )
    return blocked("invalid_input");
  const coordination = { workspaceId, objectiveId, first: { ...first } };
  try {
    if (!revalidate() || !store.check()) return blocked("storage_unavailable");
  } catch {
    return blocked("storage_unavailable");
  }
  const publication = trackWorkPublication();
  if (step.kind === "resume" && step.activeOnly) {
    // 調停状態のみを変える。既に使用中のWorkspace実行枠は取り直さない。
    return writeWorkspaceObjectiveStep(
      store,
      coordination,
      step,
      () => revalidate() && store.check() && store.canUseRegistration(),
      publication,
      captureEndPublication,
    );
  }
  const dispatch = acquireWorkScopeLock(store, "dispatch", workspaceId);
  if (dispatch.status !== "acquired")
    return acquisitionFailure(dispatch, "workspace_busy");
  const unreleased: LockReference[] = [];
  const retainStep = (
    locks: readonly LockReference[],
    result: ObjectiveStepOutcome | undefined,
  ) => {
    const item =
      result?.status === "done" && result.value.kind === "queued"
        ? { taskId: result.value.taskId, attemptId: result.value.attemptId }
        : result?.status === "unconfirmed"
          ? result.retained.item
          : undefined;
    return unconfirmedStep(
      "lock_unconfirmed",
      publication.state,
      result?.status === "unconfirmed"
        ? [...locks, ...result.retained.locks]
        : locks,
      item && { ...item, workspaceId },
    );
  };
  let result: ObjectiveStepOutcome;
  try {
    const guarded = withWorkWorkspaceAdmission(
      store,
      workspaceId,
      () => revalidate() && dispatch.lock.assertLive(),
      (current) =>
        writeWorkspaceObjectiveStep(
          store,
          coordination,
          step,
          current,
          publication,
          captureEndPublication,
        ),
    );
    if (guarded.status === "done") result = guarded.value;
    else if (guarded.status === "unconfirmed")
      result = retainStep(guarded.retained.locks, guarded.value);
    else result = guarded;
  } finally {
    collectUnreleasedLock(dispatch.lock, unreleased);
  }
  return unreleased.length ? retainStep(unreleased, result) : result;
}

function writeWorkspaceObjectiveStep(
  store: Store,
  input: ObjectiveCoordination,
  step: ObjectiveStep,
  current: () => boolean,
  publication: WorkPublication,
  captureEndPublication?: (publication: ObjectiveControlPublication) => void,
): ObjectiveStepOutcome {
  const { workspaceId, objectiveId } = input;
  const unreleased: LockReference[] = [];
  let item: QueueItem | undefined;
  let attempted = false;
  let selected: WorkSelection;
  try {
    if (!current()) return blocked("storage_unavailable");
    const work = acquireWorkScopeLock(store, "objective", objectiveId);
    if (work.status !== "acquired")
      selected = acquisitionFailure(work, "work_contended");
    else {
      try {
        const check = () => current() && work.lock.assertLive();
        cancelUnpublishedWorkMember(store, objectiveId, check);
        const beforePublication = (event: QueueItem | "ended" | "running") => {
          attempted = true;
          if (typeof event === "string")
            captureEndPublication?.({
              workspaceId,
              first: { ...input.first },
              state: event,
              generation: work.lock.reference.generation,
              ...(event === "running" &&
                step.kind === "resume" &&
                !step.activeOnly && { outerWorkspaceLocks: true }),
            });
          else item = event;
        };
        selected =
          step.kind === "advance"
            ? selectWork(
                store,
                input,
                step.previous,
                check,
                publication,
                beforePublication,
              )
            : step.kind === "end"
              ? selectObjectiveEnd(
                  store,
                  input,
                  check,
                  publication,
                  beforePublication,
                )
              : selectObjectiveResume(
                  store,
                  input,
                  step.previous,
                  check,
                  publication,
                  beforePublication,
                  step.activeOnly,
                  step.expectedLaunchGeneration,
                  step.requester,
                );
      } finally {
        collectUnreleasedLock(work.lock, unreleased);
      }
    }
  } catch {
    selected = attempted
      ? unconfirmedStep(
          "publication_unconfirmed",
          publication.state,
          [],
          item && { ...item, workspaceId },
        )
      : blocked("storage_unavailable");
  }
  if (unreleased.length > 0) {
    const retained =
      selected.status === "done" && selected.value.kind === "selected"
        ? selected.value.item
        : item;
    return unconfirmedStep(
      "lock_unconfirmed",
      publication.state,
      [
        ...unreleased,
        ...(selected.status === "unconfirmed" ? selected.retained.locks : []),
      ],
      retained && { ...retained, workspaceId },
    );
  }
  if (selected.status !== "done") return selected;
  if (selected.value.kind !== "selected") return done(selected.value);
  const next = selected.value.item;
  const delivery = registerWaitingAttempt(
    store,
    workspaceId,
    next,
    "objective",
    current,
    {
      expected:
        step.kind === "resume" ? step.expectedLaunchGeneration : undefined,
    },
    undefined,
    publication,
  );
  if (delivery.status === "done" && delivery.value === "queued")
    return done({ kind: "queued", ...next });
  if (delivery.status === "done" && !attempted)
    return blocked("attempt_in_progress");
  return unconfirmedStep(
    delivery.status === "unconfirmed" ? delivery.reason : "queue_unconfirmed",
    publication.state,
    delivery.status === "unconfirmed" ? delivery.retained.locks : [],
    { ...next, workspaceId },
  );
}
