/**
 * 実行定義・開始・再開・判断・状態照会のREST受付を所有する。
 * @responsibility 共通の対象・受付条件から既存操作へ一回だけ渡す。
 * @trace ARCH-000012
 * @boundary Expressのルート登録と実行・定義のサービス。
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import type { Repository } from "@qual-lab/crdd-version-control";
import type { SharedAccessSession } from "../service/access.ts";
import { GitHostLinkRequired } from "../service/access.ts";
import {
  type ResolvedDefinitionAccess,
  resolveDefinitionRequestAccess,
} from "../service/execution-definition.ts";
import { RESOURCE_ID, UUID, UUID_V4 } from "../service/identity.ts";
import {
  isWorkspaceFilePath,
  type LocalRepositoryFilesTarget,
  readLocalDirectWorkspaceFiles,
} from "../service/repository.ts";
import {
  executeServerWorkDecision,
  prepareWorkAttemptReply,
  prepareWorkDefinitionReply,
  type WorkAttemptRuns,
} from "../service/work-attempt-execution.ts";
import type { WorkspaceFileResult } from "../service/workspace.ts";
import {
  isWorkspaceDiffComparison,
  isWorkspaceDiffPath,
} from "../service/workspace-request.ts";
import {
  closeRejectedSharedBody,
  createApiError,
  createJsonReply,
  createSharedBodyAdmission,
  hasContentType,
  hasRequestBody,
  matchesActionToken,
  matchesRequestHost,
  matchesRequestOrigin,
  RequestBodyTooLarge,
  readJsonRequestBody,
  readRouteMethod,
  resourcePathPattern,
} from "./api-http.ts";
import {
  readWorkDecisionCommand,
  readWorkDecisionListQuery,
  workDecisionListFields,
  workDefinitionResources,
} from "./operation-catalog.ts";
import {
  projectWorkAttemptOutcome,
  projectWorkDecisionOutcome,
  projectWorkDefinitionOutcome,
  workContentionOutcome,
} from "./work-outcome.ts";

// HTTP受信上限は内部State容量と分離する。
const maximumSharedExecutionBytes = 4 * 1024 * 1024;
const maximumWorkspaceRegistrationBytes = 16 * 1024;

function replyWorkFailure(
  response: ServerResponse,
  reply: ReturnType<typeof createJsonReply>,
  http: {
    readonly status: number;
    readonly error: Parameters<typeof createApiError>[0];
    readonly details?: object;
    readonly retryAfterSeconds?: number;
  },
) {
  if (http.retryAfterSeconds !== undefined)
    response.setHeader("Retry-After", String(http.retryAfterSeconds));
  return reply(http.status, createApiError(http.error, http.details));
}

function replyWorkspaceFile(
  reply: ReturnType<typeof createJsonReply>,
  result: WorkspaceFileResult,
) {
  if (result.status === "available") return reply(200, result.value);
  if (result.status === "missing")
    return reply(404, createApiError("resource_not_found"));
  if (result.reason === "workspace_file_secret_detected")
    return reply(403, createApiError(result.reason));
  return reply(503, createApiError("workspace_unavailable"));
}

const definitionPatterns = workDefinitionResources.map((route) => ({
  ...route,
  pattern: resourcePathPattern(route.path),
}));

/**
 * 定義照会又は明示保存を同じDomain操作へ一度だけ配送する。
 * @responsibility 保存不明を無保存へ変換せず、既知結果と現在公開認可を分ける。
 * @trace ARCH-000012
 * @input メソッドとパスで指定された対象、同一オリジンのJSON、現在の接続資格。
 * @returns 当該応答又は開始済み同期保存の終了まで待機する。
 * @precondition 起動時に確定したリポジトリまたは共有の管理領域を使う。
 * @postcondition 定義操作だけを許し、受付・承認・実行は発行しない。
 * @effect 明示した変更操作だけが既存Domain Writerで保存する。
 * @failure 閉入力400、認可やオリジン403、形式415、処置後の結果搬送不能503。再送しない。
 * @invariant Domain自身の検査・CAS・対象Hashを省略しない。
 * @boundary WorkbenchとCore定義のOwner。
 * @security Host Path・Error本文・Credentialを公開しない。
 * @concurrency 要求内認可だけを保持し、待機後に再確認する。
 */
export function createExecutionDefinitionHandler({
  getOrigin,
  capability,
  accessRoot,
  readSharedSession,
  reserveSharedBody = createSharedBodyAdmission(),
  workAttemptRuns,
  actionToken,
  localFilesTarget,
}: Readonly<{
  getOrigin: () => URL | null;
  capability: Repository;
  accessRoot: FilesystemStoreRoot | undefined;
  reserveSharedBody?: ReturnType<typeof createSharedBodyAdmission>;
  workAttemptRuns?: WorkAttemptRuns;
  actionToken?: string;
  localFilesTarget?: LocalRepositoryFilesTarget | undefined;
  readSharedSession:
    | ((request: IncomingMessage) => SharedAccessSession | null)
    | undefined;
}>) {
  return async (
    incoming: IncomingMessage,
    response: ServerResponse,
    signal: AbortSignal,
  ) => {
    const send = createJsonReply(response, {
      head: incoming.method === "HEAD",
      signal,
    });
    const reply: typeof send = (status, payload) => {
      if (accessRoot && status >= 400)
        closeRejectedSharedBody(incoming, response);
      return send(status, payload);
    };
    const alive = () => !signal.aborted && !response.destroyed;
    if (!alive()) return;
    const origin = getOrigin();
    if (!origin)
      return reply(503, createApiError("execution_definition_unavailable"));
    if (
      !matchesRequestHost(incoming, origin.host) ||
      !matchesRequestOrigin(incoming, origin.origin, "optional")
    )
      return reply(403, createApiError("request_rejected"));
    const url = new URL(incoming.url ?? "/", origin);
    const route = definitionPatterns.find(
      ({ method, pattern }) =>
        readRouteMethod(incoming.method)?.toLowerCase() === method &&
        pattern.test(url.pathname),
    );
    const ids = route?.pattern.exec(url.pathname)?.groups;
    if (!route || !ids?.repositoryId)
      return reply(400, createApiError("invalid_request"));
    const { repositoryId } = ids;
    const write = route.method !== "get";
    const bodyless =
      route.method === "delete" && route.operation !== "removeWorkspaceIgnore";
    const hosted = accessRoot ? readSharedSession?.(incoming) : null;
    if (accessRoot && !hosted)
      return reply(401, createApiError("login_required"));
    const scope =
      accessRoot && hosted
        ? ({ kind: "shared", root: accessRoot, session: hosted } as const)
        : ({ kind: "local", repository: capability } as const);
    const activeAttempt =
      route.operation === "cancel" && ids.taskId && ids.attemptId
        ? workAttemptRuns?.capture(repositoryId, {
            taskId: ids.taskId,
            attemptId: ids.attemptId,
          })
        : null;
    let access: ResolvedDefinitionAccess | null = null;
    let input: Record<string, unknown>;
    if (write) {
      if (!matchesRequestOrigin(incoming, origin.origin))
        return reply(403, createApiError("request_rejected"));
      if (
        route.resource === "decision" &&
        (!actionToken || !matchesActionToken(incoming, actionToken))
      )
        return reply(403, createApiError("request_rejected"));
      if (url.search) return reply(400, createApiError("invalid_request"));
      if (!bodyless && !hasContentType(incoming, "application/json"))
        return reply(415, createApiError("invalid_content_type"));
      const release =
        hosted && !bodyless
          ? reserveSharedBody(hosted.principal.userId)
          : undefined;
      if (hosted && !bodyless && !release) {
        response.setHeader("Connection", "close");
        return reply(503, createApiError("execution_definition_unavailable"));
      }
      try {
        try {
          const observed = await resolveDefinitionRequestAccess(
            scope,
            repositoryId,
            true,
            signal,
          );
          if (!alive()) return;
          if (observed.status === "unavailable")
            return reply(
              503,
              createApiError("execution_definition_unavailable"),
            );
          if (observed.status === "ready") access = observed.access;
          if (!access?.authorizeWorkWrite())
            return reply(
              403,
              createApiError("execution_definition_unavailable"),
            );
        } catch (error) {
          if (!alive()) return;
          if (error instanceof GitHostLinkRequired) {
            closeRejectedSharedBody(incoming, response);
            return reply(403, createApiError(error.reason));
          }
          return reply(503, createApiError("execution_definition_unavailable"));
        }
        if (bodyless) {
          if (hasRequestBody(incoming)) {
            closeRejectedSharedBody(incoming, response);
            return reply(400, createApiError("invalid_request"));
          }
          input = {};
        } else {
          const body = await readJsonRequestBody(
            incoming,
            route.operation === "createWorkspace" ||
              route.operation === "updateWorkspace" ||
              route.operation === "addWorkspaceIgnore" ||
              route.operation === "removeWorkspaceIgnore"
              ? maximumWorkspaceRegistrationBytes
              : maximumSharedExecutionBytes,
          );
          if (!body || typeof body !== "object" || Array.isArray(body))
            return reply(400, createApiError("invalid_request"));
          input = { ...body };
        }
      } catch (error) {
        if (alive()) {
          if (error instanceof RequestBodyTooLarge) {
            response.setHeader("Connection", "close");
            return reply(413, createApiError("request_body_too_large"));
          }
          reply(400, createApiError("invalid_request"));
        }
        return;
      } finally {
        release?.();
      }
    } else {
      if (
        [...url.searchParams.keys()].some(
          (name) =>
            (route.operation === "list"
              ? name !== "limit" &&
                name !== "cursor" &&
                (name !== "milestoneId" || route.resource === "workspace")
              : route.operation === "listDecisions"
                ? !Object.hasOwn(workDecisionListFields, name)
                : route.operation === "registeredWorkspaceDiff"
                  ? name !== "path" && name !== "comparison"
                  : route.operation === "registeredWorkspaceFile" ||
                      route.operation === "checkWorkspaceIgnore"
                    ? name !== "path"
                    : route.operation === "registeredWorkspaceTree"
                      ? name !== "directory" &&
                        name !== "cursor" &&
                        name !== "ignored"
                      : true) || url.searchParams.getAll(name).length !== 1,
        )
      )
        return reply(400, createApiError("invalid_request"));
      input = Object.fromEntries(url.searchParams);
    }
    let dispatched = false;
    try {
      const requestedDiff =
        route.operation === "registeredWorkspaceDiff" &&
        isWorkspaceDiffComparison(input.comparison) &&
        isWorkspaceDiffPath(input.path, input.comparison)
          ? ({
              kind: "diff",
              comparison: input.comparison,
              path: input.path,
            } as const)
          : null;
      if (route.operation === "registeredWorkspaceDiff" && !requestedDiff)
        return reply(400, createApiError("invalid_request"));
      const requestedFile =
        route.operation === "registeredWorkspaceFile" &&
        isWorkspaceFilePath(input.path)
          ? ({ kind: "file", path: input.path } as const)
          : null;
      if (route.operation === "registeredWorkspaceFile" && !requestedFile)
        return reply(400, createApiError("invalid_request"));
      if (
        route.operation === "registeredWorkspaceTree" &&
        input.ignored !== undefined &&
        input.ignored !== "true" &&
        input.ignored !== "false"
      )
        return reply(400, createApiError("invalid_request"));
      const localDirectRead =
        route.operation === "workspaceGitStatus"
          ? ({ kind: "status" } as const)
          : route.operation === "registeredWorkspaceTree"
            ? ({
                kind: "tree",
                ignored: input.ignored === "true",
                directory:
                  typeof input.directory === "string" ? input.directory : "",
                cursor:
                  typeof input.cursor === "string" ? input.cursor : undefined,
              } as const)
            : (requestedFile ??
              (requestedDiff?.comparison === "staging"
                ? ({ kind: "staging", path: requestedDiff.path } as const)
                : null));
      if (
        scope.kind === "local" &&
        localDirectRead &&
        ids.workspaceId === "direct" &&
        localFilesTarget
      ) {
        dispatched = true;
        const result = await readLocalDirectWorkspaceFiles(
          capability,
          localFilesTarget,
          repositoryId,
          localDirectRead,
          signal,
        );
        if (!alive()) return;
        if (result && "status" in result)
          return replyWorkspaceFile(reply, result);
        return result
          ? reply(200, result)
          : reply(404, createApiError("resource_not_found"));
      }
      if (!write) {
        dispatched = scope.kind === "shared";
        const observed = await resolveDefinitionRequestAccess(
          scope,
          repositoryId,
          false,
          signal,
        );
        if (observed.status === "unavailable")
          return reply(503, createApiError("execution_definition_unavailable"));
        if (observed.status === "ready") access = observed.access;
      }
      if (!alive()) return;
      if (!access)
        return reply(403, createApiError("execution_definition_unavailable"));
      {
        const id = route.resource === "task" ? ids.taskId : ids.objectiveId;
        if (
          (route.operation === "update" &&
            (Object.keys(input).length !== 1 ||
              !Object.hasOwn(input, "definition"))) ||
          (route.operation === "create" && Object.hasOwn(input, "kind"))
        )
          return reply(400, createApiError("invalid_request"));
        const authorized = write
          ? access.authorizeWorkWrite
          : access.authorizeWorkRead;
        if (
          route.resource !== "attempt" &&
          route.operation !== "list" &&
          !authorized()
        )
          return reply(403, createApiError("request_rejected"));
        if (
          route.operation === "listWorkspaceIgnores" ||
          route.operation === "checkWorkspaceIgnore" ||
          route.operation === "addWorkspaceIgnore" ||
          route.operation === "removeWorkspaceIgnore"
        ) {
          const request =
            route.operation === "listWorkspaceIgnores"
              ? ({ kind: "list" } as const)
              : route.operation === "checkWorkspaceIgnore"
                ? typeof input.path === "string"
                  ? ({ kind: "check", path: input.path } as const)
                  : null
                : Object.keys(input).length === 1 &&
                    typeof input.pattern === "string"
                  ? ({
                      kind:
                        route.operation === "addWorkspaceIgnore"
                          ? "add"
                          : "remove",
                      pattern: input.pattern,
                    } as const)
                  : null;
          if (!ids.workspaceId || !request)
            return reply(400, createApiError("invalid_request"));
          dispatched = true;
          const { executeRegisteredWorkspaceIgnore } = await import(
            "../service/workspace.ts"
          );
          if (!alive()) return;
          const result = executeRegisteredWorkspaceIgnore(
            access,
            ids.workspaceId,
            request,
          );
          if (!alive()) return;
          if (result.status === "available" || result.status === "completed")
            return reply(200, result);
          if (result.status === "missing")
            return reply(404, createApiError("resource_not_found"));
          if (result.reason === "lock_contended")
            return replyWorkFailure(
              response,
              reply,
              workContentionOutcome.http,
            );
          if (result.reason === "workspace_busy")
            return reply(409, createApiError("workspace_conflict", result));
          const status =
            result.reason === "workspace_ignore_invalid_input"
              ? 400
              : result.reason === "workspace_ignore_protected_path" ||
                  result.reason === "workspace_ignore_secret_detected" ||
                  result.reason === "workspace_ignore_not_authorized"
                ? 403
                : result.reason === "workspace_ignore_unmanaged"
                  ? 409
                  : 503;
          return reply(status, createApiError(result.reason, result));
        }
        if (route.resource === "decision") {
          const rawLimit = input.limit;
          if (
            rawLimit !== undefined &&
            (typeof rawLimit !== "string" || !/^\d{1,2}$/u.test(rawLimit))
          )
            return reply(400, createApiError("invalid_request"));
          const operation =
            route.operation === "listDecisions"
              ? (() => {
                  const query = readWorkDecisionListQuery({
                    ...input,
                    limit:
                      rawLimit === undefined ? undefined : Number(rawLimit),
                  });
                  return query ? ({ kind: "list", query } as const) : null;
                })()
              : route.operation === "readDecision"
                ? ids.decisionId && UUID_V4.test(ids.decisionId)
                  ? ({ kind: "read", id: ids.decisionId } as const)
                  : null
                : readWorkDecisionCommand(
                    route.operation,
                    ids.decisionId,
                    input,
                  );
          if (!operation) return reply(400, createApiError("invalid_request"));
          dispatched = true;
          const result = await executeServerWorkDecision(
            scope,
            workAttemptRuns,
            repositoryId,
            access,
            operation,
          );
          if (!alive()) return;
          if (!authorized())
            return write
              ? reply(503, createApiError("execution_definition_unavailable"))
              : reply(403, createApiError("request_rejected"));
          const outcome = projectWorkDecisionOutcome(result, write);
          if (outcome.kind === "decision" && outcome.http.status === 201)
            response.setHeader(
              "Location",
              `/api/repositories/${encodeURIComponent(repositoryId)}/decisions/${outcome.value.id}`,
            );
          return outcome.kind === "failure"
            ? replyWorkFailure(response, reply, outcome.http)
            : reply(outcome.http.status, outcome.value);
        }
        if (route.operation === "mergeRegisteredWorkspace") {
          if (
            !ids.workspaceId ||
            Object.keys(input).length !== 1 ||
            typeof input.sourceCommit !== "string"
          )
            return reply(400, createApiError("invalid_request"));
          dispatched = true;
          const {
            executeWorkspaceRegistrationMutation,
            canPublishWorkspaceRegistrationResult,
          } = await import("../service/workspace.ts");
          if (!alive()) return;
          const result = executeWorkspaceRegistrationMutation(
            access,
            ids.workspaceId,
            { kind: "merge", sourceCommit: input.sourceCommit },
          );
          if (!alive()) return;
          if (!canPublishWorkspaceRegistrationResult(access, "write", result))
            return reply(503, createApiError("workspace_outcome_unconfirmed"));
          if (result.status === "blocked" && result.reason === "not_authorized")
            return reply(403, createApiError("request_rejected"));
          if (result.status === "unconfirmed")
            return reply(503, createApiError("workspace_outcome_unconfirmed"));
          if (result.status === "blocked") {
            if (
              result.reason === "invalid_input" ||
              result.reason === "commit_merge_input_invalid"
            )
              return reply(400, createApiError("invalid_request"));
            if (result.reason === "workspace_missing")
              return reply(404, createApiError("resource_not_found"));
            return reply(409, createApiError("workspace_conflict", result));
          }
          return reply(200, result);
        }
        if (
          route.operation === "workspaceDetails" ||
          route.operation === "registeredWorkspaceChanges" ||
          route.operation === "workspaceGitStatus" ||
          route.operation === "registeredWorkspaceTree" ||
          route.operation === "registeredWorkspaceFile" ||
          route.operation === "registeredWorkspaceDiff"
        ) {
          const workspaceId = ids.workspaceId;
          const request =
            route.operation === "workspaceDetails"
              ? ({ kind: "details" } as const)
              : route.operation === "registeredWorkspaceChanges"
                ? ({ kind: "changes" } as const)
                : route.operation === "workspaceGitStatus"
                  ? ({ kind: "status" } as const)
                  : route.operation === "registeredWorkspaceTree"
                    ? ({
                        kind: "tree",
                        ignored: input.ignored === "true",
                        directory:
                          typeof input.directory === "string"
                            ? input.directory
                            : "",
                        cursor:
                          typeof input.cursor === "string"
                            ? input.cursor
                            : undefined,
                      } as const)
                    : (requestedFile ?? requestedDiff);
          if (!workspaceId || !request)
            return reply(400, createApiError("invalid_request"));
          dispatched = true;
          const {
            readRegisteredWorkspace,
            canPublishWorkspaceRegistrationResult,
          } = await import("../service/workspace.ts");
          if (!alive()) return;
          const result = readRegisteredWorkspace(
            access,
            repositoryId,
            workspaceId,
            request,
          );
          if (!alive()) return;
          if (!canPublishWorkspaceRegistrationResult(access, "read", result))
            return reply(503, createApiError("workspace_unavailable"));
          if (result.status === "available") return reply(200, result.value);
          if (result.status === "missing")
            return reply(404, createApiError("resource_not_found"));
          if (result.reason === "invalid_input")
            return reply(400, createApiError("invalid_request"));
          if (result.reason === "not_authorized")
            return reply(403, createApiError("request_rejected"));
          if (result.reason === "workspace_file_secret_detected")
            return replyWorkspaceFile(reply, result);
          return reply(503, createApiError("workspace_unavailable", result));
        }
        if (
          route.operation === "createWorkspace" ||
          route.operation === "updateWorkspace" ||
          route.operation === "deleteWorkspace"
        ) {
          const create = route.operation === "createWorkspace";
          const workspaceId = create ? input.workspaceId : ids.workspaceId;
          if (typeof workspaceId !== "string")
            return reply(400, createApiError("invalid_request"));
          const fields = { ...input };
          if (create) delete fields.workspaceId;
          dispatched = true;
          const {
            executeWorkspaceRegistrationMutation,
            canPublishWorkspaceRegistrationResult,
          } = await import("../service/workspace.ts");
          if (!alive()) return;
          const result = executeWorkspaceRegistrationMutation(
            access,
            workspaceId,
            {
              kind: create
                ? "create"
                : route.operation === "updateWorkspace"
                  ? "update"
                  : "delete",
              fields,
            },
          );
          if (!alive()) return;
          if (!canPublishWorkspaceRegistrationResult(access, "write", result))
            return reply(503, createApiError("workspace_outcome_unconfirmed"));
          if (result.status === "blocked" && result.reason === "not_authorized")
            return reply(403, createApiError("request_rejected"));
          if (result.status === "created") return reply(201, result);
          if (result.status === "renamed" || result.status === "discarded")
            return reply(200, result);
          if (result.status === "unconfirmed")
            return reply(
              503,
              createApiError(
                "workspace_outcome_unconfirmed",
                result.workspaceId ? result : undefined,
              ),
            );
          if (result.status === "blocked") {
            switch (result.reason) {
              case "invalid_input":
                return reply(400, createApiError("invalid_request"));
              case "workspace_missing":
                return reply(404, createApiError("resource_not_found"));
              case "lock_contended":
                return replyWorkFailure(
                  response,
                  reply,
                  workContentionOutcome.http,
                );
              default:
                return reply(409, createApiError("workspace_conflict", result));
            }
          }
          return reply(503, createApiError("workspace_outcome_unconfirmed"));
        }
        if (route.operation === "list") {
          const limit = input.limit ?? "20";
          const cursor = input.cursor;
          const milestoneId = input.milestoneId;
          if (
            typeof limit !== "string" ||
            !/^[1-9][0-9]?$/u.test(limit) ||
            Number(limit) > 50 ||
            (cursor !== undefined &&
              (typeof cursor !== "string" ||
                (route.resource === "workspace"
                  ? cursor !== "direct" && !UUID.test(cursor)
                  : !RESOURCE_ID.test(cursor))))
          )
            return reply(400, createApiError("invalid_request"));
          dispatched = true;
          const publish = await prepareWorkDefinitionReply(
            access,
            {
              kind:
                route.resource === "workspace"
                  ? "listWorkspaces"
                  : route.resource === "task"
                    ? "listTasks"
                    : "list",
              limit: Number(limit),
              ...(typeof cursor === "string" && { cursor }),
              ...(typeof milestoneId === "string" && { milestoneId }),
            },
            repositoryId,
            workAttemptRuns,
          );
          if (!alive()) return;
          if (!authorized())
            return reply(
              503,
              createApiError("execution_definition_unavailable"),
            );
          const outcome = projectWorkDefinitionOutcome(publish());
          return outcome.kind === "failure"
            ? replyWorkFailure(response, reply, outcome.http)
            : reply(outcome.http.status, outcome.value);
        }
        if (route.resource === "attempt") {
          const start = route.operation === "start";
          const latest = route.operation === "latest";
          const objective = "objective" in route;
          const taskId = ids.taskId ?? "";
          if (
            (objective ? !ids.objectiveId : !taskId) ||
            (!objective && !start && !latest && !ids.attemptId)
          )
            return reply(400, createApiError("invalid_request"));
          const workspace =
            typeof input.workspaceId === "string" ? input.workspaceId : null;
          if (
            start
              ? Object.keys(input).length !== 1 ||
                workspace === null ||
                (workspace !== "direct" && !UUID.test(workspace))
              : Object.keys(input).length !== 0
          )
            return reply(400, createApiError("invalid_request"));
          dispatched = true;
          const publish = await prepareWorkAttemptReply(
            scope,
            workAttemptRuns,
            repositoryId,
            access,
            route.operation === "progress" ||
              route.operation === "pauseObjective" ||
              route.operation === "endObjective" ||
              route.operation === "resumeObjective"
              ? { kind: route.operation, objectiveId: ids.objectiveId ?? "" }
              : route.operation === "start"
                ? {
                    kind: "admit",
                    input: objective
                      ? {
                          kind: "objective",
                          objectiveId: ids.objectiveId ?? "",
                          workspaceId: workspace ?? "",
                        }
                      : { kind: "task", taskId, workspaceId: workspace ?? "" },
                  }
                : route.operation === "latest"
                  ? { kind: "latest", taskId }
                  : {
                      kind: route.operation,
                      taskId,
                      attemptId: ids.attemptId ?? "",
                    },
            signal,
            activeAttempt,
          );
          if (!alive()) return;
          const result = publish();
          if (result.kind === "cancelled") return;
          if (result.kind === "withheld")
            return reply(
              503,
              createApiError("execution_definition_unavailable"),
            );
          const outcome = projectWorkAttemptOutcome(
            result.value,
            objective
              ? "objective"
              : route.operation === "cancel"
                ? "cancel"
                : "task",
          );
          if (outcome.kind === "objective_accepted") {
            response.setHeader(
              "Location",
              `/api/repositories/${encodeURIComponent(repositoryId)}/objectives/${encodeURIComponent(ids.objectiveId ?? "")}/progress`,
            );
          } else if (outcome.kind === "attempt_accepted") {
            const { taskId, attemptId } = outcome.value;
            response.setHeader(
              "Location",
              `/api/repositories/${encodeURIComponent(repositoryId)}/tasks/${encodeURIComponent(taskId)}/attempts/${encodeURIComponent(attemptId)}`,
            );
          }
          if (outcome.kind === "failure")
            return replyWorkFailure(response, reply, outcome.http);
          return reply(outcome.http.status, outcome.value);
        }
        const operation =
          route.operation === "create"
            ? ({
                kind: "create",
                definition: { ...input, kind: route.resource },
              } as const)
            : id
              ? route.operation === "update"
                ? ({
                    kind: "update",
                    resource: route.resource,
                    id,
                    definition: input.definition,
                  } as const)
                : ({
                    kind: route.operation === "delete" ? "delete" : "read",
                    resource: route.resource,
                    id,
                  } as const)
              : null;
        if (!operation) return reply(400, createApiError("invalid_request"));
        dispatched = true;
        const publish = await prepareWorkDefinitionReply(
          access,
          operation,
          repositoryId,
          workAttemptRuns,
        );
        if (!alive()) return;
        if (!authorized())
          return reply(503, createApiError("execution_definition_unavailable"));
        const outcome = projectWorkDefinitionOutcome(publish());
        if (outcome.kind === "failure")
          return replyWorkFailure(response, reply, outcome.http);
        if (outcome.kind === "created")
          response.setHeader(
            "Location",
            `${url.pathname}/${encodeURIComponent(outcome.value.id)}`,
          );
        return reply(outcome.http.status, outcome.value);
      }
    } catch (error) {
      if (alive() && error instanceof GitHostLinkRequired)
        return reply(403, createApiError(error.reason));
      if (alive())
        return reply(
          dispatched ? 503 : 403,
          createApiError(
            route.operation === "registeredWorkspaceDiff" && dispatched
              ? "workspace_unavailable"
              : "execution_definition_unavailable",
          ),
        );
    }
  };
}
