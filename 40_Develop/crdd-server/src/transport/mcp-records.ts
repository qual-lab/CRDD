/**
 * Topic・MeetingのMCP Toolを共通の記録処理へ接続する。
 * @responsibility 受付済み引数を記録操作へ渡し、認可を経た結果だけをMCPへ投影する。
 * @trace ARCH-000006
 * @trace ARCH-000012
 * @boundary 記録の入力・対象解決とMCP返却。JSON-RPC受付と認可は各Ownerが担当する。
 */
import {
  readTopicMeetingList,
  type TopicMeetingAccess,
  type TopicMeetingListQuery,
} from "@qual-lab/crdd-document-model";
import { GitHostLinkRequired } from "../service/access.ts";
import {
  executeRecordWrite,
  type RecordActionName,
  type RecordOperations,
  readRecordWrite,
} from "../service/records.ts";
import { protocolComplete, protocolError } from "./mcp-protocol.ts";
import type { McpResponse, McpToolCall } from "./mcp-types.ts";
import {
  MCP_MEETING_CREATE_TOOL,
  MCP_MEETING_DELETE_TOOL,
  MCP_MEETING_GET_TOOL,
  MCP_MEETING_LIST_TOOL,
  MCP_MEETING_TREAT_OUTCOME_TOOL,
  MCP_MEETING_UPDATE_TOOL,
  MCP_TOPIC_CREATE_TOOL,
  MCP_TOPIC_DELETE_TOOL,
  MCP_TOPIC_GET_TOOL,
  MCP_TOPIC_LIST_TOOL,
  MCP_TOPIC_PROMOTE_TOOL,
  MCP_TOPIC_UPDATE_TOOL,
} from "./operation-catalog.ts";

export type McpRecordOperationsResolver = (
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
export type TopicMeetingAccessResolver = (
  repositoryId: string,
) => TopicMeetingAccess | null;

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
export async function dispatchRoutedTopicMeetingCall(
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
export async function dispatchTopicMeetingCall(
  params: McpToolCall,
  access: TopicMeetingAccess | (() => TopicMeetingAccess | null),
  signal: AbortSignal,
  records?: RecordOperations,
): Promise<McpResponse> {
  if (signal.aborted)
    return protocolError(params.id, -32800, "Request cancelled");
  const args = params.arguments as Record<string, unknown>;
  const kind = params.name.includes("meeting") ? "meeting" : "topic";
  try {
    const operation = recordWriteOperations.get(params.name);
    if (operation) {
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
    if (
      params.name === MCP_TOPIC_LIST_TOOL ||
      params.name === MCP_MEETING_LIST_TOOL
    ) {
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
    if (
      params.name === MCP_TOPIC_GET_TOOL ||
      params.name === MCP_MEETING_GET_TOOL
    ) {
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
    }
  } catch (error) {
    if (error instanceof GitHostLinkRequired) throw error;
    if (records && signal.aborted)
      return protocolError(params.id, -32800, "Request cancelled");
    return protocolError(params.id, -32603, "Internal error");
  }
  return protocolError(params.id, -32601, "Method not found");
}

const recordWriteOperations = new Map<string, RecordActionName>([
  [MCP_TOPIC_CREATE_TOOL, "create"],
  [MCP_TOPIC_UPDATE_TOOL, "update"],
  [MCP_TOPIC_DELETE_TOOL, "delete"],
  [MCP_TOPIC_PROMOTE_TOOL, "promote"],
  [MCP_MEETING_CREATE_TOOL, "create"],
  [MCP_MEETING_UPDATE_TOOL, "update"],
  [MCP_MEETING_DELETE_TOOL, "delete"],
  [MCP_MEETING_TREAT_OUTCOME_TOOL, "treat-outcome"],
]);
