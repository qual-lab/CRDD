/**
 * 書込み結果の固定理由をRESTの応答へ対応付ける。
 * @responsibility 認可済みの失敗結果を分類し、未登録理由を安全側へ倒す。
 * @trace ARCH-000012
 * @boundary ドメイン結果とRESTの状態コード・本文。
 */
import type { ExecutionWriteReason } from "../service/execution.ts";
import type { ManagementOperationOutcome } from "@qual-lab/crdd-access-management";
import type { AiRequestStartResult } from "../service/ai-request.ts";
import type { RecordOperations } from "../service/records.ts";
import type { WorkspaceWriteReason } from "../service/workspace.ts";
import type { WorkspaceObservationReason } from "../service/workspace-request.ts";
import type { ApiErrorResponse } from "./api-types.ts";

type FailureReply = Readonly<{
  status: 400 | 403 | 404 | 409 | 422 | 503;
  error: ApiErrorResponse["error"];
  includeDetails: boolean;
}>;

const workspaceReadStatuses = {
  coordinator_workspace_git_unavailable: 503,
  coordinator_workspace_state_unavailable: 503,
  coordinator_workspace_not_found: 404,
  workspace_cursor_invalid: 400,
  workspace_cursor_stale: 409,
  coordinator_workspace_target_unconfirmed: 503,
  coordinator_workspace_target_mismatch: 409,
  coordinator_workspace_target_changed: 409,
} as const satisfies Record<WorkspaceObservationReason, FailureReply["status"]>;

/** Workspaceの読取り結果のうちHTTP固有の分類だけを扱う。 */
export function classifyWorkspaceObservationFailure(
  reason: WorkspaceObservationReason,
): FailureReply {
  const status = workspaceReadStatuses[reason];
  return {
    status,
    error:
      status === 409
        ? "workspace_conflict"
        : status === 400
          ? "invalid_request"
          : "workspace_unavailable",
    includeDetails: false,
  };
}

const definitionBlocked = {
  input_invalid: {
    status: 400,
    error: "execution_definition_unavailable",
    includeDetails: false,
  },
  not_authorized: {
    status: 403,
    error: "execution_definition_unavailable",
    includeDetails: false,
  },
  target_missing: {
    status: 404,
    error: "execution_definition_unavailable",
    includeDetails: false,
  },
  target_exists: {
    status: 409,
    error: "execution_definition_conflict",
    includeDetails: true,
  },
  target_referenced: {
    status: 409,
    error: "execution_definition_conflict",
    includeDetails: true,
  },
} as const satisfies Record<string, FailureReply>;

/** 実行定義の状態と固定理由を、既存のHTTP契約へ対応付ける。 */
export function classifyDefinitionFailure(
  status: unknown,
  reason: unknown,
): FailureReply | undefined {
  if (status === "conflict")
    return {
      status: 409,
      error: "execution_definition_conflict",
      includeDetails: true,
    };
  if (status === "unknown")
    return {
      status: 503,
      error: "execution_definition_unavailable",
      includeDetails: true,
    };
  if (status === "blocked")
    return knownFailure(definitionBlocked, reason)
      ? definitionBlocked[reason]
      : {
          status: 503,
          error: "execution_definition_unavailable",
          includeDetails: false,
        };
}

const aiSelectionUnavailable = {
  status: 503,
  error: "ai_selection_outcome_unconfirmed",
  includeDetails: false,
} as const satisfies FailureReply;
const aiSelectionReadBlocked = {
  ai_selection_read_unconfirmed: aiSelectionUnavailable,
  ai_selection_boundary_unconfirmed: aiSelectionUnavailable,
};
const aiSelectionWriteBlocked = {
  ai_selection_access_unconfirmed: {
    status: 403,
    error: "ai_selection_request_rejected",
    includeDetails: false,
  },
  ai_selection_save_request_invalid: {
    status: 400,
    error: "ai_selection_request_rejected",
    includeDetails: true,
  },
  ai_selection_config_invalid: {
    status: 400,
    error: "ai_selection_request_rejected",
    includeDetails: true,
  },
} as const satisfies Record<string, FailureReply>;

/** 保存失敗と、読み取れた設定自体の不備を混同しない。 */
export function classifyAiSelectionFailure(
  status: unknown,
  reason: unknown,
  write: boolean,
  recoverable: boolean,
): FailureReply | undefined {
  if (status === "conflict")
    return {
      status: 409,
      error: "ai_selection_state_changed",
      includeDetails: true,
    };
  if (status === "unknown")
    return { ...aiSelectionUnavailable, includeDetails: true };
  if (status !== "blocked") return;
  if (write)
    return knownFailure(aiSelectionWriteBlocked, reason)
      ? aiSelectionWriteBlocked[reason]
      : { ...aiSelectionUnavailable, includeDetails: recoverable };
  if (knownFailure(aiSelectionReadBlocked, reason))
    return aiSelectionReadBlocked[reason];
}

/** 受付側で確定した拒否だけを、元の相関IDを確認して公開する。 */
export function classifyAiRequestStartFailure(
  result: AiRequestStartResult,
  requestedId: string,
): FailureReply {
  if (
    result.status === "blocked" &&
    (result.requestId === null || result.requestId === requestedId) &&
    typeof result.reason === "string" &&
    result.reason.length > 0
  )
    return { status: 409, error: "ai_request_rejected", includeDetails: true };
  return {
    status: 503,
    error: "ai_request_outcome_unconfirmed",
    includeDetails: false,
  };
}

const managementFailures = {
  management_request_rejected: {
    status: 403,
    error: "management_write_rejected",
  },
  management_revision_conflict: {
    status: 409,
    error: "management_revision_conflict",
  },
  management_operation_unavailable: {
    status: 503,
    error: "management_result_unavailable",
  },
} as const satisfies Record<
  Exclude<ManagementOperationOutcome, { status: "completed" }>["reason"],
  Omit<FailureReply, "includeDetails">
>;

/** 管理操作の理由はAMの公開結果と対で保守する。 */
export function classifyManagementWriteFailure(
  result: Exclude<ManagementOperationOutcome, { status: "completed" }>,
) {
  return managementFailures[result.reason];
}

/** 確認済みGit拒否を認可拒否と区別する。未確認の結果は再送可能とは扱わない。 */
export function classifyRepositoryActionFailure(
  result: Readonly<{ status: string; reason: string }>,
): FailureReply {
  if (result.status === "blocked")
    switch (result.reason) {
      case "publication_revision_changed":
        return {
          status: 409,
          error: "publication_revision_changed",
          includeDetails: true,
        };
      case "prepare_rejected":
      case "unprepare_rejected":
      case "revision_creation_rejected":
      case "publication_rejected":
        return {
          status: 422,
          error: "repository_action_rejected",
          includeDetails: true,
        };
    }
  return {
    status: 503,
    error: "repository_action_outcome_unconfirmed",
    includeDetails: true,
  };
}

type RecordWriteReason = NonNullable<
  Awaited<ReturnType<RecordOperations["write"]>>
>["reason"];

const recordWriteStatuses = {
  record_created: 503,
  record_updated: 503,
  record_deleted: 503,
  topic_promoted: 503,
  meeting_outcome_treated: 503,
  record_not_found: 404,
  topic_promotion_target_not_found: 404,
  meeting_outcome_target_not_found: 404,
  meeting_outcome_target_invalid: 400,
  record_already_exists: 409,
  record_revision_conflict: 409,
  record_identity_changed: 409,
  record_relations_require_resolution: 409,
  topic_promotion_invalid: 409,
  meeting_outcome_invalid: 409,
  meeting_outcome_target_project_mismatch: 409,
  record_publication_unconfirmed: 503,
} as const satisfies Record<RecordWriteReason, number>;

/** 記録側が拒否した理由を、利用側の処置に必要なHTTPの区分へ対応付ける。 */
export function classifyRecordWriteFailure(
  reason: RecordWriteReason,
): FailureReply {
  const status = recordWriteStatuses[reason] ?? 503;
  return {
    status,
    error:
      status === 409
        ? "record_write_conflict"
        : status === 404
          ? "record_unavailable"
          : status === 400
            ? "invalid_request"
            : "record_write_unconfirmed",
    includeDetails: status === 409 || status === 503,
  };
}

const workspaceReplies = {
  invalid: { status: 400, error: "invalid_request", includeDetails: true },
  forbidden: {
    status: 403,
    error: "workspace_operation_rejected",
    includeDetails: true,
  },
  absent: {
    status: 404,
    error: "workspace_unavailable",
    includeDetails: false,
  },
  conflict: { status: 409, error: "workspace_conflict", includeDetails: true },
  generationConflict: {
    status: 409,
    error: "coordinator_workspace_generation_conflict",
    includeDetails: true,
  },
  unavailable: {
    status: 503,
    error: "workspace_outcome_unconfirmed",
    includeDetails: true,
  },
} as const satisfies Record<string, FailureReply>;

const workspaceReasons = {
  commit_merge_input_invalid: "invalid",
  coordinator_snapshot_input_invalid: "invalid",
  coordinator_workspace_input_invalid: "invalid",

  coordinator_workspace_not_authorized: "forbidden",
  coordinator_lease_binding_invalid: "forbidden",
  coordinator_lease_identity_invalid: "forbidden",
  worktree_main_not_removable: "forbidden",
  worktree_owner_invalid: "forbidden",

  coordinator_workspace_not_found: "absent",

  commit_merge_base_not_integrated: "conflict",
  commit_merge_already_integrated: "conflict",
  commit_merge_conflict: "conflict",
  commit_merge_driver_unsupported: "conflict",
  commit_merge_in_progress: "conflict",
  commit_merge_source_base_mismatch: "conflict",
  commit_merge_source_changed: "conflict",
  commit_merge_target_changed: "conflict",
  commit_merge_target_mismatch: "conflict",
  coordinator_workspace_merge_identity_mismatch: "conflict",
  coordinator_lease_unavailable: "conflict",
  coordinator_workspace_already_recorded: "conflict",
  coordinator_workspace_held: "conflict",
  coordinator_workspace_materials_retained: "conflict",
  coordinator_workspace_not_ready: "conflict",
  coordinator_workspace_target_changed: "conflict",
  coordinator_workspace_target_mismatch: "conflict",
  workspace_creation_branch_head_changed: "conflict",
  workspace_creation_confirmation_required: "conflict",
  workspace_operation_lock_present: "conflict",
  worktree_branch_in_use: "conflict",
  worktree_branch_not_direct: "conflict",
  worktree_changes_not_discarded: "conflict",
  worktree_head_changed: "conflict",
  worktree_locked: "conflict",
  worktree_target_changed: "conflict",
  worktree_target_exists: "conflict",
  worktree_target_mismatch: "conflict",

  coordinator_workspace_generation_conflict: "generationConflict",

  commit_merge_ancestry_unavailable: "unavailable",
  commit_merge_failed: "unavailable",
  commit_merge_outcome_unknown: "unavailable",
  commit_merge_state_unavailable: "unavailable",
  commit_merge_source_unavailable: "unavailable",
  commit_merge_target_unavailable: "unavailable",
  commit_merge_unconfirmed: "unavailable",
  coordinator_workspace_merge_record_unconfirmed: "unavailable",
  coordinator_snapshot_binding_invalid: "unavailable",
  coordinator_snapshot_invalid_or_unconfirmed: "unavailable",
  coordinator_snapshot_lock_contended: "unavailable",
  coordinator_snapshot_lock_owner_invalid: "unavailable",
  coordinator_snapshot_lock_release_unconfirmed: "unavailable",
  coordinator_snapshot_lock_unavailable: "unavailable",
  coordinator_workspace_creation_unconfirmed: "unavailable",
  coordinator_workspace_git_unavailable: "unavailable",
  coordinator_workspace_lease_release_unconfirmed: "unavailable",
  coordinator_workspace_operation_unconfirmed: "unavailable",
  coordinator_workspace_record_invalid: "unavailable",
  coordinator_workspace_state_unavailable: "unavailable",
  coordinator_workspace_target_observation_unconfirmed: "unavailable",
  coordinator_workspace_target_unconfirmed: "unavailable",
  workspace_directory_boundary_invalid: "unavailable",
  workspace_operation_lock_requires_manual_review: "unavailable",
  worktree_branch_remove_failed: "unavailable",
  worktree_branch_remove_unconfirmed: "unavailable",
  worktree_create_failed: "unavailable",
  worktree_create_unconfirmed: "unavailable",
  worktree_deadline_exceeded: "unavailable",
  worktree_git_outcome_unknown: "unavailable",
  worktree_observation_or_effect_failed: "unavailable",
  worktree_parent_cleanup_unconfirmed: "unavailable",
  worktree_ref_unavailable: "unavailable",
  worktree_remove_failed: "unavailable",
  worktree_remove_unconfirmed: "unavailable",
  worktree_repository_invalid: "unavailable",
  worktree_status_unavailable: "unavailable",
  working_tree_status_unavailable: "unavailable",
} as const satisfies Record<
  WorkspaceWriteReason,
  keyof typeof workspaceReplies
>;

const executionReplies = {
  invalid: {
    status: 400,
    error: "execution_input_invalid",
    includeDetails: false,
  },
  forbidden: {
    status: 403,
    error: "execution_access_unavailable",
    includeDetails: false,
  },
  absent: { status: 404, error: "resource_not_found", includeDetails: false },
  conflict: { status: 409, error: "execution_conflict", includeDetails: true },
  unavailable: {
    status: 503,
    error: "execution_result_unconfirmed",
    includeDetails: true,
  },
} as const satisfies Record<string, FailureReply>;

const executionReasons = {
  ai_selection_request_invalid: "invalid",
  coordinator_acceptance_decision_request_invalid: "invalid",
  coordinator_decision_input_invalid: "invalid",
  coordinator_execution_input_invalid: "invalid",
  coordinator_objective_request_invalid: "invalid",
  coordinator_queue_input_invalid: "invalid",
  coordinator_snapshot_input_invalid: "invalid",
  coordinator_state_query_invalid: "invalid",
  coordinator_task_request_invalid: "invalid",
  decision_answer_invalid: "invalid",
  decision_closure_invalid: "invalid",
  decision_identity_invalid: "invalid",
  decision_input_invalid: "invalid",
  decision_request_invalid: "invalid",

  coordinator_authenticated_principal_not_verified: "forbidden",
  coordinator_binding_not_verified: "forbidden",
  coordinator_decision_target_or_principal_mismatch: "forbidden",
  coordinator_repository_root_not_verified: "forbidden",
  mcp_execution_access_unavailable: "forbidden",

  coordinator_objective_request_not_found: "absent",
  coordinator_workspace_not_found: "absent",

  ai_selection_choice_unsupported: "conflict",
  ai_selection_config_invalid: "conflict",
  ai_selection_file_invalid: "conflict",
  ai_selection_not_configured: "conflict",
  coordinator_acceptance_decision_duplicate: "conflict",
  coordinator_acceptance_decision_not_applied: "conflict",
  coordinator_cancelled_before_task_effect: "conflict",
  coordinator_decision_not_observed: "conflict",
  coordinator_decision_revision_mismatch: "conflict",
  coordinator_execution_identity_mismatch: "conflict",
  coordinator_existing_state_identity_mismatch: "conflict",
  coordinator_objective_already_cancelled: "conflict",
  coordinator_objective_already_running: "conflict",
  coordinator_objective_cancelled_before_start: "conflict",
  coordinator_objective_human_decision_required: "conflict",
  coordinator_snapshot_absent: "conflict",
  coordinator_objective_leased: "conflict",
  coordinator_objective_preparation_blocked: "conflict",
  coordinator_objective_queued_waiting_foreground: "conflict",
  coordinator_objective_replan_required: "conflict",
  coordinator_objective_request_identity_conflict: "conflict",
  coordinator_objective_request_reused: "conflict",
  coordinator_objective_running: "conflict",
  coordinator_objective_selection_mismatch: "conflict",
  coordinator_objective_waiting_foreground: "conflict",
  coordinator_operation_cancelled: "conflict",
  coordinator_quality_acceptance_required: "conflict",
  coordinator_queue_identity_conflict: "conflict",
  coordinator_queue_generation_conflict: "conflict",
  coordinator_queue_owner_mismatch: "conflict",
  coordinator_replan_required: "conflict",
  coordinator_state_generation_conflict: "conflict",
  coordinator_task_execution_set_invalid: "conflict",
  coordinator_tasks_already_integration_pending: "conflict",
  coordinator_tasks_completed_integration_pending: "conflict",
  coordinator_workspace_target_changed: "conflict",
  coordinator_workspace_target_mismatch: "conflict",
  decision_answer_conflict: "conflict",
  decision_answered_unapplied: "conflict",
  decision_application_conditions_unmet: "conflict",
  decision_application_invalid: "conflict",
  decision_application_not_evaluated: "conflict",
  decision_blocker_reproposal_invalid: "conflict",
  decision_blocker_retired: "conflict",
  decision_closure_conflict: "conflict",
  decision_identity_conflict: "conflict",
  decision_identity_retired: "conflict",
  decision_not_answered: "conflict",
  decision_not_observed: "conflict",
  decision_not_pending: "conflict",
  decision_proposal_not_current: "conflict",
  decision_queue_changed: "conflict",
  decision_records_retired: "conflict",
  decision_replay_state_changed: "conflict",
  decision_scope_approval_pending: "conflict",
  decision_target_changed: "conflict",
  decision_target_changed_before_save: "conflict",
  decision_target_mismatch: "conflict",

  ai_selection_observation_failed: "unavailable",
  ai_selection_boundary_unconfirmed: "unavailable",
  ai_selection_read_unconfirmed: "unavailable",
  coordinator_acceptance_boundary_unknown: "unavailable",
  coordinator_acceptance_state_saved_history_unconfirmed: "unavailable",
  coordinator_decision_observation_unknown: "unavailable",
  coordinator_decision_result_unconfirmed: "unavailable",
  coordinator_decision_state_saved_history_unconfirmed: "unavailable",
  coordinator_execution_observation_unknown: "unavailable",
  coordinator_external_recovery_required: "unavailable",
  coordinator_lease_unavailable: "unavailable",
  coordinator_objective_recovery_required: "unavailable",
  coordinator_owner_loss_recovery_unresolved: "unavailable",
  coordinator_queue_observation_unknown: "unavailable",
  coordinator_queue_release_not_settled: "unavailable",
  coordinator_queue_release_settlement_unconfirmed: "unavailable",
  coordinator_queue_settlement_unconfirmed: "unavailable",
  coordinator_recovery_result_unresolved: "unavailable",
  coordinator_snapshot_lock_contended: "unavailable",
  coordinator_snapshot_binding_invalid: "unavailable",
  coordinator_snapshot_invalid_or_unconfirmed: "unavailable",
  coordinator_snapshot_lock_owner_invalid: "unavailable",
  coordinator_snapshot_lock_release_unconfirmed: "unavailable",
  coordinator_snapshot_lock_unavailable: "unavailable",
  coordinator_snapshot_schema_invalid: "unavailable",
  coordinator_state_observation_unknown: "unavailable",
  coordinator_task_recovery_batch_invalid: "conflict",
  coordinator_task_recovery_batch_mismatch: "conflict",
  coordinator_task_recovery_not_settled: "unavailable",
  coordinator_task_recovery_required: "unavailable",
  coordinator_terminal_replay_mismatch: "unavailable",
  coordinator_workspace_git_unavailable: "unavailable",
  coordinator_workspace_preparation_failed: "unavailable",
  coordinator_workspace_state_unavailable: "unavailable",
  coordinator_workspace_target_observation_unconfirmed: "unavailable",
  coordinator_workspace_target_unconfirmed: "unavailable",
  decision_history_observation_unknown: "unavailable",
  decision_history_recovery_required: "unavailable",
  decision_history_unconfirmed: "unavailable",
  decision_observation_time_invalid: "unavailable",
  decision_result_invalid: "unavailable",
  decision_state_saved_history_unconfirmed: "unavailable",
} as const satisfies Record<
  ExecutionWriteReason,
  keyof typeof executionReplies
>;

/** 既知のコードだけを引き、未登録コードは契約不明として処置する。 */
function knownFailure<K extends string>(
  table: Readonly<Record<K, unknown>>,
  reason: unknown,
): reason is K {
  return typeof reason === "string" && Object.hasOwn(table, reason);
}

/** 未確定の処置は、理由の一致より優先し回復判断に必要な結果を保つ。 */
export function classifyWorkspaceWriteFailure(
  result: Readonly<{
    status: unknown;
    reason?: unknown;
    gitEffectIssued?: unknown;
    manualRecoveryRequired?: unknown;
    releaseFailure?: unknown;
  }>,
): FailureReply {
  // Gitが競合を確定し、途中状態を意図どおり残した。処置不明の503とは区別する。
  if (
    result.status === "blocked" &&
    result.reason === "commit_merge_conflict" &&
    result.gitEffectIssued === true &&
    result.manualRecoveryRequired !== true &&
    typeof result.releaseFailure !== "string"
  )
    return workspaceReplies.conflict;
  if (
    result.status === "unknown" ||
    result.gitEffectIssued === true ||
    result.manualRecoveryRequired === true ||
    typeof result.releaseFailure === "string"
  )
    return workspaceReplies.unavailable;
  return knownFailure(workspaceReasons, result.reason)
    ? workspaceReplies[workspaceReasons[result.reason]]
    : { ...workspaceReplies.unavailable, includeDetails: false };
}

/** 実行結果の認証・相関・受付の確認後、失敗をRESTへ写す。 */
export function classifyExecutionWriteFailure(
  result: Readonly<{
    status?: unknown;
    reason?: unknown;
    effectState?: unknown;
    manualRecoveryRequired?: unknown;
  }>,
): FailureReply {
  if (
    result.status === "unknown" ||
    result.effectState === "unknown" ||
    result.manualRecoveryRequired === true
  )
    return executionReplies.unavailable;
  return knownFailure(executionReasons, result.reason)
    ? executionReplies[executionReasons[result.reason]]
    : { ...executionReplies.unavailable, includeDetails: false };
}
