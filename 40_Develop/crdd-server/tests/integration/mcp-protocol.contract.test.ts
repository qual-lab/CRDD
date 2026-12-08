/**
 * Coordinatorのパッケージ公開入口と、MCPのメタデータ・エラー応答を確認する。
 * @responsibility 実MCP SDKとの呼出し境界で、未知のメタデータと不正なエンベロープを区別することを確認する。
 * @trace PPR-IT-002
 * @trace PRL-IT-012
 * @level IT
 * @boundary Serverのパッケージ解決と、現行MCPの公式SDK受付。
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import { Readable, Writable } from "node:stream";
import test from "node:test";
import * as coordinatorOperations from "@qual-lab/crdd-coordinator";
import {
  invokeMcpRequest,
  MCP_COORDINATOR_PROTOCOL_VERSION,
} from "../fixtures/sdk-request.ts";
import { runMcpStdioFixture } from "../support/mcp-factory.ts";

/** @trace PRL-IT-012 Nodeのパッケージ解決で既存の公開入口を使用する。 */
test("ServerはCoordinatorの宣言済みパッケージ公開入口を解決する", () => {
  const name = "@qual-lab/crdd-coordinator";
  const manifest = JSON.parse(
    fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
  );
  assert.equal(manifest.dependencies[name], "file:../coordinator");
  assert.equal(
    typeof coordinatorOperations.coordinateWorkspaceObjective,
    "function",
  );
  assert.match(import.meta.resolve(name), /\/coordinator\/src\/index\.ts$/u);
  assert.throws(() => import.meta.resolve(`${name}/src/index.ts`), {
    code: "ERR_PACKAGE_PATH_NOT_EXPORTED",
  });
});

const META = Object.freeze({
  "io.modelcontextprotocol/protocolVersion": MCP_COORDINATOR_PROTOCOL_VERSION,
  "io.modelcontextprotocol/clientCapabilities": Object.freeze({}),
});

/** 試験入力をJSON-RPC要求へ組み立てる。 @trace PPR-IT-002 */
function request(method: string, params: unknown, id = 1) {
  return { jsonrpc: "2.0", id, method, params };
}

/**
 * Inspectorのログ水準、Codexの進捗要求と、使わない追加メタデータを確認する。
 * @trace EST-ST-003
 * @oracle 仕様値と追加項目を使った一覧は成功し、不正な既知項目・版欠落は拒否する。
 */
test("MCP一覧は標準のログ水準と進捗要求を受け流す", async () => {
  const logLevel = "io.modelcontextprotocol/logLevel";
  const identity = {
    "io.modelcontextprotocol/clientInfo": {
      name: "inspector-test",
      version: "1",
    },
  };
  const list = (_meta: unknown) =>
    invokeMcpRequest(request("tools/list", { _meta }), {
      workAttempts: {
        repository: { kind: "local", directory: "unused-in-tool-list" },
      },
    });
  for (const level of [
    "debug",
    "info",
    "notice",
    "warning",
    "error",
    "critical",
    "alert",
    "emergency",
  ]) {
    const result = await list({ ...META, ...identity, [logLevel]: level });
    assert.equal(result.error, undefined);
    assert.ok(
      Array.isArray((result.result as { tools?: unknown } | undefined)?.tools),
    );
  }
  const baseline = await list({ ...META, ...identity });
  assert.deepEqual(
    await list({ ...META, ...identity, "unsupported.extension/meta": true }),
    baseline,
  );
  for (const progressToken of [0, "codex-progress"]) {
    assert.deepEqual(
      await list({ ...META, ...identity, progressToken }),
      baseline,
    );
  }
  for (const metadata of [
    { ...META, [logLevel]: "verbose" },
    { ...META, [logLevel]: 1 },
    { ...META, progressToken: null },
    { ...META, progressToken: { token: 0 } },
    { ...META, progressToken: false },
    { [logLevel]: "debug", ...identity },
  ])
    assert.equal((await list(metadata)).error?.code, -32602);
});

/**
 * MCP stdioが不正JSONに既存のJSON-RPCエラーを返すことを検証する。
 *
 * @responsibility MCP stdioの不正JSONに対する公開応答を検証する。
 * @trace PRL-IT-012
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus MCP stdioへ不正なJSONフレームを入力する。
 * @observation stdioの出力をJSON-RPC応答として読む。
 * @oracle 既存の解析エラー（-32700）を返す。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-012=Direct Boundary: mcp Test Source→対象契約
 */
test("MCP stdioは不正JSONに既存のJSON-RPC error envelopeを返す", async () => {
  let text = "";
  const output = new Writable({
    write(chunk, _encoding, done) {
      text += String(chunk);
      done();
    },
  });
  await runMcpStdioFixture(
    async () => {
      throw new Error("invalid_json_must_not_dispatch");
    },
    Readable.from(["{\n"]),
    output,
  );
  assert.deepEqual(JSON.parse(text), {
    jsonrpc: "2.0",
    id: null,
    error: { code: -32700, message: "Parse error" },
  });
});
