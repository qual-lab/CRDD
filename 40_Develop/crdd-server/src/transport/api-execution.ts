/**
 * 実行定義・開始・再開・判断・状態照会のREST受付を所有する。
 * @responsibility 共通の対象・受付条件から既存操作へ一回だけ渡す。
 * @trace ARCH-000012
 * @boundary Expressのルート登録と実行・定義のサービス。
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import type { Repository } from "@qual-lab/crdd-version-control";
import {
  resolveSharedRepositories,
  type SharedAccessSession,
  type SharedRepositoryAccess,
} from "../service/access.ts";
import {
  type CoordinatorExecutionOperation,
  executeCoordinatorOperation,
  type ObjectiveRuns,
} from "../service/execution.ts";
import {
  canPublishDefinitionResult,
  type DefinitionAccess,
  executeDefinitionOperation,
  executionDefinitionResources,
  resolveSharedDefinitionAccess,
  resolveLocalDefinitionAccess,
  validateExecutionDefinitionCommand,
} from "../service/execution-definition.ts";
import {
  closeRejectedSharedBody,
  createApiError,
  createJsonReply,
  createSharedBodyAdmission,
  hasContentType,
  matchesActionToken,
  matchesRequestHost,
  matchesRequestOrigin,
  RequestBodyTooLarge,
  readJsonRequestBody,
  readRouteMethod,
  resourcePathPattern,
} from "./api-http.ts";
import { classifyExecutionWriteFailure } from "./api-outcome.ts";
import type { ApiErrorResponse } from "./api-types.ts";

const executionRepository = "/api/repositories/:repositoryId";
const executionMilestone = `${executionRepository}/projects/:projectId/milestones/:milestoneId`;
export const executionStateRoute = `${executionRepository}/runs/:requestId`;
const decisionCollection = `${executionMilestone}/decisions`;
const decisionResource = `${decisionCollection}/:decisionId`;
export const executionWriteRoutes = [
  {
    action: "start",
    operation: "objective",
    path: `${executionMilestone}/runs`,
    summary: "Objectiveを開始する",
  },
  {
    action: "resume",
    operation: "objective",
    path: `${executionStateRoute}/resumption`,
    summary: "既存のObjectiveを再開する",
  },
  {
    action: undefined,
    operation: "cancel",
    path: `${executionStateRoute}/cancellation`,
    summary: "現在のObjectiveに取消を要求する",
  },
  {
    action: "request",
    operation: "decision",
    path: decisionCollection,
    summary: "判断を要求する",
  },
  {
    action: "answer",
    operation: "decision",
    path: `${decisionResource}/answers`,
    summary: "判断に回答する",
  },
  {
    action: "apply",
    operation: "decision",
    path: `${decisionResource}/application`,
    summary: "判断を明示的に適用する",
  },
  {
    action: "close",
    operation: "decision",
    path: `${decisionResource}/closure`,
    summary: "判断を閉鎖する",
  },
] as const;

const executionStatePath = resourcePathPattern(executionStateRoute);
const executionWritePaths = executionWriteRoutes.map((route) => ({
  ...route,
  pattern: resourcePathPattern(route.path),
}));

/** 画面要求と実行状態照会を区別する。 @trace ARCH-000012 */
export function isExecutionStatePath(path: string): boolean {
  return executionStatePath.test(path);
}

/** 実行の書込みを通常の画面操作と区別する。 @trace ARCH-000012 */
export function isExecutionWritePath(path: string): boolean {
  return executionWritePaths.some(({ pattern }) => pattern.test(path));
}

// HTTP受信上限は内部State容量と分離し、共有だけ厳しくする。
const MAXIMUM_EXECUTION_REQUEST_BYTES = 3 * 16 * 1024 * 1024 + 16384;
const maximumSharedExecutionBytes = 4 * 1024 * 1024;

const executionDefinitionPatterns = Object.entries(
  executionDefinitionResources,
).map(([operation, { method, path }]) => ({
  operation,
  method,
  pattern: resourcePathPattern(path),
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
}: Readonly<{
  getOrigin: () => URL | null;
  capability: Repository;
  accessRoot: FilesystemStoreRoot | undefined;
  reserveSharedBody?: ReturnType<typeof createSharedBodyAdmission>;
  readSharedSession:
    | ((request: IncomingMessage) => SharedAccessSession | null)
    | undefined;
}>) {
  return async (
    incoming: IncomingMessage,
    response: ServerResponse,
    signal: AbortSignal,
  ) => {
    const send = createJsonReply(response);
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
    const route = executionDefinitionPatterns.find(
      ({ method, pattern }) =>
        readRouteMethod(incoming.method)?.toLowerCase() === method &&
        pattern.test(url.pathname),
    );
    const ids = route?.pattern.exec(url.pathname)?.groups;
    if (!route || !ids?.repositoryId || !ids.projectId || !ids.milestoneId)
      return reply(400, createApiError("invalid_request"));
    const { repositoryId, ...target } = ids;
    const write = route.method !== "get";
    const hosted = accessRoot ? readSharedSession?.(incoming) : null;
    if (accessRoot && !hosted)
      return reply(403, createApiError("execution_definition_unavailable"));
    let access: DefinitionAccess | null = null;
    let input: Record<string, unknown>;
    if (write) {
      if (url.search || !matchesRequestOrigin(incoming, origin.origin))
        return reply(403, createApiError("request_rejected"));
      if (!hasContentType(incoming, "application/json"))
        return reply(415, createApiError("invalid_content_type"));
      const release = hosted
        ? reserveSharedBody(hosted.principal.userId)
        : undefined;
      if (hosted && !release) {
        response.setHeader("Connection", "close");
        return reply(503, createApiError("execution_definition_unavailable"));
      }
      try {
        if (accessRoot && hosted) {
          let authorized: boolean;
          try {
            access = await resolveSharedDefinitionAccess(
              accessRoot,
              hosted,
              repositoryId,
              true,
              signal,
            );
            if (!alive()) return;
            authorized =
              access?.revalidate("definition.write", {
                projectId: ids.projectId,
                milestoneId: ids.milestoneId,
              }) === true;
          } catch {
            if (!alive()) return;
            response.setHeader("Connection", "close");
            return reply(
              503,
              createApiError("execution_definition_unavailable"),
            );
          }
          if (!authorized) {
            response.setHeader("Connection", "close");
            return reply(
              403,
              createApiError("execution_definition_unavailable"),
            );
          }
        }
        const body = await readJsonRequestBody(
          incoming,
          accessRoot
            ? maximumSharedExecutionBytes
            : MAXIMUM_EXECUTION_REQUEST_BYTES,
        );
        if (!body || typeof body !== "object" || Array.isArray(body))
          return reply(400, createApiError("invalid_request"));
        input = { ...body };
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
            route.operation !== "tasks" ||
            name !== "queueId" ||
            url.searchParams.getAll(name).length !== 1,
        )
      )
        return reply(400, createApiError("invalid_request"));
      input = Object.fromEntries(url.searchParams);
    }
    if (
      [
        "operation",
        "repositoryId",
        "projectId",
        "milestoneId",
        "objectiveId",
        "taskId",
      ].some((name) => Object.hasOwn(input, name))
    )
      return reply(400, createApiError("invalid_request"));
    const command = validateExecutionDefinitionCommand(
      { ...input, ...target, operation: route.operation },
      write ? "write" : "read",
    );
    if (!command) return reply(400, createApiError("invalid_request"));
    let dispatched = false;
    try {
      if (accessRoot) {
        if (hosted && !write) {
          access = await resolveSharedDefinitionAccess(
            accessRoot,
            hosted,
            repositoryId,
            write,
            signal,
          );
        }
      } else {
        access = resolveLocalDefinitionAccess(capability, repositoryId, signal);
      }
      if (!alive()) return;
      if (!access)
        return reply(403, createApiError("execution_definition_unavailable"));
      dispatched = true;
      const result = executeDefinitionOperation(access, command);
      if (!alive()) return;
      if (!canPublishDefinitionResult(access, command))
        return reply(503, createApiError("execution_definition_unavailable"));
      if (typeof result === "object" && result !== null && "status" in result) {
        if (result.status === "conflict")
          return reply(
            409,
            createApiError("execution_definition_conflict", result),
          );
        if ("reason" in result && result.status === "blocked") {
          if (result.reason === "input_invalid")
            return reply(
              400,
              createApiError("execution_definition_unavailable"),
            );
          if (result.reason === "not_authorized")
            return reply(
              403,
              createApiError("execution_definition_unavailable"),
            );
          if (result.reason === "target_missing")
            return reply(
              404,
              createApiError("execution_definition_unavailable"),
            );
          if (
            result.reason === "target_exists" ||
            result.reason === "target_referenced"
          )
            return reply(
              409,
              createApiError("execution_definition_conflict", result),
            );
          return reply(503, createApiError("execution_definition_unavailable"));
        }
        if (result.status === "unknown")
          return reply(
            503,
            createApiError("execution_definition_unavailable", result),
          );
        if (result.status === "saved" && route.method === "post")
          return reply(201, result);
      }
      return reply(200, result);
    } catch {
      if (alive())
        return reply(
          dispatched ? 503 : 403,
          createApiError("execution_definition_unavailable"),
        );
    }
  };
}

/**
 * 実行・判断・状態照会をHTTPから共通操作へ渡す。
 * @responsibility 既存HTTPの受付条件と結果のHTTP変換だけを所有する。
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @boundary HTTPの同一Origin・操作トークンと共通Coordinator操作。
 * @effect 要求が許可された場合だけ既存操作を一回呼ぶ。再送は行わない。
 * @security 共有では当該要求の資格のみを使い、拒否理由に内部対象を含めない。
 */
export async function handleExecution({
  incoming,
  response,
  requestSignal,
  requestUrl,
  origin,
  actionToken,
  repositoryRoot,
  sharedAccessRoot,
  readSharedSession,
  objectiveRuns,
  reserveSharedBody,
}: Readonly<{
  incoming: IncomingMessage;
  response: ServerResponse;
  requestSignal: AbortSignal;
  requestUrl: URL;
  origin: string | null;
  actionToken: string;
  repositoryRoot: string;
  sharedAccessRoot: FilesystemStoreRoot | undefined;
  objectiveRuns?: ObjectiveRuns;
  reserveSharedBody: ReturnType<typeof createSharedBodyAdmission>;
  readSharedSession?:
    | ((request: IncomingMessage) => SharedAccessSession | null)
    | undefined;
}>): Promise<void> {
  const shared = sharedAccessRoot !== undefined;
  const write =
    incoming.method === "POST"
      ? executionWritePaths.find(({ pattern }) =>
          pattern.test(requestUrl.pathname),
        )
      : undefined;
  const operation: CoordinatorExecutionOperation = write?.operation ?? "state";
  let repositoryId: string | null;
  let args: Readonly<Record<string, unknown>>;
  let admittedRepository: SharedRepositoryAccess | undefined;
  let releaseBody: (() => void) | undefined;
  const reply = createJsonReply(response, {
    head: incoming.method === "HEAD",
    signal: requestSignal,
  });
  const fail = (
    status: number,
    error: ApiErrorResponse["error"],
    details?: object,
  ) => {
    if (requestSignal.aborted || response.destroyed) return;
    if (shared && write) closeRejectedSharedBody(incoming, response);
    reply(status, createApiError(error, details));
  };
  if (
    !origin ||
    !matchesRequestHost(incoming, new URL(origin).host) ||
    !matchesRequestOrigin(
      incoming,
      origin,
      incoming.method === "POST" ? "required" : "optional",
    )
  ) {
    fail(403, "execution_access_unavailable");
    return;
  }
  const hosted = shared ? readSharedSession?.(incoming) : undefined;
  if (shared && !hosted) {
    fail(403, "execution_access_unavailable");
    return;
  }
  try {
    if (write) {
      const target = write.pattern.exec(requestUrl.pathname)?.groups;
      if (
        !target?.repositoryId ||
        incoming.method !== "POST" ||
        requestUrl.search
      )
        throw new Error("execution_input_invalid");
      if (!matchesActionToken(incoming, actionToken)) {
        fail(403, "execution_access_unavailable");
        return;
      }
      if (!hasContentType(incoming, "application/json")) {
        fail(415, "execution_input_invalid");
        return;
      }
      if (sharedAccessRoot && hosted) {
        releaseBody = reserveSharedBody(hosted.principal.userId);
        if (!releaseBody) {
          response.setHeader("Connection", "close");
          return fail(503, "execution_owner_unavailable");
        }
        try {
          const access = await resolveSharedRepositories(
            sharedAccessRoot,
            hosted,
            requestSignal,
            target.repositoryId,
            "write",
            write.operation === "objective"
              ? { allowUnrelatedRevision: true }
              : undefined,
          );
          const selected = access?.repositories[0];
          if (requestSignal.aborted || response.destroyed) return;
          if (
            !access ||
            !selected ||
            !access.canWrite(target.repositoryId) ||
            (target.projectId !== undefined &&
              selected.manifest.projectId !== target.projectId)
          )
            throw new Error("execution_access_unavailable");
          access.assertCurrent([selected]);
          admittedRepository = access;
        } catch {
          if (requestSignal.aborted || response.destroyed) return;
          response.setHeader("Connection", "close");
          return fail(403, "execution_access_unavailable");
        }
      }
      const body = await readJsonRequestBody(
        incoming,
        shared ? maximumSharedExecutionBytes : MAXIMUM_EXECUTION_REQUEST_BYTES,
      );
      if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        ["operation", ...Object.keys(target)].some((key) =>
          Object.hasOwn(body, key),
        )
      )
        throw new Error("execution_input_invalid");
      const { repositoryId: targetRepository, ...fields } = target;
      repositoryId = targetRepository;
      args = { ...body, ...fields };
    } else {
      const query = requestUrl.searchParams;
      const target = executionStatePath.exec(requestUrl.pathname)?.groups;
      const fields = ["projectId", "repositoryRevision"];
      if (
        readRouteMethod(incoming.method) !== "GET" ||
        !target?.repositoryId ||
        !target.requestId ||
        [...query.keys()].some(
          (key) => key !== "queueId" && !fields.includes(key),
        ) ||
        fields.some((key) => query.getAll(key).length !== 1) ||
        query.getAll("queueId").length > 1
      )
        throw new Error("execution_input_invalid");
      repositoryId = target.repositoryId;
      args = {
        requestId: target.requestId,
        ...Object.fromEntries(fields.map((key) => [key, query.get(key)])),
      };
      const queueId = query.get("queueId");
      if (queueId !== null) args = { ...args, queueId };
    }
  } catch (error) {
    if (requestSignal.aborted || response.destroyed) return;
    if (error instanceof RequestBodyTooLarge) {
      response.setHeader("Connection", "close");
      fail(413, "request_body_too_large");
    } else fail(400, "execution_input_invalid");
    return;
  } finally {
    releaseBody?.();
  }
  const outcome = await executeCoordinatorOperation(
    operation,
    shared ? { ...args, repositoryId } : args,
    sharedAccessRoot && hosted
      ? {
          scope: "shared",
          ...(objectiveRuns && { objectiveRuns }),
          credentials: {
            root: sharedAccessRoot,
            hosted,
            ...(admittedRepository && { admittedRepository }),
          },
        }
      : {
          scope: "local",
          ...(objectiveRuns && { objectiveRuns }),
          repositoryRoot,
          ...(repositoryId !== null && { repositoryId }),
        },
    requestSignal,
    write?.action,
  );
  if (
    requestSignal.aborted ||
    response.destroyed ||
    outcome.kind === "cancelled"
  )
    return;
  if (outcome.kind === "cancellation_requested") {
    reply(202, { status: "cancellation_requested" });
  } else if (outcome.kind === "result") {
    const result = outcome.value;
    if (write && result.manualRecoveryRequired === true) {
      const failure = classifyExecutionWriteFailure(result);
      return fail(failure.status, failure.error, result);
    }
    if (
      write?.action === "start" &&
      result.manualRecoveryRequired === false &&
      "effectState" in result &&
      result.effectState === "settled"
    )
      return reply(202, result);
    if (result.status !== "completed") {
      const reason: unknown = "reason" in result ? result.reason : undefined;
      if (!write) {
        switch (reason) {
          case "coordinator_snapshot_not_initialized":
            return fail(404, "resource_not_found", result);
          case "coordinator_state_revision_mismatch":
            return fail(409, "execution_conflict", result);
          case "coordinator_authenticated_principal_not_verified":
          case "coordinator_repository_root_not_verified":
            return fail(403, "execution_access_unavailable");
          case "coordinator_state_query_invalid":
            return fail(400, "execution_input_invalid");
          default:
            return fail(503, "execution_state_unavailable", result);
        }
      }
      const failure = classifyExecutionWriteFailure(result);
      return fail(
        failure.status,
        failure.error,
        failure.includeDetails ? result : undefined,
      );
    }
    const created = write?.action === "request" || write?.action === "answer";
    reply(write?.action === "start" ? 202 : created ? 201 : 200, result);
  } else if (outcome.kind === "invalid") fail(400, "execution_input_invalid");
  else if (outcome.kind === "access_denied")
    fail(403, "execution_access_unavailable");
  else if (outcome.kind === "unavailable")
    fail(503, "execution_owner_unavailable");
  else fail(503, "execution_result_unconfirmed");
}
