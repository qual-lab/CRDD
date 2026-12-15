/**
 * 試行の終端と中断確定を、元の実行枠と起動世代へ結び付ける。
 * @responsibility 履歴に頼らずTaskの元Attemptを更新し、確認済みの実行枠だけを解放する。
 * @trace ARCH-000008
 * @boundary 内部の実行先観測結果を受ける。外部の停止やcleanupを自身では観測しない。
 */

import { randomUUID } from "node:crypto";
import type { Lock, LockReference } from "@qual-lab/crdd-lock";
import path from "node:path";
import { observeWorkCoordinationProgress } from "../objective/coordination.ts";
import { loadObjective, withoutPauseReason } from "../objective/record.ts";
import {
  matchesWorkDockerRecoverySequence,
  readWorkDockerCleanupEvidence,
  readWorkDockerTerminal,
  readWorkHostCleanupEvidence,
  type WorkHostRecoveryProof,
} from "../recovery/docker-home.ts";
import { loadHostRecord } from "../recovery/host-record.ts";
import {
  readWorkInterruptionCompletion,
  recordInterruptedTechnicalCompletion,
  recordTechnicalCompletion,
} from "../recovery/technical-retention.ts";
import {
  captureWorkWriteRecovery,
  type ObservedWorkWriteRecovery,
  type WorkWriteRecoverySource,
} from "../recovery/work-write.ts";
import {
  absent,
  encodeRecord,
  publish,
  readWorkRecordWithIdentity,
  trackWorkPublication,
} from "../store/codec.ts";
import { executionStorageRoot } from "../store/layout.ts";
import {
  acquireWorkOwnerLock,
  acquireWorkScopeLock,
  finishWorkLock,
  isWorkLockContention,
  observeWorkDispatchGeneration,
  observeWorkRecoveryRepository,
  withWorkScope,
  workOwnerLockName,
} from "../store/lock.ts";
import {
  blocked,
  busy,
  done,
  type Outcome,
  type Retained,
  type Unconfirmed,
  unconfirmed,
} from "../store/outcome.ts";
import { findHostRecordFile } from "../store/recovery-record-name.ts";
import { loadTask } from "../task/record.ts";
import { observeWorkStore } from "../workspace/crud.ts";
import {
  findQueueItemMatch,
  type QueueItem,
  sameWorkItem,
  type WorkProcessIdentity,
  type WorkProcessObservation,
} from "../workspace/identity.ts";
import { readQueue } from "../workspace/queue.ts";
import {
  classifyWorkProcess,
  findSavedWorkLaunch,
  settleRecoveredWorkAttempt,
  settleWorkAttempt,
} from "./transition.ts";
import type {
  WorkAttemptOutcome,
  WorkAttemptReview,
  WorkExecutorFailure,
  WorkReviewDetails,
  WorkReviewWait,
} from "./types.ts";
import {
  captureWorkAttemptReview,
  captureWorkExecutorFailure,
  captureWorkReviewDetails,
  captureWorkReviewWait,
  isWorkFailureReason,
} from "./validation.ts";

type Store = ReturnType<typeof observeWorkStore>;

/**
 * 回復で同じ試行の終端を確定した後に、上位が付随記録（AI履歴のGroupの終了など）を閉じるための通知。
 * 終端の保存と公開の確認が済んだ後に一度だけ呼ぶ。通知の失敗は回復の結果を変えない。
 */
export type WorkRecoverySettledNotice = (
  settled: Readonly<{
    taskId: string;
    attemptId: string;
    outcome: WorkAttemptOutcome;
  }>,
) => void;

/** 終端と清掃が保存済みの元Attemptだけを確定する。Docker要求や新しい起動は行わない。 @trace ARCH-000008 */
export function settleWorkDockerRecovery(
  access: unknown,
  recoveryId: string,
  mayWrite: () => boolean,
  onSettled?: WorkRecoverySettledNotice,
) {
  let terminal: ReturnType<typeof readWorkDockerTerminal>;
  try {
    terminal = readWorkDockerTerminal(access, recoveryId);
  } catch {
    return workDockerOutcomeUnavailable;
  }
  if (terminal.status === "confirmed") {
    const { repository, attempt, operationId, checkTerminal } = terminal;
    terminal = {
      ...terminal,
      checkTerminal: () =>
        matchesWorkDockerRecoverySequence(
          repository,
          attempt,
          operationId,
          recoveryId,
          "settle",
        ) && checkTerminal(),
    };
  }
  return toPublicRecoverySettlement(
    settleObservedWorkAttempt(terminal, mayWrite, onSettled),
  );
}

const workDockerOutcomeUnavailable: Readonly<{
  status: "blocked";
  reason: "work_docker_terminal_unconfirmed";
  workRecoveryId?: string;
}> = {
  status: "blocked",
  reason: "work_docker_terminal_unconfirmed",
};

const workInterruptionPublicationUnavailable = {
  status: "blocked",
  reason: "work_interruption_publication_unconfirmed",
} as const;

type RecoverySettlement = Outcome<
  "recovered" | "not_work_storage",
  "work_docker_dispatch_active" | "work_docker_task_contended",
  | "work_docker_terminal_unconfirmed"
  | "work_docker_stage_is_not_attempt_outcome",
  Unconfirmed<"work_docker_terminal_unconfirmed", null>
>;

type PublicRecoverySettlement =
  | typeof workDockerOutcomeUnavailable
  | Readonly<{
      status: "blocked";
      reason:
        | "work_docker_dispatch_active"
        | "work_docker_task_contended"
        | "work_docker_stage_is_not_attempt_outcome";
    }>
  | Readonly<{ status: "recovered" }>
  | Readonly<{ status: "not_work_storage" }>;

function toPublicRecoverySettlement(
  result: RecoverySettlement,
): PublicRecoverySettlement {
  switch (result.status) {
    case "done":
      return result.value === "recovered"
        ? { status: "recovered" }
        : { status: "not_work_storage" };
    case "busy":
      return { status: "blocked", reason: result.reason };
    case "blocked":
      return result.reason === "work_docker_terminal_unconfirmed"
        ? workDockerOutcomeUnavailable
        : { status: "blocked", reason: result.reason };
    case "unconfirmed":
      return result.retained.recoveryId
        ? {
            ...workDockerOutcomeUnavailable,
            workRecoveryId: result.retained.recoveryId,
          }
        : workDockerOutcomeUnavailable;
  }
}

type ObservedWorkInterruption = Extract<
  | ReturnType<typeof readWorkDockerCleanupEvidence>
  | ReturnType<typeof readWorkHostCleanupEvidence>,
  { status: "confirmed" }
> &
  Readonly<{ scope: "interruption"; recoveryId: string }> &
  (
    | Readonly<{ publicationOnly: true; completionGeneration: string }>
    | Readonly<{ publicationOnly?: never; process: WorkProcessIdentity }>
  );

/** 閉じた技術記録と終了証跡だけを読み、同じTask終端の途中版へ再入場する。 */
function readInterruptedWorkPublication(access: unknown, recoveryId: string) {
  const unavailable = { status: "unavailable" } as const;
  const unconfirmed = { status: "publication_unconfirmed" } as const;
  const repository = observeWorkRecoveryRepository(access);
  if (!repository?.revalidate()) return unavailable;
  const { repositoryBinding, repositoryRoot } = repository;
  const root = executionStorageRoot(repositoryRoot);
  const directory = path.join(root, "recovery");
  const docker = recoveryId.startsWith("docker-task.")
    ? readWorkDockerTerminal(
        access,
        recoveryId,
        "retirement_after_interruption",
      )
    : undefined;
  const operationId = docker
    ? docker.status === "confirmed" && docker.operationId
    : /^host-operation\.(OP-[0-9]{6,39})$/u.exec(recoveryId)?.[1];
  if (!operationId) return unavailable;
  const hostId = `host-operation.${operationId}`;
  const hostFile = findHostRecordFile(directory, hostId);
  if (!hostFile) return unavailable;
  const host = loadHostRecord(hostFile, repositoryBinding, hostId);
  const attempt = host?.attempt;
  if (!attempt) return unavailable;
  const store = observeWorkStore(repositoryRoot, attempt.workspaceId);
  if (store.binding !== repositoryBinding || !store.check()) return unavailable;
  const file = store.taskFile(attempt.taskId);
  const { task, bytes } = loadTask(file, attempt.taskId, store);
  const saved = findSavedWorkLaunch(task.attempts, attempt);
  const stages = saved?.launchDockerStages;
  const completion = readWorkInterruptionCompletion(
    repositoryRoot,
    repositoryBinding,
    attempt,
    operationId,
  );
  if (!saved?.launchOwner || completion.status === "missing")
    return unavailable;
  if (
    saved.launchHostOperation !== operationId ||
    !stages ||
    completion.status !== "identified" ||
    completion.interruption.recoveryId !== recoveryId ||
    (saved.interruption &&
      saved.interruption.generation !== completion.interruption.generation) ||
    (docker && stages.at(-1) !== recoveryId)
  )
    return unconfirmed;
  const candidate = encodeRecord({
    ...task,
    attempts: task.attempts.map((item) =>
      item === saved
        ? settleRecoveredWorkAttempt(
            {
              ...saved,
              interruption: {
                generation: completion.interruption.generation,
                phase: "recovering",
              },
            },
            "interrupted",
          )
        : item,
    ),
  });
  const pending = `${file}.pending`;
  const checkTerminal = () => {
    const current = loadTask(file, attempt.taskId, store).bytes;
    const isCurrent = () => store.check() && repository.revalidate();
    return (
      (current.equals(bytes) || current.equals(candidate)) &&
      (recordInterruptedTechnicalCompletion(
        repositoryRoot,
        repositoryBinding,
        attempt,
        operationId,
        stages,
        completion.interruption,
        isCurrent,
        "observe",
      ) ||
        (completion.staged &&
          absent(pending) &&
          recordInterruptedTechnicalCompletion(
            repositoryRoot,
            repositoryBinding,
            attempt,
            operationId,
            stages,
            completion.interruption,
            isCurrent,
            "observe_pending",
          )))
    );
  };
  try {
    if (
      (!absent(pending) &&
        !readWorkRecordWithIdentity(pending).bytes.equals(candidate)) ||
      !checkTerminal()
    )
      return unconfirmed;
    return {
      status: "confirmed",
      repository,
      attempt,
      operationId,
      checkTerminal,
      completionGeneration: completion.interruption.generation,
    } as const;
  } catch {
    // 確定済み証跡を読めた後のI/O異常を、初回の技術回復に振り分けない。
    return unconfirmed;
  }
}

/** 技術終了かつ元の実行が中断済みと観測した同じ試行だけを終端する。 @trace ARCH-000008 */
export async function settleInterruptedWorkAttemptRecovery(
  access: unknown,
  recoveryId: string,
  {
    mayWrite,
    observeProcess,
    observeHostAbsence,
    hostRecovery,
    publicationOnly,
    onSettled,
  }: Readonly<{
    mayWrite: () => boolean;
    observeProcess: (pid: number) => Promise<WorkProcessObservation | null>;
    observeHostAbsence: (operationId: string) => string | null;
    hostRecovery?: WorkHostRecoveryProof;
    publicationOnly?: true;
    onSettled?: WorkRecoverySettledNotice;
  }>,
) {
  let unavailable = workDockerOutcomeUnavailable as
    | typeof workDockerOutcomeUnavailable
    | typeof workInterruptionPublicationUnavailable;
  try {
    if (!mayWrite()) return unavailable;
    const observed = publicationOnly
      ? readInterruptedWorkPublication(access, recoveryId)
      : recoveryId.startsWith("host-operation.")
        ? readWorkHostCleanupEvidence(access, recoveryId, hostRecovery)
        : readWorkDockerCleanupEvidence(access, recoveryId);
    if (observed.status === "publication_unconfirmed")
      return workInterruptionPublicationUnavailable;
    if (observed.status !== "confirmed")
      return observed.status === "unconfirmed" ? observed : unavailable;
    // 確定済み証跡からの再入場では、観測不能でも技術処置の新規発行へ戻さない。
    if (publicationOnly) unavailable = workInterruptionPublicationUnavailable;
    const { repository, attempt } = observed;
    const store = observeWorkStore(
      repository.repositoryRoot,
      attempt.workspaceId,
    );
    if (store.binding !== repository.repositoryBinding || !store.check())
      return unavailable;
    const file = store.taskFile(attempt.taskId);
    const value = findSavedWorkLaunch(
      loadTask(file, attempt.taskId, store).task.attempts,
      attempt,
    );
    const expected = value?.launchProcess;
    const proof =
      "completionGeneration" in observed &&
      typeof observed.completionGeneration === "string"
        ? {
            publicationOnly: true as const,
            completionGeneration: observed.completionGeneration,
          }
        : expected && { process: expected };
    if (
      !value ||
      !proof ||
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
    // 停止下の新規回復では元起動の消失を確認する。終了証跡で閉じた処置は再発行しない。
    if (
      !publicationOnly &&
      (!expected ||
        classifyWorkProcess(expected, await observeProcess(expected.pid)) !==
          "interrupted")
    )
      return unavailable;
    const settled = toPublicRecoverySettlement(
      settleObservedWorkAttempt(
        {
          ...observed,
          scope: "interruption",
          recoveryId,
          ...proof,
          checkTerminal: () =>
            observed.checkTerminal() &&
            observeHostAbsence(observed.operationId) === hostBoundary,
        },
        mayWrite,
        onSettled,
      ),
    );
    return publicationOnly &&
      settled.status === "blocked" &&
      !("workRecoveryId" in settled && settled.workRecoveryId)
      ? workInterruptionPublicationUnavailable
      : settled;
  } catch {
    return unavailable;
  }
}

function settleObservedWorkAttempt(
  terminal:
    | ReturnType<typeof readWorkDockerTerminal>
    | ObservedWorkInterruption,
  mayWrite: () => boolean,
  onSettled?: WorkRecoverySettledNotice,
): RecoverySettlement {
  const unavailable = blocked("work_docker_terminal_unconfirmed");
  let result: RecoverySettlement = unavailable;
  let dispatch: Lock | undefined;
  let owner: Lock | undefined;
  let preserve: ReturnType<typeof captureWorkWriteRecovery> = null;
  let confirmPublication: (() => boolean) | undefined;
  let mayDiscloseRecovery: (() => boolean) | undefined;
  let completed: (() => void) | undefined;
  let settledAttempt: Parameters<WorkRecoverySettledNotice>[0] | undefined;
  let recoverySource: WorkWriteRecoverySource | undefined;
  let item: Readonly<QueueItem & { workspaceId: string }> | undefined;
  let workRecovery: ObservedWorkWriteRecovery | undefined;
  const uncertain: LockReference[] = [];
  const publication = trackWorkPublication();
  const retain = (record?: ObservedWorkWriteRecovery) =>
    unconfirmed(
      "work_docker_terminal_unconfirmed",
      {
        locks: [...uncertain],
        ...(item && { item }),
        publication: publication.state,
      },
      null,
      record,
    );
  try {
    if (terminal.status === "not_work_storage") return done("not_work_storage");
    if (terminal.status !== "confirmed" || !mayWrite()) return unavailable;
    // 段階の資源が回収済みでも、後続段階や試行全体の結論は確認できない。
    if (terminal.scope === "stage")
      return terminal.repository.revalidate() &&
        terminal.checkTerminal() &&
        terminal.repository.revalidate()
        ? blocked("work_docker_stage_is_not_attempt_outcome")
        : unavailable;
    const { repository, attempt, checkTerminal } = terminal;
    const { taskId, attemptId, workspaceId } = attempt;
    item = { taskId, attemptId, workspaceId };
    recoverySource = { kind: "attempt", ...item };
    const store = observeWorkStore(repository.repositoryRoot, workspaceId);
    const current = () => store.check() && repository.revalidate();
    const interruption = terminal.scope === "interruption";
    const outcome = interruption ? "interrupted" : terminal.outcome;
    const currentEvidence = () =>
      checkTerminal() && repository.revalidate() && mayWrite();
    confirmPublication = interruption
      ? () => current() && currentEvidence()
      : current;
    mayDiscloseRecovery = () => current() && mayWrite();
    if (store.binding !== repository.repositoryBinding || !current())
      return unavailable;
    preserve = captureWorkWriteRecovery(repository, undefined, store.check);
    if (!preserve) return unavailable;
    // 証跡があれば技術処置やこの回復用の実行枠はもう発行しない。
    if (!interruption || !terminal.publicationOnly) {
      const scope = acquireWorkScopeLock(store, "dispatch", workspaceId);
      if (scope.status !== "acquired") {
        if (isWorkLockContention(scope))
          return busy("work_docker_dispatch_active");
        if (scope.cleanupConfirmed && scope.descriptorClosed)
          return unavailable;
        if (scope.reference) uncertain.push(scope.reference);
        throw new Error("work_recovery_dispatch_unconfirmed");
      }
      dispatch = scope.lock;
    }
    if (!current() || !mayWrite())
      throw new Error("work_recovery_current_unconfirmed");
    const file = store.taskFile(taskId);
    const membership = loadTask(file, taskId, store).task.objectiveId;
    const acquired = acquireWorkOwnerLock(store, taskId, membership);
    if (acquired.status !== "acquired") {
      if (isWorkLockContention(acquired))
        result = busy("work_docker_task_contended");
      else if (!acquired.cleanupConfirmed || !acquired.descriptorClosed) {
        if (acquired.reference) uncertain.push(acquired.reference);
        result = retain();
      }
    } else {
      owner = acquired.lock;
      const check = () =>
        current() &&
        (!dispatch || dispatch.assertLive()) &&
        acquired.lock.assertLive();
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
        store,
        interruption
          ? (identity) => {
              currentIdentity = identity;
            }
          : undefined,
      );
      const saved = findSavedWorkLaunch(task.attempts, attempt);
      if (
        task.objectiveId !== membership ||
        !saved ||
        (saved.interruption !== undefined && !interruption) ||
        (interruption &&
          !terminal.publicationOnly &&
          classifyWorkProcess(terminal.process, saved.launchProcess ?? null) !==
            "alive")
      )
        throw new Error("work_recovery_attempt_mismatch");
      if (!checkTerminal()) throw new Error("work_recovery_evidence_changed");
      if (
        saved.state === "dispatching" ||
        (interruption && saved.interruption?.phase === "release_ready")
      ) {
        if (
          !absent(`${store.queueFile}.pending`) ||
          findQueueItemMatch(readQueue(store.queueFile).queue, attempt)
            .status !== "missing"
        )
          throw new Error("work_recovery_queue_unconfirmed");
        const operationId = terminal.operationId;
        let completedInterruption:
          | { generation: string; recoveryId: string }
          | undefined;
        let needsDispatchAbsenceForMarker = false;
        if (interruption && saved.launchOwner) {
          const marker = readWorkInterruptionCompletion(
            repository.repositoryRoot,
            store.binding,
            attempt,
            operationId,
          );
          if (
            marker.status === "unconfirmed" ||
            (marker.status === "identified" &&
              (marker.interruption.recoveryId !== terminal.recoveryId ||
                (saved.interruption &&
                  marker.interruption.generation !==
                    saved.interruption.generation))) ||
            (terminal.publicationOnly &&
              (marker.status !== "identified" ||
                marker.interruption.generation !==
                  terminal.completionGeneration))
          )
            throw new Error("work_recovery_completion_unconfirmed");
          completedInterruption = {
            generation:
              saved.interruption?.generation ??
              (marker.status === "identified"
                ? marker.interruption.generation
                : randomUUID()),
            recoveryId: terminal.recoveryId,
          };
          needsDispatchAbsenceForMarker =
            marker.status !== "identified" || marker.staged;
        }
        const next = settleRecoveredWorkAttempt(
          completedInterruption && !saved.interruption
            ? {
                ...saved,
                interruption: {
                  generation: completedInterruption.generation,
                  phase: "recovering",
                },
              }
            : saved,
          outcome,
        );
        const candidate = {
          ...task,
          attempts: task.attempts.map((item) => (item === saved ? next : item)),
        };
        const staged =
          interruption && !absent(pending)
            ? readWorkRecordWithIdentity(pending)
            : null;
        const originalDispatch = saved.launchDispatch && {
          ...saved.launchDispatch,
          generation: attempt.launchGeneration,
        };
        let releasedDispatchGeneration: string | undefined;
        const confirmsDispatchRelease = (mustBeAbsent = false) => {
          if (!originalDispatch) return false;
          const { observation } = observeWorkDispatchGeneration(
            store,
            workspaceId,
            originalDispatch,
          );
          return (
            observation.status === "missing" ||
            (!mustBeAbsent &&
              observation.status === "present" &&
              observation.generation !== attempt.launchGeneration &&
              observation.generation !== releasedDispatchGeneration)
          );
        };
        const verify = interruption
          ? () =>
              check() &&
              currentEvidence() &&
              (!completedInterruption || confirmsDispatchRelease())
          : check;
        if (interruption && completedInterruption) {
          if (
            !originalDispatch ||
            saved.launchHostOperation !== terminal.operationId ||
            !saved.launchDockerStages ||
            (staged !== null &&
              !staged.bytes.equals(encodeRecord(candidate))) ||
            !verify()
          )
            throw new Error("work_recovery_completion_unconfirmed");
          if (dispatch) {
            // 元の枠が無くても、この回復自身の枠を解放するまでは証跡を出さない。
            releasedDispatchGeneration = dispatch.reference.generation;
            const released = finishWorkLock(dispatch);
            dispatch = undefined;
            if (released.status !== "released") {
              uncertain.push(released.reference);
              throw new Error("work_recovery_dispatch_unconfirmed");
            }
          }
          if (
            !recordInterruptedTechnicalCompletion(
              repository.repositoryRoot,
              store.binding,
              attempt,
              terminal.operationId,
              saved.launchDockerStages,
              completedInterruption,
              () =>
                verify() &&
                confirmsDispatchRelease(needsDispatchAbsenceForMarker),
              "resume",
            )
          )
            throw new Error("work_recovery_completion_unconfirmed");
        }
        if (staged) {
          if (currentIdentity === undefined)
            throw new Error("work_recovery_current_unconfirmed");
          publication.finish(file, bytes, candidate, verify, {
            observed: {
              before: currentIdentity,
              pending: staged.identity,
            },
          });
        } else publication.write(file, bytes, candidate, verify);
      } else if (
        saved.state !== "terminal" ||
        saved.outcome !== outcome ||
        !absent(`${file}.pending`)
      )
        throw new Error("work_recovery_outcome_mismatch");
      result = done("recovered");
      settledAttempt = { taskId, attemptId, outcome };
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
    result = retain();
  } finally {
    const saveRecovery = () =>
      preserve?.(retain().retained, recoverySource, "confirmed");
    if (dispatch) {
      const released = finishWorkLock(dispatch);
      if (released.status !== "released") uncertain.push(released.reference);
    }
    // 回復で取り直した実行枠は元の試行世代と異なる。対象ロックで削除を止めたまま、
    // 実行枠の解放と、解放不明時の元の回復記録を先に確定する。
    workRecovery = owner && uncertain.length > 0 ? saveRecovery() : undefined;
    if (owner) {
      const released = finishWorkLock(
        owner,
        uncertain.length > 0 && !workRecovery ? "retain" : "release",
      );
      if (released.status !== "released") {
        uncertain.push(released.reference);
        // 先に保存した実行枠だけの参照を、両方の回復参照として返さない。
        workRecovery = undefined;
      }
    }
    if (uncertain.length > 0) {
      workRecovery ??= saveRecovery();
      result = retain();
    }
  }
  if (result.status === "done" || workRecovery) {
    try {
      if (!confirmPublication?.()) return retain();
      if (workRecovery?.isCurrent() && mayDiscloseRecovery?.())
        return retain(workRecovery);
    } catch {
      return retain();
    }
  }
  if (result.status === "done") {
    completed?.();
    if (settledAttempt)
      try {
        onSettled?.(settledAttempt);
      } catch {
        // 付随記録の失敗は、確定済みの回復の結果を変えない。
      }
  }
  return result;
}

export type WorkSettlementInput =
  | Readonly<{ cleanup: "unconfirmed" }>
  | Readonly<{
      cleanup: "confirmed";
      outcome: "paused" | "completed" | "failed" | "cancelled";
      review?: WorkAttemptReview;
      reviewDetails?: WorkReviewDetails;
      reviewRejected?: true;
      reviewWait?: WorkReviewWait;
      /** 起動前・起動直前に止まった理由。outcomeがfailedのときだけ保存する。 */
      failureReason?: string;
      /** 実行役が失敗を報告して止まった試行。outcomeがfailedのときだけ保存する。 */
      executorFailure?: WorkExecutorFailure;
    }>;

type WorkSettlementFailure = Unconfirmed<
  "work_settlement_unconfirmed",
  Readonly<{
    item: QueueItem;
    dispatchReference: LockReference;
    workReference?: LockReference;
    recovery?: ObservedWorkWriteRecovery;
  }>
>;

export type WorkSettlementOutcome = Outcome<
  Readonly<{
    state: "paused" | "terminal";
    item: QueueItem;
    decisionId?: string;
  }>,
  "work_contended",
  "stale_launch",
  WorkSettlementFailure
>;

/** 取出し時に取得した実行枠の終了処置だけを組み立てる。 @trace ARCH-000008 */
export function bindWorkSettlement(
  store: Store,
  workspaceId: string,
  item: QueueItem,
  lease: Lock,
  revalidate: () => boolean,
  preserveDispatchFailure: (
    retained: Retained,
  ) => ObservedWorkWriteRecovery | undefined,
) {
  let consumed = false;
  const reference = lease.reference;
  return (
    settlement: WorkSettlementInput,
    confirmCurrent: () => boolean = revalidate,
  ): WorkSettlementOutcome => {
    if (consumed) return blocked("stale_launch");
    const publication = trackWorkPublication();
    let dispatchReleased = false;
    const failure = (
      workReference?: LockReference,
      recovery?: ObservedWorkWriteRecovery,
    ): WorkSettlementFailure => {
      if (!consumed) finishWorkLock(lease, "retain");
      consumed = true;
      return unconfirmed(
        "work_settlement_unconfirmed",
        {
          locks: [
            ...(!dispatchReleased ? [reference] : []),
            ...(workReference ? [workReference] : []),
          ],
          item: { ...item, workspaceId },
          publication: publication.state,
        },
        {
          item,
          dispatchReference: reference,
          ...(workReference && { workReference }),
          ...(recovery && { recovery }),
        },
        recovery,
      );
    };
    let unreleased: LockReference | undefined;
    try {
      if (
        settlement.cleanup !== "confirmed" ||
        !confirmCurrent() ||
        !store.check() ||
        !lease.assertLive()
      )
        return failure();
      const outcome = settlement.outcome;
      if (
        outcome !== "paused" &&
        outcome !== "completed" &&
        outcome !== "failed" &&
        outcome !== "cancelled"
      )
        return failure();
      const review =
        settlement.review && captureWorkAttemptReview(settlement.review);
      const reviewWait =
        settlement.reviewWait && captureWorkReviewWait(settlement.reviewWait);
      const reviewDetails =
        settlement.reviewDetails &&
        captureWorkReviewDetails(settlement.reviewDetails);
      const executorFailure =
        settlement.executorFailure &&
        captureWorkExecutorFailure(settlement.executorFailure);
      if (
        (settlement.executorFailure !== undefined &&
          (!executorFailure ||
            outcome !== "failed" ||
            settlement.reviewDetails !== undefined ||
            settlement.reviewRejected !== undefined ||
            settlement.failureReason !== undefined)) ||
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
            (outcome === "completed" && review.decision !== "approved"))) ||
        (settlement.failureReason !== undefined &&
          (outcome !== "failed" ||
            !isWorkFailureReason(settlement.failureReason)))
      )
        return failure();
      const file = store.taskFile(item.taskId);
      const membership = loadTask(file, item.taskId, store).task.objectiveId;
      if (!confirmCurrent() || !store.check() || !lease.assertLive())
        return failure();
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
          const { task, bytes } = loadTask(file, item.taskId, store);
          const current = task.attempts.find((a) => a.id === item.attemptId);
          if (
            task.objectiveId !== membership ||
            current?.state !== "dispatching" ||
            current.workspaceId !== workspaceId ||
            current.dockerStartupPending ||
            current.launchGeneration !== reference.generation
          )
            throw new Error("work_launch_unconfirmed");
          let pauseCoordination: (() => void) | undefined;
          // Objectiveの先頭Taskが起動前に失敗した場合は、引渡しの前後を問わず開始前へ戻す。
          // 中断（interrupted）は資源の回収を確認するまで作業領域を保持するため対象外。
          if (
            outcome === "failed" &&
            settlement.failureReason !== undefined &&
            current.origin === "objective" &&
            membership
          ) {
            const objectiveFile = store.objectiveFile(membership);
            if (!absent(`${objectiveFile}.pending`))
              throw Error("work_settlement_objective_unconfirmed");
            const observed = loadObjective(objectiveFile, membership);
            const { objective } = observed;
            if (
              (objective.state === "running" || objective.state === "paused") &&
              objective.workspaceId === workspaceId &&
              sameWorkItem(objective.first, current.coordination) &&
              objective.first.taskId === item.taskId
            ) {
              const {
                workspaceId: _workspaceId,
                first: _first,
                state: _state,
                ...rest
              } = objective;
              pauseCoordination = () =>
                publish(
                  objectiveFile,
                  observed.bytes,
                  {
                    ...withoutPauseReason(rest),
                    state: "idle",
                    released: true,
                  },
                  check,
                );
            }
          }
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
          const settled = settleWorkAttempt(
            current,
            outcome === "paused"
              ? { outcome, ...(reviewWait && { reviewWait }) }
              : {
                  outcome,
                  ...(review && { review }),
                  ...(reviewDetails && { reviewDetails }),
                  ...(settlement.reviewRejected && { reviewRejected: true }),
                  ...(settlement.failureReason !== undefined && {
                    failureReason: settlement.failureReason,
                  }),
                  ...(executorFailure && { executorFailure }),
                },
          );
          publication.write(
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
          dispatchReleased = finishWorkLock(lease).status === "released";
          if (dispatchReleased) {
            try {
              if (confirmCurrent() && store.check()) return done(null);
            } catch {
              // 解放後に作業領域を観測できなければ、不明として元の試行を保全する。
            }
          }

          // 実行枠が消えた直後でも、回復記録かこの短期ロックが削除を止める。
          let recovery: ObservedWorkWriteRecovery | undefined;
          try {
            // 回復記録は、解放済みでも元の試行の実行枠を照合に使う。
            recovery = preserveDispatchFailure({
              locks: [reference],
              item: { ...item, workspaceId },
              publication: publication.state,
            });
          } finally {
            if (!recovery) retainOnExit();
          }
          return failure(undefined, recovery);
        },
      );
      if (scope.status === "busy") return busy("work_contended");
      if (scope.status === "blocked") return failure();
      if (scope.status === "unconfirmed") {
        if (scope.value === null) return failure(scope.retained.locks[0]);
        unreleased = scope.retained.locks[0];
      }
      if (
        scope.value.status === "returned" &&
        scope.value.value.status === "unconfirmed"
      )
        return unreleased ? failure(unreleased) : scope.value.value;
      if (scope.value.status === "threw" || unreleased)
        return failure(unreleased);
      if (!confirmCurrent() || !store.check()) return failure();
      return done({
        state,
        item,
        ...(reviewWait && { decisionId: reviewWait.decisionId }),
      });
    } catch {
      return failure(unreleased);
    }
  };
}
