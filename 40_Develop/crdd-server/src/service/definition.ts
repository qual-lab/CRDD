/**
 * Objective・Taskの定義操作を共通の対象・認可で実行し、応答を準備する。
 * @packageDocumentation
 * @responsibility 定義の共通操作を認可済み保存先へ接続し、公開時に確認する条件を保持する。
 * @trace ARCH-000012
 */

import {
  listAuthorizedWorkspaces,
  type WorkHistoryOperation,
} from "@qual-lab/crdd-execution-model";
import { canCancelActiveAttempt, type WorkAttemptRuns } from "./attempt.ts";
import {
  classifyWorkHistoryOutcome,
  listRepositoryWorkHistory,
  recordWorkHistory,
} from "./history.ts";
import { prepareObjectiveDetailReply } from "./objective.ts";
import { confirmTaskDefinitionActions } from "./task.ts";
import type { ResolvedWorkAccess } from "../session/access.ts";

/** 分割Workの定義操作を同じ認可で扱う。旧領域へフォールバックしない。 @trace ARCH-000012 */
export async function executeWorkDefinitionOperation(
  access: ResolvedWorkAccess,
  operation: Readonly<
    | { kind: "create"; definition: unknown }
    | { kind: "list"; limit: number; cursor?: string; milestoneId?: string }
    | {
        kind: "listTasks";
        limit: number;
        cursor?: string;
        milestoneId?: string;
      }
    | { kind: "listWorkspaces"; limit: number; cursor?: string }
    | { kind: "listHistory"; limit: number; cursor?: string }
    | { kind: "read"; resource: "task" | "objective"; id: string }
    | { kind: "delete"; resource: "task" | "objective"; id: string }
    | {
        kind: "update";
        resource: "task" | "objective";
        id: string;
        definition: unknown;
      }
  >,
  canOfferTaskActions?: () => boolean,
  hasExecutionOwner = true,
) {
  const authority = {
    root: access.root,
    principalId: access.principalId,
    revalidate:
      operation.kind === "read" ||
      operation.kind === "list" ||
      operation.kind === "listTasks" ||
      operation.kind === "listWorkspaces" ||
      operation.kind === "listHistory"
        ? access.authorizeWorkRead
        : access.authorizeWorkWrite,
  };
  if (operation.kind === "listWorkspaces")
    return listAuthorizedWorkspaces(authority, operation);
  if (operation.kind === "listHistory")
    return listRepositoryWorkHistory(authority, operation);
  const {
    deleteRepositoryWorkDefinition,
    createRepositoryWorkDefinition,
    getRepositoryWorkDefinition,
    listRepositoryWorkObjectives,
    listRepositoryWorkTasks,
    updateRepositoryWorkDefinition,
  } = await import("@qual-lab/crdd-coordinator");
  if (operation.kind === "list")
    return listRepositoryWorkObjectives(
      authority,
      operation,
      access.canOfferWorkActions,
    );
  if (operation.kind === "listTasks")
    return listRepositoryWorkTasks(authority, operation);
  if (operation.kind === "delete")
    return deleteRepositoryWorkDefinition(
      authority,
      operation.resource,
      operation.id,
    );
  if (operation.kind === "update")
    return updateRepositoryWorkDefinition(
      authority,
      operation.resource,
      operation.id,
      operation.definition,
    );
  return operation.kind === "read"
    ? getRepositoryWorkDefinition(
        authority,
        operation.resource,
        operation.id,
        canOfferTaskActions,
        hasExecutionOwner,
      )
    : createRepositoryWorkDefinition(
        authority,
        operation.definition,
        access.prepareDirectory,
      );
}

/** 定義を準備し、時点によって変わる公開条件を応答の直前に確認する。 @trace ARCH-000012 */
export function prepareWorkDefinitionReply(
  access: ResolvedWorkAccess,
  operation: Parameters<typeof executeWorkDefinitionOperation>[1],
  repositoryId: string,
  runs: WorkAttemptRuns | undefined,
) {
  if (operation.kind === "read" && operation.resource === "objective")
    return prepareObjectiveDetailReply(
      access,
      operation.id,
      runs !== undefined,
      (pair) => canCancelActiveAttempt(access, repositoryId, runs, pair),
    );
  return prepareDefinitionRecordReply(access, operation, runs, repositoryId);
}

/** 作成・更新・削除の確定後に、操作の履歴へ分類値とIDだけを記録する。 @trace ARCH-000008 */
function recordDefinitionHistory(
  access: ResolvedWorkAccess,
  repositoryId: string,
  operation: Parameters<typeof executeWorkDefinitionOperation>[1],
  result: Readonly<{ status: string; reason?: unknown }>,
) {
  if (
    operation.kind !== "create" &&
    operation.kind !== "update" &&
    operation.kind !== "delete"
  )
    return;
  const requested =
    operation.kind === "create"
      ? operation.definition &&
        typeof operation.definition === "object" &&
        Object.getOwnPropertyDescriptor(operation.definition, "kind")?.value
      : operation.resource;
  if (requested !== "task" && requested !== "objective") return;
  const id =
    operation.kind === "create"
      ? "id" in result && typeof result.id === "string"
        ? result.id
        : undefined
      : operation.id;
  const titleOnly =
    operation.kind === "update" &&
    !!operation.definition &&
    typeof operation.definition === "object" &&
    Object.keys(operation.definition).join(",") === "title";
  const action =
    operation.kind === "update"
      ? titleOnly
        ? "rename"
        : "update"
      : operation.kind;
  recordWorkHistory(
    access,
    repositoryId,
    `${requested}.${action}` as WorkHistoryOperation,
    classifyWorkHistoryOutcome(result, ["created", "updated", "deleted"]),
    id === undefined
      ? {}
      : requested === "task"
        ? { taskId: id }
        : { objectiveId: id },
  );
}

async function prepareDefinitionRecordReply(
  access: ResolvedWorkAccess,
  operation: Parameters<typeof executeWorkDefinitionOperation>[1],
  runs: WorkAttemptRuns | undefined,
  repositoryId: string,
) {
  const taskRead = operation.kind === "read" && operation.resource === "task";
  const result = await executeWorkDefinitionOperation(
    access,
    operation,
    taskRead ? access.canOfferWorkActions : undefined,
    runs !== undefined,
  );
  recordDefinitionHistory(access, repositoryId, operation, result);
  const includesDeletion =
    operation.kind === "list" &&
    result.status === "available" &&
    "objectives" in result.value &&
    result.value.objectives.some((entry) => "deleting" in entry);
  return () => {
    if (includesDeletion && !access.canOfferWorkActions())
      return { status: "blocked", reason: "not_authorized" } as const;
    if (
      taskRead &&
      result.status === "available" &&
      "availableActions" in result.value &&
      result.value.availableActions?.length
    ) {
      const value = confirmTaskDefinitionActions(
        result.value,
        access.canOfferWorkActions,
        access.workDispatchUnavailable !== true,
      );
      if (value !== result.value)
        return { status: "available", value } as const;
    }
    return result;
  };
}
