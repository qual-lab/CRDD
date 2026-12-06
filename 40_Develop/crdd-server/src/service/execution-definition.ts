/**
 * 実行定義の対象解決・入力と実行モデルへの接続。
 * @packageDocumentation
 * @trace ARCH-000008
 * @trace ARCH-000012
 * @trace ARCH-000013
 */

import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import type { WorkDecisionOperation } from "@qual-lab/crdd-coordinator";
import {
  admitAuthorizedWorkAttempt,
  type CaptureWorkAttemptProcess,
  cancelAuthorizedWorkAttempt,
  classifyWorkProcess,
  ExecutionStorageBlockedError,
  endAuthorizedWorkObjective,
  listAuthorizedWorkObjectives,
  listAuthorizedWorkspaces,
  listAuthorizedWorkTasks,
  readAuthorizedWorkAttempt,
  readAuthorizedWorkAttemptDetail,
  readAuthorizedWorkObjectiveProgress,
  readAuthorizedWorkObjectiveResumeTarget,
  readLatestAuthorizedWorkAttemptDetail,
  resumeAuthorizedWorkObjective,
  sameWorkAttemptProcess,
  setAuthorizedWorkObjectivePaused,
  type WorkAttemptProcess,
  type WorkAttemptRequest,
  type WorkDecisionResume,
} from "@qual-lab/crdd-execution-model";
import {
  getRepository,
  observeWorkspacePlacement,
  type Repository,
  registerRepositoryLocalIgnore,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import {
  GitHostLinkRequired,
  resolveSharedDevelopmentAccess,
  type SharedAccessSession,
  type SharedRepositoryTarget,
} from "./access.ts";
import {
  readLocalGitPrincipal,
  readLocalManifestBinding,
} from "./repository-scope.ts";

/** 照合済みの保存先と主体、および初回保存の準備。 @trace ARCH-000012 */
type DefinitionStorageTarget = Readonly<{
  root: Readonly<{ directory: string }>;
  principalId: string;
  prepareDirectory: () => boolean;
}>;

/** HTTPのURLにないプロジェクトを、照合済みManifestから搬送する。 @trace ARCH-000012 */
export type ResolvedDefinitionAccess = DefinitionStorageTarget &
  Readonly<{
    projectId: string;
    sharedTarget?: SharedRepositoryTarget;
    readAdmittedOrigin?: () => string | null;
    publication?: import("./access.ts").SharedPublicationCredential | null;
    commitIdentity?: import("./git-host.ts").GitHostCommitIdentity | null;
    localTargetIsCurrent?: () => boolean;
    authorizeWorkWrite: () => boolean;
    authorizeWorkRead: () => boolean;
    canOfferWorkActions: () => boolean;
  }>;

/** 同じ対象と主体を解決するための入口情報。 @trace ARCH-000012 */
export type DefinitionRequestScope =
  | Readonly<{ kind: "local"; repository: Repository }>
  | Readonly<{
      kind: "shared";
      root: FilesystemStoreRoot;
      session: SharedAccessSession;
    }>;

/**
 * 確定した保存先とサーバー所有の初回準備を定義操作へ渡す。
 * @trace ARCH-000012
 * @precondition 呼出し元が同じRepositoryの認可と正規ディレクトリを確認する。
 */
export function createDefinitionStorageTarget(
  repository: Repository,
  directory: string,
  principalId: string,
): DefinitionStorageTarget {
  return {
    root: { directory },
    principalId,
    prepareDirectory: () => prepareRepositoryWorkDirectory(repository),
  };
}

/** 初回の定義作成と作業領域登録で使う、同じローカルGit除外の準備。 @trace ARCH-000012 */
export function prepareRepositoryWorkDirectory(repository: Repository) {
  const ignore = registerRepositoryLocalIgnore(repository, ".crdd/");
  if (ignore.status !== "registered")
    throw new ExecutionStorageBlockedError({
      ...ignore,
      reason: "repository_runtime_data_ignore_registration_blocked",
    });
  return true;
}

/** 起動先の識別子と現在の定義対象を結び付ける。 @trace ARCH-000012 */
export function resolveLocalDefinitionAccess(
  repository: Repository,
  repositoryId: string,
  signal?: AbortSignal,
): ResolvedDefinitionAccess | null {
  const result = observeLocalDefinitionAccess(repository, repositoryId, signal);
  return result.status === "ready" ? result.access : null;
}

/** 観測不能と、別の対象または認証できない本人をHTTPで区別する。 */
export function observeLocalDefinitionAccess(
  repository: Repository,
  repositoryId: string,
  signal?: AbortSignal,
):
  | { status: "ready"; access: ResolvedDefinitionAccess }
  | { status: "denied" | "unavailable" } {
  if (signal?.aborted) return { status: "denied" };
  const root = resolveVerifiedRepositoryRoot(repository);
  if (!root) return { status: "unavailable" };
  const initial = readLocalManifestBinding(root, repositoryId);
  if (initial.status !== "ready")
    return { status: initial.status === "blocked" ? "unavailable" : "denied" };
  const principalId = readLocalGitPrincipal(repository);
  if (!principalId) return { status: "denied" };
  const { projectId } = initial.manifest;
  const localTargetIsCurrent = () =>
    resolveVerifiedRepositoryRoot(repository) === root && initial.isCurrent();
  const current = () => !signal?.aborted && localTargetIsCurrent();
  return {
    status: "ready",
    access: {
      ...createDefinitionStorageTarget(repository, root, principalId),
      projectId,
      localTargetIsCurrent,
      authorizeWorkWrite: current,
      authorizeWorkRead: current,
      canOfferWorkActions: current,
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
  gitAction?: "push" | "commit",
): Promise<ResolvedDefinitionAccess | null> {
  const access = await resolveSharedDevelopmentAccess(
    root,
    session,
    repositoryId,
    write,
    signal,
    {
      reuseOriginConfiguration: true,
      ...(gitAction === "push" && { admitPublication: true }),
      ...(gitAction === "commit" && { admitCommit: true }),
    },
  );
  if (!access || signal.aborted) return null;
  const repository = getRepository(access.ownerRoot);
  if (repository.status !== "completed")
    throw new Error("execution_definition_repository_unavailable");
  const current = () =>
    !signal.aborted &&
    resolveVerifiedRepositoryRoot(repository.capability) === access.ownerRoot &&
    access.authorize();
  return {
    ...createDefinitionStorageTarget(
      repository.capability,
      access.ownerRoot,
      session.principal.userId,
    ),
    projectId: access.projectId,
    ...(gitAction === "push" && { publication: access.publication }),
    ...(gitAction === "commit" && { commitIdentity: access.commitIdentity }),
    ...(access.readAdmittedOrigin && {
      readAdmittedOrigin: access.readAdmittedOrigin,
    }),
    sharedTarget: {
      ownerRoot: access.ownerRoot,
      projectId: access.projectId,
      repositoryBindingId: access.repositoryBindingId,
      gitHostRepositoryIdentity: access.gitHostRepositoryIdentity,
    },
    authorizeWorkWrite: () => write && current(),
    authorizeWorkRead: () => !write && current(),
    // Read requests may display a capability without acquiring write authority.
    canOfferWorkActions: () => access.canWrite && current(),
  };
}

/** 許可、明示拒否、観測不能を通信方式とは独立して区別する。 @trace ARCH-000012 */
export async function resolveDefinitionRequestAccess(
  scope: DefinitionRequestScope,
  repositoryId: string,
  write: boolean,
  signal: AbortSignal,
  gitAction?: "push" | "commit",
) {
  if (scope.kind === "local")
    return observeLocalDefinitionAccess(scope.repository, repositoryId, signal);
  try {
    const access = await resolveSharedDefinitionAccess(
      scope.root,
      scope.session,
      repositoryId,
      write,
      signal,
      gitAction,
    );
    return access
      ? ({ status: "ready", access } as const)
      : ({ status: "denied" } as const);
  } catch (error) {
    if (error instanceof GitHostLinkRequired) throw error;
    return { status: "unavailable" } as const;
  }
}

/** 分割Workの定義操作を同じ認可で扱う。旧領域へフォールバックしない。 @trace ARCH-000012 */
export async function executeWorkDefinitionOperation(
  access: ResolvedDefinitionAccess,
  operation: Readonly<
    | { kind: "create"; definition: unknown }
    | { kind: "list"; limit: number; cursor?: string; milestoneId?: string }
    | {
        kind: "listTasks";
        limit: number;
        cursor?: string;
        milestoneId?: string;
      }
    | { kind: "listWorkspaces"; limit: number; cursor?: string }
    | { kind: "read"; resource: "task" | "objective"; id: string }
    | { kind: "delete"; resource: "task" | "objective"; id: string }
    | {
        kind: "update";
        resource: "task" | "objective";
        id: string;
        definition: unknown;
      }
  >,
  canOfferTaskStart?: () => boolean,
) {
  const authority = {
    root: access.root,
    principalId: access.principalId,
    revalidate:
      operation.kind === "read" ||
      operation.kind === "list" ||
      operation.kind === "listTasks" ||
      operation.kind === "listWorkspaces"
        ? access.authorizeWorkRead
        : access.authorizeWorkWrite,
  };
  if (operation.kind === "list")
    return listAuthorizedWorkObjectives(
      authority,
      operation,
      access.canOfferWorkActions,
    );
  if (operation.kind === "listTasks")
    return listAuthorizedWorkTasks(authority, operation);
  if (operation.kind === "listWorkspaces")
    return listAuthorizedWorkspaces(authority, operation);
  const {
    deleteRepositoryWorkDefinition,
    createRepositoryWorkDefinition,
    getRepositoryWorkDefinition,
    updateRepositoryWorkDefinition,
  } = await import("@qual-lab/crdd-coordinator");
  if (operation.kind === "delete")
    return deleteRepositoryWorkDefinition(
      authority,
      operation.resource,
      operation.id,
    );
  if (operation.kind === "update")
    return updateRepositoryWorkDefinition(
      authority,
      operation.resource,
      operation.id,
      operation.definition,
    );
  return operation.kind === "read"
    ? getRepositoryWorkDefinition(
        authority,
        operation.resource,
        operation.id,
        canOfferTaskStart,
      )
    : createRepositoryWorkDefinition(
        authority,
        operation.definition,
        access.prepareDirectory,
      );
}

/** 判断の読み取りと書き込みを、RESTとMCPで同じ権限に結び付ける。 @trace ARCH-000012 */
export function isWorkDecisionRead(kind: WorkDecisionOperation["kind"]) {
  return kind === "list" || kind === "read";
}

/** 保存した判断を返す直前にも、同じ対象への権限を確認する。 @trace ARCH-000012 */
export async function executeWorkDecisionOperation(
  access: ResolvedDefinitionAccess,
  operation: WorkDecisionOperation,
  onResumeQueued?: (receipt: WorkDecisionResume) => void,
) {
  const read = isWorkDecisionRead(operation.kind);
  const current = read ? access.authorizeWorkRead : access.authorizeWorkWrite;
  const denied = { status: "blocked", reason: "not_authorized" } as const;
  if (!current()) return denied;
  const { executeRepositoryWorkDecision } = await import(
    "@qual-lab/crdd-coordinator"
  );
  if (!current()) return denied;
  const result = executeRepositoryWorkDecision(
    { root: access.root, principalId: access.principalId, revalidate: current },
    operation,
    {
      canQueue: onResumeQueued !== undefined,
      onQueued: (receipt) => onResumeQueued?.(receipt),
    },
  );
  return current()
    ? result
    : read
      ? denied
      : ({ status: "unconfirmed" } as const);
}

export type WorkAttemptOperation =
  | Readonly<{ kind: "progress"; objectiveId: string }>
  | Readonly<{ kind: "endObjective"; objectiveId: string }>
  | Readonly<{ kind: "pauseObjective"; objectiveId: string }>
  | Readonly<{ kind: "resumeObjective"; objectiveId: string }>
  | Readonly<{ kind: "latest"; taskId: string }>
  | Readonly<{ kind: "admit"; input: WorkAttemptRequest }>
  | Readonly<{ kind: "read"; taskId: string; attemptId: string }>
  | Readonly<{ kind: "cancel"; taskId: string; attemptId: string }>;

/** 試行の読み取りと書き込みを入口のURLやTool名に依存せず区別する。 @trace ARCH-000012 */
export function isWorkAttemptRead(kind: string) {
  return kind === "read" || kind === "latest" || kind === "progress";
}

async function readWithWorkInterruption<T extends { status: string }>(
  read: (capture: CaptureWorkAttemptProcess) => T,
  current: () => boolean,
  wasObserved?: (candidate: WorkAttemptProcess) => boolean,
): Promise<{
  result:
    | T
    | Readonly<{
        status: "blocked";
        reason: "not_authorized" | "storage_unavailable";
      }>;
  interrupted?: Readonly<{ taskId: string; attemptId: string }>;
}> {
  const pending: { candidate?: WorkAttemptProcess } = {};
  const result = read((candidate) => {
    pending.candidate = candidate;
  });
  const original = pending.candidate;
  if (!original || result.status !== "available") return { result };
  let interrupted = false;
  if (current()) {
    try {
      interrupted = wasObserved?.(original) === true;
      if (!interrupted) {
        const { observeExecutionProcess } = await import(
          "@qual-lab/crdd-coordinator"
        );
        if (current() && original.storageIsCurrent())
          interrupted =
            classifyWorkProcess(
              original.process,
              await observeExecutionProcess(original.process.pid),
            ) === "interrupted";
      }
    } catch {
      // OSや保存先の観測不能を中断と断定しない。
    }
  }
  if (!current())
    return { result: { status: "blocked", reason: "not_authorized" } as const };
  if (!original.storageIsCurrent())
    return {
      result: { status: "blocked", reason: "storage_unavailable" } as const,
    };
  if (!interrupted) return { result };
  const confirmed: { candidate?: WorkAttemptProcess } = {};
  const fresh = read((candidate) => {
    confirmed.candidate = candidate;
  });
  const matching = confirmed.candidate;
  return {
    result: fresh,
    ...(fresh.status === "available" &&
      matching &&
      sameWorkAttemptProcess(original, matching) &&
      original.storageIsCurrent() && {
        interrupted: { taskId: matching.taskId, attemptId: matching.attemptId },
      }),
  };
}

const workspaceAdmissionUnavailable = {
  status: "blocked",
  reason: "workspace_unavailable",
} as const;

function captureWorkspaceAdmission(
  placement: ReturnType<typeof observeWorkspacePlacement>,
) {
  let changed = false;
  return {
    check: () => {
      if (!changed) changed = placement?.canStillAdmit() !== true;
      return !changed;
    },
    changed: () => changed,
  };
}

/** 受付・再開・照会の内部入口。応答を実行先の起動確認として扱わない。 @trace ARCH-000012 */
export async function executeWorkAttemptOperation(
  access: ResolvedDefinitionAccess,
  operation: WorkAttemptOperation,
  includeActions = false,
  hasExecutionOwner = false,
  isLiveAttempt?: (attempt: { taskId: string; attemptId: string }) => boolean,
  currentRead?: () => boolean,
  wasInterruptionObserved?: (candidate: WorkAttemptProcess) => boolean,
) {
  const read = isWorkAttemptRead(operation.kind);
  const current = read
    ? (currentRead ?? access.authorizeWorkRead)
    : access.authorizeWorkWrite;
  const authority = {
    root: access.root,
    principalId: access.principalId,
    revalidate: current,
  };
  if (!current())
    return { status: "blocked", reason: "not_authorized" } as const;
  const projectActions = includeActions ? () => true : undefined;
  if (operation.kind === "endObjective") {
    const result = endAuthorizedWorkObjective(authority, operation.objectiveId);
    return result.status === "ended"
      ? ({ status: "saved", state: "ended" } as const)
      : result.status === "queued" || result.status === "continued"
        ? ({ status: "unconfirmed" } as const)
        : result;
  }
  if (operation.kind === "pauseObjective") {
    const result = setAuthorizedWorkObjectivePaused(
      authority,
      operation.objectiveId,
      true,
    );
    return result.status === "saved"
      ? ({ status: "saved", state: "paused" } as const)
      : result;
  }
  if (operation.kind === "resumeObjective") {
    const target = readAuthorizedWorkObjectiveResumeTarget(
      authority,
      operation.objectiveId,
    );
    if (target.status !== "available") return target;
    if (!target.value)
      return { status: "blocked", reason: "objective_inactive" } as const;
    const { coordination, previous, activeOnly } = target.value;
    if (activeOnly && !isLiveAttempt?.(previous))
      return { status: "unconfirmed" } as const;
    const placement = await Promise.resolve(
      observeWorkspacePlacement(
        access.root.directory,
        coordination.workspaceId,
      ),
    );
    if (!current())
      return { status: "blocked", reason: "not_authorized" } as const;
    const admission = captureWorkspaceAdmission(placement);
    if (!placement || !admission.check()) return workspaceAdmissionUnavailable;
    const result = resumeAuthorizedWorkObjective(
      authority,
      coordination,
      previous,
      activeOnly,
      () =>
        admission.check() &&
        (!activeOnly || isLiveAttempt?.(previous) === true),
    );
    if (
      result.status === "blocked" &&
      result.reason !== "not_authorized" &&
      admission.changed()
    )
      return workspaceAdmissionUnavailable;
    if (result.status === "queued" || result.status === "continued")
      return {
        status: "objective_continuation_saved",
        ...(activeOnly && { activeOnly: true }),
        coordination,
        workspaceIsCurrent: placement.directoryIsCurrent,
        ...(result.status === "queued" && {
          requestedAttempt: {
            taskId: result.taskId,
            attemptId: result.attemptId,
          },
        }),
      } as const;
    return result.status === "ended"
      ? ({ status: "unconfirmed" } as const)
      : result;
  }
  if (operation.kind === "progress") {
    const { result, interrupted } = await readWithWorkInterruption(
      (capture) =>
        readAuthorizedWorkObjectiveProgress(
          authority,
          operation.objectiveId,
          projectActions,
          hasExecutionOwner,
          capture,
        ),
      current,
      wasInterruptionObserved,
    );
    if (result.status !== "available" || !interrupted) return result;
    return {
      ...result,
      value: {
        ...result.value,
        ...(result.value.availableActions && {
          availableActions: result.value.availableActions.filter(
            (action) => action !== "resume",
          ),
        }),
        tasks: result.value.tasks.map((task) =>
          task.taskId === interrupted.taskId &&
          task.attempt?.state === "dispatching" &&
          task.attempt.attemptId === interrupted.attemptId
            ? {
                ...task,
                attempt: {
                  ...task.attempt,
                  executionObservation: "interrupted" as const,
                },
              }
            : task,
        ),
      },
    };
  }
  if (operation.kind === "read" || operation.kind === "latest") {
    const { result, interrupted } = await readWithWorkInterruption(
      (capture) =>
        operation.kind === "read"
          ? readAuthorizedWorkAttemptDetail(
              authority,
              operation.taskId,
              operation.attemptId,
              projectActions,
              hasExecutionOwner,
              capture,
            )
          : readLatestAuthorizedWorkAttemptDetail(
              authority,
              operation.taskId,
              projectActions,
              hasExecutionOwner,
              capture,
            ),
      current,
      wasInterruptionObserved,
    );
    if (result.status !== "available" || !interrupted) return result;
    return {
      ...result,
      value: {
        ...result.value,
        ...(result.value.availableActions && { availableActions: [] }),
        executionObservation: "interrupted" as const,
      },
    };
  }
  const attempt =
    operation.kind !== "admit"
      ? readAuthorizedWorkAttempt(
          authority,
          operation.taskId,
          operation.attemptId,
        )
      : null;
  if (attempt && attempt.status !== "available") return attempt;
  const workspaceId =
    operation.kind === "admit"
      ? operation.input.workspaceId
      : attempt?.value.workspaceId;
  if (!workspaceId)
    return { status: "blocked", reason: "workspace_unavailable" } as const;
  if (operation.kind === "cancel")
    return cancelAuthorizedWorkAttempt(authority, {
      taskId: operation.taskId,
      attemptId: operation.attemptId,
      workspaceId,
    });
  // 同期の配置観測後、保存へ移る前の取消・認可の確認境界を保つ。
  const placement = await Promise.resolve(
    observeWorkspacePlacement(
      access.root.directory,
      workspaceId,
      operation.input.kind === "task" ? "standalone_task" : "coordination",
    ),
  );
  if (!current())
    return { status: "blocked", reason: "not_authorized" } as const;
  const admission = captureWorkspaceAdmission(placement);
  if (!placement || !admission.check()) return workspaceAdmissionUnavailable;
  const result = admitAuthorizedWorkAttempt(
    authority,
    operation.input.kind === "task" && placement.mergeConflictPaths
      ? { ...operation.input, standaloneOnly: true }
      : operation.input,
    admission.check,
  );
  return result.status === "blocked" &&
    result.reason !== "not_authorized" &&
    admission.changed()
    ? workspaceAdmissionUnavailable
    : result;
}
