/**
 * Probe通知の同期保存と、取消・回収を誤って成功にしない接続を検証する。
 * @packageDocumentation
 * @responsibility 現行の通知二段階、実ID、終端観測と公開結果の相関を確認する。
 * @trace ERB-IT-004
 * @level IT
 * @scope 手動検証器の公開関数と、DI・保存・物理処置の有限代役。
 * @boundary メモリ内の接続確認。実Docker・実AIは使わない。
 */
import assert from "node:assert/strict";
import path from "node:path";
import test, { type TestContext } from "node:test";
import * as executionModel from "@qual-lab/crdd-execution-model";
import type { ResourceTarget } from "@qual-lab/crdd-executor";
import type { ProbeVerificationDockerOperations } from "../support/probe-verification.ts";
import { createResourceBookFixture } from "../support/resource-operation.ts";

const scenarioKinds = [
  "success",
  "candidate-blocked",
  "post-missing",
  "attach-missing",
  "host-missing",
  "cleanup-failed",
  "wrong-absence-id",
  "run-throw",
  "record-observation-failed",
  "save-id-failed",
  "save-submission-failed",
  "compound",
  "compound-cleanup",
  "start-failed",
  "wrong-receipt-id",
  "changed-start-mounts",
] as const;
type Scenario = (typeof scenarioKinds)[number];
type ProbeVerification = typeof import("../support/probe-verification.ts");

/**
 * 旧Registryではなく現行通知を起点に同じIDで保存・起動・回収を試験する。
 * @trace ERB-IT-004
 * @precondition 現行の手動検証器と合成された技術通知を使い、実Dockerへ接続しない。
 * @stimulus 各段階で単発の故障、対象差又は部分完了を注入する。
 * @oracle 記録された順序と元の対象が一致した場合だけ成功を許す。
 * @cleanup 元のモジュールを逆順に復元する。メモリ以外の資源を使わない。
 * @boundary DI代役の内側では実資源を生成しない。
 */
async function runProbeFixture<T>(
  t: TestContext,
  scenario: Scenario,
  entry: "cancellation" | "residue",
  run: (
    verification: ProbeVerification,
    owned: object,
    docker: ProbeVerificationDockerOperations,
  ) => T,
) {
  const calls: string[] = [];
  const id = "a".repeat(64);
  const otherId = "b".repeat(64);
  let probeId: string | undefined;
  const recoveryId = "host-operation.OP-123456";
  const owner = Object.freeze({});
  const unused = () => assert.fail("この有限試験では呼ばない");
  const cli = Object.freeze({ verifyCli: unused, environment: unused });
  const mounts = Object.freeze({ tmp: path.resolve("fixture/tmp") });
  const changedMounts = { ...mounts, tmp: path.resolve("fixture/changed-tmp") };
  const planned = createResourceBookFixture("crdd.probe=fixture", "planned", [
    "probe",
  ]);
  const cleanup = { ...planned.cleanup, unreceiptedAbsence: "retain" as const };
  const originalHash = "c".repeat(64);
  const snapshot = (
    dockerId: string | null,
  ): ResourceTarget<"snapshot">["resources"] => ({
    resources: planned.snapshot.resources.map((resource) => ({
      ...resource,
      request: dockerId === null ? "not_issued" : "issued",
      identity: { ...resource.identity, dockerId },
    })),
  });
  const target = (dockerId: string | null): ResourceTarget<"snapshot"> => ({
    ...cleanup,
    resources: snapshot(dockerId),
    previouslyAbsent: [],
  });
  let book: executionModel.OperationResources | null = null;
  let cleaned = false;
  const startRequests: Array<[unknown, unknown, unknown]> = [];
  let cleanupConfiguration:
    | ReturnType<
        ProbeVerificationDockerOperations["describeDockerProbeConfiguration"]
      >
    | undefined;
  const checkTarget = (
    binding: unknown,
    identity: unknown,
    actualMounts: unknown,
  ) => {
    assert.equal(binding, cli);
    assert.deepEqual(identity, { id, probeId });
    assert.equal(actualMounts, mounts);
  };
  const dependencies = {
    getOwnedHostRecoveryId: (value: unknown) => {
      assert.equal(value, owner);
      return recoveryId;
    },
    bindOwnedIsolationProbe: (value: unknown) => {
      assert.equal(value, owner);
      if (scenario === "record-observation-failed") {
        return {
          read: () => {
            throw Error("owned_operation_mount_replaced");
          },
        };
      }
      return {
        read: () => ({
          mounts:
            scenario === "changed-start-mounts" &&
            book?.checkpoints[0]?.receiptSource
              ? changedMounts
              : mounts,
          record: {
            resources:
              cleaned && scenario === "wrong-absence-id" && book
                ? { ...book, snapshot: snapshot(otherId) }
                : book,
          },
          payloadSha256: originalHash,
        }),
        record: (next: NonNullable<typeof book>) => {
          book = next;
          calls.push("persist");
        },
      };
    },
    createDockerProbeRuntimeBinding: (actual: unknown) => {
      assert.equal(actual, mounts);
      return cli;
    },
    observeDockerProbeEngine: (binding: unknown) => {
      assert.equal(binding, cli);
      calls.push("engine");
      return true;
    },
    createDockerProbeContainer: (
      binding: unknown,
      profile: string,
      actualProbeId: string,
      actualMounts: unknown,
      notices?: Parameters<
        ProbeVerificationDockerOperations["createDockerProbeContainer"]
      >[4],
    ) => {
      assert.equal(binding, cli);
      assert.equal(profile, "cancellation");
      assert.match(
        actualProbeId,
        /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u,
      );
      probeId = actualProbeId;
      assert.equal(actualMounts, mounts);
      assert.ok(notices);
      notices.onSubmitting(target(null));
      calls.push("create");
      notices.onCreated(
        scenario === "wrong-receipt-id" ? otherId : id,
        target(id),
      );
      return { status: "confirmed" as const, id };
    },
    applyResourceEvent: (
      actual: executionModel.OperationResources | null,
      event: {
        event: string;
        key: string;
        snapshot: ReturnType<typeof snapshot>;
        cleanup: { unreceiptedAbsence: string };
      },
    ) => {
      assert.equal(actual, book);
      assert.equal(event.key, "probe");
      assert.equal(event.cleanup.unreceiptedAbsence, "retain");
      if (event.event === "submission") {
        calls.push("save-submission");
        assert.deepEqual(event.snapshot, snapshot(null));
        if (scenario === "save-submission-failed") return null;
      } else {
        assert.equal(event.event, "receipt");
        calls.push("save-receipt");
        assert.deepEqual(event.snapshot, snapshot(id));
        if (scenario === "save-id-failed") return null;
      }
      return executionModel.applyResourceEvent(actual, event);
    },
    applyResourceCleanup: (
      value: executionModel.OperationResources,
      actual: unknown,
      observations: unknown,
      correlation: Readonly<{
        recoveryId: string;
        previousPayloadSha256: string;
      }>,
    ) => {
      calls.push("save-absence");
      assert.equal(value, book);
      assert.equal(actual, book?.snapshot);
      assert.deepEqual(observations, [{ key: "probe", observation: "absent" }]);
      assert.deepEqual(correlation, {
        recoveryId,
        previousPayloadSha256: originalHash,
      });
      return executionModel.applyResourceCleanup(
        value,
        actual,
        observations,
        correlation,
      );
    },
    runDockerProbeCancellation: async (
      ...args: [unknown, unknown, unknown]
    ) => {
      checkTarget(...args);
      calls.push("run");
      if (scenario === "run-throw")
        throw Error("owned_operation_mount_replaced");
      // 下位の取消分類が固定の正常応答（終了値42・猶予11ms・ready／cancelled二行）に
      // 対して返す候補の値。分類自体はDocker Isolationの試験が所有する。
      const exact = Object.freeze({
        status: "candidate" as const,
        reason: "simulated_provider_cancellation_candidate",
        cancellationRequested: true,
        cancellationSignalRequested: "SIGTERM" as const,
        readyObserved: true,
        cancellationAcknowledged: true,
        processTerminationObserved: true,
        graceElapsedMs: 11,
        stdoutBytes: 128,
        stderrBytes: 0,
        exitCode: 42,
        signal: null,
      });
      const compound =
        scenario === "compound" || scenario === "compound-cleanup";
      const blocked = scenario === "candidate-blocked" || compound;
      return {
        observation: exact,
        status: blocked ? ("blocked" as const) : ("candidate" as const),
        reason: blocked
          ? ("simulated_provider_cancellation_acknowledgement_invalid" as const)
          : exact.reason,
        primaryFailure: null,
        postRunMountVerified: scenario !== "post-missing" && !compound,
        attachProcessTerminationObserved:
          scenario !== "attach-missing" && !compound,
        attachProcessTerminationRequestCount: 0,
      };
    },
    describeDockerProbeConfiguration: (
      profile: string,
      identity: unknown,
      actualMounts: unknown,
    ) => {
      assert.equal(profile, "cancellation");
      checkTarget(cli, identity, actualMounts);
      assert.ok(probeId);
      cleanupConfiguration = {
        id,
        name: `crdd-coordinator-probe-${probeId}`,
        ownershipLabel: `crdd.executor.probe=${probeId}`,
      };
      return cleanupConfiguration;
    },
    cleanupDockerContainer: (binding: unknown, configuration: unknown) => {
      assert.equal(binding, cli);
      assert.ok(cleanupConfiguration);
      assert.equal(configuration, cleanupConfiguration);
      calls.push("cleanup");
      if (scenario === "cleanup-failed" || scenario === "compound-cleanup")
        return { confirmed: false, reason: "fixture_cleanup_unconfirmed" };
      cleaned = true;
      return { confirmed: true, reason: "docker_probe_absence_confirmed" };
    },
    cleanupOwnedOperationDirectories: (value: unknown) => {
      assert.equal(value, owner);
      calls.push("host-cleanup");
      if (scenario === "host-missing")
        throw Error("synthetic host cleanup failure");
    },
    startDockerProbeResidue: (...args: [unknown, unknown, unknown]) => {
      calls.push("start-request");
      startRequests.push(args);
      if (args[2] === changedMounts)
        throw Error("owned_operation_mount_replaced");
      checkTarget(...args);
      calls.push("start");
      if (scenario === "start-failed") throw Error("synthetic start failure");
      return { runningConfirmed: true as const };
    },
  };
  const mocks: ReturnType<typeof t.mock.module>[] = [];
  try {
    mocks.push(
      t.mock.module(
        new URL("../../src/lifecycle/host.ts", import.meta.url).href,
        {
          namedExports: {
            bindOwnedIsolationProbe: dependencies.bindOwnedIsolationProbe,
            cleanupOwnedOperationDirectories:
              dependencies.cleanupOwnedOperationDirectories,
            getOwnedHostRecoveryId: dependencies.getOwnedHostRecoveryId,
          },
        },
      ),
    );
    mocks.push(
      t.mock.module("@qual-lab/crdd-execution-model", {
        namedExports: {
          ...executionModel,
          applyResourceEvent: dependencies.applyResourceEvent,
          applyResourceCleanup: dependencies.applyResourceCleanup,
        },
      }),
    );
    const module = new URL("../support/probe-verification.ts", import.meta.url);
    module.searchParams.set("test", `${entry}-${scenario}`);
    const verification = (await import(module.href)) as ProbeVerification;
    const result = await run(verification, owner, dependencies);
    return {
      calls,
      recoveryId,
      result,
      startRequests,
      binding: cli,
      identity: { id, probeId },
      mounts,
      changedMounts,
    };
  } finally {
    for (const substitute of mocks.reverse()) substitute.restore();
  }
}

const recorded = [
  "engine",
  "save-submission",
  "persist",
  "create",
  "save-receipt",
  "persist",
];
const released = ["run", "cleanup", "save-absence", "persist", "host-cleanup"];

/**
 * 全条件成立と単独・複合の欠測を、取消結果へ結び付ける。
 * @trace ERB-IT-004
 * @oracle 終端不明・実ID不一致・作成後のReceipt保存失敗ではHostを清掃しない。作成前の保存失敗ではDockerへ要求せず、自己所有Hostだけを清掃する。
 */
test("取消事実は二保存・同対象absence・全終了条件を満たしてだけ公開verifiedになる", async (t) => {
  const expected = {
    success: released,
    "candidate-blocked": released,
    "post-missing": released,
    "attach-missing": ["run"],
    "host-missing": released,
    "cleanup-failed": ["run", "cleanup"],
    "wrong-absence-id": ["run", "cleanup"],
    "run-throw": ["run"],
    compound: ["run"],
    "compound-cleanup": ["run"],
  } as const;
  for (const [scenario, tail] of Object.entries(expected)) {
    const f = await runProbeFixture(
      t,
      scenario as Scenario,
      "cancellation",
      (verification, owned, docker) =>
        verification.runSimulatedProviderCancellationVerification(
          owned,
          docker,
        ),
    );
    const { result } = f;
    assert.deepEqual(f.calls, [...recorded, ...tail], scenario);
    assert.equal(
      result.status,
      scenario === "success" ? "verified" : "blocked",
      scenario,
    );
    const clean = tail === released && scenario !== "host-missing";
    assert.equal(result.recoveryId, clean ? null : f.recoveryId, scenario);
    assert.equal(result.hostCleanupVerified, clean, scenario);
    assert.equal(result.containerAbsenceVerified, clean, scenario);
    assert.equal(result.retainOperationDirectories, !clean, scenario);
    assert.equal(result.cleanup, clean ? "confirmed" : "unconfirmed", scenario);
    assert.equal(result.runtimeAuthorityIssued, false);
    assert.equal(result.operationCapabilityIssued, false);
    assert.equal(result.realProviderReadiness, false);
    if (scenario === "success") {
      assert.equal(result.reason, "simulated_provider_cancellation_verified");
      assert.equal(result.graceElapsedMs, 11);
      assert.equal(result.cancellationAcknowledged, true);
      assert.equal(result.processTerminationObserved, true);
    }
    if (
      scenario === "attach-missing" ||
      scenario === "compound" ||
      scenario === "compound-cleanup"
    )
      assert.equal(result.attachProcessTerminationObserved, false);
    if (scenario === "candidate-blocked")
      assert.equal(
        result.reason,
        "simulated_provider_cancellation_acknowledgement_invalid",
      );
    if (scenario === "run-throw")
      assert.equal(result.reason, "owned_operation_mount_replaced");
  }
  const unavailable = await runProbeFixture(
    t,
    "record-observation-failed",
    "cancellation",
    (verification, owned, docker) =>
      verification.runSimulatedProviderCancellationVerification(owned, docker),
  );
  assert.deepEqual(unavailable.calls, []);
  assert.equal(unavailable.result.status, "blocked");
  assert.equal(unavailable.result.recoveryId, unavailable.recoveryId);
  assert.equal(unavailable.result.manualRecoveryRequired, true);
  assert.equal(unavailable.result.retainOperationDirectories, true);
  assert.equal(unavailable.result.cleanup, "unconfirmed");
  assert.equal(unavailable.result.diagnosticDockerContainerEffectIssued, false);
  for (const [scenario, calls, effect] of [
    [
      "save-submission-failed",
      ["engine", "save-submission", "host-cleanup"],
      false,
    ],
    ["save-id-failed", recorded.slice(0, -1), true],
  ] as const) {
    const f = await runProbeFixture(
      t,
      scenario,
      "cancellation",
      (verification, owned, docker) =>
        verification.runSimulatedProviderCancellationVerification(
          owned,
          docker,
        ),
    );
    const { result } = f;
    assert.deepEqual(f.calls, calls);
    assert.equal(result.status, "blocked");
    assert.equal(result.diagnosticDockerContainerEffectIssued, effect);
    assert.equal(result.recoveryId, effect ? f.recoveryId : null);
    assert.equal(result.cleanup, effect ? "unconfirmed" : "confirmed");
  }
});

/**
 * 保守試験用の稼働残存を、二保存後の同じ対象に限って開始する。
 * @trace ERB-IT-004
 * @oracle 保存拒否で起動せず、開始失敗では元の回復参照を保持する。
 */
test("稼働残存の上位Callerは二保存後の同対象を下位へ渡してreadyを返す", async (t) => {
  for (const [scenario, calls, effect] of [
    ["success", [...recorded, "start-request", "start"], true],
    [
      "save-submission-failed",
      ["engine", "save-submission", "host-cleanup"],
      false,
    ],
    ["save-id-failed", recorded.slice(0, -1), true],
    ["wrong-receipt-id", recorded.slice(0, -2), true],
    ["changed-start-mounts", [...recorded, "start-request"], true],
    ["start-failed", [...recorded, "start-request", "start"], true],
  ] as const) {
    const f = await runProbeFixture(
      t,
      scenario,
      "residue",
      (verification, owned, docker) =>
        verification.createSimulatedProviderRecoverableResidue(owned, docker),
    );
    const { result } = f;
    assert.deepEqual(f.calls, calls, scenario);
    assert.equal(
      result.status,
      scenario === "success" ? "ready" : "blocked",
      scenario,
    );
    assert.equal(result.containerRunning, scenario === "success", scenario);
    assert.equal(
      result.diagnosticDockerContainerEffectIssued,
      effect,
      scenario,
    );
    assert.equal(result.recoveryId, effect ? f.recoveryId : null, scenario);
    assert.equal(result.manualRecoveryRequired, effect, scenario);
    if (f.calls.includes("start-request")) {
      assert.equal(f.startRequests.length, 1, scenario);
      const request = f.startRequests[0];
      assert.ok(request);
      assert.equal(request[0], f.binding, scenario);
      assert.deepEqual(request[1], f.identity, scenario);
      assert.equal(
        request[2],
        scenario === "changed-start-mounts" ? f.changedMounts : f.mounts,
        scenario,
      );
    } else assert.equal(f.startRequests.length, 0, scenario);
    if (scenario === "changed-start-mounts")
      assert.equal(result.reason, "owned_operation_mount_replaced");
  }
});
