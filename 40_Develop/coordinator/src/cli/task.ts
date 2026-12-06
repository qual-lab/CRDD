/**
 * ローカルCLIから単発Taskを登録し、受け付けた一件だけを実行する。
 * @trace ARCH-000004, ARCH-000008
 * @boundary CLIの寿命に閉じる。別の試行の取出し、監視、独自の回復は行わない。
 */
import { isDeepStrictEqual } from "node:util";
import {
  admitAuthorizedWorkAttempt,
  cancelAuthorizedWorkAttempt,
  readAuthorizedWorkAttempt,
  readLocalTaskRequestAttempt,
} from "@qual-lab/crdd-execution-model";
import {
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import {
  createRepositoryWorkDefinition,
  getRepositoryWorkDefinition,
  startWorkspaceWorkAttempt,
} from "../api.ts";
import { prepareExecutionStorageIgnore } from "../lifecycle/host.ts";
import type { TaskRunRequest } from "../lifecycle/types.ts";

type TaskAttempt = Extract<
  ReturnType<typeof readAuthorizedWorkAttempt>,
  { status: "available" }
>["value"];

const terminal = (attempt: TaskAttempt) => {
  if (attempt.state !== "terminal" || !attempt.outcome) return null;
  return {
    status: attempt.outcome,
    reason:
      attempt.reason ??
      (attempt.outcome === "failed"
        ? attempt.review
          ? "independent_review_not_approved"
          : "task_attempt_failed"
        : null),
    requestId: attempt.taskId,
    taskId: attempt.taskId,
    attemptId: attempt.attemptId,
    workspaceId: attempt.workspaceId,
    state: attempt.state,
    ...(attempt.review && { review: attempt.review }),
  };
};

/** 通常の定義・試行の受付、同じ試行の完了待ち、確定結果の照会を順につなぐ。 */
export async function executeLocalTask(
  repository: Repository,
  principalId: string,
  command: TaskRunRequest,
  signal: AbortSignal,
) {
  const { requestId } = command;
  const workspaceId = command.workspaceId ?? "direct";
  const blocked = (reason: string) => ({
    status: "blocked" as const,
    reason,
    requestId,
  });
  const target = { taskId: requestId, workspaceId };
  let admitted: (typeof target & { attemptId: string }) | undefined;
  const unconfirmed = (result?: object) => ({
    status: "unknown" as const,
    reason:
      result && "reason" in result && typeof result.reason === "string"
        ? result.reason
        : "task_attempt_outcome_unconfirmed",
    requestId,
    ...(admitted ?? {}),
    ...(result &&
    "recoveryId" in result &&
    typeof result.recoveryId === "string"
      ? { recoveryId: result.recoveryId }
      : {}),
  });
  if (command.workType !== null || command.choice !== undefined)
    return blocked("task_selection_override_unsupported");
  if (signal.aborted) return blocked("task_cancelled_before_start");
  const directory = resolveVerifiedRepositoryRoot(repository);
  if (directory === null)
    return blocked("task_repository_configuration_unavailable");
  const authority = {
    root: { directory },
    principalId,
    // 取消後も同じリポジトリの元試行の後処理・照会を許す。
    revalidate: () => resolveVerifiedRepositoryRoot(repository) === directory,
  };
  const definition = {
    instruction: command.prompt,
    acceptanceCriteria: [
      "Edit the selected working tree only. Do not commit, merge, push, stash, reset, clean, or promote changes.",
      "Preserve existing staged and unselected changes. Report unexpected changed paths.",
    ],
    allowedPaths: command.allowedPaths,
    readPaths: [
      ...new Set([...command.contextReferences, ...command.allowedPaths]),
    ],
  };
  const readTerminal = (attempt: TaskAttempt) =>
    attempt.workspaceId === workspaceId ? terminal(attempt) : null;
  const originalAttempt = () =>
    readLocalTaskRequestAttempt(authority, requestId, workspaceId, definition);
  const reviewPause = (
    observed: ReturnType<typeof originalAttempt>,
    attemptId?: string,
  ) => {
    if (observed.status !== "available") return null;
    const { value } = observed;
    if (
      value.state !== "paused" ||
      !("reviewDecision" in value) ||
      (attemptId !== undefined && value.attemptId !== attemptId)
    )
      return null;
    return {
      status: "paused" as const,
      state: "paused" as const,
      reason:
        value.reviewDecision === "published"
          ? ("review_decision_pending" as const)
          : ("review_decision_publication_unconfirmed" as const),
      requestId,
      taskId: value.taskId,
      attemptId: value.attemptId,
      workspaceId: value.workspaceId,
    };
  };
  const previousUnconfirmed = (
    result: Extract<
      ReturnType<typeof originalAttempt>,
      { status: "unconfirmed" }
    >,
  ) => {
    admitted = { ...target, attemptId: result.attemptId };
    return unconfirmed(result);
  };
  try {
    const created = createRepositoryWorkDefinition(
      authority,
      { kind: "task", id: requestId, objectiveId: null, definition },
      () => prepareExecutionStorageIgnore(repository),
    );
    if (created.status === "unconfirmed") return unconfirmed(created);
    if (created.status === "blocked" && created.reason !== "already_exists")
      return blocked(created.reason);
    if (created.status === "blocked") {
      const saved = getRepositoryWorkDefinition(authority, "task", requestId);
      if (saved.status !== "available")
        return blocked("task_definition_unavailable");
      if (
        saved.value.kind !== "task" ||
        saved.value.objectiveId !== null ||
        !isDeepStrictEqual(saved.value.definition, definition)
      )
        return blocked("task_definition_changed");
      const previous = originalAttempt();
      if (previous.status === "blocked") return blocked(previous.reason);
      if (previous.status === "unconfirmed")
        return previousUnconfirmed(previous);
      if (previous.status === "available") {
        if (previous.value.workspaceId !== workspaceId)
          return blocked("task_workspace_changed");
        const existing = readTerminal(previous.value) ?? reviewPause(previous);
        if (existing) return existing;
        if (previous.value.state !== "accepted") return blocked("task_in_use");
      }
    }
    if (signal.aborted) return blocked("task_cancelled_before_start");
    // CLIは通常の単発受付だけを使う。Gitの競合は共通の引渡しで判定する。
    const receipt = admitAuthorizedWorkAttempt(authority, {
      kind: "task",
      ...target,
      onlyIfIdle: true,
      originalDefinition: definition,
    });
    if (receipt.status === "unconfirmed") {
      if ("attemptId" in receipt && receipt.attemptId)
        admitted = { ...target, attemptId: receipt.attemptId };
      return unconfirmed(receipt);
    }
    if (receipt.status !== "queued") {
      if (receipt.reason === "task_in_use") {
        const previous = originalAttempt();
        if (previous.status === "unconfirmed")
          return previousUnconfirmed(previous);
        if (previous.status === "available") {
          if (previous.value.workspaceId !== workspaceId)
            return blocked("task_workspace_changed");
          const existing =
            readTerminal(previous.value) ?? reviewPause(previous);
          if (existing) return existing;
        }
        if (previous.status === "blocked") return blocked(previous.reason);
      }
      return blocked(receipt.reason);
    }
    admitted = { ...target, attemptId: receipt.attemptId };

    // Signalは実行と回収を所有する同じ関数に渡し、元の完了から先に戻らない。
    const start = signal.aborted
      ? null
      : await startWorkspaceWorkAttempt(authority, admitted, signal);
    const end = start?.status === "started" ? await start.completion : start;
    if (end?.status === "unconfirmed")
      return (
        reviewPause(originalAttempt(), admitted.attemptId) ?? unconfirmed(end)
      );
    let cancelledBeforeDispatch = false;
    if (signal.aborted && start?.status !== "started") {
      const cancellation = cancelAuthorizedWorkAttempt(authority, {
        ...admitted,
        onlyBeforeDispatch: true,
      });
      if (cancellation.status === "unconfirmed")
        return unconfirmed(cancellation);
      cancelledBeforeDispatch = cancellation.status === "cancelled";
    }
    if (end?.status === "blocked" && !cancelledBeforeDispatch)
      return { ...blocked(end.reason), ...admitted };
    const observed = readAuthorizedWorkAttempt(
      authority,
      requestId,
      admitted.attemptId,
    );
    if (
      observed.status === "available" &&
      (end?.status === "settled" || cancelledBeforeDispatch)
    ) {
      const completed = readTerminal(observed.value);
      if (completed) return completed;
      if (observed.value.state === "paused") {
        const paused = originalAttempt();
        if (paused.status === "unconfirmed") return previousUnconfirmed(paused);
        return reviewPause(paused, admitted.attemptId) ?? unconfirmed();
      }
    }
    return unconfirmed();
  } catch {
    return unconfirmed();
  }
}
