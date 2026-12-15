/**
 * Coordinatorの回復照会・修復保持の公開APIを検証する。
 *
 * @packageDocumentation
 * @responsibility 実際の照会と修復・保持APIで、回復参照の照合と公開情報の限定を確かめる。管理CLIの検証はcrdd-serverが所有する。
 * @trace ERB-IT-014
 * @level IT
 * @scope coordinator、docker、recovery
 * @boundary ERB-IT-014=Related 2 Blocks: 公開API・照会と、回復の保存・処置Ownerの境界。
 */
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import * as executionModel from "@qual-lab/crdd-execution-model";
import * as repairOperations from "../../src/lifecycle/environment.ts";
import * as recoveryHost from "../../src/lifecycle/host.ts";
import { createObservedTestRepositoryEnvironment } from "../support/repository-environment.ts";

const recoveryId = "docker-task.11111111-2222-4333-8444-555555555555";
const repairId = `docker-repair.${"a".repeat(64)}.${"b".repeat(64)}`;
const otherRepairId = `docker-repair.${"c".repeat(64)}.${"d".repeat(64)}`;
const repairConfirmations = [
  "finalCheckpointConfirmed",
  "outcomeConfirmed",
  "retentionConfirmed",
  "completionConfirmed",
  "operationCleanupConfirmed",
] as const;

/**
 * 保存観測の公開面と失敗分類を有限Readerで反証する。
 * @responsibility 四種のexact参照、読取り失敗、取消、非秘密投影を確認する。
 * @trace ERB-IT-014
 * @precondition 現行の照会Ownerへ有限の保存観測を接続する。
 * @stimulus 一致・欠測・重複・読取り失敗・ロック解放不明・旧形式の参照・取消を与える。
 * @observation 公開結果、元の参照と読取り先への到達回数。
 * @oracle 不明を不在へ畳まず、保存情報を実資源観測へ昇格しない。
 * @cleanup モジュール代役を解除する。実AI・Docker・保持物・保存Fileを操作しない。
 * @boundary 回復照会Ownerと保存Reader。
 */
test("回復照会はTask・Repair・HostとProbe用途の保存観測を分離し処置を発行しない", async (t) => {
  const probeId = "host-operation.OP-654321";
  const task = {
    kind: "docker_task",
    recoveryId,
    phase: "terminal",
    identityJson: "PRIVATE",
    lease: "held",
    outcome: null,
    resources: {
      checkpoints: [
        {
          key: "provider",
          submission: "intent_saved",
          observation: "unknown",
          privateValue: "PRIVATE",
        },
      ],
    },
    privateValue: "PRIVATE",
  };
  const repair = {
    kind: "docker_repair",
    phase: "awaiting_disposition",
    disposition: "pending_human_decision",
    outcome: null,
  } as const;
  const host = {
    kind: "host_operation",
    operationId: "OP-123456",
    resources: null,
    recoveryId: "host-operation.OP-123456",
    phase: "preparing",
    cleanup: "not_requested",
    tmpIdentity: { dev: "PRIVATE", ino: "PRIVATE", birthtimeNs: "PRIVATE" },
  };
  const probeRecord = {
    ...host,
    operationId: "OP-654321",
    recoveryId: probeId,
    purpose: "isolation_probe",
    resources: {
      checkpoints: [
        {
          key: "probe",
          submission: "intent_saved",
          observation: "unknown",
          privateValue: "PRIVATE",
        },
      ],
      snapshot: { privateValue: "PRIVATE" },
    },
  };
  let records: Array<
    Record<string, unknown> & { kind: string; recoveryId: string }
  > = [task, host, probeRecord];
  let reads = 0;
  let unavailable = false,
    release = true,
    throws = false,
    probeFailure = false;
  let layout: "empty" | "unknown" | undefined;
  let abortDuringRead: AbortController | null = null;
  const objectiveRecoveryId = `work-write.${"c".repeat(64)}`;
  let workWriteRecord: Record<string, unknown> | null = null;
  let repairObservation: ReturnType<
    typeof executionModel.readWorkDockerRepairRecovery
  > = {
    status: "recorded",
    record: repair,
  };
  const readTechnical = (repository: unknown, id: string, kind: string) => {
    assert.equal(repository, storage);
    if (layout) return { status: "not_work_storage" };
    reads++;
    abortDuringRead?.abort();
    if (throws || (id === probeId && probeFailure)) throw Error("PRIVATE");
    if (unavailable || !release)
      return { status: "unconfirmed", lockReleased: release };
    const matching = records.filter(
      (record) => record.kind === kind && record.recoveryId === id,
    );
    if (matching.length === 0) return { status: "missing" };
    if (matching.length !== 1)
      return { status: "unconfirmed", lockReleased: true };
    return {
      status: "recorded",
      record: matching[0],
      ...(kind === "docker_task" && { hostCleanup: "not_requested" }),
    };
  };
  const storage = Object.freeze({ root: { directory: "fixture-only" } });
  const rootCapability = Object.freeze({});
  const borrowed = Object.freeze({});
  const directory = path.resolve("synthetic-recovery-root");
  let borrows = 0;
  const effects: string[] = [];
  const rejectEffect = (name: string) => () => {
    effects.push(name);
    throw Error("unexpected_recovery_effect");
  };
  const readers = {
    readWorkWriteRecovery: (repository: unknown, id: string) => {
      assert.equal(repository, storage);
      assert.equal(id, objectiveRecoveryId);
      abortDuringRead?.abort();
      return workWriteRecord ?? { status: "missing" };
    },
    readWorkHostRecovery: (repository: unknown, id: string) =>
      readTechnical(repository, id, "host_operation"),
    readWorkDockerRecovery: (repository: unknown, id: string) =>
      readTechnical(repository, id, "docker_task"),
    readWorkDockerRepairRecovery: (
      repository: unknown,
      id: string,
    ): typeof repairObservation => {
      assert.equal(repository, storage);
      assert.equal(id, repairId);
      reads++;
      return repairObservation;
    },
    observeWorkMaintenanceStorage: (repository: unknown) => {
      assert.equal(repository, storage);
      assert.ok(layout);
      abortDuringRead?.abort();
      return layout;
    },
  };
  const modelMock = t.mock.module(
    import.meta.resolve("@qual-lab/crdd-execution-model"),
    {
      namedExports: {
        ...executionModel,
        ...readers,
        prepareWorkMaintenanceStorage: rejectEffect("prepare"),
        saveWorkDockerRepair: rejectEffect("repair"),
        resumeWorkDockerRepair: rejectEffect("resume"),
      },
    },
  );
  const hostMock = t.mock.module(
    import.meta.resolve("../../src/lifecycle/host.ts"),
    {
      namedExports: {
        ...recoveryHost,
        borrowCoordinatorRecoveryRepository: (
          actual: unknown,
          confirmedDirectory: unknown,
        ) => {
          assert.equal(actual, rootCapability);
          assert.equal(confirmedDirectory, directory);
          borrows++;
          return borrowed;
        },
        recoveryStorageInput: (actual: unknown) => {
          assert.equal(actual, borrowed);
          return storage;
        },
      },
    },
  );
  let query: typeof import("../../src/lifecycle/query.ts");
  try {
    query = await import(
      new URL(
        "../../src/lifecycle/query.ts?recovery-observation",
        import.meta.url,
      ).href
    );
  } finally {
    hostMock.restore();
    modelMock.restore();
  }
  const read = (id: string, signal = new AbortController().signal) =>
    query.readRecordedRecovery(id, rootCapability, signal, directory);
  const workWrite = {
    status: "recorded",
    lockCount: 1,
    gitIgnoreRecoveryRequired: false,
  };
  for (const [recorded, projected] of [
    [
      {
        objectiveAdmission: {
          kind: "objective-admission",
          objectiveId: "objective-a",
          workspaceId: "direct",
        },
      },
      {
        objectiveAdmission: {
          objectiveId: "objective-a",
          workspaceId: "direct",
        },
      },
    ],
    [
      {
        objectiveControl: {
          kind: "objective-control",
          objectiveId: "objective-a",
          publication: {
            workspaceId: "direct",
            state: "paused",
            generation: "PRIVATE",
            first: { taskId: "PRIVATE", attemptId: "PRIVATE" },
          },
        },
      },
      {
        objectiveControl: {
          objectiveId: "objective-a",
          workspaceId: "direct",
          intendedState: "paused",
        },
      },
    ],
    [
      {
        objectiveControl: {
          kind: "objective-control",
          objectiveId: "objective-a",
        },
      },
      { objectiveControl: { objectiveId: "objective-a" } },
    ],
  ]) {
    workWriteRecord = { ...workWrite, ...recorded };
    const result = read(objectiveRecoveryId);
    assert.equal(result.observationState, "recorded");
    assert.equal(result.recoveryId, objectiveRecoveryId);
    assert.equal(result.dockerResourcesObserved, false);
    assert.deepEqual(result.record, {
      kind: "work_write",
      lockCount: 1,
      gitIgnoreRecoveryRequired: false,
      ...projected,
    });
  }
  abortDuringRead = new AbortController();
  const cancelledObjectiveRead = read(
    objectiveRecoveryId,
    abortDuringRead.signal,
  );
  assert.equal(
    cancelledObjectiveRead.reason,
    "coordinator_recovery_observation_cancelled",
  );
  assert.equal(cancelledObjectiveRead.record, null);
  abortDuringRead = null;
  assert.equal(reads, 0);
  for (const id of [recoveryId, repairId, probeId, host.recoveryId]) {
    const result = read(id);
    assert.equal(result.observationState, "recorded");
    assert.equal(result.recoveryId, id);
    assert.equal(result.dockerResourcesObserved, false);
    assert.equal(Object.hasOwn(result, "contract"), false);
    assert.doesNotMatch(
      JSON.stringify(result),
      /PRIVATE|hostPaths|identityJson|root/,
    );
  }
  assert.equal(reads, 4);
  const repairResult = read(repairId);
  assert.equal(repairResult.recoveryId, repairId);
  assert.equal(repairResult.lockReleased, true);
  assert.deepEqual(repairResult.record, { ...repair, resources: null });
  for (const [observation, expected, lockReleased] of [
    [{ status: "missing" }, "not_recorded", true],
    [{ status: "unconfirmed", lockReleased: false }, "unknown", false],
  ] as const) {
    const readsBeforeRepair: number = reads;
    repairObservation = observation;
    const result = read(repairId);
    assert.equal(result.observationState, expected);
    assert.equal(result.recoveryId, repairId);
    assert.equal(result.record, null);
    assert.equal(result.lockReleased, lockReleased);
    assert.equal(result.dockerResourcesObserved, false);
    assert.equal(reads, readsBeforeRepair + 1);
  }
  const hostResult = read(host.recoveryId);
  assert.equal(hostResult.record?.kind, "host_operation");
  assert.equal(hostResult.record.hostCleanup, "not_requested");
  assert.equal(hostResult.record.resources, null);
  const probeHost = read(probeId);
  assert.equal(probeHost.observationState, "recorded");
  assert.equal(probeHost.recoveryId, probeId);
  assert.equal(probeHost.record?.kind, "host_operation");
  assert.deepEqual(probeHost.record.resources, [
    { key: "probe", submission: "intent_saved", observation: "unknown" },
  ]);
  assert.doesNotMatch(
    JSON.stringify(probeHost),
    /PRIVATE|snapshot|identity|root/,
  );
  const saved = JSON.stringify(records);
  records = [];
  assert.equal(read(host.recoveryId).observationState, "not_recorded");
  assert.equal(read(recoveryId).observationState, "not_recorded");
  records = [task, task];
  assert.equal(read(recoveryId).observationState, "unknown");
  records = [host, host];
  assert.equal(read(host.recoveryId).observationState, "unknown");
  records = [task];
  unavailable = true;
  assert.equal(read(recoveryId).observationState, "unknown");
  unavailable = false;
  layout = "unknown";
  const missing = read(host.recoveryId);
  assert.equal(missing.observationState, "unknown");
  assert.equal(missing.record, null);
  assert.equal(missing.lockReleased, true);
  assert.equal(missing.dockerResourcesObserved, false);
  layout = "empty";
  assert.equal(read(host.recoveryId).observationState, "not_recorded");
  abortDuringRead = new AbortController();
  assert.equal(
    read(host.recoveryId, abortDuringRead.signal).reason,
    "coordinator_recovery_observation_cancelled",
  );
  abortDuringRead = null;
  layout = undefined;
  release = false;
  const beforeUnreleased = reads;
  const unreleased = read(recoveryId);
  assert.equal(unreleased.observationState, "unknown");
  assert.equal(unreleased.recoveryId, recoveryId);
  assert.equal(unreleased.record, null);
  assert.equal(unreleased.dockerResourcesObserved, false);
  assert.equal(unreleased.lockReleased, false);
  assert.equal(reads, beforeUnreleased + 1);
  release = true;
  throws = true;
  assert.equal(read(recoveryId).observationState, "unknown");
  throws = false;
  probeFailure = true;
  assert.equal(read(probeId).observationState, "unknown");
  probeFailure = false;
  records = [{ ...task, identityJson: "PRIVATE" }, host];
  const taskResult = read(recoveryId);
  assert.equal(taskResult.observationState, "recorded");
  assert.equal(taskResult.record?.kind, "docker_task");
  assert.equal(taskResult.record.hostCleanup, "not_requested");
  assert.doesNotMatch(JSON.stringify(taskResult), /PRIVATE|identityJson|root/u);
  const before = reads;
  const borrowsBeforeRejections = borrows;
  for (const id of [
    "invalid",
    "docker-task.invalid",
    "docker-repair.invalid",
    "host.invalid",
    "host-operation.invalid",
    "host-operation.OP-12345",
    "host-operation.OP-123456.extra",
    `host.crdd-coordinator-doctor-fixture.12345678-1234-4234-8234-123456789abc.${"a".repeat(64)}`,
    `docker.crdd-coordinator-doctor-fixture.12345678-1234-4234-8234-123456789abc.22345678-1234-4234-8234-123456789abc.${"a".repeat(64)}`,
  ])
    assert.equal(read(id).reason, "coordinator_recovery_id_invalid");
  assert.equal(reads, before);
  const cancelled = new AbortController();
  cancelled.abort();
  assert.equal(
    read(recoveryId, cancelled.signal).reason,
    "coordinator_recovery_observation_cancelled",
  );
  assert.equal(reads, before);
  let customGetterCalls = 0;
  const invalidSignal = Object.defineProperty(
    new AbortController().signal,
    "aborted",
    {
      get() {
        customGetterCalls++;
        throw Error("unexpected_custom_aborted_getter");
      },
    },
  );
  assert.equal(
    read(recoveryId, invalidSignal).reason,
    "coordinator_recovery_signal_invalid",
  );
  assert.equal(customGetterCalls, 0);
  assert.equal(borrows, borrowsBeforeRejections);
  assert.equal(reads, before);
  records = [task];
  abortDuringRead = new AbortController();
  const cancelledTask = read(recoveryId, abortDuringRead.signal);
  assert.equal(
    cancelledTask.reason,
    "coordinator_recovery_observation_cancelled",
  );
  assert.equal(cancelledTask.recoveryId, recoveryId);
  assert.equal(cancelledTask.record, null);
  assert.equal(cancelledTask.dockerResourcesObserved, false);
  assert.equal(reads, before + 1);
  assert.equal(JSON.stringify([task, host, probeRecord]), saved);
  assert.equal(effects.length, 0);
});

/**
 * 修復の公開投影は内部保存の詳細を返さない。
 * @responsibility 同じ修復参照の確認値だけを公開し、別参照の結果を拒否することを確かめる。
 * @trace ERB-IT-014
 * @precondition 合成した修復結果を現行の投影関数へ渡す。
 * @stimulus 一次失敗、同じ参照の成功、別の参照の成功を渡す。
 * @observation 結果のキー、理由、元参照、確認値。
 * @oracle 内部情報を公開せず、別参照の成功を元参照へ付け替えない。
 * @cleanup 保存や外部処置は発行しない。
 * @boundary ERB-IT-014=Related 2 Blocks: 修復Owner→公開投影。
 */
test("修復の公開投影は内部保存checkpointを返さない", () => {
  const ownerFailure = {
    status: "blocked",
    reason: "primary_fixture_failure",
    recoveryId: repairId,
    finalCheckpointConfirmed: false,
    outcomeConfirmed: false,
    retentionConfirmed: false,
    retentionReviewAfter: null,
    completionConfirmed: false,
    operationCleanupConfirmed: false,
    publicationEvidence: { private: "PRIVATE_FIXTURE_DETAIL" },
    checkpoints: ["PRIVATE_FIXTURE_DETAIL"],
  } as const;
  const value = repairOperations.projectDockerRepairObservation(
    ownerFailure,
    null,
  );
  assert.deepEqual(
    Object.keys(value).sort(),
    [
      "status",
      "reason",
      "recoveryId",
      "retentionReviewAfter",
      ...repairConfirmations,
    ].sort(),
  );
  assert.equal(value.reason, "primary_fixture_failure");
  assert.equal(value.recoveryId, repairId);
  assert.doesNotMatch(JSON.stringify(value), /PRIVATE_FIXTURE_DETAIL/u);

  const ownerSuccess = {
    ...ownerFailure,
    status: "observed",
    reason: "docker_repair_recovered",
    finalCheckpointConfirmed: true,
    outcomeConfirmed: true,
    retentionConfirmed: true,
    retentionReviewAfter: "2026-11-01T00:00:00.000Z",
    completionConfirmed: true,
    operationCleanupConfirmed: true,
  } as const;
  const matching = repairOperations.projectDockerRepairObservation(
    ownerSuccess,
    repairId,
  );
  assert.deepEqual(matching, {
    status: "observed",
    reason: "docker_repair_recovered",
    recoveryId: repairId,
    finalCheckpointConfirmed: true,
    outcomeConfirmed: true,
    retentionConfirmed: true,
    retentionReviewAfter: ownerSuccess.retentionReviewAfter,
    completionConfirmed: true,
    operationCleanupConfirmed: true,
  });
  assert.doesNotMatch(JSON.stringify(matching), /PRIVATE_FIXTURE_DETAIL/u);
  const mismatch = repairOperations.projectDockerRepairObservation(
    { ...ownerSuccess, recoveryId: otherRepairId, workRecoveryId: recoveryId },
    repairId,
  );
  assert.equal(mismatch.recoveryId, repairId);
  assert.equal(mismatch.status, "blocked");
  assert.equal(mismatch.reason, "docker_repair_boundary_unavailable");
  for (const key of repairConfirmations) assert.equal(mismatch[key], false);
  assert.equal(mismatch.retentionReviewAfter, null);
  assert.equal(Object.hasOwn(mismatch, "workRecoveryId"), false);
  assert.equal(JSON.stringify(mismatch).includes(otherRepairId), false);
  assert.doesNotMatch(JSON.stringify(mismatch), /PRIVATE_FIXTURE_DETAIL/u);
  assert.deepEqual(Object.keys(mismatch).sort(), Object.keys(value).sort());
});

/**
 * 修復・保持の正式入口は下位が返した別参照の成功を拒否する。
 * @responsibility 公開入口から実投影へ元参照を渡し、用途・環境・取消を下位へ搬送することを確かめる。
 * @trace ERB-IT-014
 * @precondition 現行APIと有限の修復Ownerを使う。
 * @stimulus 修復Ownerが別操作の成功を返す。
 * @observation 元ID、公開確認値、Ownerに渡した引数。
 * @oracle 元IDのblocked・全確認falseとなり、別IDを公開しない。
 * @cleanup モジュール代役を解除する。Docker・保存・外部AIなし。
 * @boundary ERB-IT-014=Related 2 Blocks: API→修復Owner→公開投影。
 */
test("修復と保持は別IDの成功を元要求へ転用しない", async (t) => {
  const directory = path.resolve("synthetic-repair-root");
  const environment = createObservedTestRepositoryEnvironment(directory, {
    isolationSettings: null,
    observeRoot: () => directory,
  });
  const signal = new AbortController().signal;
  const calls: unknown[][] = [];
  const mock = t.mock.module(
    import.meta.resolve("../../src/lifecycle/environment.ts"),
    {
      namedExports: {
        ...repairOperations,
        executeDockerRepair: async (...args: unknown[]) => {
          calls.push(args);
          return {
            status: "observed",
            reason: "docker_repair_recovered",
            recoveryId: otherRepairId,
            workRecoveryId: recoveryId,
            finalCheckpointConfirmed: true,
            outcomeConfirmed: true,
            retentionConfirmed: true,
            retentionReviewAfter: "2026-11-01T00:00:00.000Z",
            completionConfirmed: true,
            operationCleanupConfirmed: true,
          };
        },
      },
    },
  );
  let api: typeof import("../../src/api.ts");
  try {
    api = await import(
      new URL("../../src/api.ts?repair-observation", import.meta.url).href
    );
  } finally {
    mock.restore();
  }

  for (const [purpose, operation] of [
    ["repair", api.repairDockerRuntime],
    ["retain", api.retainRepair],
  ] as const) {
    const result = await operation(
      { recoveryId: repairId },
      { environment },
      signal,
    );
    const call = calls.shift();
    assert.ok(call);
    assert.equal(call.length, 5);
    assert.equal(call[0], environment);
    assert.equal(call[1], signal);
    assert.deepEqual(call.slice(2), [repairId, purpose, directory]);
    assert.equal(calls.length, 0);
    assert.equal(result.status, "blocked");
    assert.equal(result.recoveryId, repairId);
    assert.equal(result.reason, "docker_repair_boundary_unavailable");
    for (const key of repairConfirmations) assert.equal(result[key], false);
    assert.equal(result.retentionReviewAfter, null);
    assert.equal(Object.hasOwn(result, "workRecoveryId"), false);
    assert.equal(JSON.stringify(result).includes(otherRepairId), false);
    assert.deepEqual(
      Object.keys(result).sort(),
      [
        "status",
        "reason",
        "recoveryId",
        "retentionReviewAfter",
        ...repairConfirmations,
      ].sort(),
    );
  }
});
