/**
 * 元の試行の所属と、Executorから隔離処理への接続を検証する。
 * @packageDocumentation
 * @responsibility Provider意味を上位へ、技術実行Oracleを下位へ分離する。
 * @trace ERB-IT-004
 * @trace ERB-IT-003
 * @level IT
 * @scope Executor公開入口と実Host Owner失効。Docker Isolationの公開入口は有限代役とし実Dockerは別試験で確認する。
 * @boundary Executor→Docker Isolation公開入口、および実Host世代・Kernel排他。
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test, { mock } from "node:test";
import {
  admitAuthorizedWorkAttempt,
  createAuthorizedWorkDefinition,
  prepareAuthorizedWorkHandoff,
} from "@qual-lab/crdd-execution-model";
import type { Executor, ExecutorRequest } from "@qual-lab/crdd-executor";
import type { IsolationRequest } from "@qual-lab/crdd-docker-isolation";
import type { AttemptBinding } from "../../src/lifecycle/types.ts";
import { installIsolationDouble } from "../support/isolation-double.ts";

type ExecutorStart = Parameters<Executor<"attempt">["start"]>[0];
type TaskWorkload = Extract<
  ExecutorRequest<"attempt">,
  Readonly<{ purpose: "task" }>
>["taskWorkload"];
type DispatchFixture = Readonly<{
  executor: Executor<"attempt">;
  request: ExecutorRequest<"attempt">;
  managementCapability: object;
}>;

// Docker Isolationの公開入口を、CoordinatorとExecutorを読み込む前に有限代役へ差し替える。
const isolation = await installIsolationDouble();
const { createExecutor } = await import("@qual-lab/crdd-executor");
const {
  acquireWorkHostRecoveryGeneration,
  borrowOwnedDockerExecutionPaths,
  cleanupOwnedOperationDirectories,
  createOwnedOperationDirectories,
  getOwnedHostRecoveryId,
  prepareWorkExecutionMount,
  readBorrowedExecutionBinding,
  recoverOwnedHostDirectories,
  releaseHostOperationRecoveryGeneration,
  verifyOwnedOperationCleanupOutcome,
  verifyOwnedOperationManagementCapability,
  verifyOwnedOperationManagementMountBinding,
} = await import("../../src/lifecycle/host.ts");
const { executionSelection } = await import("../fixtures/ai-selection.ts");
const { hostRecoveryFixtureName } = await import(
  "../support/contract-assertions.ts"
);
const { getTestRepository, readTestRepositoryRevision } = await import(
  "../support/git-repository.ts"
);
const { createRepositoryTestDirectory } = await import(
  "../support/repository-test-directory.ts"
);
const { registerTestRepositoryIgnore, testEnvironmentOf } = await import(
  "../support/repository-environment.ts"
);

const RECOVERY_ID = "docker-task.00000000-0000-4000-8000-222222222222";
const AUTH_STEPS = [
  "create_subscription_auth_probe",
  "start_subscription_auth_probe_attached",
];
const DEFAULT_WORKLOAD = Object.freeze({
  readPathCount: 1,
  allowedPathCount: 1,
  acceptanceCriterionCount: 1,
  remediationFindingCount: 0,
});

/**
 * 自己生成RepositoryのDirectでTaskを引き渡し、現行Hostへ実行先を渡す。
 * @responsibility 同じ試行にだけHostを結び付ける。Docker資源の発行は行わない。
 * @trace ERB-IT-003
 */
async function prepareDispatchHost(t: test.TestContext) {
  const fixture = createRepositoryTestDirectory("host-dispatch-");
  const root = fixture.path;
  let cleaned = false;
  t.after(() => {
    if (cleaned) fixture.cleanup();
  });
  const config = path.join(root, "fixture.gitconfig");
  fs.writeFileSync(config, "", { flag: "wx" });
  const env = {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !/^git_/iu.test(name)),
    ),
    GIT_CONFIG_GLOBAL: config,
    GIT_CONFIG_NOSYSTEM: "1",
  };
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      ["-c", `core.hooksPath=${path.join(root, "unused-hooks")}`, ...args],
      { cwd: root, env, windowsHide: true },
    );
  git("init", "--quiet", "--template=");
  fs.mkdirSync(path.join(root, ".git", "info"), { recursive: true });
  git(
    "-c",
    "user.name=CRDD Test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "--allow-empty",
    "--quiet",
    "-m",
    "fixture",
  );
  const located = getTestRepository(root);
  assert.equal(located.status, "completed");
  const repository = located.capability;
  const revision = readTestRepositoryRevision(repository);
  assert.ok(revision);
  const access = {
    root: { directory: root },
    principalId: "test-owner",
    revalidate: () => true,
  };
  const workspaceId = "direct";
  const created = createAuthorizedWorkDefinition(
    access,
    {
      kind: "task",
      title: "Hostの発行を確認するTask",
      objectiveId: null,
      definition: {
        instruction: "試験",
        acceptanceCriteria: ["確認"],
        allowedPaths: ["result.txt"],
        readPaths: [],
      },
    },
    () => true,
    () => registerTestRepositoryIgnore(repository),
  );
  assert.equal(created.status, "created", JSON.stringify(created));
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
  return {
    root,
    repository,
    confirmCleanup(ownedRoot: string, recoveryId: string) {
      const launch = handoff.launch.reference;
      const operationId = recoveryId.slice("host-operation.".length);
      assert.throws(() => fs.lstatSync(ownedRoot), { code: "ENOENT" });
      assert.throws(
        () =>
          fs.lstatSync(
            path.join(
              launch.directory,
              `coordinator.host-operation.${operationId}.lock`,
            ),
          ),
        { code: "ENOENT" },
      );
      assert.equal(
        handoff.settle({ cleanup: "confirmed", outcome: "cancelled" }).status,
        "settled",
      );
      assert.throws(
        () => fs.lstatSync(path.join(launch.directory, launch.name)),
        { code: "ENOENT" },
      );
      cleaned = true;
    },
    hostInput: {
      root: repository,
      purpose: "task" as const,
      recordingCurrent: cleanup.isCurrent,
      workAttempt: {
        ...handoff.item,
        workspaceId,
        launchGeneration: handoff.launch.reference.generation,
      },
      workDefinition: handoff.definition,
      bindWorkHostOperation: cleanup.bindHostOperation,
    },
    target: {
      workspaceId,
      ownerRepositoryRoot: root,
      executionTree: root,
      baseCommit: revision.revisionIdentity,
      head: revision.revisionIdentity,
    },
  };
}

/**
 * 技術実行に渡す固定要求を、Executorの公開契約の値で組み立てる。
 * @trace ERB-IT-004
 * @input owner: 実Hostから借りた作業領域を確認するときだけ、照合済み所在と元の管理参照を渡す。
 * @effect Executorの同期準備だけ。実行指示発行・Docker・外部送信は行わない。
 * @boundary ここではExecutorから隔離への搬送を検証する。Coordinatorの指示発行と準備は別試験が所有する。
 */
function createDispatchFixture(
  options: Readonly<{
    purpose?: "task" | "advice";
    owner?: Readonly<{
      managementCapability: object;
      mountBinding: AttemptBinding;
    }>;
    taskWorkload?: TaskWorkload;
  }> = {},
): DispatchFixture {
  const purpose = options.purpose ?? "task";
  const provider = "claude" as const;
  const selected = executionSelection(
    purpose === "advice" ? "advice" : "executor",
    {
      provider,
      model: "opus",
      effort: "low",
    },
  );
  const owner = options.owner;
  const target = {
    operationId: owner?.mountBinding.operationId ?? "OP-123456",
    provider,
    providerHomeSourcePath: `C:\\provider-homes\\${provider}`,
    providerHomeIdentityHash: "d".repeat(64),
    stableLogicalHomeBindingHash: "1".repeat(64),
    workspaceSourcePath:
      owner?.mountBinding.mounts.workspace ?? "C:\\operation\\workspace",
    temporarySourcePath: owner?.mountBinding.mounts.tmp ?? "C:\\operation\\tmp",
  };
  const selection = {
    provider,
    modelIdentifier: selected.modelIdentifier,
    identifierKind: selected.identifierKind,
    reasoningEffort: selected.reasoningEffort,
  };
  const protection = owner
    ? owner.mountBinding.workspaceProtection
    : { gitKind: "directory" as const };
  const request: ExecutorRequest<"attempt"> =
    purpose === "task"
      ? {
          kind: "attempt",
          purpose,
          input: "Execute the exact isolated task.",
          taskRole: "executor",
          taskWorkload: options.taskWorkload ?? DEFAULT_WORKLOAD,
          additionalHosts: [],
          selection: { ...selection, purpose },
          target: {
            ...target,
            ...(protection && { workspaceProtection: protection }),
          },
        }
      : {
          kind: "attempt",
          purpose,
          input: "Give advice from the supplied projection.",
          additionalHosts: [],
          allowedReferences: ["PROJECT_CONTEXT.md"],
          selection: { ...selection, purpose },
          target,
        };
  let randomValue = 0;
  const executor = createExecutor(
    request,
    {
      settings: {
        windowsDirectory: "C:\\Windows",
        userHomeDirectory: "C:\\Users\\test",
      },
      paths: {
        tmp: request.target.temporarySourcePath,
      },
    },
    { randomBytes: (size) => Buffer.alloc(size, ++randomValue) },
  );
  assert.ok(executor);
  return {
    executor,
    request,
    managementCapability: owner?.managementCapability ?? Object.freeze({}),
  };
}

/** 実Hostと借用した作業領域を、同じ管理Capabilityから読み取って試験へ渡す。 */
function observedWorkspace(
  management: object,
  mount: object,
  host: Pick<
    typeof import("../../src/lifecycle/host.ts"),
    | "verifyOwnedOperationManagementMountBinding"
    | "readBorrowedExecutionBinding"
  >,
): AttemptBinding {
  const own = host.verifyOwnedOperationManagementMountBinding(
    management,
    mount,
  );
  const borrowed = host.readBorrowedExecutionBinding(management, true);
  assert.ok(borrowed);
  return {
    operationId: own.operationId,
    mounts: { workspace: borrowed.target.executionTree, tmp: own.mounts.tmp },
    workspaceProtection: borrowed.protection,
  };
}

/**
 * 準備済みExecutorを公開入口から開始し、Docker Isolationへ渡った要求を取り出す。
 * @responsibility Home Leaseと回復参照だけを合成し、開始と下位への接続回数を観測する。
 * @trace ERB-IT-004
 * @precondition fixtureは未開始のExecutorを持つ。
 * @stimulus Executorの公開startを一度呼ぶ。
 * @observation 開始結果と、同じ開始で記録された一件の隔離要求。
 * @oracle 開始は受理され、Docker Isolationの準備へ一回だけ到達する。
 * @cleanup N/A: 有限代役だけを使い実資源を取得しない。
 * @boundary Coordinatorが準備したExecutor→Docker Isolation公開入口の代役。
 */
function startFixture(
  fixture: DispatchFixture,
  callbacks?: ExecutorStart["callbacks"],
) {
  const before = isolation.requests.length;
  const started = fixture.executor.start({
    managementCapability: fixture.managementCapability,
    reference: {
      recoveryId: RECOVERY_ID,
      homeBinding: fixture.request.target.stableLogicalHomeBindingHash,
      recoveryCapability: Object.freeze({}),
    },
    acquireHomeLease: () =>
      Object.freeze({
        status: "acquired" as const,
        lock: Object.freeze({
          reference: Object.freeze({}),
          assertLive: () => true,
          release: () => true,
        }),
      }) as ReturnType<NonNullable<ExecutorStart["acquireHomeLease"]>>,
    ...(callbacks ? { callbacks } : {}),
  });
  assert.equal(started.status, "started");
  assert.ok(started.completion);
  assert.equal(isolation.requests.length, before + 1);
  const request = isolation.requests[before];
  assert.ok(request);
  return { started, completion: started.completion, request };
}

/**
 * 隔離要求から一つのContainer資源を取り出す。
 * @responsibility 資源keyで要求内のContainer定義を一意に選ぶ。
 * @trace ERB-IT-004
 */
function containerOf(request: IsolationRequest, key: string) {
  const resource = request.resources.find((entry) => entry.key === key);
  assert.ok(resource?.kind === "container", key);
  return resource;
}

/**
 * Executorの準備済みの実行単位を下位へ一度だけ搬送する。
 * @responsibility 上位が技術手順を再実装せず、渡した通知と回復参照を維持することを確認する。
 * @trace ERB-IT-004
 * @precondition Executorの公開入口とDocker Isolationの有限代役を使用する。
 * @stimulus Executorを開始し、最初の要求前の上位通知を失敗させる。
 * @observation 下位実行回数、通知回数、到達手順、回収手順と公開結果。
 * @oracle 下位へ一度接続し、最初の要求前に止まり、同じ実行の回収を確認して回復参照を返す。
 * @cleanup 完了を待つ。実Docker・Filesystemは操作しない。
 * @boundary Executor要求→Docker Isolation実行単位。
 */
test("実行単位のbinderは元Ownerとhooksを下位へ直接接続する", async () => {
  const fixture = createDispatchFixture();
  const executions = isolation.executions;
  const steps = isolation.steps.length;
  const cleaned = isolation.cleaned.length;
  let submissions = 0;
  let startNotifications = 0;
  const { completion, request } = startFixture(fixture, {
    onCommandSubmitting: () => {
      submissions++;
      throw new Error("notification_failed");
    },
    onStarted: () => {
      startNotifications++;
    },
  });
  const result = await completion;
  // 上位の通知不成立は最初の要求前に停止し、同じ実行単位の回収へ進む。
  assert.equal(isolation.executions, executions + 1);
  assert.equal(submissions, 1);
  assert.equal(startNotifications, 0);
  assert.deepEqual(isolation.steps.slice(steps), [AUTH_STEPS[0]]);
  assert.deepEqual(isolation.cleaned.slice(cleaned), request.cleanupOrder);
  assert.equal(result.status, "blocked");
  assert.equal(result.reason, "docker_resource_submission_record_unavailable");
  assert.equal(result.providerRequestStarted, false);
  assert.equal(result.cleanupConfirmed, true);
  assert.equal(result.recoveryId, RECOVERY_ID);
});

/**
 * 元清掃結果と同じOwner・回復相関を縮約せず搬送する。
 * @responsibility 下位の未確認回収と例外を、上位の公開結果で成功へ補完しないことを確認する。
 * @trace ERB-IT-004
 * @precondition Executorの公開入口と、回収未確認・実行例外を返す有限代役を用意する。
 * @stimulus 各条件でExecutorを開始し完了を待つ。
 * @observation 公開結果の状態、回収確認、手動回復要否、回復参照、Home解放。
 * @oracle 未確認・例外はcompletedにならず、同じ回復参照を保持する。
 * @cleanup N/A: 実資源を取得しない。
 * @boundary 上位結果投影と下位元結果Owner。
 */
test("元清掃結果と回復Ownerを投影し下位例外を成功へ補完しない", async () => {
  isolation.cleanupConfirmed = false;
  try {
    const { completion } = startFixture(createDispatchFixture());
    const result = await completion;
    // 下位が回収を確認できない結果は、同じ回復参照を保持した未確認として返す。
    assert.notEqual(result.status, "completed");
    assert.equal(result.cleanupConfirmed, false);
    assert.equal(result.manualRecoveryRequired, true);
    assert.equal(result.recoveryId, RECOVERY_ID);
    assert.equal(result.homeLeaseReleased, false);
  } finally {
    isolation.cleanupConfirmed = true;
  }
  isolation.executeThrows = true;
  try {
    const { completion } = startFixture(createDispatchFixture());
    const result = await completion;
    // 下位の例外を回収成功やProvider開始へ補完しない。
    assert.notEqual(result.status, "completed");
    assert.equal(result.cleanupConfirmed, false);
    assert.equal(result.manualRecoveryRequired, true);
    assert.equal(result.recoveryId, RECOVERY_ID);
    assert.equal(result.providerRequestStarted, false);
  } finally {
    isolation.executeThrows = false;
  }
});

/**
 * 固定planのcommandだけを固定CLI・Engine・最小環境へ渡すを検証する。
 *
 * @responsibility 固定planのcommandだけを固定CLI・Engine・最小環境へ渡すの合否判定を所有する。
 * @trace ERB-IT-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 固定planのcommandだけを固定CLI・Engine・最小環境へ渡すの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("固定planの所属と借用所在を技術Runtimeへ投影する", async () => {
  const fixture = createDispatchFixture();
  const { completion, request } = startFixture(fixture);
  await completion;
  // 同じExecutorに渡したHome・一時領域・入力が隔離要求へ到達する。
  const provider = containerOf(request, "create_provider");
  assert.equal(
    provider.mounts.some(
      (mount) =>
        !("kind" in mount) &&
        mount.source === "C:\\operation\\tmp" &&
        mount.target === "/tmp" &&
        !mount.readOnly,
    ),
    true,
  );
  assert.equal(
    [
      ...containerOf(request, "create_subscription_auth_probe").mounts,
      ...provider.mounts,
    ].some(
      (mount) =>
        !("kind" in mount) &&
        mount.source === fixture.request.target.providerHomeSourcePath,
    ),
    true,
  );
  const providerStart = request.steps.find(
    (step) => step.key === "start_provider_attached",
  );
  assert.ok(providerStart?.action === "run");
  assert.ok(fixture.request.purpose === "task");
  assert.equal(providerStart.stdin, fixture.request.input);
});

/**
 * 正常清掃後に失効したOwnerから認証create／startを再生成できないことを確認する。
 * @responsibility 実Host失効と、準備済みExecutorの固定値による搬送を分けて確認する。
 * @trace ERB-IT-004
 * @trace ERB-IT-003
 * @precondition 自己生成Repository-local領域と実Windows世代排他を使う。
 * @stimulus 生存中に準備した二つのExecutorを、正常清掃の前と、清掃後の回復世代保持中に開始する。
 * @observation 元Owner拒否、固定値からの有限代役への搬送とRoot不存在。
 * @oracle 同じcommandを固定値で配送し、上位所在取得は失効後も拒否する。DI実体差替え拒否はDIの別試験で確認する。
 * @cleanup 真正清掃のcompleted後だけ自己生成親を削除し、回復世代をfinally解放する。
 * @boundary 実Host／Kernelと本番投影。下位開始は記録代役でDocker・外部Processを作らない。
 */
test("Windows Only: 清掃後の上位所在取得拒否と固定値の技術搬送を分離する", async (t) => {
  assert.equal(process.platform, "win32");
  const { root, repository, hostInput, confirmCleanup, target } =
    await prepareDispatchHost(t);
  const owned = createOwnedOperationDirectories({
    ...hostInput,
    root: testEnvironmentOf(hostInput.root),
  });
  const recoveryId = getOwnedHostRecoveryId(owned);
  let cleaning = false;
  let cleaned = false;
  const cleanHost = async () => {
    cleaning = true;
    const result = await cleanupOwnedOperationDirectories(owned);
    assert.equal(
      verifyOwnedOperationCleanupOutcome(result, owned),
      "completed",
    );
    cleaned = true;
  };
  let generation: object | null = null;
  try {
    const issued = prepareWorkExecutionMount(owned, target, () => target);
    assert.ok(issued);
    const { managementCapability: management, mountCapability: mount } = issued;
    const mountBinding = observedWorkspace(management, mount, {
      verifyOwnedOperationManagementMountBinding,
      readBorrowedExecutionBinding,
    });
    const ownerBinding = { managementCapability: management, mountBinding };
    // 清掃前に準備した二つのExecutorだけを使い、上位所在を再取得しない。
    const beforeCleanup = createDispatchFixture({ owner: ownerBinding });
    const afterCleanup = createDispatchFixture({ owner: ownerBinding });
    assert.ok(borrowOwnedDockerExecutionPaths(management));
    let mark = isolation.steps.length;
    await startFixture(beforeCleanup).completion;
    assert.deepEqual(isolation.steps.slice(mark), AUTH_STEPS);
    assert.equal(
      verifyOwnedOperationManagementCapability(management).managementScopeBound,
      true,
    );
    const lock = path.join(
      root,
      ".crdd",
      "lock",
      `coordinator.host-operation.${path.basename(owned.root)}.lock`,
    );
    const remove = fs.rmSync;
    let releases = 0;
    let managementRejection: unknown;
    const release = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        if (args[0] === lock) {
          releases++;
          try {
            verifyOwnedOperationManagementCapability(management);
          } catch (error) {
            managementRejection = error;
          }
        }
        return remove(...args);
      },
    );
    try {
      await cleanHost();
    } finally {
      release.mock.restore();
    }
    assert.equal(releases, 1);
    assert.ok(managementRejection instanceof Error);
    assert.equal(
      managementRejection.message,
      "owned_operation_management_binding_required",
    );
    assert.equal(fs.existsSync(owned.root), false);
    assert.throws(() => borrowOwnedDockerExecutionPaths(management));
    generation = acquireWorkHostRecoveryGeneration(
      testEnvironmentOf(repository),
      recoveryId,
      () => true,
      "task",
    );
    assert.ok(generation);
    mark = isolation.steps.length;
    await startFixture(afterCleanup).completion;
    // 固定値の技術搬送は届くが、上位所在の取得は失効後も拒否する。
    assert.deepEqual(isolation.steps.slice(mark), AUTH_STEPS);
    assert.throws(() => borrowOwnedDockerExecutionPaths(management));
    assert.equal(fs.existsSync(owned.root), false);
  } finally {
    if (generation)
      assert.equal(releaseHostOperationRecoveryGeneration(generation), true);
    if (!cleaning) await cleanHost();
    if (cleaned) confirmCleanup(owned.root, recoveryId);
  }
});

/**
 * Root存続中の共通Lock失効を本番世代状態と準備済みExecutorへ接続する。
 * @responsibility liveを戻しても元Ownerからの後発要求を復活させない。
 * @trace ERB-IT-003
 * @trace ERB-IT-004
 * @precondition 実共通Lockを取得し、Host操作Lockの生存確認だけを代役にする。実Filesystemと新しく読み込んだ本番moduleを使う。
 * @stimulus 準備済みExecutorの認証create／start到達後、assertLiveをfalse・trueの順にして別の準備済みExecutorを開始する。
 * @observation 上位false観測、固定技術値の配送、失効後のHostへの読取り・削除0、実体・元Host記録の不変と解放一回。
 * @oracle 元Owner拒否は上位の責務とし、固定値を使う下位は元Hostの記録・領域を観測せず世代の生存も再確認しない。
 * @cleanup 元Ownerの失効を保ったまま既存Recoveryで今回のRoot・記録を回収しmockを復元する。
 * @boundary 共通Lock生存観測の模擬故障・実Filesystem・本番世代。実Kernel故障やDaemon終端は証明しない。
 */
test("世代失効は上位で拒否し固定値を使う下位はHost記録・世代を再観測しない", async (t) => {
  const { root, repository, hostInput, confirmCleanup, target } =
    await prepareDispatchHost(t);
  const lockUrl = new URL(import.meta.resolve("@qual-lab/crdd-lock"));
  const lock = (await import(
    lockUrl.href
  )) as typeof import("@qual-lab/crdd-lock");
  let live = true,
    generationObservations = 0,
    falseObservations = 0,
    releases = 0;
  let releaseGenerationLock: (() => boolean) | undefined;
  const lockMock = mock.module(lockUrl.href, {
    namedExports: {
      ...lock,
      acquireLock: (request: Parameters<typeof lock.acquireLock>[0]) => {
        const acquired = lock.acquireLock(request);
        if (
          acquired.status !== "acquired" ||
          !request.name.startsWith("coordinator.host-operation.")
        )
          return acquired;
        let held = true;
        const release = () => {
          if (!held) return false;
          held = false;
          releases++;
          return acquired.lock.release();
        };
        releaseGenerationLock = release;
        return {
          status: "acquired",
          lock: {
            ...acquired.lock,
            assertLive: () => {
              generationObservations++;
              if (!live) falseObservations++;
              return held && live && acquired.lock.assertLive();
            },
            release,
          },
        };
      },
    },
  });
  try {
    const host = (await import(
      new URL(
        "../../src/lifecycle/host.ts?generation-loss-test",
        import.meta.url,
      ).href
    )) as typeof import("../../src/lifecycle/host.ts");
    const owned = host.createOwnedOperationDirectories({
      ...hostInput,
      root: testEnvironmentOf(hostInput.root),
    });
    const recoveryId = host.getOwnedHostRecoveryId(owned);
    try {
      const issued = host.prepareWorkExecutionMount(
        owned,
        target,
        () => target,
      );
      assert.ok(issued);
      const { managementCapability: management, mountCapability: mount } =
        issued;
      const mountBinding = observedWorkspace(management, mount, host);
      const ownerBinding = { managementCapability: management, mountBinding };
      // 世代の生存中に準備したExecutorだけを使い、上位所在を再取得しない。
      const fixtures = [0, 1, 2].map(() =>
        createDispatchFixture({ owner: ownerBinding }),
      );
      for (const fixture of fixtures) {
        assert.equal(
          fixture.request.target.operationId,
          mountBinding.operationId,
        );
        assert.equal(
          fixture.request.target.workspaceSourcePath,
          target.executionTree,
        );
        assert.deepEqual(
          fixture.request.target.workspaceProtection,
          mountBinding.workspaceProtection,
        );
      }
      const beforeRoot = fs.lstatSync(owned.root, { bigint: true });
      const hostRecord = path.join(
        root,
        ".crdd",
        "recovery",
        hostRecoveryFixtureName(recoveryId, hostInput.workAttempt.taskId),
      );
      const hostRecordBytes = fs.readFileSync(hostRecord);
      const childrenBefore = fs.readdirSync(owned.root).map((name) => {
        const entry = fs.lstatSync(path.join(owned.root, name), {
          bigint: true,
        });
        return [name, entry.dev, entry.ino, entry.birthtimeNs].map(String);
      });
      const [live0, live1, live2] = fixtures;
      assert.ok(live0 && live1 && live2);
      const protection = mountBinding.workspaceProtection;
      assert.ok(protection);
      const observationsBeforeBorrow = generationObservations;
      assert.ok(host.borrowOwnedDockerExecutionPaths(management));
      assert.ok(generationObservations > observationsBeforeBorrow);
      const originalRealpath = fs.realpathSync;
      const originalNative = Object.getOwnPropertyDescriptor(
        originalRealpath,
        "native",
      );
      const nativeRealpath = t.mock.method(originalRealpath, "native");
      const resolvePath = t.mock.method(fs, "realpathSync");
      const openRecord = t.mock.method(fs, "openSync");
      const hostIo = [
        resolvePath,
        openRecord,
        t.mock.method(fs, "lstatSync"),
        t.mock.method(fs, "statSync"),
        t.mock.method(fs, "readdirSync"),
        t.mock.method(fs, "readFileSync"),
        t.mock.method(fs, "rmSync"),
        t.mock.method(fs, "rmdirSync"),
      ];
      const observedHostCalls = [...hostIo, nativeRealpath];
      const assertNoObservedHostIo = () => {
        for (const method of observedHostCalls)
          assert.equal(
            method.mock.calls
              .map((call) => call.arguments[0])
              .filter(
                (file) =>
                  typeof file === "string" &&
                  (file === hostRecord ||
                    file === owned.root ||
                    file.startsWith(`${owned.root}${path.sep}`)),
              ).length,
            0,
            "失効した世代からHost記録・資源にアクセスしない",
          );
      };
      const resetHostIo = () => {
        for (const method of observedHostCalls) method.mock.resetCalls();
      };
      const checkFixedDispatch = async (fixture: DispatchFixture) => {
        resetHostIo();
        const mark = isolation.steps.length;
        const generationBeforeDispatch = generationObservations;
        const failuresBeforeDispatch = falseObservations;
        const started = startFixture(fixture);
        await started.completion;
        assert.equal(generationObservations, generationBeforeDispatch);
        assert.equal(falseObservations, failuresBeforeDispatch);
        assert.deepEqual(isolation.steps.slice(mark), AUTH_STEPS);
        const { mounts } = containerOf(started.request, "create_provider");
        assert.deepEqual(
          mounts.filter(({ target: mountTarget }) =>
            ["/work", "/tmp", "/work/.git", "/work/.crdd"].includes(
              mountTarget,
            ),
          ),
          [
            {
              source: mountBinding.mounts.tmp,
              target: "/tmp",
              readOnly: false,
            },
            { source: target.executionTree, target: "/work", readOnly: false },
            { kind: "tmpfs", target: "/work/.git" },
            { kind: "tmpfs", target: "/work/.crdd" },
          ],
        );
        assertNoObservedHostIo();
      };
      try {
        fs.closeSync(fs.openSync(hostRecord, "r"));
        assert.equal(fs.realpathSync(owned.root), owned.root);
        assert.equal(fs.realpathSync.native(owned.root), owned.root);
        assert.deepEqual(openRecord.mock.calls[0]?.arguments, [
          hostRecord,
          "r",
        ]);
        assert.deepEqual(resolvePath.mock.calls[0]?.arguments, [owned.root]);
        assert.deepEqual(nativeRealpath.mock.calls[0]?.arguments, [owned.root]);
        // 明示的な上位照合は、技術実行の観測とは別に行う。
        await checkFixedDispatch(live0);
        for (const [active, fixture] of [
          [false, live1],
          [true, live2],
        ] as const) {
          live = active;
          await checkFixedDispatch(fixture);
          const failuresBeforeBorrow = falseObservations;
          assert.throws(() => host.borrowOwnedDockerExecutionPaths(management));
          assert.equal(
            falseObservations,
            failuresBeforeBorrow + (active ? 0 : 1),
          );
          assert.equal(falseObservations, 1);
        }

        resetHostIo();
        assert.throws(
          () => host.cleanupOwnedOperationDirectories(owned),
          /owned_operation_generation_liveness_lost/u,
        );
        assertNoObservedHostIo();
      } finally {
        for (const method of hostIo.reverse()) method.mock.restore();
        nativeRealpath.mock.restore();
        assert.equal(fs.realpathSync, originalRealpath);
        assert.deepEqual(
          Object.getOwnPropertyDescriptor(fs.realpathSync, "native"),
          originalNative,
        );
      }
      const afterRoot = fs.lstatSync(owned.root, { bigint: true });
      for (const key of ["dev", "ino", "birthtimeNs"] as const) {
        assert.equal(afterRoot[key], beforeRoot[key]);
      }
      assert.deepEqual(fs.readFileSync(hostRecord), hostRecordBytes);
      assert.deepEqual(
        fs.readdirSync(owned.root).map((name) => {
          const entry = fs.lstatSync(path.join(owned.root, name), {
            bigint: true,
          });
          return [name, entry.dev, entry.ino, entry.birthtimeNs].map(String);
        }),
        childrenBefore,
      );
      assert.equal(fs.existsSync(owned.root), true);
      assert.deepEqual(fs.readFileSync(hostRecord), hostRecordBytes);
    } finally {
      assert.ok(releaseGenerationLock);
      assert.equal(releaseGenerationLock(), true);
      assert.equal(releases, 1);
      lockMock.restore();
      const generation = acquireWorkHostRecoveryGeneration(
        testEnvironmentOf(repository),
        recoveryId,
        () => true,
        "task",
      );
      assert.ok(generation);
      let recovered: ReturnType<typeof recoverOwnedHostDirectories>["outcome"];
      try {
        recovered = recoverOwnedHostDirectories(recoveryId, generation).outcome;
      } finally {
        assert.equal(releaseHostOperationRecoveryGeneration(generation), true);
      }
      assert.equal(recovered.status, "recovered", JSON.stringify(recovered));
      assert.equal(recovered.reason, "host_cleanup_recovered");
      assert.equal(recovered.recoveryId, null);
      assert.equal(releases, 1);
      assert.equal(fs.existsSync(owned.root), false);
      confirmCleanup(owned.root, recoveryId);
    }
  } finally {
    lockMock.restore();
  }
});

/**
 * Task本文はprovider startのstdinだけへ渡しDocker argvへ含めないを検証する。
 *
 * @responsibility Task本文はprovider startのstdinだけへ渡しDocker argvへ含めないの合否判定を所有する。
 * @trace ERB-IT-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Task本文はprovider startのstdinだけへ渡しDocker argvへ含めないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("Task本文はprovider startのstdinだけへ渡しDocker argvへ含めない", async () => {
  const fixture = createDispatchFixture();
  const { completion, request } = startFixture(fixture);
  await completion;
  const providerStart = request.steps.find(
    (step) => step.key === "start_provider_attached",
  );
  assert.ok(providerStart?.action === "run");
  assert.equal(providerStart.stdin, "Execute the exact isolated task.");
  assert.equal(
    request.resources.some(
      (resource) =>
        resource.kind === "container" &&
        resource.argv.some((value) =>
          value.includes(providerStart.stdin ?? ""),
        ),
    ),
    false,
  );
  assert.equal(containerOf(request, "create_provider").interactive, true);
});

/**
 * 下位の非共有実行は入力をProviderのstdinだけへ渡すことを検証する。
 *
 * @responsibility 相談の入力と、作業領域を共有しない隔離要求の相関を観測する。
 * @trace ERB-IT-004
 * @precondition Executorが直接準備した相談の要求を使用する。
 * @stimulus Provider start commandをDocker Effectへ渡す。
 * @observation stdin、argv、Workspace Mount有無を観測する。
 * @oracle Promptはstdinだけにあり、interactiveで、`/work` Mountを持たない。
 * @cleanup fixtureの疑似Processはwaitで終了する。
 * @boundary ERB-IT-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("下位の非共有実行は入力をProviderのstdinだけへ渡す", async () => {
  const fixture = createDispatchFixture({ purpose: "advice" });
  const { completion, request } = startFixture(fixture);
  await completion;
  const provider = containerOf(request, "create_provider");
  assert.equal(provider.init, false);
  assert.equal(provider.argv[provider.argv.indexOf("--max-turns") + 1], "2");
  const providerStart = request.steps.find(
    (step) => step.key === "start_provider_attached",
  );
  assert.ok(providerStart?.action === "run");
  assert.equal(
    providerStart.stdin,
    "Give advice from the supplied projection.",
  );
  assert.equal(
    request.resources.some(
      (resource) =>
        resource.kind === "container" &&
        resource.argv.some((value) =>
          value.includes(providerStart.stdin ?? ""),
        ),
    ),
    false,
  );
  assert.equal(provider.interactive, true);
  assert.equal(
    provider.mounts.some(({ target }) => target === "/work"),
    false,
  );
});

/**
 * 同じ予算になる別の作業量と、開始済みExecutorの再開始拒否を区別する。
 *
 * @responsibility 各要求の予算と、元Executorを再開始できないことを確認する。
 * @trace ERB-IT-004
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 別の作業量で二つを準備し、最初のExecutorをもう一度開始する。
 * @observation 予算の引数、再開始の理由と元参照、Home取得と隔離の呼出し件数。
 * @oracle 二つとも予算は8。再開始ではHome取得も隔離も発行しない。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-004=Direct Boundary: coordinator Test Source→対象契約
 */
test("同じ予算になる別の作業量を受理し、開始済みのExecutorは再開始しない", async () => {
  const original = createDispatchFixture();
  const replaced = createDispatchFixture({
    taskWorkload: {
      ...DEFAULT_WORKLOAD,
      readPathCount: 2,
    },
  });
  assert.ok(original.request.purpose === "task");
  assert.ok(replaced.request.purpose === "task");
  assert.notDeepEqual(
    original.request.taskWorkload,
    replaced.request.taskWorkload,
  );
  const first = startFixture(original);
  await first.completion;
  const second = startFixture(replaced);
  await second.completion;
  /** 同じ上限へ写像される作業量でも、別の要求として扱う。 */
  const turnsOf = (request: IsolationRequest) => {
    const provider = containerOf(request, "create_provider");
    const index = provider.argv.indexOf("--max-turns");
    assert.ok(index >= 0);
    return provider.argv[index + 1];
  };
  assert.equal(turnsOf(first.request), "8");
  assert.equal(turnsOf(second.request), "8");
  // 作業量の変更は別の準備で扱い、開始済みのExecutorを使い回さない。
  const before = isolation.requests.length;
  const executions = isolation.executions;
  let acquisitions = 0;
  const again = original.executor.start({
    managementCapability: original.managementCapability,
    reference: {
      recoveryId: RECOVERY_ID,
      homeBinding: original.request.target.stableLogicalHomeBindingHash,
      recoveryCapability: Object.freeze({}),
    },
    acquireHomeLease: () => {
      acquisitions++;
      throw Error("restart_acquired_home");
    },
  });
  assert.equal(again.status, "blocked");
  assert.equal(again.reason, "executor_attempt_plan_invalid");
  assert.equal(again.recoveryId, RECOVERY_ID);
  assert.equal(acquisitions, 0);
  assert.equal(isolation.requests.length, before);
  assert.equal(isolation.executions, executions);
});
