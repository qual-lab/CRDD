/**
 * Objectiveの定義と所属Taskの一括削除を扱う。
 * @responsibility Objectiveの定義を保持し、削除印のあるObjectiveの所属Taskを先に削除する。
 * @trace ARCH-000008
 * @boundary 対象の排他と認可は呼出し側が保持する。
 */
import fs from "node:fs";
import type {
  DefinitionWriteOutcome,
  MarkDefinitionUnconfirmed,
  ObjectiveCreation,
  ObserveDefinitionDecision,
  ObserveTaskDeletionRecovery,
  WorkDefinitionContent,
  WorkDefinitionPatch,
} from "../definition/types.ts";
import {
  definitionInUse,
  definitionUnavailable,
  deletionRecordStatus,
  referencesDefinition,
} from "../definition/write.ts";
import { publish } from "../store/codec.ts";
import type { WorkRecordLocations } from "../store/observation.ts";
import { blocked, done } from "../store/outcome.ts";
import { isWorkTitle, snapshotStateRecord } from "../store/value.ts";
import { checkTaskDeletion } from "../task/crud.ts";
import { loadTask } from "../task/record.ts";
import type { ObjectiveDeletion } from "./deletion.ts";
import {
  captureWorkObjectiveDefinition,
  isObjectiveBusy,
  loadObjective,
} from "./record.ts";

const objectiveKeys = new Set(["kind", "title", "definition"]);

export const objectivePatchKeys = new Set([
  "purpose",
  "acceptanceCriteria",
  "milestoneId",
]);

export function deleteObjectiveAndTasks(
  store: WorkRecordLocations,
  observeRecovery: ObserveTaskDeletionRecovery,
  id: string,
  check: () => boolean,
  markUnconfirmed: MarkDefinitionUnconfirmed,
  decision: ObserveDefinitionDecision,
): DefinitionWriteOutcome<"deleted"> {
  const objectiveFile = store.objectiveFile(id);
  const objectiveStatus = deletionRecordStatus(objectiveFile);
  if (objectiveStatus === "unconfirmed") return definitionUnavailable;
  if (objectiveStatus === "missing") return done({ kind: "missing" });
  const { bytes, objective: definition } = loadObjective(
    objectiveFile,
    id,
    true,
  );
  const existing = definition.deleting;
  if (existing) markUnconfirmed("delete");
  const plan = observeObjectiveDefinitionDeletion(
    store,
    observeRecovery,
    definition,
    decision,
  );
  if (plan.status !== "ready") return plan;
  const { deletion, owned } = plan;
  if (!existing)
    publish(
      objectiveFile,
      bytes,
      { ...definition, deleting: deletion },
      check,
      () => markUnconfirmed("delete"),
    );
  for (const taskId of deletion.taskIds) {
    const target = owned.get(taskId);
    if (!target) {
      if (
        !existing ||
        deletionRecordStatus(store.taskFile(taskId)) !== "missing"
      )
        return definitionUnavailable;
      continue;
    }
    if (!check()) return definitionUnavailable;
    fs.unlinkSync(target.file);
  }
  const remainingNames = new Set(
    fs.readdirSync(store.tasks).map((name) => name.toLowerCase()),
  );
  if (
    !check() ||
    deletion.taskIds.some((taskId) => {
      const name = `${taskId.toLowerCase()}.json`;
      return remainingNames.has(name) || remainingNames.has(`${name}.pending`);
    })
  )
    return definitionUnavailable;
  try {
    fs.unlinkSync(objectiveFile);
  } catch {
    // 削除済みなのに完了通知だけ失った場合、元のロック内で不存在を確定する。
    // 存在や観測不能なら成功にはせず、回復記録へつなぐ。
  }
  if (!check() || deletionRecordStatus(objectiveFile) !== "missing")
    return definitionUnavailable;
  return done({ kind: "deleted", id });
}

/** Objectiveと所属Taskを削除できるか、正本を変更せずに確認する。 */
export function observeObjectiveDefinitionDeletion(
  store: WorkRecordLocations,
  observeRecovery: ObserveTaskDeletionRecovery,
  definition: ReturnType<typeof loadObjective>["objective"],
  decision: ObserveDefinitionDecision,
) {
  const { id, deleting: existing } = definition;
  if (isObjectiveBusy(definition.state)) return definitionInUse;
  const owned = new Map<
    string,
    ReturnType<typeof loadTask> & { file: string }
  >();
  referencesDefinition(store.tasks, (file, taskId) => {
    const loaded = loadTask(file, taskId, "include_deleting");
    if (loaded.task.objectiveId?.toLowerCase() === id.toLowerCase()) {
      if (loaded.task.objectiveId !== id)
        throw Error("work_membership_unconfirmed");
      owned.set(taskId, { ...loaded, file });
    }
    return false;
  });
  const taskIds = new Set(existing ? existing.taskIds : owned.keys());
  if (
    [...owned.keys()].some((taskId) => !taskIds.has(taskId)) ||
    definition.taskIds.some(
      (taskId) =>
        !taskIds.has(taskId) &&
        deletionRecordStatus(store.taskFile(taskId)) !== "missing",
    )
  )
    return definitionUnavailable;
  const foldedIds = new Set([...taskIds].map((taskId) => taskId.toLowerCase()));
  if (
    !existing &&
    referencesDefinition(store.objectives, (file, otherId) => {
      if (otherId === id) return false;
      const { objective } = loadObjective(file, otherId, true);
      return (
        objective.taskIds.some((member) =>
          foldedIds.has(member.toLowerCase()),
        ) ||
        objective.dependencies?.some(({ requires }) =>
          foldedIds.has(requires.toLowerCase()),
        ) === true
      );
    })
  )
    return definitionInUse;
  if (!existing) {
    let answer = decision("objective", id);
    if (answer !== "none")
      return answer === "open" ? definitionInUse : definitionUnavailable;
    for (const [taskId, { task }] of owned) {
      const refusal = checkTaskDeletion(store, observeRecovery, task);
      if (refusal) return refusal;
      answer = decision("task", taskId);
      if (answer !== "none")
        return answer === "open" ? definitionInUse : definitionUnavailable;
    }
  }
  const deletion: ObjectiveDeletion = existing ?? {
    taskIds: [...owned.keys()].sort(),
  };
  return { status: "ready", deletion, owned } as const;
}

export function captureObjectiveCreation(
  value: unknown,
): ObjectiveCreation | null {
  const objective = snapshotStateRecord(value, objectiveKeys);
  if (objective?.kind !== "objective" || !isWorkTitle(objective.title))
    return null;
  const definition = captureWorkObjectiveDefinition(objective.definition);
  return definition
    ? Object.freeze({
        kind: "objective",
        title: objective.title,
        definition,
      } as const)
    : null;
}

export function saveNewObjectiveDefinition(
  requested: ObjectiveCreation & Readonly<{ id: string }>,
  file: string,
  check: () => boolean,
  preserve: MarkDefinitionUnconfirmed,
): DefinitionWriteOutcome<"created"> {
  const { id, definition } = requested;
  const record = {
    id,
    title: requested.title,
    definition,
    taskIds: [],
    dependencies: [],
    state: "idle",
  };
  publish(file, null, record, check, () => preserve("create"));
  return done({ kind: "created", id });
}

export function updateObjectiveDefinition(
  file: string,
  id: string,
  patch: WorkDefinitionPatch,
  permitted: (value: WorkDefinitionContent) => boolean,
  check: () => boolean,
  preserve: MarkDefinitionUnconfirmed,
): DefinitionWriteOutcome<"updated"> {
  const invalid = blocked("invalid_input");
  const prohibited = blocked("definition_not_permitted");
  const { bytes, objective } = loadObjective(file, id);
  const refusal = rejectObjectiveDefinitionChange(
    objective,
    patch.definition !== undefined,
  );
  if (refusal) return refusal;
  const definition = patch.definition
    ? captureWorkObjectiveDefinition({
        ...objective.definition,
        ...patch.definition,
      })
    : objective.definition;
  const title = patch.title ?? objective.title;
  if (!definition) return invalid;
  if (!check()) return definitionUnavailable;
  if (
    !permitted({
      kind: "objective",
      id,
      title,
      definition,
      taskIds: objective.taskIds,
      dependencies: objective.dependencies ?? [],
    })
  )
    return prohibited;
  publish(file, bytes, { ...objective, title, definition }, check, () =>
    preserve("update"),
  );
  return done({ kind: "updated", id });
}

/** 調停が使用中の定義本文を守る。表示名の変更は妨げない。 */
export function rejectObjectiveDefinitionChange(
  objective: ReturnType<typeof loadObjective>["objective"],
  changesDefinition: boolean,
) {
  if (objective.deleting) return definitionUnavailable;
  return changesDefinition && isObjectiveBusy(objective.state)
    ? definitionInUse
    : null;
}
