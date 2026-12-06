/**
 * CRDD Serverが既に提供するHTTPインターフェースを記述する。
 * @responsibility 既存のURL、搬送形式、認証条件、失敗の意味をOpenAPIとして公開する。
 * @trace ARCH-000012
 * @boundary 外部のHTTP契約と各Routeの実行・入力検査。
 * @security 実資格、Host情報、非公開Path、MCP Toolの入出力は含めない。
 */

import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createRequire } from "node:module";
import { MILESTONE_ID } from "@qual-lab/crdd-document-model";
import { GIT_OBJECT_ID, RESOURCE_ID, UUID } from "../service/identity.ts";
import {
  workspaceCommitMessageSchema,
  workspaceIndexPathSchema,
} from "../service/repository.ts";
import {
  workspaceDiffFields,
  workspaceRegistrationFields,
  workspaceRegistrationRequired,
} from "../service/workspace-request.ts";
import { matchesRequestHost, setResponseHeaders } from "./api-http.ts";
import { SERVER_HEALTH_CONTRACT, SERVER_HEALTH_PATH } from "./api-types.ts";
import {
  aiSelectionRoute,
  artifactResources,
  EXECUTION_ACTIVITY_TOOL,
  executionActivityRoute,
  getTopicMeetingToolDefinitions,
  MCP_PROJECT_CONTEXT_GET_TOOL,
  MCP_PROJECT_CONTEXT_LIST_TOOL,
  MCP_WORK_ATTEMPT_TOOLS,
  MCP_WORK_DEFINITION_TOOLS,
  MCP_WORKSPACE_TOOLS,
  milestoneReads,
  projectContextRoutes,
  repositoryWriteRoutes,
  topicMeetingResources,
  workDecisionConflictReasons,
  workDecisionListFields,
  workDecisionReadTools,
  workDecisionRequestDescription,
  workDefinitionFields,
  workDefinitionPatchFields,
  workDefinitionResources,
  workMilestoneFilter,
  workObjectiveGraphFields,
  workspaceIgnorePatternSchema,
  workTaskPrerequisites,
} from "./operation-catalog.ts";
import {
  workAttemptIdentity,
  workAttemptResult,
  workObjectiveActions,
  workObjectiveProgress,
  workTaskDetail,
} from "./work-attempt-schema.ts";
import { workContentionOutcome } from "./work-outcome.ts";

const string = { type: "string" } as const;
const boolean = { type: "boolean" } as const;
const integer = { type: "integer", minimum: 0 } as const;
const nullValue = { type: "null" } as const;
const reason = { ...string, pattern: "^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$" };
const gitObjectId = { ...string, pattern: GIT_OBJECT_ID.source };
const resourceId = { ...string, pattern: RESOURCE_ID.source };
const values = (...options: string[]) => ({ type: "string", enum: options });
const nullable = (schema: object) => ({ anyOf: [schema, nullValue] });
const arrayOf = (schema: object) => ({ type: "array", items: schema });
const fields = (
  properties: Record<string, object>,
  optional: readonly string[] = [],
) => ({
  type: "object",
  additionalProperties: false,
  required: Object.keys(properties).filter((key) => !optional.includes(key)),
  properties,
});
const operationForTool = (tool: `crdd.${string}`) => tool.slice("crdd.".length);
const headOperation = (getOperationId: string) => `head_${getOperationId}`;
const aiSelectionReadOperation = "read_ai_selection";
const localAccess = [] as const;
const statusLocation = {
  Location: {
    required: true,
    description: "この要求の状態をGETで確認する同一Server内の相対URL。",
    schema: { type: "string", format: "uri-reference" },
  },
} as const;
const json = {
  description:
    "要求を処理した結果。照会対象の状態と受付後の進行結果は本文で区別する。",
  content: { "application/json": { schema: { type: "object" } } },
};
const apiErrorSchema = (details?: object) =>
  fields({ error: reason, ...(details && { details }) }, ["details"]);
const apiErrorContent = { "application/json": { schema: apiErrorSchema() } };
const errorResponse = (description: string, details?: object) => ({
  description,
  content: details
    ? { "application/json": { schema: apiErrorSchema(details) } }
    : apiErrorContent,
});

const workContentionDetails = fields({
  status: values(workContentionOutcome.value.status),
  reason: values(workContentionOutcome.value.reason),
});
const workRetryAfter = {
  "Retry-After": {
    description:
      "短期のロック競合を確認し、要求の処置を発行していない場合だけ返す。結果不明の再送には使わない。",
    schema: {
      type: "integer",
      const: workContentionOutcome.http.retryAfterSeconds,
    },
  },
};

function workUnavailableResponse(description: string, details: object) {
  return { ...errorResponse(description, details), headers: workRetryAfter };
}

const recordFields = {
  projectId: string,
  state: string,
  revision: integer,
  owner: string,
  title: string,
  summary: string,
};
const blockedRecordWrite = fields(
  {
    status: { const: "blocked" },
    reason,
    record: nullable({
      oneOf: [
        fields({ ...recordFields, topicId: string }),
        fields({
          ...recordFields,
          meetingId: string,
          occurredAt: string,
          pendingOutcomeCount: integer,
        }),
      ],
    }),
    filesystemEffectCount: { type: "integer", enum: [0, 1] },
    relationPaths: arrayOf(string),
  },
  ["relationPaths"],
);

const repositoryActionResult = (status: "blocked" | "unknown", stage = false) =>
  fields(
    {
      status: { const: status },
      reason,
      effectIssued: boolean,
      effectConfirmed: { const: false },
      revisionIdentity: nullable(gitObjectId),
      automaticRetryIssued: { const: false },
      forcePublicationIssued: { const: false },
      ...(stage && { rejectedPath: workspaceIndexPathSchema }),
    },
    ["rejectedPath"],
  );

const aiSelectionSetupFailure = fields({
  status: { const: "blocked" },
  reason: { const: "repository_runtime_data_ignore_registration_blocked" },
  effectIssued: boolean,
  effectStateUnknown: boolean,
  effectConfirmation: values("not_issued", "unknown"),
  cleanupConfirmed: boolean,
  retryAllowed: boolean,
  recoveryReference: nullable(string),
  repositoryPathReported: { const: false },
});
const aiSelectionSaveFailure = fields(
  {
    status: { const: "blocked" },
    snapshot: nullValue,
    reason,
    recoveryId: string,
    setupFailure: aiSelectionSetupFailure,
  },
  ["recoveryId", "setupFailure"],
);
const aiSelectionSaveUnknown = fields(
  {
    status: { const: "unknown" },
    snapshot: nullValue,
    reason,
    publication: values("not_published", "unconfirmed", "confirmed"),
    cleanupConfirmed: boolean,
    recoveryId: nullable(string),
    setupFailure: aiSelectionSetupFailure,
    temporary: nullable(
      fields({
        repositoryBinding: string,
        boundaryIdentity: string,
        relativePath: string,
        identity: nullable(
          fields(
            Object.fromEntries(
              ["dev", "ino", "birthtimeNs", "size", "mtimeNs", "ctimeNs"].map(
                (key) => [key, string],
              ),
            ),
          ),
        ),
        status: { const: "cleanup_unconfirmed" },
      }),
    ),
  },
  ["setupFailure"],
);

const managementFailure = {
  oneOf: [
    fields({
      status: { const: "rejected" },
      reason: values(
        "management_request_rejected",
        "management_revision_conflict",
      ),
    }),
    fields({
      status: { const: "unavailable" },
      reason: { const: "management_operation_unavailable" },
      primaryFailure: reason,
      operationId: string,
      expectedRevision: {
        ...integer,
        description:
          "サーバーが今回の保存の基準に採用した改訂。利用者の入力ではない。",
      },
      observedRevision: nullable(integer),
      publication: values("not_attempted", "unconfirmed", "confirmed"),
      cleanupConfirmed: boolean,
    }),
  ],
};

const readResponses = {
  "200": json,
  "404": {
    description: "現在の対象が見つからない。",
    content: apiErrorContent,
  },
  "503": errorResponse("対象の現在の表現を取得できない。"),
  default: {
    description: "現在の対象・認可・入力を確認できない場合は結果を返さない。",
    content: apiErrorContent,
  },
};
const milestoneVersionId = { ...string, pattern: MILESTONE_ID.source };
const milestoneEntry = fields({
  milestoneId: milestoneVersionId,
  outcome: string,
  foundations: string,
  outOfScope: string,
});
const milestoneReleasePlan = fields({
  state: { const: "available" },
  reason: nullValue,
  projection: fields({
    publishedBaseline: string,
    targetVersion: { ...string, pattern: /^v\d+\.\d+\.\d+$/u.source },
    targetReleaseDate: nullable(string),
    workState: string,
    releaseDecision: string,
    scheduleRisk: string,
    scope: arrayOf(
      fields({ stage: string, scope: string, state: string, owner: string }),
    ),
    dependencies: arrayOf(
      fields({ item: string, state: string, next: string }),
    ),
  }),
});
const currentMilestone = fields({
  repositoryId: resourceId,
  milestone: milestoneEntry,
  state: { const: "current" },
  plan: nullable(milestoneReleasePlan),
});
const milestoneDetail = {
  oneOf: [
    currentMilestone,
    fields({
      repositoryId: resourceId,
      milestone: milestoneEntry,
      state: values("published_baseline", "unspecified"),
      plan: nullValue,
    }),
  ],
};
const headResponses = {
  ...withoutResponseContent(readResponses),
  "200": { description: "取得可能。本文なし。" },
};
const loginRequiredResponse = errorResponse("共有Serverではログインが必要。");
const writeErrors = {
  "400": {
    description: "入力又は要求の受理条件が不成立。",
    content: apiErrorContent,
  },
  "403": {
    description: "現在のアクセス条件又は搬送条件が不成立。",
    content: apiErrorContent,
  },
  "413": { description: "要求本文が上限を超えた。", content: apiErrorContent },
  "415": { description: "対応しないContent-Type。", content: apiErrorContent },
  "503": {
    description: "結果の確定又は安全な返却が不能。再送許可を意味しない。",
    content: apiErrorContent,
  },
  default: {
    description: "操作固有の拒否又は内部失敗。",
    content: apiErrorContent,
  },
};
const sharedWriteErrors = { ...writeErrors, "401": loginRequiredResponse };
const writeResponses = { "200": json, ...sharedWriteErrors };
const executionReadResponses = {
  "200": json,
  "400": writeErrors["400"],
  "401": loginRequiredResponse,
  "403": writeErrors["403"],
  "503": writeErrors["503"],
};
const activityResponses = {
  ...executionReadResponses,
  "200": {
    ...json,
    content: {
      "application/json": {
        schema: fields({
          projectId: resourceId,
          sources: {
            ...arrayOf(fields({ repositoryId: resourceId })),
            minItems: 1,
            maxItems: 1,
          },
          eventState: values("observed", "unknown"),
          eventReason: values(
            "runtime_activity_events_observed",
            "runtime_activity_events_unknown",
          ),
          events: arrayOf(
            fields({
              repositoryId: resourceId,
              eventId: { ...string, pattern: "^execution-[a-f0-9]{64}$" },
              occurredAt: { ...string, format: "date-time" },
              objectiveId: nullable(resourceId),
              taskId: resourceId,
              attemptId: resourceId,
              status: values("completed", "blocked", "cancelled", "unknown"),
              reason: { ...string, minLength: 1, maxLength: 512 },
              cleanupConfirmed: boolean,
              manualRecoveryRequired: boolean,
            }),
          ),
          eventContinuation: nullable({
            ...string,
            pattern: "^[A-Za-z0-9_-]{1,1024}$",
          }),
        }),
      },
    },
  },
  "404": {
    description: "対象リポジトリの実行活動を現在の認可で利用できない。",
    content: apiErrorContent,
  },
};
const aiSelectionReadResponses = {
  ...readResponses,
  "200": {
    description:
      "設定状態、技術カタログ、追加通信先および現在の管理セッションでの保存可否を取得した。通信先の観測不能はnullで表す。",
    content: {
      "application/json": {
        schema: fields({
          canSave: { type: "boolean" },
          selection: fields({
            status: values("available", "missing", "blocked"),
            reason: { anyOf: [string, nullValue] },
            snapshot: { anyOf: [{ type: "object" }, nullValue] },
          }),
          catalog: fields({
            identity: string,
            catalog: {
              type: "object",
              required: ["contract", "models"],
              properties: {
                contract: { const: "crdd/ai-model-catalog" },
                models: arrayOf({ type: "object" }),
              },
            },
          }),
          additionalHosts: {
            anyOf: [
              {
                type: "array",
                maxItems: 32,
                items: { type: "string", maxLength: 253 },
              },
              nullValue,
            ],
          },
        }),
      },
    },
  },
  "400": writeErrors["400"],
  "401": loginRequiredResponse,
  "403": writeErrors["403"],
  "503": errorResponse("設定の現在状態を確認できない。"),
};

type DocumentedResponse = {
  description: string;
  content?: Record<string, object>;
  [field: string]: unknown;
};

type DocumentedOperation = {
  responses: Record<string, DocumentedResponse>;
  [field: string]: unknown;
};

/** HEADは失敗応答も本文を持たない。 */
function withoutResponseContent(responses: Record<string, DocumentedResponse>) {
  return Object.fromEntries(
    Object.entries(responses).map(
      ([status, { content: _content, ...response }]) => [status, response],
    ),
  );
}

/** GETと同じ照会で、本文だけを省くHEADの仕様を組み立てる。 */
function documentGetAndHead<
  T extends {
    operationId: string;
    summary: string;
    responses: Record<string, DocumentedResponse>;
  },
>(get: T) {
  return {
    get,
    head: {
      ...get,
      operationId: headOperation(get.operationId),
      summary: `${get.summary}（本文なし）`,
      responses: withoutResponseContent({
        ...get.responses,
        "200": headResponses["200"],
      }),
    },
  };
}

/** Git書込みは実ルートのメソッド・URLと同じ粒度で公開する。 */
const repositoryWriteDocumentation = repositoryWriteRoutes.reduce<
  Record<string, Record<string, DocumentedOperation>>
>((paths, { method, path, operation }) => {
  const index = operation === "prepare" || operation === "unprepare";
  const fields = index
    ? { path: workspaceIndexPathSchema }
    : operation === "create_commit"
      ? { message: workspaceCommitMessageSchema }
      : {
          destination: string,
          destinationIdentity: { type: "string", pattern: "^[0-9a-f]{64}$" },
          branch: string,
          revisionIdentity: gitObjectId,
          humanConfirmed: { const: true },
        };
  const ids = {
    prepare: operationForTool(MCP_WORKSPACE_TOOLS.stage),
    unprepare: operationForTool(MCP_WORKSPACE_TOOLS.unstage),
    create_commit: operationForTool(MCP_WORKSPACE_TOOLS.commit),
    push_commit: operationForTool(MCP_WORKSPACE_TOOLS.push),
  };
  const summaries = {
    prepare: "指定ファイルをステージ",
    unprepare: "指定ファイルのステージを解除",
    create_commit: "ステージ済み変更をコミット",
    push_commit: "確認済みのコミットを送信",
  };
  const key = path.replace(/:(\w+)/gu, "{$1}");
  paths[key] ??= {};
  paths[key][method] = {
    operationId: ids[operation],
    summary: summaries[operation],
    security: localAccess,
    parameters: [
      ...(operation === "unprepare"
        ? [
            {
              name: "path",
              in: "query",
              required: true,
              schema: workspaceIndexPathSchema,
            },
          ]
        : []),
      ...[...path.matchAll(/:(\w+)/gu)].map(([, name]) => ({
        name,
        in: "path",
        required: true,
        schema:
          name === "workspaceId"
            ? {
                anyOf: [
                  { const: "direct" },
                  workspaceRegistrationFields.workspaceId,
                ],
              }
            : resourceId,
      })),
      {
        name: "X-CRDD-Action-Token",
        in: "header",
        required: true,
        schema: string,
      },
    ],
    ...(operation === "unprepare"
      ? {}
      : {
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema:
                  operation === "push_commit"
                    ? {
                        description:
                          "共有ではコミットIDのみを受け、登録済みoriginに本人の資格で送信する。単体では利用者が確認した送信先を指定する。",
                        oneOf: [
                          {
                            type: "object",
                            additionalProperties: false,
                            required: ["revisionIdentity"],
                            properties: { revisionIdentity: gitObjectId },
                          },
                          {
                            type: "object",
                            additionalProperties: false,
                            required: Object.keys(fields),
                            properties: fields,
                          },
                        ],
                      }
                    : {
                        type: "object",
                        additionalProperties: false,
                        required: Object.keys(fields),
                        properties: fields,
                      },
              },
            },
          },
        }),
    responses: {
      ...writeErrors,
      "401": loginRequiredResponse,
      ...(operation === "create_commit" && {
        "403": errorResponse(
          "書込みは許可されないか、共有の連携資格からコミット名義を確認できない（git_commit_identity_unavailable）。",
        ),
      }),
      "404": errorResponse("対象の作業領域が存在しない。"),
      [operation === "create_commit" ? "201" : "200"]: json,
      "422": errorResponse(
        operation === "prepare"
          ? "Gitが要求された操作を拒否したか、選択範囲に既知の機密情報があった。後者は拒否パスを返し、何もステージしない。"
          : "認可は成立したが、Gitが要求された操作を拒否した。",
        repositoryActionResult("blocked", operation === "prepare"),
      ),
      "503": errorResponse("Git操作の結果を確認できない。", {
        oneOf: [
          repositoryActionResult("unknown"),
          repositoryActionResult("blocked"),
        ],
      }),
      "409": errorResponse(
        operation === "push_commit"
          ? "現在の改訂や上流設定が送信の条件を満たさない。"
          : "同じDirect Workspaceが実行中または他のGit書込みに使用されている。",
        repositoryActionResult("blocked"),
      ),
    },
  };
  return paths;
}, {});

const recordPaths: Record<string, Record<string, DocumentedOperation>> = {};
const recordTools = getTopicMeetingToolDefinitions("required");
const recordAccessResponses = {
  "401": {
    description: "共有の本人確認が成立しない。",
    content: apiErrorContent,
  },
  "404": {
    description: "指定した対象はこの接続から利用できない。",
    content: apiErrorContent,
  },
};
for (const { method, path, kind, operation } of topicMeetingResources) {
  const pathname = path.replace(/:(\w+)/gu, "{$1}");
  const toolName: `crdd.${string}` =
    operation === "treat-outcome"
      ? "crdd.treat_meeting_outcome"
      : `crdd.${operation}_${kind}${operation === "list" ? "s" : ""}`;
  const definition = recordTools.find(({ name }) => name === toolName);
  if (!definition) throw new Error("record_openapi_tool_missing");
  const { properties, required, ...schema } = definition.inputSchema;
  const pathFields = [...path.matchAll(/:(\w+)/gu)].map(
    (match) => match[1] as string,
  );
  const schemaFields: Record<string, unknown> = properties;
  const idField = `${kind}Id`;
  const parameters: object[] = pathFields.map((name) => ({
    name,
    in: "path",
    required: true,
    schema:
      schemaFields[name] ??
      (name === idField ? schemaFields.id : undefined) ??
      string,
  }));
  const excluded = new Set(pathFields);
  if (excluded.has(idField)) excluded.add("id");
  const bodyProperties = Object.fromEntries(
    Object.entries(properties).filter(([field]) => !excluded.has(field)),
  );
  if (method === "get")
    for (const [name, field] of Object.entries(bodyProperties)) {
      if (!field || typeof field !== "object")
        throw new Error("record_openapi_field_invalid");
      parameters.push(query(name, false, field));
    }
  recordPaths[pathname] ??= {};
  recordPaths[pathname][method] = {
    operationId: operationForTool(toolName),
    summary: definition.title,
    description:
      operation === "get"
        ? `${definition.description} 応答のrepositoryIdは本文の情報源、writableは現在の操作可否の表示用であり、書込み時は再認可する。`
        : definition.description,
    security: localAccess,
    parameters,
    ...(method === "get" || method === "delete"
      ? {}
      : {
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  ...schema,
                  properties: bodyProperties,
                  required: required.filter((name) => !excluded.has(name)),
                },
              },
            },
          },
        }),
    responses:
      method === "get"
        ? {
            ...readResponses,
            ...recordAccessResponses,
            "503": {
              description: "現在の文書や公開条件を確認できない。",
              content: apiErrorContent,
            },
          }
        : {
            ...writeErrors,
            ...recordAccessResponses,
            [operation === "create" ? "201" : "200"]: json,
            "409": errorResponse(
              "保存条件または現在の改訂が一致しない。",
              blockedRecordWrite,
            ),
            "503": errorResponse(
              "公開できる保存結果を確認できない。",
              fields({
                status: { const: "unavailable" },
                reason: { const: "record_publication_unconfirmed" },
                effectState: { const: "unknown" },
              }),
            ),
          },
  };
  if (method === "get")
    recordPaths[pathname].head = {
      operationId: headOperation(operationForTool(toolName)),
      summary: `${definition.title}（本文なし）`,
      security: localAccess,
      parameters,
      responses: withoutResponseContent({
        ...headResponses,
        ...recordAccessResponses,
      }),
    };
}

const definitionPaths: Record<string, Record<string, DocumentedOperation>> = {};
const definitionId = {
  type: "string",
  pattern: RESOURCE_ID.source,
};

for (const route of workDefinitionResources) {
  const response = (description: string, schema: object) => ({
    description,
    content: { "application/json": { schema } },
  });
  const pathname = route.path.replace(/:(\w+)/gu, "{$1}");
  if (route.operation === "delete") {
    const task = route.resource === "task";
    definitionPaths[pathname] ??= {};
    definitionPaths[pathname][route.method] = {
      operationId: operationForTool(
        task
          ? MCP_WORK_DEFINITION_TOOLS.deleteTask
          : MCP_WORK_DEFINITION_TOOLS.deleteObjective,
      ),
      summary: task ? "Taskの定義を削除" : "Objectiveと所属Taskを削除",
      description: task
        ? "本文は受け付けない。同一Originと対象への書込み権限が必要。共有配置ではブラウザーセッションも必要。"
        : "現在のObjectiveと所属Taskを削除する。削除中なら残りを処置する。本文は受け付けない。同一Originと書込み権限が必要。共有配置ではブラウザーセッションも必要。",
      security: localAccess,
      parameters: ["repositoryId", task ? "taskId" : "objectiveId"].map(
        (name) => ({
          name,
          in: "path",
          required: true,
          schema: definitionId,
        }),
      ),
      responses: {
        "200": response("定義を削除した。", fields({ id: definitionId })),
        "400": errorResponse("指定したパスが不正、または本文を含む。"),
        "401": errorResponse("共有接続でログインしていない。"),
        "403": errorResponse("現在の権限がない、または要求を許可できない。"),
        "404": errorResponse("対象の定義は存在しない。"),
        "409": errorResponse(
          task
            ? "参照、未完了試行、未閉鎖の判断、または未解決の回復がある。"
            : "進行中の調停、未完了試行・未閉鎖判断・未解決回復、または別Objectiveからの依存がある。",
          fields({
            status: values("blocked"),
            reason: task
              ? values("definition_in_use", "definition_referenced")
              : values("definition_in_use"),
          }),
        ),
        "503": workUnavailableResponse("削除の可否または結果を確認できない。", {
          oneOf: [
            fields(
              {
                status: values("blocked"),
                reason: values("storage_unavailable", "lock_contended"),
              },
              ["reason"],
            ),
            fields(
              {
                status: values("unconfirmed"),
                recoveryId: {
                  type: "string",
                  pattern: "^work-write\\.[a-f0-9]{64}$",
                },
              },
              ["recoveryId"],
            ),
          ],
        }),
      },
    };
    continue;
  }
  if (route.resource === "decision") {
    const list = route.operation === "listDecisions";
    const listFields = workDecisionListFields;
    const basis = fields({ taskId: definitionId, attemptId: definitionId });
    const target = fields({ kind: listFields.targetKind, id: definitionId });
    const decision = fields(
      {
        id: listFields.cursor,
        kind: values("continuation", "acceptance"),
        target,
        basis,
        question: { type: "string" },
        status: listFields.status,
        requestedAt: { type: "string", format: "date-time" },
        answer: {
          anyOf: [
            { type: "null" },
            fields(
              {
                selectedOption: values(
                  "resume",
                  "cancel",
                  "accept",
                  "return",
                  "wait",
                ),
                comment: { type: ["string", "null"] },
                answeredAt: { type: "string", format: "date-time" },
                evidence: {
                  type: "array",
                  items: fields({
                    taskId: definitionId,
                    attemptId: definitionId,
                    evidenceId: definitionId,
                  }),
                },
              },
              ["evidence"],
            ),
          ],
        },
        appliedAt: { type: "string", format: "date-time" },
        closedAt: { type: "string", format: "date-time" },
        closeReason: { type: "string" },
      },
      ["answer", "appliedAt", "closedAt", "closeReason"],
    );
    definitionPaths[pathname] ??= {};
    if (route.method === "post") {
      const create = route.operation === "requestDecision";
      const success = response(
        create ? "本人の判断を登録した。" : "本人の判断を更新した。",
        decision,
      );
      definitionPaths[pathname].post = {
        operationId: operationForTool(route.tool),
        summary: route.title,
        ...(create && { description: workDecisionRequestDescription }),
        security: localAccess,
        parameters: [
          {
            in: "path",
            name: "repositoryId",
            required: true,
            schema: definitionId,
          },
          ...(!create
            ? [
                {
                  in: "path",
                  name: "decisionId",
                  required: true,
                  schema: listFields.cursor,
                },
              ]
            : []),
          {
            name: "X-CRDD-Action-Token",
            in: "header",
            required: true,
            schema: string,
          },
        ],
        requestBody: {
          required: true,
          content: { "application/json": { schema: route.schema } },
        },
        responses: {
          [create ? "201" : "200"]: create
            ? { ...success, headers: statusLocation }
            : success,
          ...(create && {
            "200": response("既存のレビュー継続判断を返した。", decision),
          }),
          "400": errorResponse("判断の入力が不正。"),
          "401": loginRequiredResponse,
          "403": errorResponse("現在の権限がない。"),
          "404": errorResponse("確認できる判断または対象がない。"),
          "409": errorResponse(
            "対象の状態または判断の状態が適用条件に合わない。",
            fields({
              status: values("blocked"),
              reason: values(...workDecisionConflictReasons),
            }),
          ),
          "413": errorResponse("本文が上限を超えた。"),
          "415": errorResponse("本文はJSONのみ。"),
          "503": workUnavailableResponse(
            "一時的なロック競合、または判断の保存・適用を確認できない。",
            {
              oneOf: [
                workContentionDetails,
                fields(
                  {
                    status: values("unconfirmed"),
                    decisionId: listFields.cursor,
                    recoveryId: string,
                  },
                  ["decisionId", "recoveryId"],
                ),
              ],
            },
          ),
        },
      };
      continue;
    }
    Object.assign(
      definitionPaths[pathname],
      documentGetAndHead({
        operationId: operationForTool(workDecisionReadTools[route.operation]),
        summary: list ? "判断の一覧を取得" : "判断を取得",
        security: localAccess,
        parameters: [
          {
            in: "path",
            name: "repositoryId",
            required: true,
            schema: definitionId,
          },
          ...(list
            ? Object.entries(listFields).map(([name, schema]) => ({
                in: "query",
                name,
                schema,
                ...(name === "targetKind" || name === "targetId"
                  ? { description: "対象を絞る場合は種類とIDを両方指定する。" }
                  : {}),
              }))
            : [
                {
                  in: "path",
                  name: "decisionId",
                  required: true,
                  schema: listFields.cursor,
                },
              ]),
        ],
        responses: {
          "200": response(
            list ? "取得できる判断と次ページ。" : "本人の判断。",
            list
              ? fields({
                  decisions: { type: "array", items: decision },
                  continuation: {
                    anyOf: [listFields.cursor, { type: "null" }],
                  },
                })
              : decision,
          ),
          "400": errorResponse("照会の入力が不正。"),
          "401": loginRequiredResponse,
          "403": errorResponse("現在の権限がない。"),
          ...(!list && { "404": errorResponse("確認できる判断がない。") }),
          "503": errorResponse("判断を観測できない。"),
        },
      }),
    );
    continue;
  }
  const parameters = [...pathname.matchAll(/\{(\w+)\}/gu)].map(([, name]) => ({
    name,
    in: "path",
    required: true,
    schema:
      name === "workspaceId"
        ? route.operation === "workspaceDetails" ||
          route.operation === "updateWorkspace" ||
          route.operation === "registeredWorkspaceChanges" ||
          route.operation === "workspaceGitStatus" ||
          route.operation === "registeredWorkspaceTree" ||
          route.operation === "registeredWorkspaceFile" ||
          route.operation === "listWorkspaceIgnores" ||
          route.operation === "checkWorkspaceIgnore" ||
          route.operation === "addWorkspaceIgnore" ||
          route.operation === "removeWorkspaceIgnore" ||
          route.operation === "registeredWorkspaceDiff"
          ? workAttemptIdentity.workspaceId
          : { type: "string", pattern: UUID.source }
        : definitionId,
  }));
  if (route.operation === "workspaceGitStatus") {
    const paths = arrayOf(string);
    definitionPaths[pathname] ??= {};
    Object.assign(
      definitionPaths[pathname],
      documentGetAndHead({
        operationId: "get_workspace_status",
        summary: "選択した作業領域の変更状態と公開先を取得",
        parameters,
        responses: {
          ...readResponses,
          "400": writeErrors["400"],
          "401": loginRequiredResponse,
          "403": writeErrors["403"],
          "200": {
            description: "選択された作業領域の状態を観測できた。",
            content: {
              "application/json": {
                schema: fields({
                  repositoryId: resourceId,
                  workspaceId: workAttemptIdentity.workspaceId,
                  kind: { const: "status" },
                  worktree: fields({
                    state: { const: "available" },
                    reason: nullValue,
                    changeSet: fields({
                      contract: string,
                      contractRevision: { type: "integer" },
                      revisionChanges: paths,
                      preparedChanges: paths,
                      workingChanges: paths,
                      unregisteredPaths: paths,
                      observationComplete: { const: true },
                      repositoryPathReported: { const: false },
                    }),
                    publicationTarget: fields({
                      status: values("available", "not_configured", "unknown"),
                      reason: string,
                      destination: nullable(string),
                      destinationIdentity: nullable({
                        type: "string",
                        pattern: "^[0-9a-f]{64}$",
                      }),
                      branch: nullable(string),
                      localBranch: nullable(string),
                      revisionIdentity: nullable({
                        type: "string",
                        pattern: GIT_OBJECT_ID.source,
                      }),
                    }),
                  }),
                }),
              },
            },
          },
        },
      }),
    );
    continue;
  }
  if (
    route.operation === "workspaceDetails" ||
    route.operation === "updateWorkspace"
  ) {
    const rename = route.operation === "updateWorkspace";
    const workspace = fields({
      workspaceId: workAttemptIdentity.workspaceId,
      name: workspaceRegistrationFields.name,
    });
    const operation = {
      operationId: operationForTool(
        MCP_WORKSPACE_TOOLS[rename ? "update" : "get"],
      ),
      summary: rename ? "作業領域を改名" : "作業領域の表示名を取得",
      security: localAccess,
      parameters,
      responses: {
        "200": response(
          rename
            ? "表示名の保存を確定した。"
            : "登録済みのIDと表示名を取得した。",
          rename ? fields({ status: values("renamed"), workspace }) : workspace,
        ),
        "400": errorResponse("作業領域IDまたは入力が不正。"),
        "401": loginRequiredResponse,
        "403": errorResponse("現在の権限がない。"),
        "404": errorResponse("指定した作業領域がない。"),
        ...(rename && {
          "409": errorResponse(
            "作業領域を実行中、または破棄中。",
            fields({
              status: values("blocked"),
              reason: values("workspace_busy", "workspace_discard_pending"),
            }),
          ),
          "413": errorResponse("受信上限は16KiB。"),
          "415": errorResponse("本文はJSONのみ。"),
        }),
        "503": errorResponse(
          "作業領域の観測または保存結果を確認できない。",
          rename
            ? fields({
                status: values("unconfirmed"),
                reason: values("workspace_unavailable"),
                workspaceId: workAttemptIdentity.workspaceId,
              })
            : fields({
                status: values("blocked"),
                reason: values("workspace_unavailable"),
              }),
        ),
      },
    };
    definitionPaths[pathname] ??= {};
    Object.assign(
      definitionPaths[pathname],
      rename
        ? {
            patch: {
              ...operation,
              requestBody: {
                required: true,
                content: {
                  "application/json": {
                    schema: fields({ name: workspaceRegistrationFields.name }),
                  },
                },
              },
            },
          }
        : documentGetAndHead(operation),
    );
    continue;
  }
  if (route.operation === "mergeRegisteredWorkspace") {
    const oid = { type: "string", pattern: GIT_OBJECT_ID.source };
    definitionPaths[pathname] ??= {};
    definitionPaths[pathname].post = {
      operationId: "merge_workspace",
      summary: "登録済み作業領域のコミットを正本へマージ",
      description:
        "同一Originと書込み認可が必要。順番待ちや事前シミュレーションをせず、Gitの競合状態は残す。",
      security: localAccess,
      parameters,
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: fields({ sourceCommit: oid }) },
        },
      },
      responses: {
        "200": {
          description:
            "マージを確認したか、同じコミットは既に取り込まれている。",
          content: {
            "application/json": {
              schema: fields({
                status: values("merged", "already_integrated"),
                sourceCommit: oid,
                head: oid,
                workspaceId: { type: "string", pattern: UUID.source },
              }),
            },
          },
        },
        "400": errorResponse("入力が不正。"),
        "401": errorResponse("共有でログインしていない。"),
        "403": errorResponse("現在の書込み権限がない。"),
        "404": errorResponse("登録済みの独立作業領域がない。"),
        "409": errorResponse(
          "作業領域が使用中、対象が変わった、またはマージが競合した。",
          fields({
            status: values("blocked"),
            reason: values(
              "workspace_busy",
              "commit_merge_source_changed",
              "commit_merge_target_changed",
              "commit_merge_in_progress",
              "commit_merge_conflict",
              "commit_merge_driver_unsupported",
            ),
          }),
        ),
        "413": errorResponse("受信上限は4MiB。"),
        "415": errorResponse("本文はJSONのみ。"),
        "503": errorResponse("Gitの処置又は結果を確認できない。"),
      },
    };
    continue;
  }
  if (route.operation === "registeredWorkspaceTree") {
    definitionPaths[pathname] = documentGetAndHead({
      operationId: operationForTool(MCP_WORKSPACE_TOOLS.tree),
      summary: "指定した作業領域のファイルツリーを取得",
      description:
        "ignored=trueではGitが除外した未追跡の名前を返します。本文は取得できず、通常ツリーの継続カーソルと共用できません。",
      security: localAccess,
      parameters: [
        ...parameters,
        query("directory"),
        query("cursor"),
        query("ignored", false, boolean),
      ],
      responses: {
        "200": response(
          "同じ作業領域の直下の一覧。",
          fields({
            kind: values("tree"),
            workspaceId: workAttemptIdentity.workspaceId,
            tree: fields({
              directory: string,
              nextCursor: nullable(string),
              entries: arrayOf(
                fields({
                  path: string,
                  name: string,
                  kind: values("directory", "file"),
                  prepared: boolean,
                  working: boolean,
                  unregistered: boolean,
                }),
              ),
            }),
          }),
        ),
        "400": errorResponse("照会の入力が不正。"),
        "401": loginRequiredResponse,
        "403": errorResponse("現在の権限がない。"),
        "404": errorResponse("指定した作業領域またはディレクトリがない。"),
        "503": errorResponse("指定した作業領域を観測できない。"),
      },
    });
    continue;
  }
  if (
    route.operation === "listWorkspaceIgnores" ||
    route.operation === "checkWorkspaceIgnore" ||
    route.operation === "addWorkspaceIgnore" ||
    route.operation === "removeWorkspaceIgnore"
  ) {
    const kind =
      route.operation === "listWorkspaceIgnores"
        ? "ignoreList"
        : route.operation === "checkWorkspaceIgnore"
          ? "ignoreCheck"
          : route.operation === "addWorkspaceIgnore"
            ? "ignoreAdd"
            : "ignoreRemove";
    const read = kind === "ignoreList" || kind === "ignoreCheck";
    const schema =
      kind === "ignoreList"
        ? fields({ status: values("available"), patterns: arrayOf(string) })
        : kind === "ignoreCheck"
          ? fields({
              status: values("available"),
              path: workspaceIndexPathSchema,
              ignored: boolean,
              match: nullable(
                fields({
                  section: nullable(values("user", "standard")),
                  pattern: string,
                  line: { type: "integer", minimum: 1 },
                }),
              ),
              blockedByParent: nullable(workspaceIndexPathSchema),
            })
          : fields({ status: values("completed"), changed: boolean });
    const operation = {
      operationId: operationForTool(MCP_WORKSPACE_TOOLS[kind]),
      summary: {
        ignoreList: "利用者の除外パターンを一覧",
        ignoreCheck: "パスの除外理由を取得",
        ignoreAdd: "利用者の除外パターンを追加",
        ignoreRemove: "利用者の除外パターンを削除",
      }[kind],
      security: localAccess,
      parameters:
        kind === "ignoreCheck"
          ? [...parameters, query("path", true, workspaceIndexPathSchema)]
          : parameters,
      responses: {
        "200": response("作業領域の除外操作の結果。", schema),
        "400": writeErrors["400"],
        "401": loginRequiredResponse,
        "403": errorResponse(
          "現在の権限がない、または保護対象を除外から戻す指定。",
        ),
        "404": errorResponse("対象の作業領域がない。"),
        "409": errorResponse(
          ".gitignoreに管理区画がない、または作業領域を実行中。",
        ),
        ...(!read && { "413": writeErrors["413"], "415": writeErrors["415"] }),
        "503": read
          ? errorResponse("除外状態を確認できない。")
          : workUnavailableResponse(
              "一時的なロック競合、または除外状態を確認できない。",
              {
                oneOf: [
                  workContentionDetails,
                  fields({
                    status: values("blocked"),
                    reason: values("workspace_ignore_unconfirmed"),
                  }),
                ],
              },
            ),
      },
    };
    definitionPaths[pathname] ??= {};
    if (read)
      Object.assign(definitionPaths[pathname], documentGetAndHead(operation));
    else
      Object.assign(definitionPaths[pathname], {
        [route.method]: {
          ...operation,
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: fields({ pattern: workspaceIgnorePatternSchema }),
              },
            },
          },
        },
      });
    continue;
  }
  if (route.operation === "registeredWorkspaceFile") {
    definitionPaths[pathname] = documentGetAndHead({
      operationId: operationForTool(MCP_WORKSPACE_TOOLS.file),
      summary: "指定した作業領域のファイル本文を取得",
      description:
        "ツリーと同じ追跡済み・未追跡ファイルを対象とし、.gitと.crddの配下や機密を含む本文は公開しません。",
      security: localAccess,
      parameters: [
        ...parameters,
        query("path", true, workspaceIndexPathSchema),
      ],
      responses: {
        "200": response(
          "選択した作業ファイルの現在の本文。",
          fields({
            kind: values("file"),
            workspaceId: workAttemptIdentity.workspaceId,
            path: workspaceIndexPathSchema,
            encoding: values("utf-8", "base64"),
            content: string,
          }),
        ),
        "400": errorResponse("照会の入力が不正。"),
        "401": loginRequiredResponse,
        "403": errorResponse("現在の権限がない、または本文を公開できない。"),
        "404": errorResponse("対象がない、またはツリーの読取り範囲外。"),
        "503": errorResponse("対象や内容を確認できない。"),
      },
    });
    continue;
  }
  if (
    route.operation === "registeredWorkspaceChanges" ||
    route.operation === "registeredWorkspaceDiff"
  ) {
    const diff = route.operation === "registeredWorkspaceDiff";
    const operationId = operationForTool(
      MCP_WORKSPACE_TOOLS[diff ? "diff" : "changes"],
    );
    const { comparison, path } = workspaceDiffFields;
    const oid = { type: "string", pattern: GIT_OBJECT_ID.source };
    const paths = { type: "array", items: path };
    const requestParameters = diff
      ? [
          ...parameters,
          query("comparison", true, comparison),
          query("path", true, path),
        ]
      : parameters;
    const baseFields = {
      workspaceId: workAttemptIdentity.workspaceId,
      head: oid,
    };
    const schema = diff
      ? {
          oneOf: [
            fields({
              ...baseFields,
              kind: values("diff"),
              comparison: values("working", "committed"),
              baseCommit: oid,
              path,
              binary: { type: "boolean" },
              patch: { type: "string" },
            }),
            fields({
              ...baseFields,
              kind: values("diff"),
              comparison: { const: "staging" },
              repositoryId: resourceId,
              path,
              stagedPatch: string,
              unstagedPatch: string,
              untracked: { type: "boolean" },
            }),
          ],
        }
      : fields({
          ...baseFields,
          kind: values("changes"),
          primaryHead: oid,
          baseCommit: oid,
          committedPaths: paths,
          stagedPaths: paths,
          workingPaths: paths,
          untrackedPaths: paths,
        });
    const responses = {
      "200": {
        description: "Gitから観測した差分を取得した。",
        content: { "application/json": { schema } },
      },
      "400": errorResponse("対象ID、パス、比較方法が不正。"),
      "401": errorResponse("共有でログインしていない。"),
      "403": errorResponse("現在の読取り権限がない。"),
      "404": errorResponse("指定した対象またはコミット済みの差分がない。"),
      "503": errorResponse(
        "現在の作業領域・認可・差分を確認できない。",
        fields({
          status: values("blocked"),
          reason: values("workspace_unavailable"),
        }),
      ),
    };
    const shared = {
      parameters: requestParameters,
      security: localAccess,
      description:
        "共有では対象リポジトリの現在の読取り権限が必要。Directは自身のHEAD、Isolationのコミット済み差分は正本との共通祖先を基準とする。",
    };
    definitionPaths[pathname] ??= {};
    definitionPaths[pathname].get = {
      ...shared,
      operationId,
      summary: diff
        ? "登録済み作業領域のファイル差分を取得"
        : "登録済み作業領域の変更を一覧",
      responses,
    };
    definitionPaths[pathname].head = {
      ...shared,
      operationId: headOperation(operationId),
      summary: "差分の照会可否を本文なしで確認",
      responses: withoutResponseContent(responses),
    };
    continue;
  }
  if (
    route.operation === "createWorkspace" ||
    route.operation === "deleteWorkspace"
  ) {
    const create = route.operation === "createWorkspace";
    const workspaceId = { type: "string", pattern: UUID.source };
    definitionPaths[pathname] ??= {};
    definitionPaths[pathname][route.method] = {
      operationId: operationForTool(
        MCP_WORKSPACE_TOOLS[create ? "create" : "delete"],
      ),
      summary: create ? "独立作業領域を作成" : "独立作業領域を削除",
      description: create
        ? "既存の単体・共有認可と同一Originが必要。Directは操作しない。"
        : "既存の単体・共有認可と同一Originが必要。Directは操作しない。作成の中断後は、対象を確認できる場合だけ削除できる。削除の中断後は同じDELETEを送る。",
      security: localAccess,
      parameters,
      ...(create && {
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                ...fields(workspaceRegistrationFields),
                required: workspaceRegistrationRequired,
              },
            },
          },
        },
      }),
      responses: {
        [create ? "201" : "200"]: {
          description: "作業領域の処置と保存が確定した。",
          content: {
            "application/json": {
              schema: fields({
                status: values(create ? "created" : "discarded"),
                workspaceId,
              }),
            },
          },
        },
        "400": errorResponse("本文または対象IDが不正。"),
        "401": errorResponse("共有でログインしていない。"),
        "403": errorResponse("現在の権限がない。"),
        ...(!create && {
          "404": errorResponse("対象の独立作業領域がない。"),
        }),
        ...(create && {
          "413": errorResponse("受信上限は16KiB。"),
          "415": errorResponse("本文はJSONのみ。"),
        }),
        "409": errorResponse(
          "作業領域を使用中、または確定した前提の拒否。",
          fields({
            status: values("blocked"),
            reason: values(
              "workspace_exists",
              ...(create ? ["workspace_discard_pending"] : []),
              "workspace_busy",
              "workspace_materials_retained",
              "workspace_creation_confirmation_required",
              "workspace_creation_branch_head_changed",
            ),
          }),
        ),
        "503": workUnavailableResponse(
          "一時的なロック競合、または保存・Gitの処置や結果を確認できない。",
          {
            oneOf: [
              workContentionDetails,
              {
                ...fields({
                  status: values("unconfirmed"),
                  reason: values("workspace_unavailable"),
                  workspaceId,
                  ...(create && {
                    recoveryId: {
                      type: "string",
                      pattern: "^work-write\\.[a-f0-9]{64}$",
                    },
                  }),
                }),
                required: ["status", "reason", "workspaceId"],
              },
            ],
          },
        ),
      },
    };
    continue;
  }
  const body =
    route.resource === "task"
      ? workDefinitionFields.task
      : workDefinitionFields.objective;
  const read = route.method === "get";
  const update = route.operation === "update";
  const list = route.operation === "list";
  const workspaceList = list && route.resource === "workspace";
  const objectiveList = list && route.resource === "objective";
  const taskList = list && route.resource === "task";
  const objectiveProgress = route.operation === "progress";
  const objectivePause = route.operation === "pauseObjective";
  const objectiveResume = route.operation === "resumeObjective";
  const objectiveEnd = route.operation === "endObjective";
  const objectiveStart = "objective" in route && route.operation === "start";
  const attemptAdmission = route.operation === "start";
  const operationId = objectiveStart
    ? MCP_WORK_ATTEMPT_TOOLS.startObjective.slice("crdd.".length)
    : workspaceList
      ? operationForTool(MCP_WORKSPACE_TOOLS.list)
      : objectiveList
        ? operationForTool(MCP_WORK_DEFINITION_TOOLS.listObjectives)
        : taskList
          ? operationForTool(MCP_WORK_DEFINITION_TOOLS.listTasks)
          : route.resource === "attempt"
            ? MCP_WORK_ATTEMPT_TOOLS[route.operation].slice("crdd.".length)
            : operationForTool(
                update
                  ? route.resource === "task"
                    ? MCP_WORK_DEFINITION_TOOLS.updateTask
                    : MCP_WORK_DEFINITION_TOOLS.updateObjective
                  : route.resource === "task"
                    ? read
                      ? MCP_WORK_DEFINITION_TOOLS.getTask
                      : MCP_WORK_DEFINITION_TOOLS.createTask
                    : read
                      ? MCP_WORK_DEFINITION_TOOLS.getObjective
                      : MCP_WORK_DEFINITION_TOOLS.createObjective,
              );
  const blockedAttempt = fields({ status: values("blocked"), reason });
  const unconfirmedAttempt = {
    ...fields(
      {
        status: values("unconfirmed"),
        reason,
        recoveryId: { type: "string", pattern: "^work-write\\.[a-f0-9]{64}$" },
        taskId: definitionId,
        attemptId: definitionId,
      },
      ["reason", "recoveryId", "taskId", "attemptId"],
    ),
    dependentRequired: { taskId: ["attemptId"], attemptId: ["taskId"] },
  };
  const attemptFailure = route.resource === "attempt";
  const blockedDefinition = fields(
    {
      status: values("blocked"),
      reason: read
        ? values("storage_unavailable")
        : values("storage_unavailable", "lock_contended"),
    },
    ["reason"],
  );
  const unconfirmedDefinition = fields(
    {
      status: values("unconfirmed"),
      recoveryId: { type: "string", pattern: "^work-write\\.[a-f0-9]{64}$" },
    },
    ["recoveryId"],
  );
  const responses = {
    "400": errorResponse("パス・問い合わせ・本文が不正。"),
    "401": errorResponse("共有接続でログインしていない。"),
    "403": errorResponse("現在の権限がない、または要求を許可できない。"),
    "503": (read ? errorResponse : workUnavailableResponse)(
      "書込みの一時的なロック競合、または現在の状態や処置結果を確認できない。",
      attemptFailure
        ? { oneOf: [blockedAttempt, unconfirmedAttempt] }
        : read
          ? blockedDefinition
          : { oneOf: [blockedDefinition, unconfirmedDefinition] },
    ),
    ...(read
      ? {
          "200": response(
            workspaceList
              ? "登録済み作業領域のIDと表示名を返す。実行可能性と待機行列の内容は含まない。"
              : objectiveList
                ? "Objectiveの選択用の要約をID順に返す。Task・Queueの状態は含めない。"
                : taskList
                  ? "TaskをID順に返す。所属ObjectiveのID以外に定義・試行・Queueの内容は含めない。"
                  : objectiveProgress
                    ? "Objectiveの調停状態、現在の調停に属するTaskの試行と確認済みの中断観測を返す。"
                    : route.resource === "attempt"
                      ? "Task試行の保存状態と確認済みの中断観測。待機行列への登録、外部実行先の起動、回復状態は保証しない。"
                      : route.resource === "objective"
                        ? "保存済みのObjective定義と、現在案内できる調停操作。"
                        : "保存済みのTask定義と新規試行の案内。作業領域の選択後に受付可否を判定し、実行・回復状態は含めない。",
            workspaceList
              ? fields({
                  workspaces: {
                    type: "array",
                    maxItems: 50,
                    items: fields({
                      workspaceId: workAttemptIdentity.workspaceId,
                      name: workspaceRegistrationFields.name,
                    }),
                  },
                  continuation: {
                    anyOf: [workAttemptIdentity.workspaceId, { type: "null" }],
                  },
                })
              : objectiveList
                ? fields({
                    objectives: {
                      type: "array",
                      maxItems: 50,
                      items: {
                        oneOf: [
                          fields(
                            {
                              objectiveId: definitionId,
                              coordinationState: values(
                                "idle",
                                "waiting",
                                "running",
                                "paused",
                                "ended",
                              ),
                              workspaceId: {
                                anyOf: [
                                  workAttemptIdentity.workspaceId,
                                  { type: "null" },
                                ],
                              },
                              milestoneId: milestoneVersionId,
                            },
                            ["milestoneId"],
                          ),
                          fields({
                            objectiveId: definitionId,
                            deleting: { const: true },
                          }),
                        ],
                      },
                    },
                    continuation: { anyOf: [definitionId, { type: "null" }] },
                  })
                : taskList
                  ? fields({
                      tasks: {
                        type: "array",
                        maxItems: 50,
                        items: fields({
                          taskId: definitionId,
                          objectiveId: {
                            anyOf: [definitionId, { type: "null" }],
                          },
                        }),
                      },
                      continuation: { anyOf: [definitionId, { type: "null" }] },
                    })
                  : objectiveProgress
                    ? workObjectiveProgress
                    : route.resource === "attempt"
                      ? workAttemptResult
                      : route.resource === "task"
                        ? workTaskDetail
                        : fields({
                            kind: values(route.resource),
                            ...body,
                            ...(route.resource === "objective" &&
                              workObjectiveGraphFields),
                            ...(route.resource === "objective" && {
                              availableActions: workObjectiveActions,
                            }),
                          }),
          ),
          ...(!list && {
            "404": errorResponse(
              route.resource === "attempt" && !objectiveProgress
                ? "対象のTaskまたはAttemptは存在しない。"
                : "対象の定義は存在しない。",
            ),
          }),
        }
      : {
          "413": errorResponse("受信上限は4MiB。"),
          "415": errorResponse("JSONのContent-Typeが必要。"),
          ...(objectiveResume
            ? {
                "202": {
                  ...response(
                    "保存済み調停の継続を受け付けた。試行の起動・完了は保証しない。",
                    fields({ status: values("continuation_accepted") }),
                  ),
                  headers: {
                    Location: {
                      description: "同じObjectiveの進捗照会先。",
                      schema: { type: "string" },
                    },
                  },
                },
                "404": errorResponse("対象のObjectiveは存在しない。"),
                "409": errorResponse(
                  "現在の調停は継続できない。",
                  blockedAttempt,
                ),
              }
            : objectivePause || objectiveEnd
              ? {
                  "200": response(
                    objectiveEnd
                      ? "調停を終了し、作業領域の所有を解放した。Taskの結果と成果の受入は変更しない。"
                      : "Objectiveの調停を一時停止した。引渡し済みの試行は取り消さない。",
                    fields({
                      status: values("saved"),
                      state: values(objectiveEnd ? "ended" : "paused"),
                    }),
                  ),
                  "404": errorResponse("対象のObjectiveは存在しない。"),
                  "409": errorResponse(
                    objectiveEnd
                      ? "未完了の試行がある、または作業領域が使用中。"
                      : "現在の調停は一時停止できない。",
                    blockedAttempt,
                  ),
                }
              : route.operation === "cancel"
                ? {
                    "202": {
                      ...response(
                        "同じ実行中の試行へ取消を通知した。停止・回収の確定は状態照会で確認する。",
                        fields({
                          status: values("cancellation_requested"),
                          taskId: definitionId,
                          attemptId: definitionId,
                        }),
                      ),
                      headers: {
                        Location: {
                          schema: { type: "string" },
                          description: "同じTask・Attemptの状態照会先。",
                        },
                      },
                    },
                    "200": response(
                      "待機中又は停止確認済みの単発試行を取り消した。外部実行先を停止しない。",
                      fields({
                        status: values("cancelled"),
                        taskId: definitionId,
                        attemptId: definitionId,
                      }),
                    ),
                    "404": errorResponse(
                      "対象のTaskまたはAttemptは存在しない。",
                    ),
                    "409": errorResponse(
                      "待機中のObjective由来試行、現在の取消先を確認できない引渡し済み試行、別結果で終端、又は処置競合。",
                      blockedAttempt,
                    ),
                  }
                : attemptAdmission
                  ? {
                      "202": {
                        ...response(
                          objectiveStart
                            ? "Objectiveの先頭Task・Attemptを待機行列に登録した。Objectiveの進捗や完了は保証しない。"
                            : "Task試行を待機行列へ登録した。同じ作業領域へ未引渡しの試行を再搬送した場合は同じ試行IDと resumed: true を返す。実行先の起動・完了は保証しない。",
                          fields(
                            {
                              status: values("queued"),
                              taskId: definitionId,
                              attemptId: definitionId,
                              ...(!objectiveStart && {
                                resumed: { const: true },
                              }),
                            },
                            ["resumed"],
                          ),
                        ),
                        headers: statusLocation,
                      },
                      "404": errorResponse(
                        objectiveStart
                          ? "対象のObjectiveは存在しない。"
                          : "対象のTaskまたはAttemptは存在しない。",
                      ),
                      "409": errorResponse(
                        "他の試行を使用中、または現在の状態が受付条件に合わない。",
                        blockedAttempt,
                      ),
                    }
                  : update
                    ? {
                        "200": response(
                          "送信した定義項目だけを更新した。",
                          fields({ id: definitionId }),
                        ),
                        "404": errorResponse("対象の定義は存在しない。"),
                        "409": errorResponse(
                          "未完了の試行または開始済みの調停が定義を使用している。",
                          fields({
                            status: values("blocked"),
                            reason: values("definition_in_use"),
                          }),
                        ),
                      }
                    : {
                        "201": {
                          ...response(
                            "定義を作成した。最初のObjective・単発Taskの場合は必要な保存領域も準備する。",
                            fields({ id: definitionId }),
                          ),
                          headers: statusLocation,
                        },
                        "409": errorResponse(
                          "既に定義がある、または所属・依存先を確認できない。",
                          fields({
                            status: values("blocked"),
                            reason: values(
                              "already_exists",
                              "membership_unconfirmed",
                              "definition_in_use",
                            ),
                          }),
                        ),
                      }),
        }),
  };
  const requestParameters = list
    ? [
        ...parameters,
        query(
          "cursor",
          false,
          workspaceList ? workAttemptIdentity.workspaceId : definitionId,
        ),
        query("limit", false, {
          type: "integer",
          minimum: 1,
          maximum: 50,
          default: 20,
        }),
        ...(!workspaceList
          ? [query("milestoneId", false, workMilestoneFilter)]
          : []),
      ]
    : parameters;
  definitionPaths[pathname] ??= {};
  definitionPaths[pathname][route.method] = {
    operationId,
    summary: workspaceList
      ? "作業領域の一覧を取得"
      : objectiveList
        ? "実行目標（Objective）の一覧を取得"
        : objectiveProgress
          ? "Objectiveの調停と試行の進捗を取得"
          : objectiveResume
            ? "Objectiveの調停の継続を受け付ける"
            : objectiveEnd
              ? "Objectiveの調停を終了"
              : objectivePause
                ? "Objectiveの調停を一時停止"
                : route.operation === "cancel"
                  ? "実行試行の取消を要求"
                  : attemptAdmission
                    ? objectiveStart
                      ? "Objectiveの調停開始を受け付ける"
                      : "Taskの試行を受け付ける"
                    : route.resource === "attempt"
                      ? "Taskの実行試行を取得"
                      : `Work定義: ${route.resource} ${route.operation}`,
    description: read
      ? "この仕様は単体配置向け。共有配置の同じ経路ではブラウザーセッションと対象の読取り権限が必要。"
      : "この仕様は単体配置向け。書込みは同一OriginのJSONに限る。共有配置の同じ経路ではさらにブラウザーセッションと対象の書込み権限が必要。",
    security: localAccess,
    parameters: requestParameters,
    ...(!read && {
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: fields(
              route.operation === "update"
                ? workDefinitionPatchFields[route.resource]
                : route.operation === "start"
                  ? { workspaceId: workAttemptIdentity.workspaceId }
                  : objectivePause ||
                      objectiveResume ||
                      objectiveEnd ||
                      route.operation === "cancel"
                    ? {}
                    : route.resource === "task" && route.operation === "create"
                      ? { ...body, requires: workTaskPrerequisites }
                      : body,
              ["requires"],
            ),
          },
        },
      },
    }),
    responses,
  };
  if (read) {
    definitionPaths[pathname].head = {
      operationId: headOperation(operationId),
      summary:
        route.resource === "attempt"
          ? "実行試行を本文なしで確認"
          : list
            ? "一覧の状態を本文なしで確認"
            : "保存済みの定義を本文なしで確認",
      description: "共有配置ではGETと同じ読取り認可が必要。",
      security: localAccess,
      parameters: requestParameters,
      responses: withoutResponseContent(responses),
    };
  }
}

/** 指定されたHTTPクエリーを記述する。実際の検証は各Routeで行う。 @trace ARCH-000012 */
function query(name: string, required = false, schema: object = string) {
  return { name, in: "query", required, schema };
}

const projectListParameters = [
  query("repositoryId"),
  query("q"),
  query("state", false, {
    type: "string",
    enum: ["complete", "partial", "conflicting"],
  }),
  query("cursor"),
  query("limit", false, { type: "integer", minimum: 1, maximum: 50 }),
];
const activityParameters = [
  { name: "repositoryId", in: "path", required: true, schema: string },
  query("cursor"),
  query("limit", false, {
    type: "integer",
    minimum: 1,
    maximum: 50,
    default: 20,
  }),
];

// HTTPの通信契約。操作別の業務入力・認可・保存条件は実装Ownerに残す。
const openApiDocument = {
  openapi: "3.1.1",
  info: {
    title: "CRDD Server HTTP API",
    version: "0.22",
    description:
      "単体loopback配置のHTTP操作の開発用参照。対応する共有のリポジトリ個別操作では、ログイン済みでGitHub未連携の場合、IDや登録の有無を問わず403 git_host_link_requiredを返す。共有のログイン・管理操作、BrowserのHTML・静的資産、MCP JSON-RPCは対象外。AI実行は文書を有効にするだけでは利用できない。",
  },
  servers: [{ url: "/", description: "単体loopback配置（--docs）" }],
  components: {
    examples: {
      GitHostLinkRequired: {
        summary: "共有の個別操作で本人のGitHub連携がない場合",
        value: { error: "git_host_link_required" },
      },
    },
    schemas: {
      ManagementError: {
        description:
          "共有の管理経路が返す認可済みの操作結果。共有経路自体はこの単体向け文書では公開しない。",
        ...apiErrorSchema(managementFailure),
      },
    },
  },
  paths: {
    [SERVER_HEALTH_PATH]: {
      ...documentGetAndHead({
        operationId: "get_server_health",
        summary: "HTTP入口の稼働状態を取得",
        description:
          "疎通結果であり、AI・Repository・復旧状態の正常性を証明しない。",
        security: [],
        responses: {
          ...readResponses,
          "200": {
            description: "HTTPサーバーは応答可能。",
            content: {
              "application/json": {
                schema: fields({
                  contract: { const: SERVER_HEALTH_CONTRACT },
                  status: { const: "ready" },
                  mode: values("repository", "shared"),
                }),
              },
            },
          },
        },
      }),
    },
    [projectContextRoutes.list]: {
      get: {
        operationId: operationForTool(MCP_PROJECT_CONTEXT_LIST_TOOL),
        summary: "認可されたProjectの一覧を取得",
        description:
          "現在許可された情報源のIDと状態を返す。検索・ページ指定があるときは継続位置も返す。Project Contextの本文は詳細リソースで取得する。",
        security: localAccess,
        parameters: projectListParameters,
        responses: readResponses,
      },
      head: {
        operationId: headOperation(
          operationForTool(MCP_PROJECT_CONTEXT_LIST_TOOL),
        ),
        summary: "認可されたProjectの一覧を本文なしで確認",
        security: localAccess,
        parameters: projectListParameters,
        responses: headResponses,
      },
    },
    [projectContextRoutes.project.replace(/:(\w+)/gu, "{$1}")]: {
      ...documentGetAndHead({
        operationId: "get_project",
        summary: "Projectの認可された情報源を取得",
        security: localAccess,
        parameters: [
          { name: "projectId", in: "path", required: true, schema: string },
        ],
        responses: readResponses,
      }),
    },
    [projectContextRoutes.detail.replace(/:(\w+)/gu, "{$1}")]: {
      ...(() => {
        const headers = {
          "X-CRDD-Workspace-Access": {
            description:
              "共有配置で、同じ要求のリポジトリ認可から得た作業領域の操作可否。単体配置では返さない。",
            schema: values("read", "write"),
          },
        };
        const operation = documentGetAndHead({
          operationId: operationForTool(MCP_PROJECT_CONTEXT_GET_TOOL),
          summary: "指定リポジトリのProject Contextを取得",
          security: localAccess,
          parameters: [
            {
              name: "repositoryId",
              in: "path",
              required: true,
              schema: resourceId,
            },
          ],
          responses: {
            ...readResponses,
            "200": { ...readResponses["200"], headers },
          },
        });
        return {
          ...operation,
          head: {
            ...operation.head,
            responses: {
              ...operation.head.responses,
              "200": { ...headResponses["200"], headers },
            },
          },
        };
      })(),
    },
    [artifactResources.change.replace(/:(\w+)/gu, "{$1}")]: {
      ...documentGetAndHead({
        operationId: "get_change_document",
        summary: "指定リポジトリの変更正本文書を取得",
        security: localAccess,
        parameters: ["repositoryId", "changeId"].map((name) => ({
          name,
          in: "path",
          required: true,
          schema: string,
        })),
        responses: readResponses,
      }),
    },
    [artifactResources.owner.replace(/:(\w+)/gu, "{$1}")]: {
      ...documentGetAndHead({
        operationId: "get_owner_artifact",
        summary: "指定リポジトリの公開対象文書の一覧または本文を取得",
        description:
          "pathを省略すると公開対象文書の一覧を返す。pathを指定すると、その文書の本文だけを返す。",
        security: localAccess,
        parameters: [
          { name: "repositoryId", in: "path", required: true, schema: string },
          query("path"),
        ],
        responses: {
          ...readResponses,
          "400": writeErrors["400"],
          "401": loginRequiredResponse,
          "403": writeErrors["403"],
        },
      }),
    },
    ...Object.fromEntries(
      [
        ...Object.values(milestoneReads).map(({ route, tool, title }) => ({
          route,
          operationId: operationForTool(tool),
          title,
        })),
        {
          route: artifactResources.currentMilestone,
          operationId: "get_current_milestone",
          title: "ロードマップで現在と指定されたマイルストーンを取得",
        },
      ].map(({ route, operationId, title }) => [
        route.replace(/:(\w+)/gu, "{$1}"),
        documentGetAndHead({
          operationId,
          summary: title,
          security: localAccess,
          parameters: [
            {
              name: "repositoryId",
              in: "path",
              required: true,
              schema: string,
            },
            ...(route === artifactResources.milestone
              ? [
                  {
                    name: "milestoneId",
                    in: "path",
                    required: true,
                    schema: milestoneVersionId,
                  },
                ]
              : []),
          ],
          responses: {
            ...readResponses,
            "200": {
              description: "ロードマップの版情報を取得できた。",
              content: {
                "application/json": {
                  schema:
                    route === artifactResources.milestones
                      ? fields({
                          repositoryId: resourceId,
                          milestones: arrayOf(milestoneEntry),
                        })
                      : route === artifactResources.currentMilestone
                        ? currentMilestone
                        : milestoneDetail,
                },
              },
            },
            "400": writeErrors["400"],
            "401": loginRequiredResponse,
            "403": writeErrors["403"],
          },
        }),
      ]),
    ),
    ...definitionPaths,
    ...recordPaths,
    [aiSelectionRoute.replace(/:(\w+)/gu, "{$1}")]: {
      parameters: [
        { name: "repositoryId", in: "path", required: true, schema: string },
      ],
      get: {
        operationId: aiSelectionReadOperation,
        summary: "RepositoryのAI選定設定を取得",
        security: localAccess,
        responses: aiSelectionReadResponses,
      },
      head: {
        operationId: headOperation(aiSelectionReadOperation),
        summary: "RepositoryのAI選定設定を本文なしで照会",
        security: localAccess,
        responses: withoutResponseContent(aiSelectionReadResponses),
      },
      put: {
        operationId: "save_ai_selection",
        summary: "RepositoryのAI選定設定を保存",
        description:
          "保存側で現在値と認可を確認する。本文に対象リポジトリ・改訂を指定しない。",
        security: localAccess,
        parameters: [
          {
            name: "X-CRDD-Action-Token",
            in: "header",
            required: true,
            schema: string,
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                additionalProperties: false,
                required: ["config"],
                properties: {
                  config: { type: "object", description: "CRDDのAI選定設定。" },
                },
              },
            },
          },
        },
        responses: {
          ...writeResponses,
          "400": errorResponse("入力を受理できない。", aiSelectionSaveFailure),
          "409": errorResponse(
            "保存処理の途中でAI選定の現在値が変わった。",
            fields({
              status: { const: "conflict" },
              reason: { const: "ai_selection_identity_conflict" },
              snapshot: nullValue,
            }),
          ),
          "503": errorResponse("保存結果又は後処理を確認できない。", {
            oneOf: [aiSelectionSaveFailure, aiSelectionSaveUnknown],
          }),
        },
      },
    },
    [executionActivityRoute.replace(/:(\w+)/gu, "{$1}")]: {
      get: {
        operationId: operationForTool(EXECUTION_ACTIVITY_TOOL),
        summary: "対象リポジトリの実行活動を取得",
        security: localAccess,
        parameters: activityParameters,
        responses: activityResponses,
      },
      head: {
        operationId: headOperation(operationForTool(EXECUTION_ACTIVITY_TOOL)),
        summary: "対象リポジトリの実行活動を本文なしで確認",
        security: localAccess,
        parameters: activityParameters,
        responses: withoutResponseContent({
          ...activityResponses,
          "200": headResponses["200"],
        }),
      },
    },
    ...repositoryWriteDocumentation,
  },
} as const;

/** 一覧と管理APIは変えず、共有にも対応する個別操作の403に固定例を載せる。 */
function documentSharedLinkResponses() {
  const paths = Object.fromEntries(
    Object.entries(openApiDocument.paths).map(([path, operations]) => {
      if (
        !path.startsWith("/api/repositories/{repositoryId}/") &&
        path !== "/api/projects/{projectId}"
      )
        return [path, operations];
      const methods = Object.fromEntries(
        Object.entries(operations).map(([method, operation]) => {
          // Path Itemには操作のほか、共通parametersも含まれる。
          if (!("responses" in operation)) return [method, operation];
          const response =
            operation.responses["403"] ??
            errorResponse("対象の操作は許可されない。");
          const description = `${response.description} 共有の有効な本人にGitHub連携がなければ git_host_link_required を返す。登録の有無やGitHubの権限の証明ではない。`;
          const accessError =
            method === "head"
              ? { description }
              : {
                  ...response,
                  description,
                  content: {
                    ...response.content,
                    "application/json": {
                      ...(response.content?.["application/json"] ??
                        apiErrorContent["application/json"]),
                      examples: {
                        gitHostLinkRequired: {
                          $ref: "#/components/examples/GitHostLinkRequired",
                        },
                      },
                    },
                  },
                };
          return [
            method,
            {
              ...operation,
              responses: { ...operation.responses, "403": accessError },
            },
          ];
        }),
      );
      return [path, methods];
    }),
  );
  return { ...openApiDocument, paths };
}

const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CRDD Server API</title><link rel="stylesheet" href="/docs/swagger-ui.css"></head><body><div id="swagger-ui"></div><script defer src="/docs/swagger-ui-bundle.js"></script><script defer src="/docs/swagger-initializer.js"></script></body></html>`;
const initializer = `SwaggerUIBundle({
  dom_id: "#swagger-ui",
  url: "/openapi.json",
  validatorUrl: null,
  supportedSubmitMethods: [],
  persistAuthorization: false,
  queryConfigEnabled: false
});`;

/** 固定仕様とSwagger UIを起動時に読み込む。欠落時は待受を始めない。 @trace ARCH-000012 */
export async function createApiDocumentation() {
  const require = createRequire(import.meta.url);
  const [css, script] = await Promise.all([
    readFile(require.resolve("swagger-ui-dist/swagger-ui.css")),
    readFile(require.resolve("swagger-ui-dist/swagger-ui-bundle.js")),
  ]);
  const assets = new Map<string, readonly [string, Buffer]>([
    [
      "/openapi.json",
      [
        "application/json; charset=utf-8",
        Buffer.from(JSON.stringify(documentSharedLinkResponses())),
      ],
    ],
    ["/docs", ["text/html; charset=utf-8", Buffer.from(html)]],
    ["/docs/swagger-ui.css", ["text/css; charset=utf-8", css]],
    ["/docs/swagger-ui-bundle.js", ["text/javascript; charset=utf-8", script]],
    [
      "/docs/swagger-initializer.js",
      ["text/javascript; charset=utf-8", Buffer.from(initializer)],
    ],
  ]);

  return (request: IncomingMessage, response: ServerResponse): boolean => {
    const asset = assets.get(request.url ?? "");
    if (!asset) return false;
    setResponseHeaders(response);
    const port = request.socket.localPort;
    if (
      request.socket.remoteAddress !== "127.0.0.1" ||
      typeof port !== "number" ||
      ![
        `127.0.0.1:${port}`,
        `localhost:${port}`,
        ...(port === 80 ? ["127.0.0.1", "localhost"] : []),
      ].some((host) => matchesRequestHost(request, host)) ||
      [
        "forwarded",
        "x-forwarded-host",
        "x-forwarded-proto",
        "x-forwarded-for",
      ].some((key) => request.headers[key] !== undefined) ||
      request.headers["sec-fetch-site"] === "cross-site"
    ) {
      response.statusCode = 403;
      response.end();
      return true;
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.statusCode = 405;
      response.setHeader("Allow", "GET, HEAD");
      response.end();
      return true;
    }
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    response.statusCode = 200;
    response.setHeader("Content-Type", asset[0]);
    response.setHeader("Content-Length", asset[1].byteLength);
    response.end(request.method === "GET" ? asset[1] : undefined);
    return true;
  };
}
