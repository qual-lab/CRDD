/**
 * 固定回復実行のFilesystemとProcess構成を局所検証する。
 *
 * @packageDocumentation
 * @responsibility 環境・CLI・処置境界のfresh照合と元終了結果の分離を反証する。
 * @trace ERB-IT-004
 * @level IT
 * @scope 実Filesystem＋spawnSync差替え。実Docker成功の根拠ではない。
 * @boundary ローカル設定領域を作らない固定Docker Process要求。
 */
import assert from "node:assert/strict";
import childProcess from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test, { mock, type TestContext } from "node:test";
import {
  createDockerOperationRecoveryExecutor,
  createRecoveryExecutor,
} from "../../src/cleanup/execute.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

const FIXED_CONFIG =
  "C:\\Program Files\\Docker\\Docker\\resources\\bin\\crdd-no-docker-config";

/**
 * 固定Task回復入口がCLIと環境を発行直前に観測し、個別のconfigを作らない。
 * @responsibility 同じCLI実体の再照合、観測不能時の未発行、close後の再入場を確認する。
 * @trace ERB-IT-004
 * @precondition 実回復入口と自作管理Directoryを使い、Host観測とspawnだけを差し替える。
 * @stimulus 初回観測失敗、後続の再照合失敗、環境欠測、close後の再生成。
 * @observation 観測順、snapshotの実体、発行数、固定設定パスと管理領域の不変。
 * @oracle 構築時のHost観測0、拒否時の発行0、初回成功だけ保持しclose後も再照合する。
 * @cleanup 各接続のcloseと試験用Directoryの後始末を確認する。
 * @boundary 実回復入口と実Filesystem。実Dockerは起動しない。
 */
test("Task回復factoryは要求時だけCLIと環境を取得しclose後も同じsnapshotを検証する", async (t) => {
  const f = fixture(t);
  const environmentModule = await import("../../src/docker-cli/environment.ts");
  const events: string[] = [];
  const environments: unknown[] = [];
  const verifiedSnapshots: unknown[] = [];
  const snapshot = Object.freeze({ identity: "fixed-cli" });
  let observeFails = true;
  let verifyFails = false;
  let environmentAvailable = true;
  let getterReads = 0;
  t.mock.module(import.meta.resolve("../../src/docker-cli/trust.ts"), {
    namedExports: {
      observeTrustedDockerCli: () => {
        events.push("observe");
        if (observeFails) throw new Error("private-observe-error");
        return snapshot;
      },
      verifyTrustedDockerCliSnapshot: (value: unknown) => {
        events.push("verify");
        verifiedSnapshots.push(value);
        if (verifyFails) throw new Error("private-verify-error");
      },
    },
  });
  t.mock.module(import.meta.resolve("../../src/docker-cli/environment.ts"), {
    namedExports: {
      ...environmentModule,
      createDockerCliEnvironment: (_settings: unknown, input: unknown) => {
        events.push("environment");
        environments.push(input);
        return environmentAvailable ? { SystemRoot: "C:\\Windows" } : null;
      },
    },
  });
  // 同じファイルの他の試験とモジュール共有のCLI snapshotを分離する。
  const moduleUrl = new URL(
    "../../src/cleanup/execute.ts?trusted-cache-fixture",
    import.meta.url,
  );
  const { createTrustedDockerRecoveryExecutor } = (await import(
    moduleUrl.href
  )) as typeof import("../../src/cleanup/execute.ts");
  const controller = new AbortController();
  const input = Object.defineProperties(
    {
      signal: controller.signal,
      isCurrent: () => true,
    },
    {
      verifyCli: {
        enumerable: true,
        get: () => {
          getterReads++;
          throw new Error("unexpected");
        },
      },
      environment: {
        enumerable: true,
        get: () => {
          getterReads++;
          throw new Error("unexpected");
        },
      },
    },
  );
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  assert.ok(platform);
  const settings = {
    windowsDirectory: "C:\\Windows",
    userHomeDirectory: "C:\\Users\\fixture",
  };
  try {
    // Windowsの回復設定だけを選択する。FilesystemとProcess代役は同じものを使う。
    Object.defineProperty(process, "platform", { ...platform, value: "win32" });
    const first = createTrustedDockerRecoveryExecutor(settings, input).executor;
    const second = createTrustedDockerRecoveryExecutor(
      settings,
      input,
    ).executor;
    assert.ok(first);
    assert.ok(second);
    assert.deepEqual(events, []);
    assert.equal(getterReads, 0);
    assert.equal(f.calls.length, 0);

    const name = "crdd-internal-1111111111111111";
    const label = "crdd.executor.runtime=2222222222222222";
    assert.throws(() => first.observeAbsent("network", name, label), {
      message: "docker_task_recovery_cli_untrusted",
    });
    assert.deepEqual(events.splice(0), ["environment", "observe"]);
    assert.equal(f.calls.length, 0);

    observeFails = false;
    assert.equal(second.observeAbsent("network", name, label), true);
    assert.deepEqual(events.splice(0), [
      "environment",
      "observe",
      "environment",
      "verify",
    ]);
    assert.equal(first.observeAbsent("network", name, label), true);
    assert.deepEqual(events.splice(0), [
      "environment",
      "verify",
      "environment",
      "verify",
    ]);
    assert.equal(f.calls.length, 4);
    assert.deepEqual(
      f.calls.map(({ argv }) => argv[3]),
      Array(4).fill(FIXED_CONFIG),
    );
    assert.deepEqual(fs.readdirSync(f.directory), []);

    verifyFails = true;
    for (const executor of [first, second]) {
      assert.throws(() => executor.observeAbsent("network", name, label), {
        message: "docker_task_recovery_cli_untrusted",
      });
    }
    assert.deepEqual(events.splice(0), [
      "environment",
      "verify",
      "environment",
      "verify",
    ]);
    environmentAvailable = false;
    assert.throws(() => second.observeAbsent("network", name, label), {
      message: "docker_recovery_environment_unavailable",
    });
    assert.deepEqual(events.splice(0), ["environment"]);
    assert.equal(f.calls.length, 4);

    assert.equal(first.close(), true);
    assert.equal(first.close(), true);
    assert.deepEqual(fs.readdirSync(f.directory), []);
    verifyFails = false;
    environmentAvailable = true;
    assert.throws(() => first.observeAbsent("network", name, label), {
      message: "docker_task_recovery_stopped",
    });
    assert.deepEqual(events.splice(0), ["environment"]);
    assert.equal(f.calls.length, 4);

    const third = createTrustedDockerRecoveryExecutor(settings, input).executor;
    assert.ok(third);
    assert.deepEqual(events, []);
    assert.equal(third.observeAbsent("network", name, label), true);
    assert.deepEqual(events.splice(0), [
      "environment",
      "verify",
      "environment",
      "verify",
    ]);
    assert.equal(f.calls.length, 6);
    controller.abort();
    assert.throws(() => third.observeAbsent("network", name, label), {
      message: "docker_task_recovery_stopped",
    });
    assert.deepEqual(events, ["environment"]);
    assert.equal(f.calls.length, 6);

    assert.equal(second.close(), true);
    assert.equal(third.close(), true);
    assert.deepEqual(fs.readdirSync(f.directory), []);
    assert.equal(verifiedSnapshots.length, 7);
    for (const verified of verifiedSnapshots) assert.equal(verified, snapshot);
    for (const request of environments)
      assert.deepEqual(request, { dockerConfig: null, dockerHome: null });
    assert.equal(getterReads, 0);
  } finally {
    Object.defineProperty(process, "platform", platform);
  }
});

/**
 * Repository内の試験領域とProcess差替えを用意する。
 *
 * @responsibility 試験物の所在・所有・終端を固定する。
 * @trace ERB-IT-004
 * @precondition Rootの.gitが存在する。
 * @stimulus 短命Directoryとspawn要求記録を構築する。
 * @observation 試験領域、要求と元結果設定を返す。
 * @oracle 外部Processを開始せず固定構成を検査できる。
 * @cleanup 試験終了時に自己生成Directoryとmockを回収する。
 * @boundary Repository内試験Filesystemと固定Process要求。
 */
function fixture(t: TestContext) {
  const scope = createRepositoryTestDirectory("docker-isolation-recovery-");
  const directory = scope.path;
  t.after(() => scope.cleanup());
  const calls: {
    executable: string;
    argv: readonly string[];
    options: childProcess.SpawnSyncOptions;
  }[] = [];
  type Result = childProcess.SpawnSyncReturns<string>;
  let result: Result | ((argv: readonly string[]) => Result) = {
    pid: 0,
    output: [null, "", ""],
    status: 0,
    signal: null,
    stdout: "",
    stderr: "",
  };
  const replacement = mock.method(
    childProcess,
    "spawnSync",
    (
      executable: string,
      argv: readonly string[],
      options: childProcess.SpawnSyncOptions,
    ) => {
      calls.push({ executable, argv, options });
      return typeof result === "function" ? result(argv) : result;
    },
  );
  syncBuiltinESMExports();
  t.after(() => {
    replacement.mock.restore();
    syncBuiltinESMExports();
  });
  return {
    calls,
    directory,
    setResult: (value: typeof result) => {
      result = value;
    },
  };
}

/**
 * 環境snapshot後のfresh照合と固定spawn構成を確認する。
 *
 * @responsibility 最終照合後の環境変更をProcessへ搬送しない。
 * @trace ERB-IT-004
 * @precondition 空の試験領域と正常模擬Processを用意する。
 * @stimulus 二経路の不存在観測を要求する。
 * @observation 各spawnの環境・CLI照合順・引数を取得する。
 * @oracle 各要求で環境→CLIを照合しshellなし有界実行する。
 * @cleanup FixtureがProcess差替えとDirectoryを回収する。
 * @boundary Host観測→固定Docker要求。
 */
test("各spawnで環境を固定してCLIをfresh照合する", (t) => {
  const f = fixture(t);
  const events: string[] = [];
  const environment = { SystemRoot: "C:\\before" };
  const executor = createRecoveryExecutor(
    {
      ...f,
      environment: () => {
        events.push("environment");
        environment.SystemRoot = "C:\\before";
        return environment;
      },
      verifyCli: () => {
        events.push("cli");
        environment.SystemRoot = "C:\\after";
      },
    },
    () => undefined,
  );
  assert.equal(
    executor.observeAbsent(
      "network",
      `crdd-internal-${"1".repeat(16)}`,
      `crdd.executor.runtime=${"2".repeat(16)}`,
    ),
    true,
  );
  assert.deepEqual(events, ["environment", "cli", "environment", "cli"]);
  assert.equal(f.calls.length, 2);
  for (const call of f.calls) {
    assert.equal(
      call.executable,
      "C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe",
    );
    assert.deepEqual(call.argv.slice(0, 4), [
      "--host",
      "npipe:////./pipe/dockerDesktopLinuxEngine",
      "--config",
      FIXED_CONFIG,
    ]);
    assert.equal(call.options.env?.SystemRoot, "C:\\before");
    assert.equal(call.options.cwd, "C:\\before\\System32");
    assert.equal(call.options.shell, false);
    assert.equal(call.options.timeout, 10_000);
    assert.equal(call.options.maxBuffer, 1_048_576);
  }
});

/** 固定パスを使い、旧設定が残っていても触れない。 @trace ERB-IT-004 */
test("同期回収は専用設定を作らず、別の操作の旧設定も変更しない", (t) => {
  const f = fixture(t);
  const prior = path.join(f.directory, "docker-recovery-config-prior");
  fs.mkdirSync(prior);
  const ready = createDockerOperationRecoveryExecutor({
    verifyCli: () => undefined,
    environment: () => ({ SystemRoot: "C:\\Windows" }),
  });
  assert.ok(ready.executor);
  assert.equal(
    ready.executor.observeAbsent(
      "network",
      "crdd-internal-1111111111111111",
      "crdd.executor.runtime=2222222222222222",
    ),
    true,
  );
  assert.deepEqual(
    f.calls.map(({ argv }) => argv[3]),
    [FIXED_CONFIG, FIXED_CONFIG],
  );
  assert.equal(ready.executor.close(), true);
  assert.deepEqual(fs.readdirSync(f.directory), [
    "docker-recovery-config-prior",
  ]);
  assert.deepEqual(fs.readdirSync(prior), []);
});

/** 同じ認証資源の名前と所有ラベルを二組照会し、失敗を不存在にはしない。 @trace ERB-IT-004 */
test("認証資源の不存在を同じ名前と所有ラベルで二組照会する", (t) => {
  const f = fixture(t);
  const ready = createDockerOperationRecoveryExecutor({
    verifyCli: () => {},
    environment: () => ({ SystemRoot: "C:\\Windows" }),
  });
  assert.equal(ready.status, "ready");
  const name = "crdd-auth-0123456789abcdef";
  const label = "crdd.executor.runtime=0123456789abcdef";
  const list = [
    "container",
    "ls",
    "--all",
    "--no-trunc",
    "--filter",
    "name=^/crdd-auth-0123456789abcdef$",
  ];
  const pair = [
    [...list, "--format", "{{.ID}}"],
    [
      ...list,
      "--filter",
      "label=crdd.executor.runtime=0123456789abcdef",
      "--format",
      "{{.ID}}",
    ],
  ];
  try {
    for (const round of [1, 2]) {
      assert.equal(
        ready.executor.observeAbsent("container", name, label),
        true,
      );
      assert.equal(f.calls.length, round * pair.length);
    }
    f.setResult((argv) => {
      const failed = argv.includes(`label=${label}`);
      const stderr = failed ? "unavailable" : "";
      return {
        pid: 0,
        status: failed ? 1 : 0,
        signal: null,
        stdout: "",
        stderr,
        output: [null, "", stderr],
      };
    });
    assert.equal(ready.executor.observeAbsent("container", name, label), false);
  } finally {
    assert.equal(ready.executor.close(), true);
  }
  assert.deepEqual(
    f.calls.map(({ argv }) => argv.slice(4)),
    [...pair, ...pair, ...pair],
  );
  for (const call of f.calls) {
    assert.deepEqual(call.argv.slice(0, 4), [
      "--host",
      "npipe:////./pipe/dockerDesktopLinuxEngine",
      "--config",
      FIXED_CONFIG,
    ]);
  }
  assert.deepEqual(fs.readdirSync(f.directory), []);
});

/** 担当失効・明示取消を設定ディレクトリの有無と無関係に要求前で止める。 @trace ERB-IT-004 */
test("担当失効と最終取消はspawn前に止まる", (t) => {
  const f = fixture(t);
  for (const stop of [
    "aborted",
    "not_current",
    "lost_during_cli",
    "cancelled_during_cli",
  ] as const) {
    const controller = new AbortController();
    let current = stop !== "not_current";
    if (stop === "aborted") controller.abort();
    const result = createDockerOperationRecoveryExecutor({
      signal: controller.signal,
      isCurrent: () => current,
      verifyCli: () => {
        if (stop === "lost_during_cli") current = false;
        if (stop === "cancelled_during_cli") controller.abort();
      },
      environment: () => ({ SystemRoot: "C:\\Windows" }),
    });
    if (stop === "aborted" || stop === "not_current") {
      assert.equal(result.status, "blocked");
      assert.equal(result.cleanupConfirmed, true);
    } else {
      assert.ok(result.executor);
      assert.throws(
        () =>
          result.executor.observeAbsent(
            "network",
            "crdd-internal-1111111111111111",
            "crdd.executor.runtime=2222222222222222",
          ),
        /docker_task_recovery_stopped/u,
      );
      assert.equal(result.executor.close(), true);
      assert.equal(result.executor.close(), true);
    }
  }
  assert.equal(f.calls.length, 0);
  assert.deepEqual(fs.readdirSync(f.directory), []);
});

/**
 * 環境・CLI不明ではspawnを発行しない。
 *
 * @responsibility getter・Proxy・環境欠測・CLI照合失敗を最終境界で拒否する。
 * @trace ERB-IT-004
 * @precondition 空の試験領域と模擬spawnを用意する。
 * @stimulus 不正環境・SystemRoot欠測と照合例外を与える。
 * @observation 例外とspawn要求0を取得する。
 * @oracle 照合失敗にambient環境や別configでfallbackしない。
 * @cleanup FixtureがDirectoryとmockを回収する。
 * @boundary Host構成→Effect前Gate。
 */
test("環境・CLI不明はspawn前に停止する", (t) => {
  const f = fixture(t);
  const observe = (
    environment: () => Readonly<Record<string, string>>,
    verifyCli = () => {},
  ) =>
    createRecoveryExecutor(
      {
        ...f,
        environment,
        verifyCli,
      },
      () => undefined,
    ).observeAbsent(
      "network",
      `crdd-internal-${"1".repeat(16)}`,
      `crdd.executor.runtime=${"2".repeat(16)}`,
    );
  const getter = Object.defineProperty({}, "SystemRoot", {
    get: () => {
      throw new Error("getter evaluated");
    },
  });
  for (const value of [
    getter,
    new Proxy({}, {}),
    new Date(),
    { SystemRoot: "bad\0value" },
  ])
    assert.throws(
      () => observe(() => value as Readonly<Record<string, string>>),
      /environment_unavailable/u,
    );
  assert.throws(
    () =>
      observe(() => {
        throw new Error("environment failed");
      }),
    /environment failed/u,
  );
  assert.throws(() => observe(() => ({})), /working_directory_unavailable/u);
  assert.throws(
    () =>
      observe(
        () => ({ SystemRoot: "C:\\Windows" }),
        () => {
          throw new Error("cli rejected");
        },
      ),
    /cli rejected/u,
  );
  assert.equal(f.calls.length, 0);
});

/**
 * 元Process失敗を明示不存在へ変換しない。
 *
 * @responsibility exit・Signal・error・出力異常の各失敗を保持する。
 * @trace ERB-IT-004
 * @precondition 空の試験領域と差替えProcessを用意する。
 * @stimulus 各終了fieldに異常を設定する。
 * @observation 不存在結果がfalseになることを確認する。
 * @oracle 空stdoutでも失敗・Signal・stderrを成功へ畳まない。
 * @cleanup FixtureがmockとDirectoryを回収する。
 * @boundary 固定Process結果→不存在観測。
 */
test("元Process失敗と残存出力を不存在に変換しない", (t) => {
  const f = fixture(t);
  const executor = createRecoveryExecutor(
    {
      ...f,
      environment: () => ({ SystemRoot: "C:\\Windows" }),
      verifyCli: () => {},
    },
    () => undefined,
  );
  const base: childProcess.SpawnSyncReturns<string> = {
    pid: 0,
    output: [null, "", ""],
    status: 0,
    signal: null,
    stdout: "",
    stderr: "",
  };
  for (const change of [
    { status: 1 },
    { status: null, signal: "SIGTERM" as const },
    {
      status: null,
      error: Object.assign(new Error("fixed"), { code: "ETIMEDOUT" }),
    },
    {
      status: null,
      error: Object.assign(new Error("fixed"), { code: "ENOBUFS" }),
    },
    { stderr: "fixed failure" },
    { stdout: "a".repeat(64) },
  ]) {
    f.setResult({ ...base, ...change });
    assert.equal(
      executor.observeAbsent(
        "network",
        `crdd-internal-${"1".repeat(16)}`,
        `crdd.executor.runtime=${"2".repeat(16)}`,
      ),
      false,
    );
  }
});
