/**
 * Docker CLIの全起動箇所が固定の構成Directoryと作業Directoryを与えることを確認する。
 * @packageDocumentation
 * @responsibility Home空の環境で作業Directory相対`.docker`やambient構成を読ませない起動条件を、起動箇所ごとに反証する。
 * @trace ERB-IT-004
 * @trace ERB-IT-014
 * @level IT
 * @scope node:child_process・所有Process・CLI出所・WSL観測をModule差替えで代役にする。実Docker・AI・保持物は使用しない。
 * @boundary 起動要求の引数・作業Directory・環境だけ。実CLIが構成を読む挙動の成立は主張しない。
 */
import assert from "node:assert/strict";
import * as childProcess from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test, { mock } from "node:test";
import * as cliTrust from "../../src/docker-cli/trust.ts";
import * as backend from "../../src/docker-desktop/backend.ts";
import * as processes from "../../src/process/start.ts";

Object.defineProperty(process, "platform", { value: "win32" });

const SETTINGS = Object.freeze({
  windowsDirectory: "C:\\Windows",
  userHomeDirectory: "C:\\Users\\test",
});
const FIXED_DIRECTORY = "C:\\Windows\\System32";
const FIXED_CONFIG = "C:\\fixture\\crdd-no-docker-config";
const EXECUTABLE = "C:\\fixture\\docker.exe";
const READY_VERSION = JSON.stringify({
  Os: "linux",
  Arch: "amd64",
  Version: "29.1.0",
  ApiVersion: "1.52",
});

type Invocation = Readonly<{
  site: string;
  argv: readonly string[];
  workingDirectory: unknown;
  environment: Readonly<Record<string, string>>;
}>;
const invocations: Invocation[] = [];
let site = "";

await mock.module(
  new URL("../../src/docker-cli/trust.ts", import.meta.url).href,
  {
    namedExports: {
      ...cliTrust,
      observeTrustedDockerCli: () => ({ executablePath: EXECUTABLE }),
      verifyTrustedDockerCliSnapshot: () => EXECUTABLE,
    },
  },
);
await mock.module(
  new URL("../../src/docker-desktop/backend.ts", import.meta.url).href,
  {
    namedExports: { ...backend, observeBackendState: () => "running" },
  },
);
await mock.module("node:child_process", {
  namedExports: {
    ...childProcess,
    spawnSync: (
      executable: string,
      argv: readonly string[],
      options: childProcess.SpawnSyncOptions,
    ) => {
      assert.equal(executable, EXECUTABLE, site);
      invocations.push({
        site,
        argv: [...argv],
        workingDirectory: options.cwd,
        environment: { ...(options.env as Record<string, string>) },
      });
      return {
        pid: 1,
        output: [null, "", ""],
        status: argv.includes("version") ? 0 : 1,
        signal: null,
        stdout: argv.includes("version") ? READY_VERSION : "",
        stderr: argv.includes("version") ? "" : "fixture",
      };
    },
  },
});
await mock.module(new URL("../../src/process/start.ts", import.meta.url).href, {
  namedExports: {
    ...processes,
    startOwnedProcess: (
      executable: string,
      argv: readonly string[],
      environment: Readonly<Record<string, string>>,
      _stdin: string | null,
      options?: Readonly<{ workingDirectory?: string }>,
    ) => {
      assert.equal(executable, EXECUTABLE, site);
      invocations.push({
        site,
        argv: [...argv],
        workingDirectory: options?.workingDirectory,
        environment: { ...environment },
      });
      return {
        started: async () => true,
        wait: async () => ({
          status: 0,
          signal: null,
          stdout: "",
          stderr: "",
          outputExceeded: false,
        }),
        terminateAndWait: async () => true,
      };
    },
    finishOwnedProcess: async (_handle: unknown, result: unknown) => ({
      closed: true,
      result,
    }),
  },
});

const engine = await import("../../src/docker-desktop/engine.ts");
const restart = await import("../../src/docker-desktop/restart-state.ts");
const container = await import("../../src/cleanup/container.ts");

/**
 * 起動要求が固定の構成と作業Directoryを持つことを照合する。
 * @responsibility `--config`の固定指定先と、固定作業Directoryを要求する。
 * @trace ERB-IT-004
 * @input invocation: 代役が記録した一回の起動要求。
 * @returns N/A: 不一致はassertionで失敗する。
 */
function assertFixedConfiguration(
  invocation: Invocation,
  expectedConfiguration: string,
) {
  const index = invocation.argv.indexOf("--config");
  assert.ok(index >= 0, invocation.site);
  assert.equal(
    invocation.environment.DOCKER_CONFIG,
    undefined,
    invocation.site,
  );
  const configuration = invocation.argv[index + 1];
  assert.equal(configuration, expectedConfiguration, invocation.site);
  assert.ok(
    typeof configuration === "string" && path.win32.isAbsolute(configuration),
    invocation.site,
  );
  assert.equal(invocation.workingDirectory, FIXED_DIRECTORY, invocation.site);
  for (const key of ["DOCKER_CONTEXT", "DOCKER_HOST", "DOCKER_AUTH_CONFIG"])
    assert.equal(invocation.environment[key], undefined, invocation.site);
  for (const key of ["HOME", "USERPROFILE"])
    assert.equal(invocation.environment[key], "", invocation.site);
}

/**
 * 個別管理領域のない観測を含む全Docker CLI起動箇所の起動条件を確認する。
 * @responsibility Engine観測三用途・再起動前のContainer不存在照会・Container回収接続を同じ判定へ通す。
 * @trace ERB-IT-004
 * @trace ERB-IT-014
 * @precondition CLI出所・WSL観測・子Process起動を代役にする。
 * @stimulus 各入口を一回ずつ呼び、記録した起動要求を集める。
 * @observation 起動箇所ごとの引数・作業Directory・環境。
 * @oracle 全要求が絶対所在の構成と固定作業Directoryを持ち、どの入口も起動要求を省略しない。
 * @cleanup 自己生成した管理Directoryを同実体確認後に回収する。
 * @boundary 起動要求の形だけ。実Docker CLIの構成読取りは主張しない。
 */
test("Docker CLIの全起動箇所は固定の構成Directoryと作業Directoryを与える", async () => {
  const expected = new Map<string, string>();
  site = "inspectDockerEngine";
  expected.set(site, FIXED_CONFIG);
  engine.inspectDockerEngine(SETTINGS);
  site = "observeDockerEngine";
  expected.set(site, FIXED_CONFIG);
  await engine.observeDockerEngine(
    SETTINGS,
    new AbortController().signal,
    () => 30_000,
    () => true,
  );
  site = "observeDockerDesktopRepairEngine";
  expected.set(site, FIXED_CONFIG);
  engine.observeDockerDesktopRepairEngine(SETTINGS);
  site = "restart.containersAbsent";
  expected.set(site, FIXED_CONFIG);
  const machine = restart.createDockerRestartMachine(
    SETTINGS,
    {
      verify: () => true,
      command: async (action) =>
        action === "status"
          ? {
              completed: true,
              issued: true,
              cleanupConfirmed: true,
              status: "running",
            }
          : {
              completed: false,
              issued: false,
              cleanupConfirmed: true,
              status: "unknown",
            },
      close: async () => true,
    },
    () => true,
    new AbortController().signal,
  );
  await machine.stop();
  await machine.release();
  site = "container.binding";
  const binding = container.createDockerContainerBinding(SETTINGS);
  expected.set(site, FIXED_CONFIG);
  container.inspectDockerContainer(binding, {
    id: "a".repeat(64),
    name: "crdd-provider-fixture",
    ownershipLabel: "crdd.executor.runtime=fixture",
  });
  assert.deepEqual(
    [...new Set(invocations.map((invocation) => invocation.site))],
    [...expected.keys()],
  );
  assert.ok(
    invocations.some(
      (invocation) =>
        invocation.site === "restart.containersAbsent" &&
        invocation.argv.includes("container"),
    ),
  );
  for (const invocation of invocations) {
    const configuration = expected.get(invocation.site);
    assert.ok(configuration);
    assertFixedConfiguration(invocation, configuration);
  }
});

/**
 * Docker CLIを起動するSourceを固定集合へ閉じる。
 * @responsibility 新しい起動箇所が上の起動条件の確認を経ずに追加されることを検出する。
 * @trace ERB-IT-004
 * @precondition 現在の`src/`配下のTypeScriptだけを読む。
 * @stimulus 所有Process起動とspawnSyncの呼出しを含むSourceを列挙する。
 * @observation 一致したSourceの相対Path。
 * @oracle 固定集合に一致する。上の試験の対象外は、WSL観測（backend）、利用者Homeの構成を使う公式Desktop操作（command）、起動処理の定義（start）、固定要求（execute・operationsはrecovery-executor・isolation-lifecycleで照合）。追加時は起動条件の確認と一緒にこの集合を更新する。
 * @cleanup N/A: 読取りだけ。
 * @boundary Source棚卸し。実Process発行の証明ではない。
 */
test("Docker CLIを起動するSourceは固定集合に閉じる", () => {
  const sourceRoot = path.resolve(import.meta.dirname, "../../src");
  const found: string[] = [];
  for (const file of fs.globSync("**/*.ts", { cwd: sourceRoot })) {
    const text = fs.readFileSync(path.join(sourceRoot, file), "utf8");
    if (/\b(?:startOwnedProcess|spawnSync)\(/u.test(text))
      found.push(file.replaceAll("\\", "/"));
  }
  assert.deepEqual(found.sort(), [
    "cleanup/container.ts",
    "cleanup/execute.ts",
    "docker-desktop/backend.ts",
    "docker-desktop/command.ts",
    "docker-desktop/engine.ts",
    "docker-desktop/restart-state.ts",
    "execution/operations.ts",
    "process/start.ts",
  ]);
});
