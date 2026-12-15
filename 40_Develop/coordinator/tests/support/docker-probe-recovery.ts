/**
 * Docker・Hostの回復試験が共有する準備・観測・管理CLIの起動を提供する。
 * @packageDocumentation
 * @responsibility 実保存と代役を使う回復fixtureを、Coordinatorの試験と管理CLIを所有するcrdd-serverの試験へ同じ内容で渡す。
 * @trace ERB-IT-004
 * @trace PRL-IT-013
 * @boundary 試験専用。管理CLIの起動ファイルは利用側の試験が指定し、この補助はServerを参照しない。
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { TestContext } from "node:test";
import {
  admitAuthorizedWorkAttempt,
  createAuthorizedWorkDefinition,
  createAuthorizedWorkWorkspace,
  inspectWorkDockerRestartScope,
  planWorkDockerRecovery,
  prepareAuthorizedWorkHandoff,
  saveWorkDockerRestartCheckpoint,
  waitForWorkTimer,
} from "@qual-lab/crdd-execution-model";
import { acquireProviderHomeLock } from "@qual-lab/crdd-executor";
import { type LockReference, observeLockGeneration } from "@qual-lab/crdd-lock";
import { describeIsolationConfiguration } from "@qual-lab/crdd-docker-isolation";
import { recoverExecution } from "../../src/api.ts";
import { PROVIDER_HOME_ROOT_SEGMENTS } from "../../src/lifecycle/environment.ts";
import {
  abandonOwnedHostOperationGenerationLock,
  borrowCoordinatorRecoveryRepository,
  confirmWorkDockerStartRecord,
  createOwnedOperationDirectories,
  getOwnedHostRecoveryId,
  persistWorkDockerCheckpoint,
  prepareWorkExecutionMount,
  recoveryStorageInput,
  registerWorkHostDockerIntent,
} from "../../src/lifecycle/host.ts";
import {
  observeWorkAuthCreateIntent,
  prepareAuthCreateRequest,
  prepareWorkAuthCreateSubmission,
} from "../fixtures/docker-auth-create-closure-verifier.ts";
import { verifyWorkAuthCreationPacket } from "../fixtures/docker-work-auth-create-closure.ts";
import {
  createTestWorktree,
  testWorkspaceWorktreeTarget,
} from "./git-repository.ts";
import { createHostNamespaceFixture } from "../support/recovery-repository.ts";
import { createResourceOperationFixture } from "./resource-operation.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage-fixture.ts";
import {
  registerTestRepositoryIgnore,
  testEnvironmentOf,
} from "../support/repository-environment.ts";

type RecoveryCommandArguments = (
  action: "resume" | "inspect",
  recoveryId: string,
) => readonly string[];

let configuredRecoveryCommandLauncher:
  | Readonly<{ file: string; argumentsOf: RecoveryCommandArguments }>
  | undefined;

/**
 * 回復を別プロセスで呼ぶ起動ファイルを、利用側の試験が指定する。
 * 引数の形を省略した場合は管理CLIの`recovery <action> <id> --json`を渡す。
 * @trace ERB-IT-004
 */
export function setRecoveryCommandLauncher(
  launcher: string,
  argumentsOf: RecoveryCommandArguments = (action, recoveryId) => [
    "recovery",
    action,
    recoveryId,
    "--json",
  ],
) {
  configuredRecoveryCommandLauncher = Object.freeze({
    file: launcher,
    argumentsOf,
  });
}

function recoveryCommandLauncher() {
  if (configuredRecoveryCommandLauncher === undefined)
    throw new Error("recovery_command_launcher_unconfigured");
  return configuredRecoveryCommandLauncher;
}

/** 移した試験が、元の配置と同じ相対位置からCoordinatorの試験資源を参照するための基準。 */
export const coordinatorTestModuleUrl = import.meta.url;

export const workRecoveryIsolationPreload = `data:text/javascript,${encodeURIComponent(`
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

/** 指定された起動ファイルだけを固定した試験リポジトリから起動する。 @trace ERB-IT-004 */
export function spawnRecoveryCommand(
  root: string,
  recoveryId: string,
  options: {
    action?: "resume" | "inspect";
    env?: NodeJS.ProcessEnv;
    preload?: string;
    testModuleMocks?: true;
  } = {},
) {
  const launcher = recoveryCommandLauncher();
  const cli = spawnSync(
    process.execPath,
    [
      ...(options.testModuleMocks ? ["--experimental-test-module-mocks"] : []),
      ...(options.preload ? ["--import", options.preload] : []),
      launcher.file,
      ...launcher.argumentsOf(options.action ?? "resume", recoveryId),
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

/** 通常終了した起動ファイルの構造化結果を読む。 @trace ERB-IT-004 */
export function runRecoveryCommand(
  ...args: Parameters<typeof spawnRecoveryCommand>
) {
  const cli = spawnRecoveryCommand(...args);
  assert.equal(cli.signal, null);
  assert.ok(cli.stdout, cli.stderr);
  return { code: cli.status, result: JSON.parse(cli.stdout) };
}

export function probeRecoveryRecordName(recoveryId: string) {
  return `host-operation.repository.${recoveryId.slice("host-operation.".length)}.json`;
}

/** 実Taskの引渡し、専用領域、保存と回復CLIを同じ元Hostへ結び付ける。 @trace ERB-IT-004 */
export async function prepareTaskHostRecoveryFixture(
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
        registerTestRepositoryIgnore(root),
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
    root: testEnvironmentOf(root),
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
          testWorkspaceWorktreeTarget(workspaceId).relativePath,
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

export async function prepareUnissuedDockerRecoveryFixture(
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
    testEnvironmentOf(f.root),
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
        { environment: testEnvironmentOf(f.root) },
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
export function observeRecoveryFixtureEntry(file: string) {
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

export type StoppedWorkFixtureLock = Readonly<{
  request: Pick<LockReference, "directory" | "name" | "identity">;
  file: string;
  original: ReturnType<typeof observeRecoveryFixtureEntry>;
  generation: string;
}>;

/** 終了確認済みの試験子のロックだけを、全数照合してから明示処置する。 */
export function removeStoppedWorkFixtureLocks(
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
export function preparePeerWorkspace(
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
        createTestWorktree(fixture.input.root, {
          ...testWorkspaceWorktreeTarget(peerWorkspace),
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
export async function preparePeerRecoveryFixture(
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

/** 未確定の再起動を、実際の発行直前と同じ順で元操作に保存する。 @trace ERB-IT-004 */
export function saveFixtureRestartRequest(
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
export function saveFixtureRestartResult(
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
export function stoppedAuthRecoveryPreload(allowEffect: boolean) {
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

/** 元の発行意図だけが残る認証資源と、同じ確定再起動を用意する。 @trace ERB-IT-004 */
export async function prepareUnreceiptedAuthenticationRecovery(
  t: TestContext,
  canCleanup?: () => boolean,
) {
  const f = await prepareUnissuedDockerRecoveryFixture(t, canCleanup);
  const start = f.plan();
  assert.equal(start?.step, "disable");
  const label = createResourceOperationFixture().identity.ownershipLabel;
  assert.ok(f.owned.directories);
  // 空のHomeは同じ操作の一時領域の中に作り、一時領域ごと回収される。
  const emptyHome = path.join(f.owned.directories.tmp, "empty-home");
  fs.mkdirSync(emptyHome);
  const { resource, request } = prepareAuthCreateRequest(
    emptyHome,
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
    image: describeIsolationConfiguration().image,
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

export function workHostRecordLockPath(directory: string, operationId: string) {
  const digest = createHash("sha256")
    .update(operationId.toLowerCase())
    .digest("hex");
  return path.join(directory, `execution-model.host-record.${digest}.lock`);
}

/** 現行の公開回復を保存・物理処置の境界で止める。挙動を変更するのは試験子だけ。 @trace PRL-IT-013 */
export function hostPublicationFaultPreload(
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

/** 同じ試験子のcloseを有界に確認する。終了要求の受理を終了と見なさない。 @trace PRL-IT-013 */
export async function stopFixtureRecoveryOwner(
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

/** 物理回収の後、正式な終端の置換だけを一度止める。 @trace ERB-IT-004 */
export async function interruptHostTerminalPublication(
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
        { environment: testEnvironmentOf(root) },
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
