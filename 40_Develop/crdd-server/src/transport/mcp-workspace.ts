/**
 * WorkspaceのMCP Toolと、共有のWorkspace処理への接続。
 * @responsibility 操作別Schemaと受付済み要求を同じWorkspace Ownerへ結び付ける。
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @boundary 認証済み要求とWorkspaceの対象・操作。自動再送や追加権限は持たない。
 */

import { prepareWorkspaceOperation } from "../service/workspace-dispatch.ts";
import {
  isWorkspaceRead,
  workspaceInputSchema,
} from "../service/workspace-request.ts";
import { protocolComplete, protocolError } from "./mcp-protocol.ts";
import type { McpResponse, McpToolCall } from "./mcp-types.ts";
import { MCP_WORKSPACE_TOOLS } from "./operation-catalog.ts";

/**
 * 要求内だけの現在Workspaceアクセス解決を定義する。
 * @responsibility Host指定をClientから受けずServerに限定する。
 * @trace ARCH-000013
 * @shape Root・Projectとfresh認可callback又は非開示null。
 * @invariant 次要求へ再利用しない。
 * @boundary 信頼したServer構成内部。
 * @security Root・関数はwireに載せない。
 * @compatibility AMの内容領域とGit Workspaceを分離する。
 */
type WorkspaceAccess = Readonly<{
  ownerRoot: string;
  projectId: string;
  authorize: () => boolean;
}>;
export type WorkspaceAccessResolver = (
  repositoryId: string,
  write: boolean,
  signal: AbortSignal,
) => WorkspaceAccess | null | Promise<WorkspaceAccess | null>;

/**
 * Tool一覧の操作別閉Schemaを返す。
 * @responsibility 読取りと明示書込みをClientへ区別する。
 * @trace ARCH-000012
 * @input N/A: 固定契約。
 * @returns 二Toolの記述。
 * @precondition N/A: 外部状態なし。
 * @postcondition 任意Root・callback・参照解放申告はSchemaにない。
 * @effect N/A: 値構築。
 * @failure N/A: 外部処理なし。
 * @invariant 自動採用や自動再送を案内しない。
 * @boundary MCP Tool一覧。
 * @security SchemaはAuthorityを発行しない。
 * @concurrency N/A: 局所値。
 */
export function getWorkspaceToolDefinitions() {
  const titles = {
    list: "作業領域の一覧",
    get: "作業領域の取得",
    inspect: "作業領域の検査",
    create: "作業領域の作成",
    select: "作業領域の選択",
    rename: "作業領域の名前変更",
    hold: "作業領域の保留",
    merge: "作業領域のコミットのマージ",
    discard: "作業領域の破棄",
  } satisfies Record<keyof typeof MCP_WORKSPACE_TOOLS, string>;
  return (
    Object.keys(MCP_WORKSPACE_TOOLS) as (keyof typeof MCP_WORKSPACE_TOOLS)[]
  ).map((operation) => ({
    name: MCP_WORKSPACE_TOOLS[operation],
    title: titles[operation],
    description:
      operation === "merge"
        ? "人間が確認したWorkspaceのコミットを現在の正本ブランチへ取り込みます。操作が競合している場合は待機・自動再送せず停止します。"
        : "人間が指定した対象・内容だけを扱います。Task完了からマージ・破棄を自動発行せず、失敗時も自動再送しません。",
    annotations: {
      readOnlyHint: isWorkspaceRead(operation),
      destructiveHint: !isWorkspaceRead(operation),
      idempotentHint: false,
    },
    inputSchema: workspaceInputSchema(operation),
  }));
}

export async function dispatchWorkspaceTool(
  params: McpToolCall,
  resolve: WorkspaceAccessResolver,
  signal: AbortSignal,
): Promise<McpResponse> {
  const operation = Object.entries(MCP_WORKSPACE_TOOLS).find(
    ([, name]) => name === params.name,
  )?.[0];
  if (!operation) return protocolError(params.id, -32602, "Invalid params");
  if (signal.aborted)
    return protocolError(params.id, -32800, "Request cancelled");
  // SDKが解析・検査した要求から、Workspaceの正式な入力を組み立てる。
  const { repositoryId, ...input } = params.arguments as Record<
    string,
    unknown
  > & { repositoryId: string };
  const captured = Object.freeze({ ...input, operation });
  let prepared: Awaited<ReturnType<typeof prepareWorkspaceOperation>>;
  let dispatched = false;
  try {
    prepared = await prepareWorkspaceOperation(captured, signal, () => {
      dispatched = true;
    });
  } catch {
    return signal.aborted
      ? protocolError(params.id, -32800, "Request cancelled")
      : protocolError(params.id, -32603, "Workspace outcome unavailable");
  }
  try {
    if (signal.aborted)
      return protocolError(params.id, -32800, "Request cancelled");
    if (!prepared) return protocolError(params.id, -32602, "Invalid params");
    const { command, executeWorkspace } = prepared;
    const access = await resolve(
      repositoryId,
      !isWorkspaceRead(command.operation),
      signal,
    );
    if (signal.aborted)
      return protocolError(params.id, -32800, "Request cancelled");
    if (!access || access.projectId !== command.projectId)
      throw new Error("workspace_access_unavailable");
    const result = await executeWorkspace(
      access.ownerRoot,
      access.projectId,
      command,
      access.authorize,
      signal,
    );
    if (signal.aborted)
      return protocolError(params.id, -32603, "Workspace outcome unavailable");
    const { data } = result;
    const isError =
      data !== null &&
      typeof data === "object" &&
      "status" in data &&
      (data.status === "blocked" || data.status === "unknown");
    return protocolComplete(params.id, {
      content: [{ type: "text", text: JSON.stringify(result) }],
      structuredContent: result,
      isError,
    });
  } catch {
    if (signal.aborted && !dispatched)
      return protocolError(params.id, -32800, "Request cancelled");
    return protocolError(params.id, -32603, "Workspace outcome unavailable");
  }
}
