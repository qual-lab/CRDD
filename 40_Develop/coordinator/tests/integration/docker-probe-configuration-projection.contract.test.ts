/**
 * 診断回復が元の資源記録と同じ管理領域をExecutorへ渡すことを確認する。
 * @packageDocumentation
 * @responsibility 元構成・回復参照・同じ排他を維持し、回収不明ならHostを削除しない。
 * @trace ERB-IT-004
 * @level IT
 * @scope 本番回復入口と有限Host／Executor代役。実Docker・実AIなし。
 * @boundary 実行モデルの記録→Coordinator→Executor資源入口。
 */
import assert from "node:assert/strict";
import test from "node:test";
import type { OperationResources } from "@qual-lab/crdd-execution-model";
import type { ResourceTarget } from "@qual-lab/crdd-executor";
import { createResourceBookFixture } from "../support/resource-operation.ts";

const known = {
  termination: "docker_probe_cleanup_failed",
  unreceipted: "docker_recovery_container_identity_unknown",
  revoked: "docker_recovery_boundary_failed",
} as const;

/**
 * 回復不明・作成受領なし・Owner失効を成功へ補完しない。
 * @trace ERB-IT-004
 * @precondition 同じ元記録で、未確認Containerと既に不存在を記録したNetworkを渡す。
 * @stimulus 三つの失敗のうち一つを、境界の代役から返す。
 * @observation 資源・先行不存在・回収条件・管理領域と、保存／清掃／解放の各回数。
 * @oracle 元構成のまま渡し、成功を公開せず、元回復参照と同じ排他の解放を保つ。
 * @cleanup 全Promiseを待機し、読み込み時の代役を逆順で解除する。
 */
test("Probe回復は元SnapshotをExecutorへ渡し不明時にHostを削除しない", async (t) => {
  const hostModule = new URL("../../src/lifecycle/host.ts", import.meta.url);
  const environment = new URL(
    "../../src/lifecycle/environment.ts",
    import.meta.url,
  );
  const host = (await import(
    hostModule.href
  )) as typeof import("../../src/lifecycle/host.ts");
  const executor = await import("@qual-lab/crdd-executor");
  for (const scenario of ["termination", "unreceipted", "revoked"] as const) {
    const recoveryId = "host-operation.OP-123456";
    const generation = Object.freeze({});
    const root = Object.freeze({});
    const repository = { root, revalidate: () => true };
    const original = createResourceBookFixture("crdd.probe=fixture", "absent", [
      "container",
      "network",
    ]);
    const resources: OperationResources = {
      ...original,
      cleanup: { ...original.cleanup, unreceiptedAbsence: "retain" },
      checkpoints: original.checkpoints.map((checkpoint) =>
        checkpoint.key !== "container"
          ? checkpoint
          : {
              ...checkpoint,
              observation: "unobserved",
              absenceEvidenceSha256: null,
              receiptSource:
                scenario === "unreceipted" ? null : checkpoint.receiptSource,
            },
      ),
    };
    const settings = Object.freeze({
      windowsDirectory: "C:\\Windows",
      userHomeDirectory: "C:\\Users\\test",
    });
    let issued = 0;
    const acquire = t.mock.fn(
      (
        requestedRoot: unknown,
        id: unknown,
        current: unknown,
        purpose: unknown,
        access: unknown,
      ) => {
        assert.equal(requestedRoot, root);
        assert.equal(id, recoveryId);
        assert.equal(current, repository.revalidate);
        assert.equal(purpose, "isolation_probe");
        assert.equal(access, repository);
        return generation;
      },
    );
    const read = t.mock.fn((owner: unknown) => {
      assert.equal(owner, generation);
      return { record: { purpose: "isolation_probe", resources } };
    });
    const borrow = t.mock.fn((id: unknown, owner: unknown) => {
      assert.equal(id, recoveryId);
      assert.equal(owner, generation);
      return { assertCurrent: () => scenario !== "revoked" };
    });
    const save = t.mock.fn(() => assert.fail("回収未確認で保存しない"));
    const remove = t.mock.fn(() => assert.fail("回収未確認でHostを削除しない"));
    const release = t.mock.fn((owner: unknown) => {
      assert.equal(owner, generation);
      return true;
    });
    const cleanupResources = t.mock.fn(
      (
        target: ResourceTarget<"snapshot">,
        configuration: unknown,
        callbacks: { onCleanupSubmitting(): void },
      ) => {
        assert.equal(target.resources, resources.snapshot);
        assert.equal(configuration, settings);
        assert.deepEqual(target, {
          ...resources.cleanup,
          resources: resources.snapshot,
          previouslyAbsent: ["network"],
        });
        callbacks.onCleanupSubmitting();
        issued++;
        return {
          cancel: () => assert.fail("取消要求なし"),
          completion: Promise.resolve({
            processTerminationConfirmed: false,
            cleanup: { confirmed: false },
          }),
        };
      },
    );
    const mocks: ReturnType<typeof t.mock.module>[] = [];
    try {
      mocks.push(
        t.mock.module(hostModule.href, {
          namedExports: {
            ...host,
            acquireWorkHostRecoveryGeneration: acquire,
            readIsolationProbeRecoveryOperation: read,
            observeHostRecoveryRoot: () =>
              assert.fail("未確認資源があれば不存在だけで回収しない"),
            borrowHostRecoveryOwner: borrow,
            recordHostRecoveryResources: save,
            recoverOwnedHostDirectories: remove,
            releaseHostOperationRecoveryGeneration: release,
          },
        }),
      );
      mocks.push(
        t.mock.module("@qual-lab/crdd-executor", {
          namedExports: { ...executor, cleanupResources },
        }),
      );
      environment.searchParams.set("projection", scenario);
      const { recoverDockerIsolationProbe } = (await import(
        environment.href
      )) as typeof import("../../src/lifecycle/environment.ts");
      assert.deepEqual(
        await recoverDockerIsolationProbe(
          recoveryId,
          repository as Parameters<typeof recoverDockerIsolationProbe>[1],
          undefined,
          settings,
        ),
        {
          status: "blocked",
          reason: known[scenario],
          recoveryId,
          hostCleanupCompleted: false,
        },
      );
      assert.equal(acquire.mock.callCount(), 1);
      assert.equal(read.mock.callCount(), 1);
      assert.equal(borrow.mock.callCount(), scenario === "unreceipted" ? 0 : 1);
      assert.equal(
        cleanupResources.mock.callCount(),
        scenario === "unreceipted" ? 0 : 1,
      );
      assert.equal(issued, scenario === "termination" ? 1 : 0);
      assert.equal(save.mock.callCount(), 0);
      assert.equal(remove.mock.callCount(), 0);
      assert.equal(release.mock.callCount(), 1);
    } finally {
      for (const substitute of mocks.reverse()) substitute.restore();
    }
  }
});
