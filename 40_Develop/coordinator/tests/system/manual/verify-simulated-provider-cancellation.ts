/**
 * 固定Worker回復Matrixの取消シナリオを実行する。
 *
 * @responsibility verifySimulatedProviderCancellationを中心とする実装、型および境界を同じModuleで所有する。
 * @trace ARCH-000004
 */
import fs from "node:fs";
import {
  classifyDoctorOperationInitializationFailure,
  createDoctorIsolationOperation,
} from "../../../src/lifecycle/environment.ts";
import { canDiscloseWorkProbeRecovery } from "../../../src/lifecycle/host.ts";
import { runSimulatedProviderCancellationVerification } from "../../support/probe-verification.ts";
import {
  getTestRepositoryFromWorkingDirectory,
  resolveTestRepositoryRoot,
} from "../../support/git-repository.ts";
import { testEnvironmentOf } from "../../support/repository-environment.ts";

/** 開示できる元の回復参照と、手動回復の要否を別々に返す。 @trace ARCH-000004 */
function reportCancellationVerificationFailure(
  recoveryId: string | null,
  manualRecoveryRequired: boolean,
) {
  return Object.freeze({
    status: "blocked" as const,
    reason: "simulated_provider_cancellation_verification_failed",
    recoveryId,
    manualRecoveryRequired,
  });
}

/**
 * 模擬Providerの取消を検証する。
 *
 * @responsibility 模擬Providerの取消の検証根拠、成立条件、観測不能時の拒否境界を所有する。
 * @trace ARCH-000004
 * @input N/A: 実行時引数を受け取らない。
 * @returns 取消と清掃が確認できた結果、または元の回復参照を持つ停止結果。
 * @precondition 「N/A: 実行時引数を受け取らない。」がverifySimulatedProviderCancellationの入力契約を満たす。
 * @postcondition 取消や清掃を確認できなければ、下位が保持した元の回復参照を失わずに停止する。
 * @effect verifySimulatedProviderCancellationはFilesystemの読取りまたは書込みを実行する。
 * @failure verifySimulatedProviderCancellationは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant verifySimulatedProviderCancellationは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security 元の保存先を再確認できる場合だけ回復参照を公開する。参照は処置権限ではない。
 * @concurrency verifySimulatedProviderCancellationは非同期完了と失敗を一つの呼出しLifecycleへ収束させる。
 */
export async function verifySimulatedProviderCancellation() {
  const location = getTestRepositoryFromWorkingDirectory(process.cwd());
  if (location.status !== "completed")
    throw Error("repository_identity_unavailable");
  const repository = location.capability,
    root = resolveTestRepositoryRoot(repository);
  if (!root) throw Error("repository_identity_unavailable");
  const environment = testEnvironmentOf(repository);
  let owned: ReturnType<typeof createDoctorIsolationOperation>;
  try {
    owned = createDoctorIsolationOperation(environment);
  } catch (error) {
    const failure = classifyDoctorOperationInitializationFailure(error);
    if (!failure) throw error;
    // 初期化の失敗は、診断Ownerが保存先の確認結果を反映した後で返す。
    return reportCancellationVerificationFailure(
      failure.hostRecoveryId,
      failure.manualRecoveryRequired,
    );
  }
  const result = await runSimulatedProviderCancellationVerification(owned);
  if (
    result.status !== "verified" ||
    result.reason !== "simulated_provider_cancellation_verified" ||
    result.cancellationRequested !== true ||
    result.cancellationSignalRequested !== "SIGTERM" ||
    result.readyObserved !== true ||
    result.cancellationAcknowledged !== true ||
    result.processTerminationObserved !== true ||
    result.attachProcessTerminationObserved !== true ||
    result.attachProcessTerminationRequestCount !== 0 ||
    result.containerAbsenceVerified !== true ||
    result.hostCleanupVerified !== true ||
    result.cleanup !== "confirmed" ||
    result.retainOperationDirectories !== false ||
    result.recoveryId !== null ||
    result.manualRecoveryRequired !== false ||
    result.diagnosticDockerContainerEffectIssued !== true ||
    result.diagnosticFilesystemEffectIssued !== true ||
    result.providerNetworkEffectIssued !== false ||
    result.runtimeAuthorityIssued !== false ||
    result.operationCapabilityIssued !== false ||
    result.realProviderReadiness !== false ||
    fs.existsSync(owned.root)
  )
    return reportCancellationVerificationFailure(
      result.recoveryId !== null && canDiscloseWorkProbeRecovery(owned)
        ? result.recoveryId
        : null,
      result.manualRecoveryRequired,
    );
  return Object.freeze({
    contract: "crdd-coordinator/simulated-provider-cancellation-verification",
    contractRevision: 1,
    status: result.status,
    reason: result.reason,
    cancellationSignalRequested: result.cancellationSignalRequested,
    readyObserved: result.readyObserved,
    cancellationAcknowledged: result.cancellationAcknowledged,
    processTerminationObserved: result.processTerminationObserved,
    attachProcessTerminationObserved: result.attachProcessTerminationObserved,
    attachProcessTerminationRequestCount:
      result.attachProcessTerminationRequestCount,
    containerAbsenceVerified: result.containerAbsenceVerified,
    hostCleanupVerified: result.hostCleanupVerified,
    cleanup: result.cleanup,
    graceElapsedMs: result.graceElapsedMs,
    stdoutBytes: result.stdoutBytes,
    stderrBytes: result.stderrBytes,
    exitCode: result.exitCode,
    diagnosticDockerContainerEffectIssued:
      result.diagnosticDockerContainerEffectIssued,
    diagnosticFilesystemEffectIssued: result.diagnosticFilesystemEffectIssued,
    providerNetworkEffectIssued: result.providerNetworkEffectIssued,
    runtimeAuthorityIssued: result.runtimeAuthorityIssued,
    operationCapabilityIssued: result.operationCapabilityIssued,
    realProviderReadiness: result.realProviderReadiness,
    residualOperationDirectory: false,
  });
}
