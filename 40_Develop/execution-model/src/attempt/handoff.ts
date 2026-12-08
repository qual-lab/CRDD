/**
 * 待ち行列の項目を、一つの作業領域の実行枠へ引き渡す。
 * @responsibility 所有権・元Attempt・取出しの相関を保ち、起動そのものは行わない。
 * @trace ARCH-000008
 * @boundary 認可と実Worktreeの確認を呼出し側へ、保存と排他を本モジュールへ分ける。
 */

import { randomUUID } from "node:crypto";
import path from "node:path";
import type { Lock, LockReference } from "@qual-lab/crdd-lock";
import { hasAppliedWorkReviewResume } from "../decision/crud.ts";
import { cancelUnpublishedWorkMember } from "../objective/member-creation.ts";
import { readIndexedWorkGraph } from "../objective/membership.ts";
import { loadObjective } from "../objective/record.ts";
import {
  hasOnlyExpectedWorkDockerIntent,
  resolveWorkDockerCompletion,
  resolveWorkReviewClosure,
} from "../recovery/docker-home.ts";
import {
  reserveWorkHostStart,
  resolveWorkHostCleanup,
} from "../recovery/host-record.ts";
import { recordTechnicalCompletion } from "../recovery/technical-retention.ts";
import {
  captureWorkWriteRecovery,
  observeDisclosableWorkRecovery,
  type ObservedWorkWriteRecovery,
} from "../recovery/work-write.ts";
import { absent, publish } from "../store/codec.ts";
import {
  executionStorageRoot,
  isWorkspaceId,
  usableRecordId,
} from "../store/layout.ts";
import {
  acquireWorkLock,
  finishWorkLock,
  isWorkLockContention,
  observeWorkDefinitionRepository,
  scopeName,
  withWorkScope,
  workOwnerLockName,
} from "../store/lock.ts";
import {
  type PublicationState,
  type Unconfirmed,
  unconfirmed,
} from "../store/outcome.ts";
import { retryWhile, STORAGE_CONTENTION } from "../store/retry.ts";
import { isResourceId, snapshotStateRecord } from "../store/value.ts";
import { loadTask } from "../task/record.ts";
import {
  acquireWorkWorkspaceLock,
  observeWorkStore,
  readWorkspaceObjectiveOwner,
} from "../workspace/crud.ts";
import {
  findQueueItemMatch,
  isWorkProcessIdentity,
  type QueueItem,
  sameWorkItem,
  type WorkProcessIdentity,
} from "../workspace/identity.ts";
import { readQueue } from "../workspace/queue.ts";
import {
  bindWorkSettlement,
  type WorkSettlementInput,
  type WorkSettlementOutcome,
} from "./settlement.ts";
import { claimWorkAttempt } from "./transition.ts";
import type {
  WorkAttemptReview,
  WorkReviewDetails,
  WorkReviewResume,
  WorkReviewWait,
} from "./types.ts";
import {
  captureWorkAttemptReview,
  captureWorkReviewDetails,
  captureWorkReviewWait,
  workReviewDetailsDigest,
  workReviewFindingsDigest,
} from "./validation.ts";

type Store = ReturnType<typeof observeWorkStore>;
type WorkReviewPause = Pick<
  WorkReviewWait,
  "roundLimit" | "selections" | "findings"
>;

export type WorkObjectiveTarget = Readonly<{
  objectiveId: string;
  first: QueueItem;
  firstLaunch?: true;
}>;

export type WorkHandoffAccess = Readonly<{
  root: Readonly<{ directory: string }>;
  principalId: string;
  revalidate: () => boolean;
  confirmWorkspace: () => boolean | "standalone_only";
  captureLaunchProcess?: () => Promise<WorkProcessIdentity | null>;
}>;

type WorkHandoffUnconfirmed = Readonly<{
  status: "unconfirmed";
  workspaceId: string;
  item: QueueItem | null;
  reference: LockReference | null;
  shortLockReference?: LockReference;
  recoveryId?: string;
}>;
type RedactedUnconfirmed = Readonly<{
  status: "unconfirmed";
  workspaceId?: never;
  item?: never;
  reference?: never;
  shortLockReference?: never;
  recoveryId?: never;
}>;

type SettleHandoff = (input: WorkSettlementInput) =>
  | Readonly<{
      status: "settled";
      state: "paused" | "terminal";
      item: QueueItem;
      decisionId?: string;
    }>
  | Readonly<{
      status: "blocked";
      reason: "work_contended" | "stale_launch" | "not_authorized";
    }>
  | Readonly<{
      status: "unconfirmed";
      item: QueueItem;
      reference: LockReference;
      workReference?: LockReference;
      recoveryId?: string;
    }>
  | RedactedUnconfirmed;

type WorkSettlementObservation = Readonly<{
  result: ReturnType<SettleHandoff>;
  contended: boolean;
}>;

type Handoff =
  | Readonly<{
      status: "prepared";
      workspaceId: string;
      item: QueueItem;
      definition: ReturnType<typeof loadTask>["task"]["definition"];
      reviewResume?: ReviewResumeLaunch;
      /** 実行枠は終了処置だけが解放する。ここでは生存と結合値だけを観測できる。 */
      launch: Pick<Lock, "reference" | "assertLive">;
      bindCleanup: (confirmTarget: () => boolean) => Readonly<{
        isCurrent: () => boolean;
        settleBeforeHost: (
          outcome: "failed" | "cancelled",
        ) => WorkSettlementObservation;
        bindHostOperation: (operationId: string) => object | null;
        settleWithoutDocker: (
          saved: object,
          outcome: "failed" | "cancelled",
        ) => WorkSettlementObservation;
        settleDocker: (saved: object) => WorkSettlementObservation;
        settleReviewedDocker: (
          saved: readonly object[],
          outcome: "paused" | "completed" | "failed" | "cancelled",
          review?: WorkAttemptReview,
          pause?: WorkReviewPause,
          details?: WorkReviewDetails,
          reviewRejected?: true,
        ) => WorkSettlementObservation;
      }> | null;
      settle: SettleHandoff;
    }>
  | Readonly<{
      status: "blocked";
      reason:
        | "invalid_workspace"
        | "invalid_attempt"
        | "not_authorized"
        | "workspace_unavailable"
        | "storage_unavailable"
        | "workspace_busy"
        | "empty"
        | "objective_paused"
        | "attempt_not_next"
        | "attempt_generation_changed"
        | "work_contended";
    }>
  | WorkHandoffUnconfirmed
  | RedactedUnconfirmed;

type HandoffLocks =
  | readonly []
  | readonly [LockReference]
  | readonly [LockReference, LockReference];
type HandoffFailure = Unconfirmed<
  "handoff_unconfirmed",
  Readonly<{ workspaceId: string; recovery?: ObservedWorkWriteRecovery }>,
  HandoffLocks
>;

const requestedAttemptFields = new Set(["taskId", "attemptId"]);
const queueRemovalRetryBudgetMs = 10_000;

function* queueRemovalDelays(deadline: number, remaining: number) {
  let interval = 0;
  for (let retry = 0; remaining > 0; retry++) {
    interval = STORAGE_CONTENTION[retry] ?? interval;
    yield Math.min(interval, Math.ceil(remaining));
    remaining = deadline - performance.now();
  }
}

function handoffFailure(
  workspaceId: string,
  item: QueueItem | null,
  reference: LockReference | null,
  {
    shortLockReference,
    recovery,
    publication = "unconfirmed",
  }: Readonly<{
    shortLockReference?: LockReference | undefined;
    recovery?: ObservedWorkWriteRecovery | undefined;
    publication?: PublicationState;
  }> = {},
): HandoffFailure {
  const locks: HandoffLocks = reference
    ? shortLockReference
      ? [reference, shortLockReference]
      : [reference]
    : [];
  return unconfirmed(
    "handoff_unconfirmed",
    {
      locks,
      ...(item && { item }),
      publication,
    },
    { workspaceId, ...(recovery && { recovery }) },
  );
}

function toPublicHandoffFailure(
  failure: HandoffFailure,
  matches: boolean,
  mayDisclose: () => boolean,
): WorkHandoffUnconfirmed | RedactedUnconfirmed {
  const { workspaceId, recovery } = failure.value;
  const observed = observeDisclosableWorkRecovery(
    matches ? recovery : undefined,
    mayDisclose,
  );
  if (observed.status === "hidden")
    return Object.freeze({ status: "unconfirmed" });
  if (!matches)
    return { status: "unconfirmed", workspaceId, item: null, reference: null };
  const {
    item,
    locks: [reference, shortLockReference],
  } = failure.retained;
  return {
    status: "unconfirmed",
    workspaceId,
    item: item ? { taskId: item.taskId, attemptId: item.attemptId } : null,
    reference: reference ?? null,
    ...(shortLockReference && { shortLockReference }),
    ...(observed.status === "current" && { recoveryId: observed.id }),
  };
}

type HandoffCandidate = Readonly<{
  item: QueueItem;
  membership: string | null;
  coordination: QueueItem | undefined;
  launchGeneration: string | undefined;
}>;

type ReviewResumeLaunch = Readonly<{
  selections: WorkReviewResume["wait"]["selections"];
  nextRound: number;
  roundLimit: number;
  findings: WorkReviewResume["wait"]["findings"];
}>;

function nextWaitingTask(
  store: Store,
  workspaceId: string,
  owner: ReturnType<typeof readWorkspaceObjectiveOwner>,
  retainUnresolvedAttempt: (candidate: HandoffCandidate) => void,
) {
  if (!absent(`${store.queueFile}.pending`))
    throw new Error("workspace_queue_pending");
  if (!store.canUseRegistration())
    throw new Error("workspace_registration_unconfirmed");
  for (const item of readQueue(store.queueFile).queue) {
    const { task } = loadTask(store.taskFile(item.taskId), item.taskId);
    const attempt = task.attempts.find(
      (candidate) => candidate.id === item.attemptId,
    );
    if (!attempt || attempt.workspaceId !== workspaceId)
      throw new Error("workspace_attempt_unconfirmed");
    const candidate = {
      item,
      membership: task.objectiveId,
      coordination: attempt.coordination,
      launchGeneration: attempt.launchGeneration,
    };
    if (attempt.state === "dispatching") {
      retainUnresolvedAttempt(candidate);
      throw new Error("workspace_attempt_unconfirmed");
    }
    if (attempt.state === "terminal" || attempt.state === "paused") continue;
    if (
      owner &&
      (attempt.origin !== "objective" ||
        task.objectiveId !== owner.id ||
        !sameWorkItem(attempt.coordination, owner.first))
    )
      continue;
    return candidate;
  }
  return null;
}

function claim(
  store: Store,
  lease: Lock,
  workspaceId: string,
  selected: NonNullable<ReturnType<typeof nextWaitingTask>>,
  ownerId: string | undefined,
  firstLaunch: boolean,
  previousLaunchGeneration: string | undefined,
  reviewDecisionId: string | undefined,
  principalId: string,
  repositoryRoot: string,
  launchProcess: WorkProcessIdentity | undefined,
  publication: Readonly<{ preserve: () => void; begin: () => void }>,
  retainShortLock: (reference: LockReference | null) => void,
  current: () => boolean,
) {
  const { item, membership } = selected;
  const name = workOwnerLockName(item.taskId, membership);
  if (!current() || !store.check() || !lease.assertLive())
    throw Error("workspace_work_unconfirmed");
  const acquired = acquireWorkLock(store, name);
  if (acquired.status !== "acquired") {
    if (isWorkLockContention(acquired)) return false;
    retainShortLock(acquired.reference);
    throw new Error("workspace_work_lock_unconfirmed");
  }
  const lock = acquired.lock;
  let released = false;
  const prepareSelection = () => {
    const check = () =>
      current() && store.check() && lease.assertLive() && lock.assertLive();
    const file = store.taskFile(item.taskId);
    if (!check() || !absent(`${file}.pending`))
      throw new Error("workspace_work_unconfirmed");
    const { task, bytes } = loadTask(file, item.taskId);
    const attempt = task.attempts.find(
      (current) => current.id === item.attemptId,
    );
    if (
      task.objectiveId === membership &&
      attempt?.workspaceId === workspaceId &&
      attempt.state === "terminal" &&
      attempt.outcome === "cancelled"
    )
      return "stale" as const;
    if (
      task.objectiveId !== membership ||
      !attempt ||
      attempt.state !== "accepted" ||
      attempt.workspaceId !== workspaceId ||
      (selected.coordination === undefined
        ? attempt.origin !== "task"
        : attempt.origin !== "objective" ||
          !sameWorkItem(attempt.coordination, selected.coordination)) ||
      (ownerId && (attempt.origin !== "objective" || membership !== ownerId))
    )
      throw new Error("workspace_attempt_unconfirmed");
    if (firstLaunch && attempt.launchGeneration !== undefined)
      return "stale" as const;
    if (
      previousLaunchGeneration !== undefined &&
      attempt.launchGeneration !== previousLaunchGeneration
    )
      return "different_generation" as const;
    const resume = attempt.reviewResume;
    if (reviewDecisionId !== resume?.wait.decisionId) return "stale" as const;
    if (
      resume &&
      (!resume.ready ||
        previousLaunchGeneration !== resume.previousLaunchGeneration ||
        !hasAppliedWorkReviewResume(
          repositoryRoot,
          store.binding,
          task,
          item.attemptId,
          resume.wait.decisionId,
          principalId,
          check,
        ))
    )
      return "stale" as const;
    if (membership !== null) {
      cancelUnpublishedWorkMember(store, membership, check);
      const objectiveFile = store.objectiveFile(membership);
      if (!absent(`${objectiveFile}.pending`))
        throw new Error("objective_pending");
      const loaded = loadObjective(objectiveFile, membership);
      const { objective } = loaded;
      if (!objective.taskIds.includes(task.id))
        throw new Error("workspace_membership_unconfirmed");
      if (attempt.origin === "objective") {
        readIndexedWorkGraph(store, objective);
        if (
          (objective.state !== "waiting" && objective.state !== "running") ||
          objective.workspaceId !== workspaceId ||
          !sameWorkItem(objective.first, attempt.coordination) ||
          (objective.state === "waiting" &&
            !sameWorkItem(objective.first, item)) ||
          (objective.state === "running" && ownerId !== membership)
        )
          throw new Error("workspace_owner_unconfirmed");
        if (objective.state === "waiting") {
          if (ownerId) throw new Error("workspace_owner_unconfirmed");
          publication.preserve();
          publish(
            objectiveFile,
            loaded.bytes,
            { ...objective, state: "running" },
            check,
            publication.begin,
          );
        }
      } else if (objective.state !== "idle" && objective.state !== "ended")
        throw new Error("workspace_owner_unconfirmed");
    } else if (attempt.origin !== "task")
      throw new Error("workspace_membership_unconfirmed");
    publication.preserve();
    publish(
      file,
      bytes,
      {
        ...task,
        attempts: task.attempts.map((current) =>
          current.id === item.attemptId
            ? claimWorkAttempt(
                current,
                lease.reference.generation,
                launchProcess,
              )
            : current,
        ),
      },
      check,
      publication.begin,
    );
    return { definition: task.definition, resume };
  };
  let definition: ReturnType<typeof prepareSelection>;
  try {
    definition = prepareSelection();
  } finally {
    const finished = finishWorkLock(lock);
    released = finished.status === "released";
    if (finished.status !== "released") retainShortLock(finished.reference);
  }
  if (!released) throw new Error("workspace_work_lock_unconfirmed");
  return definition;
}

function removeQueueItem(
  store: Store,
  lease: Lock,
  workspaceId: string,
  item: QueueItem,
  retainShortLock: (reference: LockReference | null) => void,
  current: () => boolean,
  deadline: number,
) {
  if (!current() || !store.check() || !lease.assertLive())
    throw Error("workspace_queue_unconfirmed");
  if (performance.now() >= deadline) return "contended" as const;
  const scope = withWorkScope(
    store,
    scopeName("queue", workspaceId),
    (assertLive) => {
      const check = () =>
        current() && store.check() && lease.assertLive() && assertLive();
      if (!check() || !absent(`${store.queueFile}.pending`))
        throw new Error("workspace_queue_pending");
      const { queue, bytes } = readQueue(store.queueFile);
      const match = findQueueItemMatch(queue, item);
      if (match.status !== "exact")
        throw new Error("workspace_queue_item_unconfirmed");
      publish(
        store.queueFile,
        bytes,
        queue.filter((entry) => entry !== match.entry),
        check,
      );
    },
  );
  if (scope.status === "busy") return "contended" as const;
  if (scope.status !== "done") {
    retainShortLock(
      scope.status === "unconfirmed" ? (scope.retained.locks[0] ?? null) : null,
    );
    if (scope.status === "unconfirmed" && scope.value?.status === "threw")
      throw scope.value.error;
    throw new Error("workspace_queue_lock_unconfirmed");
  }
  if (scope.value.status === "threw") throw scope.value.error;
  return "removed" as const;
}

/**
 * Workspace実行枠を予約し、同じAttemptの取出しを一回だけ確定する。
 * @trace ARCH-000008
 * @precondition Workspace登録と認可は呼出し元が別途確認する。
 * @concurrency Workspace実行枠を持っても、WorkとQueueの短期ロックは同時に持たない。
 * @failure Workの出版以降は元のWorkspaceロックを保全し、不明を起動許可にしない。
 */
export async function prepareAuthorizedWorkHandoff(
  access: WorkHandoffAccess,
  workspaceId: string,
  requestedAttempt?: QueueItem,
  requiredOrigin?: WorkObjectiveTarget | "standalone",
  signal?: AbortSignal,
  previousLaunchGeneration?: string,
  reviewDecisionId?: string,
): Promise<Handoff> {
  if (!isWorkspaceId(workspaceId))
    return { status: "blocked", reason: "invalid_workspace" };
  const pair =
    requestedAttempt === undefined
      ? null
      : snapshotStateRecord(requestedAttempt, requestedAttemptFields);
  let requested: QueueItem | undefined;
  if (requestedAttempt !== undefined) {
    if (!pair || !usableRecordId(pair.taskId) || !isResourceId(pair.attemptId))
      return { status: "blocked", reason: "invalid_attempt" };
    requested = { taskId: pair.taskId, attemptId: pair.attemptId };
  }
  if (
    (reviewDecisionId !== undefined &&
      (!isResourceId(reviewDecisionId) ||
        previousLaunchGeneration === undefined)) ||
    (previousLaunchGeneration !== undefined &&
      (!requested || !isResourceId(previousLaunchGeneration)))
  )
    return { status: "blocked", reason: "invalid_attempt" };
  const objective = requiredOrigin &&
    requiredOrigin !== "standalone" && {
      objectiveId: requiredOrigin.objectiveId,
      first: { ...requiredOrigin.first },
      firstLaunch: requiredOrigin.firstLaunch === true,
    };
  const standaloneFirstLaunch =
    requiredOrigin === "standalone" && previousLaunchGeneration === undefined;
  const authority = observeWorkDefinitionRepository(access);
  if (!authority) return { status: "blocked", reason: "not_authorized" };
  const matchesTarget = ({
    item,
    membership,
    coordination,
  }: HandoffCandidate) =>
    (!requested || sameWorkItem(requested, item)) &&
    (requiredOrigin !== "standalone" || coordination === undefined) &&
    (!objective ||
      (membership === objective.objectiveId &&
        coordination !== undefined &&
        sameWorkItem(coordination, objective.first)));
  let preserveFailure: ReturnType<typeof captureWorkWriteRecovery> = null;
  let targetMatches = true;
  const disclose = (failure: HandoffFailure, require?: "confirmed") => {
    const { item, locks } = failure.retained;
    // 以前の引渡し不明や失効でも、保存済みの試行と今回保全した実行枠を記録する。
    if (
      !failure.value.recovery &&
      item &&
      locks.length > 0 &&
      preserveFailure
    ) {
      const source = {
        kind: "attempt",
        taskId: item.taskId,
        attemptId: item.attemptId,
        workspaceId,
      } as const;
      const record = preserveFailure(
        failure.retained,
        source,
        require ?? "identified",
      );
      if (record)
        failure = unconfirmed(failure.reason, failure.retained, {
          ...failure.value,
          recovery: record,
        });
    }
    return toPublicHandoffFailure(failure, targetMatches, authority.revalidate);
  };
  let publicationStarted = false;
  const current = () =>
    (publicationStarted || !signal?.aborted) && authority.revalidate();
  const confirmWorkspace = access.confirmWorkspace;
  let store: Store;
  try {
    store = observeWorkStore(authority.repositoryRoot, workspaceId);
  } catch {
    return { status: "blocked", reason: "storage_unavailable" };
  }
  if (store.binding !== authority.repositoryBinding || !current())
    return { status: "blocked", reason: "not_authorized" };
  let launchProcess: WorkProcessIdentity | undefined;
  if (access.captureLaunchProcess) {
    try {
      const observed = await access.captureLaunchProcess();
      if (isWorkProcessIdentity(observed) && observed.pid === process.pid)
        launchProcess = { ...observed };
    } catch {
      // 観測できなければ中断を確定する根拠を残さない。
    }
    if (!current()) return { status: "blocked", reason: "not_authorized" };
    if (!store.check())
      return { status: "blocked", reason: "storage_unavailable" };
  }
  preserveFailure = captureWorkWriteRecovery(authority, undefined, store.check);
  const acquired = acquireWorkWorkspaceLock(store, workspaceId);
  if (acquired.status !== "acquired")
    return isWorkLockContention(acquired)
      ? {
          status: "blocked",
          reason: current() ? "workspace_busy" : "not_authorized",
        }
      : disclose(
          handoffFailure(workspaceId, null, acquired.reference, {
            publication: "not_issued",
          }),
        );
  const lease = acquired.lock;
  const cancelledBeforeWrite = Symbol();
  let preserve = false;
  const retained: { shortLockReference?: LockReference } = {};
  const retainShortLock = (reference: LockReference | null) => {
    preserve = true;
    if (reference) retained.shortLockReference = reference;
  };
  let item: QueueItem | null = null;
  let result: Exclude<Handoff, { status: "unconfirmed" }> | HandoffFailure;
  try {
    if (!store.check() || !lease.assertLive())
      throw new Error("workspace_lock_unconfirmed");
    const workspaceReady =
      current() && typeof confirmWorkspace === "function" && confirmWorkspace();
    if (!current()) result = { status: "blocked", reason: "not_authorized" };
    else if (workspaceReady !== true && workspaceReady !== "standalone_only")
      result = { status: "blocked", reason: "workspace_unavailable" };
    else {
      const owner = readWorkspaceObjectiveOwner(store, workspaceId);
      const next = owner?.paused
        ? null
        : nextWaitingTask(store, workspaceId, owner, (unresolved) => {
            item = unresolved.item;
            targetMatches =
              matchesTarget(unresolved) &&
              !standaloneFirstLaunch &&
              (previousLaunchGeneration === undefined ||
                unresolved.launchGeneration === previousLaunchGeneration);
            preserve = true;
          });
      if (owner?.paused)
        result = { status: "blocked", reason: "objective_paused" };
      else if (!next) result = { status: "blocked", reason: "empty" };
      else if (!matchesTarget(next))
        result = { status: "blocked", reason: "attempt_not_next" };
      else if (
        workspaceReady === "standalone_only" &&
        (next.membership !== null || next.coordination !== undefined)
      )
        result = { status: "blocked", reason: "workspace_unavailable" };
      else {
        const selectedItem = Object.freeze({ ...next.item });
        item = selectedItem;
        const definition = claim(
          store,
          lease,
          workspaceId,
          next,
          owner?.id,
          standaloneFirstLaunch || (objective ? objective.firstLaunch : false),
          previousLaunchGeneration,
          reviewDecisionId,
          authority.principalId,
          authority.repositoryRoot,
          launchProcess,
          {
            preserve: () => {
              preserve = true;
            },
            begin: () => {
              if (!publicationStarted && signal?.aborted) {
                // 照合の読取り中に取消を受けた。途中版もまだ作っていない。
                preserve = false;
                throw cancelledBeforeWrite;
              }
              // 最初の保存を始めたら、同じ引渡しを取消で打ち切らない。
              publicationStarted = true;
            },
          },
          retainShortLock,
          current,
        );
        if (definition === "stale")
          result = { status: "blocked", reason: "attempt_not_next" };
        else if (definition === "different_generation")
          result = { status: "blocked", reason: "attempt_generation_changed" };
        else if (!definition)
          result = { status: "blocked", reason: "work_contended" };
        else {
          const launchCurrent = () =>
            current() && store.check() && lease.assertLive();
          const deadline = performance.now() + queueRemovalRetryBudgetMs;
          const removeSelected = () =>
            removeQueueItem(
              store,
              lease,
              workspaceId,
              selectedItem,
              retainShortLock,
              current,
              deadline,
            );
          const firstRemoval = removeSelected();
          const remaining =
            firstRemoval === "contended" ? deadline - performance.now() : 0;
          // 実行枠だけを維持する。書込み後の待機には取消を渡さない。
          const removal =
            firstRemoval === "contended" && remaining > 0
              ? await retryWhile(
                  firstRemoval,
                  queueRemovalDelays(deadline, remaining),
                  (result) => result === "contended",
                  () =>
                    performance.now() < deadline ? removeSelected() : null,
                )
              : firstRemoval;
          if (removal === "contended") throw Error("workspace_queue_contended");
          if (!launchCurrent()) throw new Error("workspace_lock_unconfirmed");
          const launchTarget = {
            ...item,
            workspaceId,
            launchGeneration: lease.reference.generation,
          };
          let cleanupBound = false;
          const settlementSource = {
            kind: "attempt",
            ...selectedItem,
            workspaceId,
          } as const;
          const settle = bindWorkSettlement(
            store,
            workspaceId,
            item,
            lease,
            current,
            (retained) =>
              preserveFailure?.(retained, settlementSource, "confirmed"),
          );
          const discloseSettlement = (
            result: WorkSettlementOutcome,
          ): ReturnType<SettleHandoff> => {
            if (result.status === "unconfirmed") {
              const { item, dispatchReference, workReference } = result.value;
              const recovery =
                result.value.recovery ??
                preserveFailure?.(
                  {
                    ...result.retained,
                    // 元の実行枠は、残存の有無と別に回復記録の照合に必要。
                    locks: workReference
                      ? [dispatchReference, workReference]
                      : [dispatchReference],
                  },
                  settlementSource,
                  "confirmed",
                );
              const observed = observeDisclosableWorkRecovery(
                targetMatches ? recovery : undefined,
                authority.revalidate,
              );
              if (observed.status === "hidden")
                return Object.freeze({ status: "unconfirmed" });
              return {
                status: "unconfirmed",
                item,
                reference: dispatchReference,
                ...(workReference && { workReference }),
                ...(observed.status === "current" && {
                  recoveryId: observed.id,
                }),
              };
            }
            if (!current())
              return { status: "blocked", reason: "not_authorized" };
            return result.status === "done"
              ? { status: "settled", ...result.value }
              : { status: "blocked", reason: result.reason };
          };
          const observeSettlement = (
            result: WorkSettlementOutcome,
          ): WorkSettlementObservation => ({
            result: discloseSettlement(result),
            contended: result.status === "busy",
          });
          const deniedSettlement = {
            result: { status: "blocked", reason: "not_authorized" },
            contended: false,
          } as const;
          return {
            status: "prepared",
            workspaceId,
            item,
            definition: definition.definition,
            ...(definition.resume && {
              reviewResume: Object.freeze({
                selections: Object.freeze({
                  executor: Object.freeze({
                    ...definition.resume.wait.selections.executor,
                  }),
                  reviewer: Object.freeze({
                    ...definition.resume.wait.selections.reviewer,
                  }),
                }),
                nextRound: definition.resume.wait.review.roundCount + 1,
                roundLimit: definition.resume.wait.roundLimit,
                findings: Object.freeze(
                  definition.resume.wait.findings.map((finding) =>
                    Object.freeze({ ...finding }),
                  ),
                ),
              }),
            }),
            launch: Object.freeze({
              reference: lease.reference,
              assertLive: launchCurrent,
            }),
            bindCleanup: (confirmTarget) => {
              if (cleanupBound) return null;
              // 認可中に開始した処置に限定する。再起動・公開には使わない。
              cleanupBound = true;
              if (!launchCurrent() || !confirmTarget() || !launchCurrent())
                return null;
              const targetIsCurrent = () => store.check() && confirmTarget();
              const isCurrent = () => lease.assertLive() && targetIsCurrent();
              let boundHostOperation: string | undefined;
              let beforeHostOutcome: "failed" | "cancelled" | undefined;
              let savingBeforeHost = false;
              let reviewDecisionIdentity:
                | Pick<WorkReviewWait, "decisionId" | "requestedAt">
                | undefined;
              const reserved = () =>
                boundHostOperation !== undefined ||
                beforeHostOutcome !== undefined;
              const rememberCompletion = (
                result: ReturnType<typeof settle>,
                operationId: string,
                docker: Parameters<typeof recordTechnicalCompletion>[4],
              ) => {
                if (
                  result.status === "done" &&
                  result.value.state === "terminal"
                )
                  recordTechnicalCompletion(
                    authority.repositoryRoot,
                    store.binding,
                    launchTarget,
                    operationId,
                    docker,
                    targetIsCurrent,
                  );
                return observeSettlement(result);
              };
              return Object.freeze({
                isCurrent,
                settleBeforeHost: (outcome: "failed" | "cancelled") => {
                  if (
                    boundHostOperation ||
                    savingBeforeHost ||
                    (beforeHostOutcome !== undefined &&
                      beforeHostOutcome !== outcome) ||
                    (outcome !== "failed" && outcome !== "cancelled")
                  )
                    return deniedSettlement;
                  beforeHostOutcome = outcome;
                  savingBeforeHost = true;
                  try {
                    return observeSettlement(
                      settle(
                        { cleanup: "confirmed", outcome },
                        targetIsCurrent,
                      ),
                    );
                  } finally {
                    savingBeforeHost = false;
                  }
                },
                bindHostOperation: (operationId: string) => {
                  if (
                    reserved() ||
                    typeof operationId !== "string" ||
                    !/^OP-[0-9]{6,39}$/u.test(operationId) ||
                    !launchCurrent() ||
                    reserved()
                  )
                    return null;
                  boundHostOperation = operationId;
                  return reserveWorkHostStart(
                    store.binding,
                    operationId,
                    launchTarget,
                  );
                },
                settleWithoutDocker: (
                  saved: object,
                  outcome: "failed" | "cancelled",
                ) => {
                  const operationId = resolveWorkHostCleanup(
                    saved,
                    store.binding,
                    launchTarget,
                  );
                  if (
                    !operationId ||
                    operationId !== boundHostOperation ||
                    (outcome !== "failed" && outcome !== "cancelled")
                  )
                    return deniedSettlement;
                  if (
                    !isCurrent() ||
                    !hasOnlyExpectedWorkDockerIntent(
                      authority.repositoryRoot,
                      operationId,
                      store.binding,
                    )
                  )
                    return observeSettlement(
                      settle({ cleanup: "unconfirmed" }),
                    );
                  const hostAbsent = () =>
                    targetIsCurrent() &&
                    absent(
                      path.join(
                        executionStorageRoot(authority.repositoryRoot),
                        "coordinator",
                        operationId,
                      ),
                    );
                  return rememberCompletion(
                    settle({ cleanup: "confirmed", outcome }, hostAbsent),
                    operationId,
                    null,
                  );
                },
                settleDocker: (saved: object) => {
                  const completion = resolveWorkDockerCompletion(
                    saved,
                    store.binding,
                    launchTarget,
                  );
                  if (!completion) return deniedSettlement;
                  return rememberCompletion(
                    settle(
                      { cleanup: "confirmed", outcome: completion.outcome },
                      targetIsCurrent,
                    ),
                    completion.operationId,
                    { scope: "attempt", records: [completion.docker] },
                  );
                },
                settleReviewedDocker: (
                  saved: readonly object[],
                  outcome: "paused" | "completed" | "failed" | "cancelled",
                  summary?: WorkAttemptReview,
                  pause?: WorkReviewPause,
                  details?: WorkReviewDetails,
                  reviewRejected?: true,
                ) => {
                  if (!boundHostOperation || !isCurrent())
                    return deniedSettlement;
                  const closure = resolveWorkReviewClosure(
                    saved,
                    authority.repositoryRoot,
                    store.binding,
                    launchTarget,
                    boundHostOperation,
                    definition.resume
                      ? 2n *
                          BigInt(definition.resume.wait.review.roundCount + 1)
                      : 0n,
                  );
                  if (!closure) return deniedSettlement;
                  const review = summary && captureWorkAttemptReview(summary);
                  const body = details && captureWorkReviewDetails(details);
                  if (
                    (outcome === "paused") !== (pause !== undefined) ||
                    (summary !== undefined && !review) ||
                    review?.roundCount !== closure.review?.roundCount ||
                    review?.decision !== closure.review?.decision ||
                    review?.findingCount !== closure.review?.findingCount ||
                    (details !== undefined && !body) ||
                    (body ? workReviewDetailsDigest(body) : null) !==
                      closure.reviewDetailsHash ||
                    (reviewRejected !== undefined &&
                      (reviewRejected !== true ||
                        outcome !== "failed" ||
                        !closure.lastWasCompletedReview ||
                        review?.decision !== "changes_requested")) ||
                    (outcome === "failed" && review?.decision === "approved") ||
                    (outcome === "completed" &&
                      (!closure.lastWasCompletedReview ||
                        review?.decision !== "approved")) ||
                    (outcome === "paused" &&
                      (!closure.lastWasCompletedReview ||
                        review?.decision !== "changes_requested" ||
                        review.findingCount === 0))
                  )
                    return deniedSettlement;
                  let reviewWait: WorkReviewWait | undefined;
                  if (pause) {
                    reviewDecisionIdentity ??= {
                      decisionId: randomUUID(),
                      requestedAt: new Date().toISOString(),
                    };
                    const captured = captureWorkReviewWait({
                      ...reviewDecisionIdentity,
                      respondentPrincipalId: authority.principalId,
                      review,
                      roundLimit: pause.roundLimit,
                      selections: pause.selections,
                      findings: pause.findings,
                      ...(body && { reviewSummary: body.summary }),
                    });
                    if (
                      !captured ||
                      closure.reviewFindingsHash !==
                        workReviewFindingsDigest(captured.findings)
                    )
                      return deniedSettlement;
                    reviewWait = captured;
                  }
                  const settled = settle(
                    {
                      cleanup: "confirmed",
                      outcome,
                      ...(reviewWait && { reviewWait }),
                      ...(outcome !== "paused" && review && { review }),
                      ...(outcome !== "paused" &&
                        body && { reviewDetails: body }),
                      ...(reviewRejected && { reviewRejected }),
                    },
                    () => targetIsCurrent() && closure.check(),
                  );
                  // 世代をまたいだ試行は旧世代も同じ終端に結び付くまで保全する。
                  return definition.resume
                    ? observeSettlement(settled)
                    : rememberCompletion(settled, boundHostOperation, {
                        scope: "stage",
                        records: closure.dockerRecords,
                      });
                },
              });
            },
            settle: (input) =>
              input.cleanup === "confirmed" &&
              (Object.hasOwn(input, "reviewDetails") ||
                Object.hasOwn(input, "reviewRejected") ||
                Object.hasOwn(input, "reviewWait"))
                ? deniedSettlement.result
                : discloseSettlement(settle(input)),
          };
        }
      }
    }
  } catch (error) {
    result =
      error === cancelledBeforeWrite && !preserve
        ? { status: "blocked", reason: "not_authorized" }
        : handoffFailure(
            workspaceId,
            item,
            preserve ? lease.reference : null,
            retained,
          );
  }
  try {
    if (
      finishWorkLock(lease, preserve ? "retain" : "release").status !==
      "unconfirmed"
    )
      return result.status === "unconfirmed"
        ? disclose(result)
        : current()
          ? result
          : { status: "blocked", reason: "not_authorized" };
  } catch {
    // 解放不明は元の参照を保全する。
  }
  return disclose(handoffFailure(workspaceId, item, lease.reference, retained));
}
