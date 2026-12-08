/**
 * 起動先または共有受付で確認済みのリポジトリと主体を実行操作へ結び付ける。
 * @responsibility 保存先の実体と現在の権限を確認し、初回の保存準備は操作へ委ねる。
 * @trace ARCH-000012
 * @boundary ローカルの対象照合と共有セッションの認可。処置自体は各操作が所有する。
 */

import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import { ExecutionStorageBlockedError } from "@qual-lab/crdd-execution-model";
import {
  getRepository,
  type Repository,
  registerRepositoryLocalIgnore,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import {
  GitHostLinkRequired,
  resolveSharedDevelopmentAccess,
  type SharedAccessSession,
  type SharedRepositoryTarget,
} from "../session/access.ts";
import { readLocalGitPrincipal, readLocalManifestBinding } from "./scope.ts";

/** 照合済みの保存先と主体、および初回保存の準備。 @trace ARCH-000012 */
type WorkStorageTarget = Readonly<{
  root: Readonly<{ directory: string }>;
  principalId: string;
  prepareDirectory: () => boolean;
}>;

/** HTTPのURLにないプロジェクトを、照合済みManifestから搬送する。 @trace ARCH-000012 */
export type ResolvedWorkAccess = WorkStorageTarget &
  Readonly<{
    projectId: string;
    sharedTarget?: SharedRepositoryTarget;
    readAdmittedOrigin?: () => string | null;
    publication?:
      | import("../session/access.ts").SharedPublicationCredential
      | null;
    commitIdentity?: import("../git-host/host.ts").GitHostCommitIdentity | null;
    localTargetIsCurrent?: () => boolean;
    authorizeWorkWrite: () => boolean;
    authorizeWorkRead: () => boolean;
    canOfferWorkActions: () => boolean;
  }>;

/** 同じ対象と主体を解決するための入口情報。 @trace ARCH-000012 */
export type WorkRequestScope =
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
export function createWorkStorageTarget(
  repository: Repository,
  directory: string,
  principalId: string,
): WorkStorageTarget {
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
export function resolveLocalWorkAccess(
  repository: Repository,
  repositoryId: string,
  signal?: AbortSignal,
): ResolvedWorkAccess | null {
  const result = observeLocalWorkAccess(repository, repositoryId, signal);
  return result.status === "ready" ? result.access : null;
}

/** 観測不能と、別の対象または認証できない本人をHTTPで区別する。 */
export function observeLocalWorkAccess(
  repository: Repository,
  repositoryId: string,
  signal?: AbortSignal,
):
  | { status: "ready"; access: ResolvedWorkAccess }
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
      ...createWorkStorageTarget(repository, root, principalId),
      projectId,
      localTargetIsCurrent,
      authorizeWorkWrite: current,
      authorizeWorkRead: current,
      canOfferWorkActions: current,
    },
  };
}

/** 外部権限の照会は保存ロックの前に完了する。 @trace ARCH-000012 */
export async function resolveSharedWorkAccess(
  root: FilesystemStoreRoot,
  session: SharedAccessSession,
  repositoryId: string,
  write: boolean,
  signal: AbortSignal,
  gitAction?: "push" | "commit",
): Promise<ResolvedWorkAccess | null> {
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
    ...createWorkStorageTarget(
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

/**
 * ローカルの状態または共有のGitホスト照会から、現在の要求の権限を評価する。
 * 許可・拒否・観測不能を分け、Gitホスト未連携は専用の例外を伝播する。
 * 取消は入口と返す権限の再確認に使う。許可だけで対象を変更しない。
 * @trace ARCH-000012
 */
export async function evaluateWorkRequestPermission(
  scope: WorkRequestScope,
  repositoryId: string,
  write: boolean,
  signal: AbortSignal,
  gitAction?: "push" | "commit",
) {
  if (scope.kind === "local")
    return observeLocalWorkAccess(scope.repository, repositoryId, signal);
  try {
    const access = await resolveSharedWorkAccess(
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
