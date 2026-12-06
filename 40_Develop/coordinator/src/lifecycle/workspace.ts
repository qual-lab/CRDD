/**
 * 実行側が使う作業領域の状態と受入条件を扱う。
 * @responsibility 実行先と既存の採用結果を現在の状態に照合する。
 * @trace ARCH-000004, ARCH-000005
 */
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";
import { readCoordinatorConfig } from "@qual-lab/crdd-configuration-model";
import {
  advanceAuthorizedWorkObjective,
  type ExecutionSelection,
  type ObjectiveCoordination,
  prepareAuthorizedWorkHandoff,
  publishPausedWorkReviewDecision,
  readAuthorizedWorkObjectiveContinuation,
  resumeAuthorizedWorkObjectiveAttempt,
  type TaskExecutionSelections,
  type WorkAttemptCompletion,
  type WorkHandoffAccess,
  type WorkObjectiveTarget,
} from "@qual-lab/crdd-execution-model";
import type {
  AttemptTerminalObservation,
  CompletionResult,
  Executor,
  ExecutorCallbacks,
  StartResult,
} from "@qual-lab/crdd-executor";
import {
  getRepository,
  observeWorkspacePlacement,
  resolveVerifiedRepositoryRoot,
  workspaceWorktreeTarget,
} from "@qual-lab/crdd-version-control";
import {
  createLifecycleNoticeReporter,
  inspectWindowsProviderHomeCandidate,
  prepareWorkAttemptActivityRecording,
  registerTaskRemediation,
  registerWorkDockerStart,
} from "./environment.ts";
import { captureExecutionProcess } from "./execution-process.ts";
import {
  resolveExternalSendPolicy,
  verifyExternalSendPolicy,
} from "./external-send-policy.ts";
import {
  bindWorkExternalSendPolicySource,
  captureExecutionDirectory,
  classifyOwnedOperationDirectoryCreationFailure,
  cleanupOwnedOperationDirectories,
  createOwnedOperationDirectories,
  finishWorkDockerResources,
  finishWorkDockerStageResources,
  inspectBorrowedExecutionTarget,
  isExecutionProcessPoisoned,
  isWorkDockerTerminalRecorded,
  isWorkHostObservationUnconfirmed,
  type OwnedOperationDirectories,
  observeWorkDockerRecordFailure,
  observeWorkHostFailure,
  persistWorkDockerCheckpoint,
  poisonExecutionProcessAfterCleanupUnknown,
  prepareReviewerWorkspace,
  prepareWorkDockerSettlement,
  prepareWorkExecutionMount,
  readOwnedHostOnlyCleanupReceipt,
  readWorkReviewDetails,
  verifyOwnedOperationCleanupOutcome,
  verifyOwnedOperationManagementCapability,
  verifyWorkDockerResourcesClosed,
  verifyWorkDockerStartRecord,
} from "./host.ts";
import {
  issueProviderTaskPacket,
  prepareProviderAttempt,
  resolveRepositoryTaskSelections,
  revokeProviderTaskPacket,
} from "./selection.ts";
import type { BorrowedExecutionTarget, ProviderHome } from "./types.ts";
import {
  containsRecognizedSecretMaterial,
  containsRecognizedSecretText,
  createTaskStageDiagnostic,
  readExecutionCancellation,
  snapshotPlainRecord,
} from "./validation.ts";
import {
  beginWorkReview,
  extendWorkReview,
  readWorkReviewSummary,
  runWorkReview,
  type WorkReviewStage,
} from "./work-review.ts";

const dockerResourceNotificationKeys = new Set(["snapshot", "cleanup"]);
const writeWorkLifecycleNotice = createLifecycleNoticeReporter(process.stderr);
const reviewDiagnosticCategories = [
  "acceptance_criterion_not_met",
  "implementation_defect",
  "verification_defect",
  "security_or_authority_defect",
] as const;

/** 同じ試行の解放済み段階から、本文を含まない受動診断だけを通知する。 @trace ERB-IT-021 */
function reportWorkStage(
  provider: ExecutionSelection["provider"],
  attemptId: string,
  stage: WorkReviewStage,
  completion: CompletionResult<"attempt">,
) {
  if (completion.status !== "completed" || completion.cancellationRequested)
    return;
  try {
    const result = completion.normalizedResult;
    const diagnostic = createTaskStageDiagnostic(
      stage.role === "reviewer"
        ? {
            taskRole: "reviewer",
            decision: result && "decision" in result ? result.decision : null,
            findingCount:
              result && "findingCount" in result ? result.findingCount : null,
            categoryCounts: reviewDiagnosticCategories.map((category) =>
              result && "findingDiagnostics" in result
                ? result.findingDiagnostics.filter(
                    (finding) => finding.category === category,
                  ).length
                : 0,
            ),
          }
        : {
            taskRole: "executor",
            result: {
              reportedPathCount:
                result && "changedPaths" in result
                  ? result.changedPaths.length
                  : null,
              providerExecutionObservation:
                completion.providerExecutionObservation,
            },
          },
    );
    if (!diagnostic) return;
    void writeWorkLifecycleNotice({
      event: "coordinator_task_stage_observed",
      provider,
      taskRole: diagnostic.taskRole,
      operationId: completion.operationId,
      taskAttempt: stage.round,
      recoveryCorrelationId: attemptId,
      diagnostic,
    }).catch(() => {});
  } catch {
    // 通知の失敗を保存結果、取消や回収に伝えない。
  }
}

// 正常完了の実行世代は同じProcessの調停にだけ渡し、単発起動の公開結果に加えない。
const workAttemptCompletions = new WeakMap<
  object,
  Readonly<{ attempt: WorkAttemptCompletion; placementCurrent: () => boolean }>
>();

/** 同じWorkspace実行枠の中で実Worktreeを確認してから元のAttemptを取り出す。 @trace ARCH-000005 */
export async function prepareWorkspaceWorkAttempt(
  access: Omit<WorkHandoffAccess, "confirmWorkspace">,
  workspaceId: string,
  requestedAttempt?: Parameters<typeof prepareAuthorizedWorkHandoff>[2],
  requiredOrigin?: WorkObjectiveTarget | "standalone",
  signal?: AbortSignal,
  stopSettlement?: AbortSignal,
  confirmPrincipalBeforeHandoff?: () => boolean,
  previousLaunchGeneration?: string,
  reviewDecisionId?: string,
) {
  const directory = access.root.directory;
  const revalidate = access.revalidate;
  let repositoryCurrent: (() => boolean) | null = null;
  let workspaceCurrent: (() => boolean) | undefined;
  let executionTarget: (() => BorrowedExecutionTarget | null) | undefined;
  let mergeConflictPaths: readonly string[] | null = null;
  let principalCurrent = true;
  const handoff = await prepareAuthorizedWorkHandoff(
    {
      ...access,
      root: { directory },
      captureLaunchProcess: captureExecutionProcess,
      revalidate: () =>
        principalCurrent && revalidate() && (workspaceCurrent?.() ?? true),
      confirmWorkspace: () => {
        const observed = observeWorkspacePlacement(
          directory,
          workspaceId,
          requiredOrigin === "standalone" ? "standalone_task" : "coordination",
        );
        if (!observed) return false;
        repositoryCurrent = captureExecutionDirectory(directory);
        if (!repositoryCurrent) return false;
        // 実行枠が取れたときだけ、その後の保存より前に本人を確認する。
        try {
          principalCurrent = confirmPrincipalBeforeHandoff?.() ?? true;
        } catch {
          principalCurrent = false;
        }
        if (!principalCurrent) return false;
        const { placement, directoryIsCurrent, canStillLaunch } = observed;
        workspaceCurrent = directoryIsCurrent;
        mergeConflictPaths = observed.mergeConflictPaths;
        const target = Object.freeze({
          workspaceId,
          ownerRepositoryRoot: directory,
          executionTree: placement.directory,
          baseCommit: null,
          head: placement.head,
        });
        executionTarget = () =>
          canStillLaunch()
            ? inspectBorrowedExecutionTarget(directory, target, placement)
            : null;
        return mergeConflictPaths ? "standalone_only" : true;
      },
    },
    workspaceId,
    requestedAttempt,
    requiredOrigin,
    signal,
    previousLaunchGeneration,
    reviewDecisionId,
  );
  if (handoff.status !== "prepared") return handoff;
  const { bindCleanup, ...preparedHandoff } = handoff;
  const publishReviewDecision = () =>
    publishPausedWorkReviewDecision(
      {
        root: { directory },
        principalId: access.principalId,
        // 回収の許可とは分離し、現在の利用者と同じWorktreeでだけ判断を公開する。
        revalidate: () =>
          revalidate() &&
          repositoryCurrent?.() === true &&
          workspaceCurrent?.() === true,
      },
      {
        ...handoff.item,
        workspaceId,
        launchGeneration: handoff.launch.reference.generation,
      },
      (text) => !containsRecognizedSecretText(text),
    );
  let host: OwnedOperationDirectories | null = null;
  const hostCleanup = bindCleanup(
    () => repositoryCurrent?.() === true && workspaceCurrent?.() === true,
  );
  type ReviewedSettlement = Readonly<{
    outcome: Parameters<
      NonNullable<typeof hostCleanup>["settleReviewedDocker"]
    >[1];
    review?: NonNullable<
      Parameters<NonNullable<typeof hostCleanup>["settleReviewedDocker"]>[2]
    >;
    pause?: NonNullable<
      Parameters<NonNullable<typeof hostCleanup>["settleReviewedDocker"]>[3]
    >;
    details?: NonNullable<
      Parameters<NonNullable<typeof hostCleanup>["settleReviewedDocker"]>[4]
    >;
    reviewRejected?: true;
  }>;
  const finishWithoutDocker = async (
    save: () => ReturnType<NonNullable<typeof hostCleanup>["settleBeforeHost"]>,
  ) => {
    const terminal = await retryWorkTerminalSave(
      save(),
      (result) => result.contended,
      save,
      stopSettlement,
    );
    return terminal.contended
      ? handoff.settle({ cleanup: "unconfirmed" })
      : terminal.result;
  };
  let hostSignal: AbortSignal | undefined;
  let hostStarted = false;
  let mountAttempted = false;
  let executionMount: ReturnType<typeof prepareWorkExecutionMount> = null;
  let taskSendCurrent: (() => boolean) | undefined;
  let lifecycleBusy = false;
  let hostCleanupUnknown = false;
  let hostOnlyCleanupReceipt: object | null = null;
  let hostFailure: unknown;
  let hostRecoveryId: string | null = null;
  let exactRepository: ReturnType<typeof getRepository>["capability"] = null;
  let dockerStart: ReturnType<typeof registerWorkDockerStart> = null;
  let dockerStartRecordAttempted = false;
  let dockerCheckpoint: ReturnType<typeof persistWorkDockerCheckpoint> = null;
  let dockerFailure: unknown;
  let dockerTargetReady = false;
  let workSettlementContended = false;
  let dockerSettlement: object | undefined;
  let reviewStages = false;
  let latestReview: ReviewedSettlement["review"];
  let latestReviewDetails: ReviewedSettlement["details"];
  const remediationIssued = new WeakSet<object>();
  let stageSelections: TaskExecutionSelections | undefined;
  let releasedStage:
    | Readonly<{
        token: object;
        reference: object;
        after: object;
        completion: CompletionResult<"attempt">;
        role: "executor" | "reviewer";
        round: number;
        reviewed: boolean;
        withheldFileCount: number;
      }>
    | undefined;
  let recordTerminalActivity: ReturnType<
    typeof prepareWorkAttemptActivityRecording
  > = null;
  const stageInvalid = { status: "blocked", reason: "stage_invalid" } as const;
  /** 新たに起動する直前の観測。終端保存は同じ実行枠を使い、Gitの変更とは分ける。 */
  const observeExecutionTarget = (): BorrowedExecutionTarget | null => {
    try {
      if (!handoff.launch.assertLive()) return null;
      const target = executionTarget?.() ?? null;
      return target && handoff.launch.assertLive() ? target : null;
    } catch {
      return null;
    }
  };
  const recoveryCurrent = () => {
    try {
      return (
        !!exactRepository &&
        resolveVerifiedRepositoryRoot(exactRepository) === directory &&
        !!repositoryCurrent?.() &&
        revalidate() &&
        repositoryCurrent()
      );
    } catch {
      return false;
    }
  };
  const observeHostRecoveryId = () =>
    recoveryCurrent() ? hostRecoveryId : null;
  const cleanupHost = () => {
    if (!host) return true;
    try {
      if (!hostCleanup?.isCurrent()) return false;
      const cleanup = cleanupOwnedOperationDirectories(host);
      if (verifyOwnedOperationCleanupOutcome(cleanup, host) !== "completed")
        return false;
      hostOnlyCleanupReceipt = readOwnedHostOnlyCleanupReceipt(cleanup, host);
      host = null;
      hostRecoveryId = null;
      return true;
    } catch (error) {
      hostFailure = error;
      return false;
    }
  };
  const retainHostFailure = () => {
    hostCleanupUnknown = true;
    return {
      status: "unconfirmed",
      settlement: handoff.settle({ cleanup: "unconfirmed" }),
      recoveryId: observeHostRecoveryId(),
    } as const;
  };
  // このWriterは外から任意計画を受け取らない。下の保存Task準備だけが呼ぶ。
  const savePreparedTaskStart = (
    plan: Parameters<typeof registerWorkDockerStart>[0],
    sendCurrent: () => boolean,
    staged: boolean,
  ) => {
    if (hostCleanupUnknown)
      return {
        status: "blocked",
        reason: "work_docker_preparation_unavailable",
      } as const;
    const predecessor = releasedStage?.token;
    if (
      !host ||
      lifecycleBusy ||
      (dockerStart && (!staged || !reviewStages || !predecessor))
    )
      return stageInvalid;
    lifecycleBusy = true;
    try {
      if (
        hostSignal?.aborted ||
        !observeExecutionTarget() ||
        !sendCurrent() ||
        hostSignal?.aborted
      )
        return {
          status: "blocked",
          reason: "work_execution_target_unavailable",
        } as const;
      dockerStartRecordAttempted = true;
      const next = registerWorkDockerStart(plan, host, predecessor);
      if (
        next?.status === "unconfirmed" ||
        (next?.status === "blocked" &&
          (next.reason === "already_exists" ||
            next.reason === "storage_unavailable"))
      ) {
        dockerStart = next;
        return retainHostFailure();
      }
      if (next?.status !== "saved") {
        // この分岐はWriterが発行しなかったと確定した拒否だけ。
        dockerStartRecordAttempted = dockerStart !== null;
        return {
          status: "blocked",
          reason: "work_docker_start_record_rejected",
        } as const;
      }
      dockerStart = next;
      reviewStages = staged;
      releasedStage = undefined;
      dockerSettlement = undefined;
      dockerCheckpoint = null;
      dockerTargetReady = false;
      taskSendCurrent = sendCurrent;
      if (
        hostSignal?.aborted ||
        !observeExecutionTarget() ||
        !taskSendCurrent() ||
        hostSignal?.aborted
      )
        return {
          status: "blocked",
          reason: "work_execution_target_changed_after_docker_record",
        } as const;
      dockerCheckpoint = dockerStart;
      dockerTargetReady = true;
      return {
        status: "recorded",
        recoveryId: dockerStart.record.operation.recoveryId,
      } as const;
    } catch (error) {
      hostFailure = error;
      return retainHostFailure();
    } finally {
      lifecycleBusy = false;
    }
  };
  const operation = Object.freeze({
    ...preparedHandoff,
    observeExecutionTarget,
    observeHostRecoveryId,
    /** 元のHost処置に結び付いた保存段階・排他の内部観測。 */
    observeHostUncertainty() {
      try {
        if (!exactRepository || !observeHostRecoveryId()) return null;
        return observeWorkHostFailure(
          {
            root: exactRepository,
            recordingCurrent: () => observeHostRecoveryId() !== null,
          },
          hostFailure,
        );
      } catch {
        return null;
      }
    },
    /** 元のAttemptにだけHostを作成する。マウントや実行権限は発行しない。 */
    openHost(signal: AbortSignal) {
      if (lifecycleBusy || hostStarted) return stageInvalid;
      lifecycleBusy = true;
      try {
        if (
          readExecutionCancellation(signal) !== false ||
          !observeExecutionTarget()
        )
          return {
            status: "blocked",
            reason: "work_execution_target_unavailable",
          } as const;
        const repository = getRepository(directory);
        if (
          repository.status !== "completed" ||
          !hostCleanup?.isCurrent() ||
          !handoff.launch.assertLive() ||
          signal.aborted ||
          isExecutionProcessPoisoned()
        )
          return {
            status: "blocked",
            reason: "work_execution_target_unavailable",
          } as const;
        exactRepository = repository.capability;
        hostSignal = signal;
        hostStarted = true;
        try {
          host = createOwnedOperationDirectories({
            root: repository.capability,
            purpose: "task",
            workAttempt: {
              ...handoff.item,
              workspaceId,
              launchGeneration: handoff.launch.reference.generation,
            },
            workDefinition: handoff.definition,
            bindWorkHostOperation: hostCleanup.bindHostOperation,
            recordingCurrent: hostCleanup.isCurrent,
            executionCurrent: handoff.launch.assertLive,
            recoveryCurrent,
            signal,
          });
          hostRecoveryId = host.hostRecoveryId;
          if (signal.aborted || !observeExecutionTarget())
            return cleanupHost()
              ? ({
                  status: "blocked",
                  reason: "work_execution_target_unavailable",
                } as const)
              : retainHostFailure();
          return { status: "opened", recoveryId: hostRecoveryId } as const;
        } catch (error) {
          hostFailure = error;
          const failure = classifyOwnedOperationDirectoryCreationFailure(error);
          hostRecoveryId = failure?.cleanupConfirmed
            ? null
            : (failure?.hostRecoveryId ?? null);
          if (failure?.cleanupConfirmed)
            return {
              status: "blocked",
              reason: "work_host_creation_failed",
            } as const;
          return retainHostFailure();
        }
      } finally {
        lifecycleBusy = false;
      }
    },
    /** 元の作業ツリーに実行用マウントを結び付ける。外部実行はまだ開始しない。 */
    prepareExecutionMount() {
      if (hostSignal?.aborted || hostCleanupUnknown)
        return {
          status: "blocked",
          reason: "work_execution_mount_unavailable",
        } as const;
      if (
        !host ||
        !hostSignal ||
        lifecycleBusy ||
        mountAttempted ||
        dockerStart
      )
        return stageInvalid;
      lifecycleBusy = true;
      try {
        const target = observeExecutionTarget();
        if (!target || hostSignal.aborted)
          return {
            status: "blocked",
            reason: "work_execution_mount_unavailable",
          } as const;
        mountAttempted = true;
        executionMount = prepareWorkExecutionMount(
          host,
          target,
          observeExecutionTarget,
        );
        return executionMount
          ? ({ status: "prepared", ...executionMount } as const)
          : ({
              status: "blocked",
              reason: "work_execution_mount_unavailable",
            } as const);
      } catch (error) {
        hostFailure = error;
        if (isWorkHostObservationUnconfirmed(error)) return retainHostFailure();
        return {
          status: "blocked",
          reason: "work_execution_mount_unavailable",
        } as const;
      } finally {
        lifecycleBusy = false;
      }
    },
    /** 保存不明の元結果を、実行枠停止後も現在の回復認可で観測する。 */
    observeDockerUncertainty() {
      return recoveryCurrent()
        ? (observeWorkDockerRecordFailure(host, dockerFailure ?? hostFailure) ??
            observeWorkDockerRecordFailure(host, dockerStart))
        : null;
    },
    observeDockerRecoveryId() {
      if (!recoveryCurrent()) return null;
      if (
        host &&
        dockerSettlement &&
        isWorkDockerTerminalRecorded(host, dockerSettlement)
      )
        return null;
      return dockerStart?.status === "saved"
        ? dockerStart.record.operation.recoveryId
        : null;
    },
    /** 同じDocker操作の確定版だけに、Executorが観測した途中経過を保存する。 */
    recordDockerCheckpoint(
      update: Parameters<typeof persistWorkDockerCheckpoint>[2],
    ): boolean {
      if (
        !host ||
        !dockerTargetReady ||
        lifecycleBusy ||
        dockerSettlement ||
        dockerFailure
      )
        return false;
      lifecycleBusy = true;
      try {
        const result = persistWorkDockerCheckpoint(
          host,
          dockerCheckpoint,
          update,
        );
        if (result?.status === "unconfirmed") dockerFailure = result;
        if (result?.status !== "saved") return false;
        dockerCheckpoint = result;
        return true;
      } finally {
        lifecycleBusy = false;
      }
    },
    /** Home解放前の真正なExecutor通知を、現在のDocker保存版に結び付ける。 */
    prepareDockerSettlement(before: unknown): boolean {
      if (
        !host ||
        !dockerTargetReady ||
        lifecycleBusy ||
        dockerSettlement ||
        dockerFailure
      )
        return false;
      lifecycleBusy = true;
      try {
        if (!hostCleanup?.isCurrent()) return false;
        const token = prepareWorkDockerSettlement(
          host,
          dockerCheckpoint,
          before,
        );
        if (!token) return false;
        dockerSettlement = token;
        return true;
      } finally {
        lifecycleBusy = false;
      }
    },
    /** 元の解放・完了を確認し、Docker終端の確定後にだけTaskを終端する。 */
    finishDocker(
      after: object,
      completion: object,
      reviewed?: ReviewedSettlement,
    ) {
      workSettlementContended = false;
      const token = dockerSettlement;
      const blocked = {
        status: "blocked",
        reason: "work_docker_terminal_unavailable",
      } as const;
      if (
        !host ||
        !token ||
        lifecycleBusy ||
        !hostCleanup ||
        reviewStages !== (reviewed !== undefined)
      )
        return stageInvalid;
      lifecycleBusy = true;
      try {
        const resources = finishWorkDockerResources(
          host,
          token,
          after,
          completion,
          hostCleanup.isCurrent,
          () => {
            hostRecoveryId = null;
          },
        );
        switch (resources.status) {
          case "invalid":
            return stageInvalid;
          case "settlement_unavailable":
            return blocked;
          case "release_unconfirmed":
            dockerFailure = resources.failure;
            return retainHostFailure().settlement;
          case "release_blocked":
            return retainHostFailure().settlement;
          case "cleanup_unconfirmed":
            if ("error" in resources) {
              hostFailure = resources.error;
              // Host清掃の前に見つけたDocker側の不明も、元の回復参照で照会する。
              dockerFailure = resources.error;
            }
            return retainHostFailure().settlement;
          case "terminal_unconfirmed":
            dockerFailure = resources.failure;
            return {
              status: "unconfirmed",
              reason: "work_docker_terminal_unconfirmed",
            } as const;
          case "terminal_blocked":
            return blocked;
        }
        dockerFailure = undefined;
        const terminal = reviewed
          ? hostCleanup.settleReviewedDocker(
              resources.stages,
              reviewed.outcome,
              reviewed.review,
              reviewed.pause,
              reviewed.details,
              reviewed.reviewRejected,
            )
          : hostCleanup.settleDocker(resources.terminal);
        workSettlementContended = terminal.contended;
        const outcome =
          reviewed?.outcome ??
          resources.terminal.record.operation.outcome?.status;
        if (
          terminal.result.status === "settled" &&
          terminal.result.state === "terminal"
        ) {
          if (outcome === "completed")
            workAttemptCompletions.set(terminal.result, {
              attempt: {
                ...handoff.item,
                launchGeneration: handoff.launch.reference.generation,
              },
              placementCurrent: () =>
                repositoryCurrent?.() === true && workspaceCurrent?.() === true,
            });
          if (
            outcome === "completed" ||
            outcome === "blocked" ||
            outcome === "failed" ||
            outcome === "cancelled"
          )
            recordTerminalActivity?.(
              outcome === "blocked" ? "failed" : outcome,
            );
        }
        return terminal.result;
      } finally {
        lifecycleBusy = false;
      }
    },
    async settle(
      input: Parameters<typeof handoff.settle>[0],
    ): Promise<ReturnType<typeof handoff.settle> | typeof stageInvalid> {
      if (lifecycleBusy) return { status: "blocked", reason: "work_contended" };
      lifecycleBusy = true;
      try {
        if (dockerStart?.status === "saved") return stageInvalid;
        if (
          !hostStarted &&
          input.cleanup === "confirmed" &&
          (input.outcome === "failed" || input.outcome === "cancelled")
        ) {
          const outcome = input.outcome;
          return hostCleanup
            ? await finishWithoutDocker(() =>
                hostCleanup.settleBeforeHost(outcome),
              )
            : handoff.settle({ cleanup: "unconfirmed" });
        }
        if (!handoff.launch.assertLive()) {
          if (
            hostStarted &&
            !host &&
            !hostOnlyCleanupReceipt &&
            !hostCleanupUnknown
          )
            return handoff.settle({ cleanup: "unconfirmed" });
          if (
            (!host && !hostOnlyCleanupReceipt) ||
            !hostCleanup ||
            hostCleanupUnknown
          )
            return { status: "blocked", reason: "not_authorized" };
          // 元Hostを回収する。呼出値は、認可失効後の結果や未発行の根拠に使わない。
          if (!cleanupHost()) return retainHostFailure().settlement;
          if (!dockerStartRecordAttempted && hostOnlyCleanupReceipt) {
            const receipt = hostOnlyCleanupReceipt;
            const outcome = hostSignal?.aborted ? "cancelled" : "failed";
            return await finishWithoutDocker(() =>
              hostCleanup.settleWithoutDocker(receipt, outcome),
            );
          }
          return handoff.settle({ cleanup: "unconfirmed" });
        }
        if (hostCleanupUnknown || input.cleanup !== "confirmed")
          return handoff.settle({ cleanup: "unconfirmed" });
        if (!cleanupHost()) return retainHostFailure().settlement;
        if (
          hostCleanup &&
          hostOnlyCleanupReceipt &&
          !dockerStartRecordAttempted &&
          (input.outcome === "failed" || input.outcome === "cancelled")
        ) {
          const receipt = hostOnlyCleanupReceipt;
          const outcome = input.outcome;
          return await finishWithoutDocker(() =>
            hostCleanup.settleWithoutDocker(receipt, outcome),
          );
        }
        return await finishWithoutDocker(() => {
          const result = handoff.settle(input);
          if (result.status === "blocked" && result.reason === "not_authorized")
            return {
              result: handoff.settle({ cleanup: "unconfirmed" }),
              contended: false,
            };
          return {
            result,
            contended:
              result.status === "blocked" && result.reason === "work_contended",
          };
        });
      } finally {
        lifecycleBusy = false;
      }
    },
  });
  const {
    recordDockerCheckpoint,
    prepareDockerSettlement,
    finishDocker,
    ...preparedAttempt
  } = operation;
  let notificationsBound = false;
  let preparedExecution:
    | Readonly<{
        executor: Executor<"attempt">;
        operationId: string;
        provider: ExecutionSelection["provider"];
        homeCurrent: () => boolean;
        stage?: Readonly<{
          role: "executor" | "reviewer";
          round: number;
          withheldFileCount: number;
        }>;
      }>
    | undefined;
  /** 元の保存定義・送信方針・マウントから編集段の技術計画を作って開始記録だけを保存する。 */
  const prepareTaskDocker = (
    selection: ExecutionSelection,
    providerHome: ProviderHome,
    stage?: Readonly<{
      round: number;
      initialSelections?: TaskExecutionSelections;
    }>,
  ) => {
    const blocked = {
      status: "blocked",
      reason: "work_task_docker_plan_unavailable",
    } as const;
    if (hostSignal?.aborted || hostCleanupUnknown) return blocked;
    if (
      !executionMount ||
      !hostSignal ||
      lifecycleBusy ||
      (dockerStart && (!stage || !releasedStage))
    )
      return stageInvalid;
    const role =
      selection.role === "executor"
        ? "executor"
        : stage && selection.role === "independent_reviewer"
          ? "reviewer"
          : null;
    if (
      !role ||
      (stage &&
        !dockerStart &&
        (role !== "executor" ||
          stage.round !== (handoff.reviewResume?.nextRound ?? 0)))
    )
      return stageInvalid;
    const initialSelections = stage?.initialSelections;
    if (stage && !stageSelections) {
      const pair = initialSelections;
      if (
        pair?.reviewer.role !== "independent_reviewer" ||
        pair.reviewer.source === "explicit" ||
        pair.executor.configIdentity !== pair.reviewer.configIdentity ||
        pair.executor.catalogIdentity !== pair.reviewer.catalogIdentity ||
        pair.executor.workType !== pair.reviewer.workType ||
        !isDeepStrictEqual(pair.executor, selection)
      )
        return stageInvalid;
    } else if (
      stage &&
      (initialSelections ||
        !isDeepStrictEqual(stageSelections?.[role], selection))
    ) {
      return stageInvalid;
    }
    let correctionSource: typeof releasedStage;
    if (stage && releasedStage) {
      const prior = releasedStage;
      if (
        prior.completion.status !== "completed" ||
        (role === "reviewer"
          ? prior.role !== "executor" || stage.round !== prior.round
          : prior.role !== "reviewer" ||
            stage.round !== prior.round + 1 ||
            !prior.reviewed ||
            latestReview?.decision !== "changes_requested" ||
            latestReview.findingCount === 0 ||
            prior.withheldFileCount !== 0 ||
            remediationIssued.has(prior.reference))
      )
        return stageInvalid;
      if (role === "executor") correctionSource = prior;
    }
    lifecycleBusy = true;
    const { managementCapability, mountCapability } = executionMount;
    let packet: ReturnType<typeof issueProviderTaskPacket> = null;
    let plan: ReturnType<typeof prepareProviderAttempt>;
    let sendCurrent: () => boolean;
    let withheldFileCount = 0;
    try {
      const source = bindWorkExternalSendPolicySource(managementCapability);
      if (!source) return blocked;
      const policy = resolveExternalSendPolicy(managementCapability, source);
      if (policy?.status !== "resolved") return blocked;
      const provider = selection.provider;
      const definition = handoff.definition;
      const reviewerReadProjection =
        role === "reviewer"
          ? prepareReviewerWorkspace(
              source,
              managementCapability,
              mountCapability,
            )
          : null;
      if (role === "reviewer" && !reviewerReadProjection)
        return {
          ...blocked,
          reason: "reviewer_read_projection_failed",
        } as const;
      withheldFileCount = reviewerReadProjection?.withheldFileCount ?? 0;
      let remediation: ReturnType<typeof registerTaskRemediation> = null;
      if (correctionSource) {
        const { completion, reference, round } = correctionSource;
        const findings = completion.reviewFindings;
        if (!findings?.length || findings.length !== latestReview?.findingCount)
          return stageInvalid;
        remediation = registerTaskRemediation(
          completion.operationId,
          round,
          findings,
        );
        if (!remediation) return stageInvalid;
        remediationIssued.add(reference);
      } else if (stage && !dockerStart && handoff.reviewResume) {
        const scope =
          verifyOwnedOperationManagementCapability(managementCapability);
        if (!scope) return stageInvalid;
        remediation = registerTaskRemediation(
          scope.operationId,
          handoff.reviewResume.nextRound - 1,
          handoff.reviewResume.findings,
        );
        if (!remediation) return stageInvalid;
      }
      packet = issueProviderTaskPacket(
        managementCapability,
        source,
        provider,
        role,
        stage?.round ?? 0,
        policy.capability,
        remediation,
        selection,
        {
          objective: definition.instruction,
          acceptanceCriteria: definition.acceptanceCriteria,
          allowedPaths: definition.allowedPaths,
          readPaths: definition.readPaths,
          reviewerReadProjection,
          ...(mergeConflictPaths && { mergeConflictPaths }),
        },
      );
      if (packet?.status !== "issued") return blocked;
      plan = prepareProviderAttempt(provider, {
        purpose: "task",
        managementCapability,
        mountCapability,
        providerHome,
        taskAttempt: stage?.round ?? 0,
        recoveryCorrelationId: stage ? handoff.item.attemptId : null,
        consumer: "coordinator",
        packetCapability: packet.useCapability,
        packetRef: packet.taskPacketRef,
      });
      if (plan.status !== "prepared")
        return { ...blocked, reason: plan.reason };
      sendCurrent = () =>
        !hostSignal?.aborted &&
        handoff.launch.assertLive() &&
        !!verifyExternalSendPolicy(
          policy.capability,
          managementCapability,
          source,
        );
    } catch {
      return blocked;
    } finally {
      if (packet?.status === "issued")
        revokeProviderTaskPacket(
          packet.controlCapability,
          managementCapability,
        );
      lifecycleBusy = false;
    }
    const saved = savePreparedTaskStart(
      plan.plan,
      sendCurrent,
      stage !== undefined,
    );
    if (saved.status === "recorded") {
      notificationsBound = false;
      // 次の是正を発行するなら、直前レビューはもう最終周ではない。
      if (role === "executor" && stage && stage.round > 0)
        latestReviewDetails = undefined;
      if (initialSelections)
        stageSelections = Object.freeze({
          executor: Object.freeze({ ...initialSelections.executor }),
          reviewer: Object.freeze({ ...initialSelections.reviewer }),
        });
      const {
        executor,
        provider,
        providerHomeSourcePath,
        providerHomeIdentityHash,
        stableLogicalHomeBindingHash,
      } = plan.plan;
      preparedExecution = {
        executor,
        operationId: plan.plan.operationId,
        provider,
        ...(stage && {
          stage: { role, round: stage.round, withheldFileCount },
        }),
        homeCurrent: () => {
          const observed = inspectWindowsProviderHomeCandidate(provider);
          const home = observed.providerHome;
          return (
            observed.status === "candidate" &&
            home !== null &&
            home.providerHomeSourcePath === providerHomeSourcePath &&
            home.providerHomeIdentityHash === providerHomeIdentityHash &&
            home.stableLogicalHomeBindingHash === stableLogicalHomeBindingHash
          );
        },
      };
      return stage ? { ...saved, withheldFileCount } : saved;
    }
    return saved;
  };
  /** Executorの元通知から同じ保存版への接続。起動・マウント権限は発行しない。 */
  const bindDockerNotifications = (
    verifyStart?: () => boolean,
    homeCurrent?: () => boolean,
    stagePlan = preparedExecution?.stage,
  ) => {
    if (!dockerTargetReady || notificationsBound || lifecycleBusy) return null;
    const startRecord = dockerStart;
    const staged = reviewStages;
    lifecycleBusy = true;
    try {
      if (
        !handoff.launch.assertLive() ||
        !taskSendCurrent?.() ||
        (verifyStart && !verifyStart())
      )
        return null;
      notificationsBound = true;
    } catch {
      return null;
    } finally {
      lifecycleBusy = false;
    }
    let after: AttemptTerminalObservation | undefined;
    let conflicting = false;
    const requireSaved = (saved: boolean) => {
      if (!saved) throw Error("work_docker_checkpoint_unconfirmed");
    };
    const requireCurrentStage = () =>
      requireSaved(dockerStart === startRecord && !releasedStage);
    const saveResourceNotification = (
      event: "submission" | "identified" | "receipt",
      key: string,
      resources: unknown,
    ) => {
      // 外側の値を展開する前に捕捉する。内側の資源の検査は保存側が担う。
      const captured = snapshotPlainRecord(
        resources,
        dockerResourceNotificationKeys,
      );
      requireSaved(
        captured !== null &&
          recordDockerCheckpoint({
            kind: event === "submission" ? "resource" : "resource_observation",
            value: { ...captured, event, key },
          }),
      );
    };
    const callbacks = Object.freeze({
      onCommandSubmitting(purpose, resources) {
        requireCurrentStage();
        if (purpose === "start_subscription_auth_probe_attached")
          requireSaved(
            (!homeCurrent || homeCurrent()) && taskSendCurrent?.() === true,
          );
        if (purpose.startsWith("create_"))
          saveResourceNotification("submission", purpose, resources);
        if (
          homeCurrent &&
          (purpose === "create_subscription_auth_probe" ||
            purpose === "create_provider")
        )
          requireSaved(homeCurrent());
      },
      onResourceIdentified(key, resources) {
        requireCurrentStage();
        saveResourceNotification("identified", key, resources);
      },
      onResourceCreated(purpose, _dockerId, resources) {
        requireCurrentStage();
        saveResourceNotification("receipt", purpose, resources);
      },
      onCommandNotIssued(purpose) {
        requireCurrentStage();
        if (purpose.startsWith("create_"))
          requireSaved(
            recordDockerCheckpoint({
              kind: "resource_not_issued",
              value: purpose,
            }),
          );
      },
      onProviderSubmitting() {
        requireCurrentStage();
        requireSaved(
          (!homeCurrent || homeCurrent()) && taskSendCurrent?.() === true,
        );
        requireSaved(
          recordDockerCheckpoint({
            kind: "provider_submitting",
            value: null,
          }),
        );
        requireSaved(taskSendCurrent?.() === true);
      },
      onResourcesClosed(before) {
        requireCurrentStage();
        requireSaved(
          verifyWorkDockerResourcesClosed(host, dockerCheckpoint, before),
        );
        requireSaved(
          before.resources !== null &&
            recordDockerCheckpoint({
              kind: "cleanup",
              value: {
                snapshot: before.resourceSnapshot,
                observations: before.resources,
              },
            }),
        );
        requireSaved(prepareDockerSettlement(before));
      },
      onCleanupCompleted(observed) {
        if (after !== undefined && after !== observed) conflicting = true;
        after = observed;
      },
    } satisfies ExecutorCallbacks<"attempt">);
    return Object.freeze({
      callbacks,
      finish(completion: object) {
        const blocked = {
          status: "blocked",
          reason: "work_docker_completion_unavailable",
        } as const;
        if (conflicting || !after || dockerStart !== startRecord)
          return blocked;
        if (!staged) return finishDocker(after, completion);
        const token = dockerSettlement;
        if (!host || !hostCleanup || !token || !stagePlan || lifecycleBusy)
          return blocked;
        lifecycleBusy = true;
        try {
          const finished = finishWorkDockerStageResources(
            host,
            token,
            after,
            completion,
            hostCleanup.isCurrent,
          );
          if (finished.status === "released") {
            if (releasedStage) {
              return releasedStage.completion === completion &&
                releasedStage.after === after
                ? ({
                    status: "stage_released",
                    reference: releasedStage.reference,
                  } as const)
                : blocked;
            }
            // 解放時に元通知と照合済みの結果だけを採用する。利用側は判定を指定しない。
            const result = completion as CompletionResult<"attempt">;
            const review =
              stagePlan.role === "reviewer"
                ? readWorkReviewSummary(result, stagePlan.round)
                : undefined;
            if (review) {
              latestReview = review;
              latestReviewDetails =
                readWorkReviewDetails(result, after) ?? undefined;
            }
            const reference = Object.freeze({});
            releasedStage = {
              token,
              reference,
              after,
              completion: result,
              role: stagePlan.role,
              round: stagePlan.round,
              reviewed: !!review,
              withheldFileCount: stagePlan.withheldFileCount,
            };
            return { status: "stage_released", reference } as const;
          }
          if (finished.status === "release_unconfirmed")
            dockerFailure = finished.failure;
          if (
            finished.status === "release_unconfirmed" ||
            finished.status === "release_blocked"
          )
            return retainHostFailure().settlement;
          return blocked;
        } finally {
          lifecycleBusy = false;
        }
      },
    });
  };
  return Object.freeze({
    ...preparedAttempt,
    prepareTaskDocker,
    publishReviewDecision,
    bindDockerNotifications: () => bindDockerNotifications(),
    finishReviewedTask(
      reference: object,
      outcome: ReviewedSettlement["outcome"],
      roundLimit?: number,
      reviewRejected?: true,
    ) {
      const released = releasedStage;
      if (
        released?.reference !== reference ||
        (outcome === "paused") !== (roundLimit !== undefined) ||
        (outcome === "completed" &&
          (!released.reviewed || latestReview?.decision !== "approved")) ||
        (outcome === "failed" && latestReview?.decision === "approved") ||
        (reviewRejected &&
          (outcome !== "failed" ||
            !released.reviewed ||
            latestReview?.decision !== "changes_requested")) ||
        (outcome === "paused" &&
          (!released.reviewed ||
            latestReview?.decision !== "changes_requested" ||
            latestReview.findingCount === 0 ||
            released.withheldFileCount !== 0))
      )
        return stageInvalid;
      let pause: ReviewedSettlement["pause"];
      if (roundLimit !== undefined) {
        const findings = released.completion.reviewFindings;
        if (
          !Number.isSafeInteger(roundLimit) ||
          roundLimit < 1 ||
          !latestReview ||
          latestReview.roundCount < roundLimit ||
          latestReview.roundCount % roundLimit !== 0 ||
          !stageSelections ||
          !findings?.length ||
          findings.length !== latestReview.findingCount
        )
          return stageInvalid;
        if (
          findings.some(
            ({ criterionNumber }) =>
              criterionNumber > handoff.definition.acceptanceCriteria.length,
          )
        ) {
          outcome = "failed";
        } else if (
          findings.some(
            ({ path, message }) =>
              containsRecognizedSecretMaterial(path, "") ||
              containsRecognizedSecretMaterial(null, message),
          )
        ) {
          outcome = "failed";
          reviewRejected = true;
        } else {
          pause = { roundLimit, selections: stageSelections, findings };
        }
      }
      const settled = finishDocker(released.after, released.completion, {
        outcome,
        ...(latestReview && { review: latestReview }),
        ...(latestReviewDetails && { details: latestReviewDetails }),
        ...(pause && { pause }),
        ...(reviewRejected && { reviewRejected }),
      });
      if (settled.status !== "settled" || settled.state !== "paused")
        return settled;
      const decision = publishReviewDecision();
      return decision.status === "saved" || decision.status === "created"
        ? { ...settled, decisionId: decision.decision.id }
        : {
            ...settled,
            decisionPublication: "unconfirmed" as const,
            ...(decision.status === "blocked" &&
              decision.reason === "lock_contended" && {
                decisionPublicationContended: true as const,
              }),
          };
    },
    /** 同じ保存版の技術実行を一度だけ開始し、元完了から終端保存へ進む。 */
    startTaskDocker() {
      const prepared = preparedExecution;
      const signal = hostSignal;
      const mount = executionMount;
      const blocked = (reason: string) => ({
        status: "blocked" as const,
        reason,
        recoveryId: operation.observeDockerRecoveryId(),
      });
      const owned = host;
      if (lifecycleBusy || notificationsBound)
        return blocked(stageInvalid.reason);
      if (
        !prepared ||
        !signal ||
        !mount ||
        !owned ||
        !dockerTargetReady ||
        dockerStart?.status !== "saved"
      )
        return blocked("work_docker_start_unavailable");
      const saved = dockerStart;
      const { executor, homeCurrent } = prepared;
      // 同じ保存版を二度起動しない。外部処置のない現在確認でも再入場を許さない。
      preparedExecution = undefined;
      const notifications = bindDockerNotifications(
        () =>
          !signal.aborted &&
          homeCurrent() &&
          verifyWorkDockerStartRecord(owned, saved),
        homeCurrent,
        prepared.stage,
      );
      if (!notifications || signal.aborted)
        return blocked("work_docker_start_unavailable");
      const managementCapability = mount.managementCapability;
      const recoveryId = saved.record.operation.recoveryId;
      if (exactRepository && requiredOrigin !== undefined) {
        recordTerminalActivity = prepareWorkAttemptActivityRecording(
          exactRepository,
          {
            operationId: prepared.operationId,
            ...handoff.item,
            objectiveId:
              requiredOrigin === "standalone"
                ? null
                : requiredOrigin.objectiveId,
          },
        );
      }
      const reference = Object.freeze({
        recoveryId,
        recoveryCapability: Object.freeze({}),
      });
      let started: StartResult<"attempt"> | undefined;
      let cancelDelivered = false;
      let executionEnded = false;
      // 同期の開始通知内で取消されても、元Controlを受け取った後に一度だけ配送する。
      const cancel = () => {
        if (executionEnded || cancelDelivered || started?.status !== "started")
          return;
        cancelDelivered = true;
        void executor
          .cancel({
            controlCapability: started.controlCapability,
            managementCapability,
          })
          .catch(() => {});
      };
      signal.addEventListener("abort", cancel, { once: true });
      if (signal.aborted || isExecutionProcessPoisoned()) {
        signal.removeEventListener("abort", cancel);
        return blocked("work_docker_start_unavailable");
      }
      try {
        started = executor.start({
          managementCapability,
          reference,
          callbacks: Object.freeze({
            ...notifications.callbacks,
            onDiagnostic(notice) {
              const stage = prepared.stage;
              if (
                !stage ||
                dockerStart !== saved ||
                notice.operationId !== prepared.operationId ||
                notice.provider !== prepared.provider ||
                notice.taskRole !== stage.role ||
                (notice.event === "coordinator_provider_boundary_settled" &&
                  notice.recoveryId !== recoveryId)
              )
                return;
              // 旧実行と同じ非機密の技術診断。応答や保存・回収の確定には使わない。
              void writeWorkLifecycleNotice({
                ...notice,
                taskAttempt: stage.round,
                recoveryCorrelationId: handoff.item.attemptId,
              }).catch(() => {});
            },
          } satisfies ExecutorCallbacks<"attempt">),
        });
      } catch {
        // 起動呼出し後の例外を未発行や清掃済みとみなさない。
      }
      if (started?.status !== "started") {
        signal.removeEventListener("abort", cancel);
        if (
          started?.reason ===
          "docker_process_controller_home_lock_descriptor_close_unconfirmed"
        )
          poisonExecutionProcessAfterCleanupUnknown();
        return blocked(started?.reason ?? "work_docker_start_unconfirmed");
      }
      if (signal.aborted) cancel();
      const { finish } = notifications;
      type Settlement =
        | Exclude<ReturnType<typeof finish>, { status: "stage_released" }>
        | (Extract<ReturnType<typeof finish>, { status: "stage_released" }> & {
            result: CompletionResult<"attempt">;
          });
      let retry:
        | Readonly<{
            kind: "contention" | "docker_terminal";
            save: () => Settlement;
          }>
        | undefined;
      const saveTerminal = (
        result: CompletionResult<"attempt">,
      ): Settlement => {
        const settled = finish(result);
        retry =
          workSettlementContended ||
          (settled.status === "blocked" && settled.reason === "work_contended")
            ? { kind: "contention", save: () => saveTerminal(result) }
            : settled.status === "unconfirmed" &&
                "reason" in settled &&
                settled.reason === "work_docker_terminal_unconfirmed"
              ? { kind: "docker_terminal", save: () => saveTerminal(result) }
              : undefined;
        return settled.status === "stage_released"
          ? { ...settled, result }
          : settled;
      };
      const completion = started.completion
        .finally(() => {
          executionEnded = true;
          signal.removeEventListener("abort", cancel);
        })
        .then(saveTerminal)
        .catch(() => blocked("work_docker_completion_unavailable"));
      return Object.freeze({
        status: "started" as const,
        completion,
        isCancellable: () =>
          !executionEnded && !cancelDelivered && !signal.aborted,
        settlementRetryKind: () => retry?.kind,
        retrySettlement: () => retry?.save() ?? null,
      });
    },
    // 未確定ではTaskを終端せず、元の実行枠を閉じて回復参照を保全する。
    retainExecutionSlot: () => handoff.settle({ cleanup: "unconfirmed" }),
  });
}

export interface WorkAttemptTarget {
  readonly workspaceId: string;
  readonly taskId: string;
  readonly attemptId: string;
}

/** 調停全体ではなく、現在起動済みの一試行だけを通知する。 @trace ARCH-000005 */
export type ObserveObjectiveAttempt = (
  target: WorkAttemptTarget,
  isCancellable: () => boolean,
  cancel: () => boolean,
) => (() => void) | undefined;

type WorkAttemptStartRefusal =
  | Readonly<{
      status: "blocked";
      reason:
        | "not_authorized"
        | "execution_unavailable"
        | "workspace_busy"
        | "attempt_not_next"
        | "objective_paused"
        | "work_contended";
    }>
  | Readonly<{ status: "unconfirmed"; recoveryId?: string }>;

/** 起動の受付と、元の実行・回収が完了した後の結果を区別する。 @trace ARCH-000005 */
export type WorkAttemptStartResult =
  | WorkAttemptStartRefusal
  | Readonly<{
      status: "started";
      isCancellable: () => boolean;
      completion: Promise<
        Readonly<{ status: "settled" }> | WorkAttemptStartRefusal
      >;
    }>;

type WorkAttemptStartChecks = Readonly<{
  confirmPrincipal?: () => boolean;
  previousLaunchGeneration?: string | undefined;
  reviewDecisionId?: string | undefined;
  stopSettlement?: AbortSignal | undefined;
  onStarted?: (
    result: Extract<WorkAttemptStartResult, { status: "started" }>,
  ) => void;
}>;

/** 起動対象はQueue上の同じTask・Attemptに限る。Provider Home・内部Authorityは返さない。 @trace ARCH-000005 */
export async function startWorkspaceWorkAttempt(
  access: Omit<WorkHandoffAccess, "confirmWorkspace">,
  target: WorkAttemptTarget,
  signal: AbortSignal,
  checks?: WorkAttemptStartChecks,
): Promise<WorkAttemptStartResult> {
  return startVerifiedWorkspaceWorkAttempt(
    access,
    target,
    signal,
    undefined,
    checks,
  );
}

async function startVerifiedWorkspaceWorkAttempt(
  access: Omit<WorkHandoffAccess, "confirmWorkspace">,
  target: WorkAttemptTarget,
  signal: AbortSignal,
  requiredObjective?: WorkObjectiveTarget,
  checks?: WorkAttemptStartChecks,
): Promise<WorkAttemptStartResult> {
  const { taskId, attemptId, workspaceId } = target;
  const { revalidate, principalId } = access;
  const { directory } = access.root;
  const exactAccess = { root: { directory }, principalId, revalidate };
  const denied = { status: "blocked", reason: "not_authorized" } as const;
  const unavailable = {
    status: "blocked",
    reason: "execution_unavailable",
  } as const;
  const unknown = { status: "unconfirmed" } as const;
  const unconfirmed = (recoveryId: string | null | undefined) => {
    try {
      if (recoveryId && revalidate()) return { ...unknown, recoveryId };
    } catch {
      // 認可の観測不能も参照を返す根拠にしない。
    }
    return unknown;
  };
  if (signal.aborted || checks?.stopSettlement?.aborted || !revalidate())
    return denied;
  // 解放を確認できないプロセスでは新しい実行だけを止める。元の清掃・回復は止めない。
  if (isExecutionProcessPoisoned()) return unavailable;
  const observeHomes = (selections: TaskExecutionSelections) => {
    const executor = inspectWindowsProviderHomeCandidate(
      selections.executor.provider,
    );
    const reviewer =
      selections.reviewer.provider === selections.executor.provider
        ? executor
        : inspectWindowsProviderHomeCandidate(selections.reviewer.provider);
    return executor.status === "candidate" &&
      executor.providerHome &&
      reviewer.status === "candidate" &&
      reviewer.providerHome
      ? { executor: executor.providerHome, reviewer: reviewer.providerHome }
      : null;
  };
  const initialPlan = () => {
    const config = readCoordinatorConfig(directory);
    const selected = resolveRepositoryTaskSelections(directory, {});
    if (config.status !== "ready" || selected.status !== "resolved")
      return null;
    const selections = selected.value;
    const homes = observeHomes(selections);
    return homes
      ? {
          selections,
          homes,
          allowance: beginWorkReview(config.config),
          round: 0,
        }
      : null;
  };
  // 継続判断では保存した選定を使い、現在の既定値には戻らない。
  const firstPlan =
    checks?.reviewDecisionId === undefined ? initialPlan() : null;
  if (!firstPlan && checks?.reviewDecisionId === undefined) return unavailable;
  if (signal.aborted || !revalidate()) return denied;
  const prepare = async () =>
    isExecutionProcessPoisoned()
      ? unavailable
      : prepareWorkspaceWorkAttempt(
          exactAccess,
          workspaceId,
          { taskId, attemptId },
          requiredObjective ?? "standalone",
          signal,
          checks?.stopSettlement,
          requiredObjective ? checks?.confirmPrincipal : undefined,
          checks?.previousLaunchGeneration,
          checks?.reviewDecisionId,
        );
  // 調停で待ち直すのは元Attemptの引渡しだけ。ExecutorとHomeを選び直さない。
  const attempt = requiredObjective
    ? await retryCoordinationContention(
        prepare,
        signal,
        checks?.stopSettlement !== undefined,
      )
    : await prepare();
  if (attempt.status === "unconfirmed") return unconfirmed(attempt.recoveryId);
  if (attempt.status !== "prepared") {
    switch (attempt.reason) {
      case "not_authorized":
      case "workspace_busy":
      case "attempt_not_next":
      case "objective_paused":
      case "work_contended":
        return { status: "blocked", reason: attempt.reason };
      default:
        return unavailable;
    }
  }
  type RecoverySettlement = Readonly<{
    status: string;
    recoveryId?: unknown;
  }>;
  const observeAttemptRecovery = (settlement?: RecoverySettlement) => {
    try {
      return unconfirmed(
        attempt.observeDockerUncertainty()?.recoveryId ??
          attempt.observeDockerRecoveryId() ??
          attempt.observeHostRecoveryId() ??
          (settlement?.status === "unconfirmed" &&
          typeof settlement.recoveryId === "string"
            ? settlement.recoveryId
            : undefined),
      );
    } catch {
      return unknown;
    }
  };
  const retainAttemptRecovery = (
    previous?: RecoverySettlement,
    deniedWhenAlreadyClosed?: typeof denied,
  ) => {
    // 同じ枠が既に終了していれば stale_launch になり、元の参照を使う。
    const retained = attempt.retainExecutionSlot();
    if (deniedWhenAlreadyClosed && retained.status === "blocked")
      return deniedWhenAlreadyClosed;
    return observeAttemptRecovery(
      retained.status === "unconfirmed" ? retained : previous,
    );
  };
  const finishWithoutStart = async (
    blocked: typeof denied | typeof unavailable = unavailable,
  ) => {
    const result = await attempt.settle({
      cleanup: "confirmed",
      outcome: signal.aborted ? "cancelled" : "failed",
    });
    return result.status === "settled" ||
      (blocked === denied &&
        result.status === "blocked" &&
        result.reason === "not_authorized")
      ? blocked
      : retainAttemptRecovery(result);
  };
  try {
    const resumed = attempt.reviewResume;
    const resumedPlan = () => {
      if (!resumed) return null;
      const { selections, nextRound, roundLimit } = resumed;
      const homes = observeHomes(selections);
      const allowance = extendWorkReview(
        { roundLimit, stopAfterRound: nextRound - 1 },
        nextRound - 1,
      );
      return homes && allowance
        ? { selections, homes, allowance, round: nextRound }
        : null;
    };
    const plan = resumed ? resumedPlan() : firstPlan;
    if (!plan) return await finishWithoutStart();
    const { selections, homes, allowance, round } = plan;
    // 待機後の本人確認は短期保存ロックの外で行い、失効なら起動しない。
    let principalCurrent = true;
    try {
      principalCurrent = checks?.confirmPrincipal?.() ?? true;
    } catch {
      principalCurrent = false;
    }
    if (!principalCurrent) return await finishWithoutStart(denied);
    const host = attempt.openHost(signal);
    if (host.status === "unconfirmed")
      return observeAttemptRecovery(host.settlement);
    if (host.status !== "opened") return await finishWithoutStart();
    const mount = attempt.prepareExecutionMount();
    if (mount.status === "unconfirmed")
      return observeAttemptRecovery(mount.settlement);
    if (mount.status !== "prepared") return await finishWithoutStart();
    const startStage = (
      stage: WorkReviewStage,
      initialSelections?: TaskExecutionSelections,
    ) => {
      const home = homes[stage.role];
      if (signal.aborted || isExecutionProcessPoisoned())
        return { status: "not_started" } as const;
      const prepared = attempt.prepareTaskDocker(selections[stage.role], home, {
        round: stage.round,
        ...(initialSelections && { initialSelections }),
      });
      if (prepared.status === "unconfirmed")
        return {
          status: "unconfirmed",
          result: observeAttemptRecovery(prepared.settlement),
        } as const;
      if (prepared.status !== "recorded")
        return { status: "not_started" } as const;
      const launched = attempt.startTaskDocker();
      if (launched.status !== "started")
        return {
          status: "unconfirmed",
          result: retainAttemptRecovery(),
        } as const;
      const completion = launched.completion.then(async (first) => {
        // 待ち直すのは元完了の保存だけ。起動や収集を繰り返さない。
        const observed = await retryWorkspaceOperation(
          first,
          [0, 25, 100],
          () => launched.settlementRetryKind() === "docker_terminal",
          launched.retrySettlement,
        );
        const result = await retryWorkTerminalSave(
          observed,
          () => launched.settlementRetryKind() === "contention",
          launched.retrySettlement,
          checks?.stopSettlement,
        );
        if (result.status !== "stage_released")
          return {
            status: "unconfirmed" as const,
            result: retainAttemptRecovery(
              result,
              result.status === "blocked" && result.reason === "not_authorized"
                ? denied
                : undefined,
            ),
          };
        if (!signal.aborted)
          reportWorkStage(
            selections[stage.role].provider,
            attempt.item.attemptId,
            stage,
            result.result,
          );
        const review =
          stage.role === "reviewer"
            ? readWorkReviewSummary(result.result, stage.round)
            : undefined;
        const { status } = result.result;
        return {
          status: "released" as const,
          reference: result.reference,
          outcome:
            status === "completed" || status === "cancelled"
              ? status
              : ("failed" as const),
          withheldFileCount:
            "withheldFileCount" in prepared ? prepared.withheldFileCount : 0,
          ...(review && { review }),
        };
      });
      return { status: "started", completion } as const;
    };
    const initial = { role: "executor", round } as const;
    const first = startStage(initial, selections);
    if (first.status === "not_started") return await finishWithoutStart();
    if (first.status === "unconfirmed") return first.result;
    const review = runWorkReview(
      initial,
      first,
      allowance,
      signal,
      startStage,
      async (reference, outcome, roundLimit, reviewRejected) => {
        const finish = () =>
          attempt.finishReviewedTask(
            reference,
            outcome,
            roundLimit,
            reviewRejected,
          );
        // 全段階の終端を同じ完了通知・清掃結果で読み戻す。再起動や再清掃はしない。
        const observed = await retryWorkspaceOperation(
          finish(),
          [0, 25, 100],
          (value) =>
            value.status === "unconfirmed" &&
            "reason" in value &&
            value.reason === "work_docker_terminal_unconfirmed",
          finish,
          checks?.stopSettlement,
        );
        const result = await retryWorkTerminalSave(
          observed,
          (value) =>
            value.status === "blocked" && value.reason === "work_contended",
          finish,
          checks?.stopSettlement,
        );
        if (result.status !== "settled")
          return retainAttemptRecovery(
            result,
            result.status === "blocked" && result.reason === "not_authorized"
              ? denied
              : undefined,
          );
        if (
          "decisionPublication" in result &&
          result.decisionPublication === "unconfirmed"
        ) {
          if (
            !("decisionPublicationContended" in result) ||
            !result.decisionPublicationContended
          )
            return observeAttemptRecovery();
          // 対象の決定済みIDで公開だけを待ち直す。試行も実行枠も取り直さない。
          const published = await retryWorkspaceOperation<
            ReturnType<typeof attempt.publishReviewDecision>
          >(
            { status: "blocked", reason: "lock_contended" },
            [25, 100, 250, 500],
            (value) =>
              value.status === "blocked" && value.reason === "lock_contended",
            attempt.publishReviewDecision,
            checks?.stopSettlement,
          );
          if (published.status !== "saved" && published.status !== "created")
            return observeAttemptRecovery();
        }
        const settled = Object.freeze({ status: "settled" } as const);
        const completion = workAttemptCompletions.get(result);
        if (completion) workAttemptCompletions.set(settled, completion);
        return settled;
      },
    );
    const started = Object.freeze({
      status: "started" as const,
      isCancellable: review.isCancellable,
      completion: review.completion.catch(() => retainAttemptRecovery()),
    });
    try {
      checks?.onStarted?.(started);
    } catch {
      // 起動通知の利用側が失敗しても、元の完了を呼出し側から隠さない。
    }
    return started;
  } catch {
    // 起動経路の例外は発行なしとも確定済みともみなさない。
    return retainAttemptRecovery();
  }
}

async function retryWorkspaceOperation<T>(
  first: T,
  delays: Iterable<number>,
  canRetry: (result: T, milliseconds: number) => boolean,
  run: () => T | Promise<T> | null,
  signal?: AbortSignal,
): Promise<T> {
  let result = first;
  for (const milliseconds of delays) {
    if (signal?.aborted || !canRetry(result, milliseconds)) break;
    if (milliseconds > 0) {
      try {
        await delay(milliseconds, undefined, { signal });
      } catch (error) {
        if (!signal?.aborted) throw error;
        break;
      }
    }
    if (signal?.aborted) break;
    const pending = run();
    const retried = pending instanceof Promise ? await pending : pending;
    if (retried === null) break;
    result = retried;
  }
  return result;
}

/** 元の結果だけを再保存する。待機所有者がいる場合はその終了通知まで待ち直す。 */
function retryWorkTerminalSave<T>(
  first: T,
  isContended: (result: T) => boolean,
  save: () => T | null,
  stopSettlement?: AbortSignal,
): Promise<T> {
  function* delays() {
    yield* [0, 25, 100, 250, 500];
    if (stopSettlement) for (;;) yield 1000;
  }
  return retryWorkspaceOperation(
    first,
    delays(),
    isContended,
    save,
    stopSettlement,
  );
}

/** 新しい引渡しの待機だけを調停の取消で止める。 @trace ARCH-000005 */
async function retryCoordinationContention<
  T extends { status: string; reason?: string },
>(
  run: () => T | Promise<T>,
  signal: AbortSignal,
  ownerWaits = false,
  confirmPrincipal?: () => boolean,
) {
  const contended = (result: { status: string; reason?: string }) =>
    result.status === "blocked" &&
    (result.reason === "workspace_busy" || result.reason === "work_contended");
  function* delays() {
    yield* [25, 100, 250];
    if (ownerWaits) for (;;) yield 1000;
  }
  const denied = { status: "blocked", reason: "not_authorized" } as const;
  const authorizedRun = () => {
    try {
      if (confirmPrincipal?.() === false) return denied;
    } catch {
      return denied;
    }
    return run();
  };
  const result = await retryWorkspaceOperation(
    await authorizedRun(),
    delays(),
    contended,
    authorizedRun,
    signal,
  );
  return signal.aborted && contended(result)
    ? ({ status: "blocked", reason: "cancelled" } as const)
    : result;
}

/** 確定した先頭から同じWorkspaceのTaskだけを順に起動する。 @trace ARCH-000005 */
export function coordinateWorkspaceObjective(
  access: Omit<WorkHandoffAccess, "confirmWorkspace">,
  input: ObjectiveCoordination,
  signal: AbortSignal,
  confirmNextStart: () => boolean = () => true,
  observeAttempt?: ObserveObjectiveAttempt,
  stopSettlement?: AbortSignal,
) {
  return runWorkspaceObjective(
    access,
    input,
    signal,
    confirmNextStart,
    "start",
    observeAttempt,
    undefined,
    stopSettlement,
  );
}

/** 元の調停の保存済み末尾からだけ継続する。 @trace ARCH-000005 */
type RequestedObjectiveAttempt = Pick<
  WorkAttemptTarget,
  "taskId" | "attemptId"
> &
  Readonly<{ previousLaunchGeneration?: string; reviewDecisionId?: string }>;

export function continueWorkspaceObjective(
  access: Omit<WorkHandoffAccess, "confirmWorkspace">,
  input: ObjectiveCoordination,
  signal: AbortSignal,
  confirmNextStart: () => boolean = () => true,
  observeAttempt?: ObserveObjectiveAttempt,
  requestedAttempt?: RequestedObjectiveAttempt,
  stopSettlement?: AbortSignal,
) {
  return runWorkspaceObjective(
    access,
    input,
    signal,
    confirmNextStart,
    "continue",
    observeAttempt,
    requestedAttempt,
    stopSettlement,
  );
}

async function runWorkspaceObjective(
  access: Omit<WorkHandoffAccess, "confirmWorkspace">,
  input: ObjectiveCoordination,
  cancellation: AbortSignal,
  confirmNextStart: () => boolean,
  mode: "start" | "continue",
  observeAttempt?: ObserveObjectiveAttempt,
  requestedAttempt?: RequestedObjectiveAttempt,
  stopSettlement?: AbortSignal,
) {
  const signal = stopSettlement
    ? AbortSignal.any([cancellation, stopSettlement])
    : cancellation;
  const ownerWaits = stopSettlement !== undefined;
  const { objectiveId, workspaceId } = input;
  const first = { ...input.first };
  const coordination = { objectiveId, workspaceId, first };
  const { principalId, revalidate } = access;
  let placementCurrent: (() => boolean) | undefined;
  const exactAccess = {
    root: { directory: access.root.directory },
    principalId,
    revalidate: () => revalidate() && (placementCurrent?.() ?? true),
  };
  const schedulingAccess = {
    ...exactAccess,
    // 調停の取消は後続の書込みを止める。開始済みAttemptの後処理へ持ち込まない。
    revalidate: () => !signal.aborted && exactAccess.revalidate(),
  };
  const cancelled = { status: "blocked", reason: "cancelled" } as const;
  let item = first;
  const requested = requestedAttempt && {
    taskId: requestedAttempt.taskId,
    attemptId: requestedAttempt.attemptId,
  };
  const previousLaunchGeneration = requestedAttempt?.previousLaunchGeneration;
  if (mode === "continue") {
    if (signal.aborted) return cancelled;
    const root = exactAccess.root.directory;
    const verifyRoot = captureExecutionDirectory(root);
    const verifyWorktree =
      workspaceId === "direct"
        ? verifyRoot
        : captureExecutionDirectory(
            path.join(root, workspaceWorktreeTarget(workspaceId).relativePath),
          );
    if (!verifyRoot || !verifyWorktree)
      return { status: "blocked", reason: "execution_unavailable" } as const;
    placementCurrent = () => verifyRoot() && verifyWorktree();
    if (requested) item = requested;
    else {
      const tail = await retryCoordinationContention(
        () =>
          readAuthorizedWorkObjectiveContinuation(
            schedulingAccess,
            coordination,
          ),
        signal,
        ownerWaits,
        confirmNextStart,
      );
      if (tail.status !== "available") return tail;
      switch (tail.value.kind) {
        case "in_progress":
          return { status: "blocked", reason: "attempt_in_progress" } as const;
        case "inactive":
          return { status: "blocked", reason: "objective_inactive" } as const;
        case "unsuccessful":
          return { status: "blocked", reason: "task_unsuccessful" } as const;
        default: {
          const seed = tail.value;
          const selected = await retryCoordinationContention(
            () =>
              seed.kind === "advance"
                ? advanceAuthorizedWorkObjective(
                    schedulingAccess,
                    coordination,
                    seed.completion,
                  )
                : resumeAuthorizedWorkObjectiveAttempt(
                    schedulingAccess,
                    coordination,
                    seed.item,
                  ),
            signal,
            ownerWaits,
            confirmNextStart,
          );
          if (selected.status !== "queued") return selected;
          item = { taskId: selected.taskId, attemptId: selected.attemptId };
        }
      }
    }
  }
  for (;;) {
    if (signal.aborted) return cancelled;
    const target = { ...item, workspaceId };
    const cancellation = new AbortController();
    const attemptSignal = AbortSignal.any([signal, cancellation.signal]);
    const started = confirmNextStart()
      ? await startVerifiedWorkspaceWorkAttempt(
          exactAccess,
          target,
          attemptSignal,
          item === requested && previousLaunchGeneration === undefined
            ? { ...coordination, firstLaunch: true }
            : coordination,
          {
            confirmPrincipal: confirmNextStart,
            stopSettlement,
            ...(item === requested && {
              previousLaunchGeneration,
              reviewDecisionId: requestedAttempt?.reviewDecisionId,
            }),
          },
        )
      : ({ status: "blocked", reason: "not_authorized" } as const);
    if (started.status !== "started")
      return started.status === "unconfirmed" || !signal.aborted
        ? started
        : cancelled;
    const isCancellable = () =>
      !attemptSignal.aborted && started.isCancellable();
    let unobserve: (() => void) | undefined;
    let terminal: Awaited<typeof started.completion>;
    try {
      try {
        unobserve = observeAttempt?.(target, isCancellable, () => {
          if (!isCancellable()) return false;
          cancellation.abort();
          return true;
        });
      } finally {
        // 登録側が失敗しても、実行の終了・保存を待たずに調停を返さない。
        terminal = await started.completion;
      }
    } finally {
      unobserve?.();
    }
    if (terminal.status !== "settled") return terminal;
    if (signal.aborted) return cancelled;
    const completion = workAttemptCompletions.get(terminal);
    if (!completion)
      return { status: "blocked", reason: "task_unsuccessful" } as const;
    placementCurrent ??= completion.placementCurrent;
    const next = await retryCoordinationContention(
      () =>
        advanceAuthorizedWorkObjective(
          schedulingAccess,
          coordination,
          completion.attempt,
        ),
      signal,
      ownerWaits,
      confirmNextStart,
    );
    if (next.status !== "queued") return next;
    item = { taskId: next.taskId, attemptId: next.attemptId };
  }
}
