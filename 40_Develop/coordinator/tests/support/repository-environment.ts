/**
 * 試験で使う偽のリポジトリ環境を、試験Repositoryの直接観測と試験が置いた設定Fileから組み立てる。
 * @packageDocumentation
 * @responsibility Coordinatorの公開入口`createRepositoryEnvironment`と同じ参照表・Host所在の取込みへ、Version Control・設定モデルを使わない観測・読取り操作を渡す。Serverの実装はimportしない。
 * @trace ARCH-000004
 * @boundary 試験専用。設定Fileの検査規則（Link・差替え・競合の拒否）は再現せず、Coordinatorが受け取る結果の形（ready／missing／blocked）だけを作る。設定の検査規則は設定モデル自身の試験が所有する。ローカル除外の登録は明示した場合だけ行う。
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  captureIsolationSettings,
  initializeIsolation,
} from "@qual-lab/crdd-docker-isolation";
// 名前空間で読み、実行モデルを代役にする試験でも、この補助を読み込めるようにする。
import * as executionModel from "@qual-lab/crdd-execution-model";
// 本番の公開入口と同じ取込み関数を渡す。environment.tsを読み込むと実行モデルの代役と衝突するため、参照表を直接使う。
import {
  issueRepositoryEnvironment,
  observeEnvironmentRoot,
} from "../../src/lifecycle/capability.ts";
import type {
  AiSelectionRead,
  RepositoryEnvironment,
  RepositoryEnvironmentOperations,
} from "../../src/lifecycle/types.ts";
import {
  checkTestAiSelectionConfig,
  plainRecord,
} from "./ai-selection-config.ts";
import {
  assessTestWorkspace,
  getTestRepository,
  readTestRepositoryLocation,
  readTestRepositoryRevision,
  readTestRepositorySnapshot,
  registerTestRepositoryLocalIgnore,
  resolveTestRepositoryRoot,
  type TestRepository,
  testWorkspaceWorktreeTarget,
} from "./git-repository.ts";

/** 偽環境の一部の操作を試験から差し替える指定。 */
export type TestEnvironmentOverrides = Readonly<
  Partial<Omit<RepositoryEnvironmentOperations, "directory">>
>;

/** 試験の入口が所有するHost設定。Filesystemの観測だけでDockerは起動しない。 */
export function initializeTestIsolationSettings() {
  try {
    const windows = process.platform === "win32";
    const userDataDirectory = windows ? process.env.LOCALAPPDATA : undefined;
    return initializeIsolation({
      ...(windows && { windowsDirectory: process.env.SystemRoot ?? "" }),
      userHomeDirectory: os.userInfo().homedir,
      ...(userDataDirectory && { desktop: { userDataDirectory } }),
    });
  } catch {
    return null;
  }
}

/** 物理設定が必須な試験で使う。観測できない環境を成功にしない。 */
export function requireTestIsolationSettings() {
  const settings = initializeTestIsolationSettings();
  if (!settings) throw Error("test_isolation_settings_unavailable");
  return settings;
}

/**
 * 検証済みの参照からリポジトリ環境を組み立てる。
 * @trace ARCH-000004
 * @input repository: 試験用の検証済み参照。directory: 組み立てに使う正規Root。overrides: 差し替える操作。
 * @returns 呼出しごとに現在を観測する環境。
 */
export function createTestRepositoryEnvironmentFrom(
  repository: TestRepository,
  directory: string,
  overrides: TestEnvironmentOverrides = {},
): RepositoryEnvironment {
  return buildTestRepositoryEnvironment(
    directory,
    () => resolveTestRepositoryRoot(repository),
    overrides,
  );
}

/**
 * 組立て時に検証せず、呼出しごとに現在のRootを観測する環境を組み立てる。
 * @trace ARCH-000004
 * @input directory: 対象のディレクトリ。Gitリポジトリでなくてもよい。overrides: 差し替える操作。
 * @returns 観測できない間はRootをnullで返す環境。
 */
export function createObservedTestRepositoryEnvironment(
  directory: string,
  overrides: TestEnvironmentOverrides = {},
): RepositoryEnvironment {
  return buildTestRepositoryEnvironment(
    directory,
    () => {
      const located = getTestRepository(directory);
      return located.status === "completed"
        ? resolveTestRepositoryRoot(located.capability)
        : null;
    },
    overrides,
  );
}

function buildTestRepositoryEnvironment(
  directory: string,
  observeRoot: () => string | null,
  overrides: TestEnvironmentOverrides,
): RepositoryEnvironment {
  const current = () =>
    getTestRepository(directory).status === "completed" ? directory : null;
  return issueRepositoryEnvironment(
    {
      directory,
      isolationSettings:
        "isolationSettings" in overrides
          ? (overrides.isolationSettings ?? null)
          : initializeTestIsolationSettings(),
      observeRoot,
      observePlacement: () => readTestRepositoryLocation(directory),
      readRevision: () => {
        const root = current();
        return root === null ? null : readTestRepositoryRevision(root);
      },
      readSnapshot: () => readTestRepositorySnapshot(current()),
      readLocation: ((
        target: string,
        mode?: "placement" | "placement_and_head",
      ) =>
        mode === undefined
          ? readTestRepositoryLocation(target)
          : readTestRepositoryLocation(
              target,
              mode,
            )) as RepositoryEnvironmentOperations["readLocation"],
      workspaceTreeDirectory: (workspaceId) =>
        testWorkspaceWorktreeTarget(workspaceId).relativePath,
      assessWorkspace: (workspaceId, purpose) =>
        assessTestWorkspace(directory, workspaceId, purpose),
      ...testRepositoryConfigurationReaders(),
      ...overrides,
    },
    captureIsolationSettings,
  );
}

/**
 * 試験が置いた設定Fileを、Coordinatorが受け取る読取り結果の形へ変換する。
 * @trace ARCH-000004
 * @returns 呼出しごとに指定Rootの`.crdd/config`を読む五つの設定読取り操作。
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
      const read = readConfigFile(root, "repository-manifest.json");
      if (read.status === "missing")
        return Object.freeze({
          status: "missing",
          reason: "repository_manifest_missing",
        });
      if (read.status === "blocked")
        return Object.freeze({
          status: "blocked",
          reason: "repository_manifest_unavailable",
        });
      const value = parseRecord(read.bytes);
      // 版の欄を含む旧形式は、構成モデルと同じく不正として扱う。
      return value &&
        !Object.hasOwn(value, "schema") &&
        typeof value.projectId === "string" &&
        value.projectId.length > 0
        ? Object.freeze({
            status: "ready",
            projectId: value.projectId,
            identity: createHash("sha256").update(read.bytes).digest("hex"),
          })
        : Object.freeze({
            status: "blocked",
            reason: "repository_manifest_invalid",
          });
    },
    readNetworkPolicy: (root) => {
      const read = readConfigFile(root, "network-policy.json");
      if (read.status === "missing")
        return Object.freeze({
          status: "ready",
          allowedHosts: Object.freeze([
            "registry.npmjs.org",
            "pypi.org",
            "files.pythonhosted.org",
          ]),
        });
      if (read.status === "blocked")
        return Object.freeze({
          status: "blocked",
          reason: "network_policy_unavailable",
        });
      const value = parseRecord(read.bytes);
      const hosts = value?.allowedHosts;
      return value !== null &&
        Object.keys(value).length === 1 &&
        Object.hasOwn(value, "allowedHosts") &&
        Array.isArray(hosts) &&
        hosts.length <= 32 &&
        hosts.every((host) => typeof host === "string" && host.length <= 253)
        ? Object.freeze({
            status: "ready",
            allowedHosts: Object.freeze([...(hosts as string[])]),
          })
        : Object.freeze({
            status: "blocked",
            reason: "network_policy_invalid",
          });
    },
    readAiSelection: (root): AiSelectionRead => {
      const read = readConfigFile(root, "ai-selection.json");
      if (read.status === "missing")
        return Object.freeze({
          status: "missing",
          snapshot: null,
          reason: "ai_selection_not_configured",
        });
      if (read.status === "blocked")
        return Object.freeze({
          status: "blocked",
          snapshot: null,
          reason: "ai_selection_read_unconfirmed",
        });
      const value = parseRecord(read.bytes);
      if (!value)
        return Object.freeze({
          status: "blocked",
          snapshot: null,
          reason: "ai_selection_file_invalid",
        });
      const checked = checkTestAiSelectionConfig(value);
      return checked.status === "valid"
        ? Object.freeze({
            status: "available",
            snapshot: checked.value,
            reason: null,
          })
        : Object.freeze({
            status: "blocked",
            snapshot: null,
            reason: "ai_selection_config_invalid",
          });
    },
    readExecutionIntelligenceConfig: (root) =>
      readToolSettings(
        root,
        "execution-intelligence.json",
        [],
        [],
        (value) => ({
          historyRetentionDays: value.historyRetentionDays as number,
        }),
      ),
    readCoordinatorConfig: (root) =>
      readToolSettings(
        root,
        "coordinator.json",
        ["technicalRecordRetentionDays"],
        ["independentReviewRoundLimit"],
        (value) => ({
          independentReviewRoundLimit:
            value.independentReviewRoundLimit === undefined
              ? 3
              : (value.independentReviewRoundLimit as number),
        }),
      ),
  };
}

/**
 * 正規Rootからリポジトリ環境を組み立てる。
 * @trace ARCH-000004
 * @input directory: 正規Root。options.registerIgnore: 利用側の環境準備と同じく`/.crdd/`・`/.crdd-tmp/`（Root固定）のローカル除外を登録するか。options.operations: 差し替える操作。
 * @returns 環境。Rootを検証できない場合や除外を登録できない場合は例外。
 */
export function createTestRepositoryEnvironment(
  directory: string,
  options: Readonly<{
    registerIgnore?: boolean;
    operations?: TestEnvironmentOverrides;
  }> = {},
): RepositoryEnvironment {
  const verified = getTestRepository(directory);
  if (verified.status !== "completed")
    throw new Error("test_repository_environment_unavailable");
  if (options.registerIgnore && !registerTestRepositoryLocalIgnore(directory))
    throw new Error("repository_runtime_data_ignore_registration_blocked");
  return createTestRepositoryEnvironmentFrom(
    verified.capability,
    directory,
    options.operations,
  );
}

// 同じ参照からは同じ環境を返し、参照の同一性による照合を試験でも保つ。
const environmentsByRepository = new WeakMap<object, RepositoryEnvironment>();

/**
 * 試験用の検証済み参照を、同じRootのリポジトリ環境へ変換する。
 * @trace ARCH-000004
 * @input repository: 検証済みの参照。
 * @returns 同じRootの環境。Rootを観測できない場合は例外。
 */
export function testEnvironmentOf(
  repository: TestRepository,
): RepositoryEnvironment {
  const issued = environmentsByRepository.get(repository);
  if (issued) return issued;
  const directory = resolveTestRepositoryRoot(repository);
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
 * 利用側の環境準備と同じく`/.crdd/`・`/.crdd-tmp/`（Root固定）のローカル除外を登録する。
 * @trace ARCH-000004
 * @input target: 検証済みの参照、またはその環境。
 * @returns 登録できた場合はtrue。登録できない場合は保存の準備と同じ拒否を投げる。
 */
export function registerTestRepositoryIgnore(
  target: TestRepository | RepositoryEnvironment,
): true {
  // 発行済みの環境でなければ（nullか例外）、試験用の参照として照合する。
  let observed: string | null = null;
  try {
    observed = observeEnvironmentRoot(target);
  } catch {
    observed = null;
  }
  const directory = observed ?? resolveTestRepositoryRoot(target);
  if (directory === null)
    throw new Error("test_repository_environment_unavailable");
  if (!registerTestRepositoryLocalIgnore(directory))
    throw new executionModel.ExecutionStorageBlockedError({
      status: "blocked",
      reason: "repository_runtime_data_ignore_registration_blocked",
      effectIssued: false,
      effectStateUnknown: false,
      effectConfirmation: "not_issued",
      cleanupConfirmed: true,
      retryAllowed: true,
      recoveryReference: null,
      repositoryPathReported: false,
    });
  return true;
}

/** `.crdd/config`の設定Fileを読む。不存在はmissing、読めない場合はblocked。 */
function readConfigFile(
  root: string | null,
  name: string,
):
  | Readonly<{ status: "ready"; bytes: Buffer }>
  | Readonly<{ status: "missing" }>
  | Readonly<{ status: "blocked" }> {
  if (typeof root !== "string" || !path.isAbsolute(root))
    return { status: "blocked" };
  try {
    return {
      status: "ready",
      bytes: fs.readFileSync(path.join(root, ".crdd", "config", name)),
    };
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT"
      ? { status: "missing" }
      : { status: "blocked" };
  }
}

/** JSONのObjectだけを読む。 */
function parseRecord(bytes: Buffer): Readonly<Record<string, unknown>> | null {
  try {
    return plainRecord(JSON.parse(bytes.toString("utf8")));
  } catch {
    return null;
  }
}

/** ツール設定を読む。不存在は既定値、不正はblocked。保持日数の追加項目は、設定ファイルがあれば必須とする。 */
function readToolSettings<Config>(
  root: string | null,
  name: string,
  requiredDays: readonly string[],
  optional: readonly string[],
  capture: (value: Readonly<Record<string, unknown>>) => Config,
):
  | Readonly<{ status: "ready"; config: Config }>
  | Readonly<{ status: "blocked"; reason: "tool_runtime_config_invalid" }> {
  const blocked = Object.freeze({
    status: "blocked",
    reason: "tool_runtime_config_invalid",
  } as const);
  const read = readConfigFile(root, name);
  if (read.status === "blocked") return blocked;
  const value =
    read.status === "missing"
      ? { historyRetentionDays: 30 }
      : parseRecord(read.bytes);
  const keys = value ? Object.keys(value) : [];
  const days = value?.historyRetentionDays;
  const limit = value?.independentReviewRoundLimit;
  const positiveDays = (candidate: unknown) =>
    typeof candidate === "number" &&
    Number.isSafeInteger(candidate) &&
    candidate > 0;
  if (
    !value ||
    !positiveDays(days) ||
    (read.status !== "missing" &&
      requiredDays.some((key) => !positiveDays(value[key]))) ||
    keys.some(
      (key) =>
        key !== "historyRetentionDays" &&
        !requiredDays.includes(key) &&
        !optional.includes(key),
    ) ||
    (limit !== undefined &&
      (typeof limit !== "number" || !Number.isSafeInteger(limit) || limit < 1))
  )
    return blocked;
  return Object.freeze({
    status: "ready",
    config: Object.freeze(capture(value)),
  });
}
