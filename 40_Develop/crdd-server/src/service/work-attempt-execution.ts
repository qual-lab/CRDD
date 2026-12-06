/**
 * 保存済み実行試行の起動・取消と、Serverが生存中だけ保持する待機を調停する。
 * @packageDocumentation
 * @trace ARCH-000012
 * @boundary TaskとWorkspaceの保存・排他はCoordinator／実行モデルが所有する。
 */
import { lstatSync } from "node:fs";
import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import type {
  ObserveObjectiveAttempt,
  WorkAttemptTarget,
  WorkDecisionOperation,
} from "@qual-lab/crdd-coordinator";
import {
  type ObjectiveCoordination,
  readAuthorizedWorkAttempt,
  type WorkAttemptProcess,
  type WorkObjectiveProgress,
  type WorkDecisionResume,
} from "@qual-lab/crdd-execution-model";
import type { Repository } from "@qual-lab/crdd-version-control";
import {
  matchesSharedRepositoryTarget,
  openSharedExecutionAccess,
  type SharedAccessSession,
} from "./access.ts";
import {
  createSharedExecutionScope,
  runAuthorizedSharedWorkAttempt,
  takeWaitingWorkAttempt,
  waitForObjectiveStart,
} from "./execution-access-policy.ts";
import {
  type DefinitionRequestScope,
  executeWorkAttemptOperation,
  executeWorkDecisionOperation,
  executeWorkDefinitionOperation,
  isWorkAttemptRead,
  type ResolvedDefinitionAccess,
  resolveLocalDefinitionAccess,
  type WorkAttemptOperation,
} from "./execution-definition.ts";
import { identifyDirectory } from "./identity.ts";
import { readLocalGitPrincipal } from "./repository-scope.ts";
import { startWorkMaintenance } from "./work-maintenance.ts";
import type { WorkObservationScope } from "./work-observation-scope.ts";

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
const denied = { status: "blocked", reason: "not_authorized" } as const;
const unconfirmed = { status: "unconfirmed" } as const;

/** 新しく確定した再開だけを、同じ試行の実行管理へ引き渡す。 @trace ARCH-000012 */
export async function executeServerWorkDecision(
  scope: DefinitionRequestScope,
  runs: WorkAttemptRuns | undefined,
  repositoryId: string,
  access: ResolvedDefinitionAccess,
  operation: WorkDecisionOperation,
) {
  if (operation.kind !== "apply" || !runs)
    return executeWorkDecisionOperation(access, operation);
  const owner = {
    repositoryId,
    directory: access.root.directory,
    principalId: access.principalId,
  };
  const identity = observeWorkDirectory(owner.directory);
  const sameDirectory = () =>
    identity !== null && observeWorkDirectory(owner.directory) === identity;
  const queued: WorkDecisionResume[] = [];
  const result = await executeWorkDecisionOperation(
    access,
    operation,
    identity === null ? undefined : (receipt) => queued.push(receipt),
  );
  const receipt = queued[0];
  if (!receipt) return result;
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
  if (
    !sameDirectory() ||
    !scheduleSavedWorkAttempt(
      scope,
      runs,
      { ...owner, ...pair },
      access,
      sameDirectory,
      objective,
      receipt,
    )
  )
    return result.status === "applied"
      ? ({ status: "unconfirmed", decisionId: operation.id } as const)
      : result;
  return result;
}

/** 同じ保存断面からObjectiveの定義と操作案内を返す。 @trace ARCH-000012 */
export async function prepareWorkDefinitionReply(
  access: ResolvedDefinitionAccess,
  operation: Parameters<typeof executeWorkDefinitionOperation>[1],
  repositoryId: string,
  runs: WorkAttemptRuns | undefined,
) {
  if (operation.kind !== "read" || operation.resource !== "objective") {
    const taskRead = operation.kind === "read" && operation.resource === "task";
    const canOfferTaskStart = () =>
      runs !== undefined && access.canOfferWorkActions();
    const result = await executeWorkDefinitionOperation(
      access,
      operation,
      taskRead ? canOfferTaskStart : undefined,
    );
    const includesDeletion =
      operation.kind === "list" &&
      result.status === "available" &&
      "objectives" in result.value &&
      result.value.objectives.some((entry) => "deleting" in entry);
    return () => {
      if (includesDeletion && !access.canOfferWorkActions())
        return { status: "blocked", reason: "not_authorized" } as const;
      if (
        taskRead &&
        result.status === "available" &&
        "availableActions" in result.value &&
        result.value.availableActions?.length &&
        !canOfferTaskStart()
      )
        return {
          status: "available",
          value: { ...result.value, availableActions: [] },
        } as const;
      return result;
    };
  }
  const { getRepositoryWorkObjectiveDetail } = await import(
    "@qual-lab/crdd-coordinator"
  );
  const detail = getRepositoryWorkObjectiveDetail(
    {
      root: access.root,
      principalId: access.principalId,
      revalidate: access.authorizeWorkRead,
    },
    operation.id,
    access.canOfferWorkActions,
    runs !== undefined,
  );
  if (detail.status !== "available") return () => detail;
  const { definition, progress } = detail.value;
  return () =>
    ({
      status: "available",
      value: {
        ...definition,
        availableActions:
          progress && access.canOfferWorkActions()
            ? confirmLiveObjectiveActions(progress, (pair) =>
                canCancelActiveAttempt(access, repositoryId, runs, pair),
              ).availableActions
            : [],
      },
    }) as const;
}

function canCancelActiveAttempt(
  access: ResolvedDefinitionAccess,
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

function confirmLiveObjectiveActions(
  objective: WorkObjectiveProgress,
  canCancel: (pair: AttemptPair) => boolean,
) {
  let unconfirmedExecution = false;
  const tasks = objective.tasks.map((task) => {
    if (task.attempt?.state !== "dispatching") return task;
    if (
      task.attempt.executionObservation === "interrupted" ||
      !canCancel({ taskId: task.taskId, attemptId: task.attempt.attemptId })
    ) {
      unconfirmedExecution = true;
      return task;
    }
    return {
      ...task,
      attempt: { ...task.attempt, availableActions: ["cancel"] as const },
    };
  });
  return {
    ...objective,
    tasks,
    availableActions: unconfirmedExecution
      ? (objective.availableActions?.filter((action) => action !== "resume") ??
        [])
      : (objective.availableActions ?? []),
  };
}

export type WorkAttemptResult = Awaited<
  ReturnType<typeof executeServerWorkAttempt>
>;

/** 受付結果は応答の直前に、両入口で同じ現在認可を通して公開する。 @trace ARCH-000012 */
export async function prepareWorkAttemptReply(
  scope: DefinitionRequestScope,
  runs: WorkAttemptRuns | undefined,
  repositoryId: string,
  access: ResolvedDefinitionAccess,
  operation: WorkAttemptOperation,
  request: AbortSignal,
  activeReference?: object | null,
) {
  const read = isWorkAttemptRead(operation.kind);
  const authorize = read ? access.authorizeWorkRead : access.authorizeWorkWrite;
  const current = () => !request.aborted && authorize();
  const value = await executeServerWorkAttempt(
    scope,
    runs,
    repositoryId,
    access,
    operation,
    current,
    activeReference,
  );
  return () => {
    if (request.aborted) return { kind: "cancelled" } as const;
    if (!authorize()) return { kind: "withheld" } as const;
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
  scope: DefinitionRequestScope,
  runs: WorkAttemptRuns | undefined,
  repositoryId: string,
  access: ResolvedDefinitionAccess,
  operation: WorkAttemptOperation,
  current: () => boolean,
  activeReference?: object | null,
) {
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
  const originalDirectory = observeWorkDirectory(owner.directory);
  const sameDirectory = () =>
    originalDirectory !== null &&
    observeWorkDirectory(owner.directory) === originalDirectory;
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
  );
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
    if (continuing && !result.workspaceIsCurrent())
      return resumedAttempt ? continuationReceipt : unconfirmed;
    const execution = scheduleSavedWorkAttempt(
      scope,
      runs,
      { ...owner, ...pair },
      access,
      () => sameDirectory() && (!continuing || result.workspaceIsCurrent()),
      objective,
    );
    if (continuing)
      return execution || resumedAttempt ? continuationReceipt : unconfirmed;
  }
  if (continuing) return resumedAttempt ? continuationReceipt : unconfirmed;
  return result;
}

function scheduleSavedWorkAttempt(
  scope: DefinitionRequestScope,
  runs: WorkAttemptRuns,
  owner: WorkAttemptOwner,
  access: ResolvedDefinitionAccess,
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
  admitted?: ResolvedDefinitionAccess,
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
    const attempt = readAuthorizedWorkAttempt(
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
          const waiting = readAuthorizedWorkAttempt(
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
  admitted?: ResolvedDefinitionAccess,
  ownerIsCurrent: () => boolean = () => true,
  objective?: ObjectiveRun,
  stopSettlement?: AbortSignal,
  resumed?: ResumedWorkspace,
): Promise<void> {
  const { taskId, attemptId } = pair;
  const signal = cancellation;
  if (signal.aborted) return;
  if (admitted && admitted.localTargetIsCurrent?.() !== true) return;
  const access = resolveLocalDefinitionAccess(repository, repositoryId);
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
  const attempt = readAuthorizedWorkAttempt(authority, taskId, attemptId);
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
        const waiting = readAuthorizedWorkAttempt(authority, taskId, attemptId);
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
  const saved = readAuthorizedWorkAttempt(
    authority,
    first.taskId,
    first.attemptId,
  );
  return (
    saved.status === "available" &&
    saved.value.state === "accepted" &&
    saved.value.workspaceId === workspaceId
  );
}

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
    options: Parameters<typeof startWorkMaintenance>[1],
  ): void;
  hasObservedInterruption(candidate: WorkAttemptProcess): boolean;
  close(): Promise<void>;
}

function observeWorkDirectory(directory: string) {
  try {
    const stat = lstatSync(directory, { bigint: true });
    return stat.isSymbolicLink() ? null : identifyDirectory(stat);
  } catch {
    return null;
  }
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
    const identity = observeWorkDirectory(directory);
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
      observeWorkDirectory(directory) !== identity ||
      cancellations.get(id) !== run ||
      !run.isCancellable()
    )
      return null;
    return run;
  }
  const continuations = new Map<string, Promise<void>>();
  const shutdown = new AbortController();
  let maintenance: ReturnType<typeof startWorkMaintenance> | undefined;
  let closing: Promise<void> | undefined;
  const runs: WorkAttemptRuns = {
    run(owner, execute) {
      const { directory } = owner;
      if (closing) return null;
      const identity = observeWorkDirectory(directory);
      if (!identity) return null;
      const target = { ...owner };
      const id = key(identity, target);
      if (active.has(id) || continuations.has(id)) return null;
      const controller = new AbortController();
      const ownerIsCurrent = () => observeWorkDirectory(directory) === identity;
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
      const identity = observeWorkDirectory(owner.directory);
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
          if (closing || observeWorkDirectory(owner.directory) !== identity)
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
      maintenance = startWorkMaintenance(readScope, options);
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
