/**
 * REST・MCP・OpenAPIが共用する公開操作の定義。
 * @responsibility 公開名、HTTP経路、入出力の形と説明を利用側へ渡す。
 * @trace ARCH-000012
 * @boundary 要求配送・認証・認可は所有しない。
 */
import type { WorkDecisionOperation } from "@qual-lab/crdd-coordinator";
import {
  WORK_HISTORY_OPERATIONS,
  WORK_HISTORY_OUTCOMES,
} from "@qual-lab/crdd-execution-model";
import {
  MILESTONE_ID,
  type ProjectOperationRecordKind,
  parseMeetingMarkdown,
  parseTopicMarkdown,
  recordListQueryConstraints,
} from "@qual-lab/crdd-document-model";
import { recordIdPatterns } from "@qual-lab/crdd-document-model/record-identity";
import { readMeetingTreatment } from "../service/meeting.ts";
import { readTopicPromotion } from "../service/topic.ts";
import type { RecordAction, RecordOperations } from "../session/access.ts";
import {
  GIT_OBJECT_ID,
  hasExactRequestFields,
  RESOURCE_ID,
  UUID,
  UUID_V4,
  WORKSPACE_BASE_BRANCH,
  WORKSPACE_COMMIT_MESSAGE,
  WORKSPACE_COMMIT_MESSAGE_MAX_LENGTH,
  WORKSPACE_DIFF_COMPARISONS,
  WORKSPACE_INDEX_PATH,
  WORKSPACE_INDEX_PATH_MAX_LENGTH,
} from "./parse-json.ts";

export type DocumentedResponse = {
  description: string;
  content?: Record<string, object>;
  [field: string]: unknown;
};

/** REST専用操作の経路と、その公開用の説明・入出力を同じ行に置く。 */
type HttpOperationDescription = Readonly<{
  method: "get" | "put" | "post" | "patch" | "delete";
  path: string;
  operationId: string;
  summary: string;
  description: string;
  security: readonly object[];
  pathParameters?: readonly object[];
  parameters?: readonly object[];
  requestBody?: object;
  responses: Readonly<Record<string, DocumentedResponse>>;
  headSummary?: string;
}>;

type HttpQueryParameter = Readonly<{
  name: string;
  in: "query";
  required: boolean;
  schema: object;
  description?: string;
}>;

export type DocumentedOperation = {
  operationId: string;
  summary: string;
  responses: Readonly<Record<string, DocumentedResponse>>;
  [field: string]: unknown;
};

type HttpDocumentation = {
  operation: DocumentedOperation;
  head?: DocumentedOperation;
  pathParameters?: readonly object[];
};

type CatalogHttpDocumentation = HttpDocumentation &
  Pick<HttpOperationDescription, "method" | "path">;

type ReadLookupOperation = {
  path: string;
  summary: string;
  description: string;
  parameters?: Readonly<Record<string, object>>;
  query?: Readonly<Record<string, object>>;
  output: object;
  pagedOutput?: object;
  failures: Readonly<Record<string, { status: number; description: string }>>;
} & ({ tool: `crdd.${string}` } | { operationId: string });

/** ブラウザーの接続操作。MCPのOAuth発行経路と単体向けOpenAPIには含めない。 */
const clientSessionPath = "/api/session";
const clientLoginPath = `${clientSessionPath}/login/:provider`;
const managementSessionPath = `${clientSessionPath}/management`;
const gitHostsPath = `${clientSessionPath}/git`;
const gitHostConnectionPath = `${gitHostsPath}/:hostConnectionId`;

export const clientSessionOperations = {
  login: { method: "post", path: clientLoginPath },
  invitation: { method: "post", path: `${clientLoginPath}/invitation` },
  read: { method: "get", path: clientSessionPath },
  logout: { method: "delete", path: clientSessionPath },
  callback: { method: "get", path: `${clientLoginPath}/callback`, head: false },
} as const;

export const managementSessionOperations = {
  open: { method: "post", path: managementSessionPath },
  close: { method: "delete", path: managementSessionPath },
} as const;

export const gitConnectionOperations = {
  list: { method: "get", path: gitHostsPath },
  read: { method: "get", path: gitHostConnectionPath },
  connect: { method: "post", path: gitHostConnectionPath },
  disconnect: { method: "delete", path: gitHostConnectionPath },
  callback: {
    method: "get",
    path: `${gitHostConnectionPath}/callback`,
    head: false,
  },
} as const;

/** HTTPのリポジトリ配下に共通の対象セグメント。 */
export const repositoryResourcePath = "/api/repositories/:repositoryId";

/** HTTPと共有MCPの本人照会。MCPは管理操作や他の利用者を指定する入力を持たない。 */
export const MCP_CURRENT_ACCESS_TOOL = "crdd.get_current_access";
export const currentAccessOperation = {
  method: "get",
  path: "/api/access/me",
  view: "current",
  mcp: Object.freeze({
    name: MCP_CURRENT_ACCESS_TOOL,
    title: "接続している本人",
    annotations: { readOnlyHint: true },
    description:
      "現在の本人とロールを返します。リポジトリ内容の許可やToolの提供可否を示すものではありません。",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: [],
      properties: {},
    },
  }),
} as const;

/** 管理セッションを利用する読み取りと操作を、メソッドと対象リソースで固定する。 */
export const managementOperations = [
  currentAccessOperation,
  { method: "get", path: "/api/users", view: "users" },
  { method: "get", path: "/api/repositories", view: "registeredRepositories" },
  {
    method: "post",
    path: "/api/users",
    operation: "invite",
    fields: ["username", "role", "email"],
  },
  {
    method: "post",
    path: "/api/users/:userId/invitations",
    operation: "renew",
    fields: ["email"],
  },
  {
    method: "post",
    path: "/api/repositories",
    operation: "registerRepository",
    fields: ["repositoryId", "directory"],
  },
  {
    method: "patch",
    path: "/api/users/:userId",
    operation: "updateUserName",
    fields: ["username"],
  },
  {
    method: "put",
    path: "/api/users/:userId/role",
    operation: "updateUserRole",
    fields: ["currentRole", "nextRole"],
  },
  {
    method: "delete",
    path: repositoryResourcePath,
    operation: "unregisterRepository",
    fields: [],
  },
] as const;

const workspaceCollection = `${repositoryResourcePath}/workspaces`;
const workspaceItem = `${workspaceCollection}/:workspaceId`;
const workDecisionCollection = `${repositoryResourcePath}/decisions`;
const workDecisionItem = `${workDecisionCollection}/:decisionId`;

/** 登録と同じ経路から、外部ログイン・招待・戻り先を組み立てる。 */
export function clientLoginPaths(provider: string) {
  const encoded = encodeURIComponent(provider);
  const bind = (path: string) => path.replace(":provider", () => encoded);
  return {
    login: bind(clientSessionOperations.login.path),
    invitation: bind(clientSessionOperations.invitation.path),
    callback: bind(clientSessionOperations.callback.path),
  };
}

/** 登録と同じ経路から、Git連携の個別経路と戻り先を組み立てる。 */
export function gitHostConnectionPaths(id: string) {
  const encoded = encodeURIComponent(id);
  const bind = (path: string) =>
    path.replace(":hostConnectionId", () => encoded);
  return {
    connection: bind(gitConnectionOperations.read.path),
    callback: bind(gitConnectionOperations.callback.path),
  };
}

/** HTTPとMCPが共有する短期ロック競合の理由と再試行間隔。 */
export const workContention = {
  status: "blocked",
  reason: "lock_contended",
  retryAfterSeconds: 1,
} as const;

export const requestBodyCapacityUnavailable =
  "request_body_capacity_unavailable";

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

const workId = {
  type: "string",
  pattern: RESOURCE_ID.source,
} as const;
const workUuid = { type: "string", pattern: UUID_V4.source } as const;
const workTitle = {
  type: "string",
  pattern: "^(?=.*\\S)[^\\u0000-\\u001f\\u007f\\u2028\\u2029]+$",
} as const;
const decisionText = {
  type: "string",
  pattern:
    "^(?=[\\s\\S]*\\S)[^\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f]+$",
} as const;
function closedFields(
  properties: Record<string, object>,
  optional: readonly string[] = [],
) {
  return {
    type: "object",
    additionalProperties: false,
    properties,
    required: Object.keys(properties).filter((key) => !optional.includes(key)),
  } as const;
}
const string = { type: "string" } as const;
// HTTPの受信量。保存側の容量やMCPの受付量ではない。
const executionHttpBodyBytes = 4 * 1024 * 1024;
export const workspaceHttpBodyBytes = 16 * 1024;
const repositoryActionTokenParameter = {
  name: "X-CRDD-Action-Token",
  in: "header",
  required: true,
  schema: string,
} as const;
const boolean = { type: "boolean" } as const;
const integer = { type: "integer", minimum: 0 } as const;
const nullValue = { type: "null" } as const;
const reason = { ...string, pattern: "^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$" };
const values = (...options: string[]) => ({
  type: "string",
  enum: options,
});
const nullable = (schema: object) => ({ anyOf: [schema, nullValue] });
const arrayOf = (schema: object) => ({ type: "array", items: schema });

const json = {
  description:
    "要求を処理した結果。照会対象の状態と受付後の進行結果は本文で区別する。",
  content: { "application/json": { schema: { type: "object" } } },
};
const apiErrorSchema = (details?: object) =>
  closedFields({ error: reason, ...(details && { details }) }, ["details"]);
export const apiErrorContent = {
  "application/json": { schema: apiErrorSchema() },
};
export const errorResponse = (description: string, details?: object) => ({
  description,
  content: details
    ? { "application/json": { schema: apiErrorSchema(details) } }
    : apiErrorContent,
});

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
const gitObjectId = { ...string, pattern: GIT_OBJECT_ID.source };
/** MCPツール名を変えず、対応するOpenAPIの操作IDだけをcamelCaseにする。 */
const formatToolOperationId = (tool: `crdd.${string}`) =>
  tool
    .slice("crdd.".length)
    .replace(/_([a-z0-9])/gu, (_, next: string) => next.toUpperCase());
const formatHeadOperationId = (getOperationId: string) =>
  `head${getOperationId.charAt(0).toUpperCase()}${getOperationId.slice(1)}`;
const localAccess = [] as const;
const statusLocation = {
  Location: {
    required: true,
    description: "この要求の状態をGETで確認する同一Server内の相対URL。",
    schema: { type: "string", format: "uri-reference" },
  },
} as const;
const workContentionDetails = closedFields({
  status: values(workContention.status),
  reason: values(workContention.reason),
});
const workRetryAfter = {
  "Retry-After": {
    description:
      "短期のロック競合を確認し、要求の処置を発行していない場合だけ返す。結果不明の再送には使わない。",
    schema: {
      type: "integer",
      const: workContention.retryAfterSeconds,
    },
  },
};

const managementFailure = {
  oneOf: [
    closedFields({
      status: { const: "rejected" },
      reason: values(
        "management_request_rejected",
        "management_revision_conflict",
      ),
    }),
    closedFields({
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

/** 共有管理は単体版OpenAPIで経路を公開せず、応答型だけを掲載する。 */
export const managementErrorSchema = apiErrorSchema(managementFailure);

const headResponses = {
  ...withoutResponseContent(readResponses),
  "200": { description: "取得可能。本文なし。" },
};
const aiSelectionReadResponses = {
  ...readResponses,
  "200": {
    description:
      "設定状態、技術カタログ、追加通信先および現在の管理セッションでの保存可否を取得した。通信先の観測不能はnullで表す。",
    content: {
      "application/json": {
        schema: closedFields({
          canSave: { type: "boolean" },
          selection: closedFields({
            status: values("available", "missing", "blocked"),
            reason: { anyOf: [string, nullValue] },
            snapshot: { anyOf: [{ type: "object" }, nullValue] },
          }),
          catalog: closedFields({
            identity: string,
            catalog: closedFields({ models: arrayOf({ type: "object" }) }),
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

const aiSelectionSetupFailure = closedFields({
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
const aiSelectionSaveFailure = closedFields(
  {
    status: { const: "blocked" },
    snapshot: nullValue,
    reason,
    recoveryId: string,
    setupFailure: aiSelectionSetupFailure,
  },
  ["recoveryId", "setupFailure"],
);
const aiSelectionSaveUnknown = closedFields(
  {
    status: { const: "unknown" },
    snapshot: nullValue,
    reason,
    publication: values("not_published", "unconfirmed", "confirmed"),
    cleanupConfirmed: boolean,
    recoveryId: nullable(string),
    setupFailure: aiSelectionSetupFailure,
    temporary: nullable(
      closedFields({
        repositoryBinding: string,
        boundaryIdentity: string,
        relativePath: string,
        identity: nullable(
          closedFields(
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

/** 疎通の識別値は応答とその仕様で共用する。 */
export const healthContract = "crdd/server/health";
export const healthOperation = {
  method: "get",
  path: "/health",
  operationId: "getServerHealth",
  summary: "HTTP入口の稼働状態を取得",
  description: "疎通結果であり、AI・Repository・復旧状態の正常性を証明しない。",
  security: [],
  responses: {
    ...readResponses,
    "200": {
      description: "HTTPサーバーは応答可能。",
      content: {
        "application/json": {
          schema: closedFields({
            contract: { const: healthContract },
            status: { const: "ready" },
            mode: values("repository", "shared"),
          }),
        },
      },
    },
  },
} as const satisfies HttpOperationDescription;

export const artifactOperations = {
  change: {
    method: "get",
    path: `${repositoryResourcePath}/changes/:changeId`,
    operationId: "getChangeDocument",
    summary: "指定リポジトリの変更正本文書を取得",
    description: "指定した変更IDの正本文書を返す。",
    security: [],
    parameters: ["repositoryId", "changeId"].map((name) => ({
      name,
      in: "path",
      required: true,
      schema: string,
    })),
    responses: readResponses,
  },
  owner: {
    method: "get",
    path: `${repositoryResourcePath}/artifacts`,
    operationId: "getOwnerArtifact",
    summary: "指定リポジトリの公開対象文書の一覧または本文を取得",
    description:
      "pathを省略すると公開対象文書の一覧を返す。pathを指定すると、その文書の本文だけを返す。",
    security: [],
    parameters: [
      { name: "repositoryId", in: "path", required: true, schema: string },
      { name: "path", in: "query", required: false, schema: string },
    ],
    responses: {
      ...readResponses,
      "400": writeErrors["400"],
      "401": loginRequiredResponse,
      "403": writeErrors["403"],
    },
  },
} as const satisfies Record<string, HttpOperationDescription>;

const aiSelectionPath = `${repositoryResourcePath}/ai-selection`;
export const aiSelectionOperations = {
  read: {
    method: "get",
    path: aiSelectionPath,
    pathParameters: [
      { name: "repositoryId", in: "path", required: true, schema: string },
    ],
    operationId: "readAiSelection",
    summary: "RepositoryのAI選定設定を取得",
    description: "保存済みの設定と、現在の接続で保存できるかどうかを返す。",
    security: [],
    responses: aiSelectionReadResponses,
    headSummary: "RepositoryのAI選定設定を本文なしで照会",
  },
  save: {
    method: "put",
    path: aiSelectionPath,
    operationId: "saveAiSelection",
    summary: "RepositoryのAI選定設定を保存",
    description:
      "保存側で現在値と認可を確認する。本文に対象リポジトリ・改訂を指定しない。",
    security: [],
    parameters: [repositoryActionTokenParameter],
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
      "404": errorResponse(
        "対象が見つからない、または対象への書込みが許可されていない。",
      ),
      "409": errorResponse(
        "保存処理の途中でAI選定の現在値が変わった。",
        closedFields({
          status: { const: "conflict" },
          reason: { const: "ai_selection_identity_conflict" },
          snapshot: nullValue,
        }),
      ),
      "503": errorResponse(
        "処置前に対象を観測できない場合は workspace_unavailable。処置後に保存結果又は後処理を確認できない場合は ai_selection_outcome_unconfirmed。",
        {
          oneOf: [aiSelectionSaveFailure, aiSelectionSaveUnknown],
        },
      ),
    },
  },
} as const satisfies Record<string, HttpOperationDescription>;

const decisionBasis = { taskId: workId, attemptId: workId };
const workDecisionTargetPairs = [
  ["continuation", "task"],
  ["acceptance", "objective"],
] as const;
const workDecisionId = { type: "string", pattern: UUID_V4.source } as const;

const pageLimit = { type: "integer", minimum: 1, maximum: 50 } as const;
export const readPageDefault = 20;
const pageLimitWithDefault = {
  ...pageLimit,
  default: readPageDefault,
} as const;

export const workDecisionStates = [
  "open",
  "answered",
  "applying",
  "applied",
  "closed",
] as const;

export const workDecisionListFields = {
  limit: pageLimitWithDefault,
  cursor: workDecisionId,
  targetKind: { type: "string", enum: ["task", "objective"] },
  targetId: { type: "string", pattern: RESOURCE_ID.source },
  status: { type: "string", enum: workDecisionStates },
} as const;

const workDecisionOutput = closedFields(
  {
    id: workDecisionId,
    kind: values("continuation", "acceptance"),
    target: closedFields({
      kind: workDecisionListFields.targetKind,
      id: workId,
    }),
    basis: closedFields(decisionBasis),
    question: { type: "string" },
    status: workDecisionListFields.status,
    requestedAt: { type: "string", format: "date-time" },
    answer: {
      anyOf: [
        { type: "null" },
        closedFields(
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
              items: closedFields({ ...decisionBasis, evidenceId: workId }),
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
const workDecisionUnavailableDetails = [
  workContentionDetails,
  closedFields(
    {
      status: values("unconfirmed"),
      decisionId: workDecisionId,
      recoveryId: string,
    },
    ["decisionId", "recoveryId"],
  ),
];
const workDecisionWriteFailures = {
  "400": errorResponse("判断の入力が不正。"),
  "401": loginRequiredResponse,
  "403": errorResponse("現在の権限がない。"),
  "404": errorResponse("確認できる判断または対象がない。"),
  "409": errorResponse(
    "対象の状態または判断の状態が適用条件に合わない。",
    closedFields({
      status: values("blocked"),
      reason: values(...workDecisionConflictReasons),
    }),
  ),
  "413": errorResponse("本文が上限を超えた。"),
  "415": errorResponse("本文はJSONのみ。"),
  "503": workUnavailableResponse(
    "一時的なロック競合、または判断の保存・適用を確認できない。",
    { oneOf: workDecisionUnavailableDetails },
  ),
};
const workDecisionReadFailures = {
  "400": errorResponse("照会の入力が不正。"),
  "401": loginRequiredResponse,
  "403": errorResponse("現在の権限がない。"),
  "503": errorResponse("判断を観測できない。"),
};
const workDecisionUpdated = {
  "200": describeJsonResponse("本人の判断を更新した。", workDecisionOutput),
};
const requestDecisionDescription =
  "継続判断は停止した試行のTaskに付け、根拠のTask IDは対象と同じにします。Objective配下の試行もTaskを指定します。独立レビューの上限で停止した試行では、元の回答者に現在の停止に保存された判断IDと設問を返します。入力の設問で置き換えず、以前の周の判断は開きません。成果受入はObjectiveだけに付けます。";
const workDecisionWrites = {
  requestDecision: {
    method: "post",
    maxBodyBytes: executionHttpBodyBytes,
    path: workDecisionCollection,
    operation: "requestDecision",
    resource: "decision",
    tool: "crdd.request_decision",
    summary: "判断を要求",
    description: requestDecisionDescription,
    success: {
      "201": {
        ...describeJsonResponse("本人の判断を登録した。", workDecisionOutput),
        headers: statusLocation,
      },
      "200": describeJsonResponse(
        "既存のレビュー継続判断を返した。",
        workDecisionOutput,
      ),
    },
    failures: workDecisionWriteFailures,
    schema: {
      ...closedFields({
        kind: {
          type: "string",
          enum: workDecisionTargetPairs.map(([kind]) => kind),
        },
        target: closedFields({
          kind: {
            type: "string",
            enum: workDecisionTargetPairs.map(([, target]) => target),
          },
          id: workId,
        }),
        basis: closedFields(decisionBasis),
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
    maxBodyBytes: executionHttpBodyBytes,
    path: `${workDecisionItem}/answers`,
    operation: "answerDecision",
    resource: "decision",
    tool: "crdd.answer_decision",
    summary: "判断に回答",
    description: "回答を保存します。回答だけでは実行を再開しません。",
    success: workDecisionUpdated,
    failures: workDecisionWriteFailures,
    schema: {
      ...closedFields({
        selectedOption: {
          type: "string",
          enum: ["resume", "cancel", "accept", "return", "wait"],
        },
        comment: { anyOf: [decisionText, { type: "null" }] },
        evidence: {
          type: "array",
          items: closedFields({
            ...decisionBasis,
            evidenceId: workId,
          }),
        },
      }),
      required: ["selectedOption", "comment"],
    },
  },
  applyDecision: {
    method: "post",
    maxBodyBytes: executionHttpBodyBytes,
    path: `${workDecisionItem}/apply`,
    operation: "applyDecision",
    resource: "decision",
    tool: "crdd.apply_decision",
    summary: "判断を適用",
    description:
      "保存済みの回答を対象へ適用します。状態や現在の認可が合わない場合は処置しません。",
    success: workDecisionUpdated,
    failures: {
      ...workDecisionWriteFailures,
      "503": workUnavailableResponse(
        "再開を引き受けられない、一時的なロック競合、または判断の保存・適用を確認できない。",
        {
          oneOf: [
            ...workDecisionUnavailableDetails,
            closedFields({
              status: values("blocked"),
              reason: values("attempt_dispatch_unavailable"),
            }),
          ],
        },
      ),
    },
    schema: closedFields({}),
  },
  closeDecision: {
    method: "post",
    maxBodyBytes: executionHttpBodyBytes,
    path: `${workDecisionItem}/close`,
    operation: "closeDecision",
    resource: "decision",
    tool: "crdd.close_decision",
    summary: "判断を閉鎖",
    description: "理由を指定して対象の判断を閉じます。",
    success: workDecisionUpdated,
    failures: workDecisionWriteFailures,
    schema: closedFields({ reason: decisionText }),
  },
} as const;

/** PathまたはToolから搬送された値を同じ判断操作にする。 */
export function readWorkDecisionCommand(
  action: keyof typeof workDecisionWrites,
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

const workDecisionReads = {
  listDecisions: {
    method: "get",
    path: workDecisionCollection,
    operation: "listDecisions",
    resource: "decision",
    tool: "crdd.list_decisions",
    summary: "判断の一覧を取得",
    description: "本人が扱える判断を、対象と状態で絞って取得します。",
    httpQuery: Object.entries(workDecisionListFields).map(([name, schema]) => ({
      ...query(name, false, schema),
      ...(name === "targetKind" || name === "targetId"
        ? { description: "対象を絞る場合は種類とIDを両方指定する。" }
        : {}),
    })),
    success: {
      "200": describeJsonResponse(
        "取得できる判断と次ページ。",
        closedFields({
          decisions: { type: "array", items: workDecisionOutput },
          continuation: { anyOf: [workDecisionId, { type: "null" }] },
        }),
      ),
    },
    failures: workDecisionReadFailures,
  },
  readDecision: {
    method: "get",
    path: workDecisionItem,
    operation: "readDecision",
    resource: "decision",
    tool: "crdd.get_decision",
    summary: "判断を取得",
    description: "本人が扱える判断を、判断IDで取得します。",
    success: {
      "200": describeJsonResponse("本人の判断。", workDecisionOutput),
    },
    failures: {
      ...workDecisionReadFailures,
      "404": errorResponse("確認できる判断がない。"),
    },
  },
} as const;

/** 判断の経路、名前と本文をHTTPとMCPで共用する。 */
export const workDecisionOperations = {
  ...workDecisionWrites,
  ...workDecisionReads,
};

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

const workspaceDiffFields = {
  comparison: { type: "string", enum: WORKSPACE_DIFF_COMPARISONS },
  path: { type: "string", minLength: 1 },
} as const;
const workspaceRegistrationFields = {
  workspaceId: { type: "string", pattern: UUID.source },
  name: { type: "string", minLength: 1, maxLength: 128 },
  baseBranch: { type: "string", pattern: WORKSPACE_BASE_BRANCH.source },
  baseCommit: { type: "string", pattern: GIT_OBJECT_ID.source },
  acceptUncommittedChangesExcluded: { type: "boolean" },
} as const;
const workspaceRegistrationRequired = [
  "workspaceId",
  "name",
  "baseBranch",
  "baseCommit",
] as const;

/** Gitに一つの安全なリポジトリ相対Pathを渡す入力の形。 */
const workspaceIndexPathSchema = {
  type: "string",
  minLength: 1,
  maxLength: WORKSPACE_INDEX_PATH_MAX_LENGTH,
  pattern: WORKSPACE_INDEX_PATH.source,
} as const;

/** HTTPとMCPがIndexを指定するコミット入力の形。 */
const workspaceCommitMessageSchema = {
  type: "string",
  maxLength: WORKSPACE_COMMIT_MESSAGE_MAX_LENGTH,
  pattern: WORKSPACE_COMMIT_MESSAGE.source,
} as const;

const workspaceAnyId = {
  anyOf: [{ const: "direct" }, workspaceRegistrationFields.workspaceId],
} as const;
const isolationWorkspaceId = { type: "string", pattern: UUID.source };
const workspaceExecutionId = {
  anyOf: [values("direct"), isolationWorkspaceId],
};
const workspaceOid = { type: "string", pattern: GIT_OBJECT_ID.source } as const;
const workspacePathFields = { path: workspaceIndexPathSchema };
const workspaceIndexFields = {
  workspaceId: workspaceAnyId,
  ...workspacePathFields,
};
const workspaceTargetFields = { workspaceId: workspaceAnyId };
const workspaceCursor = {
  anyOf: [{ const: "direct" }, { type: "string", pattern: UUID.source }],
};
const workspacePagination = {
  cursor: workspaceCursor,
  limit: pageLimit,
};
const workspaceTreeFields = {
  directory: { type: "string" },
  cursor: { type: "string" },
  ignored: {
    type: "boolean",
    description: "trueでGitが除外した未追跡の名前だけを一覧します。",
  },
};
const workspaceRenameFields = { name: workspaceRegistrationFields.name };
const workspaceReadAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
} as const;
const workspaceWriteAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
} as const;
const workspaceIdempotentWrite = {
  ...workspaceWriteAnnotations,
  idempotentHint: true,
};
const workspaceDestructiveWrite = {
  ...workspaceWriteAnnotations,
  destructiveHint: true,
};
const workspaceIgnoreFields = {
  pattern: {
    type: "string",
    minLength: 1,
    maxLength: 4096,
    description:
      "リポジトリ直下の .gitignore の利用者区画に置く1行のパターン。",
  },
};
const workspaceRevisionFields = { revisionIdentity: workspaceOid };
const localHttpPushFields = {
  destination: { type: "string" },
  destinationIdentity: { type: "string", pattern: "^[0-9a-f]{64}$" },
  branch: { type: "string" },
  ...workspaceRevisionFields,
  humanConfirmed: { const: true },
};

const blockedWorkspaceGitWrite = repositoryActionResult("blocked");
const workspaceGitWriteFailures = {
  ...writeErrors,
  "400": errorResponse("対象・クエリ・本文の入力が不正（invalid_request）。"),
  "403": errorResponse(
    "現在のアクセス条件又は搬送条件が不成立。単体ではManifestがない、またはGitのメールがない・設定を読めない場合も403（repository_manifest_missing・git_principal_unavailable）。",
  ),
  "401": loginRequiredResponse,
  "404": errorResponse(
    "書込みできる対象のリポジトリまたは作業領域を確認できない。",
  ),
  "409": errorResponse(
    "同じ作業領域が実行中または他のGit書込みに使用されている（workspace_busy）。",
    blockedWorkspaceGitWrite,
  ),
  "422": errorResponse(
    "認可は成立したが、Gitが要求された操作を拒否した。",
    blockedWorkspaceGitWrite,
  ),
  "503": errorResponse(
    "リポジトリまたはManifestを判断できない場合はworkspace_unavailable（detailsなし）。発行後に結果を確認できない場合はrepository_action_outcome_unconfirmed。",
    {
      oneOf: [repositoryActionResult("unknown"), blockedWorkspaceGitWrite],
    },
  ),
};

const workRequestFailures = {
  "400": errorResponse("パス・問い合わせ・本文が不正。"),
  "401": errorResponse("共有接続でログインしていない。"),
  "403": errorResponse("現在の権限がない、または要求を許可できない。"),
};
const workStorageUnconfirmedDescription =
  "書込みの一時的なロック競合、または現在の状態や処置結果を確認できない。";
const workStoredReadFailures = {
  ...workRequestFailures,
  "503": errorResponse(
    workStorageUnconfirmedDescription,
    closedFields(
      { status: values("blocked"), reason: values("storage_unavailable") },
      ["reason"],
    ),
  ),
};
const workDefinitionReadDenied = errorResponse(
  "現在の読取り権限がない、または保存済みの定義は機密を含むため公開できない（definition_not_permitted）。",
);
const workDefinitionReadFailures = {
  ...workStoredReadFailures,
  "403": workDefinitionReadDenied,
};
const workStoredHeadDescription = "共有配置ではGETと同じ読取り認可が必要。";

const workspaceSummary = closedFields({
  workspaceId: workspaceExecutionId,
  name: workspaceRegistrationFields.name,
});
const blockedWorkspaceObservation = closedFields({
  status: values("blocked"),
  reason: values("workspace_unavailable"),
});
const workspaceSummaryFailures = {
  "400": errorResponse("作業領域IDまたは入力が不正。"),
  "401": loginRequiredResponse,
  "403": errorResponse("現在の権限がない。"),
  "404": errorResponse("指定した作業領域がない。"),
  "503": errorResponse(
    "作業領域の観測または保存結果を確認できない。",
    blockedWorkspaceObservation,
  ),
};
const workspaceChangeFailures = {
  "400": errorResponse("対象ID、パス、比較方法が不正。"),
  "401": errorResponse("共有でログインしていない。"),
  "403": errorResponse("現在の読取り権限がない。"),
  "404": errorResponse("指定した対象またはコミット済みの差分がない。"),
  "503": errorResponse(
    "現在の作業領域・認可・差分を確認できない。",
    blockedWorkspaceObservation,
  ),
};
const workspaceChangeBase = {
  workspaceId: workspaceExecutionId,
  head: workspaceOid,
};
const workspaceChangePath = workspaceDiffFields.path;
const workspaceChangePaths = arrayOf(workspaceChangePath);
const workspaceReadFailures = {
  "400": errorResponse("照会の入力が不正。"),
  "401": loginRequiredResponse,
  "403": errorResponse(
    "現在の権限がない。単体ではManifestがない、またはGitのメールがない・設定を読めない場合も403（repository_manifest_missing・git_principal_unavailable）。",
  ),
};
const workspaceIgnoreReadFailures = {
  "400": writeErrors["400"],
  "401": loginRequiredResponse,
  "403": errorResponse("現在の権限がない、または保護対象を除外から戻す指定。"),
  "404": errorResponse("対象の作業領域がない。"),
  "409": errorResponse(".gitignoreに管理区画がない、または作業領域を実行中。"),
  "503": errorResponse("除外状態を確認できない。"),
};
const workspaceIgnoreWriteFailures = {
  ...workspaceIgnoreReadFailures,
  "503": workUnavailableResponse(
    "一時的なロック競合、または除外状態を確認できない。",
    {
      oneOf: [
        workContentionDetails,
        closedFields({
          status: values("blocked"),
          reason: values("workspace_ignore_unconfirmed"),
        }),
      ],
    },
  ),
};
const workspaceSubmoduleReadFailures = {
  "400": writeErrors["400"],
  "401": loginRequiredResponse,
  "403": errorResponse(
    "現在の権限がない、または一覧に機密を含む。単体ではManifestがない、またはGitのメールがない・設定を読めない場合も403（repository_manifest_missing・git_principal_unavailable）。",
  ),
  "404": errorResponse("対象の作業領域、または指定した子がない。"),
  "503": errorResponse("子の状態を確認できない。"),
};
const workspaceSubmoduleWriteFailures = {
  ...workspaceSubmoduleReadFailures,
  "409": errorResponse(
    "子の版が手元にない（workspace_submodule_fetch_required）、子に変更がある（workspace_submodule_changed）、または作業領域を実行中。",
  ),
  "413": writeErrors["413"],
  "415": writeErrors["415"],
  // 展開は作業領域の排他と競合した場合も409で返すため、503はロック競合を含まない。
  "503": errorResponse(
    "展開の結果を確認できない（workspace_submodule_unconfirmed）。",
    closedFields({
      status: values("unknown"),
      reason: values("workspace_submodule_unconfirmed"),
    }),
  ),
};
const workspaceSubmoduleRow = closedFields({
  path: workspaceIndexPathSchema,
  gitlink: workspaceOid,
  head: nullable(workspaceOid),
  state: values("expanded", "different", "unexpanded", "fetch_required"),
});
const workspaceSubmoduleUncommitted = closedFields({
  path: workspaceIndexPathSchema,
  name: nullable(workspaceIndexPathSchema),
  change: values("added", "deleted"),
});
/** 宣言から外れた子と、その作業ツリーの残り・手元のコピーの処置（H1・H8）。 */
const workspaceRetiredSubmodules = {
  ...arrayOf(
    closedFields({
      name: workspaceIndexPathSchema,
      path: workspaceIndexPathSchema,
      result: values(
        "removed",
        "kept_uncommitted",
        "kept_in_use",
        "kept_unobservable",
        "kept_unauthorized",
        "removal_unconfirmed",
      ),
    }),
  ),
  minItems: 1,
  description:
    "宣言から外れた子（nameは宣言名、pathは操作前の宣言のパス）と処置。removedは作業ツリーの残りと手元のコピーを消した（送っていないコミットも失われ得る）、kept_uncommittedは子に未コミットの変更があるため残した、kept_in_useはパスが追跡中・別の所有物・別の子の管理領域を含むため残した、kept_unobservableは観測できないため残した、kept_unauthorizedは消す直前に呼出し側の認可を確認できなかったため残した、removal_unconfirmedは消し始めた後に結果を確かめられない。該当がなければ欄を省く。",
};
const workspaceRevisionName = {
  type: "string",
  minLength: 1,
  maxLength: 256,
  pattern: "^(?!-)[^\\u0000-\\u0020\\u007f\\\\]+$",
  description:
    "完全なコミットID（40桁）か、子のリモートのブランチ名。ブランチ名は取得して確定したコミットIDを応答のheadで返す。",
};
const workspaceSubmoduleUrl = {
  type: "string",
  minLength: 1,
  maxLength: 4096,
  pattern: "^[^\\u0000-\\u0020\\u007f]+$",
  description:
    "子の取得先。共有は連携済みGitホストのHTTPS URLと、originを基準に同じホストへ解決される相対URL（./・../で始まる）だけ。単体は https・ssh・相対URL。file・ローカルパス・ext:: は拒否する。",
};
const workspaceSubmoduleChangeFields = {
  add: {
    path: workspaceIndexPathSchema,
    url: workspaceSubmoduleUrl,
    revision: workspaceRevisionName,
    name: {
      ...workspaceIndexPathSchema,
      description: "`.gitmodules` の宣言名。省略時はpath。",
    },
  },
  update: { path: workspaceIndexPathSchema, revision: workspaceRevisionName },
  delete: {
    path: {
      ...workspaceIndexPathSchema,
      description:
        "外す現役の子のパス。作業ツリーの子・手元のコピー・`.gitmodules`の宣言を消す（送っていないコミットも失われ得る）。",
    },
  },
} as const;
/** 取り込み・プルの結果。どちらも同じ形で、取り込みだけ取り込み元を返す。 */
const workspaceMergeOutcome = {
  oneOf: [
    closedFields(
      {
        status: values("merged"),
        workspaceId: workspaceExecutionId,
        head: workspaceOid,
        staleSubmodules: { ...arrayOf(string), minItems: 1 },
        retiredSubmodules: workspaceRetiredSubmodules,
        sourceWorkspaceId: workspaceExecutionId,
        sourceCommit: workspaceOid,
      },
      [
        "staleSubmodules",
        "retiredSubmodules",
        "sourceWorkspaceId",
        "sourceCommit",
      ],
    ),
    closedFields(
      {
        status: values("already_integrated"),
        workspaceId: workspaceExecutionId,
        head: workspaceOid,
        sourceWorkspaceId: workspaceExecutionId,
        sourceCommit: workspaceOid,
      },
      ["sourceWorkspaceId", "sourceCommit"],
    ),
  ],
};
const workspaceMergeDescription =
  "取り込みを確認したか、既に取り込まれている。merged の staleSubmodules は、gitlinkが変わったが新しい版への追従を確認できなかった子の相対Path（マージ前に別の版だった、手元に新しい版がない、取得元に外部コマンドを起動し得る設定がある、作業ツリーの宣言がHEADと違う、追従の直前に認可を確認できなかった、または観測できない）。プルでは、追従する子の版が手元になければ同じ資格で取得を試み、取得できなかった子もここに入る。merged の retiredSubmodules は、操作前のHEADで宣言され完了後のHEADで宣言されていない子の処置（競合なく完了した場合だけ）。";
const workspaceGitBlocked = (...reasons: string[]) =>
  closedFields({ status: values("blocked"), reason: values(...reasons) });
const workspaceGitUnconfirmed = (...reasons: string[]) =>
  closedFields({
    status: values("unconfirmed"),
    reason: values(...reasons),
  });
const retrievalRejectedReasons = [
  "retrieval_url_unsupported",
  "retrieval_revision_unavailable",
  "retrieval_rejected",
  "remote_host_unverified",
  "remote_authentication_failed",
] as const;
/** 実際に返すエラーコードを列挙した拒否の本文。detailsは理由を持つ場合だけ。 */
const workspaceGitError = (
  description: string,
  errors: readonly string[],
  details?: object,
) => ({
  description,
  content: {
    "application/json": {
      schema: closedFields(
        { error: values(...errors), ...(details && { details }) },
        ["details"],
      ),
    },
  },
});
/** 衝突した既存の子（残骸を含む）。pathは宣言・記録にない手元のコピーだけの場合null。 */
const workspaceSubmoduleConflictDetails = closedFields({
  name: workspaceIndexPathSchema,
  path: nullable(workspaceIndexPathSchema),
});
/** 取り込み・取得・プル・子の操作が共用する拒否の意味。理由は transport/outcome.ts の明示表と対応する。 */
function workspaceGitFailures(
  conflicts: readonly string[],
  unconfirmed: readonly string[],
  options: Readonly<{
    retrieval?: boolean;
    named?: boolean;
    child?: boolean;
    bodyless?: boolean;
  }> = {},
) {
  const inputReasons = [
    ...(options.named ? ["commit_merge_input_invalid"] : []),
    ...(options.retrieval ? ["retrieval_input_invalid"] : []),
    ...(options.child ? ["workspace_submodule_invalid_input"] : []),
  ];
  return {
    "400": workspaceGitError(
      `入力が不正（invalid_request）。detailsがある場合は理由（${inputReasons.join("・") || "なし"}）。`,
      ["invalid_request"],
      inputReasons.length > 0
        ? workspaceGitBlocked(...inputReasons)
        : undefined,
    ),
    "401": workspaceGitError(
      "共有Serverではログインが必要（login_required）。",
      ["login_required"],
    ),
    "403": workspaceGitError(
      [
        "Originや操作トークンなどの受付条件を満たさない（repository_action_rejected）。",
        options.retrieval
          ? "共有で連携済みホスト以外への取得・本人の資格がない・失効した場合はretrieval_not_authorized（何も取得しない。details.reason: retrieval_not_authorized）。"
          : "",
        "共有でGitホストに未連携ならgit_host_link_required。",
        options.named
          ? "マージコミットの名義（共有は連携した本人、単体はローカルのGitのuser.name・user.email）を確認できない場合はgit_commit_identity_unavailable。"
          : "",
        "単体ではManifestがない、またはGitのメールがない・設定を読めない場合も403（repository_manifest_missing・git_principal_unavailable）。",
      ].join(""),
      [
        "request_rejected",
        "repository_action_rejected",
        "git_host_link_required",
        "repository_manifest_missing",
        "git_principal_unavailable",
        ...(options.retrieval ? ["retrieval_not_authorized"] : []),
        ...(options.named ? ["git_commit_identity_unavailable"] : []),
      ],
      options.retrieval
        ? workspaceGitBlocked("retrieval_not_authorized")
        : undefined,
    ),
    "404": workspaceGitError(
      options.child
        ? "書込みできる対象のリポジトリまたは作業領域を確認できない（resource_not_found、detailsなし）、または指定した子がない（details.reason: workspace_submodule_not_found）。"
        : "書込みできる対象のリポジトリまたは作業領域を確認できない（resource_not_found）。",
      ["resource_not_found"],
      options.child
        ? workspaceGitBlocked("workspace_submodule_not_found")
        : undefined,
    ),
    "409": workspaceGitError(
      "作業領域を実行中または他の操作に使用中（workspace_busy）、または作業領域の状態が条件を満たさない（workspace_conflict）。" +
        (options.child
          ? "workspace_submodule_conflictでは、衝突した既存の子（中断・競合で残った残骸を含む）が分かる場合にdetails.detailsで名前とパスを返す。"
          : ""),
      ["workspace_conflict"],
      options.child
        ? {
            oneOf: [
              workspaceGitBlocked("workspace_busy", ...conflicts),
              closedFields({
                status: values("blocked"),
                reason: values("workspace_submodule_conflict"),
                details: workspaceSubmoduleConflictDetails,
              }),
            ],
          }
        : workspaceGitBlocked("workspace_busy", ...conflicts),
    ),
    ...(!options.bodyless && {
      "413": workspaceGitError("受信上限を超えた（request_body_too_large）。", [
        "request_body_too_large",
      ]),
      "415": workspaceGitError("本文はJSONのみ（invalid_content_type）。", [
        "invalid_content_type",
      ]),
    }),
    ...(options.retrieval && {
      "422": workspaceGitError(
        "取得先がGitの通信を拒否した、または使えない取得先。単体のsshでホストを確認できない場合はremote_host_unverified（手元で一度接続して確認する）、鍵で認証できない場合はremote_authentication_failed（鍵をssh-agentに登録する）。その他はrepository_action_rejected。",
        [
          "repository_action_rejected",
          "remote_host_unverified",
          "remote_authentication_failed",
        ],
        workspaceGitBlocked(...retrievalRejectedReasons),
      ),
    }),
    "503": workspaceGitError(
      [
        "作業領域を確かめられない（workspace_unavailable。何も処置していない）、または処置の結果を確かめられない（workspace_outcome_unconfirmed）。未分類の理由はstatus: unconfirmedでここに含む。",
        options.bodyless
          ? ""
          : "共有の受信枠が足りない場合はrequest_body_capacity_unavailable（detailsなし）。",
        "リポジトリまたはManifestを判断できない場合もworkspace_unavailable（detailsなし）。同じ要求を自動で再送しない。",
      ].join(""),
      [
        "workspace_unavailable",
        "workspace_outcome_unconfirmed",
        ...(options.bodyless ? [] : [requestBodyCapacityUnavailable]),
        ...(options.child ? ["workspace_submodule_unconfirmed"] : []),
      ],
      {
        oneOf: [
          workspaceGitBlocked(
            "workspace_unavailable",
            ...(options.retrieval ? ["retrieval_target_unavailable"] : []),
            ...(options.child ? ["workspace_submodule_unconfirmed"] : []),
          ),
          workspaceGitUnconfirmed(...unconfirmed),
          closedFields({ status: values("unconfirmed"), reason }),
        ],
      },
    ),
  };
}
const mergeConflictReasons = [
  "commit_merge_source_changed",
  "commit_merge_target_changed",
  "commit_merge_in_progress",
  "commit_merge_conflict",
  "commit_merge_driver_unsupported",
  "commit_merge_worktree_changes",
] as const;
const submoduleConflictReasons = [
  "workspace_submodule_conflict",
  "workspace_submodule_changed",
  "workspace_submodule_declaration_unsupported",
] as const;
const workspaceSubmoduleChanged = (description: string) => ({
  "200": describeJsonResponse(
    description,
    closedFields({
      status: values("completed"),
      workspaceId: workspaceExecutionId,
      path: workspaceIndexPathSchema,
      head: nullable(workspaceOid),
    }),
  ),
});

const workspaceIgnoreWritten = {
  "200": describeJsonResponse(
    "作業領域の除外操作の結果。",
    closedFields({ status: values("completed"), changed: boolean }),
  ),
};

/** 作成・破棄が共用する拒否に、それぞれの入力と回復参照の境界を加える。 */
function workspaceLifecycleFailures(create: boolean) {
  return {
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
      closedFields({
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
            ...closedFields({
              status: values("unconfirmed"),
              reason: values("workspace_unavailable"),
              workspaceId: isolationWorkspaceId,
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
  };
}

function workspaceTool<const Tool extends `crdd.${string}`>(
  tool: Tool,
  order: number,
  summary: string,
  description: string,
  fields: Readonly<Record<string, object>>,
  annotations: Readonly<{
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint?: boolean;
  }> = workspaceReadAnnotations,
  required: readonly string[] = Object.keys(fields),
) {
  return {
    tool,
    summary,
    description,
    mcp: {
      order,
      annotations,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["repositoryId", ...required],
        properties: {
          repositoryId: { type: "string", pattern: RESOURCE_ID.source },
          ...fields,
        },
      },
    },
  };
}

/** 公開経路、MCP名と入力契約を同じ作業領域操作へ結び付ける。 */
export const workspaceOperations = {
  list: {
    method: "get",
    path: workspaceCollection,
    operation: "list",
    resource: "workspace",
    httpQuery: [
      query("cursor", false, workspaceExecutionId),
      query("limit", false, pageLimitWithDefault),
    ],
    headSummary: "一覧の状態を本文なしで確認",
    headDescription: workStoredHeadDescription,
    success: {
      "200": describeJsonResponse(
        "登録済み作業領域のIDと表示名を返す。実行可能性と待機行列の内容は含まない。",
        closedFields({
          workspaces: {
            type: "array",
            maxItems: pageLimit.maximum,
            items: workspaceSummary,
          },
          continuation: { anyOf: [workspaceExecutionId, { type: "null" }] },
        }),
      ),
    },
    failures: workStoredReadFailures,
    ...workspaceTool(
      "crdd.list_workspaces",
      0,
      "作業領域の一覧を取得",
      "作業領域のIDと表示名を取得します。実行可否や待機行列の中身は返しません。",
      workspacePagination,
      workspaceReadAnnotations,
      [],
    ),
  },
  get: {
    method: "get",
    path: workspaceItem,
    operation: "workspaceDetails",
    resource: "workspace",
    success: {
      "200": describeJsonResponse(
        "登録済みのIDと表示名を取得した。",
        workspaceSummary,
      ),
    },
    failures: workspaceSummaryFailures,
    ...workspaceTool(
      "crdd.get_workspace",
      8,
      "作業領域の表示名を取得",
      "登録済みの作業領域IDと表示名を返します。",
      workspaceTargetFields,
    ),
  },
  update: {
    method: "patch",
    path: workspaceItem,
    operation: "updateWorkspace",
    resource: "workspace",
    maxBodyBytes: workspaceHttpBodyBytes,
    body: workspaceRenameFields,
    success: {
      "200": describeJsonResponse(
        "表示名の保存を確定した。",
        closedFields({
          status: values("renamed"),
          workspace: workspaceSummary,
        }),
      ),
    },
    failures: {
      ...workspaceSummaryFailures,
      "409": errorResponse(
        "作業領域を実行中、または破棄中。",
        closedFields({
          status: values("blocked"),
          reason: values("workspace_busy", "workspace_discard_pending"),
        }),
      ),
      "413": errorResponse("受信上限は16KiB。"),
      "415": errorResponse("本文はJSONのみ。"),
      "503": errorResponse(
        "作業領域の観測または保存結果を確認できない。",
        closedFields({
          status: values("unconfirmed"),
          reason: values("workspace_unavailable"),
          workspaceId: workspaceExecutionId,
        }),
      ),
    },
    ...workspaceTool(
      "crdd.update_workspace",
      9,
      "作業領域を改名",
      "指定された作業領域の表示名だけを変更します。Gitと待機行列は変えません。",
      { ...workspaceTargetFields, ...workspaceRenameFields },
      workspaceIdempotentWrite,
    ),
  },
  changes: {
    method: "get",
    path: `${workspaceItem}/changes`,
    operation: "registeredWorkspaceChanges",
    resource: "workspace",
    headSummary: "差分の照会可否を本文なしで確認",
    success: {
      "200": describeJsonResponse(
        "Gitから観測した差分を取得した。",
        closedFields({
          ...workspaceChangeBase,
          kind: values("changes"),
          baseCommit: workspaceOid,
          committedPaths: workspaceChangePaths,
          stagedPaths: workspaceChangePaths,
          workingPaths: workspaceChangePaths,
          untrackedPaths: workspaceChangePaths,
        }),
      ),
    },
    failures: workspaceChangeFailures,
    ...workspaceTool(
      "crdd.list_workspace_changes",
      10,
      "登録済み作業領域の変更を一覧",
      "コミット済み・ステージ済み・未ステージ・未追跡のパスを分けて返します。Directは自身のHEADを基準にします。",
      workspaceTargetFields,
    ),
  },
  status: {
    method: "get",
    path: `${workspaceItem}/status`,
    operation: "workspaceGitStatus",
    resource: "workspace",
    operationId: "getWorkspaceStatus",
    summary: "選択した作業領域の変更状態と公開先を取得",
    description:
      "指定した作業領域の変更状態と、観測できた上流の送信先を返します。Gitや送信先は変更しません。",
    success: {
      "200": describeJsonResponse(
        "選択された作業領域の状態を観測できた。",
        closedFields({
          repositoryId: workId,
          workspaceId: workspaceExecutionId,
          changeSet: closedFields({
            revisionChanges: arrayOf(string),
            preparedChanges: arrayOf(string),
            workingChanges: arrayOf(string),
            unregisteredPaths: arrayOf(string),
          }),
          publicationTarget: closedFields({
            status: values("available", "not_configured", "unknown"),
            reason: string,
            destination: nullable(string),
            destinationIdentity: nullable({
              type: "string",
              pattern: "^[0-9a-f]{64}$",
            }),
            branch: nullable(string),
            localBranch: nullable(string),
            revisionIdentity: nullable(workspaceOid),
          }),
        }),
      ),
    },
    failures: {
      "400": writeErrors["400"],
      "401": loginRequiredResponse,
      "403": writeErrors["403"],
      "404": readResponses["404"],
      "503": readResponses["503"],
      default: readResponses.default,
    },
  },
  tree: {
    method: "get",
    path: `${workspaceItem}/tree`,
    operation: "registeredWorkspaceTree",
    resource: "workspace",
    httpQuery: [
      query("directory", false, workspaceTreeFields.directory),
      query("cursor", false, workspaceTreeFields.cursor),
      query("ignored", false, boolean),
    ],
    success: {
      "200": describeJsonResponse(
        "同じ作業領域の直下の一覧。",
        closedFields({
          kind: values("tree"),
          workspaceId: workspaceExecutionId,
          tree: closedFields({
            directory: string,
            nextCursor: nullable(string),
            entries: arrayOf(
              closedFields({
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
    },
    failures: {
      ...workspaceReadFailures,
      "404": errorResponse("指定した作業領域またはディレクトリがない。"),
      "503": errorResponse("指定した作業領域を観測できない。"),
    },
    ...workspaceTool(
      "crdd.get_workspace_tree",
      12,
      "作業領域のファイルツリーを取得",
      "指定したディレクトリの直下を最大50件返します。省略時はルートです。ignored=trueではGitが除外した未追跡の名前だけを返し、通常ツリーと継続カーソルを共用しません。",
      { ...workspaceTargetFields, ...workspaceTreeFields },
      workspaceReadAnnotations,
      ["workspaceId"],
    ),
  },
  diff: {
    method: "get",
    path: `${workspaceItem}/diff`,
    operation: "registeredWorkspaceDiff",
    resource: "workspace",
    httpQuery: [
      query("comparison", true, workspaceDiffFields.comparison),
      query("path", true, workspaceChangePath),
    ],
    headSummary: "差分の照会可否を本文なしで確認",
    success: {
      "200": describeJsonResponse("Gitから観測した差分を取得した。", {
        oneOf: [
          closedFields({
            ...workspaceChangeBase,
            kind: values("diff"),
            comparison: values("working", "committed"),
            baseCommit: workspaceOid,
            path: workspaceChangePath,
            binary: boolean,
            patch: string,
          }),
          closedFields({
            ...workspaceChangeBase,
            kind: values("diff"),
            comparison: { const: "staging" },
            repositoryId: workId,
            path: workspaceChangePath,
            stagedPatch: string,
            unstagedPatch: string,
            untracked: boolean,
          }),
        ],
      }),
    },
    failures: workspaceChangeFailures,
    ...workspaceTool(
      "crdd.get_workspace_diff",
      11,
      "登録済み作業領域のファイル差分を取得",
      "Isolationのコミット済み差分は正本との共通祖先、未コミットは作業領域のHEADと比較します。Direct自身とのコミット済み差分はありません。",
      { ...workspaceTargetFields, ...workspaceDiffFields },
    ),
  },
  file: {
    method: "get",
    path: `${workspaceItem}/files`,
    operation: "registeredWorkspaceFile",
    resource: "workspace",
    httpQuery: [query("path", true, workspacePathFields.path)],
    success: {
      "200": describeJsonResponse(
        "選択した作業ファイルの現在の本文。",
        closedFields({
          kind: values("file"),
          workspaceId: workspaceExecutionId,
          path: workspaceIndexPathSchema,
          encoding: values("utf-8", "base64"),
          content: string,
        }),
      ),
    },
    failures: {
      ...workspaceReadFailures,
      "403": errorResponse("現在の権限がない、または本文を公開できない。"),
      "404": errorResponse("対象がない、またはツリーの読取り範囲外。"),
      "503": errorResponse("対象や内容を確認できない。"),
    },
    ...workspaceTool(
      "crdd.get_workspace_file",
      13,
      "作業領域のファイル本文を取得",
      "ツリーに載る追跡済み・未追跡ファイルの現在の本文を読みます。.gitと.crddの配下および機密を含む本文は返しません。",
      { ...workspaceTargetFields, ...workspacePathFields },
    ),
  },
  ignoreList: {
    method: "get",
    path: `${workspaceItem}/ignore`,
    operation: "listWorkspaceIgnores",
    resource: "workspace",
    success: {
      "200": describeJsonResponse(
        "作業領域の除外操作の結果。",
        closedFields({
          status: values("available"),
          patterns: arrayOf(string),
        }),
      ),
    },
    failures: workspaceIgnoreReadFailures,
    ...workspaceTool(
      "crdd.list_workspace_ignores",
      14,
      "利用者の除外パターンを一覧",
      "作業領域の .gitignore の利用者区画だけを返します。",
      workspaceTargetFields,
    ),
  },
  ignoreAdd: {
    method: "post",
    path: `${workspaceItem}/ignore`,
    operation: "addWorkspaceIgnore",
    resource: "workspace",
    maxBodyBytes: workspaceHttpBodyBytes,
    body: workspaceIgnoreFields,
    success: workspaceIgnoreWritten,
    failures: {
      ...workspaceIgnoreWriteFailures,
      "413": writeErrors["413"],
      "415": writeErrors["415"],
    },
    ...workspaceTool(
      "crdd.add_workspace_ignore",
      15,
      "利用者の除外パターンを追加",
      "利用者区画に1行追加します。標準区画やGitのステージは変更しません。",
      { ...workspaceTargetFields, ...workspaceIgnoreFields },
      workspaceIdempotentWrite,
    ),
  },
  ignoreRemove: {
    method: "delete",
    path: `${workspaceItem}/ignore`,
    operation: "removeWorkspaceIgnore",
    resource: "workspace",
    httpQuery: [query("path", true, workspaceIgnoreFields.pattern)],
    success: workspaceIgnoreWritten,
    failures: workspaceIgnoreWriteFailures,
    ...workspaceTool(
      "crdd.remove_workspace_ignore",
      16,
      "利用者の除外パターンを削除",
      "利用者区画で完全一致する行だけを削除します。",
      { ...workspaceTargetFields, ...workspaceIgnoreFields },
      workspaceIdempotentWrite,
    ),
  },
  ignoreCheck: {
    method: "get",
    path: `${workspaceItem}/ignore/check`,
    operation: "checkWorkspaceIgnore",
    resource: "workspace",
    httpQuery: [query("path", true, workspacePathFields.path)],
    success: {
      "200": describeJsonResponse(
        "作業領域の除外操作の結果。",
        closedFields({
          status: values("available"),
          path: workspaceIndexPathSchema,
          ignored: boolean,
          match: nullable(
            closedFields({
              section: nullable(values("user", "standard")),
              pattern: string,
              line: { type: "integer", minimum: 1 },
            }),
          ),
          blockedByParent: nullable(workspaceIndexPathSchema),
        }),
      ),
    },
    failures: workspaceIgnoreReadFailures,
    ...workspaceTool(
      "crdd.check_workspace_ignore",
      17,
      "パスの除外理由を取得",
      "最後に一致した規則と、除外された親ディレクトリがある場合はそのパスを返します。",
      { ...workspaceTargetFields, ...workspacePathFields },
    ),
  },
  submodules: {
    method: "get",
    path: `${workspaceItem}/submodules`,
    operation: "listWorkspaceSubmodules",
    resource: "workspace",
    success: {
      "200": describeJsonResponse(
        "作業領域の子（サブモジュール）の一覧。stateは、expanded（gitlinkどおり）・different（gitlinkと違う版）・unexpanded（未展開）・fetch_required（未展開で版が手元にない）。行に加え、未コミットの子の追加・削除を返す。",
        closedFields({
          status: values("available"),
          head: workspaceOid,
          submodules: arrayOf(workspaceSubmoduleRow),
          uncommitted: {
            ...arrayOf(workspaceSubmoduleUncommitted),
            description:
              "未コミットの子の追加（added）・削除（deleted）。作業ツリーの`.gitmodules`かインデックスのgitlinkがHEADと違う子。1件でもあるとTaskは始まらない（workspace_submodule_uncommitted）。",
          },
        }),
      ),
    },
    failures: workspaceSubmoduleReadFailures,
    ...workspaceTool(
      "crdd.list_workspace_submodules",
      18,
      "作業領域の子（サブモジュール）を一覧",
      "親のHEADが記録する子ごとに、展開済み・版違い・未展開・取得待ちの状態を返します。未コミットの子の追加・削除（uncommitted）も返します。DirectとIsolationで同じ状態です。未展開・取得待ちの子、または未コミットの子の追加・削除があるとTaskは始まりません。",
      workspaceTargetFields,
    ),
  },
  submoduleExpand: {
    method: "post",
    path: `${workspaceItem}/submodules/expand`,
    operation: "expandWorkspaceSubmodule",
    resource: "workspace",
    maxBodyBytes: workspaceHttpBodyBytes,
    body: workspacePathFields,
    success: {
      "200": describeJsonResponse(
        "指定した子がgitlinkの版になった。",
        closedFields({
          status: values("completed"),
          path: workspaceIndexPathSchema,
        }),
      ),
    },
    failures: workspaceSubmoduleWriteFailures,
    ...workspaceTool(
      "crdd.expand_workspace_submodule",
      19,
      "作業領域の子（サブモジュール）を展開",
      "指定した子を、手元のコピーから親のHEADが記録する版へ展開します。版違いの子もその版へそろえます。通信・ステージ・コミットはしません。子に変更があればそろえません。版が手元になければ、先にリポジトリで取得してください。",
      { ...workspaceTargetFields, ...workspacePathFields },
      workspaceIdempotentWrite,
    ),
  },
  merge: {
    method: "post",
    path: `${workspaceItem}/merge`,
    operation: "mergeRegisteredWorkspace",
    resource: "workspace",
    maxBodyBytes: workspaceHttpBodyBytes,
    body: {
      sourceWorkspaceId: workspaceExecutionId,
      sourceCommit: workspaceOid,
    },
    success: {
      "200": describeJsonResponse(
        workspaceMergeDescription,
        workspaceMergeOutcome,
      ),
    },
    failures: workspaceGitFailures(
      mergeConflictReasons,
      ["commit_merge_outcome_unknown"],
      { named: true },
    ),
    ...workspaceTool(
      "crdd.merge_workspace",
      3,
      "作業領域のコミットを別の作業領域へ取り込む",
      "workspaceIdが取り込み先、sourceWorkspaceIdが取り込み元です（DirectとIsolationのどちらも指定でき、同じ作業領域は指定できません）。取り込み元の先端がsourceCommitのままの場合だけ通常のマージをします。名義は共有では連携した本人、単体ではローカルのGit設定です。順番待ちや事前シミュレーションはせず、競合は取り込み先の作業ツリーに残して止まります。",
      {
        workspaceId: workspaceAnyId,
        sourceWorkspaceId: workspaceAnyId,
        sourceCommit: workspaceOid,
      },
      workspaceDestructiveWrite,
    ),
  },
  submoduleDelete: {
    method: "delete",
    path: `${workspaceItem}/submodules`,
    operation: "deleteWorkspaceSubmodule",
    resource: "workspace",
    httpQuery: [
      query("path", true, workspaceSubmoduleChangeFields.delete.path),
    ],
    success: workspaceSubmoduleChanged(
      "現役の子を外した。作業ツリーの子・手元のコピー・`.gitmodules`の宣言を消し、Isolationでは所有記録からも外した。headは外す前の子の版（未展開の子はnull）。ステージはしない。",
    ),
    failures: workspaceGitFailures(
      submoduleConflictReasons,
      ["workspace_submodule_outcome_unknown"],
      { child: true, bodyless: true },
    ),
    ...workspaceTool(
      "crdd.delete_workspace_submodule",
      24,
      "作業領域の子（サブモジュール）を外す",
      "pathの現役の子を外します。作業ツリーの子・手元のコピー・.gitmodulesの宣言を消し、ステージ・コミットはしません（送っていないコミットも失われ得ます）。子に未コミットの変更があれば外しません。.gitmodulesと子のパスの削除は通常の操作でステージ・コミットしてください。",
      {
        workspaceId: workspaceAnyId,
        path: workspaceSubmoduleChangeFields.delete.path,
      },
      workspaceDestructiveWrite,
    ),
  },
  create: {
    method: "post",
    path: workspaceCollection,
    operation: "createWorkspace",
    resource: "workspace",
    maxBodyBytes: workspaceHttpBodyBytes,
    body: workspaceRegistrationFields,
    required: workspaceRegistrationRequired,
    success: {
      "201": describeJsonResponse(
        "作業領域の処置と保存が確定した。",
        closedFields({
          status: values("created"),
          workspaceId: isolationWorkspaceId,
        }),
      ),
    },
    failures: workspaceLifecycleFailures(true),
    ...workspaceTool(
      "crdd.create_workspace",
      1,
      "独立作業領域を作成",
      "新しい作業領域のID・表示名・Gitの基点を指定します。結果が不明な場合は同じ要求を再送せず、作業領域の一覧を確認してください。",
      workspaceRegistrationFields,
      workspaceWriteAnnotations,
      workspaceRegistrationRequired,
    ),
  },
  delete: {
    method: "delete",
    path: workspaceItem,
    operation: "deleteWorkspace",
    resource: "workspace",
    httpWorkspaceId: isolationWorkspaceId,
    success: {
      "200": describeJsonResponse(
        "作業領域の処置と保存が確定した。",
        closedFields({
          status: values("discarded"),
          workspaceId: isolationWorkspaceId,
        }),
      ),
    },
    failures: workspaceLifecycleFailures(false),
    ...workspaceTool(
      "crdd.delete_workspace",
      2,
      "独立作業領域を削除",
      "指定された独立作業領域を未コミット変更ごと削除します。作成の中断後も対象を確認できる場合に限り削除できます。削除が中断した場合は同じ操作で続行できます。実行中・受付済み・調停中の作業がある場合は削除しません。",
      { workspaceId: workspaceRegistrationFields.workspaceId },
      workspaceDestructiveWrite,
    ),
  },
  stage: {
    method: "post",
    path: `${workspaceItem}/staging`,
    operation: "prepare",
    git: true,
    maxBodyBytes: workspaceHttpBodyBytes,
    body: workspacePathFields,
    success: 200,
    output: json,
    failures: {
      ...workspaceGitWriteFailures,
      "422": errorResponse(
        "Gitが要求された操作を拒否したか、選択範囲に既知の機密情報があった。後者は拒否パスを返し、何もステージしない。",
        repositoryActionResult("blocked", true),
      ),
    },
    ...workspaceTool(
      "crdd.stage_workspace_files",
      4,
      "作業領域のファイルをステージ",
      "指定した作業領域のGitインデックスにだけ、リポジトリ相対のパスを反映します。コミットやプッシュは行いません。",
      workspaceIndexFields,
      workspaceIdempotentWrite,
    ),
  },
  unstage: {
    method: "delete",
    path: `${workspaceItem}/staging`,
    operation: "unprepare",
    git: true,
    httpQuery: [query("path", true, workspacePathFields.path)],
    success: 200,
    output: json,
    failures: workspaceGitWriteFailures,
    ...workspaceTool(
      "crdd.unstage_workspace_files",
      5,
      "作業領域のファイルのステージを解除",
      "指定した作業領域のGitインデックスから、リポジトリ相対のパスで指定したステージ済みの変更だけを外します。作業ツリー、コミット、送信先は変更しません。",
      workspaceIndexFields,
      workspaceIdempotentWrite,
    ),
  },
  commit: {
    method: "post",
    path: `${workspaceItem}/commits`,
    operation: "create_commit",
    git: true,
    maxBodyBytes: workspaceHttpBodyBytes,
    body: { message: workspaceCommitMessageSchema },
    success: 201,
    output: describeJsonResponse(
      "ステージ済みの内容をコミットした。revisionIdentityは作成したコミット。retiredSubmodulesは、コミット前のHEADで宣言され新しいHEADで宣言されていない子と、その作業ツリーの残り・手元のコピーの処置（H8。該当がなければ欄を省く）。コミット自体は成功のまま。",
      closedFields(
        {
          status: values("completed"),
          reason,
          effectIssued: boolean,
          revisionIdentity: nullable(gitObjectId),
          retiredSubmodules: workspaceRetiredSubmodules,
        },
        ["retiredSubmodules"],
      ),
    ),
    failures: {
      ...workspaceGitWriteFailures,
      "403": errorResponse(
        "書込みは許可されないか、共有の連携資格からコミット名義を確認できない（git_commit_identity_unavailable）。単体ではManifestがない、またはGitのメールがない・設定を読めない場合も403（repository_manifest_missing・git_principal_unavailable）。",
      ),
    },
    ...workspaceTool(
      "crdd.commit_workspace",
      6,
      "作業領域のステージ済み変更をコミット",
      "指定した作業領域でステージ済みの内容だけをコミットします。未ステージの編集とリモートは変更しません。コミットで宣言から外れた子は、作業ツリーの残りと手元のコピーを消し、retiredSubmodulesで処置を返します（未コミットの変更がある子は残す）。",
      { ...workspaceTargetFields, message: workspaceCommitMessageSchema },
      workspaceWriteAnnotations,
    ),
  },
  push: {
    method: "post",
    path: `${workspaceItem}/push`,
    operation: "push_commit",
    git: true,
    maxBodyBytes: workspaceHttpBodyBytes,
    body: workspaceRevisionFields,
    localHttpBody: localHttpPushFields,
    success: 200,
    output: json,
    failures: {
      ...workspaceGitWriteFailures,
      "409": errorResponse(
        "現在の改訂や上流設定が送信の条件を満たさない。",
        blockedWorkspaceGitWrite,
      ),
      "422": errorResponse(
        "Gitが送信を拒否した（repository_action_rejected）。単体のsshでホストを確認できない（remote_host_unverified）・鍵で認証できない（remote_authentication_failed）場合は送信していない。",
        blockedWorkspaceGitWrite,
      ),
    },
    ...workspaceTool(
      "crdd.push_workspace",
      7,
      "作業領域のコミットを送信",
      "指定したコミットを送信します。共有では本人のGitホスト認証で登録済みリポジトリの上流へ送信します。単体HTTPでは本人が確認した送信先を指定します。単体のsshでホストを確認できない・鍵で認証できない場合は送信せずremote_host_unverified・remote_authentication_failed（422）を返します。",
      { ...workspaceTargetFields, ...workspaceRevisionFields },
      {
        ...workspaceWriteAnnotations,
        openWorldHint: true,
      },
    ),
    localMcp: {
      description:
        "指定したコミットを、1回の呼出しで作業領域の上流（ローカルブランチと同名の上流ブランチ）へ送信します。送信先は設定済みの上流に固定します。本人から送信を依頼されたときだけ使ってください。revisionIdentityが現在の作業領域のHEADと違えば送信しません（publication_revision_changed）。上流がない・同名でない場合は送信しません（publication_target_unavailable）。ローカルのGit設定（SSH鍵など）を使い、入力を求めずに失敗します。",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["repositoryId", "workspaceId", "revisionIdentity"],
        properties: {
          repositoryId: { type: "string", pattern: RESOURCE_ID.source },
          ...workspaceTargetFields,
          ...workspaceRevisionFields,
        },
      },
    },
  },
  fetch: {
    method: "post",
    path: `${workspaceItem}/fetch`,
    operation: "fetch_upstream",
    git: true,
    maxBodyBytes: workspaceHttpBodyBytes,
    body: {},
    success: 200,
    output: describeJsonResponse(
      "上流（同名の上流ブランチ）を取得し、取得後の先端を読み戻した。作業ツリー・HEADは変えない。",
      closedFields({
        status: values("fetched"),
        workspaceId: workspaceExecutionId,
        branch: string,
        revision: workspaceOid,
      }),
    ),
    failures: workspaceGitFailures(
      ["retrieval_upstream_not_configured"],
      ["retrieval_outcome_unknown"],
      { retrieval: true },
    ),
    ...workspaceTool(
      "crdd.fetch_workspace",
      20,
      "作業領域の上流を取得",
      "作業領域のブランチと同名の上流ブランチだけを取得し、上流の追跡参照を更新します。マージ・タグ・子の取得はしません。共有では本人の資格で登録済みのoriginから、単体ではローカルのGit設定で取得します。上流がなければ止まります。",
      workspaceTargetFields,
      { ...workspaceIdempotentWrite, openWorldHint: true },
    ),
  },
  pull: {
    method: "post",
    path: `${workspaceItem}/pull`,
    operation: "pull_upstream",
    git: true,
    maxBodyBytes: workspaceHttpBodyBytes,
    body: workspaceRevisionFields,
    success: 200,
    output: describeJsonResponse(
      workspaceMergeDescription,
      workspaceMergeOutcome,
    ),
    failures: workspaceGitFailures(
      [...mergeConflictReasons, "retrieval_upstream_not_configured"],
      ["commit_merge_outcome_unknown", "retrieval_outcome_unknown"],
      { retrieval: true, named: true },
    ),
    ...workspaceTool(
      "crdd.pull_workspace",
      21,
      "作業領域へ上流をプル",
      "上流を取得し、取得したコミットを通常のマージで取り込みます（git pull は使いません）。revisionIdentityには見ていた作業領域のHEADを指定し、違えば取り込みません。競合は作業ツリーに残して止まります。追従する子の版が手元になければ同じ資格で取得します。結果はmerge_workspaceと同じ形です。",
      { ...workspaceTargetFields, ...workspaceRevisionFields },
      { ...workspaceDestructiveWrite, openWorldHint: true },
    ),
  },
  submoduleAdd: {
    method: "post",
    path: `${workspaceItem}/submodules`,
    operation: "add_submodule",
    git: true,
    maxBodyBytes: workspaceHttpBodyBytes,
    body: workspaceSubmoduleChangeFields.add,
    required: ["path", "url", "revision"],
    success: 200,
    output: workspaceSubmoduleChanged(
      "子を取得して展開し、`.gitmodules`へ宣言した。ステージはしない。headは子の版。",
    )["200"],
    failures: workspaceGitFailures(
      submoduleConflictReasons,
      ["workspace_submodule_outcome_unknown", "retrieval_outcome_unknown"],
      { retrieval: true, child: true },
    ),
    ...workspaceTool(
      "crdd.add_workspace_submodule",
      22,
      "作業領域へ子（サブモジュール）を追加",
      "子を手元のコピーへ取得し、指定したパスへ展開して.gitmodulesへ宣言します。ステージ・コミットはしません（利用者が通常の操作で行います）。revisionは完全なコミットIDかリモートのブランチ名です。共有では連携済みホストのHTTPS URLと相対URLだけを受けます。",
      {
        ...workspaceTargetFields,
        ...workspaceSubmoduleChangeFields.add,
      },
      { ...workspaceWriteAnnotations, openWorldHint: true },
      ["workspaceId", "path", "url", "revision"],
    ),
  },
  submoduleUpdate: {
    method: "patch",
    path: `${workspaceItem}/submodules`,
    operation: "update_submodule",
    git: true,
    maxBodyBytes: workspaceHttpBodyBytes,
    httpQuery: [
      query("path", true, workspaceSubmoduleChangeFields.update.path),
    ],
    body: { revision: workspaceSubmoduleChangeFields.update.revision },
    success: 200,
    output: workspaceSubmoduleChanged(
      "子の版を切り替えた。headは切り替えた子の版（ブランチ名を指定した場合は確定したコミットID）。親のインデックスは変えない。",
    )["200"],
    failures: workspaceGitFailures(
      submoduleConflictReasons,
      ["workspace_submodule_outcome_unknown", "retrieval_outcome_unknown"],
      { retrieval: true, child: true },
    ),
    ...workspaceTool(
      "crdd.update_workspace_submodule",
      23,
      "作業領域の子（サブモジュール）の版を切り替え",
      "子の中で指定した版へ切り替えます。版が手元になければ先に取得します。親のステージ・コミットはしません。切り替えた後は親で子のパスをステージ・コミットし、必要なら同じ作業領域の通常の単発Taskで親側を手直しします。子に変更があれば切り替えません。",
      {
        ...workspaceTargetFields,
        ...workspaceSubmoduleChangeFields.update,
      },
      { ...workspaceWriteAnnotations, openWorldHint: true },
    ),
  },
  submoduleFetch: {
    method: "post",
    path: `${workspaceItem}/submodules/fetch`,
    operation: "fetch_submodule",
    git: true,
    maxBodyBytes: workspaceHttpBodyBytes,
    body: workspacePathFields,
    success: 200,
    output: workspaceSubmoduleChanged(
      "子のgitlink（インデックスにあればその版、なければHEADの版）を手元のコピーへ取得した。headは取得した版。展開はしない。",
    )["200"],
    failures: workspaceGitFailures(
      ["workspace_submodule_declaration_unsupported"],
      ["retrieval_outcome_unknown", "workspace_submodule_outcome_unknown"],
      { retrieval: true, child: true },
    ),
    ...workspaceTool(
      "crdd.fetch_workspace_submodule",
      25,
      "作業領域の子（サブモジュール）を取得",
      "子の記録された版を、作業ツリーの.gitmodulesのURLから手元のコピーへ取得します。展開は crdd.expand_workspace_submodule で行います。共有では本人の資格、単体ではローカルのGit設定を使います。",
      { ...workspaceTargetFields, ...workspacePathFields },
      { ...workspaceIdempotentWrite, openWorldHint: true },
    ),
  },
} as const;

const workspaceRoutes = Object.values(workspaceOperations);
export const workspaceGitWriteOperations = workspaceRoutes.filter(
  (route) => "git" in route,
);
const workspaceDefinitionRoutes = workspaceRoutes.filter(
  (route) => "resource" in route,
);

const workspaceMcpRoutes = workspaceRoutes
  .filter((route) => "tool" in route)
  .sort((a, b) => a.mcp.order - b.mcp.order);

/** 固定のToolを作り、配置で異なるのはPushの公開説明と注記だけとする。 */
export function workspaceTools() {
  return workspaceMcpRoutes.map(({ tool, summary, description, mcp }) => ({
    name: tool,
    title: summary,
    description,
    annotations: mcp.annotations,
    inputSchema: mcp.inputSchema,
  }));
}

type WorkspaceOperationKey = keyof typeof workspaceOperations;
const workspaceActionKeys = new Map<string, WorkspaceOperationKey>(
  (Object.keys(workspaceOperations) as WorkspaceOperationKey[]).flatMap(
    (key) => {
      const route = workspaceOperations[key];
      return "tool" in route ? [[route.tool, key]] : [];
    },
  ),
);

/** SDKで選ばれたツールに対応する作業領域操作を読む。 */
export function workspaceToolAction(tool: string) {
  return workspaceActionKeys.get(tool);
}

const workText = { type: "string", minLength: 1 };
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
export const milestoneVersion = {
  type: "string",
  pattern: MILESTONE_ID.source,
};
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
  items: workUuid,
  uniqueItems: true,
  description:
    "所属ObjectiveのGraphで、このTaskより先に完了が必要な既存TaskのID。単発Taskは指定不要。",
} as const;
export const workObjectiveGraphFields = {
  taskIds: { type: "array", items: workUuid, uniqueItems: true },
  dependencies: {
    type: "array",
    items: workFields({ taskId: workUuid, requires: workUuid }),
  },
} as const;
export const workDefinitionFields = {
  task: {
    id: workUuid,
    title: workTitle,
    objectiveId: { anyOf: [workUuid, { type: "null" }] },
    definition: workFields({
      instruction: workText,
      acceptanceCriteria: workCriteria,
      allowedPaths: { type: "array", items: workPath, minItems: 1 },
      readPaths: { type: "array", items: workPath },
    }),
  },
  objective: {
    id: workUuid,
    title: workTitle,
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
  task: {
    title: workTitle,
    definition: partialWorkFields(workDefinitionFields.task.definition),
  },
  objective: {
    title: workTitle,
    definition: partialWorkFields(workDefinitionFields.objective.definition),
  },
} as const;
export const workTaskDetail = closedFields({
  kind: values("task"),
  ...workDefinitionFields.task,
  availableActions: {
    type: "array",
    items: values("start", "rename", "update", "delete"),
    uniqueItems: true,
    description:
      "renameは更新操作にtitleだけを渡し、updateはdefinitionを含める。",
  },
});

export const workAttemptIdentity = {
  taskId: workUuid,
  attemptId: workId,
  workspaceId: workspaceExecutionId,
};

const savedAttemptActions = {
  type: "array",
  items: values("cancel"),
  uniqueItems: true,
} as const;
const interruptedWorkObservation = {
  ...values("interrupted", "recovering", "unconfirmed"),
  description:
    "interrupted は中断観測、recovering は回収中、unconfirmed は自動回収を確認できない状態。いずれも終端ではない。",
};
const interruptionRecoveryId = {
  ...string,
  pattern:
    "^(?:host-operation\\.OP-[0-9]{6,39}|docker-task\\.[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$",
  description:
    "自動回収を確認できない場合に、同じ起動の実在する技術記録を照合できたときだけ返す非権限参照。",
};
function workAttemptInterruption(fields: Record<string, object>) {
  return {
    oneOf: [
      closedFields({
        ...fields,
        state: values("dispatching"),
        executionObservation: interruptedWorkObservation,
      }),
      closedFields({
        ...fields,
        state: values("dispatching"),
        executionObservation: values("unconfirmed"),
        recoveryId: interruptionRecoveryId,
      }),
    ],
  };
}
const workAttemptReview = {
  description: "独立レビューの最終判定、指摘件数、実行した周回数。",
  oneOf: [
    closedFields({
      decision: values("approved"),
      findingCount: { ...integer, maximum: 0 },
      roundCount: { ...integer, maximum: Number.MAX_SAFE_INTEGER },
    }),
    closedFields({
      decision: values("changes_requested"),
      findingCount: { ...integer, maximum: Number.MAX_SAFE_INTEGER },
      roundCount: { ...integer, maximum: Number.MAX_SAFE_INTEGER },
    }),
  ],
};
const reviewText = { type: "string", pattern: "\\S" };
const workAttemptReviewDetails = {
  ...closedFields({
    summary: reviewText,
    findings: {
      type: "array",
      items: closedFields({
        severity: values("critical", "high", "medium", "low", "info"),
        path: { type: "string", minLength: 1 },
        category: values(
          "acceptance_criterion_not_met",
          "implementation_defect",
          "verification_defect",
          "security_or_authority_defect",
        ),
        criterionNumber: {
          type: "integer",
          minimum: 1,
          maximum: Number.MAX_SAFE_INTEGER,
        },
        message: reviewText,
      }),
    },
  }),
  description:
    "機密検査を通った最後のレビューの要約と指摘。本文を保存していない場合は項目自体を返さない。",
};

const workAttemptExecutorFailureDetails = {
  ...closedFields({ summary: reviewText }),
  description:
    "実行役のAIが作業を完了できなかったと報告した理由。AIが書いた本文で、機密検査を通った場合だけ返す。指示や実行権限としては扱わない。",
};

const workAttemptFailureReason = {
  ...reason,
  maxLength: 96,
  description:
    "起動できなかった、又は起動直前に止まった理由。outcome が failed のときだけ返し、起動後の停止理由 reason とは同時に返さない。例: workspace_submodule_fetch_required（未展開の子の版が手元にない）、workspace_submodule_unexpanded（未展開の子がある）、workspace_submodule_uncommitted（未コミットの子の追加・削除がある）、workspace_unavailable（子以外の配置の理由）、workspace_changed（起動直前に作業領域が変わった）、start_authorization_lapsed（開始した利用者の権限が失効した）、start_authorization_unobservable（引渡しの後、起動を確定する前に開始した利用者または作業領域を再確認できなかった。権限の失効とは区別する。結果未確定ではなく失敗で確定している）、work_host_creation_failed、work_execution_mount_unavailable、docker_environment_start_*。未知の値は理由コードとして扱う。",
};
const workAttemptWaitingReason = {
  ...values("workspace_busy", "attempt_not_next", "objective_paused"),
  description:
    "受付済みの試行が待っている理由。照会の時点で、保存済みの待機行列の位置・所有するObjectiveの状態・実行枠の使用状態から求める。保存しない。",
};

const workAttemptTerminal = (
  identity: Record<string, object>,
  detail: boolean,
) => ({
  ...closedFields(
    {
      ...identity,
      state: values("terminal"),
      outcome: {
        ...values("completed", "failed", "cancelled", "interrupted"),
        description:
          "interrupted は元の実行プロセスの中断と技術資源の回収を確認して保存した結果。",
      },
      review: workAttemptReview,
      executionEffects: {
        ...values("unknown"),
        description: "外部送信や書込みが発生したかは確定していない。",
      },
      reason: {
        ...values(
          "independent_review_not_approved",
          "executor_reported_failure",
        ),
        description:
          "independent_review_not_approved は独立レビューが承認しなかった。executor_reported_failure は実行役のAIが作業を完了できなかったと報告し、レビューへ進まずに止めた。",
      },
      failureReason: workAttemptFailureReason,
      ...(detail && {
        reviewDetails: workAttemptReviewDetails,
        executorFailureDetails: workAttemptExecutorFailureDetails,
      }),
    },
    [
      "review",
      "reason",
      "reviewDetails",
      "executorFailureDetails",
      "executionEffects",
      "failureReason",
    ],
  ),
  // 詳細を持たない照会（進捗等）には詳細の欄自体がないため、欄名を出す制約も詳細の照会だけに置く。
  oneOf: [
    detail
      ? {
          not: {
            anyOf: [
              { required: ["reason"] },
              { required: ["executorFailureDetails"] },
            ],
          },
        }
      : { not: { required: ["reason"] } },
    // 停止理由を持つ試行は起動後の結果であり、起動前の failureReason とは同時に返さない（保存側と同じ排他）。
    {
      required: ["reason"],
      not: {
        anyOf: [
          { required: ["failureReason"] },
          ...(detail ? [{ required: ["reviewDetails"] }] : []),
        ],
      },
      properties: {
        reason: values("executor_reported_failure"),
        outcome: values("failed"),
        review: {
          properties: {
            decision: values("changes_requested"),
            findingCount: { minimum: 1 },
          },
        },
      },
    },
    {
      required: ["reason", "review"],
      not: {
        anyOf: [
          { required: ["failureReason"] },
          ...(detail ? [{ required: ["executorFailureDetails"] }] : []),
        ],
      },
      properties: {
        reason: values("independent_review_not_approved"),
        outcome: values("failed"),
        review: {
          properties: {
            decision: values("changes_requested"),
            findingCount: { minimum: 1 },
          },
        },
      },
    },
  ],
  not: {
    anyOf: [
      {
        required: ["executionEffects"],
        properties: { outcome: { not: values("interrupted") } },
      },
      {
        required: ["failureReason"],
        properties: { outcome: { not: values("failed") } },
      },
      {
        required: ["review"],
        properties: {
          outcome: values("completed"),
          review: { properties: { decision: values("changes_requested") } },
        },
      },
      ...(detail
        ? [
            { required: ["reviewDetails"], not: { required: ["review"] } },
            {
              required: ["reviewDetails", "review"],
              properties: {
                review: { properties: { decision: values("approved") } },
                reviewDetails: {
                  properties: { findings: { minItems: 1 } },
                },
              },
            },
          ]
        : []),
    ],
  },
});

export const workAttemptResult = {
  type: "object",
  oneOf: [
    closedFields(
      {
        ...workAttemptIdentity,
        availableActions: {
          type: "array",
          items: values("cancel"),
          uniqueItems: true,
          maxItems: 1,
        },
        state: values("accepted"),
        waitingReason: workAttemptWaitingReason,
      },
      ["waitingReason"],
    ),
    closedFields({
      ...workAttemptIdentity,
      availableActions: savedAttemptActions,
      state: values("paused", "dispatching"),
    }),
    workAttemptTerminal(
      {
        ...workAttemptIdentity,
        availableActions: { ...savedAttemptActions, maxItems: 0 },
      },
      true,
    ),
    workAttemptInterruption({
      ...workAttemptIdentity,
      availableActions: { ...savedAttemptActions, maxItems: 0 },
    }),
  ],
};

export const workObjectiveActions = {
  type: "array",
  items: values("pause", "end", "resume", "rename", "update", "delete"),
  uniqueItems: true,
  description:
    "renameは更新操作にtitleだけを渡し、updateはdefinitionを含める。",
} as const;

const workObjectiveDetail = closedFields({
  kind: values("objective"),
  ...workDefinitionFields.objective,
  ...workObjectiveGraphFields,
  availableActions: workObjectiveActions,
});

export const workObjectiveProgress = closedFields(
  {
    objectiveId: workUuid,
    availableActions: workObjectiveActions,
    coordinationState: values("idle", "waiting", "running", "paused", "ended"),
    // 取り出し役が開始者の失効で一時停止にした場合だけ返す。
    pauseReason: values("start_authorization_lapsed"),
    workspaceId: { anyOf: [workAttemptIdentity.workspaceId, { type: "null" }] },
    tasks: {
      type: "array",
      items: closedFields({
        taskId: workUuid,
        title: workTitle,
        attempt: {
          oneOf: [
            { type: "null" },
            closedFields({
              attemptId: workId,
              state: values("paused"),
            }),
            closedFields(
              {
                attemptId: workId,
                state: values("accepted"),
                waitingReason: workAttemptWaitingReason,
              },
              ["waitingReason"],
            ),
            closedFields({
              attemptId: workId,
              state: values("paused"),
              availableActions: { ...savedAttemptActions, minItems: 1 },
            }),
            closedFields(
              {
                attemptId: workId,
                state: values("dispatching"),
                availableActions: savedAttemptActions,
              },
              ["availableActions"],
            ),
            workAttemptTerminal({ attemptId: workId }, false),
            workAttemptInterruption({ attemptId: workId }),
          ],
        },
      }),
    },
  },
  ["pauseReason"],
);

const objectiveCollection = `${repositoryResourcePath}/objectives`;
const taskCollection = `${repositoryResourcePath}/tasks`;
const historyCollection = `${repositoryResourcePath}/history`;
/** 操作の履歴の続きの位置（日付とbyte位置）。実行モデルの形式と同じ。 */
export const WORK_HISTORY_CURSOR = /^\d{4}-\d{2}-\d{2}\.(0|[1-9]\d{0,14})$/u;
const workHistoryInput = {
  cursor: { type: "string", pattern: WORK_HISTORY_CURSOR.source },
  limit: pageLimit,
};
const workHistoryQuery = [
  query("cursor", false, workHistoryInput.cursor),
  query("limit", false, pageLimitWithDefault),
];
const workHistoryEntry = closedFields({
  entryId: workUuid,
  occurredAt: { type: "string", format: "date-time" },
  principalId: { type: "string", minLength: 1 },
  // 操作・結果の列挙は保存の正本（実行モデル）の公開値を使い、手書きの複製を持たない。
  operation: values(...WORK_HISTORY_OPERATIONS),
  outcome: values(...WORK_HISTORY_OUTCOMES),
  target: closedFields(
    {
      repositoryId: { type: "string", pattern: RESOURCE_ID.source },
      objectiveId: workUuid,
      taskId: workUuid,
      attemptId: workUuid,
      decisionId: workUuid,
      workspaceId: { type: "string", minLength: 1 },
      sourceWorkspaceId: { type: "string", minLength: 1 },
    },
    [
      "repositoryId",
      "objectiveId",
      "taskId",
      "attemptId",
      "decisionId",
      "workspaceId",
      "sourceWorkspaceId",
    ],
  ),
});
const objectiveItem = `${objectiveCollection}/:objectiveId`;
const taskItem = `${taskCollection}/:taskId`;
const taskAttempts = `${taskItem}/attempts`;
const taskAttempt = `${taskAttempts}/:attemptId`;
const objectiveTarget = { objectiveId: workUuid };
const taskTarget = { taskId: workUuid };
const attemptTarget = { ...taskTarget, attemptId: workId };
const workPageInput = {
  cursor: workUuid,
  limit: pageLimit,
  milestoneId: workMilestoneFilter,
};
const workPageQuery = [
  query("cursor", false, workPageInput.cursor),
  query("limit", false, pageLimitWithDefault),
  query("milestoneId", false, workPageInput.milestoneId),
];
const workCreateObjective = closedFields({
  title: workTitle,
  definition: workDefinitionFields.objective.definition,
});
const workCreateTask = closedFields(
  {
    title: workTitle,
    objectiveId: workDefinitionFields.task.objectiveId,
    definition: workDefinitionFields.task.definition,
    requires: workTaskPrerequisites,
  },
  ["requires"],
);
const optionalWorkPatchFields = ["title", "definition"] as const;
const workPatchObjective = {
  ...closedFields(workDefinitionPatchFields.objective, optionalWorkPatchFields),
  minProperties: 1,
};
const workPatchTask = {
  ...closedFields(workDefinitionPatchFields.task, optionalWorkPatchFields),
  minProperties: 1,
};
const startAttemptBody = closedFields({
  workspaceId: workAttemptIdentity.workspaceId,
});
const emptyAttemptBody = closedFields({});

const workReadAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
} as const;
const workWriteAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
} as const;

const workBodyFailures = {
  "413": errorResponse("受信上限は4MiB。"),
  "415": errorResponse("JSONのContent-Typeが必要。"),
};
const workPublicRecoveryId = {
  type: "string",
  pattern: "^work-write\\.[a-f0-9]{64}$",
};
const workDefinitionNotFound = errorResponse("対象の定義は存在しない。");
const workObjectiveNotFound = errorResponse("対象のObjectiveは存在しない。");
const workAttemptNotFound = errorResponse(
  "対象のTaskまたはAttemptは存在しない。",
);
const workDefinitionUncertainty = {
  oneOf: [
    closedFields(
      {
        status: values("blocked"),
        reason: values("storage_unavailable", "lock_contended"),
      },
      ["reason"],
    ),
    closedFields(
      { status: values("unconfirmed"), recoveryId: workPublicRecoveryId },
      ["recoveryId"],
    ),
  ],
};
const workDefinitionWriteFailures = {
  ...workRequestFailures,
  ...workBodyFailures,
  "503": workUnavailableResponse(
    workStorageUnconfirmedDescription,
    workDefinitionUncertainty,
  ),
};
const workDefinitionCreated = {
  success: {
    "201": {
      ...describeJsonResponse(
        "定義を作成し、サーバーが採番したUUIDを返す。最初のObjective・単発Taskの場合は必要な保存領域も準備する。",
        closedFields({ id: workUuid }),
      ),
      headers: statusLocation,
    },
  },
  failures: {
    ...workDefinitionWriteFailures,
    "409": errorResponse(
      "既に定義がある、または所属・依存先を確認できない。",
      closedFields({
        status: values("blocked"),
        reason: values(
          "already_exists",
          "membership_unconfirmed",
          "definition_in_use",
        ),
      }),
    ),
  },
};
const workDefinitionUpdated = {
  success: {
    "200": describeJsonResponse(
      "送信した表示名または定義項目だけを更新した。",
      closedFields({ id: workUuid }),
    ),
  },
  failures: {
    ...workDefinitionWriteFailures,
    "404": workDefinitionNotFound,
    "409": errorResponse(
      "未完了の試行または開始済みの調停が定義を使用している。",
      closedFields({
        status: values("blocked"),
        reason: values("definition_in_use"),
      }),
    ),
  },
};
const workDefinitionDeleted = {
  "200": describeJsonResponse(
    "定義を削除した。",
    closedFields({ id: workUuid }),
  ),
};
const workDefinitionDeleteFailures = {
  ...workRequestFailures,
  "400": errorResponse("指定したパスが不正、または本文を含む。"),
  "404": workDefinitionNotFound,
  "503": workUnavailableResponse(
    "削除の可否または結果を確認できない。",
    workDefinitionUncertainty,
  ),
};
const workAttemptBlocked = closedFields({ status: values("blocked"), reason });
const workAttemptUnconfirmed = {
  ...closedFields(
    {
      status: values("unconfirmed"),
      reason,
      recoveryId: workPublicRecoveryId,
      ...attemptTarget,
    },
    ["reason", "recoveryId", "taskId", "attemptId"],
  ),
  dependentRequired: { taskId: ["attemptId"], attemptId: ["taskId"] },
};
const workAttemptUncertainty = {
  oneOf: [workAttemptBlocked, workAttemptUnconfirmed],
};
const workAttemptReadFailures = {
  ...workRequestFailures,
  "404": workAttemptNotFound,
  "503": errorResponse(
    workStorageUnconfirmedDescription,
    workAttemptUncertainty,
  ),
};
const workAttemptWriteFailures = {
  ...workRequestFailures,
  ...workBodyFailures,
  "503": workUnavailableResponse(
    workStorageUnconfirmedDescription,
    workAttemptUncertainty,
  ),
};
const workAttemptAdmissionConflict = errorResponse(
  "他の試行を使用中、または現在の状態が受付条件に合わない。",
  workAttemptBlocked,
);
const workAttemptObserved = {
  "200": describeJsonResponse(
    "Task試行の保存状態と確認済みの中断観測。待機行列への登録、外部実行先の起動、回復状態は保証しない。",
    workAttemptResult,
  ),
};

function workOperation<
  const Route extends Readonly<
    {
      path: string;
      resource: "task" | "objective" | "attempt" | "history";
      operation: string;
      objective?: true;
      body?: object;
      httpQuery?: readonly HttpQueryParameter[];
      success: Readonly<Record<string, DocumentedResponse>>;
      failures: Readonly<Record<string, DocumentedResponse>>;
    } & (
      | { method: "get"; headSummary: string }
      | { method: "post" | "patch" | "delete" }
    )
  >,
  const Tool extends `crdd.${string}`,
>(
  route: Route,
  tool: Tool,
  summary: string,
  description: string,
  fields: Readonly<Record<string, object>>,
  options?: Readonly<{
    optional?: readonly string[];
    outputSchema?: object;
    destructive?: true;
    changes?: readonly string[];
  }>,
) {
  const read = route.method === "get";
  return {
    ...route,
    maxBodyBytes: route.body === undefined ? undefined : executionHttpBodyBytes,
    tool,
    summary,
    description,
    mcp: {
      annotations: read
        ? workReadAnnotations
        : {
            ...workWriteAnnotations,
            destructiveHint: options?.destructive === true,
          },
      inputSchema: {
        ...closedFields({ repositoryId: workId, ...fields }, options?.optional),
        ...(options?.changes && {
          anyOf: options.changes.map((field) => ({ required: [field] })),
        }),
      },
      ...(options?.outputSchema && { outputSchema: options.outputSchema }),
    },
  };
}

const pagination = { optional: Object.keys(workPageInput) };
/** Objective・Task定義の操作名、経路、公開入力と説明。 */
export const workDefinitionOperations = {
  listObjectives: workOperation(
    {
      method: "get",
      path: objectiveCollection,
      resource: "objective",
      operation: "list",
      httpQuery: workPageQuery,
      headSummary: "一覧の状態を本文なしで確認",
      success: {
        "200": describeJsonResponse(
          "Objectiveの選択用の要約をID順に返す。Task・Queueの状態は含めない。",
          closedFields({
            objectives: {
              type: "array",
              maxItems: pageLimit.maximum,
              items: {
                oneOf: [
                  closedFields(
                    {
                      objectiveId: workUuid,
                      title: workTitle,
                      coordinationState: values(
                        "idle",
                        "waiting",
                        "running",
                        "paused",
                        "ended",
                      ),
                      workspaceId: nullable(workspaceExecutionId),
                      milestoneId: milestoneVersion,
                    },
                    ["milestoneId"],
                  ),
                  closedFields({
                    objectiveId: workUuid,
                    title: workTitle,
                    deleting: { const: true },
                  }),
                ],
              },
            },
            continuation: nullable(workUuid),
          }),
        ),
      },
      failures: workDefinitionReadFailures,
    },
    "crdd.list_objectives",
    "登録済みObjectiveの一覧を取得",
    "ID順に返します。試行や待機行列の内容は含めません。",
    workPageInput,
    pagination,
  ),
  listTasks: workOperation(
    {
      method: "get",
      path: taskCollection,
      resource: "task",
      operation: "list",
      httpQuery: workPageQuery,
      headSummary: "一覧の状態を本文なしで確認",
      success: {
        "200": describeJsonResponse(
          "Taskの表示名と所属をID順に返す。定義本文・試行・Queueの内容は含めない。",
          closedFields({
            tasks: {
              type: "array",
              maxItems: pageLimit.maximum,
              items: closedFields({
                taskId: workUuid,
                title: workTitle,
                objectiveId: nullable(workUuid),
              }),
            },
            continuation: nullable(workUuid),
          }),
        ),
      },
      failures: workDefinitionReadFailures,
    },
    "crdd.list_tasks",
    "登録済みTaskの一覧を取得",
    "ID順に返します。試行や待機行列の内容は含めません。",
    workPageInput,
    pagination,
  ),
  listHistory: workOperation(
    {
      method: "get",
      path: historyCollection,
      resource: "history",
      operation: "list",
      httpQuery: workHistoryQuery,
      headSummary: "一覧の状態を本文なしで確認",
      success: {
        "200": describeJsonResponse(
          "確定した操作の履歴を新しい順に返す。日時・操作者・操作・結果・対象IDだけを含み、本文・パス・Gitの出力は含めない。",
          closedFields({
            entries: {
              type: "array",
              maxItems: pageLimit.maximum,
              items: workHistoryEntry,
            },
            continuation: nullable(workHistoryInput.cursor),
          }),
        ),
      },
      failures: workStoredReadFailures,
    },
    "crdd.list_history",
    "操作の履歴を取得",
    "このリポジトリで確定した操作（定義・試行・調停・判断・作業領域・Git）の履歴を新しい順に返します。読取り権限で照会でき、操作者のIDを含みます。保持日数を過ぎた日の記録は返しません。",
    workHistoryInput,
    { optional: Object.keys(workHistoryInput) },
  ),
  createObjective: workOperation(
    {
      method: "post",
      path: objectiveCollection,
      resource: "objective",
      operation: "create",
      body: workCreateObjective,
      ...workDefinitionCreated,
    },
    "crdd.create_objective",
    "Objectiveの定義を登録",
    "Objectiveを登録します。登録だけでは調停を開始しません。",
    workCreateObjective.properties,
  ),
  createTask: workOperation(
    {
      method: "post",
      path: taskCollection,
      resource: "task",
      operation: "create",
      body: workCreateTask,
      ...workDefinitionCreated,
    },
    "crdd.create_task",
    "Taskの定義を登録",
    "Taskを登録します。所属を指定した場合はObjectiveの一覧も更新します。登録だけでは試行を開始しません。作成の応答がなければ、自動で再送せずTask一覧で登録を確認してください。登録済みなら元のTaskを使い、未登録と確認できた場合だけ作り直してください。",
    workCreateTask.properties,
    { optional: ["requires"] },
  ),
  getObjective: workOperation(
    {
      method: "get",
      path: objectiveItem,
      resource: "objective",
      operation: "read",
      headSummary: "保存済みの定義を本文なしで確認",
      success: {
        "200": describeJsonResponse(
          "保存済みのObjective定義と、現在案内できる定義・調停の操作。",
          workObjectiveDetail,
        ),
      },
      failures: {
        ...workDefinitionReadFailures,
        "404": workDefinitionNotFound,
      },
    },
    "crdd.get_objective",
    "Objectiveの定義を取得",
    "保存済みのObjective定義と、現在案内できる定義・調停の操作を取得します。",
    objectiveTarget,
    { outputSchema: workObjectiveDetail },
  ),
  getTask: workOperation(
    {
      method: "get",
      path: taskItem,
      resource: "task",
      operation: "read",
      headSummary: "保存済みの定義を本文なしで確認",
      success: {
        "200": describeJsonResponse(
          "保存済みのTask定義と、現在案内できる定義の操作・新規試行。作業領域の選択後に開始の受付可否を判定する。",
          workTaskDetail,
        ),
      },
      failures: {
        ...workDefinitionReadFailures,
        "404": workDefinitionNotFound,
      },
    },
    "crdd.get_task",
    "Taskの定義を取得",
    "保存済みのTask定義と、現在案内できる定義の操作・新規試行を取得します。",
    taskTarget,
    { outputSchema: workTaskDetail },
  ),
  updateObjective: workOperation(
    {
      method: "patch",
      path: objectiveItem,
      resource: "objective",
      operation: "update",
      body: workPatchObjective,
      ...workDefinitionUpdated,
    },
    "crdd.update_objective",
    "Objectiveの定義を部分更新",
    "送った欄だけを反映します。renameが案内されたときはtitleだけを送り、updateはdefinitionを含む更新に対応します。",
    { ...objectiveTarget, ...workPatchObjective.properties },
    { optional: optionalWorkPatchFields, changes: optionalWorkPatchFields },
  ),
  updateTask: workOperation(
    {
      method: "patch",
      path: taskItem,
      resource: "task",
      operation: "update",
      body: workPatchTask,
      ...workDefinitionUpdated,
    },
    "crdd.update_task",
    "Taskの定義を部分更新",
    "送った欄だけを反映します。renameが案内されたときはtitleだけを送り、updateはdefinitionを含む更新に対応します。",
    { ...taskTarget, ...workPatchTask.properties },
    { optional: optionalWorkPatchFields, changes: optionalWorkPatchFields },
  ),
  deleteObjective: workOperation(
    {
      method: "delete",
      path: objectiveItem,
      resource: "objective",
      operation: "delete",
      success: workDefinitionDeleted,
      failures: {
        ...workDefinitionDeleteFailures,
        "409": errorResponse(
          "進行中の調停、未完了試行・未閉鎖判断・未解決回復、または別Objectiveからの依存がある。",
          closedFields({
            status: values("blocked"),
            reason: values("definition_in_use"),
          }),
        ),
      },
    },
    "crdd.delete_objective",
    "Objectiveの定義を削除",
    "現在のObjectiveと所属Task・試行を削除します。削除中なら残りを処置します。応答が不明なら自動再送せず、現在の一覧を確認してください。",
    objectiveTarget,
    { destructive: true },
  ),
  deleteTask: workOperation(
    {
      method: "delete",
      path: taskItem,
      resource: "task",
      operation: "delete",
      success: workDefinitionDeleted,
      failures: {
        ...workDefinitionDeleteFailures,
        "409": errorResponse(
          "参照、未完了試行、未閉鎖の判断、または未解決の回復がある。",
          closedFields({
            status: values("blocked"),
            reason: values("definition_in_use", "definition_referenced"),
          }),
        ),
      },
    },
    "crdd.delete_task",
    "Taskの定義を削除",
    "対象のTaskを削除します。参照、未完了の試行や判断、未解決の回復があれば削除しません。",
    taskTarget,
    { destructive: true },
  ),
} as const;

/** 試行の受付・照会・制御と、Objectiveの調停操作。 */
export const workAttemptOperations = {
  startObjective: workOperation(
    {
      method: "post",
      path: `${objectiveItem}/start`,
      resource: "attempt",
      operation: "start",
      objective: true,
      body: startAttemptBody,
      success: {
        "202": {
          ...describeJsonResponse(
            "Objectiveの先頭Task・Attemptを待機行列に登録した。Objectiveの進捗や完了は保証しない。",
            closedFields({ status: values("queued"), ...attemptTarget }),
          ),
          headers: statusLocation,
        },
      },
      failures: {
        ...workAttemptWriteFailures,
        "404": workObjectiveNotFound,
        "409": workAttemptAdmissionConflict,
      },
    },
    "crdd.start_objective",
    "Objectiveの調停開始を受け付ける",
    "指定した作業領域でObjectiveの先頭Taskを待機行列に登録します。先頭の選定はServerが行い、受付は起動の確定を表しません。",
    { ...objectiveTarget, ...workspaceTargetFields },
  ),
  progress: workOperation(
    {
      method: "get",
      path: `${objectiveItem}/progress`,
      resource: "attempt",
      operation: "progress",
      objective: true,
      headSummary: "実行試行を本文なしで確認",
      success: {
        "200": describeJsonResponse(
          "Objectiveの調停状態、所属TaskのID・表示名・今回の試行と確認済みの中断観測を返す。",
          workObjectiveProgress,
        ),
      },
      failures: {
        ...workAttemptReadFailures,
        "403": workDefinitionReadDenied,
        "404": workDefinitionNotFound,
      },
    },
    "crdd.get_objective_progress",
    "Objectiveの調停と試行の進捗を取得",
    "Objectiveの調停状態、所属TaskのID・表示名・今回の試行を取得します。元の実行プロセスの中断を確認できた場合はその観測を含みます。成果の達成は判定しません。",
    objectiveTarget,
    { outputSchema: workObjectiveProgress },
  ),
  pauseObjective: workOperation(
    {
      method: "post",
      path: `${objectiveItem}/pause`,
      resource: "attempt",
      operation: "pauseObjective",
      objective: true,
      body: emptyAttemptBody,
      success: {
        "200": describeJsonResponse(
          "Objectiveの調停を一時停止した。引渡し済みの試行は取り消さない。",
          closedFields({ status: values("saved"), state: values("paused") }),
        ),
      },
      failures: {
        ...workAttemptWriteFailures,
        "404": workObjectiveNotFound,
        "409": errorResponse(
          "現在の調停は一時停止できない。",
          workAttemptBlocked,
        ),
      },
    },
    "crdd.pause_objective",
    "Objectiveの調停を一時停止",
    "新しいTaskの引渡しを一時停止します。すでに引き渡したAttemptは取り消しません。",
    objectiveTarget,
  ),
  resumeObjective: workOperation(
    {
      method: "post",
      path: `${objectiveItem}/resume`,
      resource: "attempt",
      operation: "resumeObjective",
      objective: true,
      body: emptyAttemptBody,
      success: {
        "202": {
          ...describeJsonResponse(
            "保存済み調停の継続を受け付けた。試行の起動・完了は保証しない。",
            closedFields({ status: values("continuation_accepted") }),
          ),
          headers: {
            Location: {
              description: "同じObjectiveの進捗照会先。",
              schema: { type: "string" },
            },
          },
        },
      },
      failures: {
        ...workAttemptWriteFailures,
        "404": workObjectiveNotFound,
        "409": errorResponse("現在の調停は継続できない。", workAttemptBlocked),
      },
    },
    "crdd.resume_objective",
    "Objectiveの調停を継続",
    "保存済みの調停から継続を受け付けます。最初のTaskを新しく実行せず、起動の確定は進捗で確認します。",
    objectiveTarget,
  ),
  endObjective: workOperation(
    {
      method: "post",
      path: `${objectiveItem}/end`,
      resource: "attempt",
      operation: "endObjective",
      objective: true,
      body: emptyAttemptBody,
      success: {
        "200": describeJsonResponse(
          "調停を終了し、作業領域の所有を解放した。Taskの結果と成果の受入は変更しない。",
          closedFields({ status: values("saved"), state: values("ended") }),
        ),
      },
      failures: {
        ...workAttemptWriteFailures,
        "404": workObjectiveNotFound,
        "409": errorResponse(
          "未完了の試行がある、または作業領域が使用中。",
          workAttemptBlocked,
        ),
      },
    },
    "crdd.end_objective",
    "Objectiveの調停を終了",
    "今回の試行がすべて終端済みの場合だけ調停を終了し、作業領域を解放します。試行の取消や成果の受入は行いません。",
    objectiveTarget,
  ),
  start: workOperation(
    {
      method: "post",
      path: taskAttempts,
      resource: "attempt",
      operation: "start",
      body: startAttemptBody,
      success: {
        "202": {
          ...describeJsonResponse(
            "Task試行を待機行列へ登録した。Serverの取り出し役が待機行列の順に起動する。実行先の起動・完了は保証しない。",
            closedFields({
              status: values("queued"),
              ...attemptTarget,
            }),
          ),
          headers: statusLocation,
        },
      },
      failures: {
        ...workAttemptWriteFailures,
        "404": workAttemptNotFound,
        "409": workAttemptAdmissionConflict,
      },
    },
    "crdd.start_work_attempt",
    "Taskの実行試行を受け付ける",
    "Task試行を待機行列へ登録します。起動はServerが待機行列の順に行います。応答が不明なら再送せず最新の試行を照会してください。",
    { ...taskTarget, ...workspaceTargetFields },
  ),
  read: workOperation(
    {
      method: "get",
      path: taskAttempt,
      resource: "attempt",
      operation: "read",
      headSummary: "実行試行を本文なしで確認",
      success: workAttemptObserved,
      failures: workAttemptReadFailures,
    },
    "crdd.get_work_attempt",
    "実行試行を取得",
    "指定されたTaskの試行を照会します。保存済みの最終レビューの詳細、または確認できた実行プロセスの中断を含みます。",
    attemptTarget,
    { outputSchema: workAttemptResult },
  ),
  latest: workOperation(
    {
      method: "get",
      path: `${taskAttempts}/latest`,
      resource: "attempt",
      operation: "latest",
      headSummary: "実行試行を本文なしで確認",
      success: workAttemptObserved,
      failures: workAttemptReadFailures,
    },
    "crdd.get_latest_work_attempt",
    "最新の実行試行を取得",
    "同じTaskの最後の試行を照会します。保存済みの最終レビューの詳細、または確認できた実行プロセスの中断を含みます。要求の再送判定には使いません。",
    taskTarget,
    { outputSchema: workAttemptResult },
  ),
  cancel: workOperation(
    {
      method: "post",
      path: `${taskAttempt}/cancel`,
      resource: "attempt",
      operation: "cancel",
      body: emptyAttemptBody,
      success: {
        "202": {
          ...describeJsonResponse(
            "同じ実行中の試行へ取消を通知した。停止・回収の確定は状態照会で確認する。",
            closedFields({
              status: values("cancellation_requested"),
              ...attemptTarget,
            }),
          ),
          headers: {
            Location: {
              schema: { type: "string" },
              description: "同じTask・Attemptの状態照会先。",
            },
          },
        },
        "200": describeJsonResponse(
          "待機中又は停止確認済みの単発試行を取り消した。外部実行先を停止しない。",
          closedFields({ status: values("cancelled"), ...attemptTarget }),
        ),
      },
      failures: {
        ...workAttemptWriteFailures,
        "404": workAttemptNotFound,
        "409": errorResponse(
          "待機中のObjective由来試行、現在の取消先を確認できない引渡し済み試行、別結果で終端、又は処置競合。",
          workAttemptBlocked,
        ),
      },
    },
    "crdd.cancel_work_attempt",
    "実行試行の取消を要求",
    "指定された試行を取り消します。実行中は通知と停止確定を区別します。",
    attemptTarget,
    { destructive: true },
  ),
} as const;

const defs = workDefinitionOperations;
const attempts = workAttemptOperations;
/** HTTPの登録順。固定のlatestは動的なattemptIdより先に照合する。 */
export const executionHttpOperations = [
  ...Object.values(workDecisionOperations),
  ...workspaceDefinitionRoutes,
  defs.listObjectives,
  defs.listTasks,
  defs.listHistory,
  defs.createTask,
  defs.createObjective,
  defs.getTask,
  defs.updateTask,
  defs.updateObjective,
  defs.deleteObjective,
  defs.deleteTask,
  attempts.start,
  attempts.startObjective,
  attempts.progress,
  attempts.pauseObjective,
  attempts.resumeObjective,
  attempts.endObjective,
  attempts.latest,
  attempts.read,
  attempts.cancel,
  defs.getObjective,
] as const;

function workToolDefinitions(operations: typeof defs | typeof attempts) {
  return Object.values(operations).map(
    ({ tool, summary, description, mcp }) => ({
      name: tool,
      title: summary,
      description,
      ...mcp,
    }),
  );
}

export function workAttemptTools() {
  return workToolDefinitions(workAttemptOperations);
}

export function workDefinitionTools() {
  return workToolDefinitions(workDefinitionOperations);
}

export function workDecisionTools() {
  return Object.values(workDecisionOperations).map((route) => {
    const base = {
      name: route.tool,
      title: route.summary,
      description: route.description,
    };
    if (route.method === "post") {
      const target =
        route.operation === "requestDecision"
          ? {}
          : { decisionId: workDecisionId };
      return {
        ...base,
        annotations: { readOnlyHint: false },
        inputSchema: {
          ...route.schema,
          properties: {
            repositoryId: workId,
            ...target,
            ...route.schema.properties,
          },
          required: [
            "repositoryId",
            ...Object.keys(target),
            ...route.schema.required,
          ],
        },
      };
    }
    return {
      ...base,
      annotations: workReadAnnotations,
      inputSchema:
        route.operation === "listDecisions"
          ? {
              ...closedFields(
                { repositoryId: workId, ...workDecisionListFields },
                Object.keys(workDecisionListFields),
              ),
              anyOf: [
                {
                  not: {
                    anyOf: [
                      { required: ["targetKind"] },
                      { required: ["targetId"] },
                    ],
                  },
                },
                { required: ["targetKind", "targetId"] },
              ],
            }
          : closedFields({ repositoryId: workId, decisionId: workDecisionId }),
    };
  });
}

function namedWorkTools<
  const Family extends "attempt" | "definition" | "decision",
  const T extends Readonly<Record<string, { tool: string }>>,
>(family: Family, operations: T) {
  const entries = Object.entries(operations) as [keyof T, { tool: string }][];
  return entries.map(([key, { tool }]) => [tool, { family, key }] as const);
}
const namedExecutionTools = [
  ...namedWorkTools("attempt", workAttemptOperations),
  ...namedWorkTools("definition", workDefinitionOperations),
  ...namedWorkTools("decision", workDecisionOperations),
];
const executionToolByName = new Map<
  string,
  (typeof namedExecutionTools)[number][1]
>(namedExecutionTools);

/** MCPの受付で選んだ同じ公開操作を既存処理へ送る。 */
export function lookupExecutionTool(tool: string) {
  return executionToolByName.get(tool);
}

const roadmapText = { type: "string" } as const;
const roadmapRepositoryId = { ...roadmapText, pattern: RESOURCE_ID.source };
const roadmapNull = { type: "null" } as const;
const roadmapArray = (items: object) => ({ type: "array", items });
const milestoneEntry = closedFields({
  milestoneId: milestoneVersion,
  outcome: roadmapText,
  foundations: roadmapText,
  outOfScope: roadmapText,
});
/** 現在の版のリリース計画。対象の版はmilestone.milestoneIdと同じため含めない。 */
const releasePlan = closedFields({
  publishedBaseline: roadmapText,
  targetReleaseDate: { anyOf: [roadmapText, roadmapNull] },
  workState: roadmapText,
  releaseDecision: roadmapText,
  scheduleRisk: roadmapText,
  scope: roadmapArray(
    closedFields({
      stage: roadmapText,
      scope: roadmapText,
      state: roadmapText,
      owner: roadmapText,
    }),
  ),
  dependencies: roadmapArray(
    closedFields({
      item: roadmapText,
      state: roadmapText,
      next: roadmapText,
    }),
  ),
});
const currentMilestone = closedFields({
  repositoryId: roadmapRepositoryId,
  milestone: milestoneEntry,
  releasePlan: { anyOf: [releasePlan, roadmapNull] },
});
const milestoneCollection = `${repositoryResourcePath}/milestones`;
const milestoneSelection = {
  anyOf: [milestoneVersion, { const: "current" }],
  description:
    "マイルストーンのID。ロードマップで現在と指定されたものを読むには current。",
};
export const artifactInputFailure = {
  status: 400,
  reason: "artifact_input_invalid",
  description: "対象の指定またはクエリーの形式が正しくない。",
} as const;
export const milestoneFailures = {
  invalid: artifactInputFailure,
  unauthenticated: {
    status: 401,
    reason: "login_required",
    description: "共有モードでは本人のログインが必要。",
  },
  denied: {
    status: 403,
    reason: "artifact_access_unavailable",
    description: "対象の読取りが許可されない。",
  },
  unlinked: {
    status: 403,
    reason: "git_host_link_required",
    description: "本人のGitホスト連携が必要。",
  },
  missing: {
    status: 404,
    reason: "milestone_unavailable",
    description: "ロードマップに照会対象がない。",
  },
  unavailable: {
    status: 503,
    reason: "milestone_unavailable",
    description: "現在のロードマップを確認できない。",
  },
} as const;

/** ロードマップを読むREST・MCPの公開名、入出力、結果の分類を所有する。 */
export const milestoneOperations = {
  list: {
    path: milestoneCollection,
    method: "get",
    selection: "list",
    tool: "crdd.list_milestones",
    summary: "ロードマップの版一覧を取得",
    description:
      "対象リポジトリのロードマップからマイルストーンを一覧し、ObjectiveやTaskの割当は変更しません。",
    fields: {},
    output: closedFields({
      repositoryId: roadmapRepositoryId,
      milestones: roadmapArray(milestoneEntry),
    }),
    failures: milestoneFailures,
  },
  current: {
    path: `${milestoneCollection}/current`,
    method: "get",
    selection: "current",
    operationId: "getCurrentMilestone",
    summary: "ロードマップで現在と指定されたマイルストーンを取得",
    description:
      "対象リポジトリのロードマップで現在と指定されたマイルストーンを読み取り、取得できる計画情報を返します。",
    fields: {},
    output: currentMilestone,
    failures: milestoneFailures,
  },
  read: {
    path: `${milestoneCollection}/:milestoneId`,
    method: "get",
    selection: "by_id",
    tool: "crdd.get_milestone",
    summary: "ロードマップの指定マイルストーンを取得",
    description:
      "対象リポジトリのロードマップから指定のマイルストーンを読み取り、ObjectiveやTaskの割当は変更しません。currentで現在のマイルストーンを指定でき、その場合はstateを返しません。リリース計画は現在の版にだけ付きます。",
    fields: { milestoneId: milestoneSelection },
    output: {
      oneOf: [
        currentMilestone,
        closedFields({
          ...currentMilestone.properties,
          state: { const: "current" },
        }),
        closedFields({
          repositoryId: roadmapRepositoryId,
          milestone: milestoneEntry,
          state: {
            type: "string",
            enum: ["published_baseline", "unspecified"],
          },
          releasePlan: roadmapNull,
        }),
      ],
    },
    failures: milestoneFailures,
  },
} as const;
export const milestoneTools = [
  milestoneOperations.list,
  milestoneOperations.read,
] as const;

const lookupText = { type: "string" } as const;
const lookupId = { ...lookupText, pattern: RESOURCE_ID.source };
const lookupArray = (items: object) => ({ type: "array", items });
const lookupNullable = (schema: object) => ({
  anyOf: [schema, { type: "null" }],
});
const aiHistoryLabel = {
  ...lookupText,
  pattern: "^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,255}$",
};
const aiHistoryTime = { ...lookupText, format: "date-time" };
const aiHistoryQuery = {
  cursor: { ...lookupText, pattern: "^[A-Za-z0-9_-]{1,1024}$" },
  limit: pageLimitWithDefault,
  status: values(
    "open",
    "completed",
    "failed",
    "blocked",
    "cancelled",
    "unknown",
  ),
  provider: aiHistoryLabel,
  model: aiHistoryLabel,
  role: values("executor", "reviewer"),
  from: aiHistoryTime,
  to: aiHistoryTime,
};
const aiHistoryStage = closedFields({
  stageId: { ...lookupText, pattern: "^[A-Za-z0-9][A-Za-z0-9._-]{0,159}$" },
  attemptId: lookupId,
  taskId: lookupId,
  objectiveId: lookupNullable(lookupId),
  role: values("executor", "reviewer"),
  round: integer,
  provider: lookupNullable(aiHistoryLabel),
  model: lookupNullable(aiHistoryLabel),
  reasoningEffort: lookupNullable(aiHistoryLabel),
  startedAt: aiHistoryTime,
  endedAt: lookupNullable(aiHistoryTime),
  elapsedMs: lookupNullable(integer),
  status: aiHistoryQuery.status,
  failureCategory: lookupNullable(reason),
  inputTokens: lookupNullable(integer),
  outputTokens: lookupNullable(integer),
  cacheReadTokens: lookupNullable(integer),
  cacheWriteTokens: lookupNullable(integer),
  providerDurationMs: lookupNullable(integer),
  cost: lookupNullable(
    closedFields({
      amount: { type: "number", minimum: 0 },
      unit: aiHistoryLabel,
      kind: values("currency", "credit"),
      source: values("reported", "estimated"),
    }),
  ),
});
const contextListQuery = {
  repositoryId: lookupText,
  q: lookupText,
  state: values("complete", "partial", "conflicting"),
  cursor: lookupText,
  limit: pageLimit,
};
const contextSourceFields = {
  repositoryId: lookupText,
  state: values("complete", "missing", "conflicting", "unavailable"),
};
const projectSummary = closedFields({
  projects: lookupArray(
    closedFields({
      projectId: lookupText,
      state: contextListQuery.state,
      sources: lookupArray(closedFields(contextSourceFields)),
    }),
  ),
});
const pagedProjectSummary = closedFields({
  ...projectSummary.properties,
  nextCursor: lookupNullable(lookupText),
  cursorInvalid: { type: "boolean" },
});
const projectContext = closedFields({
  projectId: lookupText,
  state: contextListQuery.state,
  sources: lookupArray(
    closedFields({
      ...contextSourceFields,
      revision: lookupNullable(lookupText),
      repositoryRole: lookupNullable(lookupText),
      context: lookupNullable(
        closedFields({
          projectId: lookupText,
          repositoryId: lookupText,
          repositoryRole: lookupText,
          scenes: lookupArray(
            closedFields({
              key: lookupText,
              title: lookupText,
              summary: lookupNullable(lookupText),
              table: closedFields({
                columns: lookupArray(lookupText),
                rows: lookupArray(lookupArray(lookupText)),
              }),
            }),
          ),
        }),
      ),
    }),
  ),
});

const readLookupFailures = {
  invalid: {
    reason: "invalid_request",
    status: 400,
    description: "対象又はページ指定の形式が正しくない。",
  },
  unauthenticated: {
    reason: "login_required",
    status: 401,
    description: "共有モードでは本人のログインが必要。",
  },
  denied: {
    reason: "request_rejected",
    status: 403,
    description: "現在のアクセス条件又は搬送条件が成立しない。",
  },
  unlinked: milestoneFailures.unlinked,
} as const;
const projectContextFailures = {
  ...readLookupFailures,
  missing: {
    reason: "project_context_unavailable",
    mcpReason: "project_context_not_available",
    status: 404,
    description: "現在の認可で指定のProject文脈を取得できない。",
  },
  unavailable: {
    reason: "project_context_unavailable",
    status: 503,
    description: "Project文脈の現在の情報源を確認できない。",
  },
} as const;

/** Projectの読取りで共用する公開定義。対象の選択と結果の包装は各入口に残す。 */
export const projectContextOperations = {
  list: {
    method: "get",
    path: "/api/projects",
    tool: "crdd.list_projects",
    summary: "参照可能なプロジェクトの一覧",
    description:
      "現在の接続で参照できるプロジェクトと情報源の要約を返します。HTTPでは検索やページ取得も指定できます。",
    query: contextListQuery,
    fields: { single: {}, shared: {} },
    output: projectSummary,
    pagedOutput: pagedProjectSummary,
    failures: projectContextFailures,
  },
  project: {
    method: "get",
    path: "/api/projects/:projectId",
    operationId: "getProject",
    summary: "プロジェクトの認可された情報源を取得",
    description: "指定したプロジェクトの認可済み情報源を返します。",
    parameters: { projectId: lookupText },
    output: projectContext,
    failures: projectContextFailures,
  },
  read: {
    method: "get",
    path: `${repositoryResourcePath}/context`,
    tool: "crdd.get_project_context",
    summary: "プロジェクト情報の取得",
    description:
      "現在認可されたプロジェクトの文脈と情報源の充足状況を返します。HTTPではリポジトリを、MCPではプロジェクトを指定します。共有MCPではリポジトリも指定します。",
    parameters: { repositoryId: lookupId },
    fields: {
      single: { projectId: lookupId },
      shared: { repositoryId: lookupId, projectId: lookupId },
    },
    output: projectContext,
    failures: projectContextFailures,
  },
} as const;

/** AI履歴の失敗。読取り認可・対象・条件の不正・観測不能を区別する。 */
const aiHistoryFailures = {
  ...readLookupFailures,
  missing: {
    reason: "ai_history_unavailable",
    status: 404,
    description: "対象リポジトリ又は試行のAI履歴を現在の認可で利用できない。",
  },
  unavailable: {
    reason: "ai_history_unavailable",
    status: 503,
    description: "保存済みのAI履歴を確認できない。",
  },
} as const;

/**
 * AI履歴のHTTP・MCPで共用する操作。一覧はAIの各段、詳細は一試行と全段。
 * Repository IDの指定場所だけは通信方式による。集計の入口は持たない。
 */
export const aiHistoryOperations = {
  list: {
    method: "get",
    path: `${repositoryResourcePath}/ai-history`,
    tool: "crdd.list_ai_history",
    summary: "AI履歴の一覧",
    description:
      "指定したリポジトリで実行したAIの各段（編集・レビュー・是正の各周）を、開始の新しい順に一頁ずつ返します。続きがある場合はnextCursorを次のcursorに指定します。状態・Provider・Model・役割・期間で絞り込めます。単体MCPでは対象を省略すると起動リポジトリを使います。記録された情報は現在の実行を許可するものではありません。",
    parameters: { repositoryId: lookupText },
    query: aiHistoryQuery,
    output: closedFields({
      repositoryId: lookupId,
      stages: lookupArray(aiHistoryStage),
      nextCursor: lookupNullable(aiHistoryQuery.cursor),
    }),
    failures: aiHistoryFailures,
  },
  read: {
    method: "get",
    path: `${repositoryResourcePath}/ai-history/:attemptId`,
    tool: "crdd.get_ai_history",
    summary: "AI履歴の詳細",
    description:
      "指定した試行のAI履歴を、試行の状態と全段（開始の古い順）で返します。単体MCPでは対象を省略すると起動リポジトリを使います。",
    parameters: { repositoryId: lookupText, attemptId: lookupId },
    output: closedFields({
      repositoryId: lookupId,
      attemptId: lookupId,
      taskId: lookupId,
      objectiveId: lookupNullable(lookupId),
      startedAt: aiHistoryTime,
      endedAt: lookupNullable(aiHistoryTime),
      status: values("open", "completed", "failed", "blocked", "cancelled"),
      stages: lookupArray(aiHistoryStage),
    }),
    failures: aiHistoryFailures,
  },
} as const;

function readTool(
  {
    tool,
    summary,
    description,
  }: Readonly<{
    tool: string;
    summary: string;
    description: string;
  }>,
  inputSchema: object,
) {
  return {
    name: tool,
    title: summary,
    description,
    annotations: { readOnlyHint: true },
    inputSchema,
  };
}

/** HTTPと同じ意味の定義から、各配置の引数の違いだけをToolに投影する。 */
export function projectContextTools(shared: boolean) {
  const mode = shared ? "shared" : "single";
  return [projectContextOperations.list, projectContextOperations.read].map(
    (operation) => readTool(operation, closedFields(operation.fields[mode])),
  );
}

/** 単体MCPの省略だけを許し、AI履歴の条件はHTTPと共用する。 */
export function aiHistoryTools(shared: boolean) {
  const filters = Object.keys(aiHistoryQuery);
  return [
    readTool(
      aiHistoryOperations.list,
      closedFields(
        { repositoryId: lookupId, ...aiHistoryQuery },
        shared ? filters : ["repositoryId", ...filters],
      ),
    ),
    readTool(
      aiHistoryOperations.read,
      closedFields(
        { repositoryId: lookupId, attemptId: lookupId },
        shared ? [] : ["repositoryId"],
      ),
    ),
  ];
}

/** HTTPでは整数の十進表記だけを受け付ける。 */
export function validReadPageLimit(value: string): boolean {
  return /^[1-9][0-9]*$/u.test(value) && Number(value) <= pageLimit.maximum;
}

const recordIdSchema = {
  topic: { ...lookupText, pattern: recordIdPatterns.topic.source },
  meeting: { ...lookupText, pattern: recordIdPatterns.meeting.source },
  change: { ...lookupText, pattern: recordIdPatterns.change.source },
};
const baseRecordFields = {
  projectId: lookupText,
  revision: integer,
  owner: lookupText,
  title: lookupText,
  summary: lookupText,
};
export const publicRecordSchema = {
  topic: closedFields({
    ...baseRecordFields,
    topicId: recordIdSchema.topic,
    state: { ...lookupText, enum: recordListQueryConstraints.topic.states },
  }),
  meeting: closedFields({
    ...baseRecordFields,
    meetingId: recordIdSchema.meeting,
    state: { ...lookupText, enum: recordListQueryConstraints.meeting.states },
    occurredAt: lookupText,
    pendingOutcomeCount: integer,
  }),
};
const recordRelation = closedFields(
  {
    id: lookupText,
    kind: values("topic", "meeting", "change"),
    state: values("available", "not_found", "unavailable", "conflicting"),
    ownerRepositoryId: lookupText,
  },
  ["ownerRepositoryId"],
);

function recordListFields(kind: ProjectOperationRecordKind) {
  return {
    cursor: lookupText,
    limit: pageLimit,
    query: lookupText,
    states: {
      type: "array",
      maxItems: 4,
      items: { ...lookupText, enum: recordListQueryConstraints[kind].states },
    },
    owner: lookupText,
    relation: {
      ...lookupText,
      pattern: recordListQueryConstraints.relatedId.source,
    },
    ...(kind === "meeting" && {
      occurredFrom: {
        ...lookupText,
        pattern: recordListQueryConstraints.date.source,
      },
      occurredTo: {
        ...lookupText,
        pattern: recordListQueryConstraints.date.source,
      },
      pendingOnly: { type: "boolean" },
    }),
    sort: { ...lookupText, enum: recordListQueryConstraints[kind].sorts },
  };
}

const recordReadFailures = {
  ...readLookupFailures,
  missing: {
    reason: "record_unavailable",
    status: 404,
    description: "指定した対象はこの接続から利用できない。",
  },
  unavailable: {
    reason: "record_unavailable",
    status: 503,
    description: "現在の文書や公開条件を確認できない。",
  },
} as const;

const blockedRecordWrite = closedFields(
  {
    status: { const: "blocked" },
    reason,
    record: nullable({ oneOf: Object.values(publicRecordSchema) }),
    relationPaths: arrayOf(string),
  },
  ["relationPaths"],
);
const recordWriteTransportFailures = {
  ...recordReadFailures,
  bodyTooLarge: {
    reason: "invalid_request",
    status: 413,
    description: "要求本文が上限を超えた。",
  },
  unsupportedType: {
    reason: "invalid_content_type",
    status: 415,
    description: "対応しないContent-Type。",
  },
  bodyBusy: {
    reason: requestBodyCapacityUnavailable,
    status: 503,
    description: "要求本文を受信する枠を確保できない。",
  },
} as const;

export type RecordWriteReason = NonNullable<
  Awaited<ReturnType<RecordOperations["write"]>>
>["reason"];
type RecordWriteRejection = Exclude<
  RecordWriteReason,
  | "record_created"
  | "record_updated"
  | "record_deleted"
  | "topic_promoted"
  | "meeting_outcome_treated"
>;

/** 書込みを確定できなかった理由とHTTPでの処置。MCPは同じ理由をそのまま返す。 */
export const recordWriteFailures = {
  record_not_found: {
    status: 404,
    description: "現在の記録が見つからない。",
  },
  topic_promotion_target_not_found: {
    status: 404,
    description: "昇格先の変更記録を利用できない。",
  },
  meeting_outcome_target_not_found: {
    status: 404,
    description: "議事結果の処置先を利用できない。",
  },
  meeting_outcome_target_invalid: {
    status: 400,
    description: "議事結果の処置先の指定が正しくない。",
  },
  record_already_exists: {
    status: 409,
    description: "同じ識別子の記録がすでにある。",
  },
  record_revision_conflict: {
    status: 409,
    description: "保存の基準となる改訂または排他を確認できない。",
  },
  record_identity_changed: {
    status: 409,
    description: "記録自体の識別子が編集前と一致しない。",
  },
  record_relations_require_resolution: {
    status: 409,
    description: "他の記録から参照されている。",
  },
  topic_promotion_invalid: {
    status: 409,
    description: "現在のTopicまたは昇格先の状態で昇格できない。",
  },
  meeting_outcome_invalid: {
    status: 409,
    description: "現在の議事結果の状態で処置できない。",
  },
  meeting_outcome_target_project_mismatch: {
    status: 409,
    description: "処置先が同じProjectに属していない。",
  },
  record_publication_unconfirmed: {
    status: 503,
    description: "公開できる保存結果を確認できない。",
  },
} as const satisfies Readonly<
  Record<
    RecordWriteRejection,
    { status: 400 | 404 | 409 | 503; description: string }
  >
>;

function recordOperationFailures(
  acceptsBody: boolean,
  ...reasons: readonly RecordWriteRejection[]
) {
  return {
    ...(acceptsBody ? recordWriteTransportFailures : recordReadFailures),
    record_publication_unconfirmed:
      recordWriteFailures.record_publication_unconfirmed,
    ...Object.fromEntries(
      reasons.map((reason) => [reason, recordWriteFailures[reason]]),
    ),
  };
}

type TopicMeetingOperationKind =
  | "list"
  | "get"
  | "create"
  | "update"
  | "delete"
  | "promote"
  | "treat-outcome";
type RecordSchemaFields = Readonly<Record<string, object>>;
type TopicMeetingOperationShape = Readonly<{
  kind: ProjectOperationRecordKind;
  operation: TopicMeetingOperationKind;
  tool: `crdd.${string}`;
  method: "get" | "post" | "patch" | "delete";
  path: `/api/repositories/:repositoryId/${string}`;
  summary: string;
  description: string;
  fields: RecordSchemaFields;
  required: readonly string[];
  pathFields: Readonly<Record<string, string>>;
  variants?: readonly RecordSchemaFields[];
  success: 200 | 201;
  output: object;
  failures: Readonly<Record<string, { status: number; description: string }>>;
}>;

function recordWriteOutput(
  kind: ProjectOperationRecordKind,
  reason: string,
  withRelations: boolean,
) {
  return closedFields({
    status: { const: "completed" },
    reason: { const: reason },
    record: lookupNullable(publicRecordSchema[kind]),
    ...(withRelations && { relationPaths: lookupArray(lookupText) }),
  });
}

function recordCrud<const Kind extends ProjectOperationRecordKind>(
  kind: Kind,
  noun: string,
) {
  const root = `${repositoryResourcePath}/${kind}s` as const;
  const item = `${root}/:${kind}Id` as const;
  const pathFields = { [`${kind}Id`]: "id" };
  const documentFields = { id: recordIdSchema[kind] };
  return [
    {
      kind,
      operation: "list",
      tool: `crdd.list_${kind}s`,
      method: "get",
      path: root,
      summary: `${noun}の一覧`,
      description:
        kind === "topic"
          ? "Topicを検索し、条件に合う記録をページ単位で取得します。既定はIDの昇順です。"
          : "Meetingを検索し、条件に合う記録をページ単位で取得します。既定は開催日時の降順です。",
      fields: recordListFields(kind),
      required: [],
      pathFields: {},
      success: 200,
      output: closedFields({
        status: values("available", "not_configured"),
        records: lookupArray(publicRecordSchema[kind]),
        nextCursor: lookupNullable(lookupText),
      }),
      failures: recordReadFailures,
    },
    {
      kind,
      operation: "get",
      tool: `crdd.get_${kind}`,
      method: "get",
      path: item,
      summary: `${noun}の取得`,
      description: `${noun}を一件取得します。HTTP応答のrepositoryIdは本文の情報源、writableは現在の操作可否の表示用であり、書込み時は再認可します。`,
      fields: documentFields,
      required: ["id"],
      pathFields,
      success: 200,
      output: closedFields(
        {
          status: { const: "completed" },
          record: publicRecordSchema[kind],
          markdown: lookupText,
          relations: lookupArray(recordRelation),
          repositoryId: lookupText,
          writable: { type: "boolean" },
          relationScope: { const: "repository" },
        },
        ["relationScope"],
      ),
      failures: recordReadFailures,
    },
    {
      kind,
      operation: "create",
      tool: `crdd.create_${kind}`,
      method: "post",
      path: root,
      summary: `${noun}登録`,
      description: `固定Markdownを検証して${noun}を登録します。`,
      fields: { markdown: lookupText },
      required: ["markdown"],
      pathFields: {},
      success: 201,
      output: recordWriteOutput(kind, "record_created", true),
      failures: recordOperationFailures(
        true,
        "record_already_exists",
        "record_revision_conflict",
      ),
    },
    {
      kind,
      operation: "update",
      tool: `crdd.update_${kind}`,
      method: "patch",
      path: item,
      summary: `${noun}編集`,
      description: `対象${noun}を更新し、保存側で次改訂を採番します。`,
      fields: { ...documentFields, markdown: lookupText },
      required: ["id", "markdown"],
      pathFields,
      success: 200,
      output: recordWriteOutput(kind, "record_updated", true),
      failures: recordOperationFailures(
        true,
        "record_not_found",
        "record_revision_conflict",
        "record_identity_changed",
      ),
    },
    {
      kind,
      operation: "delete",
      tool: `crdd.delete_${kind}`,
      method: "delete",
      path: item,
      summary: `${noun}削除`,
      description: `他の記録から参照されていない${noun}を削除します。`,
      fields: documentFields,
      required: ["id"],
      pathFields,
      success: 200,
      output: recordWriteOutput(kind, "record_deleted", true),
      failures: recordOperationFailures(
        false,
        "record_not_found",
        "record_revision_conflict",
        "record_relations_require_resolution",
      ),
    },
  ] as const satisfies readonly TopicMeetingOperationShape[];
}

const promoteFields = {
  topicId: recordIdSchema.topic,
  changeId: recordIdSchema.change,
  reason: lookupText,
  remainingResponsibility: lookupText,
};
const treatmentFields = {
  meetingId: recordIdSchema.meeting,
  outcomeId: { ...lookupText, pattern: "^OUT-\\d{3,}$" },
  disposition: values("completed", "transferred", "promoted", "rejected"),
  owner: lookupText,
  reviewTrigger: lookupText,
  targetKind: values("topic", "change", "owner", "none"),
  targetReference: lookupText,
  treatment: lookupText,
  completionCondition: lookupText,
  result: lookupText,
  closeMeeting: { type: "boolean" },
};

/** Topic・Meetingの受付、公開仕様とツールが共用する一つの操作表。 */
export const topicMeetingOperations = [
  ...recordCrud("topic", "Topic"),
  {
    kind: "topic",
    operation: "promote",
    tool: "crdd.promote_topic",
    method: "post",
    path: `${repositoryResourcePath}/topics/:topicId/promote`,
    summary: "Topic昇格",
    description:
      "実在する採用済みCHGへTopicを接続し、状態・Relation・改訂を同時更新します。",
    fields: promoteFields,
    required: Object.keys(promoteFields),
    pathFields: { topicId: "topicId" },
    success: 200,
    output: recordWriteOutput("topic", "topic_promoted", false),
    failures: recordOperationFailures(
      true,
      "record_not_found",
      "record_revision_conflict",
      "topic_promotion_target_not_found",
      "topic_promotion_invalid",
    ),
  },
  ...recordCrud("meeting", "Meeting"),
  {
    kind: "meeting",
    operation: "treat-outcome",
    tool: "crdd.treat_meeting_outcome",
    method: "post",
    path: `${repositoryResourcePath}/meetings/:meetingId/outcomes/:outcomeId/treat`,
    summary: "Meeting Outcome処置",
    description:
      "一つのOutcomeを完了・移管・昇格・不採用として処置し、全件処置済みの場合だけMeetingを閉じます。",
    fields: treatmentFields,
    required: Object.keys(treatmentFields),
    pathFields: { meetingId: "meetingId", outcomeId: "outcomeId" },
    variants: [
      {
        targetKind: { const: "topic" },
        targetReference: recordIdSchema.topic,
      },
      {
        targetKind: { const: "change" },
        targetReference: recordIdSchema.change,
      },
      { targetKind: { enum: ["owner", "none"] } },
    ],
    success: 200,
    output: recordWriteOutput("meeting", "meeting_outcome_treated", false),
    failures: recordOperationFailures(
      true,
      "record_not_found",
      "record_revision_conflict",
      "meeting_outcome_target_invalid",
      "meeting_outcome_target_not_found",
      "meeting_outcome_target_project_mismatch",
      "meeting_outcome_invalid",
    ),
  },
] as const satisfies readonly TopicMeetingOperationShape[];
export type TopicMeetingOperation = (typeof topicMeetingOperations)[number];

export const topicMeetingToolNames = topicMeetingOperations.map(
  ({ tool }) => tool,
);
export const recordListQueryKeys: ReadonlySet<string> = new Set(
  topicMeetingOperations.flatMap((operation) =>
    operation.operation === "list" ? Object.keys(operation.fields) : [],
  ),
);

/** 共通の書込み形を確定し、種別固有の処置は所有元で検査する。 @trace ARCH-000012 */
export function readRecordWrite(
  kind: ProjectOperationRecordKind,
  operation: RecordAction["command"]["operation"],
  input: Record<string, unknown>,
): RecordAction | null {
  const validId = (id: unknown) =>
    typeof id === "string" && recordIdPatterns[kind].test(id);
  if (operation === "create" || operation === "update") {
    const { id, markdown } = input;
    if (
      typeof markdown !== "string" ||
      (operation === "create"
        ? !hasExactRequestFields(input, "markdown")
        : !hasExactRequestFields(input, "id", "markdown") || !validId(id))
    )
      return null;
    try {
      if (kind === "topic") parseTopicMarkdown(markdown);
      else parseMeetingMarkdown(markdown);
    } catch {
      return null;
    }
    return {
      kind,
      command:
        operation === "create"
          ? { operation, input: markdown }
          : {
              operation,
              input: {
                id: id as string,
                markdown,
              },
            },
    };
  }
  if (operation === "delete") {
    if (!hasExactRequestFields(input, "id") || !validId(input.id)) return null;
    return {
      kind,
      command: {
        operation,
        input: {
          id: input.id as string,
        },
      },
    };
  }
  if (kind === "topic" && operation === "promote") {
    const command = readTopicPromotion(input);
    return command && { kind, command };
  }
  if (kind === "meeting" && operation === "treat-outcome") {
    const command = readMeetingTreatment(input);
    return command && { kind, command };
  }
  return null;
}

/** URLに結び付けた引数を除く本文、またはMCPの全引数を閉じた形で作る。 */
export function recordOperationInput(
  operation: TopicMeetingOperationShape,
  placement: "implicit" | "required" | "body",
) {
  const bound = new Set(
    placement === "body" ? Object.values(operation.pathFields) : [],
  );
  const properties: RecordSchemaFields = {
    ...(placement === "required" && { repositoryId: lookupId }),
    ...Object.fromEntries(
      Object.entries(operation.fields).filter(([name]) => !bound.has(name)),
    ),
  };
  const required = [
    ...(placement === "required" ? ["repositoryId"] : []),
    ...operation.required.filter((name) => !bound.has(name)),
  ];
  return {
    ...(operation.variants && {
      anyOf: operation.variants.map((variant) => ({
        type: "object",
        additionalProperties: false,
        properties: { ...properties, ...variant },
      })),
    }),
    type: "object",
    additionalProperties: false,
    required,
    properties,
  };
}

/** 起動対象と明示対象で異なるMCPの入力だけを投影する。 */
export function topicMeetingTools(placement: "implicit" | "required") {
  return topicMeetingOperations.map((operation) => ({
    name: operation.tool,
    title: operation.summary,
    description: operation.description,
    annotations: { readOnlyHint: operation.method === "get" },
    inputSchema: recordOperationInput(operation, placement),
  }));
}

function workUnavailableResponse(description: string, details: object) {
  return { ...errorResponse(description, details), headers: workRetryAfter };
}

function repositoryActionResult(status: "blocked" | "unknown", stage = false) {
  return closedFields(
    {
      status: { const: status },
      reason,
      effectIssued: boolean,
      revisionIdentity: nullable(gitObjectId),
      ...(stage && { rejectedPath: workspaceIndexPathSchema }),
    },
    ["rejectedPath"],
  );
}

/** HEADは失敗応答も本文を持たない。 */
function withoutResponseContent(responses: Record<string, DocumentedResponse>) {
  return Object.fromEntries(
    Object.entries(responses).map(
      ([status, { content: _content, ...response }]) => [status, response],
    ),
  );
}

/** GETと同じ照会で、本文だけを省くHEADの仕様を組み立てる。 */
function describeGetAndHead<
  T extends {
    operationId: string;
    summary: string;
    responses: Record<string, DocumentedResponse>;
  },
>(get: T) {
  return {
    operation: get,
    head: {
      ...get,
      operationId: formatHeadOperationId(get.operationId),
      summary: `${get.summary}（本文なし）`,
      responses: withoutResponseContent({
        ...get.responses,
        "200": headResponses["200"],
      }),
    },
  };
}

function describeStandaloneOperation(
  entry: HttpOperationDescription,
): CatalogHttpDocumentation {
  const { path, method, pathParameters, headSummary, ...operation } = entry;
  return {
    path,
    method,
    ...(pathParameters && { pathParameters }),
    ...(method !== "get"
      ? { operation }
      : headSummary === undefined
        ? describeGetAndHead(operation)
        : {
            operation,
            head: {
              operationId: formatHeadOperationId(operation.operationId),
              summary: headSummary,
              security: operation.security,
              responses: withoutResponseContent(operation.responses),
            },
          }),
  };
}

/** 同じGit操作行の入力・成功コード・拒否の意味を返す。 */
function describeWorkspaceGitWrite(
  route: (typeof workspaceGitWriteOperations)[number],
): HttpDocumentation {
  const { path, operation, tool, summary, description, success } = route;
  const documented = {
    operationId: formatToolOperationId(tool),
    summary,
    description,
    security: localAccess,
    parameters: [
      ...("httpQuery" in route ? route.httpQuery : []),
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
            : workId,
      })),
      repositoryActionTokenParameter,
    ],
    ...("maxBodyBytes" in route
      ? {
          requestBody: {
            required: true,
            description: describeHttpBodyLimit(route.maxBodyBytes),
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
                            required: Object.keys(route.body),
                            properties: route.body,
                          },
                          {
                            type: "object",
                            additionalProperties: false,
                            required: Object.keys(route.localHttpBody),
                            properties: route.localHttpBody,
                          },
                        ],
                      }
                    : {
                        type: "object",
                        additionalProperties: false,
                        required:
                          "required" in route
                            ? route.required
                            : Object.keys(route.body),
                        properties: route.body,
                      },
              },
            },
          },
        }
      : {}),
    responses: {
      ...route.failures,
      [success]: route.output,
    },
  };
  return { operation: documented };
}

/** 記録操作の本文と失敗の意味は、MCPと同じ行を参照する。 */
function describeRecordOperation(
  operation: TopicMeetingOperation,
): HttpDocumentation {
  const { method, path, tool, summary, description } = operation;
  const pathArguments: Readonly<Record<string, string>> = operation.pathFields;
  const inputFields: Readonly<Record<string, object>> = operation.fields;
  const body = recordOperationInput(operation, "body");
  const parameters: object[] = [...path.matchAll(/:(\w+)/gu)].map((match) => {
    const name = match[1] as string;
    return {
      name,
      in: "path",
      required: true,
      schema:
        name === "repositoryId"
          ? workId
          : inputFields[pathArguments[name] ?? ""],
    };
  });
  if (method === "get")
    for (const [name, schema] of Object.entries(body.properties)) {
      parameters.push({
        ...query(name, false, schema),
        ...(name === "states" && { style: "form", explode: true }),
      });
    }
  const read = method === "get";
  if (!read) parameters.push(repositoryActionTokenParameter);
  const failures = documentOperationFailures(operation.failures);
  if (!read) {
    const conflict = failures["409"];
    if (conflict)
      failures["409"] = errorResponse(conflict.description, blockedRecordWrite);
    const unavailable = failures["503"];
    if (unavailable)
      failures["503"] = errorResponse(
        unavailable.description,
        closedFields({
          status: { const: "unavailable" },
          reason: { const: "record_publication_unconfirmed" },
          effectState: { const: "unknown" },
        }),
      );
  }
  const responses = {
    [operation.success]: {
      ...json,
      content: { "application/json": { schema: operation.output } },
    },
    ...failures,
    default: read ? readResponses.default : writeErrors.default,
  };
  const documented = {
    operationId: formatToolOperationId(tool),
    summary,
    description,
    security: localAccess,
    parameters,
    ...(method === "post" || method === "patch"
      ? {
          requestBody: {
            required: true,
            content: { "application/json": { schema: body } },
          },
        }
      : {}),
    responses,
  };
  if (!read) return { operation: documented };
  return {
    operation: documented,
    head: {
      operationId: formatHeadOperationId(formatToolOperationId(tool)),
      summary: `${summary}（本文なし）`,
      security: localAccess,
      parameters,
      responses: withoutResponseContent({
        ...responses,
        "200": headResponses["200"],
      }),
    },
  };
}

function describeJsonResponse(description: string, schema: object) {
  return { description, content: { "application/json": { schema } } };
}

/** 対象がない場合と、書込みを許可された対象ではない場合を区別しない。 */
function describeRepositoryWriteTargetFailures(
  responses: Readonly<Record<string, DocumentedResponse>>,
) {
  const missing = responses["404"];
  const notVisible =
    "対象への書込み権限がない場合も404（resource_not_found、詳細なし）。";
  return {
    ...responses,
    "404": missing
      ? { ...missing, description: `${missing.description} ${notVisible}` }
      : errorResponse(notVisible),
  };
}

/** 同一の判断操作行から一覧・詳細・書込みを記述する。 */
function describeDecisionOperation(
  route: (typeof workDecisionOperations)[keyof typeof workDecisionOperations],
): HttpDocumentation {
  const write = route.method === "post";
  const operation = {
    operationId: formatToolOperationId(route.tool),
    summary: route.summary,
    description: route.description,
    security: localAccess,
    parameters: [
      {
        in: "path",
        name: "repositoryId",
        required: true,
        schema: workId,
      },
      ...(route.path.includes(":decisionId")
        ? [
            {
              in: "path",
              name: "decisionId",
              required: true,
              schema: workDecisionId,
            },
          ]
        : []),
      ...("httpQuery" in route ? route.httpQuery : []),
      ...(write ? [repositoryActionTokenParameter] : []),
    ],
    ...("maxBodyBytes" in route && {
      requestBody: {
        required: true,
        description: describeHttpBodyLimit(route.maxBodyBytes),
        content: { "application/json": { schema: route.schema } },
      },
    }),
    responses: write
      ? describeRepositoryWriteTargetFailures({
          ...route.success,
          ...route.failures,
        })
      : { ...route.success, ...route.failures },
  };
  return write ? { operation } : describeGetAndHead(operation);
}

/** 作業領域を対象とする読取り・変更ごとに応答を記述する。 */
function describeWorkspaceOperation(
  route: (typeof workspaceDefinitionRoutes)[number],
): HttpDocumentation {
  const operationId =
    "operationId" in route
      ? route.operationId
      : formatToolOperationId(route.tool);
  const parameters = [
    ...[...route.path.matchAll(/:(\w+)/gu)].map(([, name]) => ({
      name,
      in: "path",
      required: true,
      schema:
        name !== "workspaceId"
          ? workId
          : "httpWorkspaceId" in route
            ? route.httpWorkspaceId
            : workspaceExecutionId,
    })),
    ...("httpQuery" in route ? route.httpQuery : []),
    ...(route.method !== "get" ? [repositoryActionTokenParameter] : []),
  ];
  const security = "operationId" in route ? {} : { security: localAccess };
  const declared = { ...route.success, ...route.failures };
  const responses =
    route.method === "get"
      ? declared
      : describeRepositoryWriteTargetFailures(declared);
  const operation = {
    operationId,
    summary: route.summary,
    description: route.description,
    ...security,
    parameters,
    ...("body" in route && {
      requestBody: {
        required: true,
        description: describeHttpBodyLimit(route.maxBodyBytes),
        content: {
          "application/json": {
            schema:
              "requestSchema" in route
                ? route.requestSchema
                : {
                    ...closedFields(route.body),
                    ...("required" in route && { required: route.required }),
                  },
          },
        },
      },
    }),
    responses,
  };
  if (route.method !== "get") return { operation };
  return "headSummary" in route
    ? {
        operation,
        head: {
          operationId: formatHeadOperationId(operationId),
          summary: route.headSummary,
          description:
            "headDescription" in route
              ? route.headDescription
              : route.description,
          ...security,
          parameters,
          responses: withoutResponseContent(responses),
        },
      }
    : describeGetAndHead(operation);
}

/** 受付に使った操作行の入力・出力・失敗の意味を投影する。 */
function describeExecutionOperation(
  route: (typeof executionHttpOperations)[number],
): HttpDocumentation {
  if (route.resource === "decision") return describeDecisionOperation(route);
  if (route.resource === "workspace") return describeWorkspaceOperation(route);
  const operationId = formatToolOperationId(route.tool);
  const parameters = [
    ...[...route.path.matchAll(/:(\w+)/gu)].map(([, name]) => ({
      name,
      in: "path",
      required: true,
      schema: name === "taskId" || name === "objectiveId" ? workUuid : workId,
    })),
    ...("httpQuery" in route ? route.httpQuery : []),
    ...(route.method !== "get" ? [repositoryActionTokenParameter] : []),
  ];
  const declared = { ...route.success, ...route.failures };
  const responses =
    route.method === "get"
      ? declared
      : describeRepositoryWriteTargetFailures(declared);
  const operation = {
    operationId,
    summary: route.summary,
    description: route.description,
    security: localAccess,
    parameters,
    ...("body" in route && {
      requestBody: {
        required: true,
        description: describeHttpBodyLimit(route.maxBodyBytes),
        content: { "application/json": { schema: route.body } },
      },
    }),
    responses,
  };
  if (route.method !== "get") return { operation };
  return {
    operation,
    head: {
      operationId: formatHeadOperationId(operationId),
      summary: route.headSummary,
      description: workStoredHeadDescription,
      security: localAccess,
      parameters,
      responses: withoutResponseContent(responses),
    },
  };
}

/** 本文受信枠の拒否を、操作固有の503と再試行の条件を保ったまま記述する。 */
function describeExecutionBodyCapacity(
  documentation: HttpDocumentation,
): HttpDocumentation {
  const { operation } = documentation;
  const unavailable = operation.responses["503"];
  const media = unavailable?.content?.["application/json"];
  const schema =
    media && "schema" in media && typeof media.schema === "object"
      ? media.schema
      : apiErrorSchema();
  const error = { const: requestBodyCapacityUnavailable };
  return {
    ...documentation,
    operation: {
      ...operation,
      responses: {
        ...operation.responses,
        "503": {
          ...unavailable,
          description:
            `${unavailable?.description ?? ""} 共有接続で本人の本文受信枠が満杯の場合は、処置前に ${requestBodyCapacityUnavailable} を返して接続を閉じる。この場合は Retry-After を返さない。`.trim(),
          content: {
            ...unavailable?.content,
            "application/json": {
              ...media,
              schema: {
                ...schema,
                oneOf: [
                  closedFields({ error }),
                  { properties: { error: { not: error } } },
                ],
              },
            },
          },
        },
      },
    },
  };
}

/** 受付とOpenAPIで同じクエリ名・入力欄を使う。 @trace ARCH-000012 */
function query(
  name: string,
  required = false,
  schema: object = string,
): HttpQueryParameter {
  return { name, in: "query", required, schema };
}

function describeHttpBodyLimit(maxBodyBytes: number | undefined) {
  return `HTTPの本文受信上限は${maxBodyBytes}バイト。`;
}

/** 同じHTTP状態コードに対応する全理由を公開仕様に残す。 */
function documentOperationFailures(
  failures: Readonly<Record<string, { status: number; description: string }>>,
) {
  const grouped = new Map<number, string[]>();
  for (const { status, description } of Object.values(failures)) {
    const descriptions = grouped.get(status);
    if (descriptions) descriptions.push(description);
    else grouped.set(status, [description]);
  }
  return Object.fromEntries(
    [...grouped].map(([status, descriptions]) => {
      const description = descriptions.join(" ");
      return [
        status,
        status === 401
          ? { ...loginRequiredResponse, description }
          : errorResponse(description),
      ];
    }),
  );
}

/** 共通の公開定義に、HTTPでの引数の位置とHEADの表現を加える。 */
function documentReadLookup(operation: ReadLookupOperation) {
  const operationId =
    "tool" in operation
      ? formatToolOperationId(operation.tool)
      : operation.operationId;
  const content = {
    "application/json": {
      schema: operation.pagedOutput
        ? { oneOf: [operation.output, operation.pagedOutput] }
        : operation.output,
    },
  };
  const headers =
    operation.path === projectContextOperations.read.path
      ? {
          "X-CRDD-Workspace-Access": {
            description:
              "共有配置で、同じ要求のリポジトリ認可から得た作業領域の操作可否。単体配置では返さない。",
            schema: values("read", "write"),
          },
        }
      : undefined;
  const definition = describeGetAndHead({
    operationId,
    summary: operation.summary,
    description: operation.description,
    security: localAccess,
    parameters: [
      ...Object.entries(operation.parameters ?? {}).map(([name, schema]) => ({
        name,
        in: "path",
        required: true,
        schema,
      })),
      ...Object.entries(operation.query ?? {}).map(([name, schema]) =>
        query(name, false, schema),
      ),
    ],
    responses: {
      "200": { ...json, content, ...(headers && { headers }) },
      ...documentOperationFailures(operation.failures),
      ...(operation.path !== aiHistoryOperations.list.path &&
        operation.path !== aiHistoryOperations.read.path && {
          default: readResponses.default,
        }),
    },
  });
  return {
    ...definition,
    head: {
      ...definition.head,
      responses: {
        ...definition.head.responses,
        ...(headers && { "200": { ...headResponses["200"], headers } }),
      },
    },
  };
}

function describeMilestone(
  operation: (typeof milestoneOperations)[keyof typeof milestoneOperations],
): HttpDocumentation {
  return describeGetAndHead({
    operationId:
      "tool" in operation
        ? formatToolOperationId(operation.tool)
        : operation.operationId,
    summary: operation.summary,
    description: operation.description,
    security: localAccess,
    parameters: [
      {
        name: "repositoryId",
        in: "path",
        required: true,
        schema: string,
      },
      ...Object.entries(operation.fields).map(([name, schema]) => ({
        name,
        in: "path",
        required: true,
        schema,
      })),
    ],
    responses: {
      ...readResponses,
      "200": {
        description: "ロードマップの版情報を取得できた。",
        content: {
          "application/json": {
            schema: operation.output,
          },
        },
      },
      ...documentOperationFailures(operation.failures),
    },
  });
}

/** 公開仕様向けに、既存のHTTP操作行を順序を保ったまま投影する。通常の配送では組み立てない。 */
export function describePublicHttpOperations(): readonly CatalogHttpDocumentation[] {
  return [
    describeStandaloneOperation(healthOperation),
    ...Object.values(projectContextOperations).map((route) => ({
      path: route.path,
      method: route.method,
      ...documentReadLookup(route),
    })),
    ...Object.values(artifactOperations).map(describeStandaloneOperation),
    ...Object.values(milestoneOperations).map((route) => ({
      path: route.path,
      method: route.method,
      ...describeMilestone(route),
    })),
    ...executionHttpOperations.map((route) => ({
      path: route.path,
      method: route.method,
      ...("maxBodyBytes" in route && route.maxBodyBytes !== undefined
        ? describeExecutionBodyCapacity(describeExecutionOperation(route))
        : describeExecutionOperation(route)),
    })),
    ...topicMeetingOperations.map((route) => ({
      path: route.path,
      method: route.method,
      ...describeRecordOperation(route),
    })),
    ...Object.values(aiSelectionOperations).map(describeStandaloneOperation),
    ...Object.values(aiHistoryOperations).map((operation) => ({
      path: operation.path,
      method: operation.method,
      ...documentReadLookup(operation),
    })),
    ...workspaceGitWriteOperations.map((route) => ({
      path: route.path,
      method: route.method,
      ...describeWorkspaceGitWrite(route),
    })),
  ];
}
