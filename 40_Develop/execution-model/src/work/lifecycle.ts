/**
 * 分割保存候補の停止確定・終端・再開を、元の実行枠と起動世代へ結び付ける。
 * @responsibility 履歴に頼らずTaskの元Attemptを更新し、確認済みの実行枠だけを解放する。
 * @trace ARCH-000008
 * @boundary 内部の実行先観測結果を受ける。外部の停止やcleanupを自身では観測しない。
 */

import type { Lock, LockReference } from "@qual-lab/crdd-lock";
import { isResourceId } from "../identity/validation.ts";
import {
  absent,
  finishMatchingWorkPublication,
  publish,
  workFileIdentity,
} from "./codec.ts";
import { hasAppliedWorkReviewResume } from "./decision.ts";
import {
  captureWorkWriteRecovery,
  type WorkWriteRecoverySource,
} from "./definition.ts";
import {
  readWorkDockerInterruption,
  readWorkDockerTerminal,
  readWorkHostInterruption,
  type WorkHostRecoveryProof,
} from "./docker-home.ts";
import {
  classifyWorkProcess,
  findQueueItemMatch,
  type QueueItem,
  sameWorkItem,
  type WorkProcessIdentity,
  type WorkProcessObservation,
} from "./identity.ts";
import {
  acquireWorkLock,
  acquireWorkScopeLock,
  finishWorkLock,
  isWorkLockContention,
  scopeName,
  withWorkScope,
  workOwnerLockName,
} from "./lock.ts";
import { observeWorkCoordinationProgress } from "./objective.ts";
import {
  captureWorkAttemptReview,
  captureWorkReviewDetails,
  captureWorkReviewWait,
  isWorkspaceId,
  loadObjective,
  loadTask,
  type ObjectiveCoordination,
  observeWorkRecords,
  observeWorkStore,
  readQueue,
  registerWaitingAttempt,
  usableRecordId,
  type WorkAttemptReview,
  type WorkReviewDetails,
  type WorkReviewWait,
  withWorkWorkspaceAdmission,
} from "./storage.ts";
import { recordTechnicalCompletion } from "./technical-retention.ts";

type Store = ReturnType<typeof observeWorkStore>;
type SavedAttempt = ReturnType<typeof loadTask>["task"]["attempts"][number];
type SavedDeliveryMode = "resume" | "redeliver" | "continue";

function isInitialDelivery(attempt: SavedAttempt, mode: SavedDeliveryMode) {
  return (
    mode === "redeliver" ||
    (mode === "continue" && attempt.launchGeneration === undefined)
  );
}

/** 正本の試行を再搬送できる保存状態か判定する。排他や作業領域の再確認は処置時に行う。 @trace ARCH-000008 */
export function canDeliverSavedWorkAttempt(
  attempt: SavedAttempt,
  mode: SavedDeliveryMode,
): boolean {
  return isInitialDelivery(attempt, mode)
    ? attempt.launchGeneration === undefined && attempt.state === "accepted"
    : Boolean(attempt.launchGeneration) &&
        (attempt.state === "paused" || attempt.state === "accepted");
}

/** 保存だけで取り消せる試行を判定する。実行中の停止通知と取消済みの再送は別に扱う。 @trace ARCH-000008 */
export function canCancelSavedWorkAttempt(
  attempt: Pick<SavedAttempt, "origin" | "state" | "reviewWait">,
): boolean {
  return (
    (attempt.origin === "task" &&
      (attempt.state === "accepted" || attempt.state === "paused")) ||
    (attempt.state === "paused" && attempt.reviewWait !== undefined)
  );
}

/** 終端と清掃が保存済みの元Attemptだけを確定する。Docker要求や新しい起動は行わない。 @trace ARCH-000008 */
export function settleWorkDockerRecovery(
  access: unknown,
  recoveryId: string,
  mayWrite: () => boolean,
) {
  let terminal: ReturnType<typeof readWorkDockerTerminal>;
  try {
    terminal = readWorkDockerTerminal(access, recoveryId);
  } catch {
    return workDockerOutcomeUnavailable;
  }
  return settleObservedWorkAttempt(terminal, mayWrite);
}

const workDockerOutcomeUnavailable: Readonly<{
  status: "blocked";
  reason: "work_docker_terminal_unconfirmed";
  workRecoveryId?: string;
}> = {
  status: "blocked",
  reason: "work_docker_terminal_unconfirmed",
};

type InterruptedAttemptObservation = Extract<
  | ReturnType<typeof readWorkDockerInterruption>
  | ReturnType<typeof readWorkHostInterruption>,
  { status: "confirmed" }
>;

/** 技術終了かつ元の実行が中断済みと観測した同じ試行だけを終端する。 @trace ARCH-000008 */
export async function settleInterruptedWorkAttemptRecovery(
  access: unknown,
  recoveryId: string,
  {
    mayWrite,
    observeProcess,
    observeHostAbsence,
    hostRecovery,
  }: Readonly<{
    mayWrite: () => boolean;
    observeProcess: (pid: number) => Promise<WorkProcessObservation | null>;
    observeHostAbsence: (operationId: string) => string | null;
    hostRecovery?: WorkHostRecoveryProof;
  }>,
) {
  const unavailable = workDockerOutcomeUnavailable;
  try {
    if (!mayWrite()) return unavailable;
    const observed = recoveryId.startsWith("host-operation.")
      ? readWorkHostInterruption(access, recoveryId, hostRecovery)
      : readWorkDockerInterruption(access, recoveryId);
    if (observed.status !== "confirmed")
      return observed.status === "unconfirmed" ? observed : unavailable;
    const { repository, attempt } = observed;
    const store = observeWorkStore(
      repository.repositoryRoot,
      attempt.workspaceId,
    );
    if (store.binding !== repository.repositoryBinding || !store.check())
      return unavailable;
    const file = store.taskFile(attempt.taskId);
    const value = loadTask(file, attempt.taskId).task.attempts.find(
      ({ id }) => id === attempt.attemptId,
    );
    const expected = value?.launchProcess;
    if (
      !expected ||
      value.workspaceId !== attempt.workspaceId ||
      value.launchGeneration !== attempt.launchGeneration ||
      (value.state !== "dispatching" &&
        !(value.state === "terminal" && value.outcome === "interrupted"))
    )
      return unavailable;
    const hostBoundary = observeHostAbsence(observed.operationId);
    if (
      !hostBoundary ||
      (hostRecovery && hostBoundary !== hostRecovery.boundaryIdentity) ||
      !mayWrite()
    )
      return unavailable;
    // 起動消失の確認は時間を要し得るため、保存ロックの外で行う。
    if (
      classifyWorkProcess(expected, await observeProcess(expected.pid)) !==
      "interrupted"
    )
      return unavailable;
    return settleObservedWorkAttempt(
      {
        ...observed,
        process: expected,
        checkTerminal: () =>
          observed.checkTerminal() &&
          observeHostAbsence(observed.operationId) === hostBoundary,
      },
      mayWrite,
    );
  } catch {
    return unavailable;
  }
}

function settleObservedWorkAttempt(
  terminal:
    | ReturnType<typeof readWorkDockerTerminal>
    | (InterruptedAttemptObservation & { process: WorkProcessIdentity }),
  mayWrite: () => boolean,
) {
  const unavailable = workDockerOutcomeUnavailable;
  let result:
    | typeof unavailable
    | Readonly<{
        status: "blocked";
        reason: "work_docker_dispatch_active" | "work_docker_task_contended";
      }>
    | Readonly<{ status: "recovered" }> = unavailable;
  let dispatch: Lock | undefined;
  let owner: Lock | undefined;
  let preserve: ReturnType<typeof captureWorkWriteRecovery> = null;
  let confirmPublication: (() => boolean) | undefined;
  let completed: (() => void) | undefined;
  let recoverySource: WorkWriteRecoverySource | undefined;
  const uncertain: LockReference[] = [];
  try {
    if (terminal.status === "not_work_storage") return terminal;
    if (terminal.status !== "confirmed" || !mayWrite()) return unavailable;
    // 段階の資源が回収済みでも、後続段階や試行全体の結論は確認できない。
    if (terminal.scope === "stage")
      return terminal.repository.revalidate() &&
        terminal.checkTerminal() &&
        terminal.repository.revalidate()
        ? ({
            status: "blocked",
            reason: "work_docker_stage_is_not_attempt_outcome",
          } as const)
        : unavailable;
    const { repository, attempt, checkTerminal, outcome } = terminal;
    const { taskId, attemptId, workspaceId, launchGeneration } = attempt;
    recoverySource = { kind: "attempt", taskId, attemptId, workspaceId };
    const store = observeWorkStore(repository.repositoryRoot, workspaceId);
    const current = () => store.check() && repository.revalidate();
    const interruption = terminal.scope === "interruption";
    const currentEvidence = () =>
      checkTerminal() && repository.revalidate() && mayWrite();
    confirmPublication = interruption
      ? () => current() && currentEvidence()
      : current;
    if (store.binding !== repository.repositoryBinding || !current())
      return unavailable;
    preserve = captureWorkWriteRecovery(repository, undefined, store.check);
    if (!preserve) return unavailable;
    const scope = acquireWorkScopeLock(store, "dispatch", workspaceId);
    if (scope.status !== "acquired") {
      if (isWorkLockContention(scope))
        return {
          status: "blocked",
          reason: "work_docker_dispatch_active",
        } as const;
      if (scope.reference) uncertain.push(scope.reference);
      throw new Error("work_recovery_dispatch_unconfirmed");
    }
    dispatch = scope.lock;
    if (!current() || !mayWrite())
      throw new Error("work_recovery_current_unconfirmed");
    const file = store.taskFile(taskId);
    const membership = loadTask(file, taskId).task.objectiveId;
    const acquired = acquireWork(store, taskId, membership);
    if (acquired.status !== "acquired") {
      if (isWorkLockContention(acquired))
        result = { status: "blocked", reason: "work_docker_task_contended" };
      else if (acquired.reference) uncertain.push(acquired.reference);
    } else {
      owner = acquired.lock;
      const check = () =>
        current() && scope.lock.assertLive() && acquired.lock.assertLive();
      if (
        !check() ||
        !mayWrite() ||
        (!interruption && !absent(`${file}.pending`)) ||
        store.isDeleting()
      )
        throw new Error("work_recovery_current_unconfirmed");
      const pending = `${file}.pending`;
      let currentIdentity: string | undefined;
      const { task, bytes } = loadTask(
        file,
        taskId,
        false,
        interruption
          ? (identity) => {
              currentIdentity = identity;
            }
          : undefined,
      );
      const saved = task.attempts.find((item) => item.id === attemptId);
      if (
        task.objectiveId !== membership ||
        saved?.workspaceId !== workspaceId ||
        saved.launchGeneration !== launchGeneration ||
        (interruption &&
          classifyWorkProcess(terminal.process, saved.launchProcess ?? null) !==
            "alive")
      )
        throw new Error("work_recovery_attempt_mismatch");
      if (!checkTerminal()) throw new Error("work_recovery_evidence_changed");
      if (saved.state === "dispatching") {
        if (
          !absent(`${store.queueFile}.pending`) ||
          findQueueItemMatch(readQueue(store.queueFile).queue, attempt)
            .status !== "missing"
        )
          throw new Error("work_recovery_queue_unconfirmed");
        const { reviewResume: _reviewResume, ...interrupted } = saved;
        const candidate = {
          ...task,
          attempts: task.attempts.map((item) =>
            item === saved
              ? {
                  ...(interruption ? interrupted : item),
                  state: "terminal",
                  outcome,
                }
              : item,
          ),
        };
        const verify = interruption
          ? () => check() && currentEvidence()
          : check;
        if (interruption && !absent(pending)) {
          if (currentIdentity === undefined)
            throw new Error("work_recovery_current_unconfirmed");
          finishMatchingWorkPublication(
            file,
            bytes,
            candidate,
            verify,
            () => {},
            { before: currentIdentity, pending: workFileIdentity(pending) },
          );
        } else publish(file, bytes, candidate, verify);
      } else if (
        saved.state !== "terminal" ||
        saved.outcome !== outcome ||
        !absent(`${file}.pending`)
      )
        throw new Error("work_recovery_outcome_mismatch");
      result = { status: "recovered" };
      if (terminal.scope === "attempt")
        completed = () =>
          recordTechnicalCompletion(
            repository.repositoryRoot,
            store.binding,
            attempt,
            terminal.operationId,
            { scope: "attempt", records: [terminal.docker] },
            current,
          );
    }
  } catch {
    result = unavailable;
  } finally {
    const saveRecovery = () =>
      preserve?.(
        { status: "unconfirmed", references: uncertain },
        recoverySource,
        "confirmed",
      );
    if (dispatch) {
      const released = finishWorkLock(dispatch);
      if (released.status !== "released") uncertain.push(released.reference);
    }
    // 回復で取り直した実行枠は元の試行世代と異なる。対象ロックで削除を止めたまま、
    // 実行枠の解放と、解放不明時の元の回復記録を先に確定する。
    let workRecoveryId =
      owner && uncertain.length > 0 ? saveRecovery() : undefined;
    if (owner) {
      const released = finishWorkLock(
        owner,
        uncertain.length > 0 && !workRecoveryId ? "retain" : "release",
      );
      if (released.status !== "released") {
        uncertain.push(released.reference);
        // 先に保存した実行枠だけの参照を、両方の回復参照として返さない。
        workRecoveryId = undefined;
      }
    }
    if (uncertain.length > 0) {
      workRecoveryId ??= saveRecovery();
      result = workRecoveryId
        ? { ...unavailable, workRecoveryId }
        : unavailable;
    }
  }
  if (result.status === "recovered" || "workRecoveryId" in result) {
    try {
      if (!confirmPublication?.()) return unavailable;
    } catch {
      return unavailable;
    }
  }
  if (result.status === "recovered") completed?.();
  return result;
}

type Settlement =
  | Readonly<{ cleanup: "unconfirmed" }>
  | Readonly<{
      cleanup: "confirmed";
      outcome: "paused" | "completed" | "failed" | "cancelled";
      review?: WorkAttemptReview;
      reviewDetails?: WorkReviewDetails;
      reviewRejected?: true;
      reviewWait?: WorkReviewWait;
    }>;

type SettlementResult =
  | Readonly<{
      status: "settled";
      state: "paused" | "terminal";
      item: QueueItem;
      decisionId?: string;
    }>
  | Readonly<{ status: "blocked"; reason: "stale_launch" | "work_contended" }>
  | Readonly<{
      status: "unconfirmed";
      item: QueueItem;
      reference: LockReference;
      workReference?: LockReference;
      recoveryId?: string;
    }>;

function acquireWork(
  store: Pick<Store, "binding" | "lockDirectory">,
  taskId: string,
  membership: string | null,
) {
  return acquireWorkLock(store, workOwnerLockName(taskId, membership));
}

/** 取出し時に取得した実行枠の終了処置だけを組み立てる。 @trace ARCH-000008 */
export function bindWorkSettlement(
  store: Store,
  workspaceId: string,
  item: QueueItem,
  lease: Lock,
  revalidate: () => boolean,
  preserveDispatchFailure: (reference: LockReference) => string | undefined,
) {
  let consumed = false;
  const reference = lease.reference;
  const unconfirmed = (workReference?: LockReference): SettlementResult => {
    if (!consumed) finishWorkLock(lease, "retain");
    consumed = true;
    return {
      status: "unconfirmed",
      item,
      reference,
      ...(workReference ? { workReference } : {}),
    };
  };
  return (
    settlement: Settlement,
    confirmCurrent: () => boolean = revalidate,
  ): SettlementResult => {
    if (consumed) return { status: "blocked", reason: "stale_launch" };
    let unreleased: LockReference | undefined;
    try {
      if (
        settlement.cleanup !== "confirmed" ||
        !confirmCurrent() ||
        !store.check() ||
        !lease.assertLive()
      )
        return unconfirmed();
      const outcome = settlement.outcome;
      if (
        outcome !== "paused" &&
        outcome !== "completed" &&
        outcome !== "failed" &&
        outcome !== "cancelled"
      )
        return unconfirmed();
      const review =
        settlement.review && captureWorkAttemptReview(settlement.review);
      const reviewWait =
        settlement.reviewWait && captureWorkReviewWait(settlement.reviewWait);
      const reviewDetails =
        settlement.reviewDetails &&
        captureWorkReviewDetails(settlement.reviewDetails);
      if (
        (settlement.reviewRejected !== undefined &&
          (settlement.reviewRejected !== true ||
            outcome !== "failed" ||
            review?.decision !== "changes_requested")) ||
        (settlement.reviewDetails !== undefined &&
          (!reviewDetails ||
            !review ||
            review.findingCount !== reviewDetails.findings.length ||
            outcome === "paused")) ||
        (settlement.reviewWait !== undefined &&
          (!reviewWait || outcome !== "paused")) ||
        (settlement.review !== undefined &&
          (!review ||
            outcome === "paused" ||
            (outcome === "completed" && review.decision !== "approved")))
      )
        return unconfirmed();
      const file = store.taskFile(item.taskId);
      const membership = loadTask(file, item.taskId).task.objectiveId;
      if (!confirmCurrent() || !store.check() || !lease.assertLive())
        return unconfirmed();
      const state = outcome === "paused" ? "paused" : "terminal";
      const scope = withWorkScope(
        store,
        workOwnerLockName(item.taskId, membership),
        (assertLive, retainOnExit) => {
          const check = () =>
            confirmCurrent() &&
            store.check() &&
            lease.assertLive() &&
            assertLive();
          if (!check() || !absent(`${file}.pending`))
            throw new Error("work_settlement_unconfirmed");
          const { task, bytes } = loadTask(file, item.taskId);
          const current = task.attempts.find((a) => a.id === item.attemptId);
          if (
            task.objectiveId !== membership ||
            current?.state !== "dispatching" ||
            current.workspaceId !== workspaceId ||
            current.launchGeneration !== reference.generation
          )
            throw new Error("work_launch_unconfirmed");
          let pauseCoordination: (() => void) | undefined;
          if (reviewWait && current.origin === "objective") {
            if (!membership) throw Error("work_review_objective_unconfirmed");
            const objectiveFile = store.objectiveFile(membership);
            if (!absent(`${objectiveFile}.pending`))
              throw Error("work_review_objective_unconfirmed");
            const observed = loadObjective(objectiveFile, membership);
            const { objective } = observed;
            if (
              (objective.state !== "running" && objective.state !== "paused") ||
              objective.workspaceId !== workspaceId ||
              !sameWorkItem(objective.first, current.coordination)
            )
              throw Error("work_review_objective_unconfirmed");
            const { latest } = observeWorkCoordinationProgress(
              store,
              objective,
            );
            if (
              latest.taskId !== item.taskId ||
              latest.attempt.id !== item.attemptId
            )
              throw Error("work_review_objective_unconfirmed");
            if (objective.state === "running")
              pauseCoordination = () =>
                publish(
                  objectiveFile,
                  observed.bytes,
                  { ...objective, state: "paused" },
                  check,
                );
          }
          const { reviewResume: _reviewResume, ...settlementBase } = current;
          const settled =
            // 新しいレビュー待ちにも終端にも、前回の再開許可は持ち越さない。
            outcome === "paused"
              ? { ...settlementBase, state, ...(reviewWait && { reviewWait }) }
              : {
                  ...settlementBase,
                  state,
                  outcome,
                  ...(review && { review }),
                  ...(reviewDetails && { reviewDetails }),
                  ...(settlement.reviewRejected && {
                    reviewRejected: true as const,
                  }),
                };
          publish(
            file,
            bytes,
            {
              ...task,
              attempts: task.attempts.map((attempt) =>
                attempt === current ? settled : attempt,
              ),
            },
            check,
          );
          // Taskが先。停電等で途切れた場合も元の判断IDをTaskから失わない。
          pauseCoordination?.();
          if (!confirmCurrent()) throw Error("work_settlement_unconfirmed");
          consumed = true;
          if (finishWorkLock(lease).status === "released") {
            try {
              if (confirmCurrent() && store.check())
                return { status: "released" } as const;
            } catch {
              // 解放後に作業領域を観測できなければ、不明として元の試行を保全する。
            }
          }

          // 実行枠が消えた直後でも、回復記録かこの短期ロックが削除を止める。
          let recoveryId: string | undefined;
          try {
            recoveryId = preserveDispatchFailure(reference);
          } finally {
            if (!recoveryId) retainOnExit();
          }
          return { status: "unconfirmed", recoveryId } as const;
        },
      );
      if (!scope.acquired)
        return scope.contended
          ? { status: "blocked", reason: "work_contended" }
          : unconfirmed(scope.failure.reference ?? undefined);
      if (scope.release.status !== "released")
        unreleased = scope.release.reference;
      if (
        scope.result.status === "returned" &&
        scope.result.value.status === "unconfirmed"
      )
        return {
          status: "unconfirmed",
          item,
          reference,
          ...(unreleased && { workReference: unreleased }),
          ...(!unreleased &&
            scope.result.value.recoveryId && {
              recoveryId: scope.result.value.recoveryId,
            }),
        };
      if (scope.result.status === "threw" || unreleased)
        return consumed
          ? {
              status: "unconfirmed",
              item,
              reference,
              ...(unreleased && { workReference: unreleased }),
            }
          : unconfirmed(unreleased);
      if (!confirmCurrent() || !store.check())
        return { status: "unconfirmed", item, reference };
      return {
        status: "settled",
        state,
        item,
        ...(reviewWait && { decisionId: reviewWait.decisionId }),
      };
    } catch {
      return unconfirmed(unreleased);
    }
  };
}

/** 停止確認済みの同じAttemptを再受付する。新しいAttemptや起動権限を作らない。 @trace ARCH-000008 */
export function resumePausedWork(
  root: string,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean = () => true,
) {
  return deliverSavedAttempt(root, input, revalidate, "resume");
}

/** 保存済みで未引渡しのAttemptだけを元のQueueへ登録する。 @trace ARCH-000008 */
export function redeliverAcceptedWork(
  root: string,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean,
) {
  return deliverSavedAttempt(root, input, revalidate, "redeliver");
}

/** 停止済みの再開と、保存済み待機の再搬送を同じ排他内で選ぶ。 @trace ARCH-000008 */
export function continueWorkAttempt(
  root: string,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean,
  objective?: ObjectiveCoordination,
  expectedLaunchGeneration?: string,
) {
  return deliverSavedAttempt(
    root,
    input,
    revalidate,
    "continue",
    objective,
    expectedLaunchGeneration,
  );
}

function deliverSavedAttempt(
  root: string,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean,
  mode: SavedDeliveryMode,
  objective?: ObjectiveCoordination,
  expectedLaunchGeneration?: string,
) {
  return withWorkspaceAttempt(root, input, revalidate, (store, check) =>
    deliverWorkspaceAttempt(
      store,
      input,
      check,
      mode,
      objective,
      expectedLaunchGeneration,
    ),
  );
}

type AttemptWriteResult =
  | Readonly<{ status: "queued" | "cancelled" } & QueueItem>
  | Readonly<{ status: "review_stopped"; stoppedAt: string } & QueueItem>
  | Readonly<{ status: "blocked"; reason: string }>
  | Readonly<
      {
        status: "unconfirmed";
        reason: string;
        reference?: LockReference | null;
      } & QueueItem
    >;

function withWorkspaceAttempt<T extends AttemptWriteResult>(
  root: string,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean,
  write: (store: Store, check: () => boolean) => T,
  requireDispatch = false,
  admissionMode?: "review_resume",
) {
  const { taskId, attemptId, workspaceId } = input;
  if (
    !usableRecordId(taskId) ||
    !isResourceId(attemptId) ||
    !isWorkspaceId(workspaceId)
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  try {
    const store = observeWorkStore(root, workspaceId);
    const pending = (references: readonly LockReference[]) =>
      ({
        status: "unconfirmed",
        reason: "lock_unconfirmed",
        taskId,
        attemptId,
        ...(references.length === 1 && references[0]
          ? { reference: references[0] }
          : { references }),
      }) as const;
    const admit = (current: () => boolean) => {
      const guarded = withWorkWorkspaceAdmission(
        store,
        workspaceId,
        current,
        (check) => write(store, check),
        admissionMode,
      );
      if (guarded.status === "completed") return guarded.value;
      if (guarded.status === "blocked")
        return {
          status: "blocked",
          reason:
            guarded.reason === "lock_contended"
              ? "work_contended"
              : guarded.reason,
        } as const;
      const existing =
        guarded.value?.status === "unconfirmed"
          ? guarded.value.reference
          : undefined;
      return pending(
        [
          guarded.reference,
          ...(guarded.relatedReferences ?? []),
          existing,
        ].filter((lock) => lock != null),
      );
    };
    if (!requireDispatch) return admit(revalidate);
    if (!store.check() || !revalidate())
      return { status: "blocked", reason: "storage_unavailable" } as const;
    const scope = withWorkScope(
      store,
      scopeName("dispatch", workspaceId),
      (live) => admit(() => revalidate() && live()),
    );
    if (!scope.acquired)
      return scope.contended
        ? ({ status: "blocked", reason: "workspace_busy" } as const)
        : pending(scope.failure.reference ? [scope.failure.reference] : []);
    if (scope.release.status !== "released") {
      const result =
        scope.result.status === "returned" ? scope.result.value : undefined;
      const previous =
        result?.status === "unconfirmed"
          ? "references" in result
            ? result.references
            : result.reference
              ? [result.reference]
              : []
          : [];
      return pending([scope.release.reference, ...(previous ?? [])]);
    }
    if (scope.result.status !== "returned")
      return {
        status: "blocked",
        reason: "storage_unavailable",
      } as const;
    return scope.result.value;
  } catch {
    return { status: "blocked", reason: "storage_unavailable" } as const;
  }
}

/** 未引渡し又は停止確認済みの元Attemptだけを終端にする。 @trace ARCH-000008 */
export function cancelWaitingWork(
  root: string,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean,
  expectedLaunchGeneration?: string,
  expectedObjective?: ObjectiveCoordination,
  onlyBeforeDispatch = false,
) {
  const { taskId, attemptId, workspaceId } = input;
  if (
    expectedObjective &&
    (expectedObjective.workspaceId !== workspaceId ||
      !isResourceId(expectedLaunchGeneration))
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  const item = { taskId, attemptId };
  return withWorkspaceAttempt(
    root,
    input,
    revalidate,
    (store, current) => {
      let publicationAttempted = false;
      let retained: LockReference | null = null;
      const unknown = (
        reason:
          | "publication_unconfirmed"
          | "queue_unconfirmed"
          | "lock_unconfirmed",
        reference: LockReference | null = null,
      ) =>
        ({
          status: "unconfirmed",
          reason,
          ...item,
          ...(reference && { reference }),
        }) as const;
      try {
        const file = store.taskFile(taskId);
        if (!absent(`${file}.pending`)) throw Error("work_cancel_pending");
        if (
          absent(file) &&
          current() &&
          absent(`${file}.pending`) &&
          absent(file)
        )
          return { status: "blocked", reason: "attempt_missing" } as const;
        const membership = loadTask(file, taskId).task.objectiveId;
        if (!current()) throw Error("work_cancel_unconfirmed");
        const acquired = acquireWork(store, taskId, membership);
        if (acquired.status !== "acquired")
          return isWorkLockContention(acquired)
            ? ({ status: "blocked", reason: "work_contended" } as const)
            : unknown("lock_unconfirmed", acquired.reference);
        const { lock } = acquired;
        let reason:
          | "attempt_missing"
          | "attempt_not_cancellable"
          | "membership_changed"
          | null = null;
        try {
          const check = () => current() && lock.assertLive();
          if (!check() || !absent(`${file}.pending`))
            throw Error("work_cancel_unconfirmed");
          const { task, bytes } = loadTask(file, taskId);
          const attempt = task.attempts.find((entry) => entry.id === attemptId);
          const coordination =
            expectedObjective ??
            (attempt?.reviewWait && attempt.origin === "objective" && membership
              ? {
                  objectiveId: membership,
                  workspaceId,
                  first: attempt.coordination,
                }
              : undefined);
          if (membership !== task.objectiveId) reason = "membership_changed";
          else if (!attempt || attempt.workspaceId !== workspaceId)
            reason = "attempt_missing";
          else if (
            attempt.reviewResume &&
            !hasAppliedWorkReviewResume(
              root,
              store.binding,
              task,
              attemptId,
              attempt.reviewResume.wait.decisionId,
              attempt.reviewResume.wait.respondentPrincipalId,
              check,
            )
          )
            reason = "attempt_not_cancellable";
          else if (
            onlyBeforeDispatch &&
            (attempt.state !== "accepted" ||
              attempt.launchGeneration !== undefined)
          )
            reason = "attempt_not_cancellable";
          else if (
            expectedLaunchGeneration !== undefined &&
            (attempt.launchGeneration !== expectedLaunchGeneration ||
              attempt.state !== "paused")
          )
            reason = "attempt_not_cancellable";
          else if (
            coordination
              ? matchesPausedObjectiveTail(
                  store,
                  coordination,
                  item,
                  task.objectiveId,
                )
              : canCancelSavedWorkAttempt(attempt)
          ) {
            publicationAttempted = true;
            const { reviewWait, reviewResume, ...cancelledAttempt } = attempt;
            const finalReview = reviewWait ?? reviewResume?.wait;
            publish(
              file,
              bytes,
              {
                ...task,
                attempts: task.attempts.map((entry) =>
                  entry === attempt
                    ? {
                        ...cancelledAttempt,
                        state: "terminal",
                        outcome: "cancelled",
                        ...(finalReview && { review: finalReview.review }),
                        ...(finalReview?.reviewSummary !== undefined && {
                          reviewDetails: {
                            summary: finalReview.reviewSummary,
                            findings: finalReview.findings,
                          },
                        }),
                      }
                    : entry,
                ),
              },
              check,
            );
          } else if (
            expectedObjective ||
            attempt.origin !== "task" ||
            attempt.state !== "terminal" ||
            attempt.outcome !== "cancelled"
          )
            reason = "attempt_not_cancellable";
        } finally {
          const finished = finishWorkLock(lock);
          if (finished.status !== "released") retained = finished.reference;
        }
        if (retained) return unknown("lock_unconfirmed", retained);
        if (reason) return { status: "blocked", reason } as const;
        if (!current()) return unknown("queue_unconfirmed");
        const name = scopeName("queue", workspaceId);
        const scope = withWorkScope(store, name, (assertLive) => {
          const check = () => current() && assertLive();
          if (!check() || !absent(`${store.queueFile}.pending`))
            throw Error("work_cancel_queue_unconfirmed");
          const { queue, bytes } = readQueue(store.queueFile);
          const match = findQueueItemMatch(queue, item);
          if (match.status === "alias")
            throw Error("work_cancel_queue_unconfirmed");
          if (match.status === "exact")
            publish(
              store.queueFile,
              bytes,
              queue.filter((candidate) => candidate !== match.entry),
              check,
            );
        });
        if (!scope.acquired)
          return scope.contended
            ? unknown("queue_unconfirmed")
            : unknown("lock_unconfirmed", scope.failure.reference);
        if (scope.release.status !== "released")
          return unknown("lock_unconfirmed", scope.release.reference);
        if (scope.result.status === "threw")
          return unknown("queue_unconfirmed");
        return current()
          ? ({ status: "cancelled", ...item } as const)
          : unknown("queue_unconfirmed");
      } catch {
        if (retained) return unknown("lock_unconfirmed", retained);
        return publicationAttempted
          ? unknown("publication_unconfirmed")
          : ({ status: "blocked", reason: "storage_unavailable" } as const);
      }
    },
    expectedObjective !== undefined,
  );
}

/** 上限判断の停止だけを失敗として確定する。次の試行やQueueの行は作らない。 @trace ARCH-000008 */
export function stopWorkReview(
  root: string,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean,
  basis: Readonly<{
    decisionId: string;
    respondentPrincipalId: string;
    launchGeneration: string;
    coordination?: ObjectiveCoordination;
  }>,
) {
  const { taskId, attemptId, workspaceId } = input;
  const item = { taskId, attemptId };
  const wrong = {
    status: "blocked",
    reason: "decision_basis_unavailable",
  } as const;
  return withWorkspaceAttempt(
    root,
    input,
    revalidate,
    (store, current) => {
      const file = store.taskFile(taskId);
      const pending = `${file}.pending`;
      const unavailable = {
        status: "unconfirmed",
        reason: "publication_unconfirmed",
        ...item,
      } as const;
      if (!current()) return unavailable;
      if (absent(file)) return absent(pending) ? wrong : unavailable;
      const membership = loadTask(file, taskId).task.objectiveId;
      const scoped = withWorkScope(
        store,
        workOwnerLockName(taskId, membership),
        (live) => {
          const check = () => current() && live();
          if (!check()) return unavailable;
          const checkedTask = loadTask(file, taskId);
          const { task, bytes } = checkedTask;
          const attempt = task.attempts.find(({ id }) => id === attemptId);
          if (
            task.objectiveId !== membership ||
            !attempt ||
            attempt.workspaceId !== workspaceId ||
            attempt.launchGeneration !== basis.launchGeneration
          )
            return wrong;
          const stopped = (stoppedAt: string) =>
            ({ status: "review_stopped", stoppedAt, ...item }) as const;
          if (attempt.state === "terminal") {
            if (!absent(pending)) return unavailable;
            return attempt.reviewStop?.decisionId === basis.decisionId
              ? stopped(attempt.reviewStop.stoppedAt)
              : wrong;
          }
          if (
            attempt.state !== "paused" ||
            attempt.reviewWait?.decisionId !== basis.decisionId ||
            attempt.reviewWait.respondentPrincipalId !==
              basis.respondentPrincipalId ||
            (basis.coordination
              ? !matchesPausedObjectiveTail(
                  store,
                  basis.coordination,
                  item,
                  membership,
                  checkedTask,
                )
              : attempt.origin !== "task" || membership !== null)
          )
            return wrong;
          let stoppedAt: string;
          const replay = !absent(pending);
          if (replay) {
            const pendingAttempt = loadTask(pending, taskId).task.attempts.find(
              ({ id }) => id === attemptId,
            );
            if (pendingAttempt?.reviewStop?.decisionId !== basis.decisionId)
              return unavailable;
            stoppedAt = pendingAttempt.reviewStop.stoppedAt;
          } else stoppedAt = new Date().toISOString();
          const { reviewWait, ...target } = attempt;
          const next = {
            ...task,
            attempts: task.attempts.map((entry) =>
              entry === attempt
                ? {
                    ...target,
                    state: "terminal",
                    outcome: "failed",
                    review: reviewWait.review,
                    ...(reviewWait.reviewSummary !== undefined && {
                      reviewDetails: {
                        summary: reviewWait.reviewSummary,
                        findings: reviewWait.findings,
                      },
                    }),
                    reviewStop: { decisionId: basis.decisionId, stoppedAt },
                  }
                : entry,
            ),
          };
          if (replay)
            finishMatchingWorkPublication(file, bytes, next, check, () => {});
          else publish(file, bytes, next, check);
          return check() ? stopped(stoppedAt) : unavailable;
        },
      );
      if (!scoped.acquired)
        return scoped.contended
          ? ({ status: "blocked", reason: "work_contended" } as const)
          : ({
              ...unavailable,
              reason: "lock_unconfirmed",
              reference: scoped.failure.reference,
            } as const);
      if (scoped.release.status !== "released")
        return {
          ...unavailable,
          reason: "lock_unconfirmed",
          reference: scoped.release.reference,
        } as const;
      return scoped.result.status === "returned"
        ? scoped.result.value
        : unavailable;
    },
    true,
  );
}

function matchesPausedObjectiveTail(
  store: Store,
  expected: ObjectiveCoordination,
  item: QueueItem,
  membership: string | null,
  checkedTask?: ReturnType<typeof loadTask>,
) {
  if (membership !== expected.objectiveId) return false;
  const file = store.objectiveFile(expected.objectiveId);
  if (!absent(`${file}.pending`)) throw Error("work_cancel_unconfirmed");
  const { objective } = loadObjective(file, expected.objectiveId);
  if (
    objective.state !== "paused" ||
    objective.workspaceId !== expected.workspaceId ||
    !sameWorkItem(objective.first, expected.first)
  )
    return false;
  const { latest } = observeWorkCoordinationProgress(
    store,
    objective,
    checkedTask,
  );
  return sameWorkItem(
    { taskId: latest.taskId, attemptId: latest.attempt.id },
    item,
  );
}

/** 上限判断の「もう一度回す」だけを、同じTaskと同じQueue行へ搬送する。 @trace ARCH-000008 */
export function resumeWorkReview(
  root: string,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean,
  basis: Readonly<{
    decisionId: string;
    respondentPrincipalId: string;
    launchGeneration: string;
    coordination?: ObjectiveCoordination;
  }>,
  initialRecoveryClear: (attempt: SavedAttempt) => boolean,
) {
  const { taskId, attemptId, workspaceId } = input;
  const item = { taskId, attemptId };
  const wrong = {
    status: "blocked",
    reason: "decision_basis_unavailable",
  } as const;
  const unconfirmed = {
    status: "unconfirmed",
    reason: "publication_unconfirmed",
    ...item,
  } as const;
  return withWorkspaceAttempt(
    root,
    input,
    revalidate,
    (store, current) => {
      const file = store.taskFile(taskId);
      const pending = `${file}.pending`;
      if (!current()) return unconfirmed;
      if (absent(file)) return absent(pending) ? wrong : unconfirmed;
      const membership = loadTask(file, taskId).task.objectiveId;
      const scoped = withWorkScope(
        store,
        workOwnerLockName(taskId, membership),
        (live) => {
          const check = () => current() && live();
          if (!check()) return unconfirmed;
          let checked = loadTask(file, taskId);
          const attempt = checked.task.attempts.find(
            ({ id }) => id === attemptId,
          );
          if (
            !attempt ||
            checked.task.objectiveId !== membership ||
            attempt.workspaceId !== workspaceId ||
            attempt.launchGeneration !== basis.launchGeneration
          )
            return wrong;
          if (
            !absent(`${store.queueFile}.pending`) &&
            !attempt.reviewResume?.ready
          )
            return unconfirmed;
          const wait = attempt.reviewWait ?? attempt.reviewResume?.wait;
          if (
            !wait ||
            wait.decisionId !== basis.decisionId ||
            wait.respondentPrincipalId !== basis.respondentPrincipalId ||
            wait.review.roundCount > Number.MAX_SAFE_INTEGER - wait.roundLimit
          )
            return wrong;
          const target = basis.coordination;
          if (
            target
              ? membership !== target.objectiveId ||
                target.workspaceId !== workspaceId ||
                attempt.origin !== "objective" ||
                !sameWorkItem(attempt.coordination, target.first)
              : attempt.origin !== "task" || membership !== null
          )
            return wrong;
          const publishTask = (nextAttempt: SavedAttempt) => {
            const next = {
              ...checked.task,
              attempts: checked.task.attempts.map((entry) =>
                entry.id === attemptId ? nextAttempt : entry,
              ),
            };
            if (absent(pending)) publish(file, checked.bytes, next, check);
            else
              finishMatchingWorkPublication(
                file,
                checked.bytes,
                next,
                check,
                () => {},
              );
            checked = loadTask(file, taskId);
          };
          if (attempt.state === "paused") {
            if (!attempt.reviewWait || !initialRecoveryClear(attempt))
              return unconfirmed;
            if (
              target &&
              !matchesPausedObjectiveTail(
                store,
                target,
                item,
                membership,
                checked,
              )
            )
              return wrong;
            const { reviewWait: _reviewWait, ...prior } = attempt;
            publishTask({
              ...prior,
              state: "accepted",
              reviewResume: {
                wait,
                previousLaunchGeneration: basis.launchGeneration,
                ready: !target,
              },
            });
          } else if (attempt.state !== "accepted" || !attempt.reviewResume)
            return wrong;
          const prepared = checked.task.attempts.find(
            ({ id }) => id === attemptId,
          );
          if (!prepared?.reviewResume) return unconfirmed;
          if (target && !prepared.reviewResume.ready) {
            const objectiveFile = store.objectiveFile(target.objectiveId);
            const observed = loadObjective(objectiveFile, target.objectiveId);
            const { objective } = observed;
            if (
              (objective.state !== "paused" && objective.state !== "running") ||
              objective.workspaceId !== workspaceId ||
              !sameWorkItem(objective.first, target.first)
            )
              return unconfirmed;
            const { latest } = observeWorkCoordinationProgress(
              store,
              objective,
              checked,
            );
            if (
              !sameWorkItem(item, {
                taskId: latest.taskId,
                attemptId: latest.attempt.id,
              })
            )
              return unconfirmed;
            if (objective.state === "paused") {
              const next = { ...objective, state: "running" };
              if (absent(`${objectiveFile}.pending`))
                publish(objectiveFile, observed.bytes, next, check);
              else
                finishMatchingWorkPublication(
                  objectiveFile,
                  observed.bytes,
                  next,
                  check,
                  () => {},
                );
            } else if (!absent(`${objectiveFile}.pending`)) return unconfirmed;
            publishTask({
              ...prepared,
              reviewResume: { ...prepared.reviewResume, ready: true },
            });
          } else if (!absent(pending)) return unconfirmed;
          return check()
            ? ({ status: "ready", origin: prepared.origin } as const)
            : unconfirmed;
        },
      );
      if (!scoped.acquired)
        return scoped.contended
          ? ({ status: "blocked", reason: "work_contended" } as const)
          : ({
              ...unconfirmed,
              reason: "lock_unconfirmed",
              reference: scoped.failure.reference,
            } as const);
      if (scoped.release.status !== "released")
        return {
          ...unconfirmed,
          reason: "lock_unconfirmed",
          reference: scoped.release.reference,
        } as const;
      if (scoped.result.status !== "returned") return unconfirmed;
      const result = scoped.result.value;
      if (result.status !== "ready") return result;
      const delivery = registerWaitingAttempt(
        store,
        workspaceId,
        item,
        result.origin,
        current,
        { expected: basis.launchGeneration },
        basis.decisionId,
      );
      return delivery.status === "queued"
        ? ({ status: "queued", ...item } as const)
        : ({
            ...unconfirmed,
            reason:
              delivery.status === "lock_unconfirmed"
                ? "lock_unconfirmed"
                : "queue_unconfirmed",
            ...(delivery.reference && { reference: delivery.reference }),
          } as const);
    },
    true,
    "review_resume",
  );
}

function deliverWorkspaceAttempt(
  store: Store,
  input: QueueItem & Readonly<{ workspaceId: string }>,
  revalidate: () => boolean,
  mode: SavedDeliveryMode,
  expectedObjective?: ObjectiveCoordination,
  expectedLaunchGeneration?: string,
) {
  const { taskId, attemptId, workspaceId } = input;
  const item = { taskId, attemptId };
  const wrongState =
    mode === "continue"
      ? "attempt_not_resumable"
      : mode === "resume"
        ? "attempt_not_paused"
        : "attempt_not_accepted";
  let publicationAttempted = false;
  let unreleased: LockReference | undefined;
  try {
    if (absent(store.queueFile) || !absent(`${store.queueFile}.pending`))
      return { status: "blocked", reason: "storage_unavailable" } as const;
    const file = store.taskFile(taskId);
    const membership = loadTask(file, taskId).task.objectiveId;
    if (!revalidate() || !store.check())
      return { status: "blocked", reason: "storage_unavailable" } as const;
    const acquired = acquireWork(store, taskId, membership);
    if (acquired.status !== "acquired")
      return isWorkLockContention(acquired)
        ? ({ status: "blocked", reason: "work_contended" } as const)
        : ({
            status: "unconfirmed",
            reason: "lock_unconfirmed",
            reference: acquired.reference,
            ...item,
          } as const);
    const { lock } = acquired;
    let blocked:
      | "membership_changed"
      | "attempt_not_paused"
      | "attempt_not_accepted"
      | "attempt_not_resumable"
      | "objective_inactive"
      | null = null;
    let origin: "task" | "objective" | undefined;
    let launchGeneration: string | undefined;
    let released = false;
    try {
      const check = () => revalidate() && store.check() && lock.assertLive();
      if (!check() || !absent(`${file}.pending`))
        throw new Error("work_resume_unconfirmed");
      const { task, bytes } = loadTask(file, taskId);
      const attempt = task.attempts.find((a) => a.id === attemptId);
      if (task.objectiveId !== membership) blocked = "membership_changed";
      else if (
        mode === "continue" &&
        (expectedObjective
          ? membership !== expectedObjective.objectiveId ||
            workspaceId !== expectedObjective.workspaceId ||
            attempt?.origin !== "objective" ||
            !sameWorkItem(attempt.coordination, expectedObjective.first)
          : attempt?.origin === "objective")
      )
        blocked = "attempt_not_resumable";
      else if (
        !attempt ||
        attempt.reviewWait !== undefined ||
        attempt.reviewResume !== undefined ||
        attempt.workspaceId !== workspaceId ||
        (expectedLaunchGeneration !== undefined &&
          (attempt.launchGeneration !== expectedLaunchGeneration ||
            attempt.state !== "paused")) ||
        !canDeliverSavedWorkAttempt(attempt, mode)
      )
        blocked = wrongState;
      else {
        if (membership !== null) {
          const objectiveFile = store.objectiveFile(membership);
          if (!absent(`${objectiveFile}.pending`))
            throw new Error("objective_pending");
          const { objective } = loadObjective(objectiveFile, membership);
          if (!objective.taskIds.includes(taskId))
            blocked = "membership_changed";
          else if (expectedObjective && objective.state !== "running")
            blocked = "objective_inactive";
          else if (
            attempt.origin === "objective"
              ? (objective.state !== "running" &&
                  objective.state !== "paused" &&
                  !(
                    isInitialDelivery(attempt, mode) &&
                    objective.state === "waiting" &&
                    sameWorkItem(objective.first, item)
                  )) ||
                objective.workspaceId !== workspaceId ||
                !sameWorkItem(objective.first, attempt.coordination)
              : objective.state !== "idle" && objective.state !== "ended"
          )
            blocked = "objective_inactive";
        } else if (attempt.origin !== "task") blocked = "membership_changed";
        if (!blocked) {
          origin = attempt.origin;
          launchGeneration = attempt.launchGeneration;
          if (attempt.state === "paused") {
            publicationAttempted = true;
            publish(
              file,
              bytes,
              {
                ...task,
                attempts: task.attempts.map((a) =>
                  a === attempt ? { ...a, state: "accepted" } : a,
                ),
              },
              check,
            );
          }
        }
      }
    } finally {
      released = finishWorkLock(lock).status === "released";
      if (!released) unreleased = lock.reference;
    }
    if (!released)
      return {
        status: "unconfirmed",
        reason: "lock_unconfirmed",
        reference: lock.reference,
        ...item,
      } as const;
    if (blocked || !origin)
      return {
        status: "blocked",
        reason: blocked ?? wrongState,
      } as const;
    const delivery = registerWaitingAttempt(
      store,
      workspaceId,
      item,
      origin,
      revalidate,
      { expected: launchGeneration },
    );
    if (delivery.status === "queued")
      return { status: "queued", ...item } as const;
    if (delivery.status === "taken")
      return publicationAttempted
        ? ({
            status: "unconfirmed",
            reason: "queue_unconfirmed",
            ...item,
          } as const)
        : ({ status: "blocked", reason: wrongState } as const);
    return {
      status: "unconfirmed",
      reason:
        delivery.status === "queue_contended"
          ? "queue_unconfirmed"
          : delivery.status,
      ...item,
      ...(delivery.reference ? { reference: delivery.reference } : {}),
    } as const;
  } catch {
    if (unreleased)
      return {
        status: "unconfirmed",
        reason: "lock_unconfirmed",
        reference: unreleased,
        ...item,
      } as const;
    return publicationAttempted
      ? ({
          status: "unconfirmed",
          reason: "publication_unconfirmed",
          ...item,
        } as const)
      : ({ status: "blocked", reason: "storage_unavailable" } as const);
  }
}

/** 所有済みObjectiveの調停だけを停止・再開する。実行中Attemptには触れない。 @trace ARCH-000008 */
export function setWorkObjectivePaused(
  root: string,
  expectation: ObjectiveCoordination,
  pause: boolean,
) {
  const result = updateWorkObjectivePause(
    root,
    expectation.objectiveId,
    pause,
    () => true,
    expectation,
  );
  return result.status === "saved"
    ? ({ status: result.status, state: result.state } as const)
    : result;
}

export type ObjectiveControlPublication = Readonly<{
  workspaceId: string;
  first: QueueItem;
  state: "paused" | "running" | "ended";
  generation: string;
  outerWorkspaceLocks?: true;
}>;

/** 調停の状態だけを現在認可の短期ロック内で切り替える。 @trace ARCH-000008 */
export function updateWorkObjectivePause(
  root: string,
  objectiveId: string,
  pause: boolean,
  revalidate: () => boolean,
  expected?: ObjectiveCoordination,
) {
  if (
    !usableRecordId(objectiveId) ||
    (expected &&
      (expected.objectiveId !== objectiveId ||
        !isWorkspaceId(expected.workspaceId) ||
        !usableRecordId(expected.first.taskId) ||
        !isResourceId(expected.first.attemptId)))
  )
    return { status: "blocked", reason: "invalid_input" } as const;
  let publication: ObjectiveControlPublication | undefined;
  let unreleased: LockReference | undefined;
  try {
    const store = observeWorkRecords(root);
    if (!store.check() || !revalidate())
      return { status: "blocked", reason: "not_authorized" } as const;
    const acquired = acquireWork(store, objectiveId, objectiveId);
    if (acquired.status !== "acquired")
      return isWorkLockContention(acquired)
        ? ({ status: "blocked", reason: "work_contended" } as const)
        : ({
            status: "unconfirmed",
            reason: "lock_unconfirmed",
            reference: acquired.reference,
          } as const);
    const { lock } = acquired;
    const state = pause ? "paused" : "running";
    let coordination: ObjectiveCoordination | undefined;
    let missing = false;
    let reviewWaiting = false;
    let released = false;
    try {
      const check = () => revalidate() && store.check() && lock.assertLive();
      const file = store.objectiveFile(objectiveId);
      if (!check() || !absent(`${file}.pending`))
        throw new Error("objective_pause_unconfirmed");
      if (absent(file)) missing = true;
      else {
        const { objective, bytes } = loadObjective(file, objectiveId);
        if (
          (objective.state === "running" || objective.state === "paused") &&
          (!expected ||
            (objective.workspaceId === expected.workspaceId &&
              sameWorkItem(objective.first, expected.first)))
        ) {
          coordination = {
            objectiveId,
            workspaceId: objective.workspaceId,
            first: objective.first,
          };
          const latest = observeWorkCoordinationProgress(store, objective)
            .latest.attempt;
          if (
            (latest.reviewResume && !latest.reviewResume.ready) ||
            (!pause && objective.state === "paused" && latest.reviewWait)
          ) {
            reviewWaiting = true;
          } else if (objective.state !== state) {
            publication = {
              workspaceId: objective.workspaceId,
              first: objective.first,
              state,
              generation: lock.reference.generation,
            };
            publish(file, bytes, { ...objective, state }, check);
          }
        }
      }
    } finally {
      released = finishWorkLock(lock).status === "released";
      if (!released) unreleased = lock.reference;
    }
    if (!released)
      return {
        status: "unconfirmed",
        reason: "lock_unconfirmed",
        reference: lock.reference,
        publication,
      } as const;
    if (!revalidate())
      return publication
        ? ({
            status: "unconfirmed",
            reason: "publication_unconfirmed",
            publication,
          } as const)
        : ({ status: "blocked", reason: "not_authorized" } as const);
    if (!store.check())
      return publication
        ? ({
            status: "unconfirmed",
            reason: "publication_unconfirmed",
            publication,
          } as const)
        : ({ status: "blocked", reason: "storage_unavailable" } as const);
    if (missing)
      return { status: "blocked", reason: "objective_missing" } as const;
    if (reviewWaiting)
      return { status: "blocked", reason: "attempt_not_retryable" } as const;
    return coordination
      ? ({ status: "saved", state, coordination, publication } as const)
      : ({ status: "blocked", reason: "objective_not_owner" } as const);
  } catch {
    if (unreleased)
      return {
        status: "unconfirmed",
        reason: "lock_unconfirmed",
        reference: unreleased,
        publication,
      } as const;
    return publication
      ? ({
          status: "unconfirmed",
          reason: "publication_unconfirmed",
          publication,
        } as const)
      : ({ status: "blocked", reason: "storage_unavailable" } as const);
  }
}
