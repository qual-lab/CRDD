/**
 * 起動済みServerの見回りで、現在の対象に対して技術記録の整理と観測を行う。
 * @packageDocumentation
 * @responsibility 巡回対象の現在性を処置へ渡し、整理と観測の失敗を切り分ける。
 * @trace ARCH-000012
 * @boundary 保存の削除判定は実行モデル、中断の判定と公開は試行サービスが所有する。
 */
import type { retireCompletedWorkRecords } from "@qual-lab/crdd-execution-model";
import type { WorkObservationScope } from "./scope.ts";
import { startPeriodicTask } from "./timer.ts";

type WorkCycleScope = NonNullable<ReturnType<WorkObservationScope>>;
type WorkCycleTarget = WorkCycleScope["targets"][number];
type WorkCycleObservation = Readonly<{
  forScope(
    scope: WorkCycleScope,
    signal: AbortSignal,
  ): Readonly<{
    visit(target: WorkCycleTarget): Promise<void>;
    publish(): void;
  }>;
  invalidate(): void;
}>;

export type WorkCycleOptions = Readonly<{
  retire?: typeof retireCompletedWorkRecords;
  intervalMs?: number;
}>;

/** 対象ごとに整理、観測の順で進め、失敗した処置を再実行しない。 */
export function startWorkCycle(
  readScope: WorkObservationScope,
  { retire, intervalMs = 60_000 }: WorkCycleOptions,
  observation?: WorkCycleObservation,
) {
  return startPeriodicTask(intervalMs, async (signal) => {
    try {
      const scope = readScope();
      if (!scope) {
        observation?.invalidate();
        return;
      }
      let pass = observation?.forScope(scope, signal);
      for (const target of scope.targets) {
        const isCurrent = () =>
          !signal.aborted && scope.isCurrent() && target.isCurrent();
        if (!isCurrent()) continue;
        if (retire) {
          try {
            const result = await retire({ ...target, isCurrent });
            if (result.unresolvedLocks.length > 0)
              process.emitWarning(
                "技術記録の整理に使ったロックの状態を確認できません。",
                { code: "CRDD_WORK_MAINTENANCE_LOCK_UNCONFIRMED" },
              );
          } catch {
            // 整理結果の例外を成功にせず、他の対象と読み取り観測は止めない。
          }
        }
        if (!pass || !isCurrent()) continue;
        try {
          await pass.visit({ ...target, isCurrent });
        } catch {
          // 一部の中断観測だけを確定せず、残る対象の整理は続ける。
          observation?.invalidate();
          pass = undefined;
        }
      }
      if (!signal.aborted && scope.isCurrent()) pass?.publish();
    } catch (error) {
      observation?.invalidate();
      throw error;
    }
  });
}
