/**
 * Host回復の取得・記録・処置・解放の順序を検証する。
 * @packageDocumentation
 * @responsibility EM正本と同じ取得世代を保持し、不明を清掃成功へ補完しない。
 * @trace PRL-UT-006
 * @level UT
 * @scope 現行Probe回復の有限依存。失効時の実Host清掃はdocker-effect-dispatchの結合試験が確認する。
 * @boundary 実Filesystem・Docker・AI・Lockを取得しない。
 */
import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import test, { mock } from "node:test";
import { createResourceBookFixture } from "../support/resource-operation.ts";

type RecoverProbe =
  typeof import("../../src/lifecycle/environment.ts").recoverDockerIsolationProbe;

/**
 * 不変の実宣言へ観点ごとの記録・Owner・故障を接続する。
 * @responsibility 元Snapshotとexact参照、現在性、同じ取得世代の順序だけを模擬する。
 * @trace PRL-UT-006
 * @precondition 記録は現行の資源fixture。共有状態や旧Tokenを使わない。
 * @stimulus 読取り・DI回収・記録・解放の有限故障を選ぶ。
 * @observation 呼出し順、cancel数、清掃数と同一参照。
 * @oracle 取得失敗で処置0、記録不明でHost清掃0、取得後は解放一回。
 * @cleanup 値とPromiseだけ。実資源なし。
 * @boundary 本番Probe回復宣言と局所代役。
 */
function fixture(fault: string) {
  const events: string[] = [];
  const generation = {};
  const recoveryId = "host-operation.OP-123456";
  const controller = new AbortController();
  const current = () => true;
  const rootCapability = Object.freeze({});
  const repository = {
    root: rootCapability,
    revalidate: current,
  } as Parameters<RecoverProbe>[1];
  const settled = createResourceBookFixture("crdd.probe=fixture", "absent", [
    "probe",
  ]);
  let resources = [
    "root_absent",
    "root_present",
    "root_unknown",
    "root_absent_release_unknown",
  ].includes(fault)
    ? settled
    : {
        ...settled,
        checkpoints: settled.checkpoints.map((item) => ({
          ...item,
          observation: "unknown" as const,
          absenceEvidenceSha256: null,
          ...(fault === "receipt" ? { receiptSource: null } : {}),
        })),
      };
  if (fault === "cancel_before") controller.abort();
  const { cleanupResources, applyResourceCleanup, ...hostOperations } = {
    acquireWorkHostRecoveryGeneration(
      root: unknown,
      id: unknown,
      owner: unknown,
      purpose: unknown,
      authorizedRepository: unknown,
    ) {
      assert.strictEqual(root, rootCapability);
      assert.equal(id, recoveryId);
      assert.strictEqual(owner, current);
      assert.equal(purpose, "isolation_probe");
      assert.equal(authorizedRepository, repository);
      events.push("acquire");
      if (fault === "acquire_throw") throw Error("fixture");
      return fault === "acquire" ? null : generation;
    },
    readIsolationProbeRecoveryOperation(owner: unknown) {
      assert.strictEqual(owner, generation);
      events.push("read");
      if (fault === "record") return null;
      return {
        record: {
          purpose: fault === "purpose" ? "task" : "isolation_probe",
          resources,
        },
        payloadSha256: "a".repeat(64),
      };
    },
    observeHostRecoveryRoot(owner: unknown) {
      assert.strictEqual(owner, generation);
      events.push("root");
      if (fault === "root_absent" || fault === "root_absent_release_unknown")
        return "absent";
      return fault === "root_unknown" ? "unknown" : "present";
    },
    borrowHostRecoveryOwner(id: unknown, owner: unknown) {
      assert.equal(id, recoveryId);
      assert.strictEqual(owner, generation);
      events.push("borrow");
      return fault === "borrow" || fault === "root_unknown"
        ? null
        : { assertCurrent: () => fault !== "owner_lost" };
    },
    cleanupResources(
      target: { resources: unknown },
      _settings: unknown,
      callbacks: {
        onCleanupSubmitting: () => void;
        onResourcesClosed: (snapshot: unknown, observations: unknown[]) => void;
      },
    ) {
      assert.strictEqual(target.resources, resources.snapshot);
      events.push("docker");
      return {
        cancel: async () => {
          events.push("cancel");
        },
        completion: Promise.resolve().then(() => {
          callbacks.onCleanupSubmitting();
          if (fault === "cancel_running") {
            controller.abort();
            throw Error("fixture_cancelled");
          }
          if (fault === "docker_throw") throw Error("fixture");
          if (fault !== "missing_closed")
            callbacks.onResourcesClosed(settled.snapshot, [
              { key: "probe", observation: "absent" },
            ]);
          return {
            processTerminationConfirmed: fault !== "process_unknown",
            cleanup: { confirmed: fault !== "cleanup_unknown" },
          };
        }),
      };
    },
    applyResourceCleanup(
      before: unknown,
      snapshot: unknown,
      observations: unknown,
      provenance: { recoveryId: string; previousPayloadSha256: string },
    ) {
      assert.strictEqual(before, resources);
      assert.strictEqual(snapshot, settled.snapshot);
      assert.deepEqual(observations, [{ key: "probe", observation: "absent" }]);
      assert.equal(provenance.recoveryId, recoveryId);
      assert.equal(provenance.previousPayloadSha256, "a".repeat(64));
      events.push("closed");
      return fault === "invalid_closed" ? null : settled;
    },
    recordHostRecoveryResources(owner: unknown, book: typeof settled) {
      assert.strictEqual(owner, generation);
      assert.strictEqual(book, settled);
      events.push("checkpoint");
      if (fault === "checkpoint") throw Error("fixture");
      resources = book;
    },
    recoverOwnedHostDirectories(id: unknown, owner: unknown) {
      assert.equal(id, recoveryId);
      assert.strictEqual(owner, generation);
      events.push("cleanup");
      return {
        outcome: { status: "recovered", reason: "fixture_cleanup_confirmed" },
      };
    },
    releaseHostOperationRecoveryGeneration(owner: unknown) {
      assert.strictEqual(owner, generation);
      events.push("release");
      return fault !== "release" && fault !== "root_absent_release_unknown";
    },
  };
  return {
    events,
    recoveryId,
    async run() {
      const hostModule = new URL(
        "../../src/lifecycle/host.ts",
        import.meta.url,
      );
      const host = (await import(
        hostModule.href
      )) as typeof import("../../src/lifecycle/host.ts");
      const executor = await import("@qual-lab/crdd-executor");
      const executionModel = await import("@qual-lab/crdd-execution-model");
      const mocks: ReturnType<typeof mock.module>[] = [];
      try {
        mocks.push(
          mock.module(hostModule.href, {
            namedExports: { ...host, ...hostOperations },
          }),
        );
        mocks.push(
          mock.module("@qual-lab/crdd-executor", {
            namedExports: { ...executor, cleanupResources },
          }),
        );
        mocks.push(
          mock.module("@qual-lab/crdd-execution-model", {
            namedExports: { ...executionModel, applyResourceCleanup },
          }),
        );
        const environment = new URL(
          "../../src/lifecycle/environment.ts",
          import.meta.url,
        );
        environment.searchParams.set("probe-recovery", fault);
        const { recoverDockerIsolationProbe } = (await import(
          environment.href
        )) as typeof import("../../src/lifecycle/environment.ts");
        const result = await recoverDockerIsolationProbe(
          recoveryId,
          repository,
          controller.signal,
          {
            windowsDirectory: "C:\\Windows",
            userHomeDirectory: "C:\\Users\\test",
          },
        );
        assert.equal(
          getEventListeners(controller.signal, "abort").length,
          0,
          fault,
        );
        return result;
      } finally {
        for (const substitute of mocks.reverse()) substitute.restore();
      }
    },
  };
}

/**
 * Probe回復は同じOwnerの記録・処置・終端と解放を結ぶ。
 * @responsibility DI完了と記録確定の両方がなければHostを清掃しない。
 * @trace PRL-UT-006
 * @precondition 本番の回復入口と独立した有限のHost・Executor・実行モデルの代役を使う。
 * @stimulus 正常、明示不存在と各単軸の故障・取消。
 * @observation 結果、元参照、処置順と解放回数。
 * @oracle 取得前失敗は後続0、取得後は解放1、失敗結果は同じexact参照を保持。
 * @cleanup 各Promise完了と取消Listener解除。実資源なし。
 * @boundary Probe回復調停。実DI不存在の成立は主張しない。
 */
test("診断回復は対象排他を先に取得し同じOwnerを清掃・解放へ渡す", async () => {
  const normal = fixture("normal");
  const completed = await normal.run();
  assert.equal(completed.status, "recovered");
  assert.equal(completed.recoveryId, null);
  assert.equal(completed.hostCleanupCompleted, true);
  assert.deepEqual(normal.events, [
    "acquire",
    "read",
    "borrow",
    "docker",
    "read",
    "closed",
    "checkpoint",
    "cleanup",
    "release",
  ]);
  const absent = fixture("root_absent");
  assert.equal((await absent.run()).status, "recovered");
  assert.deepEqual(absent.events, [
    "acquire",
    "read",
    "root",
    "cleanup",
    "release",
  ]);
  const releaseUnknown = fixture("root_absent_release_unknown");
  assert.deepEqual(await releaseUnknown.run(), {
    status: "blocked",
    reason: "docker_recovery_host_generation_release_unconfirmed",
    recoveryId: releaseUnknown.recoveryId,
    hostCleanupCompleted: false,
  });
  assert.deepEqual(releaseUnknown.events, absent.events);
  const present = fixture("root_present");
  assert.equal((await present.run()).status, "recovered");
  assert.deepEqual(present.events, [
    "acquire",
    "read",
    "root",
    "borrow",
    "docker",
    "read",
    "closed",
    "checkpoint",
    "cleanup",
    "release",
  ]);
  const unknownRoot = fixture("root_unknown");
  const unknown = await unknownRoot.run();
  assert.equal(unknown.status, "blocked");
  assert.equal(unknown.recoveryId, unknownRoot.recoveryId);
  assert.equal(unknown.hostCleanupCompleted, false);
  assert.deepEqual(unknownRoot.events, [
    "acquire",
    "read",
    "root",
    "borrow",
    "release",
  ]);
  for (const fault of [
    "cancel_before",
    "acquire",
    "acquire_throw",
    "record",
    "purpose",
    "receipt",
    "borrow",
    "owner_lost",
    "docker_throw",
    "missing_closed",
    "invalid_closed",
    "checkpoint",
    "process_unknown",
    "cleanup_unknown",
    "cancel_running",
    "release",
  ]) {
    const current = fixture(fault),
      result = await current.run();
    assert.equal(result.status, "blocked", fault);
    assert.equal(result.recoveryId, current.recoveryId, fault);
    assert.equal(result.hostCleanupCompleted, false, fault);
    const notAcquired = ["cancel_before", "acquire", "acquire_throw"].includes(
      fault,
    );
    assert.equal(
      current.events.filter((event) => event === "release").length,
      notAcquired ? 0 : 1,
      fault,
    );
    assert.equal(
      current.events.includes("cleanup"),
      fault === "release",
      fault,
    );
    if (notAcquired)
      assert.equal(current.events.includes("read"), false, fault);
    if (["record", "purpose", "receipt", "borrow"].includes(fault))
      assert.equal(current.events.includes("docker"), false, fault);
    if (fault === "cancel_running")
      assert.equal(
        current.events.filter((event) => event === "cancel").length,
        1,
      );
  }
});
