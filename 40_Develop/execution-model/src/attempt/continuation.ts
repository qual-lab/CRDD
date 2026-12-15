/**
 * 継続判断を元の試行または調停の処置に結び付ける。
 * @responsibility 同じ適用IDに対して試行の継続・取消と判断の確定を一度だけ扱う。
 * @trace ARCH-000008
 * @boundary 判断の保存契約は判断側に任せ、新しい実行権限を発行しない。
 */

import type { LockReference } from "@qual-lab/crdd-lock";
import {
  applyWorkAcceptanceDecision,
  bindDecisionRecords,
  completeContinuationDecisionApplication,
  isWorkDecisionId,
  prepareContinuationDecisionApplication,
  readBoundDecisionForApplication,
  type WorkDecision,
} from "../decision/crud.ts";
import { writeAuthorizedObjectiveStep } from "../objective/control.ts";
import { resumeWorkObjective } from "../objective/coordination.ts";
import type { ObjectiveCoordination } from "../objective/record.ts";
import {
  captureWorkWriteRecovery,
  findWorkDecisionApplicationRecovery,
  type ObservedWorkWriteRecovery,
  observeAttemptWriteRecovery,
  observeDisclosableWorkRecovery,
} from "../recovery/work-write.ts";
import { observeWorkDefinitionRepository } from "../store/lock.ts";
import { observeWorkStore } from "../workspace/crud.ts";
import type { QueueItem } from "../workspace/identity.ts";
import { writeAuthorizedAttempt } from "./crud.ts";
import {
  cancelWaitingWork,
  continueWorkAttempt,
  resumeWorkReview,
  stopWorkReview,
} from "./delivery.ts";
import { captureWorkRequester } from "./validation.ts";

/** 元の試行へ引き渡す内部受付結果。レビュー継続だけは同じ未引渡しを再通知できる。 @trace ARCH-000008 */
export type WorkDecisionResume = QueueItem &
  Readonly<{
    workspaceId: string;
    previousLaunchGeneration: string;
    reviewDecisionId?: string;
    coordination?: ObjectiveCoordination;
  }>;

/**
 * 同じ判断保存先で種別を確かめ、元の成果受入または停止した試行だけを処置する。
 * 適用はリポジトリの書込み権限者が行え、判断を求めた本人に限らない（D-R7）。
 * @trace ARCH-000008
 * @input requester: 適用者。上位が認可済みの本人から組み立てた開始者の形（単体はkind・principalId、
 *   共有は加えてaccountBindingId・repositoryBindingId）。authorityの本人と一致しなければ拒否する。
 *   再開では試行（起動済みを含む）の開始者をこの適用者へ置き換え、以後の起動・権限判定に使う。
 *   適用中の判断を再入場する場合は、最初に適用を始めた適用者（記録済みのappliedBy）を使う。
 */
export function applyAuthorizedWorkDecision(
  access: unknown,
  id: unknown,
  requester: unknown,
  permitsDecision: (decision: WorkDecision) => boolean,
  resumeOwner?: Readonly<{
    canQueue: boolean;
    onQueued: (receipt: WorkDecisionResume) => void;
  }>,
  captureObservation?: (
    storageIsCurrent: () => boolean,
    observeRecovery: (id: string) => "current" | "unconfirmed" | "hidden",
  ) => void,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  if (!isWorkDecisionId(id))
    return { status: "blocked", reason: "invalid_input" } as const;
  const applier = captureWorkRequester(requester);
  if (!applier) return { status: "blocked", reason: "invalid_input" } as const;
  if (applier.principalId !== authority.principalId)
    return { status: "blocked", reason: "not_authorized" } as const;
  const binding = bindDecisionRecords(authority);
  if (!binding)
    return { status: "blocked", reason: "storage_unavailable" } as const;
  let workspace: ReturnType<typeof observeWorkStore> | null | undefined;
  const workspaceIsCurrent = () => {
    try {
      return workspace === undefined || workspace?.check() === true;
    } catch {
      return false;
    }
  };
  const storageIsCurrent = () =>
    binding.access.cleanup() && workspaceIsCurrent();
  const canUseOriginalStore = () =>
    binding.access.disclose() === "allowed" && workspaceIsCurrent();
  const effectAuthority = {
    ...authority,
    revalidate: () => binding.access.effect() && storageIsCurrent(),
  };
  const hiddenResult = { status: "unconfirmed" } as const;
  const fixed = {
    root: { directory: authority.repositoryRoot },
    principalId: authority.principalId,
    revalidate: canUseOriginalStore,
  };
  const writeRecovery = captureWorkWriteRecovery(authority);
  let latestRecovery: ObservedWorkWriteRecovery | undefined;
  const preserve =
    writeRecovery &&
    ((...input: Parameters<typeof writeRecovery>) => {
      latestRecovery = writeRecovery(...input);
      return latestRecovery;
    });
  const observeRecovery = (id: string) =>
    observeDisclosableWorkRecovery(
      latestRecovery?.id === id ? latestRecovery : undefined,
      canUseOriginalStore,
    );
  const scope = {
    authority,
    decisions: binding,
    workspaceIsCurrent,
    bindWorkspace(workspaceId: string) {
      if (workspace === undefined) {
        try {
          const store = observeWorkStore(authority.repositoryRoot, workspaceId);
          workspace =
            store.binding === authority.repositoryBinding ? store : null;
        } catch {
          workspace = null;
        }
      }
      return workspace?.workspaceId === workspaceId && storageIsCurrent();
    },
  };
  captureObservation?.(storageIsCurrent, (id) => observeRecovery(id).status);
  const initial = readBoundDecisionForApplication(scope, id);
  if (initial.status !== "available") return initial;
  if (initial.decision.kind === "acceptance")
    return applyWorkAcceptanceDecision(scope, id, permitsDecision, applier);
  let reviewRecovery: ObservedWorkWriteRecovery | undefined;
  const preserveReviewLock = (
    reference: LockReference,
    decision: WorkDecision,
  ) => {
    if (decision.continuation?.reviewLimit !== true) return;
    reviewRecovery = preserve?.(
      {
        locks: [reference],
        item: {
          ...decision.basis,
          workspaceId: decision.continuation.workspaceId,
        },
        publication: "unconfirmed",
      },
      {
        kind: "attempt",
        ...decision.basis,
        workspaceId: decision.continuation.workspaceId,
        decisionApplicationId: decision.id,
      },
    );
  };
  const prepared = prepareContinuationDecisionApplication(
    scope,
    id,
    permitsDecision,
    applier,
    resumeOwner?.canQueue,
    preserveReviewLock,
  );
  if (prepared.status === "unconfirmed") {
    const observed = observeDisclosableWorkRecovery(
      reviewRecovery,
      canUseOriginalStore,
    );
    if (observed.status === "hidden") return hiddenResult;
    if (observed.status === "current") {
      latestRecovery = reviewRecovery;
      return { ...prepared, recoveryId: observed.id } as const;
    }
  }
  const applyReviewResume = (
    decision: WorkDecision & { status: "applying" | "applied" },
  ) => {
    const basis = decision.continuation;
    const appliedBy = decision.appliedBy;
    if (
      !basis?.reviewLimit ||
      !appliedBy ||
      decision.answer.selectedOption !== "resume" ||
      decision.applicationId !== decision.id ||
      workspace?.workspaceId !== basis.workspaceId
    )
      return;
    const input = { ...decision.basis, workspaceId: basis.workspaceId };
    const coordination = basis.coordination && {
      ...basis.coordination,
      workspaceId: basis.workspaceId,
    };
    return writeAuthorizedAttempt(
      effectAuthority,
      input.taskId,
      input.attemptId,
      input.workspaceId,
      (store, check) =>
        resumeWorkReview(
          store,
          input,
          check,
          {
            decisionId: decision.id,
            respondentPrincipalId: decision.respondentPrincipalId,
            requester: appliedBy,
            launchGeneration: basis.launchGeneration,
            ...(coordination && { coordination }),
          },
          (attempt) =>
            observeAttemptWriteRecovery(effectAuthority, input.taskId, [
              attempt,
            ]) === "none",
        ),
      decision.applicationId,
      "decision",
      { store: workspace, preserve },
    );
  };
  const notifyReviewResume = (
    decision: WorkDecision & { status: "applied" },
  ) => {
    const basis = decision.continuation;
    if (!basis || !resumeOwner?.canQueue || !canUseOriginalStore()) return;
    const coordination = basis.coordination && {
      ...basis.coordination,
      workspaceId: basis.workspaceId,
    };
    resumeOwner.onQueued({
      ...decision.basis,
      workspaceId: basis.workspaceId,
      previousLaunchGeneration: basis.launchGeneration,
      reviewDecisionId: decision.id,
      ...(coordination && { coordination }),
    });
  };
  if (prepared.status === "saved" && prepared.decision.status === "applied") {
    if (
      prepared.decision.continuation?.reviewLimit &&
      prepared.decision.answer.selectedOption === "resume" &&
      resumeOwner?.canQueue
    ) {
      const repeated = applyReviewResume(prepared.decision);
      if (repeated?.status === "queued") notifyReviewResume(prepared.decision);
      else if (repeated?.status === "unconfirmed") {
        if (!canUseOriginalStore()) return hiddenResult;
        if (!("recoveryId" in repeated)) return repeated;
        const { recoveryId, ...rest } = repeated;
        if (!recoveryId) return rest;
        const observed = observeRecovery(recoveryId);
        if (observed.status === "hidden") return hiddenResult;
        return observed.status === "current" ? repeated : rest;
      }
    }
    return canUseOriginalStore()
      ? ({ status: "applied", decision: prepared.decision } as const)
      : hiddenResult;
  }
  if (
    prepared.status === "unconfirmed" &&
    "applicationId" in prepared &&
    prepared.applicationId
  ) {
    const observed = readBoundDecisionForApplication(scope, id);
    if (
      observed.status === "available" &&
      observed.decision.status === "applying" &&
      observed.decision.applicationId === prepared.applicationId &&
      observed.decision.continuation
    ) {
      const recovery = findWorkDecisionApplicationRecovery(
        { ...fixed, purpose: "recovery" },
        {
          ...observed.decision.basis,
          workspaceId: observed.decision.continuation.workspaceId,
          decisionApplicationId: prepared.applicationId,
        },
      );
      const match = observeDisclosableWorkRecovery(
        recovery,
        canUseOriginalStore,
      );
      if (match.status === "hidden") return hiddenResult;
      if (match.status === "current") {
        latestRecovery = recovery;
        return { ...prepared, recoveryId: match.id } as const;
      }
    }
    return canUseOriginalStore() ? prepared : hiddenResult;
  }
  if (prepared.status !== "prepared") return prepared;
  const { decision } = prepared;
  const basis = decision.continuation;
  const option = decision.answer.selectedOption;
  if (basis?.reviewLimit && option === "resume" && !resumeOwner?.canQueue)
    return {
      status: "blocked",
      reason: "attempt_dispatch_unavailable",
    } as const;
  const unconfirmed = () =>
    canUseOriginalStore()
      ? ({
          status: "unconfirmed",
          decisionId: decision.id,
          applicationId: decision.applicationId,
        } as const)
      : hiddenResult;
  const appliedBy = decision.appliedBy;
  if (
    !basis ||
    !appliedBy ||
    workspace?.workspaceId !== basis.workspaceId ||
    (option !== "resume" && option !== "cancel") ||
    (basis.reviewLimit && decision.applicationId !== decision.id) ||
    !canUseOriginalStore()
  )
    return unconfirmed();
  const input = { ...decision.basis, workspaceId: basis.workspaceId };
  const bound = { store: workspace, preserve };
  const coordination = basis.coordination
    ? { ...basis.coordination, workspaceId: basis.workspaceId }
    : undefined;
  const result = basis.reviewLimit
    ? option === "resume"
      ? applyReviewResume(decision)
      : writeAuthorizedAttempt(
          effectAuthority,
          input.taskId,
          input.attemptId,
          input.workspaceId,
          (store, check) =>
            stopWorkReview(store, input, check, {
              decisionId: decision.id,
              respondentPrincipalId: decision.respondentPrincipalId,
              launchGeneration: basis.launchGeneration,
              ...(coordination && { coordination }),
            }),
          decision.applicationId,
          "decision",
          bound,
        )
    : coordination && option === "resume"
      ? writeAuthorizedObjectiveStep(
          fixed,
          coordination,
          input,
          (store, coordination, check, capture) =>
            resumeWorkObjective(
              store,
              coordination,
              input,
              check,
              capture,
              false,
              basis.launchGeneration,
              appliedBy,
            ),
          decision.applicationId,
          bound,
        )
      : option === "resume"
        ? writeAuthorizedAttempt(
            effectAuthority,
            input.taskId,
            input.attemptId,
            input.workspaceId,
            (store, check) =>
              continueWorkAttempt(
                store,
                input,
                check,
                basis.launchGeneration,
                appliedBy,
              ),
            decision.applicationId,
            "attempt",
            bound,
          )
        : writeAuthorizedAttempt(
            effectAuthority,
            input.taskId,
            input.attemptId,
            input.workspaceId,
            (store, check) =>
              cancelWaitingWork(
                store,
                input,
                check,
                basis.launchGeneration,
                coordination,
              ),
            decision.applicationId,
            "attempt",
            bound,
          );
  if (!canUseOriginalStore()) return hiddenResult;
  if (!result) return unconfirmed();
  if (result.status === "unconfirmed") {
    const pending = unconfirmed();
    if (
      !("applicationId" in pending) ||
      !("recoveryId" in result) ||
      !result.recoveryId
    )
      return pending;
    const observed = observeRecovery(result.recoveryId);
    if (observed.status === "hidden") return hiddenResult;
    return observed.status === "current"
      ? ({ ...pending, recoveryId: observed.id } as const)
      : pending;
  }
  if (
    result.status !== "blocked" &&
    result.status !== "queued" &&
    result.status !== "cancelled" &&
    result.status !== "review_stopped"
  )
    return unconfirmed();
  // 競合・観測不能では適用IDを失わない。終端の直後でも同じ判断で再試行する。
  if (
    basis.reviewLimit &&
    result.status === "blocked" &&
    result.reason !== "decision_basis_unavailable"
  )
    return result;
  const completion = completeContinuationDecisionApplication(
    scope,
    decision,
    result.status !== "blocked",
    result.status === "review_stopped" ? result.stoppedAt : undefined,
    preserveReviewLock,
  );
  if (completion.status !== "saved") {
    const observed = observeDisclosableWorkRecovery(
      reviewRecovery,
      canUseOriginalStore,
    );
    if (observed.status === "hidden") return hiddenResult;
    const pending = unconfirmed();
    if (observed.status !== "current" || !("applicationId" in pending))
      return pending;
    latestRecovery = reviewRecovery;
    return { ...pending, recoveryId: observed.id } as const;
  }
  if (!canUseOriginalStore()) return hiddenResult;
  if (result.status === "blocked") return result;
  if (completion.decision.status !== "applied") return unconfirmed();
  if (result.status === "queued" && option === "resume" && basis.reviewLimit)
    notifyReviewResume(completion.decision);
  else if (result.status === "queued" && option === "resume")
    resumeOwner?.onQueued({
      ...input,
      previousLaunchGeneration: basis.launchGeneration,
      ...(coordination && { coordination }),
    });
  return canUseOriginalStore()
    ? ({ status: "applied", decision: completion.decision } as const)
    : hiddenResult;
}
