/**
 * Objective自身が所有する一括削除の印を検査する。
 * @trace ARCH-000008
 * @boundary 所有者の正本と短期排他を確認した利用側だけが書き込む。
 */
import { snapshotStateRecord } from "../record/values.ts";
import { isResourceId } from "../identity/validation.ts";
export type ObjectiveDeletion = Readonly<{
  taskIds: readonly string[];
}>;

const fields = new Set(["taskIds"]);

export function decodeObjectiveDeletion(value: unknown): ObjectiveDeletion {
  const record = snapshotStateRecord(value, fields);
  if (
    !record ||
    !Array.isArray(record.taskIds) ||
    !record.taskIds.every(isResourceId) ||
    new Set(record.taskIds.map((id) => id.toLowerCase())).size !==
      record.taskIds.length
  )
    throw Error("work_objective_deletion_unconfirmed");
  return { taskIds: record.taskIds };
}
