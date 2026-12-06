/**
 * 分割保存の試行結果を、RESTとMCPに共通の規則で分類する。
 * @trace ARCH-000012
 * @boundary 現在認可を確認した結果だけを受け取る。通信と認可は実行しない。
 */
import type {
  executeServerWorkDecision,
  prepareWorkDefinitionReply,
  WorkAttemptResult,
} from "../service/work-attempt-execution.ts";
import type { ApiErrorResponse } from "./api-types.ts";
import { workDecisionConflictReasons } from "./operation-catalog.ts";

type Reason = Extract<WorkAttemptResult, { status: "blocked" }>["reason"];
type Failure = Readonly<{
  status: 400 | 403 | 404 | 409 | 503;
  error: ApiErrorResponse["error"];
}>;
type Context = "objective" | "cancel" | "task";

const invalid = { status: 400, error: "invalid_request" } as const;
const denied = { status: 403, error: "request_rejected" } as const;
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
  status: "blocked",
  reason: "lock_contended",
} as const;

/** 未発行と分かる一時的な競合だけを、全入口で共通に案内する。 @trace ARCH-000012 */
export const workContentionOutcome = {
  kind: "failure",
  http: {
    status: 503,
    error: temporaryContention.reason,
    retryAfterSeconds: 1,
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
            reason: http.status === 403 ? "not_authorized" : "invalid_input",
          } as const);
  return { kind: "failure", http, value } as const;
}

/** 定義の結果は両入口で同じ分類と公開範囲を使う。内部の参照は含めない。 @trace ARCH-000012 */
export function projectWorkDefinitionOutcome(
  result: ReturnType<Awaited<ReturnType<typeof prepareWorkDefinitionReply>>>,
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
          : reason === "not_authorized" || reason === "definition_not_permitted"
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
      const recoveryId =
        "recoveryId" in result && typeof result.recoveryId === "string"
          ? result.recoveryId
          : undefined;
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
          ...("resumed" in result &&
            result.resumed && { resumed: true as const }),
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
      const recoveryId = "recoveryId" in result ? result.recoveryId : undefined;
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
        ...(typeof recoveryId === "string" && { recoveryId }),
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
