/**
 * 待ち行列の項目を、一つの作業領域の実行枠へ引き渡す。
 * @responsibility 所有権・元Attempt・取出しの相関を保ち、起動そのものは行わない。
 * @trace ARCH-000008
 * @boundary 認可と実Worktreeの確認を呼出し側へ、保存と排他を本モジュールへ分ける。
 */

import { randomUUID } from "node:crypto";
import fs from "node:fs";
import type { Lock, LockReference, LockResult } from "@qual-lab/crdd-lock";
import { hasAppliedWorkReviewResume } from "../decision/crud.ts";
import { cancelUnpublishedWorkMember } from "../objective/member-creation.ts";
import {
  isStrandedWaitingObjective,
  readIndexedWorkGraph,
} from "../objective/membership.ts";
import { loadObjective, withoutPauseReason } from "../objective/record.ts";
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
  observeAttemptWriteRecovery,
  observeDisclosableWorkRecovery,
  type ObservedWorkWriteRecovery,
} from "../recovery/work-write.ts";
import { absent, publish } from "../store/codec.ts";
import { isWorkspaceId, usableRecordId } from "../store/layout.ts";
import { operationTemporaryAbsent } from "../store/observation.ts";
import {
  acquireWorkLock,
  finishWorkLock,
  isWorkLockContention,
  observeWorkDefinitionRepository,
  observeWorkDispatchGeneration,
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
  isWorkServerOwner,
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
import {
  claimWorkAttempt,
  failWorkAttemptBeforeLaunch,
  isWorkFailedBeforeLaunch,
} from "./transition.ts";
import type {
  WorkAttempt,
  WorkAttemptReview,
  WorkExecutorFailure,
  WorkRequester,
  WorkReviewDetails,
  WorkReviewResume,
  WorkReviewWait,
} from "./types.ts";
import {
  captureWorkAttemptReview,
  captureWorkExecutorFailure,
  captureWorkReviewDetails,
  captureWorkReviewWait,
  isWorkDockerStageReference,
  isWorkFailureReason,
  workExecutorFailureDigest,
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

const workAttemptWaitingReasons = new Set([
  "workspace_busy",
  "attempt_not_next",
  "objective_paused",
  "work_contended",
] as const);

/** 引渡しが止まっても、同じ試行を受付済みのまま待ち直す理由。 */
export type WorkAttemptWaitingReason =
  typeof workAttemptWaitingReasons extends Set<infer T> ? T : never;

/** 引渡しの拒否が、同じ試行を待ち直す理由かを判定する。 @trace ARCH-000008 */
export function isWorkAttemptWaitingReason(
  reason: unknown,
): reason is WorkAttemptWaitingReason {
  return workAttemptWaitingReasons.has(reason as WorkAttemptWaitingReason);
}

export type WorkHandoffAccess = Readonly<{
  root: Readonly<{ directory: string }>;
  principalId: string;
  revalidate: () => boolean;
  /**
   * 作業領域の確認。`refused` は待機で解消しない理由であり、指定した試行が
   * 次の実行対象である場合に限り、その試行を起動せず失敗で閉じる。
   */
  confirmWorkspace: () =>
    | boolean
    | "standalone_only"
    | Readonly<{ refused: string }>;
  captureLaunchProcess?: () => Promise<WorkProcessIdentity | null>;
  launchOwner?: WorkAttempt["launchOwner"];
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
      setDockerStartupPending: (pending: boolean) => boolean;
      bindDockerStage: (recoveryId: string) => boolean;
      acquireTechnicalLock: (
        acquire: () => LockResult,
        recoveryId?: string,
      ) => LockResult;
      bindCleanup: (confirmTarget: () => boolean) => Readonly<{
        isCurrent: () => boolean;
        settleBeforeHost: (
          outcome: "failed" | "cancelled",
          failureReason?: string,
        ) => WorkSettlementObservation;
        bindHostOperation: (operationId: string) => object | null;
        settleWithoutDocker: (
          saved: object,
          outcome: "failed" | "cancelled",
          failureReason?: string,
        ) => WorkSettlementObservation;
        settleDocker: (saved: object) => WorkSettlementObservation;
        settleReviewedDocker: (
          saved: readonly object[],
          outcome: "paused" | "completed" | "failed" | "cancelled",
          review?: WorkAttemptReview,
          pause?: WorkReviewPause,
          details?: WorkReviewDetails,
          reviewRejected?: true,
          executorFailure?: WorkExecutorFailure,
        ) => WorkSettlementObservation;
      }> | null;
      settle: SettleHandoff;
    }>
  | Readonly<{
      status: "blocked";
      reason: "workspace_unavailable";
      /** 起動せず失敗で閉じた理由。保留した場合は返さない。 */
      failureReason?: string;
      deferred?: true;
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

/** 照会で公開する待機理由。保存済みの記録と実行枠の観測だけから求める。 */
export type WorkAttemptQueueWait = Exclude<
  WorkAttemptWaitingReason,
  "work_contended"
>;

/**
 * 受付済みの試行が待っている理由を、照会時の記録から求める。
 * 取り出しと同じ順序で先頭を選び、Queue・Lock・記録は変更しない。
 * 求められない場合（途中版、登録の不明、引渡し中の行を含む）はundefinedを返す。
 * @trace ARCH-000008
 */
export function deriveWorkAttemptWaitingReason(
  repositoryRoot: string,
  taskId: string,
  attempt: WorkAttempt,
): WorkAttemptQueueWait | undefined {
  if (attempt.state !== "accepted") return undefined;
  try {
    const store = observeWorkStore(repositoryRoot, attempt.workspaceId);
    if (!absent(`${store.queueFile}.pending`) || !store.canUseRegistration())
      return undefined;
    const owner = readWorkspaceObjectiveOwner(store, attempt.workspaceId);
    const owned =
      owner !== undefined &&
      attempt.origin === "objective" &&
      sameWorkItem(attempt.coordination, owner.first);
    if (owner && !owned) return "attempt_not_next";
    if (owner?.paused) return "objective_paused";
    let busy = false;
    for (const item of readQueue(store.queueFile).queue) {
      const { task } = loadTask(
        store.taskFile(item.taskId),
        item.taskId,
        store,
      );
      const candidate = task.attempts.find(({ id }) => id === item.attemptId);
      if (!candidate || candidate.workspaceId !== attempt.workspaceId)
        return undefined;
      if (candidate.state === "dispatching") {
        busy = true;
        continue;
      }
      if (candidate.state === "terminal" || candidate.state === "paused")
        continue;
      if (
        owner &&
        (candidate.origin !== "objective" ||
          task.objectiveId !== owner.id ||
          !sameWorkItem(candidate.coordination, owner.first))
      )
        continue;
      if (item.taskId !== taskId || item.attemptId !== attempt.id)
        return "attempt_not_next";
      if (busy) return "workspace_busy";
      const { observation } = observeWorkDispatchGeneration(
        store,
        attempt.workspaceId,
      );
      return observation.status === "present" ? "workspace_busy" : undefined;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * 実行中・一時停止中のObjectiveで、先頭Taskの起動前の失敗だけが保存され、開始前へ戻す書込みが中断した状態を修復する。
 * 実行枠を保持した評価の中で、Objectiveのロックを取って開始前（idle・released）へ戻す。競合時は次の評価に任せる。
 */
function releaseStrandedWorkOwner(
  store: Store,
  lease: Lock,
  workspaceId: string,
  current: () => boolean,
  retainShortLock: (reference: LockReference | null) => void,
  publishing: (writing: boolean) => void,
) {
  const owner = readWorkspaceObjectiveOwner(store, workspaceId);
  if (!owner) return;
  const scope = withWorkScope(
    store,
    workOwnerLockName(owner.first.taskId, owner.id),
    (assertLive, retainOnExit) => {
      const check = () =>
        current() && store.check() && lease.assertLive() && assertLive();
      const file = store.objectiveFile(owner.id);
      if (!check() || !absent(`${file}.pending`))
        throw new Error("workspace_owner_unconfirmed");
      const loaded = loadObjective(file, owner.id);
      const { objective } = loaded;
      if (
        (objective.state !== "running" && objective.state !== "paused") ||
        objective.workspaceId !== workspaceId ||
        !isStrandedWaitingObjective(
          objective,
          readIndexedWorkGraph(store, objective),
        )
      )
        return;
      const {
        workspaceId: _workspaceId,
        first: _first,
        state: _state,
        ...rest
      } = objective;
      publishing(true);
      try {
        publish(
          file,
          loaded.bytes,
          {
            ...withoutPauseReason(rest),
            state: "idle",
            released: true,
          },
          check,
        );
      } catch (error) {
        retainOnExit();
        throw error;
      }
      publishing(false);
    },
  );
  if (scope.status === "busy") return;
  if (scope.status === "unconfirmed") {
    retainShortLock(scope.retained.locks[0] ?? null);
    throw new Error("workspace_owner_unconfirmed");
  }
  if (scope.status !== "done") throw new Error("workspace_owner_unconfirmed");
  if (scope.value.status === "threw") throw scope.value.error;
}

/** 取り出し役が一回の評価で扱う作業領域の先頭。 */
export type WorkDispatchHead =
  | Readonly<{ status: "empty" }>
  | Readonly<{ status: "waiting"; reason: WorkAttemptQueueWait }>
  | Readonly<{
      status: "head";
      item: QueueItem;
      /** 保存済みの開始者。 */
      requester: WorkRequester;
      origin: WorkObjectiveTarget | "standalone";
      previousLaunchGeneration?: string;
      reviewDecisionId?: string;
    }>
  | Readonly<{
      status: "continue";
      coordination: Readonly<{
        objectiveId: string;
        workspaceId: string;
        first: QueueItem;
      }>;
      /** Objectiveの保存済みの開始者。 */
      requester: WorkRequester;
    }>
  /** 先頭の起動前の失敗を保存した後、開始前へ戻す書込みが中断したObjective。 */
  | Readonly<{
      status: "stranded";
      coordination: Readonly<{
        objectiveId: string;
        workspaceId: string;
        first: QueueItem;
      }>;
    }>
  | Readonly<{ status: "blocked"; reason: "not_authorized" | "unavailable" }>;

/**
 * 作業領域の先頭を読み取る。取り出しと同じ順序で先頭を選び、記録・Queue・ロックを変更しない。
 * 所有Objectiveの待機行列に候補がなければ、保存済み末尾からの継続を指す。
 * 途中版、登録の不明、引渡し中で実行枠が空いている行は判定できないものとして返す。
 * @trace ARCH-000008
 */
export function readWorkDispatchHead(
  access: unknown,
  workspaceId: string,
): WorkDispatchHead {
  const unavailable = { status: "blocked", reason: "unavailable" } as const;
  if (!isWorkspaceId(workspaceId)) return unavailable;
  const authority = observeWorkDefinitionRepository(access);
  if (!authority) return { status: "blocked", reason: "not_authorized" };
  try {
    const store = observeWorkStore(authority.repositoryRoot, workspaceId);
    if (
      store.binding !== authority.repositoryBinding ||
      !absent(`${store.queueFile}.pending`) ||
      !store.canUseRegistration()
    )
      return unavailable;
    const owner = readWorkspaceObjectiveOwner(store, workspaceId);
    if (owner) {
      const { objective } = loadObjective(
        store.objectiveFile(owner.id),
        owner.id,
      );
      if (
        isStrandedWaitingObjective(
          objective,
          readIndexedWorkGraph(store, objective),
        )
      ) {
        if (!authority.revalidate()) return unavailable;
        return {
          status: "stranded",
          coordination: {
            objectiveId: owner.id,
            workspaceId,
            first: { ...owner.first },
          },
        };
      }
    }
    if (owner?.paused) return { status: "waiting", reason: "objective_paused" };
    // 実行枠は、引渡し済みの実行のほか前進・終結保存でも短く保持される。
    const { observation } = observeWorkDispatchGeneration(store, workspaceId);
    if (observation.status === "present")
      return { status: "waiting", reason: "workspace_busy" };
    if (observation.status !== "missing") return unavailable;
    let dispatching = false;
    for (const item of readQueue(store.queueFile).queue) {
      const { task } = loadTask(
        store.taskFile(item.taskId),
        item.taskId,
        store,
      );
      const attempt = task.attempts.find(({ id }) => id === item.attemptId);
      if (!attempt || attempt.workspaceId !== workspaceId) return unavailable;
      if (attempt.state === "dispatching") {
        dispatching = true;
        continue;
      }
      if (attempt.state === "terminal" || attempt.state === "paused") continue;
      if (
        owner &&
        (attempt.origin !== "objective" ||
          task.objectiveId !== owner.id ||
          !sameWorkItem(attempt.coordination, owner.first))
      )
        continue;
      // 実行枠が空いたまま引渡し中の行は判定できない。見回りは据え置くだけで、回復は別プロセスの明示回復が行う。
      if (dispatching) return unavailable;
      if (!authority.revalidate()) return unavailable;
      return {
        status: "head",
        item: { taskId: item.taskId, attemptId: item.attemptId },
        requester: attempt.requester,
        origin:
          attempt.origin === "objective" && task.objectiveId !== null
            ? {
                objectiveId: task.objectiveId,
                first: { ...attempt.coordination },
                ...(attempt.launchGeneration === undefined && {
                  firstLaunch: true as const,
                }),
              }
            : "standalone",
        ...(attempt.launchGeneration !== undefined && {
          previousLaunchGeneration: attempt.launchGeneration,
        }),
        ...(attempt.reviewResume && {
          reviewDecisionId: attempt.reviewResume.wait.decisionId,
        }),
      };
    }
    if (dispatching) return unavailable;
    if (!owner) return { status: "empty" };
    const objective = loadObjective(
      store.objectiveFile(owner.id),
      owner.id,
    ).objective;
    if (objective.state === "idle" || !authority.revalidate())
      return unavailable;
    return {
      status: "continue",
      coordination: {
        objectiveId: owner.id,
        workspaceId,
        first: { ...owner.first },
      },
      requester: objective.requester,
    };
  } catch {
    return unavailable;
  }
}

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
    const { task } = loadTask(store.taskFile(item.taskId), item.taskId, store);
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
  launchOwner: WorkAttempt["launchOwner"],
  publication: Readonly<{ preserve: () => void; begin: () => void }>,
  retainShortLock: (reference: LockReference | null) => void,
  current: () => boolean,
  failure?: Readonly<{
    reason: string;
    /** 前回起動の書込み回復が残っていないこと。再開済みの試行だけで使う。 */
    recoveryClear: (taskId: string, attempt: WorkAttempt) => boolean;
  }>,
  /** 評価時に読んだ開始者。起動の前に付け替えられた試行は、同じ引渡しで起動しない。 */
  expectedRequester?: string,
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
  const { fileIdentity, directoryIdentity } = lease.reference;
  const launchDispatch = launchOwner &&
    fileIdentity && {
      file: `${fileIdentity.device}:${fileIdentity.inode}`,
      directory: `${directoryIdentity.device}:${directoryIdentity.inode}`,
    };
  let released = false;
  const prepareSelection = () => {
    const check = () =>
      current() && store.check() && lease.assertLive() && lock.assertLive();
    const file = store.taskFile(item.taskId);
    if (!check() || !absent(`${file}.pending`))
      throw new Error("workspace_work_unconfirmed");
    const { task, bytes } = loadTask(file, item.taskId, store);
    const attempt = task.attempts.find(
      (current) => current.id === item.attemptId,
    );
    if (
      task.objectiveId === membership &&
      attempt?.workspaceId === workspaceId &&
      attempt.state === "terminal" &&
      (attempt.outcome === "cancelled" || isWorkFailedBeforeLaunch(attempt))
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
    if (
      expectedRequester !== undefined &&
      JSON.stringify(attempt.requester) !== expectedRequester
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
    // 再開済みの試行は、前回起動の書込み回復が残る間は失敗にせず保留する。
    if (
      failure &&
      attempt.launchGeneration !== undefined &&
      !failure.recoveryClear(task.id, attempt)
    )
      return "deferred" as const;
    let releaseWaiting:
      | Readonly<{
          file: string;
          loaded: ReturnType<typeof loadObjective>;
        }>
      | undefined;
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
          if (failure) releaseWaiting = { file: objectiveFile, loaded };
          else {
            publication.preserve();
            publish(
              objectiveFile,
              loaded.bytes,
              { ...objective, state: "running" },
              check,
              publication.begin,
            );
          }
        }
      } else if (objective.state !== "idle" && objective.state !== "ended")
        throw new Error("workspace_owner_unconfirmed");
    } else if (attempt.origin !== "task")
      throw new Error("workspace_membership_unconfirmed");
    publication.preserve();
    if (failure) {
      // Taskを先に終端にし、開始待ちのObjectiveは後から開始前へ戻す。
      // 途中で止まった場合は、次の開始が同じ状態を開始前と同じく扱う。
      publish(
        file,
        bytes,
        {
          ...task,
          attempts: task.attempts.map((current) =>
            current.id === item.attemptId
              ? failWorkAttemptBeforeLaunch(current, failure.reason)
              : current,
          ),
        },
        check,
        publication.begin,
      );
      if (releaseWaiting) {
        const { objective } = releaseWaiting.loaded;
        if (objective.state !== "waiting")
          throw new Error("workspace_owner_unconfirmed");
        const {
          workspaceId: _workspaceId,
          first: _first,
          state: _state,
          ...rest
        } = objective;
        publish(
          releaseWaiting.file,
          releaseWaiting.loaded.bytes,
          {
            ...rest,
            state: "idle",
            released: true,
          },
          check,
        );
      }
      return "failed" as const;
    }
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
                launchOwner,
                launchDispatch || undefined,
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
  expectedRequester?: WorkRequester,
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
  let originalLaunchIsCurrent = () => true;
  let targetMatches = true;
  const disclose = (failure: HandoffFailure, require?: "confirmed") => {
    if (!originalLaunchIsCurrent()) return { status: "unconfirmed" } as const;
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
    // 失敗で閉じるのは、呼出し元が指定した試行だけにする。
    const refused =
      requested !== undefined &&
      typeof workspaceReady === "object" &&
      workspaceReady !== null &&
      isWorkFailureReason(workspaceReady.refused)
        ? workspaceReady.refused
        : undefined;
    if (!current()) result = { status: "blocked", reason: "not_authorized" };
    else if (
      workspaceReady !== true &&
      workspaceReady !== "standalone_only" &&
      refused === undefined
    )
      result = { status: "blocked", reason: "workspace_unavailable" };
    else {
      // 先頭を開始前へ戻す書込みだけが中断したObjectiveは、この評価で開始前へ戻す。
      releaseStrandedWorkOwner(
        store,
        lease,
        workspaceId,
        current,
        retainShortLock,
        (writing) => {
          preserve = writing;
        },
      );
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
      else if (refused !== undefined) {
        // 待機で解消しない理由。次の実行対象である指定の試行だけを起動せず失敗で閉じる。
        item = Object.freeze({ ...next.item });
        const closed = claim(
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
          undefined,
          undefined,
          {
            preserve: () => {
              preserve = true;
            },
            begin: () => {
              if (!publicationStarted && signal?.aborted) {
                preserve = false;
                throw cancelledBeforeWrite;
              }
              publicationStarted = true;
            },
          },
          retainShortLock,
          current,
          {
            reason: refused,
            recoveryClear: (taskId, attempt) =>
              observeAttemptWriteRecovery(authority, taskId, [attempt]) ===
              "none",
          },
          // 閉じる場合も、評価後に開始者を付け替えた試行は前の開始者の判定で閉じない。
          expectedRequester === undefined
            ? undefined
            : JSON.stringify(expectedRequester),
        );
        if (closed === "failed") {
          // 終端にした試行の行は取り出し対象にならない。競合時は残しても実行されない。
          const removal = removeQueueItem(
            store,
            lease,
            workspaceId,
            item,
            retainShortLock,
            current,
            performance.now() + queueRemovalRetryBudgetMs,
          );
          if (removal === "removed" || removal === "contended")
            preserve = retained.shortLockReference !== undefined;
          result = {
            status: "blocked",
            reason: "workspace_unavailable",
            failureReason: refused,
          };
        } else if (closed === "deferred")
          result = {
            status: "blocked",
            reason: "workspace_unavailable",
            deferred: true,
          };
        else if (closed === "stale")
          result = { status: "blocked", reason: "attempt_not_next" };
        else if (closed === "different_generation")
          result = { status: "blocked", reason: "attempt_generation_changed" };
        else if (!closed)
          result = { status: "blocked", reason: "work_contended" };
        else throw new Error("workspace_attempt_unconfirmed");
      } else {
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
          isWorkServerOwner(access.launchOwner)
            ? Object.freeze({ ...access.launchOwner })
            : undefined,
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
          undefined,
          expectedRequester === undefined
            ? undefined
            : JSON.stringify(expectedRequester),
        );
        if (definition === "failed" || definition === "deferred")
          throw new Error("workspace_attempt_unconfirmed");
        if (definition === "stale")
          result = { status: "blocked", reason: "attempt_not_next" };
        else if (definition === "different_generation")
          result = { status: "blocked", reason: "attempt_generation_changed" };
        else if (!definition)
          result = { status: "blocked", reason: "work_contended" };
        else {
          const taskFile = store.taskFile(selectedItem.taskId);
          const readOriginalLaunch = () => {
            const { task } = loadTask(taskFile, selectedItem.taskId, store);
            const saved = task.attempts.find(
              (entry) => entry.id === selectedItem.attemptId,
            );
            return {
              objectiveId: task.objectiveId,
              current:
                saved?.workspaceId === workspaceId &&
                saved.launchGeneration === lease.reference.generation &&
                !saved.interruption,
            };
          };
          // 記録は置換で出版し、同じ実体への書換えも変更時刻が変わる。Task・Objective記録の
          // 識別が前回の判定時と同じ間だけ、その判定を使う。変われば全体を読み直す。
          let remembered:
            | Readonly<{
                taskKey: string;
                objectiveFile: string | null;
                objectiveKey: string | null;
                current: boolean;
              }>
            | undefined;
          originalLaunchIsCurrent = () => {
            if (!isWorkServerOwner(access.launchOwner)) return true;
            try {
              const taskKey = observeRecordFileKey(taskFile);
              if (
                remembered &&
                taskKey !== null &&
                taskKey === remembered.taskKey &&
                (remembered.objectiveFile === null ||
                  observeRecordFileKey(remembered.objectiveFile) ===
                    remembered.objectiveKey)
              )
                return remembered.current;
              const first = readOriginalLaunch();
              const objectiveFile =
                first.objectiveId === null
                  ? null
                  : store.objectiveFile(first.objectiveId);
              const objectiveKey =
                objectiveFile === null
                  ? null
                  : observeRecordFileKey(objectiveFile);
              // 識別を取った後にもう一度読み、前後の識別が同じ場合だけ判定を覚える。
              const second = readOriginalLaunch();
              remembered =
                taskKey !== null &&
                observeRecordFileKey(taskFile) === taskKey &&
                second.objectiveId === first.objectiveId &&
                (objectiveFile === null ||
                  (objectiveKey !== null &&
                    observeRecordFileKey(objectiveFile) === objectiveKey))
                  ? Object.freeze({
                      taskKey,
                      objectiveFile,
                      objectiveKey,
                      current: second.current,
                    })
                  : undefined;
              return second.current;
            } catch {
              remembered = undefined;
              return false;
            }
          };
          const launchCurrent = () =>
            current() &&
            store.check() &&
            lease.assertLive() &&
            originalLaunchIsCurrent();
          // 回収Intent・Host結合・Docker起動前の印を同じ短期ロックで直列化する。
          const updateOriginalLaunch = (
            update: (saved: WorkAttempt) => WorkAttempt | null,
            mayWrite = launchCurrent,
          ) => {
            if (!isWorkServerOwner(access.launchOwner)) return mayWrite();
            const owner = withWorkScope(
              store,
              workOwnerLockName(selectedItem.taskId, next.membership),
              (held, retain) => {
                const check = () => held() && mayWrite();
                if (!check() || !absent(`${taskFile}.pending`)) return false;
                const { task, bytes } = loadTask(
                  taskFile,
                  selectedItem.taskId,
                  store,
                );
                const saved = task.attempts.find(
                  (entry) => entry.id === selectedItem.attemptId,
                );
                if (
                  task.objectiveId !== next.membership ||
                  saved?.state !== "dispatching" ||
                  saved.interruption
                )
                  return false;
                const updated = update(saved);
                if (!updated) return false;
                if (updated !== saved) {
                  try {
                    publish(
                      taskFile,
                      bytes,
                      {
                        ...task,
                        attempts: task.attempts.map((entry) =>
                          entry === saved ? updated : entry,
                        ),
                      },
                      check,
                    );
                  } catch (error) {
                    retain();
                    throw error;
                  }
                }
                return true;
              },
            );
            return (
              owner.status === "done" &&
              owner.value.status === "returned" &&
              owner.value.value
            );
          };
          const deadline = performance.now() + queueRemovalRetryBudgetMs;
          const removeSelected = () =>
            removeQueueItem(
              store,
              lease,
              workspaceId,
              selectedItem,
              retainShortLock,
              () => current() && originalLaunchIsCurrent(),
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
            {
              ...lease,
              assertLive: () => lease.assertLive() && originalLaunchIsCurrent(),
            },
            current,
            (retained) =>
              originalLaunchIsCurrent()
                ? preserveFailure?.(retained, settlementSource, "confirmed")
                : undefined,
          );
          const discloseSettlement = (
            result: WorkSettlementOutcome,
          ): ReturnType<SettleHandoff> => {
            if (!originalLaunchIsCurrent())
              return { status: "blocked", reason: "stale_launch" };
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
            setDockerStartupPending: (pending) =>
              updateOriginalLaunch(
                (saved) => {
                  if (saved.launchHostOperation) return null;
                  const { dockerStartupPending, ...rest } = saved;
                  return pending
                    ? dockerStartupPending
                      ? saved
                      : { ...rest, dockerStartupPending: true }
                    : rest;
                },
                pending
                  ? launchCurrent
                  : () =>
                      store.check() &&
                      lease.assertLive() &&
                      originalLaunchIsCurrent(),
              ),
            bindDockerStage(recoveryId) {
              return (
                isWorkDockerStageReference(recoveryId) &&
                updateOriginalLaunch((saved) => {
                  if (!saved.launchHostOperation) return null;
                  const stages = saved.launchDockerStages ?? [];
                  if (stages.at(-1) === recoveryId) return saved;
                  if (stages.includes(recoveryId)) return null;
                  return {
                    ...saved,
                    launchDockerStages: [...stages, recoveryId],
                  };
                })
              );
            },
            acquireTechnicalLock(acquire, recoveryId) {
              if (!isWorkServerOwner(access.launchOwner)) return acquire();
              const unconfirmed = (
                reference: LockReference | null,
                descriptorClosed: boolean,
              ) =>
                ({
                  status: "blocked",
                  reason: "lock_observation_unknown",
                  reference,
                  cleanupConfirmed: false,
                  descriptorClosed,
                }) as const;
              if (
                recoveryId !== undefined &&
                !isWorkDockerStageReference(recoveryId)
              )
                return unconfirmed(null, true);
              const result: { acquired?: LockResult } = {};
              let savedLock = false;
              try {
                savedLock = updateOriginalLaunch((saved) => {
                  if (
                    !saved.launchHostOperation ||
                    (recoveryId !== undefined &&
                      saved.launchDockerStages?.at(-1) !== recoveryId)
                  )
                    return null;
                  const acquired = acquire();
                  result.acquired = acquired;
                  if (acquired.status !== "acquired") return saved;
                  const { fileIdentity, directoryIdentity, generation } =
                    acquired.lock.reference;
                  if (!fileIdentity || !acquired.lock.assertLive()) return null;
                  const captured = {
                    generation,
                    file: `${fileIdentity.device}:${fileIdentity.inode}`,
                    directory: `${directoryIdentity.device}:${directoryIdentity.inode}`,
                  };
                  return {
                    ...saved,
                    technicalLocks: {
                      ...saved.technicalLocks,
                      ...(recoveryId === undefined
                        ? { host: captured }
                        : { home: { ...captured, recoveryId } }),
                    },
                  };
                });
              } catch {
                // 取得と証跡を書いた短期領域を保全する。
              }
              const acquired = result.acquired;
              if (acquired?.status !== "acquired")
                return acquired ?? unconfirmed(null, true);
              const { lock } = acquired;
              if (!savedLock)
                return unconfirmed(lock.reference, lock.release(true));
              return {
                status: "acquired",
                lock: Object.freeze({
                  reference: lock.reference,
                  assertLive: () =>
                    lock.assertLive() && originalLaunchIsCurrent(),
                  release(retainFile = false) {
                    if (retainFile) return lock.release(true);
                    const released = withWorkScope(
                      store,
                      scopeName(
                        "technical-lock",
                        `${selectedItem.taskId}.${selectedItem.attemptId}`,
                      ),
                      (held) =>
                        held() && originalLaunchIsCurrent() && lock.release(),
                    );
                    if (
                      released.status === "done" &&
                      released.value.status === "returned" &&
                      released.value.value
                    )
                      return true;
                    // CAS後、旧所有者はdescriptorを閉じるだけ。
                    lock.release(true);
                    return false;
                  },
                }),
              };
            },
            bindCleanup: (confirmTarget) => {
              if (cleanupBound) return null;
              // 認可中に開始した処置に限定する。再起動・公開には使わない。
              cleanupBound = true;
              if (!launchCurrent() || !confirmTarget() || !launchCurrent())
                return null;
              const targetIsCurrent = () => store.check() && confirmTarget();
              const isCurrent = () =>
                lease.assertLive() &&
                targetIsCurrent() &&
                originalLaunchIsCurrent();
              let boundHostOperation: string | undefined;
              let beforeHostOutcome: "failed" | "cancelled" | undefined;
              let beforeHostReason: string | undefined;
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
                settleBeforeHost: (
                  outcome: "failed" | "cancelled",
                  failureReason?: string,
                ) => {
                  if (
                    boundHostOperation ||
                    savingBeforeHost ||
                    (beforeHostOutcome !== undefined &&
                      (beforeHostOutcome !== outcome ||
                        beforeHostReason !== failureReason)) ||
                    (outcome !== "failed" && outcome !== "cancelled") ||
                    (failureReason !== undefined && outcome !== "failed")
                  )
                    return deniedSettlement;
                  beforeHostOutcome = outcome;
                  beforeHostReason = failureReason;
                  savingBeforeHost = true;
                  try {
                    return observeSettlement(
                      settle(
                        {
                          cleanup: "confirmed",
                          outcome,
                          ...(failureReason !== undefined && { failureReason }),
                        },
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
                  if (
                    !updateOriginalLaunch((saved) =>
                      saved.launchHostOperation || saved.dockerStartupPending
                        ? null
                        : { ...saved, launchHostOperation: operationId },
                    )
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
                  failureReason?: string,
                ) => {
                  const operationId = resolveWorkHostCleanup(
                    saved,
                    store.binding,
                    launchTarget,
                  );
                  if (
                    !operationId ||
                    operationId !== boundHostOperation ||
                    (outcome !== "failed" && outcome !== "cancelled") ||
                    (failureReason !== undefined && outcome !== "failed")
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
                    operationTemporaryAbsent(
                      authority.repositoryRoot,
                      operationId,
                    );
                  return rememberCompletion(
                    settle(
                      {
                        cleanup: "confirmed",
                        outcome,
                        ...(failureReason !== undefined && { failureReason }),
                      },
                      hostAbsent,
                    ),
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
                  executorFailure?: WorkExecutorFailure,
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
                  const failure =
                    executorFailure &&
                    captureWorkExecutorFailure(executorFailure);
                  if (
                    // 実行役の失敗は、最後の段階が同じ報告を持つ編集段であることを技術記録と照合する。
                    (executorFailure !== undefined &&
                      (!failure ||
                        outcome !== "failed" ||
                        details !== undefined ||
                        reviewRejected !== undefined ||
                        !closure.executorFailed ||
                        workExecutorFailureDigest(failure) !==
                          closure.executorFailureHash)) ||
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
                      ...(failure && { executorFailure: failure }),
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
                Object.hasOwn(input, "executorFailure") ||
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

/**
 * 記録ファイルの実体と内容の版を識別する。リンク・ファイル以外・観測不能はnull、不存在は "absent"。
 * 実体（dev・ino・作成時刻）、サイズ、更新・変更時刻、リンク数のどれかが変われば別の値になる。
 */
function observeRecordFileKey(file: string): string | null {
  try {
    const stat = fs.lstatSync(file, { bigint: true });
    if (!stat.isFile() || stat.nlink !== 1n) return null;
    return [
      stat.dev,
      stat.ino,
      stat.birthtimeNs,
      stat.size,
      stat.mtimeNs,
      stat.ctimeNs,
    ].join(":");
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "ENOENT"
      ? "absent"
      : null;
  }
}
