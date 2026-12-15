/**
 * Task試行と独立レビューの保存値を検査・投影する。
 * @responsibility 保存済みの試行と独立レビューを照合し、内部の継続情報と終端で扱う結果を区別する。
 * @trace ARCH-000008
 * @boundary 値だけを扱い、保存ファイルや処置を発行しない。
 */
import { createHash } from "node:crypto";
import {
  isWorkspaceId,
  normalizeRepositoryRelativePath,
  isWorkUuid,
} from "../store/layout.ts";
import {
  encodeStateValue,
  isPrincipalId,
  isRecord,
  isResourceId,
  snapshotPlainArray,
  snapshotStateRecord,
} from "../store/value.ts";
import { inspectTaskExecutionSelections } from "../task/selection.ts";
import {
  isQueueItem,
  isWorkProcessIdentity,
  isWorkServerOwner,
} from "../workspace/identity.ts";
import type {
  WorkAttempt,
  WorkAttemptReview,
  WorkExecutorFailure,
  WorkRequester,
  WorkReviewDetails,
  WorkReviewFinding,
  WorkReviewResume,
  WorkReviewStop,
  WorkReviewWait,
} from "./types.ts";

const workAttemptReviewFields = new Set([
  "decision",
  "findingCount",
  "roundCount",
]);

export function captureWorkAttemptReview(
  value: unknown,
): WorkAttemptReview | null {
  const record = snapshotStateRecord(value, workAttemptReviewFields);
  if (
    !record ||
    (record.decision !== "approved" &&
      record.decision !== "changes_requested") ||
    typeof record.findingCount !== "number" ||
    !Number.isSafeInteger(record.findingCount) ||
    record.findingCount < 0 ||
    typeof record.roundCount !== "number" ||
    !Number.isSafeInteger(record.roundCount) ||
    record.roundCount < 0 ||
    (record.decision === "approved" && record.findingCount !== 0)
  )
    return null;
  return {
    decision: record.decision,
    findingCount: record.findingCount,
    roundCount: record.roundCount,
  };
}

const workReviewFindingFields = new Set([
  "severity",
  "path",
  "category",
  "criterionNumber",
  "message",
]);

function captureWorkReviewFinding(value: unknown): WorkReviewFinding | null {
  const finding = snapshotStateRecord(value, workReviewFindingFields);
  if (!finding) return null;
  const { severity, path, category, criterionNumber, message } = finding;
  if (
    (severity !== "critical" &&
      severity !== "high" &&
      severity !== "medium" &&
      severity !== "low" &&
      severity !== "info") ||
    typeof path !== "string" ||
    normalizeRepositoryRelativePath(path) !== path ||
    (category !== "acceptance_criterion_not_met" &&
      category !== "implementation_defect" &&
      category !== "verification_defect" &&
      category !== "security_or_authority_defect") ||
    typeof criterionNumber !== "number" ||
    !Number.isSafeInteger(criterionNumber) ||
    criterionNumber < 1 ||
    typeof message !== "string" ||
    message.trim() === "" ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(message)
  )
    return null;
  return { severity, path, category, criterionNumber, message };
}

export function captureWorkReviewFindings(value: unknown) {
  const stored = snapshotPlainArray(value, Number.MAX_SAFE_INTEGER);
  if (stored.status !== "ok") return null;
  const findings: WorkReviewFinding[] = [];
  for (const entry of stored.value) {
    const finding = captureWorkReviewFinding(entry);
    if (!finding) return null;
    findings.push(finding);
  }
  return Object.freeze(findings);
}

/** 所見の本文は証明側へ複製せず、元の結果と待機に保存する値を照合する。 */
export function workReviewFindingsDigest(
  findings: readonly WorkReviewFinding[],
) {
  return createHash("sha256").update(encodeStateValue(findings)).digest("hex");
}

const workReviewDetailsFields = new Set(["summary", "findings"]);

export function captureWorkReviewDetails(
  value: unknown,
): WorkReviewDetails | null {
  const record = snapshotStateRecord(value, workReviewDetailsFields);
  if (
    !record ||
    typeof record.summary !== "string" ||
    record.summary.trim() === "" ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(record.summary)
  )
    return null;
  const findings = captureWorkReviewFindings(record.findings);
  return findings ? { summary: record.summary, findings } : null;
}

/** 真正な完了と保存候補を照合する。技術記録や公開結果には持ち出さない。 */
export function workReviewDetailsDigest(details: WorkReviewDetails) {
  return createHash("sha256").update(encodeStateValue(details)).digest("hex");
}

const workExecutorFailureFields = new Set(["summary"]);

/** 実行役の失敗の報告を読む。本文は空白・制御文字を拒否し、本文なしの報告も受け付ける。 */
export function captureWorkExecutorFailure(
  value: unknown,
): WorkExecutorFailure | null {
  if (snapshotStateRecord(value, new Set<string>())) return {};
  const record = snapshotStateRecord(value, workExecutorFailureFields);
  if (
    !record ||
    typeof record.summary !== "string" ||
    record.summary.trim() === "" ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(record.summary)
  )
    return null;
  return { summary: record.summary };
}

/** 真正な完了と保存候補の失敗の報告を照合する。技術記録や公開結果には持ち出さない。 */
export function workExecutorFailureDigest(failure: WorkExecutorFailure) {
  return createHash("sha256").update(encodeStateValue(failure)).digest("hex");
}

const workReviewWaitFields = new Set([
  "decisionId",
  "respondentPrincipalId",
  "requestedAt",
  "review",
  "roundLimit",
  "selections",
  "findings",
]);

const workReviewWaitWithSummaryFields = new Set([
  ...workReviewWaitFields,
  "reviewSummary",
]);

/** 同じ試行の判断待ちだけに保持する。公開する終端要約や実行権限ではない。 */
export function captureWorkReviewWait(value: unknown): WorkReviewWait | null {
  const wait =
    snapshotStateRecord(value, workReviewWaitWithSummaryFields) ??
    snapshotStateRecord(value, workReviewWaitFields);
  if (!wait) return null;
  const { decisionId, respondentPrincipalId, requestedAt, roundLimit } = wait;
  const review = captureWorkAttemptReview(wait.review);
  const selections = inspectTaskExecutionSelections(wait.selections);
  const findings = captureWorkReviewFindings(wait.findings);
  const reviewDetails =
    wait.reviewSummary === undefined
      ? undefined
      : captureWorkReviewDetails({ summary: wait.reviewSummary, findings });
  if (
    !isResourceId(decisionId) ||
    !isPrincipalId(respondentPrincipalId) ||
    typeof requestedAt !== "string" ||
    new Date(requestedAt).toJSON() !== requestedAt ||
    typeof roundLimit !== "number" ||
    !Number.isSafeInteger(roundLimit) ||
    roundLimit < 1 ||
    review?.decision !== "changes_requested" ||
    review.roundCount < roundLimit ||
    review.roundCount % roundLimit !== 0 ||
    review.findingCount < 1 ||
    !selections ||
    selections.executor.purpose !== "task" ||
    selections.reviewer.purpose !== "task" ||
    findings?.length !== review.findingCount ||
    reviewDetails === null
  )
    return null;
  return {
    decisionId,
    respondentPrincipalId,
    requestedAt,
    review,
    roundLimit,
    selections,
    findings,
    ...(reviewDetails && { reviewSummary: reviewDetails.summary }),
  } as const;
}

const workReviewResumeFields = new Set([
  "wait",
  "previousLaunchGeneration",
  "ready",
]);

/** 同じ試行の再開に必要な、元判断の私有情報だけを保持する。 */
export function captureWorkReviewResume(
  input: unknown,
): WorkReviewResume | null {
  const value = snapshotStateRecord(input, workReviewResumeFields);
  const wait = captureWorkReviewWait(value?.wait);
  if (
    !wait ||
    !isResourceId(value?.previousLaunchGeneration) ||
    typeof value.ready !== "boolean" ||
    wait.review.roundCount >= Number.MAX_SAFE_INTEGER
  )
    return null;
  return {
    wait,
    previousLaunchGeneration: value.previousLaunchGeneration,
    ready: value.ready,
  } as const;
}

const workReviewStopFields = new Set(["decisionId", "stoppedAt"]);

function isWorkReviewStop(input: unknown): input is WorkReviewStop {
  const value = snapshotStateRecord(input, workReviewStopFields);
  return (
    !!value &&
    isResourceId(value.decisionId) &&
    typeof value.stoppedAt === "string" &&
    new Date(value.stoppedAt).toJSON() === value.stoppedAt
  );
}

const workFailureReason = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/u;

/** 失敗理由のコード形式。語彙は利用側が所有し、ここでは形と長さだけを検査する。 @trace ARCH-000008 */
export function isWorkFailureReason(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 96 &&
    workFailureReason.test(value)
  );
}

/** 公開する失敗理由。終端の失敗だけに付ける。 */
export function projectTerminalWorkFailure(
  attempt: Pick<WorkAttempt, "outcome" | "failureReason">,
): { failureReason?: string } {
  return attempt.outcome === "failed" && attempt.failureReason !== undefined
    ? { failureReason: attempt.failureReason }
    : {};
}

/** 保存側の継続情報を含めない終端結果。 */
export type TerminalWorkReview = {
  review?: WorkAttemptReview;
  reason?: "independent_review_not_approved" | "executor_reported_failure";
};

/**
 * 公開結果は停止理由と要約だけ。元判断との再照合情報は保存側に残す。
 * 実行役が失敗を報告した試行は、レビューに進まずに止まった理由として示す。理由の本文は含めない。
 */
export function projectTerminalWorkReview(
  attempt: Pick<
    WorkAttempt,
    "review" | "reviewStop" | "reviewRejected" | "executorFailure"
  >,
): TerminalWorkReview {
  return {
    ...(attempt.review && { review: attempt.review }),
    ...((attempt.reviewStop || attempt.reviewRejected) && {
      reason: "independent_review_not_approved" as const,
    }),
    ...(attempt.executorFailure && {
      reason: "executor_reported_failure" as const,
    }),
  };
}

export function isWorkDockerStageReference(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.startsWith("docker-task.") &&
    isWorkUuid(value.slice("docker-task.".length))
  );
}

function isWorkTechnicalLock(input: unknown, kind: "host" | "home") {
  return (
    isRecord(input) &&
    Object.keys(input).length === (kind === "host" ? 3 : 4) &&
    isWorkUuid(input.generation) &&
    typeof input.file === "string" &&
    /^-?[0-9]+:-?[0-9]+$/u.test(input.file) &&
    typeof input.directory === "string" &&
    /^-?[0-9]+:-?[0-9]+$/u.test(input.directory) &&
    (kind === "host" || isWorkDockerStageReference(input.recoveryId))
  );
}

const localRequesterFields = new Set(["kind", "principalId"]);
const sharedRequesterFields = new Set([
  "kind",
  "principalId",
  "accountBindingId",
  "gitHubBindingId",
  "repositoryBindingId",
  "repositoryRegistrationId",
]);

/** 開始者の形を項目まで固定して読む。資格情報や表示名は受け付けない。 */
export function captureWorkRequester(value: unknown): WorkRequester | null {
  const local = snapshotStateRecord(value, localRequesterFields);
  if (local)
    return local.kind === "local" && isPrincipalId(local.principalId)
      ? Object.freeze({ kind: "local", principalId: local.principalId })
      : null;
  const shared = snapshotStateRecord(value, sharedRequesterFields);
  if (
    shared?.kind !== "shared" ||
    !isPrincipalId(shared.principalId) ||
    !isResourceId(shared.accountBindingId) ||
    !isResourceId(shared.gitHubBindingId) ||
    !isResourceId(shared.repositoryBindingId) ||
    !isWorkUuid(shared.repositoryRegistrationId)
  )
    return null;
  return Object.freeze({
    kind: "shared",
    principalId: shared.principalId,
    accountBindingId: shared.accountBindingId,
    gitHubBindingId: shared.gitHubBindingId,
    repositoryBindingId: shared.repositoryBindingId,
    repositoryRegistrationId: shared.repositoryRegistrationId,
  });
}

export function isAttempt(value: unknown): value is WorkAttempt {
  if (!isRecord(value)) return false;
  // v0.22は未リリースのため、開始者のない記録は受け付けない。
  if (!captureWorkRequester(value.requester)) return false;
  const review =
    value.review === undefined
      ? undefined
      : captureWorkAttemptReview(value.review);
  const reviewDetails =
    value.reviewDetails === undefined
      ? undefined
      : captureWorkReviewDetails(value.reviewDetails);
  const resume =
    value.reviewResume === undefined
      ? undefined
      : captureWorkReviewResume(value.reviewResume);
  const executorFailure =
    value.executorFailure === undefined
      ? undefined
      : captureWorkExecutorFailure(value.executorFailure);
  return (
    isResourceId(value.id) &&
    isWorkspaceId(value.workspaceId) &&
    (review === undefined ||
      (review !== null &&
        value.state === "terminal" &&
        isResourceId(value.launchGeneration) &&
        (value.outcome !== "completed" || review.decision === "approved"))) &&
    (value.reviewWait === undefined ||
      (value.state === "paused" &&
        review === undefined &&
        !!captureWorkReviewWait(value.reviewWait))) &&
    (resume === undefined ||
      (resume !== null &&
        value.reviewWait === undefined &&
        (value.state === "accepted"
          ? value.launchGeneration === resume.previousLaunchGeneration
          : value.state === "dispatching" &&
            resume.ready &&
            value.launchGeneration !== resume.previousLaunchGeneration))) &&
    (reviewDetails === undefined ||
      (reviewDetails !== null &&
        review !== undefined &&
        review !== null &&
        reviewDetails.findings.length === review.findingCount)) &&
    (value.reviewStop === undefined ||
      (value.state === "terminal" &&
        value.outcome === "failed" &&
        review?.decision === "changes_requested" &&
        review.findingCount > 0 &&
        isWorkReviewStop(value.reviewStop))) &&
    (value.reviewRejected === undefined ||
      (value.reviewRejected === true &&
        value.reviewStop === undefined &&
        value.state === "terminal" &&
        value.outcome === "failed" &&
        review?.decision === "changes_requested")) &&
    (executorFailure === undefined ||
      (executorFailure !== null &&
        value.state === "terminal" &&
        value.outcome === "failed" &&
        isResourceId(value.launchGeneration) &&
        value.reviewDetails === undefined &&
        value.reviewStop === undefined &&
        value.reviewRejected === undefined &&
        value.failureReason === undefined)) &&
    (value.launchProcess === undefined ||
      (isResourceId(value.launchGeneration) &&
        isWorkProcessIdentity(value.launchProcess))) &&
    (value.launchOwner === undefined ||
      (isResourceId(value.launchGeneration) &&
        isWorkServerOwner(value.launchOwner))) &&
    (value.launchDispatch === undefined ||
      (value.launchOwner !== undefined &&
        isRecord(value.launchDispatch) &&
        Object.keys(value.launchDispatch).length === 2 &&
        typeof value.launchDispatch.file === "string" &&
        /^-?[0-9]+:-?[0-9]+$/u.test(value.launchDispatch.file) &&
        typeof value.launchDispatch.directory === "string" &&
        /^-?[0-9]+:-?[0-9]+$/u.test(value.launchDispatch.directory))) &&
    (value.launchHostOperation === undefined ||
      (value.launchOwner !== undefined &&
        typeof value.launchHostOperation === "string" &&
        /^OP-[0-9]{6,39}$/u.test(value.launchHostOperation))) &&
    (value.launchDockerStages === undefined ||
      (value.launchOwner !== undefined &&
        Array.isArray(value.launchDockerStages) &&
        (value.launchDockerStages.length === 0 ||
          value.launchHostOperation !== undefined) &&
        value.launchDockerStages.every(isWorkDockerStageReference) &&
        new Set(value.launchDockerStages).size ===
          value.launchDockerStages.length)) &&
    (value.technicalLocks === undefined ||
      (value.launchHostOperation !== undefined &&
        isRecord(value.technicalLocks) &&
        Object.keys(value.technicalLocks).every(
          (key) => key === "host" || key === "home",
        ) &&
        (value.technicalLocks.host === undefined ||
          isWorkTechnicalLock(value.technicalLocks.host, "host")) &&
        (value.technicalLocks.home === undefined ||
          (isWorkTechnicalLock(value.technicalLocks.home, "home") &&
            isRecord(value.technicalLocks.home) &&
            isWorkDockerStageReference(value.technicalLocks.home.recoveryId) &&
            Array.isArray(value.launchDockerStages) &&
            value.launchDockerStages.includes(
              value.technicalLocks.home.recoveryId,
            ))))) &&
    (value.dockerStartupPending === undefined ||
      (value.launchOwner !== undefined &&
        value.state === "dispatching" &&
        value.dockerStartupPending === true &&
        value.launchHostOperation === undefined)) &&
    (value.interruption === undefined ||
      (value.launchOwner !== undefined &&
        isRecord(value.interruption) &&
        Object.keys(value.interruption).every(
          (key) =>
            key === "generation" || key === "phase" || key === "resourceOwner",
        ) &&
        isResourceId(value.interruption.generation) &&
        value.interruption.generation !== value.launchGeneration &&
        (value.interruption.resourceOwner === undefined ||
          (isWorkServerOwner(value.interruption.resourceOwner) &&
            isWorkServerOwner(value.launchOwner) &&
            value.interruption.resourceOwner.hostId ===
              value.launchOwner.hostId &&
            value.interruption.resourceOwner.instanceId !==
              value.launchOwner.instanceId)) &&
        (value.state === "dispatching"
          ? value.interruption.phase === "recovering" ||
            value.interruption.phase === "unconfirmed"
          : value.state === "terminal" &&
            value.outcome === "interrupted" &&
            (value.interruption.phase === "settled" ||
              value.interruption.phase === "release_ready")))) &&
    ((value.origin === "task" &&
      value.coordination === undefined &&
      value.predecessor === undefined) ||
      (value.origin === "objective" &&
        isQueueItem(value.coordination) &&
        (value.predecessor === undefined || isQueueItem(value.predecessor)))) &&
    (value.failureReason === undefined ||
      (value.state === "terminal" &&
        value.outcome === "failed" &&
        isWorkFailureReason(value.failureReason) &&
        value.reviewStop === undefined &&
        value.reviewRejected === undefined)) &&
    ((value.state === "accepted" &&
      (value.launchGeneration === undefined ||
        isResourceId(value.launchGeneration))) ||
      ((value.state === "dispatching" || value.state === "paused") &&
        isResourceId(value.launchGeneration)) ||
      (value.state === "terminal" &&
        (isResourceId(value.launchGeneration) ||
          (value.launchGeneration === undefined &&
            (value.outcome === "cancelled" ||
              (value.outcome === "failed" &&
                value.failureReason !== undefined)))) &&
        (value.outcome === "completed" ||
          value.outcome === "failed" ||
          value.outcome === "cancelled" ||
          (value.outcome === "interrupted" &&
            (value.launchProcess !== undefined ||
              (value.launchOwner !== undefined &&
                isRecord(value.interruption) &&
                (value.interruption.phase === "settled" ||
                  value.interruption.phase === "release_ready")))))))
  );
}
