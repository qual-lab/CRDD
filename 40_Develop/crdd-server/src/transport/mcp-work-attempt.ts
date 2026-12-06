/**
 * 分割WorkのTask試行とWorkspace登録を共通処理へ接続するMCP Tool。
 * @packageDocumentation
 * @trace ARCH-000012
 * @boundary SDKの閉入力からServerが許可した同じ保存先へ一度だけ渡す。
 */
import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import { getRepository } from "@qual-lab/crdd-version-control";
import {
  GitHostLinkRequired,
  type SharedAccessSession,
} from "../service/access.ts";
import {
  isWorkAttemptRead,
  type ResolvedDefinitionAccess,
  resolveDefinitionRequestAccess,
  type WorkAttemptOperation,
} from "../service/execution-definition.ts";
import {
  GIT_OBJECT_ID,
  RESOURCE_ID_SOURCE,
  UUID,
  UUID_V4,
} from "../service/identity.ts";
import {
  bindLocalMilestoneRepository,
  type MilestoneRepositoryScope,
  readAuthorizedRepositoryMilestone,
} from "../service/project-context.ts";
import {
  executePublicRepositoryAction,
  type LocalRepositoryFilesTarget,
  projectRepositoryActionResult,
  readLocalDirectWorkspaceFiles,
  readSharedWorkspacePushAction,
  readWorkspaceCommitAction,
  readWorkspaceIndexAction,
  workspaceCommitMessageSchema,
  workspaceIndexPathSchema,
} from "../service/repository.ts";
import {
  executeServerWorkDecision,
  prepareWorkAttemptReply,
  prepareWorkDefinitionReply,
  type WorkAttemptRuns,
} from "../service/work-attempt-execution.ts";
import {
  type WorkspaceDiffComparison,
  workspaceDiffFields,
  workspaceRegistrationFields,
  workspaceRegistrationRequired,
} from "../service/workspace-request.ts";
import { protocolComplete, protocolError } from "./mcp-protocol.ts";
import type { McpResponse, McpToolCall } from "./mcp-types.ts";
import {
  MCP_WORK_ATTEMPT_TOOLS,
  MCP_WORK_DEFINITION_TOOLS,
  MCP_WORKSPACE_TOOLS,
  milestoneReads,
  readWorkDecisionCommand,
  readWorkDecisionListQuery,
  workDecisionListFields,
  workDecisionReadTools,
  workDecisionRequestDescription,
  workDecisionWriteRoutes,
  workDefinitionFields,
  workDefinitionPatchFields,
  workMilestoneFilter,
  workspaceIgnorePatternSchema,
  workTaskPrerequisites,
} from "./operation-catalog.ts";
import { workAttemptResult, workTaskDetail } from "./work-attempt-schema.ts";
import {
  projectWorkAttemptOutcome,
  projectWorkDecisionOutcome,
  projectWorkDefinitionOutcome,
} from "./work-outcome.ts";

type ToolOperation = keyof typeof MCP_WORK_ATTEMPT_TOOLS;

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

const titles = {
  startObjective: "Objectiveの調停開始を受け付ける",
  progress: "Objectiveの調停と試行の進捗を取得",
  pauseObjective: "Objectiveの調停を一時停止",
  resumeObjective: "Objectiveの調停を継続",
  endObjective: "Objectiveの調停を終了",
  start: "Taskの実行試行を受け付ける",
  read: "実行試行を取得",
  latest: "最新の実行試行を取得",
  cancel: "実行試行の取消を要求",
} satisfies Record<ToolOperation, string>;
const descriptions = {
  progress:
    "Objectiveの調停状態と今回のTask試行を取得します。元の実行プロセスの中断を確認できた場合はその観測を含みます。成果の達成は判定しません。",
  pauseObjective:
    "新しいTaskの引渡しを一時停止します。すでに引き渡したAttemptは取り消しません。",
  resumeObjective:
    "保存済みの調停から継続を受け付けます。最初のTaskを新しく実行せず、起動の確定は進捗で確認します。",
  endObjective:
    "今回の試行がすべて終端済みの場合だけ調停を終了し、作業領域を解放します。試行の取消や成果の受入は行いません。",
  startObjective:
    "指定のWorkspaceでObjectiveの先頭Taskを待機行列に登録します。先頭の選定はServerが行います。",
  start:
    "Task試行を待機行列へ登録します。単発Taskで同じ作業領域に未引渡しの試行があれば、同じ試行を使用して resumed: true を返します。応答が不明なら再送せず最新の試行を照会してください。",
  read: "指定されたTaskの試行を照会します。保存済みの最終レビューの詳細、または確認できた実行プロセスの中断を含みます。",
  latest:
    "同じTaskの最後の試行を照会します。保存済みの最終レビューの詳細、または確認できた実行プロセスの中断を含みます。要求の再送判定には使いません。",
  cancel: "指定された試行を取り消します。実行中は通知と停止確定を区別します。",
} satisfies Record<ToolOperation, string>;
const id = { type: "string", pattern: `^${RESOURCE_ID_SOURCE}$` };
const workspaceUnconfirmed = {
  status: "unconfirmed",
  reason: "workspace_unavailable",
} as const;

function completeWorkTool(call: McpToolCall, value: object, isError: boolean) {
  return protocolComplete(call.id, {
    content: [{ type: "text", text: JSON.stringify(value) }],
    structuredContent: value,
    isError,
  });
}

const attemptDefinitions = (
  Object.keys(MCP_WORK_ATTEMPT_TOOLS) as ToolOperation[]
).map((operation) => {
  const objective =
    operation === "startObjective" ||
    operation === "progress" ||
    operation === "pauseObjective" ||
    operation === "endObjective" ||
    operation === "resumeObjective";
  const properties = {
    repositoryId: id,
    ...(objective ? { objectiveId: id } : { taskId: id }),
    ...(operation === "start" || operation === "startObjective"
      ? {
          workspaceId: {
            anyOf: [
              { const: "direct" },
              { type: "string", pattern: UUID.source },
            ],
          },
        }
      : operation !== "latest" && !objective
        ? { attemptId: id }
        : {}),
  };
  return {
    name: MCP_WORK_ATTEMPT_TOOLS[operation],
    title: titles[operation],
    description: descriptions[operation],
    annotations: {
      readOnlyHint: isWorkAttemptRead(operation),
      destructiveHint: operation === "cancel",
      idempotentHint: isWorkAttemptRead(operation),
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: Object.keys(properties),
      properties,
    },
    ...((operation === "read" || operation === "latest") && {
      outputSchema: workAttemptResult,
    }),
  };
});
type DefinitionTool = keyof typeof MCP_WORK_DEFINITION_TOOLS;
const pageFields = {
  cursor: id,
  limit: { type: "integer", minimum: 1, maximum: 50 },
  milestoneId: workMilestoneFilter,
};
const definitionTools = {
  listObjectives: {
    title: "登録済みObjectiveの一覧を取得",
    read: true,
    fields: pageFields,
  },
  listTasks: {
    title: "登録済みTaskの一覧を取得",
    read: true,
    fields: pageFields,
  },
  createObjective: {
    title: "Objectiveの定義を登録",
    read: false,
    fields: workDefinitionFields.objective,
  },
  createTask: {
    title: "Taskの定義を登録",
    read: false,
    fields: { ...workDefinitionFields.task, requires: workTaskPrerequisites },
  },
  getObjective: {
    title: "Objectiveの定義を取得",
    read: true,
    fields: { objectiveId: id },
  },
  getTask: { title: "Taskの定義を取得", read: true, fields: { taskId: id } },
  updateObjective: {
    title: "Objectiveの定義を部分更新",
    read: false,
    fields: { objectiveId: id, ...workDefinitionPatchFields.objective },
  },
  updateTask: {
    title: "Taskの定義を部分更新",
    read: false,
    fields: { taskId: id, ...workDefinitionPatchFields.task },
  },
  deleteObjective: {
    title: "Objectiveの定義を削除",
    read: false,
    fields: { objectiveId: id },
  },
  deleteTask: {
    title: "Taskの定義を削除",
    read: false,
    fields: { taskId: id },
  },
} satisfies Record<
  DefinitionTool,
  { title: string; read: boolean; fields: object }
>;

export const workAttemptToolDefinitions = [
  ...attemptDefinitions,
  ...Object.values(milestoneReads).map(({ tool, title, fields }) => ({
    name: tool,
    title,
    description: `${title}します。対象リポジトリのロードマップを読み取り、ObjectiveやTaskの割当は変更しません。`,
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
  ...Object.values(workDecisionWriteRoutes).map(
    ({ operation, tool, title, schema }) => {
      const decisionId =
        operation === "requestDecision"
          ? {}
          : { decisionId: { type: "string", pattern: UUID_V4.source } };
      return {
        name: tool,
        title,
        description:
          operation === "requestDecision"
            ? workDecisionRequestDescription
            : operation === "answerDecision"
              ? "回答を保存します。回答だけでは実行を再開しません。"
              : title,
        annotations: { readOnlyHint: false },
        inputSchema: {
          ...schema,
          properties: { repositoryId: id, ...decisionId, ...schema.properties },
          required: [
            "repositoryId",
            ...Object.keys(decisionId),
            ...schema.required,
          ],
        },
      };
    },
  ),
  ...(["listDecisions", "readDecision"] as const).map((operation) => {
    const list = operation === "listDecisions";
    const title = list ? "判断の一覧を取得" : "判断を取得";
    return {
      name: workDecisionReadTools[operation],
      title,
      description: list
        ? "本人が扱える判断を、対象と状態で絞って取得します。"
        : "本人が扱える判断を、判断IDで取得します。",
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          repositoryId: id,
          ...(list
            ? workDecisionListFields
            : { decisionId: { type: "string", pattern: UUID_V4.source } }),
        },
        required: list ? ["repositoryId"] : ["repositoryId", "decisionId"],
        ...(list && {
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
        }),
      },
    };
  }),
  ...(Object.keys(MCP_WORK_DEFINITION_TOOLS) as DefinitionTool[]).map((key) => {
    const { title, read, fields } = definitionTools[key];
    const paged = key === "listObjectives" || key === "listTasks";
    const destructive = key === "deleteObjective" || key === "deleteTask";
    return {
      name: MCP_WORK_DEFINITION_TOOLS[key],
      title,
      description: paged
        ? `${title}します。ID順に返し、試行・待機行列は含めません。`
        : key === "deleteObjective"
          ? "現在のObjectiveと所属Task・試行を削除します。削除中なら残りを処置します。応答が不明なら自動再送せず、現在の一覧を確認してください。"
          : key === "getTask"
            ? "保存済みのTask定義と、作業領域の指定前に案内できる新規試行の操作を取得します。"
            : `${title}します。`,
      ...(key === "getTask" && { outputSchema: workTaskDetail }),
      annotations: {
        readOnlyHint: read,
        destructiveHint: destructive,
        idempotentHint: read,
      },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: [
          "repositoryId",
          ...(!paged
            ? Object.keys(fields).filter((field) => field !== "requires")
            : []),
        ],
        properties: { repositoryId: id, ...fields },
      },
    };
  }),
  {
    name: MCP_WORKSPACE_TOOLS.list,
    title: "作業領域の一覧を取得",
    description:
      "作業領域のIDと表示名を取得します。実行可否や待機行列の中身は返しません。",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["repositoryId"],
      properties: {
        repositoryId: id,
        cursor: {
          anyOf: [
            { const: "direct" },
            { type: "string", pattern: UUID.source },
          ],
        },
        limit: { type: "integer", minimum: 1, maximum: 50 },
      },
    },
  },
  {
    name: MCP_WORKSPACE_TOOLS.create,
    title: "独立作業領域を作成",
    description:
      "新しい作業領域のID・表示名・Gitの基点を指定します。結果が不明な場合は同じ要求を再送せず、作業領域の一覧を確認してください。",
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["repositoryId", ...workspaceRegistrationRequired],
      properties: { repositoryId: id, ...workspaceRegistrationFields },
    },
  },
  {
    name: MCP_WORKSPACE_TOOLS.delete,
    title: "独立作業領域を削除",
    description:
      "指定された独立作業領域を未コミット変更ごと削除します。作成の中断後も対象を確認できる場合に限り削除できます。削除が中断した場合は同じ操作で続行できます。実行中・受付済み・調停中の作業がある場合は削除しません。",
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["repositoryId", "workspaceId"],
      properties: {
        repositoryId: id,
        workspaceId: workspaceRegistrationFields.workspaceId,
      },
    },
  },
  {
    name: MCP_WORKSPACE_TOOLS.merge,
    title: "登録済み作業領域のコミットをマージ",
    description:
      "指定したコミットを正本にマージします。競合は作業ツリーに残ります。",
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["repositoryId", "workspaceId", "sourceCommit"],
      properties: {
        repositoryId: id,
        workspaceId: workspaceRegistrationFields.workspaceId,
        sourceCommit: { type: "string", pattern: GIT_OBJECT_ID.source },
      },
    },
  },
  ...(["stage", "unstage"] as const).map((kind) => ({
    name: MCP_WORKSPACE_TOOLS[kind],
    title:
      kind === "stage"
        ? "作業領域のファイルをステージ"
        : "作業領域のファイルのステージを解除",
    description:
      "指定した作業領域のGitインデックスにだけ、リポジトリ相対のパスを反映します。コミットやプッシュは行いません。",
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["repositoryId", "workspaceId", "path"],
      properties: {
        repositoryId: id,
        workspaceId: {
          anyOf: [{ const: "direct" }, workspaceRegistrationFields.workspaceId],
        },
        path: workspaceIndexPathSchema,
      },
    },
  })),
  {
    name: MCP_WORKSPACE_TOOLS.commit,
    title: "作業領域のステージ済み変更をコミット",
    description:
      "指定した作業領域でステージ済みの内容だけをコミットします。未ステージの編集とリモートは変更しません。",
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["repositoryId", "workspaceId", "message"],
      properties: {
        repositoryId: id,
        workspaceId: {
          anyOf: [{ const: "direct" }, workspaceRegistrationFields.workspaceId],
        },
        message: workspaceCommitMessageSchema,
      },
    },
  },
  {
    name: MCP_WORKSPACE_TOOLS.push,
    title: "作業領域のpush確認を案内",
    description:
      "対象の作業領域とコミットを確認します。外部送信は行わず、Workbenchで本人が送信先を確認して操作するよう案内します。",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["repositoryId", "workspaceId", "revisionIdentity"],
      properties: {
        repositoryId: id,
        workspaceId: {
          anyOf: [{ const: "direct" }, workspaceRegistrationFields.workspaceId],
        },
        revisionIdentity: { type: "string", pattern: GIT_OBJECT_ID.source },
      },
    },
  },
  ...(["get", "update"] as const).map((kind) => {
    const rename = kind === "update";
    const properties = {
      repositoryId: id,
      workspaceId: {
        anyOf: [{ const: "direct" }, workspaceRegistrationFields.workspaceId],
      },
      ...(rename && { name: workspaceRegistrationFields.name }),
    };
    return {
      name: MCP_WORKSPACE_TOOLS[kind],
      title: rename ? "作業領域を改名" : "作業領域の表示名を取得",
      description: rename
        ? "指定された作業領域の表示名だけを変更します。Gitと待機行列は変えません。"
        : "登録済みの作業領域IDと表示名を返します。",
      annotations: {
        readOnlyHint: !rename,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: Object.keys(properties),
        properties,
      },
    };
  }),
  ...(["changes", "diff", "tree", "file"] as const).map((kind) => {
    const properties = {
      repositoryId: id,
      workspaceId: {
        anyOf: [{ const: "direct" }, workspaceRegistrationFields.workspaceId],
      },
      ...(kind === "diff" && workspaceDiffFields),
      ...(kind === "file" && { path: workspaceIndexPathSchema }),
      ...(kind === "tree" && {
        directory: { type: "string" },
        cursor: { type: "string" },
        ignored: {
          type: "boolean",
          description: "trueでGitが除外した未追跡の名前だけを一覧します。",
        },
      }),
    };
    return {
      name: MCP_WORKSPACE_TOOLS[kind],
      title:
        kind === "changes"
          ? "登録済み作業領域の変更を一覧"
          : kind === "diff"
            ? "登録済み作業領域のファイル差分を取得"
            : kind === "file"
              ? "作業領域のファイル本文を取得"
              : "作業領域のファイルツリーを取得",
      description:
        kind === "changes"
          ? "コミット済み・ステージ済み・未ステージ・未追跡のパスを分けて返します。Directは自身のHEADを基準にします。"
          : kind === "diff"
            ? "Isolationのコミット済みは正本との共通祖先、未コミットは作業領域HEADと比較します。Direct自身とのコミット済み差分はありません。"
            : kind === "file"
              ? "ツリーに載る追跡済み・未追跡ファイルの現在の本文を読みます。.gitと.crddの配下および機密を含む本文は返しません。"
              : "指定した作業領域のディレクトリ直下を最大50件返します。Directoryの省略はルートです。",
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required:
          kind === "tree"
            ? ["repositoryId", "workspaceId"]
            : Object.keys(properties),
        properties,
      },
    };
  }),
  ...(
    [
      [
        "ignoreList",
        "利用者の除外パターンを一覧",
        "作業領域の .gitignore の利用者区画だけを返します。",
      ],
      [
        "ignoreAdd",
        "利用者の除外パターンを追加",
        "利用者区画に1行追加します。標準区画やGitのステージは変更しません。",
      ],
      [
        "ignoreRemove",
        "利用者の除外パターンを削除",
        "利用者区画で完全一致する行だけを削除します。",
      ],
      [
        "ignoreCheck",
        "パスの除外理由を取得",
        "最後に一致した規則と、除外された親ディレクトリがある場合はそのパスを返します。",
      ],
    ] as const
  ).map(([kind, title, description]) => {
    const read = kind === "ignoreList" || kind === "ignoreCheck";
    const properties = {
      repositoryId: id,
      workspaceId: {
        anyOf: [{ const: "direct" }, workspaceRegistrationFields.workspaceId],
      },
      ...(kind === "ignoreCheck" && { path: workspaceIndexPathSchema }),
      ...(!read && { pattern: workspaceIgnorePatternSchema }),
    };
    return {
      name: MCP_WORKSPACE_TOOLS[kind],
      title,
      description,
      annotations: {
        readOnlyHint: read,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: Object.keys(properties),
        properties,
      },
    };
  }),
];

/** 受付・取消は依頼IDではなくTaskとAttemptを引き渡す。 @trace ARCH-000012 */
export async function dispatchWorkAttemptTool(
  call: McpToolCall,
  dependencies: McpWorkAttempts,
  signal: AbortSignal,
  milestoneScope?: MilestoneRepositoryScope,
): Promise<McpResponse> {
  const milestoneRead = Object.values(milestoneReads).find(
    ({ tool }) => tool === call.name,
  );
  if (milestoneRead) {
    if (signal.aborted)
      return protocolError(call.id, -32800, "Request cancelled");
    const args = call.arguments as {
      repositoryId: string;
      milestoneId?: string;
    };
    const result = await readAuthorizedRepositoryMilestone(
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
  const decisionWrite = Object.values(workDecisionWriteRoutes).find(
    ({ tool }) => tool === call.name,
  )?.operation;
  const decisionRead =
    call.name === workDecisionReadTools.listDecisions
      ? "listDecisions"
      : call.name === workDecisionReadTools.readDecision
        ? "readDecision"
        : null;
  const operation = (
    Object.keys(MCP_WORK_ATTEMPT_TOOLS) as ToolOperation[]
  ).find((name) => MCP_WORK_ATTEMPT_TOOLS[name] === call.name);
  const workspaceMutation =
    call.name === MCP_WORKSPACE_TOOLS.create
      ? "create"
      : call.name === MCP_WORKSPACE_TOOLS.delete
        ? "delete"
        : call.name === MCP_WORKSPACE_TOOLS.merge
          ? "merge"
          : call.name === MCP_WORKSPACE_TOOLS.update
            ? "update"
            : null;
  const registrationRead =
    call.name === MCP_WORKSPACE_TOOLS.changes
      ? "changes"
      : call.name === MCP_WORKSPACE_TOOLS.diff
        ? "diff"
        : call.name === MCP_WORKSPACE_TOOLS.tree
          ? "tree"
          : call.name === MCP_WORKSPACE_TOOLS.file
            ? "file"
            : call.name === MCP_WORKSPACE_TOOLS.get
              ? "details"
              : null;
  const indexOperation =
    call.name === MCP_WORKSPACE_TOOLS.stage
      ? "prepare"
      : call.name === MCP_WORKSPACE_TOOLS.unstage
        ? "unprepare"
        : null;
  const ignoreOperation =
    call.name === MCP_WORKSPACE_TOOLS.ignoreList
      ? "list"
      : call.name === MCP_WORKSPACE_TOOLS.ignoreCheck
        ? "check"
        : call.name === MCP_WORKSPACE_TOOLS.ignoreAdd
          ? "add"
          : call.name === MCP_WORKSPACE_TOOLS.ignoreRemove
            ? "remove"
            : null;
  const commitOperation = call.name === MCP_WORKSPACE_TOOLS.commit;
  const sharedPush =
    call.name === MCP_WORKSPACE_TOOLS.push &&
    dependencies.repository.kind === "shared";
  const pushConfirmation =
    call.name === MCP_WORKSPACE_TOOLS.push &&
    dependencies.repository.kind === "local";
  const gitOperation = commitOperation || sharedPush || indexOperation !== null;
  const definitionTool = (
    Object.keys(MCP_WORK_DEFINITION_TOOLS) as DefinitionTool[]
  ).find((key) => MCP_WORK_DEFINITION_TOOLS[key] === call.name);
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
    call.name !== MCP_WORKSPACE_TOOLS.list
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
        ? definitionTools[definitionTool].read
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
    let access: ResolvedDefinitionAccess | null;
    try {
      const observed = scope
        ? await resolveDefinitionRequestAccess(
            scope,
            repositoryId,
            !read,
            signal,
            sharedPush ? "push" : commitOperation ? "commit" : undefined,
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
      const result = await executeServerWorkDecision(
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
      const outcome = projectWorkDecisionOutcome(result, !read);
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
        definition: toolArguments.definition,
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
