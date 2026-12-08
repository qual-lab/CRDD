/**
 * 保存済み試行の起動・取消、共有実行の認可と中断の観測を扱う。
 * @packageDocumentation
 * @responsibility 元の主体と試行を起動・取消・中断観測・現在結果に結び付ける。
 * @trace ARCH-000012
 * @boundary TaskとWorkspaceの保存・排他はCoordinator／実行モデルが所有する。
 */

import {
  type FilesystemStoreRoot,
  onAccessStatePublication,
} from "@qual-lab/crdd-access-management";
import type {
  coordinateWorkspaceObjective,
  ObserveObjectiveAttempt,
  observeExecutionProcess,
  startWorkspaceWorkAttempt,
  WorkAttemptStartResult,
  WorkAttemptTarget,
} from "@qual-lab/crdd-coordinator";
import {
  classifyWorkProcess,
  type ObjectiveCoordination,
  readWorkAttemptState,
  sameWorkAttemptProcess,
  scanWorkAttemptProcesses,
  waitForWorkTimer,
  type WorkAttemptProcess,
  type WorkDecisionResume,
  type WorkObjectiveProgress,
} from "@qual-lab/crdd-execution-model";
import type { Repository } from "@qual-lab/crdd-version-control";
import {
  matchesSharedRepositoryTarget,
  openSharedExecutionAccess,
  type SharedAccessSession,
  type SharedExecutionAccess,
} from "../session/access.ts";
import { startWorkCycle, type WorkCycleOptions } from "./cycle.ts";
import {
  executeWorkAttemptOperation,
  isWorkAttemptRead,
  type WorkAttemptOperation,
} from "./attempt-operation.ts";
import { confirmLiveObjectiveActions } from "./objective.ts";
import {
  type WorkRequestScope,
  type ResolvedWorkAccess,
  resolveLocalWorkAccess,
} from "./work-access.ts";
import {
  observeDirectoryIdentity,
  readLocalGitPrincipal,
  type WorkObservationScope,
} from "./scope.ts";

type AttemptPair = Pick<WorkAttemptTarget, "taskId" | "attemptId">;

type ObjectiveRun = ObjectiveCoordination & {
  mode: "start" | "continue";
  observeAttempt?: ObserveObjectiveAttempt;
  requestedAttempt?: AttemptPair &
    Readonly<{ previousLaunchGeneration?: string; reviewDecisionId?: string }>;
};

type ResumedWorkspace = Pick<
  WorkDecisionResume,
  "workspaceId" | "previousLaunchGeneration" | "reviewDecisionId"
>;

/** 通信へ渡す試行・調停の結果。実行予約に使う内部の確認関数は含めない。 */
export type WorkAttemptResult =
  | Readonly<{
      status: "blocked";
      reason:
        | "invalid_input"
        | "storage_unavailable"
        | "lock_contended"
        | "workspace_busy"
        | "task_in_use"
        | "objective_missing"
        | "objective_in_use"
        | "dependencies_pending"
        | "graph_invalid"
        | "membership_changed";
    }>
  | Readonly<{
      status: "blocked";
      reason: "not_authorized" | "storage_unavailable";
    }>
  | Readonly<
      { status: "queued"; resumed?: true } & Readonly<{
        taskId: string;
        attemptId: string;
      }>
    >
  | {
      readonly status: "available";
      readonly value: WorkObjectiveProgress;
      readonly reason?: never;
    }
  | {
      readonly state?: never;
      readonly coordination?: never;
      readonly status: "blocked";
      readonly reason:
        | "attempt_not_retryable"
        | "invalid_input"
        | "not_authorized"
        | "objective_missing"
        | "objective_not_owner"
        | "storage_unavailable"
        | "work_contended";
    }
  | { readonly status: "missing" }
  | {
      readonly status: "blocked";
      readonly reason:
        | "workspace_busy"
        | "work_contended"
        | "lock_contended"
        | "invalid_input"
        | "storage_unavailable"
        | "objective_inactive"
        | "objective_paused"
        | "stale_completion"
        | "attempt_not_retryable"
        | "attempt_in_progress"
        | "task_unsuccessful"
        | "dependencies_pending";
      readonly taskId?: never;
      readonly attemptId?: never;
    }
  | {
      readonly status: "blocked";
      readonly reason:
        | "attempt_missing"
        | "attempt_not_cancellable"
        | "invalid_input"
        | "membership_changed"
        | "storage_unavailable"
        | "workspace_busy"
        | "work_contended";
    }
  | {
      readonly taskId: string;
      readonly attemptId: string;
      readonly status: "cancelled";
    }
  | {
      readonly status: "available";
      readonly value: {
        readonly review?: Readonly<{
          decision: "approved" | "changes_requested";
          findingCount: number;
          roundCount: number;
        }>;
        readonly reason?: "independent_review_not_approved";
        readonly taskId: string;
        readonly attemptId: string;
        readonly workspaceId: string;
        readonly state: "accepted" | "dispatching" | "paused" | "terminal";
        readonly outcome?: "completed" | "failed" | "cancelled" | "interrupted";
        readonly availableActions?: ("cancel" | "start")[];
      };
    }
  | { readonly status: "blocked"; readonly reason: "workspace_unavailable" }
  | { readonly status: "saved"; readonly state: "ended" }
  | { readonly status: "saved"; readonly state: "paused" }
  | { readonly status: "unconfirmed" }
  | {
      readonly taskId?: never;
      readonly attemptId?: never;
      readonly status: "blocked";
      readonly reason: "attempt_dispatch_unavailable";
    }
  | {
      readonly reason?: never;
      readonly status: "cancellation_requested";
      readonly taskId: string;
      readonly attemptId: string;
    }
  | {
      readonly reason?: never;
      readonly taskId?: never;
      readonly attemptId?: never;
      readonly status: "continuation_accepted";
    };

export type WorkAttemptOwner = AttemptPair &
  Readonly<{
    repositoryId: string;
    directory: string;
    principalId: string;
  }>;

type ObjectiveRunOwner = WorkAttemptOwner &
  Pick<ObjectiveCoordination, "objectiveId" | "workspaceId">;

type RunOwner = WorkAttemptOwner | ObjectiveRunOwner;

type OwnedWorkAttempt = (
  signal: AbortSignal,
  bindCancellation: (isCancellable: () => boolean) => void,
  ownerIsCurrent: () => boolean,
  observeAttempt: ObserveObjectiveAttempt,
  stopSettlement: AbortSignal,
) => Promise<void>;

export interface WorkAttemptRuns {
  run(owner: RunOwner, execute: OwnedWorkAttempt): Promise<void> | null;
  continueAfter(
    owner: RunOwner,
    execute: OwnedWorkAttempt,
  ): Promise<void> | null;
  capture(repositoryId: string, target: AttemptPair): object | null;
  canCancel(owner: WorkAttemptOwner): boolean;
  cancel(
    reference: object,
    owner: WorkAttemptOwner,
    revalidate: () => boolean,
  ): boolean;
  startMaintenance(
    readScope: WorkObservationScope,
    options: WorkMonitoringOptions,
  ): void;
  hasObservedInterruption(candidate: WorkAttemptProcess): boolean;
  close(): Promise<void>;
}

export type SharedExecutionWatch = Pick<
  SharedExecutionAccess,
  "observe" | "refresh" | "revocationSignal"
> &
  Readonly<{ accessRoot: FilesystemStoreRoot }>;

type WorkMonitoringOptions = WorkCycleOptions &
  Readonly<{ observe?: typeof observeExecutionProcess }>;

const denied = { status: "blocked", reason: "not_authorized" } as const;

const unconfirmed = { status: "unconfirmed" } as const;

/** 実行中の現在認可を再確認する間隔。 */
export const executionAccessCheckIntervalMs = 15_000;

/** 対話照会で最後の認可観測を使える上限。 */
export const executionAccessObservationLifetimeMs = 25_000;

/** 確定済みの対象と主体で、現プロセスの取消所有者を観測する。 @trace ARCH-000012 */
export function canCancelActiveAttempt(
  access: ResolvedWorkAccess,
  repositoryId: string,
  runs: WorkAttemptRuns | undefined,
  pair: AttemptPair,
) {
  return (
    runs?.canCancel({
      repositoryId,
      directory: access.root.directory,
      principalId: access.principalId,
      ...pair,
    }) === true
  );
}

/** 受付結果は応答の直前に、両入口で同じ現在認可を通して公開する。 @trace ARCH-000012 */
export async function prepareWorkAttemptReply(
  scope: WorkRequestScope,
  runs: WorkAttemptRuns | undefined,
  repositoryId: string,
  access: ResolvedWorkAccess,
  operation: WorkAttemptOperation,
  request: AbortSignal,
  activeReference?: object | null,
) {
  const read = isWorkAttemptRead(operation.kind);
  const authorize = read ? access.authorizeWorkRead : access.authorizeWorkWrite;
  const current = () => !request.aborted && authorize();
  const resume = { storageIsCurrent: undefined as (() => boolean) | undefined };
  const value = await executeServerWorkAttempt(
    scope,
    runs,
    repositoryId,
    access,
    operation,
    current,
    resume,
    activeReference,
  );
  return () => {
    if (request.aborted) return { kind: "cancelled" } as const;
    if (!authorize()) return { kind: "withheld" } as const;
    if (
      (value.status === "continuation_accepted" ||
        value.status === "unconfirmed") &&
      resume.storageIsCurrent?.() === false
    )
      return { kind: "result", value: unconfirmed } as const;
    if (read && value.status === "available") {
      if (!access.canOfferWorkActions())
        return { kind: "result", value: withWorkActions(value, []) } as const;
      const canCancel = (pair: AttemptPair) =>
        canCancelActiveAttempt(access, repositoryId, runs, pair);
      const attempt = value.value;
      if ("objectiveId" in attempt) {
        return {
          kind: "result",
          value: {
            status: "available",
            value: confirmLiveObjectiveActions(attempt, canCancel),
          },
        } as const;
      }
      if (
        attempt.state === "dispatching" &&
        !("executionObservation" in attempt) &&
        canCancel({ taskId: attempt.taskId, attemptId: attempt.attemptId })
      )
        return {
          kind: "result",
          value: withWorkActions(value, ["cancel"]),
        } as const;
    }
    return { kind: "result", value } as const;
  };
}

function withWorkActions<Result extends { value: object }>(
  result: Result,
  actions: readonly "cancel"[],
): Result {
  return { ...result, value: { ...result.value, availableActions: actions } };
}

async function executeServerWorkAttempt(
  scope: WorkRequestScope,
  runs: WorkAttemptRuns | undefined,
  repositoryId: string,
  access: ResolvedWorkAccess,
  operation: WorkAttemptOperation,
  current: () => boolean,
  resume: { storageIsCurrent: (() => boolean) | undefined },
  activeReference?: object | null,
): Promise<WorkAttemptResult> {
  if (!current()) return denied;
  if (
    (operation.kind === "admit" || operation.kind === "resumeObjective") &&
    !runs
  )
    return {
      status: "blocked",
      reason: "attempt_dispatch_unavailable",
    } as const;
  const owner = {
    repositoryId,
    directory: access.root.directory,
    principalId: access.principalId,
  };
  const originalDirectory = observeDirectoryIdentity(owner.directory);
  const sameDirectory = () =>
    originalDirectory !== null &&
    observeDirectoryIdentity(owner.directory) === originalDirectory;
  if (operation.kind === "cancel" && activeReference && runs) {
    const { taskId, attemptId } = operation;
    if (!runs.cancel(activeReference, { ...owner, taskId, attemptId }, current))
      return { status: "blocked", reason: "attempt_not_cancellable" } as const;
    return { status: "cancellation_requested", taskId, attemptId } as const;
  }
  const result = await executeWorkAttemptOperation(
    access,
    operation,
    isWorkAttemptRead(operation.kind),
    runs !== undefined,
    runs && ((pair) => runs.canCancel({ ...owner, ...pair })),
    current,
    runs && ((candidate) => runs.hasObservedInterruption(candidate)),
    (storageIsCurrent) => {
      resume.storageIsCurrent = storageIsCurrent;
    },
  );
  // 保存済みの継続はServerが所有する。予約は元の保存先に限り、実行は通信と独立に再認可する。
  const resumeIsCurrent = () => resume.storageIsCurrent?.() !== false;
  if (
    (result.status === "objective_continuation_saved" ||
      result.status === "unconfirmed") &&
    !resumeIsCurrent()
  )
    return unconfirmed;
  if (result.status === "objective_continuation_saved" && result.activeOnly)
    return { status: "continuation_accepted" } as const;
  const continuing = result.status === "objective_continuation_saved";
  const resumedAttempt = continuing ? result.requestedAttempt : undefined;
  const continuationReceipt = { status: "continuation_accepted" } as const;
  if ((result.status === "queued" || continuing) && runs && sameDirectory()) {
    const pair = continuing
      ? result.coordination.first
      : { taskId: result.taskId, attemptId: result.attemptId };
    const objective: ObjectiveRun | undefined = continuing
      ? {
          ...result.coordination,
          mode: "continue",
          ...(resumedAttempt && { requestedAttempt: resumedAttempt }),
        }
      : operation.kind === "admit" && operation.input.kind === "objective"
        ? {
            objectiveId: operation.input.objectiveId,
            workspaceId: operation.input.workspaceId,
            first: pair,
            mode: "start",
          }
        : undefined;
    if (continuing) {
      const placementIsCurrent = result.workspaceIsCurrent();
      if (!resumeIsCurrent()) return unconfirmed;
      if (!placementIsCurrent)
        return resumedAttempt ? continuationReceipt : unconfirmed;
    }
    const execution = scheduleSavedWorkAttempt(
      scope,
      runs,
      { ...owner, ...pair },
      access,
      () =>
        sameDirectory() &&
        (!continuing ||
          (result.workspaceIsCurrent() &&
            resume.storageIsCurrent?.() === true)),
      objective,
    );
    if (continuing)
      return resumeIsCurrent() && (execution || resumedAttempt)
        ? continuationReceipt
        : unconfirmed;
  }
  if (continuing)
    return resumeIsCurrent() && resumedAttempt
      ? continuationReceipt
      : unconfirmed;
  return result;
}

/** 判断が確定した元試行だけを、同じ対象の継続実行として予約する。 @trace ARCH-000012 */
export function scheduleSavedDecisionResume(
  scope: WorkRequestScope,
  runs: WorkAttemptRuns,
  owner: Omit<WorkAttemptOwner, "taskId" | "attemptId">,
  access: ResolvedWorkAccess,
  targetIsCurrent: () => boolean,
  receipt: WorkDecisionResume,
) {
  const { coordination, taskId, attemptId } = receipt;
  const target = { taskId, attemptId };
  const objective: ObjectiveRun | undefined = coordination && {
    ...coordination,
    mode: "continue",
    requestedAttempt: {
      ...target,
      previousLaunchGeneration: receipt.previousLaunchGeneration,
      ...(receipt.reviewDecisionId && {
        reviewDecisionId: receipt.reviewDecisionId,
      }),
    },
  };
  const pair = coordination?.first ?? target;
  return scheduleSavedWorkAttempt(
    scope,
    runs,
    { ...owner, ...pair },
    access,
    targetIsCurrent,
    objective,
    receipt,
  );
}

function scheduleSavedWorkAttempt(
  scope: WorkRequestScope,
  runs: WorkAttemptRuns,
  owner: WorkAttemptOwner,
  access: ResolvedWorkAccess,
  targetIsCurrent: () => boolean,
  objective?: ObjectiveRun,
  resumed?: ResumedWorkspace,
) {
  const { repositoryId, taskId, attemptId } = owner;
  const pair = { taskId, attemptId };
  // 受付後はServerが所有し、通信の終了は実行を取り消さない。
  const execute: OwnedWorkAttempt = (
    cancel,
    bind,
    ownerIsCurrent,
    observeAttempt,
    stopSettlement,
  ) => {
    const sameOwner = () => targetIsCurrent() && ownerIsCurrent();
    const coordinated = objective && { ...objective, observeAttempt };
    return scope.kind === "shared"
      ? runSharedWorkAttempt(
          scope.root,
          scope.session,
          repositoryId,
          pair,
          cancel,
          bind,
          access,
          sameOwner,
          coordinated,
          stopSettlement,
          resumed,
        )
      : runLocalWorkAttempt(
          scope.repository,
          repositoryId,
          pair,
          cancel,
          bind,
          access,
          sameOwner,
          coordinated,
          stopSettlement,
          resumed,
        );
  };
  const execution = objective
    ? objective.mode === "continue"
      ? runs.continueAfter(
          {
            ...owner,
            objectiveId: objective.objectiveId,
            workspaceId: objective.workspaceId,
          },
          execute,
        )
      : runs.run(
          {
            ...owner,
            objectiveId: objective.objectiveId,
            workspaceId: objective.workspaceId,
          },
          execute,
        )
    : resumed
      ? runs.continueAfter(owner, execute)
      : runs.run(owner, execute);
  void execution?.catch(() => {});
  return execution !== null;
}

/** 共有の実行対象を保存済み試行から解決する。新規登録は行わない。 @trace ARCH-000012 */
export async function runSharedWorkAttempt(
  root: FilesystemStoreRoot,
  session: SharedAccessSession,
  repositoryId: string,
  pair: AttemptPair,
  cancellation: AbortSignal,
  bindCancellation?: (isCancellable: () => boolean) => void,
  admitted?: ResolvedWorkAccess,
  ownerIsCurrent: () => boolean = () => true,
  objective?: ObjectiveRun,
  stopSettlement?: AbortSignal,
  resumed?: ResumedWorkspace,
): Promise<void> {
  const { taskId, attemptId } = pair;
  if (cancellation.aborted || !ownerIsCurrent()) return;
  let access: Awaited<ReturnType<typeof openSharedExecutionAccess>> = null;
  try {
    access = await openSharedExecutionAccess(
      root,
      session,
      repositoryId,
      { projectId: null, permission: "write" },
      cancellation,
      undefined,
      {
        captureOriginConfiguration: true,
        ...(admitted?.readAdmittedOrigin && {
          readAdmittedOrigin: admitted.readAdmittedOrigin,
        }),
      },
    );
    if (
      cancellation?.aborted ||
      !access?.authorizeRequest() ||
      !ownerIsCurrent()
    )
      return;
    if (
      admitted &&
      (admitted.principalId !== access.principalId ||
        admitted.root.directory !== access.ownerRoot ||
        !admitted.sharedTarget ||
        !matchesSharedRepositoryTarget(admitted.sharedTarget, access))
    )
      return;
    const attempt = readWorkAttemptState(
      {
        root: { directory: access.ownerRoot },
        principalId: access.principalId,
        revalidate: access.authorizeRequest,
      },
      taskId,
      attemptId,
    );
    if (
      attempt.status !== "available" ||
      (admitted &&
        objective?.mode !== "continue" &&
        attempt.value.state !== "accepted")
    )
      return;
    const {
      continueWorkspaceObjective,
      coordinateWorkspaceObjective,
      startWorkspaceWorkAttempt,
    } = await import("@qual-lab/crdd-coordinator");
    if (objective) {
      if (attempt.value.workspaceId !== objective.workspaceId) return;
      const { mode, observeAttempt, requestedAttempt, ...coordination } =
        objective;
      const confirmed = access;
      const watch = createSharedExecutionScope(
        {
          accessRoot: root,
          observe: confirmed.observe,
          refresh: confirmed.refresh,
          revocationSignal: confirmed.revocationSignal,
        },
        undefined,
        cancellation,
        () => {},
      );
      const current = () =>
        ownerIsCurrent() &&
        confirmed.authorizedAtAdmission() &&
        confirmed.observeCapturedTarget?.() === true &&
        watch.permissionIsCurrent();
      const authority = {
        root: { directory: confirmed.ownerRoot },
        principalId: confirmed.principalId,
        revalidate: current,
      };
      try {
        if (
          !watch.startWatching() ||
          (await watch.refresh()) !== "current" ||
          watch.signal.aborted ||
          !current()
        )
          return;
        if (mode === "continue")
          await continueWorkspaceObjective(
            authority,
            coordination,
            watch.signal,
            undefined,
            observeAttempt,
            requestedAttempt,
            stopSettlement,
          );
        else
          await waitForObjectiveStart(
            () =>
              coordinateWorkspaceObjective(
                authority,
                coordination,
                watch.signal,
                undefined,
                observeAttempt,
                stopSettlement,
              ),
            () => firstAttemptIsWaiting(authority, coordination),
            watch.signal,
          );
        return;
      } finally {
        await watch.close();
      }
    }
    await runAuthorizedSharedWorkAttempt(
      root,
      access,
      {
        taskId,
        attemptId,
        workspaceId: resumed?.workspaceId ?? attempt.value.workspaceId,
      },
      cancellation,
      (authority, target, signal, checks) =>
        startWorkspaceWorkAttempt(authority, target, signal, {
          ...checks,
          stopSettlement,
          previousLaunchGeneration: resumed?.previousLaunchGeneration,
          reviewDecisionId: resumed?.reviewDecisionId,
        }),
      bindCancellation,
      admitted &&
        (() => {
          if (!access?.authorizedAtAdmission() || !ownerIsCurrent())
            return false;
          const waiting = readWorkAttemptState(
            {
              root: { directory: access.ownerRoot },
              principalId: access.principalId,
              revalidate: () => access?.observe() === "current",
            },
            taskId,
            attemptId,
          );
          return (
            waiting.status === "available" &&
            waiting.value.state === "accepted" &&
            waiting.value.workspaceId === attempt.value.workspaceId
          );
        }),
      ownerIsCurrent,
    );
  } finally {
    access?.close?.();
  }
}

/** 単体の実行は同じ起動先・Manifest・Git本人に限定する。 @trace ARCH-000012 */
export async function runLocalWorkAttempt(
  repository: Repository,
  repositoryId: string,
  pair: AttemptPair,
  cancellation: AbortSignal,
  bindCancellation?: (isCancellable: () => boolean) => void,
  admitted?: ResolvedWorkAccess,
  ownerIsCurrent: () => boolean = () => true,
  objective?: ObjectiveRun,
  stopSettlement?: AbortSignal,
  resumed?: ResumedWorkspace,
): Promise<void> {
  const { taskId, attemptId } = pair;
  const signal = cancellation;
  if (signal.aborted) return;
  if (admitted && admitted.localTargetIsCurrent?.() !== true) return;
  const access = resolveLocalWorkAccess(repository, repositoryId);
  if (!access) return;
  if (
    admitted &&
    (admitted.principalId !== access.principalId ||
      admitted.root.directory !== access.root.directory ||
      admitted.projectId !== access.projectId)
  )
    return;
  // 取消は新しい起動を止める。開始済み試行の認可と回収には混ぜない。
  const current = () =>
    ownerIsCurrent() &&
    access.authorizeWorkWrite() &&
    (!admitted || admitted.localTargetIsCurrent?.() === true);
  const samePrincipal = () =>
    readLocalGitPrincipal(repository) === access.principalId;
  const authority = {
    root: access.root,
    principalId: access.principalId,
    revalidate: current,
  };
  const attempt = readWorkAttemptState(authority, taskId, attemptId);
  if (
    attempt.status !== "available" ||
    (admitted &&
      objective?.mode !== "continue" &&
      attempt.value.state !== "accepted")
  )
    return;
  const {
    continueWorkspaceObjective,
    coordinateWorkspaceObjective,
    startWorkspaceWorkAttempt,
  } = await import("@qual-lab/crdd-coordinator");
  if (signal.aborted || !current() || !samePrincipal()) return;
  if (objective) {
    if (attempt.value.workspaceId !== objective.workspaceId) return;
    const { mode, observeAttempt, requestedAttempt, ...coordination } =
      objective;
    if (mode === "continue")
      await continueWorkspaceObjective(
        authority,
        coordination,
        signal,
        samePrincipal,
        observeAttempt,
        requestedAttempt,
        stopSettlement,
      );
    else
      await waitForObjectiveStart(
        () =>
          coordinateWorkspaceObjective(
            authority,
            coordination,
            signal,
            samePrincipal,
            observeAttempt,
            stopSettlement,
          ),
        () => firstAttemptIsWaiting(authority, coordination),
        signal,
      );
    return;
  }
  const started = await takeWaitingWorkAttempt(
    (onStarted) =>
      samePrincipal()
        ? startWorkspaceWorkAttempt(
            authority,
            {
              taskId,
              attemptId,
              workspaceId: resumed?.workspaceId ?? attempt.value.workspaceId,
            },
            signal,
            {
              confirmPrincipal: samePrincipal,
              onStarted,
              stopSettlement,
              previousLaunchGeneration: resumed?.previousLaunchGeneration,
              reviewDecisionId: resumed?.reviewDecisionId,
            },
          )
        : denied,
    signal,
    admitted &&
      (() => {
        const waiting = readWorkAttemptState(authority, taskId, attemptId);
        return (
          waiting.status === "available" &&
          waiting.value.state === "accepted" &&
          waiting.value.workspaceId === attempt.value.workspaceId
        );
      }),
    (launched) => {
      bindCancellation?.(launched.isCancellable);
    },
  );
  if (started.status === "started") await started.completion;
}

function firstAttemptIsWaiting(
  authority: {
    root: { directory: string };
    principalId: string;
    revalidate: () => boolean;
  },
  { first, workspaceId }: ObjectiveCoordination,
) {
  const saved = readWorkAttemptState(authority, first.taskId, first.attemptId);
  return (
    saved.status === "available" &&
    saved.value.state === "accepted" &&
    saved.value.workspaceId === workspaceId
  );
}

function key(identity: string, { taskId, attemptId }: AttemptPair) {
  return JSON.stringify([identity, taskId, attemptId]);
}

/** 同じ実行の取消先を保持する。予約はディスクのQueueやWorkspace実行枠の代わりではない。 @trace ARCH-000012 */
export function createWorkAttemptRuns(): WorkAttemptRuns {
  const active = new Map<
    string,
    Readonly<{
      target: RunOwner;
      controller: AbortController;
      completion: Promise<void>;
    }>
  >();
  const cancellations = new Map<
    string,
    Readonly<{
      target: WorkAttemptOwner;
      reference: object;
      isCancellable: () => boolean;
      cancel: () => boolean;
    }>
  >();
  function matchCancellation(
    owner: WorkAttemptOwner,
    revalidate: () => boolean,
    reference?: object,
  ) {
    const { repositoryId, directory, principalId, taskId, attemptId } = owner;
    const identity = observeDirectoryIdentity(directory);
    if (!identity) return null;
    const id = key(identity, { taskId, attemptId });
    const run = cancellations.get(id);
    if (
      !run?.isCancellable() ||
      (reference !== undefined && run.reference !== reference) ||
      run.target.repositoryId !== repositoryId ||
      run.target.directory !== directory ||
      run.target.principalId !== principalId ||
      !revalidate() ||
      observeDirectoryIdentity(directory) !== identity ||
      cancellations.get(id) !== run ||
      !run.isCancellable()
    )
      return null;
    return run;
  }
  const continuations = new Map<string, Promise<void>>();
  const shutdown = new AbortController();
  let maintenance: ReturnType<typeof startWorkMonitoring> | undefined;
  let closing: Promise<void> | undefined;
  const runs: WorkAttemptRuns = {
    run(owner, execute) {
      const { directory } = owner;
      if (closing) return null;
      const identity = observeDirectoryIdentity(directory);
      if (!identity) return null;
      const target = { ...owner };
      const id = key(identity, target);
      if (active.has(id) || continuations.has(id)) return null;
      const controller = new AbortController();
      const ownerIsCurrent = () =>
        observeDirectoryIdentity(directory) === identity;
      let unbind: (() => void) | undefined;
      const bind = (
        pair: AttemptPair,
        check: () => boolean,
        cancel: () => boolean,
      ) => {
        const cancellationKey = key(identity, pair);
        if (
          controller.signal.aborted ||
          unbind ||
          cancellations.has(cancellationKey)
        )
          return undefined;
        const delivery = {
          target: { ...target, taskId: pair.taskId, attemptId: pair.attemptId },
          reference: Object.freeze({}),
          isCancellable: () => !controller.signal.aborted && check(),
          cancel,
        };
        const remove = () => {
          if (cancellations.get(cancellationKey) === delivery)
            cancellations.delete(cancellationKey);
          if (unbind === remove) unbind = undefined;
        };
        cancellations.set(cancellationKey, delivery);
        unbind = remove;
        return remove;
      };
      const bindCancellation = (check: () => boolean) => {
        bind(target, check, () => {
          controller.abort();
          return true;
        });
      };
      const observeAttempt: ObserveObjectiveAttempt = (
        attempt,
        check,
        cancel,
      ) =>
        "objectiveId" in target && attempt.workspaceId === target.workspaceId
          ? bind(attempt, check, cancel)
          : undefined;
      const completion = Promise.resolve()
        .then(() =>
          controller.signal.aborted || !ownerIsCurrent()
            ? undefined
            : execute(
                controller.signal,
                bindCancellation,
                ownerIsCurrent,
                observeAttempt,
                shutdown.signal,
              ),
        )
        .finally(() => {
          unbind?.();
          active.delete(id);
        });
      active.set(id, {
        target,
        controller,
        completion,
      });
      return completion;
    },
    continueAfter(input, execute) {
      if (closing) return null;
      const owner = { ...input };
      const identity = observeDirectoryIdentity(owner.directory);
      if (!identity) return null;
      const id = key(identity, owner);
      if (continuations.has(id)) return null;
      const previous = active.get(id);
      if (!previous) return runs.run(owner, execute);
      if (
        previous.target.repositoryId !== owner.repositoryId ||
        previous.target.directory !== owner.directory ||
        previous.target.principalId !== owner.principalId ||
        ("objectiveId" in previous.target
          ? !("objectiveId" in owner) ||
            previous.target.objectiveId !== owner.objectiveId ||
            previous.target.workspaceId !== owner.workspaceId
          : "objectiveId" in owner)
      )
        return null;
      // 前の世代の終了を待ってから登録する。応答の切断ではなくServer終了が予約を止める。
      const pending = previous.completion
        .catch(() => {})
        .then(() => {
          continuations.delete(id);
          if (closing || observeDirectoryIdentity(owner.directory) !== identity)
            return;
          return runs.run(owner, execute) ?? undefined;
        });
      continuations.set(id, pending);
      return pending;
    },
    /** 認可の待機に入る前に捕捉する内部参照。現在性も操作権も表さない。 */
    capture(
      repositoryId: string,
      { taskId, attemptId }: AttemptPair,
    ): object | null {
      for (const {
        reference,
        target,
        isCancellable,
      } of cancellations.values()) {
        if (
          isCancellable() &&
          target.repositoryId === repositoryId &&
          target.taskId === taskId &&
          target.attemptId === attemptId
        )
          return reference;
      }
      return null;
    },
    canCancel(owner) {
      return matchCancellation(owner, () => true) !== null;
    },
    cancel(
      reference: object,
      owner: WorkAttemptOwner,
      revalidate: () => boolean,
    ): boolean {
      return matchCancellation(owner, revalidate, reference)?.cancel() ?? false;
    },
    startMaintenance(readScope, options) {
      if (closing || maintenance) return;
      maintenance = startWorkMonitoring(readScope, options);
    },
    hasObservedInterruption(candidate) {
      return maintenance?.hasInterrupted(candidate) === true;
    },
    close(): Promise<void> {
      if (closing) return closing;
      const runs = [...active.values()];
      closing = Promise.allSettled([
        maintenance?.close(),
        ...runs.map(({ completion }) => completion),
        ...continuations.values(),
      ]).then(() => {});
      shutdown.abort();
      for (const run of runs) run.controller.abort();
      return closing;
    },
  };
  return runs;
}

async function waitForWorkAdmission<
  T extends { status: string; reason?: string },
>(
  execute: () => T | Promise<T>,
  signal: AbortSignal,
  stillWaiting: (() => boolean) | undefined,
  confirmAfterAttempt = false,
) {
  const denied = { status: "blocked", reason: "not_authorized" } as const;
  while (!signal.aborted && (stillWaiting?.() ?? true)) {
    const pending = execute();
    const result = pending instanceof Promise ? await pending : pending;
    if (
      !stillWaiting ||
      result.status !== "blocked" ||
      (result.reason !== "workspace_busy" &&
        result.reason !== "attempt_not_next" &&
        result.reason !== "objective_paused" &&
        result.reason !== "work_contended") ||
      (confirmAfterAttempt && !stillWaiting())
    )
      return result;
    try {
      await waitForWorkTimer(1_000, undefined, { signal });
    } catch {
      return denied;
    }
  }
  return denied;
}

/** 待機を示す結果だけを再確認する。未確定な起動・処置は再発行しない。 @trace ARCH-000012 */
export function takeWaitingWorkAttempt(
  start: (
    notifyStarted: (
      result: Extract<WorkAttemptStartResult, { status: "started" }>,
    ) => void,
  ) => WorkAttemptStartResult | Promise<WorkAttemptStartResult>,
  signal: AbortSignal,
  stillWaiting: (() => boolean) | undefined,
  onStarted: (
    result: Extract<WorkAttemptStartResult, { status: "started" }>,
  ) => void,
) {
  return waitForWorkAdmission(
    async () => {
      let notified = false;
      let notificationFailed = false;
      const notifyStarted: typeof onStarted = (result) => {
        if (notified) return;
        notified = true;
        try {
          onStarted(result);
        } catch {
          notificationFailed = true;
        }
      };
      const pending = start(notifyStarted);
      const result = pending instanceof Promise ? await pending : pending;
      if (result.status === "started") {
        notifyStarted(result);
        if (notificationFailed) {
          await result.completion;
          return { status: "unconfirmed" } as const;
        }
        return result;
      }
      return result;
    },
    signal,
    stillWaiting,
  );
}

/** 未引渡しの先頭だけを待ち直す。調停途中の不明や終端は開始に戻さない。 @trace ARCH-000012 */
export function waitForObjectiveStart(
  execute: () => ReturnType<typeof coordinateWorkspaceObjective>,
  stillWaiting: () => boolean,
  signal: AbortSignal,
) {
  // 調停が先頭を離れた場合は、待機へ戻さず元の結果を返す。
  return waitForWorkAdmission(execute, signal, stillWaiting, true);
}

/** 受付接続と許可済み実行を分け、元の本人・対象に結び付く監視だけを所有する。 @trace ARCH-000012 */
export function createSharedExecutionScope(
  watch: SharedExecutionWatch,
  request: AbortSignal | undefined,
  cancellation: AbortSignal | undefined,
  onRevoked: () => void,
) {
  const {
    accessRoot,
    observe,
    refresh: observePermission,
    revocationSignal,
  } = watch;
  const admission = request && new AbortController();
  const revoked = new AbortController();
  const stopped = new AbortController();
  const authorizationSignal = AbortSignal.any([revoked.signal, stopped.signal]);
  const signal = AbortSignal.any([
    ...(admission ? [admission.signal] : []),
    authorizationSignal,
    ...(cancellation ? [cancellation] : []),
  ]);
  const disconnect = () => admission?.abort();
  request?.addEventListener("abort", disconnect, { once: true });
  if (request?.aborted) disconnect();

  let unsubscribe: (() => void) | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let inFlight: ReturnType<SharedExecutionWatch["refresh"]> | undefined;
  let closing: Promise<void> | undefined;
  let lastObservation:
    | {
        status: Awaited<ReturnType<SharedExecutionWatch["refresh"]>>;
        at: number;
      }
    | undefined;
  const refresh = (observationSignal: AbortSignal) => {
    if (observationSignal.aborted)
      return Promise.resolve("unavailable" as const);
    if (inFlight) return inFlight;
    // 観測側を呼ぶ前に同じ待機を登録し、同期の終了通知でも取り残さない。
    const checking = Promise.resolve()
      .then(async () => {
        // 停止が予約と発行の間に来た場合は、元の観測を上書きしない。
        if (signal.aborted || observationSignal.aborted)
          return "unavailable" as const;
        try {
          const status = await observePermission(observationSignal);
          lastObservation = { status, at: Date.now() };
          return status;
        } catch (error) {
          lastObservation = undefined;
          throw error;
        }
      })
      .finally(() => {
        if (inFlight === checking) inFlight = undefined;
      });
    inFlight = checking;
    return checking;
  };
  const stopOnRevocation = (
    current: Awaited<ReturnType<SharedExecutionWatch["refresh"]>>,
  ) => {
    if (
      (current === "revoked" || current === "target_changed") &&
      !revoked.signal.aborted
    ) {
      onRevoked();
      revoked.abort();
    }
  };
  const detachRequest = () => request?.removeEventListener("abort", disconnect);
  return Object.freeze({
    signal,
    admissionSignal: admission?.signal,
    refresh: () => refresh(signal),
    permissionIsCurrent: () =>
      !authorizationSignal.aborted &&
      lastObservation?.status === "current" &&
      Date.now() - lastObservation.at < executionAccessObservationLifetimeMs,
    stopOnRevocation,
    /** 最初の副作用を許可する時だけ監視を始める。 */
    startWatching() {
      if (signal.aborted) return false;
      if (unsubscribe) return true;
      const recheck = (external: boolean) => {
        if (!unsubscribe || signal.aborted) return;
        try {
          stopOnRevocation(observe());
        } catch {
          // 一時的な観測不能を失効には変換しない。
        }
        // 受付時の照会は要求と一緒に止める。発行済みの定期照会は、実失効か監視終了まで観測を続ける。
        if (external && !signal.aborted)
          void refresh(authorizationSignal).then(
            (current) => {
              if (!authorizationSignal.aborted) stopOnRevocation(current);
            },
            () => {},
          );
      };
      const detachAccess = onAccessStatePublication(accessRoot, () => {
        recheck(false);
        return undefined;
      });
      const onHostRevoked = () => stopOnRevocation("revoked");
      revocationSignal?.addEventListener("abort", onHostRevoked, {
        once: true,
      });
      unsubscribe = () => {
        detachAccess();
        revocationSignal?.removeEventListener("abort", onHostRevoked);
      };
      if (revocationSignal?.aborted) {
        onHostRevoked();
        return false;
      }
      timer = setInterval(
        () => recheck(true),
        executionAccessCheckIntervalMs,
      ).unref();
      return !signal.aborted;
    },
    /** 実行許可の後だけ、通信切断を実行取消の原因から外す。 */
    detachRequest() {
      if (!unsubscribe || signal.aborted) return false;
      detachRequest();
      return true;
    },
    close() {
      if (closing) return closing;
      detachRequest();
      clearInterval(timer);
      unsubscribe?.();
      unsubscribe = undefined;
      const checking = inFlight;
      // 同期のabort受信側がcloseを再呼出ししても同じjoinを返す。
      closing = Promise.resolve(checking).then(
        () => {},
        () => {},
      );
      stopped.abort();
      return closing;
    },
  });
}

/** 同じ受付の主体・登録先に限って実行し、元の終了処置まで待つ。 @trace ARCH-000012 */
export async function runAuthorizedSharedWorkAttempt(
  accessRoot: FilesystemStoreRoot,
  access: SharedExecutionAccess,
  target: WorkAttemptTarget,
  cancellation: AbortSignal | undefined,
  start: (
    ...args: Parameters<typeof startWorkspaceWorkAttempt>
  ) => WorkAttemptStartResult | Promise<WorkAttemptStartResult>,
  bindCancellation?: (isCancellable: () => boolean) => void,
  stillWaiting?: () => boolean,
  ownerIsCurrent: () => boolean = () => true,
): Promise<void> {
  const {
    ownerRoot,
    principalId,
    authorizeRequest,
    authorizedAtAdmission,
    requestObservationIsCurrent,
    observeTarget,
    refresh,
  } = access;
  const exact = {
    taskId: target.taskId,
    attemptId: target.attemptId,
    workspaceId: target.workspaceId,
  };
  let started = false;
  const scope = createSharedExecutionScope(
    {
      accessRoot,
      observe: access.observe,
      refresh,
      revocationSignal: access.revocationSignal,
    },
    undefined,
    cancellation,
    () => {},
  );
  const permissionIsCurrent = () =>
    ownerIsCurrent() && scope.permissionIsCurrent();
  const mayDispatch = () => {
    try {
      if (scope.signal.aborted || !permissionIsCurrent()) return false;
      const admitted = stillWaiting
        ? authorizedAtAdmission() && observeTarget()
        : authorizeRequest();
      return admitted && !scope.signal.aborted;
    } catch {
      return false;
    }
  };
  // 呼出し後の取消は信号だけで伝える。要求内の起動では、別に持つ認可観測の期限も確認する。
  const executionIsCurrent = () => {
    try {
      const usesRequestObservation = !started && stillWaiting === undefined;
      return (
        permissionIsCurrent() &&
        (!usesRequestObservation || requestObservationIsCurrent()) &&
        (started || authorizedAtAdmission()) &&
        observeTarget() &&
        (!usesRequestObservation || requestObservationIsCurrent())
      );
    } catch {
      return false;
    }
  };
  try {
    if (
      !authorizeRequest() ||
      !scope.startWatching() ||
      (await scope.refresh()) !== "current"
    )
      return;
    const launch = await takeWaitingWorkAttempt(
      (onStarted) =>
        mayDispatch()
          ? start(
              {
                root: { directory: ownerRoot },
                principalId,
                revalidate: executionIsCurrent,
              },
              exact,
              scope.signal,
              { onStarted },
            )
          : ({ status: "blocked", reason: "not_authorized" } as const),
      scope.signal,
      stillWaiting,
      (result) => {
        started = true;
        bindCancellation?.(result.isCancellable);
      },
    );
    if (launch.status === "started") await launch.completion;
  } finally {
    await scope.close();
  }
}

function workProcessKey(process: WorkAttemptProcess) {
  return JSON.stringify([
    process.storageBinding,
    process.taskId,
    process.attemptId,
    process.workspaceId,
    process.launchGeneration,
  ]);
}

/** Serverの巡回で中断を観測し、照会時にも同じ試行と保存先であることを確認する。 */
export function startWorkMonitoring(
  readScope: WorkObservationScope,
  { observe, ...cycle }: WorkMonitoringOptions,
) {
  let observed:
    | {
        isCurrent: () => boolean;
        items: Map<string, WorkAttemptProcess>;
      }
    | undefined;
  const timer = startWorkCycle(
    readScope,
    cycle,
    observe
      ? {
          invalidate() {
            observed = undefined;
          },
          forScope(scope, signal) {
            const next = new Map<string, WorkAttemptProcess>();
            const sampled = new Map<
              string,
              ReturnType<typeof classifyWorkProcess>
            >();
            return {
              async visit(target) {
                for await (const candidate of scanWorkAttemptProcesses(
                  target,
                  signal,
                )) {
                  if (signal.aborted || !scope.isCurrent()) return;
                  const key = workProcessKey(candidate);
                  const previous = observed?.items.get(key);
                  if (
                    previous &&
                    observed?.isCurrent() &&
                    sameWorkAttemptProcess(previous, candidate)
                  ) {
                    next.set(key, candidate);
                    continue;
                  }
                  if (!candidate.storageIsCurrent()) continue;

                  const { host, boot, pid, started } = candidate.process;
                  const processKey = JSON.stringify([host, boot, pid, started]);
                  let result:
                    | ReturnType<typeof classifyWorkProcess>
                    | undefined = sampled.get(processKey);
                  if (result === undefined) {
                    // 同じ起動元の照会だけを一巡回の中で共用する。
                    try {
                      result = classifyWorkProcess(
                        candidate.process,
                        await observe(pid),
                      );
                    } catch {
                      result = "unconfirmed";
                    }
                    if (signal.aborted || !scope.isCurrent()) return;
                    sampled.set(processKey, result);
                  }
                  if (result === "interrupted" && candidate.storageIsCurrent())
                    next.set(key, candidate);
                }
              },
              publish() {
                observed = { isCurrent: scope.isCurrent, items: next };
              },
            };
          },
        }
      : undefined,
  );
  return {
    hasInterrupted(candidate: WorkAttemptProcess): boolean {
      const saved = observed?.items.get(workProcessKey(candidate));
      return (
        !timer.signal.aborted &&
        !!saved &&
        sameWorkAttemptProcess(saved, candidate) &&
        observed?.isCurrent() === true &&
        saved.storageIsCurrent() &&
        candidate.storageIsCurrent()
      );
    },
    close() {
      observed = undefined;
      return timer.close();
    },
  };
}
