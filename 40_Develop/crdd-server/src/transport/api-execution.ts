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
  type CoordinatorExecutionConfiguration,
  type CoordinatorExecutionOperation,
  executeCoordinatorOperation,
  type ObjectiveRuns,
} from "../service/execution.ts";
import {
  canPublishDefinitionResult,
  executeDefinitionOperation,
  type ResolvedDefinitionAccess,
  observeLocalDefinitionAccess,
  resolveSharedDefinitionAccess,
  validateExecutionDefinitionCommand,
} from "../service/execution-definition.ts";
import { readLocalManifestBinding } from "../service/repository-scope.ts";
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
  classifyDefinitionFailure,
  classifyExecutionWriteFailure,
} from "./api-outcome.ts";
import type { ApiErrorResponse } from "./api-types.ts";
import {
  executionDefinitionResources,
  executionStateRoute,
  executionWriteRoutes,
} from "./operation-catalog.ts";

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
    const route = executionDefinitionPatterns.find(
      ({ method, pattern }) =>
        readRouteMethod(incoming.method)?.toLowerCase() === method &&
        pattern.test(url.pathname),
    );
    const ids = route?.pattern.exec(url.pathname)?.groups;
    if (!route || !ids?.repositoryId || !ids.milestoneId)
      return reply(400, createApiError("invalid_request"));
    const { repositoryId, ...target } = ids;
    const write = route.method !== "get";
    const bodyless = route.method === "delete";
    const hosted = accessRoot ? readSharedSession?.(incoming) : null;
    if (accessRoot && !hosted)
      return reply(401, createApiError("login_required"));
    let access: ResolvedDefinitionAccess | null = null;
    let input: Record<string, unknown>;
    if (write) {
      if (!matchesRequestOrigin(incoming, origin.origin))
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
          if (accessRoot && hosted)
            access = await resolveSharedDefinitionAccess(
              accessRoot,
              hosted,
              repositoryId,
              true,
              signal,
            );
          else {
            const observed = observeLocalDefinitionAccess(
              capability,
              repositoryId,
              signal,
            );
            if (observed.status === "unavailable")
              return reply(
                503,
                createApiError("execution_definition_unavailable"),
              );
            if (observed.status === "ready") access = observed.access;
          }
          if (!alive()) return;
          if (
            !access?.revalidate("definition.write", {
              projectId: access.projectId,
              milestoneId: ids.milestoneId,
            })
          )
            return reply(
              403,
              createApiError("execution_definition_unavailable"),
            );
        } catch {
          if (!alive()) return;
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
            accessRoot
              ? maximumSharedExecutionBytes
              : MAXIMUM_EXECUTION_REQUEST_BYTES,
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
      } else if (!write) {
        const observed = observeLocalDefinitionAccess(
          capability,
          repositoryId,
          signal,
        );
        if (observed.status === "unavailable")
          return reply(503, createApiError("execution_definition_unavailable"));
        if (observed.status === "ready") access = observed.access;
      }
      if (!alive()) return;
      if (!access)
        return reply(403, createApiError("execution_definition_unavailable"));
      const command = validateExecutionDefinitionCommand(
        {
          ...input,
          ...target,
          projectId: access.projectId,
          operation: route.operation,
        },
        write ? "write" : "read",
      );
      if (!command) return reply(400, createApiError("invalid_request"));
      dispatched = true;
      const result = executeDefinitionOperation(access, command);
      if (!alive()) return;
      if (!canPublishDefinitionResult(access, command))
        return reply(503, createApiError("execution_definition_unavailable"));
      if (typeof result === "object" && result !== null && "status" in result) {
        const failure = classifyDefinitionFailure(
          result.status,
          "reason" in result ? result.reason : undefined,
        );
        if (failure)
          return reply(
            failure.status,
            createApiError(
              failure.error,
              failure.includeDetails ? result : undefined,
            ),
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
  let repositoryId: string;
  let args: Readonly<Record<string, unknown>>;
  let admittedRepository: SharedRepositoryAccess | undefined;
  let admittedManifest: Extract<
    CoordinatorExecutionConfiguration,
    { scope: "local" }
  >["admittedManifest"];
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
    fail(401, "login_required");
    return;
  }
  const resolveProjectId = async (selectedRepository: string) => {
    if (sharedAccessRoot && hosted) {
      const access = await resolveSharedRepositories(
        sharedAccessRoot,
        hosted,
        requestSignal,
        selectedRepository,
        write ? "write" : "read",
        write?.operation === "objective"
          ? { allowUnrelatedRevision: true }
          : undefined,
      );
      const selected = access?.repositories[0];
      if (
        !access ||
        selected?.repositoryId !== selectedRepository ||
        (write && !access.canWrite(selectedRepository))
      )
        return null;
      if (write) access.assertCurrent([selected]);
      admittedRepository = access;
      return selected.manifest.projectId;
    }
    const binding = readLocalManifestBinding(
      repositoryRoot,
      selectedRepository,
    );
    if (binding.status !== "ready") return null;
    const { projectId } = binding.manifest;
    admittedManifest = { projectId, isCurrent: binding.isCurrent };
    return projectId;
  };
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
      }
      const projectId = await resolveProjectId(target.repositoryId).catch(
        () => null,
      );
      if (requestSignal.aborted || response.destroyed) return;
      if (projectId === null) return fail(403, "execution_access_unavailable");
      const body = await readJsonRequestBody(
        incoming,
        shared ? maximumSharedExecutionBytes : MAXIMUM_EXECUTION_REQUEST_BYTES,
      );
      if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        ["operation", "projectId", ...Object.keys(target)].some((key) =>
          Object.hasOwn(body, key),
        )
      )
        throw new Error("execution_input_invalid");
      const { repositoryId: targetRepository, ...fields } = target;
      repositoryId = targetRepository;
      args = { ...body, ...fields, projectId };
    } else {
      const query = requestUrl.searchParams;
      const target = executionStatePath.exec(requestUrl.pathname)?.groups;
      if (
        readRouteMethod(incoming.method) !== "GET" ||
        !target?.repositoryId ||
        !target.requestId ||
        [...query.keys()].some(
          (key) => key !== "queueId" && key !== "repositoryRevision",
        ) ||
        query.getAll("repositoryRevision").length !== 1 ||
        query.getAll("queueId").length > 1
      )
        throw new Error("execution_input_invalid");
      repositoryId = target.repositoryId;
      const projectId = await resolveProjectId(repositoryId).catch(() => null);
      if (requestSignal.aborted || response.destroyed) return;
      if (projectId === null) return fail(403, "execution_access_unavailable");
      args = {
        requestId: target.requestId,
        projectId,
        repositoryRevision: query.get("repositoryRevision"),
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
          repositoryId,
          ...(admittedManifest && { admittedManifest }),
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
    if (
      write &&
      (result.manualRecoveryRequired === true ||
        result.effectState === "unknown")
    ) {
      const failure = classifyExecutionWriteFailure(result);
      return fail(failure.status, failure.error, result);
    }
    if (
      (write?.action === "start" || write?.action === "resume") &&
      result.manualRecoveryRequired === false &&
      "runAccepted" in outcome &&
      outcome.runAccepted
    ) {
      const { requestId, repositoryRevision } = args;
      if (
        typeof requestId !== "string" ||
        typeof repositoryRevision !== "string"
      )
        return fail(503, "execution_result_unconfirmed");
      const query = new URLSearchParams({ repositoryRevision });
      if ("queueId" in result && typeof result.queueId === "string")
        query.set("queueId", result.queueId);
      const pathname = executionStateRoute
        .replace(":repositoryId", encodeURIComponent(repositoryId))
        .replace(":requestId", encodeURIComponent(requestId));
      response.setHeader("Location", `${pathname}?${query}`);
      return reply(202, result);
    }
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
    reply(created ? 201 : 200, result);
  } else if (outcome.kind === "invalid") fail(400, "execution_input_invalid");
  else if (outcome.kind === "access_denied")
    fail(403, "execution_access_unavailable");
  else if (outcome.kind === "unavailable")
    fail(503, "execution_owner_unavailable");
  else fail(503, "execution_result_unconfirmed");
}
