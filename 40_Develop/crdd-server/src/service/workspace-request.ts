/**
 * HTTPとMCPが共用するWorkspaceの入力契約と実行準備。
 * @responsibility 操作と入力形を公開し、受理した要求だけをWorkspace処理へ接続する。
 * @trace ARCH-000012
 * @boundary 通信方式別の受付から専門Ownerへの接続。
 */
import { GIT_OBJECT_ID, RESOURCE_ID, UUID } from "./identity.ts";

/** HTTP・MCPで共通の確定Workspace応答。 */
export const WORKSPACE_SURFACE_CONTRACT = "crdd-server/workspace-surface/v2";

/** 既知の読取り失敗を例外の文言に依存せず入口へ伝える。 */
export class WorkspaceReadFailure extends Error {
  readonly status: 400 | 404 | 409 | 503;

  constructor(status: WorkspaceReadFailure["status"], reason: string) {
    super(reason);
    this.status = status;
  }
}

/** Workspaceの実行基盤は、対象操作の受付時だけ読み込む。 @trace ARCH-000012 */
export async function prepareWorkspaceOperation(
  input: unknown,
  signal: AbortSignal,
  onDispatch?: () => void,
) {
  if (signal.aborted) return null;
  const {
    executeWorkspace,
    inspectWorkspaceCommand,
    resolveLocalWorkspaceAccess,
  } = await import("./workspace.ts");
  if (signal.aborted) return null;
  const command = inspectWorkspaceCommand(input);
  return command
    ? {
        command,
        executeWorkspace: async (
          ...args: Parameters<typeof executeWorkspace>
        ) => {
          signal.throwIfAborted();
          onDispatch?.();
          return executeWorkspace(...args);
        },
        resolveLocalWorkspaceAccess,
      }
    : null;
}
/** WorkspaceのOwnerを読み込む前に使う、通信横断の読み取り区分。 */
export function isWorkspaceRead(operation: string): boolean {
  return ["list", "get", "inspect"].includes(operation);
}

/** REST文書とMCP Toolの、操作を決めた後の公開入力欄。 @trace ARCH-000012 */
export function workspaceInputSchema(operation: string) {
  const actions: Record<string, string[]> = {
    list: ["cursor", "limit"],
    get: [],
    inspect: ["path"],
    create: [
      "baseBranch",
      "baseCommit",
      "name",
      "acceptUncommittedChangesExcluded",
    ],
    select: [],
    rename: ["name"],
    hold: ["until"],
    discard: ["expectedHead", "discardChanges"],
    merge: ["sourceCommit"],
  };
  const keys = [
    "repositoryId",
    "projectId",
    ...(operation === "list" ? [] : ["queueId", "workspaceId"]),
    ...(!["list", "get", "inspect", "merge"].includes(operation)
      ? ["expectedGeneration"]
      : []),
    ...(actions[operation] ?? []),
  ];
  const string = { type: "string" };
  const nullable = <T extends object>(schema: T) => ({
    anyOf: [schema, { type: "null" }],
  });
  const resourceId = { ...string, pattern: RESOURCE_ID.source };
  const workspaceId = { ...string, pattern: UUID.source };
  const objectId = { ...string, pattern: GIT_OBJECT_ID.source };
  const fields: Readonly<Record<string, object>> = {
    repositoryId: resourceId,
    projectId: resourceId,
    queueId: resourceId,
    workspaceId,
    expectedGeneration:
      operation === "create"
        ? { type: "integer", const: 0 }
        : { type: "integer", minimum: 0, maximum: Number.MAX_SAFE_INTEGER },
    limit: { type: "integer", minimum: 1, maximum: 50 },
    cursor: nullable({ ...string, maxLength: 1024 }),
    name: nullable(string),
    until: nullable(string),
    baseCommit: objectId,
    expectedHead: objectId,
    sourceCommit: objectId,
    acceptUncommittedChangesExcluded: {
      type: "boolean",
      description:
        "未コミット変更は引き継がれないことを利用者が了承した場合だけtrue。変更があり未了承ならworkspace_creation_confirmation_requiredで作成前に停止します。",
    },
    discardChanges: { type: "boolean" },
  };
  const properties = Object.fromEntries(
    keys.map((key) => [key, fields[key] ?? string]),
  );
  return {
    type: "object",
    additionalProperties: false,
    required: keys.filter((key) => key !== "acceptUncommittedChangesExcluded"),
    properties,
  };
}
