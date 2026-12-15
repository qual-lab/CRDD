/**
 * Workbench表示を再取得する選択URLの構成。
 * @packageDocumentation
 * @responsibility 選択URLの構成と一回の表示取得・応答相関を維持する。
 * @trace ARCH-000012
 * @boundary Workbenchの非秘密表示契約とBrowser／Serverの境界。
 * @effect 同Origin表示APIの一回読取りと非秘密Modelの検査。
 * @security 資格・認可Authorityを新設せず、既存の秘密非搬送と受理条件を維持する。
 */

import type { TopicMeetingListQuery } from "@qual-lab/crdd-document-model";
import { recordIdPatterns } from "@qual-lab/crdd-document-model/record-identity";
import type {
  RegisteredWorkspaceChanges,
  RegisteredWorkspaceDiff,
} from "@qual-lab/crdd-server";
import { requestAiSelection } from "./ai-selection.ts";
import { requestWorkbench } from "./connection.ts";
import { GIT_OBJECT_ID, workbenchPath } from "./path.ts";
import { readWorkbenchQuery } from "./queries.ts";
import {
  type MainViewResponse,
  type ViewResponse,
  isFederatedProject,
  isGitHostLinkRequired,
  validateArtifactResource,
  validateCurrentMilestone,
  validateAiHistoryPage,
  validateMilestoneIds,
  validateOwnerArtifactCatalog,
  validateProjectPage,
  validateRecordPage,
  validateRecordResource,
  validateRegisteredWorkspaceChanges,
  validateRegisteredWorkspaceDiff,
  validateViewResponse,
  validateWorkDefinitionDetail,
  validateWorkbenchSession,
  validateWorkHistoryPage,
  validateWorkObjectivePage,
  validateWorkObjectiveProgress,
  validateWorkspaceGitStatus,
  validateWorkTaskAttempt,
  validateWorkTaskPage,
  validateWorkWorkspacePage,
} from "./response.ts";

/**
 * 現在の画面URLから検索欄・継続導線の表示値を組み立てる。
 * @trace ARCH-000012
 * @boundary URLの表示値。実際のPortfolio検索とCursorの検証はServerが所有する。
 */
export function readWorkbenchDisplayQuery(search: string) {
  const query = new URLSearchParams(search);
  return {
    document: query.get("documentQuery") ?? "",
    activityCursor: query.get("activityCursor") ?? "",
    workHistoryCursor: query.get("workHistoryCursor") ?? "",
    portfolio: {
      query: query.get("portfolioQuery") ?? "",
      state: query.get("portfolioState") ?? "",
      cursor: query.get("portfolioCursor") ?? "",
    },
  };
}

/**
 * 現在画面と同じ選択条件のRead Model URLを作る。
 * @responsibility 管理・内容操作後の再取得で選択Repositoryを失わない。
 * @trace ARCH-000012
 * @input 現在URLとModelの選択Repository ID。
 * @returns 同Origin専用APIの相対URL。
 * @precondition Callerは現在画面のModelを所有する。
 * @postcondition route・queryを維持し、選択差を拒否する。
 * @effect N/A: URL構成のみ。
 * @failure URL選択とModelが不一致なら固定例外。
 * @invariant URLのIDを認可証明にしない。
 * @boundary 現在LocationとRead Model要求。
 * @security Origin・秘密値を返却URLへ追加しない。
 * @concurrency Callerは待機後にも同じ対象を確認する。
 */
export function createRepositoryContextUrl(
  current: URL,
  selectedRepositoryId: string | null,
  repositoryId: string,
): string {
  const parameters = new URLSearchParams(current.search);
  if (
    parameters.getAll("repositoryId").length > 1 ||
    (parameters.get("repositoryId") || null) !== selectedRepositoryId ||
    (selectedRepositoryId !== null && selectedRepositoryId !== repositoryId)
  )
    throw new Error("workbench_view_selection_changed");
  return workbenchPath(["GET", "/api/repositories/:repositoryId/context"], {
    repositoryId,
  });
}

const workbenchSessionPath = workbenchPath(["GET", "/api/session"]);

export async function readWorkWorkspacePage(
  repositoryId: string,
  cursor: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const path = workbenchPath(
    ["GET", "/api/repositories/:repositoryId/workspaces"],
    { repositoryId },
  );
  const url = cursor ? `${path}?${new URLSearchParams({ cursor })}` : path;
  const response = await requestWorkbench(url, { signal }, browserSession);
  if (!response.ok || signal.aborted) {
    const reason = await readWorkspaceAccessDenial(response);
    if (reason && !signal.aborted) throw new WorkspaceAccessDenied(reason);
    throw new Error("workbench_workspace_page_unavailable");
  }
  return validateWorkWorkspacePage(await response.json(), cursor);
}

/** 作業領域を扱う前提（Manifest・Gitのメール）が欠けて読めないことを表す。 */
export class WorkspaceAccessDenied extends Error {
  readonly reason: "repository_manifest_missing" | "git_principal_unavailable";
  constructor(
    reason: "repository_manifest_missing" | "git_principal_unavailable",
  ) {
    super(reason);
    this.reason = reason;
  }
}

async function readWorkspaceAccessDenial(response: Response) {
  if (response.status !== 403) return null;
  const value: unknown = await response.json().catch(() => null);
  const error =
    typeof value === "object" && value !== null && "error" in value
      ? value.error
      : null;
  return error === "repository_manifest_missing" ||
    error === "git_principal_unavailable"
    ? error
    : null;
}

/** 子（サブモジュール）の状態。 @trace ARCH-000012 */
export type WorkspaceSubmoduleRow = Readonly<{
  path: string;
  gitlink: string;
  head: string | null;
  state: "expanded" | "different" | "unexpanded" | "fetch_required";
}>;

/** 未コミットの子の追加（added）・削除（deleted）。 @trace ARCH-000012 */
export type WorkspaceSubmoduleUncommitted = Readonly<{
  path: string;
  name: string | null;
  change: "added" | "deleted";
}>;

/** 子の一覧。行の状態に加え、未コミットの追加・削除を持つ。 @trace ARCH-000012 */
export type WorkspaceSubmodules = Readonly<{
  head: string;
  submodules: readonly WorkspaceSubmoduleRow[];
  uncommitted: readonly WorkspaceSubmoduleUncommitted[];
}>;

/** 選択した作業領域の子の一覧を読む。 @trace ARCH-000012 */
export async function readWorkspaceSubmodules(
  repositoryId: string,
  workspaceId: string,
  signal: AbortSignal,
  browserSession: boolean,
): Promise<WorkspaceSubmodules> {
  const path = workbenchPath(
    [
      "GET",
      "/api/repositories/:repositoryId/workspaces/:workspaceId/submodules",
    ],
    { repositoryId, workspaceId },
  );
  const response = await requestWorkbench(path, { signal }, browserSession);
  if (!response.ok || signal.aborted)
    throw new Error("workbench_workspace_submodules_unavailable");
  const value: unknown = await response.json();
  if (signal.aborted || !validWorkspaceSubmodules(value))
    throw new Error("workbench_workspace_submodules_unavailable");
  return {
    head: value.head,
    submodules: value.submodules,
    uncommitted: value.uncommitted,
  };
}

/** 子の一覧の応答を閉じた形で検査する。行の状態は既存の4値に限る。 @trace ARCH-000012 */
export function validWorkspaceSubmodules(
  value: unknown,
): value is WorkspaceSubmodules & { status: "available" } {
  const record = (item: unknown): item is Record<string, unknown> =>
    typeof item === "object" && item !== null && !Array.isArray(item);
  const keys = (item: Record<string, unknown>) =>
    Object.keys(item).sort().join(",");
  const relative = (item: unknown): item is string =>
    typeof item === "string" && item.length > 0;
  return (
    record(value) &&
    keys(value) === "head,status,submodules,uncommitted" &&
    value.status === "available" &&
    typeof value.head === "string" &&
    GIT_OBJECT_ID.test(value.head) &&
    Array.isArray(value.submodules) &&
    value.submodules.every(
      (row: unknown) =>
        record(row) &&
        keys(row) === "gitlink,head,path,state" &&
        relative(row.path) &&
        typeof row.gitlink === "string" &&
        GIT_OBJECT_ID.test(row.gitlink) &&
        (row.head === null ||
          (typeof row.head === "string" && GIT_OBJECT_ID.test(row.head))) &&
        (row.state === "expanded" ||
          row.state === "different" ||
          row.state === "unexpanded" ||
          row.state === "fetch_required"),
    ) &&
    Array.isArray(value.uncommitted) &&
    value.uncommitted.every(
      (row: unknown) =>
        record(row) &&
        keys(row) === "change,name,path" &&
        relative(row.path) &&
        (row.name === null || relative(row.name)) &&
        (row.change === "added" || row.change === "deleted"),
    )
  );
}

export async function readWorkspaceChanges(
  repositoryId: string,
  workspaceId: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const path = workbenchPath(
    ["GET", "/api/repositories/:repositoryId/workspaces/:workspaceId/changes"],
    { repositoryId, workspaceId },
  );
  const response = await requestWorkbench(path, { signal }, browserSession);
  if (!response.ok || signal.aborted)
    throw new Error("workbench_registered_workspace_changes_unavailable");
  return validateRegisteredWorkspaceChanges(await response.json(), workspaceId);
}

export async function readWorkspaceDiff(
  repositoryId: string,
  observed: RegisteredWorkspaceChanges,
  comparison: RegisteredWorkspaceDiff["comparison"],
  file: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const path = workbenchPath(
    ["GET", "/api/repositories/:repositoryId/workspaces/:workspaceId/diff"],
    {
      repositoryId,
      workspaceId: observed.workspaceId,
    },
  );
  const query = new URLSearchParams({ comparison, path: file });
  const response = await requestWorkbench(
    `${path}?${query}`,
    { signal },
    browserSession,
  );
  if (!response.ok || signal.aborted)
    throw new Error("workbench_registered_workspace_diff_unavailable");
  return validateRegisteredWorkspaceDiff(
    await response.json(),
    observed,
    comparison,
    file,
  );
}

export async function readWorkObjectivePage(
  repositoryId: string,
  cursor: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const path = workbenchPath(
    ["GET", "/api/repositories/:repositoryId/objectives"],
    { repositoryId },
  );
  const url = cursor ? `${path}?${new URLSearchParams({ cursor })}` : path;
  const response = await requestWorkbench(url, { signal }, browserSession);
  if (!response.ok || signal.aborted)
    throw new Error("workbench_objective_page_unavailable");
  return validateWorkObjectivePage(await response.json(), cursor);
}

export async function readMilestoneIds(
  repositoryId: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const route = workbenchPath(
    ["GET", "/api/repositories/:repositoryId/milestones"],
    { repositoryId },
  );
  const response = await requestWorkbench(route, { signal }, browserSession);
  if (!response.ok || signal.aborted)
    throw Error("workbench_milestone_list_unavailable");
  return validateMilestoneIds(await response.json(), repositoryId);
}

export async function readWorkTaskPage(
  repositoryId: string,
  cursor: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const path = workbenchPath(["GET", "/api/repositories/:repositoryId/tasks"], {
    repositoryId,
  });
  const url = cursor ? `${path}?${new URLSearchParams({ cursor })}` : path;
  const response = await requestWorkbench(url, { signal }, browserSession);
  if (!response.ok || signal.aborted)
    throw Error("workbench_task_page_unavailable");
  return validateWorkTaskPage(await response.json(), cursor);
}

/** 選択中の正本と、サーバーがその正本に案内する操作を同時に取得する。 */
export async function readWorkDefinitionDetail(
  repositoryId: string,
  kind: "task" | "objective",
  id: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const path =
    kind === "task"
      ? workbenchPath(
          ["GET", "/api/repositories/:repositoryId/tasks/:taskId"],
          { repositoryId, taskId: id },
        )
      : workbenchPath(
          ["GET", "/api/repositories/:repositoryId/objectives/:objectiveId"],
          { repositoryId, objectiveId: id },
        );
  const response = await requestWorkbench(path, { signal }, browserSession);
  if (!response.ok || signal.aborted)
    throw Error("workbench_work_definition_unavailable");
  const value: unknown = await response.json();
  if (signal.aborted) throw Error("workbench_work_definition_unavailable");
  return validateWorkDefinitionDetail(value, kind, id);
}

export async function readLatestWorkTaskAttempt(
  repositoryId: string,
  taskId: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const path = workbenchPath(
    ["GET", "/api/repositories/:repositoryId/tasks/:taskId/attempts/latest"],
    { repositoryId, taskId },
  );
  return await readWorkTaskAttemptResponse(
    path,
    taskId,
    signal,
    browserSession,
  );
}

/** 選んだ試行だけを現在の閲覧認可で取得する。 */
export async function readWorkTaskAttempt(
  repositoryId: string,
  taskId: string,
  attemptId: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const path = workbenchPath(
    [
      "GET",
      "/api/repositories/:repositoryId/tasks/:taskId/attempts/:attemptId",
    ],
    { repositoryId, taskId, attemptId },
  );
  const value = await readWorkTaskAttemptResponse(
    path,
    taskId,
    signal,
    browserSession,
  );
  if (value && value.attemptId !== attemptId)
    throw Error("workbench_task_attempt_invalid");
  return value;
}

async function readWorkTaskAttemptResponse(
  path: string,
  taskId: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const response = await requestWorkbench(path, { signal }, browserSession);
  if (signal.aborted || (!response.ok && response.status !== 404))
    throw Error("workbench_task_attempt_unavailable");
  const value = await response.json();
  if (response.status === 404) {
    if (
      value?.error === "work_attempt_not_found" &&
      Object.keys(value).join(",") === "error"
    )
      return null;
    throw Error("workbench_task_attempt_unavailable");
  }
  return validateWorkTaskAttempt(value, taskId);
}

export async function readWorkObjectiveProgress(
  repositoryId: string,
  objectiveId: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const path = workbenchPath(
    ["GET", "/api/repositories/:repositoryId/objectives/:objectiveId/progress"],
    { repositoryId, objectiveId },
  );
  const response = await requestWorkbench(path, { signal }, browserSession);
  if (!response.ok || signal.aborted)
    throw new Error("workbench_objective_progress_unavailable");
  return validateWorkObjectiveProgress(await response.json(), objectiveId);
}

/** 現在のリポジトリのAI履歴（各段）だけを専用APIで新しい順に読む。 */
export async function readAiHistoryPage(
  repositoryId: string,
  cursor: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const path = workbenchPath(
    ["GET", "/api/repositories/:repositoryId/ai-history"],
    { repositoryId },
  );
  const url = cursor ? `${path}?${new URLSearchParams({ cursor })}` : path;
  const response = await requestWorkbench(url, { signal }, browserSession);
  if (!response.ok || signal.aborted)
    throw new Error("workbench_activity_response_unavailable");
  return validateAiHistoryPage(await response.json(), repositoryId);
}

/** リポジトリの操作の履歴をAI履歴と独立した継続位置で読む。 */
export async function readWorkHistoryPage(
  repositoryId: string,
  cursor: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const path = workbenchPath(
    ["GET", "/api/repositories/:repositoryId/history"],
    { repositoryId },
  );
  const url = cursor ? `${path}?${new URLSearchParams({ cursor })}` : path;
  const response = await requestWorkbench(url, { signal }, browserSession);
  if (!response.ok || signal.aborted)
    throw new Error("workbench_work_history_response_unavailable");
  return validateWorkHistoryPage(await response.json(), repositoryId);
}

async function readRecordCollectionPage(
  repositoryId: string,
  kind: "topic" | "meeting",
  search: URLSearchParams,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const query: TopicMeetingListQuery = {
    sort: kind === "topic" ? "id_asc" : "occurred_desc",
    ...Object.fromEntries(
      [
        ["Query", "query"],
        ["Relation", "relation"],
        ...(kind === "topic"
          ? [["Owner", "owner"]]
          : [
              ["From", "occurredFrom"],
              ["To", "occurredTo"],
            ]),
      ].flatMap(([suffix, field]) => {
        const value = search.get(`${kind}${suffix}`)?.trim();
        return value && field ? [[field, value]] : [];
      }),
    ),
    ...(() => {
      const state = search.get(`${kind}State`)?.trim();
      const sort = search.get(`${kind}Sort`)?.trim();
      return {
        ...(state ? { states: [state] } : {}),
        ...(sort === "title_asc" ||
        (kind === "topic" ? sort === "state_asc" : sort === "id_asc")
          ? { sort }
          : {}),
        ...(kind === "meeting" && search.get("meetingPending") === "true"
          ? { pendingOnly: true }
          : {}),
      };
    })(),
  } as TopicMeetingListQuery;
  const parameters = new URLSearchParams({ limit: "20" });
  const cursor = search.get(`${kind}Cursor`);
  if (cursor !== null) parameters.set("cursor", cursor);
  for (const [name, value] of Object.entries(query)) {
    if (Array.isArray(value)) {
      for (const item of value) parameters.append(name, item);
    } else parameters.set(name, String(value));
  }
  const path = workbenchPath(
    [
      "GET",
      kind === "topic"
        ? "/api/repositories/:repositoryId/topics"
        : "/api/repositories/:repositoryId/meetings",
    ],
    { repositoryId },
  );
  const response = await requestWorkbench(
    `${path}?${parameters}`,
    { signal },
    browserSession,
  );
  if (!response.ok) {
    if (response.status !== 404 && response.status !== 503)
      throw new Error("workbench_client_model_unavailable");
    return {
      page: {
        status: "not_configured",
        records: [],
        nextCursor: null,
      } as const,
      collection: {
        state: "unknown",
        items: [],
        reason: "observation_failed",
      } as const,
      query,
    };
  }
  const page = validateRecordPage(await response.json(), kind);
  return {
    page,
    collection: { state: page.status, items: page.records, reason: null },
    query,
  };
}

export class ProjectLoginRequired extends Error {}

/** 概要を再取得せず、選択範囲のProject一覧だけを読む。 */
export async function readProjectPage(
  repositoryId: string | null,
  query: Readonly<{ query: string; state: string; cursor: string }>,
  signal: AbortSignal,
) {
  const params = new URLSearchParams({ limit: "20" });
  if (repositoryId !== null) params.set("repositoryId", repositoryId);
  if (query.query) params.set("q", query.query);
  if (query.state) params.set("state", query.state);
  if (query.cursor) params.set("cursor", query.cursor);
  const path = workbenchPath(["GET", "/api/projects"]);
  const response = await requestWorkbench(
    `${path}?${params}`,
    { signal },
    true,
  );
  if (!signal.aborted && response.status === 401)
    throw new ProjectLoginRequired();
  if (!response.ok || signal.aborted)
    throw new Error("workbench_project_page_unavailable");
  return validateProjectPage(await response.json(), repositoryId);
}

/**
 * 取得した一覧と構成状態を記録画面の表示用に組み合わせる。
 * @trace ARCH-000012
 * @boundary 開示済みの同じビュー応答とWorkbenchの一覧表示。
 */
export function composeWorkbenchRecordDisplay(
  model: Pick<
    MainViewResponse,
    "topicPage" | "topicQuery" | "meetingPage" | "meetingQuery"
  > & {
    projectData: Pick<MainViewResponse["projectData"], "topics" | "meetings">;
  },
  kind: "topic" | "meeting",
) {
  return kind === "topic"
    ? {
        collection: model.projectData.topics,
        page: model.topicPage,
        query: model.topicQuery,
      }
    : {
        collection: model.projectData.meetings,
        page: model.meetingPage,
        query: model.meetingQuery,
      };
}

/** Gitの状態と公開先だけを選択したリポジトリから取得する。 @trace ARCH-000012 */
export async function readWorkspaceStatus(
  repositoryId: string,
  workspaceId: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const response = await requestWorkbench(
    workbenchPath(
      ["GET", "/api/repositories/:repositoryId/workspaces/:workspaceId/status"],
      {
        repositoryId,
        workspaceId,
      },
    ),
    { signal },
    browserSession,
  );
  if (!response.ok)
    throw new Error("workbench_repository_observation_unavailable");
  return validateWorkspaceGitStatus(
    await response.json(),
    repositoryId,
    workspaceId,
  );
}

/** 選択中のリポジトリの成果物一覧だけを取得する。 @trace ARCH-000016 */
async function readRepositoryArtifactCatalog(
  repositoryId: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const response = await requestWorkbench(
    workbenchPath(["GET", "/api/repositories/:repositoryId/artifacts"], {
      repositoryId,
    }),
    { signal },
    browserSession,
  );
  if (!response.ok) throw new Error("workbench_artifact_catalog_unavailable");
  return validateOwnerArtifactCatalog(await response.json(), repositoryId);
}

/** 選択中のリポジトリの現在のマイルストーンを読む。 @trace ARCH-000012 */
async function readCurrentMilestone(
  repositoryId: string,
  signal: AbortSignal,
  browserSession: boolean,
) {
  const response = await requestWorkbench(
    workbenchPath(
      ["GET", "/api/repositories/:repositoryId/milestones/current"],
      {
        repositoryId,
      },
    ),
    { signal },
    browserSession,
  );
  const value: unknown = await response.json();
  if (
    response.status === 404 &&
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    value.error === "milestone_unavailable"
  )
    return { state: "not_configured" } as const;
  if (!response.ok) throw new Error("workbench_current_milestone_unavailable");
  return validateCurrentMilestone(value, repositoryId);
}

/**
 * Workbench Client Model APIから現在の表示Snapshotを取得する。
 * @responsibility 同一OriginのJSONを取得し、Runtime契約検査後だけ表示層へ渡す。
 * @trace ARCH-000012
 * @input 現在の同Origin URLと表示要求の取消Signal。
 * @returns 検査済みWorkbench Client Model。
 * @precondition Workbenchが同一Originで起動している。
 * @postcondition 不正JSONをReactへ渡さない。
 * @effect 共有の未選択画面はセッションだけを読み、選択後は対応する専用資源を読む。
 * @failure HTTPまたは契約不一致で例外を送出する。
 * @invariant Browser側で業務状態を補完しない。
 * @boundary Workbench JSON APIとBrowser Reactの境界。
 * @security 同Originだけへ当該タブの資格を送る。初回は資格なしで接続画面を取得する。
 * @concurrency 表示要求ごとに一回だけ取得し、旧要求は所有Signalで取消する。
 */
export async function readViewResponse(
  url: URL,
  signal: AbortSignal,
): Promise<ViewResponse> {
  return readWorkbenchQuery("view", signal, async (signal) => {
    const parameters = new URLSearchParams(url.search);
    let session:
      | Promise<ReturnType<typeof validateWorkbenchSession>>
      | undefined;
    const readSession = () =>
      (session ??= (async () => {
        const result = await requestWorkbench(
          workbenchSessionPath,
          { signal },
          true,
        );
        if (result.status !== 200 && result.status !== 401)
          throw new Error("workbench_client_model_unavailable");
        return validateWorkbenchSession(await result.json(), result.status);
      })());
    const recoverGitHostLinkView = async (response: Response) => {
      if (!(await isGitHostLinkRequired(response)) || signal.aborted)
        return null;
      const entry = await readSession();
      return !signal.aborted &&
        entry.mode === "shared" &&
        entry.access.authenticated
        ? entry.access
        : null;
    };
    if (url.pathname === "/change" || url.pathname === "/owner-artifact") {
      const kind = url.pathname === "/change" ? "change" : "owner";
      const identityKey = kind === "change" ? "id" : "path";
      const identity = parameters.get(identityKey);
      const explicit = parameters.get("repositoryId");
      let repositoryId = explicit;
      if (
        !identity ||
        explicit === "" ||
        [...parameters.keys()].some(
          (key) =>
            (key !== identityKey && key !== "repositoryId") ||
            parameters.getAll(key).length !== 1,
        )
      )
        throw new Error("workbench_client_model_unavailable");
      if (repositoryId === null) {
        const entry = await readSession();
        if (entry.mode === "shared" && !entry.access.authenticated)
          return entry.access;
        if (entry.mode !== "single")
          throw new Error("workbench_client_model_unavailable");
        repositoryId = entry.repositoryId;
      }
      const endpoint =
        kind === "change"
          ? workbenchPath(
              ["GET", "/api/repositories/:repositoryId/changes/:changeId"],
              {
                repositoryId,
                changeId: identity,
              },
            )
          : `${workbenchPath(["GET", "/api/repositories/:repositoryId/artifacts"], { repositoryId })}?${new URLSearchParams({ path: identity })}`;
      const response = await requestWorkbench(endpoint, { signal }, true);
      if (response.status === 401) {
        const entry = await readSession();
        if (entry.mode === "shared" && !entry.access.authenticated)
          return entry.access;
      }
      if (!response.ok) {
        const access = await recoverGitHostLinkView(response);
        if (access) return access;
        throw new Error("workbench_client_model_unavailable");
      }
      const model = validateArtifactResource(
        await response.json(),
        repositoryId,
        kind,
        identity,
      );
      if (
        model.selectedRepositoryId !== null &&
        model.selectedRepositoryId !== explicit
      )
        throw new Error("workbench_client_model_unavailable");
      if (explicit !== null && model.selectedRepositoryId === null) {
        const entry = await readSession();
        if (entry.mode !== "single" || entry.repositoryId !== repositoryId)
          throw new Error("workbench_client_model_unavailable");
      }
      return model;
    }
    if (url.pathname === "/topic" || url.pathname === "/meeting") {
      const kind = url.pathname === "/topic" ? "topic" : "meeting";
      const id = parameters.get("id");
      let repositoryId = parameters.get("repositoryId");
      if (
        !id ||
        !recordIdPatterns[kind].test(id) ||
        parameters.getAll("id").length !== 1 ||
        parameters.getAll("repositoryId").length > 1 ||
        repositoryId === ""
      )
        throw new Error("workbench_client_model_unavailable");
      if (repositoryId === null) {
        const entry = await readSession();
        if (entry.mode === "shared") return entry.access;
        repositoryId = entry.repositoryId;
      }
      const recordPath =
        kind === "topic"
          ? workbenchPath(
              ["GET", "/api/repositories/:repositoryId/topics/:topicId"],
              { repositoryId, topicId: id },
            )
          : workbenchPath(
              ["GET", "/api/repositories/:repositoryId/meetings/:meetingId"],
              { repositoryId, meetingId: id },
            );
      const response = await requestWorkbench(recordPath, { signal }, true);
      if (response.status === 401) {
        const entry = await readSession();
        if (entry.mode === "shared" && !entry.access.authenticated)
          return entry.access;
      }
      if (!response.ok) {
        const access = await recoverGitHostLinkView(response);
        if (access) return access;
        throw new Error("workbench_client_model_unavailable");
      }
      return validateRecordResource(
        await response.json(),
        repositoryId,
        kind,
        id,
      );
    }
    if (url.pathname === "/project") {
      const projectId = parameters.get("id");
      const repositoryId = parameters.get("repositoryId");
      if (
        !projectId ||
        parameters.getAll("id").length !== 1 ||
        parameters.getAll("repositoryId").length > 1 ||
        repositoryId === ""
      )
        throw new Error("workbench_client_model_unavailable");
      const endpoint = repositoryId
        ? workbenchPath(["GET", "/api/repositories/:repositoryId/context"], {
            repositoryId,
          })
        : workbenchPath(["GET", "/api/projects/:projectId"], { projectId });
      const response = await requestWorkbench(endpoint, { signal }, true);
      if (response.status === 401) {
        const context = await readSession();
        if (context.mode === "shared" && !context.access.authenticated)
          return context.access;
      }
      if (!response.ok) {
        const access = await recoverGitHostLinkView(response);
        if (access) return access;
        throw new Error("workbench_client_model_unavailable");
      }
      const project: unknown = await response.json();
      if (
        !isFederatedProject(project) ||
        project.projectId !== projectId ||
        (repositoryId !== null &&
          (project.sources.length !== 1 ||
            project.sources[0]?.repositoryId !== repositoryId))
      )
        throw new Error("workbench_client_model_unavailable");
      return {
        contract: "crdd/workbench/view",
        view: "project-detail",
        project,
      };
    }
    const explicit = parameters.get("repositoryId") || null;
    if (parameters.getAll("repositoryId").length > 1)
      throw new Error("workbench_client_model_unavailable");
    const entry = await readSession();
    if (
      entry.mode === "shared" &&
      (explicit === null || !entry.access.authenticated)
    )
      return entry.access;
    const repositoryId =
      entry.mode === "single" ? entry.repositoryId : explicit;
    if (repositoryId === null)
      throw new Error("workbench_client_model_unavailable");
    const response = await requestWorkbench(
      createRepositoryContextUrl(url, explicit, repositoryId),
      {
        cache: "no-store",
        credentials: "same-origin",
        signal,
        headers: { accept: "application/json" },
      },
      true,
    );
    if (response.status === 401 && entry.mode === "shared") {
      session = undefined;
      const latest = await readSession();
      if (latest.mode === "shared" && !latest.access.authenticated)
        return latest.access;
    }
    if (!response.ok) {
      const access = await recoverGitHostLinkView(response);
      if (access) return access;
      throw new Error("workbench_client_model_unavailable");
    }
    const project: unknown = await response.json();
    const browserSession = entry.mode === "shared";
    const workspaceAccess = response.headers.get("x-crdd-workspace-access");
    const source =
      isFederatedProject(project) && project.sources.length === 1
        ? project.sources[0]
        : undefined;
    if (
      signal.aborted ||
      source?.repositoryId !== repositoryId ||
      source.context === null ||
      (browserSession
        ? workspaceAccess !== "read" && workspaceAccess !== "write"
        : workspaceAccess !== null)
    )
      throw new Error("workbench_client_model_unavailable");
    const [
      topic,
      meeting,
      selection,
      worktree,
      ownerArtifacts,
      currentMilestone,
    ] = await Promise.all([
      readRecordCollectionPage(
        repositoryId,
        "topic",
        parameters,
        signal,
        browserSession,
      ),
      readRecordCollectionPage(
        repositoryId,
        "meeting",
        parameters,
        signal,
        browserSession,
      ),
      requestAiSelection(repositoryId, signal, browserSession).catch(
        () => null,
      ),
      readWorkspaceStatus(repositoryId, "direct", signal, browserSession).catch(
        () => null,
      ),
      readRepositoryArtifactCatalog(repositoryId, signal, browserSession).catch(
        () => null,
      ),
      readCurrentMilestone(repositoryId, signal, browserSession).catch(
        () => null,
      ),
    ]);
    if (signal.aborted) throw new Error("workbench_client_model_unavailable");
    return validateViewResponse({
      contract: "crdd/workbench/view",
      view: "main",
      actionToken:
        entry.mode === "single" ? entry.actionToken : entry.access.actionToken,
      portfolioAvailable:
        entry.mode === "shared" || !entry.recordActionsConfigured,
      connection: {
        state:
          entry.mode === "shared" || !entry.recordActionsConfigured
            ? "portfolio_available"
            : "repository",
      },
      selectedRepositoryId: browserSession ? repositoryId : null,
      recordActionsConfigured:
        entry.mode === "single"
          ? entry.recordActionsConfigured
          : workspaceAccess === "write",
      repositoryActions:
        entry.mode === "single"
          ? entry.repositoryActions
          : workspaceAccess === "write"
            ? ["prepare", "unprepare", "create_commit", "push_commit"]
            : [],
      ...(browserSession && { workspaceAccess }),
      projectData: {
        context: source.context,
        currentMilestone: currentMilestone ?? { state: "unknown" },
        ownerArtifacts: ownerArtifacts ?? {
          state: "unknown",
          reason: "owner_artifact_observation_failed",
          artifacts: [],
        },
        repository: worktree ?? {
          state: "unknown",
          reason: "observation_failed",
          changeSet: null,
          publicationTarget: null,
        },
        topics: topic.collection,
        meetings: meeting.collection,
      },
      topicPage: topic.page,
      topicQuery: topic.query,
      meetingPage: meeting.page,
      meetingQuery: meeting.query,
      aiSelection: selection && {
        catalog: selection.catalog,
        selection: selection.selection,
      },
      aiSelectionManagement: {
        allowed: selection?.canSave === true,
        snapshot:
          selection?.canSave === true &&
          selection?.selection.status === "available"
            ? selection.selection.snapshot
            : null,
        result: null,
      },
    });
  });
}
