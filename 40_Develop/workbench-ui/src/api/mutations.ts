/**
 * 業務操作の一回送信をTanStack Mutationへ接続する。
 * @packageDocumentation
 * @responsibility 再送・オフライン再開を無効にし、応答は既存の操作別検査へ直接返す。
 * @trace ARCH-000012
 * @boundary 明示Formと既存同Origin通信。
 * @security Form・応答をMutation variables／data／metaへ保存しない。
 */

import type { WorkspacePlacementRefusal } from "@qual-lab/crdd-version-control";
import { QueryClient } from "@tanstack/react-query";
import {
  readWorkbenchConnectionGeneration,
  requestWorkbench,
} from "./connection.ts";
import {
  GIT_OBJECT_ID,
  isWorkWorkspaceId,
  RESOURCE_ID,
  workbenchPath,
  workbenchRequest,
} from "./path.ts";
import type { RecordSubmission } from "./record.ts";
import {
  type RepositorySubmission,
  type RetiredSubmodule,
  readRetiredSubmodules,
} from "./repository.ts";
import {
  isGitHostLinkRequiredBody,
  validateWorkbenchSession,
} from "./response.ts";

const client = new QueryClient();

/** 操作トークンは本文やURLに入れず、送信可能なヘッダーだけを組み立てる。 */
function repositoryActionHeaders(actionToken: string, json: boolean) {
  return /^[A-Za-z0-9_-]{43}$/u.test(actionToken)
    ? {
        "x-crdd-action-token": actionToken,
        ...(json && { "content-type": "application/json" }),
      }
    : null;
}

/** 記録詳細の明示送信だけが、現在のセッションから操作トークンを得る。 */
export async function readRepositoryActionToken(
  repositoryId: string,
  signal: AbortSignal,
): Promise<string | null> {
  if (!RESOURCE_ID.test(repositoryId) || signal.aborted) return null;
  const generation = readWorkbenchConnectionGeneration();
  const response = await requestWorkbench(
    workbenchPath(["GET", "/api/session"]),
    { signal },
    true,
  );
  if (response.status !== 200) return null;
  const session = validateWorkbenchSession(await response.json(), 200);
  if (signal.aborted || readWorkbenchConnectionGeneration() !== generation)
    return null;
  if (session.mode === "single")
    return session.repositoryId === repositoryId ? session.actionToken : null;
  return session.access.authenticated ? session.access.actionToken : null;
}

/** 子の状態で受け付けられなかった理由。利用者が手元で直せるため個別に案内する。 */
export type WorkspaceChildRefusal = Exclude<
  WorkspacePlacementRefusal,
  "workspace_unavailable"
>;
const workspaceChildRefusals: Readonly<Record<WorkspaceChildRefusal, true>> = {
  workspace_submodule_fetch_required: true,
  workspace_submodule_unexpanded: true,
  workspace_submodule_uncommitted: true,
};

/** 409の受付不可のうち、子の状態による理由だけを読む。それ以外はnull。 */
function readWorkspaceChildRefusal(value: unknown) {
  if (
    !value ||
    typeof value !== "object" ||
    !("error" in value) ||
    value.error !== "work_attempt_not_ready" ||
    !("details" in value) ||
    !value.details ||
    typeof value.details !== "object" ||
    !("reason" in value.details) ||
    typeof value.details.reason !== "string" ||
    !Object.hasOwn(workspaceChildRefusals, value.details.reason)
  )
    return null;
  return value.details.reason as WorkspaceChildRefusal;
}

function isTemporaryWorkContention(response: Response, value: unknown) {
  if (
    response.status !== 503 ||
    !/^[1-9][0-9]*$/u.test(response.headers.get("Retry-After") ?? "") ||
    !value ||
    typeof value !== "object" ||
    !("error" in value) ||
    value.error !== "lock_contended" ||
    !("details" in value)
  )
    return false;
  const { details } = value;
  return (
    !!details &&
    typeof details === "object" &&
    "status" in details &&
    details.status === "blocked" &&
    "reason" in details &&
    details.reason === "lock_contended"
  );
}

export type WorkspaceAction = Readonly<
  | {
      kind: "create";
      workspaceId: string;
      name: string;
      baseBranch: string;
      baseCommit: string;
      acceptUncommittedChangesExcluded?: true;
    }
  | { kind: "delete"; workspaceId: string }
  | { kind: "update"; workspaceId: string; name: string }
>;

/** 作業領域を作成・更新・削除する。取り込みは requestWorkspaceGitOperation で送る。 */
export async function requestWorkspaceAction(
  repositoryId: string,
  action: WorkspaceAction,
  actionToken: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const { kind, workspaceId } = action;
  const headers = repositoryActionHeaders(actionToken, kind !== "delete");
  if (
    !headers ||
    !RESOURCE_ID.test(repositoryId) ||
    !isWorkWorkspaceId(workspaceId) ||
    (workspaceId === "direct" && kind !== "update")
  )
    return { status: "rejected" } as const;
  const route =
    kind === "create"
      ? workbenchRequest(
          ["POST", "/api/repositories/:repositoryId/workspaces"],
          { repositoryId },
        )
      : kind === "update"
        ? workbenchRequest(
            [
              "PATCH",
              "/api/repositories/:repositoryId/workspaces/:workspaceId",
            ],
            { repositoryId, workspaceId },
          )
        : workbenchRequest(
            [
              "DELETE",
              "/api/repositories/:repositoryId/workspaces/:workspaceId",
            ],
            { repositoryId, workspaceId },
          );
  try {
    const response = await runMutation(
      route.path,
      {
        method: route.method,
        headers,
        signal,
        ...(kind === "create" && {
          body: JSON.stringify({
            workspaceId,
            name: action.name,
            baseBranch: action.baseBranch,
            baseCommit: action.baseCommit,
            ...(action.acceptUncommittedChangesExcluded && {
              acceptUncommittedChangesExcluded: true,
            }),
          }),
        }),
        ...(kind === "update" && {
          body: JSON.stringify({ name: action.name }),
        }),
      },
      browserSession,
    );
    const value = await response.json().catch(() => null);
    if (signal.aborted) return { status: "unknown" } as const;
    if (isGitHostLinkRequiredBody(response.status, value))
      return { status: "git_host_link_required" } as const;
    if (isTemporaryWorkContention(response, value))
      return { status: "busy" } as const;
    if (response.status === 200 && kind === "update") {
      if (
        value?.status === "renamed" &&
        value.workspace?.workspaceId === workspaceId &&
        value.workspace.name === action.name &&
        Object.keys(value).sort().join(",") === "status,workspace" &&
        Object.keys(value.workspace).sort().join(",") === "name,workspaceId"
      )
        return { status: "renamed" } as const;
    } else if (response.status === (kind === "create" ? 201 : 200)) {
      const status = kind === "create" ? "created" : "discarded";
      if (
        value?.status === status &&
        value.workspaceId === workspaceId &&
        Object.keys(value).sort().join(",") === "status,workspaceId"
      )
        return { status };
    }
    if (response.status >= 400 && response.status < 500) {
      if (
        kind === "delete" &&
        response.status === 404 &&
        value?.error === "resource_not_found"
      )
        return { status: "delete_target_missing" } as const;
      if (
        kind === "create" &&
        !action.acceptUncommittedChangesExcluded &&
        response.status === 409 &&
        value?.error === "workspace_conflict" &&
        value.details?.status === "blocked" &&
        value.details?.reason === "workspace_creation_confirmation_required"
      )
        return { status: "confirm_exclusion" } as const;
      return { status: "rejected" } as const;
    }
  } catch {
    // 通信が途切れても、書込みがなかったとは判定しない。
  }
  return { status: "unknown" } as const;
}

export type WorkExecutionAction =
  | Readonly<{ kind: "start"; objectiveId: string; workspaceId: string }>
  | Readonly<{ kind: "pause" | "resume" | "end"; objectiveId: string }>
  | Readonly<{ kind: "deleteObjective"; objectiveId: string }>
  | Readonly<{ kind: "startTask"; taskId: string; workspaceId: string }>
  | Readonly<{
      kind: "cancel";
      taskId: string;
      attemptId: string;
    }>;

export type WorkDefinitionChange =
  | Readonly<{ action: "rename"; title: string }>
  | Readonly<{
      action: "update";
      definition: Readonly<{
        instruction?: string;
        purpose?: string;
        acceptanceCriteria?: readonly string[];
        allowedPaths?: readonly string[];
        readPaths?: readonly string[];
        milestoneId?: string | null;
      }>;
    }>
  | Readonly<{ action: "delete" }>;

/** 同じ更新入口に、表示名か定義本文の一方だけを送る。 */
export async function requestWorkDefinitionChange(
  repositoryId: string,
  kind: "task" | "objective",
  id: string,
  change: WorkDefinitionChange,
  actionToken: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const method = change.action === "delete" ? "DELETE" : "PATCH";
  const headers = repositoryActionHeaders(actionToken, method === "PATCH");
  if (!headers) return "rejected";
  const route =
    kind === "task"
      ? workbenchRequest(
          [method, "/api/repositories/:repositoryId/tasks/:taskId"],
          { repositoryId, taskId: id },
        )
      : workbenchRequest(
          [method, "/api/repositories/:repositoryId/objectives/:objectiveId"],
          { repositoryId, objectiveId: id },
        );
  const payload =
    change.action === "rename"
      ? { title: change.title }
      : change.action === "update"
        ? { definition: change.definition }
        : null;
  const response = await runMutation(
    route.path,
    {
      method: route.method,
      headers,
      signal,
      ...(payload && {
        body: JSON.stringify(payload),
      }),
    },
    browserSession,
  );
  if (response.status >= 400 && response.status < 500) return "rejected";
  const value: unknown = await response.json().catch(() => null);
  if (signal.aborted) return "unknown";
  if (isTemporaryWorkContention(response, value)) return "busy";
  if (
    response.status !== 200 ||
    !value ||
    typeof value !== "object" ||
    Object.keys(value).join(",") !== "id" ||
    !("id" in value) ||
    value.id !== id
  )
    return "unknown";
  return change.action === "delete" ? "deleted" : "saved";
}

/** 選択済みのObjective又はTask試行へ明示操作を一度だけ送る。 @trace ARCH-000012 */
export async function requestWorkExecutionAction(
  repositoryId: string,
  action: WorkExecutionAction,
  actionToken: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const headers = repositoryActionHeaders(
    actionToken,
    action.kind !== "deleteObjective",
  );
  if (!headers) return "rejected" as const;
  if (
    !RESOURCE_ID.test(repositoryId) ||
    ("objectiveId" in action
      ? !RESOURCE_ID.test(action.objectiveId)
      : !RESOURCE_ID.test(action.taskId) ||
        ("attemptId" in action && !RESOURCE_ID.test(action.attemptId))) ||
    ("workspaceId" in action && !isWorkWorkspaceId(action.workspaceId))
  )
    throw new Error("workbench_work_action_invalid");
  const route =
    "objectiveId" in action
      ? workbenchRequest(
          action.kind === "deleteObjective"
            ? [
                "DELETE",
                "/api/repositories/:repositoryId/objectives/:objectiveId",
              ]
            : action.kind === "start"
              ? [
                  "POST",
                  "/api/repositories/:repositoryId/objectives/:objectiveId/start",
                ]
              : action.kind === "pause"
                ? [
                    "POST",
                    "/api/repositories/:repositoryId/objectives/:objectiveId/pause",
                  ]
                : action.kind === "end"
                  ? [
                      "POST",
                      "/api/repositories/:repositoryId/objectives/:objectiveId/end",
                    ]
                  : [
                      "POST",
                      "/api/repositories/:repositoryId/objectives/:objectiveId/resume",
                    ],
          { repositoryId, objectiveId: action.objectiveId },
        )
      : action.kind === "startTask"
        ? workbenchRequest(
            ["POST", "/api/repositories/:repositoryId/tasks/:taskId/attempts"],
            { repositoryId, taskId: action.taskId },
          )
        : workbenchRequest(
            [
              "POST",
              "/api/repositories/:repositoryId/tasks/:taskId/attempts/:attemptId/cancel",
            ],
            {
              repositoryId,
              taskId: action.taskId,
              attemptId: action.attemptId,
            },
          );
  const response = await runMutation(
    route.path,
    {
      method: route.method,
      headers,
      signal,
      ...(action.kind !== "deleteObjective" && {
        body: JSON.stringify(
          "workspaceId" in action ? { workspaceId: action.workspaceId } : {},
        ),
      }),
    },
    browserSession,
  );
  if (response.status === 409) {
    const value: unknown = await response.json().catch(() => null);
    return signal.aborted
      ? ("unknown" as const)
      : (readWorkspaceChildRefusal(value) ?? ("rejected" as const));
  }
  if (response.status >= 400 && response.status < 500)
    return "rejected" as const;
  if (response.status === 503) {
    const value: unknown = await response.json().catch(() => null);
    return !signal.aborted && isTemporaryWorkContention(response, value)
      ? ("busy" as const)
      : ("unknown" as const);
  }
  const deletion = action.kind === "deleteObjective";
  const wanted =
    action.kind === "pause" || action.kind === "end" || deletion ? 200 : 202;
  const cancelled = action.kind === "cancel" && response.status === 200;
  if (response.status !== wanted && !cancelled) return "unknown" as const;
  const value: unknown = await response.json();
  if (
    signal.aborted ||
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  )
    return "unknown" as const;
  const result = value as Record<string, unknown>;
  const keys = Object.keys(result).sort().join(",");
  if (deletion)
    return keys === "id" && result.id === action.objectiveId
      ? "deleted"
      : "unknown";
  if (action.kind === "pause")
    return keys === "state,status" &&
      result.status === "saved" &&
      result.state === "paused"
      ? "paused"
      : "unknown";
  if (action.kind === "end")
    return keys === "state,status" &&
      result.status === "saved" &&
      result.state === "ended"
      ? "ended"
      : "unknown";
  if (action.kind === "resume") {
    const location = workbenchPath(
      [
        "GET",
        "/api/repositories/:repositoryId/objectives/:objectiveId/progress",
      ],
      { repositoryId, objectiveId: action.objectiveId },
    );
    return keys === "status" &&
      result.status === "continuation_accepted" &&
      response.headers.get("location") === location
      ? "accepted"
      : "unknown";
  }
  const { taskId, attemptId } = result;
  if (
    keys !== "attemptId,status,taskId" ||
    typeof taskId !== "string" ||
    !RESOURCE_ID.test(taskId) ||
    typeof attemptId !== "string" ||
    !RESOURCE_ID.test(attemptId) ||
    ("taskId" in action && taskId !== action.taskId) ||
    (action.kind === "cancel"
      ? result.status !==
          (cancelled ? "cancelled" : "cancellation_requested") ||
        attemptId !== action.attemptId
      : result.status !== "queued")
  )
    return "unknown";
  if (cancelled) return "cancelled" as const;
  const location = workbenchPath(
    [
      "GET",
      "/api/repositories/:repositoryId/tasks/:taskId/attempts/:attemptId",
    ],
    { repositoryId, taskId, attemptId },
  );
  if (response.headers.get("location") !== location) return "unknown" as const;
  return action.kind === "cancel" ? "cancellation_requested" : "accepted";
}

/** 画面で検査したGit操作を、一度だけ対応するリソースへ送る。 */
export function requestRepositoryMutation(
  { path, method, body, token }: RepositorySubmission["request"],
  signal: AbortSignal,
  browserSession: boolean,
): Promise<Response> {
  return runMutation(
    path,
    {
      method,
      ...(body === undefined ? {} : { body }),
      signal,
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        "x-crdd-action-token": token,
      },
    },
    browserSession,
  );
}

/** 選定設定を、検査済みの対象と期待値に対して一回だけ書き込む。 */
export function requestAiSelectionSave(
  repositoryId: string,
  actionToken: string,
  input: Readonly<{ configText: string }>,
  signal: AbortSignal,
  browserSession: boolean,
) {
  if (!RESOURCE_ID.test(repositoryId))
    throw new Error("workbench_mutation_rejected");
  const route = workbenchRequest(
    ["PUT", "/api/repositories/:repositoryId/ai-selection"],
    { repositoryId },
  );
  return runMutation(
    route.path,
    {
      method: route.method,
      headers: {
        "content-type": "application/json",
        "x-crdd-action-token": actionToken,
      },
      // 入力したJSONを再生成せず、重複キーもServerの閉入力検査へ渡す。
      body: `{"config":${input.configText}}`,
      signal,
    },
    browserSession,
  );
}

/** 検査したTopic／Meetingの一件をリソース別HTTPへ送る。 @trace ARCH-000012 */
export function requestRecordMutation(
  request: RecordSubmission,
  actionToken: string,
  signal: AbortSignal,
) {
  const headers = repositoryActionHeaders(
    actionToken,
    request.body !== undefined,
  );
  if (!headers) throw new Error("workbench_action_token_unavailable");
  return runMutation(
    request.path,
    {
      method: request.method,
      headers,
      ...(request.body === undefined
        ? {}
        : {
            body: JSON.stringify(request.body),
          }),
      signal,
    },
    true,
  );
}

/** 子（サブモジュール）を記録された版へ展開した結果。 */
export type WorkspaceSubmoduleExpansion =
  | "expanded"
  | "fetch_required"
  | "changed"
  | "missing"
  | "busy"
  | "git_host_link_required"
  | "rejected"
  | "unknown";

/** 選択した作業領域の子を一件だけ、手元のコピーから展開する。 @trace ARCH-000012 */
export async function requestWorkspaceSubmoduleExpand(
  repositoryId: string,
  workspaceId: string,
  path: string,
  actionToken: string,
  signal: AbortSignal,
  browserSession: boolean,
): Promise<WorkspaceSubmoduleExpansion> {
  const headers = repositoryActionHeaders(actionToken, true);
  if (
    !headers ||
    !RESOURCE_ID.test(repositoryId) ||
    !isWorkWorkspaceId(workspaceId)
  )
    return "rejected";
  const route = workbenchRequest(
    [
      "POST",
      "/api/repositories/:repositoryId/workspaces/:workspaceId/submodules/expand",
    ],
    { repositoryId, workspaceId },
  );
  try {
    const response = await runMutation(
      route.path,
      {
        method: route.method,
        signal,
        headers,
        body: JSON.stringify({ path }),
      },
      browserSession,
    );
    const value = await response.json().catch(() => null);
    if (signal.aborted) return "unknown";
    if (isGitHostLinkRequiredBody(response.status, value))
      return "git_host_link_required";
    if (isTemporaryWorkContention(response, value)) return "busy";
    if (
      response.status === 200 &&
      value?.status === "completed" &&
      value.path === path &&
      Object.keys(value).sort().join(",") === "path,status"
    )
      return "expanded";
    if (response.status === 404) return "missing";
    if (response.status === 409) {
      const reason = value?.details?.reason;
      return reason === "workspace_submodule_fetch_required"
        ? "fetch_required"
        : reason === "workspace_submodule_changed"
          ? "changed"
          : reason === "workspace_busy"
            ? "busy"
            : "rejected";
    }
    if (response.status >= 400 && response.status < 500) return "rejected";
  } catch {
    // 結果は不明として返し、自動で再送しない。
  }
  return "unknown";
}

/**
 * 作業領域どうしの取り込み、上流の取得・プル、子（サブモジュール）の追加・切替え・外し・取得。
 * workspaceIdはパスの作業領域（取り込み先・操作の対象）。
 * @trace ARCH-000012
 */
export type WorkspaceGitOperation = Readonly<
  | {
      kind: "merge";
      workspaceId: string;
      sourceWorkspaceId: string;
      sourceCommit: string;
    }
  | { kind: "fetch"; workspaceId: string }
  | { kind: "pull"; workspaceId: string; revisionIdentity: string }
  | {
      kind: "addSubmodule";
      workspaceId: string;
      path: string;
      url: string;
      revision: string;
      name?: string;
    }
  | {
      kind: "updateSubmodule";
      workspaceId: string;
      path: string;
      revision: string;
    }
  | { kind: "removeSubmodule"; workspaceId: string; path: string }
  | { kind: "fetchSubmodule"; workspaceId: string; path: string }
>;

/**
 * Serverが既知として返す拒否の理由と、その時のHTTPの状態・エラーコード（閉じた集合）。
 * ここにない組合せは既知の拒否として扱わない。Serverの明示表との一致は試験で確かめる（F7）。
 * @trace ARCH-000012
 */
export const workspaceGitBlockedReasons = {
  commit_merge_input_invalid: [400, "invalid_request"],
  retrieval_input_invalid: [400, "invalid_request"],
  workspace_submodule_invalid_input: [400, "invalid_request"],
  retrieval_not_authorized: [403, "retrieval_not_authorized"],
  workspace_submodule_not_found: [404, "resource_not_found"],
  commit_merge_source_changed: [409, "workspace_conflict"],
  commit_merge_target_changed: [409, "workspace_conflict"],
  commit_merge_in_progress: [409, "workspace_conflict"],
  commit_merge_conflict: [409, "workspace_conflict"],
  commit_merge_driver_unsupported: [409, "workspace_conflict"],
  commit_merge_worktree_changes: [409, "workspace_conflict"],
  retrieval_upstream_not_configured: [409, "workspace_conflict"],
  workspace_submodule_conflict: [409, "workspace_conflict"],
  workspace_submodule_changed: [409, "workspace_conflict"],
  workspace_submodule_declaration_unsupported: [409, "workspace_conflict"],
  retrieval_url_unsupported: [422, "repository_action_rejected"],
  retrieval_revision_unavailable: [422, "repository_action_rejected"],
  retrieval_rejected: [422, "repository_action_rejected"],
  remote_host_unverified: [422, "remote_host_unverified"],
  remote_authentication_failed: [422, "remote_authentication_failed"],
  workspace_submodule_unconfirmed: [503, "workspace_submodule_unconfirmed"],
} as const satisfies Readonly<Record<string, readonly [number, string]>>;

/** 本文に理由を持たない既知の拒否。 */
type WorkspaceGitBareReason = "git_commit_identity_unavailable";

/** 利用者に理由ごとの対処を示す拒否。 @trace ARCH-000012 */
export type WorkspaceGitBlockedReason =
  | keyof typeof workspaceGitBlockedReasons
  | WorkspaceGitBareReason;

/** 衝突した既存の子（残骸を含む）。pathは宣言・記録にない手元のコピーだけの場合null。 @trace ARCH-000012 */
export type WorkspaceSubmoduleConflict = Readonly<{
  name: string;
  path: string | null;
}>;

/** 操作の結果。成功は操作ごとの閉じた形だけを受け付ける。 @trace ARCH-000012 */
export type WorkspaceGitOperationResult = Readonly<
  | {
      status: "merged";
      head: string;
      staleSubmodules: readonly string[];
      retiredSubmodules: readonly RetiredSubmodule[];
    }
  | { status: "already_integrated"; head: string }
  | { status: "fetched"; branch: string; revision: string }
  | { status: "completed"; head: string | null }
  | {
      status: "blocked";
      reason: WorkspaceGitBlockedReason;
      conflict?: WorkspaceSubmoduleConflict;
    }
  | {
      status:
        | "git_host_link_required"
        | "busy"
        | "missing"
        | "rejected"
        | "unavailable"
        | "unknown";
    }
>;

/** 衝突した既存の子を閉じた形で読む。合わなければnull。 */
function readSubmoduleConflict(
  value: unknown,
): WorkspaceSubmoduleConflict | null {
  return isRecord(value) &&
    sameKeys(value, ["name", "path"]) &&
    typeof value.name === "string" &&
    value.name !== "" &&
    (value.path === null ||
      (typeof value.path === "string" && value.path !== ""))
    ? { name: value.name, path: value.path }
    : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sameKeys(value: Record<string, unknown>, keys: readonly string[]) {
  return Object.keys(value).sort().join(",") === [...keys].sort().join(",");
}

/** 完了の応答を、送った要求と照合して読む。合わなければnull。 */
function readWorkspaceGitCompletion(
  operation: WorkspaceGitOperation,
  value: Record<string, unknown>,
): WorkspaceGitOperationResult | null {
  if (value.workspaceId !== operation.workspaceId) return null;
  switch (operation.kind) {
    case "merge":
    case "pull": {
      const source =
        operation.kind === "merge" ? ["sourceCommit", "sourceWorkspaceId"] : [];
      const stale = value.staleSubmodules;
      const staleValid =
        stale === undefined ||
        (value.status === "merged" &&
          Array.isArray(stale) &&
          stale.length > 0 &&
          stale.every((entry) => typeof entry === "string" && entry !== ""));
      // 宣言から外れた子の処置は、取り込み・プルが完了した場合だけ閉じた形で受け付ける（H1）。
      const retiredValue = value.retiredSubmodules;
      const retired =
        retiredValue === undefined ? [] : readRetiredSubmodules(retiredValue);
      if (
        (value.status !== "merged" && value.status !== "already_integrated") ||
        typeof value.head !== "string" ||
        !GIT_OBJECT_ID.test(value.head) ||
        !staleValid ||
        retired === null ||
        (retiredValue !== undefined && value.status !== "merged") ||
        !sameKeys(value, [
          "head",
          "status",
          "workspaceId",
          ...source,
          ...(stale === undefined ? [] : ["staleSubmodules"]),
          ...(retiredValue === undefined ? [] : ["retiredSubmodules"]),
        ]) ||
        (operation.kind === "merge" &&
          (value.sourceWorkspaceId !== operation.sourceWorkspaceId ||
            value.sourceCommit !== operation.sourceCommit))
      )
        return null;
      return value.status === "merged"
        ? {
            status: "merged",
            head: value.head,
            staleSubmodules: (stale ?? []) as string[],
            retiredSubmodules: retired,
          }
        : { status: "already_integrated", head: value.head };
    }
    case "fetch":
      return value.status === "fetched" &&
        sameKeys(value, ["branch", "revision", "status", "workspaceId"]) &&
        typeof value.branch === "string" &&
        value.branch !== "" &&
        typeof value.revision === "string" &&
        GIT_OBJECT_ID.test(value.revision)
        ? { status: "fetched", branch: value.branch, revision: value.revision }
        : null;
    default:
      return value.status === "completed" &&
        sameKeys(value, ["head", "path", "status", "workspaceId"]) &&
        value.path === operation.path &&
        ((operation.kind === "removeSubmodule" && value.head === null) ||
          (typeof value.head === "string" && GIT_OBJECT_ID.test(value.head)))
        ? { status: "completed", head: value.head as string | null }
        : null;
  }
}

/** 拒否の応答を閉じた表で読む。表にない組合せは拒否（4xx）か結果不明（それ以外）。 */
function readWorkspaceGitFailure(
  response: Response,
  value: unknown,
): WorkspaceGitOperationResult {
  const status = response.status;
  if (isGitHostLinkRequiredBody(status, value))
    return { status: "git_host_link_required" };
  if (isTemporaryWorkContention(response, value)) return { status: "busy" };
  if (isRecord(value) && typeof value.error === "string") {
    const { error, details } = value;
    if (!("details" in value)) {
      if (status === 403 && error === "git_commit_identity_unavailable")
        return { status: "blocked", reason: error };
      if (status === 404 && error === "resource_not_found")
        return { status: "missing" };
      if (
        status === 503 &&
        error === "workspace_unavailable" &&
        sameKeys(value, ["error"])
      )
        return { status: "unavailable" };
    } else if (
      isRecord(details) &&
      sameKeys(value, ["details", "error"]) &&
      typeof details.reason === "string" &&
      (sameKeys(details, ["reason", "status"]) ||
        (details.reason === "workspace_submodule_conflict" &&
          sameKeys(details, ["details", "reason", "status"]) &&
          readSubmoduleConflict(details.details) !== null))
    ) {
      const reason = details.reason;
      const conflict =
        "details" in details ? readSubmoduleConflict(details.details) : null;
      if (
        details.status === "blocked" &&
        status === 409 &&
        error === "workspace_conflict" &&
        reason === "workspace_busy"
      )
        return { status: "busy" };
      if (
        details.status === "blocked" &&
        Object.hasOwn(workspaceGitBlockedReasons, reason)
      ) {
        const [expectedStatus, expectedError] =
          workspaceGitBlockedReasons[
            reason as keyof typeof workspaceGitBlockedReasons
          ];
        if (status === expectedStatus && error === expectedError)
          return {
            status: "blocked",
            reason: reason as keyof typeof workspaceGitBlockedReasons,
            ...(conflict && { conflict }),
          };
      }
      if (
        status === 503 &&
        error === "workspace_unavailable" &&
        details.status === "blocked"
      )
        return { status: "unavailable" };
    }
  }
  return status >= 400 && status < 500
    ? { status: "rejected" }
    : { status: "unknown" };
}

/**
 * 作業領域のGit操作を一度だけ送り、応答を閉じた形で読む。自動で再送しない。
 * @trace ARCH-000012
 * @effect 取り込み・プルは取り込み先の作業ツリーとHEADを、取得は上流の追跡参照を、子の操作は子と`.gitmodules`を変え得る。ステージ・コミットはしない。
 */
export async function requestWorkspaceGitOperation(
  repositoryId: string,
  operation: WorkspaceGitOperation,
  actionToken: string,
  signal: AbortSignal,
  browserSession: boolean,
): Promise<WorkspaceGitOperationResult> {
  const { workspaceId } = operation;
  if (
    !RESOURCE_ID.test(repositoryId) ||
    !isWorkWorkspaceId(workspaceId) ||
    (operation.kind === "merge" &&
      (!isWorkWorkspaceId(operation.sourceWorkspaceId) ||
        operation.sourceWorkspaceId === workspaceId ||
        !GIT_OBJECT_ID.test(operation.sourceCommit))) ||
    (operation.kind === "pull" &&
      !GIT_OBJECT_ID.test(operation.revisionIdentity))
  )
    return { status: "rejected" };
  const ids = { repositoryId, workspaceId };
  const submodules =
    "/api/repositories/:repositoryId/workspaces/:workspaceId/submodules";
  const route =
    operation.kind === "merge"
      ? workbenchRequest(
          [
            "POST",
            "/api/repositories/:repositoryId/workspaces/:workspaceId/merge",
          ],
          ids,
        )
      : operation.kind === "fetch"
        ? workbenchRequest(
            [
              "POST",
              "/api/repositories/:repositoryId/workspaces/:workspaceId/fetch",
            ],
            ids,
          )
        : operation.kind === "pull"
          ? workbenchRequest(
              [
                "POST",
                "/api/repositories/:repositoryId/workspaces/:workspaceId/pull",
              ],
              ids,
            )
          : operation.kind === "addSubmodule"
            ? workbenchRequest(["POST", submodules], ids)
            : operation.kind === "updateSubmodule"
              ? workbenchRequest(["PATCH", submodules], ids)
              : operation.kind === "fetchSubmodule"
                ? workbenchRequest(
                    [
                      "POST",
                      "/api/repositories/:repositoryId/workspaces/:workspaceId/submodules/fetch",
                    ],
                    ids,
                  )
                : workbenchRequest(["DELETE", submodules], ids);
  const body =
    operation.kind === "merge"
      ? {
          sourceWorkspaceId: operation.sourceWorkspaceId,
          sourceCommit: operation.sourceCommit,
        }
      : operation.kind === "fetch"
        ? {}
        : operation.kind === "pull"
          ? { revisionIdentity: operation.revisionIdentity }
          : operation.kind === "addSubmodule"
            ? {
                path: operation.path,
                url: operation.url,
                revision: operation.revision,
                ...(operation.name !== undefined && { name: operation.name }),
              }
            : operation.kind === "updateSubmodule"
              ? { revision: operation.revision }
              : operation.kind === "removeSubmodule"
                ? undefined
                : { path: operation.path };
  const url =
    operation.kind === "updateSubmodule" || operation.kind === "removeSubmodule"
      ? `${route.path}?${new URLSearchParams({ path: operation.path })}`
      : route.path;
  try {
    const response = await runMutation(
      url,
      {
        method: route.method,
        signal,
        headers: {
          ...(body !== undefined && { "content-type": "application/json" }),
          "x-crdd-action-token": actionToken,
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      },
      browserSession,
    );
    const value: unknown = await response.json().catch(() => null);
    if (signal.aborted) return { status: "unknown" };
    if (response.status === 200)
      return (
        (isRecord(value) && readWorkspaceGitCompletion(operation, value)) || {
          status: "unknown",
        }
      );
    return readWorkspaceGitFailure(response, value);
  } catch {
    // 通信が途切れても、書込みがなかったとは判定しない。
  }
  return { status: "unknown" };
}

async function runMutation(
  input: string,
  options: RequestInit,
  allowBrowserSession = false,
) {
  let response: Response | undefined;
  const mutation = client.getMutationCache().build(client, {
    retry: false,
    gcTime: 0,
    networkMode: "always",
    mutationFn: async () => {
      try {
        response = await requestWorkbench(input, options, allowBrowserSession);
      } catch {
        throw new Error("workbench_mutation_unavailable");
      }
    },
  });
  try {
    await mutation.execute(undefined);
    if (response === undefined)
      throw new Error("workbench_mutation_unavailable");
    return response;
  } finally {
    client.getMutationCache().remove(mutation);
  }
}
/** 現在の管理セッションと非秘密入力だけを操作別HTTPへ送る。 */
export function requestSessionManagementChange(
  form: URLSearchParams,
  envelope: Readonly<{ operationId: string; formToken: string }>,
  signal: AbortSignal,
) {
  const userId = form.get("userId") ?? "";
  const repositoryId = form.get("repositoryId") ?? "";
  const operation = form.get("operation");
  let route: { method: "PATCH" | "PUT" | "DELETE"; path: string };
  let data: Record<string, unknown> = {};
  switch (operation) {
    case "updateUserName":
      route = workbenchRequest(["PATCH", "/api/users/:userId"], { userId });
      data = { username: form.get("username") };
      break;
    case "updateUserRole":
      route = workbenchRequest(["PUT", "/api/users/:userId/role"], { userId });
      data = {
        currentRole: form.get("currentRole"),
        nextRole: form.get("nextRole"),
      };
      break;
    case "unregisterRepository":
      route = workbenchRequest(["DELETE", "/api/repositories/:repositoryId"], {
        repositoryId,
      });
      break;
    default:
      throw new Error("management_unavailable");
  }
  return fetch(route.path, {
    method: route.method,
    signal,
    cache: "no-store",
    redirect: "error",
    credentials: "same-origin",
    headers: {
      accept: "application/json",
      "X-CRDD-Operation-Id": envelope.operationId,
      "X-CRDD-Form-Token": envelope.formToken,
      ...(route.method === "DELETE"
        ? {}
        : { "Content-Type": "application/json" }),
    },
    ...(route.method === "DELETE" ? {} : { body: JSON.stringify(data) }),
  });
}
