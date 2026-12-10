/**
 * MCPの要求受付と公式SDKへの操作登録・配送を所有する。
 * @responsibility 一要求の検査・取消・結果の搬送を、現在認可された既存の処理へ接続する。
 * @trace ARCH-000005
 * @trace ARCH-000006
 * @trace ARCH-000012
 * @boundary HTTPと標準入出力が共用するJSON-RPCの処理。通信、OAuthの発行・保存、業務効果は各所有元へ委ねる。
 * @security 認可をcacheせず、要求別Serverを再利用しない。
 */

import { waitForWorkTimer } from "@qual-lab/crdd-execution-model";
import {
  type AuthInfo,
  type CallToolResult,
  fromJsonSchema,
  McpServer,
  PROTOCOL_VERSION_META_KEY,
  ProtocolError,
  type Server,
  type ServerContext,
  type ToolAnnotations,
} from "@modelcontextprotocol/server";
import {
  type AccountAccessPrincipal,
  type FilesystemStoreRoot,
  readCurrentAccess,
} from "@qual-lab/crdd-access-management";
import type { ExecutionActivityObservation } from "@qual-lab/crdd-coordinator";
import {
  type PortfolioProjection,
  readTopicMeetingList,
  type TopicMeetingAccess,
  type TopicMeetingListQuery,
} from "@qual-lab/crdd-document-model";
import { getRepository } from "@qual-lab/crdd-version-control";
import {
  type ExecutionActivitySource,
  readExecutionActivity,
} from "../service/activity.ts";
import {
  prepareWorkAttemptReply,
  type WorkAttemptRuns,
} from "../service/attempt.ts";
import { prepareWorkDefinitionReply } from "../service/definition.ts";
import { prepareWorkDecisionReply } from "../service/decision.ts";
import { readServerTransportConfiguration } from "../service/configuration.ts";
import {
  isWorkAttemptRead,
  type WorkAttemptOperation,
} from "../service/attempt-operation.ts";
import {
  type ResolvedWorkAccess,
  evaluateWorkRequestPermission,
} from "../service/work-access.ts";
import { RESOURCE_ID_SOURCE } from "./parse-json.ts";
import {
  type ProjectContextTarget,
  readSharedProjectPortfolio,
  summarizeProjectPortfolio,
} from "../service/project-context.ts";
import {
  createSharedRecordOperations,
  executeRecordWrite,
  type RecordOperations,
} from "../service/record-access.ts";
import {
  executePublicRepositoryAction,
  type LocalRepositoryFilesTarget,
  projectRepositoryActionResult,
  readLocalDirectWorkspaceFiles,
  readSharedWorkspacePushAction,
  readWorkspaceCommitAction,
  readWorkspaceIndexAction,
} from "../service/repository.ts";
import {
  bindLocalMilestoneRepository,
  type MilestoneRepositoryScope,
  readRepositoryMilestones,
} from "../service/roadmap.ts";
import type { WorkspaceDiffComparison } from "../service/workspace-request.ts";
import {
  createSharedAccessSession,
  GitHostLinkRequired,
  readMcpAccountSubject,
  type SharedAccessSession,
} from "../session/access.ts";
import type { McpTokenVerifier } from "../session/mcp-oauth.ts";
import {
  activityReadOperation,
  currentAccessOperation,
  executionActivityTools,
  lookupExecutionTool,
  MCP_CURRENT_ACCESS_TOOL,
  milestoneTools,
  projectContextOperations,
  projectContextTools,
  readPageDefault,
  readRecordWrite,
  readWorkDecisionCommand,
  readWorkDecisionListQuery,
  type TopicMeetingOperation,
  topicMeetingOperations,
  topicMeetingTools,
  workAttemptOperations,
  workAttemptTools,
  workDecisionOperations,
  workDecisionTools,
  workDefinitionOperations,
  workDefinitionTools,
  workspaceOperations,
  workspaceToolAction,
  workspaceTools,
} from "./catalog.ts";
import {
  projectWorkAttemptOutcome,
  projectWorkDecisionOutcome,
  projectWorkDefinitionOutcome,
} from "./outcome.ts";

/** 現在の同意とその連携参照を観測する。発行側の保存型は公開しない。 */
interface McpGrantAccess {
  hasCurrentToken(token: string, subject: string): boolean;
  readGrantHostReference(
    token: string,
    subject: string,
    host: string,
  ): string | null;
}

/** 通信入口で検査したJSON-RPC要求の外枠。 @trace ARCH-000012 */
export type McpProtocolRequest = Readonly<{
  id: JsonRpcId;
  method: string;
  params: unknown;
}>;

/** CRDDが公開するメソッドとして受付済みの要求。 @trace ARCH-000012 */
export type McpPublicRequest = McpProtocolRequest &
  Readonly<{ method: "server/discover" | "tools/list" | "tools/call" }>;

/** 共通受付を通った要求。Tool引数のスキーマ検査はSDKが行う。 @trace ARCH-000012 */
export type McpAcceptedRequest = Readonly<{ id: JsonRpcId }> &
  (
    | Readonly<{
        method: "server/discover" | "tools/list";
        params: Readonly<Record<string, unknown>>;
      }>
    | Readonly<{
        method: "tools/call";
        params: Readonly<{ name: string; arguments: unknown; _meta: unknown }>;
      }>
  );

/**
 * 要求別SDK Serverを生成する本番接続を定義する。
 * @responsibility 検査済み入力・取消・Owner Promiseの観測を一要求へ閉じる。
 * @trace ARCH-000012
 * @shape createServerだけを持ち、Serverと認可結果を後続要求へ共有しない。
 * @invariant observeは開始済みOwnerのjoin用であり、実行権限を発行しない。
 * @boundary 認証済み構成と公式SDKの要求別Server。
 * @security 資格・保存Rootを公開結果へ含めない。
 * @compatibility HTTPとstdioは同じ要求別Factoryを使う。
 */
export type McpServerFactory = Readonly<{
  createServer(
    request: McpAcceptedRequest,
    signal: AbortSignal,
    observe?: (pending: Promise<McpResponse>, signal: AbortSignal) => void,
    authInfo?: AuthInfo,
  ): Promise<Server>;
}>;

/** 共有HTTPの入場と、SDKが要求ごとに呼ぶ固定の構成を分離する。 */
export type McpOAuthHttpAccess = Readonly<{
  authenticate(
    header: string | undefined,
    signal: AbortSignal,
  ): Promise<AuthInfo>;
  admit(auth: AuthInfo): boolean;
  factory: McpServerFactory;
}>;

/**
 * protocolで使用するJson Rpc Idの値契約を定義する。
 *
 * @responsibility Json Rpc IdのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000012
 * @shape JsonRpcIdが表すProperty、識別子およびRelationを型として固定する。
 * @invariant JsonRpcIdで宣言した値と責務の対応を維持する。
 * @boundary N/A: JsonRpcIdの宣言は外部境界を開かない。
 * @security N/A: JsonRpcIdはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility JsonRpcIdの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type JsonRpcId = string | number;

/** SDK登録で一度受理したTool呼出し。 @trace ARCH-000012 */
export type McpToolCall = Readonly<{
  id: JsonRpcId;
  name: string;
  arguments: unknown;
}>;

/**
 * protocolで使用するMcp Responseの値契約を定義する。
 *
 * @responsibility Mcp ResponseのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000012
 * @shape McpResponseが表すProperty、識別子およびRelationを型として固定する。
 * @invariant McpResponseで宣言した値と責務の対応を維持する。
 * @boundary N/A: McpResponseの宣言は外部境界を開かない。
 * @security N/A: McpResponseはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility McpResponseの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type McpResponse = Readonly<{
  jsonrpc: "2.0";
  id: JsonRpcId | null;
  result?: unknown;
  error?: Readonly<{ code: number; message: string }>;
}>;

/**
 * Request単位認証を行うStreamable HTTPの非秘密構成を定義する。
 *
 * @responsibility Listener Port・許可Origin・明示したTLS終端公開OriginをTransport構成として保持する。
 * @trace ARCH-000012
 * @shape port、任意のallowedOrigins、共有配置時だけのpublicOrigin。
 * @invariant Bearer TokenやCredentialを構成へ保持しない。
 * @boundary MCP自身の起動構成と認証済みHTTP Transportの型境界。
 * @security 秘密値を許可せず、公開Bindを導出しない。配置OwnerがTLS終端の上書きHeaderと内部到達範囲を管理する。
 * @compatibility Consumerは宣言済みPropertyだけを指定する。
 */
export type McpAuthenticatedHttpOptions = Readonly<{
  port: number;
  allowedOrigins?: readonly string[];
  publicOrigin?: string;
}>;

type McpRecordOperationsResolver = (
  repositoryId: string,
  signal: AbortSignal,
) => RecordOperations;

/**
 * 試験で指定リポジトリのTopic／Meeting処理を差し込むための境界。
 *
 * @responsibility 明示したリポジトリIDを、試験から渡した処理へ結び付ける。
 * @trace ARCH-000005
 * @trace ARCH-000013
 * @shape repositoryIdを受け、対象の処理または対象を解決できない場合のnullを返す。
 * @boundary 共有本番はこの差し込み口ではなく、記録の読取り・書込み時にrecordOperationsで現在の対象を解決する。
 * @security この差し込み口で使う対象の許可は呼出し元が設定する。
 */
type TopicMeetingAccessResolver = (
  repositoryId: string,
) => TopicMeetingAccess | null;

export type McpWorkAttempts = Readonly<{
  runs?: WorkAttemptRuns;
  repository:
    | Readonly<{
        kind: "local";
        directory: string;
        filesTarget?: LocalRepositoryFilesTarget | undefined;
      }>
    | Readonly<{
        kind: "shared";
        root: FilesystemStoreRoot;
        session: SharedAccessSession;
      }>;
}>;

/**
 * Toolの専門Owner依存を構成する。
 * @responsibility 起動構成で許可された専門機能だけを要求処理へ渡す。
 * @trace ARCH-000012
 * @shape 専門機能ごとの任意依存。
 * @boundary 起動構成と要求別Server。
 * @security Credentialの存在から内容閲覧権を推定しない。
 * @compatibility 専門Ownerの契約を直接利用する。
 */
export type McpServerDependencies = Readonly<{
  verifiedSubject?: string;
  projectContext?: McpProjectContextDependencies;
  executionActivity?: ExecutionActivityReader;
  accessManagement?: McpAccessManagementContext;
  topicMeeting?:
    | TopicMeetingAccess
    | ((signal: AbortSignal) => RecordOperations);
  topicMeetingRepositoryResolver?: TopicMeetingAccessResolver;
  recordOperations?: McpRecordOperationsResolver;
  workAttempts?: McpWorkAttempts;
}>;

type McpToolDefinition = Readonly<{
  name: string;
  title?: string;
  description: string;
  annotations?: ToolAnnotations;
  inputSchema: object;
  outputSchema?: object;
}>;

type McpToolSchema = ReturnType<typeof fromJsonSchema>;

type McpToolRegistration = Readonly<{
  name: string;
  options: Readonly<
    Pick<McpToolDefinition, "title" | "description" | "annotations"> & {
      inputSchema: McpToolSchema;
      outputSchema?: McpToolSchema;
    }
  >;
}>;

type McpSharedAccess = Readonly<
  Pick<McpGrantAccess, "readGrantHostReference"> & {
    readGitHost: import("../git-host/host.ts").ReadGitHost;
    repositoryScope: import("../service/scope.ts").RepositoryScope;
    read: (
      host: string,
      reference: string,
      binding: { userId: string; accountBindingId: string },
    ) => string | null;
    readCommitIdentity?: (
      host: string,
      reference: string,
      binding: Pick<AccountAccessPrincipal, "userId" | "accountBindingId">,
    ) => import("../git-host/host.ts").GitHostCommitIdentity | null;
    open?: (
      host: string,
      reference: string,
      binding: { userId: string; accountBindingId: string },
    ) => import("../session/access.ts").SharedExecutionClientAccess | null;
  }
>;

/**
 * Project Context Adapterの外部依存を定義する。
 *
 * @responsibility Authority適用後のPortfolio Snapshot取得Portを所有する。
 * @trace ARCH-000005
 * @trace ARCH-000012
 * @shape readPortfolioだけを持つ読取り専用依存を表す。
 * @invariant AdapterはRepository探索やWorkspace Grant判定を再実装しない。
 * @boundary MCP Toolと、許可済みリポジトリのProject Context読取りの境界。
 * @security readPortfolioは呼出し主体へ開示可能なSourceだけを返す。
 * @compatibility PortfolioProjectionの公開契約変更時はAdapterを再評価する。
 */
type McpProjectContextDependencies = Readonly<{
  requireRepository?: boolean;
  readPortfolio: (
    target?: ProjectContextTarget,
    signal?: AbortSignal,
  ) => Promise<PortfolioProjection>;
}>;

/**
 * 認可適用済みの活動読取り依存を定義する。
 *
 * @responsibility MCPがRepository探索と認可を再実装しない読取り境界を固定する。
 * @trace ARCH-000005
 * @trace ARCH-000012
 * @shape 注入Readerの戻り値は未検証の観測、または非開示null。
 * @invariant Reader完了を待ち、nullとunknownを混同しない。
 * @boundary MCP入力とCoordinator活動Ownerの境界。
 * @security 許可集合外のRepositoryを参照しない依存だけを渡す。
 * @compatibility 本番ReaderはCoordinatorの観測型を直接利用する。
 */
type ExecutionActivityInput = Readonly<{
  repositoryId?: string;
  cursor?: string;
  limit?: number;
}>;

type ExecutionActivityReader =
  | Readonly<{
      repository: ExecutionActivitySource;
      signal?: AbortSignal;
    }>
  | Readonly<{
      read(
        query: ExecutionActivityInput & { readonly limit: number },
        signal: AbortSignal,
      ): Promise<unknown>;
    }>;

/**
 * 当該要求だけに結合した管理Context。
 * @responsibility 構成済みRootと検証済み主体を入力値から分離する。
 * @trace ARCH-000013
 * @shape rootとprincipalのみ。
 * @invariant Role・許可結果をcacheしない。
 * @boundary MCP要求closureの内部構成。
 * @security JSON・永続状態・ログへ公開しない。
 * @compatibility 単体stdioには共有のアクセス管理を構成しない。
 */
type McpAccessManagementContext = Readonly<{
  root: FilesystemStoreRoot;
  principal: AccountAccessPrincipal;
  isCurrent(): boolean;
}>;

export const MCP_SERVER_NAME = "crdd-mcp" as const;

export const MCP_SERVER_VERSION = "0.22.0-development" as const;

const callKeys = new Set(["_meta", "name", "arguments"]);

const recordToolOperations = new Map<string, TopicMeetingOperation>(
  topicMeetingOperations.map((operation) => [operation.tool, operation]),
);

const id = { type: "string", pattern: `^${RESOURCE_ID_SOURCE}$` };

const workspaceUnconfirmed = {
  status: "unconfirmed",
  reason: "workspace_unavailable",
} as const;

const executionAndWorkspaceToolDefinitions = [
  ...workAttemptTools(),
  ...milestoneTools.map(({ tool, summary, description, fields }) => ({
    name: tool,
    title: summary,
    description,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["repositoryId", ...Object.keys(fields)],
      properties: { repositoryId: id, ...fields },
    },
  })),
  ...workDecisionTools(),
  ...workDefinitionTools(),
  ...workspaceTools(),
];

const INVALID_TOOL_ARGUMENTS = "Invalid arguments";

const TOOL_EXECUTION_FAILED = "Tool execution failed";

const workToolRegistrations = compileMcpToolRegistrations(
  executionAndWorkspaceToolDefinitions,
);

// 単体・共有で異なる公開形状だけを起動時に用意する。要求ごとの認可は共用しない。
const mcpToolCatalog = {
  work: {
    shared: workToolRegistrations,
    local: workToolRegistrations.map((definition) =>
      definition.name !== workspaceOperations.push.tool
        ? definition
        : {
            ...definition,
            options: {
              ...definition.options,
              ...workspaceOperations.push.localMcp,
            },
          },
    ),
  },
  project: {
    shared: compileMcpToolRegistrations(projectContextTools(true)),
    single: compileMcpToolRegistrations(projectContextTools(false)),
  },
  activity: {
    shared: compileMcpToolRegistrations(executionActivityTools(true)),
    single: compileMcpToolRegistrations(executionActivityTools(false)),
  },
  records: {
    required: compileMcpToolRegistrations(topicMeetingTools("required")),
    implicit: compileMcpToolRegistrations(topicMeetingTools("implicit")),
  },
  currentAccess: compileMcpToolRegistrations([currentAccessOperation.mcp]),
};

/**
 * MCPの入力がオブジェクトであることを確認する。
 * @responsibility 解析済みの入力の形を検査し、所有権の変更やコピーは行わない。
 * @trace ARCH-000012
 * @boundary MCPのJSON入口と、JSON相当の値を渡す同一プロセスの呼び出し。
 */
export function readRequestRecord(
  value: unknown,
): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

/** Tool共通のparamsで、CRDDが扱わないキーだけを拒否する。 @trace ARCH-000012 */
function inspectMcpToolParameters(value: unknown) {
  const params = readRequestRecord(value);
  return params && Object.keys(params).every((key) => callKeys.has(key))
    ? params
    : null;
}

/** SDKの版判定後、CRDD固有の要求外枠だけを確定する。 @trace ARCH-000012 */
export function acceptMcpRequest(
  request: McpPublicRequest,
): McpAcceptedRequest {
  const { id, method } = request;
  if (method === "tools/call") {
    const params = inspectMcpToolParameters(request.params);
    const args = params?.arguments;
    if (typeof params?.name !== "string") {
      throw new ProtocolError(-32602, "Invalid params");
    }
    return {
      id,
      method,
      params: { name: params.name, arguments: args, _meta: params._meta },
    };
  }
  // MCP 2026-07-28は通常要求の _meta に版と clientCapabilities を必須とする。
  const params = readRequestRecord(request.params);
  if (
    !params ||
    !Object.hasOwn(params, "_meta") ||
    Object.keys(params).some(
      (key) =>
        key !== "_meta" && !(method === "tools/list" && key === "cursor"),
    ) ||
    !inspectMcpEnvelope(params._meta)
  )
    throw new ProtocolError(-32602, "Invalid params");
  return { id, method, params };
}

/** バージョンの宣言を取り出す。対応版の判定はSDKが行う。 */
export function readMcpProtocolVersion(params: unknown): string | undefined {
  const revision = readRequestRecord(readRequestRecord(params)?._meta)?.[
    PROTOCOL_VERSION_META_KEY
  ];
  return typeof revision === "string" ? revision : undefined;
}

/** SDKの対応版案内を保ち、版名に見せた任意文字列は反射しない。 */
export function createUnsupportedProtocolVersionResponse(value: unknown) {
  const response = readRequestRecord(value);
  const error = readRequestRecord(response?.error);
  if (error?.code !== -32022) return null;
  const data = readRequestRecord(error.data);
  const isRevision = (revision: unknown): revision is string =>
    typeof revision === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(revision);
  const requested = isRevision(data?.requested) ? data.requested : "unknown";
  const supported = Array.isArray(data?.supported)
    ? data.supported.filter(isRevision)
    : [];
  const id = response?.id;
  return {
    jsonrpc: "2.0",
    id: validJsonRpcId(id) ? id : null,
    error: {
      code: -32022,
      message: `Unsupported protocol version: ${requested}`,
      data: { supported, requested },
    },
  };
}

/**
 * Json Rpc Idが有効か判定する。
 *
 * @responsibility Json Rpc Idの有効条件、拒否条件、判定結果境界を所有する。
 * @trace ARCH-000012
 * @input value: unknown
 * @returns value is JsonRpcIdを返す。
 * @precondition 「value: unknown」がvalidJsonRpcIdの入力契約を満たす。
 * @postcondition validJsonRpcIdの責務を完了した結果だけを返す。
 * @effect N/A: validJsonRpcIdは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: validJsonRpcIdは独自の失敗分岐を所有しない。
 * @invariant validJsonRpcIdは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: validJsonRpcIdはProcess内の同一Subsystemで完結する。
 * @security N/A: validJsonRpcIdはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: validJsonRpcIdは共有非同期状態を持たない同期処理である。
 */
function validJsonRpcId(value: unknown): value is JsonRpcId {
  return (
    (typeof value === "string" && value.length > 0 && value.length <= 128) ||
    (typeof value === "number" && Number.isSafeInteger(value))
  );
}

/**
 * Mcp Envelopeを観測する。
 *
 * @responsibility Mcp Envelopeの観測対象、取得根拠、観測不能結果の境界を所有する。
 * @trace ARCH-000012
 * @input value: unknown
 * @returns inspectMcpEnvelopeの計算結果を返す。
 * @precondition 「value: unknown」がinspectMcpEnvelopeの入力契約を満たす。
 * @postcondition inspectMcpEnvelopeの責務を完了した結果だけを返す。
 * @effect N/A: inspectMcpEnvelopeは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure エンベロープが不正、または既知項目の値が形に合わなければfalseを返す。
 * @invariant inspectMcpEnvelopeは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: inspectMcpEnvelopeはProcess内の同一Subsystemで完結する。
 * @security N/A: inspectMcpEnvelopeはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: inspectMcpEnvelopeは共有非同期状態を持たない同期処理である。
 */
export function inspectMcpEnvelope(
  value: unknown,
  kind: "request" | "cancellation" = "request",
) {
  const envelope = readRequestRecord(value);
  if (!envelope) return false;
  const progressToken = envelope.progressToken;
  return (
    typeof envelope[PROTOCOL_VERSION_META_KEY] === "string" &&
    readRequestRecord(
      envelope["io.modelcontextprotocol/clientCapabilities"],
    ) !== null &&
    (!Object.hasOwn(envelope, "progressToken") ||
      (kind === "request" &&
        (typeof progressToken === "string" ||
          (typeof progressToken === "number" &&
            Number.isFinite(progressToken))))) &&
    (!Object.hasOwn(envelope, "io.modelcontextprotocol/clientInfo") ||
      readRequestRecord(envelope["io.modelcontextprotocol/clientInfo"]) !==
        null)
  );
}

/**
 * protocol Errorを決定する。
 *
 * @responsibility protocol Errorの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000012
 * @input id: JsonRpcId | null、code: number、message: string
 * @returns McpResponseを返す。
 * @precondition 「id: JsonRpcId | null、code: number、message: string」がprotocolErrorの入力契約を満たす。
 * @postcondition protocolErrorの責務を完了した結果だけを返す。
 * @effect N/A: protocolErrorは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: protocolErrorは独自の失敗分岐を所有しない。
 * @invariant protocolErrorは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: protocolErrorはProcess内の同一Subsystemで完結する。
 * @security N/A: protocolErrorはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: protocolErrorは共有非同期状態を持たない同期処理である。
 */
export function protocolError(
  id: JsonRpcId | null,
  code: number,
  message: string,
): McpResponse {
  return Object.freeze({
    jsonrpc: "2.0",
    id,
    error: Object.freeze({ code, message }),
  });
}

/** SDK生成時の失敗を両通信方式で同じ非秘密の応答へ変換する。 @trace ARCH-000012 */
export function mcpSdkFailure(id: JsonRpcId, error: unknown): McpResponse {
  return error instanceof ProtocolError
    ? protocolError(id, error.code, error.message)
    : protocolError(id, -32603, "Internal error");
}

/** 開始したOwnerの処理を待ってから、要求ごとのSDK接続を閉じる。 @trace ARCH-000012 */
export async function finishMcpSdkRequest(
  pending: Promise<McpResponse> | null,
  close: () => Promise<void>,
): Promise<void> {
  if (pending !== null) await Promise.allSettled([pending]);
  await close();
}

/**
 * protocol Completeを決定する。
 *
 * @responsibility protocol Completeの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000012
 * @input id: JsonRpcId、result: Readonly<Record<string, unknown>>
 * @returns protocolCompleteの計算結果を返す。
 * @precondition 「id: JsonRpcId、result: Readonly<Record<string, unknown>>」がprotocolCompleteの入力契約を満たす。
 * @postcondition protocolCompleteの責務を完了した結果だけを返す。
 * @effect N/A: protocolCompleteは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: protocolCompleteは独自の失敗分岐を所有しない。
 * @invariant protocolCompleteは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: protocolCompleteはProcess内の同一Subsystemで完結する。
 * @security N/A: protocolCompleteはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: protocolCompleteは共有非同期状態を持たない同期処理である。
 */
export function protocolComplete(
  id: JsonRpcId,
  result: Readonly<Record<string, unknown>>,
) {
  return Object.freeze({
    jsonrpc: "2.0" as const,
    id,
    result: Object.freeze({
      resultType: "complete",
      ...result,
      _meta: Object.freeze({
        "io.modelcontextprotocol/serverInfo": Object.freeze({
          name: MCP_SERVER_NAME,
          version: MCP_SERVER_VERSION,
        }),
      }),
    }),
  });
}

/**
 * Protocol Requestを観測する。
 *
 * @responsibility Protocol Requestの観測対象、取得根拠、観測不能結果の境界を所有する。
 * @trace ARCH-000012
 * @input value: unknown
 * @returns inspectProtocolRequestの計算結果を返す。
 * @precondition 「value: unknown」がinspectProtocolRequestの入力契約を満たす。
 * @postcondition inspectProtocolRequestの責務を完了した結果だけを返す。
 * @effect N/A: inspectProtocolRequestは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure 必須のparams、相関ID、版、操作名が要求の形に合わなければnullを返す。
 * @invariant inspectProtocolRequestは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: inspectProtocolRequestはProcess内の同一Subsystemで完結する。
 * @security N/A: inspectProtocolRequestはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: inspectProtocolRequestは共有非同期状態を持たない同期処理である。
 */
export function inspectProtocolRequest(
  value: unknown,
): McpProtocolRequest | null {
  const request = readRequestRecord(value);
  return request &&
    Object.hasOwn(request, "params") &&
    validJsonRpcId(request.id) &&
    request.jsonrpc === "2.0" &&
    typeof request.method === "string"
    ? Object.freeze({
        id: request.id,
        method: request.method,
        params: request.params,
      })
    : null;
}

/** CRDDが公開するmethodだけをSDKへの配送対象にする。 */
export function isMcpPublicRequest(
  request: McpProtocolRequest,
): request is McpPublicRequest {
  return (
    request.method === "server/discover" ||
    request.method === "tools/list" ||
    request.method === "tools/call"
  );
}

/**
 * 共有MCPで指定されたリポジトリを、共通のTopic／Meeting処理へ結び付ける。
 *
 * @responsibility SDKで検査された引数からリポジトリIDを分け、対象に結び付く処理へ渡す。
 * @trace ARCH-000005
 * @trace ARCH-000013
 * @input call: SDKで検査されたTool呼出し、signal: 当該要求の取消、対象別の読取りまたは記録操作。
 * @returns 共通Topic／Meeting処理の応答または対象を開示しない失敗。
 * @precondition SDKの公開スキーマに適合し、共有リポジトリを明示している。
 * @postcondition 記録操作は業務入力と取消を確認し、有効な対象に対してだけ実行する。
 * @effect 許可済みApplicationが発行する一操作だけを許容する。
 * @failure 対象を観測または許可できない場合は処理せず、内部の認可情報を公開しない。
 * @invariant Repository Identityを暗黙選択または別RepositoryへFallbackしない。
 * @boundary 共有MCP Toolから対象リポジトリの記録サービスへの接続。
 * @security 拒否結果へRepositoryの存在、Role、WorkspaceまたはBindingを含めない。
 * @concurrency 一Requestで解決したApplicationだけを同じCallに使用する。
 */
async function dispatchRoutedTopicMeetingCall(
  call: McpToolCall,
  resolveTopicMeetingAccess: TopicMeetingAccessResolver | undefined,
  signal: AbortSignal,
  records?: McpRecordOperationsResolver,
): Promise<McpResponse> {
  const { repositoryId, ...localArguments } = call.arguments as Record<
    string,
    unknown
  > & { repositoryId: string };
  const resolveLocal = () => resolveTopicMeetingAccess?.(repositoryId) ?? null;
  return dispatchTopicMeetingCall(
    Object.freeze({
      ...call,
      arguments: Object.freeze(localArguments),
    }),
    resolveLocal,
    signal,
    records?.(repositoryId, signal),
  );
}

/** 単体・共有の正規呼出しを、JSON-RPCの再構築なしで同じTool処理へ渡す。 @trace ARCH-000012 */
async function dispatchTopicMeetingCall(
  params: McpToolCall,
  access: TopicMeetingAccess | (() => TopicMeetingAccess | null),
  signal: AbortSignal,
  records?: RecordOperations,
): Promise<McpResponse> {
  if (signal.aborted)
    return protocolError(params.id, -32800, "Request cancelled");
  const args = params.arguments as Record<string, unknown>;
  const route = recordToolOperations.get(params.name);
  if (!route) return protocolError(params.id, -32601, "Method not found");
  const { kind, operation } = route;
  try {
    if (operation !== "list" && operation !== "get") {
      const action = readRecordWrite(kind, operation, args);
      if (!action) return protocolError(params.id, -32602, "Invalid params");
      if (signal.aborted)
        return protocolError(params.id, -32800, "Request cancelled");
      const resolveLocal = () =>
        typeof access === "function" ? access() : access;
      const result = records
        ? await records.write(action)
        : (() => {
            const application = resolveLocal();
            return !signal.aborted && application
              ? executeRecordWrite(application, action)
              : null;
          })();
      if (signal.aborted)
        return protocolError(params.id, -32800, "Request cancelled");
      if (!result) return protocolError(params.id, -32602, "Invalid params");
      return protocolComplete(params.id, {
        content: Object.freeze([{ type: "text", text: result.reason }]),
        structuredContent: result,
        isError: result.status !== "completed",
      });
    }
    if (operation === "list") {
      // 形・上限は公開スキーマで検査済み。検索・ページ指定の意味は記録サービスが検査する。
      const query = {
        ...(args.query === undefined ? {} : { query: args.query as string }),
        ...(args.states === undefined
          ? {}
          : { states: args.states as readonly string[] }),
        ...(args.owner === undefined ? {} : { owner: args.owner as string }),
        ...(args.relation === undefined
          ? {}
          : { relation: args.relation as string }),
        ...(args.occurredFrom === undefined
          ? {}
          : { occurredFrom: args.occurredFrom as string }),
        ...(args.occurredTo === undefined
          ? {}
          : { occurredTo: args.occurredTo as string }),
        ...(args.pendingOnly === undefined
          ? {}
          : { pendingOnly: args.pendingOnly as boolean }),
        ...(args.sort === undefined
          ? {}
          : {
              sort: args.sort as NonNullable<TopicMeetingListQuery["sort"]>,
            }),
      };
      const listInput = {
        ...(args.cursor === undefined ? {} : { cursor: args.cursor as string }),
        ...(args.limit === undefined ? {} : { limit: args.limit as number }),
        ...(Object.keys(query).length === 0 ? {} : { query }),
      };

      const result = records
        ? await records.list({ kind, ...listInput })
        : readTopicMeetingList(
            { kind, ...listInput },
            () => (typeof access === "function" ? access() : access),
            signal,
          );
      if (signal.aborted || result.status === "cancelled")
        return protocolError(params.id, -32800, "Request cancelled");
      if (result.status !== "complete")
        return protocolError(params.id, -32602, "Invalid params");
      const page = result.page;
      return protocolComplete(params.id, {
        content: Object.freeze([
          { type: "text", text: `${page.records.length}件を取得しました。` },
        ]),
        structuredContent: page,
        isError: false,
      });
    }
    const id = args.id as string;
    if (signal.aborted)
      return protocolError(params.id, -32800, "Request cancelled");
    if (records) {
      const result = await records.get(kind, id);
      if (signal.aborted)
        return protocolError(params.id, -32800, "Request cancelled");
      if (!result) return protocolError(params.id, -32602, "Invalid params");
      return protocolComplete(params.id, {
        content: [{ type: "text", text: result.status }],
        structuredContent: result,
        isError: result.status !== "completed",
      });
    }
    const application = typeof access === "function" ? access() : access;
    if (signal.aborted)
      return protocolError(params.id, -32800, "Request cancelled");
    if (application === null)
      return protocolError(params.id, -32602, "Invalid params");
    const observed = application[kind].getDocumentWithRelations(id);
    const record = observed?.document.record ?? null;
    const relations = observed?.relations ?? Object.freeze([]);
    return protocolComplete(params.id, {
      content: Object.freeze([
        {
          type: "text",
          text: record ? `${id}を取得しました。` : `${id}は見つかりません。`,
        },
      ]),
      structuredContent: Object.freeze({
        status: record ? "completed" : "not_found",
        record,
        markdown: observed?.document.markdown ?? null,
        relations,
      }),
      isError: record === null,
    });
  } catch (error) {
    if (error instanceof GitHostLinkRequired) throw error;
    if (records && signal.aborted)
      return protocolError(params.id, -32800, "Request cancelled");
    return protocolError(params.id, -32603, "Internal error");
  }
}

function completeWorkTool(call: McpToolCall, value: object, isError: boolean) {
  return protocolComplete(call.id, {
    content: [{ type: "text", text: JSON.stringify(value) }],
    structuredContent: value,
    isError,
  });
}

/** 受付・取消は依頼IDではなくTaskとAttemptを引き渡す。 @trace ARCH-000012 */
export async function dispatchWorkAttemptTool(
  call: McpToolCall,
  dependencies: McpWorkAttempts,
  signal: AbortSignal,
  milestoneScope?: MilestoneRepositoryScope,
): Promise<McpResponse> {
  const milestoneRead = milestoneTools.find(({ tool }) => tool === call.name);
  if (milestoneRead) {
    if (signal.aborted)
      return protocolError(call.id, -32800, "Request cancelled");
    const args = call.arguments as {
      repositoryId: string;
      milestoneId?: string;
    };
    const result = await readRepositoryMilestones(
      milestoneScope ??
        (dependencies.repository.kind === "local"
          ? bindLocalMilestoneRepository(dependencies.repository.directory)
          : dependencies.repository),
      args.repositoryId,
      args.milestoneId,
      signal,
    );
    if (signal.aborted)
      return protocolError(call.id, -32800, "Request cancelled");
    return completeWorkTool(
      call,
      result.status === "available" ? result.value : result,
      result.status !== "available",
    );
  }
  const executionTool = lookupExecutionTool(call.name);
  const operation =
    executionTool?.family === "attempt" ? executionTool.key : undefined;
  const definitionTool =
    executionTool?.family === "definition" ? executionTool.key : undefined;
  const decision =
    executionTool?.family === "decision" ? executionTool.key : undefined;
  const decisionRead =
    decision === "listDecisions" || decision === "readDecision"
      ? decision
      : undefined;
  const decisionWrite =
    decision === "listDecisions" || decision === "readDecision"
      ? undefined
      : decision;
  const workspaceTool = workspaceToolAction(call.name);
  const workspaceMutation =
    workspaceTool === "create" ||
    workspaceTool === "delete" ||
    workspaceTool === "merge" ||
    workspaceTool === "update"
      ? workspaceTool
      : null;
  const registrationRead =
    workspaceTool === "get"
      ? "details"
      : workspaceTool === "changes" ||
          workspaceTool === "diff" ||
          workspaceTool === "tree" ||
          workspaceTool === "file"
        ? workspaceTool
        : null;
  const indexOperation =
    workspaceTool === "stage" || workspaceTool === "unstage"
      ? workspaceOperations[workspaceTool].operation
      : null;
  const ignoreOperation =
    workspaceTool === "ignoreList"
      ? "list"
      : workspaceTool === "ignoreCheck"
        ? "check"
        : workspaceTool === "ignoreAdd"
          ? "add"
          : workspaceTool === "ignoreRemove"
            ? "remove"
            : null;
  const commitOperation = workspaceTool === "commit";
  const sharedPush =
    workspaceTool === "push" && dependencies.repository.kind === "shared";
  const pushConfirmation =
    workspaceTool === "push" && dependencies.repository.kind === "local";
  const gitOperation = commitOperation || sharedPush || indexOperation !== null;
  if (
    !operation &&
    !workspaceMutation &&
    !registrationRead &&
    !ignoreOperation &&
    !gitOperation &&
    !pushConfirmation &&
    !definitionTool &&
    !decisionRead &&
    !decisionWrite &&
    workspaceTool !== "list"
  )
    return protocolError(call.id, -32601, "Method not found");
  if (signal.aborted)
    return protocolError(call.id, -32800, "Request cancelled");
  const toolArguments = call.arguments as Record<string, unknown>;
  const {
    repositoryId,
    objectiveId,
    taskId,
    attemptId,
    workspaceId,
    limit,
    cursor,
    milestoneId,
    baseBranch,
    baseCommit,
    sourceCommit,
    acceptUncommittedChangesExcluded,
    name,
    path,
    comparison,
    directory,
    ignored = false,
  } = toolArguments as {
    repositoryId: string;
    objectiveId: string;
    taskId: string;
    attemptId: string;
    workspaceId: string;
    limit?: number;
    cursor?: string;
    milestoneId?: string;
    baseBranch?: string;
    baseCommit?: string;
    sourceCommit: string;
    acceptUncommittedChangesExcluded?: boolean;
    name?: string;
    path: string;
    comparison: WorkspaceDiffComparison;
    directory?: string;
    ignored?: boolean;
  };
  const command: WorkAttemptOperation | undefined = !operation
    ? undefined
    : operation === "progress" ||
        operation === "pauseObjective" ||
        operation === "endObjective" ||
        operation === "resumeObjective"
      ? { kind: operation, objectiveId }
      : operation === "startObjective"
        ? {
            kind: "admit",
            input: { kind: "objective", objectiveId, workspaceId },
          }
        : operation === "start"
          ? { kind: "admit", input: { kind: "task", taskId, workspaceId } }
          : operation === "latest"
            ? { kind: "latest", taskId }
            : { kind: operation, taskId, attemptId };
  const { runs, repository } = dependencies;
  const read =
    decisionWrite ||
    pushConfirmation ||
    ignoreOperation === "add" ||
    ignoreOperation === "remove"
      ? false
      : definitionTool
        ? workDefinitionOperations[definitionTool].method === "get"
        : !workspaceMutation &&
          !gitOperation &&
          (!command || isWorkAttemptRead(command.kind));
  const activeReference =
    operation === "cancel" && runs
      ? runs.capture(repositoryId, { taskId, attemptId })
      : null;
  const unavailable = { status: "blocked", reason: "not_authorized" } as const;
  try {
    const local =
      repository.kind === "local"
        ? getRepository(repository.directory, "placement")
        : null;
    if (
      (registrationRead === "file" || registrationRead === "tree") &&
      workspaceId === "direct" &&
      repository.kind === "local" &&
      repository.filesTarget &&
      local?.status === "completed"
    ) {
      try {
        const result =
          registrationRead === "file"
            ? await readLocalDirectWorkspaceFiles(
                local.capability,
                repository.filesTarget,
                repositoryId,
                { kind: "file", path },
                signal,
              )
            : await readLocalDirectWorkspaceFiles(
                local.capability,
                repository.filesTarget,
                repositoryId,
                { kind: "tree", directory: directory ?? "", cursor, ignored },
                signal,
              );
        if (signal.aborted)
          return protocolError(call.id, -32800, "Request cancelled");
        if (!result) return completeWorkTool(call, { status: "missing" }, true);
        if (!("status" in result)) return completeWorkTool(call, result, false);
        return result.status === "available"
          ? completeWorkTool(call, result.value, false)
          : completeWorkTool(call, result, true);
      } catch {
        if (signal.aborted)
          return protocolError(call.id, -32800, "Request cancelled");
        return completeWorkTool(
          call,
          { status: "blocked", reason: "workspace_unavailable" },
          true,
        );
      }
    }
    const scope =
      repository.kind === "shared"
        ? repository
        : local?.status === "completed" &&
            local.placement.directory === repository.directory
          ? ({ kind: "local", repository: local.capability } as const)
          : null;
    let access: ResolvedWorkAccess | null;
    try {
      const observed = scope
        ? await evaluateWorkRequestPermission(
            scope,
            repositoryId,
            !read,
            signal,
            sharedPush ? "push" : commitOperation ? "commit" : undefined,
            () => dependencies.runs?.isListenerCurrent?.() ?? true,
          )
        : ({
            status: local?.status === "completed" ? "denied" : "unavailable",
          } as const);
      if (signal.aborted)
        return protocolError(call.id, -32800, "Request cancelled");
      if (observed.status === "unavailable")
        return completeWorkTool(
          call,
          workspaceMutation ||
            registrationRead ||
            gitOperation ||
            ignoreOperation
            ? workspaceUnconfirmed
            : { status: "unconfirmed" },
          true,
        );
      access = observed.status === "ready" ? observed.access : null;
    } catch (error) {
      if (error instanceof GitHostLinkRequired) throw error;
      if (
        (!workspaceMutation &&
          !registrationRead &&
          !gitOperation &&
          !ignoreOperation) ||
        signal.aborted
      )
        throw error;
      return completeWorkTool(call, workspaceUnconfirmed, true);
    }
    if (signal.aborted)
      return protocolError(call.id, -32800, "Request cancelled");
    if (ignoreOperation) {
      if (
        !access ||
        !(read ? access.authorizeWorkRead() : access.authorizeWorkWrite())
      )
        return completeWorkTool(call, unavailable, true);
      const { executeRegisteredWorkspaceIgnore } = await import(
        "../service/workspace.ts"
      );
      if (signal.aborted)
        return protocolError(call.id, -32800, "Request cancelled");
      const request =
        ignoreOperation === "list"
          ? ({ kind: "list" } as const)
          : ignoreOperation === "check"
            ? ({ kind: "check", path } as const)
            : ({
                kind: ignoreOperation,
                pattern: toolArguments.pattern as string,
              } as const);
      const result = executeRegisteredWorkspaceIgnore(
        access,
        workspaceId,
        request,
      );
      return completeWorkTool(
        call,
        result,
        result.status !== "available" && result.status !== "completed",
      );
    }
    if (pushConfirmation) {
      if (!access?.authorizeWorkWrite())
        return completeWorkTool(call, unavailable, true);
      const { readRegisteredWorkspace, canPublishWorkspaceRegistrationResult } =
        await import("../service/workspace.ts");
      if (signal.aborted)
        return protocolError(call.id, -32800, "Request cancelled");
      const result = readRegisteredWorkspace(
        access,
        repositoryId,
        workspaceId,
        { kind: "status" },
      );
      if (
        !access.authorizeWorkWrite() ||
        !canPublishWorkspaceRegistrationResult(access, "read", result)
      )
        return completeWorkTool(call, workspaceUnconfirmed, true);
      if (result.status !== "available")
        return completeWorkTool(call, result, true);
      if (!("kind" in result.value) || result.value.kind !== "status")
        return completeWorkTool(call, workspaceUnconfirmed, true);
      const { publicationTarget } = result.value.worktree;
      if (
        publicationTarget.status !== "available" ||
        publicationTarget.destinationIdentity === null ||
        publicationTarget.destination === "." ||
        (workspaceId !== "direct" &&
          publicationTarget.localBranch !== publicationTarget.branch)
      )
        return completeWorkTool(
          call,
          { status: "blocked", reason: "publication_target_unavailable" },
          true,
        );
      if (publicationTarget.revisionIdentity !== toolArguments.revisionIdentity)
        return completeWorkTool(
          call,
          { status: "blocked", reason: "publication_revision_changed" },
          true,
        );
      return completeWorkTool(
        call,
        {
          status: "blocked",
          reason: "publication_human_confirmation_required",
          repositoryId,
          workspaceId,
          destination: publicationTarget.destination,
          branch: publicationTarget.branch,
          revisionIdentity: publicationTarget.revisionIdentity,
        },
        true,
      );
    }
    if (gitOperation) {
      if (!access?.authorizeWorkWrite())
        return completeWorkTool(call, unavailable, true);
      const request = indexOperation
        ? readWorkspaceIndexAction(indexOperation, workspaceId, path)
        : sharedPush
          ? readSharedWorkspacePushAction(
              workspaceId,
              toolArguments.revisionIdentity,
            )
          : readWorkspaceCommitAction(workspaceId, toolArguments.message);
      if (!request)
        return protocolComplete(call.id, {
          content: [{ type: "text", text: "Invalid arguments" }],
          isError: true,
        });
      const unconfirmed = {
        status: "unknown",
        reason: "repository_action_outcome_unconfirmed",
      };
      const target = getRepository(access.root.directory);
      if (target.status !== "completed")
        return completeWorkTool(call, unconfirmed, true);
      try {
        const result = projectRepositoryActionResult(
          request,
          await executePublicRepositoryAction(
            target.capability,
            request,
            () => !signal.aborted && access.authorizeWorkWrite(),
            access.principalId,
            access.publication,
            access.commitIdentity,
          ),
        );
        if (signal.aborted)
          return protocolError(call.id, -32800, "Request cancelled");
        return access.authorizeWorkWrite()
          ? completeWorkTool(call, result, result.status !== "completed")
          : completeWorkTool(call, unconfirmed, true);
      } catch {
        return completeWorkTool(call, unconfirmed, true);
      }
    }
    if (decisionRead || decisionWrite) {
      if (!scope || !access) return completeWorkTool(call, unavailable, true);
      const authorize = decisionWrite
        ? access.authorizeWorkWrite
        : access.authorizeWorkRead;
      if (!authorize()) return completeWorkTool(call, unavailable, true);
      const {
        repositoryId: _repositoryId,
        decisionId,
        ...input
      } = toolArguments;
      const operation = decisionWrite
        ? readWorkDecisionCommand(
            decisionWrite,
            typeof decisionId === "string" ? decisionId : undefined,
            input,
          )
        : decisionRead === "listDecisions"
          ? (() => {
              const query = readWorkDecisionListQuery(toolArguments);
              return query ? ({ kind: "list", query } as const) : null;
            })()
          : typeof decisionId === "string"
            ? ({ kind: "read", id: decisionId } as const)
            : null;
      if (!operation)
        return completeWorkTool(
          call,
          { status: "blocked", reason: "invalid_input" },
          true,
        );
      const publish = await prepareWorkDecisionReply(
        scope,
        runs,
        repositoryId,
        access,
        operation,
      );
      if (signal.aborted)
        return protocolError(call.id, -32800, "Request cancelled");
      if (!authorize())
        return completeWorkTool(
          call,
          decisionWrite ? { status: "unconfirmed" } : unavailable,
          true,
        );
      const outcome = projectWorkDecisionOutcome(publish(), !read);
      return completeWorkTool(call, outcome.value, outcome.kind === "failure");
    }
    if (registrationRead) {
      if (!access?.authorizeWorkRead())
        return completeWorkTool(call, unavailable, true);
      const { readRegisteredWorkspace, canPublishWorkspaceRegistrationResult } =
        await import("../service/workspace.ts");
      if (signal.aborted)
        return protocolError(call.id, -32800, "Request cancelled");
      const result = readRegisteredWorkspace(
        access,
        repositoryId,
        workspaceId,
        registrationRead === "diff"
          ? { kind: "diff", path, comparison }
          : registrationRead === "tree"
            ? { kind: "tree", directory: directory ?? "", cursor, ignored }
            : registrationRead === "file"
              ? { kind: "file", path }
              : { kind: registrationRead },
      );
      if (signal.aborted)
        return protocolError(call.id, -32800, "Request cancelled");
      if (!canPublishWorkspaceRegistrationResult(access, "read", result))
        return completeWorkTool(call, workspaceUnconfirmed, true);
      return completeWorkTool(
        call,
        result.status === "available" ? result.value : result,
        result.status !== "available",
      );
    }
    if (workspaceMutation) {
      if (!access?.authorizeWorkWrite())
        return completeWorkTool(call, unavailable, true);
      const {
        executeWorkspaceRegistrationMutation,
        canPublishWorkspaceRegistrationResult,
      } = await import("../service/workspace.ts");
      if (signal.aborted)
        return protocolError(call.id, -32800, "Request cancelled");
      const result =
        workspaceMutation === "merge"
          ? executeWorkspaceRegistrationMutation(access, workspaceId, {
              kind: "merge",
              sourceCommit,
            })
          : executeWorkspaceRegistrationMutation(access, workspaceId, {
              kind: workspaceMutation,
              fields:
                workspaceMutation === "create"
                  ? {
                      name,
                      baseBranch,
                      baseCommit,
                      ...(acceptUncommittedChangesExcluded !== undefined && {
                        acceptUncommittedChangesExcluded,
                      }),
                    }
                  : workspaceMutation === "update"
                    ? { name }
                    : {},
            });
      if (signal.aborted)
        return protocolError(call.id, -32800, "Request cancelled");
      if (!canPublishWorkspaceRegistrationResult(access, "write", result))
        return completeWorkTool(call, workspaceUnconfirmed, true);
      if (result.status === "blocked" && result.reason === "not_authorized")
        return completeWorkTool(call, unavailable, true);
      return completeWorkTool(
        call,
        result,
        result.status === "blocked" || result.status === "unconfirmed",
      );
    }
    if (command) {
      if (!access || !scope) return completeWorkTool(call, unavailable, true);
      const publish = await prepareWorkAttemptReply(
        scope,
        runs,
        repositoryId,
        access,
        command,
        signal,
        activeReference,
      );
      const result = publish();
      if (result.kind === "cancelled")
        return protocolError(call.id, -32800, "Request cancelled");
      if (result.kind === "withheld")
        return completeWorkTool(call, { status: "unconfirmed" }, true);
      const context =
        operation === "endObjective" ||
        operation === "startObjective" ||
        operation === "progress" ||
        operation === "pauseObjective" ||
        operation === "resumeObjective"
          ? "objective"
          : operation === "cancel"
            ? "cancel"
            : "task";
      const outcome = projectWorkAttemptOutcome(result.value, context);
      return completeWorkTool(
        call,
        outcome.value,
        outcome.kind === "failure" && outcome.toolError,
      );
    }
    if (!access) return completeWorkTool(call, unavailable, true);
    const authorize = read
      ? access.authorizeWorkRead
      : access.authorizeWorkWrite;
    const list =
      definitionTool === undefined ||
      definitionTool === "listTasks" ||
      definitionTool === "listObjectives";
    if (!list && !authorize()) return completeWorkTool(call, unavailable, true);
    let definitionOperation: Parameters<typeof prepareWorkDefinitionReply>[1];
    if (
      definitionTool === "createObjective" ||
      definitionTool === "createTask"
    ) {
      const { repositoryId: _repository, ...input } = toolArguments;
      definitionOperation = {
        kind: "create",
        definition: {
          ...input,
          kind: definitionTool === "createTask" ? "task" : "objective",
        },
      };
    } else if (
      definitionTool === "updateObjective" ||
      definitionTool === "updateTask"
    ) {
      definitionOperation = {
        kind: "update",
        resource: definitionTool === "updateTask" ? "task" : "objective",
        id: definitionTool === "updateTask" ? taskId : objectiveId,
        definition: {
          ...(Object.hasOwn(toolArguments, "title") && {
            title: toolArguments.title,
          }),
          ...(Object.hasOwn(toolArguments, "definition") && {
            definition: toolArguments.definition,
          }),
        },
      };
    } else if (
      definitionTool === "deleteObjective" ||
      definitionTool === "deleteTask"
    ) {
      definitionOperation =
        definitionTool === "deleteTask"
          ? { kind: "delete", resource: "task", id: taskId }
          : { kind: "delete", resource: "objective", id: objectiveId };
    } else if (
      definitionTool === "getObjective" ||
      definitionTool === "getTask"
    ) {
      definitionOperation =
        definitionTool === "getTask"
          ? { kind: "read", resource: "task", id: taskId }
          : { kind: "read", resource: "objective", id: objectiveId };
    } else {
      definitionOperation = {
        kind:
          definitionTool === "listTasks"
            ? "listTasks"
            : definitionTool === "listObjectives"
              ? "list"
              : "listWorkspaces",
        limit: limit ?? 20,
        ...(cursor !== undefined && { cursor }),
        ...(milestoneId !== undefined && { milestoneId }),
      };
    }
    const publish = await prepareWorkDefinitionReply(
      access,
      definitionOperation,
      repositoryId,
      runs,
    );
    if (signal.aborted)
      return protocolError(call.id, -32800, "Request cancelled");
    if (!authorize())
      return completeWorkTool(call, { status: "unconfirmed" }, true);
    const outcome = projectWorkDefinitionOutcome(publish());
    return completeWorkTool(call, outcome.value, outcome.kind === "failure");
  } catch (error) {
    if (error instanceof GitHostLinkRequired) throw error;
    return protocolError(
      call.id,
      signal.aborted ? -32800 : -32603,
      signal.aborted ? "Request cancelled" : "Work attempt unavailable",
    );
  }
}

/** 構成済みの操作だけを案内し、リポジトリや利用者の情報は参照しない。 @trace ARCH-000012 */
function mcpConnectionInstructions(
  mode: McpWorkAttempts["repository"]["kind"] | undefined,
): string {
  const introduction =
    "最初にツール一覧を取得し、依頼された操作と現在の権限を確かめてください。この案内は実行の許可を与えません。";
  if (!mode) return introduction;
  const attempt = workAttemptOperations;
  const work = workDefinitionOperations;
  const workspace = workspaceOperations;
  const decision = workDecisionOperations;
  return [
    introduction,
    mode === "shared"
      ? "共有では対象の repositoryId を明示し、Gitホスト連携が必要と返った場合は本人に再連携を案内してください。"
      : "単体ではサーバーを起動したリポジトリだけを扱います。作業系のツールにはその repositoryId を指定してください。",
    `作業: ${work.listObjectives.tool}／${work.listTasks.tool} で既存の作業を確認し、必要なら ${work.createObjective.tool}／${work.createTask.tool} で登録します。実行先は ${workspace.list.tool} から選び、通常の作業ツリーは direct を指定します。`,
    `Taskを作成した応答がなければ、自動で再送せず、${work.listTasks.tool} で登録を確認してください。登録済みなら元のTaskを使い、未登録と確認できた場合だけ作り直してください。`,
    `試行: 単発Taskは ${attempt.start.tool}、Objectiveの調停は ${attempt.startObjective.tool} で受け付けます。受付は完了ではありません。単発は試行IDを使う ${attempt.read.tool}、Objectiveは ${attempt.progress.tool} で確認します。応答が不明で試行IDがなければ同じTaskを ${attempt.latest.tool} で照会できますが、最新結果だけで今回の受付を断定したり自動で再送したりしないでください。`,
    `独立レビュー: 是正できる指摘は試行内で是正・再レビューします。継続判断で止まったら ${decision.readDecision.tool} で既存の判断を読みます。判断IDが不明なら ${decision.listDecisions.tool} をTaskで絞り、試行と判断の状態を照合します。本人の回答は ${decision.answerDecision.tool} に渡してから ${decision.applyDecision.tool} で適用します。回答だけでは再開しません。`,
    `Git: ${workspace.changes.tool}／${workspace.diff.tool} で変更を確認します。依頼に含まれるパスだけを ${workspace.stage.tool} でステージし、${workspace.commit.tool} はステージ済みの内容だけをコミットします。${workspace.merge.tool} は指定コミットを取り込み、競合時は作業ツリーに残して止まります。競合の解消には通常の単発Taskを使い、解消後にステージとコミットでマージを完了します。`,
    mode === "shared"
      ? `送信: ${workspace.push.tool} は、現在の本人の資格で登録済みの送信先へ送ります。試行の完了やマージだけを根拠に送信しないでください。`
      : `送信: ${workspace.push.tool} は送信対象の確認を案内するだけです。送信はWorkbenchで本人が行います。`,
  ].join("\n");
}

/**
 * 専門Ownerを公式SDKへ接続する要求別Factoryを作る。
 * @responsibility Protocolのmethod受付をSDKへ委譲し、Toolの固定構成だけを結合する。
 * @trace ARCH-000012
 * @input 各専門Ownerの依存。
 * @returns 要求ごとにSDK Serverを生成するFactory。
 * @precondition 依存は現在認可を評価するOwnerへ接続されている。
 * @postcondition 入力不正ではOwnerを呼ばず、開始済みPromiseを観測先へ渡す。
 * @effect 選択ToolのOwnerだけが既存契約に従いEffectを発行する。
 * @failure 閉入力・未構成Tool・構成故障・Owner故障をProtocol errorへ分離する。
 * @invariant 一覧とCallの名前は同じ定義集合から得る。永続Registryを作らない。
 * @boundary 現在認証の構成と公式SDK登録。
 * @security SDKのSchema検査を通った入力だけをOwnerへ渡し、未知field拒否を維持する。
 * @concurrency HTTPとstdio内部接続の一要求ごとに新規生成する。
 */
export function createMcpServerFactory(
  dependencies: McpServerDependencies,
): McpServerFactory {
  const {
    projectContext,
    accessManagement,
    executionActivity,
    topicMeeting,
    topicMeetingRepositoryResolver,
    recordOperations,
    workAttempts,
    verifiedSubject,
  } = dependencies;
  const milestoneRepository =
    workAttempts?.repository.kind === "local"
      ? bindLocalMilestoneRepository(workAttempts.repository.directory)
      : workAttempts?.repository;
  const instructions = mcpConnectionInstructions(workAttempts?.repository.kind);
  return {
    async createServer(request, signal, observe) {
      const isDiscovery = request.method === "server/discover";
      const isList = request.method === "tools/list";
      if (signal.aborted) throw new ProtocolError(-32800, "Request cancelled");
      const toolName =
        request.method === "tools/call" ? request.params.name : null;
      const server = new McpServer(
        { name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION },
        {
          instructions,
          capabilities: { tools: { listChanged: false } },
          cacheHints: {
            "server/discover": { ttlMs: 0, cacheScope: "private" },
            "tools/list": { ttlMs: 0, cacheScope: "private" },
          },
        },
      );
      if (isDiscovery) return server.server;
      const bindings: {
        definitions: readonly McpToolRegistration[];
        invoke: (
          call: McpToolCall,
          signal: AbortSignal,
        ) => Promise<McpResponse>;
      }[] = [];
      if (workAttempts)
        bindings.push({
          definitions: mcpToolCatalog.work[workAttempts.repository.kind],
          invoke: (call, current) =>
            dispatchWorkAttemptTool(
              call,
              workAttempts,
              current,
              milestoneRepository,
            ),
        });
      if (projectContext)
        bindings.push({
          definitions:
            mcpToolCatalog.project[
              projectContext.requireRepository ? "shared" : "single"
            ],
          invoke: (call, current) =>
            dispatchProjectTool(call, projectContext, current),
        });
      if (
        accessManagement &&
        (isList || toolName === MCP_CURRENT_ACCESS_TOOL)
      ) {
        if (isList) {
          try {
            const actor = readCurrentAccess(
              accessManagement.root,
              accessManagement.principal,
            );
            if (actor.status !== "completed" || !accessManagement.isCurrent())
              throw Error("access_management_unavailable");
          } catch {
            throw new ProtocolError(-32603, "Access management unavailable");
          }
        }
        bindings.push({
          definitions: mcpToolCatalog.currentAccess,
          invoke: (call, current) =>
            dispatchCurrentAccessTool(call, accessManagement, current),
        });
      }
      if (executionActivity)
        bindings.push({
          definitions:
            mcpToolCatalog.activity[
              "repository" in executionActivity &&
              executionActivity.repository.scope === "shared"
                ? "shared"
                : "single"
            ],
          invoke: (call, current) =>
            dispatchActivityTool(call, executionActivity, current),
        });
      if (recordOperations || topicMeetingRepositoryResolver || topicMeeting)
        bindings.push({
          definitions:
            mcpToolCatalog.records[
              recordOperations || topicMeetingRepositoryResolver
                ? "required"
                : "implicit"
            ],
          invoke: (call, current) =>
            recordOperations || topicMeetingRepositoryResolver
              ? dispatchRoutedTopicMeetingCall(
                  call,
                  topicMeetingRepositoryResolver,
                  current,
                  recordOperations,
                )
              : dispatchTopicMeetingCall(
                  call,
                  typeof topicMeeting === "function"
                    ? () => null
                    : (topicMeeting as TopicMeetingAccess),
                  current,
                  typeof topicMeeting === "function"
                    ? topicMeeting(current)
                    : undefined,
                ),
        });
      const isCall = request.method === "tools/call";
      let registered = false;
      for (const { definitions, invoke } of bindings) {
        for (const definition of definitions) {
          if (isCall && definition.name !== toolName) continue;
          registered = true;
          server.registerTool<McpToolSchema, McpToolSchema>(
            definition.name,
            definition.options,
            (args: unknown, context: ServerContext) => {
              const combined = AbortSignal.any([signal, context.mcpReq.signal]);
              const pending = Promise.resolve().then(() => {
                if (combined.aborted)
                  return protocolError(request.id, -32800, "Request cancelled");
                if (
                  verifiedSubject !== undefined &&
                  context.http?.authInfo?.extra?.subject !== verifiedSubject
                )
                  return protocolError(
                    request.id,
                    -32603,
                    "Authentication unavailable",
                  );
                return invoke(
                  { id: request.id, name: definition.name, arguments: args },
                  combined,
                );
              });
              observe?.(pending, context.mcpReq.signal);
              return pending.then(
                (result) =>
                  result.result
                    ? (result.result as CallToolResult)
                    : mcpToolFailure(result.error?.code),
                (error) => {
                  if (combined.aborted) return mcpToolFailure(-32800);
                  if (!(error instanceof GitHostLinkRequired))
                    return mcpToolFailure();
                  const failure = { status: "blocked", reason: error.reason };
                  return {
                    isError: true,
                    content: [{ type: "text", text: JSON.stringify(failure) }],
                    structuredContent: failure,
                  } satisfies CallToolResult;
                },
              );
            },
          );
        }
      }
      // 固定SDKは未登録名を反射するため、公開可能な定義がないときだけ
      // 固定応答を使う。存在確認のためだけに別の走査はしない。
      if (isCall && !registered)
        throw new ProtocolError(-32602, "Tool unavailable");
      if (
        request.method === "tools/call" &&
        typeof request.params.arguments === "object" &&
        request.params.arguments !== null &&
        Object.hasOwn(request.params.arguments, "__proto__")
      )
        throw new ProtocolError(-32602, "Invalid params");
      return server.server;
    },
  };
}

/** 固定の公開スキーマをSDKに一度だけ登録できる形にする。 */
function compileMcpInputSchema(
  definition: McpToolDefinition["inputSchema"],
): McpToolSchema {
  const standard = fromJsonSchema(
    definition as Parameters<typeof fromJsonSchema>[0],
  )["~standard"];
  return {
    "~standard": {
      ...standard,
      async validate(input: unknown) {
        let checked: Awaited<ReturnType<typeof standard.validate>>;
        try {
          checked = await standard.validate(input);
        } catch {
          throw new Error(TOOL_EXECUTION_FAILED);
        }
        // 固定SDKは検査詳細をTool応答へ転載する。公開スキーマと検査結果は
        // 変えず、失敗だけをSDKの同じToolエラー経路へ固定文言で渡す。
        if (checked.issues?.length) throw new Error(INVALID_TOOL_ARGUMENTS);
        return checked;
      },
    },
  };
}

function mcpToolFailure(code?: number): CallToolResult {
  const text =
    code === -32800
      ? "Request cancelled"
      : code === -32602
        ? INVALID_TOOL_ARGUMENTS
        : code === -32601
          ? "Tool unavailable"
          : TOOL_EXECUTION_FAILED;
  return { isError: true, content: [{ type: "text", text }] };
}

function readMcpPrincipal(
  subject: string,
  expiresAt: number,
): AccountAccessPrincipal | null {
  const binding = readMcpAccountSubject(subject);
  return binding && Number.isSafeInteger(expiresAt) && expiresAt > Date.now()
    ? Object.freeze({ kind: "account", ...binding, expiresAt })
    : null;
}

function readSdkMcpPrincipal(auth: AuthInfo | undefined) {
  const subject = auth?.extra?.subject;
  if (typeof subject !== "string" || typeof auth?.expiresAt !== "number")
    return null;
  const principal = readMcpPrincipal(subject, auth.expiresAt * 1_000);
  return principal && { token: auth.token, subject, principal };
}

function configureMcpAccount(
  root: FilesystemStoreRoot,
  verify: McpTokenVerifier,
  token: string,
  subject: string,
  principal: AccountAccessPrincipal,
  isCurrent: () => boolean,
  hostAccess?: McpSharedAccess,
  workAttemptRuns?: WorkAttemptRuns,
) {
  const observeClient: NonNullable<
    SharedAccessSession["observeClient"]
  > = async (currentSignal) => {
    const current = await verify(token, currentSignal);
    return current.status === "completed"
      ? current.subject === subject && current.expiresAt > Date.now()
        ? "current"
        : "revoked"
      : current.status === "rejected"
        ? "revoked"
        : "unavailable";
  };
  return createSharedMcpSource(
    root,
    principal,
    isCurrent,
    createSharedAccessSession({
      principal,
      isCurrent,
      readGitHost: (host) => hostAccess?.readGitHost(host),
      repositoryScope: hostAccess?.repositoryScope ?? (() => false),
      readReference: (host) =>
        hostAccess?.readGrantHostReference(token, subject, host),
      readToken: (host, reference) =>
        hostAccess?.read(host, reference, principal) ?? null,
      readCommitIdentity: (host, reference) =>
        hostAccess?.readCommitIdentity?.(host, reference, principal) ?? null,
      observeClient,
      ...(hostAccess?.open && {
        open: (host, reference) =>
          hostAccess.open?.(host, reference, principal) ?? null,
      }),
    }),
    subject,
    workAttemptRuns,
  );
}

/** 認証済みのSDK要求からのみ、共有MCPの要求別構成を作る。 @trace ARCH-000012 */
export function createOAuthMcpAccess(
  root: FilesystemStoreRoot,
  verify: McpTokenVerifier,
  hasCurrentToken: McpGrantAccess["hasCurrentToken"],
  hostAccess?: McpSharedAccess,
  workAttemptRuns?: WorkAttemptRuns,
) {
  const factory: McpServerFactory = {
    async createServer(request, signal, observe, authInfo) {
      if (signal.aborted) throw new ProtocolError(-32800, "Request cancelled");
      const current = readSdkMcpPrincipal(authInfo);
      if (!current)
        throw new ProtocolError(-32603, "Authentication unavailable");
      const isCurrent = () =>
        current.principal.expiresAt > Date.now() &&
        hasCurrentToken(current.token, current.subject);
      if (!isCurrent())
        throw new ProtocolError(-32603, "Authentication unavailable");
      return configureMcpAccount(
        root,
        verify,
        current.token,
        current.subject,
        current.principal,
        isCurrent,
        hostAccess,
        workAttemptRuns,
      ).createServer(request, signal, observe);
    },
  };
  return {
    admit(auth: AuthInfo) {
      const current = readSdkMcpPrincipal(auth);
      return (
        current !== null &&
        readCurrentAccess(root, current.principal).status === "completed"
      );
    },
    factory,
  };
}

/** 検証済みOAuth主体で共有MCPの操作を構成する。 @trace ARCH-000012 */
function createSharedMcpSource(
  root: FilesystemStoreRoot,
  principal: AccountAccessPrincipal,
  isCurrent: () => boolean,
  hosted: SharedAccessSession,
  verifiedSubject?: string,
  workAttemptRuns?: WorkAttemptRuns,
): McpServerFactory {
  return {
    async createServer(request, signal, observe) {
      return createMcpServerFactory({
        ...(verifiedSubject && { verifiedSubject }),
        workAttempts: {
          ...(workAttemptRuns && { runs: workAttemptRuns }),
          repository: { kind: "shared", root, session: hosted },
        },
        accessManagement: { root, principal, isCurrent },
        recordOperations: (repositoryId, current) =>
          createSharedRecordOperations(root, hosted, repositoryId, current),
        executionActivity: {
          repository: { scope: "shared", credentials: { root, hosted } },
          signal,
        },
        /**
         * 現在許可対象の操作と同ProjectのRelation集合を構成する。
         * @responsibility 未許可対象・異Project探索・部分集合への後退を防ぐ。
         * @trace ARCH-000006
         * @trace ARCH-000013
         * @input 完全Schema検査後の明示Repository ID。
         * @returns 指定対象のDomain操作、非許可時はnull。
         * @precondition 通常認証済みで、入力検査と開始前取消確認が完了している。
         * @postcondition 同Project全対象を検証し、書込み先は指定Repositoryだけに固定する。
         * @effect 現在AM集合とRootを観測し、Domain操作を構成する。構成時の保存はない。
         * @failure 集合・Root・構成不明は固定例外で全体停止する。
         * @invariant 各Tool Callで再認可し、他要求へ操作や集合を共有しない。
         * @boundary AM現在認可→Version Control Root→Domain操作／Relation。
         * @security Bearer、Root、Bindingを公開結果へ渡さない。
         * @concurrency 同期構成後に既存Adapterが取消を再確認する。保存開始後のrollbackは保証しない。
         */
        projectContext: {
          requireRepository: true,
          /**
           * 内容Callの現在認可と実本文を一つのPortfolioへ閉じる。
           * @responsibility 非許可読取りを防ぎ、文書未確認・競合を認可済みSourceへ限定して表示する。
           * @trace ARCH-000005
           * @trace ARCH-000013
           * @input N/A: 当該要求のBearerと取消Signalだけを使用する。
           * @returns Domainが集約した非秘密Portfolio。
           * @precondition 通常Header認証が完了し、Tool入力は既存Adapterが検査済み。
           * @postcondition 認可・実体・全集合の再確認が成功した場合だけ、不完全性を保持した結果を返す。
           * @effect 現在許可集合の再取得と各固定本文の同期読取り。
           * @failure 取消・集合不明・Root不成立・公開前集合差は全体拒否。本文不成立はSourceの未確認・競合。
           * @invariant SourceはProject・Repository・読取り状態・本文版・解析Contextの5項目だけ。非completeは本文・版なし。
           * @boundary AM現在認可→Domain本文／集約→既存MCP Adapter。
           * @security Token・技術的Root・下位例外を結果へ透過しない。
           * @concurrency cacheせず呼出し毎に現在認可する。同期I/Oの中断保証はしない。
           */
          readPortfolio: (target, current = signal) =>
            readSharedProjectPortfolio(root, hosted, current, target),
        },
      }).createServer(request, signal, observe);
    },
  };
}

/** 共有MCP HTTPの起動に使う既存の非秘密設定を一回読む。 @trace ARCH-000012 */
export function readMcpServerConfiguration(workingDirectory: string) {
  return readServerTransportConfiguration(workingDirectory, "mcp");
}

/**
 * Project Context Tool Callを処理する。
 *
 * @responsibility SDKが受理した一覧・取得を、一つのPortfolio Snapshotから応答する。
 * @trace ARCH-000005
 * @trace ARCH-000012
 * @input rawRequest、dependenciesおよび取消Signalを受け取る。
 * @returns MCP応答を返す。
 * @precondition 呼出し元がProject Context Tool名だけをRoutingする。
 * @postcondition 取得結果は五場面を含む保存済みContextか、非開示なNot Foundとなる。
 * @effect readPortfolioを一回だけ呼び出す。
 * @failure 入力不正、読取失敗、取消または未検出を構造化Errorへ閉じる。
 * @invariant 一覧と取得で同じPortfolio Snapshot契約を使用する。
 * @boundary MCP Tool CallとProject Context Consumer Read Modelの境界。
 * @security 未検出時にGrant外Sourceの存在や件数を返さない。
 * @concurrency Request間でSnapshotや認証状態を共有しない。
 */
async function dispatchProjectTool(
  params: McpToolCall,
  dependencies: McpProjectContextDependencies,
  signal: AbortSignal,
): Promise<McpResponse> {
  if (signal.aborted)
    return protocolError(params.id, -32800, "Request cancelled");
  const args = params.arguments as Partial<ProjectContextTarget>;
  const requestedProjectId = args.projectId;
  let portfolio: PortfolioProjection;
  try {
    const target =
      dependencies.requireRepository &&
      params.name === projectContextOperations.read.tool
        ? (args as ProjectContextTarget)
        : undefined;
    portfolio = await dependencies.readPortfolio(target, signal);
  } catch (error) {
    if (error instanceof GitHostLinkRequired) throw error;
    if (dependencies.requireRepository && signal.aborted)
      return protocolError(params.id, -32800, "Request cancelled");
    return protocolError(params.id, -32603, "Project Context unavailable");
  }
  if (signal.aborted)
    return protocolError(params.id, -32800, "Request cancelled");
  if (params.name === projectContextOperations.list.tool)
    return protocolComplete(params.id, {
      content: Object.freeze([
        Object.freeze({
          type: "text",
          text: `${portfolio.projects.length}件のProject Contextを取得しました。`,
        }),
      ]),
      structuredContent: summarizeProjectPortfolio(portfolio),
      isError: false,
    });
  const project = portfolio.projects.find(
    ({ projectId }) => projectId === requestedProjectId,
  );
  if (!project)
    return protocolComplete(params.id, {
      content: Object.freeze([
        Object.freeze({
          type: "text",
          text: "指定したProject Contextは現在の接続から取得できません。",
        }),
      ]),
      structuredContent: Object.freeze({
        status: "unavailable",
        reason: projectContextOperations.read.failures.missing.mcpReason,
      }),
      isError: true,
    });
  return protocolComplete(params.id, {
    content: Object.freeze([
      Object.freeze({
        type: "text",
        text: `${project.projectId}のProject Contextを取得しました。`,
      }),
    ]),
    structuredContent: Object.freeze({
      status: "completed",
      project,
      retainedAsSourceOfTruth: false,
    }),
    isError: false,
  });
}

async function dispatchActivityTool(
  params: McpToolCall,
  dependencies: ExecutionActivityReader,
  signal: AbortSignal,
): Promise<McpResponse> {
  const args = params.arguments as ExecutionActivityInput;
  if ("repository" in dependencies && dependencies.signal !== undefined)
    signal = AbortSignal.any([signal, dependencies.signal]);
  if (signal.aborted)
    return protocolError(params.id, -32800, "Request cancelled");
  const requestedRepositoryId = args.repositoryId;
  const page = {
    limit: args.limit ?? readPageDefault,
    ...(args.cursor === undefined ? {} : { cursor: args.cursor }),
  };
  let observation: unknown;
  let ownedObservation: ExecutionActivityObservation | null;
  try {
    if ("repository" in dependencies) {
      ownedObservation = await readExecutionActivity(
        requestedRepositoryId,
        page,
        dependencies.repository,
        signal,
      );
      observation = ownedObservation;
    } else {
      // 注入Readerの戻り値はCoordinatorで検証済みとは限らない。公開前にこの境界で一度だけ検査する。
      const { parseExecutionActivityObservation } = await import(
        "@qual-lab/crdd-coordinator"
      );
      if (signal.aborted)
        return protocolError(params.id, -32800, "Request cancelled");
      observation = await dependencies.read(
        requestedRepositoryId === undefined
          ? page
          : { ...page, repositoryId: requestedRepositoryId },
        signal,
      );
      if (signal.aborted)
        return protocolError(params.id, -32800, "Request cancelled");
      ownedObservation =
        observation === null
          ? null
          : parseExecutionActivityObservation(observation);
    }
  } catch (error) {
    if (error instanceof GitHostLinkRequired) throw error;
    return signal.aborted
      ? protocolError(params.id, -32800, "Request cancelled")
      : protocolError(params.id, -32603, "Execution activity unavailable");
  }
  if (signal.aborted)
    return protocolError(params.id, -32800, "Request cancelled");
  if (
    observation !== null &&
    (ownedObservation === null ||
      (!("repository" in dependencies) &&
        requestedRepositoryId !== undefined &&
        (ownedObservation.sources.length !== 1 ||
          ownedObservation.sources[0]?.repositoryId !== requestedRepositoryId)))
  )
    return protocolError(params.id, -32603, "Execution activity unavailable");
  return protocolComplete(params.id, {
    content: Object.freeze([
      Object.freeze({
        type: "text",
        text:
          observation === null
            ? "対象リポジトリの実行状況は現在の接続から取得できません。"
            : "実行状況を取得しました。",
      }),
    ]),
    structuredContent:
      ownedObservation ??
      Object.freeze({
        status: "unavailable",
        reason: activityReadOperation.failures.missing.reason,
      }),
    isError: observation === null,
  });
}

/**
 * 管理結果を標準Tool応答へ全量接続する。
 * @responsibility 閉UnionをstructuredContentに置き、部分結果を返さない。
 * @trace ARCH-000012
 * @input 元Request IDと投影済み非秘密結果。
 * @returns 閉じた管理結果を保持した通常Tool応答。
 * @precondition 値は本Adapterの閉投影で生成する。
 * @postcondition 説明textへ入力・理由・状態を複製しない。
 * @effect N/A: メモリ内serializeのみ。
 * @failure 下位結果の失敗分類を保持し、出力量だけでは結果を置換しない。
 * @invariant 保存や認可を再実行しない。
 * @boundary MCP Tool結果とJSON-RPC搬送。
 * @security Path・秘密を追加しない。
 * @concurrency N/A: 完了済み結果の同期投影だけ。
 */
function completeCurrentAccessResponse(
  id: JsonRpcId,
  result: Readonly<Record<string, unknown>>,
): McpResponse {
  return protocolComplete(id, {
    content: [{ type: "text", text: "アクセス管理結果を取得しました。" }],
    structuredContent: result,
    isError: result.status !== "completed",
  });
}

/** 本人照会だけをアクセス管理へ委譲する。呼出しと結果公開の時点で資格を確認する。 @trace ARCH-000013 */
async function dispatchCurrentAccessTool(
  params: McpToolCall,
  context: McpAccessManagementContext,
  signal: AbortSignal,
): Promise<McpResponse> {
  if (signal.aborted)
    return protocolError(params.id, -32800, "Request cancelled");
  try {
    // 切断を観測する待機は現在認可の前に置き、投影後に古い結果を持って待たない。
    await waitForWorkTimer(0);
    if (signal.aborted)
      return protocolError(params.id, -32800, "Request cancelled");
    if (!context.isCurrent())
      return protocolError(params.id, -32603, "Access management unavailable");
    const result = readCurrentAccess(context.root, context.principal);
    if (signal.aborted)
      return protocolError(params.id, -32800, "Request cancelled");
    if (!context.isCurrent())
      return protocolError(params.id, -32603, "Access management unavailable");
    return completeCurrentAccessResponse(params.id, result);
  } catch {
    return protocolError(
      params.id,
      signal.aborted ? -32800 : -32603,
      signal.aborted ? "Request cancelled" : "Access management unavailable",
    );
  }
}

/** 固定の公開契約だけをSDK用に変換し、現在の主体・許可集合は保持しない。 */
function compileMcpToolRegistrations(
  definitions: readonly McpToolDefinition[],
) {
  return definitions.map(
    ({ name, inputSchema, outputSchema, ...metadata }) =>
      ({
        name,
        options: {
          ...metadata,
          inputSchema: compileMcpInputSchema(inputSchema),
          ...(outputSchema && {
            outputSchema: fromJsonSchema(
              outputSchema as Parameters<typeof fromJsonSchema>[0],
            ),
          }),
        },
      }) satisfies McpToolRegistration,
  );
}
