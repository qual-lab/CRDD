/**
 * 起動・操作・巡回のリポジトリ対象を現在の実体に結び付ける。
 * @packageDocumentation
 * @responsibility ディレクトリの実体とManifestを観測し、対象の変更を区別する。
 * @trace ARCH-000012
 * @boundary ファイルシステムを観測する。認可の決定や保存・Git書込みは行わない。
 */
import { createHash } from "node:crypto";
import { lstatSync, realpathSync } from "node:fs";
import path from "node:path";
import {
  type FilesystemStoreRoot,
  readRegisteredWorkDispatchTargets,
  readRegisteredWorkObservationTargets,
} from "@qual-lab/crdd-access-management";
import { readRepositoryManifest } from "@qual-lab/crdd-configuration-model";
import {
  createLocalPrincipalId,
  readExecutionStorageBinding,
  type scanWorkAttemptProcesses,
} from "@qual-lab/crdd-execution-model";
import {
  getRepository,
  type Repository,
  readGitUser,
  readOriginHttpsRemote,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";

export type RepositoryScope = (directory: string) => boolean;

type WorkObservationTarget = Parameters<typeof scanWorkAttemptProcesses>[0];
type WorkObservationSnapshot = Readonly<{
  targets: readonly WorkObservationTarget[];
  isCurrent: () => boolean;
}>;
export type WorkObservationScope = () => WorkObservationSnapshot | null;

/** 検証済みリポジトリのGitメールを同じローカル主体へ変換する。 */
export function readLocalGitPrincipal(repository: Repository): string | null {
  const observed = observeLocalGitPrincipal(repository);
  return observed.status === "read" ? observed.principalId : null;
}

/**
 * Git設定を読めたかと、読めた設定から得た本人を分けて返す。
 * メールが未設定・形式不正なら `principalId` はnull（本人を確定できない設定）。読めなければ `unknown`。
 */
export function observeLocalGitPrincipal(
  repository: Repository,
):
  | Readonly<{ status: "read"; principalId: string | null }>
  | Readonly<{ status: "unknown" }> {
  const user = readGitUser(repository);
  return user.status === "completed"
    ? { status: "read", principalId: createLocalPrincipalId(user.email) }
    : { status: "unknown" };
}

/** 単体のWorkspace操作を起動対象と現在のManifestへ結び付ける。 @trace ARCH-000012 ARCH-000017 */
export function resolveLocalWorkspaceAccess(
  repositoryRoot: string,
  repositoryId: string,
  signal: AbortSignal,
) {
  const verified = getRepository(repositoryRoot);
  if (verified.status !== "completed") return null;
  const binding = readLocalManifestBinding(repositoryRoot, repositoryId);
  if (binding.status !== "ready") return null;
  return {
    ownerRoot: repositoryRoot,
    projectId: binding.manifest.projectId,
    authorize: () =>
      !signal.aborted &&
      resolveVerifiedRepositoryRoot(verified.capability) === repositoryRoot &&
      binding.isCurrent(),
  };
}

/** 起動先の対象を確定し、後段が同じManifestかを再確認できるようにする。 */
export function readLocalManifestBinding(
  root: string,
  repositoryId?: string,
  projectId?: string,
) {
  const directory = observeDirectoryIdentity(root);
  const observed = readRepositoryManifest(root);
  if (directory === null || observeDirectoryIdentity(root) !== directory)
    return {
      status: "blocked" as const,
      reason: "repository_manifest_unavailable" as const,
    };
  if (observed.status === "missing")
    return {
      ...observed,
      isCurrent() {
        return (
          observeDirectoryIdentity(root) === directory &&
          readRepositoryManifest(root).status === "missing" &&
          observeDirectoryIdentity(root) === directory
        );
      },
    };
  if (observed.status !== "ready") return observed;
  if (
    (repositoryId !== undefined &&
      observed.manifest.repositoryId !== repositoryId) ||
    (projectId !== undefined && observed.manifest.projectId !== projectId)
  )
    return { status: "target_mismatch" as const };
  return {
    ...observed,
    isCurrent() {
      if (observeDirectoryIdentity(root) !== directory) return false;
      const current = readRepositoryManifest(root);
      return (
        current.status === "ready" &&
        current.identity === observed.identity &&
        observeDirectoryIdentity(root) === directory
      );
    },
  };
}

function isFullyQualified(directory: string): boolean {
  // WindowsのisAbsoluteは現在のドライブに依存する「\folder」も受け入れる。
  return (
    path.isAbsolute(directory) &&
    (process.platform !== "win32" || path.parse(directory).root.length > 1)
  );
}

/** ディレクトリの実体を追跡し、リンクや識別できない実体は受け入れない。 */
export function readDirectoryIdentity(directory: string): string | null {
  const stat = lstatSync(directory, { bigint: true });
  return !stat.isSymbolicLink() && stat.isDirectory() && stat.ino !== 0n
    ? `${stat.dev}:${stat.ino}:${stat.birthtimeNs}`
    : null;
}

/** 観測不能は同じ実体と見なさず、処置を続けられる根拠にはしない。 */
export function observeDirectoryIdentity(directory: string): string | null {
  try {
    return readDirectoryIdentity(directory);
  } catch {
    return null;
  }
}

/** 登録した実体と検証済みOriginを、URL自体を保存せず巡回に結ぶ。 */
export function deriveWorkObservationBinding(
  storageBinding: string,
  origin: string,
) {
  return createHash("sha256")
    .update("crdd-work-observation/v1\0")
    .update(JSON.stringify([storageBinding, origin]))
    .digest("hex");
}

/** 起動時に運用者の許可ルートを固定し、利用時に同じ実体の配下だけを許可する。 */
export function createRepositoryScope(
  inputs: readonly string[],
): RepositoryScope {
  if (!Array.isArray(inputs) || inputs.length === 0 || inputs.length > 32)
    throw new Error("shared_repository_roots_invalid");

  const roots = inputs.map((input) => {
    if (typeof input !== "string" || !isFullyQualified(input))
      throw new Error("shared_repository_roots_invalid");
    try {
      const root = realpathSync.native(input);
      const identity = readDirectoryIdentity(root);
      if (path.relative(path.parse(root).root, root) && identity !== null)
        return { root, identity };
    } catch {
      // 設定元のパスをエラー応答へ転送しない。
    }
    throw new Error("shared_repository_roots_invalid");
  });
  return (directory) => {
    if (!isFullyQualified(directory)) return false;
    try {
      const resolved = realpathSync.native(directory);
      return roots.some(({ root, identity }) => {
        const relative = path.relative(root, resolved);
        if (
          relative === "" ||
          relative === ".." ||
          relative.startsWith(`..${path.sep}`) ||
          path.isAbsolute(relative) ||
          path.join(root, relative) !== resolved
        )
          return false;
        return (
          realpathSync.native(root) === root &&
          readDirectoryIdentity(root) === identity
        );
      });
    } catch {
      return false;
    }
  };
}

export function createLocalWorkObservationScope(
  directory: string,
): WorkObservationScope {
  const binding = readExecutionStorageBinding(directory);
  const manifest = readLocalManifestBinding(directory);
  if (!binding || manifest.status !== "ready") return () => null;
  const isCurrent = () =>
    manifest.isCurrent() &&
    readExecutionStorageBinding(directory, binding) === binding;
  return () =>
    isCurrent()
      ? { isCurrent, targets: [{ directory, binding, isCurrent }] }
      : null;
}

/** 共有Serverの起動時に確定した許可範囲と、現在の登録を両方適用する。 */
export function createSharedWorkObservationScope(
  accessRoot: FilesystemStoreRoot,
  repositoryScope: RepositoryScope,
  serverIsCurrent: () => boolean,
): WorkObservationScope {
  return () => {
    if (!serverIsCurrent()) return null;
    const admitted = readRegisteredWorkObservationTargets(accessRoot);
    if (!admitted) return null;
    const isCurrent = () => serverIsCurrent() && admitted.isCurrent();
    const targets: WorkObservationTarget[] = [];
    for (const {
      directory,
      repositoryId,
      workObservationBinding,
    } of admitted.targets) {
      if (!isCurrent()) return null;
      if (!repositoryScope(directory)) continue;
      try {
        const repository = getRepository(directory, "placement");
        if (
          repository.status !== "completed" ||
          repository.placement.directory !== directory ||
          repository.placement.linked
        )
          continue;
        const binding = readExecutionStorageBinding(directory);
        if (!binding) continue;
        const origin = readOriginHttpsRemote(repository.capability, {
          captureConfiguration: true,
        });
        if (
          !origin ||
          deriveWorkObservationBinding(binding, origin.address) !==
            workObservationBinding
        )
          continue;
        const manifest = readLocalManifestBinding(directory, repositoryId);
        if (manifest.status !== "ready") continue;
        targets.push({
          directory,
          binding,
          isCurrent: () =>
            isCurrent() &&
            repositoryScope(directory) &&
            origin.configurationIsCurrent() &&
            manifest.isCurrent() &&
            readExecutionStorageBinding(directory, binding) === binding,
        });
      } catch {
        // 未確認の登録先を巡回しない。
      }
    }
    return isCurrent() ? { targets, isCurrent } : null;
  };
}

/** 見回りで起こし直す単体の保存先。保存先の初回作成がServerの起動後でも対象にする。 */
export function createLocalWorkDispatchRepositories(
  repository: Repository,
  directory: string,
) {
  return () => {
    if (resolveVerifiedRepositoryRoot(repository) !== directory) return [];
    const manifest = readLocalManifestBinding(directory);
    if (manifest.status !== "ready") return [];
    return [
      {
        repositoryId: manifest.manifest.repositoryId,
        directory,
        source: { kind: "local", repository } as const,
      },
    ];
  };
}

/** 見回りで起こし直す共有の保存先。作業観測の紐付けがない登録も含める。 */
export function createSharedWorkDispatchRepositories(
  accessRoot: FilesystemStoreRoot,
  repositoryScope: RepositoryScope,
  serverIsCurrent: () => boolean,
) {
  return () => {
    if (!serverIsCurrent()) return [];
    const registered = readRegisteredWorkDispatchTargets(accessRoot);
    if (!registered) return [];
    return registered.targets.flatMap(({ repositoryId, directory }) => {
      if (!repositoryScope(directory)) return [];
      try {
        const repository = getRepository(directory, "placement");
        if (
          repository.status !== "completed" ||
          repository.placement.directory !== directory ||
          repository.placement.linked
        )
          return [];
      } catch {
        return [];
      }
      return [
        {
          repositoryId,
          directory,
          source: { kind: "shared", root: accessRoot } as const,
        },
      ];
    });
  };
}
