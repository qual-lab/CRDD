/**
 * 分割保存のDocker技術受付を実ファイル・実ロックで確認する。
 * @responsibility 元Host、Home、修復、nonce、現在認可の相関を反証する。
 * @trace PRL-IT-013
 * @level IT
 * @boundary DockerやProviderの要求は発行しない。
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { acquireLock, observeLockGeneration } from "@qual-lab/crdd-lock";
import {
  settleInterruptedWorkAttemptRecovery,
  settleWorkDockerRecovery,
} from "../../src/attempt/settlement.ts";
import { deleteAuthorizedWorkDefinition } from "../../src/definition/crud.ts";
import {
  planWorkDockerRecovery,
  readWorkDockerRepairRecovery,
  readWorkHostDockerClosure,
} from "../../src/index.ts";
import {
  completeDockerOperationRecord,
  inspectWorkDockerRestartScope,
  observeDockerOperationRecord,
  observeDockerRecoveryRecord,
  observeDockerSettlement,
  observeWorkAttemptResources,
  prepareDockerSettlement,
  prepareUnissuedWorkDockerTransition,
  readInterruptedWorkDockerReference,
  readWorkDockerCleanupEvidence,
  readWorkDockerRecovery,
  readWorkDockerTerminal,
  registerDockerOperation,
  resolveWorkDockerCompletion,
  resumeWorkDockerResourceRecovery,
  resumeWorkDockerRestartCheckpoint,
  resumeWorkDockerUnissuedRecovery,
  saveDockerOperationCheckpoint,
  saveVerifiedDockerHomeRelease,
  saveWorkDockerResourceRecovery,
  saveWorkDockerRestartCheckpoint,
  saveWorkDockerUnissuedRecovery,
} from "../../src/recovery/docker-home.ts";
import {
  readWorkDockerRepair,
  resumeWorkDockerRepair,
  saveWorkDockerRepair,
} from "../../src/recovery/docker-repair.ts";
import { dockerRestartAdmissionPath } from "../../src/recovery/docker-restart-admission.ts";
import {
  observeWorkHostRecord,
  reserveWorkHostStart,
  resolveWorkHostCleanup,
  saveWorkHostRecord,
} from "../../src/recovery/host-record.ts";
import { prepareRepairOperationRecord } from "../../src/recovery/repair.ts";
import { retireCompletedWorkRecords } from "../../src/recovery/technical-retention.ts";
import { prepareDockerOperationRecord } from "../../src/recovery/transition.ts";
import {
  createDockerRestartRequestId,
  inspectDockerOperationRecord,
  REPAIR_ACTIONS,
  REPAIR_DIRECTORIES,
} from "../../src/recovery/validation.ts";
import { readWorkWriteRecovery } from "../../src/recovery/work-write.ts";
import {
  acquireWorkScopeLock,
  observeWorkRecoveryRepository,
  readExecutionStorageBinding,
  scopeName,
  workLockIdentity,
} from "../../src/store/lock.ts";
import { encodeStateValue } from "../../src/store/value.ts";
import { prepareWorkStorage } from "../../src/workspace/prepare.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import {
  createResourceBookFixture,
  createResourceOperationFixture,
  createSettledRestartFixture,
} from "../support/resource-operation.ts";
import { locateFixtureWriteRecoveryFile } from "../support/work-admission-fixture.ts";
import { observeClosedWorkTrialRecords } from "../support/work-trial-closure.ts";

const recoveryTaskId = "00000000-0000-4000-8000-000000000101";
const firstHome = "a".repeat(64);
const firstNonce = fixtureOperationId("b");
const otherHome = "c".repeat(64);
const repairOwner = () => true;

function fixtureOperationId(digit: string) {
  return `00000000-0000-4000-8000-${digit.repeat(12)}`;
}

function repairIdentity(binding: string, nonce: string) {
  return `${JSON.stringify({
    kind: "docker_repair",
    operationNonce: nonce,
    operationId: "OP-100004",
    repositoryBinding: binding,
    consumer: "coordinator_cli",
  })}\n`;
}

function fixture(t: test.TestContext, beforeCleanup?: () => void) {
  const temp = createRepositoryTestDirectory("docker-home-");
  t.after(() => {
    try {
      beforeCleanup?.();
    } finally {
      temp.cleanup();
    }
  });
  const root = path.join(temp.path, ".crdd");
  assert.equal(prepareWorkStorage(temp.path, () => true).status, "done");
  const recovery = path.join(root, "recovery");
  const lock = path.join(root, "lock");
  for (const directory of [recovery, lock])
    fs.mkdirSync(directory, { recursive: true });
  const binding = readExecutionStorageBinding(temp.path);
  assert.ok(binding);
  const {
    identity: { recoveryCorrelationId: _sampleCorrelation, ...identity },
  } = createResourceOperationFixture();
  const input = (operationId: string, home = firstHome, nonce = firstNonce) =>
    `${JSON.stringify({
      ...identity,
      repositoryBinding: binding,
      operationId,
      stableLogicalHomeBindingHash: home,
      operationNonce:
        nonce.length === 64 ? fixtureOperationId(nonce[0] ?? "0") : nonce,
    })}\n`;
  const access = (operationId: string, allowed = () => true) => ({
    observeRepository: () => ({
      root: { directory: temp.path },
      purpose: "execution",
      operationId,
      revalidate: allowed,
    }),
  });
  const hostAccess = (operationId: string) => ({
    root: { directory: temp.path },
    revalidate: (operation: string, target: { operationId: string }) =>
      operation === "operation.record" && target.operationId === operationId,
  });
  const addHost = (
    operationId: string,
    activate = true,
    reservation?: object,
    taskId = recoveryTaskId,
  ) => {
    const permitted = hostAccess(operationId);
    const intent = {
      kind: "host_operation",
      operationId,
      recoveryId: `host-operation.${operationId}`,
      purpose: "task",
      resources: null,
      createdAt: "2026-12-01T00:00:00.000Z",
      phase: "preparing",
      tmpIdentity: null,
      cleanup: "not_requested",
    } as const;
    if (!reservation) {
      const attempt = {
        taskId,
        attemptId: `fixture-${operationId}`,
        workspaceId: "direct",
        launchGeneration: "fixture-launch",
      };
      const taskFile = path.join(root, "works", "tasks", `${taskId}.json`);
      write(taskFile, {
        id: taskId,
        objectiveId: null,
        definition: {
          instruction: "合成の試行",
          acceptanceCriteria: ["確認"],
          allowedPaths: ["src/code.ts"],
          readPaths: [],
        },
        attempts: [
          {
            id: attempt.attemptId,
            workspaceId: attempt.workspaceId,
            requester: { kind: "local", principalId: "test-work-owner" },
            launchGeneration: attempt.launchGeneration,
            origin: "task",
            state: "dispatching",
          },
        ],
      });
      reservation = reserveWorkHostStart(binding, operationId, attempt);
    }
    const saved = saveWorkHostRecord(permitted, intent, null, reservation);
    assert.equal(saved.status, "saved");
    if (!activate) return;
    const active = {
      ...intent,
      phase: "active",
      tmpIdentity: { dev: "1", ino: "4", birthtimeNs: "1" },
    };
    assert.equal(
      saveWorkHostRecord(permitted, active, saved.version).status,
      "saved",
    );
  };
  const file = (
    home = firstHome,
    nonce = firstNonce,
    taskId = recoveryTaskId,
  ) =>
    path.join(
      recovery,
      `docker-task.${taskId}.${nonce.length === 64 ? fixtureOperationId(nonce[0] ?? "0") : nonce}.${home.slice(0, 32)}.json`,
    );
  const write = (filePath: string, value: unknown) => {
    const isTask = path.dirname(filePath) === path.join(root, "works", "tasks");
    const data =
      isTask && typeof value === "object" && value !== null
        ? { title: "合成の試行", ...value }
        : value;
    fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`);
  };
  return {
    root,
    repositoryRoot: temp.path,
    binding,
    recovery,
    lock,
    file,
    input,
    access,
    hostAccess,
    addHost,
    write,
  };
}

function workDockerRecoveryFixture(t: TestContext) {
  let releaseHost: (() => boolean) | undefined;
  let releaseHome: (() => boolean) | undefined;
  const f = workHostRecoveryFixture(t, () => {
    const home = releaseHome?.();
    const host = releaseHost?.();
    assert.notEqual(home, false);
    assert.notEqual(host, false);
  });
  const { operationId, attempt } = f;
  const started = registerDockerOperation(
    f.access(operationId),
    `${JSON.stringify({
      ...JSON.parse(f.input(operationId)),
      recoveryCorrelationId: attempt.attemptId,
    })}\n`,
  );
  assert.equal(started.status, "saved");
  const recoveryId = started.record.operation.recoveryId;
  const observe = () =>
    observeDockerRecoveryRecord(f.recoveryAccess(), recoveryId);
  const hostLock = acquireLock({
    directory: f.lock,
    name: `coordinator.host-operation.${operationId}.lock`,
    identity: `host-operation:${operationId}`,
  });
  assert.equal(hostLock.status, "acquired");
  releaseHost = hostLock.lock.release;
  const homeLock = acquireLock({
    directory: f.lock,
    name: `executor.provider-home.${firstHome}.lock`,
    identity: `provider-home:${firstHome}`,
  });
  assert.equal(homeLock.status, "acquired");
  releaseHome = homeLock.lock.release;
  const owner: Parameters<typeof saveWorkDockerUnissuedRecovery>[4] = (
    target,
  ) =>
    target.operationId === operationId &&
    target.home === firstHome &&
    target.binding === f.binding &&
    hostLock.lock.assertLive() &&
    homeLock.lock.assertLive();
  return { ...f, recoveryId, observe, owner };
}

function workHostRecoveryFixture(t: TestContext, beforeCleanup?: () => void) {
  const f = fixture(t, beforeCleanup);
  const operationId = "OP-100001";
  const hostId = `host-operation.${operationId}`;
  const hostFile = path.join(
    f.recovery,
    `host-operation.${recoveryTaskId}.${operationId}.json`,
  );
  const attempt = {
    taskId: recoveryTaskId,
    attemptId: "recover-attempt",
    workspaceId: "direct",
    launchGeneration: "original-launch",
  };
  const taskFile = path.join(
    f.root,
    "works",
    "tasks",
    `${attempt.taskId}.json`,
  );
  f.write(taskFile, {
    id: attempt.taskId,
    objectiveId: null,
    definition: {
      instruction: "変更を確認する",
      acceptanceCriteria: ["元の記録だけを確定する"],
      allowedPaths: ["src/code.ts"],
      readPaths: [],
    },
    attempts: [
      {
        id: attempt.attemptId,
        origin: "task",
        workspaceId: attempt.workspaceId,
        requester: { kind: "local", principalId: "test-work-owner" },
        launchGeneration: attempt.launchGeneration,
        state: "dispatching",
      },
    ],
  });
  f.addHost(
    operationId,
    true,
    reserveWorkHostStart(f.binding, operationId, attempt),
  );
  const recoveryAccess = () => ({
    purpose: "recovery",
    root: { directory: f.repositoryRoot },
    revalidate: () => true,
  });
  return {
    ...f,
    operationId,
    hostId,
    hostFile,
    taskFile,
    attempt,
    recoveryAccess,
  };
}

function addFixtureReviewerStage(
  f: ReturnType<typeof workDockerRecoveryFixture>,
) {
  const predecessorFile = f.file();
  const predecessor = JSON.parse(fs.readFileSync(predecessorFile, "utf8"));
  const nonce = fixtureOperationId("d");
  const first = predecessor.operation;
  const identity = JSON.parse(first.identityJson);
  const last = prepareDockerOperationRecord(
    `${JSON.stringify({
      ...identity,
      operationNonce: nonce,
      stableLogicalHomeBindingHash: otherHome,
      workspaceMountMode: "read_only",
      executionSelection: {
        ...identity.executionSelection,
        role: "independent_reviewer",
      },
    })}\n`,
    f.binding,
  );
  assert.ok(last);
  const lastFile = f.file(otherHome, nonce);
  const stages = [first.recoveryId as string, last.recoveryId];
  f.write(lastFile, {
    binding: f.binding,
    revision: 1,
    operation: last,
    obligations: [],
  });
  return {
    first,
    identity,
    predecessor,
    predecessorFile,
    last,
    lastFile,
    stages,
  };
}

/** 元起動の解放済み段階だけを越え、未発行の末尾を回収する。 @trace PRL-IT-013 */
test("サーバー中断回収は解放済みの前段を保持し、同じ起動の末尾だけを無効化する", (t) => {
  const f = workDockerRecoveryFixture(t);
  const {
    first,
    identity,
    predecessor,
    predecessorFile,
    last,
    lastFile,
    stages,
  } = addFixtureReviewerStage(f);
  const taskFile = path.join(
    f.root,
    "works",
    "tasks",
    `${f.attempt.taskId}.json`,
  );
  const task = JSON.parse(fs.readFileSync(taskFile, "utf8"));
  f.write(taskFile, {
    ...task,
    attempts: [
      {
        ...task.attempts[0],
        launchOwner: {
          instanceId: "11111111-1111-4111-8111-111111111111",
          hostId: "a".repeat(64),
          address: "127.0.0.1",
          port: 1234,
        },
        launchHostOperation: f.operationId,
        launchDockerStages: stages,
      },
    ],
  });
  const candidate = () =>
    readInterruptedWorkDockerReference(
      f.repositoryRoot,
      f.binding,
      f.attempt.taskId,
      f.operationId,
      { ...f.attempt, dockerStages: stages },
    );
  assert.deepEqual(candidate(), { status: "unconfirmed" });
  f.write(predecessorFile, {
    ...predecessor,
    revision: predecessor.revision + 1,
    operation: {
      ...first,
      phase: "settling",
      lease: "released",
      execution: { ...first.execution, ownerEffect: "disabled" },
    },
  });
  const sealed = fs.readFileSync(predecessorFile);
  assert.deepEqual(candidate(), {
    status: "recorded",
    recoveryId: last.recoveryId,
  });
  const lastBytes = fs.readFileSync(lastFile);
  f.write(lastFile, {
    binding: f.binding,
    revision: 2,
    operation: {
      ...last,
      phase: "settling",
      lease: "released",
      execution: { ...last.execution, ownerEffect: "disabled" },
    },
    obligations: [],
  });
  let checkReleased: (() => boolean) | undefined;
  assert.equal(
    readInterruptedWorkDockerReference(
      f.repositoryRoot,
      f.binding,
      f.attempt.taskId,
      f.operationId,
      { ...f.attempt, dockerStages: stages },
      undefined,
      (check) => {
        checkReleased = check;
      },
    ).status,
    "released",
  );
  assert.equal(checkReleased?.(), true);
  const parked = path.join(path.dirname(lastFile), "fixture-released-stage");
  const releasedBytes = fs.readFileSync(lastFile);
  fs.renameSync(lastFile, parked);
  assert.equal(checkReleased?.(), false);
  fs.writeFileSync(lastFile, releasedBytes);
  assert.equal(checkReleased?.(), false);
  fs.unlinkSync(lastFile);
  fs.renameSync(parked, lastFile);
  fs.writeFileSync(lastFile, lastBytes);
  const planLast = () =>
    planWorkDockerRecovery(f.recoveryAccess(), last.recoveryId);
  assert.equal(planLast()?.status, "ready");
  assert.equal(
    readWorkHostDockerClosure(f.recoveryAccess(), f.operationId),
    null,
  );
  assert.equal(
    planWorkDockerRecovery(f.recoveryAccess(), first.recoveryId),
    null,
  );
  fs.unlinkSync(predecessorFile);
  assert.equal(planLast(), null);
  assert.equal(
    readWorkHostDockerClosure(f.recoveryAccess(), f.operationId),
    null,
  );
  assert.equal(
    saveWorkDockerUnissuedRecovery(
      f.recoveryAccess(),
      last.recoveryId,
      "disable",
      observeDockerRecoveryRecord(f.recoveryAccess(), last.recoveryId),
      () => true,
    ).status,
    "blocked",
  );
  assert.deepEqual(fs.readFileSync(lastFile), lastBytes);
  fs.writeFileSync(predecessorFile, sealed);
  fs.unlinkSync(lastFile);
  assert.deepEqual(candidate(), { status: "unconfirmed" });
  fs.unlinkSync(predecessorFile);
  assert.deepEqual(candidate(), { status: "unconfirmed" });
  fs.writeFileSync(predecessorFile, sealed);
  fs.writeFileSync(lastFile, lastBytes);
  fs.writeFileSync(`${predecessorFile}.pending`, sealed);
  assert.deepEqual(candidate(), { status: "unconfirmed" });
  fs.unlinkSync(`${predecessorFile}.pending`);
  const observe = () =>
    observeDockerRecoveryRecord(f.recoveryAccess(), last.recoveryId);
  const owner = (scope: {
    operationId: string;
    home: string;
    binding: string;
  }) =>
    scope.operationId === f.operationId &&
    scope.home === otherHome &&
    scope.binding === f.binding;
  assert.equal(
    saveWorkDockerUnissuedRecovery(
      f.recoveryAccess(),
      last.recoveryId,
      "disable",
      observe(),
      owner,
    ).status,
    "saved",
  );
  const host = observeWorkHostRecord(f.hostAccess(f.operationId), f.hostId);
  assert.equal(host.status, "observed");
  assert.equal(
    saveWorkHostRecord(
      f.hostAccess(f.operationId),
      { ...host.record, phase: "terminal", cleanup: "confirmed" },
      host.version,
    ).status,
    "saved",
  );
  assert.equal(
    saveWorkDockerUnissuedRecovery(
      f.recoveryAccess(),
      last.recoveryId,
      "complete",
      observe(),
      owner,
    ).status,
    "saved",
  );
  const plan = planWorkDockerRecovery(f.recoveryAccess(), last.recoveryId);
  assert.equal(plan?.status, "ready");
  assert.equal(plan.step, "finished");
  assert.deepEqual(fs.readFileSync(predecessorFile), sealed);
  const proof = () =>
    readWorkDockerCleanupEvidence(f.recoveryAccess(), last.recoveryId, stages);
  assert.equal(proof().status, "confirmed");
  const closed = JSON.parse(sealed.toString("utf8"));
  f.write(predecessorFile, {
    ...closed,
    revision: closed.revision + 1,
    operation: {
      ...closed.operation,
      phase: "terminal",
      resources: createResourceBookFixture(identity.ownershipLabel, "absent", [
        "create_subscription_auth_probe",
        "create_provider",
        "create_proxy",
        "create_internal_network",
        "create_egress_network",
      ]),
      outcome: {
        status: "completed",
        reason: "provider_operation_completed",
        cleanupConfirmed: true,
      },
    },
  });
  // Hostの清掃後、通常の終了書込みが前段まで進んだ場合も末尾の回復を続ける。
  assert.equal(proof().status, "confirmed");
  fs.unlinkSync(predecessorFile);
  assert.equal(proof().status, "unavailable");
});

/** 現行回復が見るのは同じ保存先の実体と現在の認可だけ。 @trace PRL-IT-013 */
test("分割回復の保存先は保持設定を受け取らず元の同期認可だけを再確認する", (t) => {
  const root = createRepositoryTestDirectory("work-recovery-binding-");
  t.after(root.cleanup);
  let allowed = true;
  const calls: unknown[][] = [];
  const access = {
    purpose: "recovery",
    root: { directory: root.path },
    historyRetentionDays: 30,
    revalidate: (...args: unknown[]) => {
      calls.push(args);
      return allowed;
    },
  };
  const observed = observeWorkRecoveryRepository(access);
  assert.ok(observed);
  assert.deepEqual(Object.keys(observed).sort(), [
    "repositoryBinding",
    "repositoryRoot",
    "revalidate",
  ]);
  assert.equal(observed.repositoryRoot, root.path);
  assert.equal(
    observed.repositoryBinding,
    readExecutionStorageBinding(root.path),
  );
  assert.equal(observed.revalidate(), true);
  access.historyRetentionDays = 31;
  assert.equal(observed.revalidate(), true);
  allowed = false;
  assert.equal(observed.revalidate(), false);
  assert.equal(observeWorkRecoveryRepository(access), null);
  assert.deepEqual(calls, [[], [], [], [], []]);
});

/** Host単独の技術終了と元起動の中断が揃った時だけ、同じ試行を確定する。 @trace ERB-IT-004 */
test("分割Hostの中断確定は元の確定版と確定・途中Docker記録の不存在を必要とする", async (t) => {
  const f = workHostRecoveryFixture(t);
  const task = JSON.parse(fs.readFileSync(f.taskFile, "utf8"));
  const launch = {
    pid: 123,
    host: "a".repeat(64),
    boot: "100",
    started: "105",
  };
  task.attempts[0].launchProcess = launch;
  f.write(f.taskFile, task);
  const originalTask = fs.readFileSync(f.taskFile);
  const queue = path.join(f.root, "workspaces", "direct", "queue.json");
  const originalQueue = fs.readFileSync(queue);
  const dead = { ...launch, started: null };
  let proof: Parameters<
    typeof settleInterruptedWorkAttemptRecovery
  >[2]["hostRecovery"];
  const settle = (
    observeProcess: (pid: number) => Promise<typeof dead | typeof launch>,
    observeHostAbsence: () => string | null = () => "original-parent",
  ) =>
    settleInterruptedWorkAttemptRecovery(f.recoveryAccess(), f.hostId, {
      mayWrite: () => true,
      observeProcess,
      observeHostAbsence,
      ...(proof && { hostRecovery: proof }),
    });
  const notReached = async () =>
    assert.fail("技術終了の根拠がなければプロセスを観測しない");
  assert.equal((await settle(notReached)).status, "blocked");
  // Hostが開いているうちに正規Docker記録を作り、有限fixtureの中だけで途中版を再現する。
  const docker = registerDockerOperation(
    f.access(f.operationId),
    `${JSON.stringify({
      ...JSON.parse(f.input(f.operationId)),
      recoveryCorrelationId: f.attempt.attemptId,
    })}\n`,
  );
  assert.equal(docker.status, "saved");
  const dockerBytes = fs.readFileSync(f.file());
  fs.unlinkSync(f.file());
  const host = observeWorkHostRecord(f.hostAccess(f.operationId), f.hostId);
  assert.equal(host.status, "observed");
  const terminal = saveWorkHostRecord(
    f.hostAccess(f.operationId),
    { ...host.record, phase: "terminal", cleanup: "confirmed" },
    host.version,
  );
  assert.equal(terminal.status, "saved");
  proof = {
    recoveryId: f.hostId,
    repositoryBinding: f.binding,
    version: terminal.version,
    attempt: f.attempt,
    boundaryIdentity: "original-parent",
  };
  const originalHost = fs.readFileSync(f.hostFile);
  for (const dockerFile of [f.file(), `${f.file()}.pending`]) {
    fs.writeFileSync(dockerFile, dockerBytes);
    try {
      assert.equal((await settle(notReached)).status, "blocked");
      assert.deepEqual(fs.readFileSync(dockerFile), dockerBytes);
    } finally {
      fs.unlinkSync(dockerFile);
    }
  }
  assert.equal((await settle(async () => launch)).status, "blocked");
  assert.equal((await settle(notReached, () => null)).status, "blocked");
  assert.equal(
    (await settle(notReached, () => "replacement-parent")).status,
    "blocked",
  );
  assert.equal(
    (
      await settle(async () => {
        const replaced = JSON.parse(originalHost.toString());
        f.write(f.hostFile, { ...replaced, revision: replaced.revision + 1 });
        return dead;
      })
    ).status,
    "blocked",
  );
  fs.writeFileSync(f.hostFile, originalHost);
  assert.equal(
    (
      await settle(async () => {
        fs.writeFileSync(`${f.file()}.pending`, dockerBytes);
        return dead;
      })
    ).status,
    "blocked",
  );
  fs.unlinkSync(`${f.file()}.pending`);
  assert.deepEqual(fs.readFileSync(f.taskFile), originalTask);
  assert.equal((await settle(async () => dead)).status, "recovered");
  const stored = fs.readFileSync(f.taskFile);
  assert.deepEqual(JSON.parse(stored.toString()).attempts, [
    { ...task.attempts[0], state: "terminal", outcome: "interrupted" },
  ]);
  assert.equal((await settle(async () => dead)).status, "recovered");
  assert.deepEqual(fs.readFileSync(f.taskFile), stored);
  assert.deepEqual(fs.readFileSync(f.hostFile), originalHost);
  assert.deepEqual(fs.readFileSync(queue), originalQueue);
  assert.equal(fs.existsSync(f.file()), false);
});

/** 明示回復自身の実行枠を解放できない場合、終了証跡も終端も残さない。 @trace ERB-IT-004 */
test("停止下の明示回復は自身の実行枠を残したまま終了証跡を書かない", async (t) => {
  for (const when of ["release_failed", "next_generation"] as const) {
    await t.test(when, async (t) => {
      const f = workHostRecoveryFixture(t);
      const { taskFile, hostId, attempt } = f;
      const task = JSON.parse(fs.readFileSync(taskFile, "utf8"));
      const process = {
        pid: 123,
        host: "a".repeat(64),
        boot: "100",
        started: "105",
      };
      const lockName = scopeName("dispatch", attempt.workspaceId);
      const retained = acquireLock({
        directory: f.lock,
        name: lockName,
        identity: workLockIdentity(f.binding, lockName),
      });
      assert.equal(retained.status, "acquired");
      const { fileIdentity, directoryIdentity } = retained.lock.reference;
      assert.ok(fileIdentity);
      assert.ok(retained.lock.release());
      f.write(taskFile, {
        ...task,
        attempts: [
          {
            ...task.attempts[0],
            launchProcess: process,
            launchOwner: {
              instanceId: fixtureOperationId("c"),
              hostId: process.host,
              address: "127.0.0.1",
              port: 1234,
            },
            launchDispatch: {
              file: `${fileIdentity.device}:${fileIdentity.inode}`,
              directory: `${directoryIdentity.device}:${directoryIdentity.inode}`,
            },
            launchHostOperation: f.operationId,
            launchDockerStages: [],
          },
        ],
      });
      const host = observeWorkHostRecord(f.hostAccess(f.operationId), hostId);
      assert.equal(host.status, "observed");
      const terminal = saveWorkHostRecord(
        f.hostAccess(f.operationId),
        { ...host.record, phase: "terminal", cleanup: "confirmed" },
        host.version,
      );
      assert.equal(terminal.status, "saved");
      const before = fs.readFileSync(taskFile);
      const dispatch = path.join(f.lock, lockName);
      const rm = fs.rmSync;
      let releases = 0;
      let next: ReturnType<typeof acquireLock> | undefined;
      const fault = t.mock.method(
        fs,
        "rmSync",
        (...args: Parameters<typeof rm>) => {
          if (args[0] === dispatch) {
            releases++;
            if (when === "release_failed")
              throw Error("fixture_manual_dispatch_release_failed");
            rm(...args);
            next = acquireLock({
              directory: f.lock,
              name: lockName,
              identity: workLockIdentity(f.binding, lockName),
            });
            return;
          }
          return rm(...args);
        },
      );
      try {
        const result = await settleInterruptedWorkAttemptRecovery(
          f.recoveryAccess(),
          hostId,
          {
            mayWrite: () => true,
            observeProcess: async () => ({ ...process, started: null }),
            observeHostAbsence: () => "original-parent",
            hostRecovery: {
              recoveryId: hostId,
              attempt,
              repositoryBinding: f.binding,
              version: terminal.version,
              boundaryIdentity: "original-parent",
            },
          },
        );
        assert.equal(result.status, "blocked");
        assert.equal(releases, 1);
        assert.equal(fs.existsSync(dispatch), true);
        if (when === "next_generation") {
          assert.equal(next?.status, "acquired");
          assert.equal(next.lock.assertLive(), true);
        }
        assert.deepEqual(fs.readFileSync(taskFile), before);
        assert.equal(fs.existsSync(`${taskFile}.pending`), false);
        const completion = path.join(
          f.recovery,
          `work-completion.${f.operationId}.json`,
        );
        assert.equal(fs.existsSync(completion), false);
        assert.equal(fs.existsSync(`${completion}.pending`), false);
      } finally {
        fault.mock.restore();
        if (next?.status === "acquired")
          assert.equal(next.lock.release(), true);
      }
    });
  }
});

/** 停止下で引き継いだ回収でも、確定前に同じ技術終了証跡を確かめる。 @trace ERB-IT-004 */
test("自動回収から明示回復へ切り替えても終了時刻と14日整理を維持する", async (t) => {
  const f = workHostRecoveryFixture(t);
  const task = JSON.parse(fs.readFileSync(f.taskFile, "utf8"));
  const launchProcess = {
    pid: 123,
    host: "a".repeat(64),
    boot: "100",
    started: "105",
  };
  const generation = "00000000-0000-4000-8000-000000000901";
  const launchOwner = {
    instanceId: "00000000-0000-4000-8000-000000000902",
    hostId: "a".repeat(64),
    address: "127.0.0.1",
    port: 1234,
  };
  const lockName = scopeName("dispatch", "direct");
  const retained = acquireLock({
    directory: f.lock,
    name: lockName,
    identity: workLockIdentity(f.binding, lockName),
  });
  assert.equal(retained.status, "acquired");
  const { fileIdentity, directoryIdentity } = retained.lock.reference;
  assert.ok(fileIdentity);
  f.write(f.taskFile, {
    ...task,
    attempts: [
      {
        ...task.attempts[0],
        launchProcess,
        launchOwner,
        launchDispatch: {
          file: `${fileIdentity.device}:${fileIdentity.inode}`,
          directory: `${directoryIdentity.device}:${directoryIdentity.inode}`,
        },
        launchHostOperation: f.operationId,
        launchDockerStages: [],
        state: "terminal",
        outcome: "interrupted",
        interruption: {
          generation,
          phase: "release_ready",
          resourceOwner: {
            ...launchOwner,
            instanceId: "00000000-0000-4000-8000-000000000903",
          },
        },
      },
    ],
  });
  const host = observeWorkHostRecord(f.hostAccess(f.operationId), f.hostId);
  assert.equal(host.status, "observed");
  const terminal = saveWorkHostRecord(
    f.hostAccess(f.operationId),
    { ...host.record, phase: "terminal", cleanup: "confirmed" },
    host.version,
  );
  assert.equal(terminal.status, "saved");
  const settle = () =>
    settleInterruptedWorkAttemptRecovery(f.recoveryAccess(), f.hostId, {
      mayWrite: () => true,
      observeProcess: async () => ({ ...launchProcess, started: null }),
      observeHostAbsence: () => "original-parent",
      hostRecovery: {
        recoveryId: f.hostId,
        attempt: f.attempt,
        repositoryBinding: f.binding,
        version: terminal.version,
        boundaryIdentity: "original-parent",
      },
    });
  const completion = path.join(
    f.recovery,
    `work-completion.${f.operationId}.json`,
  );
  const before = fs.readFileSync(f.taskFile);
  assert.equal(retained.lock.release(true), true);
  assert.equal((await settle()).status, "blocked");
  assert.equal(fs.existsSync(completion), false);
  assert.deepEqual(fs.readFileSync(f.taskFile), before);
  fs.unlinkSync(path.join(f.lock, lockName));
  const replacedParent = JSON.parse(before.toString("utf8"));
  replacedParent.attempts[0].launchDispatch.directory = "0:0";
  f.write(f.taskFile, replacedParent);
  assert.equal((await settle()).status, "blocked");
  assert.equal(fs.existsSync(completion), false);
  fs.writeFileSync(f.taskFile, before);
  const rename = fs.renameSync;
  const fault = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (args[1] === f.taskFile)
        throw Error("fixture_terminal_publication_interrupted");
      return rename(...args);
    },
  );
  try {
    assert.equal((await settle()).status, "blocked");
  } finally {
    fault.mock.restore();
  }
  assert.deepEqual(fs.readFileSync(f.taskFile), before);
  const completed = fs.readFileSync(completion);
  assert.equal((await settle()).status, "recovered");
  assert.deepEqual(fs.readFileSync(completion), completed);
  const saved = JSON.parse(fs.readFileSync(f.taskFile, "utf8")).attempts[0];
  assert.deepEqual(saved.interruption, { generation, phase: "settled" });
  // 保持日数は上位が設定から渡した値を使い、終了の確定時刻から数える。読めない日数では削除しない。
  const expiration =
    Date.parse(JSON.parse(completed.toString("utf8")).completedAt) +
    14 * 24 * 60 * 60 * 1000;
  const target = {
    directory: f.repositoryRoot,
    binding: f.binding,
    isCurrent: () => true,
    retentionDays: 14,
  };
  assert.deepEqual(
    await retireCompletedWorkRecords(
      { ...target, retentionDays: null },
      expiration,
    ),
    { status: "skipped", retired: 0, unresolvedLocks: [] },
  );
  for (const retentionDays of [0, 1.5, 104249992])
    assert.equal(
      (
        await retireCompletedWorkRecords(
          { ...target, retentionDays },
          expiration,
        )
      ).status,
      "unconfirmed",
    );
  assert.equal(fs.existsSync(completion), true);
  assert.equal(
    (await retireCompletedWorkRecords(target, expiration - 1)).retired,
    0,
  );
  // 一時領域の親がリンクなら、その先の不存在を根拠に技術記録を整理しない。
  const temporaryRoot = path.join(f.repositoryRoot, ".crdd-tmp");
  const temporaryArea = path.join(temporaryRoot, "tmp");
  const foreign = path.join(f.repositoryRoot, "foreign-temporary-area");
  assert.equal(fs.existsSync(temporaryArea), false);
  fs.mkdirSync(temporaryRoot, { recursive: true });
  fs.mkdirSync(foreign);
  fs.symlinkSync(foreign, temporaryArea, "junction");
  try {
    assert.deepEqual(await retireCompletedWorkRecords(target, expiration), {
      status: "unconfirmed",
      retired: 0,
      unresolvedLocks: [],
    });
    assert.equal(fs.existsSync(completion), true);
    assert.equal(fs.existsSync(f.hostFile), true);
  } finally {
    fs.unlinkSync(temporaryArea);
    fs.rmdirSync(foreign);
  }
  assert.equal(
    (await retireCompletedWorkRecords(target, expiration)).retired,
    1,
  );
  assert.equal(fs.existsSync(f.hostFile), false);
  assert.deepEqual(
    JSON.parse(fs.readFileSync(f.taskFile, "utf8")).attempts[0],
    saved,
  );
});

/** 同じ回復参照でも、途中版を確定するのは元版・候補・実体がそろう場合だけ。 @trace PRL-IT-013 */
test("中断確定の再入場はTaskの元版と途中版の本文・実体を照合する", async (t) => {
  for (const mode of [
    "matching",
    "wrong_candidate",
    "base",
    "pending",
    "after_rename",
    "new_pending",
  ] as const) {
    await t.test(mode, async (t) => {
      const f = workHostRecoveryFixture(t);
      const host = observeWorkHostRecord(f.hostAccess(f.operationId), f.hostId);
      assert.equal(host.status, "observed");
      const completed = saveWorkHostRecord(
        f.hostAccess(f.operationId),
        { ...host.record, phase: "terminal", cleanup: "confirmed" },
        host.version,
      );
      assert.equal(completed.status, "saved");
      const boundaryIdentity = "fixture-host-boundary";
      const launch = {
        pid: 123,
        host: "a".repeat(64),
        boot: "100",
        started: "105",
      };
      const task = JSON.parse(fs.readFileSync(f.taskFile, "utf8"));
      task.attempts[0].launchProcess = launch;
      f.write(f.taskFile, task);
      const before = fs.readFileSync(f.taskFile);
      const queue = path.join(f.root, "workspaces", "direct", "queue.json");
      const queueBytes = fs.readFileSync(queue);
      const hostBytes = fs.readFileSync(f.hostFile);
      const settle = () =>
        settleInterruptedWorkAttemptRecovery(f.recoveryAccess(), f.hostId, {
          mayWrite: () => true,
          observeProcess: async () => ({ ...launch, started: null }),
          observeHostAbsence: () => boundaryIdentity,
          hostRecovery: {
            recoveryId: f.hostId,
            repositoryBinding: f.binding,
            version: completed.version,
            attempt: f.attempt,
            boundaryIdentity,
          },
        });
      const pending = `${f.taskFile}.pending`;
      const rename = fs.renameSync;
      const stop = t.mock.method(
        fs,
        "renameSync",
        (source: fs.PathLike, target: fs.PathLike) => {
          if (source === pending && target === f.taskFile)
            throw Error("fixture_terminal_publication_stopped");
          rename(source, target);
        },
      );
      const blocked = {
        status: "blocked",
        reason: "work_docker_terminal_unconfirmed",
      };
      try {
        assert.deepEqual(await settle(), blocked);
      } finally {
        stop.mock.restore();
      }
      assert.deepEqual(fs.readFileSync(f.taskFile), before);
      const expected = fs.readFileSync(pending);
      assert.deepEqual(JSON.parse(expected.toString()).attempts, [
        { ...task.attempts[0], state: "terminal", outcome: "interrupted" },
      ]);
      const edited = JSON.parse(expected.toString());
      edited.attempts[0].outcome = "failed";
      if (mode === "wrong_candidate")
        fs.writeFileSync(pending, JSON.stringify(edited));
      const pendingBytes = fs.readFileSync(pending);
      const replacedPath = mode === "pending" ? pending : f.taskFile;
      const retained = path.join(
        f.repositoryRoot,
        "fixture-replaced-task.json",
      );
      let swapped = false;
      const replace = () => {
        const bytes = fs.readFileSync(replacedPath);
        rename(replacedPath, retained);
        fs.writeFileSync(replacedPath, bytes, { flag: "wx" });
        swapped = true;
      };
      const open = fs.openSync;
      const sync = fs.fsyncSync;
      const unrelatedPending = Buffer.from('{"foreign":true}');
      let pendingDescriptor: number | undefined;
      const mocks = [
        t.mock.method(fs, "openSync", (...args: Parameters<typeof open>) => {
          const descriptor = open(...args);
          if (args[0] === pending && args[1] === "r+")
            pendingDescriptor = descriptor;
          return descriptor;
        }),
        t.mock.method(fs, "fsyncSync", (descriptor: number) => {
          sync(descriptor);
          if (
            !swapped &&
            descriptor === pendingDescriptor &&
            (mode === "base" || mode === "pending")
          )
            replace();
        }),
        t.mock.method(
          fs,
          "renameSync",
          (source: fs.PathLike, target: fs.PathLike) => {
            rename(source, target);
            if (source !== pending || target !== f.taskFile) return;
            if (mode === "after_rename") replace();
            if (mode === "new_pending")
              fs.writeFileSync(pending, unrelatedPending, { flag: "wx" });
          },
        ),
      ];
      try {
        assert.deepEqual(
          await settle(),
          mode === "matching" ? { status: "recovered" } : blocked,
        );
      } finally {
        for (const mock of mocks) mock.mock.restore();
      }
      if (mode === "matching" || mode === "after_rename") {
        assert.deepEqual(fs.readFileSync(f.taskFile), expected);
        assert.throws(() => fs.lstatSync(pending), { code: "ENOENT" });
      } else if (mode === "new_pending") {
        assert.deepEqual(fs.readFileSync(f.taskFile), expected);
        assert.deepEqual(fs.readFileSync(pending), unrelatedPending);
        assert.deepEqual(await settle(), blocked);
        assert.deepEqual(fs.readFileSync(f.taskFile), expected);
        assert.deepEqual(fs.readFileSync(pending), unrelatedPending);
      } else {
        assert.deepEqual(fs.readFileSync(f.taskFile), before);
        assert.deepEqual(fs.readFileSync(pending), pendingBytes);
      }
      assert.equal(
        swapped,
        mode === "base" || mode === "pending" || mode === "after_rename",
      );
      if (swapped) {
        assert.notEqual(
          fs.lstatSync(retained, { bigint: true }).ino,
          fs.lstatSync(replacedPath, { bigint: true }).ino,
        );
        assert.deepEqual(
          fs.readFileSync(retained),
          fs.readFileSync(replacedPath),
        );
      }
      assert.deepEqual(fs.readFileSync(queue), queueBytes);
      assert.deepEqual(fs.readFileSync(f.hostFile), hostBytes);
    });
  }
});

function publishFixtureDockerResource(
  f: ReturnType<typeof workDockerRecoveryFixture>,
  resource: string,
) {
  const began = f.observe();
  assert.equal(began.status, "observed");
  const planned = createResourceBookFixture(
    createResourceOperationFixture().identity.ownershipLabel,
    "planned",
    [
      "create_subscription_auth_probe",
      "create_provider",
      "create_proxy",
      "create_internal_network",
      "create_egress_network",
    ],
  );
  const published = saveDockerOperationCheckpoint(
    f.access(f.operationId),
    f.recoveryId,
    began.version,
    {
      kind: "resource",
      value: {
        event: "submission",
        key: resource,
        snapshot: planned.snapshot,
        cleanup: planned.cleanup,
      },
    },
  );
  assert.equal(published.status, "saved");
  return { began, planned, published };
}

/** 発行済みの末尾を未発行や回収完了と区別し、前段は再処置しない。 @trace PRL-IT-013 */
test("複数段階の中断回収で末尾の発行結果が未確認なら元の記録を保全する", (t) => {
  const f = workDockerRecoveryFixture(t);
  const { first, predecessor, predecessorFile, last, stages } =
    addFixtureReviewerStage(f);
  f.write(predecessorFile, {
    ...predecessor,
    revision: predecessor.revision + 1,
    operation: {
      ...first,
      phase: "settling",
      lease: "released",
      execution: { ...first.execution, ownerEffect: "disabled" },
    },
  });
  const observe = () =>
    observeDockerRecoveryRecord(f.recoveryAccess(), last.recoveryId);
  const { planned } = publishFixtureDockerResource(
    { ...f, recoveryId: last.recoveryId, observe },
    "create_provider",
  );
  const selected = readInterruptedWorkDockerReference(
    f.repositoryRoot,
    f.binding,
    f.attempt.taskId,
    f.operationId,
    { ...f.attempt, dockerStages: stages },
  );
  assert.deepEqual(selected, {
    status: "recorded",
    recoveryId: last.recoveryId,
  });
  const plan = planWorkDockerRecovery(f.recoveryAccess(), last.recoveryId);
  assert.equal(plan?.status, "ready");
  assert.equal(plan.step, "resources");
  assert.equal(plan.resourcesSettled, false);
  const held = acquireLock({
    directory: f.lock,
    name: `executor.provider-home.${otherHome}.lock`,
    identity: `provider-home:${otherHome}`,
  });
  assert.equal(held.status, "acquired");
  let released = false;
  t.after(() => {
    if (!released) held.lock.release(true);
  });
  const owner = (scope: {
    operationId: string;
    home: string;
    binding: string;
  }) =>
    f.owner({ ...scope, home: firstHome }) &&
    scope.home === otherHome &&
    held.lock.assertLive();
  const save = (
    request: Parameters<typeof saveWorkDockerResourceRecovery>[2],
  ) =>
    saveWorkDockerResourceRecovery(
      f.recoveryAccess(),
      last.recoveryId,
      request,
      observe(),
      owner,
      () => true,
    );
  const taskBytes = fs.readFileSync(f.taskFile);
  const previousBytes = fs.readFileSync(predecessorFile);
  assert.equal(save({ kind: "disable" }).status, "saved");
  assert.equal(
    save({
      kind: "cleanup",
      value: {
        snapshot: planned.snapshot,
        observations: planned.checkpoints.map(({ key }) => ({
          key,
          observation: key === "create_provider" ? "unknown" : "not_requested",
        })),
      },
    }).status,
    "saved",
  );
  assert.equal(save({ kind: "release" }).status, "blocked");
  assert.equal(
    readWorkDockerCleanupEvidence(f.recoveryAccess(), last.recoveryId, stages)
      .status,
    "unavailable",
  );
  assert.deepEqual(fs.readFileSync(predecessorFile), previousBytes);
  assert.deepEqual(fs.readFileSync(f.taskFile), taskBytes);
  released = held.lock.release();
  assert.ok(released);
});

/** 発行済み資源の回復は既存の意図を保存し、IDと閉鎖観測だけを更新する。 @trace PRL-IT-013 */
test("分割Docker資源回復は発見した元IDと閉鎖観測を保存し発行やTask終端を行わない", (t) => {
  const f = workDockerRecoveryFixture(t);
  const task = fs.readFileSync(f.taskFile);
  const host = fs.readFileSync(f.hostFile);
  const resource = "create_provider";
  const { began, planned, published } = publishFixtureDockerResource(
    f,
    resource,
  );
  const proxy = "create_proxy";
  const proxyId = "7".repeat(64);
  const proxyStarted = saveDockerOperationCheckpoint(
    f.access(f.operationId),
    f.recoveryId,
    published.version,
    {
      kind: "resource",
      value: {
        event: "submission",
        key: proxy,
        snapshot: planned.snapshot,
        cleanup: planned.cleanup,
      },
    },
  );
  assert.equal(proxyStarted.status, "saved");
  const withProxy = {
    resources: planned.snapshot.resources.map((row) =>
      row.key === proxy
        ? {
            ...row,
            request: "issued",
            identity: { ...row.identity, dockerId: proxyId },
          }
        : row,
    ),
  };
  const proxyReceived = saveDockerOperationCheckpoint(
    f.access(f.operationId),
    f.recoveryId,
    proxyStarted.version,
    {
      kind: "resource_observation",
      value: {
        event: "receipt",
        key: proxy,
        snapshot: withProxy,
        cleanup: planned.cleanup,
      },
    },
  );
  assert.equal(proxyReceived.status, "saved");
  const submitted = saveDockerOperationCheckpoint(
    f.access(f.operationId),
    f.recoveryId,
    proxyReceived.version,
    { kind: "provider_submitting", value: null },
  );
  assert.equal(submitted.status, "saved");
  const save = (
    request: Parameters<typeof saveWorkDockerResourceRecovery>[2],
    proof: object = f.observe(),
    verifyClosure?: () => boolean,
  ) =>
    saveWorkDockerResourceRecovery(
      f.recoveryAccess(),
      f.recoveryId,
      request,
      proof,
      f.owner,
      verifyClosure,
    );
  const foundSnapshot = (dockerId: string, label?: string) => ({
    resources: withProxy.resources.map((row) =>
      row.key === resource
        ? {
            ...row,
            request: "unknown",
            identity: {
              ...row.identity,
              dockerId,
              ...(label && { ownershipLabel: label }),
            },
          }
        : row,
    ),
  });
  const dockerId = "e".repeat(64);
  const actual = foundSnapshot(dockerId);
  const identified = {
    kind: "identified",
    key: resource,
    snapshot: actual,
  } as const;
  const observations = planned.checkpoints.map(({ key }) => ({
    key,
    observation: key === resource || key === proxy ? "absent" : "not_requested",
  }));
  const cleaned = {
    kind: "cleanup",
    value: { snapshot: actual, observations },
  } as const;
  assert.equal(save(identified).status, "blocked");
  assert.equal(save({ kind: "disable" }, began).status, "blocked");
  const peerNonce = fixtureOperationId("d");
  const peer = prepareDockerOperationRecord(
    `${JSON.stringify({
      ...JSON.parse(f.input(f.operationId, otherHome, peerNonce)),
      recoveryCorrelationId: f.attempt.attemptId,
    })}\n`,
    f.binding,
  );
  assert.ok(peer);
  const peerOperation = peer;
  const peerFile = f.file(otherHome, peerNonce);
  const peerEntry = {
    binding: f.binding,
    revision: 1,
    operation: peerOperation,
    obligations: [],
  };
  f.write(peerFile, peerEntry);
  const beforeDisable = fs.readFileSync(f.file());
  assert.equal(save({ kind: "disable" }).status, "blocked");
  assert.deepEqual(fs.readFileSync(f.file()), beforeDisable);
  f.write(peerFile, {
    ...peerEntry,
    revision: 2,
    operation: {
      ...peerOperation,
      phase: "settling",
      lease: "released",
      execution: { ...peerOperation.execution, ownerEffect: "disabled" },
    },
  });
  const settledPeer = fs.readFileSync(peerFile);
  const stopped = save({ kind: "disable" });
  assert.equal(stopped.status, "saved");
  assert.deepEqual(stopped.record.operation, {
    ...submitted.record.operation,
    phase: "settling",
    execution: {
      ...submitted.record.operation.execution,
      ownerEffect: "disabled",
    },
  });
  assert.equal(save(cleaned).status, "blocked");
  assert.equal(
    save({ kind: "release" }, f.observe(), () => true).status,
    "blocked",
  );
  const beforeBadDiscovery = fs.readFileSync(f.file());
  assert.equal(
    save({
      ...identified,
      snapshot: {
        resources: actual.resources.map((row) =>
          row.key === proxy
            ? {
                ...row,
                configuration: {
                  ...row.configuration,
                  image: "not-the-observed-image",
                },
              }
            : row,
        ),
      },
    }).status,
    "blocked",
  );
  assert.equal(
    save({ ...identified, snapshot: foundSnapshot(proxyId) }).status,
    "blocked",
  );
  assert.equal(
    save({
      ...identified,
      snapshot: foundSnapshot(dockerId, "other-label"),
    }).status,
    "blocked",
  );
  assert.deepEqual(fs.readFileSync(f.file()), beforeBadDiscovery);
  const original = fs.readFileSync(f.file());
  const pending = `${f.file()}.pending`;
  const rename = fs.renameSync;
  const fail = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (args[0] === pending && args[1] === f.file())
        throw Error("synthetic_recovery_rename");
      return rename(...args);
    },
  );
  try {
    const result = save(identified);
    assert.equal(result.status, "unconfirmed");
    assert.equal(result.recoveryId, f.recoveryId);
  } finally {
    fail.mock.restore();
  }
  const candidate = fs.readFileSync(pending);
  assert.deepEqual(fs.readFileSync(f.file()), original);
  assert.equal(f.observe().status, "blocked");
  const recover = () =>
    resumeWorkDockerResourceRecovery(
      f.recoveryAccess(),
      f.recoveryId,
      f.operationId,
      f.owner,
    );
  const changedHost = JSON.parse(host.toString());
  f.write(f.hostFile, { ...changedHost, revision: changedHost.revision + 1 });
  assert.equal(recover().status, "blocked");
  assert.deepEqual(fs.readFileSync(pending), candidate);
  fs.writeFileSync(f.hostFile, host);
  const receipt = recover();
  assert.equal(receipt.status, "saved");
  assert.deepEqual(fs.readFileSync(f.file()), candidate);
  assert.equal(fs.existsSync(pending), false);
  assert.equal(
    receipt.record.operation.resources?.checkpoints[1]?.receiptSource,
    "docker_observation",
  );
  assert.equal(
    receipt.record.operation.resources?.snapshot.resources[1]?.request,
    "unknown",
  );
  assert.equal(
    save({
      ...identified,
      snapshot: foundSnapshot("f".repeat(64)),
    }).status,
    "blocked",
  );
  const completed = save(cleaned);
  assert.equal(completed.status, "saved");
  assert.equal(completed.record.operation.phase, "settling");
  assert.equal(completed.record.operation.lease, "held");
  assert.equal(completed.record.operation.outcome, null);
  assert.equal(
    completed.record.operation.resources?.checkpoints[1]?.observation,
    "absent",
  );
  assert.deepEqual(save(cleaned), completed);
  const released = { kind: "release" } as const;
  assert.equal(save(released).status, "blocked");
  assert.equal(save(released, f.observe(), () => false).status, "blocked");
  const beforeRelease = fs.readFileSync(f.file());
  const failRelease = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (args[0] === pending && args[1] === f.file())
        throw Error("synthetic_release_rename");
      return rename(...args);
    },
  );
  try {
    assert.equal(save(released, f.observe(), () => true).status, "unconfirmed");
  } finally {
    failRelease.mock.restore();
  }
  const releaseCandidate = fs.readFileSync(pending);
  assert.deepEqual(fs.readFileSync(f.file()), beforeRelease);
  const replayRelease = (verifyClosure?: () => boolean) =>
    resumeWorkDockerResourceRecovery(
      f.recoveryAccess(),
      f.recoveryId,
      f.operationId,
      f.owner,
      undefined,
      verifyClosure,
    );
  assert.equal(replayRelease().status, "blocked");
  assert.equal(replayRelease(() => false).status, "blocked");
  f.write(f.hostFile, { ...changedHost, revision: changedHost.revision + 2 });
  assert.equal(replayRelease(() => true).status, "blocked");
  fs.writeFileSync(f.hostFile, host);
  assert.deepEqual(fs.readFileSync(pending), releaseCandidate);
  const closure = replayRelease(() => true);
  assert.equal(closure.status, "saved");
  assert.deepEqual(closure.record.operation, {
    ...completed.record.operation,
    lease: "released",
  });
  assert.deepEqual(fs.readFileSync(f.file()), releaseCandidate);
  assert.deepEqual(
    save(released, f.observe(), () => true),
    closure,
  );
  assert.equal(save(cleaned).status, "blocked");
  const restartScope = () =>
    inspectWorkDockerRestartScope(f.recoveryAccess(), f.recoveryId);
  assert.deepEqual(restartScope(), {
    status: "blocked",
    reason: "scope_conflict",
  });
  const shortened = JSON.parse(releaseCandidate.toString("utf8"));
  const book = shortened.operation.resources;
  book.checkpoints = book.checkpoints.filter(
    ({ key }: { key: string }) => key === resource,
  );
  book.snapshot.resources = book.snapshot.resources.filter(
    ({ key }: { key: string }) => key === resource,
  );
  book.cleanup.cleanupOrder = [resource];
  f.write(f.file(), shortened);
  assert.equal(f.observe().status, "blocked");
  assert.deepEqual(restartScope(), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  fs.writeFileSync(f.file(), releaseCandidate);
  assert.equal(
    saveDockerOperationCheckpoint(
      f.access(f.operationId),
      f.recoveryId,
      closure.version,
      cleaned,
    ).status,
    "blocked",
  );
  assert.equal(
    readWorkDockerTerminal(f.recoveryAccess(), f.recoveryId).status,
    "unconfirmed",
  );
  assert.deepEqual(fs.readFileSync(f.hostFile), host);
  assert.deepEqual(fs.readFileSync(f.taskFile), task);
  assert.deepEqual(fs.readFileSync(peerFile), settledPeer);
  // Host Ownerが終了を確定した境界を代役にする。この試験では実ディレクトリを削除しない。
  const activeHost = JSON.parse(host.toString("utf8"));
  f.write(f.hostFile, {
    ...activeHost,
    revision: activeHost.revision + 1,
    record: { ...activeHost.record, phase: "terminal", cleanup: "confirmed" },
  });
  const finish = (parent: () => string | null) =>
    saveWorkDockerResourceRecovery(
      f.recoveryAccess(),
      f.recoveryId,
      { kind: "complete" },
      f.observe(),
      f.owner,
      undefined,
      parent,
    );
  assert.equal(finish(() => null).status, "blocked");
  const failFinish = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (args[0] === pending && args[1] === f.file())
        throw Error("synthetic_completion_rename");
      return rename(...args);
    },
  );
  try {
    assert.equal(finish(() => "captured-parent").status, "unconfirmed");
  } finally {
    failFinish.mock.restore();
  }
  const completionCandidate = fs.readFileSync(pending);
  const replayFinish = (parent: () => string | null) =>
    resumeWorkDockerResourceRecovery(
      f.recoveryAccess(),
      f.recoveryId,
      f.operationId,
      f.owner,
      undefined,
      undefined,
      parent,
    );
  assert.equal(replayFinish(() => "changed-parent").status, "blocked");
  const changedPeer = JSON.parse(settledPeer.toString("utf8"));
  f.write(peerFile, { ...changedPeer, revision: changedPeer.revision + 1 });
  assert.equal(replayFinish(() => "captured-parent").status, "blocked");
  assert.deepEqual(fs.readFileSync(pending), completionCandidate);
  assert.deepEqual(fs.readFileSync(f.file()), releaseCandidate);
  fs.writeFileSync(peerFile, settledPeer);
  const finished = replayFinish(() => "captured-parent");
  assert.equal(finished.status, "saved");
  assert.equal(finished.record.operation.phase, "terminal");
  assert.equal(
    finished.record.operation.outcome?.reason,
    "work_docker_resources_recovered",
  );
  assert.equal(finished.record.operation.outcome?.cleanupConfirmed, true);
  assert.equal(finished.record.operation.execution.providerStart, "unknown");
  assert.equal(finished.record.operation.execution.externalSend, "unknown");
  assert.equal(finished.record.operation.execution.sharedWrite, "unknown");
  assert.deepEqual(restartScope(), {
    status: "blocked",
    reason: "scope_conflict",
  });
  assert.equal(
    readWorkDockerTerminal(f.recoveryAccess(), f.recoveryId).status,
    "unconfirmed",
  );
  assert.deepEqual(fs.readFileSync(f.taskFile), task);
  const nextHost = "OP-100002";
  f.addHost(nextHost);
  const peerRestart = () =>
    inspectWorkDockerRestartScope(f.recoveryAccess(), peer.recoveryId);
  assert.deepEqual(peerRestart(), {
    status: "blocked",
    reason: "scope_conflict",
  });
  const nextUsingPeerHome = () =>
    registerDockerOperation(
      f.access(nextHost),
      f.input(nextHost, otherHome, "9".repeat(64)),
    );
  const separateHost = "OP-100003";
  f.addHost(separateHost);
  const nextUsingRecoveredHome = () =>
    registerDockerOperation(
      f.access(separateHost),
      f.input(separateHost, firstHome, "f".repeat(64)),
    );
  const closureHost = fs.readFileSync(f.hostFile);
  const replacedHost = JSON.parse(closureHost.toString("utf8"));
  f.write(f.hostFile, { ...replacedHost, revision: replacedHost.revision + 1 });
  assert.equal(nextUsingPeerHome().status, "blocked");
  assert.equal(nextUsingRecoveredHome().status, "blocked");
  assert.equal(planWorkDockerRecovery(f.recoveryAccess(), f.recoveryId), null);
  assert.deepEqual(peerRestart(), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  fs.writeFileSync(f.hostFile, closureHost);
  f.write(peerFile, { ...changedPeer, revision: changedPeer.revision + 1 });
  assert.deepEqual(peerRestart(), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  assert.equal(nextUsingPeerHome().status, "blocked");
  fs.writeFileSync(peerFile, settledPeer);
  assert.equal(nextUsingPeerHome().status, "saved");
  assert.deepEqual(fs.readFileSync(peerFile), settledPeer);
  assert.equal(nextUsingRecoveredHome().status, "saved");
});

/** 認証の未受領を確定するのは、確定済み再起動と四観測の専用回復だけ。 @trace PRL-IT-013 */
test("分割Docker資源回復の認証不存在は再起動確定と二組の同一対象観測を必要とする", (t) => {
  const f = workDockerRecoveryFixture(t);
  const key = "create_subscription_auth_probe";
  publishFixtureDockerResource(f, key);
  const save = (
    request: Parameters<typeof saveWorkDockerResourceRecovery>[2],
  ) =>
    saveWorkDockerResourceRecovery(
      f.recoveryAccess(),
      f.recoveryId,
      request,
      f.observe(),
      f.owner,
    );
  const stopped = save({ kind: "disable" });
  assert.equal(stopped.status, "saved");
  const observations = [
    { round: 1, name: "absent", name_label: "absent" },
    { round: 2, name: "absent", name_label: "absent" },
  ];
  const closure = { kind: "authentication_absence", observations } as const;
  assert.equal(save(closure).status, "blocked");
  const current = JSON.parse(fs.readFileSync(f.file(), "utf8"));
  const book = stopped.record.operation.resources;
  assert.ok(book);
  f.write(f.file(), {
    ...current,
    revision: current.revision + 1,
    operation: {
      ...current.operation,
      dockerRestart: createSettledRestartFixture(stopped.record.operation),
      resources: {
        ...book,
        snapshot: {
          resources: book.snapshot.resources.map((row) =>
            row.key === key ? { ...row, request: "unknown" } : row,
          ),
        },
      },
    },
  });
  const before = f.observe();
  assert.equal(before.status, "observed");
  assert.equal(
    save({ ...closure, observations: observations.slice(0, 1) }).status,
    "blocked",
  );
  assert.equal(
    save({
      ...closure,
      observations: [
        observations[0],
        { ...observations[1], name_label: "unknown" },
      ],
    }).status,
    "blocked",
  );
  assert.equal(
    saveDockerOperationCheckpoint(
      f.access(f.operationId),
      f.recoveryId,
      before.version,
      {
        kind: "cleanup",
        value: {
          snapshot: before.record.operation.resources?.snapshot,
          observations: book.checkpoints.map((row) => ({
            key: row.key,
            observation: row.key === key ? "absent" : "not_requested",
          })),
        },
      },
    ).status,
    "blocked",
  );
  const pending = `${f.file()}.pending`;
  const rename = fs.renameSync;
  const fail = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (args[0] === pending && args[1] === f.file())
        throw Error("synthetic_auth_publication");
      return rename(...args);
    },
  );
  try {
    assert.equal(save(closure).status, "unconfirmed");
  } finally {
    fail.mock.restore();
  }
  const staged = fs.readFileSync(pending);
  assert.equal(
    resumeWorkDockerResourceRecovery(
      f.recoveryAccess(),
      f.recoveryId,
      f.operationId,
      f.owner,
    ).status,
    "blocked",
  );
  assert.deepEqual(fs.readFileSync(pending), staged);
  const result = resumeWorkDockerResourceRecovery(
    f.recoveryAccess(),
    f.recoveryId,
    f.operationId,
    f.owner,
    observations,
  );
  assert.equal(result.status, "saved");
  const saved = result.record.operation.resources?.checkpoints.find(
    (row) => row.key === key,
  );
  assert.equal(saved?.submission, "intent_saved");
  assert.equal(saved.receiptSource, null);
  assert.equal(saved.observation, "absent");
  assert.ok(saved.absenceEvidenceSha256);
  assert.equal(result.record.operation.outcome, null);
  assert.deepEqual(fs.readFileSync(f.file()), staged);
  const recoveredBook = result.record.operation.resources;
  assert.ok(recoveredBook);
  const resumeCleanup = (observation: "unknown" | "absent") =>
    save({
      kind: "cleanup",
      value: {
        snapshot: recoveredBook.snapshot,
        observations: recoveredBook.checkpoints.map((row) => ({
          key: row.key,
          observation: row.key === key ? observation : "not_requested",
        })),
      },
    });
  assert.equal(resumeCleanup("unknown").status, "blocked");
  assert.deepEqual(fs.readFileSync(f.file()), staged);
  assert.deepEqual(resumeCleanup("absent"), result);
  assert.equal(
    readWorkDockerTerminal(f.recoveryAccess(), f.recoveryId).status,
    "unconfirmed",
  );
});

/** 未発行の確定をHost清掃と試行終端から分離する。 @trace PRL-IT-013 */
test("分割Docker未発行回復は両方の元版と排他を照合し、中断した元の試行だけを確定する", async (t) => {
  const f = workDockerRecoveryFixture(t);
  const before = fs.readFileSync(f.file());
  const task = fs.readFileSync(f.taskFile);
  const observed = f.observe();
  assert.equal(observed.status, "observed");
  const write = (
    step: "disable" | "complete",
    proof: object = observed,
    owner = f.owner,
  ) =>
    saveWorkDockerUnissuedRecovery(
      f.recoveryAccess(),
      f.recoveryId,
      step,
      proof,
      owner,
    );
  assert.equal(write("disable", { ...observed }).status, "blocked");
  assert.equal(write("disable", observed, () => false).status, "blocked");
  assert.equal(write("complete").status, "blocked");
  const admission = acquireWorkScopeLock(
    { binding: f.binding, lockDirectory: f.lock },
    "docker-admission",
    "repository",
  );
  assert.equal(admission.status, "acquired");
  try {
    assert.deepEqual(write("disable"), {
      status: "blocked",
      reason: "lock_contended",
    });
  } finally {
    assert.equal(admission.lock.release(), true);
  }
  assert.deepEqual(fs.readFileSync(f.file()), before);
  const disabled = write("disable");
  assert.equal(disabled.status, "saved");
  assert.equal(disabled.record.operation.outcome, null);
  assert.equal(disabled.record.operation.execution.ownerEffect, "disabled");
  assert.equal(write("disable").status, "blocked");
  assert.deepEqual(write("disable", f.observe()), disabled);
  assert.equal(write("complete", f.observe()).status, "blocked");
  const host = observeWorkHostRecord(f.hostAccess(f.operationId), f.hostId);
  assert.equal(host.status, "observed");
  const earlier = f.observe();
  assert.equal(
    saveWorkHostRecord(
      f.hostAccess(f.operationId),
      { ...host.record, phase: "terminal", cleanup: "confirmed" },
      host.version,
    ).status,
    "saved",
  );
  assert.deepEqual(write("complete", earlier), {
    status: "blocked",
    reason: "revision_conflict",
  });
  const completed = write("complete", f.observe());
  assert.equal(completed.status, "saved");
  assert.equal(
    completed.record.operation.outcome?.reason,
    "work_docker_recovery_not_issued",
  );
  assert.deepEqual(write("complete", f.observe()), completed);
  assert.equal(
    readWorkDockerTerminal(f.recoveryAccess(), f.recoveryId).status,
    "unconfirmed",
  );
  assert.equal(
    resolveWorkDockerCompletion(completed, f.binding, f.attempt),
    null,
  );
  assert.deepEqual(fs.readFileSync(f.taskFile), task);
  const authority = {
    mayWrite: () => true,
    observeHostAbsence: () => "fixture-host-boundary",
  };
  const process = {
    pid: 123,
    host: "a".repeat(64),
    boot: "100",
    started: "105",
  };
  const disappeared = { ...process, started: null };
  const settle = (
    observeProcess: (
      pid: number,
    ) => Promise<typeof disappeared | typeof process | null>,
    observeHostAbsence: () => string | null = authority.observeHostAbsence,
    mayWrite = authority.mayWrite,
  ) =>
    settleInterruptedWorkAttemptRecovery(f.recoveryAccess(), f.recoveryId, {
      mayWrite,
      observeHostAbsence,
      observeProcess,
    });
  assert.equal(
    (
      await settle(async () =>
        assert.fail("元プロセスがなければ問い合わせない"),
      )
    ).status,
    "blocked",
  );
  const started = JSON.parse(task.toString("utf8"));
  started.attempts[0].launchProcess = process;
  f.write(f.taskFile, started);
  const startedBytes = fs.readFileSync(f.taskFile);
  const remove = fs.rmSync;
  let retainedLock: string | undefined;
  const releaseFault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      const target = args[0];
      if (
        typeof target === "string" &&
        path.dirname(target) === f.lock &&
        path.basename(target).startsWith("execution-model.docker-home.")
      ) {
        retainedLock = target;
        throw Error("synthetic_interruption_home_lock_release");
      }
      return remove(...args);
    },
  );
  try {
    const failed = await settle(async () =>
      assert.fail("Homeロック解放が不明ならプロセスを問い合わせない"),
    );
    assert.equal(failed.status, "unconfirmed");
    const retained = failed.discloseRetained?.(f.recoveryAccess());
    assert.equal(retained?.recoveryId, f.recoveryId);
    assert.equal(retained?.locks.length, 1);
    assert.ok(retainedLock);
    assert.equal(retained?.locks[0]?.name, path.basename(retainedLock));
    assert.equal(
      failed.discloseRetained?.({
        ...f.recoveryAccess(),
        revalidate: () => false,
      }),
      null,
    );
    assert.deepEqual(fs.readFileSync(f.taskFile), startedBytes);
  } finally {
    releaseFault.mock.restore();
    if (retainedLock) fs.rmSync(retainedLock);
  }
  assert.equal((await settle(async () => null)).status, "blocked");
  assert.equal((await settle(async () => process)).status, "blocked");
  assert.equal(
    (await settle(async () => ({ ...disappeared, host: "b".repeat(64) })))
      .status,
    "blocked",
  );
  assert.equal(
    (
      await settle(
        async () => assert.fail("Hostが未回収なら問い合わせない"),
        () => null,
      )
    ).status,
    "blocked",
  );
  let parent = "original";
  assert.equal(
    (
      await settle(
        async () => {
          parent = "replacement";
          return disappeared;
        },
        () => parent,
      )
    ).status,
    "blocked",
  );
  let authorized = true;
  let hostChecks = 0;
  assert.equal(
    (
      await settle(
        async () => disappeared,
        () => {
          if (++hostChecks >= 3) authorized = false;
          return "original";
        },
        () => authorized,
      )
    ).status,
    "blocked",
  );
  assert.equal(authorized, false);
  assert.deepEqual(fs.readFileSync(f.taskFile), startedBytes);
  assert.equal(fs.existsSync(`${f.taskFile}.pending`), false);
  let replacementBytes: Buffer | undefined;
  assert.equal(
    (
      await settle(async () => {
        const replacement = {
          ...started,
          attempts: [
            {
              ...started.attempts[0],
              launchProcess: { ...process, started: "106" },
            },
          ],
        };
        f.write(f.taskFile, replacement);
        replacementBytes = fs.readFileSync(f.taskFile);
        return disappeared;
      })
    ).status,
    "blocked",
  );
  assert.ok(replacementBytes);
  assert.deepEqual(fs.readFileSync(f.taskFile), replacementBytes);
  assert.equal(fs.existsSync(`${f.taskFile}.pending`), false);
  fs.writeFileSync(f.taskFile, startedBytes);
  const dispatch = acquireWorkScopeLock(
    { binding: f.binding, lockDirectory: f.lock },
    "dispatch",
    f.attempt.workspaceId,
  );
  assert.equal(dispatch.status, "acquired");
  try {
    assert.deepEqual(await settle(async () => disappeared), {
      status: "blocked",
      reason: "work_docker_dispatch_active",
    });
    assert.equal(dispatch.lock.assertLive(), true);
  } finally {
    assert.equal(dispatch.lock.release(), true);
  }
  const anotherHost = "OP-100009";
  f.addHost(
    anotherHost,
    true,
    reserveWorkHostStart(f.binding, anotherHost, f.attempt),
  );
  assert.equal(
    (
      await settle(async () =>
        assert.fail("同じ起動のHostが複数あれば問い合わせない"),
      )
    ).status,
    "blocked",
  );
  fs.unlinkSync(
    path.join(
      f.recovery,
      `host-operation.${recoveryTaskId}.${anotherHost}.json`,
    ),
  );
  const queueFile = path.join(f.root, "workspaces", "direct", "queue.json");
  const queue = fs.readFileSync(queueFile);
  f.write(queueFile, [
    { taskId: f.attempt.taskId.toUpperCase(), attemptId: f.attempt.attemptId },
  ]);
  assert.equal((await settle(async () => disappeared)).status, "blocked");
  fs.writeFileSync(queueFile, queue);
  const rename = fs.renameSync;
  const fails = t.mock.method(
    fs,
    "renameSync",
    (src: fs.PathLike, dest: fs.PathLike) => {
      if (dest === f.taskFile) throw Error("synthetic_task_publication");
      rename(src, dest);
    },
  );
  try {
    assert.equal((await settle(async () => disappeared)).status, "blocked");
    assert.deepEqual(fs.readFileSync(f.taskFile), startedBytes);
    assert.equal(fs.existsSync(`${f.taskFile}.pending`), true);
  } finally {
    fails.mock.restore();
  }
  const recovered = await settle(async (pid) => {
    assert.equal(pid, process.pid);
    return disappeared;
  });
  assert.equal(recovered.status, "recovered");
  const settled = fs.readFileSync(f.taskFile);
  assert.deepEqual(JSON.parse(settled.toString("utf8")).attempts, [
    { ...started.attempts[0], state: "terminal", outcome: "interrupted" },
  ]);
  assert.equal(fs.existsSync(`${f.taskFile}.pending`), false);
  assert.deepEqual(fs.readFileSync(queueFile), queue);
  assert.equal((await settle(async () => disappeared)).status, "recovered");
  assert.deepEqual(fs.readFileSync(f.taskFile), settled);
});

/** 同じHostの元版から再導出できる途中記録だけを再入場で確定する。 @trace PRL-IT-013 */
test("分割Docker未発行回復は同じ元版の途中出版だけを再開する", (t) => {
  const f = workDockerRecoveryFixture(t);
  const file = f.file();
  const pending = `${file}.pending`;
  const before = fs.readFileSync(file);
  const host = fs.readFileSync(f.hostFile);
  const original = f.observe();
  assert.equal(original.status, "observed");
  const rename = fs.renameSync;
  const fail = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (args[0] === pending && args[1] === file)
        throw Error("synthetic_rename_interrupted");
      return rename(...args);
    },
  );
  try {
    const stopped = saveWorkDockerUnissuedRecovery(
      f.recoveryAccess(),
      f.recoveryId,
      "disable",
      original,
      f.owner,
    );
    assert.equal(stopped.status, "unconfirmed");
    assert.equal(stopped.recoveryId, f.recoveryId);
  } finally {
    fail.mock.restore();
  }
  const savedPending = fs.readFileSync(pending);
  const retry = () =>
    resumeWorkDockerUnissuedRecovery(
      f.recoveryAccess(),
      f.recoveryId,
      f.operationId,
      "disable",
      f.owner,
    );
  assert.equal(f.observe().status, "blocked");
  const changed = JSON.parse(host.toString());
  f.write(f.hostFile, { ...changed, revision: changed.revision + 1 });
  assert.deepEqual(retry(), { status: "blocked", reason: "revision_conflict" });
  assert.deepEqual(fs.readFileSync(file), before);
  assert.deepEqual(fs.readFileSync(pending), savedPending);
  fs.writeFileSync(f.hostFile, host);
  assert.equal(retry().status, "saved");
  assert.deepEqual(fs.readFileSync(file), savedPending);
  assert.equal(fs.existsSync(pending), false);
  assert.equal(retry().status, "blocked");
});

/** 失効後の置換を止め、置換済みの不明では元参照を内部にだけ保全する。 @trace PRL-IT-013 */
test("分割Docker未発行回復は置換直前と直後の認可失効を区別する", (t) => {
  const f = workDockerRecoveryFixture(t);
  const file = f.file();
  const pending = `${file}.pending`;
  const before = fs.readFileSync(file);
  let allowed = true;
  const access = { ...f.recoveryAccess(), revalidate: () => allowed };
  const observed = f.observe();
  assert.equal(observed.status, "observed");
  const stopped = saveWorkDockerUnissuedRecovery(
    access,
    f.recoveryId,
    "disable",
    observed,
    (target) => {
      if (fs.existsSync(pending)) allowed = false;
      return f.owner(target);
    },
  );
  assert.equal(stopped.status, "unconfirmed");
  assert.deepEqual(stopped, {
    status: "unconfirmed",
    reason: "authorization_changed",
  });
  assert.deepEqual(fs.readFileSync(file), before);
  const candidate = fs.readFileSync(pending);
  allowed = true;
  assert.equal(stopped.discloseRetained?.(access)?.recoveryId, f.recoveryId);
  const rename = fs.renameSync;
  const revoke = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      rename(...args);
      if (args[0] === pending && args[1] === file) allowed = false;
    },
  );
  try {
    const changed = resumeWorkDockerUnissuedRecovery(
      access,
      f.recoveryId,
      f.operationId,
      "disable",
      f.owner,
    );
    assert.equal(changed.status, "unconfirmed");
    assert.deepEqual(changed, {
      status: "unconfirmed",
      reason: "authorization_changed",
    });
    assert.equal(changed.discloseRetained?.(access), null);
    assert.deepEqual(fs.readFileSync(file), candidate);
    assert.equal(fs.existsSync(pending), false);
    allowed = true;
    assert.equal(changed.discloseRetained?.(access)?.recoveryId, f.recoveryId);
  } finally {
    revoke.mock.restore();
  }
});

/** 元HostのDocker未記録は現在の回復認可でのみ観測できる。 @trace PRL-IT-013 */
test("分割Task Host用のDocker記録不存在の観測は回復認可を読み前後に確認する", (t) => {
  const f = fixture(t);
  const operationId = "OP-100001";
  f.addHost(operationId);
  let allowed = false;
  let revokeDuringRead = false;
  let reads = 0;
  const read = fs.readdirSync;
  const hook = t.mock.method(
    fs,
    "readdirSync",
    (...args: Parameters<typeof read>) => {
      if (args[0] === f.recovery) {
        reads++;
        if (revokeDuringRead) allowed = false;
      }
      return read(...args);
    },
  );
  const access = {
    purpose: "recovery",
    root: { directory: f.repositoryRoot },
    revalidate: () => allowed,
  };
  try {
    assert.equal(readWorkHostDockerClosure(access, operationId), null);
    assert.equal(reads, 0);
    allowed = true;
    assert.equal(readWorkHostDockerClosure(access, "../wrong"), null);
    assert.equal(reads, 0);
    assert.equal(readWorkHostDockerClosure(access, operationId), "no_docker");
    assert.equal(reads, 2);
    revokeDuringRead = true;
    assert.equal(readWorkHostDockerClosure(access, operationId), null);
    assert.equal(reads, 3);
  } finally {
    hook.mock.restore();
  }
});

/** 未発行の回復候補は開始時の正本と確定済みHostの組に限定する。 @trace PRL-IT-013 */
test("同じHostを指すDocker記録が別Task名に移されても、記録なしとして清掃を確定しない", (t) => {
  const f = fixture(t);
  const operationId = "OP-100001";
  f.addHost(operationId);
  const recovery = {
    purpose: "recovery",
    root: { directory: f.repositoryRoot },
    revalidate: () => true,
  };
  assert.equal(readWorkHostDockerClosure(recovery, operationId), "no_docker");
  const saved = registerDockerOperation(
    f.access(operationId),
    f.input(operationId),
  );
  assert.equal(saved.status, "saved");
  const file = f.file();
  const other = path.join(
    f.recovery,
    path
      .basename(file)
      .replace(recoveryTaskId, "00000000-0000-4000-8000-000000cccccc"),
  );
  const original = fs.readFileSync(file);
  fs.renameSync(file, other);
  assert.equal(readWorkHostDockerClosure(recovery, operationId), null);
  assert.equal(fs.existsSync(file), false);
  assert.deepEqual(fs.readFileSync(other), original);
});

/** 未発行の回復候補は開始時の正本と確定済みHostの組に限定する。 @trace PRL-IT-013 */
test("分割Docker未発行回復の候補は状態名ではなく保存内容で決める", (t) => {
  const f = fixture(t);
  const operationId = "OP-100001";
  const ref = `host-operation.${operationId}`;
  f.addHost(operationId);
  const observedHost = observeWorkHostRecord(f.hostAccess(operationId), ref);
  assert.equal(observedHost.status, "observed");
  const host = observedHost.record;
  const saved = registerDockerOperation(
    f.access(operationId),
    f.input(operationId),
  );
  assert.equal(saved.status, "saved");
  const operation = saved.record.operation;
  const prepare = (
    step: Parameters<typeof prepareUnissuedWorkDockerTransition>[3],
    current: Parameters<
      typeof prepareUnissuedWorkDockerTransition
    >[0] = operation,
    savedHost = host,
  ) => prepareUnissuedWorkDockerTransition(current, savedHost, f.binding, step);
  const before = fs.readFileSync(f.file());
  const disabled = prepare("disable");
  assert.ok(disabled);
  assert.equal(disabled.phase, "settling");
  assert.equal(disabled.lease, "released");
  assert.equal(disabled.execution.ownerEffect, "disabled");
  assert.equal(disabled.outcome, null);
  assert.deepEqual(prepare("disable", disabled), disabled);
  assert.equal(prepare("complete", disabled), null);
  const closedHost = {
    ...host,
    phase: "terminal",
    cleanup: "confirmed",
  } as const;
  const terminal = prepare("complete", disabled, closedHost);
  assert.ok(terminal);
  assert.equal(terminal.phase, "terminal");
  assert.deepEqual(terminal.outcome, {
    status: "blocked",
    reason: "work_docker_recovery_not_issued",
    cleanupConfirmed: true,
  });
  assert.deepEqual(prepare("complete", terminal, closedHost), terminal);
  assert.ok(
    inspectDockerOperationRecord(terminal, f.binding, () => closedHost),
  );
  assert.equal(
    inspectDockerOperationRecord(
      {
        ...terminal,
        execution: { ...terminal.execution, sharedWrite: "unknown" },
      },
      f.binding,
      () => closedHost,
    ),
    null,
  );
  assert.equal(prepare("complete", operation, closedHost), null);
  assert.equal(
    prepare("disable", operation, { ...host, purpose: "advice" }),
    null,
  );
  assert.equal(
    prepare("disable", operation, { ...host, operationId: "OP-100002" }),
    null,
  );
  assert.equal(
    prepare("disable", {
      ...operation,
      execution: { ...operation.execution, sharedWrite: "unknown" },
    }),
    null,
  );
  assert.deepEqual(fs.readFileSync(f.file()), before);

  const announced = saveDockerOperationCheckpoint(
    f.access(operationId),
    operation.recoveryId,
    saved.version,
    { kind: "provider_submitting", value: null },
  );
  assert.equal(announced.status, "saved");
  assert.equal(announced.record.operation.phase, "executing");
  assert.equal(prepare("disable", announced.record.operation), null);
});

/** 回復参照を組み立てた後も、選択・除外した実記録の実体と名前集合を応答まで照合する。 @trace PRL-IT-013 */
test("Docker回復参照は別起動の同名差し替えや別nonceの途中版が応答中に現れたら公開しない", (t) => {
  const f = fixture(t);
  const operationId = "OP-100001";
  const peer = "OP-100002";
  const peerTaskId = fixtureOperationId("c");
  const peerNonce = fixtureOperationId("d");
  f.addHost(operationId);
  f.addHost(peer, true, undefined, peerTaskId);
  const target = registerDockerOperation(
    f.access(operationId),
    f.input(operationId),
  );
  const other = registerDockerOperation(
    f.access(peer),
    f.input(peer, otherHome, peerNonce),
  );
  assert.equal(target.status, "saved");
  assert.equal(other.status, "saved");
  const recoveryId = target.record.operation.recoveryId;
  const selected = f.file();
  const ignored = f.file(otherHome, peerNonce, peerTaskId);
  assert.notEqual(other.record.operation.recoveryId, recoveryId);
  const positive = { status: "recorded", recoveryId };
  const capture = () => {
    let confirm: ((publish?: () => boolean) => boolean) | undefined;
    assert.deepEqual(
      readInterruptedWorkDockerReference(
        f.repositoryRoot,
        f.binding,
        recoveryTaskId,
        operationId,
        undefined,
        undefined,
        (check) => {
          confirm = check;
        },
      ),
      positive,
    );
    assert.ok(confirm);
    return confirm;
  };
  for (const file of [selected, ignored]) {
    const confirm = capture();
    assert.equal(
      confirm(() => true),
      true,
    );
    const original = fs.readFileSync(file);
    const parked = `${file}.fixture-original`;
    let called = false;
    try {
      assert.equal(
        confirm(() => {
          called = true;
          fs.renameSync(file, parked);
          fs.writeFileSync(file, original, { flag: "wx" });
          return true;
        }),
        false,
      );
      assert.equal(called, true);
      assert.deepEqual(fs.readFileSync(file), original);
    } finally {
      if (fs.existsSync(parked)) {
        fs.rmSync(file, { force: true });
        fs.renameSync(parked, file);
      }
    }
    assert.equal(
      confirm(() => true),
      true,
    );
  }
  const confirm = capture();
  const pending = `${ignored}.pending`;
  const bytes = fs.readFileSync(ignored);
  try {
    assert.equal(
      confirm(() => {
        fs.writeFileSync(pending, bytes, { flag: "wx" });
        return true;
      }),
      false,
    );
    assert.deepEqual(fs.readFileSync(pending), bytes);
  } finally {
    fs.rmSync(pending, { force: true });
  }
  assert.equal(
    confirm(() => true),
    true,
  );
});

test("分割Docker再起動候補は別Homeも含めて保存版を返し、他Homeの未結果を見落とさない", (t) => {
  const f = fixture(t);
  const one = "OP-100001";
  const two = "OP-100002";
  const otherNonce = fixtureOperationId("d");
  f.addHost(one);
  f.addHost(two);
  const first = registerDockerOperation(f.access(one), f.input(one));
  const second = registerDockerOperation(
    f.access(two),
    f.input(two, otherHome, otherNonce),
  );
  assert.equal(first.status, "saved");
  assert.equal(second.status, "saved");
  const target = first.record.operation.recoveryId;
  const secondId = second.record.operation.recoveryId;
  const access = {
    purpose: "recovery",
    root: { directory: f.repositoryRoot },
    revalidate: () => true,
  };
  const admission = acquireWorkScopeLock(
    { binding: f.binding, lockDirectory: f.lock },
    "docker-admission",
    "repository",
  );
  assert.equal(admission.status, "acquired");
  try {
    assert.deepEqual(inspectWorkDockerRestartScope(access, target), {
      status: "blocked",
      reason: "lock_contended",
    });
  } finally {
    assert.equal(admission.lock.release(), true);
  }
  const preview = inspectWorkDockerRestartScope(access, target);
  assert.equal(preview.status, "observed");
  assert.deepEqual(
    new Set(preview.members.map(({ recoveryId }) => recoveryId)),
    new Set([target, secondId]),
  );
  assert.equal(preview.unresolved, false);
  const secondFile = f.file(otherHome, otherNonce);
  const fileContent = JSON.parse(fs.readFileSync(secondFile, "utf8"));
  const peer = inspectWorkDockerRestartScope(access, secondId);
  assert.equal(peer.status, "observed");
  const pending = {
    requestId: peer.requestId,
    scopeSha256: peer.scopeSha256,
    request: "not_issued",
    cleanup: "not_required",
    result: null,
  };
  f.write(`${secondFile}.pending`, fileContent);
  assert.deepEqual(inspectWorkDockerRestartScope(access, target), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  fs.unlinkSync(`${secondFile}.pending`);
  f.write(secondFile, {
    ...fileContent,
    revision: 2,
    operation: { ...fileContent.operation, dockerRestart: pending },
  });
  assert.deepEqual(inspectWorkDockerRestartScope(access, target), {
    status: "blocked",
    reason: "scope_conflict",
  });
  const reenter = inspectWorkDockerRestartScope(access, secondId);
  assert.equal(reenter.status, "observed");
  assert.equal(reenter.unresolved, true);
  const current = reenter.members.find(
    ({ recoveryId }) => recoveryId === secondId,
  );
  assert.equal(current?.version.revision, 2);
  assert.deepEqual(
    current?.hostVersion,
    preview.members.find(({ recoveryId }) => recoveryId === secondId)
      ?.hostVersion,
  );
  const third = "OP-100003";
  f.addHost(third);
  assert.equal(
    registerDockerOperation(
      f.access(third),
      f.input(third, "e".repeat(64), "f".repeat(64)),
    ).status,
    "saved",
  );
  assert.deepEqual(inspectWorkDockerRestartScope(access, secondId), {
    status: "blocked",
    reason: "scope_conflict",
  });
  assert.deepEqual(
    inspectWorkDockerRestartScope(
      { ...access, revalidate: () => false },
      target,
    ),
    {
      status: "blocked",
      reason: "not_authorized",
    },
  );
  let allowed = true;
  const native = fs.realpathSync.native;
  const observe = t.mock.method(
    fs.realpathSync,
    "native",
    (...args: Parameters<typeof native>) => {
      const result = native(...args);
      if (args[0] === f.recovery) allowed = false;
      return result;
    },
  );
  const lockFile = path.join(
    f.lock,
    scopeName("docker-admission", "repository"),
  );
  const open = fs.openSync;
  let lockOpens = 0;
  const capture = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === lockFile) lockOpens++;
      return open(...args);
    },
  );
  try {
    assert.deepEqual(
      inspectWorkDockerRestartScope(
        { ...access, revalidate: () => allowed },
        target,
      ),
      { status: "blocked", reason: "not_authorized" },
    );
    assert.equal(lockOpens, 0);
  } finally {
    capture.mock.restore();
    observe.mock.restore();
  }
});

test("分割再起動は正確な元版から一件だけ発行前記録を確定し、終端でもTaskの結果を変更しない", (t) => {
  const f = fixture(t);
  const one = "OP-100001";
  const two = "OP-100002";
  const otherNonce = fixtureOperationId("d");
  f.addHost(one);
  f.addHost(two);
  const first = registerDockerOperation(f.access(one), f.input(one));
  const second = registerDockerOperation(
    f.access(two),
    f.input(two, otherHome, otherNonce),
  );
  assert.equal(first.status, "saved");
  assert.equal(second.status, "saved");
  const firstId = first.record.operation.recoveryId;
  const secondId = second.record.operation.recoveryId;
  const access = {
    purpose: "recovery",
    root: { directory: f.repositoryRoot },
    revalidate: () => true,
  };
  const preview = inspectWorkDockerRestartScope(access, firstId);
  const alternate = inspectWorkDockerRestartScope(access, secondId);
  assert.equal(preview.status, "observed");
  assert.equal(alternate.status, "observed");
  assert.equal(Object.isFrozen(preview), true);
  const initial = (scope: typeof preview) => ({
    requestId: scope.requestId,
    scopeSha256: scope.scopeSha256,
    request: "not_issued",
    cleanup: "not_required",
    result: null,
  });
  const before = fs.readFileSync(f.file());
  let observations = 0;
  const fakeScope = new Proxy(preview, {
    get() {
      observations++;
      return "observed";
    },
  });
  assert.deepEqual(
    saveWorkDockerRestartCheckpoint(
      access,
      firstId,
      fakeScope,
      initial(preview),
      () => true,
    ),
    { status: "blocked", reason: "scope_conflict" },
  );
  assert.equal(observations, 0);
  assert.deepEqual(fs.readFileSync(f.file()), before);
  const native = fs.realpathSync.native;
  let ownerChecked = false;
  const alias = t.mock.method(
    fs.realpathSync,
    "native",
    (...args: Parameters<typeof native>) =>
      ownerChecked && args[0] === f.lock
        ? path.join(f.root, "wrong-lock-parent")
        : native(...args),
  );
  const open = fs.openSync;
  let issuedLocks = 0;
  const observeOpen = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[1] === "wx+" || args[1] === "wx") issuedLocks++;
      return open(...args);
    },
  );
  try {
    assert.deepEqual(
      saveWorkDockerRestartCheckpoint(
        access,
        firstId,
        preview,
        initial(preview),
        () => {
          ownerChecked = true;
          return true;
        },
      ),
      { status: "blocked", reason: "storage_unavailable" },
    );
    assert.equal(ownerChecked, true);
    assert.equal(issuedLocks, 0);
  } finally {
    observeOpen.mock.restore();
    alias.mock.restore();
  }
  const peerHost = path.join(
    f.recovery,
    `host-operation.${recoveryTaskId}.${two}.json`,
  );
  const host = JSON.parse(fs.readFileSync(peerHost, "utf8"));
  f.write(peerHost, { ...host, revision: host.revision + 1 });
  assert.deepEqual(
    saveWorkDockerRestartCheckpoint(
      access,
      firstId,
      preview,
      initial(preview),
      () => true,
    ),
    { status: "blocked", reason: "scope_conflict" },
  );
  assert.deepEqual(fs.readFileSync(f.file()), before);
  f.write(peerHost, host);

  const same = inspectWorkDockerRestartScope(access, firstId);
  const other = inspectWorkDockerRestartScope(access, secondId);
  assert.equal(same.status, "observed");
  assert.equal(other.status, "observed");
  const reserved = saveWorkDockerRestartCheckpoint(
    access,
    firstId,
    same,
    initial(same),
    () => true,
  );
  assert.equal(reserved.status, "saved");
  assert.ok(reserved.scope);
  assert.equal(reserved.scope.unresolved, true);
  const mark = dockerRestartAdmissionPath(f.recovery);
  assert.equal(fs.existsSync(mark), true);
  const third = "OP-100003";
  const fresh = f.input(third, "e".repeat(64), "f".repeat(64));
  f.addHost(third);
  const repairJson = repairIdentity(f.binding, "e".repeat(64));
  const repair = prepareRepairOperationRecord(repairJson, f.binding);
  assert.ok(repair);
  const createRepair = {
    expected: null,
    change: { kind: "create", identityJson: repairJson },
  };
  assert.deepEqual(registerDockerOperation(f.access(third), fresh), {
    status: "blocked",
    reason: "restart_active",
  });
  assert.deepEqual(
    saveWorkDockerRepair(access, repair.recoveryId, createRepair, repairOwner),
    {
      status: "blocked",
      reason: "restart_active",
    },
  );
  assert.deepEqual(
    saveWorkDockerRestartCheckpoint(
      access,
      secondId,
      other,
      initial(other),
      () => true,
    ),
    { status: "blocked", reason: "scope_conflict" },
  );
  const requested = {
    ...initial(same),
    request: "unknown",
    cleanup: "pending",
  };
  const request = saveWorkDockerRestartCheckpoint(
    access,
    firstId,
    reserved.scope,
    requested,
    () => true,
  );
  assert.equal(request.status, "saved");
  assert.equal(
    saveDockerOperationCheckpoint(f.access(two), secondId, second.version, {
      kind: "provider_submitting",
      value: null,
    }).status,
    "saved",
  );
  const reopened = inspectWorkDockerRestartScope(access, firstId);
  assert.equal(reopened.status, "observed");
  assert.deepEqual(reopened.checkpoint, requested);
  assert.equal(reopened.requestId, same.requestId);
  assert.deepEqual(
    saveWorkDockerRestartCheckpoint(
      access,
      firstId,
      reopened,
      initial(same),
      () => true,
    ),
    { status: "blocked", reason: "invalid_checkpoint" },
  );

  const finished = saveWorkDockerRestartCheckpoint(
    access,
    firstId,
    reopened,
    {
      ...requested,
      request: "confirmed",
      cleanup: "confirmed",
      result: {
        status: "completed",
        request: "confirmed",
        reason: "docker_restart_completed",
        effectOutcomeUnknown: false,
      },
    },
    () => true,
  );
  assert.equal(finished.status, "saved");
  assert.equal(finished.scope, null);
  assert.equal(fs.existsSync(mark), false);
  const stored = JSON.parse(fs.readFileSync(f.file(), "utf8"));
  const original = JSON.parse(before.toString("utf8"));
  assert.equal(stored.revision, original.revision + 3);
  const { restartBeforeSha256, ...operationEnvelope } = stored;
  assert.match(restartBeforeSha256, /^[a-f0-9]{64}$/u);
  assert.deepEqual(operationEnvelope, {
    ...original,
    revision: stored.revision,
    operation: {
      ...original.operation,
      dockerRestart: finished.checkpoint,
    },
  });
  assert.equal(
    inspectWorkDockerRestartScope(access, secondId).status,
    "observed",
  );
  const otherPending = `${f.file(otherHome, otherNonce)}.pending`;
  fs.writeFileSync(otherPending, "unrelated partial", { flag: "wx" });
  assert.equal(registerDockerOperation(f.access(third), fresh).status, "saved");
  assert.equal(
    saveWorkDockerRepair(access, repair.recoveryId, createRepair, repairOwner)
      .status,
    "saved",
  );
  assert.equal(fs.readFileSync(otherPending, "utf8"), "unrelated partial");
});

test("Host Process: 分割再起動は同じ元版と全本文に一致する途中版だけを別プロセスから確定する", (t) => {
  const f = fixture(t);
  const id = "OP-100001";
  const peer = "OP-100002";
  const otherNonce = fixtureOperationId("d");
  f.addHost(id);
  f.addHost(peer);
  const first = registerDockerOperation(f.access(id), f.input(id));
  const other = registerDockerOperation(
    f.access(peer),
    f.input(peer, otherHome, otherNonce),
  );
  assert.equal(first.status, "saved");
  assert.equal(other.status, "saved");
  const token = first.record.operation.recoveryId;
  const access = {
    purpose: "recovery",
    root: { directory: f.repositoryRoot },
    revalidate: () => true,
  };
  const preview = inspectWorkDockerRestartScope(access, token);
  assert.equal(preview.status, "observed");
  const next = {
    requestId: preview.requestId,
    scopeSha256: preview.scopeSha256,
    request: "not_issued",
    cleanup: "not_required",
    result: null,
  };
  const file = f.file();
  const bytes = fs.readFileSync(file);
  const rename = fs.renameSync;
  const fail = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (args[1] === file) throw Error("synthetic_restart_rename");
      return rename(...args);
    },
  );
  try {
    const result = saveWorkDockerRestartCheckpoint(
      access,
      token,
      preview,
      next,
      () => true,
    );
    assert.deepEqual(result, {
      status: "unconfirmed",
      reason: "publication_unconfirmed",
    });
    assert.deepEqual(fs.readdirSync(f.lock), []);
    assert.deepEqual(fs.readFileSync(file), bytes);
  } finally {
    fail.mock.restore();
  }
  assert.equal(fs.existsSync(`${file}.pending`), true);
  assert.deepEqual(
    saveWorkDockerRestartCheckpoint(access, token, preview, next, () => true),
    {
      status: "blocked",
      reason: "storage_unavailable",
    },
  );
  const pending = `${file}.pending`;
  const pendingBytes = fs.readFileSync(pending);
  const peerFile = f.file(otherHome, otherNonce);
  const peerBytes = fs.readFileSync(peerFile);
  fs.writeFileSync(`${peerFile}.pending`, peerBytes);
  assert.deepEqual(
    resumeWorkDockerRestartCheckpoint(access, token, () => true),
    {
      status: "blocked",
      reason: "storage_unavailable",
    },
  );
  fs.unlinkSync(`${peerFile}.pending`);
  const host = path.join(
    f.recovery,
    `host-operation.${recoveryTaskId}.${peer}.json`,
  );
  const hostBytes = fs.readFileSync(host);
  const hostValue = JSON.parse(hostBytes.toString("utf8"));
  f.write(host, { ...hostValue, revision: hostValue.revision + 1 });
  assert.deepEqual(
    resumeWorkDockerRestartCheckpoint(access, token, () => true),
    {
      status: "blocked",
      reason: "scope_conflict",
    },
  );
  fs.writeFileSync(host, hostBytes);
  const candidate = JSON.parse(pendingBytes.toString("utf8"));
  f.write(pending, { ...candidate, obligations: ["lease_release"] });
  assert.deepEqual(
    resumeWorkDockerRestartCheckpoint(access, token, () => true),
    {
      status: "blocked",
      reason: "scope_conflict",
    },
  );
  assert.deepEqual(fs.readFileSync(file), bytes);
  fs.writeFileSync(pending, pendingBytes);

  const source = new URL("../../src/recovery/docker-home.ts", import.meta.url)
    .href;
  const resumed = JSON.parse(
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `import { resumeWorkDockerRestartCheckpoint } from ${JSON.stringify(source)};
     const [directory, token] = process.argv.slice(1);
     const access = { purpose: "recovery", root: { directory }, revalidate: () => true };
     console.log(JSON.stringify(resumeWorkDockerRestartCheckpoint(access, token, () => true)));`,
        f.repositoryRoot,
        token,
      ],
      { encoding: "utf8", timeout: 8000 },
    ),
  );
  assert.equal(resumed.status, "saved");
  assert.deepEqual(resumed.checkpoint, next);
  assert.equal(resumed.scope, null);
  assert.deepEqual(fs.readFileSync(file), pendingBytes);
  assert.equal(fs.existsSync(pending), false);
  assert.deepEqual(
    resumeWorkDockerRestartCheckpoint(access, token, () => true),
    {
      status: "blocked",
      reason: "scope_conflict",
    },
  );
});

test("受付印だけの残存に同じ参照で再入場でき、終了後の解放不明も成功にしない", async (t) => {
  for (const fault of ["mark_pending", "mark_only", "release"] as const) {
    await t.test(fault, (t) => {
      const f = fixture(t);
      const owner = "OP-100001";
      const peer = "OP-100002";
      f.addHost(owner);
      f.addHost(peer);
      const first = registerDockerOperation(f.access(owner), f.input(owner));
      assert.equal(first.status, "saved");
      const token = first.record.operation.recoveryId;
      const access = {
        purpose: "recovery",
        root: { directory: f.repositoryRoot },
        revalidate: () => true,
      };
      const mark = dockerRestartAdmissionPath(f.recovery);
      const scope = inspectWorkDockerRestartScope(access, token);
      assert.equal(scope.status, "observed");
      const initial = {
        requestId: scope.requestId,
        scopeSha256: scope.scopeSha256,
        request: "not_issued",
        cleanup: "not_required",
        result: null,
      };
      let unconfirmedBytes: Buffer | undefined;
      if (fault === "release") {
        const reserved = saveWorkDockerRestartCheckpoint(
          access,
          token,
          scope,
          initial,
          () => true,
        );
        assert.equal(reserved.status, "saved");
        assert.ok(reserved.scope);
        const requested = saveWorkDockerRestartCheckpoint(
          access,
          token,
          reserved.scope,
          {
            ...initial,
            request: "unknown",
            cleanup: "pending",
          },
          () => true,
        );
        assert.equal(requested.status, "saved");
        assert.ok(requested.scope);
        unconfirmedBytes = fs.readFileSync(f.file());
        assert.deepEqual(
          resumeWorkDockerRestartCheckpoint(access, token, () => true),
          {
            status: "blocked",
            reason: "scope_conflict",
          },
        );
        const unlink = fs.unlinkSync;
        const stop = t.mock.method(
          fs,
          "unlinkSync",
          (...args: Parameters<typeof unlink>) => {
            if (args[0] === mark) throw Error("synthetic_restart_gate_release");
            return unlink(...args);
          },
        );
        try {
          const confirmed = saveWorkDockerRestartCheckpoint(
            access,
            token,
            requested.scope,
            {
              ...initial,
              request: "confirmed",
              cleanup: "confirmed",
              result: {
                status: "completed",
                request: "confirmed",
                effectOutcomeUnknown: false,
                reason: "docker_restart_completed",
              },
            },
            () => true,
          );
          assert.equal(confirmed.status, "unconfirmed");
        } finally {
          stop.mock.restore();
        }
      } else {
        const rename = fs.renameSync;
        const stop = t.mock.method(
          fs,
          "renameSync",
          (...args: Parameters<typeof rename>) => {
            if (fault === "mark_pending" && args[1] === mark)
              throw Error("synthetic_restart_gate_pending");
            return rename(...args);
          },
        );
        const open = fs.openSync;
        const preventCandidate = t.mock.method(
          fs,
          "openSync",
          (...args: Parameters<typeof open>) => {
            if (fault === "mark_only" && args[0] === `${f.file()}.pending`)
              throw Error("synthetic_restart_candidate_denied");
            return open(...args);
          },
        );
        try {
          const result = saveWorkDockerRestartCheckpoint(
            access,
            token,
            scope,
            initial,
            () => true,
          );
          assert.deepEqual(result, {
            status: "unconfirmed",
            reason: "publication_unconfirmed",
          });
          assert.deepEqual(fs.readdirSync(f.lock), []);
        } finally {
          preventCandidate.mock.restore();
          stop.mock.restore();
        }
      }
      const newRequest = f.input(peer, otherHome, "d".repeat(64));
      assert.deepEqual(registerDockerOperation(f.access(peer), newRequest), {
        status: "blocked",
        reason: "restart_active",
      });
      assert.equal(fs.existsSync(`${f.file()}.pending`), false);
      const confirmedBytes = fs.readFileSync(f.file());
      if (unconfirmedBytes) {
        const oldBytes = unconfirmedBytes;
        const hostLock = path.join(f.lock, scopeName("host-record", owner));
        const open = fs.openSync;
        let replace = false;
        const observe = t.mock.method(
          fs,
          "openSync",
          (...args: Parameters<typeof open>) => {
            if (args[0] === mark && fs.existsSync(hostLock)) replace = true;
            return open(...args);
          },
        );
        try {
          assert.notEqual(
            resumeWorkDockerRestartCheckpoint(access, token, () => {
              if (replace) {
                replace = false;
                fs.writeFileSync(f.file(), oldBytes);
              }
              return true;
            }).status,
            "admission_released",
          );
          assert.deepEqual(fs.readFileSync(f.file()), oldBytes);
        } finally {
          observe.mock.restore();
        }
      } else {
        const original = JSON.parse(confirmedBytes.toString("utf8"));
        f.write(f.file(), { ...original, revision: original.revision + 1 });
        assert.deepEqual(
          resumeWorkDockerRestartCheckpoint(access, token, () => true),
          {
            status: "blocked",
            reason: "scope_conflict",
          },
        );
      }
      assert.deepEqual(registerDockerOperation(f.access(peer), newRequest), {
        status: "blocked",
        reason: "restart_active",
      });
      fs.writeFileSync(f.file(), confirmedBytes);
      const resumed = resumeWorkDockerRestartCheckpoint(
        access,
        token,
        () => true,
      );
      assert.equal(resumed.status, "admission_released");
      if (fault === "release")
        assert.equal(resumed.checkpoint?.result?.status, "completed");
      else assert.equal(resumed.checkpoint, null);
      assert.equal(fs.existsSync(mark), false);
      assert.equal(fs.existsSync(`${mark}.pending`), false);
      assert.equal(
        registerDockerOperation(f.access(peer), newRequest).status,
        "saved",
      );
    });
  }
});

test("Docker開始記録の回復参照は実在する元の候補だけに返す", async (t) => {
  for (const fault of [
    "missing",
    "matching_pending",
    "wrong_pending",
    "both_names",
    "rename_completed",
  ] as const) {
    await t.test(fault, (local) => {
      const f = fixture(local);
      const operationId = "OP-100005";
      f.addHost(operationId);
      const operation = prepareDockerOperationRecord(
        f.input(operationId),
        f.binding,
      );
      assert.ok(operation);
      const stored = f.file();
      const pending = `${stored}.pending`;
      const name = scopeName("docker-admission", "repository");
      const lock = path.join(f.lock, name);
      const open = fs.openSync;
      const rename = fs.renameSync;
      const remove = fs.rmSync;
      let candidateBytes: Buffer | undefined;
      let recordReads = 0;
      let revokedDuringRead = false;
      let revokeOnRead = false;
      const creation = local.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          if ((args[0] === stored || args[0] === pending) && args[1] === "r") {
            recordReads++;
            if (revokeOnRead) revokedDuringRead = true;
          }
          if (fault === "missing" && args[0] === pending && args[1] === "wx")
            throw Error("fixture_docker_pending_not_created");
          return open(...args);
        },
      );
      const replacement = local.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof rename>) => {
          if (args[0] !== pending || args[1] !== stored) return rename(...args);
          candidateBytes = fs.readFileSync(pending);
          if (fault === "wrong_pending") {
            const substituted = JSON.parse(candidateBytes.toString("utf8"));
            substituted.revision++;
            fs.writeFileSync(
              pending,
              `${JSON.stringify(substituted, null, 2)}\n`,
            );
          }
          if (fault === "both_names") fs.writeFileSync(stored, candidateBytes);
          if (fault === "rename_completed") rename(...args);
          throw Error("fixture_docker_pending_not_published");
        },
      );
      const release = local.mock.method(
        fs,
        "rmSync",
        (...args: Parameters<typeof remove>) => {
          if (args[0] === lock) throw Error("fixture_docker_lock_not_released");
          return remove(...args);
        },
      );
      const access = f.access(operationId);
      try {
        const result = registerDockerOperation(access, f.input(operationId));
        assert.equal(result.status, "unconfirmed");
        assert.equal(
          fs.existsSync(stored),
          fault === "both_names" || fault === "rename_completed",
        );
        assert.equal(
          fs.existsSync(pending),
          fault !== "missing" && fault !== "rename_completed",
        );
        if (fault !== "missing") {
          assert.ok(candidateBytes);
          assert.equal(
            fs
              .readFileSync(fault === "rename_completed" ? stored : pending)
              .equals(candidateBytes),
            fault !== "wrong_pending",
          );
        }
        assert.equal(fs.existsSync(lock), true);
        const retained = result.discloseRetained?.(access);
        assert.equal(retained?.locks[0]?.name, name);
        assert.equal(retained?.locks.length, 1);
        const copy = { ...result };
        assert.equal(copy.discloseRetained, undefined);
        assert.equal(result.discloseRetained?.call(copy, access), null);
        assert.deepEqual(JSON.parse(JSON.stringify(result)), { ...result });
        assert.deepEqual(
          observeLockGeneration({
            directory: f.lock,
            name,
            identity: workLockIdentity(f.binding, name),
          }),
          {
            status: "present",
            generation: retained?.locks[0]?.generation,
          },
        );
        const beforeDeniedReads = recordReads;
        assert.equal(result.discloseRetained?.(f.access("OP-100006")), null);
        assert.equal(
          result.discloseRetained?.(f.access(operationId, () => false)),
          null,
        );
        assert.equal(recordReads, beforeDeniedReads);
        const expected =
          fault === "matching_pending" || fault === "rename_completed"
            ? operation.recoveryId
            : undefined;
        assert.equal(result.recoveryId, expected);
        assert.equal(retained?.recoveryId, expected);
        if (expected) {
          const changingAccess = f.access(
            operationId,
            () => !revokedDuringRead,
          );
          revokeOnRead = true;
          assert.equal(result.discloseRetained?.(changingAccess), null);
          assert.equal(revokedDuringRead, true);
          revokeOnRead = false;
          assert.equal(result.discloseRetained?.(access)?.recoveryId, expected);
        }
      } finally {
        creation.mock.restore();
        replacement.mock.restore();
        release.mock.restore();
      }
    });
  }
});

test("Docker開始の記録は同じHostで一回だけ保存し、同Homeの先行操作と別Homeのnonce重複を断る", (t) => {
  const { input, access, addHost, file, recovery } = fixture(t);
  const one = "OP-100001";
  const two = "OP-100002";
  assert.deepEqual(registerDockerOperation(access(one), input(one)), {
    status: "blocked",
    reason: "host_unavailable",
  });
  addHost(one);
  addHost(two);
  const first = registerDockerOperation(access(one), input(one));
  assert.equal(first.status, "saved");
  assert.equal(first.version.revision, 1);
  assert.equal(first.record.operation.execution.providerStart, "not_started");
  assert.deepEqual(first.record.obligations, []);
  assert.deepEqual(
    observeDockerOperationRecord(
      access(one),
      first.record.operation.recoveryId,
    ),
    {
      ...first,
      status: "observed",
    },
  );
  assert.deepEqual(
    observeDockerOperationRecord(
      access(two),
      first.record.operation.recoveryId,
    ),
    { status: "missing" },
  );
  const pendingHost = path.join(
    recovery,
    `host-operation.${recoveryTaskId}.${one}.json.pending`,
  );
  fs.writeFileSync(pendingHost, "partial", { flag: "wx" });
  assert.deepEqual(
    observeDockerOperationRecord(
      access(two),
      first.record.operation.recoveryId,
    ),
    { status: "missing" },
  );
  assert.deepEqual(
    observeDockerOperationRecord(
      access(one),
      first.record.operation.recoveryId,
    ),
    { status: "blocked", reason: "storage_unavailable" },
  );
  fs.rmSync(pendingHost);
  assert.deepEqual(
    registerDockerOperation(access(two), input(two, otherHome)),
    {
      status: "blocked",
      reason: "already_exists",
    },
  );
  const otherNonce = fixtureOperationId("d");
  assert.deepEqual(
    registerDockerOperation(access(two), input(two, firstHome, otherNonce)),
    {
      status: "blocked",
      reason: "home_not_ready",
    },
  );
  assert.equal(fs.existsSync(file(firstHome, otherNonce)), false);
  assert.equal(
    registerDockerOperation(access(two), input(two, otherHome, otherNonce))
      .status,
    "saved",
  );
});

test("分割修復は同じロックと元版を照合し、初回と更新の途中版だけを再入場できる", (t) => {
  const {
    input,
    access,
    addHost,
    binding,
    recovery,
    lock,
    repositoryRoot,
    write,
  } = fixture(t);
  const file = path.join(recovery, "docker-repair.json");
  const pending = `${file}.pending`;
  const authority = {
    purpose: "recovery",
    root: { directory: repositoryRoot },
    revalidate: () => true,
  };
  const identityJson = repairIdentity(binding, "e".repeat(64));
  const repair = prepareRepairOperationRecord(identityJson, binding);
  assert.ok(repair);
  const key = repair.recoveryId;
  const create = { expected: null, change: { kind: "create", identityJson } };
  const held = acquireWorkScopeLock(
    { binding, lockDirectory: lock },
    "docker-admission",
    "repository",
  );
  assert.equal(held.status, "acquired");
  try {
    assert.deepEqual(
      saveWorkDockerRepair(authority, key, create, repairOwner),
      {
        status: "blocked",
        reason: "work_contended",
      },
    );
  } finally {
    assert.equal(held.lock.release(), true);
  }
  const host = "OP-100003";
  addHost(host);
  assert.equal(
    registerDockerOperation(access(host), input(host, otherHome, firstNonce))
      .status,
    "saved",
  );
  const collision = prepareRepairOperationRecord(
    repairIdentity(binding, "b".repeat(64)),
    binding,
  );
  assert.ok(collision);
  // Docker TaskのUUIDと修復の64桁nonceは、同じ識別子の集合には属さない。
  assert.notEqual(
    firstNonce,
    JSON.parse(collision.identityJson).operationNonce,
  );
  assert.equal(fs.existsSync(file), false);
  const rename = fs.renameSync;
  const interrupt = (request: unknown) => {
    const fault = t.mock.method(
      fs,
      "renameSync",
      (from: fs.PathLike, to: fs.PathLike) => {
        if (from === pending && to === file)
          throw Error("synthetic_publish_stop");
        return rename(from, to);
      },
    );
    try {
      assert.deepEqual(
        saveWorkDockerRepair(authority, key, request, repairOwner),
        {
          status: "unconfirmed",
          publication: "unconfirmed",
          recoveryId: key,
        },
      );
    } finally {
      fault.mock.restore();
    }
  };
  interrupt(create);
  assert.equal(fs.existsSync(file), false);
  assert.equal(readWorkDockerRepair(authority, key).status, "unconfirmed");
  assert.equal(
    resumeWorkDockerRepair(authority, collision.recoveryId, repairOwner).status,
    "missing",
  );
  assert.equal(
    registerDockerOperation(
      access(host),
      input(host, firstHome, "f".repeat(64)),
    ).status,
    "blocked",
  );
  const started = resumeWorkDockerRepair(authority, key, repairOwner);
  assert.ok(started.status === "saved");
  assert.equal(started.version.revision, 1);
  const before = fs.readFileSync(file, "utf8");
  const checkpoint = {
    actions: Object.fromEntries(
      REPAIR_ACTIONS.map((key) => [
        key,
        {
          intent: "not_saved",
          request: "not_issued",
          result: "unobserved",
        },
      ]),
    ),
    directories: Object.fromEntries(
      REPAIR_DIRECTORIES.map((key) => [
        key,
        {
          expected: null,
          source: { state: "unobserved", identity: null },
          retained: { state: "unobserved", identity: null },
        },
      ]),
    ),
    engine: "unobserved",
    stale: "unknown",
    hostSafety: "unknown",
    cleanup: "not_requested",
    cleanupFailure: null,
  };
  const change = {
    kind: "checkpoint",
    update: {
      phase: "repairing",
      disposition: "not_applicable",
      checkpoint,
      primaryFailure: null,
      outcome: null,
    },
  };
  interrupt({ expected: started.version, change });
  assert.equal(fs.readFileSync(file, "utf8"), before);
  const exact = JSON.parse(fs.readFileSync(pending, "utf8"));
  const stale = {
    ...exact,
    previous: { ...exact.previous, payloadSha256: "0".repeat(64) },
  };
  write(pending, stale);
  assert.equal(
    resumeWorkDockerRepair(authority, key, repairOwner).status,
    "unconfirmed",
  );
  assert.equal(fs.readFileSync(file, "utf8"), before);
  assert.deepEqual(JSON.parse(fs.readFileSync(pending, "utf8")), stale);
  write(pending, exact);
  const saved = resumeWorkDockerRepair(authority, key, repairOwner);
  assert.ok(saved.status === "saved");
  assert.equal(saved.version.revision, 2);
  assert.equal(fs.existsSync(pending), false);
  assert.deepEqual(readWorkDockerRepair(authority, key), {
    ...saved,
    status: "observed",
  });
  assert.deepEqual(
    saveWorkDockerRepair(
      authority,
      key,
      { expected: started.version, change },
      repairOwner,
    ),
    {
      status: "blocked",
      reason: "revision_conflict",
    },
  );
  assert.deepEqual(
    saveWorkDockerRepair(
      authority,
      key,
      { expected: saved.version, change },
      repairOwner,
    ),
    saved,
  );
  assert.deepEqual(
    readWorkDockerRepair({ ...authority, revalidate: () => false }, key),
    {
      status: "blocked",
      reason: "not_authorized",
    },
  );
});

test("修復の初回記録を発行できなければ回復IDを返さない", (t) => {
  const { binding, recovery, lock, repositoryRoot } = fixture(t);
  const file = path.join(recovery, "docker-repair.json");
  const lockFile = path.join(lock, scopeName("docker-admission", "repository"));
  const identityJson = repairIdentity(binding, "e".repeat(64));
  const repair = prepareRepairOperationRecord(identityJson, binding);
  assert.ok(repair);
  const authority = {
    purpose: "recovery",
    root: { directory: repositoryRoot },
    revalidate: () => true,
  };
  const open = fs.openSync;
  const remove = fs.rmSync;
  let attempts = 0;
  let retained: Buffer | undefined;
  const beforeWrite = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === `${file}.pending` && args[1] === "wx") {
        attempts++;
        throw Error("fixture_docker_repair_record_not_written");
      }
      return open(...args);
    },
  );
  const release = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === lockFile) {
        retained = fs.readFileSync(lockFile);
        throw Error("fixture_docker_repair_lock_retained");
      }
      return remove(...args);
    },
  );
  try {
    const result = saveWorkDockerRepair(
      authority,
      repair.recoveryId,
      { expected: null, change: { kind: "create", identityJson } },
      repairOwner,
    );
    assert.equal(attempts, 1);
    assert.ok(retained);
    assert.deepEqual(fs.readFileSync(lockFile), retained);
    assert.equal(fs.existsSync(file), false);
    assert.equal(fs.existsSync(`${file}.pending`), false);
    assert.deepEqual(result, {
      status: "unconfirmed",
      publication: "unconfirmed",
    });
  } finally {
    release.mock.restore();
    beforeWrite.mock.restore();
  }
});

test("修復のロック取得前の失効は発行せず、置換後の失効は回復参照を保全する", (t) => {
  const { binding, recovery, lock, repositoryRoot } = fixture(t);
  const name = scopeName("docker-admission", "repository");
  const lockFile = path.join(lock, name);
  const file = path.join(recovery, "docker-repair.json");
  const identityJson = repairIdentity(binding, "e".repeat(64));
  const repair = prepareRepairOperationRecord(identityJson, binding);
  assert.ok(repair);
  const key = repair.recoveryId;
  const create = { expected: null, change: { kind: "create", identityJson } };
  let allowed = true;
  const authority = {
    purpose: "recovery",
    root: { directory: repositoryRoot },
    revalidate: () => allowed,
  };
  const native = fs.realpathSync.native;
  const observe = t.mock.method(
    fs.realpathSync,
    "native",
    (...args: Parameters<typeof native>) => {
      const result = native(...args);
      if (args[0] === recovery) allowed = false;
      return result;
    },
  );
  const open = fs.openSync;
  let lockOpens = 0;
  const capture = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === lockFile) lockOpens++;
      return open(...args);
    },
  );
  try {
    assert.deepEqual(
      saveWorkDockerRepair(authority, key, create, repairOwner),
      {
        status: "blocked",
        reason: "not_authorized",
      },
    );
    assert.equal(lockOpens, 0);
    assert.equal(fs.existsSync(file), false);
  } finally {
    capture.mock.restore();
    observe.mock.restore();
  }
  allowed = true;
  assert.deepEqual(
    saveWorkDockerRepair(authority, key, create, () => false),
    {
      status: "blocked",
      reason: "not_authorized",
    },
  );
  assert.equal(fs.existsSync(lockFile), false);
  let changedArea = false;
  const alias = t.mock.method(
    fs.realpathSync,
    "native",
    (...args: Parameters<typeof native>) =>
      changedArea && args[0] === recovery
        ? `${recovery}-other`
        : native(...args),
  );
  const checkOpens = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === lockFile) lockOpens++;
      return open(...args);
    },
  );
  try {
    assert.deepEqual(
      saveWorkDockerRepair(authority, key, create, () => (changedArea = true)),
      {
        status: "blocked",
        reason: "storage_unavailable",
      },
    );
    assert.equal(lockOpens, 0);
  } finally {
    checkOpens.mock.restore();
    alias.mock.restore();
  }
  const rename = fs.renameSync;
  const remove = fs.rmSync;
  let published: Buffer | undefined;
  let retained: Buffer | undefined;
  const revoke = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      const result = rename(...args);
      if (args[1] === file) {
        published = fs.readFileSync(file);
        allowed = false;
      }
      return result;
    },
  );
  const hold = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === lockFile) {
        retained = fs.readFileSync(lockFile);
        throw Error("synthetic_release_unknown");
      }
      return remove(...args);
    },
  );
  try {
    const result = saveWorkDockerRepair(authority, key, create, repairOwner);
    assert.deepEqual(result, { status: "unconfirmed" });
    assert.deepEqual(readWorkDockerRepair(authority, key), {
      status: "blocked",
      reason: "not_authorized",
    });
    assert.ok(published && retained);
    assert.deepEqual(fs.readFileSync(file), published);
    assert.equal(JSON.parse(published.toString()).record.recoveryId, key);
    assert.deepEqual(fs.readFileSync(lockFile), retained);
    allowed = true;
    assert.deepEqual(readWorkDockerRepair(authority, key), {
      status: "blocked",
      reason: "work_contended",
    });
  } finally {
    hold.mock.restore();
    revoke.mock.restore();
  }
});

test("解放不明でも存在しない修復IDを返さず照会ロックは保全する", (t) => {
  const { lock, repositoryRoot } = fixture(t);
  const lockFile = path.join(lock, scopeName("docker-admission", "repository"));
  const remove = fs.rmSync;
  let allowed = true;
  let revokeOnRelease = false;
  let exactLock: Buffer | undefined;
  const hold = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === lockFile) {
        exactLock = fs.readFileSync(lockFile);
        if (revokeOnRelease) allowed = false;
        throw Error("synthetic_release_unknown");
      }
      return remove(...args);
    },
  );
  const authority = {
    purpose: "recovery",
    root: { directory: repositoryRoot },
    revalidate: () => allowed,
  };
  try {
    const result = readWorkDockerRepair(
      authority,
      `docker-repair.${"0".repeat(64)}.${"1".repeat(64)}`,
    );
    assert.deepEqual(result, {
      status: "unconfirmed",
      publication: "not_issued",
    });
    assert.ok(exactLock);
    assert.deepEqual(fs.readFileSync(lockFile), exactLock);
    fs.unlinkSync(lockFile);
    revokeOnRelease = true;
    const key = `docker-repair.${"0".repeat(64)}.${"1".repeat(64)}`;
    const observed = readWorkDockerRepairRecovery(authority, key);
    assert.deepEqual(observed, { status: "unconfirmed", lockReleased: false });
    assert.ok("discloseReadRetention" in observed);
    assert.equal(observed.discloseReadRetention?.(authority), null);
    allowed = true;
    const retained = observed.discloseReadRetention?.(authority);
    assert.equal(retained?.targetId, key);
    assert.equal(
      retained?.locks[0]?.generation,
      JSON.parse(exactLock.toString()).generation,
    );
    assert.equal({ ...observed }.discloseReadRetention, undefined);
  } finally {
    hold.mock.restore();
  }
});

test("修復中・途中記録・Hostロック競合ではDocker開始記録を作らない", (t) => {
  const {
    input,
    access,
    addHost,
    binding,
    recovery,
    lock,
    file,
    write,
    repositoryRoot,
  } = fixture(t);
  const id = "OP-100003";
  addHost(id);
  const savedRepair = prepareRepairOperationRecord(
    repairIdentity(binding, "e".repeat(64)),
    binding,
  );
  assert.ok(savedRepair);
  const repairFile = path.join(recovery, "docker-repair.json");
  assert.equal(
    saveWorkDockerRepair(
      {
        purpose: "recovery",
        root: { directory: repositoryRoot },
        revalidate: () => true,
      },
      savedRepair.recoveryId,
      {
        expected: null,
        change: { kind: "create", identityJson: savedRepair.identityJson },
      },
      repairOwner,
    ).status,
    "saved",
  );
  const repair = savedRepair;
  assert.deepEqual(registerDockerOperation(access(id), input(id, otherHome)), {
    status: "blocked",
    reason: "repair_active",
  });
  write(repairFile, {
    binding,
    revision: 1,
    previous: null,
    record: {
      ...repair,
      phase: "terminal",
      outcome: {
        status: "cancelled",
        reason: "docker_repair_cancelled",
        cleanupConfirmed: true,
      },
    },
  });
  assert.deepEqual(
    registerDockerOperation(access(id), input(id, otherHome, "e".repeat(64))),
    {
      status: "blocked",
      reason: "storage_unavailable",
    },
  );
  fs.renameSync(repairFile, `${repairFile}.pending`);
  assert.deepEqual(registerDockerOperation(access(id), input(id)), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  fs.rmSync(`${repairFile}.pending`);
  const held = acquireLock({
    directory: lock,
    name: scopeName("host-record", id),
    identity: "test-host-checkpoint",
  });
  assert.equal(held.status, "acquired");
  try {
    assert.deepEqual(registerDockerOperation(access(id), input(id)), {
      status: "blocked",
      reason: "lock_contended",
    });
  } finally {
    assert.equal(held.lock.release(), true);
  }
  fs.writeFileSync(`${file(otherHome)}.pending`, "partial", { flag: "wx" });
  assert.deepEqual(registerDockerOperation(access(id), input(id)), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  fs.rmSync(`${file(otherHome)}.pending`);
  assert.equal(fs.existsSync(file()), false);
  assert.equal(fs.existsSync(file(otherHome)), false);
});

/** @trace PRL-IT-013 Taskの通常更新と中断回復は、分割された修復記録を所有しない。 */
test("開始済みTaskの更新と中断回復はDocker修復の記録を作らず、あれば同じ版を保全する", async (t) => {
  for (const repairState of ["absent", "active", "completed"] as const) {
    await t.test(repairState, async (t) => {
      const f = workDockerRecoveryFixture(t);
      const runningId = "OP-100002";
      f.addHost(
        runningId,
        true,
        undefined,
        "00000000-0000-4000-8000-000000000102",
      );
      const running = registerDockerOperation(
        f.access(runningId),
        f.input(runningId, otherHome, "d".repeat(64)),
      );
      assert.equal(running.status, "saved");
      // 技術回復は修復中に発行できない。先にその確定版を作り、Task終端の保存と分ける。
      const write = (step: "disable" | "complete") =>
        saveWorkDockerUnissuedRecovery(
          f.recoveryAccess(),
          f.recoveryId,
          step,
          f.observe(),
          f.owner,
        );
      assert.equal(write("disable").status, "saved");
      const host = observeWorkHostRecord(f.hostAccess(f.operationId), f.hostId);
      assert.equal(host.status, "observed");
      assert.equal(
        saveWorkHostRecord(
          f.hostAccess(f.operationId),
          { ...host.record, phase: "terminal", cleanup: "confirmed" },
          host.version,
        ).status,
        "saved",
      );
      const completed = write("complete");
      assert.equal(completed.status, "saved");
      assert.equal(
        completed.record.operation.outcome?.reason,
        "work_docker_recovery_not_issued",
      );
      const dockerBytes = fs.readFileSync(f.file());
      const repairFile = path.join(f.recovery, "docker-repair.json");
      assert.throws(() => fs.lstatSync(repairFile), { code: "ENOENT" });
      const repair = prepareRepairOperationRecord(
        repairIdentity(f.binding, "e".repeat(64)),
        f.binding,
      );
      assert.ok(repair);
      let repairBytes: Buffer | null = null;
      if (repairState !== "absent") {
        const saved = saveWorkDockerRepair(
          f.recoveryAccess(),
          repair.recoveryId,
          {
            expected: null,
            change: { kind: "create", identityJson: repair.identityJson },
          },
          repairOwner,
        );
        assert.equal(saved.status, "saved");
        assert.equal(saved.completedAt, null);
        if (repairState === "completed") {
          // 代役の修復が回収を確定した版。終端印は製品の修復Writerで確定する。
          const record = repair;
          f.write(repairFile, {
            binding: f.binding,
            revision: 2,
            previous: saved.version,
            record: {
              ...record,
              phase: "settling",
              checkpoint: {
                actions: Object.fromEntries(
                  REPAIR_ACTIONS.map((key) => [
                    key,
                    key.startsWith("retain_")
                      ? {
                          intent: "not_saved",
                          request: "not_issued",
                          result: "not_required",
                        }
                      : {
                          intent: "saved",
                          request: "issued",
                          result: "confirmed",
                        },
                  ]),
                ),
                directories: Object.fromEntries(
                  REPAIR_DIRECTORIES.map((key) => [
                    key,
                    {
                      expected: null,
                      source: { state: "absent", identity: null },
                      retained: { state: "absent", identity: null },
                    },
                  ]),
                ),
                engine: "ready",
                stale: "absent",
                hostSafety: "safe",
                cleanup: "confirmed",
                cleanupFailure: null,
              },
              outcome: {
                status: "recovered",
                reason: "docker_repair_recovered",
                cleanupConfirmed: true,
              },
            },
          });
          const observed = readWorkDockerRepair(
            f.recoveryAccess(),
            repair.recoveryId,
          );
          assert.equal(observed.status, "observed");
          const closed = saveWorkDockerRepair(
            f.recoveryAccess(),
            repair.recoveryId,
            { expected: observed.version, change: { kind: "complete" } },
            repairOwner,
          );
          assert.equal(closed.status, "saved");
          assert.ok(closed.completedAt);
        }
        repairBytes = fs.readFileSync(repairFile);
      }
      const assertRepairPreserved = () => {
        if (repairBytes)
          assert.deepEqual(fs.readFileSync(repairFile), repairBytes);
        else assert.throws(() => fs.lstatSync(repairFile), { code: "ENOENT" });
        assert.throws(() => fs.lstatSync(`${repairFile}.pending`), {
          code: "ENOENT",
        });
      };
      const ordinary = saveDockerOperationCheckpoint(
        f.access(runningId),
        running.record.operation.recoveryId,
        running.version,
        { kind: "provider_submitting", value: null },
      );
      assert.equal(ordinary.status, "saved");
      assert.equal(ordinary.version.revision, running.version.revision + 1);
      assertRepairPreserved();

      const launch = {
        pid: 123,
        host: "a".repeat(64),
        boot: "100",
        started: "105",
      };
      const task = JSON.parse(fs.readFileSync(f.taskFile, "utf8"));
      task.attempts[0].launchProcess = launch;
      f.write(f.taskFile, task);
      const settle = (
        observeProcess = async () => ({ ...launch, started: null }),
      ) =>
        settleInterruptedWorkAttemptRecovery(f.recoveryAccess(), f.recoveryId, {
          mayWrite: () => true,
          observeProcess,
          observeHostAbsence: () => "fixture-host-boundary",
        });
      if (repairState === "active") {
        const before = fs.readFileSync(f.taskFile);
        const called = t.mock.fn(async () => ({ ...launch, started: null }));
        assert.deepEqual(await settle(called), {
          status: "blocked",
          reason: "work_docker_terminal_unconfirmed",
        });
        assert.equal(called.mock.callCount(), 0);
        assert.deepEqual(fs.readFileSync(f.taskFile), before);
      } else {
        assert.deepEqual(await settle(), { status: "recovered" });
        const terminal = fs.readFileSync(f.taskFile);
        assert.deepEqual(JSON.parse(terminal.toString()).attempts, [
          { ...task.attempts[0], state: "terminal", outcome: "interrupted" },
        ]);
        assert.deepEqual(await settle(), { status: "recovered" });
        assert.deepEqual(fs.readFileSync(f.taskFile), terminal);
      }
      assertRepairPreserved();
      assert.deepEqual(fs.readFileSync(f.file()), dockerBytes);
    });
  }
});

test("Host Process: 別プロセスの回復読取りは元の記録だけを観測し、書込みと終端権限は得ない", async (t) => {
  const { repositoryRoot, recovery, input, access, hostAccess, addHost, file } =
    fixture(t);
  const operationId = "OP-100010";
  addHost(operationId);
  const hostId = `host-operation.${operationId}`;
  const host = observeWorkHostRecord(hostAccess(operationId), hostId);
  assert.equal(host.status, "observed");
  const saved = registerDockerOperation(
    access(operationId),
    input(operationId),
  );
  assert.equal(saved.status, "saved");
  const { recoveryId } = saved.record.operation;
  const recoveryAccess = {
    purpose: "recovery",
    root: { directory: repositoryRoot },
    revalidate: () => true,
  };
  assert.deepEqual(
    observeDockerRecoveryRecord(access(operationId), recoveryId),
    {
      status: "blocked",
      reason: "not_authorized",
    },
  );
  const url = new URL("../../src/recovery/docker-home.ts", import.meta.url)
    .href;
  const source = `
    import { observeDockerRecoveryRecord, prepareDockerSettlement, saveDockerOperationCheckpoint } from ${JSON.stringify(url)};
    const access = { purpose: "recovery", root: { directory: ${JSON.stringify(repositoryRoot)} }, revalidate: () => true };
    const id = ${JSON.stringify(recoveryId)};
    const result = observeDockerRecoveryRecord(access, id);
    process.send({
      result, settlement: prepareDockerSettlement(access, id, "task"),
      write: saveDockerOperationCheckpoint(access, id, result.version, { kind: "provider_submitting", value: null }),
    });
  `;
  const childResult = await new Promise<unknown>((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["--input-type=module", "-e", source],
      {
        stdio: ["ignore", "ignore", "inherit", "ipc"],
        windowsHide: true,
        timeout: 10_000,
      },
    );
    let message: unknown;
    child.once("message", (value) => {
      message = value;
    });
    child.once("error", reject);
    child.once("close", (code) => {
      if (code === 0 && message !== undefined) resolve(message);
      else reject(new Error("docker_recovery_read_child_unconfirmed"));
    });
  });
  assert.deepEqual(childResult, {
    result: {
      ...saved,
      status: "observed",
      host: { operationId, cleanup: "not_requested", version: host.version },
      attempt: {
        taskId: recoveryTaskId,
        attemptId: `fixture-${operationId}`,
        workspaceId: "direct",
        launchGeneration: "fixture-launch",
      },
    },
    settlement: null,
    write: { status: "blocked", reason: "not_authorized" },
  });
  const changed = `${recoveryId.slice(0, -1)}${recoveryId.endsWith("a") ? "b" : "a"}`;
  assert.deepEqual(readWorkDockerRecovery(recoveryAccess, recoveryId), {
    status: "recorded",
    record: saved.record.operation,
    hostCleanup: "not_requested",
    attempt: {
      taskId: recoveryTaskId,
      attemptId: `fixture-${operationId}`,
      workspaceId: "direct",
    },
  });
  const hostPending = path.join(
    recovery,
    `host-operation.${recoveryTaskId}.${operationId}.json.pending`,
  );
  fs.writeFileSync(hostPending, "unconfirmed");
  assert.deepEqual(observeDockerRecoveryRecord(recoveryAccess, changed), {
    status: "missing",
  });
  assert.deepEqual(readWorkDockerRecovery(recoveryAccess, changed), {
    status: "missing",
  });
  assert.equal(
    readWorkDockerRecovery(recoveryAccess, recoveryId).status,
    "unconfirmed",
  );
  assert.deepEqual(observeDockerRecoveryRecord(recoveryAccess, recoveryId), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  fs.unlinkSync(hostPending);
  const hostChanged = saveWorkHostRecord(
    hostAccess(operationId),
    { ...host.record, cleanup: "pending" },
    host.version,
  );
  assert.equal(hostChanged.status, "saved");
  assert.notDeepEqual(hostChanged.version, host.version);
  assert.deepEqual(observeDockerRecoveryRecord(recoveryAccess, recoveryId), {
    ...saved,
    status: "observed",
    host: { operationId, cleanup: "pending", version: hostChanged.version },
    attempt: {
      taskId: recoveryTaskId,
      attemptId: `fixture-${operationId}`,
      workspaceId: "direct",
      launchGeneration: "fixture-launch",
    },
  });
  const pending = `${file()}.pending`;
  fs.writeFileSync(pending, "unconfirmed");
  assert.deepEqual(observeDockerRecoveryRecord(recoveryAccess, recoveryId), {
    status: "blocked",
    reason: "storage_unavailable",
  });
  assert.equal(fs.readFileSync(pending, "utf8"), "unconfirmed");
});

test("Docker回復用読取りはロック解放不明でも確認した対象版だけを回復参照にする", (t) => {
  for (const mode of [
    "confirmed",
    "missing",
    "different_id",
    "pending",
    "revoked",
  ] as const) {
    const f = fixture(t);
    const operationId = "OP-100010";
    f.addHost(operationId);
    const saved = registerDockerOperation(
      f.access(operationId),
      f.input(operationId),
    );
    assert.equal(saved.status, "saved");
    const recoveryId = saved.record.operation.recoveryId;
    const requested =
      mode === "different_id"
        ? `${recoveryId.slice(0, -1)}${recoveryId.endsWith("a") ? "b" : "a"}`
        : recoveryId;
    const file = f.file();
    const original = fs.readFileSync(file);
    if (mode === "missing") fs.unlinkSync(file);
    if (mode === "pending") fs.writeFileSync(`${file}.pending`, "unconfirmed");
    let authorized = true;
    let observed = false;
    const access = {
      purpose: "recovery",
      root: { directory: f.repositoryRoot },
      revalidate: () => authorized,
    };
    const remove = fs.rmSync;
    const fault = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        const target = args[0];
        if (
          typeof target === "string" &&
          path.dirname(target) === f.lock &&
          path.basename(target).startsWith("execution-model.docker-home.")
        ) {
          observed = true;
          if (mode === "revoked") authorized = false;
          throw Error("fixture_read_lock_release_failed");
        }
        return remove(...args);
      },
    );
    try {
      const failure =
        mode === "pending"
          ? planWorkDockerRecovery(access, requested)
          : observeDockerRecoveryRecord(access, requested);
      if (mode === "missing" || mode === "different_id") {
        assert.deepEqual(failure, { status: "missing" });
        assert.equal(observed, false);
        assert.deepEqual(fs.readdirSync(f.lock), []);
        continue;
      }
      assert.ok(failure && failure.status === "unconfirmed");
      assert.equal(observed, true);
      assert.equal(
        failure.recoveryId,
        mode === "confirmed" ? recoveryId : undefined,
        mode,
      );
      assert.equal(
        failure.reason,
        mode === "revoked" ? "authorization_changed" : "lock_unconfirmed",
      );
      if (mode === "revoked") {
        assert.deepEqual(failure, {
          status: "unconfirmed",
          reason: "authorization_changed",
        });
        assert.equal(failure.discloseRetained?.(access), null);
        authorized = true;
      }
      const retained = failure.discloseRetained?.(access);
      assert.ok(retained);
      assert.equal(retained.publication, "not_issued");
      assert.equal(
        retained.recoveryId,
        mode === "confirmed" || mode === "revoked" ? recoveryId : undefined,
        mode,
      );
      assert.equal(retained.locks.length, 1);
      const reference = retained.locks[0];
      assert.ok(reference);
      assert.equal(
        reference.generation,
        JSON.parse(fs.readFileSync(path.join(f.lock, reference.name), "utf8"))
          .generation,
      );
      if (mode === "revoked") {
        fs.unlinkSync(file);
        assert.deepEqual(failure.discloseRetained?.(access), {
          publication: "not_issued",
          locks: [reference],
        });
      } else assert.deepEqual(fs.readFileSync(file), original);
    } finally {
      fault.mock.restore();
    }
  }
});

test("分割Docker回復照会はHomeロック解放不明と解放時の認可失効で結果を返さない", (t) => {
  for (const failure of [
    "release",
    "revoked",
    "revoked_and_retained",
  ] as const) {
    const { repositoryRoot, lock, input, access, addHost, file } = fixture(t);
    const operationId = "OP-100010";
    addHost(operationId);
    const saved = registerDockerOperation(
      access(operationId),
      input(operationId),
    );
    assert.equal(saved.status, "saved");
    const original = fs.readFileSync(file());
    let current = true;
    let faultObserved = false;
    const remove = fs.rmSync;
    const fault = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        const target = args[0];
        if (
          typeof target === "string" &&
          path.dirname(target) === lock &&
          path.basename(target).startsWith("execution-model.docker-home.")
        ) {
          faultObserved = true;
          if (failure !== "release") current = false;
          if (failure !== "revoked")
            throw Error("fixture_read_lock_release_failed");
        }
        return remove(...args);
      },
    );
    try {
      const readAccess = {
        purpose: "recovery",
        root: { directory: repositoryRoot },
        revalidate: () => current,
      };
      const observation = readWorkDockerRecovery(
        readAccess,
        saved.record.operation.recoveryId,
      );
      assert.deepEqual(observation, {
        status: "unconfirmed",
        lockReleased: false,
      });
      const disclose = () =>
        "discloseReadRetention" in observation
          ? (observation.discloseReadRetention?.(readAccess) ?? null)
          : null;
      if (failure !== "release") {
        assert.equal(disclose(), null);
        current = true;
      }
      const retained = disclose();
      if (failure !== "revoked") {
        assert.ok(retained);
        assert.equal(retained.targetId, saved.record.operation.recoveryId);
        assert.equal(retained.locks.length, 1);
        const reference = retained.locks[0];
        assert.ok(reference);
        assert.equal(
          reference.generation,
          JSON.parse(fs.readFileSync(path.join(lock, reference.name), "utf8"))
            .generation,
        );
        assert.equal("discloseReadRetention" in { ...observation }, false);
      } else assert.equal(retained, null);
    } finally {
      fault.mock.restore();
    }
    assert.equal(faultObserved, true);
    const remaining = fs.readdirSync(lock);
    assert.equal(remaining.length, failure === "revoked" ? 0 : 1);
    assert.deepEqual(fs.readFileSync(file()), original);
  }
});

test("Docker回復照会はHomeロック解放中に回復領域だけが替わったら古い結果を返さない", (t) => {
  const { repositoryRoot, lock, recovery, input, access, addHost } = fixture(t);
  const operationId = "OP-100010";
  addHost(operationId);
  const saved = registerDockerOperation(
    access(operationId),
    input(operationId),
  );
  assert.equal(saved.status, "saved");
  const prior = `${recovery}.fixture`;
  let swapped = false;
  const remove = fs.rmSync;
  const hook = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      remove(...args);
      const target = args[0];
      if (
        !swapped &&
        typeof target === "string" &&
        path.dirname(target) === lock &&
        path.basename(target).startsWith("execution-model.docker-home.")
      ) {
        swapped = true;
        fs.renameSync(recovery, prior);
        fs.mkdirSync(recovery);
      }
    },
  );
  try {
    assert.deepEqual(
      readWorkDockerRecovery(
        {
          purpose: "recovery",
          root: { directory: repositoryRoot },
          revalidate: () => true,
        },
        saved.record.operation.recoveryId,
      ),
      { status: "unconfirmed", lockReleased: true },
    );
  } finally {
    hook.mock.restore();
  }
  assert.equal(swapped, true);
  assert.deepEqual(fs.readdirSync(lock), []);
});

test("Host Process: 同時の別プロセス受付は共通ロック内の保存を追い越さず、同じHomeだけを保留する", (t) => {
  const { repositoryRoot, recovery, lock, input, access, addHost, file } =
    fixture(t);
  const first = "OP-100010";
  const second = "OP-100011";
  addHost(first);
  addHost(second);
  const moduleUrl = new URL(
    "../../src/recovery/docker-home.ts",
    import.meta.url,
  ).href;
  const inChild = (home: string, nonce = firstNonce) => {
    const source = `
      import { registerDockerOperation } from ${JSON.stringify(moduleUrl)};
      const access = { observeRepository: () => ({
        root: { directory: ${JSON.stringify(repositoryRoot)} },
        purpose: "execution", operationId: ${JSON.stringify(second)}, revalidate: () => true,
      }) };
      process.stdout.write(JSON.stringify(registerDockerOperation(access, ${JSON.stringify(input(second, home, nonce))})));
    `;
    return JSON.parse(
      execFileSync(process.execPath, ["--input-type=module", "-e", source], {
        cwd: repositoryRoot,
        encoding: "utf8",
        windowsHide: true,
        timeout: 10_000,
      }),
    );
  };
  const guard = acquireLock({
    directory: lock,
    name: scopeName("docker-admission", "repository"),
    identity: "test-admission",
  });
  assert.equal(guard.status, "acquired");
  const recorded = () =>
    fs.readdirSync(recovery).filter((name) => name.startsWith("docker-task."));
  try {
    assert.deepEqual(inChild(otherHome), {
      status: "blocked",
      reason: "lock_contended",
    });
    assert.deepEqual(recorded(), []);
  } finally {
    assert.equal(guard.lock.release(), true);
  }
  const contender = fixtureOperationId("d");
  const open = fs.openSync;
  let paused = 0;
  const concurrent = t.mock.method(fs, "openSync", ((
    ...args: Parameters<typeof open>
  ) => {
    if (args[0] === `${file()}.pending` && args[1] === "wx") {
      paused++;
      assert.equal(paused, 1);
      assert.deepEqual(inChild(firstHome, contender), {
        status: "blocked",
        reason: "lock_contended",
      });
      assert.deepEqual(recorded(), []);
    }
    return open(...args);
  }) as typeof fs.openSync);
  try {
    assert.equal(
      registerDockerOperation(access(first), input(first)).status,
      "saved",
    );
  } finally {
    concurrent.mock.restore();
  }
  assert.equal(paused, 1);
  const retained = fs.readFileSync(file());
  assert.deepEqual(inChild(firstHome, contender), {
    status: "blocked",
    reason: "home_not_ready",
  });
  assert.deepEqual(inChild(otherHome), {
    status: "blocked",
    reason: "already_exists",
  });
  assert.deepEqual(recorded(), [path.basename(file())]);
  assert.deepEqual(fs.readFileSync(file()), retained);
  const pending = `${file()}.pending`;
  const unexpected = path.join(recovery, "docker-task.unknown.json");
  for (const [fault, bytes] of [
    [file(), Buffer.from("broken current")],
    [pending, Buffer.from("broken pending")],
    [unexpected, Buffer.from("not a Docker record")],
  ] as const) {
    const current = fault === file();
    fs.writeFileSync(fault, bytes, { flag: current ? "w" : "wx" });
    try {
      const injected = recorded().sort();
      assert.deepEqual(inChild(firstHome, contender), {
        status: "blocked",
        reason: "storage_unavailable",
      });
      assert.deepEqual(recorded().sort(), injected);
      assert.deepEqual(fs.readFileSync(fault), bytes);
      assert.deepEqual(fs.readdirSync(lock), []);
    } finally {
      if (current) fs.writeFileSync(fault, retained);
      else fs.unlinkSync(fault);
    }
  }
  assert.equal(inChild(otherHome, contender).status, "saved");
  assert.deepEqual(fs.readFileSync(file()), retained);
  assert.deepEqual(
    recorded().sort(),
    [path.basename(file()), path.basename(file(otherHome, contender))].sort(),
  );
  assert.deepEqual(fs.readdirSync(lock), []);
});

/** 展開先が変われば事前に確認したHostから新しい領域へ出版しない。 @trace PRL-IT-013 */
test("Docker開始のHost観測後に回復領域を差し替えた場合は書込みに進まない", (t) => {
  const { access, addHost, file, input, lock, recovery } = fixture(t);
  const operationId = "OP-100012";
  addHost(operationId);
  const host = path.join(
    recovery,
    `host-operation.${recoveryTaskId}.${operationId}.json`,
  );
  const original = fs.readFileSync(host);
  const saved = path.join(
    path.dirname(recovery),
    "fixture-recovery-before-replacement",
  );
  const open = fs.openSync;
  const readdir = fs.readdirSync;
  let hostReads = 0;
  let swapped = false;
  let writeAttempts = 0;
  const capture = t.mock.method(fs, "openSync", ((
    ...args: Parameters<typeof open>
  ) => {
    if (args[0] === host) hostReads++;
    if (args[0] === `${file()}.pending`) writeAttempts++;
    return open(...args);
  }) as typeof fs.openSync);
  const replace = t.mock.method(fs, "readdirSync", ((
    ...args: Parameters<typeof readdir>
  ) => {
    if (args[0] === recovery && hostReads > 0 && !swapped) {
      fs.renameSync(recovery, saved);
      fs.mkdirSync(recovery);
      swapped = true;
    }
    return readdir(...args);
  }) as typeof fs.readdirSync);
  try {
    const result = registerDockerOperation(
      access(operationId),
      input(operationId),
    );
    assert.equal(result.status, "blocked");
    assert.ok(hostReads > 0 && swapped);
    assert.equal(writeAttempts, 0);
    assert.deepEqual(fs.readdirSync(recovery), []);
    assert.deepEqual(fs.readdirSync(saved), [path.basename(host)]);
    assert.deepEqual(
      fs.readFileSync(path.join(saved, path.basename(host))),
      original,
    );
    assert.deepEqual(fs.readdirSync(lock), []);
  } finally {
    replace.mock.restore();
    capture.mock.restore();
    if (swapped) {
      fs.rmdirSync(recovery);
      fs.renameSync(saved, recovery);
    }
  }
  assert.equal(
    registerDockerOperation(access(operationId), input(operationId)).status,
    "saved",
  );
});

test("古い版のDocker更新はロック解放が不明でも現行版を根拠にしない", (t) => {
  const f = fixture(t);
  const id = "OP-110001";
  f.addHost(id);
  const access = f.access(id);
  const started = registerDockerOperation(access, f.input(id));
  assert.equal(started.status, "saved");
  const recoveryId = started.record.operation.recoveryId;
  const { snapshot, cleanup } = createResourceBookFixture(
    createResourceOperationFixture().ownershipLabel,
    "planned",
    ["container"],
  );
  const checkpoint = {
    kind: "resource",
    value: { key: "container", event: "submission", snapshot, cleanup },
  } as const;
  const next = saveDockerOperationCheckpoint(
    access,
    recoveryId,
    started.version,
    checkpoint,
  );
  assert.equal(next.status, "saved");
  assert.notDeepEqual(started.version, next.version);
  const original = fs.readFileSync(f.file());
  const name = scopeName("docker-home", firstHome);
  const lock = path.join(f.lock, name);
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === lock)
        throw Error("fixture_docker_checkpoint_lock_not_released");
      return remove(...args);
    },
  );
  try {
    const result = saveDockerOperationCheckpoint(
      access,
      recoveryId,
      started.version,
      checkpoint,
    );
    assert.equal(result.status, "unconfirmed");
    assert.equal(result.reason, "lock_unconfirmed");
    const retained = result.discloseRetained?.(access);
    assert.equal(retained?.locks.length, 1);
    assert.equal(retained?.locks[0]?.name, name);
    assert.equal(retained?.publication, "not_issued");
    assert.deepEqual(fs.readFileSync(f.file()), original);
    assert.equal(fs.existsSync(`${f.file()}.pending`), false);
    assert.equal(result.recoveryId, undefined);
    assert.equal(retained?.recoveryId, undefined);
  } finally {
    fault.mock.restore();
  }
});

test("資源の受付・受領・回収をexact元版に保存し、無変更の再確認では版を進めない", (t) => {
  const { input, access, addHost, file } = fixture(t);
  const id = "OP-110001";
  addHost(id);
  const started = registerDockerOperation(access(id), input(id));
  assert.equal(started.status, "saved");
  const recoveryId = started.record.operation.recoveryId;
  const update = (
    expected: typeof started.version,
    kind: "resource" | "cleanup",
    value: unknown,
  ) =>
    saveDockerOperationCheckpoint(access(id), recoveryId, expected, {
      kind,
      value,
    });
  const noResources = update(started.version, "cleanup", {
    snapshot: null,
    observations: [{ key: "container", observation: "not_requested" }],
  });
  assert.deepEqual(noResources, started);
  const label = createResourceOperationFixture().ownershipLabel;
  const { snapshot, cleanup } = createResourceBookFixture(label, "planned", [
    "container",
  ]);
  const event = { key: "container", event: "submission", snapshot, cleanup };
  const submitted = update(started.version, "resource", event);
  assert.equal(submitted.status, "saved");
  assert.equal(submitted.version.revision, 2);
  assert.deepEqual(update(started.version, "resource", event), {
    status: "blocked",
    reason: "revision_conflict",
  });
  assert.deepEqual(
    update(
      { ...submitted.version, payloadSha256: "1".repeat(64) },
      "resource",
      event,
    ),
    {
      status: "blocked",
      reason: "revision_conflict",
    },
  );
  assert.deepEqual(
    saveDockerOperationCheckpoint(
      access("OP-110002"),
      recoveryId,
      submitted.version,
      {
        kind: "resource",
        value: event,
      },
    ),
    { status: "missing" },
  );
  assert.deepEqual(
    update(submitted.version, "resource", {
      key: "container",
      event: "not_issued",
    }),
    {
      status: "blocked",
      reason: "invalid_checkpoint",
    },
  );
  assert.deepEqual(
    update(submitted.version, "cleanup", {
      snapshot,
      observations: [{ key: "container", observation: "absent" }],
    }),
    { status: "blocked", reason: "invalid_checkpoint" },
  );

  const receivedSnapshot = createResourceBookFixture(label, "absent", [
    "container",
  ]).snapshot;
  const received = update(submitted.version, "resource", {
    ...event,
    event: "receipt",
    snapshot: receivedSnapshot,
  });
  assert.equal(received.status, "saved");
  const observation = { key: "container", observation: "absent" };
  const unknown = update(received.version, "cleanup", {
    snapshot: receivedSnapshot,
    observations: [{ ...observation, observation: "unknown" }],
  });
  assert.equal(unknown.status, "saved");
  assert.equal(
    unknown.record.operation.resources?.checkpoints[0]?.observation,
    "unknown",
  );
  assert.equal(
    unknown.record.operation.resources?.checkpoints[0]?.absenceEvidenceSha256,
    null,
  );
  const cleanupValue = {
    snapshot: receivedSnapshot,
    observations: [observation],
  };
  const absent = update(unknown.version, "cleanup", cleanupValue);
  assert.equal(absent.status, "saved");
  const expectedEvidence = createHash("sha256")
    .update(
      encodeStateValue({
        recoveryId,
        previousPayloadSha256: unknown.version.payloadSha256,
        observation,
      }),
    )
    .digest("hex");
  assert.equal(
    absent.record.operation.resources?.checkpoints[0]?.absenceEvidenceSha256,
    expectedEvidence,
  );
  assert.deepEqual(update(absent.version, "cleanup", cleanupValue), absent);
  assert.equal(
    createHash("sha256").update(fs.readFileSync(file())).digest("hex"),
    absent.version.payloadSha256,
  );
});

test("通常の実行checkpointは既知事実を後戻りさせず、物理解放・終了・清掃成功を作らない", (t) => {
  const { input, access, addHost } = fixture(t);
  const id = "OP-110003";
  addHost(id);
  const started = registerDockerOperation(access(id), input(id));
  assert.equal(started.status, "saved");
  const recoveryId = started.record.operation.recoveryId;
  const lifecycle = {
    phase: "settling",
    lease: "held",
    execution: {
      ...started.record.operation.execution,
      providerStart: "unknown",
    },
    primaryFailure: null,
    outcome: null,
  };
  const update = (expected: typeof started.version, input: unknown) =>
    saveDockerOperationCheckpoint(access(id), recoveryId, expected, {
      // @ts-expect-error 削除した種別は実行時にも拒否する。
      kind: "lifecycle",
      value: input,
    });
  const current = saveDockerOperationCheckpoint(
    access(id),
    recoveryId,
    started.version,
    { kind: "provider_submitting", value: null },
  );
  assert.equal(current.status, "saved");
  assert.deepEqual(current.record.operation.execution, {
    ...started.record.operation.execution,
    providerStart: "unknown",
    externalSend: "unknown",
    sharedWrite: "unknown",
  });
  for (const denied of [
    lifecycle,
    {
      ...lifecycle,
      execution: { ...lifecycle.execution, providerStart: "not_started" },
    },
    { ...lifecycle, phase: "executing" },
    { ...lifecycle, phase: "terminal" },
    { ...lifecycle, lease: "released" },
    ...(
      [
        ["completed", "provider_operation_completed"],
        ["cancelled", "provider_operation_cancelled"],
      ] as const
    ).map(([status, reason]) => ({
      ...lifecycle,
      outcome: { status, reason, cleanupConfirmed: false },
    })),
    {
      ...lifecycle,
      outcome: {
        status: "completed",
        reason: "provider_operation_completed",
        cleanupConfirmed: true,
      },
    },
  ]) {
    assert.deepEqual(update(current.version, denied), {
      status: "blocked",
      reason: "invalid_checkpoint",
    });
  }
  assert.deepEqual(observeDockerOperationRecord(access(id), recoveryId), {
    ...current,
    status: "observed",
  });
});

test("新しい資源の発行予定は実行停止やHost清掃の後には保存できない", (t) => {
  const { input, access, addHost, hostAccess, file, write } = fixture(t);
  const { ownershipLabel } = createResourceOperationFixture();
  const { snapshot, cleanup } = createResourceBookFixture(
    ownershipLabel,
    "planned",
    ["container"],
  );
  const request = {
    kind: "resource",
    value: { event: "submission", key: "container", snapshot, cleanup },
  } as const;
  for (const stop of ["effect_disabled", "settling", "host_cleanup"] as const) {
    const suffix =
      ["effect_disabled", "settling", "host_cleanup"].indexOf(stop) + 1;
    const id = `OP-12000${suffix}`;
    addHost(id);
    const started = registerDockerOperation(
      access(id),
      input(id, String(suffix).repeat(64), String(suffix).repeat(64)),
    );
    assert.equal(started.status, "saved");
    const recoveryId = started.record.operation.recoveryId;
    let expected = started.version;
    if (stop === "host_cleanup") {
      const host = observeWorkHostRecord(
        hostAccess(id),
        `host-operation.${id}`,
      );
      assert.equal(host.status, "observed");
      assert.equal(
        saveWorkHostRecord(
          hostAccess(id),
          { ...host.record, cleanup: "pending" },
          host.version,
        ).status,
        "saved",
      );
    } else {
      const target = file(String(suffix).repeat(64), String(suffix).repeat(64));
      const record = JSON.parse(fs.readFileSync(target, "utf8"));
      if (stop === "settling") record.operation.phase = "settling";
      else record.operation.execution.ownerEffect = "disabled";
      write(target, record);
      const state = observeDockerOperationRecord(access(id), recoveryId);
      assert.equal(state.status, "observed");
      expected = state.version;
    }
    assert.deepEqual(
      saveDockerOperationCheckpoint(access(id), recoveryId, expected, request),
      {
        status: "blocked",
        reason: "invalid_checkpoint",
      },
    );
    const observed = observeDockerOperationRecord(access(id), recoveryId);
    assert.equal(observed.status, "observed");
    assert.deepEqual(observed.version, expected);
    assert.equal(observed.record.operation.resources, null);
  }
});

test("通常更新の出版が途中で止まった場合は元版と保留物を保全する", (t) => {
  const { input, access, addHost, file } = fixture(t);
  const id = "OP-120010";
  addHost(id);
  const started = registerDockerOperation(access(id), input(id));
  assert.equal(started.status, "saved");
  const recoveryId = started.record.operation.recoveryId;
  const { ownershipLabel } = createResourceOperationFixture();
  const { snapshot, cleanup } = createResourceBookFixture(
    ownershipLabel,
    "planned",
    ["container"],
  );
  const request = {
    kind: "resource",
    value: { event: "submission", key: "container", snapshot, cleanup },
  } as const;
  const before = fs.readFileSync(file());
  const rename = fs.renameSync;
  fs.renameSync = ((...args: Parameters<typeof fs.renameSync>) => {
    if (String(args[1]) === file()) throw Error("test_publish_unknown");
    return rename(...args);
  }) as typeof fs.renameSync;
  try {
    assert.deepEqual(
      saveDockerOperationCheckpoint(
        access(id),
        recoveryId,
        started.version,
        request,
      ),
      {
        status: "unconfirmed",
        reason: "publication_unconfirmed",
        recoveryId,
      },
    );
  } finally {
    fs.renameSync = rename;
  }
  const pending = fs.readFileSync(`${file()}.pending`);
  assert.equal(JSON.parse(pending.toString("utf8")).revision, 2);
  assert.deepEqual(
    saveDockerOperationCheckpoint(
      access(id),
      recoveryId,
      started.version,
      request,
    ),
    {
      status: "blocked",
      reason: "storage_unavailable",
    },
  );
  assert.deepEqual(fs.readFileSync(file()), before);
  assert.deepEqual(fs.readFileSync(`${file()}.pending`), pending);
});

test("元の物理Home解放とHost清掃・Controller結果を順に照合し一記録だけを終端にする", (t) =>
  verifyWorkDockerTerminalScope(t, "attempt"));

test("同じ試行の段階が終端でも通常実行と別プロセスの回復で試行全体を確定しない", (t) =>
  verifyWorkDockerTerminalScope(t, "stage"));

test("別Homeでの次段階は同じ試行の元コントローラー成功とHome解放を照合して一件だけ保存する", (t) =>
  verifyWorkDockerTerminalScope(t, "continuation"));

test("レビュー再開のHostは保存済みの非ゼロ開始周だけ受理し同じ起動内で次段階へ進む", (t) =>
  verifyWorkDockerTerminalScope(t, "continuation", { resumed: true }));

test("Home解放の保存後もロック解放が不明なら同じ参照から次段階へ進まない", (t) =>
  verifyWorkDockerTerminalScope(t, "continuation", {
    unconfirmedUnlock: true,
  }));

async function verifyWorkDockerTerminalScope(
  t: TestContext,
  scope: "attempt" | "stage" | "continuation",
  {
    resumed = false,
    unconfirmedUnlock = false,
  }: Readonly<{
    resumed?: boolean;
    unconfirmedUnlock?: boolean;
  }> = {},
) {
  const {
    input,
    access,
    addHost,
    hostAccess,
    repositoryRoot,
    file,
    recovery,
    binding,
    lock,
    root,
    write,
  } = fixture(t);
  const assertLateRecoveryRefused = (
    expected?: Parameters<typeof observeClosedWorkTrialRecords>[1],
  ) => {
    const late = path.join(recovery, "unidentified.pending");
    const observe = (revalidate: () => boolean) =>
      observeClosedWorkTrialRecords(
        {
          purpose: "recovery",
          root: { directory: repositoryRoot },
          revalidate,
        },
        expected,
      );
    let last = 0;
    assert.equal(
      observe(() => {
        last++;
        return true;
      }),
      true,
    );
    let calls = 0;
    try {
      assert.equal(
        observe(() => {
          if (++calls === last) fs.writeFileSync(late, "{}", { flag: "wx" });
          return true;
        }),
        false,
      );
      assert.equal(fs.existsSync(late), true);
    } finally {
      if (fs.existsSync(late)) fs.unlinkSync(late);
    }
  };
  assertLateRecoveryRefused();
  const id = "OP-130001";
  const workspaceId = "direct";
  const taskId = recoveryTaskId;
  const attemptId = "recover-attempt";
  const originalDispatch = acquireWorkScopeLock(
    { binding, lockDirectory: lock },
    "dispatch",
    workspaceId,
  );
  assert.equal(originalDispatch.status, "acquired");
  t.after(() => originalDispatch.lock.release());
  const launchGeneration = originalDispatch.lock.reference.generation;
  const identity = JSON.parse(input(id));
  const findingMessage = "確認された未解決所見";
  const taskFile = path.join(root, "works", "tasks", `${taskId}.json`);
  write(taskFile, {
    id: taskId,
    objectiveId: null,
    definition: {
      instruction: "変更を確認する",
      acceptanceCriteria: ["実行結果が確定する"],
      allowedPaths: ["src/code.ts"],
      readPaths: ["README.md"],
    },
    attempts: [
      {
        id: attemptId,
        origin: "task",
        workspaceId,
        requester: { kind: "local", principalId: "test-work-owner" },
        launchGeneration,
        state: "dispatching",
        ...(resumed && {
          reviewResume: {
            previousLaunchGeneration: "previous-launch",
            ready: true,
            wait: {
              decisionId: "original-review-decision",
              respondentPrincipalId: "principal-a",
              requestedAt: "2026-01-01T00:00:00.000Z",
              review: {
                decision: "changes_requested",
                roundCount: 1,
                findingCount: 1,
              },
              roundLimit: 1,
              selections: {
                executor: identity.executionSelection,
                reviewer: {
                  ...identity.executionSelection,
                  role: "independent_reviewer",
                  source: "role_default",
                },
              },
              findings: [
                {
                  severity: "medium",
                  path: "src/code.ts",
                  category: "verification_defect",
                  criterionNumber: 1,
                  message: findingMessage,
                },
              ],
            },
          },
        }),
      },
    ],
  });
  addHost(
    id,
    true,
    reserveWorkHostStart(binding, id, {
      taskId,
      attemptId,
      workspaceId,
      launchGeneration,
    }),
  );
  assert.deepEqual(
    registerDockerOperation(
      access(id),
      `${JSON.stringify({ ...identity, recoveryCorrelationId: "other-attempt" })}\n`,
    ),
    { status: "blocked", reason: "invalid_input" },
  );
  assert.equal(fs.existsSync(file()), false);
  if (scope !== "attempt") identity.recoveryCorrelationId = attemptId;
  else delete identity.recoveryCorrelationId;
  if (resumed) {
    for (const early of [0, 1, 3]) {
      assert.equal(
        registerDockerOperation(
          access(id),
          `${JSON.stringify({ ...identity, taskAttempt: early })}\n`,
        ).status,
        "blocked",
      );
      assert.equal(fs.existsSync(file()), false);
    }
    assert.equal(
      JSON.parse(
        fs.readFileSync(
          path.join(recovery, `host-operation.${recoveryTaskId}.${id}.json`),
          "utf8",
        ),
      ).reviewFirstRound,
      2,
    );
    identity.taskAttempt = 2;
  }
  const original = registerDockerOperation(
    access(id),
    `${JSON.stringify(identity)}\n`,
  );
  assert.equal(original.status, "saved");
  const recoveryId = original.record.operation.recoveryId;
  const observeAttempt = () =>
    observeWorkAttemptResources(repositoryRoot, binding, taskId, [
      { id: attemptId, workspaceId, launchGeneration },
    ]);
  assert.equal(observeAttempt(), "open");
  const hostPending = path.join(
    recovery,
    `host-operation.${recoveryTaskId}.${id}.json.pending`,
  );
  fs.writeFileSync(hostPending, "partial update");
  fs.writeFileSync(`${file()}.pending`, "partial update");
  assert.equal(observeAttempt(), "unconfirmed");
  assert.equal(
    observeWorkAttemptResources(repositoryRoot, binding, "other-task", [
      { id: attemptId, workspaceId, launchGeneration },
    ]),
    "none",
  );
  fs.unlinkSync(hostPending);
  fs.unlinkSync(`${file()}.pending`);
  const releasedReceipt = Object.freeze({ name: "released-by-owner" });
  const cleanupReceipt = Object.freeze({ name: "cleaned-by-owner" });
  const controllerResult = Object.freeze({
    operationId: id,
    status: "completed",
    reason: "provider_operation_completed",
    cleanupConfirmed: true,
  });
  const alternateResult = Object.freeze({ ...controllerResult });
  const cancelledResult = Object.freeze({
    ...controllerResult,
    status: "cancelled",
    reason: "cancelled",
  });
  let live = true;
  let releaseVersion: typeof original.version | undefined;
  let cleanupStatus = "protocol_failure_cleanup_confirmed";
  let terminalObservation: unknown;
  let transformObservation = (value: unknown) => value;
  const authorized = {
    ...access(id, () => live),
    observeSettlementRepository: () => ({
      root: { directory: repositoryRoot },
      purpose: "settlement",
      operationId: id,
      revalidate: () => true,
    }),
    captureCleanupVerification: () => (result: unknown) =>
      result === cleanupReceipt ? cleanupStatus : null,
    observeHomeRelease: (
      result: unknown,
      operation: string,
      reference: string,
      version: typeof original.version,
    ) =>
      result === releasedReceipt &&
      operation === id &&
      reference === recoveryId &&
      releaseVersion?.revision === version.revision &&
      releaseVersion.payloadSha256 === version.payloadSha256,
    observeTerminal: (result: unknown, operation: string, reference: string) =>
      (result === controllerResult ||
        result === alternateResult ||
        result === cancelledResult) &&
      operation === id &&
      reference === recoveryId
        ? transformObservation(terminalObservation)
        : null,
  };
  assert.equal(
    prepareDockerSettlement(authorized, recoveryId, "wrong-consumer"),
    null,
  );
  const context = prepareDockerSettlement(
    authorized,
    recoveryId,
    "coordinator",
  );
  assert.ok(context);
  assert.equal(Object.getPrototypeOf(context), Object.prototype);
  assert.equal(Object.isFrozen(context), true);
  assert.deepEqual(Reflect.ownKeys(context), []);
  assert.equal(JSON.stringify(context), "{}");
  const substitutedContexts = [
    { ...context },
    Object.defineProperties({}, Object.getOwnPropertyDescriptors(context)),
    new Proxy(context, {
      get: () => assert.fail("must not evaluate a substituted settlement"),
      getPrototypeOf: () =>
        assert.fail("must not evaluate a substituted settlement"),
      getOwnPropertyDescriptor: () =>
        assert.fail("must not evaluate a substituted settlement"),
    }),
  ];
  assert.equal(
    prepareDockerSettlement(
      {
        ...authorized,
        observeSettlementRepository: undefined,
        observeHomeRelease: () => true,
      },
      recoveryId,
      "coordinator",
    ),
    null,
  );
  const interruptedContext = prepareDockerSettlement(
    authorized,
    recoveryId,
    "coordinator",
  );
  assert.ok(interruptedContext);
  authorized.observeTerminal = () => null;
  const invalidContext = { status: "blocked", reason: "invalid_input" };
  for (const substitute of substitutedContexts) {
    assert.deepEqual(
      saveVerifiedDockerHomeRelease(
        substitute,
        original.version,
        releasedReceipt,
      ),
      invalidContext,
    );
    assert.deepEqual(
      completeDockerOperationRecord(
        substitute,
        original.version,
        cleanupReceipt,
        controllerResult,
      ),
      invalidContext,
    );
    assert.deepEqual(observeDockerSettlement(substitute), invalidContext);
  }
  assert.deepEqual(
    saveVerifiedDockerHomeRelease(context, original.version, releasedReceipt),
    {
      status: "blocked",
      reason: "settlement_unconfirmed",
    },
  );

  const { ownershipLabel } = createResourceOperationFixture();
  const { snapshot, cleanup } = createResourceBookFixture(
    ownershipLabel,
    "planned",
    [
      "create_subscription_auth_probe",
      "create_provider",
      "create_proxy",
      "create_internal_network",
      "create_egress_network",
    ],
  );
  const issuedKey = "create_provider";
  const request = {
    event: "submission",
    key: issuedKey,
    snapshot,
    cleanup,
  } as const;
  const intended = saveDockerOperationCheckpoint(
    authorized,
    recoveryId,
    original.version,
    { kind: "resource", value: request },
  );
  assert.equal(intended.status, "saved");
  const issuedSnapshot = {
    resources: snapshot.resources.map((resource) =>
      resource.key !== issuedKey
        ? resource
        : ({
            ...resource,
            request: "issued",
            identity: { ...resource.identity, dockerId: "8".repeat(64) },
          } as const),
    ),
  };
  const received = saveDockerOperationCheckpoint(
    authorized,
    recoveryId,
    intended.version,
    {
      kind: "resource",
      value: { ...request, event: "receipt", snapshot: issuedSnapshot },
    },
  );
  assert.equal(received.status, "saved");
  const observations = issuedSnapshot.resources.map(({ key }) => ({
    key,
    observation: key === issuedKey ? "absent" : "not_requested",
  }));
  const cleaned = saveDockerOperationCheckpoint(
    authorized,
    recoveryId,
    received.version,
    {
      kind: "cleanup",
      value: { snapshot: issuedSnapshot, observations },
    },
  );
  assert.equal(cleaned.status, "saved");
  const reviewerNonce = fixtureOperationId("e");
  const reviewIdentity = {
    ...identity,
    operationNonce: reviewerNonce,
    stableLogicalHomeBindingHash: otherHome,
    providerHomeIdentityHash: "d".repeat(64),
    workspaceMountMode: "read_only",
    executionSelection: {
      ...identity.executionSelection,
      role: "independent_reviewer",
      source: "role_default",
    },
  };
  const registerReview = (
    previous?: Parameters<typeof registerDockerOperation>[2],
  ) =>
    registerDockerOperation(
      access(id),
      `${JSON.stringify(reviewIdentity)}\n`,
      previous,
    );
  if (scope === "continuation") {
    const before = fs.readFileSync(file());
    const unscoped = { ...reviewIdentity };
    delete unscoped.recoveryCorrelationId;
    assert.deepEqual(
      registerDockerOperation(access(id), `${JSON.stringify(unscoped)}\n`),
      {
        status: "blocked",
        reason: resumed ? "invalid_input" : "home_not_ready",
      },
    );
    assert.deepEqual(fs.readFileSync(file()), before);
    assert.deepEqual(registerReview(), {
      status: "blocked",
      reason: "invalid_input",
    });
    assert.deepEqual(
      registerReview({ settlement: context, completion: controllerResult }),
      { status: "blocked", reason: "home_not_ready" },
    );
    assert.equal(fs.existsSync(file(otherHome, reviewerNonce)), false);
  }
  releaseVersion = cleaned.version;
  if (unconfirmedUnlock) {
    terminalObservation = {
      resourceSnapshot: issuedSnapshot,
      resources: observations,
      primaryFailure: null,
      homeLeaseReleased: true,
      recoveryCompleted: true,
    };
    const continuation = { settlement: context, completion: controllerResult };
    const remove = fs.rmSync;
    let reentered: ReturnType<typeof registerReview> | undefined;
    let releasedLock: { name: string; generation: string } | undefined;
    const fault = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        const target = args[0];
        if (
          !releasedLock &&
          typeof target === "string" &&
          path.dirname(target) === lock &&
          path.basename(target).startsWith("execution-model.docker-home.")
        ) {
          releasedLock = {
            name: path.basename(target),
            generation: JSON.parse(fs.readFileSync(target, "utf8")).generation,
          };
          // 物理ロックは取り除き、確認だけ失敗させる。ロック競合を拒否の理由にしない。
          remove(...args);
          reentered = registerReview(continuation);
          throw Error("fixture_home_release_unlock_unconfirmed");
        }
        return remove(...args);
      },
    );
    const result = (() => {
      try {
        return saveVerifiedDockerHomeRelease(
          context,
          cleaned.version,
          releasedReceipt,
        );
      } finally {
        fault.mock.restore();
      }
    })();
    assert.equal(result.status, "unconfirmed");
    assert.equal(result.reason, "lock_unconfirmed");
    assert.equal(result.recoveryId, recoveryId);
    assert.ok(releasedLock);
    assert.ok(
      result.locks?.some(
        ({ generation }) => generation === releasedLock?.generation,
      ),
    );
    assert.equal(fs.existsSync(path.join(lock, releasedLock.name)), false);
    const refused = { status: "blocked", reason: "home_not_ready" };
    assert.deepEqual(reentered, refused);
    const stored = observeDockerSettlement(context);
    assert.equal(stored.status, "observed");
    assert.equal(stored.version.revision, cleaned.version.revision + 1);
    assert.equal(stored.record.operation.phase, "settling");
    assert.equal(stored.record.operation.lease, "released");
    assert.deepEqual(registerReview(continuation), refused);
    assert.equal(fs.existsSync(file(otherHome, reviewerNonce)), false);
    return;
  }
  const open = fs.openSync;
  fs.openSync = ((...args: Parameters<typeof fs.openSync>) => {
    if (String(args[0]) === `${file()}.pending` && args[1] === "wx")
      throw Error("test_home_release_publication_interrupted");
    return open(...args);
  }) as typeof fs.openSync;
  try {
    assert.deepEqual(
      saveVerifiedDockerHomeRelease(
        interruptedContext,
        cleaned.version,
        releasedReceipt,
      ),
      {
        status: "unconfirmed",
        reason: "publication_unconfirmed",
        recoveryId,
      },
    );
  } finally {
    fs.openSync = open;
  }
  assert.deepEqual(
    saveVerifiedDockerHomeRelease(context, received.version, releasedReceipt),
    {
      status: "blocked",
      reason: "revision_conflict",
    },
  );
  assert.deepEqual(
    saveVerifiedDockerHomeRelease(context, cleaned.version, {
      ...releasedReceipt,
    }),
    {
      status: "blocked",
      reason: "settlement_unconfirmed",
    },
  );
  const released = saveVerifiedDockerHomeRelease(
    context,
    cleaned.version,
    releasedReceipt,
  );
  assert.equal(released.status, "saved");
  assert.equal(released.record.operation.phase, "settling");
  assert.equal(released.record.operation.lease, "released");
  assert.equal(released.record.operation.execution.ownerEffect, "disabled");
  assert.deepEqual(
    saveVerifiedDockerHomeRelease(context, released.version, releasedReceipt),
    released,
  );
  if (scope === "continuation") {
    terminalObservation = {
      resourceSnapshot: issuedSnapshot,
      resources: observations,
      primaryFailure: null,
      homeLeaseReleased: true,
      recoveryCompleted: true,
    };
    const continuation = { settlement: context, completion: controllerResult };
    const stateBefore = fs.readFileSync(taskFile);
    const originalBytes = fs.readFileSync(file());
    assert.deepEqual(
      registerReview({ ...continuation, settlement: interruptedContext }),
      { status: "blocked", reason: "home_not_ready" },
    );
    for (const settlement of substitutedContexts) {
      assert.deepEqual(
        registerReview({ settlement, completion: controllerResult }),
        invalidContext,
      );
    }
    for (const completion of [cancelledResult, { ...controllerResult }]) {
      assert.deepEqual(registerReview({ settlement: context, completion }), {
        status: "blocked",
        reason: "home_not_ready",
      });
    }
    for (const wrongStage of [
      { ...reviewIdentity, taskAttempt: 1 },
      { ...reviewIdentity, workspaceMountMode: "read_write" },
      {
        ...reviewIdentity,
        executionSelection: {
          ...reviewIdentity.executionSelection,
          configIdentity: "1".repeat(64),
        },
      },
    ]) {
      assert.equal(
        registerDockerOperation(
          access(id),
          `${JSON.stringify(wrongStage)}\n`,
          continuation,
        ).status,
        "blocked",
      );
    }
    const changedCatalog = {
      ...reviewIdentity,
      executionSelection: {
        ...reviewIdentity.executionSelection,
        catalogIdentity:
          reviewIdentity.executionSelection.catalogIdentity === "2".repeat(64)
            ? "3".repeat(64)
            : "2".repeat(64),
      },
    };
    assert.deepEqual(
      registerDockerOperation(
        access(id),
        `${JSON.stringify(changedCatalog)}\n`,
        continuation,
      ),
      { status: "blocked", reason: "home_not_ready" },
    );
    assert.deepEqual(fs.readFileSync(file()), originalBytes);
    assert.deepEqual(fs.readFileSync(taskFile), stateBefore);
    assert.equal(fs.existsSync(file(otherHome, reviewerNonce)), false);
    const hostRecord = path.join(
      recovery,
      `host-operation.${recoveryTaskId}.${id}.json`,
    );
    const originalHost = fs.readFileSync(hostRecord);
    const changedHost = JSON.parse(originalHost.toString("utf8"));
    changedHost.attempt.launchGeneration = "different-launch";
    write(hostRecord, changedHost);
    try {
      assert.deepEqual(registerReview(continuation), {
        status: "blocked",
        reason: "home_not_ready",
      });
      assert.equal(fs.existsSync(file(otherHome, reviewerNonce)), false);
    } finally {
      fs.writeFileSync(hostRecord, originalHost);
    }
    transformObservation = (value) => {
      write(hostRecord, changedHost);
      return value;
    };
    try {
      assert.deepEqual(registerReview(continuation), {
        status: "blocked",
        reason: "home_not_ready",
      });
      assert.equal(fs.existsSync(file(otherHome, reviewerNonce)), false);
      assert.deepEqual(fs.readFileSync(file()), originalBytes);
    } finally {
      transformObservation = (value) => value;
      fs.writeFileSync(hostRecord, originalHost);
    }
    const review = registerReview(continuation);
    assert.equal(review.status, "saved");
    assert.equal(review.record.operation.phase, "executing");
    assert.equal(fs.existsSync(file(otherHome, reviewerNonce)), true);
    assert.deepEqual(
      registerDockerOperation(
        access(id),
        `${JSON.stringify({ ...reviewIdentity, operationNonce: fixtureOperationId("f") })}\n`,
        continuation,
      ),
      { status: "blocked", reason: "home_not_ready" },
    );
    assert.equal(fs.existsSync(file(otherHome, "f".repeat(64))), false);
    assert.deepEqual(fs.readFileSync(file()), originalBytes);
    assert.deepEqual(fs.readFileSync(taskFile), stateBefore);
    assert.equal(originalDispatch.lock.assertLive(), true);
    return;
  }
  assert.deepEqual(
    completeDockerOperationRecord(
      context,
      released.version,
      cleanupReceipt,
      controllerResult,
    ),
    {
      status: "blocked",
      reason: "settlement_unconfirmed",
    },
  );

  const persistedHost = observeWorkHostRecord(
    hostAccess(id),
    `host-operation.${id}`,
  );
  assert.equal(persistedHost.status, "observed");
  const hostTerminal = saveWorkHostRecord(
    hostAccess(id),
    {
      ...persistedHost.record,
      phase: "terminal",
      cleanup: "confirmed",
    },
    persistedHost.version,
  );
  assert.equal(hostTerminal.status, "saved");
  // Host清掃後に通常実行の借用を復活させない。
  live = false;
  assert.equal(observeAttempt(), "open");
  const verifiedObservation = {
    resourceSnapshot: issuedSnapshot,
    resources: observations,
    primaryFailure: null,
    homeLeaseReleased: true,
    recoveryCompleted: true,
  };
  terminalObservation = verifiedObservation;
  assert.deepEqual(
    completeDockerOperationRecord(
      context,
      released.version,
      cleanupReceipt,
      controllerResult,
    ),
    {
      status: "blocked",
      reason: "settlement_unconfirmed",
    },
  );
  cleanupStatus = "completed";
  assert.deepEqual(
    completeDockerOperationRecord(
      interruptedContext,
      released.version,
      cleanupReceipt,
      controllerResult,
    ),
    {
      status: "blocked",
      reason: "settlement_unconfirmed",
    },
  );
  assert.deepEqual(
    completeDockerOperationRecord(
      context,
      released.version,
      { ...cleanupReceipt },
      controllerResult,
    ),
    {
      status: "blocked",
      reason: "settlement_unconfirmed",
    },
  );
  assert.deepEqual(
    completeDockerOperationRecord(context, released.version, cleanupReceipt, {
      ...controllerResult,
    }),
    {
      status: "blocked",
      reason: "settlement_unconfirmed",
    },
  );
  const before = fs.readFileSync(file());
  const alteredObservation = {
    ...verifiedObservation,
    resources: verifiedObservation.resources.map((item) =>
      item.key === issuedKey ? { ...item, observation: "unknown" } : item,
    ),
  };
  let observationsRead = 0;
  transformObservation = (value) =>
    ++observationsRead === 1 ? value : alteredObservation;
  assert.deepEqual(
    completeDockerOperationRecord(
      context,
      released.version,
      cleanupReceipt,
      controllerResult,
    ),
    {
      status: "blocked",
      reason: "storage_unavailable",
    },
  );
  assert.deepEqual(fs.readFileSync(file()), before);
  assert.equal(fs.existsSync(`${file()}.pending`), false);
  transformObservation = (value) => value;
  assert.deepEqual(
    completeDockerOperationRecord(
      context,
      released.version,
      cleanupReceipt,
      alternateResult,
    ),
    {
      status: "blocked",
      reason: "settlement_unconfirmed",
    },
  );

  const rename = fs.renameSync;
  fs.renameSync = ((...args: Parameters<typeof fs.renameSync>) => {
    const result = rename(...args);
    if (String(args[1]) === file())
      transformObservation = () => alteredObservation;
    return result;
  }) as typeof fs.renameSync;
  try {
    assert.deepEqual(
      completeDockerOperationRecord(
        context,
        released.version,
        cleanupReceipt,
        controllerResult,
      ),
      {
        status: "unconfirmed",
        reason: "publication_unconfirmed",
        recoveryId,
      },
    );
  } finally {
    fs.renameSync = rename;
    transformObservation = (value) => value;
  }
  const observed = observeDockerSettlement(context);
  assert.equal(observed.status, "observed");
  const closed = completeDockerOperationRecord(
    context,
    observed.version,
    cleanupReceipt,
    controllerResult,
  );
  assert.equal(closed.status, "saved");
  assert.equal(closed.record.operation.phase, "terminal");
  assert.deepEqual(closed.record.operation.outcome, {
    status: "completed",
    reason: "provider_operation_completed",
    cleanupConfirmed: true,
  });
  assert.deepEqual(
    inspectWorkDockerRestartScope(
      {
        purpose: "recovery",
        root: { directory: repositoryRoot },
        revalidate: () => true,
      },
      closed.record.operation.recoveryId,
    ),
    { status: "blocked", reason: "scope_conflict" },
  );
  assert.equal(closed.version.revision, released.version.revision + 1);
  assert.deepEqual(
    completeDockerOperationRecord(
      context,
      closed.version,
      cleanupReceipt,
      controllerResult,
    ),
    closed,
  );
  assert.equal(fs.readdirSync(recovery).length, 2);
  assert.equal(
    JSON.parse(fs.readFileSync(file(), "utf8")).revision,
    closed.version.revision,
  );
  const terminal = JSON.parse(fs.readFileSync(file(), "utf8"));
  // 同じ終了結果でも、別改訂や同じ改訂の異なる本文は元の出版として受理しない。
  for (const replacement of [
    { ...terminal, revision: terminal.revision + 1 },
    { revision: terminal.revision, ...terminal },
  ]) {
    const replaced = `${JSON.stringify(replacement, null, 2)}\n`;
    fs.writeFileSync(file(), replaced);
    const unexpected = observeDockerSettlement(context);
    assert.equal(unexpected.status, "observed");
    assert.notDeepEqual(unexpected.version, closed.version);
    assert.deepEqual(
      completeDockerOperationRecord(
        context,
        unexpected.version,
        cleanupReceipt,
        controllerResult,
      ),
      { status: "blocked", reason: "settlement_unconfirmed" },
    );
    assert.equal(fs.readFileSync(file(), "utf8"), replaced);
  }
  write(file(), terminal);
  assert.equal(observeAttempt(), "none");
  fs.copyFileSync(file(), `${file()}.pending`);
  assert.equal(observeAttempt(), "unconfirmed");
  fs.unlinkSync(`${file()}.pending`);
  fs.renameSync(file(), `${file()}.pending`);
  try {
    assert.equal(observeAttempt(), "unconfirmed");
    assert.equal(
      observeWorkAttemptResources(repositoryRoot, binding, "other-task", [
        { id: attemptId, workspaceId, launchGeneration },
      ]),
      "none",
    );
  } finally {
    fs.renameSync(`${file()}.pending`, file());
  }
  const recoveryAccess = {
    purpose: "recovery",
    root: { directory: repositoryRoot },
    revalidate: () => true,
  };
  const completion = path.join(recovery, `work-completion.${id}.json`);
  assert.equal(fs.existsSync(completion), false);
  const proof = resolveWorkDockerCompletion(closed, binding, {
    taskId,
    attemptId,
    workspaceId,
    launchGeneration,
  });
  if (scope === "stage") {
    assert.equal(proof, null);
    assert.equal(originalDispatch.lock.release(), true);
    const taskBefore = fs.readFileSync(taskFile);
    assert.deepEqual(
      settleWorkDockerRecovery(recoveryAccess, recoveryId, () => true),
      { status: "blocked", reason: "work_docker_stage_is_not_attempt_outcome" },
    );
    let live = true;
    let readsAfterRevocation = 0;
    const openFile = fs.openSync;
    const source = file();
    const hostRecord = path.join(
      recovery,
      `host-operation.${recoveryTaskId}.${id}.json`,
    );
    const opened = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof openFile>) => {
        if (!live && (args[0] === source || args[0] === hostRecord))
          readsAfterRevocation++;
        return openFile(...args);
      },
    );
    try {
      assert.deepEqual(
        settleWorkDockerRecovery(
          { ...recoveryAccess, revalidate: () => live },
          recoveryId,
          () => {
            live = false;
            return true;
          },
        ),
        { status: "blocked", reason: "work_docker_terminal_unconfirmed" },
      );
    } finally {
      opened.mock.restore();
    }
    assert.equal(readsAfterRevocation, 0);
    const other = prepareDockerOperationRecord(
      `${JSON.stringify({ ...identity, recoveryCorrelationId: "other-attempt" })}\n`,
      binding,
    );
    assert.ok(other);
    write(file(), {
      ...terminal,
      operation: {
        ...terminal.operation,
        identityJson: other.identityJson,
        identitySha256: other.identitySha256,
        recoveryId: other.recoveryId,
      },
    });
    assert.deepEqual(
      settleWorkDockerRecovery(recoveryAccess, other.recoveryId, () => true),
      { status: "blocked", reason: "work_docker_terminal_unconfirmed" },
    );
    assert.deepEqual(fs.readFileSync(taskFile), taskBefore);
    assert.equal(fs.existsSync(completion), false);
    return;
  }
  assert.equal(proof?.outcome, "completed");
  const launch = { taskId, attemptId, workspaceId, launchGeneration };
  assert.equal(resolveWorkHostCleanup(hostTerminal, binding, launch), id);
  assert.equal(resolveWorkHostCleanup(closed, binding, launch), null);
  assert.equal(
    resolveWorkDockerCompletion(hostTerminal, binding, launch),
    null,
  );
  assert.equal(Object.getPrototypeOf(closed), Object.prototype);
  const copied = { ...closed };
  assert.deepEqual(Reflect.ownKeys(closed), ["status", "record", "version"]);
  assert.equal(
    JSON.stringify(closed),
    JSON.stringify({
      status: closed.status,
      record: closed.record,
      version: closed.version,
    }),
  );
  const rejectObservation = () => assert.fail("代理の結果を観測した");
  const proxy = new Proxy(closed, {
    get: rejectObservation,
    getOwnPropertyDescriptor: rejectObservation,
    getPrototypeOf: rejectObservation,
  });
  for (const other of [copied, proxy])
    assert.equal(resolveWorkDockerCompletion(other, binding, launch), null);
  assert.deepEqual(
    settleWorkDockerRecovery(recoveryAccess, recoveryId, () => true),
    {
      status: "blocked",
      reason: "work_docker_dispatch_active",
    },
  );
  assert.equal(originalDispatch.lock.release(), true);
  const dispatchFile = path.join(lock, scopeName("dispatch", workspaceId));
  const ownerName = scopeName("task", taskId);
  const owner = acquireLock({
    directory: lock,
    name: ownerName,
    identity: workLockIdentity(binding, ownerName),
  });
  assert.equal(owner.status, "acquired");
  const beforeContention = fs.readFileSync(taskFile);
  const readRecoveryFiles = () =>
    fs
      .readdirSync(recovery)
      .sort()
      .map((name) => [name, fs.readFileSync(path.join(recovery, name))]);
  const recoveryBeforeContention = readRecoveryFiles();
  const remove = fs.rmSync;
  let contentionDispatchGeneration: string | undefined;
  const observeRelease = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === dispatchFile)
        contentionDispatchGeneration = JSON.parse(
          fs.readFileSync(dispatchFile, "utf8"),
        ).generation;
      return remove(...args);
    },
  );
  try {
    assert.deepEqual(
      settleWorkDockerRecovery(recoveryAccess, recoveryId, () => true),
      { status: "blocked", reason: "work_docker_task_contended" },
    );
    assert.equal(owner.lock.assertLive(), true);
    assert.ok(contentionDispatchGeneration);
    assert.notEqual(
      contentionDispatchGeneration,
      originalDispatch.lock.reference.generation,
    );
    assert.equal(fs.existsSync(dispatchFile), false);
    assert.deepEqual(fs.readFileSync(taskFile), beforeContention);
    assert.deepEqual(readRecoveryFiles(), recoveryBeforeContention);
  } finally {
    observeRelease.mock.restore();
    assert.equal(owner.lock.release(), true);
  }
  let triedDuringRelease = false;
  let retainedWorkRecovery: { file: string; bytes: Buffer } | undefined;
  const deleteTask = () =>
    deleteAuthorizedWorkDefinition(
      {
        root: recoveryAccess.root,
        principalId: "editor",
        revalidate: () => true,
      },
      "task",
      taskId,
    );
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      remove(...args);
      if (args[0] !== dispatchFile) return;
      assert.equal(
        JSON.parse(fs.readFileSync(taskFile, "utf8")).attempts[0].state,
        "terminal",
      );
      assert.equal(deleteTask().status, "blocked");
      assert.equal(fs.existsSync(taskFile), true);
      triedDuringRelease = true;
      throw Error("fixture_recovery_dispatch_release_lost");
    },
  );
  try {
    const settled = settleWorkDockerRecovery(
      recoveryAccess,
      recoveryId,
      () => true,
    );
    assert.equal(settled.status, "blocked");
    assert.equal(settled.reason, "work_docker_terminal_unconfirmed");
    assert.ok(triedDuringRelease);
    assert.equal(fs.existsSync(completion), false);
    assert.ok("workRecoveryId" in settled && settled.workRecoveryId);
    assert.deepEqual(
      readWorkWriteRecovery(recoveryAccess, settled.workRecoveryId),
      {
        status: "recorded",
        lockCount: 1,
        gitIgnoreRecoveryRequired: false,
        attempt: { kind: "attempt", taskId, attemptId, workspaceId },
      },
    );
    assert.deepEqual(deleteTask(), {
      status: "blocked",
      reason: "definition_in_use",
    });
    const workRecovery = locateFixtureWriteRecoveryFile(
      recovery,
      `${settled.workRecoveryId}.json`,
    );
    retainedWorkRecovery = {
      file: workRecovery,
      bytes: fs.readFileSync(workRecovery),
    };
    fs.unlinkSync(workRecovery);
    const hostFile = path.join(
      recovery,
      `host-operation.${recoveryTaskId}.${id}.json`,
    );
    const preserved = `${hostFile}.fixture`;
    fs.renameSync(hostFile, preserved);
    try {
      assert.equal(observeAttempt(), "unconfirmed");
      assert.deepEqual(deleteTask(), {
        status: "blocked",
        reason: "storage_unavailable",
      });
      assert.ok(fs.existsSync(taskFile));
    } finally {
      fs.renameSync(preserved, hostFile);
    }
  } finally {
    fault.mock.restore();
  }
  // 最後の回復記録の読戻しで失効しても、元の回復用の枠は記録し、参照は伏せる。
  for (const revoked of ["repository", "write"] as const) {
    let recoveryAuthorized = true;
    let observedRecoveryFile: string | undefined;
    let checkedRecovery = false;
    let releasedGeneration: string | undefined;
    const failRelease = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        if (args[0] !== dispatchFile) return remove(...args);
        releasedGeneration = JSON.parse(
          fs.readFileSync(dispatchFile, "utf8"),
        ).generation;
        remove(...args);
        throw Error("fixture_recovery_dispatch_release_lost");
      },
    );
    const revokeOnReadback = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof open>) => {
        const descriptor = open(...args);
        if (
          args[1] === "r" &&
          typeof args[0] === "string" &&
          path.dirname(args[0]) === recovery &&
          path.basename(args[0]).startsWith("work-write.") &&
          args[0].endsWith(".json")
        ) {
          observedRecoveryFile = args[0];
          if (checkedRecovery) recoveryAuthorized = false;
        }
        return descriptor;
      },
    );
    try {
      assert.deepEqual(
        settleWorkDockerRecovery(
          {
            ...recoveryAccess,
            revalidate: () => {
              if (observedRecoveryFile) checkedRecovery = true;
              return revoked !== "repository" || recoveryAuthorized;
            },
          },
          recoveryId,
          () => revoked !== "write" || recoveryAuthorized,
        ),
        { status: "blocked", reason: "work_docker_terminal_unconfirmed" },
      );
    } finally {
      failRelease.mock.restore();
      revokeOnReadback.mock.restore();
    }
    assert.equal(recoveryAuthorized, false);
    assert.ok(observedRecoveryFile);
    assert.ok(releasedGeneration);
    const retainedAfterRevocation = JSON.parse(
      fs.readFileSync(observedRecoveryFile, "utf8"),
    );
    assert.equal(
      retainedAfterRevocation.locks[0].generation,
      releasedGeneration,
    );
    assert.deepEqual(retainedAfterRevocation.source, {
      kind: "attempt",
      taskId,
      attemptId,
      workspaceId,
    });
    assert.equal(fs.existsSync(completion), false);
    assert.equal(
      JSON.parse(fs.readFileSync(taskFile, "utf8")).attempts[0].state,
      "terminal",
    );
    fs.unlinkSync(observedRecoveryFile);
  }

  const beforeRecovery = Date.now();
  assert.deepEqual(
    settleWorkDockerRecovery(recoveryAccess, recoveryId, () => true),
    { status: "recovered" },
  );
  const bytes = fs.readFileSync(completion);
  const evidence = JSON.parse(bytes.toString("utf8"));
  assert.deepEqual(evidence.attempt, {
    taskId,
    attemptId,
    workspaceId,
    launchGeneration,
  });
  assert.deepEqual(evidence.docker, {
    scope: "attempt",
    records: [
      {
        recoveryId,
        home: firstHome,
        payloadSha256: createHash("sha256")
          .update(fs.readFileSync(file()))
          .digest("hex"),
      },
    ],
  });
  assert.equal(
    evidence.hostPayloadSha256,
    createHash("sha256")
      .update(
        fs.readFileSync(
          path.join(recovery, `host-operation.${recoveryTaskId}.${id}.json`),
        ),
      )
      .digest("hex"),
  );
  assert.ok(Date.parse(evidence.completedAt) >= beforeRecovery);
  assert.ok(Date.parse(evidence.completedAt) <= Date.now());
  const closedTrial = { taskId, attemptId, workspaceId };
  const trialClosed = () =>
    observeClosedWorkTrialRecords(recoveryAccess, closedTrial);
  assert.equal(trialClosed(), true);
  assertLateRecoveryRefused(closedTrial);
  assert.equal(observeClosedWorkTrialRecords(recoveryAccess), false);
  assert.equal(
    observeClosedWorkTrialRecords(recoveryAccess, {
      ...closedTrial,
      attemptId: "other-attempt",
    }),
    false,
  );
  assert.equal(
    observeClosedWorkTrialRecords(
      { ...recoveryAccess, revalidate: () => false },
      closedTrial,
    ),
    false,
  );
  const unknownFile = path.join(recovery, "unidentified.json");
  fs.writeFileSync(unknownFile, "{}\n", { flag: "wx" });
  try {
    assert.equal(trialClosed(), false);
  } finally {
    fs.unlinkSync(unknownFile);
  }
  fs.writeFileSync(hostPending, "partial update", { flag: "wx" });
  try {
    assert.equal(trialClosed(), false);
  } finally {
    fs.unlinkSync(hostPending);
  }
  write(completion, { ...evidence, hostPayloadSha256: "0".repeat(64) });
  try {
    assert.equal(trialClosed(), false);
  } finally {
    fs.writeFileSync(completion, bytes);
  }
  fs.unlinkSync(completion);
  try {
    assert.equal(trialClosed(), true);
  } finally {
    fs.writeFileSync(completion, bytes, { flag: "wx" });
  }
  assert.deepEqual(
    settleWorkDockerRecovery(recoveryAccess, recoveryId, () => true),
    { status: "recovered" },
  );
  assert.deepEqual(fs.readFileSync(completion), bytes);
  const expired = Date.parse(evidence.completedAt) + 14 * 24 * 60 * 60 * 1000;
  const target = {
    directory: repositoryRoot,
    binding,
    isCurrent: () => true,
    retentionDays: 14,
  };
  const originalDockerProof = evidence.docker.records[0];
  write(completion, {
    ...evidence,
    docker: {
      ...evidence.docker,
      records: [
        {
          ...originalDockerProof,
          home: firstHome.slice(0, 32) + otherHome.slice(32),
        },
      ],
    },
  });
  assert.equal((await retireCompletedWorkRecords(target, expired)).retired, 0);
  assert.ok(fs.existsSync(file()));
  fs.writeFileSync(completion, bytes);
  const mark = dockerRestartAdmissionPath(recovery);
  const scopeSha256 = "e".repeat(64);
  const requestId = createDockerRestartRequestId(
    binding,
    closed.record.operation.identitySha256,
    recoveryId,
    scopeSha256,
  );
  assert.ok(requestId);
  write(mark, {
    binding,
    recoveryId,
    identitySha256: closed.record.operation.identitySha256,
    requestId,
    scopeSha256,
    before: closed.version,
  });
  assert.equal((await retireCompletedWorkRecords(target, expired)).retired, 0);
  assert.equal(fs.existsSync(file()), true);
  assert.equal(fs.existsSync(mark), true);
  fs.unlinkSync(mark);
  const sweepScope = scopeName("technical-retention", "repository");
  const sweepTarget = {
    directory: lock,
    name: sweepScope,
    identity: workLockIdentity(binding, sweepScope),
  };
  const sweepPath = path.join(lock, sweepScope);
  const observeOpen = t.mock.method(fs, "openSync", open);
  try {
    assert.equal(
      (await retireCompletedWorkRecords(target, expired - 1)).retired,
      0,
    );
    assert.equal(
      observeOpen.mock.calls.some(
        ({ arguments: [entry, flags] }) =>
          entry === sweepPath && flags === "wx+",
      ),
      false,
      "retirement_sweep_lock_attempted_before_expiry",
    );
  } finally {
    observeOpen.mock.restore();
  }
  let current = true;
  const stopped = retireCompletedWorkRecords(
    { ...target, isCurrent: () => current },
    expired,
  );
  current = false;
  assert.equal((await stopped).retired, 0);
  assert.equal(fs.existsSync(file()), true);
  const workBusy = acquireWorkScopeLock(
    { binding, lockDirectory: lock },
    "task",
    taskId,
  );
  assert.equal(workBusy.status, "acquired");
  try {
    assert.equal(
      (await retireCompletedWorkRecords(target, expired)).retired,
      0,
    );
    assert.equal(fs.existsSync(file()), true);
  } finally {
    assert.equal(workBusy.lock.release(), true);
  }
  assert.ok(retainedWorkRecovery);
  fs.writeFileSync(retainedWorkRecovery.file, retainedWorkRecovery.bytes, {
    flag: "wx",
  });
  try {
    assert.equal(
      (await retireCompletedWorkRecords(target, expired)).retired,
      0,
    );
    assert.equal(fs.existsSync(file()), true);
  } finally {
    fs.unlinkSync(retainedWorkRecovery.file);
  }
  assert.deepEqual(deleteTask(), { status: "deleted", id: taskId });
  assert.equal(fs.existsSync(taskFile), false);
  const hostFile = path.join(
    recovery,
    `host-operation.${recoveryTaskId}.${id}.json`,
  );
  const readOnlyOther = path.join(
    recovery,
    `host-operation.${recoveryTaskId}.OP-130002.json`,
  );
  fs.writeFileSync(readOnlyOther, "別の操作は触らない");
  const terminalDocker = fs.readFileSync(file());
  const changedDocker = {
    ...JSON.parse(terminalDocker.toString("utf8")),
    revision: 97,
  };
  write(file(), changedDocker);
  assert.equal((await retireCompletedWorkRecords(target, expired)).retired, 0);
  assert.equal(fs.existsSync(hostFile), true);
  fs.writeFileSync(file(), terminalDocker);
  const extraNonce = fixtureOperationId("d");
  const extraDocker = prepareDockerOperationRecord(
    input(id, otherHome, extraNonce),
    binding,
  );
  assert.ok(extraDocker);
  for (const pending of ["", ".pending"] as const) {
    const peer = `${file(otherHome, extraNonce)}${pending}`;
    write(peer, {
      binding,
      revision: 1,
      operation: extraDocker,
      obligations: [],
    });
    try {
      assert.equal(
        (await retireCompletedWorkRecords(target, expired)).retired,
        0,
      );
      assert.deepEqual(fs.readFileSync(file()), terminalDocker);
      assert.equal(fs.existsSync(hostFile), true);
    } finally {
      fs.unlinkSync(peer);
    }
  }
  const unlink = fs.unlinkSync;
  const competingSweep = acquireLock(sweepTarget);
  assert.equal(competingSweep.status, "acquired");
  const candidates = [file(), hostFile, completion];
  const originals = candidates.map((candidate) => fs.readFileSync(candidate));
  try {
    assert.deepEqual(await retireCompletedWorkRecords(target, expired), {
      status: "completed",
      retired: 0,
      unresolvedLocks: [],
    });
    assert.deepEqual(
      candidates.map((candidate) => fs.readFileSync(candidate)),
      originals,
    );
  } finally {
    assert.equal(competingSweep.lock.release(), true);
  }

  for (const removed of [file(), hostFile]) {
    let stillCurrent = true;
    const interrupted = t.mock.method(
      fs,
      "unlinkSync",
      (entry: fs.PathLike) => {
        unlink(entry);
        if (entry === removed) stillCurrent = false;
      },
    );
    try {
      assert.deepEqual(
        await retireCompletedWorkRecords(
          { ...target, isCurrent: () => stillCurrent },
          expired,
        ),
        { status: "unconfirmed", retired: 0, unresolvedLocks: [] },
      );
    } finally {
      interrupted.mock.restore();
    }
    assert.equal(fs.existsSync(file()), false);
    assert.equal(fs.existsSync(hostFile), removed !== hostFile);
    assert.equal(fs.existsSync(completion), true);
  }
  const hostLockName = scopeName("host-record", id);
  const hostLock = path.join(lock, hostLockName);
  let lostGeneration: string | undefined;
  const release = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] !== hostLock) return remove(...args);
      const held = observeLockGeneration({
        directory: lock,
        name: hostLockName,
        identity: workLockIdentity(binding, hostLockName),
      });
      assert.equal(held.status, "present");
      lostGeneration = held.generation;
      remove(...args);
      throw Error("fixture_retention_lock_release_unconfirmed");
    },
  );
  try {
    const result = await retireCompletedWorkRecords(target, expired);
    assert.equal(result.status, "unconfirmed");
    assert.equal(result.retired, 0);
    assert.equal(result.unresolvedLocks.length, 1);
    assert.equal(result.unresolvedLocks[0]?.name, hostLockName);
    assert.ok(lostGeneration);
    assert.equal(result.unresolvedLocks[0]?.generation, lostGeneration);
  } finally {
    release.mock.restore();
  }
  assert.equal(fs.existsSync(hostFile), false);
  assert.equal(fs.existsSync(completion), true);
  const unlinked: fs.PathLike[] = [];
  type Rival = {
    held: ReturnType<typeof observeLockGeneration>;
    result: ReturnType<typeof retireCompletedWorkRecords>;
  };
  let startRival!: (rival: Rival) => void;
  const rivalStarted = new Promise<Rival>((resolve) => {
    startRival = resolve;
  });
  const trackUnlink = t.mock.method(fs, "unlinkSync", (entry: fs.PathLike) => {
    if (entry === completion && unlinked.length === 0) {
      // 先発が証跡を消す直前に実ロックを観測し、後発の一覧取得を開始する。
      startRival({
        held: observeLockGeneration(sweepTarget),
        result: retireCompletedWorkRecords(target, expired),
      });
    }
    if (candidates.some((candidate) => entry === candidate))
      unlinked.push(entry);
    unlink(entry);
  });
  try {
    const first = retireCompletedWorkRecords(target, expired);
    const rival = await Promise.race([rivalStarted, first.then(() => null)]);
    assert.ok(rival, "retirement_completion_unlink_not_reached");
    const outcomes = await Promise.all([first, rival.result]);
    assert.equal(rival.held.status, "present");
    assert.deepEqual(outcomes, [
      { status: "completed", retired: 1, unresolvedLocks: [] },
      { status: "completed", retired: 0, unresolvedLocks: [] },
    ]);
    assert.deepEqual(unlinked, [completion]);
  } finally {
    trackUnlink.mock.restore();
  }
  assert.equal(fs.existsSync(hostFile), false);
  assert.equal(fs.existsSync(completion), false);
  assert.equal(fs.readFileSync(readOnlyOther, "utf8"), "別の操作は触らない");
  assert.deepEqual(fs.readdirSync(lock), []);
}

test("認可失効と複数の解放不明が重なる場合に元のロック世代を内側だけに返す", (t) => {
  const { input, access, addHost, binding, file, lock } = fixture(t);
  const id = "OP-100005";
  addHost(id);
  const expected = prepareDockerOperationRecord(input(id), binding);
  assert.ok(expected);
  const names = [
    scopeName("docker-admission", "repository"),
    scopeName("docker-home", firstHome),
    scopeName("host-record", id),
  ];
  let allowed = true;
  const rename = fs.renameSync;
  const remove = fs.rmSync;
  fs.renameSync = ((...args: Parameters<typeof fs.renameSync>) => {
    const result = rename(...args);
    if (String(args[1]) === file()) allowed = false;
    return result;
  }) as typeof fs.renameSync;
  fs.rmSync = ((...args: Parameters<typeof fs.rmSync>) => {
    if (names.some((name) => String(args[0]) === path.join(lock, name)))
      throw Error("test_release_unknown");
    return remove(...args);
  }) as typeof fs.rmSync;
  try {
    const denied = access(id, () => allowed);
    const result = registerDockerOperation(denied, input(id));
    assert.equal(result.status, "unconfirmed");
    assert.deepEqual(result, {
      status: "unconfirmed",
      reason: "authorization_changed",
    });
    assert.equal(result.discloseRetained?.(denied), null);
    assert.equal(result.discloseRetained?.(access("OP-100006")), null);
    const internal = result.discloseRetained?.(access(id));
    assert.ok(internal);
    assert.equal(internal.recoveryId, expected.recoveryId);
    assert.equal(internal.publication, "unconfirmed");
    assert.deepEqual(
      internal.locks.map((item) => item.name),
      [...names].reverse(),
    );
    assert.equal(
      new Set(internal.locks.map((item) => item.generation)).size,
      names.length,
    );
    assert.ok(fs.existsSync(file()));
    assert.ok(
      internal.locks.every((item) =>
        fs.existsSync(path.join(item.directory, item.name)),
      ),
    );
  } finally {
    fs.renameSync = rename;
    fs.rmSync = remove;
  }
});
