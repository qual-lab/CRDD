/**
 * Objective Graphから次のTaskを選び、同じWorkspaceの調停を進める。
 * @responsibility 今回のAttemptだけを進捗とし、全Task完了時に論理所有権を解放する。
 * @trace ARCH-000008
 * @boundary 内部保存候補。達成の受入判断、Executor起動、技術回復は所有しない。
 */

import { randomUUID } from "node:crypto";
import type { Lock, LockReference } from "@qual-lab/crdd-lock";
import { isResourceId } from "../identity/validation.ts";
import { observeWorkDefinitionRepository } from "../storage/lock.ts";
import { absent, publish } from "./codec.ts";
import type { WorkDefinitionContent } from "./definition.ts";
import { findReadyWorkTask } from "./graph.ts";
import {
  type CaptureWorkAttemptProcess,
  type QueueItem,
  queueItemKey,
  sameWorkItem,
  type WorkAttemptProcess,
} from "./identity.ts";
import type { ObjectiveControlPublication } from "./lifecycle.ts";
import {
  acquireWorkScopeLock,
  finishWorkLock,
  isWorkLockContention,
} from "./lock.ts";
import {
  isWorkMilestoneFilter,
  isWorkspaceId,
  loadObjective,
  type loadTask,
  matchesWorkMilestone,
  type ObjectiveCoordination,
  observeWorkRecords,
  observeWorkStore,
  projectTerminalWorkReview,
  readIndexedWorkGraph,
  readWorkAttemptProcess,
  readWorkRecordPage,
  registerWaitingAttempt,
  retainWorkRecoveryReadLocks,
  usableRecordId,
  withWorkWorkspaceAdmission,
} from "./storage.ts";

type WorkRecords = ReturnType<typeof observeWorkRecords>;
type Store = ReturnType<typeof observeWorkStore>;
type Objective = ReturnType<typeof loadObjective>["objective"];
type TaskAttempt = ReturnType<typeof loadTask>["task"]["attempts"][number];

export type WorkObjectivePage = Readonly<{
  objectives: readonly (
    | Readonly<{
        objectiveId: string;
        coordinationState: Objective["state"];
        workspaceId: string | null;
        milestoneId?: string;
      }>
    | Readonly<{ objectiveId: string; deleting: true }>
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
    (cursor !== undefined && !usableRecordId(cursor))
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  const unavailable = {
    status: "blocked",
    reason: "storage_unavailable",
  } as const;
  try {
    const store = observeWorkRecords(authority.repositoryRoot);
    const current = () => authority.revalidate() && store.check();
    if (store.binding !== authority.repositoryBinding || !current())
      return unavailable;
    let canDiscoverDeletion: boolean | undefined;
    const { rows: objectives, continuation } = readWorkRecordPage<
      WorkObjectivePage["objectives"][number]
    >(store.objectives, limit, cursor, (file, id) => {
      const { objective } = loadObjective(file, id, true);
      if (!matchesWorkMilestone(milestoneId, objective.definition.milestoneId))
        return null;
      if (objective.deleting) {
        canDiscoverDeletion ??= mayDiscoverDeletion?.() === true;
        return canDiscoverDeletion
          ? {
              objectiveId: objective.id,
              deleting: true,
            }
          : null;
      }
      return {
        objectiveId: objective.id,
        coordinationState: objective.state,
        workspaceId: objective.state === "idle" ? null : objective.workspaceId,
        ...(objective.definition.milestoneId !== undefined && {
          milestoneId: objective.definition.milestoneId,
        }),
      };
    });
    if (!current()) return unavailable;
    if (
      objectives.some((entry) => "deleting" in entry) &&
      mayDiscoverDeletion?.() !== true
    )
      return { status: "blocked", reason: "not_authorized" } as const;
    const value: WorkObjectivePage = { objectives, continuation };
    return { status: "available", value } as const;
  } catch {
    return unavailable;
  }
}
type BlockReason =
  | "invalid_input"
  | "storage_unavailable"
  | "workspace_busy"
  | "work_contended"
  | "lock_contended"
  | "objective_inactive"
  | "objective_paused"
  | "stale_completion"
  | "attempt_not_retryable"
  | "attempt_in_progress"
  | "task_unsuccessful"
  | "dependencies_pending";
type Outcome =
  | Readonly<{ status: "queued" } & QueueItem>
  | Readonly<{ status: "ended" }>
  | Readonly<{ status: "continued" }>
  | Readonly<{ status: "blocked"; reason: BlockReason }>
  | Readonly<{
      status: "unconfirmed";
      reason:
        | "publication_unconfirmed"
        | "queue_unconfirmed"
        | "lock_unconfirmed";
      item?: QueueItem;
      references?: readonly LockReference[];
    }>;
type WorkSelection =
  | Exclude<Outcome, { status: "queued" }>
  | Readonly<{ status: "selected"; item: QueueItem }>;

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
    const active = loaded.task.attempts.find(
      (entry) => entry.state !== "terminal",
    );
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
      !successor.attempt.predecessor ||
      !sameWorkItem(successor.attempt.predecessor, {
        taskId: parent.taskId,
        attemptId: parent.attempt.id,
      }) ||
      (parent.taskId === successor.taskId
        ? !parent.attempt.launchGeneration || !wasUnsuccessful(parent.attempt)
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
  busy: "workspace_busy" | "work_contended",
): Extract<Outcome, { status: "blocked" | "unconfirmed" }> {
  if (isWorkLockContention(acquired))
    return { status: "blocked", reason: busy };
  return {
    status: "unconfirmed",
    reason: "lock_unconfirmed",
    ...(acquired.reference && { references: [acquired.reference] }),
  };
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
    return { status: "blocked", reason: "objective_inactive" };
  if (objective.state === "paused")
    return { status: "blocked", reason: "objective_paused" };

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
      attempt.state === "terminal"
    )
      previousVerified = true;
    if (!attempt) remaining.push(loaded);
    else if (attempt.state === "accepted") {
      if (accepted) throw new Error("multiple_accepted_attempts");
      accepted = { taskId, attemptId: attempt.id };
    } else if (attempt.state !== "terminal") stopped = "attempt_in_progress";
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
    return { status: "blocked", reason: "stale_completion" };
  if (stopped) return { status: "blocked", reason: stopped };
  if (objective.state === "ended") {
    if (accepted) throw new Error("objective_unconfirmed");
    return { status: "ended" };
  }
  if (accepted)
    return acceptedSuccessor
      ? { status: "selected", item: accepted }
      : { status: "blocked", reason: "stale_completion" };
  if (remaining.length === 0) {
    publish(file, bytes, { ...objective, state: "ended" }, check, () =>
      beforePublication("ended"),
    );
    return { status: "ended" };
  }

  const next = findReadyWorkTask(
    graph,
    remaining,
    ({ task }) => task.id,
    completed,
  );
  if (!next) return { status: "blocked", reason: "dependencies_pending" };
  return publishObjectiveAttempt(
    store,
    input,
    next,
    previous,
    check,
    beforePublication,
  );
}

/** 取得順を決めるための下見。操作時に実行枠とObjective排他の下で再照合する。 @trace ARCH-000008 */
export function readAuthorizedWorkObjectiveEndTarget(
  access: unknown,
  objectiveId: string,
) {
  const denied = { status: "blocked", reason: "not_authorized" } as const;
  const unavailable = {
    status: "blocked",
    reason: "storage_unavailable",
  } as const;
  const authority = observeWorkDefinitionRepository(access);
  if (!authority) return denied;
  if (!usableRecordId(objectiveId))
    return { status: "blocked", reason: "invalid_input" } as const;
  try {
    const store = observeWorkRecords(authority.repositoryRoot);
    if (store.binding !== authority.repositoryBinding || !store.check())
      return unavailable;
    if (!authority.revalidate()) return denied;
    const file = store.objectiveFile(objectiveId);
    if (!absent(`${file}.pending`)) return unavailable;
    const observed = absent(file)
      ? null
      : loadObjective(file, objectiveId).objective;
    if (!authority.revalidate()) return denied;
    if (!store.check() || !absent(`${file}.pending`)) return unavailable;
    if (!observed) return { status: "missing" } as const;
    const coordination: ObjectiveCoordination | null =
      observed.state === "idle"
        ? null
        : {
            objectiveId,
            workspaceId: observed.workspaceId,
            first: observed.first,
          };
    return { status: "available", value: { coordination } } as const;
  } catch {
    return unavailable;
  }
}

function publishObjectiveAttempt(
  store: Store,
  input: ObjectiveCoordination,
  next: ReturnType<typeof loadTask>,
  previous: QueueItem,
  check: () => boolean,
  beforePublication: (item: QueueItem) => void,
): WorkSelection {
  const item = { taskId: next.task.id, attemptId: randomUUID() };
  publish(
    store.taskFile(item.taskId),
    next.bytes,
    {
      ...next.task,
      attempts: [
        ...next.task.attempts,
        {
          id: item.attemptId,
          workspaceId: input.workspaceId,
          origin: "objective",
          coordination: input.first,
          predecessor: {
            taskId: previous.taskId,
            attemptId: previous.attemptId,
          },
          state: "accepted",
        },
      ],
    },
    check,
    () => beforePublication(item),
  );
  return { status: "selected", item };
}

export type WorkObjectiveProgress = Readonly<{
  objectiveId: string;
  coordinationState: Objective["state"];
  workspaceId: string | null;
  availableActions?: readonly ("pause" | "end" | "resume")[];
  tasks: readonly Readonly<{
    taskId: string;
    attempt:
      | Readonly<{
          attemptId: string;
          state: "accepted" | "dispatching" | "paused";
          availableActions?: readonly "cancel"[];
          executionObservation?: "interrupted";
        }>
      | (Readonly<{
          attemptId: string;
          state: "terminal";
          outcome: Exclude<TaskAttempt["outcome"], undefined>;
        }> &
          ReturnType<typeof projectTerminalWorkReview>)
      | null;
  }>[];
}>;

/** Queue・Git・達成判定を参照せず、同じ調停の保存断面を返す。 @trace ARCH-000008 */
export function readAuthorizedWorkObjectiveProgress(
  access: unknown,
  objectiveId: string,
  canOfferActions?: () => boolean,
  hasExecutionOwner = false,
  captureProcess?: CaptureWorkAttemptProcess,
) {
  let candidate: WorkAttemptProcess | undefined;
  const result = readAuthorizedObjectiveRecord(
    access,
    objectiveId,
    "objective-progress",
    (store, objective) =>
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
      ),
  );
  if (candidate && result.status === "available") captureProcess?.(candidate);
  return result;
}

/** 定義と調停の操作案内を同じ保存断面で取得する。 @trace ARCH-000008 */
export function readAuthorizedWorkObjectiveDetail(
  access: unknown,
  objectiveId: string,
  inspectDefinition: (value: WorkDefinitionContent) => boolean,
  canOfferActions: () => boolean,
  hasExecutionOwner = false,
) {
  const result = readAuthorizedObjectiveRecord(
    access,
    objectiveId,
    "objective-progress",
    (store, objective) => {
      const indexed = readIndexedWorkGraph(store, objective, "definition");
      const definition = Object.freeze({
        kind: "objective" as const,
        id: objective.id,
        definition: objective.definition,
        ...indexed.graph,
      });
      if (!inspectDefinition(definition)) return { permitted: false } as const;
      let progress: WorkObjectiveProgress | null = null;
      if (canOfferActions()) {
        try {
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
              indexed,
            );
        } catch {
          // 定義は照合済み。調停結果を確認できない場合は操作案内だけを控える。
        }
      }
      return { permitted: true, definition, progress } as const;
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
  project: (store: WorkRecords, objective: Objective) => T,
  definitionOnly = false,
) {
  const authority = observeWorkDefinitionRepository(access);
  const denied = { status: "blocked", reason: "not_authorized" } as const;
  const unavailable = {
    status: "blocked",
    reason: "storage_unavailable",
  } as const;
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
      retainWorkRecoveryReadLocks(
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
      const readable = () =>
        current() &&
        lock.assertLive() &&
        (definitionOnly || absent(`${file}.pending`));
      if (readable()) {
        const observed = absent(file)
          ? null
          : project(store, loadObjective(file, objectiveId).objective);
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
): WorkObjectiveProgress {
  const actions: ("pause" | "end" | "resume")[] = [];
  const base = {
    objectiveId: objective.id,
    coordinationState: objective.state,
    ...(canOfferActions && { availableActions: actions }),
  };
  if (objective.state === "idle")
    return {
      ...base,
      workspaceId: null,
      tasks: indexed.graph.taskIds.map((taskId) => ({ taskId, attempt: null })),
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
        if (!attempt) return { taskId: task.id, attempt: null };
        if (attempt.state !== "terminal" || !attempt.outcome)
          throw Error("attempt_unconfirmed");
        return {
          taskId: task.id,
          attempt: {
            attemptId: attempt.id,
            state: attempt.state,
            outcome: attempt.outcome,
            ...projectTerminalWorkReview(attempt),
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
      admitted.get(queueItemKey(objective.first))?.attempt.state !== "accepted")
  )
    throw new Error("objective_unconfirmed");
  const canControl = canOfferActions?.() === true;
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
    tasks: tasks.map(({ loaded: { task }, attempt }) => {
      if (!attempt) return { taskId: task.id, attempt: null };
      const detail = { attemptId: attempt.id, state: attempt.state };
      if (attempt.state !== "terminal")
        return {
          taskId: task.id,
          attempt: {
            ...detail,
            state: attempt.state,
            ...(canControl &&
              attempt.state === "paused" &&
              attempt.reviewWait && { availableActions: ["cancel"] as const }),
          },
        };
      if (!attempt.outcome) throw new Error("attempt_unconfirmed");
      return {
        taskId: task.id,
        attempt: {
          attemptId: attempt.id,
          state: "terminal",
          outcome: attempt.outcome,
          ...projectTerminalWorkReview(attempt),
        },
      };
    }),
  };
}

function classifyObjectiveResume(
  state: "running" | "paused",
  tail: TaskAttempt | undefined,
): "continue" | "retry" | null {
  if (
    !tail ||
    tail.reviewWait ||
    (tail.reviewResume && !tail.reviewResume.ready)
  )
    return null;
  if (wasUnsuccessful(tail)) return tail.launchGeneration ? "retry" : null;
  if (state === "running" && tail.state === "dispatching") return null;
  return "continue";
}

/** 調停と末尾を固定し、再開処置が排他内で照合する元の値を返す。 @trace ARCH-000008 */
export function readAuthorizedWorkObjectiveResumeTarget(
  access: unknown,
  objectiveId: string,
) {
  return readAuthorizedObjectiveRecord(
    access,
    objectiveId,
    "objective-continuation",
    (store, objective) => {
      if (objective.state !== "running" && objective.state !== "paused")
        return null;
      const { admitted, tail } = readCoordinatedTasks(store, objective);
      const previous = admitted.get(tail);
      if (!previous) throw Error("objective_unconfirmed");
      return {
        coordination: {
          objectiveId,
          workspaceId: objective.workspaceId,
          first: { ...objective.first },
        },
        previous: { taskId: previous.taskId, attemptId: previous.attempt.id },
        activeOnly:
          objective.state === "paused" &&
          previous.attempt.state === "dispatching",
      };
    },
  );
}

/** 同じ調停だけを続行し、末尾が失敗・取消なら試行を一つだけ保存する。 @trace ARCH-000008 */
export function resumeWorkObjective(
  root: string,
  input: ObjectiveCoordination,
  previous: QueueItem,
  revalidate: () => boolean,
  capturePublication: (publication: ObjectiveControlPublication) => void,
  activeOnly = false,
  expectedLaunchGeneration?: string,
): Outcome {
  if (
    expectedLaunchGeneration !== undefined &&
    (activeOnly || !isResourceId(expectedLaunchGeneration))
  )
    return { status: "blocked", reason: "invalid_input" };
  return changeWorkObjective(
    root,
    input,
    {
      kind: "resume",
      previous: { taskId: previous.taskId, attemptId: previous.attemptId },
      ...(activeOnly && { activeOnly: true }),
      ...(expectedLaunchGeneration !== undefined && {
        expectedLaunchGeneration,
      }),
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
  beforePublication: (event: QueueItem | "running") => void,
  activeOnly = false,
  expectedLaunchGeneration?: string,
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
    return { status: "blocked", reason: "objective_inactive" };
  const { tasks, admitted, tail } = readCoordinatedTasks(store, objective);
  if (queueItemKey(previous) !== tail)
    return { status: "blocked", reason: "attempt_not_retryable" };
  const tailAttempt = admitted.get(tail)?.attempt;
  if (
    tailAttempt?.reviewWait ||
    (tailAttempt?.reviewResume && !tailAttempt.reviewResume.ready)
  )
    return { status: "blocked", reason: "attempt_not_retryable" };
  if (expectedLaunchGeneration !== undefined) {
    if (
      objective.state !== "paused" ||
      tailAttempt?.state !== "paused" ||
      tailAttempt.launchGeneration !== expectedLaunchGeneration
    )
      return { status: "blocked", reason: "attempt_not_retryable" };
    const task = tasks.find(({ loaded }) => loaded.task.id === previous.taskId);
    if (!task || !check()) throw Error("objective_unconfirmed");
    // 同じ調停のTaskを待機へ戻してから調停を開く。途中で停止しても別試行は作らない。
    publish(
      store.taskFile(previous.taskId),
      task.loaded.bytes,
      {
        ...task.loaded.task,
        attempts: task.loaded.task.attempts.map((attempt) =>
          attempt === tailAttempt ? { ...attempt, state: "accepted" } : attempt,
        ),
      },
      check,
      () => beforePublication(previous),
    );
    publish(file, bytes, { ...objective, state: "running" }, check, () =>
      beforePublication("running"),
    );
    return { status: "selected", item: previous };
  }
  if (
    activeOnly &&
    (objective.state !== "paused" || tailAttempt?.state !== "dispatching")
  )
    return { status: "blocked", reason: "attempt_not_retryable" };
  const resume = classifyObjectiveResume(objective.state, tailAttempt);
  if (!resume) return { status: "blocked", reason: "attempt_not_retryable" };
  let result: WorkSelection = { status: "continued" };
  if (resume === "retry") {
    const task = tasks.find(({ loaded }) => loaded.task.id === previous.taskId);
    if (!task || !check()) throw Error("objective_unconfirmed");
    result = publishObjectiveAttempt(
      store,
      input,
      task.loaded,
      previous,
      check,
      beforePublication,
    );
  } else if (
    tailAttempt?.state === "accepted" &&
    tailAttempt.launchGeneration === undefined
  ) {
    // 先の受付がTask保存だけで止まった場合も、同じ試行を待機列へ搬送する。
    beforePublication(previous);
    result = { status: "selected", item: previous };
  }
  if (objective.state === "paused") {
    publish(file, bytes, { ...objective, state: "running" }, check, () =>
      beforePublication("running"),
    );
  }
  return result;
}

/** 前の物理実行枠が解放された後だけ、同じ調停を進める。 @trace ARCH-000008 */
export function advanceWorkObjective(
  root: string,
  input: ObjectiveCoordination,
  previous: WorkAttemptCompletion,
  revalidate: () => boolean,
  captureEndPublication?: (publication: ObjectiveControlPublication) => void,
): Outcome {
  if (!isResourceId(previous.launchGeneration))
    return { status: "blocked", reason: "invalid_input" };
  return changeWorkObjective(
    root,
    input,
    { kind: "advance", previous: { ...previous } },
    revalidate,
    captureEndPublication,
  );
}

/** 実行枠の不在と元の調停を確認し、未完了試行がなければ所有だけを解放する。 @trace ARCH-000008 */
export function endWorkObjective(
  root: string,
  input: ObjectiveCoordination,
  revalidate: () => boolean,
  captureEndPublication: (publication: ObjectiveControlPublication) => void,
): Outcome {
  return changeWorkObjective(
    root,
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
    return { status: "blocked", reason: "objective_inactive" };
  const { admitted } = readCoordinatedTasks(store, objective);
  if (!coordinatedAttemptsSettled(admitted))
    return { status: "blocked", reason: "attempt_in_progress" };
  if (objective.state !== "ended") {
    publish(file, bytes, { ...objective, state: "ended" }, check, () =>
      beforePublication("ended"),
    );
  }
  return { status: "ended" };
}

function coordinatedAttemptsSettled(
  admitted: ReadonlyMap<string, { attempt: TaskAttempt }>,
): boolean {
  for (const { attempt } of admitted.values()) {
    if (attempt.state !== "terminal") return false;
  }
  return true;
}

function changeWorkObjective(
  root: string,
  input: ObjectiveCoordination,
  step: ObjectiveStep,
  revalidate: () => boolean,
  captureEndPublication?: (publication: ObjectiveControlPublication) => void,
): Outcome {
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
    return { status: "blocked", reason: "invalid_input" };
  const coordination = { workspaceId, objectiveId, first: { ...first } };
  let store: Store;
  try {
    store = observeWorkStore(root, workspaceId);
    if (!revalidate())
      return { status: "blocked", reason: "storage_unavailable" };
  } catch {
    return { status: "blocked", reason: "storage_unavailable" };
  }
  if (step.kind === "resume" && step.activeOnly) {
    // 調停状態のみを変える。既に使用中のWorkspace実行枠は取り直さない。
    return writeWorkspaceObjectiveStep(
      store,
      coordination,
      step,
      () => revalidate() && store.check() && store.canUseRegistration(),
      captureEndPublication,
    );
  }
  const dispatch = acquireWorkScopeLock(store, "dispatch", workspaceId);
  if (dispatch.status !== "acquired")
    return acquisitionFailure(dispatch, "workspace_busy");
  const unreleased: LockReference[] = [];
  let result: Outcome;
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
          captureEndPublication,
        ),
    );
    if (guarded.status === "completed") result = guarded.value;
    else if (guarded.status === "blocked") result = guarded;
    else {
      const value = guarded.value;
      const references = [
        guarded.reference,
        ...(guarded.relatedReferences ?? []),
        ...(value?.status === "unconfirmed" ? (value.references ?? []) : []),
      ].filter((lock) => lock != null);
      const item =
        value?.status === "queued"
          ? { taskId: value.taskId, attemptId: value.attemptId }
          : value?.status === "unconfirmed"
            ? value.item
            : undefined;
      result = {
        status: "unconfirmed",
        reason: "lock_unconfirmed",
        ...(item && { item }),
        references,
      };
    }
  } finally {
    collectUnreleasedLock(dispatch.lock, unreleased);
  }
  if (!unreleased.length) return result;
  const item =
    result.status === "queued"
      ? { taskId: result.taskId, attemptId: result.attemptId }
      : result.status === "unconfirmed"
        ? result.item
        : undefined;
  return {
    status: "unconfirmed",
    reason: "lock_unconfirmed",
    ...(item && { item }),
    references: [
      ...unreleased,
      ...(result.status === "unconfirmed" ? (result.references ?? []) : []),
    ],
  };
}

function writeWorkspaceObjectiveStep(
  store: Store,
  input: ObjectiveCoordination,
  step: ObjectiveStep,
  current: () => boolean,
  captureEndPublication?: (publication: ObjectiveControlPublication) => void,
): Outcome {
  const { workspaceId, objectiveId } = input;
  const unreleased: LockReference[] = [];
  let item: QueueItem | undefined;
  let attempted = false;
  let selected: WorkSelection;
  try {
    if (!current()) return { status: "blocked", reason: "storage_unavailable" };
    const work = acquireWorkScopeLock(store, "objective", objectiveId);
    if (work.status !== "acquired")
      selected = acquisitionFailure(work, "work_contended");
    else {
      try {
        const check = () => current() && work.lock.assertLive();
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
            ? selectWork(store, input, step.previous, check, beforePublication)
            : step.kind === "end"
              ? selectObjectiveEnd(store, input, check, beforePublication)
              : selectObjectiveResume(
                  store,
                  input,
                  step.previous,
                  check,
                  beforePublication,
                  step.activeOnly,
                  step.expectedLaunchGeneration,
                );
      } finally {
        collectUnreleasedLock(work.lock, unreleased);
      }
    }
  } catch {
    selected = attempted
      ? {
          status: "unconfirmed",
          reason: "publication_unconfirmed",
          ...(item && { item }),
        }
      : { status: "blocked", reason: "storage_unavailable" };
  }
  if (unreleased.length > 0) {
    const retained = selected.status === "selected" ? selected.item : item;
    return {
      status: "unconfirmed",
      reason: "lock_unconfirmed",
      ...(retained && { item: retained }),
      references: [
        ...unreleased,
        ...(selected.status === "unconfirmed"
          ? (selected.references ?? [])
          : []),
      ],
    };
  }
  if (selected.status !== "selected") return selected;
  const delivery = registerWaitingAttempt(
    store,
    workspaceId,
    selected.item,
    "objective",
    current,
    {
      expected:
        step.kind === "resume" ? step.expectedLaunchGeneration : undefined,
    },
  );
  if (delivery.status === "queued")
    return { status: "queued", ...selected.item };
  if (delivery.status === "taken" && !attempted)
    return { status: "blocked", reason: "attempt_in_progress" };
  return {
    status: "unconfirmed",
    reason:
      delivery.status === "taken" || delivery.status === "queue_contended"
        ? "queue_unconfirmed"
        : delivery.status,
    item: selected.item,
    ...(delivery.reference && { references: [delivery.reference] }),
  };
}
