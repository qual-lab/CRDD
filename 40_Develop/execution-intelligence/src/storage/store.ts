/**
 * 明示Directory内のUTC日ごとJSONLへ記録を追記し、保持期限を過ぎた日Fileを削除する。
 * @responsibility 物理実体・JSONL形式、共通排他、追記の確認、日File単位の保持整理を所有する。
 * @trace ARCH-000018
 * @boundary 記録規則はrecord側に委ねる。日付FileとLock以外の項目（`.gitkeep`等）は無視し、処置しない。
 */
import fs from "node:fs";
import path from "node:path";
import { applyRecord, selectCarriedRecords } from "../record/operations.ts";
import type {
  Execution,
  ExecutionGroup,
  ReadResult,
  Records,
  StoreOptions,
  WriteResult,
} from "../record/types.ts";
import {
  assertId,
  assertRecordFields,
  requireRecordObject,
  snapshot,
  validateExecution,
  validateGroup,
  validRecordId,
} from "../record/validation.ts";
import { acquireHistoryLock } from "./lock.ts";

/**
 * 日付Fileの一行。各行はその時点の記録全体であり、同じIDの最新行（日File昇順・行順で最後）を現在値とする。
 * 開始行と完了行を別々の日Fileへ置けるため、日Fileの削除で完了済み記録の一部だけが残ることはない。
 */
type Row =
  | Readonly<{
      kind: "execution";
      value: Execution;
    }>
  | Readonly<{
      kind: "group";
      value: ExecutionGroup;
    }>;
const LOCK_NAME = "execution-intelligence.history.lock";
const DAY_FILE = /^(\d{4}-\d{2}-\d{2})\.jsonl$/u;
/**
 * 自分の命名規則に当たる名前（大文字小文字を問わず、日付の形で始まる・`.jsonl`を含む・Lock名で始まる）。
 * 正確なLock名と正しい日File以外でこれに当たるものは、壊れた記録として扱う。
 */
const OWNED_NAME =
  /^\d{4}-\d{2}-\d{2}|\.jsonl|^execution-intelligence\.history\.lock/iu;
const DAY_MS = 86_400_000;

/** 現在の記録集合と、各記録の最新行が置かれた日。 */
type StoreState = Readonly<{
  records: Records;
  latestDay: ReadonlyMap<string, string>;
}>;

/** UTC日付（YYYY-MM-DD）。 */
function utcDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}
function validDay(day: string): boolean {
  const t = Date.parse(`${day}T00:00:00.000Z`);
  return Number.isFinite(t) && utcDay(t) === day;
}
/** ENOENTだけを不存在にし、権限拒否・観測不能は例外として保存Ownerへ返す。 */
function exists(file: string): boolean {
  try {
    fs.lstatSync(file);
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw e;
  }
}
/**
 * 明示Storeの所在・非リンク実体と日Fileを確認し、日Fileを昇順で返す。
 * 命名規則に当たらない名前は無視し、当たるのに壊れた名前は止める。親の作成や未知残存の読取り・削除はしない。
 */
function directory(
  store: StoreOptions,
): Readonly<{ identity: fs.BigIntStats; days: readonly string[] }> {
  assertRecordFields(requireRecordObject(store), [
    "directory",
    "retentionDays",
  ]);
  if (
    !Number.isSafeInteger(store.retentionDays) ||
    store.retentionDays < 1 ||
    store.retentionDays > 36500 ||
    !path.isAbsolute(store.directory) ||
    path.resolve(store.directory) !== store.directory
  )
    throw Error("store_options_invalid");
  const s = fs.lstatSync(store.directory, { bigint: true });
  const same = (a: string, b: string) =>
    process.platform === "win32"
      ? a.toLowerCase() === b.toLowerCase()
      : a === b;
  if (
    !s.isDirectory() ||
    s.isSymbolicLink() ||
    !same(fs.realpathSync.native(store.directory), store.directory)
  )
    throw Error("store_directory_invalid");
  const days: string[] = [];
  for (const name of fs.readdirSync(store.directory)) {
    // 自分の命名規則（日File・Lock）に当たらない名前（`.gitkeep`等）は無関係として読まず触らない。
    if (name === LOCK_NAME || !OWNED_NAME.test(name)) continue;
    const day = DAY_FILE.exec(name)?.[1];
    // 日Fileの形に当たるのに日付・拡張子が正しくないものは、壊れた記録として止める。
    if (day === undefined || !validDay(day))
      throw Error("store_unknown_residual");
    days.push(day);
  }
  return { identity: s, days: days.sort() };
}
/** 取得時と同じDirectory実体であることを再確認し、変更・観測不能では後続処理を止める。 */
function sameDirectory(store: StoreOptions, original: fs.BigIntStats) {
  const now = directory(store).identity;
  if (now.dev !== original.dev || now.ino !== original.ino)
    throw Error("store_directory_changed");
}
/** 通常File・非リンク・単一リンクの実体だけを受ける。 */
function assertPlainFile(stat: fs.BigIntStats) {
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1n)
    throw Error("store_file_invalid");
}
/**
 * descriptorで読んだ時点の長さまでを読み、最後の改行までを出版済みの行として返す。
 * 改行で終わらない末尾は書込み中又は未確認の追記であり、記録として扱わない。
 * @failure 置換・短縮・非通常File・UTF-8不正は例外。並行削除はstore_observation_changed。
 * @postcondition 今回取得したdescriptorをfinallyで閉じる。
 */
function readDayFile(file: string): readonly string[] {
  let before: fs.BigIntStats;
  let fd: number;
  try {
    before = fs.lstatSync(file, { bigint: true });
    assertPlainFile(before);
    fd = fs.openSync(file, "r");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT")
      throw Error("store_observation_changed");
    throw error;
  }
  try {
    const opened = fs.fstatSync(fd, { bigint: true });
    assertPlainFile(opened);
    if (opened.dev !== before.dev || opened.ino !== before.ino)
      throw Error("store_file_changed");
    const bytes = Buffer.alloc(Number(opened.size));
    let offset = 0;
    while (offset < bytes.length) {
      const n = fs.readSync(fd, bytes, offset, bytes.length - offset, offset);
      if (!n) throw Error("store_file_changed");
      offset += n;
    }
    const published = bytes.lastIndexOf(0x0a) + 1;
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(
      bytes.subarray(0, published),
    );
    return decoded ? decoded.slice(0, -1).split("\n") : [];
  } finally {
    fs.closeSync(fd);
  }
}
/** 作成時の値（state・completion以外）を比較用に取り出す。 */
function createdPart(value: Execution | ExecutionGroup): string {
  const { state: _state, completion: _completion, ...created } = value;
  return JSON.stringify(snapshot(created));
}
/**
 * 日File群を昇順に読み、各IDの最新行を現在値とする。
 * 書式違い・破損行・閉じた記録の書換え・参照欠落はStore全体を拒否し、読み飛ばさない。
 */
function readState(store: StoreOptions, days: readonly string[]): StoreState {
  const latest = new Map<string, Row>();
  const latestDay = new Map<string, string>();
  for (const day of days) {
    for (const line of readDayFile(
      path.join(store.directory, `${day}.jsonl`),
    )) {
      const row = snapshot(JSON.parse(line)) as Row;
      assertRecordFields(requireRecordObject(row), ["kind", "value"]);
      let id: string;
      if (row.kind === "execution") {
        validateExecution(row.value);
        id = row.value.executionId;
      } else if (row.kind === "group") {
        validateGroup(row.value);
        id = row.value.groupId;
      } else throw Error("store_record_kind_invalid");
      const key = `${row.kind}:${id}`;
      const previous = latest.get(key);
      if (previous) {
        // 同じ値の再掲（保持のための繰越し）か、open→closedの一度の遷移だけを許す。
        const same =
          JSON.stringify(snapshot(previous.value)) ===
          JSON.stringify(snapshot(row.value));
        if (
          !same &&
          (previous.value.state !== "open" ||
            createdPart(previous.value) !== createdPart(row.value))
        )
          throw Error("store_identity_conflict");
      }
      latest.set(key, row);
      latestDay.set(key, day);
    }
  }
  const records: Records = { executions: [], groups: [] };
  for (const row of latest.values())
    if (row.kind === "execution") records.executions.push(row.value);
    else records.groups.push(row.value);
  const groups = new Set(records.groups.map((g) => g.groupId));
  if (records.executions.some((e) => e.groupId && !groups.has(e.groupId)))
    throw Error("store_group_reference_missing");
  return { records, latestDay };
}
function reasonOf(error: unknown, fallback: string): string {
  return error instanceof Error && /^[a-z][a-z0-9_]+$/u.test(error.message)
    ? error.message
    : fallback;
}
/**
 * Lockを取らずに日Fileを読む。読取り中に日Fileの集合が変わった場合だけ読み直す。
 * @failure 不存在の日Fileだけを空集合とする。破損・未知残存・観測不能はblocked。
 * @effect 日Fileの読取りだけ。記録の整理・再送・回復・旧Fileの読取りをしない。
 */
export function readRecords(input: StoreOptions): ReadResult<Records> {
  try {
    const store = snapshot(input);
    for (let attempt = 0; attempt < 3; attempt++) {
      const listed = directory(store);
      let state: StoreState;
      try {
        state = readState(store, listed.days);
      } catch (error) {
        if (reasonOf(error, "") === "store_observation_changed") continue;
        throw error;
      }
      const after = directory(store);
      if (
        after.identity.dev !== listed.identity.dev ||
        after.identity.ino !== listed.identity.ino
      )
        throw Error("store_directory_changed");
      if (after.days.join(",") === listed.days.join(","))
        return { status: "completed", value: state.records };
    }
    throw Error("store_observation_changed");
  } catch (error) {
    return {
      status: "blocked",
      reason: reasonOf(error, "store_observation_unknown"),
    };
  }
}
/** 出版前の拒否を構成する。未知IDを補完せず、後段で生じたEffect・残存はCallerが上書きする。 */
export function blockedWrite(recordId: string, reason: string): WriteResult {
  return {
    status: "blocked",
    reason,
    recordId: validRecordId(recordId) ? recordId : "",
    effectState: "no_effect",
    effectIssued: false,
    effectStateUnknown: false,
    cleanupConfirmed: true,
    retryAllowed: false,
    manualRecoveryRequired: false,
    residualArtifactIds: [],
    recoveryReference: null,
  };
}
/** 末尾の改行より後（未確認の追記の残り）の開始位置を、末尾から順に探して返す。 */
function publishedLength(fd: number, size: number): number {
  const chunk = Buffer.alloc(Math.min(size, 65_536));
  let end = size;
  while (end > 0) {
    const start = Math.max(0, end - chunk.length);
    const length = end - start;
    let read = 0;
    while (read < length) {
      const n = fs.readSync(fd, chunk, read, length - read, start + read);
      if (!n) throw Error("store_file_changed");
      read += n;
    }
    const index = chunk.subarray(0, length).lastIndexOf(0x0a);
    if (index >= 0) return start + index + 1;
    end = start;
  }
  return 0;
}

/**
 * 同じLock内で最新の記録集合へ記録規則を適用し、変化した記録だけを当日の日Fileへ追記する。
 * 保持期限を過ぎた日Fileは、未完了・未解決・unknownと参照中Groupを当日へ繰り越してから丸ごと削除する。
 * @effect wx Lock取得、日Fileの追記・fsync・読戻し、期限切れ日Fileの削除、Lockの解放。
 * @failure 追記前の拒否、追記の不明、保存済みだが解放不明を分け、同じIDと残存参照を返す。
 * @concurrency 遷移・Group参照・保持判定をLock外へ前倒ししない。全件の書き直しはしない。
 * @postcondition 自分のdescriptorとLockだけを終了する。自動再試行しない。
 */
export function writeRecord(
  input: StoreOptions,
  kind: Row["kind"],
  id: string,
  phase: "create" | "complete",
  value: unknown,
  completion?: unknown,
): WriteResult {
  let result = blockedWrite(id, "store_unavailable");
  let lock: ReturnType<typeof acquireHistoryLock> | null = null;
  let appendAttempted = false,
    descriptor: number | null = null;
  try {
    const perform = (): WriteResult => {
      assertId(id);
      const store = snapshot(input);
      const original = directory(store).identity;
      const data = snapshot(value);
      const terminal =
        completion === undefined ? undefined : snapshot(completion);
      // 旧Schema・破損をLock取得前にも検出する。
      const preflight = readRecords(store);
      if (preflight.status !== "completed")
        return blockedWrite(id, preflight.reason);
      lock = acquireHistoryLock(store.directory);
      if (lock.status !== "acquired")
        return {
          ...blockedWrite(id, lock.reason),
          cleanupConfirmed: lock.cleanupConfirmed,
          manualRecoveryRequired: !lock.cleanupConfirmed,
          recoveryReference: lock.cleanupConfirmed ? null : id,
          residualArtifactIds: lock.cleanupConfirmed ? [] : [LOCK_NAME],
        };
      const listed = directory(store);
      if (
        listed.identity.dev !== original.dev ||
        listed.identity.ino !== original.ino
      )
        throw Error("store_directory_changed");
      const state = readState(store, listed.days);
      const records = state.records;
      const unchanged = applyRecord(records, kind, id, phase, data, terminal);
      if (unchanged)
        return {
          ...blockedWrite(id, unchanged),
          status: "completed",
          effectState: "settled",
        };
      const now = Date.now();
      const last = listed.days.at(-1);
      // 時刻が戻っても既存の最新日Fileより前へは書かない。行の順序を記録の順序と一致させる。
      const target =
        last !== undefined && last > utcDay(now) ? last : utcDay(now);
      // 保持はEMの操作の履歴と同じく「今日を含めN日」。N日目より前の日Fileを期限切れとする。
      const cutoff = utcDay(now - (store.retentionDays - 1) * DAY_MS);
      const expired = new Set(
        listed.days.filter((day) => day < cutoff && day !== target),
      );
      const rows: Row[] = [
        ...selectCarriedRecords(records, state.latestDay, expired, kind, id),
        kind === "execution"
          ? {
              kind,
              value: records.executions.find((e) => e.executionId === id),
            }
          : { kind, value: records.groups.find((g) => g.groupId === id) },
      ].map((row) => {
        if (!row.value) throw Error("store_record_missing");
        return row as Row;
      });
      const expected = Buffer.from(
        rows.map((row) => `${JSON.stringify(snapshot(row))}\n`).join(""),
      );
      sameDirectory(store, original);
      if (!lock.lock.assertLive()) throw Error("store_lock_lost");
      const file = path.join(store.directory, `${target}.jsonl`);
      const existed = exists(file);
      const named = existed ? fs.lstatSync(file, { bigint: true }) : null;
      if (named) assertPlainFile(named);
      // 既存なら読書き、無ければ新規作成だけを許す。追記位置は明示し、append modeは使わない
      // （Windowsのappend modeでは未確認の末尾を切り詰められない）。
      descriptor = fs.openSync(file, named ? "r+" : "wx+", 0o600);
      const fd = descriptor;
      const opened = fs.fstatSync(fd, { bigint: true });
      assertPlainFile(opened);
      if (named && (opened.dev !== named.dev || opened.ino !== named.ino))
        throw Error("store_file_changed");
      // 以前の未確認の追記の残り（改行で終わらない末尾）は記録ではないため切り詰める。
      const start = publishedLength(fd, Number(opened.size));
      appendAttempted = true;
      if (start !== Number(opened.size)) fs.ftruncateSync(fd, start);
      let written = 0;
      while (written < expected.length)
        written += fs.writeSync(
          fd,
          expected,
          written,
          expected.length - written,
          start + written,
        );
      fs.fsyncSync(fd);
      const readback = Buffer.alloc(expected.length);
      let read = 0;
      while (read < readback.length) {
        const n = fs.readSync(
          fd,
          readback,
          read,
          readback.length - read,
          start + read,
        );
        if (!n) break;
        read += n;
      }
      const after = fs.fstatSync(fd, { bigint: true });
      if (
        !readback.equals(expected) ||
        Number(after.size) !== start + expected.length
      )
        throw Error("store_append_unconfirmed");
      descriptor = null;
      fs.closeSync(fd);
      const current = fs.lstatSync(file, { bigint: true });
      if (current.dev !== opened.dev || current.ino !== opened.ino)
        throw Error("store_append_unconfirmed");
      sameDirectory(store, original);
      // 繰越しを書き終えた後だけ期限切れの日Fileを削除する。失敗しても保存済みの記録は戻さない。
      let retentionConfirmed = true;
      for (const day of expired) {
        try {
          if (!lock.lock.assertLive()) throw Error("store_lock_lost");
          const expiredFile = path.join(store.directory, `${day}.jsonl`);
          assertPlainFile(fs.lstatSync(expiredFile, { bigint: true }));
          fs.unlinkSync(expiredFile);
        } catch {
          retentionConfirmed = false;
        }
      }
      result = {
        ...blockedWrite(
          id,
          retentionConfirmed
            ? "record_saved"
            : "record_saved_retention_unconfirmed",
        ),
        status: "completed",
        effectState: "settled",
        effectIssued: true,
      };
      return result;
    };
    result = perform();
  } catch (error) {
    result = {
      ...blockedWrite(id, reasonOf(error, "store_unavailable")),
      effectState: appendAttempted ? "unknown" : "no_effect",
      effectIssued: appendAttempted,
      effectStateUnknown: appendAttempted,
      recoveryReference: appendAttempted ? id : null,
      manualRecoveryRequired: appendAttempted,
    };
  } finally {
    let closed = true;
    if (descriptor !== null) {
      try {
        fs.closeSync(descriptor);
      } catch {
        closed = false;
      }
    }
    const finalLock = lock as ReturnType<typeof acquireHistoryLock> | null;
    const released =
      finalLock?.status !== "acquired" || finalLock.lock.release();
    if (!released || !closed)
      result = {
        ...result,
        status: "blocked",
        reason: "store_cleanup_unknown",
        cleanupConfirmed: false,
        manualRecoveryRequired: true,
        recoveryReference: id,
        residualArtifactIds: released ? [] : [LOCK_NAME],
      };
  }
  return result;
}
