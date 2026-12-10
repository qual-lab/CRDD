/**
 * 定義の変更・削除の前提を、書込み処置と操作案内へ渡す。
 * @responsibility Task・Objectiveの観測結果から実行可能な定義操作だけを案内する。
 * @trace ARCH-000008
 * @boundary 読取りのみ。案内によって操作時の認可・排他・再確認を省かない。
 */
import { observeOpenWorkDecision } from "../decision/crud.ts";
import {
  observeObjectiveDefinitionDeletion,
  rejectObjectiveDefinitionChange,
} from "../objective/crud.ts";
import {
  loadObjective,
  type WorkObjectiveRecord,
} from "../objective/record.ts";
import { observeWorkAttemptResources } from "../recovery/docker-home.ts";
import {
  observeAttemptWriteRecovery,
  observeWorkMemberCreation,
} from "../recovery/work-write.ts";
import type { WorkRecordAuthority } from "../store/lock.ts";
import type { WorkRecordLocations } from "../store/observation.ts";
import {
  observeTaskDefinitionDeletion,
  canStartNewWorkAttempt,
  rejectTaskDefinitionChange,
} from "../task/crud.ts";
import type { WorkTaskRecord } from "../task/record.ts";
import type {
  ObserveDefinitionDecision,
  ObserveTaskDeletionRecovery,
  WorkDefinitionAction,
} from "./types.ts";
import { deletionRecordStatus, existingRecordStatus } from "./write.ts";

/** 定義の削除処置と事前の操作案内で、同じ参照と技術回復に照合する。 */
export function bindDefinitionDeletionObservations(
  authority: WorkRecordAuthority,
  store: WorkRecordLocations,
) {
  const recovery: ObserveTaskDeletionRecovery = (
    taskId,
    objectiveId,
    attempts,
  ) => {
    const write = observeAttemptWriteRecovery(
      authority,
      taskId,
      attempts,
      undefined,
      {
        objectiveId,
        isSiblingDeletionComplete: (siblingId) => {
          if (
            objectiveId === null ||
            deletionRecordStatus(store.taskFile(siblingId)) !== "missing"
          )
            return false;
          const owner = store.objectiveFile(objectiveId);
          if (deletionRecordStatus(owner) !== "present") return false;
          const { objective } = loadObjective(owner, objectiveId);
          return (
            !objective.taskIds.includes(siblingId) &&
            !objective.dependencies?.some(
              ({ taskId, requires }) =>
                taskId === siblingId || requires === siblingId,
            )
          );
        },
      },
    );
    return write === "none"
      ? observeWorkAttemptResources(
          authority.repositoryRoot,
          authority.repositoryBinding,
          taskId,
          attempts,
        )
      : write;
  };
  const decision: ObserveDefinitionDecision = (kind, id) =>
    observeOpenWorkDecision(authority.repositoryRoot, { kind, id });
  return { recovery, decision };
}

/** 観測不能は、他の操作が可能かどうかの判断と混同しない。 */
function isConfirmed(probe: () => boolean) {
  try {
    return probe();
  } catch {
    return false;
  }
}

export function readTaskDefinitionActions(
  authority: WorkRecordAuthority,
  store: WorkRecordLocations,
  task: WorkTaskRecord,
  check: () => boolean,
  hasExecutionOwner: boolean,
): (WorkDefinitionAction | "start")[] {
  const actions: (WorkDefinitionAction | "start")[] = [];
  const file = store.taskFile(task.id);
  if (
    !isConfirmed(
      () =>
        existingRecordStatus(file) === "present" &&
        (task.objectiveId === null ||
          observeWorkMemberCreation(store, task.objectiveId, check) === null),
    )
  )
    return actions;
  if (hasExecutionOwner && canStartNewWorkAttempt(store, task))
    actions.push("start");
  if (
    isConfirmed(
      () => !rejectTaskDefinitionChange(store, task, task.objectiveId, false),
    )
  ) {
    actions.push("rename");
    if (
      isConfirmed(
        () => !rejectTaskDefinitionChange(store, task, task.objectiveId, true),
      )
    )
      actions.push("update");
  }
  const observe = bindDefinitionDeletionObservations(authority, store);
  if (
    isConfirmed(
      () =>
        observeTaskDefinitionDeletion(
          store,
          observe.recovery,
          task.id,
          file,
          task.objectiveId,
          check,
          observe.decision,
        ).status === "ready",
    )
  )
    actions.push("delete");
  return check() ? actions : [];
}

export function readObjectiveDefinitionActions(
  authority: WorkRecordAuthority,
  store: WorkRecordLocations,
  objective: WorkObjectiveRecord,
  check: () => boolean,
): WorkDefinitionAction[] {
  const actions: WorkDefinitionAction[] = [];
  if (
    objective.deleting ||
    !isConfirmed(
      () =>
        existingRecordStatus(store.objectiveFile(objective.id)) === "present" &&
        observeWorkMemberCreation(store, objective.id, check) === null,
    )
  )
    return actions;
  if (!rejectObjectiveDefinitionChange(objective, false))
    actions.push("rename");
  if (!rejectObjectiveDefinitionChange(objective, true)) actions.push("update");
  const observe = bindDefinitionDeletionObservations(authority, store);
  if (
    isConfirmed(
      () =>
        observeObjectiveDefinitionDeletion(
          store,
          observe.recovery,
          objective,
          observe.decision,
        ).status === "ready",
    )
  )
    actions.push("delete");
  return check() ? actions : [];
}
