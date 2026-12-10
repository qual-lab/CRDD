/**
 * Objectiveの定義・Graphと現在の調停状態を正本から読む。
 * @responsibility Objectiveに所有される本文・依存・削除印・調停状態の保存契約を検査する。
 * @trace ARCH-000008
 * @boundary Taskの読取りや定義・調停の更新は行わない。
 */
import type { WorkRequester } from "../attempt/types.ts";
import { captureWorkRequester } from "../attempt/validation.ts";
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
  /** 直近に開始・再開した利用者。後続の試行は作成時にこの値を写す。 */
  requester?: WorkRequester;
}> &
  WorkGraph &
  (
    | Readonly<{
        state: "idle";
        /** 開始待ちの先頭が起動前に失敗して開始前へ戻った場合の、直前の開始対象。 */
        released?: Readonly<{ workspaceId: string; first: QueueItem }>;
      }>
    | Readonly<{
        state: "waiting" | "running" | "paused" | "ended";
        workspaceId: string;
        first: QueueItem;
        /** 一時停止の理由。開始者の失効で取り出し役が止めた場合だけ持ち、一時停止以外では保持しない。 */
        pauseReason?: WorkObjectivePauseReason;
      }>
  );

/** 取り出し役が一時停止にした理由。利用者の一時停止には付けない。 */
export type WorkObjectivePauseReason = "start_authorization_lapsed";

/** 一時停止から外れる記録から、一時停止の理由を除く。 */
export function withoutPauseReason<T extends object>(objective: T) {
  const { pauseReason: _pauseReason, ...rest } = objective as T & {
    pauseReason?: unknown;
  };
  return rest as Omit<T, "pauseReason">;
}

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
  if (
    Object.hasOwn(value, "requester") &&
    !captureWorkRequester(value.requester)
  )
    throw new Error("work_objective_unconfirmed");
  const graph = captureWorkGraph(
    value.taskIds,
    dependencies === undefined ? [] : dependencies,
  );
  if (!graph) throw new Error("work_graph_unconfirmed");
  const { pauseReason, ...stored } = value;
  if (
    pauseReason !== undefined &&
    (value.state !== "paused" || pauseReason !== "start_authorization_lapsed")
  )
    throw new Error("work_objective_unconfirmed");
  const fields = {
    ...stored,
    id,
    title: value.title,
    definition,
    taskIds: graph.taskIds,
    ...(dependencies !== undefined && { dependencies: graph.dependencies }),
    ...(deleting && { deleting }),
  };
  const { released } = value;
  if (value.state === "idle") {
    if (
      released !== undefined &&
      (!isRecord(released) ||
        Object.keys(released).sort().join(",") !== "first,workspaceId" ||
        !isWorkspaceId(released.workspaceId) ||
        !isQueueItem(released.first))
    )
      throw new Error("work_objective_unconfirmed");
    const objective: WorkObjectiveRecord = {
      ...fields,
      state: value.state,
      ...(released !== undefined && {
        released: {
          workspaceId: released.workspaceId as string,
          first: { ...(released.first as QueueItem) },
        },
      }),
    };
    return { bytes, objective };
  }
  if (released !== undefined) throw new Error("work_objective_unconfirmed");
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
    ...(pauseReason !== undefined && { pauseReason }),
  };
  return { bytes, objective };
}

/** 調停が所有している定義は通常の編集・削除ができない。 */
export function isObjectiveBusy(state: WorkObjectiveRecord["state"]) {
  return state !== "idle" && state !== "ended";
}

/** 所属Taskの単独開始に使う、作業領域を選ぶ前に確かめられる条件。 */
export function rejectTaskStartInObjective(
  objective: WorkObjectiveRecord,
  taskId: string,
) {
  if (!objective.taskIds.includes(taskId)) return "membership_changed" as const;
  return isObjectiveBusy(objective.state)
    ? ("objective_in_use" as const)
    : null;
}
