/**
 * 試行の受付・変更・照会と、保存済み試行の起動・取消、共有実行の認可と中断の観測を扱う。
 * @packageDocumentation
 * @responsibility 認可済みの試行・調停の操作を、作業領域の配置確認を経てCoordinator／実行モデルへ配送する。元の主体と試行を起動・取消・中断観測・現在結果に結び付ける。
 * @trace ARCH-000008
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @boundary TaskとWorkspaceの保存・排他、調停の結果の公開形はCoordinator／実行モデルが所有する。
 */

import type { Writable } from "node:stream";
import type { IsolationSettings } from "@qual-lab/crdd-docker-isolation";
import {
  type FilesystemStoreRoot,
  onAccessStatePublication,
} from "@qual-lab/crdd-access-management";
import type { observeExecutionProcess } from "@qual-lab/crdd-coordinator";
import {
  admitAuthorizedWorkAttempt,
  type CaptureWorkAttemptProcess,
  type CaptureWorkRecoveryReference,
  cancelAuthorizedWorkAttempt,
  classifyWorkProcess,
  type OwnedWorkLaunch,
  reconcileInterruptedWorkLaunch,
  readWorkAttemptDetail,
  readWorkAttemptState,
  readWorkInterruptionTarget,
  sameWorkAttemptProcess,
  scanWorkAttemptProcesses,
  scanOwnedWorkLaunches,
  type WorkAttemptProcess,
  type WorkAttemptRequest,
  type WorkObjectiveProgress,
  type WorkServerOwner,
  type WorkAttemptQueueWait,
} from "@qual-lab/crdd-execution-model";
import {
  assessWorkspacePlacement,
  type WorkspacePlacement,
  type WorkspaceSubmoduleBlock,
} from "@qual-lab/crdd-version-control";
import type {
  ResolvedWorkAccess,
  SharedExecutionAccess,
  SharedExecutionEnvironment,
  WorkRequestScope,
} from "../session/access.ts";
import { startWorkCycle, type WorkCycleOptions } from "./cycle.ts";
import {
  createWorkDispatcher,
  type WorkAttemptOwner,
  type WorkDispatchDependencies,
  type WorkDispatchRepository,
  type WorkDispatchSource,
  type WorkDispatchTarget,
} from "./dispatch.ts";
import { classifyWorkHistoryOutcome, recordWorkHistory } from "./history.ts";
import { confirmLiveObjectiveActions } from "./objective.ts";
import {
  initializeServerIsolation,
  prepareRepositoryEnvironment,
} from "./repository.ts";
import type { WorkObservationScope } from "./scope.ts";

type AttemptPair = Pick<WorkAttemptOwner, "taskId" | "attemptId">;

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
      { status: "queued" } & Readonly<{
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
        | "definition_not_permitted"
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
        readonly reason?:
          | "independent_review_not_approved"
          | "executor_reported_failure";
        readonly taskId: string;
        readonly attemptId: string;
        readonly workspaceId: string;
        readonly state: "accepted" | "dispatching" | "paused" | "terminal";
        readonly outcome?: "completed" | "failed" | "cancelled" | "interrupted";
        readonly recoveryId?: string;
        readonly availableActions?: "cancel"[];
        readonly failureReason?: string;
        readonly waitingReason?: WorkAttemptQueueWait;
      };
    }
  | { readonly status: "blocked"; readonly reason: "workspace_unavailable" }
  | {
      readonly status: "blocked";
      readonly reason: WorkspaceSubmoduleBlock;
    }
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

export type { WorkAttemptOwner, WorkDispatchTarget } from "./dispatch.ts";

/**
 * 取り出し役と、起動した試行の取消先・中断の観測を持つServerの実行管理。
 * 予約や待機はメモリに持たず、保存済みの待機行列を評価のきっかけごとに読み直す。
 */
export interface WorkAttemptRuns {
  /** 待機行列を変更した作業領域へ、評価のきっかけを届ける。 */
  wake(target: WorkDispatchTarget): boolean;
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
  hasUnconfirmedWorkOwner?(candidate: OwnedWorkLaunch): boolean;
  bindListener?(
    isCurrent: () => boolean,
    owner?: WorkServerOwner,
    environment?: SharedExecutionEnvironment,
  ): void;
  isListenerCurrent?(): boolean;
  /** 操作の履歴の診断の購読を止める。要求の受付を閉じ、追記を待ち終えた後にServerの終了が呼ぶ。 */
  stopHistoryDiagnostics?(): void;
  close(): Promise<void>;
}

export type SharedExecutionWatch = SharedExecutionAccess &
  Readonly<{ accessRoot: FilesystemStoreRoot; revocationSignal?: AbortSignal }>;

type WorkMonitoringOptions = WorkCycleOptions &
  Readonly<{
    /** 見回りで起こし直す保存先。待機行列を持ち得る全作業領域を評価し直す。 */
    readDispatchRepositories?: () => readonly WorkDispatchRepository[];
    observe?: typeof observeExecutionProcess;
    recovery?: Readonly<{
      owner: WorkServerOwner;
      observe: (
        owner: WorkServerOwner,
        signal: AbortSignal,
      ) => Promise<"interrupted" | "unknown">;
    }>;
  }>;

const denied = { status: "blocked", reason: "not_authorized" } as const;
const attemptDispatchUnavailable = {
  status: "blocked",
  reason: "attempt_dispatch_unavailable",
} as const;

const unconfirmed = { status: "unconfirmed" } as const;

/** 実行中の現在認可を再確認する間隔。 */
export const executionAccessCheckIntervalMs = 15_000;

/** 対話照会で最後の認可観測を使える上限。 */
export const executionAccessObservationLifetimeMs = 25_000;

/**
 * 確定済みの対象で、現プロセスの取消先を観測する。取消は開始者本人に限らず、書込み権限者に開く。
 * 書込み権限の確認は呼出し側（操作の提示可否・取消の現在認可）が行う。 @trace ARCH-000012
 */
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
  const references = new Map<
    string,
    Parameters<CaptureWorkRecoveryReference>[1]
  >();
  const value = await executeServerWorkAttempt(
    scope,
    runs,
    repositoryId,
    access,
    operation,
    current,
    resume,
    (id, check) => {
      const previous = references.get(id);
      references.set(
        id,
        previous
          ? (atPublication) => previous(() => check(atPublication))
          : check,
      );
    },
    activeReference,
  );
  const checkPublication = () =>
    request.aborted
      ? ({ kind: "cancelled" } as const)
      : !authorize()
        ? ({ kind: "withheld" } as const)
        : null;
  return () => {
    const initial = checkPublication();
    if (initial) return initial;
    if (
      (value.status === "continuation_accepted" ||
        value.status === "unconfirmed") &&
      resume.storageIsCurrent?.() === false
    )
      return { kind: "result", value: unconfirmed } as const;
    if (read && value.status === "available") {
      const publish = (projection: typeof value.value) => {
        const attempts =
          "objectiveId" in projection
            ? projection.tasks.flatMap(({ attempt }) =>
                attempt ? [attempt] : [],
              )
            : [projection];
        const ids = new Set(
          attempts.flatMap((attempt) =>
            "recoveryId" in attempt && attempt.recoveryId
              ? [attempt.recoveryId]
              : [],
          ),
        );
        let permission: ReturnType<typeof checkPublication> | undefined;
        const authorizePublication = () => {
          permission = checkPublication();
          return !permission;
        };
        // 認可を確認する間も、すべての回復参照が同じ記録に結び付いていることを確認する。
        let confirm = authorizePublication;
        for (const id of ids) {
          const next = confirm;
          confirm = () => references.get(id)?.(next) === true;
        }
        const referencesCurrent = confirm();
        if (permission === undefined) permission = checkPublication();
        if (request.aborted) return { kind: "cancelled" } as const;
        if (permission) return permission;
        const result: WorkAttemptResult =
          "objectiveId" in projection
            ? {
                status: "available",
                value: {
                  ...projection,
                  tasks: projection.tasks.map((task) =>
                    task.attempt
                      ? {
                          ...task,
                          attempt: referencesCurrent
                            ? task.attempt
                            : omitWorkRecoveryReference(task.attempt),
                        }
                      : task,
                  ),
                },
              }
            : {
                status: "available",
                value: referencesCurrent
                  ? projection
                  : omitWorkRecoveryReference(projection),
              };
        return { kind: "result" as const, value: result };
      };
      if (!access.canOfferWorkActions())
        return publish({ ...value.value, availableActions: [] });
      const canCancel = (pair: AttemptPair) =>
        canCancelActiveAttempt(access, repositoryId, runs, pair);
      const attempt = value.value;
      if ("objectiveId" in attempt) {
        return publish(
          confirmLiveObjectiveActions(
            attempt,
            canCancel,
            access.workDispatchUnavailable !== true,
          ),
        );
      }
      if (
        attempt.state === "dispatching" &&
        !("executionObservation" in attempt) &&
        canCancel({ taskId: attempt.taskId, attemptId: attempt.attemptId })
      )
        return publish({ ...attempt, availableActions: ["cancel"] });
      return publish(attempt);
    }
    return { kind: "result", value } as const;
  };
}

/** 技術記録の確認に失敗しても、認可された中断の状態は返す。 */
function omitWorkRecoveryReference<
  T extends { attemptId: string; recoveryId?: string },
>(projection: T) {
  if (!projection.recoveryId) return projection;
  const next = { ...projection };
  delete next.recoveryId;
  return next;
}

/** 要求の入口から、取り出し役へ届ける保存先の入口を作る。 */
export function workDispatchSource(
  scope: WorkRequestScope,
): WorkDispatchSource {
  return scope.kind === "local"
    ? { kind: "local", repository: scope.repository }
    : { kind: "shared", root: scope.root };
}

export type WorkAttemptOperation =
  | Readonly<{ kind: "progress"; objectiveId: string }>
  | Readonly<{ kind: "endObjective"; objectiveId: string }>
  | Readonly<{ kind: "pauseObjective"; objectiveId: string }>
  | Readonly<{ kind: "resumeObjective"; objectiveId: string }>
  | Readonly<{ kind: "latest"; taskId: string }>
  | Readonly<{ kind: "admit"; input: WorkAttemptInput }>
  | Readonly<{ kind: "read"; taskId: string; attemptId: string }>
  | Readonly<{ kind: "cancel"; taskId: string; attemptId: string }>;

/** 受付の入力。開始者は通信の本文から受け取らず、確認済みの権限から付ける。 */
export type WorkAttemptInput = WorkAttemptRequest extends infer Request
  ? Request extends unknown
    ? Omit<Request, "requester">
    : never
  : never;

/** 試行の読み取りと書き込みを入口のURLやTool名に依存せず区別する。 @trace ARCH-000012 */
export function isWorkAttemptRead(kind: string) {
  return kind === "read" || kind === "latest" || kind === "progress";
}

async function readWithWorkInterruption<T extends { status: string }>(
  read: (capture: CaptureWorkAttemptProcess) => T,
  current: () => boolean,
  wasObserved?: (candidate: WorkAttemptProcess) => boolean,
): Promise<{
  result:
    | T
    | Readonly<{
        status: "blocked";
        reason: "not_authorized" | "storage_unavailable";
      }>;
  interrupted?: Readonly<{ taskId: string; attemptId: string }>;
}> {
  const pending: { candidate?: WorkAttemptProcess } = {};
  const result = read((candidate) => {
    pending.candidate = candidate;
  });
  const original = pending.candidate;
  if (!original || result.status !== "available") return { result };
  let interrupted = false;
  if (current()) {
    try {
      interrupted = wasObserved?.(original) === true;
      if (!interrupted) {
        const { observeExecutionProcess } = await import(
          "@qual-lab/crdd-coordinator"
        );
        if (current() && original.storageIsCurrent())
          interrupted =
            classifyWorkProcess(
              original.process,
              await observeExecutionProcess(original.process.pid),
            ) === "interrupted";
      }
    } catch {
      // OSや保存先の観測不能を中断と断定しない。
    }
  }
  if (!current())
    return { result: { status: "blocked", reason: "not_authorized" } as const };
  if (!original.storageIsCurrent())
    return {
      result: { status: "blocked", reason: "storage_unavailable" } as const,
    };
  if (!interrupted) return { result };
  const confirmed: { candidate?: WorkAttemptProcess } = {};
  const fresh = read((candidate) => {
    confirmed.candidate = candidate;
  });
  const matching = confirmed.candidate;
  return {
    result: fresh,
    ...(fresh.status === "available" &&
      matching &&
      sameWorkAttemptProcess(original, matching) &&
      original.storageIsCurrent() && {
        interrupted: { taskId: matching.taskId, attemptId: matching.attemptId },
      }),
  };
}

const workspaceAdmissionUnavailable = {
  status: "blocked",
  reason: "workspace_unavailable",
} as const;

function captureWorkspaceAdmission(placement: WorkspacePlacement) {
  let changed = false;
  return {
    check: () => {
      if (!changed) changed = !placement.canStillAdmit();
      return !changed;
    },
    changed: () => changed,
  };
}

/** 受付・再開・照会の内部入口。応答を実行先の起動確認として扱わない。 @trace ARCH-000012 */
export async function executeWorkAttemptOperation(
  access: ResolvedWorkAccess,
  operation: WorkAttemptOperation,
  includeActions = false,
  hasExecutionOwner = false,
  isLiveAttempt?: (attempt: { taskId: string; attemptId: string }) => boolean,
  currentRead?: () => boolean,
  wasInterruptionObserved?: (candidate: WorkAttemptProcess) => boolean,
  captureResumeStorage?: (storageIsCurrent: () => boolean) => void,
  ownerUnconfirmed?: (launch: OwnedWorkLaunch) => boolean,
  captureReference?: CaptureWorkRecoveryReference,
  /** 待機行列を変更した作業領域。取り出し役へ評価のきっかけを届けるために使う。 */
  onWorkspaceChanged?: (workspaceId: string) => void,
) {
  const read = isWorkAttemptRead(operation.kind);
  const current = read
    ? (currentRead ?? access.authorizeWorkRead)
    : access.authorizeWorkWrite;
  const authority = {
    root: access.root,
    principalId: access.principalId,
    revalidate: current,
  };
  if (
    operation.kind === "endObjective" ||
    operation.kind === "pauseObjective" ||
    operation.kind === "resumeObjective"
  ) {
    // 調停の変更はCoordinatorが公開する結果の形で返す。
    // 読込みは認可の確認より前に済ませ、確認から保存への呼出しの間に待機を挟まない。
    const coordinator = await import("@qual-lab/crdd-coordinator");
    if (!current())
      return { status: "blocked", reason: "not_authorized" } as const;
    if (operation.kind === "endObjective")
      return coordinator.endRepositoryWorkObjective(
        authority,
        operation.objectiveId,
      );
    if (operation.kind === "pauseObjective")
      return coordinator.pauseRepositoryWorkObjective(
        authority,
        operation.objectiveId,
      );
    if (access.workDispatchUnavailable) return attemptDispatchUnavailable;
    if (!access.requester) return denied;
    const target = coordinator.prepareRepositoryWorkObjectiveResume(
      authority,
      operation.objectiveId,
    );
    if (target.status !== "available") return target;
    captureResumeStorage?.(target.value.storageIsCurrent);
    const { coordination, previous, activeOnly } = target.value;
    if (activeOnly && !isLiveAttempt?.(previous))
      return { status: "unconfirmed" } as const;
    const assessed = await Promise.resolve(
      assessWorkspacePlacement(access.root.directory, coordination.workspaceId),
    );
    if (!current())
      return { status: "blocked", reason: "not_authorized" } as const;
    if (assessed.status === "blocked") return assessed;
    const { placement } = assessed;
    const admission = captureWorkspaceAdmission(placement);
    if (!admission.check()) return workspaceAdmissionUnavailable;
    const result = target.value.resume(
      () =>
        admission.check() &&
        (!activeOnly || isLiveAttempt?.(previous) === true),
      access.requester,
    );
    if (
      result.status === "blocked" &&
      result.reason !== "not_authorized" &&
      admission.changed()
    )
      return workspaceAdmissionUnavailable;
    if (result.status === "queued" || result.status === "continued")
      return {
        status: "objective_continuation_saved",
        ...(activeOnly && { activeOnly: true }),
        coordination,
        workspaceIsCurrent: placement.directoryIsCurrent,
        ...(result.status === "queued" && {
          requestedAttempt: {
            taskId: result.taskId,
            attemptId: result.attemptId,
          },
        }),
      } as const;
    return result;
  }
  if (!current())
    return { status: "blocked", reason: "not_authorized" } as const;
  if (operation.kind === "admit" && access.workDispatchUnavailable)
    return attemptDispatchUnavailable;
  const projectActions = includeActions ? () => true : undefined;
  if (operation.kind === "progress") {
    const { getRepositoryWorkObjectiveProgress } = await import(
      "@qual-lab/crdd-coordinator"
    );
    const { result, interrupted } = await readWithWorkInterruption(
      (capture) =>
        getRepositoryWorkObjectiveProgress(
          authority,
          operation.objectiveId,
          projectActions,
          hasExecutionOwner,
          capture,
          ownerUnconfirmed,
          captureReference,
        ),
      current,
      wasInterruptionObserved,
    );
    if (result.status !== "available" || !interrupted) return result;
    return {
      ...result,
      value: {
        ...result.value,
        ...(result.value.availableActions && {
          availableActions: result.value.availableActions.filter(
            (action) => action !== "resume",
          ),
        }),
        tasks: result.value.tasks.map((task) =>
          task.taskId === interrupted.taskId &&
          task.attempt?.state === "dispatching" &&
          task.attempt.attemptId === interrupted.attemptId
            ? {
                ...task,
                attempt: {
                  ...task.attempt,
                  executionObservation: "interrupted" as const,
                },
              }
            : task,
        ),
      },
    };
  }
  if (operation.kind === "read" || operation.kind === "latest") {
    const { result, interrupted } = await readWithWorkInterruption(
      (capture) =>
        readWorkAttemptDetail(
          authority,
          operation.taskId,
          operation.kind === "read" ? operation.attemptId : undefined,
          projectActions,
          capture,
          ownerUnconfirmed,
          captureReference,
        ),
      current,
      wasInterruptionObserved,
    );
    if (result.status !== "available" || !interrupted) return result;
    return {
      ...result,
      value: {
        ...result.value,
        ...(result.value.availableActions && { availableActions: [] }),
        executionObservation: "interrupted" as const,
      },
    };
  }
  const attempt =
    operation.kind !== "admit"
      ? readWorkAttemptState(authority, operation.taskId, operation.attemptId)
      : null;
  if (attempt && attempt.status !== "available") return attempt;
  const workspaceId =
    operation.kind === "admit"
      ? operation.input.workspaceId
      : attempt?.value.workspaceId;
  if (!workspaceId)
    return { status: "blocked", reason: "workspace_unavailable" } as const;
  if (operation.kind === "cancel") {
    const cancelled = cancelAuthorizedWorkAttempt(authority, {
      taskId: operation.taskId,
      attemptId: operation.attemptId,
      workspaceId,
    });
    if (cancelled.status === "cancelled") {
      onWorkspaceChanged?.(workspaceId);
      // 待機中・一時停止中の取消で試行が終端したため、そのAI履歴のGroupを閉じる。
      // 読取りだけの環境で、組み立て・記録の失敗は取消の結果を変えない。
      try {
        const prepared = await prepareRepositoryEnvironment(
          access.root.directory,
          "read",
        );
        if (prepared) {
          const { closeWorkAttemptAiHistory } = await import(
            "@qual-lab/crdd-coordinator"
          );
          closeWorkAttemptAiHistory(
            prepared.environment,
            operation.attemptId,
            "cancelled",
          );
        }
      } catch {
        // AI履歴は取消の結果へ影響させない。
      }
    }
    return cancelled;
  }
  if (!access.requester) return denied;
  // 同期の配置観測後、保存へ移る前の取消・認可の確認境界を保つ。
  const assessed = await Promise.resolve(
    assessWorkspacePlacement(
      access.root.directory,
      workspaceId,
      operation.input.kind === "task" ? "standalone_task" : "coordination",
    ),
  );
  if (!current())
    return { status: "blocked", reason: "not_authorized" } as const;
  if (assessed.status === "blocked") return assessed;
  const { placement } = assessed;
  const admission = captureWorkspaceAdmission(placement);
  if (!admission.check()) return workspaceAdmissionUnavailable;
  const input: WorkAttemptRequest = {
    ...operation.input,
    requester: access.requester,
  };
  const result = admitAuthorizedWorkAttempt(
    authority,
    input.kind === "task" && placement.mergeConflictPaths
      ? { ...input, standaloneOnly: true }
      : input,
    admission.check,
  );
  if (result.status === "queued") onWorkspaceChanged?.(workspaceId);
  return result.status === "blocked" &&
    result.reason !== "not_authorized" &&
    admission.changed()
    ? workspaceAdmissionUnavailable
    : result;
}

async function executeServerWorkAttempt(
  scope: WorkRequestScope,
  runs: WorkAttemptRuns | undefined,
  repositoryId: string,
  access: ResolvedWorkAccess,
  operation: WorkAttemptOperation,
  current: () => boolean,
  resume: { storageIsCurrent: (() => boolean) | undefined },
  captureReference: CaptureWorkRecoveryReference,
  activeReference?: object | null,
): Promise<WorkAttemptResult> {
  if (!current()) return denied;
  if (
    (operation.kind === "admit" || operation.kind === "resumeObjective") &&
    !runs
  )
    return attemptDispatchUnavailable;
  const owner = { repositoryId, directory: access.root.directory };
  if (operation.kind === "cancel" && activeReference && runs) {
    const { taskId, attemptId } = operation;
    if (!runs.cancel(activeReference, { ...owner, taskId, attemptId }, current))
      return recordAttemptHistory(access, repositoryId, operation, {
        status: "blocked",
        reason: "attempt_not_cancellable",
      } as const);
    return recordAttemptHistory(access, repositoryId, operation, {
      status: "cancellation_requested",
      taskId,
      attemptId,
    } as const);
  }
  const changed = new Set<string>();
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
    runs && ((candidate) => runs.hasUnconfirmedWorkOwner?.(candidate) === true),
    captureReference,
    (workspaceId) => changed.add(workspaceId),
  );
  // 受付後はServerの取り出し役が保存済みの待機行列から起動する。通信の終了は起動を止めない。
  const wake = (workspaceId: string) =>
    runs?.wake({
      repositoryId,
      directory: owner.directory,
      workspaceId,
      source: workDispatchSource(scope),
    });
  for (const workspaceId of changed) wake(workspaceId);
  if (result.status === "objective_continuation_saved") {
    if (resume.storageIsCurrent?.() === false)
      return recordAttemptHistory(access, repositoryId, operation, unconfirmed);
    wake(result.coordination.workspaceId);
    return recordAttemptHistory(access, repositoryId, operation, {
      status: "continuation_accepted",
    } as const);
  }
  if (result.status === "unconfirmed" && resume.storageIsCurrent?.() === false)
    return recordAttemptHistory(access, repositoryId, operation, unconfirmed);
  return recordAttemptHistory(access, repositoryId, operation, result);
}

/**
 * 試行・調停の変更の確定後に、操作の履歴へ分類値とIDだけを記録し、結果をそのまま返す。
 * 照会は記録しない。
 * @trace ARCH-000008
 */
function recordAttemptHistory<T extends { status: string }>(
  access: ResolvedWorkAccess,
  repositoryId: string,
  operation: WorkAttemptOperation,
  result: T,
): T {
  const value = result as Readonly<{
    status: string;
    reason?: unknown;
    taskId?: unknown;
    attemptId?: unknown;
  }>;
  const pair = {
    ...(typeof value.taskId === "string" && { taskId: value.taskId }),
    ...(typeof value.attemptId === "string" && {
      attemptId: value.attemptId,
    }),
  };
  switch (operation.kind) {
    case "admit": {
      const { input } = operation;
      recordWorkHistory(
        access,
        repositoryId,
        input.kind === "task" ? "attempt.start" : "objective.start",
        classifyWorkHistoryOutcome(value, ["queued"]),
        {
          ...(input.kind === "task"
            ? { taskId: input.taskId }
            : { objectiveId: input.objectiveId }),
          ...pair,
          workspaceId: input.workspaceId,
        },
      );
      break;
    }
    case "cancel":
      recordWorkHistory(
        access,
        repositoryId,
        "attempt.cancel",
        classifyWorkHistoryOutcome(value, [
          "cancelled",
          "cancellation_requested",
        ]),
        { taskId: operation.taskId, attemptId: operation.attemptId },
      );
      break;
    case "endObjective":
    case "pauseObjective":
    case "resumeObjective":
      recordWorkHistory(
        access,
        repositoryId,
        operation.kind === "endObjective"
          ? "objective.end"
          : operation.kind === "pauseObjective"
            ? "objective.pause"
            : "objective.resume",
        classifyWorkHistoryOutcome(value, ["saved", "continuation_accepted"]),
        { objectiveId: operation.objectiveId },
      );
      break;
  }
  return result;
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
    refresh: (scope?: AbortSignal) =>
      refresh(scope ? AbortSignal.any([signal, scope]) : signal),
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

/**
 * 作業領域ごとの取り出し役と、中断の見回りを一つの実行管理にまとめる。
 * 予約はディスクの待機行列や実行枠の代わりではない。 @trace ARCH-000012
 */
export function createWorkAttemptRuns(
  options?: Readonly<{
    diagnosticOutput?: Writable;
    sweepIntervalMs?: number;
    /** 作業領域の評価。試験だけが差し替え、通常はCoordinatorの評価を使う。 */
    evaluate?: WorkDispatchDependencies["evaluate"];
  }>,
): WorkAttemptRuns {
  const isolationSettings = initializeServerIsolation();
  const dispatcher = createWorkDispatcher({
    createExecutionScope: createSharedExecutionScope,
    isolationSettings,
    ...(options?.diagnosticOutput && {
      diagnosticOutput: options.diagnosticOutput,
    }),
    ...(options?.sweepIntervalMs !== undefined && {
      sweepIntervalMs: options.sweepIntervalMs,
    }),
    ...(options?.evaluate && { evaluate: options.evaluate }),
  });
  let maintenance: ReturnType<typeof startWorkMonitoring> | undefined;
  let closing: Promise<void> | undefined;
  return {
    wake: dispatcher.wake,
    capture: dispatcher.capture,
    canCancel(owner) {
      return dispatcher.matchCancellation(owner, () => true) !== null;
    },
    cancel(reference, owner, revalidate) {
      return (
        dispatcher.matchCancellation(owner, revalidate, reference)?.cancel() ??
        false
      );
    },
    startMaintenance(readScope, { readDispatchRepositories, ...options }) {
      if (closing || maintenance) return;
      maintenance = startWorkMonitoring(readScope, options, isolationSettings);
      if (readDispatchRepositories)
        dispatcher.startSweep(readDispatchRepositories);
    },
    hasObservedInterruption(candidate) {
      return maintenance?.hasInterrupted(candidate) === true;
    },
    hasUnconfirmedWorkOwner(candidate) {
      return maintenance?.hasUnconfirmedOwner(candidate) === true;
    },
    bindListener(isCurrent, owner, environment) {
      dispatcher.bindListener(isCurrent, owner, environment);
    },
    isListenerCurrent() {
      return dispatcher.isListenerCurrent();
    },
    stopHistoryDiagnostics: dispatcher.stopHistoryDiagnostics,
    close() {
      closing ??= Promise.allSettled([
        maintenance?.close(),
        dispatcher.close(),
      ]).then(() => {});
      return closing;
    },
  };
}

/**
 * 中断の回復で終端が確定した試行のAI履歴のGroupを閉じる。
 * 読取りだけの環境で、組み立て・記録の失敗は回復・見回りの結果を変えない。
 */
async function closeInterruptedAiHistory(directory: string, attemptId: string) {
  try {
    const prepared = await prepareRepositoryEnvironment(directory, "read");
    if (!prepared) return;
    const { closeWorkAttemptAiHistory } = await import(
      "@qual-lab/crdd-coordinator"
    );
    closeWorkAttemptAiHistory(prepared.environment, attemptId, "interrupted");
  } catch {
    // AI履歴は試行の結果へ影響させない。
  }
}

function workProcessKey(process: WorkAttemptProcess | OwnedWorkLaunch) {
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
  { observe, recovery, ...cycle }: WorkMonitoringOptions,
  isolationSettings?: IsolationSettings | null,
) {
  let observed:
    | {
        isCurrent: () => boolean;
        items: Map<string, WorkAttemptProcess>;
        uncertainOwners: Map<string, OwnedWorkLaunch>;
      }
    | undefined;
  const timer = startWorkCycle(
    readScope,
    cycle,
    observe || recovery
      ? {
          invalidate() {
            observed = undefined;
          },
          forScope(scope, signal) {
            const next = new Map<string, WorkAttemptProcess>();
            const uncertainOwners = new Map<string, OwnedWorkLaunch>();
            const sampled = new Map<
              string,
              ReturnType<typeof classifyWorkProcess>
            >();
            const servers = new Map<string, "interrupted" | "unknown">();
            return {
              async visit(target) {
                if (recovery) {
                  const current = () =>
                    !signal.aborted && scope.isCurrent() && target.isCurrent();
                  for await (const candidate of scanOwnedWorkLaunches(
                    target,
                    signal,
                  )) {
                    if (!current()) return;
                    if (
                      candidate.owner.instanceId === recovery.owner.instanceId
                    )
                      continue;
                    const launchKey = workProcessKey(candidate);
                    if (candidate.owner.hostId !== recovery.owner.hostId) {
                      uncertainOwners.set(launchKey, candidate);
                      continue;
                    }
                    const key = JSON.stringify(candidate.owner);
                    let interrupted = false;
                    if (!candidate.recoveryStarted) {
                      let sampled = servers.get(key);
                      if (!sampled) {
                        sampled = await recovery.observe(
                          candidate.owner,
                          signal,
                        );
                        servers.set(key, sampled);
                      }
                      interrupted = sampled === "interrupted";
                    }
                    if (
                      !(interrupted || candidate.recoveryStarted) ||
                      !current()
                    ) {
                      if (current()) uncertainOwners.set(launchKey, candidate);
                      continue;
                    }
                    const previousOwner = candidate.recoveryOwner;
                    let previousResourceOwner: typeof previousOwner;
                    if (
                      previousOwner &&
                      previousOwner.instanceId !== recovery.owner.instanceId
                    ) {
                      const previousKey = JSON.stringify(previousOwner);
                      let sampled = servers.get(previousKey);
                      if (!sampled) {
                        sampled = await recovery.observe(previousOwner, signal);
                        servers.set(previousKey, sampled);
                      }
                      if (sampled !== "interrupted" || !current()) {
                        if (current())
                          uncertainOwners.set(launchKey, candidate);
                        continue;
                      }
                      previousResourceOwner = previousOwner;
                    }
                    const pass = {
                      directory: target.directory,
                      owner: recovery.owner,
                      isCurrent: current,
                      ...(previousResourceOwner && { previousResourceOwner }),
                    };
                    const result = reconcileInterruptedWorkLaunch(
                      pass,
                      candidate,
                      interrupted,
                      undefined,
                      true,
                    );
                    if (result === "unconfirmed" && current())
                      uncertainOwners.set(launchKey, candidate);
                    if (result === "interrupted")
                      await closeInterruptedAiHistory(
                        target.directory,
                        candidate.attemptId,
                      );
                    if (result !== "needs_resources" || !current()) continue;
                    const resources = readWorkInterruptionTarget(
                      pass,
                      candidate,
                    );
                    if (!resources) {
                      if (current()) uncertainOwners.set(launchKey, candidate);
                      continue;
                    }
                    let confirmed: Awaited<
                      ReturnType<
                        typeof import("@qual-lab/crdd-coordinator").recoverInterruptedWorkResources
                      >
                    > = null;
                    try {
                      const { recoverInterruptedWorkResources } = await import(
                        "@qual-lab/crdd-coordinator"
                      );
                      // 回収は読取り・回復だけで、ローカル除外を登録しない。
                      const prepared = await prepareRepositoryEnvironment(
                        resources.directory,
                        "read",
                        isolationSettings,
                      );
                      if (prepared)
                        confirmed = await recoverInterruptedWorkResources(
                          resources,
                          prepared.environment,
                          signal,
                        );
                    } catch {
                      // 元の回収意図を残す。他の試行の回収・14日整理に影響させない。
                    }
                    if (current()) {
                      const finalized = reconcileInterruptedWorkLaunch(
                        pass,
                        candidate,
                        false,
                        confirmed ?? undefined,
                      );
                      if (finalized === "unconfirmed" && current())
                        uncertainOwners.set(launchKey, candidate);
                      // 中断の確定後に、同じ試行のAI履歴のGroupを同じ分類で閉じる。
                      if (finalized === "interrupted")
                        await closeInterruptedAiHistory(
                          target.directory,
                          candidate.attemptId,
                        );
                    }
                  }
                }
                if (!observe) return;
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
                observed = {
                  isCurrent: scope.isCurrent,
                  items: next,
                  uncertainOwners,
                };
              },
            };
          },
        }
      : undefined,
  );
  return {
    hasUnconfirmedOwner(candidate: OwnedWorkLaunch) {
      const saved = observed?.uncertainOwners.get(workProcessKey(candidate));
      return (
        !timer.signal.aborted &&
        !!saved &&
        JSON.stringify(saved.owner) === JSON.stringify(candidate.owner) &&
        observed?.isCurrent() === true &&
        saved.storageIsCurrent() &&
        candidate.storageIsCurrent()
      );
    },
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
