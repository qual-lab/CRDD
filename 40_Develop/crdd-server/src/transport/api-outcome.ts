/**
 * 書込み結果の固定理由をRESTの応答へ対応付ける。
 * @responsibility 認可済みの失敗結果を分類し、未登録理由を安全側へ倒す。
 * @trace ARCH-000012
 * @boundary ドメイン結果とRESTの状態コード・本文。
 */
import type { ExecutionWriteReason } from "../service/execution.ts";
import type { WorkspaceWriteReason } from "../service/workspace.ts";
import type { ApiErrorResponse } from "./api-types.ts";

type FailureReply = Readonly<{
  status: 400 | 403 | 404 | 409 | 503;
  error: ApiErrorResponse["error"];
  includeDetails: boolean;
}>;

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
  candidate_input_invalid: "invalid",
  commit_create_input_invalid: "invalid",
  commit_merge_input_invalid: "invalid",
  coordinator_candidate_change_invalid: "invalid",
  coordinator_candidate_disposition_invalid: "invalid",
  coordinator_candidate_input_invalid: "invalid",
  coordinator_snapshot_input_invalid: "invalid",
  coordinator_workspace_input_invalid: "invalid",
  reference_input_invalid: "invalid",

  coordinator_candidate_not_authorized: "forbidden",
  coordinator_candidate_removal_not_authorized: "forbidden",
  coordinator_lease_binding_invalid: "forbidden",
  coordinator_lease_identity_invalid: "forbidden",
  worktree_main_not_removable: "forbidden",
  worktree_owner_invalid: "forbidden",

  coordinator_candidate_change_not_found: "absent",
  coordinator_workspace_not_found: "absent",

  candidate_ref_in_use: "conflict",
  candidate_ref_mismatch: "conflict",
  candidate_ref_not_direct: "conflict",
  commit_create_blob_mismatch: "conflict",
  commit_create_content_changed: "conflict",
  commit_create_content_mismatch: "conflict",
  commit_create_deletion_mismatch: "conflict",
  commit_create_parent_mismatch: "conflict",
  commit_create_selection_mismatch: "conflict",
  commit_create_worktree_mismatch: "conflict",
  commit_merge_base_not_integrated: "conflict",
  commit_merge_conflict: "conflict",
  commit_merge_content_changed: "conflict",
  commit_merge_driver_unsupported: "conflict",
  commit_merge_in_progress: "conflict",
  commit_merge_target_changed: "conflict",
  commit_merge_target_mismatch: "conflict",
  commit_merge_tree_mismatch: "conflict",
  coordinator_candidate_mismatch: "conflict",
  coordinator_candidate_pending: "conflict",
  coordinator_candidate_still_referenced: "conflict",
  coordinator_candidate_target_mismatch: "conflict",
  coordinator_workspace_already_recorded: "conflict",
  coordinator_workspace_discard_mismatch: "conflict",
  coordinator_workspace_held: "conflict",
  coordinator_workspace_materials_retained: "conflict",
  coordinator_workspace_not_ready: "conflict",
  coordinator_workspace_target_changed: "conflict",
  coordinator_workspace_target_mismatch: "conflict",
  reference_checked_out: "conflict",
  reference_commit_changed: "conflict",
  reference_not_direct: "conflict",
  reference_repository_changed: "conflict",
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

  candidate_git_failed: "unavailable",
  candidate_ref_removal_unconfirmed: "unavailable",
  candidate_ref_unavailable: "unavailable",
  candidate_ref_unconfirmed: "unavailable",
  commit_create_diff_unavailable: "unavailable",
  commit_create_git_failed: "unavailable",
  commit_create_outcome_unknown: "unavailable",
  commit_merge_ancestry_unavailable: "unavailable",
  commit_merge_commit_failed: "unavailable",
  commit_merge_failed: "unavailable",
  commit_merge_outcome_unknown: "unavailable",
  commit_merge_preview_unavailable: "unavailable",
  commit_merge_state_unavailable: "unavailable",
  commit_merge_status_unavailable: "unavailable",
  commit_merge_target_unavailable: "unavailable",
  commit_merge_unconfirmed: "unavailable",
  commit_temporary_cleanup_unconfirmed: "unavailable",
  commit_temporary_contents_unknown: "unavailable",
  coordinator_candidate_closure_unconfirmed: "unavailable",
  coordinator_candidate_record_unconfirmed: "unavailable",
  coordinator_lease_unavailable: "unavailable",
  coordinator_snapshot_binding_invalid: "unavailable",
  coordinator_snapshot_invalid_or_unconfirmed: "unavailable",
  coordinator_snapshot_lock_contended: "unavailable",
  coordinator_snapshot_lock_owner_invalid: "unavailable",
  coordinator_snapshot_lock_release_unconfirmed: "unavailable",
  coordinator_snapshot_lock_unavailable: "unavailable",
  coordinator_workspace_adoption_not_connected: "unavailable",
  coordinator_workspace_creation_unconfirmed: "unavailable",
  coordinator_workspace_git_unavailable: "unavailable",
  coordinator_workspace_lease_release_unconfirmed: "unavailable",
  coordinator_workspace_operation_unconfirmed: "unavailable",
  coordinator_workspace_record_invalid: "unavailable",
  coordinator_workspace_state_unavailable: "unavailable",
  coordinator_workspace_target_observation_unconfirmed: "unavailable",
  coordinator_workspace_target_unconfirmed: "unavailable",
  reference_commit_unavailable: "unavailable",
  reference_deadline_exceeded: "unavailable",
  reference_observation_unknown: "unavailable",
  reference_result_unconfirmed: "unavailable",
  reference_temporary_cleanup_unconfirmed: "unavailable",
  reference_update_rejected: "unavailable",
  reference_worktree_observation_unavailable: "unavailable",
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
  coordinator_acceptance_revision_mismatch: "conflict",
  coordinator_cancelled_before_task_effect: "conflict",
  coordinator_decision_not_observed: "conflict",
  coordinator_decision_revision_mismatch: "conflict",
  coordinator_execution_identity_mismatch: "conflict",
  coordinator_existing_state_identity_mismatch: "conflict",
  coordinator_explicit_workspace_adoption_required: "conflict",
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
  coordinator_workspace_adoption_required: "conflict",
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
  table: Readonly<Record<K, string>>,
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
