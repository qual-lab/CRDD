/**
 * Serverが確定したリポジトリの技術記録を整理し、引渡し済み試行の中断を観測する。
 * @trace ARCH-000012
 * @boundary 要求とは独立して動く。Taskの起動・取消・終端や物理資源の回収は行わない。
 */
import type { observeExecutionProcess } from "@qual-lab/crdd-coordinator";
import {
  classifyWorkProcess,
  type retireCompletedWorkRecords,
  sameWorkAttemptProcess,
  scanWorkAttemptProcesses,
  type WorkAttemptProcess,
} from "@qual-lab/crdd-execution-model";
import type { WorkObservationScope } from "./work-observation-scope.ts";

function workProcessKey(process: WorkAttemptProcess) {
  return JSON.stringify([
    process.storageBinding,
    process.taskId,
    process.attemptId,
    process.workspaceId,
    process.launchGeneration,
  ]);
}

/** 前の巡回が終わるまで次を始めず、closeは進行中の整理と観測を待つ。 */
export function startWorkMaintenance(
  readScope: WorkObservationScope,
  {
    observe,
    retire,
    intervalMs = 60_000,
  }: Readonly<{
    observe?: typeof observeExecutionProcess;
    retire?: typeof retireCompletedWorkRecords;
    intervalMs?: number;
  }>,
) {
  const stopped = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | undefined;
  let observed:
    | {
        isCurrent: () => boolean;
        items: Map<string, WorkAttemptProcess>;
      }
    | undefined;
  async function inspect() {
    const scope = readScope();
    if (!scope) {
      observed = undefined;
      return;
    }
    const next = new Map<string, WorkAttemptProcess>();
    const sampled = new Map<string, ReturnType<typeof classifyWorkProcess>>();
    for (const target of scope.targets) {
      const isCurrent = () =>
        !stopped.signal.aborted && scope.isCurrent() && target.isCurrent();
      if (!isCurrent()) continue;
      if (retire) {
        const result = await retire({ ...target, isCurrent });
        if (result.unresolvedLocks.length > 0)
          process.emitWarning(
            "技術記録の整理に使ったロックの状態を確認できません。",
            {
              code: "CRDD_WORK_MAINTENANCE_LOCK_UNCONFIRMED",
            },
          );
      }
      if (!observe || !isCurrent()) continue;
      for await (const candidate of scanWorkAttemptProcesses(
        { ...target, isCurrent },
        stopped.signal,
      )) {
        if (stopped.signal.aborted || !scope.isCurrent()) return;
        const key = workProcessKey(candidate);
        const previous = observed?.items.get(key);
        if (
          previous &&
          observed?.isCurrent() &&
          sameWorkAttemptProcess(previous, candidate)
        ) {
          next.set(key, candidate);
          continue;
        }
        if (!candidate.storageIsCurrent()) continue;
        const { host, boot, pid, started } = candidate.process;
        const processKey = JSON.stringify([host, boot, pid, started]);
        let observation: ReturnType<typeof classifyWorkProcess> | undefined =
          sampled.get(processKey);
        if (observation === undefined) {
          // 同じ起動元を共有するTaskは一巡回につき一回だけOSへ問い合わせる。
          // PIDが同じでも、別の起動時刻にはこの結果を使わない。
          try {
            observation = classifyWorkProcess(
              candidate.process,
              await observe(pid),
            );
          } catch {
            observation = "unconfirmed";
          }
          if (stopped.signal.aborted || !scope.isCurrent()) return;
          sampled.set(processKey, observation);
        }
        if (observation === "interrupted" && candidate.storageIsCurrent())
          next.set(key, candidate);
      }
    }
    if (!stopped.signal.aborted && scope.isCurrent())
      observed = { isCurrent: scope.isCurrent, items: next };
  }
  function schedule(delay: number) {
    timer = setTimeout(() => {
      if (stopped.signal.aborted) return;
      running = inspect()
        .catch(() => {
          observed = undefined;
        })
        .finally(() => {
          if (!stopped.signal.aborted) schedule(intervalMs);
        });
    }, delay);
    timer.unref();
  }
  schedule(0);
  return {
    hasInterrupted(candidate: WorkAttemptProcess): boolean {
      const saved = observed?.items.get(workProcessKey(candidate));
      return (
        !stopped.signal.aborted &&
        !!saved &&
        sameWorkAttemptProcess(saved, candidate) &&
        observed?.isCurrent() === true &&
        saved.storageIsCurrent() &&
        candidate.storageIsCurrent()
      );
    },
    async close() {
      stopped.abort();
      clearTimeout(timer);
      observed = undefined;
      await running;
    },
  };
}
