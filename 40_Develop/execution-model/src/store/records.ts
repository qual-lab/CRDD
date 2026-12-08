/**
 * 確定記録だけを一覧に並べ、ページ境界を決める。
 * @responsibility 対象ディレクトリの確定ファイルを選び、並び順と次ページの境界を定める。
 * @trace ARCH-000008
 * @boundary 読取りとページングだけを行い、レコードの意味は呼出し側が確かめる。
 */
import fs from "node:fs";
import path from "node:path";
import { usableRecordId } from "./layout.ts";

/** 正本がまだない作成途中の行を、件数と続きの判定に含めない。 @trace ARCH-000008 */
export function readWorkRecordPage<T>(
  directory: string,
  limit: number,
  cursor: string | undefined,
  read: (file: string, id: string) => T | null,
): { rows: T[]; continuation: string | null } {
  const ids = new Map<string, string>();
  for (const name of fs.readdirSync(directory)) {
    if (!name.endsWith(".json")) continue;
    const id = name.slice(0, -5);
    if (!usableRecordId(id)) throw Error("work_record_directory_unconfirmed");
    const normalized = id.toLowerCase();
    const existing = ids.get(normalized);
    if (existing && existing !== id)
      throw Error("work_record_directory_unconfirmed");
    ids.set(normalized, id);
  }
  const candidates = [...ids.values()]
    .sort()
    .filter((id) => cursor === undefined || id > cursor);
  const rows: T[] = [];
  let last: string | null = null;
  for (const id of candidates) {
    const file = path.join(directory, `${id}.json`);
    const row = read(file, id);
    if (row === null) continue;
    if (rows.length === limit) return { rows, continuation: last };
    rows.push(row);
    last = id;
  }
  return { rows, continuation: null };
}
