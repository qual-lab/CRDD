/**
 * 操作の履歴を日ごとのファイルへ追記し、新しい順に照会する。
 * @responsibility `.crdd/history/YYYY-MM-DD.jsonl` への追記・保持期限を過ぎた日の削除・照会を所有する。
 * @trace ARCH-000008
 * @boundary 履歴は操作の記録であり、再実行・回復・資源回収の許可や証明ではない。
 * @concurrency 追記と削除は共通ロックで排他する。照会はロックを取らず、確定した行だけを読む。
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  acquireLock,
  type Lock,
  observeLockGeneration,
} from "@qual-lab/crdd-lock";
import { executionStorageArea, executionStorageRoot } from "../store/layout.ts";
import {
  observeExecutionStorageRepository,
  observeWorkDefinitionRepository,
  type StorageRootInput,
} from "../store/lock.ts";
import { STORAGE_CONTENTION, waitForWorkTimer } from "../store/retry.ts";
import { isPrincipalId } from "../store/value.ts";
import type {
  WorkHistoryAppendResult,
  WorkHistoryEntry,
  WorkHistoryPage,
} from "./types.ts";
import {
  decodeWorkHistoryEntry,
  encodeWorkHistoryEntry,
  historyFileName,
  isHistoryDayExpired,
  isHistoryRetentionDays,
  readHistoryFileDay,
  readWorkHistoryCursor,
  readWorkHistoryEvent,
  writeWorkHistoryCursor,
} from "./validation.ts";

export const workHistoryLockName = "execution-model.history.lock";
const NEWLINE = 0x0a;

/** 実体のディレクトリで、リンクでなく正規パスと一致する場合だけtrue。 */
function isRealDirectory(directory: string): boolean {
  try {
    const stat = fs.lstatSync(directory);
    const real = fs.realpathSync.native(directory);
    // Windowsのパスは大文字小文字を区別しないため、EIの保存先確認と同じく小文字で比べる。
    const same =
      process.platform === "win32"
        ? real.toLowerCase() === directory.toLowerCase()
        : real === directory;
    return stat.isDirectory() && !stat.isSymbolicLink() && same;
  } catch {
    return false;
  }
}

/** 既存の実体ディレクトリの下に、無ければ作る。リンク・別実体は使わない。 */
function prepareDirectory(directory: string): boolean {
  try {
    fs.mkdirSync(directory, { mode: 0o700 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") return false;
  }
  return isRealDirectory(directory);
}

/** 日ファイルの所在。`.crdd` が実体でなければnull。 */
function historyDirectory(repositoryRoot: string): string | null {
  const storage = executionStorageRoot(repositoryRoot);
  return isRealDirectory(storage) ? path.join(storage, "history") : null;
}

/** 通常ファイルで、リンクや別名のない実体だけを開く。 */
function openRegularFile(file: string, flags: string) {
  const before = fs.lstatSync(file);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1)
    throw Error("work_history_file_invalid");
  const descriptor = fs.openSync(file, flags);
  try {
    const opened = fs.fstatSync(descriptor);
    if (opened.ino !== before.ino || opened.dev !== before.dev)
      throw Error("work_history_file_changed");
    return descriptor;
  } catch (error) {
    fs.closeSync(descriptor);
    throw error;
  }
}

/** 日ファイルへ一行を追記する。末尾が改行でない途中の行は、改行で閉じてから追記する。 */
function appendLine(file: string, line: string) {
  let descriptor: number;
  try {
    descriptor = openRegularFile(file, "a+");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    descriptor = fs.openSync(file, "wx+", 0o600);
  }
  try {
    const { size } = fs.fstatSync(descriptor);
    let prefix = "";
    if (size > 0) {
      const last = Buffer.alloc(1);
      fs.readSync(descriptor, last, 0, 1, size - 1);
      if (last[0] !== NEWLINE) prefix = "\n";
    }
    // 一度の書込みで全長が書かれたとは限らないため、書けた長さを確かめて残りを書く。
    const bytes = Buffer.from(`${prefix}${line}`, "utf8");
    let written = 0;
    while (written < bytes.length) {
      const count = fs.writeSync(
        descriptor,
        bytes,
        written,
        bytes.length - written,
      );
      if (count <= 0) throw Error("work_history_write_incomplete");
      written += count;
    }
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
}

/** 保持日数を過ぎた日ファイルを削除する。名前の形式が違う・通常ファイルでないものは触らない。 */
function removeExpiredDays(
  directory: string,
  now: number,
  retentionDays: number,
): "applied" | "incomplete" {
  let complete = true;
  let names: string[];
  try {
    names = fs.readdirSync(directory);
  } catch {
    return "incomplete";
  }
  for (const name of names) {
    const day = readHistoryFileDay(name);
    if (day === null || !isHistoryDayExpired(day, now, retentionDays)) continue;
    const file = path.join(directory, name);
    try {
      const stat = fs.lstatSync(file);
      if (!stat.isFile() || stat.isSymbolicLink()) {
        complete = false;
        continue;
      }
      fs.unlinkSync(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") complete = false;
    }
  }
  return complete ? "applied" : "incomplete";
}

/**
 * 共通ロックを短い間隔で取り直す。既存のロックを奪ったり消したりしない。
 * 待つ間ずっと同じ取得世代が残っていた場合は、競合と区別して `retained` を返す
 * （中断したプロセスの残存の疑い。自動では解除せず、停止下の明示回復の対象とする）。
 */
async function acquireHistoryLock(
  directory: string,
  binding: string,
): Promise<Lock | "contended" | "retained" | "unavailable"> {
  const request = {
    directory,
    name: workHistoryLockName,
    identity: `history:${binding}`,
  };
  let result = acquireLock(request);
  const first =
    result.status === "blocked" && result.reason === "lock_exists"
      ? observeLockGeneration(request)
      : null;
  for (const milliseconds of STORAGE_CONTENTION) {
    if (result.status === "acquired" || result.reason !== "lock_exists") break;
    await waitForWorkTimer(milliseconds);
    result = acquireLock(request);
  }
  if (result.status === "acquired") return result.lock;
  if (result.reason !== "lock_exists") return "unavailable";
  const last = observeLockGeneration(request);
  return first?.status === "present" &&
    last.status === "present" &&
    last.generation === first.generation
    ? "retained"
    : "contended";
}

/**
 * 確定した操作を一行追記し、保持日数を過ぎた日ファイルを削除する。
 * @trace ARCH-000008
 * @input root: 上位が確定したリポジトリ。principalId: 操作した人。event: 操作・結果・対象ID。
 *   retentionDays: 上位が設定から読んだ保持日数。読めない場合はnullとし、削除しない。
 * @returns 追記の結果。例外を投げず、失敗しても呼出し側の操作の結果を変えない。
 * @effect `.crdd` が既にある場合だけ、その下の `history`・`lock` を作り、日ファイルへ追記・削除する。
 * @security 自由記述・内容・パスを受け付けない。リンク・別名のファイルへ書かない。
 * @concurrency 同じリポジトリの追記・削除は共通ロック `execution-model.history.lock` で排他する。
 */
export async function appendWorkHistory(
  input: Readonly<{
    root: StorageRootInput;
    principalId: string;
    retentionDays: number | null;
    now?: number;
  }>,
  event: unknown,
): Promise<WorkHistoryAppendResult> {
  try {
    const { principalId, retentionDays } = input;
    const now = input.now ?? Date.now();
    const captured = readWorkHistoryEvent(event);
    if (
      !captured ||
      !isPrincipalId(principalId) ||
      (retentionDays !== null && !isHistoryRetentionDays(retentionDays)) ||
      !Number.isFinite(now) ||
      Number.isNaN(new Date(now).getTime())
    )
      return { status: "not_recorded", reason: "invalid_input" };
    const repository = observeExecutionStorageRepository(input.root);
    const directory = repository && historyDirectory(repository.repositoryRoot);
    if (!repository || !directory)
      return { status: "not_recorded", reason: "storage_unavailable" };
    const locks = executionStorageArea(repository.repositoryRoot, "lock");
    if (!prepareDirectory(locks) || !prepareDirectory(directory))
      return { status: "not_recorded", reason: "storage_unavailable" };
    const lock = await acquireHistoryLock(locks, repository.repositoryBinding);
    if (lock === "contended")
      return { status: "not_recorded", reason: "history_contended" };
    if (lock === "retained")
      return { status: "not_recorded", reason: "history_lock_retained" };
    if (lock === "unavailable")
      return { status: "not_recorded", reason: "lock_unavailable" };
    const entry: WorkHistoryEntry = {
      entryId: randomUUID(),
      occurredAt: new Date(now).toISOString(),
      principalId,
      ...captured,
    };
    let retention: "applied" | "skipped" | "incomplete" = "skipped";
    let written = false;
    try {
      if (repository.revalidate() && isRealDirectory(directory)) {
        appendLine(
          path.join(directory, historyFileName(now)),
          encodeWorkHistoryEntry(entry),
        );
        written = true;
        if (retentionDays !== null)
          retention = removeExpiredDays(directory, now, retentionDays);
      }
    } catch {
      // 途中まで書いた行は、次の追記が改行で閉じ、照会は不正な行として返さない。
    }
    let lockReleased = false;
    try {
      lockReleased = lock.release();
    } catch {
      lockReleased = false;
    }
    return written
      ? { status: "recorded", entryId: entry.entryId, retention, lockReleased }
      : { status: "not_recorded", reason: "write_failed" };
  } catch {
    return { status: "not_recorded", reason: "write_failed" };
  }
}

/** 日ファイルのうち、確定した行（改行で終わる行）と各行の開始位置を読む。 */
function readCompleteLines(
  file: string,
  end: number | undefined,
): { line: string; start: number }[] {
  let descriptor: number;
  try {
    descriptor = openRegularFile(file, "r");
  } catch (error) {
    // 照会の間に保持期限で削除された日ファイルは、空として扱う。
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  let content: Buffer;
  try {
    const { size } = fs.fstatSync(descriptor);
    const length = end === undefined ? size : Math.min(size, end);
    content = Buffer.alloc(length);
    let offset = 0;
    while (offset < length) {
      const read = fs.readSync(
        descriptor,
        content,
        offset,
        length - offset,
        offset,
      );
      if (read === 0) break;
      offset += read;
    }
    content = content.subarray(0, offset);
  } finally {
    fs.closeSync(descriptor);
  }
  const lines: { line: string; start: number }[] = [];
  let start = 0;
  for (;;) {
    const newline = content.indexOf(NEWLINE, start);
    // 改行で終わらない末尾は、書込み中または途中で止まった行として返さない。
    if (newline < 0) break;
    lines.push({ line: content.toString("utf8", start, newline), start });
    start = newline + 1;
  }
  return lines;
}

/**
 * リポジトリの操作の履歴を新しい順に返す。
 * @trace ARCH-000008
 * @input access: 既存のリポジトリ読取りと同じ形（root・principalId・revalidate）。limit: 1〜50。cursor: 前ページの続きの位置。
 * @returns 新しい順の行と続きの位置。読み終えた時点で認可を確認できなければ内容を返さない。
 * @effect 日ファイルの読取りだけ。ロックを取らず、ファイルを作らない。
 * @failure 履歴の所在がない場合は空。リンク・別実体・読取り不能はstorage_unavailable。
 */
export function listAuthorizedWorkHistory(
  access: unknown,
  { limit, cursor }: Readonly<{ limit: number; cursor?: string }>,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  const position = cursor === undefined ? null : readWorkHistoryCursor(cursor);
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    (cursor !== undefined && !position)
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  const unavailable = {
    status: "blocked",
    reason: "storage_unavailable",
  } as const;
  const empty: WorkHistoryPage = { entries: [], continuation: null };
  let page: WorkHistoryPage;
  try {
    const storage = executionStorageRoot(authority.repositoryRoot);
    const directory = path.join(storage, "history");
    let names: string[] = [];
    if (fs.existsSync(storage) || fs.existsSync(directory)) {
      if (!isRealDirectory(storage)) return unavailable;
      if (fs.existsSync(directory)) {
        if (!isRealDirectory(directory)) return unavailable;
        names = fs.readdirSync(directory);
      }
    }
    const days = names
      .map(readHistoryFileDay)
      .filter((day): day is string => day !== null)
      .filter((day) => !position || day <= position.day)
      .sort()
      .reverse();
    const entries: WorkHistoryEntry[] = [];
    let continuation: string | null = null;
    scan: for (const [index, day] of days.entries()) {
      const lines = readCompleteLines(
        path.join(directory, `${day}.jsonl`),
        position?.day === day ? position.end : undefined,
      );
      for (let line = lines.length - 1; line >= 0; line -= 1) {
        const current = lines[line];
        if (!current) continue;
        const entry = decodeWorkHistoryEntry(current.line, day);
        if (!entry) continue;
        entries.push(entry);
        if (entries.length === limit) {
          if (current.start > 0 || index < days.length - 1)
            continuation = writeWorkHistoryCursor(day, current.start);
          break scan;
        }
      }
    }
    page = entries.length ? { entries, continuation } : empty;
  } catch {
    return unavailable;
  }
  if (!authority.revalidate())
    return { status: "blocked", reason: "not_authorized" } as const;
  return { status: "available", value: page } as const;
}
