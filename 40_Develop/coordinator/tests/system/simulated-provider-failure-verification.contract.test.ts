/**
 * coordinator:system:simulated-provider-failure-verificationの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility 固定Probeの技術失敗を受けたCoordinatorのHost記録・清掃・公開結果を、公開Executorと公開Docker Isolation入口の代役で検証する。
 * @trace EST-ST-005
 * @level ST
 * @scope 模擬Providerの固定技術失敗、公開結果、回収
 * @boundary EST-ST-005=System/E2E: 診断入口→Executor／Docker隔離の代役→回復・終了結果。実Dockerの四失敗は固定Worker回復Matrixで別に検証する。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import test, { mock } from "node:test";
import type {
  IsolationCallbacks,
  IsolationExecution,
  IsolationExecutionResult,
  IsolationRequest,
  PreparedIsolation,
  ResourceSnapshot,
} from "@qual-lab/crdd-docker-isolation";
import type { CompletionResult } from "@qual-lab/crdd-executor";
import { createHostNamespaceFixture } from "../support/recovery-repository.ts";
import {
  requireTestIsolationSettings,
  testEnvironmentOf,
} from "../support/repository-environment.ts";

/**
 * 固定シナリオごとの隔離の技術理由と、Coordinatorが公開する期待理由。
 * @trace EST-ST-005
 * @invariant 任意の故障条件を追加せず、固定Worker回復Matrixと同じ名前の四profileを独立した期待値で確認する。
 */
const FAILURE_SCENARIOS = Object.freeze([
  Object.freeze([
    "timeout",
    "docker_isolation_probe_timeout",
    "executor_probe_deadline_exceeded",
  ] as const),
  Object.freeze([
    "output_limit",
    "docker_isolation_probe_output_too_large",
    "executor_probe_output_limit_exceeded",
  ] as const),
  Object.freeze([
    "invalid_output",
    "docker_isolation_probe_invalid_output",
    "docker_isolation_probe_invalid_output",
  ] as const),
  Object.freeze([
    "nonzero_exit",
    "docker_isolation_probe_failed",
    "executor_probe_execution_envelope_invalid",
  ] as const),
]);

/** 技術失敗profileごとのDocker Isolation公開結果の観測。 */
type Scenario = (typeof FAILURE_SCENARIOS)[number][0];

const isolation = await import("@qual-lab/crdd-docker-isolation");
let scenario: Scenario | null = null;
const owners = new WeakMap<object, IsolationRequest>();

/**
 * 公開の準備入口の代役。要求を保持し未発行Snapshotを返す。
 * @responsibility 要求の検査はDocker Isolationの試験が所有する。
 * @trace EST-ST-005
 */
function prepareIsolation(request: IsolationRequest): PreparedIsolation {
  const resources: ResourceSnapshot = Object.freeze({
    resources: Object.freeze(
      request.resources.map((resource) =>
        Object.freeze({
          key: resource.key,
          identity: Object.freeze({
            kind: resource.kind,
            dockerId: null,
            name: resource.name,
            ownershipLabel: resource.ownershipLabel,
          }),
          request: "not_issued" as const,
          configuration: Object.freeze({
            image: resource.kind === "container" ? resource.image : null,
            command: null,
            environmentNames: null,
            mounts: null,
            networks: null,
            internal: null,
          }),
        }),
      ),
    ),
  });
  const prepared = { resources };
  owners.set(prepared, request);
  return prepared;
}

/**
 * 公開の実行入口の代役。作成・実行を通知し、選んだ技術失敗の観測を返して回収を確認済みで閉じる。
 * @responsibility 失敗の分類はExecutorの実装、物理実行と回収はDocker Isolationの試験が所有する。
 * @trace EST-ST-005
 */
function executeIsolation(
  prepared: PreparedIsolation,
  callbacks: IsolationCallbacks = {},
): IsolationExecution {
  const request = owners.get(prepared);
  assert.ok(request && scenario);
  const fault = scenario;
  const completion = (async (): Promise<IsolationExecutionResult> => {
    let resources = prepared.resources;
    for (const step of request.steps) {
      await callbacks.onSubmitting?.(step);
      if (step.action === "create") {
        resources = Object.freeze({
          resources: resources.resources.map((resource) =>
            resource.key === step.resource
              ? {
                  ...resource,
                  request: "issued" as const,
                  identity: { ...resource.identity, dockerId: "a".repeat(64) },
                }
              : resource,
          ),
        });
        await callbacks.onCreated?.(step, resources);
      } else if (step.action === "run") {
        const observation = {
          status:
            fault === "nonzero_exit"
              ? 7
              : fault === "invalid_output"
                ? 0
                : null,
          signal: null,
          stdout: fault === "invalid_output" ? "not-json\n" : "",
          stderr: "",
          outputExceeded: fault === "output_limit",
        };
        callbacks.onObserved?.(step, {
          observation,
          elapsedMs: 1,
          errorCode:
            fault === "timeout"
              ? "ETIMEDOUT"
              : fault === "output_limit"
                ? "ENOBUFS"
                : null,
          classification: {
            category: "completed",
            stdoutBytes: Buffer.byteLength(observation.stdout),
            stderrBytes: 0,
          },
          exitClass: observation.status === 0 ? "zero" : "one",
        } as Parameters<NonNullable<IsolationCallbacks["onObserved"]>>[1]);
      }
    }
    const observations = Object.freeze(
      resources.resources.map((resource) =>
        Object.freeze({ key: resource.key, observation: "absent" as const }),
      ),
    );
    await callbacks.onResourcesClosed?.(resources, observations);
    return Object.freeze({
      failure: null,
      resources,
      cancellationRequested: false,
      processTerminationConfirmed: true,
      notificationDeliveryConfirmed: true,
      callbackRegistrationReleased: true,
      cleanup: Object.freeze({
        confirmed: true,
        configCleanupConfirmed: true,
        observations,
      }),
    });
  })();
  return Object.freeze({
    completion,
    cancel: async () =>
      Object.freeze({
        cancellationRequested: true,
        processTerminationObserved: true,
      }),
  });
}

mock.module(
  new URL(import.meta.resolve("@qual-lab/crdd-docker-isolation")).href,
  {
    namedExports: { ...isolation, prepareIsolation, executeIsolation },
  },
);
const { createExecutor } = await import("@qual-lab/crdd-executor");
const { createDoctorIsolationOperation, runDockerIsolationProbe } =
  await import("../../src/lifecycle/environment.ts");
const { SIMULATED_PROVIDER_FAILURE_SCENARIOS } = await import(
  "./manual/verify-simulated-provider-failures.ts"
);

/**
 * 検証器の対象が固定された四つの技術失敗であることを確認する。
 *
 * @responsibility 固定シナリオ名と、各シナリオの期待理由を照合する。
 * @trace EST-ST-005
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 独立した四つの期待値とシナリオの表を比較する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary EST-ST-005=Direct Boundary: coordinator Test Source→対象契約
 */
test("模擬Providerの失敗検証は四つの固定シナリオと期待理由を使う", () => {
  assert.deepEqual(
    SIMULATED_PROVIDER_FAILURE_SCENARIOS,
    FAILURE_SCENARIOS.map(([name, , expectedPublicReason]) => [
      name,
      expectedPublicReason,
    ]),
  );
});

/**
 * 固定Probeの技術失敗をHost記録の回収・清掃と公開結果へ写す。
 *
 * @responsibility 旧手動検証器のCoordinator側の事後条件（理由・Host清掃・回復参照・Effect表示・Root不存在）を所有する。
 * @trace EST-ST-005
 * @precondition 公開Executorを実際に使い、Docker Isolationの公開入口だけを有限代役にする。
 * @stimulus 四つの技術失敗profileを一つずつ注入する。
 * @observation 公開Executorの完了理由と技術事実、公開結果、fakeProviderLifecycleの各表示、操作Rootの存在。
 * @oracle Executorの完了理由が各profileの期待理由と一致し、Coordinatorは同じ技術事実のlifecycle理由でblocked、Host清掃済み、回復参照なし、実Providerの準備完了を主張しない。
 * @cleanup Host清掃は検証対象。fixtureのRepositoryはTestContextで回収する。
 * @boundary EST-ST-005=Related 2 Blocks: Coordinator→公開Executor→Docker Isolation公開入口の代役。実Dockerの成立はExecutorの手動検証が所有し、本試験は主張しない。
 */
test("模擬Providerの技術失敗はHost清掃済みのblockedへ写し実Provider準備を主張しない", async (t) => {
  for (const [
    name,
    expectedReason,
    expectedPublicReason,
  ] of FAILURE_SCENARIOS) {
    scenario = name;
    const fixture = createHostNamespaceFixture(t);
    const owned = createDoctorIsolationOperation(
      testEnvironmentOf(fixture.input.root),
    );
    let completed: CompletionResult<"isolation_probe"> | null = null;
    try {
      const result = await runDockerIsolationProbe(
        owned,
        undefined,
        (request, options) => {
          const executor = createExecutor(request, options);
          if (!executor) return null;
          // 公開Executorの完了結果だけを観測し、開始・取消は元のExecutorへ委ねる。
          return Object.freeze({
            kind: executor.kind,
            start: (input: Parameters<typeof executor.start>[0]) => {
              const started = executor.start(input);
              if (started.status !== "started") return started;
              return Object.freeze({
                ...started,
                completion: started.completion.then((value) => {
                  completed = value;
                  return value;
                }),
              });
            },
            cancel: () => executor.cancel(),
          }) as typeof executor;
        },
        requireTestIsolationSettings(),
      );
      const outcome = completed as CompletionResult<"isolation_probe"> | null;
      assert.ok(outcome?.facts, name);
      // 技術失敗の固定理由はExecutorの完了結果が持ち、Coordinatorはより具体的なlifecycle理由を公開する。
      assert.equal(outcome.reason, expectedReason, name);
      assert.equal(outcome.facts.isolation.reason, expectedReason, name);
      assert.equal(outcome.facts.lifecycleReason, expectedPublicReason, name);
      assert.equal(result.status, "blocked", name);
      assert.equal(result.reason, expectedPublicReason, name);
      assert.equal(result.hostCleanupCompleted, true, name);
      assert.equal(result.retainOperationDirectories, false, name);
      assert.equal(result.recoveryId, null, name);
      assert.equal(result.manualRecoveryRequired, false, name);
      assert.equal(result.cleanup, "confirmed", name);
      assert.equal(result.fakeProviderLifecycle.status, "blocked", name);
      assert.equal(
        result.fakeProviderLifecycle.diagnosticDockerContainerEffectIssued,
        true,
        name,
      );
      assert.equal(
        result.fakeProviderLifecycle.diagnosticFilesystemEffectIssued,
        true,
        name,
      );
      assert.equal(
        result.fakeProviderLifecycle.providerNetworkEffectIssued,
        false,
        name,
      );
      assert.equal(
        result.fakeProviderLifecycle.runtimeAuthorityIssued,
        false,
        name,
      );
      assert.equal(
        result.fakeProviderLifecycle.operationCapabilityIssued,
        false,
        name,
      );
      assert.equal(
        result.fakeProviderLifecycle.realProviderReadiness,
        false,
        name,
      );
      assert.equal(fs.existsSync(owned.root), false, name);
    } finally {
      scenario = null;
    }
  }
});
