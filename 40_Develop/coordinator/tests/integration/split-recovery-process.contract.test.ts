/**
 * 別プロセスの正式回復APIで、分割Docker・Task Host・Probeの回復の事後条件を検証する。
 *
 * @packageDocumentation
 * @responsibility 分割保存の回復照会・回復処理が元の試行・Host・排他・途中版だけを処置し、未確定を成功へ変えないことを、実保存とDocker代役で確認する。管理CLIの表示・終了値への写像はcrdd-serverの試験が所有する。
 * @trace ERB-IT-003
 * @trace ERB-IT-004
 * @trace PRL-IT-013
 * @level IT
 * @scope recovery、work-docker、task-host、probe、doctor-initialization
 * @boundary ERB-IT-004=Related 2 Blocks: 別プロセスのCoordinator正式回復API→実行モデルの保存・排他
 * @boundary PRL-IT-013=Related 2 Blocks: Coordinatorの回復→実行モデルの保存・排他
 * @boundary ERB-IT-003=Direct Boundary: Doctor初回準備の失敗分類と保全
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  readWorkDockerRecovery,
  readWorkHostRecovery,
  resumeWorkHostTerminalRecord,
  saveDockerOperationCheckpoint,
  saveDockerOperationNotIssued,
  observeWorkMaintenanceStorage,
} from "@qual-lab/crdd-execution-model";
import {
  classifyDoctorOperationInitializationFailure,
  diagnoseEnvironment,
  recoverExecution,
} from "../../src/index.ts";
import {
  createDoctorIsolationOperation,
  runDockerIsolationProbe,
} from "../../src/lifecycle/environment.ts";
import {
  getOwnedHostRecoveryId,
  recoverWorkDocker,
  recoveryStorageInput,
  registerWorkHostDockerIntent,
} from "../../src/lifecycle/host.ts";
import { readRecordedRecovery } from "../../src/lifecycle/query.ts";
import {
  interruptHostTerminalPublication,
  hostPublicationFaultPreload,
  preparePeerRecoveryFixture,
  prepareTaskHostRecoveryFixture,
  prepareUnissuedDockerRecoveryFixture,
  probeRecoveryRecordName,
  runRecoveryCommand,
  saveFixtureRestartRequest,
  saveFixtureRestartResult,
  setRecoveryCommandLauncher,
  workHostRecordLockPath,
  workRecoveryIsolationPreload,
} from "../support/docker-probe-recovery.ts";
import { createHostNamespaceFixture } from "../support/recovery-repository.ts";
import {
  requireTestIsolationSettings,
  testEnvironmentOf,
} from "../support/repository-environment.ts";
import {
  createResourceBookFixture,
  createResourceOperationFixture,
} from "../support/resource-operation.ts";

// 回復の別プロセスは管理CLIではなく、Coordinatorの正式回復APIを一回呼ぶ試験子で起動する。
setRecoveryCommandLauncher(
  fileURLToPath(
    new URL("../fixtures/recovery-api-process.ts", import.meta.url),
  ),
  (action, recoveryId) => [action, recoveryId],
);

/**
 * 初回準備で残ったロックと回復IDを区別し、Doctorの手動回復案内を確認する。
 * @trace ERB-IT-003
 * @boundary 実ファイルとCoordinatorの初回準備失敗の分類。Probe Hostや外部サービスは起動しない。表示はcrdd-serverの管理CLI試験が所有する。
 */
test("分割Probeの初回準備で回復記録を作れなくても手動回復を案内する", (t) => {
  const { input, parent, root } = createHostNamespaceFixture(t);
  const recovery = path.join(root, ".crdd", "recovery");
  const lock = path.join(root, ".crdd", "lock", "execution-model.state.lock");
  const remove = fs.rmSync;
  const open = fs.openSync;
  let originalGeneration: string | undefined;
  let failedWrites = 0;
  const releaseFault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      if (args[0] === lock) {
        originalGeneration = JSON.parse(
          fs.readFileSync(lock, "utf8"),
        ).generation;
        throw Error("fixture_initialization_lock_release_unconfirmed");
      }
      return remove(...args);
    },
  );
  const saveFault = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      const file = args[0];
      if (
        typeof file === "string" &&
        path.dirname(file) === recovery &&
        path.basename(file).startsWith("work-write.") &&
        args[1] === "wx"
      ) {
        failedWrites++;
        throw Error("fixture_initialization_recovery_not_written");
      }
      return open(...args);
    },
  );
  syncBuiltinESMExports();
  try {
    assert.throws(
      () => createDoctorIsolationOperation(testEnvironmentOf(input.root)),
      (error: unknown) => {
        assert.deepEqual(
          { ...classifyDoctorOperationInitializationFailure(error) },
          {
            reason: "doctor_operation_initialization_cleanup_unknown",
            manualRecoveryRequired: true,
            hostRecoveryId: null,
          },
        );
        return true;
      },
    );
  } finally {
    releaseFault.mock.restore();
    saveFault.mock.restore();
    syncBuiltinESMExports();
  }
  assert.ok(failedWrites > 0);
  assert.ok(originalGeneration);
  assert.equal(
    JSON.parse(fs.readFileSync(lock, "utf8")).generation,
    originalGeneration,
  );
  assert.deepEqual(fs.readdirSync(recovery), []);
  assert.equal(fs.existsSync(parent), false);
});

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

/** 資源の発行前・未発行の技術回復は、Hostを整理してもDocker資源処置を呼ばない。 @trace ERB-IT-004 */
test("Windows Only: 分割Docker未発行の回復は資源処置を発行しない", async (t) => {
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
test("Windows Only: 分割Docker未発行回復CLIは元のHostだけを片付けて同じ回復IDで再確認できる", async (t) => {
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
test("Windows Only: 分割Docker回復は履歴や保持設定を参照せず同じ技術記録で終端する", async (t) => {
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

/** 別プロセスのCLIは同じDocker途中版だけを確定して、その後に元Hostを回収する。 @trace ERB-IT-004 */
test("Windows Only: 分割Docker未発行回復CLIは途中版の確定前にHostを削除しない", async (t) => {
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
test("Windows Only: 分割Docker未発行回復CLIは清掃後の途中終端を同じ回復IDで確定する", async (t) => {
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
        { environment: testEnvironmentOf(root) },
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
  // 一時領域は使い捨てで、消えていれば消去済みとして扱う（従来の一時領域と同じ）。
  // 別の実体へ差し替えられた場合だけを、回収済みにしない対象として確かめる。
  fs.renameSync(owned.root, rootOnHold);
  try {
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

/** 回収の着手印は、同じHostを削除した証拠ではない（差し替えた実体は消さない）。 @trace ERB-IT-004 */
test("分割Task Hostの保存直後に実体が差し替わったら再送でも回収済みにしない", async (t) => {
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
        // 着手印の保存直後に、同じ所在を別の実体へ差し替える。
        rename(owned.root, parked);
        fs.mkdirSync(owned.root);
        moved = true;
      }
    },
  );
  const first = await (async () => {
    try {
      return await recoverExecution(
        { recoveryId: ref },
        { environment: testEnvironmentOf(root) },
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
  assert.equal(fs.existsSync(owned.root), true);
  assert.deepEqual(fs.readFileSync(record), before);
  fs.rmdirSync(owned.root);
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
  // 照会は完了しない。終了値への写像は管理CLIの試験が確かめる。
  assert.notEqual(
    run(ref, process.env, "inspect", noWrites).result.status,
    "completed",
  );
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
      { environment: testEnvironmentOf(f.root) },
      new AbortController().signal,
    );
    assert.equal(blocked.status, "blocked");
    assert.equal(blocked.recoveryId, ref);
    assert.ok(
      "discloseReadRetention" in blocked &&
        typeof blocked.discloseReadRetention === "function",
    );
    const evidence = blocked.discloseReadRetention?.(testEnvironmentOf(f.root));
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
          { environment: testEnvironmentOf(f.root) },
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
    (await diagnoseEnvironment({}, { environment: testEnvironmentOf(root) }))
      .dockerTaskRecovery.status,
    "available",
  );
  assert.equal(fs.existsSync(area), false);
  const id = "a".repeat(64);
  const planned = createResourceBookFixture(
    "crdd.executor.runtime=0123456789abcdef",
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
    const owned = createDoctorIsolationOperation(testEnvironmentOf(root));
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
      (_request) => ({
        kind: "isolation_probe",
        cancel: async () => assert.fail("Probeは取り消していない"),
        start({ callbacks }) {
          const evidence = {
            ...planned.cleanup,
            unreceiptedAbsence: "retain" as const,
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
      requireTestIsolationSettings(),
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
        // 回復APIの子は結果を返して正常終了する。終了値への写像は管理CLIの試験が確かめる。
        assert.equal(missed.code, 0);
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
      { environment: testEnvironmentOf(root) },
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
    (await diagnoseEnvironment({}, { environment: testEnvironmentOf(root) }))
      .dockerTaskRecovery.status,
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

/**
 * Doctor初回準備の失敗分類は元Errorだけに回復参照を結び付ける。
 * @responsibility 投影された元エラーだけが分類され、コピー・記述子の複製・Proxyからは回復参照を公開しないことを確認する。
 * @trace PRL-IT-012
 * @precondition 新しいNode子で、作成失敗の分類だけを模擬した実宣言を読み込む。
 * @stimulus 元失敗を開示可・不可で投影し、そのコピーを分類する。
 * @observation 分類結果、原因の保持、Proxyの未評価。
 * @oracle 元Errorだけにexact回復参照を保持し、開示不可では参照を外し、コピーは分類しない。
 * @cleanup spawnSyncが同じ子の終了を待つ。外部資源は取得しない。
 * @boundary PRL-IT-012=Direct Boundary: Doctor初回準備の失敗分類。CLIの表示はcrdd-serverの管理CLI試験が所有する。
 */
test("Host Process: Doctor初回準備の失敗分類は元Errorだけに回復参照を結び付ける", () => {
  const host = new URL("../../src/lifecycle/host.ts", import.meta.url).href;
  const diagnostics = new URL(
    "../../src/lifecycle/environment.ts",
    import.meta.url,
  ).href;
  const parentCoverage = process.env.NODE_V8_COVERAGE;
  const result = spawnSync(
    process.execPath,
    [
      "--experimental-test-module-mocks",
      "--input-type=module",
      "-e",
      `
import assert from "node:assert/strict";
import { mock } from "node:test";
const original = new Error("private failure detail");
const recoveryId = "host-operation.OP-123456";
const actualHost = await import(${JSON.stringify(host)});
mock.module(${JSON.stringify(host)}, { namedExports: {
  ...actualHost,
  classifyOwnedOperationDirectoryCreationFailure: (error) => error === original
    ? { cleanupConfirmed: false, hostRecoveryId: recoveryId } : null,
} });
const { classifyDoctorOperationInitializationFailure, projectDoctorOperationCreationFailure } =
  await import(${JSON.stringify(diagnostics)});
let projected;
try { projectDoctorOperationCreationFailure(original, true); }
catch (error) { projected = error; }
assert.ok(projected instanceof Error);
assert.equal(Object.getPrototypeOf(projected), Error.prototype);
assert.equal(projected.cause, original);
assert.deepEqual({ ...classifyDoctorOperationInitializationFailure(projected) }, {
  reason: "doctor_operation_initialization_cleanup_unknown",
  manualRecoveryRequired: true, hostRecoveryId: recoveryId });
assert.equal(projected.message.includes(original.message), false);
let hidden;
try { projectDoctorOperationCreationFailure(original, false); }
catch (error) { hidden = error; }
assert.deepEqual({ ...classifyDoctorOperationInitializationFailure(hidden) }, {
  reason: "doctor_operation_initialization_cleanup_unknown",
  manualRecoveryRequired: true, hostRecoveryId: null });
let other;
const unrelated = new Error("unrelated");
try { projectDoctorOperationCreationFailure(unrelated, true); }
catch (error) { other = error; }
assert.equal(other, unrelated);
assert.equal(classifyDoctorOperationInitializationFailure(unrelated), null);
assert.equal(classifyDoctorOperationInitializationFailure(new Error(projected.message)), null);
const descriptors = Object.defineProperties(new Error(projected.message), Object.getOwnPropertyDescriptors(projected));
assert.equal(classifyDoctorOperationInitializationFailure(descriptors), null);
assert.equal(classifyDoctorOperationInitializationFailure(new Proxy(projected, {
  get: () => assert.fail("診断エラーのProxyを評価しない"),
  getOwnPropertyDescriptor: () => assert.fail("診断エラーのProxyの記述子を評価しない"),
})), null);
`,
    ],
    {
      encoding: "utf8",
      windowsHide: true,
      timeout: 15_000,
      // 模擬Moduleの評価を製品Sourceの計測には混ぜない。
      env: { ...process.env, NODE_V8_COVERAGE: "" },
    },
  );
  assert.equal(process.env.NODE_V8_COVERAGE, parentCoverage);
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, result.stderr);
});
