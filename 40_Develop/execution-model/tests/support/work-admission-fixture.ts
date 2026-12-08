/**
 * 作成した試験リポジトリで固定の試行IDを使って受付を検証する。
 * @responsibility 公開入口が採番するIDを既知の試験値で置き換え、受付の観測値を比較可能にする。
 * @trace PRL-IT-013
 * @boundary 同じ実行モデルの内部受付を試験から呼ぶ。本番の入出力契約ではない。
 */
import fs from "node:fs";
import path from "node:path";
import type { LockReference } from "@qual-lab/crdd-lock";
import { admitStoredWork } from "../../src/attempt/crud.ts";
import type { WorkAttemptUncertainty } from "../../src/attempt/delivery.ts";
import { observeWorkStore } from "../../src/workspace/crud.ts";

/** 物理名に載らない公開参照を、観測した試験記録の名前から取り出す。 */
export function fixtureWriteRecoveryId(name: string) {
  const match = /^work-write\..+\.([a-f0-9]{64})\.json(?:\.pending)?$/u.exec(
    path.basename(name),
  );
  if (!match?.[1]) throw Error("fixture_recovery_name_invalid");
  return `work-write.${match[1]}`;
}

/** 既存記録の実体だけを試験中に参照する。存在しない候補は推測で作らない。 */
export function locateFixtureWriteRecoveryFile(
  directory: string,
  filename: string,
) {
  const match = /^work-write\.([a-f0-9]{64})\.json(\.pending)?$/u.exec(
    filename,
  );
  if (!match?.[1] || !fs.existsSync(directory))
    return path.join(directory, filename);
  const tail = `.${match[1]}.json`;
  const files = [
    ...new Set(
      fs
        .readdirSync(directory)
        .filter((name) => name.startsWith("work-write."))
        .map((name) => name.replace(/\.pending$/u, ""))
        .filter((name) => name.endsWith(tail)),
    ),
  ];
  if (files.length > 1) throw Error("fixture_recovery_ambiguous");
  return path.join(
    directory,
    files[0] ? `${files[0]}${match[2] ?? ""}` : filename,
  );
}

export function admitFixtureWork(
  root: string,
  input: Parameters<typeof admitStoredWork>[0],
  revalidate: () => boolean,
) {
  const result = admitStoredWork(input, revalidate, () =>
    observeWorkStore(root, input.workspaceId),
  );
  if (result.status === "done") return result.value;
  if (result.status !== "unconfirmed")
    return { status: "blocked", reason: result.reason } as const;
  const { item, locks } = result.retained;
  const observed: Readonly<{
    status: "unconfirmed";
    reason: WorkAttemptUncertainty;
    taskId?: string;
    attemptId?: string;
    reference?: LockReference;
    references?: readonly LockReference[];
  }> = {
    status: "unconfirmed",
    reason: result.reason,
    ...(item && { taskId: item.taskId, attemptId: item.attemptId }),
    ...(locks.length === 1 && locks[0]
      ? { reference: locks[0] }
      : locks.length > 1
        ? { references: locks }
        : {}),
  };
  return observed;
}
