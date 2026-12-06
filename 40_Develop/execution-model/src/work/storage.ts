/**
 * 分割Work記録とWorkspace Queueの読取り・出版境界。
 * @responsibility 固定Path、保存領域、Workspaceと待機行列の整合を所有する。
 * @trace ARCH-000008
 * @boundary 新保存候補の内部I/O。現行Snapshotを読む経路には接続しない。
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import { opendir } from "node:fs/promises";
import path from "node:path";
import type { Lock, LockReference } from "@qual-lab/crdd-lock";
import { isPrincipalId, isResourceId } from "../identity/validation.ts";
import {
  encodeStateValue,
  isSha256Hex,
  snapshotPlainArray,
  snapshotStateRecord,
  stringArray,
} from "../record/values.ts";
import { normalizeRepositoryRelativePath } from "../repository/path.ts";
import { inspectTaskExecutionSelections } from "../selection.ts";
import { ExecutionStorageBlockedError } from "../storage/blocked-error.ts";
import {
  acquireWorkPreparationLock,
  executionStorageRoot,
  observeWorkDefinitionRepository,
  observeWorkRecoveryRepository,
  readExecutionStorageBinding,
  workPreparationLockName,
} from "../storage/lock.ts";
import {
  absent,
  encodeRecord,
  finishMatchingWorkPublication,
  publish,
  readWorkRecord,
  sameWorkFile,
  workFileIdentity,
} from "./codec.ts";
import type { WorkGraph } from "./graph.ts";
import {
  findQueueItemMatch,
  isWorkProcessIdentity,
  type QueueItem,
  queueItemKey,
  type WorkAttemptProcess,
  type WorkLaunchIdentity,
  type WorkProcessIdentity,
} from "./identity.ts";
import {
  acquireWorkLock,
  acquireWorkScopeLock,
  finishWorkLock,
  isWorkLockContention,
  observeWorkDispatchGeneration,
  scopeName,
  withWorkScope,
} from "./lock.ts";
import {
  decodeObjectiveDeletion,
  type ObjectiveDeletion,
} from "./objective-deletion.ts";
import { createWorkEvidence } from "./seal.ts";

/** 試行の独立レビューを、指摘の本文や実行権限を含めず記録する。 */
export type WorkAttemptReview = Readonly<{
  decision: "approved" | "changes_requested";
  findingCount: number;
  roundCount: number;
}>;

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

export type WorkReviewFinding = Readonly<{
  severity: "critical" | "high" | "medium" | "low" | "info";
  path: string;
  category:
    | "acceptance_criterion_not_met"
    | "implementation_defect"
    | "verification_defect"
    | "security_or_authority_defect";
  criterionNumber: number;
  message: string;
  messageSha256: string;
}>;

const workReviewFindingFields = new Set([
  "severity",
  "path",
  "category",
  "criterionNumber",
  "message",
  "messageSha256",
]);

function captureWorkReviewFinding(value: unknown): WorkReviewFinding | null {
  const finding = snapshotStateRecord(value, workReviewFindingFields);
  if (!finding) return null;
  const { severity, path, category, criterionNumber, message, messageSha256 } =
    finding;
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
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(message) ||
    !isSha256Hex(messageSha256)
  )
    return null;
  return { severity, path, category, criterionNumber, message, messageSha256 };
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

export type WorkReviewDetails = Readonly<{
  summary: string;
  findings: readonly WorkReviewFinding[];
}>;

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
export function captureWorkReviewWait(value: unknown) {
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

export type WorkReviewWait = NonNullable<
  ReturnType<typeof captureWorkReviewWait>
>;

const workReviewResumeFields = new Set([
  "wait",
  "previousLaunchGeneration",
  "ready",
]);

/** 同じ試行の再開に必要な、元判断の私有情報だけを保持する。 */
export function captureWorkReviewResume(input: unknown) {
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

export type WorkReviewResume = NonNullable<
  ReturnType<typeof captureWorkReviewResume>
>;

/** 元の判断だけがTaskの終端と自分の適用結果を結び直せる。所見本文は残さない。 */
type WorkReviewStop = Readonly<{ decisionId: string; stoppedAt: string }>;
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

export type WorkAttemptOutcome =
  | "completed"
  | "failed"
  | "cancelled"
  | "interrupted";

type Attempt = Readonly<{
  id: string;
  workspaceId: string;
  state: "accepted" | "dispatching" | "paused" | "terminal";
  launchGeneration?: string;
  launchProcess?: WorkProcessIdentity;
  outcome?: WorkAttemptOutcome;
  review?: WorkAttemptReview;
  reviewDetails?: WorkReviewDetails;
  reviewWait?: WorkReviewWait;
  reviewStop?: WorkReviewStop;
  reviewRejected?: true;
  reviewResume?: WorkReviewResume;
}> &
  (
    | Readonly<{ origin: "task"; coordination?: never; predecessor?: never }>
    | Readonly<{
        origin: "objective";
        coordination: QueueItem;
        predecessor?: QueueItem;
      }>
  );

type Task = Readonly<{
  id: string;
  objectiveId: string | null;
  definition: WorkTaskDefinition;
  attempts: readonly Attempt[];
}>;

/** 公開結果は停止理由と要約だけ。元判断との再照合情報は保存側に残す。 */
export function projectTerminalWorkReview(
  attempt: Pick<Attempt, "review" | "reviewStop" | "reviewRejected">,
) {
  return {
    ...(attempt.review && { review: attempt.review }),
    ...((attempt.reviewStop || attempt.reviewRejected) && {
      reason: "independent_review_not_approved" as const,
    }),
  };
}

/** 起動元の情報は引渡し中の試行に限って観測側へ渡す。 */
export function readWorkAttemptProcess(
  store: Readonly<{ binding: string; check: () => boolean }>,
  taskId: string,
  attempt: Attempt,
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

type WorkObjectiveDefinition = Readonly<{
  milestoneId?: string;
  purpose: string;
  acceptanceCriteria: readonly string[];
}>;

type WorkTaskDefinition = Readonly<{
  instruction: string;
  acceptanceCriteria: readonly string[];
  allowedPaths: readonly string[];
  readPaths: readonly string[];
}>;

export type ObjectiveCoordination = Readonly<{
  objectiveId: string;
  workspaceId: string;
  first: QueueItem;
}>;

type Objective = Readonly<{
  id: string;
  definition: WorkObjectiveDefinition;
  deleting?: ObjectiveDeletion;
}> &
  WorkGraph &
  (
    | Readonly<{ state: "idle" }>
    | Readonly<{
        state: "waiting" | "running" | "paused" | "ended";
        workspaceId: string;
        first: QueueItem;
      }>
  );

const workspaceUuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
const windowsReserved = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/iu;
const objectiveDefinitionKeys = new Set(["purpose", "acceptanceCriteria"]);
const taskDefinitionKeys = new Set([
  "instruction",
  "acceptanceCriteria",
  "allowedPaths",
  "readPaths",
]);
const taskRecordKeys = new Set(["id", "objectiveId", "definition", "attempts"]);
const objectiveDefinitionWithMilestoneKeys = new Set([
  ...objectiveDefinitionKeys,
  "milestoneId",
]);
function isWorkMilestoneId(value: unknown): value is string {
  return isResourceId(value) && value !== "current" && value !== "none";
}

export function isWorkMilestoneFilter(value: unknown): boolean {
  return value === undefined || value === "none" || isWorkMilestoneId(value);
}

export function matchesWorkMilestone(
  filter: string | undefined,
  milestoneId: string | undefined,
): boolean {
  return (
    filter === undefined ||
    (filter === "none" ? milestoneId === undefined : milestoneId === filter)
  );
}

function definitionText(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value)
  );
}

function definitionList(value: unknown, kind: "text" | "path") {
  const snapshot = snapshotPlainArray(value, Number.MAX_SAFE_INTEGER);
  if (snapshot.status !== "ok" || !stringArray(snapshot.value)) return null;
  const items = snapshot.value;
  return items.every((item) =>
    kind === "text"
      ? definitionText(item)
      : !/^[A-Za-z]:/u.test(item) &&
        normalizeRepositoryRelativePath(item) === item,
  )
    ? Object.freeze(items)
    : null;
}

export function captureWorkObjectiveDefinition(
  value: unknown,
): WorkObjectiveDefinition | null {
  const record =
    snapshotStateRecord(value, objectiveDefinitionWithMilestoneKeys) ??
    snapshotStateRecord(value, objectiveDefinitionKeys);
  if (!record || !definitionText(record.purpose)) return null;
  const milestoneId = "milestoneId" in record ? record.milestoneId : null;
  if (milestoneId !== null && !isWorkMilestoneId(milestoneId)) return null;
  const acceptanceCriteria = definitionList(record.acceptanceCriteria, "text");
  if (!acceptanceCriteria?.length) return null;
  return Object.freeze({
    purpose: record.purpose,
    acceptanceCriteria,
    ...(milestoneId !== null && { milestoneId }),
  });
}

export function captureWorkTaskDefinition(
  value: unknown,
): WorkTaskDefinition | null {
  const record = snapshotStateRecord(value, taskDefinitionKeys);
  if (!record || !definitionText(record.instruction)) return null;
  const acceptanceCriteria = definitionList(record.acceptanceCriteria, "text");
  const allowedPaths = definitionList(record.allowedPaths, "path");
  const readPaths = definitionList(record.readPaths, "path");
  if (!acceptanceCriteria?.length || !allowedPaths?.length || !readPaths)
    return null;
  return Object.freeze({
    instruction: record.instruction,
    acceptanceCriteria,
    allowedPaths,
    readPaths,
  });
}

/** 正本がまだない作成途中の行を、件数と続きの判定に含めない。 @trace ARCH-000008 */
export function readWorkRecordPage<T>(
  directory: string,
  limit: number,
  cursor: string | undefined,
  read: (file: string, id: string) => T | null,
): { rows: T[]; continuation: string | null } {
  const ids = new Map<string, string>();
  for (const name of fs.readdirSync(directory)) {
    if (!name.endsWith(".json")) continue;
    const id = name.slice(0, -5);
    if (!usableRecordId(id)) throw Error("work_record_directory_unconfirmed");
    const normalized = id.toLowerCase();
    const existing = ids.get(normalized);
    if (existing && existing !== id)
      throw Error("work_record_directory_unconfirmed");
    ids.set(normalized, id);
  }
  const candidates = [...ids.values()]
    .sort()
    .filter((id) => cursor === undefined || id > cursor);
  const rows: T[] = [];
  let last: string | null = null;
  for (const id of candidates) {
    const file = path.join(directory, `${id}.json`);
    const row = read(file, id);
    if (row === null) continue;
    if (rows.length === limit) return { rows, continuation: last };
    rows.push(row);
    last = id;
  }
  return { rows, continuation: null };
}

export function usableRecordId(value: unknown): value is string {
  return isResourceId(value) && !windowsReserved.test(value);
}

export function isWorkspaceId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    (value === "direct" || workspaceUuid.test(value))
  );
}

function directoryIdentity(directory: string) {
  const current = fs.lstatSync(directory, { bigint: true });
  if (!current.isDirectory() || fs.realpathSync.native(directory) !== directory)
    throw new Error("work_directory_unconfirmed");
  return `${current.dev}:${current.ino}:${current.birthtimeNs}`;
}

/** 現在の作業保存の存在、不存在、観測不能を区別する。 @trace ARCH-000008 */
export function observeWorkStorageLayout(
  repository: Readonly<{
    repositoryRoot: string;
    revalidate: () => boolean;
  }>,
) {
  try {
    const area = executionStorageRoot(repository.repositoryRoot);
    if (absent(area))
      return repository.revalidate() && absent(area)
        ? "uninitialized"
        : "unknown";
    const identity = directoryIdentity(area);
    const works = path.join(area, "works");
    if (!absent(works))
      return repository.revalidate() && directoryIdentity(area) === identity
        ? "work"
        : "unknown";
    return repository.revalidate() &&
      directoryIdentity(area) === identity &&
      absent(works)
      ? "uninitialized"
      : "unknown";
  } catch {
    return "unknown";
  }
}

/** 現行の技術記録だけが残った保存先を新品とみなさない。 @trace ARCH-000008 */
export function observeWorkTechnicalRecoveryLayout(
  repository: Parameters<typeof observeWorkStorageLayout>[0],
) {
  const layout = observeWorkStorageLayout(repository);
  if (layout !== "uninitialized") return layout;
  const directory = path.join(
    executionStorageRoot(repository.repositoryRoot),
    "recovery",
  );
  const technicalRecordsAbsent = () => {
    if (absent(directory)) return true;
    const before = directoryIdentity(directory);
    return (
      !fs.readdirSync(directory).some((name) => {
        const key = name.toLowerCase();
        return (
          key.startsWith("docker-repair.") ||
          key.startsWith("docker-task.") ||
          key.startsWith("host-operation.") ||
          key === "docker-restart-admission.json" ||
          key === "docker-restart-admission.json.pending"
        );
      }) && directoryIdentity(directory) === before
    );
  };
  try {
    return technicalRecordsAbsent() &&
      observeWorkStorageLayout(repository) === "uninitialized" &&
      technicalRecordsAbsent()
      ? "uninitialized"
      : "unknown";
  } catch {
    return "unknown";
  }
}

/** 同じ初回準備条件を、読取り診断と準備Writerから使う。 @trace ARCH-000008 */
export function canPrepareWorkMaintenanceStorage(
  root: string,
  lockHeld: boolean,
) {
  const area = executionStorageRoot(root);
  const recovery = path.join(area, "recovery");
  const onlyPreparationFiles = (directory: string, mayContainLock: boolean) => {
    if (absent(directory)) return true;
    directoryIdentity(directory);
    return fs.readdirSync(directory).every((entry) => {
      if (mayContainLock && entry === workPreparationLockName) return true;
      if (entry !== ".gitkeep") return false;
      const marker = fs.lstatSync(path.join(directory, entry));
      return marker.isFile() && marker.nlink === 1 && marker.size === 0;
    });
  };
  try {
    const initial = absent(area) ? null : directoryIdentity(area);
    return (
      absent(path.join(area, "works")) &&
      (absent(recovery) ||
        (!!directoryIdentity(recovery) &&
          fs.readdirSync(recovery).length === 0)) &&
      onlyPreparationFiles(path.join(area, "workspaces"), false) &&
      onlyPreparationFiles(path.join(area, "lock"), lockHeld) &&
      (initial === null ? absent(area) : directoryIdentity(area) === initial)
    );
  } catch {
    return false;
  }
}

/** 診断や修復の新規発行に使用可能な分割保存かを観測する。 @trace ARCH-000008 */
export function observeWorkMaintenanceStorage(access: unknown) {
  const repository = observeWorkRecoveryRepository(access);
  if (!repository) return "unknown";
  const layout = observeWorkTechnicalRecoveryLayout(repository);
  if (layout === "unknown") return layout;
  try {
    const root = executionStorageRoot(repository.repositoryRoot);
    if (layout === "uninitialized") {
      return canPrepareWorkMaintenanceStorage(
        repository.repositoryRoot,
        false,
      ) && repository.revalidate()
        ? "empty"
        : "unknown";
    }
    const area = observePreparedWorkStore(repository.repositoryRoot, [
      path.join(root, "recovery"),
    ]);
    if (
      area.binding === repository.repositoryBinding &&
      repository.revalidate() &&
      area.check() &&
      area.directIsCurrent() &&
      absent(path.join(root, "lock", workPreparationLockName))
    )
      return "work";
  } catch {
    return "unknown";
  }
  return "unknown";
}

const recoveryObservationLocks =
  createWorkEvidence<
    Readonly<{
      binding: string;
      recoveryId: string;
      locks: readonly LockReference[];
    }>
  >();

/** 照会時の解放不明を、照会対象の処置許可とは別に保持する。 @trace ARCH-000008 */
export function retainWorkRecoveryReadLocks<T extends object>(
  result: T,
  binding: string,
  recoveryId: string,
  locks: readonly LockReference[],
): T {
  if (locks.length)
    recoveryObservationLocks.seal(result, {
      binding,
      recoveryId,
      locks: Object.freeze([...locks]),
    });
  return result;
}

/** 現在の回復認可と元の結果が一致する場合だけ照会自身のロック参照を返す。 @trace ARCH-000008 */
export function observeWorkRecoveryReadLocks(access: unknown, result: object) {
  return (
    recoveryObservationLocks.reveal(result, (captured) => {
      const repository = observeWorkRecoveryRepository(access);
      return repository?.repositoryBinding === captured.binding &&
        repository.revalidate()
        ? { recoveryId: captured.recoveryId, locks: captured.locks }
        : null;
    }) ?? null
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAttempt(value: unknown): value is Attempt {
  if (!isRecord(value)) return false;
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
    (value.launchProcess === undefined ||
      (isResourceId(value.launchGeneration) &&
        isWorkProcessIdentity(value.launchProcess))) &&
    ((value.origin === "task" &&
      value.coordination === undefined &&
      value.predecessor === undefined) ||
      (value.origin === "objective" &&
        isQueueItem(value.coordination) &&
        (value.predecessor === undefined || isQueueItem(value.predecessor)))) &&
    ((value.state === "accepted" &&
      (value.launchGeneration === undefined ||
        isResourceId(value.launchGeneration))) ||
      ((value.state === "dispatching" || value.state === "paused") &&
        isResourceId(value.launchGeneration)) ||
      (value.state === "terminal" &&
        (isResourceId(value.launchGeneration) ||
          (value.outcome === "cancelled" &&
            value.launchGeneration === undefined)) &&
        (value.outcome === "completed" ||
          value.outcome === "failed" ||
          value.outcome === "cancelled" ||
          (value.outcome === "interrupted" &&
            value.launchProcess !== undefined))))
  );
}

function isQueueItem(value: unknown): value is QueueItem {
  return (
    isRecord(value) &&
    usableRecordId(value.taskId) &&
    isResourceId(value.attemptId)
  );
}

function isDependency(
  value: unknown,
): value is NonNullable<Objective["dependencies"]>[number] {
  return (
    isRecord(value) &&
    usableRecordId(value.taskId) &&
    usableRecordId(value.requires) &&
    value.taskId.toLowerCase() !== value.requires.toLowerCase()
  );
}

export class WorkMembershipChanged extends Error {}

/** Objectiveの索引のうち、確定済みの所属Taskだけを同じ順序で読む。 */
export function readIndexedWorkGraph(
  store: { taskFile(id: string): string },
  objective: Objective,
  purpose: "coordination" | "definition" = "coordination",
  checkedTask?: ReturnType<typeof loadTask>,
) {
  const tasks = objective.taskIds.flatMap((taskId) => {
    // 同じ所属ロックで確認した元のTaskは、その書込みの再入場でも使う。
    let loaded = checkedTask?.task.id === taskId ? checkedTask : undefined;
    if (!loaded) {
      const file = store.taskFile(taskId);
      const missing = absent(file);
      if (purpose !== "definition" && !absent(`${file}.pending`))
        throw Error("task_pending");
      if (missing) return [];
      loaded = loadTask(file, taskId, true);
    }
    if (loaded.task.objectiveId !== objective.id)
      throw new WorkMembershipChanged();
    return [loaded];
  });
  const taskIds = tasks.map(({ task }) => task.id);
  const present = new Set(taskIds);
  const dependencies = (objective.dependencies ?? []).filter(({ taskId }) =>
    present.has(taskId),
  );
  const indexed = new Set(objective.taskIds);
  if (
    dependencies.some(
      ({ requires }) => indexed.has(requires) && !present.has(requires),
    )
  )
    throw Error("task_dependency_unconfirmed");
  return { tasks, graph: { taskIds, dependencies } };
}

export function captureWorkGraph(taskIds: unknown, dependencies: unknown) {
  const members = snapshotPlainArray(taskIds, Number.MAX_SAFE_INTEGER);
  const edges = snapshotPlainArray(dependencies, Number.MAX_SAFE_INTEGER);
  if (
    members.status !== "ok" ||
    !members.value.every(usableRecordId) ||
    edges.status !== "ok"
  )
    return null;
  const exact = new Set(members.value);
  const folded = new Set(members.value.map((id) => id.toLowerCase()));
  if (members.value.length !== folded.size) return null;
  const pairs = new Set<string>();
  const graph: NonNullable<Objective["dependencies"]>[number][] = [];
  for (const item of edges.value) {
    const edge = snapshotStateRecord(item, dependencyKeys);
    if (
      !isDependency(edge) ||
      !exact.has(edge.taskId) ||
      (!exact.has(edge.requires) && folded.has(edge.requires.toLowerCase()))
    )
      return null;
    const key = `${edge.taskId}\0${edge.requires}`;
    if (pairs.has(key)) return null;
    pairs.add(key);
    graph.push(Object.freeze({ taskId: edge.taskId, requires: edge.requires }));
  }
  return Object.freeze({
    taskIds: members.value,
    dependencies: Object.freeze(graph),
  });
}
const dependencyKeys = new Set(["taskId", "requires"]);

export function loadTask(
  file: string,
  id: string,
  includeDeleting = false,
  captureIdentity?: (identity: string) => void,
) {
  const { bytes, value } = readWorkRecord(file, 1n, captureIdentity);
  const record = snapshotStateRecord(value, taskRecordKeys);
  const definition = record && captureWorkTaskDefinition(record.definition);
  if (
    !record ||
    record.id !== id ||
    !definition ||
    !(record.objectiveId === null || usableRecordId(record.objectiveId)) ||
    !Array.isArray(record.attempts) ||
    !record.attempts.every(isAttempt) ||
    new Set(record.attempts.map((attempt) => attempt.id)).size !==
      record.attempts.length ||
    record.attempts.filter((attempt) => attempt.state !== "terminal").length > 1
  )
    throw new Error("work_task_unconfirmed");
  const task: Task = {
    id,
    objectiveId: record.objectiveId,
    definition,
    attempts: record.attempts,
  };
  if (!includeDeleting && taskOwnerIsDeleting(file, task.objectiveId))
    throw Error("work_objective_deletion_pending");
  return { bytes, task };
}

export function taskOwnerIsDeleting(
  taskFile: string,
  objectiveId: string | null,
) {
  if (objectiveId === null) return false;
  const owner = path.join(
    path.dirname(path.dirname(taskFile)),
    "objectives",
    `${objectiveId}.json`,
  );
  return (
    !absent(owner) &&
    loadObjective(owner, objectiveId, true).objective.deleting !== undefined
  );
}

export function loadObjective(
  file: string,
  id: string,
  includeDeleting = false,
) {
  const { bytes, value } = readWorkRecord(file);
  const definition =
    isRecord(value) && captureWorkObjectiveDefinition(value.definition);
  if (
    !isRecord(value) ||
    value.id !== id ||
    !definition ||
    !Array.isArray(value.taskIds)
  )
    throw new Error("work_objective_unconfirmed");
  const { dependencies } = value;
  const deleting = Object.hasOwn(value, "deleting")
    ? decodeObjectiveDeletion(value.deleting)
    : undefined;
  if (
    deleting &&
    (!includeDeleting || (value.state !== "idle" && value.state !== "ended"))
  )
    throw Error("work_objective_deletion_pending");
  const graph = captureWorkGraph(
    value.taskIds,
    dependencies === undefined ? [] : dependencies,
  );
  if (!graph) throw new Error("work_graph_unconfirmed");
  const fields = {
    ...value,
    id,
    definition,
    taskIds: graph.taskIds,
    ...(dependencies !== undefined && { dependencies: graph.dependencies }),
    ...(deleting && { deleting }),
  };
  if (value.state === "idle") {
    const objective: Objective = { ...fields, state: value.state };
    return { bytes, objective };
  }
  if (
    (value.state !== "waiting" &&
      value.state !== "running" &&
      value.state !== "paused" &&
      value.state !== "ended") ||
    !isWorkspaceId(value.workspaceId) ||
    !isQueueItem(value.first) ||
    (value.state !== "ended" && !fields.taskIds.includes(value.first.taskId))
  )
    throw new Error("work_objective_unconfirmed");
  const objective: Objective = {
    ...fields,
    state: value.state,
    workspaceId: value.workspaceId,
    first: value.first,
  };
  return { bytes, objective };
}

/** Queueのexact Itemと物理名の別表記を区別する。 @trace ARCH-000008 */
export function readQueue(file: string) {
  const { bytes, value } = readWorkRecord(file);
  if (
    !Array.isArray(value) ||
    !value.every(isQueueItem) ||
    new Set(value.map(queueItemKey)).size !== value.length
  )
    throw new Error("queue_invalid");
  return { bytes, queue: value };
}

type WorkPreparationFailure = Readonly<
  Pick<
    ExecutionStorageBlockedError,
    | "reason"
    | "effectIssued"
    | "effectStateUnknown"
    | "cleanupConfirmed"
    | "retryAllowed"
    | "recoveryReference"
  >
>;

/** 導入ひな型の空ファイルは保存状態ではない。既知のDirect以外は処置しない。 */
function workspacePreparationHasOnly(
  workspaces: string,
  expected: "direct" | "direct.pending",
) {
  return fs.readdirSync(workspaces).every((name) => {
    if (name === expected) return true;
    if (name !== ".gitkeep") return false;
    const marker = fs.lstatSync(path.join(workspaces, name));
    return marker.isFile() && marker.nlink === 1 && marker.size === 0;
  });
}

/** 初回作成は空の準備途中だけを補完する。作業・途中版・観測不能を空とみなさない。 */
function canPrepareFirstWorkWrite(
  area: string,
  works: string,
  workspaces: string,
  direct: string,
) {
  try {
    if (!absent(area)) directoryIdentity(area);
    const recovery = path.join(area, "recovery");
    if (!absent(recovery)) directoryIdentity(recovery);
    const workDirectories = new Set(["tasks", "objectives", "decisions"]);
    if (!absent(works)) {
      directoryIdentity(works);
      for (const entry of fs.readdirSync(works)) {
        if (!workDirectories.has(entry)) return false;
        const directory = path.join(works, entry);
        directoryIdentity(directory);
        if (fs.readdirSync(directory).length !== 0) return false;
      }
    }
    if (!absent(workspaces)) {
      directoryIdentity(workspaces);
      if (!workspacePreparationHasOnly(workspaces, "direct")) return false;
    }
    if (absent(direct)) return true;
    directoryIdentity(direct);
    const files = fs.readdirSync(direct);
    return (
      files.length === 1 &&
      files[0] === "queue.json" &&
      readQueue(path.join(direct, "queue.json")).queue.length === 0
    );
  } catch {
    return false;
  }
}

/**
 * 既存の初期化排他の下で、新しい保存領域の所有を確定する。
 * @trace ARCH-000008
 * @precondition 起動側が対象Repositoryと初期化許可を確定し、過去版の書込みを停止済み。
 * @postcondition 中断後は同じ領域だけを再確認し、他方式の読込み・削除・移行を行わない。
 */
export function prepareWorkStorage(
  root: string,
  revalidate: () => boolean = () => true,
  prepareDirectory?: () => boolean,
  observeArea?: (identity: string) => void,
  mode: "initialize" | "first_write" | "recover_direct" = "initialize",
  confirmFirstPlacement?: (held: boolean) => boolean,
): Readonly<
  | { status: "ready" }
  | { status: "blocked"; preparation?: WorkPreparationFailure }
  | {
      status: "unconfirmed";
      reference?: LockReference;
      preparation?: WorkPreparationFailure;
    }
> {
  const binding = readExecutionStorageBinding(root);
  if (!binding || !revalidate()) return { status: "blocked" };
  const area = executionStorageRoot(root);
  const works = path.join(area, "works");
  const workspaces = path.join(area, "workspaces");
  const direct = path.join(workspaces, "direct");
  const pending = `${direct}.pending`;
  if (
    mode === "first_write" &&
    (!canPrepareFirstWorkWrite(area, works, workspaces, direct) ||
      confirmFirstPlacement?.(false) === false)
  )
    return { status: "blocked" };
  if (mode === "recover_direct") {
    try {
      for (const directory of [
        area,
        path.join(area, "lock"),
        works,
        workspaces,
        pending,
      ])
        directoryIdentity(directory);
      if (!absent(direct)) return { status: "blocked" };
    } catch {
      return { status: "blocked" };
    }
  }
  const held = acquireWorkPreparationLock(
    binding,
    root,
    observeArea,
    mode !== "recover_direct",
  );
  if (held.status !== "acquired") {
    if (held.cleanupConfirmed && held.descriptorClosed)
      return { status: "blocked" };
    return held.reference
      ? { status: "unconfirmed", reference: held.reference }
      : { status: "unconfirmed" };
  }
  const { lock } = held;
  let result: "ready" | "blocked" | "unconfirmed" = "blocked";
  let effectIssued = false;
  let preparation: WorkPreparationFailure | undefined;
  try {
    const areaIdentity = directoryIdentity(area);
    const assertCurrent = () => {
      if (
        !lock.assertLive() ||
        !revalidate() ||
        directoryIdentity(area) !== areaIdentity ||
        !readExecutionStorageBinding(root, binding)
      )
        throw new Error("work_storage_ownership_unconfirmed");
    };
    assertCurrent();
    if (
      mode === "first_write" &&
      (!canPrepareFirstWorkWrite(area, works, workspaces, direct) ||
        confirmFirstPlacement?.(true) === false)
    )
      throw new Error("work_storage_already_used");
    if (
      mode === "recover_direct" &&
      (absent(works) || !absent(direct) || absent(pending))
    )
      throw new Error("work_direct_queue_unconfirmed");
    if (mode !== "recover_direct" && absent(works)) {
      if (prepareDirectory) {
        // 初回だけ、Gitプロセスを起動しない既存の除外ファイル準備を行う。
        effectIssued = true;
        if (prepareDirectory() !== true)
          throw new Error("work_directory_preparation_unconfirmed");
      }
      assertCurrent();
      effectIssued = true;
      fs.mkdirSync(works, { mode: 0o700 });
    }
    const ownership = directoryIdentity(works);
    if (absent(direct)) {
      assertCurrent();
      const tasks = path.join(works, "tasks");
      const objectives = path.join(works, "objectives");
      const decisions = path.join(works, "decisions");
      if (mode !== "recover_direct" && !absent(tasks)) {
        directoryIdentity(tasks);
        if (fs.readdirSync(tasks).length !== 0)
          throw new Error("work_direct_queue_unconfirmed");
      }
      if (mode !== "recover_direct" && absent(workspaces)) {
        effectIssued = true;
        fs.mkdirSync(workspaces, { mode: 0o700 });
      }
      const parent = directoryIdentity(workspaces);
      const recovery = path.join(area, "recovery");
      const recoveryIdentity =
        mode === "recover_direct" && !absent(recovery)
          ? directoryIdentity(recovery)
          : null;
      if (mode !== "recover_direct") {
        effectIssued = true;
        fs.mkdirSync(pending, { mode: 0o700 });
      }
      const preparedDirect = directoryIdentity(pending);
      const check = () => {
        assertCurrent();
        return (
          directoryIdentity(works) === ownership &&
          directoryIdentity(workspaces) === parent &&
          directoryIdentity(pending) === preparedDirect &&
          absent(direct) &&
          (mode !== "recover_direct" ||
            (absent(tasks) &&
              absent(objectives) &&
              absent(decisions) &&
              (recoveryIdentity === null
                ? absent(recovery)
                : directoryIdentity(recovery) === recoveryIdentity)))
        );
      };
      const queue = path.join(pending, "queue.json");
      if (mode === "recover_direct") {
        const version = workFileIdentity(queue);
        const empty = encodeRecord([]);
        const contents = fs.readdirSync(pending);
        if (
          !workspacePreparationHasOnly(workspaces, "direct.pending") ||
          contents.length !== 1 ||
          contents[0] !== "queue.json" ||
          !sameWorkFile(queue, version, empty) ||
          !check()
        )
          throw new Error("work_direct_queue_unconfirmed");
        effectIssued = true;
        fs.renameSync(pending, direct);
        if (
          directoryIdentity(direct) !== preparedDirect ||
          !sameWorkFile(path.join(direct, "queue.json"), version, empty)
        )
          throw new Error("work_direct_queue_unconfirmed");
      } else {
        publish(queue, null, [], check);
        if (!check()) throw new Error("work_direct_queue_unconfirmed");
        fs.renameSync(pending, direct);
      }
    }
    if (mode === "recover_direct" && !effectIssued)
      throw new Error("work_direct_queue_unconfirmed");
    const directIdentity = directoryIdentity(direct);
    if (
      !absent(`${direct}.pending`) ||
      !absent(path.join(direct, "queue.json.pending"))
    )
      throw new Error("work_direct_queue_unconfirmed");
    readQueue(path.join(direct, "queue.json"));
    // Workの子領域が見える前に、Directの待機行列を確定する。
    const prepared = new Map<string, string>();
    for (const directory of [
      path.join(area, "recovery"),
      path.join(works, "objectives"),
      path.join(works, "tasks"),
      path.join(works, "decisions"),
    ]) {
      if (absent(directory)) {
        assertCurrent();
        if (directoryIdentity(works) !== ownership)
          throw new Error("work_storage_ownership_unconfirmed");
        effectIssued = true;
        fs.mkdirSync(directory, { mode: 0o700 });
      }
      prepared.set(directory, directoryIdentity(directory));
    }
    assertCurrent();
    if (
      directoryIdentity(works) === ownership &&
      directoryIdentity(direct) === directIdentity &&
      [...prepared].every(
        ([directory, identity]) => directoryIdentity(directory) === identity,
      )
    )
      result = "ready";
    else if (effectIssued) result = "unconfirmed";
  } catch (error) {
    if (error instanceof ExecutionStorageBlockedError) {
      preparation = Object.freeze({
        reason: error.reason,
        effectIssued: error.effectIssued,
        effectStateUnknown: error.effectStateUnknown,
        cleanupConfirmed: error.cleanupConfirmed,
        retryAllowed: error.retryAllowed,
        recoveryReference: error.recoveryReference,
      });
    }
    if (effectIssued) result = "unconfirmed";
  }
  const released = finishWorkLock(lock).status === "released";
  if (
    released &&
    preparation &&
    !preparation.effectIssued &&
    !preparation.effectStateUnknown &&
    preparation.cleanupConfirmed &&
    preparation.recoveryReference === null
  )
    return { status: "blocked", preparation };
  if (!released || preparation)
    return {
      status: "unconfirmed",
      ...(!released && { reference: lock.reference }),
      ...(preparation && { preparation }),
    };
  return {
    status: result === "ready" && !revalidate() ? "unconfirmed" : result,
  };
}

/** 現在観測した標準形式の空Queueだけを明示回復で公開する。 @trace ARCH-000008 */
export function recoverDirectWorkInitialization(access: unknown) {
  const authority = observeWorkRecoveryRepository(access);
  if (!authority) return { status: "blocked" } as const;
  return prepareWorkStorage(
    authority.repositoryRoot,
    authority.revalidate,
    undefined,
    undefined,
    "recover_direct",
  );
}

/** 新保存の固定Pathと保存実体を借りる。通常操作で初回の共通排他は取得しない。 @trace ARCH-000008 */
export function observeWorkStorageArea(
  root: string,
  directories: readonly string[],
) {
  const area = executionStorageRoot(root);
  const works = path.join(area, "works");
  const binding = readExecutionStorageBinding(root);
  if (!binding) throw new Error("work_storage_unavailable");
  const owned = [
    ...new Set([
      area,
      works,
      path.join(works, "objectives"),
      path.join(works, "tasks"),
      ...directories,
    ]),
  ];
  const identities = owned.map(directoryIdentity);
  const check = () =>
    readExecutionStorageBinding(root, binding) === binding &&
    owned.every(
      (directory, index) => directoryIdentity(directory) === identities[index],
    );
  return { binding, check };
}

export function observeWorkRecords(
  root: string,
  directories: readonly string[] = [],
) {
  const candidate = executionStorageRoot(root);
  const tasks = path.join(candidate, "works", "tasks");
  const objectives = path.join(candidate, "works", "objectives");
  const lockDirectory = path.join(candidate, "lock");
  return {
    ...observeWorkStorageArea(root, [
      candidate,
      tasks,
      objectives,
      lockDirectory,
      ...directories,
    ]),
    lockDirectory,
    objectives,
    tasks,
    taskFile: (id: string) => path.join(tasks, `${id}.json`),
    objectiveFile: (id: string) => path.join(objectives, `${id}.json`),
  };
}

export type WorkDispatchLockObservation =
  | Readonly<{ status: "matching"; name: string; generation: string }>
  | Readonly<{ status: "missing" | "different" | "unconfirmed" }>;

/** 保存済みの元起動に限って、照会時点の実行枠を観測する。解除権限は発行しない。 @trace ARCH-000008 */
export function observeWorkRecoveryDispatch(
  repository: NonNullable<ReturnType<typeof observeWorkRecoveryRepository>>,
  attempt: WorkLaunchIdentity,
  checkVersion: () => boolean,
): WorkDispatchLockObservation {
  const unknown = { status: "unconfirmed" } as const;
  try {
    const store = observeWorkRecords(repository.repositoryRoot);
    if (
      store.binding !== repository.repositoryBinding ||
      !store.check() ||
      !repository.revalidate()
    )
      return unknown;
    const { name, observation } = observeWorkDispatchGeneration(
      store,
      attempt.workspaceId,
    );
    if (!checkVersion() || !store.check() || !repository.revalidate())
      return unknown;
    if (observation.status !== "present") return { status: observation.status };
    return observation.generation === attempt.launchGeneration
      ? { status: "matching", name, generation: attempt.launchGeneration }
      : { status: "different" };
  } catch {
    return unknown;
  }
}

/** Directの初回出版だけを確認する。通常のQueue本文や通常更新の途中版は読まない。 */
export function observePreparedWorkStore(
  root: string,
  directories: readonly string[] = [],
) {
  const store = observeWorkRecords(root, directories);
  const direct = path.join(executionStorageRoot(root), "workspaces", "direct");
  const observeDirect = () => {
    if (!absent(`${direct}.pending`))
      throw Error("work_direct_queue_unconfirmed");
    const identity = directoryIdentity(direct);
    workFileIdentity(path.join(direct, "queue.json"));
    return identity;
  };
  const initial = observeDirect();
  return {
    ...store,
    directIsCurrent: () => {
      try {
        return observeDirect() === initial;
      } catch {
        return false;
      }
    },
  };
}

/** 現行保存が始まっていないことを確認する。現行の途中データは空とみなさない。 */
function isEmptyUnpreparedWorkStorage(area: string) {
  const works = path.join(area, "works");
  const workspaces = path.join(area, "workspaces");
  const direct = path.join(workspaces, "direct");
  const recovery = path.join(area, "recovery");
  const locks = path.join(area, "lock");
  if (
    !absent(works) ||
    !absent(direct) ||
    !absent(recovery) ||
    !canPrepareFirstWorkWrite(area, works, workspaces, direct)
  )
    return false;
  if (absent(locks)) return true;
  directoryIdentity(locks);
  return absent(path.join(locks, workPreparationLockName));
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

export function observeWorkStore(root: string, workspaceId: string) {
  const area = executionStorageRoot(root);
  const workspace = path.join(area, "workspaces", workspaceId);
  return {
    ...observeWorkRecords(root, [workspace, path.join(area, "recovery")]),
    queueFile: path.join(workspace, "queue.json"),
    isDeleting: () => workspaceIsDeleting(workspace),
    canUseRegistration: () => {
      const file = path.join(workspace, "workspace.json");
      return (
        absent(`${file}.pending`) &&
        (absent(file)
          ? workspaceId === "direct"
          : !readWorkspaceName(workspace).deleting)
      );
    },
  };
}

/** 保存・HTTP・MCPで同じ表示名を受け付ける。 @trace ARCH-000008 */
export function isWorkspaceDisplayName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value === value.trim() &&
    value.length > 0 &&
    [...value].length <= 128 &&
    !/[\p{Cc}\p{Cs}]/u.test(value)
  );
}

function readWorkspaceName(directory: string) {
  const file = path.join(directory, "workspace.json");
  if (!absent(`${file}.pending`)) throw Error("workspace_name_unconfirmed");
  const identity = workFileIdentity(file);
  const { bytes, value } = readWorkRecord(file);
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    !("name" in value) ||
    Object.keys(value).some((key) => key !== "name" && key !== "deleting") ||
    (Object.hasOwn(value, "deleting") &&
      (!("deleting" in value) || value.deleting !== true)) ||
    !isWorkspaceDisplayName(value.name) ||
    !sameWorkFile(file, identity, bytes) ||
    !absent(`${file}.pending`)
  )
    throw Error("workspace_name_unconfirmed");
  return {
    file,
    identity,
    bytes,
    name: value.name,
    deleting: "deleting" in value && value.deleting === true,
  };
}

function workspaceIsDeleting(directory: string): boolean {
  const file = path.join(directory, "workspace.json");
  return (
    !absent(`${file}.pending`) ||
    (!absent(file) && readWorkspaceName(directory).deleting)
  );
}

function observeRegisteredWorkspace(parent: string, id: string) {
  const directory = path.join(parent, id);
  const identity = directoryIdentity(directory);
  const queue = path.join(directory, "queue.json");
  const registrationExists = () =>
    !absent(queue) && !workspaceIsDeleting(directory);
  if (!registrationExists()) return null;
  workFileIdentity(queue);
  const file = path.join(directory, "workspace.json");
  const missingName = () => absent(file) && absent(`${file}.pending`);
  const useDefaultName = id === "direct" && missingName();
  if (!useDefaultName && missingName()) return null;
  const metadata = useDefaultName ? null : readWorkspaceName(directory);
  const current = () => {
    if (directoryIdentity(directory) !== identity || !registrationExists())
      return false;
    // Queueの通常更新は作業領域の登録状態を変えない。
    workFileIdentity(queue);
    return metadata === null
      ? missingName()
      : sameWorkFile(metadata.file, metadata.identity, metadata.bytes) &&
          absent(`${metadata.file}.pending`);
  };
  return { name: metadata?.name ?? "Direct", current };
}

/** 指定したWorkspaceだけの登録を借り、応答前の再照合を同じ実体へ結び付ける。 @trace ARCH-000008 */
export function observeAuthorizedWorkspaceRegistration(
  access: unknown,
  id: string,
) {
  const authority = observeWorkDefinitionRepository(access);
  const unauthorized = { status: "blocked", reason: "not_authorized" } as const;
  if (!authority) return unauthorized;
  if (!isWorkspaceId(id))
    return { status: "blocked", reason: "invalid_input" } as const;
  const unavailable = {
    status: "blocked",
    reason: "storage_unavailable",
  } as const;
  try {
    const root = authority.repositoryRoot;
    const area = executionStorageRoot(root);
    const parent = path.join(area, "workspaces");
    const store = observeWorkStorageArea(root, [parent]);
    if (store.binding !== authority.repositoryBinding || !store.check())
      return unavailable;
    if (absent(path.join(parent, id))) {
      if (!authority.revalidate()) return unauthorized;
      return store.check() && absent(path.join(parent, id))
        ? ({ status: "missing" } as const)
        : unavailable;
    }
    const registered = observeRegisteredWorkspace(parent, id);
    if (!registered) return unavailable;
    const current = () => {
      try {
        return authority.revalidate() && store.check() && registered.current();
      } catch {
        return false;
      }
    };
    return current()
      ? ({ status: "available", name: registered.name, current } as const)
      : unavailable;
  } catch {
    return unavailable;
  }
}

/** 登録済みWorkspaceのIDと表示名を返す。実行可否やQueueの中身は投影しない。 @trace ARCH-000008 */
export function listAuthorizedWorkspaces(
  access: unknown,
  page: Readonly<{ limit: number; cursor?: string }>,
) {
  const authority = observeWorkDefinitionRepository(access);
  const unauthorized = { status: "blocked", reason: "not_authorized" } as const;
  if (!authority) return unauthorized;
  const { limit, cursor } = page;
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    (cursor !== undefined && !isWorkspaceId(cursor))
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  const unavailable = {
    status: "blocked",
    reason: "storage_unavailable",
  } as const;
  try {
    const root = authority.repositoryRoot;
    const area = executionStorageRoot(root);
    const workspaces = path.join(area, "workspaces");
    if (isEmptyUnpreparedWorkStorage(area)) {
      if (!authority.revalidate()) return unauthorized;
      if (isEmptyUnpreparedWorkStorage(area))
        return {
          status: "available",
          value: { workspaces: [], continuation: null },
        } as const;
    }
    const store = observeWorkStorageArea(root, [workspaces]);
    if (store.binding !== authority.repositoryBinding || !store.check())
      return unavailable;
    if (!absent(path.join(workspaces, "direct.pending"))) return unavailable;
    const direct = observeRegisteredWorkspace(workspaces, "direct");
    if (!direct) return unavailable;
    const registered: { workspaceId: string; name: string }[] = [];
    const observations: (() => boolean)[] = [direct.current];
    for (const id of fs.readdirSync(workspaces).filter(isWorkspaceId).sort()) {
      if (cursor !== undefined && id <= cursor) continue;
      const registeredWorkspace =
        id === "direct" ? direct : observeRegisteredWorkspace(workspaces, id);
      if (!registeredWorkspace) continue;
      if (id !== "direct") observations.push(registeredWorkspace.current);
      registered.push({ workspaceId: id, name: registeredWorkspace.name });
      if (registered.length > limit) break;
    }
    if (!authority.revalidate()) return unauthorized;
    if (
      !store.check() ||
      !absent(path.join(workspaces, "direct.pending")) ||
      !observations.every((observe) => observe())
    )
      return unavailable;
    const page = registered.slice(0, limit);
    return {
      status: "available",
      value: {
        workspaces: page,
        continuation:
          registered.length > limit ? (page.at(-1)?.workspaceId ?? null) : null,
      },
    } as const;
  } catch {
    return unavailable;
  }
}

/** 実行と作業領域変更が共有する、Workspaceごとの排他。待機しない。 @trace ARCH-000008 */
export function acquireWorkWorkspaceLock(
  store: Pick<
    ReturnType<typeof observeWorkRecords>,
    "binding" | "lockDirectory"
  >,
  workspaceId: string,
) {
  return acquireWorkScopeLock(store, "dispatch", workspaceId);
}

/** Workspaceの論理所有者だけを、同じ保存領域の現在値から読む。 @trace ARCH-000008 */
export function readWorkspaceObjectiveOwner(
  store: Pick<
    ReturnType<typeof observeWorkStore>,
    "objectives" | "objectiveFile"
  >,
  workspaceId: string,
  canRescan = true,
): Readonly<{ id: string; paused: boolean; first: QueueItem }> | undefined {
  let owner:
    | Readonly<{ id: string; paused: boolean; first: QueueItem }>
    | undefined;
  for (const file of fs.readdirSync(store.objectives)) {
    if (file.endsWith(".json.pending")) {
      const id = path.basename(file, ".json.pending");
      if (!usableRecordId(id)) throw new Error("objective_record_unconfirmed");
      const pending = path.join(store.objectives, file);
      let objective: ReturnType<typeof loadObjective>["objective"];
      try {
        ({ objective } = loadObjective(pending, id, true));
      } catch (error) {
        // 一覧の後で確定版へ置き換わったときは、現在の一覧で判定し直す。
        if (canRescan && absent(pending))
          return readWorkspaceObjectiveOwner(store, workspaceId, false);
        throw error;
      }
      // 未割当の新規定義は所有権を持たない。確定済みの版は別に照合する。
      if ("workspaceId" in objective && objective.workspaceId === workspaceId)
        throw new Error("workspace_owner_unconfirmed");
      continue;
    }
    if (!file.endsWith(".json"))
      throw new Error("objective_record_unconfirmed");
    const id = path.basename(file, ".json");
    if (!usableRecordId(id)) throw new Error("objective_record_unconfirmed");
    const present = store.objectiveFile(id);
    let objective: ReturnType<typeof loadObjective>["objective"];
    try {
      ({ objective } = loadObjective(present, id, true));
    } catch (error) {
      // 一覧取得後に削除されたことを確認できた場合だけ、一覧から一度やり直す。
      if (canRescan && absent(present) && absent(`${present}.pending`))
        return readWorkspaceObjectiveOwner(store, workspaceId, false);
      throw error;
    }
    if (
      (objective.state === "running" || objective.state === "paused") &&
      objective.workspaceId === workspaceId
    ) {
      if (owner) throw new Error("workspace_owner_unconfirmed");
      owner = {
        id,
        paused: objective.state === "paused",
        first: objective.first,
      };
    }
  }
  return owner;
}

/** 受付からQueue搬送までを、同じWorkspaceの退役から保護する。実行枠は取らない。 @trace ARCH-000008 */
export function withWorkWorkspaceAdmission<T>(
  store: ReturnType<typeof observeWorkStore>,
  workspaceId: string,
  revalidate: () => boolean,
  run: (check: () => boolean, admissionLive: () => boolean) => T,
  mode?: "review_resume",
) {
  return withWorkWorkspaceAdmissionLock(
    store,
    workspaceId,
    revalidate,
    () =>
      !absent(store.queueFile) &&
      (mode === "review_resume" || absent(`${store.queueFile}.pending`)) &&
      store.canUseRegistration(),
    run,
  );
}

function withWorkWorkspaceAdmissionLock<T>(
  store: ReturnType<typeof observeWorkRecords>,
  workspaceId: string,
  revalidate: () => boolean,
  ready: () => boolean,
  run: (check: () => boolean, admissionLive: () => boolean) => T,
):
  | { status: "completed"; value: T }
  | { status: "blocked"; reason: "storage_unavailable" | "lock_contended" }
  | {
      status: "unconfirmed";
      reference: LockReference | null;
      relatedReferences?: readonly LockReference[];
      value?: T;
    } {
  const current = () => store.check() && revalidate();
  if (!current()) return { status: "blocked", reason: "storage_unavailable" };
  const scope = withWorkScope(
    store,
    scopeName("workspace-admission", workspaceId),
    (admissionLive) => {
      const check = () => current() && admissionLive();
      return check() && ready() ? { value: run(check, admissionLive) } : null;
    },
  );
  if (!scope.acquired)
    return scope.contended
      ? { status: "blocked", reason: "lock_contended" }
      : { status: "unconfirmed", reference: scope.failure.reference };
  const performed = scope.result;
  const relatedReferences =
    performed.status === "threw" &&
    performed.error instanceof WorkspaceMutationLockUnconfirmed
      ? performed.error.references
      : [];
  const result = performed.status === "returned" ? performed.value : null;
  if (scope.release.status !== "released")
    return {
      status: "unconfirmed",
      reference: scope.release.reference,
      relatedReferences,
      ...result,
    };
  if (result) return { status: "completed", value: result.value };
  return performed.status === "returned"
    ? { status: "blocked", reason: "storage_unavailable" }
    : {
        status: "unconfirmed",
        reference: relatedReferences[0] ?? null,
        relatedReferences: relatedReferences.slice(1),
      };
}

type WorkspaceMutation<T> =
  | Readonly<{ status: "completed"; value: T }>
  | Readonly<{ status: "blocked"; reason: "workspace_busy" | "not_authorized" }>
  | Readonly<{ status: "unconfirmed"; started: boolean }>;

const workspaceMutationUncertainty =
  createWorkEvidence<
    Readonly<{
      binding: string;
      reference?: LockReference;
      relatedReferences: readonly LockReference[];
      mutation?: "not_started" | "returned" | "threw";
    }>
  >();

/** 失敗元の結果と現在の回復認可から、元のロック世代・破棄参照を同定する。 @trace ARCH-000008 */
export function observeWorkWorkspaceMutationUncertainty(
  access: unknown,
  result: object,
) {
  return (
    workspaceMutationUncertainty.reveal(result, (captured) => {
      const repository = observeWorkRecoveryRepository(access);
      return repository?.repositoryBinding === captured.binding &&
        repository.revalidate()
        ? {
            ...(captured.reference && {
              reference: captured.reference,
              mutation: captured.mutation,
            }),
            ...(captured.relatedReferences.length > 0 && {
              relatedReferences: captured.relatedReferences,
            }),
          }
        : null;
    }) ?? null
  );
}

class WorkspaceMutationLockUnconfirmed extends Error {
  readonly references: readonly LockReference[];
  constructor(
    reference: LockReference | null,
    relatedReferences: readonly LockReference[] = [],
  ) {
    super("workspace_mutation_lock_unconfirmed");
    this.references = reference
      ? [reference, ...relatedReferences]
      : relatedReferences;
  }
}

/** 分割保存の作業領域変更を同じ実行枠で排他する。短期保存ロックを取得しない。 @trace ARCH-000008 */
export function runAuthorizedWorkWorkspaceMutation<T>(
  directory: string,
  workspaceId: string,
  authorized: () => boolean,
  mutate: (isCurrent: () => boolean) => T,
): WorkspaceMutation<T> {
  let lock: Lock | undefined;
  let binding: string | null = null;
  let started = false;
  let returned = false;
  let publishable: (() => boolean) | undefined;
  let deferredReferences: readonly LockReference[] = [];
  const unconfirmed = (outer?: LockReference | null) => {
    const [reference, ...relatedReferences] = outer
      ? [outer, ...deferredReferences]
      : deferredReferences;
    const failure = Object.freeze({ status: "unconfirmed", started } as const);
    if (binding && reference)
      workspaceMutationUncertainty.seal(failure, {
        binding,
        reference,
        relatedReferences,
        mutation: returned ? "returned" : started ? "threw" : "not_started",
      });
    return failure;
  };
  let result: WorkspaceMutation<T>;
  try {
    if (!isWorkspaceId(workspaceId) || authorized() !== true)
      return { status: "blocked", reason: "not_authorized" };
    binding = readExecutionStorageBinding(directory);
    if (!binding) return { status: "unconfirmed", started };
    const expectedBinding = binding;
    const current = () =>
      authorized() === true &&
      readExecutionStorageBinding(directory, expectedBinding) ===
        expectedBinding;
    const layoutInput = { repositoryRoot: directory, revalidate: current };
    const layout = observeWorkStorageLayout(layoutInput);
    if (authorized() !== true)
      return { status: "blocked", reason: "not_authorized" };
    if (layout === "unknown") return { status: "unconfirmed", started };
    let storageCurrent: () => boolean = () =>
      observeWorkStorageLayout(layoutInput) === "uninitialized";
    if (layout === "work") {
      const store = observeWorkRecords(directory);
      if (store.binding !== binding || !store.check())
        return { status: "unconfirmed", started };
      if (authorized() !== true)
        return { status: "blocked", reason: "not_authorized" };
      const acquired = acquireWorkWorkspaceLock(store, workspaceId);
      if (acquired.status !== "acquired") {
        if (!isWorkLockContention(acquired))
          return unconfirmed(acquired.reference);
        if (authorized() !== true)
          return { status: "blocked", reason: "not_authorized" };
        return store.check()
          ? { status: "blocked", reason: "workspace_busy" }
          : unconfirmed();
      }
      lock = acquired.lock;
      storageCurrent = store.check;
    }
    publishable = () => current() && storageCurrent();
    if (!current()) result = { status: "blocked", reason: "not_authorized" };
    else if (!storageCurrent() || (lock && !lock.assertLive()))
      result = unconfirmed();
    else {
      started = true;
      const value = mutate(
        () => publishable?.() === true && (!lock || lock.assertLive()),
      );
      returned = true;
      result =
        publishable() && (!lock || lock.assertLive())
          ? { status: "completed", value }
          : unconfirmed();
    }
  } catch (error) {
    if (error instanceof WorkspaceMutationLockUnconfirmed)
      deferredReferences = error.references;
    result = unconfirmed();
  }
  if (lock) {
    const finished = finishWorkLock(lock);
    if (finished.status !== "released") return unconfirmed(finished.reference);
  }
  if (result.status === "completed") {
    try {
      if (!publishable?.()) return unconfirmed();
    } catch {
      return unconfirmed();
    }
  }
  return result;
}

/** 実行枠と同じ排他の下で名前のみをCAS更新する。GitやQueueは変更しない。 @trace ARCH-000008 */
export function renameAuthorizedWorkWorkspace(
  directory: string,
  workspaceId: string,
  name: string,
  authorized: () => boolean,
) {
  if (!isWorkspaceId(workspaceId) || !isWorkspaceDisplayName(name))
    return { status: "blocked", reason: "invalid_input" } as const;
  return runAuthorizedWorkWorkspaceMutation(
    directory,
    workspaceId,
    authorized,
    (allowed) => {
      const workspaces = path.join(
        executionStorageRoot(directory),
        "workspaces",
      );
      const parent = path.join(workspaces, workspaceId);
      const store = observeWorkRecords(directory, [workspaces]);
      const current = () => allowed() && store.check();
      if (!current()) throw Error("workspace_name_unconfirmed");
      if (workspaceIsDeleting(parent))
        return {
          status: "blocked",
          reason: "workspace_discard_pending",
        } as const;
      if (absent(parent)) return { status: "missing" } as const;
      const observed = observeRegisteredWorkspace(workspaces, workspaceId);
      if (!observed?.current()) throw Error("workspace_name_unconfirmed");
      if (observed.name !== name) {
        const identity = directoryIdentity(parent);
        const file = path.join(parent, "workspace.json");
        const queue = path.join(parent, "queue.json");
        const prior =
          workspaceId === "direct" && absent(file)
            ? null
            : readWorkspaceName(parent);
        if (!observed.current()) throw Error("workspace_name_unconfirmed");
        publish(file, prior?.bytes ?? null, { name }, () => {
          if (
            !current() ||
            directoryIdentity(parent) !== identity ||
            absent(queue)
          )
            return false;
          // 状態の通常書換えは許すが、登録を示す正規ファイルの消失は許さない。
          workFileIdentity(queue);
          return true;
        });
      }
      return { status: "renamed", workspace: { workspaceId, name } } as const;
    },
  );
}

/** Gitで確定したIsolationだけに空のQueueを公開する。途中の親は再利用しない。 @trace ARCH-000008 */
export function createWorkWorkspace<
  T extends Readonly<{
    status: "completed" | "blocked";
    effectIssued: boolean;
  }>,
>(
  directory: string,
  workspaceId: string,
  workspaceName: string,
  authorized: () => boolean,
  create: (isCurrent: () => boolean) => T,
  preparedStoreIsCurrent: () => boolean,
) {
  const publication: { current?: () => boolean } = {};
  const result = runAuthorizedWorkWorkspaceMutation(
    directory,
    workspaceId,
    authorized,
    (isCurrent) => {
      const parent = path.join(executionStorageRoot(directory), "workspaces");
      const destination = path.join(parent, workspaceId);
      const store = observeWorkRecords(directory, [parent]);
      const current = () => isCurrent() && store.check();
      if (!current()) throw Error("workspace_creation_unconfirmed");
      if (!absent(destination) && workspaceIsDeleting(destination))
        return {
          status: "blocked",
          reason: "workspace_discard_pending",
        } as const;
      if (!absent(destination))
        return { status: "blocked", reason: "workspace_exists" } as const;
      const name = scopeName("workspace-registration", "repository");
      if (!current()) throw Error("workspace_creation_unconfirmed");
      const registration = acquireWorkLock(store, name);
      if (registration.status !== "acquired") {
        if (isWorkLockContention(registration) && current())
          return { status: "blocked", reason: "lock_contended" } as const;
        throw new WorkspaceMutationLockUnconfirmed(registration.reference);
      }
      let created: T | undefined;
      let failure: { error: unknown } | undefined;
      let owner: string | undefined;
      const worktree = path.join(destination, "worktree");
      const metadataFile = path.join(destination, "workspace.json");
      let metadata: Buffer | undefined;
      let metadataIdentity: string | undefined;
      let identity: string | undefined;
      const checkParent = () =>
        !!owner && current() && directoryIdentity(destination) === owner;
      const checkRegistration = () =>
        checkParent() && registration.lock.assertLive();
      const metadataCurrent = () =>
        metadata !== undefined &&
        metadataIdentity !== undefined &&
        sameWorkFile(metadataFile, metadataIdentity, metadata) &&
        absent(`${metadataFile}.pending`);
      try {
        if (
          !current() ||
          !registration.lock.assertLive() ||
          !absent(destination) ||
          !preparedStoreIsCurrent()
        )
          throw Error("workspace_creation_unconfirmed");
        fs.mkdirSync(destination, { mode: 0o700 });
        owner = directoryIdentity(destination);
        // Gitへ発行する前に名前を確定する。正式Queueがない間は登録済みとしない。
        metadata = publish(
          metadataFile,
          null,
          { name: workspaceName },
          checkRegistration,
          undefined,
          (identity) => {
            metadataIdentity = identity;
          },
        );
        const canIssue = () =>
          checkRegistration() && metadataCurrent() && preparedStoreIsCurrent();
        if (!canIssue()) throw Error("workspace_creation_unconfirmed");
        created = create(canIssue);
        if (created.status === "completed") {
          if (!checkRegistration())
            throw Error("workspace_creation_unconfirmed");
          identity = directoryIdentity(worktree);
        }
        if (created.status === "blocked" && !created.effectIssued) {
          if (
            !checkRegistration() ||
            !metadataCurrent() ||
            fs
              .readdirSync(destination)
              .some((name) => name !== "workspace.json") ||
            !checkRegistration()
          )
            throw Error("workspace_creation_unconfirmed");
          fs.unlinkSync(metadataFile);
          fs.rmdirSync(destination);
        }
      } catch (error) {
        failure = { error };
      }
      const finished = finishWorkLock(registration.lock);
      if (finished.status !== "released")
        throw new WorkspaceMutationLockUnconfirmed(finished.reference);
      if (failure) throw failure.error;
      if (!created) throw Error("workspace_creation_unconfirmed");
      if (created.status === "completed") {
        const workspace = observeWorkStore(directory, workspaceId);
        const sameWorkspace = () =>
          store.check() &&
          workspace.check() &&
          directoryIdentity(destination) === owner &&
          directoryIdentity(worktree) === identity;
        const sameRegistration = () => sameWorkspace() && metadataCurrent();
        publish(
          workspace.queueFile,
          null,
          [],
          () => isCurrent() && sameRegistration(),
        );
        publication.current = () => {
          if (!sameRegistration()) return false;
          readQueue(workspace.queueFile);
          return sameRegistration();
        };
      }
      return { status: "observed", git: created } as const;
    },
  );
  if (
    result.status === "completed" &&
    result.value.status === "observed" &&
    result.value.git.status === "completed"
  ) {
    try {
      if (authorized() && publication.current?.() && authorized())
        return result;
    } catch {
      // 作成後の観測不能は成功にしない。
    }
    return { status: "unconfirmed", started: true } as const;
  }
  return result;
}

function workspaceHasUnfinishedWork(
  store: ReturnType<typeof observeWorkRecords>,
  workspaceId: string,
) {
  for (const [directory, occupied] of [
    [
      store.tasks,
      (file: string, id: string) =>
        loadTask(file, id, true).task.attempts.some(
          (a) => a.workspaceId === workspaceId && a.state !== "terminal",
        ),
    ],
    [
      store.objectives,
      (file: string, id: string) => {
        const { objective } = loadObjective(file, id, true);
        return (
          objective.state !== "idle" &&
          objective.state !== "ended" &&
          objective.workspaceId === workspaceId
        );
      },
    ],
  ] as const) {
    for (const name of fs.readdirSync(directory)) {
      const pending = name.endsWith(".json.pending");
      const suffix = pending ? ".json.pending" : ".json";
      const id = path.basename(name, suffix);
      if (!name.endsWith(suffix) || !usableRecordId(id))
        throw Error("workspace_work_unconfirmed");
      if (!occupied(path.join(directory, name), id)) continue;
      // 未出版の記録は、そのWorkspaceと結び付くときだけ退役を止める。
      if (pending) throw Error("workspace_work_unconfirmed");
      return true;
    }
  }
  return false;
}

/** 調停・受付・実行の残りがないIsolationだけを退役させる。 @trace ARCH-000008 */
export function deleteAuthorizedWorkWorkspace<
  T extends Readonly<{
    status: "completed" | "blocked";
    effectIssued: boolean;
    worktreeRemoved: boolean | null;
    branchRemoved: boolean | null;
  }>,
>(
  directory: string,
  workspaceId: string,
  authorized: () => boolean,
  prepare: (phase: "initial" | "incomplete" | "deleting" | "empty") =>
    | {
        status: "ready";
        metadataOnly?: true;
        remove: (isCurrent: () => boolean) => T;
      }
    | { status: "blocked"; reason: string },
) {
  if (workspaceId === "direct" || !isWorkspaceId(workspaceId))
    return { status: "blocked", reason: "invalid_workspace" } as const;
  const workspaces = path.join(executionStorageRoot(directory), "workspaces");
  const parent = path.join(workspaces, workspaceId);
  const mutation = runAuthorizedWorkWorkspaceMutation(
    directory,
    workspaceId,
    authorized,
    (dispatchCurrent) => {
      const store = observeWorkRecords(directory, [workspaces]);
      const guarded = withWorkWorkspaceAdmissionLock(
        store,
        workspaceId,
        dispatchCurrent,
        () => true,
        (current) => {
          if (absent(parent))
            return { status: "blocked", reason: "workspace_missing" } as const;
          const identity = directoryIdentity(parent);
          const file = path.join(parent, "workspace.json");
          const namePending = `${file}.pending`;
          const queueFile = path.join(parent, "queue.json");
          const queuePending = `${queueFile}.pending`;
          const namePendingExists = !absent(namePending);
          const nameExists = !absent(file);
          if (nameExists && namePendingExists)
            throw Error("workspace_discard_unconfirmed");
          const metadata = nameExists ? readWorkspaceName(parent) : null;
          const children = fs.readdirSync(parent);
          const queuePendingExists = children.includes("queue.json.pending");
          const savedFiles = ["queue.json", "workspace.json"];
          if (namePendingExists) savedFiles.push("workspace.json.pending");
          if (queuePendingExists) savedFiles.push("queue.json.pending");
          if (
            (!metadata &&
              children.some((name) => name !== "workspace.json.pending")) ||
            children.some(
              (name) => name !== "worktree" && !savedFiles.includes(name),
            )
          )
            return {
              status: "blocked",
              reason: "workspace_materials_retained",
            } as const;
          const queue = absent(queueFile)
            ? null
            : {
                identity: workFileIdentity(queueFile),
                ...readQueue(queueFile),
              };
          const pendingRecords = [
            {
              file: namePending,
              identity: namePendingExists
                ? workFileIdentity(namePending)
                : null,
            },
            {
              file: queuePending,
              identity: queuePendingExists
                ? workFileIdentity(queuePending)
                : null,
            },
          ];
          // 表示名だけが確定した登録では、空Queueの公開前に処理が止まっている。
          // 正式Queueがある場合は、後続書込みの途中版と区別できないため保全する。
          if (queue && (!metadata || queuePendingExists))
            throw Error("workspace_discard_unconfirmed");
          if (
            queue?.queue.length ||
            workspaceHasUnfinishedWork(store, workspaceId)
          )
            return { status: "blocked", reason: "workspace_busy" } as const;
          const registration = acquireWorkScopeLock(
            store,
            "workspace-registration",
            "repository",
          );
          if (registration.status !== "acquired") {
            if (isWorkLockContention(registration) && current())
              return {
                status: "blocked",
                reason: "lock_contended",
              } as const;
            throw new WorkspaceMutationLockUnconfirmed(registration.reference);
          }
          const check = () =>
            current() &&
            registration.lock.assertLive() &&
            directoryIdentity(parent) === identity;
          const incomplete =
            queue === null && (metadata !== null || namePendingExists);
          const canDiscard = () =>
            check() &&
            (!incomplete ||
              (absent(queueFile) &&
                (metadata !== null || absent(file)) &&
                pendingRecords.every(({ file, identity }) =>
                  identity === null
                    ? absent(file)
                    : workFileIdentity(file) === identity,
                ) &&
                fs
                  .readdirSync(parent)
                  .every(
                    (name) => name === "worktree" || savedFiles.includes(name),
                  )));
          const discard = () => {
            if (!check()) throw Error("workspace_discard_unconfirmed");
            const phase = !metadata
              ? "empty"
              : metadata.deleting
                ? "deleting"
                : !queue
                  ? "incomplete"
                  : "initial";
            const target = prepare(phase);
            if (target.status === "blocked") return target;
            if (incomplete && !canDiscard())
              throw Error("workspace_discard_unconfirmed");
            if (metadata && workFileIdentity(file) !== metadata.identity)
              throw Error("workspace_discard_unconfirmed");
            let discardNameIdentity = metadata?.identity;
            const marker =
              metadata &&
              !metadata.deleting &&
              !target.metadataOnly &&
              publish(
                file,
                metadata.bytes,
                { name: metadata.name, deleting: true },
                check,
                undefined,
                (identity) => {
                  discardNameIdentity = identity;
                },
              );
            const sameDiscardName = () =>
              metadata !== null &&
              discardNameIdentity !== undefined &&
              absent(namePending) &&
              sameWorkFile(file, discardNameIdentity, marker || metadata.bytes);
            const canIssue = () =>
              canDiscard() && (metadata === null || sameDiscardName());
            if (!canIssue()) throw Error("workspace_discard_unconfirmed");
            const git = target.remove(canIssue);
            if (git.status === "blocked") {
              if (!git.effectIssued && marker && metadata) {
                if (!check() || !sameDiscardName())
                  throw Error("workspace_discard_unconfirmed");
                publish(file, marker, { name: metadata.name }, check);
              }
              return { status: "observed", git } as const;
            }
            if (
              !git.worktreeRemoved ||
              !git.branchRemoved ||
              !canDiscard() ||
              fs.readdirSync(parent).some((name) => !savedFiles.includes(name))
            )
              throw Error("workspace_discard_unconfirmed");
            if (queue) {
              if (!sameWorkFile(queueFile, queue.identity, queue.bytes))
                throw Error("workspace_discard_unconfirmed");
              fs.unlinkSync(queueFile);
            }
            for (const pending of pendingRecords) {
              if (pending.identity === null) continue;
              if (
                !check() ||
                workFileIdentity(pending.file) !== pending.identity
              )
                throw Error("workspace_discard_unconfirmed");
              fs.unlinkSync(pending.file);
            }
            if (metadata) {
              if (!check() || !sameDiscardName())
                throw Error("workspace_discard_unconfirmed");
              fs.unlinkSync(file);
            }
            fs.rmdirSync(parent);
            return { status: "observed", git } as const;
          };
          let outcome:
            | { status: "returned"; value: ReturnType<typeof discard> }
            | { status: "threw"; error: unknown };
          try {
            outcome = { status: "returned", value: discard() };
          } catch (error) {
            outcome = { status: "threw", error };
          }
          const released = finishWorkLock(registration.lock);
          if (released.status !== "released")
            throw new WorkspaceMutationLockUnconfirmed(released.reference);
          if (outcome.status === "threw") throw outcome.error;
          return outcome.value;
        },
      );
      if (guarded.status === "unconfirmed")
        throw new WorkspaceMutationLockUnconfirmed(
          guarded.reference,
          guarded.relatedReferences,
        );
      return guarded.status === "completed" ? guarded.value : guarded;
    },
  );
  if (
    mutation.status === "completed" &&
    mutation.value.status === "observed" &&
    mutation.value.git.status === "completed"
  ) {
    try {
      if (absent(parent) && authorized()) return mutation;
    } catch {
      // 破棄の応答は認可と対象の不存在を確認できた場合だけ公開する。
    }
    return { status: "unconfirmed", started: true } as const;
  }
  return mutation;
}

/** Work短期排他の解放後に、現在も受付済みの同じAttemptだけを搬送する。 @trace ARCH-000008 */
export function registerWaitingAttempt(
  store: ReturnType<typeof observeWorkStore>,
  workspaceId: string,
  item: QueueItem,
  origin: "task" | "objective",
  revalidate: () => boolean,
  generation?: Readonly<{ expected: string | undefined }>,
  reviewDecisionId?: string,
): Readonly<{
  status:
    | "queued"
    | "taken"
    | "queue_contended"
    | "queue_unconfirmed"
    | "lock_unconfirmed";
  reference?: LockReference;
}> {
  const name = scopeName("queue", workspaceId);
  try {
    if (!revalidate() || !store.check()) return { status: "queue_unconfirmed" };
  } catch {
    return { status: "queue_unconfirmed" };
  }
  const scope = withWorkScope(store, name, (assertLive) => {
    const check = () => revalidate() && store.check() && assertLive();
    const file = store.taskFile(item.taskId);
    if (
      !check() ||
      (reviewDecisionId === undefined &&
        !absent(`${store.queueFile}.pending`)) ||
      !absent(`${file}.pending`)
    )
      throw new Error("work_or_queue_pending");
    const current = loadTask(file, item.taskId).task.attempts.find(
      (a) => a.id === item.attemptId,
    );
    if (
      current?.state !== "accepted" ||
      current.workspaceId !== workspaceId ||
      current.origin !== origin ||
      (reviewDecisionId !== undefined &&
        (!current.reviewResume?.ready ||
          current.reviewResume.wait.decisionId !== reviewDecisionId)) ||
      (generation && current.launchGeneration !== generation.expected)
    )
      return "taken" as const;
    const { bytes, queue } = readQueue(store.queueFile);
    const match = findQueueItemMatch(queue, item);
    if (match.status === "alias") throw new Error("queue_identity_unconfirmed");
    if (!absent(`${store.queueFile}.pending`)) {
      if (reviewDecisionId === undefined || match.status !== "missing")
        throw new Error("workspace_queue_pending");
      finishMatchingWorkPublication(
        store.queueFile,
        bytes,
        [...queue, item],
        check,
        () => {},
      );
    } else if (match.status === "missing") {
      publish(store.queueFile, bytes, [...queue, item], check);
    }
    return "queued" as const;
  });
  if (!scope.acquired) {
    if (scope.contended) return { status: "queue_contended" };
    return scope.failure.reference
      ? { status: "lock_unconfirmed", reference: scope.failure.reference }
      : { status: "queue_unconfirmed" };
  }
  if (scope.release.status !== "released")
    return { status: "lock_unconfirmed", reference: scope.release.reference };
  return scope.result.status === "returned"
    ? { status: scope.result.value }
    : { status: "queue_unconfirmed" };
}
