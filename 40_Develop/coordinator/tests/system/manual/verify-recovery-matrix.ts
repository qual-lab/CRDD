/**
 * verify-recovery-matrixに属する責務をまとめる。
 *
 * @responsibility RuntimeRecordを中心とする実装、型および境界を同じModuleで所有する。
 * @trace ARCH-000008
 */
import {
  type ChildProcess,
  spawn,
  type SpawnOptions,
} from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { recoverExecution } from "../../../src/api.ts";
import {
  createDoctorIsolationOperation,
  isSupportedNodeRuntime,
  MINIMUM_COORDINATOR_NODE_VERSION,
} from "../../../src/lifecycle/environment.ts";
import { createSimulatedProviderRecoverableResidue } from "../../support/probe-verification.ts";
import {
  displayVerificationRecording,
  runRecordedVerification,
} from "../../support/verification-result-record.ts";
import { verifySimulatedProviderCancellation } from "./verify-simulated-provider-cancellation.ts";
import { verifySimulatedProviderFailures } from "./verify-simulated-provider-failures.ts";
import {
  getTestRepositoryFromWorkingDirectory,
  resolveTestRepositoryRoot,
} from "../../support/git-repository.ts";
import {
  requireTestIsolationSettings,
  testEnvironmentOf,
} from "../../support/repository-environment.ts";

export const RECOVERY_MATRIX_CONTRACT =
  "crdd-coordinator/signed-recovery-matrix-verification";
export const RECOVERY_MATRIX_CONTRACT_REVISION = 3;

const INTERNAL_CHILD_ARGUMENT = "--internal-parent-loss-child";
const INTERNAL_CLEANUP_UNKNOWN_CHILD_ARGUMENT =
  "--internal-cleanup-unknown-child";
export const CHILD_READY_CONTRACT =
  "crdd-coordinator/signed-recovery-matrix-parent-loss-child";
const CHILD_READY_TIMEOUT_MS = 60_000;
const CHILD_EXIT_TIMEOUT_MS = 10_000;

/**
 * verify-recovery-matrixで使用するRuntime 記録の値契約を定義する。
 *
 * @responsibility Runtime 記録のProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000008
 * @shape RuntimeRecordが表すProperty、識別子およびRelationを型として固定する。
 * @invariant RuntimeRecordで宣言した値と責務の対応を維持する。
 * @boundary N/A: RuntimeRecordの宣言は外部境界を開かない。
 * @security N/A: RuntimeRecordはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility RuntimeRecordの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
type RuntimeRecord = Readonly<Record<string, unknown>>;

/**
 * RecoveryMatrixFailureが担う状態と操作を提供する。
 *
 * @responsibility RecoveryMatrixFailureに属する状態と操作の所有境界をまとめる。
 * @trace ARCH-000008
 * @construction RecoveryMatrixFailureの生成に必要な依存と初期状態をConstructor契約で固定する。
 * @lifecycle RecoveryMatrixFailureが所有する状態と資源を生成から終了まで同じInstanceで管理する。
 * @effect N/A: RecoveryMatrixFailureの宣言自体は実行時Effectを発行しない。
 * @failure N/A: RecoveryMatrixFailureの宣言自体は実行時失敗を所有しない。
 * @invariant RecoveryMatrixFailureで宣言した値と責務の対応を維持する。
 * @boundary N/A: RecoveryMatrixFailureの宣言は外部境界を開かない。
 * @security N/A: RecoveryMatrixFailureはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: RecoveryMatrixFailureは共有非同期状態を持たない同期処理である。
 */
class RecoveryMatrixFailure extends Error {
  readonly recoveryId: string | null;
  manualRecoveryRequired: boolean;
  childProcessTerminationObserved: boolean | null = null;
  childProcessStopFailure: "stop_request_failed" | "close_unconfirmed" | null =
    null;

  constructor(
    reason: string,
    recoveryId: string | null = null,
    manualRecoveryRequired = recoveryId !== null,
  ) {
    super(reason);
    this.recoveryId = recoveryId;
    this.manualRecoveryRequired = manualRecoveryRequired;
  }
}

/**
 * verify-recovery-matrixを停止結果として構築する。
 *
 * @responsibility verify-recovery-matrixの停止理由、未発行Effect、公開結果境界を所有する。
 * @trace ARCH-000008
 * @input reason: string、extra: RuntimeRecord
 * @returns blockedの計算結果を返す。
 * @precondition 「reason: string、extra: RuntimeRecord」がblockedの入力契約を満たす。
 * @postcondition blockedの責務を完了した結果だけを返す。
 * @effect N/A: blockedは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: blockedは独自の失敗分岐を所有しない。
 * @invariant blockedは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: blockedはProcess内の同一Subsystemで完結する。
 * @security N/A: blockedはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: blockedは共有非同期状態を持たない同期処理である。
 */
function blocked(reason: string, extra: RuntimeRecord = Object.freeze({})) {
  return Object.freeze({
    contract: RECOVERY_MATRIX_CONTRACT,
    contractRevision: RECOVERY_MATRIX_CONTRACT_REVISION,
    status: "blocked" as const,
    reason,
    cleanupConfirmed: false,
    manualRecoveryRequired: false,
    rawProviderOutputReported: false,
    hostPathReported: false,
    credentialReported: false,
    ...extra,
  });
}

/**
 * recovery Completedを決定する。
 *
 * @responsibility recovery Completedの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000008
 * @input result: RuntimeRecord | null
 * @returns recoveryCompletedの計算結果を返す。
 * @precondition 「result: RuntimeRecord | null」がrecoveryCompletedの入力契約を満たす。
 * @postcondition recoveryCompletedの責務を完了した結果だけを返す。
 * @effect N/A: recoveryCompletedは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: recoveryCompletedは独自の失敗分岐を所有しない。
 * @invariant recoveryCompletedは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: recoveryCompletedはProcess内の同一Subsystemで完結する。
 * @security N/A: recoveryCompletedはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: recoveryCompletedは共有非同期状態を持たない同期処理である。
 */
function recoveryCompleted(result: RuntimeRecord | null) {
  return (
    result?.status === "recovered" &&
    result.hostCleanupCompleted === true &&
    result.recoveryId === null
  );
}

/**
 * 回復 Matrix Child Environmentを構築する。
 *
 * @responsibility 回復 Matrix Child Environmentの構築入力、生成結果、不正入力の拒否境界を所有する。
 * @trace ARCH-000008
 * @input OSの種別と、Hostの所在・種類を読取る操作。既定は実Hostの読取り。
 * @returns NodeJS.ProcessEnv | nullを返す。
 * @precondition 所在を観測できない場合に代替の所在を使わない。
 * @postcondition createRecoveryMatrixChildEnvironmentの責務を完了した結果だけを返す。
 * @effect 既存オンメモリ設定とNode.jsのユーザー所在・Directory実体を読む。Native・Process起動・書込みは行わない。
 * @failure createRecoveryMatrixChildEnvironmentは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant createRecoveryMatrixChildEnvironmentは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security 固定Node子だけの環境を明示し、親PATH・Proxy・任意Node設定を搬送しない。coverageとWindowsのHost情報補完を空文字で抑止する。
 * @concurrency N/A: createRecoveryMatrixChildEnvironmentは共有非同期状態を持たない同期処理である。
 */
export function createRecoveryMatrixChildEnvironment(
  platform: NodeJS.Platform = process.platform,
  observe: Readonly<{
    windowsDirectory: () => string | undefined;
    homeDirectory: () => string;
    realpath: (directory: string) => string;
    kind: (
      directory: string,
    ) => Pick<fs.Stats, "isDirectory" | "isSymbolicLink">;
  }> = {
    windowsDirectory: () => requireTestIsolationSettings().windowsDirectory,
    homeDirectory: () => os.userInfo().homedir,
    realpath: (directory) => fs.realpathSync.native(directory),
    kind: (directory) => fs.lstatSync(directory),
  },
): NodeJS.ProcessEnv | null {
  if (platform !== "win32") return null;
  try {
    const windowsDirectory = observe.windowsDirectory();
    const profile = observe.realpath(observe.homeDirectory());
    const temporary = observe.realpath(
      path.win32.join(profile, "AppData", "Local", "Temp"),
    );
    const metadata = observe.kind(temporary);
    if (
      !metadata.isDirectory() ||
      metadata.isSymbolicLink() ||
      path.win32.parse(temporary).root === temporary
    )
      return null;
    return {
      SystemRoot: windowsDirectory,
      WINDIR: windowsDirectory,
      NODE_V8_COVERAGE: "",
      // Windowsの子Processに補完されるHost情報を、親の値で埋め戻させない。
      HOMEDRIVE: "",
      HOMEPATH: "",
      LOGONSERVER: "",
      PATH: "",
      SYSTEMDRIVE: "",
      USERDOMAIN: "",
      USERNAME: "",
      USERPROFILE: "",
      TEMP: temporary,
      TMP: temporary,
    };
  } catch {
    return null;
  }
}

/**
 * For Child Readyを完了まで待機する。
 *
 * @responsibility For Child Readyの待機条件、完了観測、Timeout境界を所有する。
 * @trace ARCH-000008
 * @input child: 元の子プロセス、timeoutMs: 準備応答を待つ期限。
 * @returns Promise<RuntimeRecord>を返す。
 * @precondition 「child: ChildProcess」がwaitForChildReadyの入力契約を満たす。
 * @postcondition waitForChildReadyの責務を完了した結果だけを返す。
 * @effect N/A: waitForChildReadyは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure waitForChildReadyは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant waitForChildReadyは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: waitForChildReadyはProcess内の同一Subsystemで完結する。
 * @security N/A: waitForChildReadyはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency waitForChildReadyは非同期完了と失敗を一つの呼出しLifecycleへ収束させる。
 */
function waitForChildReady(
  child: ChildProcess,
  timeoutMs: number,
): Promise<RuntimeRecord> {
  return new Promise((resolve, reject) => {
    let output = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("signed_recovery_matrix_parent_child_timeout"));
    }, timeoutMs);
    child.stdout?.setEncoding("utf8");
    const onData = (chunk: string) => {
      if (settled) return;
      output += chunk;
      const newline = output.indexOf("\n");
      if (newline < 0) return;
      settled = true;
      cleanup();
      try {
        resolve(JSON.parse(output.slice(0, newline)) as RuntimeRecord);
      } catch {
        reject(new Error("signed_recovery_matrix_parent_child_output_invalid"));
      }
    };
    const onError = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };
    const onExit = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("signed_recovery_matrix_parent_child_exited_early"));
    };
    const cleanup = () => {
      clearTimeout(timer);
      child.stdout?.removeListener("data", onData);
      child.removeListener("error", onError);
      child.removeListener("exit", onExit);
      child.removeListener("close", onExit);
    };
    child.stdout?.on("data", onData);
    child.once("error", onError);
    child.once("exit", onExit);
    child.once("close", onExit);
  });
}

/**
 * spawn直後から監視した元子のcloseを、既存10秒枠で確認する。
 * @responsibility close観測と待機Timeoutを区別し、待機timerを必ず解除する。
 * @trace ARCH-000008
 * @input closed: 元子のcloseだけで完了するPromise、timeoutMs: 終了確認を待つ期限。
 * @returns close確認はtrue、時間切れはfalse。
 * @invariant exitCode・停止要求受理をclose確認へ読み替えない。
 * @effect Process操作なし。観測待機だけ。
 */
function waitForChildClose(
  closed: Promise<void>,
  timeoutMs: number,
): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  return Promise.race([
    closed.then(() => true),
    new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/**
 * 失敗した元子だけを停止し、一次失敗・取得済みIDと終了確認を分離する。
 * @trace ARCH-000008
 * @effect 未要求時の停止要求一回と、既存10秒枠のclose待機。
 * @failure 停止拒否・例外・close不明は一次理由を上書きせず副次結果に残す。
 * @invariant exit・kill受理からcloseや資源回収成功を推定しない。Recoveryは発行しない。
 */
async function finishFailedChild(
  child: ChildProcess,
  closed: Promise<void>,
  closeTimeoutMs: number,
  error: unknown,
  recoveryId: string | null,
  stopRequested = false,
  terminationObserved?: boolean,
): Promise<RecoveryMatrixFailure> {
  const failure =
    error instanceof RecoveryMatrixFailure
      ? error
      : new RecoveryMatrixFailure(
          error instanceof Error && /^[a-z0-9_]+$/u.test(error.message)
            ? error.message
            : "signed_recovery_matrix_failed_closed",
          recoveryId,
        );
  failure.manualRecoveryRequired = true;
  if (stopRequested && failure.message.endsWith("_kill_failed"))
    failure.childProcessStopFailure = "stop_request_failed";
  if (
    terminationObserved !== true &&
    !stopRequested &&
    child.exitCode === null &&
    child.signalCode === null
  ) {
    try {
      if (!child.kill("SIGKILL"))
        failure.childProcessStopFailure = "stop_request_failed";
    } catch {
      failure.childProcessStopFailure = "stop_request_failed";
    }
  }
  failure.childProcessTerminationObserved =
    terminationObserved ?? (await waitForChildClose(closed, closeTimeoutMs));
  if (!failure.childProcessTerminationObserved)
    failure.childProcessStopFailure ??= "close_unconfirmed";
  return failure;
}

/**
 * 固定回復検証の子起動・終了監視と、回復要求の手渡しに使う操作。
 * @trace ARCH-000008
 * @boundary 手動検証とその結合試験のみ。通常のTaskやCLI入力では上書きしない。
 */
type RecoveryMatrixChildOperations = Readonly<{
  readEnvironment: () => NodeJS.ProcessEnv | null;
  startChild: (
    executable: string,
    args: readonly string[],
    options: SpawnOptions,
  ) => ChildProcess;
  recover: (
    recoveryId: string,
    signal: AbortSignal,
  ) => Promise<RuntimeRecord | null>;
  readyTimeoutMs: number;
  closeTimeoutMs: number;
}>;

/** 現在のリポジトリの所在を確認し、同じ回復参照だけで再入場する。 @trace ARCH-000008 */
export async function recoverMatrixTarget(
  recoveryId: string,
  signal: AbortSignal,
) {
  const location = getTestRepositoryFromWorkingDirectory(process.cwd());
  if (
    location.status !== "completed" ||
    !resolveTestRepositoryRoot(location.capability)
  )
    throw new RecoveryMatrixFailure(
      "repository_identity_unavailable",
      recoveryId,
    );
  return recoverExecution(
    { recoveryId },
    { environment: testEnvironmentOf(location.capability) },
    signal,
  );
}

const recoveryMatrixChildOperations: RecoveryMatrixChildOperations =
  Object.freeze({
    readEnvironment: () => createRecoveryMatrixChildEnvironment(),
    startChild: spawn,
    recover: recoverMatrixTarget,
    readyTimeoutMs: CHILD_READY_TIMEOUT_MS,
    closeTimeoutMs: CHILD_EXIT_TIMEOUT_MS,
  });

/**
 * Parent Loss Then Recoverを検証する。
 *
 * @responsibility Parent Loss Then Recoverの検証根拠、成立条件、観測不能時の拒否境界を所有する。
 * @trace ARCH-000008
 * @input operations: 子の生成・回復要求・待機期限の接続。既定は実際の手動検証。
 * @returns verifyParentLossThenRecoverの計算結果を返す。
 * @precondition 選択した試験リポジトリと固定の子モードを使う。
 * @postcondition verifyParentLossThenRecoverの責務を完了した結果だけを返す。
 * @effect verifyParentLossThenRecoverは外部ProcessまたはRuntime境界の操作を呼び出す。
 * @failure verifyParentLossThenRecoverは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant verifyParentLossThenRecoverは宣言した境界以外へEffectを拡張しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: verifyParentLossThenRecoverはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency verifyParentLossThenRecoverは非同期完了と失敗を一つの呼出しLifecycleへ収束させる。
 */
export async function verifyParentLossThenRecover(
  operations: RecoveryMatrixChildOperations = recoveryMatrixChildOperations,
) {
  const childEnvironment = operations.readEnvironment();
  if (!childEnvironment)
    throw new Error("signed_recovery_matrix_child_environment_unavailable");
  const child = operations.startChild(
    process.execPath,
    [fileURLToPath(import.meta.url), INTERNAL_CHILD_ARGUMENT],
    {
      cwd: process.cwd(),
      env: childEnvironment,
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let recoveryId: string | null = null;
  let stopRequested = false;
  let terminationObserved: boolean | undefined;
  let resolveClose = () => {};
  let childClosed = false;
  const parentClosed = new Promise<void>((resolve) => {
    resolveClose = resolve;
  });
  const onClose = () => {
    childClosed = true;
    resolveClose();
  };
  const onError = () => {};
  child.once("close", onClose);
  child.on("error", onError);
  try {
    const ready = await waitForChildReady(child, operations.readyTimeoutMs);
    if (
      ready.contract !== CHILD_READY_CONTRACT ||
      ready.status !== "ready" ||
      typeof ready.recoveryId !== "string" ||
      ready.manualRecoveryRequired !== true
    )
      throw new RecoveryMatrixFailure(
        "signed_recovery_matrix_parent_child_contract_invalid",
      );
    recoveryId = ready.recoveryId;
    if (!child.pid)
      throw new RecoveryMatrixFailure(
        "signed_recovery_matrix_parent_child_pid_missing",
        recoveryId,
      );
    stopRequested = true;
    let stopAccepted = false;
    try {
      stopAccepted = child.kill("SIGKILL");
    } catch {
      throw new RecoveryMatrixFailure(
        "signed_recovery_matrix_parent_child_kill_failed",
        recoveryId,
      );
    }
    if (!stopAccepted)
      throw new RecoveryMatrixFailure(
        "signed_recovery_matrix_parent_child_kill_failed",
        recoveryId,
      );
    terminationObserved = await waitForChildClose(
      parentClosed,
      operations.closeTimeoutMs,
    );
    if (!terminationObserved || child.signalCode !== "SIGKILL")
      throw new RecoveryMatrixFailure(
        "signed_recovery_matrix_parent_child_exit_unconfirmed",
        recoveryId,
      );
    const recovered = await operations.recover(
      recoveryId,
      new AbortController().signal,
    );
    if (!recoveryCompleted(recovered))
      throw new RecoveryMatrixFailure(
        "signed_recovery_matrix_parent_loss_recovery_failed",
        recoveryId,
      );
    recoveryId = null;
    return Object.freeze({
      scenario: "parent_process_loss_then_fresh_recovery",
      childProcessTerminationObserved: true,
      exactRecoveryIdReturned: true,
      freshRecoveryCompleted: true,
      manualRecoveryRequiredAfterRecovery: false,
    });
  } catch (error) {
    throw await finishFailedChild(
      child,
      parentClosed,
      operations.closeTimeoutMs,
      error,
      recoveryId,
      stopRequested,
      childClosed ? true : terminationObserved,
    );
  } finally {
    child.removeListener("close", onClose);
    child.removeListener("error", onError);
  }
}

/**
 * 清掃 Unknown Then Recoverを検証する。
 *
 * @responsibility 清掃 Unknown Then Recoverの検証根拠、成立条件、観測不能時の拒否境界を所有する。
 * @trace ARCH-000008
 * @input operations: 子の生成・回復要求・待機期限の接続。既定は実際の手動検証。
 * @returns verifyCleanupUnknownThenRecoverの計算結果を返す。
 * @precondition 選択した試験リポジトリと固定の子モードを使う。
 * @postcondition verifyCleanupUnknownThenRecoverの責務を完了した結果だけを返す。
 * @effect verifyCleanupUnknownThenRecoverは外部ProcessまたはRuntime境界の操作を呼び出す。
 * @failure verifyCleanupUnknownThenRecoverは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant verifyCleanupUnknownThenRecoverは宣言した境界以外へEffectを拡張しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: verifyCleanupUnknownThenRecoverはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency verifyCleanupUnknownThenRecoverは非同期完了と失敗を一つの呼出しLifecycleへ収束させる。
 */
export async function verifyCleanupUnknownThenRecover(
  operations: RecoveryMatrixChildOperations = recoveryMatrixChildOperations,
) {
  const childEnvironment = operations.readEnvironment();
  if (!childEnvironment)
    throw new RecoveryMatrixFailure(
      "signed_recovery_matrix_child_environment_unavailable",
    );
  const child = operations.startChild(
    process.execPath,
    [fileURLToPath(import.meta.url), INTERNAL_CLEANUP_UNKNOWN_CHILD_ARGUMENT],
    {
      cwd: process.cwd(),
      env: childEnvironment,
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let recoveryId: string | null = null;
  let resolveClose = () => {};
  let childClosed = false;
  const parentClosed = new Promise<void>((resolve) => {
    resolveClose = resolve;
  });
  const onClose = () => {
    childClosed = true;
    resolveClose();
  };
  const onError = () => {};
  child.once("close", onClose);
  child.on("error", onError);
  try {
    const ready = await waitForChildReady(child, operations.readyTimeoutMs);
    if (
      ready.contract !== CHILD_READY_CONTRACT ||
      ready.status !== "ready" ||
      typeof ready.recoveryId !== "string" ||
      ready.manualRecoveryRequired !== true
    )
      throw new RecoveryMatrixFailure(
        "signed_recovery_matrix_cleanup_child_contract_invalid",
      );
    recoveryId = ready.recoveryId;
    if (!(await waitForChildClose(parentClosed, operations.closeTimeoutMs)))
      throw new RecoveryMatrixFailure(
        "signed_recovery_matrix_cleanup_child_exit_unconfirmed",
        recoveryId,
      );
    const recovered = await operations.recover(
      recoveryId,
      new AbortController().signal,
    );
    if (!recoveryCompleted(recovered))
      throw new RecoveryMatrixFailure(
        "signed_recovery_matrix_cleanup_unknown_recovery_failed",
        recoveryId,
      );
    recoveryId = null;
    return Object.freeze({
      scenario: "cleanup_observation_unknown_then_recover",
      initialStatus: "blocked",
      initialReason: "cleanup_observation_intentionally_withheld",
      initialManualRecoveryRequired: true,
      exactRecoveryIdReturned: true,
      freshRecoveryCompleted: true,
      residualOperationDirectory: false,
    });
  } catch (error) {
    throw await finishFailedChild(
      child,
      parentClosed,
      operations.closeTimeoutMs,
      error,
      recoveryId,
      false,
      childClosed ? true : undefined,
    );
  } finally {
    child.removeListener("close", onClose);
    child.removeListener("error", onError);
  }
}

/** 回復検証の子が観測用に作る試験資源。 @trace ARCH-000008 */
type RecoveryMatrixResidue = Readonly<{
  status: "ready" | "blocked";
  reason: string;
  recoveryId: string | null;
  operationRoot: string;
  manualRecoveryRequired: boolean;
}>;

/** 同じリポジトリから検証用のHostを開き、回復対象を一件作る。 @trace ARCH-000008 */
export function createRecoveryMatrixResidue(): RecoveryMatrixResidue {
  const location = getTestRepositoryFromWorkingDirectory(process.cwd());
  if (
    location.status !== "completed" ||
    !resolveTestRepositoryRoot(location.capability)
  )
    throw Error("repository_identity_unavailable");
  const owned = createDoctorIsolationOperation(
    testEnvironmentOf(location.capability),
  );
  const residue = createSimulatedProviderRecoverableResidue(owned);
  return {
    status: residue.status,
    reason: residue.reason,
    recoveryId: residue.recoveryId,
    operationRoot: owned.root,
    manualRecoveryRequired: residue.manualRecoveryRequired,
  };
}

const recoveryMatrixResidueOperations = Object.freeze({
  readNodeVersion: () => process.versions.node,
  createResidue: createRecoveryMatrixResidue,
  write: (line: string) => process.stdout.write(line),
  setExitCode: (code: number) => {
    process.exitCode = code;
  },
  waitForStop: () => {
    setInterval(() => undefined, 1_000);
    return new Promise<never>(() => undefined);
  },
});

/**
 * 既存の回復対象を残し、必要なモードだけ親の停止要求を待つ。
 *
 * @responsibility Internal Residue Childの実行条件、Effect範囲、終了結果の境界を所有する。
 * @trace ARCH-000008
 * @input shouldWaitForTermination: 準備応答後に元の子を停止するモードか、operations: 検証用資源作成・結果出力・終了待機。
 * @returns 出力を発行して終わるか、停止要求を待つ。
 * @precondition 対応するNodeと試験用リポジトリ。公開CLIからは固定の二モードだけ。
 * @postcondition 未対応Nodeは資源を作らず、資源準備の失敗は停止待機へ進まない。
 * @effect 対応Nodeだけで検証用資源を作り、既存の子応答を出力する。
 * @failure Node拒否と資源準備の失敗は終了値2にする。
 * @invariant 同じ回復参照と手動回復の要否を子応答へ渡す。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security 通常Taskの入力からは呼ばれず、検証資源以外を操作しない。
 * @concurrency 準備応答の後だけ、親が元の子を停止するモードで待機する。
 */
export async function runRecoveryMatrixResidueChild(
  shouldWaitForTermination: boolean,
  operations: Readonly<{
    readNodeVersion: () => string;
    createResidue: () => RecoveryMatrixResidue;
    write: (line: string) => void;
    setExitCode: (code: number) => void;
    waitForStop: () => Promise<never>;
  }> = recoveryMatrixResidueOperations,
) {
  if (!isSupportedNodeRuntime(operations.readNodeVersion())) {
    operations.write(
      `${JSON.stringify({ contract: CHILD_READY_CONTRACT, status: "blocked", reason: "signed_recovery_matrix_node_version_unsupported" })}\n`,
    );
    operations.setExitCode(2);
    return;
  }
  const residue = operations.createResidue();
  operations.write(
    `${JSON.stringify({
      contract: CHILD_READY_CONTRACT,
      status: residue.status,
      reason: residue.reason,
      recoveryId: residue.recoveryId,
      operationRoot: residue.operationRoot,
      manualRecoveryRequired: residue.manualRecoveryRequired,
    })}\n`,
  );
  if (residue.status !== "ready") {
    operations.setExitCode(2);
    return;
  }
  if (shouldWaitForTermination) await operations.waitForStop();
}

/** 固定Workerのシナリオから全体の報告に渡す確認値。 @trace ARCH-000008 */
type RecoveryMatrixScenarioReport = Readonly<{
  status: string;
  reason: string;
  cleanup: "confirmed" | "unconfirmed" | "not_required_or_confirmed";
  residualOperationDirectory: boolean;
}>;

/** 取消の失敗判定を保持し、次のシナリオを起動しないための報告。 @trace ARCH-000008 */
type RecoveryMatrixCancellationReport =
  | (RecoveryMatrixScenarioReport & Readonly<{ status: "verified" }>)
  | Readonly<{
      status: "blocked";
      reason: string;
      recoveryId: string | null;
      manualRecoveryRequired: boolean;
    }>;

/** 手動の回復検証を構成する固定の四工程。CLIには公開しない。 @trace ARCH-000008 */
type RecoveryMatrixPhases = Readonly<{
  readNodeVersion: () => string;
  verifyFailures: () => Promise<
    Readonly<{
      scenarios: readonly (RecoveryMatrixScenarioReport &
        Readonly<{ scenario: string }>)[];
    }>
  >;
  verifyCancellation: () => Promise<RecoveryMatrixCancellationReport>;
  verifyCleanup: () => Promise<RuntimeRecord>;
  verifyParentLoss: () => Promise<RuntimeRecord>;
}>;

const recoveryMatrixPhases: RecoveryMatrixPhases = Object.freeze({
  readNodeVersion: () => process.versions.node,
  verifyFailures: verifySimulatedProviderFailures,
  verifyCancellation: verifySimulatedProviderCancellation,
  verifyCleanup: verifyCleanupUnknownThenRecover,
  verifyParentLoss: verifyParentLossThenRecover,
});

/**
 * 固定Worker回復Matrixを実行する。
 *
 * @responsibility 固定Worker回復Matrixの実行条件、Effect範囲、終了結果の境界を所有する。
 * @trace ARCH-000008
 * @input phases: 検証する固定シナリオの接続。通常のCLI引数をシナリオとして受け付けない。
 * @returns 固定シナリオの結果。回収不明では元の回復参照を保持する。
 * @precondition 対応するNodeと、手順書で許可した試験環境を使う。
 * @postcondition 各シナリオの終了と回収が確認できた場合だけ完了を返す。
 * @effect 固定ワーカーの子プロセス・隔離資源を起動し、所有する試験資源だけを回収する。
 * @failure 開始不成立・停止未確認・回収不明を成功へ置き換えない。
 * @invariant 試験用の固定入力だけを使用する。通常Taskの実行契約は変えない。
 * @boundary Node子プロセス、Docker隔離、分割保存の公開回復。
 * @security Provider資格・外部送信・APIキーへの切替を使わない。
 * @concurrency 子プロセスの終了を確認し、不明なら後続の回復を発行しない。
 */
export async function runRecoveryMatrixVerification(
  phases: RecoveryMatrixPhases = recoveryMatrixPhases,
) {
  if (!isSupportedNodeRuntime(phases.readNodeVersion()))
    return blocked("signed_recovery_matrix_node_version_unsupported");
  try {
    const failures = await phases.verifyFailures();
    const failureScenarios = failures.scenarios.map((scenario) => ({
      scenario: scenario.scenario,
      status: scenario.status,
      reason: scenario.reason,
      cleanup: scenario.cleanup,
      residualOperationDirectory: scenario.residualOperationDirectory,
    }));
    const cancellation = await phases.verifyCancellation();
    if (cancellation.status === "blocked")
      return blocked(cancellation.reason, {
        recoveryId: cancellation.recoveryId,
        manualRecoveryRequired: cancellation.manualRecoveryRequired,
      });
    const cleanupUnknown = await phases.verifyCleanup();
    const parentLoss = await phases.verifyParentLoss();
    return Object.freeze({
      contract: RECOVERY_MATRIX_CONTRACT,
      contractRevision: RECOVERY_MATRIX_CONTRACT_REVISION,
      status: "completed" as const,
      reason: "signed_recovery_matrix_verified",
      minimumNodeVersion: MINIMUM_COORDINATOR_NODE_VERSION,
      packageVerification: "not_required",
      signatureRequired: false,
      scenarios: Object.freeze([
        ...failureScenarios,
        Object.freeze({
          scenario: "cancel",
          status: cancellation.status,
          reason: cancellation.reason,
          cleanup: cancellation.cleanup,
          residualOperationDirectory: cancellation.residualOperationDirectory,
        }),
        cleanupUnknown,
        parentLoss,
      ]),
      fixedVerificationWorkerOnly: true,
      providerCredentialUsed: false,
      providerNetworkEffectIssued: false,
      apiKeyFallbackAllowed: false,
      paidApiFallbackAllowed: false,
      cleanupConfirmed: true,
      manualRecoveryRequired: false,
      rawProviderOutputReported: false,
      hostPathReported: false,
      credentialReported: false,
    });
  } catch (error) {
    if (error instanceof RecoveryMatrixFailure)
      return blocked(
        error.message,
        Object.freeze({
          cleanupConfirmed: false,
          manualRecoveryRequired: error.manualRecoveryRequired,
          recoveryId: error.recoveryId,
          childProcessTerminationObserved:
            error.childProcessTerminationObserved,
          childProcessStopFailure: error.childProcessStopFailure,
        }),
      );
    return blocked(
      error instanceof Error && /^[a-z0-9_]+$/u.test(error.message)
        ? error.message
        : "signed_recovery_matrix_failed_closed",
    );
  }
}

/**
 * 固定Worker回復Matrixの公開契約を記述する。
 *
 * @responsibility 固定Worker回復Matrixの公開field、非公開境界、互換性を所有する。
 * @trace ARCH-000008
 * @input N/A: 実行時引数を受け取らない。
 * @returns describeRecoveryMatrixContractの計算結果を返す。
 * @precondition 「N/A: 実行時引数を受け取らない。」がdescribeRecoveryMatrixContractの入力契約を満たす。
 * @postcondition describeRecoveryMatrixContractの責務を完了した結果だけを返す。
 * @effect なし。固定の説明だけを返し、子プロセスやDockerを操作しない。
 * @failure N/A: describeRecoveryMatrixContractは独自の失敗分岐を所有しない。
 * @invariant describeRecoveryMatrixContractは宣言した境界以外へEffectを拡張しない。
 * @boundary この関数は説明の組立てだけを行う。手動実行の境界とは別。
 * @security N/A: describeRecoveryMatrixContractはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: describeRecoveryMatrixContractは共有非同期状態を持たない同期処理である。
 */
export function describeRecoveryMatrixContract() {
  return Object.freeze({
    contract: RECOVERY_MATRIX_CONTRACT,
    contractRevision: RECOVERY_MATRIX_CONTRACT_REVISION,
    normalTaskSchemaChanged: false,
    signatureRequired: false,
    packageVerification: "not_required",
    publicScenarioArgumentsAllowed: false,
    fixedScenarios: Object.freeze([
      "nonzero_exit",
      "timeout",
      "output_limit",
      "invalid_output",
      "cancel",
      "parent_process_loss_then_fresh_recovery",
      "cleanup_observation_unknown_then_recover",
    ]),
    parentLoss: "real_child_process_termination_then_fresh_recovery",
    recoveryIdentity: "exact_persisted_recovery_id",
    providerCredentialAllowed: false,
    providerNetworkAllowed: false,
    apiKeyFallbackAllowed: false,
    paidApiFallbackAllowed: false,
  });
}

/**
 * verify-recovery-matrixのCommand処理を開始する。
 *
 * @responsibility verify-recovery-matrixの引数受付、終了Code、診断出力境界を所有する。
 * @trace ARCH-000008
 * @input N/A: 実行時引数を受け取らない。
 * @returns mainの計算結果を返す。
 * @precondition 「N/A: 実行時引数を受け取らない。」がmainの入力契約を満たす。
 * @postcondition mainの責務を完了した結果だけを返す。
 * @effect mainは外部ProcessまたはRuntime境界の操作を呼び出す。
 * @failure mainは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant mainは宣言した境界以外へEffectを拡張しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: mainはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency mainは非同期完了と失敗を一つの呼出しLifecycleへ収束させる。
 */
async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === INTERNAL_CHILD_ARGUMENT) {
    await runRecoveryMatrixResidueChild(true);
    return;
  }
  if (
    args.length === 1 &&
    args[0] === INTERNAL_CLEANUP_UNKNOWN_CHILD_ARGUMENT
  ) {
    await runRecoveryMatrixResidueChild(false);
    return;
  }
  if (args.length !== 0)
    throw new Error("signed_recovery_matrix_arguments_invalid");
  const outcome = await runRecordedVerification(
    "recovery",
    process.cwd(),
    runRecoveryMatrixVerification,
    () => blocked("signed_recovery_matrix_failed_closed"),
  );
  displayVerificationRecording(outcome);
  if (outcome.result !== null)
    process.stdout.write(`${JSON.stringify(outcome.result, null, 2)}\n`);
  process.exitCode = outcome.exitCode;
}

if (path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (error: unknown) {
    process.stdout.write(
      `${JSON.stringify(
        blocked(
          error instanceof Error && /^[a-z0-9_]+$/u.test(error.message)
            ? error.message
            : "signed_recovery_matrix_failed_closed",
        ),
        null,
        2,
      )}\n`,
    );
    process.exitCode = 2;
  }
}
