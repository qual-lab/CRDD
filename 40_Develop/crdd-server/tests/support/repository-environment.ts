/**
 * Serverの試験で使うリポジトリ環境を、本番と同じVersion Control・設定モデルの公開操作から組み立てる。
 * @packageDocumentation
 * @responsibility Coordinatorの公開入口`createRepositoryEnvironment`へ、Serverの本番の組立て（`src/service/repository.ts`）と同じ観測・読取り操作を同期的に渡す。
 * @trace ARCH-000004
 * @trace ARCH-000012
 * @level IT
 * @scope 実Git・実設定Fileを使うServerの複合試験。
 * @boundary 試験専用。Coordinator・Version Control・設定モデル・AI Adapterの公開入口だけを使い、各Packageの内部と試験補助をimportしない。ローカル除外の登録は明示した場合だけ行う。
 */

import { getModelCatalog } from "@qual-lab/crdd-ai-adapter";
import {
  readCoordinatorConfig,
  readExecutionIntelligenceConfig,
  readNetworkPolicy,
  readRepositoryAiSelection,
  readRepositoryManifest,
} from "@qual-lab/crdd-configuration-model";
import {
  createRepositoryEnvironment,
  type RepositoryEnvironment,
  type RepositoryEnvironmentOperations,
} from "@qual-lab/crdd-coordinator";
import {
  containsRecognizedSecretMaterial,
  containsRecognizedSecretText,
} from "@qual-lab/crdd-execution-model";
import {
  assessWorkspacePlacement,
  getRepository,
  type Repository,
  readRepositoryLocation,
  readRepositoryRevision,
  readRepositorySnapshot,
  resolveVerifiedRepositoryRoot,
  workspaceWorktreeTarget,
} from "@qual-lab/crdd-version-control";
import { initializeServerIsolation } from "../../src/service/repository.ts";
import type { WorkspaceSecretInspection } from "../../src/service/workspace.ts";
import {
  observeLocalWorkAccess,
  prepareRepositoryWorkDirectory,
  type ResolvedWorkAccess,
} from "../../src/session/access.ts";
import { prepareFixtureRecovery } from "./repository-test-directory.ts";

/** 試験の環境の一部の操作を差し替える指定。 */
export type TestEnvironmentOverrides = Readonly<
  Partial<Omit<RepositoryEnvironmentOperations, "directory">>
>;

/** 機密判定を省略せず、作業領域のサービスを直接検証するための正式判定。 */
export const workspaceSecrets: WorkspaceSecretInspection = Object.freeze({
  containsRecognizedSecretMaterial,
  containsRecognizedSecretText,
});

// 同じ参照からは同じ環境を返し、参照の同一性による照合を試験でも保つ。
const environmentsByRepository = new WeakMap<
  Repository,
  RepositoryEnvironment
>();
// 発行した環境から、組立てに使ったRootを引く。
const directoriesByEnvironment = new WeakMap<RepositoryEnvironment, string>();

/**
 * 検証済みの参照からリポジトリ環境を組み立てる。
 * @trace ARCH-000004
 * @input repository: Version Controlの検証済み参照。directory: 組み立てに使う正規Root。overrides: 差し替える操作。
 * @returns 呼出しごとに現在を観測する環境。
 */
export function createTestRepositoryEnvironmentFrom(
  repository: Repository,
  directory: string,
  overrides: TestEnvironmentOverrides = {},
): RepositoryEnvironment {
  return buildTestRepositoryEnvironment(
    directory,
    () => resolveVerifiedRepositoryRoot(repository),
    overrides,
  );
}

/**
 * 組立て時に検証せず、呼出しごとに現在のRootを観測する環境を組み立てる。
 * @trace ARCH-000004
 * @input directory: 対象のディレクトリ。Gitリポジトリでなくてもよい。overrides: 差し替える操作。
 * @returns 検証できない間はRootをnullで返す環境。
 */
export function createObservedTestRepositoryEnvironment(
  directory: string,
  overrides: TestEnvironmentOverrides = {},
): RepositoryEnvironment {
  return buildTestRepositoryEnvironment(
    directory,
    () => {
      const located = getRepository(directory);
      return located.status === "completed"
        ? resolveVerifiedRepositoryRoot(located.capability)
        : null;
    },
    overrides,
  );
}

/**
 * 正規Rootからリポジトリ環境を組み立てる。
 * @trace ARCH-000004
 * @input directory: 正規Root。options.registerIgnore: 本番の`write`準備と同じく`/.crdd/`・`/.crdd-tmp/`（Root固定）のローカル除外を登録するか。options.operations: 差し替える操作。
 * @returns 環境。Rootを検証できない場合や除外を登録できない場合は例外。
 */
export function createTestRepositoryEnvironment(
  directory: string,
  options: Readonly<{
    registerIgnore?: boolean;
    operations?: TestEnvironmentOverrides;
  }> = {},
): RepositoryEnvironment {
  const verified = getRepository(directory);
  if (verified.status !== "completed")
    throw new Error("test_repository_environment_unavailable");
  if (options.registerIgnore)
    prepareRepositoryWorkDirectory(verified.capability, fixtureOwnsRepository);
  return createTestRepositoryEnvironmentFrom(
    verified.capability,
    directory,
    options.operations,
  );
}

/**
 * 検証済みの参照を、同じRootのリポジトリ環境へ変換する。
 * @trace ARCH-000004
 * @input repository: Version Controlの検証済み参照。
 * @returns 同じ参照には同じ環境。Rootを観測できない場合は例外。
 */
export function testEnvironmentOf(
  repository: Repository,
): RepositoryEnvironment {
  const issued = environmentsByRepository.get(repository);
  if (issued) return issued;
  const directory = resolveVerifiedRepositoryRoot(repository);
  if (directory === null)
    throw new Error("test_repository_environment_unavailable");
  const environment = createTestRepositoryEnvironmentFrom(
    repository,
    directory,
  );
  environmentsByRepository.set(repository, environment);
  return environment;
}

/**
 * 本番の環境準備と同じく`/.crdd/`・`/.crdd-tmp/`（Root固定）のローカル除外を登録する。
 * @trace ARCH-000004
 * @input target: 検証済みの参照、またはこの補助が発行した環境。
 * @returns 登録できた場合はtrue。登録できない場合は保存の準備と同じ拒否を投げる。
 */
export function registerTestRepositoryIgnore(
  target: Repository | RepositoryEnvironment,
): true {
  const directory = directoriesByEnvironment.get(
    target as RepositoryEnvironment,
  );
  if (directory === undefined) {
    prepareRepositoryWorkDirectory(target as Repository, fixtureOwnsRepository);
    return true;
  }
  const verified = getRepository(directory);
  if (verified.status !== "completed")
    throw new Error("test_repository_environment_unavailable");
  prepareRepositoryWorkDirectory(verified.capability, fixtureOwnsRepository);
  return true;
}

/** 試験の合成リポジトリは試験自身が作成・所有するため、除外の書込みは常に許す。 */
function fixtureOwnsRepository() {
  return true;
}

function buildTestRepositoryEnvironment(
  directory: string,
  observeRoot: () => string | null,
  overrides: TestEnvironmentOverrides,
): RepositoryEnvironment {
  // 改訂・Commit・Snapshotは、本番と同じく呼出しごとにRootを検証し直してから読む。
  const current = () => {
    const located = getRepository(directory);
    return located.status === "completed" ? located.capability : null;
  };
  const environment = createRepositoryEnvironment({
    directory,
    // 本番の取り出し役と同じく、起動時に確定したHost所在を渡す。差し替えはoverridesで行う。
    isolationSettings: initializeServerIsolation(),
    observeRoot,
    observePlacement: () => {
      const placed = getRepository(directory, "placement");
      return placed.status === "completed" ? placed.placement : null;
    },
    readRevision: () => {
      const capability = current();
      return capability ? readRepositoryRevision(capability) : null;
    },
    readSnapshot: () => readRepositorySnapshot(current()),
    readLocation: ((
      target: string,
      mode?: "placement" | "placement_and_head",
    ) =>
      mode === undefined
        ? readRepositoryLocation(target)
        : readRepositoryLocation(
            target,
            mode,
          )) as RepositoryEnvironmentOperations["readLocation"],
    workspaceTreeDirectory: (workspaceId) =>
      workspaceWorktreeTarget(workspaceId).relativePath,
    assessWorkspace: (workspaceId, purpose) =>
      assessWorkspacePlacement(directory, workspaceId, purpose),
    ...testRepositoryConfigurationReaders(),
    ...overrides,
  });
  directoriesByEnvironment.set(environment, directory);
  return environment;
}

/**
 * 設定モデルの公開読取りを、本番と同じ形でCoordinatorへ渡す。
 * @trace ARCH-000004
 * @returns 呼出しごとに指定Rootの設定を読む五つの読取り操作。
 */
export function testRepositoryConfigurationReaders(): Pick<
  RepositoryEnvironmentOperations,
  | "readManifest"
  | "readNetworkPolicy"
  | "readAiSelection"
  | "readExecutionIntelligenceConfig"
  | "readCoordinatorConfig"
> {
  return {
    readManifest: (root) => {
      const read = readRepositoryManifest(root);
      return read.status === "ready"
        ? {
            status: "ready",
            projectId: read.manifest.projectId,
            identity: read.identity,
          }
        : read;
    },
    readNetworkPolicy: (root) => {
      const read = readNetworkPolicy(root);
      return read.status === "ready"
        ? { status: "ready", allowedHosts: read.policy.allowedHosts }
        : read;
    },
    readAiSelection: (root) =>
      readRepositoryAiSelection(root, getModelCatalog().catalog),
    readExecutionIntelligenceConfig: (root) =>
      readExecutionIntelligenceConfig(root),
    readCoordinatorConfig: (root) => readCoordinatorConfig(root),
  };
}

/**
 * 検証済みの参照から、同じ改訂の間だけ有効な回復入力を作る。
 * @trace ERB-IT-014
 * @input repository: Version Controlの検証済み参照。
 * @returns 回復Writerの入力。Rootまたは改訂を観測できない場合はnull。
 * @boundary 再確認は呼出しごとにVersion Controlで改訂を読み、作成時と同じ実体・改訂の場合だけtrue。
 */
export function prepareRepositoryRecovery(repository: Repository) {
  const directory = resolveVerifiedRepositoryRoot(repository);
  if (!directory) return null;
  const initial = readRepositoryRevision(repository);
  if (!initial) return null;
  return prepareFixtureRecovery(directory, () => {
    const fresh = readRepositoryRevision(repository);
    return (
      fresh !== null &&
      fresh.repositoryForm === initial.repositoryForm &&
      fresh.repositoryIdentity === initial.repositoryIdentity &&
      fresh.repositoryInstanceIdentity === initial.repositoryInstanceIdentity &&
      fresh.revisionIdentity === initial.revisionIdentity
    );
  });
}

/**
 * 単体の公開入口`observeLocalWorkAccess`から、確定した作業の権限だけを取り出す。
 * @trace ARCH-000012
 * @returns 許可された場合の権限。拒否・観測不能は区別せずnull（区別が要る試験は公開入口を直接使う）。
 */
export function readyLocalWorkAccess(
  repository: Repository,
  repositoryId: string,
  signal?: AbortSignal,
): ResolvedWorkAccess | null {
  const observed = observeLocalWorkAccess(repository, repositoryId, signal);
  return observed.status === "ready" ? observed.access : null;
}
