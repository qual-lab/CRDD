/**
 * 実行定義の対象解決・入力と実行モデルへの接続。
 * @packageDocumentation
 * @trace ARCH-000008
 * @trace ARCH-000012
 * @trace ARCH-000013
 */

import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import {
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
  readRepositoryRevision,
  registerRepositoryLocalIgnore,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import {
  resolveSharedDevelopmentAccess,
  type SharedAccessSession,
} from "./access.ts";
import {
  readLocalGitPrincipal,
  readLocalManifestBinding,
} from "./repository-scope.ts";

/** サーバーが許可した定義操作と、その初回保存の準備。 @trace ARCH-000012 */
export type DefinitionAccess = ExecutionModelAccess &
  Readonly<{
    readInitialPlanRevision: () => string | null;
    prepareDirectory: () => boolean;
  }>;

/** HTTPのURLにないプロジェクトを、照合済みManifestから搬送する。 @trace ARCH-000012 */
export type ResolvedDefinitionAccess = DefinitionAccess &
  Readonly<{ projectId: string }>;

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
): ResolvedDefinitionAccess | null {
  const result = observeLocalDefinitionAccess(repository, repositoryId, signal);
  return result.status === "ready" ? result.access : null;
}

/** 観測不能と、別の対象または認証できない本人をHTTPで区別する。 */
export function observeLocalDefinitionAccess(
  repository: Repository,
  repositoryId: string,
  signal: AbortSignal,
):
  | { status: "ready"; access: ResolvedDefinitionAccess }
  | { status: "denied" | "unavailable" } {
  if (signal.aborted) return { status: "denied" };
  const root = resolveVerifiedRepositoryRoot(repository);
  if (!root) return { status: "unavailable" };
  const initial = readLocalManifestBinding(root, repositoryId);
  if (initial.status !== "ready")
    return { status: initial.status === "blocked" ? "unavailable" : "denied" };
  const principalId = readLocalGitPrincipal(repository);
  if (!principalId) return { status: "denied" };
  const { projectId } = initial.manifest;
  return {
    status: "ready",
    access: {
      ...createDefinitionAccess(
        repository,
        root,
        principalId,
        (operation, target) =>
          !signal.aborted &&
          (operation === "definition.read" ||
            operation === "definition.write") &&
          target.projectId === projectId &&
          resolveVerifiedRepositoryRoot(repository) === root &&
          initial.isCurrent(),
      ),
      projectId,
    },
  };
}

/** 外部権限の照会は保存ロックの前に完了する。 @trace ARCH-000012 */
export async function resolveSharedDefinitionAccess(
  root: FilesystemStoreRoot,
  session: SharedAccessSession,
  repositoryId: string,
  write: boolean,
  signal: AbortSignal,
): Promise<ResolvedDefinitionAccess | null> {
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
  return {
    ...createDefinitionAccess(
      repository.capability,
      access.ownerRoot,
      session.principal.userId,
      revalidate,
    ),
    projectId: access.projectId,
  };
}

export const definitionReadFields = {
  plan: [],
  objectives: [],
  tasks: ["queueId"],
} as const;

export const definitionWriteFields = {
  initialize: [],
  "plan.save": ["definition"],
  "objective.create": ["expected", "definition"],
  "objective.update": ["objectiveId", "definition"],
  "objective.delete": ["objectiveId"],
  "task.create": ["expected", "definition"],
  "task.update": ["taskId", "definition"],
  "task.delete": ["taskId"],
} as const;

export type ExecutionDefinitionOperation =
  | keyof typeof definitionReadFields
  | keyof typeof definitionWriteFields;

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
    Object.hasOwn(definitionReadFields, command.operation)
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
        { ...input, expectedAbsence: true } as Parameters<
          typeof initializeExecutionState
        >[1],
        access.prepareDirectory,
      );
    case "plan.save": {
      const plan = input as Parameters<typeof savePlan>[1];
      const target = {
        projectId: plan.projectId,
        milestoneId: plan.milestoneId,
      };
      const initialSourceRevision =
        typeof target.projectId === "string" &&
        typeof target.milestoneId === "string" &&
        access.revalidate("definition.write", target)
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
