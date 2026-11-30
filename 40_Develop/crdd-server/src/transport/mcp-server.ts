/**
 * MCPの公開入口と要求別の公式SDK Serverを構成する。
 * @responsibility 定義とOwnerの対応、現在の一覧、元入力と取消の搬送を所有する。
 * @trace ARCH-000005
 * @trace ARCH-000012
 * @boundary 専門Package依存と公式SDKのProtocol受付。
 * @security 認可をcacheせず、要求別Serverを再利用しない。
 */

import { setTimeout } from "node:timers/promises";
import {
  type AuthInfo,
  type CallToolResult,
  fromJsonSchema,
  McpServer,
  ProtocolError,
  type ServerContext,
  type ToolAnnotations,
} from "@modelcontextprotocol/server";
import {
  type AccountAccessPrincipal,
  type FilesystemStoreRoot,
  readCurrentAccess,
  readManagementState,
} from "@qual-lab/crdd-access-management";
import type { ExecutionActivityObservation } from "@qual-lab/crdd-coordinator";
import type {
  PortfolioProjection,
  TopicMeetingAccess,
} from "@qual-lab/crdd-document-model";
import {
  createSharedAccessSession,
  resolveSharedDevelopmentAccess,
  type SharedAccessSession,
} from "../service/access.ts";
import { readServerTransportConfiguration } from "../service/configuration.ts";
import {
  type CoordinatorExecutionConfiguration,
  type CoordinatorExecutionDependencies,
  type DecisionAction,
  decisionRequestSchema,
  executeCoordinatorOperation,
  executionDecisionTools,
  type ObjectiveRuns,
  objectiveCancellationSchema,
  objectiveRequestSchema,
} from "../service/execution.ts";
import {
  type RepositoryExecutionActivityConfiguration,
  readRepositoryExecutionActivity,
} from "../service/execution-activity.ts";
import type { DefinitionAccess } from "../service/execution-definition.ts";
import {
  canPublishDefinitionResult,
  definitionReadFields,
  definitionWriteFields,
  executeDefinitionOperation,
  resolveSharedDefinitionAccess,
} from "../service/execution-definition.ts";
import { RESOURCE_ID } from "../service/identity.ts";
import {
  type ProjectContextTarget,
  readSharedProjectPortfolio,
  summarizeProjectPortfolio,
} from "../service/project-context.ts";
import {
  createSharedRecords,
  type RecordOperations,
} from "../service/records.ts";
import {
  MCP_SERVER_NAME,
  MCP_SERVER_VERSION,
  protocolComplete,
  protocolError,
} from "./mcp-protocol.ts";
import {
  dispatchRoutedTopicMeetingCall,
  dispatchTopicMeetingCall,
  type McpRecordOperationsResolver,
  type TopicMeetingAccessResolver,
} from "./mcp-records.ts";
import type {
  McpGrantAccess,
  McpServerFactory,
  McpTokenVerifier,
  McpToolCall,
} from "./mcp-types.ts";
import {
  type JsonRpcId,
  type McpResponse,
  objectiveRunTools,
  readMcpAccountSubject,
} from "./mcp-types.ts";
import {
  dispatchWorkspaceTool,
  getWorkspaceToolDefinitions,
  type WorkspaceAccessResolver,
} from "./mcp-workspace.ts";
import {
  EXECUTION_ACTIVITY_TOOL,
  getTopicMeetingToolDefinitions,
  MCP_PROJECT_CONTEXT_GET_TOOL,
  MCP_PROJECT_CONTEXT_LIST_TOOL,
  executionDefinitionResources,
} from "./operation-catalog.ts";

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
  coordinator?: McpCoordinatorConfiguration;
  workspace?: WorkspaceAccessResolver;
  projectContext?: McpProjectContextDependencies;
  executionActivity?: ExecutionActivityReader;
  accessManagement?: McpAccessManagementContext;
  topicMeeting?:
    | TopicMeetingAccess
    | ((signal: AbortSignal) => RecordOperations);
  topicMeetingRepositoryResolver?: TopicMeetingAccessResolver;
  recordOperations?: McpRecordOperationsResolver;
  runtimeDefinition?: RuntimeContentAccessResolver;
}>;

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
    workspace,
    coordinator,
    projectContext,
    accessManagement,
    executionActivity,
    topicMeeting,
    topicMeetingRepositoryResolver,
    recordOperations,
    runtimeDefinition,
    verifiedSubject,
  } = dependencies;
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
          capabilities: { tools: { listChanged: false } },
          cacheHints: {
            "server/discover": { ttlMs: 0, cacheScope: "private" },
            "tools/list": { ttlMs: 0, cacheScope: "private" },
          },
        },
      );
      if (isDiscovery) return server.server;
      const sharedExecution =
        coordinator && "scope" in coordinator && coordinator.scope === "shared";
      const bindings: {
        definitions: readonly McpToolDefinition[];
        invoke: (
          call: McpToolCall,
          signal: AbortSignal,
        ) => Promise<McpResponse>;
      }[] = [];
      if (runtimeDefinition)
        bindings.push({
          definitions: mcpToolCatalog.executionDefinition,
          invoke: (call, current) =>
            dispatchExecutionDefinitionTool(call, runtimeDefinition, current),
        });
      if (workspace)
        bindings.push({
          definitions: mcpToolCatalog.workspace,
          invoke: (call, current) =>
            dispatchWorkspaceTool(call, workspace, current),
        });
      if (coordinator)
        bindings.push({
          definitions:
            mcpToolCatalog.execution[sharedExecution ? "shared" : "single"][
              "scope" in coordinator && coordinator.objectiveRuns !== undefined
                ? "cancellable"
                : "standard"
            ],
          invoke: (call, current) =>
            dispatchExecutionTool(call, coordinator, current),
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
        (isList ||
          toolName === MCP_CURRENT_ACCESS_TOOL ||
          (typeof toolName === "string" &&
            Object.hasOwn(managementReads, toolName)))
      ) {
        let definitions: ReturnType<typeof listMcpAccessTools>;
        try {
          definitions =
            toolName === MCP_CURRENT_ACCESS_TOOL
              ? mcpToolCatalog.access.self
              : listMcpAccessTools(accessManagement);
        } catch {
          throw new ProtocolError(-32603, "Access management unavailable");
        }
        bindings.push({
          definitions,
          invoke: (call, current) =>
            dispatchAccessTool(call, accessManagement, current),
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
          server.registerTool<
            ReturnType<typeof fromJsonSchema>,
            ReturnType<typeof fromJsonSchema>
          >(
            definition.name,
            {
              ...(definition.title !== undefined && {
                title: definition.title,
              }),
              description: definition.description,
              ...(definition.annotations && {
                annotations: definition.annotations,
              }),
              inputSchema: mcpInputSchema(definition.inputSchema),
            },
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
                () => mcpToolFailure(),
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

type McpToolDefinition = Readonly<{
  name: string;
  title?: string;
  description: string;
  annotations?: ToolAnnotations;
  inputSchema: object;
}>;

const mcpInputSchemas = new WeakMap<
  McpToolDefinition["inputSchema"],
  ReturnType<typeof fromJsonSchema>
>();
const INVALID_TOOL_ARGUMENTS = "Invalid arguments";
const TOOL_EXECUTION_FAILED = "Tool execution failed";

/** 固定の公開スキーマをSDKに一度だけ登録できる形にする。 */
function mcpInputSchema(
  definition: McpToolDefinition["inputSchema"],
): ReturnType<typeof fromJsonSchema> {
  const cached = mcpInputSchemas.get(definition);
  if (cached) return cached;
  const standard = fromJsonSchema(
    definition as Parameters<typeof fromJsonSchema>[0],
  )["~standard"];
  const schema = {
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
  mcpInputSchemas.set(definition, schema);
  return schema;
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

type McpSharedAccess = Readonly<
  Pick<McpGrantAccess, "readGrantHostReference"> & {
    readGitHost: import("../service/git-host.ts").ReadGitHost;
    repositoryScope: import("../service/repository-scope.ts").RepositoryScope;
    read: (
      host: string,
      reference: string,
      binding: { userId: string; accountBindingId: string },
    ) => string | null;
    open?: (
      host: string,
      reference: string,
      binding: { userId: string; accountBindingId: string },
    ) => import("../service/access.ts").SharedExecutionClientAccess | null;
  }
>;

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
  objectiveRuns?: ObjectiveRuns,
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
      observeClient,
      ...(hostAccess?.open && {
        open: (host, reference) =>
          hostAccess.open?.(host, reference, principal) ?? null,
      }),
    }),
    objectiveRuns,
    observeClient,
    subject,
  );
}

/** 認証済みのSDK要求からのみ、共有MCPの要求別構成を作る。 @trace ARCH-000012 */
export function createOAuthMcpAccess(
  root: FilesystemStoreRoot,
  verify: McpTokenVerifier,
  hasCurrentToken: McpGrantAccess["hasCurrentToken"],
  hostAccess?: McpSharedAccess,
  objectiveRuns?: ObjectiveRuns,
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
        objectiveRuns,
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
  objectiveRuns?: ObjectiveRuns,
  observeClient?: SharedAccessSession["observeClient"],
  verifiedSubject?: string,
): McpServerFactory {
  return {
    async createServer(request, signal, observe) {
      return createMcpServerFactory({
        ...(verifiedSubject && { verifiedSubject }),
        accessManagement: { root, principal, isCurrent },
        recordOperations: (repositoryId, current) =>
          createSharedRecords(root, hosted, repositoryId, current),
        coordinator: {
          scope: "shared",
          ...(objectiveRuns && { objectiveRuns }),
          ...(observeClient && { observeClient }),
          credentials: { root, hosted },
        },
        runtimeDefinition: (repositoryId, currentSignal, write) =>
          resolveSharedDefinitionAccess(
            root,
            hosted,
            repositoryId,
            write,
            currentSignal,
          ),
        workspace: (repositoryId, write, current) =>
          resolveSharedDevelopmentAccess(
            root,
            hosted,
            repositoryId,
            write,
            current,
          ),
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
 * adapterで使用するMcp Coordinator Dependenciesの値契約を定義する。
 *
 * @responsibility Mcp Coordinator DependenciesのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000012
 * @shape McpCoordinatorDependenciesが表すProperty、識別子およびRelationを型として固定する。
 * @invariant McpCoordinatorDependenciesで宣言した値と責務の対応を維持する。
 * @boundary N/A: McpCoordinatorDependenciesの宣言は外部境界を開かない。
 * @security N/A: McpCoordinatorDependenciesはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility McpCoordinatorDependenciesの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type McpCoordinatorDependencies = CoordinatorExecutionDependencies;
type McpCoordinatorConfiguration = CoordinatorExecutionConfiguration;

/**
 * Mcp Coordinator Requestを処理する。
 *
 * @responsibility Mcp Coordinator Requestの受付条件、処理結果、失敗時の戻り境界を所有する。
 * @trace ARCH-000012
 * @input rawRequest: unknown、dependencies: McpCoordinatorDependencies、signal: AbortSignal
 * @returns Promise<McpResponse>を返す。
 * @precondition 「rawRequest: unknown、dependencies: McpCoordinatorDependencies、signal: AbortSignal」がhandleMcpCoordinatorRequestの入力契約を満たす。
 * @postcondition handleMcpCoordinatorRequestの責務を完了した結果だけを返す。
 * @effect 選択された実行系ToolでだけCoordinatorを読み、認証後に既存の操作へ委譲する。
 * @failure handleMcpCoordinatorRequestは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant handleMcpCoordinatorRequestは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: handleMcpCoordinatorRequestはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency handleMcpCoordinatorRequestは非同期完了と失敗を一つの呼出しLifecycleへ収束させる。
 */
async function dispatchExecutionTool(
  params: McpToolCall,
  dependencies: McpCoordinatorConfiguration,
  signal: AbortSignal,
): Promise<McpResponse> {
  const shared = "scope" in dependencies && dependencies.scope === "shared";
  const objectiveAction =
    params.name === MCP_START_RUN_TOOL
      ? "start"
      : params.name === MCP_RESUME_OBJECTIVE_TOOL
        ? "resume"
        : undefined;
  const decisionAction = decisionToolActions.find(
    (action) => executionDecisionTools[action] === params.name,
  );
  const operation =
    objectiveAction !== undefined
      ? "objective"
      : decisionAction !== undefined
        ? "decision"
        : params.name === MCP_CANCEL_OBJECTIVE_TOOL
          ? "cancel"
          : "state";
  const outcome = await executeCoordinatorOperation(
    operation,
    params.arguments,
    dependencies,
    signal,
    objectiveAction ?? decisionAction,
  );
  if (outcome.kind === "invalid")
    return protocolError(params.id, -32602, "Invalid params");
  if (outcome.kind === "cancelled")
    return protocolError(params.id, -32800, "Request cancelled");
  if (outcome.kind === "unavailable")
    return protocolError(params.id, -32603, "Coordinator unavailable");
  if (outcome.kind === "publication_denied")
    return protocolError(params.id, -32603, "Coordinator target unavailable");
  if (outcome.kind === "cancellation_requested")
    return protocolComplete(params.id, {
      content: [
        {
          type: "text",
          text: "実行に取消を要求しました。終了・回収の完了は実行状態を確認してください。",
        },
      ],
      structuredContent: { status: "cancellation_requested" },
    });
  const denied = outcome.kind === "access_denied";
  const result =
    outcome.kind === "result"
      ? outcome.value
      : denied
        ? {
            status: "blocked",
            reason: shared
              ? "mcp_execution_access_unavailable"
              : "mcp_client_not_authenticated",
            cleanupConfirmed: true,
            manualRecoveryRequired: false,
            effectState: "no_effect",
          }
        : {
            status: "blocked",
            reason: "mcp_coordinator_result_invalid",
            cleanupConfirmed: false,
            manualRecoveryRequired: true,
            effectState: "unknown",
          };
  const isError =
    result.status !== "completed" || result.manualRecoveryRequired === true;
  return protocolComplete(params.id, {
    content: [
      {
        type: "text",
        text: denied
          ? shared
            ? "実行対象を確認できないため、処理を開始していません。"
            : "利用者を確認できないため、処理を開始していません。"
          : isError
            ? "処理は完了していません。構造化された理由を確認してください。"
            : "処理が完了しました。",
      },
    ],
    structuredContent: result,
    isError,
  });
}

const MCP_START_RUN_TOOL = objectiveRunTools.start;
const MCP_RESUME_OBJECTIVE_TOOL = objectiveRunTools.resume;
const MCP_CANCEL_OBJECTIVE_TOOL = objectiveRunTools.cancel;
const decisionToolActions = Object.keys(
  executionDecisionTools,
) as DecisionAction[];
const MCP_COORDINATOR_STATE_TOOL = objectiveRunTools.state;

const stateQueryKeys = new Set([
  "requestId",
  "projectId",
  "repositoryRevision",
] as const);

/**
 * toolを決定する。
 *
 * @responsibility toolの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000012
 * @input name: string、title: string、description: string、properties: object、requiredItems: readonly string[]
 * @returns toolの計算結果を返す。
 * @precondition 「name: string、title: string、description: string、properties: object、requiredItems: readonly string[]」がtoolの入力契約を満たす。
 * @postcondition toolの責務を完了した結果だけを返す。
 * @effect N/A: toolは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: toolは独自の失敗分岐を所有しない。
 * @invariant toolは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: toolはProcess内の同一Subsystemで完結する。
 * @security N/A: toolはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: toolは共有非同期状態を持たない同期処理である。
 */
function tool(
  name: string,
  title: string,
  description: string,
  properties: object,
  requiredItems: readonly string[],
  readOnly: boolean,
) {
  return Object.freeze({
    name,
    title,
    description,
    annotations: Object.freeze({ readOnlyHint: readOnly }),
    inputSchema: Object.freeze({
      type: "object",
      additionalProperties: false,
      required: Object.freeze([...requiredItems]),
      properties: Object.freeze(properties),
    }),
  });
}

/**
 * Objective起動・判断提出・実行状態照会のMCP定義を組み立てる。
 * @responsibility 起動形態に応じてRepository指定を含め、実行操作の受付Schemaを公開する。
 * @trace ARCH-000012
 * @boundary MCPのツール一覧。定義の生成時に実行・認可は行わない。
 */
function getExecutionToolDefinitions(
  requireRepositoryId = false,
  includeCancel = false,
) {
  const objective = objectiveRequestSchema();
  const id = objective.properties.requestId;
  const rev = objective.properties.repositoryRevision;
  const targetFields = requireRepositoryId ? { repositoryId: id } : {};
  const cancellation = objectiveCancellationSchema();
  return Object.freeze([
    ...(["start", "resume"] as const).map((action) =>
      tool(
        action === "start" ? MCP_START_RUN_TOOL : MCP_RESUME_OBJECTIVE_TOOL,
        action === "start" ? "実行を開始" : "実行を再開",
        action === "start"
          ? "検証済みProjectへObjectiveを登録し、Coordinatorで実行します。"
          : "既存の実行IDと元の要求を照合し、再開条件を満たした場合だけ再開します。",
        { ...targetFields, ...objective.properties },
        [...Object.keys(targetFields), ...objective.required],
        false,
      ),
    ),
    ...decisionToolActions.map((action) => {
      const schema = decisionRequestSchema(action);
      const labels = {
        request: "判断を要求",
        answer: "判断に回答",
        apply: "判断を適用",
        close: "判断を閉鎖",
      } as const;
      return tool(
        executionDecisionTools[action],
        `CRDDの${labels[action]}`,
        action === "answer"
          ? "登録された判断に回答します。回答だけではAIを再実行しません。"
          : `対象の実行について${labels[action]}します。`,
        { ...targetFields, ...schema.properties },
        [...Object.keys(targetFields), ...schema.required],
        false,
      );
    }),
    ...(includeCancel
      ? [
          tool(
            MCP_CANCEL_OBJECTIVE_TOOL,
            "実行の取消を要求",
            "実行状態から取得した今回の起動識別子で取消を要求します。終了を保証しません。",
            { ...targetFields, ...cancellation.properties },
            [...Object.keys(targetFields), ...cancellation.required],
            false,
          ),
        ]
      : []),
    tool(
      MCP_COORDINATOR_STATE_TOOL,
      "タスクの実行状態の取得",
      "Taskの実行状態を、Project Contextとは別の読取り専用投影として取得します。",
      {
        ...targetFields,
        requestId: id,
        projectId: id,
        repositoryRevision: rev,
        queueId: id,
      },
      [...Object.keys(targetFields), ...stateQueryKeys],
      true,
    ),
  ]);
}

/**
 * 当該RepositoryのCore操作を現在認可へ結ぶ。
 * @responsibility Host構成からだけRootと主体を渡す。
 * @trace ARCH-000013
 * @shape Repository IDと要求Signalからサーバーが認可した定義操作又はnull。
 * @invariant 要求間cache、JSONからのContext復元、暗黙実行なし。
 * @boundary Transport構成と内容認可Owner。
 * @security 拒否時は対象の存在を開示しない。
 * @compatibility 既存development権限だけを利用する。
 */
type RuntimeContentAccessResolver = (
  repositoryId: string,
  signal: AbortSignal,
  write: boolean,
) => DefinitionAccess | null | Promise<DefinitionAccess | null>;

/**
 * 読取りと定義変更の固定Tool集合を返す。
 * @responsibility 一覧と実受付の操作名・必須fieldを一致させる。
 * @trace ARCH-000012
 * @input N/A: 固定した操作集合。
 * @returns 操作ごとのToolと閉Schema。
 * @precondition 個別定義の意味検査はDomainが所有する。
 * @postcondition 承認・AI開始・Queue投入は一覧に含まない。
 * @effect N/A: 値構築だけ。
 * @failure N/A: 外部状態を参照しない。
 * @invariant CAS値を自動補完しない。
 * @boundary MCP Tool一覧とCore CRUD。
 * @security 任意Root・callback・資格入力なし。
 * @concurrency N/A: 共有可変状態なし。
 */
function getExecutionDefinitionToolDefinitions() {
  const titles = {
    plan: "実行計画の取得",
    objectives: "目標の一覧",
    tasks: "タスクの一覧",
    initialize: "実行定義の初期化",
    "plan.save": "実行計画の保存",
    "objective.create": "目標の作成",
    "objective.update": "目標の更新",
    "objective.delete": "目標の削除",
    "task.create": "タスクの作成",
    "task.update": "タスクの更新",
    "task.delete": "タスクの削除",
  } satisfies Record<keyof typeof executionDefinitionResources, string>;
  const id = { type: "string", pattern: RESOURCE_ID.source };
  const properties: Record<string, unknown> = {
    projectId: id,
    milestoneId: id,
    objectiveId: id,
    taskId: id,
    queueId: id,
    expected: {
      type: "object",
      additionalProperties: false,
      required: ["revision", "payloadSha256"],
      properties: {
        revision: { type: "integer", minimum: 0 },
        payloadSha256: { type: "string", pattern: "^[a-f0-9]{64}$" },
      },
    },
    definition: {
      type: "object",
      description:
        "Domain定義。Plan/Objectives/Taskの閉形式・DAG・PathはDomainが検査します。",
    },
  };
  const fields = { ...definitionReadFields, ...definitionWriteFields };
  return Object.entries(executionDefinitionResources).map(([key, resource]) => {
    const operation = key as keyof typeof fields;
    const keys = [
      "repositoryId",
      "projectId",
      "milestoneId",
      ...fields[operation],
    ];
    const readOnly = resource.method === "get";
    return {
      name: resource.tool,
      title: titles[operation],
      description:
        "実行定義だけを扱います。保存不明・競合時は自動再送しません。",
      annotations: {
        readOnlyHint: readOnly,
        destructiveHint: !readOnly,
        idempotentHint: false,
      },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: keys.filter((field) => field !== "queueId"),
        properties: Object.fromEntries(
          keys.map((field) => [
            field,
            field === "repositoryId" ? id : properties[field],
          ]),
        ),
      },
    };
  });
}

/**
 * 当該要求のCore定義操作を一度だけDomainへ渡す。
 * @responsibility SDKが受理した入力を定義操作へ変換し、Domainの意味検査と現在認可を接続する。
 * @trace ARCH-000008
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @input raw、resolve、signal: 元Protocol要求と信頼した現在認可解決。
 * @returns Domainの型付き結果、又は非開示Protocol拒否。
 * @precondition ContextはHostが現在権限とRootへ結合する。
 * @postcondition 保存のunknownと回復参照、競合、不存在を維持する。
 * @effect 明示した一つの一般CRUD／Queryだけ。
 * @failure 入力不正は-32602、開始前取消は-32800、認可・構成不明は-32603。
 * @invariant 保存後の通信取消・応答喪失を未保存又はrollbackに変換しない。
 * @boundary MCP→現在内容認可→Domain共有Writer。
 * @security 生例外・Root・Token・内部Snapshotを公開しない。
 * @concurrency 同期保存をjoinして結果を返す。新Worker・再送を作らない。
 */
async function dispatchExecutionDefinitionTool(
  params: McpToolCall,
  resolve: RuntimeContentAccessResolver,
  signal: AbortSignal,
): Promise<McpResponse> {
  const operations = Object.keys(executionDefinitionResources) as Array<
    keyof typeof executionDefinitionResources
  >;
  const operation = operations.find(
    (key) => executionDefinitionResources[key].tool === params.name,
  );
  if (!operation) return protocolError(params.id, -32601, "Method not found");
  const read = executionDefinitionResources[operation].method === "get";
  // 対象と既知の操作の外枠はSDKが検査済み。定義の意味は書込み先が検査する。
  const { repositoryId, ...input } = params.arguments as Record<
    string,
    unknown
  > & { repositoryId: string; projectId: string; milestoneId: string };
  const command = { operation, input };
  if (signal.aborted)
    return protocolError(params.id, -32800, "Request cancelled");
  try {
    const access = await resolve(repositoryId, signal, !read);
    if (signal.aborted)
      return protocolError(params.id, -32800, "Request cancelled");
    if (!access) throw new Error("runtime_content_access_unavailable");
    const result = executeDefinitionOperation(access, command);
    if (signal.aborted)
      return protocolError(params.id, -32800, "Request cancelled");
    if (!canPublishDefinitionResult(access, command))
      throw new Error("runtime_content_access_unavailable");
    const isError =
      result !== null &&
      typeof result === "object" &&
      "status" in result &&
      (result.status === "conflict" ||
        result.status === "blocked" ||
        result.status === "unknown");
    return protocolComplete(params.id, {
      content: [{ type: "text", text: JSON.stringify(result) }],
      structuredContent: result,
      isError,
    });
  } catch {
    if (signal.aborted)
      return protocolError(params.id, -32800, "Request cancelled");
    return protocolError(
      params.id,
      -32603,
      "Runtime definition outcome unavailable",
    );
  }
}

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
      params.name === MCP_PROJECT_CONTEXT_GET_TOOL
        ? (args as ProjectContextTarget)
        : undefined;
    portfolio = await dependencies.readPortfolio(target, signal);
  } catch {
    if (dependencies.requireRepository && signal.aborted)
      return protocolError(params.id, -32800, "Request cancelled");
    return protocolError(params.id, -32603, "Project Context unavailable");
  }
  if (signal.aborted)
    return protocolError(params.id, -32800, "Request cancelled");
  if (params.name === MCP_PROJECT_CONTEXT_LIST_TOOL)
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
        reason: "project_context_not_available",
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

/**
 * Project Context Tool Definitionsを取得する。
 *
 * @responsibility Project Contextの一覧・取得入力を固定Schemaとして公開する。
 * @trace ARCH-000005
 * @trace ARCH-000012
 * @input 外部ホスト利用時に対象Repositoryを明示するか。
 * @returns Project Context用MCP Tool記述を返す。
 * @precondition N/A: 固定契約だけを使用する。
 * @postcondition 一覧と取得の二Toolを固定順で返す。
 * @effect N/A: 入力、FilesystemまたはNetworkを変更しない。
 * @failure N/A: 固定値の構築に独自の失敗分岐を持たない。
 * @invariant Coordinator状態ToolとProject Context Toolを同一名にしない。
 * @boundary MCP Clientへ公開するTool Schema境界。
 * @security 外部ホスト利用時はRepositoryとProjectを明示し、入力をAuthorityとして扱わない。
 * @concurrency N/A: 同期的な純粋構築である。
 */
function getProjectToolDefinitions(requireRepository = false) {
  const projectId = Object.freeze({
    type: "string",
    pattern: RESOURCE_ID.source,
  });
  return Object.freeze([
    Object.freeze({
      name: MCP_PROJECT_CONTEXT_LIST_TOOL,
      title: "参照可能なプロジェクトの一覧",
      annotations: { readOnlyHint: true },
      description:
        "現在の接続から参照できるProject Contextだけを一覧として取得します。",
      inputSchema: Object.freeze({
        type: "object",
        additionalProperties: false,
        required: Object.freeze([]),
        properties: Object.freeze({}),
      }),
    }),
    Object.freeze({
      name: MCP_PROJECT_CONTEXT_GET_TOOL,
      title: "プロジェクト情報の取得",
      annotations: { readOnlyHint: true },
      description:
        "指定Projectの五場面とSource Coverageを、保存済み投影から取得します。",
      inputSchema: Object.freeze({
        type: "object",
        additionalProperties: false,
        required: Object.freeze(
          requireRepository ? ["repositoryId", "projectId"] : ["projectId"],
        ),
        properties: Object.freeze(
          requireRepository
            ? { repositoryId: projectId, projectId }
            : { projectId },
        ),
      }),
    }),
  ]);
}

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
      repository: RepositoryExecutionActivityConfiguration;
      signal?: AbortSignal;
    }>
  | Readonly<{
      read(
        query: ExecutionActivityInput & { readonly limit: number },
        signal: AbortSignal,
      ): Promise<unknown>;
    }>;

/**
 * 実行状況と履歴を取得するToolの固定Schemaを返す。
 *
 * @responsibility 一覧とCallで同じ入力契約を公開する。
 * @trace ARCH-000012
 * @input 共有モードでRepository IDを必須にするか。
 * @returns 一つのTool記述。
 * @precondition N/A: 固定契約だけを構築する。
 * @postcondition 共有ではrepositoryIdを必須とし、余剰入力を許可しない。
 * @effect N/A: 値だけを構築する。
 * @failure N/A: 外部処理を行わない。
 * @invariant ページ上限は50、既定20である。
 * @boundary MCP Tool一覧の境界。
 * @security Schemaから未許可Projectを開示しない。
 * @concurrency N/A: 共有状態を持たない。
 */
export function getExecutionActivityToolDefinitions(requireRepository = false) {
  return Object.freeze([
    Object.freeze({
      name: EXECUTION_ACTIVITY_TOOL,
      title: "実行状況と履歴の取得",
      annotations: { readOnlyHint: true },
      description:
        "指定したリポジトリの保存済み実行状況とページ単位の履歴を取得します。単体では指定を省略すると起動リポジトリを使います。改訂と次の手順は現在の実行許可ではありません。",
      inputSchema: Object.freeze({
        type: "object",
        additionalProperties: false,
        required: Object.freeze(requireRepository ? ["repositoryId"] : []),
        properties: Object.freeze({
          repositoryId: Object.freeze({
            type: "string",
            pattern: RESOURCE_ID.source,
          }),
          cursor: Object.freeze({ type: "string" }),
          limit: Object.freeze({
            type: "integer",
            minimum: 1,
            maximum: 50,
            default: 20,
          }),
        }),
      }),
    }),
  ]);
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
    limit: args.limit ?? 20,
    ...(args.cursor === undefined ? {} : { cursor: args.cursor }),
  };
  let observation: unknown;
  let ownedObservation: ExecutionActivityObservation | null;
  try {
    if ("repository" in dependencies) {
      ownedObservation = await readRepositoryExecutionActivity(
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
  } catch {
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
        reason: "execution_activity_unavailable",
      }),
    isError: observation === null,
  });
}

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

/**
 * 通常本人Toolと現在主体に許可された管理Toolを一覧表示する。
 * @responsibility 本人表示と管理一覧を分離し、実行許可と一覧表示を区別する。
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @input 当該要求の管理Context。
 * @returns 全Roleの本人一Tool、manager／administratorには管理の読取り四Toolを追加。
 * @precondition 通常接続の要求で構成されている。
 * @postcondition 一覧のRoleを後続保存のAuthorityへ渡さない。
 * @effect AMの現在本人認証・既存短期Lock。
 * @failure 認証・状態不明は固定例外で一覧を停止する。
 * @invariant 管理一覧から内容閲覧を付与しない。
 * @boundary AM現在認証とMCP一覧。
 * @security 本人Snapshot・Root・資格を返さない。
 * @concurrency 各一覧でfresh認証し、後続callでも再評価する。
 */
function listMcpAccessTools(context: McpAccessManagementContext) {
  const actor = readCurrentAccess(context.root, context.principal);
  if (actor.status !== "completed" || !context.isCurrent())
    throw new Error("access_management_unavailable");
  return actor.user.role === "developer"
    ? mcpToolCatalog.access.self
    : mcpToolCatalog.access.management;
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
function completeManagementResponse(
  id: JsonRpcId,
  result: Readonly<Record<string, unknown>>,
): McpResponse {
  return protocolComplete(id, {
    content: [{ type: "text", text: "アクセス管理結果を取得しました。" }],
    structuredContent: result,
    isError: result.status !== "completed",
  });
}

/** 管理の読取りだけをAMへ委譲する。直接呼出しでもAMが現在権限を照合する。 @trace ARCH-000013 */
async function dispatchAccessTool(
  params: McpToolCall,
  context: McpAccessManagementContext,
  signal: AbortSignal,
): Promise<McpResponse> {
  if (signal.aborted)
    return protocolError(params.id, -32800, "Request cancelled");
  const kind = Object.hasOwn(managementReads, params.name)
    ? managementReads[params.name as keyof typeof managementReads].kind
    : undefined;
  try {
    // 切断を観測する待機は現在認可の前に置き、投影後に古い結果を持って待たない。
    await setTimeout(0);
    if (signal.aborted)
      return protocolError(params.id, -32800, "Request cancelled");
    if (!context.isCurrent())
      return protocolError(params.id, -32603, "Access management unavailable");
    let result: Readonly<Record<string, unknown>>;
    if (params.name === MCP_CURRENT_ACCESS_TOOL) {
      result = readCurrentAccess(context.root, context.principal);
    } else if (kind) {
      result = readManagementState(context.root, context.principal, kind);
    } else {
      return protocolError(params.id, -32601, "Method not found");
    }
    if (signal.aborted)
      return protocolError(params.id, -32800, "Request cancelled");
    if (!context.isCurrent())
      return protocolError(params.id, -32603, "Access management unavailable");
    return completeManagementResponse(params.id, result);
  } catch {
    return protocolError(
      params.id,
      signal.aborted ? -32800 : -32603,
      signal.aborted ? "Request cancelled" : "Access management unavailable",
    );
  }
}

/** MCPに公開する管理の読取り名。 @trace ARCH-000012 */
export const MCP_ACCESS_MANAGEMENT_READ_TOOLS = Object.freeze({
  listUsers: "crdd.list_access_users",
  listRepositories: "crdd.list_registered_repositories",
} as const);

const managementReads = {
  [MCP_ACCESS_MANAGEMENT_READ_TOOLS.listUsers]: {
    kind: "users",
    title: "ユーザーの一覧",
  },
  [MCP_ACCESS_MANAGEMENT_READ_TOOLS.listRepositories]: {
    kind: "registeredRepositories",
    title: "登録リポジトリの一覧",
  },
} as const;

/**
 * 通常本人readの操作名を管理操作から分離する。
 * @responsibility 全Roleに提供する本人操作Identityを固定する。
 * @trace ARCH-000012
 * @trace ARCH-000013
 */
export const MCP_CURRENT_ACCESS_TOOL = "crdd.get_current_access" as const;
/**
 * 本人readの空閉入力を定義する。
 * @responsibility 資格・管理Root・他User指定を受け取らない。
 * @trace ARCH-000012
 * @trace ARCH-000013
 */
const MCP_CURRENT_ACCESS_TOOL_DEFINITION = Object.freeze({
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
});

/** 管理読取りはどれも引数を受け付けない。 @trace ARCH-000012 */
function getAccessToolDefinitions() {
  return Object.entries(managementReads).map(([name, { title }]) => ({
    name,
    title,
    description: "現在の管理権限で読み取ります。内容や資格の操作は行いません。",
    annotations: { readOnlyHint: true, destructiveHint: false },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: [],
      properties: {},
    },
  }));
}

// 共有するのは入力スキーマだけ。主体ごとの公開集合や要求のServerは保持しない。
const mcpToolCatalog = {
  executionDefinition: getExecutionDefinitionToolDefinitions(),
  workspace: getWorkspaceToolDefinitions(),
  execution: {
    shared: {
      standard: getExecutionToolDefinitions(true),
      cancellable: getExecutionToolDefinitions(true, true),
    },
    single: {
      standard: getExecutionToolDefinitions(),
      cancellable: getExecutionToolDefinitions(false, true),
    },
  },
  project: {
    shared: getProjectToolDefinitions(true),
    single: getProjectToolDefinitions(),
  },
  activity: {
    shared: getExecutionActivityToolDefinitions(true),
    single: getExecutionActivityToolDefinitions(),
  },
  records: {
    required: getTopicMeetingToolDefinitions("required"),
    implicit: getTopicMeetingToolDefinitions("implicit"),
  },
  access: {
    self: [MCP_CURRENT_ACCESS_TOOL_DEFINITION],
    management: [
      MCP_CURRENT_ACCESS_TOOL_DEFINITION,
      ...getAccessToolDefinitions(),
    ],
  },
};
