/**
 * 別ProcessでAM結果搬送の固定境界を反証する。
 * @responsibility AM公開Producerだけを差替え、MCP読取りとWorkbench管理保存の結果搬送を検証する。
 * @trace EST-IT-002
 * @trace EST-IT-010
 * @level IT
 * @scope 合成保存結果の搬送。実AM保存・実HTTP成立の代替ではない。
 * @boundary 子Process内のModule差替えと公開Package API。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mock } from "node:test";
import { fileURLToPath } from "node:url";
import * as actualAccess from "@qual-lab/crdd-access-management";
import type { McpResponse } from "../../src/transport/mcp.ts";
import { prepareAccessStore } from "../support/access-store.ts";
import { startManagementHttpFixture } from "../support/management-http.ts";

const testBase = fileURLToPath(
  new URL("../../../../.crdd-tmp/tests", import.meta.url),
);
const ownedRoot = process.argv[2];
const mode = process.argv[3];
assert.ok(ownedRoot && path.isAbsolute(ownedRoot));
assert.equal(path.dirname(ownedRoot), path.resolve(testBase));
assert.ok(path.basename(ownedRoot).startsWith("mcp-management-results-"));
assert.equal(fs.realpathSync.native(ownedRoot), ownedRoot);
const { root } = prepareAccessStore(ownedRoot);
if (mode === "before-mock-failure")
  throw new Error("fixture_before_mock_failure");
if (mode === "timeout") {
  process.stdout.write("fixture-timeout-ready\n");
  await new Promise<void>(() => {
    setInterval(() => {}, 1000);
  });
}
assert.equal(mode, "normal");
let mutationResult: actualAccess.ManagementOperationOutcome;
let currentResult: actualAccess.CurrentAccessOutcome;
const update = mock.fn(() => mutationResult);
const current = mock.fn(() => currentResult);
const replacement = mock.module(
  new URL(import.meta.resolve("@qual-lab/crdd-access-management")).href,
  {
    namedExports: {
      ...actualAccess,
      updateUserName: update,
      readCurrentAccess: current,
    },
  },
);
try {
  // MCPをmock登録前にimportしてはいけない。未適用は呼出し数で必ず失敗する。
  const { MCP_CURRENT_ACCESS_TOOL } = await import(
    "../../src/transport/catalog.ts"
  );
  const { createFixtureOAuthResolver } = await import("./mcp-http.ts");
  const {
    invokeMcpSource,
    isMcpInvalidArguments,
    MCP_COORDINATOR_PROTOCOL_VERSION,
  } = await import("./sdk-request.ts");
  const operationId = "00000000-0000-4000-8000-000000000001";
  const userId = "00000000-0000-4000-8000-000000000002";
  currentResult = {
    status: "completed",
    revision: 7,
    user: { userId, username: "fixture", role: "manager" },
  };
  const handler = await createFixtureOAuthResolver(root, async () => ({
    status: "completed",
    subject: `${userId}:${operationId}`,
    expiresAt: Date.now() + 60_000,
  }))("fixture-non-secret", new AbortController().signal);
  assert.ok(handler);
  assert.equal(current.mock.callCount(), 1);
  const http = await startManagementHttpFixture(
    root,
    {
      kind: "account",
      userId,
      accountBindingId: operationId,
      expiresAt: Date.now() + 60_000,
    },
    () => ({ status: "completed", account: { role: "manager" } }),
  );
  const submit = async (status: number) => {
    const response = await fetch(`${http.baseUrl}/api/users/${userId}`, {
      method: "PATCH",
      headers: {
        origin: http.baseUrl,
        cookie: http.cookie,
        "content-type": "application/json",
        "X-CRDD-Form-Token": http.formToken,
        "X-CRDD-Operation-Id": operationId,
      },
      body: JSON.stringify({
        username: "test",
      }),
    });
    assert.equal(response.status, status);
    return response.json();
  };
  const currentRequest = {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: {
      name: MCP_CURRENT_ACCESS_TOOL,
      arguments: {},
      _meta: {
        "io.modelcontextprotocol/protocolVersion":
          MCP_COORDINATOR_PROTOCOL_VERSION,
        "io.modelcontextprotocol/clientCapabilities": {},
      },
    },
  };
  // 内部保存理由の投影はAMの責務。本fixtureは公開Producerの結果だけを搬送する。
  const failureReasons = [
    "previous_materials_settled",
    "previous_materials_unavailable",
    "identity_generation_failed",
    "candidate_invalid",
    "repository_validation_failed",
    "prepare_failed",
    "publication_failed",
    "readback_failed",
    "cleanup_failed",
    "release_unknown",
    "storage_unavailable",
  ];
  try {
    for (const primaryFailure of failureReasons) {
      mutationResult = {
        status: "unavailable",
        reason: "management_operation_unavailable",
        operationId,
        expectedRevision: 7,
        observedRevision: 8,
        publication: "confirmed",
        cleanupConfirmed: false,
        primaryFailure,
      };
      assert.deepEqual(await submit(503), {
        error: "management_result_unavailable",
        details: mutationResult,
      });
    }
    assert.equal(update.mock.callCount(), failureReasons.length);
    mutationResult = {
      status: "rejected",
      reason: "management_request_rejected",
    };
    assert.deepEqual(await submit(403), {
      error: "management_write_rejected",
      details: mutationResult,
    });
  } finally {
    await http.close();
  }
  const cancelled = new AbortController();
  cancelled.abort();
  const beforeCurrentReads = current.mock.callCount();
  for (const role of ["developer", "manager", "administrator"] as const) {
    currentResult = {
      status: "completed",
      revision: 8,
      user: { userId, username: "本人", role },
    };
    const response: McpResponse = await invokeMcpSource(
      handler,
      currentRequest,
      new AbortController().signal,
    );
    assert.deepEqual(
      (response.result as { structuredContent: unknown }).structuredContent,
      {
        status: "completed",
        revision: 8,
        user: { userId, username: "本人", role },
      },
    );
  }
  for (const reason of [
    "current_access_authentication_rejected",
    "current_access_lock_unavailable",
    "current_access_cleanup_pending",
    "current_access_observation_unknown",
    "current_access_release_unknown",
  ] as const) {
    currentResult = { status: "unavailable", reason };
    const response: McpResponse = await invokeMcpSource(
      handler,
      currentRequest,
      new AbortController().signal,
    );
    assert.deepEqual(
      (response.result as { structuredContent: unknown }).structuredContent,
      { status: "unavailable", reason },
    );
  }
  assert.equal(current.mock.callCount(), beforeCurrentReads + 8);
  assert.equal(
    (await invokeMcpSource(handler, currentRequest, cancelled.signal)).error
      ?.code,
    -32800,
  );
  assert.ok(
    isMcpInvalidArguments(
      await invokeMcpSource(
        handler,
        {
          ...currentRequest,
          params: { ...currentRequest.params, arguments: { userId } },
        },
        new AbortController().signal,
      ),
      MCP_CURRENT_ACCESS_TOOL,
    ),
  );
  assert.equal(current.mock.callCount(), beforeCurrentReads + 8);

  assert.equal(update.mock.callCount(), failureReasons.length + 1);
} finally {
  replacement.restore();
}
process.stdout.write("management-result-boundaries: verified\n");
