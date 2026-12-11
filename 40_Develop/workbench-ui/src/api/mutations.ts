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
import { requestWorkbench } from "./connection.ts";
import {
  GIT_OBJECT_ID,
  isWorkWorkspaceId,
  RESOURCE_ID,
  workbenchPath,
  workbenchRequest,
} from "./path.ts";
import type { RecordSubmission } from "./record.ts";
import type { RepositorySubmission } from "./repository.ts";
import { isGitHostLinkRequiredBody } from "./response.ts";

const client = new QueryClient();

/** 子の状態で受け付けられなかった理由。利用者が手元で直せるため個別に案内する。 */
export type WorkspaceChildRefusal = Exclude<
  WorkspacePlacementRefusal,
  "workspace_unavailable"
>;
const workspaceChildRefusals: Readonly<Record<WorkspaceChildRefusal, true>> = {
  workspace_submodule_fetch_required: true,
  workspace_submodule_unexpanded: true,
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
  | { kind: "merge"; workspaceId: string; sourceCommit: string }
>;

/** 作業領域を作成・更新・削除するか、指定コミットをマージする。 */
export async function requestWorkspaceAction(
  repositoryId: string,
  action: WorkspaceAction,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const { kind, workspaceId } = action;
  if (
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
      : kind === "merge"
        ? workbenchRequest(
            [
              "POST",
              "/api/repositories/:repositoryId/workspaces/:workspaceId/merge",
            ],
            { repositoryId, workspaceId },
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
        signal,
        ...(kind === "create" && {
          headers: { "content-type": "application/json" },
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
        ...(kind === "merge" && {
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sourceCommit: action.sourceCommit }),
        }),
        ...(kind === "update" && {
          headers: { "content-type": "application/json" },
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
    } else if (response.status === 200 && kind === "merge") {
      if (
        (value?.status === "merged" ||
          value?.status === "already_integrated") &&
        value.workspaceId === workspaceId &&
        value.sourceCommit === action.sourceCommit &&
        typeof value.head === "string" &&
        GIT_OBJECT_ID.test(value.head) &&
        (value.staleSubmodules === undefined ||
          (value.status === "merged" &&
            Array.isArray(value.staleSubmodules) &&
            value.staleSubmodules.length > 0 &&
            value.staleSubmodules.every(
              (entry: unknown) => typeof entry === "string",
            ))) &&
        Object.keys(value)
          .filter((key) => key !== "staleSubmodules")
          .sort()
          .join(",") === "head,sourceCommit,status,workspaceId"
      )
        return value.status === "merged"
          ? ({
              status: "merged",
              staleSubmodules: (value.staleSubmodules ?? []) as string[],
            } as const)
          : ({ status: "already_integrated" } as const);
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
        kind === "merge" &&
        response.status === 409 &&
        value?.error === "workspace_conflict" &&
        value.details?.status === "blocked" &&
        (value.details.reason === "commit_merge_conflict" ||
          value.details.reason === "commit_merge_in_progress")
      )
        return { status: "merge_in_progress" } as const;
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
  signal: AbortSignal,
  browserSession: boolean,
) {
  const method = change.action === "delete" ? "DELETE" : "PATCH";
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
      signal,
      ...(payload && {
        headers: { "content-type": "application/json" },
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
  signal: AbortSignal,
  browserSession: boolean,
) {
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
      signal,
      ...(action.kind !== "deleteObjective" && {
        headers: { "content-type": "application/json" },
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
  signal: AbortSignal,
) {
  return runMutation(
    request.path,
    {
      method: request.method,
      ...(request.body === undefined
        ? {}
        : {
            headers: { "content-type": "application/json" },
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
  signal: AbortSignal,
  browserSession: boolean,
): Promise<WorkspaceSubmoduleExpansion> {
  if (!RESOURCE_ID.test(repositoryId) || !isWorkWorkspaceId(workspaceId))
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
        headers: { "content-type": "application/json" },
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
    ...(route.method === "DELETE"
      ? {
          headers: {
            accept: "application/json",
            "X-CRDD-Operation-Id": form.get("operationId") ?? "",
            "X-CRDD-Action-Token": form.get("actionToken") ?? "",
          },
        }
      : {
          headers: {
            "Content-Type": "application/json",
            accept: "application/json",
          },
          body: JSON.stringify({
            ...data,
            operationId: form.get("operationId"),
            formToken: form.get("actionToken"),
          }),
        }),
  });
}
