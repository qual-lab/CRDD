/**
 * WorkbenchのGitフォームと結果表示を結び付ける。
 * @packageDocumentation
 * @responsibility 現在画面の明示送信と、同じ要求への非秘密表示値を確定する。
 * @trace ARCH-000009
 * @trace ARCH-000012
 * @boundary 同一Origin HTTPとWorkbenchの表示。Gitの許可・結果の意味判定はServerが所有する。
 */
import type {
  RegisteredWorkspaceTree,
  WorkspaceStagingDiffResponse,
} from "@qual-lab/crdd-server";
import { requestWorkbench } from "./connection.ts";
import {
  GIT_OBJECT_ID,
  RESOURCE_ID,
  workbenchPath,
  workbenchRequest,
} from "./path.ts";
import { readOperationResponse } from "./response.ts";

export function readRepositoryFileSelection(search: string) {
  const parameters = new URLSearchParams(search);
  return {
    directory: parameters.get("treeDirectory") ?? "",
    cursor: parameters.get("treeCursor") ?? "",
    diff: parameters.get("diffPath") ?? "",
  };
}

export function repositoryFilesLocation(
  currentSearch: string,
  directory: string,
  cursor = "",
  diff = "",
) {
  const parameters = new URLSearchParams(currentSearch);
  for (const [name, value] of [
    ["treeDirectory", directory],
    ["treeCursor", cursor],
    ["diffPath", diff],
  ] as const) {
    if (value) parameters.set(name, value);
    else parameters.delete(name);
  }
  const search = parameters.toString();
  return `${search ? `?${search}` : "?"}#repository`;
}

/** ツリー／差分を別々に一度読取り、要求した対象と一致する結果だけを採用する。 */
export type RepositoryPanelFiles =
  | RegisteredWorkspaceTree
  | WorkspaceStagingDiffResponse;

export async function readRepositoryFiles<
  K extends RepositoryPanelFiles["kind"],
>(
  kind: K,
  repositoryId: string,
  target: string,
  cursor: string,
  signal: AbortSignal,
  browserSession: boolean,
): Promise<Extract<RepositoryPanelFiles, { kind: K }>> {
  if (kind === "diff") {
    return (await readWorkspaceStagingDiff(
      repositoryId,
      "direct",
      target,
      signal,
      browserSession,
    )) as Extract<RepositoryPanelFiles, { kind: K }>;
  }
  const path = workbenchPath(
    ["GET", "/api/repositories/:repositoryId/workspaces/:workspaceId/tree"],
    { repositoryId, workspaceId: "direct" },
  );
  const parameters = new URLSearchParams({ directory: target });
  if (cursor) parameters.set("cursor", cursor);
  const reply = await requestWorkbench(
    `${path}?${parameters}`,
    { signal },
    browserSession,
  );
  if (!reply.ok || signal.aborted)
    throw new Error("repository_files_response_invalid");
  const value: unknown = await reply.json();
  if (
    signal.aborted ||
    !isRepositoryFilesRecord(value) ||
    value.workspaceId !== "direct" ||
    value.kind !== "tree" ||
    Object.keys(value).sort().join(",") !== "kind,tree,workspaceId" ||
    !validRepositoryTree(value.tree, target)
  )
    throw new Error("repository_files_response_invalid");
  return value as Extract<RepositoryPanelFiles, { kind: K }>;
}

/** 選択したリポジトリ・作業領域・ファイルのステージ境界を読取る。 */
export async function readWorkspaceStagingDiff(
  repositoryId: string,
  workspaceId: string,
  selectedPath: string,
  signal: AbortSignal,
  browserSession: boolean,
): Promise<WorkspaceStagingDiffResponse> {
  const path = workbenchPath(
    ["GET", "/api/repositories/:repositoryId/workspaces/:workspaceId/diff"],
    { repositoryId, workspaceId },
  );
  const parameters = new URLSearchParams({
    path: selectedPath,
    comparison: "staging",
  });
  const reply = await requestWorkbench(
    `${path}?${parameters}`,
    { signal },
    browserSession,
  );
  if (!reply.ok || signal.aborted)
    throw Error("repository_files_response_invalid");
  const value: unknown = await reply.json();
  if (
    signal.aborted ||
    !validWorkspaceStagingDiff(value, repositoryId, workspaceId, selectedPath)
  )
    throw Error("repository_files_response_invalid");
  return value;
}

function isRepositoryFilesRecord(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validRepositoryTree(value: unknown, directory: string) {
  return (
    isRepositoryFilesRecord(value) &&
    Object.keys(value).sort().join(",") === "directory,entries,nextCursor" &&
    value.directory === directory &&
    (value.nextCursor === null || typeof value.nextCursor === "string") &&
    Array.isArray(value.entries) &&
    value.entries.every(
      (entry: unknown) =>
        isRepositoryFilesRecord(entry) &&
        Object.keys(entry).sort().join(",") ===
          "kind,name,path,prepared,unregistered,working" &&
        typeof entry.name === "string" &&
        entry.name.length !== 0 &&
        !/[\\/]/u.test(entry.name) &&
        entry.path ===
          (directory ? `${directory}/${entry.name}` : entry.name) &&
        (entry.kind === "directory" || entry.kind === "file") &&
        typeof entry.prepared === "boolean" &&
        typeof entry.working === "boolean" &&
        typeof entry.unregistered === "boolean",
    )
  );
}

function validWorkspaceStagingDiff(
  value: unknown,
  repositoryId: string,
  workspaceId: string,
  path: string,
): value is WorkspaceStagingDiffResponse {
  return (
    isRepositoryFilesRecord(value) &&
    Object.keys(value).sort().join(",") ===
      "comparison,head,kind,path,repositoryId,stagedPatch,unstagedPatch,untracked,workspaceId" &&
    value.comparison === "staging" &&
    value.kind === "diff" &&
    value.workspaceId === workspaceId &&
    value.repositoryId === repositoryId &&
    typeof value.head === "string" &&
    GIT_OBJECT_ID.test(value.head) &&
    value.path === path &&
    typeof value.stagedPatch === "string" &&
    typeof value.unstagedPatch === "string" &&
    typeof value.untracked === "boolean"
  );
}

export type RepositoryOperationDisplay = Readonly<{
  status: "completed" | "blocked" | "unknown";
  reason: string;
}>;

/** 一回の送信と、その結果を照合するための画面側の条件。 @trace ARCH-000009 */
export interface RepositorySubmission {
  readonly publicationRevision: string | null;
  readonly completedReason: string;
  readonly completionHasRevision: boolean;
  readonly request: Readonly<{
    path: string;
    method: "POST" | "DELETE";
    body?: string;
    token: string;
  }>;
}

const indexRejections: Readonly<Partial<Record<number, string>>> = {
  400: "repository_action_rejected",
  401: "login_required",
  403: "repository_action_rejected",
  404: "resource_not_found",
  413: "request_body_too_large",
  415: "invalid_content_type",
};
/** 確定した拒否だけを「結果不明」と区別し、本文のない応答から成功を推測しない。 */
export async function readWorkspaceGitResult(
  submission: RepositorySubmission,
  response: Response,
): Promise<RepositoryOperationDisplay> {
  let refusal: RepositoryOperationDisplay | undefined;
  const payload = await readOperationResponse(response, (reason) => {
    if (
      indexRejections[response.status] === reason ||
      (response.status === 403 && reason === "git_host_link_required") ||
      (response.status === 403 &&
        reason === "git_commit_identity_unavailable" &&
        submission.completedReason === "revision_created")
    ) {
      refusal = { status: "blocked", reason };
    }
  });
  return (
    refusal ??
    readRepositoryOperationDisplay(submission, payload, response.status)
  );
}

/** 資格と名義の不足は、Gitの処置が始まっていないことを明示する。 */
export function workspaceGitRejectionMessage(reason: string): string | null {
  if (reason === "git_host_link_required")
    return "このセッションではGitHubが未連携です。Git操作は実行していません。";
  return reason === "git_commit_identity_unavailable"
    ? "連携したGitHubアカウントのコミット名義を確認できなかったため、コミットしていません。"
    : null;
}
/** 選択された作業領域に、ステージ済みの内容のコミットを要求する。 */
export function createWorkspaceCommitSubmission(
  repositoryId: string,
  workspaceId: string,
  message: string,
  token: string,
): RepositorySubmission {
  return {
    publicationRevision: null,
    completedReason: "revision_created",
    completionHasRevision: true,
    request: {
      ...workbenchRequest(
        [
          "POST",
          "/api/repositories/:repositoryId/workspaces/:workspaceId/commits",
        ],
        { repositoryId, workspaceId },
      ),
      body: JSON.stringify({ message }),
      token,
    },
  };
}

/** 選択した作業領域への一件のGitインデックス操作を組み立てる。 */
export function createWorkspaceIndexSubmission(
  operation: "prepare" | "unprepare",
  repositoryId: string,
  workspaceId: string,
  path: string,
  token: string,
): RepositorySubmission {
  const unstage = operation === "unprepare";
  const route = workbenchRequest(
    [
      unstage ? "DELETE" : "POST",
      "/api/repositories/:repositoryId/workspaces/:workspaceId/staging",
    ],
    { repositoryId, workspaceId },
  );
  return {
    publicationRevision: null,
    completedReason: `${operation}_completed`,
    completionHasRevision: false,
    request: {
      ...route,
      ...(unstage
        ? { path: `${route.path}?${new URLSearchParams({ path })}` }
        : { body: JSON.stringify({ path }) }),
      token,
    },
  };
}

/**
 * 現在の画面で生成できる一件の入力だけを送信対象にする。
 * @trace ARCH-000009
 * @security 他の画面の選択値や不用意に混入した欄を送信しない。Gitの入力検査・認可はServerで行う。
 */
export function readRepositorySubmission(
  form: URLSearchParams,
  repositoryId: string,
  actionToken: string,
  shared = false,
): RepositorySubmission {
  const operation = form.get("operation");
  const fields =
    operation === "prepare" || operation === "unprepare"
      ? ["path"]
      : operation === "create_commit"
        ? ["message"]
        : operation === "push_commit"
          ? [
              "destination",
              "destinationIdentity",
              "branch",
              "revisionIdentity",
              ...(shared ? [] : ["humanConfirmed"]),
            ]
          : null;
  if (fields === null) throw new Error("repository_form_selection_invalid");
  const keys = ["operation", "repositoryId", "actionToken", ...fields];
  if (
    [...form.keys()].some((key) => !keys.includes(key)) ||
    keys.some((key) => form.getAll(key).length !== 1) ||
    !RESOURCE_ID.test(repositoryId) ||
    form.get("repositoryId") !== repositoryId ||
    form.get("actionToken") !== actionToken ||
    (operation === "push_commit" &&
      !shared &&
      form.get("humanConfirmed") !== "true")
  )
    throw new Error("repository_form_selection_invalid");
  if (operation === "prepare" || operation === "unprepare")
    return createWorkspaceIndexSubmission(
      operation,
      repositoryId,
      "direct",
      form.get("path") ?? "",
      actionToken,
    );
  if (operation === "create_commit")
    return createWorkspaceCommitSubmission(
      repositoryId,
      "direct",
      form.get("message") ?? "",
      actionToken,
    );
  const revision = form.get("revisionIdentity") ?? "";
  return createWorkspacePushSubmission(
    repositoryId,
    "direct",
    {
      destination: form.get("destination") ?? "",
      destinationIdentity: form.get("destinationIdentity") ?? "",
      branch: form.get("branch") ?? "",
      revisionIdentity: revision,
    },
    actionToken,
    shared,
  );
}

/** 人が確認した同じ作業領域と送信先を送る。送信の再試行は行わない。 */
export function createWorkspacePushSubmission(
  repositoryId: string,
  workspaceId: string,
  target: {
    destination: string;
    destinationIdentity: string;
    branch: string;
    revisionIdentity: string;
  },
  actionToken: string,
  shared = false,
): RepositorySubmission {
  const revision = target.revisionIdentity;
  if (
    !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u.test(revision) ||
    !/^[0-9a-f]{64}$/u.test(target.destinationIdentity)
  )
    throw new Error("repository_form_selection_invalid");
  const route = workbenchRequest(
    ["POST", "/api/repositories/:repositoryId/workspaces/:workspaceId/push"],
    { repositoryId, workspaceId },
  );
  return {
    publicationRevision: revision,
    completedReason: "publication_confirmed",
    completionHasRevision: true,
    request: {
      ...route,
      body: JSON.stringify(
        shared
          ? { revisionIdentity: revision }
          : { ...target, humanConfirmed: true },
      ),
      token: actionToken,
    },
  };
}

/**
 * 同じ送信の応答から、画面で使う状態と固定理由だけを取り出す。
 * @trace ARCH-000009
 * @boundary 公開済みの結果JSONと表示。理由とGitの処置効果の対応はServerが検査する。
 */
export function readRepositoryOperationDisplay(
  submission: RepositorySubmission,
  value: unknown,
  httpStatus?: number,
): RepositoryOperationDisplay {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("repository_outcome_unconfirmed");
  const result = value as Record<string, unknown>;
  const { status, reason, revisionIdentity } = result;
  const unavailablePrepareFilter =
    httpStatus === 503 &&
    submission.completedReason === "prepare_completed" &&
    status === "blocked" &&
    reason === "prepare_external_filter_unavailable" &&
    result.effectIssued === false &&
    revisionIdentity === null;
  if (
    Object.keys(result).sort().join(",") !==
      "automaticRetryIssued,effectConfirmed,effectIssued,forcePublicationIssued,reason,revisionIdentity,status" ||
    (status !== "completed" && status !== "blocked" && status !== "unknown") ||
    typeof reason !== "string" ||
    !/^[a-z][a-z0-9_]*$/u.test(reason) ||
    (httpStatus !== undefined &&
      (status === "completed"
        ? httpStatus !==
          (submission.completedReason === "revision_created" ? 201 : 200)
        : status === "unknown"
          ? httpStatus !== 503
          : !unavailablePrepareFilter &&
            (httpStatus < 400 || httpStatus > 499))) ||
    result.automaticRetryIssued !== false ||
    result.forcePublicationIssued !== false ||
    typeof result.effectIssued !== "boolean" ||
    result.effectConfirmed !== (status === "completed") ||
    ((status === "completed" || status === "unknown") &&
      !result.effectIssued) ||
    (status === "completed" &&
      (reason !== submission.completedReason ||
        (revisionIdentity !== null) !== submission.completionHasRevision)) ||
    (revisionIdentity !== null &&
      (typeof revisionIdentity !== "string" ||
        !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(revisionIdentity))) ||
    (submission.publicationRevision !== null &&
      ((revisionIdentity !== null &&
        revisionIdentity !== submission.publicationRevision) ||
        (status === "completed" && revisionIdentity === null)))
  )
    throw new Error("repository_outcome_unconfirmed");
  return { status, reason };
}
