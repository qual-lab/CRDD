/**
 * Serverの合成試験で、実Executorが通知した資源の終了だけをメモリー内で観測する。
 * @trace ERB-IT-002
 * @boundary 診断専用の子Process。Executorの公開入口だけを包み、実行要求・認可・取消・完了Promiseを書き換えない。
 */
import { mock } from "node:test";
import type {
  AttemptDiagnosticNotice,
  Executor,
  StartInput,
} from "@qual-lab/crdd-executor";

type BoundarySettlement = Extract<
  AttemptDiagnosticNotice,
  { event: "coordinator_provider_boundary_settled" }
>;

type ObservedSettlement = Pick<
  BoundarySettlement,
  | "operationId"
  | "recoveryId"
  | "provider"
  | "taskRole"
  | "cleanupConfirmed"
  | "processTreeTerminationObserved"
  | "containersAbsentObserved"
  | "networksAbsentObserved"
>;

type ExpectedStage = Pick<ObservedSettlement, "recoveryId" | "provider"> &
  Readonly<{ taskRole: "executor" | "reviewer" }>;

/** 元のExecutor通知を、独立に確認した終了証跡の同じ段階に照合する。 */
export function createWorkAttemptBoundaryObservation() {
  const settlements: ObservedSettlement[] = [];
  let unconfirmed = false;
  const observe = (notice: AttemptDiagnosticNotice) => {
    if (notice.event !== "coordinator_provider_boundary_settled") return;
    // この手動診断は初回と是正1周まで。余分な段階を無視して合格にしない。
    if (settlements.length === 4) {
      unconfirmed = true;
      return;
    }
    const {
      operationId,
      recoveryId,
      provider,
      taskRole,
      cleanupConfirmed,
      processTreeTerminationObserved,
      containersAbsentObserved,
      networksAbsentObserved,
    } = notice;
    settlements.push({
      operationId,
      recoveryId,
      provider,
      taskRole,
      cleanupConfirmed,
      processTreeTerminationObserved,
      containersAbsentObserved,
      networksAbsentObserved,
    });
  };
  return {
    observe,
    matches(operationId: string, expected: readonly ExpectedStage[]) {
      return (
        !unconfirmed &&
        (expected.length === 2 || expected.length === 4) &&
        settlements.length === expected.length &&
        new Set(expected.map(({ recoveryId }) => recoveryId)).size ===
          expected.length &&
        settlements.every((observed, index) => {
          const stage = expected[index];
          return (
            stage !== undefined &&
            observed.operationId === operationId &&
            observed.recoveryId === stage.recoveryId &&
            observed.provider === stage.provider &&
            observed.taskRole === stage.taskRole &&
            observed.cleanupConfirmed === true &&
            observed.processTreeTerminationObserved === true &&
            observed.containersAbsentObserved === true &&
            observed.networksAbsentObserved === true
          );
        })
      );
    },
    clear() {
      settlements.length = 0;
      unconfirmed = true;
    },
  };
}

/** 診断が指定されたときだけ元のstartへ同じ通知を追加する。 */
export function observeWorkAttemptStart(
  executor: Executor<"attempt">,
  observe: (notice: AttemptDiagnosticNotice) => void,
): Executor<"attempt"> {
  return Object.freeze({
    ...executor,
    start(input: StartInput<"attempt">) {
      const callbacks = input.callbacks;
      return executor.start({
        ...input,
        callbacks: Object.freeze({
          ...callbacks,
          onDiagnostic(notice: AttemptDiagnosticNotice) {
            try {
              observe(notice);
            } catch {
              // 診断だけの失敗を、元の実行・後片付け・通知に波及させない。
            }
            return callbacks?.onDiagnostic?.(notice);
          },
        }),
      });
    },
  });
}

/** AI Adapterの説明文観測を先に設置し、Coordinatorのimport前に呼ぶ。 */
export async function installWorkAttemptBoundaryObservation() {
  const moduleUrl = import.meta.resolve("@qual-lab/crdd-executor");
  const original: typeof import("@qual-lab/crdd-executor") = await import(
    moduleUrl
  );
  const observation = createWorkAttemptBoundaryObservation();
  const replacement = mock.module(moduleUrl, {
    namedExports: {
      ...original,
      createExecutor(...args: unknown[]) {
        const executor: Executor | null = Reflect.apply(
          original.createExecutor,
          undefined,
          args,
        );
        return executor?.kind === "attempt"
          ? observeWorkAttemptStart(executor, observation.observe)
          : executor;
      },
    },
  });
  return {
    matches: observation.matches,
    close() {
      observation.clear();
      replacement.restore();
    },
  };
}
