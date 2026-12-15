/**
 * 検証専用HTTP子の有限搬送・終了確認を検証する。
 * @packageDocumentation
 * @responsibility HTTP結果と子終了・Task終了を混同しない検証Tool境界。
 * @trace ERB-IT-021
 * @level IT
 * @scope 固定子の起動失敗、pipe、上限、終了値、期限、実loopback通信。
 * @boundary 有限Process代役と実HTTP子。Provider・Docker・Repository操作なし。
 */
import assert from "node:assert/strict";
import childProcess, { spawn } from "node:child_process";
import { EventEmitter, once } from "node:events";
import { createServer } from "node:http";
import { syncBuiltinESMExports } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  isVerificationAttemptWrite,
  isVerificationWorkspaceRead,
  projectVerificationTransportFailure,
  requestInChild,
  type VerificationHttpTiming,
} from "../support/ai-verification-http.ts";
import { createReadonlyVerificationTiming } from "../support/readonly-request-timing.ts";

/**
 * 正式子へ不正IPC入力を一件送り、HTTP未発行・自然終了を確認する。
 * @trace ERB-IT-021
 * @stimulus 型不正、過大、多byte、曖昧JSON、余分field、非loopback。
 * @oracle 固定失敗frame／終了1、stderr零、IPC切断、受信HTTP零。
 * @cleanup 親の有限監視で子closeを確認する。
 * @responsibility IPC子は不正入力でもchannelを残さず終了する
 * @precondition 固定子の起動失敗、pipe、上限、終了値、期限、実loopback通信。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @boundary 有限Process代役と実HTTP子。Provider・Docker・Repository操作なし。
 */
test("Host Process: IPC子は不正入力でもchannelを残さず終了する", async () => {
  const repo = "/api/repositories/repository.fixture";
  const workspace = `${repo}/workspaces/84accd64-9b4a-4c35-9b0e-c21a662c5912`;
  assert.equal(isVerificationWorkspaceRead(`${workspace}/diff`), true);
  assert.equal(
    isVerificationAttemptWrite(
      `${repo}/tasks/task.fixture/attempts/request.fixture/cancel`,
    ),
    true,
  );
  let requests = 0;
  const server = createServer((_request, response) => {
    requests++;
    response.end("synthetic");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const input = {
      baseUrl: `http://127.0.0.1:${address.port}`,
      route: "/api/session",
      write: null,
    };
    for (const message of [
      true,
      {},
      "x".repeat(256 * 1024 + 1),
      "あ".repeat(90_000),
      '{"baseUrl":"a","baseUrl":"b"}',
      JSON.stringify({ ...input, secret: "synthetic-secret" }),
      JSON.stringify({ ...input, baseUrl: "https://example.invalid" }),
      JSON.stringify({
        ...input,
        route:
          "/api/repositories/fixture/tasks/task.fixture/attempts/fixture-request",
        write: { actionToken: "synthetic", body: {} },
      }),
      JSON.stringify({
        ...input,
        route: "/api/repositories/fixture/tasks/task.fixture/attempts",
      }),
      JSON.stringify({
        ...input,
        route: "/api/repositories/fixture/workspaces",
        write: { actionToken: "synthetic", body: {} },
      }),
      JSON.stringify({
        ...input,
        route: "/api/repositories/fixture/tasks/task.fixture/attempts",
        write: { actionToken: "synthetic", body: "not an object" },
      }),
    ]) {
      const child = spawn(
        process.execPath,
        [
          fileURLToPath(
            new URL("../support/ai-verification-client.ts", import.meta.url),
          ),
        ],
        {
          env: {},
          windowsHide: true,
          stdio: ["ignore", "pipe", "pipe", "ipc"],
        },
      );
      assert.ok(child.stdout && child.stderr);
      let output = "";
      let stderr = 0;
      let disconnected = false;
      child.stdout.on("data", (chunk) => {
        output += chunk;
        assert.ok(Buffer.byteLength(output) < 4096);
      });
      child.stderr.on("data", (chunk) => {
        stderr += chunk.length;
      });
      child.once("disconnect", () => {
        disconnected = true;
      });
      const completion = new Promise<{
        code: number | null;
        signal: NodeJS.Signals | null;
      }>((resolve, reject) => {
        child.once("error", reject);
        child.once("close", (code, signal) => resolve({ code, signal }));
      });
      const timeout = setTimeout(() => child.kill(), 5000);
      try {
        child.send(message);
        const result = await completion;
        assert.equal(result.code, 1);
        assert.equal(result.signal, null);
        assert.equal(disconnected, true);
        assert.equal(stderr, 0);
        assert.equal(JSON.parse(output).failure, null);
        assert.equal(output.includes("synthetic-secret"), false);
      } finally {
        clearTimeout(timeout);
      }
    }
    assert.equal(requests, 0);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

/**
 * 子は一件だけ消費し、切断・入力拒否・HTTP故障でもchannelを残さない。
 * @trace ERB-IT-021
 * @stimulus 二件通知、受領前disconnect、型不正、JSON拒否、HTTP例外。
 * @oracle HTTP最大一回、元の固定結果と終了値、message/disconnect listener零。
 * @cleanup 専用子のexit・両パイプclose・IPC切断と合成Serverの終了を確認する。
 * @responsibility IPC子は二件目を実行せず拒否経路でも購読を解除する
 * @precondition 固定子の起動失敗、pipe、上限、終了値、期限、実loopback通信。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @boundary 実IPC子と合成loopback。Provider・Docker・Repository操作なし。
 */
test("Host Process: IPC子は二件目を実行せず拒否経路でも購読を解除する", async () => {
  const client = fileURLToPath(
    new URL("../support/ai-verification-client.ts", import.meta.url),
  );
  const observation = new URL(
    "../fixtures/ai-verification-client-observation.ts",
    import.meta.url,
  );
  let requests = 0;
  let dropConnection = false;
  const server = createServer((_request, response) => {
    requests++;
    if (dropConnection) response.destroy();
    else response.end("synthetic");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const baseUrl = `http://127.0.0.1:${address.port}`;
    const input = JSON.stringify({
      baseUrl,
      route: "/api/session",
      write: null,
    });
    for (const scenario of [
      "double",
      "disconnect",
      "invalid-type",
      "invalid-json",
      "http-failure",
    ]) {
      const previousRequests = requests;
      dropConnection = scenario === "http-failure";
      const child = spawn(
        process.execPath,
        ["--import", observation.href, client],
        {
          env: {},
          windowsHide: true,
          stdio: ["ignore", "pipe", "pipe", "ipc"],
        },
      );
      assert.ok(child.stdout && child.stderr);
      let output = "";
      let diagnostics = "";
      let disconnects = 0;
      child.stdout.on("data", (chunk) => {
        output += chunk;
      });
      child.stderr.on("data", (chunk) => {
        diagnostics += chunk;
      });
      child.on("disconnect", () => {
        disconnects++;
      });
      // 親が先にIPCを切るケースでは、WindowsでChildProcess自身のcloseが
      // 届かないことがある。exit・各パイプclose・IPC切断を個別に確認する。
      const options = { signal: AbortSignal.timeout(7_000) };
      const retired = Promise.all([
        once(child, "exit", options),
        once(child.stdout, "close", options),
        once(child.stderr, "close", options),
        once(child, "disconnect", options),
      ]);
      const closed =
        scenario === "disconnect" ? null : once(child, "close", options);
      const completion = Promise.all([retired, closed]);
      void completion.catch(() => {});
      const observationDeadline = once(options.signal, "abort").then(() => {
        throw Error(`verification_client_observation_expired:${scenario}`);
      });
      void observationDeadline.catch(() => {});
      const readiness = Promise.race([
        once(child, "message", options),
        retired.then(() => {
          throw Error("verification_client_closed_before_waiting");
        }),
      ]);
      let deadlineExpired = false;
      const deadline = setTimeout(() => {
        deadlineExpired = true;
        child.kill();
      }, 5_000);
      try {
        const [ready] = await readiness;
        assert.equal(ready, "client_waiting", scenario);
        const send = (message: string | Record<string, unknown>) =>
          new Promise<void>((resolve, reject) => {
            child.send(message, (error) => (error ? reject(error) : resolve()));
          });
        let sent: Promise<unknown> | undefined;
        if (scenario === "disconnect") child.disconnect();
        else if (scenario === "double") {
          sent = Promise.all([send(input), send(input)]);
        } else {
          sent = send(
            scenario === "invalid-type"
              ? {}
              : scenario === "invalid-json"
                ? '{"route":"a","route":"b"}'
                : input,
          );
        }
        const [[[[code, signal]], close]] = await Promise.race([
          Promise.all([completion, sent]),
          observationDeadline,
        ]);
        const dispatched = scenario === "double" || scenario === "http-failure";
        assert.equal(deadlineExpired, false, scenario);
        assert.equal(requests - previousRequests, dispatched ? 1 : 0, scenario);
        assert.deepEqual(
          { code, signal },
          {
            code:
              scenario === "double" ? 0 : scenario === "http-failure" ? 2 : 1,
            signal: null,
          },
          scenario,
        );
        if (close !== null) assert.deepEqual(close, [code, signal], scenario);
        assert.equal(disconnects, 1, scenario);
        assert.equal(child.connected, false, scenario);
        assert.deepEqual(
          JSON.parse(diagnostics),
          {
            subscriptions: dispatched ? [1, 1] : [0, 0],
            unexpectedSubscriptions: 0,
            mismatchedUnsubscriptions: 0,
            activeSubscriptions: 0,
            activeChannels: 0,
            messageListeners: 0,
            disconnectListeners: 0,
            connected: false,
          },
          scenario,
        );
        const frame = JSON.parse(output);
        if (scenario === "double") {
          assert.equal(frame.status, 200);
          assert.equal(frame.body, "synthetic");
          assert.equal(frame.failure, null);
        } else {
          assert.equal(frame.status, null);
          assert.equal(frame.body, null);
          if (scenario === "http-failure") {
            assert.equal(
              frame.failure?.reason,
              "workbench_verification_transport_failed",
            );
            assert.equal(frame.failure?.failureClass, "headers_unobserved");
          } else assert.equal(frame.failure, null);
        }
      } finally {
        try {
          if (child.connected) child.disconnect();
          await retired;
        } finally {
          clearTimeout(deadline);
        }
      }
    }
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

/**
 * Client送出後のServer event loop停止を、受信後の処理時間と区別する。
 * @trace ERB-IT-021
 * @boundary 合成loopback一要求。AI・Docker・Repository入力なし。
 * @cleanup Client実close、時計解除、Server socketとServer closeを確認する。
 * @responsibility HTTP送出時計はServer受信前のevent loop待ちを区別する
 * @precondition 固定子の起動失敗、pipe、上限、終了値、期限、実loopback通信。
 * @stimulus HTTP送出時計はServer受信前のevent loop待ちを区別するの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle HTTP送出時計はServer受信前のevent loop待ちを区別するという条件をassertionで判定する。
 */
test("Host Process: HTTP送出時計はServer受信前のevent loop待ちを区別する", async () => {
  const server = createServer((_request, response) =>
    response.end("synthetic"),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}`;
  const timing = createReadonlyVerificationTiming();
  timing.bind(base);
  try {
    const pending = requestInChild(
      base,
      "/api/session",
      undefined,
      timing.client,
    );
    // 独立Clientは進めたまま、Serverを所有するこのevent loopだけ有限停止する。
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500);
    assert.equal((await pending).status, 200);
    await new Promise((resolve) => setTimeout(resolve, 120));
    const result = timing.snapshot();
    const client = result.clients[0],
      received = result.servers[0];
    assert.ok(client && received && result.loopDelay);
    assert.ok(
      client.requestCreatedAt !== null && client.headersSendingAt !== null,
    );
    assert.ok(client.startedAt <= client.requestCreatedAt);
    assert.ok(client.requestCreatedAt <= client.headersSendingAt);
    assert.ok(client.headersSendingAt < received.receivedAt);
    assert.ok(received.receivedAt - client.headersSendingAt > 300);
    assert.ok(result.loopDelay.delayMs > 1000);
    assert.ok(
      client.headersAt !== null && client.headersAt - client.startedAt < 15_000,
    );
  } finally {
    timing.dispose();
    const closed = timing.snapshot();
    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.deepEqual(timing.snapshot(), closed);
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

/**
 * 親の同期占有中にも一件入力とHTTP・子終了が進むことを確認する。
 * @trace ERB-IT-021
 * @stimulus 正式send直後に親だけ22秒停止。独立Serverは即時応答する。
 * @oracle HTTP200／子close0、子内15秒以内、期限延長・再送なし。
 * @cleanup spawn差替えを復元し、独立Serverのcloseを有限確認する。
 * @responsibility IPC入力は親22秒停止中にも子のHTTP完了を妨げない
 * @precondition 固定子の起動失敗、pipe、上限、終了値、期限、実loopback通信。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @boundary 有限Process代役と実HTTP子。Provider・Docker・Repository操作なし。
 */
test("Host Process: IPC入力は親22秒停止中にも子のHTTP完了を妨げない", async () => {
  const original = childProcess.spawn;
  const server = original(
    process.execPath,
    [
      fileURLToPath(
        new URL("../fixtures/ai-verification-http-server.ts", import.meta.url),
      ),
    ],
    { env: {}, windowsHide: true, stdio: ["ignore", "ignore", "pipe", "ipc"] },
  );
  assert.ok(server.stderr);
  let stderr = 0;
  server.stderr.on("data", (chunk) => {
    stderr += chunk.length;
  });
  const closed = new Promise<{
    code: number | null;
    signal: NodeJS.Signals | null;
  }>((resolve, reject) => {
    server.once("error", reject);
    server.once("close", (code, signal) => resolve({ code, signal }));
  });
  const startup = setTimeout(() => server.kill(), 5000);
  try {
    const port = await Promise.race([
      new Promise<unknown>((resolve) => server.once("message", resolve)),
      closed.then(() => {
        throw Error("fixture_closed_before_listening");
      }),
    ]);
    clearTimeout(startup);
    assert.ok(typeof port === "number" && Number.isSafeInteger(port));
    let sends = 0;
    childProcess.spawn = ((...args: Parameters<typeof spawn>) => {
      const child = original(...args);
      const send = child.send.bind(child);
      child.send = ((...values: Parameters<typeof child.send>) => {
        const result = send(...values);
        sends++;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 22_000);
        return result;
      }) as typeof child.send;
      return child;
    }) as typeof spawn;
    syncBuiltinESMExports();
    const timings: { startedAt: number; completedAt: number }[] = [];
    const result = await requestInChild(
      `http://127.0.0.1:${port}`,
      "/api/session",
      undefined,
      (t) => timings.push(t),
    );
    assert.equal(result.status, 200);
    assert.equal(sends, 1);
    assert.ok(
      timings[0] && timings[0].completedAt - timings[0].startedAt < 15000,
    );
  } finally {
    clearTimeout(startup);
    childProcess.spawn = original;
    syncBuiltinESMExports();
    if (server.connected) server.send("close");
    const timeout = setTimeout(() => server.kill(), 2000);
    try {
      const result = await closed;
      assert.equal(result.code, 0);
      assert.equal(result.signal, null);
      assert.equal(stderr, 0);
    } finally {
      clearTimeout(timeout);
    }
  }
});

/**
 * 正式な親関数を呼び、有限の子Processで成功値と終了条件の反例を確認する。
 * @trace ERB-IT-021
 * @precondition 固定spawnとTimerだけ代役にし、正式の解析・診断を使用する。
 * @stimulus 正常、終了値不一致、重複key、過大出力、pipe故障、close欠測。
 * @observation 子への入力、kill回数、close待機、返却又は固定失敗。
 * @oracle closeなしの成功0、kill最大1、秘密本文・stderrの診断流出0。
 * @cleanup 全有限TimerとPromiseを完了し、置換したNodeの関数を各ケースで復元する。実Processは作らない。
 * @responsibility HTTP子は結果frameと実closeを共同確認し異常を有限分類する
 * @boundary 有限Process代役と実HTTP子。Provider・Docker・Repository操作なし。
 */
test("HTTP子は結果frameと実closeを共同確認し異常を有限分類する", async () => {
  const clientScript = fileURLToPath(
    new URL("../support/ai-verification-client.ts", import.meta.url),
  );
  const scenarios = [
    "success",
    "parent-clock-behind",
    "deferred-close",
    "spawn-throw",
    "spawn-error",
    "send-callback-error",
    "send-throw",
    "channel-missing",
    "channel-disconnected",
    "send-undelivered",
    "backpressure",
    "late-callback-error",
    "stdout-error",
    "stderr-error",
    "stdout-limit",
    "stderr-limit",
    "stderr-warning",
    "nonzero",
    "signal",
    "duplicate",
    "extra",
    "invalid",
    "failure-zero",
    "failure-two",
    "failure-body",
    "payload-no-close",
    "cleanup-unknown",
    "late-close",
    "late-close-unknown",
    "timing-missing",
    "timing-reversed",
    "dispatch-missing",
    "dispatch-reversed",
    "dispatch-outside",
    "response-before-send",
  ] as const;
  for (const { route, scenario } of [
    "/api/repositories/fixture/workspaces?limit=20",
    "/api/repositories/fixture/tasks/task.fixture/attempts/latest",
    "/api/session",
  ].flatMap((route) => scenarios.map((scenario) => ({ route, scenario })))) {
    const child = new EventEmitter() as EventEmitter & {
      send: (input: string, callback: (error: Error | null) => void) => boolean;
      connected: boolean;
      channel: object | null;
      stdout: EventEmitter;
      stderr: EventEmitter;
      kill: () => boolean;
    };
    child.connected = scenario !== "channel-disconnected";
    child.channel = scenario === "channel-missing" ? null : {};
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    const timers = new Map<number, () => void>();
    const deferred: { close?: () => void } = {};
    const observations: {
      timing: VerificationHttpTiming;
      closed: boolean;
    }[] = [];
    let closeObserved = false;
    let frameDelivered = false;
    child.once("close", () => {
      closeObserved = true;
    });
    const scheduledDeadlines: number[] = [];
    let kills = 0;
    let input = "";
    const invocations: Parameters<typeof spawn>[] = [];
    child.kill = () => {
      kills++;
      if (scenario === "late-close")
        queueMicrotask(() => child.emit("close", 0, null));
      else if (
        scenario !== "cleanup-unknown" &&
        scenario !== "late-close-unknown"
      )
        child.emit("close", null, "SIGTERM");
      return scenario !== "late-close" && scenario !== "late-close-unknown";
    };
    const failure = {
      reason: "workbench_verification_transport_failed",
      failureClass: "headers_unobserved",
      timedOut: true,
      transportCode: null,
    };
    const frame = {
      version: 1,
      status: 202 as number | null,
      location: null as string | null,
      body: "" as string | null,
      failure: null as unknown,
      timing: {
        startedAt: 1,
        requestCreatedAt: 1,
        headersSendingAt: 1,
        headersAt: 2 as number | null,
        completedAt: 3,
      },
    };
    const originalSpawn = childProcess.spawn;
    const originalSetTimeout = globalThis.setTimeout;
    const originalClearTimeout = globalThis.clearTimeout;
    const originalNow = Date.now;
    let rejectFixture!: (reason: unknown) => void;
    const fixtureFailure = new Promise<never>((_, reject) => {
      rejectFixture = reject;
    });
    const fixtureDeadline = originalSetTimeout(
      () => rejectFixture(new Error(`fixture_parent_unsettled:${scenario}`)),
      2_000,
    );
    try {
      if (scenario === "parent-clock-behind") Date.now = () => 2;
      globalThis.setTimeout = ((callback: () => void, ms: number) => {
        scheduledDeadlines.push(ms);
        timers.set(ms, () => {
          timers.delete(ms);
          callback();
        });
        return ms;
      }) as unknown as typeof setTimeout;
      globalThis.clearTimeout = (id) => {
        if (typeof id === "number") timers.delete(id);
      };
      childProcess.spawn = ((...args: Parameters<typeof spawn>) => {
        invocations.push(args);
        if (scenario === "spawn-throw") throw Error("synthetic-secret");
        child.send = (value: string, callback) => {
          input = value;
          if (scenario === "send-throw") throw Error("synthetic-secret");
          const deliver = () => {
            if (scenario === "late-callback-error") {
              child.stdout.emit("data", Buffer.from(JSON.stringify(frame)));
              child.emit("close", 0, null);
              callback(Error("synthetic-secret"));
              return;
            }
            if (scenario === "send-callback-error") {
              callback(Error("synthetic-secret"));
              return;
            }
            callback(null);
            if (scenario === "send-undelivered") {
              timers.get(
                isVerificationWorkspaceRead(route) ? 65_000 : 20_000,
              )?.();
              return;
            }
            if (scenario === "spawn-error")
              child.emit("error", Error("synthetic-secret"));
            else if (scenario === "stdout-error")
              child.stdout.emit("error", Error("synthetic-secret"));
            else if (scenario === "stderr-error")
              child.stderr.emit("error", Error("synthetic-secret"));
            else if (scenario === "stdout-limit")
              child.stdout.emit("data", Buffer.alloc(6 * 1024 * 1024 + 4097));
            else if (scenario === "stderr-limit")
              child.stderr.emit("data", Buffer.alloc(4097));
            else if (scenario === "stderr-warning") {
              child.stderr.emit("data", Buffer.from("synthetic-secret"));
              child.stdout.emit("data", Buffer.from(JSON.stringify(frame)));
              child.emit("close", 0, null);
            } else {
              if (scenario.startsWith("failure-")) {
                frame.failure = failure;
                frame.status = null;
                frame.location = null;
                frame.body =
                  scenario === "failure-body" ? "synthetic-secret" : null;
                frame.timing.headersAt = null;
              }
              let output = JSON.stringify(frame);
              if (scenario === "duplicate")
                output = output.replace(
                  '"version":1',
                  '"version":1,"version":1',
                );
              if (scenario === "extra")
                output = output.replace(
                  '"version":1',
                  '"version":1,"extra":true',
                );
              if (scenario === "invalid") output = "synthetic-secret";
              if (scenario === "timing-missing")
                output = output.replace(',"completedAt":3', "");
              if (scenario === "timing-reversed")
                output = output.replace('"completedAt":3', '"completedAt":1');
              if (scenario === "dispatch-missing")
                output = output.replace(',"requestCreatedAt":1', "");
              if (scenario === "dispatch-reversed")
                output = output.replace(
                  '"requestCreatedAt":1',
                  '"requestCreatedAt":2',
                );
              if (scenario === "dispatch-outside")
                output = output.replace(
                  '"headersSendingAt":1',
                  '"headersSendingAt":4',
                );
              if (scenario === "response-before-send")
                output = output
                  .replace('"headersSendingAt":1', '"headersSendingAt":2')
                  .replace('"headersAt":2', '"headersAt":1');
              child.stdout.emit("data", Buffer.from(output));
              frameDelivered = true;
              if (scenario === "deferred-close") {
                child.emit("exit", 0, null);
                deferred.close = () => child.emit("close", 0, null);
              } else if (
                scenario === "payload-no-close" ||
                scenario === "cleanup-unknown" ||
                scenario === "late-close" ||
                scenario === "late-close-unknown"
              ) {
                const deadline = timers.get(
                  isVerificationWorkspaceRead(route) ? 65_000 : 20_000,
                );
                assert.ok(deadline);
                if (scenario === "late-close-unknown")
                  child.emit("exit", 0, null);
                deadline();
                if (scenario === "late-close-unknown")
                  child.stderr.emit("error", Error("synthetic-secret"));
                if (
                  scenario === "cleanup-unknown" ||
                  scenario === "late-close-unknown"
                ) {
                  const closeDeadline = timers.get(2_000);
                  assert.ok(closeDeadline);
                  closeDeadline();
                }
              } else
                child.emit(
                  "close",
                  scenario === "nonzero"
                    ? 1
                    : scenario === "failure-two" || scenario === "failure-body"
                      ? 2
                      : 0,
                  scenario === "signal" ? "SIGTERM" : null,
                );
            }
          };
          queueMicrotask(() => {
            try {
              deliver();
            } catch (error) {
              rejectFixture(error);
            }
          });
          return scenario !== "backpressure";
        };
        return child;
      }) as unknown as typeof spawn;
      syncBuiltinESMExports();
      const request = requestInChild(
        "http://127.0.0.1:1234/",
        route,
        isVerificationAttemptWrite(route)
          ? { actionToken: "synthetic-token", body: {} }
          : undefined,
        (timing) => {
          observations.push({ timing, closed: closeObserved });
          throw Error("clock-only");
        },
      );
      const operation = Promise.race([request, fixtureFailure]);
      let settled = 0;
      void operation.then(
        () => {
          settled++;
        },
        () => {
          settled++;
        },
      );
      if (scenario === "deferred-close") {
        try {
          await new Promise<void>((resolve) => setImmediate(resolve));
          assert.equal(frameDelivered, true);
          assert.equal(closeObserved, false);
          assert.equal(settled, 0);
          assert.equal(observations.length, 0);
          assert.ok(deferred.close);
        } finally {
          deferred.close?.();
        }
      }
      assert.equal(
        scheduledDeadlines.includes(
          isVerificationWorkspaceRead(route) ? 65_000 : 20_000,
        ),
        scenario !== "spawn-throw",
      );
      if (
        [
          "success",
          "parent-clock-behind",
          "deferred-close",
          "late-close",
          "backpressure",
          "late-callback-error",
        ].includes(scenario)
      )
        assert.equal((await operation).status, 202);
      else
        await assert.rejects(operation, (error: unknown) => {
          assert.ok(error instanceof Error);
          assert.equal(
            error.message,
            scenario === "failure-two"
              ? "workbench_verification_transport_failed"
              : scenario === "cleanup-unknown" ||
                  scenario === "late-close-unknown"
                ? "workbench_verification_client_process_cleanup_unknown"
                : "workbench_verification_client_process_failed",
          );
          assert.equal(
            JSON.stringify(projectVerificationTransportFailure(error)).includes(
              "synthetic-secret",
            ),
            false,
          );
          const diagnostic = projectVerificationTransportFailure(error);
          if (scenario !== "failure-two") {
            assert.ok(diagnostic?.clientProcess, scenario);
            assert.equal(
              diagnostic.clientProcess.terminationRequested,
              kills > 0,
              scenario,
            );
          }
          if (scenario === "stderr-warning") {
            assert.equal(diagnostic?.clientProcess?.stage, "stderr");
            assert.equal(diagnostic?.clientProcess?.exitCode, 0);
            assert.equal(diagnostic?.clientProcess?.stderrBytes, 16);
            assert.equal(diagnostic?.clientProcess?.signal, null);
          }
          if (scenario === "late-close-unknown") {
            assert.equal(closeObserved, false);
            assert.equal(kills, 1);
            assert.equal(diagnostic?.clientProcess?.stage, "deadline");
            const beforeClose = JSON.stringify(diagnostic);
            child.emit("close", null, "SIGKILL");
            assert.equal(
              JSON.stringify(projectVerificationTransportFailure(error)),
              beforeClose,
            );
            assert.equal(observations.length, 0);
          }
          return true;
        });
      assert.deepEqual(invocations, [
        [
          process.execPath,
          [clientScript],
          {
            env: {},
            shell: false,
            windowsHide: true,
            stdio: ["ignore", "pipe", "pipe", "ipc"],
          },
        ],
      ]);
      if (scenario === "parent-clock-behind" || scenario === "deferred-close") {
        assert.equal(settled, 1);
        assert.equal(observations.length, 1);
        assert.equal(observations[0]?.closed, true);
        assert.equal(observations[0]?.timing.completedAt, 3);
        if (scenario === "parent-clock-behind") {
          assert.equal(observations[0]?.timing.closedAt, 2);
          const timing = createReadonlyVerificationTiming();
          try {
            timing.client(observations[0].timing);
            if (isVerificationWorkspaceRead(route)) {
              // 読取りsummaryの対象外経路を新たに収集しない。
              assert.deepEqual(timing.snapshot().clients, []);
            } else {
              assert.equal(timing.snapshot().clients[0]?.closedAt, 2);
              assert.equal(timing.snapshot().clients[0]?.completedAt, 3);
            }
          } finally {
            timing.dispose();
          }
        }
        child.emit("close", 0, null);
        await new Promise<void>((resolve) => setImmediate(resolve));
        assert.equal(settled, 1);
        assert.equal(observations.length, 1);
      }
      assert.ok(kills <= 1);
      assert.equal(timers.size, 0, scenario);
      if (input)
        assert.deepEqual(
          JSON.parse(input).write,
          isVerificationAttemptWrite(route)
            ? { actionToken: "synthetic-token", body: {} }
            : null,
        );
    } finally {
      originalClearTimeout(fixtureDeadline);
      childProcess.spawn = originalSpawn;
      syncBuiltinESMExports();
      globalThis.setTimeout = originalSetTimeout;
      globalThis.clearTimeout = originalClearTimeout;
      Date.now = originalNow;
    }
  }
});

/**
 * 子の実HTTP期限と通信失敗を確認し、Serverを終了する。
 * @trace ERB-IT-021
 * @precondition localhostだけのServer。Task・Provider・認証情報はない。
 * @stimulus 正常応答、接続切断、15秒応答なし。
 * @observation 正式子close後の結果と有限Transport診断。
 * @oracle 期限値を変更せずtimedOutを保持し、本文を保存しない。
 * @cleanup 子を正式処理でjoin後にServer接続を閉じる。
 * @responsibility 実HTTP子は通常・切断・15秒期限を区別して終了する
 * @boundary 有限Process代役と実HTTP子。Provider・Docker・Repository操作なし。
 */
test("Host Process: 実HTTP子は通常・切断・15秒期限を区別して終了する", async () => {
  let mode = "normal";
  let requests = 0;
  let slowResponse: ReturnType<typeof setTimeout> | undefined;
  const server = createServer((_request, response) => {
    requests++;
    if (mode === "normal") response.end("synthetic");
    else if (mode === "disconnect") response.destroy();
    else if (mode === "workspace")
      slowResponse = setTimeout(
        () => response.end("workspace-synthetic"),
        16_000,
      );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const url = `http://127.0.0.1:${address.port}/`;
    assert.equal((await requestInChild(url, "/api/session")).body, "synthetic");
    for (const next of ["disconnect", "timeout"]) {
      mode = next;
      await assert.rejects(
        requestInChild(url, "/api/session"),
        (error: unknown) => {
          const failure = projectVerificationTransportFailure(error);
          assert.equal(
            failure?.reason,
            "workbench_verification_transport_failed",
          );
          assert.equal(failure?.failureClass, "headers_unobserved");
          assert.equal(failure?.timedOut, next === "timeout");
          return true;
        },
      );
    }
    mode = "workspace";
    const timings: number[] = [];
    assert.equal(
      (
        await requestInChild(
          url,
          "/api/repositories/fixture/workspaces?limit=20",
          undefined,
          (timing) => {
            timings.push(timing.completedAt - timing.startedAt);
          },
        )
      ).body,
      "workspace-synthetic",
    );
    assert.ok(
      timings[0] !== undefined && timings[0] >= 15_000 && timings[0] < 60_000,
    );
    assert.equal(requests, 4);
  } finally {
    if (slowResponse !== undefined) clearTimeout(slowResponse);
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

/**
 * Process診断へ任意文字列や不正fieldを混入させない。
 * @trace ERB-IT-021
 * @responsibility 閉じた診断値だけを投影する。
 * @precondition 合成Errorのみ。
 * @stimulus 正常診断と未知段階・秘密Signal・余分field・不正数値。
 * @observation 投影結果。
 * @oracle 不正診断を省略し元の固定理由を保持する。
 * @cleanup 実資源なし。
 * @boundary Error causeから安全な結果。
 */
test("HTTP子の診断は閉形式だけを搬送する", () => {
  const valid = {
    stage: "stderr",
    exitCode: 0,
    signal: null,
    stderrBytes: 4,
    terminationRequested: false,
  };
  for (const record of [
    valid,
    { ...valid, stage: "synthetic-secret" },
    { ...valid, signal: "synthetic-secret" },
    { ...valid, extra: "synthetic-secret" },
    { ...valid, stderrBytes: -1 },
    { ...valid, exitCode: "0" },
    { ...valid, terminationRequested: "false" },
  ]) {
    const result = projectVerificationTransportFailure(
      new Error("workbench_verification_client_process_failed", {
        cause: { clientProcess: record },
      }),
    );
    assert.equal(
      result?.reason,
      "workbench_verification_client_process_failed",
    );
    assert.equal(result?.clientProcess !== undefined, record === valid);
    assert.equal(JSON.stringify(result).includes("synthetic-secret"), false);
  }
});
