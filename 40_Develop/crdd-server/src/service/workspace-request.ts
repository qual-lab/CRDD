/**
 * HTTPとMCPが共用するWorkspaceの入出力契約。
 * @responsibility 操作と入力形、読取り失敗を表す。
 * @trace ARCH-000012
 * @boundary 通信方式別の受付から専門Ownerへの接続。
 */
import { GIT_OBJECT_ID, RESOURCE_ID, UUID } from "./identity.ts";

/**
 * 公開入力の閉じた操作集合。
 * @responsibility 読取り・固定・採用・終了を別要求にする。
 * @trace ARCH-000004
 * @shape Project／Queue／Workspace IDと確認済み操作値。
 * @invariant Root・Binding・認可関数を含めない。
 * @boundary JSON入力。
 * @security 参照解放の自己申告を受けない。
 * @compatibility 新Workspace専用、旧Bundleの採用契約とは別。
 */
export type WorkspaceCommand =
  | Readonly<{
      operation: "list";
      projectId: string;
      cursor: string | null;
      limit: number;
    }>
  | (Readonly<{ projectId: string; queueId?: string; workspaceId: string }> &
      (
        | { operation: "get" }
        | { operation: "inspect"; path: string }
        | { operation: "merge"; sourceCommit: string }
        | { operation: "rename"; name: string | null }
        | { operation: "hold"; until: string | null }
        | {
            operation: "create";
            baseBranch: string;
            baseCommit: string;
            name: string | null;
            acceptUncommittedChangesExcluded?: boolean;
          }
        | { operation: "select" }
        | { operation: "discard" }
      ));

export type WorkspaceOperation = WorkspaceCommand["operation"];

/** HTTP・MCPで共通の確定Workspace応答。 */
export const WORKSPACE_SURFACE_CONTRACT = "crdd-server/workspace-surface/v2";

/** 既知の読取り失敗を例外の文言に依存せず入口へ伝える。 */
export type WorkspaceObservationReason =
  | "coordinator_workspace_git_unavailable"
  | "coordinator_workspace_state_unavailable"
  | "coordinator_workspace_not_found"
  | "workspace_cursor_invalid"
  | "workspace_cursor_stale"
  | "coordinator_workspace_target_unconfirmed"
  | "coordinator_workspace_target_mismatch"
  | "coordinator_workspace_target_changed";

export class WorkspaceObservationFailure extends Error {
  readonly reason: WorkspaceObservationReason;

  constructor(reason: WorkspaceObservationReason) {
    super(reason);
    this.reason = reason;
  }
}

/** WorkspaceのOwnerを読み込む前に使う、通信横断の読み取り区分。 */
export function isWorkspaceRead(operation: WorkspaceOperation): boolean {
  return ["list", "get", "inspect"].includes(operation);
}

const workspaceOperationFields: Readonly<
  Record<WorkspaceOperation, readonly string[]>
> = {
  list: ["cursor", "limit"],
  get: [],
  inspect: ["path"],
  create: ["baseBranch", "baseCommit", "name"],
  select: [],
  rename: ["name"],
  hold: ["until"],
  discard: [],
  merge: ["sourceCommit"],
};

/** 操作固有の必須入力欄。未知の操作は未定義。 */
export function readWorkspaceOperationFields(
  operation: WorkspaceOperation,
): readonly string[] {
  return workspaceOperationFields[operation];
}

export function isWorkspaceOperation(
  value: unknown,
): value is WorkspaceOperation {
  return (
    typeof value === "string" && Object.hasOwn(workspaceOperationFields, value)
  );
}

/** REST文書とMCP Toolの、操作を決めた後の公開入力欄。 @trace ARCH-000012 */
export function workspaceUsesDestinationQueue(
  operation: WorkspaceOperation,
): boolean {
  return operation === "create" || operation === "select";
}

export function workspaceInputSchema(
  operation: WorkspaceOperation,
  surface: "mcp" | "rest" = "mcp",
) {
  const keys = [
    "repositoryId",
    "projectId",
    ...(isWorkspaceRead(operation) ? [] : ["queueId"]),
    ...(operation === "list" ? [] : ["workspaceId"]),
    ...readWorkspaceOperationFields(operation),
    ...(operation === "create" ? ["acceptUncommittedChangesExcluded"] : []),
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
    limit: { type: "integer", minimum: 1, maximum: 50 },
    cursor: nullable({ ...string, maxLength: 1024 }),
    name: nullable(string),
    until: nullable(string),
    baseCommit: objectId,
    sourceCommit: objectId,
    acceptUncommittedChangesExcluded: {
      type: "boolean",
      description:
        "未コミット変更は引き継がれないことを利用者が了承した場合だけtrue。変更があり未了承ならworkspace_creation_confirmation_requiredで作成前に停止します。",
    },
  };
  const properties = Object.fromEntries(
    keys.map((key) => [key, fields[key] ?? string]),
  );
  return {
    type: "object",
    additionalProperties: false,
    required: keys.filter(
      (key) =>
        key !== "acceptUncommittedChangesExcluded" &&
        (key !== "queueId" ||
          surface === "mcp" ||
          workspaceUsesDestinationQueue(operation)),
    ),
    properties,
  };
}
