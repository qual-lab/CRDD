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
import fs from "node:fs";
import test, { mock, type TestContext } from "node:test";
import type {
  DirectoryResourceCleanupTarget,
  DirectoryResourceInspectionTarget,
} from "../../../src/cleanup/types.ts";
import type { IsolationSettings } from "../../../src/docker-cli/environment.ts";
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
} from "../../../src/docker-desktop/types.ts";
import { createRepairMachineFixture } from "../../support/repair-machine.ts";

const ISOLATION_SETTINGS = Object.freeze({
  windowsDirectory: "C:\\Windows",
  userHomeDirectory: "C:\\Users\\test",
  desktop: Object.freeze({
    userDataDirectory: "C:\\Users\\test\\AppData\\Local",
  }),
});

/** Windowsの分岐だけを選び、試験終了時に元の実行環境表示へ戻す。 */
function selectWindowsFixture(t: TestContext) {
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  assert.ok(platform);
  t.after(() => {
    Object.defineProperty(process, "platform", platform);
  });
  Object.defineProperty(process, "platform", { ...platform, value: "win32" });
}

/**
 * 固定一覧の実装を、元の子Processの代役で確認する。
 * @trace ERB-UT-023
 * @precondition versionはキャッシュから返せる。実Process・Dockerは起動しない。
 * @stimulus 遅い一覧、期限、取消、終了不明とpipeの有無。
 * @observation 発行argv、待機上限、終了確認、pipeの観測回数。
 * @oracle 一覧の正しい応答と元子の終了が揃うまでreadyにしない。
 * @cleanup モジュールの代役とOS表示を復元する。
 */
test("Dockerの起動観測は固定一覧だけを待ち、期限と元CLI終了を区別する", async (t) => {
  let current = true;
  let calls: string[] = [];
  let observedPipe = "absent";
  let close = true;
  let reply: Promise<unknown>;
  let closing: Promise<unknown> | undefined;
  let now = 0;
  let synchronousSpawns = 0;
  const ready = {
    status: 0,
    signal: null,
    stdout: "",
    stderr: "",
    outputExceeded: false,
  };
  const cli = Object.freeze({ executablePath: "C:\\fixture\\docker.exe" });
  t.mock.module("node:child_process", {
    namedExports: {
      spawnSync: () => {
        synchronousSpawns++;
        throw new Error("固定一覧は同期診断を発行しない");
      },
    },
  });
  t.mock.module(import.meta.resolve("../../../src/docker-cli/trust.ts"), {
    namedExports: {
      observeTrustedDockerCli: () => cli,
      verifyTrustedDockerCliSnapshot: (snapshot: unknown) => {
        assert.equal(snapshot, cli);
        calls.push("snapshot");
      },
    },
  });
  const child = {
    wait: (milliseconds: number) => {
      calls.push(`wait:${milliseconds}`);
      return reply;
    },
  };
  t.mock.module(import.meta.resolve("../../../src/process/start.ts"), {
    namedExports: {
      startOwnedProcess: (
        executable: string,
        argv: string[],
        _env: unknown,
        stdin: unknown,
        options: { workingDirectory?: string } | undefined,
      ) => {
        assert.equal(executable, "C:\\fixture\\docker.exe");
        assert.deepEqual(argv, [
          "--host",
          "npipe:////./pipe/dockerDesktopLinuxEngine",
          "--config",
          "C:\\fixture\\crdd-no-docker-config",
          "container",
          "ls",
          "--quiet",
          "--last",
          "1",
          "--no-trunc",
        ]);
        assert.equal(stdin, null);
        assert.equal(options?.workingDirectory, "C:\\Windows\\System32");
        calls.push("list");
        return child;
      },
      finishOwnedProcess: async (received: unknown) => {
        assert.equal(received, child);
        calls.push("close");
        await closing;
        return { closed: close };
      },
    },
  });
  const moduleUrl = new URL(
    "../../../src/docker-desktop/engine.ts?startup-observation",
    import.meta.url,
  );
  const { observeDockerEngine } = (await import(
    moduleUrl.href
  )) as typeof import("../../../src/docker-desktop/engine.ts");
  selectWindowsFixture(t);
  t.mock.method(performance, "now", () => now);
  t.mock.method(fs, "openSync", (file: fs.PathLike, flags: string) => {
    assert.equal(file, "\\\\.\\pipe\\dockerDesktopLinuxEngine");
    assert.equal(flags, "r+");
    calls.push("pipe");
    if (observedPipe === "absent")
      throw Object.assign(new Error("absent"), { code: "ENOENT" });
    return 41;
  });
  t.mock.method(fs, "closeSync", (handle: number) => {
    assert.equal(handle, 41);
    calls.push("close-pipe");
  });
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
  const closeGate = defer();
  reply = delayed.promise;
  closing = closeGate.promise;
  let finished = false;
  const pending = observeDockerEngine(
    ISOLATION_SETTINGS,
    signal.signal,
    () => 90_000,
    live,
  ).then((result) => {
    finished = true;
    return result;
  });
  try {
    assert.deepEqual(calls, ["list", "wait:30000"]);
    assert.equal(finished, false);
    delayed.resolve(ready);
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.deepEqual(calls, ["list", "wait:30000", "close"]);
    assert.equal(finished, false);
  } finally {
    delayed.resolve(ready);
    closeGate.resolve(undefined);
    closing = undefined;
  }
  assert.equal((await pending).state, "ready");
  assert.deepEqual(calls, ["list", "wait:30000", "close", "snapshot"]);

  calls = [];
  const expiredReply = defer();
  reply = expiredReply.promise;
  const lateReady = observeDockerEngine(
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
    const observation = await observeDockerEngine(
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
    assert.equal(
      calls.includes("close-pipe"),
      example.observedPipe === "present",
    );
  }

  for (const cancel of [true, false]) {
    calls = [];
    signal = new AbortController();
    const late = defer();
    reply = late.promise;
    const pending = observeDockerEngine(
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
  const expiredBeforeSpawn = await observeDockerEngine(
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
  assert.equal(synchronousSpawns, 0);
});

/**
 * @trace ERB-UT-023
 * @precondition 通常起動の入口へ時計・待機・Desktop・Engineの有限代役を接続する。
 * @stimulus 三値観測、一回起動、取消、失効、期限と終了失敗。
 * @observation 発行順、元Ownerのclose、終了値と後続Effect。
 * @oracle 停止確定時だけ一度start。不明・取消・終了未確認はreadyへ昇格しない。
 * @cleanup モジュールの代役とOS表示を復元する。実Process・Filesystem書込みなし。
 */
test("通常起動は停止確認・一回発行・Engine応答・終了を別々に保証する", async (t) => {
  type StartupBoundaries = {
    acquire?: () => unknown;
    observe: () => unknown;
    now: () => number;
    wait?: (signal: AbortSignal, milliseconds: number) => Promise<void>;
  };
  let boundaries: StartupBoundaries | null = null;
  const unexpected: string[] = [];
  const rejectUnexpectedEffect = (operation: string): never => {
    unexpected.push(operation);
    throw new Error(operation);
  };
  t.mock.module(import.meta.resolve("../../../src/docker-desktop/engine.ts"), {
    namedExports: {
      inspectDockerEngine: () => rejectUnexpectedEffect("起動中の受動診断"),
      observeDockerEngine: async () => {
        assert.ok(boundaries);
        return boundaries.observe();
      },
    },
  });
  t.mock.module(import.meta.resolve("../../../src/docker-desktop/command.ts"), {
    namedExports: {
      acquireDesktopOperations: () => {
        if (!boundaries?.acquire)
          return rejectUnexpectedEffect("予定外のDesktop取得");
        return boundaries.acquire();
      },
    },
  });
  t.mock.module(import.meta.resolve("../../../src/docker-desktop/backend.ts"), {
    namedExports: {
      observeBackendState: () =>
        rejectUnexpectedEffect("通常起動からのBackend直接観測"),
    },
  });
  t.mock.module(import.meta.resolve("../../../src/docker-desktop/restart.ts"), {
    namedExports: {
      restartDesktop: () => rejectUnexpectedEffect("通常起動からの再起動"),
    },
  });
  t.mock.module(
    import.meta.resolve("../../../src/docker-desktop/repair-session.ts"),
    {
      namedExports: {
        runRepairSession: () => rejectUnexpectedEffect("通常起動からの修復"),
      },
    },
  );
  t.mock.module("node:timers/promises", {
    namedExports: {
      setTimeout: async (
        milliseconds: number,
        value: unknown,
        options: { signal: AbortSignal },
      ) => {
        assert.equal(value, undefined);
        if (!boundaries?.wait)
          return rejectUnexpectedEffect("予定外の再観測待機");
        await boundaries.wait(options.signal, milliseconds);
      },
    },
  });
  const moduleUrl = new URL(
    "../../../src/docker-desktop/operations.ts?startup-contract",
    import.meta.url,
  );
  const { startDockerEnvironment } = (await import(
    moduleUrl.href
  )) as typeof import("../../../src/docker-desktop/operations.ts");
  selectWindowsFixture(t);
  t.mock.method(performance, "now", () => {
    assert.ok(boundaries);
    return boundaries.now();
  });
  const run = async (
    input: EnvironmentStartRequest,
    value: StartupBoundaries,
  ) => {
    assert.equal(boundaries, null);
    boundaries = value;
    try {
      return await startDockerEnvironment(input, ISOLATION_SETTINGS);
    } finally {
      boundaries = null;
      // 本体は技術境界の例外を分類するため、禁止処置の未到達を外側で確認する。
      assert.deepEqual(unexpected, []);
    }
  };
  let timeAtBoundary = 0;
  const expiredDuringCheck = await run(
    {
      signal: new AbortController().signal,
      verifyBoundary: () => {
        timeAtBoundary = 90_000;
        return true;
      },
    },
    {
      observe: () => rejectUnexpectedEffect("期限後のEngine観測"),
      now: () => timeAtBoundary,
    },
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
        acquire: () => rejectUnexpectedEffect("Engine応答待機中のDesktop取得"),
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
      unavailablePolls?: number;
    } = {},
  ) {
    const controller = new AbortController();
    const calls: string[] = [];
    const waits: number[] = [];
    const timeline: string[] = [];
    let observations = 0,
      time = 0,
      live = true;
    const result = await run(
      { signal: controller.signal, verifyBoundary: () => live },
      {
        acquire: () => {
          calls.push("acquire");
          timeline.push("acquire");
          return {
            cleanupConfirmed: options.acquisitionCleanup ?? true,
            operations: {
              verify: () => live,
              command: async (action: string) => {
                calls.push(action);
                timeline.push(action);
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
                timeline.push("close");
                if (options.closeThrows) throw Error("close");
                return options.close ?? true;
              },
            },
          };
        },
        observe: () => {
          observations++;
          timeline.push("observe");
          return {
            state:
              observations === 1
                ? (options.initial ?? "known_unavailable")
                : observations <= 2 + (options.unavailablePolls ?? 0) ||
                    options.timeout ||
                    options.abort
                  ? "known_unavailable"
                  : "ready",
            cleanup:
              options.observationCleanup === false ? "unknown" : "confirmed",
          };
        },
        now: () => time,
        wait: async (_signal: AbortSignal, milliseconds: number) => {
          waits.push(milliseconds);
          timeline.push(`wait:${milliseconds}`);
          time += options.timeout ? 90_000 : milliseconds;
          if (options.abort) controller.abort();
        },
      },
    );
    return { result, calls, waits, timeline };
  }
  const delayedStartup = await scenario({ unavailablePolls: 2 });
  assert.equal(delayedStartup.result.status, "ready");
  assert.equal(delayedStartup.result.requestState, "issued");
  assert.deepEqual(delayedStartup.timeline, [
    "observe",
    "acquire",
    "status",
    "observe",
    "start",
    "observe",
    "wait:2000",
    "observe",
    "wait:2000",
    "observe",
    "close",
  ]);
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
    const { result, calls, waits } = await scenario(options);
    assert.equal(result.status, "blocked");
    assert.equal(calls.at(-1), "close");
    assert.equal(result.requestState, "issued");
    if (options.timeout || options.abort) assert.deepEqual(waits, [2_000]);
    if (options.timeout)
      assert.equal(result.reason, "docker_environment_start_timeout");
    if (options.abort)
      assert.equal(result.reason, "docker_environment_start_cancelled");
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
 * Desktop未設定の修復要求が、下位の操作資源を取得しないことを確認する。
 * @trace ERB-UT-023
 * @precondition 実修復入口に取得の代役だけを接続する。
 * @stimulus Desktop設定を含まない共通設定。
 * @observation 拒否理由と取得の回数。
 * @oracle 要求の処理・取得に入らず設定不足として拒否する。
 * @cleanup モジュールの代役とOS表示を復元する。
 */
test("Desktop未設定の修復は内部取得前に拒否する", async (t) => {
  let effects = 0;
  t.mock.module(import.meta.resolve("../../../src/docker-desktop/command.ts"), {
    namedExports: {
      acquireDesktopOperations: () => {
        effects++;
        return { operations: null, cleanupConfirmed: true };
      },
    },
  });
  const moduleUrl = new URL(
    "../../../src/docker-desktop/repair-session.ts?desktop-required",
    import.meta.url,
  );
  const { runRepairSession } = (await import(
    moduleUrl.href
  )) as typeof import("../../../src/docker-desktop/repair-session.ts");
  selectWindowsFixture(t);
  const input: RepairInput = {
    operationNonce: "a".repeat(64),
    signal: new AbortController().signal,
    resume: null,
    canIssueEffect: () => true,
    onPrepared: () => assert.fail("操作資源なしの準備通知"),
    onCheckpoint: () => assert.fail("操作資源なしの保存通知"),
  };
  await assert.rejects(
    runRepairSession(input, {
      windowsDirectory: "C:\\Windows",
      userHomeDirectory: "C:\\Users\\test",
    }),
    /docker_desktop_settings_unavailable/u,
  );
  assert.equal(effects, 0);
  const configured = await runRepairSession(input, ISOLATION_SETTINGS);
  assert.equal(effects, 1);
  assert.equal(configured.lifecycle?.failure, "operations_unavailable");
  assert.equal(configured.lifecycle.cleanupConfirmed, true);
  assert.equal(configured.finalCheckpointConfirmed, false);
});

/**
 * @trace ERB-UT-023
 * @precondition 公開資源入口のDirectory分岐だけを差し替える。
 * @stimulus Directory観測・回収に同じ設定を渡す。
 * @observation 下位へ届く入力と設定の参照、元結果と元Promise。
 * @oracle 観測・再入場の両方に設定が無変換で届く。
 * @cleanup モジュールの代役を復元し、外部の領域は作らない。
 */
test("Directoryの公開資源入口は明示Desktop設定を再入場へ搬送する", async (t) => {
  const { checkpoint, signal, canIssueEffect } = createRepairMachineFixture(
    4,
    true,
  ).input;
  const operationNonce = "a".repeat(64);
  const inspection: DirectoryResourceInspectionTarget = {
    kind: "docker_runtime_directory",
    input: Object.freeze({
      operationNonce,
      checkpoint,
      signal,
      canObserve: () => true,
    }),
  };
  const disposal: DirectoryResourceCleanupTarget = {
    kind: "docker_runtime_directory",
    input: Object.freeze({
      operationNonce,
      checkpoint,
      signal,
      purpose: "primary",
      canIssueEffect,
    }),
  };
  const observed = Object.freeze({
    primary: null,
    failed: null,
    auxiliary: null,
  });
  const cleaned = Promise.resolve(
    Object.freeze({ request: "not_issued", absence: "unknown" }),
  );
  const calls: Array<readonly [string, unknown, unknown]> = [];
  t.mock.module(
    import.meta.resolve("../../../src/docker-desktop/repair-session.ts"),
    {
      namedExports: {
        observeRepairDirectories: (request: unknown, settings: unknown) => {
          calls.push(["inspect", request, settings]);
          return observed;
        },
        cleanupRepairDirectory: (request: unknown, settings: unknown) => {
          calls.push(["cleanup", request, settings]);
          return cleaned;
        },
      },
    },
  );
  const inspectUrl = new URL(
    "../../../src/cleanup/resources.ts?directory-dispatch",
    import.meta.url,
  );
  const { inspectIsolation } = (await import(
    inspectUrl.href
  )) as typeof import("../../../src/cleanup/resources.ts");
  const cleanupUrl = new URL(
    "../../../src/execution/operations.ts?directory-dispatch",
    import.meta.url,
  );
  const { cleanupIsolation } = (await import(
    cleanupUrl.href
  )) as typeof import("../../../src/execution/operations.ts");
  assert.equal(inspectIsolation(inspection, ISOLATION_SETTINGS), observed);
  assert.equal(cleanupIsolation(disposal, ISOLATION_SETTINGS), cleaned);
  assert.deepEqual(
    calls.map(([name]) => name),
    ["inspect", "cleanup"],
  );
  for (const [name, received, settings] of calls) {
    assert.equal(
      received,
      name === "inspect" ? inspection.input : disposal.input,
    );
    assert.equal(settings, ISOLATION_SETTINGS);
  }
});

/**
 * @responsibility Desktop待機中に元設定を変更しても、受付時の共通所在・Desktop所在が固定されることを反証する。
 * @trace ERB-UT-023
 * @precondition 下位入口はメモリ代役。Native・Dockerを起動しない。
 * @stimulus 受付後・Machine構築前に元設定を変更する。
 * @observation 取得・Machineへ渡ったコピー、待機中の未発行と終了順。
 * @oracle 共通所在・Desktop所在と凍結状態は受付時のまま。実Desktop操作の成立を主張しない。
 * @cleanup モジュールの代役とOS表示を復元する。
 */
test("Desktop操作は非同期待機前に共通所在とDesktop所在を固定する", async (t) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const received: IsolationSettings[] = [];
  const calls: string[] = [];
  const desktop = {
    verify: () => true,
    command: () => assert.fail("固定下位の代役を通さない操作"),
    close: () => assert.fail("Machineの終了を飛ばさない"),
  };
  t.mock.module(import.meta.resolve("../../../src/docker-desktop/command.ts"), {
    namedExports: {
      acquireDesktopOperations: (settings: IsolationSettings) => {
        received.push(settings);
        calls.push("acquire");
        return gate.then(() => ({
          operations: desktop,
          cleanupConfirmed: true,
        }));
      },
    },
  });
  t.mock.module(
    import.meta.resolve("../../../src/docker-desktop/restart-state.ts"),
    {
      namedExports: {
        createDockerRestartMachine: (
          settings: IsolationSettings,
          owner: unknown,
        ) => {
          received.push(settings);
          assert.equal(owner, desktop);
          calls.push("machine");
          return {
            stop: async () => {
              calls.push("stop");
              return "stopped";
            },
            start: async () => {
              calls.push("start");
              return "ready";
            },
            release: async () => {
              calls.push("release");
              return true;
            },
            getEffectOutcomeUnknown: () => false,
          };
        },
      },
    },
  );
  const moduleUrl = new URL(
    "../../../src/docker-desktop/restart.ts?settings-snapshot",
    import.meta.url,
  );
  const { restartDesktop } = (await import(
    moduleUrl.href
  )) as typeof import("../../../src/docker-desktop/restart.ts");
  selectWindowsFixture(t);
  const settings = {
    windowsDirectory: "C:\\Windows",
    userHomeDirectory: "C:\\Users\\test",
    desktop: { userDataDirectory: "C:\\Users\\test\\AppData\\Local" },
  };
  const input = {
    requestId: "a".repeat(64),
    signal: new AbortController().signal,
    verifyBoundary: () => true,
    onRequesting: () => undefined,
  };
  assert.throws(
    () =>
      restartDesktop(input, {
        windowsDirectory: "C:\\Windows",
        userHomeDirectory: "C:\\Users\\test",
      }),
    /docker_desktop_settings_unavailable/u,
  );
  assert.deepEqual(calls, []);
  const pending = restartDesktop(input, settings);
  try {
    assert.deepEqual(calls, ["acquire"]);
    settings.windowsDirectory = "Z:\\changed";
    settings.userHomeDirectory = "Z:\\changed-home";
    settings.desktop.userDataDirectory = "Z:\\changed-data";
  } finally {
    release();
  }
  const result = await pending;
  assert.equal(result.status, "completed");
  assert.equal(result.request, "confirmed");
  assert.equal(result.cleanupConfirmed, true);
  assert.deepEqual(calls, ["acquire", "machine", "stop", "start", "release"]);
  assert.equal(received.length, 2);
  assert.equal(received[0], received[1]);
  for (const snapshot of received) {
    assert.deepEqual(snapshot, ISOLATION_SETTINGS);
    assert.ok(Object.isFrozen(snapshot));
    assert.notEqual(snapshot, settings);
    assert.ok(Object.isFrozen(snapshot.desktop));
  }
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
