/**
 * 現在認可済みのサービス結果を公開応答へ対応付ける。
 * @responsibility 固定理由、状態コード、公開可能な詳細・回復参照を分類する。
 * @trace ARCH-000012
 * @boundary HTTP・MCPが利用する結果の投影。要求配送や認可そのものは実行しない。
 */
import type { ManagementOperationOutcome } from "@qual-lab/crdd-access-management";
import type { WorkAttemptResult } from "../service/attempt.ts";
import type { prepareWorkDefinitionReply } from "../service/definition.ts";
import { readRecoveryReference } from "../service/workspace.ts";
import type { executeServerWorkDecision } from "../service/decision.ts";
import {
  type RecordWriteReason,
  recordWriteFailures,
  workContention,
  workDecisionConflictReasons,
} from "./catalog.ts";
import type { ApiErrorResponse } from "./http.ts";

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
      case "workspace_busy":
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
      // 単体の送信で、ホストを確認できない・認証できないと既知の文言で分かった（送信していない、N4）。
      case "remote_host_unverified":
      case "remote_authentication_failed":
        return {
          status: 422,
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

/** 記録側が拒否した理由を、利用側の処置に必要なHTTPの区分へ対応付ける。 */
export function classifyRecordWriteFailure(
  reason: RecordWriteReason,
): FailureReply {
  const status = knownFailure(recordWriteFailures, reason)
    ? recordWriteFailures[reason].status
    : 503;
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

type Reason = Extract<WorkAttemptResult, { status: "blocked" }>["reason"];
type Failure = Readonly<{
  status: 400 | 403 | 404 | 409 | 503;
  error: ApiErrorResponse["error"];
}>;
type Context = "objective" | "cancel" | "task";

const invalid = { status: 400, error: "invalid_request" } as const;
const denied = { status: 403, error: "request_rejected" } as const;
const definitionNotPermitted = {
  status: 403,
  error: "definition_not_permitted",
} as const;
const taskMissing = { status: 404, error: "work_attempt_not_found" } as const;
const objectiveMissing = {
  status: 404,
  error: "work_definition_not_found",
} as const;
const notReady = { status: 409, error: "work_attempt_not_ready" } as const;
const notCancellable = {
  status: 409,
  error: "work_attempt_not_cancellable",
} as const;
const unavailable = {
  status: 503,
  error: "execution_definition_unavailable",
} as const;

const temporaryContention = {
  status: workContention.status,
  reason: workContention.reason,
} as const;

/** 未発行と分かる一時的な競合だけを、全入口で共通に案内する。 @trace ARCH-000012 */
export const workContentionOutcome = {
  kind: "failure",
  http: {
    status: 503,
    error: temporaryContention.reason,
    retryAfterSeconds: workContention.retryAfterSeconds,
    details: temporaryContention,
  },
  value: temporaryContention,
} as const;

/** 判断の内訳や他人の存在は、拒否・不明の応答から推測できないようにする。 */
export function projectWorkDecisionOutcome(
  result: Awaited<ReturnType<typeof executeServerWorkDecision>>,
  write: boolean,
) {
  if (
    "decision" in result &&
    (result.status === "created" ||
      result.status === "saved" ||
      result.status === "applied" ||
      result.status === "available")
  )
    return {
      kind: "decision",
      http: { status: result.status === "created" ? 201 : 200 },
      value: result.decision,
    } as const;
  if (result.status === "available" && "value" in result)
    return {
      kind: "read",
      http: { status: 200 },
      value: result.value,
    } as const;
  const reason = "reason" in result ? result.reason : undefined;
  if (reason === "lock_contended" || reason === "work_contended")
    return workContentionOutcome;
  if (write && reason === "attempt_dispatch_unavailable") {
    const value = { status: "blocked", reason } as const;
    return {
      kind: "failure",
      http: { ...unavailable, details: value },
      value,
    } as const;
  }
  const conflict = workDecisionConflictReasons.find(
    (choice) => choice === reason,
  );
  if (conflict) {
    const value = { status: "blocked", reason: conflict } as const;
    return {
      kind: "failure",
      http: { status: 409, error: "work_decision_conflict", details: value },
      value,
    } as const;
  }
  if (result.status === "unconfirmed") {
    const value = {
      status: "unconfirmed",
      ...("decisionId" in result && result.decisionId
        ? { decisionId: result.decisionId }
        : {}),
      ...("recoveryId" in result && result.recoveryId
        ? { recoveryId: result.recoveryId }
        : {}),
    } as const;
    return {
      kind: "failure",
      http: { ...unavailable, details: value },
      value,
    } as const;
  }
  const http =
    result.status === "missing"
      ? ({ status: 404, error: "resource_not_found" } as const)
      : result.status === "blocked" &&
          (reason === "invalid_input" ||
            (write && reason === "decision_content_not_permitted"))
        ? invalid
        : result.status === "blocked" && reason === "not_authorized"
          ? denied
          : unavailable;
  const value =
    http.status === 404
      ? ({ status: "missing" } as const)
      : http.status === 503
        ? ({ status: "unconfirmed" } as const)
        : ({
            status: "blocked",
            reason: http.status === 403 ? "not_authorized" : "invalid_request",
          } as const);
  return { kind: "failure", http, value } as const;
}

/** 定義の結果は両入口で同じ分類と公開範囲を使う。内部の参照は含めない。 @trace ARCH-000012 */
export function projectWorkDefinitionOutcome(
  result: ReturnType<Awaited<ReturnType<typeof prepareWorkDefinitionReply>>>,
  read = false,
) {
  switch (result.status) {
    case "available":
      return {
        kind: "read",
        http: { status: 200 },
        value: result.value,
      } as const;
    case "created":
      return {
        kind: "created",
        http: { status: 201 },
        value: { id: result.id },
      } as const;
    case "updated":
    case "deleted":
      return {
        kind: result.status,
        http: { status: 200 },
        value: { id: result.id },
      } as const;
    case "missing":
      return {
        kind: "failure",
        http: objectiveMissing,
        value: { status: "missing" },
      } as const;
    case "blocked": {
      const reason = "reason" in result ? result.reason : undefined;
      if (reason === "lock_contended") return workContentionOutcome;
      const value = {
        status: "blocked",
        ...(reason !== undefined && { reason }),
      } as const;
      const http =
        reason === "invalid_input"
          ? invalid
          : reason === "definition_not_permitted"
            ? read
              ? definitionNotPermitted
              : denied
            : reason === "not_authorized"
              ? denied
              : reason === "already_exists" ||
                  reason === "membership_unconfirmed" ||
                  reason === "definition_referenced" ||
                  reason === "definition_in_use"
                ? ({
                    status: 409,
                    error: "work_definition_conflict",
                    details: value,
                  } as const)
                : { ...unavailable, details: value };
      return { kind: "failure", http, value } as const;
    }
    case "unconfirmed": {
      const recoveryId = readRecoveryReference(result);
      const value = {
        status: "unconfirmed",
        ...(recoveryId !== undefined && { recoveryId }),
      } as const;
      return {
        kind: "failure",
        http: { ...unavailable, details: value },
        value,
      } as const;
    }
  }
  return result satisfies never;
}
const blocked = {
  invalid_input: invalid,
  definition_not_permitted: definitionNotPermitted,
  attempt_missing: taskMissing,
  objective_missing: objectiveMissing,
  not_authorized: denied,
  task_in_use: notReady,
  objective_in_use: notReady,
  objective_inactive: notReady,
  objective_paused: notReady,
  objective_not_owner: notReady,
  dependencies_pending: notReady,
  attempt_not_retryable: notReady,
  workspace_busy: notReady,
  attempt_not_cancellable: "cancel_conflict",
  work_contended: workContentionOutcome.http,
  membership_changed: "cancel_conflict",
  workspace_unavailable: unavailable,
  // 子の状態は利用者の取得・展開で解消できるため、受付条件の不一致として返す。
  workspace_submodule_fetch_required: notReady,
  workspace_submodule_unexpanded: notReady,
  // 未コミットの子の追加・削除は、利用者のステージ・コミットか取り消しで解消する（Q9）。
  workspace_submodule_uncommitted: notReady,
  storage_unavailable: unavailable,
  attempt_in_progress: notReady,
  attempt_dispatch_unavailable: unavailable,
  graph_invalid: unavailable,
  lock_contended: workContentionOutcome.http,
  stale_completion: unavailable,
  task_unsuccessful: unavailable,
} as const satisfies Record<Reason, Failure | "cancel_conflict">;

/** 通信方式によらず、現在認可済みの固定理由と公開用の回復参照だけを返す。 @trace ARCH-000012 */
export function projectWorkAttemptOutcome(
  result: WorkAttemptResult,
  context: Context,
) {
  switch (result.status) {
    case "available":
      return {
        kind: "read",
        http: { status: 200 },
        value: result.value,
      } as const;
    case "saved":
      return {
        kind: "changed",
        http: { status: 200 },
        value: { status: result.status, state: result.state },
      } as const;
    case "cancelled":
      return {
        kind: "changed",
        http: { status: 200 },
        value: {
          status: result.status,
          taskId: result.taskId,
          attemptId: result.attemptId,
        },
      } as const;
    case "continuation_accepted":
      return {
        kind: "objective_accepted",
        http: { status: 202 },
        value: { status: result.status },
      } as const;
    case "queued":
    case "cancellation_requested":
      return {
        kind: "attempt_accepted",
        http: { status: 202 },
        value: {
          status: result.status,
          taskId: result.taskId,
          attemptId: result.attemptId,
        },
      } as const;
    case "blocked": {
      const meaning = blocked[result.reason];
      if (meaning === workContentionOutcome.http)
        return { ...workContentionOutcome, toolError: true } as const;
      const http =
        meaning === "cancel_conflict"
          ? context === "cancel"
            ? notCancellable
            : notReady
          : meaning;
      const value = { status: "blocked", reason: result.reason } as const;
      return {
        kind: "failure",
        http: {
          ...http,
          ...((http.status === 409 || http.status === 503) && {
            details: value,
          }),
        },
        value,
        toolError: true,
      } as const;
    }
    case "missing":
      return {
        kind: "failure",
        http: context === "objective" ? objectiveMissing : taskMissing,
        value: { status: result.status },
        toolError: true,
      } as const;
    case "unconfirmed": {
      const reason = "reason" in result ? result.reason : undefined;
      const recoveryId = readRecoveryReference(result);
      const pair =
        "taskId" in result &&
        "attemptId" in result &&
        typeof result.taskId === "string" &&
        typeof result.attemptId === "string"
          ? { taskId: result.taskId, attemptId: result.attemptId }
          : undefined;
      const value = {
        status: "unconfirmed",
        ...(typeof reason === "string" && { reason }),
        ...(recoveryId !== undefined && { recoveryId }),
        ...pair,
      } as const;
      return {
        kind: "failure",
        http: {
          ...unavailable,
          ...((value.reason !== undefined ||
            value.recoveryId !== undefined ||
            pair) && {
            details: value,
          }),
        },
        value,
        toolError: true,
      } as const;
    }
  }
  return result satisfies never;
}

type WorkspaceGitFailure = Readonly<{
  status: 400 | 403 | 404 | 409 | 422 | 503;
  error: ApiErrorResponse["error"];
  details: boolean;
}>;
const gitInvalid = {
  status: 400,
  error: "invalid_request",
  details: false,
} as const satisfies WorkspaceGitFailure;
const gitConflict = {
  status: 409,
  error: "workspace_conflict",
  details: true,
} as const satisfies WorkspaceGitFailure;
const gitRejected = {
  status: 422,
  error: "repository_action_rejected",
  details: true,
} as const satisfies WorkspaceGitFailure;
const gitUnavailable = {
  status: 503,
  error: "workspace_unavailable",
  details: true,
} as const satisfies WorkspaceGitFailure;
const gitUnconfirmed = {
  status: 503,
  error: "workspace_outcome_unconfirmed",
  details: true,
} as const satisfies WorkspaceGitFailure;

/**
 * 作業領域どうしの取り込み・取得・プル・子の操作が止めた理由の明示表。
 * 表にない理由は既知の拒否として扱わず、結果を確かめられない503で返す（D-45改）。
 * @trace ARCH-000012
 */
export const workspaceGitBlockedReasons = {
  invalid_input: gitInvalid,
  commit_merge_input_invalid: { ...gitInvalid, details: true },
  retrieval_input_invalid: { ...gitInvalid, details: true },
  workspace_submodule_invalid_input: { ...gitInvalid, details: true },
  not_authorized: { status: 404, error: "resource_not_found", details: false },
  retrieval_not_authorized: {
    status: 403,
    error: "retrieval_not_authorized",
    details: true,
  },
  git_commit_identity_unavailable: {
    status: 403,
    error: "git_commit_identity_unavailable",
    details: false,
  },
  workspace_missing: {
    status: 404,
    error: "resource_not_found",
    details: false,
  },
  workspace_submodule_not_found: {
    status: 404,
    error: "resource_not_found",
    details: true,
  },
  workspace_busy: gitConflict,
  commit_merge_source_changed: gitConflict,
  commit_merge_target_changed: gitConflict,
  commit_merge_in_progress: gitConflict,
  commit_merge_conflict: gitConflict,
  commit_merge_driver_unsupported: gitConflict,
  commit_merge_worktree_changes: gitConflict,
  retrieval_upstream_not_configured: gitConflict,
  workspace_submodule_conflict: gitConflict,
  workspace_submodule_changed: gitConflict,
  workspace_submodule_declaration_unsupported: gitConflict,
  retrieval_url_unsupported: gitRejected,
  retrieval_revision_unavailable: gitRejected,
  retrieval_rejected: gitRejected,
  remote_host_unverified: {
    status: 422,
    error: "remote_host_unverified",
    details: true,
  },
  remote_authentication_failed: {
    status: 422,
    error: "remote_authentication_failed",
    details: true,
  },
  workspace_submodule_unconfirmed: {
    status: 503,
    error: "workspace_submodule_unconfirmed",
    details: true,
  },
  retrieval_target_unavailable: gitUnavailable,
  workspace_unavailable: gitUnavailable,
} as const satisfies Record<string, WorkspaceGitFailure>;

/**
 * 作業領域のGit操作の結果を、HTTPとMCPへ同じ分類で返す。
 * @trace ARCH-000012
 * @returns HTTPの状態・エラーコード・詳細と、MCPへ返す値。
 */
export function projectWorkspaceGitOutcome(
  result: Readonly<{ status: string; reason?: string; details?: unknown }>,
) {
  if (result.status !== "blocked" && result.status !== "unconfirmed")
    return {
      kind: "completed",
      http: { status: 200 },
      value: result,
      toolError: false,
    } as const;
  const reason = typeof result.reason === "string" ? result.reason : "";
  const known =
    result.status === "blocked" &&
    knownFailure(workspaceGitBlockedReasons, reason);
  // 表にない拒否は既知の拒否として扱わず、HTTPとMCPのどちらでも結果不明として返す（F4）。
  const value = {
    status: known ? "blocked" : "unconfirmed",
    reason: known && reason === "invalid_input" ? "invalid_request" : reason,
    // 衝突した既存の子だけを、拒否の理由に添えて返す（M2）。
    ...(known &&
      reason === "workspace_submodule_conflict" &&
      result.details !== undefined && { details: result.details }),
  } as const;
  const failure: WorkspaceGitFailure = known
    ? workspaceGitBlockedReasons[reason]
    : gitUnconfirmed;
  return {
    kind: "failure",
    http: {
      status: failure.status,
      error: failure.error,
      ...(failure.details && { details: value }),
    },
    value,
    toolError: true,
  } as const;
}

/**
 * 登録済み作業領域の除外設定の処置が止めた理由の状態コード。
 * 表にない理由は既知の拒否として扱わず、503で返す。
 * @trace ARCH-000012
 */
const workspaceIgnoreFailureStatuses: Readonly<
  Record<string, 400 | 403 | 409>
> = {
  workspace_ignore_invalid_input: 400,
  workspace_ignore_protected_path: 403,
  workspace_ignore_secret_detected: 403,
  workspace_ignore_not_authorized: 403,
  workspace_ignore_unmanaged: 409,
};

/**
 * 登録済み作業領域の子（サブモジュール）の一覧・展開が止めた理由の状態コード。
 * 表にない理由は既知の拒否として扱わず、503で返す。
 * @trace ARCH-000012
 */
const workspaceSubmoduleFailureStatuses: Readonly<
  Record<string, 400 | 403 | 409>
> = {
  workspace_submodule_invalid_input: 400,
  workspace_submodule_not_authorized: 403,
  workspace_submodule_secret_detected: 403,
  workspace_submodule_fetch_required: 409,
  workspace_submodule_changed: 409,
};

/**
 * 除外設定の処置の拒否理由をHTTPの状態コードへ対応付ける。
 * @trace ARCH-000012
 */
export function workspaceIgnoreFailureStatus(
  reason: string,
): 400 | 403 | 409 | 503 {
  return (
    (Object.hasOwn(workspaceIgnoreFailureStatuses, reason) &&
      workspaceIgnoreFailureStatuses[reason]) ||
    503
  );
}

/**
 * 子の一覧・展開の拒否理由をHTTPの状態コードへ対応付ける。
 * @trace ARCH-000012
 */
export function workspaceSubmoduleFailureStatus(
  reason: string,
): 400 | 403 | 409 | 503 {
  return (
    (Object.hasOwn(workspaceSubmoduleFailureStatuses, reason) &&
      workspaceSubmoduleFailureStatuses[reason]) ||
    503
  );
}

/**
 * 登録済み作業領域の読取り（詳細・変更・ファイル・差分）が止めた理由を公開応答へ対応付ける。
 * 機密を検出したファイルだけ理由を返し、表にない理由は観測不能の503とする。
 * @trace ARCH-000012
 */
export function projectRegisteredWorkspaceReadFailure(reason: string) {
  if (reason === "invalid_input")
    return { status: 400, error: "invalid_request", details: false } as const;
  if (reason === "not_authorized")
    return { status: 403, error: "request_rejected", details: false } as const;
  if (reason === "workspace_file_secret_detected")
    return {
      status: 403,
      error: "workspace_file_secret_detected",
      details: false,
    } as const;
  return {
    status: 503,
    error: "workspace_unavailable",
    details: true,
  } as const;
}
