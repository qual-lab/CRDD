/**
 * 実行の判断を保存・照会し、確定した再開を試行管理へ引き渡す。
 * @responsibility 読取り・書込みの現在認可と、受付後の結果公開を同じ対象に結び付ける。
 * @trace ARCH-000012
 * @boundary 判断はCoordinatorのAPIへ委譲し、検査・保存は実行モデル、待機行列へ戻した試行の起動は取り出し役が所有する。
 */

import type {
  executeRepositoryWorkDecision,
  WorkDecisionOperation,
} from "@qual-lab/crdd-coordinator";
import type { WorkDecisionResume } from "@qual-lab/crdd-execution-model";
import { type WorkAttemptRuns, workDispatchSource } from "./attempt.ts";
import { observeDirectoryIdentity } from "./scope.ts";
import type { WorkRequestScope, ResolvedWorkAccess } from "./work-access.ts";

type CaptureDecisionObservation = NonNullable<
  NonNullable<
    Parameters<typeof executeRepositoryWorkDecision>[2]
  >["captureObservation"]
>;

const unconfirmed = { status: "unconfirmed" } as const;

/** 判断の読み取りと書き込みを、RESTとMCPで同じ権限に結び付ける。 @trace ARCH-000012 */
export function isWorkDecisionRead(kind: WorkDecisionOperation["kind"]) {
  return kind === "list" || kind === "read";
}

/** 保存した判断を返す直前にも、同じ対象への権限を確認する。 @trace ARCH-000012 */
export async function executeWorkDecisionOperation(
  access: ResolvedWorkAccess,
  operation: WorkDecisionOperation,
  onResumeQueued?: (receipt: WorkDecisionResume) => void,
  captureObservation?: CaptureDecisionObservation,
) {
  const read = isWorkDecisionRead(operation.kind);
  const current = read ? access.authorizeWorkRead : access.authorizeWorkWrite;
  const denied = { status: "blocked", reason: "not_authorized" } as const;
  if (!current()) return denied;
  const { executeRepositoryWorkDecision } = await import(
    "@qual-lab/crdd-coordinator"
  );
  if (!current()) return denied;
  const result = executeRepositoryWorkDecision(
    { root: access.root, principalId: access.principalId, revalidate: current },
    operation,
    {
      canQueue: onResumeQueued !== undefined,
      onQueued: (receipt) => onResumeQueued?.(receipt),
      ...(captureObservation && { captureObservation }),
    },
  );
  return current()
    ? result
    : read
      ? denied
      : ({ status: "unconfirmed" } as const);
}

/** 新しく確定した再開は待機行列へ戻るため、取り出し役へ評価のきっかけを届ける。 @trace ARCH-000012 */
export async function executeServerWorkDecision(
  scope: WorkRequestScope,
  runs: WorkAttemptRuns | undefined,
  repositoryId: string,
  access: ResolvedWorkAccess,
  operation: WorkDecisionOperation,
  captureObservation?: CaptureDecisionObservation,
) {
  if (operation.kind !== "apply" || !runs)
    return executeWorkDecisionOperation(
      access,
      operation,
      undefined,
      captureObservation,
    );
  const directory = access.root.directory;
  const identity = observeDirectoryIdentity(directory);
  const sameDirectory = () =>
    identity !== null && observeDirectoryIdentity(directory) === identity;
  const queued: WorkDecisionResume[] = [];
  // 判断の回答者は試行の開始者本人であり、共有では再開の判定に本人の資格を使う。
  // 待機行列への公開と同じ同期区間で、再開した試行の単位にだけ記憶する。
  const onQueued = (receipt: WorkDecisionResume) => {
    queued.push(receipt);
    if (scope.kind === "shared")
      runs.rememberRequester(
        scope.session,
        receipt.coordination
          ? { kind: "objective", objectiveId: receipt.coordination.objectiveId }
          : { kind: "task", taskId: receipt.taskId },
      );
  };
  let storageIsCurrent: (() => boolean) | undefined;
  const result = await executeWorkDecisionOperation(
    access,
    operation,
    identity === null ? undefined : onQueued,
    (check, checkRecovery) => {
      storageIsCurrent = check;
      captureObservation?.(check, checkRecovery);
    },
  );
  const sameTarget = () => sameDirectory() && storageIsCurrent?.() === true;
  if (
    storageIsCurrent?.() === false &&
    (result.status === "applied" || result.status === "unconfirmed")
  )
    return unconfirmed;
  const receipt = queued[0];
  if (!receipt) return result;
  if (
    !sameTarget() ||
    !runs.wake({
      repositoryId,
      directory,
      workspaceId: receipt.workspaceId,
      source: workDispatchSource(scope),
    })
  )
    return storageIsCurrent?.() === false
      ? unconfirmed
      : result.status === "applied"
        ? ({ status: "unconfirmed", decisionId: operation.id } as const)
        : result;
  return storageIsCurrent?.() === false ? unconfirmed : result;
}

/** 判断の本文と参照は、通信側の最終認可の後にも元の保存先を照合して返す。 */
export async function prepareWorkDecisionReply(
  scope: WorkRequestScope,
  runs: WorkAttemptRuns | undefined,
  repositoryId: string,
  access: ResolvedWorkAccess,
  operation: WorkDecisionOperation,
) {
  let storageIsCurrent: (() => boolean) | undefined;
  let observeRecovery: Parameters<CaptureDecisionObservation>[1] | undefined;
  const result = await executeServerWorkDecision(
    scope,
    runs,
    repositoryId,
    access,
    operation,
    (check, checkRecovery) => {
      storageIsCurrent = check;
      observeRecovery = checkRecovery;
    },
  );
  return () => {
    if (
      (result.status === "applied" || result.status === "unconfirmed") &&
      storageIsCurrent?.() === false
    )
      return unconfirmed;
    if (
      result.status === "unconfirmed" &&
      "recoveryId" in result &&
      typeof result.recoveryId === "string"
    ) {
      const observed = observeRecovery?.(result.recoveryId);
      if (observed === "hidden") return unconfirmed;
      if (observed === "current") return result;
      const { recoveryId: _recoveryId, ...onlyKnown } = result;
      return onlyKnown;
    }
    return result;
  };
}
