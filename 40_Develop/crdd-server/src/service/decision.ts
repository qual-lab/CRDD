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
import {
  classifyWorkHistoryOutcome,
  isUnissuedWorkOperation,
  recordWorkHistory,
} from "./history.ts";
import { prepareRepositoryEnvironment } from "./repository.ts";
import { observeDirectoryIdentity } from "./scope.ts";
import { readRecoveryReference } from "./workspace.ts";
import type {
  WorkRequestScope,
  ResolvedWorkAccess,
} from "../session/access.ts";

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
  if (operation.kind === "apply" && !access.requester) return denied;
  const { executeRepositoryWorkDecision } = await import(
    "@qual-lab/crdd-coordinator"
  );
  // 継続判断の取消を適用すると試行が終端するため、そのAI履歴のGroupを閉じる元Repositoryを渡す。
  // 読取りだけの環境で、ローカル除外を登録しない。組み立てられなくても判断の適用は妨げない。
  const environment =
    operation.kind === "apply"
      ? (
          await prepareRepositoryEnvironment(
            access.root.directory,
            "read",
          ).catch(() => null)
        )?.environment
      : undefined;
  if (!current()) return denied;
  const result = executeRepositoryWorkDecision(
    { root: access.root, principalId: access.principalId, revalidate: current },
    operation,
    {
      canQueue: onResumeQueued !== undefined && !access.workDispatchUnavailable,
      onQueued: (receipt) => onResumeQueued?.(receipt),
      ...(captureObservation && { captureObservation }),
      // 適用者は認可済みの本人。再開では試行の開始者をこの適用者へ置き換える（D-R7）。
      ...(access.requester && { requester: access.requester }),
      ...(environment && { environment }),
    },
  );
  if (current()) return result;
  // 処置しなかったことが確定した場合は、失効後に詳細も未確認の履歴も残さない。
  if (read || isUnissuedWorkOperation(result)) return denied;
  return unconfirmed;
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
  // 適用者はリポジトリの書込み権限者で、再開した試行の開始者は適用者へ置き換わる（D-R7）。
  let storageIsCurrent: (() => boolean) | undefined;
  const result = await executeWorkDecisionOperation(
    access,
    operation,
    identity === null ? undefined : (receipt) => queued.push(receipt),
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
  recordDecisionHistory(access, repositoryId, operation, result);
  return () => {
    if (
      (result.status === "applied" || result.status === "unconfirmed") &&
      storageIsCurrent?.() === false
    )
      return unconfirmed;
    const recoveryId =
      result.status === "unconfirmed"
        ? readRecoveryReference(result)
        : undefined;
    if (result.status === "unconfirmed" && "recoveryId" in result) {
      // 空や形の違う回復参照は、現在の記録と照合せず公開しない。
      const observed =
        recoveryId === undefined ? undefined : observeRecovery?.(recoveryId);
      if (observed === "hidden") return unconfirmed;
      if (observed === "current") return result;
      const { recoveryId: _recoveryId, ...onlyKnown } = result;
      return onlyKnown;
    }
    return result;
  };
}

/** 判断の要求・回答・適用・閉鎖の確定後に、操作の履歴へ分類値とIDだけを記録する。 @trace ARCH-000008 */
function recordDecisionHistory(
  access: ResolvedWorkAccess,
  repositoryId: string,
  operation: WorkDecisionOperation,
  result: Readonly<{ status: string; reason?: unknown }>,
) {
  if (operation.kind === "list" || operation.kind === "read") return;
  const saved =
    "decision" in result &&
    result.decision &&
    typeof result.decision === "object" &&
    "id" in result.decision &&
    typeof result.decision.id === "string"
      ? result.decision.id
      : undefined;
  const reported =
    "decisionId" in result && typeof result.decisionId === "string"
      ? result.decisionId
      : undefined;
  const decisionId =
    operation.kind === "request" ? (saved ?? reported) : operation.id;
  recordWorkHistory(
    access,
    repositoryId,
    operation.kind === "request"
      ? "decision.request"
      : `decision.${operation.kind}`,
    classifyWorkHistoryOutcome(result, ["created", "saved", "applied"]),
    decisionId === undefined ? {} : { decisionId },
  );
}
