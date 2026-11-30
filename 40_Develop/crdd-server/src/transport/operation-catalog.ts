/**
 * RESTの操作IDとMCP Toolが共有する名前・入力契約。
 * @trace ARCH-000012
 * @boundary 宣言のみ。要求処理・認証・認可は所有しない。
 */
import {
  type ProjectOperationRecordKind,
  recordListQueryConstraints,
} from "@qual-lab/crdd-document-model";
import { recordIdPatterns } from "@qual-lab/crdd-document-model/record-identity";
import { RESOURCE_ID } from "../service/identity.ts";
import type { ExecutionDefinitionOperation } from "../service/execution-definition.ts";

/** HTTPのリポジトリ配下に共通の対象セグメント。 */
export const repositoryResourcePath = "/api/repositories/:repositoryId";

export const repositoryFilesRoutes = {
  tree: `${repositoryResourcePath}/worktree/tree`,
  diff: `${repositoryResourcePath}/worktree/diff`,
} as const;

export const repositoryWriteRoutes = [
  {
    method: "post",
    path: `${repositoryResourcePath}/staging`,
    operation: "prepare",
  },
  {
    method: "delete",
    path: `${repositoryResourcePath}/staging`,
    operation: "unprepare",
  },
  {
    method: "post",
    path: `${repositoryResourcePath}/commits`,
    operation: "create_commit",
  },
  {
    method: "post",
    path: `${repositoryResourcePath}/commits/:commitId/push`,
    operation: "push_commit",
  },
] as const;

export const executionMilestonePath = `${repositoryResourcePath}/milestones/:milestoneId`;
export const executionStateRoute = `${repositoryResourcePath}/runs/:requestId`;
const decisionCollection = `${executionMilestonePath}/decisions`;
const decisionResource = `${decisionCollection}/:decisionId`;
export const executionWriteRoutes = [
  {
    action: "start",
    operation: "objective",
    path: `${executionMilestonePath}/runs`,
    summary: "Objectiveを開始する",
  },
  {
    action: "resume",
    operation: "objective",
    path: `${executionStateRoute}/resume`,
    summary: "既存のObjectiveを再開する",
  },
  {
    action: undefined,
    operation: "cancel",
    path: `${executionStateRoute}/cancel`,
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
    path: `${decisionResource}/apply`,
    summary: "判断を明示的に適用する",
  },
  {
    action: "close",
    operation: "decision",
    path: `${decisionResource}/close`,
    summary: "判断を閉鎖する",
  },
] as const;
const definitionBase = executionMilestonePath;

// 一つの定義操作に一つずつHTTPリソースとMCPツールを対応させる。
export const executionDefinitionResources = {
  plan: {
    method: "get",
    path: `${definitionBase}/plan`,
    tool: "crdd.get_execution_plan",
  },
  objectives: {
    method: "get",
    path: `${definitionBase}/objectives`,
    tool: "crdd.list_objectives",
  },
  tasks: {
    method: "get",
    path: `${definitionBase}/tasks`,
    tool: "crdd.list_tasks",
  },
  initialize: {
    method: "post",
    path: `${definitionBase}/definition`,
    tool: "crdd.initialize_execution_definition",
  },
  "plan.save": {
    method: "put",
    path: `${definitionBase}/plan`,
    tool: "crdd.save_execution_plan",
  },
  "objective.create": {
    method: "post",
    path: `${definitionBase}/objectives`,
    tool: "crdd.create_objective",
  },
  "objective.update": {
    method: "patch",
    path: `${definitionBase}/objectives/:objectiveId`,
    tool: "crdd.update_objective",
  },
  "objective.delete": {
    method: "delete",
    path: `${definitionBase}/objectives/:objectiveId`,
    tool: "crdd.delete_objective",
  },
  "task.create": {
    method: "post",
    path: `${definitionBase}/tasks`,
    tool: "crdd.create_task",
  },
  "task.update": {
    method: "patch",
    path: `${definitionBase}/tasks/:taskId`,
    tool: "crdd.update_task",
  },
  "task.delete": {
    method: "delete",
    path: `${definitionBase}/tasks/:taskId`,
    tool: "crdd.delete_task",
  },
} as const satisfies Record<
  ExecutionDefinitionOperation,
  {
    method: "get" | "post" | "put" | "patch" | "delete";
    path: string;
    tool: `crdd.${string}`;
  }
>;
export const workbenchContextPath = "/api/workbench/context";
export const artifactResources = {
  change: `${repositoryResourcePath}/changes/:changeId`,
  owner: `${repositoryResourcePath}/artifacts`,
} as const;

/** 実行系の公開HTTPパス。受付と仕様表示で共用する。 @trace ARCH-000012 */
export const executionActivityRoute = `${repositoryResourcePath}/activity`;
export const aiSelectionRoute = `${repositoryResourcePath}/ai-selection`;
const aiRequestCollection = `${repositoryResourcePath}/ai-requests`;
export const aiRequestReadRoutes = {
  current: `${repositoryResourcePath}/ai-request`,
  detail: `${aiRequestCollection}/:requestId`,
} as const;
/** AI依頼の書込みは、要求本文で操作を選ばない。 */
export const aiRequestWriteRoutes = [
  { method: "post", path: aiRequestCollection, operation: "start" },
  {
    method: "post",
    path: `${aiRequestReadRoutes.detail}/cancel`,
    operation: "cancel",
  },
  { method: "put", path: aiRequestReadRoutes.current, operation: "select" },
] as const;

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

const workspaceBase = repositoryResourcePath;
const workspaceCollection = `${workspaceBase}/workspaces`;
const workspaceItem = `${workspaceCollection}/:workspaceId`;
export const workspaceResources = [
  { method: "get", path: workspaceCollection, operation: "list" },
  { method: "get", path: workspaceItem, operation: "get" },
  { method: "get", path: `${workspaceItem}/inspection`, operation: "inspect" },
  { method: "post", path: workspaceCollection, operation: "create" },
  {
    method: "put",
    path: `${workspaceBase}/selected-workspace`,
    operation: "select",
  },
  { method: "patch", path: workspaceItem, operation: "rename" },
  { method: "post", path: `${workspaceItem}/hold`, operation: "hold" },
  { method: "post", path: `${workspaceItem}/merge`, operation: "merge" },
  { method: "delete", path: workspaceItem, operation: "discard" },
] as const;

export const MCP_WORKSPACE_TOOLS = Object.freeze({
  list: "crdd.list_workspaces",
  get: "crdd.get_workspace",
  inspect: "crdd.inspect_workspace",
  create: "crdd.create_workspace",
  select: "crdd.select_workspace",
  rename: "crdd.rename_workspace",
  hold: "crdd.hold_workspace",
  merge: "crdd.merge_workspace",
  discard: "crdd.discard_workspace",
} as const);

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
