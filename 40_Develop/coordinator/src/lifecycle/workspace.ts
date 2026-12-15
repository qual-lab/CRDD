/**
 * 実行側が使う作業領域の状態と受入条件を扱う。
 * @responsibility 実行先と既存の採用結果を現在の状態に照合する。
 * @trace ARCH-000004, ARCH-000005
 */
import { isDeepStrictEqual } from "node:util";
import { startDockerEnvironment } from "@qual-lab/crdd-docker-isolation";
import {
  advanceAuthorizedWorkObjective,
  containsRecognizedSecretMaterial,
  containsRecognizedSecretText,
  type ExecutionSelection,
  isStorageContention,
  isWorkAttemptWaitingReason,
  prepareAuthorizedWorkHandoff,
  publishPausedWorkReviewDecision,
  readAuthorizedWorkObjectiveContinuation,
  readWorkDispatchHead,
  retryWhile,
  STORAGE_CONTENTION,
  setAuthorizedWorkObjectivePaused,
  type TaskExecutionSelections,
  type WorkAttemptCompletion,
  type WorkAttemptWaitingReason,
  type WorkHandoffAccess,
  type WorkObjectiveTarget,
  type WorkRequester,
} from "@qual-lab/crdd-execution-model";
import type {
  AttemptTerminalObservation,
  CompletionResult,
  Executor,
  ExecutorCallbacks,
  StartResult,
  WorkspaceSubmoduleMount,
} from "@qual-lab/crdd-executor";
import {
  observeEnvironmentRoot,
  readRepositoryEnvironment,
} from "./capability.ts";
import {
  closeWorkAttemptAiHistory,
  getIsolationSettings,
  inspectProviderHomeCandidate,
  prepareWorkAttemptAiHistory,
  registerTaskRemediation,
  registerWorkDockerStart,
} from "./environment.ts";
import { captureExecutionProcess } from "./execution-process.ts";
import {
  bindWorkRepositorySource,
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
  readWorkExecutorFailure,
  readWorkReviewDetails,
  verifyOwnedOperationCleanupOutcome,
  verifyOwnedOperationManagementCapability,
  verifyRepositoryBindingCapability,
  verifyWorkDockerResourcesClosed,
} from "./host.ts";
import { retryTerminalSave, TERMINAL_READBACK } from "./retry.ts";
import {
  issueProviderTaskPacket,
  prepareProviderAttempt,
  resolveRepositoryTaskSelections,
  revokeProviderTaskPacket,
} from "./selection.ts";
import type {
  BorrowedExecutionTarget,
  CoordinatorDiagnosticSink,
  ProviderHome,
  RepositoryEnvironment,
} from "./types.ts";
import {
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
const reviewDiagnosticCategories = [
  "acceptance_criterion_not_met",
  "implementation_defect",
  "verification_defect",
  "security_or_authority_defect",
] as const;

/** 同じ試行の解放済み段階から、本文を含まない受動診断だけを通知する。 @trace ERB-IT-021 */
function reportWorkStage(
  diagnostics: CoordinatorDiagnosticSink | undefined,
  provider: ExecutionSelection["provider"],
  attemptId: string,
  stage: WorkReviewStage,
  completion: CompletionResult<"attempt">,
) {
  if (
    !diagnostics ||
    completion.status !== "completed" ||
    completion.cancellationRequested
  )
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
    void diagnostics
      .lifecycle({
        event: "coordinator_task_stage_observed",
        provider,
        taskRole: diagnostic.taskRole,
        operationId: completion.operationId,
        taskAttempt: stage.round,
        recoveryCorrelationId: attemptId,
        diagnostic,
      })
      .catch(() => {});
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
  repository: RepositoryEnvironment;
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

/**
 * 引き渡す前に止まった指定の試行を、同じ実行枠の中で起動せず失敗で閉じる。
 * 次の実行対象でない場合や待機中の理由がある場合は書かない。失敗しても元の結果を変えない。
 */
async function closeUnlaunchedWorkAttempt(
  directory: string,
  principalId: string,
  isCurrent: () => boolean,
  workspaceId: string,
  requestedAttempt: NonNullable<
    Parameters<typeof prepareAuthorizedWorkHandoff>[2]
  >,
  requiredOrigin: WorkObjectiveTarget | "standalone" | undefined,
  failureReason: string,
  signal?: AbortSignal,
  previousLaunchGeneration?: string,
  reviewDecisionId?: string,
  expectedRequester?: WorkRequester,
) {
  try {
    return await prepareAuthorizedWorkHandoff(
      {
        root: { directory },
        principalId,
        revalidate: isCurrent,
        confirmWorkspace: () => ({ refused: failureReason }),
      },
      workspaceId,
      requestedAttempt,
      requiredOrigin,
      signal,
      previousLaunchGeneration,
      reviewDecisionId,
      expectedRequester,
    );
  } catch {
    // 保存できなければ試行は受付済みのまま残る。
    return { status: "unconfirmed" } as const;
  }
}

/** 同じWorkspace実行枠の中で実Worktreeを確認してから元のAttemptを取り出す。 @trace ARCH-000005 */
export async function prepareWorkspaceWorkAttempt(
  access: Omit<WorkHandoffAccess, "confirmWorkspace">,
  environment: RepositoryEnvironment,
  workspaceId: string,
  requestedAttempt?: Parameters<typeof prepareAuthorizedWorkHandoff>[2],
  requiredOrigin?: WorkObjectiveTarget | "standalone",
  signal?: AbortSignal,
  stopSettlement?: AbortSignal,
  confirmPrincipalBeforeHandoff?: () => boolean | "unknown",
  previousLaunchGeneration?: string,
  reviewDecisionId?: string,
  expectedRequester?: WorkRequester,
) {
  const directory = access.root.directory;
  const revalidate = access.revalidate;
  const repositoryEnvironment = readRepositoryEnvironment(environment);
  // 受け取った環境は同じ作業ディレクトリから組み立てたものだけを使う。
  const assessWorkspace = (purpose: "coordination" | "standalone_task") =>
    repositoryEnvironment?.directory === directory
      ? repositoryEnvironment.assessWorkspace(workspaceId, purpose)
      : ({ status: "blocked", reason: "workspace_unavailable" } as const);
  let repositoryCurrent: (() => boolean) | null = null;
  let workspaceCurrent: (() => boolean) | undefined;
  let executionTarget: (() => BorrowedExecutionTarget | null) | undefined;
  let workspaceSubmodules: readonly WorkspaceSubmoduleMount[] = [];
  let mergeConflictPaths: readonly string[] | null = null;
  let principalCurrent = true;
  // 引渡し前の本人確認の結果。失効は失敗で閉じ、判定不能は受付済みのまま残す。
  let principalState: boolean | "unknown" = true;
  const handoff = await prepareAuthorizedWorkHandoff(
    {
      ...access,
      root: { directory },
      captureLaunchProcess: captureExecutionProcess,
      revalidate: () =>
        principalCurrent && revalidate() && (workspaceCurrent?.() ?? true),
      confirmWorkspace: () => {
        const purpose =
          requiredOrigin === "standalone" ? "standalone_task" : "coordination";
        // 待機で解消しない配置の理由は、指定の試行を失敗で閉じる理由として返す。
        const refuse = (reason: string) => ({ refused: reason }) as const;
        const assessed = assessWorkspace(purpose);
        if (assessed.status === "blocked") return refuse(assessed.reason);
        const observed = assessed.placement;
        repositoryCurrent = captureExecutionDirectory(directory);
        if (!repositoryCurrent) return refuse("workspace_unavailable");
        // 実行枠が取れたときだけ、その後の保存より前に本人を確認する。
        try {
          principalState = confirmPrincipalBeforeHandoff?.() ?? true;
        } catch {
          principalState = "unknown";
        }
        principalCurrent = principalState === true;
        if (!principalCurrent) return false;
        const { placement, directoryIsCurrent, canStillLaunch } = observed;
        workspaceCurrent = directoryIsCurrent;
        mergeConflictPaths = observed.mergeConflictPaths;
        // 子は読取り専用で渡す。版違いの子も人が選んだ版として戻さない。子の状態は起動直前の配置確認が再照合する。
        workspaceSubmodules = Object.freeze(
          observed.submodules.map(({ relativePath, gitKind }) =>
            Object.freeze({ relativePath, gitKind }),
          ),
        );
        const target = Object.freeze({
          workspaceId,
          ownerRepositoryRoot: directory,
          executionTree: placement.directory,
          baseCommit: null,
          head: placement.head,
        });
        executionTarget = () =>
          canStillLaunch()
            ? inspectBorrowedExecutionTarget(
                environment,
                directory,
                target,
                placement,
              )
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
    expectedRequester,
  );
  if (handoff.status !== "prepared") {
    if (handoff.status === "blocked" && handoff.reason === "not_authorized") {
      const observed = principalState as boolean | "unknown";
      if (observed === false)
        return { ...handoff, principalLapsed: true as const };
      if (observed === "unknown")
        return { ...handoff, principalUnobservable: true as const };
    }
    return handoff;
  }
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
    executorFailure?: NonNullable<
      Parameters<NonNullable<typeof hostCleanup>["settleReviewedDocker"]>[6]
    >;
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
  // 最後に解放した編集段で実行役が報告した失敗。レビュー段を解放すると現在の結果ではなくなる。
  let latestExecutorFailure: ReviewedSettlement["executorFailure"];
  let stageSelections: TaskExecutionSelections | undefined;
  // 試行をAI履歴のGroup、各段を実行として記録する。記録の失敗は試行を変えない。
  let aiHistory: ReturnType<typeof prepareWorkAttemptAiHistory> | undefined;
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
        observeEnvironmentRoot(exactRepository) === directory &&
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
      if (!handoff.bindDockerStage(next.record.operation.recoveryId)) {
        changeDockerStage({
          kind: "publication_unconfirmed",
          startRecord: next,
        });
        return retainHostFailure();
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
  /**
   * 起動直前の再確認で対象が変わった理由を一度だけ観測する。成功経路では呼ばない。
   * 子の状態による理由があればそれを、なければ作業領域の変化として返す。
   */
  const classifyTargetFailure = () => {
    try {
      const assessed = assessWorkspace(
        requiredOrigin === "standalone" ? "standalone_task" : "coordination",
      );
      return assessed.status === "blocked"
        ? assessed.reason
        : "workspace_changed";
    } catch {
      return "workspace_unavailable";
    }
  };
  const operation = Object.freeze({
    ...preparedHandoff,
    observeExecutionTarget,
    classifyTargetFailure,
    observeHostRecoveryId,
    /** 元のAttemptにだけHostを作成する。マウントや実行権限は発行しない。 */
    openHost(
      signal: AbortSignal,
      confirmPrincipal?: () => boolean | "unknown",
    ) {
      if (
        lifecycleBusy ||
        (attemptRun.kind !== "handed_off" &&
          attemptRun.kind !== "principal_checked")
      )
        return stageInvalid;
      lifecycleBusy = true;
      try {
        // Docker起動待ちの後に本人を確認し、Host発行まで別の待機を挟まない。
        // 本人でないと確定した場合だけ失効にし、観測できない場合は別の理由で閉じる。
        let principal: boolean | "unknown" = true;
        try {
          principal = confirmPrincipal ? confirmPrincipal() : true;
        } catch {
          principal = "unknown";
        }
        if (principal === false)
          return { status: "blocked", reason: "not_authorized" } as const;
        if (principal !== true)
          return {
            status: "blocked",
            reason: "principal_unobservable",
          } as const;
        attemptRun = { kind: "principal_checked" };
        if (
          readExecutionCancellation(signal) !== false ||
          !observeExecutionTarget()
        )
          return {
            status: "blocked",
            reason: "work_execution_target_unavailable",
          } as const;
        if (
          observeEnvironmentRoot(environment) !== directory ||
          !hostCleanup?.isCurrent() ||
          !handoff.launch.assertLive() ||
          signal.aborted ||
          isExecutionProcessPoisoned()
        )
          return {
            status: "blocked",
            reason: "work_execution_target_unavailable",
          } as const;
        const binding = { repository: environment, signal };
        attemptRun = { kind: "host_requested", binding, recoveryId: null };
        try {
          const owned = createOwnedOperationDirectories({
            root: environment,
            purpose: "task",
            workAttempt: {
              ...handoff.item,
              workspaceId,
              launchGeneration: handoff.launch.reference.generation,
            },
            workDefinition: handoff.definition,
            bindWorkHostOperation: hostCleanup.bindHostOperation,
            acquireWorkHostLock: handoff.acquireTechnicalLock,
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
          workspaceSubmodules,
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
              reviewed.executorFailure,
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
            aiHistory?.complete(outcome);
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
      // 失敗理由は、呼出し元が失敗として確定した場合だけ同じ結果へ添える。
      const reasonFor = (outcome: "failed" | "cancelled") =>
        outcome === "failed" &&
        input.cleanup === "confirmed" &&
        input.outcome === "failed"
          ? input.failureReason
          : undefined;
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
            return hostCleanup.settleBeforeHost(outcome, reasonFor(outcome))
              .result;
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
                () => hostCleanup.settleBeforeHost(outcome, reasonFor(outcome)),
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
              () => hostCleanup.settleBeforeHost(outcome, reasonFor(outcome)),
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
              hostCleanup.settleWithoutDocker(
                receipt,
                outcome,
                reasonFor(outcome),
              ),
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
            hostCleanup.settleWithoutDocker(
              receipt,
              outcome,
              reasonFor(outcome),
            ),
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
  /** 元の保存定義・Repository結合・マウントから編集段の技術計画を作って開始記録だけを保存する。 */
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
      const source = bindWorkRepositorySource(managementCapability);
      if (!source) return blocked;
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
      plan = prepareProviderAttempt(
        provider,
        {
          purpose: "task",
          managementCapability,
          mountCapability,
          providerHome,
          taskAttempt: stage?.round ?? 0,
          recoveryCorrelationId: stage ? handoff.item.attemptId : null,
          consumer: "coordinator",
          packetCapability: packet.useCapability,
          packetRef: packet.taskPacketRef,
        },
        readRepositoryEnvironment(environment)?.isolationSettings,
      );
      if (plan.status !== "prepared")
        return { ...blocked, reason: plan.reason };
      sendCurrent = () =>
        !hostSignal?.aborted &&
        handoff.launch.assertLive() &&
        !!verifyRepositoryBindingCapability(
          source,
          managementCapability,
          "external_send",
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
            const observed = inspectProviderHomeCandidate(provider);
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
            latestExecutorFailure =
              stagePlan.role === "executor"
                ? (readWorkExecutorFailure(result, after) ?? undefined)
                : undefined;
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
      executorReportedFailure?: true,
    ) {
      const released = readReleasedStage(readRunForRecovery());
      if (
        released?.reference !== reference ||
        (executorReportedFailure &&
          (outcome !== "failed" ||
            roundLimit !== undefined ||
            reviewRejected ||
            released.role !== "executor" ||
            !latestExecutorFailure)) ||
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
        ...(executorReportedFailure &&
          latestExecutorFailure && { executorFailure: latestExecutorFailure }),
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
      const diagnostics =
        readRepositoryEnvironment(exactRepository)?.diagnostics;
      if (exactRepository && requiredOrigin !== undefined) {
        aiHistory ??= prepareWorkAttemptAiHistory(exactRepository, {
          taskId: handoff.item.taskId,
          attemptId: handoff.item.attemptId,
          objectiveId:
            requiredOrigin === "standalone" ? null : requiredOrigin.objectiveId,
        });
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
          acquireHomeLease: (acquire) =>
            readDockerStart() === saved
              ? handoff.acquireTechnicalLock(acquire, recoveryId)
              : {
                  status: "blocked",
                  reason: "lock_input_invalid",
                  reference: null,
                  descriptorClosed: true,
                  cleanupConfirmed: true,
                },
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
              try {
                void diagnostics
                  ?.lifecycle({
                    ...notice,
                    taskAttempt: stage.round,
                    recoveryCorrelationId: handoff.item.attemptId,
                  })
                  .catch(() => {});
              } catch {
                // 利用側の通知失敗で試行を変更しない。
              }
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
          "executor_provider_home_lock_descriptor_close_unconfirmed"
        )
          poisonExecutionProcessAfterCleanupUnknown();
        return blocked(started?.reason ?? "work_docker_start_unconfirmed");
      }
      const bound = readDockerStage();
      if (bound.kind === "notifications_bound")
        changeDockerStage({ ...bound, kind: "executing" });
      executionControl = { kind: "running", started };
      const historyStage = prepared.stage;
      const historySelection =
        historyStage &&
        stageSelections?.[
          historyStage.role === "reviewer" ? "reviewer" : "executor"
        ];
      const endHistoryStage =
        historyStage && historySelection
          ? aiHistory?.startStage({
              role: historyStage.role,
              round: historyStage.round,
              selection: historySelection,
            })
          : undefined;
      let stageFinishedAt: number | undefined;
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
        if (settled.status === "stage_released")
          endHistoryStage?.({
            status: result.status,
            reason: result.reason,
            manualRecoveryRequired: result.manualRecoveryRequired,
            finishedAt: stageFinishedAt,
            usage: result.providerUsageObservation,
          });
        return settled.status === "stage_released"
          ? { ...settled, result }
          : settled;
      };
      const completion = started.completion
        .finally(() => {
          stageFinishedAt = performance.now();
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

type DockerEnvironmentStartReason = Extract<
  (typeof coordinatorTaskPublicReasons)[number],
  `docker_environment_start_${string}`
>;

/** 同じ試行が待機行列で待つ理由。起動者は同じ試行を待ち直し、試行は受付済みのまま残る。 */

type WorkAttemptStartRefusal =
  | Readonly<{
      status: "blocked";
      reason:
        | "not_authorized"
        | "execution_unavailable"
        | WorkAttemptWaitingReason;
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
  /** 開始者本人であることの確認。本人でないと確定したら `false`、観測できなければ `"unknown"`。 */
  confirmPrincipal?: () => boolean | "unknown";
  /** 評価時に読んだ開始者。引渡しまでに付け替えられた試行は起動しない。 */
  expectedRequester?: WorkRequester | undefined;
  /** 開始者の権限の監視だけが止めた場合を、取消ではなく失効として閉じるための合図。 */
  authorizationSignal?: AbortSignal | undefined;
  /** 取消・Serverの終了など、評価そのものを止める合図。 */
  scopeSignal?: AbortSignal | undefined;
  previousLaunchGeneration?: string | undefined;
  reviewDecisionId?: string | undefined;
  stopSettlement?: AbortSignal | undefined;
  onStarted?: (
    result: Extract<WorkAttemptStartResult, { status: "started" }>,
  ) => void;
  /** 起動せずに試行の失敗終端を保存できた時に呼ぶ。取り出し役は次の先頭を続けて評価する。 */
  onClosed?: (failureReason: string) => void;
}>;

/** 保存済みの開始者から、この評価で使う実行の権限を組み立てた結果。 */
export type WorkspaceRequesterAuthority =
  | Readonly<{
      status: "allowed";
      access: Omit<WorkHandoffAccess, "confirmWorkspace">;
      /** 引渡しの直前に、開始者本人であることを確認し直す。観測できなければ `"unknown"`。 */
      confirmPrincipal?: () => boolean | "unknown";
      /** 開始者の権限の監視が失効を観測した時に、起動前の処理と実行を止める。 */
      signal?: AbortSignal;
      /** 評価が終わった時、または起動した試行が終わった時に一度だけ呼ぶ。 */
      release?: () => void | Promise<void>;
    }>
  | Readonly<{ status: "denied" }>
  | Readonly<{ status: "unknown" }>;

/** 開始者の資格を受け付けた単位。単発TaskはTask、Objective配下の試行と後続の作成はObjective。 */
export type WorkspaceRequesterUnit =
  | Readonly<{ kind: "task"; taskId: string }>
  | Readonly<{ kind: "objective"; objectiveId: string }>;

/** 作業領域の先頭を一回評価した結果。 */
export type WorkspaceEvaluation =
  | Readonly<{ status: "empty" }>
  | Readonly<{ status: "waiting"; reason: string }>
  /** 開始者の権限を判定できない、または記録を読めない。次のきっかけと見回りに任せる。 */
  | Readonly<{ status: "deferred" }>
  /** Objectiveの次の試行を待機行列へ積んだ、または途中停止を開始前へ戻した。続けて評価する。 */
  | Readonly<{ status: "advanced" }>
  /** 調停の末尾で終了した。終了したObjectiveを返す。 */
  | Readonly<{ status: "ended"; objectiveId: string }>
  | WorkspaceHeadClosed
  | Exclude<WorkAttemptStartResult, { status: "started" }>
  | (Extract<WorkAttemptStartResult, { status: "started" }> &
      Readonly<{ target: WorkAttemptTarget; principalId: string }>);

/**
 * 作業領域の先頭を一回だけ評価する。先頭の読取り、途中停止したObjectiveの修復、Objectiveの前進、
 * 開始者の失効による終了、先頭の起動のうち一つだけを行う。評価の順序ときっかけは呼出し側が持つ。
 * `reader` は記録の読取り、途中停止の修復、失効した試行の終了だけに使い、起動と前進には開始者の権限を使う。
 * 一時停止中の試行は自動で再開しない（判断の適用や明示の継続が待機行列へ戻す）。
 * @trace ARCH-000005
 */
export async function evaluateWorkspaceHead(
  reader: Omit<WorkHandoffAccess, "confirmWorkspace">,
  environment: RepositoryEnvironment,
  workspaceId: string,
  signal: AbortSignal,
  authorize: (
    requester: WorkRequester,
    signal: AbortSignal,
    unit: WorkspaceRequesterUnit,
  ) => WorkspaceRequesterAuthority | Promise<WorkspaceRequesterAuthority>,
  checks?: WorkAttemptStartChecks,
): Promise<WorkspaceEvaluation> {
  if (signal.aborted) return { status: "blocked", reason: "cancelled" };
  if (isExecutionProcessPoisoned()) return { status: "deferred" };
  const head = readWorkDispatchHead(reader, workspaceId);
  if (head.status === "empty") return head;
  if (head.status === "waiting") return head;
  if (head.status === "blocked")
    return head.reason === "not_authorized"
      ? { status: "blocked", reason: "not_authorized" }
      : { status: "deferred" };
  if (head.status === "stranded") {
    // 開始前へ戻すだけで、指定した先頭は終端済みのため待機行列の項目を引き渡さない。
    const repaired = await closeUnlaunchedWorkAttempt(
      reader.root.directory,
      reader.principalId,
      reader.revalidate,
      workspaceId,
      head.coordination.first,
      undefined,
      "start_authorization_lapsed",
      signal,
    );
    if (repaired.status === "unconfirmed") return { status: "deferred" };
    return readWorkDispatchHead(reader, workspaceId).status === "stranded"
      ? { status: "deferred" }
      : { status: "advanced" };
  }
  let judged: WorkspaceRequesterAuthority;
  try {
    const unit: WorkspaceRequesterUnit =
      head.status === "continue"
        ? { kind: "objective", objectiveId: head.coordination.objectiveId }
        : head.origin === "standalone"
          ? { kind: "task", taskId: head.item.taskId }
          : { kind: "objective", objectiveId: head.origin.objectiveId };
    judged = await authorize(head.requester, signal, unit);
  } catch {
    judged = { status: "unknown" };
  }
  let released = false;
  const release = async () => {
    if (released || judged.status !== "allowed") return;
    released = true;
    try {
      await judged.release?.();
    } catch {
      // 権限の監視を閉じられなくても、記録の結果は変えない。
    }
  };
  let handedOver = false;
  try {
    if (head.status === "continue") {
      // 判定不能なら進めない。末尾の試行は既に終端しているため閉じる対象がない。
      if (judged.status === "unknown") return { status: "deferred" };
      if (judged.status === "denied") {
        // 失効した開始者では後続を作らず、理由付きで一時停止にする。本人が継続すれば続きから進む。
        const requester = head.requester;
        // 後続を作る場面でだけ止める。末尾が成功で終わっていなければ記録を変えない。
        const tail = await retryCoordinationContention(
          () =>
            readAuthorizedWorkObjectiveContinuation(reader, head.coordination),
          signal,
        );
        if (tail.status === "blocked" && tail.reason === "work_contended")
          return { status: "waiting", reason: "workspace_busy" };
        if (tail.status !== "available") return { status: "deferred" };
        if (tail.value.kind !== "advance") return { status: "empty" };
        const { taskId: tailTask, attemptId: tailAttempt } =
          tail.value.completion;
        const paused = await retryCoordinationContention(
          async () =>
            setAuthorizedWorkObjectivePaused(
              { ...reader, principalId: requester.principalId },
              head.coordination.objectiveId,
              true,
              {
                reason: "start_authorization_lapsed",
                coordination: head.coordination,
                requester,
                tail: { taskId: tailTask, attemptId: tailAttempt },
              },
            ),
          signal,
        );
        if (paused.status === "saved") return { status: "advanced" };
        if (paused.status === "unconfirmed")
          return {
            status: "unconfirmed",
            ...("recoveryId" in paused &&
              typeof paused.recoveryId === "string" && {
                recoveryId: paused.recoveryId,
              }),
          };
        return paused.status === "blocked" && paused.reason === "work_contended"
          ? { status: "waiting", reason: "workspace_busy" }
          : { status: "deferred" };
      }
      const { access } = judged;
      const scope = judged.signal
        ? AbortSignal.any([signal, judged.signal])
        : signal;
      const tail = await retryCoordinationContention(
        () =>
          readAuthorizedWorkObjectiveContinuation(access, head.coordination),
        scope,
      );
      // 他者が同じ調停を保存中なら、前進の競合と同じく作業領域の使用中として待つ。
      if (tail.status === "blocked" && tail.reason === "work_contended")
        return { status: "waiting", reason: "workspace_busy" };
      if (tail.status !== "available") return { status: "deferred" };
      if (tail.value.kind !== "advance") return { status: "empty" };
      const { completion } = tail.value;
      const next = await retryCoordinationContention(
        () =>
          advanceAuthorizedWorkObjective(access, head.coordination, completion),
        scope,
      );
      if (next.status === "queued") return { status: "advanced" };
      if (next.status === "ended")
        return { status: "ended", objectiveId: head.coordination.objectiveId };
      if (next.status === "unconfirmed")
        return {
          status: "unconfirmed",
          ...("recoveryId" in next &&
            typeof next.recoveryId === "string" && {
              recoveryId: next.recoveryId,
            }),
        };
      return next.status === "blocked" &&
        (next.reason === "workspace_busy" || next.reason === "work_contended")
        ? { status: "waiting", reason: "workspace_busy" }
        : { status: "deferred" };
    }
    const target: WorkspaceHead = {
      ...head.item,
      workspaceId,
      origin: head.origin,
      ...(head.previousLaunchGeneration !== undefined && {
        previousLaunchGeneration: head.previousLaunchGeneration,
      }),
      ...(head.reviewDecisionId !== undefined && {
        reviewDecisionId: head.reviewDecisionId,
      }),
    };
    if (judged.status === "unknown") return { status: "deferred" };
    if (judged.status === "denied") {
      // 失効の終了は開始者の名義で記録する。
      const closer = { ...reader, principalId: head.requester.principalId };
      const closed = await dispatchWorkspaceHead(
        closer,
        environment,
        { ...target, expectedRequester: head.requester },
        signal,
        {
          ...checks,
          lapsedReason: "start_authorization_lapsed",
        },
      );
      // 失効の終了は起動しない。型の上で残る起動結果は判定不能として扱う。
      return closed.status === "started" ? { status: "deferred" } : closed;
    }
    const started = await dispatchWorkspaceHead(
      judged.access,
      environment,
      { ...target, expectedRequester: head.requester },
      judged.signal ? AbortSignal.any([signal, judged.signal]) : signal,
      {
        ...checks,
        ...(judged.confirmPrincipal && {
          confirmPrincipal: judged.confirmPrincipal,
        }),
        ...(judged.signal && {
          authorizationSignal: judged.signal,
          scopeSignal: signal,
        }),
      },
    );
    if (started.status !== "started") return started;
    handedOver = true;
    return Object.freeze({
      ...started,
      completion: started.completion.finally(release),
      target: { ...head.item, workspaceId },
      principalId: judged.access.principalId,
    });
  } finally {
    if (!handedOver) await release();
  }
}

/** 取り出し役が読んだ作業領域の先頭。実行モデルの先頭読取りの結果をそのまま渡す。 */
export type WorkspaceHead = WorkAttemptTarget &
  Readonly<{
    origin: WorkObjectiveTarget | "standalone";
    previousLaunchGeneration?: string;
    reviewDecisionId?: string;
    /** 評価時に読んだ開始者。起動の引渡しで保存済みの値と照合する。 */
    expectedRequester?: WorkRequester;
  }>;

/** 起動せず閉じた結果。閉じられなかった場合は試行を受付済みのまま残す。 */
export type WorkspaceHeadClosed =
  /** 閉じた試行を、操作の履歴などの利用側が同じIDで扱えるよう返す。 */
  | Readonly<{
      status: "closed";
      failureReason: string;
      taskId: string;
      attemptId: string;
    }>
  | Readonly<{ status: "blocked"; reason: string }>
  | Readonly<{ status: "unconfirmed"; recoveryId?: string }>;

/**
 * 作業領域の先頭を一回だけ評価する。開始者の権限がない場合は起動せず理由付きの失敗で閉じ、
 * ある場合は同じ実行枠の中で先頭の試行を起動する。実行枠の競合は短い上限付きで待ち直し、
 * 上限を超えたら待機理由を返して次の評価に任せる。Objectiveの後続は扱わない。
 * @trace ARCH-000005
 */
export async function dispatchWorkspaceHead(
  access: Omit<WorkHandoffAccess, "confirmWorkspace">,
  environment: RepositoryEnvironment,
  head: WorkspaceHead,
  signal: AbortSignal,
  checks?: WorkAttemptStartChecks & Readonly<{ lapsedReason?: string }>,
): Promise<WorkAttemptStartResult | WorkspaceHeadClosed> {
  const { taskId, attemptId, workspaceId } = head;
  const target = { taskId, attemptId, workspaceId };
  const objective = head.origin === "standalone" ? undefined : head.origin;
  const launch = {
    ...checks,
    previousLaunchGeneration: head.previousLaunchGeneration,
    reviewDecisionId: head.reviewDecisionId,
    ...(head.expectedRequester !== undefined && {
      expectedRequester: head.expectedRequester,
    }),
  };
  if (checks?.lapsedReason !== undefined) {
    if (signal.aborted) return { status: "blocked", reason: "cancelled" };
    const closed = await retryCoordinationContention(
      () =>
        closeUnlaunchedWorkAttempt(
          access.root.directory,
          access.principalId,
          access.revalidate,
          workspaceId,
          { taskId, attemptId },
          head.origin,
          checks.lapsedReason as string,
          signal,
          head.previousLaunchGeneration,
          head.reviewDecisionId,
          head.expectedRequester,
        ),
      signal,
    );
    if (closed.status === "unconfirmed")
      return {
        status: "unconfirmed",
        ...("recoveryId" in closed &&
          typeof closed.recoveryId === "string" && {
            recoveryId: closed.recoveryId,
          }),
      };
    if (
      closed.status === "blocked" &&
      "failureReason" in closed &&
      typeof closed.failureReason === "string"
    ) {
      // 一時停止から再開を待っていた試行では、開いたままのAI履歴のGroupも失敗で閉じる。
      closeWorkAttemptAiHistory(environment, attemptId, "failed");
      return {
        status: "closed",
        failureReason: closed.failureReason,
        taskId,
        attemptId,
      };
    }
    return {
      status: "blocked",
      reason:
        closed.status === "blocked" ? closed.reason : "execution_unavailable",
    };
  }
  let closedReason: string | undefined;
  const started = await startVerifiedWorkspaceWorkAttempt(
    access,
    environment,
    target,
    signal,
    objective,
    {
      ...launch,
      onClosed: (failureReason) => {
        closedReason = failureReason;
      },
    },
  );
  // 起動前に失敗終端を保存できた試行は、閉じた結果として次の先頭の評価へ進める。
  if (started.status !== "started" && closedReason !== undefined) {
    // 起動前の失敗でも、再開前から開いていたAI履歴のGroupを失敗で閉じる。
    closeWorkAttemptAiHistory(environment, attemptId, "failed");
    return { status: "closed", failureReason: closedReason, taskId, attemptId };
  }
  return started;
}

async function startVerifiedWorkspaceWorkAttempt(
  access: Omit<WorkHandoffAccess, "confirmWorkspace">,
  environment: RepositoryEnvironment,
  target: WorkAttemptTarget,
  signal: AbortSignal,
  requiredObjective?: WorkObjectiveTarget,
  checks?: WorkAttemptStartChecks,
): Promise<VerifiedWorkAttemptStartResult> {
  const { taskId, attemptId, workspaceId } = target;
  const { revalidate, principalId } = access;
  const { directory } = access.root;
  const exactAccess = {
    root: { directory },
    principalId,
    revalidate,
    launchOwner: access.launchOwner,
  };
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
  const closeUnlaunched = (isCurrent: () => boolean, failureReason: string) =>
    closeUnlaunchedWorkAttempt(
      directory,
      principalId,
      isCurrent,
      workspaceId,
      { taskId, attemptId },
      requiredObjective ?? "standalone",
      failureReason,
      signal,
      checks?.previousLaunchGeneration,
      checks?.reviewDecisionId,
      checks?.expectedRequester,
    );
  if (signal.aborted || checks?.stopSettlement?.aborted || !revalidate())
    return denied;
  // 解放を確認できないプロセスでは新しい実行だけを止める。元の清掃・回復は止めない。
  if (isExecutionProcessPoisoned()) return unavailable;
  const observeHomes = (selections: TaskExecutionSelections) => {
    const executor = inspectProviderHomeCandidate(selections.executor.provider);
    const reviewer =
      selections.reviewer.provider === selections.executor.provider
        ? executor
        : inspectProviderHomeCandidate(selections.reviewer.provider);
    return executor.status === "candidate" &&
      executor.providerHome &&
      reviewer.status === "candidate" &&
      reviewer.providerHome
      ? { executor: executor.providerHome, reviewer: reviewer.providerHome }
      : null;
  };
  const initialPlan = () => {
    const config = readRepositoryEnvironment(
      environment,
    )?.readCoordinatorConfig(directory) ?? {
      status: "blocked" as const,
      reason: "tool_runtime_config_invalid" as const,
    };
    const selected = resolveRepositoryTaskSelections(
      environment,
      directory,
      {},
    );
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
  if (!firstPlan && checks?.reviewDecisionId === undefined) {
    // AI選定やProvider Homeを確定できない。待機で解消しないため起動せず失敗で閉じる。
    if (!signal.aborted && revalidate()) {
      const closed = await closeUnlaunched(
        revalidate,
        "work_execution_plan_unavailable",
      );
      if (closed.status === "blocked" && "failureReason" in closed)
        checks?.onClosed?.("work_execution_plan_unavailable");
    }
    return unavailable;
  }
  if (signal.aborted || !revalidate()) return denied;
  const prepare = async () =>
    isExecutionProcessPoisoned()
      ? unavailable
      : prepareWorkspaceWorkAttempt(
          exactAccess,
          environment,
          workspaceId,
          { taskId, attemptId },
          requiredObjective ?? "standalone",
          signal,
          checks?.stopSettlement,
          // 単発Taskも、引渡しの記録より前に開始者の全体の確認をし直す。
          checks?.confirmPrincipal,
          checks?.previousLaunchGeneration,
          checks?.reviewDecisionId,
          checks?.expectedRequester,
        );
  // 待ち直すのは元Attemptの引渡しだけ。ExecutorとHomeを選び直さない。
  const attempt = await retryCoordinationContention(prepare, signal);
  if (attempt.status === "unconfirmed") return unconfirmed(attempt.recoveryId);
  if (attempt.status !== "prepared") {
    if ("principalLapsed" in attempt && attempt.principalLapsed) {
      // 引渡し前に本人でないと確定した。待機で解消しないため、評価時の失効と同じく失敗で閉じる。
      if (!signal.aborted && revalidate()) {
        // 同じTaskの保存と重なった場合は、引渡しと同じ上限付きで待ち直す。
        const closed = await retryCoordinationContention(
          () => closeUnlaunched(revalidate, "start_authorization_lapsed"),
          signal,
        );
        if (closed.status === "blocked" && "failureReason" in closed)
          checks?.onClosed?.("start_authorization_lapsed");
      }
      return denied;
    }
    // 配置の拒否で失敗終端を保存した試行も、閉じた結果として次の評価へ進める。
    if ("failureReason" in attempt && typeof attempt.failureReason === "string")
      checks?.onClosed?.(attempt.failureReason);
    if (
      attempt.reason === "not_authorized" ||
      isWorkAttemptWaitingReason(attempt.reason)
    )
      return { status: "blocked", reason: attempt.reason };
    return unavailable;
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
  // 起動前に止まった理由を、保存する失敗理由のコードへ揃える。
  const startFailure = (reason: string | undefined) =>
    reason === "work_execution_target_unavailable"
      ? attempt.classifyTargetFailure()
      : reason === "not_authorized"
        ? "start_authorization_lapsed"
        : reason === "principal_unobservable"
          ? "start_authorization_unobservable"
          : reason;
  const finishWithoutStart = async (
    blocked: Extract<
      WorkAttemptStartRefusal,
      { status: "blocked" }
    > = unavailable,
    failureReason?: string,
  ) => {
    // 権限の監視だけが止めた場合は取消ではなく、開始者の失効として閉じる。
    const lapsedBySignal =
      checks?.authorizationSignal?.aborted === true &&
      checks.scopeSignal?.aborted !== true;
    const aborted = signal.aborted && !lapsedBySignal;
    const reason = lapsedBySignal
      ? "start_authorization_lapsed"
      : failureReason;
    const result = await attempt.settle({
      cleanup: "confirmed",
      outcome: aborted ? "cancelled" : "failed",
      ...(!aborted && reason !== undefined && { failureReason: reason }),
    });
    if (result.status === "settled" && !aborted)
      checks?.onClosed?.(reason ?? blocked.reason);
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
    if (!plan)
      return await finishWithoutStart(
        undefined,
        "work_execution_plan_unavailable",
      );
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
      settings = getIsolationSettings(
        readRepositoryEnvironment(environment)?.isolationSettings,
      );
    } catch {
      // 設定を取得できなければDocker側へは一度も発行していない。
      return revalidate()
        ? await finishWithoutStart(
            {
              status: "blocked",
              reason: "docker_environment_start_input_invalid",
              manualRecoveryRequired: false,
            },
            "docker_environment_start_input_invalid",
          )
        : // 引渡しの後に対象・権限を再確認できない場合は、失効と区別する。確定した失効は監視の合図で lapsed に上書きする。
          await finishWithoutStart(denied, "start_authorization_unobservable");
    }
    if (!attempt.setDockerStartupPending(true)) return retainAttemptRecovery();
    const startup = await startDockerEnvironment(
      { signal, verifyBoundary },
      settings,
    );
    if (
      access.launchOwner &&
      (!startup.cleanupConfirmed ||
        startup.requestState === "unknown" ||
        (startup.status !== "ready" && startup.requestState !== "not_issued") ||
        !attempt.setDockerStartupPending(false))
    )
      return retainAttemptRecovery();
    if (startup.status !== "ready" || !verifyBoundary()) {
      if (!revalidate())
        return await finishWithoutStart(
          denied,
          "start_authorization_unobservable",
        );
      const reason =
        startup.status === "ready"
          ? "docker_environment_start_boundary_unconfirmed"
          : (coordinatorTaskPublicReasons.find(
              (value): value is DockerEnvironmentStartReason =>
                value === startup.reason &&
                value.startsWith("docker_environment_start_"),
            ) ?? "docker_environment_start_observation_unknown");
      // 起動後の境界確認で対象が変わった場合は、Dockerではなく作業領域の理由として残す。
      const targetChanged =
        startup.status === "ready" && attempt.observeExecutionTarget() === null;
      return await finishWithoutStart(
        {
          status: "blocked",
          reason,
          manualRecoveryRequired:
            !startup.cleanupConfirmed || startup.requestState !== "not_issued",
        },
        targetChanged ? attempt.classifyTargetFailure() : reason,
      );
    }
    const host = attempt.openHost(signal, checks?.confirmPrincipal);
    if (host.status === "unconfirmed")
      return observeAttemptRecovery(host.settlement);
    if (host.status !== "opened")
      return await finishWithoutStart(
        host.reason === "not_authorized" ? denied : undefined,
        startFailure(host.reason),
      );
    const mount = attempt.prepareExecutionMount();
    if (mount.status === "unconfirmed")
      return observeAttemptRecovery(mount.settlement);
    if (mount.status !== "prepared")
      return await finishWithoutStart(
        undefined,
        startFailure("reason" in mount ? mount.reason : undefined),
      );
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
        return {
          status: "not_started",
          reason: "reason" in prepared ? prepared.reason : undefined,
        } as const;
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
            readRepositoryEnvironment(environment)?.diagnostics,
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
        const content = result.result.normalizedResult;
        // 実行役が完了できなかったと報告した編集段は、レビューへ進めずに止める。
        const executorFailed =
          stage.role === "executor" &&
          status === "completed" &&
          !!content &&
          "changedPaths" in content &&
          content.status === "failed";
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
          ...(executorFailed && { executorFailed: true as const }),
        };
      });
      return { status: "started", completion } as const;
    };
    const initial = { role: "executor", round } as const;
    const first = await startStage(initial, selections);
    if (first.status === "not_started")
      return await finishWithoutStart(
        undefined,
        startFailure("reason" in first ? first.reason : undefined),
      );
    if (first.status === "unconfirmed") return first.result;
    const review = runWorkReview(
      initial,
      first,
      allowance,
      signal,
      startStage,
      async (
        reference,
        outcome,
        roundLimit,
        reviewRejected,
        executorReportedFailure,
      ) => {
        const finish = () =>
          attempt.finishReviewedTask(
            reference,
            outcome,
            roundLimit,
            reviewRejected,
            executorReportedFailure,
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

/**
 * 実行枠と短期ロックの競合だけを短い上限付きで待ち直す。上限を超えた結果はそのまま返し、
 * 次のきっかけと見回りに任せる。取消は待機と新規操作の入口だけで確認する。
 */
async function retryCoordinationContention<
  T extends { status: string; reason?: string },
>(run: () => T | Promise<T>, signal: AbortSignal) {
  const contended = (result: { status: string; reason?: string }) =>
    result.status === "blocked" &&
    (result.reason === "workspace_busy" || result.reason === "work_contended");
  const attempt = () => (signal.aborted ? coordinationCancelled : run());
  const result = await retryWhile(
    await attempt(),
    [25, 100, 250],
    contended,
    attempt,
    signal,
  );
  return signal.aborted && contended(result) ? coordinationCancelled : result;
}
