/**
 * RESTの操作IDとMCP Toolが共有する名前・入力契約。
 * @trace ARCH-000012
 * @boundary 入力契約のみ。要求配送・認証・認可は所有しない。
 */
import type { WorkDecisionOperation } from "@qual-lab/crdd-coordinator";
import {
  MILESTONE_ID,
  type ProjectOperationRecordKind,
  recordListQueryConstraints,
} from "@qual-lab/crdd-document-model";
import { recordIdPatterns } from "@qual-lab/crdd-document-model/record-identity";
import { RESOURCE_ID, UUID_V4 } from "../service/identity.ts";

/** HTTPのリポジトリ配下に共通の対象セグメント。 */
export const repositoryResourcePath = "/api/repositories/:repositoryId";
const workspaceCollection = `${repositoryResourcePath}/workspaces`;
const workspaceItem = `${workspaceCollection}/:workspaceId`;
const workDecisionCollection = `${repositoryResourcePath}/decisions`;
const workDecisionItem = `${workDecisionCollection}/:decisionId`;

export const workDecisionReadTools = {
  listDecisions: "crdd.list_decisions",
  readDecision: "crdd.get_decision",
} as const;

export const workDecisionConflictReasons = [
  "decision_already_resolved",
  "decision_basis_unavailable",
  "acceptance_tasks_unconfirmed",
  "acceptance_evidence_unconfirmed",
  "workspace_busy",
  "membership_changed",
  "attempt_not_resumable",
  "attempt_not_retryable",
  "attempt_not_cancellable",
] as const;

const decisionRecordId = {
  type: "string",
  pattern: RESOURCE_ID.source,
} as const;
const decisionText = {
  type: "string",
  pattern:
    "^(?=[\\s\\S]*\\S)[^\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f]+$",
} as const;
function decisionFields(properties: Record<string, object>) {
  return {
    type: "object",
    additionalProperties: false,
    properties,
    required: Object.keys(properties),
  } as const;
}
const decisionBasis = { taskId: decisionRecordId, attemptId: decisionRecordId };
const workDecisionTargetPairs = [
  ["continuation", "task"],
  ["acceptance", "objective"],
] as const;
export const workDecisionRequestDescription =
  "継続判断は停止した試行のTaskに付け、根拠のTask IDは対象と同じにします。Objective配下の試行もTaskを指定します。独立レビューの上限で停止した試行では、元の回答者に現在の停止に保存された判断IDと設問を返します。入力の設問で置き換えず、以前の周の判断は開きません。成果受入はObjectiveだけに付けます。";
export const workDecisionWriteRoutes = {
  requestDecision: {
    method: "post",
    path: workDecisionCollection,
    operation: "requestDecision",
    resource: "decision",
    tool: "crdd.request_decision",
    title: "判断を要求",
    schema: {
      ...decisionFields({
        kind: {
          type: "string",
          enum: workDecisionTargetPairs.map(([kind]) => kind),
        },
        target: decisionFields({
          kind: {
            type: "string",
            enum: workDecisionTargetPairs.map(([, target]) => target),
          },
          id: decisionRecordId,
        }),
        basis: decisionFields(decisionBasis),
        question: decisionText,
      }),
      oneOf: workDecisionTargetPairs.map(([kind, target]) => ({
        properties: {
          kind: { const: kind },
          target: { properties: { kind: { const: target } } },
        },
      })),
    },
  },
  answerDecision: {
    method: "post",
    path: `${workDecisionItem}/answers`,
    operation: "answerDecision",
    resource: "decision",
    tool: "crdd.answer_decision",
    title: "判断に回答",
    schema: {
      ...decisionFields({
        selectedOption: {
          type: "string",
          enum: ["resume", "cancel", "accept", "return", "wait"],
        },
        comment: { anyOf: [decisionText, { type: "null" }] },
        evidence: {
          type: "array",
          items: decisionFields({
            ...decisionBasis,
            evidenceId: decisionRecordId,
          }),
        },
      }),
      required: ["selectedOption", "comment"],
    },
  },
  applyDecision: {
    method: "post",
    path: `${workDecisionItem}/apply`,
    operation: "applyDecision",
    resource: "decision",
    tool: "crdd.apply_decision",
    title: "判断を適用",
    schema: decisionFields({}),
  },
  closeDecision: {
    method: "post",
    path: `${workDecisionItem}/close`,
    operation: "closeDecision",
    resource: "decision",
    tool: "crdd.close_decision",
    title: "判断を閉鎖",
    schema: decisionFields({ reason: decisionText }),
  },
} as const;

/** PathまたはToolから搬送された値を同じ判断操作にする。 */
export function readWorkDecisionCommand(
  action: keyof typeof workDecisionWriteRoutes,
  id: string | undefined,
  input: Readonly<Record<string, unknown>>,
): WorkDecisionOperation | null {
  if (action === "requestDecision") return { kind: "request", input };
  if (!id || !UUID_V4.test(id)) return null;
  if (action === "answerDecision") return { kind: "answer", id, input };
  if (action === "applyDecision")
    return Object.keys(input).length === 0 ? { kind: "apply", id } : null;
  return Object.keys(input).length === 1 && Object.hasOwn(input, "reason")
    ? { kind: "close", id, reason: input.reason }
    : null;
}

export const workDecisionStates = [
  "open",
  "answered",
  "applying",
  "applied",
  "closed",
] as const;

export const workDecisionListFields = {
  limit: { type: "integer", minimum: 1, maximum: 50, default: 20 },
  cursor: { type: "string", pattern: UUID_V4.source },
  targetKind: { type: "string", enum: ["task", "objective"] },
  targetId: { type: "string", pattern: RESOURCE_ID.source },
  status: { type: "string", enum: workDecisionStates },
} as const;

/** RESTのクエリとMCPの引数を同じ絞り込み条件へ変換する。 */
export function readWorkDecisionListQuery(
  input: Readonly<Record<string, unknown>>,
): Extract<WorkDecisionOperation, { kind: "list" }>["query"] | null {
  const {
    limit = workDecisionListFields.limit.default,
    cursor,
    targetKind,
    targetId,
    status,
  } = input;
  const page = workDecisionListFields.limit;
  if (
    typeof limit !== "number" ||
    !Number.isInteger(limit) ||
    limit < page.minimum ||
    limit > page.maximum ||
    (cursor !== undefined &&
      (typeof cursor !== "string" || !UUID_V4.test(cursor)))
  )
    return null;
  const state = workDecisionStates.find((value) => value === status);
  if (status !== undefined && !state) return null;
  if (targetKind === undefined && targetId === undefined)
    return {
      limit,
      ...(cursor === undefined ? {} : { cursor }),
      ...(state ? { status: state } : {}),
    };
  if (
    (targetKind !== "task" && targetKind !== "objective") ||
    typeof targetId !== "string" ||
    !RESOURCE_ID.test(targetId)
  )
    return null;
  return {
    limit,
    ...(cursor === undefined ? {} : { cursor }),
    ...(state ? { status: state } : {}),
    target: { kind: targetKind, id: targetId },
  };
}

export const repositoryWriteRoutes = [
  {
    method: "post",
    path: `${workspaceItem}/staging`,
    operation: "prepare",
  },
  {
    method: "delete",
    path: `${workspaceItem}/staging`,
    operation: "unprepare",
  },
  {
    method: "post",
    path: `${workspaceItem}/commits`,
    operation: "create_commit",
  },
  {
    method: "post",
    path: `${workspaceItem}/push`,
    operation: "push_commit",
  },
] as const;

/** リポジトリ直下の分割定義と実行試行の照会。初回準備はPUT。 @trace ARCH-000012 */
export const workDefinitionResources = [
  ...Object.values(workDecisionWriteRoutes),
  {
    method: "get",
    path: workDecisionCollection,
    operation: "listDecisions",
    resource: "decision",
  },
  {
    method: "get",
    path: `${workDecisionCollection}/:decisionId`,
    operation: "readDecision",
    resource: "decision",
  },
  {
    method: "get",
    path: workspaceCollection,
    operation: "list",
    resource: "workspace",
  },
  {
    method: "get",
    path: workspaceItem,
    operation: "workspaceDetails",
    resource: "workspace",
  },
  {
    method: "patch",
    path: workspaceItem,
    operation: "updateWorkspace",
    resource: "workspace",
  },
  {
    method: "get",
    path: `${workspaceItem}/changes`,
    operation: "registeredWorkspaceChanges",
    resource: "workspace",
  },
  {
    method: "get",
    path: `${workspaceItem}/status`,
    operation: "workspaceGitStatus",
    resource: "workspace",
  },
  {
    method: "get",
    path: `${workspaceItem}/tree`,
    operation: "registeredWorkspaceTree",
    resource: "workspace",
  },
  {
    method: "get",
    path: `${workspaceItem}/diff`,
    operation: "registeredWorkspaceDiff",
    resource: "workspace",
  },
  {
    method: "get",
    path: `${workspaceItem}/files`,
    operation: "registeredWorkspaceFile",
    resource: "workspace",
  },
  {
    method: "get",
    path: `${workspaceItem}/ignore`,
    operation: "listWorkspaceIgnores",
    resource: "workspace",
  },
  {
    method: "post",
    path: `${workspaceItem}/ignore`,
    operation: "addWorkspaceIgnore",
    resource: "workspace",
  },
  {
    method: "delete",
    path: `${workspaceItem}/ignore`,
    operation: "removeWorkspaceIgnore",
    resource: "workspace",
  },
  {
    method: "get",
    path: `${workspaceItem}/ignore/check`,
    operation: "checkWorkspaceIgnore",
    resource: "workspace",
  },
  {
    method: "post",
    path: `${workspaceItem}/merge`,
    operation: "mergeRegisteredWorkspace",
    resource: "workspace",
  },
  {
    method: "post",
    path: workspaceCollection,
    operation: "createWorkspace",
    resource: "workspace",
  },
  {
    method: "delete",
    path: workspaceItem,
    operation: "deleteWorkspace",
    resource: "workspace",
  },
  {
    method: "get",
    path: `${repositoryResourcePath}/objectives`,
    operation: "list",
    resource: "objective",
  },
  {
    method: "get",
    path: `${repositoryResourcePath}/tasks`,
    operation: "list",
    resource: "task",
  },
  {
    method: "post",
    path: `${repositoryResourcePath}/tasks`,
    operation: "create",
    resource: "task",
  },
  {
    method: "post",
    path: `${repositoryResourcePath}/objectives`,
    operation: "create",
    resource: "objective",
  },
  {
    method: "get",
    path: `${repositoryResourcePath}/tasks/:taskId`,
    operation: "read",
    resource: "task",
  },
  {
    method: "patch",
    path: `${repositoryResourcePath}/tasks/:taskId`,
    operation: "update",
    resource: "task",
  },
  {
    method: "patch",
    path: `${repositoryResourcePath}/objectives/:objectiveId`,
    operation: "update",
    resource: "objective",
  },
  {
    method: "delete",
    path: `${repositoryResourcePath}/objectives/:objectiveId`,
    operation: "delete",
    resource: "objective",
  },
  {
    method: "delete",
    path: `${repositoryResourcePath}/tasks/:taskId`,
    operation: "delete",
    resource: "task",
  },
  {
    method: "post",
    path: `${repositoryResourcePath}/tasks/:taskId/attempts`,
    operation: "start",
    resource: "attempt",
  },
  {
    method: "post",
    path: `${repositoryResourcePath}/objectives/:objectiveId/start`,
    operation: "start",
    resource: "attempt",
    objective: true,
  },
  {
    method: "get",
    path: `${repositoryResourcePath}/objectives/:objectiveId/progress`,
    operation: "progress",
    resource: "attempt",
    objective: true,
  },
  {
    method: "post",
    path: `${repositoryResourcePath}/objectives/:objectiveId/pause`,
    operation: "pauseObjective",
    resource: "attempt",
    objective: true,
  },
  {
    method: "post",
    path: `${repositoryResourcePath}/objectives/:objectiveId/resume`,
    operation: "resumeObjective",
    resource: "attempt",
    objective: true,
  },
  {
    method: "post",
    path: `${repositoryResourcePath}/objectives/:objectiveId/end`,
    operation: "endObjective",
    resource: "attempt",
    objective: true,
  },
  {
    method: "get",
    path: `${repositoryResourcePath}/tasks/:taskId/attempts/latest`,
    operation: "latest",
    resource: "attempt",
  },
  {
    method: "get",
    path: `${repositoryResourcePath}/tasks/:taskId/attempts/:attemptId`,
    operation: "read",
    resource: "attempt",
  },
  {
    method: "post",
    path: `${repositoryResourcePath}/tasks/:taskId/attempts/:attemptId/cancel`,
    operation: "cancel",
    resource: "attempt",
  },
  {
    method: "get",
    path: `${repositoryResourcePath}/objectives/:objectiveId`,
    operation: "read",
    resource: "objective",
  },
] as const;
export const MCP_WORKSPACE_TOOLS = Object.freeze({
  list: "crdd.list_workspaces",
  get: "crdd.get_workspace",
  update: "crdd.update_workspace",
  changes: "crdd.list_workspace_changes",
  tree: "crdd.get_workspace_tree",
  diff: "crdd.get_workspace_diff",
  file: "crdd.get_workspace_file",
  ignoreList: "crdd.list_workspace_ignores",
  ignoreAdd: "crdd.add_workspace_ignore",
  ignoreRemove: "crdd.remove_workspace_ignore",
  ignoreCheck: "crdd.check_workspace_ignore",
  stage: "crdd.stage_workspace_files",
  unstage: "crdd.unstage_workspace_files",
  commit: "crdd.commit_workspace",
  push: "crdd.push_workspace",
  merge: "crdd.merge_workspace",
  create: "crdd.create_workspace",
  delete: "crdd.delete_workspace",
} as const);
export const MCP_WORK_DEFINITION_TOOLS = {
  listObjectives: "crdd.list_objectives",
  listTasks: "crdd.list_tasks",
  createObjective: "crdd.create_objective",
  createTask: "crdd.create_task",
  getObjective: "crdd.get_objective",
  getTask: "crdd.get_task",
  updateObjective: "crdd.update_objective",
  updateTask: "crdd.update_task",
  deleteObjective: "crdd.delete_objective",
  deleteTask: "crdd.delete_task",
} as const;

const workId = { type: "string", pattern: RESOURCE_ID.source };
const workText = { type: "string", minLength: 1 };
export const workspaceIgnorePatternSchema = {
  ...workText,
  maxLength: 4096,
  description: "リポジトリ直下の .gitignore の利用者区画に置く1行のパターン。",
} as const;
const workCriteria = { type: "array", items: workText, minItems: 1 };
const workPath = {
  ...workText,
  description: "リポジトリ内の正規相対パス。区切りは /。",
};
const workFields = (properties: Record<string, object>) => ({
  type: "object",
  additionalProperties: false,
  properties,
  required: Object.keys(properties),
});
const milestoneVersion = { type: "string", pattern: MILESTONE_ID.source };
export const workMilestoneFilter = {
  anyOf: [milestoneVersion, { const: "none" }],
  description:
    "指定なしは全件。版ラベルはObjectiveの保存値との一致、noneは未割当。Taskは所属Objectiveの値を参照します。currentは指定できません。",
};
const workDefinitionBody = (properties: Record<string, object>) => ({
  ...workFields(properties),
  properties: {
    ...properties,
    milestoneId: {
      anyOf: [milestoneVersion, { type: "null" }],
      description:
        "このObjectiveに割り当てる版ラベル（例: Phase1、v0.22.0）。nullで紐付けを解除します。",
    },
  },
});
export const workTaskPrerequisites = {
  type: "array",
  items: workId,
  uniqueItems: true,
  description:
    "所属ObjectiveのGraphで、このTaskより先に完了が必要な既存TaskのID。単発Taskは指定不要。",
} as const;
export const workObjectiveGraphFields = {
  taskIds: { type: "array", items: workId, uniqueItems: true },
  dependencies: {
    type: "array",
    items: workFields({ taskId: workId, requires: workId }),
  },
} as const;
export const workDefinitionFields = {
  task: {
    id: workId,
    objectiveId: { anyOf: [workId, { type: "null" }] },
    definition: workFields({
      instruction: workText,
      acceptanceCriteria: workCriteria,
      allowedPaths: { type: "array", items: workPath, minItems: 1 },
      readPaths: { type: "array", items: workPath },
    }),
  },
  objective: {
    id: workId,
    definition: workDefinitionBody({
      purpose: workText,
      acceptanceCriteria: workCriteria,
    }),
  },
} as const;
const partialWorkFields = ({
  properties,
}: {
  properties: Record<string, object>;
}) => ({
  type: "object",
  additionalProperties: false,
  minProperties: 1,
  properties,
});
export const workDefinitionPatchFields = {
  task: { definition: partialWorkFields(workDefinitionFields.task.definition) },
  objective: {
    definition: partialWorkFields(workDefinitionFields.objective.definition),
  },
} as const;
export const artifactResources = {
  change: `${repositoryResourcePath}/changes/:changeId`,
  owner: `${repositoryResourcePath}/artifacts`,
  milestones: `${repositoryResourcePath}/milestones`,
  currentMilestone: `${repositoryResourcePath}/milestones/current`,
  milestone: `${repositoryResourcePath}/milestones/:milestoneId`,
} as const;

/** ロードマップの版を読むRESTとMCPの公開名・選択子。 */
export const milestoneReads = {
  list: {
    route: artifactResources.milestones,
    tool: "crdd.list_milestones",
    title: "ロードマップの版一覧を取得",
    fields: {},
  },
  read: {
    route: artifactResources.milestone,
    tool: "crdd.get_milestone",
    title: "ロードマップの指定マイルストーンを取得",
    fields: {
      milestoneId: {
        anyOf: [milestoneVersion, { const: "current" }],
        description:
          "マイルストーンのID。ロードマップで現在と指定されたものを読むには current。",
      },
    },
  },
} as const;

/** 実行系の公開HTTPパス。受付と仕様表示で共用する。 @trace ARCH-000012 */
export const executionActivityRoute = `${repositoryResourcePath}/activity`;
export const aiSelectionRoute = `${repositoryResourcePath}/ai-selection`;

export const projectContextRoutes = {
  list: "/api/projects",
  project: "/api/projects/:projectId",
  detail: `${repositoryResourcePath}/context`,
} as const;

export const topicMeetingResources = [
  ...(["topic", "meeting"] as const).flatMap((kind) => {
    const collection = `${repositoryResourcePath}/${kind}s` as const;
    const item = `${collection}/:${kind}Id` as const;
    return [
      { kind, operation: "list", method: "get", path: collection },
      { kind, operation: "get", method: "get", path: item },
      { kind, operation: "create", method: "post", path: collection },
      { kind, operation: "update", method: "patch", path: item },
      {
        kind,
        operation: "delete",
        method: "delete",
        path: item,
      },
    ] as const;
  }),
  {
    kind: "topic",
    operation: "promote",
    method: "post",
    path: `${repositoryResourcePath}/topics/:topicId/promote`,
  },
  {
    kind: "meeting",
    operation: "treat-outcome",
    method: "post",
    path: `${repositoryResourcePath}/meetings/:meetingId/outcomes/:outcomeId/treat`,
  },
] as const;

export const MCP_PROJECT_CONTEXT_LIST_TOOL = "crdd.list_projects" as const;
export const MCP_PROJECT_CONTEXT_GET_TOOL = "crdd.get_project_context" as const;

export const EXECUTION_ACTIVITY_TOOL = "crdd.get_execution_activity" as const;

export const MCP_TOPIC_LIST_TOOL = "crdd.list_topics" as const;
export const MCP_TOPIC_GET_TOOL = "crdd.get_topic" as const;
export const MCP_TOPIC_CREATE_TOOL = "crdd.create_topic" as const;
export const MCP_TOPIC_UPDATE_TOOL = "crdd.update_topic" as const;
export const MCP_TOPIC_DELETE_TOOL = "crdd.delete_topic" as const;
export const MCP_TOPIC_PROMOTE_TOOL = "crdd.promote_topic" as const;
export const MCP_MEETING_LIST_TOOL = "crdd.list_meetings" as const;
export const MCP_MEETING_GET_TOOL = "crdd.get_meeting" as const;
export const MCP_MEETING_CREATE_TOOL = "crdd.create_meeting" as const;
export const MCP_MEETING_UPDATE_TOOL = "crdd.update_meeting" as const;
export const MCP_MEETING_DELETE_TOOL = "crdd.delete_meeting" as const;
export const MCP_MEETING_TREAT_OUTCOME_TOOL =
  "crdd.treat_meeting_outcome" as const;
export const RECORD_PAGE_LIMIT = 50;

export const MCP_TOPIC_MEETING_TOOLS = Object.freeze([
  MCP_TOPIC_LIST_TOOL,
  MCP_TOPIC_GET_TOOL,
  MCP_TOPIC_CREATE_TOOL,
  MCP_TOPIC_UPDATE_TOOL,
  MCP_TOPIC_DELETE_TOOL,
  MCP_TOPIC_PROMOTE_TOOL,
  MCP_MEETING_LIST_TOOL,
  MCP_MEETING_GET_TOOL,
  MCP_MEETING_CREATE_TOOL,
  MCP_MEETING_UPDATE_TOOL,
  MCP_MEETING_DELETE_TOOL,
  MCP_MEETING_TREAT_OUTCOME_TOOL,
]);

const TEXT_SCHEMA = Object.freeze({ type: "string" });
const TOPIC_ID_SCHEMA = Object.freeze({
  type: "string",
  pattern: recordIdPatterns.topic.source,
});

/** Taskの実行試行を、RESTの操作と同じ命名で公開する。 @trace ARCH-000012 */
export const MCP_WORK_ATTEMPT_TOOLS = Object.freeze({
  startObjective: "crdd.start_objective",
  progress: "crdd.get_objective_progress",
  pauseObjective: "crdd.pause_objective",
  resumeObjective: "crdd.resume_objective",
  endObjective: "crdd.end_objective",
  start: "crdd.start_work_attempt",
  read: "crdd.get_work_attempt",
  latest: "crdd.get_latest_work_attempt",
  cancel: "crdd.cancel_work_attempt",
} as const);
const MEETING_ID_SCHEMA = Object.freeze({
  type: "string",
  pattern: recordIdPatterns.meeting.source,
});

/**
 * Topic／Meeting MCP Protocol境界におけるtoolの処理境界を固定する。
 *
 * @responsibility Topic／Meeting MCP Protocol境界に必要な入力処理、失敗分類および結果生成を所有する。
 * @trace ARCH-000005
 * @input 宣言された引数だけを受け取る。
 * @returns 宣言された結果型を返す。
 * @precondition 呼出し元が型、IdentityおよびAuthorityの契約を満たす。
 * @postcondition 成功時だけ検証済みの結果を返す。
 * @effect 宣言または注入された依存以外へEffectを発行しない。
 * @failure 不正入力、依存失敗または観測不能を成功へ畳まない。
 * @invariant 入力のIdentity、AuthorityおよびScopeを暗黙に拡張しない。
 * @boundary 呼出し元と本Moduleの局所責務境界。
 * @security 秘密値と未許可情報を出力またはlogへ追加しない。
 * @concurrency 共有状態は宣言された所有者とlifecycleに従う。
 */

function defineTopicMeetingTool(
  name: (typeof MCP_TOPIC_MEETING_TOOLS)[number],
  title: string,
  description: string,
  requiredKeys: readonly string[],
  properties: Readonly<Record<string, unknown>>,
  constraints: Readonly<Record<string, unknown>> = {},
) {
  return Object.freeze({
    name,
    title,
    description,
    annotations: Object.freeze({
      readOnlyHint:
        name === MCP_TOPIC_LIST_TOOL ||
        name === MCP_TOPIC_GET_TOOL ||
        name === MCP_MEETING_LIST_TOOL ||
        name === MCP_MEETING_GET_TOOL,
    }),
    inputSchema: Object.freeze({
      ...constraints,
      type: "object",
      additionalProperties: false,
      required: Object.freeze([...requiredKeys]),
      properties: Object.freeze(properties),
    }),
  });
}

/**
 * Topic／Meeting CRUD Tool Definitionsを固定順で返す。
 *
 * @responsibility 単体の起動対象と共有の明示対象を、同じToolの入力スキーマの差として表す。
 * @trace ARCH-000005
 * @trace ARCH-000013
 * @input repositoryTarget: Repository対象を入口で暗黙化するか、各Callで必須にするかを指定する。
 * @returns 固定順のTopic／Meeting Tool Definition集合。
 * @precondition requiredは、明示対象を現在の認可で解決する処理に接続した場合だけ使用する。
 * @postcondition required時は全ToolのrequiredとpropertiesへrepositoryIdを一回だけ追加する。
 * @effect N/A: 不変Schema Objectを生成するだけである。
 * @failure N/A: 閉じた列挙値だけを受け取る。
 * @invariant Tool名とTopic／Meeting操作意味をTarget方式で変更しない。
 * @boundary MCP Tool DiscoveryとRepository Routing Adapterの境界。
 * @security 明示Repository IDだけでContent Accessを許可しない。
 * @concurrency N/A: 共有状態を持たない同期処理である。
 */
export function getTopicMeetingToolDefinitions(
  repositoryTarget: "implicit" | "required" = "implicit",
) {
  const target =
    repositoryTarget === "required"
      ? Object.freeze({
          repositoryId: { type: "string", pattern: RESOURCE_ID.source },
        })
      : Object.freeze({});
  /**
   * Target方式に応じたrequired Key集合を生成する。
   *
   * @responsibility 共有の明示対象でだけrepositoryIdを各Toolの必須入力にする。
   * @trace ARCH-000005
   * @trace ARCH-000013
   * @input keys: Repository単体Toolが本来要求するKey集合。
   * @returns Target方式を反映した重複のないKey集合。
   * @precondition keysは各Tool固有の固定Keyである。
   * @postcondition 入力順を維持し、Remote時はrepositoryIdを先頭に置く。
   * @effect N/A: 配列を生成するだけである。
   * @failure N/A: 閉じた文字列配列だけを扱う。
   * @invariant Repository単体時のrequired集合を変更しない。
   * @boundary N/A: Tool Schema生成内部で完結する。
   * @security repositoryIdをAuthorityとして扱わない。
   * @concurrency N/A: 共有状態を持たない同期処理である。
   */
  const required = (keys: readonly string[]) =>
    repositoryTarget === "required"
      ? Object.freeze(["repositoryId", ...keys])
      : Object.freeze([...keys]);
  const page = (kind: ProjectOperationRecordKind) => ({
    ...target,
    cursor: TEXT_SCHEMA,
    limit: Object.freeze({
      type: "integer",
      minimum: 1,
      maximum: RECORD_PAGE_LIMIT,
    }),
    query: TEXT_SCHEMA,
    states: Object.freeze({
      type: "array",
      maxItems: 4,
      items: { type: "string", enum: recordListQueryConstraints[kind].states },
    }),
    owner: TEXT_SCHEMA,
    relation: {
      type: "string",
      pattern: recordListQueryConstraints.relatedId.source,
    },
    ...(kind === "meeting" && {
      occurredFrom: {
        type: "string",
        pattern: recordListQueryConstraints.date.source,
      },
      occurredTo: {
        type: "string",
        pattern: recordListQueryConstraints.date.source,
      },
      pendingOnly: { type: "boolean" },
    }),
    sort: { type: "string", enum: recordListQueryConstraints[kind].sorts },
  });
  const record = Object.freeze({ ...target, id: TEXT_SCHEMA });
  const create = Object.freeze({ ...target, markdown: TEXT_SCHEMA });
  const update = Object.freeze({
    ...target,
    id: TEXT_SCHEMA,
    markdown: TEXT_SCHEMA,
  });
  const remove = Object.freeze({
    ...target,
    id: TEXT_SCHEMA,
  });
  const treatOutcome = Object.freeze({
    ...target,
    meetingId: MEETING_ID_SCHEMA,
    outcomeId: Object.freeze({ type: "string", pattern: "^OUT-\\d{3,}$" }),
    disposition: Object.freeze({
      type: "string",
      enum: Object.freeze(["completed", "transferred", "promoted", "rejected"]),
    }),
    owner: TEXT_SCHEMA,
    reviewTrigger: TEXT_SCHEMA,
    targetKind: Object.freeze({
      type: "string",
      enum: Object.freeze(["topic", "change", "owner", "none"]),
    }),
    targetReference: TEXT_SCHEMA,
    treatment: TEXT_SCHEMA,
    completionCondition: TEXT_SCHEMA,
    result: TEXT_SCHEMA,
    closeMeeting: Object.freeze({ type: "boolean" }),
  });
  const promoteTopic = Object.freeze({
    ...target,
    topicId: TOPIC_ID_SCHEMA,
    changeId: Object.freeze({
      type: "string",
      pattern: recordIdPatterns.change.source,
    }),
    reason: TEXT_SCHEMA,
    remainingResponsibility: TEXT_SCHEMA,
  });
  return Object.freeze([
    defineTopicMeetingTool(
      MCP_TOPIC_LIST_TOOL,
      "Topicの一覧",
      "TopicをID順に取得します。",
      required([]),
      page("topic"),
    ),
    defineTopicMeetingTool(
      MCP_TOPIC_GET_TOOL,
      "Topicの取得",
      "Topicを一件取得します。",
      required(["id"]),
      { ...record, id: TOPIC_ID_SCHEMA },
    ),
    defineTopicMeetingTool(
      MCP_TOPIC_CREATE_TOOL,
      "Topic登録",
      "固定Markdownを検証してTopicを登録します。",
      required(["markdown"]),
      create,
    ),
    defineTopicMeetingTool(
      MCP_TOPIC_UPDATE_TOOL,
      "Topic編集",
      "対象Topicを更新し、保存側で次改訂を採番します。",
      required(["id", "markdown"]),
      { ...update, id: TOPIC_ID_SCHEMA },
    ),
    defineTopicMeetingTool(
      MCP_TOPIC_DELETE_TOOL,
      "Topic削除",
      "他の記録から参照されていないTopicを削除します。",
      required(["id"]),
      { ...remove, id: TOPIC_ID_SCHEMA },
    ),
    defineTopicMeetingTool(
      MCP_TOPIC_PROMOTE_TOOL,
      "Topic昇格",
      "実在する採用済みCHGへTopicを接続し、状態・Relation・改訂を同時更新します。",
      required(["topicId", "changeId", "reason", "remainingResponsibility"]),
      promoteTopic,
    ),
    defineTopicMeetingTool(
      MCP_MEETING_LIST_TOOL,
      "Meetingの一覧",
      "MeetingをID順に取得します。",
      required([]),
      page("meeting"),
    ),
    defineTopicMeetingTool(
      MCP_MEETING_GET_TOOL,
      "Meetingの取得",
      "Meetingを一件取得します。",
      required(["id"]),
      { ...record, id: MEETING_ID_SCHEMA },
    ),
    defineTopicMeetingTool(
      MCP_MEETING_CREATE_TOOL,
      "Meeting登録",
      "固定Markdownを検証してMeetingを登録します。",
      required(["markdown"]),
      create,
    ),
    defineTopicMeetingTool(
      MCP_MEETING_UPDATE_TOOL,
      "Meeting編集",
      "対象Meetingを更新し、保存側で次改訂を採番します。",
      required(["id", "markdown"]),
      { ...update, id: MEETING_ID_SCHEMA },
    ),
    defineTopicMeetingTool(
      MCP_MEETING_DELETE_TOOL,
      "Meeting削除",
      "他の記録から参照されていないMeetingを削除します。",
      required(["id"]),
      { ...remove, id: MEETING_ID_SCHEMA },
    ),
    defineTopicMeetingTool(
      MCP_MEETING_TREAT_OUTCOME_TOOL,
      "Meeting Outcome処置",
      "一つのOutcomeを完了・移管・昇格・不採用として処置し、全件処置済みの場合だけMeetingを閉じます。",
      required([
        "meetingId",
        "outcomeId",
        "disposition",
        "owner",
        "reviewTrigger",
        "targetKind",
        "targetReference",
        "treatment",
        "completionCondition",
        "result",
        "closeMeeting",
      ]),
      treatOutcome,
      {
        anyOf: [
          {
            properties: {
              targetKind: { const: "topic" },
              targetReference: TOPIC_ID_SCHEMA,
            },
          },
          {
            properties: {
              targetKind: { const: "change" },
              targetReference: {
                type: "string",
                pattern: recordIdPatterns.change.source,
              },
            },
          },
          { properties: { targetKind: { enum: ["owner", "none"] } } },
        ].map(({ properties }) => ({
          type: "object",
          additionalProperties: false,
          properties: { ...treatOutcome, ...properties },
        })),
      },
    ),
  ]);
}
