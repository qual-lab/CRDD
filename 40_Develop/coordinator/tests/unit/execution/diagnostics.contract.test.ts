/**
 * 単発診断の実行結果とreadinessの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:unit:doctorが所有する検証責務を実行する。
 * @trace PRL-UT-014
 * @level UT
 * @scope doctor
 * @boundary PRL-UT-014=N/A: Coordinator Application Portは外部実行境界を持たない。
 */
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import * as timers from "node:timers/promises";
import type { OperationResources } from "@qual-lab/crdd-execution-model";
import type {
  CompletionResult,
  Executor,
  ExecutorRequest,
  IsolationProbeOptions,
} from "@qual-lab/crdd-executor";
import {
  CHECK_STATUS,
  type DiagnosticCheck,
  discoverCommand,
  evaluateReadiness,
  REQUIRED_CHECK_IDS,
  runDoctor,
} from "../../../src/lifecycle/environment.ts";
import type { RepositoryEnvironment } from "../../../src/lifecycle/types.ts";
import { createObservedTestRepositoryEnvironment } from "../../support/repository-environment.ts";
import { createResourceBookFixture } from "../../support/resource-operation.ts";

/**
 * 全必須checkがconfirmedの場合だけpure集約はReadyを返すを検証する。
 *
 * @responsibility 全必須checkがconfirmedの場合だけpure集約はReadyを返すの合否判定を所有する。
 * @trace PRL-UT-014
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 全必須checkがconfirmedの場合だけpure集約はReadyを返すの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-014=Direct Boundary: coordinator Test Source→対象契約
 */
test("全必須checkがconfirmedの場合だけpure集約はReadyを返す", () => {
  const checks: DiagnosticCheck[] = REQUIRED_CHECK_IDS.map((id) => ({
    id,
    status: "confirmed",
    reason: null,
    followUp: null,
  }));
  assert.deepEqual(evaluateReadiness(checks), {
    status: "ready",
    blockers: [],
  });
});

/**
 * 欠落、重複、未知および不正なcheckをfail closedにするを検証する。
 *
 * @responsibility 欠落、重複、未知および不正なcheckをfail closedにするの合否判定を所有する。
 * @trace PRL-UT-014
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 欠落、重複、未知および不正なcheckをfail closedにするの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-014=Direct Boundary: coordinator Test Source→対象契約
 */
test("欠落、重複、未知および不正なcheckをfail closedにする", () => {
  const baseItems: DiagnosticCheck[] = REQUIRED_CHECK_IDS.map((id) => ({
    id,
    status: "confirmed",
    reason: null,
    followUp: null,
  }));
  assert.equal(evaluateReadiness(baseItems.slice(1)).status, "blocked");
  assert.equal(
    evaluateReadiness([...baseItems, baseItems[0]]).status,
    "blocked",
  );
  assert.equal(
    evaluateReadiness([
      ...baseItems,
      { id: "unknown", status: "confirmed", reason: null },
    ]).status,
    "blocked",
  );
  assert.deepEqual(CHECK_STATUS, [
    "confirmed",
    "blocked",
    "not_implemented",
    "unknown",
  ]);
});

/**
 * passive discoveryは候補名を実行せず絶対Pathを公開しないを検証する。
 *
 * @responsibility passive discoveryは候補名を実行せず絶対Pathを公開しないの合否判定を所有する。
 * @trace PRL-UT-014
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus passive discoveryは候補名を実行せず絶対Pathを公開しないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-014=Direct Boundary: coordinator Test Source→対象契約
 */
test("passive discoveryは候補名を実行せず絶対Pathを公開しない", () => {
  const result = discoverCommand("definitely-not-a-provider-command");
  assert.equal(result.located, false);
  assert.equal(result.candidateCount, 0);
  assert.deepEqual(result.formats, []);
});

/**
 * doctor optionsは余分field、accessorおよびProxyを処置前に拒否するを検証する。
 *
 * @responsibility doctor optionsは余分field、accessorおよびProxyを処置前に拒否するの合否判定を所有する。
 * @trace PRL-UT-014
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus doctor optionsは余分field、accessorおよびProxyを処置前に拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-014=Direct Boundary: coordinator Test Source→対象契約
 */
test("doctor optionsは余分field、accessorおよびProxyを処置前に拒否する", async () => {
  // 入力の検査は環境を読む前に終わる。発行されていない環境で読まないことも確かめる。
  const unusedEnvironment = {} as RepositoryEnvironment;
  await assert.rejects(
    () =>
      runDoctor(
        {
          activeIsolation: false,
          cwd: process.cwd(),
          runtimeRootRequest: null,
        },
        unusedEnvironment,
      ),
    /doctor_options_invalid/u,
  );
  const accessor = Object.create(null);
  Object.defineProperty(accessor, "cwd", {
    enumerable: true,
    get() {
      throw new Error("must_not_read");
    },
  });
  await assert.rejects(
    () => runDoctor(accessor, unusedEnvironment),
    /doctor_options_invalid/u,
  );
  await assert.rejects(
    () => runDoctor(new Proxy({}, { ownKeys: () => [] }), unusedEnvironment),
    /doctor_options_invalid/u,
  );
});

/**
 * 現行Doctorで、受動診断・明示隔離・確定不能の境界を分ける。
 * @responsibility 同じ環境と取消を使い、元Probeの結果に従ってHostを回収または保全することを確かめる。
 * @trace PRL-UT-014
 * @boundary 本番の診断・Probe搬送・資源記録の計算。Host操作とExecutorだけを有限代役にする。
 */
test("Doctorは明示隔離だけ元Hostで試し、元の回収観測を返す", async (t) => {
  const host = await import("../../../src/lifecycle/host.ts");
  const model = await import("@qual-lab/crdd-execution-model");
  const executor = await import("@qual-lab/crdd-executor");
  const root = process.cwd();
  const directories = { tmp: path.join(root, "synthetic-doctor", "tmp") };
  const mounts = { tmp: directories.tmp };
  const owned = Object.freeze({
    root: path.join(root, "synthetic-doctor"),
    directories,
  });
  const recoveryId = "host-operation.OP-123456";
  const id = "1".repeat(64);
  let resources: OperationResources | null = null;
  let scenario: string;
  let bindings = 0;
  let failure: Error;
  let signal: AbortSignal;
  let pendingProbe: { release?: () => void } = {};
  const calls: string[] = [];
  const environment = createObservedTestRepositoryEnvironment(root, {
    isolationSettings: {
      ...(process.platform === "win32" && { windowsDirectory: "C:\\Windows" }),
      userHomeDirectory: path.resolve("synthetic-doctor-home"),
    },
    observeRoot: () => root,
    readSnapshot: () => {
      calls.push("snapshot");
      if (scenario === "observation_failure") throw failure;
      return null;
    },
  });
  const repository = { revalidate: () => true };
  const storage = Object.freeze({ root: { directory: root } });
  const hostMock = t.mock.module(
    import.meta.resolve("../../../src/lifecycle/host.ts"),
    {
      namedExports: {
        ...host,
        credentialEnvironmentNamesPresent: () => [],
        borrowCoordinatorRecoveryRepository(
          actual: unknown,
          directory: unknown,
        ) {
          assert.equal(actual, environment);
          assert.equal(directory, root);
          return repository;
        },
        recoveryStorageInput(actual: unknown) {
          assert.equal(actual, repository);
          return storage;
        },
        bindRepositoryExecutionDataDirectory(actual: string) {
          assert.equal(actual, root);
          bindings++;
          return scenario === "storage_binding_unavailable" ? null : () => true;
        },
        createOwnedOperationDirectories(
          input: Parameters<typeof host.createOwnedOperationDirectories>[0],
        ) {
          calls.push("create");
          assert.equal(input.root, environment);
          assert.equal(input.signal, signal);
          assert.equal(input.purpose, "isolation_probe");
          assert.equal(input.recordingCurrent?.(), true);
          if (scenario === "creation_failure") throw failure;
          return owned;
        },
        getOwnedHostRecoveryId(actual: unknown) {
          assert.equal(actual, owned);
          return recoveryId;
        },
        bindOwnedIsolationProbe(actual: unknown) {
          assert.equal(actual, owned);
          return {
            read: () => ({
              mounts,
              record: { resources },
              payloadSha256: "c".repeat(64),
            }),
            record(next: OperationResources) {
              resources = next;
            },
          };
        },
        cleanupOwnedOperationDirectories(actual: unknown) {
          assert.equal(actual, owned);
          calls.push("cleanup");
        },
        canDiscloseWorkProbeRecovery(actual: unknown) {
          assert.equal(actual, owned);
          return scenario !== "active_unobservable";
        },
      },
    },
  );
  const modelMock = t.mock.module(
    import.meta.resolve("@qual-lab/crdd-execution-model"),
    {
      namedExports: {
        ...model,
        observeWorkMaintenanceStorage(actual: unknown) {
          assert.equal(actual, storage);
          return "work";
        },
      },
    },
  );
  const executorMock = t.mock.module(
    import.meta.resolve("@qual-lab/crdd-executor"),
    {
      namedExports: {
        ...executor,
        createExecutor(
          request: ExecutorRequest<"isolation_probe">,
          options: IsolationProbeOptions,
        ): Executor<"isolation_probe"> {
          assert.equal(request.kind, "isolation_probe");
          assert.deepEqual(options.mounts, mounts);
          const planned = createResourceBookFixture(
            `crdd.executor.probe=${request.probeId}`,
            "planned",
            ["probe"],
          );
          const snapshotFor = (dockerId: string | null) => ({
            resources: planned.snapshot.resources.map((row) => ({
              ...row,
              request:
                dockerId === null
                  ? ("not_issued" as const)
                  : ("issued" as const),
              identity: {
                ...row.identity,
                name: `crdd-coordinator-probe-${request.probeId}`,
                dockerId,
              },
            })),
          });
          const issued = snapshotFor(id);
          const cancellation = scenario === "active_inflight_cancelled";
          calls.push("probe");
          return {
            kind: "isolation_probe",
            cancel: async () => {
              assert.equal(cancellation, true);
              assert.equal(signal.aborted, true);
              calls.push("cancel");
              return {
                status: "requested",
                reason: "cancellation_requested",
                cancellationRequested: true,
                processTerminationObserved: false,
              };
            },
            start({ callbacks }) {
              const evidence = {
                ...planned.cleanup,
                setupTimeoutMs: 10_000,
                unreceiptedAbsence: "retain" as const,
                previouslyAbsent: [],
              };
              callbacks?.onCommandSubmitting?.("create_isolation_probe", {
                ...evidence,
                resources: snapshotFor(null),
              });
              callbacks?.onResourceCreated?.(id, {
                ...evidence,
                resources: issued,
              });
              const confirmed = scenario === "active";
              const completionValue: CompletionResult<"isolation_probe"> = {
                kind: "isolation_probe",
                status: confirmed ? "completed" : "blocked",
                reason: confirmed
                  ? "synthetic_probe_confirmed"
                  : cancellation
                    ? "executor_probe_attach_process_termination_unconfirmed"
                    : "docker_probe_cleanup_failed",
                creationAttempted: true,
                containerId: id,
                facts: cancellation
                  ? null
                  : {
                      isolation: {
                        status: "confirmed",
                        reason: "synthetic_probe_confirmed",
                      },
                      lifecycleStatus: "candidate",
                      lifecycleReason: "synthetic_probe_candidate",
                      elapsedMs: 1,
                      stdoutBytes: 0,
                      stderrBytes: 0,
                      exitCode: 0,
                      signal: null,
                      timedOut: false,
                    },
                resourceSnapshot: issued,
                cleanupConfirmed: confirmed,
                processCompletionConfirmed: !cancellation,
                cancelled: cancellation,
              };
              return {
                kind: "isolation_probe",
                status: "started",
                completion: cancellation
                  ? new Promise((resolve) => {
                      pendingProbe.release = () => resolve(completionValue);
                    })
                  : Promise.resolve(completionValue),
              };
            },
          };
        },
      },
    },
  );
  try {
    const {
      runDoctor: diagnose,
    }: typeof import("../../../src/lifecycle/environment.ts") = await import(
      new URL(
        "../../../src/lifecycle/environment.ts?doctor-boundary",
        import.meta.url,
      ).href
    );
    for (const entry of [
      "default",
      "passive",
      "observation_failure",
      "active",
      "active_retained",
      "active_unobservable",
      "active_cancelled",
      "active_inflight_cancelled",
      "storage_binding_unavailable",
      "creation_failure",
    ] as const) {
      scenario = entry;
      resources = null;
      pendingProbe = {};
      calls.length = 0;
      bindings = 0;
      failure = Error(entry);
      const controller = new AbortController();
      if (entry === "active_cancelled") controller.abort();
      signal = controller.signal;
      const activeIsolation =
        entry !== "default" &&
        entry !== "passive" &&
        entry !== "observation_failure";
      const options = entry === "default" ? {} : { cwd: root, activeIsolation };
      const result = diagnose(options, environment, signal);
      if (entry === "active_inflight_cancelled") {
        const observation = result.then(
          (report) => ({ report }),
          (error: unknown) => ({ error }),
        );
        try {
          assert.equal(
            await Promise.race([
              observation.then(() => "settled"),
              timers.setImmediate("waiting"),
            ]),
            "waiting",
          );
          assert.deepEqual(calls, ["create", "snapshot", "probe"]);
          controller.abort();
          assert.equal(
            await Promise.race([
              observation.then(() => "settled"),
              timers.setImmediate("waiting"),
            ]),
            "waiting",
          );
          assert.deepEqual(calls, ["create", "snapshot", "probe", "cancel"]);
          assert.ok(pendingProbe.release);
        } finally {
          pendingProbe.release?.();
          await observation;
        }
        const report = await result;
        assert.deepEqual(calls, ["create", "snapshot", "probe", "cancel"]);
        assert.deepEqual(report.recovery, {
          required: true,
          recoveryId,
          reason: "executor_probe_attach_process_termination_unconfirmed",
          manualRecoveryRequired: false,
        });
      } else if (entry === "active_cancelled") {
        await assert.rejects(result, { name: "AbortError" });
        assert.deepEqual(calls, []);
      } else if (entry === "storage_binding_unavailable") {
        await assert.rejects(result, /docker_probe_storage_unavailable/u);
        assert.deepEqual(calls, []);
      } else if (
        entry === "observation_failure" ||
        entry === "creation_failure"
      ) {
        await assert.rejects(result, (error) => error === failure);
        assert.deepEqual(calls, [
          entry === "creation_failure" ? "create" : "snapshot",
        ]);
      } else {
        const report = await result;
        if (activeIsolation) {
          assert.equal(report.diagnosticMode, "docker_fake_provider_probe");
          // Providerが書けるのは操作の一時領域だけ。Coordinator専用の領域は持たない。
          assert.deepEqual(report.filesystem.policy?.providerProcess.write, [
            "tmp",
          ]);
          if (entry === "active") {
            assert.deepEqual(calls, ["create", "snapshot", "probe", "cleanup"]);
            assert.deepEqual(report.recovery, { required: false });
            assert.equal(report.fakeProviderLifecycle.status, "verified");
          } else {
            assert.deepEqual(calls, ["create", "snapshot", "probe"]);
            assert.equal(report.recovery.required, true);
            const unobservable = entry === "active_unobservable";
            assert.equal(
              report.recovery.recoveryId,
              unobservable ? null : recoveryId,
            );
            assert.equal(report.recovery.manualRecoveryRequired, unobservable);
            assert.equal(
              report.recovery.reason,
              unobservable
                ? "repository_identity_unavailable"
                : "docker_probe_cleanup_failed",
            );
            assert.equal(report.fakeProviderLifecycle.status, "blocked");
          }
        } else {
          assert.deepEqual(calls, ["snapshot"]);
          assert.equal(report.diagnosticMode, "passive_preflight");
          assert.equal(report.filesystem.policy, null);
          assert.deepEqual(report.recovery, { required: false });
          assert.ok(
            report.blockers.some(
              ({ id, reason }) =>
                id === "operation.directories" &&
                reason === "owned_operation_directories_not_requested",
            ),
          );
        }
      }
      assert.equal(
        bindings,
        activeIsolation && entry !== "active_cancelled" ? 1 : 0,
      );
    }
  } finally {
    executorMock.restore();
    modelMock.restore();
    hostMock.restore();
  }
});
