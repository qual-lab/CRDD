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
import {
  decisionRequestSchema,
  executionDecisionTools,
  objectiveCancellationSchema,
  objectiveRequestSchema,
} from "../service/execution.ts";
import {
  definitionReadFields,
  definitionWriteFields,
} from "../service/execution-definition.ts";
import { GIT_OBJECT_ID, RESOURCE_ID } from "../service/identity.ts";
import {
  WORKSPACE_SURFACE_CONTRACT,
  workspaceInputSchema,
} from "../service/workspace-request.ts";
import { matchesRequestHost, setResponseHeaders } from "./api-http.ts";
import { SERVER_HEALTH_CONTRACT, SERVER_HEALTH_PATH } from "./api-types.ts";
import { objectiveRunTools } from "./mcp-types.ts";
import {
  aiRequestReadRoutes,
  aiRequestWriteRoutes,
  aiSelectionRoute,
  artifactResources,
  EXECUTION_ACTIVITY_TOOL,
  executionActivityRoute,
  executionDefinitionResources,
  executionStateRoute,
  executionWriteRoutes,
  getTopicMeetingToolDefinitions,
  MCP_PROJECT_CONTEXT_GET_TOOL,
  MCP_PROJECT_CONTEXT_LIST_TOOL,
  MCP_WORKSPACE_TOOLS,
  projectContextRoutes,
  repositoryFilesRoutes,
  repositoryWriteRoutes,
  topicMeetingResources,
  workbenchContextPath,
  workspaceResources,
} from "./operation-catalog.ts";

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
const schemaReference = (name: string) => ({
  $ref: `#/components/schemas/${name}`,
});
const operationForTool = (tool: `crdd.${string}`) => tool.slice("crdd.".length);
const headOperation = (getOperationId: string) => `head_${getOperationId}`;
const repositoryTreeOperation = "read_repository_tree";
const repositoryFileDiffOperation = "read_repository_file_diff";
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

const workspaceView = fields({
  workspaceId: string,
  name: nullable(string),
  generation: integer,
  baseCommit: gitObjectId,
  head: nullable(gitObjectId),
  phase: values("creating", "ready", "discarding"),
  holdUntil: nullable(string),
  primaryFailure: nullable(reason),
  merge: nullable(
    fields({
      operationId: string,
      queueId: string,
      sourceCommit: gitObjectId,
      targetBranch: string,
      expectedTargetHead: gitObjectId,
      mergeCommit: gitObjectId,
    }),
  ),
});
const workspaceFailure = fields({
  status: { const: "blocked" },
  reason,
  workspace: nullable(workspaceView),
  gitEffectIssued: boolean,
  manualRecoveryRequired: boolean,
  recoveryId: nullable(string),
  releaseFailure: nullable(reason),
  releaseRecoveryId: nullable(string),
});
const workspaceMergeFailure = {
  ...workspaceFailure,
  properties: {
    ...workspaceFailure.properties,
    merge: nullable(
      fields(
        {
          status: values("completed", "blocked"),
          reason,
          sourceCommit: gitObjectId,
          commitId: nullable(gitObjectId),
          effectIssued: boolean,
          targetEffectIssued: boolean,
        },
        ["targetEffectIssued"],
      ),
    ),
  },
};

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

const repositoryActionResult = (status: "blocked" | "unknown") =>
  fields({
    status: { const: status },
    reason,
    effectIssued: boolean,
    effectConfirmed: { const: false },
    revisionIdentity: nullable(gitObjectId),
    automaticRetryIssued: { const: false },
    forcePublicationIssued: { const: false },
  });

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

const stateQueryFailure = fields(
  {
    contract: { const: "crdd-coordinator/state-query/v2" },
    status: { const: "blocked" },
    reason,
    requestId: string,
    projectId: string,
    repositoryRevision: gitObjectId,
    queueId: string,
    launchId: string,
    observationState: { const: "unknown" },
    projection: nullValue,
    cleanupConfirmed: { const: true },
    manualRecoveryRequired: boolean,
    effectState: { const: "no_effect" },
  },
  ["queueId", "launchId"],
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

const definitionConflict = fields({
  status: { const: "conflict" },
  value: nullValue,
  reason: { const: "state_changed" },
});
const definitionBlocked = fields({
  status: { const: "blocked" },
  value: nullValue,
  reason,
});
const definitionUnknown = fields({
  status: { const: "unknown" },
  value: nullValue,
  reason,
  publication: values("not_published", "unconfirmed", "confirmed"),
  recoveryReferences: arrayOf(string),
});
const definitionReadUnknown = fields(
  {
    status: { const: "unknown" },
    value: nullValue,
    reason,
    recoveryReferences: arrayOf(string),
  },
  ["recoveryReferences"],
);

const executionFailureFields = {
  reason: string,
  cleanupConfirmed: boolean,
  manualRecoveryRequired: boolean,
  effectState: values("no_effect", "settled", "unknown"),
};
const executionProjection = fields(
  {
    projectId: string,
    queueId: string,
    milestoneId: string,
    generation: integer,
    milestoneState: string,
    objectiveCounts: { type: "object", additionalProperties: integer },
    taskCounts: { type: "object", additionalProperties: integer },
    objectiveTaskSummaries: arrayOf(
      fields({
        objectiveId: string,
        objectiveState: string,
        taskCounts: { type: "object", additionalProperties: integer },
      }),
    ),
    workProgress: values("not_started", "in_progress", "tasks_complete"),
    qualityState: values(
      "not_evaluated",
      "integration_pending",
      "accepted",
      "blocked",
    ),
    humanDecisionRequired: boolean,
    recoveryRequired: boolean,
    nextAction: values(
      "schedule_task",
      "wait_for_task",
      "verify_objective_integration",
      "verify_milestone_integration",
      "human_decision",
      "recover",
      "complete",
    ),
  },
  ["queueId"],
);
const objectiveOperationFailure = {
  oneOf: [
    fields(
      {
        ...executionFailureFields,
        contract: { const: "crdd-coordinator/public-runtime/v2" },
        status: { const: "blocked" },
        recoveryIds: arrayOf(string),
      },
      ["recoveryIds"],
    ),
    fields(
      {
        ...executionFailureFields,
        contract: { const: "crdd-coordinator/objective-intake/v4" },
        status: values("blocked", "cancelled"),
        requestId: string,
        projectId: string,
        milestoneId: string,
        queueId: nullable(string),
        projection: nullable(executionProjection),
        processRestartRequired: boolean,
        recoveryIds: arrayOf(string),
        recoveryObligations: arrayOf(
          fields({
            kind: values("host", "docker", "execution_process"),
            recoveryId: string,
          }),
        ),
        workspaceResults: arrayOf(
          fields({
            taskId: string,
            attemptId: string,
            operationId: string,
            result: fields({
              workspaceId: nullable(string),
              changedPaths: nullable(arrayOf(string)),
              canonicalRepositoryChanged: nullable(boolean),
              changeAttribution: { const: "unattributed" },
              workspaceDeletionIssued: { const: false },
            }),
          }),
        ),
      },
      ["workspaceResults"],
    ),
  ],
};

const decisionResult = {
  answer: fields({
    principalId: string,
    answeredAt: string,
    selectedOption: values("resume", "cancel", "accept", "return", "wait"),
    reason: nullable(string),
    evidenceIds: arrayOf(string),
  }),
};
const decisionFailureFields = {
  ...executionFailureFields,
  contract: { const: "crdd-coordinator/human-decision/v2" },
  decisionId: nullable(string),
  recoveryId: nullable(string),
  decision: nullable(
    fields(
      {
        decisionId: string,
        blockerId: string,
        respondentPrincipalId: string,
        target: fields(
          {
            queueId: string,
            projectId: string,
            milestoneId: string,
            kind: values("objective", "task", "milestone"),
            id: string,
            generation: integer,
            repositoryRevision: gitObjectId,
          },
          ["queueId"],
        ),
        question: string,
        requestedAt: string,
        queueId: string,
        kind: values("continuation", "acceptance"),
        options: arrayOf(
          fields({
            value: values("resume", "cancel", "accept", "return", "wait"),
            label: string,
          }),
        ),
        status: values("pending", "answered", "applied", "invalidated"),
        closedAt: string,
        closeReason: string,
        result: nullable({
          oneOf: [
            fields({
              ...decisionResult,
              status: { const: "applied" },
              application: fields({
                applicationId: string,
                appliedAt: string,
                beforeGeneration: integer,
                afterGeneration: integer,
                previousState: string,
                nextState: string,
                blockerResolved: boolean,
              }),
            }),
            fields({
              ...decisionResult,
              status: { const: "unapplied" },
              reason: string,
            }),
          ],
        }),
      },
      ["queueId", "closedAt", "closeReason"],
    ),
  ),
  history: nullable({
    oneOf: [
      fields({ status: { const: "confirmed" } }),
      fields({ status: { const: "unconfirmed" }, reason: string }),
    ],
  }),
};
const decisionOperationFailure = fields({
  ...decisionFailureFields,
  status: { const: "blocked" },
});
const decisionOperationUnconfirmed = {
  oneOf: [
    schemaReference("DecisionOperationFailure"),
    fields({
      ...decisionFailureFields,
      status: { const: "completed" },
      reason: { const: "coordinator_decision_state_saved_history_unconfirmed" },
      cleanupConfirmed: { const: false },
      manualRecoveryRequired: { const: true },
      effectState: { const: "settled" },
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
  "404": {
    description: "対象リポジトリの実行活動を現在の認可で利用できない。",
    content: apiErrorContent,
  },
};
const runStateResponses = {
  ...executionReadResponses,
  "404": errorResponse("実行状態がまだ作成されていない。", stateQueryFailure),
  "409": errorResponse(
    "現在のリポジトリ改訂が照会の期待値と一致しない。",
    stateQueryFailure,
  ),
  "503": errorResponse("対象の実行状態を観測できない。", stateQueryFailure),
};
const workspaceReadResponses = {
  ...readResponses,
  "400": writeErrors["400"],
  "401": loginRequiredResponse,
  "403": writeErrors["403"],
  "409": errorResponse("対象又は照会の期待値が現在と一致しない。"),
  "503": errorResponse("Workspaceの状態又は対象を確認できない。"),
};
const workspaceWriteResponses = {
  ...sharedWriteErrors,
  "400": errorResponse(
    writeErrors["400"].description,
    schemaReference("WorkspaceWriteFailure"),
  ),
  "403": errorResponse(
    writeErrors["403"].description,
    schemaReference("WorkspaceWriteFailure"),
  ),
  "404": errorResponse("対象を現在の認可で利用できない。"),
  "409": errorResponse(
    "Workspaceの期待世代又は対象の条件が一致しない。",
    schemaReference("WorkspaceWriteFailure"),
  ),
  "503": errorResponse(
    writeErrors["503"].description,
    schemaReference("WorkspaceWriteFailure"),
  ),
};
const aiSelectionReadResponses = {
  ...readResponses,
  "200": {
    ...json,
    description:
      "設定の検証済み状態を取得した。未設定や設定内容の不正も取得した状態として返す。",
  },
  "400": writeErrors["400"],
  "401": loginRequiredResponse,
  "403": writeErrors["403"],
  "503": errorResponse("設定の現在状態を確認できない。"),
};
const definitionWriteErrors = {
  ...sharedWriteErrors,
  "404": errorResponse("操作の対象を利用できない。"),
  "503": errorResponse(writeErrors["503"].description, definitionUnknown),
};
const definitionReadResponses = {
  ...readResponses,
  "400": writeErrors["400"],
  "401": loginRequiredResponse,
  "403": writeErrors["403"],
  "503": errorResponse(writeErrors["503"].description, definitionReadUnknown),
};

function executionWriteErrors(details: object, unconfirmed: object = details) {
  return {
    ...sharedWriteErrors,
    "404": errorResponse("現在の対象が見つからない。"),
    "409": errorResponse("現在の改訂や実行条件と一致しない。", details),
    "503": errorResponse(writeErrors["503"].description, unconfirmed),
  };
}

/** HEADは失敗応答も本文を持たない。 */
function withoutResponseContent(responses: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(responses).map(([status, response]) => [
      status,
      response && typeof response === "object"
        ? Object.fromEntries(
            Object.entries(response).filter(([key]) => key !== "content"),
          )
        : response,
    ]),
  );
}

/** GETと同じ照会で、本文だけを省くHEADの仕様を組み立てる。 */
function documentGetAndHead<
  T extends {
    operationId: string;
    summary: string;
    responses: Record<string, unknown>;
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
  Record<string, Record<string, object>>
>((paths, { method, path, operation }) => {
  const fields =
    operation === "prepare" || operation === "unprepare"
      ? { path: string }
      : operation === "create_commit"
        ? { message: string }
        : {
            destination: string,
            branch: string,
            humanConfirmed: { const: true },
          };
  const ids = {
    prepare: "stage_repository_path",
    unprepare: "unstage_repository_path",
    create_commit: "create_commit",
    push_commit: "push_commit",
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
        ? [{ name: "path", in: "query", required: true, schema: string }]
        : []),
      ...[...path.matchAll(/:(\w+)/gu)].map(([, name]) => ({
        name,
        in: "path",
        required: true,
        schema: {
          type: "string",
          pattern:
            name === "commitId" ? GIT_OBJECT_ID.source : RESOURCE_ID.source,
        },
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
                schema: {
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
      ...(operation === "prepare" || operation === "unprepare"
        ? { "401": loginRequiredResponse }
        : {}),
      [operation === "create_commit" ? "201" : "200"]: json,
      "422": errorResponse(
        "認可は成立したが、Gitが要求された操作を拒否した。",
        repositoryActionResult("blocked"),
      ),
      "503": errorResponse("Git操作の結果を確認できない。", {
        oneOf: [
          repositoryActionResult("unknown"),
          repositoryActionResult("blocked"),
        ],
      }),
      ...(operation === "push_commit" && {
        "409": errorResponse(
          "確認した改訂と現在の改訂が一致しない。",
          repositoryActionResult("blocked"),
        ),
      }),
    },
  };
  return paths;
}, {});

/** 実際のAI依頼経路と同じ操作別入力を公開する。 */
function aiRequestWriteOperation(route: (typeof aiRequestWriteRoutes)[number]) {
  const { operation, path } = route;
  const start = operation === "start";
  const requestId = {
    type: "string",
    pattern: RESOURCE_ID.source,
  };
  const nullableString = { anyOf: [string, { type: "null" }] };
  return {
    operationId: start
      ? "start_ai_request"
      : operation === "select"
        ? "select_ai_request"
        : "cancel_ai_request",
    summary: start
      ? "AI依頼を開始"
      : operation === "select"
        ? "元の依頼を現在表示に選ぶ"
        : "AI依頼の取消を要求",
    security: localAccess,
    parameters: [
      ...[...path.matchAll(/:(\w+)/gu)].map(([, name]) => ({
        name,
        in: "path",
        required: true,
        schema: requestId,
      })),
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
            required: start
              ? ["requestId", "mode", "prompt"]
              : operation === "select"
                ? ["requestId"]
                : [],
            properties: start
              ? {
                  requestId,
                  mode: { enum: ["read_only_advice", "workspace_edit"] },
                  prompt: string,
                  workType: nullableString,
                  workspaceId: nullableString,
                  allowedPaths: nullableString,
                  choice: { type: "object" },
                }
              : operation === "select"
                ? { requestId }
                : {},
          },
        },
      },
    },
    responses: start
      ? {
          "202": {
            ...json,
            headers: statusLocation,
            description:
              "AI依頼を受け付けた。依頼の実行結果は状態照会で確認する。",
          },
          "409": errorResponse(
            "開始は受理されなかった。",
            fields({
              status: { const: "blocked" },
              requestId: nullable(string),
              reason,
            }),
          ),
          ...sharedWriteErrors,
        }
      : operation === "cancel"
        ? {
            ...sharedWriteErrors,
            "202": {
              ...json,
              headers: statusLocation,
              description:
                "AI依頼の取消を受け付けた。終了は状態照会で確認する。",
            },
          }
        : writeResponses,
  };
}

const recordPaths: Record<string, Record<string, unknown>> = {};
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

const workspacePaths: Record<string, Record<string, unknown>> = {};
for (const { method, path, operation } of workspaceResources) {
  const pathname = path.replace(/:(\w+)/gu, "{$1}");
  const schema = workspaceInputSchema(operation, "rest");
  const parameters: object[] = [];
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const [name, field] of Object.entries(schema.properties)) {
    if (name === "projectId") continue;
    if (pathname.includes(`{${name}}`)) {
      parameters.push({ name, in: "path", required: true, schema: field });
      continue;
    }
    if (method === "get" || method === "delete") {
      parameters.push(
        query(
          name,
          !["cursor", "limit"].includes(name) && schema.required.includes(name),
          name === "cursor"
            ? string
            : name === "limit"
              ? { ...field, default: 20 }
              : field,
        ),
      );
      continue;
    }
    properties[name] = field;
    if (schema.required.includes(name)) required.push(name);
  }
  workspacePaths[pathname] ??= {};
  workspacePaths[pathname][method] = {
    operationId: operationForTool(MCP_WORKSPACE_TOOLS[operation]),
    summary: `Workspace: ${operation}`,
    security: localAccess,
    parameters,
    ...(method === "get" || method === "delete"
      ? {}
      : {
          description:
            "同一OriginのJSON受付。対象と操作はURLとHTTPメソッドで指定する。",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  additionalProperties: false,
                  required,
                  properties,
                },
              },
            },
          },
        }),
    responses:
      method === "get"
        ? workspaceReadResponses
        : {
            ...workspaceWriteResponses,
            [operation === "create" ? "201" : "200"]: json,
          },
  };
  if (method === "get")
    workspacePaths[pathname].head = {
      operationId: headOperation(
        operationForTool(MCP_WORKSPACE_TOOLS[operation]),
      ),
      summary: `Workspace: ${operation}（本文なし）`,
      security: localAccess,
      parameters,
      responses: withoutResponseContent(workspaceReadResponses),
    };
}

const definitionFields = { ...definitionReadFields, ...definitionWriteFields };
const definitionPaths: Record<string, Record<string, unknown>> = {};
const definitionId = {
  type: "string",
  pattern: RESOURCE_ID.source,
};
for (const [key, route] of Object.entries(executionDefinitionResources)) {
  const operation = key as keyof typeof definitionFields;
  const pathname = route.path.replace(/:(\w+)/gu, "{$1}");
  const parameters = [...pathname.matchAll(/\{(\w+)\}/gu)].map(([, name]) => ({
    name,
    in: "path",
    required: true,
    schema: definitionId,
  }));
  const read = route.method === "get";
  const bodyFields = definitionFields[operation].filter(
    (field) => !pathname.includes(`{${field}}`),
  );
  const properties: Record<string, object> = {
    expected: {
      type: "object",
      additionalProperties: false,
      required: ["revision", "payloadSha256"],
      properties: {
        revision: { type: "integer", minimum: 0 },
        payloadSha256: { type: "string", pattern: "^[a-f0-9]{64}$" },
      },
    },
    definition: { type: "object" },
  };
  definitionPaths[pathname] ??= {};
  definitionPaths[pathname][route.method] = {
    operationId: operationForTool(route.tool),
    summary: `実行定義: ${operation}`,
    security: localAccess,
    parameters:
      operation === "tasks"
        ? [...parameters, query("queueId", false, definitionId)]
        : parameters,
    ...(!read &&
      route.method !== "delete" && {
        description: "同一オリジンのJSONを受け付ける。要求は実行を開始しない。",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                additionalProperties: false,
                required: bodyFields,
                properties: Object.fromEntries(
                  bodyFields.map((name) => [name, properties[name]]),
                ),
              },
            },
          },
        },
      }),
    responses: read
      ? definitionReadResponses
      : {
          ...definitionWriteErrors,
          "409": errorResponse(
            route.method === "post" && operation !== "initialize"
              ? "対象が既にあるか、作成要求の状態改訂が現在と一致しない。"
              : "既に初期化済み、対象を使用中など、現在の状態では操作を適用できない。",
            route.method === "post" && operation !== "initialize"
              ? { oneOf: [definitionConflict, definitionBlocked] }
              : definitionBlocked,
          ),
          [route.method === "post" ? "201" : "200"]: json,
        },
  };
  // 定義のGETはExpressで同じhandlerのHEADも登録される。書込みは対象外。
  if (read) {
    definitionPaths[pathname].head = {
      operationId: headOperation(operationForTool(route.tool)),
      summary: `実行定義を本文なしで確認: ${operation}`,
      security: localAccess,
      parameters:
        operation === "tasks"
          ? [...parameters, query("queueId", false, definitionId)]
          : parameters,
      responses: withoutResponseContent(definitionReadResponses),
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
      "単体loopback配置のHTTP操作の開発用参照。共有のログイン・管理操作、BrowserのHTML・静的資産、MCP JSON-RPCは対象外。AI実行は文書を有効にするだけでは利用できない。",
  },
  servers: [{ url: "/", description: "単体loopback配置（--docs）" }],
  components: {
    schemas: {
      ManagementError: {
        description:
          "共有の管理経路が返す認可済みの操作結果。共有経路自体はこの単体向け文書では公開しない。",
        ...apiErrorSchema(managementFailure),
      },
      ObjectiveOperationFailure: objectiveOperationFailure,
      DecisionOperationFailure: decisionOperationFailure,
      WorkspaceWriteFailure: fields({
        contract: { const: WORKSPACE_SURFACE_CONTRACT },
        projectId: string,
        operation: values(
          "create",
          "select",
          "rename",
          "hold",
          "discard",
          "merge",
        ),
        data: workspaceMergeFailure,
      }),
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
      ...documentGetAndHead({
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
        responses: readResponses,
      }),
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
        summary: "指定リポジトリの公開対象文書を取得",
        security: localAccess,
        parameters: [
          { name: "repositoryId", in: "path", required: true, schema: string },
          query("path", true),
        ],
        responses: readResponses,
      }),
    },
    [workbenchContextPath]: {
      ...documentGetAndHead({
        operationId: "get_workbench_context",
        summary: "Workbench共通の起動先またはログイン案内を取得",
        description: "概要・リポジトリ一覧・文書本文は含まない。",
        security: localAccess,
        responses: readResponses,
      }),
    },
    "/api/workbench/overview": {
      ...documentGetAndHead({
        operationId: "get_workbench_overview",
        summary: "現在表示可能なWorkbench投影を取得",
        description:
          "指定リポジトリの概要を取得する。共有モードでは repositoryId が必須。",
        security: localAccess,
        parameters: [query("repositoryId")],
        responses: {
          ...readResponses,
          "400": writeErrors["400"],
          "200": {
            ...json,
            description:
              "選択したリポジトリの概要（crdd/workbench/view/v1、projectData）。接続状態は context、Topic・Meetingの一覧と詳細、AI選定、実行活動、作業ツリーは専用リソースで取得する。",
          },
        },
      }),
    },
    ...definitionPaths,
    ...recordPaths,
    ...Object.fromEntries(
      [
        ...Object.entries(aiRequestReadRoutes).map(([kind, path]) => [
          path.replace(/:(\w+)/gu, "{$1}"),
          documentGetAndHead({
            operationId:
              kind === "current" ? "read_current_ai_request" : "get_ai_request",
            summary:
              kind === "current"
                ? "指定リポジトリの現在のAI依頼を取得"
                : "指定したAI依頼を取得",
            description:
              "画面再構築や新たな依頼の開始・取消は行わない。共有では現在許可された接続の既存実行先のみを照会する。",
            security: localAccess,
            parameters: [...path.matchAll(/:(\w+)/gu)].map(([, name]) => ({
              name,
              in: "path",
              required: true,
              schema: string,
            })),
            responses: {
              ...readResponses,
              "401": loginRequiredResponse,
              "403": writeErrors["403"],
            },
          }),
        ]),
        ...aiRequestWriteRoutes
          .filter(({ operation }) => operation !== "select")
          .map((route) => [
            route.path.replace(/:(\w+)/gu, "{$1}"),
            { post: aiRequestWriteOperation(route) },
          ]),
      ].map(([path, item]) => {
        const selection = aiRequestWriteRoutes.find(
          (route) => route.operation === "select",
        );
        return [
          path,
          selection && selection.path.replace(/:(\w+)/gu, "{$1}") === path
            ? { ...(item as object), put: aiRequestWriteOperation(selection) }
            : item,
        ];
      }),
    ),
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
    [executionStateRoute.replace(/:(\w+)/gu, "{$1}")]: {
      ...documentGetAndHead({
        operationId: operationForTool(objectiveRunTools.state),
        summary: "対象リポジトリの実行状態を取得",
        description:
          "認可済みProjectの実行状態を照会する。分離WorkspaceのQueueを明示した場合は、そのQueueの受付時改訂を指定する。Queueを省略して複数Graphが該当する場合は一つを推定しない。取消済みQueueを実行可能とは表示しない。同じサーバーが所有する実行の場合は、所有者にだけ現在の起動識別子 launchId を返す。",
        security: localAccess,
        parameters: [
          {
            name: "repositoryId",
            in: "path",
            required: true,
            schema: resourceId,
          },
          { name: "requestId", in: "path", required: true, schema: resourceId },
          query("repositoryRevision", true, gitObjectId),
          query("queueId", false, resourceId),
        ],
        responses: runStateResponses,
      }),
    },
    ...Object.fromEntries(
      executionWriteRoutes.map((route) => {
        const { path, summary } = route;
        const operationId = operationForTool(
          route.operation === "decision"
            ? executionDecisionTools[route.action]
            : route.operation === "cancel"
              ? objectiveRunTools.cancel
              : objectiveRunTools[route.action],
        );
        const pathFields = [...path.matchAll(/:(\w+)/gu)].map(
          (match) => match[1] as string,
        );
        return [
          path.replace(/:(\w+)/gu, "{$1}"),
          {
            post: {
              operationId,
              summary,
              description:
                "同一OriginのJSON受付。URLに含む識別子とoperationは本文に指定しない。",
              security: localAccess,
              parameters: [
                ...pathFields.map((name) => ({
                  name,
                  in: "path",
                  required: true,
                  schema: resourceId,
                })),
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
                    schema:
                      route.operation === "objective"
                        ? objectiveRequestSchema([...pathFields, "projectId"])
                        : route.operation === "cancel"
                          ? objectiveCancellationSchema([
                              ...pathFields,
                              "projectId",
                            ])
                          : decisionRequestSchema(route.action, [
                              ...pathFields,
                              "projectId",
                            ]),
                  },
                },
              },
              responses:
                route.operation === "cancel"
                  ? {
                      "202": {
                        description:
                          "取消を要求した。実行や回収の終了を保証しない。",
                        content: {
                          "application/json": {
                            schema: {
                              type: "object",
                              additionalProperties: false,
                              required: ["status"],
                              properties: {
                                status: { const: "cancellation_requested" },
                              },
                            },
                          },
                        },
                      },
                      ...sharedWriteErrors,
                    }
                  : route.action === "start" || route.action === "resume"
                    ? {
                        "200": {
                          ...json,
                          description: "同じ要求の確定済み結果を返した。",
                        },
                        ...executionWriteErrors(
                          schemaReference("ObjectiveOperationFailure"),
                        ),
                        "202": {
                          ...json,
                          headers: statusLocation,
                          description:
                            "開始または再開の実行所有権を確定した。後続の進行や回復の完了は保証しない。",
                        },
                      }
                    : {
                        ...executionWriteErrors(
                          schemaReference(
                            route.operation === "decision"
                              ? "DecisionOperationFailure"
                              : "ObjectiveOperationFailure",
                          ),
                          route.operation === "decision"
                            ? decisionOperationUnconfirmed
                            : undefined,
                        ),
                        [route.action === "request" || route.action === "answer"
                          ? "201"
                          : "200"]: json,
                      },
            },
          },
        ];
      }),
    ),
    ...workspacePaths,
    [repositoryFilesRoutes.tree.replace(/:(\w+)/gu, "{$1}")]: {
      parameters: [
        { name: "repositoryId", in: "path", required: true, schema: string },
        query("directory"),
        query("cursor"),
      ],
      get: {
        operationId: repositoryTreeOperation,
        summary: "対象リポジトリの作業ツリーを取得",
        responses: readResponses,
      },
      head: {
        operationId: headOperation(repositoryTreeOperation),
        summary: "対象リポジトリの作業ツリーを本文なしで確認",
        responses: headResponses,
      },
    },
    [repositoryFilesRoutes.diff.replace(/:(\w+)/gu, "{$1}")]: {
      parameters: [
        { name: "repositoryId", in: "path", required: true, schema: string },
        query("path", true),
      ],
      get: {
        operationId: repositoryFileDiffOperation,
        summary: "対象リポジトリのファイル差分を取得",
        responses: readResponses,
      },
      head: {
        operationId: headOperation(repositoryFileDiffOperation),
        summary: "対象リポジトリのファイル差分を本文なしで確認",
        responses: headResponses,
      },
    },
    ...repositoryWriteDocumentation,
  },
} as const;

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
        Buffer.from(JSON.stringify(openApiDocument)),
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
