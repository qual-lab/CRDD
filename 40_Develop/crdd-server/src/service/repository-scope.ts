/**
 * 共有の許可ルートと単体リポジトリの識別を扱う。
 * @packageDocumentation
 * @trace ARCH-000012
 */
import { lstatSync, realpathSync } from "node:fs";
import path from "node:path";
import { readRepositoryManifest } from "@qual-lab/crdd-configuration-model";
import { createLocalPrincipalId } from "@qual-lab/crdd-execution-model";
import {
  type Repository,
  getRepository,
  readGitUser,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";
import { identifyDirectory } from "./identity.ts";

export type RepositoryScope = (directory: string) => boolean;

/** 検証済みリポジトリのGitメールを同じローカル主体へ変換する。 */
export function readLocalGitPrincipal(repository: Repository): string | null {
  const user = readGitUser(repository);
  return user.status === "completed"
    ? createLocalPrincipalId(user.email)
    : null;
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
  const directory = observeDirectory(root);
  const observed = readRepositoryManifest(root);
  if (directory === null || observeDirectory(root) !== directory)
    return {
      status: "blocked" as const,
      reason: "repository_manifest_unavailable" as const,
    };
  if (observed.status === "missing")
    return {
      ...observed,
      isCurrent() {
        return (
          observeDirectory(root) === directory &&
          readRepositoryManifest(root).status === "missing" &&
          observeDirectory(root) === directory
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
      if (observeDirectory(root) !== directory) return false;
      const current = readRepositoryManifest(root);
      return (
        current.status === "ready" &&
        current.identity === observed.identity &&
        observeDirectory(root) === directory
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

function directoryIdentity(directory: string) {
  const stat = lstatSync(directory, { bigint: true });
  return stat.isSymbolicLink() ? null : identifyDirectory(stat);
}

function observeDirectory(directory: string) {
  try {
    return directoryIdentity(directory);
  } catch {
    return null;
  }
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
      const identity = directoryIdentity(root);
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
          directoryIdentity(root) === identity
        );
      });
    } catch {
      return false;
    }
  };
}
