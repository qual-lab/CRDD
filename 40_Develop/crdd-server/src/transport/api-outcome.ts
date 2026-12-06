/**
 * 書込み結果の固定理由をRESTの応答へ対応付ける。
 * @responsibility 認可済みの失敗結果を分類し、未登録理由を安全側へ倒す。
 * @trace ARCH-000012
 * @boundary ドメイン結果とRESTの状態コード・本文。
 */

import type { ManagementOperationOutcome } from "@qual-lab/crdd-access-management";
import type { RecordOperations } from "../service/records.ts";
import type { ApiErrorResponse } from "./api-types.ts";

type FailureReply = Readonly<{
  status: 400 | 403 | 404 | 409 | 422 | 503;
  error: ApiErrorResponse["error"];
  includeDetails: boolean;
}>;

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
      case "workspace_missing":
        return {
          status: 404,
          error: "resource_not_found",
          includeDetails: false,
        };
      case "coordinator_lease_unavailable":
        return {
          status: 409,
          error: "workspace_conflict",
          includeDetails: true,
        };
      case "repository_action_not_authorized":
        return {
          status: 403,
          error: "repository_action_rejected",
          includeDetails: false,
        };
      case "git_commit_identity_unavailable":
        return {
          status: 403,
          error: result.reason,
          includeDetails: false,
        };
      case "publication_revision_changed":
      case "publication_target_unavailable":
        return {
          status: 409,
          error: result.reason,
          includeDetails: true,
        };
      case "prepare_secret_detected":
        return {
          status: 422,
          error: "prepare_secret_detected",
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

/** 既知のコードだけを引き、未登録コードは契約不明として処置する。 */
function knownFailure<K extends string>(
  table: Readonly<Record<K, unknown>>,
  reason: unknown,
): reason is K {
  return typeof reason === "string" && Object.hasOwn(table, reason);
}
