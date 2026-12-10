/**
 * 実行環境の設定・観測・診断と、技術資源の記録・回復を所有する。
 *
 * @responsibility DIの起動設定、Provider Homeの観測、通常試行・隔離Probe・復旧の技術資源を元の操作記録へ結び付ける。処置はExecutor、保存は実行モデルに委譲する。
 * @trace ARCH-000004, ARCH-000008, ARCH-000010
 */

import { createHash, randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Writable } from "node:stream";
import { isDeepStrictEqual, types } from "node:util";
import {
  getAuthenticationDefinition,
  getBillingPolicy,
} from "@qual-lab/crdd-ai-adapter";
import { readRepositoryManifest } from "@qual-lab/crdd-configuration-model";
import {
  describeIsolationConfiguration,
  type IsolationExecution,
  type IsolationSettings,
  initializeIsolation,
} from "@qual-lab/crdd-docker-isolation";
import { createExecution } from "@qual-lab/crdd-execution-intelligence";
import {
  applyResourceCleanup,
  applyResourceEvent,
  type ExecutionOperationRecord,
  type ExecutionSelection,
  ExecutionStorageBlockedError,
  inspectWorkDockerRestartScope,
  isRepairCheckpointSettled,
  isRepairDisposalSettled,
  observeWorkMaintenanceStorage,
  parseDockerTaskRecoveryId,
  prepareWorkMaintenanceStorage,
  type RecordVersion,
  type RepairCheckpoint,
  type RepairOperationRecord,
  type RepairSaveRequest,
  type RestartCheckpoint,
  readExecutionStorageBinding,
  readInterruptedWorkDockerReference,
  readWorkDockerRepair,
  readWorkHostRecovery,
  resumeWorkDockerRepair,
  resumeWorkDockerRestartCheckpoint,
  saveWorkDockerRepair,
  saveWorkDockerRestartCheckpoint,
  settleInterruptedWorkAttemptRecovery,
  settleWorkDockerRecovery,
  type WorkInterruptionCleanup,
  type WorkInterruptionTarget,
} from "@qual-lab/crdd-execution-model";
import {
  type CompletionResult,
  cleanupResources,
  createExecutor,
  type DockerEnvironmentRestartEvent,
  type DockerEnvironmentResult,
  type Executor,
  type ExecutorRequest,
  type IsolationProbeFacts,
  type IsolationProbeOptions,
  inspectResources,
  type ResourceTarget,
  restartDockerEnvironment,
} from "@qual-lab/crdd-executor";
import {
  getRepository,
  getRepositoryFromWorkingDirectory,
  type Repository,
  readRepositorySnapshot,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import { createCapabilityKind } from "./capability.ts";
import { observeExecutionProcess } from "./execution-process.ts";
import {
  acquireHostOperationLock,
  acquireProviderHomeLock,
  acquireWorkHostRecoveryGeneration,
  bindOwnedIsolationProbe,
  bindRepositoryExecutionDataDirectory,
  borrowCoordinatorRecoveryRepository,
  borrowHostRecoveryManagementDirectory,
  canDiscloseWorkProbeRecovery,
  classifyOwnedOperationDirectoryCreationFailure,
  cleanupOwnedOperationDirectories,
  createOwnedOperationDirectories,
  credentialEnvironmentNamesPresent,
  describeFilesystemPolicy,
  getExecutionIntelligenceStore,
  getOwnedHostRecoveryId,
  observeHostOperationAbsence,
  observeHostRecoveryRoot,
  poisonExecutionProcessAfterCleanupUnknown,
  prepareExecutionStorageIgnore,
  readHostOperationLockRequest,
  RepositoryDataBlockedError,
  readProviderHomeLockRequest,
  readIsolationProbeRecoveryOperation,
  recordHostRecoveryResources,
  recoverOwnedHostDirectories,
  recoverWorkDocker,
  recoverWorkTaskHost,
  recoveryStorageInput,
  registerWorkHostDockerIntent,
  releaseHostOperationRecoveryGeneration,
  type WorkDockerResourceRecoveryDriver,
  withWorkDockerRecoveryRetention,
} from "./host.ts";
import { withRecoveryReadRetention } from "./query.ts";
import {
  isTaskStageRound,
  readExecutionCancellation,
  snapshotJsonValue,
  snapshotPlainArray,
} from "./validation.ts";

/** 見回りが確定した回収世代について、既存の正確な技術回収だけを使う。 @trace ARCH-000008 */
export async function recoverInterruptedWorkResources(
  target: WorkInterruptionTarget,
  signal: AbortSignal,
): Promise<WorkInterruptionCleanup | null> {
  if (signal.aborted || !target.isCurrent()) return null;
  const located = getRepository(target.directory);
  if (located.status !== "completed") return null;
  const observed = borrowCoordinatorRecoveryRepository(located.capability);
  if (
    !observed ||
    observed.repositoryBinding !== target.storageBinding ||
    observed.repositoryRoot !== target.directory
  )
    return null;
  const current = () =>
    !signal.aborted && target.isCurrent() && observed.revalidate();
  const repository = {
    ...observed,
    root: observed.root,
    purpose: observed.purpose,
    revalidate: current,
  };
  if (target.pendingTechnicalLock) {
    finishInterruptedTechnicalPublication(
      target,
      target.pendingTechnicalLock,
      current,
      located.capability,
    );
    // 途中版の確定は資源回収ではない。通常の回収は次の巡回で改めて担当を確認する。
    return null;
  }
  const hostId = `host-operation.${target.operationId}`;
  const host = readWorkHostRecovery(
    recoveryStorageInput(repository),
    hostId,
    false,
    true,
  );
  if (
    (host.status !== "recorded" && host.status !== "terminal_pending") ||
    (host.status === "recorded" && host.record.purpose !== "task") ||
    !current()
  )
    return null;
  const docker = readInterruptedWorkDockerReference(
    target.directory,
    target.storageBinding,
    target.taskId,
    target.operationId,
    target,
  );
  const observeHostAbsence = (operationId: string) =>
    current()
      ? observeHostOperationAbsence(target.directory, operationId)
      : null;
  if (docker.status === "missing" || docker.status === "released") {
    const evidence = docker.status === "released" ? docker.evidence : undefined;
    const verifyDockerClosure =
      evidence === undefined
        ? undefined
        : () => {
            if (!current()) return false;
            const fresh = readInterruptedWorkDockerReference(
              target.directory,
              target.storageBinding,
              target.taskId,
              target.operationId,
              target,
            );
            return (
              fresh.status === "released" &&
              fresh.evidence === evidence &&
              current()
            );
          };
    const recovered = recoverWorkTaskHost(
      repository,
      hostId,
      signal,
      host.status === "terminal_pending",
      verifyDockerClosure,
      target.acquireTechnicalLock,
    );
    return recovered.outcome.status === "recovered" &&
      recovered.confirmation &&
      current()
      ? {
          target,
          recoveryId: hostId,
          hostRecovery: {
            ...recovered.confirmation,
            ...(evidence !== undefined && { releasedDockerStages: evidence }),
          },
          observeHostAbsence,
        }
      : null;
  }
  if (docker.status !== "recorded") return null;
  const verifyStageSequence = () => {
    if (!current()) return false;
    const fresh = readInterruptedWorkDockerReference(
      target.directory,
      target.storageBinding,
      target.taskId,
      target.operationId,
      target,
    );
    return (
      fresh.status === "recorded" &&
      fresh.recoveryId === docker.recoveryId &&
      current()
    );
  };
  const recovered = await recoverWorkDocker(
    repository,
    docker.recoveryId,
    providerHomesDirectoryCandidate(),
    signal,
    current,
    workDockerResourceRecoveryDriver,
    target.acquireTechnicalLock,
    verifyStageSequence,
  );
  return recovered?.status === "recovered" && current()
    ? { target, recoveryId: docker.recoveryId, observeHostAbsence }
    : null;
}

function finishInterruptedTechnicalPublication(
  target: WorkInterruptionTarget,
  pending: NonNullable<WorkInterruptionTarget["pendingTechnicalLock"]>,
  current: () => boolean,
  repository: Repository,
) {
  const observe = (capture?: (home: string) => void) =>
    readInterruptedWorkDockerReference(
      target.directory,
      target.storageBinding,
      target.taskId,
      target.operationId,
      target,
      capture,
    );
  if (pending.recoveryId === null) {
    const check = () =>
      current() && observe().status !== "unconfirmed" && current();
    const request = readHostOperationLockRequest(
      repository,
      target.operationId,
    );
    if (request && check()) pending.finish(request, check);
    return;
  }
  const readHome = () => {
    let home: string | undefined;
    const observed = observe((candidate) => {
      home = candidate;
    });
    return observed.status === "recorded" &&
      observed.recoveryId === pending.recoveryId
      ? home
      : undefined;
  };
  const home = readHome();
  const directory = providerHomesDirectoryCandidate();
  if (!home || !directory || !current()) return;
  const check = () =>
    current() &&
    providerHomesDirectoryCandidate() === directory &&
    readHome() === home &&
    current();
  const request = readProviderHomeLockRequest(home, directory);
  if (request && check()) pending.finish(request, check);
}
const LIFECYCLE_NOTICE_TIMEOUT_MS = 5_000;
const lifecycleNoticeMonitors = new Map<
  Writable,
  {
    pending: Set<(succeeded: boolean) => void>;
    failPending: () => void;
    ready: boolean;
  }
>();

/** 試行を書き換える経路では、取消とリポジトリ正本のGit配置を確認する。 @trace ARCH-000008 */
function workRecoveryWriteAuthority(
  repository: ReturnType<typeof borrowCoordinatorRecoveryRepository>,
  signal: AbortSignal,
) {
  let primary: boolean | undefined;
  return () => {
    if (readExecutionCancellation(signal) !== false || !repository)
      return false;
    if (primary === undefined) {
      const placement = getRepository(repository.repositoryRoot, "placement");
      primary =
        placement.status === "completed" &&
        placement.placement.directory === repository.repositoryRoot &&
        !placement.placement.linked;
    }
    return primary;
  };
}

/**
 * exactな回復参照を既存の種類別Ownerで再入場する。
 * @responsibility CLIにあった対象相関と種類別接続を実行Ownerへ戻す。
 * @trace ARCH-000008
 * @input recoveryId: 元参照、rootCapability: 現在Repository、signal: 取消。
 * @returns 元参照に結合した既存回復結果又は固定拒否。
 * @precondition 呼出し元が今回の回復を明示要求する。
 * @postcondition 相関が確認できない対象へ処置せず、内部Rootを返さない。
 * @effect 既存の現在状態観測と、確認済みexact対象の正式回復だけ。
 * @failure 不正Signal・取消・対象不明では処置を開始しない。
 * @invariant 新しい回復ID・Registry・再試行・汎用強制清掃を追加しない。
 * @boundary 正式回復操作と既存Task／Host／診断／修復Owner。
 * @security 種類名だけで所有権を認定せず、元のRoot相関を必要とする。
 * @concurrency Taskの既存非同期取消を伝播する。同期Host処理に存在しない中断保証を作らない。
 */
export async function resumeWorkRecovery(
  recoveryId: string,
  rootCapability: unknown,
  signal: AbortSignal,
  confirmedDirectory?: string,
): Promise<RecoveryResult> {
  const cancellation = readExecutionCancellation(signal);
  if (cancellation !== false) {
    if (recoveryId.startsWith("docker-repair."))
      return Object.freeze({
        status: "blocked" as const,
        reason:
          cancellation === null
            ? ("docker_repair_boundary_unavailable" as const)
            : ("docker_repair_cancelled" as const),
        recoveryId,
        finalCheckpointConfirmed: false,
        outcomeConfirmed: false,
        retentionConfirmed: false,
        retentionReviewAfter: null,
        completionConfirmed: false,
        operationCleanupConfirmed: false,
      });
    return Object.freeze({
      status: "blocked" as const,
      reason:
        cancellation === null
          ? "coordinator_recovery_signal_invalid"
          : "coordinator_recovery_cancelled",
      recoveryId,
      hostCleanupCompleted: false,
    });
  }
  if (recoveryId.startsWith("docker-task.")) {
    const repository = borrowCoordinatorRecoveryRepository(
      rootCapability,
      confirmedDirectory,
    );
    const access = recoveryStorageInput(repository);
    const mayWrite = workRecoveryWriteAuthority(repository, signal);
    if (repository && access) {
      const publication = await resumeInterruptedWorkPublication(
        repository,
        recoveryId,
        mayWrite,
        "crdd-coordinator/work-docker-technical-recovery/v1",
      );
      if (publication) return publication;
    }
    const result = settleWorkDockerRecovery(access, recoveryId, mayWrite);
    if (
      result.status === "blocked" &&
      result.reason === "work_docker_terminal_unconfirmed" &&
      !result.workRecoveryId &&
      repository &&
      access &&
      mayWrite()
    ) {
      const technical = await recoverWorkDocker(
        repository,
        recoveryId,
        providerHomesDirectoryCandidate(),
        signal,
        mayWrite,
        workDockerResourceRecoveryDriver,
      );
      if (technical?.status === "recovered") {
        const interrupted = await settleInterruptedWorkAttemptRecovery(
          access,
          recoveryId,
          {
            mayWrite,
            observeProcess: observeExecutionProcess,
            observeHostAbsence: (operationId) =>
              observeHostOperationAbsence(
                repository.repositoryRoot,
                operationId,
              ),
          },
        );
        const authorized = repository.revalidate();
        if (!authorized) {
          const denied = {
            contract: technical.contract,
            status: "blocked" as const,
            reason: "work_docker_technical_owner_unavailable",
            recoveryId: null,
            technicalRecoveryCompleted: false,
            taskRecoveryCompleted: false,
          };
          return interrupted.status === "unconfirmed"
            ? withWorkDockerRecoveryRetention(
                repository,
                access,
                interrupted,
                denied,
              )
            : denied;
        }
        if (interrupted.status === "unconfirmed") {
          const outcome = {
            ...technical,
            status: "blocked" as const,
            reason: "work_docker_interruption_storage_unconfirmed",
          };
          return withWorkDockerRecoveryRetention(
            repository,
            access,
            interrupted,
            outcome,
          );
        }
        if (interrupted.status === "recovered")
          return {
            ...technical,
            reason: "work_docker_interrupted_attempt_recovered",
            taskRecoveryCompleted: true,
          };
        if ("workRecoveryId" in interrupted && interrupted.workRecoveryId)
          return {
            ...technical,
            taskRecoveryReason: interrupted.reason,
            workRecoveryId: interrupted.workRecoveryId,
          };
        if (interrupted.status === "blocked")
          return {
            ...technical,
            taskRecoveryReason:
              interrupted.reason === "work_interruption_publication_unconfirmed"
                ? "work_docker_terminal_unconfirmed"
                : interrupted.reason,
          };
      }
      if (technical) return technical;
    }
    if (result.status !== "not_work_storage")
      return {
        contract: "crdd-coordinator/work-docker-task-recovery/v1" as const,
        status: result.status,
        reason:
          result.status === "recovered"
            ? "work_docker_task_recovered"
            : result.reason,
        recoveryId,
        taskRecoveryCompleted: result.status === "recovered",
        ...("workRecoveryId" in result &&
          result.workRecoveryId && { workRecoveryId: result.workRecoveryId }),
      };
    // 現行記録がない領域では、旧記録を開いたり回復処置を発行したりしない。
    return {
      status: "blocked",
      reason: "coordinator_recovery_current_operation_unconfirmed",
      recoveryId,
      hostCleanupCompleted: false,
    } as const;
  }
  if (recoveryId.startsWith("docker-repair."))
    return projectDockerRepairObservation(
      await executeDockerRepair(
        rootCapability,
        signal,
        recoveryId,
        "repair",
        confirmedDirectory,
      ),
      recoveryId,
    );
  const repository = borrowCoordinatorRecoveryRepository(
    rootCapability,
    confirmedDirectory,
  );
  if (!repository || !/^host-operation\.OP-[0-9]{6,}$/u.test(recoveryId))
    return Object.freeze({
      status: "blocked" as const,
      reason: "coordinator_recovery_current_operation_unconfirmed",
      recoveryId,
      hostCleanupCompleted: false,
    });
  const publication = await resumeInterruptedWorkPublication(
    repository,
    recoveryId,
    workRecoveryWriteAuthority(repository, signal),
    "crdd-coordinator/work-host-technical-recovery/v1",
  );
  if (publication) return publication;
  const workHost = readWorkHostRecovery(
    recoveryStorageInput(repository),
    recoveryId,
    false,
    true,
  );
  if (workHost.status !== "not_work_storage") {
    if (
      workHost.status === "recorded" &&
      workHost.record.purpose === "isolation_probe"
    )
      return recoverDockerIsolationProbe(recoveryId, repository, signal);
    if (
      workHost.status === "terminal_pending" ||
      (workHost.status === "recorded" && workHost.record.purpose === "task")
    ) {
      const { outcome: recovered, confirmation } = recoverWorkTaskHost(
        repository,
        recoveryId,
        signal,
        workHost.status === "terminal_pending",
      );
      if (recovered.status !== "recovered") return recovered;
      const interrupted = await settleInterruptedWorkAttemptRecovery(
        recoveryStorageInput(repository),
        recoveryId,
        {
          mayWrite: workRecoveryWriteAuthority(repository, signal),
          observeProcess: observeExecutionProcess,
          observeHostAbsence: (operationId) =>
            observeHostOperationAbsence(repository.repositoryRoot, operationId),
          ...(confirmation && { hostRecovery: confirmation }),
        },
      );
      const contract =
        "crdd-coordinator/work-host-technical-recovery/v1" as const;
      if (!repository.revalidate()) {
        const denied = {
          contract,
          status: "blocked" as const,
          reason: "coordinator_recovery_current_operation_unconfirmed",
          recoveryId: null,
          hostCleanupCompleted: false,
          technicalRecoveryCompleted: false,
          taskRecoveryCompleted: false,
        };
        return denied;
      }
      return {
        ...recovered,
        contract,
        recoveryId,
        technicalRecoveryCompleted: true,
        taskRecoveryCompleted: interrupted.status === "recovered",
        ...(interrupted.status === "blocked" && {
          taskRecoveryReason:
            interrupted.reason === "work_docker_terminal_unconfirmed"
              ? "work_host_attempt_unconfirmed"
              : interrupted.reason,
          ...("workRecoveryId" in interrupted &&
            interrupted.workRecoveryId && {
              workRecoveryId: interrupted.workRecoveryId,
            }),
        }),
      };
    }
    return withRecoveryReadRetention(
      {
        status: "blocked",
        reason: "coordinator_recovery_current_operation_unconfirmed",
        recoveryId,
        hostCleanupCompleted: false,
      } as const,
      workHost,
    );
  }
  return {
    status: "blocked",
    reason: "coordinator_recovery_current_operation_unconfirmed",
    recoveryId,
    hostCleanupCompleted: false,
  } as const;
}

/** 終了証跡のある同じ途中版だけを、技術処置を再発行せずに確定する。 @trace ARCH-000008 */
async function resumeInterruptedWorkPublication(
  repository: NonNullable<
    ReturnType<typeof borrowCoordinatorRecoveryRepository>
  >,
  recoveryId: string,
  mayWrite: () => boolean,
  contract:
    | "crdd-coordinator/work-docker-technical-recovery/v1"
    | "crdd-coordinator/work-host-technical-recovery/v1",
) {
  const current = () => mayWrite() && repository.revalidate();
  const publication = await settleInterruptedWorkAttemptRecovery(
    recoveryStorageInput(repository),
    recoveryId,
    {
      mayWrite: current,
      observeProcess: observeExecutionProcess,
      observeHostAbsence: (operationId) =>
        observeHostOperationAbsence(repository.repositoryRoot, operationId),
      publicationOnly: true,
    },
  );
  const host = contract === "crdd-coordinator/work-host-technical-recovery/v1";
  const workRecoveryId =
    "workRecoveryId" in publication ? publication.workRecoveryId : undefined;
  if (
    publication.status !== "recovered" &&
    !workRecoveryId &&
    !(
      publication.status === "blocked" &&
      publication.reason === "work_interruption_publication_unconfirmed"
    )
  )
    return;
  if (!current())
    return {
      contract,
      status: "blocked" as const,
      reason: "coordinator_recovery_current_operation_unconfirmed",
      recoveryId: null,
      hostCleanupCompleted: false,
      technicalRecoveryCompleted: false,
      taskRecoveryCompleted: false,
    };
  if (publication.status === "recovered")
    return {
      contract,
      status: "recovered" as const,
      reason: host
        ? "work_host_attempt_recovered"
        : "work_docker_interrupted_attempt_recovered",
      recoveryId,
      hostCleanupCompleted: host,
      technicalRecoveryCompleted: true,
      taskRecoveryCompleted: true,
    };
  return {
    contract,
    status: "blocked" as const,
    reason: host
      ? "work_host_attempt_unconfirmed"
      : "work_docker_interruption_storage_unconfirmed",
    recoveryId,
    workRecoveryId,
    hostCleanupCompleted: false,
    technicalRecoveryCompleted: false,
    taskRecoveryCompleted: false,
  };
}

const isolationSettings = (() => {
  try {
    return initializeIsolation({
      windowsDirectory: process.env.SystemRoot ?? "",
      userHomeDirectory: os.userInfo().homedir,
      ...(process.env.LOCALAPPDATA
        ? { desktop: { userDataDirectory: process.env.LOCALAPPDATA } }
        : {}),
    });
  } catch {
    return null;
  }
})();

/** 初期化不成立時はDocker要求を発行せず停止する。操作中の再取得はしない。 */
export function getIsolationSettings(): IsolationSettings {
  if (!isolationSettings) throw Error("isolation_settings_unavailable");
  return isolationSettings;
}

/**
 * 診断通知を既存の出力先へ書き込む関数を構築する。
 *
 * @responsibility 診断通知の書込み結果、期限および共有監視の解除を扱う。
 * @trace ARCH-000008
 * @input stream: Writable、prefix: Lifecycle／選定／送信案内の固定表示prefix。
 * @returns write完了でresolve、error／close／既存期限でrejectする通知関数。
 * @precondition 「stream: Writable」がcreateLifecycleNoticeReporterの入力契約を満たす。
 * @postcondition createLifecycleNoticeReporterの責務を完了した結果だけを返す。
 * @effect 呼出し時だけ非秘密通知を書き、各通知のTimerと最後の通知で共有監視を解除する。
 * @failure 出力先が使用不能、監視登録・書込みが失敗、または期限に達したときは通知を拒否する。
 * @invariant 同じ出力先の監視は1組とし、待ちがなくなれば保持しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security createLifecycleNoticeReporterはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency 出力先のerror／closeは待機中の全通知、完了・期限は通知ごとに確定する。
 */
export function createLifecycleNoticeReporter(
  stream: Writable,
  prefix:
    | "[Coordinator lifecycle]"
    | "[Coordinator selection]"
    | "[Coordinator authorization]" = "[Coordinator lifecycle]",
) {
  return (notice: Readonly<Record<string, unknown>>): Promise<void> => {
    const existing = lifecycleNoticeMonitors.get(stream);
    if (!stream.writable || stream.destroyed || (existing && !existing.ready))
      return Promise.reject(Error("lifecycle_notice_unavailable"));
    return new Promise<void>((resolve, reject) => {
      const pending =
        existing?.pending ?? new Set<(succeeded: boolean) => void>();
      const failPending =
        existing?.failPending ??
        (() => {
          for (const finish of pending) finish(false);
        });
      const monitor = existing ?? { pending, failPending, ready: false };
      const stopMonitoring = () => {
        monitor.ready = false;
        stream.off("error", failPending);
        stream.off("close", failPending);
        lifecycleNoticeMonitors.delete(stream);
      };
      const settle = (succeeded: boolean) => {
        if (!pending.delete(settle)) return;
        clearTimeout(timer);
        if (pending.size === 0 && monitor.ready) stopMonitoring();
        if (succeeded) resolve();
        else reject(Error("lifecycle_notice_unavailable"));
      };
      const timer = setTimeout(
        () => settle(false),
        LIFECYCLE_NOTICE_TIMEOUT_MS,
      );
      pending.add(settle);
      if (!existing) {
        lifecycleNoticeMonitors.set(stream, monitor);
        try {
          stream.on("error", failPending);
          stream.on("close", failPending);
        } catch {
          failPending();
        }
        // newListener等を介した同期失敗で終わった後に監視を残さない。
        if (!pending.has(settle)) {
          stopMonitoring();
          return;
        }
        monitor.ready = true;
      }
      try {
        stream.write(
          `${prefix} ${JSON.stringify(notice)}\n`,
          "utf8",
          (error) => {
            if (error === undefined || error === null) settle(true);
          },
        );
      } catch {
        settle(false);
      }
    });
  };
}

/**
 * 開始済みの実行へ取消を搬送し、元の完了通知を待つ。
 *
 * @responsibility 取消搬送、完了待機と監視解除を一つの呼出しへ収束させる。
 * @trace ARCH-000004
 * @input 検証済みの制御参照、完了Promise、固定取消操作と取消Signal。
 * @returns 完了の観測結果。Promise拒否はunknownと元Errorを内部で返す。
 * @precondition 呼出し側が開始結果と各入力の形を検証済みである。
 * @postcondition 元の完了待機が終端し、登録したabort監視を解除する。
 * @effect 同じ実行へ取消要求を渡す。新しい実行やProvider要求は作らない。
 * @failure 取消の失敗で完了待機を切り離さず、完了拒否は未観測として保持する。
 * @invariant Signalによる取消搬送は一度だけで、取消の応答をcleanupの根拠にしない。
 * @boundary 開始済みのTask、Advice、Doctor診断の制御参照と完了通知のProcess内境界。
 * @security 制御参照や未検証の完了値を公開結果・ログへ出さない。
 * @concurrency 登録前の同期取消も確認し、元のPromiseを必ず待つ。
 */
export async function observeExecutionCompletion<T>(
  started: Readonly<{
    controlCapability: object;
    completion: Promise<T>;
  }>,
  cancelExecution: (controlCapability: object) => unknown,
  cancellationSignal: AbortSignal,
): Promise<ExecutionCompletionObservation<T>> {
  let cancellationTransferred = false;
  /**
   * 同じ実行へSignal取消を一度だけ転送する。
   *
   * @responsibility 取消搬送の重複と未処理rejectionを防ぎ、元の完了待機を維持する。
   * @trace ARCH-000004
   * @input N/A: 閉包内の制御参照と搬送状態を使用する。
   * @returns N/A: 完了結果を返さない。
   * @precondition 開始結果の制御参照が検証済みである。
   * @postcondition 取消搬送済みの事実を保持し、再呼出しで重複搬送しない。
   * @effect 同じ実行の固定取消操作へ要求を渡す。
   * @failure 同期例外とPromise拒否を処置し、完了待機へ委ねる。
   * @invariant 取消搬送をcleanup成立として扱わない。
   * @boundary Process内の取消Signalと開始済み実行の制御操作。
   * @security 新しいAuthorityや実行を作らない。
   * @concurrency 搬送済みフラグを取消呼出し前に確定する。
   */
  const forwardCancellation = () => {
    if (cancellationTransferred) return;
    cancellationTransferred = true;
    try {
      const settlement = cancelExecution(started.controlCapability);
      if (settlement instanceof Promise) settlement.catch(() => {});
    } catch {
      // 取消入口の失敗で元の完了待機を切り離さない。
    }
  };
  cancellationSignal.addEventListener("abort", forwardCancellation, {
    once: true,
  });
  if (cancellationSignal.aborted) forwardCancellation();
  try {
    const rawCompletion = await started.completion;
    return { status: "observed", rawCompletion, cancellationTransferred };
  } catch (error) {
    return { status: "unknown", error };
  } finally {
    cancellationSignal.removeEventListener("abort", forwardCancellation);
  }
}

/**
 * 完了Promiseの観測結果を表す。
 *
 * @responsibility 未検証の完了値と取消搬送事実、完了拒否を区別する。
 * @trace ARCH-000004
 * @shape observedはrawCompletionとcancellationTransferred、unknownは観測不能と元の拒否値を内部で保持する。
 * @invariant observedは実行成功や資源回収の成立を意味しない。
 * @boundary Process内の完了観測と上位結果検証の境界。
 * @security rawCompletionと拒否Errorを公開結果やログへ直接搬送しない。
 * @compatibility 利用側はstatusで分岐し、未検証値を正式な実行結果として扱わない。
 */
type ExecutionCompletionObservation<T = unknown> =
  | Readonly<{
      status: "observed";
      rawCompletion: T;
      cancellationTransferred: boolean;
    }>
  | Readonly<{ status: "unknown"; error: unknown }>;

/**
 * 同じRoot・Revision・修復Identityで技術処置と保存を直列化する。
 * @responsibility 準備保存・各checkpoint・join後の最終保存を既存Writerへ渡す。
 * @trace ARCH-000008
 * @input rootCapability: 検証済みRoot、signal: 取消、requestedRecoveryId: 再入場時のexact参照、purpose: 明示修復または明示保持。
 * @returns 保存確認とNative回収確認を分けた局所結果。
 * @precondition 明示修復を許可したCLI組立てから呼ぶ。Repository-local親領域は既存配置。
 * @postcondition 保存拒否後の新処置と返却後の保存通知を拒否する。
 * @effect 修復用途だけ固定DI修復と分割保存Writerを使う。
 * @failure 不明・競合・失効と旧保存では処置を開始しない。
 * @invariant 保存JSONからRoot・実行許可・Native生存を復元しない。
 * @boundary 呼出しOwner、状態保存、下位の技術Session。
 * @security 任意Path・Command・OS種別・署名を入力に持たない。
 * @concurrency 短期保存排他は既存Writer、技術排他はDIが所有する。
 */
export async function executeDockerRepair(
  rootCapability: unknown,
  signal: AbortSignal,
  requestedRecoveryId: string | null = null,
  purpose: "repair" | "retain" = "repair",
  confirmedDirectory?: string,
) {
  let recoveryId: string | null = requestedRecoveryId;
  let ownerAlive = true;
  let storageFailed = false;
  let prepared = false;
  let preparedCalls = 0;
  let version: RecordVersion | null = null;
  let target: RepairOperationRecord | null = null;
  let checkpointSettled = false;
  let disposalSettled = false;
  let operationCleanupConfirmed = false;
  let finalCheckpointConfirmed = false;
  let outcomeConfirmed = false;
  let retentionConfirmed = false;
  let retentionReviewAfter: string | null = null;
  let completionConfirmed = false;
  let workRecoveryId: string | undefined;
  const repository = borrowCoordinatorRecoveryRepository(
    rootCapability,
    confirmedDirectory,
  );
  /**
   * 保存不成立を技術成功と分けて返す。
   * @responsibility exact参照とNative回収事実を保持する。
   * @trace ARCH-000008
   * @input reason: 閉じた停止理由。
   * @returns 確認済みの事実と不明を分けた観測または停止結果。
   * @precondition 呼出し内で観測済みの事実だけを使う。
   * @postcondition 最終保存の確定を確認できなければ成功を主張しない。
   * @effect 分割保存では公開直前に現在のRoot認可を再確認する。
   * @failure 認可不明は明示された回復参照以外の詳細を公開しない。
   * @invariant Native回収成功と保存成功を同一視しない。
   * @boundary 内部呼出しと後続CLI投影。
   * @security 生Path・秘密・実行許可を返さない。
   * @concurrency N/A: 同期構築。
   */
  const repairResult = (
    reason = target?.primaryFailure?.reason ??
      (target?.outcome && target.outcome.status !== "recovered"
        ? target.outcome.reason
        : "docker_repair_state_unavailable"),
    status: "observed" | "blocked" = "blocked",
    technicalStatus?: string | null,
  ) => {
    let disclose = repository === null;
    try {
      if (repository) disclose = repository.revalidate();
    } catch {
      disclose = false;
    }
    if (!disclose)
      return Object.freeze({
        status: "blocked" as const,
        reason: "docker_repair_observation_unknown",
        recoveryId: requestedRecoveryId,
        finalCheckpointConfirmed: false,
        outcomeConfirmed: false,
        retentionConfirmed: false,
        retentionReviewAfter: null,
        completionConfirmed: false,
        operationCleanupConfirmed: false,
        ...(technicalStatus !== undefined && { technicalStatus: null }),
      });
    return Object.freeze({
      status,
      reason,
      recoveryId,
      ...(workRecoveryId && { workRecoveryId }),
      finalCheckpointConfirmed,
      outcomeConfirmed,
      retentionConfirmed,
      retentionReviewAfter,
      completionConfirmed,
      operationCleanupConfirmed,
      ...(technicalStatus !== undefined && { technicalStatus }),
    });
  };
  const stopped = (reason?: string) => repairResult(reason);
  const observed = (reason: string, technicalStatus: string | null) =>
    repairResult(reason, "observed", technicalStatus);
  /**
   * 同じ私有呼出しと現在Repository結合を確認する。
   * @responsibility 取消と保存Owner失効を区別する。
   * @trace ARCH-000008
   * @input N/A: 捕捉済み保存先・生存・保存状態。
   * @returns 生存する同じOwnerだけtrue。
   * @precondition 呼出し開始時に既存Root Ownerへ借用済み。
   * @postcondition 保存失敗後やfinally後にはfalse。
   * @effect 保存先の物理実体を観測する。Gitは読まない。
   * @failure 例外と観測不能はfalse。
   * @invariant signal取消だけでは既発生事実の保存資格を失わない。
   * @boundary 呼出しと既存Root Owner。
   * @security 保存値を現在Ownerの代用にしない。
   * @concurrency 同期確認。
   */
  const currentOwner = () => {
    try {
      return ownerAlive && !storageFailed && repository?.revalidate() === true;
    } catch {
      return false;
    }
  };
  const captureRepairRecord = (
    value: Extract<
      ReturnType<typeof readWorkDockerRepair>,
      { operation: RepairOperationRecord }
    >,
  ) => {
    version = value.version;
    checkpointSettled = isRepairCheckpointSettled(value.operation.checkpoint);
    disposalSettled = isRepairDisposalSettled(
      value.operation.disposal?.checkpoint,
    );
    return value.operation;
  };
  /**
   * 修復の論理更新をモデルへ渡して確定結果を受け取る。
   * @responsibility Snapshotを構築せず、保存確認済みの改訂だけを次のCAS元版へ進める。
   * @trace ARCH-000008
   * @input change: 固定更新。observedAfterExecution: DI終了後に観測した事実の記録だけ。
   * @returns 保存確認と排他解放が共同成立した場合だけtrue。
   * @precondition 同exact回復参照と現在Ownerが確定済み。
   * @postcondition 不明保存後のcallback再利用を拒否する。
   * @effect 既存の状態Writerと短期排他。
   * @failure 拒否・不明・例外はsticky停止。
   * @invariant 元版・対象外操作を推測または復元しない。
   * @boundary 保存候補と物理Writer。
   * @security 新Store・Lock・Pathを作らない。
   * @concurrency 元版全文のCASは既存Writerへ委譲する。
   */
  const save = (
    change: RepairSaveRequest["change"] | { kind: "complete" },
    observedAfterExecution = false,
  ) => {
    const revalidate = () =>
      ownerAlive &&
      !storageFailed &&
      (observedAfterExecution
        ? repository !== null &&
          readExecutionStorageBinding(repository.repositoryRoot) ===
            repository.repositoryBinding
        : currentOwner());
    if (!repository || !recoveryId || !revalidate()) {
      storageFailed = true;
      return false;
    }
    try {
      const storage = {
        purpose: "recovery",
        root: { directory: repository.repositoryRoot },
        revalidate,
      };
      const recordOwner = () => ownerAlive && !storageFailed;
      const result = saveWorkDockerRepair(
        storage,
        recoveryId,
        { expected: version, change },
        recordOwner,
      );
      if (result.status !== "saved") {
        if (change.kind === "create")
          recoveryId =
            result.status === "unconfirmed"
              ? (result.recoveryId ?? null)
              : null;
        storageFailed = true;
        return false;
      }
      target = captureRepairRecord(result);
      return change.kind !== "complete" || result.completedAt !== null;
    } catch {
      storageFailed = true;
      return false;
    }
  };
  /**
   * 技術checkpointだけを対象修復の次版へ結合する。
   * @responsibility 保持物とdispositionの相関を維持する。
   * @trace ARCH-000008
   * @input value: 同じDIからの技術値。primaryFailure: 一次失敗。observedAfterExecution: DI終了後の最終観測。
   * @returns 同じWriterの確認結果。
   * @precondition 初回Identityと準備checkpointを保存済み。
   * @postcondition 他操作・一次失敗・outcomeを変更しない。
   * @effect 対象修復の単調な状態保存だけ。
   * @failure 未準備・失効・不正遷移はfalse。
   * @invariant 技術観測から人間の保持承認を生成しない。
   * @boundary DI通知と上位保存。
   * @security 保存済みflagは技術準備前の許可条件にしない。
   * @concurrency 同期保存通知。
   */
  const checkpoint = (
    value: RepairCheckpoint,
    primaryFailure: RepairOperationRecord["primaryFailure"] = null,
    observedAfterExecution = false,
  ) => {
    if (!prepared || !target || !repository) return false;
    return save(
      {
        kind: "checkpoint",
        update: {
          phase: target.phase,
          checkpoint: value,
          disposition:
            value.stale === "retained"
              ? target.disposition === "retained_by_human_decision"
                ? target.disposition
                : "pending_human_decision"
              : "not_applicable",
          primaryFailure: target.primaryFailure ?? primaryFailure,
          outcome: target.outcome,
        },
      },
      observedAfterExecution,
    );
  };
  /**
   * 元修復を変えず、固定三用途を意図保存と実回収へ直列接続する。
   * @responsibility 不確かな要求窓を保持し、前用途の不明後に処置を広げない。
   * @trace ARCH-000008
   * @input N/A: 同呼出しのexact操作・現在本文・既存Writer。
   * @returns 三用途の保存済み不存在だけを確認し、履歴・完了は確定しない。
   * @precondition 初回技術終了またはexact IDの専用再入場。
   * @postcondition 元checkpoint・outcome・一次失敗・他操作を保全する。
   * @effect 専用用途の既存Writer／ReaderとDIの固定一用途回収。
   * @failure 保存・読戻し・解放・現在Owner・回収不明はそこで停止。
   * @invariant 新Session・Store・Lockを作らず、過去のissued／unknownを変更しない。
   * @boundary Coordinatorの保存OwnerとDIの物理処置。
   * @security callbackの保存確認をWriterのKernel内へ流用しない。
   * @concurrency 各Effect前は既存Readerで同じ保存本文と現在Ownerを再確認する。
   */
  const settleDisposal = async () => {
    if (
      !repository ||
      !target ||
      !version ||
      !recoveryId ||
      !currentOwner() ||
      signal.aborted
    )
      return false;
    if (
      target.phase === "awaiting_disposition" &&
      target.disposition === "pending_human_decision"
    ) {
      if (
        !save({
          kind: "disposal_decision",
          decidedAt: new Date().toISOString(),
        })
      )
        return false;
    }
    if (
      target.phase !== "settling" ||
      target.disposition !== "discard" ||
      !target.disposal ||
      !target.checkpoint ||
      target.outcome?.status !== "recovered" ||
      target.primaryFailure !== null
    )
      return false;
    const identityJson = target.identityJson;
    const identity = JSON.parse(identityJson) as {
      operationNonce: string;
    };
    for (const purpose of ["primary", "failed", "auxiliary"] as const) {
      if (
        !target?.disposal ||
        !target.checkpoint ||
        signal.aborted ||
        !currentOwner()
      )
        return false;
      let item = target.disposal.checkpoint.directories[purpose];
      if (item.absence === "confirmed_absent") continue;
      const freshIntent = item.intent === "not_saved";
      const intent = {
        ...target.disposal.checkpoint,
        directories: {
          ...target.disposal.checkpoint.directories,
          [purpose]: freshIntent
            ? { intent: "saved", request: "not_issued", absence: "unobserved" }
            : item.request === "not_issued"
              ? { intent: "saved", request: "unknown", absence: "unknown" }
              : item,
        },
      };
      if (
        !save({
          kind: "disposal_progress",
          purpose: purpose,
          checkpoint: intent,
        })
      )
        return false;
      if (!target?.disposal || !target.checkpoint || !version) return false;
      const expectedVersion = version;
      const decidedAt = target.disposal.decidedAt;
      item = target.disposal.checkpoint.directories[purpose];
      /**
       * 保存確認と現在の処置許可を、Writer排他の外で共同確認する。
       * @responsibility 同exact操作・判断・用途意図の変更後に処置しない。
       * @trace ARCH-000008
       * @input N/A: 直前確認した本文と同呼出しOwner。
       * @returns 保存済み本文が現在も一致する場合だけtrue。
       * @precondition 専用Writerの保存・読戻し・解放が成立済み。
       * @postcondition current本文や捕捉値を書き換えない。
       * @effect 既存Readerの同期読取りと短期排他。
       * @failure 欠測・差・解放不明・取消ではfalse。
       * @invariant このcallbackをWriterのassertOwnerへ渡さない。
       * @boundary 保存意図とDI Effect。
       * @security 生Path・保存内容を外部へ返さない。
       * @concurrency DIの待機後にも呼ぶ。
       */
      const canDispose = () => {
        if (!recoveryId || signal.aborted || !currentOwner()) return false;
        const read = readWorkDockerRepair(
          recoveryStorageInput(repository),
          recoveryId,
        );
        if (
          read.status !== "observed" ||
          read.completedAt !== null ||
          read.version.revision !== expectedVersion.revision ||
          read.version.payloadSha256 !== expectedVersion.payloadSha256
        )
          return false;
        const operation = read.operation;
        return (
          currentOwner() &&
          !signal.aborted &&
          operation?.identityJson === identityJson &&
          operation.disposition === "discard" &&
          operation.disposal?.decidedAt === decidedAt &&
          isDeepStrictEqual(
            snapshotJsonValue(
              operation.disposal.checkpoint.directories[purpose],
            ),
            snapshotJsonValue(item),
          )
        );
      };
      if (!canDispose()) return false;
      const result = await cleanupResources(
        {
          kind: "docker_runtime_directory",
          input: {
            operationNonce: identity.operationNonce,
            checkpoint: target.checkpoint,
            purpose,
            signal,
            canIssueEffect: canDispose,
          },
        },
        getIsolationSettings(),
      );
      if (!currentOwner() || !target.disposal) return false;
      const prior = target.disposal.checkpoint.directories[purpose];
      const progress = {
        ...target.disposal.checkpoint,
        directories: {
          ...target.disposal.checkpoint.directories,
          [purpose]: {
            intent: "saved",
            request:
              prior.request === "not_issued" ? result.request : prior.request,
            absence: result.absence,
          },
        },
      };
      if (
        !save({
          kind: "disposal_progress",
          purpose: purpose,
          checkpoint: progress,
        }) ||
        result.absence !== "confirmed_absent"
      )
        return false;
    }
    return target?.disposal !== null && disposalSettled;
  };
  /** 同じ修復の回収／保持が確定したときだけ、分割記録を完了にする。 */
  const settleCompletion = () => {
    if (!target || !version || !currentOwner() || !save({ kind: "complete" }))
      return false;
    completionConfirmed = true;
    retentionReviewAfter = target.retention?.reviewAfter ?? null;
    retentionConfirmed = retentionReviewAfter !== null;
    return true;
  };
  try {
    if (
      (purpose !== "repair" && purpose !== "retain") ||
      (purpose === "retain" && requestedRecoveryId === null)
    )
      return stopped("docker_repair_boundary_unavailable");
    if (!repository || !currentOwner())
      return stopped("docker_repair_boundary_unavailable");
    const layout = observeWorkMaintenanceStorage(
      recoveryStorageInput(repository),
    );
    if (layout !== "work" && layout !== "empty") return stopped();
    if (layout === "empty") {
      if (requestedRecoveryId !== null || signal.aborted || !currentOwner())
        return stopped();
      const preparedStorage = prepareWorkMaintenanceStorage(
        {
          purpose: "recovery",
          root: { directory: repository.repositoryRoot },
          revalidate: currentOwner,
        },
        () => prepareExecutionStorageIgnore(repository.root),
        () => !signal.aborted,
      );
      if (preparedStorage.status !== "ready") {
        if (
          "recoveryId" in preparedStorage &&
          typeof preparedStorage.recoveryId === "string"
        )
          workRecoveryId = preparedStorage.recoveryId;
        return stopped();
      }
      if (
        !currentOwner() ||
        signal.aborted ||
        observeWorkMaintenanceStorage(recoveryStorageInput(repository)) !==
          "work"
      )
        return stopped();
    }
    if (requestedRecoveryId !== null) {
      const found = resumeWorkDockerRepair(
        recoveryStorageInput(repository),
        requestedRecoveryId,
        currentOwner,
      );
      if (
        (found.status !== "observed" && found.status !== "saved") ||
        !currentOwner()
      )
        return stopped();
      target = captureRepairRecord(found);
      if (found.completedAt !== null) {
        const retained = found.operation.retention;
        if (purpose === "retain" && !retained) return stopped();
        retentionReviewAfter = retained?.reviewAfter ?? null;
        retentionConfirmed = retentionReviewAfter !== null;
        finalCheckpointConfirmed = true;
        outcomeConfirmed = true;
        operationCleanupConfirmed = true;
        completionConfirmed = true;
        return observed("docker_repair_recovered", null);
      }
    }
    if (requestedRecoveryId !== null) {
      if (purpose === "retain") {
        if (!target || !currentOwner()) return stopped();
        if (target.retention === undefined) {
          if (
            target.phase !== "awaiting_disposition" ||
            target.disposition !== "pending_human_decision" ||
            !target.checkpoint ||
            signal.aborted
          )
            return stopped();
          const identity = JSON.parse(target.identityJson);
          const targets = inspectResources(
            {
              kind: "docker_runtime_directory",
              input: {
                operationNonce: identity.operationNonce,
                checkpoint: target.checkpoint,
                signal,
                canObserve: currentOwner,
              },
            },
            getIsolationSettings(),
          );
          if (!targets || signal.aborted || !currentOwner()) return stopped();
          const decidedAt = new Date().toISOString();
          const reviewAfter = new Date(
            Date.parse(decidedAt) + 604800000,
          ).toISOString();
          if (
            !save({
              kind: "retention_handoff",
              receipt: { decidedAt, reviewAfter, targets },
            })
          )
            return stopped();
        }
        if (
          !target.retention ||
          target.disposition !== "retained_by_human_decision"
        )
          return stopped();
        retentionReviewAfter = target.retention.reviewAfter;
        retentionConfirmed = true;
        outcomeConfirmed = true;
        finalCheckpointConfirmed = true;
        operationCleanupConfirmed = true;
        if (!settleCompletion()) return stopped();
        return observed("docker_repair_recovered", null);
      }
      if (
        target?.outcome?.status === "recovered" &&
        (target.disposition === "discard" ||
          target.disposition === "pending_human_decision")
      ) {
        outcomeConfirmed = true;
        finalCheckpointConfirmed = target.checkpoint !== null;
        operationCleanupConfirmed = target.checkpoint?.cleanup === "confirmed";
        if (!(await settleDisposal()) || !settleCompletion()) return stopped();
        return observed(target.outcome.reason, null);
      }
      if (target?.phase !== "repairing" || target.outcome !== null) {
        if (target?.outcome) {
          outcomeConfirmed = true;
          finalCheckpointConfirmed = target.checkpoint !== null;
          operationCleanupConfirmed =
            target.checkpoint?.cleanup === "confirmed";
          if (
            currentOwner() &&
            (target.outcome.status !== "recovered" ||
              (target.disposition !== "not_applicable" &&
                target.disposition !== "discard" &&
                target.retention === undefined) ||
              settleCompletion())
          )
            return observed(target.outcome.reason, null);
        }
        return stopped();
      }
      if (target.primaryFailure !== null) {
        const savedFailure = target.primaryFailure;
        const savedCheckpoint = target.checkpoint;
        if (
          savedFailure.stage !== "repair" ||
          savedFailure.reason !== "docker_repair_effect_unknown" ||
          !savedCheckpoint ||
          !["confirmed", "unknown"].includes(savedCheckpoint.cleanup)
        )
          return stopped();
        // 記録の確定だけであり、新しいNative／Docker処置を開始しない。
        operationCleanupConfirmed = savedCheckpoint.cleanup === "confirmed";
        finalCheckpointConfirmed = true;
        if (
          !save({
            kind: "checkpoint",
            update: {
              phase: "settling",
              checkpoint: savedCheckpoint,
              disposition: target.disposition,
              primaryFailure: savedFailure,
              outcome: {
                status: "blocked",
                reason: savedFailure.reason,
                cleanupConfirmed: operationCleanupConfirmed,
              },
            },
          })
        )
          return stopped();
        outcomeConfirmed = true;
        if (target.disposition !== "pending_human_decision" && !currentOwner())
          return stopped();
        return observed(savedFailure.reason, null);
      }
    }
    if (signal.aborted) return stopped("docker_repair_boundary_unavailable");
    const previousIdentity =
      target === null
        ? null
        : (JSON.parse(target.identityJson) as {
            operationNonce: string;
            operationId: string;
          });
    const nonce =
      previousIdentity?.operationNonce ?? randomBytes(32).toString("hex");
    const operationId =
      previousIdentity?.operationId ??
      `OP-${BigInt(`0x${randomUUID().replaceAll("-", "")}`)
        .toString(10)
        .padStart(6, "0")}`;
    const result = await restartDockerEnvironment(
      {
        mode: "repair",
        input: {
          operationNonce: nonce,
          signal,
          resume: target?.checkpoint ?? null,
          canIssueEffect: () => {
            if (signal.aborted || !currentOwner()) return false;
            // DIは準備前にもこの確認を使う。処置の意図を保存した後だけ元版を照合する。
            if (!prepared) return true;
            if (!recoveryId || !version) return false;
            const current = readWorkDockerRepair(
              recoveryStorageInput(repository),
              recoveryId,
            );
            return (
              current.status === "observed" &&
              current.completedAt === null &&
              current.version.revision === version.revision &&
              current.version.payloadSha256 === version.payloadSha256 &&
              !signal.aborted &&
              currentOwner()
            );
          },
          onPrepared: (value) => {
            preparedCalls++;
            if (preparedCalls !== 1 || !currentOwner() || signal.aborted)
              throw new Error("docker_repair_record_unconfirmed");
            if (target === null) {
              const identityJson = `${JSON.stringify({ schema: "crdd-coordinator/docker-repair-identity/v3", kind: "docker_repair", operationNonce: nonce, operationId, repositoryBinding: repository.repositoryBinding, consumer: "coordinator_cli" })}\n`;
              recoveryId = `docker-repair.${nonce}.${createHash("sha256").update(identityJson).digest("hex")}`;
              if (!save({ kind: "create", identityJson: identityJson }))
                throw new Error("docker_repair_record_unconfirmed");
            }
            if (!target) throw new Error("docker_repair_record_unconfirmed");
            if (target.checkpoint !== null) {
              if (!save({ kind: "session_begin", checkpoint: value }))
                throw new Error("docker_repair_record_unconfirmed");
            } else {
              prepared = true;
              if (!checkpoint(value)) {
                prepared = false;
                throw new Error("docker_repair_record_unconfirmed");
              }
            }
            prepared = true;
            return;
          },
          onCheckpoint: (value) => {
            if (!checkpoint(value))
              throw new Error("docker_repair_record_unconfirmed");
          },
        },
      },
      getIsolationSettings(),
    );
    operationCleanupConfirmed = result.lifecycle?.cleanupConfirmed === true;
    const primaryFailure = result.machine?.primaryFailure
      ? { stage: "repair" as const, reason: result.machine.primaryFailure }
      : null;
    if (
      !prepared ||
      !result.checkpoint ||
      !checkpoint(result.checkpoint, primaryFailure, true) ||
      !target
    )
      return stopped();
    finalCheckpointConfirmed = true;
    const technical = result.machine;
    const lifecycle = result.lifecycle;
    const clean =
      result.checkpoint.cleanup === "confirmed" &&
      result.checkpoint.cleanupFailure === null &&
      lifecycle?.cleanupConfirmed === true;
    const complete =
      technical?.status === "recovered" &&
      result.checkpoint.engine === "ready" &&
      result.checkpoint.hostSafety === "safe" &&
      result.checkpoint.stale !== "unknown" &&
      checkpointSettled;
    let outcome: RepairOperationRecord["outcome"] = null;
    if (technical?.status === "recovered") {
      outcome =
        complete &&
        clean &&
        (lifecycle?.failure === null || lifecycle?.failure === "cancelled")
          ? {
              status: "recovered",
              reason: "docker_repair_recovered",
              cleanupConfirmed: true,
            }
          : {
              status: "blocked",
              reason:
                lifecycle?.failure && lifecycle.failure !== "cancelled"
                  ? "docker_repair_boundary_unavailable"
                  : !clean
                    ? "docker_repair_cleanup_unknown"
                    : "docker_repair_failed_closed",
              cleanupConfirmed: result.checkpoint.cleanup === "confirmed",
            };
    } else if (technical?.primaryFailure) {
      outcome = {
        status: "blocked",
        reason: technical.primaryFailure,
        cleanupConfirmed: result.checkpoint.cleanup === "confirmed",
      };
    } else if (lifecycle?.failure === "cancelled") {
      outcome = {
        status: "cancelled",
        reason: "docker_repair_cancelled",
        cleanupConfirmed: result.checkpoint.cleanup === "confirmed",
      };
    } else if (lifecycle?.failure) {
      outcome = {
        status: "blocked",
        reason: "docker_repair_boundary_unavailable",
        cleanupConfirmed: result.checkpoint.cleanup === "confirmed",
      };
    }
    if (
      outcome !== null &&
      !save(
        {
          kind: "checkpoint",
          update: {
            phase:
              outcome.status === "recovered" &&
              target.disposition === "pending_human_decision"
                ? "awaiting_disposition"
                : "settling",
            checkpoint: target.checkpoint,
            disposition: target.disposition,
            primaryFailure: target.primaryFailure,
            outcome,
          },
        },
        true,
      )
    )
      return stopped();
    outcomeConfirmed = outcome !== null;
    if (
      outcome?.status === "recovered" &&
      target.disposition === "pending_human_decision"
    ) {
      if (!(await settleDisposal()) || !settleCompletion()) return stopped();
      return observed(outcome.reason, result.machine?.status ?? null);
    }
    if (
      outcome !== null &&
      target.disposition !== "pending_human_decision" &&
      !currentOwner()
    )
      return stopped();
    if (
      outcome?.status === "recovered" &&
      (target.disposition === "not_applicable" ||
        target.disposition === "discard") &&
      !settleCompletion()
    )
      return stopped();
    return observed(
      outcome?.reason ??
        result.machine?.reason ??
        "docker_repair_boundary_unavailable",
      result.machine?.status ?? null,
    );
  } catch {
    return stopped();
  } finally {
    ownerAlive = false;
  }
}

/**
 * 修復Ownerの観測を公開可能な結果だけへ縮約する。
 * @responsibility CLIで行っていた固定field投影を共通操作へ移す。
 * @trace ARCH-000008
 * @input result: 既存修復Ownerの結果、expectedRecoveryId: exact再入場又は新規null。
 * @returns 状態・元参照・保存／回収／保持の確認値だけ。
 * @precondition 入力は同じProcessの既存Ownerが生成した値。
 * @postcondition 内部publication・marker・checkpointを含めない。
 * @effect N/A: 結果の縮約だけ。
 * @failure exact参照不一致は元参照だけを保持し、全確認値falseの固定拒否へ閉じる。
 * @invariant 別操作の成立を要求元の修復成功へ転用しない。
 * @boundary 内部修復結果と正式API／CLI。
 * @security Host Path・内部権限・保存本文を公開しない。
 * @concurrency 同期の値投影。
 */
export function projectDockerRepairObservation(
  result: Awaited<ReturnType<typeof executeDockerRepair>>,
  expectedRecoveryId: string | null,
): DockerRepairResult {
  if (expectedRecoveryId !== null && result.recoveryId !== expectedRecoveryId)
    return Object.freeze({
      status: "blocked" as const,
      reason: "docker_repair_boundary_unavailable" as const,
      recoveryId: expectedRecoveryId,
      finalCheckpointConfirmed: false,
      outcomeConfirmed: false,
      retentionConfirmed: false,
      retentionReviewAfter: null,
      completionConfirmed: false,
      operationCleanupConfirmed: false,
    });
  return Object.freeze({
    status: result.status,
    reason: result.reason,
    recoveryId: result.recoveryId,
    ...("workRecoveryId" in result &&
      result.workRecoveryId && { workRecoveryId: result.workRecoveryId }),
    finalCheckpointConfirmed: result.finalCheckpointConfirmed,
    outcomeConfirmed: result.outcomeConfirmed,
    retentionConfirmed: result.retentionConfirmed,
    retentionReviewAfter: result.retentionReviewAfter,
    completionConfirmed: result.completionConfirmed,
    operationCleanupConfirmed: result.operationCleanupConfirmed,
  });
}

/** 起動元の値を現在の候補として読み、既存Windows Path文法で確認する。 */
function readConfiguredLocalAppDataDirectory(): string | null {
  const directory = process.env.LOCALAPPDATA;
  return isSupportedWindowsAbsolutePathCandidate(directory) &&
    path.win32.normalize(directory) === directory
    ? directory
    : null;
}

export const PROVIDER_HOME_WINDOWS_ADAPTER_CONTRACT =
  "crdd-coordinator/provider-home-windows-adapter";

export const PROVIDER_HOME_WINDOWS_ADAPTER_CONTRACT_REVISION = 10;

/** 上位の既存設定から共有Homeの親所在を求める。作成・権限付与はしない。 */
export function providerHomesDirectoryCandidate(): string | null {
  const localAppData = readConfiguredLocalAppDataDirectory();
  if (localAppData === null) return null;
  return path.win32.join(localAppData, ...PROVIDER_HOME_ROOT_SEGMENTS);
}

/** 同じ設定の共有Home候補。実体・保護の確認は既存の観測Ownerが行う。 */
function providerHomeMountSourceCandidate(provider: unknown) {
  if (provider !== "codex" && provider !== "claude") return null;
  const root = providerHomesDirectoryCandidate();
  const source = root ? path.win32.join(root, provider) : null;
  return source && !source.includes(",") ? source : null;
}

/**
 * provider-home-windows-adapterを停止結果として構築する。
 *
 * @responsibility provider-home-windows-adapterの停止理由、未発行Effect、公開結果境界を所有する。
 * @trace ARCH-000010
 * @input reason: Node読取り観測の停止理由。
 * @returns blockedの計算結果を返す。
 * @precondition 子Process・Filesystem変更を行わない観測からだけ呼ぶ。
 * @postcondition blockedの責務を完了した結果だけを返す。
 * @effect N/A: blockedは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: blockedは独自の失敗分岐を所有しない。
 * @invariant blockedは入力から導いた結果以外の共有状態を変更しない。
 * @boundary Node読取り観測の拒否分類と受付結果。
 * @security blockedはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: blockedは共有非同期状態を持たない同期処理である。
 */
function providerHomeWindowsAdapterBlocked(reason: string) {
  return Object.freeze({
    status: "blocked" as const,
    reason,
    provider: null,
    providerHomeIdentityHash: null,
    stableLogicalHomeBindingHash: null,
    selectedUserBindingVerified: false,
    protectionVerified: false,
    stableIdentityObserved: false,
    pathReported: false,
    principalReported: false,
    aclReported: false,
    credentialContentRead: false,
    filesystemEffectIssued: false,
    networkEffectIssued: false,
    processEffectIssued: false,
    runtimeAuthorityIssued: false,
    operationCapabilityIssued: false,
    providerHome: null,
    manualRecoveryRequired: false,
  });
}

/**
 * Runtime 所有 Windows Provider Home 候補を観測する。
 *
 * @responsibility Runtime 所有 Windows Provider Home 候補の観測対象、取得根拠、観測不能結果の境界を所有する。
 * @trace ARCH-000010
 * @input provider: codexまたはclaude。所在は上位設定から選定する。
 * @returns inspectWindowsProviderHomeCandidateの計算結果を返す。
 * @precondition Windowsローカル単一ユーザー運用。Home基点は上位設定済みで新旧方式を並走しない。
 * @postcondition inspectWindowsProviderHomeCandidateの責務を完了した結果だけを返す。
 * @effect NodeのDirectory・実体読取りのみ。許可tokenや子Processは生成しない。
 * @failure 不明実体・Link・Path差・旧Lock・観測例外は候補を発行せず停止する。
 * @invariant inspectWindowsProviderHomeCandidateは宣言した境界以外へEffectを拡張しない。
 * @boundary 上位確定HomeとNode Filesystem。SID・Token・厳密DACLの独立検証は行わない。
 * @security inspectWindowsProviderHomeCandidateはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: inspectWindowsProviderHomeCandidateは共有非同期状態を持たない同期処理である。
 */
export function inspectWindowsProviderHomeCandidate(provider: unknown) {
  if (
    process.platform !== "win32" ||
    (provider !== "codex" && provider !== "claude")
  )
    return providerHomeWindowsAdapterBlocked(
      "provider_home_node_input_invalid",
    );
  const source = providerHomeMountSourceCandidate(provider);
  if (!source)
    return providerHomeWindowsAdapterBlocked(
      "provider_home_location_unavailable",
    );
  try {
    const read = () => {
      const stat = fs.lstatSync(source, { bigint: true });
      const canonical = fs.realpathSync.native(source);
      if (
        !stat.isDirectory() ||
        stat.isSymbolicLink() ||
        stat.dev <= 0n ||
        stat.ino <= 0n ||
        stat.birthtimeNs <= 0n ||
        path.win32.normalize(canonical).toLocaleLowerCase("en-US") !==
          source.toLocaleLowerCase("en-US")
      )
        throw new Error("provider_home_identity_unknown");
      return stat;
    };
    const first = read();
    const canonical = fs.realpathSync.native(source);
    const parent = path.win32.dirname(canonical);
    const binding = (kind: string) =>
      createHash("sha256")
        .update("crdd-provider-home-resource-v2\0")
        .update(kind)
        .update("\0")
        .update(path.win32.join(parent, kind).toLocaleLowerCase("en-US"))
        .digest("hex");
    const knownLocks = new Set(
      ["codex", "claude"].map(
        (kind) => `executor.provider-home.${binding(kind)}.lock`,
      ),
    );
    if (
      fs
        .readdirSync(parent)
        .some(
          (name) =>
            name.toLowerCase().startsWith("executor.provider-home.") &&
            !knownLocks.has(name.toLowerCase()),
        )
    )
      return providerHomeWindowsAdapterBlocked(
        "provider_home_prior_lock_unresolved",
      );
    const second = read();
    if (
      first.dev !== second.dev ||
      first.ino !== second.ino ||
      first.birthtimeNs !== second.birthtimeNs
    )
      return providerHomeWindowsAdapterBlocked(
        "provider_home_identity_changed",
      );
    const observation = Object.freeze({
      provider,
      providerHomeIdentityHash: createHash("sha256")
        .update("crdd-provider-home-node-identity-v1\0")
        .update(provider)
        .update("\0")
        .update(String(first.dev))
        .update("\0")
        .update(String(first.ino))
        .update("\0")
        .update(String(first.birthtimeNs))
        .digest("hex"),
      stableLogicalHomeBindingHash: binding(provider),
      stableIdentityObserved: true,
      pathReported: false,
      principalReported: false,
      aclReported: false,
      credentialContentRead: false,
      filesystemEffectIssued: false,
      networkEffectIssued: false,
      runtimeAuthorityIssued: false,
      operationCapabilityIssued: false,
    });
    return Object.freeze({
      ...observation,
      status: "candidate" as const,
      reason: "node_provider_home_observed_candidate",
      executionSourceKind: "node_filesystem",
      processEffectIssued: false,
      manualRecoveryRequired: false,
      providerHome: Object.freeze({
        provider,
        providerHomeSourcePath: canonical,
        providerHomeIdentityHash: observation.providerHomeIdentityHash,
        stableLogicalHomeBindingHash: observation.stableLogicalHomeBindingHash,
      }),
    });
  } catch {
    return providerHomeWindowsAdapterBlocked(
      "provider_home_node_observation_unavailable",
    );
  }
}

/**
 * Provider Home Windows Adapter 契約の公開契約を記述する。
 *
 * @responsibility Provider Home Windows Adapter 契約の公開field、非公開境界、互換性を所有する。
 * @trace ARCH-000010
 * @input N/A: 実行時引数を受け取らない。
 * @returns describeProviderHomeWindowsAdapterContractの計算結果を返す。
 * @precondition 「N/A: 実行時引数を受け取らない。」がdescribeProviderHomeWindowsAdapterContractの入力契約を満たす。
 * @postcondition describeProviderHomeWindowsAdapterContractの責務を完了した結果だけを返す。
 * @effect N/A: describeProviderHomeWindowsAdapterContractは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: describeProviderHomeWindowsAdapterContractは独自の失敗分岐を所有しない。
 * @invariant describeProviderHomeWindowsAdapterContractは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security describeProviderHomeWindowsAdapterContractはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: describeProviderHomeWindowsAdapterContractは共有非同期状態を持たない同期処理である。
 */
export function describeProviderHomeWindowsAdapterContract() {
  return Object.freeze({
    contract: PROVIDER_HOME_WINDOWS_ADAPTER_CONTRACT,
    contractRevision: PROVIDER_HOME_WINDOWS_ADAPTER_CONTRACT_REVISION,
    platform: "windows",
    providers: Object.freeze(["codex", "claude"]),
    locationSource: "upper_configuration",
    observation: "node_lstat_realpath_and_physical_identity_twice",
    nativePolicyVerification: false,
    osPrincipalVerification: false,
    credentialContentRead: false,
    filesystemEffectIssued: false,
    networkEffectIssued: false,
    processEffectIssued: false,
    runtimeAuthorityIssued: false,
    operationCapabilityIssued: false,
  });
}

export const PROVIDER_HOME_CONTRACT = "crdd-coordinator/provider-home";

export const PROVIDER_HOME_CONTRACT_REVISION = 8;

export const PROVIDER_HOME_ROOT_SEGMENTS = Object.freeze([
  "Qual-Lab",
  "CRDD",
  "ProviderHomes",
]);

const providerHomePROVIDERS = Object.freeze(["codex", "claude"] as const);

const providerDirectoryNames = Object.freeze({
  codex: getAuthenticationDefinition("codex").homeDirectoryName,
  claude: getAuthenticationDefinition("claude").homeDirectoryName,
});

/**
 * Provider Home 契約の公開契約を記述する。
 *
 * @responsibility Provider Home 契約の公開field、非公開境界、互換性を所有する。
 * @trace ARCH-000010
 * @input N/A: 実行時引数を受け取らない。
 * @returns describeProviderHomeContractの計算結果を返す。
 * @precondition 「N/A: 実行時引数を受け取らない。」がdescribeProviderHomeContractの入力契約を満たす。
 * @postcondition describeProviderHomeContractの責務を完了した結果だけを返す。
 * @effect N/A: describeProviderHomeContractは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: describeProviderHomeContractは独自の失敗分岐を所有しない。
 * @invariant describeProviderHomeContractは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: describeProviderHomeContractはProcess内の同一Subsystemで完結する。
 * @security describeProviderHomeContractはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: describeProviderHomeContractは共有非同期状態を持たない同期処理である。
 */
export function describeProviderHomeContract() {
  const windowsAdapter = describeProviderHomeWindowsAdapterContract();
  return Object.freeze({
    contract: PROVIDER_HOME_CONTRACT,
    contractRevision: PROVIDER_HOME_CONTRACT_REVISION,
    platform: "windows_local_user_target_only",
    providers: providerHomePROVIDERS,
    requiredEffectRootSource: "upper_configured_provider_home_parent",
    rootSegments: PROVIDER_HOME_ROOT_SEGMENTS,
    providerDirectoryNames: providerDirectoryNames,
    scope: "canonical_provider_home_resource",
    persistentAcrossOperations: true,
    sharedAcrossRepositoriesForSameHome: true,
    hostDefaultHomeImportAllowed: false,
    hostCredentialImportAllowed: false,
    operationTemporaryHomeImportAllowed: false,
    otherProviderHomeSharingAllowed: false,
    operationCleanupOwned: false,
    symbolicLinkOrNoncanonicalPathAllowed: false,
    stableRootIdentityRequired: true,
    selectedLocalUserBindingRequired: false,
    ownerAndDaclVerificationRequired: false,
    osPermissions: "operator_precondition",
    providerRefreshWriteTarget: "provider_specific_home_only",
    tokenSessionOrPathReported: false,
    bootstrapEntry: "explicit_login_only_target",
    protectionEffect: "not_implemented",
    protectionObservation:
      "node_physical_directory_observation_no_acl_verification",
    selectedLocalUserBinder: "not_performed",
    windowsAdapter,
    authSessionProbe: "not_implemented",
    logoutRevocationAndDeletion: "not_implemented_separate_bootstrap_lifecycle",
    callerPathConfersAuthority: false,
    filesystemEffectIssued: false,
    runtimeAuthorityIssued: false,
    operationCapabilityIssued: false,
  });
}

export const AUTHORITY_ROOT_ABSOLUTE_PATH_MAX_BYTES = 4_096;

const WINDOWS_RESERVED_BASENAME =
  /^(?:CON|PRN|AUX|NUL|CLOCK\$|CONIN\$|CONOUT\$|COM[1-9\u00b9\u00b2\u00b3]|LPT[1-9\u00b9\u00b2\u00b3])$/u;

const RESERVED_NAME_SPECIAL_UPPERCASE_MAPPINGS = Object.freeze([
  Object.freeze(["ß", "SS"] as const),
  Object.freeze(["ı", "I"] as const),
  Object.freeze(["ſ", "S"] as const),
  Object.freeze(["K", "K"] as const),
  Object.freeze(["ﬀ", "FF"] as const),
  Object.freeze(["ﬁ", "FI"] as const),
  Object.freeze(["ﬂ", "FL"] as const),
  Object.freeze(["ﬃ", "FFI"] as const),
  Object.freeze(["ﬄ", "FFL"] as const),
  Object.freeze(["ﬅ", "ST"] as const),
  Object.freeze(["ﬆ", "ST"] as const),
]);

const reservedNameSpecialUppercaseMapping = new Map<string, string>(
  RESERVED_NAME_SPECIAL_UPPERCASE_MAPPINGS,
);

/**
 * reserved Name Limited Uppercaseを決定する。
 *
 * @responsibility reserved Name Limited Uppercaseの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000014
 * @input value: string
 * @returns reservedNameLimitedUppercaseの計算結果を返す。
 * @precondition 「value: string」がreservedNameLimitedUppercaseの入力契約を満たす。
 * @postcondition reservedNameLimitedUppercaseの責務を完了した結果だけを返す。
 * @effect N/A: reservedNameLimitedUppercaseは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: reservedNameLimitedUppercaseは独自の失敗分岐を所有しない。
 * @invariant reservedNameLimitedUppercaseは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: reservedNameLimitedUppercaseはProcess内の同一Subsystemで完結する。
 * @security reservedNameLimitedUppercaseはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: reservedNameLimitedUppercaseは共有非同期状態を持たない同期処理である。
 */
function reservedNameLimitedUppercase(value: string) {
  let normalized = "";
  for (const character of value) {
    const codePoint = character.codePointAt(0);
    if (codePoint !== undefined && codePoint >= 0x61 && codePoint <= 0x7a) {
      normalized += String.fromCodePoint(codePoint - 0x20);
      continue;
    }
    normalized +=
      reservedNameSpecialUppercaseMapping.get(character) ?? character;
  }
  return normalized;
}

/**
 * Supported Common Path Bytesが存在するかを判定する。
 *
 * @responsibility Supported Common Path Bytesの存在条件とtrue／false境界を所有する。
 * @trace ARCH-000014
 * @input value: unknown
 * @returns value is stringを返す。
 * @precondition 「value: unknown」がhasSupportedCommonPathBytesの入力契約を満たす。
 * @postcondition hasSupportedCommonPathBytesの責務を完了した結果だけを返す。
 * @effect N/A: hasSupportedCommonPathBytesは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: hasSupportedCommonPathBytesは独自の失敗分岐を所有しない。
 * @invariant hasSupportedCommonPathBytesは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: hasSupportedCommonPathBytesはProcess内の同一Subsystemで完結する。
 * @security hasSupportedCommonPathBytesはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: hasSupportedCommonPathBytesは共有非同期状態を持たない同期処理である。
 */
function hasSupportedCommonPathBytes(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    !/[\uD800-\uDFFF]/u.test(value) &&
    Buffer.byteLength(value, "utf8") <=
      AUTHORITY_ROOT_ABSOLUTE_PATH_MAX_BYTES &&
    !/[\u0000-\u001f\u007f]/u.test(value)
  );
}

/**
 * Supported Windows Absolute Path 候補かを判定する。
 *
 * @responsibility Supported Windows Absolute Path 候補の判定条件とtrue／false境界を所有する。
 * @trace ARCH-000014
 * @input value: unknown
 * @returns value is stringを返す。
 * @precondition 「value: unknown」がisSupportedWindowsAbsolutePathCandidateの入力契約を満たす。
 * @postcondition isSupportedWindowsAbsolutePathCandidateの責務を完了した結果だけを返す。
 * @effect N/A: isSupportedWindowsAbsolutePathCandidateは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isSupportedWindowsAbsolutePathCandidateは独自の失敗分岐を所有しない。
 * @invariant isSupportedWindowsAbsolutePathCandidateは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isSupportedWindowsAbsolutePathCandidateはProcess内の同一Subsystemで完結する。
 * @security isSupportedWindowsAbsolutePathCandidateはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: isSupportedWindowsAbsolutePathCandidateは共有非同期状態を持たない同期処理である。
 */
export function isSupportedWindowsAbsolutePathCandidate(
  value: unknown,
): value is string {
  if (
    !hasSupportedCommonPathBytes(value) ||
    !/^[A-Z]:\\/u.test(value) ||
    value.includes("/") ||
    path.win32.normalize(value) !== value
  )
    return false;
  const root = path.win32.parse(value).root;
  if (value === root) return true;
  if (value.endsWith("\\")) return false;
  const segments = value.slice(root.length).split("\\");
  return segments.every((segment) => {
    if (
      segment.length === 0 ||
      segment === "." ||
      segment === ".." ||
      /[<>:"|?*]/u.test(segment) ||
      /[. ]$/u.test(segment)
    )
      return false;
    const basenameCandidate = segment.split(".", 1)[0];
    if (basenameCandidate === undefined) return false;
    const basename = reservedNameLimitedUppercase(
      basenameCandidate.replace(/[. ]+$/u, ""),
    );
    return !WINDOWS_RESERVED_BASENAME.test(basename);
  });
}

/**
 * Supported Posix Absolute Path 候補かを判定する。
 *
 * @responsibility Supported Posix Absolute Path 候補の判定条件とtrue／false境界を所有する。
 * @trace ARCH-000014
 * @input value: unknown
 * @returns value is stringを返す。
 * @precondition 「value: unknown」がisSupportedPosixAbsolutePathCandidateの入力契約を満たす。
 * @postcondition isSupportedPosixAbsolutePathCandidateの責務を完了した結果だけを返す。
 * @effect N/A: isSupportedPosixAbsolutePathCandidateは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isSupportedPosixAbsolutePathCandidateは独自の失敗分岐を所有しない。
 * @invariant isSupportedPosixAbsolutePathCandidateは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isSupportedPosixAbsolutePathCandidateはProcess内の同一Subsystemで完結する。
 * @security isSupportedPosixAbsolutePathCandidateはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: isSupportedPosixAbsolutePathCandidateは共有非同期状態を持たない同期処理である。
 */
export function isSupportedPosixAbsolutePathCandidate(
  value: unknown,
): value is string {
  return (
    hasSupportedCommonPathBytes(value) &&
    path.posix.isAbsolute(value) &&
    path.posix.normalize(value) === value &&
    (value === "/" || !value.endsWith("/"))
  );
}

/**
 * 現在実装した公開操作とCLI相当だけを返す。
 * @responsibility 能力の表示と今回の操作許可を区別する。
 * @trace ARCH-000004
 * @input N/A: 外部入力を受けない。
 * @returns 自身を除く完成操作とCLI呼出し例の不変集合。要求・結果の補助受付は含めない。
 * @precondition 固定候補で全操作の接続を検証する。
 * @postcondition 未接続のinspect・候補CLIを一覧へ含めない。
 * @effect N/A: 固定記述の生成のみ。
 * @failure N/A: 観測やI/Oを行わない。
 * @invariant 一覧表示からAuthorityを発行しない。
 * @boundary 正式APIと利用者向け能力表示。
 * @security 秘密・Root・認証状態を含めない。
 * @concurrency 不変の局所値。
 */
export function getCapabilities() {
  return Object.freeze({
    contract: "crdd-coordinator/capabilities",
    contractRevision: 14,
    profile: "local_personal",
    commands: Object.freeze(
      [
        "doctor [--isolation] [--json]",
        "recovery resume <id> [--restart-docker] [--json]",
        "recovery finish-direct-initialization [--json]",
        "recovery inspect <id> [--json]",
        "maintenance repair [--retain <id>] [--json]",
        "auth status codex|claude [--json]",
        "auth login codex|claude",
        "capabilities --json",
      ].map((invocation) =>
        Object.freeze({
          command: invocation
            .split(" ")
            .slice(0, /^(capabilities|doctor) /u.test(invocation) ? 1 : 2)
            .join(" "),
          availability: "available",
          invocation,
        }),
      ),
    ),
    operations: Object.freeze([
      "queryActivity",
      "readRepositoryNetworkHosts",
      "diagnoseEnvironment",
      "recoverExecution",
      "readRecovery",
      "restartDockerForRecovery",
      "repairDockerRuntime",
      "retainRepair",
      "getAuthenticationStatus",
      "authenticateProvider",
    ]),
    executionAuthorityIssued: false,
  });
}
export const CHECK_STATUS = Object.freeze([
  "confirmed",
  "blocked",
  "not_implemented",
  "unknown",
] as const);

/**
 * doctorで使用するDoctor Operation Initialization 失敗の値契約を定義する。
 *
 * @responsibility Doctor Operation Initialization 失敗のProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000004
 * @shape DoctorOperationInitializationFailureが表すProperty、識別子およびRelationを型として固定する。
 * @invariant DoctorOperationInitializationFailureで宣言した値と責務の対応を維持する。
 * @boundary N/A: DoctorOperationInitializationFailureの宣言は外部境界を開かない。
 * @security N/A: DoctorOperationInitializationFailureはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility DoctorOperationInitializationFailureの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type DoctorOperationInitializationFailure = Readonly<{
  reason: "doctor_operation_initialization_cleanup_unknown";
  manualRecoveryRequired: true;
  hostRecoveryId: string | null;
}>;

/** 診断の初期化失敗を公開用に分類する情報は、元のエラーだけに保持する。 @trace ARCH-000004 */
class DoctorOperationInitializationError extends Error {
  readonly #details: DoctorOperationInitializationFailure;

  constructor(cause: unknown, hostRecoveryId: string | null) {
    super("doctor_operation_initialization_cleanup_unknown", { cause });
    this.#details = Object.freeze({
      reason: "doctor_operation_initialization_cleanup_unknown",
      manualRecoveryRequired: true,
      hostRecoveryId,
    });
    Object.setPrototypeOf(this, Error.prototype);
  }

  static read(error: unknown) {
    return error !== null && typeof error === "object" && #details in error
      ? error.#details
      : null;
  }
}

/**
 * Doctor Operation Initialization 失敗を分類する。
 *
 * @responsibility Doctor Operation Initialization 失敗の分類条件、相互排他的な結果、判断不能境界を所有する。
 * @trace ARCH-000004
 * @input error: unknown
 * @returns classifyDoctorOperationInitializationFailureの計算結果を返す。
 * @precondition 「error: unknown」がclassifyDoctorOperationInitializationFailureの入力契約を満たす。
 * @postcondition classifyDoctorOperationInitializationFailureの責務を完了した結果だけを返す。
 * @effect N/A: classifyDoctorOperationInitializationFailureは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: classifyDoctorOperationInitializationFailureは独自の失敗分岐を所有しない。
 * @invariant classifyDoctorOperationInitializationFailureは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: classifyDoctorOperationInitializationFailureはProcess内の同一Subsystemで完結する。
 * @security N/A: classifyDoctorOperationInitializationFailureはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: classifyDoctorOperationInitializationFailureは共有非同期状態を持たない同期処理である。
 */
export function classifyDoctorOperationInitializationFailure(error: unknown) {
  return DoctorOperationInitializationError.read(error);
}

/**
 * throw Doctor Operation Initialization 失敗を決定する。
 *
 * @responsibility throw Doctor Operation Initialization 失敗の導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input cause: unknown、hostRecoveryId: string | null
 * @returns neverを返す。
 * @precondition 「cause: unknown、hostRecoveryId: string | null」がthrowDoctorOperationInitializationFailureの入力契約を満たす。
 * @postcondition throwDoctorOperationInitializationFailureの責務を完了した結果だけを返す。
 * @effect N/A: throwDoctorOperationInitializationFailureは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure throwDoctorOperationInitializationFailureは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant throwDoctorOperationInitializationFailureは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: throwDoctorOperationInitializationFailureはProcess内の同一Subsystemで完結する。
 * @security N/A: throwDoctorOperationInitializationFailureはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: throwDoctorOperationInitializationFailureは共有非同期状態を持たない同期処理である。
 */
function throwDoctorOperationInitializationFailure(
  cause: unknown,
  hostRecoveryId: string | null,
): never {
  throw new DoctorOperationInitializationError(cause, hostRecoveryId);
}

/**
 * Doctor Operation Creation 失敗を公開結果へ投影する。
 *
 * @responsibility Doctor Operation Creation 失敗の公開field、秘匿境界、投影不能時の結果境界を所有する。
 * @trace ARCH-000004
 * @input error: unknown、canDisclose: 元保存先の現在性を確認できたか
 * @returns neverを返す。
 * @precondition 公開判定は元の保存先を再確認した結果を渡す。
 * @postcondition projectDoctorOperationCreationFailureの責務を完了した結果だけを返す。
 * @effect N/A: projectDoctorOperationCreationFailureは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure projectDoctorOperationCreationFailureは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant projectDoctorOperationCreationFailureは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: projectDoctorOperationCreationFailureはProcess内の同一Subsystemで完結する。
 * @security 現在性を確認できないときは回復IDを公開せず元Errorを内部に保持する。
 * @concurrency N/A: projectDoctorOperationCreationFailureは共有非同期状態を持たない同期処理である。
 */
export function projectDoctorOperationCreationFailure(
  error: unknown,
  canDisclose: boolean,
): never {
  const creation = classifyOwnedOperationDirectoryCreationFailure(error);
  if (creation && !creation.cleanupConfirmed)
    throwDoctorOperationInitializationFailure(
      error,
      canDisclose ? creation.hostRecoveryId : null,
    );
  throw error;
}

/**
 * doctorで使用するCheck Statusの値契約を定義する。
 *
 * @responsibility Check StatusのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000004
 * @shape CheckStatusが表すProperty、識別子およびRelationを型として固定する。
 * @invariant CheckStatusで宣言した値と責務の対応を維持する。
 * @boundary N/A: CheckStatusの宣言は外部境界を開かない。
 * @security N/A: CheckStatusはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility CheckStatusの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type CheckStatus = "confirmed" | "blocked" | "not_implemented" | "unknown";

/**
 * doctorで使用するDiagnostic Checkの値契約を定義する。
 *
 * @responsibility Diagnostic CheckのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000004
 * @shape DiagnosticCheckが表すProperty、識別子およびRelationを型として固定する。
 * @invariant DiagnosticCheckで宣言した値と責務の対応を維持する。
 * @boundary N/A: DiagnosticCheckの宣言は外部境界を開かない。
 * @security N/A: DiagnosticCheckはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility DiagnosticCheckの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type DiagnosticCheck = {
  id: string;
  status: CheckStatus;
  reason: string | null;
  followUp: string | null;
};

/**
 * doctorで使用するDiscovery 結果の値契約を定義する。
 *
 * @responsibility Discovery 結果のProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000004
 * @shape DiscoveryResultが表すProperty、識別子およびRelationを型として固定する。
 * @invariant DiscoveryResultで宣言した値と責務の対応を維持する。
 * @boundary N/A: DiscoveryResultの宣言は外部境界を開かない。
 * @security N/A: DiscoveryResultはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility DiscoveryResultの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type DiscoveryResult = Readonly<{
  located: boolean;
  candidateCount: number;
  formats: readonly string[];
  reason: string | null;
}>;

/**
 * doctorで使用するDoctor Optionsの値契約を定義する。
 *
 * @responsibility Doctor OptionsのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000004
 * @shape DoctorOptionsが表すProperty、識別子およびRelationを型として固定する。
 * @invariant DoctorOptionsで宣言した値と責務の対応を維持する。
 * @boundary N/A: DoctorOptionsの宣言は外部境界を開かない。
 * @security N/A: DoctorOptionsはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility DoctorOptionsの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type DoctorOptions = Readonly<{
  activeIsolation: boolean;
  cwd: string;
}>;

/**
 * doctorで使用するDiscovery Optionsの値契約を定義する。
 *
 * @responsibility Discovery OptionsのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000004
 * @shape DiscoveryOptionsが表すProperty、識別子およびRelationを型として固定する。
 * @invariant DiscoveryOptionsで宣言した値と責務の対応を維持する。
 * @boundary N/A: DiscoveryOptionsの宣言は外部境界を開かない。
 * @security N/A: DiscoveryOptionsはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility DiscoveryOptionsの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type DiscoveryOptions = Readonly<{
  platform?: NodeJS.Platform;
  environment?: NodeJS.ProcessEnv;
  fileSystem?: typeof fs;
}>;

/**
 * Objectかを判定する。
 *
 * @responsibility Objectの判定条件とtrue／false境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns value is objectを返す。
 * @precondition 「value: unknown」がisObjectの入力契約を満たす。
 * @postcondition isObjectの責務を完了した結果だけを返す。
 * @effect N/A: isObjectは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isObjectは独自の失敗分岐を所有しない。
 * @invariant isObjectは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isObjectはProcess内の同一Subsystemで完結する。
 * @security N/A: isObjectはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: isObjectは共有非同期状態を持たない同期処理である。
 */
function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}

/**
 * own Valueを決定する。
 *
 * @responsibility own Valueの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input value: object、key: string
 * @returns unknownを返す。
 * @precondition 「value: object、key: string」がownValueの入力契約を満たす。
 * @postcondition ownValueの責務を完了した結果だけを返す。
 * @effect N/A: ownValueは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: ownValueは独自の失敗分岐を所有しない。
 * @invariant ownValueは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: ownValueはProcess内の同一Subsystemで完結する。
 * @security N/A: ownValueはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: ownValueは共有非同期状態を持たない同期処理である。
 */
function ownValue(value: object, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor &&
    "value" in descriptor &&
    !descriptor.get &&
    !descriptor.set
    ? descriptor.value
    : undefined;
}

/**
 * error Codeを決定する。
 *
 * @responsibility error Codeの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input error: unknown
 * @returns string | nullを返す。
 * @precondition 「error: unknown」がerrorCodeの入力契約を満たす。
 * @postcondition errorCodeの責務を完了した結果だけを返す。
 * @effect N/A: errorCodeは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: errorCodeは独自の失敗分岐を所有しない。
 * @invariant errorCodeは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: errorCodeはProcess内の同一Subsystemで完結する。
 * @security N/A: errorCodeはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: errorCodeは共有非同期状態を持たない同期処理である。
 */
function errorCode(error: unknown): string | null {
  if (!isObject(error)) return null;
  const value = ownValue(error, "code");
  return typeof value === "string" ? value : null;
}

/**
 * doctorを検査する。
 *
 * @responsibility doctorの検査条件、違反分類、検査結果境界を所有する。
 * @trace ARCH-000004
 * @input id: string、status: CheckStatus、reason: string | null、followUp: string | null
 * @returns DiagnosticCheckを返す。
 * @precondition 「id: string、status: CheckStatus、reason: string | null、followUp: string | null」がcheckの入力契約を満たす。
 * @postcondition checkの責務を完了した結果だけを返す。
 * @effect N/A: checkは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: checkは独自の失敗分岐を所有しない。
 * @invariant checkは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: checkはProcess内の同一Subsystemで完結する。
 * @security N/A: checkはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: checkは共有非同期状態を持たない同期処理である。
 */
function check(
  id: string,
  status: CheckStatus,
  reason: string | null,
  followUp: string | null = null,
): DiagnosticCheck {
  return { id, status, reason, followUp };
}

/**
 * error Messageを決定する。
 *
 * @responsibility error Messageの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input error: unknown
 * @returns string | nullを返す。
 * @precondition 「error: unknown」がerrorMessageの入力契約を満たす。
 * @postcondition errorMessageの責務を完了した結果だけを返す。
 * @effect N/A: errorMessageは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: errorMessageは独自の失敗分岐を所有しない。
 * @invariant errorMessageは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: errorMessageはProcess内の同一Subsystemで完結する。
 * @security N/A: errorMessageはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: errorMessageは共有非同期状態を持たない同期処理である。
 */
function errorMessage(error: unknown): string | null {
  return error instanceof Error ? error.message : null;
}

export const REQUIRED_CHECK_IDS = Object.freeze([
  "runtime.node",
  "repository.git",
  "repository.identity",
  "operation.directories",
  "execution.filesystem",
  "execution.credential_isolation",
  "execution.egress",
  "provider.codex.discovery",
  "provider.codex.authentication",
  "provider.codex.active_probe",
  "provider.codex.auto_update",
  "provider.codex.telemetry",
  "provider.codex.session_resume",
  "provider.codex.timeout",
  "provider.codex.cancel",
  "provider.codex.process_tree_termination",
  "provider.claude.discovery",
  "provider.claude.authentication",
  "provider.claude.active_probe",
  "provider.claude.auto_update",
  "provider.claude.telemetry",
  "provider.claude.session_resume",
  "provider.claude.timeout",
  "provider.claude.cancel",
  "provider.claude.process_tree_termination",
]);

/**
 * Readinessを評価する。
 *
 * @responsibility Readinessの評価入力、判定規則、判断不能結果の境界を所有する。
 * @trace ARCH-000004
 * @input checks: unknown
 * @returns evaluateReadinessの計算結果を返す。
 * @precondition 「checks: unknown」がevaluateReadinessの入力契約を満たす。
 * @postcondition evaluateReadinessの責務を完了した結果だけを返す。
 * @effect N/A: evaluateReadinessは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: evaluateReadinessは独自の失敗分岐を所有しない。
 * @invariant evaluateReadinessは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: evaluateReadinessはProcess内の同一Subsystemで完結する。
 * @security N/A: evaluateReadinessはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: evaluateReadinessは共有非同期状態を持たない同期処理である。
 */
export function evaluateReadiness(checks: unknown) {
  const expected = new Set(REQUIRED_CHECK_IDS);
  const seen = new Set<string>();
  const blockers: Array<{ id: string | null; reason: string }> = [];
  const checkSnapshot = snapshotPlainArray<unknown>(
    checks,
    REQUIRED_CHECK_IDS.length + 1,
  );
  const entries = checkSnapshot.status === "ok" ? checkSnapshot.value : [];

  for (const item of entries) {
    if (item === null || typeof item !== "object") {
      blockers.push({ id: null, reason: "unknown_check" });
      continue;
    }
    const id = Reflect.get(item, "id");
    const status = Reflect.get(item, "status");
    const reason = Reflect.get(item, "reason");
    if (typeof id !== "string" || !expected.has(id)) {
      blockers.push({
        id: typeof id === "string" ? id : null,
        reason: "unknown_check",
      });
      continue;
    }
    if (seen.has(id)) {
      blockers.push({ id, reason: "duplicate_check" });
      continue;
    }
    seen.add(id);
    if (
      typeof status !== "string" ||
      !CHECK_STATUS.some((candidate) => candidate === status)
    ) {
      blockers.push({ id, reason: "invalid_status" });
      continue;
    }
    if (status !== "confirmed") {
      blockers.push({
        id,
        reason: typeof reason === "string" ? reason : status,
      });
    }
  }

  for (const id of REQUIRED_CHECK_IDS) {
    if (!seen.has(id)) blockers.push({ id, reason: "missing_check" });
  }

  return {
    status: blockers.length === 0 ? "ready" : "blocked",
    blockers,
  };
}

/**
 * path Valueを決定する。
 *
 * @responsibility path Valueの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input environment: NodeJS.ProcessEnv
 * @returns stringを返す。
 * @precondition 「environment: NodeJS.ProcessEnv」がpathValueの入力契約を満たす。
 * @postcondition pathValueの責務を完了した結果だけを返す。
 * @effect N/A: pathValueは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: pathValueは独自の失敗分岐を所有しない。
 * @invariant pathValueは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: pathValueはProcess内の同一Subsystemで完結する。
 * @security N/A: pathValueはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: pathValueは共有非同期状態を持たない同期処理である。
 */
function pathValue(environment: NodeJS.ProcessEnv): string {
  return environment.PATH ?? environment.Path ?? "";
}

/**
 * candidate Extensionsを決定する。
 *
 * @responsibility candidate Extensionsの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input platform: NodeJS.Platform、environment: NodeJS.ProcessEnv
 * @returns string[]を返す。
 * @precondition 「platform: NodeJS.Platform、environment: NodeJS.ProcessEnv」がcandidateExtensionsの入力契約を満たす。
 * @postcondition candidateExtensionsの責務を完了した結果だけを返す。
 * @effect N/A: candidateExtensionsは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: candidateExtensionsは独自の失敗分岐を所有しない。
 * @invariant candidateExtensionsは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: candidateExtensionsはProcess内の同一Subsystemで完結する。
 * @security N/A: candidateExtensionsはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: candidateExtensionsは共有非同期状態を持たない同期処理である。
 */
function candidateExtensions(
  platform: NodeJS.Platform,
  environment: NodeJS.ProcessEnv,
): string[] {
  if (platform !== "win32") return [""];
  const configured = environment.PATHEXT ?? ".COM;.EXE;.BAT;.CMD";
  return configured
    .split(";")
    .filter(Boolean)
    .map((value) => value.toLowerCase());
}

/**
 * command Formatを決定する。
 *
 * @responsibility command Formatの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input candidate: string
 * @returns stringを返す。
 * @precondition 「candidate: string」がcommandFormatの入力契約を満たす。
 * @postcondition commandFormatの責務を完了した結果だけを返す。
 * @effect N/A: commandFormatは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: commandFormatは独自の失敗分岐を所有しない。
 * @invariant commandFormatは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: commandFormatはProcess内の同一Subsystemで完結する。
 * @security N/A: commandFormatはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: commandFormatは共有非同期状態を持たない同期処理である。
 */
function commandFormat(candidate: string): string {
  const extension = path.extname(candidate).toLowerCase().replace(/^\./u, "");
  return extension || "native";
}

/**
 * Commandを探索する。
 *
 * @responsibility Commandの探索Root、対象母集団、未観測境界を所有する。
 * @trace ARCH-000004
 * @input command: string、options: DiscoveryOptions
 * @returns DiscoveryResultを返す。
 * @precondition 「command: string、options: DiscoveryOptions」がdiscoverCommandの入力契約を満たす。
 * @postcondition discoverCommandの責務を完了した結果だけを返す。
 * @effect discoverCommandは外部ProcessまたはRuntime境界の操作を呼び出す。
 * @failure discoverCommandは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant discoverCommandは宣言した境界以外へEffectを拡張しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: discoverCommandはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: discoverCommandは共有非同期状態を持たない同期処理である。
 */
export function discoverCommand(
  command: string,
  options: DiscoveryOptions = {},
): DiscoveryResult {
  const platform = options.platform ?? process.platform;
  const environment = options.environment ?? process.env;
  const fileSystem = options.fileSystem ?? fs;
  const candidates = [];

  for (const directory of pathValue(environment)
    .split(path.delimiter)
    .filter(Boolean)) {
    for (const extension of candidateExtensions(platform, environment)) {
      const candidate = path.join(directory, `${command}${extension}`);
      try {
        const metadata = fileSystem.lstatSync(candidate);
        if (!metadata.isFile() || metadata.isSymbolicLink()) continue;
        if (platform !== "win32" && (metadata.mode & 0o111) === 0) continue;
        candidates.push({ format: commandFormat(candidate) });
      } catch (error) {
        if (errorCode(error) !== "ENOENT" && errorCode(error) !== "ENOTDIR") {
          return {
            located: false,
            candidateCount: 0,
            formats: [],
            reason: "discovery_failed",
          };
        }
      }
    }
  }

  return {
    located: candidates.length > 0,
    candidateCount: candidates.length,
    formats: [
      ...new Set(candidates.map((candidate) => candidate.format)),
    ].sort(),
    reason: candidates.length > 0 ? null : "command_not_found",
  };
}

/**
 * probe Git Repositoryを決定する。
 *
 * @responsibility probe Git Repositoryの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input cwd: string
 * @returns probeGitRepositoryの計算結果を返す。
 * @precondition 「cwd: string」がprobeGitRepositoryの入力契約を満たす。
 * @postcondition probeGitRepositoryの責務を完了した結果だけを返す。
 * @effect N/A: probeGitRepositoryは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: probeGitRepositoryは独自の失敗分岐を所有しない。
 * @invariant probeGitRepositoryは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: probeGitRepositoryはProcess内の同一Subsystemで完結する。
 * @security N/A: probeGitRepositoryはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: probeGitRepositoryは共有非同期状態を持たない同期処理である。
 */
function probeGitRepository(cwd: string) {
  const identity = readRepositorySnapshot(getRepository(cwd).capability);

  return {
    gitAvailable: identity?.status === "observed",
    identityAvailable: identity?.status === "observed",
    headCommit: identity?.revisionIdentity ?? null,
    headTree: identity?.snapshotIdentity ?? null,
    workingState: "not_observed",
    externalGitCliUsed: false,
  };
}

/**
 * provider Checksを決定する。
 *
 * @responsibility provider Checksの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input name: string、discovery: DiscoveryResult
 * @returns DiagnosticCheck[]を返す。
 * @precondition 「name: string、discovery: DiscoveryResult」がproviderChecksの入力契約を満たす。
 * @postcondition providerChecksの責務を完了した結果だけを返す。
 * @effect N/A: providerChecksは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: providerChecksは独自の失敗分岐を所有しない。
 * @invariant providerChecksは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: providerChecksはProcess内の同一Subsystemで完結する。
 * @security N/A: providerChecksはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: providerChecksは共有非同期状態を持たない同期処理である。
 */
function providerChecks(
  name: string,
  discovery: DiscoveryResult,
): DiagnosticCheck[] {
  return [
    check(
      `provider.${name}.discovery`,
      discovery.located ? "confirmed" : "blocked",
      discovery.reason,
      discovery.located ? null : "install_or_select_provider_outside_runtime",
    ),
    check(
      `provider.${name}.authentication`,
      "unknown",
      "subscription_oauth_explicit_login_not_evaluated",
    ),
    check(
      `provider.${name}.active_probe`,
      "not_implemented",
      "provider_egress_auth_and_fixed_image_binding_required_before_spawn",
    ),
    check(
      `provider.${name}.auto_update`,
      "not_implemented",
      "provider_fixed_image_and_auto_update_enforcement_not_implemented",
    ),
    check(
      `provider.${name}.telemetry`,
      "not_implemented",
      "provider_telemetry_policy_not_implemented",
    ),
    check(
      `provider.${name}.session_resume`,
      "not_implemented",
      "provider_session_resume_prohibited_but_not_enforced",
    ),
    check(
      `provider.${name}.timeout`,
      "not_implemented",
      "provider_lifecycle_core_candidate_real_binding_not_implemented",
    ),
    check(
      `provider.${name}.cancel`,
      "not_implemented",
      "provider_lifecycle_core_candidate_real_binding_not_implemented",
    ),
    check(
      `provider.${name}.process_tree_termination`,
      "not_implemented",
      "provider_lifecycle_core_candidate_real_binding_not_implemented",
    ),
  ];
}

/**
 * reportable Filesystem Policyを決定する。
 *
 * @responsibility reportable Filesystem Policyの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input policy: ReturnType<typeof describeFilesystemPolicy>、root: string
 * @returns reportableFilesystemPolicyの計算結果を返す。
 * @precondition 「policy: ReturnType<typeof describeFilesystemPolicy>、root: string」がreportableFilesystemPolicyの入力契約を満たす。
 * @postcondition reportableFilesystemPolicyの責務を完了した結果だけを返す。
 * @effect N/A: reportableFilesystemPolicyは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: reportableFilesystemPolicyは独自の失敗分岐を所有しない。
 * @invariant reportableFilesystemPolicyは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: reportableFilesystemPolicyはProcess内の同一Subsystemで完結する。
 * @security N/A: reportableFilesystemPolicyはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: reportableFilesystemPolicyは共有非同期状態を持たない同期処理である。
 */
function reportableFilesystemPolicy(
  policy: ReturnType<typeof describeFilesystemPolicy>,
  root: string,
) {
  const relative = (value: string) =>
    path.relative(root, value).replaceAll("\\", "/");
  return {
    coordinatorRuntime: {
      write: policy.coordinatorRuntime.write.map(relative),
    },
    repositoryAdapter: { write: policy.repositoryAdapter.write.map(relative) },
    providerProcess: {
      write: policy.providerProcess.write.map(relative),
      deny: policy.providerProcess.deny.map(relative),
    },
    credentialBroker: policy.credentialBroker,
  };
}

const DOCTOR_OPTION_KEYS = new Set(["activeIsolation", "cwd"]);

/**
 * Doctor Optionsを固定Schemaへ正規化する。
 *
 * @responsibility Doctor Optionsの入力検証、正規化規則、不正値の拒否境界を所有する。
 * @trace ARCH-000004
 * @input rawOptions: unknown
 * @returns DoctorOptionsを返す。
 * @precondition 「rawOptions: unknown」がnormalizeDoctorOptionsの入力契約を満たす。
 * @postcondition normalizeDoctorOptionsの責務を完了した結果だけを返す。
 * @effect normalizeDoctorOptionsは外部ProcessまたはRuntime境界の操作を呼び出す。
 * @failure normalizeDoctorOptionsは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant normalizeDoctorOptionsは宣言した境界以外へEffectを拡張しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: normalizeDoctorOptionsはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: normalizeDoctorOptionsは共有非同期状態を持たない同期処理である。
 */
function normalizeDoctorOptions(rawOptions: unknown): DoctorOptions {
  try {
    if (
      !rawOptions ||
      typeof rawOptions !== "object" ||
      types.isProxy(rawOptions) ||
      Array.isArray(rawOptions)
    ) {
      throw new Error("doctor_options_invalid");
    }
    const prototype = Object.getPrototypeOf(rawOptions);
    if (prototype !== Object.prototype && prototype !== null)
      throw new Error("doctor_options_invalid");
    const descriptors = Object.getOwnPropertyDescriptors(rawOptions);
    const keys = Reflect.ownKeys(descriptors);
    if (
      keys.some(
        (key) => typeof key !== "string" || !DOCTOR_OPTION_KEYS.has(key),
      )
    ) {
      throw new Error("doctor_options_invalid");
    }
    const value = (key: string, fallback: unknown): unknown => {
      const descriptor = descriptors[key];
      if (!descriptor) return fallback;
      if (
        !Object.hasOwn(descriptor, "value") ||
        descriptor.get !== undefined ||
        descriptor.set !== undefined ||
        descriptor.enumerable !== true
      )
        throw new Error("doctor_options_invalid");
      return descriptor.value;
    };
    const isIsolationActive = value("activeIsolation", false);
    const cwd = value("cwd", process.cwd());
    if (
      typeof isIsolationActive !== "boolean" ||
      typeof cwd !== "string" ||
      !path.isAbsolute(cwd) ||
      /[\u0000-\u001f\u007f]/u.test(cwd)
    ) {
      throw new Error("doctor_options_invalid");
    }
    return Object.freeze({
      activeIsolation: isIsolationActive,
      cwd,
    });
  } catch (error) {
    if (errorMessage(error) === "doctor_options_invalid") throw error;
    throw new Error("doctor_options_invalid");
  }
}

/** 明示診断に限り、既存の分割保存か真正な空の保存先でProbe Hostを作る。 @trace ARCH-000008 */
export function createDoctorIsolationOperation(
  repository: Repository,
  signal?: AbortSignal,
) {
  const root = resolveVerifiedRepositoryRoot(repository);
  const owner = root && borrowCoordinatorRecoveryRepository(repository, root);
  if (!root || !owner) throw Error("repository_identity_unavailable");
  const repositoryCurrent = () =>
    owner.revalidate() && resolveVerifiedRepositoryRoot(repository) === root;
  const storage = recoveryStorageInput(owner);
  signal?.throwIfAborted();
  const layout = observeWorkMaintenanceStorage(storage);
  if (layout === "empty") {
    const prepared = prepareWorkMaintenanceStorage(
      storage,
      () => prepareExecutionStorageIgnore(repository),
      () => !signal?.aborted,
      repositoryCurrent,
    );
    if (prepared.status !== "ready") {
      const error = Error("docker_probe_storage_unavailable");
      if ("recoveryId" in prepared && typeof prepared.recoveryId === "string")
        throwDoctorOperationInitializationFailure(error, prepared.recoveryId);
      if (
        "recoveryHidden" in prepared ||
        (prepared.status === "unconfirmed" &&
          ("reference" in prepared ||
            ("preparation" in prepared &&
              prepared.preparation?.recoveryReference)))
      )
        throwDoctorOperationInitializationFailure(error, null);
      throw error;
    }
  } else if (layout !== "work") throw Error("docker_probe_storage_unavailable");
  if (!repositoryCurrent() || observeWorkMaintenanceStorage(storage) !== "work")
    throw Error("docker_probe_storage_unavailable");
  const storageDirectoryCurrent = bindRepositoryExecutionDataDirectory(root);
  if (!storageDirectoryCurrent) throw Error("docker_probe_storage_unavailable");
  const recordingCurrent = () =>
    repositoryCurrent() && storageDirectoryCurrent();
  signal?.throwIfAborted();
  try {
    return createOwnedOperationDirectories({
      root: repository,
      purpose: "isolation_probe",
      recordingCurrent,
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    projectDoctorOperationCreationFailure(error, recordingCurrent());
  }
}

/**
 * Doctorを実行する。
 *
 * @responsibility Doctorの実行条件、Effect範囲、終了結果の境界を所有する。
 * @trace ARCH-000004
 * @input options: unknown
 * @returns runDoctorの計算結果を返す。
 * @precondition 「options: unknown」がrunDoctorの入力契約を満たす。
 * @postcondition runDoctorの責務を完了した結果だけを返す。
 * @effect runDoctorは外部ProcessまたはRuntime境界の操作を呼び出す。
 * @failure runDoctorは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant runDoctorは宣言した境界以外へEffectを拡張しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security 秘密値はReportへ含めず、取得済みOperationの所有境界を維持する。診断成功から実Providerの成立を推定しない。
 * @concurrency 同じOperationの隔離試験・終了整理を待機してから結果を返す。
 */
export async function runDoctor(
  options: unknown = {},
  signal?: AbortSignal,
): Promise<DoctorReport> {
  const normalizedOptions = normalizeDoctorOptions(options);
  const isIsolationActive = normalizedOptions.activeIsolation;
  const cwd = normalizedOptions.cwd;
  const repositoryLocation = getRepositoryFromWorkingDirectory(cwd);
  let operation: ReturnType<typeof createDoctorIsolationOperation> | null =
    null;
  if (isIsolationActive) {
    if (repositoryLocation.status !== "completed")
      throw Error("repository_identity_unavailable");
    operation = createDoctorIsolationOperation(
      repositoryLocation.capability,
      signal,
    );
  }
  const operationDirectories = operation?.directories ?? null;
  if (operation && !operationDirectories)
    throw new Error("owned_operation_directory_identity_required");
  const credentialNames = credentialEnvironmentNamesPresent(process.env);
  const repository = probeGitRepository(cwd);
  const providers = Object.freeze({
    codex: discoverCommand("codex"),
    claude: discoverCommand("claude"),
  });

  const isolation = operation
    ? await runDockerIsolationProbe(operation, signal)
    : Object.freeze({
        status: "not_implemented",
        reason: "filesystem_boundary_not_enforced",
        hostCleanupCompleted: false,
        recoveryId: null,
        manualRecoveryRequired: false,
        fakeProviderLifecycle: Object.freeze({
          status: "not_evaluated",
          reason: "dynamic_fake_provider_not_requested",
          provenance: "repository_owned_docker_fake_provider",
          fakeProviderStartAttempted: false,
          fakeProviderExecuted: false,
          resultNormalizationVerified: false,
          containerAbsenceVerified: false,
          processTreeAbsenceVerified: false,
          hostCleanupVerified: false,
          elapsedMs: null,
          stdoutBytes: 0,
          stderrBytes: 0,
          exitCode: null,
          signal: null,
          timedOut: false,
          cancellationRequested: false,
          cancellationObservation: "not_implemented",
          diagnosticDockerContainerEffectIssued: false,
          diagnosticFilesystemEffectIssued: false,
          providerNetworkEffectIssued: false,
          runtimeAuthorityIssued: false,
          operationCapabilityIssued: false,
          realProviderReadiness: false,
        }),
      });
  const shouldRetainOperationDirectories =
    operation !== null && isolation.hostCleanupCompleted !== true;
  const isolationCheckStatus: CheckStatus =
    isolation.status === "confirmed"
      ? "confirmed"
      : isolation.status === "not_implemented"
        ? "not_implemented"
        : "blocked";
  const checks = [
    check(
      "runtime.node",
      isSupportedNodeRuntime(process.versions.node) ? "confirmed" : "blocked",
      isSupportedNodeRuntime(process.versions.node)
        ? null
        : "node_24_12_or_newer_required",
    ),
    check(
      "repository.git",
      repository.gitAvailable ? "confirmed" : "blocked",
      repository.gitAvailable ? null : "git_unavailable",
    ),
    check(
      "repository.identity",
      repository.identityAvailable ? "confirmed" : "blocked",
      repository.identityAvailable ? null : "repository_identity_unavailable",
    ),
    check(
      "operation.directories",
      operation ? "confirmed" : "not_implemented",
      operation
        ? "owned_operation_directories_created"
        : "owned_operation_directories_not_requested",
    ),
    check("execution.filesystem", isolationCheckStatus, isolation.reason),
    check(
      "execution.credential_isolation",
      isIsolationActive && isolation.status === "confirmed"
        ? "confirmed"
        : "not_implemented",
      isIsolationActive && isolation.status === "confirmed"
        ? "credential_paths_not_mounted_in_fake_probe"
        : "credential_store_isolation_not_enforced",
    ),
    check(
      "execution.egress",
      isIsolationActive && isolation.status === "confirmed"
        ? "blocked"
        : "not_implemented",
      isIsolationActive && isolation.status === "confirmed"
        ? "provider_endpoint_allowlist_not_configured"
        : "provider_egress_allowlist_not_enforced",
    ),
    ...providerChecks("codex", providers.codex),
    ...providerChecks("claude", providers.claude),
  ];
  const readiness = evaluateReadiness(checks);

  const report = {
    reportVersion: 17,
    diagnosticMode: isIsolationActive
      ? "docker_fake_provider_probe"
      : "passive_preflight",
    status: readiness.status,
    platform: process.platform,
    node: {
      version: process.version,
      supported: isSupportedNodeRuntime(process.versions.node),
    },
    repository,
    credentials: {
      detectedNames: credentialNames,
      valuesRecorded: false,
      isolationEnforcement:
        isIsolationActive && isolation.status === "confirmed"
          ? "confirmed_for_fake_probe"
          : "not_implemented",
    },
    filesystem: {
      policy:
        operation && operationDirectories
          ? reportableFilesystemPolicy(
              describeFilesystemPolicy(operationDirectories),
              operation.root,
            )
          : null,
      enforcement: isolation.status,
      profile: isIsolationActive ? DOCKER_ISOLATION_PROFILE : null,
    },
    repositoryLocation: {
      status: repositoryLocation.status,
      contract: repositoryLocation.capability?.contract ?? null,
      pathReported: false,
    },
    providerLifecycle: describeProviderLifecycleContract(),
    fakeProviderLifecycle: isolation.fakeProviderLifecycle,
    egress: {
      providerAllowlist: "not_implemented",
      fakeProbeNetwork:
        isIsolationActive && isolation.status === "confirmed"
          ? "blocked"
          : "not_evaluated",
      proxyTopology: describeIsolationConfiguration("claude").proxy,
    },
    recovery: shouldRetainOperationDirectories
      ? {
          required: true,
          recoveryId: isolation.recoveryId ?? null,
          reason: isolation.reason,
          manualRecoveryRequired: isolation.manualRecoveryRequired === true,
        }
      : { required: false },
    providers,
    checks,
    blockers: readiness.blockers,
  };
  return report;
}

/**
 * docker-isolationで使用するDocker Probe 結果の値契約を定義する。
 *
 * @responsibility Docker Probe 結果のProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape DockerProbeResultが表すProperty、識別子およびRelationを型として固定する。
 * @invariant DockerProbeResultで宣言した値と責務の対応を維持する。
 * @boundary N/A: DockerProbeResultの宣言は外部境界を開かない。
 * @security DockerProbeResultはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility DockerProbeResultの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type DockerProbeResult = Readonly<{
  status: "confirmed" | "blocked" | "recovered";
  reason: string;
  probeId: string | null;
  retainOperationDirectories: boolean;
  hostCleanupCompleted: boolean;
  recoveryId: string | null;
  manualRecoveryRequired: boolean;
  cleanup: "confirmed" | "unconfirmed" | "not_required_or_confirmed";
  fakeProviderLifecycle: DynamicFakeProviderLifecycleObservation;
}>;

/**
 * docker-isolationで使用するDynamic Fake Provider Lifecycle Observationの値契約を定義する。
 *
 * @responsibility Dynamic Fake Provider Lifecycle ObservationのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape DynamicFakeProviderLifecycleObservationが表すProperty、識別子およびRelationを型として固定する。
 * @invariant DynamicFakeProviderLifecycleObservationで宣言した値と責務の対応を維持する。
 * @boundary N/A: DynamicFakeProviderLifecycleObservationの宣言は外部境界を開かない。
 * @security DynamicFakeProviderLifecycleObservationはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility DynamicFakeProviderLifecycleObservationの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type DynamicFakeProviderLifecycleObservation = Readonly<{
  status: "verified" | "candidate" | "blocked" | "not_evaluated";
  reason: string;
  provenance:
    | "repository_owned_docker_fake_provider"
    | "untrusted_execution_fixture";
  fakeProviderStartAttempted: boolean;
  fakeProviderExecuted: boolean;
  resultNormalizationVerified: boolean;
  containerAbsenceVerified: boolean;
  processTreeAbsenceVerified: boolean;
  hostCleanupVerified: boolean;
  elapsedMs: number | null;
  stdoutBytes: number;
  stderrBytes: number;
  exitCode: number | null;
  signal: string | null;
  timedOut: boolean;
  cancellationRequested: false;
  cancellationObservation: "not_implemented";
  diagnosticDockerContainerEffectIssued: boolean;
  diagnosticFilesystemEffectIssued: boolean;
  providerNetworkEffectIssued: false;
  runtimeAuthorityIssued: false;
  operationCapabilityIssued: false;
  realProviderReadiness: false;
}>;

/**
 * dynamic Fake Lifecycle Blockedを決定する。
 *
 * @responsibility dynamic Fake Lifecycle Blockedの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input reason: string
 * @returns DynamicFakeProviderLifecycleObservationを返す。
 * @precondition 「reason: string」がdynamicFakeLifecycleBlockedの入力契約を満たす。
 * @postcondition dynamicFakeLifecycleBlockedの責務を完了した結果だけを返す。
 * @effect N/A: dynamicFakeLifecycleBlockedは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: dynamicFakeLifecycleBlockedは独自の失敗分岐を所有しない。
 * @invariant dynamicFakeLifecycleBlockedは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: dynamicFakeLifecycleBlockedはProcess内の同一Subsystemで完結する。
 * @security dynamicFakeLifecycleBlockedはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: dynamicFakeLifecycleBlockedは共有非同期状態を持たない同期処理である。
 */
function dynamicFakeLifecycleBlocked(
  reason: string,
): DynamicFakeProviderLifecycleObservation {
  return Object.freeze({
    status: "blocked",
    reason,
    provenance: "repository_owned_docker_fake_provider",
    fakeProviderStartAttempted: false,
    fakeProviderExecuted: false,
    resultNormalizationVerified: false,
    containerAbsenceVerified: false,
    processTreeAbsenceVerified: false,
    hostCleanupVerified: false,
    elapsedMs: null,
    stdoutBytes: 0,
    stderrBytes: 0,
    exitCode: null,
    signal: null,
    timedOut: false,
    cancellationRequested: false,
    cancellationObservation: "not_implemented",
    diagnosticDockerContainerEffectIssued: false,
    diagnosticFilesystemEffectIssued: false,
    providerNetworkEffectIssued: false,
    runtimeAuthorityIssued: false,
    operationCapabilityIssued: false,
    realProviderReadiness: false,
  });
}

/**
 * DIの閉じた実行事実を既存lifecycle表示へ投影する。
 * @responsibility 技術分類を再解釈せず上位の公開fieldへ対応付ける。
 * @trace ARCH-000008
 * @input facts: DIの同じ要求から返された実行事実。
 * @returns 未確定の既存lifecycle観測。
 * @precondition 回収やHost清掃の成立は別途確認する。
 * @postcondition 候補をverifiedへ昇格しない。
 * @effect N/A: 局所値の投影だけ。
 * @failure 下位のblocked理由を維持する。
 * @invariant 生出力やProcess Handleを受け取らない。
 * @boundary DI技術事実とCoordinatorの公開意味。
 * @security この投影からAuthorityを発行しない。
 * @concurrency 同期投影だけ。
 */
function projectProbeExecutionFacts(
  facts: IsolationProbeFacts,
): DynamicFakeProviderLifecycleObservation {
  return Object.freeze({
    ...dynamicFakeLifecycleBlocked(facts.lifecycleReason),
    status: facts.lifecycleStatus,
    provenance: "untrusted_execution_fixture",
    fakeProviderStartAttempted: true,
    fakeProviderExecuted: false,
    resultNormalizationVerified: false,
    elapsedMs: facts.elapsedMs,
    stdoutBytes: facts.stdoutBytes,
    stderrBytes: facts.stderrBytes,
    exitCode: facts.exitCode,
    signal: facts.signal,
    timedOut: facts.timedOut,
    diagnosticDockerContainerEffectIssued: false,
    diagnosticFilesystemEffectIssued: false,
  });
}

/**
 * Dockerの確認・回復で観測した失敗を、既知の固定理由へ分類する。
 *
 * @responsibility 認識できない入力は呼出し側指定の固定理由とし、処置は発行しない。
 * @trace ARCH-000008
 * @input error: unknown、fallback
 * @returns 既知の理由、または明示した既定の理由。元のエラー本文はそのまま返さない。
 * @effect N/A: 取得した値だけを分類する。
 */
function classifyDockerProbeFailure(
  error: unknown,
  fallback = "docker_isolation_probe_failed",
): string {
  const known = new Set([
    "docker_backend_platform_unsupported",
    "docker_cli_untrusted",
    "docker_mount_path_unsupported",
    "owned_operation_mount_identity_required",
    "owned_operation_mount_capability_required",
    "owned_operation_mount_replaced",
    "docker_probe_checkpoint_unconfirmed",
    "docker_probe_cleanup_failed",
    "docker_probe_receipt_mismatch",
    "docker_recovery_container_identity_unknown",
    "docker_recovery_boundary_failed",
    "docker_recovery_host_generation_active_or_unknown",
  ]);
  const message =
    error instanceof Error
      ? error.message
      : isObject(error)
        ? ownValue(error, "message")
        : undefined;
  return typeof message === "string" && known.has(message) ? message : fallback;
}

/**
 * docker-isolationを停止結果として構築する。
 *
 * @responsibility docker-isolationの停止理由、未発行Effect、公開結果境界を所有する。
 * @trace ARCH-000008
 * @input reason: string、probeId: string | null、shouldRetainOperationDirectories、recoveryId: string | null、isManualRecoveryRequired
 * @returns DockerProbeResultを返す。
 * @precondition 「reason: string、probeId: string | null、shouldRetainOperationDirectories、recoveryId: string | null、isManualRecoveryRequired」がblockedの入力契約を満たす。
 * @postcondition blockedの責務を完了した結果だけを返す。
 * @effect N/A: blockedは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: blockedは独自の失敗分岐を所有しない。
 * @invariant blockedは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: blockedはProcess内の同一Subsystemで完結する。
 * @security blockedはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: blockedは共有非同期状態を持たない同期処理である。
 */
function isolationProbeBlocked(
  reason: string,
  probeId: string | null = null,
  shouldRetainOperationDirectories = false,
  recoveryId: string | null = null,
  isManualRecoveryRequired = false,
): DockerProbeResult {
  return {
    status: "blocked",
    reason,
    probeId,
    retainOperationDirectories: shouldRetainOperationDirectories,
    hostCleanupCompleted: false,
    recoveryId,
    manualRecoveryRequired: isManualRecoveryRequired,
    cleanup: shouldRetainOperationDirectories
      ? "unconfirmed"
      : "not_required_or_confirmed",
    fakeProviderLifecycle: dynamicFakeLifecycleBlocked(reason),
  };
}

/**
 * Pre Submission 清掃を終了状態へ収束させる。
 *
 * @responsibility Pre Submission 清掃の終了条件、最終状態、残存義務の境界を所有する。
 * @trace ARCH-000008
 * @input owned: unknown、hostRecoveryId: string、baseResult: DockerProbeResult、probeId: string
 * @returns DockerProbeResultを返す。
 * @precondition 「owned: unknown、hostRecoveryId: string、baseResult: DockerProbeResult、probeId: string」がfinishPreSubmissionCleanupの入力契約を満たす。
 * @postcondition finishPreSubmissionCleanupの責務を完了した結果だけを返す。
 * @effect N/A: finishPreSubmissionCleanupは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure finishPreSubmissionCleanupは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant finishPreSubmissionCleanupは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: finishPreSubmissionCleanupはProcess内の同一Subsystemで完結する。
 * @security finishPreSubmissionCleanupはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: finishPreSubmissionCleanupは共有非同期状態を持たない同期処理である。
 */
function finishPreSubmissionCleanup(
  owned: unknown,
  hostRecoveryId: string,
  baseResult: DockerProbeResult,
  probeId: string,
): DockerProbeResult {
  try {
    cleanupOwnedOperationDirectories(owned);
    return {
      ...baseResult,
      hostCleanupCompleted: true,
      retainOperationDirectories: false,
      recoveryId: null,
      cleanup: "confirmed",
    };
  } catch {
    return {
      ...isolationProbeBlocked(
        "host_operation_cleanup_failed",
        probeId,
        true,
        hostRecoveryId,
      ),
    };
  }
}

/**
 * DIの同じ実行結果とEMの資源記録を閉じてからHostを回収する。
 * @responsibility Intent・Receiptの必須保存と、技術終了・実体清掃の共同成立を所有する。
 * @boundary Doctorは正式Executorを使用する。開発用検証だけが固定故障Probeを明示する。
 * @concurrency 同じExecutorの完了と取消Listener解除を待ち、Host終了判断まで返却しない。
 * @trace ARCH-000008
 * @effect DI固定Probeの実行、EM更新、元Hostの清掃。
 * @failure 保存・ID・終了・回収の不明は同じ回復参照で保持する。
 */
export async function runDockerIsolationProbe(
  owned: unknown,
  signal?: AbortSignal,
  create: (
    request: ExecutorRequest<"isolation_probe">,
    options: IsolationProbeOptions,
  ) => Executor<"isolation_probe"> | null = createExecutor,
): Promise<DockerProbeResult> {
  const probeId = randomUUID();
  const recoveryId = getOwnedHostRecoveryId(owned);
  let executor: Executor<"isolation_probe"> | null = null;
  let outcome: CompletionResult<"isolation_probe"> | null = null;
  let submitted = false;
  let receiptId: string | null = null;
  let notificationFailed = false;
  let result = isolationProbeBlocked(
    "docker_isolation_probe_failed",
    probeId,
    true,
    recoveryId,
  );
  try {
    signal?.throwIfAborted();
    const probe = bindOwnedIsolationProbe(owned);
    const { mounts } = probe.read();
    const saveEvent = (
      event: "submission" | "receipt",
      target: ResourceTarget<"snapshot", "cleanup">,
    ) => {
      try {
        const current = probe.read();
        if (
          target.managementDirectory !== current.mounts.management ||
          target.unreceiptedAbsence !== "retain"
        )
          throw Error("docker_probe_recovery_boundary_failed");
        const {
          managementDirectory: _directory,
          resources: snapshot,
          previouslyAbsent: _absent,
          ...cleanup
        } = target;
        const next = applyResourceEvent(current.record.resources, {
          event,
          key: "probe",
          snapshot,
          cleanup,
        });
        if (!next) throw Error("docker_probe_checkpoint_unconfirmed");
        probe.record(next);
      } catch (error) {
        notificationFailed = true;
        throw error;
      }
    };
    executor = create(
      { kind: "isolation_probe", probeId },
      {
        settings: getIsolationSettings(),
        mounts: {
          management: mounts.management,
          workspace: mounts.workspace,
          providerHome: mounts.providerHome,
          tmp: mounts.tmp,
        },
      },
    );
    if (!executor) throw Error("docker_isolation_probe_failed");
    const started = executor.start({
      callbacks: {
        onCommandSubmitting: (purpose, target) => {
          signal?.throwIfAborted();
          if (purpose !== "create_isolation_probe")
            throw Error("docker_probe_profile_invalid");
          saveEvent("submission", target);
          submitted = true;
        },
        onResourceCreated: (id, target) => {
          if (
            target.resources.resources.find((r) => r.key === "probe")?.identity
              .dockerId !== id
          )
            throw Error("docker_probe_receipt_mismatch");
          saveEvent("receipt", target);
          receiptId = id;
        },
      },
    });
    if (started.status !== "started") throw Error(started.reason);
    if (signal) {
      const startedExecutor = executor;
      const observed = await observeExecutionCompletion(
        { controlCapability: startedExecutor, completion: started.completion },
        () => startedExecutor.cancel(),
        signal,
      );
      if (observed.status !== "observed") throw observed.error;
      outcome = observed.rawCompletion as CompletionResult<"isolation_probe">;
    } else outcome = await started.completion;
    if (notificationFailed) throw Error("docker_probe_checkpoint_unconfirmed");
    const facts = outcome.facts;
    result = isolationProbeBlocked(
      outcome.reason ?? "docker_isolation_probe_failed",
      probeId,
      true,
      recoveryId,
    );
    const isolationConfirmed =
      facts !== null &&
      outcome.reason === facts.isolation.reason &&
      facts.isolation.status === "confirmed" &&
      !outcome.cancelled &&
      outcome.processCompletionConfirmed;

    // 元Completionが明示した未発行だけを保存する。通知の開始やReceipt欠測からは推測しない。
    if (
      submitted &&
      !outcome.creationAttempted &&
      outcome.processCompletionConfirmed &&
      outcome.cleanupConfirmed &&
      outcome.resourceSnapshot?.resources.length === 1 &&
      outcome.resourceSnapshot.resources[0]?.key === "probe" &&
      outcome.resourceSnapshot.resources[0].request === "not_issued" &&
      outcome.resourceSnapshot.resources[0].identity.dockerId === null
    ) {
      const current = probe.read();
      const book = applyResourceEvent(current.record.resources, {
        event: "not_issued",
        key: "probe",
      });
      if (!book) throw Error("docker_probe_checkpoint_unconfirmed");
      probe.record(book);
      cleanupOwnedOperationDirectories(owned);
      result = {
        ...result,
        hostCleanupCompleted: true,
        retainOperationDirectories: false,
        recoveryId: null,
        cleanup: "confirmed",
      };
    }

    // Receipt欠測や終了不明を、Cleanupの成功だけで不存在へ変換しない。
    if (
      receiptId &&
      outcome.containerId === receiptId &&
      outcome.resourceSnapshot &&
      outcome.processCompletionConfirmed &&
      outcome.cleanupConfirmed
    ) {
      const current = probe.read();
      if (!current.record.resources)
        throw Error("docker_probe_checkpoint_unconfirmed");
      const book = applyResourceCleanup(
        current.record.resources,
        outcome.resourceSnapshot,
        [{ key: "probe", observation: "absent" }],
        { recoveryId, previousPayloadSha256: current.payloadSha256 },
      );
      if (!book?.checkpoints.every((c) => c.observation === "absent"))
        throw Error("docker_probe_cleanup_failed");
      probe.record(book);
      cleanupOwnedOperationDirectories(owned);
      result = {
        ...result,
        status: isolationConfirmed ? "confirmed" : "blocked",
        hostCleanupCompleted: true,
        retainOperationDirectories: false,
        recoveryId: null,
        cleanup: "confirmed",
      };
      if (facts) {
        const observed = projectProbeExecutionFacts(facts);
        const verified =
          result.status === "confirmed" &&
          facts.lifecycleStatus === "candidate" &&
          typeof facts.elapsedMs === "number" &&
          Number.isSafeInteger(facts.elapsedMs) &&
          facts.elapsedMs >= 0 &&
          facts.elapsedMs <= 30_000;
        result = {
          ...result,
          status: verified ? result.status : "blocked",
          reason: verified ? result.reason : facts.lifecycleReason,
          fakeProviderLifecycle: Object.freeze({
            ...observed,
            provenance: "repository_owned_docker_fake_provider",
            status: verified ? "verified" : "blocked",
            fakeProviderExecuted: verified,
            resultNormalizationVerified: verified,
            containerAbsenceVerified: true,
            processTreeAbsenceVerified: true,
            hostCleanupVerified: true,
          }),
        };
      }
    }
  } catch (error) {
    result = isolationProbeBlocked(
      classifyDockerProbeFailure(error, "docker_isolation_probe_failed"),
      probeId,
      true,
      recoveryId,
    );
  } finally {
    if (!submitted && !outcome?.creationAttempted)
      result = finishPreSubmissionCleanup(owned, recoveryId, result, probeId);
  }
  if (result.recoveryId !== null && !canDiscloseWorkProbeRecovery(owned))
    result = isolationProbeBlocked(
      "repository_identity_unavailable",
      null,
      true,
      null,
      true,
    );
  return {
    ...result,
    fakeProviderLifecycle: Object.freeze({
      ...result.fakeProviderLifecycle,
      diagnosticDockerContainerEffectIssued:
        outcome?.creationAttempted === true,
      diagnosticFilesystemEffectIssued: true,
    }),
  };
}
/**
 * 分割保存の元Host記録を同じDI回収契約へ渡す。
 * @responsibility 同じRepository・操作・実LockとReceiptを照合し、資源の終了保存後だけHostを回収する。
 * @trace ARCH-000008
 * @effect 明示要求されたProbe資源の回収とEMの同一記録更新。
 * @failure ID欠測・観測不能・保存失敗では同じ参照を保持する。
 */
export async function recoverDockerIsolationProbe(
  recoveryId: string,
  repository: RecoveryRepository,
  signal?: AbortSignal,
) {
  const recordingCurrent = repository.revalidate;
  let generation: object | null = null;
  let result: Readonly<{
    status: string;
    reason: string;
    recoveryId: string | null;
    hostCleanupCompleted: boolean;
  }> = {
    status: "blocked",
    reason: "docker_probe_recovery_failed",
    recoveryId,
    hostCleanupCompleted: false,
  };
  try {
    signal?.throwIfAborted();
    generation = acquireWorkHostRecoveryGeneration(
      repository.root,
      recoveryId,
      recordingCurrent,
      "isolation_probe",
      repository,
    );
    if (!generation)
      throw Error("docker_recovery_host_generation_active_or_unknown");
    const initial = readIsolationProbeRecoveryOperation(generation);
    if (initial?.record.purpose !== "isolation_probe")
      throw Error("docker_recovery_boundary_failed");
    const resources = initial.record.resources;
    const savedResourcesSettled = resources?.checkpoints.every(
      (c) =>
        c.submission === "none" ||
        c.submission === "not_issued" ||
        (c.receiptSource !== null && c.observation === "absent"),
    );
    const closedRootAbsent =
      savedResourcesSettled && observeHostRecoveryRoot(generation) === "absent";
    if (resources && !closedRootAbsent) {
      // Receiptなしで構成や名前から自動的に対象を採用しない。
      if (
        resources.checkpoints.some(
          (c) => c.submission === "intent_saved" && c.receiptSource === null,
        )
      )
        throw Error("docker_recovery_container_identity_unknown");
      const borrowed = borrowHostRecoveryManagementDirectory(
        recoveryId,
        generation,
      );
      if (!borrowed) throw Error("docker_recovery_boundary_failed");
      const target: ResourceTarget<"snapshot"> = {
        ...resources.cleanup,
        managementDirectory: borrowed.directory,
        resources: resources.snapshot,
        previouslyAbsent: resources.checkpoints
          .filter((c) => c.observation === "absent")
          .map((c) => c.key),
      };
      let closedSaved = false;
      const execution = cleanupResources(target, getIsolationSettings(), {
        onCleanupSubmitting: () => {
          signal?.throwIfAborted();
          if (!borrowed.assertCurrent() || !recordingCurrent())
            throw Error("docker_recovery_boundary_failed");
        },
        onResourcesClosed: (snapshot, observations) => {
          if (!borrowed.assertCurrent() || !recordingCurrent())
            throw Error("docker_recovery_boundary_failed");
          const current = readIsolationProbeRecoveryOperation(generation);
          if (!current?.record.resources)
            throw Error("docker_probe_checkpoint_unconfirmed");
          const book = applyResourceCleanup(
            current.record.resources,
            snapshot,
            observations.map((o) => ({
              key: o.key,
              observation: o.observation,
            })),
            { recoveryId, previousPayloadSha256: current.payloadSha256 },
          );
          if (!book) throw Error("docker_probe_checkpoint_unconfirmed");
          recordHostRecoveryResources(generation, book);
          closedSaved = book.checkpoints.every(
            (c) => c.observation === "absent" || c.submission === "not_issued",
          );
        },
      });
      const cancel = () => {
        void execution.cancel();
      };
      signal?.addEventListener("abort", cancel, { once: true });
      let completion: Awaited<typeof execution.completion>;
      try {
        if (signal?.aborted) cancel();
        completion = await execution.completion;
      } finally {
        signal?.removeEventListener("abort", cancel);
      }
      if (
        !closedSaved ||
        !completion.processTerminationConfirmed ||
        !completion.cleanup.confirmed
      )
        throw Error("docker_probe_cleanup_failed");
    }
    const { outcome: recovered } = recoverOwnedHostDirectories(
      recoveryId,
      generation,
    );
    result = {
      ...recovered,
      recoveryId: recovered.status === "recovered" ? null : recoveryId,
      hostCleanupCompleted: recovered.status === "recovered",
    };
  } catch (error) {
    result = {
      status: "blocked",
      reason: classifyDockerProbeFailure(error, "docker_probe_recovery_failed"),
      recoveryId,
      hostCleanupCompleted: false,
    };
  } finally {
    if (generation) {
      const releaseFailure = {
        status: "blocked",
        reason: "docker_recovery_host_generation_release_unconfirmed",
        recoveryId,
        hostCleanupCompleted: false,
      };
      if (!releaseHostOperationRecoveryGeneration(generation))
        result = releaseFailure;
    }
  }
  return result;
}

export const DOCKER_ISOLATION_PROFILE = Object.freeze({
  ...describeIsolationConfiguration().runtimeProfile,
  dynamicFakeProviderProcessImplemented: true,
  realProviderProcessesExecuted: false,
});

export const PROVIDER_LIFECYCLE_CONTRACT =
  "crdd-coordinator/provider-lifecycle";

export const PROVIDER_LIFECYCLE_CONTRACT_REVISION = 8;

const PROVIDERS = Object.freeze(["codex", "claude"] as const);

const MODES = Object.freeze(["login", "run"] as const);

const billingPolicy = getBillingPolicy();

/**
 * Provider Lifecycle 契約の公開契約を記述する。
 *
 * @responsibility Provider Lifecycle 契約の公開field、非公開境界、互換性を所有する。
 * @trace ARCH-000004
 * @input N/A: 実行時引数を受け取らない。
 * @returns describeProviderLifecycleContractの計算結果を返す。
 * @precondition 「N/A: 実行時引数を受け取らない。」がdescribeProviderLifecycleContractの入力契約を満たす。
 * @postcondition describeProviderLifecycleContractの責務を完了した結果だけを返す。
 * @effect N/A: describeProviderLifecycleContractは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: describeProviderLifecycleContractは独自の失敗分岐を所有しない。
 * @invariant describeProviderLifecycleContractは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: describeProviderLifecycleContractはProcess内の同一Subsystemで完結する。
 * @security describeProviderLifecycleContractはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: describeProviderLifecycleContractは共有非同期状態を持たない同期処理である。
 */
export function describeProviderLifecycleContract() {
  return Object.freeze({
    contract: PROVIDER_LIFECYCLE_CONTRACT,
    contractRevision: PROVIDER_LIFECYCLE_CONTRACT_REVISION,
    implementationState: "repository_owned_docker_fake_observation",
    providers: PROVIDERS,
    modes: MODES,
    authPolicies: Object.freeze({
      codex: getAuthenticationDefinition("codex").policy,
      claude: getAuthenticationDefinition("claude").policy,
    }),
    authenticationPolicyState: "approved_policy_only",
    dedicatedProviderHome: describeProviderHomeContract(),
    limits: null,
    fixedDigestImageRequired: true,
    fixedDigestImageConfigured: false,
    providerAutoUpdateAllowed: false,
    providerSessionResumeAllowed: false,
    telemetryDecision: "not_implemented",
    realProviderSpawn: "blocked_before_spawn",
    realProviderEgress: "not_implemented",
    apiKeyAllowed: false,
    additionalCreditPurchaseAllowed: false,
    billingPolicy: billingPolicy,
    rawAuthOutputRecorded: false,
    oauthTokenReadByRuntime: false,
    syntheticFakeObservationState: "retired",
    dynamicFakeProviderObservation: Object.freeze({
      implementationState: "implemented_for_doctor_isolation_success_probe",
      provenance: "repository_owned_docker_fake_provider",
      normalExecution: "implemented_candidate",
      exactResultNormalization: "implemented_candidate",
      containerAndProcessTreeAbsence:
        "implemented_candidate_after_owned_cleanup",
      timeoutAndOutputLimitClassification: "implemented",
      inFlightCancellation: "not_implemented",
      actualFailureScenarioVerification: "not_verified",
      diagnosticDockerContainerEffectIssued: true,
      diagnosticFilesystemEffectIssued: true,
      providerNetworkEffectIssued: false,
      runtimeAuthorityIssued: false,
      operationCapabilityIssued: false,
      realProviderReadiness: false,
    }),
    fakeProviderExecution: "implemented_for_doctor_isolation_success_probe",
    fakeProviderConfersRealProviderReadiness: false,
    operationCapabilityIssued: false,
  });
}

export const MINIMUM_COORDINATOR_NODE_VERSION = "24.12.0";

const MINIMUM = Object.freeze({ major: 24, minor: 12, patch: 0 });

/**
 * Supported Coordinator Node Runtimeかを判定する。
 *
 * @responsibility Supported Coordinator Node Runtimeの判定条件とtrue／false境界を所有する。
 * @trace ARCH-000008
 * @input value: unknown
 * @returns isSupportedNodeRuntimeの計算結果を返す。
 * @precondition 「value: unknown」がisSupportedNodeRuntimeの入力契約を満たす。
 * @postcondition isSupportedNodeRuntimeの責務を完了した結果だけを返す。
 * @effect N/A: isSupportedNodeRuntimeは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isSupportedNodeRuntimeは独自の失敗分岐を所有しない。
 * @invariant isSupportedNodeRuntimeは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isSupportedNodeRuntimeはProcess内の同一Subsystemで完結する。
 * @security N/A: isSupportedNodeRuntimeはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: isSupportedNodeRuntimeは共有非同期状態を持たない同期処理である。
 */
export function isSupportedNodeRuntime(value: unknown) {
  if (typeof value !== "string") return false;
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u.exec(value);
  if (!match) return false;
  const [major, minor, patch] = match
    .slice(1)
    .map((part) => Number.parseInt(part ?? "", 10));
  if (![major, minor, patch].every(Number.isSafeInteger)) return false;
  return (
    (major ?? -1) > MINIMUM.major ||
    ((major ?? -1) === MINIMUM.major &&
      ((minor ?? -1) > MINIMUM.minor ||
        ((minor ?? -1) === MINIMUM.minor && (patch ?? -1) >= MINIMUM.patch)))
  );
}

/**
 * Supported Coordinator Node Runtimeを表明どおりか検査する。
 *
 * @responsibility Supported Coordinator Node Runtimeの必須条件と違反時の停止境界を所有する。
 * @trace ARCH-000008
 * @input value: unknown
 * @returns N/A: assertSupportedCoordinatorNodeRuntimeは戻り値を返さない。
 * @precondition 「value: unknown」がassertSupportedCoordinatorNodeRuntimeの入力契約を満たす。
 * @postcondition assertSupportedCoordinatorNodeRuntimeの責務を完了して呼出し元へ制御を戻す。
 * @effect N/A: assertSupportedCoordinatorNodeRuntimeは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure assertSupportedCoordinatorNodeRuntimeは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant assertSupportedCoordinatorNodeRuntimeは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: assertSupportedCoordinatorNodeRuntimeはProcess内の同一Subsystemで完結する。
 * @security N/A: assertSupportedCoordinatorNodeRuntimeはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: assertSupportedCoordinatorNodeRuntimeは共有非同期状態を持たない同期処理である。
 */
export function assertSupportedCoordinatorNodeRuntime(value: unknown) {
  if (!isSupportedNodeRuntime(value)) {
    throw new Error("coordinator_node_version_unsupported");
  }
}

export const COORDINATOR_EXECUTION_INTELLIGENCE_PREFIX =
  "[Coordinator execution intelligence] " as const;

const COORDINATOR_DIAGNOSTIC_TIMEOUT_MS = 5_000;

/** stderrの診断書込みの終端を区別する。 @trace ARCH-000004 */
type CoordinatorDiagnosticOutcome =
  | "success"
  | "callback_error"
  | "stream_error"
  | "stream_close"
  | "timeout"
  | "unavailable"
  | "throw";

/**
 * 実行分析の診断を、固定語彙で同じWritableへ直列出力する。
 * @responsibility Event名を固定し、書込みの終端と停止を所有する。
 * @trace ARCH-000004
 * @input Writableと既存の書込み期限。
 * @returns 診断送信と監視解除。Reporterごとに独立した寿命を持つ。
 * @effect 監視の登録と、report呼出し時だけの直列書込み。
 * @failure callback・error・close・期限・例外を区別し、失敗後の書込みを止める。
 * @concurrency 同じWriter内で競合する完了通知のうち最初だけを採用する。
 */
export function createExecutionIntelligenceDiagnosticReporter(
  stream: Writable,
  timeoutMs = COORDINATOR_DIAGNOSTIC_TIMEOUT_MS,
) {
  let isUnavailable = !stream.writable || stream.destroyed;
  let isDisposed = false;
  let pending: ((outcome: CoordinatorDiagnosticOutcome) => void) | null = null;
  let tail = Promise.resolve();
  const onError = () => {
    isUnavailable = true;
    pending?.("stream_error");
  };
  const onClose = () => {
    isUnavailable = true;
    pending?.("stream_close");
    stream.off("error", onError);
    stream.off("close", onClose);
  };
  stream.on("error", onError);
  stream.on("close", onClose);

  const writeOne = (event: object) =>
    new Promise<CoordinatorDiagnosticOutcome>((resolve) => {
      if (isDisposed || isUnavailable || !stream.writable || stream.destroyed) {
        resolve("unavailable");
        return;
      }
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const settle = (
        outcome: CoordinatorDiagnosticOutcome,
        isDisable = false,
      ) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        timer = null;
        pending = null;
        if (isDisable) isUnavailable = true;
        resolve(outcome);
      };
      pending = (outcome) => settle(outcome, true);
      timer = setTimeout(() => settle("timeout", true), timeoutMs);
      try {
        stream.write(
          `${COORDINATOR_EXECUTION_INTELLIGENCE_PREFIX}${JSON.stringify({
            ...event,
            event: "coordinator_execution_intelligence_publication",
          })}\n`,
          "utf8",
          (error) => {
            if (error === undefined || error === null) settle("success");
            else settle("callback_error", true);
          },
        );
      } catch {
        settle("throw", true);
      }
    });

  const report = (event: object) => {
    const result = tail.then(() => writeOne(event));
    tail = result.then(() => undefined);
    return result;
  };
  const dispose = () => {
    if (isDisposed) return;
    isDisposed = true;
    isUnavailable = true;
    pending?.("unavailable");
    stream.off("error", onError);
    stream.off("close", onClose);
  };
  return Object.freeze({ report, dispose });
}

const productionExecutionIntelligenceDiagnosticReporter =
  createExecutionIntelligenceDiagnosticReporter(process.stderr);

/** 任意の活動記録の失敗だけを同じ活動IDで診断に渡す。 @trace ARCH-000004 */
type WorkActivityDiagnostic =
  | Readonly<{
      status: "blocked";
      reason: string;
      recordId: string;
      effectState: "no_effect" | "settled" | "unknown";
      effectIssued: boolean;
      effectStateUnknown: boolean;
      cleanupConfirmed: boolean;
      retryAllowed: boolean;
      manualRecoveryRequired: boolean;
      residualArtifactIds: readonly string[];
      recoveryReference: string | null;
    }>
  | Readonly<{
      status: "unknown";
      reason: "split_work_activity_recording_unavailable";
      recordId: string;
      effectState: "unknown";
      cleanupConfirmed: false;
    }>;

function writeWorkActivityDiagnostic(observation: WorkActivityDiagnostic) {
  try {
    void productionExecutionIntelligenceDiagnosticReporter
      .report(observation)
      .catch(() => {});
  } catch {
    // 既知の書込み拒否を別の不明診断や試行失敗へ変えない。
  }
}

/** 任意の活動保存が失敗しても、同じ記録と元の保存先復旧情報を内部診断へ渡す。 @trace ARCH-000004 */
function reportWorkActivityStorageFailure(recordId: string, cause?: unknown) {
  try {
    if (
      cause instanceof ExecutionStorageBlockedError ||
      cause instanceof RepositoryDataBlockedError
    ) {
      const observation = {
        status: "blocked" as const,
        reason: cause.reason,
        recordId,
        effectState: cause.effectStateUnknown
          ? ("unknown" as const)
          : cause.effectIssued
            ? ("settled" as const)
            : ("no_effect" as const),
        effectIssued: cause.effectIssued,
        effectStateUnknown: cause.effectStateUnknown,
        cleanupConfirmed: cause.cleanupConfirmed,
        retryAllowed: cause.retryAllowed,
        manualRecoveryRequired:
          cause.effectStateUnknown ||
          !cause.cleanupConfirmed ||
          cause.recoveryReference !== null,
        residualArtifactIds: [],
        recoveryReference: cause.recoveryReference,
      };
      writeWorkActivityDiagnostic(observation);
      return;
    }
    writeWorkActivityDiagnostic({
      status: "unknown",
      reason: "split_work_activity_recording_unavailable",
      recordId,
      effectState: "unknown",
      cleanupConfirmed: false,
    });
  } catch {
    // 履歴の診断を実行・回復の結果へ持ち込まない。
  }
}

/** 分割試行の確定済み終端だけを任意の活動履歴へ記録する。 @trace ARCH-000004 */
export function prepareWorkAttemptActivityRecording(
  repository: Repository,
  attempt: Readonly<{
    operationId: string;
    taskId: string;
    attemptId: string;
    objectiveId: string | null;
  }>,
) {
  const executionId = `execution-work-${attempt.operationId}`;
  try {
    const root = resolveVerifiedRepositoryRoot(repository);
    if (root === null) return null;
    const boundary = readRepositoryManifest(root);
    if (boundary.status !== "ready") return null;
    const startedAt = new Date().toISOString();
    let attempted = false;
    return (outcome: "completed" | "failed" | "cancelled") => {
      if (attempted) return;
      attempted = true;
      try {
        if (resolveVerifiedRepositoryRoot(repository) !== root) return;
        const current = readRepositoryManifest(root);
        if (
          current.status !== "ready" ||
          current.identity !== boundary.identity
        )
          return;
        const store = getExecutionIntelligenceStore(repository, true);
        if (!store) return;
        const endedAt = new Date().toISOString();
        if (endedAt < startedAt) return;
        const reason = `work_attempt_${outcome}`;
        const completed = createExecution(
          store,
          {
            executionId,
            startedAt,
            application: "CRDD",
            operation: "task_attempt",
            metadata: {
              projectId: boundary.manifest.projectId,
              objectiveId: attempt.objectiveId,
              taskId: attempt.taskId,
              attemptId: attempt.attemptId,
            },
          },
          {
            endedAt,
            elapsedMs: {
              state: "not_observed",
              reason: "split_work_duration_not_recorded",
            },
            outcome: { status: outcome, reason },
            diagnostic: {
              cleanupConfirmed: true,
              manualRecoveryRequired: false,
              taskStatus: outcome === "failed" ? "blocked" : outcome,
              taskReason: reason,
            },
            retention: "standard",
          },
        );
        if (completed.status === "blocked")
          writeWorkActivityDiagnostic({
            ...completed,
            status: "blocked",
            reason: "split_work_activity_recording_unavailable",
          });
      } catch (error) {
        reportWorkActivityStorageFailure(executionId, error);
      }
    };
  } catch (error) {
    reportWorkActivityStorageFailure(executionId, error);
    return null;
  }
}

/**
 * 明示再起動の準備と現在の所有者を表す。
 *
 * @responsibility Docker Restart PreparationのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape DockerRestartPreparationが表すProperty、識別子およびRelationを型として固定する。
 * @invariant DockerRestartPreparationで宣言した値と責務の対応を維持する。
 * @boundary N/A: DockerRestartPreparationの宣言は外部境界を開かない。
 * @security DockerRestartPreparationはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility DockerRestartPreparationの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type RecoveryRepository = NonNullable<
  ReturnType<typeof borrowCoordinatorRecoveryRepository>
>;

type DockerRestartScope = Extract<
  ReturnType<typeof inspectWorkDockerRestartScope>,
  { status: "observed" }
>;

type DockerRestartPreparation = Readonly<{
  kind: "restart";
  repository: RecoveryRepository & { operationId: string };
  rootCapability: unknown;
  recoveryId: string;
  requestId: string;
  scopeSha256: string;
  recoveryIds: readonly string[];
  locks: readonly Readonly<{
    assertLive: () => boolean;
    release: () => boolean;
  }>[];
}> & {
  closed: boolean;
  persistenceFailed: boolean;
  cleanupUnknown: boolean;
  releaseAttempted: boolean;
  releaseConfirmed: boolean;
  finalizationAttempted: boolean;
  scope: DockerRestartScope;
  checkpoint: RestartCheckpoint | null;
};

const dockerRecoveryPreparations =
  createCapabilityKind<DockerRestartPreparation>();

/**
 * 現在保存値をAttempt回収の技術入力へ投影する。
 * @responsibility Domainの意味検査と用途結合だけを所有する。
 * @trace ARCH-000008
 * @input operation: 復号・現在Owner確認済みの操作。directory: 用途限定借用所在。
 * @returns 保存Schemaを含まないExecutor入力。
 * @effect N/A: 同期投影だけ。
 * @failure 五用途欠測は停止。
 * @invariant Docker期待値や回収順序を上位で構築しない。
 */
export function projectResourceTarget(
  operation: ExecutionOperationRecord,
  directory: string | null,
): ResourceTarget<"snapshot"> {
  const book = operation.resources;
  if (!book || !directory) throw Error("docker_task_recovery_resource_missing");
  return Object.freeze({
    managementDirectory: directory,
    ...book.cleanup,
    resources: Object.freeze({
      resources: Object.freeze(
        book.snapshot.resources.map((resource) => {
          const checkpoint = book.checkpoints.find(
            (item) => item.key === resource.key,
          );
          if (!checkpoint) throw Error("docker_task_recovery_resource_missing");
          return Object.freeze({
            ...resource,
            request:
              checkpoint.submission !== "intent_saved"
                ? ("not_issued" as const)
                : resource.identity.dockerId === null
                  ? ("unknown" as const)
                  : ("issued" as const),
          });
        }),
      ),
    }),
    previouslyAbsent: Object.freeze(
      book.checkpoints
        .filter(
          (item) =>
            item.observation === "absent" && item.receiptSource !== null,
        )
        .map((item) => item.key),
    ),
  });
}

/** 四観測を同じ認証資源に限定する。設定の回収が確認できなければ値を渡さない。 @trace ARCH-000008 */
export function inspectDockerRecoveryAuthentication(
  operation: ExecutionOperationRecord,
  directory: string | null,
  signal?: AbortSignal,
  isCurrent?: () => boolean,
) {
  const full = projectResourceTarget(operation, directory);
  const inspection = inspectResources(
    {
      ...full,
      resources: {
        resources: full.resources.resources.filter(
          (resource) => resource.key === "create_subscription_auth_probe",
        ),
      },
      cleanupOrder: ["create_subscription_auth_probe"],
      previouslyAbsent: [],
    },
    getIsolationSettings(),
    {
      stopOnUnknownAbsence: true,
      ...(signal && { signal }),
      ...(isCurrent && { isCurrent }),
    },
  );
  const authentication = inspection.resources.find(
    (resource) => resource.key === "create_subscription_auth_probe",
  );
  return {
    configCleanupConfirmed: inspection.configCleanupConfirmed,
    observations:
      inspection.status === "completed" &&
      authentication?.absenceObservations.length === 2 &&
      authentication.absenceObservations.every((value) => value === "absent")
        ? authentication.absenceObservations.map((_value, index) => ({
            round: index + 1,
            name: "absent",
            name_label: "absent",
          }))
        : null,
  };
}

/** 分割記録の回復Ownerを既存Executorの処置と終了確認に接続する。 @trace ARCH-000008 */
export const workDockerResourceRecoveryDriver: WorkDockerResourceRecoveryDriver =
  {
    async cleanup({
      operation,
      directory,
      signal,
      isCurrent,
      identified,
      closed,
    }) {
      const notStarted = {
        processTerminated: true,
        configCleanupConfirmed: true,
        confirmed: false,
        observationsConfirmed: false,
      };
      let execution: IsolationExecution;
      try {
        if (!isCurrent()) return notStarted;
        execution = cleanupResources(
          projectResourceTarget(operation, directory),
          getIsolationSettings(),
          {
            isCleanupCurrent: isCurrent,
            onResourceIdentified: identified,
            onResourcesClosed: closed,
          },
        );
      } catch {
        // 同期の準備拒否。Executorは返したSessionの中でのみ子Processを発行する。
        return notStarted;
      }
      let cancelIssued = false;
      const abort = () => {
        if (cancelIssued) return;
        cancelIssued = true;
        void execution.cancel().catch(() => {});
      };
      signal.addEventListener("abort", abort, { once: true });
      try {
        if (signal.aborted) abort();
        const result = await execution.completion;
        const observationsConfirmed =
          result.processTerminationConfirmed &&
          result.cleanup.configCleanupConfirmed &&
          result.notificationDeliveryConfirmed === true &&
          result.callbackRegistrationReleased &&
          !result.failure &&
          !result.cancellationRequested &&
          !signal.aborted &&
          isCurrent();
        return {
          processTerminated: result.processTerminationConfirmed,
          configCleanupConfirmed: result.cleanup.configCleanupConfirmed,
          observationsConfirmed,
          confirmed: observationsConfirmed && result.cleanup.confirmed,
        };
      } finally {
        signal.removeEventListener("abort", abort);
      }
    },
    inspectAuthentication(operation, directory, signal, isCurrent) {
      return inspectDockerRecoveryAuthentication(
        operation,
        directory,
        signal,
        isCurrent,
      );
    },
    inspectClosed(operation, directory, signal, isCurrent) {
      const target = projectResourceTarget(operation, directory);
      const released = inspectResources(target, getIsolationSettings(), {
        signal,
        stopOnUnknownAbsence: true,
        ...(isCurrent && { isCurrent }),
      });
      const expected = target.resources.resources;
      const confirmed =
        released.status === "completed" &&
        released.resources.length === expected.length &&
        expected.every((row) => {
          const actual = released.resources.find(
            (item) => item.key === row.key,
          );
          return (
            !!actual &&
            actual.dockerId === row.identity.dockerId &&
            (row.request === "not_issued"
              ? actual.observation === "not_requested"
              : actual.observation === "absent" &&
                (row.identity.dockerId !== null ||
                  (actual.absenceObservations.length === 2 &&
                    actual.absenceObservations.every(
                      (value) => value === "absent",
                    ))))
          );
        });
      return {
        configCleanupConfirmed: released.configCleanupConfirmed,
        confirmed,
      };
    },
  };

/**
 * Docker再起動境界で使用する文字列集合を決定順へ正規化する。
 *
 * @responsibility Recovery一覧と論理Home一覧を重複のない決定順へ正規化する。
 * @trace ARCH-000008
 * @input values: readonly string[]
 * @returns 重複を除き昇順に整列した文字列配列を返す。
 * @precondition valuesは観測済みの文字列配列である。
 * @postcondition 入力順に依存せず、同じ集合から同じ配列を返す。
 * @effect N/A: 入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: 文字列配列以外の入力は型境界で拒否される。
 * @invariant 入力配列を変更せず、値の追加または推測を行わない。
 * @boundary N/A: Process内の同一Subsystemで完結する。
 * @security Recovery Identityを新設、短縮または外部公開しない。
 * @concurrency N/A: 共有非同期状態を持たない同期処理である。
 */
function normalizeDockerRestartScope(values: readonly string[]) {
  return Object.freeze([...new Set(values)].sort());
}

/**
 * 現在のRepository・exact操作・全Scopeを既存排他へ結合する。
 * @responsibility 不透明な準備Mapだけへ現在書込みOwnerを保持する。
 * @trace ARCH-000008
 * @input token: exact回復参照、rootCapability: 検証済みRepository Root。
 * @returns 固定要求IDと不透明な準備、または一次／解放失敗の分離結果。
 * @precondition 現在Repositoryと既存準備Ownerだけを使用する。
 * @postcondition 不明を成功・未発行・新しい処置許可へ変換しない。
 * @effect 対象のHost／Home排他の取得と現在状態の読取り。Docker要求なし。
 * @failure 不一致・観測不能・失効では固定拒否する。
 * @invariant 旧AppData・署名・phase記録へfallbackしない。
 * @boundary Repository現在状態と取得済みHost／Home排他。
 * @security 保存値だけから処置Authorityを生成しない。
 * @concurrency 短期状態排他と保持中の実行排他を分ける。
 */
export function prepareDockerRestart(
  token: unknown,
  rootCapability: unknown,
  confirmedDirectory?: string,
  signal?: AbortSignal,
) {
  const parsed = parseDockerTaskRecoveryId(token);
  const locks: Array<
    Readonly<{ assertLive: () => boolean; release: () => boolean }>
  > = [];
  let observationCleanupConfirmed = true;
  try {
    if (!parsed) throw new Error("docker_restart_id_invalid");
    const repository = borrowCoordinatorRecoveryRepository(
      rootCapability,
      confirmedDirectory,
    );
    if (!repository) throw Error("docker_restart_root_unverified");
    const storage = recoveryStorageInput(repository);
    const layout = observeWorkMaintenanceStorage(storage);
    const ownerCurrent = () => repository.revalidate() && !signal?.aborted;
    const acquire = (identities: readonly { host: string; home: string }[]) => {
      for (const host of [...new Set(identities.map((i) => i.host))].sort()) {
        if (!ownerCurrent()) throw Error("docker_restart_boundary_changed");
        const acquired = acquireHostOperationLock(
          repository.root,
          host,
          repository.repositoryRoot,
        );
        if (acquired.status !== "acquired") {
          observationCleanupConfirmed &&= acquired.cleanupConfirmed;
          if (!acquired.descriptorClosed)
            poisonExecutionProcessAfterCleanupUnknown();
          throw Error("docker_restart_host_active_or_unknown");
        }
        locks.push(acquired.lock);
      }
      for (const home of normalizeDockerRestartScope(
        identities.map((identity) => identity.home),
      )) {
        if (!ownerCurrent()) throw Error("docker_restart_boundary_changed");
        const lock = acquireProviderHomeLock(
          home,
          providerHomesDirectoryCandidate(),
        );
        if (lock.status !== "acquired") {
          observationCleanupConfirmed &&= lock.cleanupConfirmed;
          if (!lock.descriptorClosed)
            poisonExecutionProcessAfterCleanupUnknown();
          throw Error(
            lock.reason === "lock_initialization_failed"
              ? "docker_restart_home_lock_initialization_failed"
              : "docker_restart_home_active_or_unknown",
          );
        }
        locks.push(lock.lock);
      }
    };
    const prepare = (
      operationId: string,
      requestId: string,
      scopeSha256: string,
      recoveryIds: readonly string[],
      scope: DockerRestartScope,
      checkpoint: RestartCheckpoint | null,
    ) => {
      const capability = Object.freeze({});
      dockerRecoveryPreparations.issue(capability, {
        kind: "restart",
        repository: Object.freeze(
          Object.defineProperty(
            {
              ...repository,
              operationId,
            },
            "root",
            { value: repository.root },
          ),
        ),
        rootCapability,
        recoveryId: parsed.token,
        requestId,
        scopeSha256,
        recoveryIds,
        locks: Object.freeze(locks),
        scope,
        checkpoint,
        closed: false,
        persistenceFailed: false,
        cleanupUnknown: false,
        releaseAttempted: false,
        releaseConfirmed: false,
        finalizationAttempted: false,
      });
      return Object.freeze({
        status: "prepared" as const,
        capability,
        recoveryId: parsed.token,
        requestId,
        scopeSha256,
        alreadyRequested:
          checkpoint !== null &&
          (checkpoint.request !== "not_issued" || checkpoint.result !== null),
        checkpointInitialized: checkpoint !== null,
        primaryFailure: null,
        cleanupFailure: null,
        cleanupConfirmed: false,
      });
    };
    if (layout === "work") {
      const observed = inspectWorkDockerRestartScope(
        storage,
        parsed.token,
        "prepare",
      );
      if (observed.status === "recovery_required") {
        const resumed = resumeWorkDockerRestartCheckpoint(
          storage,
          parsed.token,
          ownerCurrent,
        );
        if (resumed.status === "unconfirmed") {
          observationCleanupConfirmed =
            resumed.reason === "publication_unconfirmed" &&
            repository.revalidate();
        }
        if (!repository.revalidate())
          throw Error("docker_restart_record_unconfirmed");
        throw Error(
          resumed.status === "saved" || resumed.status === "admission_released"
            ? "docker_restart_record_recovered"
            : "docker_restart_record_unconfirmed",
        );
      }
      if (observed.status === "unconfirmed") {
        observationCleanupConfirmed = false;
        throw Error("docker_restart_record_unconfirmed");
      }
      if (observed.status !== "observed")
        throw Error(
          observed.reason === "scope_conflict"
            ? "docker_restart_scope_conflict"
            : "docker_restart_boundary_changed",
        );
      acquire(observed.members);
      const current = inspectWorkDockerRestartScope(storage, parsed.token);
      if (current.status === "unconfirmed") {
        observationCleanupConfirmed = false;
      }
      if (
        current.status !== "observed" ||
        current.requestId !== observed.requestId ||
        !isDeepStrictEqual(current.members, observed.members) ||
        !ownerCurrent() ||
        !locks.every((lock) => lock.assertLive())
      )
        throw Error("docker_restart_boundary_changed");
      const target = current.members.find(
        ({ recoveryId }) => recoveryId === parsed.token,
      );
      if (!target) throw Error("docker_restart_scope_conflict");
      return prepare(
        target.host,
        current.requestId,
        current.scopeSha256,
        normalizeDockerRestartScope(
          current.members.map(({ recoveryId }) => recoveryId),
        ),
        current,
        current.checkpoint,
      );
    }
    throw Error("docker_restart_root_unverified");
  } catch (error) {
    const fixed = new Set([
      "docker_restart_home_lock_initialization_failed",
      "docker_restart_host_lock_initialization_failed",
      "docker_restart_id_invalid",
      "docker_restart_root_unverified",
      "docker_restart_scope_conflict",
      "docker_restart_host_active_or_unknown",
      "docker_restart_home_active_or_unknown",
      "docker_restart_boundary_changed",
      "docker_restart_record_recovered",
      "docker_restart_record_unconfirmed",
    ]);
    const primaryFailure =
      error instanceof Error && fixed.has(error.message)
        ? error.message
        : "docker_restart_preparation_unconfirmed";
    let cleanupConfirmed = observationCleanupConfirmed;
    for (const lock of [...locks].reverse()) {
      try {
        if (!lock.release()) cleanupConfirmed = false;
      } catch {
        cleanupConfirmed = false;
      }
    }
    return Object.freeze({
      status: "blocked" as const,
      reason: cleanupConfirmed
        ? primaryFailure
        : "docker_restart_cleanup_unconfirmed",
      primaryFailure,
      cleanupFailure: cleanupConfirmed
        ? null
        : ("docker_restart_cleanup_unconfirmed" as const),
      cleanupConfirmed,
      recoveryId: parsed?.token ?? null,
    });
  }
}

/**
 * 取得済み準備Ownerの排他と現在本文を再確認する。
 * @responsibility 保存値の相関だけで実行許可を推定しない。
 * @trace ARCH-000008
 * @input capability: 既存準備Mapの不透明キー。
 * @returns 同じOwner・Scope・元版の場合だけtrue。
 * @precondition 現在Repositoryと既存準備Ownerだけを使用する。
 * @postcondition 不明を成功・未発行・新しい処置許可へ変換しない。
 * @effect 現在状態Readerと既存排他の観測。
 * @failure 不一致・観測不能・失効では固定拒否する。
 * @invariant 旧AppData・署名・phase記録へfallbackしない。
 * @boundary Repository現在状態と取得済みHost／Home排他。
 * @security 保存値だけから処置Authorityを生成しない。
 * @concurrency 短期状態排他と保持中の実行排他を分ける。
 */
export function verifyDockerRestartPreparation(capability: unknown): boolean {
  if (!capability || typeof capability !== "object") return false;
  const record = dockerRecoveryPreparations.read(capability);
  if (record?.kind !== "restart" || record.closed || record.persistenceFailed)
    return false;
  try {
    if (
      !record.locks.every((lock) => lock.assertLive()) ||
      !record.repository.revalidate()
    )
      return false;
    const current = inspectWorkDockerRestartScope(
      recoveryStorageInput(record.repository),
      record.recoveryId,
    );
    if (current.status === "unconfirmed") {
      record.cleanupUnknown = true;
      record.persistenceFailed = true;
    }
    return (
      current.status === "observed" &&
      current.requestId === record.requestId &&
      isDeepStrictEqual(current.members, record.scope.members) &&
      record.locks.every((lock) => lock.assertLive()) &&
      record.repository.revalidate()
    );
  } catch {
    return false;
  }
}

/**
 * 同じ準備Ownerの一要求checkpointを現在状態へ保存する。
 * @responsibility 元版競合と保存不明後の追加要求を止める。
 * @trace ARCH-000008
 * @input capability: 準備Mapキー、checkpoint: 同要求の次値。
 * @returns 保存・読戻し・更新排他解放を確認した場合だけtrue。
 * @precondition 現在Repositoryと既存準備Ownerだけを使用する。
 * @postcondition 不明を成功・未発行・新しい処置許可へ変換しない。
 * @effect 対象再起動欄だけの既存Writer更新。
 * @failure 不一致・観測不能・失効では固定拒否する。
 * @invariant 旧AppData・署名・phase記録へfallbackしない。
 * @boundary Repository現在状態と取得済みHost／Home排他。
 * @security 保存値だけから処置Authorityを生成しない。
 * @concurrency 短期状態排他と保持中の実行排他を分ける。
 */
export function persistDockerRestartCheckpoint(
  capability: unknown,
  checkpoint: RestartCheckpoint,
): boolean {
  if (!capability || typeof capability !== "object") return false;
  const record = dockerRecoveryPreparations.read(capability as object);
  if (
    record?.kind !== "restart" ||
    record.closed ||
    record.persistenceFailed ||
    checkpoint.requestId !== record.requestId ||
    checkpoint.scopeSha256 !== record.scopeSha256
  )
    return false;
  record.persistenceFailed = true;
  try {
    const assertOwner = () =>
      !record.closed &&
      record.locks.every((lock) => lock.assertLive()) &&
      record.repository.revalidate();
    const storage = recoveryStorageInput(record.repository);
    const saved = saveWorkDockerRestartCheckpoint(
      storage,
      record.recoveryId,
      record.scope,
      checkpoint,
      assertOwner,
    );
    if (
      saved.status === "unconfirmed" &&
      (saved.reason !== "publication_unconfirmed" ||
        !record.repository.revalidate())
    )
      record.cleanupUnknown = true;
    if (saved.status !== "saved" || !saved.scope || !assertOwner())
      return false;
    record.scope = saved.scope;
    record.checkpoint = saved.checkpoint;
    record.persistenceFailed = false;
    return true;
  } catch {
    return false;
  }
}

/**
 * 既存準備Ownerを閉じて全排他を逆順に解放する。
 * @responsibility 一つの解放失敗でも後続解放を省略しない。
 * @trace ARCH-000008
 * @input capability: 準備Mapキー。
 * @returns 全解放が確認できた場合だけtrue。
 * @precondition 現在Repositoryと既存準備Ownerだけを使用する。
 * @postcondition 不明を成功・未発行・新しい処置許可へ変換しない。
 * @effect 取得済み排他の解放だけ。Docker要求なし。
 * @failure 不一致・観測不能・失効では固定拒否する。
 * @invariant 旧AppData・署名・phase記録へfallbackしない。
 * @boundary Repository現在状態と取得済みHost／Home排他。
 * @security 保存値だけから処置Authorityを生成しない。
 * @concurrency 短期状態排他と保持中の実行排他を分ける。
 */
export function releaseDockerRestartPreparation(capability: unknown): boolean {
  if (!capability || typeof capability !== "object") return false;
  const record = dockerRecoveryPreparations.read(capability);
  if (record?.kind !== "restart" || record.closed) return false;
  record.closed = true;
  record.releaseAttempted = true;
  let confirmed = !record.cleanupUnknown;
  for (const lock of [...record.locks].reverse()) {
    try {
      if (!lock.release()) confirmed = false;
    } catch {
      confirmed = false;
    }
  }
  record.releaseConfirmed = confirmed;
  return confirmed;
}

/**
 * 外側排他の解放結果を同じ要求の終端値へ一度だけ確定する。
 * @responsibility 下位技術結果と全Scope解放を、元Ownerのexact要求へ耐久反映する。
 * @trace ARCH-000008
 * @input capability: 元準備Mapキー、result: 同要求のDI返却結果。
 * @returns 終端保存確認と再起動資源Scopeのcleanup確認を別に返す。
 * @precondition 全Scopeの逆順解放を試行済み。同じMap以外からWriterを発行しない。
 * @postcondition 保存拒否・不明でもNative要求・終端保存を再発行しない。
 * @effect 固定現在状態の対象要求だけの既存Writer更新。Docker処置なし。
 * @failure 別要求、元版競合、再使用、解放不明と保存不明を完成へ畳まない。
 * @invariant 一次結果と過去unknownを消さず、短期Writer排他を再起動cleanupへ循環参入させない。
 * @boundary 解放済み元準備Ownerと同じRepositoryの終端保存。
 * @security closed Ownerは新処置・別対象更新のAuthorityを復活させない。
 * @concurrency 試行前に一回性を固定し、Writer内ではRoot実体だけを再確認する。
 */
export function finalizeDockerRestartPreparation(
  capability: unknown,
  result: DockerEnvironmentResult<"restart">,
) {
  const refused = Object.freeze({
    status: "blocked" as const,
    snapshotConfirmed: false,
    lockReleased: true,
    cleanupConfirmed: false,
  });
  if (!capability || typeof capability !== "object") return refused;
  const record = dockerRecoveryPreparations.read(capability);
  if (
    record?.kind !== "restart" ||
    !record.closed ||
    !record.releaseAttempted ||
    record.finalizationAttempted ||
    result.requestId !== record.requestId
  )
    return refused;
  record.finalizationAttempted = true;
  const cleanupConfirmed = result.cleanupConfirmed && record.releaseConfirmed;
  if (record.checkpoint === null)
    return Object.freeze({ ...refused, cleanupConfirmed });
  if (record.persistenceFailed)
    return Object.freeze({ ...refused, cleanupConfirmed });
  const completed =
    result.status === "completed" &&
    result.restartCompleted &&
    result.delivery !== "unknown" &&
    result.primaryFailure === null &&
    cleanupConfirmed;
  const checkpoint: RestartCheckpoint = Object.freeze({
    ...record.checkpoint,
    cleanup:
      record.checkpoint.request === "not_issued"
        ? "not_required"
        : cleanupConfirmed
          ? "confirmed"
          : "unknown",
    result: Object.freeze({
      status: completed ? ("completed" as const) : ("blocked" as const),
      request: result.request,
      effectOutcomeUnknown: result.effectOutcomeUnknown,
      reason: !cleanupConfirmed
        ? "docker_restart_cleanup_unconfirmed"
        : result.delivery === "unknown"
          ? "docker_restart_record_unconfirmed"
          : result.reason,
    }),
  });
  let writing = true;
  try {
    const assertOwner = () =>
      writing &&
      dockerRecoveryPreparations.read(capability) === record &&
      record.closed &&
      record.releaseAttempted &&
      record.finalizationAttempted &&
      record.repository.revalidate();
    const storage = recoveryStorageInput(record.repository);
    const saved = saveWorkDockerRestartCheckpoint(
      storage,
      record.recoveryId,
      record.scope,
      checkpoint,
      assertOwner,
    );
    if (saved.status === "saved")
      return Object.freeze({
        status: "completed" as const,
        snapshotConfirmed: true,
        lockReleased: true,
        cleanupConfirmed,
      });
    const locksConfirmed =
      saved.status !== "unconfirmed" ||
      (saved.reason === "publication_unconfirmed" &&
        record.repository.revalidate());
    return Object.freeze({
      ...refused,
      lockReleased: locksConfirmed,
      cleanupConfirmed: cleanupConfirmed && locksConfirmed,
    });
  } catch {
    return Object.freeze({ ...refused, cleanupConfirmed });
  } finally {
    writing = false;
  }
}

/**
 * exact回復対象の一要求だけを下位の公開固定操作へ渡す。
 * @responsibility 要求前の保存と受付・終端保存を、同じ準備Ownerへ結合する。
 * @trace ARCH-000008
 * @input recoveryId: exact参照、signal: 取消、rootCapability: 検証済み現在Repository。
 * @returns 再起動技術結果、保存・配送と外側排他解放の個別評価。
 * @precondition 呼出し元は人間が承認した同じ回復対象とRepositoryを固定する。
 * @postcondition 元Taskの再実行・復旧完了を主張しない。
 * @effect 現在状態保存とDI固定再起動への一回委譲、取得済み排他の解放。
 * @failure 一次失敗・保存不明・下位cleanupと外側排他解放を区別する。
 * @invariant 過去unknownを未発行へ戻さず、旧phase・署名chainから再発行しない。
 * @boundary 現在許可・保存OwnerとDI公開操作。
 * @security 生Session・Machine・argv・OS指定・保存Pathを下位へ渡さない。
 * @concurrency 同期の保存確認と通知だけを渡し、下位終端後に外側排他を解放する。
 */
export async function executeDockerRestartForRecovery(
  recoveryId: unknown,
  signal: AbortSignal,
  rootCapability: unknown,
  confirmedDirectory?: string,
) {
  if (signal.aborted)
    return Object.freeze({
      status: "blocked" as const,
      reason: "docker_restart_cancelled",
      primaryFailure: "docker_restart_cancelled",
      stopFailure: null,
      startFailure: null,
      cleanupFailure: null,
      cleanupConfirmed: true,
      restartCompleted: false,
      taskRecoveryCompleted: false,
    });
  const preparation = prepareDockerRestart(
    recoveryId,
    rootCapability,
    confirmedDirectory,
    signal,
  );
  if (preparation.status !== "prepared") {
    return Object.freeze({
      ...preparation,
      stopFailure: null,
      startFailure: null,
      restartCompleted: false,
      taskRecoveryCompleted: false,
    });
  }
  const context = preparation.capability;
  let lockCleanupConfirmed = false;
  let result: DockerEnvironmentResult<"restart"> | null = null;
  let failure: string | null = null;
  let checkpointInitialized = preparation.checkpointInitialized;
  let checkpoint: RestartCheckpoint = Object.freeze({
    requestId: preparation.requestId,
    scopeSha256: preparation.scopeSha256,
    request: "not_issued",
    cleanup: "not_required",
    result: null,
  });
  /**
   * 同じOwnerから同じ一要求の次値だけを保存する。
   * @responsibility 保存不明後の追加Effectと別要求への書換えを拒否する。
   * @trace ARCH-000008
   * @input value: 同要求の固定checkpoint。
   * @returns 保存・読戻し・排他解放の全確認だけtrue。
   * @precondition 同期callback内の同じ準備Ownerを使用する。
   * @postcondition 成功した元値だけを操作内へ保持する。
   * @effect 現在状態の対象再起動欄だけ。
   * @failure false・throw・Owner失効は固定保存不明。
   * @invariant 下位not_issuedから耐久unknownを巻き戻さない。
   * @boundary 下位通知と上位の現在保存。
   * @security 任意本文・Path・新Authorityを受け取らない。
   * @concurrency callback内で同期確定し、保存Lockを解放して戻る。
   */
  const save = (value: RestartCheckpoint) => {
    if (failure !== null || !persistDockerRestartCheckpoint(context, value)) {
      failure = "docker_restart_record_unconfirmed";
      return false;
    }
    checkpoint = value;
    checkpointInitialized = true;
    return true;
  };
  try {
    if (preparation.alreadyRequested) {
      failure = "docker_restart_existing_attempt_requires_recovery";
    } else {
      result = await restartDockerEnvironment(
        {
          mode: "restart",
          input: {
            requestId: preparation.requestId,
            signal,
            verifyBoundary: () =>
              failure === null && verifyDockerRestartPreparation(context),
            onRequesting: () => {
              if (!preparation.checkpointInitialized && !save(checkpoint))
                throw new Error("docker_restart_record_unconfirmed");
              if (
                !save(
                  Object.freeze({
                    ...checkpoint,
                    request: "unknown",
                    cleanup: "pending",
                  }),
                )
              )
                throw new Error("docker_restart_record_unconfirmed");
            },
            onEvent: (event: DockerEnvironmentRestartEvent) => {
              if (event.event === "settled" && !checkpointInitialized) return;
              const saved =
                event.event === "request_accepted"
                  ? save(
                      Object.freeze({
                        ...checkpoint,
                        request: "issued",
                        cleanup: "pending",
                      }),
                    )
                  : save(
                      Object.freeze({
                        ...checkpoint,
                        request:
                          event.observation.request === "not_issued"
                            ? checkpoint.request
                            : event.observation.request,
                        cleanup:
                          checkpoint.request === "not_issued"
                            ? "not_required"
                            : "pending",
                        result: null,
                      }),
                    );
              if (!saved) throw new Error("docker_restart_record_unconfirmed");
            },
          },
        },
        getIsolationSettings(),
      );
    }
  } catch {
    failure ??= "docker_restart_execution_unconfirmed";
  } finally {
    try {
      lockCleanupConfirmed = releaseDockerRestartPreparation(context);
    } catch {
      lockCleanupConfirmed = false;
    }
  }
  const finalized =
    result && checkpointInitialized
      ? finalizeDockerRestartPreparation(context, result)
      : null;
  if (
    finalized &&
    (finalized.status !== "completed" ||
      !finalized.snapshotConfirmed ||
      !finalized.lockReleased)
  )
    failure ??= "docker_restart_record_unconfirmed";
  const cleanupConfirmed =
    (result?.cleanupConfirmed ?? true) &&
    lockCleanupConfirmed &&
    (finalized?.lockReleased ?? true);
  const primaryFailure = result?.primaryFailure ?? failure;
  const cleanupFailure = cleanupConfirmed
    ? null
    : ("docker_restart_cleanup_unconfirmed" as const);
  const completed =
    result?.status === "completed" &&
    result.restartCompleted &&
    result.primaryFailure === null &&
    result.delivery !== "unknown" &&
    failure === null &&
    cleanupConfirmed;
  const record = dockerRecoveryPreparations.read(context);
  if (record?.kind === "restart" && !record.repository.revalidate()) {
    return Object.freeze({
      status: "blocked" as const,
      reason: "docker_restart_record_unconfirmed",
      primaryFailure: "docker_restart_record_unconfirmed",
      cleanupConfirmed: false,
      restartCompleted: false,
      taskRecoveryCompleted: false,
      recoveryRequired: true,
      recoveryId: preparation.recoveryId,
    });
  }
  return Object.freeze({
    ...(result ?? {}),
    status: completed ? ("completed" as const) : ("blocked" as const),
    reason:
      cleanupFailure ??
      failure ??
      result?.reason ??
      "docker_restart_execution_unconfirmed",
    primaryFailure,
    stopFailure: result?.stopFailure ?? null,
    startFailure: result?.startFailure ?? null,
    cleanupFailure,
    cleanupConfirmed,
    restartCompleted: completed,
    taskRecoveryCompleted: false,
    recoveryRequired: !completed,
    recoveryId: preparation.recoveryId,
  });
}

/** 分割保存の準備状態だけを診断する。受付、初期化、Docker資源の照会は行わない。 @trace ARCH-000008 */
export function inspectWorkStorageAdmission(
  repository: ReturnType<typeof borrowCoordinatorRecoveryRepository>,
): WorkStorageAdmission {
  try {
    if (repository) {
      const layout = observeWorkMaintenanceStorage({
        ...recoveryStorageInput(repository),
        revalidate: () =>
          repository.revalidate() &&
          resolveVerifiedRepositoryRoot(repository.root) ===
            repository.repositoryRoot,
      });
      if (layout === "work" || layout === "empty")
        return Object.freeze({
          status: "available" as const,
          reason: "coordinator_current_admission_available" as const,
          lockReleased: true as const,
        });
    }
  } catch {
    // 観測不能は現行形式の準備済み／真正な初回候補とは扱わない。
  }
  return Object.freeze({
    status: "blocked" as const,
    reason: "coordinator_current_admission_unconfirmed" as const,
    // この診断ではロックを取得しない。他の操作のロックが無いという意味ではない。
    lockReleased: true as const,
  });
}

/** 診断が説明する提供元の方針。実行受付の権限を発行しない。 */
export type ProviderLifecycleObservation = Readonly<{
  contract: "crdd-coordinator/provider-lifecycle";
  contractRevision: 8;
  implementationState: "repository_owned_docker_fake_observation";
  providers: readonly ["codex", "claude"];
  modes: readonly ["login", "run"];
  authPolicies: Readonly<{
    codex: Readonly<{
      provider: "codex";
      loginPolicy: "existing_chatgpt_plan_subscription_oauth";
      accountCardinality: 1;
      billingMode: "subscription_only";
      usageSource: "selected_chatgpt_plan_included_usage";
      automaticPlanSwitchAllowed: false;
      exactCliVersionRequired: true;
      exactCliVersionConfigured: false;
      quotaProbe: "not_implemented";
      billingProbe: "not_implemented";
      dedicatedHomeScope: "local_os_user_and_provider";
      paidApiProfileSelected: false;
    }>;
    claude: Readonly<{
      provider: "claude";
      loginPolicy: "existing_subscription_oauth";
      accountCardinality: 1;
      billingMode: "subscription_only";
      usageSource: "selected_subscription_included_usage";
      selectedAccountOfferingObserved: false;
      authenticatedServiceTermsIdentity: "unresolved";
      automatedSubscriptionUsePermission: "unresolved";
      humanAccountAuthorityConfirmed: false;
      accountAuthorityBinding: "not_implemented";
      automaticPlanSwitchAllowed: false;
      exactCliVersionRequired: true;
      exactCliVersionConfigured: false;
      quotaProbe: "not_implemented";
      billingProbe: "not_implemented";
      dedicatedHomeScope: "local_os_user_and_provider";
      paidApiProfileSelected: false;
    }>;
  }>;
  authenticationPolicyState: "approved_policy_only";
  dedicatedProviderHome: Readonly<{
    contract: "crdd-coordinator/provider-home";
    contractRevision: 8;
    platform: "windows_local_user_target_only";
    providers: readonly ["codex", "claude"];
    requiredEffectRootSource: "upper_configured_provider_home_parent";
    rootSegments: readonly string[];
    providerDirectoryNames: Readonly<{ codex: "codex"; claude: "claude" }>;
    scope: "canonical_provider_home_resource";
    persistentAcrossOperations: true;
    sharedAcrossRepositoriesForSameHome: true;
    hostDefaultHomeImportAllowed: false;
    hostCredentialImportAllowed: false;
    operationTemporaryHomeImportAllowed: false;
    otherProviderHomeSharingAllowed: false;
    operationCleanupOwned: false;
    symbolicLinkOrNoncanonicalPathAllowed: false;
    stableRootIdentityRequired: true;
    selectedLocalUserBindingRequired: false;
    ownerAndDaclVerificationRequired: false;
    osPermissions: "operator_precondition";
    providerRefreshWriteTarget: "provider_specific_home_only";
    tokenSessionOrPathReported: false;
    bootstrapEntry: "explicit_login_only_target";
    protectionEffect: "not_implemented";
    protectionObservation: "node_physical_directory_observation_no_acl_verification";
    selectedLocalUserBinder: "not_performed";
    windowsAdapter: Readonly<{
      contract: "crdd-coordinator/provider-home-windows-adapter";
      contractRevision: 10;
      platform: "windows";
      providers: readonly string[];
      locationSource: "upper_configuration";
      observation: "node_lstat_realpath_and_physical_identity_twice";
      nativePolicyVerification: false;
      osPrincipalVerification: false;
      credentialContentRead: false;
      filesystemEffectIssued: false;
      networkEffectIssued: false;
      processEffectIssued: false;
      runtimeAuthorityIssued: false;
      operationCapabilityIssued: false;
    }>;
    authSessionProbe: "not_implemented";
    logoutRevocationAndDeletion: "not_implemented_separate_bootstrap_lifecycle";
    callerPathConfersAuthority: false;
    filesystemEffectIssued: false;
    runtimeAuthorityIssued: false;
    operationCapabilityIssued: false;
  }>;
  limits: null;
  fixedDigestImageRequired: true;
  fixedDigestImageConfigured: false;
  providerAutoUpdateAllowed: false;
  providerSessionResumeAllowed: false;
  telemetryDecision: "not_implemented";
  realProviderSpawn: "blocked_before_spawn";
  realProviderEgress: "not_implemented";
  apiKeyAllowed: false;
  additionalCreditPurchaseAllowed: false;
  billingPolicy: Readonly<{
    contract: "crdd-coordinator/provider-billing-policy";
    contractRevision: 1;
    defaultProfile: "subscription_only";
    defaultPaidApiDisposition: "prohibited_and_unsupported";
    paidApiCapability: "not_implemented_separate_opt_in_profile";
    apiKeyConfigurationSurface: "not_implemented";
    implicitFallbackAllowed: false;
    quotaExhaustionFallbackAllowed: false;
    additionalCreditPurchaseAllowed: false;
    automaticPlanSwitchAllowed: false;
    subscriptionCredentialReuseForPaidApiAllowed: false;
    userConfigurationRequired: true;
    userConfigurationEffect: "enables_separate_paid_api_policy_evaluation_only";
    userConfigurationAloneIssuesExecutionAuthority: false;
    futurePaidApiRequirements: readonly string[];
    paidApiIsSubscriptionActivationBlocker: false;
  }>;
  rawAuthOutputRecorded: false;
  oauthTokenReadByRuntime: false;
  syntheticFakeObservationState: "retired";
  dynamicFakeProviderObservation: Readonly<{
    implementationState: "implemented_for_doctor_isolation_success_probe";
    provenance: "repository_owned_docker_fake_provider";
    normalExecution: "implemented_candidate";
    exactResultNormalization: "implemented_candidate";
    containerAndProcessTreeAbsence: "implemented_candidate_after_owned_cleanup";
    timeoutAndOutputLimitClassification: "implemented";
    inFlightCancellation: "not_implemented";
    actualFailureScenarioVerification: "not_verified";
    diagnosticDockerContainerEffectIssued: true;
    diagnosticFilesystemEffectIssued: true;
    providerNetworkEffectIssued: false;
    runtimeAuthorityIssued: false;
    operationCapabilityIssued: false;
    realProviderReadiness: false;
  }>;
  fakeProviderExecution: "implemented_for_doctor_isolation_success_probe";
  fakeProviderConfersRealProviderReadiness: false;
  operationCapabilityIssued: false;
}>;

/** 隔離の方針、観測した強制状態と構成を分ける。 */
export type DoctorFilesystemObservation = {
  policy: {
    coordinatorRuntime: { write: string[] };
    repositoryAdapter: { write: string[] };
    providerProcess: { write: string[]; deny: string[] };
    credentialBroker: {
      credentialStoreAccess: string;
      exposeCredentialStorePathToProvider: boolean;
    };
  } | null;
  enforcement: "blocked" | "confirmed" | "not_implemented" | "recovered";
  profile: Readonly<{
    backend: "docker_desktop_linux";
    endpoint: "local_named_pipe";
    dockerCliTrust: "fixed_path_and_operation_identity";
    imagePinnedByDigest: true;
    networkMode: "none";
    dynamicFakeProviderProcessImplemented: true;
    realProviderProcessesExecuted: false;
  }> | null;
};

/** 代役の実行と回収の観測。実提供元の利用可能性を示さない。 */
export type DoctorFakeProviderObservation =
  | Readonly<{
      status: "not_evaluated";
      reason: "dynamic_fake_provider_not_requested";
      provenance: "repository_owned_docker_fake_provider";
      fakeProviderStartAttempted: false;
      fakeProviderExecuted: false;
      resultNormalizationVerified: false;
      containerAbsenceVerified: false;
      processTreeAbsenceVerified: false;
      hostCleanupVerified: false;
      elapsedMs: null;
      stdoutBytes: 0;
      stderrBytes: 0;
      exitCode: null;
      signal: null;
      timedOut: false;
      cancellationRequested: false;
      cancellationObservation: "not_implemented";
      diagnosticDockerContainerEffectIssued: false;
      diagnosticFilesystemEffectIssued: false;
      providerNetworkEffectIssued: false;
      runtimeAuthorityIssued: false;
      operationCapabilityIssued: false;
      realProviderReadiness: false;
    }>
  | Readonly<{
      status: "blocked" | "candidate" | "not_evaluated" | "verified";
      reason: string;
      provenance:
        | "repository_owned_docker_fake_provider"
        | "untrusted_execution_fixture";
      fakeProviderStartAttempted: boolean;
      fakeProviderExecuted: boolean;
      resultNormalizationVerified: boolean;
      containerAbsenceVerified: boolean;
      processTreeAbsenceVerified: boolean;
      hostCleanupVerified: boolean;
      elapsedMs: number | null;
      stdoutBytes: number;
      stderrBytes: number;
      exitCode: number | null;
      signal: string | null;
      timedOut: boolean;
      cancellationRequested: false;
      cancellationObservation: "not_implemented";
      diagnosticDockerContainerEffectIssued: boolean;
      diagnosticFilesystemEffectIssued: boolean;
      providerNetworkEffectIssued: false;
      runtimeAuthorityIssued: false;
      operationCapabilityIssued: false;
      realProviderReadiness: false;
    }>;

/** Doctor自身が観測する結果。受付可否は含めない。 */
export type DoctorReport = {
  reportVersion: number;
  diagnosticMode: string;
  status: string;
  platform: NodeJS.Platform;
  node: { version: string; supported: boolean };
  repository: {
    gitAvailable: boolean;
    identityAvailable: boolean;
    headCommit: string | null;
    headTree: string | null;
    workingState: string;
    externalGitCliUsed: boolean;
  };
  credentials: {
    detectedNames: readonly string[];
    valuesRecorded: boolean;
    isolationEnforcement: string;
  };
  filesystem: DoctorFilesystemObservation;
  repositoryLocation: {
    status: "blocked" | "completed";
    contract: "crdd-version-control/repository-location/v1" | null;
    pathReported: boolean;
  };
  providerLifecycle: ProviderLifecycleObservation;
  fakeProviderLifecycle: DoctorFakeProviderObservation;
  egress: {
    providerAllowlist: string;
    fakeProbeNetwork: string;
    proxyTopology: Readonly<{
      imageDigest: string;
      containerPort: 8080;
      runtimePullAllowed: false;
      autoUpdateAllowed: false;
    }>;
  };
  recovery:
    | {
        required: boolean;
        recoveryId: string | null;
        reason: string;
        manualRecoveryRequired: boolean;
      }
    | {
        recoveryId?: never;
        reason?: never;
        manualRecoveryRequired?: never;
        required: boolean;
      };
  providers: Readonly<{
    codex: Readonly<{
      located: boolean;
      candidateCount: number;
      formats: readonly string[];
      reason: string | null;
    }>;
    claude: Readonly<{
      located: boolean;
      candidateCount: number;
      formats: readonly string[];
      reason: string | null;
    }>;
  }>;
  checks: DiagnosticCheck[];
  blockers: { id: string | null; reason: string }[];
};

/** 診断時点での分割保存の利用可否。短期排他の所有を示さない。 */
export type WorkStorageAdmission =
  | Readonly<{
      status: "available";
      reason: "coordinator_current_admission_available";
      lockReleased: true;
    }>
  | Readonly<{
      status: "blocked";
      reason: "coordinator_current_admission_unconfirmed";
      lockReleased: true;
    }>;

/** 公開するDocker修復の結果と、元参照・回収の確定状態。 */
export type DockerRepairResult =
  | Readonly<{
      status: "blocked";
      reason: "docker_repair_boundary_unavailable";
      recoveryId: string;
      finalCheckpointConfirmed: false;
      outcomeConfirmed: false;
      retentionConfirmed: false;
      retentionReviewAfter: null;
      completionConfirmed: false;
      operationCleanupConfirmed: false;
    }>
  | Readonly<{
      status: "blocked" | "observed";
      reason: string;
      recoveryId: string | null;
      workRecoveryId?: string;
      finalCheckpointConfirmed: boolean;
      outcomeConfirmed: boolean;
      retentionConfirmed: boolean;
      retentionReviewAfter: string | null;
      completionConfirmed: boolean;
      operationCleanupConfirmed: boolean;
    }>;

/** 公開回復結果。実資源の回収と試行結果の確定を区別する。 */
export type RecoveryResult =
  | Readonly<{
      status: "blocked";
      reason: "docker_repair_boundary_unavailable" | "docker_repair_cancelled";
      recoveryId: string;
      finalCheckpointConfirmed: false;
      outcomeConfirmed: false;
      retentionConfirmed: false;
      retentionReviewAfter: null;
      completionConfirmed: false;
      operationCleanupConfirmed: false;
    }>
  | DockerRepairResult
  | Readonly<{
      status: string;
      reason: string;
      recoveryId: string | null;
      hostCleanupCompleted: boolean;
    }>
  | {
      contract: "crdd-coordinator/work-docker-technical-recovery/v1";
      recoveryId: string;
      taskRecoveryCompleted: false;
      status: "blocked";
      reason: string;
      technicalRecoveryCompleted: boolean;
    }
  | {
      contract: "crdd-coordinator/work-docker-technical-recovery/v1";
      status: "blocked";
      reason: string;
      recoveryId: null;
      technicalRecoveryCompleted: boolean;
      taskRecoveryCompleted: boolean;
    }
  | {
      contract: "crdd-coordinator/work-docker-technical-recovery/v1";
      recoveryId: string;
      status: "recovered";
      technicalRecoveryCompleted: true;
      reason: string;
      taskRecoveryCompleted: boolean;
    }
  | {
      contract: "crdd-coordinator/work-docker-technical-recovery/v1";
      recoveryId: string;
      taskRecoveryCompleted: false;
      status: "recovered";
      reason: string;
      technicalRecoveryCompleted: true;
      taskRecoveryReason: "work_docker_terminal_unconfirmed";
      workRecoveryId: string;
    }
  | {
      contract: "crdd-coordinator/work-docker-technical-recovery/v1";
      recoveryId: string;
      taskRecoveryCompleted: false;
      status: "recovered";
      reason: string;
      technicalRecoveryCompleted: true;
      taskRecoveryReason:
        | "work_docker_dispatch_active"
        | "work_docker_stage_is_not_attempt_outcome"
        | "work_docker_task_contended"
        | "work_docker_terminal_unconfirmed";
    }
  | {
      contract: "crdd-coordinator/work-docker-task-recovery/v1";
      status: "blocked" | "recovered";
      reason: string;
      recoveryId: string;
      taskRecoveryCompleted: boolean;
      workRecoveryId?: string;
    }
  | {
      status: "recovered";
      reason: "host_cleanup_recovered";
      hostCleanupCompleted: boolean;
      contract: "crdd-coordinator/work-host-technical-recovery/v1";
      recoveryId: string;
      technicalRecoveryCompleted: boolean;
      taskRecoveryCompleted: boolean;
      taskRecoveryReason?: string;
      workRecoveryId?: string;
    }
  | ({
      readonly contract: "crdd-coordinator/work-docker-technical-recovery/v1";
      readonly recoveryId: string;
      readonly taskRecoveryCompleted: false;
    } & {
      status: "recovered";
      reason: string;
      technicalRecoveryCompleted: true;
    });

export const HEX64 = /^[a-f0-9]{64}$/u;

/**
 * docker-recovery-runtime-internalで使用するProduction Planの値契約を定義する。
 *
 * @responsibility Production PlanのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape ProductionPlanが表すProperty、識別子およびRelationを型として固定する。
 * @invariant ProductionPlanで宣言した値と責務の対応を維持する。
 * @boundary N/A: ProductionPlanの宣言は外部境界を開かない。
 * @security ProductionPlanはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility ProductionPlanの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type ProductionPlan = Readonly<{
  provider: "codex" | "claude";
  consumer: "coordinator_cli" | "workbench" | "coordinator";
  operationId: string;
  recoveryCorrelationId?: string | null;
  executionSelection: ExecutionSelection;
  taskAttempt: number;
  providerHomeIdentityHash: string;
  stableLogicalHomeBindingHash: string;
  authContainerName: string;
  providerContainerName: string;
  proxyContainerName: string;
  internalNetworkName: string;
  egressNetworkName: string;
  ownershipLabel: string;
  providerImageDigest: string;
  proxyImageDigest: string;
  operationMode: "boolean_probe" | "isolated_task" | "workbench_advice";
  workspaceMountMode: "read_write" | "read_only" | null;
  workspaceProtection?: Readonly<{
    gitSourcePath: string;
    internalSourcePath: string;
  }>;
}>;

/**
 * Production Planが有効か判定する。
 *
 * @responsibility Production Planの有効条件、拒否条件、判定結果境界を所有する。
 * @trace ARCH-000008
 * @input plan: ProductionPlan
 * @returns validProductionPlanの計算結果を返す。
 * @precondition 選定は発行済みPacketから同じ準備処理が搬送した値。保存モデルの意味検査はEMが所有する。
 * @postcondition validProductionPlanの責務を完了した結果だけを返す。
 * @effect N/A: validProductionPlanは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: validProductionPlanは独自の失敗分岐を所有しない。
 * @invariant validProductionPlanは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: validProductionPlanはProcess内の同一Subsystemで完結する。
 * @security validProductionPlanはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: validProductionPlanは共有非同期状態を持たない同期処理である。
 */
export function validProductionPlan(plan: ProductionPlan) {
  if (plan === null || typeof plan !== "object" || types.isProxy(plan))
    return false;
  const selected = Object.getOwnPropertyDescriptor(plan, "executionSelection");
  if (!selected || !Object.hasOwn(selected, "value")) return false;
  const selection = selected.value as ExecutionSelection;
  // 開始と終了は同じ準備済み選定を使う。搬送値からコードを実行せず、
  // 選定そのものの意味検査はPacket受付とEMの保存契約に残す。
  if (!selection || typeof selection !== "object" || types.isProxy(selection))
    return false;
  const prototype = Object.getPrototypeOf(selection);
  if (prototype !== Object.prototype && prototype !== null) return false;
  const fields = Object.getOwnPropertyDescriptors(selection);
  return (
    [
      plan.authContainerName,
      plan.internalNetworkName,
      plan.egressNetworkName,
      plan.proxyContainerName,
      plan.providerContainerName,
      plan.ownershipLabel,
      plan.providerImageDigest,
      plan.proxyImageDigest,
    ].every((value) => typeof value === "string") &&
    ["workbench", "coordinator_cli", "coordinator"].includes(plan.consumer) &&
    (plan.provider === "codex" || plan.provider === "claude") &&
    /^OP-[0-9]{6,}$/u.test(plan.operationId) &&
    fields.provider?.value === plan.provider &&
    Reflect.ownKeys(fields).every((key) => {
      if (typeof key !== "string") return false;
      const field = fields[key as keyof ExecutionSelection];
      return (
        field?.enumerable === true &&
        Object.hasOwn(field, "value") &&
        (typeof field.value === "string" || field.value === null)
      );
    }) &&
    isTaskStageRound(plan.taskAttempt) &&
    [plan.providerHomeIdentityHash, plan.stableLogicalHomeBindingHash].every(
      (value) => HEX64.test(value),
    ) &&
    (plan.operationMode === "boolean_probe" ||
      plan.operationMode === "isolated_task" ||
      plan.operationMode === "workbench_advice") &&
    (plan.workspaceMountMode === null ||
      plan.workspaceMountMode === "read_write" ||
      plan.workspaceMountMode === "read_only")
  );
}

/** 確認済みの計画と元Repository結合を、保存方式に依存せず同じIdentityへ固定する。 @trace ARCH-000008 */
export function encodeDockerOperationIdentity(
  plan: ProductionPlan,
  consumer: ProductionPlan["consumer"],
  operationNonce: string,
  repositoryBinding: string,
) {
  const identity = {
    schema: "crdd-coordinator/operation-identity/v6",
    operationNonce,
    provider: plan.provider,
    consumer,
    operationId: plan.operationId,
    executionSelection: plan.executionSelection,
    taskAttempt: plan.taskAttempt,
    stableLogicalHomeBindingHash: plan.stableLogicalHomeBindingHash,
    providerHomeIdentityHash: plan.providerHomeIdentityHash,
    repositoryBinding,
    ownershipLabel: plan.ownershipLabel,
    operationMode: plan.operationMode,
    workspaceMountMode: plan.workspaceMountMode,
    ...(plan.workspaceProtection
      ? {
          workspaceProtected: true,
          workspaceProtection: plan.workspaceProtection,
        }
      : {}),
    ...(plan.recoveryCorrelationId
      ? { recoveryCorrelationId: plan.recoveryCorrelationId }
      : {}),
  };
  return `${JSON.stringify(identity)}\n`;
}

/** Work Taskの元Hostを確認して開始記録だけを保存する。Docker／終了権限は発行しない。 @trace ARCH-000008 */
export async function registerWorkDockerStart(
  plan: ProductionPlan,
  owned: unknown,
  predecessor?: object,
) {
  if (!validProductionPlan(plan) || plan.operationMode !== "isolated_task")
    return null;
  const consumer = plan.consumer;
  return registerWorkHostDockerIntent(
    owned,
    (scope) =>
      scope.operationId === plan.operationId
        ? encodeDockerOperationIdentity(
            plan,
            consumer,
            randomUUID(),
            scope.repositoryBinding,
          )
        : null,
    predecessor,
  );
}

/**
 * Executorの完了結果が返す検査済み所見を参照する。
 * @responsibility 上下位で所見構造を重複定義しない。
 * @trace ARCH-000015
 * @shape CompletionResultのreviewFindings。
 * @invariant 内容検査の成立を型付けだけから推定しない。
 * @boundary 実行Ownerと次試行許可Owner。
 * @security 本文は公開結果や保存診断に複製しない。
 * @compatibility Executorの完了結果型へ追従する。
 */
type ReviewFindings = NonNullable<
  CompletionResult<"attempt">["reviewFindings"]
>;

const reviewRemediations =
  createCapabilityKind<
    Readonly<{
      operationId: string;
      reviewRound: number;
      findings: ReviewFindings;
    }>
  >();

/**
 * レビューの所見を同じ操作の直後の是正へ結合する。
 * @responsibility 是正許可を操作と一つの周回に結び付けて保持する。
 * @trace ARCH-000015
 * @input operationId、reviewRound、固定実行Ownerが検査したfindings。
 * @returns 是正の用途で発行した参照又はnull。
 * @precondition 呼出し元は元操作と復帰済み試行の相関を確認している。
 * @postcondition 有効な周回・非空所見以外へ許可を発行しない。
 * @effect Process内の一回使用の登録。
 * @failure 対象外はnull。自動再発行しない。
 * @invariant 許可の登録だけで次Taskを開始しない。
 * @boundary Coordinatorの次試行許可内部。Root非公開。
 * @security 所見を送信する際の同意・Path・秘密検査を省略しない。
 * @concurrency 登録と参照生成は同じ同期呼出しで完結する。
 */
export function registerTaskRemediation(
  operationId: string,
  reviewRound: number,
  findings: ReviewFindings,
) {
  if (
    !operationId ||
    !isTaskStageRound(reviewRound) ||
    reviewRound === Number.MAX_SAFE_INTEGER ||
    findings.length === 0
  )
    return null;
  const capability = Object.freeze({});
  reviewRemediations.issue(
    capability,
    Object.freeze({ operationId, reviewRound, findings }),
  );
  return capability;
}

/**
 * 直前レビューの是正所見を同じ操作へ一回だけ渡す。
 * @responsibility コピー・別操作・消費済み参照を拒否する。
 * @trace ARCH-000015
 * @input capability: 元参照、operationId: 元操作、remediationRound: 次の是正周回。
 * @returns 消費済み所見又はnull。
 * @precondition 呼出し元が是正実行の条件を検査する。
 * @postcondition 正常時は返却前に元登録を削除する。
 * @effect Process内の登録からの一回消費。
 * @failure 不一致はnullで元登録を消費しない。
 * @invariant 次試行のAuthority・同意を代行しない。
 * @boundary Task Packet構築内部。Root非公開。
 * @security 未信頼所見の再検査を省略しない。
 * @concurrency 照合と削除は一つの同期処理。
 */
export function consumeTaskRemediation(
  capability: unknown,
  operationId: string,
  remediationRound: number,
) {
  if (!capability || typeof capability !== "object") return null;
  const record = reviewRemediations.take(
    capability,
    (current) =>
      current.operationId === operationId &&
      current.reviewRound + 1 === remediationRound,
  );
  if (!record) return null;
  return Object.freeze({
    status: "consumed" as const,
    findings: record.findings,
    findingCount: record.findings.length,
    untrustedProviderTextReported: false as const,
  });
}
