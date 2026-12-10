/**
 * 実行ホストの操作領域・保存・物理排他・再利用停止を所有する。
 * @responsibility Lockの実体は共通Lockへ任せ、元の試行引渡し、Process世代と回収不明後の不可逆停止を同じ箇所で管理する。
 * @trace ARCH-000004
 * @trace ARCH-000008
 * @trace ARCH-000015
 * @boundary 操作世代の保存は実行モデルへ接続する。共通Lockに自動回復を追加しない。
 */

import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual, types } from "node:util";
import { readExecutionIntelligenceConfig } from "@qual-lab/crdd-configuration-model";
import {
  observeDockerCommandConfigsAbsent,
  removeStoppedDockerCliConfig,
} from "@qual-lab/crdd-docker-isolation";
import type { StoreOptions } from "@qual-lab/crdd-execution-intelligence";
import {
  completeDockerOperationRecord,
  confirmWorkDockerUnissuedPhase,
  readWorkHostDockerClosure,
  type DockerOperationCheckpoint,
  type ExecutionOperationRecord,
  ExecutionStorageBlockedError,
  isStorageContention,
  type OperationRecord,
  type OperationResources,
  observeDockerOperationRecord,
  observeDockerSettlement,
  observeWorkHostRecord,
  planWorkDockerRecovery,
  type prepareAuthorizedWorkHandoff,
  prepareDockerSettlement,
  type RecordVersion,
  readExecutionStorageBinding,
  registerDockerOperation,
  resumeWorkDockerResourceRecovery,
  resumeWorkDockerUnissuedRecovery,
  resumeWorkHostTerminalRecord,
  retryWhile,
  saveDockerOperationCheckpoint,
  saveDockerOperationNotIssued,
  saveVerifiedDockerHomeRelease,
  saveWorkDockerResourceRecovery,
  saveWorkDockerUnissuedRecovery,
  saveWorkHostRecord,
  STORAGE_CONTENTION,
} from "@qual-lab/crdd-execution-model";
import {
  type AttemptTerminalObservation,
  type CompletionResult,
  readReleasedAttemptReviewSummary,
  verifyAttemptHomeRelease,
  verifyAttemptResourcesClosed,
  verifyReleasedAttemptCompletion,
  type WorkspaceSubmoduleMount,
} from "@qual-lab/crdd-executor";
import {
  acquireLock,
  type Lock,
  type LockReference,
  type LockRequest,
  type LockResult,
} from "@qual-lab/crdd-lock";
import {
  getRepository,
  getRepositoryFromWorkingDirectory,
  type Repository,
  readRepositoryFormat,
  readRepositoryLocation,
  readRepositoryRevision,
  registerRepositoryLocalIgnore,
  resolveVerifiedRepositoryRoot,
  resolveVerifiedRepositoryRootFromWorkingDirectory,
  workspaceWorktreeTarget,
} from "@qual-lab/crdd-version-control";
import { CapabilityLifetime, createCapabilityKind } from "./capability.ts";
import type { BorrowedExecutionTarget } from "./types.ts";
import {
  containsRecognizedSecretMaterial,
  containsRecognizedSecretPathSegment,
  readExecutionCancellation,
  snapshotJsonValue,
} from "./validation.ts";
import { readWorkReviewSummary } from "./work-review.ts";

/** 同じHomeの札はRepositoryに関係なく同じ親DirectoryとBindingを使用する。 */
export function readProviderHomeLockRequest(
  binding: unknown,
  directory: unknown,
): LockRequest | null {
  if (
    typeof directory !== "string" ||
    typeof binding !== "string" ||
    !/^[0-9a-f]{64}$/u.test(binding)
  )
    return null;
  return {
    directory,
    name: `executor.provider-home.${binding}.lock`,
    identity: `provider-home:${binding}`,
  };
}

export function acquireProviderHomeLock(
  binding: unknown,
  directory: unknown,
  acquire: (request: LockRequest) => LockResult = acquireLock,
): LockResult {
  const request = readProviderHomeLockRequest(binding, directory);
  return request ? acquire(request) : invalidTechnicalLockRequest();
}

/** 作成・回復は同じRepositoryと元操作IDで排他する。 @trace ARCH-000008 */
export function readHostOperationLockRequest(
  repository: Repository,
  operationId: unknown,
  confirmedDirectory?: string,
): LockRequest | null {
  const paths =
    typeof operationId === "string" && /^OP-[0-9]{6,}$/u.test(operationId)
      ? confirmedDirectory === undefined
        ? resolveRepositoryExecutionDataPaths(repository)
        : resolveRepositoryExecutionDataPathsFromValidatedRoot(
            confirmedDirectory,
          )
      : null;
  if (!paths) return null;
  return {
    directory: paths.locks,
    name: `coordinator.host-operation.${operationId}.lock`,
    identity: `host-operation:${operationId}`,
  };
}

export function acquireHostOperationLock(
  repository: Repository,
  operationId: unknown,
  confirmedDirectory?: string,
  acquire: (request: LockRequest) => LockResult = acquireLock,
): LockResult {
  const request = readHostOperationLockRequest(
    repository,
    operationId,
    confirmedDirectory,
  );
  return request ? acquire(request) : invalidTechnicalLockRequest();
}

function invalidTechnicalLockRequest(): LockResult {
  return Object.freeze({
    status: "blocked",
    reason: "lock_input_invalid",
    reference: null,
    cleanupConfirmed: true,
    descriptorClosed: true,
  });
}

const executionProcessInstanceIdentity = randomUUID();

/**
 * Runtime Process Instance Identityを取得する。
 *
 * @responsibility Runtime Process Instance Identityの参照条件、返却値、未検出結果の境界を所有する。
 * @trace ARCH-000008
 * @input N/A: 実行時引数を受け取らない。
 * @returns getExecutionProcessInstanceIdentityの計算結果を返す。
 * @precondition 「N/A: 実行時引数を受け取らない。」がgetExecutionProcessInstanceIdentityの入力契約を満たす。
 * @postcondition getExecutionProcessInstanceIdentityの責務を完了した結果だけを返す。
 * @effect N/A: getExecutionProcessInstanceIdentityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: getExecutionProcessInstanceIdentityは独自の失敗分岐を所有しない。
 * @invariant getExecutionProcessInstanceIdentityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: getExecutionProcessInstanceIdentityはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: getExecutionProcessInstanceIdentityは共有非同期状態を持たない同期処理である。
 */
export function getExecutionProcessInstanceIdentity() {
  return executionProcessInstanceIdentity;
}

const RUNTIME_PROCESS_RECOVERY_ID =
  /^execution-process\.([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.restart-([0-9a-f]{40})$/u;

/**
 * recovery Digestを決定する。
 *
 * @responsibility recovery Digestの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input processIdentity: string、attemptId: string、operationId: string
 * @returns recoveryDigestの計算結果を返す。
 * @precondition 「processIdentity: string、attemptId: string、operationId: string」がrecoveryDigestの入力契約を満たす。
 * @postcondition recoveryDigestの責務を完了した結果だけを返す。
 * @effect N/A: recoveryDigestは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: recoveryDigestは独自の失敗分岐を所有しない。
 * @invariant recoveryDigestは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: recoveryDigestはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: recoveryDigestは共有非同期状態を持たない同期処理である。
 */
function recoveryDigest(
  processIdentity: string,
  attemptId: string,
  operationId: string,
) {
  return createHash("sha256")
    .update([processIdentity, attemptId, operationId].join("\0"))
    .digest("hex")
    .slice(0, 40);
}

/**
 * Runtime Process 回復 Identityを構築する。
 *
 * @responsibility Runtime Process 回復 Identityの構築入力、生成結果、不正入力の拒否境界を所有する。
 * @trace ARCH-000008
 * @input attemptId: string、operationId: string
 * @returns createExecutionProcessRecoveryIdentityの計算結果を返す。
 * @precondition 「attemptId: string、operationId: string」がcreateExecutionProcessRecoveryIdentityの入力契約を満たす。
 * @postcondition createExecutionProcessRecoveryIdentityの責務を完了した結果だけを返す。
 * @effect createExecutionProcessRecoveryIdentityは外部ProcessまたはRuntime境界の操作を呼び出す。
 * @failure N/A: createExecutionProcessRecoveryIdentityは独自の失敗分岐を所有しない。
 * @invariant createExecutionProcessRecoveryIdentityは宣言した境界以外へEffectを拡張しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: createExecutionProcessRecoveryIdentityはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: createExecutionProcessRecoveryIdentityは共有非同期状態を持たない同期処理である。
 */
export function createExecutionProcessRecoveryIdentity(
  attemptId: string,
  operationId: string,
) {
  return `execution-process.${executionProcessInstanceIdentity}.restart-${recoveryDigest(
    executionProcessInstanceIdentity,
    attemptId,
    operationId,
  )}`;
}

/**
 * Runtime Process 回復 Identityを観測する。
 *
 * @responsibility Runtime Process 回復 Identityの観測対象、取得根拠、観測不能結果の境界を所有する。
 * @trace ARCH-000008
 * @input value: unknown、attemptId: string、operationId: string
 * @returns inspectExecutionProcessRecoveryIdentityの計算結果を返す。
 * @precondition 「value: unknown、attemptId: string、operationId: string」がinspectExecutionProcessRecoveryIdentityの入力契約を満たす。
 * @postcondition inspectExecutionProcessRecoveryIdentityの責務を完了した結果だけを返す。
 * @effect N/A: inspectExecutionProcessRecoveryIdentityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: inspectExecutionProcessRecoveryIdentityは独自の失敗分岐を所有しない。
 * @invariant inspectExecutionProcessRecoveryIdentityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: inspectExecutionProcessRecoveryIdentityはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: inspectExecutionProcessRecoveryIdentityは共有非同期状態を持たない同期処理である。
 */
export function inspectExecutionProcessRecoveryIdentity(
  value: unknown,
  attemptId: string,
  operationId: string,
) {
  if (typeof value !== "string") return null;
  const match = RUNTIME_PROCESS_RECOVERY_ID.exec(value);
  if (!match?.[1] || !match[2]) return null;
  if (match[2] !== recoveryDigest(match[1], attemptId, operationId))
    return null;
  return Object.freeze({ processIdentity: match[1], recoveryId: value });
}

/** 回収が不明になった同じProcessで新規Taskを開始させない。 @trace ARCH-000008 */
let processCleanupUnknown = false;

/**
 * poison Runtime Process After 清掃 Unknownを決定する。
 *
 * @responsibility poison Runtime Process After 清掃 Unknownの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input N/A: 実行時引数を受け取らない。
 * @returns N/A: poisonExecutionProcessAfterCleanupUnknownは戻り値を返さない。
 * @precondition 「N/A: 実行時引数を受け取らない。」がpoisonExecutionProcessAfterCleanupUnknownの入力契約を満たす。
 * @postcondition poisonExecutionProcessAfterCleanupUnknownの責務を完了して呼出し元へ制御を戻す。
 * @effect N/A: poisonExecutionProcessAfterCleanupUnknownは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: poisonExecutionProcessAfterCleanupUnknownは独自の失敗分岐を所有しない。
 * @invariant poisonExecutionProcessAfterCleanupUnknownは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: poisonExecutionProcessAfterCleanupUnknownはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: poisonExecutionProcessAfterCleanupUnknownは共有非同期状態を持たない同期処理である。
 */
export function poisonExecutionProcessAfterCleanupUnknown() {
  processCleanupUnknown = true;
}

/**
 * Runtime Process Poisonedかを判定する。
 *
 * @responsibility Runtime Process Poisonedの判定条件とtrue／false境界を所有する。
 * @trace ARCH-000008
 * @input N/A: 実行時引数を受け取らない。
 * @returns isExecutionProcessPoisonedの計算結果を返す。
 * @precondition 「N/A: 実行時引数を受け取らない。」がisExecutionProcessPoisonedの入力契約を満たす。
 * @postcondition isExecutionProcessPoisonedの責務を完了した結果だけを返す。
 * @effect N/A: isExecutionProcessPoisonedは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isExecutionProcessPoisonedは独自の失敗分岐を所有しない。
 * @invariant isExecutionProcessPoisonedは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: isExecutionProcessPoisonedはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: isExecutionProcessPoisonedは共有非同期状態を持たない同期処理である。
 */
export function isExecutionProcessPoisoned() {
  return processCleanupUnknown;
}

/**
 * Hostが選択したRepositoryの正規保存ディレクトリを確定する。
 * @responsibility 上位でGitの配置を検証し、モデルへは保存ディレクトリだけを渡す。
 * @trace ARCH-000004、ARCH-000008
 * @input workingDirectory: 既存Host入口が選択したRepository内の起点。
 * @returns 検証済みの正規ディレクトリ。
 * @precondition 呼出し元が内容認可・実行Authorityを別に検査する。
 * @postcondition 新しい資格・State・登録を発行しない。
 * @effect 既存VCの読取りだけ。
 * @failure 不明RootはEffect前の例外で停止する。
 * @invariant Repository参照を実行許可にしない。
 * @boundary Coordinator HostとDomain保存。
 * @security 外部JSONから参照Objectを構築しない。
 * @concurrency 各保存操作での実体の再観測は実行モデルが行う。
 */
export function resolveExecutionStorageDirectory(workingDirectory: string) {
  try {
    return Object.freeze({
      directory:
        resolveVerifiedRepositoryRootFromWorkingDirectory(workingDirectory),
    });
  } catch {
    throw new Error("coordinator_repository_root_invalid");
  }
}

export const TESTS_RELATIVE_PATH = ".crdd/tests" as const;

export const REPOSITORY_AREAS = Object.freeze([
  "config",
  "execution-intelligence",
  "workspaces",
  "coordinator",
  "release",
  "communication",
  "tests",
  "tmp",
  "lock",
] as const);

export const AREA_PATH_KEYS = Object.freeze({
  config: "config",
  "execution-intelligence": "executionIntelligence",
  workspaces: "workspaces",
  coordinator: "coordinator",
  release: "release",
  communication: "communication",
  tests: "tests",
  tmp: "temporary",
  lock: "locks",
} as const);

/**
 * runtime-data-path-resolverで使用するRepository Runtime Areaの値契約を定義する。
 *
 * @responsibility Repository Runtime AreaのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000011
 * @shape RepositoryExecutionAreaが表すProperty、識別子およびRelationを型として固定する。
 * @invariant RepositoryExecutionAreaで宣言した値と責務の対応を維持する。
 * @boundary N/A: RepositoryExecutionAreaの宣言は外部境界を開かない。
 * @security N/A: RepositoryExecutionAreaはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility RepositoryExecutionAreaの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type RepositoryExecutionArea = (typeof REPOSITORY_AREAS)[number];

/**
 * 既存Runtime領域の読取り専用観測結果を定義する。
 * @responsibility 不存在、境界不正、観測不能、検証済み既存領域を区別する。
 * @trace ARCH-000011
 * @shape readyは名前付きareaと不透明な境界Identity、他状態は閉じたreasonを持つ。
 * @invariant private Runtime RootのPathや書込みAuthorityを公開しない。
 * @boundary Runtime Data Ownerと名前付き領域の利用側。
 * @security boundaryIdentityは置換検知用の非Authority参照である。
 * @compatibility areaの作成入口とは独立した読取り専用APIである。
 */
export type RepositoryExecutionDataAreaObservation =
  | Readonly<{
      status: "ready";
      repositoryRoot: string;
      directory: string;
      boundaryIdentity: string;
      effectIssued: false;
    }>
  | Readonly<{
      status: "not_observed";
      reason: "repository_runtime_data_area_absent";
      effectIssued: false;
    }>
  | Readonly<{
      status: "blocked";
      reason:
        | "repository_runtime_data_root_capability_invalid"
        | "repository_runtime_data_area_boundary_invalid"
        | "repository_runtime_data_area_observation_failed";
      effectIssued: false;
    }>;

/**
 * Resolves only canonical paths. The caller remains responsible for proving
 *
 * @responsibility Repository Runtime Data Paths From Validated Rootの候補集合、解決規則、曖昧時の拒否境界を所有する。
 * @trace ARCH-000011
 * @input repositoryRoot: string
 * @returns resolveRepositoryExecutionDataPathsFromValidatedRootの計算結果を返す。
 * @precondition 「repositoryRoot: string」がresolveRepositoryExecutionDataPathsFromValidatedRootの入力契約を満たす。
 * @postcondition resolveRepositoryExecutionDataPathsFromValidatedRootの責務を完了した結果だけを返す。
 * @effect N/A: resolveRepositoryExecutionDataPathsFromValidatedRootは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: resolveRepositoryExecutionDataPathsFromValidatedRootは独自の失敗分岐を所有しない。
 * @invariant resolveRepositoryExecutionDataPathsFromValidatedRootは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: resolveRepositoryExecutionDataPathsFromValidatedRootはProcess内の同一Subsystemで完結する。
 * @security N/A: resolveRepositoryExecutionDataPathsFromValidatedRootはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: resolveRepositoryExecutionDataPathsFromValidatedRootは共有非同期状態を持たない同期処理である。
 */
export function resolveRepositoryExecutionDataPathsFromValidatedRoot(
  repositoryRoot: string,
) {
  if (
    !path.isAbsolute(repositoryRoot) ||
    path.resolve(repositoryRoot) !== repositoryRoot
  )
    return null;
  const root = path.join(repositoryRoot, REPOSITORY_EXECUTION_DATA_DIRECTORY);
  return Object.freeze({
    repositoryRoot,
    root,
    config: path.join(root, "config"),
    repositoryManifest: path.join(root, "config", "repository-manifest.json"),
    externalSendPolicy: path.join(root, "config", "external-send-policy.json"),
    executionIntelligence: path.join(root, "execution-intelligence"),
    workspaces: path.join(root, "workspaces"),
    coordinator: path.join(root, "coordinator"),
    release: path.join(root, "release"),
    communication: path.join(root, "communication"),
    tests: path.join(root, "tests"),
    temporary: path.join(root, "tmp"),
    locks: path.join(root, "lock"),
    allowedTopLevelAreas: REPOSITORY_AREAS,
  });
}

const REPOSITORY_EXECUTION_DATA_DIRECTORY = ".crdd";

/** 保存領域名を予約パスの判定に使う。 @trace ARCH-000011 */
export function isRepositoryExecutionDataDirectoryName(name: string): boolean {
  return name.toLowerCase() === REPOSITORY_EXECUTION_DATA_DIRECTORY;
}

/** 検証済みのリポジトリにある保存領域の実体だけを捕捉・再照合する。 @trace ARCH-000011 */
export function bindRepositoryExecutionDataDirectory(repositoryRoot: string) {
  const directory =
    resolveRepositoryExecutionDataPathsFromValidatedRoot(repositoryRoot)?.root;
  if (!directory) return null;
  const binding = readExecutionStorageBinding(directory);
  return binding
    ? () => readExecutionStorageBinding(directory, binding) !== null
    : null;
}

/**
 * Repository Runtime Data Pathsを一意に解決する。
 *
 * @responsibility Repository Runtime Data Pathsの候補集合、解決規則、曖昧時の拒否境界を所有する。
 * @trace ARCH-000011
 * @input capability: Repository
 * @returns resolveRepositoryExecutionDataPathsの計算結果を返す。
 * @precondition 「capability: Repository」がresolveRepositoryExecutionDataPathsの入力契約を満たす。
 * @postcondition resolveRepositoryExecutionDataPathsの責務を完了した結果だけを返す。
 * @effect N/A: resolveRepositoryExecutionDataPathsは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: resolveRepositoryExecutionDataPathsは独自の失敗分岐を所有しない。
 * @invariant resolveRepositoryExecutionDataPathsは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: resolveRepositoryExecutionDataPathsはProcess内の同一Subsystemで完結する。
 * @security resolveRepositoryExecutionDataPathsはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: resolveRepositoryExecutionDataPathsは共有非同期状態を持たない同期処理である。
 */
export function resolveRepositoryExecutionDataPaths(capability: Repository) {
  return projectRepositoryExecutionDataPaths(
    resolveRepositoryExecutionDataPathsForInternalUse(capability),
  );
}

/** 名前付き領域だけを返し、内部Rootは公開しない。 @trace ARCH-000011 */
function projectRepositoryExecutionDataPaths(
  resolved: ReturnType<
    typeof resolveRepositoryExecutionDataPathsFromValidatedRoot
  >,
) {
  if (!resolved) return null;
  const { root: internalRoot, ...publicPaths } = resolved;
  if (path.dirname(internalRoot) !== resolved.repositoryRoot) return null;
  return Object.freeze(publicPaths);
}

/**
 * Runtime Data implementation-only path set; omitted from the public index.
 *
 * @responsibility Repository Runtime Data Paths For Internal Useの候補集合、解決規則、曖昧時の拒否境界を所有する。
 * @trace ARCH-000011
 * @input capability: Repository
 * @returns resolveRepositoryExecutionDataPathsForInternalUseの計算結果を返す。
 * @precondition 「capability: Repository」がresolveRepositoryExecutionDataPathsForInternalUseの入力契約を満たす。
 * @postcondition resolveRepositoryExecutionDataPathsForInternalUseの責務を完了した結果だけを返す。
 * @effect N/A: resolveRepositoryExecutionDataPathsForInternalUseは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: resolveRepositoryExecutionDataPathsForInternalUseは独自の失敗分岐を所有しない。
 * @invariant resolveRepositoryExecutionDataPathsForInternalUseは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: resolveRepositoryExecutionDataPathsForInternalUseはProcess内の同一Subsystemで完結する。
 * @security resolveRepositoryExecutionDataPathsForInternalUseはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: resolveRepositoryExecutionDataPathsForInternalUseは共有非同期状態を持たない同期処理である。
 */
function resolveRepositoryExecutionDataPathsForInternalUse(
  capability: Repository,
) {
  const repositoryRoot = resolveVerifiedRepositoryRoot(capability);
  return repositoryRoot === null
    ? null
    : resolveRepositoryExecutionDataPathsFromValidatedRoot(repositoryRoot);
}

/**
 * private Rootと名前付き領域の既存境界をOwner内で観測する。
 * @responsibility 利用側によるParent Rootの復元を不要にし、真正不存在と観測障害を分ける。
 * @trace ARCH-000011
 * @input capability: 検証済みRepository Root能力、area: 宣言済み領域名。
 * @returns ready、not_observed、blockedの閉じた観測結果。
 * @precondition Callerは公開されたRepository Root能力を渡す。
 * @postcondition readyではRootとareaのlstat/realpath相関を確認済みである。
 * @effect Filesystem metadataとVCS境界を読む。Ignore登録、mkdir、Lock、書込みは0。
 * @failure 無効能力、link/type不正、観測障害を閉じたreasonで返す。
 * @invariant ENOENTだけをnot_observedとし、時刻やmtimeをIdentityに使わない。
 * @boundary private Runtime Rootと公開された名前付きareaの観測境界。
 * @security raw Root、秘密値、回復Authorityを公開しない。
 * @concurrency 開始・終了の不透明Identity比較で境界置換を検出できる。将来の状態を保証しない。
 */
export function observeRepositoryExecutionDataArea(
  capability: Repository,
  area: RepositoryExecutionArea,
  confirmedDirectory?: string,
): RepositoryExecutionDataAreaObservation {
  if (!REPOSITORY_AREAS.includes(area))
    return observeExecutionDataArea(null, area);
  return observeExecutionDataArea(
    confirmedDirectory === undefined
      ? resolveRepositoryExecutionDataPathsForInternalUse(capability)
      : resolveRepositoryExecutionDataPathsFromValidatedRoot(
          confirmedDirectory,
        ),
    area,
  );
}

/** 確定済みの名前付き領域と実体の一致をFilesystemだけで観測する。 @trace ARCH-000004 */
function observeExecutionDataArea(
  paths: ReturnType<
    typeof resolveRepositoryExecutionDataPathsFromValidatedRoot
  >,
  area: RepositoryExecutionArea,
): RepositoryExecutionDataAreaObservation {
  try {
    if (!paths || !REPOSITORY_AREAS.includes(area))
      return Object.freeze({
        status: "blocked",
        reason: "repository_runtime_data_root_capability_invalid",
        effectIssued: false,
      });
    const directory = paths[AREA_PATH_KEYS[area]];
    const identities: string[] = [];
    for (const target of [paths.root, directory]) {
      let metadata: fs.BigIntStats;
      try {
        metadata = fs.lstatSync(target, { bigint: true });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT")
          return Object.freeze({
            status: "not_observed",
            reason: "repository_runtime_data_area_absent",
            effectIssued: false,
          });
        throw error;
      }
      if (
        !metadata.isDirectory() ||
        metadata.isSymbolicLink() ||
        fs.realpathSync.native(target) !== target
      )
        return Object.freeze({
          status: "blocked",
          reason: "repository_runtime_data_area_boundary_invalid",
          effectIssued: false,
        });
      const canonical = fs.lstatSync(fs.realpathSync.native(target), {
        bigint: true,
      });
      if (canonical.dev !== metadata.dev || canonical.ino !== metadata.ino)
        return Object.freeze({
          status: "blocked",
          reason: "repository_runtime_data_area_boundary_invalid",
          effectIssued: false,
        });
      identities.push(metadata.dev.toString(), metadata.ino.toString());
    }
    const boundaryIdentity = createHash("sha256")
      .update(identities.join("\0"))
      .digest("hex");
    return Object.freeze({
      status: "ready",
      repositoryRoot: paths.repositoryRoot,
      directory,
      boundaryIdentity,
      effectIssued: false,
    });
  } catch {
    return Object.freeze({
      status: "blocked",
      reason: "repository_runtime_data_area_observation_failed",
      effectIssued: false,
    });
  }
}

/**
 * AI書込みから守る内部Directoryだけを観測又は準備する。
 * @responsibility raw Rootを公開せず空の保護Mount先を既存Ownerで扱う。
 * @trace ARCH-000011
 * @input 検証済み実行Treeとobserve／prepareの明示操作。
 * @returns ready／absent／blocked。Pathや書込みAuthorityは返さない。
 * @precondition 呼出し元が借用Treeの利用許可を保持する。
 * @postcondition 観測は作成0、準備も既存内容を変更しない。
 * @effect prepare時の真正不存在に限りRoot直下のDirectory一件を作成する。
 * @failure 型不正・link・観測不能はblocked、旧Pathへfallbackしない。
 * @invariant 状態初期化、子領域、Lockや台帳を追加しない。
 * @boundary 実行Treeと内部状態の保護Mount先。
 * @security raw Rootを一般保存先として利用側へ渡さない。
 * @concurrency 既存の上位利用調停下で呼び、将来の置換不存在は保証しない。
 */
export function checkRepositoryRuntimeDataProtectionDirectory(
  capability: Repository,
  operation: "observe" | "prepare",
): "ready" | "absent" | "blocked" {
  if (operation !== "observe" && operation !== "prepare") return "blocked";
  const root = resolveVerifiedRepositoryRoot(capability);
  return root ? checkProtectionDirectory(root, operation) : "blocked";
}

/** 同期の配置観測で確定した作業ディレクトリの保護先だけを扱う。 */
function checkProtectionDirectory(
  root: string,
  operation: "observe" | "prepare",
): "ready" | "absent" | "blocked" {
  try {
    const paths = resolveRepositoryExecutionDataPathsFromValidatedRoot(root);
    if (!paths) return "blocked";
    const directory = paths.root;
    let metadata: fs.Stats;
    try {
      metadata = fs.lstatSync(directory);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") return "blocked";
      if (operation === "observe") return "absent";
      fs.mkdirSync(directory);
      metadata = fs.lstatSync(directory);
    }
    return metadata.isDirectory() &&
      !metadata.isSymbolicLink() &&
      fs.realpathSync.native(directory) === directory
      ? "ready"
      : "blocked";
  } catch {
    return "blocked";
  }
}

/**
 * Canonical Directoryが成立する状態を確保する。
 *
 * @responsibility Canonical Directoryの成立条件、作成または再利用、失敗時の非成立境界を所有する。
 * @trace ARCH-000011
 * @input target: string
 * @returns N/A: ensureCanonicalDirectoryは戻り値を返さない。
 * @precondition 「target: string」がensureCanonicalDirectoryの入力契約を満たす。
 * @postcondition ensureCanonicalDirectoryの責務を完了して呼出し元へ制御を戻す。
 * @effect ensureCanonicalDirectoryはFilesystemの読取りまたは書込みを実行する。
 * @failure ensureCanonicalDirectoryは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant ensureCanonicalDirectoryは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security N/A: ensureCanonicalDirectoryはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: ensureCanonicalDirectoryは共有非同期状態を持たない同期処理である。
 */
function ensureCanonicalDirectory(target: string): void {
  try {
    fs.mkdirSync(target, { mode: 0o700 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  const metadata = fs.lstatSync(target);
  if (
    !metadata.isDirectory() ||
    metadata.isSymbolicLink() ||
    fs.realpathSync.native(target) !== target
  )
    throw new Error("runtime_data_area_boundary_invalid");
}

/**
 * 宣言済みRuntime領域を、ローカル除外の確定後だけ作成する。
 * @responsibility VCの完成した登録結果を受け、保存領域の判断と失敗情報を保持する。
 * @trace ARCH-000011
 * @effect 除外登録後に既存のRepository内領域を作成する。
 * @failure 除外のEffect不明・回収不明はblockedのまま返し、領域を作らない。
 */
export function ensureRepositoryExecutionDataArea(
  capability: Repository,
  area: RepositoryExecutionArea,
) {
  const paths = resolveRepositoryExecutionDataPathsForInternalUse(capability);
  if (!paths || !REPOSITORY_AREAS.includes(area)) return null;
  const failure = observeRuntimeDataIgnoreFailure(capability);
  if (failure) return failure;
  ensureCanonicalDirectory(paths.root);
  const directory = paths[AREA_PATH_KEYS[area]];
  ensureCanonicalDirectory(directory);
  return Object.freeze({
    status: "ready" as const,
    repositoryRoot: paths.repositoryRoot,
    directory,
  });
}

/** 公式VCの現在結果を既存の領域準備失敗へ投影する。 @trace ARCH-000011 */
function observeRuntimeDataIgnoreFailure(capability: Repository) {
  const ignore = registerRepositoryLocalIgnore(capability, ".crdd/");
  if (ignore.status !== "registered")
    return Object.freeze({
      status: "blocked" as const,
      reason: "repository_runtime_data_ignore_registration_blocked" as const,
      effectIssued: ignore.effectIssued,
      effectStateUnknown: ignore.effectStateUnknown,
      effectConfirmation: ignore.effectConfirmation,
      cleanupConfirmed: ignore.cleanupConfirmed,
      retryAllowed: ignore.retryAllowed,
      recoveryReference: ignore.recoveryReference,
      repositoryPathReported: false as const,
    });
  return null;
}

/**
 * 実行モデルの初回保存から要求されたGit除外だけを確定する。
 * @responsibility CoordinatorがGit操作を所有し、保存領域の作成には介入しない。
 * @trace ARCH-000011
 * @input 対象Repositoryの既存VC参照。
 * @returns 同期登録成功時のみtrue。
 * @precondition 初回保存の認可・元Owner・候補を確認済み。
 * @postcondition 失敗時は回復情報を保持し、保存へ進ませない。
 * @effect 対象Repositoryのローカル除外の登録。
 * @failure 既存の領域準備エラーを返す。
 * @invariant 読取りや既存Stateの更新から呼ばない。
 * @boundary Coordinator→VC。EMへGit識別値を渡さない。
 * @security 同じ対象Repositoryに限定する。
 * @concurrency 既存保存排他下で同期的に処理する。
 */
export function prepareExecutionStorageIgnore(capability: Repository): true {
  const failure = observeRuntimeDataIgnoreFailure(capability);
  if (failure) throw new ExecutionStorageBlockedError(failure);
  return true;
}

/**
 * Repository Runtime Data Area From Working Directoryが成立する状態を確保する。
 *
 * @responsibility Repository Runtime Data Area From Working Directoryの成立条件、作成または再利用、失敗時の非成立境界を所有する。
 * @trace ARCH-000011
 * @input workingDirectory: unknown、area: RepositoryExecutionArea
 * @returns ensureRepositoryExecutionDataAreaFromWorkingDirectoryの計算結果を返す。
 * @precondition 「workingDirectory: unknown、area: RepositoryExecutionArea」がensureRepositoryExecutionDataAreaFromWorkingDirectoryの入力契約を満たす。
 * @postcondition ensureRepositoryExecutionDataAreaFromWorkingDirectoryの責務を完了した結果だけを返す。
 * @effect N/A: ensureRepositoryExecutionDataAreaFromWorkingDirectoryは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: ensureRepositoryExecutionDataAreaFromWorkingDirectoryは独自の失敗分岐を所有しない。
 * @invariant ensureRepositoryExecutionDataAreaFromWorkingDirectoryは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: ensureRepositoryExecutionDataAreaFromWorkingDirectoryはProcess内の同一Subsystemで完結する。
 * @security N/A: ensureRepositoryExecutionDataAreaFromWorkingDirectoryはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: ensureRepositoryExecutionDataAreaFromWorkingDirectoryは共有非同期状態を持たない同期処理である。
 */
export function ensureRepositoryExecutionDataAreaFromWorkingDirectory(
  workingDirectory: unknown,
  area: RepositoryExecutionArea,
) {
  const verified = getRepositoryFromWorkingDirectory(workingDirectory);
  return verified.status === "completed"
    ? ensureRepositoryExecutionDataArea(verified.capability, area)
    : null;
}

/**
 * require Ready Repository Runtime Data Areaを決定する。
 *
 * @responsibility require Ready Repository Runtime Data Areaの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000011
 * @input result: ReturnType<typeof ensureRepositoryExecutionDataArea>、invalidReason: string
 * @returns requireReadyRepositoryExecutionDataAreaの計算結果を返す。
 * @precondition 「result: ReturnType<typeof ensureRepositoryExecutionDataArea>、invalidReason: string」がrequireReadyRepositoryExecutionDataAreaの入力契約を満たす。
 * @postcondition requireReadyRepositoryExecutionDataAreaの責務を完了した結果だけを返す。
 * @effect N/A: requireReadyRepositoryExecutionDataAreaは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure requireReadyRepositoryExecutionDataAreaは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant requireReadyRepositoryExecutionDataAreaは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: requireReadyRepositoryExecutionDataAreaはProcess内の同一Subsystemで完結する。
 * @security N/A: requireReadyRepositoryExecutionDataAreaはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: requireReadyRepositoryExecutionDataAreaは共有非同期状態を持たない同期処理である。
 */
export function requireReadyRepositoryExecutionDataArea(
  result: ReturnType<typeof ensureRepositoryExecutionDataArea>,
  invalidReason: string,
) {
  if (result?.status === "ready") return result;
  if (result?.status === "blocked")
    throw new RepositoryDataBlockedError(result);
  throw new Error(invalidReason);
}

/**
 * Coordinator所有の領域初期化失敗を情報を失わず搬送する。
 * @responsibility EM保存失敗とは区別して既知Effect・回復参照を保持する。
 * @trace ARCH-000004
 * @boundary Coordinatorの所在初期化と公開結果・診断への接続。
 */
export class RepositoryDataBlockedError extends Error {
  readonly reason: string;
  readonly effectIssued: boolean;
  readonly effectStateUnknown: boolean;
  readonly cleanupConfirmed: boolean;
  readonly retryAllowed: boolean;
  readonly recoveryReference: string | null;
  readonly repositoryPathReported = false as const;

  constructor(
    result: Exclude<
      ReturnType<typeof ensureRepositoryExecutionDataArea>,
      null | { status: "ready" }
    >,
  ) {
    super(result.reason);
    this.name = "RepositoryDataBlockedError";
    this.reason = result.reason;
    this.effectIssued = result.effectIssued;
    this.effectStateUnknown = result.effectStateUnknown;
    this.cleanupConfirmed = result.cleanupConfirmed;
    this.retryAllowed = result.retryAllowed;
    this.recoveryReference = result.recoveryReference;
  }
}

/** 読取りでは保存領域を初期化しない。設定・Root拒否を欠測と区別する。 */
export function getExecutionIntelligenceStore(
  repository: Repository,
  prepare: boolean,
): StoreOptions | null {
  const config = readExecutionIntelligenceConfig(
    resolveVerifiedRepositoryRoot(repository),
  );
  if (config.status !== "ready")
    throw Error("execution_intelligence_configuration_unavailable");
  const area = prepare
    ? requireReadyRepositoryExecutionDataArea(
        ensureRepositoryExecutionDataArea(repository, "execution-intelligence"),
        "execution_intelligence_directory_unavailable",
      )
    : observeRepositoryExecutionDataArea(repository, "execution-intelligence");
  if (!area) throw Error("execution_intelligence_directory_unavailable");
  if (area.status === "not_observed") return null;
  if (area.status !== "ready") throw Error(area.reason);
  return {
    directory: area.directory,
    retentionDays: config.config.historyRetentionDays,
  };
}

/**
 * Coordinatorが管理する操作領域の全Pathを定義する。
 * @responsibility 作業・Home・記録と管理領域の所在を上位Ownerに閉じる。
 * @trace ARCH-000008
 * @invariant Executorへは必要な借用Pathだけを別途投影する。
 */
type OperationPaths = Readonly<{
  workspace: string;
  providerHome: string;
  tmp: string;
  events: string;
  projection: string;
  management: string;
}>;

const RESERVED_WINDOWS_SEGMENT =
  /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/iu;
const INVALID_WINDOWS_CHARACTER = /[<>:"|?*\\\x00-\x1f\x7f]/u;
/**
 * Segmentが有効か判定する。
 *
 * @responsibility Segmentの有効条件、拒否条件、判定結果境界を所有する。
 * @trace ARCH-000013
 * @input segment: string
 * @returns validSegmentの計算結果を返す。
 * @precondition 「segment: string」がvalidSegmentの入力契約を満たす。
 * @postcondition validSegmentの責務を完了した結果だけを返す。
 * @effect N/A: validSegmentは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: validSegmentは独自の失敗分岐を所有しない。
 * @invariant validSegmentは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: validSegmentはProcess内の同一Subsystemで完結する。
 * @security validSegmentはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: validSegmentは共有非同期状態を持たない同期処理である。
 */
function validSegment(segment: string) {
  return !(
    segment.length === 0 ||
    segment === "." ||
    segment === ".." ||
    segment.toLowerCase() === ".git" ||
    Buffer.byteLength(segment, "utf8") > 255 ||
    INVALID_WINDOWS_CHARACTER.test(segment) ||
    RESERVED_WINDOWS_SEGMENT.test(segment) ||
    segment.endsWith(".") ||
    segment.endsWith(" ")
  );
}

/**
 * Relative Pathが有効か判定する。
 *
 * @responsibility Relative Pathの有効条件、拒否条件、判定結果境界を所有する。
 * @trace ARCH-000013
 * @input relativePath: string
 * @returns isExecutionRelativePathの計算結果を返す。
 * @precondition 「relativePath: string」がisExecutionRelativePathの入力契約を満たす。
 * @postcondition isExecutionRelativePathの責務を完了した結果だけを返す。
 * @effect N/A: isExecutionRelativePathは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isExecutionRelativePathは独自の失敗分岐を所有しない。
 * @invariant isExecutionRelativePathは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isExecutionRelativePathはProcess内の同一Subsystemで完結する。
 * @security isExecutionRelativePathはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: isExecutionRelativePathは共有非同期状態を持たない同期処理である。
 */
export function isExecutionRelativePath(relativePath: string) {
  return (
    relativePath.length > 0 &&
    !path.isAbsolute(relativePath) &&
    !relativePath.includes("\\") &&
    relativePath.split("/").every(validSegment)
  );
}

/**
 * File Contentを安定Identityへ変換する。
 *
 * @responsibility File Contentの正規化条件、一意性、変換不能時の拒否境界を所有する。
 * @trace ARCH-000013
 * @input target: string
 * @returns readExecutionFileの計算結果を返す。
 * @precondition 「target: string」がreadExecutionFileの入力契約を満たす。
 * @postcondition readExecutionFileの責務を完了した結果だけを返す。
 * @effect readExecutionFileは内容と実体を読取り、書込みを発行しない。
 * @failure readExecutionFileは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant readExecutionFileは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security readExecutionFileはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: readExecutionFileは共有非同期状態を持たない同期処理である。
 */
export function readExecutionFile(target: string, expected?: fs.BigIntStats) {
  const handle = fs.openSync(target, "r");
  try {
    const before = fs.fstatSync(handle, { bigint: true });
    if (
      !before.isFile() ||
      (expected !== undefined &&
        (before.dev !== expected.dev ||
          before.ino !== expected.ino ||
          before.birthtimeNs !== expected.birthtimeNs ||
          before.nlink !== 1n)) ||
      before.isSymbolicLink() ||
      before.size < 0n ||
      !Number.isSafeInteger(Number(before.size))
    ) {
      throw new Error("repository_workspace_file_invalid");
    }
    const content = Buffer.alloc(Number(before.size));
    let offset = 0;
    while (offset < content.byteLength) {
      const readBytes = fs.readSync(
        handle,
        content,
        offset,
        content.byteLength - offset,
        offset,
      );
      if (readBytes <= 0) throw new Error("repository_workspace_file_changed");
      offset += readBytes;
    }
    const after = fs.fstatSync(handle, { bigint: true });
    const current = fs.lstatSync(target, { bigint: true });
    if (
      before.dev !== after.dev ||
      before.ino !== after.ino ||
      before.birthtimeNs !== after.birthtimeNs ||
      before.size !== after.size ||
      before.mtimeNs !== after.mtimeNs ||
      before.ctimeNs !== after.ctimeNs ||
      !current.isFile() ||
      current.isSymbolicLink() ||
      current.dev !== before.dev ||
      current.ino !== before.ino ||
      current.birthtimeNs !== before.birthtimeNs
    ) {
      throw new Error("repository_workspace_file_changed");
    }
    return Object.freeze({
      content,
      byteLength: content.byteLength,
      sha256: createHash("sha256").update(content).digest("hex"),
    });
  } finally {
    fs.closeSync(handle);
  }
}

/**
 * 選択済みWorkspaceを読み取り専用で渡す前に保護対象を確定する。
 * @responsibility 機密検査と保護Mountを同じ候補へ結び付け、本文をPacketへ入れない。
 * @trace ARCH-000013
 * @effect 所有済み管理領域に空の保護Mount元を準備する。Workspaceは変更しない。
 */
export function prepareReviewerWorkspace(
  repositoryBindingCapability: unknown,
  managementCapability: unknown,
  mountCapability: unknown,
) {
  try {
    if (!isObject(managementCapability)) return null;
    const borrowedBinding = readBorrowedExecutionBinding(managementCapability);
    if (
      !borrowedBinding ||
      !verifyRepositoryBindingCapability(
        repositoryBindingCapability,
        managementCapability,
        "external_send",
      )
    )
      return null;
    const { identity } =
      ownedOperationFromManagementCapability(managementCapability);
    verifyWorkHostRecord(identity.host);
    requireHostExecutionCurrent(identity.host.input);
    verifyOwnedOperationManagementMountBinding(
      managementCapability,
      mountCapability,
    );
    const root = borrowedBinding.target.executionTree;
    const snapshotId = createHash("sha256").update(randomUUID()).digest("hex");
    // 新しい確認が失敗した場合、旧候補を使って起動しない。
    const { reviewer: previousReviewer, ...currentBinding } = borrowedBinding;
    borrowed.issue(managementCapability, Object.freeze(currentBinding));
    const masks: { relativePath: string; kind: "file" | "directory" }[] = [];
    const submodulePaths = new Set(
      borrowedBinding.submodules.map(({ relativePath }) => relativePath),
    );
    let withheldFileCount = 0;
    const pending = [""];
    while (pending.length > 0) {
      const prefix = pending.pop() as string;
      const parent = path.join(root, prefix);
      if (fs.realpathSync.native(parent) !== parent) return null;
      const entries = fs.readdirSync(parent);
      // 確認済みの子は中身を見せ、子の`.git`だけを下の予約領域として覆う。
      // それ以外の入れ子のGit領域は、ディレクトリごと渡さない。
      if (
        prefix &&
        !submodulePaths.has(prefix) &&
        entries.some((entry) => entry.toLowerCase() === ".git")
      ) {
        masks.push(Object.freeze({ relativePath: prefix, kind: "directory" }));
        continue;
      }
      for (const entry of entries) {
        const relativePath = prefix ? `${prefix}/${entry}` : entry;
        // 覆っても名前は見えるので、秘密値を含む名前はMountの対象として搬送しない。
        if (containsRecognizedSecretPathSegment(entry)) return null;
        const reserved = [".git", ".crdd"].includes(entry.toLowerCase());
        if (!reserved && !isExecutionRelativePath(relativePath)) return null;
        const target = path.join(parent, entry);
        const info = fs.lstatSync(target, { bigint: true });
        if (info.isSymbolicLink() || (!info.isDirectory() && !info.isFile()))
          return null;
        // ルートの二箇所は既存の保護Mountを使う。子孫の同名領域も本文を渡さない。
        if (!prefix && (entry === ".git" || entry === ".crdd")) continue;
        if (reserved || containsRecognizedSecretMaterial(relativePath, "")) {
          if (!reserved) withheldFileCount++;
          masks.push(
            Object.freeze({
              relativePath,
              kind: info.isDirectory() ? "directory" : "file",
            }),
          );
        } else if (info.isDirectory()) {
          pending.push(relativePath);
        } else {
          if (fs.realpathSync.native(target) !== target) return null;
          const { content } = readExecutionFile(target, info);
          if (containsRecognizedSecretMaterial(relativePath, content)) {
            withheldFileCount++;
            masks.push(Object.freeze({ relativePath, kind: "file" }));
          }
        }
      }
    }
    const support = path.join(
      borrowOwnedDockerExecutionPaths(managementCapability).management,
      "reviewer-masks",
    );
    if (!previousReviewer?.masks) {
      fs.mkdirSync(support);
      fs.mkdirSync(path.join(support, "directory"));
      fs.writeFileSync(path.join(support, "file"), "", { flag: "wx" });
    }
    borrowed.issue(
      managementCapability,
      Object.freeze({
        ...borrowedBinding,
        reviewer: Object.freeze({
          snapshotId,
          directory: root,
          masks: Object.freeze(masks),
        }),
      }),
    );
    return Object.freeze({
      status: "projected" as const,
      candidateSnapshotId: snapshotId,
      workspaceReview: true as const,
      projectionHash: createHash("sha256")
        .update("crdd-review-content-v2\0")
        .update(snapshotId)
        .update("\0")
        .update(String(withheldFileCount))
        .update("\0[]")
        .digest("hex"),
      withheldFileCount,
      totalBytes: 0,
      files: Object.freeze([]),
    });
  } catch {
    return null;
  }
}

/** 全体レビューの同じ候補だけに、確認済みTreeと保護Mountを引き渡す。 @trace ARCH-000013 */
export function readOwnedReviewerWorkspace(
  management: unknown,
  snapshotId: unknown,
) {
  try {
    if (!isObject(management) || typeof snapshotId !== "string") return null;
    const { identity } = ownedOperationFromManagementCapability(management);
    verifyWorkHostRecord(identity.host);
    const binding = readBorrowedExecutionBinding(management, true);
    const reviewer = binding?.reviewer;
    return binding && reviewer?.snapshotId === snapshotId
      ? Object.freeze({
          directory: reviewer.directory,
          masks: reviewer.masks,
          protection: binding.protection,
        })
      : null;
  } catch {
    return null;
  }
}

/**
 * 一つの実行中Operationに限る借用対象を保持する。
 * @responsibility 元Treeの同一性と自己所有の保護Mount材料を結合する。
 * @trace ARCH-000004
 * @shape 対象、Filesystem同一性、二つの空placeholder。
 * @invariant 永続状態と清掃所有集合を追加しない。
 * @boundary Operation内だけ。
 * @security Host Pathは公開しない。
 * @compatibility 新Workspace入口の短命データ。
 */
type BorrowedBinding = Readonly<{
  reviewer?: Readonly<{
    snapshotId: string;
    directory: string;
    masks: readonly Readonly<{
      relativePath: string;
      kind: "file" | "directory";
    }>[];
  }>;
  target: BorrowedExecutionTarget;
  dev: number;
  ino: number;
  protection: Readonly<{ gitSourcePath: string; internalSourcePath: string }>;
  /** 読取り専用で渡す子と、その`.git`を覆う空の同型Mount元の所在。 */
  submodules: readonly WorkspaceSubmoduleMount[];
  submoduleMaskDirectory: string | null;
}>;

const borrowed = createCapabilityKind<BorrowedBinding>();

const commit = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;
type ExecutionPlacementIdentity = Pick<
  NonNullable<ReturnType<typeof readRepositoryLocation>>,
  "instanceIdentity" | "commonIdentity" | "gitDirectoryIdentity"
>;

/**
 * 実行前の対象を読取りだけで検証する。
 * @responsibility arbitrary Path・不明なGit所属・HEAD差を拒否する。
 * @trace ARCH-000004
 * @input ownerRootと内部対象。
 * @returns 固定した対象又はnull。
 * @precondition 上位が既存の利用調停を保持する。
 * @postcondition dirtyを消さず、Sourceを書き換えない。
 * @effect GitとFilesystemの読取りのみ。
 * @failure 欠測・link・別HEAD・別Rootはnull。
 * @invariant 新しいRegistry・排他・回復を生成しない。
 * @boundary Owner Rootと実行Tree。
 * @security getter・Proxyを評価しない。
 * @concurrency 呼出しの都度freshに検証する。
 */
export function inspectBorrowedExecutionTarget(
  ownerRoot: unknown,
  raw: unknown,
  expectedPlacement?: ExecutionPlacementIdentity,
): BorrowedExecutionTarget | null {
  return (
    observeBorrowedExecutionTarget(ownerRoot, raw, expectedPlacement)?.target ??
    null
  );
}

/** 呼出し内の前後で配置を比較し、同じ同期操作にだけ実体を返す。 */
function observeBorrowedExecutionTarget(
  ownerRoot: unknown,
  raw: unknown,
  expectedPlacement?: ExecutionPlacementIdentity,
) {
  try {
    if (
      typeof ownerRoot !== "string" ||
      !raw ||
      typeof raw !== "object" ||
      types.isProxy(raw) ||
      Array.isArray(raw)
    )
      return null;
    const keys = [
      "workspaceId",
      "ownerRepositoryRoot",
      "executionTree",
      "baseCommit",
      "head",
    ] as const;
    const descriptors = Object.getOwnPropertyDescriptors(raw);
    if (
      Reflect.ownKeys(raw).length !== keys.length ||
      keys.some(
        (key) => !descriptors[key] || !Object.hasOwn(descriptors[key], "value"),
      )
    )
      return null;
    const target = Object.fromEntries(
      keys.map((key) => [key, descriptors[key]?.value]),
    ) as BorrowedExecutionTarget;
    if (
      target.ownerRepositoryRoot !== ownerRoot ||
      typeof target.executionTree !== "string"
    )
      return null;
    // Workspace IDは上位の相関値だけ。配置検索・方式選択には使わない。
    if (
      !(
        target.workspaceId === null || typeof target.workspaceId === "string"
      ) ||
      !(
        target.baseCommit === null ||
        (typeof target.baseCommit === "string" &&
          commit.test(target.baseCommit))
      ) ||
      !(
        target.head === null ||
        (typeof target.head === "string" && commit.test(target.head))
      )
    )
      return null;
    const direct = target.executionTree === ownerRoot;
    if (
      !direct &&
      (target.head === null ||
        !target.executionTree.startsWith(ownerRoot + path.sep))
    )
      return null;
    // 実行先は指定フォルダとして扱い、HEADのCommit実在は確認しない。
    // 期待HEADがある場合だけ照合し、Commitが必要な採用はVersion Controlが確認する。
    const mode = target.head === null ? "placement" : "placement_and_head";
    const owner = readRepositoryLocation(
      ownerRoot,
      direct ? mode : "placement",
    );
    if (!owner || owner.linked) return null;
    const execution = direct
      ? owner
      : readRepositoryLocation(target.executionTree, mode);
    if (
      !execution ||
      execution.commonIdentity !== owner.commonIdentity ||
      (expectedPlacement &&
        (execution.instanceIdentity !== expectedPlacement.instanceIdentity ||
          execution.commonIdentity !== expectedPlacement.commonIdentity ||
          execution.gitDirectoryIdentity !==
            expectedPlacement.gitDirectoryIdentity)) ||
      (target.head !== null && execution.head !== target.head)
    )
      return null;
    const tree = fs.lstatSync(target.executionTree);
    const git = fs.lstatSync(path.join(target.executionTree, ".git"));
    if (
      !tree.isDirectory() ||
      tree.isSymbolicLink() ||
      fs.realpathSync.native(target.executionTree) !== target.executionTree ||
      git.isSymbolicLink() ||
      !(git.isDirectory() || git.isFile())
    )
      return null;
    if (checkProtectionDirectory(target.executionTree, "observe") === "blocked")
      return null;
    const currentExecution = readRepositoryLocation(target.executionTree, mode);
    const currentOwner = direct
      ? currentExecution
      : readRepositoryLocation(ownerRoot, "placement");
    const samePlacement = (before: typeof owner, after: typeof currentOwner) =>
      after !== null &&
      before.directory === after.directory &&
      before.linked === after.linked &&
      before.instanceIdentity === after.instanceIdentity &&
      before.commonIdentity === after.commonIdentity &&
      before.gitDirectoryIdentity === after.gitDirectoryIdentity &&
      before.head === after.head;
    if (
      !samePlacement(execution, currentExecution) ||
      (!direct && !samePlacement(owner, currentOwner))
    )
      return null;
    return {
      target: Object.freeze(target),
      tree,
      git,
    };
  } catch {
    return null;
  }
}

/**
 * 元Operationへ借用対象と自己所有placeholderを短期結合する。
 * @responsibility 清掃先を変更せず、Provider用実行先だけを提供する。
 * @trace ARCH-000004
 * @trace ARCH-000008
 * @input 正真正の管理・Mount参照と検証対象。
 * @returns 対象又はnull。
 * @precondition 通常Sourceの走査が別途成立する。
 * @postcondition 借用TreeをOperationの所有集合へ登録しない。
 * @effect Operation所有projection内に空placeholderを作る。
 * @failure 不明な対象・既存placeholder・作成失敗は拒否。
 * @invariant Workspaceの作成・削除・Git変更なし。
 * @boundary Host一時物と借用Tree。
 * @security 認証Homeや共有GitをMountしない。
 * @concurrency 既存Operation一件に一対象。
 */
function prepareBorrowedExecutionTarget(
  management: object,
  mount: object,
  ownerRoot: string,
  raw: unknown,
  lifetime: CapabilityLifetime,
  submodules: readonly WorkspaceSubmoduleMount[],
  assertBeforeWrite?: () => void,
) {
  const observed = observeBorrowedExecutionTarget(ownerRoot, raw);
  if (!observed || borrowed.read(management) !== undefined) return null;
  const { target, tree, git } = observed;
  const binding = verifyOwnedOperationManagementMountBinding(management, mount);
  // 空のMount先だけを初期化する。状態・履歴をこのTreeへ保存しない。
  const current = fs.lstatSync(target.executionTree);
  const currentGit = fs.lstatSync(path.join(target.executionTree, ".git"));
  if (
    !current.isDirectory() ||
    current.isSymbolicLink() ||
    current.dev !== tree.dev ||
    current.ino !== tree.ino ||
    fs.realpathSync.native(target.executionTree) !== target.executionTree ||
    currentGit.isSymbolicLink() ||
    currentGit.dev !== git.dev ||
    currentGit.ino !== git.ino ||
    currentGit.isDirectory() !== git.isDirectory()
  )
    return null;
  assertBeforeWrite?.();
  if (checkProtectionDirectory(target.executionTree, "prepare") !== "ready")
    return null;
  const directory = path.join(binding.mounts.projection, "workspace-masks");
  assertBeforeWrite?.();
  fs.mkdirSync(directory);
  const gitSourcePath = path.join(directory, "git");
  const internalSourcePath = path.join(directory, "internal");
  assertBeforeWrite?.();
  if (git.isDirectory()) fs.mkdirSync(gitSourcePath);
  else fs.writeFileSync(gitSourcePath, "", { flag: "wx" });
  assertBeforeWrite?.();
  fs.mkdirSync(internalSourcePath);
  // 子の`.git`は種別ごとに同じ空のMount元で覆う。Docker隔離が同じ所在を読む。
  let submoduleMaskDirectory: string | null = null;
  if (submodules.length > 0) {
    submoduleMaskDirectory = path.join(
      borrowOwnedDockerExecutionPaths(management).management,
      "workspace-submodule-masks",
    );
    assertBeforeWrite?.();
    fs.mkdirSync(submoduleMaskDirectory);
    fs.mkdirSync(path.join(submoduleMaskDirectory, "directory"));
    fs.writeFileSync(path.join(submoduleMaskDirectory, "file"), "", {
      flag: "wx",
    });
  }
  borrowed.issue(
    management,
    Object.freeze({
      target,
      dev: tree.dev,
      ino: tree.ino,
      protection: Object.freeze({ gitSourcePath, internalSourcePath }),
      submodules: Object.freeze(
        submodules.map(({ relativePath, gitKind }) =>
          Object.freeze({ relativePath, gitKind }),
        ),
      ),
      submoduleMaskDirectory,
    }),
    lifetime,
  );
  return target;
}

/** 子の`.git`を覆うMount元が、空の実ファイルと空の実ディレクトリのままかを読む。 */
function submoduleMasksEmpty(directory: string | null) {
  if (directory === null) return true;
  const root = fs.lstatSync(directory);
  const file = fs.lstatSync(path.join(directory, "file"));
  const folder = fs.lstatSync(path.join(directory, "directory"));
  return (
    root.isDirectory() &&
    !root.isSymbolicLink() &&
    fs.readdirSync(directory).length === 2 &&
    file.isFile() &&
    !file.isSymbolicLink() &&
    file.size === 0 &&
    folder.isDirectory() &&
    !folder.isSymbolicLink() &&
    fs.readdirSync(path.join(directory, "directory")).length === 0
  );
}

/**
 * Provider使用直前に同じ借用対象を再観測する。
 * @responsibility 旧一時workspaceへ戻らず、元実体とGit相関を確認する。
 * @trace ARCH-000004
 * @input 元管理参照。
 * @returns 未結合はnull、失効は例外、結合済みは内部対象。
 * @precondition 管理参照の生存は呼出し元が別途確認する。
 * @postcondition Pathや新しい実体で古い結合を上書きしない。
 * @effect Filesystem／Git読取り。
 * @failure 失効・観測不能はthrow。
 * @invariant 保存Root・削除集合を変更しない。
 * @boundary CoordinatorからProvider計画。
 * @security 所在は内部だけで使う。
 * @concurrency キャッシュだけで実行へ進まない。
 */
export function readBorrowedExecutionBinding(
  management: object,
  verifyProtection = false,
) {
  const record = borrowed.read(management);
  if (!record) return null;
  const operation = operationManagementCapabilities.read(management);
  const identity = operation && ownedIdentities.read(operation.owned);
  if (!operation || !identity) return null;
  requireHostExecutionCurrent(identity.host.input);
  const target = record.target;
  const stat = fs.lstatSync(target.executionTree);
  if (stat.dev !== record.dev || stat.ino !== record.ino)
    throw Error("coordinator_workspace_target_changed");
  if (verifyProtection) {
    const git = fs.lstatSync(record.protection.gitSourcePath);
    const internal = fs.lstatSync(record.protection.internalSourcePath);
    const targetGit = fs.lstatSync(path.join(target.executionTree, ".git"));
    if (
      git.isSymbolicLink() ||
      internal.isSymbolicLink() ||
      git.isDirectory() !== targetGit.isDirectory() ||
      (git.isDirectory()
        ? fs.readdirSync(record.protection.gitSourcePath).length !== 0
        : !git.isFile() || git.size !== 0) ||
      !internal.isDirectory() ||
      fs.readdirSync(record.protection.internalSourcePath).length !== 0 ||
      !submoduleMasksEmpty(record.submoduleMaskDirectory)
    )
      throw new Error("coordinator_workspace_protection_changed");
  }
  validateOwnedOperationIdentity(operation.owned, identity);
  assertWorkMountCurrent(identity.host);
  return record;
}

/** 元操作の非Authority参照を返す。Hash tokenや保存物を生成しない。 @trace ARCH-000008 */
export function getOwnedHostRecoveryId(owned: unknown): string {
  return requireOwnedIdentity(isObject(owned) ? owned : {}).host.record
    .recoveryId;
}

/** 旧Hostの開始結果に同じ内部Ownerの操作IDだけを渡す。 @trace ARCH-000008 */
export function readOwnedHostOperationId(owned: object): string {
  return requireOwnedIdentity(owned).operationId;
}

/** 未確定の診断結果では、今も元の保存先を確認できる場合だけ回復参照を公開する。 @trace ARCH-000008 */
export function canDiscloseWorkProbeRecovery(owned: unknown): boolean {
  const host = ownedIdentity(owned)?.host;
  try {
    return (
      host?.record.purpose === "isolation_probe" &&
      host.input.recordingCurrent() === true
    );
  } catch {
    return false;
  }
}

/** 同じ保存Ownerと実Lockで回収を閉じる。 @trace ARCH-000008 */
export function cleanupOwnedOperationDirectories(owned: unknown) {
  const workHost = ownedIdentity(owned)?.host;
  if (workHost?.workOperation === "cleaning")
    throw Error("work_host_cleanup_in_progress");
  if (workHost?.workOperation === "starting_docker")
    throw Error("work_host_docker_recovery_required");
  if (workHost) workHost.workOperation = "cleaning";
  try {
    const identity = removeOwnedOperationRootForCleanup(owned);
    if (!revokeOwnedOperationGeneration(identity.root, identity.operationId))
      throw Error("owned_operation_generation_release_unconfirmed");
    return createOwnedOperationCleanupOutcome("completed", owned, identity);
  } catch (error) {
    if (workHost?.workBinding && isObject(error))
      throw holdWorkHostLock(
        error,
        workHost.record.operationId,
        workHost.workBinding,
        workHost.lock.reference,
      );
    throw error;
  } finally {
    if (workHost) delete workHost.workOperation;
  }
}

export const CREDENTIAL_ENV_NAMES = Object.freeze([
  "ANTHROPIC_API_KEY",
  "CLAUDE_CODE_OAUTH_TOKEN",
  "CODEX_API_KEY",
  "CODEX_ACCESS_TOKEN",
  "GH_TOKEN",
  "GITHUB_TOKEN",
  "GIT_ASKPASS",
  "OPENAI_API_KEY",
  "SSH_AUTH_SOCK",
]);

/**
 * execution-environmentで使用するFilesystem Identityの値契約を定義する。
 *
 * @responsibility Filesystem IdentityのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape FilesystemIdentityが表すProperty、識別子およびRelationを型として固定する。
 * @invariant FilesystemIdentityで宣言した値と責務の対応を維持する。
 * @boundary N/A: FilesystemIdentityの宣言は外部境界を開かない。
 * @security FilesystemIdentityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility FilesystemIdentityの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type FilesystemIdentity = Readonly<{
  dev: bigint;
  ino: bigint;
  birthtimeNs: bigint;
}>;

/**
 * execution-environmentで使用するSerializable Identityの値契約を定義する。
 *
 * @responsibility Serializable IdentityのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape SerializableIdentityが表すProperty、識別子およびRelationを型として固定する。
 * @invariant SerializableIdentityで宣言した値と責務の対応を維持する。
 * @boundary N/A: SerializableIdentityの宣言は外部境界を開かない。
 * @security SerializableIdentityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility SerializableIdentityの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type SerializableIdentity = Readonly<{
  dev: string;
  ino: string;
  birthtimeNs: string;
}>;

/**
 * execution-environmentで使用するDirectory Snapshotの値契約を定義する。
 *
 * @responsibility Directory SnapshotのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape DirectorySnapshotが表すProperty、識別子およびRelationを型として固定する。
 * @invariant DirectorySnapshotで宣言した値と責務の対応を維持する。
 * @boundary N/A: DirectorySnapshotの宣言は外部境界を開かない。
 * @security DirectorySnapshotはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility DirectorySnapshotの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type DirectorySnapshot = Readonly<{
  parent: string;
  root: string;
  name: string;
  filesystem: FilesystemIdentity;
}>;

/**
 * execution-environmentで使用するOperation Directoriesの値契約を定義する。
 *
 * @responsibility Operation DirectoriesのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape OperationDirectoriesが表すProperty、識別子およびRelationを型として固定する。
 * @invariant OperationDirectoriesで宣言した値と責務の対応を維持する。
 * @boundary N/A: OperationDirectoriesの宣言は外部境界を開かない。
 * @security OperationDirectoriesはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility OperationDirectoriesの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type OperationDirectories = Readonly<{
  root: string;
  providerHome: string;
  workspace: string;
  tmp: string;
  events: string;
  projection: string;
  management: string;
}>;

/**
 * execution-environmentで使用するChild Snapshotsの値契約を定義する。
 *
 * @responsibility Child SnapshotsのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape ChildSnapshotsが表すProperty、識別子およびRelationを型として固定する。
 * @invariant ChildSnapshotsで宣言した値と責務の対応を維持する。
 * @boundary N/A: ChildSnapshotsの宣言は外部境界を開かない。
 * @security ChildSnapshotsはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility ChildSnapshotsの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type ChildSnapshots = Readonly<{
  workspace: DirectorySnapshot;
  providerHome: DirectorySnapshot;
  tmp: DirectorySnapshot;
  events: DirectorySnapshot;
  projection: DirectorySnapshot;
  management: DirectorySnapshot;
}>;

/** Host記録を現在のRepositoryと同じ保存可否確認に結び付ける。 @trace ARCH-000008 */
export type HostOperationRecording = Readonly<{
  root: Repository;
  recordingCurrent: () => boolean;
}>;

/** Host作成時の用途と実行境界を、既存の記録先に結び付ける。 @trace ARCH-000008 */
export type HostOperationInput = HostOperationRecording &
  Readonly<{
    purpose: HostRecord["purpose"];
    workAttempt?: Readonly<{
      taskId: string;
      attemptId: string;
      workspaceId: string;
      launchGeneration: string;
    }>;
    workDefinition?: WorkTaskDefinition;
    bindWorkHostOperation?: (operationId: string) => object | null;
    acquireWorkHostLock?: (acquire: () => LockResult) => LockResult;
    signal?: AbortSignal;
    executionCurrent?: () => boolean;
    recoveryCurrent?: () => boolean;
  }>;
type WorkTaskDefinition = Extract<
  Awaited<ReturnType<typeof prepareAuthorizedWorkHandoff>>,
  { status: "prepared" }
>["definition"];
type HostRecord = Extract<OperationRecord, { kind: "host_operation" }>;
type HostState = {
  input: HostOperationInput;
  workBinding: string;
  record: HostRecord;
  version: RecordVersion;
  workOperation?: "starting_docker" | "cleaning";
  workMountIsCurrent?: () => boolean;
  docker?: WorkHostDockerPhase;
  cleanupReceipt?: object;
  lock: Lock;
  recoveryBoundaryIdentity?: string;
  recoveryRepository?: NonNullable<
    ReturnType<typeof borrowCoordinatorRecoveryRepository>
  >;
};

type WorkHostRecordObservation = Extract<
  ReturnType<typeof observeWorkHostRecord>,
  { status: "unconfirmed" | "saved" | "observed" }
>;
type WorkHostFailure = Readonly<{
  operationId: string;
  record?: WorkHostRecordObservation;
  physical?: Readonly<{ binding: string; reference: LockReference }>;
}>;
/** 元のHostエラーに作成失敗と未確定な保存・解放の情報を別々に保持する。 @trace ARCH-000008 */
class WorkHostOperationError extends Error {
  readonly #retained: WorkHostFailure | undefined;
  readonly #creation: OwnedOperationDirectoryCreationFailure | undefined;

  constructor(
    message: string,
    retained: WorkHostFailure | undefined,
    options?: ErrorOptions,
    creation?: OwnedOperationDirectoryCreationFailure,
  ) {
    super(message, options);
    this.#retained = retained && Object.freeze(retained);
    this.#creation = creation && Object.freeze(creation);
    // 標準Errorの形を保ち、結果から内部クラスの発行側へ辿れないようにする。
    Object.setPrototypeOf(this, Error.prototype);
  }

  static retain(error: unknown, retained: WorkHostFailure) {
    // Native Errorの値プロパティだけを読む。Proxyやgetterを処置の根拠にしない。
    const native = types.isNativeError(error);
    const descriptor = native
      ? Object.getOwnPropertyDescriptor(error, "message")
      : undefined;
    const message =
      descriptor && Object.hasOwn(descriptor, "value")
        ? descriptor.value
        : undefined;
    const cause = native
      ? Object.getOwnPropertyDescriptor(error, "cause")
      : undefined;
    const outcome = new WorkHostOperationError(
      typeof message === "string" ? message : "work_host_cleanup_unconfirmed",
      {
        ...WorkHostOperationError.observation(error),
        ...retained,
      },
      {
        cause: cause && Object.hasOwn(cause, "value") ? cause.value : error,
      },
    );
    // 別責務のDocker観測を、同じ元エラーを包んだだけで失わない。
    WorkDockerRetention.carry(error, outcome);
    return outcome;
  }

  static observation(error: unknown) {
    return isObject(error) && #retained in error ? error.#retained : undefined;
  }

  static creation(error: unknown) {
    return isObject(error) && #creation in error
      ? (error.#creation ?? null)
      : null;
  }

  static carry<T>(error: T, source: unknown) {
    const observation = WorkHostOperationError.observation(source);
    return observation
      ? WorkHostOperationError.retain(error, observation)
      : error;
  }
}
type TaskHostRecoveryConfirmation = Readonly<{
  recoveryId: string;
  repositoryBinding: string;
  version: RecordVersion;
  attempt: NonNullable<HostOperationInput["workAttempt"]>;
  boundaryIdentity: string;
  releasedDockerStages?: string;
}>;

/** 保存版・排他の不明が付いた元の失敗かだけを確認する。 @trace ARCH-000008 */
export function isWorkHostObservationUnconfirmed(error: unknown): boolean {
  return WorkHostOperationError.observation(error) !== undefined;
}

function holdWorkHostFailure(
  message: string,
  operationId: string,
  result?: ReturnType<typeof observeWorkHostRecord>,
) {
  return result?.status === "unconfirmed" || result?.status === "saved"
    ? new WorkHostOperationError(message, { operationId, record: result })
    : new Error(message);
}

function holdWorkHostLock<T>(
  error: T,
  operationId: string,
  binding: string | undefined,
  reference: LockReference,
) {
  return binding
    ? WorkHostOperationError.retain(error, {
        operationId,
        physical: { binding, reference },
      })
    : error;
}

/** 現在の操作世代と同じHost記録だけを作成・回収に使う。 @trace ARCH-000008 */
function verifyWorkHostRecord(host: HostState) {
  const observed = observeWorkHostRecord(
    hostRecordingAccess(
      host.input,
      host.record.operationId,
      host.lock,
      host.recoveryRepository,
    ),
    host.record.recoveryId,
  );
  if (
    observed.status !== "observed" ||
    !isDeepStrictEqual(observed.record, host.record) ||
    !isDeepStrictEqual(observed.attempt, host.input.workAttempt) ||
    observed.version.revision !== host.version.revision ||
    observed.version.payloadSha256 !== host.version.payloadSha256
  )
    throw holdWorkHostFailure(
      "work_host_record_changed_or_unavailable",
      host.record.operationId,
      observed,
    );
}

type WorkDockerUnconfirmed = Extract<
  ReturnType<typeof registerDockerOperation>,
  { status: "unconfirmed" }
>;
type WorkDockerRecoveryContext = Readonly<{
  owned: object;
  recoveryAccess: object;
}>;
const workDockerRetention = Symbol("workDockerRetention");

/** 同じ応答に元のDocker結果を結び付ける。コピーやProxyは開示の根拠にしない。 @trace ARCH-000008 */
class WorkDockerRetention {
  readonly #outcome: object;
  readonly #context: WorkDockerRecoveryContext;
  readonly #result: WorkDockerUnconfirmed;

  constructor(
    outcome: object,
    context: WorkDockerRecoveryContext,
    result: WorkDockerUnconfirmed,
  ) {
    this.#outcome = outcome;
    this.#context = {
      owned: context.owned,
      recoveryAccess: context.recoveryAccess,
    };
    this.#result = result;
    // 保持値は反射で見えても、保持の移送や開示を呼び出せない。
    Object.freeze(Object.setPrototypeOf(this, null));
    Object.defineProperty(outcome, workDockerRetention, { value: this });
  }

  static #from(outcome: unknown) {
    if (!isObject(outcome) || types.isProxy(outcome)) return null;
    const held: unknown = Object.getOwnPropertyDescriptor(
      outcome,
      workDockerRetention,
    )?.value;
    return isObject(held) && #outcome in held && held.#outcome === outcome
      ? held
      : null;
  }

  static carry(source: unknown, outcome: object) {
    const original = WorkDockerRetention.#from(source);
    if (original)
      new WorkDockerRetention(outcome, original.#context, original.#result);
  }

  static disclose(owned: unknown, outcome: unknown) {
    const original = WorkDockerRetention.#from(outcome);
    return original && original.#context.owned === owned
      ? (original.#result.discloseRetained?.(
          original.#context.recoveryAccess,
        ) ?? null)
      : null;
  }
}
type WorkDockerSave = Extract<
  ReturnType<typeof registerDockerOperation>,
  { record: unknown }
>;
type WorkDockerRecordOwner = {
  owned: object;
  access: object;
  recoveryAccess: object;
  releaseAccess: object;
  recoveryId: string;
  operationId: string;
  consumer: string;
  homeBinding: string;
  host: HostState;
  predecessor?: object;
  predecessorRelease?: ReleasedWorkDockerStage;
  state:
    | "available"
    | "writing"
    | "release_prepared"
    | "released"
    | "terminal"
    | "terminal_unconfirmed"
    | "unconfirmed";
  receipt?: object;
};
/** 元Hostが現在版として返した応答にだけ、次の保存の照合情報を持たせる。 */
class WorkDockerReceipt {
  #record:
    | Readonly<{
        owner: WorkDockerRecordOwner;
        version: RecordVersion;
      }>
    | undefined;

  private constructor(result: WorkDockerSave, owner: WorkDockerRecordOwner) {
    this.#record = { owner, version: Object.freeze({ ...result.version }) };
  }

  static publish(
    result: WorkDockerSave,
    owner: WorkDockerRecordOwner,
  ): WorkDockerSave {
    const receipt = Object.assign(new WorkDockerReceipt(result, owner), result);
    Object.setPrototypeOf(receipt, Object.prototype);
    const previous = owner.receipt;
    if (previous && #record in previous) previous.#record = undefined;
    owner.receipt = receipt;
    return receipt;
  }

  static current(value: unknown) {
    return isObject(value) && #record in value ? value.#record : undefined;
  }
}
type WorkDockerSettlementProgress = {
  saved?: Readonly<{
    observation: AttemptTerminalObservation;
    version: RecordVersion;
  }>;
  completion?: object;
  cleanup?: ReturnType<typeof cleanupOwnedOperationDirectories>;
  terminal?: WorkDockerSave;
};
type PreparedWorkDockerSettlement = Readonly<{
  owner: WorkDockerRecordOwner;
  context: object;
  before: object;
  version: RecordVersion;
  release: WorkDockerSettlementProgress;
}>;

/** Home解放の準備、元の通知、保存済み終端を同じ段階の参照に保持する。 */
class WorkDockerSettlement {
  readonly #prepared: PreparedWorkDockerSettlement;

  constructor(prepared: PreparedWorkDockerSettlement) {
    this.#prepared = prepared;
    Object.setPrototypeOf(this, Object.prototype);
    Object.freeze(this);
  }

  static read(value: unknown) {
    return isObject(value) && #prepared in value ? value.#prepared : undefined;
  }
}
type ReleasedWorkDockerStage = Readonly<{
  owned: object;
  access: object;
  recoveryAccess: object;
  recoveryId: string;
  version: RecordVersion;
  predecessor?: ReleasedWorkDockerStage;
}>;
type WorkHostDockerPhase =
  | Readonly<{ state: "awaiting_release" }>
  | Readonly<{ state: "home_released"; release: ReleasedWorkDockerStage }>;

function workDockerFailure(
  context: WorkDockerRecoveryContext,
  result: WorkDockerUnconfirmed,
) {
  const { status, reason, recoveryId, locks } = result;
  const outcome = {
    status,
    reason,
    ...(recoveryId && { recoveryId }),
    ...(locks && { locks }),
  };
  new WorkDockerRetention(outcome, context, result);
  return Object.freeze(outcome);
}

/** 技術回復後の再照会で不明になった短期ロックを、公開値から分けて同じ結果に保持する。 @trace ARCH-000008 */
export function withWorkDockerRecoveryRetention<T extends object>(
  repository: NonNullable<
    ReturnType<typeof borrowCoordinatorRecoveryRepository>
  >,
  recoveryAccess: NonNullable<ReturnType<typeof recoveryStorageInput>>,
  failure: WorkDockerUnconfirmed,
  outcome: T,
) {
  new WorkDockerRetention(
    outcome,
    { owned: repository.root, recoveryAccess },
    failure,
  );
  return outcome;
}

/** 同じHostで再認可された場合のみ、Docker記録の元不明参照を観測する。 @trace ARCH-000008 */
export function discloseWorkDockerRetention(owned: unknown, outcome: unknown) {
  return WorkDockerRetention.disclose(owned, outcome);
}

/** 元Hostの開始記録が現在の保存版と一致する場合だけ、Executorの起動へ進める。 @trace ARCH-000008 */
export function confirmWorkDockerStartRecord(
  owned: unknown,
  expected: unknown,
) {
  const unavailable = { status: "unavailable" } as const;
  const receipt = WorkDockerReceipt.current(expected);
  const owner = receipt?.owner;
  if (
    !receipt ||
    !owner ||
    owner.owned !== owned ||
    owner.state !== "available"
  )
    return unavailable;
  const observed = observeDockerOperationRecord(owner.access, owner.recoveryId);
  if (observed.status === "unconfirmed") {
    owner.state = "unconfirmed";
    return workDockerFailure(owner, observed);
  }
  return observed.status === "observed" &&
    observed.version.revision === receipt.version.revision &&
    observed.version.payloadSha256 === receipt.version.payloadSha256
    ? ({ status: "confirmed" } as const)
    : unavailable;
}

/** 元Host・元保存応答の版に限って通常のDocker記録を更新する。 @trace ARCH-000008 */
export function persistWorkDockerCheckpoint(
  owned: unknown,
  expected: unknown,
  update:
    | DockerOperationCheckpoint
    | Readonly<{ kind: "resource_not_issued"; value: string }>,
) {
  const receipt = WorkDockerReceipt.current(expected);
  const owner = receipt?.owner;
  if (
    !receipt ||
    !owner ||
    owner.owned !== owned ||
    owner.state !== "available"
  )
    return null;
  const causedByExistingEffect =
    update.kind === "cleanup" ||
    update.kind === "resource_observation" ||
    update.kind === "resource_not_issued";
  if (!causedByExistingEffect && owner.host.input.signal?.aborted) return null;
  owner.state = "writing";
  try {
    const result =
      update.kind === "resource_not_issued"
        ? saveDockerOperationNotIssued(
            owner.releaseAccess,
            owner.recoveryId,
            receipt.version,
            update.value,
          )
        : saveDockerOperationCheckpoint(
            causedByExistingEffect ? owner.releaseAccess : owner.access,
            owner.recoveryId,
            receipt.version,
            update,
          );
    if (result.status === "saved") {
      const published = WorkDockerReceipt.publish(result, owner);
      owner.state = "available";
      return published;
    }
    if (result.status === "unconfirmed") {
      owner.state = "unconfirmed";
      return workDockerFailure(owner, result);
    }
    if (
      result.status === "blocked" &&
      result.reason !== "revision_conflict" &&
      result.reason !== "storage_unavailable"
    ) {
      owner.state = "available";
    }
    return result;
  } finally {
    if (owner.state === "writing") owner.state = "unconfirmed";
  }
}

function observeWorkDockerClosure(
  owned: unknown,
  receipt: unknown,
  before: unknown,
) {
  const current = WorkDockerReceipt.current(receipt);
  const owner = current?.owner;
  if (
    !current ||
    !owner ||
    owner.owned !== owned ||
    owner.state !== "available" ||
    !isObject(before) ||
    !verifyAttemptResourcesClosed(
      before,
      owner.operationId,
      owner.recoveryId,
      owner.homeBinding,
    )
  )
    return null;
  return { current, owner };
}

/** 保存前のExecutor通知が同じ生存中のDocker操作に属することを確認する。 @trace ARCH-000008 */
export function verifyWorkDockerResourcesClosed(
  owned: unknown,
  receipt: unknown,
  before: unknown,
): boolean {
  return observeWorkDockerClosure(owned, receipt, before) !== null;
}

/** 物理解放前の真正なExecutor通知に、同じDockerの現在保存版と終端の照合を結び付ける。 @trace ARCH-000008 */
export function prepareWorkDockerSettlement(
  owned: unknown,
  receipt: unknown,
  before: unknown,
) {
  const verified = observeWorkDockerClosure(owned, receipt, before);
  if (!verified || !isObject(before)) return null;
  const { current, owner } = verified;
  owner.state = "writing";
  try {
    const release: WorkDockerSettlementProgress = {};
    const context = prepareDockerSettlement(
      {
        ...owner.releaseAccess,
        captureCleanupVerification: () => (outcome: unknown) =>
          verifyOwnedOperationCleanupOutcome(outcome, owned),
        observeTerminal: (
          result: unknown,
          operationId: string,
          recoveryId: string,
        ) => {
          const observation = release.saved?.observation;
          if (
            !observation ||
            observation.operationId !== operationId ||
            observation.recoveryId !== recoveryId ||
            !verifyReleasedAttemptCompletion(result, observation)
          )
            return null;
          const failure = observation.primaryFailure;
          // 実行時の詳細診断は報告用。閉じた保存契約へは既存の一次失敗だけを渡す。
          const primaryFailure = failure && {
            purpose: failure.purpose,
            stage: failure.stage,
            reason: failure.reason,
            exceptionCode: failure.exceptionCode,
            commandHandleObtained: failure.commandHandleObtained,
            responseObserved: failure.responseObserved,
            receiptRecorded: failure.receiptRecorded,
            commandObservation: failure.commandObservation,
            ...(failure.authenticationStatus === undefined
              ? {}
              : {
                  authenticationStatus: failure.authenticationStatus,
                }),
            ...(failure.turnCountDiagnostic === undefined
              ? {}
              : {
                  turnCountDiagnostic: failure.turnCountDiagnostic,
                }),
          };
          const reviewDetails = readWorkReviewDetails(result, observation);
          return {
            ...observation,
            primaryFailure,
            recoveryCompleted: true,
            ...(reviewDetails && { reviewDetails }),
          };
        },
        observeHomeRelease: (
          after: unknown,
          operationId: string,
          recoveryId: string,
          version: RecordVersion,
        ) =>
          version.revision === current.version.revision &&
          version.payloadSha256 === current.version.payloadSha256 &&
          verifyAttemptHomeRelease(
            after,
            before,
            operationId,
            recoveryId,
            owner.homeBinding,
          ),
      },
      owner.recoveryId,
      owner.consumer,
    );
    if (!context) return null;
    const token = new WorkDockerSettlement({
      owner,
      context,
      before,
      version: current.version,
      release,
    });
    owner.state = "release_prepared";
    return token;
  } finally {
    if (owner.state === "writing") owner.state = "available";
  }
}

/** 機密判定を通った元の解放済みレビュー本文だけを一式で渡す。 */
export function readWorkReviewDetails(
  completion: unknown,
  observation: unknown,
) {
  const summary = readReleasedAttemptReviewSummary(completion, observation);
  if (summary === null || containsRecognizedSecretMaterial(null, summary))
    return null;
  const result = completion as CompletionResult<"attempt">;
  const review = readWorkReviewSummary(result, 0);
  if (!review) return null;
  const findings = result.reviewFindings ?? [];
  if (
    findings.length !== review.findingCount ||
    findings.some(
      ({ path, message }) =>
        containsRecognizedSecretMaterial(path, "") ||
        containsRecognizedSecretMaterial(null, message),
    )
  )
    return null;
  return Object.freeze({ summary, findings: Object.freeze([...findings]) });
}

/** 同じLeaseの実解放通知だけを保存し、確定後にだけ元Hostの回収を許可する。 @trace ARCH-000008 */
export async function persistWorkDockerHomeRelease(
  owned: unknown,
  token: unknown,
  after: unknown,
) {
  const prepared = WorkDockerSettlement.read(token);
  const owner = prepared?.owner;
  if (
    !prepared ||
    !owner ||
    owner.owned !== owned ||
    owner.state !== "release_prepared" ||
    !verifyAttemptHomeRelease(
      after,
      prepared.before,
      owner.operationId,
      owner.recoveryId,
      owner.homeBinding,
    )
  )
    return null;
  owner.state = "writing";
  try {
    const save = () =>
      saveVerifiedDockerHomeRelease(prepared.context, prepared.version, after);
    const result = await retryWhile(
      save(),
      STORAGE_CONTENTION,
      isStorageContention,
      save,
    );
    if (result.status === "unconfirmed")
      return workDockerFailure(owner, result);
    if (result.status === "saved") {
      const version = Object.freeze({ ...result.version });
      prepared.release.saved = { observation: after, version };
      owner.host.docker = {
        state: "home_released",
        release: {
          owned: owner.owned,
          access: owner.releaseAccess,
          recoveryAccess: owner.recoveryAccess,
          recoveryId: owner.recoveryId,
          version,
          ...(owner.predecessorRelease && {
            predecessor: owner.predecessorRelease,
          }),
        },
      };
      owner.state = "released";
    }
    return result;
  } finally {
    if (owner.state === "writing") owner.state = "unconfirmed";
  }
}

/** Home解放を保存した同じ終結参照で、元Hostと元Executorの終端だけを確定する。 @trace ARCH-000008 */
export function persistWorkDockerCompletion(
  owned: unknown,
  token: unknown,
  cleanup: unknown,
  completion: unknown,
) {
  const prepared = WorkDockerSettlement.read(token);
  const owner = prepared?.owner;
  const released = prepared?.release.saved;
  if (
    !prepared ||
    !owner ||
    owner.owned !== owned ||
    (owner.state !== "released" &&
      owner.state !== "terminal" &&
      owner.state !== "terminal_unconfirmed") ||
    !released ||
    !verifyOwnedOperationCleanupOutcome(cleanup, owned) ||
    !verifyReleasedAttemptCompletion(completion, released.observation)
  )
    return null;
  const previous = owner.state;
  owner.state = "writing";
  try {
    let version = released.version;
    if (previous !== "released") {
      const current = observeDockerSettlement(prepared.context);
      if (current.status !== "observed") {
        owner.state = previous;
        return current.status === "unconfirmed"
          ? workDockerFailure(owner, current)
          : current;
      }
      // 再入場は元の解放版または同じ終端の読戻しだけ。後者の本文はWriterが再照合する。
      if (current.record.operation.phase === "terminal")
        version = current.version;
      else if (
        previous === "terminal" ||
        current.version.revision !== version.revision ||
        current.version.payloadSha256 !== version.payloadSha256
      ) {
        owner.state = previous;
        return { status: "blocked", reason: "revision_conflict" } as const;
      }
    }
    const result = completeDockerOperationRecord(
      prepared.context,
      version,
      cleanup,
      completion,
    );
    owner.state =
      result.status === "saved"
        ? "terminal"
        : result.status === "unconfirmed"
          ? "terminal_unconfirmed"
          : previous;
    return result.status === "unconfirmed"
      ? workDockerFailure(owner, result)
      : result;
  } finally {
    if (owner.state === "writing") owner.state = "terminal_unconfirmed";
  }
}

async function saveWorkDockerStageRelease(
  owned: object,
  token: object,
  after: object,
  completion: object,
  maySettle: () => boolean,
) {
  const prepared = WorkDockerSettlement.read(token);
  const invalid = { status: "invalid" } as const;
  if (!prepared || prepared.owner.owned !== owned) return invalid;
  const release = prepared.release;
  if (
    (release.completion !== undefined &&
      (release.completion !== completion ||
        release.saved?.observation !== after)) ||
    !verifyReleasedAttemptCompletion(completion, after)
  )
    return invalid;
  if (!maySettle() || prepared.owner.state === "unconfirmed")
    return { status: "settlement_unavailable" } as const;

  if (release.completion === undefined) {
    const result = await persistWorkDockerHomeRelease(owned, token, after);
    if (result?.status === "unconfirmed")
      return { status: "release_unconfirmed", failure: result } as const;
    if (result?.status === "blocked")
      return { status: "release_blocked" } as const;
    if (result?.status !== "saved") return invalid;
    release.completion = completion;
    if (!maySettle()) return { status: "settlement_unavailable" } as const;
  }
  return { status: "released", prepared } as const;
}

/** 次の段階へ進む場合はHome解放だけを確定し、元Hostは維持する。 @trace ARCH-000008 */
export async function finishWorkDockerStageResources(
  owned: object,
  token: object,
  after: object,
  completion: object,
  maySettle: () => boolean,
) {
  const result = await saveWorkDockerStageRelease(
    owned,
    token,
    after,
    completion,
    maySettle,
  );
  return result.status === "released"
    ? ({ status: "released" } as const)
    : result;
}

/** Home解放、Host回収、Docker終端を元の通知だけで確定する。Taskは更新しない。 @trace ARCH-000008 */
export async function finishWorkDockerResources(
  owned: object,
  token: object,
  after: object,
  completion: object,
  maySettle: () => boolean,
  onHostCleaned: () => void,
) {
  const result = await saveWorkDockerStageRelease(
    owned,
    token,
    after,
    completion,
    maySettle,
  );
  if (result.status !== "released") return result;
  const { owner, release } = result.prepared;
  // 保存順の逆向きに結び付いた元の段階だけを、同じHost清掃で閉じる。
  const predecessors: {
    token: object;
    release: WorkDockerSettlementProgress;
    completion: object;
  }[] = [];
  for (let preceding = owner.predecessor; preceding; ) {
    const stage = WorkDockerSettlement.read(preceding);
    if (
      !stage ||
      stage.owner.owned !== owned ||
      !stage.release.saved ||
      !stage.release.completion
    )
      return { status: "settlement_unavailable" } as const;
    predecessors.push({
      token: preceding,
      release: stage.release,
      completion: stage.release.completion,
    });
    preceding = stage.owner.predecessor;
  }
  if (!release.cleanup) {
    // 途中の段階の完了結果で、後から起動した段階のHostまで清掃しない。
    const phase = owner.host.docker;
    if (
      phase?.state !== "home_released" ||
      phase.release.recoveryId !== owner.recoveryId
    )
      return { status: "settlement_unavailable" } as const;
    try {
      const cleanup = cleanupOwnedOperationDirectories(owned);
      if (verifyOwnedOperationCleanupOutcome(cleanup, owned) !== "completed")
        return { status: "cleanup_unconfirmed" } as const;
      release.cleanup = cleanup;
    } catch (error) {
      return { status: "cleanup_unconfirmed", error } as const;
    }
    onHostCleaned();
  }
  const last = { token, release, completion };
  const stages: WorkDockerSave[] = [];
  for (const stage of [...predecessors.reverse(), last]) {
    if (stage.release.terminal) {
      stages.push(stage.release.terminal);
      continue;
    }
    const result = persistWorkDockerCompletion(
      owned,
      stage.token,
      release.cleanup,
      stage.completion,
    );
    if (result?.status === "unconfirmed")
      return { status: "terminal_unconfirmed", failure: result } as const;
    if (
      result?.status !== "saved" ||
      !result.record.operation.outcome?.cleanupConfirmed
    )
      return { status: "terminal_blocked" } as const;
    stage.release.terminal = result;
    stages.push(result);
  }
  if (!release.terminal) return { status: "terminal_blocked" } as const;
  return {
    status: "recorded",
    terminal: release.terminal,
    stages: Object.freeze(stages),
  } as const;
}

/** 元の終結参照にDocker終端が確定したかを確認する。 @trace ARCH-000008 */
export function isWorkDockerTerminalRecorded(
  owned: object,
  token: object,
): boolean {
  const prepared = WorkDockerSettlement.read(token);
  return (
    prepared?.owner.owned === owned && prepared.release.terminal !== undefined
  );
}

/** 生存中の同じWork HostにだけDocker開始記録を書き、起動権限は発行しない。 @trace ARCH-000008 */
export async function registerWorkHostDockerIntent(
  owned: unknown,
  prepare: (
    scope: Readonly<{ operationId: string; repositoryBinding: string }>,
  ) => string | null,
  predecessor?: object,
): Promise<ReturnType<typeof registerDockerOperation> | null> {
  if (!isObject(owned)) return null;
  const identity = ownedIdentities.read(owned);
  const host = identity?.host;
  if (
    !identity ||
    !host?.workBinding ||
    host.record.phase !== "active" ||
    host.record.purpose !== "task" ||
    host.record.cleanup !== "not_requested" ||
    host.workOperation !== undefined
  )
    return null;
  const previousPhase = host.docker;
  const alreadyStarted = previousPhase !== undefined;
  const previous = WorkDockerSettlement.read(predecessor);
  const version = previous?.release.saved?.version;
  const previousRelease =
    previous && previousPhase?.state === "home_released"
      ? previousPhase.release
      : undefined;
  const completion = previous?.release.completion;
  if (
    alreadyStarted !== (predecessor !== undefined) ||
    (predecessor &&
      (!previous ||
        previous.owner.owned !== owned ||
        previous.owner.state !== "released" ||
        !previousRelease ||
        previousRelease.recoveryId !== previous.owner.recoveryId ||
        !version ||
        previousRelease.version.revision !== version.revision ||
        previousRelease.version.payloadSha256 !== version.payloadSha256 ||
        !completion))
  )
    return null;
  const recording = () => {
    try {
      if (host.input.recordingCurrent() !== true) return false;
      ownedOperationGeneration(owned, identity);
      return (
        host.record.phase === "active" &&
        host.record.cleanup === "not_requested" &&
        !!host.record.rootIdentity &&
        fs.realpathSync.native(identity.root) === identity.root &&
        identityMatchesRecord(identity.root, host.record.rootIdentity)
      );
    } catch {
      return false;
    }
  };
  const current = () => {
    try {
      return (
        !host.input.signal?.aborted &&
        (!host.input.executionCurrent ||
          host.input.executionCurrent() === true) &&
        recording()
      );
    } catch {
      return false;
    }
  };
  host.workOperation = "starting_docker";
  host.docker ??= { state: "awaiting_release" };
  let enteredWriter = false;
  try {
    const directory = resolveVerifiedRepositoryRoot(host.input.root);
    if (!directory) return null;
    try {
      if (!current()) return null;
      validateOwnedOperationIdentity(owned, identity);
      verifyWorkHostRecord(host);
    } catch (error) {
      if (isWorkHostObservationUnconfirmed(error)) throw error;
      return null;
    }
    const identityJson = prepare(
      Object.freeze({
        operationId: identity.operationId,
        repositoryBinding: host.workBinding,
      }),
    );
    if (!identityJson || !current()) return null;
    enteredWriter = true;
    const makeAccess = (revalidate: () => boolean) => ({
      observeRepository: () => ({
        root: { directory },
        operationId: identity.operationId,
        purpose: "execution",
        revalidate,
      }),
    });
    const access = makeAccess(current);
    const makeSettlementAccess = (revalidate: () => boolean) => ({
      observeSettlementRepository: () => ({
        root: { directory },
        operationId: identity.operationId,
        purpose: "settlement",
        revalidate,
      }),
    });
    const releaseAccess = {
      ...makeAccess(recording),
      ...makeSettlementAccess(() => host.input.recordingCurrent() === true),
    };
    const recoveryCurrent = host.input.recoveryCurrent;
    const recoveryAccess = recoveryCurrent
      ? {
          ...makeAccess(recoveryCurrent),
          ...makeSettlementAccess(recoveryCurrent),
        }
      : releaseAccess;
    // 書込み結果が不明なら、前段階だけの解放をHost全体の回収に使えない。
    if (previousRelease) host.docker = { state: "awaiting_release" };
    const save = () =>
      registerDockerOperation(
        access,
        identityJson,
        previous && completion
          ? { settlement: previous.context, completion }
          : undefined,
      );
    const result = await retryWhile(
      save(),
      STORAGE_CONTENTION,
      isStorageContention,
      save,
      host.input.signal,
    );
    if (result.status === "unconfirmed")
      return workDockerFailure({ owned, recoveryAccess }, result);
    if (result.status === "saved") {
      const { consumer, stableLogicalHomeBindingHash } = JSON.parse(
        result.record.operation.identityJson,
      );
      return WorkDockerReceipt.publish(result, {
        owned,
        access,
        recoveryAccess,
        releaseAccess,
        recoveryId: result.record.operation.recoveryId,
        operationId: identity.operationId,
        consumer,
        homeBinding: stableLogicalHomeBindingHash,
        host,
        ...(predecessor && { predecessor }),
        ...(previousRelease && { predecessorRelease: previousRelease }),
        state: "available",
      });
    }
    if (
      result.status === "blocked" &&
      result.reason !== "already_exists" &&
      result.reason !== "storage_unavailable"
    )
      enteredWriter = false;
    return result;
  } finally {
    if (!enteredWriter) {
      if (previousPhase) host.docker = previousPhase;
      else delete host.docker;
    }
    delete host.workOperation;
  }
}
function hostRecordingAccess(
  input: HostOperationRecording,
  operationId: string,
  lock?: Lock,
  recoveryRepository?: HostState["recoveryRepository"],
) {
  const directory =
    recoveryRepository?.repositoryRoot ??
    resolveVerifiedRepositoryRoot(input.root);
  if (!directory) return null;
  return Object.freeze({
    root: { directory },
    revalidate: (
      operation: string,
      target: Readonly<{ operationId: string }>,
    ) =>
      operation === "operation.record" &&
      target.operationId === operationId &&
      input.recordingCurrent() === true &&
      (!recoveryRepository || recoveryRepository.revalidate()) &&
      (!lock || lock.assertLive()),
  });
}
function requireHostExecutionCurrent(input: HostOperationInput): void {
  if (
    input.recordingCurrent() !== true ||
    input.signal?.aborted ||
    (input.executionCurrent && input.executionCurrent() !== true)
  )
    throw Error("owned_operation_creation_cancelled_or_unavailable");
}
function writeHostCheckpoint(host: HostState, candidate: HostRecord): void {
  const saved = saveWorkHostRecord(
    hostRecordingAccess(
      host.input,
      candidate.operationId,
      host.lock,
      host.recoveryRepository,
    ),
    candidate,
    host.version,
  );
  if (saved.status !== "saved")
    throw holdWorkHostFailure(
      "host_operation_checkpoint_unconfirmed",
      candidate.operationId,
      saved,
    );
  host.record = snapshotJsonValue(saved.record) as HostRecord;
  host.version = saved.version;
  if (saved.record.phase === "terminal" && saved.record.cleanup === "confirmed")
    host.cleanupReceipt = saved;
}
const HOST_CHILD_NAMES = Object.freeze({
  workspace: "workspace",
  providerHome: "provider-home",
  tmp: "tmp",
  events: "events",
  projection: "projection",
  management: "management",
});

/** 専用Rootは検証済みRepositoryと元操作IDだけから導く。 @trace ARCH-000008 */
function ownedHostRoot(host: HostState): string {
  const paths = host.recoveryRepository
    ? resolveRepositoryExecutionDataPathsFromValidatedRoot(
        host.recoveryRepository.repositoryRoot,
      )
    : resolveRepositoryExecutionDataPaths(host.input.root);
  if (!paths) throw Error("host_operation_repository_unavailable");
  return path.join(paths.coordinator, host.record.operationId);
}
/** DIが観測したProbe資源を同じ元Hostへ保存する。 @trace ARCH-000008 */
export function recordOwnedHostResources(
  management: unknown,
  resources: HostRecord["resources"],
): void {
  const { identity } = ownedOperationFromManagementCapability(management);
  if (identity.host.record.purpose !== "isolation_probe")
    throw Error("host_operation_probe_required");
  writeHostCheckpoint(identity.host, { ...identity.host.record, resources });
}
/** Probe専用Hostの四所在と同じ版だけを借りる。Taskの実行・外部送信は許可しない。 @trace ARCH-000008 */
export function bindOwnedIsolationProbe(owned: unknown) {
  const identity = ownedIdentity(owned);
  if (
    !isObject(owned) ||
    !identity ||
    identity.host.record.purpose !== "isolation_probe"
  )
    throw Error("host_operation_probe_required");
  const { host } = identity;
  const read = () => {
    const children = validateOwnedOperationIdentity(owned, identity);
    return {
      ...readIsolationProbeCheckpoint(host),
      mounts: {
        workspace: children.workspace.root,
        providerHome: children.providerHome.root,
        tmp: children.tmp.root,
        management: children.management.root,
      },
    };
  };
  return Object.freeze({
    read,
    record(resources: HostRecord["resources"]) {
      read();
      writeHostCheckpoint(host, { ...host.record, resources });
    },
  });
}

function readIsolationProbeCheckpoint(host: HostState) {
  if (host.record.purpose !== "isolation_probe")
    throw Error("host_operation_probe_required");
  verifyWorkHostRecord(host);
  return { record: host.record, payloadSha256: host.version.payloadSha256 };
}

/** Probe回復には、回復元と結合した分割保存一件を渡す。 @trace ARCH-000008 */
export function readIsolationProbeRecoveryOperation(capability: unknown) {
  const host = HostRecoveryGeneration.read(capability);
  return host ? readIsolationProbeCheckpoint(host) : null;
}

/** 同じ回復OwnerのProbe観測を元Hostへ保存する。 @trace ARCH-000008 */
export function recordHostRecoveryResources(
  capability: unknown,
  resources: HostRecord["resources"],
): void {
  const host = HostRecoveryGeneration.read(capability);
  if (host?.record.purpose !== "isolation_probe")
    throw Error("host_operation_probe_required");
  writeHostCheckpoint(host, { ...host.record, resources });
}

/** Writer再認可内でも読める実体観測。State Lockへ再入しない。 @trace ARCH-000008 */
export function observeHostRecoveryRoot(
  capability: unknown,
): "present" | "absent" | "unknown" {
  const host = HostRecoveryGeneration.read(capability);
  if (!host?.lock.assertLive() || host.input.recordingCurrent() !== true)
    return "unknown";
  try {
    const root = ownedHostRoot(host),
      observed = observeFilesystemEntry(root);
    if (observed === "unknown") return "unknown";
    if (observed === "confirmed_absent") return "absent";
    const stat = fs.lstatSync(root);
    return host.record.rootIdentity &&
      stat.isDirectory() &&
      !stat.isSymbolicLink() &&
      fs.realpathSync(root) === root &&
      identityMatchesRecord(root, host.record.rootIdentity)
      ? "present"
      : "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * 解放後の保存では、確定済みディレクトリ内の専用Rootの明示不存在だけを肯定する。
 * @trace ARCH-000008
 * @precondition 同じ回復Ownerが直前に保存先の実体結合を再確認している。
 * @boundary Git配置の再確認や回復資格の発行は行わない。
 */
export function isHostOperationRootAbsent(
  confirmedDirectory: string,
  operationId: string,
): boolean {
  return observeHostOperationAbsence(confirmedDirectory, operationId) !== null;
}

/** 同じHostの不存在を認めた親領域を返す。観測不能は不存在にしない。 @trace ARCH-000008 */
export function observeHostOperationAbsence(
  confirmedDirectory: string,
  operationId: string,
): string | null {
  try {
    if (!/^OP-[0-9]{6,}$/u.test(operationId)) return null;
    const parent = observeExecutionDataArea(
      resolveRepositoryExecutionDataPathsFromValidatedRoot(confirmedDirectory),
      "coordinator",
    );
    return parent.status === "ready" &&
      observeFilesystemEntry(path.join(parent.directory, operationId)) ===
        "confirmed_absent"
      ? parent.boundaryIdentity
      : null;
  } catch {
    return null;
  }
}
/** 子資源終結と同じ実体Receiptを照合してからRootを回収する。 @trace ARCH-000008 */
function cleanupHostRoot(
  host: HostState,
  recovery?: Readonly<{
    directoryIsCurrent: () => boolean;
    mayRemove: () => boolean;
  }>,
  automatic = false,
): void {
  const releaseChecks: (() => boolean)[] = [];
  if (host.docker) {
    if (host.docker.state !== "home_released")
      throw Error("work_host_docker_recovery_required");
    let released: ReleasedWorkDockerStage | undefined = host.docker.release;
    while (released) {
      let versionStillCurrent: (() => boolean) | undefined;
      const persisted = observeDockerOperationRecord(
        released.access,
        released.recoveryId,
        (check) => {
          versionStillCurrent = check;
        },
      );
      if (
        persisted.status !== "observed" ||
        !versionStillCurrent ||
        persisted.version.revision !== released.version.revision ||
        persisted.version.payloadSha256 !== released.version.payloadSha256
      ) {
        const error = Error("work_host_docker_recovery_required");
        if (persisted.status === "unconfirmed")
          new WorkDockerRetention(error, released, persisted);
        throw error;
      }
      releaseChecks.push(versionStillCurrent);
      released = released.predecessor;
    }
  }
  verifyWorkHostRecord(host);
  if (
    host.record.resources?.checkpoints.some(
      (c) => c.submission !== "not_issued" && c.observation !== "absent",
    )
  )
    throw Error("host_operation_probe_resources_unsettled");
  if (recovery && (!recovery.directoryIsCurrent() || !recovery.mayRemove()))
    throw Error("host_operation_recovery_boundary_changed");
  const root = ownedHostRoot(host);
  const observed = observeFilesystemEntry(root);
  if (observed === "unknown")
    throw Error("host_operation_root_observation_unknown");
  if (
    recovery &&
    observed === "confirmed_absent" &&
    host.record.rootIdentity !== null &&
    host.record.phase !== "terminal"
  )
    // 回収の着手印だけでは、削除と別所在への移動を区別できない。
    throw Error("host_operation_root_absent_without_terminal_evidence");
  if (host.record.phase === "terminal") {
    if (host.record.cleanup !== "confirmed" || observed !== "confirmed_absent")
      throw Error("host_operation_terminal_root_present");
    return;
  }
  const checkPresentRoot = () => {
    const metadata = fs.lstatSync(root);
    if (
      !host.record.rootIdentity ||
      !metadata.isDirectory() ||
      metadata.isSymbolicLink() ||
      fs.realpathSync(root) !== root ||
      !identityMatchesRecord(root, host.record.rootIdentity)
    )
      throw Error("host_operation_root_identity_unknown");
    const known = new Map<string, HostRecord["rootIdentity"]>(
      Object.entries(host.record.childIdentities).map(([key, identity]) => [
        HOST_CHILD_NAMES[key as keyof typeof HOST_CHILD_NAMES],
        identity,
      ]),
    );
    const management = HOST_CHILD_NAMES.management;
    if (
      automatic &&
      known.has(management) &&
      !observeDockerCommandConfigsAbsent(path.join(root, management))
    )
      throw Error("host_docker_command_completion_unconfirmed");
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      const identity = known.get(entry.name),
        child = path.join(root, entry.name);
      if (
        !identity ||
        !entry.isDirectory() ||
        entry.isSymbolicLink() ||
        fs.realpathSync(child) !== child ||
        !identityMatchesRecord(child, identity)
      )
        throw Error("host_operation_child_identity_unknown");
    }
  };
  if (observed === "present") checkPresentRoot();
  writeHostCheckpoint(host, { ...host.record, cleanup: "pending" });
  try {
    if (!releaseChecks.every((check) => check()))
      throw Error("work_host_docker_recovery_required");
    if (recovery && (!recovery.directoryIsCurrent() || !recovery.mayRemove()))
      throw Error("host_operation_recovery_boundary_changed");
    if (observed === "present") {
      checkPresentRoot();
      fs.rmSync(root, { recursive: true, force: false });
    }
    requireConfirmedAbsent(root, "host_operation_cleanup_unconfirmed");
    if (recovery && !recovery.directoryIsCurrent())
      throw Error("host_operation_recovery_boundary_changed");
    writeHostCheckpoint(host, {
      ...host.record,
      phase: "terminal",
      cleanup: "confirmed",
    });
  } catch (cause) {
    if (recovery && isWorkHostObservationUnconfirmed(cause)) throw cause;
    try {
      writeHostCheckpoint(host, { ...host.record, cleanup: "unknown" });
    } catch (error) {
      if (recovery && isWorkHostObservationUnconfirmed(error)) {
        const failure = new Error(
          "work_task_host_cleanup_outcome_unconfirmed",
          {
            cause,
          },
        );
        throw WorkHostOperationError.carry(failure, error);
      }
    }
    throw cause;
  }
}

/** 一つの操作Rootと実体Receiptを、同じEM記録・実Lockへ結合する。 @trace ARCH-000008 */
type OwnedIdentity = Readonly<{
  capabilityLifetime: CapabilityLifetime;
  operationId: string;
  parent: string;
  root: string;
  filesystem: FilesystemIdentity;
  createdAt: string;
  host: HostState;
  children?: ChildSnapshots;
  mounts?: Readonly<{
    workspace: DirectorySnapshot;
    providerHome: DirectorySnapshot;
    tmp: DirectorySnapshot;
  }>;
}>;

/**
 * execution-environmentで使用する所有 Operation Directoriesの値契約を定義する。
 *
 * @responsibility 所有 Operation DirectoriesのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape OwnedOperationDirectoriesが表すProperty、識別子およびRelationを型として固定する。
 * @invariant OwnedOperationDirectoriesで宣言した値と責務の対応を維持する。
 * @boundary N/A: OwnedOperationDirectoriesの宣言は外部境界を開かない。
 * @security OwnedOperationDirectoriesはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility OwnedOperationDirectoriesの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type OwnedOperationDirectories = {
  parent: string;
  root: string;
  directories: OperationDirectories | null;
  hostRecoveryId: string | null;
};

const ownedIdentities = createCapabilityKind<OwnedIdentity>();

/**
 * execution-environmentで使用する所有 Operation Directory Creation 失敗の値契約を定義する。
 *
 * @responsibility 所有 Operation Directory Creation 失敗のProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape OwnedOperationDirectoryCreationFailureが表すProperty、識別子およびRelationを型として固定する。
 * @invariant OwnedOperationDirectoryCreationFailureで宣言した値と責務の対応を維持する。
 * @boundary N/A: OwnedOperationDirectoryCreationFailureの宣言は外部境界を開かない。
 * @security OwnedOperationDirectoryCreationFailureはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility OwnedOperationDirectoryCreationFailureの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type OwnedOperationDirectoryCreationFailure = Readonly<{
  cleanupConfirmed: boolean;
  manualRecoveryRequired: boolean;
  hostRecoveryId: string | null;
}>;

/**
 * throw 所有 Operation Directory Creation 失敗を決定する。
 *
 * @responsibility throw 所有 Operation Directory Creation 失敗の導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input cause: unknown、details: OwnedOperationDirectoryCreationFailure
 * @returns neverを返す。
 * @precondition 「cause: unknown、details: OwnedOperationDirectoryCreationFailure」がthrowOwnedOperationDirectoryCreationFailureの入力契約を満たす。
 * @postcondition throwOwnedOperationDirectoryCreationFailureの責務を完了した結果だけを返す。
 * @effect N/A: throwOwnedOperationDirectoryCreationFailureは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure throwOwnedOperationDirectoryCreationFailureは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant throwOwnedOperationDirectoryCreationFailureは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: throwOwnedOperationDirectoryCreationFailureはProcess内の同一Subsystemで完結する。
 * @security throwOwnedOperationDirectoryCreationFailureはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: throwOwnedOperationDirectoryCreationFailureは共有非同期状態を持たない同期処理である。
 */
function throwOwnedOperationDirectoryCreationFailure(
  cause: unknown,
  details: OwnedOperationDirectoryCreationFailure,
): never {
  throw new WorkHostOperationError(
    "owned_operation_directory_creation_failed",
    WorkHostOperationError.observation(cause),
    { cause },
    details,
  );
}

/**
 * 所有 Operation Directory Creation 失敗を分類する。
 *
 * @responsibility 所有 Operation Directory Creation 失敗の分類条件、相互排他的な結果、判断不能境界を所有する。
 * @trace ARCH-000008
 * @input error: unknown
 * @returns classifyOwnedOperationDirectoryCreationFailureの計算結果を返す。
 * @precondition 「error: unknown」がclassifyOwnedOperationDirectoryCreationFailureの入力契約を満たす。
 * @postcondition classifyOwnedOperationDirectoryCreationFailureの責務を完了した結果だけを返す。
 * @effect N/A: classifyOwnedOperationDirectoryCreationFailureは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: classifyOwnedOperationDirectoryCreationFailureは独自の失敗分岐を所有しない。
 * @invariant classifyOwnedOperationDirectoryCreationFailureは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: classifyOwnedOperationDirectoryCreationFailureはProcess内の同一Subsystemで完結する。
 * @security classifyOwnedOperationDirectoryCreationFailureはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: classifyOwnedOperationDirectoryCreationFailureは共有非同期状態を持たない同期処理である。
 */
export function classifyOwnedOperationDirectoryCreationFailure(error: unknown) {
  return WorkHostOperationError.creation(error);
}

/**
 * execution-environmentで使用するMount Capability Identityの値契約を定義する。
 *
 * @responsibility Mount Capability IdentityのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape MountCapabilityIdentityが表すProperty、識別子およびRelationを型として固定する。
 * @invariant MountCapabilityIdentityで宣言した値と責務の対応を維持する。
 * @boundary N/A: MountCapabilityIdentityの宣言は外部境界を開かない。
 * @security MountCapabilityIdentityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility MountCapabilityIdentityの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type MountCapabilityIdentity = Readonly<{
  owned: object;
  children: ChildSnapshots;
}>;

const mountCapabilities = createCapabilityKind<MountCapabilityIdentity>();

/**
 * execution-environmentで使用するOperation Context Identityの値契約を定義する。
 *
 * @responsibility Operation Context IdentityのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape OperationContextIdentityが表すProperty、識別子およびRelationを型として固定する。
 * @invariant OperationContextIdentityで宣言した値と責務の対応を維持する。
 * @boundary N/A: OperationContextIdentityの宣言は外部境界を開かない。
 * @security OperationContextIdentityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility OperationContextIdentityの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type OperationContextIdentity = Readonly<{
  owned: object;
  operationId: string;
  createdAt: string;
}>;

const operationContextCapabilities =
  createCapabilityKind<OperationContextIdentity>();

/**
 * execution-environmentで使用するOperation Management Identityの値契約を定義する。
 *
 * @responsibility Operation Management IdentityのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape OperationManagementIdentityが表すProperty、識別子およびRelationを型として固定する。
 * @invariant OperationManagementIdentityで宣言した値と責務の対応を維持する。
 * @boundary N/A: OperationManagementIdentityの宣言は外部境界を開かない。
 * @security OperationManagementIdentityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility OperationManagementIdentityの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type OperationManagementIdentity = Readonly<{
  owned: object;
  operationId: string;
  createdAt: string;
}>;

/**
 * execution-environmentで使用する所有 Operation Management Bindingの値契約を定義する。
 *
 * @responsibility 所有 Operation Management BindingのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape OwnedOperationManagementBindingが表すProperty、識別子およびRelationを型として固定する。
 * @invariant OwnedOperationManagementBindingで宣言した値と責務の対応を維持する。
 * @boundary N/A: OwnedOperationManagementBindingの宣言は外部境界を開かない。
 * @security OwnedOperationManagementBindingはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility OwnedOperationManagementBindingの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type OwnedOperationManagementBinding = Readonly<{
  operationId: string;
  createdAt: string;
  managementScopeBound: true;
}>;

const operationManagementCapabilities =
  createCapabilityKind<OperationManagementIdentity>();

/** 同じRootの生存中Ownerだけを保持する短命Control。 @trace ARCH-000008 */
type OperationGenerationState = {
  owned: object;
  root: string;
  operationId: string;
  retired: boolean;
  generationLock: Lock | null;
};

const operationGenerationsByKey = new Map<string, OperationGenerationState>();

const operationGenerationByRoot = new Map<string, OperationGenerationState>();

/**
 * Objectかを判定する。
 *
 * @responsibility Objectの判定条件とtrue／false境界を所有する。
 * @trace ARCH-000008
 * @input value: unknown
 * @returns value is objectを返す。
 * @precondition 「value: unknown」がisObjectの入力契約を満たす。
 * @postcondition isObjectの責務を完了した結果だけを返す。
 * @effect N/A: isObjectは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isObjectは独自の失敗分岐を所有しない。
 * @invariant isObjectは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isObjectはProcess内の同一Subsystemで完結する。
 * @security isObjectはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: isObjectは共有非同期状態を持たない同期処理である。
 */
function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}

/**
 * Operation Idを構築する。
 *
 * @responsibility Operation Idの構築入力、生成結果、不正入力の拒否境界を所有する。
 * @trace ARCH-000008
 * @input N/A: 実行時引数を受け取らない。
 * @returns stringを返す。
 * @precondition 「N/A: 実行時引数を受け取らない。」がcreateOperationIdの入力契約を満たす。
 * @postcondition createOperationIdの責務を完了した結果だけを返す。
 * @effect N/A: createOperationIdは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: createOperationIdは独自の失敗分岐を所有しない。
 * @invariant createOperationIdは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: createOperationIdはProcess内の同一Subsystemで完結する。
 * @security createOperationIdはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: createOperationIdは共有非同期状態を持たない同期処理である。
 */
function createOperationId(): string {
  const decimal = BigInt(`0x${randomUUID().replaceAll("-", "")}`).toString(10);
  return `OP-${decimal.padStart(6, "0")}`;
}

/** 元操作に属する全用途の参照をまとめて失効させる。 @trace ARCH-000008 */
function revokeOwnedOperationContextCapabilities(owned: object): void {
  ownedIdentities.read(owned)?.capabilityLifetime.revoke();
}

/**
 * operation Generation Keyを決定する。
 *
 * @responsibility operation Generation Keyの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input root: string、nonce: string
 * @returns stringを返す。
 * @precondition 「root: string、nonce: string」がoperationGenerationKeyの入力契約を満たす。
 * @postcondition operationGenerationKeyの責務を完了した結果だけを返す。
 * @effect N/A: operationGenerationKeyは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: operationGenerationKeyは独自の失敗分岐を所有しない。
 * @invariant operationGenerationKeyは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: operationGenerationKeyはProcess内の同一Subsystemで完結する。
 * @security operationGenerationKeyはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: operationGenerationKeyは共有非同期状態を持たない同期処理である。
 */
function operationGenerationKey(root: string, nonce: string): string {
  return `${root}\0${nonce}`;
}

function registerOwnedOperationGeneration(
  owned: object,
  identity: OwnedIdentity,
): void {
  const key = operationGenerationKey(identity.root, identity.operationId);
  if (
    operationGenerationsByKey.has(key) ||
    operationGenerationByRoot.has(identity.root)
  )
    throw Error("owned_operation_generation_conflict");
  const state: OperationGenerationState = {
    owned,
    root: identity.root,
    operationId: identity.operationId,
    retired: false,
    generationLock: identity.host.lock,
  };
  operationGenerationsByKey.set(key, state);
  operationGenerationByRoot.set(identity.root, state);
}

function revokeOwnedOperationGeneration(
  root: string,
  operationId: string,
): boolean {
  const key = operationGenerationKey(root, operationId);
  const state = operationGenerationsByKey.get(key);
  if (!state) return true;
  revokeOwnedOperationContextCapabilities(state.owned);
  let released = false;
  try {
    released = state.generationLock?.release() ?? true;
  } catch {}
  if (!released) {
    state.retired = true;
    poisonExecutionProcessAfterCleanupUnknown();
    return false;
  }
  state.generationLock = null;
  ownedIdentities.revoke(state.owned);
  operationGenerationsByKey.delete(key);
  if (operationGenerationByRoot.get(root) === state)
    operationGenerationByRoot.delete(root);
  return true;
}

/** 元の回復参照だけに同じHostとロックを保持し、解放前に一回だけ取り出す。 */
class HostRecoveryGeneration {
  #host: HostState | undefined;

  constructor(host: HostState) {
    this.#host = host;
    Object.setPrototypeOf(this, Object.prototype);
    Object.freeze(this);
  }

  static read(value: unknown): HostState | undefined {
    return isObject(value) && #host in value ? value.#host : undefined;
  }

  static take(value: unknown): HostState | undefined {
    if (!isObject(value) || !(#host in value)) return undefined;
    const host = value.#host;
    value.#host = undefined;
    return host;
  }
}

/** 元Host IDを、同じ物理ロックと分割保存の確定一件に結合する。 @trace ARCH-000008 */
export function acquireWorkHostRecoveryGeneration(
  root: Repository,
  recoveryId: string,
  recordingCurrent: () => boolean,
  purpose: "task" | "isolation_probe",
  recoveryRepository?: ReturnType<typeof borrowCoordinatorRecoveryRepository>,
  resumeTerminal?: Readonly<{
    signal: AbortSignal;
    confirmReleasedStages?: () => boolean;
    docker?: Readonly<{
      acquireHome: () => boolean;
      releaseHome: () => void;
      confirmClosure: () => boolean;
    }>;
  }>,
  acquireRecovered?: (request: LockRequest) => LockResult,
) {
  if (!/^host-operation\.OP-[0-9]{6,}$/u.test(recoveryId)) return null;
  const repository =
    recoveryRepository ?? borrowCoordinatorRecoveryRepository(root);
  if (
    !repository ||
    repository.root !== root ||
    !repository.revalidate() ||
    !recordingCurrent()
  )
    return null;
  const operationId = recoveryId.slice("host-operation.".length);
  const acquired = acquireHostOperationLock(
    root,
    operationId,
    repository.repositoryRoot,
    acquireRecovered,
  );
  if (acquired.status !== "acquired") {
    if (acquired.cleanupConfirmed) return null;
    const error = Error("docker_recovery_host_generation_active_or_unknown");
    if (!acquired.descriptorClosed) poisonExecutionProcessAfterCleanupUnknown();
    throw acquired.reference
      ? holdWorkHostLock(
          error,
          operationId,
          repository.repositoryBinding,
          acquired.reference,
        )
      : error;
  }
  let capability: object | null = null;
  let failure: { cause: unknown } | undefined;
  try {
    const access = hostRecordingAccess(
      { root, recordingCurrent },
      operationId,
      acquired.lock,
      repository,
    );
    const parent =
      resumeTerminal && purpose === "task"
        ? observeHostOperationAbsence(repository.repositoryRoot, operationId)
        : null;
    const ready =
      !resumeTerminal?.docker ||
      (parent !== null && resumeTerminal.docker.acquireHome());
    const observed = !ready
      ? null
      : resumeTerminal
        ? resumeWorkHostTerminalRecord(
            access,
            recoveryId,
            () =>
              parent !== null &&
              readExecutionCancellation(resumeTerminal.signal) === false &&
              (resumeTerminal.docker?.confirmClosure() ??
                resumeTerminal.confirmReleasedStages?.() ??
                readWorkHostDockerClosure(
                  recoveryStorageInput(repository),
                  operationId,
                ) === "no_docker") &&
              observeHostOperationAbsence(
                repository.repositoryRoot,
                operationId,
              ) === parent,
          )
        : observeWorkHostRecord(access, recoveryId);
    if (observed?.status === "unconfirmed")
      throw holdWorkHostFailure(
        "docker_recovery_host_record_unconfirmed",
        operationId,
        observed,
      );
    const terminalStillCurrent =
      !resumeTerminal ||
      (parent !== null &&
        readExecutionCancellation(resumeTerminal.signal) === false &&
        observeHostOperationAbsence(repository.repositoryRoot, operationId) ===
          parent);
    if (observed?.status === "saved" && !terminalStillCurrent)
      throw holdWorkHostFailure(
        "host_operation_recovery_boundary_changed",
        operationId,
        observed,
      );
    if (
      (observed?.status === "observed" || observed?.status === "saved") &&
      observed.record.purpose === purpose &&
      terminalStillCurrent &&
      (!resumeTerminal ||
        (observed.record.phase === "terminal" &&
          observed.record.cleanup === "confirmed")) &&
      (purpose === "task" ? !!observed.attempt : !observed.attempt)
    ) {
      const host: HostState = {
        input: {
          root,
          purpose,
          recordingCurrent,
          ...(observed.attempt && { workAttempt: observed.attempt }),
        },
        record: observed.record,
        version: observed.version,
        lock: acquired.lock,
        workBinding: repository.repositoryBinding,
        recoveryRepository: repository,
        ...(parent !== null && { recoveryBoundaryIdentity: parent }),
      };
      capability = new HostRecoveryGeneration(host);
    }
  } catch (cause) {
    failure = { cause };
  }
  if (!capability) resumeTerminal?.docker?.releaseHome();
  if (!capability && !acquired.lock.release(acquireRecovered !== undefined)) {
    const error = new Error(
      "docker_recovery_host_generation_release_unconfirmed",
      { cause: failure?.cause },
    );
    const retained = holdWorkHostLock(
      WorkHostOperationError.carry(error, failure?.cause),
      operationId,
      repository.repositoryBinding,
      acquired.lock.reference,
    );
    poisonExecutionProcessAfterCleanupUnknown();
    throw retained;
  }
  if (failure) throw failure.cause;
  return capability;
}

/**
 * 元のHost回復世代を失効させ、その物理ロックを解放する。
 *
 * @responsibility 元の回復参照を先に失効させ、同じロックの解放を一度だけ試みる。
 * @trace ARCH-000008
 * @input capability: unknown
 * @returns 元のロックの解放を確認した場合だけtrueを返す。
 * @effect 元の回復参照を失効させ、その物理ロックの解放を一度試みる。
 * @failure 別の参照、失効済み、解放未確認、例外はfalse。参照を復活させず再試行もしない。
 * @invariant 参照の失効より先に解放を呼ばない。同期の再入からも同じロックを解放しない。
 * @boundary Process内の回復参照と、それが持つ物理ロックの解放。
 * @security 回復結果に生のロックや内部状態を返さない。
 */
export function releaseHostOperationRecoveryGeneration(
  capability: unknown,
  retain = false,
) {
  const generation = HostRecoveryGeneration.take(capability);
  if (!generation) return false;
  let released = false;
  try {
    released = generation.lock.release(retain);
  } catch {}
  return released;
}

/** 元Host記録と同じ操作・実Lockを要求する。 @trace ARCH-000008 */
export function verifyHostOperationRecoveryGeneration(
  capability: unknown,
  root: string,
  operationId: string,
) {
  const host = HostRecoveryGeneration.read(capability);
  if (
    !host ||
    host.record.operationId !== operationId ||
    ownedHostRoot(host) !== root ||
    !host.lock.assertLive() ||
    host.input.recordingCurrent() !== true
  )
    throw Error("host_recovery_generation_active");
}

/** 元Host Receiptと同じ管理領域だけをDIへ渡す。 @trace ARCH-000008 */
export function borrowHostRecoveryManagementDirectory(
  recoveryId: unknown,
  capability: unknown,
) {
  const host = HostRecoveryGeneration.read(capability);
  if (!host || host.record.recoveryId !== recoveryId) return null;
  const verifySavedHost = () => {
    verifyWorkHostRecord(host);
  };
  verifySavedHost();
  const root = ownedHostRoot(host),
    directory = path.join(root, HOST_CHILD_NAMES.management);
  const assertDirectoryCurrent = () => {
    try {
      verifyHostOperationRecoveryGeneration(
        capability,
        root,
        host.record.operationId,
      );
      return (
        host.record.rootIdentity !== null &&
        host.record.childIdentities.management !== undefined &&
        fs.realpathSync(root) === root &&
        fs.realpathSync(directory) === directory &&
        identityMatchesRecord(root, host.record.rootIdentity) &&
        identityMatchesRecord(directory, host.record.childIdentities.management)
      );
    } catch {
      return false;
    }
  };
  const assertCurrent = () => {
    try {
      verifySavedHost();
      return assertDirectoryCurrent();
    } catch {
      return false;
    }
  };
  return assertCurrent()
    ? Object.freeze({ directory, assertCurrent, assertDirectoryCurrent })
    : null;
}

/**
 * retire 所有 Operation Generationを決定する。
 *
 * @responsibility retire 所有 Operation Generationの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input root: string、nonce: string
 * @returns voidを返す。
 * @precondition 「root: string、nonce: string」がretireOwnedOperationGenerationの入力契約を満たす。
 * @postcondition retireOwnedOperationGenerationの責務を完了した結果だけを返す。
 * @effect N/A: retireOwnedOperationGenerationは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: retireOwnedOperationGenerationは独自の失敗分岐を所有しない。
 * @invariant retireOwnedOperationGenerationは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: retireOwnedOperationGenerationはProcess内の同一Subsystemで完結する。
 * @security retireOwnedOperationGenerationはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: retireOwnedOperationGenerationは共有非同期状態を持たない同期処理である。
 */
function retireOwnedOperationGeneration(root: string, nonce: string): void {
  const state = operationGenerationsByKey.get(
    operationGenerationKey(root, nonce),
  );
  if (!state) return;
  state.retired = true;
  revokeOwnedOperationContextCapabilities(state.owned);
}

function ownedOperationGeneration(
  owned: object,
  identity: OwnedIdentity,
  shouldAllowRetired = false,
): OperationGenerationState {
  const state = operationGenerationsByKey.get(
    operationGenerationKey(identity.root, identity.operationId),
  );
  if (
    !state ||
    state.owned !== owned ||
    operationGenerationByRoot.get(identity.root) !== state ||
    (!shouldAllowRetired && state.retired)
  )
    throw Error("owned_operation_generation_liveness_lost");
  if (!state.generationLock?.assertLive()) {
    state.retired = true;
    revokeOwnedOperationContextCapabilities(state.owned);
    throw Error("owned_operation_generation_liveness_lost");
  }
  return state;
}

/**
 * operation Identity Replacementを決定する。
 *
 * @responsibility operation Identity Replacementの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input error: unknown
 * @returns booleanを返す。
 * @precondition 「error: unknown」がoperationIdentityReplacementの入力契約を満たす。
 * @postcondition operationIdentityReplacementの責務を完了した結果だけを返す。
 * @effect N/A: operationIdentityReplacementは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: operationIdentityReplacementは独自の失敗分岐を所有しない。
 * @invariant operationIdentityReplacementは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: operationIdentityReplacementはProcess内の同一Subsystemで完結する。
 * @security operationIdentityReplacementはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: operationIdentityReplacementは共有非同期状態を持たない同期処理である。
 */
function operationIdentityReplacement(error: unknown): boolean {
  const message = errorMessage(error);
  return (
    errorCode(error) === "ENOENT" ||
    message === "owned_operation_identity_replaced" ||
    message === "owned_operation_mount_replaced"
  );
}

/**
 * 所有 Operation Identityの契約を検証する。
 *
 * @responsibility 所有 Operation Identityの必須Property、拒否条件、検証結果の境界を所有する。
 * @trace ARCH-000008
 * @input owned: object、identity: OwnedIdentity、shouldAllowRetired
 * @returns ChildSnapshotsを返す。
 * @precondition 「owned: object、identity: OwnedIdentity、shouldAllowRetired」がvalidateOwnedOperationIdentityの入力契約を満たす。
 * @postcondition validateOwnedOperationIdentityの責務を完了した結果だけを返す。
 * @effect validateOwnedOperationIdentityはFilesystemの読取りまたは書込みを実行する。
 * @failure validateOwnedOperationIdentityは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant validateOwnedOperationIdentityは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security validateOwnedOperationIdentityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: validateOwnedOperationIdentityは共有非同期状態を持たない同期処理である。
 */
function validateOwnedOperationIdentity(
  owned: object,
  identity: OwnedIdentity,
  shouldAllowRetired = false,
): ChildSnapshots {
  try {
    ownedOperationGeneration(owned, identity, shouldAllowRetired);
    if (
      !identity.children ||
      ownString(owned, "root") !== identity.root ||
      ownString(owned, "parent") !== identity.parent ||
      fs.realpathSync(identity.root) !== identity.root ||
      fs.realpathSync(identity.parent) !== identity.parent ||
      path.dirname(identity.root) !== identity.parent ||
      path.basename(identity.root) !== identity.operationId ||
      !sameFilesystemIdentity(
        readFilesystemIdentity(identity.root),
        identity.filesystem,
      )
    ) {
      throw new Error("owned_operation_identity_replaced");
    }
    for (const snapshot of Object.values(identity.children))
      validateDirectorySnapshot(snapshot);
    return identity.children;
  } catch (error) {
    if (operationIdentityReplacement(error)) {
      retireOwnedOperationGeneration(identity.root, identity.operationId);
      throw new Error("owned_operation_identity_replaced");
    }
    throw new Error("owned_operation_identity_observation_blocked");
  }
}

/**
 * own Valueを決定する。
 *
 * @responsibility own Valueの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input value: object、key: string
 * @returns unknownを返す。
 * @precondition 「value: object、key: string」がownValueの入力契約を満たす。
 * @postcondition ownValueの責務を完了した結果だけを返す。
 * @effect N/A: ownValueは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: ownValueは独自の失敗分岐を所有しない。
 * @invariant ownValueは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: ownValueはProcess内の同一Subsystemで完結する。
 * @security ownValueはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: ownValueは共有非同期状態を持たない同期処理である。
 */
function ownValue(value: object, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  if (
    !descriptor ||
    !("value" in descriptor) ||
    descriptor.get ||
    descriptor.set
  )
    return undefined;
  return descriptor.value;
}

/**
 * own Stringを決定する。
 *
 * @responsibility own Stringの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input value: unknown、key: string
 * @returns string | nullを返す。
 * @precondition 「value: unknown、key: string」がownStringの入力契約を満たす。
 * @postcondition ownStringの責務を完了した結果だけを返す。
 * @effect N/A: ownStringは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: ownStringは独自の失敗分岐を所有しない。
 * @invariant ownStringは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: ownStringはProcess内の同一Subsystemで完結する。
 * @security ownStringはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: ownStringは共有非同期状態を持たない同期処理である。
 */
function ownString(value: unknown, key: string): string | null {
  if (!isObject(value)) return null;
  const candidate = ownValue(value, key);
  return typeof candidate === "string" ? candidate : null;
}

/**
 * error Codeを決定する。
 *
 * @responsibility error Codeの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input error: unknown
 * @returns string | nullを返す。
 * @precondition 「error: unknown」がerrorCodeの入力契約を満たす。
 * @postcondition errorCodeの責務を完了した結果だけを返す。
 * @effect N/A: errorCodeは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: errorCodeは独自の失敗分岐を所有しない。
 * @invariant errorCodeは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: errorCodeはProcess内の同一Subsystemで完結する。
 * @security errorCodeはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: errorCodeは共有非同期状態を持たない同期処理である。
 */
function errorCode(error: unknown): string | null {
  return ownString(error, "code");
}

/**
 * error Messageを決定する。
 *
 * @responsibility error Messageの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input error: unknown
 * @returns string | nullを返す。
 * @precondition 「error: unknown」がerrorMessageの入力契約を満たす。
 * @postcondition errorMessageの責務を完了した結果だけを返す。
 * @effect N/A: errorMessageは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: errorMessageは独自の失敗分岐を所有しない。
 * @invariant errorMessageは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: errorMessageはProcess内の同一Subsystemで完結する。
 * @security errorMessageはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: errorMessageは共有非同期状態を持たない同期処理である。
 */
function errorMessage(error: unknown): string | null {
  return error instanceof Error ? error.message : ownString(error, "message");
}

/**
 * Filesystem Entryを観測する。
 *
 * @responsibility Filesystem Entryの観測対象、取得根拠、観測不能結果の境界を所有する。
 * @trace ARCH-000008
 * @input target: string
 * @returns "present" | "confirmed_absent" | "unknown"を返す。
 * @precondition 「target: string」がobserveFilesystemEntryの入力契約を満たす。
 * @postcondition observeFilesystemEntryの責務を完了した結果だけを返す。
 * @effect observeFilesystemEntryはFilesystemの読取りまたは書込みを実行する。
 * @failure observeFilesystemEntryは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant observeFilesystemEntryは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security observeFilesystemEntryはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: observeFilesystemEntryは共有非同期状態を持たない同期処理である。
 */
function observeFilesystemEntry(
  target: string,
): "present" | "confirmed_absent" | "unknown" {
  try {
    fs.lstatSync(target);
    return "present";
  } catch (error) {
    return errorCode(error) === "ENOENT" ? "confirmed_absent" : "unknown";
  }
}

/**
 * require Confirmed Absentを決定する。
 *
 * @responsibility require Confirmed Absentの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input target: string、reason: string
 * @returns N/A: requireConfirmedAbsentは戻り値を返さない。
 * @precondition 「target: string、reason: string」がrequireConfirmedAbsentの入力契約を満たす。
 * @postcondition requireConfirmedAbsentの責務を完了して呼出し元へ制御を戻す。
 * @effect N/A: requireConfirmedAbsentは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure requireConfirmedAbsentは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant requireConfirmedAbsentは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: requireConfirmedAbsentはProcess内の同一Subsystemで完結する。
 * @security requireConfirmedAbsentはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: requireConfirmedAbsentは共有非同期状態を持たない同期処理である。
 */
function requireConfirmedAbsent(target: string, reason: string): void {
  if (observeFilesystemEntry(target) !== "confirmed_absent")
    throw new Error(reason);
}

/**
 * owned Identityを決定する。
 *
 * @responsibility owned Identityの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input value: unknown
 * @returns OwnedIdentity | nullを返す。
 * @precondition 「value: unknown」がownedIdentityの入力契約を満たす。
 * @postcondition ownedIdentityの責務を完了した結果だけを返す。
 * @effect N/A: ownedIdentityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: ownedIdentityは独自の失敗分岐を所有しない。
 * @invariant ownedIdentityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: ownedIdentityはProcess内の同一Subsystemで完結する。
 * @security ownedIdentityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: ownedIdentityは共有非同期状態を持たない同期処理である。
 */
function ownedIdentity(value: unknown): OwnedIdentity | null {
  return isObject(value) ? (ownedIdentities.read(value) ?? null) : null;
}

/**
 * require 所有 Identityを決定する。
 *
 * @responsibility require 所有 Identityの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input value: object
 * @returns OwnedIdentityを返す。
 * @precondition 「value: object」がrequireOwnedIdentityの入力契約を満たす。
 * @postcondition requireOwnedIdentityの責務を完了した結果だけを返す。
 * @effect N/A: requireOwnedIdentityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure requireOwnedIdentityは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant requireOwnedIdentityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: requireOwnedIdentityはProcess内の同一Subsystemで完結する。
 * @security requireOwnedIdentityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: requireOwnedIdentityは共有非同期状態を持たない同期処理である。
 */
function requireOwnedIdentity(value: object): OwnedIdentity {
  const identity = ownedIdentities.read(value);
  if (!identity) throw new Error("owned_operation_directory_identity_required");
  return identity;
}

/**
 * Filesystem Identityを読み取る。
 *
 * @responsibility Filesystem Identityの読取り元、上限、読取不能時の結果境界を所有する。
 * @trace ARCH-000008
 * @input root: string
 * @returns FilesystemIdentityを返す。
 * @precondition 「root: string」がreadFilesystemIdentityの入力契約を満たす。
 * @postcondition readFilesystemIdentityの責務を完了した結果だけを返す。
 * @effect readFilesystemIdentityはFilesystemの読取りまたは書込みを実行する。
 * @failure readFilesystemIdentityは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant readFilesystemIdentityは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security readFilesystemIdentityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: readFilesystemIdentityは共有非同期状態を持たない同期処理である。
 */
function readFilesystemIdentity(root: string): FilesystemIdentity {
  const metadata = fs.lstatSync(root, { bigint: true });
  // Windowsの64bit File IDはNodeのBigInt64Arrayで負値になり得る。
  const ino =
    process.platform === "win32" &&
    typeof metadata.ino === "bigint" &&
    metadata.ino >= -(1n << 63n) &&
    metadata.ino < 0n
      ? BigInt.asUintN(64, metadata.ino)
      : metadata.ino;
  if (
    !metadata.isDirectory() ||
    metadata.isSymbolicLink() ||
    typeof ino !== "bigint" ||
    metadata.dev <= 0n ||
    ino <= 0n ||
    metadata.birthtimeNs <= 0n
  ) {
    throw new Error("owned_operation_directory_identity_unavailable");
  }
  return Object.freeze({
    dev: metadata.dev,
    ino,
    birthtimeNs: metadata.birthtimeNs,
  });
}

/**
 * Filesystem Identityが同一かを判定する。
 *
 * @responsibility Filesystem Identityの同一性Propertyと一致／不一致境界を所有する。
 * @trace ARCH-000008
 * @input left: FilesystemIdentity、right: FilesystemIdentity
 * @returns booleanを返す。
 * @precondition 「left: FilesystemIdentity、right: FilesystemIdentity」がsameFilesystemIdentityの入力契約を満たす。
 * @postcondition sameFilesystemIdentityの責務を完了した結果だけを返す。
 * @effect N/A: sameFilesystemIdentityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: sameFilesystemIdentityは独自の失敗分岐を所有しない。
 * @invariant sameFilesystemIdentityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: sameFilesystemIdentityはProcess内の同一Subsystemで完結する。
 * @security sameFilesystemIdentityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: sameFilesystemIdentityは共有非同期状態を持たない同期処理である。
 */
function sameFilesystemIdentity(
  left: FilesystemIdentity,
  right: FilesystemIdentity,
): boolean {
  return (
    left.dev === right.dev &&
    left.ino === right.ino &&
    left.birthtimeNs === right.birthtimeNs
  );
}

/** 元の作業Directoryだけを速い実体照合で確認する。Gitは実行しない。 @trace ARCH-000005 */
export function captureExecutionDirectory(
  directory: string,
): (() => boolean) | null {
  try {
    if (fs.realpathSync.native(directory) !== directory) return null;
    const before = readFilesystemIdentity(directory);
    return () => {
      try {
        return (
          fs.realpathSync.native(directory) === directory &&
          sameFilesystemIdentity(before, readFilesystemIdentity(directory))
        );
      } catch {
        return false;
      }
    };
  } catch {
    return null;
  }
}

/**
 * directory Snapshotを決定する。
 *
 * @responsibility directory Snapshotの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input directory: string、parent: string、name: string
 * @returns DirectorySnapshotを返す。
 * @precondition 「directory: string、parent: string、name: string」がdirectorySnapshotの入力契約を満たす。
 * @postcondition directorySnapshotの責務を完了した結果だけを返す。
 * @effect directorySnapshotはFilesystemの読取りまたは書込みを実行する。
 * @failure directorySnapshotは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant directorySnapshotは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security directorySnapshotはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: directorySnapshotは共有非同期状態を持たない同期処理である。
 */
function directorySnapshot(
  directory: string,
  parent: string,
  name: string,
): DirectorySnapshot {
  const realParent = fs.realpathSync(parent);
  const realDirectory = fs.realpathSync(directory);
  if (
    path.dirname(realDirectory) !== realParent ||
    path.basename(realDirectory) !== name
  ) {
    throw new Error("owned_operation_mount_boundary_failed");
  }
  return Object.freeze({
    parent: realParent,
    root: realDirectory,
    name,
    filesystem: readFilesystemIdentity(realDirectory),
  });
}

/**
 * Directory Snapshotの契約を検証する。
 *
 * @responsibility Directory Snapshotの必須Property、拒否条件、検証結果の境界を所有する。
 * @trace ARCH-000008
 * @input snapshot: DirectorySnapshot
 * @returns stringを返す。
 * @precondition 「snapshot: DirectorySnapshot」がvalidateDirectorySnapshotの入力契約を満たす。
 * @postcondition validateDirectorySnapshotの責務を完了した結果だけを返す。
 * @effect validateDirectorySnapshotはFilesystemの読取りまたは書込みを実行する。
 * @failure validateDirectorySnapshotは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant validateDirectorySnapshotは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security validateDirectorySnapshotはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: validateDirectorySnapshotは共有非同期状態を持たない同期処理である。
 */
function validateDirectorySnapshot(snapshot: DirectorySnapshot): string {
  const realParent = fs.realpathSync(snapshot.parent);
  const realDirectory = fs.realpathSync(snapshot.root);
  const filesystem = readFilesystemIdentity(snapshot.root);
  if (
    realParent !== snapshot.parent ||
    realDirectory !== snapshot.root ||
    path.dirname(realDirectory) !== realParent ||
    path.basename(realDirectory) !== snapshot.name ||
    !sameFilesystemIdentity(filesystem, snapshot.filesystem)
  ) {
    throw new Error("owned_operation_mount_replaced");
  }
  return snapshot.root;
}

/**
 * serializable Identityを決定する。
 *
 * @responsibility serializable Identityの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input target: string
 * @returns SerializableIdentityを返す。
 * @precondition 「target: string」がserializableIdentityの入力契約を満たす。
 * @postcondition serializableIdentityの責務を完了した結果だけを返す。
 * @effect serializableIdentityはFilesystemの読取りまたは書込みを実行する。
 * @failure N/A: serializableIdentityは独自の失敗分岐を所有しない。
 * @invariant serializableIdentityは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security serializableIdentityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: serializableIdentityは共有非同期状態を持たない同期処理である。
 */
function serializableIdentity(target: string): SerializableIdentity {
  const identity = readFilesystemIdentity(target);
  return {
    dev: identity.dev.toString(),
    ino: identity.ino.toString(),
    birthtimeNs: identity.birthtimeNs.toString(),
  };
}

/**
 * identity Matches 記録を決定する。
 *
 * @responsibility identity Matches 記録の導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input target: string、record: SerializableIdentity
 * @returns booleanを返す。
 * @precondition 「target: string、record: SerializableIdentity」がidentityMatchesRecordの入力契約を満たす。
 * @postcondition identityMatchesRecordの責務を完了した結果だけを返す。
 * @effect identityMatchesRecordはFilesystemの読取りまたは書込みを実行する。
 * @failure identityMatchesRecordは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant identityMatchesRecordは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security identityMatchesRecordはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: identityMatchesRecordは共有非同期状態を持たない同期処理である。
 */
function identityMatchesRecord(
  target: string,
  record: SerializableIdentity,
): boolean {
  try {
    const identity = readFilesystemIdentity(target);
    return (
      identity.dev === BigInt(record.dev) &&
      identity.ino === BigInt(record.ino) &&
      identity.birthtimeNs === BigInt(record.birthtimeNs)
    );
  } catch {
    return false;
  }
}

/**
 * 操作IDを耐久化し、回復と同じ排他を取ってから専用Rootを作る。
 * @trace ARCH-000008
 * @failure Receipt欠測・保存不明・取消は同じ参照を保持し、不明物を自動採用しない。
 */
export function createOwnedOperationDirectories(
  input: HostOperationInput,
): OwnedOperationDirectories {
  const repositoryRoot = resolveVerifiedRepositoryRoot(input?.root);
  if (
    !repositoryRoot ||
    typeof input.recordingCurrent !== "function" ||
    (input.workAttempt !== undefined && input.purpose !== "task") ||
    !["task", "advice", "isolation_probe"].includes(input.purpose)
  )
    throw Error("owned_operation_repository_required");
  const operationId = createOperationId();
  const record: HostRecord = Object.freeze({
    kind: "host_operation",
    operationId,
    recoveryId: `host-operation.${operationId}`,
    purpose: input.purpose,
    resources: null,
    createdAt: new Date().toISOString(),
    phase: "preparing",
    rootIdentity: null,
    childIdentities: Object.freeze({}),
    cleanup: "not_requested",
  });
  const access = hostRecordingAccess(input, operationId);
  const workBinding = readExecutionStorageBinding(repositoryRoot);
  if (!workBinding) throw Error("work_host_binding_unavailable");
  const start = (() => {
    requireHostExecutionCurrent(input);
    const reservation = input.workAttempt
      ? input.bindWorkHostOperation?.(operationId)
      : undefined;
    if (input.workAttempt && !reservation)
      throw Error("work_host_operation_not_bound");
    const saved = saveWorkHostRecord(
      access,
      record,
      null,
      reservation ?? undefined,
    );
    return saved.status === "saved"
      ? {
          version: saved.version,
          record: saved.record,
          cleanupConfirmed: true,
        }
      : {
          version: null,
          record,
          cleanupConfirmed: saved.status === "blocked",
          recoveryId: saved.status === "unconfirmed" ? saved.recoveryId : null,
          error: holdWorkHostFailure(
            "host_operation_intent_unconfirmed",
            operationId,
            saved,
          ),
        };
  })();
  if (!start?.version)
    throwOwnedOperationDirectoryCreationFailure(
      start?.error ?? Error("host_operation_intent_unconfirmed"),
      {
        cleanupConfirmed: start?.cleanupConfirmed === true,
        manualRecoveryRequired: start?.cleanupConfirmed !== true,
        hostRecoveryId: start.recoveryId ?? null,
      },
    );
  const acquire = () => acquireHostOperationLock(input.root, operationId);
  const acquired = input.acquireWorkHostLock
    ? input.acquireWorkHostLock(acquire)
    : acquire();
  if (acquired.status !== "acquired") {
    if (!acquired.descriptorClosed) poisonExecutionProcessAfterCleanupUnknown();
    const original = Error("host_operation_lock_unavailable");
    const error = acquired.reference
      ? holdWorkHostLock(original, operationId, workBinding, acquired.reference)
      : original;
    throwOwnedOperationDirectoryCreationFailure(error, {
      cleanupConfirmed: false,
      manualRecoveryRequired: true,
      hostRecoveryId: record.recoveryId,
    });
  }
  const host: HostState = {
    input,
    workBinding,
    record: start.record,
    version: start.version,
    lock: acquired.lock,
  };
  let owned: OwnedOperationDirectories | null = null;
  try {
    verifyWorkHostRecord(host);
    requireHostExecutionCurrent(input);
    const parent = requireReadyRepositoryExecutionDataArea(
      ensureRepositoryExecutionDataArea(input.root, "coordinator"),
      "host_operation_parent_unconfirmed",
    );
    if (parent.status !== "ready")
      throw Error("host_operation_parent_unconfirmed");
    const root = path.join(parent.directory, operationId);
    requireConfirmedAbsent(root, "owned_operation_directory_already_present");
    requireHostExecutionCurrent(input);
    fs.mkdirSync(root);
    if (
      fs.realpathSync(root) !== root ||
      fs.realpathSync(parent.directory) !== parent.directory ||
      path.dirname(root) !== parent.directory
    )
      throw Error("owned_operation_directory_replaced");
    const filesystem = readFilesystemIdentity(root);
    owned = {
      parent: parent.directory,
      root,
      directories: null,
      hostRecoveryId: record.recoveryId,
    };
    const identity: OwnedIdentity = {
      capabilityLifetime: new CapabilityLifetime(),
      operationId,
      parent: parent.directory,
      root,
      filesystem,
      createdAt: record.createdAt,
      host,
    };
    ownedIdentities.issue(owned, identity);
    registerOwnedOperationGeneration(owned, identity);
    writeHostCheckpoint(host, {
      ...host.record,
      rootIdentity: serializableIdentity(root),
    });
    const children: Partial<Record<keyof ChildSnapshots, DirectorySnapshot>> =
      {};
    for (const [key, name] of Object.entries(HOST_CHILD_NAMES)) {
      requireHostExecutionCurrent(input);
      const child = path.join(root, name);
      fs.mkdirSync(child);
      const snapshot = directorySnapshot(child, root, name);
      children[key as keyof ChildSnapshots] = snapshot;
      writeHostCheckpoint(host, {
        ...host.record,
        childIdentities: {
          ...host.record.childIdentities,
          [key]: serializableIdentity(child),
        },
      });
    }
    const complete = Object.freeze(children) as ChildSnapshots;
    owned.directories = Object.freeze({
      root,
      ...Object.fromEntries(
        Object.entries(complete).map(([key, value]) => [key, value.root]),
      ),
    }) as OperationDirectories;
    ownedIdentities.issue(
      owned,
      Object.freeze({
        ...identity,
        children: complete,
        mounts: Object.freeze({
          workspace: complete.workspace,
          providerHome: complete.providerHome,
          tmp: complete.tmp,
        }),
      }),
    );
    writeHostCheckpoint(host, { ...host.record, phase: "active" });
    return owned;
  } catch (cause) {
    let failure = cause;
    let cleanupConfirmed = false;
    try {
      if (owned) cleanupOwnedOperationDirectories(owned);
      else {
        const paths = resolveRepositoryExecutionDataPaths(input.root);
        if (!paths)
          throw Error("host_recovery_initialization_root_identity_unknown");
        const root = path.join(paths.coordinator, operationId);
        requireConfirmedAbsent(
          root,
          "host_recovery_initialization_root_identity_unknown",
        );
        writeHostCheckpoint(host, {
          ...host.record,
          phase: "terminal",
          cleanup: "confirmed",
        });
        if (!host.lock.release())
          throw Error("host_operation_lock_release_unconfirmed");
      }
      cleanupConfirmed = true;
    } catch (cleanupError) {
      failure = WorkHostOperationError.carry(failure, cleanupError);
      if (!owned) {
        let released = false;
        try {
          released = host.lock.release();
        } catch {}
        if (!released) {
          if (!isObject(failure))
            failure = Error("work_host_release_unconfirmed");
          if (isObject(failure))
            failure = holdWorkHostLock(
              failure,
              operationId,
              workBinding,
              host.lock.reference,
            );
        }
      }
    }
    throwOwnedOperationDirectoryCreationFailure(failure, {
      cleanupConfirmed,
      manualRecoveryRequired: !cleanupConfirmed,
      hostRecoveryId: cleanupConfirmed ? null : record.recoveryId,
    });
  }
}

/**
 * owned Operation From Management Capabilityを決定する。
 *
 * @responsibility owned Operation From Management Capabilityの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input managementCapability: unknown
 * @returns ownedOperationFromManagementCapabilityの計算結果を返す。
 * @precondition 「managementCapability: unknown」がownedOperationFromManagementCapabilityの入力契約を満たす。
 * @postcondition ownedOperationFromManagementCapabilityの責務を完了した結果だけを返す。
 * @effect N/A: ownedOperationFromManagementCapabilityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure ownedOperationFromManagementCapabilityは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant ownedOperationFromManagementCapabilityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: ownedOperationFromManagementCapabilityはProcess内の同一Subsystemで完結する。
 * @security ownedOperationFromManagementCapabilityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: ownedOperationFromManagementCapabilityは共有非同期状態を持たない同期処理である。
 */
function ownedOperationFromManagementCapability(managementCapability: unknown) {
  const binding = isObject(managementCapability)
    ? (operationManagementCapabilities.read(managementCapability) ?? null)
    : null;
  if (!binding) throw new Error("owned_operation_management_binding_required");
  const identity = ownedIdentities.read(binding.owned);
  if (
    !identity ||
    identity.operationId !== binding.operationId ||
    identity.createdAt !== binding.createdAt
  ) {
    throw new Error("owned_operation_management_binding_required");
  }
  validateOwnedOperationIdentity(binding.owned, identity);
  assertWorkMountCurrent(identity.host);
  return Object.freeze({ binding, identity });
}

/**
 * abandon 所有 Host Operation Generation Lockを決定する。
 *
 * @responsibility abandon 所有 Host Operation Generation Lockの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input managementCapability: unknown
 * @returns abandonOwnedHostOperationGenerationLockの計算結果を返す。
 * @precondition 「managementCapability: unknown」がabandonOwnedHostOperationGenerationLockの入力契約を満たす。
 * @postcondition abandonOwnedHostOperationGenerationLockの責務を完了した結果だけを返す。
 * @effect N/A: abandonOwnedHostOperationGenerationLockは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure abandonOwnedHostOperationGenerationLockは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant abandonOwnedHostOperationGenerationLockは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: abandonOwnedHostOperationGenerationLockはProcess内の同一Subsystemで完結する。
 * @security abandonOwnedHostOperationGenerationLockはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency abandonOwnedHostOperationGenerationLockは非同期完了と失敗を一つの呼出しLifecycleへ収束させる。
 */
export async function abandonOwnedHostOperationGenerationLock(
  managementCapability: unknown,
) {
  try {
    const { binding, identity } =
      ownedOperationFromManagementCapability(managementCapability);
    const state = ownedOperationGeneration(binding.owned, identity, true);
    if (!state.generationLock) return true;
    const released = state.generationLock.release();
    if (released) {
      state.generationLock = null;
      return true;
    }
    state.retired = true;
    revokeOwnedOperationContextCapabilities(state.owned);
    poisonExecutionProcessAfterCleanupUnknown();
    return false;
  } catch {
    return false;
  }
}

function issueOwnedMountCapability(owned: object, identity: OwnedIdentity) {
  const children = validateOwnedOperationIdentity(owned, identity);
  const capability = Object.freeze({ kind: "owned_operation_mounts" as const });
  mountCapabilities.issue(
    capability,
    Object.freeze({ owned, children }),
    identity.capabilityLifetime,
  );
  return capability;
}

/**
 * 所有 Mount Capabilityを検証する。
 *
 * @responsibility 所有 Mount Capabilityの検証根拠、成立条件、観測不能時の拒否境界を所有する。
 * @trace ARCH-000008
 * @input capability: unknown
 * @returns 上位が所有する全操作Pathを返す。
 * @precondition 「capability: unknown」がverifyOwnedMountCapabilityの入力契約を満たす。
 * @postcondition verifyOwnedMountCapabilityの責務を完了した結果だけを返す。
 * @effect N/A: verifyOwnedMountCapabilityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure verifyOwnedMountCapabilityは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant verifyOwnedMountCapabilityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: verifyOwnedMountCapabilityはProcess内の同一Subsystemで完結する。
 * @security verifyOwnedMountCapabilityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: verifyOwnedMountCapabilityは共有非同期状態を持たない同期処理である。
 */
export function verifyOwnedMountCapability(
  capability: unknown,
): OperationPaths {
  const mount = isObject(capability)
    ? (mountCapabilities.read(capability) ?? null)
    : null;
  if (!mount) throw new Error("owned_operation_mount_capability_required");
  const identity = ownedIdentities.read(mount.owned);
  if (!identity) throw new Error("owned_operation_mount_capability_required");
  const children = validateOwnedOperationIdentity(mount.owned, identity);
  if (children !== mount.children)
    throw new Error("owned_operation_mount_capability_required");
  assertWorkMountCurrent(identity.host);
  return Object.freeze({
    workspace: children.workspace.root,
    providerHome: children.providerHome.root,
    tmp: children.tmp.root,
    events: children.events.root,
    projection: children.projection.root,
    management: children.management.root,
  });
}

function issueOwnedOperationContextCapability(
  owned: object,
  identity: OwnedIdentity,
) {
  validateOwnedOperationIdentity(owned, identity);
  const capability = Object.freeze({
    kind: "owned_operation_context" as const,
  });
  operationContextCapabilities.issue(
    capability,
    Object.freeze({
      owned,
      operationId: identity.operationId,
      createdAt: identity.createdAt,
    }),
    identity.capabilityLifetime,
  );
  return capability;
}

function issueOwnedOperationManagementCapability(
  operationContextCapability: unknown,
  mountCapability: unknown,
) {
  const context = isObject(operationContextCapability)
    ? (operationContextCapabilities.read(operationContextCapability) ?? null)
    : null;
  const mount = isObject(mountCapability)
    ? (mountCapabilities.read(mountCapability) ?? null)
    : null;
  if (!context || !mount || context.owned !== mount.owned)
    throw new Error("owned_operation_management_binding_required");
  const identity = ownedIdentities.read(context.owned);
  if (!identity) throw new Error("owned_operation_management_binding_required");
  const children = validateOwnedOperationIdentity(context.owned, identity);
  if (
    children !== mount.children ||
    identity.operationId !== context.operationId ||
    identity.createdAt !== context.createdAt
  ) {
    throw new Error("owned_operation_management_binding_required");
  }
  const capability = Object.freeze({
    kind: "owned_operation_management_binding" as const,
  });
  operationManagementCapabilities.issue(
    capability,
    Object.freeze({
      owned: context.owned,
      operationId: context.operationId,
      createdAt: context.createdAt,
    }),
    identity.capabilityLifetime,
  );
  return capability;
}

function assertWorkMountCurrent(host: HostState) {
  if (!host.workMountIsCurrent?.())
    throw Error("work_execution_mount_unavailable");
}

/** 元の分割Attemptにだけ既存の借用・保護マウントを準備する。 @trace ARCH-000004 */
export function prepareWorkExecutionMount(
  owned: OwnedOperationDirectories,
  target: BorrowedExecutionTarget,
  currentTarget: () => BorrowedExecutionTarget | null,
  submodules: readonly WorkspaceSubmoduleMount[] = [],
) {
  const identity = ownedIdentity(owned);
  const host = identity?.host;
  const attempt = host?.input.workAttempt;
  const root = host ? resolveVerifiedRepositoryRoot(host.input.root) : null;
  if (
    !identity ||
    !host ||
    !attempt ||
    !root ||
    target.workspaceId !== attempt.workspaceId ||
    target.ownerRepositoryRoot !== root ||
    !target.head ||
    host.workMountIsCurrent !== undefined
  )
    return null;
  const directory =
    attempt.workspaceId === "direct"
      ? root
      : path.join(
          root,
          workspaceWorktreeTarget(attempt.workspaceId).relativePath,
        );
  if (target.executionTree !== directory) return null;
  const current = () => {
    try {
      requireHostExecutionCurrent(host.input);
      return isDeepStrictEqual(currentTarget(), target);
    } catch {
      return false;
    }
  };
  if (!current()) return null;
  verifyWorkHostRecord(host);
  host.workMountIsCurrent = current;
  let issued = false;
  try {
    const mountCapability = issueOwnedMountCapability(owned, identity);
    const context = issueOwnedOperationContextCapability(owned, identity);
    const managementCapability = issueOwnedOperationManagementCapability(
      context,
      mountCapability,
    );
    if (
      !prepareBorrowedExecutionTarget(
        managementCapability,
        mountCapability,
        root,
        target,
        identity.capabilityLifetime,
        submodules,
        () => requireHostExecutionCurrent(host.input),
      ) ||
      !current()
    )
      return null;
    issued = true;
    return Object.freeze({ managementCapability, mountCapability });
  } finally {
    if (!issued) revokeOwnedOperationContextCapabilities(owned);
  }
}

/**
 * 所有 Operation Management Capabilityを検証する。
 *
 * @responsibility 所有 Operation Management Capabilityの検証根拠、成立条件、観測不能時の拒否境界を所有する。
 * @trace ARCH-000008
 * @input capability: unknown
 * @returns OwnedOperationManagementBindingを返す。
 * @precondition 「capability: unknown」がverifyOwnedOperationManagementCapabilityの入力契約を満たす。
 * @postcondition verifyOwnedOperationManagementCapabilityの責務を完了した結果だけを返す。
 * @effect N/A: verifyOwnedOperationManagementCapabilityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure verifyOwnedOperationManagementCapabilityは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant verifyOwnedOperationManagementCapabilityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: verifyOwnedOperationManagementCapabilityはProcess内の同一Subsystemで完結する。
 * @security verifyOwnedOperationManagementCapabilityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: verifyOwnedOperationManagementCapabilityは共有非同期状態を持たない同期処理である。
 */
export function verifyOwnedOperationManagementCapability(
  capability: unknown,
): OwnedOperationManagementBinding {
  const binding = isObject(capability)
    ? (operationManagementCapabilities.read(capability) ?? null)
    : null;
  if (!binding) throw new Error("owned_operation_management_binding_required");
  const identity = ownedIdentities.read(binding.owned);
  if (
    !identity ||
    identity.operationId !== binding.operationId ||
    identity.createdAt !== binding.createdAt
  ) {
    throw new Error("owned_operation_management_binding_required");
  }
  validateOwnedOperationIdentity(binding.owned, identity);
  assertWorkMountCurrent(identity.host);
  return Object.freeze({
    operationId: binding.operationId,
    createdAt: binding.createdAt,
    managementScopeBound: true as const,
  });
}

/**
 * 所有 Operation Management Mount Bindingを検証する。
 *
 * @responsibility 所有 Operation Management Mount Bindingの検証根拠、成立条件、観測不能時の拒否境界を所有する。
 * @trace ARCH-000008
 * @input managementCapability: unknown、mountCapability: unknown
 * @returns 操作ID、作成時刻と上位の全操作Pathを返す。
 * @precondition 「managementCapability: unknown、mountCapability: unknown」がverifyOwnedOperationManagementMountBindingの入力契約を満たす。
 * @postcondition verifyOwnedOperationManagementMountBindingの責務を完了した結果だけを返す。
 * @effect N/A: verifyOwnedOperationManagementMountBindingは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure verifyOwnedOperationManagementMountBindingは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant verifyOwnedOperationManagementMountBindingは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: verifyOwnedOperationManagementMountBindingはProcess内の同一Subsystemで完結する。
 * @security verifyOwnedOperationManagementMountBindingはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: verifyOwnedOperationManagementMountBindingは共有非同期状態を持たない同期処理である。
 */
export function verifyOwnedOperationManagementMountBinding(
  managementCapability: unknown,
  mountCapability: unknown,
): Readonly<{
  operationId: string;
  createdAt: string;
  mounts: OperationPaths;
}> {
  const management = isObject(managementCapability)
    ? (operationManagementCapabilities.read(managementCapability) ?? null)
    : null;
  const mount = isObject(mountCapability)
    ? (mountCapabilities.read(mountCapability) ?? null)
    : null;
  if (!management || !mount || management.owned !== mount.owned) {
    throw new Error("owned_operation_management_mount_binding_required");
  }
  const identity = ownedIdentities.read(management.owned);
  if (
    !identity ||
    identity.operationId !== management.operationId ||
    identity.createdAt !== management.createdAt
  ) {
    throw new Error("owned_operation_management_mount_binding_required");
  }
  const children = validateOwnedOperationIdentity(management.owned, identity);
  assertWorkMountCurrent(identity.host);
  if (children !== mount.children) {
    throw new Error("owned_operation_management_mount_binding_required");
  }
  return Object.freeze({
    operationId: management.operationId,
    createdAt: management.createdAt,
    mounts: Object.freeze({
      workspace: children.workspace.root,
      providerHome: children.providerHome.root,
      tmp: children.tmp.root,
      events: children.events.root,
      projection: children.projection.root,
      management: children.management.root,
    }),
  });
}

/**
 * 所有 Docker Execution Pathsを一時参照として取得する。
 *
 * @responsibility 所有 Docker Execution Pathsの参照条件、lifetime、所有権を移さない境界を所有する。
 * @trace ARCH-000008
 * @input managementCapability: unknown
 * @returns Readonly<{ tmp: string; management: string }>を返す。
 * @precondition 「managementCapability: unknown」がborrowOwnedDockerExecutionPathsの入力契約を満たす。
 * @postcondition borrowOwnedDockerExecutionPathsの責務を完了した結果だけを返す。
 * @effect N/A: borrowOwnedDockerExecutionPathsは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure borrowOwnedDockerExecutionPathsは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant borrowOwnedDockerExecutionPathsは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: borrowOwnedDockerExecutionPathsはProcess内の同一Subsystemで完結する。
 * @security borrowOwnedDockerExecutionPathsはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: borrowOwnedDockerExecutionPathsは共有非同期状態を持たない同期処理である。
 */
export function borrowOwnedDockerExecutionPaths(
  managementCapability: unknown,
): Readonly<{ tmp: string; management: string }> {
  const { identity } =
    ownedOperationFromManagementCapability(managementCapability);
  if (!identity?.children)
    throw new Error("owned_operation_management_binding_required");
  return Object.freeze({
    tmp: identity.children.tmp.root,
    management: identity.children.management.root,
  });
}

/** 同じEM記録と実Lockで、全子の終結・実体・不存在・終端保存を閉じる。 @trace ARCH-000008 */
function removeOwnedOperationRootForCleanup(owned: unknown): OwnedIdentity {
  const identity = ownedIdentity(owned);
  if (!identity || !isObject(owned))
    throw Error("owned_operation_directory_identity_required");
  ownedOperationGeneration(owned, identity);
  if (
    ownString(owned, "root") !== identity.root ||
    ownString(owned, "parent") !== identity.parent
  )
    throw Error("owned_operation_directory_replaced");
  cleanupHostRoot(identity.host);
  return identity;
}

/**
 * execution-environmentで使用する所有 Operation 清掃 Statusの値契約を定義する。
 *
 * @responsibility 所有 Operation 清掃 StatusのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape OwnedOperationCleanupStatusが表すProperty、識別子およびRelationを型として固定する。
 * @invariant OwnedOperationCleanupStatusで宣言した値と責務の対応を維持する。
 * @boundary N/A: OwnedOperationCleanupStatusの宣言は外部境界を開かない。
 * @security OwnedOperationCleanupStatusはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility OwnedOperationCleanupStatusの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type OwnedOperationCleanupStatus =
  | "completed"
  | "protocol_failure_cleanup_confirmed";

type OwnedHostCleanupConfirmation = Readonly<{
  status: OwnedOperationCleanupStatus;
  owned: unknown;
  operationId: string;
  root: string;
  hostOnlyReceipt?: object;
}>;

/** 元の清掃結果にだけ、照合に必要な情報を非公開で保持する。 @trace ARCH-000008 */
class OwnedHostCleanupOutcome {
  readonly kind = "owned_operation_cleanup_outcome";
  readonly #confirmation: OwnedHostCleanupConfirmation;

  constructor(confirmation: OwnedHostCleanupConfirmation) {
    this.#confirmation = Object.freeze(confirmation);
    // 従来のデータオブジェクトの形を維持し、結果から発行側のクラスを辿れないようにする。
    Object.freeze(Object.setPrototypeOf(this, Object.prototype));
  }

  static read(outcome: unknown) {
    return isObject(outcome) && #confirmation in outcome
      ? outcome.#confirmation
      : null;
  }
}

/**
 * 所有 Operation 清掃 Outcomeを構築する。
 *
 * @responsibility 所有 Operation 清掃 Outcomeの構築入力、生成結果、不正入力の拒否境界を所有する。
 * @trace ARCH-000008
 * @input status: 清掃結果、owned: 実際の対象、identity: 清掃前に検証した内部Identity。
 * @returns createOwnedOperationCleanupOutcomeの計算結果を返す。
 * @precondition 「status: OwnedOperationCleanupStatus」がcreateOwnedOperationCleanupOutcomeの入力契約を満たす。
 * @postcondition createOwnedOperationCleanupOutcomeの責務を完了した結果だけを返す。
 * @effect N/A: createOwnedOperationCleanupOutcomeは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: createOwnedOperationCleanupOutcomeは独自の失敗分岐を所有しない。
 * @invariant createOwnedOperationCleanupOutcomeは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: createOwnedOperationCleanupOutcomeはProcess内の同一Subsystemで完結する。
 * @security createOwnedOperationCleanupOutcomeはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: createOwnedOperationCleanupOutcomeは共有非同期状態を持たない同期処理である。
 */
function createOwnedOperationCleanupOutcome(
  status: OwnedOperationCleanupStatus,
  owned: unknown,
  identity: OwnedIdentity,
) {
  return new OwnedHostCleanupOutcome({
    status,
    owned,
    operationId: identity.operationId,
    root: identity.root,
    ...(!identity.host.docker &&
      identity.host.cleanupReceipt && {
        hostOnlyReceipt: identity.host.cleanupReceipt,
      }),
  });
}

/**
 * 所有 Operation 清掃 Outcomeを検証する。
 *
 * @responsibility 所有 Operation 清掃 Outcomeの検証根拠、成立条件、観測不能時の拒否境界を所有する。
 * @trace ARCH-000008
 * @input outcome: 真正な清掃結果、expectedOwned: 指定した場合は同じ清掃対象を要求する。
 * @returns OwnedOperationCleanupStatus | nullを返す。
 * @precondition 「outcome: unknown」がverifyOwnedOperationCleanupOutcomeの入力契約を満たす。
 * @postcondition verifyOwnedOperationCleanupOutcomeの責務を完了した結果だけを返す。
 * @effect N/A: verifyOwnedOperationCleanupOutcomeは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: verifyOwnedOperationCleanupOutcomeは独自の失敗分岐を所有しない。
 * @invariant 結果に保持した操作・Root・nonce結合を失わず、別対象の真正結果を一致へ分類しない。
 * @boundary N/A: verifyOwnedOperationCleanupOutcomeはProcess内の同一Subsystemで完結する。
 * @security verifyOwnedOperationCleanupOutcomeはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: verifyOwnedOperationCleanupOutcomeは共有非同期状態を持たない同期処理である。
 */
export function verifyOwnedOperationCleanupOutcome(
  outcome: unknown,
  expectedOwned?: unknown,
): OwnedOperationCleanupStatus | null {
  const record = OwnedHostCleanupOutcome.read(outcome);
  return record &&
    (expectedOwned === undefined || record.owned === expectedOwned)
    ? record.status
    : null;
}

/** 元Hostの物理回収後にだけ、同じHostの保存済み終端を搬送する。 */
export function readOwnedHostOnlyCleanupReceipt(
  outcome: unknown,
  expectedOwned: unknown,
) {
  const observed = OwnedHostCleanupOutcome.read(outcome);
  return observed?.owned === expectedOwned && observed?.status === "completed"
    ? (observed.hostOnlyReceipt ?? null)
    : null;
}

/**
 * 清掃前Ownerから同じ操作の清掃結果照合を固定する。
 * @responsibility Owner失効後も元操作・Root・nonceに一致する真正結果だけを受理する。
 * @trace ARCH-000008
 * @input managementCapability: 清掃前に有効な管理Owner。
 * @returns 真正結果の内部照合関数、またはnull。
 * @precondition 同じHost操作Ownerが有効である。
 * @postcondition 返却関数はProvider・Filesystem処置を許可しない。
 * @effect 準備時のHost Identity検証だけ。
 * @failure 不正・失効Ownerはnull。別結果は照合null。
 * @invariant Root・nonce・操作IDを利用側入力から再構成しない。
 * @boundary Host清掃Ownerから終端保存の結果照合。
 * @security Path・内部Identityを公開しない。
 * @concurrency 保存Ownerが清掃前に取得して同じAttemptで使用する。
 */
export function captureOwnedOperationCleanupVerification(
  managementCapability: unknown,
) {
  try {
    verifyOwnedOperationManagementCapability(managementCapability);
    const binding = isObject(managementCapability)
      ? operationManagementCapabilities.read(managementCapability)
      : null;
    const identity = binding ? ownedIdentities.read(binding.owned) : null;
    if (!binding || !identity) return null;
    /**
     * 固定した元操作へ真正清掃結果を照合する。
     * @responsibility 失効後も対象の取り違えを拒否する。
     * @trace ARCH-000008
     * @input outcome: 清掃Ownerのopaque結果。
     * @returns 同じ対象の清掃statusだけ、またはnull。
     * @precondition 清掃前の照合Context内で使用する。
     * @postcondition 別対象や偽造結果は受理しない。
     * @effect N/A: 元の清掃結果が保持する内部値との照合だけ。
     * @failure 不一致はnull。
     * @invariant 既知の操作・Root・nonceを変更しない。
     * @boundary Host結果と終端保存。
     * @security 新しい処置Authorityを発行しない。
     * @concurrency N/A: 同期の値照合だけ。
     */
    return (outcome: unknown) => {
      const record = OwnedHostCleanupOutcome.read(outcome);
      return record &&
        record.owned === binding.owned &&
        record.operationId === identity.operationId &&
        record.root === identity.root
        ? record.status
        : null;
    };
  } catch {
    return null;
  }
}

/** 元Hostの清掃と記録終端を確定する。解放前に得た確認候補は、この段では中断確定に使わない。 @trace ARCH-000008 */
export function recoverOwnedHostDirectories(
  recoveryId: unknown,
  capability: unknown,
  signal?: AbortSignal,
  verifyDockerClosure?: () => boolean,
  automatic = false,
) {
  const host = HostRecoveryGeneration.read(capability);
  if (!host || host.record.recoveryId !== recoveryId)
    return {
      outcome: Object.freeze({
        status: "blocked" as const,
        reason: "host_recovery_generation_active",
        recoveryId: typeof recoveryId === "string" ? recoveryId : null,
      }),
    };
  try {
    const recovery =
      host.input.purpose === "task"
        ? prepareWorkTaskHostCleanup(host, signal, verifyDockerClosure)
        : undefined;
    cleanupHostRoot(host, recovery, automatic);
    const outcome = Object.freeze({
      status: "recovered" as const,
      reason: "host_cleanup_recovered",
      recoveryId: null,
    });
    const boundaryIdentity = recovery?.boundaryIdentity;
    const repository = host.recoveryRepository;
    if (
      boundaryIdentity &&
      repository &&
      host.workBinding &&
      host.input.workAttempt &&
      host.record.phase === "terminal" &&
      host.record.cleanup === "confirmed" &&
      observeHostOperationAbsence(
        repository.repositoryRoot,
        host.record.operationId,
      ) === boundaryIdentity
    )
      return {
        outcome,
        confirmationCandidate: Object.freeze({
          recoveryId: host.record.recoveryId,
          repositoryBinding: host.workBinding,
          version: Object.freeze({ ...host.version }),
          attempt: Object.freeze({ ...host.input.workAttempt }),
          boundaryIdentity,
        }) satisfies TaskHostRecoveryConfirmation,
      };
    return { outcome };
  } catch {
    return {
      outcome: Object.freeze({
        status: "blocked" as const,
        reason: "host_recovery_failed",
        recoveryId: host.record.recoveryId,
      }),
    };
  }
}

/** 明示回復で元のTask Hostだけを処置し、試行や元の実行枠は変えない。 @trace ARCH-000008 */
export function recoverWorkTaskHost(
  repository: NonNullable<
    ReturnType<typeof borrowCoordinatorRecoveryRepository>
  >,
  recoveryId: string,
  signal: AbortSignal,
  resumeTerminal = false,
  verifyDockerClosure?: () => boolean,
  acquireRecovered?: (request: LockRequest) => LockResult,
) {
  const blocked = (reason: string) => ({
    status: "blocked" as const,
    reason,
    recoveryId,
    hostCleanupCompleted: false as const,
  });
  let capability: object | null = null;
  let outcome:
    | ReturnType<typeof blocked>
    | (ReturnType<typeof recoverOwnedHostDirectories>["outcome"] & {
        hostCleanupCompleted: boolean;
      }) = blocked("host_recovery_generation_active");
  let confirmationCandidate: TaskHostRecoveryConfirmation | undefined;
  try {
    if (readExecutionCancellation(signal) !== false)
      return { outcome: blocked("coordinator_recovery_cancelled") };
    // 明示回復でも、元Taskが保存した段階列を閉じられるHostだけに限定する。
    const operationId = /^host-operation\.(OP-[0-9]{6,39})$/u.exec(
      recoveryId,
    )?.[1];
    if (!operationId) return { outcome: blocked("host_recovery_failed") };
    const access = recoveryStorageInput(repository);
    const closure = verifyDockerClosure
      ? undefined
      : readWorkHostDockerClosure(access, operationId);
    if (closure === null)
      return { outcome: blocked("work_host_docker_recovery_required") };
    const verifyClosure =
      verifyDockerClosure ??
      (() => readWorkHostDockerClosure(access, operationId) === closure);
    capability = acquireWorkHostRecoveryGeneration(
      repository.root,
      recoveryId,
      repository.revalidate,
      "task",
      repository,
      resumeTerminal
        ? {
            signal,
            confirmReleasedStages: verifyClosure,
          }
        : undefined,
      acquireRecovered,
    );
    if (capability) {
      const recovered = recoverOwnedHostDirectories(
        recoveryId,
        capability,
        signal,
        verifyClosure,
        acquireRecovered !== undefined,
      );
      outcome = {
        ...recovered.outcome,
        hostCleanupCompleted: recovered.outcome.status === "recovered",
      };
      confirmationCandidate = recovered.confirmationCandidate && {
        ...recovered.confirmationCandidate,
        ...(closure &&
          closure !== "no_docker" && { releasedDockerStages: closure }),
      };
    }
  } catch {
    outcome = blocked("host_recovery_failed");
  } finally {
    if (capability) {
      const unresolved = blocked(
        "host_recovery_generation_release_unconfirmed",
      );
      if (
        !releaseHostOperationRecoveryGeneration(
          capability,
          acquireRecovered !== undefined && outcome.status !== "recovered",
        )
      )
        outcome = unresolved;
    }
  }
  try {
    if (repository.revalidate())
      return {
        outcome,
        ...(outcome.status === "recovered" &&
          confirmationCandidate && {
            confirmation: confirmationCandidate,
          }),
      };
  } catch {
    // 公開の現在性が不明でも、内部の元ロック・保存の根拠は残す。
  }
  const undisclosed = blocked(
    "coordinator_recovery_current_operation_unconfirmed",
  );
  return { outcome: undisclosed };
}

export type WorkDockerResourceRecoveryDriver = Readonly<{
  cleanup(
    input: Readonly<{
      operation: ExecutionOperationRecord;
      directory: string;
      signal: AbortSignal;
      isCurrent: () => boolean;
      identified: (
        key: string,
        snapshot: OperationResources["snapshot"],
      ) => void;
      closed: (
        snapshot: OperationResources["snapshot"],
        observations: readonly Readonly<{
          key: string;
          observation: "not_requested" | "absent" | "unknown";
        }>[],
      ) => void;
    }>,
  ): Promise<
    Readonly<{
      processTerminated: boolean;
      configCleanupConfirmed: boolean;
      confirmed: boolean;
      observationsConfirmed: boolean;
    }>
  >;
  inspectAuthentication(
    operation: ExecutionOperationRecord,
    directory: string,
    signal: AbortSignal,
    isCurrent?: () => boolean,
  ): Readonly<{
    configCleanupConfirmed: boolean;
    observations: readonly unknown[] | null;
  }>;
  inspectClosed(
    operation: ExecutionOperationRecord,
    directory: string,
    signal: AbortSignal,
    isCurrent?: () => boolean,
  ): Readonly<{ configCleanupConfirmed: boolean; confirmed: boolean }>;
}>;

/**
 * 実行の技術記録だけを回収する。Task・Queue・実行枠は変更しない。
 * @trace ARCH-000008
 * @boundary 物理Host→Homeを保持し、短期書込みと物理回収を別の段階にする。
 */
export async function recoverWorkDocker(
  repository: NonNullable<
    ReturnType<typeof borrowCoordinatorRecoveryRepository>
  >,
  recoveryId: string,
  homeDirectory: string | null,
  signal: AbortSignal,
  mayWrite: () => boolean,
  resourceDriver?: WorkDockerResourceRecoveryDriver,
  acquireRecovered?: (request: LockRequest, recoveryId?: string) => LockResult,
  verifyStageSequence: () => boolean = () => true,
) {
  const access = recoveryStorageInput(repository);
  if (!access) return null;
  const base = {
    contract: "crdd-coordinator/work-docker-technical-recovery/v1",
    recoveryId,
    taskRecoveryCompleted: false,
  } as const;
  const blocked = (reason: string) => ({
    ...base,
    status: "blocked" as const,
    reason,
    technicalRecoveryCompleted: false,
  });
  const blockedBefore = blocked("work_docker_technical_owner_unavailable");
  const recoveredResult = () => ({
    ...base,
    status: "recovered" as const,
    reason: "work_docker_technical_recovered",
    technicalRecoveryCompleted: true as const,
  });
  let dockerFailure: WorkDockerUnconfirmed | undefined;
  let retainHome = false;
  let result:
    | ReturnType<typeof blocked>
    | (typeof base & {
        status: "recovered";
        reason: string;
        technicalRecoveryCompleted: true;
      }) = blockedBefore;
  let capability: object | null = null;
  let home: Lock | undefined;
  let homeReleaseUnconfirmed = false;
  const releaseHome = () => {
    if (!home) return;
    const acquired = home;
    home = undefined;
    try {
      const retain =
        retainHome ||
        (acquireRecovered !== undefined && result.status !== "recovered");
      homeReleaseUnconfirmed = !acquired.release(retain) || retainHome;
    } catch {
      homeReleaseUnconfirmed = true;
    }
  };
  const readPlan = () => {
    const next = planWorkDockerRecovery(access, recoveryId);
    if (next?.status === "unconfirmed") dockerFailure = next;
    return next?.status === "ready" ? next : null;
  };
  const initial = readPlan();
  if (!initial && !dockerFailure) return null;
  const perform = async (): Promise<typeof result> => {
    if (!initial) return blocked("work_docker_technical_plan_unconfirmed");
    const { operationId: target, home: homeBinding } = initial;
    if (!mayWrite() || !verifyStageSequence()) return blockedBefore;
    let homeFailure: ReturnType<typeof blocked> | undefined;
    const acquireHome = () => {
      const acquired = acquireProviderHomeLock(
        homeBinding,
        homeDirectory,
        acquireRecovered &&
          ((request) => acquireRecovered(request, recoveryId)),
      );
      if (acquired.status === "acquired") {
        home = acquired.lock;
        return true;
      }
      if (!acquired.descriptorClosed)
        poisonExecutionProcessAfterCleanupUnknown();
      homeFailure = blocked(
        acquired.cleanupConfirmed
          ? "work_docker_technical_home_unavailable"
          : "work_docker_technical_home_unconfirmed",
      );
      return false;
    };
    const terminal = initial.step === "host_terminal_pending" ? initial : null;
    capability = acquireWorkHostRecoveryGeneration(
      repository.root,
      `host-operation.${target}`,
      repository.revalidate,
      "task",
      repository,
      terminal
        ? {
            signal,
            docker: {
              acquireHome,
              releaseHome,
              confirmClosure: () =>
                home?.assertLive() === true &&
                mayWrite() &&
                terminal.checkCurrent(),
            },
          }
        : undefined,
      acquireRecovered,
    );
    if (!capability) return homeFailure ?? blockedBefore;
    const host = HostRecoveryGeneration.read(capability);
    if (!host?.input.workAttempt) return blockedBefore;
    const attempt = host.input.workAttempt;
    if (!home && !acquireHome()) return homeFailure ?? blockedBefore;
    if (
      acquireRecovered &&
      host.record.phase !== "terminal" &&
      host.record.childIdentities.management
    ) {
      const previous = borrowHostRecoveryManagementDirectory(
        host.record.recoveryId,
        capability,
      );
      if (!previous || !observeDockerCommandConfigsAbsent(previous.directory))
        return blocked("work_docker_technical_resources_unconfirmed");
    }
    const currentOwner = () =>
      host.lock.assertLive() &&
      home?.assertLive() === true &&
      mayWrite() &&
      (!terminal ||
        observeHostOperationAbsence(repository.repositoryRoot, target) ===
          host.recoveryBoundaryIdentity);
    const assertOwner: Parameters<typeof saveWorkDockerUnissuedRecovery>[4] = (
      target,
    ) =>
      target.binding === repository.repositoryBinding &&
      target.operationId === host.record.operationId &&
      target.home === homeBinding &&
      currentOwner();
    const plan = () => {
      const current = readPlan();
      return current?.operationId === target && current.home === homeBinding
        ? current
        : null;
    };
    type Plan = NonNullable<ReturnType<typeof plan>>;
    const advance = (current: Plan, step: "disable" | "complete") => {
      const written = current.pending
        ? resumeWorkDockerUnissuedRecovery(
            access,
            recoveryId,
            target,
            step,
            assertOwner,
          )
        : saveWorkDockerUnissuedRecovery(
            access,
            recoveryId,
            step,
            current,
            assertOwner,
          );
      if (written.status === "unconfirmed") dockerFailure = written;
      return written.status === "saved";
    };
    let current = plan();
    if (
      terminal &&
      (!current ||
        !currentOwner() ||
        !isDeepStrictEqual(current.hostVersion, terminal.terminalHostVersion) ||
        !isDeepStrictEqual(current.version, terminal.version) ||
        current.step !== terminal.completion.step ||
        current.pending ||
        (terminal.completion.step === "issued_complete" &&
          (!("peerIdentity" in current) ||
            current.peerIdentity !== terminal.completion.peerIdentity)))
    )
      return blocked("work_docker_technical_cleanup_unconfirmed");
    if (current?.step === "resources") {
      if (!resourceDriver || !currentOwner()) return blockedBefore;
      const borrowed = borrowHostRecoveryManagementDirectory(
        host.record.recoveryId,
        capability,
      );
      if (!borrowed) return blockedBefore;
      const verifyNoDockerCommandConfigs = () =>
        acquireRecovered === undefined ||
        (borrowed.assertDirectoryCurrent() &&
          observeDockerCommandConfigsAbsent(borrowed.directory));
      if (!verifyNoDockerCommandConfigs())
        return blocked("work_docker_technical_resources_unconfirmed");
      const driver = resourceDriver;
      let resources = current;
      const isCurrent = () =>
        currentOwner() &&
        borrowed.assertCurrent() &&
        resources.checkCurrent() &&
        verifyStageSequence();
      function refresh(
        written: ReturnType<typeof saveWorkDockerResourceRecovery>,
      ) {
        if (written.status === "unconfirmed") dockerFailure = written;
        if (written.status !== "saved") return false;
        const after = plan();
        if (
          after?.step !== "resources" ||
          after.pending ||
          !isDeepStrictEqual(after.version, written.version)
        )
          return false;
        resources = after;
        return true;
      }
      function record(
        change: Parameters<typeof saveWorkDockerResourceRecovery>[2],
      ) {
        if (
          !isCurrent() ||
          resources.pending ||
          !refresh(
            saveWorkDockerResourceRecovery(
              access,
              recoveryId,
              change,
              resources,
              assertOwner,
            ),
          )
        )
          throw Error("work_docker_resource_checkpoint_unconfirmed");
      }
      const inspectAuthentication = () => {
        if (!verifyNoDockerCommandConfigs()) return null;
        // 観測を得られなくても、同じ呼出しの管理設定の片付けは別に確認する。
        retainHome = true;
        const inspected = driver.inspectAuthentication(
          resources.operation,
          borrowed.directory,
          signal,
          acquireRecovered && isCurrent,
        );
        retainHome = !inspected.configCleanupConfirmed;
        return retainHome ? null : inspected.observations;
      };
      const confirmClosure = () =>
        currentOwner() &&
        borrowed.assertDirectoryCurrent() &&
        !signal.aborted &&
        verifyNoDockerCommandConfigs();
      const recoverResources = async () => {
        if (resources.pending === "release") {
          if (
            !isCurrent() ||
            !resources.resourcesSettled ||
            !verifyNoDockerCommandConfigs()
          )
            return false;
          retainHome = true;
          const inspected = driver.inspectClosed(
            resources.operation,
            borrowed.directory,
            signal,
            acquireRecovered && isCurrent,
          );
          retainHome = !inspected.configCleanupConfirmed;
          if (retainHome || !inspected.confirmed || !isCurrent()) return false;
          const saved = resumeWorkDockerResourceRecovery(
            access,
            recoveryId,
            target,
            assertOwner,
            undefined,
            confirmClosure,
          );
          if (saved.status === "unconfirmed") dockerFailure = saved;
          return saved.status === "saved";
        }
        if (resources.pending) {
          if (!isCurrent()) return false;
          const authentication =
            resources.pending === "authentication_absence"
              ? resources.authenticationClosureAllowed &&
                inspectAuthentication()
              : undefined;
          if (
            authentication === false ||
            authentication === null ||
            !isCurrent() ||
            !refresh(
              resumeWorkDockerResourceRecovery(
                access,
                recoveryId,
                target,
                assertOwner,
                authentication,
              ),
            )
          )
            return false;
        }
        record({ kind: "disable" });
        if (!verifyNoDockerCommandConfigs()) return false;
        // 停止下の明示回復に限り、元の実行が残した固定名の空configだけを片付ける。
        // 見回りは残存を前担当の子の使用中として保全し、ここへ到達しない。
        // 片付けられない残存（中身あり・Link・観測不能）ではHomeを保持する。
        if (acquireRecovered === undefined) {
          if (!(isCurrent() && borrowed.assertDirectoryCurrent())) return false;
          if (!removeStoppedDockerCliConfig(borrowed.directory)) {
            retainHome = true;
            return false;
          }
        }
        // 子の終了と設定の片付けの両方を確認するまで、新しい回復にHomeを渡さない。
        retainHome = true;
        const recovered = await driver.cleanup({
          operation: resources.operation,
          directory: borrowed.directory,
          signal,
          isCurrent,
          identified(key, snapshot) {
            const original = resources.operation.resources?.snapshot;
            const discovered = snapshot.resources.find(
              (row) => row.key === key,
            );
            if (!original || !discovered)
              throw Error("work_docker_resource_receipt_unavailable");
            record({
              kind: "identified",
              key,
              snapshot: {
                resources: original.resources.map((row) =>
                  row.key === key ? discovered : row,
                ),
              },
            });
          },
          closed(snapshot, observations) {
            const known = resources.operation.resources?.checkpoints;
            if (!known) throw Error("work_docker_resource_receipt_unavailable");
            record({
              kind: "cleanup",
              value: {
                snapshot,
                observations: observations.map((observation) => {
                  const prior = known.find(
                    (row) => row.key === observation.key,
                  );
                  if (prior?.receiptSource !== null) return observation;
                  if (prior.observation === "absent")
                    return { ...observation, observation: "absent" };
                  return observation.observation === "absent"
                    ? { ...observation, observation: "unknown" }
                    : observation;
                }),
              },
            });
          },
        });
        retainHome =
          !recovered.processTerminated || !recovered.configCleanupConfirmed;
        if (retainHome || !recovered.observationsConfirmed || !isCurrent())
          return false;
        let confirmed = recovered.confirmed;
        if (resources.authenticationClosureAllowed) {
          // 未受領の認証資源では、今回の通常回収や過去の記録を二組の観測に代えない。
          const observations = inspectAuthentication();
          confirmed = observations !== null && isCurrent();
          if (confirmed && !resources.resourcesSettled)
            record({ kind: "authentication_absence", observations });
        }
        if (!resources.resourcesSettled || !confirmed || !isCurrent())
          return false;
        const saved = saveWorkDockerResourceRecovery(
          access,
          recoveryId,
          { kind: "release" },
          resources,
          assertOwner,
          confirmClosure,
        );
        if (saved.status === "unconfirmed") dockerFailure = saved;
        return saved.status === "saved";
      };
      if (!(await recoverResources()))
        return blocked("work_docker_technical_resources_unconfirmed");
      current = plan();
    }
    if (current && "peerIdentity" in current) {
      const peers = current.peerIdentity;
      const originalVersion = current.version;
      const observeParent = () =>
        observeRepositoryExecutionDataArea(
          repository.root,
          "coordinator",
          repository.repositoryRoot,
        );
      const parent = observeParent();
      if (parent.status !== "ready")
        return blocked("work_docker_technical_cleanup_unconfirmed");
      const confirmRemoved = () => {
        if (
          !currentOwner() ||
          signal.aborted ||
          !capability ||
          !verifyStageSequence()
        )
          return null;
        const fresh = observeParent();
        return fresh.status === "ready" &&
          fresh.boundaryIdentity === parent.boundaryIdentity &&
          observeHostRecoveryRoot(capability) === "absent"
          ? fresh.boundaryIdentity
          : null;
      };
      if (current.step === "issued_host") {
        const canRemove = () => {
          if (!currentOwner() || signal.aborted || !verifyStageSequence())
            return false;
          const observed = plan();
          return (
            observed?.step === "issued_host" &&
            isDeepStrictEqual(observed.hostVersion, host.version) &&
            isDeepStrictEqual(observed.version, originalVersion) &&
            observed.peerIdentity === peers &&
            observed.checkCurrent()
          );
        };
        cleanupHostRoot(
          host,
          prepareWorkTaskHostCleanup(host, signal, canRemove),
          acquireRecovered !== undefined,
        );
        current = plan();
      }
      if (
        !confirmRemoved() ||
        !current ||
        !("peerIdentity" in current) ||
        current.peerIdentity !== peers ||
        !current.checkCurrent()
      )
        return blocked("work_docker_technical_cleanup_unconfirmed");
      if (current.step === "issued_complete") {
        const saved = current.pending
          ? resumeWorkDockerResourceRecovery(
              access,
              recoveryId,
              target,
              assertOwner,
              undefined,
              undefined,
              confirmRemoved,
            )
          : saveWorkDockerResourceRecovery(
              access,
              recoveryId,
              { kind: "complete" },
              current,
              assertOwner,
              undefined,
              confirmRemoved,
            );
        if (saved.status === "unconfirmed") dockerFailure = saved;
        if (saved.status !== "saved")
          return blocked("work_docker_technical_cleanup_unconfirmed");
        current = plan();
        if (!current || !isDeepStrictEqual(current.version, saved.version))
          return blocked("work_docker_technical_cleanup_unconfirmed");
      }
      return current.step === "issued_finished" &&
        current.peerIdentity === peers &&
        current.checkCurrent() &&
        confirmRemoved()
        ? recoveredResult()
        : blocked("work_docker_technical_cleanup_unconfirmed");
    }
    if (current?.step === "disable") {
      if (!advance(current, "disable")) return blockedBefore;
      current = plan();
    }
    if (current?.step === "cleanup") {
      const { version } = current;
      const canRemove = () =>
        currentOwner() &&
        verifyStageSequence() &&
        confirmWorkDockerUnissuedPhase(
          access,
          recoveryId,
          target,
          attempt,
          version,
          "cleanup",
        );
      cleanupHostRoot(
        host,
        prepareWorkTaskHostCleanup(host, signal, canRemove),
        acquireRecovered !== undefined,
      );
      current = plan();
    }
    if (
      !capability ||
      !currentOwner() ||
      observeHostRecoveryRoot(capability) !== "absent" ||
      host.record.phase !== "terminal" ||
      host.record.cleanup !== "confirmed"
    )
      return blocked("work_docker_technical_cleanup_unconfirmed");
    if (current?.step === "complete") {
      if (!advance(current, "complete")) return blockedBefore;
      current = plan();
    }
    return current?.step === "finished" &&
      confirmWorkDockerUnissuedPhase(
        access,
        recoveryId,
        target,
        attempt,
        current.version,
        "finished",
      ) &&
      currentOwner()
      ? recoveredResult()
      : blockedBefore;
  };
  try {
    result = await perform();
  } catch {
    result = blocked("work_docker_technical_cleanup_unconfirmed");
  } finally {
    releaseHome();
    if (homeReleaseUnconfirmed) {
      result = blocked("work_docker_technical_home_unconfirmed");
    }
    if (capability) {
      const unresolved = blocked("work_docker_technical_host_lock_unconfirmed");
      if (
        !releaseHostOperationRecoveryGeneration(
          capability,
          acquireRecovered !== undefined && result.status !== "recovered",
        )
      )
        result = unresolved;
    }
  }
  if (repository.revalidate())
    return dockerFailure
      ? withWorkDockerRecoveryRetention(
          repository,
          access,
          dockerFailure,
          result,
        )
      : result;
  const { recoveryId: _undisclosed, ...denied } = blocked(
    "coordinator_recovery_current_operation_unconfirmed",
  );
  const undisclosed = { ...denied, recoveryId: null };
  return dockerFailure
    ? withWorkDockerRecoveryRetention(
        repository,
        access,
        dockerFailure,
        undisclosed,
      )
    : undisclosed;
}

/** 分割Taskでは、元の専用Host領域だけを処置する。 @trace ARCH-000008 */
function prepareWorkTaskHostCleanup(
  host: HostState,
  signal?: AbortSignal,
  verifyDockerClosure?: () => boolean,
) {
  const repository = host.recoveryRepository;
  const mayRemove = () =>
    readExecutionCancellation(signal) === false &&
    host.lock.assertLive() &&
    host.input.recordingCurrent() &&
    (verifyDockerClosure?.() ??
      readWorkHostDockerClosure(
        {
          ...recoveryStorageInput(repository ?? null),
          revalidate: () =>
            repository?.revalidate() === true &&
            host.lock.assertLive() &&
            host.input.recordingCurrent(),
        },
        host.record.operationId,
      ) === "no_docker");
  if (
    !repository ||
    !host.workBinding ||
    !host.input.workAttempt ||
    host.record.resources !== null ||
    !mayRemove()
  )
    throw Error("work_task_host_recovery_unavailable");
  const observe = () =>
    observeRepositoryExecutionDataArea(
      repository.root,
      "coordinator",
      repository.repositoryRoot,
    );
  const initial = observe();
  if (
    host.recoveryBoundaryIdentity !== undefined &&
    (initial.status !== "ready" ||
      initial.boundaryIdentity !== host.recoveryBoundaryIdentity)
  )
    throw Error("host_operation_recovery_boundary_changed");
  const directoryNeverCreated =
    initial.status === "not_observed" &&
    host.record.phase === "preparing" &&
    host.record.rootIdentity === null;
  if (initial.status !== "ready" && !directoryNeverCreated)
    throw Error("host_operation_recovery_boundary_changed");
  return {
    boundaryIdentity:
      initial.status === "ready" ? initial.boundaryIdentity : null,
    mayRemove,
    directoryIsCurrent: () => {
      const current = observe();
      return (
        repository.revalidate() &&
        (initial.status === "ready"
          ? current.status === "ready" &&
            current.boundaryIdentity === initial.boundaryIdentity
          : current.status === "not_observed")
      );
    },
  };
}

/**
 * Filesystem Policyの公開契約を記述する。
 *
 * @responsibility Filesystem Policyの公開field、非公開境界、互換性を所有する。
 * @trace ARCH-000008
 * @input directories: OperationDirectories
 * @returns describeFilesystemPolicyの計算結果を返す。
 * @precondition 「directories: OperationDirectories」がdescribeFilesystemPolicyの入力契約を満たす。
 * @postcondition describeFilesystemPolicyの責務を完了した結果だけを返す。
 * @effect N/A: describeFilesystemPolicyは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: describeFilesystemPolicyは独自の失敗分岐を所有しない。
 * @invariant describeFilesystemPolicyは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: describeFilesystemPolicyはProcess内の同一Subsystemで完結する。
 * @security describeFilesystemPolicyはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: describeFilesystemPolicyは共有非同期状態を持たない同期処理である。
 */
export function describeFilesystemPolicy(directories: OperationDirectories) {
  return {
    coordinatorRuntime: {
      write: [
        directories.events,
        directories.projection,
        directories.management,
      ],
    },
    repositoryAdapter: { write: [directories.workspace] },
    providerProcess: {
      write: [directories.workspace, directories.providerHome, directories.tmp],
      deny: [
        directories.events,
        directories.projection,
        directories.management,
      ],
    },
    credentialBroker: {
      credentialStoreAccess: "read-minimum",
      exposeCredentialStorePathToProvider: false,
    },
  };
}

/**
 * credential Environment Names Presentを決定する。
 *
 * @responsibility credential Environment Names Presentの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input environment: unknown
 * @returns readonly string[]を返す。
 * @precondition 「environment: unknown」がcredentialEnvironmentNamesPresentの入力契約を満たす。
 * @postcondition credentialEnvironmentNamesPresentの責務を完了した結果だけを返す。
 * @effect N/A: credentialEnvironmentNamesPresentは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: credentialEnvironmentNamesPresentは独自の失敗分岐を所有しない。
 * @invariant credentialEnvironmentNamesPresentは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: credentialEnvironmentNamesPresentはProcess内の同一Subsystemで完結する。
 * @security credentialEnvironmentNamesPresentはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: credentialEnvironmentNamesPresentは共有非同期状態を持たない同期処理である。
 */
export function credentialEnvironmentNamesPresent(
  environment: unknown,
): readonly string[] {
  return CREDENTIAL_ENV_NAMES.filter((name) => {
    const value = ownString(environment, name);
    return value !== null && value.length > 0;
  });
}

/**
 * repository-operation-runtimeで使用するBindingの値契約を定義する。
 *
 * @responsibility BindingのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000009
 * @shape Bindingが表すProperty、識別子およびRelationを型として固定する。
 * @invariant Bindingで宣言した値と責務の対応を維持する。
 * @boundary N/A: Bindingの宣言は外部境界を開かない。
 * @security BindingはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @compatibility Bindingの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type RepositoryPolicySource = Readonly<{
  managementCapability: object;
  operationId: string;
  repositoryRoot: string;
  repositoryKind: string;
  logicalRepositoryIdentity: string;
  repositoryInstanceIdentity: string;
  revision: string;
}>;

const workPolicySources =
  createCapabilityKind<
    Readonly<{
      capability: object;
      source: RepositoryPolicySource;
      definition: WorkTaskDefinition;
    }>
  >();

/** 元の送信方針参照に固定したTask定義を返す。認可は別に確認する。 @trace ARCH-000015 */
export function readWorkExternalSendDefinition(
  capability: unknown,
  management: object,
) {
  const entry = workPolicySources.read(management);
  return entry && entry.capability === capability ? entry.definition : null;
}

/** Workの実行許可を旧保存へ結び付けず、送信方針の正本だけを固定する。 @trace ARCH-000015 */
export function bindWorkExternalSendPolicySource(managementCapability: object) {
  try {
    const { identity } =
      ownedOperationFromManagementCapability(managementCapability);
    const host = identity.host;
    const root = resolveVerifiedRepositoryRoot(host.input.root);
    if (
      !host.input.workAttempt ||
      !host.input.workDefinition ||
      !root ||
      borrowed.read(managementCapability) === undefined
    )
      return null;
    const previous = workPolicySources.read(managementCapability);
    if (previous)
      return currentPolicySource(previous.capability, managementCapability)
        ? previous.capability
        : null;
    const observation = observe(root);
    if (!/^[a-f0-9]{40}$/u.test(observation.revision)) return null;
    assertWorkMountCurrent(host);
    if (workPolicySources.read(managementCapability) !== undefined) return null;
    const capability = Object.freeze({});
    workPolicySources.issue(
      managementCapability,
      {
        capability,
        definition: host.input.workDefinition,
        source: {
          ...observation,
          managementCapability,
          operationId: identity.operationId,
          repositoryRoot: root,
        },
      },
      identity.capabilityLifetime,
    );
    return capability;
  } catch {
    return null;
  }
}

function currentPolicySource(capability: object, management: object) {
  const entry = workPolicySources.read(management);
  if (!entry || entry.capability !== capability) return null;
  const { identity } = ownedOperationFromManagementCapability(management);
  const source = entry.source;
  const current = observe(source.repositoryRoot);
  requireHostExecutionCurrent(identity.host.input);
  return identity.operationId === source.operationId &&
    current.repositoryKind === source.repositoryKind &&
    current.logicalRepositoryIdentity === source.logicalRepositoryIdentity &&
    current.repositoryInstanceIdentity === source.repositoryInstanceIdentity &&
    current.revision === source.revision
    ? source
    : null;
}

function currentAuthorizedRepositorySource(
  capability: object,
  management: object,
  purpose?: "external_send",
) {
  return purpose === "external_send"
    ? currentPolicySource(capability, management)
    : null;
}

/**
 * repository-operation-runtimeを観測する。
 *
 * @responsibility repository-operation-runtimeの観測対象、取得根拠、観測不能結果の境界を所有する。
 * @trace ARCH-000009
 * @input repositoryRoot: string
 * @returns observeの計算結果を返す。
 * @precondition 「repositoryRoot: string」がobserveの入力契約を満たす。
 * @postcondition observeの責務を完了した結果だけを返す。
 * @effect Version Controlで現在のGit管理情報を読取る。書込み・外部Git CLI起動は行わない。
 * @failure observeは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant observeは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 単発Operation結合とVersion ControlのRepository観測。
 * @security observeはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: observeは共有非同期状態を持たない同期処理である。
 */
function observe(repositoryRoot: string) {
  const verified = getRepository(repositoryRoot);
  if (verified.status !== "completed")
    throw new Error("repository_root_invalid");
  const observed = readRepositoryRevision(verified.capability);
  if (!observed) throw new Error("repository_revision_invalid");
  return Object.freeze({
    repositoryKind: observed.repositoryForm,
    logicalRepositoryIdentity: observed.repositoryIdentity,
    repositoryInstanceIdentity: observed.repositoryInstanceIdentity,
    revision: observed.revisionIdentity,
  });
}

/**
 * Repository Object Format 候補を観測する。
 *
 * @responsibility Repository Object Format 候補の観測対象、取得根拠、観測不能結果の境界を所有する。
 * @trace ARCH-000009
 * @input repositoryRoot: unknown
 * @returns inspectRepositoryObjectFormatCandidateの計算結果を返す。
 * @precondition 「repositoryRoot: unknown」がinspectRepositoryObjectFormatCandidateの入力契約を満たす。
 * @postcondition inspectRepositoryObjectFormatCandidateの責務を完了した結果だけを返す。
 * @effect Version ControlでGit形式を読取る。RuntimeのSHA-1限定判断は本Moduleが行う。
 * @failure inspectRepositoryObjectFormatCandidateは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant inspectRepositoryObjectFormatCandidateは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: inspectRepositoryObjectFormatCandidateはProcess内の同一Subsystemで完結する。
 * @security inspectRepositoryObjectFormatCandidateはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: inspectRepositoryObjectFormatCandidateは共有非同期状態を持たない同期処理である。
 */
export function inspectRepositoryObjectFormatCandidate(
  repositoryRoot: unknown,
) {
  try {
    if (
      typeof repositoryRoot !== "string" ||
      !path.isAbsolute(repositoryRoot) ||
      repositoryRoot.length > 4_096 ||
      /[\0-\x1f\x7f]/u.test(repositoryRoot)
    ) {
      return null;
    }
    const repository = getRepository(repositoryRoot);
    const format =
      repository.status === "blocked" &&
      repository.reason === "repository_object_format_unsupported"
        ? { objectFormat: repository.objectFormat }
        : readRepositoryFormat(repository.capability);
    if (!format) return null;
    return Object.freeze({
      status: "candidate" as const,
      objectFormat: format.objectFormat,
      runtimeSupported: format.objectFormat === "sha1",
      revisionReported: false,
      repositoryPathReported: false,
    });
  } catch {
    return null;
  }
}

/**
 * 検証済みRootを再入場の現在状態読取りへ借用する。
 * @responsibility 受付済みRootの保存実体を内部Readerへ固定する。
 * @trace ARCH-000009
 * @input rootCapability: 既存Version Control Ownerが検証したRoot。confirmedDirectory: 同じ受付で確定した場合だけ渡す正規Directory。
 * @returns 内部読取り結合、またはnull。
 * @precondition 呼出し元のCLIまたは上位組立てが対象Rootを固定している。
 * @postcondition 操作管理Capability、書込み・回収Authorityを生成しない。
 * @effect 未確定時だけ入口でGit Rootを確認し、保存起点の実体を読む。
 * @failure 偽Root、失効、観測不能はnull。
 * @invariant 過去の保存値やAppDataからRootを復元しない。
 * @boundary 検証済みRepository Rootと再入場Reader。
 * @security 全Snapshotは内部限定で、公開は既存診断投影が所有する。
 * @concurrency Readerの前後で同じ保存起点の実体を再確認する。HEADは条件にしない。
 */
export function borrowCoordinatorRecoveryRepository(
  rootCapability: unknown,
  confirmedDirectory?: string,
) {
  try {
    if (!rootCapability || typeof rootCapability !== "object") return null;
    const repositoryRoot =
      confirmedDirectory ??
      resolveVerifiedRepositoryRoot(rootCapability as Repository);
    if (!repositoryRoot) return null;
    const repositoryBinding = readExecutionStorageBinding(repositoryRoot);
    if (!repositoryBinding) return null;
    const repository = {
      repositoryRoot,
      repositoryBinding,
      /**
       * 再入場Readerが捕捉した現在Rootを再確認する。
       * @responsibility 読取り途中の保存先実体の変更を拒否する。
       * @trace ARCH-000009
       * @input N/A: 保存先と初回観測を閉包から使う。
       * @returns 同じ観測を確認できた場合だけtrue。
       * @precondition 同じ借用の読取り中だけ使用する。
       * @postcondition 過去操作のAuthorityを復元しない。
       * @effect 保存先の物理実体だけを読む。
       * @failure 観測不能または変化はfalse。
       * @invariant 別Rootへ再結合しない。
       * @boundary 再入場Readerと現在Repository。
       * @security 成功は削除やProvider起動の許可ではない。
       * @concurrency 更新排他は既存Readerが別途所有する。
       */
      revalidate() {
        return (
          readExecutionStorageBinding(repositoryRoot, repositoryBinding) !==
          null
        );
      },
    };
    return Object.freeze(
      Object.defineProperties(repository, {
        purpose: { value: "recovery" as const },
        root: { value: rootCapability },
      }),
    ) as Readonly<
      typeof repository & {
        purpose: "recovery";
        root: Repository;
      }
    >;
  } catch {
    return null;
  }
}

/**
 * 現在の回復用Repositoryから、EMへ保存先と失効確認だけを渡す。
 * @trace ARCH-000008、ARCH-000009
 * @input repository: 同じ回復操作で捕捉した保存先。
 * @returns 回復読取り・保存用の入力。改訂やRepositoryの識別値は含まない。
 */
export function recoveryStorageInput(
  repository: ReturnType<typeof borrowCoordinatorRecoveryRepository>,
) {
  if (!repository) return null;
  return Object.freeze({
    purpose: "recovery" as const,
    root: { directory: repository.repositoryRoot },
    revalidate: () => repository.revalidate(),
  });
}

/** 回復時のHost相関に必要な親だけを、受付済みの保存先から導く。 @trace ARCH-000008 */
export function resolveRecoveryHostRoot(
  repository: NonNullable<
    ReturnType<typeof borrowCoordinatorRecoveryRepository>
  >,
) {
  const paths = resolveRepositoryExecutionDataPathsFromValidatedRoot(
    repository.repositoryRoot,
  );
  return paths?.coordinator ?? null;
}

/**
 * Runtime 所有 Repository Binding Capabilityを検証する。
 *
 * @responsibility Runtime 所有 Repository Binding Capabilityの検証根拠、成立条件、観測不能時の拒否境界を所有する。
 * @trace ARCH-000009
 * @input repositoryBindingCapability: unknown、managementCapability: unknown
 * @returns verifyRepositoryBindingCapabilityの計算結果を返す。
 * @precondition 「repositoryBindingCapability: unknown、managementCapability: unknown」がverifyRepositoryBindingCapabilityの入力契約を満たす。
 * @postcondition verifyRepositoryBindingCapabilityの責務を完了した結果だけを返す。
 * @effect N/A: verifyRepositoryBindingCapabilityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure verifyRepositoryBindingCapabilityは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant verifyRepositoryBindingCapabilityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: verifyRepositoryBindingCapabilityはProcess内の同一Subsystemで完結する。
 * @security verifyRepositoryBindingCapabilityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: verifyRepositoryBindingCapabilityは共有非同期状態を持たない同期処理である。
 */
export function verifyRepositoryBindingCapability(
  repositoryBindingCapability: unknown,
  managementCapability: unknown,
  purpose?: "external_send",
) {
  try {
    if (
      !repositoryBindingCapability ||
      typeof repositoryBindingCapability !== "object" ||
      !managementCapability ||
      typeof managementCapability !== "object"
    ) {
      return null;
    }
    const binding = currentAuthorizedRepositorySource(
      repositoryBindingCapability,
      managementCapability,
      purpose,
    );
    return binding
      ? Object.freeze({
          operationId: binding.operationId,
          revision: binding.revision,
          repositoryBound: true as const,
          revisionCurrent: true as const,
        })
      : null;
  } catch {
    return null;
  }
}

/**
 * Runtime 所有 Repository Sourceを一時参照として取得する。
 *
 * @responsibility Runtime 所有 Repository Sourceの参照条件、lifetime、所有権を移さない境界を所有する。
 * @trace ARCH-000009
 * @input repositoryBindingCapability: unknown、managementCapability: unknown
 * @returns borrowRepositorySourceの計算結果を返す。
 * @precondition 「repositoryBindingCapability: unknown、managementCapability: unknown」がborrowRepositorySourceの入力契約を満たす。
 * @postcondition borrowRepositorySourceの責務を完了した結果だけを返す。
 * @effect N/A: borrowRepositorySourceは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure borrowRepositorySourceは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant borrowRepositorySourceは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: borrowRepositorySourceはProcess内の同一Subsystemで完結する。
 * @security borrowRepositorySourceはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: borrowRepositorySourceは共有非同期状態を持たない同期処理である。
 */
export function borrowRepositorySource(
  repositoryBindingCapability: unknown,
  managementCapability: unknown,
  purpose?: "external_send",
) {
  try {
    if (
      !repositoryBindingCapability ||
      typeof repositoryBindingCapability !== "object" ||
      !managementCapability ||
      typeof managementCapability !== "object"
    ) {
      return null;
    }
    const binding = currentAuthorizedRepositorySource(
      repositoryBindingCapability,
      managementCapability,
      purpose,
    );
    if (binding?.revision.length !== 40) {
      return null;
    }
    return Object.freeze({
      operationId: binding.operationId,
      repositoryRoot: binding.repositoryRoot,
      revision: binding.revision,
    });
  } catch {
    return null;
  }
}
