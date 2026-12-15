/**
 * 回復時の現在観測と資源処置Gateを検証する。
 *
 * @packageDocumentation
 * @responsibility 未発見・観測不能・別Identityと、診断／発見時の構成差を区別して反証する。
 * @trace ERB-IT-004
 * @trace PRL-IT-013
 * @level IT
 * @scope Runner結果→資源観測Gate。実Docker・回復記録の成立ではない。
 * @boundary Direct Boundary: 固定Runner結果→資源処置。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { cleanupDockerResource } from "../../src/cleanup/operations.ts";
import {
  type DockerRecoveryCommandResult,
  discoverSubmittedDockerResource,
  inspectObservedDockerResource,
  observeExpectedDockerResource,
  observeSubmittedDockerResourceAbsent,
} from "../../src/cleanup/resource.ts";
import type {
  ContainerResourceTarget,
  DockerResourceExpectation,
} from "../../src/cleanup/types.ts";

/**
 * 単一Containerの三軸確認と取消を、本番の同期入口から確認する。
 * @responsibility 観測不能を不存在にせず、取消後のCLI要求を止める。
 * @trace ERB-IT-004
 * @precondition Windowsの固定CLI照合と子プロセス発行だけを有限代役にする。
 * @stimulus 三軸不存在・一致・別Label・削除・発行前取消・inspect後取消。
 * @observation CLI引数と環境、処置結果、元実IDの確認順。
 * @oracle 不存在ならinspectなし、観測不能と取消では削除0。
 * @cleanup N/A: Filesystem資源を作成しない。
 * @boundary 本番の資源入口から固定CLIの有限応答まで。実Dockerを起動しない。
 */
test("Windows Only: Containerの三軸不存在と取消後のCLI未発行を区別する", {
  skip: process.platform !== "win32",
}, async (t) => {
  const controller = new AbortController();
  const id = "a".repeat(64);
  const target: ContainerResourceTarget = {
    kind: "container",
    configuration: { id, name: "crdd-test", ownershipLabel: "crdd.test=case" },
  };
  const settings = {
    windowsDirectory: "C:\\Windows",
    userHomeDirectory: "C:\\Users\\test",
  };
  const cli = "C:\\fixture\\docker.exe";
  const snapshot = Object.freeze({ executablePath: cli });
  const engine = [
    "--host",
    "npipe:////./pipe/dockerDesktopLinuxEngine",
    "--config",
    "C:\\fixture\\crdd-no-docker-config",
  ];
  const absence = [`id=${id}`, "name=^/crdd-test$", "label=crdd.test=case"].map(
    (filter) => [
      ...engine,
      "container",
      "ls",
      "--all",
      "--quiet",
      "--no-trunc",
      "--filter",
      filter,
    ],
  );
  const inspect = [...engine, "container", "inspect", id];
  const remove = [...engine, "container", "rm", "--force", id];
  const events: unknown[][] = [];
  function assertRequests(...requests: string[][]): void {
    const observed = events.splice(0);
    assert.equal(observed.length, requests.length * 2);
    for (const [index, argv] of requests.entries()) {
      const verification = observed[index * 2];
      assert.equal(verification?.[0], "verify");
      assert.equal(verification?.[1], snapshot);
      assert.deepEqual(observed[index * 2 + 1], [
        "spawn",
        cli,
        argv,
        "C:\\Windows\\System32",
        false,
        undefined,
        "",
      ]);
    }
  }
  let observeCount = 0;
  let present = false;
  let foreignLabel = false;
  let cancelAfterInspect = false;
  let rejectSnapshot = false;
  t.mock.module(import.meta.resolve("../../src/docker-cli/trust.ts"), {
    namedExports: {
      observeTrustedDockerCli: () => {
        observeCount++;
        return snapshot;
      },
      verifyTrustedDockerCliSnapshot: (value: unknown) => {
        events.push(["verify", value]);
        if (rejectSnapshot) throw Error("fixture_cli_changed");
        return cli;
      },
    },
  });
  t.mock.module("node:child_process", {
    namedExports: {
      spawnSync: (
        executable: string,
        argv: string[],
        options: { cwd: string; shell: boolean; env: Record<string, string> },
      ) => {
        events.push([
          "spawn",
          executable,
          argv,
          options.cwd,
          options.shell,
          options.env.DOCKER_CONFIG,
          options.env.HOME,
        ]);
        switch (argv[5]) {
          case "ls":
            return commandResult(present ? `${id}\n` : "");
          case "inspect":
            if (cancelAfterInspect) controller.abort();
            return commandResult(
              JSON.stringify([
                {
                  Id: id,
                  Name: "/crdd-test",
                  Config: {
                    Labels: { "crdd.test": foreignLabel ? "other" : "case" },
                  },
                  State: { Running: true },
                },
              ]),
            );
          case "rm":
            present = false;
            return commandResult();
          default:
            throw Error("unexpected_docker_recovery_command");
        }
      },
    },
  });
  const api = await import("../../src/cleanup/container.ts");

  assert.deepEqual(api.inspectContainerResources(target, settings), {
    observation: "absent",
    runningConfirmed: false,
    snapshot: null,
  });
  assertRequests(...absence);
  present = true;
  const observed = api.inspectContainerResources(target, settings);
  assert.equal(observed.observation, "present");
  assert.equal(observed.runningConfirmed, true);
  assert.ok(observed.snapshot);
  assertRequests(...absence, inspect);
  foreignLabel = true;
  assert.deepEqual(api.inspectContainerResources(target, settings), {
    observation: "unknown",
    runningConfirmed: false,
    snapshot: null,
  });
  assertRequests(...absence, inspect);
  assert.equal(
    api.cleanupContainerResources(target, settings).confirmed,
    false,
  );
  assertRequests(inspect);
  foreignLabel = false;
  assert.equal(api.cleanupContainerResources(target, settings).confirmed, true);
  assertRequests(inspect, remove, ...absence);
  present = true;
  cancelAfterInspect = true;
  const cancelled = { ...target, signal: controller.signal };
  assert.deepEqual(api.cleanupContainerResources(cancelled, settings), {
    confirmed: false,
    reason: "docker_resource_cleanup_cancelled",
  });
  assertRequests(inspect);
  const lastObservation = observeCount;
  assert.throws(() => api.inspectContainerResources(cancelled, settings), {
    name: "AbortError",
  });
  assert.throws(() => api.cleanupContainerResources(cancelled, settings), {
    name: "AbortError",
  });
  assert.equal(observeCount, lastObservation);
  assertRequests();

  rejectSnapshot = true;
  assert.throws(() => api.inspectContainerResources(target, settings), {
    message: "docker_cli_untrusted",
  });
  assert.equal(events.length, 1);
  assert.equal(events[0]?.[0], "verify");
  assert.equal(events[0]?.[1], snapshot);
});

/** @trace ERB-IT-004 回収済みinspectは大きさでなく終了とJSONの形を検査する。 */
test("回収済みの大きいinspect応答も単一のJSON実体なら解析できる", () => {
  const id = "a".repeat(64);
  const inspected = { Id: id, note: "x".repeat(1_048_577) };
  const stdout = JSON.stringify([inspected]);
  assert.deepEqual(
    inspectObservedDockerResource(
      (argv) => {
        assert.deepEqual(argv, ["container", "inspect", id]);
        return commandResult(stdout);
      },
      "container",
      id,
    ),
    inspected,
  );
  assert.equal(
    inspectObservedDockerResource(
      () => ({ ...commandResult(stdout), stderr: "unconfirmed" }),
      "container",
      id,
    ),
    null,
  );
  assert.equal(
    inspectObservedDockerResource(
      () => commandResult(JSON.stringify([inspected, inspected])),
      "container",
      id,
    ),
    null,
  );
});

/**
 * 不正用途・Identityは観測や削除の前に拒否する。
 *
 * @responsibility 未検査のfilterと非作成用途をDockerへ送らない。
 * @trace ERB-IT-004
 * @precondition Runnerの発行数を観測する。
 * @stimulus 未知・start・connect用途と不正Identityを要求する。
 * @observation false／nullとRunner要求0を確認する。
 * @oracle 全ての不正入力で観測・rm要求が発行されない。
 * @cleanup N/A: 模擬Runnerだけを使う。
 * @boundary 不正技術期待値→Effect前Gate。
 */
test("旧用途fieldと不正IdentityはDocker要求前に拒否する", () => {
  const base = networkExpectation();
  let calls = 0;
  /**
   * 不正な資源回収入力で発行された要求数を数える。
   * @responsibility 不正な資源回収入力で発行された要求数を数える。
   * @trace ERB-IT-004
   * @precondition 目的・名前・label・ID・digestの反例。
   * @stimulus 呼ばれた場合だけcallsを増やし固定結果を返す。
   * @observation runの到達回数。
   * @oracle 入力拒否時はcallsが0のままである。
   * @cleanup N/A: 実回収処理はない。
   * @boundary 回収Executorの有限代役。Docker操作0。
   */
  const run = () => {
    calls += 1;
    return commandResult();
  };
  for (const invalid of [
    { purpose: "unknown" },
    { purpose: "toString" },
    { purpose: "start_proxy" },
    { purpose: "connect_proxy_egress" },
    { expectedName: "foreign.*" },
    { ownershipLabel: "other=value" },
    { dockerId: "short" },
    { expectedImage: "unfixed" },
    { purpose: "create_provider" },
  ]) {
    const expectation = { ...base, ...invalid } as DockerResourceExpectation;
    assert.equal(observeExpectedDockerResource(run, expectation), false);
  }
  assert.equal(
    observeSubmittedDockerResourceAbsent(
      run,
      "network",
      "foreign.*",
      base.ownershipLabel,
    ),
    false,
  );
  for (const invalid of [
    { kind: "directory" },
    { expectedName: "foreign.*" },
    { ownershipLabel: "other=value" },
  ]) {
    assert.equal(
      discoverSubmittedDockerResource(run, {
        kind: base.kind,
        expectedName: base.expectedName,
        ownershipLabel: base.ownershipLabel,
        ...invalid,
      } as never),
      null,
    );
  }
  assert.equal(calls, 0);
});

/**
 * 五用途の既存Network構成を維持する。
 *
 * @responsibility authのnoneとproxyの接続前後を未知構成と区別する。
 * @trace ERB-IT-004
 * @precondition 予定資源の明示不存在を模擬する。
 * @stimulus 用途別の正常構成と未知・重複・過長Networkを要求する。
 * @observation 正常では二要求、不正では要求0を確認する。
 * @oracle 既存の五作成用途を拒否せず未知構成を回収へ通さない。
 * @cleanup N/A: 模擬Runnerだけを使用する。
 * @boundary 技術期待値→観測前Gate。
 */
test("明示した資源構成と不正Networkを観測前に区別する", () => {
  const base = networkExpectation();
  const internal = `crdd-internal-${"3".repeat(16)}`;
  const egress = `crdd-egress-${"4".repeat(16)}`;
  const configurations: DockerResourceExpectation[] = [
    base,
    {
      ...base,
      expectedName: `crdd-egress-${"1".repeat(16)}`,
      shouldBeInternal: false,
      key: "create_egress_network",
      expectedUser: null,
      tmpfsBytes: null,
      expectedMounts: [],
    },
    ...(
      [
        "create_subscription_auth_probe",
        "create_provider",
        "create_proxy",
      ] as const
    ).map((purpose) => ({
      ...base,
      kind: "container" as const,
      expectedName: `crdd-${purpose === "create_subscription_auth_probe" ? "auth" : purpose === "create_provider" ? "codex" : "proxy"}-${"1".repeat(16)}`,
      expectedImage: `sha256:${"b".repeat(64)}`,
      shouldBeInternal: null,
      expectedNetworks:
        purpose === "create_subscription_auth_probe" ? ["none"] : [internal],
      key: purpose,
      expectedUser:
        String(purpose) === "create_internal_network" ||
        String(purpose) === "create_egress_network"
          ? null
          : ("65534:65534" as const),
      tmpfsBytes:
        String(purpose) === "create_proxy" ? (16777216 as const) : null,
      expectedMounts:
        String(purpose) === "create_subscription_auth_probe"
          ? [{ destination: "/provider-home", readWrite: false, source: null }]
          : String(purpose) === "create_provider"
            ? [
                {
                  destination: "/provider-home",
                  readWrite: true,
                  source: null,
                },
                { destination: "/tmp", readWrite: true, source: null },
                ...[],
              ]
            : [],
    })),
  ];
  configurations.push({
    ...(configurations[4] as DockerResourceExpectation),
    expectedNetworks: [egress, internal],
  });
  for (const expectation of configurations) {
    let calls = 0;
    assert.equal(
      observeExpectedDockerResource(() => {
        calls += 1;
        return commandResult();
      }, expectation),
      true,
    );
    assert.equal(calls, 2);
    for (const expectedNetworks of [
      ["unknown"],
      [internal, internal],
      [internal, egress, internal],
    ]) {
      calls = 0;
      assert.equal(
        observeExpectedDockerResource(
          () => {
            calls += 1;
            return commandResult();
          },
          { ...expectation, expectedNetworks },
        ),
        false,
      );
      assert.equal(calls, 0);
    }
  }
  let calls = 0;
  assert.equal(
    observeSubmittedDockerResourceAbsent(
      () => {
        calls += 1;
        return commandResult();
      },
      "network",
      "foreign.*",
      base.ownershipLabel,
    ),
    false,
  );
  assert.equal(calls, 0);
});

/**
 * 固定Networkの技術期待値を構築する。
 *
 * @responsibility Rootや回復Authorityを含まない一資源の期待値を作る。
 * @trace ERB-IT-004
 * @precondition 模擬Runnerの境界だけを検証する。
 * @stimulus 実ID形式、名前、Labelと固定Network条件を生成する。
 * @observation 技術期待値を返す。
 * @oracle 回復結果の採用・削除前の不一致を検出できる。
 * @cleanup N/A: 実Network・Filesystemを取得しない。
 * @boundary 模擬期待値→資源処置Gate。
 */
function networkExpectation(): DockerResourceExpectation {
  return {
    kind: "network",
    dockerId: "a".repeat(64),
    expectedName: `crdd-internal-${"1".repeat(16)}`,
    ownershipLabel: `crdd.executor.runtime=${"2".repeat(16)}`,
    expectedImage: null,
    shouldBeInternal: true,
    expectedNetworks: [],
    initRequired: false,
    key: "create_internal_network",
    expectedUser: null,
    tmpfsBytes: null,
    expectedMounts: [],
  };
}

/**
 * 模擬Runnerの正常終了を固定値で作る。
 *
 * @responsibility stdout以外の終了fieldを明示して観測不能と区別する。
 * @trace ERB-IT-004
 * @precondition 呼出し側が固定stdoutを選ぶ。
 * @stimulus 正常結果を組み立てる。
 * @observation status・signal・errorとstdoutを返す。
 * @oracle 空stdoutだけでは正常終了を推定しない。
 * @cleanup N/A: 値生成だけ。
 * @boundary 模擬Runner結果。
 */
function commandResult(stdout = ""): DockerRecoveryCommandResult {
  return { status: 0, signal: null, stdout, stderr: "", error: null };
}

/**
 * 未発見と観測不能の作成結果をunknownのまま保持する。
 *
 * @responsibility 名前の空集合を過去作成の未発行・回復成功へ読み替えない。
 * @trace ERB-IT-004
 * @precondition 二つのlist結果を空または失敗にする。
 * @stimulus 未解決作成の現在資源発見を要求する。
 * @observation nullと削除要求0を確認する。
 * @oracle 空・失敗の双方で実IDを捏造せず、rmを発行しない。
 * @cleanup N/A: 模擬Runnerだけを使用する。
 * @boundary Runnerの空・失敗結果→実ID発見Gate。
 */
test("未発見・観測不能は作成成功や削除へ補完しない", () => {
  const expectation = networkExpectation();
  for (const result of [
    commandResult(),
    { ...commandResult(), status: null, error: new Error("fixed") },
  ]) {
    const calls: readonly string[][] = [];
    const mutable = calls as string[][];
    assert.equal(
      discoverSubmittedDockerResource((argv) => {
        mutable.push([...argv]);
        return result;
      }, expectation),
      null,
    );
    assert.ok(mutable.every((argv) => !argv.includes("rm")));
  }
});

/**
 * 名前とLabelの差を単一資源の採用へ丸めない。
 *
 * @responsibility 二経路の実ID一致を採用前に要求する。
 * @trace ERB-IT-004
 * @precondition 名だけと名／Labelのlistが別IDを返す。
 * @stimulus 同じ予定資源の発見を要求する。
 * @observation nullと二listだけの発行を確認する。
 * @oracle inspect・削除へ進まない。
 * @cleanup N/A: 実資源を作成しない。
 * @boundary 不一致Runner値→採用Gate。
 */
test("名とLabelのID差ではinspect・削除へ進まない", () => {
  let calls = 0;
  const result = discoverSubmittedDockerResource(
    () => commandResult((calls++ === 0 ? "a" : "b").repeat(64)),
    networkExpectation(),
  );
  assert.equal(result, null);
  assert.equal(calls, 2);
});

/**
 * 構成確認済みIDの発見を削除・完了と分離する。
 *
 * @responsibility 未解決作成の発見は観測だけに限定する。
 * @trace ERB-IT-004
 * @precondition 両listとinspectが同じ固定Networkを返す。
 * @stimulus 資源発見を要求する。
 * @observation 実ID、構成確認とrmなしを読む。
 * @oracle 同じIDだけを返し、削除と全回復完了を発行しない。
 * @cleanup N/A: 模擬Runnerだけを使う。
 * @boundary list／inspect→限定実ID発見。
 */
test("構成確認済みIDを発見しても削除は発行しない", () => {
  const expectation = networkExpectation();
  const calls: string[][] = [];
  const result = discoverSubmittedDockerResource((argv) => {
    calls.push([...argv]);
    return commandResult(
      argv.includes("inspect")
        ? JSON.stringify([
            {
              Id: expectation.dockerId,
              Name: expectation.expectedName,
              Labels: { "crdd.executor.runtime": "2".repeat(16) },
              Driver: "bridge",
              Scope: "local",
              Internal: true,
            },
          ])
        : expectation.dockerId,
    );
  }, expectation);
  assert.equal(result, expectation.dockerId);
  assert.ok(calls.some((argv) => argv.includes("inspect")));
  assert.ok(calls.every((argv) => !argv.includes("rm")));
});

/**
 * 不存在判定を正常観測と厳密に結合する。
 *
 * @responsibility 空stdoutでも失敗を不存在へ変換しない。
 * @trace ERB-IT-004
 * @precondition list正常空と、同じ空stdoutの失敗を区別する。
 * @stimulus 予定名／Label不存在と実ID回復を要求する。
 * @observation true／falseと削除発行0を読む。
 * @oracle 正常空だけを受理し、Signal・error・stderrで停止する。
 * @cleanup N/A: 実資源を取得しない。
 * @boundary 終了fieldと空stdout→不存在Gate。
 */
test("空stdoutでも失敗・Signal・stderrを不存在にしない", () => {
  const expectation = networkExpectation();
  assert.equal(
    observeSubmittedDockerResourceAbsent(
      () => commandResult(),
      expectation.kind,
      expectation.expectedName,
      expectation.ownershipLabel,
    ),
    true,
  );
  for (const result of [
    { ...commandResult(), status: 1 },
    { ...commandResult(), signal: "SIGTERM" },
    { ...commandResult(), stderr: "fixed" },
    { ...commandResult(), error: new Error("fixed") },
  ]) {
    assert.equal(
      observeSubmittedDockerResourceAbsent(
        () => result,
        expectation.kind,
        expectation.expectedName,
        expectation.ownershipLabel,
      ),
      false,
    );
    assert.equal(
      observeExpectedDockerResource(() => result, expectation),
      false,
    );
  }
});

/**
 * dockerResultのTest準備責務を実行する。
 *
 * @responsibility dockerResultがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace PRL-IT-013
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus dockerResultを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-013=Direct Boundary: docker-isolation Test Source→資源観測・回収
 */
function dockerResult(stdout = "") {
  return Object.freeze({
    status: 0,
    signal: null,
    stdout,
    stderr: "",
    error: null,
  });
}

/**
 * exactContainerRunnerのTest準備責務を実行する。
 *
 * @responsibility exactContainerRunnerがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace PRL-IT-013
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus exactContainerRunnerを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-013=Direct Boundary: docker-isolation Test Source→資源観測・回収
 */
function exactContainerRunner(overrides: Record<string, unknown> = {}) {
  let exists = true;
  let removeCount = 0;
  const dockerId = "a".repeat(64);
  const inspected = Object.freeze({
    Id: dockerId,
    Name: "/crdd-codex-0123456789abcdef",
    Config: Object.freeze({
      User: "65534:65534",
      Image: `sha256:${"b".repeat(64)}`,
      Labels: Object.freeze({ "crdd.executor.runtime": "0123456789abcdef" }),
    }),
    HostConfig: Object.freeze({
      Init: null,
      ReadonlyRootfs: true,
      Privileged: false,
      CapDrop: Object.freeze(["ALL"]),
      CapAdd: Object.freeze([]),
      SecurityOpt: Object.freeze(["no-new-privileges:true"]),
      PidsLimit: 0,
    }),
    NetworkSettings: Object.freeze({
      Networks: Object.freeze({
        "crdd-internal-0123456789abcdef": Object.freeze({}),
      }),
    }),
    Mounts: Object.freeze([
      Object.freeze({
        Type: "bind",
        Destination: "/provider-home",
        RW: true,
        Propagation: "rprivate",
      }),
      Object.freeze({
        Type: "bind",
        Destination: "/tmp",
        RW: true,
        Propagation: "rprivate",
      }),
      Object.freeze({
        Type: "bind",
        Destination: "/work",
        RW: true,
        Propagation: "rprivate",
      }),
    ]),
    ...overrides,
  });
  return Object.freeze({
    dockerId,
    removeCount: () => removeCount,
    runDockerCommand(argv: readonly string[]) {
      if (argv[1] === "inspect")
        return dockerResult(JSON.stringify([inspected]));
      if (argv[1] === "rm") {
        exists = false;
        removeCount += 1;
        return dockerResult();
      }
      if (argv.includes(`id=${dockerId}`))
        return dockerResult(exists ? `${dockerId}\n` : "");
      if (
        argv.some(
          (value) => value.startsWith("name=") || value.startsWith("label="),
        )
      )
        return dockerResult(exists ? `${dockerId}\n` : "");
      return Object.freeze({
        status: 1,
        signal: null,
        stdout: "",
        stderr: "unexpected",
        error: null,
      });
    },
  });
}

/**
 * exactProxyRunnerのTest準備責務を実行する。
 *
 * @responsibility exactProxyRunnerがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace PRL-IT-013
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus exactProxyRunnerを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-013=Direct Boundary: docker-isolation Test Source→資源観測・回収
 */
function exactProxyRunner(networkNames: readonly string[]) {
  return exactContainerRunner({
    Name: "/crdd-proxy-0123456789abcdef",
    Config: Object.freeze({
      User: "65534:65534",
      Image: `sha256:${"b".repeat(64)}`,
      Labels: Object.freeze({
        "crdd.executor.runtime": "0123456789abcdef",
      }),
    }),
    HostConfig: Object.freeze({
      Init: null,
      ReadonlyRootfs: true,
      Privileged: false,
      CapDrop: Object.freeze(["ALL"]),
      CapAdd: Object.freeze([]),
      SecurityOpt: Object.freeze(["no-new-privileges:true"]),
      PidsLimit: 0,
      Tmpfs: Object.freeze({
        "/tmp": "rw,noexec,nosuid,size=16777216",
      }),
    }),
    NetworkSettings: Object.freeze({
      Networks: Object.freeze(
        Object.fromEntries(
          networkNames.map((networkName) => [networkName, Object.freeze({})]),
        ),
      ),
    }),
    Mounts: Object.freeze([]),
  });
}

/**
 * exactAuthRunnerのTest準備責務を実行する。
 *
 * @responsibility exactAuthRunnerがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace PRL-IT-013
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus exactAuthRunnerを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-013=Direct Boundary: docker-isolation Test Source→資源観測・回収
 */
function exactAuthRunner(networkNames: readonly string[] = ["none"]) {
  return exactContainerRunner({
    Name: "/crdd-auth-0123456789abcdef",
    Config: Object.freeze({
      User: "65534:65534",
      Image: `sha256:${"a".repeat(64)}`,
      Labels: Object.freeze({
        "crdd.executor.runtime": "0123456789abcdef",
      }),
    }),
    HostConfig: Object.freeze({
      Init: null,
      ReadonlyRootfs: true,
      Privileged: false,
      CapDrop: Object.freeze(["ALL"]),
      CapAdd: Object.freeze([]),
      SecurityOpt: Object.freeze(["no-new-privileges:true"]),
      PidsLimit: 0,
    }),
    NetworkSettings: Object.freeze({
      Networks: Object.freeze(
        Object.fromEntries(
          networkNames.map((networkName) => [networkName, Object.freeze({})]),
        ),
      ),
    }),
    Mounts: Object.freeze([
      Object.freeze({
        Type: "bind",
        Destination: "/provider-home",
        RW: false,
        Propagation: "rprivate",
      }),
    ]),
  });
}

/**
 * Docker資源回収は元Receiptのexact ID・元名・所有Labelだけを識別照合する。
 *
 * @responsibility 元対象の識別照合と削除後の不存在を検証する。
 * @trace PRL-IT-013
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 元Receiptの技術期待値を共通回収へ渡す。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-013=Direct Boundary: docker-isolation Test Source→資源観測・回収
 */
test("Docker資源回収はexact IDと元名・所有Labelを照合して削除する", async () => {
  const overPreviousLimit = " ".repeat(1_048_577);
  const fixture = exactContainerRunner({
    Metadata: { Padding: overPreviousLimit },
  });
  const run: typeof fixture.runDockerCommand = (argv) => {
    const reply = fixture.runDockerCommand(argv);
    return argv[1] === "ls" && reply.status === 0
      ? { ...reply, stdout: reply.stdout + overPreviousLimit }
      : reply;
  };
  assert.equal(
    await cleanupDockerResource(run, {
      kind: "container",
      dockerId: fixture.dockerId,
      expectedName: "crdd-codex-0123456789abcdef",
      ownershipLabel: "crdd.executor.runtime=0123456789abcdef",
      expectedImage: `sha256:${"b".repeat(64)}`,
      shouldBeInternal: null,
      expectedNetworks: Object.freeze(["crdd-internal-0123456789abcdef"]),
      initRequired: false,
      key: "create_provider",
      expectedUser: "65534:65534" as const,
      tmpfsBytes: null,
      expectedMounts: [
        { destination: "/provider-home", readWrite: true, source: null },
        { destination: "/tmp", readWrite: true, source: null },
        ...[{ destination: "/work", readWrite: !false, source: null }],
      ],
    }),
    true,
  );
  assert.equal(fixture.removeCount(), 1);
});

/**
 * Docker資源回収はreplacement構成を削除せずEvidenceを保持するを検証する。
 *
 * @responsibility Docker資源回収はreplacement構成を削除せずEvidenceを保持するの合否判定を所有する。
 * @trace PRL-IT-013
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Docker資源回収はreplacement構成を削除せずEvidenceを保持するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-013=Direct Boundary: docker-isolation Test Source→資源観測・回収
 */
test("Docker資源回収はreplacement構成を削除せずEvidenceを保持する", async () => {
  const fixture = exactContainerRunner({ Name: "/replacement" });
  assert.equal(
    await cleanupDockerResource(fixture.runDockerCommand, {
      kind: "container",
      dockerId: fixture.dockerId,
      expectedName: "crdd-codex-0123456789abcdef",
      ownershipLabel: "crdd.executor.runtime=0123456789abcdef",
      expectedImage: `sha256:${"b".repeat(64)}`,
      shouldBeInternal: null,
      expectedNetworks: Object.freeze(["crdd-internal-0123456789abcdef"]),
      initRequired: false,
      key: "create_provider",
      expectedUser: "65534:65534" as const,
      tmpfsBytes: null,
      expectedMounts: [
        { destination: "/provider-home", readWrite: true, source: null },
        { destination: "/tmp", readWrite: true, source: null },
        ...[{ destination: "/work", readWrite: !false, source: null }],
      ],
    }),
    false,
  );
  assert.equal(fixture.removeCount(), 0);
});

/**
 * Initの構成診断と、元Receiptの回収Identityを別条件として検証する。
 *
 * @responsibility 診断ではInit差を拒否し、元Receiptの回収は同じ差で拒否しないことを確認する。
 * @trace PRL-IT-013
 * @precondition 固定inspect形の合成応答と通常／専用Imageを使用する。
 * @stimulus fresh Recoveryが同じexact IDを再検査する。
 * @observation 判定と削除発行件数を取得する。
 * @oracle 診断は従来のInit条件を維持し、元Receiptの回収はInit差で拒否しない。
 * @cleanup N/A: 合成Docker runnerは実資源を作らない。
 * @boundary PRL-IT-013=Related 2 Blocks: 技術期待値→exact構成検査
 */
test("exact RecoveryはInit差で拒否せず読取り専用診断は従来条件を維持する", async () => {
  const seed = JSON.parse(
    exactContainerRunner().runDockerCommand(["docker", "inspect"]).stdout,
  )[0];
  for (const isAdvice of [false, true]) {
    const image = isAdvice
      ? `sha256:${"c".repeat(64)}`
      : `sha256:${"b".repeat(64)}`;
    for (const init of [null, false, true, undefined, "false", 1]) {
      const isExpected = isAdvice
        ? init === true
        : init === undefined || init === null || init === false;
      const fixture = exactContainerRunner({
        Config: { ...seed.Config, Image: image },
        HostConfig: { ...seed.HostConfig, Init: init },
        Mounts: isAdvice
          ? seed.Mounts.filter(
              (mount: { Destination: string }) => mount.Destination !== "/work",
            )
          : seed.Mounts,
      });
      const expectation: DockerResourceExpectation = {
        kind: "container",
        dockerId: fixture.dockerId,
        expectedName: "crdd-codex-0123456789abcdef",
        ownershipLabel: "crdd.executor.runtime=0123456789abcdef",
        expectedImage: image,
        shouldBeInternal: null,
        expectedNetworks: Object.freeze(["crdd-internal-0123456789abcdef"]),
        initRequired: isAdvice,
        key: "create_provider",
        expectedUser: "65534:65534" as const,
        tmpfsBytes: null,
        expectedMounts: [
          { destination: "/provider-home", readWrite: true, source: null },
          { destination: "/tmp", readWrite: true, source: null },
          ...(!isAdvice
            ? [{ destination: "/work", readWrite: !false, source: null }]
            : []),
        ],
      };
      assert.equal(
        observeExpectedDockerResource(fixture.runDockerCommand, expectation),
        isExpected,
      );
      assert.equal(
        await cleanupDockerResource(fixture.runDockerCommand, expectation),
        true,
      );
      assert.equal(fixture.removeCount(), 1);
    }
  }
});

/**
 * Proxyと認証Probeの省略可能Initをexact Recoveryで照合する。
 *
 * @responsibility 実障害で残った二用途の構成解釈と拒否時の削除0を検証する。
 * @trace PRL-IT-013
 * @precondition 各用途の隔離条件を満たす合成inspect応答を使う。
 * @stimulus Init未記載／null／false／true／不正型を同じexact資源へ与える。
 * @observation 回収判定と削除回数を読む。
 * @oracle Init差で拒否せず、所有Labelの差は全て削除0へ閉じる。
 * @cleanup N/A: 合成Docker runnerであり実資源を作らない。
 * @boundary PRL-IT-013=Related 2 Blocks: 技術期待値→Docker inspect
 */
test("Proxyと認証Probeのexact RecoveryはInit差と所有Label差を区別する", async () => {
  for (const purpose of [
    "create_proxy",
    "create_subscription_auth_probe",
  ] as const) {
    const networks =
      purpose === "create_proxy"
        ? ["crdd-internal-0123456789abcdef", "crdd-egress-0123456789abcdef"]
        : ["none"];
    const seed = JSON.parse(
      (purpose === "create_proxy"
        ? exactProxyRunner(networks)
        : exactAuthRunner(networks)
      ).runDockerCommand(["container", "inspect"]).stdout,
    )[0];
    for (const init of [undefined, null, false, true, "false", 1]) {
      for (const hasWrongIdentity of [false, true]) {
        const configuration = structuredClone(seed);
        if (init === undefined) delete configuration.HostConfig.Init;
        else configuration.HostConfig.Init = init;
        if (hasWrongIdentity)
          configuration.Config.Labels["crdd.executor.runtime"] = "f".repeat(16);
        const fixture = exactContainerRunner(configuration);
        const isExpected = !hasWrongIdentity;
        assert.equal(
          await cleanupDockerResource(fixture.runDockerCommand, {
            kind: "container",
            dockerId: fixture.dockerId,
            expectedName: seed.Name.slice(1),
            ownershipLabel: "crdd.executor.runtime=0123456789abcdef",
            expectedImage: seed.Config.Image,
            shouldBeInternal: null,
            expectedNetworks: networks,
            initRequired: false,
            key: purpose,
            expectedUser:
              String(purpose) === "create_internal_network" ||
              String(purpose) === "create_egress_network"
                ? null
                : ("65534:65534" as const),
            tmpfsBytes:
              String(purpose) === "create_proxy" ? (16777216 as const) : null,
            expectedMounts:
              String(purpose) === "create_subscription_auth_probe"
                ? [
                    {
                      destination: "/provider-home",
                      readWrite: false,
                      source: null,
                    },
                  ]
                : String(purpose) === "create_provider"
                  ? [
                      {
                        destination: "/provider-home",
                        readWrite: true,
                        source: null,
                      },
                      { destination: "/tmp", readWrite: true, source: null },
                      ...[],
                    ]
                  : [],
          }),
          isExpected,
        );
        assert.equal(fixture.removeCount(), isExpected ? 1 : 0);
      }
    }
  }
});

/**
 * Docker資源回収はreceipt前crashの二軸不存在をsettlement証明にしないを検証する。
 *
 * @responsibility Docker資源回収はreceipt前crashの二軸不存在をsettlement証明にしないの合否判定を所有する。
 * @trace PRL-IT-013
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Docker資源回収はreceipt前crashの二軸不存在をsettlement証明にしないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-013=Direct Boundary: docker-isolation Test Source→資源観測・回収
 */
test("Docker資源回収はreceipt前crashの二軸不存在をsettlement証明にしない", () => {
  const observedCalls: string[][] = [];
  const result = discoverSubmittedDockerResource(
    (argv) => {
      observedCalls.push([...argv]);
      return dockerResult();
    },
    {
      kind: "container",
      expectedName: "crdd-auth-0123456789abcdef",
      ownershipLabel: "crdd.executor.runtime=0123456789abcdef",
    },
  );
  assert.equal(result, null);
  assert.equal(observedCalls.length, 2);
  assert.equal(
    observedCalls[0]?.includes("name=^/crdd-auth-0123456789abcdef$"),
    true,
  );
  assert.equal(
    observedCalls[1]?.includes("label=crdd.executor.runtime=0123456789abcdef"),
    true,
  );
});

/**
 * Docker資源回収はreceipt前crashの同一owned resourceを削除前にexact IDへ固定するを検証する。
 *
 * @responsibility Docker資源回収はreceipt前crashの同一owned resourceを削除前にexact IDへ固定するの合否判定を所有する。
 * @trace PRL-IT-013
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Docker資源回収はreceipt前crashの同一owned resourceを削除前にexact IDへ固定するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-013=Direct Boundary: docker-isolation Test Source→資源観測・回収
 */
test("Docker資源回収はreceipt前crashの同一owned resourceを削除前にexact IDへ固定する", () => {
  const fixture = exactContainerRunner();
  assert.equal(
    discoverSubmittedDockerResource(fixture.runDockerCommand, {
      kind: "container",
      expectedName: "crdd-codex-0123456789abcdef",
      ownershipLabel: "crdd.executor.runtime=0123456789abcdef",
    }),
    fixture.dockerId,
  );
  assert.equal(fixture.removeCount(), 0);
});

/**
 * 資源発見はNetwork構成差ではなく実ID・名前・所有Labelを照合するを検証する。
 *
 * @responsibility 資源発見はNetwork構成差ではなく実ID・名前・所有Labelを照合するの合否判定を所有する。
 * @trace PRL-IT-013
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 資源発見はNetwork構成差ではなく実ID・名前・所有Labelを照合するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-013=Direct Boundary: docker-isolation Test Source→資源観測・回収
 */
test("資源発見はNetwork構成差ではなく実ID・名前・所有Labelを照合する", () => {
  const accepted = exactAuthRunner();
  assert.equal(
    discoverSubmittedDockerResource(accepted.runDockerCommand, {
      kind: "container",
      expectedName: "crdd-auth-0123456789abcdef",
      ownershipLabel: "crdd.executor.runtime=0123456789abcdef",
    }),
    accepted.dockerId,
  );
  assert.equal(accepted.removeCount(), 0);

  for (const networks of [[], ["foreign"], ["none", "foreign"]] as const) {
    const rejected = exactAuthRunner(networks);
    assert.equal(
      discoverSubmittedDockerResource(rejected.runDockerCommand, {
        kind: "container",
        expectedName: "crdd-auth-0123456789abcdef",
        ownershipLabel: "crdd.executor.runtime=0123456789abcdef",
      }),
      rejected.dockerId,
    );
    assert.equal(rejected.removeCount(), 0);
  }
});

/**
 * Docker資源回収はreceipt前proxyのinternal-only構成を削除前にexact IDへ固定するを検証する。
 *
 * @responsibility Docker資源回収はreceipt前proxyのinternal-only構成を削除前にexact IDへ固定するの合否判定を所有する。
 * @trace PRL-IT-013
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Docker資源回収はreceipt前proxyのinternal-only構成を削除前にexact IDへ固定するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-013=Direct Boundary: docker-isolation Test Source→資源観測・回収
 */
test("Docker資源回収はreceipt前proxyのinternal-only構成を削除前にexact IDへ固定する", () => {
  const internal = "crdd-internal-0123456789abcdef";
  const fixture = exactProxyRunner([internal]);
  assert.equal(
    discoverSubmittedDockerResource(fixture.runDockerCommand, {
      kind: "container",
      expectedName: "crdd-proxy-0123456789abcdef",
      ownershipLabel: "crdd.executor.runtime=0123456789abcdef",
    }),
    fixture.dockerId,
  );
  assert.equal(fixture.removeCount(), 0);
});

/**
 * Docker資源回収はreceipt前crashのforeign／ambiguous resourceを採用しないを検証する。
 *
 * @responsibility Docker資源回収はreceipt前crashのforeign／ambiguous resourceを採用しないの合否判定を所有する。
 * @trace PRL-IT-013
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Docker資源回収はreceipt前crashのforeign／ambiguous resourceを採用しないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-013=Direct Boundary: docker-isolation Test Source→資源観測・回収
 */
test("Docker資源回収はreceipt前crashのforeign／ambiguous resourceを採用しない", () => {
  const dockerId = "a".repeat(64);
  for (const [named, owned] of [
    [`${dockerId}\n`, ""],
    ["", `${dockerId}\n`],
    [`${dockerId}\n`, `${"b".repeat(64)}\n`],
    [`${dockerId}\n${"b".repeat(64)}\n`, `${dockerId}\n`],
  ] as const) {
    assert.equal(
      discoverSubmittedDockerResource(
        (argv) =>
          dockerResult(
            argv.some((value) => value.startsWith("label=")) ? owned : named,
          ),
        {
          kind: "container",
          expectedName: "crdd-codex-0123456789abcdef",
          ownershipLabel: "crdd.executor.runtime=0123456789abcdef",
        },
      ),
      null,
    );
  }
});

/**
 * Docker資源回収は発見IDがinspect前に消えた場合も完了へ進めないを検証する。
 *
 * @responsibility Docker資源回収は発見IDがinspect前に消えた場合も完了へ進めないの合否判定を所有する。
 * @trace PRL-IT-013
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Docker資源回収は発見IDがinspect前に消えた場合も完了へ進めないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-013=Direct Boundary: docker-isolation Test Source→資源観測・回収
 */
test("Docker資源回収は発見IDがinspect前に消えた場合も完了へ進めない", () => {
  const dockerId = "a".repeat(64);
  let callCount = 0;
  assert.equal(
    discoverSubmittedDockerResource(
      () => {
        callCount += 1;
        return dockerResult(callCount <= 2 ? `${dockerId}\n` : "");
      },
      {
        kind: "container",
        expectedName: "crdd-codex-0123456789abcdef",
        ownershipLabel: "crdd.executor.runtime=0123456789abcdef",
      },
    ),
    null,
  );
  assert.equal(callCount, 3);
});

/**
 * Docker資源回収はreceipt前照会の失敗・signal・stderr・不正IDを処置0へ閉じるを検証する。
 *
 * @responsibility Docker資源回収はreceipt前照会の失敗・signal・stderr・不正IDを処置0へ閉じるの合否判定を所有する。
 * @trace PRL-IT-013
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Docker資源回収はreceipt前照会の失敗・signal・stderr・不正IDを処置0へ閉じるの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-013=Direct Boundary: docker-isolation Test Source→資源観測・回収
 */
test("Docker資源回収はreceipt前照会の失敗・signal・stderr・不正IDを処置0へ閉じる", () => {
  const cases = [
    dockerResult("not-a-docker-id\n"),
    dockerResult(`${"a".repeat(64)}\n${"b".repeat(64)}\n`),
    Object.freeze({
      status: 1,
      signal: null,
      stdout: "",
      stderr: "",
      error: null,
    }),
    Object.freeze({
      status: 0,
      signal: "SIGTERM" as const,
      stdout: "",
      stderr: "",
      error: null,
    }),
    Object.freeze({
      status: 0,
      signal: null,
      stdout: "",
      stderr: "docker unavailable",
      error: null,
    }),
    Object.freeze({
      status: null,
      signal: null,
      stdout: "",
      stderr: "",
      error: new Error("spawn failed"),
    }),
  ];
  for (const result of cases) {
    let callCount = 0;
    assert.equal(
      discoverSubmittedDockerResource(
        () => {
          callCount += 1;
          return result;
        },
        {
          kind: "container",
          expectedName: "crdd-codex-0123456789abcdef",
          ownershipLabel: "crdd.executor.runtime=0123456789abcdef",
        },
      ),
      null,
    );
    assert.ok(callCount >= 1 && callCount <= 2);
  }
});
