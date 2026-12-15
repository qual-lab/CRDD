/**
 * Taskの定義を照会し、所属索引との整合を保って書き換える。
 * @responsibility Taskの作成・更新・削除と、所属Objectiveの索引を書き換える順序を保持する。
 * @trace ARCH-000008
 * @boundary 呼出し側で照合済みのロックの下で、Taskの保存・削除を行う。
 */
import fs from "node:fs";
import type {
  DefinitionWriteOutcome,
  MarkDefinitionUnconfirmed,
  ObserveDefinitionDecision,
  ObserveTaskDeletionRecovery,
  TaskCreation,
  WorkDefinitionContent,
  WorkDefinitionPatch,
} from "../definition/types.ts";
import {
  definitionInUse,
  definitionUnavailable,
  deletionRecordStatus,
  existingRecordStatus,
  physicalRecordStatus,
  referencesDefinition,
} from "../definition/write.ts";
import { captureWorkGraph, hasAcyclicWorkGraph } from "../objective/graph.ts";
import {
  describeMemberCreation,
  publishWorkMember,
} from "../objective/member-creation.ts";
import {
  isObjectiveBusy,
  isWorkMilestoneFilter,
  loadObjective,
  matchesWorkMilestone,
  rejectTaskStartInObjective,
} from "../objective/record.ts";
import {
  type MemberCreationDigests,
  observeAttemptDispatch,
} from "../recovery/work-write.ts";
import { withWorkRecordRead } from "../store/access.ts";
import {
  absent,
  finishMatchingWorkPublication,
  publish,
  sameWorkFile,
  workFileIdentity,
} from "../store/codec.ts";
import { isWorkUuid } from "../store/layout.ts";
import { observeWorkDefinitionRepository } from "../store/lock.ts";
import {
  observeWorkRecords,
  type WorkRecordLocations,
} from "../store/observation.ts";
import { blocked, done } from "../store/outcome.ts";
import { readWorkRecordPage } from "../store/records.ts";
import {
  isWorkTitle,
  snapshotPlainArray,
  snapshotStateRecord,
} from "../store/value.ts";
import {
  captureWorkTaskDefinition,
  findIncompleteTaskAttempt,
  loadTask,
} from "./record.ts";

const taskKeys = new Set(["kind", "title", "objectiveId", "definition"]);

const taskKeysWithDependencies = new Set([...taskKeys, "requires"]);

export const taskPatchKeys = new Set([
  "instruction",
  "acceptanceCriteria",
  "allowedPaths",
  "readPaths",
]);

export type WorkTaskPage = Readonly<{
  tasks: readonly Readonly<{
    taskId: string;
    title: string;
    objectiveId: string | null;
  }>[];
  continuation: string | null;
}>;

/** Taskの選択に必要なIDと所属だけを返し、定義本文と試行は公開しない。 @trace ARCH-000008 */
export function listAuthorizedWorkTasks(
  access: unknown,
  {
    limit,
    cursor,
    milestoneId,
  }: Readonly<{ limit: number; cursor?: string; milestoneId?: string }>,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    !isWorkMilestoneFilter(milestoneId) ||
    (cursor !== undefined && !isWorkUuid(cursor))
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  return withWorkRecordRead(authority, observeWorkRecords, (store) => {
    const objectiveMilestones = new Map<string, string | undefined>();
    const { rows: tasks, continuation } = readWorkRecordPage(
      store.tasks,
      limit,
      cursor,
      (file, id) => {
        const { task } = loadTask(file, id, "include_deleting");
        if (milestoneId !== undefined) {
          const owner = task.objectiveId;
          if (owner !== null && !objectiveMilestones.has(owner)) {
            const ownerFile = store.objectiveFile(owner);
            const missing = absent(ownerFile);
            const assigned = missing
              ? undefined
              : loadObjective(ownerFile, owner, true).objective.definition
                  .milestoneId;
            if (missing && !absent(ownerFile))
              throw Error("work_objective_unconfirmed");
            objectiveMilestones.set(owner, assigned);
          }
          if (
            !matchesWorkMilestone(
              milestoneId,
              owner === null ? undefined : objectiveMilestones.get(owner),
            )
          )
            return null;
        }
        return {
          taskId: task.id,
          title: task.title,
          objectiveId: task.objectiveId,
        };
      },
    );
    const value: WorkTaskPage = { tasks, continuation };
    return { status: "available", value } as const;
  });
}

/** Taskが既にない再送では、残っている所属索引だけを対象にする。 */
export function findIndexedTaskOwner(store: WorkRecordLocations, id: string) {
  let owner: string | null = null;
  const folded = id.toLowerCase();
  referencesDefinition(
    store.objectives,
    (file, candidate) => {
      const { objective } = loadObjective(file, candidate, true);
      const member = objective.taskIds.find(
        (entry) => entry.toLowerCase() === folded,
      );
      if (member !== undefined) {
        if (member !== id || owner !== null)
          throw Error("work_membership_unconfirmed");
        owner = candidate;
      }
      return false;
    },
    { committedOnly: true },
  );
  return owner;
}

type SavedTask = ReturnType<typeof loadTask>["task"];

export function checkTaskDeletion(
  store: WorkRecordLocations,
  observeRecovery: ObserveTaskDeletionRecovery,
  task: SavedTask,
) {
  if (findIncompleteTaskAttempt(task)) return definitionInUse;
  const dispatch = observeAttemptDispatch(store, task.attempts);
  if (dispatch !== "none")
    return dispatch === "open" ? definitionInUse : definitionUnavailable;
  const resources = observeRecovery(task.id, task.objectiveId, task.attempts);
  return resources === "none"
    ? null
    : resources === "open"
      ? definitionInUse
      : definitionUnavailable;
}

/** 選択先Workspaceに依存しない、Task側の新規試行の条件を確認する。 @trace ARCH-000008 */
export function canStartNewWorkAttempt(
  store: WorkRecordLocations,
  task: ReturnType<typeof loadTask>["task"],
): boolean {
  try {
    if (
      !absent(`${store.taskFile(task.id)}.pending`) ||
      findIncompleteTaskAttempt(task)
    )
      return false;
    if (task.objectiveId === null) return true;
    const file = store.objectiveFile(task.objectiveId);
    if (!absent(`${file}.pending`)) return false;
    const { objective } = loadObjective(file, task.objectiveId);
    return rejectTaskStartInObjective(objective, task.id) === null;
  } catch {
    return false;
  }
}

export function captureTaskCreation(value: unknown): TaskCreation | null {
  const task =
    snapshotStateRecord(value, taskKeysWithDependencies) ??
    snapshotStateRecord(value, taskKeys);
  if (
    task?.kind === "task" &&
    isWorkTitle(task.title) &&
    (task.objectiveId === null || isWorkUuid(task.objectiveId))
  ) {
    const definition = captureWorkTaskDefinition(task.definition);
    const requires = snapshotPlainArray(
      "requires" in task ? task.requires : [],
      Number.MAX_SAFE_INTEGER,
    );
    if (
      definition &&
      requires.status === "ok" &&
      requires.value.every(isWorkUuid) &&
      new Set(requires.value).size === requires.value.length &&
      (task.objectiveId !== null || requires.value.length === 0)
    )
      return Object.freeze({
        kind: "task",
        title: task.title,
        objectiveId: task.objectiveId,
        definition,
        requires: requires.value,
      } as const);
  }
  return null;
}

/** 親の索引を先に確定してからTask本文を登録する。 */
export function saveNewTaskDefinition(
  store: WorkRecordLocations,
  requested: TaskCreation & Readonly<{ id: string }>,
  file: string,
  check: () => boolean,
  preserve: MarkDefinitionUnconfirmed,
  recordMemberCreation: (digests: MemberCreationDigests) => void,
): DefinitionWriteOutcome<"created"> {
  const { id, definition } = requested;
  const membershipUnconfirmed = blocked("membership_unconfirmed");
  const otherOwnerReserves = (
    objective: ReturnType<typeof loadObjective>["objective"],
  ) =>
    objective.id !== requested.objectiveId &&
    objective.taskIds.some(
      (taskId) => taskId.toLowerCase() === id.toLowerCase(),
    );
  // 削除はObjectiveへ先に印を保存し、最後にObjectiveを消す。Taskの不存在を
  // 観測した後なら、まだ中断中の元所有者の印を検査できる。通常のTask登録を
  // リポジトリ全体の参照ロックへ追加しない。
  if (
    referencesDefinition(
      store.objectives,
      (candidate, ownerId) => {
        const { objective } = loadObjective(candidate, ownerId, true);
        return (
          (objective.deleting !== undefined &&
            (ownerId.toLowerCase() === requested.objectiveId?.toLowerCase() ||
              objective.deleting.taskIds.some(
                (taskId) => taskId.toLowerCase() === id.toLowerCase(),
              ))) ||
          otherOwnerReserves(objective)
        );
      },
      {
        committedOnly: true,
        matchPending: (candidate, ownerId) => {
          if (ownerId === requested.objectiveId) return false;
          try {
            return otherOwnerReserves(
              loadObjective(candidate, ownerId, true).objective,
            );
          } catch (error) {
            // 未完成のJSONはそのまま確定できない。観測そのものの失敗とは区別する。
            if (error instanceof SyntaxError) return false;
            if (
              error instanceof Error &&
              "code" in error &&
              error.code === "ENOENT" &&
              absent(candidate)
            ) {
              const settled = store.objectiveFile(ownerId);
              return (
                !absent(settled) &&
                otherOwnerReserves(
                  loadObjective(settled, ownerId, true).objective,
                )
              );
            }
            throw error;
          }
        },
      },
    )
  )
    return definitionInUse;
  const task = {
    id,
    title: requested.title,
    objectiveId: requested.objectiveId,
    definition,
    attempts: [],
  };
  if (task.objectiveId !== null) {
    const ownerFile = store.objectiveFile(task.objectiveId);
    const ownerStatus = physicalRecordStatus(ownerFile);
    if (ownerStatus !== "present") return membershipUnconfirmed;
    if (absent(ownerFile)) return preserve();
    const owner = loadObjective(ownerFile, task.objectiveId, true);
    if (owner.objective.deleting || isObjectiveBusy(owner.objective.state))
      return definitionInUse;
    if (owner.objective.taskIds.some((taskId) => taskId.toLowerCase() === id))
      return membershipUnconfirmed;
    for (const dependency of requested.requires) {
      const dependencyFile = store.taskFile(dependency);
      if (existingRecordStatus(dependencyFile) !== "present")
        return membershipUnconfirmed;
      loadTask(dependencyFile, dependency, store);
    }
    const graph = captureWorkGraph(
      [...owner.objective.taskIds, id],
      [
        ...(owner.objective.dependencies ?? []),
        ...requested.requires.map((requires) => ({ taskId: id, requires })),
      ],
    );
    if (!graph || !hasAcyclicWorkGraph(graph)) return membershipUnconfirmed;
    const next = { ...owner.objective, ...graph };
    recordMemberCreation(describeMemberCreation(owner.bytes, next, task));
    publishWorkMember(store, owner.bytes, next, task, check);
    return done({ kind: "created", id });
  }
  publish(file, null, task, check, () => preserve("create"));
  return done({ kind: "created", id });
}

export function updateTaskDefinition(
  store: WorkRecordLocations,
  file: string,
  id: string,
  objectiveId: string | null,
  patch: WorkDefinitionPatch,
  permitted: (value: WorkDefinitionContent) => boolean,
  check: () => boolean,
  preserve: MarkDefinitionUnconfirmed,
): DefinitionWriteOutcome<"updated"> {
  const invalid = blocked("invalid_input");
  const prohibited = blocked("definition_not_permitted");
  const { bytes, task } = loadTask(file, id, store);
  const refusal = rejectTaskDefinitionChange(
    store,
    task,
    objectiveId,
    patch.definition !== undefined,
  );
  if (refusal) return refusal;
  const definition = patch.definition
    ? captureWorkTaskDefinition({ ...task.definition, ...patch.definition })
    : task.definition;
  const title = patch.title ?? task.title;
  if (!definition) return invalid;
  if (!check()) return definitionUnavailable;
  if (!permitted({ kind: "task", id, title, objectiveId, definition }))
    return prohibited;
  publish(file, bytes, { ...task, title, definition }, check, () =>
    preserve("update"),
  );
  return done({ kind: "updated", id });
}

/** Taskの現在の状態で、改名または定義本文の変更を拒否する理由を返す。 */
export function rejectTaskDefinitionChange(
  store: WorkRecordLocations,
  task: SavedTask,
  objectiveId: string | null,
  changesDefinition: boolean,
) {
  if (task.objectiveId !== objectiveId) return definitionUnavailable;
  if (changesDefinition && findIncompleteTaskAttempt(task))
    return definitionInUse;
  if (objectiveId !== null) {
    const ownerFile = store.objectiveFile(objectiveId);
    const owner = existingRecordStatus(ownerFile);
    if (owner === "pending") return definitionUnavailable;
    if (
      owner === "present" &&
      isObjectiveBusy(loadObjective(ownerFile, objectiveId).objective.state) &&
      changesDefinition
    )
      return definitionInUse;
  }
  return null;
}

/** Task本体を削除し、残る同じ所属索引だけを整理する。 */
export function deleteTaskAndMembership(
  store: WorkRecordLocations,
  observeRecovery: ObserveTaskDeletionRecovery,
  id: string,
  file: string,
  objectiveId: string | null,
  check: () => boolean,
  markUnconfirmed: MarkDefinitionUnconfirmed,
  decision: ObserveDefinitionDecision,
): DefinitionWriteOutcome<"deleted"> {
  const deletion = observeTaskDefinitionDeletion(
    store,
    observeRecovery,
    id,
    file,
    objectiveId,
    check,
    decision,
  );
  if (deletion.status !== "ready") return deletion;
  const { record, owner, ownerFile, member } = deletion;
  if (record) {
    markUnconfirmed("delete");
    fs.unlinkSync(file);
  }
  if (!check() || deletionRecordStatus(file) !== "missing")
    return definitionUnavailable;
  if (ownerFile && owner) {
    if (member !== undefined) {
      const next = {
        ...owner.objective,
        taskIds: owner.objective.taskIds.filter((entry) => entry !== id),
        ...(owner.objective.dependencies && {
          dependencies: owner.objective.dependencies.filter(
            ({ taskId }) => taskId !== id,
          ),
        }),
      };
      if (physicalRecordStatus(ownerFile) === "pending")
        finishMatchingWorkPublication(ownerFile, owner.bytes, next, check, () =>
          markUnconfirmed("delete"),
        );
      else
        publish(ownerFile, owner.bytes, next, check, () =>
          markUnconfirmed("delete"),
        );
    } else if (!record) return done({ kind: "missing" });
  }
  return done({ kind: "deleted", id });
}

/** 削除の前提だけを観測する。定義・所属索引・回復記録は書き込まない。 */
export function observeTaskDefinitionDeletion(
  store: WorkRecordLocations,
  observeRecovery: ObserveTaskDeletionRecovery,
  id: string,
  file: string,
  objectiveId: string | null,
  check: () => boolean,
  decision: ObserveDefinitionDecision,
) {
  const folded = id.toLowerCase();
  const status = deletionRecordStatus(file);
  if (status === "unconfirmed") return definitionUnavailable;
  if (status === "missing" && objectiveId === null)
    return done({ kind: "missing" } as const);
  const identity = status === "present" ? workFileIdentity(file) : null;
  const record =
    status === "present" ? loadTask(file, id, "include_deleting") : null;
  if (record && record.task.objectiveId !== objectiveId)
    return definitionUnavailable;
  const ownerFile =
    objectiveId === null ? null : store.objectiveFile(objectiveId);
  const owner =
    ownerFile && objectiveId !== null
      ? loadObjective(ownerFile, objectiveId, true)
      : null;
  const member = owner?.objective.taskIds.find(
    (entry) => entry.toLowerCase() === folded,
  );
  if (member !== undefined && member !== id) return definitionUnavailable;
  if (
    owner?.objective.deleting ||
    owner?.objective.state === "running" ||
    owner?.objective.state === "paused" ||
    (owner?.objective.state === "waiting" &&
      owner.objective.first.taskId === id)
  )
    return definitionInUse;
  if (ownerFile && record && deletionRecordStatus(ownerFile) !== "present")
    return definitionUnavailable;
  if (
    referencesDefinition(
      store.objectives,
      (candidate, candidateId) => {
        const objective =
          candidateId === objectiveId && owner
            ? owner.objective
            : loadObjective(candidate, candidateId, true).objective;
        return (
          (candidateId !== objectiveId &&
            objective.taskIds.some(
              (member) => member.toLowerCase() === folded,
            )) ||
          objective.dependencies?.some(
            ({ requires }) => requires.toLowerCase() === folded,
          ) === true
        );
      },
      { committedOnly: status === "missing" },
    )
  )
    return blocked("definition_referenced");
  if (record && identity) {
    const refusal = checkTaskDeletion(store, observeRecovery, record.task);
    if (refusal) return refusal;
    const answer = decision("task", id);
    if (answer === "open") return definitionInUse;
    if (
      answer !== "none" ||
      !check() ||
      deletionRecordStatus(file) !== "present" ||
      !sameWorkFile(file, identity, record.bytes)
    )
      return definitionUnavailable;
  }
  return { status: "ready", record, owner, ownerFile, member } as const;
}
