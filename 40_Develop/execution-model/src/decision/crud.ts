/**
 * 分割保存の判断の対象と確定記録を所有する。
 * @responsibility 判断の根拠を元の試行・調停に固定し、対象定義の削除と直列化する。
 * @trace ARCH-000008
 * @boundary 成果受入の判断結果は保存する。試行の継続や取消は実行しない。
 */
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { LockReference } from "@qual-lab/crdd-lock";
import { observeWorkCoordinationProgress } from "../objective/coordination.ts";
import { cancelUnpublishedWorkMember } from "../objective/member-creation.ts";
import {
  loadObjective,
  type ObjectiveCoordination,
} from "../objective/record.ts";
import type { WorkRequester } from "../attempt/types.ts";
import { captureWorkRequester } from "../attempt/validation.ts";
import { observeAttemptWriteRecovery } from "../recovery/work-write.ts";
import {
  bindWorkRecordAccess,
  type WorkRecordAccess,
  bindWorkRecords,
  withWorkRecordRead,
} from "../store/access.ts";
import {
  absent,
  encodeRecord,
  readSettledWorkRecord,
  readWorkRecord,
  trackWorkPublication,
} from "../store/codec.ts";
import {
  executionStorageRoot,
  isWorkspaceId,
  usableRecordId,
} from "../store/layout.ts";
import {
  observeWorkDefinitionRepository,
  type WorkRecordAuthority,
  scopeName,
  withWorkScope,
  workOwnerLockName,
} from "../store/lock.ts";
import {
  isWorkRecordFileName,
  observeWorkRecords,
} from "../store/observation.ts";
import {
  blocked,
  done,
  type Outcome,
  type PublicationState,
  type Unconfirmed,
  unconfirmed,
} from "../store/outcome.ts";
import {
  isPrincipalId,
  isResourceId,
  snapshotPlainArray,
  snapshotStateRecord,
} from "../store/value.ts";
import { loadTask } from "../task/record.ts";

type Target = Readonly<{ kind: "task" | "objective"; id: string }>;
type AttemptPair = Readonly<{ taskId: string; attemptId: string }>;
type DecisionKind = "continuation" | "acceptance";
type ContinuationBasis = Readonly<{
  workspaceId: string;
  launchGeneration: string;
  coordination: Omit<ObjectiveCoordination, "workspaceId"> | null;
  reviewLimit?: true;
}>;
type DecisionDetails = Readonly<{
  id: string;
  kind: DecisionKind;
  target: Target;
  basis: AttemptPair;
  question: string;
  /** 判断を求めた本人の記録。回答・適用・閉鎖の可否の照合には使わない（書込み権限者なら誰でもよい）。 */
  respondentPrincipalId: string;
  requestedAt: string;
  continuation: ContinuationBasis | null;
  acceptanceDefinition: string | null;
}>;
type AnswerOption = "resume" | "cancel" | "accept" | "return" | "wait";
type CriterionEvidence = AttemptPair & Readonly<{ evidenceId: string }>;
type DecisionAnswer = Readonly<{
  selectedOption: AnswerOption;
  comment: string | null;
  answeredAt: string;
  evidence?: readonly CriterionEvidence[];
}>;
export type WorkDecision = DecisionDetails &
  (
    | Readonly<{ status: "open" }>
    | Readonly<{ status: "answered"; answer: DecisionAnswer }>
    | Readonly<{
        status: "applying";
        answer: DecisionAnswer;
        applicationId: string;
        appliedBy?: WorkRequester;
      }>
    | Readonly<{
        status: "applied";
        answer: DecisionAnswer;
        applicationId: string;
        appliedAt: string;
        appliedBy?: WorkRequester;
      }>
    | Readonly<{
        status: "closed";
        answer: DecisionAnswer | null;
        closeReason: string;
        closedAt: string;
        applicationId?: string;
        appliedAt?: string;
        appliedBy?: WorkRequester;
      }>
  );
type DecisionPublication = { decisionId?: string; applicationId?: string };
type DecisionUncertainty =
  | "lock_unconfirmed"
  | "publication_unconfirmed"
  | "application_unconfirmed";
type UnconfirmedDecisionWrite = Unconfirmed<
  DecisionUncertainty,
  Readonly<
    DecisionPublication & { discloseLock?: true; authorizationDenied?: true }
  >
>;
type DecisionWrite<T, R extends string> = Outcome<
  T,
  "lock_contended",
  R | "storage_unavailable" | "not_authorized",
  UnconfirmedDecisionWrite
>;
type ReviewCleanupConfirmed = (
  authority: NonNullable<ReturnType<typeof observeWorkDefinitionRepository>>,
  taskId: string,
  attempt: Readonly<{ id: string; workspaceId: string }>,
) => boolean;

const targetFields = new Set(["kind", "id"]);
const pairFields = new Set(["taskId", "attemptId"]);
const requestFields = new Set(["kind", "target", "basis", "question"] as const);
const recordFields = new Set([
  ...requestFields,
  "id",
  "status",
  "respondentPrincipalId",
  "requestedAt",
  "continuation",
  "acceptanceDefinition",
] as const);
const answeredFields = new Set([...recordFields, "answer"] as const);
const applyingFields = new Set([...answeredFields, "applicationId"] as const);
const appliedFields = new Set([...applyingFields, "appliedAt"] as const);
const closedFields = new Set([
  ...answeredFields,
  "closeReason",
  "closedAt",
] as const);
const closedAfterApplyFields = new Set([
  ...closedFields,
  "applicationId",
  "appliedAt",
] as const);
const answerFields = new Set(["selectedOption", "comment"] as const);
const answerWithEvidenceFields = new Set([
  ...answerFields,
  "evidence",
] as const);
const savedAnswerFields = new Set([...answerFields, "answeredAt"] as const);
const savedAnswerWithEvidenceFields = new Set([
  ...savedAnswerFields,
  "evidence",
] as const);
const evidenceFields = new Set([...pairFields, "evidenceId"] as const);
const continuationFields = new Set([
  "workspaceId",
  "launchGeneration",
  "coordination",
] as const);
const reviewContinuationFields = new Set([
  ...continuationFields,
  "reviewLimit",
] as const);
const continuationCoordinationFields = new Set([
  "objectiveId",
  "first",
] as const);
const unavailable = blocked("storage_unavailable");
const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;

function decisionText(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length !== 0 &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value)
  );
}

function isDecisionTime(value: unknown): value is string {
  return typeof value === "string" && new Date(value).toJSON() === value;
}

function selection(kind: DecisionKind, value: unknown): value is AnswerOption {
  return kind === "continuation"
    ? value === "resume" || value === "cancel"
    : value === "accept" || value === "return" || value === "wait";
}

function captureAnswer(
  kind: DecisionKind,
  value: Readonly<{
    selectedOption: unknown;
    comment: unknown;
    evidence?: unknown;
  }>,
) {
  if (
    !selection(kind, value.selectedOption) ||
    (value.comment !== null && !decisionText(value.comment))
  )
    return null;
  const answer = {
    selectedOption: value.selectedOption,
    comment: value.comment,
  };
  if (!("evidence" in value)) return answer;
  if (kind !== "acceptance") return null;
  const entries = snapshotPlainArray(value.evidence, Number.MAX_SAFE_INTEGER);
  if (entries.status !== "ok") return null;
  const evidence: CriterionEvidence[] = [];
  const seen = new Set<string>();
  for (const item of entries.value) {
    const entry = snapshotStateRecord(item, evidenceFields);
    if (
      !entry ||
      !usableRecordId(entry.taskId) ||
      !isResourceId(entry.attemptId) ||
      !isResourceId(entry.evidenceId) ||
      seen.has(entry.evidenceId)
    )
      return null;
    seen.add(entry.evidenceId);
    evidence.push({
      taskId: entry.taskId,
      attemptId: entry.attemptId,
      evidenceId: entry.evidenceId,
    });
  }
  return { ...answer, evidence };
}

function objectiveDefinitionDigest({
  purpose,
  acceptanceCriteria,
}: ReturnType<typeof loadObjective>["objective"]["definition"]) {
  // 版の割当は成果受入の評価内容に含めない。
  return createHash("sha256")
    .update(encodeRecord({ purpose, acceptanceCriteria }))
    .digest("hex");
}

function captureAttemptPair(value: unknown): AttemptPair | null {
  const pair = snapshotStateRecord(value, pairFields);
  return pair && usableRecordId(pair.taskId) && isResourceId(pair.attemptId)
    ? { taskId: pair.taskId, attemptId: pair.attemptId }
    : null;
}

function captureContinuation(value: unknown): ContinuationBasis | null {
  const reviewed = snapshotStateRecord(value, reviewContinuationFields);
  const record = reviewed ?? snapshotStateRecord(value, continuationFields);
  if (
    !record ||
    !isWorkspaceId(record.workspaceId) ||
    !isResourceId(record.launchGeneration) ||
    (reviewed && reviewed.reviewLimit !== true)
  )
    return null;
  let coordination: ContinuationBasis["coordination"] = null;
  if (record.coordination !== null) {
    const saved = snapshotStateRecord(
      record.coordination,
      continuationCoordinationFields,
    );
    const first = saved && captureAttemptPair(saved.first);
    if (!saved || !usableRecordId(saved.objectiveId) || !first) return null;
    coordination = { objectiveId: saved.objectiveId, first };
  }
  return {
    workspaceId: record.workspaceId,
    launchGeneration: record.launchGeneration,
    coordination,
    ...(reviewed && { reviewLimit: true as const }),
  };
}

function captureRequest(
  value: Pick<
    Record<string, unknown>,
    "kind" | "target" | "basis" | "question"
  >,
) {
  const target = snapshotStateRecord(value.target, targetFields);
  const basis = captureAttemptPair(value.basis);
  const kind = value.kind;
  const question = value.question;
  if (
    !target ||
    !basis ||
    (target.kind !== "task" && target.kind !== "objective") ||
    !usableRecordId(target.id) ||
    (kind !== "continuation" && kind !== "acceptance") ||
    (kind === "continuation"
      ? target.kind !== "task" || basis.taskId !== target.id
      : target.kind !== "objective") ||
    !decisionText(question)
  )
    return null;
  return {
    kind,
    target: { kind: target.kind, id: target.id } satisfies Target,
    basis,
    question,
  } as const;
}

function observeDecisionStore(root: string) {
  const directory = path.join(executionStorageRoot(root), "works", "decisions");
  return {
    ...observeWorkRecords(root, [directory]),
    directory,
    file: (id: string) => path.join(directory, `${id}.json`),
  };
}

/** 複数段階の判断処置でも、最初に確認した保存先を引き継ぐ。 */
export function bindDecisionRecords(authority: WorkRecordAuthority) {
  try {
    return bindWorkRecords(authority, observeDecisionStore);
  } catch {
    return null;
  }
}

export function isWorkDecisionId(value: unknown): value is string {
  return typeof value === "string" && uuid.test(value);
}

type DecisionStoreBinding = NonNullable<ReturnType<typeof bindDecisionRecords>>;

export type BoundDecisionStore = Readonly<{
  authority: WorkRecordAuthority;
  decisions: DecisionStoreBinding;
}>;

type ContinuationStore = BoundDecisionStore &
  Readonly<{
    bindWorkspace: (workspaceId: string) => boolean;
    workspaceIsCurrent: () => boolean;
  }>;

const contentNotPermitted = blocked("decision_content_not_permitted");

/** Taskを判断の対象とし、調停中の実行なら同じ調停の停止した末尾に結び付ける。 */
function readPausedContinuation(
  store: ReturnType<typeof observeDecisionStore>,
  task: ReturnType<typeof loadTask>["task"],
  attemptId: string,
): ContinuationBasis | null {
  const attempt = task.attempts.find(({ id }) => id === attemptId);
  if (attempt?.state !== "paused" || !attempt.launchGeneration) return null;
  const { workspaceId, launchGeneration } = attempt;
  const review = attempt.reviewWait ? { reviewLimit: true as const } : {};
  if (attempt.origin === "task")
    return { workspaceId, launchGeneration, coordination: null, ...review };
  if (!task.objectiveId || !attempt.coordination) return null;
  const objectiveFile = store.objectiveFile(task.objectiveId);
  if (!absent(`${objectiveFile}.pending`))
    throw new Error("objective_observation_unconfirmed");
  const { objective } = loadObjective(objectiveFile, task.objectiveId);
  if (
    objective.state !== "paused" ||
    objective.workspaceId !== workspaceId ||
    !sameAttempt(objective.first, attempt.coordination) ||
    !objective.taskIds.includes(task.id)
  )
    return null;
  const { latest } = observeWorkCoordinationProgress(store, objective);
  if (
    latest.taskId !== task.id ||
    latest.attempt.id !== attempt.id ||
    latest.attempt.state !== "paused" ||
    latest.attempt.launchGeneration !== launchGeneration
  )
    return null;
  return {
    workspaceId,
    launchGeneration,
    coordination: { objectiveId: task.objectiveId, first: objective.first },
    ...review,
  };
}

/** 回収済みの元試行から既存の継続判断を一件だけ公開する。 @trace ARCH-000008 */
function writePausedReviewDecision(
  authority: WorkRecordAuthority,
  bound: DecisionStoreBinding,
  input: AttemptPair &
    Readonly<{ workspaceId: string; launchGeneration: string }>,
  permitsText: (text: string) => boolean,
  cleanupIsConfirmed: ReviewCleanupConfirmed,
) {
  const { taskId, attemptId, workspaceId, launchGeneration } = input;
  if (
    !usableRecordId(taskId) ||
    !isResourceId(attemptId) ||
    !isWorkspaceId(workspaceId) ||
    !isResourceId(launchGeneration)
  )
    return blocked("invalid_input");
  const noBasis = blocked("decision_basis_unavailable");
  const publication: DecisionPublication = {};
  const write = trackWorkPublication();
  const refusedAfterPause = <Reason extends string>(
    refusal: ReturnType<typeof blocked<Reason>>,
  ) =>
    write.state === "not_issued"
      ? refusal
      : unconfirmedDecision("publication_unconfirmed", write.state, []);
  const { store, access } = bound;
  const current = () => access.effect() && access.cleanup();
  try {
    if (!current()) return unavailable;
    const taskFile = store.taskFile(taskId);
    if (!absent(`${taskFile}.pending`)) return unavailable;
    if (absent(taskFile)) return noBasis;
    const owner = loadTask(taskFile, taskId, store).task.objectiveId;
    // 実行枠の残存・観測不能があれば、十分な資源回収が確認されるまで公開しない。
    const outer = withWorkScope(
      store,
      scopeName("dispatch", workspaceId),
      (liveDispatch) => {
        const inner = withWorkScope(
          store,
          workOwnerLockName(taskId, owner),
          (liveWork) => {
            const check = () => liveDispatch() && liveWork() && current();
            if (owner !== null)
              cancelUnpublishedWorkMember(store, owner, check);
            if (!check() || !absent(`${taskFile}.pending`) || absent(taskFile))
              return unavailable;
            const { task } = loadTask(taskFile, taskId, store);
            const attempt = task.attempts.find(({ id }) => id === attemptId);
            const wait = attempt?.reviewWait;
            if (
              task.objectiveId !== owner ||
              !wait ||
              attempt.state !== "paused" ||
              attempt.workspaceId !== workspaceId ||
              attempt.launchGeneration !== launchGeneration
            )
              return noBasis;
            if (
              !cleanupIsConfirmed(
                { ...authority, revalidate: check },
                taskId,
                attempt,
              )
            )
              return unavailable;
            const question = [
              `独立レビューの上限（${wait.review.roundCount}周）に達しました。もう一度回すか、ここで止めるかを選んでください。`,
              ...wait.findings.map(
                ({ path, message }, index) =>
                  `${index + 1}. ${path}: ${message}`,
              ),
            ].join("\n");
            const permitted = [question, taskId, attemptId].every(
              (text) => check() && permitsText(text),
            );
            if (!check()) return unavailable;
            if (!permitted) return contentNotPermitted;
            if (
              attempt.origin === "objective" &&
              owner &&
              attempt.coordination
            ) {
              const file = store.objectiveFile(owner);
              const pending = unconfirmedDecision(
                "publication_unconfirmed",
                "unconfirmed",
                [],
              );
              let hasPending: boolean;
              try {
                hasPending = !absent(`${file}.pending`);
              } catch {
                // 元の停止に関わる途中版を観測できなければ、書込みを進めない。
                return pending;
              }
              try {
                if (absent(file)) return hasPending ? pending : unavailable;
                const saved = loadObjective(file, owner);
                const { objective } = saved;
                if (
                  objective.state === "running" &&
                  objective.workspaceId === workspaceId &&
                  sameAttempt(objective.first, attempt.coordination)
                ) {
                  const { latest } = observeWorkCoordinationProgress(
                    store,
                    objective,
                  );
                  if (
                    latest.taskId !== taskId ||
                    latest.attempt.id !== attemptId ||
                    latest.attempt.launchGeneration !== launchGeneration
                  )
                    return hasPending ? pending : noBasis;
                  const paused = { ...objective, state: "paused" };
                  if (hasPending)
                    write.finish(file, saved.bytes, paused, check);
                  else write.write(file, saved.bytes, paused, check);
                } else if (hasPending) {
                  return pending;
                }
              } catch (error) {
                // 再入場で発行しなくても、元の調停の停止が確定したとは言えない。
                if (hasPending) return pending;
                throw error;
              }
            }
            const continuation = readPausedContinuation(store, task, attemptId);
            if (!continuation) return refusedAfterPause(noBasis);
            const { respondentPrincipalId, requestedAt, decisionId: id } = wait;
            const target = { kind: "task", id: taskId } as const;
            const basis = { taskId, attemptId };
            const file = store.file(id);
            const decision = {
              kind: "continuation",
              id,
              target,
              basis,
              status: "open",
              question,
              requestedAt,
              respondentPrincipalId,
              continuation,
              acceptanceDefinition: null,
            } as const satisfies WorkDecision;
            const confirmPublication = () => {
              publication.decisionId = id;
            };
            if (!absent(`${file}.pending`)) {
              try {
                write.finish(file, null, decision, check, {
                  beforeRename: confirmPublication,
                });
              } catch {
                return unconfirmedDecision(
                  "publication_unconfirmed",
                  write.state,
                  [],
                  publication,
                );
              }
              return done({ status: "created", decision } as const);
            }
            const prior = readDecision(file, id, check);
            if (prior === undefined)
              return unconfirmedDecision(
                "publication_unconfirmed",
                write.state,
                [],
              );
            if (prior) {
              const original = prior.decision;
              return original.kind === "continuation" &&
                sameTarget(original.target, target) &&
                sameAttempt(original.basis, basis) &&
                original.respondentPrincipalId === respondentPrincipalId &&
                original.requestedAt === requestedAt &&
                original.question === question &&
                original.continuation &&
                sameContinuation(original.continuation, continuation)
                ? done({ status: "saved", decision: original } as const)
                : refusedAfterPause(unavailable);
            }
            write.write(file, null, decision, check, confirmPublication);
            return done({ status: "created", decision } as const);
          },
        );
        return settleDecisionScope(
          inner,
          publication,
          write.state,
          access.disclose,
        );
      },
    );
    return settleDecisionScope(
      outer,
      publication,
      write.state,
      access.disclose,
    );
  } catch {
    if (!publication.decisionId && write.state === "not_issued")
      return unavailable;
    return unconfirmedDecision(
      "publication_unconfirmed",
      write.state,
      [],
      access.disclose() === "allowed" ? publication : {},
    );
  }
}

function sameContinuation(left: ContinuationBasis, right: ContinuationBasis) {
  return (
    left.workspaceId === right.workspaceId &&
    left.launchGeneration === right.launchGeneration &&
    left.reviewLimit === right.reviewLimit &&
    (left.coordination === null || right.coordination === null
      ? left.coordination === right.coordination
      : left.coordination.objectiveId === right.coordination.objectiveId &&
        sameAttempt(left.coordination.first, right.coordination.first))
  );
}

function readDecision(file: string, id: string, check: () => boolean) {
  const saved = readSettledWorkRecord(file, check);
  if (saved.status !== "recorded")
    return saved.status === "missing" ? null : undefined;
  const decision = decodeDecision(saved.value, id);
  return decision && { decision, bytes: saved.bytes };
}

/**
 * 適用者（appliedBy）は適用を始めた版から付く任意の項目として先に取り出し、残りを従来の項目集合で読む。
 * 適用中・適用済み・適用後の閉鎖以外に付いていれば不正とする。
 */
function decodeDecision(raw: unknown, id: string): WorkDecision | undefined {
  if (
    typeof raw !== "object" ||
    raw === null ||
    Array.isArray(raw) ||
    !Object.hasOwn(raw, "appliedBy")
  )
    return decodeDecisionFields(raw, id);
  const { appliedBy: rawApplier, ...rest } = raw as Record<string, unknown>;
  const appliedBy = captureWorkRequester(rawApplier);
  const decision = decodeDecisionFields(rest, id);
  if (
    !appliedBy ||
    !decision ||
    !("applicationId" in decision) ||
    decision.applicationId === undefined
  )
    return undefined;
  return { ...decision, appliedBy } as WorkDecision;
}

function decodeDecisionFields(raw: unknown, id: string) {
  const closedAfterApply = snapshotStateRecord(raw, closedAfterApplyFields);
  const closed = closedAfterApply ?? snapshotStateRecord(raw, closedFields);
  const applied = snapshotStateRecord(raw, appliedFields);
  const applying = applied ?? snapshotStateRecord(raw, applyingFields);
  const answered = snapshotStateRecord(raw, answeredFields);
  const value =
    closed ?? applying ?? answered ?? snapshotStateRecord(raw, recordFields);
  const fields = value && captureRequest(value);
  if (
    !fields ||
    value?.id !== id ||
    !isPrincipalId(value.respondentPrincipalId) ||
    !isDecisionTime(value.requestedAt)
  )
    return undefined;
  const continuation = captureContinuation(value.continuation);
  if (
    fields.kind === "continuation" ? !continuation : value.continuation !== null
  )
    return undefined;
  const acceptanceDefinition = value.acceptanceDefinition;
  if (
    fields.kind === "acceptance"
      ? typeof acceptanceDefinition !== "string" ||
        !/^[a-f0-9]{64}$/u.test(acceptanceDefinition)
      : acceptanceDefinition !== null
  )
    return undefined;
  const details: DecisionDetails = {
    id,
    ...fields,
    respondentPrincipalId: value.respondentPrincipalId,
    requestedAt: value.requestedAt,
    continuation,
    acceptanceDefinition:
      typeof acceptanceDefinition === "string" ? acceptanceDefinition : null,
  };
  const answerValue = (closed ?? applying ?? answered)?.answer;
  const storedAnswer =
    snapshotStateRecord(answerValue, savedAnswerWithEvidenceFields) ??
    snapshotStateRecord(answerValue, savedAnswerFields);
  const capturedAnswer =
    storedAnswer && captureAnswer(details.kind, storedAnswer);
  const answer =
    capturedAnswer && isDecisionTime(storedAnswer?.answeredAt)
      ? { ...capturedAnswer, answeredAt: storedAnswer.answeredAt }
      : null;
  const application = closedAfterApply ?? applying;
  const applicationId = application?.applicationId;
  if (
    application &&
    (!answer ||
      (fields.kind === "acceptance" && !applied && !closedAfterApply) ||
      typeof applicationId !== "string" ||
      !uuid.test(applicationId) ||
      (continuation?.reviewLimit === true && applicationId !== id))
  )
    return undefined;
  if (
    (closedAfterApply || applied) &&
    !isDecisionTime((closedAfterApply ?? applied)?.appliedAt)
  )
    return undefined;
  let decision: WorkDecision;
  if (
    closed &&
    closed.status === "closed" &&
    (closed.answer === null || answer !== null) &&
    decisionText(closed.closeReason) &&
    isDecisionTime(closed.closedAt)
  )
    decision = {
      ...details,
      status: "closed",
      answer,
      closeReason: closed.closeReason,
      closedAt: closed.closedAt,
      ...(closedAfterApply &&
        typeof applicationId === "string" &&
        isDecisionTime(closedAfterApply.appliedAt) && {
          applicationId,
          appliedAt: closedAfterApply.appliedAt,
        }),
    };
  else if (
    applied?.status === "applied" &&
    answer &&
    typeof applicationId === "string" &&
    isDecisionTime(applied.appliedAt)
  )
    decision = {
      ...details,
      status: "applied",
      answer,
      applicationId,
      appliedAt: applied.appliedAt,
    };
  else if (
    !applied &&
    applying?.status === "applying" &&
    answer &&
    typeof applicationId === "string"
  )
    decision = { ...details, status: "applying", answer, applicationId };
  else if (answered?.status === "answered" && answer)
    decision = { ...details, status: "answered", answer };
  else if (!closed && !applying && !answered && value.status === "open")
    decision = { ...details, status: "open" };
  else return undefined;
  return decision;
}

type DecisionIdentity = Pick<
  DecisionDetails,
  "kind" | "target" | "respondentPrincipalId"
>;

/** 本文は利用せず、確定名と変更されない識別項目だけから対象範囲を判定する。 */
function readDecisionIdentity(
  raw: unknown,
  id: string,
): DecisionIdentity | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    return null;
  const {
    id: savedId,
    kind,
    target: rawTarget,
    respondentPrincipalId,
  } = raw as Record<string, unknown>;
  const target = snapshotStateRecord(rawTarget, targetFields);
  if (
    savedId !== id ||
    !target ||
    !usableRecordId(target.id) ||
    (target.kind !== "task" && target.kind !== "objective") ||
    (kind !== "continuation" && kind !== "acceptance") ||
    !isPrincipalId(respondentPrincipalId)
  )
    return null;
  return {
    kind,
    target: { kind: target.kind, id: target.id },
    respondentPrincipalId,
  };
}

/** 途中版を成果に使わず、確定名にある別対象だけを検索範囲から外す。 */
function* readScopedDecisions(
  store: ReturnType<typeof observeDecisionStore>,
  belongsToScope: (identity: DecisionIdentity) => boolean,
  belongs: (decision: WorkDecision) => boolean,
) {
  const ids = new Set<string>();
  for (const name of fs.readdirSync(store.directory)) {
    // 記録の名前に当たらない項目（空の印等）は判断の記録ではない。
    if (!isWorkRecordFileName(name)) continue;
    const match = /^(.+)\.json(?:\.pending)?$/u.exec(name);
    if (!match?.[1] || !uuid.test(match[1]))
      throw Error("work_decision_unconfirmed");
    ids.add(match[1]);
  }
  for (const id of ids) {
    const file = store.file(id);
    const saved = readSettledWorkRecord(file, store.check);
    if (saved.status === "recorded") {
      const identity = readDecisionIdentity(saved.value, id);
      if (identity && !belongsToScope(identity)) continue;
      const decision = decodeDecision(saved.value, id);
      if (decision) {
        if (belongs(decision)) yield decision;
        continue;
      }
    } else if (!absent(file) && !absent(`${file}.pending`)) {
      const before = readWorkRecord(file).value;
      const identity = readDecisionIdentity(before, id);
      if (identity && !belongsToScope(identity)) continue;
      const decision = decodeDecision(before, id);
      // 更新処理では対象、調停および受入の定義を変更しない。
      if (decision && !belongs(decision)) continue;
    }
    throw Error("work_decision_unconfirmed");
  }
}

/** 対象のロック下で使う。判別できない途中版から不在を推測しない。 */
export function observeOpenWorkDecision(
  root: string,
  target: Target,
): "open" | "none" | "unconfirmed" {
  try {
    const store = observeDecisionStore(root);
    const forTarget = (identity: DecisionIdentity) =>
      sameTarget(identity.target, target);
    for (const decision of readScopedDecisions(store, forTarget, forTarget)) {
      if (decision.status !== "closed")
        return store.check() ? "open" : "unconfirmed";
    }
    return store.check() ? "none" : "unconfirmed";
  } catch {
    return "unconfirmed";
  }
}

/** 現在の対象に対する判断を一件保存する。回答・適用は行わない。 */
export function registerAuthorizedWorkDecision(
  access: unknown,
  input: unknown,
  permitsText: (text: string) => boolean,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  const record = snapshotStateRecord(input, requestFields);
  const decision = record && captureRequest(record);
  if (!decision) return { status: "blocked", reason: "invalid_input" } as const;
  const { target, basis } = decision;
  const publication: DecisionPublication = {};
  const write = trackWorkPublication();
  try {
    const bound = bindDecisionRecords(authority);
    if (!bound) return unavailable;
    const { store, access } = bound;
    const current = () => access.effect() && access.cleanup();
    const permitted =
      typeof permitsText === "function" &&
      [decision.question, target.id, basis.taskId, basis.attemptId].every(
        (text) => permitsText(text),
      );
    if (!current()) return unavailable;
    if (!permitted) return contentNotPermitted;
    const taskFile = store.taskFile(basis.taskId);
    const savedTask =
      target.kind === "task" &&
      absent(`${taskFile}.pending`) &&
      !absent(taskFile)
        ? loadTask(taskFile, basis.taskId, store).task
        : null;
    const waiting = savedTask?.attempts.find(
      ({ id }) => id === basis.attemptId,
    );
    // 停止と実行枠の解放後に公開が止まっても、同じ設問だけを公開し直す。
    // 通常の判断用のロックを取る前に、既存の実行枠→所有者の順序で入り直す。
    if (waiting?.reviewWait && waiting.launchGeneration)
      return toPublicDecisionWrite(
        writePausedReviewDecision(
          authority,
          bound,
          {
            ...basis,
            workspaceId: waiting.workspaceId,
            launchGeneration: waiting.launchGeneration,
          },
          permitsText,
          reviewCleanupIsConfirmed,
        ),
      );
    const owner = savedTask?.objectiveId ?? null;
    const lock =
      target.kind === "objective"
        ? scopeName("objective", target.id)
        : workOwnerLockName(target.id, owner);
    const outcome = withWorkScope(store, lock, (live) => {
      const check = () => live() && current();
      if (!check()) return unavailable;
      const objectiveId = target.kind === "objective" ? target.id : owner;
      if (objectiveId !== null)
        cancelUnpublishedWorkMember(store, objectiveId, check);
      const unavailableBasis = blocked("decision_basis_unavailable");
      let continuation: ContinuationBasis | null = null;
      let acceptanceDefinition: string | null = null;
      if (target.kind === "objective") {
        const file = store.objectiveFile(target.id);
        if (!absent(`${file}.pending`)) return unavailable;
        if (absent(file)) return done({ status: "missing" } as const);
        const { objective } = loadObjective(file, target.id);
        if (
          objective.state !== "ended" ||
          !sameAttempt(objective.first, basis) ||
          !observeWorkCoordinationProgress(store, objective).settled
        )
          return unavailableBasis;
        acceptanceDefinition = objectiveDefinitionDigest(objective.definition);
      } else {
        if (!absent(`${taskFile}.pending`)) return unavailable;
        if (absent(taskFile)) return done({ status: "missing" } as const);
        const { task } = loadTask(taskFile, target.id, store);
        if (task.objectiveId !== owner) return unavailable;
        if (
          task.attempts.some(
            ({ id, reviewWait }) => id === basis.attemptId && reviewWait,
          )
        )
          return unavailableBasis;
        continuation = readPausedContinuation(store, task, basis.attemptId);
        if (!continuation) return unavailableBasis;
      }
      const id = randomUUID();
      const value = {
        id,
        ...decision,
        status: "open",
        respondentPrincipalId: authority.principalId,
        requestedAt: new Date().toISOString(),
        continuation,
        acceptanceDefinition,
      } as const satisfies WorkDecision;
      write.write(store.file(id), null, value, check, () => {
        publication.decisionId = id;
      });
      return done({ status: "created", decision: value } as const);
    });
    return toPublicDecisionWrite(
      settleDecisionScope(outcome, publication, write.state, access.disclose),
    );
  } catch {
    return publication.decisionId
      ? ({ status: "unconfirmed" } as const)
      : unavailable;
  }
}

function unconfirmedDecision(
  reason: DecisionUncertainty,
  publication: PublicationState,
  locks: readonly LockReference[],
  visible: UnconfirmedDecisionWrite["value"] = {},
) {
  return unconfirmed(reason, { publication, locks }, { ...visible });
}

type PublicUnconfirmedDecisionWrite = Readonly<
  { status: "unconfirmed"; reference?: LockReference } & DecisionPublication
>;
type PublicDecisionWrite<T> = T extends { status: "done"; value: infer Value }
  ? Value
  : T extends UnconfirmedDecisionWrite
    ?
        | PublicUnconfirmedDecisionWrite
        | ReturnType<typeof blocked<"not_authorized">>
    : T extends { reason: infer Reason extends string }
      ? Readonly<{ status: "blocked"; reason: Reason }>
      : never;

function toPublicDecisionWrite<T extends DecisionWrite<unknown, string>>(
  outcome: T,
): PublicDecisionWrite<T>;
function toPublicDecisionWrite(outcome: DecisionWrite<unknown, string>) {
  if (outcome.status === "done") return outcome.value;
  if (outcome.status === "unconfirmed") {
    const { discloseLock, authorizationDenied, ...publication } = outcome.value;
    if (authorizationDenied) return blocked("not_authorized");
    const reference = discloseLock && outcome.retained.locks[0];
    return {
      status: "unconfirmed",
      ...publication,
      ...(reference && { reference }),
    } as const;
  }
  return { status: "blocked", reason: outcome.reason } as const;
}

function settleDecisionScope<T extends DecisionWrite<unknown, string>>(
  outcome: ReturnType<typeof withWorkScope<T>>,
  publication: Readonly<DecisionPublication>,
  publicationState: PublicationState,
  disclose: WorkRecordAccess["disclose"],
): T | DecisionWrite<never, never> {
  const invocation =
    outcome.status === "done" || outcome.status === "unconfirmed"
      ? outcome.value
      : null;
  const returned: DecisionWrite<unknown, string> | undefined =
    invocation?.status === "returned" ? invocation.value : undefined;
  const nested = returned?.status === "unconfirmed" ? returned : undefined;
  const retained = nested?.retained.locks ?? [];
  const locks =
    outcome.status === "unconfirmed"
      ? [...outcome.retained.locks, ...retained]
      : retained;
  const uncertainty = (visible?: UnconfirmedDecisionWrite["value"]) =>
    unconfirmedDecision(
      outcome.status === "unconfirmed"
        ? "lock_unconfirmed"
        : (nested?.reason ?? "publication_unconfirmed"),
      publicationState,
      locks,
      visible,
    );
  const mayHaveSaved =
    publication.decisionId !== undefined || publicationState !== "not_issued";
  const disclosure = disclose();
  if (disclosure === "not_authorized")
    return mayHaveSaved
      ? uncertainty()
      : locks.length
        ? uncertainty({ authorizationDenied: true })
        : blocked("not_authorized");
  if (disclosure !== "allowed")
    return mayHaveSaved || outcome.status === "unconfirmed" || nested
      ? uncertainty()
      : unavailable;
  if (outcome.status === "busy") return outcome;
  if (outcome.status === "blocked") return unavailable;
  if (outcome.status === "unconfirmed") {
    return uncertainty({
      ...(outcome.value !== null && publication),
      ...(outcome.retained.locks.length && { discloseLock: true }),
    });
  }
  if (outcome.value.status === "threw")
    return mayHaveSaved ? uncertainty(publication) : unavailable;
  return outcome.value.value;
}

function sameTarget(a: Target, b: Target) {
  return a.kind === b.kind && a.id === b.id;
}

type DecisionMutation =
  | Readonly<{
      kind: "answer";
      value: { selectedOption: unknown; comment: unknown; evidence?: unknown };
      permitsText: (text: string) => boolean;
    }>
  | Readonly<{ kind: "close"; reason: string }>
  | Readonly<{ kind: "apply_acceptance"; applier: WorkRequester }>
  | Readonly<{
      kind: "prepare_continuation";
      canQueueResume: boolean;
      applier: WorkRequester;
    }>
  | Readonly<{
      kind: "complete_continuation";
      expected: Extract<WorkDecision, { status: "applying" }>;
      applied: boolean;
      reviewStoppedAt?: string;
    }>;

function isReviewStopDecision(decision: WorkDecision) {
  return (
    decision.kind === "continuation" &&
    decision.continuation?.reviewLimit === true &&
    "answer" in decision &&
    decision.answer?.selectedOption === "cancel"
  );
}

function isReviewResumeDecision(decision: WorkDecision) {
  return (
    decision.kind === "continuation" &&
    decision.continuation?.reviewLimit === true &&
    "answer" in decision &&
    decision.answer?.selectedOption === "resume"
  );
}

function matchesReviewResume(
  task: ReturnType<typeof loadTask>["task"],
  decision: WorkDecision,
) {
  const basis = decision.continuation;
  const attempt = task.attempts.find(
    ({ id }) => id === decision.basis.attemptId,
  );
  const resume = attempt?.reviewResume;
  return !!(
    basis &&
    task.id === decision.basis.taskId &&
    task.objectiveId === (basis.coordination?.objectiveId ?? null) &&
    attempt?.state === "accepted" &&
    attempt.workspaceId === basis.workspaceId &&
    attempt.launchGeneration === basis.launchGeneration &&
    resume?.ready &&
    resume.wait.decisionId === decision.id &&
    resume.wait.respondentPrincipalId === decision.respondentPrincipalId &&
    resume.previousLaunchGeneration === basis.launchGeneration &&
    (basis.coordination
      ? attempt.origin === "objective" &&
        sameAttempt(attempt.coordination, basis.coordination.first)
      : attempt.origin === "task")
  );
}

/**
 * 実行引渡しロック内で、適用済みの一件だけを観測する。
 * principalIdは試行の現在の開始者（適用時に適用者へ置き換えたもの）で、判断の適用者と一致する必要がある。
 * 判断を求めた本人（respondentPrincipalId）とは照合しない。
 */
export function hasAppliedWorkReviewResume(
  root: string,
  binding: string,
  task: ReturnType<typeof loadTask>["task"],
  attemptId: string,
  decisionId: string,
  principalId: string,
  current: () => boolean,
) {
  const store = observeDecisionStore(root);
  const check = () => current() && store.check();
  if (store.binding !== binding || !check()) return false;
  const observed = readDecision(store.file(decisionId), decisionId, check);
  const decision = observed?.decision;
  return !!(
    decision &&
    (decision.status === "applied" ||
      (decision.status === "closed" && decision.appliedAt !== undefined)) &&
    decision.applicationId === decisionId &&
    decision.appliedBy?.principalId === principalId &&
    decision.basis.attemptId === attemptId &&
    isReviewResumeDecision(decision) &&
    matchesReviewResume(task, decision) &&
    check()
  );
}

function readReviewStopTime(
  task: ReturnType<typeof loadTask>["task"],
  decision: WorkDecision,
) {
  const basis = decision.continuation;
  const attempt = task.attempts.find(
    ({ id }) => id === decision.basis.attemptId,
  );
  return basis &&
    task.id === decision.basis.taskId &&
    task.objectiveId === (basis.coordination?.objectiveId ?? null) &&
    attempt?.state === "terminal" &&
    attempt.workspaceId === basis.workspaceId &&
    attempt.launchGeneration === basis.launchGeneration &&
    attempt.reviewStop?.decisionId === decision.id &&
    (basis.coordination
      ? attempt.origin === "objective" &&
        sameAttempt(attempt.coordination, basis.coordination.first)
      : attempt.origin === "task")
    ? attempt.reviewStop.stoppedAt
    : undefined;
}

/** レビュー上限判断だけは、元の確定版から同じ途中版を照合して再入場する。 */
function readDecisionMutationBase(
  file: string,
  id: string,
  check: () => boolean,
  change: Readonly<{ kind: DecisionMutation["kind"] }>,
) {
  const settled = readDecision(file, id, check);
  if (settled !== undefined) return settled && { ...settled, pending: false };
  if (
    (change.kind !== "prepare_continuation" &&
      change.kind !== "complete_continuation") ||
    absent(file) ||
    absent(`${file}.pending`) ||
    !check()
  )
    return undefined;
  const { value, bytes } = readWorkRecord(file);
  const decision = decodeDecision(value, id);
  return decision &&
    (isReviewStopDecision(decision) || isReviewResumeDecision(decision))
    ? { bytes, decision, pending: true }
    : undefined;
}

function updateDecision(
  access: unknown,
  id: unknown,
  change: DecisionMutation,
  permitsDecision: ((decision: WorkDecision) => boolean) | null,
  preserveReviewLock?: (
    reference: LockReference,
    decision: WorkDecision,
  ) => void,
  scope?: BoundDecisionStore &
    Partial<Pick<ContinuationStore, "bindWorkspace" | "workspaceIsCurrent">>,
  observed?: WorkRecordAuthority,
) {
  const authority =
    scope?.authority ?? observed ?? observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  if (!isWorkDecisionId(id))
    return { status: "blocked", reason: "invalid_input" } as const;
  if (
    change.kind !== "complete_continuation" &&
    typeof permitsDecision !== "function"
  )
    return contentNotPermitted;
  const missing = { status: "missing" } as const;
  const conflict = blocked("decision_already_resolved");
  const publication: DecisionPublication = {};
  const write = trackWorkPublication();
  let reviewLockOwner: WorkDecision | undefined;
  try {
    const bound = scope?.decisions ?? bindDecisionRecords(authority);
    if (!bound) return unavailable;
    const { store } = bound;
    const recordAccess = scope
      ? bindWorkRecordAccess(
          bound.access.effect,
          () =>
            bound.access.cleanup() && (scope.workspaceIsCurrent?.() ?? true),
        )
      : bound.access;
    const current = () => recordAccess.effect() && recordAccess.cleanup();
    const file = store.file(id);
    const initial = readDecisionMutationBase(file, id, current, change);
    if (initial === undefined || !current()) return unavailable;
    // 回答・適用・閉鎖は、判断を求めた本人に限らずリポジトリの書込み権限者が行える（D-R7）。
    if (!initial) return missing;
    if (initial.decision.status === "closed") {
      if (
        change.kind !== "close" ||
        change.reason !== initial.decision.closeReason
      )
        return conflict;
      const permitted = permitsDecision?.(initial.decision) === true;
      if (!current()) return unavailable;
      return permitted
        ? ({ status: "saved", decision: initial.decision } as const)
        : contentNotPermitted;
    }
    const { target } = initial.decision;
    const taskFile = store.taskFile(target.id);
    const owner =
      target.kind === "task"
        ? loadTask(taskFile, target.id, store).task.objectiveId
        : null;
    const lock =
      target.kind === "task"
        ? workOwnerLockName(target.id, owner)
        : scopeName("objective", target.id);
    const outcome = withWorkScope(store, lock, (live) => {
      const check = () => live() && current();
      if (!check()) return unavailable;
      const saved = readDecisionMutationBase(file, id, check, change);
      if (!saved || !sameTarget(saved.decision.target, target))
        return unavailable;
      const { decision } = saved;
      // 再開を引き受けられないときは、別の作成中断も片付けない。適用途中は元の照合を維持する。
      const resumeWithoutDispatcher =
        change.kind === "prepare_continuation" &&
        !change.canQueueResume &&
        decision.kind === "continuation" &&
        !!decision.continuation &&
        (decision.status === "answered" ||
          decision.status === "applying" ||
          decision.status === "applied") &&
        decision.answer.selectedOption === "resume";
      const newResumeWithoutDispatcher =
        resumeWithoutDispatcher && decision.status === "answered";
      const objectiveId = target.kind === "objective" ? target.id : owner;
      if (!resumeWithoutDispatcher && objectiveId !== null)
        cancelUnpublishedWorkMember(store, objectiveId, check);
      if (
        !newResumeWithoutDispatcher &&
        change.kind === "prepare_continuation" &&
        scope?.bindWorkspace &&
        decision.kind === "continuation" &&
        decision.continuation &&
        (decision.status === "applying" ||
          (decision.status === "answered" &&
            (decision.answer.selectedOption !== "resume" ||
              change.canQueueResume)) ||
          (decision.status === "applied" &&
            change.canQueueResume &&
            isReviewResumeDecision(decision) &&
            matchesReviewResume(
              loadTask(taskFile, target.id, store).task,
              decision,
            )))
      ) {
        if (decision.status !== "answered") {
          publication.decisionId = decision.id;
          publication.applicationId = decision.applicationId;
        }
        if (!scope.bindWorkspace(decision.continuation.workspaceId))
          return unavailable;
      }
      if (permitsDecision) {
        if (!check()) return unavailable;
        const permitted = permitsDecision(decision) === true;
        if (!check()) return unavailable;
        if (!permitted) return contentNotPermitted;
      }
      if (newResumeWithoutDispatcher)
        return blocked("attempt_dispatch_unavailable");
      if (decision.status === "closed")
        return change.kind === "close" && change.reason === decision.closeReason
          ? done({ status: "saved", decision } as const)
          : conflict;
      if (
        decision.status === "applying" &&
        change.kind !== "complete_continuation"
      ) {
        if (
          change.kind === "prepare_continuation" &&
          (isReviewStopDecision(decision) ||
            isReviewResumeDecision(decision)) &&
          decision.applicationId === id &&
          (!saved.pending ||
            (absent(`${taskFile}.pending`) &&
              (isReviewStopDecision(decision)
                ? readReviewStopTime(
                    loadTask(taskFile, target.id, store).task,
                    decision,
                  )
                : matchesReviewResume(
                    loadTask(taskFile, target.id, store).task,
                    decision,
                  ))))
        )
          return done({ status: "prepared", decision } as const);
        return unconfirmedDecision("application_unconfirmed", write.state, [], {
          decisionId: id,
          applicationId: decision.applicationId,
        });
      }
      if (
        !saved.pending &&
        decision.status === "applied" &&
        ((change.kind === "prepare_continuation" &&
          decision.kind === "continuation") ||
          (change.kind === "apply_acceptance" &&
            decision.kind === "acceptance"))
      ) {
        if (
          isReviewStopDecision(decision) &&
          (decision.applicationId !== id ||
            !absent(`${taskFile}.pending`) ||
            readReviewStopTime(
              loadTask(taskFile, target.id, store).task,
              decision,
            ) !== decision.appliedAt)
        )
          return unavailable;
        return done({ status: "saved", decision } as const);
      }
      let task: ReturnType<typeof loadTask>["task"] | null = null;
      let objective: ReturnType<typeof loadObjective>["objective"] | null =
        null;
      if (target.kind === "task") {
        if (!absent(`${taskFile}.pending`)) return unavailable;
        task = loadTask(taskFile, target.id, store).task;
        if (task.objectiveId !== owner) return unavailable;
        const reviewWait = task.attempts.find(
          ({ id }) => id === decision.basis.attemptId,
        )?.reviewWait;
        if (
          reviewWait &&
          (change.kind === "close" ||
            (change.kind === "prepare_continuation" &&
              (reviewWait.decisionId !== id ||
                !(
                  isReviewStopDecision(decision) ||
                  isReviewResumeDecision(decision)
                ))))
        )
          return blocked("decision_basis_unavailable");
      } else {
        const objectiveFile = store.objectiveFile(target.id);
        if (!absent(`${objectiveFile}.pending`) || absent(objectiveFile))
          return unavailable;
        objective = loadObjective(objectiveFile, target.id).objective;
      }
      let next: WorkDecision;
      if (change.kind === "apply_acceptance") {
        if (
          decision.kind !== "acceptance" ||
          decision.status !== "answered" ||
          objective?.state !== "ended" ||
          !sameAttempt(objective.first, decision.basis) ||
          objectiveDefinitionDigest(objective.definition) !==
            decision.acceptanceDefinition
        )
          return blocked("decision_basis_unavailable");
        const progress = observeWorkCoordinationProgress(store, objective);
        if (
          !progress.settled ||
          (decision.answer.selectedOption === "accept" &&
            progress.tasks.some(
              ({ attempt }) => attempt?.outcome !== "completed",
            ))
        )
          return blocked("acceptance_tasks_unconfirmed");
        const evidence = decision.answer.evidence ?? [];
        if (
          (decision.answer.selectedOption !== "wait" ||
            evidence.length !== 0) &&
          (evidence.length !== objective.definition.acceptanceCriteria.length ||
            evidence.some(
              (entry) =>
                !progress.tasks.some(
                  ({ taskId, attempt }) =>
                    taskId === entry.taskId &&
                    attempt?.id === entry.attemptId &&
                    attempt.state === "terminal",
                ),
            ))
        )
          return blocked("acceptance_evidence_unconfirmed");
        if (
          readFinalAcceptance(
            store,
            decision.target.id,
            decision.basis,
            decision.acceptanceDefinition,
          )
        )
          return conflict;
        next = {
          ...decision,
          status: "applied",
          applicationId: randomUUID(),
          appliedAt: new Date().toISOString(),
          appliedBy: change.applier,
        };
      } else if (change.kind === "prepare_continuation") {
        const basis = decision.continuation;
        const invalidBasis = blocked("decision_basis_unavailable");
        if (
          decision.kind !== "continuation" ||
          decision.status !== "answered" ||
          !basis
        )
          return invalidBasis;
        const current =
          task && readPausedContinuation(store, task, decision.basis.attemptId);
        if (!current || !sameContinuation(basis, current)) return invalidBasis;
        // 適用者を記録する。試行の開始者はこの適用者へ置き換える（再入場でも同じ適用者を使う）。
        next = {
          ...decision,
          status: "applying",
          applicationId: basis.reviewLimit ? id : randomUUID(),
          appliedBy: change.applier,
        };
      } else if (change.kind === "complete_continuation") {
        // 内部完了は、内容検査と送達に使った同じ版だけを受け取る。
        if (
          decision.status !== "applying" ||
          !isDeepStrictEqual(decision, change.expected)
        )
          return conflict;
        if (isReviewStopDecision(decision) && change.applied) {
          if (
            !change.reviewStoppedAt ||
            !task ||
            readReviewStopTime(task, decision) !== change.reviewStoppedAt ||
            decision.applicationId !== id
          )
            return conflict;
        } else if (change.reviewStoppedAt !== undefined) return conflict;
        if (
          isReviewResumeDecision(decision) &&
          change.applied &&
          (!task ||
            !matchesReviewResume(task, decision) ||
            decision.applicationId !== id)
        )
          return conflict;
        if (change.applied)
          next = {
            ...decision,
            status: "applied",
            appliedAt:
              change.reviewStoppedAt ??
              (isReviewResumeDecision(decision)
                ? decision.answer.answeredAt
                : new Date().toISOString()),
          };
        else {
          const {
            applicationId: _applicationId,
            appliedBy: _appliedBy,
            ...details
          } = decision;
          next = { ...details, status: "answered" };
        }
      } else if (change.kind === "answer") {
        const answer = captureAnswer(decision.kind, change.value);
        if (!answer) return blocked("invalid_input");
        if (
          (answer.comment !== null && !change.permitsText(answer.comment)) ||
          ("evidence" in answer &&
            !answer.evidence.every(({ evidenceId, taskId, attemptId }) =>
              [evidenceId, taskId, attemptId].every(change.permitsText),
            ))
        )
          return contentNotPermitted;
        if (decision.status === "applied") return conflict;
        if (decision.status === "answered")
          return decision.answer.selectedOption === answer.selectedOption &&
            decision.answer.comment === answer.comment &&
            JSON.stringify(decision.answer.evidence) ===
              JSON.stringify("evidence" in answer ? answer.evidence : undefined)
            ? done({ status: "saved", decision } as const)
            : conflict;
        next = {
          ...decision,
          status: "answered",
          answer: { ...answer, answeredAt: new Date().toISOString() },
        };
      } else {
        next = {
          ...decision,
          status: "closed",
          answer: "answer" in decision ? decision.answer : null,
          closeReason: change.reason,
          closedAt: new Date().toISOString(),
        };
      }
      const recordPublication = () => {
        publication.decisionId = id;
        if (next.status === "applying" || next.status === "applied")
          publication.applicationId = next.applicationId;
        if (
          publication.applicationId === decision.id &&
          (isReviewStopDecision(decision) || isReviewResumeDecision(decision))
        )
          reviewLockOwner = decision;
      };
      if (saved.pending) {
        recordPublication();
        write.finish(file, saved.bytes, next, check);
      } else write.write(file, saved.bytes, next, check, recordPublication);
      if (change.kind === "prepare_continuation" && next.status === "applying")
        return done({ status: "prepared", decision: next } as const);
      return done({ status: "saved", decision: next } as const);
    });
    if (
      preserveReviewLock &&
      outcome.status === "unconfirmed" &&
      outcome.value !== null &&
      reviewLockOwner
    ) {
      // 公開認可が失効しても、既に着手した元の書込みの技術回復だけは保全する。
      preserveReviewLock(outcome.retained.locks[0], reviewLockOwner);
    }
    return toPublicDecisionWrite(
      settleDecisionScope(
        outcome,
        publication,
        write.state,
        recordAccess.disclose,
      ),
    );
  } catch {
    return publication.decisionId
      ? ({ status: "unconfirmed" } as const)
      : unavailable;
  }
}

/** 対象の同じ停止が続く場合だけ、送達前に適用の処理IDを確定する。 */
export function prepareContinuationDecisionApplication(
  scope: ContinuationStore,
  id: unknown,
  permitsDecision: (decision: WorkDecision) => boolean,
  applier: WorkRequester,
  canQueueResume = true,
  preserveReviewLock?: (
    reference: LockReference,
    decision: WorkDecision,
  ) => void,
) {
  return updateDecision(
    undefined,
    id,
    { kind: "prepare_continuation", canQueueResume, applier },
    permitsDecision,
    preserveReviewLock,
    scope,
  );
}

/** 既存の試行Ownerが確定した結果だけを、元の適用中の判断へ記録する。 */
export function completeContinuationDecisionApplication(
  scope: ContinuationStore,
  expected: Extract<WorkDecision, { status: "applying" }>,
  applied: boolean,
  reviewStoppedAt?: string,
  preserveReviewLock?: (
    reference: LockReference,
    decision: WorkDecision,
  ) => void,
) {
  return updateDecision(
    undefined,
    expected.id,
    {
      kind: "complete_continuation",
      expected,
      applied,
      ...(reviewStoppedAt !== undefined && { reviewStoppedAt }),
    },
    null,
    preserveReviewLock,
    scope,
  );
}

/** 回答した事実だけを保存する。調停・試行・待機列には書き込まない。 */
export function answerAuthorizedWorkDecision(
  access: unknown,
  id: unknown,
  input: unknown,
  permitsText: (text: string) => boolean,
  permitsDecision: (decision: WorkDecision) => boolean,
) {
  // 登録・回答・適用・取下げで、認可→入力→内容の許可の順に確かめる。
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  const answer = isWorkDecisionId(id)
    ? (snapshotStateRecord(input, answerWithEvidenceFields) ??
      snapshotStateRecord(input, answerFields))
    : null;
  if (!answer) return { status: "blocked", reason: "invalid_input" } as const;
  if (typeof permitsText !== "function") return contentNotPermitted;
  return updateDecision(
    access,
    id,
    { kind: "answer", value: answer, permitsText },
    permitsDecision,
    undefined,
    undefined,
    authority,
  );
}

/** 同じ終了済み調停について、条件と根拠の対応だけを書き込む。 @trace ARCH-000008 */
export function applyWorkAcceptanceDecision(
  scope: BoundDecisionStore,
  id: string,
  permitsDecision: (decision: WorkDecision) => boolean,
  applier: WorkRequester,
) {
  const result = updateDecision(
    undefined,
    id,
    { kind: "apply_acceptance", applier },
    permitsDecision,
    undefined,
    scope,
  );
  return result.status === "saved" && result.decision.status === "applied"
    ? ({ status: "applied", decision: result.decision } as const)
    : result;
}

/** 判断を取り下げる。回答は残し、対象への操作は行わない。 */
export function closeAuthorizedWorkDecision(
  access: unknown,
  id: unknown,
  reason: unknown,
  permitsText: (text: string) => boolean,
  permitsDecision: (decision: WorkDecision) => boolean,
) {
  // 回答と同じく、認可を確かめる前に内容の許可を呼ばない。
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  if (!isWorkDecisionId(id) || !decisionText(reason))
    return { status: "blocked", reason: "invalid_input" } as const;
  if (typeof permitsText !== "function" || !permitsText(reason))
    return contentNotPermitted;
  return updateDecision(
    access,
    id,
    { kind: "close", reason },
    permitsDecision,
    undefined,
    undefined,
    authority,
  );
}

export type WorkDecisionListQuery = Readonly<{
  limit: number;
  cursor?: string;
  target?: Target;
  status?: WorkDecision["status"];
}>;

/** 先に対象・状態で絞り込んでからページを区切る。 */
export function listAuthorizedWorkDecisions(
  access: unknown,
  query: WorkDecisionListQuery,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  const { limit, cursor, target, status } = query;
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    (cursor !== undefined && !uuid.test(cursor)) ||
    (target !== undefined &&
      ((target.kind !== "task" && target.kind !== "objective") ||
        !usableRecordId(target.id))) ||
    (status !== undefined &&
      status !== "open" &&
      status !== "answered" &&
      status !== "applying" &&
      status !== "applied" &&
      status !== "closed")
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  return withWorkRecordRead(authority, observeDecisionStore, (store) => {
    const result: WorkDecision[] = [];
    for (const name of fs.readdirSync(store.directory).sort()) {
      if (!isWorkRecordFileName(name) || name.endsWith(".json.pending"))
        continue;
      const id = name.slice(0, -5);
      if (!name.endsWith(".json") || !uuid.test(id)) return unavailable;
      if (cursor !== undefined && id <= cursor) continue;
      const { value } = readWorkRecord(store.file(id));
      // 判断の照会はリポジトリの読取り権限者に開く（D-R7）。判断を求めた本人では絞らない。
      const identity = readDecisionIdentity(value, id);
      if (identity && target && !sameTarget(target, identity.target)) continue;
      const decision = decodeDecision(value, id);
      if (!decision) return unavailable;
      if (
        (target && !sameTarget(target, decision.target)) ||
        (status && status !== decision.status)
      )
        continue;
      result.push(decision);
      if (result.length > limit) break;
    }
    const decisions = result.slice(0, limit);
    return {
      status: "available",
      value: {
        decisions,
        continuation:
          result.length > limit ? (decisions.at(-1)?.id ?? null) : null,
      },
    } as const;
  });
}

function sameAttempt(left: AttemptPair, right: AttemptPair) {
  return left.taskId === right.taskId && left.attemptId === right.attemptId;
}

function readFinalAcceptance(
  store: ReturnType<typeof observeDecisionStore>,
  objectiveId: string,
  basis: AttemptPair,
  definition: string | null,
) {
  let result: "accepted" | "returned" | null = null;
  for (const decision of readScopedDecisions(
    store,
    (identity) =>
      identity.kind === "acceptance" &&
      identity.target.kind === "objective" &&
      identity.target.id === objectiveId,
    (candidate) =>
      candidate.kind === "acceptance" &&
      candidate.target.kind === "objective" &&
      candidate.target.id === objectiveId &&
      sameAttempt(candidate.basis, basis) &&
      candidate.acceptanceDefinition === definition,
  )) {
    if (
      decision.status !== "applied" &&
      (decision.status !== "closed" || !decision.appliedAt)
    )
      continue;
    const option = decision.answer?.selectedOption;
    if (option === "wait") continue;
    if (result !== null || (option !== "accept" && option !== "return"))
      throw Error("work_acceptance_unconfirmed");
    result = option === "accept" ? "accepted" : "returned";
  }
  return result;
}

/** 本文の表示は確定版だけを読み、適用・回復の判定では途中版も確認する。 */
export function readAuthorizedWorkDecision(
  access: unknown,
  id: unknown,
  purpose: "display" | "application",
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  if (!isWorkDecisionId(id))
    return { status: "blocked", reason: "invalid_input" } as const;
  return withWorkRecordRead(authority, observeDecisionStore, (store, current) =>
    readDecisionView(store, current, id, purpose),
  );
}

/** 適用の分岐と回復の照会では、処置と同じ保存先を読み直す。 */
export function readBoundDecisionForApplication(
  scope: BoundDecisionStore,
  id: string,
) {
  const { decisions } = scope;
  const canDisclose = () => decisions.access.disclose() === "allowed";
  try {
    if (!canDisclose()) return unavailable;
    const result = readDecisionView(
      decisions.store,
      canDisclose,
      id,
      "application",
    );
    return canDisclose() ? result : unavailable;
  } catch {
    return unavailable;
  }
}

function readDecisionView(
  store: ReturnType<typeof observeDecisionStore>,
  current: () => boolean,
  id: string,
  purpose: "display" | "application",
) {
  const file = store.file(id);
  let decision: WorkDecision | null;
  if (purpose === "display") {
    if (absent(file))
      return current() && absent(file)
        ? ({ status: "missing" } as const)
        : unavailable;
    const confirmed = decodeDecision(readWorkRecord(file).value, id);
    if (!confirmed) return unavailable;
    decision = confirmed;
  } else {
    const settled = readDecisionMutationBase(file, id, current, {
      kind: "prepare_continuation",
    });
    if (settled === undefined) return unavailable;
    decision = settled?.decision ?? null;
  }
  return decision
    ? ({ status: "available", decision } as const)
    : ({ status: "missing" } as const);
}

const reviewCleanupIsConfirmed: Parameters<
  typeof writePausedReviewDecision
>[4] = (authority, taskId, attempt) =>
  observeAttemptWriteRecovery(authority, taskId, [attempt]) === "none";

/** 実行枠の読戻しと未解決の書込み回復の両方を照合して判断を公開する。 @trace ARCH-000008 */
export function publishPausedWorkReviewDecision(
  access: unknown,
  input: Parameters<typeof writePausedReviewDecision>[2],
  permitsText: (text: string) => boolean,
) {
  const authority = observeWorkDefinitionRepository(access);
  if (!authority)
    return { status: "blocked", reason: "not_authorized" } as const;
  if (typeof permitsText !== "function") return contentNotPermitted;
  try {
    const bound = bindDecisionRecords(authority);
    return bound
      ? toPublicDecisionWrite(
          writePausedReviewDecision(
            authority,
            bound,
            input,
            permitsText,
            reviewCleanupIsConfirmed,
          ),
        )
      : unavailable;
  } catch {
    return unavailable;
  }
}
