/**
 * 手動認証create実証の親統括とProducer通知・保存相関を検査する。
 * @packageDocumentation
 * @responsibility 親の入口・再起動・発見・削除前読戻し・回収・二回不存在・Root清掃の論理接続を反証する。
 * @trace PRL-IT-013
 * @trace ERB-IT-003
 * @trace ERB-IT-014
 * @level IT
 * @scope 現行の工程順と失敗停止、固定Dockerコマンド、標準bridge、実入口と清掃前の観測。
 * @boundary 代役試験は実Dockerや再起動を証明しない。Filesystem処置は自己生成試験Rootだけ。
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { readRepositoryRevision } from "@qual-lab/crdd-version-control";
import { createResourceBookFixture } from "../../../execution-model/tests/support/resource-operation.ts";
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";
import {
  ensureRepositoryExecutionDataAreaFromWorkingDirectory,
  requireReadyRepositoryExecutionDataArea,
} from "../../src/lifecycle/host.ts";
import {
  assertRecordedAuthReceipt,
  captureAuthCreateCleanupTree,
  projectAuthCreateDefaultBridge,
} from "../fixtures/docker-auth-create-closure-verifier.ts";
import {
  finishWorkAuthRoot,
  prepareWorkAuthAbsence,
  prepareWorkAuthFixtureRepository,
  restartWorkAuthCreate,
  routeWorkAuthDockerSpawn,
  runWorkAuthCreateSequence,
  verifyWorkAuthDockerCommand,
  verifyWorkAuthInventory,
} from "../fixtures/docker-work-auth-create-closure.ts";

/** 現行の手動親が使う工程を、到達した故障点で止める。 @trace PRL-IT-013 */
test("現行の認証回復は障害点より後の処置を呼ばず一度だけ進む", async () => {
  const order = ["produce", "stop", "restart", "recover", "cleanup"] as const;
  const target = { recoveryId: "original-auth-fixture" };
  for (const failure of [...order, null]) {
    const calls: string[] = [];
    const error = Error("fixture_work_auth_stage_fault");
    const verify = (stage: (typeof order)[number], current = target) => {
      assert.equal(current, target);
      calls.push(stage);
      if (stage === failure) throw error;
      return target;
    };
    const run = runWorkAuthCreateSequence({
      produce: async () => verify("produce"),
      stop: async (value) => verify("stop", value),
      restart: async (value) => verify("restart", value),
      recover: async (value) => {
        verify("recover", value);
      },
      cleanup: () => {
        verify("cleanup");
      },
    });
    if (failure) await assert.rejects(run, (reason) => reason === error);
    else await run;
    assert.deepEqual(
      calls,
      failure ? order.slice(0, order.indexOf(failure) + 1) : order,
    );
  }
});

/** 実手動親と同じ再起動結果判定で、どちらの失敗も元IDのまま停止する。 @trace PRL-IT-013 */
test("現行の認証回復は停止と起動の拒否を分け、元IDを保持して処置を止める", async () => {
  for (const mode of ["stop", "start"] as const) {
    const original = "original-work-auth-recovery";
    const calls: string[] = [];
    const stopFailure = mode === "stop" ? "stop_request_unconfirmed" : null;
    const startFailure = mode === "start" ? "launch_request_unconfirmed" : null;
    const primaryFailure = stopFailure ?? startFailure;
    const diagnostics: unknown[] = [];
    const run = runWorkAuthCreateSequence({
      produce: async () => original,
      stop: async (id) => id,
      restart: (id) =>
        restartWorkAuthCreate(
          id,
          async (request) => {
            assert.deepEqual(request, { recoveryId: original });
            calls.push("restart");
            return {
              status: "blocked",
              recoveryId: request.recoveryId,
              reason: primaryFailure ?? "docker_restart_unconfirmed",
              primaryFailure,
              stopFailure,
              startFailure,
              cleanupFailure: null,
              cleanupConfirmed: true,
              restartCompleted: false,
              taskRecoveryCompleted: false,
              recoveryRequired: true,
              raw: "not reported",
            };
          },
          (value) => diagnostics.push({ recoveryId: id, ...value }),
        ),
      recover: async () => {
        calls.push("recover");
      },
      cleanup: () => {
        calls.push("cleanup");
      },
    });
    await assert.rejects(run);
    assert.deepEqual(calls, ["restart"]);
    assert.deepEqual(diagnostics, [
      { recoveryId: original, stopFailure, startFailure },
    ]);
  }
});

/** 現行の親が組み込むDocker監視を、副作用なしで検査する。 @trace PRL-IT-013 */
test("現行の認証回復は固定Dockerの観測と受領済みの元IDだけを許す", () => {
  const id = "a".repeat(64);
  const endpoint = "npipe:////./pipe/dockerDesktopLinuxEngine";
  const prefix = ["--host", endpoint];
  const config = [...prefix, "--config", path.resolve("fixture-config")];
  const rm = [...config, "container", "rm", "--force", id];
  const target = { id, stage: "recover", absentAuth: false, priorRemovals: 0 };
  const key = "create_subscription_auth_probe";
  const saved = createResourceBookFixture(
    "crdd.coordinator.runtime=abcdabcdabcdabcd",
    "unknown",
    [key],
  );
  const [planned] = saved.snapshot.resources;
  assert.ok(planned);
  const receipt = {
    ...saved,
    snapshot: {
      resources: [
        { ...planned, identity: { ...planned.identity, dockerId: id } },
      ],
    },
    checkpoints: [
      {
        key,
        submission: "intent_saved",
        receiptSource: "docker_observation",
        observation: "present",
        absenceEvidenceSha256: null,
      },
    ],
  } as const;
  let actualCalls = 0;
  let receiptChecks = 0;
  const run = (argv: string[], selection = target, accepted = true) => {
    const result = verifyWorkAuthDockerCommand(argv, selection, () => {
      receiptChecks++;
      assertRecordedAuthReceipt(
        { resources: accepted ? receipt : saved },
        id,
        "unknown",
      );
    });
    actualCalls++;
    return result;
  };
  assert.equal(
    run([...prefix, "version", "--format", "{{json .Server}}"]),
    "observe",
  );
  assert.equal(
    run([...prefix, "container", "ls", "--quiet", "--no-trunc"]),
    "observe",
  );
  assert.equal(run([...config, "container", "inspect", id]), "observe");
  assert.equal(receiptChecks, 0);
  const before = actualCalls;
  for (const refused of [
    () => run([...config.slice(0, -1), "not-a-path", "version"]),
    () => run([...prefix, "container", "inspect", id]),
    () => run(["--host", "other-engine", ...rm.slice(2)]),
    () => run([...rm.slice(0, -1), "b".repeat(64)]),
    () => run(rm, { ...target, priorRemovals: 1 }),
    () => run(rm, { ...target, stage: "restart" }),
    () => run(rm, { ...target, absentAuth: true }),
  ])
    assert.throws(refused);
  assert.equal(receiptChecks, 0);
  assert.throws(() => run(rm, target, false));
  assert.equal(actualCalls, before);
  assert.equal(receiptChecks, 1);
  assert.equal(run(rm), "recover");
  assert.equal(receiptChecks, 2);
  assert.equal(
    run(rm, { ...target, stage: "prepare_absence", absentAuth: true }),
    "prepare_absence",
  );
  assert.equal(receiptChecks, 2);
  assert.equal(actualCalls, before + 2);

  const gitUnrelated = path.resolve("git.exe");
  const docker = path.resolve("docker.exe");
  const options = {
    shell: false,
    windowsHide: true,
    cwd: path.resolve("trial-root"),
  };
  const reply = { status: 7, signal: null };
  const routed = {
    executable: docker,
    verifyRoot: () => {},
    target: () => target,
    verifyReceipt: () =>
      assertRecordedAuthReceipt({ resources: receipt }, id, "unknown"),
    record: () => {},
  };
  for (const args of [
    [docker, rm, options],
    [gitUnrelated, ["rev-parse"], options],
  ] as const) {
    assert.equal(
      routeWorkAuthDockerSpawn(args, routed, (same) => {
        assert.equal(same, args);
        assert.equal(same[2], options);
        actualCalls++;
        return reply;
      }),
      reply,
    );
  }
  const after = actualCalls;
  for (const args of [
    [path.join(path.dirname(docker), "other", "docker.exe"), rm, options],
    [docker, [...rm.slice(0, -1), "b".repeat(64)], options],
  ] as const)
    assert.throws(() =>
      routeWorkAuthDockerSpawn(args, routed, () => {
        actualCalls++;
      }),
    );
  assert.equal(actualCalls, after);
});

/** 新しい親の比較条件を、旧VMから独立して検証する。 @trace PRL-IT-013 */
test("現行の認証回復は予定境界以外のbridge差と非対象の変化を拒否する", () => {
  const before = {
    bridge: { id: "old", configuration: { Name: "bridge" } },
    untouched: {
      containers: ["other"],
      networks: ["external"],
      volumes: ["volume"],
      images: ["image"],
    },
  };
  const changedId = { ...before, bridge: { ...before.bridge, id: "new" } };
  assert.doesNotThrow(() => verifyWorkAuthInventory(before, before));
  assert.throws(() => verifyWorkAuthInventory(before, changedId));
  assert.doesNotThrow(() => verifyWorkAuthInventory(before, changedId, true));
  assert.throws(() =>
    verifyWorkAuthInventory(
      before,
      {
        ...changedId,
        bridge: { ...changedId.bridge, configuration: { Name: "different" } },
      },
      true,
    ),
  );
  for (const key of ["containers", "networks", "volumes", "images"] as const)
    assert.throws(() =>
      verifyWorkAuthInventory(
        before,
        { ...changedId, untouched: { ...before.untouched, [key]: [] } },
        true,
      ),
    );
});

/** 準備削除での元版の変更と、Root清掃の観測不能を完了にしない。 @trace PRL-IT-013 */
test("現行の認証回復は準備削除で版が変わった場合と清掃不明を成功にしない", () => {
  const before = {
    docker: "original",
    host: "original",
    attempt: "dispatching",
  };
  for (const changed of [...Object.keys(before), null]) {
    let reads = 0;
    const calls: string[] = [];
    const prepare = () =>
      prepareWorkAuthAbsence({
        observe: () => {
          calls.push("observe");
          return changed && ++reads === 2
            ? { ...before, [changed]: "different" }
            : before;
        },
        remove: () => {
          calls.push("remove");
        },
        confirmAbsence: () => {
          calls.push("absent");
        },
      });
    if (changed) assert.throws(prepare);
    else prepare();
    assert.deepEqual(calls, ["observe", "remove", "absent", "observe"]);
  }
  for (const fault of ["capture", "remove", "absence", null] as const) {
    const calls: string[] = [];
    let captures = 0;
    const clean = () =>
      finishWorkAuthRoot({
        checkRoot: () => {
          calls.push("root");
        },
        capture: () => {
          calls.push("capture");
          return ++captures === 2 && fault === "capture"
            ? "changed"
            : "original";
        },
        remove: () => {
          calls.push("remove");
          if (fault === "remove") throw Error("unobserved");
        },
        confirmAbsent: () => {
          calls.push("absence");
          if (fault === "absence") throw Error("unobserved");
        },
      });
    if (fault) assert.throws(clean);
    else clean();
    assert.deepEqual(
      calls,
      fault === "capture"
        ? ["root", "capture", "capture"]
        : fault === "remove"
          ? ["root", "capture", "capture", "root", "remove"]
          : ["root", "capture", "capture", "root", "remove", "absence"],
    );
  }
});

/** 手動入口のGit準備は継承された書込み先や外部設定を使わない。 @trace PRL-IT-013 */
test("認証createのGit準備は新品の専用Rootだけを使う", (t) => {
  if (process.platform !== "win32")
    return t.skip("固定のGit for Windowsを使用");
  const trial = createRepositoryTestDirectory("auth-git-preparation-");
  const root = path.join(trial.path, "repository");
  const alien = path.join(trial.path, "not-the-repository");
  const prior = process.env.GIT_DIR;
  try {
    fs.mkdirSync(root);
    fs.mkdirSync(alien);
    process.env.GIT_DIR = alien;
    const repository = prepareWorkAuthFixtureRepository(root);
    assert.match(
      readRepositoryRevision(repository.capability)?.revisionIdentity ?? "",
      /^[a-f0-9]{40}$/u,
    );
    assert.deepEqual(fs.readdirSync(alien), []);
    assert.deepEqual(fs.readdirSync(root), [".git"]);
    assert.throws(() => prepareWorkAuthFixtureRepository(root));
  } finally {
    if (prior === undefined) delete process.env.GIT_DIR;
    else process.env.GIT_DIR = prior;
    trial.cleanup();
  }
});

/**
 * 標準bridgeの実ID・既知構成・未使用を共同確認する。
 * @responsibility 名前だけの例外や欠測・未知shapeを非対象資源の保全根拠にしない。
 * @trace PRL-IT-013
 * @trace ERB-IT-003
 * @precondition JSON相当の値だけを使い実Dockerへ接続しない。
 * @stimulus 正規構成、一覧との相関差、各固定条件・型・欠測・未知fieldを変える。
 * @observation 投影全fieldと拒否例外。
 * @oracle Id／Createdだけを除外し、その他の全fieldを比較材料へ保持する。
 * @cleanup N/A: 値だけを構築する。
 * @boundary 手動試験の純粋投影。実Networkの現在状態や所有権は証明しない。
 */
test("認証createの標準bridge投影は実ID相関と全構成を要求する", () => {
  const id = "3".repeat(64);
  const bridge: Record<string, unknown> = {
    Name: "bridge",
    Id: id,
    Created: "2026-10-17T00:00:00Z",
    Scope: "local",
    Driver: "bridge",
    EnableIPv4: true,
    EnableIPv6: false,
    IPAM: {
      Driver: "default",
      Options: null,
      Config: [{ Subnet: "172.17.0.0/16", Gateway: "172.17.0.1" }],
    },
    Internal: false,
    Attachable: false,
    Ingress: false,
    ConfigOnly: false,
    ConfigFrom: { Network: "" },
    Options: { "com.docker.network.bridge.default_bridge": "true" },
    Labels: {},
    Containers: {},
    Status: {},
  };
  const projected = projectAuthCreateDefaultBridge([{ id, value: bridge }]);
  assert.equal(projected.id, id);
  assert.deepEqual(
    Object.keys(projected.configuration).sort(),
    Object.keys(bridge)
      .filter((key) => key !== "Id" && key !== "Created")
      .sort(),
  );
  const recreated = {
    ...bridge,
    Id: "5".repeat(64),
    Created: "2026-10-17T01:00:00Z",
  };
  assert.deepEqual(
    projectAuthCreateDefaultBridge([{ id: recreated.Id, value: recreated }])
      .configuration,
    projected.configuration,
  );
  assert.throws(() => projectAuthCreateDefaultBridge([]));
  assert.throws(() =>
    projectAuthCreateDefaultBridge([
      { id, value: bridge },
      { id, value: bridge },
    ]),
  );
  assert.throws(() =>
    projectAuthCreateDefaultBridge([{ id: "6".repeat(64), value: bridge }]),
  );
  assert.throws(() =>
    projectAuthCreateDefaultBridge([
      { id, value: bridge },
      { id: "6".repeat(64), value: { ...bridge, Id: "6".repeat(64) } },
    ]),
  );
  for (const [key, value] of [
    ["Name", "custom"],
    ["Driver", "other"],
    ["Scope", "swarm"],
    ["Created", "invalid"],
    ["EnableIPv4", null],
    ["EnableIPv6", "false"],
    ["Internal", true],
    ["Attachable", true],
    ["Ingress", true],
    ["ConfigOnly", true],
    ["ConfigFrom", {}],
    ["Options", {}],
    ["Options", { "com.docker.network.bridge.default_bridge": "false" }],
    [
      "Options",
      { "com.docker.network.bridge.default_bridge": "true", invalid: 1 },
    ],
    ["Labels", { invalid: 1 }],
    ["Containers", { occupied: {} }],
    ["IPAM", { Driver: "default", Options: null, Config: [] }],
    ["Status", []],
    ["Unknown", true],
  ] as const) {
    const candidate = { ...structuredClone(bridge), [key]: value };
    assert.throws(
      () => projectAuthCreateDefaultBridge([{ id, value: candidate }]),
      key,
    );
  }
  for (const key of Object.keys(bridge)) {
    const candidate = structuredClone(bridge);
    delete candidate[key];
    assert.throws(
      () => projectAuthCreateDefaultBridge([{ id, value: candidate }]),
      key,
    );
  }
});

/** 承認形の経路と、親なしの子の拒否を実プロセスで確認する。 @trace PRL-IT-013 */
test("認証createの手動入口は承認形を現行親へ渡しIPCなしの子は拒否する", () => {
  const verifier = fileURLToPath(
    new URL(
      "../fixtures/docker-auth-create-closure-verifier.ts",
      import.meta.url,
    ),
  );
  const worker = fileURLToPath(
    new URL("../fixtures/docker-auth-create-worker.ts", import.meta.url),
  );
  const guard =
    "data:text/javascript," +
    encodeURIComponent(
      [
        "import fs from 'node:fs';",
        "import cp from 'node:child_process';",
        "import { registerHooks, syncBuiltinESMExports } from 'node:module';",
        "const refuse = () => { throw Error('fixture_auth_create_effect_forbidden'); };",
        "fs.mkdirSync = cp.spawn = cp.spawnSync = cp.execFileSync = refuse;",
        "syncBuiltinESMExports();",
        "const current = 'data:text/javascript,' + encodeURIComponent('export function executeApprovedWorkAuthCreateClosure(absent) { process.stdout.write(JSON.stringify({ current: true, absent })); }');",
        "registerHooks({ resolve(s, ctx, next) { return s === './docker-work-auth-create-closure.ts' ? { url: current, shortCircuit: true } : next(s, ctx); } });",
      ].join("\n"),
    );
  for (const [entry, ...argv] of [
    [verifier],
    [verifier, "--execute-approved", "--unknown"],
    [verifier, "--execute-approved"],
    [verifier, "--execute-approved", "--verify-absent-auth"],
    [worker, "auth_create_unknown"],
    [worker, "--approved-work-auth-create"],
  ] as const) {
    const result = spawnSync(
      process.execPath,
      ["--experimental-test-module-mocks", "--import", guard, entry, ...argv],
      {
        cwd: path.dirname(entry),
        encoding: "utf8",
        windowsHide: true,
        timeout: 10_000,
      },
    );
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.doesNotMatch(result.stderr, /fixture_auth_create_effect_forbidden/u);
    if (
      entry === verifier &&
      (argv.length === 1 || argv[1] === "--verify-absent-auth")
    ) {
      assert.equal(result.status, 0);
      assert.deepEqual(JSON.parse(result.stdout), {
        current: true,
        absent: argv[1] === "--verify-absent-auth",
      });
      assert.equal(result.stderr, "");
    } else {
      assert.equal(result.status, 1);
      assert.equal(result.stdout, "");
      if (entry === verifier) assert.match(result.stderr, /execute-approved/u);
      else if (argv[0] === "--approved-work-auth-create")
        assert.match(result.stderr, /work_auth_create_parent_ipc_required/u);
      else assert.match(result.stderr, /ERR_ASSERTION/u);
    }
  }
});

/**
 * 親の最終清掃観測は未知物・link・置換を拒否する。
 * @responsibility 自己生成Rootだけで清掃前の実Filesystem反証を確認する。
 * @trace PRL-IT-013
 * @trace ERB-IT-003
 * @precondition Repository-localの新品試験Rootと三つの既知Directoryを使用する。
 * @stimulus 未知top-level、junction、同本文別実体、本文変更、上限超過を独立に与える。
 * @observation 二走査manifestの一致／差と拒否。
 * @oracle 正常時だけ一致し、異常を同じ清掃前Oracleが拒否する。
 * @cleanup 作成したjunctionを先に解除し、自己生成Rootだけを削除・不存在確認する。
 * @boundary 実Filesystemだけ。原子的差替え防止・実Docker・全統括は未検証。
 */
test("Host Windows: 認証create親の清掃前manifestは未知物・junction・同本文別実体を拒否する", () => {
  const area = requireReadyRepositoryExecutionDataArea(
    ensureRepositoryExecutionDataAreaFromWorkingDirectory(
      import.meta.dirname,
      "tests",
    ),
    "auth_create_cleanup_test",
  );
  const root = fs.mkdtempSync(
    path.join(area.directory, "auth-create-cleanup-"),
  );
  const junction = path.join(root, "docker-config");
  let junctionCreated = false;
  try {
    for (const name of [".git", ".crdd", "docker-config"])
      fs.mkdirSync(path.join(root, name));
    const file = path.join(root, ".git", "HEAD");
    fs.writeFileSync(file, "fixture");
    const before = captureAuthCreateCleanupTree(root);
    assert.deepEqual(captureAuthCreateCleanupTree(root), before);
    const linked = path.join(root, ".git", "linked-file");
    fs.linkSync(file, linked);
    assert.throws(() => captureAuthCreateCleanupTree(root));
    fs.unlinkSync(linked);
    assert.deepEqual(captureAuthCreateCleanupTree(root), before);
    const unexpected = path.join(root, "unexpected");
    fs.writeFileSync(unexpected, "fixture");
    assert.throws(() => captureAuthCreateCleanupTree(root));
    fs.unlinkSync(unexpected);
    fs.writeFileSync(file, "changed");
    assert.throws(() =>
      assert.deepEqual(captureAuthCreateCleanupTree(root), before),
    );
    fs.writeFileSync(file, "fixture");
    assert.deepEqual(captureAuthCreateCleanupTree(root), before);
    const replaced = `${file}.old`;
    fs.renameSync(file, replaced);
    fs.writeFileSync(file, "fixture", { flag: "wx" });
    fs.unlinkSync(replaced);
    assert.throws(() =>
      assert.deepEqual(captureAuthCreateCleanupTree(root), before),
    );
    const huge = path.join(root, ".git", "oversized");
    fs.writeFileSync(huge, "");
    fs.truncateSync(huge, 17 * 1024 * 1024);
    assert.throws(() => captureAuthCreateCleanupTree(root));
    fs.unlinkSync(huge);
    fs.rmdirSync(junction);
    fs.symlinkSync(path.join(root, ".git"), junction, "junction");
    junctionCreated = true;
    assert.throws(() => captureAuthCreateCleanupTree(root));
    fs.unlinkSync(junction);
    junctionCreated = false;
    fs.mkdirSync(junction);
    assert.doesNotThrow(() => captureAuthCreateCleanupTree(root));
  } finally {
    if (junctionCreated) fs.unlinkSync(junction);
    assert.equal(path.dirname(root), area.directory);
    assert.equal(fs.realpathSync(root), root);
    fs.rmSync(root, { recursive: true, force: true });
    assert.throws(() => fs.lstatSync(root), { code: "ENOENT" });
  }
});
