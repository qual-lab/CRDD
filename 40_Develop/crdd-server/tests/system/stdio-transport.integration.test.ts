/**
 * mcp:system:stdioの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility mcp:system:stdioが所有する検証責務を実行する。
 * @trace EST-ST-012
 * @level ST
 * @scope mcp、project、runtime、stdio
 * @boundary EST-ST-012=System/E2E: MCP stdio入口→Application→応答stream
 */

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { PassThrough, Readable, Writable } from "node:stream";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { withCallerPlan } from "../../../execution-model/tests/fixtures/execution-plan.ts";
import { objectiveRunTools } from "../../src/transport/mcp-types.ts";
import { runCoordinatorStdioFixture } from "../fixtures/sdk-request.ts";
import { runMcpStdioFixture } from "../support/mcp-factory.ts";

/**
 * 公式Clientが公開stdio入口で一覧とToolを往復できることを確認する。
 * @responsibility SDKの規格選択・metadata・結果搬送を公開Processで照合する。
 * @trace EST-ST-012
 * @precondition ローカルRepositoryと固定SDK版のみを利用する。
 * @stimulus modern規格を固定して接続し、Project一覧Toolと同じProcessのOpenAPIを取得する。
 * @observation discover、SDK Server識別名、両通信方式の公開操作、実行結果とClient closeを確認する。
 * @oracle Server識別名はcrdd-mcp。HTTP専用操作を除く全OpenAPI IDはstdioのTool名と一対一で対応する。
 * @cleanup Client closeで自己生成子Processとstdioを回収する。
 * @boundary 公式SDK Client→配布Launcher→stdio→専門Owner。
 */
test("公式SDK Clientは公開stdioのdiscover・一覧・実行を利用できる", async () => {
  const root = fileURLToPath(new URL("../../../..", import.meta.url));
  const client = new Client(
    { name: "crdd-synthetic-test", version: "1" },
    { versionNegotiation: { mode: { pin: "2026-07-28" } } },
  );
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [
      path.join(root, "template/tools/crdd-server.ts"),
      "--mcp-stdio",
      "--docs",
    ],
    cwd: root,
    stderr: "pipe",
  });
  let diagnostic = "";
  let announce = (_address: string): void => {};
  const announced = new Promise<string>((resolve) => {
    announce = resolve;
  });
  transport.stderr?.on("data", (chunk: Buffer) => {
    diagnostic += chunk.toString("utf8");
    const address = /^CRDD Server: (http:\/\/127\.0\.0\.1:\d+)\r?\n/mu.exec(
      diagnostic,
    )?.[1];
    if (address) announce(address);
  });
  let startupDeadline: ReturnType<typeof setTimeout> | undefined;
  try {
    await client.connect(transport);
    assert.equal(client.getServerVersion()?.name, "crdd-mcp");
    const listing = await client.listTools();
    assert.ok(listing.tools.some((tool) => tool.name === "crdd.list_projects"));
    assert.ok(
      listing.tools.some((tool) => tool.name === objectiveRunTools.cancel),
    );
    const address = await Promise.race([
      announced,
      new Promise<never>((_, reject) => {
        startupDeadline = setTimeout(
          () => reject(new Error("HTTP address not announced on stderr")),
          5_000,
        );
      }),
    ]);
    const spec = await fetch(`${address}/openapi.json`, {
      signal: AbortSignal.timeout(5_000),
    });
    assert.equal(spec.status, 200);
    const { paths } = (await spec.json()) as {
      paths: Record<string, Record<string, { operationId: string }>>;
    };
    const operations = Object.values(paths).flatMap((item) =>
      Object.entries(item)
        .filter(([method]) =>
          /^(get|post|put|patch|delete|options|trace)$/u.test(method),
        )
        .map(([, { operationId }]) => operationId),
    );
    const httpOnly = [
      "get_server_health",
      "get_workbench_overview",
      "get_workbench_context",
      "get_project",
      "get_change_document",
      "get_owner_artifact",
      "read_repository_tree",
      "read_repository_file_diff",
      "read_ai_selection",
      "save_ai_selection",
      "read_current_ai_request",
      "get_ai_request",
      "start_ai_request",
      "select_ai_request",
      "cancel_ai_request",
      "stage_repository_path",
      "unstage_repository_path",
      "create_commit",
      "push_commit",
    ];
    // HEADの操作IDはGETのHTTP用補助であり、独立したMCP Toolにはしない。
    for (const operation of httpOnly)
      assert.ok(
        operations.includes(operation),
        `HTTP-only operation: ${operation}`,
      );
    assert.deepEqual(
      listing.tools.map(({ name }) => name).sort(),
      operations
        .filter((name) => !httpOnly.includes(name))
        .map((name) => `crdd.${name}`)
        .sort(),
    );
    const result = await client.callTool({
      name: "crdd.list_projects",
      arguments: {},
    });
    assert.notEqual(result.isError, true);
    assert.ok(result.structuredContent);
  } finally {
    clearTimeout(startupDeadline);
    await client.close();
  }
});

/**
 * outputのTest準備責務を実行する。
 *
 * @responsibility outputがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace EST-ST-012
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus outputを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary EST-ST-012=Direct Boundary: mcp Test Source→対象契約
 */
function output(afterWrite?: () => void) {
  let content = "";
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      content += String(chunk);
      callback();
      afterWrite?.();
    },
  });
  return { stream, read: () => content };
}

function stdioBarrier() {
  let resolve = () => {};
  const promise = new Promise<void>((ready) => {
    resolve = ready;
  });
  return { promise, resolve };
}

test("stdioの状態照会と明示取消だけが実行中の要求に割り込む", {
  timeout: 10_000,
}, async (t) => {
  const input = new PassThrough();
  t.after(() => {
    input.destroy();
  });
  const launched = stdioBarrier();
  const cancelled = stdioBarrier();
  const final = stdioBarrier();
  const events: string[] = [];
  const sink = output(() => {
    if (sink.read().trim().split("\n").length === 4) final.resolve();
  });
  const send = (id: string, name: string) =>
    input.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id,
        method: "tools/call",
        params: {
          name,
          arguments: {},
          _meta: {
            "io.modelcontextprotocol/protocolVersion": "2026-07-28",
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
      })}\n`,
    );
  const running = runMcpStdioFixture(
    async (raw, signal) => {
      const {
        id,
        params: { name },
      } = raw as { id: string; params: { name: string } };
      events.push(id);
      if (name === objectiveRunTools.start) {
        launched.resolve();
        await Promise.race([
          cancelled.promise,
          new Promise<void>((resolve) =>
            signal.addEventListener("abort", () => resolve(), { once: true }),
          ),
        ]);
      }
      if (name === objectiveRunTools.cancel) cancelled.resolve();
      return { jsonrpc: "2.0", id, result: { content: [] } };
    },
    input,
    sink.stream,
  );
  send("start", objectiveRunTools.start);
  await launched.promise;
  send("ordinary", "crdd.list_projects");
  send("state", objectiveRunTools.state);
  send("cancel", objectiveRunTools.cancel);
  await final.promise;
  input.end();
  assert.equal((await running).status, "completed");
  assert.deepEqual(events, ["start", "state", "cancel", "ordinary"]);
  assert.deepEqual(
    sink
      .read()
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line).id),
    ["state", "cancel", "start", "ordinary"],
  );
  assert.equal(input.listenerCount("data"), 0);
  assert.equal(sink.stream.listenerCount("error"), 0);
});

test("stdioのObjective実行中は同一要求IDを別の取消に割り当てない", {
  timeout: 10_000,
}, async (t) => {
  const input = new PassThrough();
  t.after(() => {
    input.destroy();
  });
  const launched = stdioBarrier();
  const sink = output();
  let deliveries = 0;
  const send = (name: string) =>
    input.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: "same",
        method: "tools/call",
        params: {
          name,
          arguments: {},
          _meta: {
            "io.modelcontextprotocol/protocolVersion": "2026-07-28",
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
      })}\n`,
    );
  const running = runMcpStdioFixture(
    async (_raw, signal) => {
      deliveries++;
      await new Promise<void>((resolve) => {
        signal.addEventListener("abort", () => resolve(), { once: true });
        launched.resolve();
      });
      return { jsonrpc: "2.0", id: "same", result: { content: [] } };
    },
    input,
    sink.stream,
  );
  send(objectiveRunTools.start);
  await launched.promise;
  send(objectiveRunTools.cancel);
  assert.equal((await running).status, "blocked");
  assert.equal(deliveries, 1);
  assert.equal(input.listenerCount("data"), 0);
});

test("stdioのEOFと重複IDは実行と状態照会の両方を取消し終了を待つ", {
  timeout: 10_000,
}, async (t) => {
  for (const duplicate of [false, true])
    await t.test(
      duplicate ? "状態照会のIDを再利用した取消を配送しない" : "EOF",
      async (scenario) => {
        const input = new PassThrough();
        scenario.after(() => {
          input.destroy();
        });
        const start = stdioBarrier();
        const state = stdioBarrier();
        const cancellation = stdioBarrier();
        const release = stdioBarrier();
        const observed = new Set<string>();
        const deliveries: string[] = [];
        const sink = output();
        const send = (id: string, name: string) =>
          input.write(
            `${JSON.stringify({
              jsonrpc: "2.0",
              id,
              method: "tools/call",
              params: {
                name,
                arguments: {},
                _meta: {
                  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
                  "io.modelcontextprotocol/clientCapabilities": {},
                },
              },
            })}\n`,
          );
        let closed = false;
        const running = runMcpStdioFixture(
          async (raw, signal) => {
            const { id } = raw as { id: string };
            deliveries.push(id);
            await new Promise<void>((resolve) => {
              signal.addEventListener("abort", () => resolve(), { once: true });
              (id === "start" ? start : state).resolve();
            });
            observed.add(id);
            if (observed.size === 2) cancellation.resolve();
            await release.promise;
            return { jsonrpc: "2.0", id, result: { content: [] } };
          },
          input,
          sink.stream,
        ).finally(() => {
          closed = true;
        });
        send("start", objectiveRunTools.start);
        await start.promise;
        send("state", objectiveRunTools.state);
        await state.promise;
        if (duplicate) send("state", objectiveRunTools.cancel);
        else input.end();
        try {
          await cancellation.promise;
          assert.equal(closed, false);
          assert.deepEqual([...observed].sort(), ["start", "state"]);
        } finally {
          release.resolve();
          assert.equal(
            (await running).status,
            duplicate ? "blocked" : "completed",
          );
        }
        assert.deepEqual(deliveries, ["start", "state"]);
        assert.equal(input.listenerCount("data"), 0);
        assert.equal(sink.stream.listenerCount("error"), 0);
      },
    );
});

/**
 * stdio process transports one bounded MCP request and closes on parent EOFを検証する。
 *
 * @responsibility stdio process transports one bounded MCP request and closes on parent EOFの合否判定を所有する。
 * @trace EST-ST-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus stdio process transports one bounded MCP request and closes on parent EOFの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary EST-ST-012=Direct Boundary: mcp Test Source→対象契約
 */
test("stdio process transports one bounded MCP request and closes on parent EOF", async () => {
  const input = new PassThrough();
  const sink = output(() => input.end());
  const request = {
    jsonrpc: "2.0",
    id: 1,
    method: "server/discover",
    params: {
      _meta: {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientCapabilities": {},
      },
    },
  };
  const pending = runCoordinatorStdioFixture(
    {
      resolvePrincipalId: () => "principal-a",
      runObjective: async () => assert.fail("objective not expected"),
      getProjectState: async () => assert.fail("state query not expected"),
    },
    input,
    sink.stream,
  );
  input.write(`${JSON.stringify(request)}\n`);
  const result = await pending;
  assert.equal(result.status, "completed");
  assert.equal(result.reason, "mcp_stdio_closed");
  const response = JSON.parse(sink.read());
  assert.equal(response.id, 1);
  assert.equal(response.result.resultType, "complete");
});

/**
 * 通常配布LauncherにWorkspace二Toolが実接続されていることを確認する。
 * @responsibility Adapter単独試験を公開入口完成と誤認しない。
 * @trace EST-ST-012
 * @precondition 現在Repository内の通常tools入口。
 * @stimulus tools/listを実子Processへ一回配送する。
 * @observation 閉SchemaとTool名、正常Process終了。
 * @oracle Root・callback・参照解放申告を公開Schemaに持たない。
 * @cleanup stdin EOFと同期子Process終了。生成物なし。
 * @boundary 通常stdio配布入口。Provider起動なし。
 */
test("通常MCP LauncherはWorkspaceの読取りと明示操作を公開する", () => {
  const entry = fileURLToPath(
    new URL("../../../../template/tools/crdd-server.ts", import.meta.url),
  );
  const request = {
    jsonrpc: "2.0",
    id: "workspace-tools",
    method: "tools/list",
    params: {
      _meta: {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientCapabilities": {},
      },
    },
  };
  const result = spawnSync(process.execPath, [entry, "--mcp-stdio"], {
    cwd: path.dirname(entry),
    input: `${JSON.stringify(request)}\n`,
    encoding: "utf8",
    windowsHide: true,
    timeout: 10000,
  });
  assert.equal(result.status, 0, result.stderr);
  const response = JSON.parse(result.stdout);
  const tools = response.result.tools as {
    name: string;
    title?: string;
    annotations: { readOnlyHint: boolean };
    inputSchema: unknown;
  }[];
  assert.equal(
    tools.some(({ name }) => name === "crdd.manage_workspace"),
    false,
  );
  for (const { name, annotations } of tools) {
    assert.equal(typeof annotations?.readOnlyHint, "boolean", name);
  }
  for (const [name, title, readOnly] of [
    ["crdd.get_execution_plan", "実行計画の取得", true],
    ["crdd.list_objectives", "目標の一覧", true],
    ["crdd.list_tasks", "タスクの一覧", true],
    ["crdd.initialize_execution_definition", "実行定義の初期化", false],
    ["crdd.save_execution_plan", "実行計画の保存", false],
    ["crdd.create_objective", "目標の作成", false],
    ["crdd.update_objective", "目標の更新", false],
    ["crdd.delete_objective", "目標の削除", false],
    ["crdd.create_task", "タスクの作成", false],
    ["crdd.update_task", "タスクの更新", false],
    ["crdd.delete_task", "タスクの削除", false],
  ] as const) {
    const tool = tools.find((tool) => tool.name === name);
    assert.ok(tool, name);
    assert.equal(tool.title, title);
    assert.equal(tool.annotations.readOnlyHint, readOnly, name);
  }
  for (const name of [
    "crdd.list_workspaces",
    "crdd.get_workspace",
    "crdd.inspect_workspace",
    "crdd.create_workspace",
    "crdd.select_workspace",
    "crdd.rename_workspace",
    "crdd.hold_workspace",
    "crdd.merge_workspace",
    "crdd.discard_workspace",
  ]) {
    const tool = tools.find((tool) => tool.name === name);
    assert.ok(tool);
    assert.match(tool.title ?? "", /作業領域/u);
    assert.equal(
      tool.annotations.readOnlyHint,
      [
        "crdd.list_workspaces",
        "crdd.get_workspace",
        "crdd.inspect_workspace",
      ].includes(name),
      name,
    );
    assert.doesNotMatch(
      JSON.stringify(tool.inputSchema),
      /ownerRoot|authorize|referencesReleased|"operation"|"command"/u,
    );
  }
});

/**
 * stdio process rejects trailing and oversized frames without semantic effectsを検証する。
 *
 * @responsibility stdio process rejects trailing and oversized frames without semantic effectsの合否判定を所有する。
 * @trace EST-ST-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus stdio process rejects trailing and oversized frames without semantic effectsの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary EST-ST-012=Direct Boundary: mcp Test Source→対象契約
 */
test("stdio process rejects trailing and oversized frames without semantic effects", async () => {
  let effects = 0;
  const dependencies = {
    resolvePrincipalId: () => "principal-a",
    runObjective: async () => {
      effects += 1;
    },
    getProjectState: async () => {
      effects += 1;
    },
  };
  const trailing = await runCoordinatorStdioFixture(
    dependencies,
    Readable.from(["{}"]),
    output().stream,
  );
  const oversized = await runCoordinatorStdioFixture(
    dependencies,
    Readable.from(["x".repeat(128 * 1024 + 1)]),
    output().stream,
  );
  assert.equal(trailing.status, "blocked");
  assert.equal(oversized.status, "blocked");
  assert.equal(trailing.reason, "mcp_stdio_failed");
  assert.equal(oversized.reason, "mcp_stdio_failed");
  assert.equal(effects, 0);
});

/**
 * template toolsの公開入口はbounded MCP stdio processを提供するを検証する。
 *
 * @responsibility template toolsの公開入口はbounded MCP stdio processを提供するの合否判定を所有する。
 * @trace EST-ST-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus template toolsの公開入口はbounded MCP stdio processを提供するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary EST-ST-012=Direct Boundary: mcp Test Source→対象契約
 */
test("template toolsの公開入口はbounded MCP stdio processを提供する", () => {
  const entry = fileURLToPath(
    new URL("../../../../template/tools/crdd-server.ts", import.meta.url),
  );
  const request = JSON.stringify({
    jsonrpc: "2.0",
    id: "discover-1",
    method: "server/discover",
    params: {
      _meta: {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientCapabilities": {},
      },
    },
  });
  const result = spawnSync(process.execPath, [entry, "--mcp-stdio"], {
    cwd: path.dirname(entry),
    input: `${request}\n`,
    encoding: "utf8",
    windowsHide: true,
    timeout: 10_000,
  });
  assert.equal(result.status, 0, result.stderr);
  const response = JSON.parse(result.stdout);
  assert.equal(response.id, "discover-1");
  assert.equal(response.result.resultType, "complete");
});

/**
 * 配布MCP入口が現在RepositoryのProject Contextを五場面で返すことを検証する。
 *
 * @responsibility Repository単体利用でCredentialなしのProject Context取得を検証する。
 * @trace EST-ST-012
 * @precondition Repository Rootに現行PROJECT_CONTEXT.mdが存在する。
 * @stimulus crdd-mcp --mcp-stdioへcrdd.get_project_contextを送る。
 * @observation structuredContent内のProject、Sourceおよび五場面を取得する。
 * @oracle qual-lab.crddの五場面が固定順で返り、Runtime状態DTOへ変換されない。
 * @cleanup 子Processはstdin EOF後に終了し、一時資源を残さない。
 * @boundary EST-ST-012=Direct Boundary: mcp Test Source→対象契約
 */
test("template toolsの公開入口はRepository Project Contextを取得する", async (t) => {
  const entry = fileURLToPath(
    new URL("../../../../template/tools/crdd-server.ts", import.meta.url),
  );
  const request = JSON.stringify({
    jsonrpc: "2.0",
    id: "project-context-1",
    method: "tools/call",
    params: {
      _meta: {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientCapabilities": {},
      },
      name: "crdd.get_project_context",
      arguments: { projectId: "qual-lab.crdd" },
    },
  });
  const child = spawn(
    process.execPath,
    [entry, "--mcp-stdio", "--port", "0", "--docs"],
    {
      cwd: path.dirname(entry),
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    },
  );
  const exited = new Promise<number | null>((resolve) =>
    child.once("close", resolve),
  );
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await exited;
  });
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    stderr += String(chunk);
  });
  const response = await new Promise<{
    result: {
      structuredContent: {
        project: {
          projectId: string;
          sources: readonly {
            context: { scenes: readonly { key: string }[] };
          }[];
        };
      };
    };
  }>((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error("project_context_mcp_response_timeout"));
    }, 10_000);
    let stdout = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
      const newline = stdout.indexOf("\n");
      if (newline < 0) return;
      clearTimeout(timeout);
      try {
        resolve(JSON.parse(stdout.slice(0, newline)));
      } catch (error) {
        reject(error);
      }
    });
    child.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.stdin.write(`${request}\n`);
  });
  const address = /^CRDD Server: (http:\/\/127\.0\.0\.1:\d+)\r?$/mu.exec(
    stderr,
  )?.[1];
  assert.ok(address, "stdio mode announces the HTTP address to stderr");
  const view = await fetch(`${address}/api/workbench/overview`);
  assert.equal(view.status, 200);
  assert.equal((await view.json()).contract, "crdd/workbench/view/v1");
  const docs = await fetch(`${address}/openapi.json`);
  assert.equal(docs.status, 200);
  await docs.body?.cancel();
  const inactiveMcp = await fetch(`${address}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: request,
  });
  assert.equal(inactiveMcp.status, 404);
  await inactiveMcp.body?.cancel();
  child.stdin.end();
  const status = await exited;
  await assert.rejects(fetch(`${address}/health`));
  assert.equal(status, 0, stderr);
  const project = response.result.structuredContent.project;
  assert.equal(project.projectId, "qual-lab.crdd");
  const source = project.sources[0];
  assert.ok(source);
  assert.deepEqual(
    source.context.scenes.map((scene: Readonly<{ key: string }>) => scene.key),
    ["current", "risk", "decision", "reason", "next"],
  );
  assert.equal(
    Object.hasOwn(response.result.structuredContent, "requestId"),
    false,
  );
});

/**
 * MCP公開Launcherは未知の起動形式を意味処理前に拒否するを検証する。
 *
 * @responsibility MCP公開Launcherは未知の起動形式を意味処理前に拒否するの合否判定を所有する。
 * @trace EST-ST-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus MCP公開Launcherは未知の起動形式を意味処理前に拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary EST-ST-012=Direct Boundary: mcp Test Source→対象契約
 */
test("MCP公開Launcherは未知の起動形式を意味処理前に拒否する", () => {
  const entry = fileURLToPath(
    new URL("../../../../template/tools/crdd-server.ts", import.meta.url),
  );
  const result = spawnSync(process.execPath, [entry, "--unknown"], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 10_000,
  });
  assert.equal(result.status, 64);
  assert.equal(result.stderr.includes("使い方"), true);
  assert.equal(result.stdout, "");
});

/**
 * parent EOF aborts and joins an active semantic request before stdio closesを検証する。
 *
 * @responsibility parent EOF aborts and joins an active semantic request before stdio closesの合否判定を所有する。
 * @trace EST-ST-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus parent EOF aborts and joins an active semantic request before stdio closesの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary EST-ST-012=Direct Boundary: mcp Test Source→対象契約
 */
test("parent EOF aborts and joins an active semantic request before stdio closes", async () => {
  const input = new PassThrough();
  const sink = output();
  let isCancellationObserved = false;
  const running = runCoordinatorStdioFixture(
    {
      resolvePrincipalId: () => "principal-a",
      runObjective: async (_request, signal) =>
        new Promise((resolve) => {
          /**
           * cancelのTest準備責務を実行する。
           *
           * @responsibility cancelがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
           * @trace EST-ST-012
           * @precondition 呼出し元Test Caseが必要な入力を渡す。
           * @stimulus cancelを呼び出す。
           * @observation 返却値、生成fixtureまたは観測値を取得する。
           * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
           * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
           * @boundary EST-ST-012=Direct Boundary: mcp Test Source→対象契約
           */
          const cancel = () => {
            isCancellationObserved = true;
            resolve({
              contract: "crdd-coordinator/objective-intake/v4",
              status: "cancelled",
              reason: "coordinator_parent_lost",
              requestId: "request-parent-loss",
              projectId: "project-a",
              milestoneId: "milestone-a",
              queueId: null,
              projection: null,
              cleanupConfirmed: true,
              manualRecoveryRequired: false,
              processRestartRequired: false,
              recoveryIds: [],
              recoveryObligations: [],
              effectState: "settled",
            });
          };
          if (signal.aborted) cancel();
          else signal.addEventListener("abort", cancel, { once: true });
        }),
      getProjectState: async () => assert.fail("state query not expected"),
    },
    input,
    sink.stream,
  );
  const objectiveRequest = {
    jsonrpc: "2.0",
    id: "objective-parent-loss",
    method: "tools/call",
    params: {
      _meta: {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientCapabilities": {},
      },
      name: "crdd.start_run",
      arguments: withCallerPlan({
        requestId: "request-parent-loss",
        projectId: "project-a",
        milestoneId: "milestone-a",
        repositoryRevision: "a".repeat(40),
        objective: "Run until the parent disconnects.",
        acceptanceCriteria: ["Cancellation is observed."],
        allowedPaths: ["result.txt"],
        readPaths: ["README.md"],
        maximumConcurrency: 1,
        maximumReplans: 0,
        originLane: "interactive",
      }),
    },
  };
  input.end(`${JSON.stringify(objectiveRequest)}\n`);
  const result = await running;
  assert.equal(result.status, "completed");
  assert.equal(isCancellationObserved, true);
  assert.equal(
    JSON.parse(sink.read()).result.structuredContent.status,
    "cancelled",
  );
});

/**
 * stdio preserves semantic cleanup uncertainty after transport cleanupを検証する。
 *
 * @responsibility stdio preserves semantic cleanup uncertainty after transport cleanupの合否判定を所有する。
 * @trace EST-ST-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus stdio preserves semantic cleanup uncertainty after transport cleanupの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary EST-ST-012=Direct Boundary: mcp Test Source→対象契約
 */
test("stdio preserves semantic cleanup uncertainty after transport cleanup", async () => {
  const input = new PassThrough();
  const sink = output(() => input.end());
  const objectiveRequest = {
    jsonrpc: "2.0",
    id: "objective-recovery",
    method: "tools/call",
    params: {
      _meta: {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientCapabilities": {},
      },
      name: "crdd.start_run",
      arguments: withCallerPlan({
        requestId: "request-recovery",
        projectId: "project-a",
        milestoneId: "milestone-a",
        repositoryRevision: "a".repeat(40),
        objective: "Observe cleanup uncertainty.",
        acceptanceCriteria: ["Recovery remains visible."],
        allowedPaths: ["result.txt"],
        readPaths: ["README.md"],
        maximumConcurrency: 1,
        maximumReplans: 0,
        originLane: "interactive",
      }),
    },
  };
  const pending = runCoordinatorStdioFixture(
    {
      resolvePrincipalId: () => "principal-a",
      runObjective: async () => ({
        contract: "crdd-coordinator/public-runtime/v2",
        status: "blocked",
        reason: "coordinator_task_recovery_required",
        cleanupConfirmed: false,
        manualRecoveryRequired: true,
        effectState: "unknown",
      }),
      getProjectState: async () => assert.fail("state query not expected"),
    },
    input,
    sink.stream,
  );
  input.write(`${JSON.stringify(objectiveRequest)}\n`);
  const result = await pending;
  assert.equal(result.status, "completed");
  assert.equal(result.transportCleanupConfirmed, true);
  assert.equal(result.semanticResultObserved, true);
  assert.equal(result.semanticCleanupConfirmed, false);
  assert.equal(result.cleanupConfirmed, false);
  assert.equal(result.manualRecoveryRequired, true);
});
