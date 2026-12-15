/**
 * Coordinatorの回復・修復の管理CLI（crdd-serverのサブコマンド）を検証する。
 *
 * @packageDocumentation
 * @responsibility crdd-serverへ移したCoordinatorの回復・修復の管理CLIの受付・表示・終了を検証する。
 * @trace PRL-ST-001
 * @level ST
 * @scope coordinator、docker、recovery、cli
 * @boundary PRL-ST-001=System/E2E: 公開入口→Coordinator→Execution→受入
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  admitAuthorizedWorkAttempt,
  parseDockerTaskRecoveryId,
  readExecutionStorageBinding,
} from "@qual-lab/crdd-execution-model";
import { getRepository } from "@qual-lab/crdd-version-control";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { createResourceOperationFixture } from "../support/resource-operation.ts";
import {
  parseDoctorArguments,
  renderDockerRecoveryDoctorReport,
  renderRecoveryObservation,
} from "../../src/cli/admin.ts";
import { readRecovery } from "@qual-lab/crdd-coordinator";
import { withUnsignedRuntimeFixture } from "../support/unsigned-distribution-fixture.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage.ts";
import { testEnvironmentOf } from "../support/repository-environment.ts";

const recoveryId = "docker-task.11111111-2222-4333-8444-555555555555";
const hostRecoveryId = "host-operation.OP-123456";

test("正式回復照会は先頭未決で書かれたObjective受付の対象を表示する", (t) => {
  const directory = createRepositoryTestDirectory("objective-recovery-cli-");
  t.after(directory.cleanup);
  const root = directory.path;
  execFileSync("git", ["init", "--quiet", "--template="], {
    cwd: root,
    windowsHide: true,
  });
  const access = {
    root: { directory: root },
    principalId: "principal-a",
    revalidate: () => true,
  };
  assert.deepEqual(prepareFixtureWorkStorage(access), {
    status: "ready",
  });
  const objectiveId = "00000000-0000-4000-8000-000000def001";
  const workspaceId = "direct";
  const admissionHash = createHash("sha256").update(workspaceId).digest("hex");
  const lock = path.join(
    root,
    ".crdd",
    "lock",
    `execution-model.workspace-admission.${admissionHash}.lock`,
  );
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === lock) throw new Error("fixture_admission_release_failed");
      return remove(...args);
    },
  );
  const result = (() => {
    try {
      return admitAuthorizedWorkAttempt(
        access,
        {
          requester: { kind: "local", principalId: access.principalId },
          kind: "objective",
          objectiveId,
          workspaceId,
        },
        () => true,
      );
    } finally {
      fault.mock.restore();
    }
  })();
  assert.equal(result.status, "unconfirmed");
  assert.ok("recoveryId" in result && result.recoveryId);
  const repository = getRepository(root);
  assert.equal(repository.status, "completed");
  const lockBefore = fs.readFileSync(lock);
  const observed = readRecovery(
    { recoveryId: result.recoveryId },
    { environment: testEnvironmentOf(repository.capability) },
    new AbortController().signal,
  );
  assert.equal(observed.observationState, "recorded");
  assert.equal(observed.dockerResourcesObserved, false);
  assert.deepEqual(
    JSON.parse(renderRecoveryObservation(observed, true).stdout).record,
    {
      kind: "work_write",
      lockCount: 1,
      gitIgnoreRecoveryRequired: false,
      objectiveAdmission: { objectiveId, workspaceId },
    },
  );
  assert.deepEqual(fs.readFileSync(lock), lockBefore);
});

test("回復照会CLIは現行HostとDockerを照会し、途中記録を不存在にしない", (t) => {
  const directory = createRepositoryTestDirectory("work-host-cli-");
  t.after(directory.cleanup);
  const root = directory.path;
  execFileSync("git", ["init", "--quiet", "--template="], {
    cwd: root,
    windowsHide: true,
  });
  assert.deepEqual(
    prepareFixtureWorkStorage(
      {
        root: { directory: root },
        principalId: "principal-a",
        revalidate: () => true,
      },
      () => true,
    ),
    { status: "ready" },
  );
  const area = path.join(root, ".crdd");
  const taskId = "00000000-0000-4000-8000-000000def002";
  const operationId = "OP-123456";
  const fixed = createResourceOperationFixture();
  const attempt = {
    taskId,
    attemptId: fixed.identity.recoveryCorrelationId,
    workspaceId: "direct",
    launchGeneration: "fixture-generation",
  };
  const publicAttempt = {
    taskId,
    attemptId: attempt.attemptId,
    workspaceId: attempt.workspaceId,
  };
  const file = path.join(
    area,
    "recovery",
    `host-operation.${taskId}.${operationId}.json`,
  );
  const binding = readExecutionStorageBinding(root);
  assert.ok(binding);
  const run = (id = hostRecoveryId) => {
    const result = spawnSync(
      process.execPath,
      [
        path.resolve(import.meta.dirname, "../../bin/crdd-server.ts"),
        "recovery",
        "inspect",
        id,
        "--json",
      ],
      { cwd: root, encoding: "utf8", windowsHide: true, timeout: 30_000 },
    );
    assert.ifError(result.error);
    assert.ok(result.stdout, result.stderr);
    const value = JSON.parse(result.stdout);
    assert.equal(Object.hasOwn(value, "contract"), false);
    return {
      code: result.status,
      value,
      stdout: result.stdout,
    };
  };
  assert.equal(run().value.observationState, "not_recorded");
  const objectives = path.join(area, "works", "objectives");
  fs.renameSync(objectives, `${objectives}.fixture`);
  assert.equal(run().value.observationState, "unknown");
  fs.renameSync(`${objectives}.fixture`, objectives);
  const host = {
    binding,
    revision: 1,
    attempt,
    record: {
      kind: "host_operation",
      operationId,
      recoveryId: hostRecoveryId,
      purpose: "task",
      resources: null,
      createdAt: "2026-12-01T00:00:00.000Z",
      phase: "preparing",
      tmpIdentity: null,
      cleanup: "not_requested",
    },
  };
  const bytes = `${JSON.stringify(host, null, 2)}\n`;
  fs.writeFileSync(file, bytes);
  const saved = run();
  assert.equal(saved.code, 0, saved.stdout);
  assert.equal(saved.value.observationState, "recorded");
  assert.equal(saved.value.dockerResourcesObserved, false);
  assert.equal(saved.value.lockReleased, true);
  assert.deepEqual(saved.value.record, {
    kind: "host_operation",
    phase: "preparing",
    hostCleanup: "not_requested",
    outcome: null,
    attempt: publicAttempt,
    resources: null,
  });
  assert.equal(saved.stdout.includes(binding), false);
  fs.writeFileSync(`${file}.pending`, bytes);
  assert.equal(run().value.observationState, "unknown");
  fs.unlinkSync(`${file}.pending`);
  const identityJson = `${JSON.stringify({ ...fixed.identity, repositoryBinding: binding })}\n`;
  const identitySha256 = createHash("sha256")
    .update(identityJson)
    .digest("hex");
  const { stableLogicalHomeBindingHash: home, operationNonce: nonce } =
    fixed.identity;
  const dockerId = `docker-task.${nonce}`;
  const dockerFile = path.join(
    area,
    "recovery",
    `docker-task.${taskId}.${nonce}.${home.slice(0, 32)}.json`,
  );
  assert.equal(run(dockerId).value.observationState, "not_recorded");
  const activeHost = {
    ...host,
    record: {
      ...host.record,
      phase: "active",
      tmpIdentity: { dev: "1", ino: "5", birthtimeNs: "4" },
    },
  };
  const { operation } = fixed;
  const dockerRecord = {
    binding,
    revision: 1,
    obligations: ["lease_release"],
    operation: {
      ...operation,
      recoveryId: dockerId,
      identityJson,
      identitySha256,
    },
  };
  const dockerBytes = `${JSON.stringify(dockerRecord, null, 2)}\n`;
  const activeHostBytes = `${JSON.stringify(activeHost, null, 2)}\n`;
  fs.writeFileSync(file, activeHostBytes);
  fs.writeFileSync(dockerFile, dockerBytes);
  const docker = run(dockerId);
  assert.equal(docker.code, 0, docker.stdout);
  assert.equal(docker.value.observationState, "recorded");
  assert.equal(docker.value.dockerResourcesObserved, false);
  assert.deepEqual(docker.value.record, {
    kind: "docker_task",
    phase: "executing",
    lease: "held",
    hostCleanup: "not_requested",
    outcome: null,
    attempt: publicAttempt,
    resources: null,
  });
  assert.doesNotMatch(
    docker.stdout,
    /identityJson|providerHomeIdentityHash|ownershipLabel|obligations/u,
  );
  const repository = getRepository(root);
  assert.equal(repository.status, "completed");
  const remove = fs.rmSync;
  const lockDirectory = path.join(area, "lock");
  for (const cancelDuringRelease of [false, true]) {
    const controller = new AbortController();
    let lockFile: string | undefined;
    const fault = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        const target = args[0];
        if (
          typeof target === "string" &&
          path.dirname(target) === lockDirectory &&
          path.basename(target).startsWith("execution-model.docker-home.")
        ) {
          lockFile = target;
          if (cancelDuringRelease) controller.abort();
          throw Error("fixture_docker_inspection_release_failed");
        }
        return remove(...args);
      },
    );
    let uncertain: ReturnType<typeof readRecovery>;
    try {
      uncertain = readRecovery(
        { recoveryId: dockerId },
        { environment: testEnvironmentOf(repository.capability) },
        controller.signal,
      );
    } finally {
      fault.mock.restore();
    }
    assert.equal(uncertain.observationState, "unknown");
    assert.equal(
      uncertain.reason,
      cancelDuringRelease
        ? "coordinator_recovery_observation_cancelled"
        : "coordinator_recovery_observation_unknown",
    );
    assert.equal(uncertain.lockReleased, false);
    assert.equal(uncertain.record, null);
    assert.ok(uncertain.discloseReadRetention);
    const retained = uncertain.discloseReadRetention(
      testEnvironmentOf(repository.capability),
    );
    assert.ok(retained);
    assert.equal(retained.targetId, dockerId);
    assert.ok(lockFile);
    assert.equal(retained.locks.length, 1);
    assert.equal(retained.locks[0]?.name, path.basename(lockFile));
    assert.equal(
      retained.locks[0]?.generation,
      JSON.parse(fs.readFileSync(lockFile, "utf8")).generation,
    );
    assert.equal(uncertain.discloseReadRetention({}), null);
    assert.equal({ ...uncertain }.discloseReadRetention, undefined);
    const copied = Object.defineProperties(
      {},
      Object.getOwnPropertyDescriptors(uncertain),
    );
    assert.equal(
      uncertain.discloseReadRetention.call(copied, repository.capability),
      null,
    );
    assert.doesNotMatch(JSON.stringify(uncertain), /generation|docker-home\./u);
    fs.unlinkSync(lockFile);
  }
  fs.writeFileSync(`${file}.pending`, activeHostBytes);
  assert.equal(run(dockerId).value.observationState, "unknown");
  fs.unlinkSync(`${file}.pending`);
  assert.equal(run().value.observationState, "recorded");
  assert.equal(run(dockerId).value.observationState, "recorded");
  assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
  assert.equal(fs.readFileSync(file, "utf8"), activeHostBytes);
  assert.equal(fs.readFileSync(dockerFile, "utf8"), dockerBytes);
  const repairFile = path.join(area, "recovery", "docker-repair.json");
  const repairNonce = "4".repeat(64);
  const repairIdentity = `${JSON.stringify({
    kind: "docker_repair",
    operationNonce: repairNonce,
    operationId: "OP-123457",
    repositoryBinding: binding,
    consumer: "coordinator_cli",
  })}\n`;
  const repairHash = createHash("sha256").update(repairIdentity).digest("hex");
  const repairId = `docker-repair.${repairNonce}.${repairHash}`;
  const otherRepairId = `docker-repair.${"5".repeat(64)}.${repairHash}`;
  assert.equal(run(repairId).value.observationState, "not_recorded");
  const repairBytes = `${JSON.stringify(
    {
      binding,
      revision: 1,
      previous: null,
      record: {
        kind: "docker_repair",
        identityJson: repairIdentity,
        identitySha256: repairHash,
        recoveryId: repairId,
        phase: "repairing",
        checkpoint: null,
        disposition: "not_applicable",
        disposal: null,
        primaryFailure: null,
        outcome: null,
      },
    },
    null,
    2,
  )}\n`;
  fs.writeFileSync(repairFile, repairBytes);
  const repair = run(repairId);
  assert.equal(repair.code, 0, repair.stdout);
  assert.equal(repair.value.observationState, "recorded");
  assert.equal(repair.value.lockReleased, true);
  assert.equal(repair.value.dockerResourcesObserved, false);
  assert.deepEqual(repair.value.record, {
    kind: "docker_repair",
    phase: "repairing",
    disposition: "not_applicable",
    outcome: null,
    resources: null,
  });
  assert.doesNotMatch(
    repair.stdout,
    /identityJson|identitySha256|checkpoint|revision/u,
  );
  assert.equal(repair.stdout.includes(binding), false);
  assert.equal(run(otherRepairId).value.observationState, "not_recorded");
  fs.writeFileSync(`${repairFile}.pending`, repairBytes);
  const pending = run(repairId).value;
  assert.equal(pending.observationState, "unknown");
  assert.equal(pending.lockReleased, true);
  assert.equal(fs.readFileSync(`${repairFile}.pending`, "utf8"), repairBytes);
  fs.unlinkSync(`${repairFile}.pending`);
  const repairLock = path.join(
    lockDirectory,
    `execution-model.docker-admission.${createHash("sha256").update("repository").digest("hex")}.lock`,
  );
  const rejectRepairRelease = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === repairLock) throw Error("fixture_repair_release_failed");
      return remove(...args);
    },
  );
  const unreleasedRepair = (() => {
    try {
      return readRecovery(
        { recoveryId: repairId },
        { environment: testEnvironmentOf(repository.capability) },
        new AbortController().signal,
      );
    } finally {
      rejectRepairRelease.mock.restore();
    }
  })();
  assert.equal(unreleasedRepair.observationState, "unknown");
  assert.equal(unreleasedRepair.lockReleased, false);
  assert.equal(unreleasedRepair.record, null);
  assert.ok(unreleasedRepair.discloseReadRetention);
  const repairLockEvidence = unreleasedRepair.discloseReadRetention(
    testEnvironmentOf(repository.capability),
  );
  assert.equal(repairLockEvidence?.targetId, repairId);
  assert.equal(
    repairLockEvidence?.locks[0]?.generation,
    JSON.parse(fs.readFileSync(repairLock, "utf8")).generation,
  );
  fs.unlinkSync(repairLock);
  const works = path.join(area, "works");
  fs.renameSync(works, `${works}.fixture`);
  assert.equal(run(repairId).value.observationState, "unknown");
  fs.renameSync(`${works}.fixture`, works);
  assert.equal(fs.readFileSync(repairFile, "utf8"), repairBytes);
  assert.deepEqual(fs.readdirSync(lockDirectory), []);
});

/** 孤立したDocker記録は保持し、回復処置を発行しない。 @trace PRL-ST-001 */
test("Docker記録だけが残る場合は同じ回復参照で停止する", async (t) => {
  const parsed = parseDockerTaskRecoveryId(recoveryId);
  assert.ok(parsed);
  for (const suffix of [".json", ".json.pending"]) {
    await t.test(suffix, (t) => {
      const directory = createRepositoryTestDirectory("orphan-docker-cli-");
      t.after(directory.cleanup);
      const root = directory.path;
      execFileSync("git", ["init", "--quiet", "--template="], {
        cwd: root,
        windowsHide: true,
      });
      const area = path.join(root, ".crdd");
      const recovery = path.join(area, "recovery");
      const name = `docker-task.aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.${parsed.operationNonce}.${"1".repeat(32)}${suffix}`;
      const file = path.join(recovery, name);
      fs.mkdirSync(recovery, { recursive: true });
      const record = "{}\n";
      fs.writeFileSync(file, record, { flag: "wx" });
      const run = (action: "inspect" | "resume") => {
        const result = spawnSync(
          process.execPath,
          [
            path.resolve(import.meta.dirname, "../../bin/crdd-server.ts"),
            "recovery",
            action,
            recoveryId,
            "--json",
          ],
          { cwd: root, encoding: "utf8", windowsHide: true, timeout: 30_000 },
        );
        assert.ifError(result.error);
        assert.equal(result.status, 2, result.stderr || result.stdout);
        assert.deepEqual(fs.readdirSync(area), ["recovery"]);
        assert.deepEqual(fs.readdirSync(recovery), [name]);
        assert.equal(fs.readFileSync(file, "utf8"), record);
        return JSON.parse(result.stdout);
      };
      const observed = run("inspect");
      assert.equal(observed.observationState, "unknown");
      assert.equal(observed.recoveryId, recoveryId);
      assert.equal(observed.record, null);
      assert.equal(observed.dockerResourcesObserved, false);
      const recovered = run("resume");
      assert.equal(recovered.status, "blocked");
      assert.equal(recovered.reason, "work_docker_terminal_unconfirmed");
      assert.equal(recovered.recoveryId, recoveryId);
      assert.equal(recovered.taskRecoveryCompleted, false);
    });
  }
});

/** 本当に空の領域と、現行の正本として観測できない領域を見分ける。 @trace PRL-ST-001 */
test("回復照会CLIは現行の未初期化と準備途中を区別し保存を作らない", async (t) => {
  for (const scenario of ["empty", "pending-direct"] as const) {
    await t.test(scenario, (t) => {
      const directory = createRepositoryTestDirectory(
        "recovery-inspect-layout-",
      );
      t.after(directory.cleanup);
      const root = directory.path;
      execFileSync("git", ["init", "--quiet", "--template="], {
        cwd: root,
        windowsHide: true,
      });
      const area = path.join(root, ".crdd");
      const retained =
        scenario === "pending-direct"
          ? path.join(area, "workspaces", "direct.pending")
          : null;
      if (retained) fs.mkdirSync(retained, { recursive: true });
      const inspect = (id: string) => {
        const cli = spawnSync(
          process.execPath,
          [
            path.resolve(import.meta.dirname, "../../bin/crdd-server.ts"),
            "recovery",
            "inspect",
            id,
            "--json",
          ],
          { cwd: root, encoding: "utf8", windowsHide: true, timeout: 30_000 },
        );
        assert.ifError(cli.error);
        return { code: cli.status, response: JSON.parse(cli.stdout) };
      };
      const { code, response } = inspect(recoveryId);
      assert.equal(
        response.observationState,
        scenario === "pending-direct" ? "unknown" : "not_recorded",
      );
      assert.equal(response.recoveryId, recoveryId);
      assert.equal(response.record, null);
      assert.equal(response.dockerResourcesObserved, false);
      assert.equal(code, scenario === "pending-direct" ? 2 : 0);
      if (!retained) {
        const id = `work-write.${"4".repeat(64)}`;
        const workWrite = inspect(id);
        assert.equal(workWrite.code, 2);
        assert.equal(workWrite.response.observationState, "unknown");
        assert.equal(workWrite.response.recoveryId, id);
        assert.equal(workWrite.response.record, null);
        assert.equal(fs.existsSync(area), false);
      } else {
        assert.deepEqual(fs.readdirSync(area), ["workspaces"]);
        assert.deepEqual(fs.readdirSync(retained), []);
      }
    });
  }
});

/**
 * 正式照会を実保存Readerへ接続し、照会前後の版を比較する。
 * @responsibility 保存記録なしを空の模擬成功で代用しない。
 * @trace PRL-ST-001
 * @precondition 分割保存を初期化した自己生成Repositoryだけ。
 * @stimulus 未一致のexact回復IDを照会し、不正要求も渡す。
 * @observation Directの待機行列と技術記録、照会状態、JSON・人間表示と終了値。
 * @oracle 未一致はnot_recordedで実資源未観測。保存を書き換えない。
 * @cleanup 既存fixtureのafterがexact Rootだけを回収し不存在確認する。
 * @boundary 正式API→実Reader・Lock。AI・Dockerなし。
 */
test("正式回復照会は実Readerで記録なしを確認し保存を変更しない", (t) => {
  const directory = createRepositoryTestDirectory("work-recovery-missing-");
  t.after(directory.cleanup);
  const root = directory.path;
  execFileSync("git", ["init", "--quiet", "--template="], {
    cwd: root,
    windowsHide: true,
  });
  assert.deepEqual(
    prepareFixtureWorkStorage({
      root: { directory: root },
      revalidate: () => true,
    }),
    { status: "ready" },
  );
  const area = path.join(root, ".crdd");
  const queue = path.join(area, "workspaces", "direct", "queue.json");
  const storageEntries = () =>
    fs.readdirSync(area, { recursive: true, encoding: "utf8" }).sort();
  const verified = getRepository(root);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") throw Error("fixture_root_invalid");
  const before = storageEntries();
  const queueBefore = fs.readFileSync(queue);
  let rootReads = 0;
  const result = readRecovery(
    { recoveryId },
    {
      get environment() {
        rootReads++;
        assert.equal(rootReads, 1);
        return testEnvironmentOf(verified.capability);
      },
    },
    new AbortController().signal,
  );
  assert.equal(rootReads, 1);
  assert.equal(result.observationState, "not_recorded");
  assert.equal(result.lockReleased, true);
  assert.equal(result.dockerResourcesObserved, false);
  assert.equal(result.record, null);
  const host = readRecovery(
    { recoveryId: "host-operation.OP-123456" },
    { environment: testEnvironmentOf(verified.capability) },
    new AbortController().signal,
  );
  assert.equal(host.observationState, "not_recorded");
  assert.equal(host.lockReleased, true);
  assert.equal(host.dockerResourcesObserved, false);
  assert.equal(host.record, null);
  assert.deepEqual(
    JSON.parse(renderRecoveryObservation(result, true).stdout),
    result,
  );
  assert.match(
    renderRecoveryObservation(result, false).stdout,
    /資源の不存在や回復完了を意味しません/,
  );
  assert.equal(renderRecoveryObservation(result, true).exitCode, 0);
  const unknown = readRecovery(
    { recoveryId },
    { environment: testEnvironmentOf(verified.capability) },
    AbortSignal.abort(),
  );
  assert.equal(unknown.observationState, "unknown");
  assert.equal(renderRecoveryObservation(unknown, true).exitCode, 2);
  let hooks = 0;
  const invalid = Object.defineProperty({}, "recoveryId", {
    enumerable: true,
    get() {
      hooks++;
      return recoveryId;
    },
  });
  assert.throws(() =>
    readRecovery(
      invalid as { recoveryId: string },
      { environment: testEnvironmentOf(verified.capability) },
      new AbortController().signal,
    ),
  );
  assert.equal(hooks, 0);
  const cli = spawnSync(
    process.execPath,
    [
      path.resolve(import.meta.dirname, "../../bin/crdd-server.ts"),
      "recovery",
      "inspect",
      recoveryId,
      "--json",
    ],
    {
      cwd: root,
      encoding: "utf8",
      windowsHide: true,
      timeout: 10000,
    },
  );
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(JSON.parse(cli.stdout).observationState, "not_recorded");
  assert.deepEqual(storageEntries(), before);
  assert.deepEqual(fs.readFileSync(queue), queueBefore);
});

/** 管理CLIの公開binを、Coordinatorの公開入口の回復・修復だけを代役にした子Processで一回起動する。 */
function runDoctorWithDoubles(
  cwd: string,
  args: readonly string[],
  scenario: string,
  result: unknown,
) {
  const api = import.meta.resolve("@qual-lab/crdd-coordinator");
  const bin = fileURLToPath(
    new URL("../../bin/crdd-server.ts", import.meta.url),
  );
  const script = `import {mock} from "node:test";
const plan=JSON.parse(process.env.CRDD_TEST_DOCTOR_PLAN);
const actual=await import(${JSON.stringify(api)});
const log=(event)=>process.stderr.write("fixture_event "+JSON.stringify(event)+"\\n");
const producer=(operation)=>async(...received)=>{
  const signal=received.at(-1);
  log({operation,recoveryId:received[0]?.recoveryId??null,signal:signal instanceof AbortSignal,environment:typeof received.at(-2)?.environment==="object"});
  if(plan.scenario==="cancel"){process.emit("SIGINT");log({operation:"cancelled",aborted:signal.aborted});}
  if(plan.scenario==="producer_throw")throw Error("PRIVATE_FIXTURE_DETAIL");
  return plan.result;
};
mock.module(${JSON.stringify(api)},{namedExports:{...actual,
  recoverExecution:producer("recoverExecution"),
  restartDockerForRecovery:producer("restartDockerForRecovery"),
  repairDockerRuntime:producer("repairDockerRuntime"),
  retainRepair:producer("retainRepair"),
  readRecovery:(request)=>{log({operation:"readRecovery",recoveryId:request.recoveryId});return plan.result;},
  diagnoseEnvironment:()=>{throw Error("unexpected_diagnosis");},
}});
const signalName=(name)=>name==="SIGINT"||name==="SIGTERM";
const on=process.on,remove=process.removeListener,write=process.stdout.write;
if(plan.scenario==="binding")process.on=function(name,...rest){if(signalName(name))throw Error("PRIVATE_FIXTURE_DETAIL");return Reflect.apply(on,this,[name,...rest]);};
process.removeListener=function(name,...rest){if(signalName(name)){log({operation:"release"});if(plan.scenario==="unbind")throw Error("PRIVATE_FIXTURE_DETAIL");}return Reflect.apply(remove,this,[name,...rest]);};
process.stdout.write=function(...chunk){if(plan.scenario==="write_throw")throw Error("PRIVATE_FIXTURE_DETAIL");log({operation:"render"});return Reflect.apply(write,this,chunk);};
process.argv=[process.execPath,${JSON.stringify(bin)},...plan.args];
await import(${JSON.stringify(pathToFileURL(bin).href)});`;
  const child = spawnSync(
    process.execPath,
    ["--experimental-test-module-mocks", "--input-type=module", "-e", script],
    {
      cwd,
      encoding: "utf8",
      windowsHide: true,
      timeout: 30_000,
      env: {
        ...process.env,
        NODE_NO_WARNINGS: "1",
        CRDD_TEST_DOCTOR_PLAN: JSON.stringify({ args, scenario, result }),
      },
    },
  );
  assert.equal(child.error, undefined);
  const events = child.stderr
    .split(/\r?\n/u)
    .filter((line) => line.startsWith("fixture_event "))
    .map(
      (line) =>
        JSON.parse(line.slice("fixture_event ".length)) as Record<
          string,
          unknown
        >,
    );
  return {
    status: child.status,
    stdout: child.stdout,
    stderr: child.stderr,
    events,
  };
}

/** 回復・修復の管理CLIを試すための、自己生成の空のGitリポジトリ。 */
function prepareDoctorRepository(t: TestContext) {
  const directory = createRepositoryTestDirectory("doctor-public-entry-");
  t.after(directory.cleanup);
  execFileSync("git", ["init", "--quiet", "--template="], {
    cwd: directory.path,
    windowsHide: true,
  });
  // 修復の新規開始はローカル除外を登録するため、Gitの既定の置き場所を用意する。
  fs.mkdirSync(path.join(directory.path, ".git", "info"));
  return directory.path;
}

/**
 * 照会CLIが読取り以外の操作を呼ばないことを確認する。
 * @responsibility 保存照会と実回復を入口から分離する。
 * @trace PRL-ST-001
 * @precondition 自己生成リポジトリで、Coordinatorの公開入口の照会だけを三状態の固定結果の代役にして公開binを起動する。
 * @stimulus 同じinspect要求を三状態で実行する。
 * @observation 公開APIの呼出し、元ID、JSON、終了値。
 * @oracle readRecovery一回だけで、回復・修復は呼ばない。unknownは終了2、それ以外は0。
 * @cleanup 子Process終了と自己生成ディレクトリの削除。
 * @boundary CLI→正式読取りAPI（代役）。
 */
test("回復照会CLIは読取りだけを一回呼び三状態を表示する", (t) => {
  const root = prepareDoctorRepository(t);
  for (const observationState of [
    "recorded",
    "not_recorded",
    "unknown",
  ] as const) {
    const run = runDoctorWithDoubles(
      root,
      ["recovery", "inspect", recoveryId, "--json"],
      "normal",
      {
        status: observationState === "unknown" ? "blocked" : "completed",
        reason: "coordinator_recovery_observation_unknown",
        recoveryId,
        observationState,
        record: null,
        dockerResourcesObserved: false,
        lockReleased: true,
      },
    );
    assert.deepEqual(
      run.events.filter(({ operation }) => operation !== "render"),
      [{ operation: "readRecovery", recoveryId }],
      run.stderr,
    );
    assert.equal(JSON.parse(run.stdout).observationState, observationState);
    assert.equal(run.status, observationState === "unknown" ? 2 : 0);
  }
});

/**
 * 回復・修復のCLIは正式APIを一度待機し、取消の結合と解除を表示の前に終える。
 * @responsibility 公開binから回復・修復の正式APIへの接続と、取消・解除・表示の順序を確認する。
 * @trace PRL-ST-001
 * @precondition 自己生成リポジトリで、Coordinatorの公開入口の回復・修復だけを固定結果の代役にして公開binを起動する。
 * @stimulus 4操作について、正常・取消の結合失敗・リポジトリでない場所・APIの例外・解除失敗・出力不能・実行中の取消を与える。
 * @observation API呼出し・元参照・取消Signal・解除と表示の順序、出力と終了値。
 * @oracle 受付で止まる場合は下位0、一次理由を保持し、例外の本文を出さない。解除は表示より先で、再送しない。
 * @cleanup 子Process終了と自己生成ディレクトリの削除。実Docker・認証・外部AIなし。
 * @boundary PRL-ST-001=Related 2 Blocks: 正式API（代役）とCLI。
 */
test("現在CLIは正式APIを一度待機しRootと取消を結合する", (t) => {
  const root = prepareDoctorRepository(t);
  // .gitが壊れた場所は、上位のリポジトリへさかのぼらずに拒否される。
  const outside = createRepositoryTestDirectory("doctor-not-repository-");
  t.after(outside.cleanup);
  fs.writeFileSync(path.join(outside.path, ".git"), "");
  const id = `docker-repair.${"a".repeat(64)}.${"b".repeat(64)}`;
  for (const [action, operation] of [
    ["repair-docker", "repairDockerRuntime"],
    ["retain-repair", "retainRepair"],
    ["resume", "recoverExecution"],
    ["restart-docker", "restartDockerForRecovery"],
  ] as const) {
    const args =
      action === "repair-docker"
        ? ["maintenance", "repair", "--json"]
        : action === "retain-repair"
          ? ["maintenance", "repair", "--retain", id, "--json"]
          : action === "resume"
            ? ["recovery", "resume", id, "--json"]
            : ["recovery", "resume", recoveryId, "--restart-docker", "--json"];
    const expectedId = action === "restart-docker" ? recoveryId : id;
    for (const scenario of [
      "normal",
      "binding",
      "not_repository",
      "producer_throw",
      "unbind",
      "write_throw",
      "cancel",
    ]) {
      const label = `${action}/${scenario}`;
      const run = runDoctorWithDoubles(
        scenario === "not_repository" ? outside.path : root,
        args,
        scenario,
        {
          status: "blocked",
          reason: "docker_repair_failed_closed",
          recoveryId: expectedId,
          cleanupConfirmed: true,
          restartCompleted: false,
          taskRecoveryCompleted: false,
          finalCheckpointConfirmed: false,
          outcomeConfirmed: false,
          retentionConfirmed: false,
          retentionReviewAfter: null,
          completionConfirmed: false,
          operationCleanupConfirmed: false,
        },
      );
      const calls = run.events.filter((event) => event.operation === operation);
      const dispatched = !["binding", "not_repository"].includes(scenario);
      assert.equal(
        calls.length,
        dispatched ? 1 : 0,
        `${label}: ${run.stdout}${run.stderr}`,
      );
      for (const call of calls) {
        assert.equal(call.signal, true, label);
        assert.equal(call.environment, true, label);
        if (action !== "repair-docker")
          assert.equal(call.recoveryId, expectedId, label);
      }
      if (scenario === "cancel")
        assert.deepEqual(
          run.events.find((event) => event.operation === "cancelled"),
          { operation: "cancelled", aborted: true },
          label,
        );
      const operations = run.events.map((event) => event.operation);
      // 取消を結合できた場合だけ、解除（登録の取り外し）が起きる。
      assert.equal(
        operations.includes("release"),
        !["binding", "not_repository"].includes(scenario),
        label,
      );
      assert.doesNotMatch(run.stdout + run.stderr, /PRIVATE_FIXTURE_DETAIL/u);
      if (scenario === "write_throw") {
        assert.equal(run.status, 2, label);
        assert.equal(run.stdout, "");
        assert.match(run.stderr, /coordinator_launch_entry_failed/u, label);
        continue;
      }
      assert.notEqual(run.status, 0, label);
      if (["normal", "unbind", "cancel"].includes(scenario)) {
        const result = JSON.parse(run.stdout);
        assert.equal(result.reason, "docker_repair_failed_closed", label);
        assert.equal(result.recoveryId, expectedId, label);
        if (action !== "restart-docker")
          assert.equal(
            result.cliCleanupConfirmed,
            scenario !== "unbind",
            label,
          );
        assert.ok(
          operations.indexOf("release") < operations.indexOf("render"),
          label,
        );
        assert.equal(run.status, 2, label);
      }
      if (scenario === "binding")
        assert.match(
          JSON.parse(run.stdout).reason,
          /cancellation_binding_failed$/u,
          label,
        );
    }
  }
});

/**
 * Dockerの再起動の実CLIは、受け付けた操作で整形を選び、再起動の確認済みと途中保存だけの回復を区別する。
 * @responsibility 公開binの `recovery resume <id> --restart-docker` と `maintenance repair` が、結果の契約名を付けずに表示・終了コードを選ぶことを確認する。
 * @trace PRL-ST-001
 * @precondition 自己生成リポジトリで、Coordinatorの公開入口の再起動・修復だけを固定結果の代役にして公開binを起動する。
 * @stimulus 再起動の完了、途中保存だけの回復（再起動なし）、修復の回復済みの3結果を、人間向け表示とJSONで与える。
 * @observation 標準出力の文言・JSONの項目、終了値。
 * @oracle 再起動の完了だけが終了値0で「完了」を表示する。途中保存だけの回復は再起動していないことを示し終了値2。JSONに `contract` を付けない。
 * @cleanup 子Process終了と自己生成ディレクトリの削除。実Docker・認証・外部AIなし。
 * @boundary PRL-ST-001=Related 2 Blocks: 正式API（代役）とCLI。
 */
test("Dockerの再起動の実CLIは受け付けた操作で整形し、再起動の確認済みと途中保存だけの回復を区別する", (t) => {
  const root = prepareDoctorRepository(t);
  const restart = ["recovery", "resume", recoveryId, "--restart-docker"];
  const settled = {
    status: "completed",
    reason: "docker_restart_settled",
    recoveryId,
    request: "confirmed",
    effectOutcomeUnknown: false,
    restartCompleted: true,
    cleanupConfirmed: true,
    taskRecoveryCompleted: false,
  };
  const confirmed = runDoctorWithDoubles(root, restart, "normal", settled);
  assert.equal(confirmed.status, 0, confirmed.stderr);
  assert.match(confirmed.stdout, /Dockerの検証付き再起動: 完了/u);
  assert.match(confirmed.stdout, /Taskの復旧・再実行は行っていません/u);
  const recordOnly = runDoctorWithDoubles(root, restart, "normal", {
    status: "blocked",
    reason: "docker_restart_record_recovered",
    primaryFailure: "docker_restart_record_recovered",
    cleanupFailure: null,
    stopFailure: null,
    startFailure: null,
    recoveryId,
    cleanupConfirmed: true,
    restartCompleted: false,
    taskRecoveryCompleted: false,
  });
  assert.equal(recordOnly.status, 2, recordOnly.stderr);
  assert.match(recordOnly.stdout, /Dockerの検証付き再起動: 停止/u);
  assert.match(
    recordOnly.stdout,
    /途中の保存だけを回復しました。再起動は発行していません。/u,
  );
  // JSONは結果の項目とCLIの後片付けだけを返し、操作の種別を契約名として付けない。
  const json = runDoctorWithDoubles(root, [...restart, "--json"], "normal", {
    ...settled,
    lockGeneration: "fixture-private",
    contract: "retired",
  });
  assert.equal(json.status, 0, json.stderr);
  const restartReport = JSON.parse(json.stdout);
  assert.equal("contract" in restartReport, false);
  assert.equal("lockGeneration" in restartReport, false);
  assert.equal(restartReport.restartCompleted, true);
  const other = "docker-task.11111111-2222-4333-8444-555555555556";
  const crossed = runDoctorWithDoubles(root, [...restart, "--json"], "normal", {
    ...settled,
    recoveryId: other,
  });
  assert.equal(crossed.status, 2);
  assert.equal(crossed.stdout.includes(other), false);
  const repaired = runDoctorWithDoubles(
    root,
    ["maintenance", "repair", "--json"],
    "normal",
    {
      status: "observed",
      reason: "docker_repair_recovered",
      recoveryId: `docker-repair.${"a".repeat(64)}.${"b".repeat(64)}`,
      finalCheckpointConfirmed: true,
      outcomeConfirmed: true,
      retentionConfirmed: false,
      retentionReviewAfter: null,
      completionConfirmed: true,
      operationCleanupConfirmed: true,
    },
  );
  assert.equal(repaired.status, 0, repaired.stderr);
  const repairReport = JSON.parse(repaired.stdout);
  assert.equal("contract" in repairReport, false);
  assert.equal(repairReport.reason, "docker_repair_recovered");
  assert.equal(repairReport.cliCleanupConfirmed, true);
});

/**
 * 修復診断の共同fieldとgetter／Proxy拒否を固定する。
 * @responsibility 内部余剰fieldを外部結果へ転送しない。
 * @trace PRL-ST-001
 * @precondition 正規の固定公開結果。
 * @stimulus 各確認field・ID・reasonの破損と悪意のgetter。
 * @observation exitCode、JSON field集合、getter実行数。
 * @oracle 完了は結果・最終観測・回収・正規ID・CLI清掃の共同成立だけ。getterを実行せず拒否する。
 * @cleanup N/A: 純粋値のみ。
 * @boundary 公開renderer契約。
 */
test("現在修復診断は固定fieldと相関だけを表示する", () => {
  const value = {
    status: "observed",
    reason: "docker_repair_recovered",
    recoveryId: `docker-repair.${"a".repeat(64)}.${"b".repeat(64)}`,
    finalCheckpointConfirmed: true,
    outcomeConfirmed: true,
    retentionConfirmed: false,
    retentionReviewAfter: null,
    completionConfirmed: true,
    operationCleanupConfirmed: true,
    cliCleanupConfirmed: true,
    cliCleanupReason: null,
  };
  assert.equal(
    renderDockerRecoveryDoctorReport(value, true, "repair").exitCode,
    0,
  );
  assert.throws(
    () =>
      renderDockerRecoveryDoctorReport(
        value,
        true,
        "repair",
        `docker-repair.${"c".repeat(64)}.${"d".repeat(64)}`,
      ),
    /diagnostic_failed/u,
  );
  assert.equal(
    renderDockerRecoveryDoctorReport(
      {
        ...value,
        cliCleanupConfirmed: false,
        cliCleanupReason: "docker_repair_cli_cleanup_unconfirmed",
      },
      true,
      "repair",
    ).exitCode,
    2,
  );
  for (const change of [
    { finalCheckpointConfirmed: false },
    { outcomeConfirmed: false },
    { operationCleanupConfirmed: false },
    { retentionConfirmed: true },
    { recoveryId: null },
    { reason: "secret_value" },
    { status: "blocked" },
    { cliCleanupReason: "private/path" },
  ])
    assert.throws(() =>
      renderDockerRecoveryDoctorReport({ ...value, ...change }, true, "repair"),
    );
  const waiting = {
    ...value,
    completionConfirmed: false,
  };
  assert.equal(
    renderDockerRecoveryDoctorReport(waiting, false, "repair").exitCode,
    2,
  );
  assert.match(
    renderDockerRecoveryDoctorReport(waiting, false, "repair").stdout,
    /保持判断待ち/u,
  );
  const retained = {
    ...value,
    completionConfirmed: false,
    retentionConfirmed: true,
    retentionReviewAfter: "2026-10-24T00:00:00.000Z",
  };
  assert.equal(
    renderDockerRecoveryDoctorReport(retained, false, "repair").exitCode,
    2,
  );
  const retainedComplete = {
    ...retained,
    completionConfirmed: true,
  };
  assert.equal(
    renderDockerRecoveryDoctorReport(retainedComplete, false, "repair")
      .exitCode,
    0,
  );
  assert.match(
    renderDockerRecoveryDoctorReport(retainedComplete, false, "repair").stdout,
    /保持引渡し完了/u,
  );
  for (const deadline of [
    null,
    "2026-10-24",
    "2026-10-24T00:00:00Z",
    "invalid",
    1,
  ])
    assert.throws(() =>
      renderDockerRecoveryDoctorReport(
        { ...retainedComplete, retentionReviewAfter: deadline },
        true,
        "repair",
      ),
    );
  assert.throws(() =>
    renderDockerRecoveryDoctorReport(
      { ...value, retentionReviewAfter: "2026-10-24T00:00:00.000Z" },
      true,
      "repair",
    ),
  );
  for (const key of [
    "outcomeConfirmed",
    "finalCheckpointConfirmed",
    "operationCleanupConfirmed",
  ])
    assert.throws(() =>
      renderDockerRecoveryDoctorReport(
        { ...retained, [key]: false },
        true,
        "repair",
      ),
    );
  for (const key of [
    "outcomeConfirmed",
    "finalCheckpointConfirmed",
    "operationCleanupConfirmed",
  ])
    assert.throws(() =>
      renderDockerRecoveryDoctorReport(
        { ...waiting, [key]: false },
        true,
        "repair",
      ),
    );
  assert.throws(() =>
    renderDockerRecoveryDoctorReport(
      { ...value, status: "blocked", completionConfirmed: false },
      true,
      "repair",
    ),
  );
  assert.throws(() =>
    renderDockerRecoveryDoctorReport(
      {
        ...waiting,
        outcomeConfirmed: false,
        finalCheckpointConfirmed: false,
        operationCleanupConfirmed: false,
      },
      true,
      "repair",
    ),
  );
  assert.equal(
    renderDockerRecoveryDoctorReport(
      {
        ...waiting,
        status: "blocked",
        reason: "docker_repair_state_unavailable",
      },
      true,
      "repair",
    ).exitCode,
    2,
  );
  let getters = 0;
  assert.throws(() =>
    renderDockerRecoveryDoctorReport(
      Object.defineProperty({ ...value }, "reason", {
        get: () => {
          getters++;
          return "secret";
        },
      }),
      true,
      "repair",
    ),
  );
  assert.throws(() =>
    renderDockerRecoveryDoctorReport(
      new Proxy(value, {
        get: () => {
          getters++;
          throw new Error("fixture");
        },
      }),
      true,
      "repair",
    ),
  );
  assert.equal(getters, 0);
  const extra = Object.defineProperty({ ...value }, "internalRoot", {
    get: () => {
      getters++;
      return "private-root";
    },
  });
  assert.equal(
    renderDockerRecoveryDoctorReport(extra, true, "repair").stdout.includes(
      "internalRoot",
    ),
    false,
  );
  assert.equal(getters, 0);
});

/**
 * 現行のparserは処置の混在と不正な引数を拒否する。
 * @responsibility 移管後の正式APIとCLI取消・表示の接続を確認する。
 * @trace PRL-ST-001
 * @precondition 実CLI本文と有限代役、合成参照だけを使用する。
 * @stimulus 正常・取消・入力拒否・解除失敗を与える。
 * @observation API呼出し、元参照、Signal、解除順、出力と終了値。
 * @oracle 受付拒否は下位0、一次理由保持、表示後の再送なし。
 * @cleanup VM内のみ。実Docker・認証・外部AIなし。
 * @boundary PRL-ST-001=Related 2 Blocks: 正式APIとCLI。
 */
test("現行のparserは処置の混在と不正な引数を拒否する", () => {
  for (const args of [
    ["doctor"],
    ["doctor", "--isolation", "--json"],
    ["doctor", "--json", "--isolation"],
    ["maintenance", "repair"],
    ["recovery", "inspect", recoveryId, "--json"],
    ["recovery", "resume", recoveryId, "--restart-docker", "--json"],
    ["recovery", "resume", recoveryId, "--json", "--restart-docker"],
  ])
    assert.equal(parseDoctorArguments(args, undefined).status, "ok");
  for (const args of [
    ["doctor", "check"],
    ["doctor", "isolation"],
    ["doctor", "--isolation", "--isolation"],
    ["doctor", "--json", "--json"],
    ["maintenance", "repair", "--isolation"],
    ["recovery", "resume"],
    ["recovery", "inspect"],
    ["recovery", "inspect", recoveryId, "--restart-docker"],
    ["recovery", "inspect", recoveryId, "--json", "--json"],
    ["recovery", "resume", recoveryId, "--json", "--json"],
    ["recovery", "resume", "invalid", "--restart-docker"],
    ["recovery", "resume", recoveryId, "--restart-docker", "--restart-docker"],
    ["recovery", "resume", hostRecoveryId, "--restart-docker"],
    ["recovery", "resume", recoveryId, "--retain", recoveryId],
    ["maintenance", "repair", "--retain"],
    ["maintenance", "repair", "--retain", recoveryId],
    ["maintenance", "repair", "--retain", "--json"],
    ["maintenance", "repair", "--json", "--retain", recoveryId],
    ["maintenance", "repair", "--restart-docker"],
  ])
    assert.equal(parseDoctorArguments(args, undefined).status, "blocked");
});

test("分割試行の回復表示は技術回収と試行の中断確定を区別する", () => {
  const renderResume = (value: unknown, json: boolean) =>
    renderDockerRecoveryDoctorReport(value, json, "resume", recoveryId);
  const base = {
    status: "recovered",
    reason: "work_docker_interrupted_attempt_recovered",
    recoveryId,
    technicalRecoveryCompleted: true,
    taskRecoveryCompleted: true,
    cliCleanupConfirmed: true,
    cliCleanupReason: null,
  };
  const rendered = renderResume({ ...base, secret: "not_public" }, true);
  assert.equal(rendered.exitCode, 0);
  assert.deepEqual(JSON.parse(rendered.stdout), base);
  assert.match(renderResume(base, false).stdout, /元の試行を中断として確定/);
  const savedOutcome = renderResume(
    {
      status: "recovered",
      reason: "work_docker_task_recovered",
      recoveryId,
      taskRecoveryCompleted: true,
      cliCleanupConfirmed: true,
      cliCleanupReason: null,
    },
    false,
  );
  assert.equal(savedOutcome.exitCode, 0);
  assert.match(savedOutcome.stdout, /元の試行の終端を確定/);
  const pending = {
    ...base,
    reason: "work_docker_technical_recovered",
    taskRecoveryCompleted: false,
    taskRecoveryReason: "work_docker_interruption_storage_unconfirmed",
    workRecoveryId: `work-write.${"a".repeat(64)}`,
  };
  assert.deepEqual(JSON.parse(renderResume(pending, true).stdout), pending);
  const pendingText = renderResume(pending, false);
  assert.equal(pendingText.exitCode, 0);
  assert.match(pendingText.stdout, /回収済み/);
  assert.match(pendingText.stdout, /Taskの終了は確認できません/);
  assert.ok(pendingText.stdout.includes(pending.workRecoveryId));
  const release = {
    ...base,
    cliCleanupConfirmed: false,
    cliCleanupReason: "cli_release_unconfirmed",
  };
  const failedRelease = renderResume(release, true);
  assert.equal(failedRelease.exitCode, 2);
  assert.deepEqual(JSON.parse(failedRelease.stdout), release);
  for (const value of [
    { ...base, status: "blocked" },
    { ...base, technicalRecoveryCompleted: false },
    { ...base, recoveryId: null },
    { ...base, recoveryId: "docker-task.11111111-2222-4333-8444-555555555556" },
    { ...pending, workRecoveryId: "not_a_reference" },
  ])
    assert.throws(() => renderResume(value, true), /diagnostic_failed/);

  let getters = 0;
  for (const key of [
    "contract",
    "status",
    "technicalRecoveryCompleted",
    "taskRecoveryReason",
  ]) {
    const input = { ...base };
    Object.defineProperty(input, key, {
      enumerable: true,
      get() {
        getters++;
        throw new Error("secret");
      },
    });
    assert.throws(() => renderResume(input, true), /diagnostic_failed/);
  }
  const inherited = Object.getOwnPropertyDescriptor(
    Object.prototype,
    "contract",
  );
  try {
    Object.defineProperty(Object.prototype, "contract", {
      configurable: true,
      get() {
        getters++;
        throw new Error("secret");
      },
    });
    assert.equal(
      renderDockerRecoveryDoctorReport({ status: "blocked" }, true).exitCode,
      2,
    );
  } finally {
    if (inherited)
      Object.defineProperty(Object.prototype, "contract", inherited);
    else Reflect.deleteProperty(Object.prototype, "contract");
  }
  assert.equal(getters, 0);
});

/**
 * invokeCliのTest準備責務を実行する。
 *
 * @responsibility invokeCliがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace PRL-ST-001
 * @precondition 呼出し元Test CaseがJSONまたは人間表示を指定する。
 * @stimulus 自己生成Git Rootで元操作のない回復CLIを呼ぶ。
 * @observation exact Git Root、公開結果、fixtureの保存領域の前後を観測する。
 * @oracle 現行の回復先がなければ正規拒否し、fixtureに保存先を作らない。
 * @cleanup 共通fixtureが作成した専用Rootをfinallyで清掃する。
 * @boundary PRL-ST-001=Direct Boundary: coordinator Test Source→対象契約
 */
function invokeCli(isJson: boolean) {
  return withUnsignedRuntimeFixture((root) => {
    execFileSync("git", ["init", "--quiet"], {
      cwd: root,
      windowsHide: true,
    });
    fs.writeFileSync(
      path.join(root, "fixture-marker.txt"),
      "public recovery fixture\n",
    );
    execFileSync("git", ["add", "--", "fixture-marker.txt"], {
      cwd: root,
      windowsHide: true,
    });
    execFileSync(
      "git",
      [
        "-c",
        "user.name=CRDD Test",
        "-c",
        "user.email=crdd-test@example.invalid",
        "-c",
        "core.hooksPath=NUL",
        "commit",
        "--no-gpg-sign",
        "--quiet",
        "-m",
        "Recovery CLI fixture",
      ],
      { cwd: root, windowsHide: true },
    );
    const resolved = execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd: root,
      windowsHide: true,
      encoding: "utf8",
    }).trim();
    assert.equal(
      fs.realpathSync.native(resolved),
      fs.realpathSync.native(root),
    );
    assert.equal(
      execFileSync("git", ["ls-files"], {
        cwd: root,
        windowsHide: true,
        encoding: "utf8",
      }),
      "fixture-marker.txt\n",
    );
    const area = path.join(root, ".crdd");
    const entries = () =>
      fs.existsSync(area) ? fs.readdirSync(area).sort() : null;
    const before = entries();
    const result = spawnSync(
      process.execPath,
      [
        "--experimental-strip-types",
        path.join(root, "40_Develop", "crdd-server", "bin", "crdd-server.ts"),
        "recovery",
        "resume",
        recoveryId,
        ...(isJson ? ["--json"] : []),
      ],
      { cwd: root, windowsHide: true, encoding: "utf8", timeout: 10_000 },
    );
    assert.deepEqual(entries(), before);
    return result;
  });
}

/**
 * CLI共通projectorはEvidenceの保持・非保持・不明を推測せず分離するを検証する。
 *
 * @responsibility CLI共通projectorはEvidenceの保持・非保持・不明を推測せず分離するの合否判定を所有する。
 * @trace PRL-ST-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI共通projectorはEvidenceの保持・非保持・不明を推測せず分離するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-ST-001=Direct Boundary: coordinator Test Source→対象契約
 */
test("CLI共通projectorはEvidenceの保持・非保持・不明を推測せず分離する", () => {
  for (const [evidenceState, expected] of [
    ["preserved", /回復根拠: 保持済み/u],
    ["not_preserved", /回復根拠: 保持されていません/u],
    ["unknown", /回復根拠: 保持状況は未確認/u],
  ] as const) {
    const human = renderDockerRecoveryDoctorReport(
      {
        status: "blocked",
        reason: "docker_task_recovery_create_outcome_unknown",
        recoveryId: evidenceState === "not_preserved" ? null : recoveryId,
        manualRecoveryRequired: true,
        evidenceState,
      },
      false,
    );
    assert.match(human.stdout, expected);
    if (evidenceState === "not_preserved") {
      assert.match(human.stdout, /再利用できる回復IDは取得できていません/u);
      assert.match(
        human.stdout,
        /理由と回復根拠の保持状況をRuntime運用担当者へ渡してください/u,
      );
      assert.match(
        human.stdout,
        /名前やラベルだけを根拠に資源を削除しないでください/u,
      );
      assert.doesNotMatch(human.stdout, /次の操作: coordinator doctor/u);
    }
  }
});

/**
 * 日本語の環境診断は未実行・状態変更なし・認証値非記録を明示するを検証する。
 *
 * @responsibility 日本語の環境診断は未実行・状態変更なし・認証値非記録を明示するの合否判定を所有する。
 * @trace PRL-ST-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 日本語の環境診断は未実行・状態変更なし・認証値非記録を明示するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-ST-001=Direct Boundary: coordinator Test Source→対象契約
 */
test("日本語の環境診断は未実行・状態変更なし・認証値非記録を明示する", () => {
  const report = Object.freeze({
    status: "blocked",
    providers: {
      codex: { located: true },
      claude: { located: false },
    },
    credentials: { valuesRecorded: false },
    filesystem: { enforcement: "fixture_filesystem_enforcement" },
    egress: { providerAllowlist: "fixture_provider_allowlist" },
    runtimeRootEvaluation: { status: "candidate" },
    blockers: [{ id: "fixture_check", reason: "fixture_reason" }],
  });
  const human = renderDockerRecoveryDoctorReport(report, false);
  const json = renderDockerRecoveryDoctorReport(report, true);
  assert.equal(json.stdout, `${JSON.stringify(report, null, 2)}\n`);
  assert.equal(human.exitCode, 2);
  assert.equal(json.exitCode, human.exitCode);
  assert.match(
    human.stdout,
    /codex: 実行ファイルを検出; 実行による確認は行っていません/u,
  );
  assert.match(
    human.stdout,
    /claude: 実行ファイルが見つかりません; 実行による確認は行っていません/u,
  );
  assert.match(human.stdout, /認証情報の値の記録: なし/u);
  assert.match(
    human.stdout,
    /ファイルシステム制約の強制状態: fixture_filesystem_enforcement/u,
  );
  assert.match(
    human.stdout,
    /Provider外部送信先の許可リスト: fixture_provider_allowlist/u,
  );
  assert.match(
    human.stdout,
    /Runtimeルートの評価: candidate; 状態変更は行っていません/u,
  );
  assert.match(human.stdout, /実行を妨げる事項: 1/u);
  assert.match(human.stdout, /fixture_check: fixture_reason/u);
});

/**
 * CLI共通projectorはHost release不明時もexact IDと再実行commandを保持するを検証する。
 *
 * @responsibility CLI共通projectorはHost release不明時もexact IDと再実行commandを保持するの合否判定を所有する。
 * @trace PRL-ST-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI共通projectorはHost release不明時もexact IDと再実行commandを保持するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-ST-001=Direct Boundary: coordinator Test Source→対象契約
 */
test("CLI共通projectorはHost release不明時もexact IDと再実行commandを保持する", () => {
  const report = Object.freeze({
    status: "blocked",
    reason: "host_recovery_generation_release_unconfirmed",
    recoveryId: hostRecoveryId,
  });
  const json = renderDockerRecoveryDoctorReport(report, true);
  assert.equal(json.exitCode, 2);
  assert.deepEqual(JSON.parse(json.stdout), report);
  const human = renderDockerRecoveryDoctorReport(report, false);
  assert.equal(human.exitCode, 2);
  assert.match(human.stdout, new RegExp(hostRecoveryId, "u"));
  assert.match(
    human.stdout,
    new RegExp(`次の操作: crdd-server recovery resume ${hostRecoveryId}`, "u"),
  );
  assert.doesNotMatch(human.stdout, /C:\\/u);
});

/**
 * CLI共通projectorはthird stateをblocked、回復成功をexit 0へ分離するを検証する。
 *
 * @responsibility CLI共通projectorはthird stateをblocked、回復成功をexit 0へ分離するの合否判定を所有する。
 * @trace PRL-ST-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus CLI共通projectorはthird stateをblocked、回復成功をexit 0へ分離するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-ST-001=Direct Boundary: coordinator Test Source→対象契約
 */
test("CLI共通projectorはthird stateをblocked、回復成功をexit 0へ分離する", () => {
  const third = {
    status: "blocked",
    reason: "docker_task_recovery_root_unverified",
  };
  assert.equal(third.status, "blocked");
  const blocked = renderDockerRecoveryDoctorReport(third, false);
  assert.equal(blocked.exitCode, 2);
  assert.match(blocked.stdout, /docker_task_recovery_root_unverified/u);
  const recovered = renderDockerRecoveryDoctorReport(
    {
      status: "recovered",
      reason: "docker_task_recovery_completed",
      recoveryId: null,
    },
    true,
  );
  assert.equal(recovered.exitCode, 0);
  assert.equal(JSON.parse(recovered.stdout).status, "recovered");
});

/** @trace PRL-ST-001 現行試行の回収と中断確定を区別し、余分な値を公開しない。 */
/**
 * 実CLIのdocker-task dispatchはJSONでexact IDと安全なblocked理由を返すを検証する。
 *
 * @responsibility 実CLIのdocker-task dispatchはJSONでexact IDと安全なblocked理由を返すの合否判定を所有する。
 * @trace PRL-ST-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 実CLIのdocker-task dispatchはJSONでexact IDと安全なblocked理由を返すの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-ST-001=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("実CLIのdocker-task dispatchはJSONでexact IDと安全なblocked理由を返す", () => {
  const result = invokeCli(true);
  assert.equal(result.status, 2, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    status: "blocked",
    reason: "coordinator_recovery_current_operation_unconfirmed",
    recoveryId,
    hostCleanupCompleted: false,
    cliCleanupConfirmed: true,
    cliCleanupReason: null,
  });
  assert.equal(result.stderr, "");
});

/**
 * 実CLIの人間表示はmanual recoveryとEvidence不明を示し反復実行を誘導しないを検証する。
 *
 * @responsibility 実CLIの人間表示はmanual recoveryとEvidence不明を示し反復実行を誘導しないの合否判定を所有する。
 * @trace PRL-ST-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 実CLIの人間表示はmanual recoveryとEvidence不明を示し反復実行を誘導しないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-ST-001=Direct Boundary: crdd-server Test Source→管理CLI
 */
test("実CLIの人間表示は現在回復の停止を示し反復実行を誘導しない", () => {
  const result = invokeCli(false);
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stdout, /Coordinator 技術回復: 停止/u);
  assert.match(result.stdout, new RegExp(`回復ID: ${recoveryId}`, "u"));
  assert.match(result.stdout, /Taskの終了は確認できません/u);
  assert.match(
    result.stdout,
    /理由: coordinator_recovery_current_operation_unconfirmed/u,
  );
  assert.doesNotMatch(result.stdout, /coordinator (?:doctor|recovery resume)/u);
  assert.doesNotMatch(result.stdout, /C:\\/u);
  assert.equal(result.stderr, "");
});
