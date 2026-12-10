/**
 * Objective・Taskの定義操作を共通の対象・認可で実行し、応答を準備する。
 * @packageDocumentation
 * @responsibility 定義の共通操作を認可済み保存先へ接続し、公開時に確認する条件を保持する。
 * @trace ARCH-000012
 */

import {
  listAuthorizedWorkObjectives,
  listAuthorizedWorkTasks,
  listAuthorizedWorkspaces,
} from "@qual-lab/crdd-execution-model";
import { canCancelActiveAttempt, type WorkAttemptRuns } from "./attempt.ts";
import { prepareObjectiveDetailReply } from "./objective.ts";
import { confirmTaskDefinitionActions } from "./task.ts";
import type { ResolvedWorkAccess } from "./work-access.ts";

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
      operation.kind === "listWorkspaces"
        ? access.authorizeWorkRead
        : access.authorizeWorkWrite,
  };
  if (operation.kind === "list") {
    const { containsRecognizedSecretText } = await import(
      "@qual-lab/crdd-coordinator"
    );
    const result = listAuthorizedWorkObjectives(
      authority,
      operation,
      access.canOfferWorkActions,
    );
    return result.status === "available" &&
      result.value.objectives.some(({ title }) =>
        containsRecognizedSecretText(title),
      )
      ? ({ status: "blocked", reason: "storage_unavailable" } as const)
      : result;
  }
  if (operation.kind === "listTasks") {
    const { containsRecognizedSecretText } = await import(
      "@qual-lab/crdd-coordinator"
    );
    const result = listAuthorizedWorkTasks(authority, operation);
    return result.status === "available" &&
      result.value.tasks.some(({ title }) =>
        containsRecognizedSecretText(title),
      )
      ? ({ status: "blocked", reason: "storage_unavailable" } as const)
      : result;
  }
  if (operation.kind === "listWorkspaces")
    return listAuthorizedWorkspaces(authority, operation);
  const {
    deleteRepositoryWorkDefinition,
    createRepositoryWorkDefinition,
    getRepositoryWorkDefinition,
    updateRepositoryWorkDefinition,
  } = await import("@qual-lab/crdd-coordinator");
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
  return prepareDefinitionRecordReply(access, operation, runs);
}

async function prepareDefinitionRecordReply(
  access: ResolvedWorkAccess,
  operation: Parameters<typeof executeWorkDefinitionOperation>[1],
  runs: WorkAttemptRuns | undefined,
) {
  const taskRead = operation.kind === "read" && operation.resource === "task";
  const result = await executeWorkDefinitionOperation(
    access,
    operation,
    taskRead ? access.canOfferWorkActions : undefined,
    runs !== undefined,
  );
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
      );
      if (value !== result.value)
        return { status: "available", value } as const;
    }
    return result;
  };
}
