/**
 * Groupの単件参照とExecutionの完全一致検索を提供する。
 * @responsibility 検索条件・期間・ページを検査し、観測不能と正常な不存在を区別する。
 * @trace ARCH-000007
 * @boundary 認可・Store選択は上位。履歴・Lock・Directoryを作成又は変更しない。
 */
import { readRecords } from "../storage/store.ts";
import type {
  Execution,
  ExecutionGroup,
  ExecutionQuery,
  Page,
  ReadResult,
  StoreOptions,
} from "./types.ts";
import { assertId, instant, snapshot } from "./validation.ts";

/** 検索条件だけを固定し、未知キーや期間・ページ境界を拒否する。 */
function inspectQuery(input: ExecutionQuery) {
  const q = snapshot(input);
  const allowed = [
    "application",
    "operation",
    "role",
    "workType",
    "metadata",
    "status",
    "period",
    "limit",
    "cursor",
    "groupId",
    "provider",
    "model",
    "reasoningEffort",
  ];
  if (
    !q ||
    typeof q !== "object" ||
    Array.isArray(q) ||
    Object.keys(q).some((k) => !allowed.includes(k))
  )
    throw Error("query_invalid");
  for (const [k, v] of Object.entries(q)) {
    if (["limit", "metadata", "period"].includes(k)) continue;
    if (typeof v !== "string" || !v.length) throw Error("query_invalid");
  }
  const statuses = [
    "open",
    "completed",
    "failed",
    "blocked",
    "cancelled",
    "unknown",
  ];
  if (q.status !== undefined && !statuses.includes(q.status))
    throw Error("query_status_invalid");
  if (
    q.metadata !== undefined &&
    (!q.metadata ||
      typeof q.metadata !== "object" ||
      Array.isArray(q.metadata) ||
      Object.values(q.metadata).some(
        (v) =>
          v !== null && !["string", "number", "boolean"].includes(typeof v),
      ))
  )
    throw Error("query_metadata_invalid");
  if (q.period !== undefined) {
    if (
      !q.period ||
      typeof q.period !== "object" ||
      Array.isArray(q.period) ||
      Object.keys(q.period).sort().join(",") !== "fromInclusive,toExclusive" ||
      instant(q.period.fromInclusive) >= instant(q.period.toExclusive)
    )
      throw Error("query_period_invalid");
  }
  if (q.limit !== undefined && (!Number.isSafeInteger(q.limit) || q.limit < 1))
    throw Error("query_page_invalid");
  if (q.cursor !== undefined) decodeCursor(q.cursor);
  return q;
}
type Position = readonly [startedAt: string, id: string];
/** 位置を不透明な文字列へ符号化する。認可やSnapshotの意味は持たない。 */
function encodeCursor(position: Position): string {
  return Buffer.from(JSON.stringify(position), "utf8").toString("base64url");
}
/** 前頁の位置を復元する。形式・時刻・IDの不正は拒否し、先頭からの読直しへ丸めない。 */
function decodeCursor(cursor: string): Position {
  try {
    if (!/^[A-Za-z0-9_-]{1,1024}$/u.test(cursor)) throw Error();
    const value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (
      !Array.isArray(value) ||
      value.length !== 2 ||
      typeof value[0] !== "string" ||
      typeof value[1] !== "string"
    )
      throw Error();
    instant(value[0]);
    assertId(value[1]);
    return [value[0], value[1]];
  } catch {
    throw Error("query_cursor_invalid");
  }
}
/** 新しい順（開始時刻の降順、同時刻はIDの降順）で比較する。 */
function compareNewest(a: Position, b: Position): number {
  return (
    Date.parse(b[0]) - Date.parse(a[0]) ||
    (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : 0)
  );
}
/** cursorより後ろ（古い側）だけを残し、limit件と続きの位置を返す。 */
function paginate<T>(
  sorted: readonly T[],
  position: (value: T) => Position,
  limit: number,
  cursor: string | undefined,
): Readonly<{ page: readonly T[]; nextCursor: string | null }> {
  const after =
    cursor === undefined
      ? sorted
      : sorted.filter(
          (v) => compareNewest(position(v), decodeCursor(cursor)) > 0,
        );
  const page = after.slice(0, limit);
  const last = page.at(-1);
  return {
    page,
    nextCursor:
      after.length > page.length && last !== undefined
        ? encodeCursor(position(last))
        : null,
  };
}
function matches(value: Execution, query: ExecutionQuery): boolean {
  for (const k of ["application", "operation", "role", "workType"] as const)
    if (query[k] !== undefined && value[k] !== query[k]) return false;
  if (
    query.metadata &&
    Object.entries(query.metadata).some(([k, v]) => value.metadata?.[k] !== v)
  )
    return false;
  if (
    query.period &&
    (Date.parse(value.startedAt) < Date.parse(query.period.fromInclusive) ||
      Date.parse(value.startedAt) >= Date.parse(query.period.toExclusive))
  )
    return false;
  const status =
    value.state === "open" ? "open" : value.completion?.outcome.status;
  if (query.status !== undefined && status !== query.status) return false;
  if (query.groupId !== undefined && value.groupId !== query.groupId)
    return false;
  for (const k of ["provider", "model", "reasoningEffort"] as const)
    if (
      query[k] !== undefined &&
      (value.configuration?.[k]?.state !== "observed" ||
        value.configuration[k].value !== query[k])
    )
      return false;
  return true;
}
/** 集計はページに切る前の同じ検索結果を利用する。 */
export function selectExecutions(
  store: StoreOptions,
  query: ExecutionQuery,
): ReadResult<readonly Execution[]> {
  try {
    const q = inspectQuery(query),
      read = readRecords(store);
    if (read.status !== "completed") return read;
    return {
      status: "completed",
      value: read.value.executions
        .filter((v) => matches(v, q))
        .sort((a, b) =>
          compareNewest(
            [a.startedAt, a.executionId],
            [b.startedAt, b.executionId],
          ),
        ),
    };
  } catch {
    return { status: "blocked", reason: "query_invalid" };
  }
}
/**
 * 検索母集合の件数と、新しい順の一頁を返す。続きがあればnextCursorを返し、黙って切り捨てない。
 * 入力不正やStore不明を正常空集合へ変換しない。
 */
export function listExecutions(
  store: StoreOptions,
  query: ExecutionQuery = {},
): ReadResult<Page<"executions", Execution>> {
  try {
    const q = inspectQuery(query),
      found = selectExecutions(store, q);
    if (found.status !== "completed") return found;
    const { page, nextCursor } = paginate(
      found.value,
      (e) => [e.startedAt, e.executionId],
      q.limit ?? 100,
      q.cursor,
    );
    return {
      status: "completed",
      value: { executions: page, total: found.value.length, nextCursor },
    };
  } catch {
    return { status: "blocked", reason: "query_invalid" };
  }
}
/** 指定IDのGroupを読む。正常な不存在はnull、観測不能はblockedとし、子から補完しない。 */
export function getGroup(
  store: StoreOptions,
  id: string,
): ReadResult<ExecutionGroup | null> {
  try {
    assertId(id);
    const r = readRecords(store);
    return r.status === "completed"
      ? {
          status: "completed",
          value: r.value.groups.find((g) => g.groupId === id) ?? null,
        }
      : r;
  } catch {
    return { status: "blocked", reason: "group_id_invalid" };
  }
}
