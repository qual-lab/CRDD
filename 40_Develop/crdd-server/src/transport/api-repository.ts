/**
 * リポジトリの作業ツリー取得と明示Git操作のHTTP経路。
 * @packageDocumentation
 * @trace ARCH-000009
 * @trace ARCH-000012
 * @boundary 対象認可、Gitの処置、取消と結果公開を既存の順序で接続する。
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { setTimeout } from "node:timers/promises";
import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import {
  type ChangesResult,
  getRepository,
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import {
  resolveSharedDevelopmentAccess,
  type SharedAccessSession,
} from "../service/access.ts";
import { GIT_OBJECT_ID } from "../service/identity.ts";
import { readProjectViewData } from "../service/project-context.ts";
import {
  checkRepositoryActionTarget,
  executeRepositoryAction,
  projectRepositoryActionResult,
  type LocalRepositoryFilesTarget,
  type RepositoryActionRequest,
  type RepositoryFilesRequest,
  readRepositoryFiles,
  withUnknownRepositoryObservation,
} from "../service/repository.ts";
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
  type ReserveSharedBody,
  readAdmittedJsonRequestBody,
  readRouteMethod,
  requestFailureStatus,
  resourcePathPattern,
  SharedBodyAdmissionUnavailable,
} from "./api-http.ts";
import type { WorkbenchPresentationState } from "./api-types.ts";
import { classifyRepositoryActionFailure } from "./api-outcome.ts";
import {
  repositoryFilesRoutes,
  repositoryWriteRoutes,
} from "./operation-catalog.ts";
const repositoryTreePath = resourcePathPattern(repositoryFilesRoutes.tree);
const repositoryDiffPath = resourcePathPattern(repositoryFilesRoutes.diff);

/** Git操作はHTTPのみ。操作の選択はメソッドとリソースに固定する。 */
const repositoryWritePaths = repositoryWriteRoutes.map((route) => ({
  ...route,
  pattern:
    route.operation === "push_commit"
      ? resourcePathPattern(
          route.path.replace(
            ":commitId",
            `(?<commitId>${GIT_OBJECT_ID.source.slice(1, -1)})`,
          ),
        )
      : resourcePathPattern(route.path),
}));

function matchRepositoryWrite(method: string, path: string) {
  for (const route of repositoryWritePaths) {
    if (route.method.toUpperCase() !== method) continue;
    const groups = route.pattern.exec(path)?.groups;
    if (groups?.repositoryId)
      return {
        operation: route.operation,
        repositoryId: groups.repositoryId,
        revision: groups.commitId,
      };
  }
  return null;
}

/** 共有認可の前段から通すGit書込み経路。 */
export function isRepositoryWritePath(method: string, path: string): boolean {
  return matchRepositoryWrite(method, path) !== null;
}

/** 作業ツリーのツリー又は差分の片方だけを認可済みの対象から取得する。 @trace ARCH-000012 */
export function createRepositoryFilesHandler(input: {
  getOrigin: () => URL | null;
  repositoryRoot: string;
  localTarget: LocalRepositoryFilesTarget | undefined;
  accessRoot: FilesystemStoreRoot | undefined;
  readSession?:
    | ((incoming: IncomingMessage) => SharedAccessSession | null)
    | undefined;
}) {
  return async (
    incoming: IncomingMessage,
    response: ServerResponse,
    signal: AbortSignal,
  ) => {
    const reply = createJsonReply(response, {
      signal,
      head: incoming.method === "HEAD",
    });
    const origin = input.getOrigin();
    if (signal.aborted) return;
    if (
      !origin ||
      !matchesRequestHost(incoming, origin.host) ||
      !matchesRequestOrigin(incoming, origin.origin, "optional")
    )
      return reply(403, createApiError("request_rejected"));
    const url = new URL(incoming.url ?? "/", origin);
    const tree = repositoryTreePath.exec(url.pathname);
    const repositoryId = (tree ?? repositoryDiffPath.exec(url.pathname))?.groups
      ?.repositoryId;
    const allowed = tree ? ["directory", "cursor"] : ["path"];
    const filePath = url.searchParams.get("path");
    if (
      !repositoryId ||
      readRouteMethod(incoming.method) !== "GET" ||
      [...url.searchParams.keys()].some(
        (name) =>
          !allowed.includes(name) || url.searchParams.getAll(name).length !== 1,
      ) ||
      (!tree && !filePath)
    )
      return reply(400, createApiError("invalid_request"));
    const cursor = url.searchParams.get("cursor");
    const request: RepositoryFilesRequest = tree
      ? {
          kind: "tree",
          directory: url.searchParams.get("directory") ?? "",
          ...(cursor !== null && { cursor }),
        }
      : { kind: "diff", path: filePath ?? "" };
    try {
      const session = input.accessRoot && input.readSession?.(incoming);
      if (input.accessRoot && !session)
        return reply(403, createApiError("request_rejected"));
      const result = await readRepositoryFiles(
        repositoryId,
        request,
        input.accessRoot && session
          ? { scope: "shared", root: input.accessRoot, session }
          : {
              scope: "local",
              repositoryRoot: input.repositoryRoot,
              target: input.localTarget,
            },
        signal,
      );
      if (result === null)
        return reply(404, createApiError("repository_files_unavailable"));
      return reply(200, result);
    } catch {
      return reply(503, createApiError("repository_files_unavailable"));
    }
  };
}

/** JSON本体からは各リソース固有の値だけを取り、URLの操作・IDを上書きさせない。 */
export function readRepositoryWrite(
  method: string,
  path: string,
  value: unknown,
): Readonly<{ repositoryId: string; request: RepositoryActionRequest }> {
  const matched = matchRepositoryWrite(method, path);
  if (!matched || !value || typeof value !== "object" || Array.isArray(value))
    throw new Error("repository_action_input_invalid");
  const { operation, repositoryId, revision } = matched;
  const fields: readonly string[] =
    operation === "prepare" || operation === "unprepare"
      ? ["path"]
      : operation === "create_commit"
        ? ["message"]
        : ["destination", "branch", "humanConfirmed"];
  const body = value as Record<string, unknown>;
  if (Object.keys(body).length !== fields.length)
    throw new Error("repository_action_input_invalid");
  for (const field of fields) {
    if (!Object.hasOwn(body, field))
      throw new Error("repository_action_input_invalid");
    const fieldValue = body[field];
    if (
      field === "humanConfirmed"
        ? fieldValue !== true
        : typeof fieldValue !== "string"
    )
      throw new Error("repository_action_input_invalid");
  }
  let request: RepositoryActionRequest;
  if (operation === "prepare" || operation === "unprepare") {
    const selectedPath = body.path;
    if (
      typeof selectedPath !== "string" ||
      selectedPath.length === 0 ||
      selectedPath.length > 4096 ||
      selectedPath.startsWith("-") ||
      selectedPath.startsWith("/") ||
      selectedPath.includes("\\") ||
      /^[A-Za-z][A-Za-z0-9+.-]*:/u.test(selectedPath) ||
      /[\u0000-\u001f\u007f]/u.test(selectedPath) ||
      selectedPath
        .split("/")
        .some((part) => part === "" || part === "." || part === "..")
    )
      throw new Error("repository_action_input_invalid");
    request = Object.freeze({
      operation,
      paths: Object.freeze([selectedPath]),
    });
  } else if (operation === "create_commit") {
    const message = body.message;
    if (
      typeof message !== "string" ||
      message.trim().length === 0 ||
      message.length > 4096 ||
      /[\u0000\u007f]/u.test(message)
    )
      throw new Error("repository_action_input_invalid");
    request = Object.freeze({ operation, message });
  } else {
    const { destination, branch } = body;
    if (
      !revision ||
      typeof destination !== "string" ||
      typeof branch !== "string" ||
      [destination, branch].some(
        (value) =>
          value.length === 0 ||
          value.length > 4096 ||
          value.startsWith("-") ||
          /[\u0000-\u0020\u007f]/u.test(value),
      )
    )
      throw new Error("repository_action_input_invalid");
    request = Object.freeze({
      operation,
      destination,
      branch,
      revisionIdentity: revision,
      humanConfirmed: true,
    });
  }
  return { repositoryId, request };
}

/**
 * 当該要求のRepository操作を実行する。
 * @responsibility 共有のfresh認可と単体の現在Tree操作を区別し、公開前再確認と投影更新を維持する。
 * @trace ARCH-000009
 * @trace ARCH-000012
 * @input 当該HTTP要求、応答、Signal、検査済みURLとOrigin、既存Ownerと必要な表示状態。
 * @returns 応答と当該Owner処理の終了を待つPromise。
 * @precondition 公開Originと接続形態ごとの共通前段を実行済みであり、共有操作の現在認可は本処理で確認する。
 * @postcondition 既存の処置・表示更新・結果公開の順序と固定結果を維持する。
 * @effect Git処置を既存Version Controlへ一回配送し、必要な表示投影を更新する。
 * @failure 共有は配送前400／配送後503、単体は既存400を維持する。
 * @invariant 通信失敗を未処置やrollbackへ変換せず、自動再送しない。
 * @boundary Browser HTTPから既存専門Ownerへの直接接続。
 * @security 現在認可を省略せず、内部例外・資格・Rootを応答へ追加しない。
 * @concurrency 同じ要求の取消と終了待機を維持し、表示状態は読取り時点に同じ参照から取得する。
 */
export async function handleRepositoryAction({
  incoming,
  response,
  requestSignal,
  requestUrl,
  origin,
  actionToken,
  sharedAccessRoot,
  readSharedSession,
  localRepositoryId,
  repositoryRoot,
  capability,
  presentation,
  reserveSharedBody = createSharedBodyAdmission(),
}: Readonly<{
  incoming: IncomingMessage;
  response: ServerResponse;
  requestSignal: AbortSignal;
  requestUrl: URL;
  origin: string | null;
  actionToken: string;
  sharedAccessRoot: FilesystemStoreRoot | undefined;
  readSharedSession:
    | ((request: IncomingMessage) => SharedAccessSession | null)
    | undefined;
  localRepositoryId: string | undefined;
  repositoryRoot: string;
  capability: Repository;
  presentation: Pick<WorkbenchPresentationState, "projectSurface">;
  reserveSharedBody?: ReserveSharedBody;
}>): Promise<void> {
  const reply = createJsonReply(response, { signal: requestSignal });
  let input: ReturnType<typeof readRepositoryWrite>;
  let admitted: Awaited<ReturnType<typeof resolveSharedDevelopmentAccess>> =
    null;
  const replyResult = (
    operation: RepositoryActionRequest["operation"],
    result: ChangesResult,
  ) => {
    if (result.status === "completed")
      return reply(operation === "create_commit" ? 201 : 200, result);
    const failure = classifyRepositoryActionFailure(result);
    return reply(failure.status, createApiError(failure.error, result));
  };
  try {
    const method = incoming.method ?? "";
    const route = matchRepositoryWrite(method, requestUrl.pathname);
    const unstage = route?.operation === "unprepare";
    if (
      !origin ||
      (!unstage && requestUrl.search) ||
      !matchesRequestHost(incoming, new URL(origin).host) ||
      !matchesRequestOrigin(incoming, origin) ||
      !matchesActionToken(incoming, actionToken)
    )
      return reply(403, createApiError("repository_action_rejected"));
    if (!unstage && !hasContentType(incoming, "application/json"))
      return reply(415, createApiError("invalid_content_type"));
    const session = sharedAccessRoot ? readSharedSession?.(incoming) : null;
    if (sharedAccessRoot) {
      if (
        !route ||
        (route.operation !== "prepare" && route.operation !== "unprepare")
      ) {
        closeRejectedSharedBody(incoming, response);
        return reply(403, createApiError("repository_action_rejected"));
      }
      if (!session) {
        closeRejectedSharedBody(incoming, response);
        return reply(401, createApiError("login_required"));
      }
      try {
        admitted = await resolveSharedDevelopmentAccess(
          sharedAccessRoot,
          session,
          route.repositoryId,
          true,
          requestSignal,
        );
        if (!admitted?.authorize())
          throw new Error("workbench_repository_access_unavailable");
      } catch {
        closeRejectedSharedBody(incoming, response);
        return reply(403, createApiError("repository_action_rejected"));
      }
      if (requestSignal.aborted || response.destroyed) return;
    }
    if (unstage) {
      if (hasRequestBody(incoming)) {
        closeRejectedSharedBody(incoming, response);
        return reply(400, createApiError("repository_action_rejected"));
      }
      const path = requestUrl.searchParams.get("path");
      if (path === null || requestUrl.searchParams.size !== 1)
        return reply(400, createApiError("repository_action_rejected"));
      input = readRepositoryWrite(method, requestUrl.pathname, { path });
    } else {
      input = readRepositoryWrite(
        method,
        requestUrl.pathname,
        await readAdmittedJsonRequestBody(
          incoming,
          16 * 1024,
          session?.principal.userId,
          reserveSharedBody,
        ),
      );
    }
    if (requestSignal.aborted || response.destroyed) return;
  } catch (error) {
    if (!requestSignal.aborted && !response.destroyed) {
      if (error instanceof SharedBodyAdmissionUnavailable) {
        closeRejectedSharedBody(incoming, response);
        return reply(503, createApiError("request_body_capacity_unavailable"));
      }
      reply(
        requestFailureStatus(error, response),
        createApiError(
          error instanceof RequestBodyTooLarge
            ? "request_body_too_large"
            : "repository_action_rejected",
        ),
      );
    }
    return;
  }
  if (sharedAccessRoot !== undefined) {
    let dispatched = false;
    try {
      const access = admitted;
      if (!access) throw new Error("workbench_repository_access_unavailable");
      await setTimeout(0);
      if (requestSignal.aborted || response.destroyed) return;
      const verification = getRepository(access.ownerRoot);
      if (verification.status !== "completed" || !access.authorize())
        throw new Error("workbench_repository_access_unavailable");
      if (requestSignal.aborted || response.destroyed) return;
      dispatched = true;
      const result = projectRepositoryActionResult(
        input.request,
        executeRepositoryAction(verification.capability, input.request),
      );
      await setTimeout(0);
      if (requestSignal.aborted || response.destroyed) return;
      if (
        resolveVerifiedRepositoryRoot(verification.capability) !==
          access.ownerRoot ||
        !access.authorize()
      )
        throw new Error("workbench_repository_publication_unavailable");
      replyResult(input.request.operation, result);
    } catch {
      if (!requestSignal.aborted && !response.destroyed) {
        reply(
          dispatched ? 503 : 403,
          createApiError(
            dispatched
              ? "repository_action_outcome_unconfirmed"
              : "repository_action_rejected",
          ),
        );
      }
    }
    return;
  }
  if (presentation.projectSurface === undefined)
    throw new Error("workbench_repository_access_unavailable");
  let dispatched = false;
  try {
    if (input.repositoryId !== localRepositoryId)
      throw new Error("workbench_repository_access_unavailable");
    const { request } = input;
    const target = checkRepositoryActionTarget(capability, request);
    if (target === "unavailable")
      return reply(
        503,
        createApiError("repository_action_outcome_unconfirmed"),
      );
    if (target === "rejected")
      return reply(403, createApiError("repository_action_rejected"));
    if (target === "revision_changed")
      return reply(
        409,
        createApiError("publication_revision_changed", {
          status: "blocked",
          reason: "publication_revision_changed",
          effectIssued: false,
          effectConfirmed: false,
          revisionIdentity: null,
          automaticRetryIssued: false,
          forcePublicationIssued: false,
        }),
      );
    if (requestSignal.aborted || response.destroyed) return;
    dispatched = true;
    const rawResult = executeRepositoryAction(capability, request);
    try {
      presentation.projectSurface = await readProjectViewData(repositoryRoot);
    } catch {
      presentation.projectSurface = withUnknownRepositoryObservation(
        presentation.projectSurface,
      );
    }
    if (requestSignal.aborted || response.destroyed) return;
    const result = projectRepositoryActionResult(request, rawResult);
    replyResult(request.operation, result);
  } catch {
    if (requestSignal.aborted || response.destroyed) return;
    reply(
      dispatched ? 503 : 403,
      createApiError(
        dispatched
          ? "repository_action_outcome_unconfirmed"
          : "repository_action_rejected",
      ),
    );
  }
  return;
}
