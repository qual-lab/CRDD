/**
 * 環境APIの薄い接続と観測の意味を有限代役で確認する。
 * @responsibility 要求・通知・取消・元結果の同一性と診断の非操作性を反証する。
 * @trace ERB-UT-023
 * @level UT
 * @scope Docker Isolationをメモリ代役へ置換し、実Docker・AI・保存領域へ接続しない。
 * @boundary この試験は実Desktopの成立根拠ではない。
 * @packageDocumentation
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import test, { mock } from "node:test";
import { types } from "node:util";
import { runInNewContext } from "node:vm";
import {
  captureIsolationSettings,
  type IsolationSettings,
} from "../../../src/docker-cli/environment.ts";
import type { BackendState } from "../../../src/docker-desktop/backend.ts";
import type { EngineObservation } from "../../../src/docker-desktop/engine.ts";
import type {
  RepairInput,
  RepairResult,
} from "../../../src/docker-desktop/repair-session.ts";
import type {
  RestartInput,
  RestartResult,
} from "../../../src/docker-desktop/restart.ts";
import type {
  DesktopCommandResult,
  EnvironmentStartRequest,
  EnvironmentStartResult,
} from "../../../src/docker-desktop/types.ts";

const ISOLATION_SETTINGS = Object.freeze({
  windowsDirectory: "C:\\Windows",
  userHomeDirectory: "C:\\Users\\test",
  desktop: Object.freeze({
    userDataDirectory: "C:\\Users\\test\\AppData\\Local",
  }),
});

/**
 * 固定一覧の実装を、元の子Processの代役で確認する。
 * @trace ERB-UT-023
 * @precondition versionはキャッシュから返せる。実Process・Dockerは起動しない。
 * @stimulus 遅い一覧、期限、取消、終了不明とpipeの有無。
 * @observation 発行argv、待機上限、終了確認、pipeの観測回数。
 * @oracle 一覧の正しい応答と元子の終了が揃うまでreadyにしない。
 * @cleanup メモリだけ。
 */
test("VMの起動確認は固定一覧だけを待ち、期限と元CLI終了を区別する", async () => {
  const source = readFileSync(
    new URL("../../../src/docker-desktop/engine.ts", import.meta.url),
    "utf8",
  );
  const begin = source.indexOf("export async function observeDockerEngine(");
  const end = source.indexOf("\n/**", begin);
  assert.ok(begin > 0 && end > begin);
  const body = stripTypeScriptTypes(source.slice(begin, end)).replace(
    "export async",
    "async",
  );
  let current = true;
  let calls: string[] = [];
  let observedPipe = "absent";
  let close = true;
  let reply: Promise<unknown>;
  let now = 0;
  const ready = {
    status: 0,
    signal: null,
    stdout: "",
    stderr: "",
    outputExceeded: false,
  };
  const observe = runInNewContext(`${body};observeDockerEngine`, {
    process: { platform: "win32" },
    performance: { now: () => now },
    observeTrustedDockerCli: () => ({ executablePath: "fixed-cli" }),
    verifyTrustedDockerCliSnapshot: () => calls.push("snapshot"),
    createDockerCliEnvironment: () => ({}),
    startOwnedWindowsProcess: (
      executable: string,
      argv: string[],
      _env: unknown,
      stdin: unknown,
    ) => {
      assert.equal(executable, "fixed-cli");
      assert.deepEqual(Array.from(argv), [
        "--host",
        "npipe:////./pipe/dockerDesktopLinuxEngine",
        "container",
        "ls",
        "--quiet",
        "--last",
        "1",
        "--no-trunc",
      ]);
      assert.equal(stdin, null);
      calls.push("list");
      return {
        wait: (milliseconds: number) => {
          calls.push(`wait:${milliseconds}`);
          return reply;
        },
      };
    },
    finishOwnedProcess: async () => {
      calls.push("close");
      return { closed: close };
    },
    observeDockerEnginePipe: () => {
      calls.push("pipe");
      return { state: observedPipe, cleanup: "confirmed" };
    },
  }) as (
    settings: IsolationSettings,
    signal: AbortSignal,
    remaining: () => number,
    live: () => boolean,
  ) => Promise<{ state: string; cleanup: string }>;
  const live = () => current;
  const defer = () => {
    let resolve!: (value: unknown) => void;
    const promise = new Promise<unknown>((done) => {
      resolve = done;
    });
    return { promise, resolve };
  };
  let signal = new AbortController();
  const delayed = defer();
  reply = delayed.promise;
  const pending = observe(
    ISOLATION_SETTINGS,
    signal.signal,
    () => 90_000,
    live,
  );
  assert.deepEqual(calls, ["list", "wait:30000"]);
  delayed.resolve(ready);
  assert.equal((await pending).state, "ready");
  assert.deepEqual(calls, ["list", "wait:30000", "close", "snapshot"]);

  calls = [];
  const expiredReply = defer();
  reply = expiredReply.promise;
  const lateReady = observe(
    ISOLATION_SETTINGS,
    signal.signal,
    () => 60_000,
    live,
  );
  now = 30_001;
  expiredReply.resolve(ready);
  assert.equal((await lateReady).state, "timed_out");
  assert.deepEqual(calls, ["list", "wait:30000", "close"]);
  now = 0;

  for (const example of [
    { result: null, cleanup: true, state: "timed_out", pipe: false },
    { result: ready, cleanup: false, state: "unknown", pipe: false },
    {
      result: { ...ready, status: 1 },
      cleanup: true,
      state: "known_unavailable",
      pipe: true,
    },
    {
      result: { ...ready, status: 1, signal: "SIGTERM" },
      cleanup: true,
      state: "unknown",
      pipe: false,
    },
    {
      result: { ...ready, status: 1 },
      cleanup: true,
      state: "unknown",
      pipe: true,
      observedPipe: "present",
    },
  ]) {
    calls = [];
    close = example.cleanup;
    observedPipe = example.observedPipe ?? "absent";
    reply = Promise.resolve(example.result);
    const observation = await observe(
      ISOLATION_SETTINGS,
      signal.signal,
      () => 5_000,
      live,
    );
    assert.equal(observation.state, example.state);
    assert.equal(
      observation.cleanup,
      example.cleanup ? "confirmed" : "unknown",
    );
    assert.deepEqual(calls.slice(0, 3), ["list", "wait:5000", "close"]);
    assert.equal(calls.includes("pipe"), example.pipe);
  }

  for (const cancel of [true, false]) {
    calls = [];
    signal = new AbortController();
    const late = defer();
    reply = late.promise;
    const pending = observe(
      ISOLATION_SETTINGS,
      signal.signal,
      () => 90_000,
      live,
    );
    if (cancel) signal.abort();
    else current = false;
    late.resolve(ready);
    assert.equal((await pending).state, "unknown");
    assert.deepEqual(calls, ["list", "wait:30000", "close"]);
  }
  calls = [];
  let remaining = 50;
  const expiredBeforeSpawn = await observe(
    ISOLATION_SETTINGS,
    signal.signal,
    () => remaining,
    () => {
      remaining = 0;
      return true;
    },
  );
  assert.equal(expiredBeforeSpawn.state, "timed_out");
  assert.deepEqual(calls, []);
});

/**
 * @trace ERB-UT-023
 * @precondition 通常起動の実本文をメモリ内で実行する。時刻・Desktop・Engineは有限代役。
 * @stimulus 三値観測、一回起動、取消、失効、期限と終了失敗。
 * @observation 発行順、元Ownerのclose、終了値と後続Effect。
 * @oracle 停止確定時だけ一度start。不明・取消・終了未確認はreadyへ昇格しない。
 * @cleanup メモリのみ。実Process・Docker・Filesystem書込みなし。
 */
test("通常起動は停止確認・一回発行・Engine応答・終了を別々に保証する", async () => {
  const source = readFileSync(
    new URL("../../../src/docker-desktop/operations.ts", import.meta.url),
    "utf8",
  );
  const begin = source.indexOf("async function startDockerEnvironmentUsing(");
  const end = source.indexOf("\n/**", begin);
  assert.ok(begin > 0 && end > begin);
  const body = stripTypeScriptTypes(source.slice(begin, end));
  const run = runInNewContext(`${body};startDockerEnvironmentUsing`, {
    types,
    AbortSignal,
  }) as (
    input: EnvironmentStartRequest,
    dependencies: unknown,
  ) => Promise<EnvironmentStartResult>;
  let timeAtBoundary = 0;
  const expiredDuringCheck = await run(
    {
      signal: new AbortController().signal,
      verifyBoundary: () => {
        timeAtBoundary = 90_000;
        return true;
      },
    },
    { observe: () => assert.fail("期限後の発行"), now: () => timeAtBoundary },
  );
  assert.equal(expiredDuringCheck.reason, "docker_environment_start_timeout");
  for (const ready of [true, false]) {
    const controller = new AbortController();
    let report!: (value: { state: string; cleanup: string }) => void;
    const response = new Promise((resolve) => {
      report = resolve;
    });
    let finished = false;
    const result = run(
      { signal: controller.signal, verifyBoundary: () => true },
      {
        observe: () => response,
        acquire: () => assert.fail("VMの応答を待つ間はDesktopを起動しない"),
        now: () => 0,
      },
    ).then((value) => {
      finished = true;
      return value;
    });
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(finished, false);
    report({ state: ready ? "ready" : "timed_out", cleanup: "confirmed" });
    const observed = await result;
    assert.equal(observed.status, ready ? "ready" : "blocked");
    assert.equal(
      observed.reason,
      ready ? "docker_environment_ready" : "docker_environment_start_timeout",
    );
    assert.equal(observed.requestState, "not_issued");
  }
  async function scenario(
    options: {
      initial?: EngineObservation["state"];
      status?: DesktopCommandResult["status"];
      issued?: boolean | null;
      startCleanup?: boolean;
      close?: boolean;
      timeout?: boolean;
      abort?: boolean;
      revoke?: boolean;
      observationCleanup?: boolean;
      acquisitionCleanup?: boolean;
      startCompleted?: boolean;
      closeThrows?: boolean;
    } = {},
  ) {
    const controller = new AbortController();
    const calls: string[] = [];
    let observations = 0,
      time = 0,
      live = true;
    const result = await run(
      { signal: controller.signal, verifyBoundary: () => live },
      {
        acquire: () => {
          calls.push("acquire");
          return {
            cleanupConfirmed: options.acquisitionCleanup ?? true,
            operations: {
              verify: () => live,
              command: async (action: string) => {
                calls.push(action);
                if (action === "start") {
                  if (options.revoke) live = false;
                  return {
                    issued:
                      options.issued === undefined ? true : options.issued,
                    completed: options.startCompleted ?? true,
                    cleanupConfirmed: options.startCleanup ?? true,
                    status: "unknown",
                  };
                }
                return {
                  issued: true,
                  completed: true,
                  cleanupConfirmed: true,
                  status: options.status ?? "stopped",
                };
              },
              close: async () => {
                calls.push("close");
                if (options.closeThrows) throw Error("close");
                return options.close ?? true;
              },
            },
          };
        },
        observe: () => {
          observations++;
          return {
            state:
              observations === 1
                ? (options.initial ?? "known_unavailable")
                : observations === 2 || options.timeout || options.abort
                  ? "known_unavailable"
                  : "ready",
            cleanup:
              options.observationCleanup === false ? "unknown" : "confirmed",
          };
        },
        now: () => time,
        wait: async (_signal: AbortSignal, milliseconds: number) => {
          time += options.timeout ? 90_000 : milliseconds;
          if (options.abort) controller.abort();
        },
      },
    );
    return { result, calls };
  }
  for (const initial of ["ready", "known_unavailable", "unknown"] as const) {
    for (const status of ["running", "stopped", "unknown"] as const) {
      const { result, calls } = await scenario({ initial, status });
      assert.equal(
        calls.filter((x) => x === "start").length,
        initial === "known_unavailable" && status === "stopped" ? 1 : 0,
      );
      assert.equal(
        result.status,
        initial === "unknown" ||
          (initial === "known_unavailable" && status === "unknown")
          ? "blocked"
          : "ready",
      );
      assert.equal(calls.includes("close"), initial === "known_unavailable");
      assert.equal(calls.includes("stop"), false);
    }
  }
  for (const issued of [false, null] as const) {
    const { result, calls } = await scenario({ issued });
    assert.equal(result.status, "blocked");
    assert.equal(
      result.requestState,
      issued === false ? "not_issued" : "unknown",
    );
    assert.equal(calls.at(-1), "close");
  }
  for (const options of [
    { initial: "ready" as const, observationCleanup: false },
    { acquisitionCleanup: false },
    { startCompleted: false },
    { closeThrows: true },
  ]) {
    const { result, calls } = await scenario(options);
    assert.equal(result.status, "blocked");
    if (options.observationCleanup === false) {
      assert.equal(result.engineReady, true);
      assert.deepEqual(calls, []);
    } else assert.equal(calls.filter((x) => x === "close").length, 1);
    if (options.startCompleted === false)
      assert.equal(result.requestState, "issued");
    else assert.equal(result.cleanupConfirmed, false);
  }
  for (const options of [
    { startCleanup: false },
    { close: false },
    { timeout: true },
    { abort: true },
    { revoke: true },
  ]) {
    const { result, calls } = await scenario(options);
    assert.equal(result.status, "blocked");
    assert.equal(calls.at(-1), "close");
    assert.equal(result.requestState, "issued");
    if (options.startCleanup === false || options.close === false)
      assert.equal(result.cleanupConfirmed, false);
  }
  let effects = 0;
  const dependencies = {
    now: () => 0,
    observe: () => {
      effects++;
      throw Error("no observation");
    },
  };
  const controller = new AbortController();
  controller.abort();
  assert.equal(
    (
      await run(
        { signal: controller.signal, verifyBoundary: () => true },
        dependencies,
      )
    ).status,
    "blocked",
  );
  const getter = Object.defineProperty({}, "signal", {
    get() {
      effects++;
      throw Error("getter");
    },
  });
  assert.equal(
    (await run(getter as EnvironmentStartRequest, dependencies)).status,
    "blocked",
  );
  assert.equal(effects, 0);
});

/**
 * Desktopを選ばない共通設定から、修復の外部Effectが始まらないことを確認する。
 * @trace ERB-UT-023
 * @precondition 実Sourceの入口だけをメモリ内へ取り出す。
 * @stimulus Desktop設定なしの修復要求。
 * @observation 既存内部Runnerへの到達数と拒否理由。
 * @oracle 拒否はRunner・Artifact・Native取得より前。
 * @cleanup メモリだけ。実Process・Filesystem書込みなし。
 */
test("Desktop未設定の修復は内部取得前に拒否する", async () => {
  const source = readFileSync(
    new URL("../../../src/docker-desktop/repair-session.ts", import.meta.url),
    "utf8",
  );
  const begin = source.indexOf("export async function runRepairSession(");
  const end = source.indexOf("\n/**", begin);
  assert.ok(begin > 0 && end > begin);
  const body = stripTypeScriptTypes(source.slice(begin, end)).replace(
    "export async function",
    "async function",
  );
  let effects = 0;
  const run = runInNewContext(`${body};runRepairSession`, {
    captureIsolationSettings,
    runRepairSessionWithDependencies: () => {
      effects++;
      throw Error("must not acquire");
    },
  }) as (input: unknown, settings: IsolationSettings) => Promise<unknown>;
  await assert.rejects(
    run(
      {},
      {
        windowsDirectory: "C:\\Windows",
        userHomeDirectory: "C:\\Users\\test",
      },
    ),
    /docker_desktop_settings_unavailable/u,
  );
  assert.equal(effects, 0);
});

/**
 * @trace ERB-UT-023
 * @precondition 公開資源入口の実本文をメモリで実行する。
 * @stimulus Directory観測・回収に同じ設定を渡す。
 * @observation 下位へ届く入力と設定の参照。
 * @oracle 再入場にも設定が無変換で届く。実I/Oなし。
 * @cleanup メモリだけ。
 */
test("Directoryの公開資源入口は明示Desktop設定を再入場へ搬送する", () => {
  for (const [file, name, lower] of [
    ["cleanup/resources.ts", "inspectIsolation", "observeRepairDirectories"],
    ["execution/operations.ts", "cleanupIsolation", "cleanupRepairDirectory"],
  ] as const) {
    const source = readFileSync(
      new URL(`../../../src/${file}`, import.meta.url),
      "utf8",
    );
    const begin = source.indexOf(`export function ${name}(`);
    const next = source.indexOf("\n/**", begin);
    assert.ok(begin >= 0);
    const body = stripTypeScriptTypes(
      source.slice(begin, next < 0 ? undefined : next),
    ).replaceAll("export function", "function");
    const input = {};
    const result = {};
    let calls = 0;
    const run = runInNewContext(`${body};${name}`, {
      types: { isProxy: () => false },
      [lower]: (received: unknown, settings: unknown) => {
        calls++;
        assert.equal(received, input);
        assert.equal(settings, ISOLATION_SETTINGS);
        return result;
      },
    }) as (request: unknown, settings: IsolationSettings) => unknown;
    assert.equal(
      run({ kind: "docker_runtime_directory", input }, ISOLATION_SETTINGS),
      result,
    );
    assert.equal(calls, 1);
  }
});

/**
 * @responsibility Desktop待機中に元設定を変更しても、受付時の共通所在・Desktop所在が固定されることを反証する。
 * @trace ERB-UT-023
 * @precondition 下位入口はメモリ代役。Native・Dockerを起動しない。
 * @stimulus 受付後・Machine構築前に元設定を変更する。
 * @observation Machineへ渡ったコピーとPromiseの元結果。
 * @oracle 共通所在・Desktop所在と凍結状態は受付時のまま。実Desktop操作の成立を主張しない。
 * @cleanup メモリだけ。
 */
test("Desktop操作は非同期待機前に共通所在とDesktop所在を固定する", async () => {
  const source = readFileSync(
    new URL("../../../src/docker-desktop/restart.ts", import.meta.url),
    "utf8",
  );
  const begin = source.indexOf("export function restartDesktop(");
  const end = source.indexOf("\n/**", begin);
  assert.ok(begin > 0 && end > begin);
  const body = stripTypeScriptTypes(source.slice(begin, end))
    .replace("export function", "function")
    .replaceAll("import.meta.url", JSON.stringify(import.meta.url));
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let received: IsolationSettings | null = null;
  const result = Object.freeze({ marker: "synthetic" });
  const restart = runInNewContext(`${body};restartDesktop`, {
    process: { platform: "win32" },
    captureIsolationSettings,
    createDockerRestartMachine: (settings: IsolationSettings) => {
      received = settings;
      return {};
    },
    restartDesktopForVerification: async (
      _input: unknown,
      dependencies: { createMachine: (...args: unknown[]) => unknown },
    ) => {
      await gate;
      dependencies.createMachine({}, () => true, new AbortController().signal);
      return result;
    },
  }) as (input: unknown, settings: IsolationSettings) => Promise<unknown>;
  const settings = {
    windowsDirectory: "C:\\Windows",
    userHomeDirectory: "C:\\Users\\test",
    desktop: { userDataDirectory: "C:\\Users\\test\\AppData\\Local" },
  };
  const pending = restart({}, settings);
  settings.windowsDirectory = "Z:\\changed";
  settings.userHomeDirectory = "Z:\\changed-home";
  settings.desktop.userDataDirectory = "Z:\\changed-data";
  release();
  assert.equal(await pending, result);
  assert.deepEqual(received, ISOLATION_SETTINGS);
  assert.ok(Object.isFrozen(received));
  assert.notEqual(received, settings);
  assert.ok(Object.isFrozen((received as IsolationSettings | null)?.desktop));
  assert.throws(
    () =>
      restart(
        {},
        {
          windowsDirectory: "C:\\Windows",
          userHomeDirectory: "C:\\Users\\test",
        },
      ),
    /docker_desktop_settings_unavailable/u,
  );
});

/**
 * 診断と再起動を同じ有限下位代役で区別する。
 * @responsibility 診断からの再起動0と再起動の無変換委譲を確認する。
 * @trace ERB-UT-023
 * @precondition 実APIをimportする前にDIを代役へ置換する。
 * @stimulus 全観測分類、cleanup不明、正常・取消・保存失敗の要求。
 * @observation 呼出し順、元入力・Promise・結果、例外の参照。
 * @oracle unknown・delivery・Signal・通知を補完・再構築しない。
 * @cleanup module mockを解除する。外部資源は作らない。
 * @boundary この試験は実Desktopの成立根拠ではない。
 */
test("環境診断は読取りのみ、再起動は元要求と元Promiseをそのまま委譲する", async () => {
  const calls: string[] = [];
  let backend: BackendState = "unknown";
  let engine: EngineObservation = {
    state: "unknown",
    cleanup: "unknown",
  };
  let supplied: RestartInput | null = null;
  const result: RestartResult = Object.freeze({
    requestId: "synthetic-request",
    status: "blocked",
    reason: "synthetic_unknown",
    request: "unknown",
    primaryFailure: "synthetic_unknown",
    stopFailure: null,
    startFailure: null,
    cleanupFailure: "docker_restart_cleanup_unconfirmed",
    cleanupConfirmed: false,
    restartCompleted: false,
    effectOutcomeUnknown: true,
    startupElapsedMs: null,
    delivery: "unknown",
  });
  const pending = Promise.resolve(result);
  const repairResult: RepairResult = Object.freeze({
    preparation: "boundary_unavailable",
    machine: null,
    lifecycle: null,
    checkpoint: null,
    finalCheckpointConfirmed: false,
  });
  const repaired = Promise.resolve(repairResult);
  let repairSupplied: RepairInput | null = null;
  const failure = new Error("synthetic_save_refused");
  let reject = false;
  const isolation = [
    mock.module("../../../src/docker-desktop/backend.ts", {
      namedExports: {
        observeBackendState: () => {
          calls.push("backend");
          return backend;
        },
      },
    }),
    mock.module("../../../src/docker-desktop/engine.ts", {
      namedExports: {
        observeDockerEngine: () => assert.fail("診断はVMを起こさない"),
        inspectDockerEngine: () => {
          calls.push("engine");
          return engine;
        },
      },
    }),
    mock.module("../../../src/docker-desktop/restart.ts", {
      namedExports: {
        restartDesktop: (input: RestartInput) => {
          calls.push("restart");
          supplied = input;
          return reject ? Promise.reject(failure) : pending;
        },
      },
    }),
    mock.module("../../../src/docker-desktop/repair-session.ts", {
      namedExports: {
        runRepairSession: (input: RepairInput) => {
          calls.push("repair");
          repairSupplied = input;
          return reject ? Promise.reject(failure) : repaired;
        },
      },
    }),
  ];
  try {
    const api = await import("../../../src/docker-desktop/operations.ts");
    for (const state of ["running", "stopped", "unknown"] as const) {
      backend = state;
      for (const observed of [
        "ready",
        "known_unavailable",
        "unknown",
      ] as const) {
        for (const cleanup of ["confirmed", "unknown"] as const) {
          calls.length = 0;
          engine = Object.freeze({ state: observed, cleanup });
          const observedResult =
            api.inspectDockerEnvironment(ISOLATION_SETTINGS);
          assert.equal(observedResult.backend, backend);
          assert.equal(observedResult.engine, engine);
          assert.ok(Object.isFrozen(observedResult));
          assert.deepEqual(calls, ["backend", "engine"]);
        }
      }
    }
    const before = calls.length;
    for (const invalid of [
      undefined,
      null,
      1,
      "restart",
      new Proxy(
        {},
        {
          get: () => {
            throw Error("unexpected_proxy_read");
          },
        },
      ),
      {},
      { mode: "other", input: {} },
      { mode: "repair" },
      { mode: "restart", input: {}, extra: true },
      {
        get mode() {
          throw Error("getter");
        },
        input: {},
      },
    ]) {
      assert.throws(
        () =>
          api.restartDockerEnvironment(invalid as never, ISOLATION_SETTINGS),
        /docker_environment_mode_invalid/,
      );
    }
    assert.equal(calls.length, before);
    const controller = new AbortController();
    const request: RestartInput = Object.freeze({
      requestId: result.requestId,
      signal: controller.signal,
      verifyBoundary: () => false,
      onRequesting: () => {
        throw failure;
      },
      onEvent: () => undefined,
    });
    assert.equal(
      api.restartDockerEnvironment(
        { mode: "restart", input: request },
        ISOLATION_SETTINGS,
      ),
      pending,
    );
    assert.equal(supplied, request);
    assert.equal(await pending, result);
    controller.abort();
    assert.equal(
      api.restartDockerEnvironment(
        { mode: "restart", input: request },
        ISOLATION_SETTINGS,
      ),
      pending,
    );
    assert.equal(supplied, request);
    assert.equal(request.signal.aborted, true);
    reject = true;
    await assert.rejects(
      api.restartDockerEnvironment(
        { mode: "restart", input: request },
        ISOLATION_SETTINGS,
      ),
      (error) => error === failure,
    );
    assert.equal(supplied, request);
    reject = false;
    const repair: RepairInput = Object.freeze({
      operationNonce: "a".repeat(64),
      signal: controller.signal,
      resume: null,
      canIssueEffect: () => false,
      onPrepared: () => undefined,
      onCheckpoint: () => undefined,
    });
    const beforeRepair = calls.length;
    assert.equal(
      api.restartDockerEnvironment(
        { mode: "repair", input: repair },
        ISOLATION_SETTINGS,
      ),
      repaired,
    );
    assert.equal(repairSupplied, repair);
    assert.equal(repair.signal.aborted, true);
    assert.equal(await repaired, repairResult);
    assert.deepEqual(calls.slice(beforeRepair), ["repair"]);
    reject = true;
    await assert.rejects(
      api.restartDockerEnvironment(
        { mode: "repair", input: repair },
        ISOLATION_SETTINGS,
      ),
      (error) => error === failure,
    );
    assert.equal(repairSupplied, repair);
  } finally {
    for (const lower of isolation) lower.restore();
  }
});
