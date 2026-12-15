/**
 * Objectiveの定義と、現在の調停・取消可否に基づく操作案内を投影する。
 * @packageDocumentation
 * @responsibility Objective詳細と進捗で同じ調停・取消の操作案内を返す。
 * @trace ARCH-000012
 */

import type { WorkObjectiveProgress } from "@qual-lab/crdd-execution-model";
import type { ResolvedWorkAccess } from "../session/access.ts";

type AttemptPair = { taskId: string; attemptId: string };

/** 定義と進捗は同じ保存断面から読み、操作案内だけを公開時点で確かめる。 @trace ARCH-000012 */
export async function prepareObjectiveDetailReply(
  access: ResolvedWorkAccess,
  id: string,
  hasExecutionOwner: boolean,
  canCancel: (pair: AttemptPair) => boolean,
) {
  const { getRepositoryWorkObjectiveDetail } = await import(
    "@qual-lab/crdd-coordinator"
  );
  const detail = getRepositoryWorkObjectiveDetail(
    {
      root: access.root,
      principalId: access.principalId,
      revalidate: access.authorizeWorkRead,
    },
    id,
    access.canOfferWorkActions,
    hasExecutionOwner,
  );
  if (detail.status !== "available") return () => detail;
  const { definition, progress, definitionActions } = detail.value;
  return () =>
    ({
      status: "available",
      value: {
        ...definition,
        availableActions: access.canOfferWorkActions()
          ? progress
            ? confirmLiveObjectiveActions(
                progress,
                canCancel,
                access.workDispatchUnavailable !== true,
              ).availableActions
            : definitionActions
          : [],
      },
    }) as const;
}

/** 詳細と進捗に同じ試行の操作可否を適用する。 @trace ARCH-000012 */
export function confirmLiveObjectiveActions(
  objective: WorkObjectiveProgress,
  canCancel: (pair: AttemptPair) => boolean,
  dispatchAvailable: boolean,
) {
  let unconfirmedExecution = false;
  const tasks = objective.tasks.map((task) => {
    if (task.attempt?.state !== "dispatching") return task;
    if (
      task.attempt.executionObservation === "interrupted" ||
      !canCancel({ taskId: task.taskId, attemptId: task.attempt.attemptId })
    ) {
      unconfirmedExecution = true;
      return task;
    }
    return {
      ...task,
      attempt: { ...task.attempt, availableActions: ["cancel"] as const },
    };
  });
  return {
    ...objective,
    tasks,
    availableActions: (objective.availableActions ?? []).filter(
      (action) =>
        action !== "resume" || (dispatchAvailable && !unconfirmedExecution),
    ),
  };
}
