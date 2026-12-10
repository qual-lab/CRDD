/**
 * mcp:integration:transport-lifecycleの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility mcp:integration:transport-lifecycleが所有する検証責務を実行する。
 * @trace EST-IT-001
 * @trace EST-IT-002
 * @level IT
 * @scope mcp、transport、lifecycle、cancellation、cleanup
 * @boundary EST-IT-001=Direct Boundary: CLI／MCP Adapter→Application Contract / EST-IT-002=Adjacent 1 Block: Transport stream→Adapter→Application入口
 */

import assert from "node:assert/strict";
import * as http from "node:http";
import { createConnection } from "node:net";
import { PassThrough, Readable, Writable } from "node:stream";
import test from "node:test";
import { waitForWorkTimer } from "@qual-lab/crdd-execution-model";
import {
  fromJsonSchema,
  McpServer,
  Server,
  type ServerContext,
} from "@modelcontextprotocol/server";
import {
  closeRejectedSharedBody,
  createApiServer,
  createSharedBodyAdmission,
  matchesPublicDeploymentHeaders,
  readJsonRequestBody,
} from "../../src/transport/http.ts";
import {
  createMcpServerFactory,
  type McpServerFactory,
} from "../../src/transport/mcp.ts";
import { createMcpHttpRequestHandler } from "../../src/transport/mcp-http.ts";
import { fixtureMcpHttpAccess } from "../fixtures/mcp-http.ts";
import { startMcpHttpFixture } from "../fixtures/sdk-request.ts";
import { runMcpStdioFixture } from "../support/mcp-factory.ts";

const SDK_META = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientCapabilities": {},
};

function protocolComplete<T extends Readonly<Record<string, unknown>>>(
  id: number,
  result: T,
) {
  return {
    jsonrpc: "2.0" as const,
    id,
    result: { ...result, resultType: "complete" },
  };
}

function executionGate() {
  let resolve = () => {};
  const promise = new Promise<void>((open) => {
    resolve = open;
  });
  return { promise, resolve };
}

/** 管理停止と通常のEOFを区別し、未発行の要求を実行しない。 @trace EST-IT-002 */
test("stdioの管理停止は発行済みの要求をjoinし、待機中の次の要求を発行しない", {
  timeout: 10_000,
}, async () => {
  const input = new PassThrough();
  const sink = output();
  const stop = new AbortController();
  const entered = executionGate();
  const cancelled = executionGate();
  const settle = executionGate();
  let calls = 0;
  let completed = false;
  const running = runMcpStdioFixture(
    async (_raw, signal) => {
      calls++;
      if (calls === 1) {
        const onAbort = () => cancelled.resolve();
        if (signal.aborted) onAbort();
        else signal.addEventListener("abort", onAbort, { once: true });
        entered.resolve();
        await settle.promise;
      }
      return protocolComplete(calls, { content: [] });
    },
    input,
    sink.stream,
    stop.signal,
  ).finally(() => {
    completed = true;
  });
  const tool = (id: number) =>
    `${JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { _meta: SDK_META, name: "fixture", arguments: {} } })}\n`;
  try {
    input.write(tool(1));
    await entered.promise;
    input.write(tool(2));
    stop.abort();
    await cancelled.promise;
    assert.equal(completed, false);
    settle.resolve();
    assert.equal((await running).status, "completed");
    assert.equal(calls, 1);
  } finally {
    stop.abort();
    settle.resolve();
    input.end();
    await running;
  }
});

/** 所有元が停止時に閉じた出力では、送信完了とせず、残る待機を終える。 @trace EST-IT-002 */
test("stdioの管理停止で所有元が閉じた出力を送信成功としない", {
  timeout: 10_000,
}, async () => {
  const input = new PassThrough();
  const writeStarted = executionGate();
  const stop = new AbortController();
  const stall = new Writable({
    write() {
      writeStarted.resolve();
    },
  });
  const running = runMcpStdioFixture(
    async () => protocolComplete(1, { content: [] }),
    input,
    stall,
    stop.signal,
  );
  try {
    input.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { _meta: SDK_META, name: "fixture", arguments: {} } })}\n`,
    );
    await writeStarted.promise;
    assert.ok(stall.writableLength > 0);
    stop.abort();
    stall.destroy();
    assert.equal((await running).status, "blocked");
  } finally {
    stop.abort();
    stall.destroy();
    input.end();
    await running;
  }
});

/**
 * Factory拒否でも後続frameを壊さずJSON-lines応答を完了する。
 * @responsibility 入力拒否・初回保存失敗の改行と次要求を確認する。
 * @trace EST-IT-002
 * @precondition 版違い、無視されるカーソルとメタデータ、正常一覧の合成Source。
 * @stimulus 拒否と正常を連続送信し、初回拒否も別に送る。
 * @observation 改行終端、個別JSON解析、codeとOwner呼出し数を確認する。
 * @oracle frameは結合せず、拒否でOwner非実行、後続は通常成功する。
 * @cleanup stdinと実行Promiseを収束させる。
 * @boundary Factory拒否→外部stdio framing。
 */
test("SDK stdioは入力拒否とFactory失敗を改行終端し次要求を維持する", async () => {
  const input = new PassThrough();
  const frames: string[] = [];
  let finish: () => void = () => {};
  const both = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const sink = new Writable({
    write(chunk, _encoding, callback) {
      frames.push(String(chunk));
      callback();
      if (frames.length === 9) finish();
    },
  });
  let reads = 0;
  const factory = createMcpServerFactory({
    projectContext: {
      readPortfolio: async () => {
        reads += 1;
        return { projects: [], retainedAsSourceOfTruth: false };
      },
    },
  });
  let builds = 0;
  const running = runMcpStdioFixture(
    {
      async createServer(...args) {
        builds++;
        return factory.createServer(...args);
      },
    },
    input,
    sink,
  );
  try {
    const unsupported = {
      ...SDK_META,
      "io.modelcontextprotocol/protocolVersion": "2099-01-01",
    };
    for (const request of [
      { id: 10, method: "server/discover", params: { _meta: unsupported } },
      {
        id: 1,
        method: "tools/list",
        params: { _meta: SDK_META, cursor: "ignored" },
      },
      {
        id: 12,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "fixture", version: "1" },
        },
      },
      {
        id: 13,
        method: "server/discover",
        params: {
          _meta: {
            ...unsupported,
            "io.modelcontextprotocol/clientCapabilities": {
              experimental: { "private-marker": 42 },
            },
          },
        },
      },
      {
        id: 14,
        method: "tools/list",
        unusedEnvelopeField: true,
        params: { _meta: { ...SDK_META, "private-marker": true } },
      },
      { id: 11, method: "server/discover", params: { _meta: SDK_META } },
      { id: 2, method: "tools/list", params: { _meta: SDK_META } },
      {
        id: 15,
        method: "tools/list",
        params: { _meta: SDK_META, unusedParamsField: true },
      },
      {
        id: 16,
        method: "tools/call",
        params: {
          _meta: SDK_META,
          name: "crdd.list_projects",
          arguments: { unusedArgumentMarker: true },
        },
      },
    ])
      input.write(`${JSON.stringify({ jsonrpc: "2.0", ...request })}\n`);
    await both;
    input.end();
    assert.equal((await running).status, "completed");
    assert.ok(frames.every((frame) => frame.endsWith("\n")));
    const wrongVersion = JSON.parse(frames[0] ?? "");
    assert.equal(wrongVersion.id, 10);
    assert.equal(wrongVersion.error.code, -32022);
    assert.deepEqual(wrongVersion.error.data.supported, ["2026-07-28"]);
    assert.equal(JSON.parse(frames[2] ?? "").error.code, -32601);
    assert.deepEqual(JSON.parse(frames[3] ?? ""), {
      jsonrpc: "2.0",
      id: 13,
      error: { code: -32602, message: "Invalid params" },
    });
    assert.deepEqual(JSON.parse(frames[5] ?? "").result.supportedVersions, [
      "2026-07-28",
    ]);
    const listed = JSON.parse(frames[6] ?? "").result;
    assert.equal(listed.tools.length, 2);
    assert.equal(Object.hasOwn(listed, "nextCursor"), false);
    assert.deepEqual(JSON.parse(frames[1] ?? "").result, listed);
    assert.deepEqual(JSON.parse(frames[4] ?? "").result, listed);
    assert.deepEqual(JSON.parse(frames[7] ?? ""), {
      jsonrpc: "2.0",
      id: 15,
      error: { code: -32602, message: "Invalid params" },
    });
    const invalidArguments = JSON.parse(frames[8] ?? "");
    assert.equal(invalidArguments.id, 16);
    assert.equal(invalidArguments.error, undefined);
    assert.equal(invalidArguments.result.isError, true);
    assert.deepEqual(invalidArguments.result.content, [
      { type: "text", text: "Invalid arguments" },
    ]);
    assert.equal(invalidArguments.result.structuredContent, undefined);
    assert.doesNotMatch(frames[8] ?? "", /unusedArgumentMarker/u);
    assert.equal(builds, 5);
    assert.equal(reads, 0);
  } finally {
    input.end();
    await running;
  }
  const failed = output();
  await runMcpStdioFixture(
    {
      async createServer() {
        throw new Error("fixture_factory_unavailable");
      },
    },
    Readable.from([
      `${JSON.stringify({ jsonrpc: "2.0", id: 3, method: "server/discover", params: { _meta: SDK_META } })}\n`,
    ]),
    failed.stream,
  );
  assert.ok(failed.read().endsWith("\n"));
  assert.equal(JSON.parse(failed.read()).error.code, -32603);
});

/**
 * Factory生成中の取消を要求の後へ配送し、次IDへ流用しない。
 * @responsibility SDK要求登録前の通知喪失と別要求への取消混入を防ぐ。
 * @trace EST-IT-002
 * @precondition Factoryと取消後Ownerを別gateで保留する。
 * @stimulus Factory中に取消し、生成・Ownerを順に解放して次IDを送る。
 * @observation 同じOwnerの取消、join保留、次IDのSignalと応答を確認する。
 * @oracle 要求1は取消されjoinされる。要求2は未取消で一回成功する。
 * @cleanup 両gate・stdinを解放し、実行Promiseをjoinする。
 * @boundary 外部取消→Factory→要求別SDK→Owner。
 */
test("SDK stdioはFactory生成中の取消を保持し次IDへ流用しない", async () => {
  const input = new PassThrough();
  let entered: () => void = () => {};
  const entering = new Promise<void>((resolve) => {
    entered = resolve;
  });
  let releaseFactory: () => void = () => {};
  const factoryGate = new Promise<void>((resolve) => {
    releaseFactory = resolve;
  });
  let cancelled: () => void = () => {};
  const cancellation = new Promise<void>((resolve) => {
    cancelled = resolve;
  });
  let releaseOwner: () => void = () => {};
  const ownerGate = new Promise<void>((resolve) => {
    releaseOwner = resolve;
  });
  let next: () => void = () => {};
  const nextResponse = new Promise<void>((resolve) => {
    next = resolve;
  });
  const frames: string[] = [];
  const sink = new Writable({
    write(chunk, _encoding, callback) {
      frames.push(String(chunk));
      callback();
      next();
    },
  });
  let settled = false;
  let nextAborted: boolean | null = null;
  const running = runMcpStdioFixture(
    {
      async createServer(raw, signal, observe) {
        if ((raw as { id: number }).id === 1) {
          entered();
          await factoryGate;
        }
        const server = new Server(
          { name: "fixture", version: "1" },
          { capabilities: { tools: {} } },
        );
        server.setRequestHandler("tools/call", async (_request, context) => {
          const current = AbortSignal.any([signal, context.mcpReq.signal]);
          const pending = (async () => {
            const id = (raw as { id: number }).id;
            if (id === 1) {
              if (!current.aborted)
                await new Promise<void>((resolve) =>
                  current.addEventListener("abort", () => resolve(), {
                    once: true,
                  }),
                );
              cancelled();
              await ownerGate;
            } else {
              nextAborted = current.aborted;
            }
            return protocolComplete(id, { content: [] });
          })();
          observe?.(pending, context.mcpReq.signal);
          return (await pending).result;
        });
        return server;
      },
    },
    input,
    sink,
  );
  void running.then(() => {
    settled = true;
  });
  try {
    input.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { _meta: SDK_META, name: "fixture", arguments: {} } })}\n`,
    );
    await entering;
    input.write(
      `${JSON.stringify({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 1, _meta: { ...SDK_META, "example.test/future": { accepted: true } } } })}\n`,
    );
    releaseFactory();
    await cancellation;
    assert.equal(settled, false);
    releaseOwner();
    input.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { _meta: SDK_META, name: "fixture", arguments: {} } })}\n`,
    );
    await nextResponse;
    input.end();
    assert.equal((await running).status, "completed");
    assert.equal(nextAborted, false);
    assert.equal(frames.length, 1);
    assert.equal(JSON.parse(frames[0] ?? "").id, 2);
  } finally {
    releaseFactory();
    releaseOwner();
    input.end();
    await running;
  }
});

/**
 * 外部出力の故障を開始済みOwnerの取消・joinへ接続する。
 * @responsibility 出力errorから正常終了やListener残存を作らない。
 * @trace EST-IT-002
 * @precondition Signalまで待機するOwnerと自己生成Stream。
 * @stimulus Owner開始後に外部Writableのerrorを発火する。
 * @observation Owner取消、blocked結果、意味cleanupとListener解放を確認する。
 * @oracle Owner完了まで待ち、外部出力故障をcompletedへ変えない。
 * @cleanup stdinを閉じ実行Promiseをjoinする。
 * @boundary 外部Writable故障とSDK内の実行終了。
 */
test("SDK stdioは出力故障でもOwnerを取消してjoinする", async () => {
  const input = new PassThrough();
  const sink = output();
  let started: () => void = () => {};
  const start = new Promise<void>((resolve) => {
    started = resolve;
  });
  let joined = false;
  const running = runMcpStdioFixture(
    async (_raw, signal) => {
      started();
      await new Promise<void>((resolve) =>
        signal.addEventListener("abort", () => resolve(), { once: true }),
      );
      joined = true;
      return protocolComplete(1, {
        content: [],
        structuredContent: {
          cleanupConfirmed: true,
          manualRecoveryRequired: false,
        },
      });
    },
    input,
    sink.stream,
  );
  try {
    input.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { _meta: SDK_META, name: "fixture", arguments: {} } })}\n`,
    );
    await start;
    sink.stream.emit("error", new Error("synthetic output failure"));
    input.end();
    const result = await running;
    assert.equal(result.status, "blocked");
    assert.equal(joined, true);
    assert.equal(result.cleanupConfirmed, true);
    assert.equal(input.listenerCount("data"), 0);
    assert.equal(sink.stream.listenerCount("error"), 0);
  } finally {
    input.end();
    await running;
  }
});

/**
 * 通常の後続要求でもOwnerと外部出力完了を逐次化する。
 * @responsibility SDK内部完了と外部Writable callback完了を区別する。
 * @trace EST-IT-002
 * @precondition 二要求と一回目の出力を保留するWritable。
 * @stimulus 別IDでA・Bを連続送信し、一回目の出力callbackを明示解放する。
 * @observation Owner順序、出力回数、入力Listenerを確認する。
 * @oracle 一回目の出力完了までBは開始せず、入力値を取り違えない。
 * @cleanup callbackと入力をfinallyで解放し、実行Promiseをjoinする。
 * @boundary 外部stdio→要求別SDK→Owner→外部Writable。
 */
test("SDK stdioは通常要求の入力と出力callbackを逐次に保つ", {
  timeout: 5_000,
}, async () => {
  const input = new PassThrough();
  const observed: string[] = [];
  const responseIds: number[] = [];
  let release: () => void = () => {};
  let ready: () => void = () => {};
  const firstWrite = new Promise<void>((resolve) => {
    ready = resolve;
  });
  let completed: () => void = () => {};
  const both = new Promise<void>((resolve) => {
    completed = resolve;
  });
  let writes = 0;
  const sink = new Writable({
    write(chunk, _encoding, callback) {
      responseIds.push(JSON.parse(String(chunk)).id);
      writes += 1;
      if (writes === 1) {
        release = () => {
          release = () => {};
          callback();
        };
        ready();
      } else {
        callback();
        completed();
      }
    },
  });
  const running = runMcpStdioFixture(
    async (raw) => {
      const request = raw as {
        id: number;
        params: { arguments: { text: string } };
      };
      observed.push(request.params.arguments.text);
      return protocolComplete(request.id, {
        content: [{ type: "text", text: request.params.arguments.text }],
      });
    },
    input,
    sink,
  );
  try {
    input.write(
      `${["A", "B"]
        .map((text, index) =>
          JSON.stringify({
            jsonrpc: "2.0",
            id: index + 1,
            method: "tools/call",
            params: { _meta: SDK_META, name: "fixture", arguments: { text } },
          }),
        )
        .join("\n")}\n`,
    );
    const prematureEnd = running.then(({ status }) => {
      throw new Error(`stdio_ended_before_output: ${status}`);
    });
    await Promise.race([firstWrite, prematureEnd]);
    assert.deepEqual(observed, ["A"]);
    release();
    await Promise.race([both, prematureEnd]);
    input.end();
    assert.equal((await running).status, "completed");
    assert.deepEqual(observed, ["A", "B"]);
    assert.deepEqual(responseIds, [1, 2]);
    assert.equal(input.listenerCount("data"), 0);
    assert.equal(sink.listenerCount("error"), 0);
  } finally {
    release();
    input.end();
    await running;
  }
});

/**
 * 実行中の取消通知とOwner完了を別々に観測する。
 * @responsibility 取消通知を通常Queueへ閉じ込めずcleanup未確認を保持する。
 * @trace EST-IT-002
 * @precondition 取消を受けた後も明示解放まで終了しないOwner。
 * @stimulus 現在IDの取消通知を送信し、Ownerを後から解放する。
 * @observation 取消受信、結果保留、意味cleanupとListener解放を確認する。
 * @oracle join前に終了せず、SDK取消の無応答とcleanup不明を混同しない。
 * @cleanup Owner gateとstdinを解放してjoinする。
 * @boundary MCP取消通知→SDK Signal→Owner→Transport終了。
 */
test("SDK stdioは実行中取消を伝播してOwner joinと意味結果を保持する", async () => {
  const input = new PassThrough();
  const sink = output();
  let started: () => void = () => {};
  const start = new Promise<void>((resolve) => {
    started = resolve;
  });
  let cancelled: () => void = () => {};
  const cancellation = new Promise<void>((resolve) => {
    cancelled = resolve;
  });
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let settled = false;
  const running = runMcpStdioFixture(
    async (_raw, signal) => {
      started();
      await new Promise<void>((resolve) =>
        signal.addEventListener(
          "abort",
          () => {
            cancelled();
            resolve();
          },
          { once: true },
        ),
      );
      await gate;
      return protocolComplete(1, {
        content: [],
        structuredContent: {
          cleanupConfirmed: false,
          manualRecoveryRequired: true,
        },
      });
    },
    input,
    sink.stream,
  );
  void running.then(() => {
    settled = true;
  });
  try {
    input.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { _meta: SDK_META, name: "fixture", arguments: {} },
      })}\n`,
    );
    await start;
    input.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        method: "notifications/cancelled",
        params: { requestId: 1, _meta: SDK_META },
      })}\n`,
    );
    await cancellation;
    assert.equal(settled, false);
    release();
    input.end();
    const result = await running;
    assert.equal(result.semanticResultObserved, true);
    assert.equal(result.cleanupConfirmed, false);
    assert.equal(result.manualRecoveryRequired, true);
    assert.equal(sink.read(), "");
    assert.equal(input.listenerCount("data"), 0);
  } finally {
    release();
    input.end();
    await running;
  }
});

/**
 * 高水準SDKを使う両通信方式で、応答を失った処理の終了と回復情報を追跡する。
 * @trace EST-IT-002
 * @boundary ローカルHTTP／stdioストリームと合成Tool。実AI・実回復・保存なし。
 */
test("高水準MCP SDKはHTTP切断とstdio通知を実行側へ伝え、回復結果まで待つ", {
  timeout: 10_000,
}, async () => {
  const tool = "crdd.list_projects";
  const inputSchema = fromJsonSchema({
    type: "object",
    properties: {},
    additionalProperties: false,
  });
  const bearerToken = "local-mcp-lifecycle-fixture";
  const call = {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { _meta: SDK_META, name: tool, arguments: {} },
  };
  const recovery = {
    cleanupConfirmed: false,
    manualRecoveryRequired: true,
    effectState: "unknown",
    recoveryIds: ["host.fixture"],
    recoveryObligations: [{ kind: "host", recoveryId: "host.fixture" }],
  };
  for (const transport of ["http", "stdio"] as const) {
    const started = executionGate();
    const cancelled = executionGate();
    const release = executionGate();
    const deadline = AbortSignal.timeout(2500);
    const waitFor = (phase: string, operation: Promise<void>) =>
      new Promise<void>((resolve, reject) => {
        const onTimeout = () => reject(new Error(`${transport}: ${phase}`));
        if (deadline.aborted) return onTimeout();
        deadline.addEventListener("abort", onTimeout, { once: true });
        void operation.then(() => {
          deadline.removeEventListener("abort", onTimeout);
          resolve();
        });
      });
    let ownerResult: typeof recovery | undefined;
    let cancellationSourceObserved = false;
    let calls = 0;
    const factory: McpServerFactory = {
      async createServer(_raw, transportSignal, observe) {
        const server = new McpServer(
          { name: "crdd-mcp-lifecycle-fixture", version: "1" },
          { capabilities: { tools: { listChanged: false } } },
        );
        server.registerTool(
          tool,
          { inputSchema },
          async (_args: unknown, context: ServerContext) => {
            const signal = AbortSignal.any([
              transportSignal,
              context.mcpReq.signal,
            ]);
            const pending = (async () => {
              calls++;
              await new Promise<void>((resolve) => {
                const onAbort = () => {
                  cancellationSourceObserved =
                    transport === "http"
                      ? transportSignal.aborted
                      : context.mcpReq.signal.aborted &&
                        !transportSignal.aborted;
                  cancelled.resolve();
                  resolve();
                };
                if (signal.aborted) onAbort();
                else signal.addEventListener("abort", onAbort, { once: true });
                started.resolve();
              });
              await release.promise;
              ownerResult = recovery;
              return protocolComplete(call.id, {
                content: [],
                structuredContent: recovery,
                isError: true,
              });
            })();
            observe?.(pending, context.mcpReq.signal);
            return (await pending).result;
          },
        );
        return server.server;
      },
    };
    if (transport === "http") {
      const listener = await startMcpHttpFixture(factory, {
        port: 0,
        bearerToken,
      });
      const socket = new AbortController();
      const request = fetch(
        `http://${listener.host}:${listener.port}${listener.endpoint}`,
        {
          method: "POST",
          signal: socket.signal,
          headers: {
            authorization: `Bearer ${bearerToken}`,
            accept: "application/json, text/event-stream",
            "content-type": "application/json",
            "mcp-protocol-version": "2026-07-28",
            "mcp-method": call.method,
            "mcp-name": tool,
          },
          body: JSON.stringify(call),
        },
      );
      const reply = request.then(
        (response) => ({ status: response.status }),
        (error: unknown) => ({ error }),
      );
      try {
        await waitFor("実行開始を観測できない", started.promise);
        assert.equal(cancellationSourceObserved, false);
        socket.abort();
        assert.ok("error" in (await reply));
        await waitFor("切断が実行側へ届かない", cancelled.promise);
        assert.equal(cancellationSourceObserved, true);
        let closed = false;
        let resultAtClose: typeof recovery | undefined;
        const end = listener.close().then(() => {
          closed = true;
          resultAtClose = ownerResult;
        });
        await waitForWorkTimer("next_turn");
        assert.equal(closed, false);
        assert.equal(ownerResult, undefined);
        release.resolve();
        await end;
        assert.deepEqual(resultAtClose, recovery);
      } finally {
        socket.abort();
        release.resolve();
        await listener.close();
      }
    } else {
      const input = new PassThrough();
      const sink = output();
      let ended = false;
      let resultAtClose: typeof recovery | undefined;
      const running = runMcpStdioFixture(
        factory,
        input,
        sink.stream,
        deadline,
      ).then((result) => {
        ended = true;
        resultAtClose = ownerResult;
        return result;
      });
      try {
        input.write(`${JSON.stringify(call)}\n`);
        await waitFor("実行開始を観測できない", started.promise);
        assert.equal(cancellationSourceObserved, false);
        input.write(
          `${JSON.stringify({
            jsonrpc: "2.0",
            method: "notifications/cancelled",
            params: {
              requestId: call.id,
              _meta: { ...SDK_META, progressToken: 0 },
            },
          })}\n`,
        );
        await waitForWorkTimer("next_turn");
        assert.equal(cancellationSourceObserved, false);
        input.write(
          `${JSON.stringify({
            jsonrpc: "2.0",
            method: "notifications/cancelled",
            params: {
              requestId: call.id,
              _meta: {
                ...SDK_META,
                "io.modelcontextprotocol/protocolVersion": "2099-01-01",
              },
            },
          })}\n`,
        );
        await waitForWorkTimer("next_turn");
        assert.equal(cancellationSourceObserved, false);
        for (const extra of [
          {
            _meta: {
              ...SDK_META,
              "io.modelcontextprotocol/protocolVersion": 1,
            },
          },
          { _meta: SDK_META, unexpectedParameter: true },
        ]) {
          input.write(
            `${JSON.stringify({
              jsonrpc: "2.0",
              method: "notifications/cancelled",
              params: { requestId: call.id, ...extra },
            })}\n`,
          );
          await waitForWorkTimer("next_turn");
          assert.equal(cancellationSourceObserved, false);
        }
        input.write(
          `${JSON.stringify({
            jsonrpc: "2.0",
            method: "notifications/cancelled",
            params: {
              requestId: call.id,
              _meta: { ...SDK_META, unexpectedMetadata: true },
            },
          })}\n`,
        );
        await waitFor("取消通知が実行側へ届かない", cancelled.promise);
        assert.equal(cancellationSourceObserved, true);
        input.end();
        await waitForWorkTimer("next_turn");
        assert.equal(ended, false);
        assert.equal(ownerResult, undefined);
        release.resolve();
        const end = await running;
        assert.deepEqual(resultAtClose, recovery);
        // 応答は不正通知の拒否だけ。従来どおり有効な取消には応答しない。
        const invalidNotification = {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32600, message: "Invalid Request" },
        };
        assert.deepEqual(
          sink
            .read()
            .trim()
            .split("\n")
            .map((line) => JSON.parse(line)),
          [invalidNotification, invalidNotification, invalidNotification],
        );
        assert.equal(end.semanticResultObserved, true);
        assert.equal(end.cleanupConfirmed, false);
        assert.equal(end.manualRecoveryRequired, true);
        assert.equal(input.listenerCount("data"), 0);
      } finally {
        release.resolve();
        input.end();
        await running;
        input.destroy();
        sink.stream.destroy();
      }
    }
    assert.equal(calls, 1);
    assert.deepEqual(ownerResult, recovery);
  }
});

/**
 * 解析済み待機要求の総量超過を停止へ接続する。
 * @responsibility SDKの一frame上限だけへ入力制限を縮めない。
 * @trace EST-IT-002
 * @precondition 一要求をSignalまで保留するOwnerと多数の小frame。
 * @stimulus 実行中に128KiBを超える待機frameを投入する。
 * @observation 開始回数、取消、終了状態とListenerを確認する。
 * @oracle 後続Ownerは開始せずblocked、開始済みOwnerはjoinする。
 * @cleanup stdinを閉じ実行Promiseをjoinする。
 * @boundary 外部Queue総量とSDK一要求接続。
 */
test("SDK stdioは小frameの待機総量でも128KiBを強制する", async () => {
  const input = new PassThrough();
  const sink = output();
  let started: () => void = () => {};
  const start = new Promise<void>((resolve) => {
    started = resolve;
  });
  let calls = 0;
  const running = runMcpStdioFixture(
    async (_raw, signal) => {
      calls += 1;
      started();
      await new Promise<void>((resolve) =>
        signal.addEventListener("abort", () => resolve(), { once: true }),
      );
      return protocolComplete(1, { content: [] });
    },
    input,
    sink.stream,
  );
  const line = `${JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { _meta: SDK_META, name: "fixture", arguments: {} },
  })}\n`;
  try {
    input.write(line);
    await start;
    input.write(line.repeat(1000));
    input.end();
    assert.equal((await running).status, "blocked");
    assert.equal(calls, 1);
    assert.equal(input.listenerCount("data"), 0);
  } finally {
    input.end();
    await running;
  }
});

const TOKEN = "integration-boundary-token-0123456789abcdef";

/**
 * outputのTest準備責務を実行する。
 *
 * @responsibility outputがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace EST-IT-001
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus outputを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary EST-IT-001=Direct Boundary: mcp Test Source→対象契約
 */
function output() {
  let content = "";
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      content += String(chunk);
      callback();
    },
  });
  return { stream, read: () => content };
}

/** EOFは通信中のToolを取り消し、担当処理が閉じるまで待つ。 @trace EST-IT-001 */
test("stdio blockはparent EOFで進行要求を取消してjoin後に終了する", {
  timeout: 10_000,
}, async () => {
  const input = new PassThrough();
  const sink = output();
  const started = executionGate();
  const cancelled = executionGate();
  const release = executionGate();
  const running = runMcpStdioFixture(
    async (_raw, signal) => {
      await new Promise<void>((resolve) => {
        const cancel = () => {
          cancelled.resolve();
          resolve();
        };
        if (signal.aborted) cancel();
        else signal.addEventListener("abort", cancel, { once: true });
        started.resolve();
      });
      await release.promise;
      return protocolComplete(1, {
        content: [],
        structuredContent: {
          reason: "fixture_parent_lost",
          cleanupConfirmed: true,
          manualRecoveryRequired: false,
        },
      });
    },
    input,
    sink.stream,
  );
  try {
    input.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { _meta: SDK_META, name: "crdd.list_projects", arguments: {} },
      })}\n`,
    );
    await started.promise;
    input.end();
    await cancelled.promise;
    release.resolve();
    const result = await running;
    assert.equal(result.status, "completed");
    assert.equal(result.semanticResultObserved, true);
    assert.match(sink.read(), /fixture_parent_lost/u);
  } finally {
    input.end();
    release.resolve();
    await running;
  }
});

/**
 * HTTP blockはidle接続とlistenerをcloseで回収し、再接続を拒否するを検証する。
 *
 * @responsibility HTTP blockはidle接続とlistenerをcloseで回収し、再接続を拒否するの合否判定を所有する。
 * @trace EST-IT-002
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus HTTP blockはidle接続とlistenerをcloseで回収し、再接続を拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary EST-IT-002=Direct Boundary: mcp Test Source→対象契約
 */
test("HTTP blockはidle接続とlistenerをcloseで回収し、再接続を拒否する", async () => {
  const server = await startMcpHttpFixture(createMcpServerFactory({}), {
    port: 0,
    bearerToken: TOKEN,
  });
  const socket = createConnection({ host: server.host, port: server.port });
  const closed = new Promise<void>((resolve) => socket.once("close", resolve));
  await new Promise<void>((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("error", reject);
  });
  assert.deepEqual(await server.close(), {
    status: "completed",
    cleanupConfirmed: true,
  });
  await closed;
  assert.deepEqual(await server.close(), {
    status: "completed",
    cleanupConfirmed: true,
  });
  await assert.rejects(
    new Promise<void>((resolve, reject) => {
      const request = http.request(
        {
          host: server.host,
          port: server.port,
          path: server.endpoint,
          method: "POST",
        },
        () => resolve(),
      );
      request.once("error", reject);
      request.end();
    }),
  );
});

/** 未着の本文を待つ要求は終了させ、新しい診断用の接続は残す。 @trace EST-IT-002 */
test("HTTPの要求収束では送信途中の本文を打ち切るが待受けは閉じない", {
  timeout: 10_000,
}, async () => {
  const transport = createApiServer();
  const entered = executionGate();
  const joined = executionGate();
  let aborted = false;
  transport.server.on(
    "request",
    transport.handleRequest(async (request, response, signal) => {
      if (request.url === "/health") {
        response.end();
        return;
      }
      entered.resolve();
      try {
        await readJsonRequestBody(request, 1_024);
      } finally {
        aborted = signal.aborted;
        joined.resolve();
      }
    }),
  );
  await new Promise<void>((resolve, reject) => {
    transport.server.once("error", reject);
    transport.server.listen(0, "127.0.0.1", resolve);
  });
  const address = transport.server.address();
  assert.ok(address && typeof address !== "string");
  const socket = createConnection({ host: "127.0.0.1", port: address.port });
  socket.on("error", () => {});
  const closed = new Promise<void>((resolve) =>
    socket.once("close", () => resolve()),
  );
  try {
    socket.write(
      "POST /pending HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\nContent-Length: 50\r\n\r\n{",
    );
    await entered.promise;
    await transport.drainRequests();
    await joined.promise;
    await closed;
    assert.equal(aborted, true);
    assert.equal(
      (await fetch(`http://127.0.0.1:${address.port}/health`)).status,
      200,
    );
  } finally {
    socket.destroy();
    await transport.close();
  }
});

test("HTTPのSDK Factory生成中に終了するとToolを開始せずServerの回収を待つ", {
  timeout: 10_000,
}, async (t) => {
  const entered = executionGate();
  const cancelled = executionGate();
  const finishCreation = executionGate();
  const closingProduct = executionGate();
  const finishClose = executionGate();
  let calls = 0;
  let closes = 0;
  const listener = await startMcpHttpFixture(
    {
      async createServer(_request, signal) {
        signal.addEventListener("abort", cancelled.resolve, { once: true });
        entered.resolve();
        await finishCreation.promise;
        const product = new Server(
          { name: "fixture", version: "1" },
          { capabilities: { tools: {} } },
        );
        product.setRequestHandler("tools/list", () => {
          calls++;
          return { tools: [] };
        });
        const close = product.close.bind(product);
        t.mock.method(product, "close", async () => {
          closes++;
          closingProduct.resolve();
          await finishClose.promise;
          await close();
        });
        return product;
      },
    },
    { port: 0, bearerToken: TOKEN },
  );
  const connection = new AbortController();
  const output = fetch(
    `http://${listener.host}:${listener.port}${listener.endpoint}`,
    {
      method: "POST",
      signal: connection.signal,
      headers: {
        authorization: `Bearer ${TOKEN}`,
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
        "mcp-protocol-version": "2026-07-28",
        "mcp-method": "tools/list",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "pending-factory",
        method: "tools/list",
        params: { _meta: SDK_META },
      }),
    },
  );
  const disconnected = assert.rejects(output);
  try {
    await Promise.race([
      entered.promise,
      output.then(() => assert.fail("factory_not_entered")),
    ]);
    let listenerClosed = false;
    const shutdown = listener.close().then((result) => {
      listenerClosed = true;
      return result;
    });
    await cancelled.promise;
    connection.abort();
    await disconnected;
    assert.equal(listenerClosed, false);
    assert.equal(closes, 0);
    finishCreation.resolve();
    await closingProduct.promise;
    assert.equal(listenerClosed, false);
    assert.equal(calls, 0);
    finishClose.resolve();
    await shutdown;
    assert.equal(closes, 1);
    assert.equal(calls, 0);
  } finally {
    connection.abort();
    finishCreation.resolve();
    finishClose.resolve();
    await listener.close();
    await disconnected;
  }
});

test("MCP HTTPは同じ本人の本文受信2枠が満杯なら503でToolを開始しない", {
  timeout: 10_000,
}, async (t) => {
  const transport = createApiServer();
  const reserve = createSharedBodyAdmission();
  const admitted = [executionGate(), executionGate()];
  let arrivals = 0;
  const { handle } = createMcpHttpRequestHandler(
    fixtureMcpHttpAccess((token) =>
      token === TOKEN
        ? { createServer: () => assert.fail("不完全な本文からToolを開始した") }
        : null,
    ),
    {
      closeRejectedSharedBody,
      matchesPublicDeploymentHeaders,
      reserveBody: () => {
        const release = reserve("fixture-user");
        if (release) admitted[arrivals++]?.resolve();
        return release;
      },
    },
  );
  const { server } = transport;
  t.after(() => {
    server.closeAllConnections();
    return transport.close();
  });
  server.on("request", transport.handleRequest(handle));
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const endpoint = `http://127.0.0.1:${address.port}/mcp`;
  const headers = {
    authorization: `Bearer ${TOKEN}`,
    accept: "application/json, text/event-stream",
    "content-type": "application/json",
  };
  const active = [];
  try {
    for (const ready of admitted) {
      const req = http.request(endpoint, { method: "POST", headers });
      const status = new Promise<number | undefined>((resolve, reject) => {
        req.once("response", (res) => {
          res.resume();
          resolve(res.statusCode);
        });
        req.once("error", reject);
      });
      void status.catch(() => {});
      active.push({ req, status });
      req.write("{");
      await Promise.race([
        ready.promise,
        status.then((code) => assert.fail(`本文受信前にHTTP ${code}が返った`)),
      ]);
    }
    const rejected = await fetch(endpoint, {
      method: "POST",
      headers,
      body: "{}",
      signal: AbortSignal.timeout(3_000),
    });
    assert.equal(rejected.status, 503);
    assert.deepEqual(await rejected.json(), {
      jsonrpc: "2.0",
      id: null,
      error: { code: -32603, message: "Request body capacity unavailable" },
    });
    for (const { req, status } of active) {
      req.end();
      assert.equal(await status, 400);
    }
    const release = reserve("fixture-user");
    assert.ok(release);
    release();
  } finally {
    for (const { req } of active) req.destroy();
  }
});

/**
 * 公式SDKへの搬送でTool結果を二重包装せず、既存の入口拒否を保持する。
 * @responsibility SDK標準応答とCRDDの閉じた公開操作・JSON入力境界を実HTTPで照合する。
 * @trace EST-IT-002
 * @precondition 合成Handlerと動的localhost Portだけを使用する。
 * @stimulus 正常Tool、重複key、SDK組込みの未公開pingを送信する。
 * @observation Handler回数、HTTP status、JSON結果、cache-control。
 * @oracle 正常一回のTool結果だけを公開し、拒否要求の意味処理0。応答二重包装なし。
 * @cleanup 全経路でServer closeとListener回収を待つ。
 * @boundary 実localhost HTTP→公式SDK Node→合成意味Handler。
 */
test("SDK HTTPはTool結果と入口拒否を維持する", async (t) => {
  let calls = 0;
  const server = await startMcpHttpFixture(
    async () => {
      calls++;
      return {
        jsonrpc: "2.0",
        id: 1,
        result: {
          resultType: "complete",
          content: [{ type: "text", text: "synthetic result" }],
          structuredContent: { observed: true },
          isError: false,
        },
      };
    },
    { port: 0, bearerToken: TOKEN },
  );
  t.after(async () => {
    await server.close();
  });
  const params = {
    _meta: {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientCapabilities": {},
    },
    name: "synthetic.tool",
    arguments: {},
  };
  const headers = {
    authorization: `Bearer ${TOKEN}`,
    accept: "application/json, text/event-stream",
    "content-type": "application/json",
    "mcp-protocol-version": "2026-07-28",
    "mcp-method": "tools/call",
    "mcp-name": "synthetic.tool",
  };
  const response = await fetch(
    `http://${server.host}:${server.port}${server.endpoint}`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params,
      }),
    },
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const output = (await response.json()) as { result: Record<string, unknown> };
  assert.deepEqual(output.result.structuredContent, { observed: true });
  assert.equal(Object.hasOwn(output.result, "jsonrpc"), false);
  assert.equal(Object.hasOwn(output.result, "result"), false);
  assert.equal(calls, 1);
  for (const [invalidHeaders, status] of [
    [{ accept: "text/event-stream" }, 400],
    [{ "content-type": "text/plain" }, 415],
    [{ origin: "https://fixture.invalid" }, 403],
  ] as const) {
    const rejected = await fetch(
      `http://${server.host}:${server.port}${server.endpoint}`,
      {
        method: "POST",
        headers: { ...headers, ...invalidHeaders },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params,
        }),
      },
    );
    assert.equal(rejected.status, status);
    await rejected.arrayBuffer();
    assert.equal(calls, 1);
  }
  const duplicate = await fetch(
    `http://${server.host}:${server.port}${server.endpoint}`,
    {
      method: "POST",
      headers,
      body: `{"jsonrpc":"2.0","id":1,"id":2,"method":"tools/call","params":${JSON.stringify(params)}}`,
    },
  );
  assert.equal(duplicate.status, 400);
  await duplicate.arrayBuffer();
  const { "mcp-name": _name, ...pingHeaders } = headers;
  const ping = await fetch(
    `http://${server.host}:${server.port}${server.endpoint}`,
    {
      method: "POST",
      headers: { ...pingHeaders, "mcp-method": "ping" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "ping",
        params: { _meta: params._meta },
      }),
    },
  );
  assert.equal(ping.status, 404);
  await ping.arrayBuffer();
  assert.equal(calls, 1);
});

/**
 * SDK callbackへ同期例外が届いても内部文言を公開しない。
 * @responsibility HandlerのthrowをSDK既定例外応答へ直接透過させない。
 * @trace EST-IT-002
 * @precondition 秘密を含まない合成の内部文言だけを使う。
 * @stimulus Tool HandlerがPromiseを返す前にthrowする。
 * @observation HTTP応答本文とServer終了結果。
 * @oracle 固定Internal errorだけを公開し内部文言なし。要求処理の再実行なし。
 * @cleanup Server closeとListener回収を待つ。
 * @boundary 実HTTP→SDK callback→同期throw。
 */
test("SDK HTTPは同期Handler例外を非開示にする", async (t) => {
  let calls = 0;
  const server = await startMcpHttpFixture(
    () => {
      calls++;
      throw new Error("fixture-private-detail");
    },
    { port: 0, bearerToken: TOKEN },
  );
  t.after(async () => {
    await server.close();
  });
  const response = await fetch(
    `http://${server.host}:${server.port}${server.endpoint}`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${TOKEN}`,
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
        "mcp-protocol-version": "2026-07-28",
        "mcp-method": "tools/call",
        "mcp-name": "synthetic.tool",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          _meta: {
            "io.modelcontextprotocol/protocolVersion": "2026-07-28",
            "io.modelcontextprotocol/clientCapabilities": {},
          },
          name: "synthetic.tool",
          arguments: {},
        },
      }),
    },
  );
  const content = await response.text();
  assert.doesNotMatch(content, /fixture-private-detail/u);
  assert.match(content, /Internal error/u);
  assert.equal(calls, 1);
});
