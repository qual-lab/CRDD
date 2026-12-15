/**
 * 取消で実際に起動したNode子の終了を観測し、模擬隔離資源の回収とは区別する。
 * @packageDocumentation
 * @responsibility 終了確認とHome解放を元の試行・回復参照に結び付ける。
 * @trace ERB-IT-002
 * @trace ERB-IT-004
 * @level IT
 * @scope 試験専用Node子とHomeの実ロック。Docker隔離は有限代役。
 * @boundary OSのCtrl+C配送、実Docker・AIの処置は含めない。
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import type { ResourceSnapshot } from "@qual-lab/crdd-docker-isolation";
import {
  type AttemptTerminalObservation,
  verifyAttemptResourcesClosed,
  verifyReleasedAttemptCompletion,
} from "../../src/index.ts";
import {
  attemptPlan,
  SYNTHETIC_TASK_WORKLOAD,
} from "../fixtures/attempt-plan.ts";
import { createOwnedProcessFixture } from "../fixtures/docker-owned-process-test-support.ts";
import { bindIsolationSteps } from "../support/isolation-steps.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

const syntheticClaudeSubscription = JSON.stringify({
  loggedIn: true,
  authMethod: "claude.ai",
  apiProvider: "firstParty",
  forcedLoginMethod: "claudeai",
  subscriptionType: "max",
});

// OSのCtrl+C配送とDocker資源は未観測。重ねた取消要求をExecutorへ一度だけ渡し、
// 本番共通のNode停止へ接続して固定Node元子のclose/不存在を実観測する。
// 管理CLIの信号処理（listenerの登録・解除）はcrdd-serverの試験で確認する。
for (const dockerCleanupConfirmed of [true, false]) {
  /**
   * Host Process: 取消結合: 実元子終了後の模擬Dockerの回収確認あり／なしを比較する。
   *
   * @responsibility 元の子の終了確認と、回収不明時の元Homeの保全を区別する。
   * @trace ERB-IT-002
   * @precondition Test Fileが構築するfixtureと入力を使用する。
   * @stimulus Host Process: 取消結合: 実元子終了後の模擬Docker cleanup=${dockerCleanupConfirmed}の対象操作を実行する。
   * @observation 結果、状態、Effectおよび終了後条件を観測する。
   * @oracle Test本文のassertionが期待条件を満たす。
   * @cleanup Test本文または登録済みhookが作成資源を清掃する。
   * @boundary ERB-IT-002=Direct Boundary: executor Test Source→対象契約
   */
  test(`Host Process: 取消結合: 実元子終了後の模擬Docker cleanup=${dockerCleanupConfirmed}`, {
    timeout: 20_000,
  }, async (t) => {
    const processes = createOwnedProcessFixture();
    const directory = createRepositoryTestDirectory("executor-host-cancel-");
    let completion: Promise<unknown> | undefined;
    let safeToClean = false;
    t.after(async () => {
      // 正常系の検査が途中で落ちても、試験が起こした固定子を終了まで待つ。
      await processes.dispose();
      await completion;
      if (safeToClean) directory.cleanup();
    });
    const home = path.join(directory.path, "home");
    fs.mkdirSync(home);
    const paths = {
      tmp: path.join(directory.path, "tmp"),
    };
    let terminationCount = 0;
    let cleanupCount = 0;
    let releaseFixtureHome: (() => boolean) | undefined;
    let observedCleanup: ResourceSnapshot | undefined;
    let closed: AttemptTerminalObservation | undefined;
    let terminal: AttemptTerminalObservation | undefined;
    const createIds = new Map([
      ["create_subscription_auth_probe", "1".repeat(64)],
      ["create_internal_network", "2".repeat(64)],
      ["create_egress_network", "3".repeat(64)],
      ["create_proxy", "4".repeat(64)],
      ["create_provider", "5".repeat(64)],
    ]);
    const isolation = bindIsolationSteps({
      start(step) {
        if (step.key === "start_provider_attached") {
          const child = processes.start();
          return {
            started: () => child.started(5_000),
            async wait() {
              const ended = await child.wait(20_000);
              assert.ok(ended);
              return ended;
            },
            async terminateAndWait() {
              terminationCount++;
              return child.terminateAndWait(5_000);
            },
          };
        }
        return {
          wait: async () => ({
            status: 0,
            signal: null,
            stdout:
              step.key === "start_subscription_auth_probe_attached"
                ? syntheticClaudeSubscription
                : step.action === "create"
                  ? (createIds.get(step.key) ?? "")
                  : "",
            stderr: "",
            outputExceeded: false,
          }),
        };
      },
      cleanup(snapshot, terminated) {
        cleanupCount++;
        assert.equal(terminated, true);
        // 清掃側から停止し直さず、元の取消だけで終了していることを観測する。
        processes.assertAbsent();
        observedCleanup = snapshot;
        return {
          confirmed: dockerCleanupConfirmed,
          configCleanupConfirmed: true,
          observations: snapshot.resources.map(({ key }) => ({
            key,
            observation: dockerCleanupConfirmed ? "absent" : "unknown",
          })),
        };
      },
    });
    const realIsolation = await import("@qual-lab/crdd-docker-isolation");
    const mocked = t.mock.module(
      import.meta.resolve("@qual-lab/crdd-docker-isolation"),
      {
        namedExports: { ...realIsolation, ...isolation },
      },
    );
    const {
      createAttemptExecutor,
      readProviderHomeLockRequest,
    }: typeof import("../../src/lifecycle/attempt.ts") = await import(
      new URL(
        `../../src/lifecycle/attempt.ts?real-child-cancellation=${dockerCleanupConfirmed}`,
        import.meta.url,
      ).href
    );
    const base = attemptPlan();
    const operationId = base.operationId;
    const homeBinding = base.stableLogicalHomeBindingHash;
    const recoveryId = "docker-task.00000000-0000-4000-8000-dddddddddddd";
    const lock = readProviderHomeLockRequest(homeBinding, directory.path);
    assert.ok(lock);
    const lockFile = path.join(lock.directory, lock.name);
    const executor = createAttemptExecutor(
      {
        kind: "attempt",
        taskRole: "executor",
        purpose: "task",
        input: "Edit the synthetic file.",
        additionalHosts: [],
        selection: base.executionSelection,
        taskWorkload: SYNTHETIC_TASK_WORKLOAD,
        target: {
          provider: "claude",
          operationId,
          providerHomeIdentityHash: base.providerHomeIdentityHash,
          stableLogicalHomeBindingHash: homeBinding,
          providerHomeSourcePath: home,
          temporarySourcePath: paths.tmp,
          workspaceSourcePath: path.join(directory.path, "work"),
          workspaceProtection: { gitKind: "directory" },
        },
      },
      {
        paths,
        settings: {
          windowsDirectory: "C:\\Windows",
          userHomeDirectory: directory.path,
        },
      },
      { randomBytes: (size) => Buffer.alloc(size, 1) },
    );
    mocked.restore();
    assert.ok(executor);
    const managementCapability = {};
    const started = executor.start({
      managementCapability,
      reference: { recoveryId, homeBinding, recoveryCapability: {} },
      acquireHomeLease(acquire) {
        const acquired = acquire();
        if (acquired.status === "acquired")
          releaseFixtureHome = acquired.lock.release;
        return acquired;
      },
      callbacks: {
        onResourcesClosed(observation) {
          assert.ok(
            verifyAttemptResourcesClosed(
              observation,
              operationId,
              recoveryId,
              homeBinding,
            ),
          );
          assert.equal(closed, undefined);
          closed = observation;
        },
        onCompleted(_result, observation) {
          assert.equal(terminal, undefined);
          terminal = observation;
        },
      },
    });
    assert.equal(started.status, "started");
    completion = started.completion;
    assert.ok(fs.lstatSync(lockFile).isFile());
    let cancelCalls = 0;
    let requested: Promise<unknown> | undefined;
    const requestCancel = () => {
      requested ??= Promise.resolve().then(() => {
        cancelCalls++;
        return executor.cancel({
          managementCapability,
          controlCapability: started.controlCapability,
        });
      });
      return requested;
    };
    await processes.ready();
    void requestCancel();
    assert.deepEqual(await requestCancel(), {
      status: "requested",
      reason: "provider_cancellation_requested",
      cancellationRequested: true,
      processTerminationObserved: true,
    });
    const result = await started.completion;
    assert.equal(terminationCount, 1);
    assert.equal(cancelCalls, 1);
    assert.equal(cleanupCount, 1);
    assert.equal(
      result.status,
      dockerCleanupConfirmed ? "cancelled" : "blocked",
    );
    assert.equal(result.cleanupConfirmed, dockerCleanupConfirmed);
    assert.equal(result.manualRecoveryRequired, !dockerCleanupConfirmed);
    assert.equal(result.recoveryId, recoveryId);
    assert.equal(result.normalizedResult, null);
    assert.equal(result.resourceSnapshot, observedCleanup);
    assert.ok(terminal);
    assert.equal(terminal.recoveryId, recoveryId);
    assert.equal(terminal.processTreeTerminationConfirmed, true);
    assert.equal(terminal.homeLeaseReleased, dockerCleanupConfirmed);
    assert.equal(
      verifyReleasedAttemptCompletion(result, terminal),
      dockerCleanupConfirmed,
    );
    assert.ok(observedCleanup);
    const resourceNames = [
      [
        "create_subscription_auth_probe",
        executor.recordProjection.authContainerName,
      ],
      [
        "create_internal_network",
        executor.recordProjection.internalNetworkName,
      ],
      ["create_egress_network", executor.recordProjection.egressNetworkName],
      ["create_proxy", executor.recordProjection.proxyContainerName],
      ["create_provider", executor.recordProjection.providerContainerName],
    ] as const;
    assert.deepEqual(
      observedCleanup.resources
        .map(({ key, identity, request }) => ({
          key,
          name: identity.name,
          dockerId: identity.dockerId,
          ownershipLabel: identity.ownershipLabel,
          request,
        }))
        .sort((left, right) => left.key.localeCompare(right.key)),
      resourceNames
        .map(([key, name]) => ({
          key,
          name,
          dockerId: createIds.get(key),
          ownershipLabel: executor.recordProjection.ownershipLabel,
          request: "issued",
        }))
        .sort((left, right) => left.key.localeCompare(right.key)),
    );
    const expectedObservations = resourceNames
      .map(([key]) => ({
        key,
        observation: dockerCleanupConfirmed ? "absent" : "unknown",
      }))
      .sort((left, right) => left.key.localeCompare(right.key));
    assert.deepEqual(
      terminal.resources?.toSorted((left, right) =>
        left.key.localeCompare(right.key),
      ),
      expectedObservations,
    );
    processes.assertAbsent();
    if (dockerCleanupConfirmed) {
      assert.equal(closed?.resourceSnapshot, observedCleanup);
      assert.deepEqual(
        closed?.resources?.toSorted((left, right) =>
          left.key.localeCompare(right.key),
        ),
        expectedObservations,
      );
    } else {
      assert.equal(closed, undefined);
      assert.equal(terminal.containersAbsent, false);
      assert.ok(fs.lstatSync(lockFile).isFile());
      // 代役に外部資源はない。試験が取得した元のロックだけを処置する。
      assert.equal(releaseFixtureHome?.(), true);
    }
    assert.throws(() => fs.lstatSync(lockFile), { code: "ENOENT" });
    safeToClean = true;
  });
}
