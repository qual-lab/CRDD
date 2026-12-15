/**
 * 単一Attemptの構成・必要通知・Home排他とAI結果解釈を所有する。
 * @packageDocumentation
 * @responsibility 上位の判断・永続化とDIの技術実行を再実装しない。
 * @trace ARCH-000008
 */
import { createHash, randomBytes } from "node:crypto";
import path from "node:path";
import { types } from "node:util";
import {
  type ModelSelection,
  getAuthenticationDefinition,
  parseProviderResult,
  planExecution,
  resolveModelSelection,
  type ExecutionResult,
  type ExecutionPlan,
} from "@qual-lab/crdd-ai-adapter";
import {
  buildWorkspaceSubmoduleMountPair,
  captureIsolationSettings,
  describeIsolationConfiguration,
  executeIsolation,
  type IsolationExecutionResult,
  type IsolationCallbacks,
  type IsolationRequest,
  type IsolationSettings,
  prepareIsolation,
  type IsolationCommandResult,
} from "@qual-lab/crdd-docker-isolation";
import {
  acquireLock,
  type LockRequest,
  type LockResult,
} from "@qual-lab/crdd-lock";
import {
  confirmAttemptResourcesClosed,
  finalizeAttemptCompletion,
  releaseHomeLease,
  releaseAttemptHome,
} from "./cleanup.ts";
import { createLifecycleControl } from "./execute.ts";
import type {
  Executor,
  LifecycleControl,
  StartInput,
  AttemptCancelInput,
  AttemptCommandPurpose,
  AttemptContent,
  AttemptFailureReason,
  AttemptPlan,
  AttemptRecordProjection,
  ResourcePreparation,
  AttemptReference,
  AttemptRequest,
  AttemptResultReason,
  AttemptCompletionResult,
  AttemptTerminalObservation,
  DockerIsolationCommandInput,
  DockerIsolationRuntimeOptions,
  ExecutionRecord,
  HomeLease,
  PrimaryFailureDiagnostic,
  AttemptState,
  AttemptDiagnosticNotice,
  CompletionResultInput,
  AttemptStartResult,
  StartResultInput,
} from "./types.ts";

type TaskReviewFinding = NonNullable<
  ExecutionResult<"task">["reviewFindings"]
>[number];

/**
 * 試行結果と非秘密診断で共有する固定語彙を定義する。
 * @packageDocumentation
 * @responsibility 技術結果理由・Command用途の固定集合を所有し、検査・状態遷移・保存は行わない。
 * @trace ARCH-000008
 * @boundary Executor内部の結果型・検査・実行間で共有する値の境界。
 */

export const ATTEMPT_COMPLETION_REASONS = Object.freeze([
  "provider_deadline_exceeded",
  "docker_setup_deadline_exceeded",
  "provider_output_limit_exceeded",
  "provider_process_signalled",
  "provider_process_exit_nonzero",
  "provider_subscription_quota_exhausted",
  "provider_authentication_expired",
  "provider_operation_budget_exceeded",
  "provider_turn_limit_exceeded",
  "provider_structured_output_retry_exhausted",
  "provider_invocation_rejected",
  "provider_network_unavailable",
  "provider_service_unavailable",
  "docker_setup_create_subscription_auth_probe_failed",
  "docker_setup_start_subscription_auth_probe_attached_failed",
  "docker_setup_create_internal_network_failed",
  "docker_setup_create_egress_network_failed",
  "docker_setup_create_proxy_failed",
  "docker_setup_connect_proxy_egress_failed",
  "docker_setup_create_provider_failed",
  "docker_setup_start_proxy_failed",
  "docker_setup_command_failed",
  "docker_resource_submission_record_unavailable",
  "docker_resource_receipt_unavailable",
  "provider_subscription_auth_not_confirmed",
  "provider_result_invalid",
  "ai_adapter_advice_result_identity_invalid",
  "ai_adapter_advice_result_input_invalid",
  "ai_adapter_advice_result_items_invalid",
  "ai_adapter_advice_result_schema_invalid",
  "ai_adapter_advice_provider_output_invalid",
  "ai_adapter_advice_codex_output_invalid",
  "ai_adapter_advice_codex_completion_invalid",
  "ai_adapter_advice_codex_tool_event_forbidden",
  "ai_adapter_advice_codex_final_message_invalid",
  "ai_adapter_advice_claude_envelope_invalid",
  "ai_adapter_advice_claude_completion_invalid",
  "ai_adapter_advice_claude_turn_count_invalid",
  "ai_adapter_advice_claude_metadata_invalid",
  "ai_adapter_advice_claude_structured_output_invalid",
  "provider_task_result_input_invalid",
  "provider_task_result_json_invalid",
  "provider_task_result_envelope_status_invalid",
  "provider_task_result_turn_count_invalid",
  "provider_task_result_cost_metadata_invalid",
  "provider_task_reviewer_result_transport_invalid",
  "provider_task_executor_shape_invalid",
  "provider_task_reviewer_shape_invalid",
  "provider_task_reviewer_keys_invalid",
  "provider_task_reviewer_decision_invalid",
  "provider_task_reviewer_summary_invalid",
  "provider_task_reviewer_findings_invalid",
  "provider_task_reviewer_finding_invalid",
  "provider_task_reviewer_decision_inconsistent",
  "executor_attempt_failed_closed",
  "executor_provider_start_unconfirmed",
  "executor_provider_start_observation_failed",
] as const);

export const PURPOSES = Object.freeze([
  "create_subscription_auth_probe",
  "start_subscription_auth_probe_attached",
  "create_internal_network",
  "create_egress_network",
  "create_proxy",
  "connect_proxy_egress",
  "create_provider",
  "start_proxy",
  "start_provider_attached",
] as const);

export const SETUP_COMMAND_FAILURE_REASONS = Object.freeze({
  create_subscription_auth_probe:
    "docker_setup_create_subscription_auth_probe_failed",
  start_subscription_auth_probe_attached:
    "docker_setup_start_subscription_auth_probe_attached_failed",
  create_internal_network: "docker_setup_create_internal_network_failed",
  create_egress_network: "docker_setup_create_egress_network_failed",
  create_proxy: "docker_setup_create_proxy_failed",
  connect_proxy_egress: "docker_setup_connect_proxy_egress_failed",
  create_provider: "docker_setup_create_provider_failed",
  start_proxy: "docker_setup_start_proxy_failed",
} satisfies Readonly<
  Record<
    Exclude<(typeof PURPOSES)[number], "start_provider_attached">,
    (typeof ATTEMPT_COMPLETION_REASONS)[number]
  >
>);

const BLOCKED_COMPLETION_REASONS = new Set<string>(ATTEMPT_COMPLETION_REASONS);

/**
 * 一試行の実行・通知・資源回収を完了まで管理する。
 *
 * @responsibility Planの実行条件、Effect範囲、終了結果の境界を所有する。
 * @trace ARCH-000008
 * @input state: 固定隔離と通知。record: 同じHome・Control。plan: 内部技術構成。recovery: 上位からの借用相関。
 * @returns 通知をjoinし、技術清掃と内容受理を照合した一つのCompletionResult。
 * @precondition 上位の保存確定後に、同じ試行の技術Home排他を取得済み。
 * @postcondition executeAttemptの責務を完了した結果だけを返す。
 * @effect Docker Isolation経由で一試行を実行し、通知と所有資源の回収を行う。
 * @failure executeAttemptは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant Taskの計画・保存判断は持たず、取消と回収を同じ試行へ相関する。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security executeAttemptはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency executeAttemptは非同期完了と失敗を一つの呼出しLifecycleへ収束させる。
 */
async function executeAttempt(
  state: AttemptState,
  record: ExecutionRecord,
  plan: AttemptPlan,
  recovery: AttemptReference,
) {
  let reason: AttemptResultReason = "provider_operation_completed";
  let requestedStatus: "completed" | "blocked" | "cancelled" = "completed";
  let providerRequestStarted = false;
  let resultSha256: string | null = null;
  let resultBytes = 0;
  let normalizedResult: AttemptContent | null = null;
  let providerExecutionObservation: AttemptCompletionResult["providerExecutionObservation"] =
    null;
  let providerTurnObservation: Readonly<Record<string, unknown>> | null = null;
  let providerUsageObservation: AttemptCompletionResult["providerUsageObservation"] =
    null;
  let reviewFindings: readonly TaskReviewFinding[] | null = null;
  let reviewSummary: string | null = null;
  let failureSummary: string | null = null;
  let isSubscriptionAuthConfirmed = false;
  let wasProviderContainerCreationObserved = false;
  let wasProviderProcessCompletionObserved = false;
  let providerExitStatusClass: IsolationCommandResult["exitClass"] =
    "not_observed";
  let diagnosticPurpose: string | null = null;
  let diagnosticStage: PrimaryFailureDiagnostic["stage"] = "submission_record";
  let hasCommandHandle = false;
  let hasResponseObservation = false;
  let receiptRecorded = false;
  let commandObservation: PrimaryFailureDiagnostic["commandObservation"] = null;
  let authenticationStatus: PrimaryFailureDiagnostic["authenticationStatus"];
  let turnCountDiagnostic: PrimaryFailureDiagnostic["turnCountDiagnostic"];
  let claudeFailureOutput: PrimaryFailureDiagnostic["claudeFailureOutput"];
  let primaryFailure: PrimaryFailureDiagnostic | null = null;
  let startNotification: Promise<void> | null = null;
  let startNotificationAccepted = false;
  let providerOutput: NonNullable<
    IsolationCommandResult["observation"]
  > | null = null;
  let lastStdoutBytes = 0;
  let executionInvoked = false;
  let cleanupConfirmed = false;
  let containersAbsent = false;
  let networksAbsent = false;
  let resourceObservations:
    | IsolationExecutionResult["cleanup"]["observations"]
    | null = null;
  let processTreeTerminationConfirmed = false;
  let resourceSnapshot: AttemptCompletionResult["resourceSnapshot"] = null;
  let resourcePreparation: ResourcePreparation | null = null;

  /**
   * 最初の上位失敗を元段階で固定する。
   * @responsibility 一試行の技術観測を通知し、上位の保存形式・Task判断を扱わない。
   * @trace ARCH-000008
   * @input next: 固定公開理由。
   * @returns N/A: 私有状態だけを更新する。
   * @precondition 同じ操作の検証済み計画とOwnerを使用する。
   * @postcondition raw HandleやOS手順を所有しない。
   * @effect 登録済みの通知と同じ試行の技術処理だけを呼ぶ。
   * @failure 不成立を固定理由へ閉じて後続実行を拒否する。
   * @invariant 新Authority・Store・回復管理を作らない。
   * @boundary 上位の意味と下位の技術実行。
   * @security 生出力・秘密値を公開通知へ複製しない。
   * @concurrency 取消を通知待ち中も保持し、技術回収と通知の終了待ちを区別する。
   */
  function reject(next: AttemptResultReason) {
    if (requestedStatus !== "blocked") {
      requestedStatus = "blocked";
      reason = next;
    }
    primaryFailure ??= Object.freeze({
      purpose: diagnosticPurpose,
      stage: diagnosticStage,
      reason: next,
      exceptionCode: null,
      commandHandleObtained: hasCommandHandle,
      responseObserved: hasResponseObservation,
      receiptRecorded,
      commandObservation,
      ...(authenticationStatus === undefined ? {} : { authenticationStatus }),
      ...(turnCountDiagnostic === undefined ? {} : { turnCountDiagnostic }),
      ...(claudeFailureOutput === undefined ? {} : { claudeFailureOutput }),
    });
    return false;
  }

  /** 内容受理は開始通知の成功後だけ行い、技術回収は通知待ちに従属させない。 */
  function acceptProviderOutput(
    execution: NonNullable<IsolationCommandResult["observation"]>,
  ): boolean {
    diagnosticStage = "provider_result_normalization";
    const output = parseAttemptOutput(plan, execution, lastStdoutBytes);
    const providerResult = output.result;
    if (providerResult.status !== "confirmed") {
      if ("turnCountDiagnostic" in providerResult)
        turnCountDiagnostic = providerResult.turnCountDiagnostic;
      return reject(
        "reason" in providerResult &&
          isAttemptFailureReason(providerResult.reason)
          ? providerResult.reason
          : "provider_result_invalid",
      );
    }
    normalizedResult = providerResult.normalizedResult;
    providerExecutionObservation =
      "providerExecutionObservation" in providerResult
        ? (providerResult.providerExecutionObservation ?? null)
        : null;
    providerTurnObservation =
      "providerTurnObservation" in providerResult
        ? (providerResult.providerTurnObservation ?? null)
        : null;
    providerUsageObservation =
      "providerUsageObservation" in providerResult
        ? (providerResult.providerUsageObservation ?? null)
        : null;
    reviewFindings =
      "reviewFindings" in providerResult &&
      Array.isArray(providerResult.reviewFindings)
        ? (providerResult.reviewFindings as readonly TaskReviewFinding[])
        : null;
    reviewSummary = providerResult.reviewSummary ?? null;
    failureSummary = providerResult.failureSummary ?? null;
    resultBytes = output.resultBytes;
    resultSha256 = output.resultSha256;
    return true;
  }

  const hooks: IsolationCallbacks = {
    /**
     * 次コマンドの診断を初期化する。
     * @responsibility 一試行の技術観測を通知し、上位の保存形式・Task判断を扱わない。
     * @trace ARCH-000008
     * @input purpose: 固定用途。
     * @returns N/A: 通知の完了だけを返す。
     * @precondition 同じ操作の検証済み計画とOwnerを使用する。
     * @postcondition raw HandleやOS手順を所有しない。
     * @effect 登録済みの通知と同じ試行の技術処理だけを呼ぶ。
     * @failure 不成立を固定理由へ閉じて後続実行を拒否する。
     * @invariant 新Authority・Store・回復管理を作らない。
     * @boundary 上位の意味と下位の技術実行。
     * @security 生出力・秘密値を公開通知へ複製しない。
     * @concurrency 取消を通知待ち中も保持し、技術回収と通知の終了待ちを区別する。
     */
    onSubmitting: async (step) => {
      const purpose = step.key as AttemptCommandPurpose;
      diagnosticPurpose = purpose;
      diagnosticStage = "command_restriction";
      hasCommandHandle = false;
      hasResponseObservation = false;
      receiptRecorded = false;
      commandObservation = null;
      authenticationStatus = undefined;
      turnCountDiagnostic = undefined;
      claudeFailureOutput = undefined;
      diagnosticStage = "submission_record";
      try {
        if (!resourcePreparation)
          throw Error("docker_resource_submission_record_unavailable");
        await state.callbacks.onCommandSubmitting?.(
          purpose,
          resourcePreparation,
        );
        if (!record.homeLease.assertLive())
          throw Error("home_lease_unconfirmed");
        if (purpose === "start_provider_attached") {
          await state.callbacks.onProviderSubmitting?.();
          if (!record.homeLease.assertLive())
            throw Error("home_lease_unconfirmed");
        }
      } catch {
        reject("docker_resource_submission_record_unavailable");
        throw new Error("docker_resource_submission_record_unavailable");
      }
    },
    /**
     * 予定保存後の未発行取消を記録する。
     * @responsibility 一試行の技術観測を通知し、上位の保存形式・Task判断を扱わない。
     * @trace ARCH-000008
     * @input purpose: 固定用途。
     * @returns N/A: 通知の完了だけを返す。
     * @precondition 同じ操作の検証済み計画とOwnerを使用する。
     * @postcondition raw HandleやOS手順を所有しない。
     * @effect 登録済みの通知と同じ試行の技術処理だけを呼ぶ。
     * @failure 不成立を固定理由へ閉じて後続実行を拒否する。
     * @invariant 新Authority・Store・回復管理を作らない。
     * @boundary 上位の意味と下位の技術実行。
     * @security 生出力・秘密値を公開通知へ複製しない。
     * @concurrency 取消を通知待ち中も保持し、技術回収と通知の終了待ちを区別する。
     */
    onNotIssued: async (step) => {
      const purpose = step.key as AttemptCommandPurpose;
      try {
        if (!resourcePreparation)
          throw Error("docker_resource_submission_record_unavailable");
        await state.callbacks.onCommandNotIssued?.(
          purpose,
          resourcePreparation,
        );
      } catch {
        reject("docker_resource_submission_record_unavailable");
        throw new Error("docker_resource_submission_record_unavailable");
      }
    },
    /**
     * Docker Isolationが検証・保持した元の資源IDだけを通知する。
     * @responsibility 一試行の技術観測を通知し、上位の保存形式・Task判断を扱わない。
     * @trace ARCH-000008
     * @input purpose: 固定用途。stdout: 下位の元応答。
     * @returns N/A: 通知の完了だけを返す。
     * @precondition 同じ操作の検証済み計画とOwnerを使用する。
     * @postcondition raw HandleやOS手順を所有しない。
     * @effect 登録済みの通知と同じ試行の技術処理だけを呼ぶ。
     * @failure 不成立を固定理由へ閉じて後続実行を拒否する。
     * @invariant 新Authority・Store・回復管理を作らない。
     * @boundary 上位の意味と下位の技術実行。
     * @security 生出力・秘密値を公開通知へ複製しない。
     * @concurrency 取消を通知待ち中も保持し、技術回収と通知の終了待ちを区別する。
     */
    onResourceIdentified: async (key, snapshot) => {
      resourceSnapshot = snapshot;
      if (!resourcePreparation || !state.callbacks.onResourceIdentified) {
        reject("docker_resource_receipt_unavailable");
        throw Error("docker_resource_receipt_unavailable");
      }
      resourcePreparation = Object.freeze({ ...resourcePreparation, snapshot });
      await state.callbacks.onResourceIdentified(key, resourcePreparation);
    },
    onCreated: async (step, snapshot) => {
      const purpose = step.key as AttemptCommandPurpose;
      resourceSnapshot = snapshot;
      if (!resourcePreparation)
        throw Error("docker_resource_receipt_unavailable");
      resourcePreparation = Object.freeze({ ...resourcePreparation, snapshot });
      const dockerId = snapshot.resources.find((r) => r.key === step.resource)
        ?.identity.dockerId;
      if (!dockerId) {
        reject("docker_resource_receipt_unavailable");
        throw Error("docker_resource_receipt_unavailable");
      }
      if (purpose === "create_provider")
        wasProviderContainerCreationObserved = true;
      diagnosticStage = "resource_receipt_record";
      try {
        await state.callbacks.onResourceCreated?.(
          purpose,
          dockerId,
          resourcePreparation,
        );
        receiptRecorded = true;
      } catch {
        reject("docker_resource_receipt_unavailable");
        throw new Error("docker_resource_receipt_unavailable");
      }
    },
    /**
     * 技術完了を既存の公開失敗分類へ接続する。
     * @responsibility 一試行の技術観測を通知し、上位の保存形式・Task判断を扱わない。
     * @trace ARCH-000008
     * @input purpose、execution、classification: 同じ下位観測。
     * @returns N/A: 通知の完了だけを返す。
     * @precondition 同じ操作の検証済み計画とOwnerを使用する。
     * @postcondition raw HandleやOS手順を所有しない。
     * @effect 登録済みの通知と同じ試行の技術処理だけを呼ぶ。
     * @failure 不成立を固定理由へ閉じて後続実行を拒否する。
     * @invariant 新Authority・Store・回復管理を作らない。
     * @boundary 上位の意味と下位の技術実行。
     * @security 生出力・秘密値を公開通知へ複製しない。
     * @concurrency 取消を通知待ち中も保持し、技術回収と通知の終了待ちを区別する。
     */
    onObserved: (step, observed) => {
      const purpose = step.key as AttemptCommandPurpose;
      const { observation: execution, classification } = observed;
      if (execution === null && observed.errorCode === "PROCESS_FAILURE") {
        recordIsolationFailure({
          stepKey: purpose,
          stage: "wait",
          kind: "threw",
          notification: null,
          reason: "docker_isolation_command_failed",
          exceptionCode: observed.errorCode,
          commandHandleObtained: true,
          responseObserved: false,
        });
        throw Error("docker_isolation_command_failed");
      }
      if (purpose === "start_provider_attached") {
        wasProviderProcessCompletionObserved = execution !== null;
        providerExitStatusClass = observed.exitClass;
      }
      diagnosticStage = "execution_classification";
      hasCommandHandle = true;
      hasResponseObservation = execution !== null;
      commandObservation =
        execution === null
          ? null
          : Object.freeze({
              exitCode: execution.status,
              stdoutBytes: Buffer.byteLength(execution.stdout, "utf8"),
              stderrBytes: Buffer.byteLength(execution.stderr, "utf8"),
            });
      if (
        purpose === "start_subscription_auth_probe_attached" &&
        execution !== null &&
        execution.status !== null &&
        (classification.category === "completed" ||
          classification.category === "nonzero_exit")
      )
        authenticationStatus = parseProviderResult(
          getAuthenticationDefinition(plan.provider),
          {
            stdout: execution.stdout,
            stderr: execution.stderr,
            exitCode: execution.status,
          },
        ).status;
      const classified = convertCommandResult(
        execution,
        purpose,
        plan.provider,
        classification,
        plan.providerPlan,
      );
      lastStdoutBytes =
        "stdoutBytes" in classification ? classification.stdoutBytes : 0;
      if (!classified.ok) {
        if ("claudeFailureOutput" in classified)
          claudeFailureOutput = classified.claudeFailureOutput;
        reject(
          (BLOCKED_COMPLETION_REASONS.has(classified.reason)
            ? classified.reason
            : "provider_process_exit_nonzero") as AttemptResultReason,
        );
        throw new Error(classified.reason);
      }
    },
    /**
     * 認証とAI結果の意味を上位で受理する。
     * @responsibility 一試行の技術観測を通知し、上位の保存形式・Task判断を扱わない。
     * @trace ARCH-000008
     * @input purpose: 固定用途。execution: 元の完了観測。
     * @returns N/A: 通知の完了だけを返す。
     * @precondition 同じ操作の検証済み計画とOwnerを使用する。
     * @postcondition raw HandleやOS手順を所有しない。
     * @effect 登録済みの通知と同じ試行の技術処理だけを呼ぶ。
     * @failure 不成立を固定理由へ閉じて後続実行を拒否する。
     * @invariant 新Authority・Store・回復管理を作らない。
     * @boundary 上位の意味と下位の技術実行。
     * @security 生出力・秘密値を公開通知へ複製しない。
     * @concurrency 取消を通知待ち中も保持し、技術回収と通知の終了待ちを区別する。
     */
    onCompleted: (step, observed) => {
      const purpose = step.key as AttemptCommandPurpose;
      const execution = observed.observation;
      if (purpose === "start_subscription_auth_probe_attached") {
        diagnosticStage = "subscription_auth_verification";
        if (authenticationStatus !== "confirmed") {
          reject("provider_subscription_auth_not_confirmed");
          throw new Error("provider_subscription_auth_not_confirmed");
        }
        isSubscriptionAuthConfirmed = true;
      }
      if (purpose === "start_provider_attached") {
        if (startNotificationAccepted) {
          if (!acceptProviderOutput(execution)) throw new Error(reason);
        } else providerOutput = execution;
      }
    },
    /**
     * 下位の開始factから上位確認を開始する。
     * @responsibility 一試行の技術観測を通知し、上位の保存形式・Task判断を扱わない。
     * @trace ARCH-000008
     * @input N/A: 元操作の開始fact。
     * @returns N/A: Promiseを下位へ返さない。
     * @precondition 同じ操作の検証済み計画とOwnerを使用する。
     * @postcondition raw HandleやOS手順を所有しない。
     * @effect 登録済みの通知と同じ試行の技術処理だけを呼ぶ。
     * @failure 不成立を固定理由へ閉じて後続実行を拒否する。
     * @invariant 新Authority・Store・回復管理を作らない。
     * @boundary 上位の意味と下位の技術実行。
     * @security 生出力・秘密値を公開通知へ複製しない。
     * @concurrency 取消を通知待ち中も保持し、技術回収と通知の終了待ちを区別する。
     */
    onStarted: (step) => {
      if (step.key !== "start_provider_attached") return;
      providerRequestStarted = true;
      hasCommandHandle = true;
      startNotification = (async () => {
        try {
          await state.callbacks.onStarted?.(
            Object.freeze({
              event: "coordinator_provider_process_started",
              taskRole: plan.taskRole,
              provider: plan.provider,
              operationId: plan.operationId,
            }),
          );
          startNotificationAccepted = true;
        } catch {
          diagnosticStage = "provider_start_observation";
          reject("executor_provider_start_observation_failed");
          await record.lifecycle.cancel();
        }
      })();
    },
  };

  /** DIの元停止点を既存のAttempt診断へ一回投影する。 @trace ARCH-000008 */
  function recordIsolationFailure(
    failure: NonNullable<IsolationExecutionResult["failure"]>,
  ): void {
    if (primaryFailure !== null) {
      primaryFailure = Object.freeze({
        ...primaryFailure,
        isolationFailure: primaryFailure.isolationFailure ?? failure,
      });
      return;
    }
    diagnosticPurpose = failure.stepKey;
    if (failure.stage !== "notification")
      diagnosticStage =
        failure.kind === "start_unconfirmed"
          ? "provider_start_observation"
          : failure.stage === "start"
            ? "command_start"
            : "command_wait";
    if (failure.notification === "onCreated")
      diagnosticStage = "resource_receipt_record";
    hasCommandHandle = failure.commandHandleObtained;
    hasResponseObservation = failure.responseObserved;
    reject(
      failure.kind === "start_unconfirmed"
        ? "executor_provider_start_unconfirmed"
        : failure.notification === "onCreated"
          ? "docker_resource_receipt_unavailable"
          : failure.notification === "onStarted"
            ? "executor_provider_start_observation_failed"
            : "executor_attempt_failed_closed",
    );
    const latched = primaryFailure as PrimaryFailureDiagnostic | null;
    if (latched)
      primaryFailure = Object.freeze({
        ...latched,
        exceptionCode: failure.exceptionCode,
        isolationFailure: failure,
      });
  }

  let homeLeaseReleased = false;
  let completedObservation: AttemptTerminalObservation | null = null;
  let finalResult: AttemptCompletionResult;
  try {
    try {
      try {
        const pending = state.callbacks.onDiagnostic?.(
          createConfigurationNotice(plan),
        );
        if (pending) void pending.catch(() => {});
      } catch {
        // 任意診断の失敗は実行結果・回収条件を変更しない。
      }
      try {
        const prepared = state.prepareIsolation(plan.isolationRequest);
        if (!prepared) throw Error("docker_effect_plan_invalid");
        resourceSnapshot = prepared.resources;
        resourcePreparation = Object.freeze({
          snapshot: prepared.resources,
          cleanup: Object.freeze({
            cleanupOrder: plan.isolationRequest.cleanupOrder,
            setupTimeoutMs: plan.isolationRequest.setupTimeoutMs,
            unreceiptedAbsence: plan.isolationRequest.unreceiptedAbsence,
            verifyLabelAbsence: plan.isolationRequest.verifyLabelAbsence,
          }),
        });
        executionInvoked = true;
        const execution = state.executeIsolation(prepared, hooks);
        record.lifecycle.bind(execution);
        const technical = await execution.completion;
        resourceSnapshot = technical.resources;
        wasProviderContainerCreationObserved =
          wasProviderContainerCreationObserved ||
          technical.resources.resources.some(
            (resource) =>
              resource.key === "create_provider" &&
              resource.identity.dockerId !== null,
          );
        processTreeTerminationConfirmed = technical.processTerminationConfirmed;
        resourceObservations = technical.cleanup.observations;
        const completeResources =
          technical.resources.resources.length ===
            plan.isolationRequest.resources.length &&
          resourceObservations.length ===
            technical.resources.resources.length &&
          new Set(resourceObservations.map((r) => r.key)).size ===
            resourceObservations.length &&
          resourceObservations.every((r) =>
            technical.resources.resources.some((value) => value.key === r.key),
          );
        cleanupConfirmed = technical.cleanup.confirmed && completeResources;
        containersAbsent =
          completeResources &&
          resourceObservations
            .filter(
              (r) =>
                technical.resources.resources.find(
                  (value) => value.key === r.key,
                )?.identity.kind === "container",
            )
            .every((r) => r.observation !== "unknown");
        networksAbsent =
          completeResources &&
          resourceObservations
            .filter(
              (r) =>
                technical.resources.resources.find(
                  (value) => value.key === r.key,
                )?.identity.kind === "network",
            )
            .every((r) => r.observation !== "unknown");
        if (technical.failure) recordIsolationFailure(technical.failure);
      } catch {
        if (primaryFailure === null) {
          reject("executor_attempt_failed_closed");
          const latched = primaryFailure as PrimaryFailureDiagnostic | null;
          if (latched)
            primaryFailure = Object.freeze({
              ...latched,
              exceptionCode: "unclassified_exception",
            });
        }
      }
    } catch {
      reject("executor_attempt_failed_closed");
    }
    try {
      if (!executionInvoked) {
        // DI準備は資源を取得しない。実行要求前の拒否だけ未発行として終端する。
        resourceObservations = Object.freeze(
          plan.isolationRequest.resources
            .map((resource) =>
              Object.freeze({
                key: resource.key,
                observation: "not_requested" as const,
              }),
            )
            .sort((a, b) => a.key.localeCompare(b.key)),
        );
        cleanupConfirmed = true;
        processTreeTerminationConfirmed = true;
        containersAbsent = true;
        networksAbsent = true;
      }
      await startNotification;
      if (
        !primaryFailure &&
        !record.lifecycle.cancellationRequested &&
        providerOutput
      ) {
        acceptProviderOutput(providerOutput);
      }
      providerOutput = null;
      let observation: AttemptTerminalObservation = Object.freeze({
        operationId: plan.operationId,
        resourceSnapshot,
        recoveryId: recovery.recoveryId,
        resources: resourceObservations ?? null,
        primaryFailure,
        processTreeTerminationConfirmed,
        containersAbsent: containersAbsent,
        networksAbsent: networksAbsent,
        homeLeaseReleased: false,
      });
      const resourcesClosed =
        cleanupConfirmed &&
        processTreeTerminationConfirmed &&
        containersAbsent &&
        networksAbsent;
      if (resourcesClosed) {
        try {
          observation = confirmAttemptResourcesClosed(
            observation,
            record.homeLease,
            plan.stableLogicalHomeBindingHash,
          );
          await state.callbacks.onResourcesClosed?.(observation);
        } catch {
          reject("executor_attempt_failed_closed");
        }
      }
      record.homeLeaseReleaseAttempted = resourcesClosed;
      completedObservation = releaseAttemptHome(observation);
      homeLeaseReleased = completedObservation.homeLeaseReleased;
      record.homeLeaseReleased = homeLeaseReleased;
      try {
        await state.callbacks.onCleanupCompleted?.(completedObservation);
      } catch {
        reject("executor_attempt_failed_closed");
      }
      try {
        const pending = state.callbacks.onDiagnostic?.(
          Object.freeze({
            event: "coordinator_provider_boundary_settled" as const,
            primaryFailure,
            recoveryId: recovery.recoveryId,
            taskRole: plan.taskRole,
            provider: plan.provider,
            operationId: plan.operationId,
            providerContainerCreatedObserved:
              wasProviderContainerCreationObserved,
            providerProcessStartedObserved: providerRequestStarted,
            providerProcessCompletionObserved:
              wasProviderProcessCompletionObserved,
            providerProcessExitStatusClass: providerExitStatusClass,
            processTreeTerminationObserved: processTreeTerminationConfirmed,
            containersAbsentObserved: containersAbsent,
            networksAbsentObserved: networksAbsent,
            cleanupConfirmed:
              processTreeTerminationConfirmed &&
              containersAbsent &&
              networksAbsent &&
              homeLeaseReleased,
          }),
        );
        if (pending) void pending.catch(() => {});
      } catch {
        // 任意診断の失敗は確認済みの終了・回収結果を変更しない。
      }
    } catch {
      reject("executor_attempt_failed_closed");
    }

    // Cancellation remains live through cleanup. Re-settle after the final notification
    // so a request received during cleanup cannot be published as completed.
    // A failure that already settled as blocked keeps the more specific failure;
    // cancellationRequested remains observable without erasing that diagnosis.
    if (
      record.lifecycle.cancellationRequested &&
      requestedStatus === "completed"
    ) {
      requestedStatus = "cancelled";
      reason = "provider_operation_cancelled";
      resultSha256 = null;
      resultBytes = 0;
      normalizedResult = null;
    }

    finalResult = createCompletionResult({
      status: requestedStatus,
      resourceSnapshot,
      reason,
      operationId: plan.operationId,
      recoveryId: recovery.recoveryId,
      providerRequestStarted,
      cancellationRequested: record.lifecycle.cancellationRequested,
      processTreeTerminationConfirmed,
      containersAbsent: containersAbsent,
      networksAbsent: networksAbsent,
      homeLeaseReleased,
      resultSha256,
      resultBytes,
      normalizedResult,
      reviewFindings,
      providerExecutionObservation,
      providerTurnObservation,
      providerUsageObservation,
      subscriptionAuthConfirmed: isSubscriptionAuthConfirmed,
    });
  } finally {
    record.lifecycle.finish();
  }
  try {
    if (completedObservation) {
      finalResult = finalizeAttemptCompletion(
        finalResult,
        completedObservation,
        reviewSummary ?? undefined,
        failureSummary ?? undefined,
      );
      const pending = state.callbacks.onCompleted?.(
        finalResult,
        completedObservation,
      );
      if (pending) void pending.catch(() => {});
    }
  } catch {
    /* 任意通知は確定結果を変更しない。 */
  }
  return finalResult;
}

/**
 * 上位確定済みの参照へ単段実行を結合し、Home技術排他を取得する。
 * @responsibility 技術Plan・Home相関を確認し同じControlへ取消と終了を結合する。
 * @trace ARCH-000008
 * @input 同じ試行の技術Plan、管理参照、確定済み追跡参照と通知接続。
 * @returns 開始済みの同じcompletion、又は元回復IDを保持した未開始結果。
 * @precondition 選定・業務許可・記録確定は呼出し側が実施している。
 * @postcondition Home取得不能を解放済み又はAI開始済みにしない。
 * @effect Home排他取得後、既存のDocker実行へ委譲する。
 * @failure 入力不一致・取得不明は新規Effect前に拒否する。
 * @invariant 保存・Task判断・新しい回復IDを生成しない。
 * @boundary 上位の確定入力と単発実行の技術生涯。
 * @security 業務権限を発行せず、元Controlと管理参照の所属を維持する。
 * @concurrency 同じControlだけが取消とcompletionを共有する。
 */
export function start(
  state: AttemptState,
  plan: AttemptPlan,
  managementCapability: unknown,
  recovery: AttemptReference,
  lifecycle: LifecycleControl = createLifecycleControl(),
  acquireWorkHomeLease?: StartInput<"attempt">["acquireHomeLease"],
) {
  const id = parseAttemptRecoveryReference(
    readOwnDataProperty(recovery, "recoveryId"),
  );
  if (!lifecycle.start())
    return createStartResult({
      status: "blocked",
      reason: "executor_attempt_plan_invalid",
      recoveryId: id?.token ?? null,
      cleanupConfirmed: false,
      manualRecoveryRequired: true,
    });
  const capability = readOwnDataProperty(recovery, "recoveryCapability");
  if (
    !managementCapability ||
    typeof managementCapability !== "object" ||
    !plan ||
    !isAttemptPlanValid(plan) ||
    !id ||
    readOwnDataProperty(recovery, "homeBinding") !==
      plan.stableLogicalHomeBindingHash ||
    !capability ||
    typeof capability !== "object"
  ) {
    lifecycle.finish();
    return createStartResult({
      status: "blocked",
      reason: "executor_attempt_plan_invalid",
      recoveryId: id?.token ?? null,
      cleanupConfirmed: false,
      manualRecoveryRequired: true,
    });
  }
  const reference = Object.freeze({
    recoveryId: id.token,
    homeBinding: plan.stableLogicalHomeBindingHash,
    recoveryCapability: capability,
  });
  let acquisition: LockResult<HomeLease> | null = null;
  try {
    const acquire = () =>
      state.acquireHomeLease(
        plan.stableLogicalHomeBindingHash,
        plan.providerHomeSourcePath,
      );
    acquisition = acquireWorkHomeLease
      ? acquireWorkHomeLease(() => {
          const next = acquire();
          if (next.status !== "acquired") return next;
          const { reference, assertLive, release } = next.lock;
          return reference
            ? { status: "acquired", lock: { reference, assertLive, release } }
            : {
                status: "blocked",
                reason: "lock_observation_unknown",
                reference: null,
                cleanupConfirmed: false,
                descriptorClosed: release(true),
              };
        })
      : acquire();
  } catch {
    /* 取得不能を解放済みへ変換しない。 */
  }
  if (acquisition?.status !== "acquired") {
    lifecycle.finish();
    return createStartResult({
      status: "blocked",
      reason:
        acquisition?.status === "blocked" && !acquisition.descriptorClosed
          ? "executor_provider_home_lock_descriptor_close_unconfirmed"
          : acquisition?.status === "blocked" &&
              acquisition.reason === "lock_initialization_failed"
            ? "executor_provider_home_lock_initialization_failed"
            : "executor_provider_home_lock_unavailable",
      recoveryId: id.token,
      cleanupConfirmed: false,
      manualRecoveryRequired: true,
    });
  }
  const homeLease = acquisition.lock;
  const controlCapability = Object.freeze({});
  const record: ExecutionRecord = {
    homeLease,
    homeLeaseReleased: false,
    homeLeaseReleaseAttempted: false,
    lifecycle,
    controlCapability,
    recovery: reference,
    managementCapability,
  };
  state.controls.set(controlCapability, record);
  state.controls.set(capability, record);
  const completion = executeAttempt(state, record, plan, reference).finally(
    () => {
      lifecycle.finish();
      state.controls.delete(controlCapability);
      if (record.homeLeaseReleased) state.controls.delete(capability);
    },
  );
  return createStartResult({
    status: "started",
    controlCapability,
    completion,
    operationId: plan.operationId,
    recoveryId: id.token,
  });
}

/**
 * 同じ実行Ownerの開始済み試行へ、一回だけ取消要求を渡す。
 * @responsibility 元Controlと管理参照を照合し、同じsessionの取消・終了観測を返す。
 * @trace ARCH-000008
 * @input state: 元Control表。controlCapability: 開始結果の参照。managementCapability: 同じ管理参照。
 * @returns 無効・重複の拒否、又は取消要求とProcess終了観測を区別した結果。
 * @precondition 呼出し側が明示的にこの試行の取消を選択している。
 * @postcondition 有効な初回要求だけを元sessionへ渡し、completionによる清掃確認は別途維持する。
 * @effect 同じ試行の取消印を付け、必要なら元sessionのcancelを呼ぶ。
 * @failure 別Owner・未登録・終了済みはinvalid、重複はduplicateとして追加処置しない。
 * @invariant 取消要求の受理やProcess終了だけでContainer・Network・Homeの清掃完了を主張しない。
 * @boundary Executorの元Controlと同じDocker実行session。
 * @security 別の試行へ取消を転用せず、新しい実行許可を発行しない。
 * @concurrency 取消印をawait前に確定し、通常完了と清掃は元completionへjoinする。
 */
export async function cancel(
  state: Pick<AttemptState, "controls">,
  controlCapability: unknown,
  managementCapability: unknown,
) {
  if (!controlCapability || typeof controlCapability !== "object")
    return Object.freeze({ status: "blocked" as const, reason: "invalid" });
  const record = state.controls.get(controlCapability);
  if (
    !record ||
    record.lifecycle.finished ||
    record.controlCapability !== controlCapability ||
    record.managementCapability !== managementCapability
  )
    return Object.freeze({ status: "blocked" as const, reason: "invalid" });
  return record.lifecycle.cancel();
}

/**
 * 終了済み試行の元参照を照合し、未試行のHome解放を一回処置する。
 * @responsibility 元Controlの所属・終了状態と既存の一回解放条件を確認する。
 * @trace ARCH-000008
 * @input state: 元Control表。reference: 元回復Capability。management: 同じ管理参照。
 * @returns 元Leaseの解放を確認できた場合だけtrue。それ以外はfalse。
 * @precondition 呼出し元が明示終了対象を決めており、同じ試行の元参照を渡す。
 * @postcondition 解放確認時だけ元参照をControl表から除く。
 * @effect 未処置の場合だけ既存Home Leaseのreleaseを呼び、処置済み印を先に付ける。
 * @failure 別参照・別Owner・未終了は処置せずfalse。解放不成立もfalseとして保持する。
 * @invariant 既存の解放条件を変更せず、終了状態だけからDocker資源不存在を推定しない。
 * @boundary Executorの元Control表と同じHome Leaseの明示終了。
 * @security 別試行へ解放を転用せず、新しいAuthorityや回復IDを発行しない。
 * @concurrency 再入・重複呼出しで同じLeaseへのreleaseを追加発行しない。
 */
export function abandon(
  state: Pick<AttemptState, "controls">,
  reference: unknown,
  management: unknown,
): boolean {
  if (!reference || typeof reference !== "object") return false;
  const record = state.controls.get(reference);
  if (
    !record?.lifecycle.finished ||
    record.recovery.recoveryCapability !== reference ||
    record.managementCapability !== management
  )
    return false;
  if (!record.homeLeaseReleaseAttempted) {
    record.homeLeaseReleaseAttempted = true;
    record.homeLeaseReleased = releaseHomeLease(record.homeLease);
  }
  if (record.homeLeaseReleased) state.controls.delete(reference);
  return record.homeLeaseReleased;
}

/**
 * Requestの技術構成を内部に保持し、一試行の開始・取消・終了を提供する。
 * @responsibility 構成の往復をなくし、記録用投影と実行Controlを分ける。
 * @trace ARCH-000008
 * @input request: 解決済み対象・選定・用途。options: 固定隔離接続。random: 省略時は既存の暗号乱数。
 * @returns 記録用投影と開始・取消・明示終了を持つ試行専用Executor。不成立はnull。
 * @precondition 上位がstart前の業務許可と記録保存を所有する。
 * @postcondition 完全Plan・Command・Provider本文を公開しない。
 * @effect 構成時は乱数・固定設定確認だけ。Home取得とDocker要求はstart後だけ。
 * @failure 構成拒否はnull。開始拒否は受領したexact回復参照を保持する。
 * @invariant startは一回だけ。保存・Task進行・新しいAuthorityを所有しない。
 * @boundary 上位の実行要求とAI Adapter／Docker Isolationの単段実行。
 * @security 任意Processの注入を追加せず、技術構成は開始時にも検査する。
 * @concurrency cancelとabandonは同じControl表を閉包し、completionは通知・回収までjoinする。
 */
export function createAttemptExecutor(
  request: AttemptRequest,
  options: DockerIsolationRuntimeOptions,
  random: Readonly<{ randomBytes: (size: number) => Buffer }> = { randomBytes },
): Executor<"attempt"> | null {
  const capturedOptions = copyPlainDataRecord(options, ["paths", "settings"]);
  // 設定値の検査はDIの規則だけを使う。LinuxのDocker操作はDIの準備が資源発行前に拒否する。
  let isolationSettings: IsolationSettings;
  try {
    isolationSettings = captureIsolationSettings(
      capturedOptions?.settings as IsolationSettings,
    );
  } catch {
    return null;
  }
  const capturedPaths = copyPlainDataRecord(capturedOptions?.paths, ["tmp"]);
  if (
    !capturedPaths ||
    typeof capturedPaths.tmp !== "string" ||
    !capturedPaths.tmp ||
    /\0/u.test(capturedPaths.tmp)
  )
    return null;
  const paths = Object.freeze({ tmp: capturedPaths.tmp });
  const plan = prepareAttempt(random, request, paths);
  if (!plan) return null;

  const state: Pick<AttemptState, "controls"> = { controls: new WeakMap() };
  const lifecycle = createLifecycleControl();
  return Object.freeze({
    kind: "attempt" as const,
    recordProjection: Object.freeze({
      authContainerName: plan.authContainerName,
      providerContainerName: plan.providerContainerName,
      proxyContainerName: plan.proxyContainerName,
      internalNetworkName: plan.internalNetworkName,
      egressNetworkName: plan.egressNetworkName,
      ownershipLabel: plan.ownershipLabel,
      providerImageDigest: plan.providerImageDigest,
      proxyImageDigest: plan.proxyImageDigest,
      subscriptionOffering: plan.subscriptionOffering,
      operationMode: plan.operationMode,
      workspaceMountMode: plan.workspaceMountMode,
    }) satisfies AttemptRecordProjection,
    start: (input: StartInput<"attempt">) => {
      const {
        managementCapability: management,
        reference,
        acquireHomeLease: acquireWorkHomeLease,
        callbacks = {},
      } = input;
      try {
        const result = start(
          {
            ...state,
            acquireHomeLease: (bindingHash, homeSourcePath) =>
              acquireProviderHomeLock(
                bindingHash,
                path.dirname(homeSourcePath),
              ) as LockResult<HomeLease>,
            prepareIsolation: (request) =>
              prepareIsolation(request, isolationSettings),
            executeIsolation,
            callbacks,
          },
          plan,
          management,
          reference,
          lifecycle,
          acquireWorkHomeLease,
        );
        return result;
      } catch {
        lifecycle.finish();
        return createStartResult({
          status: "blocked",
          reason: "executor_attempt_start_failed_closed",
          recoveryId:
            parseAttemptRecoveryReference(
              readOwnDataProperty(reference, "recoveryId"),
            )?.token ?? null,
          cleanupConfirmed: false,
          manualRecoveryRequired: true,
        });
      }
    },
    cancel: (input: AttemptCancelInput) =>
      cancel(state, input.controlCapability, input.managementCapability),
    abandon: (
      input: Readonly<{
        recoveryCapability: unknown;
        managementCapability: unknown;
      }>,
    ) => abandon(state, input.recoveryCapability, input.managementCapability),
  });
}

/**
 * 解決済みの選定・実行内容とMountを固定ProviderのDocker計画へ結合する。
 *
 * @responsibility 両Providerの共通相関検査・資源命名・command構築を一箇所で行う。
 * @trace ARCH-000015
 * @input 乱数供給、確定した実行Requestと管理・一時所在。
 * @returns Providerで識別できる不変計画、または不成立時のnull。
 * @precondition 呼出し側が技術対象・選定・用途別内容を確定している。
 * @postcondition 既存の選定Identity・Mount条件とProvider差を保ち、Docker要求を発行しない。
 * @effect 乱数取得とRequestの不変化だけ。Seccomp・CLI・Directory実体は開始後のDI準備で確認する。
 * @failure 相関不一致や固定条件不足はnull、取得操作の例外は準備Ownerへ搬送する。
 * @internal 製品の呼出し元はcreateExecutorだけ。有限検証は同じPackageの内部構成を確認できる。
 * @invariant CLI固有計画はAI Adapterから取得し、Authorityを新設しない。
 * @boundary AI Adapterの固定仕様と、上位が確定した技術対象・Docker構成の接続境界。
 * @security 業務上の許可は上位が扱い、ここでは選定・実行内容・Mountの技術条件を維持する。
 * @concurrency 同期の技術構成だけを作り、Control表への登録・実行・保存を行わない。
 */
export function prepareAttempt(
  random: Readonly<{ randomBytes: (size: number) => Buffer }>,
  request: AttemptRequest,
  paths: DockerIsolationRuntimeOptions["paths"],
) {
  if (!request || typeof request !== "object" || types.isProxy(request))
    return null;
  const purpose = Object.getOwnPropertyDescriptor(request, "purpose")?.value;
  const requestKeys = [
    "kind",
    "purpose",
    "target",
    "selection",
    ...(purpose === "task"
      ? [
          "input",
          "taskRole",
          "additionalHosts",
          ...(Object.hasOwn(request, "taskWorkload") ? ["taskWorkload"] : []),
        ]
      : purpose === "advice"
        ? ["input", "additionalHosts", "allowedReferences"]
        : []),
  ];
  if (purpose !== "task" && purpose !== "advice") return null;
  const captured = copyPlainDataRecord(request, requestKeys);
  if (captured?.kind !== "attempt") return null;
  const rawTarget = captured.target;
  if (!rawTarget || typeof rawTarget !== "object" || types.isProxy(rawTarget))
    return null;
  const targetData = copyPlainDataRecord(rawTarget, [
    "operationId",
    "provider",
    "workspaceSourcePath",
    "temporarySourcePath",
    "providerHomeSourcePath",
    "providerHomeIdentityHash",
    "stableLogicalHomeBindingHash",
    ...(Object.hasOwn(rawTarget, "workspaceProtection")
      ? ["workspaceProtection"]
      : []),
    ...(Object.hasOwn(rawTarget, "reviewerMasks") ? ["reviewerMasks"] : []),
    ...(Object.hasOwn(rawTarget, "reviewerFileMaskSourcePath")
      ? ["reviewerFileMaskSourcePath"]
      : []),
    ...(Object.hasOwn(rawTarget, "workspaceSubmodules")
      ? ["workspaceSubmodules"]
      : []),
  ]);
  if (!targetData || paths.tmp !== targetData.temporarySourcePath) return null;
  for (const key of [
    "operationId",
    "provider",
    "workspaceSourcePath",
    "temporarySourcePath",
    "providerHomeSourcePath",
    "providerHomeIdentityHash",
    "stableLogicalHomeBindingHash",
  ])
    if (typeof targetData[key] !== "string") return null;
  let protection: Readonly<{ gitKind: "file" | "directory" }> | undefined;
  if (Object.hasOwn(targetData, "workspaceProtection")) {
    const value = copyPlainDataRecord(targetData.workspaceProtection, [
      "gitKind",
    ]);
    if (!value || (value.gitKind !== "file" && value.gitKind !== "directory"))
      return null;
    protection = Object.freeze({ gitKind: value.gitKind });
  }
  let reviewerMasks: AttemptRequest["target"]["reviewerMasks"];
  if (Object.hasOwn(targetData, "reviewerMasks")) {
    const raw = targetData.reviewerMasks;
    if (
      captured.purpose !== "task" ||
      captured.taskRole !== "reviewer" ||
      !protection ||
      !Array.isArray(raw) ||
      types.isProxy(raw) ||
      Object.getPrototypeOf(raw) !== Array.prototype ||
      Reflect.ownKeys(raw).length !== raw.length + 1
    )
      return null;
    const copied: NonNullable<typeof reviewerMasks>[number][] = [];
    for (let i = 0; i < raw.length; i++) {
      const mask = copyPlainDataRecord(readOwnDataProperty(raw, String(i)), [
        "relativePath",
        "kind",
      ]);
      if (
        !mask ||
        typeof mask.relativePath !== "string" ||
        (mask.kind !== "file" && mask.kind !== "directory")
      )
        return null;
      copied.push(
        Object.freeze({ relativePath: mask.relativePath, kind: mask.kind }),
      );
    }
    reviewerMasks = Object.freeze(copied);
  }
  // ファイルの覆いだけは空ファイルを読取り専用で重ねる。フォルダは空tmpfsで覆う。
  const reviewerFileMaskSourcePath = Object.hasOwn(
    targetData,
    "reviewerFileMaskSourcePath",
  )
    ? targetData.reviewerFileMaskSourcePath
    : undefined;
  if (
    (reviewerFileMaskSourcePath !== undefined &&
      (typeof reviewerFileMaskSourcePath !== "string" ||
        !path.isAbsolute(reviewerFileMaskSourcePath) ||
        !reviewerMasks)) ||
    (reviewerFileMaskSourcePath === undefined &&
      reviewerMasks?.some(({ kind }) => kind === "file"))
  )
    return null;
  let workspaceSubmodules: AttemptRequest["target"]["workspaceSubmodules"];
  if (Object.hasOwn(targetData, "workspaceSubmodules")) {
    const raw = targetData.workspaceSubmodules;
    if (
      captured.purpose !== "task" ||
      !protection ||
      !Array.isArray(raw) ||
      types.isProxy(raw) ||
      Object.getPrototypeOf(raw) !== Array.prototype ||
      Reflect.ownKeys(raw).length !== raw.length + 1
    )
      return null;
    const copied: NonNullable<typeof workspaceSubmodules>[number][] = [];
    for (let i = 0; i < raw.length; i++) {
      const child = copyPlainDataRecord(readOwnDataProperty(raw, String(i)), [
        "relativePath",
        "gitKind",
      ]);
      if (
        !child ||
        typeof child.relativePath !== "string" ||
        (child.gitKind !== "file" && child.gitKind !== "directory")
      )
        return null;
      copied.push(
        Object.freeze({
          relativePath: child.relativePath,
          gitKind: child.gitKind,
        }),
      );
    }
    workspaceSubmodules = Object.freeze(copied);
  }
  if (
    captured.purpose === "task" &&
    captured.taskRole === "reviewer" &&
    !reviewerMasks
  )
    return null;
  request = Object.freeze({
    ...captured,
    target: Object.freeze({
      ...targetData,
      ...(protection ? { workspaceProtection: protection } : {}),
      ...(reviewerMasks ? { reviewerMasks } : {}),
      ...(typeof reviewerFileMaskSourcePath === "string"
        ? { reviewerFileMaskSourcePath }
        : {}),
      ...(workspaceSubmodules ? { workspaceSubmodules } : {}),
    }),
  }) as AttemptRequest;
  const { target, selection: modelSelection } = request;
  const selection = parseModelSelection(modelSelection);
  if (!selection) return null;
  const provider = selection.provider;
  if (request.purpose !== "task" && request.purpose !== "advice") return null;
  const task = request.purpose === "task" ? request : null;
  const advice = request.purpose === "advice" ? request : null;
  if (selection.purpose !== (advice ? "advice" : "task")) return null;
  if (
    advice &&
    (readOwnDataProperty(advice, "additionalHosts") === undefined ||
      Object.hasOwn(advice, "command") ||
      Object.hasOwn(advice, "commandHash"))
  )
    return null;
  const policyInput = task?.additionalHosts ?? advice?.additionalHosts ?? null;
  const additionalHosts = policyInput;
  const operationMode = task
    ? ("isolated_task" as const)
    : ("workbench_advice" as const);
  const execution = resolveProviderExecution({
    provider,
    operationMode,
    executionSelection: selection,
    taskRole: task?.taskRole ?? null,
    adviceAllowedReferences: advice?.allowedReferences,
    ...(provider === "claude" ? { taskWorkload: task?.taskWorkload } : {}),
  });
  if (!execution) return null;
  const providerPlan = Object.freeze({
    status: "ready" as const,
    plan: execution,
    error: null,
  });
  const adviceAllowedReferences = execution.allowedReferences;
  const claude = execution.provider === "claude" ? execution : null;
  const capabilities = describeIsolationConfiguration(provider);
  const assets = capabilities.assets;
  const egress = capabilities.proxy;
  if (
    target.provider !== provider ||
    ("status" in execution && execution.status !== "candidate") ||
    ((task !== null || advice !== null) &&
      (!("modelIdentifier" in execution) ||
        selection.modelIdentifier !== execution.modelIdentifier ||
        !("identifierKind" in execution) ||
        selection.identifierKind !== execution.identifierKind)) ||
    execution.provider !== provider ||
    (task !== null && advice !== null) ||
    (task !== null && selection.purpose !== "task") ||
    (advice !== null &&
      (selection.purpose !== "advice" || !adviceAllowedReferences))
  ) {
    return null;
  }
  const suffix = createRandomHex(random, 8);
  const proxyToken = createRandomHex(random, 32);
  if (!suffix || !proxyToken) return null;
  const resourceNames = createResourceNames(
    provider,
    target.providerHomeIdentityHash,
    suffix,
  );
  if (!resourceNames) return null;
  const {
    internalNetworkName,
    egressNetworkName,
    proxyContainerName,
    authContainerName,
    providerContainerName,
    ownershipLabel,
  } = resourceNames;
  const providerImageDigest =
    advice && provider === "codex"
      ? describeIsolationConfiguration("codex").assets.alternateIdentity
          .fixedImageDigest
      : assets.fixedImageDigest;
  const proxyImageDigest = egress.imageDigest;
  const plan = {
    providerPlan,
    provider,
    operationId: target.operationId,
    executionSelection: selection,
    providerHomeSourcePath: target.providerHomeSourcePath,
    providerHomeIdentityHash: target.providerHomeIdentityHash,
    stableLogicalHomeBindingHash: target.stableLogicalHomeBindingHash,
    authContainerName,
    providerContainerName,
    proxyContainerName,
    internalNetworkName,
    egressNetworkName,
    ownershipLabel,
    providerImageDigest,
    proxyImageDigest,
    additionalHosts,
    subscriptionOffering: getAuthenticationDefinition(provider).offering,
    operationMode,
    taskRole: task?.taskRole ?? null,
    adviceAllowedReferences,
    providerInput: task?.input ?? advice?.input ?? null,
    workspaceSourcePath: task ? target.workspaceSourcePath : null,
    ...(reviewerMasks ? { reviewerMasks } : {}),
    ...(target.reviewerFileMaskSourcePath
      ? { reviewerFileMaskSourcePath: target.reviewerFileMaskSourcePath }
      : {}),
    ...(workspaceSubmodules ? { workspaceSubmodules } : {}),
    ...(target.workspaceProtection
      ? { workspaceProtection: target.workspaceProtection }
      : {}),
    workspaceMountMode: task
      ? task.taskRole === "executor"
        ? ("read_write" as const)
        : ("read_only" as const)
      : null,
  };
  const configuration = resolveIsolationCommandInput(
    {
      ...plan,
      ...(provider === "claude" && claude && "taskWorkload" in claude
        ? { taskWorkload: claude.taskWorkload }
        : {}),
    },
    target.temporarySourcePath,
    proxyToken,
    execution,
  );
  if (!configuration || paths.tmp !== target.temporarySourcePath) return null;
  const isolationRequest = createIsolationRequest(plan, configuration);
  if (!isolationRequest) return null;
  const completedPlan = {
    ...plan,
    additionalHosts: isolationRequest.proxy?.additionalHosts ?? null,
    isolationRequest,
    providerPlan,
  };
  if (!isAttemptPlanValid(completedPlan)) return null;
  return provider === "codex"
    ? Object.freeze({
        ...completedPlan,
        provider: "codex" as const,
        subscriptionOffering: getAuthenticationDefinition("codex").offering,
      })
    : Object.freeze({
        ...completedPlan,
        provider: "claude" as const,
        subscriptionOffering: getAuthenticationDefinition("claude").offering,
        taskWorkload:
          claude && "taskWorkload" in claude ? claude.taskWorkload : null,
      });
}

/**
 * Provider metadataの環境名へContainer内の固定Homeを結合する。
 * @responsibility 上位にContainer内Pathを組み立てさせない。
 * @trace ARCH-000004
 * @input name: 認証CLI metadataの追加Home環境名、または不使用のnull。
 * @returns 一項目の追加環境、空環境、または不正名のnull。
 * @precondition Providerの選択とmetadata取得は上位が所有する。
 * @postcondition 任意値を受け取らず固定Homeだけを生成する。
 * @effect N/A: 値構築だけ。
 * @failure 不正・予約済み技術環境名はnull。
 * @invariant nullを未知のProviderや欠測へ補完しない。
 * @boundary Provider metadataとContainer技術構成。
 * @security Proxy・HOME・TMPDIRの既存固定値を上書きしない。
 * @concurrency N/A: 純粋同期処理。
 */
function createAuthenticationEnvironment(
  name: string | null,
): Readonly<Record<string, string>> | null {
  if (name === null) return {};
  if (
    typeof name !== "string" ||
    !/^[A-Z][A-Z0-9_]*$/u.test(name) ||
    [
      "HOME",
      "TMPDIR",
      "HTTPS_PROXY",
      "HTTP_PROXY",
      "ALL_PROXY",
      "NO_PROXY",
    ].includes(name)
  )
    return null;
  return { [name]: "/provider-home" };
}

/**
 * 所定byte数のBufferから内部計画用のhex値を生成する。
 *
 * @responsibility 乱数取得結果の型と長さを確認する。
 * @trace ARCH-000008
 * @input state: 呼出し側の乱数Owner。bytes: 固定取得長。
 * @returns hex値、または型・長さ不一致に対するnull。
 * @precondition bytesは準備Ownerが8または32へ固定する。
 * @postcondition 取得結果を一回だけ検査し、受理時だけhexへ変換する。
 * @effect 呼出し側が所有する乱数生成を一回呼ぶ。Docker・Filesystem要求は発行しない。
 * @failure Buffer以外またはbyte長不一致をnullで拒否する。取得例外は呼出し側へ伝播する。
 * @invariant 不正な取得値を切詰め・補完しない。
 * @boundary 乱数OwnerとDocker準備値の間。
 * @security Proxy Tokenへ利用する値を公開結果やログへ渡さない。
 * @concurrency N/A: 同期取得だけでStoreを所有しない。
 */
function createRandomHex(
  state: Readonly<{ randomBytes: (size: number) => Buffer }>,
  bytes: number,
): string | null {
  const value = state.randomBytes(bytes);
  return Buffer.isBuffer(value) && value.byteLength === bytes
    ? value.toString("hex")
    : null;
}

/**
 * 照合済みIdentityと固定実行namespaceからDocker資源名を生成する。
 *
 * @responsibility 実行Identityの64桁hex検査、既存prefixと63文字上限を所有する。
 * @trace ARCH-000008
 * @input executionNamespace: 固定実行namespace。executionIdentityHash: 上位照合済みIdentity。suffix: 取得済み8byteのhex。
 * @returns 五資源名と所有label、または不正Identity・過大名に対するnull。
 * @precondition suffixは同じ準備Ownerの乱数検査に成功している。
 * @postcondition 実行名はIdentity Hash先頭16桁へ、他の資源とlabelはsuffixへ結合する。
 * @effect N/A: 局所文字列の生成だけを行う。
 * @failure 実行Identity形式不正または63文字を超える資源名をnullで拒否する。
 * @invariant 名前やlabelを実資源所有の証明として扱わない。
 * @boundary 準備IdentityとDocker資源名の間。
 * @security HashとsuffixからAuthorityを生成せず、削除許可にも利用しない。
 * @concurrency N/A: 同期計算であり資源の取得・排他を行わない。
 */
function createResourceNames(
  executionNamespace: string,
  executionIdentityHash: string,
  suffix: string,
): Readonly<{
  internalNetworkName: string;
  egressNetworkName: string;
  proxyContainerName: string;
  authContainerName: string;
  providerContainerName: string;
  ownershipLabel: string;
}> | null {
  if (executionNamespace !== "codex" && executionNamespace !== "claude")
    return null;
  const internalNetworkName = `crdd-internal-${suffix}`;
  const egressNetworkName = `crdd-egress-${suffix}`;
  const proxyContainerName = `crdd-proxy-${suffix}`;
  const authContainerName = `crdd-auth-${suffix}`;
  if (!/^[a-f0-9]{64}$/u.test(executionIdentityHash)) return null;
  const providerContainerName = `crdd-${executionNamespace}-${executionIdentityHash.slice(0, 16)}`;
  if (
    [
      internalNetworkName,
      egressNetworkName,
      proxyContainerName,
      authContainerName,
      providerContainerName,
    ].some((value) => value.length > 63)
  )
    return null;
  return {
    internalNetworkName,
    egressNetworkName,
    proxyContainerName,
    authContainerName,
    providerContainerName,
    ownershipLabel: `crdd.executor.runtime=${suffix}`,
  };
}

/**
 * Provider Homeの排他要求を一箇所で組み立てる。
 * @responsibility 同じ論理Homeの排他File名・Identityの唯一の生成元となり、Executorと上位の取得を同じ値へ結合する。
 * @trace ARCH-000008
 * @input bindingHash: 上位が確定した論理HomeのSHA-256。directory: Provider Homeの親Directory。
 * @returns 排他要求又は不正入力のnull。
 * @effect N/A: 値の組立てだけ。
 * @invariant File名・Identityの値は従来の`executor.provider-home.<hash>.lock`／`provider-home:<hash>`を維持する。
 * @security 入力形式だけを検査し、Directoryの実体確認は共通Lockが行う。
 */
export function readProviderHomeLockRequest(
  bindingHash: unknown,
  directory: unknown,
): LockRequest | null {
  if (
    typeof directory !== "string" ||
    typeof bindingHash !== "string" ||
    !/^[a-f0-9]{64}$/u.test(bindingHash)
  )
    return null;
  return Object.freeze({
    directory,
    name: `executor.provider-home.${bindingHash}.lock`,
    identity: `provider-home:${bindingHash}`,
  });
}

/**
 * 同じ論理Homeの既存OS排他を取得する。
 * @responsibility Provider Home排他の取得を一箇所で所有し、上位の取得も同じ要求を使う。
 * @trace ARCH-000008
 * @input bindingHash: 上位が確定した論理HomeのSHA-256。directory: Provider Homeの親Directory。acquire: 共通Lockの取得（既定は共通wx排他）。
 * @returns 保持中Lease又は固定理由付きの拒否。
 * @effect 既存Home親Directory内の固定Fileを共通wx排他で取得する。
 * @invariant 保存・Task判断・新しいLockを追加しない。
 */
export function acquireProviderHomeLock(
  bindingHash: unknown,
  directory: unknown,
  acquire: (request: LockRequest) => LockResult = acquireLock,
): LockResult {
  const request = readProviderHomeLockRequest(bindingHash, directory);
  return request
    ? acquire(request)
    : Object.freeze({
        status: "blocked",
        reason: "lock_input_invalid",
        reference: null,
        cleanupConfirmed: true,
        descriptorClosed: true,
      });
}

/**
 * 単段AI固有の固定構成を、用途を持たない共通DI入力へ投影する。
 * @responsibility 認証確認・Proxy・入力搬送の差を固定し、技術生涯は再実装しない。
 * @trace ARCH-000008
 * @input plan: 同じFactoryの元構成。c: 検査済み用途構成。
 * @returns 固定五資源と九操作。子Mountを安全に構成できない場合はnull。
 * @effect N/A: 値構築のみ。
 * @invariant 元の期限・環境・Mount・stdin・seccomp・initを維持する。
 */
function createIsolationRequest(
  plan: Omit<AttemptPlan, "isolationRequest">,
  c: DockerIsolationCommandInput,
): IsolationRequest | null {
  if (c.proxy.port !== 8080) throw Error("docker_isolation_proxy_port_invalid");
  const additionalHosts = c.proxy.additionalHosts ?? null;
  const environment: Record<string, string> = {
    HOME: "/provider-home",
    TMPDIR: "/tmp",
  };
  Object.assign(environment, c.execution.environment);
  const submoduleMounts: NonNullable<
    ReturnType<typeof buildWorkspaceSubmoduleMountPair>
  >[number][] = [];
  for (const { relativePath, gitKind } of plan.workspaceSubmodules ?? []) {
    const pair = buildWorkspaceSubmoduleMountPair(
      c.workspace?.sourcePath,
      relativePath,
      gitKind,
    );
    if (!pair) return null;
    submoduleMounts.push(...pair);
  }
  const auth = {
    kind: "container",
    key: "create_subscription_auth_probe",
    name: c.authenticationContainerName,
    ownershipLabel: c.ownershipLabel,
    image: c.executionImageDigest,
    argv: c.authentication.argv,
    environment: { HOME: "/provider-home", ...c.authentication.environment },
    mounts: [
      { source: c.homeSourcePath, target: "/provider-home", readOnly: true },
    ],
    network: null,
    networkAlias: null,
    user: "65534:65534",
    workingDirectory: null,
    entrypoint: null,
    tmpfsBytes: null,
    interactive: false,
    tty: false,
    init: false,
    seccomp: null,
  } as const satisfies IsolationRequest["resources"][number];
  const resources: IsolationRequest["resources"] = [
    auth,
    {
      ...auth,
      key: "create_provider",
      name: c.executionContainerName,
      argv: c.execution.argv,
      environment,
      network: "create_internal_network",
      workingDirectory: "/work",
      interactive: c.execution.interactive,
      init: c.execution.initRequired,
      seccomp: c.execution.seccompProfile,
      mounts: [
        { source: c.homeSourcePath, target: "/provider-home", readOnly: false },
        { source: c.temporarySourcePath, target: "/tmp", readOnly: false },
        ...(c.workspace
          ? [
              {
                source: c.workspace.sourcePath,
                target: "/work",
                readOnly: c.workspace.readOnly,
              },
            ]
          : []),
        // `.git`がフォルダなら空tmpfs、ファイルなら自身を読取り専用で重ねる。`.crdd`は空tmpfs。
        ...(c.workspace?.protection
          ? [
              c.workspace.protection.gitKind === "directory"
                ? ({ kind: "tmpfs", target: "/work/.git" } as const)
                : {
                    source: path.join(c.workspace.sourcePath, ".git"),
                    target: "/work/.git",
                    readOnly: true,
                  },
              { kind: "tmpfs", target: "/work/.crdd" } as const,
            ]
          : []),
        ...submoduleMounts,
        ...(plan.reviewerMasks ?? []).map(({ relativePath, kind }) =>
          kind === "directory"
            ? ({ kind: "tmpfs", target: `/work/${relativePath}` } as const)
            : {
                source: plan.reviewerFileMaskSourcePath as string,
                target: `/work/${relativePath}`,
                readOnly: true,
              },
        ),
      ],
    },
    {
      ...auth,
      key: "create_proxy",
      name: c.proxyContainerName,
      image: c.proxyImageDigest,
      argv: [],
      environment: {},
      mounts: [],
      network: "create_internal_network",
      networkAlias: "proxy",
      tmpfsBytes: 16_777_216,
    },
    {
      kind: "network",
      key: "create_internal_network",
      name: c.internalNetworkName,
      ownershipLabel: c.ownershipLabel,
      internal: true,
    },
    {
      kind: "network",
      key: "create_egress_network",
      name: c.egressNetworkName,
      ownershipLabel: c.ownershipLabel,
      internal: false,
    },
  ];
  const run = (
    key: string,
    resource: string,
    primary = false,
    detached = false,
  ): IsolationRequest["steps"][number] => ({
    key,
    action: "run",
    resource,
    mode: detached ? "detached" : "captured",
    stdin: primary ? plan.providerInput : null,
    timeoutMs: primary ? 300_000 : 10_000,
    stdoutLimitBytes: 1_048_576,
    stderrLimitBytes: 262_144,
    acceptedExitCodes: [0],
    deadlineOrigin: primary ? "started" : "request",
  });
  return freezeIsolationRequest({
    proxy: {
      resource: "create_proxy",
      clients: ["create_provider"],
      profile: c.proxy.profile as "codex" | "claude",
      token: c.proxy.token,
      additionalHosts,
      environmentMode: additionalHosts
        ? "all"
        : c.proxy.extendedProxyEnvironment
          ? "uppercase"
          : "https",
    },
    resources,
    steps: [
      {
        key: "create_subscription_auth_probe",
        action: "create",
        resource: "create_subscription_auth_probe",
        timeoutMs: 10_000,
      },
      run(
        "start_subscription_auth_probe_attached",
        "create_subscription_auth_probe",
      ),
      {
        key: "create_internal_network",
        action: "create",
        resource: "create_internal_network",
        timeoutMs: 10_000,
      },
      {
        key: "create_egress_network",
        action: "create",
        resource: "create_egress_network",
        timeoutMs: 10_000,
      },
      {
        key: "create_proxy",
        action: "create",
        resource: "create_proxy",
        timeoutMs: 10_000,
      },
      {
        key: "connect_proxy_egress",
        action: "connect",
        resource: "create_proxy",
        network: "create_egress_network",
        timeoutMs: 10_000,
      },
      {
        key: "create_provider",
        action: "create",
        resource: "create_provider",
        timeoutMs: 10_000,
      },
      run("start_proxy", "create_proxy", false, true),
      run("start_provider_attached", "create_provider", true),
    ],
    cleanupOrder: [
      "create_provider",
      "create_subscription_auth_probe",
      "create_proxy",
      "create_internal_network",
      "create_egress_network",
    ],
    setupTimeoutMs: 10_000,
    unreceiptedAbsence: "retain",
    verifyLabelAbsence: false,
  });
}

/**
 * 自分で構築した技術Requestを入力の可変参照から分離して固定する。
 * @responsibility 同じ試行の診断・実行・未開始回収へ一つの構成を渡す。
 * @trace ARCH-000008
 * @input Executorが組み立てた通常dataのRequest。
 * @returns 深く固定した一つのRequest。
 * @effect N/A: メモリ内の複製と凍結のみ。
 * @security Token・環境本文を公開結果へ投影しない。
 */
function freezeIsolationRequest(request: IsolationRequest): IsolationRequest {
  const copy = structuredClone(request);
  const freeze = (value: unknown): void => {
    if (!value || typeof value !== "object" || Object.isFrozen(value)) return;
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  };
  freeze(copy);
  return copy;
}

/**
 * 同じ有限入力からProvider仕様を一箇所で取得する。
 * @responsibility Task・Adviceの要求結合を共有し、Provider規則はAI Adapterへ委譲する。
 * @trace ARCH-000015
 * @input 用途・Provider・固定Model・推論強度・役割・作業量。
 * @returns 正規Provider計画又はnull。
 * @precondition 操作・選定・Packet相関は呼出しOwnerが確認する。
 * @effect N/A: 純粋な計画要求だけ。
 * @failure 未対応の選定・用途はnull。
 * @invariant 準備時と開始前照合で別の引数生成を持たない。
 * @boundary AI Adapter仕様とExecutorの一試行結合。
 * @security 実行Authority・本文を発行しない。
 * @concurrency N/A: 状態を持たない。
 */
export function resolveProviderExecution(
  plan: Pick<
    AttemptPlan,
    | "provider"
    | "executionSelection"
    | "operationMode"
    | "taskRole"
    | "taskWorkload"
  > &
    Readonly<{ adviceAllowedReferences?: unknown }>,
) {
  const purpose =
    plan.operationMode === "isolated_task"
      ? "task"
      : plan.operationMode === "workbench_advice"
        ? "advice"
        : null;
  if (!purpose) return null;
  const selected = resolveModelSelection({
    provider: plan.provider,
    modelIdentifier: plan.executionSelection.modelIdentifier,
    reasoningEffort: plan.executionSelection.reasoningEffort,
    purpose,
  });
  if (selected.status !== "resolved") return null;
  const capabilities = describeIsolationConfiguration(plan.provider);
  const locations =
    purpose === "advice" && capabilities.provider === "codex"
      ? capabilities.locations.alternate
      : capabilities.locations.primary;
  const modelSelection = {
    provider: selected.value.provider,
    modelIdentifier: selected.value.modelIdentifier,
    identifierKind: selected.value.identifierKind,
    reasoningEffort: selected.value.reasoningEffort,
  };
  const result =
    purpose === "advice"
      ? planExecution(
          {
            provider: plan.provider,
            purpose: "advice",
            modelSelection,
            allowedReferences: plan.adviceAllowedReferences,
          },
          locations,
        )
      : planExecution(
          {
            provider: plan.provider,
            purpose: "task",
            modelSelection,
            input: {
              provider: plan.provider,
              mode: "isolated_task",
              taskRole: plan.taskRole,
              effort: plan.executionSelection.reasoningEffort,
              ...(plan.provider === "claude"
                ? { taskWorkload: plan.taskWorkload }
                : {}),
            },
          },
          locations,
        );
  return result.status === "ready" ? result.plan : null;
}

/**
 * Provider仕様と用途固有の隔離条件を結合する。
 * @responsibility 用途・Role・固定ImageとMountの相関をExecutorで決め、Docker argvはDIへ委譲する。
 * @trace ARCH-000008
 * @input 元plan、確定tmp所在、同じ準備で一度生成したproxyToken。
 * @returns 正規技術構成又はnull。
 * @precondition 元操作・Capability・選定の意味は上位が検査する。
 * @postcondition DIへ本文・Authority・Recoveryを渡さない。
 * @effect N/A: 仕様と構成の値組立だけ。
 * @failure Provider仕様・用途相関又は固定構成の拒否はnull。
 * @invariant Provider規則はAI Adapter、用途構成はExecutor、Docker技術規則はDIが所有する。
 * @boundary 二つの専門OwnerとExecutorの一試行。
 * @security 構成検査を実行許可の代わりにしない。
 * @concurrency N/A: 共有状態なし。
 */
export function resolveIsolationCommandInput(
  plan: Omit<AttemptPlan, "isolationRequest">,
  tmpSourcePath: string,
  proxyToken: string,
  execution = resolveProviderExecution(plan),
): DockerIsolationCommandInput | null {
  if (
    !execution ||
    execution.provider !== plan.provider ||
    (plan.operationMode !== "isolated_task" &&
      plan.operationMode !== "workbench_advice")
  )
    return null;
  const purpose = plan.operationMode === "isolated_task" ? "task" : "advice";
  const authentication = getAuthenticationDefinition(plan.provider);
  const {
    assets,
    proxy,
    taskSeccompProfile: capabilitiesTaskSeccomp,
  } = describeIsolationConfiguration(plan.provider);
  const expectedImage =
    purpose === "advice" && plan.provider === "codex"
      ? describeIsolationConfiguration("codex").assets.alternateIdentity
          .fixedImageDigest
      : assets.fixedImageDigest;
  if (
    (plan.additionalHosts !== null &&
      (!Array.isArray(plan.additionalHosts) ||
        types.isProxy(plan.additionalHosts))) ||
    assets.fixedDigestImageRequired !== true ||
    plan.providerImageDigest !== expectedImage ||
    plan.proxyImageDigest !== proxy.imageDigest ||
    (purpose === "task"
      ? (plan.taskRole !== "executor" && plan.taskRole !== "reviewer") ||
        !plan.workspaceSourcePath ||
        plan.workspaceMountMode !==
          (plan.taskRole === "reviewer" ? "read_only" : "read_write") ||
        // 書込み可能な実行役は、Directでも`.git`・`.crdd`の読取り専用保護を必須とする。
        (plan.workspaceMountMode === "read_write" && !plan.workspaceProtection)
      : plan.taskRole !== null ||
        plan.workspaceSourcePath !== null ||
        plan.workspaceMountMode !== null)
  )
    return null;
  const token = proxyToken;
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/u.test(token)) return null;
  const authenticationEnvironment = createAuthenticationEnvironment(
    "homeEnvironmentVariable" in authentication
      ? authentication.homeEnvironmentVariable
      : null,
  );
  if (!authenticationEnvironment) return null;
  // Task用のCodex・Claudeは、Provider自身のbwrap隔離に必要な固定Seccompを共用する。
  const seccompProfile =
    purpose === "task"
      ? {
          sha256: capabilitiesTaskSeccomp.sha256,
          bytes: capabilitiesTaskSeccomp.bytes,
        }
      : null;
  const configuration: DockerIsolationCommandInput = {
    authenticationContainerName: plan.authContainerName,
    executionContainerName: plan.providerContainerName,
    proxyContainerName: plan.proxyContainerName,
    internalNetworkName: plan.internalNetworkName,
    egressNetworkName: plan.egressNetworkName,
    ownershipLabel: plan.ownershipLabel,
    executionImageDigest: plan.providerImageDigest,
    proxyImageDigest: plan.proxyImageDigest,
    homeSourcePath: plan.providerHomeSourcePath,
    temporarySourcePath: tmpSourcePath,
    workspace:
      purpose === "task" && plan.workspaceSourcePath
        ? {
            sourcePath: plan.workspaceSourcePath,
            readOnly: plan.workspaceMountMode === "read_only",
            ...(plan.workspaceProtection
              ? { protection: plan.workspaceProtection }
              : {}),
          }
        : null,
    authentication: {
      argv: authentication.statusArgv,
      environment: authenticationEnvironment,
    },
    execution: {
      argv: execution.argv,
      environment: execution.environment,
      interactive: true,
      initRequired:
        plan.provider === "codex" && plan.operationMode === "workbench_advice",
      seccompProfile,
    },
    proxy: {
      profile: plan.provider,
      token,
      port: proxy.containerPort,
      extendedProxyEnvironment: plan.provider === "codex",
      additionalHosts: plan.additionalHosts,
    },
  };
  const locations = [
    configuration.homeSourcePath,
    configuration.temporarySourcePath,
    ...(configuration.workspace ? [configuration.workspace.sourcePath] : []),
    ...(plan.reviewerFileMaskSourcePath
      ? [plan.reviewerFileMaskSourcePath]
      : []),
  ];
  if (
    locations.some(
      (value) =>
        typeof value !== "string" ||
        !path.isAbsolute(value) ||
        /[\0\r\n,]/u.test(value),
    )
  )
    return null;
  for (const payload of [
    configuration.authentication,
    configuration.execution,
  ]) {
    if (
      !Array.isArray(payload.argv) ||
      payload.argv.length > 256 ||
      payload.argv.some(
        (value) => typeof value !== "string" || value.includes("\0"),
      ) ||
      Object.keys(payload.environment).length > 64 ||
      Object.entries(payload.environment).some(
        ([name, value]) =>
          !/^[A-Z][A-Z0-9_]*$/u.test(name) ||
          [
            "HOME",
            "TMPDIR",
            "HTTPS_PROXY",
            "HTTP_PROXY",
            "ALL_PROXY",
            "NO_PROXY",
          ].includes(name) ||
          typeof value !== "string" ||
          value.includes("\0"),
      )
    )
      return null;
  }
  return configuration;
}

/**
 * 用途限定入力のdata propertyだけを一度捕捉する。
 * @responsibility Proxy・accessor・特殊prototype・余剰と欠測を拒否する。
 * @trace ARCH-000008
 * @input 未検査値と内部の固定Key集合。
 * @returns 凍結した浅い値又はnull。
 * @precondition Key集合はこのModule内の用途だけが定める。
 * @postcondition getterを実行せず元Objectから分離する。
 * @effect N/A: 同期の局所検査。
 * @failure reflection不能はnull。
 * @invariant Authorityを生成しない。
 * @boundary 一試行の入力捕捉内部。
 * @security 任意の継承値を実行入力へ昇格しない。
 * @concurrency N/A: 共有状態なし。
 */
function copyPlainDataRecord(value: unknown, keys: readonly string[]) {
  try {
    if (
      !value ||
      typeof value !== "object" ||
      types.isProxy(value) ||
      Array.isArray(value)
    )
      return null;
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return null;
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const actual = Reflect.ownKeys(descriptors);
    if (
      actual.length !== keys.length ||
      actual.some((k) => typeof k !== "string" || !keys.includes(k))
    )
      return null;
    const copy: Record<string, unknown> = Object.create(null);
    for (const key of keys) {
      const d = descriptors[key];
      if (
        !d ||
        !Object.hasOwn(d, "value") ||
        d.get !== undefined ||
        d.set !== undefined ||
        d.enumerable !== true
      )
        return null;
      copy[key] = d.value;
    }
    return Object.freeze(copy);
  } catch {
    return null;
  }
}

/**
 * 五項目の入力を固定し、モデルの対応条件はAI Adapterへ照会する。
 * @responsibility Objectの形と五項目投影を所有し、対応モデル・推論強度の規則を複製しない。
 * @trace ARCH-000015
 * @input 上位で完全選定を検査した後の技術投影。
 * @returns 凍結した技術選定又はnull。
 * @precondition 上位が完全選定Hash・設定世代・Authorityを別に検査する。
 * @postcondition 設定・Catalog・保存元情報をExecutorへ持ち込まない。
 * @effect N/A: 値検査のみ。
 * @failure 欠測・余剰・不正な用途相関はnull。
 * @invariant 成立を実行許可へ昇格しない。
 * @boundary 準備と開始で共有する技術入力。
 * @security Hashから完全選定や許可を推定しない。
 * @concurrency 元入力から分離する。
 */
export function parseModelSelection(value: unknown): ModelSelection | null {
  const v = copyPlainDataRecord(value, [
    "provider",
    "modelIdentifier",
    "identifierKind",
    "reasoningEffort",
    "purpose",
  ]);
  if (!v) return null;
  const resolved = resolveModelSelection({
    provider: v.provider,
    modelIdentifier: v.modelIdentifier,
    reasoningEffort: v.reasoningEffort,
    purpose: v.purpose,
  });
  if (
    resolved.status !== "resolved" ||
    resolved.value.provider !== v.provider ||
    resolved.value.modelIdentifier !== v.modelIdentifier ||
    resolved.value.reasoningEffort !== v.reasoningEffort ||
    resolved.value.purpose !== v.purpose ||
    resolved.value.identifierKind !== v.identifierKind
  )
    return null;
  return Object.freeze({
    provider: resolved.value.provider,
    modelIdentifier: resolved.value.modelIdentifier,
    identifierKind: resolved.value.identifierKind,
    reasoningEffort: resolved.value.reasoningEffort,
    purpose: resolved.value.purpose,
  });
}

/** 元回復参照の文法と非Authorityの相関だけを確認する。 */
function parseAttemptRecoveryReference(token: unknown) {
  if (typeof token !== "string") return null;
  const match =
    /^docker-task\.([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/u.exec(
      token,
    );
  return match
    ? {
        token,
        operationNonce: match[1],
      }
    : null;
}

/**
 * Object自身のdata propertyから値を読み取る。
 * @responsibility 開始参照のfield取得だけを行い、値の意味や保存成立は判断しない。
 * @trace ARCH-000008
 * @input 対象Objectと取得するfield名。
 * @returns 自身の値、又は欠測・accessor・取得不能の場合のundefined。
 * @effect N/A: Property descriptorの局所読取り。getterは呼ばない。
 * @invariant 新しい参照・Authorityを発行しない。
 * @boundary 上位が保存後に渡した参照と単発実行の開始検査。
 */
export function readOwnDataProperty(value: unknown, key: string): unknown {
  if (!value || typeof value !== "object") return undefined;
  try {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor && "value" in descriptor ? descriptor.value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * 開始前とDocker構成照合で共有する試行入力の基本条件を検査する。
 * @responsibility 選定・用途・Mount・資源Identity・Command外形を一箇所で検査する。
 * @trace ARCH-000008
 * @input Factoryが固定した一試行の技術構成。
 * @returns 全基本条件が成立する場合だけtrue。
 * @effect N/A: メモリ内の照合のみ。Home・Docker・保存を操作しない。
 * @boundary Executor準備済み入力と開始前の技術検査。
 * @invariant DIの技術Request検査、Authority、清掃成立の代わりにはしない。
 */
export function isAttemptPlanValid(plan: AttemptPlan): boolean {
  const resourceNames = [
    plan.authContainerName,
    plan.providerContainerName,
    plan.proxyContainerName,
    plan.internalNetworkName,
    plan.egressNetworkName,
  ];
  const isTaskPlan = plan.operationMode === "isolated_task";
  const isAdvicePlan = plan.operationMode === "workbench_advice";
  return (
    (plan.provider === "codex" || plan.provider === "claude") &&
    /^OP-[0-9]{6,}$/u.test(plan.operationId) &&
    parseModelSelection(plan.executionSelection)?.provider === plan.provider &&
    plan.subscriptionOffering ===
      getAuthenticationDefinition(plan.provider).offering &&
    (isTaskPlan || isAdvicePlan) &&
    (isTaskPlan
      ? (plan.taskRole === "executor" || plan.taskRole === "reviewer") &&
        typeof plan.providerInput === "string" &&
        plan.providerInput.length > 0 &&
        typeof plan.workspaceSourcePath === "string" &&
        plan.workspaceSourcePath.length > 0 &&
        plan.workspaceMountMode ===
          (plan.taskRole === "executor" ? "read_write" : "read_only")
      : isAdvicePlan
        ? plan.taskRole === null &&
          typeof plan.providerInput === "string" &&
          plan.providerInput.length > 0 &&
          plan.workspaceSourcePath === null &&
          plan.workspaceMountMode === null
        : false) &&
    resourceNames.every(
      (name) =>
        typeof name === "string" &&
        /^crdd-(?:auth|internal|egress|proxy|claude|codex)-[a-f0-9]{16}$/u.test(
          name,
        ),
    ) &&
    new Set(resourceNames).size === resourceNames.length &&
    typeof plan.ownershipLabel === "string" &&
    /^crdd\.executor\.runtime=[a-f0-9]{16}$/u.test(plan.ownershipLabel) &&
    [plan.providerImageDigest, plan.proxyImageDigest].every(
      (digest) =>
        typeof digest === "string" && /^sha256:[a-f0-9]{64}$/u.test(digest),
    ) &&
    /^[a-f0-9]{64}$/u.test(plan.providerHomeIdentityHash) &&
    /^[a-f0-9]{64}$/u.test(plan.stableLogicalHomeBindingHash) &&
    !!plan.isolationRequest &&
    Array.isArray(plan.isolationRequest.resources) &&
    plan.isolationRequest.resources.length === 5 &&
    Array.isArray(plan.isolationRequest.steps) &&
    plan.isolationRequest.steps.length === PURPOSES.length &&
    plan.isolationRequest.steps.every(
      (step, index) => step.key === PURPOSES[index],
    )
  );
}

/**
 * 値がExecutorの固定失敗理由か判定する。
 *
 * @responsibility 下位結果の未知文字列をOwner Registry由来の固定理由から分離する。
 * @trace ARCH-000008
 * @input value: unknown
 * @returns 固定Registryにexact一致する場合だけtrueを返す。
 * @precondition N/A: 任意の観測値を受け取る。
 * @postcondition trueの場合、値をAttemptFailureReasonとして扱える。
 * @effect N/A: 不変Registryを参照するだけである。
 * @failure N/A: 不正値はfalseへ閉じる。
 * @invariant prefix、正規表現または部分一致で理由を許可しない。
 * @boundary 下位Provider結果から公開Executor結果への診断境界。
 * @security 生出力または自由文を公開理由へ昇格しない。
 * @concurrency N/A: 共有状態を変更しない同期判定である。
 */
export function isAttemptFailureReason(
  value: unknown,
): value is AttemptFailureReason {
  return typeof value === "string" && BLOCKED_COMPLETION_REASONS.has(value);
}

/**
 * AI Adapterの内容検査と内容Hashの算出を一つの結果へまとめる。
 * @responsibility Task・Adviceの変換だけを行い、実行状態・通知・保存を変更しない。
 * @trace ARCH-000008
 * @input 同じ試行の内部構成と観測済みの出力。生出力は返さない。
 * @returns AI Adapterの検査結果と、成功時だけのHash・Byte数。
 * @effect N/A: メモリ内の内容検査とHash計算のみ。
 * @invariant 呼出しのタイミングと失敗の確定は実行Ownerが所有する。
 */
function parseAttemptOutput(
  plan: AttemptPlan,
  execution: NonNullable<IsolationCommandResult["observation"]>,
  stdoutBytes: number,
) {
  const result = parseProviderResult(
    plan.providerPlan,
    {
      stdout: execution.stdout,
      stderr: execution.stderr,
      exitCode: execution.status,
    },
    "with_summary",
  );
  return Object.freeze({
    result,
    resultSha256:
      result.status === "confirmed"
        ? createHash("sha256").update(execution.stdout, "utf8").digest("hex")
        : null,
    resultBytes: result.status === "confirmed" ? stdoutBytes : 0,
  });
}

/**
 * 一試行の開始成功・拒否を同じ入口で組み立てる。
 * @responsibility 結果の固定fieldと相関条件を所有し、Handle・Promiseを生成しない。
 * @trace ARCH-000008
 * @input 開始Ownerが確定した判別可能な入力と、準備・選択の既存補足値。
 * @returns 入力statusに対応する凍結結果。
 * @precondition 成功時のHandleとPromiseは同じ実行Ownerのものである。
 * @postcondition 拒否時は元回復参照と清掃不明の義務を保持し、成功時は同じPromiseを返す。
 * @effect N/A: 値の組立てと凍結のみ。
 * @failure 検査や起動の失敗判断は呼出しOwnerが確定する。
 * @invariant 開始成功をProvider実Process開始や清掃完了として扱わない。
 * @boundary 実行Ownerから利用側への開始結果。
 * @security 新しい実行許可を発行せず、回復参照を置換しない。
 * @concurrency 非同期処理を開始せず、Ownerが渡したPromiseを保持する。
 */
export function createStartResult(
  input: StartResultInput & Readonly<{ status: "blocked" }>,
): AttemptStartResult & Readonly<{ status: "blocked" }>;

export function createStartResult(
  input: StartResultInput & Readonly<{ status: "started" }>,
): AttemptStartResult & Readonly<{ status: "started" }>;

export function createStartResult(input: StartResultInput): AttemptStartResult;

export function createStartResult(input: StartResultInput): AttemptStartResult {
  const result =
    input.status === "started"
      ? {
          ...(input.preparationFailed === undefined
            ? {}
            : { preparationFailed: input.preparationFailed }),
          kind: "attempt" as const,
          status: "started" as const,
          reason: "executor_attempt_started" as const,
          controlCapability: input.controlCapability,
          completion: input.completion,
          operationId: input.operationId,
          recoveryId: input.recoveryId,
          dockerEffectStarted: true as const,
          providerRequestStarted: false as const,
          rawOutputReported: false as const,
          untrustedProviderTextReported: false as const,
          credentialAbsenceVerified: false as const,
          normalizedResult: null,
          normalizedResultReportedAfterCleanupOnly: true as const,
          hostPathReported: false as const,
          proxyCredentialReported: false as const,
        }
      : {
          ...(input.preparationFailed === undefined
            ? {}
            : { preparationFailed: input.preparationFailed }),
          kind: "attempt" as const,
          status: "blocked" as const,
          reason: input.reason,
          controlCapability: null,
          completion: null,
          operationId: null,
          recoveryId: input.recoveryId ?? null,
          cleanupConfirmed: input.cleanupConfirmed ?? false,
          manualRecoveryRequired:
            input.manualRecoveryRequired === true ||
            input.cleanupConfirmed !== true ||
            input.recoveryId != null,
          dockerEffectStarted: false as const,
          providerRequestStarted: false as const,
          normalizedResult: null,
          rawOutputReported: false as const,
          untrustedProviderTextReported: false as const,
          credentialAbsenceVerified: false as const,
          hostPathReported: false as const,
          proxyCredentialReported: false as const,
        };
  if (input.selection === undefined) return Object.freeze(result);
  return Object.freeze({
    ...result,
    selectionNotice: input.selection.notice,
    selectedModel: input.selection.model,
    selectedEffort: input.selection.effort,
  });
}

/**
 * 清掃後の一試行結果を組み立てる。
 * @responsibility 内容・観測・所見を公開できる共同条件を保持する。
 * @trace ARCH-000008
 * @input 終端状態、理由、操作IDと選定記録ID、元回復参照、実行Ownerの観測値。
 * @returns 明示されたCompletionResult契約を満たす凍結結果。
 * @precondition 内容と所見はAI Adapterの検査を通っている。
 * @postcondition 清掃不明・取消・失敗時は所見を返さず、是正許可を含めない。
 * @effect N/A: 結果の値だけを構築する。
 * @failure 清掃条件の欠測は既存の回復待ち結果へ閉じる。
 * @invariant 共有状態・保存・次試行の許可発行を所有しない。
 * @boundary 技術実行から信頼した上位への一時的な結果搬送。
 * @security 所見本文の保存・外部公開は上位が別に判断する。
 * @concurrency N/A: 同期の値構築のみ。
 */
export function createCompletionResult(
  input: CompletionResultInput,
): AttemptCompletionResult {
  const { status, reason, operationId, recoveryId } = input;
  const cleanupConfirmed =
    input.processTreeTerminationConfirmed &&
    input.containersAbsent &&
    input.networksAbsent &&
    input.homeLeaseReleased;
  return Object.freeze({
    kind: "attempt" as const,
    resourceSnapshot: input.resourceSnapshot ?? null,
    status: cleanupConfirmed ? status : ("blocked" as const),
    reason: cleanupConfirmed ? reason : "executor_attempt_cleanup_unconfirmed",
    operationId: operationId,
    recoveryId,
    manualRecoveryRequired: !cleanupConfirmed,
    dockerEffectStarted: true,
    providerRequestStarted: input.providerRequestStarted,
    cancellationRequested: input.cancellationRequested,
    processTreeTerminationConfirmed: input.processTreeTerminationConfirmed,
    containersAbsent: input.containersAbsent,
    networksAbsent: input.networksAbsent,
    homeLeaseReleased: input.homeLeaseReleased,
    cleanupConfirmed,
    resultSha256:
      cleanupConfirmed &&
      status === "completed" &&
      input.normalizedResult !== null
        ? input.resultSha256
        : null,
    resultBytes:
      cleanupConfirmed &&
      status === "completed" &&
      input.normalizedResult !== null
        ? input.resultBytes
        : 0,
    normalizedResult:
      cleanupConfirmed &&
      status === "completed" &&
      input.normalizedResult !== null
        ? input.normalizedResult
        : null,
    providerExecutionObservation:
      cleanupConfirmed &&
      status === "completed" &&
      input.normalizedResult !== null
        ? (input.providerExecutionObservation ?? null)
        : null,
    providerTurnObservation:
      cleanupConfirmed &&
      status === "completed" &&
      input.normalizedResult !== null
        ? (input.providerTurnObservation ?? null)
        : null,
    // 受理済み内容の使用量は、取消・後段の拒否でも消費済みの事実として清掃確認後に返す。
    providerUsageObservation: cleanupConfirmed
      ? (input.providerUsageObservation ?? null)
      : null,
    reviewFindings:
      cleanupConfirmed &&
      status === "completed" &&
      !input.cancellationRequested &&
      input.normalizedResult !== null &&
      "decision" in input.normalizedResult &&
      input.normalizedResult.decision === "changes_requested" &&
      input.reviewFindings?.length
        ? input.reviewFindings
        : null,
    subscriptionAuthConfirmed: input.subscriptionAuthConfirmed,
    rawOutputReported: false,
    untrustedProviderTextReported: false,
    credentialAbsenceVerified: false,
    hostPathReported:
      input.resourceSnapshot?.resources.some(
        (resource) => (resource.configuration.mounts?.length ?? 0) > 0,
      ) ?? false,
    proxyCredentialReported: false,
  });
}

/**
 * 下位の技術分類を公開用途別の理由へ投影する。
 *
 * @responsibility Docker Isolationの分類を再計算せず、Providerと用途の意味へ接続する。
 * @trace ARCH-000008
 * @input execution: 元の観測、purpose: 用途、provider: Provider、classified: 下位の技術分類。
 * @returns convertCommandResultの計算結果を返す。
 * @precondition 「execution: NonNullable<IsolationCommandResult["observation"]> | null、purpose: string、provider: "codex" | "claude"」がconvertCommandResultの入力契約を満たす。
 * @postcondition convertCommandResultの責務を完了した結果だけを返す。
 * @effect N/A: convertCommandResultは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure 技術分類に応じた固定の失敗理由を返す。非ゼロ終了なのに元の観測がなければ例外とする。
 * @invariant convertCommandResultは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security convertCommandResultはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: convertCommandResultは共有非同期状態を持たない同期処理である。
 */
export function convertCommandResult(
  execution: NonNullable<IsolationCommandResult["observation"]> | null,
  purpose: string,
  provider: "codex" | "claude",
  classified: IsolationCommandResult["classification"],
  providerPlan?: ExecutionPlan,
) {
  const isProvider = purpose === "start_provider_attached";
  if (classified.category === "deadline_exceeded")
    return Object.freeze({
      ok: false,
      reason: isProvider
        ? "provider_deadline_exceeded"
        : "docker_setup_deadline_exceeded",
    });
  if (classified.category === "output_limit_exceeded")
    return Object.freeze({
      ok: false,
      reason: "provider_output_limit_exceeded",
    });
  if (classified.category === "signalled")
    return Object.freeze({ ok: false, reason: "provider_process_signalled" });
  if (classified.category === "nonzero_exit") {
    if (execution === null)
      throw new Error("docker_command_classification_inconsistent");
    if (!isProvider)
      return Object.freeze({
        ok: false,
        reason: Object.hasOwn(SETUP_COMMAND_FAILURE_REASONS, purpose)
          ? SETUP_COMMAND_FAILURE_REASONS[
              purpose as keyof typeof SETUP_COMMAND_FAILURE_REASONS
            ]
          : "docker_setup_command_failed",
      });
    if (
      !providerPlan ||
      (providerPlan.status === "ready" &&
        providerPlan.plan.provider !== provider)
    )
      return Object.freeze({
        ok: false,
        reason: "provider_process_exit_nonzero",
      });
    const parsed = parseProviderResult(providerPlan, {
      stdout: execution.stdout,
      stderr: execution.stderr,
      exitCode: execution.status,
    });
    return Object.freeze({
      ok: false,
      reason:
        parsed.status === "blocked"
          ? parsed.reason
          : "provider_process_exit_nonzero",
      ...(parsed.claudeFailureOutput === undefined
        ? {}
        : { claudeFailureOutput: parsed.claudeFailureOutput }),
    });
  }
  return Object.freeze({
    ok: true,
    reason: "command_completed",
    stdoutBytes: classified.stdoutBytes,
  });
}

/**
 * 隔離構成を秘密を含まない設定診断へ投影する。
 * @responsibility 設定値だけを通知用データへ変換し、隔離の実成立を推定しない。
 * @trace ARCH-000008
 * @input 同じ試行の固定技術構成。
 * @returns 操作相関と設定項目だけを含む通知値。
 * @effect N/A: 値の投影のみ。通知の発行はexecuteが所有する。
 * @boundary 技術構成と上位へ渡す非秘密診断。
 * @security Command本文、Home Path、認証情報を返さない。
 */
export function createConfigurationNotice(
  plan: AttemptPlan,
): Extract<
  AttemptDiagnosticNotice,
  { event: "coordinator_provider_boundary_configured" }
> {
  const resource = plan.isolationRequest.resources.find(
    (candidate) =>
      candidate.key === "create_provider" && candidate.kind === "container",
  );
  const provider = resource?.kind === "container" ? resource : null;
  const codex =
    plan.providerPlan.status === "ready"
      ? plan.providerPlan.plan.boundary
      : null;
  return Object.freeze({
    event: "coordinator_provider_boundary_configured" as const,
    taskRole: plan.taskRole,
    provider: plan.provider,
    operationId: plan.operationId,
    approvalModeConfigured: codex?.approvalModeConfigured ?? "not_applicable",
    sandboxModeConfigured: codex?.sandboxModeConfigured ?? "not_applicable",
    workspaceMountModeConfigured: plan.workspaceMountMode,
    rootFilesystemReadOnlyConfigured: provider !== null,
    nonRootUserConfigured: provider?.user === "65534:65534",
    workdirConfigured: provider?.workingDirectory === "/work",
  });
}
