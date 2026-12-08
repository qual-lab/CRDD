/**
 * 実行側が使う作業領域の状態と受入条件を扱う。
 * @responsibility 実行先と既存の採用結果を現在の状態に照合する。
 * @trace ARCH-000004, ARCH-000005
 */
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { readCoordinatorConfig } from "@qual-lab/crdd-configuration-model";
import {
  advanceAuthorizedWorkObjective,
  type ExecutionSelection,
  isStorageContention,
  type ObjectiveCoordination,
  prepareAuthorizedWorkHandoff,
  publishPausedWorkReviewDecision,
  readAuthorizedWorkObjectiveContinuation,
  resumeAuthorizedWorkObjectiveAttempt,
  retryWhile,
  STORAGE_CONTENTION,
  type TaskExecutionSelections,
  type WorkAttemptCompletion,
  type WorkHandoffAccess,
  type WorkObjectiveTarget,
} from "@qual-lab/crdd-execution-model";
import {
  type AttemptTerminalObservation,
  type CompletionResult,
  type Executor,
  type ExecutorCallbacks,
  type StartResult,
  startDockerEnvironment,
} from "@qual-lab/crdd-executor";
import {
  getRepository,
  observeWorkspacePlacement,
  resolveVerifiedRepositoryRoot,
  workspaceWorktreeTarget,
} from "@qual-lab/crdd-version-control";
import {
  createLifecycleNoticeReporter,
  getIsolationSettings,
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
  confirmWorkDockerStartRecord,
  createOwnedOperationDirectories,
  discloseWorkDockerRetention,
  finishWorkDockerResources,
  finishWorkDockerStageResources,
  inspectBorrowedExecutionTarget,
  isExecutionProcessPoisoned,
  isWorkDockerTerminalRecorded,
  isWorkHostObservationUnconfirmed,
  type OwnedOperationDirectories,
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
} from "./host.ts";
import { retryTerminalSave, TERMINAL_READBACK } from "./retry.ts";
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
  coordinatorTaskPublicReasons,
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

type CompletedObjectiveAttempt = Readonly<{
  attempt: WorkAttemptCompletion;
  placementCurrent: () => boolean;
}>;

type WorkHostBinding = Readonly<{
  signal: AbortSignal;
  repository: NonNullable<ReturnType<typeof getRepository>["capability"]>;
}>;
type WorkExecutionMount = NonNullable<
  ReturnType<typeof prepareWorkExecutionMount>
>;
type ActiveAttemptRun =
  | Readonly<{ kind: "handed_off" | "principal_checked" }>
  | (Readonly<{ binding: WorkHostBinding }> &
      (
        | Readonly<{ kind: "host_requested"; recoveryId: string | null }>
        | Readonly<{
            kind: "host_open" | "mount_attempted";
            owned: OwnedOperationDirectories;
            recoveryId: string | null;
          }>
        | Readonly<{
            kind: "mounted";
            owned: OwnedOperationDirectories;
            recoveryId: string | null;
            mount: WorkExecutionMount;
            docker: AttemptDockerStage;
          }>
        | Readonly<{
            kind: "docker_host_cleaned";
            owned: OwnedOperationDirectories;
            docker: CleanedDockerStage;
          }>
        | Readonly<{ kind: "host_only_cleaned"; receipt: object | null }>
      ));
type AttemptRun =
  | ActiveAttemptRun
  | Readonly<{ kind: "retained"; previous: ActiveAttemptRun }>
  | Readonly<{
      kind: "settled_without_docker";
      beforeHost: boolean;
    }>;

type WorkDockerStart = Awaited<ReturnType<typeof registerWorkDockerStart>>;
type WorkDockerStartReadFailure = Extract<
  ReturnType<typeof confirmWorkDockerStartRecord>,
  { status: "unconfirmed" }
>;
type WorkDockerStagePlan = Readonly<{
  role: "executor" | "reviewer";
  round: number;
  withheldFileCount: number;
}>;
type PreparedStageExecution = Readonly<{
  executor: Executor<"attempt">;
  operationId: string;
  provider: ExecutionSelection["provider"];
  homeCurrent: () => boolean;
  stage?: WorkDockerStagePlan;
}>;
type ReleasedStageExecution = WorkDockerStagePlan &
  Readonly<{
    token: object;
    reference: object;
    after: object;
    completion: CompletionResult<"attempt">;
    reviewed: boolean;
  }> & { remediation: "available" | "issued" };
type WorkDockerStageRecord = Readonly<{
  mode: "single" | "reviewed";
  startRecord: Extract<WorkDockerStart, { record: unknown }>;
  target: "unchecked" | "confirmed";
  readFailure?: WorkDockerStartReadFailure;
  checkpoint: Extract<WorkDockerStart, { record: unknown }>;
  sendCurrent: () => boolean;
}>;
type StableDockerStage =
  | Readonly<{ kind: "unrecorded" }>
  | Readonly<{
      kind: "publication_unconfirmed";
      startRecord: WorkDockerStart;
      readFailure?: WorkDockerStartReadFailure;
    }>
  | (WorkDockerStageRecord &
      (
        | Readonly<{ kind: "recorded" | "start_consumed" }>
        | Readonly<{ kind: "prepared"; execution: PreparedStageExecution }>
        | Readonly<{ kind: "notifications_bound" | "executing" }>
        | Readonly<{ kind: "settlement_prepared"; token: object }>
        | Readonly<{
            kind: "home_released";
            mode: "reviewed";
            token: object;
            release: ReleasedStageExecution;
          }>
      ));
type CleanedDockerStage = Pick<WorkDockerStageRecord, "mode" | "startRecord"> &
  Readonly<{
    kind: "host_cleaned" | "settled";
    token: object;
    release?: ReleasedStageExecution;
  }>;
type AttemptDockerStage =
  | StableDockerStage
  | Readonly<{
      kind: "recording";
      previous: Extract<
        StableDockerStage,
        { kind: "unrecorded" | "home_released" }
      >;
    }>;
type StageExecutionControl =
  | Readonly<{ kind: "awaiting_start" | "cancel_sent" | "ended" }>
  | Readonly<{
      kind: "running";
      started: Extract<StartResult<"attempt">, { status: "started" }>;
    }>;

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
    beforeHost = false,
  ) => {
    const terminal = await retryTerminalSave(
      save(),
      (result) => result.contended,
      save,
      stopSettlement,
    );
    if (terminal.contended) return retainExecutionSlot();
    if (terminal.result.status === "settled")
      attemptRun = { kind: "settled_without_docker", beforeHost };
    if (terminal.result.status === "unconfirmed") markRetained();
    return terminal.result;
  };
  let attemptRun: AttemptRun = { kind: "handed_off" };
  const readRunForRecovery = () =>
    attemptRun.kind === "retained" ? attemptRun.previous : attemptRun;
  const readHostBinding = (run = attemptRun) =>
    "binding" in run ? run.binding : undefined;
  const readHost = (run = attemptRun) => ("owned" in run ? run.owned : null);
  const readMount = () => ("mount" in attemptRun ? attemptRun.mount : null);
  const readHostOnlyReceipt = () =>
    attemptRun.kind === "host_only_cleaned" ? attemptRun.receipt : null;
  let lifecycleBusy = false;
  let hostFailure: unknown;
  const unrecordedDocker = { kind: "unrecorded" } as const;
  const readDockerTransition = (
    run = attemptRun,
  ): AttemptDockerStage | CleanedDockerStage =>
    "docker" in run ? run.docker : unrecordedDocker;
  const changeDockerStage = (next: AttemptDockerStage) => {
    if (attemptRun.kind !== "mounted")
      throw Error("attempt_docker_without_mount");
    attemptRun = { ...attemptRun, docker: next };
  };
  const changeCleanedDockerStage = (next: CleanedDockerStage) => {
    if (attemptRun.kind !== "docker_host_cleaned")
      throw Error("attempt_docker_host_cleanup_required");
    attemptRun = { ...attemptRun, docker: next };
  };
  const readDockerStage = (run = attemptRun) => {
    const stage = readDockerTransition(run);
    return stage.kind === "recording" ? stage.previous : stage;
  };
  const readDockerStart = (run = attemptRun) => {
    const stage = readDockerStage(run);
    return stage.kind === "unrecorded" ? null : stage.startRecord;
  };
  const readReleasedStage = (run = attemptRun) => {
    const stable = readDockerStage(run);
    return "release" in stable ? stable.release : undefined;
  };
  const readDockerCheckpoint = () => {
    const stage = readDockerTransition();
    return "checkpoint" in stage ? stage.checkpoint : null;
  };
  const taskSendIsCurrent = () => {
    const stage = readDockerTransition();
    return "sendCurrent" in stage && stage.sendCurrent() === true;
  };
  let dockerFailure: unknown;
  let workSettlementContended = false;
  let latestReview: ReviewedSettlement["review"];
  let latestReviewDetails: ReviewedSettlement["details"];
  let stageSelections: TaskExecutionSelections | undefined;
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
      const exactRepository = readHostBinding(readRunForRecovery())?.repository;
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
  const observeHostRecoveryId = () => {
    if (!recoveryCurrent()) return null;
    const run = readRunForRecovery();
    if (run.kind === "host_requested") return run.recoveryId;
    return "owned" in run && run.kind !== "docker_host_cleaned"
      ? run.recoveryId
      : null;
  };
  const cleanupHost = () => {
    const current = attemptRun;
    if (!("owned" in current)) return true;
    const host = current.owned;
    try {
      if (!hostCleanup?.isCurrent()) return false;
      const cleanup = cleanupOwnedOperationDirectories(host);
      if (verifyOwnedOperationCleanupOutcome(cleanup, host) !== "completed")
        return false;
      attemptRun = {
        kind: "host_only_cleaned",
        binding: current.binding,
        receipt: readOwnedHostOnlyCleanupReceipt(cleanup, host),
      };
      return true;
    } catch (error) {
      hostFailure = error;
      return false;
    }
  };
  const markRetained = () => {
    const current = attemptRun;
    if (
      current.kind !== "retained" &&
      current.kind !== "settled_without_docker" &&
      !(
        current.kind === "docker_host_cleaned" &&
        current.docker.kind === "settled"
      )
    )
      attemptRun = { kind: "retained", previous: current };
  };
  const retainExecutionSlot = () => {
    markRetained();
    return handoff.settle({ cleanup: "unconfirmed" });
  };
  const retainHostFailure = () => {
    return {
      status: "unconfirmed",
      settlement: retainExecutionSlot(),
      recoveryId: observeHostRecoveryId(),
    } as const;
  };
  // このWriterは外から任意計画を受け取らない。下の保存Task準備だけが呼ぶ。
  const savePreparedTaskStart = async (
    plan: Parameters<typeof registerWorkDockerStart>[0],
    sendCurrent: () => boolean,
    staged: boolean,
  ) => {
    if (attemptRun.kind === "retained")
      return {
        status: "blocked",
        reason: "work_docker_preparation_unavailable",
      } as const;
    const host = readHost();
    const hostSignal = readHostBinding()?.signal;
    const predecessor = readReleasedStage()?.token;
    const stage = readDockerTransition();
    const previous =
      stage.kind === "unrecorded" || stage.kind === "home_released"
        ? stage
        : null;
    if (
      !host ||
      lifecycleBusy ||
      !previous ||
      (previous.kind === "home_released" && (!staged || !predecessor))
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
      changeDockerStage({ kind: "recording", previous });
      const next = await registerWorkDockerStart(plan, host, predecessor);
      if (
        next?.status === "unconfirmed" ||
        (next?.status === "blocked" &&
          (next.reason === "already_exists" ||
            next.reason === "storage_unavailable"))
      ) {
        changeDockerStage({
          kind: "publication_unconfirmed",
          startRecord: next,
        });
        return retainHostFailure();
      }
      if (next?.status !== "saved") {
        // この分岐はWriterが発行しなかったと確定した拒否だけ。
        changeDockerStage(previous);
        return {
          status: "blocked",
          reason: "work_docker_start_record_rejected",
        } as const;
      }
      const recorded = {
        kind: "recorded",
        startRecord: next,
        target: "unchecked",
        mode: staged ? "reviewed" : "single",
        checkpoint: next,
        sendCurrent,
      } as const;
      changeDockerStage(recorded);
      if (
        hostSignal?.aborted ||
        !observeExecutionTarget() ||
        !taskSendIsCurrent() ||
        hostSignal?.aborted
      )
        return {
          status: "blocked",
          reason: "work_execution_target_changed_after_docker_record",
        } as const;
      changeDockerStage({ ...recorded, target: "confirmed" });
      return {
        status: "recorded",
        recoveryId: next.record.operation.recoveryId,
      } as const;
    } catch (error) {
      const stage = readDockerTransition();
      if (stage.kind === "recording") {
        const { previous } = stage;
        changeDockerStage({
          kind: "publication_unconfirmed",
          ...(previous.kind === "unrecorded"
            ? { startRecord: null }
            : {
                startRecord: previous.startRecord,
                ...(previous.readFailure && {
                  readFailure: previous.readFailure,
                }),
              }),
        });
      }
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
    /** 元のAttemptにだけHostを作成する。マウントや実行権限は発行しない。 */
    openHost(signal: AbortSignal, confirmPrincipal?: () => boolean) {
      if (
        lifecycleBusy ||
        (attemptRun.kind !== "handed_off" &&
          attemptRun.kind !== "principal_checked")
      )
        return stageInvalid;
      lifecycleBusy = true;
      try {
        // Docker起動待ちの後に本人を確認し、Host発行まで別の待機を挟まない。
        try {
          if (confirmPrincipal && confirmPrincipal() !== true)
            return { status: "blocked", reason: "not_authorized" } as const;
        } catch {
          return { status: "blocked", reason: "not_authorized" } as const;
        }
        attemptRun = { kind: "principal_checked" };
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
        const binding = { repository: repository.capability, signal };
        attemptRun = { kind: "host_requested", binding, recoveryId: null };
        try {
          const owned = createOwnedOperationDirectories({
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
          attemptRun = {
            kind: "host_open",
            binding,
            owned,
            recoveryId: owned.hostRecoveryId,
          };
          if (signal.aborted || !observeExecutionTarget())
            return cleanupHost()
              ? ({
                  status: "blocked",
                  reason: "work_execution_target_unavailable",
                } as const)
              : retainHostFailure();
          return {
            status: "opened",
            recoveryId: owned.hostRecoveryId,
          } as const;
        } catch (error) {
          hostFailure = error;
          const failure = classifyOwnedOperationDirectoryCreationFailure(error);
          const recoveryId = failure?.cleanupConfirmed
            ? null
            : (failure?.hostRecoveryId ?? null);
          attemptRun =
            attemptRun.kind === "host_open"
              ? { ...attemptRun, recoveryId }
              : { kind: "host_requested", binding, recoveryId };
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
      const current = attemptRun;
      const hostSignal = readHostBinding()?.signal;
      if (hostSignal?.aborted || attemptRun.kind === "retained")
        return {
          status: "blocked",
          reason: "work_execution_mount_unavailable",
        } as const;
      if (current.kind !== "host_open" || lifecycleBusy || readDockerStart())
        return stageInvalid;
      lifecycleBusy = true;
      try {
        const target = observeExecutionTarget();
        if (!target || current.binding.signal.aborted)
          return {
            status: "blocked",
            reason: "work_execution_mount_unavailable",
          } as const;
        attemptRun = { ...current, kind: "mount_attempted" };
        const mount = prepareWorkExecutionMount(
          current.owned,
          target,
          observeExecutionTarget,
        );
        if (mount) {
          attemptRun = {
            ...current,
            kind: "mounted",
            mount,
            docker: unrecordedDocker,
          };
          return { status: "prepared", ...mount } as const;
        }
        return {
          status: "blocked",
          reason: "work_execution_mount_unavailable",
        } as const;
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
    discloseDockerRetention() {
      if (!recoveryCurrent()) return null;
      const run = readRunForRecovery();
      const host = readHost(run);
      const start = readDockerStage(run);
      return (
        discloseWorkDockerRetention(host, dockerFailure ?? hostFailure) ??
        discloseWorkDockerRetention(
          host,
          start.kind === "unrecorded"
            ? null
            : (("readFailure" in start ? start.readFailure : undefined) ??
                start.startRecord),
        )
      );
    },
    observeDockerRecoveryId() {
      if (!recoveryCurrent()) return null;
      const run = readRunForRecovery();
      const host = readHost(run);
      const stage = readDockerTransition(run);
      if (
        host &&
        "token" in stage &&
        isWorkDockerTerminalRecorded(host, stage.token)
      )
        return null;
      const start = readDockerStart(run);
      return start?.status === "saved"
        ? start.record.operation.recoveryId
        : null;
    },
    /** 同じDocker操作の確定版だけに、Executorが観測した途中経過を保存する。 */
    async recordDockerCheckpoint(
      update: Parameters<typeof persistWorkDockerCheckpoint>[2],
    ): Promise<boolean> {
      const host = readHost();
      const hostSignal = readHostBinding()?.signal;
      const current = readDockerTransition();
      if (
        !host ||
        lifecycleBusy ||
        (current.kind !== "notifications_bound" &&
          current.kind !== "executing") ||
        current.target !== "confirmed" ||
        dockerFailure
      )
        return false;
      const owned = host;
      const expected = current.checkpoint;
      lifecycleBusy = true;
      try {
        const save = () => persistWorkDockerCheckpoint(owned, expected, update);
        const result = await retryWhile(
          save(),
          STORAGE_CONTENTION,
          isStorageContention,
          save,
          update.kind === "resource" || update.kind === "provider_submitting"
            ? hostSignal
            : undefined,
        );
        if (result?.status === "unconfirmed") dockerFailure = result;
        if (result?.status !== "saved") return false;
        const latest = readDockerStage();
        if (
          (latest.kind !== "notifications_bound" &&
            latest.kind !== "executing") ||
          latest.checkpoint !== expected
        )
          return false;
        changeDockerStage({ ...latest, checkpoint: result });
        return true;
      } finally {
        lifecycleBusy = false;
      }
    },
    /** Home解放前の真正なExecutor通知を、現在のDocker保存版に結び付ける。 */
    prepareDockerSettlement(before: unknown): boolean {
      const host = readHost();
      const current = readDockerTransition();
      if (
        !host ||
        lifecycleBusy ||
        (current.kind !== "notifications_bound" &&
          current.kind !== "executing") ||
        current.target !== "confirmed" ||
        dockerFailure
      )
        return false;
      lifecycleBusy = true;
      try {
        if (!hostCleanup?.isCurrent()) return false;
        const token = prepareWorkDockerSettlement(
          host,
          current.checkpoint,
          before,
        );
        if (!token) return false;
        changeDockerStage({ ...current, kind: "settlement_prepared", token });
        return true;
      } finally {
        lifecycleBusy = false;
      }
    },
    /** 元の解放・完了を確認し、Docker終端の確定後にだけTaskを終端する。 */
    async finishDocker(
      after: object,
      completion: object,
      reviewed?: ReviewedSettlement,
    ) {
      workSettlementContended = false;
      const savedRun = readRunForRecovery();
      const host = readHost(savedRun);
      const current = readDockerTransition(savedRun);
      const blocked = {
        status: "blocked",
        reason: "work_docker_terminal_unavailable",
      } as const;
      if (
        !host ||
        !("token" in current) ||
        lifecycleBusy ||
        !hostCleanup ||
        (current.mode === "reviewed") !== (reviewed !== undefined)
      )
        return stageInvalid;
      lifecycleBusy = true;
      try {
        const resources = await finishWorkDockerResources(
          host,
          current.token,
          after,
          completion,
          // 保全後も元の完了の同一性を下位で確認するが、回収や保存を再発行しない。
          () => attemptRun.kind !== "retained" && hostCleanup.isCurrent(),
          () => {
            // 物理清掃後も、元のDocker終端の読戻しに使うHost参照は保持する。
            if (attemptRun.kind !== "mounted")
              throw Error("attempt_docker_without_mount");
            attemptRun = {
              kind: "docker_host_cleaned",
              owned: attemptRun.owned,
              binding: attemptRun.binding,
              docker: {
                kind: "host_cleaned",
                mode: current.mode,
                startRecord: current.startRecord,
                token: current.token,
                ...("release" in current && { release: current.release }),
              },
            };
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
        if (terminal.result.status === "settled")
          changeCleanedDockerStage({
            kind: "settled",
            mode: current.mode,
            startRecord: current.startRecord,
            token: current.token,
            ...("release" in current && { release: current.release }),
          });
        const outcome =
          reviewed?.outcome ??
          resources.terminal.record.operation.outcome?.status;
        if (
          terminal.result.status === "settled" &&
          terminal.result.state === "terminal"
        ) {
          if (
            outcome === "completed" ||
            outcome === "blocked" ||
            outcome === "failed" ||
            outcome === "cancelled"
          )
            recordTerminalActivity?.(
              outcome === "blocked" ? "failed" : outcome,
            );
          if (
            reviewed?.outcome === "completed" &&
            typeof requiredOrigin === "object"
          ) {
            const objectiveContinuation: CompletedObjectiveAttempt = {
              attempt: {
                ...handoff.item,
                launchGeneration: handoff.launch.reference.generation,
              },
              placementCurrent: () =>
                repositoryCurrent?.() === true && workspaceCurrent?.() === true,
            };
            return { ...terminal.result, objectiveContinuation };
          }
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
        if (attemptRun.kind === "retained")
          return readDockerStart(attemptRun.previous)?.status === "saved"
            ? stageInvalid
            : { status: "blocked", reason: "not_authorized" };
        if (attemptRun.kind === "settled_without_docker") {
          if (attemptRun.beforeHost && hostCleanup) {
            const outcome =
              input.cleanup === "confirmed" &&
              (input.outcome === "failed" || input.outcome === "cancelled")
                ? input.outcome
                : signal?.aborted
                  ? "cancelled"
                  : "failed";
            // 下位は確定済みと認可失効を区別し、再書込みしない。
            return hostCleanup.settleBeforeHost(outcome).result;
          }
          return handoff.settle({ cleanup: "unconfirmed" });
        }
        const hostNotRequested =
          attemptRun.kind === "handed_off" ||
          attemptRun.kind === "principal_checked";
        const host = readHost();
        if (readDockerStart()?.status === "saved") return stageInvalid;
        if (
          hostNotRequested &&
          input.cleanup === "confirmed" &&
          (input.outcome === "failed" || input.outcome === "cancelled")
        ) {
          const outcome = input.outcome;
          return hostCleanup
            ? await finishWithoutDocker(
                () => hostCleanup.settleBeforeHost(outcome),
                true,
              )
            : retainExecutionSlot();
        }
        if (!handoff.launch.assertLive()) {
          if (hostNotRequested) {
            if (!hostCleanup) return retainExecutionSlot();
            // Hostの未発行はこの処理の状態から判定し、終端保存には元の実体だけを再確認する。
            const outcome = signal?.aborted ? "cancelled" : "failed";
            return await finishWithoutDocker(
              () => hostCleanup.settleBeforeHost(outcome),
              true,
            );
          }
          if (!host && !readHostOnlyReceipt()) return retainExecutionSlot();
          if (!hostCleanup)
            return { status: "blocked", reason: "not_authorized" };
          // 元Hostを回収する。呼出値は、認可失効後の結果や未発行の根拠に使わない。
          if (!cleanupHost()) return retainHostFailure().settlement;
          const receipt = readHostOnlyReceipt();
          if (readDockerTransition().kind === "unrecorded" && receipt) {
            const outcome = readHostBinding()?.signal.aborted
              ? "cancelled"
              : "failed";
            return await finishWithoutDocker(() =>
              hostCleanup.settleWithoutDocker(receipt, outcome),
            );
          }
          return retainExecutionSlot();
        }
        if (input.cleanup !== "confirmed") return retainExecutionSlot();
        if (!cleanupHost()) return retainHostFailure().settlement;
        const receipt = readHostOnlyReceipt();
        if (
          hostCleanup &&
          receipt &&
          readDockerTransition().kind === "unrecorded" &&
          (input.outcome === "failed" || input.outcome === "cancelled")
        ) {
          const outcome = input.outcome;
          return await finishWithoutDocker(() =>
            hostCleanup.settleWithoutDocker(receipt, outcome),
          );
        }
        return await finishWithoutDocker(() => {
          const result = handoff.settle(input);
          if (result.status === "blocked" && result.reason === "not_authorized")
            return {
              result: retainExecutionSlot(),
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
  /** 元の保存定義・送信方針・マウントから編集段の技術計画を作って開始記録だけを保存する。 */
  const prepareTaskDocker = async (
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
    const executionMount = readMount();
    const hostSignal = readHostBinding()?.signal;
    const dockerStart = readDockerStart();
    const releasedStage = readReleasedStage();
    if (hostSignal?.aborted || attemptRun.kind === "retained") return blocked;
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
            prior.remediation === "issued")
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
        const { completion, round } = correctionSource;
        const findings = completion.reviewFindings;
        if (!findings?.length || findings.length !== latestReview?.findingCount)
          return stageInvalid;
        remediation = registerTaskRemediation(
          completion.operationId,
          round,
          findings,
        );
        if (!remediation) return stageInvalid;
        correctionSource.remediation = "issued";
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
    const saved = await savePreparedTaskStart(
      plan.plan,
      sendCurrent,
      stage !== undefined,
    );
    if (saved.status === "recorded") {
      const current = readDockerStage();
      if (current.kind !== "recorded") return stageInvalid;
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
      changeDockerStage({
        ...current,
        kind: "prepared",
        execution: {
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
        },
      });
      return stage ? { ...saved, withheldFileCount } : saved;
    }
    return saved;
  };
  /** Executorの元通知から同じ保存版への接続。起動・マウント権限は発行しない。 */
  const bindDockerNotifications = (
    verifyStart?: () => boolean,
    homeCurrent?: () => boolean,
    requestedStage?: WorkDockerStagePlan,
  ) => {
    const current = readDockerTransition();
    if (
      lifecycleBusy ||
      (current.kind !== "prepared" && current.kind !== "start_consumed") ||
      current.target !== "confirmed"
    )
      return null;
    const startRecord = readDockerStart();
    const staged = current.mode === "reviewed";
    const stagePlan =
      current.kind === "prepared" ? current.execution.stage : requestedStage;
    lifecycleBusy = true;
    try {
      if (
        !handoff.launch.assertLive() ||
        !taskSendIsCurrent() ||
        (verifyStart && !verifyStart())
      )
        return null;
      changeDockerStage({
        kind: "notifications_bound",
        mode: current.mode,
        startRecord: current.startRecord,
        target: current.target,
        checkpoint: current.checkpoint,
        sendCurrent: current.sendCurrent,
        ...(current.readFailure && { readFailure: current.readFailure }),
      });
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
      requireSaved(readDockerStart() === startRecord && !readReleasedStage());
    const saveResourceNotification = async (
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
          (await recordDockerCheckpoint({
            kind: event === "submission" ? "resource" : "resource_observation",
            value: { ...captured, event, key },
          })),
      );
    };
    const callbacks = Object.freeze({
      async onCommandSubmitting(purpose, resources) {
        requireCurrentStage();
        if (purpose === "start_subscription_auth_probe_attached")
          requireSaved((!homeCurrent || homeCurrent()) && taskSendIsCurrent());
        if (purpose.startsWith("create_"))
          await saveResourceNotification("submission", purpose, resources);
        if (
          homeCurrent &&
          (purpose === "create_subscription_auth_probe" ||
            purpose === "create_provider")
        )
          requireSaved(homeCurrent());
      },
      async onResourceIdentified(key, resources) {
        requireCurrentStage();
        await saveResourceNotification("identified", key, resources);
      },
      async onResourceCreated(purpose, _dockerId, resources) {
        requireCurrentStage();
        await saveResourceNotification("receipt", purpose, resources);
      },
      async onCommandNotIssued(purpose) {
        requireCurrentStage();
        if (purpose.startsWith("create_"))
          requireSaved(
            await recordDockerCheckpoint({
              kind: "resource_not_issued",
              value: purpose,
            }),
          );
      },
      async onProviderSubmitting() {
        requireCurrentStage();
        requireSaved((!homeCurrent || homeCurrent()) && taskSendIsCurrent());
        requireSaved(
          await recordDockerCheckpoint({
            kind: "provider_submitting",
            value: null,
          }),
        );
        requireSaved(taskSendIsCurrent());
      },
      async onResourcesClosed(before) {
        requireCurrentStage();
        requireSaved(
          verifyWorkDockerResourcesClosed(
            readHost(),
            readDockerCheckpoint(),
            before,
          ),
        );
        requireSaved(
          before.resources !== null &&
            (await recordDockerCheckpoint({
              kind: "cleanup",
              value: {
                snapshot: before.resourceSnapshot,
                observations: before.resources,
              },
            })),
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
      async finish(completion: object) {
        const blocked = {
          status: "blocked",
          reason: "work_docker_completion_unavailable",
        } as const;
        if (
          conflicting ||
          !after ||
          readDockerStart(readRunForRecovery()) !== startRecord
        )
          return blocked;
        if (!staged) return finishDocker(after, completion);
        const current = readDockerStage();
        const host = readHost();
        if (
          !host ||
          !hostCleanup ||
          !("token" in current) ||
          !stagePlan ||
          lifecycleBusy
        )
          return blocked;
        const { token } = current;
        lifecycleBusy = true;
        try {
          const finished = await finishWorkDockerStageResources(
            host,
            token,
            after,
            completion,
            hostCleanup.isCurrent,
          );
          if (finished.status === "released") {
            const releasedStage = readReleasedStage();
            if (releasedStage) {
              return releasedStage.completion === completion &&
                releasedStage.after === after
                ? ({
                    status: "stage_released",
                    reference: releasedStage.reference,
                  } as const)
                : blocked;
            }
            if (current.kind !== "settlement_prepared") return blocked;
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
            changeDockerStage({
              ...current,
              kind: "home_released",
              mode: "reviewed",
              release: {
                ...stagePlan,
                token,
                reference,
                after,
                completion: result,
                reviewed: !!review,
                remediation: "available",
              },
            });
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
    async finishReviewedTask(
      reference: object,
      outcome: ReviewedSettlement["outcome"],
      roundLimit?: number,
      reviewRejected?: true,
    ) {
      const released = readReleasedStage(readRunForRecovery());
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
      const settled = await finishDocker(released.after, released.completion, {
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
      const stage = readDockerStage();
      const binding = readHostBinding();
      const signal = binding?.signal;
      const mount = readMount();
      const blocked = (reason: string) => ({
        status: "blocked" as const,
        reason,
        recoveryId: operation.observeDockerRecoveryId(),
      });
      const owned = readHost();
      if (
        lifecycleBusy ||
        stage.kind === "notifications_bound" ||
        stage.kind === "executing" ||
        "token" in stage
      )
        return blocked(stageInvalid.reason);
      if (
        stage.kind !== "prepared" ||
        !signal ||
        !mount ||
        !owned ||
        stage.target !== "confirmed"
      )
        return blocked("work_docker_start_unavailable");
      const saved = stage.startRecord;
      const { execution: prepared, ...pending } = stage;
      const { executor, homeCurrent } = prepared;
      // 同じ保存版を二度起動しない。外部処置のない現在確認でも再入場を許さない。
      changeDockerStage({ ...pending, kind: "start_consumed" });
      const notifications = bindDockerNotifications(
        () => {
          if (signal.aborted || !homeCurrent()) return false;
          const checked = confirmWorkDockerStartRecord(owned, saved);
          const current = readDockerTransition();
          if (
            checked.status === "unconfirmed" &&
            current.kind === "start_consumed" &&
            current.startRecord === saved
          )
            changeDockerStage({ ...current, readFailure: checked });
          return checked.status === "confirmed";
        },
        homeCurrent,
        prepared.stage,
      );
      if (!notifications || signal.aborted)
        return blocked("work_docker_start_unavailable");
      const managementCapability = mount.managementCapability;
      const recoveryId = saved.record.operation.recoveryId;
      const exactRepository = binding?.repository;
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
        homeBinding: JSON.parse(saved.record.operation.identityJson)
          .stableLogicalHomeBindingHash as string,
        recoveryCapability: Object.freeze({}),
      });
      let started: StartResult<"attempt"> | undefined;
      let executionControl: StageExecutionControl = { kind: "awaiting_start" };
      // 同期の開始通知内で取消されても、元Controlを受け取った後に一度だけ配送する。
      const cancel = () => {
        if (executionControl.kind !== "running") return;
        const { controlCapability } = executionControl.started;
        executionControl = { kind: "cancel_sent" };
        void executor
          .cancel({
            controlCapability,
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
                readDockerStart() !== saved ||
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
      const bound = readDockerStage();
      if (bound.kind === "notifications_bound")
        changeDockerStage({ ...bound, kind: "executing" });
      executionControl = { kind: "running", started };
      if (signal.aborted) cancel();
      const { finish } = notifications;
      type Settlement =
        | Exclude<
            Awaited<ReturnType<typeof finish>>,
            { status: "stage_released" }
          >
        | (Extract<
            Awaited<ReturnType<typeof finish>>,
            { status: "stage_released" }
          > & {
            result: CompletionResult<"attempt">;
          });
      let retry:
        | Readonly<{
            kind: "contention" | "docker_terminal";
            save: () => Promise<Settlement>;
          }>
        | undefined;
      const saveTerminal = async (
        result: CompletionResult<"attempt">,
      ): Promise<Settlement> => {
        const settled = await finish(result);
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
          executionControl = { kind: "ended" };
          signal.removeEventListener("abort", cancel);
        })
        .then(saveTerminal)
        .catch(() => blocked("work_docker_completion_unavailable"));
      return Object.freeze({
        status: "started" as const,
        completion,
        isCancellable: () =>
          executionControl.kind === "running" && !signal.aborted,
        settlementRetryKind: () => retry?.kind,
        retrySettlement: () => retry?.save() ?? null,
      });
    },
    // 未確定ではTaskを終端せず、元の実行枠を閉じて回復参照を保全する。
    retainExecutionSlot() {
      return lifecycleBusy
        ? ({ status: "blocked", reason: "work_contended" } as const)
        : retainExecutionSlot();
    },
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

type DockerEnvironmentStartReason = Extract<
  (typeof coordinatorTaskPublicReasons)[number],
  `docker_environment_start_${string}`
>;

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
  | Readonly<{
      status: "blocked";
      reason: DockerEnvironmentStartReason;
      manualRecoveryRequired: boolean;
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

type VerifiedWorkAttemptStartResult =
  | WorkAttemptStartRefusal
  | Readonly<{
      status: "started";
      isCancellable: () => boolean;
      completion: Promise<
        | Readonly<{
            status: "settled";
            objectiveContinuation?: CompletedObjectiveAttempt;
          }>
        | WorkAttemptStartRefusal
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
): Promise<VerifiedWorkAttemptStartResult> {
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
        attempt.discloseDockerRetention()?.recoveryId ??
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
    blocked: Extract<
      WorkAttemptStartRefusal,
      { status: "blocked" }
    > = unavailable,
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
    // 引渡しの確定待ちで既に取り消された試行は、Dockerを観測せず元の取消経路で閉じる。
    if (signal.aborted || checks?.stopSettlement?.aborted)
      return await finishWithoutStart();
    const { selections, homes, allowance, round } = plan;
    // 対象の観測には現在の認可と元の実行枠の照合を含む。
    // Docker自体の起動と終了確認を待つ間は、試行のHostを作らない。
    const verifyBoundary = () =>
      !signal.aborted &&
      !checks?.stopSettlement?.aborted &&
      !isExecutionProcessPoisoned() &&
      attempt.observeExecutionTarget() !== null &&
      !signal.aborted;
    let settings: ReturnType<typeof getIsolationSettings>;
    try {
      settings = getIsolationSettings();
    } catch {
      // 設定を取得できなければDocker側へは一度も発行していない。
      return await finishWithoutStart(
        revalidate()
          ? {
              status: "blocked",
              reason: "docker_environment_start_input_invalid",
              manualRecoveryRequired: false,
            }
          : denied,
      );
    }
    const startup = await startDockerEnvironment(
      { signal, verifyBoundary },
      settings,
    );
    if (startup.status !== "ready" || !verifyBoundary()) {
      if (!revalidate()) return await finishWithoutStart(denied);
      const reason =
        startup.status === "ready"
          ? "docker_environment_start_boundary_unconfirmed"
          : (coordinatorTaskPublicReasons.find(
              (value): value is DockerEnvironmentStartReason =>
                value === startup.reason &&
                value.startsWith("docker_environment_start_"),
            ) ?? "docker_environment_start_observation_unknown");
      return await finishWithoutStart({
        status: "blocked",
        reason,
        manualRecoveryRequired:
          !startup.cleanupConfirmed || startup.requestState !== "not_issued",
      });
    }
    const host = attempt.openHost(signal, checks?.confirmPrincipal);
    if (host.status === "unconfirmed")
      return observeAttemptRecovery(host.settlement);
    if (host.status !== "opened")
      return await finishWithoutStart(
        host.reason === "not_authorized" ? denied : undefined,
      );
    const mount = attempt.prepareExecutionMount();
    if (mount.status === "unconfirmed")
      return observeAttemptRecovery(mount.settlement);
    if (mount.status !== "prepared") return await finishWithoutStart();
    const startStage = async (
      stage: WorkReviewStage,
      initialSelections?: TaskExecutionSelections,
    ) => {
      const home = homes[stage.role];
      if (signal.aborted || isExecutionProcessPoisoned())
        return { status: "not_started" } as const;
      const prepared = await attempt.prepareTaskDocker(
        selections[stage.role],
        home,
        {
          round: stage.round,
          ...(initialSelections && { initialSelections }),
        },
      );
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
        const observed = await retryWhile(
          first,
          TERMINAL_READBACK,
          () => launched.settlementRetryKind() === "docker_terminal",
          launched.retrySettlement,
        );
        const result = await retryTerminalSave(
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
    const first = await startStage(initial, selections);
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
        const observed = await retryWhile(
          await finish(),
          TERMINAL_READBACK,
          (value) =>
            value.status === "unconfirmed" &&
            "reason" in value &&
            value.reason === "work_docker_terminal_unconfirmed",
          finish,
          checks?.stopSettlement,
        );
        const result = await retryTerminalSave(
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
          const published = await retryWhile<
            ReturnType<typeof attempt.publishReviewDecision>
          >(
            { status: "blocked", reason: "lock_contended" },
            STORAGE_CONTENTION,
            isStorageContention,
            attempt.publishReviewDecision,
            checks?.stopSettlement,
          );
          if (published.status !== "saved" && published.status !== "created")
            return observeAttemptRecovery();
        }
        // 単発の公開結果へ、調停が使う世代や確認処理を渡さない。
        return Object.freeze({
          status: "settled" as const,
          ...(requiredObjective &&
            "objectiveContinuation" in result && {
              objectiveContinuation: result.objectiveContinuation,
            }),
        });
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

const coordinationCancelled = {
  status: "blocked",
  reason: "cancelled",
} as const;

/** 調停の取消は待機と新規操作の入口だけで確認する。 @trace ARCH-000005 */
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
    if (signal.aborted) return coordinationCancelled;
    try {
      if (confirmPrincipal?.() === false) return denied;
    } catch {
      return denied;
    }
    return signal.aborted ? coordinationCancelled : run();
  };
  const result = await retryWhile(
    await authorizedRun(),
    delays(),
    contended,
    authorizedRun,
    signal,
  );
  return signal.aborted && contended(result) ? coordinationCancelled : result;
}

/** 確定した先頭から同じWorkspaceのTaskだけを順に起動する。 @trace ARCH-000005 */
export function coordinateWorkspaceObjective(
  access: Omit<WorkHandoffAccess, "confirmWorkspace">,
  input: ObjectiveCoordination,
  signal: AbortSignal,
  confirmNextStart?: () => boolean,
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
  confirmNextStart?: () => boolean,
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
  confirmNextStart: (() => boolean) | undefined,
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
  let item = first;
  const requested = requestedAttempt && {
    taskId: requestedAttempt.taskId,
    attemptId: requestedAttempt.attemptId,
  };
  const previousLaunchGeneration = requestedAttempt?.previousLaunchGeneration;
  if (mode === "continue") {
    if (signal.aborted) return coordinationCancelled;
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
          readAuthorizedWorkObjectiveContinuation(exactAccess, coordination),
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
                    exactAccess,
                    coordination,
                    seed.completion,
                  )
                : resumeAuthorizedWorkObjectiveAttempt(
                    exactAccess,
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
    if (signal.aborted) return coordinationCancelled;
    const target = { ...item, workspaceId };
    const cancellation = new AbortController();
    const attemptSignal = AbortSignal.any([signal, cancellation.signal]);
    const started =
      !confirmNextStart || confirmNextStart()
        ? await startVerifiedWorkspaceWorkAttempt(
            exactAccess,
            target,
            attemptSignal,
            item === requested && previousLaunchGeneration === undefined
              ? { ...coordination, firstLaunch: true }
              : coordination,
            {
              ...(confirmNextStart && { confirmPrincipal: confirmNextStart }),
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
        : coordinationCancelled;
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
    if (signal.aborted) return coordinationCancelled;
    const completion = terminal.objectiveContinuation;
    if (!completion)
      return { status: "blocked", reason: "task_unsuccessful" } as const;
    placementCurrent ??= completion.placementCurrent;
    const next = await retryCoordinationContention(
      () =>
        advanceAuthorizedWorkObjective(
          exactAccess,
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
