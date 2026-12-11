/**
 * 起動先または共有受付で確認済みのリポジトリと主体を実行操作へ結び付ける。
 * @responsibility 保存先の実体と現在の権限を確認し、初回の保存準備は操作へ委ねる。
 * @trace ARCH-000012
 * @boundary ローカルの対象照合と共有セッションの認可。処置自体は各操作が所有する。
 */

import fs from "node:fs";
import path from "node:path";
import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import {
  ExecutionStorageBlockedError,
  type WorkRequester,
} from "@qual-lab/crdd-execution-model";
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
import {
  observeDirectoryIdentity,
  readLocalGitPrincipal,
  readLocalManifestBinding,
} from "./scope.ts";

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
    /** 受付で試行とObjectiveに保存する開始者。 */
    requester: WorkRequester;
    sharedTarget?: SharedRepositoryTarget;
    readAdmittedOrigin?: () => string | null;
    publication?:
      | import("../session/access.ts").SharedPublicationCredential
      | null;
    commitIdentity?: import("../git-host/host.ts").GitHostCommitIdentity | null;
    localTargetIsCurrent?: () => boolean;
    /**
     * 確認済みのルート・`.git`の実体とManifestが変わっていないことだけを見る軽い確認。
     * Git配置の全走査はしない。保存I/Oの各段で使い、境界では `localTargetIsCurrent` を使う。
     */
    localTargetIsUnchanged?: () => boolean;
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

/** `.git` の実体（ディレクトリまたはworktreeのファイル）を識別する。リンクと観測不能はnull。 */
function observeGitEntryIdentity(root: string): string | null {
  try {
    const entry = fs.lstatSync(path.join(root, ".git"), { bigint: true });
    if (entry.isSymbolicLink() || !(entry.isDirectory() || entry.isFile()))
      return null;
    return [
      entry.isDirectory() ? "directory" : "file",
      entry.dev,
      entry.ino,
      entry.birthtimeNs,
    ].join(":");
  } catch {
    return null;
  }
}

/**
 * 単体で作業領域を使えない理由。ManifestとGitのメールは、CRDDを使う前に利用者が整える。
 * @trace ARCH-000012
 */
export type LocalWorkAccessDenial =
  | "repository_manifest_missing"
  | "git_principal_unavailable";

/** 観測不能と、別の対象または認証できない本人をHTTPで区別する。 */
export function observeLocalWorkAccess(
  repository: Repository,
  repositoryId: string,
  signal?: AbortSignal,
):
  | { status: "ready"; access: ResolvedWorkAccess }
  | { status: "denied"; reason?: LocalWorkAccessDenial }
  | { status: "unavailable" } {
  if (signal?.aborted) return { status: "denied" };
  const root = resolveVerifiedRepositoryRoot(repository);
  if (!root) return { status: "unavailable" };
  const initial = readLocalManifestBinding(root, repositoryId);
  if (initial.status === "missing")
    return { status: "denied", reason: "repository_manifest_missing" };
  if (initial.status !== "ready")
    return { status: initial.status === "blocked" ? "unavailable" : "denied" };
  const principalId = readLocalGitPrincipal(repository);
  if (!principalId)
    return { status: "denied", reason: "git_principal_unavailable" };
  const { projectId } = initial.manifest;
  const localTargetIsCurrent = () =>
    resolveVerifiedRepositoryRoot(repository) === root && initial.isCurrent();
  // 識別を確認済みのルートに結び付ける。取れなければ軽い確認は常に失敗する。
  const rootIdentity = observeDirectoryIdentity(root);
  const gitIdentity = observeGitEntryIdentity(root);
  const localTargetIsUnchanged = () =>
    rootIdentity !== null &&
    gitIdentity !== null &&
    observeDirectoryIdentity(root) === rootIdentity &&
    observeGitEntryIdentity(root) === gitIdentity &&
    initial.isCurrent();
  const current = () => !signal?.aborted && localTargetIsCurrent();
  return {
    status: "ready",
    access: {
      ...createWorkStorageTarget(repository, root, principalId),
      projectId,
      requester: { kind: "local", principalId },
      localTargetIsCurrent,
      localTargetIsUnchanged,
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
    requester: {
      kind: "shared",
      principalId: session.principal.userId,
      accountBindingId: session.principal.accountBindingId,
      repositoryBindingId: access.repositoryBindingId,
    },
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
  listenerIsCurrent?: () => boolean,
) {
  const bindListener = (access: ResolvedWorkAccess): ResolvedWorkAccess =>
    listenerIsCurrent
      ? {
          ...access,
          authorizeWorkWrite: () =>
            listenerIsCurrent() && access.authorizeWorkWrite(),
          authorizeWorkRead: () =>
            listenerIsCurrent() && access.authorizeWorkRead(),
          canOfferWorkActions: () =>
            listenerIsCurrent() && access.canOfferWorkActions(),
        }
      : access;
  if (listenerIsCurrent && !listenerIsCurrent())
    return { status: "denied", reason: undefined } as const;
  if (scope.kind === "local") {
    const observed = observeLocalWorkAccess(
      scope.repository,
      repositoryId,
      signal,
    );
    return observed.status === "ready"
      ? { ...observed, access: bindListener(observed.access) }
      : observed;
  }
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
      ? ({ status: "ready", access: bindListener(access) } as const)
      : ({ status: "denied", reason: undefined } as const);
  } catch (error) {
    if (error instanceof GitHostLinkRequired) throw error;
    return { status: "unavailable" } as const;
  }
}
