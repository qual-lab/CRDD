/**
 * Docker専用環境と共通OS観測の責務境界を確認する。
 * @packageDocumentation
 * @responsibility 用途固定の環境構成と観測不能時の停止を検証する。
 * @trace ERB-IT-001
 * @trace ERB-IT-002
 * @level IT
 * @scope 固定観測値、別Node試験Process。Docker・Provider・実Native操作0。
 * @boundary Docker Isolation→Platform Accessの観測差替え境界。実OS成立は上位実環境試験へ保持。
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  captureIsolationSettings,
  createDesktopCommandEnvironment,
  createDockerCliEnvironment,
  initializeIsolation,
} from "../../src/docker-cli/environment.ts";
import {
  observeTrustedDesktopCli,
  observeTrustedDockerCli,
  verifyTrustedDesktopCliSnapshot,
} from "../../src/docker-cli/trust.ts";
import * as dockerIsolation from "../../src/index.ts";

/**
 * 分離設定の初期化が入力を捕捉し、実体の観測不能を補完しないことを反証する。
 * @responsibility 共通設定の入力検査と捕捉を確認する。
 * @trace ERB-IT-001
 * @precondition 本番関数本文を合成の共通環境へ接続する。
 * @stimulus 基礎環境null、Windows所在欠測、Profile欠測、余分な親設定を与える。
 * @observation 選択引数、返却keyと凍結状態、元環境の不変性。
 * @oracle 不正・欠測時はnull、正常時は元の入力と別の凍結値を返す。
 * @cleanup N/A: メモリ内のみ。Process・Filesystem書込みは行わない。
 * @boundary 投影部分の局所反証。実OSの成立を主張しない。
 */
test("分離設定の初期化は入力を捕捉し観測不能を補完しない", (t) => {
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  assert.ok(platform);
  Object.defineProperty(process, "platform", {
    value: "win32",
    configurable: true,
  });
  t.after(() => Object.defineProperty(process, "platform", platform));
  let missing = false;
  let link = false;
  t.mock.method(fs, "lstatSync", ((value: unknown) => {
    if (missing) throw Error("unobservable");
    return {
      isFile: () => String(value).endsWith("kernel32.dll"),
      isDirectory: () => !String(value).endsWith("kernel32.dll"),
      isSymbolicLink: () => link,
    };
  }) as never);
  t.mock.method(fs.realpathSync, "native", (value: unknown) => String(value));
  const input = {
    windowsDirectory: "D:\\Windows",
    userHomeDirectory: "D:\\Users\\fixture",
  };
  const settings = initializeIsolation(input);
  assert.ok(settings);
  assert.ok(Object.isFrozen(settings));
  assert.notEqual(settings, input);
  assert.equal(settings.desktop, undefined);
  const configured = {
    ...input,
    desktop: { userDataDirectory: "D:\\Users\\fixture\\AppData\\Local" },
  };
  const captured = initializeIsolation(configured);
  assert.ok(captured?.desktop);
  assert.ok(Object.isFrozen(captured.desktop));
  assert.notEqual(captured.desktop, configured.desktop);
  configured.desktop.userDataDirectory = "Z:\\changed";
  assert.equal(
    captured.desktop.userDataDirectory,
    "D:\\Users\\fixture\\AppData\\Local",
  );
  for (const desktop of [
    undefined,
    null,
    {},
    { userDataDirectory: "relative" },
    { userDataDirectory: "D:\\" },
    { userDataDirectory: "D:\\data", extra: true },
    new Proxy({ userDataDirectory: "D:\\data" }, {}),
    Object.defineProperty({}, "userDataDirectory", {
      get() {
        throw Error("getter must not run");
      },
    }),
  ])
    assert.equal(initializeIsolation({ ...input, desktop } as never), null);
  let desktopReads = 0;
  assert.throws(
    () =>
      captureIsolationSettings(
        Object.defineProperty({ ...input }, "desktop", {
          get() {
            desktopReads++;
            throw Error("getter");
          },
        }) as never,
      ),
    /isolation_settings_invalid/u,
  );
  assert.equal(desktopReads, 0);
  let nestedReads = 0;
  assert.equal(
    initializeIsolation({
      ...input,
      desktop: Object.defineProperty({}, "userDataDirectory", {
        get() {
          nestedReads++;
          return "D:\\data";
        },
      }),
    } as never),
    null,
  );
  assert.equal(nestedReads, 0);
  input.windowsDirectory = "Z:\\changed";
  assert.equal(settings.windowsDirectory, "D:\\Windows");
  let reads = 0;
  assert.equal(
    initializeIsolation(
      Object.defineProperty({}, "windowsDirectory", {
        get() {
          reads++;
          throw Error("getter");
        },
      }) as never,
    ),
    null,
  );
  assert.equal(reads, 0);
  assert.equal(initializeIsolation(new Proxy(input, {}) as never), null);
  assert.equal(
    initializeIsolation({ ...input, windowsDirectory: "relative" }),
    null,
  );
  missing = true;
  assert.equal(initializeIsolation(input), null);
  assert.equal(initializeIsolation(configured), null);
  missing = false;
  link = true;
  assert.equal(initializeIsolation(input), null);
});

/**
 * LinuxではユーザーHomeだけを受け取り、Windows専用の設定とOS外の環境値を渡さない。
 * @responsibility Linuxの設定形状・実体照合と、未対応OSの停止を確認する。
 * @trace ERB-IT-001
 * @precondition OS値をLinux・macOSへ置き換え、Filesystem観測を代役へ接続する。
 * @stimulus 正常なHome、Windows所在・Desktop付き、相対Path、Link、realpath差、macOSを与える。
 * @observation 返却値、Docker CLI環境のSystemRoot／WINDIRの有無。
 * @oracle Linuxは正常なHomeだけ受理し、Windows専用の値は拒否する。macOSはnull。Linux実機は未検証。
 * @cleanup OS値と代役を復元する。Process・Filesystem書込みは行わない。
 * @boundary 投影部分の局所反証。Linux実機・Docker操作の成立を主張しない。
 */
test("LinuxではユーザーHomeだけで初期化し、Windows専用の設定を拒否する", (t) => {
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  assert.ok(platform);
  Object.defineProperty(process, "platform", {
    value: "linux",
    configurable: true,
  });
  t.after(() => Object.defineProperty(process, "platform", platform));
  let link = false;
  let canonical: string | null = null;
  t.mock.method(fs, "lstatSync", (() => ({
    isFile: () => false,
    isDirectory: () => true,
    isSymbolicLink: () => link,
  })) as never);
  t.mock.method(
    fs.realpathSync,
    "native",
    (value: unknown) => canonical ?? String(value),
  );
  const input = { userHomeDirectory: "/home/fixture" };
  const settings = initializeIsolation(input);
  assert.deepEqual(settings, { userHomeDirectory: "/home/fixture" });
  assert.ok(Object.isFrozen(settings));
  assert.ok(settings);
  const environment = createDockerCliEnvironment(settings, {
    dockerConfig: "/tmp/config",
    dockerHome: "/tmp/home",
  });
  assert.ok(environment);
  assert.equal(Object.hasOwn(environment, "SystemRoot"), false);
  assert.equal(Object.hasOwn(environment, "WINDIR"), false);
  assert.equal(environment.DOCKER_CONFIG, "/tmp/config");
  assert.equal(
    createDockerCliEnvironment(settings, {
      dockerConfig: "relative",
      dockerHome: "/tmp/home",
    }),
    null,
  );
  for (const invalid of [
    { ...input, windowsDirectory: "/windows" },
    { ...input, desktop: { userDataDirectory: "/home/fixture/.local" } },
    { userHomeDirectory: "relative/home" },
    { userHomeDirectory: "/" },
    { userHomeDirectory: "/home/\0fixture" },
    {},
  ])
    assert.equal(initializeIsolation(invalid as never), null);
  link = true;
  assert.equal(initializeIsolation(input), null);
  link = false;
  canonical = "/home/Fixture";
  assert.equal(initializeIsolation(input), null);
  canonical = null;
  Object.defineProperty(process, "platform", {
    value: "darwin",
    configurable: true,
  });
  assert.equal(initializeIsolation(input), null);
  assert.throws(
    () => captureIsolationSettings(input),
    /isolation_settings_invalid/u,
  );
});

/**
 * Engine CLIと固定Desktop Pluginへ同じ操作内同一性検査を適用する。
 * @trace ERB-IT-001
 * @precondition 実体と内容の読取りを有限代役へ接続する。実Dockerは起動しない。
 * @oracle 固定Pluginを直接選び、別Path・別内容を同じSnapshotとして受理しない。
 */
test("固定CLIとDesktop Pluginは共通の実体・内容検査を使用する", (t) => {
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  assert.ok(platform);
  Object.defineProperty(process, "platform", {
    value: "win32",
    configurable: true,
  });
  t.after(() => Object.defineProperty(process, "platform", platform));
  let content = "original";
  let simulatedBytes: number | null = null;
  let observedSizeDelta = 0;
  let openOffset: number | null = null;
  let largestRead = 0;
  let readCount = 0;
  let replacement: "at_open" | "during_read" | "at_path" | "redirect" | null =
    null;
  let readStarted = false;
  const openedPaths: string[] = [];
  const metadata = (ino = 2n, mtimeNs = 4n) => ({
    isFile: () => true,
    isDirectory: () => true,
    isSymbolicLink: () => false,
    size: BigInt(
      (simulatedBytes ?? Buffer.byteLength(content)) + observedSizeDelta,
    ),
    dev: 1n,
    ino,
    birthtimeNs: 3n,
    mtimeNs,
    ctimeNs: mtimeNs,
  });
  t.mock.method(fs.realpathSync, "native", (value: string) =>
    replacement === "redirect" && readStarted
      ? "C:\\relocated-installation"
      : value,
  );
  t.mock.method(fs, "lstatSync", ((target: string) =>
    metadata(
      replacement === "at_path" && readStarted && target.endsWith(".exe")
        ? 9n
        : 2n,
    )) as never);
  t.mock.method(fs, "fstatSync", ((fd: number) => {
    assert.equal(fd, 1);
    return metadata(
      replacement === "at_open" ? 9n : 2n,
      replacement === "during_read" && readStarted ? 5n : 4n,
    );
  }) as never);
  t.mock.method(fs, "openSync", (executable: string) => {
    openedPaths.push(executable);
    assert.ok(
      executable ===
        "C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe" ||
        executable ===
          "C:\\Program Files\\Docker\\Docker\\resources\\cli-plugins\\docker-desktop.exe",
    );
    assert.equal(openOffset, null);
    openOffset = 0;
    return 1;
  });
  t.mock.method(fs, "readSync", ((
    fd: number,
    buffer: Buffer,
    offset: number,
    length: number,
  ) => {
    assert.equal(fd, 1);
    const position = openOffset;
    assert.ok(position !== null);
    readStarted = true;
    largestRead = Math.max(largestRead, length);
    readCount += 1;
    const read = Math.min(
      length,
      (simulatedBytes ?? Buffer.byteLength(content)) - position,
    );
    if (simulatedBytes === null)
      Buffer.from(content).copy(buffer, offset, position, position + read);
    else buffer.fill(65, offset, offset + read);
    openOffset = position + read;
    return read;
  }) as never);
  t.mock.method(fs, "closeSync", (fd: number) => {
    assert.equal(fd, 1);
    assert.notEqual(openOffset, null);
    openOffset = null;
    readStarted = false;
  });
  observeTrustedDockerCli();
  const snapshot = observeTrustedDesktopCli();
  assert.equal(
    snapshot.executablePath,
    "C:\\Program Files\\Docker\\Docker\\resources\\cli-plugins\\docker-desktop.exe",
  );
  assert.equal(
    openedPaths[0],
    "C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe",
  );
  assert.equal(openedPaths[1], snapshot.executablePath);
  assert.equal(
    snapshot.sha256,
    createHash("sha256").update(content).digest("hex").toUpperCase(),
  );
  assert.equal(
    verifyTrustedDesktopCliSnapshot(snapshot),
    snapshot.executablePath,
  );
  const beforeUntrusted = openedPaths.length;
  assert.throws(
    () =>
      Reflect.apply(verifyTrustedDesktopCliSnapshot, null, [
        { ...snapshot, executablePath: "C:\\untrusted.exe" },
      ]),
    /docker_cli_replaced/u,
  );
  assert.deepEqual(openedPaths.slice(beforeUntrusted), [
    snapshot.executablePath,
  ]);
  content = "changed!";
  assert.throws(
    () => verifyTrustedDesktopCliSnapshot(snapshot),
    /docker_cli_replaced/u,
  );
  const nextSnapshot = observeTrustedDesktopCli();
  assert.notEqual(nextSnapshot.sha256, snapshot.sha256);
  assert.equal(
    verifyTrustedDesktopCliSnapshot(nextSnapshot),
    nextSnapshot.executablePath,
  );
  assert.equal(openOffset, null);
  const beforeLarge = readCount;
  simulatedBytes = 256 * 1_024 * 1_024 + 1;
  const large = observeTrustedDesktopCli();
  assert.equal(large.bytes, simulatedBytes);
  assert.ok(readCount > beforeLarge + 2);
  assert.equal(largestRead, 64 * 1_024);
  assert.equal(openOffset, null);
  simulatedBytes = null;
  for (observedSizeDelta of [-1, 1]) {
    assert.throws(observeTrustedDesktopCli, /docker_cli_file_untrusted/u);
    assert.equal(openOffset, null);
  }
  observedSizeDelta = 0;
  for (replacement of ["at_open", "during_read", "at_path"] as const) {
    assert.throws(observeTrustedDesktopCli, /docker_cli_replaced/u);
    assert.equal(openOffset, null);
  }
  replacement = "redirect";
  assert.throws(observeTrustedDesktopCli, /docker_cli_path_untrusted/u);
  assert.equal(openOffset, null);
});

/**
 * 固定構成と三観測不能を別Processで反証する。
 * @responsibility null pair、絶対Path、NUL、元環境不変と不明時の停止を判定する。
 * @trace ERB-IT-001
 * @trace ERB-IT-002
 * @precondition 既存の用途固定PA観測だけをfixture内で差し替える。
 * @stimulus 正常、Console不能、Native不能、Drive不能の四状態を与える。
 * @observation fixtureのassertion、exit／signal、固定結果を取得する。
 * @oracle 公開集合は宣言と完全一致し、不正入力は観測前拒否、正常だけ固定構成、不能時にambient fallbackしない。
 * @cleanup 同期子Processの終了を確認し、File・Docker・Provider資源は作成しない。
 * @boundary 固定Node fixture→実環境構成関数。OS観測自体の実測とは区別する。
 */
test("Host Process: Docker環境は固定四項目と用途別Driveを構成し観測不能を補完しない", () => {
  const expectedExports = ["prepareIsolation", "executeIsolation"].sort();
  const actualExports = Object.keys(dockerIsolation).sort();
  expectedExports.push(
    "buildWorkspaceSubmoduleMountPair",
    "initializeIsolation",
    "captureIsolationSettings",
    "describeIsolationConfiguration",
    "startDockerEnvironment",
    "restartDockerEnvironment",
    "cleanupIsolation",
    "inspectIsolation",
  );
  expectedExports.sort();
  assert.deepEqual(actualExports, expectedExports);
  assert.throws(() =>
    assert.deepEqual(
      [...actualExports, "unexpectedExport"].sort(),
      expectedExports,
    ),
  );
  assert.throws(() =>
    assert.deepEqual(actualExports.slice(1), expectedExports),
  );
  for (const scenario of [
    "normal",
    "ambient_changed",
    "native_unavailable",
    "independent_settings",
  ]) {
    const observed = spawnSync(
      process.execPath,
      [
        "--experimental-test-module-mocks",
        fileURLToPath(
          new URL("../fixtures/cli-environment.ts", import.meta.url),
        ),
        scenario,
      ],
      {
        shell: false,
        encoding: "utf8",
        timeout: 5_000,
        maxBuffer: 64 * 1024,
        windowsHide: true,
      },
    );
    assert.equal(observed.error, undefined);
    assert.equal(observed.signal, null);
    assert.equal(observed.status, 0, observed.stderr);
    assert.deepEqual(JSON.parse(observed.stdout), {
      scenario,
      fixedEnvironmentVerified: true,
      realNativeOrDockerIssued: false,
    });
  }
});

/**
 * Windows内部子Processの実Environmentは用途別固定集合へ閉じるを検証する。
 *
 * @responsibility Coordinator試験から移管した、Docker CLI・Desktop操作の子Process環境の実観測を確認する。Coordinatorと同じ初期化入力（SystemRootとOSのユーザーHome）を使う。
 * @trace ERB-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Windows内部子Processの実Environmentは用途別固定集合へ閉じるの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-001=Direct Boundary: Docker Isolationの環境構成→実Node子Process
 */
test("Windows Only: Windows内部子Processの実Environmentは用途別固定集合へ閉じる", (context) => {
  if (process.platform !== "win32") {
    context.skip("Windows Local Personal contract");
    return;
  }
  const settings = initializeIsolation({
    windowsDirectory: process.env.SystemRoot ?? "",
    userHomeDirectory: os.userInfo().homedir,
  });
  assert.ok(settings);
  const dockerEnvironment = createDockerCliEnvironment(settings, {
    dockerConfig: "C:\\runtime-owned\\docker-config",
    dockerHome: "C:\\runtime-owned\\docker-home",
  });
  assert.ok(dockerEnvironment);
  assert.equal(Object.getPrototypeOf(dockerEnvironment), null);
  for (const [dockerConfig, dockerHome] of [
    [null, "C:\\owned-home"],
    ["C:\\owned-config", null],
    ["relative", "C:\\owned-home"],
    ["C:\\owned-config", "relative"],
    ["C:\\owned-config\0invalid", "C:\\owned-home"],
    ["C:\\owned-config", "C:\\owned-home\0invalid"],
  ] as const) {
    assert.equal(
      createDockerCliEnvironment(settings, {
        dockerConfig,
        dockerHome,
      }),
      null,
    );
  }
  const dockerResult = spawnSync(
    process.execPath,
    [
      "-e",
      "process.stdout.write(JSON.stringify({keys:Object.keys(process.env).sort(),pathNeutral:process.env.PATH==='',proxyNeutral:process.env.HTTPS_PROXY==='',homeOwned:process.env.HOME==='C:\\\\runtime-owned\\\\docker-home',configOwned:process.env.DOCKER_CONFIG==='C:\\\\runtime-owned\\\\docker-config',systemRoot:process.env.SystemRoot,windir:process.env.WINDIR}))",
    ],
    {
      shell: false,
      env: dockerEnvironment,
      encoding: "utf8",
      timeout: 5_000,
    },
  );
  assert.equal(dockerResult.status, 0, dockerResult.stderr);
  const observedDocker = JSON.parse(dockerResult.stdout);
  assert.equal(observedDocker.pathNeutral, true);
  assert.equal(observedDocker.proxyNeutral, true);
  assert.equal(observedDocker.homeOwned, true);
  assert.equal(observedDocker.configOwned, true);
  assert.equal(observedDocker.systemRoot, observedDocker.windir);
  assert.equal(typeof observedDocker.systemRoot, "string");

  const desktop = createDesktopCommandEnvironment(settings);
  assert.equal(desktop?.SystemRoot, settings.windowsDirectory);
  assert.equal(desktop?.USERPROFILE, settings.userHomeDirectory);
  assert.equal(desktop?.DOCKER_CLI_HINTS, "false");
});
