/**
 * 操作の履歴の一行と続きの位置を検査・変換する。
 * @responsibility 許可した項目と分類値だけを持つ行を符号化・復号し、不正な行を返さない。
 * @trace ARCH-000008
 * @boundary 値だけを扱い、ファイルや認可を扱わない。
 */
import { isWorkspaceId, isWorkUuid } from "../store/layout.ts";
import { isPlainRecord, isPrincipalId, isResourceId } from "../store/value.ts";
import {
  WORK_HISTORY_OPERATIONS,
  WORK_HISTORY_OUTCOMES,
  type WorkHistoryEntry,
  type WorkHistoryEvent,
  type WorkHistoryTarget,
} from "./types.ts";

const DAY_MS = 86_400_000;
const DAY_FILE = /^(\d{4}-\d{2}-\d{2})\.jsonl$/u;
const CURSOR = /^(\d{4}-\d{2}-\d{2})\.(0|[1-9]\d{0,14})$/u;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u;
const entryKeys = [
  "entryId",
  "occurredAt",
  "principalId",
  "operation",
  "outcome",
  "target",
] as const;
const targetChecks: Readonly<
  Record<keyof WorkHistoryTarget, (value: unknown) => boolean>
> = {
  repositoryId: isResourceId,
  objectiveId: isWorkUuid,
  taskId: isWorkUuid,
  attemptId: isWorkUuid,
  decisionId: isWorkUuid,
  workspaceId: isWorkspaceId,
  sourceWorkspaceId: isWorkspaceId,
};

/** 自身のデータ項目だけを読み、getterを評価しない。 */
function field(value: object, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && "value" in descriptor ? descriptor.value : undefined;
}

/** 一つでも対象IDを持ち、既知の項目と形式だけを含む対象を写す。 */
function readTarget(value: unknown): WorkHistoryTarget | null {
  if (!isPlainRecord(value)) return null;
  const keys = Object.keys(value);
  if (!keys.length) return null;
  const target: Record<string, string> = {};
  for (const key of keys) {
    const check = Object.hasOwn(targetChecks, key)
      ? targetChecks[key as keyof WorkHistoryTarget]
      : undefined;
    const id = field(value, key);
    if (!check?.(id)) return null;
    target[key] = id as string;
  }
  return Object.freeze(target);
}

/** 追記する操作を検査し、許可した値だけの写しを返す。 */
export function readWorkHistoryEvent(value: unknown): WorkHistoryEvent | null {
  if (!isPlainRecord(value)) return null;
  const keys = Object.keys(value);
  if (
    keys.length !== 3 ||
    !keys.every((key) => ["operation", "outcome", "target"].includes(key))
  )
    return null;
  const operation = field(value, "operation");
  const outcome = field(value, "outcome");
  const target = readTarget(field(value, "target"));
  if (
    !WORK_HISTORY_OPERATIONS.includes(
      operation as (typeof WORK_HISTORY_OPERATIONS)[number],
    ) ||
    !WORK_HISTORY_OUTCOMES.includes(
      outcome as (typeof WORK_HISTORY_OUTCOMES)[number],
    ) ||
    !target
  )
    return null;
  return Object.freeze({
    operation: operation as WorkHistoryEvent["operation"],
    outcome: outcome as WorkHistoryEvent["outcome"],
    target,
  });
}

/** 保存する一行（改行を含む）を作る。 */
export function encodeWorkHistoryEntry(entry: WorkHistoryEntry): string {
  return `${JSON.stringify({
    entryId: entry.entryId,
    occurredAt: entry.occurredAt,
    principalId: entry.principalId,
    operation: entry.operation,
    outcome: entry.outcome,
    target: entry.target,
  })}\n`;
}

/** 保存済みの一行を検査する。日ファイルの日付と時刻の日付が違う行も不正とする。 */
export function decodeWorkHistoryEntry(
  line: string,
  day: string,
): WorkHistoryEntry | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return null;
  }
  if (!isPlainRecord(value)) return null;
  const keys = Object.keys(value);
  if (
    keys.length !== entryKeys.length ||
    !entryKeys.every((key) => Object.hasOwn(value, key))
  )
    return null;
  const entryId = field(value, "entryId");
  const occurredAt = field(value, "occurredAt");
  const principalId = field(value, "principalId");
  const event = readWorkHistoryEvent({
    operation: field(value, "operation"),
    outcome: field(value, "outcome"),
    target: field(value, "target"),
  });
  if (
    !event ||
    !isWorkUuid(entryId) ||
    !isPrincipalId(principalId) ||
    typeof occurredAt !== "string" ||
    !ISO_UTC.test(occurredAt) ||
    Number.isNaN(Date.parse(occurredAt)) ||
    new Date(occurredAt).toISOString() !== occurredAt ||
    occurredAt.slice(0, 10) !== day
  )
    return null;
  return Object.freeze({ entryId, occurredAt, principalId, ...event });
}

/** 日付の文字列が実在するUTCの日付ならその0時のミリ秒を返す。 */
function dayStart(day: string): number | null {
  const time = Date.parse(`${day}T00:00:00.000Z`);
  return Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== day
    ? null
    : time;
}

/** 日ファイル名から日付を読む。形式違いはnull。 */
export function readHistoryFileDay(name: string): string | null {
  const day = DAY_FILE.exec(name)?.[1];
  return day !== undefined && dayStart(day) !== null ? day : null;
}

/** 時刻のUTC日付の日ファイル名。 */
export function historyFileName(time: number): string {
  return `${new Date(time).toISOString().slice(0, 10)}.jsonl`;
}

/** 保持日数を過ぎた日付か。今日を含めて直近の日数分の日付を保持する。 */
export function isHistoryDayExpired(
  day: string,
  now: number,
  retentionDays: number,
): boolean {
  const start = dayStart(day);
  const today = dayStart(new Date(now).toISOString().slice(0, 10));
  return (
    start !== null && today !== null && start <= today - retentionDays * DAY_MS
  );
}

/** 保持日数は正の安全な整数で、日付計算が有限であること。 */
export function isHistoryRetentionDays(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0 &&
    Number.isFinite(value * DAY_MS)
  );
}

/** 続きの位置を日付とbyte位置へ分ける。 */
export function readWorkHistoryCursor(
  value: string,
): Readonly<{ day: string; end: number }> | null {
  const matched = CURSOR.exec(value);
  if (
    !matched?.[1] ||
    matched[2] === undefined ||
    dayStart(matched[1]) === null
  )
    return null;
  const end = Number(matched[2]);
  return Number.isSafeInteger(end) ? { day: matched[1], end } : null;
}

/** 日付とbyte位置から続きの位置を作る。 */
export function writeWorkHistoryCursor(day: string, end: number): string {
  return `${day}.${end}`;
}
