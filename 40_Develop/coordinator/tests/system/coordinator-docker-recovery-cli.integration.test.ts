/**
 * coordinator:system:coordinator-docker-recovery-cliの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:system:coordinator-docker-recovery-cliが所有する検証責務を実行する。
 * @trace PRL-ST-001
 * @level ST
 * @scope coordinator、docker、recovery、cli
 * @boundary PRL-ST-001=System/E2E: 公開入口→Coordinator→Execution→受入
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";
import {
  admitAuthorizedWorkAttempt,
  parseDockerTaskRecoveryId,
  readExecutionStorageBinding,
} from "@qual-lab/crdd-execution-model";
import { getRepository } from "@qual-lab/crdd-version-control";
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";
import { createResourceOperationFixture } from "../../../execution-model/tests/support/resource-operation.ts";
import { sourceDeclaration } from "../../../execution-model/tests/support/source-declaration.ts";
import {
  parseDoctorArguments,
  renderDockerRecoveryDoctorReport,
  renderRecoveryObservation,
} from "../../src/cli/command.ts";
import { readRecovery } from "../../src/index.ts";
import { readExecutionCancellation } from "../../src/lifecycle/validation.ts";
import { withUnsignedRuntimeFixture } from "../support/unsigned-distribution-fixture.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage-fixture.ts";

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
    { rootCapability: repository.capability },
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
        path.resolve(import.meta.dirname, "../../bin/coordinator.ts"),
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
    assert.equal(value.contract, "crdd-coordinator/recovery-observation/v2");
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
      rootIdentity: null,
      childIdentities: {},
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
      rootIdentity: { dev: "1", ino: "2", birthtimeNs: "3" },
      childIdentities: Object.fromEntries(
        [
          "workspace",
          "providerHome",
          "tmp",
          "events",
          "projection",
          "management",
        ].map((key, index) => [
          key,
          { dev: "1", ino: String(index + 3), birthtimeNs: "4" },
        ]),
      ),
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
        { rootCapability: repository.capability },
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
    const retained = uncertain.discloseReadRetention(repository.capability);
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
    schema: "crdd-coordinator/docker-repair-identity/v3",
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
        { rootCapability: repository.capability },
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
    repository.capability,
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
            path.resolve(import.meta.dirname, "../../bin/coordinator.ts"),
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
            path.resolve(import.meta.dirname, "../../bin/coordinator.ts"),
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
      get rootCapability() {
        rootReads++;
        assert.equal(rootReads, 1);
        return verified.capability;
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
    { rootCapability: verified.capability },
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
    { rootCapability: verified.capability },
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
      { rootCapability: verified.capability },
      new AbortController().signal,
    ),
  );
  assert.equal(hooks, 0);
  const cli = spawnSync(
    process.execPath,
    [
      path.resolve(import.meta.dirname, "../../bin/coordinator.ts"),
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

/**
 * 照会CLIが読取り以外の操作を呼ばないことを確認する。
 * @responsibility 保存照会と実回復を入口から分離する。
 * @trace PRL-ST-001
 * @precondition 実CLI宣言と三状態を返す有限の正式API代役。
 * @stimulus 同じinspect要求を三状態で実行する。
 * @observation API回数、元ID、JSON、終了値と未使用API。
 * @oracle readRecovery一回だけ。unknownは終了2、それ以外は0。
 * @cleanup VM内だけ。子Process・Fileを作らない。
 * @boundary CLI→正式読取りAPI。
 */
test("回復照会CLIは読取りだけを一回呼び三状態を表示する", async () => {
  const source = fs.readFileSync(
    new URL("../../src/cli/command.ts", import.meta.url),
    "utf8",
  );
  const body = stripTypeScriptTypes(
    sourceDeclaration(source, "runDoctorCommand"),
  );
  for (const observationState of [
    "recorded",
    "not_recorded",
    "unknown",
  ] as const) {
    let reads = 0,
      stdout = "",
      exitCode = -1;
    const root = {};
    const context = {
      AbortController,
      parseDoctorArguments,
      UsageError: class extends Error {},
      resolveVerifiedRepositoryRootFromWorkingDirectory: () => "fixture",
      getRepository: () => ({ status: "completed", capability: root }),
      readRecovery: (
        request: { recoveryId: string },
        owner: { rootCapability: unknown },
      ) => {
        reads++;
        assert.equal(request.recoveryId, recoveryId);
        assert.equal(owner.rootCapability, root);
        return {
          contract: "crdd-coordinator/recovery-observation/v2",
          status: observationState === "unknown" ? "blocked" : "completed",
          reason: "coordinator_recovery_observation_unknown",
          recoveryId,
          observationState,
          record: null,
          dockerResourcesObserved: false,
          lockReleased: true,
        };
      },
      renderRecoveryObservation,
      renderDoctorCommandFailure: () => {
        throw Error("unexpected_failure");
      },
      process: {
        cwd: () => "fixture",
        stdout: {
          write: (value: string) => {
            stdout += value;
          },
        },
        set exitCode(value: number) {
          exitCode = value;
        },
      },
    };
    const run = runInNewContext(`${body};runDoctorCommand`, context);
    await run(["recovery", "inspect", recoveryId, "--json"]);
    assert.equal(reads, 1);
    assert.equal(JSON.parse(stdout).observationState, observationState);
    assert.equal(exitCode, observationState === "unknown" ? 2 : 0);
  }
});

/**
 * 保存観測の公開面と失敗分類を有限Readerで反証する。
 * @responsibility 四種のexact参照、読取り失敗、取消、非秘密投影を確認する。
 * @trace PRL-ST-001
 * @precondition 製品宣言と、処置APIを持たない有限Readerだけ。
 * @stimulus 一致・欠測・重複・破損・Token照合失敗・取消を与える。
 * @observation 公開結果、元参照、Reader回数とProbe照合回数。
 * @oracle 不明を不在へ畳まず、保存情報を実資源観測へ昇格しない。
 * @cleanup VM内だけ。実AI・Docker・保持物・保存Fileを操作しない。
 * @boundary 回復照会Ownerと保存Reader。
 */
test("回復照会はTask・Repair・HostとProbe用途の保存観測を分離し処置を発行しない", () => {
  const source = fs.readFileSync(
    new URL("../../src/lifecycle/query.ts", import.meta.url),
    "utf8",
  );
  const body = stripTypeScriptTypes(
    sourceDeclaration(source, "projectRecoveryRecord") +
      "\n" +
      sourceDeclaration(source, "readRecordedRecovery"),
  );
  const repairId = `docker-repair.${"a".repeat(64)}.${"b".repeat(64)}`;
  const probeId = "host-operation.OP-654321";
  const task = {
    kind: "docker_task",
    recoveryId,
    phase: "terminal",
    identityJson: JSON.stringify({
      operationMode: "boolean_probe",
      operationId: "OP-123456",
    }),
    lease: "unknown",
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
    recoveryId: repairId,
    phase: "awaiting_disposition",
    disposition: "pending_human_decision",
    outcome: null,
    identityJson: "PRIVATE",
  };
  const host = {
    kind: "host_operation",
    operationId: "OP-123456",
    resources: null,
    recoveryId: "host-operation.OP-123456",
    phase: "preparing",
    cleanup: "not_requested",
    rootIdentity: { dev: "PRIVATE", ino: "PRIVATE", birthtimeNs: "PRIVATE" },
    childIdentities: {},
  };
  const probeRecord = {
    ...host,
    operationId: "OP-654321",
    recoveryId: probeId,
    purpose: "isolation_probe",
  };
  let records: Array<
    Record<string, unknown> & { kind: string; recoveryId: string }
  > = [task, repair, host, probeRecord];
  let reads = 0;
  let unavailable = false,
    release = true,
    throws = false,
    probeFailure = false;
  let layout: "empty" | "unknown" | undefined;
  let abortDuringRead: AbortController | null = null;
  const objectiveRecoveryId = `work-write.${"c".repeat(64)}`;
  let workWriteRecord: Record<string, unknown> | null = null;
  let splitRepairRecord: Record<string, unknown> | null = null;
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
  const context = {
    Object,
    JSON,
    path,
    parseDockerTaskRecoveryId,
    readExecutionCancellation,
    borrowCoordinatorRecoveryRepository: () => storage,
    recoveryStorageInput: () => storage,
    withRecoveryReadRetention: (value: unknown) => value,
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
    readWorkDockerRepairRecovery: (repository: unknown, id: string) => {
      assert.equal(repository, storage);
      assert.equal(id, repairId);
      return (
        splitRepairRecord ?? readTechnical(repository, id, "docker_repair")
      );
    },
    observeWorkMaintenanceStorage: (repository: unknown) => {
      assert.equal(repository, storage);
      assert.ok(layout);
      abortDuringRead?.abort();
      return layout;
    },
  };
  const storage = Object.freeze({ root: { directory: "fixture-only" } });
  const read = runInNewContext(`${body};readRecordedRecovery`, context);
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
    const result = read(objectiveRecoveryId, {}, new AbortController().signal);
    assert.equal(result.observationState, "recorded");
    assert.equal(result.recoveryId, objectiveRecoveryId);
    assert.equal(result.dockerResourcesObserved, false);
    assert.deepEqual(structuredClone(result.record), {
      kind: "work_write",
      lockCount: 1,
      gitIgnoreRecoveryRequired: false,
      ...projected,
    });
  }
  abortDuringRead = new AbortController();
  const cancelledObjectiveRead = read(
    objectiveRecoveryId,
    {},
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
    const result = read(id, {}, new AbortController().signal);
    assert.equal(result.observationState, "recorded");
    assert.equal(result.recoveryId, id);
    assert.equal(result.dockerResourcesObserved, false);
    assert.equal(result.contract, "crdd-coordinator/recovery-observation/v2");
    assert.doesNotMatch(
      JSON.stringify(result),
      /PRIVATE|hostPaths|identityJson|root/,
    );
  }
  assert.equal(reads, 4);
  for (const [status, expected] of [
    ["recorded", "recorded"],
    ["missing", "not_recorded"],
    ["unconfirmed", "unknown"],
  ] as const) {
    splitRepairRecord = { status, record: repair, lockReleased: false };
    const result = read(repairId, {}, new AbortController().signal);
    assert.equal(result.observationState, expected);
    assert.equal(
      result.record?.kind ?? null,
      status === "recorded" ? "docker_repair" : null,
    );
    assert.equal(reads, 4);
  }
  splitRepairRecord = null;
  const hostResult = read(host.recoveryId, {}, new AbortController().signal);
  assert.equal(hostResult.record.kind, "host_operation");
  assert.equal(hostResult.record.hostCleanup, "not_requested");
  assert.equal(hostResult.record.resources, null);
  assert.equal(reads, 5);
  records = [
    {
      ...host,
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
    },
  ];
  const probeHost = read(host.recoveryId, {}, new AbortController().signal);
  assert.equal(probeHost.observationState, "recorded");
  assert.equal(probeHost.record.resources[0].key, "probe");
  assert.equal(probeHost.record.resources[0].observation, "unknown");
  assert.doesNotMatch(
    JSON.stringify(probeHost),
    /PRIVATE|snapshot|identity|root/,
  );
  assert.equal(reads, 6);
  records = [task, repair, host, probeRecord];
  const saved = JSON.stringify(records);
  records = [];
  assert.equal(
    read(host.recoveryId, {}, new AbortController().signal).observationState,
    "not_recorded",
  );
  assert.equal(
    read(recoveryId, {}, new AbortController().signal).observationState,
    "not_recorded",
  );
  records = [task, task];
  assert.equal(
    read(recoveryId, {}, new AbortController().signal).observationState,
    "unknown",
  );
  records = [host, host];
  assert.equal(
    read(host.recoveryId, {}, new AbortController().signal).observationState,
    "unknown",
  );
  records = [task];
  unavailable = true;
  assert.equal(
    read(recoveryId, {}, new AbortController().signal).observationState,
    "unknown",
  );
  unavailable = false;
  layout = "unknown";
  const missing = read(host.recoveryId, {}, new AbortController().signal);
  assert.equal(missing.observationState, "unknown");
  assert.equal(missing.record, null);
  assert.equal(missing.lockReleased, true);
  assert.equal(missing.dockerResourcesObserved, false);
  layout = "empty";
  assert.equal(
    read(host.recoveryId, {}, new AbortController().signal).observationState,
    "not_recorded",
  );
  abortDuringRead = new AbortController();
  assert.equal(
    read(host.recoveryId, {}, abortDuringRead.signal).reason,
    "coordinator_recovery_observation_cancelled",
  );
  abortDuringRead = null;
  layout = undefined;
  release = false;
  const unreleased = read(recoveryId, {}, new AbortController().signal);
  assert.equal(unreleased.observationState, "unknown");
  assert.equal(unreleased.lockReleased, false);
  release = true;
  throws = true;
  assert.equal(
    read(recoveryId, {}, new AbortController().signal).observationState,
    "unknown",
  );
  throws = false;
  probeFailure = true;
  assert.equal(
    read(probeId, {}, new AbortController().signal).observationState,
    "unknown",
  );
  probeFailure = false;
  records = [{ ...task, identityJson: "PRIVATE" }, host];
  const taskResult = read(recoveryId, {}, new AbortController().signal);
  assert.equal(taskResult.observationState, "recorded");
  assert.equal(taskResult.record.hostCleanup, "not_requested");
  assert.doesNotMatch(JSON.stringify(taskResult), /PRIVATE|identityJson|root/u);
  const before = reads;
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
    assert.equal(
      read(id, {}, new AbortController().signal).reason,
      "coordinator_recovery_id_invalid",
    );
  assert.equal(reads, before);
  const cancelled = new AbortController();
  cancelled.abort();
  assert.equal(
    read(recoveryId, {}, cancelled.signal).reason,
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
    read(recoveryId, {}, invalidSignal).reason,
    "coordinator_recovery_signal_invalid",
  );
  assert.equal(customGetterCalls, 0);
  assert.equal(reads, before);
  records = [task];
  abortDuringRead = new AbortController();
  assert.equal(
    read(recoveryId, {}, abortDuringRead.signal).reason,
    "coordinator_recovery_observation_cancelled",
  );
  assert.equal(JSON.stringify([task, repair, host, probeRecord]), saved);
});

/**
 * 現在CLIは正式APIを一度待機しRootと取消を結合する。
 * @responsibility 移管後の正式APIとCLI取消・表示の接続を確認する。
 * @trace PRL-ST-001
 * @precondition 実CLI本文と有限代役、合成参照だけを使用する。
 * @stimulus 正常・取消・入力拒否・解除失敗を与える。
 * @observation API呼出し、元参照、Signal、解除順、出力と終了値。
 * @oracle 受付拒否は下位0、一次理由保持、表示後の再送なし。
 * @cleanup VM内のみ。実Docker・認証・外部AIなし。
 * @boundary PRL-ST-001=Related 2 Blocks: 正式APIとCLI。
 */
test("現在CLIは正式APIを一度待機しRootと取消を結合する", async () => {
  const source = fs.readFileSync(
    new URL("../../src/cli/command.ts", import.meta.url),
    "utf8",
  );
  const body = sourceDeclaration(source, "runDoctorCommand");
  const id = `docker-repair.${"a".repeat(64)}.${"b".repeat(64)}`;
  for (const action of [
    "repair-docker",
    "retain-repair",
    "resume",
    "restart-docker",
  ]) {
    for (const scenario of [
      "normal",
      "binding",
      "root",
      "resolve_throw",
      "producer_throw",
      "unbind",
      "unbind_throw",
      "render_throw",
      "write_throw",
      "cancel",
    ]) {
      let calls = 0,
        output = "",
        exitCode = -1,
        releases = 0;
      const events: string[] = [];
      const controllerRoot = {};
      const args =
        action === "repair-docker"
          ? ["maintenance", "repair", "--json"]
          : action === "retain-repair"
            ? ["maintenance", "repair", "--retain", id, "--json"]
            : action === "resume"
              ? ["recovery", "resume", id, "--json"]
              : [
                  "recovery",
                  "resume",
                  recoveryId,
                  "--restart-docker",
                  "--json",
                ];
      const expectedId = action === "restart-docker" ? recoveryId : id;
      /**
       * 有限の修復結果を返し、CLIからの元参照と取消Signalを観測する。
       * @responsibility 正式API代役の呼出し回数・相関と注入故障を検査する。
       * @trace PRL-ST-001
       * @precondition 合成ID・Rootと固定scenarioだけを使用する。
       * @stimulus 実CLI本文からAPIへ要求を渡す。
       * @observation 引数、Signal、呼出し数と固定結果を取得する。
       * @oracle 同じ参照を一度だけ受け、例外の自由本文は公開しない。
       * @cleanup N/A: VM内の値だけで実Docker・外部AIを使わない。
       * @boundary PRL-ST-001=Related 2 Blocks: CLIと正式APIの有限代役。
       */
      const produce = async (...received: unknown[]) => {
        calls++;
        events.push("api");
        const signal = received.at(-1);
        assert.ok(signal instanceof AbortSignal);
        assert.equal(
          (received.at(-2) as { rootCapability: unknown }).rootCapability,
          controllerRoot,
        );
        if (action !== "repair-docker")
          assert.equal(
            (received[0] as { recoveryId: string }).recoveryId,
            expectedId,
          );
        if (scenario === "producer_throw")
          throw Error("PRIVATE_FIXTURE_DETAIL");
        return {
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
        };
      };
      const context = {
        AbortController,
        parseDoctorArguments,
        UsageError: class extends Error {},
        resolveVerifiedRepositoryRootFromWorkingDirectory: () => {
          if (scenario === "resolve_throw")
            throw Error("PRIVATE_FIXTURE_DETAIL");
          return "fixture-root";
        },
        getRepository: () =>
          scenario === "root"
            ? { status: "blocked" }
            : { status: "completed", capability: controllerRoot },
        bindCliCancellationSignals: (cancel: () => void) => {
          if (scenario === "cancel") cancel();
          return {
            status: scenario === "binding" ? "blocked" : "bound",
            unbind: () => {
              releases++;
              events.push("release");
              if (scenario === "unbind_throw")
                throw Error("PRIVATE_FIXTURE_DETAIL");
              return { status: scenario === "unbind" ? "unknown" : "released" };
            },
          };
        },
        diagnoseEnvironment: () => {
          throw Error("unexpected_diagnosis");
        },
        recoverExecution: (...args: unknown[]) => {
          assert.equal(action, "resume");
          return produce(...args);
        },
        restartDockerForRecovery: (...args: unknown[]) => {
          assert.equal(action, "restart-docker");
          return produce(...args);
        },
        repairDockerRuntime: (...args: unknown[]) => {
          assert.equal(action, "repair-docker");
          return produce(...args);
        },
        retainRepair: (...args: unknown[]) => {
          assert.equal(action, "retain-repair");
          return produce(...args);
        },
        renderDockerRecoveryDoctorReport: (report: unknown, json: boolean) => {
          events.push("render");
          if (scenario === "render_throw")
            throw Error("PRIVATE_FIXTURE_DETAIL");
          return renderDockerRecoveryDoctorReport(
            JSON.parse(JSON.stringify(report)),
            json,
          );
        },
        renderDoctorCommandFailure: () => ({
          json: JSON.stringify({ status: "blocked", reason: "fixed_failure" }),
          human: "fixed_failure",
          exitCode: 2,
        }),
        process: {
          cwd: () => "fixture-root",
          stdout: {
            write: (value: string) => {
              if (scenario === "write_throw")
                throw Error("PRIVATE_FIXTURE_DETAIL");
              output += value;
            },
          },
          stderr: {
            write: (value: string) => {
              output += value;
            },
          },
          set exitCode(value: number) {
            exitCode = value;
          },
        },
      };
      const run = runInNewContext(`${body};runDoctorCommand`, context);
      if (scenario === "write_throw") await assert.rejects(run(args));
      else await run(args);
      assert.equal(
        calls,
        ["root", "resolve_throw", "binding"].includes(scenario) ? 0 : 1,
        scenario,
      );
      assert.equal(
        releases,
        ["root", "resolve_throw"].includes(scenario) ? 0 : 1,
        scenario,
      );
      assert.doesNotMatch(output, /PRIVATE_FIXTURE_DETAIL/);
      if (
        scenario === "normal" ||
        scenario === "unbind" ||
        scenario === "unbind_throw" ||
        scenario === "cancel"
      ) {
        const result = JSON.parse(output);
        assert.equal(
          result.reason,
          "docker_repair_failed_closed",
          `${action}/${scenario}: ${output}`,
        );
        assert.equal(result.recoveryId, expectedId);
        if (action !== "restart-docker")
          assert.equal(
            result.cliCleanupConfirmed,
            !scenario.startsWith("unbind"),
          );
        assert.ok(events.indexOf("release") < events.indexOf("render"));
        assert.equal(exitCode, 2);
      }
    }
  }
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
    contract: "crdd-coordinator/current-runtime-repair",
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
  assert.equal(renderDockerRecoveryDoctorReport(value, true).exitCode, 0);
  assert.equal(
    renderDockerRecoveryDoctorReport(
      {
        ...value,
        cliCleanupConfirmed: false,
        cliCleanupReason: "docker_repair_cli_cleanup_unconfirmed",
      },
      true,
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
      renderDockerRecoveryDoctorReport({ ...value, ...change }, true),
    );
  const waiting = {
    ...value,
    completionConfirmed: false,
  };
  assert.equal(renderDockerRecoveryDoctorReport(waiting, false).exitCode, 2);
  assert.match(
    renderDockerRecoveryDoctorReport(waiting, false).stdout,
    /保持判断待ち/u,
  );
  const retained = {
    ...value,
    completionConfirmed: false,
    retentionConfirmed: true,
    retentionReviewAfter: "2026-10-24T00:00:00.000Z",
  };
  assert.equal(renderDockerRecoveryDoctorReport(retained, false).exitCode, 2);
  const retainedComplete = {
    ...retained,
    completionConfirmed: true,
  };
  assert.equal(
    renderDockerRecoveryDoctorReport(retainedComplete, false).exitCode,
    0,
  );
  assert.match(
    renderDockerRecoveryDoctorReport(retainedComplete, false).stdout,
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
      ),
    );
  assert.throws(() =>
    renderDockerRecoveryDoctorReport(
      { ...value, retentionReviewAfter: "2026-10-24T00:00:00.000Z" },
      true,
    ),
  );
  for (const key of [
    "outcomeConfirmed",
    "finalCheckpointConfirmed",
    "operationCleanupConfirmed",
  ])
    assert.throws(() =>
      renderDockerRecoveryDoctorReport({ ...retained, [key]: false }, true),
    );
  for (const key of [
    "outcomeConfirmed",
    "finalCheckpointConfirmed",
    "operationCleanupConfirmed",
  ])
    assert.throws(() =>
      renderDockerRecoveryDoctorReport({ ...waiting, [key]: false }, true),
    );
  assert.throws(() =>
    renderDockerRecoveryDoctorReport(
      { ...value, status: "blocked", completionConfirmed: false },
      true,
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
    renderDockerRecoveryDoctorReport(extra, true).stdout.includes(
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

/**
 * 修復の公開投影は内部保存checkpointを返さない。
 * @responsibility 移管後の正式APIとCLI取消・表示の接続を確認する。
 * @trace PRL-ST-001
 * @precondition 実CLI本文と有限代役、合成参照だけを使用する。
 * @stimulus 正常・取消・入力拒否・解除失敗を与える。
 * @observation API呼出し、元参照、Signal、解除順、出力と終了値。
 * @oracle 受付拒否は下位0、一次理由保持、表示後の再送なし。
 * @cleanup VM内のみ。実Docker・認証・外部AIなし。
 * @boundary PRL-ST-001=Related 2 Blocks: 正式APIとCLI。
 */
test("修復の公開投影は内部保存checkpointを返さない", () => {
  const source = fs.readFileSync(
    new URL("../../src/lifecycle/environment.ts", import.meta.url),
    "utf8",
  );
  const start = source.indexOf(
    "export function projectDockerRepairObservation(",
  );
  const end = source.indexOf("\n/**", start);
  const body = stripTypeScriptTypes(
    source.slice(start, end < 0 ? undefined : end).replace("export ", ""),
  );
  const project = runInNewContext(`${body};projectDockerRepairObservation`, {});
  const value = project(
    {
      status: "blocked",
      reason: "primary_fixture_failure",
      recoveryId,
      finalCheckpointConfirmed: false,
      outcomeConfirmed: false,
      retentionConfirmed: false,
      retentionReviewAfter: null,
      completionConfirmed: false,
      operationCleanupConfirmed: false,
      publicationEvidence: { private: "PRIVATE_FIXTURE_DETAIL" },
      checkpoints: ["PRIVATE_FIXTURE_DETAIL"],
    },
    null,
  );
  assert.deepEqual(
    Object.keys(value).sort(),
    [
      "status",
      "reason",
      "recoveryId",
      "finalCheckpointConfirmed",
      "outcomeConfirmed",
      "retentionConfirmed",
      "retentionReviewAfter",
      "completionConfirmed",
      "operationCleanupConfirmed",
    ].sort(),
  );
  assert.equal(value.reason, "primary_fixture_failure");
  const expected = `docker-repair.${"a".repeat(64)}.${"b".repeat(64)}`;
  const other = `docker-repair.${"c".repeat(64)}.${"d".repeat(64)}`;
  const mismatch = project(
    {
      ...value,
      recoveryId: other,
      completionConfirmed: true,
    },
    expected,
  );
  assert.equal(mismatch.recoveryId, expected);
  assert.equal(mismatch.status, "blocked");
  assert.equal(mismatch.reason, "docker_repair_boundary_unavailable");
  for (const key of [
    "finalCheckpointConfirmed",
    "outcomeConfirmed",
    "retentionConfirmed",
    "completionConfirmed",
    "operationCleanupConfirmed",
  ])
    assert.equal(mismatch[key], false);
  assert.equal(mismatch.retentionReviewAfter, null);
  assert.equal(JSON.stringify(mismatch).includes(other), false);
  assert.doesNotMatch(JSON.stringify(value), /PRIVATE_FIXTURE_DETAIL/);
});

/** @trace PRL-ST-001 現行試行の回収と中断確定を区別し、余分な値を公開しない。 */
test("分割試行の回復表示は技術回収と試行の中断確定を区別する", () => {
  const base = {
    contract: "crdd-coordinator/work-docker-technical-recovery/v1",
    status: "recovered",
    reason: "work_docker_interrupted_attempt_recovered",
    recoveryId,
    technicalRecoveryCompleted: true,
    taskRecoveryCompleted: true,
    cliCleanupConfirmed: true,
    cliCleanupReason: null,
  };
  const rendered = renderDockerRecoveryDoctorReport(
    { ...base, secret: "not_public" },
    true,
  );
  assert.equal(rendered.exitCode, 0);
  assert.deepEqual(JSON.parse(rendered.stdout), base);
  assert.match(
    renderDockerRecoveryDoctorReport(base, false).stdout,
    /元の試行を中断として確定/,
  );
  const savedOutcome = renderDockerRecoveryDoctorReport(
    {
      contract: "crdd-coordinator/work-docker-task-recovery/v1",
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
  assert.deepEqual(
    JSON.parse(renderDockerRecoveryDoctorReport(pending, true).stdout),
    pending,
  );
  const pendingText = renderDockerRecoveryDoctorReport(pending, false);
  assert.equal(pendingText.exitCode, 0);
  assert.match(pendingText.stdout, /回収済み/);
  assert.match(pendingText.stdout, /Taskの終了は確認できません/);
  assert.ok(pendingText.stdout.includes(pending.workRecoveryId));
  const release = {
    ...base,
    cliCleanupConfirmed: false,
    cliCleanupReason: "cli_release_unconfirmed",
  };
  const failedRelease = renderDockerRecoveryDoctorReport(release, true);
  assert.equal(failedRelease.exitCode, 2);
  assert.deepEqual(JSON.parse(failedRelease.stdout), release);
  for (const value of [
    { ...base, status: "blocked" },
    { ...base, technicalRecoveryCompleted: false },
    { ...base, recoveryId: null },
    { ...pending, workRecoveryId: "not_a_reference" },
  ])
    assert.throws(
      () => renderDockerRecoveryDoctorReport(value, true),
      /diagnostic_failed/,
    );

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
    assert.throws(
      () => renderDockerRecoveryDoctorReport(input, true),
      /diagnostic_failed/,
    );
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
        path.join(root, "40_Develop", "coordinator", "bin", "coordinator.ts"),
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
 * 実CLIのdocker-task dispatchはJSONでexact IDと安全なblocked理由を返すを検証する。
 *
 * @responsibility 実CLIのdocker-task dispatchはJSONでexact IDと安全なblocked理由を返すの合否判定を所有する。
 * @trace PRL-ST-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 実CLIのdocker-task dispatchはJSONでexact IDと安全なblocked理由を返すの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-ST-001=Direct Boundary: coordinator Test Source→対象契約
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
 * @boundary PRL-ST-001=Direct Boundary: coordinator Test Source→対象契約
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
    new RegExp(`次の操作: coordinator recovery resume ${hostRecoveryId}`, "u"),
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

/**
 * 修復・保持・再入場の三正式入口は同じexact参照を投影する。
 * @responsibility 下位が別IDを返す反例を三Consumerへ接続する。
 * @trace PRL-ST-001
 * @precondition 実API／回復本文と有限の下位代役だけ。
 * @stimulus 下位が別操作の成功を返す。
 * @observation 元ID、公開確認値と下位呼出し回数。
 * @oracle 元IDのblocked・全確認falseとなり、別IDを公開しない。
 * @cleanup VM内のみ。Docker・保存・外部AIなし。
 * @boundary PRL-ST-001=Related 2 Blocks: API→既存回復→公開投影。
 */
test("修復保持再入場の三入口は別IDの成功を元要求へ転用しない", async () => {
  const api = fs.readFileSync(
    new URL("../../src/api.ts", import.meta.url),
    "utf8",
  );
  const environment = fs.readFileSync(
    new URL("../../src/lifecycle/environment.ts", import.meta.url),
    "utf8",
  );
  const expected = `docker-repair.${"a".repeat(64)}.${"b".repeat(64)}`;
  const other = `docker-repair.${"c".repeat(64)}.${"d".repeat(64)}`;
  const projector = sourceDeclaration(
    environment,
    "projectDockerRepairObservation",
  );
  for (const [source, name] of [
    [api, "repairDockerRuntime"],
    [api, "retainRepair"],
    [environment, "resumeWorkRecovery"],
  ] as const) {
    const start = source.indexOf(`export async function ${name}(`),
      end = source.indexOf("\n}\n", start);
    assert.ok(start >= 0 && end > start);
    const body = stripTypeScriptTypes(
      source.slice(start, end + 3).replace("export ", ""),
    );
    let calls = 0;
    const context = {
      AbortController,
      executionRoot: () => {},
      executionSignal: (signal: AbortSignal) => signal,
      recoveryReference: (request: { recoveryId: string }) =>
        request.recoveryId,
      readExecutionCancellation: () => false,
      executeDockerRepair: async () => {
        calls++;
        return {
          status: "observed",
          reason: "docker_repair_recovered",
          recoveryId: other,
          finalCheckpointConfirmed: true,
          outcomeConfirmed: true,
          retentionConfirmed: true,
          retentionReviewAfter: "2026-11-01T00:00:00.000Z",
          completionConfirmed: true,
          operationCleanupConfirmed: true,
        };
      },
    };
    const operation = runInNewContext(`${projector}\n${body};${name}`, context);
    const result = await operation(
      name === "resumeWorkRecovery" ? expected : { recoveryId: expected },
      { rootCapability: {} },
      new AbortController().signal,
    );
    assert.equal(calls, 1);
    assert.equal(result.status, "blocked");
    assert.equal(result.recoveryId, expected);
    assert.equal(result.reason, "docker_repair_boundary_unavailable");
    for (const key of [
      "finalCheckpointConfirmed",
      "outcomeConfirmed",
      "retentionConfirmed",
      "completionConfirmed",
      "operationCleanupConfirmed",
    ])
      assert.equal(result[key], false);
    assert.equal(JSON.stringify(result).includes(other), false);
  }
});
