/**
 * サーバーの巡回対象を現在も確認できるリポジトリだけに限定する。
 * @trace ARCH-000012
 * @boundary 保存や資源を変更せず、起動時の範囲・登録・実体・Originを照合する。
 */
import {
  type FilesystemStoreRoot,
  readRegisteredWorkObservationTargets,
} from "@qual-lab/crdd-access-management";
import {
  readExecutionStorageBinding,
  type scanWorkAttemptProcesses,
} from "@qual-lab/crdd-execution-model";
import {
  getRepository,
  readOriginHttpsRemote,
} from "@qual-lab/crdd-version-control";
import { deriveWorkObservationBinding } from "./identity.ts";
import {
  readLocalManifestBinding,
  type RepositoryScope,
} from "./repository-scope.ts";

type Target = Parameters<typeof scanWorkAttemptProcesses>[0];
type Snapshot = Readonly<{
  targets: readonly Target[];
  isCurrent: () => boolean;
}>;
export type WorkObservationScope = () => Snapshot | null;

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
    const targets: Target[] = [];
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
