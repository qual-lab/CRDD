/**
 * REST書込み結果の固定コード対応を検証する。
 * @trace ARCH-000012
 * @trace RFD-UT-036
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExecutionWriteReason } from "../../src/service/execution.ts";
import type { WorkspaceWriteReason } from "../../src/service/workspace.ts";
import {
  classifyAiSelectionFailure,
  classifyDefinitionFailure,
  classifyExecutionWriteFailure,
  classifyManagementWriteFailure,
  classifyRepositoryActionFailure,
  classifyWorkspaceWriteFailure,
} from "../../src/transport/api-outcome.ts";

test("実行定義とAI選定は同じ失敗理由でも公開可能な詳細を区別する", () => {
  assert.deepEqual(classifyDefinitionFailure("blocked", "target_missing"), {
    status: 404,
    error: "execution_definition_unavailable",
    includeDetails: false,
  });
  assert.equal(
    classifyDefinitionFailure("blocked", "target_referenced")?.status,
    409,
  );
  assert.equal(classifyDefinitionFailure("blocked", "unlisted")?.status, 503);
  assert.equal(
    classifyDefinitionFailure("unknown", undefined)?.includeDetails,
    true,
  );
  assert.equal(
    classifyAiSelectionFailure(
      "blocked",
      "ai_selection_config_invalid",
      false,
      false,
    ),
    undefined,
  );
  assert.equal(
    classifyAiSelectionFailure(
      "blocked",
      "ai_selection_config_invalid",
      true,
      false,
    )?.status,
    400,
  );
  assert.equal(
    classifyAiSelectionFailure(
      "blocked",
      "ai_selection_boundary_unconfirmed",
      false,
      false,
    )?.status,
    503,
  );
  assert.equal(
    classifyAiSelectionFailure(
      "blocked",
      "ai_selection_access_unconfirmed",
      true,
      true,
    )?.includeDetails,
    false,
  );
});

test("Gitの確認済み拒否・競合・観測不明を認可拒否と区別する", () => {
  for (const reason of [
    "prepare_rejected",
    "unprepare_rejected",
    "revision_creation_rejected",
    "publication_rejected",
  ])
    assert.equal(
      classifyRepositoryActionFailure({ status: "blocked", reason }).status,
      422,
    );
  assert.equal(
    classifyRepositoryActionFailure({
      status: "blocked",
      reason: "publication_revision_changed",
    }).status,
    409,
  );
  assert.equal(
    classifyRepositoryActionFailure({
      status: "unknown",
      reason: "publication_result_unknown",
    }).status,
    503,
  );
  assert.equal(
    classifyRepositoryActionFailure({
      status: "blocked",
      reason: "prepare_external_filter_unavailable",
    }).status,
    503,
  );
  assert.equal(
    classifyManagementWriteFailure({
      status: "rejected",
      reason: "management_revision_conflict",
    }).status,
    409,
  );
  assert.equal(
    classifyManagementWriteFailure({
      status: "rejected",
      reason: "management_request_rejected",
    }).status,
    403,
  );
});

const workspaceExpected = {
  commit_merge_input_invalid: 400,
  coordinator_snapshot_input_invalid: 400,
  coordinator_workspace_input_invalid: 400,
  coordinator_workspace_not_authorized: 403,
  coordinator_lease_binding_invalid: 403,
  coordinator_lease_identity_invalid: 403,
  worktree_main_not_removable: 403,
  worktree_owner_invalid: 403,
  coordinator_workspace_not_found: 404,
  commit_merge_base_not_integrated: 409,
  commit_merge_already_integrated: 409,
  commit_merge_conflict: 409,
  commit_merge_driver_unsupported: 409,
  commit_merge_in_progress: 409,
  commit_merge_source_base_mismatch: 409,
  commit_merge_source_changed: 409,
  commit_merge_target_changed: 409,
  commit_merge_target_mismatch: 409,
  coordinator_workspace_merge_identity_mismatch: 409,
  coordinator_workspace_already_recorded: 409,

  coordinator_workspace_held: 409,
  coordinator_workspace_materials_retained: 409,
  coordinator_workspace_not_ready: 409,
  coordinator_workspace_target_changed: 409,
  coordinator_workspace_target_mismatch: 409,
  workspace_creation_branch_head_changed: 409,
  workspace_creation_confirmation_required: 409,
  workspace_operation_lock_present: 409,
  worktree_branch_in_use: 409,
  worktree_branch_not_direct: 409,
  worktree_changes_not_discarded: 409,
  worktree_head_changed: 409,
  worktree_locked: 409,
  worktree_target_changed: 409,
  worktree_target_exists: 409,
  worktree_target_mismatch: 409,
  coordinator_workspace_generation_conflict: 409,
  commit_merge_ancestry_unavailable: 503,
  commit_merge_failed: 503,
  commit_merge_outcome_unknown: 503,
  commit_merge_state_unavailable: 503,
  commit_merge_source_unavailable: 503,
  commit_merge_target_unavailable: 503,
  commit_merge_unconfirmed: 503,
  coordinator_workspace_merge_record_unconfirmed: 503,
  coordinator_lease_unavailable: 409,
  coordinator_snapshot_binding_invalid: 503,
  coordinator_snapshot_invalid_or_unconfirmed: 503,
  coordinator_snapshot_lock_contended: 503,
  coordinator_snapshot_lock_owner_invalid: 503,
  coordinator_snapshot_lock_release_unconfirmed: 503,
  coordinator_snapshot_lock_unavailable: 503,
  coordinator_workspace_creation_unconfirmed: 503,
  coordinator_workspace_git_unavailable: 503,
  coordinator_workspace_lease_release_unconfirmed: 503,
  coordinator_workspace_operation_unconfirmed: 503,
  coordinator_workspace_record_invalid: 503,
  coordinator_workspace_state_unavailable: 503,
  coordinator_workspace_target_observation_unconfirmed: 503,
  coordinator_workspace_target_unconfirmed: 503,
  workspace_directory_boundary_invalid: 503,
  workspace_operation_lock_requires_manual_review: 503,
  worktree_branch_remove_failed: 503,
  worktree_branch_remove_unconfirmed: 503,
  worktree_create_failed: 503,
  worktree_create_unconfirmed: 503,
  worktree_deadline_exceeded: 503,
  worktree_git_outcome_unknown: 503,
  worktree_observation_or_effect_failed: 503,
  worktree_parent_cleanup_unconfirmed: 503,
  worktree_ref_unavailable: 503,
  worktree_remove_failed: 503,
  worktree_remove_unconfirmed: 503,
  worktree_repository_invalid: 503,
  worktree_status_unavailable: 503,
  working_tree_status_unavailable: 503,
} as const satisfies Record<WorkspaceWriteReason, number>;

const executionExpected = {
  ai_selection_request_invalid: 400,
  coordinator_acceptance_decision_request_invalid: 400,
  coordinator_decision_input_invalid: 400,
  coordinator_execution_input_invalid: 400,
  coordinator_objective_request_invalid: 400,
  coordinator_queue_input_invalid: 400,
  coordinator_snapshot_input_invalid: 400,
  coordinator_state_query_invalid: 400,
  coordinator_task_request_invalid: 400,
  decision_answer_invalid: 400,
  decision_closure_invalid: 400,
  decision_identity_invalid: 400,
  decision_input_invalid: 400,
  decision_request_invalid: 400,
  coordinator_authenticated_principal_not_verified: 403,
  coordinator_binding_not_verified: 403,
  coordinator_decision_target_or_principal_mismatch: 403,
  coordinator_repository_root_not_verified: 403,
  mcp_execution_access_unavailable: 403,
  coordinator_objective_request_not_found: 404,
  coordinator_workspace_not_found: 404,
  ai_selection_choice_unsupported: 409,
  ai_selection_config_invalid: 409,
  ai_selection_file_invalid: 409,
  ai_selection_not_configured: 409,
  coordinator_acceptance_decision_duplicate: 409,
  coordinator_acceptance_decision_not_applied: 409,
  coordinator_cancelled_before_task_effect: 409,
  coordinator_decision_not_observed: 409,
  coordinator_decision_revision_mismatch: 409,
  coordinator_execution_identity_mismatch: 409,
  coordinator_existing_state_identity_mismatch: 409,
  coordinator_objective_already_cancelled: 409,
  coordinator_objective_already_running: 409,
  coordinator_objective_cancelled_before_start: 409,
  coordinator_objective_human_decision_required: 409,
  coordinator_snapshot_absent: 409,
  coordinator_objective_leased: 409,
  coordinator_objective_preparation_blocked: 409,
  coordinator_objective_queued_waiting_foreground: 409,
  coordinator_objective_replan_required: 409,
  coordinator_objective_request_identity_conflict: 409,
  coordinator_objective_request_reused: 409,
  coordinator_objective_running: 409,
  coordinator_objective_selection_mismatch: 409,
  coordinator_objective_waiting_foreground: 409,
  coordinator_operation_cancelled: 409,
  coordinator_quality_acceptance_required: 409,
  coordinator_queue_identity_conflict: 409,
  coordinator_queue_generation_conflict: 409,
  coordinator_queue_owner_mismatch: 409,
  coordinator_replan_required: 409,
  coordinator_state_generation_conflict: 409,
  coordinator_task_execution_set_invalid: 409,
  coordinator_tasks_already_integration_pending: 409,
  coordinator_tasks_completed_integration_pending: 409,
  coordinator_workspace_target_changed: 409,
  coordinator_workspace_target_mismatch: 409,
  decision_answer_conflict: 409,
  decision_answered_unapplied: 409,
  decision_application_conditions_unmet: 409,
  decision_application_invalid: 409,
  decision_application_not_evaluated: 409,
  decision_blocker_reproposal_invalid: 409,
  decision_blocker_retired: 409,
  decision_closure_conflict: 409,
  decision_identity_conflict: 409,
  decision_identity_retired: 409,
  decision_not_answered: 409,
  decision_not_observed: 409,
  decision_not_pending: 409,
  decision_proposal_not_current: 409,
  decision_queue_changed: 409,
  decision_records_retired: 409,
  decision_replay_state_changed: 409,
  decision_scope_approval_pending: 409,
  decision_target_changed: 409,
  decision_target_changed_before_save: 409,
  decision_target_mismatch: 409,
  ai_selection_observation_failed: 503,
  ai_selection_boundary_unconfirmed: 503,
  ai_selection_read_unconfirmed: 503,
  coordinator_acceptance_boundary_unknown: 503,
  coordinator_acceptance_state_saved_history_unconfirmed: 503,
  coordinator_decision_observation_unknown: 503,
  coordinator_decision_result_unconfirmed: 503,
  coordinator_decision_state_saved_history_unconfirmed: 503,
  coordinator_execution_observation_unknown: 503,
  coordinator_external_recovery_required: 503,
  coordinator_lease_unavailable: 503,
  coordinator_objective_recovery_required: 503,
  coordinator_owner_loss_recovery_unresolved: 503,
  coordinator_queue_observation_unknown: 503,
  coordinator_queue_release_not_settled: 503,
  coordinator_queue_release_settlement_unconfirmed: 503,
  coordinator_queue_settlement_unconfirmed: 503,
  coordinator_recovery_result_unresolved: 503,
  coordinator_snapshot_lock_contended: 503,
  coordinator_snapshot_binding_invalid: 503,
  coordinator_snapshot_invalid_or_unconfirmed: 503,
  coordinator_snapshot_lock_owner_invalid: 503,
  coordinator_snapshot_lock_release_unconfirmed: 503,
  coordinator_snapshot_lock_unavailable: 503,
  coordinator_snapshot_schema_invalid: 503,
  coordinator_state_observation_unknown: 503,
  coordinator_task_recovery_batch_invalid: 409,
  coordinator_task_recovery_batch_mismatch: 409,
  coordinator_task_recovery_not_settled: 503,
  coordinator_task_recovery_required: 503,
  coordinator_terminal_replay_mismatch: 503,
  coordinator_workspace_git_unavailable: 503,
  coordinator_workspace_preparation_failed: 503,
  coordinator_workspace_state_unavailable: 503,
  coordinator_workspace_target_observation_unconfirmed: 503,
  coordinator_workspace_target_unconfirmed: 503,
  decision_history_observation_unknown: 503,
  decision_history_recovery_required: 503,
  decision_history_unconfirmed: 503,
  decision_observation_time_invalid: 503,
  decision_result_invalid: 503,
  decision_state_saved_history_unconfirmed: 503,
} as const satisfies Record<ExecutionWriteReason, number>;

/** @trace ARCH-000012 */
test("Workspaceと実行の登録済み拒否理由を固定のHTTP状態へ写す", () => {
  for (const [reason, status] of Object.entries(workspaceExpected)) {
    const result = classifyWorkspaceWriteFailure({ status: "blocked", reason });
    assert.equal(result.status, status, reason);
    assert.equal(result.includeDetails, status !== 404, reason);
    assert.equal(
      result.error,
      reason === "coordinator_workspace_generation_conflict"
        ? reason
        : (
            {
              400: "invalid_request",
              403: "workspace_operation_rejected",
              404: "workspace_unavailable",
              409: "workspace_conflict",
              503: "workspace_outcome_unconfirmed",
            } as const
          )[status],
      reason,
    );
  }
  for (const [reason, status] of Object.entries(executionExpected)) {
    const result = classifyExecutionWriteFailure({ status: "blocked", reason });
    assert.equal(result.status, status, reason);
    assert.equal(
      result.includeDetails,
      status === 409 || status === 503,
      reason,
    );
    assert.equal(
      result.error,
      (
        {
          400: "execution_input_invalid",
          403: "execution_access_unavailable",
          404: "resource_not_found",
          409: "execution_conflict",
          503: "execution_result_unconfirmed",
        } as const
      )[status],
      reason,
    );
  }
});

/** @trace ARCH-000012 */
test("未登録の理由は語尾や継承キーで分類せず固定の503だけを返す", () => {
  for (const reason of [
    "synthetic_input_invalid",
    "synthetic_not_authorized",
    "synthetic_target_mismatch",
    "synthetic_not_found",
    "synthetic_observation_unknown",
    "toString",
    undefined,
  ]) {
    assert.deepEqual(
      classifyWorkspaceWriteFailure({ status: "blocked", reason }),
      {
        status: 503,
        error: "workspace_outcome_unconfirmed",
        includeDetails: false,
      },
    );
    assert.deepEqual(
      classifyExecutionWriteFailure({ status: "blocked", reason }),
      {
        status: 503,
        error: "execution_result_unconfirmed",
        includeDetails: false,
      },
    );
  }
});

/** @trace ARCH-000012 */
test("処置未確定と回復義務は入力拒否や世代差より優先し結果を保つ", () => {
  const workspace = {
    status: "blocked",
    reason: "coordinator_workspace_generation_conflict",
  };
  for (const observation of [
    { status: "unknown" },
    { gitEffectIssued: true },
    { manualRecoveryRequired: true },
    { releaseFailure: "release_unknown" },
  ]) {
    assert.deepEqual(
      classifyWorkspaceWriteFailure({ ...workspace, ...observation }),
      {
        status: 503,
        error: "workspace_outcome_unconfirmed",
        includeDetails: true,
      },
    );
  }
  const execution = {
    status: "blocked",
    reason: "coordinator_decision_input_invalid",
  };
  for (const observation of [
    { status: "unknown" },
    { effectState: "unknown" },
    { manualRecoveryRequired: true },
    {
      status: "completed",
      manualRecoveryRequired: true,
      effectState: "settled",
    },
  ]) {
    assert.deepEqual(
      classifyExecutionWriteFailure({ ...execution, ...observation }),
      {
        status: 503,
        error: "execution_result_unconfirmed",
        includeDetails: true,
      },
    );
  }
});

/** @trace ARCH-000012 */
test("Gitに残した既知の内容競合だけを処置後でも409とする", () => {
  const conflict = {
    status: "blocked",
    reason: "commit_merge_conflict",
    gitEffectIssued: true,
  };
  assert.deepEqual(classifyWorkspaceWriteFailure(conflict), {
    status: 409,
    error: "workspace_conflict",
    includeDetails: true,
  });
  assert.equal(
    classifyWorkspaceWriteFailure({ ...conflict, status: "unknown" }).status,
    503,
  );
  assert.equal(
    classifyWorkspaceWriteFailure({
      ...conflict,
      releaseFailure: "unconfirmed",
    }).status,
    503,
  );
  assert.equal(
    classifyWorkspaceWriteFailure({
      ...conflict,
      reason: "commit_merge_failed",
    }).status,
    503,
  );
});
