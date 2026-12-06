/**
 * 実行要求と公開状態の値契約を、副作用なしで扱う。
 * @responsibility 入力の捕捉・機密検査と、状態・公開結果の組立て及び整合確認。
 * @trace ARCH-000010
 * @trace ARCH-000014
 * @trace ARCH-000015
 */

import { createHash } from "node:crypto";
import { types } from "node:util";
import { inspectAiSelectionChoice } from "@qual-lab/crdd-configuration-model";
import {
  dockerProcessControllerPublicCompletionReasons,
  isResourceId,
} from "@qual-lab/crdd-execution-model";
import type {
  AttemptDiagnosticNotice,
  CompletionResult,
} from "@qual-lab/crdd-executor";
import type { TaskRunRequest } from "./types.ts";

/**
 * own Data Valueを決定する。
 *
 * @responsibility own Data Valueの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input value: unknown、key: string
 * @returns unknownを返す。
 * @precondition 「value: unknown、key: string」がownDataValueの入力契約を満たす。
 * @postcondition ownDataValueの責務を完了した結果だけを返す。
 * @effect N/A: ownDataValueは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure ownDataValueは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant ownDataValueは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security ownDataValueはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: ownDataValueは共有非同期状態を持たない同期処理である。
 */
export function ownDataValue(value: unknown, key: string): unknown {
  if (!value || typeof value !== "object") return undefined;
  try {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor && "value" in descriptor ? descriptor.value : undefined;
  } catch {
    return undefined;
  }
}

export const COORDINATOR_TASK_PROVIDER_PREPARATION_REASONS = Object.freeze({
  prepareFailed: "coordinator_task_provider_prepare_failed",
  modelSelectionInvalid: "coordinator_task_provider_model_selection_invalid",
  taskPacketInvalid: "coordinator_task_provider_task_packet_invalid",
  planInvalid: "coordinator_task_provider_plan_invalid",
  recoveryCorrelationInvalid:
    "coordinator_task_provider_recovery_correlation_invalid",
} as const);

export const coordinatorTaskPublicReasons = Object.freeze([
  "docker_environment_start_input_invalid",
  "docker_environment_start_boundary_unconfirmed",
  "docker_environment_start_observation_unknown",
  "docker_environment_start_unavailable",
  "docker_environment_start_request_unconfirmed",
  "docker_environment_start_timeout",
  "docker_environment_start_cancelled",
  "docker_environment_start_cleanup_unconfirmed",
  "coordinator_task_workspace_review_completed",
  "coordinator_task_workspace_borrowing_unavailable",
  "coordinator_task_workspace_unexpected_changes",
  ...Object.values(COORDINATOR_TASK_PROVIDER_PREPARATION_REASONS),
  ...dockerProcessControllerPublicCompletionReasons,
  "coordinator_task_cancellation_protocol_failed_cleanup_confirmed",
  "coordinator_task_cancellation_protocol_failed_cleanup_unknown",
  "coordinator_task_cancellation_receipt_invalid",
  "coordinator_task_cancelled_after_provider_cleanup",
  "coordinator_task_cancelled_before_independent_review",
  "coordinator_task_cancelled_before_stage_start",
  "coordinator_task_cancelled_during_external_send_authorization",
  "coordinator_task_cancelled_during_operation_creation",
  "coordinator_task_reviewer_coverage_incomplete",
  "coordinator_task_control_invalid",
  "coordinator_task_completed",
  "coordinator_task_docker_finalization_capability_missing",
  "coordinator_task_docker_recovery_finalization_unconfirmed",
  "coordinator_task_docker_recovery_handoff_state_invalid",
  "coordinator_task_docker_recovery_projection_invalid",
  "coordinator_task_execution_slate_unavailable",
  "coordinator_task_external_send_policy_unresolved",
  "coordinator_task_failed_closed",
  "coordinator_task_final_projection_failed_closed",
  "coordinator_task_git_object_format_unsupported",
  "coordinator_task_host_cleanup_intent_unconfirmed",
  "coordinator_task_host_cleanup_receipt_unconfirmed",
  "coordinator_task_host_generation_lock_activation_failed",
  "coordinator_task_host_generation_lock_cleanup_unknown_process_restart_required",
  "coordinator_task_host_generation_lock_not_ready",
  "coordinator_task_host_generation_lock_not_ready_cleanup_confirmed",
  "coordinator_task_host_generation_lock_protocol_failed_cleanup_confirmed",
  "coordinator_task_host_generation_lock_start_failed_cleanup_confirmed",
  "coordinator_task_host_generation_lock_unavailable",
  "coordinator_task_host_generation_lost_cleanup_confirmed",
  "coordinator_task_host_generation_lost_cleanup_unknown_process_restart_required",
  "coordinator_task_host_generation_protocol_failed_cleanup_confirmed",
  "coordinator_task_independent_review_not_approved",
  "coordinator_task_internal_outcome_invalid",
  "coordinator_task_operation_cleanup_outcome_invalid",
  "coordinator_task_operation_cleanup_unconfirmed",
  "coordinator_task_operation_creation_failed",
  "coordinator_task_operation_initialization_cleanup_unknown_process_restart_required",
  "coordinator_task_operation_initialization_failed_cleanup_confirmed",
  "coordinator_task_packet_issue_failed",
  "coordinator_task_process_completion_contract_invalid",
  "coordinator_task_process_completion_unconfirmed",
  "coordinator_task_process_restart_required",
  "coordinator_task_process_start_contract_invalid",
  "coordinator_task_process_start_failed",
  "coordinator_task_provider_failed",
  "coordinator_task_provider_home_observation_failed",
  "coordinator_task_read_projection_recognized_secret_rejected",
  "coordinator_task_recovery_correlation_invalid",
  "coordinator_task_remediation_recognized_secret_rejected",
  "coordinator_task_repository_binding_failed",
  "coordinator_task_repository_preflight_failed",
  "coordinator_task_request_invalid",
  "coordinator_task_result_observation_invalid",
  "coordinator_task_review_remediation_invalid",
  "coordinator_task_reviewer_read_projection_failed",
  "coordinator_task_scope_recognized_secret_rejected",
  "coordinator_task_selection_failed",
  "coordinator_task_selection_notice_unavailable",
  "coordinator_task_selection_slate_mismatch",
  "coordinator_task_stage_failed_closed",
  "coordinator_task_started",
  "coordinator_task_workload_split_required",
  "coordinator_task_workspace_materialization_failed",
  "docker_process_controller_recovery_conflict",
  "docker_process_controller_recovery_identity_mismatch",
  "docker_process_controller_recovery_observation_unknown",
  "docker_process_controller_recovery_unavailable",
  "provider_cancellation_grace_exceeded",
  "provider_cancellation_requested",
  "provider_operation_cancelled",
] as const);

/**
 * Coordinator Taskが公開できる理由を表す。
 *
 * @responsibility Task結果へ公開できる固定理由の型境界を所有する。
 * @trace ARCH-000004
 * @shape 固定Registry要素だけからなる文字列unionである。
 * @invariant 内部理由、自由文およびProvider生出力を含まない。
 * @boundary 下位Runtime結果からCoordinator Task公開結果への投影境界。
 * @security exactな固定値だけを許可する。
 * @compatibility 利用側は公開Registryに含まれる理由だけへ依存する。
 */
export type CoordinatorTaskPublicReason =
  (typeof coordinatorTaskPublicReasons)[number];

const coordinatorTaskPublicReasonSet = new Set<string>(
  coordinatorTaskPublicReasons,
);

/**
 * 未信頼の下位理由をCoordinator Taskの固定公開理由へ閉じる。
 *
 * @responsibility 公開可能なexact reasonと未知値の代替理由を分離する。
 * @trace ARCH-000004
 * @input value: 未信頼の下位理由、fallback: 呼出し境界が所有する固定代替理由。
 * @returns 登録済み理由または指定された固定代替理由。
 * @precondition fallbackがCoordinatorTaskPublicReasonである。
 * @postcondition 戻り値は常にCoordinator Task公開Registryの要素である。
 * @effect N/A: 入力と不変Registryだけを読み取る。
 * @failure 未知値は例外にせずfallbackへ閉じる。
 * @invariant 自由文、prefix一致だけの値およびProvider生出力を公開しない。
 * @boundary 下位Runtime結果からCoordinator Task公開結果への投影境界。
 * @security exact Registry一致だけを許可する。
 * @concurrency N/A: 不変集合を同期的に参照する。
 */
export function projectCoordinatorTaskPublicReason(
  value: unknown,
  fallback: CoordinatorTaskPublicReason,
): CoordinatorTaskPublicReason {
  return typeof value === "string" && coordinatorTaskPublicReasonSet.has(value)
    ? (value as CoordinatorTaskPublicReason)
    : fallback;
}

/**
 * Provider境界の設定と終了後の診断を表す。
 *
 * @responsibility 設定、一次失敗と清掃観測を区別して搬送する。
 * @trace ARCH-000008
 * @shape configuredとsettledの固定Event集合。
 * @invariant 設定や診断をEffect成立の根拠へ変換しない。
 * @boundary Runtimeから受動診断の利用側への搬送。
 * @security 秘密値、Pathや生出力を含めない。
 * @compatibility 診断失敗で処理結果を変更しない。
 */
export type ProviderBoundaryDiagnosticNotice =
  | Readonly<{
      event: "coordinator_task_stage_observed";
      taskRole: "executor" | "reviewer";
      provider: "codex" | "claude";
      operationId: string;
      taskAttempt: number;
      recoveryCorrelationId: string | null;
      diagnostic: TaskStageDiagnostic;
    }>
  | (AttemptDiagnosticNotice &
      Readonly<{
        taskAttempt: number | null;
        recoveryCorrelationId: string | null;
      }>);

/** 最初の編集・レビューを0とする試行内の周回番号。 @trace ARCH-000015 */
export function isTaskStageRound(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** Executor段階の非秘密診断。判定条件・実行許可・保存状態を所有しない。
 * @responsibility 申告Path件数と既存の型付き実行観測を保持する。
 * @trace ERB-IT-021
 */
type ExecutorStageResultDiagnostic = Readonly<{
  reportedPathCount: number | null;
  providerExecutionObservation: CompletionResult<"attempt">["providerExecutionObservation"];
}>;

/** 各試行の申告Path件数・実行観測又はレビュー分類だけを表す受動診断。
 * @responsibility 本文・Pathを複製せず、初回と限定是正の観測を分離する。
 * @trace ERB-IT-021
 */
export type TaskStageDiagnostic =
  | Readonly<{
      taskRole: "executor";
      result: ExecutorStageResultDiagnostic;
    }>
  | Readonly<{
      taskRole: "reviewer";
      decision: "approved" | "changes_requested";
      findingCount: number;
      categoryCounts: readonly number[];
    }>;

/** 段階診断の閉じたfieldと件数相関を検査する。採否・Authorityは変更しない。
 * @responsibility 自由文、余分field、欠測を成功観測へ変換しない。
 * @trace ERB-IT-021
 */
export function createTaskStageDiagnostic(
  raw:
    | Readonly<{
        taskRole: "executor";
        result: Parameters<typeof createExecutorStageResultDiagnostic>[0];
      }>
    | Readonly<{
        taskRole: "reviewer";
        decision: unknown;
        findingCount: unknown;
        categoryCounts: unknown;
      }>,
): TaskStageDiagnostic | null {
  const executor = snapshotPlainRecord(raw, new Set(["taskRole", "result"]));
  if (executor?.taskRole === "executor" && raw.taskRole === "executor") {
    const result = createExecutorStageResultDiagnostic(raw.result);
    return result ? Object.freeze({ taskRole: "executor", result }) : null;
  }
  const reviewer = snapshotPlainRecord(
    raw,
    new Set(["taskRole", "decision", "findingCount", "categoryCounts"]),
  );
  if (
    reviewer?.taskRole !== "reviewer" ||
    !["approved", "changes_requested"].includes(reviewer.decision as string) ||
    !Number.isSafeInteger(reviewer.findingCount) ||
    (reviewer.findingCount as number) < 0
  )
    return null;
  const counts = snapshotPlainArray<unknown>(reviewer.categoryCounts, 4);
  if (
    counts.status !== "ok" ||
    counts.value.length !== 4 ||
    !counts.value.every((n) => Number.isSafeInteger(n) && (n as number) >= 0)
  )
    return null;
  const categoryCounts = counts.value as number[];
  const total = categoryCounts.reduce((a, b) => a + b, 0);
  if (
    !Number.isSafeInteger(total) ||
    total !== reviewer.findingCount ||
    (reviewer.decision === "approved") !== (reviewer.findingCount === 0)
  )
    return null;
  return Object.freeze({
    taskRole: "reviewer",
    decision: reviewer.decision as "approved" | "changes_requested",
    findingCount: reviewer.findingCount as number,
    categoryCounts: Object.freeze([...categoryCounts]),
  });
}

/** 申告件数を検査し、型付き実行観測を本文・Path・余分fieldなしで渡す。
 * @responsibility Executor段階診断の値境界を所有する。
 * @trace ERB-IT-021
 */
function createExecutorStageResultDiagnostic(
  raw: Readonly<{
    reportedPathCount: unknown;
    providerExecutionObservation: CompletionResult<"attempt">["providerExecutionObservation"];
  }>,
): ExecutorStageResultDiagnostic | null {
  const value = snapshotPlainRecord(
    raw,
    new Set(["reportedPathCount", "providerExecutionObservation"]),
  );
  if (!value) return null;
  const count = value.reportedPathCount;
  if (
    count !== null &&
    (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0)
  )
    return null;
  return Object.freeze({
    reportedPathCount: count,
    providerExecutionObservation: raw.providerExecutionObservation,
  });
}

/**
 * 公開要求をgetter／Proxyなしで固定する。
 * @responsibility 旧Bundle入力と暗黙Context読取りを拒否する。
 * @trace ARCH-000004
 * @input 未信頼要求。
 * @returns 検証済み要求又はnull。
 * @precondition 認可は別途現在値で評価する。
 * @postcondition 配列と本文は独立Snapshot。
 * @effect なし。
 * @failure 不正・不足・過剰は拒否。
 * @invariant 送信確認なしでは実行しない。
 * @boundary Surface入力。
 * @security 本文をlogへ出力しない。
 * @concurrency 同期検査。
 */
export function inspectTaskRunRequest(raw: unknown): TaskRunRequest | null {
  const keys = [
    "requestId",
    "mode",
    "workType",
    "prompt",
    "contextReferences",
    "allowedPaths",
    "workspaceId",
  ];
  const r =
    snapshotPlainRecord(raw, new Set([...keys, "choice"])) ??
    snapshotPlainRecord(raw, new Set(keys));
  const refs = snapshotPlainArray<string>(r?.contextReferences, 1);
  const paths = snapshotPlainArray<string>(
    r?.allowedPaths,
    Number.MAX_SAFE_INTEGER,
  );
  const choice =
    r && Object.hasOwn(r, "choice")
      ? inspectAiSelectionChoice(r.choice)
      : undefined;
  if (
    !r ||
    Object.keys(r).length !== 7 + (Object.hasOwn(r, "choice") ? 1 : 0) ||
    !validIdentity(r.requestId) ||
    r.mode !== "workspace_edit" ||
    !(
      r.workType === null ||
      (typeof r.workType === "string" &&
        /^[a-z0-9][a-z0-9._-]*$/u.test(r.workType))
    ) ||
    (Object.hasOwn(r, "choice") && !choice) ||
    typeof r.prompt !== "string" ||
    r.prompt.trim().length === 0 ||
    refs.status !== "ok" ||
    refs.value.length !== 1 ||
    refs.value[0] !== "PROJECT_CONTEXT.md" ||
    paths.status !== "ok" ||
    paths.value.some(
      (p) => typeof p !== "string" || normalizeRepositoryRelativePath(p) !== p,
    ) ||
    new Set(paths.value).size !== paths.value.length ||
    paths.value.length === 0 ||
    !(
      r.workspaceId === null ||
      (typeof r.workspaceId === "string" &&
        /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(r.workspaceId))
    )
  )
    return null;
  return Object.freeze({
    requestId: r.requestId,
    mode: r.mode,
    workType: r.workType,
    prompt: r.prompt,
    contextReferences: refs.value,
    allowedPaths: paths.value,
    workspaceId: r.workspaceId,
    ...(choice
      ? {
          choice: Object.freeze({
            provider: choice.provider,
            model: choice.model,
            effort: choice.effort,
          }),
        }
      : {}),
  }) as TaskRunRequest;
}

/**
 * Plain Containerかを判定する。
 *
 * @responsibility Plain Containerの判定条件とtrue／false境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns value is objectを返す。
 * @precondition 「value: unknown」がisPlainContainerの入力契約を満たす。
 * @postcondition isPlainContainerの責務を完了した結果だけを返す。
 * @effect N/A: isPlainContainerは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure isPlainContainerは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant isPlainContainerは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security isPlainContainerはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: isPlainContainerは共有非同期状態を持たない同期処理である。
 */
export function isPlainContainer(value: unknown): value is object {
  try {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      types.isProxy(value)
    )
      return false;
    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
  } catch {
    return false;
  }
}

/**
 * 既存の要求相関用IDを同じ区切り・桁数で生成する。
 * @responsibility prefixと入力順、NUL区切り、SHA-256先頭40桁の保存契約を維持する。
 * @trace ARCH-000004
 * @input 既存の用途prefixと順序付き識別値。
 * @returns 既存形式の相関ID。Authorityではない。
 * @effect なし。入力だけをHash化する。
 * @invariant 区切り方式やUnicodeの正規化を変更しない。
 * @boundary Coordinator内部のIdentity値契約。
 */
export function createCoordinatorStableId(
  prefix: string,
  parts: readonly string[],
): string {
  return `${prefix}-${createHash("sha256").update(parts.join("\0")).digest("hex").slice(0, 40)}`;
}

/**
 * 既存の要求内容をSHA-256の全64桁で照合する。
 * @responsibility 相関IDの切詰めと内容Hashを混同しない。
 * @trace ARCH-000004
 * @input 呼出しOwnerが既存規則で構成した本文。
 * @returns 小文字16進64桁のHash。
 * @effect なし。保存・認可・外部実行は行わない。
 * @boundary Coordinator内部の内容照合。
 */
export function hashCoordinatorContent(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

/**
 * Identityが有効か判定する。
 *
 * @responsibility Identityの有効条件、拒否条件、判定結果境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns 共有Identityの形式が成立した場合だけ文字列へ型を絞る。
 * @precondition 「value: unknown」がvalidIdentityの入力契約を満たす。
 * @postcondition validIdentityの責務を完了した結果だけを返す。
 * @effect N/A: validIdentityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: validIdentityは独自の失敗分岐を所有しない。
 * @invariant validIdentityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: validIdentityはProcess内の同一Subsystemで完結する。
 * @security N/A: validIdentityはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: validIdentityは共有非同期状態を持たない同期処理である。
 */
const validIdentity = isResourceId;

export { validIdentity };

/**
 * Coordinator 回復 Identityかを判定する。
 *
 * @responsibility Coordinator 回復 Identityの判定条件とtrue／false境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns value is stringを返す。
 * @precondition 「value: unknown」がisCoordinatorRecoveryIdentityの入力契約を満たす。
 * @postcondition isCoordinatorRecoveryIdentityの責務を完了した結果だけを返す。
 * @effect N/A: isCoordinatorRecoveryIdentityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isCoordinatorRecoveryIdentityは独自の失敗分岐を所有しない。
 * @invariant isCoordinatorRecoveryIdentityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isCoordinatorRecoveryIdentityはProcess内の同一Subsystemで完結する。
 * @security N/A: isCoordinatorRecoveryIdentityはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: isCoordinatorRecoveryIdentityは共有非同期状態を持たない同期処理である。
 */
export function isCoordinatorRecoveryIdentity(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 512 &&
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/u.test(value)
  );
}

/**
 * 検証済みRepository Rootの保存Bindingを得る。
 * @responsibility 従来のstable(binding, root)と同じbyte列・長さを保つ。
 * @trace ARCH-000004
 * @input 検証済みのexact Root文字列。
 * @returns 既存形式のbinding ID。
 * @precondition 呼出側が今回要求の入力範囲を確定している。
 * @postcondition 確認できた値だけを返し、観測不能を成功へ変換しない。
 * @effect N/A: 純粋計算だけ。
 * @failure N/A: 固定文字列をHash化する。
 * @invariant 現在状態と履歴の観測を独立保持する。
 * @boundary Coordinator活動Ownerと内部Consumer。
 * @security 資格、内部Pathと保存Bindingを公開しない。
 * @concurrency 一回の要求を同期観測し、共有Cacheを持たない。
 */
export function deriveCoordinatorRepositoryBindingId(root: string): string {
  return `binding-${createHash("sha256").update(root).digest("hex").slice(0, 40)}`;
}

const executionAbortedGetter = Object.getOwnPropertyDescriptor(
  AbortSignal.prototype,
  "aborted",
)?.get;

/**
 * 実行・認証操作の取消値を組込みgetterだけで読む。
 * @responsibility APIと直接呼出しの双方で偽Signal・accessor実行を拒否する。
 * @trace ARCH-000010
 * @input signal: 任意の取消入力又は省略。
 * @returns 取消boolean、不正時null。省略はfalse。
 * @precondition N/A: 利用者定義Propertyを評価する前に呼ぶ。
 * @postcondition 入力のProxy／getterを実行しない。
 * @effect N/A: 局所値の検査だけ。
 * @failure brand・prototype・descriptor不正はnull。
 * @invariant 不正値を未取消へ丸めない。
 * @boundary 公開入力と実行Lifecycleの取消観測。
 * @security 偽のprototypeだけではAbortSignalとして受理しない。
 * @concurrency 待機後も同じ組込みgetterで現在値を読む。
 */
export function readExecutionCancellation(signal: unknown): boolean | null {
  if (signal === undefined) return false;
  if (
    !signal ||
    typeof signal !== "object" ||
    types.isProxy(signal) ||
    Object.getPrototypeOf(signal) !== AbortSignal.prototype ||
    Object.getOwnPropertyDescriptor(signal, "aborted") !== undefined ||
    !executionAbortedGetter
  )
    return null;
  try {
    return executionAbortedGetter.call(signal) as boolean;
  } catch {
    return null;
  }
}

/**
 * 入力JSON値をdata descriptorだけから独立コピーする。
 * @responsibility 保存codecに依存せず、既存入力の型・深度・未知実行Property拒否を維持する。
 * @trace ARCH-000014
 * @input value: 未信頼値、depth: 内部再帰位置。
 * @returns 入力と参照を共有しないJSON値。
 * @effect N/A: 入力観測と局所コピーだけ。
 * @failure Proxy、accessor、symbol、不正数、深度超過は例外。
 * @boundary Coordinatorの入力捕捉。保存SchemaやHashを生成しない。
 * @security getterやtoJSONを実行しない。
 */
export function snapshotJsonValue(value: unknown, depth = 0): unknown {
  if (depth > 32 || types.isProxy(value)) throw new Error("input_json_invalid");
  if (value === null || typeof value === "boolean" || typeof value === "string")
    return value;
  if (typeof value === "number" && Number.isSafeInteger(value))
    return Object.is(value, -0) ? 0 : value;
  if (!value || typeof value !== "object")
    throw new Error("input_json_invalid");
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const keys = Reflect.ownKeys(descriptors);
  if (
    keys.some((key) => typeof key !== "string") ||
    Object.values(descriptors).some(
      (descriptor) => !Object.hasOwn(descriptor, "value"),
    )
  )
    throw new Error("input_json_invalid");
  if (Array.isArray(value)) {
    const length = descriptors.length?.value;
    if (!Number.isSafeInteger(length) || keys.length !== length + 1)
      throw new Error("input_json_invalid");
    return Array.from({ length }, (_, index) => {
      const item = descriptors[String(index)];
      if (!item) throw new Error("input_json_invalid");
      return snapshotJsonValue(item.value, depth + 1);
    });
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null)
    throw new Error("input_json_invalid");
  return Object.fromEntries(
    Object.keys(descriptors)
      .sort()
      .map((key) => [
        key,
        snapshotJsonValue(descriptors[key]?.value, depth + 1),
      ]),
  );
}

/**
 * HostのFilesystemを参照せずRepository相対Pathを正規化する。
 *
 * @responsibility Repository Relative Pathの入力検証、正規化規則、不正値の拒否境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns string | nullを返す。
 * @precondition 「value: unknown」がnormalizeRepositoryRelativePathの入力契約を満たす。
 * @postcondition normalizeRepositoryRelativePathの責務を完了した結果だけを返す。
 * @effect N/A: normalizeRepositoryRelativePathは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: normalizeRepositoryRelativePathは独自の失敗分岐を所有しない。
 * @invariant normalizeRepositoryRelativePathは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: normalizeRepositoryRelativePathはProcess内の同一Subsystemで完結する。
 * @security N/A: normalizeRepositoryRelativePathはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: normalizeRepositoryRelativePathは共有非同期状態を持たない同期処理である。
 */
export function normalizeRepositoryRelativePath(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    /[\u0000-\u001f\u007f]/u.test(value)
  )
    return null;
  const normalized = value.replaceAll("\\", "/");
  if (
    normalized.startsWith("/") ||
    /^[A-Za-z]:($|\/)/u.test(normalized) ||
    normalized
      .split("/")
      .some((segment) => segment === "" || segment === "." || segment === "..")
  )
    return null;
  return normalized;
}

/**
 * repository Path Withinを決定する。
 *
 * @responsibility repository Path Withinの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input candidate: string、roots: readonly string[]
 * @returns repositoryPathWithinの計算結果を返す。
 * @precondition 「candidate: string、roots: readonly string[]」がrepositoryPathWithinの入力契約を満たす。
 * @postcondition repositoryPathWithinの責務を完了した結果だけを返す。
 * @effect N/A: repositoryPathWithinは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: repositoryPathWithinは独自の失敗分岐を所有しない。
 * @invariant repositoryPathWithinは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: repositoryPathWithinはProcess内の同一Subsystemで完結する。
 * @security N/A: repositoryPathWithinはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: repositoryPathWithinは共有非同期状態を持たない同期処理である。
 */
export function repositoryPathWithin(
  candidate: string,
  roots: readonly string[],
) {
  const normalizedCandidate = normalizeRepositoryRelativePath(candidate);
  if (normalizedCandidate === null) return false;
  const candidateKey = normalizedCandidate.toUpperCase();
  return roots.some((rootValue) => {
    const root = normalizeRepositoryRelativePath(rootValue);
    if (root === null) return false;
    const rootKey = root.toUpperCase();
    return candidateKey === rootKey || candidateKey.startsWith(`${rootKey}/`);
  });
}

/**
 * plain-data-snapshotで使用するData Descriptorの値契約を定義する。
 *
 * @responsibility Data DescriptorのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000014
 * @shape DataDescriptorが表すProperty、識別子およびRelationを型として固定する。
 * @invariant DataDescriptorで宣言した値と責務の対応を維持する。
 * @boundary N/A: DataDescriptorの宣言は外部境界を開かない。
 * @security DataDescriptorはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility DataDescriptorの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type DataDescriptor = PropertyDescriptor & { value: unknown };

/**
 * plain-data-snapshotで使用するPlain Array Snapshotの値契約を定義する。
 *
 * @responsibility Plain Array SnapshotのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000014
 * @shape PlainArraySnapshotが表すProperty、識別子およびRelationを型として固定する。
 * @invariant PlainArraySnapshotで宣言した値と責務の対応を維持する。
 * @boundary N/A: PlainArraySnapshotの宣言は外部境界を開かない。
 * @security PlainArraySnapshotはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility PlainArraySnapshotの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type PlainArraySnapshot<T> =
  | Readonly<{ status: "ok"; reason: null; value: readonly T[] }>
  | Readonly<{
      status: "blocked";
      reason:
        | "not_plain_array"
        | "array_length_invalid"
        | "array_length_exceeded"
        | "array_shape_invalid"
        | "array_input_invalid";
      value: null;
    }>;

/**
 * data Descriptorを決定する。
 *
 * @responsibility data Descriptorの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000014
 * @input descriptor: PropertyDescriptor | undefined、shouldBeEnumerable
 * @returns descriptor is DataDescriptorを返す。
 * @precondition 「descriptor: PropertyDescriptor | undefined、shouldBeEnumerable」がdataDescriptorの入力契約を満たす。
 * @postcondition dataDescriptorの責務を完了した結果だけを返す。
 * @effect N/A: dataDescriptorは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: dataDescriptorは独自の失敗分岐を所有しない。
 * @invariant dataDescriptorは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: dataDescriptorはProcess内の同一Subsystemで完結する。
 * @security dataDescriptorはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: dataDescriptorは共有非同期状態を持たない同期処理である。
 */
function dataDescriptor(
  descriptor: PropertyDescriptor | undefined,
  shouldBeEnumerable = true,
): descriptor is DataDescriptor {
  return Boolean(
    descriptor &&
      Object.hasOwn(descriptor, "value") &&
      descriptor.get === undefined &&
      descriptor.set === undefined &&
      (!shouldBeEnumerable || descriptor.enumerable === true),
  );
}

/**
 * Plain 記録を所有Snapshotへ変換する。
 *
 * @responsibility Plain 記録の取得範囲、plain-data制約、拒否境界を所有する。
 * @trace ARCH-000014
 * @input value: unknown、allowedKeys: ReadonlySet<K>
 * @returns Readonly<Record<K, unknown>> | nullを返す。
 * @precondition 「value: unknown、allowedKeys: ReadonlySet<K>」がsnapshotPlainRecordの入力契約を満たす。
 * @postcondition snapshotPlainRecordの責務を完了した結果だけを返す。
 * @effect N/A: snapshotPlainRecordは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure snapshotPlainRecordは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant snapshotPlainRecordは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: snapshotPlainRecordはProcess内の同一Subsystemで完結する。
 * @security snapshotPlainRecordはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: snapshotPlainRecordは共有非同期状態を持たない同期処理である。
 */
export function snapshotPlainRecord<const K extends string>(
  value: unknown,
  allowedKeys: ReadonlySet<K>,
  optionalKey?: K,
): Readonly<Record<K, unknown>> | null {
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
    const keys = Reflect.ownKeys(descriptors);
    const hasOptional =
      optionalKey !== undefined && Object.hasOwn(descriptors, optionalKey);
    if (
      keys.length !== allowedKeys.size + Number(hasOptional) ||
      keys.some(
        (key) =>
          typeof key !== "string" ||
          (!allowedKeys.has(key as K) && key !== optionalKey),
      )
    )
      return null;
    const snapshot = Object.create(null) as Record<K, unknown>;
    for (const key of allowedKeys) {
      const descriptor = descriptors[key];
      if (!dataDescriptor(descriptor)) return null;
      snapshot[key] = descriptor.value;
    }
    if (hasOptional && optionalKey !== undefined) {
      const descriptor = descriptors[optionalKey];
      if (!dataDescriptor(descriptor) || descriptor.value === undefined)
        return null;
      snapshot[optionalKey] = descriptor.value;
    }
    return Object.freeze(snapshot);
  } catch {
    return null;
  }
}

/**
 * Plain Arrayを所有Snapshotへ変換する。
 *
 * @responsibility Plain Arrayの取得範囲、plain-data制約、拒否境界を所有する。
 * @trace ARCH-000014
 * @input value: unknown、maximumLength: number
 * @returns PlainArraySnapshot<T>を返す。
 * @precondition 「value: unknown、maximumLength: number」がsnapshotPlainArrayの入力契約を満たす。
 * @postcondition snapshotPlainArrayの責務を完了した結果だけを返す。
 * @effect N/A: snapshotPlainArrayは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure snapshotPlainArrayは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant snapshotPlainArrayは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: snapshotPlainArrayはProcess内の同一Subsystemで完結する。
 * @security snapshotPlainArrayはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: snapshotPlainArrayは共有非同期状態を持たない同期処理である。
 */
export function snapshotPlainArray<T = unknown>(
  value: unknown,
  maximumLength: number,
): PlainArraySnapshot<T> {
  try {
    if (
      !value ||
      typeof value !== "object" ||
      types.isProxy(value) ||
      !Array.isArray(value) ||
      Object.getPrototypeOf(value) !== Array.prototype
    ) {
      return Object.freeze({
        status: "blocked",
        reason: "not_plain_array",
        value: null,
      });
    }
    const initialLength = Object.getOwnPropertyDescriptor(value, "length");
    if (
      !dataDescriptor(initialLength, false) ||
      !Number.isSafeInteger(initialLength.value) ||
      initialLength.value < 0
    )
      return Object.freeze({
        status: "blocked",
        reason: "array_length_invalid",
        value: null,
      });
    if (initialLength.value > maximumLength) {
      return Object.freeze({
        status: "blocked",
        reason: "array_length_exceeded",
        value: null,
      });
    }
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const keys = Reflect.ownKeys(descriptors);
    const currentLength = (
      descriptors as unknown as Record<string, PropertyDescriptor | undefined>
    ).length;
    if (
      keys.length !== initialLength.value + 1 ||
      !dataDescriptor(currentLength, false) ||
      currentLength.value !== initialLength.value
    ) {
      return Object.freeze({
        status: "blocked",
        reason: "array_shape_invalid",
        value: null,
      });
    }
    const snapshotItems: T[] = [];
    for (let index = 0; index < initialLength.value; index += 1) {
      const key = String(index);
      const descriptor = descriptors[key];
      if (!dataDescriptor(descriptor)) {
        return Object.freeze({
          status: "blocked",
          reason: "array_shape_invalid",
          value: null,
        });
      }
      snapshotItems.push(descriptor.value as T);
    }
    return Object.freeze({
      status: "ok",
      reason: null,
      value: Object.freeze(snapshotItems),
    });
  } catch {
    return Object.freeze({
      status: "blocked",
      reason: "array_input_invalid",
      value: null,
    });
  }
}

/**
 * JSON走査の次位置とnested重複keyの検出結果を保持する。
 *
 * @responsibility 再帰した値の走査位置と重複key有無を親走査へ返す。
 * @trace ARCH-000015
 * @shape nextIndexは消費した値の直後、hasDuplicateKeyは子孫を含む重複keyの有無。
 * @invariant 重複検出を上位へ伝播し、構文不正は本型でなくnullで返す。
 * @boundary JSON parser内の再帰走査だけで共有する非公開型。
 * @security 生文字列・key一覧・実行権限を結果へ含めない。
 * @compatibility 公開APIではなく、同じparser内の走査呼出しで利用する。
 */
type ScanResult = Readonly<{
  nextIndex: number;
  hasDuplicateKey: boolean;
}>;

const JSON_WHITESPACE = new Set([" ", "\t", "\r", "\n"]);
const HEX_DIGIT = /^[0-9a-f]$/iu;

/**
 * JSONで許可する空白だけを読み飛ばす。
 *
 * @responsibility 空白集合と走査位置の更新を所有する。
 * @trace ARCH-000015
 * @input rawと走査開始位置。
 * @returns 空白列直後の位置。末尾ならraw.length。
 * @precondition 開始位置は呼出し側のJSON走査位置である。
 * @postcondition 空白以外の最初の文字を消費しない。
 * @effect N/A: JSON文字列と呼出し内の走査値だけを扱う。
 * @failure N/A: 対象外文字は次の構文走査へ残す。
 * @invariant 空白集合をJSON仕様の4文字から拡張しない。
 * @boundary Provider共通のJSON構文解析。CLI完了・Task採否は利用側が判定する。
 * @security 生本文、認証情報やAuthorityを外部へ公開しない。
 * @concurrency N/A: 呼出しごとの同期走査で共有状態と資源を持たない。
 */
function skipWhitespace(raw: string, startIndex: number) {
  let nextIndex = startIndex;
  while (nextIndex < raw.length && JSON_WHITESPACE.has(raw[nextIndex] ?? ""))
    nextIndex += 1;
  return nextIndex;
}

/**
 * JSON文字列の終端とescape構文を走査する。
 *
 * @responsibility 引用符、制御文字、escapeとUnicode escapeの境界を検査する。
 * @trace ARCH-000015
 * @input rawと開始引用符の位置。
 * @returns 閉じ引用符の直後の位置、又は不正・未完了のnull。
 * @precondition 開始位置は文字列候補の先頭である。
 * @postcondition 成功時だけ閉じ引用符までを消費する。
 * @effect N/A: JSON文字列と呼出し内の走査値だけを扱う。
 * @failure 開始引用符なし、制御文字、不正escape、未終端はnull。
 * @invariant 本文を復号・保存せず走査位置だけを返す。
 * @boundary Provider共通のJSON構文解析。CLI完了・Task採否は利用側が判定する。
 * @security 生本文、認証情報やAuthorityを外部へ公開しない。
 * @concurrency N/A: 呼出しごとの同期走査で共有状態と資源を持たない。
 */
function scanString(raw: string, startIndex: number) {
  if (raw[startIndex] !== '"') return null;
  let nextIndex = startIndex + 1;
  while (nextIndex < raw.length) {
    const character = raw[nextIndex];
    if (character === '"') return nextIndex + 1;
    if (!character || character.charCodeAt(0) < 0x20) return null;
    if (character !== "\\") {
      nextIndex += 1;
      continue;
    }
    const escapeCharacter = raw[nextIndex + 1];
    if (!escapeCharacter || !'"\\/bfnrtu'.includes(escapeCharacter))
      return null;
    if (escapeCharacter !== "u") {
      nextIndex += 2;
      continue;
    }
    const hexadecimal = raw.slice(nextIndex + 2, nextIndex + 6);
    if (
      hexadecimal.length !== 4 ||
      ![...hexadecimal].every((value) => HEX_DIGIT.test(value))
    )
      return null;
    nextIndex += 6;
  }
  return null;
}

/**
 * JSON数値の構文に一致するprefixを走査する。
 *
 * @responsibility 符号・整数・小数・指数の字句境界を検査する。
 * @trace ARCH-000015
 * @input rawと数値候補の開始位置。
 * @returns 数値prefixの直後の位置、又は不一致のnull。
 * @precondition 親走査が後続の区切り又は文書末尾を検証する。
 * @postcondition 数値の後続文字を受理したとは主張しない。
 * @effect N/A: JSON文字列と呼出し内の走査値だけを扱う。
 * @failure 先頭から数値構文へ一致しない場合はnull。
 * @invariant 値への変換や有限性の業務判断を行わない。
 * @boundary Provider共通のJSON構文解析。CLI完了・Task採否は利用側が判定する。
 * @security 生本文、認証情報やAuthorityを外部へ公開しない。
 * @concurrency N/A: 呼出しごとの同期走査で共有状態と資源を持たない。
 */
function scanNumber(raw: string, startIndex: number) {
  const match = raw
    .slice(startIndex)
    .match(/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/u);
  return match ? startIndex + (match[0]?.length ?? 0) : null;
}

/**
 * JSON配列を再帰走査しnested重複keyを伝播する。
 *
 * @responsibility 要素間の区切り、終端と重複key検出結果の集約を所有する。
 * @trace ARCH-000015
 * @input rawと配列開始位置。
 * @returns 配列の次位置と重複key有無、又は不正のnull。
 * @precondition 呼出し元が開始文字を配列と判定している。
 * @postcondition 成功時は閉じ括弧の直後を返す。
 * @effect N/A: JSON文字列と呼出し内の走査値だけを扱う。
 * @failure 要素・区切り・終端の不正又は欠落はnull。
 * @invariant nested objectの重複keyを成功結果へ隠さない。
 * @boundary Provider共通のJSON構文解析。CLI完了・Task採否は利用側が判定する。
 * @security 生本文、認証情報やAuthorityを外部へ公開しない。
 * @concurrency N/A: 呼出しごとの同期走査で共有状態と資源を持たない。
 */
function scanArray(raw: string, startIndex: number): ScanResult | null {
  let nextIndex = skipWhitespace(raw, startIndex + 1);
  let hasDuplicateKey = false;
  if (raw[nextIndex] === "]")
    return Object.freeze({ nextIndex: nextIndex + 1, hasDuplicateKey });
  while (nextIndex < raw.length) {
    const scanned = scanValue(raw, nextIndex);
    if (!scanned) return null;
    hasDuplicateKey ||= scanned.hasDuplicateKey;
    nextIndex = skipWhitespace(raw, scanned.nextIndex);
    if (raw[nextIndex] === "]")
      return Object.freeze({ nextIndex: nextIndex + 1, hasDuplicateKey });
    if (raw[nextIndex] !== ",") return null;
    nextIndex = skipWhitespace(raw, nextIndex + 1);
  }
  return null;
}

/**
 * JSON objectを走査し復号したkeyの重複を検出する。
 *
 * @responsibility keyの復号、key/value区切りとnested重複の伝播を所有する。
 * @trace ARCH-000015
 * @input rawとobject開始位置。
 * @returns objectの次位置と重複key有無、又は不正のnull。
 * @precondition 呼出し元が開始文字をobjectと判定している。
 * @postcondition 同じ復号keyをescape表記の差で別keyとしない。
 * @effect N/A: JSON文字列と呼出し内の走査値だけを扱う。
 * @failure key復号、colon、値、区切り又は終端の不正はnull。
 * @invariant key集合は一つのobjectだけに閉じる。
 * @boundary Provider共通のJSON構文解析。CLI完了・Task採否は利用側が判定する。
 * @security 生本文、認証情報やAuthorityを外部へ公開しない。
 * @concurrency N/A: 呼出しごとの同期走査で共有状態と資源を持たない。
 */
function scanObject(raw: string, startIndex: number): ScanResult | null {
  const keys = new Set<string>();
  let nextIndex = skipWhitespace(raw, startIndex + 1);
  let hasDuplicateKey = false;
  if (raw[nextIndex] === "}")
    return Object.freeze({ nextIndex: nextIndex + 1, hasDuplicateKey });
  while (nextIndex < raw.length) {
    const keyEnd = scanString(raw, nextIndex);
    if (keyEnd === null) return null;
    let key: string;
    try {
      key = JSON.parse(raw.slice(nextIndex, keyEnd)) as string;
    } catch {
      return null;
    }
    if (keys.has(key)) hasDuplicateKey = true;
    keys.add(key);
    nextIndex = skipWhitespace(raw, keyEnd);
    if (raw[nextIndex] !== ":") return null;
    const scanned = scanValue(raw, skipWhitespace(raw, nextIndex + 1));
    if (!scanned) return null;
    hasDuplicateKey ||= scanned.hasDuplicateKey;
    nextIndex = skipWhitespace(raw, scanned.nextIndex);
    if (raw[nextIndex] === "}")
      return Object.freeze({ nextIndex: nextIndex + 1, hasDuplicateKey });
    if (raw[nextIndex] !== ",") return null;
    nextIndex = skipWhitespace(raw, nextIndex + 1);
  }
  return null;
}

/**
 * JSON値の先頭文字から対応する字句走査へ分岐する。
 *
 * @responsibility object・配列・文字列・literal・数値の走査結果を統一する。
 * @trace ARCH-000015
 * @input rawと値候補の走査開始位置。
 * @returns 値の次位置と重複key有無、又は不正のnull。
 * @precondition 文書全体の末尾判定は公開parserが所有する。
 * @postcondition 先行空白だけを読み飛ばし一つの値を走査する。
 * @effect N/A: JSON文字列と呼出し内の走査値だけを扱う。
 * @failure 対応しない字句又は下位走査の不正はnull。
 * @invariant 部分値の成功を文書全体の受理に昇格しない。
 * @boundary Provider共通のJSON構文解析。CLI完了・Task採否は利用側が判定する。
 * @security 生本文、認証情報やAuthorityを外部へ公開しない。
 * @concurrency N/A: 呼出しごとの同期走査で共有状態と資源を持たない。
 */
function scanValue(raw: string, startIndex: number): ScanResult | null {
  const nextIndex = skipWhitespace(raw, startIndex);
  const character = raw[nextIndex];
  if (character === "{") return scanObject(raw, nextIndex);
  if (character === "[") return scanArray(raw, nextIndex);
  if (character === '"') {
    const stringEnd = scanString(raw, nextIndex);
    return stringEnd === null
      ? null
      : Object.freeze({ nextIndex: stringEnd, hasDuplicateKey: false });
  }
  for (const literal of ["true", "false", "null"]) {
    if (raw.startsWith(literal, nextIndex))
      return Object.freeze({
        nextIndex: nextIndex + literal.length,
        hasDuplicateKey: false,
      });
  }
  const numberEnd = scanNumber(raw, nextIndex);
  return numberEnd === null
    ? null
    : Object.freeze({ nextIndex: numberEnd, hasDuplicateKey: false });
}

/**
 * 重複keyと余剰文字のないJSON文書だけを構造化する。
 *
 * @responsibility 事前走査とJSON.parseを接続し曖昧な文書を拒否する。
 * @trace ARCH-000015
 * @input 未信頼のJSON文字列raw。
 * @returns 構造化値、又は不正のnull。JSON literal nullもnullとなる。
 * @precondition 容量制限は利用側が用途ごとに確認する。
 * @postcondition 重複key、BOM、余剰文字のある文書を返さない。
 * @effect N/A: JSON文字列と呼出し内の走査値だけを扱う。
 * @failure 空文書、構文不正、重複key、BOM、末尾データとJSON.parse失敗はnull。
 * @invariant 純粋な解析結果を実行許可・Provider成功へ読み替えない。
 * @boundary Provider共通のJSON構文解析。CLI完了・Task採否は利用側が判定する。
 * @security 生本文、認証情報やAuthorityを外部へ公開しない。
 * @concurrency N/A: 呼出しごとの同期走査で共有状態と資源を持たない。
 */
export function parseUnambiguousJsonDocument(raw: string) {
  if (raw.length === 0 || raw.charCodeAt(0) === 0xfeff) return null;
  const scanned = scanValue(raw, 0);
  if (
    !scanned ||
    scanned.hasDuplicateKey ||
    skipWhitespace(raw, scanned.nextIndex) !== raw.length
  ) {
    return null;
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

const FIXED_FORMAT_SECRET_PATTERN =
  /-----BEGIN (?:(?:RSA|EC|OPENSSH|DSA|ENCRYPTED) )?PRIVATE KEY-----|\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{32,}\b|\bgithub_pat_[A-Za-z0-9_]{32,}\b|\bglpat-[A-Za-z0-9_-]{20,}\b|\bsk-(?:ant-)?[A-Za-z0-9_-]{20,}\b|\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/u;

const PATH_SEGMENT_ASSIGNMENT_PATTERN =
  /^(?:"([A-Za-z][A-Za-z0-9_-]{0,127})"|'([A-Za-z][A-Za-z0-9_-]{0,127})'|([A-Za-z][A-Za-z0-9_-]{0,127}))\s*[:=]\s*(?:"([^"\r\n]{1,4096})"|'([^'\r\n]{1,4096})'|([^\r\n]{1,4096}))$/u;

const NAMED_SECRET_ASSIGNMENT_PATTERN =
  /(?:^|[\s,{;/"'`>])(?:"([A-Za-z][A-Za-z0-9_-]{0,127})"|'([A-Za-z][A-Za-z0-9_-]{0,127})'|([A-Za-z_$][A-Za-z0-9_$]*(?:(?:\?\.|\.)[A-Za-z_$][A-Za-z0-9_$]*|(?:\?\.)?\[\s*(?:"[A-Za-z0-9_-]{1,128}"|'[A-Za-z0-9_-]{1,128}'|[A-Za-z_$][A-Za-z0-9_$]*|[0-9]{1,10})\s*\])*))\s*[:=]\s*(?:"([^"\r\n]{1,4096})"|'([^'\r\n]{1,4096})'|([^\s,;}{]{1,4096}))/gu;

const EMBEDDED_NAMED_SECRET_PATTERN =
  /\/([A-Za-z][A-Za-z0-9_-]{0,127})\s*[:=]\s*(?:"([^"\r\n]{1,4096})"|'([^'\r\n]{1,4096})'|([A-Za-z0-9_!@#$%^&*+=.-]{1,4096}))/gu;

const EXAMPLE_VALUE_PATTERN =
  /^(?:example(?:[-_].*)?|sample(?:[-_].*)?|dummy(?:[-_].*)?|placeholder(?:[-_].*)?|redacted|replace[-_]?me|not[-_]?a[-_]?secret|test[-_]?only|your[-_].*(?:here)?|x{8,}|\*{8,}|<[^>]+>)$/iu;

const SECRET_KEY_SUFFIX =
  /(?:^|_)(?:password|passwd|pwd|client_secret|api_key|apikey|access_token|accesstoken|refresh_token|refreshtoken|session_token|sessiontoken|auth_token|authtoken|private_key|privatekey|secret_access_key|secret_key)$/u;

const SOURCE_IDENTIFIER_PATTERN = /^[A-Za-z_$][A-Za-z_$]*$/u;

const STANDARD_IDENTIFIER_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$]*$/u;

const MEMBER_EXPRESSION_PATTERN =
  /^[A-Za-z_$][A-Za-z0-9_$]*(?:(?:\?\.|\.)[A-Za-z_$][A-Za-z0-9_$]*|(?:\?\.)?\[\s*(?:"[A-Za-z0-9_-]{1,128}"|'[A-Za-z0-9_-]{1,128}'|[A-Za-z_$][A-Za-z0-9_$]*|[0-9]{1,10})\s*\])+$/u;

const CALL_EXPRESSION_PATTERN =
  /^[A-Za-z_$][A-Za-z0-9_$]*(?:(?:\?\.|\.)[A-Za-z_$][A-Za-z0-9_$]*|(?:\?\.)?\[\s*(?:"[A-Za-z0-9_-]{1,128}"|'[A-Za-z0-9_-]{1,128}'|[A-Za-z_$][A-Za-z0-9_$]*|[0-9]{1,10})\s*\])*\([^\r\n]{0,1024}\)$/u;

const SENSITIVE_BASENAMES = new Set([
  ".env",
  ".netrc",
  ".npmrc",
  ".pypirc",
  "credentials.json",
  ".git-credentials",
  "id_ed25519",
  "id_rsa",
  "application_default_credentials.json",
  "secrets.json",
  "secrets.yaml",
  "secrets.yml",
  "service-account.json",
]);

const SENSITIVE_EXTENSIONS = new Set([".key", ".p12", ".pfx"]);

const NON_SECRET_ENV_SUFFIXES = new Set([".example", ".sample", ".template"]);

const SOURCE_CODE_EXTENSIONS = new Set([
  ".cjs",
  ".cts",
  ".js",
  ".mjs",
  ".mts",
  ".ts",
]);

/**
 * Fromを表示文字列へ変換する。
 *
 * @responsibility Fromの入力値、文字列表現、機密を含めない結果境界を所有する。
 * @trace ARCH-000014
 * @input value: string | Uint8Array
 * @returns textFromの計算結果を返す。
 * @precondition 「value: string | Uint8Array」がtextFromの入力契約を満たす。
 * @postcondition textFromの責務を完了した結果だけを返す。
 * @effect N/A: textFromは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: textFromは独自の失敗分岐を所有しない。
 * @invariant textFromは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: textFromはProcess内の同一Subsystemで完結する。
 * @security textFromはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: textFromは共有非同期状態を持たない同期処理である。
 */
function textFrom(value: string | Uint8Array) {
  return typeof value === "string"
    ? value
    : Buffer.from(value).toString("utf8");
}

/**
 * secret Key Nameを決定する。
 *
 * @responsibility secret Key Nameの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000014
 * @input value: string
 * @returns secretKeyNameの計算結果を返す。
 * @precondition 「value: string」がsecretKeyNameの入力契約を満たす。
 * @postcondition secretKeyNameの責務を完了した結果だけを返す。
 * @effect N/A: secretKeyNameは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: secretKeyNameは独自の失敗分岐を所有しない。
 * @invariant secretKeyNameは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: secretKeyNameはProcess内の同一Subsystemで完結する。
 * @security secretKeyNameはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: secretKeyNameは共有非同期状態を持たない同期処理である。
 */
function secretKeyName(value: string) {
  const normalized = value
    .replace(/([a-z0-9])([A-Z])/gu, "$1_$2")
    .replaceAll("-", "_")
    .toLowerCase();
  return SECRET_KEY_SUFFIX.test(normalized);
}

/**
 * assignment Keyを決定する。
 *
 * @responsibility assignment Keyの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000014
 * @input doubleQuotedKey: string | undefined、singleQuotedKey: string | undefined、target: string | undefined
 * @returns assignmentKeyの計算結果を返す。
 * @precondition 「doubleQuotedKey: string | undefined、singleQuotedKey: string | undefined、target: string | undefined」がassignmentKeyの入力契約を満たす。
 * @postcondition assignmentKeyの責務を完了した結果だけを返す。
 * @effect N/A: assignmentKeyは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: assignmentKeyは独自の失敗分岐を所有しない。
 * @invariant assignmentKeyは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: assignmentKeyはProcess内の同一Subsystemで完結する。
 * @security assignmentKeyはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: assignmentKeyは共有非同期状態を持たない同期処理である。
 */
function assignmentKey(
  doubleQuotedKey: string | undefined,
  singleQuotedKey: string | undefined,
  target: string | undefined,
) {
  if (doubleQuotedKey !== undefined) return doubleQuotedKey;
  if (singleQuotedKey !== undefined) return singleQuotedKey;
  if (!target) return "";
  const bracket = target.match(/\[\s*["']([A-Za-z0-9_-]{1,128})["']\s*\]$/u);
  if (bracket?.[1]) return bracket[1];
  const segments = target.replaceAll("?.", ".").split(".");
  return segments.at(-1) ?? "";
}

/**
 * source Indirectionを決定する。
 *
 * @responsibility source Indirectionの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000014
 * @input value: string、isSourceFileContext: boolean
 * @returns sourceIndirectionの計算結果を返す。
 * @precondition 「value: string、isSourceFileContext: boolean」がsourceIndirectionの入力契約を満たす。
 * @postcondition sourceIndirectionの責務を完了した結果だけを返す。
 * @effect N/A: sourceIndirectionは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: sourceIndirectionは独自の失敗分岐を所有しない。
 * @invariant sourceIndirectionは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: sourceIndirectionはProcess内の同一Subsystemで完結する。
 * @security sourceIndirectionはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: sourceIndirectionは共有非同期状態を持たない同期処理である。
 */
function sourceIndirection(value: string, isSourceFileContext: boolean) {
  const expression = value.replace(/!+(?=(?:\?\.|\.|\[))/gu, "");
  const withoutTerminalAssertion = expression.endsWith("!")
    ? expression.slice(0, -1)
    : null;
  return (
    expression.startsWith("${") ||
    (isSourceFileContext
      ? STANDARD_IDENTIFIER_PATTERN.test(expression)
      : SOURCE_IDENTIFIER_PATTERN.test(expression)) ||
    MEMBER_EXPRESSION_PATTERN.test(expression) ||
    CALL_EXPRESSION_PATTERN.test(expression) ||
    (withoutTerminalAssertion !== null &&
      ((isSourceFileContext &&
        STANDARD_IDENTIFIER_PATTERN.test(withoutTerminalAssertion)) ||
        MEMBER_EXPRESSION_PATTERN.test(withoutTerminalAssertion) ||
        CALL_EXPRESSION_PATTERN.test(withoutTerminalAssertion)))
  );
}

/**
 * Recognized Secret Path Segmentを含むか判定する。
 *
 * @responsibility Recognized Secret Path Segmentの探索範囲、包含条件、判定結果境界を所有する。
 * @trace ARCH-000014
 * @input segment: string
 * @returns containsRecognizedSecretPathSegmentの計算結果を返す。
 * @precondition 「segment: string」がcontainsRecognizedSecretPathSegmentの入力契約を満たす。
 * @postcondition containsRecognizedSecretPathSegmentの責務を完了した結果だけを返す。
 * @effect N/A: containsRecognizedSecretPathSegmentは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: containsRecognizedSecretPathSegmentは独自の失敗分岐を所有しない。
 * @invariant containsRecognizedSecretPathSegmentは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: containsRecognizedSecretPathSegmentはProcess内の同一Subsystemで完結する。
 * @security containsRecognizedSecretPathSegmentはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: containsRecognizedSecretPathSegmentは共有非同期状態を持たない同期処理である。
 */
export function containsRecognizedSecretPathSegment(segment: string) {
  if (containsRecognizedSecretText(segment)) return true;
  const match = PATH_SEGMENT_ASSIGNMENT_PATTERN.exec(segment);
  if (!match) return false;
  const key = match[1] ?? match[2] ?? match[3] ?? "";
  if (!secretKeyName(key)) return false;
  const assignedValue = (match[4] ?? match[5] ?? match[6] ?? "").trim();
  return (
    assignedValue.length >= 8 &&
    !EXAMPLE_VALUE_PATTERN.test(assignedValue) &&
    !/^(?:null|undefined|true|false)$/iu.test(assignedValue)
  );
}

/**
 * Path Or Nested Suffixかを判定する。
 *
 * @responsibility Path Or Nested Suffixの判定条件とtrue／false境界を所有する。
 * @trace ARCH-000014
 * @input normalized: string、suffix: string
 * @returns isPathOrNestedSuffixの計算結果を返す。
 * @precondition 「normalized: string、suffix: string」がisPathOrNestedSuffixの入力契約を満たす。
 * @postcondition isPathOrNestedSuffixの責務を完了した結果だけを返す。
 * @effect N/A: isPathOrNestedSuffixは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isPathOrNestedSuffixは独自の失敗分岐を所有しない。
 * @invariant isPathOrNestedSuffixは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isPathOrNestedSuffixはProcess内の同一Subsystemで完結する。
 * @security isPathOrNestedSuffixはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: isPathOrNestedSuffixは共有非同期状態を持たない同期処理である。
 */
function isPathOrNestedSuffix(normalized: string, suffix: string) {
  return normalized === suffix || normalized.endsWith(`/${suffix}`);
}

/**
 * Java Script Code Positionかを判定する。
 *
 * @responsibility Java Script Code Positionの判定条件とtrue／false境界を所有する。
 * @trace ARCH-000014
 * @input text: string、targetIndex: number
 * @returns isJavaScriptCodePositionの計算結果を返す。
 * @precondition 「text: string、targetIndex: number」がisJavaScriptCodePositionの入力契約を満たす。
 * @postcondition isJavaScriptCodePositionの責務を完了した結果だけを返す。
 * @effect N/A: isJavaScriptCodePositionは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isJavaScriptCodePositionは独自の失敗分岐を所有しない。
 * @invariant isJavaScriptCodePositionは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isJavaScriptCodePositionはProcess内の同一Subsystemで完結する。
 * @security isJavaScriptCodePositionはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: isJavaScriptCodePositionは共有非同期状態を持たない同期処理である。
 */
function isJavaScriptCodePosition(text: string, targetIndex: number) {
  let state: "code" | "single" | "double" | "template" | "line" | "block" =
    "code";
  let isEscaped = false;
  for (let index = 0; index < targetIndex; index += 1) {
    const current = text[index] ?? "";
    const next = text[index + 1] ?? "";
    if (state === "line") {
      if (current === "\n" || current === "\r") state = "code";
      continue;
    }
    if (state === "block") {
      if (current === "*" && next === "/" && index + 1 < targetIndex) {
        state = "code";
        index += 1;
      }
      continue;
    }
    if (state !== "code") {
      if (isEscaped) isEscaped = false;
      else if (current === "\\") isEscaped = true;
      else if (
        (state === "single" && current === "'") ||
        (state === "double" && current === '"') ||
        (state === "template" && current === "`")
      )
        state = "code";
      continue;
    }
    if (current === "/" && next === "/") {
      state = "line";
      index += 1;
    } else if (current === "/" && next === "*") {
      state = "block";
      index += 1;
    } else if (current === "'") state = "single";
    else if (current === '"') state = "double";
    else if (current === "`") state = "template";
  }
  return state === "code";
}

/**
 * Block Comment Payloadを固定Schemaへ正規化する。
 *
 * @responsibility Block Comment Payloadの入力検証、正規化規則、不正値の拒否境界を所有する。
 * @trace ARCH-000014
 * @input value: string
 * @returns normalizeBlockCommentPayloadの計算結果を返す。
 * @precondition 「value: string」がnormalizeBlockCommentPayloadの入力契約を満たす。
 * @postcondition normalizeBlockCommentPayloadの責務を完了した結果だけを返す。
 * @effect N/A: normalizeBlockCommentPayloadは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: normalizeBlockCommentPayloadは独自の失敗分岐を所有しない。
 * @invariant normalizeBlockCommentPayloadは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: normalizeBlockCommentPayloadはProcess内の同一Subsystemで完結する。
 * @security normalizeBlockCommentPayloadはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: normalizeBlockCommentPayloadは共有非同期状態を持たない同期処理である。
 */
function normalizeBlockCommentPayload(value: string) {
  return value.replace(/(^|[\r\n])[\t ]*[*!]+/gu, "$1");
}

/**
 * javascript Non Code Fragmentsを決定する。
 *
 * @responsibility javascript Non Code Fragmentsの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000014
 * @input text: string
 * @returns javascriptNonCodeFragmentsの計算結果を返す。
 * @precondition 「text: string」がjavascriptNonCodeFragmentsの入力契約を満たす。
 * @postcondition javascriptNonCodeFragmentsの責務を完了した結果だけを返す。
 * @effect N/A: javascriptNonCodeFragmentsは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: javascriptNonCodeFragmentsは独自の失敗分岐を所有しない。
 * @invariant javascriptNonCodeFragmentsは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: javascriptNonCodeFragmentsはProcess内の同一Subsystemで完結する。
 * @security javascriptNonCodeFragmentsはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: javascriptNonCodeFragmentsは共有非同期状態を持たない同期処理である。
 */
function javascriptNonCodeFragments(text: string) {
  const fragments: string[] = [];
  let state: "code" | "single" | "double" | "template" | "line" | "block" =
    "code";
  let start = -1;
  let isEscaped = false;
  for (let index = 0; index < text.length; index += 1) {
    const current = text[index] ?? "";
    const next = text[index + 1] ?? "";
    if (state === "code") {
      if (current === "/" && next === "/") {
        state = "line";
        start = index + 2;
        index += 1;
      } else if (current === "/" && next === "*") {
        state = "block";
        start = index + 2;
        index += 1;
      } else if (current === "'") {
        state = "single";
        start = index + 1;
      } else if (current === '"') {
        state = "double";
        start = index + 1;
      } else if (current === "`") {
        state = "template";
        start = index + 1;
      }
      continue;
    }
    if (state === "line") {
      if (current === "\n" || current === "\r") {
        fragments.push(text.slice(start, index));
        state = "code";
        start = -1;
      }
      continue;
    }
    if (state === "block") {
      if (current === "*" && next === "/") {
        fragments.push(normalizeBlockCommentPayload(text.slice(start, index)));
        state = "code";
        start = -1;
        index += 1;
      }
      continue;
    }
    if (isEscaped) {
      isEscaped = false;
    } else if (current === "\\") {
      isEscaped = true;
    } else if (
      (state === "single" && current === "'") ||
      (state === "double" && current === '"') ||
      (state === "template" && current === "`")
    ) {
      fragments.push(text.slice(start, index));
      state = "code";
      start = -1;
    }
  }
  if (state !== "code" && start >= 0) {
    const fragment = text.slice(start);
    fragments.push(
      state === "block" ? normalizeBlockCommentPayload(fragment) : fragment,
    );
  }
  return fragments;
}

/**
 * literal Secret Valueを決定する。
 *
 * @responsibility literal Secret Valueの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000014
 * @input value: string、isQuoted: boolean、isSourceFileContext: boolean
 * @returns literalSecretValueの計算結果を返す。
 * @precondition 「value: string、isQuoted: boolean、isSourceFileContext: boolean」がliteralSecretValueの入力契約を満たす。
 * @postcondition literalSecretValueの責務を完了した結果だけを返す。
 * @effect N/A: literalSecretValueは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: literalSecretValueは独自の失敗分岐を所有しない。
 * @invariant literalSecretValueは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: literalSecretValueはProcess内の同一Subsystemで完結する。
 * @security literalSecretValueはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: literalSecretValueは共有非同期状態を持たない同期処理である。
 */
function literalSecretValue(
  value: string,
  isQuoted: boolean,
  isSourceFileContext: boolean,
) {
  const normalized = value.trim();
  if (
    normalized.length < 8 ||
    EXAMPLE_VALUE_PATTERN.test(normalized) ||
    /^(?:null|undefined|true|false)$/iu.test(normalized)
  ) {
    return false;
  }
  if (isQuoted) return true;
  if (sourceIndirection(normalized, isSourceFileContext)) return false;
  return (
    normalized.length >= 20 ||
    /[0-9_-]/u.test(normalized) ||
    !/^[A-Za-z_$][A-Za-z0-9_$]*$/u.test(normalized)
  );
}

/**
 * Recognized Secret Text In Contextを含むか判定する。
 *
 * @responsibility Recognized Secret Text In Contextの探索範囲、包含条件、判定結果境界を所有する。
 * @trace ARCH-000014
 * @input value: string | Uint8Array、isJavascriptSourceContext: boolean
 * @returns containsRecognizedSecretTextInContextの計算結果を返す。
 * @precondition 「value: string | Uint8Array、isJavascriptSourceContext: boolean」がcontainsRecognizedSecretTextInContextの入力契約を満たす。
 * @postcondition containsRecognizedSecretTextInContextの責務を完了した結果だけを返す。
 * @effect N/A: containsRecognizedSecretTextInContextは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: containsRecognizedSecretTextInContextは独自の失敗分岐を所有しない。
 * @invariant containsRecognizedSecretTextInContextは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: containsRecognizedSecretTextInContextはProcess内の同一Subsystemで完結する。
 * @security containsRecognizedSecretTextInContextはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: containsRecognizedSecretTextInContextは共有非同期状態を持たない同期処理である。
 */
function containsRecognizedSecretTextInContext(
  value: string | Uint8Array,
  isJavascriptSourceContext: boolean,
) {
  const text = textFrom(value);
  if (FIXED_FORMAT_SECRET_PATTERN.test(text)) return true;
  if (
    isJavascriptSourceContext &&
    javascriptNonCodeFragments(text).some((fragment) =>
      containsRecognizedSecretTextInContext(fragment, false),
    )
  ) {
    return true;
  }
  for (const match of text.matchAll(EMBEDDED_NAMED_SECRET_PATTERN)) {
    if (
      isJavascriptSourceContext &&
      !isJavaScriptCodePosition(text, match.index ?? 0)
    ) {
      continue;
    }
    if (!secretKeyName(match[1] ?? "")) continue;
    const doubleQuoted = match[2];
    const singleQuoted = match[3];
    if (
      literalSecretValue(
        doubleQuoted ?? singleQuoted ?? match[4] ?? "",
        doubleQuoted !== undefined || singleQuoted !== undefined,
        false,
      )
    ) {
      return true;
    }
  }
  for (const match of text.matchAll(NAMED_SECRET_ASSIGNMENT_PATTERN)) {
    const key = assignmentKey(match[1], match[2], match[3]);
    if (!secretKeyName(key)) continue;
    const doubleQuoted = match[4];
    const singleQuoted = match[5];
    const assignedValue = doubleQuoted ?? singleQuoted ?? match[6] ?? "";
    const leadingBoundary = match[0][0] ?? "";
    const keyPosition =
      (match.index ?? 0) + (leadingBoundary.length > 0 ? 1 : 0);
    const isSourceExpressionContext =
      isJavascriptSourceContext && isJavaScriptCodePosition(text, keyPosition);
    if (
      literalSecretValue(
        assignedValue,
        doubleQuoted !== undefined || singleQuoted !== undefined,
        isSourceExpressionContext,
      )
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Recognized Secret Textを含むか判定する。
 *
 * @responsibility Recognized Secret Textの探索範囲、包含条件、判定結果境界を所有する。
 * @trace ARCH-000014
 * @input value: string | Uint8Array
 * @returns containsRecognizedSecretTextの計算結果を返す。
 * @precondition 「value: string | Uint8Array」がcontainsRecognizedSecretTextの入力契約を満たす。
 * @postcondition containsRecognizedSecretTextの責務を完了した結果だけを返す。
 * @effect N/A: containsRecognizedSecretTextは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: containsRecognizedSecretTextは独自の失敗分岐を所有しない。
 * @invariant containsRecognizedSecretTextは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: containsRecognizedSecretTextはProcess内の同一Subsystemで完結する。
 * @security containsRecognizedSecretTextはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: containsRecognizedSecretTextは共有非同期状態を持たない同期処理である。
 */
export function containsRecognizedSecretText(value: string | Uint8Array) {
  return containsRecognizedSecretTextInContext(value, false);
}

/**
 * Recognized Source Code Pathかを判定する。
 *
 * @responsibility Recognized Source Code Pathの判定条件とtrue／false境界を所有する。
 * @trace ARCH-000014
 * @input relativePath: string
 * @returns isRecognizedSourceCodePathの計算結果を返す。
 * @precondition 「relativePath: string」がisRecognizedSourceCodePathの入力契約を満たす。
 * @postcondition isRecognizedSourceCodePathの責務を完了した結果だけを返す。
 * @effect N/A: isRecognizedSourceCodePathは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isRecognizedSourceCodePathは独自の失敗分岐を所有しない。
 * @invariant isRecognizedSourceCodePathは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isRecognizedSourceCodePathはProcess内の同一Subsystemで完結する。
 * @security isRecognizedSourceCodePathはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: isRecognizedSourceCodePathは共有非同期状態を持たない同期処理である。
 */
function isRecognizedSourceCodePath(relativePath: string) {
  const normalized = relativePath.replaceAll("\\", "/").toLowerCase();
  const basename = normalized.slice(normalized.lastIndexOf("/") + 1);
  const extensionIndex = basename.lastIndexOf(".");
  return (
    extensionIndex >= 0 &&
    SOURCE_CODE_EXTENSIONS.has(basename.slice(extensionIndex))
  );
}

/**
 * Recognized Secret Bearing Pathかを判定する。
 *
 * @responsibility Recognized Secret Bearing Pathの判定条件とtrue／false境界を所有する。
 * @trace ARCH-000014
 * @input relativePath: string
 * @returns isRecognizedSecretBearingPathの計算結果を返す。
 * @precondition 「relativePath: string」がisRecognizedSecretBearingPathの入力契約を満たす。
 * @postcondition isRecognizedSecretBearingPathの責務を完了した結果だけを返す。
 * @effect N/A: isRecognizedSecretBearingPathは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isRecognizedSecretBearingPathは独自の失敗分岐を所有しない。
 * @invariant isRecognizedSecretBearingPathは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isRecognizedSecretBearingPathはProcess内の同一Subsystemで完結する。
 * @security isRecognizedSecretBearingPathはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: isRecognizedSecretBearingPathは共有非同期状態を持たない同期処理である。
 */
export function isRecognizedSecretBearingPath(relativePath: string) {
  const normalized = relativePath.replaceAll("\\", "/").toLowerCase();
  const basename = normalized.slice(normalized.lastIndexOf("/") + 1);
  if (
    basename.startsWith(".env.") &&
    ![...NON_SECRET_ENV_SUFFIXES].some((suffix) => basename.endsWith(suffix))
  ) {
    return true;
  }
  if (
    isPathOrNestedSuffix(normalized, ".aws/credentials") ||
    isPathOrNestedSuffix(normalized, ".docker/config.json") ||
    isPathOrNestedSuffix(
      normalized,
      ".config/gcloud/application_default_credentials.json",
    ) ||
    (/(?:^|\/)\.ssh\/id_[a-z0-9_]+$/u.test(normalized) &&
      !normalized.endsWith(".pub"))
  ) {
    return true;
  }
  const extensionIndex = basename.lastIndexOf(".");
  const extension = extensionIndex >= 0 ? basename.slice(extensionIndex) : "";
  return (
    SENSITIVE_BASENAMES.has(basename) || SENSITIVE_EXTENSIONS.has(extension)
  );
}

/**
 * Recognized Secret Scopeを含むか判定する。
 *
 * @responsibility Recognized Secret Scopeの探索範囲、包含条件、判定結果境界を所有する。
 * @trace ARCH-000014
 * @input objective: string、acceptanceCriteria: readonly string[]、allowedPaths: readonly string[]、readPaths: readonly string[]
 * @returns containsRecognizedSecretScopeの計算結果を返す。
 * @precondition 「objective: string、acceptanceCriteria: readonly string[]、allowedPaths: readonly string[]、readPaths: readonly string[]」がcontainsRecognizedSecretScopeの入力契約を満たす。
 * @postcondition containsRecognizedSecretScopeの責務を完了した結果だけを返す。
 * @effect N/A: containsRecognizedSecretScopeは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: containsRecognizedSecretScopeは独自の失敗分岐を所有しない。
 * @invariant containsRecognizedSecretScopeは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: containsRecognizedSecretScopeはProcess内の同一Subsystemで完結する。
 * @security containsRecognizedSecretScopeはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: containsRecognizedSecretScopeは共有非同期状態を持たない同期処理である。
 */
export function containsRecognizedSecretScope(
  objective: string,
  acceptanceCriteria: readonly string[],
  allowedPaths: readonly string[],
  readPaths: readonly string[],
) {
  return (
    containsRecognizedSecretText(objective) ||
    acceptanceCriteria.some(containsRecognizedSecretText) ||
    allowedPaths.some((relativePath) =>
      containsRecognizedSecretMaterial(relativePath, ""),
    ) ||
    readPaths.some((relativePath) =>
      containsRecognizedSecretMaterial(relativePath, ""),
    )
  );
}

/**
 * Recognized Secret Materialを含むか判定する。
 *
 * @responsibility Recognized Secret Materialの探索範囲、包含条件、判定結果境界を所有する。
 * @trace ARCH-000014
 * @input relativePath: string | null、value: string | Uint8Array
 * @returns containsRecognizedSecretMaterialの計算結果を返す。
 * @precondition 「relativePath: string | null、value: string | Uint8Array」がcontainsRecognizedSecretMaterialの入力契約を満たす。
 * @postcondition containsRecognizedSecretMaterialの責務を完了した結果だけを返す。
 * @effect N/A: containsRecognizedSecretMaterialは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: containsRecognizedSecretMaterialは独自の失敗分岐を所有しない。
 * @invariant containsRecognizedSecretMaterialは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: containsRecognizedSecretMaterialはProcess内の同一Subsystemで完結する。
 * @security containsRecognizedSecretMaterialはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: containsRecognizedSecretMaterialは共有非同期状態を持たない同期処理である。
 */
export function containsRecognizedSecretMaterial(
  relativePath: string | null,
  value: string | Uint8Array,
) {
  return (
    (relativePath !== null &&
      (isRecognizedSecretBearingPath(relativePath) ||
        relativePath
          .replaceAll("\\", "/")
          .split("/")
          .some(containsRecognizedSecretPathSegment))) ||
    containsRecognizedSecretTextInContext(
      value,
      relativePath !== null && isRecognizedSourceCodePath(relativePath),
    )
  );
}

const PROVIDER_TURN_OBSERVATION_KEYS = new Set([
  "provider",
  "taskRole",
  "requestedMaximumTurns",
  "providerReportedTurns",
]);

const REVIEWER_FINDING_DIAGNOSTIC_KEYS = new Set([
  "severity",
  "path",
  "category",
  "criterionNumber",
  "messageSha256",
]);

const REVIEWER_PROJECTION_KEYS = new Set([
  "status",
  "candidateSnapshotId",
  "projectionHash",
  "withheldFileCount",
  "totalBytes",
  "files",
  "workspaceReview",
]);

/**
 * own Plain Data Valueを決定する。
 *
 * @responsibility own Plain Data Valueの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown、key: string
 * @returns ownPlainDataValueの計算結果を返す。
 * @precondition 「value: unknown、key: string」がownPlainDataValueの入力契約を満たす。
 * @postcondition ownPlainDataValueの責務を完了した結果だけを返す。
 * @effect N/A: ownPlainDataValueは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure ownPlainDataValueは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant ownPlainDataValueは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: ownPlainDataValueはProcess内の同一Subsystemで完結する。
 * @security ownPlainDataValueはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: ownPlainDataValueは共有非同期状態を持たない同期処理である。
 */
function ownPlainDataValue(value: unknown, key: string): unknown {
  if (!isPlainContainer(value)) return undefined;
  try {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return dataDescriptor(descriptor) ? descriptor.value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Provider Turn Observationを公開結果へ投影する。
 *
 * @responsibility Provider Turn Observationの公開field、秘匿境界、投影不能時の結果境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns projectProviderTurnObservationの計算結果を返す。
 * @precondition 「value: unknown」がprojectProviderTurnObservationの入力契約を満たす。
 * @postcondition projectProviderTurnObservationの責務を完了した結果だけを返す。
 * @effect N/A: projectProviderTurnObservationは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: projectProviderTurnObservationは独自の失敗分岐を所有しない。
 * @invariant projectProviderTurnObservationは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: projectProviderTurnObservationはProcess内の同一Subsystemで完結する。
 * @security projectProviderTurnObservationはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: projectProviderTurnObservationは共有非同期状態を持たない同期処理である。
 */
export function projectProviderTurnObservation(value: unknown) {
  const record = snapshotPlainRecord(value, PROVIDER_TURN_OBSERVATION_KEYS);
  if (!record) return null;
  const provider = record.provider;
  const taskRole = record.taskRole;
  const requestedMaximumTurns = record.requestedMaximumTurns;
  const providerReportedTurns = record.providerReportedTurns;
  if (
    provider !== "claude" ||
    (taskRole !== "executor" && taskRole !== "reviewer") ||
    !Number.isSafeInteger(requestedMaximumTurns) ||
    (requestedMaximumTurns as number) < 1 ||
    !Number.isSafeInteger(providerReportedTurns) ||
    (providerReportedTurns as number) < 1 ||
    (taskRole === "executor"
      ? (requestedMaximumTurns as number) < 8
      : (requestedMaximumTurns as number) < 4) ||
    (requestedMaximumTurns as number) > 16
  )
    return null;
  return Object.freeze({
    provider,
    taskRole,
    requestedMaximumTurns: requestedMaximumTurns as number,
    providerReportedTurns: providerReportedTurns as number,
  });
}

/**
 * sha256 Valueを決定する。
 *
 * @responsibility sha256 Valueの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns value is stringを返す。
 * @precondition 「value: unknown」がsha256Valueの入力契約を満たす。
 * @postcondition sha256Valueの責務を完了した結果だけを返す。
 * @effect N/A: sha256Valueは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: sha256Valueは独自の失敗分岐を所有しない。
 * @invariant sha256Valueは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: sha256ValueはProcess内の同一Subsystemで完結する。
 * @security sha256ValueはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: sha256Valueは共有非同期状態を持たない同期処理である。
 */
function sha256Value(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/u.test(value);
}

/**
 * Reviewer 結果 Diagnosticsを公開結果へ投影する。
 *
 * @responsibility Reviewer 結果 Diagnosticsの公開field、秘匿境界、投影不能時の結果境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns projectReviewerResultDiagnosticsの計算結果を返す。
 * @precondition 「value: unknown」がprojectReviewerResultDiagnosticsの入力契約を満たす。
 * @postcondition projectReviewerResultDiagnosticsの責務を完了した結果だけを返す。
 * @effect N/A: projectReviewerResultDiagnosticsは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: projectReviewerResultDiagnosticsは独自の失敗分岐を所有しない。
 * @invariant projectReviewerResultDiagnosticsは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: projectReviewerResultDiagnosticsはProcess内の同一Subsystemで完結する。
 * @security projectReviewerResultDiagnosticsはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: projectReviewerResultDiagnosticsは共有非同期状態を持たない同期処理である。
 */
export function projectReviewerResultDiagnostics(value: unknown) {
  const decision = ownPlainDataValue(value, "decision");
  const findingCount = ownPlainDataValue(value, "findingCount");
  const diagnostics = snapshotPlainArray<unknown>(
    ownPlainDataValue(value, "findingDiagnostics"),
    Number.MAX_SAFE_INTEGER,
  );
  if (
    (decision !== "approved" && decision !== "changes_requested") ||
    !Number.isSafeInteger(findingCount) ||
    (findingCount as number) < 0 ||
    diagnostics.status !== "ok" ||
    diagnostics.value.length !== findingCount
  )
    return null;
  const projectedDiagnostics = diagnostics.value.map((item) => {
    const record = snapshotPlainRecord(item, REVIEWER_FINDING_DIAGNOSTIC_KEYS);
    if (
      !record ||
      typeof record.severity !== "string" ||
      typeof record.path !== "string" ||
      typeof record.category !== "string" ||
      !Number.isSafeInteger(record.criterionNumber) ||
      !sha256Value(record.messageSha256)
    )
      return null;
    return Object.freeze({
      severity: record.severity,
      path: record.path,
      category: record.category,
      criterionNumber: record.criterionNumber,
      messageSha256: record.messageSha256,
    });
  });
  if (projectedDiagnostics.some((item) => item === null)) return null;
  return Object.freeze({
    decision,
    findingCount: findingCount as number,
    findingDiagnostics: Object.freeze(projectedDiagnostics),
  });
}

/**
 * Executor 結果 Diagnosticsを公開結果へ投影する。
 *
 * @responsibility Executor 結果 Diagnosticsの公開field、秘匿境界、投影不能時の結果境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns projectExecutorResultDiagnosticsの計算結果を返す。
 * @precondition 「value: unknown」がprojectExecutorResultDiagnosticsの入力契約を満たす。
 * @postcondition projectExecutorResultDiagnosticsの責務を完了した結果だけを返す。
 * @effect N/A: projectExecutorResultDiagnosticsは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: projectExecutorResultDiagnosticsは独自の失敗分岐を所有しない。
 * @invariant projectExecutorResultDiagnosticsは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: projectExecutorResultDiagnosticsはProcess内の同一Subsystemで完結する。
 * @security projectExecutorResultDiagnosticsはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: projectExecutorResultDiagnosticsは共有非同期状態を持たない同期処理である。
 */
export function projectExecutorResultDiagnostics(
  value: unknown,
  executionObservation: CompletionResult<"attempt">["providerExecutionObservation"] = null,
) {
  const status = ownPlainDataValue(value, "status");
  const changedPaths = snapshotPlainArray<unknown>(
    ownPlainDataValue(value, "changedPaths"),
    Number.MAX_SAFE_INTEGER,
  );
  const verificationCount = ownPlainDataValue(value, "verificationCount");
  if (
    status !== "completed" ||
    changedPaths.status !== "ok" ||
    !changedPaths.value.every((path) => typeof path === "string") ||
    !Number.isSafeInteger(verificationCount) ||
    (verificationCount as number) < 0
  )
    return null;
  return Object.freeze({
    status,
    changedPaths: Object.freeze([...changedPaths.value] as string[]),
    verificationCount: verificationCount as number,
    ...(executionObservation
      ? { providerExecutionObservation: executionObservation }
      : {}),
  });
}

/**
 * Reviewer Projection Evidenceを公開結果へ投影する。
 *
 * @responsibility Reviewer Projection Evidenceの公開field、秘匿境界、投影不能時の結果境界を所有する。
 * @trace ARCH-000004
 * @input value: unknown
 * @returns projectReviewerProjectionEvidenceの計算結果を返す。
 * @precondition 「value: unknown」がprojectReviewerProjectionEvidenceの入力契約を満たす。
 * @postcondition projectReviewerProjectionEvidenceの責務を完了した結果だけを返す。
 * @effect N/A: projectReviewerProjectionEvidenceは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: projectReviewerProjectionEvidenceは独自の失敗分岐を所有しない。
 * @invariant projectReviewerProjectionEvidenceは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: projectReviewerProjectionEvidenceはProcess内の同一Subsystemで完結する。
 * @security projectReviewerProjectionEvidenceはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: projectReviewerProjectionEvidenceは共有非同期状態を持たない同期処理である。
 */
export function projectReviewerProjectionEvidence(value: unknown) {
  const record = snapshotPlainRecord(value, REVIEWER_PROJECTION_KEYS);
  const files = record
    ? snapshotPlainArray<unknown>(record.files, Number.MAX_SAFE_INTEGER)
    : null;
  if (
    record?.status !== "projected" ||
    record.workspaceReview !== true ||
    typeof record.candidateSnapshotId !== "string" ||
    !/^[a-f0-9]{64}$/u.test(record.candidateSnapshotId) ||
    !sha256Value(record.projectionHash) ||
    !Number.isSafeInteger(record.withheldFileCount) ||
    (record.withheldFileCount as number) < 0 ||
    record.totalBytes !== 0 ||
    files?.status !== "ok" ||
    files.value.length !== 0
  )
    return null;
  return Object.freeze({
    candidateSnapshotId: record.candidateSnapshotId,
    projectionHash: record.projectionHash,
    withheldFileCount: record.withheldFileCount,
    totalBytes: record.totalBytes,
    files: files.value,
    contentReported: false,
  });
}

/**
 * 回復 Reasonを安全条件の下で処理する。
 *
 * @responsibility 回復 Reasonの安全条件、拒否条件、終了結果境界を所有する。
 * @trace ARCH-000008
 * @input error: unknown、fallback: string
 * @returns safeRecoveryReasonの計算結果を返す。
 * @precondition 「error: unknown、fallback: string」がsafeRecoveryReasonの入力契約を満たす。
 * @postcondition safeRecoveryReasonの責務を完了した結果だけを返す。
 * @effect N/A: safeRecoveryReasonは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: safeRecoveryReasonは独自の失敗分岐を所有しない。
 * @invariant safeRecoveryReasonは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: safeRecoveryReasonはProcess内の同一Subsystemで完結する。
 * @security safeRecoveryReasonはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: safeRecoveryReasonは共有非同期状態を持たない同期処理である。
 */
export function safeRecoveryReason(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : "";
  return /^(?:docker_task|host_recovery)_[a-z0-9_]{1,120}$/u.test(message)
    ? message
    : fallback;
}
