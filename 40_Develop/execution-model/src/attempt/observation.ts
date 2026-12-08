/**
 * 保存済み試行の起動情報を読取り専用で観測する。
 * @responsibility 保存先ごとの起動候補を列挙し、確定記録と途中版・観測不能を区別する。
 * @trace ARCH-000008
 * @boundary 試行を変更・確定せず、現行の起動候補だけを渡す。
 */
import { opendir } from "node:fs/promises";
import { absent } from "../store/codec.ts";
import { usableRecordId } from "../store/layout.ts";
import { observeWorkRecords } from "../store/observation.ts";
import { loadTask } from "../task/record.ts";
import type { WorkAttemptProcess } from "../workspace/identity.ts";
import type { WorkAttempt } from "./types.ts";

/** 起動元の情報は引渡し中の試行に限って観測側へ渡す。 */
export function readWorkAttemptProcess(
  store: Readonly<{ binding: string; check: () => boolean }>,
  taskId: string,
  attempt: WorkAttempt,
): WorkAttemptProcess | undefined {
  if (
    attempt.state !== "dispatching" ||
    !attempt.launchGeneration ||
    !attempt.launchProcess
  )
    return undefined;
  return {
    taskId,
    attemptId: attempt.id,
    workspaceId: attempt.workspaceId,
    launchGeneration: attempt.launchGeneration,
    storageBinding: store.binding,
    process: attempt.launchProcess,
    storageIsCurrent: () => {
      try {
        return store.check();
      } catch {
        return false;
      }
    },
  };
}

/**
 * 起動済みServerが許可された正規保存先の引渡し候補だけを、書込みなしで巡回する。
 * @trace ARCH-000008
 * @precondition directoryとbindingはServer自身が決め、HTTP・MCPの入力から作らない。
 */
export async function* scanWorkAttemptProcesses(
  source: Readonly<{
    directory: string;
    binding: string;
    isCurrent: () => boolean;
  }>,
  signal: AbortSignal,
): AsyncGenerator<WorkAttemptProcess> {
  const permitted = () => !signal.aborted && source.isCurrent();
  try {
    if (!permitted()) return;
    const store = observeWorkRecords(source.directory);
    if (store.binding !== source.binding || !store.check()) return;
    // Directoryを逐次読み、候補のないTaskが多くても同期全件走査しない。
    const entries = await opendir(store.tasks, { bufferSize: 16 });
    const current = () => permitted() && store.check();
    for await (const entry of entries) {
      if (!current()) return;
      if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
      const taskId = entry.name.slice(0, -5);
      if (!usableRecordId(taskId)) continue;
      let candidate: WorkAttemptProcess | undefined;
      try {
        const file = store.taskFile(taskId);
        if (!absent(`${file}.pending`)) continue;
        const { task } = loadTask(file, taskId);
        const active = task.attempts.find(
          ({ state }) => state === "dispatching",
        );
        if (active && absent(`${file}.pending`)) {
          candidate = readWorkAttemptProcess(
            { binding: store.binding, check: current },
            task.id,
            active,
          );
        }
      } catch {
        // 対象一件の途中更新・読取り不能は中断とみなさない。
      }
      if (candidate?.storageIsCurrent()) yield candidate;
    }
  } catch {
    // 保存先の停止・置換・観測不能では候補を発行しない。
  }
}
