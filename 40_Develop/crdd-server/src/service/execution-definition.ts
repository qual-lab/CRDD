/**
 * 実行定義の対象解決・入力と実行モデルへの接続。
 * @packageDocumentation
 * @trace ARCH-000008
 * @trace ARCH-000012
 * @trace ARCH-000013
 */

import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import {
  createLocalPrincipalId,
  createObjective,
  createTask,
  deleteObjective,
  deleteTask,
  type ExecutionModelAccess,
  ExecutionStorageBlockedError,
  initializeExecutionState,
  queryObjectives,
  queryPlan,
  queryTasks,
  savePlan,
  updateObjective,
  updateTask,
} from "@qual-lab/crdd-execution-model";
import {
  getRepository,
  type Repository,
  readGitUser,
  readRepositoryRevision,
  registerRepositoryLocalIgnore,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import {
  type SharedAccessSession,
  resolveSharedDevelopmentAccess,
} from "./access.ts";
import { readLocalManifestBinding } from "./repository-scope.ts";

/** サーバーが許可した定義操作と、その初回保存の準備。 @trace ARCH-000012 */
export type DefinitionAccess = ExecutionModelAccess &
  Readonly<{
    readInitialPlanRevision: () => string | null;
    prepareDirectory: () => boolean;
  }>;

/**
 * 確定した保存先とサーバー所有の初回準備を定義操作へ渡す。
 * @trace ARCH-000012
 * @precondition 呼出し元が同じRepositoryの認可と正規ディレクトリを確認する。
 */
export function createDefinitionAccess(
  repository: Repository,
  directory: string,
  principalId: string,
  revalidate: ExecutionModelAccess["revalidate"],
): DefinitionAccess {
  return {
    root: { directory },
    principalId,
    readInitialPlanRevision: () =>
      readRepositoryRevision(repository)?.revisionIdentity ?? null,
    prepareDirectory: () => {
      const ignore = registerRepositoryLocalIgnore(repository, ".crdd/");
      if (ignore.status !== "registered")
        throw new ExecutionStorageBlockedError({
          ...ignore,
          reason: "repository_runtime_data_ignore_registration_blocked",
        });
      return true;
    },
    revalidate,
  };
}

/** 起動先の識別子と現在の定義対象を結び付ける。 @trace ARCH-000012 */
export function resolveLocalDefinitionAccess(
  repository: Repository,
  repositoryId: string,
  signal: AbortSignal,
): DefinitionAccess | null {
  if (signal.aborted) return null;
  const root = resolveVerifiedRepositoryRoot(repository);
  if (!root) return null;
  const initial = readLocalManifestBinding(root, repositoryId);
  if (initial.status !== "ready") return null;
  const gitUser = readGitUser(repository);
  const principalId =
    gitUser.status === "completed"
      ? createLocalPrincipalId(gitUser.email)
      : null;
  if (!principalId) return null;
  return createDefinitionAccess(
    repository,
    root,
    principalId,
    (operation, target) => {
      if (
        signal.aborted ||
        (operation !== "definition.read" && operation !== "definition.write") ||
        target.projectId !== initial.manifest.projectId ||
        resolveVerifiedRepositoryRoot(repository) !== root
      )
        return false;
      return initial.isCurrent();
    },
  );
}

/** 外部権限の照会は保存ロックの前に完了する。 @trace ARCH-000012 */
export async function resolveSharedDefinitionAccess(
  root: FilesystemStoreRoot,
  session: SharedAccessSession,
  repositoryId: string,
  write: boolean,
  signal: AbortSignal,
): Promise<DefinitionAccess | null> {
  const access = await resolveSharedDevelopmentAccess(
    root,
    session,
    repositoryId,
    write,
    signal,
    { reuseOriginConfiguration: true },
  );
  if (!access || signal.aborted) return null;
  const repository = getRepository(access.ownerRoot);
  if (repository.status !== "completed") return null;
  const revalidate: ExecutionModelAccess["revalidate"] = (operation, target) =>
    !signal.aborted &&
    operation === (write ? "definition.write" : "definition.read") &&
    target.projectId === access.projectId &&
    resolveVerifiedRepositoryRoot(repository.capability) === access.ownerRoot &&
    access.authorize();
  return createDefinitionAccess(
    repository.capability,
    access.ownerRoot,
    session.principal.userId,
    revalidate,
  );
}

export const definitionReadFields = {
  plan: [],
  objectives: [],
  tasks: ["queueId"],
} as const;

export const definitionWriteFields = {
  initialize: ["expectedAbsence"],
  "plan.save": ["expected", "definition", "expectedDefinitionHash"],
  "objective.create": ["expected", "definition"],
  "objective.update": [
    "expected",
    "objectiveId",
    "definition",
    "expectedDefinitionHash",
  ],
  "objective.delete": ["expected", "objectiveId", "expectedDefinitionHash"],
  "task.create": ["expected", "definition"],
  "task.update": ["expected", "taskId", "definition", "expectedDefinitionHash"],
  "task.delete": ["expected", "taskId", "expectedDefinitionHash"],
} as const;

type ExecutionDefinitionOperation =
  | keyof typeof definitionReadFields
  | keyof typeof definitionWriteFields;

const definitionBase =
  "/api/repositories/:repositoryId/projects/:projectId/milestones/:milestoneId";

// 一つの定義操作に一つずつHTTPリソースとMCPツールを対応させる。
export const executionDefinitionResources = {
  plan: {
    method: "get",
    path: `${definitionBase}/plan`,
    tool: "crdd.get_execution_plan",
  },
  objectives: {
    method: "get",
    path: `${definitionBase}/objectives`,
    tool: "crdd.list_objectives",
  },
  tasks: {
    method: "get",
    path: `${definitionBase}/tasks`,
    tool: "crdd.list_tasks",
  },
  initialize: {
    method: "post",
    path: `${definitionBase}/definition`,
    tool: "crdd.initialize_execution_definition",
  },
  "plan.save": {
    method: "put",
    path: `${definitionBase}/plan`,
    tool: "crdd.save_execution_plan",
  },
  "objective.create": {
    method: "post",
    path: `${definitionBase}/objectives`,
    tool: "crdd.create_objective",
  },
  "objective.update": {
    method: "patch",
    path: `${definitionBase}/objectives/:objectiveId`,
    tool: "crdd.update_objective",
  },
  "objective.delete": {
    method: "delete",
    path: `${definitionBase}/objectives/:objectiveId`,
    tool: "crdd.delete_objective",
  },
  "task.create": {
    method: "post",
    path: `${definitionBase}/tasks`,
    tool: "crdd.create_task",
  },
  "task.update": {
    method: "patch",
    path: `${definitionBase}/tasks/:taskId`,
    tool: "crdd.update_task",
  },
  "task.delete": {
    method: "delete",
    path: `${definitionBase}/tasks/:taskId`,
    tool: "crdd.delete_task",
  },
} as const satisfies Record<
  ExecutionDefinitionOperation,
  {
    method: "get" | "post" | "put" | "patch" | "delete";
    path: string;
    tool: `crdd.${string}`;
  }
>;

type ExecutionDefinitionInput = Readonly<
  Record<string, unknown> & { projectId: unknown; milestoneId: unknown }
>;

type ExecutionDefinitionCommand = Readonly<{
  operation: ExecutionDefinitionOperation;
  input: ExecutionDefinitionInput;
}>;

/**
 * 通信形式から取り出した操作を、読み書きの区分に従って捕捉する。
 * @responsibility 操作名と必須・余剰fieldの扱いを二つの入口で一致させる。
 * @trace ARCH-000012
 * @boundary 入力の形だけを受付し、値の意味・認可・CASはExecution Modelに委ねる。
 */
export function validateExecutionDefinitionCommand(
  value: unknown,
  mode: "read" | "write",
): ExecutionDefinitionCommand | null {
  const fieldsByOperation: Partial<
    Record<ExecutionDefinitionOperation, readonly string[]>
  > = mode === "read" ? definitionReadFields : definitionWriteFields;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const command = value as Record<string, unknown>;
  if (!Object.hasOwn(command, "operation")) return null;
  const rawOperation = command.operation;
  if (typeof rawOperation !== "string") return null;
  const operation = rawOperation as ExecutionDefinitionOperation;
  const operationFields = Object.hasOwn(fieldsByOperation, operation)
    ? fieldsByOperation[operation]
    : undefined;
  if (!operationFields) return null;
  const allowedFields = [
    "operation",
    "projectId",
    "milestoneId",
    ...operationFields,
  ];
  const receivedFields = Object.keys(command);
  if (
    allowedFields.some(
      (key) =>
        (operation !== "tasks" || key !== "queueId") &&
        !Object.hasOwn(command, key),
    ) ||
    receivedFields.some((key) => !allowedFields.includes(key))
  )
    return null;
  const { operation: _operation, projectId, milestoneId, ...input } = command;
  return { operation, input: { projectId, milestoneId, ...input } };
}

/** 応答の公開直前に、受付時と同じ対象・現在認可・Manifestを必ず照合する。 @trace ARCH-000012 */
export function canPublishDefinitionResult(
  access: DefinitionAccess,
  command: ExecutionDefinitionCommand,
): boolean {
  return access.revalidate(
    executionDefinitionResources[command.operation].method === "get"
      ? "definition.read"
      : "definition.write",
    command.input as Parameters<DefinitionAccess["revalidate"]>[1],
  );
}

/**
 * 通信側が確定した現在認可で、定義操作を一度だけ発行する。
 * @responsibility 操作とExecution Model APIの対応を所有し、結果を再解釈しない。
 * @trace ARCH-000008
 * @trace ARCH-000012
 * @boundary 通信の認可・取消・結果配送を代替しない。
 */
export function executeDefinitionOperation(
  access: DefinitionAccess,
  { operation, input }: ExecutionDefinitionCommand,
): unknown {
  // 型の絞り込みは検査ではない。Execution Modelの検査・認可・CASをそのまま使う。
  switch (operation) {
    case "initialize":
      return initializeExecutionState(
        access,
        input as Parameters<typeof initializeExecutionState>[1],
        access.prepareDirectory,
      );
    case "plan.save": {
      const plan = input as Parameters<typeof savePlan>[1];
      const initialSourceRevision =
        plan.expectedDefinitionHash === null &&
        typeof plan.projectId === "string" &&
        typeof plan.milestoneId === "string" &&
        access.revalidate("definition.write", {
          projectId: plan.projectId,
          milestoneId: plan.milestoneId,
        })
          ? access.readInitialPlanRevision()
          : null;
      return savePlan({ ...access, initialSourceRevision }, plan);
    }
    case "objective.create":
      return createObjective(
        access,
        input as Parameters<typeof createObjective>[1],
      );
    case "objective.update":
      return updateObjective(
        access,
        input as Parameters<typeof updateObjective>[1],
      );
    case "objective.delete":
      return deleteObjective(
        access,
        input as Parameters<typeof deleteObjective>[1],
      );
    case "task.create":
      return createTask(access, input as Parameters<typeof createTask>[1]);
    case "task.update":
      return updateTask(access, input as Parameters<typeof updateTask>[1]);
    case "task.delete":
      return deleteTask(access, input as Parameters<typeof deleteTask>[1]);
    case "plan":
      return queryPlan(access, input as Parameters<typeof queryPlan>[1]);
    case "objectives":
      return queryObjectives(
        access,
        input as Parameters<typeof queryObjectives>[1],
      );
    case "tasks":
      return queryTasks(access, input as Parameters<typeof queryTasks>[1]);
  }
}
