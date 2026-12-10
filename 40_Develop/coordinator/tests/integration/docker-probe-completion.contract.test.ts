/**
 * Probe完了を現Executor通知とEM資源Bookへ直接接続する。
 * @packageDocumentation
 * @responsibility 実ID・終了・回収・Host後段と元factsの共同成立を反証する。
 * @trace ERB-IT-004
 * @level IT
 * @scope 現Coordinator本文とEM値更新。Executor技術結果は合成。
 * @boundary 通知→資源更新→公開結果。Dockerは代役、Host記録には実保存を使う。
 */
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import {
  admitAuthorizedWorkAttempt,
  applyResourceCleanup,
  createAuthorizedWorkDefinition,
  createAuthorizedWorkWorkspace,
  inspectWorkDockerRestartScope,
  observeWorkMaintenanceStorage,
  parseDockerTaskRecoveryId,
  planWorkDockerRecovery,
  prepareAuthorizedWorkHandoff,
  readWorkDockerRecovery,
  readWorkHostRecovery,
  resumeWorkHostTerminalRecord,
  saveDockerOperationCheckpoint,
  saveDockerOperationNotIssued,
  saveWorkDockerRestartCheckpoint,
  settleWorkDockerRecovery,
  waitForWorkTimer,
} from "@qual-lab/crdd-execution-model";
import type {
  CompletionResult,
  IsolationProbeFacts,
} from "@qual-lab/crdd-executor";
import {
  acquireLock,
  type LockReference,
  observeLockGeneration,
} from "@qual-lab/crdd-lock";
import {
  createWorktree,
  getRepository,
  workspaceWorktreeTarget,
} from "@qual-lab/crdd-version-control";
import { DIAGNOSTIC_IMAGE } from "../../../docker-isolation/src/image/assets.ts";
import {
  createResourceBookFixture,
  createResourceOperationFixture,
  createSettledRestartFixture,
} from "../../../execution-model/tests/support/resource-operation.ts";
import {
  diagnoseEnvironment,
  readRecovery,
  recoverExecution,
} from "../../src/api.ts";
import {
  classifyDoctorOperationInitializationFailure,
  createDoctorIsolationOperation,
  inspectWorkStorageAdmission,
  PROVIDER_HOME_ROOT_SEGMENTS,
  runDockerIsolationProbe,
} from "../../src/lifecycle/environment.ts";
import { observeExecutionProcess } from "../../src/lifecycle/execution-process.ts";
import {
  abandonOwnedHostOperationGenerationLock,
  acquireHostOperationLock,
  acquireProviderHomeLock,
  bindOwnedIsolationProbe,
  borrowCoordinatorRecoveryRepository,
  cleanupOwnedOperationDirectories,
  confirmWorkDockerStartRecord,
  createOwnedOperationDirectories,
  discloseWorkDockerRetention,
  getOwnedHostRecoveryId,
  persistWorkDockerCheckpoint,
  prepareExecutionStorageIgnore,
  prepareWorkExecutionMount,
  recoverWorkDocker,
  recoverWorkTaskHost,
  recoveryStorageInput,
  registerWorkHostDockerIntent,
  verifyOwnedOperationCleanupOutcome,
  type WorkDockerResourceRecoveryDriver,
} from "../../src/lifecycle/host.ts";
import { readRecordedRecovery } from "../../src/lifecycle/query.ts";
import {
  observeWorkAuthCreateIntent,
  prepareAuthCreateRequest,
  prepareWorkAuthCreateSubmission,
} from "../fixtures/docker-auth-create-closure-verifier.ts";
import {
  observePendingWorkAuthCreate,
  verifyWorkAuthCreationPacket,
} from "../fixtures/docker-work-auth-create-closure.ts";
import { workWriteRecoveryFixtureName } from "../support/contract-assertions.ts";
import { createProbeExecutionFixture } from "../support/probe-executor.ts";
import { createHostNamespaceFixture } from "../support/recovery-repository.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage-fixture.ts";

const workRecoveryIsolationPreload = `data:text/javascript,${encodeURIComponent(`
import fs from "node:fs";
import cp from "node:child_process";
import path from "node:path";
import { syncBuiltinESMExports } from "node:module";
import { promisify } from "node:util";
function refused() {
  process.stderr.write("fixture_recovery_forbidden\\n");
  throw Error("fixture_recovery_forbidden");
}
const lock = path.join(process.cwd(), ".crdd", "lock", "execution-model.state.lock");
for (const name of ["lstatSync", "statSync", "readdirSync", "openSync", "readFileSync"]) {
  const original = fs[name];
  fs[name] = function (file, ...args) {
    const candidate = typeof file === "string" ? path.resolve(file) : "";
    if (candidate === lock) refused();
    return original.call(this, file, ...args);
  };
}
function guardProcessCall(original) {
  return function (program, ...args) {
    if (/^docker(?:-desktop)?(?:[.]exe)?$/i.test(path.basename(program))) refused();
    return original.call(this, program, ...args);
  };
}
for (const name of ["spawn", "spawnSync", "execFile", "execFileSync"]) {
  const original = cp[name];
  const guarded = guardProcessCall(original);
  if (original[promisify.custom])
    Object.defineProperty(guarded, promisify.custom, {
      value: guardProcessCall(original[promisify.custom]),
    });
  cp[name] = guarded;
}
syncBuiltinESMExports();
`)}`;

/** 製品の公開CLIだけを固定した試験リポジトリから起動する。 @trace ERB-IT-004 */
function spawnRecoveryCommand(
  root: string,
  recoveryId: string,
  options: {
    action?: "resume" | "inspect";
    env?: NodeJS.ProcessEnv;
    preload?: string;
    testModuleMocks?: true;
  } = {},
) {
  const cli = spawnSync(
    process.execPath,
    [
      ...(options.testModuleMocks ? ["--experimental-test-module-mocks"] : []),
      ...(options.preload ? ["--import", options.preload] : []),
      path.resolve(import.meta.dirname, "../../bin/coordinator.ts"),
      "recovery",
      options.action ?? "resume",
      recoveryId,
      "--json",
    ],
    {
      cwd: root,
      encoding: "utf8",
      env: options.env,
      windowsHide: true,
      timeout: 30_000,
    },
  );
  assert.ifError(cli.error);
  assert.doesNotMatch(cli.stderr, /fixture_recovery_forbidden/u);
  return cli;
}

/** 通常終了した公開回復CLIの構造化結果を読む。 @trace ERB-IT-004 */
function runRecoveryCommand(...args: Parameters<typeof spawnRecoveryCommand>) {
  const cli = spawnRecoveryCommand(...args);
  assert.equal(cli.signal, null);
  assert.ok(cli.stdout, cli.stderr);
  return { code: cli.status, result: JSON.parse(cli.stdout) };
}

function probeRecoveryRecordName(recoveryId: string) {
  return `host-operation.repository.${recoveryId.slice("host-operation.".length)}.json`;
}

/** 実Taskの引渡し、専用領域、保存と回復CLIを同じ元Hostへ結び付ける。 @trace ERB-IT-004 */
async function prepareTaskHostRecoveryFixture(
  t: TestContext,
  canCleanup?: () => boolean,
  peer?: {
    fixture: ReturnType<typeof createHostNamespaceFixture>;
    title: string;
    workspaceId: string;
  },
) {
  const fixture = peer?.fixture ?? createHostNamespaceFixture(t, canCleanup);
  const root = fixture.input.root;
  const access = {
    root: { directory: fixture.root },
    principalId: "test-owner",
    revalidate: () => true,
  };
  if (!peer)
    assert.equal(
      prepareFixtureWorkStorage(access, () =>
        prepareExecutionStorageIgnore(root),
      ).status,
      "ready",
    );
  const workspaceId = peer?.workspaceId ?? "direct";
  const created = createAuthorizedWorkDefinition(
    access,
    {
      kind: "task",
      title: peer?.title ?? "Host回復のTask",
      objectiveId: null,
      definition: {
        instruction: "試験",
        acceptanceCriteria: ["確認"],
        allowedPaths: ["result.txt"],
        readPaths: [],
      },
    },
    () => true,
  );
  assert.equal(created.status, "created");
  const taskId = created.id;
  const admitted = admitAuthorizedWorkAttempt(
    access,
    {
      requester: { kind: "local", principalId: access.principalId },
      kind: "task",
      taskId,
      workspaceId,
    },
    () => true,
  );
  assert.equal(admitted.status, "queued");
  const handoff = await prepareAuthorizedWorkHandoff(
    { ...access, confirmWorkspace: () => true },
    workspaceId,
    { taskId, attemptId: admitted.attemptId },
  );
  assert.equal(handoff.status, "prepared");
  const cleanup = handoff.bindCleanup(() => true);
  assert.ok(cleanup);
  const attempt = {
    ...handoff.item,
    workspaceId,
    launchGeneration: handoff.launch.reference.generation,
  };
  const owned = createOwnedOperationDirectories({
    root,
    purpose: "task",
    workAttempt: attempt,
    workDefinition: handoff.definition,
    bindWorkHostOperation: cleanup.bindHostOperation,
    recordingCurrent: cleanup.isCurrent,
  });
  const head = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: fixture.root,
    encoding: "utf8",
    windowsHide: true,
  }).trim();
  const target = {
    workspaceId,
    ownerRepositoryRoot: fixture.root,
    executionTree: peer
      ? path.join(
          fixture.root,
          workspaceWorktreeTarget(workspaceId).relativePath,
        )
      : fixture.root,
    baseCommit: head,
    head,
  };
  const mount = prepareWorkExecutionMount(owned, target, () => target);
  assert.ok(mount);
  const ref = getOwnedHostRecoveryId(owned);
  const area = path.join(fixture.root, ".crdd");
  const recovery = path.join(area, "recovery");
  const record = path.join(
    recovery,
    `host-operation.${taskId}.${path.basename(owned.root)}.json`,
  );
  const task = path.join(area, "works", "tasks", `${taskId}.json`);
  const queue = path.join(area, "workspaces", workspaceId, "queue.json");
  const releaseHost = () =>
    abandonOwnedHostOperationGenerationLock(mount.managementCapability);
  const observeDispatch = () => [fs.readFileSync(task), fs.readFileSync(queue)];
  const finishFixture = () =>
    handoff.settle({ cleanup: "confirmed", outcome: "cancelled" });
  const run = (
    recoveryId = ref,
    env = process.env,
    action: "resume" | "inspect" = "resume",
    preload?: string,
  ) =>
    runRecoveryCommand(fixture.root, recoveryId, {
      action,
      env,
      ...(preload === undefined ? {} : { preload }),
    });
  return {
    fixture,
    root,
    handoff,
    owned,
    ref,
    area,
    recovery,
    record,
    attempt,
    releaseHost,
    observeDispatch,
    finishFixture,
    run,
    inspect: (recoveryId = ref) => run(recoveryId, process.env, "inspect"),
  };
}

/** 元世代の照会だけを公開し、不存在・別世代・観測不能を変換しない。 @trace ERB-IT-004 */
test("分割回復の照会は同じ試行の実行枠だけを現在の観測として返す", async (t) => {
  const f = await prepareUnissuedDockerRecoveryFixture(t);
  assert.equal(await f.releaseHost(), true);
  assert.equal(
    f.handoff.settle({ cleanup: "unconfirmed" }).status,
    "unconfirmed",
  );
  assert.equal(f.handoff.launch.assertLive(), false);
  const ref = f.handoff.launch.reference;
  const lock = path.join(f.area, "lock", ref.name);
  const before = fs.readFileSync(lock);
  const host = fs.readFileSync(f.record);
  const docker = fs.readFileSync(f.docker);
  const work = f.observeDispatch();
  const ids = [f.ref, f.recoveryId];
  const inspect = (id: string, signal = new AbortController().signal) =>
    readRecordedRecovery(id, f.root, signal, f.fixture.root);
  const matching = {
    status: "matching",
    name: ref.name,
    generation: ref.generation,
  };
  for (const id of ids) {
    const response = f.inspect(id);
    assert.equal(response.code, 0, JSON.stringify(response));
    assert.deepEqual(response.result.dispatch, matching);
    assert.deepEqual(fs.readFileSync(lock), before);
  }
  try {
    const generation = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const other = Buffer.from(
      `${JSON.stringify({ ...JSON.parse(before.toString()), generation })}\n`,
    );
    for (const [status, bytes] of [
      ["different", other],
      ["unconfirmed", Buffer.from("{\n")],
      ["missing", null],
    ] as const) {
      if (bytes) fs.writeFileSync(lock, bytes);
      else fs.unlinkSync(lock);
      for (const id of ids) {
        const result = inspect(id);
        assert.equal(result.observationState, "recorded");
        assert.deepEqual(result.dispatch, { status });
        assert.equal(JSON.stringify(result).includes(generation), false);
        if (bytes) assert.deepEqual(fs.readFileSync(lock), bytes);
        else assert.equal(fs.existsSync(lock), false);
      }
    }
  } finally {
    fs.writeFileSync(lock, before);
  }
  const open = fs.openSync;
  for (const id of ids) {
    const replaced = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof open>) => {
        if (args[0] === lock) {
          const version = JSON.parse(host.toString());
          fs.writeFileSync(
            f.record,
            `${JSON.stringify({ ...version, revision: version.revision + 1 }, null, 2)}\n`,
          );
        }
        return open(...args);
      },
    );
    try {
      const result = inspect(id);
      assert.equal(result.observationState, "recorded");
      assert.deepEqual(result.dispatch, { status: "unconfirmed" });
    } finally {
      replaced.mock.restore();
      fs.writeFileSync(f.record, host);
    }
    const controller = new AbortController();
    const cancel = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof open>) => {
        if (args[0] === lock) controller.abort();
        return open(...args);
      },
    );
    try {
      const cancelled = inspect(id, controller.signal);
      assert.equal(cancelled.observationState, "unknown");
      assert.equal(cancelled.record, null);
      assert.equal("dispatch" in cancelled, false);
    } finally {
      cancel.mock.restore();
    }
    let authorized = true;
    const revoke = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof open>) => {
        if (args[0] === lock) authorized = false;
        return open(...args);
      },
    );
    try {
      const reader =
        id === f.ref ? readWorkHostRecovery : readWorkDockerRecovery;
      const denied = reader(
        {
          purpose: "recovery",
          root: { directory: f.fixture.root },
          revalidate: () => authorized,
        },
        id,
        true,
      );
      assert.equal(authorized, false);
      assert.equal(denied.status, "unconfirmed");
      assert.equal("dispatch" in denied, false);
    } finally {
      revoke.mock.restore();
    }
  }
  assert.deepEqual(fs.readFileSync(lock), before);
  assert.deepEqual(fs.readFileSync(f.record), host);
  assert.deepEqual(fs.readFileSync(f.docker), docker);
  assert.deepEqual(f.observeDispatch(), work);
});

/** 公開回復照会は元の参照とRepositoryだけを使い、不明を不存在に変えない。 @trace ERB-IT-004 */
test("公開回復照会は別ID・別リポジトリと記録の観測不能を区別する", async (t) => {
  const f = await prepareUnissuedDockerRecoveryFixture(t);
  const other = createHostNamespaceFixture(t);
  assert.equal(
    prepareFixtureWorkStorage(
      {
        root: { directory: other.root },
        principalId: "test-owner",
        revalidate: () => true,
      },
      () => prepareExecutionStorageIgnore(other.input.root),
    ).status,
    "ready",
  );
  const signal = new AbortController().signal;
  const root = { rootCapability: f.root };
  const otherRoot = { rootCapability: other.input.root };
  const exact = { recoveryId: f.recoveryId };
  const wrong = {
    recoveryId: f.recoveryId.replace(/.$/u, (end) => (end === "0" ? "1" : "0")),
  };
  const correctBytes = fs.readFileSync(f.docker);
  const originalHost = fs.readFileSync(f.record);
  const beforeDispatch = f.observeDispatch();
  const lockDirectory = path.join(f.area, "lock");
  const beforeLocks = fs.readdirSync(lockDirectory).sort();
  const opens = t.mock.method(fs, "openSync");
  const lists = t.mock.method(fs, "readdirSync");
  const renames = t.mock.method(fs, "renameSync");
  const removals = t.mock.method(fs, "rmSync");
  const forged = { rootCapability: { ...f.root } };
  try {
    for (const operation of [readRecovery, recoverExecution]) {
      assert.throws(
        () => operation(exact, forged, signal),
        /coordinator_execution_context_invalid/u,
      );
      assert.throws(
        () => operation({ recoveryId: "" }, root, signal),
        /coordinator_recovery_request_invalid/u,
      );
    }
    assert.equal(opens.mock.callCount(), 0);
    assert.equal(lists.mock.callCount(), 0);
    assert.equal(renames.mock.callCount(), 0);
    assert.equal(removals.mock.callCount(), 0);
  } finally {
    removals.mock.restore();
    renames.mock.restore();
    opens.mock.restore();
    lists.mock.restore();
  }
  const original = readRecovery(exact, root, signal);
  assert.equal(original.observationState, "recorded");
  assert.equal(original.record?.kind, "docker_task");
  assert.equal(original.recoveryId, exact.recoveryId);
  for (const missing of [
    readRecovery(wrong, root, signal),
    readRecovery(exact, otherRoot, signal),
  ]) {
    assert.equal(missing.observationState, "not_recorded");
    assert.equal(missing.record, null);
    assert.equal("dispatch" in missing, false);
    assert.equal(missing.dockerResourcesObserved, false);
  }

  const copied = path.join(
    other.root,
    ".crdd",
    "recovery",
    path.basename(f.docker),
  );
  fs.mkdirSync(path.dirname(copied), { recursive: true });
  fs.writeFileSync(copied, correctBytes, { flag: "wx" });
  const foreign = readRecovery(exact, otherRoot, signal);
  assert.equal(foreign.observationState, "unknown");
  assert.equal(foreign.record, null);
  assert.equal("dispatch" in foreign, false);
  assert.equal(foreign.dockerResourcesObserved, false);
  assert.deepEqual(fs.readFileSync(copied), correctBytes);

  const open = fs.openSync;
  let refusedReads = 0;
  const denied = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === f.docker) {
        refusedReads++;
        throw Object.assign(Error("fixture_read_unavailable"), {
          code: "EACCES",
        });
      }
      return open(...args);
    },
  );
  try {
    const unavailable = readRecovery(exact, root, signal);
    assert.notEqual(refusedReads, 0);
    assert.equal(unavailable.observationState, "unknown");
    assert.equal(unavailable.record, null);
    assert.equal(unavailable.recoveryId, exact.recoveryId);
    assert.equal("dispatch" in unavailable, false);
    assert.equal(unavailable.dockerResourcesObserved, false);
  } finally {
    denied.mock.restore();
  }
  assert.deepEqual(readRecovery(exact, root, signal), original);
  assert.deepEqual(fs.readFileSync(f.docker), correctBytes);
  assert.deepEqual(fs.readFileSync(f.record), originalHost);
  assert.deepEqual(f.observeDispatch(), beforeDispatch);
  assert.deepEqual(fs.readdirSync(lockDirectory).sort(), beforeLocks);
});

async function prepareUnissuedDockerRecoveryFixture(
  t: TestContext,
  canCleanup?: () => boolean,
  peer?: Parameters<typeof prepareTaskHostRecoveryFixture>[2],
) {
  const f = await prepareTaskHostRecoveryFixture(t, canCleanup, peer);
  const identity = createResourceOperationFixture().identity;
  const fixed = peer
    ? {
        ...identity,
        operationNonce: "00000000-0000-4000-8000-dddddddddddd",
        stableLogicalHomeBindingHash: "e".repeat(64),
      }
    : identity;
  const registered = await registerWorkHostDockerIntent(
    f.owned,
    ({ operationId, repositoryBinding }) =>
      `${JSON.stringify({
        ...fixed,
        operationId,
        repositoryBinding,
        recoveryCorrelationId: f.attempt.attemptId,
      })}\n`,
  );
  assert.equal(registered?.status, "saved");
  const recoveryId = registered.record.operation.recoveryId;
  const docker = path.join(
    f.recovery,
    `docker-task.${f.attempt.taskId}.${fixed.operationNonce}.${fixed.stableLogicalHomeBindingHash.slice(0, 32)}.json`,
  );
  const local = path.join(f.area, "fixture-profile");
  const homeDirectory = path.join(local, ...PROVIDER_HOME_ROOT_SEGMENTS);
  fs.mkdirSync(homeDirectory, {
    recursive: true,
  });
  const repository = borrowCoordinatorRecoveryRepository(
    f.root,
    f.fixture.root,
  );
  assert.ok(repository);
  const runDocker = (preload?: string) =>
    f.run(
      recoveryId,
      { ...process.env, LOCALAPPDATA: local },
      "resume",
      preload,
    );
  const recoverInProcess = async (signal = new AbortController().signal) => {
    const prior = process.env.LOCALAPPDATA;
    process.env.LOCALAPPDATA = local;
    try {
      return await recoverExecution(
        { recoveryId },
        { rootCapability: f.root },
        signal,
      );
    } finally {
      if (prior === undefined) delete process.env.LOCALAPPDATA;
      else process.env.LOCALAPPDATA = prior;
    }
  };
  return {
    ...f,
    docker,
    registered,
    recoveryId,
    homeBinding: fixed.stableLogicalHomeBindingHash,
    repository,
    homeDirectory,
    runDocker,
    recoverInProcess,
    plan: () => {
      const plan = planWorkDockerRecovery(
        recoveryStorageInput(repository),
        recoveryId,
      );
      return plan?.status === "ready" ? plan : null;
    },
    lockHome: () =>
      acquireProviderHomeLock(
        fixed.stableLogicalHomeBindingHash,
        homeDirectory,
      ),
  };
}

/** 同一Repository内の技術記録と生きた排他を比較する試験用観測。 @trace PRL-IT-013 */
function observeRecoveryFixtureEntry(file: string) {
  const stat = fs.lstatSync(file, { bigint: true });
  assert.equal(stat.isSymbolicLink(), false);
  if (!stat.isDirectory()) assert.ok(stat.isFile() && stat.nlink === 1n);
  return {
    identity: [stat.dev, stat.ino, stat.birthtimeNs],
    content: stat.isDirectory()
      ? fs.readdirSync(file).sort()
      : fs.readFileSync(file),
  };
}

type StoppedWorkFixtureLock = Readonly<{
  request: Pick<LockReference, "directory" | "name" | "identity">;
  file: string;
  original: ReturnType<typeof observeRecoveryFixtureEntry>;
  generation: string;
}>;

/** 終了確認済みの試験子のロックだけを、全数照合してから明示処置する。 */
function removeStoppedWorkFixtureLocks(
  owned: readonly StoppedWorkFixtureLock[],
  observe = observeRecoveryFixtureEntry,
) {
  for (const { request, file, original, generation } of owned) {
    assert.equal(file, path.join(request.directory, request.name));
    assert.equal(fs.realpathSync.native(request.directory), request.directory);
    assert.deepEqual(observeLockGeneration(request), {
      status: "present",
      generation,
    });
    assert.deepEqual(observe(file), original);
  }
  for (const { request, file, original } of owned) {
    assert.deepEqual(observe(file), original);
    fs.unlinkSync(file);
    assert.deepEqual(observeLockGeneration(request), { status: "missing" });
  }
}

/** 同一Repositoryに別の作業領域を用意する。 @trace PRL-IT-013 */
function preparePeerWorkspace(
  fixture: ReturnType<typeof createHostNamespaceFixture>,
) {
  const peerWorkspace = "04000000-0000-4000-8000-000000000012";
  const baseCommit = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: fixture.root,
    encoding: "utf8",
    windowsHide: true,
  }).trim();
  assert.equal(
    createAuthorizedWorkWorkspace(
      fixture.root,
      peerWorkspace,
      "別の作業領域",
      () => true,
      () =>
        createWorktree(fixture.input.root, {
          ...workspaceWorktreeTarget(peerWorkspace),
          baseCommit,
        }),
    ).status,
    "completed",
  );
  return {
    fixture,
    title: "別の回復対象Task",
    workspaceId: peerWorkspace,
  };
}

/** 対象外の試行を実記録と二つの排他で保持し、比較後だけ試験で片付ける。 @trace PRL-IT-013 */
async function preparePeerRecoveryFixture(
  t: TestContext,
  fixture: ReturnType<typeof createHostNamespaceFixture>,
) {
  const locks = path.join(fixture.root, ".crdd", "lock");
  const peer = await prepareUnissuedDockerRecoveryFixture(
    t,
    undefined,
    preparePeerWorkspace(fixture),
  );
  const peerHome = peer.lockHome();
  assert.equal(peerHome.status, "acquired");
  const peerRoot = peer.owned.root;
  const peerTargets = [
    peerRoot,
    ...fs.readdirSync(peerRoot).map((name) => path.join(peerRoot, name)),
    peer.record,
    peer.docker,
    path.join(locks, `coordinator.${peer.ref}.lock`),
    path.join(
      peer.homeDirectory,
      `executor.provider-home.${peer.homeBinding}.lock`,
    ),
    path.join(locks, peer.handoff.launch.reference.name),
  ];
  const beforePeer = peerTargets.map(observeRecoveryFixtureEntry);
  const beforePeerDispatch = peer.observeDispatch();
  return {
    assertUnchanged() {
      assert.deepEqual(
        peerTargets.map(observeRecoveryFixtureEntry),
        beforePeer,
      );
      assert.deepEqual(peer.observeDispatch(), beforePeerDispatch);
    },
    async finish() {
      assert.equal(peerHome.lock.release(), true);
      assert.equal(await peer.releaseHost(), true);
      assert.equal(
        peer.runDocker(workRecoveryIsolationPreload).result.status,
        "recovered",
      );
      assert.equal(peer.finishFixture().status, "settled");
    },
  };
}

/** 解放済みの物理Homeだけでは別Ownerへ渡さない。元の記録の回復を経て再利用する。 @trace PRL-IT-013 */
test("Host Windows: 分割Dockerの明示放棄は回復後だけ同じHomeを再利用できる", async (t) => {
  if (process.platform !== "win32")
    return t.skip("WindowsのProvider Homeを使用");
  let cleanupConfirmed = false;
  const first = await prepareUnissuedDockerRecoveryFixture(
    t,
    () => cleanupConfirmed,
  );
  const later = await prepareTaskHostRecoveryFixture(
    t,
    undefined,
    preparePeerWorkspace(first.fixture),
  );
  const nextNonce = "00000000-0000-4000-8000-eeeeeeeeeeee";
  const nextFile = path.join(
    first.recovery,
    `docker-task.${later.attempt.taskId}.${nextNonce}.${first.homeBinding.slice(0, 32)}.json`,
  );
  const next = () =>
    registerWorkHostDockerIntent(
      later.owned,
      ({ operationId, repositoryBinding }) =>
        `${JSON.stringify({
          ...createResourceOperationFixture().identity,
          operationId,
          repositoryBinding,
          operationNonce: nextNonce,
          stableLogicalHomeBindingHash: first.homeBinding,
          recoveryCorrelationId: later.attempt.attemptId,
        })}\n`,
    );
  const originalDocker = fs.readFileSync(first.docker);
  const originalHost = fs.readFileSync(first.record);
  const firstRoot = observeRecoveryFixtureEntry(first.owned.root);
  const originalDispatch = first.observeDispatch();
  const laterEntries = [
    later.owned.root,
    later.record,
    path.join(first.area, "lock", `coordinator.${later.ref}.lock`),
  ];
  const beforeLater = laterEntries.map(observeRecoveryFixtureEntry);
  const laterDispatch = later.observeDispatch();
  const beforeRecovery = fs.readdirSync(first.recovery).sort();
  const assertDispatchUnchanged = () => {
    assert.deepEqual(first.observeDispatch(), originalDispatch);
    assert.deepEqual(later.observeDispatch(), laterDispatch);
    assert.deepEqual(
      laterEntries.map(observeRecoveryFixtureEntry),
      beforeLater,
    );
  };
  const home = first.lockHome();
  assert.equal(home.status, "acquired");
  try {
    assert.equal(
      confirmWorkDockerStartRecord(first.owned, first.registered).status,
      "confirmed",
    );
    assert.equal(await first.releaseHost(), true);
    assert.equal(
      confirmWorkDockerStartRecord(first.owned, first.registered).status,
      "unavailable",
    );
    assert.equal(
      first.runDocker(workRecoveryIsolationPreload).result.reason,
      "work_docker_technical_home_unavailable",
    );
    assert.deepEqual(fs.readFileSync(first.docker), originalDocker);
    assert.deepEqual(fs.readFileSync(first.record), originalHost);
  } finally {
    assert.equal(home.lock.release(), true);
  }
  const available = first.lockHome();
  assert.equal(available.status, "acquired");
  assert.equal(available.lock.release(), true);
  assert.deepEqual(await next(), {
    status: "blocked",
    reason: "home_not_ready",
  });
  assert.deepEqual(fs.readFileSync(first.docker), originalDocker);
  assert.deepEqual(fs.readFileSync(first.record), originalHost);
  assert.deepEqual(fs.readdirSync(first.recovery).sort(), beforeRecovery);
  assert.deepEqual(observeRecoveryFixtureEntry(first.owned.root), firstRoot);
  assertDispatchUnchanged();

  const changedBinding = Buffer.from(
    `${JSON.stringify({ ...JSON.parse(originalDocker.toString()), binding: "f".repeat(64) }, null, 2)}\n`,
  );
  const invalidBooks = [
    [],
    { snapshot: { resources: [] }, checkpoints: [] },
  ].map((resources) => {
    const saved = JSON.parse(originalDocker.toString());
    saved.operation.resources = resources;
    return [
      first.docker,
      Buffer.from(`${JSON.stringify(saved, null, 2)}\n`),
    ] as const;
  });
  const unknown = path.join(first.recovery, "docker-task.unknown.json");
  const pending = `${first.docker}.pending`;
  const lockFiles = () =>
    [first.homeDirectory, path.join(first.area, "lock")].map((directory) =>
      fs.readdirSync(directory).sort(),
    );
  const beforeLocks = lockFiles();
  const noRecoveryEffects = hostPublicationFaultPreload("observe_replay", {
    root: first.owned.root,
    record: first.record,
    locks: [],
    protectedFiles: [first.docker, pending, unknown],
  });
  for (const [fixtureFile, bytes] of [
    [first.docker, Buffer.from("invalid current")],
    [pending, Buffer.from("invalid pending")],
    [unknown, Buffer.from("unknown Docker record")],
    [first.docker, changedBinding],
    ...invalidBooks,
  ] as const) {
    const current = fixtureFile === first.docker;
    fs.writeFileSync(fixtureFile, bytes, { flag: current ? "w" : "wx" });
    try {
      const injected = fs.readdirSync(first.recovery).sort();
      const refused = first.runDocker(noRecoveryEffects);
      assert.equal(refused.result.status, "blocked");
      assert.equal(refused.result.recoveryId, first.recoveryId);
      assert.deepEqual(fs.readFileSync(fixtureFile), bytes);
      if (!current)
        assert.deepEqual(fs.readFileSync(first.docker), originalDocker);
      assert.deepEqual(fs.readFileSync(first.record), originalHost);
      assert.deepEqual(
        observeRecoveryFixtureEntry(first.owned.root),
        firstRoot,
      );
      assert.deepEqual(fs.readdirSync(first.recovery).sort(), injected);
      assert.throws(() => fs.lstatSync(nextFile), { code: "ENOENT" });
      assert.deepEqual(lockFiles(), beforeLocks);
      assertDispatchUnchanged();
    } finally {
      if (current) fs.writeFileSync(first.docker, originalDocker);
      else fs.unlinkSync(fixtureFile);
    }
  }
  // 別用途のファイルはDockerの受付・回復の正本ではない。
  const unrelated = path.join(first.recovery, "fixture-opaque.txt");
  fs.writeFileSync(unrelated, "not a Docker record", { flag: "wx" });
  const unrelatedBefore = observeRecoveryFixtureEntry(unrelated);
  const recovered = first.runDocker(workRecoveryIsolationPreload);
  assert.equal(recovered.result.status, "recovered", JSON.stringify(recovered));
  assert.equal(recovered.result.recoveryId, first.recoveryId);
  assert.equal(recovered.result.technicalRecoveryCompleted, true);
  assert.equal(recovered.result.taskRecoveryCompleted, false);
  assert.throws(() => fs.lstatSync(first.owned.root), { code: "ENOENT" });
  assertDispatchUnchanged();
  const terminal = [
    fs.readFileSync(first.record),
    fs.readFileSync(first.docker),
  ];
  const started = await next();
  assert.equal(started?.status, "saved");
  assert.equal(started.record.operation.execution.providerStart, "not_started");
  assert.equal(started.record.operation.resources, null);
  assert.deepEqual(
    [fs.readFileSync(first.record), fs.readFileSync(first.docker)],
    terminal,
  );
  assert.deepEqual(observeRecoveryFixtureEntry(unrelated), unrelatedBefore);
  assertDispatchUnchanged();
  assert.equal(first.finishFixture().status, "settled");
  assert.equal(await later.releaseHost(), true);
  assert.equal(
    later.run(
      started.record.operation.recoveryId,
      {
        ...process.env,
        LOCALAPPDATA: path.join(first.area, "fixture-profile"),
      },
      "resume",
      workRecoveryIsolationPreload,
    ).result.status,
    "recovered",
  );
  assert.equal(later.finishFixture().status, "settled");
  cleanupConfirmed = true;
});

/** 既存Executor境界に通知を通し、発見の確定前や終了不明で先へ進まない。 @trace ERB-IT-004 */
test("分割Docker資源回復は削除前に実IDを保存し、終了や設定の片付けが不明ならHomeを保全する", async (t) => {
  if (process.platform !== "win32")
    return t.skip("WindowsのProvider Homeを使用");
  for (const fault of [
    "none",
    "known_id",
    "unconfirmed_id",
    "unreadable_id_after_publication",
    "stale_id_after_publication",
    "unconfirmed_read_unlock_after_id",
    "management_replaced_after_id",
    "write_denied_before_recovery",
    "write_authority_lost_after_id",
    "cancelled_before_resource_effect",
    "unconfirmed_release",
    "unconfirmed_complete",
    "unconfirmed_host",
    "unconfirmed_process",
    "unconfirmed_config",
  ] as const)
    await t.test(fault, async (t) => {
      const f = await prepareUnissuedDockerRecoveryFixture(t);
      const starting = f.plan();
      assert.equal(starting?.step, "disable");
      const closedPeer =
        fault === "unconfirmed_host"
          ? (() => {
              // この試行とHostを共有する別段階の、回収済み・未終端の保存入力。
              const nonce = "00000000-0000-4000-8000-dddddddddddd";
              const home = "9".repeat(64);
              const file = path.join(
                f.recovery,
                `docker-task.${f.attempt.taskId}.${nonce}.${home.slice(0, 32)}.json`,
              );
              const initial = JSON.parse(fs.readFileSync(f.docker, "utf8"));
              const make = (attemptId: string, closed: boolean) => {
                const identityJson = `${JSON.stringify({
                  ...JSON.parse(initial.operation.identityJson),
                  operationNonce: nonce,
                  stableLogicalHomeBindingHash: home,
                  recoveryCorrelationId: attemptId,
                })}\n`;
                const identitySha256 = createHash("sha256")
                  .update(identityJson)
                  .digest("hex");
                return Buffer.from(
                  `${JSON.stringify(
                    {
                      ...initial,
                      revision: initial.revision + 1,
                      operation: {
                        ...initial.operation,
                        identityJson,
                        identitySha256,
                        recoveryId: `docker-task.${nonce}`,
                        phase: "settling",
                        lease: closed ? "released" : "held",
                        execution: {
                          ...initial.operation.execution,
                          ownerEffect: "disabled",
                        },
                      },
                    },
                    null,
                    2,
                  )}\n`,
                );
              };
              const saved = make(f.attempt.attemptId, true);
              fs.writeFileSync(file, saved, { flag: "wx" });
              return { file, make, saved };
            })()
          : null;
      const key = "create_provider";
      const dockerId = "e".repeat(64);
      const label = createResourceOperationFixture().identity.ownershipLabel;
      const book = createResourceBookFixture(label, "planned", [
        "create_subscription_auth_probe",
        key,
        "create_proxy",
        "create_internal_network",
        "create_egress_network",
      ]);
      const checkpoint = (
        version: typeof starting.version,
        event: "submission" | "receipt",
        snapshot: typeof book.snapshot,
      ) =>
        saveDockerOperationCheckpoint(
          {
            observeRepository: () => ({
              root: { directory: f.fixture.root },
              purpose: "execution",
              operationId: starting.operationId,
              revalidate: f.repository.revalidate,
            }),
          },
          f.recoveryId,
          version,
          {
            kind: "resource",
            value: {
              key,
              event,
              snapshot,
              cleanup: book.cleanup,
            },
          },
        );
      const submitted = checkpoint(
        starting.version,
        "submission",
        book.snapshot,
      );
      assert.equal(submitted.status, "saved");
      if (fault === "known_id") {
        assert.equal(
          checkpoint(submitted.version, "receipt", {
            resources: book.snapshot.resources.map((resource) =>
              resource.key === key
                ? {
                    ...resource,
                    request: "issued",
                    identity: { ...resource.identity, dockerId },
                  }
                : resource,
            ),
          }).status,
          "saved",
        );
      }
      assert.equal(await f.releaseHost(), true);
      const before = f.observeDispatch();
      const host = fs.readFileSync(f.record);
      const docker = fs.readFileSync(f.docker);
      const management = path.join(f.owned.root, "management");
      const parked = `${management}.fixture-saved`;
      let managementReplaced = false;
      let replacedManagementCurrent: boolean | undefined;
      let invocations = 0;
      let discoveries = 0;
      let admittedDiscoveries = 0;
      let identificationFailure: unknown;
      let removals = 0;
      let reads = 0;
      let mayWrite = fault !== "write_denied_before_recovery";
      const signal =
        fault === "cancelled_before_resource_effect"
          ? AbortSignal.abort()
          : new AbortController().signal;
      const driver: WorkDockerResourceRecoveryDriver = {
        async cleanup({
          operation,
          isCurrent,
          identified,
          closed,
          directory,
          signal: receivedSignal,
        }) {
          invocations++;
          assert.equal(receivedSignal, signal);
          assert.equal(directory, management);
          assert.equal(operation.execution.ownerEffect, "disabled");
          assert.equal(operation.lease, "held");
          assert.equal(isCurrent(), true);
          if (fault === "cancelled_before_resource_effect") {
            assert.equal(receivedSignal.aborted, true);
            return {
              processTerminated: true,
              configCleanupConfirmed: true,
              confirmed: false,
              observationsConfirmed: false,
            };
          }
          if (fault === "unconfirmed_process" || fault === "unconfirmed_config")
            return {
              processTerminated: fault !== "unconfirmed_process",
              configCleanupConfirmed: fault !== "unconfirmed_config",
              confirmed: false,
              observationsConfirmed: false,
            };
          const original = operation.resources?.snapshot;
          assert.ok(original);
          const discovered = {
            resources: original.resources.map((resource) =>
              resource.key === key
                ? {
                    ...resource,
                    request: "unknown" as const,
                    identity: { ...resource.identity, dockerId },
                  }
                : resource,
            ),
          };
          const wasKnown = original.resources.find(
            (resource) => resource.key === key,
          )?.identity.dockerId;
          if (!wasKnown) {
            discoveries++;
            try {
              identified(key, discovered);
              admittedDiscoveries++;
            } catch (error) {
              identificationFailure = error;
              return {
                processTerminated: true,
                configCleanupConfirmed: true,
                confirmed: false,
                observationsConfirmed: false,
              };
            }
          }
          const saved = f.plan();
          assert.equal(saved?.step, "resources");
          assert.equal(
            saved.operation.resources?.snapshot.resources.find(
              (resource) => resource.key === key,
            )?.identity.dockerId,
            dockerId,
          );
          if (fault === "management_replaced_after_id" && !wasKnown) {
            fs.renameSync(directory, parked);
            fs.mkdirSync(directory);
            managementReplaced = true;
            replacedManagementCurrent = isCurrent();
            return {
              processTerminated: true,
              configCleanupConfirmed: true,
              confirmed: false,
              observationsConfirmed: false,
            };
          }
          assert.equal(isCurrent(), true);
          removals++;
          closed(
            wasKnown ? original : discovered,
            book.checkpoints.map((item) => ({
              key: item.key,
              observation: item.key === key ? "absent" : "not_requested",
            })),
          );
          return {
            processTerminated: true,
            configCleanupConfirmed: true,
            confirmed: true,
            observationsConfirmed: true,
          };
        },
        inspectAuthentication() {
          assert.fail("非認証の資源を認証例外で処置しない");
        },
        inspectClosed(operation) {
          reads++;
          assert.equal(
            operation.resources?.snapshot.resources.find(
              (row) => row.key === key,
            )?.identity.dockerId,
            dockerId,
          );
          return { configCleanupConfirmed: true, confirmed: true };
        },
      };
      const recover = () =>
        recoverWorkDocker(
          f.repository,
          f.recoveryId,
          f.homeDirectory,
          signal,
          () => mayWrite && f.repository.revalidate(),
          driver,
        );
      const rename = fs.renameSync;
      const open = fs.openSync;
      const rm = fs.rmSync;
      let idPublished = false;
      let previousIdBytes: Buffer | undefined;
      let restoredStaleReadback = false;
      let staleReads = 0;
      let recordPublications = 0;
      let readBackFailures = 0;
      let postPublicationUnlocks = 0;
      let readsUnderNextLock = 0;
      const refuseReaderUnlock = t.mock.method(
        fs,
        "rmSync",
        (file: fs.PathLike, options?: fs.RmOptions) => {
          if (
            fault === "unconfirmed_read_unlock_after_id" &&
            idPublished &&
            path
              .basename(String(file))
              .startsWith("execution-model.docker-home.") &&
            ++postPublicationUnlocks === 2
          )
            throw Error("fixture_recovery_reader_unlock_unconfirmed");
          rm(file, options);
          if (
            fault === "stale_id_after_publication" &&
            idPublished &&
            previousIdBytes &&
            !restoredStaleReadback &&
            path
              .basename(String(file))
              .startsWith("execution-model.docker-home.")
          ) {
            fs.writeFileSync(f.docker, previousIdBytes);
            restoredStaleReadback = true;
          }
        },
      );
      const refuseReadBack = t.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          if (restoredStaleReadback && args[0] === f.docker) staleReads++;
          if (
            fault === "unconfirmed_read_unlock_after_id" &&
            postPublicationUnlocks === 1 &&
            args[0] === f.docker
          )
            readsUnderNextLock++;
          if (
            fault === "unreadable_id_after_publication" &&
            idPublished &&
            args[0] === f.docker
          ) {
            readBackFailures++;
            throw Object.assign(Error("fixture_recovery_read_back_denied"), {
              code: "EACCES",
            });
          }
          return open(...args);
        },
      );
      const fail = t.mock.method(
        fs,
        "renameSync",
        (src: fs.PathLike, dest: fs.PathLike) => {
          if (dest === f.record || dest === f.docker) recordPublications++;
          if (dest === f.docker) {
            const kind = JSON.parse(fs.readFileSync(src, "utf8")).recoveryWrite
              ?.kind;
            if (
              (fault === "unconfirmed_id" && kind === "identified") ||
              (fault === "unconfirmed_release" && kind === "release") ||
              (fault === "unconfirmed_complete" && kind === "complete")
            )
              throw Error("synthetic_docker_recovery_publication_unconfirmed");
            if (
              (fault === "unreadable_id_after_publication" ||
                fault === "stale_id_after_publication" ||
                fault === "unconfirmed_read_unlock_after_id" ||
                fault === "write_authority_lost_after_id") &&
              kind === "identified"
            ) {
              if (fault === "stale_id_after_publication")
                previousIdBytes = fs.readFileSync(dest);
              rename(src, dest);
              idPublished = true;
              if (fault === "write_authority_lost_after_id") mayWrite = false;
              return;
            }
          }
          if (
            fault === "unconfirmed_host" &&
            dest === f.record &&
            JSON.parse(fs.readFileSync(src, "utf8")).record?.phase ===
              "terminal"
          )
            throw Error("synthetic_host_recovery_publication_unconfirmed");
          rename(src, dest);
        },
      );
      const successful = fault === "none" || fault === "known_id";
      try {
        const result = await recover();
        assert.equal(result?.status, successful ? "recovered" : "blocked");
        assert.equal(result.technicalRecoveryCompleted, successful);
        assert.equal(result.taskRecoveryCompleted, false);
        assert.equal(
          removals,
          [
            "unconfirmed_id",
            "unreadable_id_after_publication",
            "stale_id_after_publication",
            "unconfirmed_read_unlock_after_id",
            "management_replaced_after_id",
            "write_denied_before_recovery",
            "write_authority_lost_after_id",
            "cancelled_before_resource_effect",
            "unconfirmed_process",
            "unconfirmed_config",
          ].includes(fault)
            ? 0
            : 1,
        );
        if (fault === "unreadable_id_after_publication") {
          assert.equal(idPublished, true);
          assert.ok(readBackFailures > 0);
          assert.equal(result.recoveryId, f.recoveryId);
          assert.equal(fs.existsSync(f.owned.root), true);
          assert.deepEqual(f.observeDispatch(), before);
        }
        if (fault === "stale_id_after_publication") {
          assert.equal(restoredStaleReadback, true);
          assert.ok(staleReads > 0);
          assert.equal(admittedDiscoveries, 0);
          assert.ok(identificationFailure instanceof Error);
          assert.equal(
            identificationFailure.message,
            "work_docker_resource_checkpoint_unconfirmed",
          );
          assert.deepEqual(fs.readFileSync(f.docker), previousIdBytes);
          const stale = f.plan();
          assert.equal(stale?.step, "resources");
          assert.equal(stale.pending, null);
          assert.equal(
            stale.operation.resources?.snapshot.resources.find(
              (resource) => resource.key === key,
            )?.identity.dockerId,
            null,
          );
          assert.equal(result.recoveryId, f.recoveryId);
          assert.equal(fs.existsSync(f.owned.root), true);
        }
        if (fault === "unconfirmed_read_unlock_after_id") {
          assert.equal(postPublicationUnlocks, 2);
          assert.ok(readsUnderNextLock > 0);
          assert.equal(result.recoveryId, f.recoveryId);
          const failure = discloseWorkDockerRetention(f.root, result);
          assert.equal(failure?.recoveryId, f.recoveryId);
          assert.equal(failure.publication, "not_issued");
          assert.equal(failure.locks.length, 1);
          assert.ok(failure.locks[0]?.generation);
          assert.equal(fs.lstatSync(f.owned.root).isDirectory(), true);
        }
        if (fault === "management_replaced_after_id") {
          assert.equal(managementReplaced, true);
          assert.equal(replacedManagementCurrent, false);
          assert.equal(result.recoveryId, f.recoveryId);
          assert.equal(fs.lstatSync(parked).isDirectory(), true);
          assert.equal(fs.lstatSync(management).isDirectory(), true);
        }
        if (fault === "write_authority_lost_after_id") {
          assert.equal(idPublished, true);
          assert.equal(mayWrite, false);
          assert.equal(result.recoveryId, f.recoveryId);
          assert.equal(fs.existsSync(f.owned.root), true);
          assert.deepEqual(f.observeDispatch(), before);
        }
        if (fault === "write_denied_before_recovery") {
          assert.equal(invocations, 0);
          assert.equal(recordPublications, 0);
          assert.deepEqual(fs.readFileSync(f.docker), docker);
          assert.deepEqual(fs.readFileSync(f.record), host);
          assert.equal(fs.lstatSync(management).isDirectory(), true);
          assert.deepEqual(f.observeDispatch(), before);
          assert.equal(result.recoveryId, f.recoveryId);
        }
        if (fault === "cancelled_before_resource_effect") {
          assert.equal(invocations, 1);
          assert.equal(discoveries, 0);
          assert.equal(result.recoveryId, f.recoveryId);
          assert.equal(f.plan()?.step, "resources");
        }
        if (fault === "unconfirmed_process" || fault === "unconfirmed_config") {
          assert.equal(result.reason, "work_docker_technical_home_unconfirmed");
          assert.equal(result.recoveryId, f.recoveryId);
          assert.equal((await recover())?.status, "blocked");
          assert.equal(invocations, 1);
        }
      } finally {
        fail.mock.restore();
        refuseReadBack.mock.restore();
        refuseReaderUnlock.mock.restore();
        mayWrite = true;
        if (managementReplaced) {
          fs.rmdirSync(management);
          fs.renameSync(parked, management);
        }
      }
      if (
        fault === "unreadable_id_after_publication" ||
        fault === "management_replaced_after_id" ||
        fault === "write_authority_lost_after_id"
      ) {
        const plan = f.plan();
        assert.equal(plan?.step, "resources");
        assert.equal(plan.pending, null);
        assert.equal(
          plan.operation.resources?.snapshot.resources.find(
            (resource) => resource.key === key,
          )?.identity.dockerId,
          dockerId,
        );
        const repeated = await recover();
        assert.equal(repeated?.status, "recovered");
        assert.equal(repeated.recoveryId, f.recoveryId);
        assert.equal(discoveries, 1);
        assert.equal(removals, 1);
      }
      if (fault === "known_id") assert.equal(discoveries, 0);
      if (fault === "unconfirmed_id") {
        const plan = f.plan();
        assert.equal(plan?.step, "resources");
        assert.equal(plan.pending, "identified");
        assert.equal((await recover())?.status, "recovered");
        assert.equal(removals, 1);
      }
      if (fault === "stale_id_after_publication") {
        assert.equal((await recover())?.status, "recovered");
        assert.equal(discoveries, 2);
        assert.equal(admittedDiscoveries, 1);
        assert.equal(removals, 1);
      }
      if (fault === "unconfirmed_release") {
        assert.equal(f.plan()?.pending, "release");
        assert.equal(fs.existsSync(f.owned.root), true);
        assert.equal((await recover())?.status, "recovered");
        assert.equal(reads, 1);
        assert.equal(invocations, 1);
      }
      if (fault === "unconfirmed_complete") {
        assert.equal(f.plan()?.step, "issued_complete");
        assert.equal(f.plan()?.pending, "complete");
        assert.equal(fs.existsSync(f.owned.root), false);
        const pending = fs.readFileSync(`${f.docker}.pending`);
        const parent = path.dirname(f.owned.root);
        const originalParent = `${parent}.fixture-saved`;
        fs.renameSync(parent, originalParent);
        try {
          assert.equal((await recover())?.status, "blocked");
          fs.mkdirSync(parent);
          try {
            assert.equal((await recover())?.status, "blocked");
          } finally {
            fs.rmdirSync(parent);
          }
          assert.deepEqual(fs.readFileSync(`${f.docker}.pending`), pending);
        } finally {
          fs.renameSync(originalParent, parent);
        }
        assert.equal((await recover())?.status, "recovered");
        assert.equal(reads, 0);
        assert.equal(invocations, 1);
      }
      if (fault === "unconfirmed_host") {
        assert.ok(closedPeer);
        const terminal = f.plan();
        assert.equal(terminal?.step, "host_terminal_pending");
        assert.equal(terminal.completion.step, "issued_complete");
        const pending = fs.readFileSync(`${f.record}.pending`);
        const previous = fs.readFileSync(f.record);
        const dockerReleased = fs.readFileSync(f.docker);
        const protectedInputs = hostPublicationFaultPreload("observe_replay", {
          root: f.owned.root,
          record: f.record,
          locks: [],
          protectedFiles: [
            f.docker,
            `${f.docker}.pending`,
            closedPeer.file,
            `${closedPeer.file}.pending`,
          ],
        });
        assert.notEqual(
          f.run(f.recoveryId, process.env, "inspect", protectedInputs).code,
          0,
        );
        assert.deepEqual(fs.readFileSync(f.record), previous);
        assert.deepEqual(fs.readFileSync(`${f.record}.pending`), pending);
        assert.deepEqual(fs.readFileSync(f.docker), dockerReleased);
        for (const foreign of [
          closedPeer.make(f.attempt.attemptId, false),
          closedPeer.make("foreign-attempt", true),
        ]) {
          fs.writeFileSync(closedPeer.file, foreign);
          assert.equal(f.runDocker(protectedInputs).result.status, "blocked");
          assert.deepEqual(fs.readFileSync(f.record), previous);
          assert.deepEqual(fs.readFileSync(`${f.record}.pending`), pending);
          assert.deepEqual(fs.readFileSync(closedPeer.file), foreign);
        }
        fs.writeFileSync(closedPeer.file, closedPeer.saved);
        const peerPending = `${closedPeer.file}.pending`;
        fs.writeFileSync(peerPending, closedPeer.saved, { flag: "wx" });
        assert.equal(f.runDocker(protectedInputs).result.status, "blocked");
        assert.deepEqual(fs.readFileSync(closedPeer.file), closedPeer.saved);
        assert.deepEqual(fs.readFileSync(peerPending), closedPeer.saved);
        assert.deepEqual(fs.readFileSync(f.record), previous);
        assert.deepEqual(fs.readFileSync(`${f.record}.pending`), pending);
        fs.unlinkSync(peerPending);
        const recovered = f.runDocker(
          hostPublicationFaultPreload("confirm_terminal", {
            root: f.owned.root,
            record: f.record,
            locks: [],
            protectedFiles: [closedPeer.file, peerPending],
          }),
        );
        assert.equal(
          recovered.result.status,
          "recovered",
          JSON.stringify(recovered),
        );
        assert.equal(recovered.result.recoveryId, f.recoveryId);
        assert.equal(recovered.result.technicalRecoveryCompleted, true);
        assert.equal(recovered.result.taskRecoveryCompleted, false);
        assert.deepEqual(fs.readFileSync(f.record), pending);
        assert.throws(() => fs.lstatSync(`${f.record}.pending`), {
          code: "ENOENT",
        });
        const finished = fs.readFileSync(f.docker);
        assert.equal(f.plan()?.step, "issued_finished");
        assert.deepEqual(f.runDocker(protectedInputs), recovered);
        assert.deepEqual(fs.readFileSync(f.docker), finished);
        assert.deepEqual(fs.readFileSync(closedPeer.file), closedPeer.saved);
        assert.equal(invocations, 1);
        assert.equal(fs.existsSync(f.owned.root), false);
      } else if (
        fault === "unconfirmed_process" ||
        fault === "unconfirmed_config" ||
        fault === "unconfirmed_read_unlock_after_id" ||
        fault === "write_denied_before_recovery" ||
        fault === "cancelled_before_resource_effect"
      ) {
        assert.deepEqual(fs.readFileSync(f.record), host);
        assert.equal(fs.existsSync(f.owned.root), true);
      } else {
        assert.equal(f.plan()?.step, "issued_finished");
        assert.equal(fs.existsSync(f.owned.root), false);
        const bytes = fs.readFileSync(f.docker);
        assert.equal((await recover())?.status, "recovered");
        assert.deepEqual(fs.readFileSync(f.docker), bytes);
        if (successful) {
          assert.equal(f.runDocker().result.technicalRecoveryCompleted, true);
          assert.deepEqual(fs.readFileSync(f.docker), bytes);
        }
      }
      assert.deepEqual(
        settleWorkDockerRecovery(
          recoveryStorageInput(f.repository),
          f.recoveryId,
          f.repository.revalidate,
        ),
        { status: "blocked", reason: "work_docker_terminal_unconfirmed" },
      );
      assert.deepEqual(f.observeDispatch(), before);
      assert.equal(f.handoff.launch.assertLive(), true);
      f.handoff.settle({ cleanup: "unconfirmed" });
    });
});

/** 別プロセスの技術回復も元のIDと資源ごとの回収事実に従う。 @trace ERB-IT-004 */
test("分割Dockerの部分回収は別プロセスで未回収の資源だけを片付ける", async (t) => {
  if (process.platform !== "win32")
    return t.skip("WindowsのProvider Homeを使用");
  const f = await prepareUnissuedDockerRecoveryFixture(t);
  const start = f.plan();
  assert.equal(start?.step, "disable");
  const provider = "create_provider";
  const proxy = "create_proxy";
  const book = createResourceBookFixture(
    createResourceOperationFixture().identity.ownershipLabel,
    "planned",
    [
      "create_subscription_auth_probe",
      provider,
      proxy,
      "create_internal_network",
      "create_egress_network",
    ],
  );
  let snapshot = book.snapshot;
  let version = start.version;
  for (const [key, dockerId] of [
    [provider, "e".repeat(64)],
    [proxy, "f".repeat(64)],
  ] as const) {
    for (const event of ["submission", "receipt"] as const) {
      if (event === "receipt")
        snapshot = {
          resources: snapshot.resources.map((row) =>
            row.key === key
              ? {
                  ...row,
                  request: "issued",
                  identity: { ...row.identity, dockerId },
                }
              : row,
          ),
        };
      const written = saveDockerOperationCheckpoint(
        {
          observeRepository: () => ({
            root: { directory: f.fixture.root },
            purpose: "execution",
            operationId: start.operationId,
            revalidate: f.repository.revalidate,
          }),
        },
        f.recoveryId,
        version,
        {
          kind: "resource",
          value: { key, event, snapshot, cleanup: book.cleanup },
        },
      );
      assert.equal(written.status, "saved");
      version = written.version;
    }
  }
  assert.equal(await f.releaseHost(), true);
  const workBefore = f.observeDispatch();
  const worker = `
import assert from "node:assert/strict";
import { mock } from "node:test";
const [phase, recoveryId, management] = process.argv.slice(1);
const provider = ${JSON.stringify(provider)};
const proxy = ${JSON.stringify(proxy)};
const removed = [];
let cleanups = 0;
const reject = () => assert.fail("unexpected recovery operation");
mock.module(${JSON.stringify(import.meta.resolve("@qual-lab/crdd-executor"))}, { exports: {
  createExecutor: reject,
  inspectResources: reject,
  readReleasedAttemptReviewSummary: reject,
  // 回復の再送は、通常の試行開始と違ってDesktopを起動しない。
  startDockerEnvironment: reject,
  restartDockerEnvironment: reject,
  verifyAttemptHomeRelease: reject,
  verifyAttemptResourcesClosed: reject,
  verifyReleasedAttemptCompletion: reject,
  cleanupResources(target, _settings, callbacks) {
    cleanups++;
    assert.equal(target.managementDirectory, management);
    assert.deepEqual(target.previouslyAbsent, phase === "resume" ? [provider] : []);
    assert.deepEqual(target.resources.resources.filter(row => row.request === "issued")
      .map(row => [row.key, row.identity.dockerId]), [[provider, "e".repeat(64)], [proxy, "f".repeat(64)]]);
    return { cancel: reject, completion: (async () => {
      assert.equal(callbacks.isCleanupCurrent(), true);
      const absent = new Set(target.previouslyAbsent);
      for (const key of target.cleanupOrder) {
        if ((key !== provider && key !== proxy) || absent.has(key)) continue;
        if (phase === "partial" && key === proxy) break;
        removed.push(key);
        absent.add(key);
      }
      callbacks.onResourcesClosed(target.resources, target.resources.resources.map(({key, request}) => ({
        key, observation: request === "not_issued" ? "not_requested" : absent.has(key) ? "absent" : "unknown",
      })));
      return {
        processTerminationConfirmed: true,
        cleanup: { configCleanupConfirmed: true, confirmed: phase === "resume" },
        notificationDeliveryConfirmed: true,
        callbackRegistrationReleased: true,
        cancellationRequested: false,
      };
    })() };
  },
} });
const { getRepository } = await import(${JSON.stringify(import.meta.resolve("@qual-lab/crdd-version-control"))});
const { recoverExecution } = await import(${JSON.stringify(import.meta.resolve("../../src/api.ts"))});
const repository = getRepository(process.cwd());
assert.equal(repository.status, "completed");
const result = await recoverExecution({ recoveryId }, { rootCapability: repository.capability }, new AbortController().signal);
assert.equal(cleanups, 1);
process.stdout.write(JSON.stringify({ pid: process.pid, result, removed }));`;
  const run = (phase: "partial" | "resume") => {
    const child = spawnSync(
      process.execPath,
      [
        "--experimental-test-module-mocks",
        "--input-type=module",
        "--eval",
        worker,
        phase,
        f.recoveryId,
        path.join(f.owned.root, "management"),
      ],
      {
        cwd: f.fixture.root,
        env: {
          ...process.env,
          LOCALAPPDATA: path.join(f.area, "fixture-profile"),
        },
        encoding: "utf8",
        windowsHide: true,
        timeout: 30_000,
      },
    );
    assert.ifError(child.error);
    assert.equal(child.signal, null);
    assert.equal(child.status, 0, child.stderr);
    return JSON.parse(child.stdout);
  };
  const checkpoints = () => {
    const recorded = readWorkDockerRecovery(
      recoveryStorageInput(f.repository),
      f.recoveryId,
    );
    assert.equal(recorded.status, "recorded");
    const rows = recorded.record.resources?.checkpoints;
    assert.ok(rows);
    return rows;
  };
  const first = run("partial");
  assert.notEqual(first.pid, process.pid);
  assert.equal(first.result.status, "blocked");
  assert.equal(first.result.recoveryId, f.recoveryId);
  assert.equal(first.result.taskRecoveryCompleted, false);
  assert.deepEqual(first.removed, [provider]);
  const partial = checkpoints();
  const removedProvider = partial.find(({ key }) => key === provider);
  assert.equal(removedProvider?.observation, "absent");
  assert.ok(removedProvider.absenceEvidenceSha256);
  assert.equal(
    partial.find(({ key }) => key === proxy)?.observation,
    "unknown",
  );
  assert.equal(fs.existsSync(f.owned.root), true);
  assert.deepEqual(f.observeDispatch(), workBefore);
  const second = run("resume");
  assert.notEqual(second.pid, first.pid);
  assert.equal(
    second.result.status,
    "recovered",
    JSON.stringify(second.result),
  );
  assert.equal(second.result.recoveryId, f.recoveryId);
  assert.equal(second.result.technicalRecoveryCompleted, true);
  assert.equal(second.result.taskRecoveryCompleted, false);
  assert.deepEqual(second.removed, [proxy]);
  const settled = checkpoints();
  assert.deepEqual(
    settled.find(({ key }) => key === provider),
    removedProvider,
  );
  assert.equal(settled.find(({ key }) => key === proxy)?.observation, "absent");
  assert.throws(() => fs.lstatSync(f.owned.root), { code: "ENOENT" });
  assert.deepEqual(f.observeDispatch(), workBefore);
  assert.equal(f.handoff.launch.assertLive(), true);
  f.handoff.settle({ cleanup: "unconfirmed" });
});

/** 保存済みの不存在は守るが、今回の回収完了は専用観測で判定する。 @trace ERB-IT-004 */
test("分割Docker資源回復は認証の保存済み不存在を保全して今回も専用観測する", async (t) => {
  if (process.platform !== "win32")
    return t.skip("WindowsのProvider Homeを使用");
  const f = await prepareUnissuedDockerRecoveryFixture(t);
  const starting = f.plan();
  assert.equal(starting?.step, "disable");
  const key = "create_subscription_auth_probe";
  const book = createResourceBookFixture(
    createResourceOperationFixture().identity.ownershipLabel,
    "planned",
    [
      key,
      "create_provider",
      "create_proxy",
      "create_internal_network",
      "create_egress_network",
    ],
  );
  const published = saveDockerOperationCheckpoint(
    {
      observeRepository: () => ({
        root: { directory: f.fixture.root },
        purpose: "execution",
        operationId: starting.operationId,
        revalidate: f.repository.revalidate,
      }),
    },
    f.recoveryId,
    starting.version,
    {
      kind: "resource",
      value: {
        key,
        event: "submission",
        snapshot: book.snapshot,
        cleanup: book.cleanup,
      },
    },
  );
  assert.equal(published.status, "saved");
  const stored = JSON.parse(fs.readFileSync(f.docker, "utf8"));
  const resources = published.record.operation.resources;
  assert.ok(resources);
  fs.writeFileSync(
    f.docker,
    `${JSON.stringify(
      {
        ...stored,
        revision: stored.revision + 1,
        operation: {
          ...stored.operation,
          phase: "settling",
          execution: { ...stored.operation.execution, ownerEffect: "disabled" },
          dockerRestart: createSettledRestartFixture(
            published.record.operation,
          ),
          resources: {
            ...resources,
            snapshot: {
              resources: resources.snapshot.resources.map((row) =>
                row.key === key ? { ...row, request: "unknown" } : row,
              ),
            },
          },
        },
      },
      null,
      2,
    )}\n`,
  );
  const before = f.plan();
  assert.equal(before?.step, "resources");
  assert.equal(before.authenticationClosureAllowed, true);
  assert.equal(await f.releaseHost(), true);
  let attempts = 0;
  let inspections = 0;
  const driver: WorkDockerResourceRecoveryDriver = {
    async cleanup({ operation, closed }) {
      attempts++;
      assert.ok(operation.resources);
      closed(
        operation.resources.snapshot,
        book.checkpoints.map((row) => ({
          key: row.key,
          observation: row.key === key ? "absent" : "not_requested",
        })),
      );
      return {
        processTerminated: true,
        configCleanupConfirmed: true,
        confirmed: true,
        observationsConfirmed: true,
      };
    },
    inspectAuthentication() {
      inspections++;
      return {
        configCleanupConfirmed: true,
        observations: [
          { round: 1, name: "absent", name_label: "absent" },
          { round: 2, name: "absent", name_label: "absent" },
        ],
      };
    },
    inspectClosed() {
      inspections++;
      return { configCleanupConfirmed: inspections !== 3, confirmed: false };
    },
  };
  const recover = () =>
    recoverWorkDocker(
      f.repository,
      f.recoveryId,
      f.homeDirectory,
      new AbortController().signal,
      f.repository.revalidate,
      driver,
    );
  const rename = fs.renameSync;
  const fail = t.mock.method(
    fs,
    "renameSync",
    (src: fs.PathLike, dest: fs.PathLike) => {
      if (
        dest === f.docker &&
        JSON.parse(fs.readFileSync(src, "utf8")).recoveryWrite?.kind ===
          "release"
      )
        throw Error("synthetic_release_unconfirmed");
      rename(src, dest);
    },
  );
  try {
    assert.equal(
      (await recover())?.reason,
      "work_docker_technical_resources_unconfirmed",
    );
  } finally {
    fail.mock.restore();
  }
  const observed = f.plan();
  assert.equal(observed?.step, "resources");
  assert.equal(observed.pending, "release");
  const saved = observed.operation.resources?.checkpoints.find(
    (row) => row.key === key,
  );
  assert.equal(saved?.observation, "absent");
  assert.ok(saved.absenceEvidenceSha256);
  const stable = fs.readFileSync(f.docker);
  assert.equal(
    (await recover())?.reason,
    "work_docker_technical_resources_unconfirmed",
  );
  assert.equal(inspections, 2);
  assert.deepEqual(fs.readFileSync(f.docker), stable);
  const uncertain = await recover();
  assert.equal(uncertain?.reason, "work_docker_technical_home_unconfirmed");
  assert.equal(uncertain?.recoveryId, f.recoveryId);
  assert.equal((await recover())?.status, "blocked");
  assert.deepEqual(fs.readFileSync(f.docker), stable);
  assert.equal(inspections, 3);
  assert.equal(attempts, 1);
  f.handoff.settle({ cleanup: "unconfirmed" });
});

/** 資源の発行前・未発行の技術回復は、Hostを整理してもDocker資源処置を呼ばない。 @trace ERB-IT-004 */
test("分割Docker未発行の回復は資源処置を発行しない", async (t) => {
  if (process.platform !== "win32")
    return t.skip("WindowsのProvider Homeを使用");
  for (const mode of [
    "before_intent",
    "intent_not_issued",
    "mixed_unknown",
    "mixed_known",
  ] as const) {
    await t.test(mode, async (t) => {
      const f = await prepareUnissuedDockerRecoveryFixture(t);
      const plan = f.plan();
      assert.equal(plan?.step, "disable");
      if (mode !== "before_intent") {
        const key = "create_provider";
        const access = {
          observeRepository: () => ({
            root: { directory: f.fixture.root },
            purpose: "execution",
            operationId: plan.operationId,
            revalidate: f.repository.revalidate,
          }),
        };
        const label = createResourceOperationFixture().identity.ownershipLabel;
        const secondKey = "create_proxy";
        const book = createResourceBookFixture(label, "planned", [
          "create_subscription_auth_probe",
          key,
          secondKey,
          "create_internal_network",
          "create_egress_network",
        ]);
        const begun = saveDockerOperationCheckpoint(
          access,
          f.recoveryId,
          plan.version,
          {
            kind: "resource",
            value: {
              key,
              event: "submission",
              snapshot: book.snapshot,
              cleanup: book.cleanup,
            },
          },
        );
        assert.equal(begun.status, "saved");
        const ended = saveDockerOperationNotIssued(
          access,
          f.recoveryId,
          begun.version,
          key,
        );
        assert.equal(ended.status, "saved");
        assert.equal(f.plan()?.step, "disable");
        if (mode === "mixed_unknown" || mode === "mixed_known") {
          const savedBook = ended.record.operation.resources;
          assert.ok(savedBook);
          const second = saveDockerOperationCheckpoint(
            access,
            f.recoveryId,
            ended.version,
            {
              kind: "resource",
              value: {
                key: secondKey,
                event: "submission",
                snapshot: savedBook.snapshot,
                cleanup: savedBook.cleanup,
              },
            },
          );
          assert.equal(second.status, "saved");
          if (mode === "mixed_known") {
            const pendingBook = second.record.operation.resources;
            assert.ok(pendingBook);
            const received = saveDockerOperationCheckpoint(
              access,
              f.recoveryId,
              second.version,
              {
                kind: "resource",
                value: {
                  key: secondKey,
                  event: "receipt",
                  snapshot: {
                    resources: pendingBook.snapshot.resources.map((resource) =>
                      resource.key === secondKey
                        ? {
                            ...resource,
                            request: "issued",
                            identity: {
                              ...resource.identity,
                              dockerId: "e".repeat(64),
                            },
                          }
                        : resource,
                    ),
                  },
                  cleanup: pendingBook.cleanup,
                },
              },
            );
            assert.equal(received.status, "saved");
          }
          assert.equal(f.plan()?.step, "resources");
          assert.equal(await f.releaseHost(), true);
          f.handoff.settle({ cleanup: "unconfirmed" });
          return;
        }
      }
      assert.equal(await f.releaseHost(), true);
      const dispatch = f.observeDispatch();
      const originalResources = JSON.parse(fs.readFileSync(f.docker, "utf8"))
        .operation.resources;
      const forbidden = () => assert.fail("未発行の資源を観測・回収しない");
      const recover = () =>
        recoverWorkDocker(
          f.repository,
          f.recoveryId,
          f.homeDirectory,
          new AbortController().signal,
          f.repository.revalidate,
          {
            cleanup: forbidden,
            inspectAuthentication: forbidden,
            inspectClosed: forbidden,
          },
        );
      const result = await recover();
      assert.equal(result?.status, "recovered");
      assert.equal(result.recoveryId, f.recoveryId);
      assert.equal(f.plan()?.step, "finished");
      const terminalBytes = fs.readFileSync(f.docker);
      assert.deepEqual(
        JSON.parse(terminalBytes.toString("utf8")).operation.resources,
        originalResources,
      );
      assert.deepEqual(await recover(), result);
      assert.deepEqual(fs.readFileSync(f.docker), terminalBytes);
      const reported = f.runDocker();
      assert.equal(reported.result.status, "recovered");
      assert.equal(reported.result.recoveryId, f.recoveryId);
      assert.equal(reported.result.technicalRecoveryCompleted, true);
      assert.equal(reported.result.taskRecoveryCompleted, false);
      assert.deepEqual(fs.readFileSync(f.docker), terminalBytes);
      assert.deepEqual(f.observeDispatch(), dispatch);
      assert.equal(f.handoff.launch.assertLive(), true);
      assert.equal(f.finishFixture().status, "settled");
    });
  }
});

/** CLIの技術回収はHostとHomeの排他に従い、Taskの結果と実行枠を変えない。 @trace ERB-IT-004 */
test("分割Docker未発行回復CLIは元のHostだけを片付けて同じ回復IDで再確認できる", async (t) => {
  if (process.platform !== "win32")
    return t.skip("WindowsのProvider Homeを使用");
  const f = await prepareUnissuedDockerRecoveryFixture(t);
  const host = fs.readFileSync(f.record);
  const docker = fs.readFileSync(f.docker);
  const dispatch = f.observeDispatch();
  assert.equal(f.plan()?.step, "disable");
  assert.equal(f.runDocker().result.status, "blocked");
  assert.equal(await f.releaseHost(), true);
  const home = f.lockHome();
  assert.equal(home.status, "acquired");
  try {
    assert.equal(
      f.runDocker().result.reason,
      "work_docker_technical_home_unavailable",
    );
  } finally {
    assert.equal(home.lock.release(), true);
  }
  assert.equal(
    (await f.recoverInProcess(AbortSignal.abort())).status,
    "blocked",
  );
  assert.deepEqual(fs.readFileSync(f.record), host);
  assert.deepEqual(fs.readFileSync(f.docker), docker);
  assert.equal(fs.existsSync(f.owned.root), true);
  const recovered = f.runDocker();
  assert.equal(recovered.result.status, "recovered", JSON.stringify(recovered));
  assert.equal(recovered.result.technicalRecoveryCompleted, true);
  assert.equal(recovered.result.taskRecoveryCompleted, false);
  assert.equal(recovered.result.recoveryId, f.recoveryId);
  assert.equal(recovered.code, 0);
  assert.equal(fs.existsSync(f.owned.root), false);
  assert.equal(f.plan()?.step, "finished");
  const terminal = [fs.readFileSync(f.record), fs.readFileSync(f.docker)];
  assert.deepEqual(f.runDocker(), recovered);
  assert.deepEqual(
    [fs.readFileSync(f.record), fs.readFileSync(f.docker)],
    terminal,
  );
  assert.deepEqual(f.observeDispatch(), dispatch);
  assert.equal(f.handoff.launch.assertLive(), true);
  assert.equal(f.finishFixture().status, "settled");
});

/** 履歴・保持設定の内容によらず、元の技術記録と資源だけで回復を確定する。 @trace ERB-IT-004 */
test("分割Docker回復は履歴や保持設定を参照せず同じ技術記録で終端する", async (t) => {
  if (process.platform !== "win32")
    return t.skip("WindowsのProvider Homeを使用");
  const f = await prepareUnissuedDockerRecoveryFixture(t);
  const dispatch = f.observeDispatch();
  const configs = path.join(f.area, "config");
  const history = path.join(f.area, "history");
  const files = [
    path.join(configs, "coordinator.json"),
    path.join(history, "fixture-operation.json"),
  ];
  const bytes = Buffer.from(
    "fixture: no usable history or retention setting\n",
  );
  for (const file of files) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
  }
  assert.equal(await f.releaseHost(), true);
  const opens = t.mock.method(fs, "openSync");
  const reads = t.mock.method(fs, "readFileSync");
  const directories = t.mock.method(fs, "readdirSync");
  const observed = async () => {
    try {
      const result = await f.recoverInProcess();
      const calls = [
        ...opens.mock.calls,
        ...reads.mock.calls,
        ...directories.mock.calls,
      ];
      assert.deepEqual(
        calls
          .map(({ arguments: [target] }) => String(target))
          .filter(
            (target) =>
              files.includes(target) ||
              target === history ||
              target.startsWith(history + path.sep),
          ),
        [],
      );
      return result;
    } finally {
      opens.mock.restore();
      reads.mock.restore();
      directories.mock.restore();
    }
  };
  const recovered = await observed();
  assert.equal(recovered.status, "recovered", JSON.stringify(recovered));
  assert.equal(recovered.recoveryId, f.recoveryId);
  assert.ok(
    "technicalRecoveryCompleted" in recovered &&
      "taskRecoveryCompleted" in recovered,
  );
  assert.equal(recovered.technicalRecoveryCompleted, true);
  assert.equal(recovered.taskRecoveryCompleted, false);
  assert.equal(fs.existsSync(f.owned.root), false);
  assert.equal(f.plan()?.step, "finished");
  assert.deepEqual(f.observeDispatch(), dispatch);
  assert.equal(f.handoff.launch.assertLive(), true);
  const terminal = [fs.readFileSync(f.record), fs.readFileSync(f.docker)];
  const replay = f.runDocker().result;
  assert.equal(replay.status, "recovered");
  assert.equal(replay.recoveryId, f.recoveryId);
  assert.deepEqual(
    [fs.readFileSync(f.record), fs.readFileSync(f.docker)],
    terminal,
  );
  assert.deepEqual(f.observeDispatch(), dispatch);
  assert.equal(f.handoff.launch.assertLive(), true);
  for (const file of files) assert.deepEqual(fs.readFileSync(file), bytes);
  assert.deepEqual(fs.readdirSync(history), ["fixture-operation.json"]);
  assert.equal(f.finishFixture().status, "settled");
});

/** 未確定の再起動を、実際の発行直前と同じ順で元操作に保存する。 @trace ERB-IT-004 */
function saveFixtureRestartRequest(
  f: Pick<
    Awaited<ReturnType<typeof prepareUnissuedDockerRecoveryFixture>>,
    "repository" | "recoveryId"
  >,
) {
  const storage = recoveryStorageInput(f.repository);
  const { recoveryId } = f;
  const initial = inspectWorkDockerRestartScope(storage, recoveryId);
  assert.equal(initial.status, "observed");
  let scope = initial;
  for (const request of ["not_issued", "unknown"] as const) {
    const saved = saveWorkDockerRestartCheckpoint(
      storage,
      recoveryId,
      scope,
      {
        requestId: initial.requestId,
        scopeSha256: initial.scopeSha256,
        request,
        cleanup: request === "not_issued" ? "not_required" : "pending",
        result: null,
      },
      () => true,
    );
    assert.ok(saved.status === "saved" && saved.scope);
    scope = saved.scope;
  }
  return { storage, recoveryId, initial, scope };
}

/** 再起動の既知結果を、分割保存の実Writerで元操作に固定する。 @trace ERB-IT-004 */
function saveFixtureRestartResult(
  f: Pick<
    Awaited<ReturnType<typeof prepareUnissuedDockerRecoveryFixture>>,
    "repository" | "recoveryId" | "plan"
  >,
  resultRequest: "not_issued" | "issued" | "confirmed",
  request = saveFixtureRestartRequest(f),
) {
  const { storage, recoveryId, initial, scope: submittedScope } = request;
  let scope = submittedScope;
  for (const request of [
    ...(resultRequest === "not_issued" ? [] : (["issued"] as const)),
    ...(resultRequest === "confirmed" ? (["confirmed"] as const) : []),
  ]) {
    const saved = saveWorkDockerRestartCheckpoint(
      storage,
      recoveryId,
      scope,
      {
        requestId: initial.requestId,
        scopeSha256: initial.scopeSha256,
        request,
        cleanup: "pending",
        result: null,
      },
      () => true,
    );
    assert.ok(saved.status === "saved" && saved.scope);
    scope = saved.scope;
  }
  assert.equal(f.plan(), null);
  const checkpoint = {
    requestId: initial.requestId,
    scopeSha256: initial.scopeSha256,
    request: resultRequest === "not_issued" ? "unknown" : resultRequest,
    cleanup: "confirmed",
    result: {
      status: resultRequest === "confirmed" ? "completed" : "blocked",
      request: resultRequest,
      effectOutcomeUnknown: false,
      reason:
        resultRequest === "confirmed"
          ? "docker_restart_completed"
          : resultRequest === "issued"
            ? "docker_restart_start_unconfirmed"
            : "docker_restart_stop_unconfirmed",
    },
  } as const;
  assert.equal(
    saveWorkDockerRestartCheckpoint(
      storage,
      recoveryId,
      scope,
      checkpoint,
      () => true,
    ).status,
    "saved",
  );
  return checkpoint;
}

/** 実Ownerの停止後に、同じ認証資源の不存在だけを閉じた代役で返す。 @trace ERB-IT-004 */
function stoppedAuthRecoveryPreload(allowEffect: boolean) {
  return `data:text/javascript,${encodeURIComponent(`
import ${JSON.stringify(workRecoveryIsolationPreload)};
import assert from 'node:assert/strict';
import { mock } from 'node:test';
const executorURL = ${JSON.stringify(import.meta.resolve("@qual-lab/crdd-executor"))};
const executor = await import(executorURL);
const key = 'create_subscription_auth_probe';
const allowEffect = ${JSON.stringify(allowEffect)};
const requireEffect = () => {
  if (allowEffect) return;
  process.stderr.write('fixture_recovery_forbidden:auth_resource_effect\\n');
  throw Error('fixture_recovery_forbidden');
};
let cleanupCalls = 0;
let inspectionCalls = 0;
let original;
mock.module(executorURL, { namedExports: { ...executor,
  cleanupResources(target, _settings, callbacks) {
    requireEffect();
    assert.equal(++cleanupCalls, 1);
    const { resources } = target.resources;
    assert.equal(resources.length, 5);
    original = resources.find(row => row.key === key);
    assert.ok(original);
    assert.equal(original.identity.dockerId, null);
    assert.equal(original.request, 'unknown');
    assert.ok(resources.every(row => row === original || row.request === 'not_issued'));
    return { cancel: () => assert.fail('unexpected cancel'), completion: (async () => {
      assert.equal(callbacks.isCleanupCurrent(), true);
      callbacks.onResourcesClosed(target.resources, resources.map(row => ({
        key: row.key, observation: row.key === key ? 'absent' : 'not_requested',
      })));
      return { processTerminationConfirmed: true, cleanup: { configCleanupConfirmed: true, confirmed: false },
        notificationDeliveryConfirmed: true, callbackRegistrationReleased: true, cancellationRequested: false };
    })() };
  },
  inspectResources(target, _settings, options) {
    requireEffect();
    assert.equal(cleanupCalls, 1);
    assert.equal(++inspectionCalls, 1);
    assert.deepEqual(target.resources.resources, [original]);
    assert.deepEqual(target.cleanupOrder, [key]);
    assert.equal(options.stopOnUnknownAbsence, true);
    assert.equal(options.signal.aborted, false);
    return { status: 'completed', configCleanupConfirmed: true,
      resources: [{ key, dockerId: null, absenceObservations: ['absent', 'absent'], observation: 'absent' }] };
  },
} });`)}`;
}

/** 排他が空いていても未確定の技術処置を終了に変えない。 @trace ERB-IT-004 */
test("再起動の結果が未確定ならHome解放後も公開回復は元Hostと試行を保全する", async (t) => {
  let settled = false;
  const f = await prepareUnissuedDockerRecoveryFixture(t, () => settled);
  assert.equal(await f.releaseHost(), true);
  const home = f.lockHome();
  assert.equal(home.status, "acquired");
  const { directory, name } = home.lock.reference;
  const lock = path.join(directory, name);
  assert.ok(fs.lstatSync(lock).isFile());
  assert.equal(home.lock.release(), true);
  assert.throws(() => fs.lstatSync(lock), { code: "ENOENT" });
  const hostLock = path.join(f.area, "lock", `coordinator.${f.ref}.lock`);
  assert.throws(() => fs.lstatSync(hostLock), { code: "ENOENT" });

  const request = saveFixtureRestartRequest(f);
  const saved = readWorkDockerRecovery(request.storage, f.recoveryId);
  assert.equal(saved.status, "recorded");
  assert.deepEqual(saved.record.dockerRestart, {
    requestId: request.initial.requestId,
    scopeSha256: request.initial.scopeSha256,
    request: "unknown",
    cleanup: "pending",
    result: null,
  });
  assert.equal(f.plan(), null);
  const identity = () => {
    const entry = fs.lstatSync(f.owned.root, { bigint: true });
    return [entry.dev, entry.ino, entry.birthtimeNs];
  };
  const files = [f.record, f.docker];
  const records = files.map((file) => fs.readFileSync(file));
  const host = identity();
  const dispatch = f.observeDispatch();
  for (const [reference, recover] of [
    [
      f.ref,
      () => f.run(f.ref, process.env, "resume", workRecoveryIsolationPreload),
    ],
    [f.recoveryId, () => f.runDocker(workRecoveryIsolationPreload)],
  ] as const) {
    const observed = recover();
    assert.equal(observed.result.status, "blocked", JSON.stringify(observed));
    assert.equal(observed.result.recoveryId, reference);
    if (reference === f.ref)
      assert.equal(observed.result.hostCleanupCompleted, false);
    assert.notEqual(observed.result.technicalRecoveryCompleted, true);
    assert.deepEqual(identity(), host);
    assert.deepEqual(
      files.map((file) => fs.readFileSync(file)),
      records,
    );
    assert.deepEqual(f.observeDispatch(), dispatch);
    assert.equal(f.handoff.launch.assertLive(), true);
    assert.throws(() => fs.lstatSync(lock), { code: "ENOENT" });
    assert.throws(() => fs.lstatSync(hostLock), { code: "ENOENT" });
  }

  // 同じ要求の確定後だけ、元Hostの技術回収を続けられる。
  saveFixtureRestartResult(f, "not_issued", request);
  const recovered = f.runDocker(workRecoveryIsolationPreload).result;
  assert.equal(recovered.status, "recovered", JSON.stringify(recovered));
  assert.equal(recovered.recoveryId, f.recoveryId);
  assert.deepEqual(f.observeDispatch(), dispatch);
  assert.throws(() => fs.lstatSync(f.owned.root), { code: "ENOENT" });
  assert.throws(() => fs.lstatSync(lock), { code: "ENOENT" });
  assert.throws(() => fs.lstatSync(hostLock), { code: "ENOENT" });
  assert.equal(f.finishFixture().status, "settled");
  const launch = f.handoff.launch.reference;
  assert.throws(() => fs.lstatSync(path.join(launch.directory, launch.name)), {
    code: "ENOENT",
  });
  settled = true;
});

/** 再起動結果と、同じ回復参照での技術回収・Taskの終端を区別する。 @trace ERB-IT-004 */
test("再起動の既知結果は元の技術回収を妨げずTaskの終端を作らない", async (t) => {
  for (const resultRequest of ["not_issued", "issued", "confirmed"] as const) {
    await t.test(resultRequest, async (t) => {
      const f = await prepareUnissuedDockerRecoveryFixture(t);
      assert.equal(await f.releaseHost(), true);
      const storage = recoveryStorageInput(f.repository);
      const { recoveryId } = f;
      const checkpoint = saveFixtureRestartResult(f, resultRequest);
      const before = f.observeDispatch();
      assert.equal(f.plan()?.step, "disable");
      const recovered = f.runDocker();
      assert.equal(
        recovered.result.status,
        "recovered",
        JSON.stringify(recovered),
      );
      assert.equal(recovered.result.recoveryId, recoveryId);
      assert.equal(recovered.result.taskRecoveryCompleted, false);
      assert.deepEqual(f.observeDispatch(), before);
      assert.equal(fs.existsSync(f.owned.root), false);
      const observed = readWorkDockerRecovery(storage, recoveryId);
      assert.equal(observed.status, "recorded");
      assert.deepEqual(observed.record.dockerRestart, checkpoint);
      const terminal = fs.readFileSync(f.docker);
      assert.deepEqual(f.runDocker(), recovered);
      assert.deepEqual(fs.readFileSync(f.docker), terminal);
      assert.equal(f.finishFixture().status, "settled");
    });
  }
});

/** 元の発行意図だけが残る認証資源と、同じ確定再起動を用意する。 @trace ERB-IT-004 */
async function prepareUnreceiptedAuthenticationRecovery(
  t: TestContext,
  canCleanup?: () => boolean,
) {
  const f = await prepareUnissuedDockerRecoveryFixture(t, canCleanup);
  const start = f.plan();
  assert.equal(start?.step, "disable");
  const label = createResourceOperationFixture().identity.ownershipLabel;
  assert.ok(f.owned.directories);
  const { resource, request } = prepareAuthCreateRequest(
    f.owned.directories,
    `crdd-auth-${label.slice(-16)}`,
    label,
  );
  const { key } = resource;
  const submission = prepareWorkAuthCreateSubmission(request);
  const { snapshot } = submission.value;
  const beforeSubmission = fs.readFileSync(f.docker);
  assert.equal(
    confirmWorkDockerStartRecord(f.owned, f.registered).status,
    "confirmed",
  );
  // 同じ保存応答でも、書込みを所有する元Hostが違えば使えない。
  assert.equal(persistWorkDockerCheckpoint({}, f.registered, submission), null);
  assert.deepEqual(fs.readFileSync(f.docker), beforeSubmission);
  const intent = persistWorkDockerCheckpoint(f.owned, f.registered, submission);
  assert.equal(intent?.status, "saved");
  assert.equal(
    confirmWorkDockerStartRecord(f.owned, intent).status,
    "confirmed",
  );
  const authority = {
    recoveryId: f.recoveryId,
    hostRecoveryId: f.ref,
    taskId: f.attempt.taskId,
    attemptId: f.attempt.attemptId,
    workspaceId: f.attempt.workspaceId,
    stateSha256: intent.version.payloadSha256,
  };
  const { operation, version } = observeWorkAuthCreateIntent(
    f.repository,
    authority,
  );
  assert.deepEqual(version, intent.version);
  const bytes = fs.readFileSync(f.docker);
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    version.payloadSha256,
  );
  for (const mismatch of [
    { hostRecoveryId: "host-operation.OP-999999" },
    { attemptId: "other-attempt" },
    { stateSha256: "0".repeat(64) },
  ])
    assert.throws(() =>
      observeWorkAuthCreateIntent(f.repository, { ...authority, ...mismatch }),
    );
  assert.deepEqual(fs.readFileSync(f.docker), bytes);
  assert.equal(
    confirmWorkDockerStartRecord(f.owned, f.registered).status,
    "unavailable",
  );
  assert.deepEqual(operation, intent.record.operation);
  const basis = f.plan();
  assert.equal(basis?.step, "resources");
  assert.deepEqual(basis.version, intent.version);
  assert.equal(basis.checkCurrent(), true);
  // 通知は代役だが、照合する本文は現行WriterとReaderが確定した同じ記録。
  const auth = operation.resources?.snapshot.resources.find(
    (row) => row.key === key,
  );
  assert.ok(auth);
  const producer = {
    ...authority,
    pid: 1234,
    startRevision: f.registered.version.revision,
    intentRevision: intent.version.revision,
  };
  const packet = {
    ...producer,
    event: "created",
    receiptRegistered: false,
    providerStarted: false,
    containerName: auth.identity.name,
    ownershipLabel: auth.identity.ownershipLabel,
    image: DIAGNOSTIC_IMAGE,
    dockerId: "a".repeat(64),
    createCli: {
      pid: 1235,
      status: 0,
      signal: null,
      stdoutBytes: 65,
      stderrBytes: 0,
    },
  };
  assert.equal(
    verifyWorkAuthCreationPacket(packet, producer, operation).id,
    packet.dockerId,
  );
  assert.throws(() =>
    verifyWorkAuthCreationPacket(
      { ...packet, stateSha256: "0".repeat(64) },
      producer,
      operation,
    ),
  );
  assert.equal(await f.releaseHost(), true);
  const restart = saveFixtureRestartResult(f, "confirmed");
  const before = f.plan();
  assert.equal(before?.step, "resources");
  assert.equal(before.authenticationClosureAllowed, false);
  return { f, key, restart, snapshot, resource };
}

/** 前の担当の同期観測を残したまま、次の資源観測もHost掃除も発行しない。 @trace ERB-IT-004 */
test("見回りのDocker回復は前担当の観測子が使う設定と元のロックを保全する", async (t) => {
  const { f } = await prepareUnreceiptedAuthenticationRecovery(t);
  const directory = path.join(
    f.owned.root,
    "management",
    "docker-recovery-config-prior-worker",
  );
  fs.mkdirSync(directory);
  const owner = spawn(
    process.execPath,
    ["-e", "process.send('ready'); setInterval(() => {}, 1000);"],
    {
      cwd: directory,
      stdio: ["ignore", "ignore", "ignore", "ipc"],
      windowsHide: true,
    },
  );
  const closed = once(owner, "close");
  try {
    await once(owner, "message", { signal: AbortSignal.timeout(10_000) });
    const host = fs.readFileSync(f.record);
    const docker = fs.readFileSync(f.docker);
    const dispatch = f.observeDispatch();
    let invoked = 0;
    const unexpected = () => {
      invoked++;
      throw Error("fixture_unexpected_docker_request");
    };
    const held: string[] = [];
    const result = await recoverWorkDocker(
      f.repository,
      f.recoveryId,
      f.homeDirectory,
      new AbortController().signal,
      f.repository.revalidate,
      {
        cleanup: unexpected,
        inspectAuthentication: unexpected,
        inspectClosed: unexpected,
      },
      (request) => {
        held.push(path.join(request.directory, request.name));
        return acquireLock(request);
      },
    );
    assert.equal(result?.status, "blocked");
    assert.equal(invoked, 0);
    assert.equal(owner.exitCode, null);
    assert.equal(fs.existsSync(directory), true);
    assert.equal(held.length, 2);
    assert.ok(held.every((file) => fs.existsSync(file)));
    assert.deepEqual(fs.readFileSync(f.record), host);
    assert.deepEqual(fs.readFileSync(f.docker), docker);
    assert.deepEqual(f.observeDispatch(), dispatch);
  } finally {
    owner.kill();
    await closed;
    fs.rmdirSync(directory);
  }
});

/** 停止下の明示回復だけが、元の実行が残した固定名の空configを片付けて回収へ進む。 @trace ERB-IT-004 */
test("停止下の明示回復は元の実行が残した固定名の空configだけを片付けて回収へ進む", async (t) => {
  for (const contents of ["empty", "nonempty"] as const) {
    await t.test(contents, async (t) => {
      const { f } = await prepareUnreceiptedAuthenticationRecovery(t);
      const directory = path.join(
        f.owned.root,
        "management",
        "docker-cli-config",
      );
      fs.mkdirSync(directory);
      const marker = path.join(directory, "config.json");
      if (contents === "nonempty") fs.writeFileSync(marker, "{}");
      const host = fs.readFileSync(f.record);
      let cleanups = 0;
      let configPresentAtCleanup: boolean | undefined;
      const unexpected = () => {
        throw Error("fixture_unexpected_docker_request");
      };
      try {
        const result = await recoverWorkDocker(
          f.repository,
          f.recoveryId,
          f.homeDirectory,
          new AbortController().signal,
          f.repository.revalidate,
          {
            cleanup() {
              cleanups++;
              configPresentAtCleanup = fs.existsSync(directory);
              // 片付け後の経路だけを確認し、資源の確定までは進めない。
              return Promise.resolve({
                processTerminated: true,
                configCleanupConfirmed: true,
                confirmed: false,
                observationsConfirmed: false,
              });
            },
            inspectAuthentication: unexpected,
            inspectClosed: unexpected,
          },
        );
        assert.equal(result?.status, "blocked");
        const homeLock = path.join(
          f.homeDirectory,
          `executor.provider-home.${f.homeBinding}.lock`,
        );
        if (contents === "empty") {
          assert.equal(cleanups, 1);
          assert.equal(configPresentAtCleanup, false);
          assert.equal(fs.existsSync(directory), false);
          // 片付け後の回収が未確定でも、子と設定の終了を確認した場合はHomeを渡せる。
          assert.equal(fs.existsSync(homeLock), false);
        } else {
          assert.equal(
            result?.reason,
            "work_docker_technical_home_unconfirmed",
          );
          assert.equal(cleanups, 0);
          assert.equal(fs.readFileSync(marker, "utf8"), "{}");
          assert.deepEqual(fs.readFileSync(f.record), host);
          // 片付けられない残存では、新しい回復へHomeを渡さない。
          assert.ok(fs.existsSync(homeLock));
        }
      } finally {
        fs.rmSync(directory, { recursive: true, force: true });
      }
    });
  }
});

/** 再起動後の認証資源だけを別プロセスの公開回復で確定する。 @trace ERB-IT-004 */
test("再起動後の認証資源だけを確認し元Hostを回収する", async (t) => {
  if (process.platform !== "win32")
    return t.skip("WindowsのProvider Homeを使用");
  let peer: ReturnType<typeof createOwnedOperationDirectories> | undefined;
  t.after(() => {
    if (peer)
      assert.equal(
        verifyOwnedOperationCleanupOutcome(
          cleanupOwnedOperationDirectories(peer),
          peer,
        ),
        "completed",
      );
  });
  const { f, key, restart, snapshot } =
    await prepareUnreceiptedAuthenticationRecovery(t);
  peer = createOwnedOperationDirectories({
    ...f.fixture.input,
  });
  const peerOperationId = path.basename(peer.root);
  const peerChildren = fs
    .readdirSync(peer.root)
    .sort()
    .map((name) => path.join(peer.root, name));
  assert.equal(peerChildren.length, 6);
  const peerMarkers = peerChildren.map((directory) => {
    const file = path.join(directory, "fixture-peer.txt");
    fs.writeFileSync(file, path.basename(directory), { flag: "wx" });
    return file;
  });
  const peers = [
    peer.root,
    ...peerChildren,
    ...peerMarkers,
    path.join(
      f.recovery,
      probeRecoveryRecordName(getOwnedHostRecoveryId(peer)),
    ),
    path.join(
      f.area,
      "lock",
      `coordinator.host-operation.${peerOperationId}.lock`,
    ),
  ];
  const observePeers = () =>
    peers.map((file) => {
      const stat = fs.lstatSync(file, { bigint: true });
      return {
        identity: [stat.dev, stat.ino, stat.birthtimeNs],
        content: stat.isDirectory()
          ? fs.readdirSync(file).sort()
          : fs.readFileSync(file),
      };
    });
  const peerBefore = observePeers();
  const dispatch = f.observeDispatch();
  const source = `
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mock } from "node:test";
const [recoveryId, dockerFile, hostFile, management] = process.argv.slice(1);
const { key, restart, snapshot } = ${JSON.stringify({ key, restart, snapshot })};
const auth = snapshot.resources.find(row => row.key === key);
const checkpoint = operation => operation.resources.checkpoints.find(row => row.key === key);
const unexpected = [];
const reject = name => () => { unexpected.push(name); throw Error('fixture_forbidden_effect'); };
let cleanups = 0, inspections = 0, dedicated = 0;
const fixture = mock.module(${JSON.stringify(import.meta.resolve("@qual-lab/crdd-executor"))}, { exports: {
  createExecutor: reject('createExecutor'),
  readReleasedAttemptReviewSummary: reject('readReleasedAttemptReviewSummary'),
  // 既存の認証資源だけを回収する。Desktopの新規起動は発行しない。
  startDockerEnvironment: reject('startDockerEnvironment'),
  restartDockerEnvironment: reject('restartDockerEnvironment'),
  verifyAttemptHomeRelease: reject('verifyAttemptHomeRelease'),
  verifyAttemptResourcesClosed: reject('verifyAttemptResourcesClosed'),
  verifyReleasedAttemptCompletion: reject('verifyReleasedAttemptCompletion'),
  cleanupResources(target, _settings, callbacks) {
    assert.equal(++cleanups, 1);
    assert.equal(target.managementDirectory, management);
    assert.deepEqual(target.resources, snapshot);
    assert.deepEqual(target.previouslyAbsent, []);
    return { cancel: reject('cancel'), completion: (async () => {
      assert.equal(callbacks.isCleanupCurrent(), true);
      // 通常回収で不存在と観測しても、認証の専用観測までは確定しない。
      callbacks.onResourcesClosed(snapshot, snapshot.resources.map(row => ({
        key: row.key, observation: row.key === key ? 'absent' : 'not_requested',
      })));
      return { processTerminationConfirmed: true, cleanup: { configCleanupConfirmed: true, confirmed: false },
        notificationDeliveryConfirmed: true, callbackRegistrationReleased: true, cancellationRequested: false };
    })() };
  },
  inspectResources(target, _settings, options) {
    assert.equal(++inspections, 1);
    assert.equal(cleanups, 1);
    assert.equal(dedicated, 0);
    assert.equal(target.managementDirectory, management);
    assert.deepEqual(target.resources.resources, [auth]);
    assert.deepEqual(target.cleanupOrder, [key]);
    assert.deepEqual(target.previouslyAbsent, []);
    assert.equal(options.stopOnUnknownAbsence, true);
    assert.equal(options.signal.aborted, false);
    const current = JSON.parse(fs.readFileSync(dockerFile, 'utf8')).operation;
    assert.deepEqual(current.dockerRestart, restart);
    assert.equal(current.phase, 'settling');
    assert.equal(current.execution.ownerEffect, 'disabled');
    assert.equal(checkpoint(current).observation, 'unknown');
    assert.equal(checkpoint(current).absenceEvidenceSha256, null);
    return { status: 'completed', configCleanupConfirmed: true,
      resources: [{ key, dockerId: null, absenceObservations: ['absent', 'absent'], observation: 'absent' }] };
  },
} });
const rename = fs.renameSync;
const watch = mock.method(fs, 'renameSync', (source, target) => {
  if (source === dockerFile + '.pending' && target === dockerFile) {
    const candidate = JSON.parse(fs.readFileSync(source, 'utf8'));
    if (candidate.recoveryWrite?.kind === 'authentication_absence') {
      assert.equal(++dedicated, 1);
      assert.equal(inspections, 1);
      const previous = JSON.parse(fs.readFileSync(target, 'utf8')).operation;
      const next = candidate.operation;
      assert.deepEqual(next.dockerRestart, restart);
      assert.deepEqual(next.resources.snapshot, snapshot);
      const after = checkpoint(next);
      assert.deepEqual(after, {
        ...checkpoint(previous), observation: 'absent', absenceEvidenceSha256: after.absenceEvidenceSha256,
      });
      assert.match(after.absenceEvidenceSha256, /^[a-f0-9]{64}$/u);
      assert.deepEqual(next.resources.checkpoints.filter(row => row.key !== key),
        previous.resources.checkpoints.filter(row => row.key !== key));
    }
  }
  return rename(source, target);
});
try {
  const { getRepository } = await import(${JSON.stringify(import.meta.resolve("@qual-lab/crdd-version-control"))});
  const { recoverExecution } = await import(${JSON.stringify(import.meta.resolve("../../src/api.ts"))});
  const repository = getRepository(process.cwd());
  assert.equal(repository.status, 'completed');
  const recover = () => recoverExecution({ recoveryId }, { rootCapability: repository.capability }, new AbortController().signal);
  const result = await recover();
  assert.equal(result.status, 'recovered', JSON.stringify(result));
  const protectedRoot = path.dirname(management);
  const protectedFiles = [dockerFile, hostFile, dockerFile + '.pending', hostFile + '.pending'];
  const protects = value => typeof value === 'string' &&
    (protectedFiles.includes(value) || value === protectedRoot || value.startsWith(protectedRoot + path.sep));
  const effects = [];
  const mutations = [
    ['renameSync', args => args.some(protects)],
    ['mkdirSync', args => protects(args[0])],
    ['rmSync', args => protects(args[0])],
    ['rmdirSync', args => protects(args[0])],
    ['unlinkSync', args => protects(args[0])],
    ['writeFileSync', args => protects(args[0])],
    ['openSync', ([file, flags]) => protects(file) && (typeof flags === 'number'
      ? (flags & (fs.constants.O_WRONLY | fs.constants.O_RDWR | fs.constants.O_CREAT | fs.constants.O_TRUNC | fs.constants.O_APPEND)) !== 0
      : flags !== undefined && flags !== 'r' && flags !== 'rs')],
  ].map(([name, touches]) => {
    const original = fs[name];
    return mock.method(fs, name, (...args) => {
      if (touches(args)) effects.push(name);
      return original(...args);
    });
  });
  const terminal = [fs.readFileSync(dockerFile), fs.readFileSync(hostFile)];
  try {
    assert.deepEqual(await recover(), result);
    assert.deepEqual(effects, []);
  } finally {
    for (const mutation of mutations.reverse()) mutation.mock.restore();
  }
  assert.deepEqual([fs.readFileSync(dockerFile), fs.readFileSync(hostFile)], terminal);
  assert.deepEqual(unexpected, []);
  assert.deepEqual([cleanups, inspections, dedicated], [1, 1, 1]);
  process.stdout.write(JSON.stringify({ pid: process.pid, result }));
} finally {
  watch.mock.restore(); fixture.restore();
}`;
  const child = spawnSync(
    process.execPath,
    [
      "--experimental-test-module-mocks",
      "--input-type=module",
      "--eval",
      source,
      f.recoveryId,
      f.docker,
      f.record,
      path.join(f.owned.root, "management"),
    ],
    {
      cwd: f.fixture.root,
      env: {
        ...process.env,
        LOCALAPPDATA: path.join(f.area, "fixture-profile"),
      },
      encoding: "utf8",
      windowsHide: true,
      timeout: 30_000,
    },
  );
  assert.ifError(child.error);
  assert.equal(child.signal, null);
  assert.equal(child.status, 0, child.stderr);
  const { pid, result } = JSON.parse(child.stdout);
  assert.notEqual(pid, process.pid);
  assert.equal(result.recoveryId, f.recoveryId);
  assert.equal(result.technicalRecoveryCompleted, true);
  assert.equal(result.taskRecoveryCompleted, false);
  assert.throws(() => fs.lstatSync(f.owned.root), { code: "ENOENT" });
  assert.throws(() => fs.lstatSync(`${f.docker}.pending`), { code: "ENOENT" });
  const storage = recoveryStorageInput(f.repository);
  const stored = readWorkDockerRecovery(storage, f.recoveryId);
  assert.equal(stored.status, "recorded");
  assert.deepEqual(stored.record.dockerRestart, restart);
  assert.deepEqual(stored.record.resources?.snapshot, snapshot);
  assert.equal(
    stored.record.resources?.checkpoints.find((row) => row.key === key)
      ?.observation,
    "absent",
  );
  assert.equal(f.plan()?.step, "issued_finished");
  const host = readWorkHostRecovery(storage, f.ref);
  assert.equal(host.status, "recorded");
  assert.equal(host.record.cleanup, "confirmed");
  assert.equal(host.record.phase, "terminal");
  const targetOperationId = path.basename(f.owned.root);
  const home =
    createResourceOperationFixture().identity.stableLogicalHomeBindingHash;
  for (const lockPath of [
    path.join(
      f.area,
      "lock",
      `coordinator.host-operation.${targetOperationId}.lock`,
    ),
    path.join(f.homeDirectory, `executor.provider-home.${home}.lock`),
  ])
    assert.throws(() => fs.lstatSync(lockPath), { code: "ENOENT" });
  for (const acquire of [
    () => acquireHostOperationLock(f.root, targetOperationId),
    f.lockHome,
  ]) {
    const acquired = acquire();
    assert.equal(acquired.status, "acquired");
    assert.equal(acquired.lock.release(), true);
  }
  assert.deepEqual(observePeers(), peerBefore);
  assert.deepEqual(f.observeDispatch(), dispatch);
  assert.equal(f.handoff.launch.assertLive(), true);
  assert.equal(f.finishFixture().status, "settled");
});

/** 認証の専用観測だけでは不存在を確定せず、元の記録と資源を保つ。 @trace ERB-IT-004 */
test("分割Docker認証回復は専用観測後の設定の片付けと現在性を必要とする", async (t) => {
  if (process.platform !== "win32")
    return t.skip("WindowsのProvider Homeを使用");
  for (const failure of ["config_unconfirmed", "owner_revoked"] as const) {
    await t.test(failure, async (t) => {
      const { f, key, snapshot } =
        await prepareUnreceiptedAuthenticationRecovery(t);
      const peer = await preparePeerRecoveryFixture(t, f.fixture);
      const originalHost = observeRecoveryFixtureEntry(f.record);
      const originalRoot = observeRecoveryFixtureEntry(f.owned.root);
      const originalDispatch = f.observeDispatch();
      const homeLock = path.join(
        f.homeDirectory,
        `executor.provider-home.${f.homeBinding}.lock`,
      );
      let allowed = true;
      let cleanups = 0;
      let inspections = 0;
      let terminalInspections = 0;
      let inspectedVersion: Buffer | undefined;
      let inspectedHome:
        | ReturnType<typeof observeRecoveryFixtureEntry>
        | undefined;
      const mutations: string[] = [];
      const rename = fs.renameSync;
      const watch = t.mock.method(
        fs,
        "renameSync",
        (source: fs.PathLike, target: fs.PathLike) => {
          if (target === f.docker) {
            const candidate = JSON.parse(fs.readFileSync(source, "utf8"));
            mutations.push(candidate.recoveryWrite?.kind);
          }
          rename(source, target);
        },
      );
      let result: Awaited<ReturnType<typeof recoverWorkDocker>>;
      try {
        result = await recoverWorkDocker(
          f.repository,
          f.recoveryId,
          f.homeDirectory,
          new AbortController().signal,
          () => allowed,
          {
            async cleanup({ operation, closed, isCurrent }) {
              cleanups++;
              assert.equal(isCurrent(), true);
              assert.deepEqual(operation.resources?.snapshot, snapshot);
              closed(
                snapshot,
                snapshot.resources.map((row) => ({
                  key: row.key,
                  observation: row.key === key ? "absent" : "not_requested",
                })),
              );
              return {
                processTerminated: true,
                configCleanupConfirmed: true,
                confirmed: false,
                observationsConfirmed: true,
              };
            },
            inspectAuthentication(operation) {
              inspections++;
              assert.equal(allowed, true);
              assert.equal(operation.execution.ownerEffect, "disabled");
              inspectedVersion = fs.readFileSync(f.docker);
              inspectedHome = observeRecoveryFixtureEntry(homeLock);
              allowed = failure !== "owner_revoked";
              return {
                configCleanupConfirmed: failure !== "config_unconfirmed",
                observations: [
                  { round: 1, name: "absent", name_label: "absent" },
                  { round: 2, name: "absent", name_label: "absent" },
                ],
              };
            },
            inspectClosed() {
              terminalInspections++;
              assert.fail("回収の終端へ進んだ");
            },
          },
        );
      } finally {
        watch.mock.restore();
      }
      assert.deepEqual([cleanups, inspections, terminalInspections], [1, 1, 0]);
      assert.equal(result?.status, "blocked");
      assert.equal(result.recoveryId, f.recoveryId);
      assert.equal(result.technicalRecoveryCompleted, false);
      assert.equal(result.taskRecoveryCompleted, false);
      assert.equal(
        result.reason,
        failure === "config_unconfirmed"
          ? "work_docker_technical_home_unconfirmed"
          : "work_docker_technical_resources_unconfirmed",
      );
      assert.ok(inspectedVersion);
      assert.deepEqual(fs.readFileSync(f.docker), inspectedVersion);
      assert.ok(!mutations.includes("authentication_absence"));
      assert.ok(!mutations.includes("release"));
      assert.throws(() => fs.lstatSync(`${f.docker}.pending`), {
        code: "ENOENT",
      });
      const plan = f.plan();
      assert.equal(plan?.step, "resources");
      assert.equal(plan.pending, null);
      const auth = plan.operation.resources?.checkpoints.find(
        (row) => row.key === key,
      );
      assert.equal(auth?.observation, "unknown");
      assert.equal(auth.absenceEvidenceSha256, null);
      if (failure === "config_unconfirmed") {
        assert.ok(inspectedHome);
        assert.deepEqual(observeRecoveryFixtureEntry(homeLock), inspectedHome);
      } else {
        assert.throws(() => fs.lstatSync(homeLock), { code: "ENOENT" });
      }
      assert.deepEqual(observeRecoveryFixtureEntry(f.record), originalHost);
      assert.deepEqual(observeRecoveryFixtureEntry(f.owned.root), originalRoot);
      assert.deepEqual(f.observeDispatch(), originalDispatch);
      assert.equal(f.handoff.launch.assertLive(), true);
      peer.assertUnchanged();
      await peer.finish();
      f.handoff.settle({ cleanup: "unconfirmed" });
    });
  }
});

/** 未受領の認証資源は発見の保存を確定してからだけ回収する。 @trace ERB-IT-004 */
test("再起動後に存在する未受領の認証資源は元IDの保存後にだけ回収する", async (t) => {
  if (process.platform !== "win32")
    return t.skip("WindowsのProvider Homeを使用");
  for (const mode of ["normal", "receipt_refused"] as const) {
    await t.test(mode, async (t) => {
      let settled = false;
      const { f, key, restart, snapshot, resource } =
        await prepareUnreceiptedAuthenticationRecovery(t, () => settled);
      const auth = snapshot.resources.find((row) => row.key === key);
      assert.ok(auth);
      const dispatch = f.observeDispatch();
      const { taskId, workspaceId } = f.attempt;
      const dispatchFiles = [
        path.join(f.area, "works", "tasks", `${taskId}.json`),
        path.join(f.area, "workspaces", workspaceId, "queue.json"),
      ];
      const source = `
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mock } from "node:test";
const { auth, resource, restart, mode, dockerFile, hostFile, management, dispatchFiles, recoveryId } = ${JSON.stringify({ auth, resource, restart, mode, dockerFile: f.docker, hostFile: f.record, management: path.join(f.owned.root, "management"), dispatchFiles, recoveryId: f.recoveryId })};
const { createIsolationFixture } = await import(${JSON.stringify(import.meta.resolve("../../../docker-isolation/tests/support/isolation.ts"))});
const d = await createIsolationFixture({ mock });
const { assertRecordedAuthReceipt } = await import(${JSON.stringify(import.meta.resolve("../fixtures/docker-auth-create-closure-verifier.ts"))});
const diURL = ${JSON.stringify(import.meta.resolve("@qual-lab/crdd-docker-isolation"))};
const di = await import(diURL);
mock.module(diURL, { namedExports: { ...di, cleanupIsolation: d.api.cleanupIsolation } });
const template = d.request.resources[0];
const selected = resource;
const foreign = { ...template, key: 'foreign', name: 'crdd-auth-fedcba9876543210', ownershipLabel: 'crdd.coordinator.runtime=fedcba9876543210' };
d.useRequest({ ...d.request, managementDirectory: management, resources: [selected, foreign], steps: [] }, 'claude');
const id = 'a'.repeat(64), foreignId = 'b'.repeat(64);
d.addExistingResource(id, selected);
d.addExistingResource(foreignId, foreign);
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const pending = dockerFile + '.pending';
const hostPaths = [path.dirname(management), management];
const observeHost = () => hostPaths.map(file => {
  const info = fs.lstatSync(file, { bigint: true });
  assert.ok(info.isDirectory());
  return [info.dev, info.ino, info.birthtimeNs];
});
const originalHost = observeHost();
const protectedFiles = [hostFile, ...dispatchFiles];
const protectedBytes = protectedFiles.map(file => fs.readFileSync(file));
function assertReceipt(doc) {
  assert.equal(doc.operation.recoveryId, recoveryId);
  const { resources, dockerRestart } = doc.operation;
  assert.deepEqual(dockerRestart, restart);
  const observed = resources.snapshot.resources.find(row => row.key === auth.key);
  assert.deepEqual(observed.identity, { ...auth.identity, dockerId: id });
  assert.equal(observed.configuration.image, selected.image);
  assert.deepEqual(observed.configuration.command, ['<redacted>', '<redacted>', '<redacted>']);
  assert.deepEqual(observed.configuration.environmentNames, ['HOME']);
  assert.deepEqual(observed.configuration.mounts, [{ source: resource.mounts[0].source, target: '/provider-home', readOnly: true }]);
  assert.deepEqual(observed.configuration.networks, ['none']);
}
function assertReceiptBeforeRemoval(doc) {
  assertReceipt(doc);
  assertRecordedAuthReceipt(doc.operation, id, 'unknown');
}
const rm = ['container', 'rm', '--force', id];
let refused = false, allowRemoval = mode === 'normal', atRemoval = 0;
d.beforeCommand = argv => {
  assert.ok(['version', 'container'].includes(argv[0]), JSON.stringify(argv));
  if (argv[0] === 'container') assert.ok(['ls', 'inspect', 'rm'].includes(argv[1]));
  if (argv[1] !== 'rm') return;
  assert.equal(allowRemoval, true);
  assert.equal(++atRemoval, 1);
  assert.deepEqual(argv, rm);
  assertReceiptBeforeRemoval(read(dockerFile));
  assert.throws(() => fs.lstatSync(pending), { code: 'ENOENT' });
};
let publications = 0;
const rename = fs.renameSync;
const watch = mock.method(fs, 'renameSync', (from, to) => {
  if (to === dockerFile || to === hostFile) publications++;
  if (!allowRemoval && from === pending && to === dockerFile) {
    const candidate = read(from);
    if (candidate.recoveryWrite?.kind === 'identified') {
      assert.equal(refused, false);
      assertReceiptBeforeRemoval(candidate);
      assert.equal(read(to).operation.resources.snapshot.resources.find(row => row.key === auth.key).identity.dockerId, null);
      refused = true;
      throw Error('fixture_refuses_discovery_publication');
    }
  }
  return rename(from, to);
});
try {
  const { getRepository } = await import(${JSON.stringify(import.meta.resolve("@qual-lab/crdd-version-control"))});
  const { recoverExecution } = await import(${JSON.stringify(import.meta.resolve("../../src/api.ts"))});
  const repository = getRepository(process.cwd());
  assert.equal(repository.status, 'completed');
  const recover = () => recoverExecution({ recoveryId }, { rootCapability: repository.capability }, new AbortController().signal);
  if (mode === 'receipt_refused') {
    const blocked = await recover();
    assert.equal(blocked.status, 'blocked', JSON.stringify(blocked));
    assert.equal(blocked.recoveryId, recoveryId);
    assert.equal(refused, true);
    assert.equal(atRemoval, 0);
    assert.deepEqual(d.calls.filter(argv => argv[1] === 'rm'), []);
    assert.deepEqual([...d.ids], [id, foreignId]);
    assertReceiptBeforeRemoval(read(pending));
    assert.deepEqual(observeHost(), originalHost);
    assert.deepEqual(protectedFiles.map(file => fs.readFileSync(file)), protectedBytes);
    assert.equal(read(dockerFile).operation.resources.snapshot.resources.find(row => row.key === auth.key).identity.dockerId, null);
  }
  allowRemoval = true;
  const result = await recover();
  assert.equal(result.status, 'recovered', JSON.stringify(result));
  assert.equal(result.recoveryId, recoveryId);
  assert.equal(result.technicalRecoveryCompleted, true);
  assert.equal(result.taskRecoveryCompleted, false);
  assert.deepEqual(d.calls.filter(argv => argv[1] === 'rm'), [rm]);
  assert.deepEqual([...d.ids], [foreignId]);
  const removal = d.calls.findIndex(argv => argv[1] === 'rm');
  for (const selector of ['id=' + id, 'name=^/' + selected.name + '$', 'label=' + selected.ownershipLabel])
    assert.ok(d.calls.slice(removal + 1).some(argv => argv[1] === 'ls' && argv.includes(selector)), selector);
  const finalDocker = read(dockerFile);
  assertReceipt(finalDocker);
  const finalCheckpoint = finalDocker.operation.resources.checkpoints.find(row => row.key === auth.key);
  assert.equal(finalCheckpoint.observation, 'absent');
  assert.equal(finalCheckpoint.receiptSource, 'docker_observation');
  const counts = d.calls.length;
  const writes = publications;
  const terminal = [fs.readFileSync(dockerFile), fs.readFileSync(hostFile)];
  assert.deepEqual(await recover(), result);
  assert.equal(d.calls.length, counts);
  assert.equal(publications, writes);
  assert.deepEqual([fs.readFileSync(dockerFile), fs.readFileSync(hostFile)], terminal);
  process.stdout.write(JSON.stringify({ pid: process.pid, mode, refused, removed: atRemoval }));
} finally { watch.mock.restore(); }
`;
      const child = spawnSync(
        process.execPath,
        [
          "--experimental-test-module-mocks",
          "--import",
          workRecoveryIsolationPreload,
          "--input-type=module",
          "--eval",
          source,
        ],
        {
          cwd: f.fixture.root,
          env: {
            ...process.env,
            LOCALAPPDATA: path.join(f.area, "fixture-profile"),
          },
          encoding: "utf8",
          windowsHide: true,
          timeout: 30_000,
        },
      );
      assert.ifError(child.error);
      assert.equal(child.signal, null);
      assert.equal(child.status, 0, child.stderr);
      assert.doesNotMatch(child.stderr, /fixture_recovery_forbidden/u);
      assert.deepEqual(JSON.parse(child.stdout), {
        pid: child.pid,
        mode,
        refused: mode === "receipt_refused",
        removed: 1,
      });
      assert.throws(() => fs.lstatSync(f.owned.root), { code: "ENOENT" });
      assert.throws(() => fs.lstatSync(`${f.docker}.pending`), {
        code: "ENOENT",
      });
      const home =
        createResourceOperationFixture().identity.stableLogicalHomeBindingHash;
      for (const lock of [
        path.join(f.area, "lock", `coordinator.${f.ref}.lock`),
        path.join(f.homeDirectory, `executor.provider-home.${home}.lock`),
      ])
        assert.throws(() => fs.lstatSync(lock), { code: "ENOENT" });
      assert.deepEqual(f.observeDispatch(), dispatch);
      assert.equal(f.handoff.launch.assertLive(), true);
      assert.equal(f.finishFixture().status, "settled");
      const { directory, name } = f.handoff.launch.reference;
      assert.throws(() => fs.lstatSync(path.join(directory, name)), {
        code: "ENOENT",
      });
      settled = true;
    });
  }
});

/** 別プロセスのCLIは同じDocker途中版だけを確定して、その後に元Hostを回収する。 @trace ERB-IT-004 */
test("分割Docker未発行回復CLIは途中版の確定前にHostを削除しない", async (t) => {
  if (process.platform !== "win32")
    return t.skip("WindowsのProvider Homeを使用");
  const f = await prepareUnissuedDockerRecoveryFixture(t);
  assert.equal(await f.releaseHost(), true);
  const pending = `${f.docker}.pending`;
  const rename = fs.renameSync;
  const fail = t.mock.method(
    fs,
    "renameSync",
    (src: fs.PathLike, dest: fs.PathLike) => {
      if (src === pending && dest === f.docker)
        throw Error("synthetic_docker_publication");
      rename(src, dest);
    },
  );
  try {
    const stopped = await f.recoverInProcess();
    assert.equal(stopped.status, "blocked");
    assert.equal(stopped.recoveryId, f.recoveryId);
  } finally {
    fail.mock.restore();
  }
  assert.equal(f.plan()?.pending, true);
  assert.equal(fs.existsSync(f.owned.root), true);
  const originalPending = fs.readFileSync(pending);
  const tampered = JSON.parse(originalPending.toString());
  tampered.recoveryWrite.basisSha256 = "f".repeat(64);
  const modified = Buffer.from(`${JSON.stringify(tampered, null, 2)}\n`);
  const host = fs.readFileSync(f.record);
  const docker = fs.readFileSync(f.docker);
  fs.writeFileSync(pending, modified);
  const refused = f.runDocker(
    hostPublicationFaultPreload("observe_replay", {
      root: f.owned.root,
      record: f.record,
      locks: [],
      protectedFiles: [f.docker, pending],
    }),
  );
  assert.equal(refused.result.status, "blocked");
  assert.equal(refused.result.recoveryId, f.recoveryId);
  assert.deepEqual(fs.readFileSync(pending), modified);
  assert.deepEqual(fs.readFileSync(f.record), host);
  assert.deepEqual(fs.readFileSync(f.docker), docker);
  assert.equal(fs.existsSync(f.owned.root), true);
  fs.writeFileSync(pending, originalPending);
  const resumed = f.runDocker();
  assert.equal(
    resumed.result.technicalRecoveryCompleted,
    true,
    JSON.stringify(resumed),
  );
  assert.equal(resumed.result.taskRecoveryCompleted, false);
  assert.equal(fs.existsSync(pending), false);
  assert.equal(fs.existsSync(f.owned.root), false);
  assert.equal(f.finishFixture().status, "settled");
});

/** 確定したHost回収を再発行せず、途中のDocker技術終端だけを回復する。 @trace ERB-IT-004 */
test("分割Docker未発行回復CLIは清掃後の途中終端を同じ回復IDで確定する", async (t) => {
  if (process.platform !== "win32")
    return t.skip("WindowsのProvider Homeを使用");
  const f = await prepareUnissuedDockerRecoveryFixture(t);
  assert.equal(await f.releaseHost(), true);
  const pending = `${f.docker}.pending`;
  const rename = fs.renameSync;
  const fail = t.mock.method(
    fs,
    "renameSync",
    (src: fs.PathLike, dest: fs.PathLike) => {
      if (
        src === pending &&
        dest === f.docker &&
        JSON.parse(fs.readFileSync(pending, "utf8")).operation.phase ===
          "terminal"
      )
        throw Error("synthetic_docker_terminal_publication");
      rename(src, dest);
    },
  );
  try {
    const stopped = await f.recoverInProcess();
    assert.equal(stopped.status, "blocked");
    assert.equal(stopped.recoveryId, f.recoveryId);
  } finally {
    fail.mock.restore();
  }
  assert.equal(fs.existsSync(f.owned.root), false);
  assert.equal(f.plan()?.step, "complete");
  assert.equal(f.plan()?.pending, true);
  const before = fs.readFileSync(f.record);
  const resumed = f.runDocker();
  assert.equal(
    resumed.result.technicalRecoveryCompleted,
    true,
    JSON.stringify(resumed),
  );
  assert.equal(resumed.result.taskRecoveryCompleted, false);
  assert.deepEqual(fs.readFileSync(f.record), before);
  assert.equal(fs.existsSync(pending), false);
  assert.equal(f.finishFixture().status, "settled");
});

function workHostRecordLockPath(directory: string, operationId: string) {
  const digest = createHash("sha256")
    .update(operationId.toLowerCase())
    .digest("hex");
  return path.join(directory, `execution-model.host-record.${digest}.lock`);
}

/** 現行の公開回復を保存・物理処置の境界で止める。挙動を変更するのは試験子だけ。 @trace PRL-IT-013 */
function hostPublicationFaultPreload(
  mode:
    | "intent_blocked"
    | "intent_saved"
    | "host_removed"
    | "host_relocated"
    | "terminal_blocked"
    | "docker_terminal_blocked"
    | "confirm_terminal"
    | "observe_replay",
  host: {
    root: string;
    record: string;
    locks: readonly string[];
    protectedFiles?: readonly string[];
    relocatedRoot?: string;
    dockerRecord?: string;
  },
) {
  return `data:text/javascript,${encodeURIComponent(`
import ${JSON.stringify(workRecoveryIsolationPreload)};
import fs from "node:fs";
import path from "node:path";
import { syncBuiltinESMExports } from "node:module";
const mode = ${JSON.stringify(mode)};
const { root, record, locks, protectedFiles = [], relocatedRoot, dockerRecord } = ${JSON.stringify(host)};
const pending = record + ".pending";
const replayTarget = (file) => typeof file === "string" && (
  ((mode === "observe_replay" || mode === "docker_terminal_blocked" || mode === "confirm_terminal") &&
    (file === root || file.startsWith(root + path.sep))) ||
  protectedFiles.includes(file) ||
  (mode === "observe_replay" && ((relocatedRoot && (file === relocatedRoot || file.startsWith(relocatedRoot + path.sep))) ||
    file === record || file === pending)));
const identify = (file) => {
  const stat = fs.lstatSync(file, { bigint: true });
  return [String(stat.dev), String(stat.ino), String(stat.birthtimeNs)];
};
function stop() {
  const entries = locks.filter((file) => fs.existsSync(file)).map((file) => ({
    file,
    identity: identify(file),
    bytes: fs.readFileSync(file).toString("base64"),
  }));
  fs.writeSync(2, "fixture_host_stop " + JSON.stringify({ mode, pid: process.pid, entries }) + "\\n");
  process.exit(76);
}
function refuse() {
  fs.writeSync(2, "fixture_host_refusal " + mode + "\\n");
  throw Object.assign(Error("fixture_host_publication_refused"), { code: "EIO" });
}
function refuseReplay() {
  fs.writeSync(2, "fixture_recovery_forbidden\\n");
  throw Error("fixture_host_replay_issued_another_cleanup");
}
const open = fs.openSync;
fs.openSync = function (file, flags, ...args) {
  const writes = typeof flags === "number"
    ? (flags & (fs.constants.O_WRONLY | fs.constants.O_RDWR | fs.constants.O_CREAT | fs.constants.O_TRUNC)) !== 0
    : typeof flags === "string" && /[wa+]/.test(flags);
  if (writes && replayTarget(file)) refuseReplay();
  if (mode === "intent_blocked" && file === pending && flags === "wx") refuse();
  return open.call(this, file, flags, ...args);
};
const rename = fs.renameSync;
fs.renameSync = function (source, target) {
  if (replayTarget(source) || replayTarget(target)) refuseReplay();
  if (mode === "docker_terminal_blocked" && target === dockerRecord) {
    if (source !== dockerRecord + ".pending" || JSON.parse(fs.readFileSync(record, "utf8")).record.cleanup !== "confirmed")
      throw Error("fixture_docker_terminal_precondition_missing");
    refuse();
  }
  if (source !== pending || target !== record) return rename.call(this, source, target);
  const cleanup = JSON.parse(fs.readFileSync(pending, "utf8")).record.cleanup;
  if (mode === "terminal_blocked" && cleanup === "confirmed") refuse();
  return rename.call(this, source, target);
};
const remove = fs.rmSync;
fs.rmSync = function (file, ...args) {
  if (replayTarget(file)) refuseReplay();
  if (mode === "intent_saved" && file === root) {
    if (JSON.parse(fs.readFileSync(record, "utf8")).record.cleanup !== "pending" || fs.existsSync(locks[2]))
      throw Error("fixture_host_intent_or_writer_release_missing");
    stop();
  }
  if (mode === "host_relocated" && file === root) {
    if (typeof relocatedRoot !== "string" || fs.existsSync(relocatedRoot) ||
        JSON.parse(fs.readFileSync(record, "utf8")).record.cleanup !== "pending" || fs.existsSync(locks[2]))
      throw Error("fixture_host_relocation_precondition_missing");
    rename.call(fs, root, relocatedRoot);
    stop();
  }
  remove.call(this, file, ...args);
  if (mode === "host_removed" && file === root) stop();
};
for (const name of ["writeFileSync", "unlinkSync"]) {
  const original = fs[name];
  fs[name] = function (file, ...args) {
    if (replayTarget(file)) refuseReplay();
    return original.call(this, file, ...args);
  };
}
syncBuiltinESMExports();
`)}`;
}

/** 異なるCLIプロセスでも元の途中版を引き継ぎ、確定根拠のない消失を成功へ変えない。 @trace PRL-IT-013 @trace ERB-IT-004 */
test("Host Windows: 分割回復CLIはHost清掃の保存・物理処置・終端の境界を区別する", async (t) => {
  if (process.platform !== "win32") return t.skip("WindowsのHomeを使用");
  for (const fault of [
    "intent_blocked",
    "intent_saved",
    "host_removed",
    "host_relocated",
    "terminal_blocked",
  ] as const) {
    await t.test(fault, async (sub) => {
      let cleanupConfirmed = false;
      const f = await prepareUnissuedDockerRecoveryFixture(
        sub,
        () => cleanupConfirmed,
      );
      assert.equal(await f.releaseHost(), true);
      const dispatch = f.observeDispatch();
      const lockDirectory = path.join(f.area, "lock");
      const hostLock = path.join(lockDirectory, `coordinator.${f.ref}.lock`);
      const homeLock = path.join(
        f.homeDirectory,
        `executor.provider-home.${f.homeBinding}.lock`,
      );
      const hostRecordLock = workHostRecordLockPath(
        lockDirectory,
        path.basename(f.owned.root),
      );
      const locks = [hostLock, homeLock, hostRecordLock];
      const pending = `${f.record}.pending`;
      const beforeHost = fs.readFileSync(f.record);
      const beforeRoot = fs.lstatSync(f.owned.root, { bigint: true });
      const relocatedRoot = path.join(f.area, "fixture-relocated-host");
      const peer = await preparePeerRecoveryFixture(sub, f.fixture);
      const initialLocks = fs.readdirSync(lockDirectory).sort();
      const env = {
        ...process.env,
        LOCALAPPDATA: path.join(f.area, "fixture-profile"),
      };
      const cli = spawnRecoveryCommand(f.fixture.root, f.recoveryId, {
        env,
        preload: hostPublicationFaultPreload(fault, {
          root: f.owned.root,
          record: f.record,
          locks,
          ...(fault === "host_relocated" && { relocatedRoot }),
        }),
      });
      assert.equal(cli.signal, null);
      assert.deepEqual(f.observeDispatch(), dispatch);
      peer.assertUnchanged();
      const crashed =
        fault === "intent_saved" ||
        fault === "host_removed" ||
        fault === "host_relocated";
      if (crashed) {
        assert.equal(cli.status, 76, cli.stderr);
        assert.equal(cli.stdout, "");
        const events = cli.stderr.match(/^fixture_host_stop (.+)$/gmu);
        assert.equal(events?.length, 1, cli.stderr);
        const packet = JSON.parse(
          events[0]?.slice("fixture_host_stop ".length) ?? "",
        );
        assert.equal(packet.mode, fault);
        assert.equal(packet.pid, cli.pid);
        assert.notEqual(packet.pid, process.pid);
        assert.equal(
          (await observeExecutionProcess(packet.pid))?.started,
          null,
        );
        assert.ok(Array.isArray(packet.entries));
        assert.deepEqual(
          packet.entries.map((entry: { file: string }) => entry.file),
          [hostLock, homeLock],
        );
        const verifyRetained = (entry: {
          file: string;
          identity: string[];
          bytes: string;
        }) => {
          const dir = path.dirname(entry.file);
          assert.equal(fs.realpathSync.native(dir), dir);
          const stat = fs.lstatSync(entry.file, { bigint: true });
          assert.ok(
            stat.isFile() && !stat.isSymbolicLink() && stat.nlink === 1n,
          );
          assert.deepEqual(
            [stat.dev, stat.ino, stat.birthtimeNs].map(String),
            entry.identity,
          );
          const actual = fs.readFileSync(entry.file);
          assert.deepEqual(actual, Buffer.from(entry.bytes, "base64"));
          const lock = JSON.parse(actual.toString());
          assert.equal(lock.owner.processId, packet.pid);
          assert.deepEqual(
            observeLockGeneration({
              directory: dir,
              name: path.basename(entry.file),
              identity: lock.identity,
            }),
            { status: "present", generation: lock.generation },
          );
        };
        for (const entry of packet.entries) verifyRetained(entry);
        assert.equal(
          f.runDocker(workRecoveryIsolationPreload).result.status,
          "blocked",
        );
        for (const entry of packet.entries) verifyRetained(entry);
        for (const entry of packet.entries) fs.unlinkSync(entry.file);
      } else {
        assert.equal(cli.status, 2, cli.stderr);
        assert.equal(
          cli.stderr.match(new RegExp(`^fixture_host_refusal ${fault}$`, "gmu"))
            ?.length,
          1,
          cli.stderr,
        );
        const refused = JSON.parse(cli.stdout);
        assert.equal(refused.status, "blocked");
        assert.equal(refused.recoveryId, f.recoveryId);
        assert.equal(refused.taskRecoveryCompleted, false);
        assert.equal(refused.technicalRecoveryCompleted, false);
      }
      for (const lock of locks)
        assert.throws(() => fs.lstatSync(lock), { code: "ENOENT" });
      assert.deepEqual(fs.readdirSync(lockDirectory).sort(), initialLocks);
      const current = fs.readFileSync(f.record);
      const currentHost = JSON.parse(current.toString()).record;
      assert.equal(currentHost.recoveryId, f.ref);
      if (fault === "intent_blocked") {
        assert.deepEqual(current, beforeHost);
        assert.throws(() => fs.lstatSync(pending), { code: "ENOENT" });
      } else assert.equal(currentHost.cleanup, "pending");
      const pendingTerminal =
        fault === "terminal_blocked" ? fs.readFileSync(pending) : null;
      if (pendingTerminal) {
        assert.equal(
          JSON.parse(pendingTerminal.toString()).record.cleanup,
          "confirmed",
        );
      } else assert.throws(() => fs.lstatSync(pending), { code: "ENOENT" });

      if (fault === "intent_blocked" || fault === "intent_saved") {
        const observed = fs.lstatSync(f.owned.root, { bigint: true });
        assert.ok(observed.isDirectory() && !observed.isSymbolicLink());
        assert.deepEqual(
          [observed.dev, observed.ino, observed.birthtimeNs],
          [beforeRoot.dev, beforeRoot.ino, beforeRoot.birthtimeNs],
        );
      } else
        assert.throws(() => fs.lstatSync(f.owned.root), { code: "ENOENT" });
      const unresolved = fault === "host_removed" || fault === "host_relocated";
      const moved =
        fault === "host_relocated"
          ? fs.lstatSync(relocatedRoot, { bigint: true })
          : null;
      if (moved) {
        assert.ok(moved.isDirectory() && !moved.isSymbolicLink());
        // Windowsではrenameで時刻が変わり得るため、移動先では同じファイルIDを確認する。
        assert.deepEqual(
          [moved.dev, moved.ino],
          [beforeRoot.dev, beforeRoot.ino],
        );
      }
      const noHostEffects = hostPublicationFaultPreload("observe_replay", {
        root: f.owned.root,
        record: f.record,
        locks,
        ...(moved && { relocatedRoot }),
        ...((unresolved || pendingTerminal) && {
          protectedFiles: [f.docker, `${f.docker}.pending`],
        }),
      });
      if (pendingTerminal) {
        const dockerBefore = fs.readFileSync(f.docker);
        const hostOnly = f.run(f.ref, env, "resume", noHostEffects);
        assert.equal(hostOnly.result.status, "blocked");
        assert.equal(hostOnly.result.recoveryId, f.ref);
        assert.equal(hostOnly.result.hostCleanupCompleted, false);
        const home = f.lockHome();
        assert.equal(home.status, "acquired");
        try {
          const refused = f.runDocker(noHostEffects);
          assert.equal(
            refused.result.reason,
            "work_docker_technical_home_unavailable",
          );
          assert.equal(refused.result.recoveryId, f.recoveryId);
        } finally {
          assert.equal(home.lock.release(), true);
        }
        assert.deepEqual(fs.readFileSync(f.record), current);
        assert.deepEqual(fs.readFileSync(pending), pendingTerminal);
        assert.deepEqual(fs.readFileSync(f.docker), dockerBefore);
        const rename = fs.renameSync;
        const remove = fs.rmSync;
        const releases: string[] = [];
        let attemptedPublications = 0;
        const attempted = sub.mock.method(
          fs,
          "renameSync",
          (source: fs.PathLike, dest: fs.PathLike) => {
            if (source === pending && dest === f.record) {
              attemptedPublications++;
              assert.ok(fs.existsSync(hostLock) && fs.existsSync(homeLock));
              throw Error("fixture_host_pending_rename_unconfirmed");
            }
            return rename(source, dest);
          },
        );
        const observeRelease = sub.mock.method(
          fs,
          "rmSync",
          (file: fs.PathLike, options?: fs.RmOptions) => {
            if (file === homeLock || file === hostLock) releases.push(file);
            return remove(file, options);
          },
        );
        try {
          const refused = await f.recoverInProcess();
          assert.equal(refused.status, "blocked");
          assert.equal(refused.recoveryId, f.recoveryId);
          assert.deepEqual(releases, [homeLock, hostLock]);
          assert.equal(attemptedPublications, 1);
          assert.deepEqual(fs.readFileSync(f.record), current);
          assert.deepEqual(fs.readFileSync(pending), pendingTerminal);
          assert.deepEqual(fs.readFileSync(f.docker), dockerBefore);
        } finally {
          observeRelease.mock.restore();
          attempted.mock.restore();
        }
        const hostIdentity = fs.lstatSync(pending, { bigint: true });
        const stopped = spawnRecoveryCommand(f.fixture.root, f.recoveryId, {
          env,
          preload: hostPublicationFaultPreload("docker_terminal_blocked", {
            root: f.owned.root,
            record: f.record,
            locks,
            dockerRecord: f.docker,
          }),
        });
        assert.equal(stopped.status, 2, stopped.stderr);
        assert.match(
          stopped.stderr,
          /^fixture_host_refusal docker_terminal_blocked$/mu,
        );
        assert.equal(JSON.parse(stopped.stdout).recoveryId, f.recoveryId);
        const settledHost = fs.lstatSync(f.record, { bigint: true });
        assert.deepEqual(
          [settledHost.dev, settledHost.ino],
          [hostIdentity.dev, hostIdentity.ino],
        );
        assert.deepEqual(fs.readFileSync(f.record), pendingTerminal);
        assert.throws(() => fs.lstatSync(pending), { code: "ENOENT" });
        assert.deepEqual(fs.readFileSync(f.docker), dockerBefore);
        const dockerPending = fs.readFileSync(`${f.docker}.pending`);
        const recovered = f.runDocker(
          hostPublicationFaultPreload("observe_replay", {
            root: f.owned.root,
            record: f.record,
            locks,
          }),
        );
        assert.equal(
          recovered.result.status,
          "recovered",
          JSON.stringify(recovered),
        );
        assert.equal(recovered.result.recoveryId, f.recoveryId);
        assert.equal(recovered.result.technicalRecoveryCompleted, true);
        assert.equal(recovered.result.taskRecoveryCompleted, false);
        assert.deepEqual(fs.readFileSync(f.docker), dockerPending);
        assert.deepEqual(f.runDocker(noHostEffects), recovered);
        assert.deepEqual(f.observeDispatch(), dispatch);
        peer.assertUnchanged();
        assert.equal(f.finishFixture().status, "settled");
        await peer.finish();
        cleanupConfirmed = true;
        return;
      }
      const resumed = f.runDocker(
        unresolved ? noHostEffects : workRecoveryIsolationPreload,
      );
      peer.assertUnchanged();
      assert.equal(resumed.result.recoveryId, f.recoveryId);
      assert.equal(resumed.result.taskRecoveryCompleted, false);
      if (unresolved) {
        // 物理不存在は移動と区別できず、終端の根拠を作らない。
        assert.equal(resumed.result.status, "blocked");
        assert.equal(resumed.result.technicalRecoveryCompleted, false);
        assert.deepEqual(fs.readFileSync(f.record), current);
      } else {
        assert.equal(
          resumed.result.status,
          "recovered",
          JSON.stringify(resumed),
        );
        assert.equal(resumed.result.technicalRecoveryCompleted, true);
        const final = readWorkHostRecovery(
          recoveryStorageInput(f.repository),
          f.ref,
        );
        assert.equal(final.status, "recorded");
        assert.equal(final.record.cleanup, "confirmed");
        assert.equal(final.record.phase, "terminal");
      }
      assert.throws(() => fs.lstatSync(f.owned.root), { code: "ENOENT" });
      assert.throws(() => fs.lstatSync(pending), { code: "ENOENT" });
      assert.deepEqual(f.observeDispatch(), dispatch);
      const beforeReplay = [
        fs.readFileSync(f.record),
        fs.readFileSync(f.docker),
      ];
      assert.deepEqual(f.runDocker(noHostEffects), resumed);
      assert.deepEqual(
        [fs.readFileSync(f.record), fs.readFileSync(f.docker)],
        beforeReplay,
      );
      assert.throws(() => fs.lstatSync(pending), { code: "ENOENT" });
      peer.assertUnchanged();
      assert.equal(f.handoff.launch.assertLive(), true);
      if (moved) {
        const stillMoved = fs.lstatSync(relocatedRoot, { bigint: true });
        assert.deepEqual(
          [stillMoved.dev, stillMoved.ino, stillMoved.birthtimeNs],
          [moved.dev, moved.ino, moved.birthtimeNs],
        );
        assert.deepEqual(fs.readFileSync(f.record), current);
        // 移動先を消すのは回復処理の責務ではない。試験が自身の移動を取り消す。
        fs.renameSync(relocatedRoot, f.owned.root);
      }
      if (unresolved) f.handoff.settle({ cleanup: "unconfirmed" });
      else assert.equal(f.finishFixture().status, "settled");
      await peer.finish();
      cleanupConfirmed = true;
    });
  }
});

/** 終端の置換後の読戻しだけを失っても、同じ回復参照で清掃を繰り返さない。 @trace ERB-IT-004 */
test("分割Docker未発行回復は置換後の観測不明を保全し再送で再清掃しない", async (t) => {
  if (process.platform !== "win32")
    return t.skip("WindowsのProvider Homeを使用");
  const f = await prepareUnissuedDockerRecoveryFixture(t);
  assert.equal(await f.releaseHost(), true);
  const pending = `${f.docker}.pending`;
  const dispatch = f.observeDispatch();
  let committed = 0;
  let rejectedReads = 0;
  const rename = fs.renameSync;
  const lstat = fs.lstatSync;
  const observePublication = t.mock.method(
    fs,
    "renameSync",
    (src: fs.PathLike, dest: fs.PathLike) => {
      const terminal =
        src === pending &&
        dest === f.docker &&
        JSON.parse(fs.readFileSync(pending, "utf8")).operation.phase ===
          "terminal";
      rename(src, dest);
      if (terminal) committed++;
    },
  );
  const missReadback = t.mock.method(fs, "lstatSync", ((
    ...args: Parameters<typeof lstat>
  ) => {
    if (committed > 0 && args[0] === f.docker) {
      rejectedReads++;
      throw Object.assign(Error("synthetic_terminal_readback"), {
        code: "EIO",
      });
    }
    return lstat(...args);
  }) as typeof fs.lstatSync);
  try {
    const stopped = await f.recoverInProcess();
    assert.equal(stopped.status, "blocked");
    assert.equal(stopped.recoveryId, f.recoveryId);
    assert.ok(
      "taskRecoveryCompleted" in stopped &&
        "technicalRecoveryCompleted" in stopped,
    );
    assert.equal(stopped.taskRecoveryCompleted, false);
    assert.equal(stopped.technicalRecoveryCompleted, false);
    assert.equal(committed, 1);
    assert.ok(rejectedReads > 0);
  } finally {
    missReadback.mock.restore();
    observePublication.mock.restore();
  }
  assert.throws(() => fs.lstatSync(pending), { code: "ENOENT" });
  assert.throws(() => fs.lstatSync(f.owned.root), { code: "ENOENT" });
  const files = [f.docker, f.record];
  const terminal = files.map((file) => fs.readFileSync(file));
  const root = f.owned.root;
  const attempts: string[] = [];
  const narrowPath = (value: fs.PathLike) =>
    typeof value === "string" &&
    (files.includes(value) ||
      files.some((file) => value === `${file}.pending`) ||
      value === root ||
      value.startsWith(root + path.sep));
  const observeRename = t.mock.method(
    fs,
    "renameSync",
    (src: fs.PathLike, dest: fs.PathLike) => {
      if (narrowPath(src) || narrowPath(dest)) attempts.push("rename");
      return rename(src, dest);
    },
  );
  const mkdir = fs.mkdirSync;
  const observeMkdir = t.mock.method(fs, "mkdirSync", ((
    ...args: Parameters<typeof mkdir>
  ) => {
    if (narrowPath(args[0])) attempts.push("mkdir");
    return mkdir(...args);
  }) as typeof fs.mkdirSync);
  const rm = fs.rmSync;
  const observeRemoval = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof rm>) => {
      if (narrowPath(args[0])) attempts.push("rm");
      return rm(...args);
    },
  );
  try {
    const resumed = await f.recoverInProcess();
    assert.equal(resumed.recoveryId, f.recoveryId);
    assert.ok(
      "taskRecoveryCompleted" in resumed &&
        "technicalRecoveryCompleted" in resumed,
    );
    assert.equal(resumed.technicalRecoveryCompleted, true);
    assert.equal(resumed.taskRecoveryCompleted, false);
    assert.deepEqual(attempts, []);
  } finally {
    observeRemoval.mock.restore();
    observeMkdir.mock.restore();
    observeRename.mock.restore();
  }
  assert.deepEqual(
    files.map((file) => fs.readFileSync(file)),
    terminal,
  );
  assert.deepEqual(f.observeDispatch(), dispatch);
  assert.equal(f.finishFixture().status, "settled");
});

/** 短期読取りロックが解放できなければ、それ以上の処置を行わない。 @trace ERB-IT-004 */
test("分割Docker未発行回復は計画読取りのロック解放不明を保全する", async (t) => {
  if (process.platform !== "win32")
    return t.skip("WindowsのProvider Homeを使用");
  const f = await prepareUnissuedDockerRecoveryFixture(t);
  assert.equal(await f.releaseHost(), true);
  const before = [fs.readFileSync(f.record), fs.readFileSync(f.docker)];
  const rm = fs.rmSync;
  const fail = t.mock.method(
    fs,
    "rmSync",
    (file: fs.PathLike, options?: fs.RmOptions) => {
      if (
        path.basename(String(file)).startsWith("execution-model.docker-home.")
      )
        throw Error("synthetic_short_release_unknown");
      rm(file, options);
    },
  );
  let result: Awaited<ReturnType<typeof f.recoverInProcess>>;
  try {
    result = await f.recoverInProcess();
  } finally {
    fail.mock.restore();
  }
  assert.equal(result.status, "blocked");
  assert.equal(result.recoveryId, f.recoveryId);
  assert.equal(result.reason, "work_docker_technical_plan_unconfirmed");
  const failure = discloseWorkDockerRetention(f.root, result);
  assert.equal(failure?.recoveryId, f.recoveryId);
  assert.equal(failure.locks.length, 1);
  assert.ok(failure.locks[0]?.generation);
  assert.deepEqual(
    [fs.readFileSync(f.record), fs.readFileSync(f.docker)],
    before,
  );
  assert.equal(fs.existsSync(f.owned.root), true);
  f.handoff.settle({ cleanup: "unconfirmed" });
});

/** 回復の取得失敗は、取得済みの物理ロックだけを戻し未処置の記録を保全する。 @trace ERB-IT-004 */
test("分割Docker回復の部分取得は他の所有者に触れず取得済みのロックだけを解放する", async (t) => {
  if (process.platform !== "win32")
    return t.skip("WindowsのProvider Homeを使用");
  const releaseBoth = [
    "open:host",
    "held:host",
    "open:home",
    "held:home",
    "remove:home",
    "remove:host",
  ];
  const assertAbsent = (target: string) =>
    assert.throws(() => fs.lstatSync(target), { code: "ENOENT" });
  const rows = [
    ["host-busy", "work_docker_technical_owner_unavailable", ["open:host"]],
    [
      "host-open-failed",
      "work_docker_technical_cleanup_unconfirmed",
      ["open:host"],
    ],
    [
      "home-busy",
      "work_docker_technical_home_unavailable",
      ["open:host", "held:host", "open:home", "remove:host"],
    ],
    [
      "home-open-failed",
      "work_docker_technical_home_unconfirmed",
      ["open:host", "held:host", "open:home", "remove:host"],
    ],
    [
      "host-release-unconfirmed",
      "work_docker_technical_host_lock_unconfirmed",
      ["open:host", "held:host", "open:home", "remove:host"],
    ],
    [
      "reread-unconfirmed",
      "work_docker_technical_cleanup_unconfirmed",
      releaseBoth,
    ],
    [
      "reread-home-release-unconfirmed",
      "work_docker_technical_home_unconfirmed",
      releaseBoth,
    ],
    ["completed", "work_docker_technical_recovered", releaseBoth],
  ] as const;
  for (const [fault, expectedReason, expectedOperations] of rows) {
    await t.test(fault, async (sub) => {
      const f = await prepareUnissuedDockerRecoveryFixture(sub);
      const initial = f.plan();
      assert.ok(initial);
      const hostLock = path.join(f.area, "lock", `coordinator.${f.ref}.lock`);
      const homeLock = path.join(
        f.homeDirectory,
        `executor.provider-home.${initial.home}.lock`,
      );
      const hostBefore =
        fault === "host-busy" ? fs.readFileSync(hostLock) : null;
      if (!hostBefore) assert.equal(await f.releaseHost(), true);
      const competitor =
        fault === "home-busy" || fault === "host-release-unconfirmed"
          ? f.lockHome()
          : null;
      if (competitor) assert.equal(competitor.status, "acquired");
      const homeBefore = competitor ? fs.readFileSync(homeLock) : null;
      const records = [fs.readFileSync(f.record), fs.readFileSync(f.docker)];
      const dispatch = f.observeDispatch();
      const operations: string[] = [];
      const dockerCalls: string[] = [];
      const rejectDockerCall = (operation: string) => {
        dockerCalls.push(operation);
        throw Error("unissued_recovery_must_not_call_docker");
      };
      let rereadRefused = false;
      let pendingWrites = 0;
      let hostRemovalRequests = 0;
      const retainedLocks = new Map<string, Buffer>();
      let observeRecovery = true;
      const open = fs.openSync;
      const remove = fs.rmSync;
      const name = (target: unknown) =>
        target === hostLock ? "host" : target === homeLock ? "home" : null;
      const openMock = sub.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          if (!observeRecovery) return open(...args);
          if (
            args[0] === `${f.record}.pending` ||
            args[0] === `${f.docker}.pending`
          ) {
            if (args[1] !== "r") pendingWrites++;
          }
          if (
            fault.startsWith("reread-") &&
            args[0] === f.docker &&
            operations.includes("held:home") &&
            !operations.includes("remove:home")
          ) {
            rereadRefused = true;
            throw Object.assign(
              new Error("synthetic_recovery_reread_failure"),
              {
                code: "EACCES",
              },
            );
          }
          const physical = args[1] === "wx+" ? name(args[0]) : null;
          if (!physical) return open(...args);
          operations.push(`open:${physical}`);
          if (fault === `${physical}-open-failed`)
            throw Object.assign(new Error("synthetic_lock_open_failure"), {
              code: "EACCES",
            });
          const descriptor = open(...args);
          operations.push(`held:${physical}`);
          return descriptor;
        },
      );
      const removeMock = sub.mock.method(
        fs,
        "rmSync",
        (...args: Parameters<typeof remove>) => {
          if (args[0] === f.owned.root) hostRemovalRequests++;
          const physical = name(args[0]);
          if (physical) operations.push(`remove:${physical}`);
          if (physical === "host" && fault === "host-release-unconfirmed") {
            retainedLocks.set(hostLock, fs.readFileSync(hostLock));
            throw Error("synthetic_host_lock_removal_unconfirmed");
          }
          if (
            physical === "home" &&
            fault === "reread-home-release-unconfirmed"
          ) {
            retainedLocks.set(homeLock, fs.readFileSync(homeLock));
            throw Error("synthetic_home_lock_removal_unconfirmed");
          }
          remove(...args);
        },
      );
      try {
        const result = await recoverWorkDocker(
          f.repository,
          f.recoveryId,
          f.homeDirectory,
          new AbortController().signal,
          () => f.repository.revalidate(),
          {
            cleanup: () => rejectDockerCall("cleanup"),
            inspectAuthentication: () =>
              rejectDockerCall("inspectAuthentication"),
            inspectClosed: () => rejectDockerCall("inspectClosed"),
          },
        );
        observeRecovery = false;
        assert.deepEqual(dockerCalls, []);
        assert.ok(result);
        assert.equal(result.reason, expectedReason);
        assert.equal(result.recoveryId, f.recoveryId);
        assert.deepEqual(operations, expectedOperations);
        assert.deepEqual(f.observeDispatch(), dispatch);
        assert.equal(f.handoff.launch.assertLive(), true);
        if (fault === "completed") {
          assert.equal(result.status, "recovered");
          assert.ok(
            "technicalRecoveryCompleted" in result &&
              result.technicalRecoveryCompleted,
          );
          assert.ok(
            "taskRecoveryCompleted" in result && !result.taskRecoveryCompleted,
          );
          assertAbsent(f.owned.root);
          assertAbsent(homeLock);
          assertAbsent(hostLock);
          return;
        }
        assert.equal(result.status, "blocked");
        assert.equal(rereadRefused, fault.startsWith("reread-"));
        assert.equal(pendingWrites, 0);
        assert.equal(hostRemovalRequests, 0);
        assert.deepEqual(
          [fs.readFileSync(f.record), fs.readFileSync(f.docker)],
          records,
        );
        assert.equal(fs.lstatSync(f.owned.root).isDirectory(), true);
        assertAbsent(`${f.record}.pending`);
        assertAbsent(`${f.docker}.pending`);
        if (hostBefore) assert.deepEqual(fs.readFileSync(hostLock), hostBefore);
        else if (fault === "host-release-unconfirmed") {
          const original = retainedLocks.get(hostLock);
          assert.ok(original);
          assert.deepEqual(fs.readFileSync(hostLock), original);
          assert.equal(
            JSON.stringify(result).includes(
              JSON.parse(original.toString()).generation,
            ),
            false,
          );
        } else assertAbsent(hostLock);
        if (homeBefore) {
          assert.deepEqual(fs.readFileSync(homeLock), homeBefore);
          assert.ok(
            competitor?.status === "acquired" && competitor.lock.assertLive(),
          );
        } else if (fault === "reread-home-release-unconfirmed") {
          const original = retainedLocks.get(homeLock);
          assert.ok(original);
          assert.deepEqual(fs.readFileSync(homeLock), original);
          assert.equal(
            JSON.stringify(result).includes(
              JSON.parse(original.toString()).generation,
            ),
            false,
          );
        } else assertAbsent(homeLock);
      } finally {
        removeMock.mock.restore();
        openMock.mock.restore();
        if (competitor?.status === "acquired")
          assert.equal(competitor.lock.release(), true);
        if (hostBefore) assert.equal(await f.releaseHost(), true);
        if (fault === "completed")
          assert.equal(f.finishFixture().status, "settled");
        else f.handoff.settle({ cleanup: "unconfirmed" });
      }
    });
  }
});

/** 二つの物理解放不明と最終認可失効が重なっても元の回復根拠を失わない。 @trace ERB-IT-004 */
test("分割Docker未発行回復は物理HostとHomeの解放不明を再認可まで非公開で保全する", async (t) => {
  if (process.platform !== "win32")
    return t.skip("WindowsのProvider Homeを使用");
  const f = await prepareUnissuedDockerRecoveryFixture(t);
  assert.equal(await f.releaseHost(), true);
  let allowed = true;
  const rm = fs.rmSync;
  const retainedLocks = new Map<string, Buffer>();
  const fail = t.mock.method(
    fs,
    "rmSync",
    (file: fs.PathLike, options?: fs.RmOptions) => {
      const name = path.basename(String(file));
      if (
        name.startsWith("executor.provider-home.") ||
        name.startsWith("coordinator.host-operation.")
      ) {
        retainedLocks.set(String(file), fs.readFileSync(file));
        allowed = false;
        throw Error("synthetic_physical_release_unknown");
      }
      rm(file, options);
    },
  );
  let result: Awaited<ReturnType<typeof recoverWorkDocker>>;
  try {
    result = await recoverWorkDocker(
      {
        ...f.repository,
        root: f.repository.root,
        purpose: "recovery",
        revalidate: () => allowed && f.repository.revalidate(),
      },
      f.recoveryId,
      f.homeDirectory,
      new AbortController().signal,
      () => allowed,
    );
  } finally {
    fail.mock.restore();
  }
  assert.equal(result?.status, "blocked");
  assert.equal(result.recoveryId, null);
  assert.equal(retainedLocks.size, 2);
  const generations = new Set<string>();
  for (const [file, original] of retainedLocks) {
    assert.deepEqual(fs.readFileSync(file), original);
    const generation = JSON.parse(original.toString()).generation;
    assert.ok(generation);
    assert.equal(JSON.stringify(result).includes(generation), false);
    generations.add(generation);
  }
  assert.equal(generations.size, 2);
  assert.equal(fs.existsSync(f.owned.root), false);
  assert.equal(f.finishFixture().status, "settled");
});

/** Docker発行前に途切れたTask Hostだけを、元の記録で回収する。 @trace ERB-IT-004 */
test("分割Task Hostの回復はDocker記録がない元のHostだけを回収する", async (t) => {
  const {
    fixture,
    root,
    handoff,
    owned,
    ref,
    recovery,
    record,
    attempt,
    releaseHost,
    observeDispatch,
    finishFixture,
    run,
  } = await prepareTaskHostRecoveryFixture(t);
  const before = fs.readFileSync(record);
  const dispatchBefore = observeDispatch();
  assert.equal(run().result.status, "blocked");
  assert.deepEqual(fs.readFileSync(record), before);
  assert.equal(fs.existsSync(owned.root), true);
  assert.equal(await releaseHost(), true);
  assert.equal(
    (
      await recoverExecution(
        { recoveryId: ref },
        { rootCapability: root },
        AbortSignal.abort(),
      )
    ).status,
    "blocked",
  );
  assert.deepEqual(fs.readFileSync(record), before);

  const pending = path.join(
    recovery,
    `docker-task.${"1".repeat(64)}.${"2".repeat(64)}.json.pending`,
  );
  fs.writeFileSync(pending, "{}\n", { flag: "wx" });
  const unconfirmed = run();
  assert.equal(unconfirmed.result.status, "blocked");
  assert.equal(unconfirmed.result.recoveryId, ref);
  assert.equal(unconfirmed.result.hostCleanupCompleted, false);
  assert.deepEqual(fs.readFileSync(record), before);
  assert.equal(fs.existsSync(owned.root), true);
  assert.equal(fs.readFileSync(pending, "utf8"), "{}\n");
  fs.unlinkSync(pending);

  const rootOnHold = `${owned.root}.fixture`;
  assert.equal(path.dirname(owned.root), fixture.parent);
  assert.equal(path.dirname(rootOnHold), fixture.parent);
  assert.equal(fs.existsSync(rootOnHold), false);
  fs.renameSync(owned.root, rootOnHold);
  try {
    const disappeared = run();
    assert.equal(disappeared.result.status, "blocked");
    assert.equal(disappeared.result.recoveryId, ref);
    assert.equal(disappeared.result.hostCleanupCompleted, false);
    assert.equal(fs.existsSync(rootOnHold), true);
    assert.deepEqual(fs.readFileSync(record), before);
    fs.mkdirSync(owned.root);
    const replacement = run();
    assert.equal(replacement.result.status, "blocked");
    assert.equal(replacement.result.recoveryId, ref);
    assert.equal(fs.existsSync(owned.root), true);
    assert.deepEqual(fs.readFileSync(record), before);
  } finally {
    if (fs.existsSync(owned.root)) fs.rmdirSync(owned.root);
    fs.renameSync(rootOnHold, owned.root);
  }

  const recovered = run();
  assert.equal(recovered.result.status, "recovered", JSON.stringify(recovered));
  assert.equal(recovered.result.hostCleanupCompleted, true);
  assert.equal(recovered.code, 0);
  assert.equal(fs.existsSync(owned.root), false);
  const settled = fs.readFileSync(record);
  const saved = JSON.parse(settled.toString("utf8"));
  assert.equal(saved.record.phase, "terminal");
  assert.equal(saved.record.cleanup, "confirmed");
  assert.deepEqual(saved.attempt, attempt);
  assert.equal(run().result.status, "recovered");
  assert.deepEqual(fs.readFileSync(record), settled);
  assert.deepEqual(observeDispatch(), dispatchBefore);
  assert.equal(handoff.launch.assertLive(), true);
  assert.equal(finishFixture().status, "settled");
});

/** 同じ試験子のcloseを有界に確認する。終了要求の受理を終了と見なさない。 @trace PRL-IT-013 */
async function stopFixtureRecoveryOwner(
  request: () => boolean,
  closed: Promise<unknown[]>,
  expected: readonly [number | null, NodeJS.Signals | null],
  timeout = 10_000,
) {
  assert.equal(request(), true, "fixture_recovery_owner_stop_not_accepted");
  const timer = new AbortController();
  try {
    const result = await Promise.race([
      closed,
      waitForWorkTimer(timeout, undefined, { signal: timer.signal }).then(
        () => {
          throw Error("fixture_recovery_owner_close_unconfirmed");
        },
      ),
    ]);
    assert.deepEqual(result, expected);
  } finally {
    timer.abort();
  }
}

/** 回復へ進む条件を、停止要求・元の子のclose・終了種別に分ける。 @trace PRL-IT-013 */
test("回復試験の所有者停止は未確認の終了を確定しない", async () => {
  const expected = [null, "SIGKILL"] as const;
  let requests = 0;
  const accepted = () => ++requests > 0;
  const pending = new Promise<unknown[]>(() => {});
  await assert.rejects(
    stopFixtureRecoveryOwner(() => false, pending, expected),
    /fixture_recovery_owner_stop_not_accepted/u,
  );
  const issueError = Error("fixture_recovery_owner_stop_failed");
  await assert.rejects(
    stopFixtureRecoveryOwner(
      () => {
        throw issueError;
      },
      pending,
      expected,
    ),
    issueError,
  );
  await assert.rejects(
    stopFixtureRecoveryOwner(accepted, pending, expected, 1),
    /fixture_recovery_owner_close_unconfirmed/u,
  );
  assert.equal(requests, 1);
  let confirmClose: (result: unknown[]) => void = () => assert.fail();
  const close = new Promise<unknown[]>((resolve) => {
    confirmClose = resolve;
  });
  let confirmed = false;
  const stopped = stopFixtureRecoveryOwner(accepted, close, expected).then(
    () => {
      confirmed = true;
    },
  );
  await Promise.resolve();
  assert.equal(confirmed, false);
  confirmClose([...expected]);
  await stopped;
  assert.equal(confirmed, true);
  assert.equal(requests, 2);
  await assert.rejects(
    stopFixtureRecoveryOwner(accepted, Promise.resolve([1, null]), expected),
    { code: "ERR_ASSERTION" },
  );
  assert.equal(requests, 3);
});

/** 実際の書込み・排他所有者を停止し、元世代だけを別CLIで回復する。 @trace PRL-IT-013 @trace ERB-IT-004 */
test("Host Windows: 分割回復CLIは実Ownerの終了後に元のHostと試行だけを回復する", async (t) => {
  if (process.platform !== "win32") return t.skip("Windowsの起動とHomeを観測");
  for (const mode of ["host", "docker", "docker-exit", "auth"] as const) {
    await t.test(mode, async (sub) => {
      let cleanupConfirmed = false;
      const fixture = createHostNamespaceFixture(sub, () => cleanupConfirmed);
      const area = path.join(fixture.root, ".crdd");
      const locks = path.join(area, "lock");
      const recovery = path.join(area, "recovery");
      const local = path.join(area, "fixture-profile");
      const env = { ...process.env, LOCALAPPDATA: local };
      assert.equal(
        prepareFixtureWorkStorage(
          { root: { directory: fixture.root }, revalidate: () => true },
          () => prepareExecutionStorageIgnore(fixture.input.root),
        ).status,
        "ready",
      );
      const child = spawn(
        process.execPath,
        [
          "--import",
          workRecoveryIsolationPreload,
          fileURLToPath(
            new URL("../fixtures/work-recovery-owner.ts", import.meta.url),
          ),
          mode,
          fixture.root,
        ],
        {
          cwd: fixture.root,
          env,
          windowsHide: true,
          stdio: ["pipe", "ignore", "inherit", "ipc"],
        },
      );
      const closed = once(child, "close");
      let terminationRequested = false;
      const stop = (normal = false) => {
        assert.equal(terminationRequested, false);
        terminationRequested = true;
        return stopFixtureRecoveryOwner(
          () =>
            normal ? child.send("exit-without-cleanup") : child.kill("SIGKILL"),
          closed,
          normal ? [0, null] : [null, "SIGKILL"],
        );
      };
      const observe = observeRecoveryFixtureEntry;
      try {
        const [packet] = await Promise.race([
          once(child, "message", { signal: AbortSignal.timeout(20_000) }),
          closed.then(([code, signal]) => {
            throw Error(`fixture_owner_exited_before_ready:${code}:${signal}`);
          }),
        ]);
        const {
          pid,
          taskId,
          attemptId,
          dispatch,
          hostRecoveryId,
          dockerRecoveryId,
          authIntentHash,
          preparedAuth,
        } = packet as {
          pid: number;
          taskId: string;
          attemptId: string;
          dispatch: LockReference;
          hostRecoveryId: string;
          dockerRecoveryId?: string;
          authIntentHash?: string;
          preparedAuth?: Record<string, unknown>;
        };
        assert.equal(pid, child.pid);
        assert.notEqual(pid, process.pid);
        assert.match(
          taskId,
          /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u,
        );
        assert.match(hostRecoveryId, /^host-operation\.OP-[0-9]{6,}$/u);
        assert.equal(Boolean(dockerRecoveryId), mode !== "host");
        const recoveryId = dockerRecoveryId ?? hostRecoveryId;
        const launched = await observeExecutionProcess(pid);
        assert.ok(launched?.started);
        const task = path.join(area, "works", "tasks", `${taskId}.json`);
        const queue = path.join(area, "workspaces", "direct", "queue.json");
        const beforeTask = fs.readFileSync(task);
        const savedTask = JSON.parse(beforeTask.toString());
        assert.equal(savedTask.id, taskId);
        assert.equal(
          savedTask.title,
          mode === "auth"
            ? "auth-create-verification"
            : "stopped-recovery-owner",
        );
        assert.equal(savedTask.attempts[0].id, attemptId);
        assert.equal(savedTask.attempts[0].state, "dispatching");
        assert.equal(
          savedTask.attempts[0].launchGeneration,
          dispatch.generation,
        );
        assert.deepEqual(savedTask.attempts[0].launchProcess, launched);
        const beforeQueue = fs.readFileSync(queue);
        const operationId = hostRecoveryId.slice("host-operation.".length);
        const hostRoot = path.join(fixture.parent, operationId);
        const hostRecord = path.join(
          recovery,
          `host-operation.${taskId}.${operationId}.json`,
        );
        const stateFiles = [hostRecord];
        const lockRequests = [
          {
            directory: locks,
            name: `coordinator.${hostRecoveryId}.lock`,
            identity: `host-operation:${operationId}`,
          },
        ];
        if (dockerRecoveryId) {
          const reference = parseDockerTaskRecoveryId(dockerRecoveryId);
          assert.ok(reference);
          const candidates = fs
            .readdirSync(recovery)
            .filter(
              (name) =>
                name.startsWith(
                  `docker-task.${taskId}.${reference.operationNonce}.`,
                ) && name.endsWith(".json"),
            );
          assert.equal(candidates.length, 1);
          const candidate = candidates[0];
          assert.ok(candidate);
          const recordPath = path.join(recovery, candidate);
          const saved = JSON.parse(fs.readFileSync(recordPath, "utf8"));
          assert.equal(saved.operation.recoveryId, dockerRecoveryId);
          const home = JSON.parse(
            saved.operation.identityJson,
          ).stableLogicalHomeBindingHash;
          assert.match(home, /^[a-f0-9]{64}$/u);
          stateFiles.push(recordPath);
          lockRequests.push({
            directory: path.join(local, ...PROVIDER_HOME_ROOT_SEGMENTS),
            name: `executor.provider-home.${home}.lock`,
            identity: `provider-home:${home}`,
          });
        }
        assert.equal(dispatch.directory, locks);
        assert.match(
          dispatch.name,
          /^execution-model\.dispatch\.[a-f0-9]{64}\.lock$/u,
        );
        lockRequests.push({
          directory: locks,
          name: dispatch.name,
          identity: dispatch.identity,
        });
        const owned = lockRequests.map((request) => {
          const file = path.join(request.directory, request.name);
          const original = observe(file);
          assert.ok(Buffer.isBuffer(original.content));
          const record = JSON.parse(original.content.toString());
          assert.equal(record.owner.processId, pid);
          assert.equal(record.identity, request.identity);
          assert.deepEqual(observeLockGeneration(request), {
            status: "present",
            generation: record.generation,
          });
          return { request, file, original, generation: record.generation };
        });
        assert.equal(owned.at(-1)?.generation, dispatch.generation);
        const beforeRecords = stateFiles.map((file) => fs.readFileSync(file));
        const beforeRoot = observe(hostRoot);
        const repository = borrowCoordinatorRecoveryRepository(
          fixture.input.root,
          fixture.root,
        );
        assert.ok(repository);
        const storage = recoveryStorageInput(repository);
        const observeAuthIntent = () => {
          assert.ok(authIntentHash);
          return observeWorkAuthCreateIntent(repository, {
            recoveryId,
            hostRecoveryId,
            taskId,
            attemptId,
            workspaceId: "direct",
            stateSha256: authIntentHash,
          });
        };
        if (mode === "auth") {
          const bytes = beforeRecords[1];
          assert.ok(bytes);
          const observed = observeAuthIntent();
          assert.equal(
            observed.version.payloadSha256,
            createHash("sha256").update(bytes).digest("hex"),
          );
          assert.equal(
            observed.operation.execution.providerStart,
            "not_started",
          );
          assert.deepEqual(
            observed.operation,
            JSON.parse(bytes.toString()).operation,
          );
          const parent = await observePendingWorkAuthCreate(
            fixture.root,
            fixture.input.root,
            pid,
            preparedAuth,
          );
          assert.equal(parent.packet.recoveryId, recoveryId);
          assert.equal(parent.locks.length, 3);
          for (const changed of [
            { pid: process.pid },
            { stateSha256: "0".repeat(64) },
            { dispatch: { ...dispatch, generation: "other-generation" } },
          ])
            await assert.rejects(
              observePendingWorkAuthCreate(
                fixture.root,
                fixture.input.root,
                pid,
                { ...preparedAuth, ...changed },
              ),
            );
          const resource =
            observed.operation.resources?.snapshot.resources.find(
              (row) => row.key === "create_subscription_auth_probe",
            );
          assert.ok(resource);
          const notice = {
            ...parent.packet,
            event: "created",
            containerName: resource.identity.name,
            ownershipLabel: resource.identity.ownershipLabel,
            image: DIAGNOSTIC_IMAGE,
            dockerId: "a".repeat(64),
            receiptRegistered: false,
            providerStarted: false,
            createCli: {
              status: 0,
              signal: null,
              pid: pid + 1,
              stdoutBytes: 65,
              stderrBytes: 0,
            },
          };
          assert.equal(
            verifyWorkAuthCreationPacket(
              notice,
              parent.packet,
              observed.operation,
            ).id,
            notice.dockerId,
          );
          for (const changed of [
            { stateSha256: "0".repeat(64) },
            { ownershipLabel: "foreign" },
            { providerStarted: true },
          ])
            assert.throws(() =>
              verifyWorkAuthCreationPacket(
                { ...notice, ...changed },
                parent.packet,
                observed.operation,
              ),
            );
        } else assert.equal(authIntentHash, undefined);

        const peer = await preparePeerRecoveryFixture(sub, fixture);
        const run = (allowAuthEffect = false) =>
          runRecoveryCommand(fixture.root, recoveryId, {
            env,
            ...(mode === "auth"
              ? {
                  preload: stoppedAuthRecoveryPreload(allowAuthEffect),
                  testModuleMocks: true,
                }
              : { preload: workRecoveryIsolationPreload }),
          });
        const assertUntouched = () => {
          assert.deepEqual(
            stateFiles.map((file) => fs.readFileSync(file)),
            beforeRecords,
          );
          assert.deepEqual(observe(hostRoot), beforeRoot);
          assert.deepEqual(fs.readFileSync(task), beforeTask);
          assert.deepEqual(fs.readFileSync(queue), beforeQueue);
          peer.assertUnchanged();
          for (const { file, original } of owned)
            assert.deepEqual(observe(file), original);
        };
        assert.equal(run().result.status, "blocked");
        assertUntouched();
        await stop(mode === "docker-exit");
        assert.equal((await observeExecutionProcess(pid))?.started, null);
        if (mode === "auth")
          assert.equal(
            observeAuthIntent().version.payloadSha256,
            authIntentHash,
          );
        assert.equal(run().result.status, "blocked");
        assertUntouched();

        if (mode === "docker") {
          const first = owned[0];
          const last = owned.at(-1);
          assert.ok(first && last && last !== first);
          const unlink = fs.unlinkSync;
          const removed: string[] = [];
          const denyRemoval = sub.mock.method(
            fs,
            "unlinkSync",
            (file: fs.PathLike) => {
              if (owned.some((entry) => entry.file === file)) {
                removed.push(String(file));
                throw Error("fixture_stop_lock_unlink_must_not_be_issued");
              }
              unlink(file);
            },
          );
          try {
            assert.throws(
              () =>
                removeStoppedWorkFixtureLocks(owned, (file) =>
                  file === last.file
                    ? { ...observe(file), identity: [] }
                    : observe(file),
                ),
              { code: "ERR_ASSERTION" },
            );
            let firstReads = 0;
            assert.throws(
              () =>
                removeStoppedWorkFixtureLocks(owned, (file) => {
                  const current = observe(file);
                  return file === first.file && ++firstReads === 2
                    ? {
                        ...current,
                        content: Buffer.from("different lock bytes"),
                      }
                    : current;
                }),
              { code: "ERR_ASSERTION" },
            );
            assert.equal(firstReads, 2);
            assert.deepEqual(removed, []);
            assertUntouched();
          } finally {
            denyRemoval.mock.restore();
          }
        }
        removeStoppedWorkFixtureLocks(owned);
        if (mode === "auth") {
          saveFixtureRestartResult(
            {
              repository,
              recoveryId,
              plan: () => {
                const plan = planWorkDockerRecovery(storage, recoveryId);
                return plan?.status === "ready" ? plan : null;
              },
            },
            "confirmed",
          );
        }
        const completed = run(true);
        assert.equal(completed.code, 0, JSON.stringify(completed));
        assert.equal(
          completed.result.status,
          "recovered",
          JSON.stringify(completed),
        );
        assert.equal(completed.result.recoveryId, recoveryId);
        assert.equal(completed.result.technicalRecoveryCompleted, true);
        assert.equal(
          completed.result.taskRecoveryCompleted,
          true,
          JSON.stringify(completed),
        );
        assert.throws(() => fs.lstatSync(hostRoot), { code: "ENOENT" });
        const host = readWorkHostRecovery(storage, hostRecoveryId);
        assert.equal(host.status, "recorded");
        assert.equal(host.record.phase, "terminal");
        assert.equal(host.record.cleanup, "confirmed");
        if (mode === "auth") {
          const observed = readWorkDockerRecovery(storage, recoveryId);
          assert.equal(observed.status, "recorded");
          assert.equal(
            observed.record.dockerRestart?.result?.status,
            "completed",
          );
          const auth = observed.record.resources?.checkpoints.find(
            (row) => row.key === "create_subscription_auth_probe",
          );
          assert.equal(auth?.receiptSource, null);
          assert.equal(auth?.observation, "absent");
          assert.match(auth?.absenceEvidenceSha256 ?? "", /^[a-f0-9]{64}$/u);
        }
        assert.deepEqual(JSON.parse(fs.readFileSync(task, "utf8")), {
          ...savedTask,
          attempts: [
            {
              ...savedTask.attempts[0],
              state: "terminal",
              outcome: "interrupted",
            },
          ],
        });
        peer.assertUnchanged();
        const terminal = [task, ...stateFiles].map((file) =>
          fs.readFileSync(file),
        );
        assert.equal(run().result.status, "recovered");
        assert.deepEqual(
          [task, ...stateFiles].map((file) => fs.readFileSync(file)),
          terminal,
        );
        assert.deepEqual(fs.readFileSync(queue), beforeQueue);
        peer.assertUnchanged();
        for (const { request } of owned)
          assert.deepEqual(observeLockGeneration(request), {
            status: "missing",
          });
        await peer.finish();
        cleanupConfirmed = true;
      } finally {
        try {
          if (
            !terminationRequested &&
            child.exitCode === null &&
            child.signalCode === null
          )
            await stop();
        } finally {
          // もう一度停止を要求せず、終了未確認なら証跡は残す。
          if (child.connected) child.disconnect();
          child.stdin?.destroy();
          child.unref();
        }
      }
    });
  }
});

/**
 * 別CLIは元起動の終了後だけ処置し、別Workspaceの確定と競合しない。
 * @trace ERB-IT-004
 * @trace PRL-IT-011
 */
test("分割Host回復CLIは終了した元の起動を中断として同じ試行に保存する", async (t) => {
  if (process.platform !== "win32") return t.skip("Windowsの起動観測を使用");
  const child = spawn(process.execPath, ["-e", "process.stdin.resume()"], {
    stdio: ["pipe", "ignore", "ignore"],
    windowsHide: true,
  });
  const closed = once(child, "close");
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await closed;
  });
  await once(child, "spawn");
  assert.ok(child.pid);
  const observed = await observeExecutionProcess(child.pid);
  assert.ok(observed?.started);
  const identity = { ...observed, started: observed.started };
  const f = await prepareTaskHostRecoveryFixture(t);
  const taskFile = path.join(
    f.area,
    "works",
    "tasks",
    `${f.attempt.taskId}.json`,
  );
  const saved = JSON.parse(fs.readFileSync(taskFile, "utf8"));
  assert.equal(saved.attempts[0].id, f.attempt.attemptId);
  // 引渡し時は自プロセスの情報だけを保存する。本試験では終了させる専用の子を有限の保存入力にする。
  saved.attempts[0].launchProcess = identity;
  fs.writeFileSync(taskFile, `${JSON.stringify(saved, null, 2)}\n`);
  const [originalTask, originalQueue] = f.observeDispatch();
  assert.ok(originalTask && originalQueue);
  assert.deepEqual(
    JSON.parse(originalTask.toString()).attempts[0].launchProcess,
    identity,
  );
  assert.equal(await f.releaseHost(), true);

  const whileAlive = f.run();
  assert.equal(whileAlive.code, 0);
  assert.equal(whileAlive.result.hostCleanupCompleted, true);
  assert.equal(whileAlive.result.taskRecoveryCompleted, false);
  assert.deepEqual(f.observeDispatch(), [originalTask, originalQueue]);

  assert.equal(child.kill(), true);
  await closed;
  assert.equal(
    (await observeExecutionProcess(identity.pid))?.started,
    null,
    "終了した子のPIDを同じOSで明示不存在として観測できること",
  );
  const lockFile = path.join(f.area, "lock", f.handoff.launch.reference.name);
  const originalLock = fs.readFileSync(lockFile);
  const retained = f.run();
  assert.equal(retained.result.taskRecoveryCompleted, false);
  assert.deepEqual(fs.readFileSync(lockFile), originalLock);
  assert.deepEqual(f.observeDispatch(), [originalTask, originalQueue]);

  // この試験が作った実行枠を、元の子の終了と本文不変を確認した後にだけ処置する。
  fs.unlinkSync(lockFile);
  const host = fs.readFileSync(f.record);
  const hostLock = path.join(f.area, "lock", `coordinator.${f.ref}.lock`);
  const remove = fs.rmSync;
  let changedAfterRelease = false;
  const replace = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      remove(...args);
      if (args[0] === hostLock && !changedAfterRelease) {
        const record = JSON.parse(host.toString());
        fs.writeFileSync(
          f.record,
          `${JSON.stringify({ ...record, revision: record.revision + 1 }, null, 2)}\n`,
        );
        changedAfterRelease = true;
      }
    },
  );
  try {
    const replaced = await recoverExecution(
      { recoveryId: f.ref },
      { rootCapability: f.root },
      new AbortController().signal,
    );
    assert.equal(changedAfterRelease, true);
    assert.equal(replaced.status, "recovered");
    assert.equal("confirmation" in replaced, false);
    assert.equal(
      "taskRecoveryCompleted" in replaced && replaced.taskRecoveryCompleted,
      false,
    );
    assert.deepEqual(f.observeDispatch(), [originalTask, originalQueue]);
  } finally {
    replace.mock.restore();
    fs.writeFileSync(f.record, host);
  }
  const repo = getRepository(f.fixture.root);
  assert.equal(repo.status, "completed");
  const baseCommit = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: f.fixture.root,
    encoding: "utf8",
    windowsHide: true,
  }).trim();
  const otherWorkspace = "04000000-0000-4000-8000-000000000011";
  const access = {
    root: { directory: f.fixture.root },
    principalId: "test-owner",
    revalidate: () => true,
  };
  assert.equal(
    createAuthorizedWorkWorkspace(
      f.fixture.root,
      otherWorkspace,
      "別の作業領域",
      access.revalidate,
      () =>
        createWorktree(repo.capability, {
          ...workspaceWorktreeTarget(otherWorkspace),
          baseCommit,
        }),
    ).status,
    "completed",
  );
  const created = createAuthorizedWorkDefinition(
    access,
    {
      kind: "task",
      title: "別Workspaceで回復中のTask",
      objectiveId: null,
      definition: {
        instruction: "別の試行",
        acceptanceCriteria: ["別の結果"],
        allowedPaths: ["result.txt"],
        readPaths: [],
      },
    },
    access.revalidate,
  );
  assert.equal(created.status, "created");
  const otherTask = created.id;
  const admission = admitAuthorizedWorkAttempt(
    access,
    {
      requester: { kind: "local", principalId: access.principalId },
      kind: "task",
      taskId: otherTask,
      workspaceId: otherWorkspace,
    },
    () => true,
  );
  assert.equal(admission.status, "queued");
  const other = await prepareAuthorizedWorkHandoff(
    { ...access, confirmWorkspace: () => true },
    otherWorkspace,
    { taskId: otherTask, attemptId: admission.attemptId },
  );
  assert.equal(other.status, "prepared");
  t.after(() => {
    if (other.launch.assertLive())
      other.settle({ cleanup: "confirmed", outcome: "cancelled" });
  });
  const otherTaskFile = path.join(
    f.area,
    "works",
    "tasks",
    `${otherTask}.json`,
  );
  const otherQueueFile = path.join(
    f.area,
    "workspaces",
    otherWorkspace,
    "queue.json",
  );
  const otherLock = path.join(f.area, "lock", other.launch.reference.name);
  let otherSettlement: ReturnType<typeof other.settle> | undefined;
  // Host回収と試行の終端保存は別の確定点。後者の候補が残った場合だけ、同じ参照で続きを確定する。
  const pending = `${taskFile}.pending`;
  const rename = fs.renameSync;
  let attemptedPublication = 0;
  const failTaskPublication = t.mock.method(
    fs,
    "renameSync",
    (source: fs.PathLike, destination: fs.PathLike) => {
      if (source === pending && destination === taskFile) {
        attemptedPublication++;
        // Directの中断結果がまだ確定していない間に、別の実行枠を閉じる。
        otherSettlement = other.settle({
          cleanup: "confirmed",
          outcome: "completed",
        });
        throw Error("fixture_interruption_publication_unconfirmed");
      }
      return rename(source, destination);
    },
  );
  try {
    const uncertain = await recoverExecution(
      { recoveryId: f.ref },
      { rootCapability: f.root },
      new AbortController().signal,
    );
    assert.equal(attemptedPublication, 1);
    assert.deepEqual(otherSettlement, {
      status: "settled",
      state: "terminal",
      item: other.item,
    });
    assert.equal(uncertain.status, "recovered");
    assert.equal(uncertain.recoveryId, f.ref);
    assert.equal(
      "hostCleanupCompleted" in uncertain && uncertain.hostCleanupCompleted,
      true,
    );
    assert.equal(
      "taskRecoveryCompleted" in uncertain && uncertain.taskRecoveryCompleted,
      false,
    );
    assert.equal(
      "taskRecoveryReason" in uncertain && uncertain.taskRecoveryReason,
      "work_host_attempt_unconfirmed",
    );
    assert.deepEqual(f.observeDispatch(), [originalTask, originalQueue]);
    assert.deepEqual(fs.readFileSync(f.record), host);
    assert.equal(fs.existsSync(f.owned.root), false);
  } finally {
    failTaskPublication.mock.restore();
  }
  const candidate = fs.readFileSync(pending);
  const otherTerminal = fs.readFileSync(otherTaskFile);
  const otherQueue = fs.readFileSync(otherQueueFile);
  assert.deepEqual(JSON.parse(otherTerminal.toString()).attempts, [
    {
      id: other.item.attemptId,
      workspaceId: otherWorkspace,
      requester: { kind: "local", principalId: "test-owner" },
      state: "terminal",
      origin: "task",
      launchGeneration: other.launch.reference.generation,
      outcome: "completed",
    },
  ]);
  assert.deepEqual(JSON.parse(otherQueue.toString()), []);
  assert.equal(fs.existsSync(otherLock), false);
  assert.equal(
    JSON.parse(candidate.toString()).attempts[0].outcome,
    "interrupted",
  );
  assert.equal(fs.existsSync(lockFile), false);
  // 同じHost回復を別CLIで再送し、再取得した実行枠の解放だけを失敗させる。
  const preload = `data:text/javascript,${encodeURIComponent(`
import fs from "node:fs";
const target = ${JSON.stringify(lockFile)};
const remove = fs.rmSync;
fs.rmSync = (file, ...options) => {
  if (file === target) throw Error("fixture_dispatch_release_unconfirmed");
  return remove(file, ...options);
};
`)}`;
  const retainedRelease = runRecoveryCommand(f.fixture.root, f.ref, {
    preload,
  });
  assert.equal(retainedRelease.code, 0);
  assert.equal(retainedRelease.result.status, "recovered");
  assert.equal(retainedRelease.result.recoveryId, f.ref);
  assert.equal(retainedRelease.result.hostCleanupCompleted, true);
  assert.equal(retainedRelease.result.technicalRecoveryCompleted, true);
  assert.equal(retainedRelease.result.taskRecoveryCompleted, false);
  assert.equal(
    retainedRelease.result.taskRecoveryReason,
    "work_host_attempt_unconfirmed",
  );
  const workRecoveryId = retainedRelease.result.workRecoveryId;
  assert.match(workRecoveryId, /^work-write\.[a-f0-9]{64}$/u);
  const inspected = f.inspect(workRecoveryId);
  assert.equal(inspected.result.observationState, "recorded");
  assert.equal(inspected.result.recoveryId, workRecoveryId);
  assert.deepEqual(inspected.result.record.attempt, {
    kind: "attempt",
    taskId: f.attempt.taskId,
    attemptId: f.attempt.attemptId,
    workspaceId: f.attempt.workspaceId,
  });
  assert.equal(inspected.result.record.lockCount, 1);
  const residual = fs.readFileSync(lockFile);
  const retainedGeneration = JSON.parse(residual.toString()).generation;
  assert.equal(typeof retainedGeneration, "string");
  assert.notEqual(retainedGeneration, "");
  assert.notEqual(retainedGeneration, f.handoff.launch.reference.generation);
  assert.equal(
    JSON.parse(
      fs.readFileSync(
        path.join(
          f.recovery,
          workWriteRecoveryFixtureName(workRecoveryId, `t-${f.attempt.taskId}`),
        ),
        "utf8",
      ),
    ).locks[0].generation,
    retainedGeneration,
  );
  assert.equal(
    JSON.stringify(retainedRelease.result).includes(retainedGeneration),
    false,
  );
  assert.equal(
    JSON.stringify(inspected.result).includes(retainedGeneration),
    false,
  );
  assert.deepEqual(f.observeDispatch(), [candidate, originalQueue]);
  assert.deepEqual(fs.readFileSync(f.record), host);
  assert.equal(fs.existsSync(f.owned.root), false);
  assert.equal(f.run().result.taskRecoveryCompleted, false);
  assert.deepEqual(fs.readFileSync(lockFile), residual);
  // 手動の解放を模し、このfixtureの元実行枠に対応した残存だけを処置する。
  fs.unlinkSync(lockFile);
  const settled = f.run();
  assert.equal(settled.code, 0);
  assert.equal(settled.result.recoveryId, f.ref);
  assert.equal(settled.result.hostCleanupCompleted, true);
  assert.equal(
    settled.result.taskRecoveryCompleted,
    true,
    JSON.stringify(settled.result),
  );
  const [updated, queue] = f.observeDispatch();
  assert.ok(updated);
  assert.deepEqual(updated, candidate);
  assert.equal(fs.existsSync(pending), false);
  const before = JSON.parse(originalTask.toString());
  assert.deepEqual(JSON.parse(updated.toString()), {
    ...before,
    attempts: before.attempts.map((attempt: { id: string }) =>
      attempt.id === f.attempt.attemptId
        ? { ...attempt, state: "terminal", outcome: "interrupted" }
        : attempt,
    ),
  });
  assert.deepEqual(queue, originalQueue);
  assert.deepEqual(fs.readFileSync(f.record), host);
  assert.equal(fs.existsSync(lockFile), false);
  assert.deepEqual(f.run(), settled);
  assert.deepEqual(f.observeDispatch(), [updated, originalQueue]);
  assert.deepEqual(fs.readFileSync(otherTaskFile), otherTerminal);
  assert.deepEqual(fs.readFileSync(otherQueueFile), otherQueue);
  assert.equal(fs.existsSync(otherLock), false);
});

/** 回収の着手印は、同じHostを削除した証拠ではない。 @trace ERB-IT-004 */
test("分割Task Hostの保存直後に実体が移動したら再送でも回収済みにしない", async (t) => {
  const { fixture, root, owned, ref, record, releaseHost, run, finishFixture } =
    await prepareTaskHostRecoveryFixture(t);
  assert.equal(await releaseHost(), true);
  const parked = `${owned.root}.fixture`;
  assert.equal(path.dirname(owned.root), fixture.parent);
  assert.equal(path.dirname(parked), fixture.parent);
  assert.equal(fs.existsSync(parked), false);
  const rename = fs.renameSync;
  let moved = false;
  const moveAfterPublication = t.mock.method(
    fs,
    "renameSync",
    (src: fs.PathLike, dest: fs.PathLike) => {
      rename(src, dest);
      if (
        dest === record &&
        !moved &&
        JSON.parse(fs.readFileSync(record, "utf8")).record.cleanup === "pending"
      ) {
        rename(owned.root, parked);
        moved = true;
      }
    },
  );
  const first = await (async () => {
    try {
      return await recoverExecution(
        { recoveryId: ref },
        { rootCapability: root },
        new AbortController().signal,
      );
    } finally {
      moveAfterPublication.mock.restore();
    }
  })();
  assert.equal(moved, true);
  assert.equal(first.status, "blocked");
  assert.equal(first.recoveryId, ref);
  const before = fs.readFileSync(record);
  assert.equal(JSON.parse(before.toString("utf8")).record.cleanup, "unknown");
  const retried = run();
  assert.equal(retried.result.status, "blocked");
  assert.equal(retried.result.recoveryId, ref);
  assert.equal(retried.result.hostCleanupCompleted, false);
  assert.equal(fs.existsSync(parked), true);
  assert.deepEqual(fs.readFileSync(record), before);
  fs.renameSync(parked, owned.root);
  assert.equal(run().result.status, "recovered");
  assert.equal(fs.existsSync(owned.root), false);
  assert.equal(finishFixture().status, "settled");
});

/** 形式が正しく元Hostを指すDocker開始記録でも回収を拒否する。 @trace ERB-IT-004 */
test("分割Task Host回復は発行前でも同じHostの確定Docker記録と途中版を保全する", async (t) => {
  const {
    owned,
    attempt,
    ref,
    recovery,
    record,
    handoff,
    releaseHost,
    observeDispatch,
    run,
  } = await prepareTaskHostRecoveryFixture(t);
  const fixed = createResourceOperationFixture().identity;
  const registered = await registerWorkHostDockerIntent(
    owned,
    ({ operationId, repositoryBinding }) =>
      `${JSON.stringify({ ...fixed, operationId, repositoryBinding, recoveryCorrelationId: attempt.attemptId })}\n`,
  );
  assert.ok(registered);
  assert.equal(registered.status, "saved");
  const dock = path.join(
    recovery,
    `docker-task.${attempt.taskId}.${fixed.operationNonce}.${fixed.stableLogicalHomeBindingHash.slice(0, 32)}.json`,
  );
  assert.equal(
    JSON.parse(fs.readFileSync(dock, "utf8")).operation.recoveryId,
    registered.record.operation.recoveryId,
  );
  assert.equal(await releaseHost(), true);
  const before = fs.readFileSync(record);
  const saved = fs.readFileSync(dock);
  const dispatch = observeDispatch();
  const assertBlocked = (file: string) => {
    const observed = run();
    assert.equal(observed.result.status, "blocked");
    assert.equal(observed.result.recoveryId, ref);
    assert.equal(observed.result.hostCleanupCompleted, false);
    assert.equal(fs.existsSync(owned.root), true);
    assert.deepEqual(fs.readFileSync(record), before);
    assert.deepEqual(fs.readFileSync(file), saved);
    assert.deepEqual(observeDispatch(), dispatch);
    assert.equal(handoff.launch.assertLive(), true);
  };
  assertBlocked(dock);
  const pending = `${dock}.pending`;
  fs.renameSync(dock, pending);
  assertBlocked(pending);
  // 未確定の試行と実行枠は試験の専用領域内に保全する。
  handoff.settle({ cleanup: "unconfirmed" });
});

/** 物理回収の後、正式な終端の置換だけを一度止める。 @trace ERB-IT-004 */
async function interruptHostTerminalPublication(
  t: TestContext,
  f: Awaited<ReturnType<typeof prepareTaskHostRecoveryFixture>>,
) {
  const { root, owned, record, ref, releaseHost } = f;
  assert.equal(await releaseHost(), true);
  const rename = fs.renameSync;
  let terminalWrites = 0;
  const hook = t.mock.method(
    fs,
    "renameSync",
    (src: fs.PathLike, dest: fs.PathLike) => {
      if (dest === record && !fs.existsSync(owned.root)) {
        terminalWrites++;
        throw Error("fixture_terminal_publication_unknown");
      }
      return rename(src, dest);
    },
  );
  const result = await (async () => {
    try {
      return await recoverExecution(
        { recoveryId: ref },
        { rootCapability: root },
        new AbortController().signal,
      );
    } finally {
      hook.mock.restore();
    }
  })();
  assert.equal(result.status, "blocked");
  assert.equal(result.recoveryId, ref);
  assert.equal(terminalWrites, 1);
  assert.equal(fs.existsSync(owned.root), false);
  const previous = fs.readFileSync(record);
  const pendingPath = `${record}.pending`;
  const pending = fs.readFileSync(pendingPath);
  assert.equal(JSON.parse(previous.toString("utf8")).record.cleanup, "pending");
  assert.equal(
    JSON.parse(pending.toString("utf8")).record.cleanup,
    "confirmed",
  );
  return { result, previous, pendingPath, pending };
}

/** 通常照会は書かず、同じ終端途中版だけを公開回復で確定する。 @trace ERB-IT-004 */
test("分割Task Host回収は同じ終端途中版だけを元の回復参照で確定する", async (t) => {
  const f = await prepareTaskHostRecoveryFixture(t);
  const { fixture, owned, record, ref, handoff, observeDispatch, run } = f;
  const dispatch = observeDispatch();
  const { result, previous, pendingPath, pending } =
    await interruptHostTerminalPublication(t, f);
  const peer = await preparePeerRecoveryFixture(t, fixture);
  assert.equal(result.recoveryId, ref);
  assert.deepEqual(observeDispatch(), dispatch);
  assert.equal(handoff.launch.assertLive(), true);
  const operationId = path.basename(owned.root);
  const recording = {
    root: { directory: fixture.root },
    revalidate: (operation: string, target: { operationId: string }) =>
      operation === "operation.record" && target.operationId === operationId,
  };
  for (const unconfirmed of [
    () => false,
    () => Promise.resolve(true),
    () => {
      throw Error("fixture_closure_unavailable");
    },
  ]) {
    assert.equal(
      resumeWorkHostTerminalRecord(recording, ref, unconfirmed as () => boolean)
        .status,
      "blocked",
    );
    assert.deepEqual(fs.readFileSync(record), previous);
    assert.deepEqual(fs.readFileSync(pendingPath), pending);
  }
  const noWrites = hostPublicationFaultPreload("observe_replay", {
    root: owned.root,
    record,
    locks: [],
  });
  assert.notEqual(run(ref, process.env, "inspect", noWrites).code, 0);
  assert.deepEqual(fs.readFileSync(pendingPath), pending);
  const recordLock = workHostRecordLockPath(
    path.join(f.area, "lock"),
    operationId,
  );
  const remove = fs.rmSync;
  let failedRelease: Buffer | undefined;
  const holdReadLock = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === recordLock) {
        failedRelease = fs.readFileSync(recordLock);
        throw Error("fixture_read_lock_release_unconfirmed");
      }
      return remove(...args);
    },
  );
  try {
    const blocked = await recoverExecution(
      { recoveryId: ref },
      { rootCapability: f.root },
      new AbortController().signal,
    );
    assert.equal(blocked.status, "blocked");
    assert.equal(blocked.recoveryId, ref);
    assert.ok(
      "discloseReadRetention" in blocked &&
        typeof blocked.discloseReadRetention === "function",
    );
    const evidence = blocked.discloseReadRetention?.(f.root);
    assert.equal(evidence?.targetId, ref);
    assert.equal(evidence?.locks.length, 1);
    assert.equal(evidence?.locks[0]?.name, path.basename(recordLock));
    assert.equal({ ...blocked }.discloseReadRetention, undefined);
    assert.deepEqual(fs.readFileSync(record), previous);
    assert.deepEqual(fs.readFileSync(pendingPath), pending);
  } finally {
    holdReadLock.mock.restore();
    if (failedRelease) {
      assert.deepEqual(fs.readFileSync(recordLock), failedRelease);
      fs.unlinkSync(recordLock);
    }
  }
  const assertBlocked = (candidate: Buffer) => {
    const rejected = run(ref, process.env, "resume", noWrites);
    assert.equal(rejected.result.status, "blocked", JSON.stringify(rejected));
    assert.equal(rejected.result.recoveryId, ref);
    assert.deepEqual(fs.readFileSync(record), previous);
    assert.deepEqual(fs.readFileSync(pendingPath), candidate);
    assert.deepEqual(observeDispatch(), dispatch);
    peer.assertUnchanged();
  };
  const changed = JSON.parse(pending.toString("utf8"));
  changed.revision++;
  const wrongRevision = Buffer.from(`${JSON.stringify(changed, null, 2)}\n`);
  fs.writeFileSync(pendingPath, wrongRevision);
  assertBlocked(wrongRevision);
  fs.writeFileSync(pendingPath, pending);
  fs.mkdirSync(owned.root);
  assertBlocked(pending);
  assert.ok(fs.lstatSync(owned.root).isDirectory());
  fs.rmdirSync(owned.root);

  const candidate = fs.lstatSync(pendingPath, { bigint: true });
  const reentered = run(
    ref,
    process.env,
    "resume",
    workRecoveryIsolationPreload,
  );
  assert.equal(reentered.result.status, "recovered", JSON.stringify(reentered));
  assert.equal(reentered.result.recoveryId, ref);
  assert.equal(reentered.result.technicalRecoveryCompleted, true);
  assert.equal(reentered.result.taskRecoveryCompleted, false);
  assert.deepEqual(fs.readFileSync(record), pending);
  assert.throws(() => fs.lstatSync(pendingPath), { code: "ENOENT" });
  const committed = fs.lstatSync(record, { bigint: true });
  assert.deepEqual(
    [committed.dev, committed.ino],
    [candidate.dev, candidate.ino],
  );
  assert.deepEqual(run(ref, process.env, "resume", noWrites), reentered);
  assert.deepEqual(observeDispatch(), dispatch);
  assert.equal(handoff.launch.assertLive(), true);
  peer.assertUnchanged();
  assert.equal(
    handoff.settle({ cleanup: "confirmed", outcome: "cancelled" }).status,
    "settled",
  );
  await peer.finish();
});

/** 置換済みでも、その回復で固定した親を短期ロック解放後に取り違えない。 @trace ERB-IT-004 */
test("分割Task Host回収は終端確定後の親差し替えを回収済みにしない", async (t) => {
  for (const boundary of ["host", "storage"] as const)
    await t.test(boundary, async (t) => {
      const f = await prepareTaskHostRecoveryFixture(t);
      const { pendingPath, pending } = await interruptHostTerminalPublication(
        t,
        f,
      );
      const parent =
        boundary === "host" ? path.dirname(f.owned.root) : f.recovery;
      const moved = path.join(f.area, `fixture-original-${boundary}-parent`);
      const operation = path.basename(f.owned.root);
      const recordLock = workHostRecordLockPath(
        path.join(f.area, "lock"),
        operation,
      );
      const dispatch = f.observeDispatch();
      const remove = fs.rmSync;
      let replaced = false;
      const hook = t.mock.method(
        fs,
        "rmSync",
        (...args: Parameters<typeof remove>) => {
          remove(...args);
          if (
            !replaced &&
            args[0] === recordLock &&
            !fs.existsSync(pendingPath) &&
            fs.readFileSync(f.record).equals(pending)
          ) {
            fs.renameSync(parent, moved);
            fs.mkdirSync(parent);
            replaced = true;
          }
        },
      );
      try {
        const result = await recoverExecution(
          { recoveryId: f.ref },
          { rootCapability: f.root },
          new AbortController().signal,
        );
        assert.equal(replaced, true);
        assert.equal(result.status, "blocked");
        assert.equal(result.recoveryId, f.ref);
        assert.deepEqual(f.observeDispatch(), dispatch);
        const saved =
          boundary === "host"
            ? f.record
            : path.join(moved, path.basename(f.record));
        assert.deepEqual(fs.readFileSync(saved), pending);
        assert.throws(() => fs.lstatSync(pendingPath), { code: "ENOENT" });
        assert.deepEqual(fs.readdirSync(parent), []);
      } finally {
        hook.mock.restore();
        if (replaced) {
          fs.rmdirSync(parent);
          fs.renameSync(moved, parent);
        }
      }
      assert.equal(
        f.run(f.ref, process.env, "resume", workRecoveryIsolationPreload).result
          .status,
        "recovered",
      );
      assert.deepEqual(f.observeDispatch(), dispatch);
      assert.equal(f.finishFixture().status, "settled");
    });
});

/** 物理回収後も、確認済みの解放と現在認可が揃わなければ中断確定の根拠を渡さない。 @trace ERB-IT-004 */
test("分割Task Hostの回収確認は元ロックの解放と現在認可が揃う場合だけ渡す", async (t) => {
  for (const mode of [
    "confirmed",
    "release_unconfirmed",
    "revoked_after_release",
  ] as const) {
    await t.test(mode, async (testCase) => {
      const f = await prepareTaskHostRecoveryFixture(testCase);
      assert.equal(await f.releaseHost(), true);
      const repository = borrowCoordinatorRecoveryRepository(f.root);
      assert.ok(repository);
      const dispatch = f.observeDispatch();
      const lock = path.join(f.area, "lock", `coordinator.${f.ref}.lock`);
      const remove = fs.rmSync;
      let current = true;
      let generationAtRelease: string | undefined;
      const release = testCase.mock.method(
        fs,
        "rmSync",
        (...args: Parameters<typeof remove>) => {
          if (args[0] !== lock) return remove(...args);
          generationAtRelease = JSON.parse(
            fs.readFileSync(lock, "utf8"),
          ).generation;
          if (mode === "release_unconfirmed")
            throw Error("fixture_host_unlock_unconfirmed_after_cleanup");
          remove(...args);
          if (mode === "revoked_after_release") current = false;
        },
      );
      try {
        const { outcome, confirmation } = recoverWorkTaskHost(
          {
            ...repository,
            revalidate: () => current && repository.revalidate(),
          },
          f.ref,
          new AbortController().signal,
        );
        assert.ok(generationAtRelease);
        assert.equal(fs.existsSync(f.owned.root), false);
        const bytes = fs.readFileSync(f.record);
        const saved = JSON.parse(bytes.toString());
        assert.equal(saved.record.phase, "terminal");
        assert.equal(saved.record.cleanup, "confirmed");
        if (mode === "confirmed") {
          assert.equal(outcome.status, "recovered");
          assert.equal(outcome.hostCleanupCompleted, true);
          assert.ok(confirmation);
          assert.equal(confirmation.recoveryId, f.ref);
          assert.equal(
            confirmation.repositoryBinding,
            repository.repositoryBinding,
          );
          assert.deepEqual(confirmation.attempt, f.attempt);
          assert.deepEqual(confirmation.version, {
            revision: saved.revision,
            payloadSha256: createHash("sha256").update(bytes).digest("hex"),
          });
          assert.equal("confirmation" in outcome, false);
        } else {
          assert.equal(confirmation, undefined);
          assert.deepEqual(outcome, {
            status: "blocked",
            reason:
              mode === "release_unconfirmed"
                ? "host_recovery_generation_release_unconfirmed"
                : "coordinator_recovery_current_operation_unconfirmed",
            recoveryId: f.ref,
            hostCleanupCompleted: false,
          });
        }
        if (mode === "release_unconfirmed") {
          assert.equal(
            JSON.parse(fs.readFileSync(lock, "utf8")).generation,
            generationAtRelease,
          );
        } else assert.equal(fs.existsSync(lock), false);
        assert.deepEqual(f.observeDispatch(), dispatch);
        assert.equal(f.handoff.launch.assertLive(), true);
      } finally {
        release.mock.restore();
      }
    });
  }
});

/** 回収・記録・ロック解放の失敗が重なっても、失効で元の内部根拠を失わない。 @trace ERB-IT-004 */
test("分割Task Host回復は後段の保存不明と解放不明で元記録と世代を保全する", async (t) => {
  const {
    root,
    owned,
    record,
    ref,
    area,
    handoff,
    releaseHost,
    observeDispatch,
  } = await prepareTaskHostRecoveryFixture(t);
  assert.equal(await releaseHost(), true);
  const dispatch = observeDispatch();
  const repository = borrowCoordinatorRecoveryRepository(root);
  assert.ok(repository);
  const operationId = ref.slice("host-operation.".length);
  const lockPath = path.join(
    area,
    "lock",
    `coordinator.host-operation.${operationId}.lock`,
  );
  const remove = fs.rmSync;
  const rename = fs.renameSync;
  let current = true;
  let retainedLock: Buffer | undefined;
  const rejectRemoval = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === owned.root) throw Error("fixture_host_remove_failed");
      if (args[0] === lockPath) {
        retainedLock = fs.readFileSync(lockPath);
        current = false;
        throw Error("fixture_host_lock_release_unknown");
      }
      return remove(...args);
    },
  );
  const rejectUnknownPublication = t.mock.method(
    fs,
    "renameSync",
    (src: fs.PathLike, dest: fs.PathLike) => {
      if (
        dest === record &&
        JSON.parse(fs.readFileSync(src, "utf8")).record.cleanup === "unknown"
      )
        throw Error("fixture_host_unknown_publication_failed");
      return rename(src, dest);
    },
  );
  try {
    const { outcome: result, confirmation } = recoverWorkTaskHost(
      { ...repository, revalidate: () => current && repository.revalidate() },
      ref,
      new AbortController().signal,
    );
    assert.equal(current, false);
    assert.equal(confirmation, undefined);
    assert.equal(result.status, "blocked");
    assert.equal(result.recoveryId, ref);
    assert.equal(
      result.reason,
      "coordinator_recovery_current_operation_unconfirmed",
    );
    assert.equal(result.hostCleanupCompleted, false);
    assert.equal(fs.existsSync(owned.root), true);
    assert.equal(
      JSON.parse(fs.readFileSync(record, "utf8")).record.cleanup,
      "pending",
    );
    assert.equal(
      JSON.parse(fs.readFileSync(`${record}.pending`, "utf8")).record.cleanup,
      "unknown",
    );
    assert.ok(retainedLock);
    assert.deepEqual(fs.readFileSync(lockPath), retainedLock);
    const generation = JSON.parse(retainedLock.toString()).generation;
    assert.ok(generation);
    assert.equal(JSON.stringify(result).includes(generation), false);
    assert.deepEqual(observeDispatch(), dispatch);
    assert.equal(handoff.launch.assertLive(), true);
  } finally {
    rejectUnknownPublication.mock.restore();
    rejectRemoval.mock.restore();
    handoff.settle({ cleanup: "unconfirmed" });
  }
});

test("診断の保存照会は同じパスに置換された別リポジトリの結果を採らない", (t) => {
  const original = createHostNamespaceFixture(t);
  const replacement = createHostNamespaceFixture(t);
  const borrowed = borrowCoordinatorRecoveryRepository(original.input.root);
  assert.ok(borrowed);
  assert.equal(inspectWorkStorageAdmission(borrowed).status, "available");
  const retained = `${original.root}-retained`;
  assert.equal(path.dirname(original.root), path.dirname(replacement.root));
  assert.equal(path.dirname(retained), path.dirname(original.root));
  assert.equal(fs.existsSync(retained), false);
  fs.renameSync(original.root, retained);
  let installed = false;
  try {
    fs.renameSync(replacement.root, original.root);
    installed = true;
    const fresh = getRepository(original.root);
    assert.equal(fresh.status, "completed");
    assert.equal(
      inspectWorkStorageAdmission(
        borrowCoordinatorRecoveryRepository(fresh.capability),
      ).status,
      "available",
    );
    assert.equal(inspectWorkStorageAdmission(borrowed).status, "blocked");
    assert.equal(fs.existsSync(path.join(original.root, ".crdd")), false);
    assert.equal(fs.existsSync(path.join(retained, ".crdd")), false);
  } finally {
    if (installed) fs.renameSync(original.root, replacement.root);
    fs.renameSync(retained, original.root);
  }
});

/** 固定Workerは実ファイルの分割記録へ接続し、試験中だけDockerを有限代役にする。 @trace ERB-IT-004 */
test("固定Workerの残存試験は分割Hostの実IDを保存してから起動を許す", async (t) => {
  const fixture = createHostNamespaceFixture(t);
  const rootCapability = fixture.input.root;
  const owned = createDoctorIsolationOperation(rootCapability);
  const recoveryId = getOwnedHostRecoveryId(owned);
  const probe = bindOwnedIsolationProbe(owned);
  const planned = createResourceBookFixture(
    "crdd.coordinator.runtime=0123456789abcdef",
    "planned",
    ["probe"],
  );
  const id = "a".repeat(64);
  const issued = {
    resources: planned.snapshot.resources.map((resource) => ({
      ...resource,
      request: "issued" as const,
      identity: { ...resource.identity, dockerId: id },
    })),
  };
  const read = () => probe.read().record.resources?.checkpoints[0];
  const events: string[] = [];
  const unused = () => assert.fail("この有限試験では呼ばない");
  const simulated = t.mock.module(
    new URL("../../../docker-isolation/tests/support/probe.ts", import.meta.url)
      .href,
    {
      namedExports: {
        createDockerProbeRuntimeBinding: () => ({}),
        observeDockerProbeEngine: () => true,
        describeDockerProbeConfiguration: unused,
        runDockerProbeCancellation: unused,
        createDockerProbeContainer(
          _binding: unknown,
          mode: string,
          _probeId: string,
          mounts: { management: string },
          callbacks: {
            onSubmitting(target: object): void;
            onCreated(id: string, target: object): void;
          },
        ) {
          assert.equal(mode, "cancellation");
          const target = {
            ...planned.cleanup,
            unreceiptedAbsence: "retain",
            managementDirectory: mounts.management,
            previouslyAbsent: [],
          };
          assert.equal(read(), undefined);
          callbacks.onSubmitting({ ...target, resources: planned.snapshot });
          assert.equal(read()?.submission, "intent_saved");
          events.push("intent");
          callbacks.onCreated(id, { ...target, resources: issued });
          assert.equal(
            probe.read().record.resources?.snapshot.resources[0]?.identity
              .dockerId,
            id,
          );
          events.push("receipt");
          return { status: "confirmed", id };
        },
        startDockerProbeResidue(_binding: unknown, target: { id: string }) {
          assert.equal(target.id, id);
          assert.deepEqual(events, ["intent", "receipt"]);
          events.push("start");
        },
      },
    },
  );
  try {
    const { createDynamicFakeProviderRecoverableResidue } = await import(
      new URL("../support/probe-verification.ts?split-worker", import.meta.url)
        .href
    );
    const result = createDynamicFakeProviderRecoverableResidue(owned);
    assert.equal(result.status, "ready", JSON.stringify(result));
    assert.equal(result.recoveryId, recoveryId);
    assert.equal(result.manualRecoveryRequired, true);
    assert.deepEqual(events, ["intent", "receipt", "start"]);
    const inspected = readRecovery(
      { recoveryId },
      { rootCapability },
      new AbortController().signal,
    );
    assert.equal(inspected.observationState, "recorded");
    assert.equal(inspected.recoveryId, recoveryId);
  } finally {
    simulated.restore();
    const current = probe.read();
    if (current.record.resources) {
      const cleanup = applyResourceCleanup(
        current.record.resources,
        issued,
        [{ key: "probe", observation: "absent" }],
        { recoveryId, previousPayloadSha256: current.payloadSha256 },
      );
      if (cleanup) probe.record(cleanup);
    }
    cleanupOwnedOperationDirectories(owned);
  }
  assert.equal(fs.existsSync(owned.root), false);
});

test("分割Probeは同じHost一件で保存・清掃・回復照会を閉じる", async (t) => {
  const fixture = createHostNamespaceFixture(t);
  const another = createHostNamespaceFixture(t);
  const root = fixture.input.root;
  const area = path.join(fixture.root, ".crdd");
  const anotherArea = path.join(another.root, ".crdd");
  const preload = workRecoveryIsolationPreload;
  const storage = {
    purpose: "recovery",
    root: { directory: fixture.root },
    revalidate: () => true,
  };
  assert.equal(observeWorkMaintenanceStorage(storage), "empty");
  assert.equal(
    (await diagnoseEnvironment({}, { rootCapability: root })).dockerTaskRecovery
      .status,
    "available",
  );
  assert.equal(fs.existsSync(area), false);
  const id = "a".repeat(64);
  const planned = createResourceBookFixture(
    "crdd.coordinator.runtime=0123456789abcdef",
    "planned",
    ["probe"],
  );
  const reported = {
    resources: planned.snapshot.resources.map((resource) => ({
      ...resource,
      request: "issued" as const,
      identity: { ...resource.identity, dockerId: id },
    })),
  };
  for (const scenario of ["complete", "never_issued"] as const) {
    const owned = createDoctorIsolationOperation(root);
    const ref = getOwnedHostRecoveryId(owned);
    const record = () => {
      const observed = readWorkHostRecovery(storage, ref);
      assert.equal(observed.status, "recorded");
      assert.equal(observed.attempt, undefined);
      return observed.record;
    };
    assert.equal(record().resources, null);
    const ended = await runDockerIsolationProbe(
      owned,
      undefined,
      (_request, options) => ({
        kind: "isolation_probe",
        cancel: async () => assert.fail("Probeは取り消していない"),
        start({ callbacks }) {
          const evidence = {
            ...planned.cleanup,
            unreceiptedAbsence: "retain" as const,
            managementDirectory: options.mounts.management,
            previouslyAbsent: [],
          };
          callbacks?.onCommandSubmitting?.("create_isolation_probe", {
            ...evidence,
            resources: planned.snapshot,
          });
          assert.equal(
            record().resources?.checkpoints[0]?.submission,
            "intent_saved",
          );
          const issued = scenario === "complete";
          if (issued) {
            callbacks?.onResourceCreated?.(id, {
              ...evidence,
              resources: reported,
            });
            assert.equal(
              record().resources?.snapshot.resources[0]?.identity.dockerId,
              id,
            );
          }
          return {
            kind: "isolation_probe",
            status: "started",
            completion: Promise.resolve({
              kind: "isolation_probe",
              status: issued ? "completed" : "cancelled",
              reason: issued
                ? "fixture_isolation_confirmed"
                : "fixture_not_issued",
              creationAttempted: issued,
              containerId: issued ? id : null,
              facts: issued
                ? {
                    isolation: {
                      status: "confirmed",
                      reason: "fixture_isolation_confirmed",
                    },
                    lifecycleStatus: "candidate",
                    lifecycleReason: "fixture_lifecycle",
                    elapsedMs: 9,
                    stdoutBytes: 0,
                    stderrBytes: 0,
                    exitCode: 0,
                    signal: null,
                    timedOut: false,
                  }
                : null,
              resourceSnapshot: issued ? reported : planned.snapshot,
              cleanupConfirmed: true,
              processCompletionConfirmed: true,
              cancelled: !issued,
            }),
          };
        },
      }),
    );
    assert.equal(ended.hostCleanupCompleted, true);
    assert.equal(
      ended.status,
      scenario === "complete" ? "confirmed" : "blocked",
    );
    assert.equal(ended.recoveryId, null);
    assert.equal(record().phase, "terminal");
    assert.equal(record().cleanup, "confirmed");
    assert.equal(fs.existsSync(owned.root), false);
    const signal = new AbortController().signal;
    const inspected = readRecordedRecovery(ref, root, signal, fixture.root);
    assert.equal(inspected.observationState, "recorded");
    assert.equal(inspected.dockerResourcesObserved, false);
    const before = fs.readFileSync(
      path.join(area, "recovery", probeRecoveryRecordName(ref)),
    );
    if (scenario === "complete") {
      const beforeLocks = fs.readdirSync(path.join(area, "lock")).sort();
      const wrongRef = ref.replace(/.$/u, (last) => (last === "0" ? "1" : "0"));
      for (const [directory, recoveryId] of [
        [fixture.root, wrongRef],
        [another.root, ref],
      ] as const) {
        const missed = runRecoveryCommand(directory, recoveryId, { preload });
        assert.equal(missed.code, 2);
        assert.equal(missed.result.status, "blocked");
        assert.equal(
          missed.result.reason,
          "coordinator_recovery_current_operation_unconfirmed",
        );
        assert.equal(missed.result.recoveryId, recoveryId);
        assert.equal(missed.result.hostCleanupCompleted, false);
      }
      assert.equal(fs.existsSync(anotherArea), false);
      assert.deepEqual(
        fs.readdirSync(path.join(area, "lock")).sort(),
        beforeLocks,
      );
      assert.deepEqual(
        fs.readFileSync(
          path.join(area, "recovery", probeRecoveryRecordName(ref)),
        ),
        before,
      );
    }
    const resumed = runRecoveryCommand(fixture.root, ref, { preload });
    assert.equal(resumed.code, 0, JSON.stringify(resumed.result));
    assert.equal(resumed.result.status, "recovered");
    assert.equal(resumed.result.hostCleanupCompleted, true);
    const recovered = await recoverExecution(
      { recoveryId: ref },
      { rootCapability: root },
      signal,
    );
    assert.equal(recovered.status, "recovered");
    assert.deepEqual(
      fs.readFileSync(
        path.join(area, "recovery", probeRecoveryRecordName(ref)),
      ),
      before,
    );
  }
  assert.equal(
    (await diagnoseEnvironment({}, { rootCapability: root })).dockerTaskRecovery
      .status,
    "available",
  );
  assert.deepEqual(fs.readdirSync(path.join(area, "works", "tasks")), []);
  assert.deepEqual(
    JSON.parse(
      fs.readFileSync(
        path.join(area, "workspaces", "direct", "queue.json"),
        "utf8",
      ),
    ),
    [],
  );
  assert.deepEqual(
    fs
      .readdirSync(path.join(area, "recovery"))
      .map((name) => name.split(".")[0]),
    ["host-operation", "host-operation"],
  );
  assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
});

test("ProbeのHost清掃が未確認でも元の保存先が現行なら同じ回復IDを返す", async (t) => {
  const fixture = createHostNamespaceFixture(t);
  const owned = createDoctorIsolationOperation(fixture.input.root);
  const ref = getOwnedHostRecoveryId(owned);
  const record = path.join(
    fixture.root,
    ".crdd",
    "recovery",
    probeRecoveryRecordName(ref),
  );
  const original = fs.readFileSync(record);
  const lstat = fs.lstatSync;
  let refuseHostObservation = false;
  const observation = t.mock.method(
    fs,
    "lstatSync",
    (...args: Parameters<typeof lstat>) => {
      if (refuseHostObservation && args[0] === owned.root)
        throw Error("fixture_host_cleanup_observation_unavailable");
      return Reflect.apply(lstat, fs, args);
    },
  );
  try {
    const result = await runDockerIsolationProbe(owned, undefined, () => ({
      kind: "isolation_probe",
      cancel: async () => assert.fail("Probeは開始していない"),
      start() {
        refuseHostObservation = true;
        throw Error("fixture_probe_start_refused");
      },
    }));
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, "host_operation_cleanup_failed");
    assert.equal(result.cleanup, "unconfirmed");
    assert.equal(result.hostCleanupCompleted, false);
    assert.equal(result.recoveryId, ref);
    assert.deepEqual(fs.readFileSync(record), original);
  } finally {
    observation.mock.restore();
    cleanupOwnedOperationDirectories(owned);
  }
});

test("Probe受付後に保存先の実体を失った場合は発行せず元の回復参照も公開しない", async (t) => {
  const fixture = createHostNamespaceFixture(t);
  const area = path.join(fixture.root, ".crdd");
  const owned = createDoctorIsolationOperation(fixture.input.root);
  const ref = getOwnedHostRecoveryId(owned);
  const record = path.join(area, "recovery", probeRecoveryRecordName(ref));
  const original = fs.readFileSync(record);
  const planned = createResourceBookFixture(
    "crdd.coordinator.runtime=0123456789abcdef",
    "planned",
    ["probe"],
  );
  let submitted = 0;
  let unavailable = false;
  const native = fs.realpathSync.native;
  const observation = t.mock.method(
    fs.realpathSync,
    "native",
    (...args: Parameters<typeof native>) => {
      if (unavailable && args[0] === area)
        throw Error("fixture_saved_directory_unavailable");
      return Reflect.apply(native, fs.realpathSync, args);
    },
  );
  try {
    const result = await runDockerIsolationProbe(
      owned,
      undefined,
      (_request, options) => ({
        kind: "isolation_probe",
        cancel: async () => assert.fail("Probeは開始していない"),
        start({ callbacks }) {
          unavailable = true;
          callbacks?.onCommandSubmitting?.("create_isolation_probe", {
            ...planned.cleanup,
            managementDirectory: options.mounts.management,
            resources: planned.snapshot,
            previouslyAbsent: [],
            unreceiptedAbsence: "retain",
          });
          submitted++;
          return assert.fail("隔離は発行しない");
        },
      }),
    );
    assert.equal(unavailable, true);
    assert.equal(submitted, 0);
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, "repository_identity_unavailable");
    assert.equal(result.cleanup, "unconfirmed");
    assert.equal(result.recoveryId, null);
    assert.equal(result.manualRecoveryRequired, true);
    assert.equal(JSON.stringify(result).includes(ref), false);
    assert.deepEqual(fs.readFileSync(record), original);
  } finally {
    observation.mock.restore();
    cleanupOwnedOperationDirectories(owned);
  }
});

test("分割Probe回復は解放不明になった実ロックを保全し取得世代を公開しない", async (t) => {
  const fixture = createHostNamespaceFixture(t);
  const root = fixture.input.root;
  const owned = createDoctorIsolationOperation(root);
  const recoveryId = getOwnedHostRecoveryId(owned);
  cleanupOwnedOperationDirectories(owned);
  const directory = path.join(fixture.root, ".crdd", "lock");
  const operationId = recoveryId.slice("host-operation.".length);
  const lockPath = path.join(
    directory,
    `coordinator.host-operation.${operationId}.lock`,
  );
  const rm = fs.rmSync;
  let removalAttempts = 0;
  let retainedLock: Buffer | undefined;
  const failRelease = t.mock.method(
    fs,
    "rmSync",
    (target: fs.PathLike, options?: fs.RmOptions) => {
      if (target === lockPath) {
        removalAttempts++;
        retainedLock = fs.readFileSync(lockPath);
        throw Error("fixture_release_unconfirmed");
      }
      return rm(target, options);
    },
  );
  try {
    const result = await recoverExecution(
      { recoveryId },
      { rootCapability: root },
      new AbortController().signal,
    );
    assert.equal(removalAttempts, 1);
    assert.equal(result.status, "blocked");
    assert.equal(
      result.reason,
      "docker_recovery_host_generation_release_unconfirmed",
    );
    assert.equal(result.recoveryId, recoveryId);
    assert.ok(retainedLock);
    assert.deepEqual(fs.readFileSync(lockPath), retainedLock);
    const generation = JSON.parse(retainedLock.toString()).generation;
    assert.ok(generation);
    assert.equal(JSON.stringify(result).includes(generation), false);
  } finally {
    failRelease.mock.restore();
  }
});

test("分割Probe回復受付の解放が重なって失敗しても元の両ロック世代を失わない", async (t) => {
  const fixture = createHostNamespaceFixture(t);
  const root = fixture.input.root;
  const owned = createDoctorIsolationOperation(root);
  const recoveryId = getOwnedHostRecoveryId(owned);
  cleanupOwnedOperationDirectories(owned);
  const directory = path.join(fixture.root, ".crdd", "lock");
  const recordPath = path.join(
    fixture.root,
    ".crdd",
    "recovery",
    probeRecoveryRecordName(recoveryId),
  );
  const before = fs.readFileSync(recordPath);
  const pending = `${recordPath}.pending`;
  const open = fs.openSync;
  const rename = fs.renameSync;
  let writes = 0;
  let publications = 0;
  const recordWrites = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === pending && args[1] === "wx") writes++;
      return open(...args);
    },
  );
  const recordPublications = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (args[1] === recordPath) publications++;
      return rename(...args);
    },
  );
  const operationId = recoveryId.slice("host-operation.".length);
  const physical = path.join(
    directory,
    `coordinator.host-operation.${operationId}.lock`,
  );
  const remove = fs.rmSync;
  const retained = new Map<string, string>();
  const hook = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      const target = args[0];
      if (
        typeof target === "string" &&
        path.dirname(target) === directory &&
        fs.existsSync(physical)
      ) {
        retained.set(
          target,
          JSON.parse(fs.readFileSync(target, "utf8")).generation,
        );
        throw Error("fixture_release_unknown");
      }
      return remove(...args);
    },
  );
  try {
    const result = await recoverExecution(
      { recoveryId },
      { rootCapability: root },
      new AbortController().signal,
    );
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, "docker_probe_recovery_failed");
    assert.equal(retained.size, 2);
    assert.ok(retained.has(physical));
    const names = [...retained.keys()].map((file) => path.basename(file));
    assert.ok(
      names.some((name) => name.startsWith("execution-model.host-record.")),
    );
    for (const [file, generation] of retained) {
      assert.ok(generation);
      assert.equal(
        JSON.parse(fs.readFileSync(file, "utf8")).generation,
        generation,
      );
      assert.equal(JSON.stringify(result).includes(generation), false);
    }
    assert.deepEqual(fs.readdirSync(directory).sort(), names.sort());
    assert.equal(writes, 0);
    assert.equal(publications, 0);
    assert.deepEqual(fs.readFileSync(recordPath), before);
    assert.throws(() => fs.lstatSync(pending), { code: "ENOENT" });
  } finally {
    hook.mock.restore();
    recordPublications.mock.restore();
    recordWrites.mock.restore();
  }
});

test("分割Probeの生存Host回収で終端保存と元の短期ロック世代を保全する", async (t) => {
  const fixture = createHostNamespaceFixture(t);
  const root = fixture.input.root;
  const area = path.join(fixture.root, ".crdd");
  const lockDirectory = path.join(area, "lock");
  const create = spawnSync(
    process.execPath,
    ["--input-type=module", "-", fixture.root],
    {
      cwd: new URL("../../", import.meta.url),
      input: `
import { getRepository } from "@qual-lab/crdd-version-control";
import { createDoctorIsolationOperation } from "./src/lifecycle/environment.ts";
import { getOwnedHostRecoveryId } from "./src/lifecycle/host.ts";
const repository = getRepository(process.argv[2]);
if (repository.status !== "completed") throw Error("fixture_repository_invalid");
const owned = createDoctorIsolationOperation(repository.capability);
console.log(getOwnedHostRecoveryId(owned));
`,
      encoding: "utf8",
      timeout: 30_000,
      windowsHide: true,
    },
  );
  assert.ifError(create.error);
  assert.equal(create.signal, null);
  assert.equal(create.status, 0, create.stderr);
  const recoveryId = create.stdout.trim();
  assert.match(recoveryId, /^host-operation\.OP-[0-9]+$/u);
  const operationId = recoveryId.slice("host-operation.".length);
  const hostRoot = path.join(area, "coordinator", operationId);
  const previousLock = `coordinator.host-operation.${operationId}.lock`;
  assert.equal(fs.existsSync(hostRoot), true);
  assert.deepEqual(fs.readdirSync(lockDirectory), [previousLock]);
  // 試験が生成した唯一の所有者が終了済み。元の物理ロックだけ処置済みとする。
  fs.rmSync(path.join(lockDirectory, previousLock));
  const remove = fs.rmSync;
  let shortLock: { file: string; generation: string } | undefined;
  const hook = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      const target = args[0];
      if (
        typeof target === "string" &&
        path.dirname(target) === lockDirectory &&
        path.basename(target).startsWith("execution-model.host-record.") &&
        !fs.existsSync(hostRoot)
      ) {
        shortLock = {
          file: target,
          generation: JSON.parse(fs.readFileSync(target, "utf8")).generation,
        };
        throw Error("fixture_terminal_lock_retained");
      }
      return remove(...args);
    },
  );
  try {
    const result = await recoverExecution(
      { recoveryId },
      { rootCapability: root },
      new AbortController().signal,
    );
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, "host_recovery_failed");
    assert.equal(fs.existsSync(hostRoot), false);
    assert.ok(shortLock?.generation);
    assert.deepEqual(fs.readdirSync(lockDirectory), [
      path.basename(shortLock.file),
    ]);
    assert.equal(
      JSON.parse(fs.readFileSync(shortLock.file, "utf8")).generation,
      shortLock.generation,
    );
    assert.equal(JSON.stringify(result).includes(shortLock.generation), false);
    const record = JSON.parse(
      fs.readFileSync(
        path.join(area, "recovery", probeRecoveryRecordName(recoveryId)),
        "utf8",
      ),
    );
    assert.equal(record.record.phase, "terminal");
    assert.equal(record.record.recoveryId, recoveryId);
    assert.equal(record.record.cleanup, "confirmed");
  } finally {
    hook.mock.restore();
  }
});

test("分割Probe初回の回復IDは公開時も元の保存先に限る", async (t) => {
  for (const replace of [false, true]) {
    await t.test(replace ? "元保存先が差し替わる" : "元保存先が現行", (t) => {
      const fixture = createHostNamespaceFixture(t);
      const root = fixture.input.root;
      const area = path.join(fixture.root, ".crdd");
      const parked = path.join(fixture.root, "parked-probe-area");
      const initialLock = path.join(area, "lock", "execution-model.state.lock");
      const remove = fs.rmSync;
      const rename = fs.renameSync;
      let recoveryName: string | undefined;
      const noRelease = t.mock.method(
        fs,
        "rmSync",
        (...args: Parameters<typeof remove>) => {
          if (args[0] === initialLock)
            throw Error("fixture_initial_release_unknown");
          return remove(...args);
        },
      );
      const swap = t.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof rename>) => {
          rename(...args);
          const destination = args[1];
          if (
            typeof destination === "string" &&
            path.dirname(destination) === path.join(area, "recovery") &&
            path.basename(destination).startsWith("work-write.")
          ) {
            recoveryName = path.basename(destination);
            if (replace) {
              rename(area, parked);
              fs.mkdirSync(area);
            }
          }
        },
      );
      try {
        assert.throws(
          () => createDoctorIsolationOperation(root),
          (error) => {
            assert.ok(recoveryName);
            const digest =
              /^work-write\.repository\.([a-f0-9]{64})\.json$/u.exec(
                recoveryName,
              )?.[1];
            assert.ok(digest, recoveryName);
            const failure = classifyDoctorOperationInitializationFailure(error);
            assert.equal(failure?.manualRecoveryRequired, true);
            assert.equal(
              failure.hostRecoveryId,
              replace ? null : `work-write.${digest}`,
            );
            return true;
          },
        );
      } finally {
        swap.mock.restore();
        noRelease.mock.restore();
      }
      assert.ok(recoveryName);
      const original = replace ? parked : area;
      const files = fs.readdirSync(path.join(original, "recovery"));
      assert.deepEqual(files, [recoveryName]);
      const record = JSON.parse(
        fs.readFileSync(path.join(original, "recovery", recoveryName), "utf8"),
      );
      assert.equal(
        record.locks[0].generation,
        JSON.parse(
          fs.readFileSync(
            path.join(original, "lock", "execution-model.state.lock"),
            "utf8",
          ),
        ).generation,
      );
      if (replace) assert.deepEqual(fs.readdirSync(area), []);
    });
  }
});

test("Probeの初回準備は非対象の領域に関与せず、現行の途中状態を保全する", async (t) => {
  for (const scenario of [
    "retired-directory",
    "orphan",
    "pending",
    "lock",
    "cancelled",
  ] as const) {
    await t.test(scenario, (t) => {
      const fixture = createHostNamespaceFixture(t);
      const root = fixture.input.root;
      const area = path.join(fixture.root, ".crdd");
      const storage = {
        purpose: "recovery",
        root: { directory: fixture.root },
        revalidate: () => true,
      };
      const orphanId = "host-operation.OP-123456";
      const caution =
        scenario === "orphan"
          ? path.join(area, "recovery", `${orphanId}.json`)
          : scenario === "pending"
            ? path.join(area, "workspaces", "direct.pending", "queue.json")
            : scenario === "retired-directory"
              ? path.join(area, "domain-model", "state.json")
              : path.join(area, "lock", "fixture.lock");
      const sentinel = Buffer.from("fixture only\n");
      const controller = new AbortController();
      if (scenario === "cancelled") controller.abort();
      else {
        fs.mkdirSync(path.dirname(caution), { recursive: true });
        fs.writeFileSync(caution, sentinel, { flag: "wx" });
      }
      const directoryEntries = (directory: string) =>
        fs.existsSync(directory) ? fs.readdirSync(directory).sort() : null;
      const tracked = [
        area,
        fixture.parent,
        path.join(area, "lock"),
        path.join(area, "recovery"),
      ];
      const before = tracked.map(directoryEntries);
      if (scenario === "retired-directory") {
        assert.equal(observeWorkMaintenanceStorage(storage), "empty");
        const prepared = createDoctorIsolationOperation(
          root,
          controller.signal,
        );
        cleanupOwnedOperationDirectories(prepared);
        assert.equal(observeWorkMaintenanceStorage(storage), "work");
        assert.deepEqual(fs.readFileSync(caution), sentinel);
        return;
      }
      assert.equal(
        inspectWorkStorageAdmission(borrowCoordinatorRecoveryRepository(root))
          .status,
        scenario === "cancelled" ? "available" : "blocked",
      );
      assert.throws(
        () => createDoctorIsolationOperation(root, controller.signal),
        scenario === "cancelled"
          ? { name: "AbortError" }
          : { message: "docker_probe_storage_unavailable" },
      );
      assert.deepEqual(tracked.map(directoryEntries), before);
      if (scenario !== "cancelled")
        assert.deepEqual(fs.readFileSync(caution), sentinel);
      if (scenario === "orphan")
        assert.equal(
          readWorkHostRecovery(storage, orphanId).status,
          "unconfirmed",
        );
      assert.equal(fs.existsSync(path.join(area, "works")), false);
    });
  }
});

/**
 * 正常と各一軸の未確認を、同じ現在通知から評価する。
 * @responsibility Receipt差・終了不明・回収不明・Host失敗を成功へ変換しない。
 * @trace ERB-IT-004
 * @precondition 各Case独立のBookとExecutorを使う。
 * @stimulus 完了事実と必要保存の各条件を一つずつ変更する。
 * @observation Book、Host要求列、公開結果、時間・出力量・signal。
 * @oracle 技術完了と回収後だけHostを閉じ、lifecycle blockedはそのまま返す。
 * @cleanup メモリだけ。全completionを待機する。
 * @boundary 上位の終了判断。実資源の不存在は主張しない。
 */
test("Probe完了の閉factsは現通知と資源Bookで相関され公開される", async () => {
  for (const scenario of [
    "normal",
    "lifecycle",
    "id",
    "receipt",
    "process",
    "cleanup",
    "host",
    "cleanup_save",
    "facts",
    "isolation",
    "cancelled",
    "elapsed",
  ]) {
    const fixture = createProbeExecutionFixture(
      scenario === "host"
        ? "host"
        : scenario === "cleanup_save"
          ? "cleanup"
          : null,
    );
    const id = "a".repeat(64);
    const snapshot = {
      resources: fixture.planned.snapshot.resources.map((resource) => ({
        ...resource,
        request: "issued" as const,
        identity: { ...resource.identity, dockerId: id },
      })),
    };
    const facts: IsolationProbeFacts = {
      isolation: {
        status: scenario === "isolation" ? "blocked" : "confirmed",
        reason: "docker_fake_provider_isolation_confirmed",
      },
      lifecycleStatus: scenario === "lifecycle" ? "blocked" : "candidate",
      lifecycleReason:
        scenario === "lifecycle"
          ? "dynamic_fake_provider_execution_envelope_invalid"
          : "dynamic_fake_provider_result_observed",
      elapsedMs: scenario === "elapsed" ? null : 17,
      stdoutBytes: 111,
      stderrBytes: 13,
      exitCode: 0,
      signal: scenario === "lifecycle" ? "SIGTERM" : null,
      timedOut: false,
    };
    const completion: CompletionResult<"isolation_probe"> = {
      kind: "isolation_probe",
      status: "completed",
      reason: facts.isolation.reason,
      creationAttempted: true,
      containerId: scenario === "id" ? "b".repeat(64) : id,
      facts: scenario === "facts" ? null : facts,
      resourceSnapshot: snapshot,
      cleanupConfirmed: scenario !== "cleanup",
      processCompletionConfirmed: scenario !== "process",
      cancelled: scenario === "cancelled",
    };
    const result = await fixture.run((request, options) => {
      assert.equal(request.kind, "isolation_probe");
      assert.equal(request.probeId, "12345678-1234-4234-8234-123456789abc");
      assert.equal(options.settings, fixture.settings);
      assert.deepEqual(options.mounts, fixture.mounts);
      return {
        kind: "isolation_probe",
        cancel: async () => ({
          status: "requested",
          reason: "cancellation_requested",
          cancellationRequested: true,
          processTerminationObserved: false,
        }),
        start: (input) => {
          input.callbacks?.onCommandSubmitting?.(
            "create_isolation_probe",
            fixture.target(),
          );
          if (scenario !== "receipt")
            input.callbacks?.onResourceCreated?.(id, fixture.target(snapshot));
          return {
            kind: "isolation_probe",
            status: "started",
            completion: Promise.resolve(completion),
          };
        },
      };
    });
    const canClose = ![
      "id",
      "receipt",
      "process",
      "cleanup",
      "cleanup_save",
      "host",
    ].includes(scenario);
    assert.equal(
      result.status,
      scenario === "normal" ? "confirmed" : "blocked",
      scenario,
    );
    assert.equal(result.hostCleanupCompleted, canClose, scenario);
    assert.equal(
      result.recoveryId,
      canClose ? null : "host-operation.OP-123456",
      scenario,
    );
    assert.equal(result.retainOperationDirectories, !canClose, scenario);
    assert.equal(
      fixture.events.includes("host"),
      !["id", "receipt", "process", "cleanup", "cleanup_save"].includes(
        scenario,
      ),
      scenario,
    );
    assert.equal(
      result.fakeProviderLifecycle.diagnosticDockerContainerEffectIssued,
      true,
    );
    assert.equal(
      result.fakeProviderLifecycle.diagnosticFilesystemEffectIssued,
      true,
    );
    assert.equal(
      result.fakeProviderLifecycle.providerNetworkEffectIssued,
      false,
    );
    assert.equal(result.fakeProviderLifecycle.runtimeAuthorityIssued, false);
    assert.equal(result.fakeProviderLifecycle.operationCapabilityIssued, false);
    assert.equal(result.fakeProviderLifecycle.realProviderReadiness, false);
    if (canClose && scenario !== "facts") {
      assert.equal(result.fakeProviderLifecycle.stdoutBytes, 111);
      assert.equal(result.fakeProviderLifecycle.stderrBytes, 13);
      assert.equal(result.fakeProviderLifecycle.signal, facts.signal);
      assert.equal(result.fakeProviderLifecycle.elapsedMs, facts.elapsedMs);
      assert.equal(
        result.fakeProviderLifecycle.status,
        scenario === "normal" ? "verified" : "blocked",
      );
    }
    if (canClose)
      assert.equal(fixture.book()?.checkpoints[0]?.observation, "absent");
  }
});
