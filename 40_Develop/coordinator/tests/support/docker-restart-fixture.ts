/**
 * 再起動の現行Coordinatorと有限の保存・排他・Docker境界を結び付ける。
 * @responsibility 準備と組立てが同じ回復対象を扱う試験の状態と故障注入を分離する。
 * @trace ARCH-000008
 * @boundary Coordinatorの実処理と実行モデル・Host・Executor・Docker Isolationの代役。
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import path from "node:path";
import { mock, type TestContext } from "node:test";
import { isDeepStrictEqual } from "node:util";
import * as dockerIsolation from "@qual-lab/crdd-docker-isolation";
import * as executionModel from "@qual-lab/crdd-execution-model";
import * as executor from "@qual-lab/crdd-executor";
import * as host from "../../src/lifecycle/host.ts";
import { restartRequestIdFixture } from "./contract-assertions.ts";
import { createObservedTestRepositoryEnvironment } from "./repository-environment.ts";
import { createResourceBookFixture } from "./resource-operation.ts";

type DockerRestartCheckpoint = NonNullable<
  executionModel.ExecutionOperationRecord["dockerRestart"]
>;

interface RestartFixtureOptions {
  readonly reverseLockOrder?: boolean;
  readonly alreadyRequested?: boolean;
  readonly onPrepare?: () => void;
  readonly onRelease?: () => void;
  readonly canSave?: (next: DockerRestartCheckpoint) => boolean;
  readonly restart?: (
    request: dockerIsolation.DockerEnvironmentRequest<"restart">,
    settings: dockerIsolation.IsolationSettings,
  ) => Promise<dockerIsolation.DockerEnvironmentResult<"restart">>;
}

let nextFixture = 0;
export const publicationFaults = [
  "publication_unconfirmed",
  "lock_unconfirmed",
  "authorization_changed",
  "publication_then_revoked",
] as const;
/**
 * 再起動の現在Scopeと独立した資源・Host・排他を用意する。
 * @responsibility Coordinatorを実モジュールとして読み込み、各条件のOwner・保存候補・排他の観測を分離する。
 * @trace ERB-IT-014
 * @boundary 再起動準備と有限Reader・Lock・Writer。実Dockerは使用しない。
 */
export async function createDockerRestartFixture(
  t: TestContext,
  options: RestartFixtureOptions = {},
) {
  const first = "a".repeat(64),
    second = "b".repeat(64);
  const token = "docker-task.00000000-0000-4000-8000-aaaaaaaaaaaa";
  const secondToken = "docker-task.00000000-0000-4000-8000-bbbbbbbbbbbb";
  const directory = path.resolve("fixture-root");
  const isolationSettings = Object.freeze({
    userHomeDirectory: directory,
    ...(process.platform === "win32" && { windowsDirectory: directory }),
  });
  const root = createObservedTestRepositoryEnvironment(directory, {
    isolationSettings,
  });
  const expectedHomeDirectory = path.join(
    directory,
    "Qual-Lab",
    "CRDD",
    "ProviderHomes",
  );
  function supplyProviderHomeBase() {
    const key =
      process.platform === "win32" ? "LOCALAPPDATA" : "XDG_STATE_HOME";
    const prior = process.env[key];
    process.env[key] = directory;
    return () => {
      if (prior === undefined) delete process.env[key];
      else process.env[key] = prior;
    };
  }
  let externalCalls = 0;
  if (!options.restart) t.after(() => assert.equal(externalCalls, 0));
  const acquired: string[] = [],
    released: string[] = [],
    events: string[] = [];
  let reads = 0,
    writes = 0,
    rootValid = true,
    ownerLive = true;
  let changeAtRead = false;
  let interruptedPublication = false;
  const resumedPublications: string[] = [];
  let writerFault: (typeof publicationFaults)[number] | null = null;
  const writeFailure = () => {
    if (writerFault === "publication_then_revoked") {
      rootValid = false;
      return { status: "unconfirmed", reason: "publication_unconfirmed" };
    }
    return { status: "unconfirmed", reason: writerFault };
  };
  let acquireFault: string | null = null,
    releaseFault: "false" | "throw" | null = null;
  let initializationFailure: { id: string; descriptorClosed: boolean } | null =
    null;
  const operation = (
    recoveryId: string,
    operationId: string,
    nonce: string,
  ) => ({
    kind: "docker_task" as const,
    recoveryId,
    identitySha256: nonce,
    identityJson: JSON.stringify({
      operationId,
      stableLogicalHomeBindingHash: nonce,
    }),
    phase: "executing",
    outcome: null as Readonly<{ cleanupConfirmed: boolean }> | null,
    lease: "held",
    execution: {
      ownerEffect: "active",
      providerStart: "not_started",
      externalSend: "not_issued",
      sharedWrite: "not_issued",
    },
    resources: createResourceBookFixture(
      `crdd.executor.runtime=${nonce.slice(0, 16)}`,
    ),
    primaryFailure: null,
    dockerRestart: null as DockerRestartCheckpoint | null,
  });
  const tasks = [
    options.reverseLockOrder
      ? operation(token, "OP-123457", second)
      : operation(token, "OP-123456", first),
    options.reverseLockOrder
      ? operation(secondToken, "OP-123456", first)
      : operation(secondToken, "OP-123457", second),
  ];
  const hosts = tasks.map((value) => ({
    kind: "host_operation" as const,
    operationId: JSON.parse(value.identityJson).operationId as string,
    cleanup: "not_requested",
  }));
  let revision = 1;
  let operations = tasks;
  const repository = Object.defineProperty(
    {
      repositoryRoot: directory,
      repositoryBinding: "c".repeat(64),
      revalidate: () => rootValid,
    },
    "root",
    { value: root },
  );
  const acquire = (id: string) => {
    acquired.push(id);
    if (initializationFailure?.id === id)
      return {
        status: "blocked",
        reason: "lock_initialization_failed",
        cleanupConfirmed: false,
        descriptorClosed: initializationFailure.descriptorClosed,
      };
    if (acquireFault === id) throw Error("private acquisition detail");
    return {
      status: "acquired",
      lock: {
        assertLive: () => ownerLive,
        release: () => {
          released.push(id);
          if (released.length === 1) options.onRelease?.();
          if (releaseFault === "throw" && released.length === 1)
            throw Error("private release detail");
          return !(releaseFault === "false" && released.length === 1);
        },
      },
    };
  };
  const currentScope = (id: string) => {
    const members = operations.flatMap((value, index) => {
      const parsed = executionModel.parseDockerTaskRecoveryId(value.recoveryId);
      if (!parsed) throw new Error("fixture_recovery_id");
      if (
        value.phase === "terminal" &&
        value.outcome?.cleanupConfirmed === true &&
        hosts[index]?.cleanup === "confirmed" &&
        value.lease === "released" &&
        value.execution.ownerEffect === "disabled"
      )
        return [];
      return [
        {
          recoveryId: value.recoveryId,
          identitySha256: value.identitySha256,
          home: JSON.parse(value.identityJson)
            .stableLogicalHomeBindingHash as string,
          host: JSON.parse(value.identityJson).operationId as string,
          version: { revision, payloadSha256: "0".repeat(64) },
          hostVersion: { revision: 1, payloadSha256: "1".repeat(64) },
        },
      ];
    });
    const target = members.find((member) => member.recoveryId === id);
    if (!target)
      return { status: "blocked", reason: "scope_conflict" } as const;
    const scopeSha256 = createHash("sha256")
      .update(
        JSON.stringify(
          members.map(({ recoveryId, identitySha256, home, host }) => ({
            recoveryId,
            identitySha256,
            home,
            host,
          })),
        ),
      )
      .digest("hex");
    return {
      status: "observed" as const,
      requestId: restartRequestIdFixture(
        repository.repositoryBinding,
        target.identitySha256,
        id,
        scopeSha256,
      ),
      scopeSha256,
      members,
      unresolved: false,
      checkpoint:
        operations.find((value) => value.recoveryId === id)?.dockerRestart ??
        null,
    };
  };
  if (options.alreadyRequested) {
    const current = currentScope(token);
    assert.equal(current.status, "observed");
    const task = tasks[0];
    assert.ok(task);
    task.dockerRestart = {
      requestId: current.requestId,
      scopeSha256: current.scopeSha256,
      request: "unknown",
      cleanup: "pending",
      result: null,
    };
  }
  type StorageInput = ReturnType<typeof host.recoveryStorageInput>;
  const assertStorage = (storage: StorageInput) => {
    assert.ok(storage);
    assert.equal(storage.purpose, "recovery");
    assert.equal(storage.root.directory, directory);
    assert.equal(storage.revalidate(), rootValid);
  };
  const hostBoundary = {
    ...host,
    borrowCoordinatorRecoveryRepository: (candidate: unknown) =>
      candidate === root && rootValid ? repository : null,
    poisonExecutionProcessAfterCleanupUnknown: () =>
      events.push("process-poisoned"),
    acquireHostOperationLock: (
      candidate: unknown,
      id: string,
      confirmedDirectory: string,
    ) => {
      assert.equal(candidate, root);
      assert.equal(confirmedDirectory, directory);
      assert.ok(hosts.some((entry) => entry.operationId === id));
      return acquire(`host:${id}`);
    },
  };
  const storageBoundary = {
    ...executionModel,
    observeWorkMaintenanceStorage: (storage: StorageInput) => {
      assertStorage(storage);
      return "work";
    },
    inspectWorkDockerRestartScope: (
      storage: StorageInput,
      id: string,
      mode?: "prepare",
    ) => {
      assertStorage(storage);
      if (mode === "prepare") options.onPrepare?.();
      reads++;
      if (changeAtRead && reads >= 2) revision++;
      if (interruptedPublication && mode === "prepare")
        return { status: "recovery_required" };
      return currentScope(id);
    },
    resumeWorkDockerRestartCheckpoint: (
      storage: StorageInput,
      id: string,
      ownerCurrent: () => boolean,
    ) => {
      assertStorage(storage);
      assert.equal(id, token);
      assert.equal(ownerCurrent(), true);
      resumedPublications.push(id);
      return writeFailure();
    },
    saveWorkDockerRestartCheckpoint: (
      storage: StorageInput,
      id: string,
      before: ReturnType<typeof currentScope>,
      next: DockerRestartCheckpoint,
      assertOwner: () => boolean,
    ) => {
      assertStorage(storage);
      if (!assertOwner()) return { status: "blocked" };
      const actual = currentScope(id);
      if (!isDeepStrictEqual(before, actual)) return { status: "blocked" };
      writes++;
      if (writerFault) return writeFailure();
      if (options.canSave && !options.canSave(next))
        return { status: "unconfirmed", reason: "publication_unconfirmed" };
      const checkpoint = structuredClone(next);
      operations = operations.map((value) =>
        value.recoveryId === id
          ? { ...value, dockerRestart: checkpoint }
          : value,
      );
      revision++;
      return { status: "saved", checkpoint, scope: currentScope(id) };
    },
  };
  const environmentUrl = new URL(
    "../../src/lifecycle/environment.ts",
    import.meta.url,
  );
  environmentUrl.searchParams.set("restart-preparation", String(++nextFixture));
  const substitutions: ReturnType<typeof mock.module>[] = [];
  let environment: typeof import("../../src/lifecycle/environment.ts");
  try {
    substitutions.push(
      mock.module(
        new URL("../../src/lifecycle/host.ts", import.meta.url).href,
        {
          namedExports: hostBoundary,
        },
      ),
    );
    substitutions.push(
      mock.module(import.meta.resolve("@qual-lab/crdd-executor"), {
        namedExports: {
          ...executor,
          acquireProviderHomeLock: (
            home: string,
            actualDirectory: string | null,
          ) => {
            assert.equal(actualDirectory, expectedHomeDirectory);
            assert.ok(home === first || home === second);
            assert.deepEqual(
              executor.readProviderHomeLockRequest(home, actualDirectory),
              {
                directory: expectedHomeDirectory,
                name: `executor.provider-home.${home}.lock`,
                identity: `provider-home:${home}`,
              },
            );
            return acquire(`home:${home}`);
          },
        },
      }),
    );
    substitutions.push(
      mock.module(import.meta.resolve("@qual-lab/crdd-execution-model"), {
        namedExports: storageBoundary,
      }),
    );
    substitutions.push(
      mock.module(import.meta.resolve("@qual-lab/crdd-docker-isolation"), {
        namedExports: {
          ...dockerIsolation,
          restartDockerEnvironment: (
            request: dockerIsolation.DockerEnvironmentRequest<"restart">,
            settings: dockerIsolation.IsolationSettings,
          ) => {
            externalCalls++;
            if (!options.restart) throw Error("fixture_unexpected_restart");
            assert.equal(request.mode, "restart");
            assert.deepEqual(settings, isolationSettings);
            return options.restart(request, settings);
          },
        },
      }),
    );
    environment = await import(environmentUrl.href);
  } finally {
    for (const substitution of substitutions.reverse()) substitution.restore();
  }
  const api = {
    async execute(
      ...args: Parameters<typeof environment.executeDockerRestartForRecovery>
    ) {
      const restore = supplyProviderHomeBase();
      try {
        return await environment.executeDockerRestartForRecovery(...args);
      } finally {
        restore();
      }
    },
    prepare(...args: Parameters<typeof environment.prepareDockerRestart>) {
      const restore = supplyProviderHomeBase();
      try {
        return environment.prepareDockerRestart(...args);
      } finally {
        restore();
      }
    },
    verify: environment.verifyDockerRestartPreparation,
    persist: environment.persistDockerRestartCheckpoint,
    release: environment.releaseDockerRestartPreparation,
    finalize: environment.finalizeDockerRestartPreparation,
  };
  return {
    api,
    root,
    token,
    secondToken,
    currentScope,
    acquired,
    released,
    events,
    resumedPublications,
    repository,
    hosts,
    get operations() {
      return operations;
    },
    get writes() {
      return writes;
    },
    set rootValid(value: boolean) {
      rootValid = value;
    },
    set ownerLive(value: boolean) {
      ownerLive = value;
    },
    set changeAtRead(value: boolean) {
      changeAtRead = value;
    },
    set interruptedPublication(value: boolean) {
      interruptedPublication = value;
    },
    set writerFault(value: typeof writerFault) {
      writerFault = value;
    },
    set releaseFault(value: typeof releaseFault) {
      releaseFault = value;
    },
    set initializationFailure(value: typeof initializationFailure) {
      initializationFailure = value;
    },
    set acquireFault(value: string | null) {
      acquireFault = value;
    },
  };
}
