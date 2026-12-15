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
import { GIT_OBJECT_ID, workbenchPath, workbenchRequest } from "./path.ts";
import { readOperationResponse } from "./response.ts";

/** 選択した作業領域のフォルダ一つ分のファイルツリーを読む。 @trace ARCH-000012 */
export async function readWorkspaceTree(
  repositoryId: string,
  workspaceId: string,
  directory: string,
  cursor: string,
  signal: AbortSignal,
  browserSession: boolean,
): Promise<RegisteredWorkspaceTree> {
  const path = workbenchPath(
    ["GET", "/api/repositories/:repositoryId/workspaces/:workspaceId/tree"],
    { repositoryId, workspaceId },
  );
  const parameters = new URLSearchParams({ directory });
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
    value.workspaceId !== workspaceId ||
    value.kind !== "tree" ||
    Object.keys(value).sort().join(",") !== "kind,tree,workspaceId" ||
    !validRepositoryTree(value.tree, directory)
  )
    throw new Error("repository_files_response_invalid");
  return value as RegisteredWorkspaceTree;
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

/**
 * 宣言から外れた子と、その作業ツリーの残り・手元のコピーの処置（取り込み・プル・コミットの結果）。
 * @trace ARCH-000012
 */
export type RetiredSubmodule = Readonly<{
  name: string;
  path: string;
  result:
    | "removed"
    | "kept_uncommitted"
    | "kept_in_use"
    | "kept_unobservable"
    | "kept_unauthorized"
    | "removal_unconfirmed";
}>;

const retiredResults: ReadonlySet<unknown> = new Set([
  "removed",
  "kept_uncommitted",
  "kept_in_use",
  "kept_unobservable",
  "kept_unauthorized",
  "removal_unconfirmed",
]);

/**
 * 宣言から外れた子の処置を閉じた形で読む。1件以上の配列で、各行がname・path・resultだけを持つ場合に限る。
 * @trace ARCH-000012
 * @returns 読めた行。形が違えばnull（結果を確かめられない）。
 */
export function readRetiredSubmodules(
  value: unknown,
): readonly RetiredSubmodule[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const rows: RetiredSubmodule[] = [];
  for (const row of value as unknown[]) {
    if (typeof row !== "object" || row === null || Array.isArray(row))
      return null;
    const { name, path, result } = row as Record<string, unknown>;
    if (
      Object.keys(row).sort().join(",") !== "name,path,result" ||
      typeof name !== "string" ||
      name === "" ||
      typeof path !== "string" ||
      path === "" ||
      !retiredResults.has(result)
    )
      return null;
    rows.push({ name, path, result: result as RetiredSubmodule["result"] });
  }
  return rows;
}

const retiredReasonLabels: Readonly<
  Record<Exclude<RetiredSubmodule["result"], "removed">, string>
> = {
  kept_uncommitted: "子に未コミットの変更がある",
  kept_in_use: "パスが追跡中か、別の子・別の内容が使っている",
  kept_unobservable: "状態を確かめられない",
  kept_unauthorized: "削除の権限を確認できなかった",
  removal_unconfirmed: "消し始めた後に結果を確かめられない",
};

/**
 * 宣言から外れた子の処置を、「片付けた子」と「残した子と理由」の一文にする。該当がなければ空文字。
 * @trace ARCH-000012
 */
export function retiredSubmoduleMessage(
  rows: readonly RetiredSubmodule[],
): string {
  const removed = rows.filter(({ result }) => result === "removed");
  const kept = rows.filter(({ result }) => result !== "removed");
  return [
    removed.length > 0
      ? `宣言から外れた子の作業ツリーの残りと手元のコピーを片付けました: ${removed.map(({ path }) => path).join(", ")}`
      : "",
    kept.length > 0
      ? `次の子は残しました: ${kept
          .map(
            ({ path, result }) =>
              `${path}（${retiredReasonLabels[result as Exclude<RetiredSubmodule["result"], "removed">]}）`,
          )
          .join(", ")}`
      : "",
  ]
    .filter((line) => line !== "")
    .map((line) => `${line}。`)
    .join("");
}

export type RepositoryOperationDisplay = Readonly<{
  status: "completed" | "blocked" | "unknown";
  reason: string;
  /** コミットで宣言から外れた子の処置。該当がなければない。 */
  retiredSubmodules?: readonly RetiredSubmodule[];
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
  // 単体の送信で、接続先のホストを確認できない・認証できないと分かった（送信していない）。
  if (reason === "remote_host_unverified")
    return "接続先のホストを確認できないため、送信していません。手元の端末で一度そのホストへ接続し、ホストを確認してからやり直してください（例: ssh -T git@github.com）。";
  if (reason === "remote_authentication_failed")
    return "接続先で認証できなかったため、送信していません。SSH鍵をssh-agentに登録しているか、接続先の資格情報を確認してください。";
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
  // コミットの完了だけが、宣言から外れた子の処置（retiredSubmodules）を持ち得る（H8）。
  const retired =
    Object.hasOwn(result, "retiredSubmodules") &&
    status === "completed" &&
    submission.completedReason === "revision_created"
      ? readRetiredSubmodules(result.retiredSubmodules)
      : undefined;
  if (retired === null) throw new Error("repository_outcome_unconfirmed");
  const fields = Object.keys(result).filter(
    (key) => key !== "retiredSubmodules" || retired !== undefined,
  );
  const unavailablePrepareFilter =
    httpStatus === 503 &&
    submission.completedReason === "prepare_completed" &&
    status === "blocked" &&
    reason === "prepare_external_filter_unavailable" &&
    result.effectIssued === false &&
    revisionIdentity === null;
  if (
    fields
      .filter((key) => key !== "retiredSubmodules")
      .sort()
      .join(",") !== "effectIssued,reason,revisionIdentity,status" ||
    fields.length !== Object.keys(result).length ||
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
    typeof result.effectIssued !== "boolean" ||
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
  return retired
    ? { status, reason, retiredSubmodules: retired }
    : { status, reason };
}
