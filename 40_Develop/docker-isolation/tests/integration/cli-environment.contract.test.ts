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
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  captureIsolationSettings,
  initializeIsolation,
} from "../../src/docker-cli/environment.ts";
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
 * Engine CLIと固定Desktop Pluginへ同じ操作内同一性検査を適用する。
 * @trace ERB-IT-001
 * @precondition 実体と内容の読取りを有限代役へ接続する。実Dockerは起動しない。
 * @oracle 固定Pluginを直接選び、別Path・別内容を同じSnapshotとして受理しない。
 */
test("固定CLIとDesktop Pluginは共通の実体・内容検査を使用する", async () => {
  const { stripTypeScriptTypes } = await import("node:module");
  const { runInNewContext } = await import("node:vm");
  const { default: path } = await import("node:path");
  const source = stripTypeScriptTypes(
    fs.readFileSync(
      new URL("../../src/docker-cli/trust.ts", import.meta.url),
      "utf8",
    ),
  )
    .replace(/^import[\s\S]*?;\r?\n/gmu, "")
    .replace(/^export /gmu, "")
    .replaceAll("import.meta.url", '"file:///fixed/trust.ts"');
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
  const functions = runInNewContext(
    source +
      "; ({cli: observeTrustedDockerCli, desktop: observeTrustedDesktopCli, verify: verifyTrustedDesktopCliSnapshot, describe: describeDockerCliTrustContract})",
    {
      process: { platform: "win32" },
      path,
      createHash,
      Buffer,
      URL,
      fileURLToPath: () => "fixed-distribution",
      fs: {
        realpathSync: {
          native: (value: string) =>
            replacement === "redirect" && readStarted
              ? "C:\\relocated-installation"
              : value,
        },
        lstatSync: (target: string) =>
          metadata(
            replacement === "at_path" && readStarted && target.endsWith(".exe")
              ? 9n
              : 2n,
          ),
        fstatSync: (fd: number) => {
          assert.equal(fd, 1);
          return metadata(
            replacement === "at_open" ? 9n : 2n,
            replacement === "during_read" && readStarted ? 5n : 4n,
          );
        },
        openSync: (executable: string) => {
          openedPaths.push(executable);
          assert.equal(openOffset, null);
          openOffset = 0;
          return 1;
        },
        readSync: (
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
            Buffer.from(content).copy(
              buffer,
              offset,
              position,
              position + read,
            );
          else buffer.fill(65, offset, offset + read);
          openOffset = position + read;
          return read;
        },
        closeSync: (fd: number) => {
          assert.equal(fd, 1);
          assert.notEqual(openOffset, null);
          openOffset = null;
          readStarted = false;
        },
      },
    },
  ) as {
    cli(): object;
    desktop(): {
      executablePath: string;
      bytes: number;
      sha256: string;
    };
    verify(value: object): string;
    describe(): {
      absolutePath: string;
      pathLookupAllowed: boolean;
      exactVersionRequired: boolean;
      exactHashRequiredAcrossOperations: boolean;
      sameIdentityAndHashRequiredWithinOperation: boolean;
      unknownOrChangedIdentityEffect: string;
    };
  };
  functions.cli();
  const snapshot = functions.desktop();
  assert.equal(
    snapshot.executablePath,
    "C:\\Program Files\\Docker\\Docker\\resources\\cli-plugins\\docker-desktop.exe",
  );
  assert.equal(
    openedPaths[0],
    "C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe",
  );
  assert.equal(openedPaths[1], snapshot.executablePath);
  const contract = functions.describe();
  assert.equal(contract.absolutePath, openedPaths[0]);
  assert.equal(contract.pathLookupAllowed, false);
  assert.equal(contract.exactVersionRequired, false);
  assert.equal(contract.exactHashRequiredAcrossOperations, false);
  assert.equal(contract.sameIdentityAndHashRequiredWithinOperation, true);
  assert.equal(
    contract.unknownOrChangedIdentityEffect,
    "fail_closed_before_docker_effect",
  );
  assert.equal(
    snapshot.sha256,
    createHash("sha256").update(content).digest("hex").toUpperCase(),
  );
  assert.equal(functions.verify(snapshot), snapshot.executablePath);
  assert.throws(
    () =>
      functions.verify({ ...snapshot, executablePath: "C:\\untrusted.exe" }),
    /docker_cli_replaced/u,
  );
  content = "changed!";
  assert.throws(() => functions.verify(snapshot), /docker_cli_replaced/u);
  assert.equal(openOffset, null);
  const beforeLarge = readCount;
  simulatedBytes = 256 * 1_024 * 1_024 + 1;
  const large = functions.desktop();
  assert.equal(large.bytes, simulatedBytes);
  assert.ok(readCount > beforeLarge + 2);
  assert.equal(largestRead, 64 * 1_024);
  assert.equal(openOffset, null);
  simulatedBytes = null;
  for (observedSizeDelta of [-1, 1]) {
    assert.throws(() => functions.desktop(), /docker_cli_file_untrusted/u);
    assert.equal(openOffset, null);
  }
  observedSizeDelta = 0;
  for (replacement of ["at_open", "during_read", "at_path"] as const) {
    assert.throws(() => functions.desktop(), /docker_cli_replaced/u);
    assert.equal(openOffset, null);
  }
  replacement = "redirect";
  assert.throws(() => functions.desktop(), /docker_cli_path_untrusted/u);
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
test("Docker環境は固定四項目と用途別Driveを構成し観測不能を補完しない", () => {
  const expectedExports = ["prepareIsolation", "executeIsolation"].sort();
  const actualExports = Object.keys(dockerIsolation).sort();
  expectedExports.push(
    "buildWorkspaceSubmoduleMountPair",
    "observeDockerCommandConfigsAbsent",
    "removeStoppedDockerCliConfig",
    "initializeIsolation",
    "describeIsolationConfiguration",
    "inspectDockerEnvironment",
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
