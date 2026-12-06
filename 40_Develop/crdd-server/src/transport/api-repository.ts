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
  BrowserPrincipalRejected,
  GitHostLinkRequired,
  resolveSharedDevelopmentAccess,
  type SharedAccessSession,
} from "../service/access.ts";
import { GIT_OBJECT_ID, UUID } from "../service/identity.ts";
import {
  executePublicRepositoryAction,
  projectRepositoryActionResult,
  type RepositoryActionRequest,
  readSharedWorkspacePushAction,
  readWorkspaceCommitAction,
  readWorkspaceIndexAction,
} from "../service/repository.ts";
import { readLocalGitPrincipal } from "../service/repository-scope.ts";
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
  requestFailureStatus,
  resourcePathPattern,
  SharedBodyAdmissionUnavailable,
} from "./api-http.ts";
import { classifyRepositoryActionFailure } from "./api-outcome.ts";
import { repositoryWriteRoutes } from "./operation-catalog.ts";

/** HTTPでのGit操作の選択はメソッドとリソースに固定する。 */
const repositoryWritePaths = repositoryWriteRoutes.map((route) => ({
  ...route,
  pattern: resourcePathPattern(route.path),
}));

function matchRepositoryWrite(method: string, path: string) {
  for (const route of repositoryWritePaths) {
    if (route.method.toUpperCase() !== method) continue;
    const groups = route.pattern.exec(path)?.groups;
    if (groups?.repositoryId)
      return {
        operation: route.operation,
        repositoryId: groups.repositoryId,
        workspaceId: groups.workspaceId,
      };
  }
  return null;
}

/** 共有認可の前段から通すGit書込み経路。 */
export function isRepositoryWritePath(method: string, path: string): boolean {
  return matchRepositoryWrite(method, path) !== null;
}

/** JSON本体からは各リソース固有の値だけを取り、URLの操作・IDを上書きさせない。 */
export function readRepositoryWrite(
  method: string,
  path: string,
  value: unknown,
  shared = false,
): Readonly<{ repositoryId: string; request: RepositoryActionRequest }> {
  const matched = matchRepositoryWrite(method, path);
  if (!matched || !value || typeof value !== "object" || Array.isArray(value))
    throw new Error("repository_action_input_invalid");
  const { operation, repositoryId, workspaceId } = matched;
  const fields: readonly string[] =
    operation === "prepare" || operation === "unprepare"
      ? ["path"]
      : operation === "create_commit"
        ? ["message"]
        : shared
          ? ["revisionIdentity"]
          : [
              "destination",
              "destinationIdentity",
              "branch",
              "revisionIdentity",
              "humanConfirmed",
            ];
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
    const selection = readWorkspaceIndexAction(
      operation,
      workspaceId,
      body.path,
    );
    if (!selection) throw new Error("repository_action_input_invalid");
    request = selection;
  } else if (operation === "create_commit") {
    const commit = readWorkspaceCommitAction(workspaceId, body.message);
    if (!commit) throw new Error("repository_action_input_invalid");
    request = commit;
  } else if (shared) {
    const push = readSharedWorkspacePushAction(
      workspaceId,
      body.revisionIdentity,
    );
    if (!push) throw new Error("repository_action_input_invalid");
    request = push;
  } else {
    const { destination, destinationIdentity, branch, revisionIdentity } = body;
    if (
      typeof workspaceId !== "string" ||
      (workspaceId !== "direct" && !UUID.test(workspaceId)) ||
      typeof revisionIdentity !== "string" ||
      !GIT_OBJECT_ID.test(revisionIdentity) ||
      typeof destinationIdentity !== "string" ||
      !/^[0-9a-f]{64}$/u.test(destinationIdentity) ||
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
      workspaceId,
      destination,
      destinationIdentity,
      branch,
      revisionIdentity,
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
 * @postcondition 処置の結果を返し、後続の表示用読取りの成否と混ぜない。
 * @effect Git処置を既存Version Controlへ一回配送する。概要や作業ツリー資源の読取りは行わない。
 * @failure 共有は配送前400／配送後503、単体は既存400を維持する。
 * @invariant 通信失敗を未処置やrollbackへ変換せず、自動再送しない。
 * @boundary Browser HTTPから既存専門Ownerへの直接接続。
 * @security 現在認可を省略せず、内部例外・資格・Rootを応答へ追加しない。
 * @concurrency 同じ要求の取消と終了待機を維持する。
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
  capability,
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
  capability: Repository;
  reserveSharedBody?: ReserveSharedBody;
}>): Promise<void> {
  const reply = createJsonReply(response, { signal: requestSignal });
  let input: ReturnType<typeof readRepositoryWrite>;
  let admitted: Awaited<ReturnType<typeof resolveSharedDevelopmentAccess>> =
    null;
  let principalId: string | undefined;
  const replyResult = (
    operation: RepositoryActionRequest["operation"],
    result: ChangesResult,
  ) => {
    if (result.status === "completed")
      return reply(operation === "create_commit" ? 201 : 200, result);
    const failure = classifyRepositoryActionFailure(result);
    return reply(
      failure.status,
      createApiError(
        failure.error,
        failure.includeDetails ? result : undefined,
      ),
    );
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
      if (!route) {
        closeRejectedSharedBody(incoming, response);
        return reply(403, createApiError("repository_action_rejected"));
      }
      if (!session) {
        closeRejectedSharedBody(incoming, response);
        return reply(401, createApiError("login_required"));
      }
      principalId = session.principal.userId;
      try {
        admitted = await resolveSharedDevelopmentAccess(
          sharedAccessRoot,
          session,
          route.repositoryId,
          true,
          requestSignal,
          {
            reuseOriginConfiguration: true,
            ...(route.operation === "push_commit" && {
              admitPublication: true,
            }),
            ...(route.operation === "create_commit" && { admitCommit: true }),
          },
        );
      } catch (error) {
        closeRejectedSharedBody(incoming, response);
        if (error instanceof GitHostLinkRequired)
          return reply(403, createApiError(error.reason));
        return error instanceof BrowserPrincipalRejected
          ? reply(403, createApiError("repository_action_rejected"))
          : reply(503, createApiError("workspace_unavailable"));
      }
      if (!admitted?.authorize()) {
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
        sharedAccessRoot !== undefined,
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
        await executePublicRepositoryAction(
          verification.capability,
          input.request,
          () => !requestSignal.aborted && access.authorize(),
          principalId,
          access.publication,
          access.commitIdentity,
        ),
      );
      if (
        result.status === "blocked" &&
        result.reason === "repository_action_not_authorized"
      )
        return replyResult(input.request.operation, result);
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
  let dispatched = false;
  try {
    if (input.repositoryId !== localRepositoryId)
      throw new Error("workbench_repository_access_unavailable");
    const { request } = input;
    if (requestSignal.aborted || response.destroyed) return;
    dispatched = true;
    const rawResult = await executePublicRepositoryAction(
      capability,
      request,
      () => !requestSignal.aborted,
      request.workspaceId !== "direct"
        ? (readLocalGitPrincipal(capability) ?? undefined)
        : undefined,
    );
    if (
      rawResult.status === "blocked" &&
      (rawResult.reason === "coordinator_lease_unavailable" ||
        rawResult.reason === "repository_action_not_authorized")
    )
      return replyResult(request.operation, rawResult);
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
