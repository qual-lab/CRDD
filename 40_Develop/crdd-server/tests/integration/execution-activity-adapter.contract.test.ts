/**
 * MCPのAI履歴Toolの受付と配布入口の接続を検証する。
 * @packageDocumentation
 * @responsibility AI履歴Toolが受付前に条件を検査し、HTTPと同じReaderへ接続することを確認する。
 * @trace EST-IT-014
 * @trace PRL-IT-012
 * @level IT
 * @scope 条件の受付・取消、配布入口から単体のAI履歴Readerまでの接続。保存済み履歴の内容の読取りはServerのHTTP・MCP結合試験が所有する。
 * @boundary MCPの受付からAI履歴Readerまで。共有の本人確認は別の検証境界とする。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { getRepository } from "@qual-lab/crdd-version-control";
import { readAiHistory } from "../../src/service/activity.ts";
import { aiHistoryOperations } from "../../src/transport/catalog.ts";
import {
  invokeMcpRequest,
  isMcpInvalidArguments,
  MCP_COORDINATOR_PROTOCOL_VERSION,
  mcpToolErrorText,
} from "../fixtures/sdk-request.ts";
import { storeFixtureAttempt } from "../support/execution-history.ts";
import { testWorkbenchAssetEnvironment } from "../support/workbench-assets.ts";
import { createLocalWorkbenchFixture } from "../support/workbench-repository.ts";

/**
 * 配布MCPが統合Serverを経由してAI履歴Readerへ接続することを確認する。
 * AI履歴ReaderからCoordinatorの公開Rootへの接続は execution-activity-source が所有する。
 * 共有MCPの接続（共有の本人確認を経たAI履歴Reader）は、access-capabilitiesの共有試験が共有MCPと単体HTTPの結果の一致で確認する。
 * @responsibility 配布入口から単体のMCP依存の構成・Toolの振分けを経て、同じAI履歴Readerへ届くことを確認する。
 * @trace PRL-IT-012
 * @precondition 新品の合成リポジトリに合成の試行を一件置く。
 * @stimulus 配布Launcherを`--mcp-stdio`で起動し、公式SDK ClientからAI履歴の一覧・詳細Toolを呼ぶ。
 * @observation Toolの結果と、同じリポジトリを本番のAI履歴Readerで直接読んだ結果。
 * @oracle 一覧・詳細ともToolの結果がReaderの結果と一致する。
 * @cleanup Client closeで子Processを終了し、終了を確認してから合成リポジトリを回収する。
 * @boundary 配布Launcher→Server CLI→単体のMCP依存→AI履歴Tool→AI履歴Reader。
 */
test("Host Process: 配布MCPのAI履歴は統合Server経由で共通のAI履歴Readerへ接続する", async (t) => {
  const fixture = createLocalWorkbenchFixture(t);
  const verified = getRepository(fixture.directory);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") return;
  const startedAt = new Date(Date.now() - 60_000).toISOString();
  assert.equal(
    storeFixtureAttempt(verified.capability, {
      attemptId: "attempt-launcher",
      taskId: "task-launcher",
      startedAt,
      stages: [
        {
          role: "executor",
          round: 0,
          provider: "codex",
          model: "executor-model",
          reasoningEffort: "medium",
          startedAt,
        },
      ],
    }).status,
    "completed",
  );
  const source = {
    scope: "local",
    repositoryRoot: fixture.directory,
  } as const;
  const signal = new AbortController().signal;
  const expectedList = await readAiHistory(
    "repository.fixture",
    { kind: "list", query: { limit: 5 } },
    source,
    signal,
  );
  const expectedDetail = await readAiHistory(
    "repository.fixture",
    { kind: "read", attemptId: "attempt-launcher" },
    source,
    signal,
  );
  assert.ok(expectedList && "stages" in expectedList);
  assert.equal(expectedList.stages.length, 1);
  assert.ok(expectedDetail && "attemptId" in expectedDetail);
  const client = new Client(
    { name: "crdd-synthetic-test", version: "1" },
    { versionNegotiation: { mode: { pin: MCP_COORDINATOR_PROTOCOL_VERSION } } },
  );
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [
      fileURLToPath(
        new URL("../../../../template/tools/crdd-server.ts", import.meta.url),
      ),
      "--mcp-stdio",
      "--port",
      "0",
    ],
    cwd: fixture.directory,
    env: { ...testWorkbenchAssetEnvironment },
    stderr: "pipe",
  });
  let diagnostic = "";
  transport.stderr?.on("data", (chunk: Buffer) => {
    diagnostic += chunk.toString("utf8");
  });
  fixture.beforeServerStart();
  try {
    await client.connect(transport);
    const list = await client.callTool({
      name: aiHistoryOperations.list.tool,
      arguments: { repositoryId: "repository.fixture", limit: 5 },
    });
    assert.equal(list.isError, false, diagnostic);
    assert.deepEqual(list.structuredContent, expectedList);
    const detail = await client.callTool({
      name: aiHistoryOperations.read.tool,
      arguments: {
        repositoryId: "repository.fixture",
        attemptId: "attempt-launcher",
      },
    });
    assert.equal(detail.isError, false, diagnostic);
    assert.deepEqual(detail.structuredContent, expectedDetail);
  } finally {
    const pid = transport.pid;
    await client.close();
    // 子Processの終了を確認できた場合だけ、合成リポジトリの回収を許す。
    const deadline = Date.now() + 10_000;
    while (pid !== null && pid !== undefined && Date.now() < deadline) {
      try {
        process.kill(pid, 0);
      } catch {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    let alive = false;
    try {
      if (pid !== null && pid !== undefined) {
        process.kill(pid, 0);
        alive = true;
      }
    } catch {
      alive = false;
    }
    if (!alive) fixture.confirmServerClosed();
  }
});

/**
 * AI履歴Toolの条件を、Readerを呼ぶ前に公開スキーマで拒否することを検証する。
 * @responsibility 範囲外の件数・未知の条件・不正な役割と状態、取消済みの要求でReaderを開始しない。
 * @trace EST-IT-014
 * @precondition 存在しない保存先を指す単体配置を用意する。Readerが開始すれば観測不能になる。
 * @stimulus 一覧と詳細の不正な引数、および取消済みの要求を送る。
 * @observation Toolの誤り文言。
 * @oracle 不正な引数は「Invalid arguments」、取消済みは「Request cancelled」で、観測不能へ進まない。
 * @cleanup N/A: 永続状態・外部資源を生成しない。
 * @boundary MCP公開名とAI履歴Readerの境界。
 */
test("AI履歴MCPは不正な条件と取消済みの要求をReaderの前に拒否する", async () => {
  const absent = path.join(
    path.resolve(import.meta.dirname, "../../../.."),
    ".crdd-tmp",
    "tests",
    "ai-history-absent-root",
  );
  assert.equal(fs.existsSync(absent), false);
  const dependencies = {
    aiHistory: { repository: { scope: "local", repositoryRoot: absent } },
  } as const;
  const request = (name: string, args: Record<string, unknown>) => ({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: {
      name,
      arguments: args,
      _meta: {
        "io.modelcontextprotocol/protocolVersion":
          MCP_COORDINATOR_PROTOCOL_VERSION,
        "io.modelcontextprotocol/clientCapabilities": {},
      },
    },
  });
  for (const args of [
    { limit: 0 },
    { limit: 51 },
    { projectId: "project.fixture" },
    { role: "advisor" },
    { status: "running" },
    { cursor: "!" },
  ]) {
    const rejected = await invokeMcpRequest(
      request(aiHistoryOperations.list.tool, args),
      dependencies,
    );
    assert.ok(
      isMcpInvalidArguments(rejected, aiHistoryOperations.list.tool),
      JSON.stringify(args),
    );
  }
  for (const args of [
    {},
    { attemptId: "../x" },
    { attemptId: "a", limit: 1 },
  ]) {
    const rejected = await invokeMcpRequest(
      request(aiHistoryOperations.read.tool, args),
      dependencies,
    );
    assert.ok(
      isMcpInvalidArguments(rejected, aiHistoryOperations.read.tool),
      JSON.stringify(args),
    );
  }
  const cancelled = new AbortController();
  cancelled.abort();
  for (const name of [
    aiHistoryOperations.list.tool,
    aiHistoryOperations.read.tool,
  ]) {
    const refused = await invokeMcpRequest(
      request(
        name,
        name === aiHistoryOperations.read.tool ? { attemptId: "a" } : {},
      ),
      dependencies,
      cancelled.signal,
    );
    assert.ok(
      ("error" in refused && refused.error?.code === -32800) ||
        mcpToolErrorText(refused) === "Request cancelled",
      name,
    );
  }
  assert.equal(fs.existsSync(absent), false);
});
