/**
 * Objectiveの定義・Graphと現在の調停状態を正本から読む。
 * @responsibility Objectiveに所有される本文・依存・削除印・調停状態の保存契約を検査する。
 * @trace ARCH-000008
 * @boundary Taskの読取りや定義・調停の更新は行わない。
 */
import { readWorkRecord } from "../store/codec.ts";
import { isWorkspaceId, isWorkUuid } from "../store/layout.ts";
import {
  captureStringList,
  isRecord,
  isResourceId,
  isWorkDefinitionText,
  isWorkTitle,
  snapshotStateRecord,
} from "../store/value.ts";
import { isQueueItem, type QueueItem } from "../workspace/identity.ts";
import { decodeObjectiveDeletion, type ObjectiveDeletion } from "./deletion.ts";
import { captureWorkGraph, type WorkGraph } from "./graph.ts";

export type WorkObjectiveDefinition = Readonly<{
  milestoneId?: string;
  purpose: string;
  acceptanceCriteria: readonly string[];
}>;

export type ObjectiveCoordination = Readonly<{
  objectiveId: string;
  workspaceId: string;
  first: QueueItem;
}>;

export type WorkObjectiveRecord = Readonly<{
  id: string;
  title: string;
  definition: WorkObjectiveDefinition;
  deleting?: ObjectiveDeletion;
}> &
  WorkGraph &
  (
    | Readonly<{ state: "idle" }>
    | Readonly<{
        state: "waiting" | "running" | "paused" | "ended";
        workspaceId: string;
        first: QueueItem;
      }>
  );

const objectiveDefinitionKeys = new Set(["purpose", "acceptanceCriteria"]);

const objectiveDefinitionWithMilestoneKeys = new Set([
  ...objectiveDefinitionKeys,
  "milestoneId",
]);

function isWorkMilestoneId(value: unknown): value is string {
  return isResourceId(value) && value !== "current" && value !== "none";
}

export function isWorkMilestoneFilter(value: unknown): boolean {
  return value === undefined || value === "none" || isWorkMilestoneId(value);
}

export function matchesWorkMilestone(
  filter: string | undefined,
  milestoneId: string | undefined,
): boolean {
  return (
    filter === undefined ||
    (filter === "none" ? milestoneId === undefined : milestoneId === filter)
  );
}

export function captureWorkObjectiveDefinition(
  value: unknown,
): WorkObjectiveDefinition | null {
  const record =
    snapshotStateRecord(value, objectiveDefinitionWithMilestoneKeys) ??
    snapshotStateRecord(value, objectiveDefinitionKeys);
  if (!record || !isWorkDefinitionText(record.purpose)) return null;
  const milestoneId = "milestoneId" in record ? record.milestoneId : null;
  if (milestoneId !== null && !isWorkMilestoneId(milestoneId)) return null;
  const acceptanceCriteria = captureStringList(
    record.acceptanceCriteria,
    isWorkDefinitionText,
  );
  if (!acceptanceCriteria?.length) return null;
  return Object.freeze({
    purpose: record.purpose,
    acceptanceCriteria,
    ...(milestoneId !== null && { milestoneId }),
  });
}

export function loadObjective(
  file: string,
  id: string,
  includeDeleting = false,
) {
  const { bytes, value } = readWorkRecord(file);
  const definition =
    isRecord(value) && captureWorkObjectiveDefinition(value.definition);
  if (
    !isRecord(value) ||
    !isWorkUuid(id) ||
    value.id !== id ||
    !isWorkTitle(value.title) ||
    !definition ||
    !Array.isArray(value.taskIds)
  )
    throw new Error("work_objective_unconfirmed");
  const { dependencies } = value;
  const deleting = Object.hasOwn(value, "deleting")
    ? decodeObjectiveDeletion(value.deleting)
    : undefined;
  if (
    deleting &&
    (!includeDeleting || (value.state !== "idle" && value.state !== "ended"))
  )
    throw Error("work_objective_deletion_pending");
  const graph = captureWorkGraph(
    value.taskIds,
    dependencies === undefined ? [] : dependencies,
  );
  if (!graph) throw new Error("work_graph_unconfirmed");
  const fields = {
    ...value,
    id,
    title: value.title,
    definition,
    taskIds: graph.taskIds,
    ...(dependencies !== undefined && { dependencies: graph.dependencies }),
    ...(deleting && { deleting }),
  };
  if (value.state === "idle") {
    const objective: WorkObjectiveRecord = { ...fields, state: value.state };
    return { bytes, objective };
  }
  if (
    (value.state !== "waiting" &&
      value.state !== "running" &&
      value.state !== "paused" &&
      value.state !== "ended") ||
    !isWorkspaceId(value.workspaceId) ||
    !isQueueItem(value.first) ||
    (value.state !== "ended" && !fields.taskIds.includes(value.first.taskId))
  )
    throw new Error("work_objective_unconfirmed");
  const objective: WorkObjectiveRecord = {
    ...fields,
    state: value.state,
    workspaceId: value.workspaceId,
    first: value.first,
  };
  return { bytes, objective };
}

/** 調停が所有している定義は通常の編集・削除ができない。 */
export function isObjectiveBusy(state: WorkObjectiveRecord["state"]) {
  return state !== "idle" && state !== "ended";
}
