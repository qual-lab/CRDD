/**
 * Taskの定義・所属・試行を正本の保存値として読む。
 * @responsibility Task本文の検査と所属先の削除状態を反映した読取りを行う。
 * @trace ARCH-000008
 * @boundary 定義更新や調停は行わず、所属Objectiveは記録の観測だけに使う。
 */
import path from "node:path";
import type { WorkAttempt } from "../attempt/types.ts";
import { isAttempt } from "../attempt/validation.ts";
import { loadObjective } from "../objective/record.ts";
import { absent, readWorkRecord } from "../store/codec.ts";
import {
  normalizeRepositoryRelativePath,
  isWorkUuid,
} from "../store/layout.ts";
import {
  captureStringList,
  isWorkDefinitionText,
  isWorkTitle,
  snapshotStateRecord,
} from "../store/value.ts";

type WorkTaskRecord = Readonly<{
  id: string;
  title: string;
  objectiveId: string | null;
  definition: WorkTaskDefinition;
  attempts: readonly WorkAttempt[];
}>;

export type WorkTaskDefinition = Readonly<{
  instruction: string;
  acceptanceCriteria: readonly string[];
  allowedPaths: readonly string[];
  readPaths: readonly string[];
}>;

const taskDefinitionKeys = new Set([
  "instruction",
  "acceptanceCriteria",
  "allowedPaths",
  "readPaths",
]);

const taskRecordKeys = new Set([
  "id",
  "title",
  "objectiveId",
  "definition",
  "attempts",
]);

export function captureWorkTaskDefinition(
  value: unknown,
): WorkTaskDefinition | null {
  const record = snapshotStateRecord(value, taskDefinitionKeys);
  if (!record || !isWorkDefinitionText(record.instruction)) return null;
  const acceptanceCriteria = captureStringList(
    record.acceptanceCriteria,
    isWorkDefinitionText,
  );
  const allowedPaths = captureStringList(
    record.allowedPaths,
    isRelativeDefinitionPath,
  );
  const readPaths = captureStringList(
    record.readPaths,
    isRelativeDefinitionPath,
  );
  if (!acceptanceCriteria?.length || !allowedPaths?.length || !readPaths)
    return null;
  return Object.freeze({
    instruction: record.instruction,
    acceptanceCriteria,
    allowedPaths,
    readPaths,
  });
}

export function loadTask(
  file: string,
  id: string,
  includeDeleting = false,
  captureIdentity?: (identity: string) => void,
) {
  const { bytes, value } = readWorkRecord(file, 1n, captureIdentity);
  const record = snapshotStateRecord(value, taskRecordKeys);
  const definition = record && captureWorkTaskDefinition(record.definition);
  if (
    !record ||
    !isWorkUuid(id) ||
    record.id !== id ||
    !isWorkTitle(record.title) ||
    !definition ||
    !(record.objectiveId === null || isWorkUuid(record.objectiveId)) ||
    !Array.isArray(record.attempts) ||
    !record.attempts.every(isAttempt) ||
    new Set(record.attempts.map((attempt) => attempt.id)).size !==
      record.attempts.length ||
    record.attempts.filter((attempt) => attempt.state !== "terminal").length > 1
  )
    throw new Error("work_task_unconfirmed");
  const task: WorkTaskRecord = {
    id,
    title: record.title,
    objectiveId: record.objectiveId,
    definition,
    attempts: record.attempts,
  };
  if (!includeDeleting && taskOwnerIsDeleting(file, task.objectiveId))
    throw Error("work_objective_deletion_pending");
  return { bytes, task };
}

export function taskOwnerIsDeleting(
  taskFile: string,
  objectiveId: string | null,
) {
  if (objectiveId === null) return false;
  const owner = path.join(
    path.dirname(path.dirname(taskFile)),
    "objectives",
    `${objectiveId}.json`,
  );
  return (
    !absent(owner) &&
    loadObjective(owner, objectiveId, true).objective.deleting !== undefined
  );
}

/** 作業対象は保存用に正規化済みの相対パスだけを受け付ける。 */
function isRelativeDefinitionPath(item: string) {
  return (
    !/^[A-Za-z]:/u.test(item) && normalizeRepositoryRelativePath(item) === item
  );
}
