/**
 * 試行の受付・変更・照会を実行モデルへ接続する。
 * @packageDocumentation
 * @responsibility 認可済みの試行の受付・変更・照会を実行モデルに接続する。実行の予約と起動は行わない。
 * @trace ARCH-000008
 * @trace ARCH-000012
 * @trace ARCH-000013
 */

import {
  admitAuthorizedWorkAttempt,
  type CaptureWorkAttemptProcess,
  type CaptureWorkRecoveryReference,
  cancelAuthorizedWorkAttempt,
  classifyWorkProcess,
  endAuthorizedWorkObjective,
  type OwnedWorkLaunch,
  prepareAuthorizedWorkObjectiveResume,
  readAuthorizedWorkObjectiveProgress,
  readWorkAttemptDetail,
  readWorkAttemptState,
  sameWorkAttemptProcess,
  setAuthorizedWorkObjectivePaused,
  type WorkAttemptProcess,
  type WorkAttemptRequest,
} from "@qual-lab/crdd-execution-model";
import {
  assessWorkspacePlacement,
  type WorkspacePlacement,
} from "@qual-lab/crdd-version-control";
import type { ResolvedWorkAccess } from "./work-access.ts";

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
  if (!current())
    return { status: "blocked", reason: "not_authorized" } as const;
  const projectActions = includeActions ? () => true : undefined;
  if (operation.kind === "endObjective") {
    const result = endAuthorizedWorkObjective(authority, operation.objectiveId);
    return result.status === "ended"
      ? ({ status: "saved", state: "ended" } as const)
      : result.status === "queued" || result.status === "continued"
        ? ({ status: "unconfirmed" } as const)
        : result;
  }
  if (operation.kind === "pauseObjective") {
    const result = setAuthorizedWorkObjectivePaused(
      authority,
      operation.objectiveId,
      true,
    );
    return result.status === "saved"
      ? ({ status: "saved", state: "paused" } as const)
      : result;
  }
  if (operation.kind === "resumeObjective") {
    const target = prepareAuthorizedWorkObjectiveResume(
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
    return result.status === "ended"
      ? ({ status: "unconfirmed" } as const)
      : result;
  }
  if (operation.kind === "progress") {
    const { containsRecognizedSecretText } = await import(
      "@qual-lab/crdd-coordinator"
    );
    const { result, interrupted } = await readWithWorkInterruption(
      (capture) =>
        readAuthorizedWorkObjectiveProgress(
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
    if (result.status !== "available") return result;
    if (
      result.value.tasks.some(({ title }) =>
        containsRecognizedSecretText(title),
      )
    )
      return { status: "blocked", reason: "storage_unavailable" } as const;
    if (!interrupted) return result;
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
    if (cancelled.status === "cancelled") onWorkspaceChanged?.(workspaceId);
    return cancelled;
  }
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
