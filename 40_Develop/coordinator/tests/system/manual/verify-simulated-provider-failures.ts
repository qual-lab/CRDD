/**
 * 固定Worker回復Matrixの四つの技術失敗シナリオを実行する。
 *
 * @responsibility verifySimulatedProviderFailuresを中心とする実装、型および境界を同じModuleで所有する。
 * @trace ARCH-000004
 */
import fs from "node:fs";
import { createIsolationProbe } from "../../../../executor/src/lifecycle/probe.ts";
import {
  createDoctorIsolationOperation,
  runDockerIsolationProbe,
} from "../../../src/lifecycle/environment.ts";
import {
  getTestRepositoryFromWorkingDirectory,
  resolveTestRepositoryRoot,
} from "../../support/git-repository.ts";
import {
  requireTestIsolationSettings,
  testEnvironmentOf,
} from "../../support/repository-environment.ts";

/**
 * 開発用の固定故障シナリオと、Coordinatorが公開する期待理由。
 * @trace ARCH-000004
 * @invariant Matrixは任意の故障条件を受けず、既存の実行順序と診断理由を保つ。
 */
export const SIMULATED_PROVIDER_FAILURE_SCENARIOS = Object.freeze([
  Object.freeze(["timeout", "executor_probe_deadline_exceeded"] as const),
  Object.freeze([
    "output_limit",
    "executor_probe_output_limit_exceeded",
  ] as const),
  Object.freeze([
    "invalid_output",
    "docker_isolation_probe_invalid_output",
  ] as const),
  Object.freeze([
    "nonzero_exit",
    "executor_probe_execution_envelope_invalid",
  ] as const),
]);

/**
 * 模擬Providerの技術失敗を検証する。
 *
 * @responsibility 模擬Providerの技術失敗の検証根拠、成立条件、観測不能時の拒否境界を所有する。
 * @trace ARCH-000004
 * @input N/A: 実行時引数を受け取らない。
 * @returns verifySimulatedProviderFailuresの計算結果を返す。
 * @precondition 「N/A: 実行時引数を受け取らない。」がverifySimulatedProviderFailuresの入力契約を満たす。
 * @postcondition verifySimulatedProviderFailuresの責務を完了した結果だけを返す。
 * @effect verifySimulatedProviderFailuresはFilesystemの読取りまたは書込みを実行する。
 * @failure verifySimulatedProviderFailuresは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant verifySimulatedProviderFailuresは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security N/A: verifySimulatedProviderFailuresはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: verifySimulatedProviderFailuresは共有非同期状態を持たない同期処理である。
 */
export async function verifySimulatedProviderFailures() {
  const location = getTestRepositoryFromWorkingDirectory(process.cwd());
  if (location.status !== "completed")
    throw Error("repository_identity_unavailable");
  const repository = location.capability,
    root = resolveTestRepositoryRoot(repository);
  if (!root) throw Error("repository_identity_unavailable");
  const results = [];
  for (const [
    scenario,
    expectedReason,
  ] of SIMULATED_PROVIDER_FAILURE_SCENARIOS) {
    const owned = createDoctorIsolationOperation(testEnvironmentOf(repository));
    const result = await runDockerIsolationProbe(
      owned,
      undefined,
      (request, options) => createIsolationProbe(request, options, scenario),
      requireTestIsolationSettings(),
    );
    const isRootRemoved = !fs.existsSync(owned.root);
    const isPassed =
      result.status === "blocked" &&
      result.reason === expectedReason &&
      result.hostCleanupCompleted === true &&
      result.retainOperationDirectories === false &&
      result.recoveryId === null &&
      result.manualRecoveryRequired === false &&
      result.cleanup === "confirmed" &&
      result.fakeProviderLifecycle.status === "blocked" &&
      result.fakeProviderLifecycle.diagnosticDockerContainerEffectIssued ===
        true &&
      result.fakeProviderLifecycle.diagnosticFilesystemEffectIssued === true &&
      result.fakeProviderLifecycle.providerNetworkEffectIssued === false &&
      result.fakeProviderLifecycle.runtimeAuthorityIssued === false &&
      result.fakeProviderLifecycle.operationCapabilityIssued === false &&
      result.fakeProviderLifecycle.realProviderReadiness === false &&
      isRootRemoved;
    if (!isPassed)
      throw new Error(
        `simulated provider failure scenario failed: ${scenario}`,
      );
    results.push(
      Object.freeze({
        scenario,
        status: result.status,
        reason: result.reason,
        cleanup: result.cleanup,
        containerEffectIssued:
          result.fakeProviderLifecycle.diagnosticDockerContainerEffectIssued,
        filesystemEffectIssued:
          result.fakeProviderLifecycle.diagnosticFilesystemEffectIssued,
        providerNetworkEffectIssued:
          result.fakeProviderLifecycle.providerNetworkEffectIssued,
        runtimeAuthorityIssued:
          result.fakeProviderLifecycle.runtimeAuthorityIssued,
        operationCapabilityIssued:
          result.fakeProviderLifecycle.operationCapabilityIssued,
        realProviderReadiness:
          result.fakeProviderLifecycle.realProviderReadiness,
        residualOperationDirectory: !isRootRemoved,
      }),
    );
  }
  return Object.freeze({
    contract: "crdd-coordinator/simulated-provider-failure-verification",
    contractRevision: 1,
    status: "verified",
    scenarios: Object.freeze(results),
  });
}
