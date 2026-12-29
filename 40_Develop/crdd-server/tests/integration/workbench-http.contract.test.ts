/**
 * Workbench HTTPの受付と診断配信をServerの公開入口で確認する。
 * @packageDocumentation
 * @responsibility 旧構成拒否、固定Route、開発資料、Status・Header・Listener終了を確認する。
 * @trace ERB-IT-021
 * @level IT
 * @boundary loopback HTTPとServer公開入口。実AI・Dockerは使わない。
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { type IncomingMessage, Server } from "node:http";
import { createConnection } from "node:net";
import { Readable } from "node:stream";
import test from "node:test";
import { fromJsonSchema } from "@modelcontextprotocol/server";
import { resolveVerifiedRepositoryRootFromWorkingDirectory } from "@qual-lab/crdd-version-control";
import { startWorkbench } from "../../src/app.ts";
import { ConfiguredGitHosts } from "../../src/git-host/configuration.ts";
import { createWorkAttemptRuns } from "../../src/service/attempt.ts";
import { observeWorkServerOwner } from "../../src/service/cycle.ts";
import { executionHttpOperations } from "../../src/transport/catalog.ts";
import {
  RequestBodyTooLarge,
  readJsonRequestBody,
} from "../../src/transport/http.ts";
import {
  invokeMcpRequest,
  MCP_COORDINATOR_PROTOCOL_VERSION,
} from "../fixtures/sdk-request.ts";
import { requestRaw, requestTransport } from "../support/workbench-http.ts";
import {
  assertManagementResponse,
  expectedMcpToolName,
} from "../support/workbench-wire.ts";
import { testWorkbenchAssets } from "../support/workbench-assets.ts";
import { createLocalWorkbenchFixture } from "../support/workbench-repository.ts";

const repositoryRoot = resolveVerifiedRepositoryRootFromWorkingDirectory(
  import.meta.dirname,
);

/** 同じホストかつ接続拒否または実際の自己保持だけを中断候補にする。 @trace ERB-IT-021 */
test("回収候補の観測は接続拒否と自己保持だけを中断にする", async () => {
  const self = {
    instanceId: randomUUID(),
    hostId: "a".repeat(64),
    address: "127.0.0.1",
    port: 1234,
  } as const;
  const old = { ...self, instanceId: randomUUID(), port: 1235 };
  const signal = new AbortController().signal;
  let probes = 0;
  const refused = async (port: number) => {
    assert.equal(port, old.port);
    probes++;
    return "refused" as const;
  };
  assert.equal(
    await observeWorkServerOwner(
      { ...old, hostId: "b".repeat(64) },
      self,
      () => true,
      signal,
      refused,
    ),
    "unknown",
  );
  assert.equal(
    await observeWorkServerOwner(self, self, () => true, signal, refused),
    "unknown",
  );
  assert.equal(
    await observeWorkServerOwner(
      { ...old, port: self.port },
      self,
      () => false,
      signal,
      refused,
    ),
    "unknown",
  );
  assert.equal(
    await observeWorkServerOwner(
      { ...old, port: self.port },
      self,
      () => true,
      signal,
      refused,
    ),
    "interrupted",
  );
  assert.equal(probes, 0);
  assert.equal(
    await observeWorkServerOwner(
      { ...old, address: "0.0.0.0" },
      self,
      () => true,
      signal,
      refused,
    ),
    "interrupted",
  );
  assert.equal(probes, 1);
  for (const observation of ["connected", "unknown"] as const)
    assert.equal(
      await observeWorkServerOwner(
        old,
        self,
        () => true,
        signal,
        async () => observation,
      ),
      "unknown",
    );
  assert.equal(
    await observeWorkServerOwner(
      old,
      self,
      () => true,
      signal,
      async () => {
        throw Error("network_fixture");
      },
    ),
    "unknown",
  );
});

/** 停止中は新しい受付を閉じ、実行系が収束するまでは診断だけを返す。 @trace ERB-IT-021 */
test("試行とstdioが収束するまで待受けを維持し、新規の受付は停止する", {
  timeout: 10_000,
}, async () => {
  let endAttempts = () => {};
  let endStdio = () => {};
  const attempts = new Promise<void>((resolve) => {
    endAttempts = resolve;
  });
  const stdio = new Promise<void>((resolve) => {
    endStdio = resolve;
  });
  let stops = 0;
  let losses = 0;
  let reentered: Promise<void> | undefined;
  const handle = await startWorkbench(
    {
      workbenchAssets: testWorkbenchAssets,
      workingDirectory: repositoryRoot,
      port: 0,
    },
    {
      ...createWorkAttemptRuns(),
      close: () => {
        stops++;
        reentered = handle.close();
        return attempts;
      },
    },
    {
      stopStdio: () => {
        stops++;
        return stdio;
      },
      onListenerLost: () => {
        losses++;
      },
    },
  );
  // 停止前のkeep-alive接続は閉じるため、新規接続で停止中の応答を観測する。
  const freshRequest = (path: string, method = "GET") =>
    requestTransport(handle.baseUrl, path, method, undefined, {
      Connection: "close",
    });
  try {
    const before = await freshRequest("/health");
    assert.equal(before.status, 200);
    const closing = handle.close();
    assert.equal(stops, 2);
    assert.equal(reentered, closing);
    assert.deepEqual((await freshRequest("/health")).body, before.body);
    const denied = await freshRequest("/api/session");
    assert.equal(denied.status, 503);
    assert.equal(denied.headers.connection, "close");
    assert.equal((await freshRequest("/mcp", "POST")).status, 503);
    endAttempts();
    assert.equal((await freshRequest("/health", "HEAD")).status, 200);
    endStdio();
    await closing;
    await assert.rejects(freshRequest("/health"));
    assert.equal(losses, 0);
  } finally {
    endAttempts();
    endStdio();
    await handle.close();
  }
});

/** 予期しない待受け停止だけをプロセス所有者へ通知する。 @trace ERB-IT-021 */
test("予期しない待受け停止で試行の取消を始め、正常終了とは扱わない", {
  timeout: 10_000,
}, async (t) => {
  const nativeListen = Server.prototype.listen;
  let listener: Server | undefined;
  const listen = t.mock.method(
    Server.prototype,
    "listen",
    function (this: Server, ...args: unknown[]) {
      listener = this;
      return Reflect.apply(nativeListen, this, args);
    },
  );
  const runs = createWorkAttemptRuns();
  let stops = 0;
  let losses = 0;
  let observeListener = () => false;
  const handle = await startWorkbench(
    {
      workbenchAssets: testWorkbenchAssets,
      workingDirectory: repositoryRoot,
      port: 0,
    },
    {
      ...runs,
      close: () => {
        stops++;
        return runs.close();
      },
    },
    {
      bindListener: (isCurrent) => {
        observeListener = isCurrent;
      },
      onListenerLost: () => {
        losses++;
      },
    },
  );
  let connected: ReturnType<typeof createConnection> | undefined;
  try {
    assert.ok(listener);
    listen.mock.restore();
    const held = listener;
    const accepted = new Promise<void>((resolve) =>
      held.once("connection", () => resolve()),
    );
    connected = createConnection({
      host: "127.0.0.1",
      port: Number(new URL(handle.baseUrl).port),
    });
    connected.on("error", () => {});
    await accepted;
    const listenerClosed = new Promise<void>((resolve, reject) => {
      held.close((error) => (error ? reject(error) : resolve()));
    });
    assert.equal(held.listening, false);
    assert.equal(losses, 0);
    assert.equal(observeListener(), false);
    assert.equal(stops, 1);
    assert.equal(losses, 1);
    await listenerClosed;
    await assert.rejects(handle.close(), {
      message: "workbench_listener_lost",
    });
    assert.equal(losses, 1);
  } finally {
    connected?.destroy();
    await handle.close().catch(() => {});
  }
});

test("起動のGitホスト有効判定と接続組立ては同じ設定を使う", async () => {
  const disabled = new ConfiguredGitHosts([]);
  const enabled = new ConfiguredGitHosts([
    {
      host: "github.com",
      provider: "github",
      providerData: { clientId: "fixture", clientSecret: "fixture" },
    },
  ]);
  let reads = 0;
  const server = await startWorkbench({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: repositoryRoot,
    get gitHosts() {
      reads++;
      return reads === 1 ? disabled : enabled;
    },
  });
  try {
    assert.equal(reads, 1);
  } finally {
    await server.close();
  }
});

/** 単体の操作トークンを同一Originのセッション応答にだけ公開する。 @trace ERB-IT-021 */
test("単体セッションは起動先・操作可否を返し、別Originにはトークンを返さない", async () => {
  const server = await startWorkbench({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: repositoryRoot,
  });
  try {
    const path = "/api/session";
    const first = await requestRaw(server.baseUrl, path);
    assert.equal(first.status, 200);
    assert.equal(first.headers["cache-control"], "no-store");
    assert.equal(first.headers["set-cookie"], undefined);
    assert.equal(first.headers["access-control-allow-origin"], undefined);
    const session = JSON.parse(first.body.toString("utf8"));
    assert.match(session.actionToken, /^[A-Za-z0-9_-]{43}$/u);
    assert.match(session.repositoryId, /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u);
    assert.deepEqual(session, {
      mode: "single",
      repositoryId: session.repositoryId,
      actionToken: session.actionToken,
      recordActionsConfigured: true,
      repositoryActions: [
        "prepare",
        "unprepare",
        "create_commit",
        "push_commit",
      ],
    });
    const sameOrigin = await requestTransport(
      server.baseUrl,
      path,
      "GET",
      undefined,
      {
        Origin: server.baseUrl,
      },
    );
    assert.equal(sameOrigin.status, 200);
    assert.deepEqual(sameOrigin.body, first.body);
    const head = await requestRaw(server.baseUrl, path, "HEAD");
    assert.equal(head.status, 200);
    assert.equal(head.body.length, 0);
    assert.equal(
      head.headers["content-length"],
      first.headers["content-length"],
    );
    for (const headers of [
      { Origin: "https://outside.invalid" },
      { Host: "outside.invalid" },
    ]) {
      const denied = await requestTransport(
        server.baseUrl,
        path,
        "GET",
        undefined,
        headers,
      );
      assert.equal(denied.status, 403);
      assert.deepEqual(JSON.parse(denied.body.toString("utf8")), {
        error: "request_rejected",
      });
    }
    assert.equal(
      (await requestRaw(server.baseUrl, `${path}?repositoryId=other`)).status,
      400,
    );
    assert.equal(
      (await requestRaw(server.baseUrl, path, "DELETE")).status,
      405,
    );
  } finally {
    await server.close();
  }
});

/** JSON読取りは曖昧な本文、壊れた符号化、上限超過を区別する。 @trace ERB-IT-021 */
test("HTTPの共通JSON読取りはUTF-8・重複キー・バイト上限を維持する", async () => {
  const body = (...chunks: Buffer[]) =>
    Object.assign(Readable.from(chunks), { headers: {} }) as IncomingMessage;
  const bytes = Buffer.from('{"name":"日本語"}');
  assert.deepEqual(
    await readJsonRequestBody(
      body(bytes.subarray(0, 10), bytes.subarray(10)),
      bytes.length,
    ),
    { name: "日本語" },
  );
  assert.equal(
    await readJsonRequestBody(body(Buffer.from('{"name":1,"name":2}')), 40),
    null,
  );
  await assert.rejects(
    readJsonRequestBody(
      body(Buffer.from('{"name":"'), Buffer.from([0xff]), Buffer.from('"}')),
      40,
    ),
    TypeError,
  );
  await assert.rejects(
    readJsonRequestBody(body(bytes), bytes.length - 1),
    RequestBodyTooLarge,
  );
});

/** 実HTTPを観測する試験側が不正な改訂・結果区分を成功として受理しない。 @trace ERB-IT-021 */
test("管理HTTPの観測は配列を状態値に変換せず未定義の改訂を拒否する", () => {
  const operationId = "a0000000-0000-4000-8000-000000000001";
  const completed = {
    status: "completed",
    operationId,
    expectedRevision: 1,
    revision: 2,
    userId: operationId,
  };
  const unavailable = {
    status: "unavailable",
    reason: "management_operation_unavailable",
    operationId,
    expectedRevision: 1,
    observedRevision: null,
    primaryFailure: "prepare_failed",
    publication: "not_attempted",
    cleanupConfirmed: false,
  };
  assert.equal(assertManagementResponse(completed, "mutation"), completed);
  assert.equal(assertManagementResponse(unavailable, "mutation"), unavailable);
  for (const invalid of [
    { ...completed, expectedRevision: 0, revision: 1 },
    { ...unavailable, publication: ["confirmed"] },
    { ...unavailable, primaryFailure: ["prepare_failed"] },
  ])
    assert.throws(() => assertManagementResponse(invalid, "mutation"));
});

/**
 * Allowlist外Routeを拒否し終了後Listenerを残さないことを検証する。
 *
 * @responsibility Workbenchの公開Path境界とListener cleanupの合否判定を所有する。
 * @trace ERB-IT-021
 * @precondition Workbenchが一時Portで起動済みである。
 * @stimulus 任意Repository PathとTraversalを要求し、Handleを二回閉じる。
 * @observation 拒否Statusとclose後Connection失敗を観測する。
 * @oracle Allowlist外は404で内部Pathを返さず、close後はConnectionを受理しない。
 * @cleanup 冪等closeにより所有ListenerとConnectionを終了する。
 * @boundary ERB-IT-021=Direct Boundary: workbench Test Source→対象契約
 */
test("Allowlist外Routeを拒否し終了後Listenerを残さない", async () => {
  const handle = await startWorkbench({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: repositoryRoot,
  });
  const baseUrl = handle.baseUrl;
  for (const forbidden of [
    "/package.json",
    "/../package.json",
    "/04_UI/definitions/ui-000024/assets/logos/crdd.jpg",
    "/04_UI/Definitions/UI-000024/Assets/Logos/crdd.jpg",
    "/openapi.json",
    "/docs",
    "/docs/swagger-ui-bundle.js",
  ]) {
    const result = await requestRaw(baseUrl, forbidden);
    assert.equal(result.status, 404, forbidden);
    assert.doesNotMatch(
      result.body.toString("utf8"),
      /C:\\|CRDD|package\.json/u,
    );
  }
  await handle.close();
  await handle.close();
  await assert.rejects(requestRaw(baseUrl, "/"));
});

/**
 * 明示localhostモードのAPI仕様とSwagger UIを実HTTPで確認する。
 * @trace ERB-IT-021
 * @stimulus 固定5資産と未知Path・不許可Host／Methodを要求する。
 * @oracle OpenAPIは既存HTTP操作だけを記述し、UIは外部通信・操作実行・資格保持を有効化しない。
 * @cleanup 所有Listenerを終了し、再接続拒否を確認する。
 */
test("開発用API仕様は明示localhostモードで同一Originの固定資産だけを返す", async (t) => {
  const fixture = createLocalWorkbenchFixture(t);
  fixture.beforeServerStart();
  const handle = await startWorkbench({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: fixture.directory,
    apiDocumentation: true,
  });
  try {
    const spec = await requestRaw(handle.baseUrl, "/openapi.json");
    assert.equal(spec.status, 200);
    assert.match(String(spec.headers["content-type"]), /^application\/json/u);
    const doc = JSON.parse(spec.body.toString("utf8"));
    assert.equal(doc.openapi, "3.1.1");
    assert.deepEqual(doc.servers, [
      { url: "/", description: "単体loopback配置（--docs）" },
    ]);
    const operations = Object.values(
      doc.paths as Record<
        string,
        Record<
          string,
          {
            operationId: string;
            summary: string;
            description?: string;
            responses: Record<string, { description: string }>;
          }
        >
      >,
    ).flatMap((item) =>
      Object.entries(item).filter(([method]) =>
        /^(get|head|post|put|patch|delete|options|trace)$/u.test(method),
      ),
    );
    for (const [method, operation] of operations) {
      assert.ok(operation.summary.trim(), operation.operationId);
      if (method !== "head")
        assert.ok(operation.description?.trim(), operation.operationId);
      assert.ok(Object.keys(operation.responses).length, operation.operationId);
      for (const response of Object.values(operation.responses))
        assert.ok(response.description.trim(), operation.operationId);
    }
    const operationIds = operations.map(
      ([, operation]) => operation.operationId,
    );
    for (const id of operationIds) {
      assert.equal(typeof id, "string");
      assert.match(id, /^[a-z][a-z0-9]*(?:[A-Z][a-z0-9]+)*$/u);
    }
    assert.equal(new Set(operationIds).size, operationIds.length);
    for (const [resource, item] of Object.entries(
      doc.paths as Record<string, Record<string, unknown>>,
    ))
      if (Object.hasOwn(item, "get")) {
        const head = doc.paths[resource].head;
        assert.ok(head, resource);
        assert.match(head.operationId, /^head[A-Z]/u, resource);
        assert.equal(
          head.operationId.replace(/^head[A-Z]/u, (prefix: string) =>
            prefix.slice(-1).toLowerCase(),
          ),
          doc.paths[resource].get.operationId,
          resource,
        );
        for (const response of Object.values(head.responses))
          assert.equal(
            Object.hasOwn(response as object, "content"),
            false,
            resource,
          );
      }
    for (const resource of ["/health", "/api/session"]) {
      const get = await requestRaw(handle.baseUrl, resource, "GET");
      const head = await requestRaw(handle.baseUrl, resource, "HEAD");
      assert.equal(get.status, 200, resource);
      assert.equal(head.status, get.status, resource);
      assert.equal(head.body.length, 0, resource);
    }
    assert.equal(doc.paths["/api/projects"].get.operationId, "listProjects");
    assert.deepEqual(
      doc.paths["/api/projects"].get.parameters.map(
        ({ name }: { name: string }) => name,
      ),
      ["repositoryId", "q", "state", "cursor", "limit"],
    );
    const repoRoute = "/api/repositories/{repositoryId}";
    const aiSelectionRead = doc.paths[`${repoRoute}/ai-selection`];
    const invalidAiSelection =
      "/api/repositories/repository.example/ai-selection?unexpected=1";
    for (const [method, httpMethod] of [
      ["get", "GET"],
      ["head", "HEAD"],
    ] as const) {
      assert.ok(aiSelectionRead[method].responses["400"]);
      const response = await requestRaw(
        handle.baseUrl,
        invalidAiSelection,
        httpMethod,
      );
      assert.equal(response.status, 400);
      if (method === "head") assert.equal(response.body.length, 0);
    }
    for (const [resource, expectedParameters, invalidQuery] of [
      [
        "/api/projects",
        ["repositoryId", "q", "state", "cursor", "limit"],
        "?route=%2Fproject",
      ],
      [
        `${repoRoute}/ai-history`,
        [
          "repositoryId",
          "cursor",
          "limit",
          "status",
          "provider",
          "model",
          "role",
          "from",
          "to",
        ],
        "?limit=51",
      ],
      [
        `${repoRoute}/ai-history/{attemptId}`,
        ["repositoryId", "attemptId"],
        "?limit=1",
      ],
      [
        `${repoRoute}/workspaces/{workspaceId}/status`,
        ["repositoryId", "workspaceId"],
        "?path=readme.md",
      ],
      [
        `${repoRoute}/workspaces/{workspaceId}/tree`,
        ["repositoryId", "workspaceId", "directory", "cursor", "ignored"],
        "?path=readme.md",
      ],
      [
        `${repoRoute}/workspaces/{workspaceId}/diff`,
        ["repositoryId", "workspaceId", "comparison", "path"],
        "",
      ],
      [
        `${repoRoute}/workspaces/{workspaceId}/files`,
        ["repositoryId", "workspaceId", "path"],
        "?unexpected=1",
      ],
      [`${repoRoute}/milestones/current`, ["repositoryId"], "?path=readme.md"],
    ] as const) {
      const described = doc.paths[resource];
      for (const method of ["get", "head"] as const)
        assert.deepEqual(
          (described[method].parameters ?? described.parameters).map(
            ({ name }: { name: string }) => name,
          ),
          [...expectedParameters],
          `${method} ${resource}`,
        );
      assert.equal(
        Object.hasOwn(described.head.responses["200"], "content"),
        false,
      );
      const url =
        resource
          .replace("{repositoryId}", "repository.example")
          .replace("{workspaceId}", "direct") + invalidQuery;
      const get = await requestRaw(handle.baseUrl, url, "GET");
      const head = await requestRaw(handle.baseUrl, url, "HEAD");
      assert.equal(get.status, 400, url);
      assert.equal(head.status, get.status, url);
      assert.equal(head.body.length, 0);
    }
    assert.equal(Object.hasOwn(doc.paths, "/api/workbench/view"), false);
    assert.equal(
      doc.paths["/api/projects/{projectId}"].get.operationId,
      "getProject",
    );
    assert.equal(
      doc.paths["/api/repositories/{repositoryId}/context"].get.operationId,
      "getProjectContext",
    );
    const contextParams =
      doc.paths["/api/repositories/{repositoryId}/context"].get.parameters;
    assert.equal(contextParams.length, 1);
    assert.equal(contextParams[0].name, "repositoryId");
    assert.match(
      "repository.fixture",
      new RegExp(contextParams[0].schema.pattern, "u"),
    );
    assert.doesNotMatch(
      "../other",
      new RegExp(contextParams[0].schema.pattern, "u"),
    );
    assert.equal(Object.hasOwn(doc.paths, "/api/workspace"), false);
    const registration =
      doc.paths["/api/repositories/{repositoryId}/workspaces"].post;
    assert.equal(registration.operationId, "createWorkspace");
    assert.ok(registration.responses["201"]);
    assert.equal(Object.hasOwn(registration.responses, "200"), false);
    assert.ok(registration.responses["409"]);
    const workspaceCreate =
      registration.requestBody.content["application/json"].schema;
    assert.equal(workspaceCreate.additionalProperties, false);
    assert.equal(Object.hasOwn(workspaceCreate.properties, "operation"), false);
    assert.equal(Object.hasOwn(workspaceCreate.properties, "projectId"), false);
    assert.equal(
      Object.hasOwn(workspaceCreate.properties, "expectedGeneration"),
      false,
    );
    assert.equal(
      Object.hasOwn(workspaceCreate.properties, "repositoryId"),
      false,
    );
    assert.equal(Object.hasOwn(doc.paths, "/api/repository"), false);
    const gitRepository = "/api/repositories/{repositoryId}";
    for (const [resource, item] of Object.entries(doc.paths)) {
      if (!resource.startsWith(`${gitRepository}/`)) continue;
      const operations = item as Record<
        string,
        { parameters?: { name: string; in: string; required?: boolean }[] }
      >;
      for (const method of ["get", "head", "post", "put", "patch", "delete"]) {
        const operation = operations[method];
        if (!operation) continue;
        const token = operation.parameters?.find(
          ({ name, in: location }) =>
            location === "header" && name === "X-CRDD-Action-Token",
        );
        assert.equal(
          token?.required,
          method === "get" || method === "head" ? undefined : true,
          `${method} ${resource}`,
        );
      }
    }
    for (const [resource, operation, fields] of [
      [
        "workspaces/{workspaceId}/tree",
        "getWorkspaceTree",
        ["repositoryId", "workspaceId", "directory", "cursor", "ignored"],
      ],
      [
        "workspaces/{workspaceId}/diff",
        "getWorkspaceDiff",
        ["repositoryId", "workspaceId", "comparison", "path"],
      ],
      [
        "workspaces/{workspaceId}/files",
        "getWorkspaceFile",
        ["repositoryId", "workspaceId", "path"],
      ],
    ] as const) {
      const read = doc.paths[`${gitRepository}/${resource}`];
      assert.equal(read.get.operationId, operation);
      assert.equal(Object.hasOwn(read.head.responses["200"], "content"), false);
      assert.deepEqual(
        (read.get.parameters ?? read.parameters).map(
          ({ name }: { name: string }) => name,
        ),
        fields,
      );
    }
    const staging =
      doc.paths[`${gitRepository}/workspaces/{workspaceId}/staging`];
    assert.equal(staging.post.operationId, "stageWorkspaceFiles");
    assert.equal(staging.delete.operationId, "unstageWorkspaceFiles");
    assert.equal(staging.delete.requestBody, undefined);
    assert.ok(
      staging.delete.parameters.some(
        (parameter: { name: string; in: string; required: boolean }) =>
          parameter.name === "path" &&
          parameter.in === "query" &&
          parameter.required,
      ),
    );
    const publication =
      doc.paths[`${gitRepository}/workspaces/{workspaceId}/push`].post;
    assert.equal(
      doc.paths[`${gitRepository}/workspaces/{workspaceId}/commits`].post
        .operationId,
      "commitWorkspace",
    );
    assert.equal(publication.operationId, "pushWorkspace");
    const publicationInputs =
      publication.requestBody.content["application/json"].schema.oneOf;
    assert.deepEqual(publicationInputs[0].required, ["revisionIdentity"]);
    assert.deepEqual(publicationInputs[1].required, [
      "destination",
      "destinationIdentity",
      "branch",
      "revisionIdentity",
      "humanConfirmed",
    ]);
    for (const [resource, method, codes] of [
      [
        `${repoRoute}/workspaces/{workspaceId}/diff`,
        "get",
        [200, 400, 403, 404, 503],
      ],
      [`${repoRoute}/ai-selection`, "get", [200, 503]],
      [`${repoRoute}/ai-selection`, "put", [200, 400, 403, 404, 409, 503]],
      [
        `${repoRoute}/workspaces/{workspaceId}/commits`,
        "post",
        [201, 403, 503],
      ],
    ] as const)
      for (const code of codes)
        assert.ok(
          doc.paths[resource][method].responses[code],
          `${method} ${resource}: ${code}`,
        );
    for (const [operation, code, detailField] of [
      [registration, 409, "reason"],
      [publication, 409, "revisionIdentity"],
      [doc.paths[`${repoRoute}/ai-selection`].put, 409, "reason"],
      [doc.paths[`${repoRoute}/topics`].post, 409, "relationPaths"],
    ] as const) {
      const schema =
        operation.responses[code].content["application/json"].schema;
      assert.deepEqual(schema.required, ["error"]);
      assert.equal(schema.additionalProperties, false);
      assert.equal(schema.properties.error.type, "string");
      const details = schema.properties.details;
      const shape = details.$ref
        ? doc.components.schemas[details.$ref.split("/").at(-1)]
        : details;
      assert.ok(Object.hasOwn(shape.properties, detailField), detailField);
    }
    // 撤去した旧入口（/api/records・活動照会・リポジトリ外のAI選定）の不在は、下のパス一覧の完全一致で確かめる。
    assert.equal(
      doc.paths["/api/repositories/{repositoryId}/ai-history"].get.operationId,
      "listAiHistory",
    );
    assert.equal(
      doc.paths["/api/repositories/{repositoryId}/ai-history/{attemptId}"].get
        .operationId,
      "getAiHistory",
    );
    const aiHistory = doc.paths["/api/repositories/{repositoryId}/ai-history"];
    assert.ok(aiHistory.get.responses["403"].content);
    assert.deepEqual(
      aiHistory.get.responses["403"].content["application/json"].examples
        .gitHostLinkRequired,
      { $ref: "#/components/examples/GitHostLinkRequired" },
    );
    assert.deepEqual(doc.components.examples.GitHostLinkRequired.value, {
      error: "git_host_link_required",
    });
    assert.equal(aiHistory.head.responses["403"].content, undefined);
    assert.deepEqual(Object.keys(aiHistory.get.responses), [
      "200",
      "400",
      "401",
      "403",
      "404",
      "503",
    ]);
    assert.deepEqual(
      Object.keys(aiHistory.head.responses),
      Object.keys(aiHistory.get.responses),
    );
    for (const response of Object.values(aiHistory.head.responses))
      assert.equal(Object.hasOwn(response as object, "content"), false);
    assert.equal(
      Object.hasOwn(doc.components?.securitySchemes ?? {}, "bearerAuth"),
      false,
    );
    const aiSelection =
      doc.paths["/api/repositories/{repositoryId}/ai-selection"];
    assert.deepEqual(Object.keys(aiSelection).sort(), [
      "get",
      "head",
      "parameters",
      "put",
    ]);
    assert.deepEqual(
      aiSelection.parameters.map(
        (parameter: { name: string }) => parameter.name,
      ),
      ["repositoryId"],
    );
    assert.equal(aiSelection.put.parameters[0].name, "X-CRDD-Action-Token");
    assert.equal(
      aiSelection.head.responses["200"].description,
      aiSelection.get.responses["200"].description,
    );
    const selectionSchema =
      aiSelection.get.responses["200"].content["application/json"].schema;
    assert.deepEqual(selectionSchema.properties.canSave, { type: "boolean" });
    assert.ok(selectionSchema.required.includes("canSave"));
    assert.deepEqual(
      Object.keys(
        aiSelection.put.requestBody.content["application/json"].schema
          .properties,
      ).sort(),
      ["config"],
    );
    assert.deepEqual(Object.keys(doc.paths).sort(), [
      "/api/projects",
      "/api/projects/{projectId}",
      "/api/repositories/{repositoryId}/ai-history",
      "/api/repositories/{repositoryId}/ai-history/{attemptId}",
      "/api/repositories/{repositoryId}/ai-selection",
      "/api/repositories/{repositoryId}/artifacts",
      "/api/repositories/{repositoryId}/changes/{changeId}",

      "/api/repositories/{repositoryId}/context",
      "/api/repositories/{repositoryId}/decisions",
      "/api/repositories/{repositoryId}/decisions/{decisionId}",
      "/api/repositories/{repositoryId}/decisions/{decisionId}/answers",
      "/api/repositories/{repositoryId}/decisions/{decisionId}/apply",
      "/api/repositories/{repositoryId}/decisions/{decisionId}/close",
      "/api/repositories/{repositoryId}/history",
      "/api/repositories/{repositoryId}/meetings",
      "/api/repositories/{repositoryId}/meetings/{meetingId}",
      "/api/repositories/{repositoryId}/meetings/{meetingId}/outcomes/{outcomeId}/treat",
      "/api/repositories/{repositoryId}/milestones",
      "/api/repositories/{repositoryId}/milestones/current",
      "/api/repositories/{repositoryId}/milestones/{milestoneId}",
      "/api/repositories/{repositoryId}/objectives",
      "/api/repositories/{repositoryId}/objectives/{objectiveId}",
      "/api/repositories/{repositoryId}/objectives/{objectiveId}/end",
      "/api/repositories/{repositoryId}/objectives/{objectiveId}/pause",
      "/api/repositories/{repositoryId}/objectives/{objectiveId}/progress",
      "/api/repositories/{repositoryId}/objectives/{objectiveId}/resume",
      "/api/repositories/{repositoryId}/objectives/{objectiveId}/start",
      "/api/repositories/{repositoryId}/tasks",
      "/api/repositories/{repositoryId}/tasks/{taskId}",
      "/api/repositories/{repositoryId}/tasks/{taskId}/attempts",
      "/api/repositories/{repositoryId}/tasks/{taskId}/attempts/latest",
      "/api/repositories/{repositoryId}/tasks/{taskId}/attempts/{attemptId}",
      "/api/repositories/{repositoryId}/tasks/{taskId}/attempts/{attemptId}/cancel",
      "/api/repositories/{repositoryId}/topics",
      "/api/repositories/{repositoryId}/topics/{topicId}",
      "/api/repositories/{repositoryId}/topics/{topicId}/promote",
      "/api/repositories/{repositoryId}/workspaces",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/changes",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/commits",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/diff",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/fetch",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/files",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/ignore",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/ignore/check",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/merge",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/pull",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/push",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/staging",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/status",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/submodules",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/submodules/expand",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/submodules/fetch",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/tree",
      "/health",
    ]);
    const attemptSpec =
      doc.paths[`${repoRoute}/tasks/{taskId}/attempts/{attemptId}`];
    assert.deepEqual(Object.keys(attemptSpec).sort(), ["get", "head"]);
    assert.equal(attemptSpec.get.operationId, "getWorkAttempt");
    assert.equal(attemptSpec.head.operationId, "headGetWorkAttempt");
    const attemptVariants =
      attemptSpec.get.responses[200].content["application/json"].schema.oneOf;
    const reviewedTerminal = attemptVariants.find(
      (variant: { properties?: { review?: unknown } }) =>
        variant.properties?.review,
    );
    assert.ok(reviewedTerminal);
    assert.equal(reviewedTerminal.required.includes("review"), false);
    assert.equal(reviewedTerminal.required.includes("reviewDetails"), false);
    const reviewDetails = reviewedTerminal.properties.reviewDetails;
    assert.deepEqual(reviewDetails.required, ["summary", "findings"]);
    assert.deepEqual(reviewDetails.properties.findings.items.required, [
      "severity",
      "path",
      "category",
      "criterionNumber",
      "message",
    ]);
    assert.equal(
      reviewDetails.properties.findings.items.additionalProperties,
      false,
    );
    assert.deepEqual(reviewedTerminal.properties.state.enum, ["terminal"]);
    assert.deepEqual(
      reviewedTerminal.properties.review.oneOf.map(
        (variant: { required: string[] }) => variant.required,
      ),
      [
        ["decision", "findingCount", "roundCount"],
        ["decision", "findingCount", "roundCount"],
      ],
    );
    const objectives = doc.paths[`${repoRoute}/objectives`];
    assert.deepEqual(Object.keys(objectives).sort(), ["get", "head", "post"]);
    assert.equal(objectives.get.operationId, "listObjectives");
    assert.equal(objectives.head.operationId, "headListObjectives");
    const tasks = doc.paths[`${repoRoute}/tasks`];
    assert.equal(tasks.get.operationId, "listTasks");
    assert.equal(tasks.head.operationId, "headListTasks");
    const createTaskUnavailable =
      tasks.post.responses[503].content["application/json"].schema;
    assert.equal(
      tasks.post.responses[503].headers["Retry-After"].schema.const,
      1,
    );
    assert.equal(tasks.get.responses[503].headers, undefined);
    assert.deepEqual(
      createTaskUnavailable.properties.details.oneOf[0].properties.reason.enum,
      ["storage_unavailable", "lock_contended"],
    );
    const bodyCapacityError = { const: "request_body_capacity_unavailable" };
    const workBodyRoutes = [
      ["/tasks", "post"],
      ["/tasks/{taskId}", "patch"],
      ["/tasks/{taskId}/attempts", "post"],
      ["/tasks/{taskId}/attempts/{attemptId}/cancel", "post"],
      ["/objectives", "post"],
      ["/objectives/{objectiveId}", "patch"],
      ...["start", "pause", "end", "resume"].map(
        (action) => [`/objectives/{objectiveId}/${action}`, "post"] as const,
      ),
      ["/decisions", "post"],
      ...["answers", "apply", "close"].map(
        (action) => [`/decisions/{decisionId}/${action}`, "post"] as const,
      ),
      ["/workspaces", "post"],
      ["/workspaces/{workspaceId}", "patch"],
      ["/workspaces/{workspaceId}/merge", "post"],
      ["/workspaces/{workspaceId}/ignore", "post"],
      ["/workspaces/{workspaceId}/submodules/expand", "post"],
    ] as const;
    for (const [resource, method] of workBodyRoutes) {
      const unavailable =
        doc.paths[`${repoRoute}${resource}`][method].responses[503];
      const { schema } = unavailable.content["application/json"];
      assert.deepEqual(
        schema.oneOf,
        [
          {
            type: "object",
            additionalProperties: false,
            properties: { error: bodyCapacityError },
            required: ["error"],
          },
          { properties: { error: { not: bodyCapacityError } } },
        ],
        resource,
      );
      assert.match(
        unavailable.description,
        /接続を閉じる。.*Retry-After を返さない/u,
        resource,
      );
    }
    for (const [resource, method] of [
      ["/tasks", "get"],
      ["/tasks/{taskId}", "delete"],
      ["/objectives/{objectiveId}", "delete"],
      ["/workspaces/{workspaceId}", "delete"],
    ] as const) {
      const unavailable =
        doc.paths[`${repoRoute}${resource}`][method].responses[503];
      assert.equal(
        unavailable.content["application/json"].schema.oneOf,
        undefined,
        resource,
      );
    }
    for (const [resource, method] of [
      ["ignore", "delete"],
      ["submodules", "delete"],
      ["submodules", "patch"],
    ] as const) {
      const operation =
        doc.paths[`${repoRoute}/workspaces/{workspaceId}/${resource}`][method];
      assert.deepEqual(
        operation.parameters
          .filter((parameter: { in: string }) => parameter.in === "query")
          .map(({ name, required }: { name: string; required: boolean }) => [
            name,
            required,
          ]),
        [["path", true]],
      );
      if (method === "delete") {
        assert.equal(operation.requestBody, undefined);
        assert.equal(operation.responses[413], undefined);
        assert.equal(operation.responses[415], undefined);
        assert.doesNotMatch(
          operation.responses[503].description,
          /request_body_capacity_unavailable/u,
        );
      } else {
        const schema = operation.requestBody.content["application/json"].schema;
        assert.deepEqual(Object.keys(schema.properties), ["revision"]);
        assert.deepEqual(schema.required, ["revision"]);
        assert.equal(schema.additionalProperties, false);
      }
    }
    const taskPage =
      tasks.get.responses["200"].content["application/json"].schema;
    assert.deepEqual(Object.keys(taskPage.properties), [
      "tasks",
      "continuation",
    ]);
    assert.deepEqual(Object.keys(taskPage.properties.tasks.items.properties), [
      "taskId",
      "title",
      "objectiveId",
    ]);
    assert.deepEqual(
      objectives.get.parameters.map(({ name }: { name: string }) => name),
      ["repositoryId", "cursor", "limit", "milestoneId"],
    );
    assert.deepEqual(objectives.head.parameters, objectives.get.parameters);
    assert.deepEqual(tasks.get.parameters, objectives.get.parameters);
    assert.deepEqual(tasks.head.parameters, tasks.get.parameters);
    const milestones = doc.paths[`${repoRoute}/milestones`];
    const currentMilestone = doc.paths[`${repoRoute}/milestones/current`];
    const milestone = doc.paths[`${repoRoute}/milestones/{milestoneId}`];
    for (const operation of [milestones, currentMilestone, milestone]) {
      assert.ok(operation.get.summary.trim());
      assert.ok(operation.get.description.trim());
      assert.match(
        operation.get.responses[403].description,
        /対象の読取りが許可されない。.*本人のGitホスト連携が必要。/u,
      );
      assert.equal(operation.head.responses[200].content, undefined);
    }
    const rpc = await invokeMcpRequest(
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/list",
        params: {
          _meta: {
            "io.modelcontextprotocol/protocolVersion":
              MCP_COORDINATOR_PROTOCOL_VERSION,
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
      },
      {
        workAttempts: {
          repository: { kind: "local", directory: fixture.directory },
        },
        projectContext: {
          readPortfolio: async () => assert.fail("not a read"),
        },
        aiHistory: {
          repository: { scope: "local", repositoryRoot: fixture.directory },
        },
        recordOperations: () => assert.fail("not a record operation"),
      },
    );
    assert.equal(rpc.error, undefined);
    const { tools } = rpc.result as {
      tools: {
        name: string;
        title: string;
        description: string;
        annotations: { readOnlyHint: boolean };
        inputSchema: {
          properties: Record<string, unknown>;
          required: string[];
        };
        outputSchema?: { properties: Record<string, unknown> };
      }[];
    };
    const repositoryOperations = Object.entries(
      doc.paths as Record<
        string,
        Record<
          string,
          {
            operationId: string;
            summary: string;
            description: string;
          }
        >
      >,
    )
      .filter(([pathname]) => pathname.startsWith(`${repoRoute}/`))
      .flatMap(([pathname, routes]) =>
        Object.entries(routes)
          .filter(([method]) => method !== "head")
          .map(([method, operation]) => ({ pathname, method, operation })),
      );
    const workspaceOperations = repositoryOperations
      .filter(
        ({ pathname }) =>
          pathname === `${repoRoute}/workspaces` ||
          pathname.startsWith(`${repoRoute}/workspaces/`),
      )
      .map(({ operation }) => operation);
    // 取得・プル・子の追加・切替え・削除・取得の6操作を含む。
    assert.equal(workspaceOperations.length, 27);
    for (const operation of workspaceOperations) {
      const tool = tools.find(
        ({ name }) => name === expectedMcpToolName(operation.operationId),
      );
      if (operation.operationId === "getWorkspaceStatus") {
        assert.equal(tool, undefined);
      } else {
        assert.ok(tool, operation.operationId);
        if (operation.operationId === "pushWorkspace") {
          // 単体のMCPは1回の呼出しで同名の上流へ送信する（H7）。送信先の識別は受け付けない。
          assert.equal(tool.annotations.readOnlyHint, false);
          assert.equal(
            (tool.annotations as { openWorldHint?: boolean }).openWorldHint,
            true,
          );
          assert.doesNotMatch(tool.description, /destinationIdentity/u);
          assert.match(tool.description, /1回の呼出し/u);
          assert.equal(
            Object.hasOwn(
              tool.inputSchema.properties ?? {},
              "destinationIdentity",
            ),
            false,
          );
          assert.deepEqual(tool.inputSchema.required, [
            "repositoryId",
            "workspaceId",
            "revisionIdentity",
          ]);
          assert.match(operation.description, /本人が確認した送信先/u);
        } else {
          assert.equal(tool.title, operation.summary);
          assert.equal(tool.description, operation.description);
        }
      }
    }
    const executionOperations = repositoryOperations.filter(({ pathname }) =>
      /^(?:objectives|tasks|decisions)(?:\/|$)/u.test(
        pathname.slice(repoRoute.length + 1),
      ),
    );
    assert.equal(executionOperations.length, 25);
    for (const { method, operation } of executionOperations) {
      const tool = tools.find(
        ({ name }) => name === expectedMcpToolName(operation.operationId),
      );
      assert.ok(tool, operation.operationId);
      assert.equal(tool.title, operation.summary);
      assert.equal(tool.description, operation.description);
      assert.equal(tool.annotations.readOnlyHint, method === "get");
    }
    for (const [name, required] of [
      ["crdd.start_objective", ["repositoryId", "objectiveId", "workspaceId"]],
      ["crdd.start_work_attempt", ["repositoryId", "taskId", "workspaceId"]],
      ["crdd.get_latest_work_attempt", ["repositoryId", "taskId"]],
      ["crdd.get_work_attempt", ["repositoryId", "taskId", "attemptId"]],
      [
        "crdd.answer_decision",
        ["repositoryId", "decisionId", "selectedOption", "comment"],
      ],
    ] as const) {
      const tool = tools.find((candidate) => candidate.name === name);
      assert.ok(tool);
      assert.deepEqual(tool.inputSchema.required, required, name);
    }
    for (const [path, expectedRequired] of [
      ["/api/projects", []],
      ["/api/repositories/{repositoryId}/context", ["projectId"]],
      ["/api/repositories/{repositoryId}/ai-history", []],
      [
        "/api/repositories/{repositoryId}/ai-history/{attemptId}",
        ["attemptId"],
      ],
    ] as const) {
      const get = doc.paths[path].get;
      const tool = tools.find(
        ({ name }) => name === expectedMcpToolName(get.operationId),
      );
      assert.ok(tool, path);
      assert.equal(tool.title, get.summary, path);
      assert.equal(tool.description, get.description, path);
      assert.deepEqual(tool.inputSchema.required ?? [], expectedRequired, path);
      assert.ok(get.responses["200"].content["application/json"].schema, path);
    }
    const activityTool = tools.find(
      ({ name }) => name === "crdd.list_ai_history",
    );
    assert.ok(activityTool);
    assert.deepEqual(
      aiHistory.get.parameters.find(
        (parameter: { name: string }) => parameter.name === "limit",
      )?.schema,
      activityTool.inputSchema.properties.limit,
    );
    const sessionResult = await requestRaw(handle.baseUrl, "/api/session");
    assert.equal(sessionResult.status, 200);
    const { repositoryId } = JSON.parse(sessionResult.body.toString("utf8"));
    assert.equal(typeof repositoryId, "string");
    const repositoryPath = `/api/repositories/${encodeURIComponent(repositoryId)}`;
    const projectList = await requestRaw(handle.baseUrl, "/api/projects");
    assert.equal(projectList.status, 200);
    const { projects } = JSON.parse(projectList.body.toString("utf8"));
    assert.ok(projects.length >= 1);
    const { projectId } = projects[0];
    assert.equal(typeof projectId, "string");
    for (const [template, url] of [
      ["/api/projects", "/api/projects"],
      ["/api/projects", "/api/projects?limit=1"],
      [
        "/api/projects/{projectId}",
        `/api/projects/${encodeURIComponent(projectId)}`,
      ],
      [`${repoRoute}/context`, `${repositoryPath}/context`],
      [`${repoRoute}/ai-history`, `${repositoryPath}/ai-history`],
    ] as const) {
      const result =
        url === "/api/projects"
          ? projectList
          : await requestRaw(handle.baseUrl, url);
      assert.equal(result.status, 200, url);
      const schema =
        doc.paths[template].get.responses["200"].content["application/json"]
          .schema;
      const verified = await fromJsonSchema(schema)["~standard"].validate(
        JSON.parse(result.body.toString("utf8")),
      );
      assert.equal(verified.issues, undefined, url);
    }
    for (const [name, path] of [
      ["crdd.list_milestones", milestones],
      ["crdd.get_milestone", milestone],
    ] as const) {
      const tool = tools.find((candidate) => candidate.name === name);
      assert.ok(tool);
      assert.equal(tool.title, path.get.summary);
      assert.equal(tool.description, path.get.description);
      assert.equal(tool.annotations.readOnlyHint, true);
      assert.deepEqual(
        tool.inputSchema.required,
        path.get.parameters.map(({ name }: { name: string }) => name),
      );
      for (const parameter of path.get.parameters) {
        if (parameter.name !== "repositoryId")
          assert.deepEqual(
            tool.inputSchema.properties[parameter.name],
            parameter.schema,
          );
      }
    }
    assert.ok(!tools.some(({ name }) => name === "crdd.get_current_milestone"));
    assert.deepEqual(
      milestones.get.responses[200].content["application/json"].schema.required,
      ["repositoryId", "milestones"],
    );
    const currentMilestoneSchema =
      currentMilestone.get.responses[200].content["application/json"].schema;
    assert.deepEqual(currentMilestoneSchema.required, [
      "repositoryId",
      "milestone",
      "releasePlan",
    ]);
    const [releasePlan, noReleasePlan] =
      currentMilestoneSchema.properties.releasePlan.anyOf;
    assert.equal(Object.hasOwn(releasePlan.properties, "targetVersion"), false);
    assert.equal(noReleasePlan.type, "null");
    const milestoneVariants =
      milestone.get.responses[200].content["application/json"].schema.oneOf;
    assert.equal(milestoneVariants[1].properties.state.const, "current");
    assert.equal(milestoneVariants[2].properties.releasePlan.type, "null");
    const objectiveBody =
      objectives.post.requestBody.content["application/json"].schema;
    const taskBody = tasks.post.requestBody.content["application/json"].schema;
    assert.deepEqual(Object.keys(objectiveBody.properties), [
      "title",
      "definition",
    ]);
    assert.deepEqual(objectiveBody.required, ["title", "definition"]);
    assert.deepEqual(taskBody.required, ["title", "objectiveId", "definition"]);
    assert.equal(Object.hasOwn(taskBody.properties, "id"), false);
    assert.equal(taskBody.properties.requires.type, "array");
    assert.equal(taskBody.properties.requires.uniqueItems, true);
    assert.ok(!taskBody.required.includes("requires"));
    assert.ok(
      Object.hasOwn(
        objectiveBody.properties.definition.properties,
        "milestoneId",
      ),
    );
    assert.ok(
      !objectiveBody.properties.definition.required.includes("milestoneId"),
    );
    assert.ok(
      !Object.hasOwn(taskBody.properties.definition.properties, "milestoneId"),
    );
    const registrations = doc.paths[`${repoRoute}/workspaces`];
    assert.deepEqual(Object.keys(registrations).sort(), [
      "get",
      "head",
      "post",
    ]);
    assert.equal(registrations.get.operationId, "listWorkspaces");
    assert.equal(registrations.head.operationId, "headListWorkspaces");
    assert.deepEqual(
      registrations.get.parameters.map(({ name }: { name: string }) => name),
      ["repositoryId", "cursor", "limit"],
    );
    assert.deepEqual(
      registrations.head.parameters,
      registrations.get.parameters,
    );
    assert.equal(registrations.head.responses[200].content, undefined);
    assert.equal(registrations.post.operationId, "createWorkspace");
    assert.ok(
      registrations.post.requestBody.content[
        "application/json"
      ].schema.required.includes("name"),
    );
    assert.ok(registrations.post.responses[201]);
    const discardRegistration =
      doc.paths[`${repoRoute}/workspaces/{workspaceId}`].delete;
    const workspaceItem = doc.paths[`${repoRoute}/workspaces/{workspaceId}`];
    assert.equal(workspaceItem.get.operationId, "getWorkspace");
    assert.equal(workspaceItem.patch.operationId, "updateWorkspace");
    for (const [method, required] of [
      ["get", ["status", "reason"]],
      ["patch", ["status", "reason", "workspaceId"]],
    ] as const) {
      const schema =
        workspaceItem[method].responses[503].content["application/json"].schema;
      assert.deepEqual(schema.required, ["error"]);
      assert.deepEqual(schema.properties.details.required, required);
    }
    assert.equal(discardRegistration.operationId, "deleteWorkspace");
    assert.equal(discardRegistration.requestBody, undefined);
    assert.equal(
      discardRegistration.responses[503].headers["Retry-After"].schema.const,
      1,
    );
    const unconfirmedDiscard =
      discardRegistration.responses[503].content["application/json"].schema;
    assert.deepEqual(unconfirmedDiscard.required, ["error"]);
    const discardFailures = unconfirmedDiscard.properties.details.oneOf;
    assert.deepEqual(discardFailures[0].properties.reason.enum, [
      "lock_contended",
    ]);
    assert.deepEqual(discardFailures[1].required, [
      "status",
      "reason",
      "workspaceId",
    ]);
    const diff = doc.paths[`${repoRoute}/workspaces/{workspaceId}/diff`];
    assert.deepEqual(diff.get.parameters, diff.head.parameters);
    assert.equal(diff.head.responses[200].content, undefined);
    const taskAttempts = `${repoRoute}/tasks/{taskId}/attempts`;
    for (const [resource, identifier] of [
      ["objectives", "objectiveId"],
      ["tasks", "taskId"],
    ] as const) {
      const item = doc.paths[`${repoRoute}/${resource}/{${identifier}}`];
      const change = item.patch;
      assert.equal(
        item.delete.responses[503].headers["Retry-After"].schema.const,
        1,
      );
      const singular = resource === "objectives" ? "Objective" : "Task";
      assert.equal(item.get.operationId, `get${singular}`);
      assert.equal(item.head.operationId, `headGet${singular}`);
      assert.equal(change.operationId, `update${singular}`);
      assert.equal(item.delete.operationId, `delete${singular}`);
      assert.equal(
        doc.paths[`${repoRoute}/${resource}`].post.operationId,
        `create${singular}`,
      );
      const input = change.requestBody.content["application/json"].schema;
      assert.deepEqual(input.required ?? [], []);
      assert.equal(input.minProperties, 1);
      assert.equal(input.properties.title.type, "string");
      assert.equal(input.properties.definition.minProperties, 1);
      assert.equal(input.properties.definition.additionalProperties, false);
      assert.ok(change.responses[200]);
      assert.ok(change.responses[409]);
    }
    const objectiveStart =
      doc.paths[`${repoRoute}/objectives/{objectiveId}/start`].post;
    assert.equal(objectiveStart.operationId, "startObjective");
    assert.ok(objectiveStart.responses[202].headers.Location);
    const objectiveResume =
      doc.paths[`${repoRoute}/objectives/{objectiveId}/resume`].post;
    assert.equal(objectiveResume.operationId, "resumeObjective");
    assert.ok(objectiveResume.responses[202].headers.Location);
    const objectivePause =
      doc.paths[`${repoRoute}/objectives/{objectiveId}/pause`].post;
    assert.equal(objectivePause.operationId, "pauseObjective");
    assert.ok(objectivePause.responses[200]);
    assert.ok(objectivePause.responses[409]);
    assert.deepEqual(
      objectivePause.requestBody.content["application/json"].schema.properties,
      {},
    );
    const objectiveEnd =
      doc.paths[`${repoRoute}/objectives/{objectiveId}/end`].post;
    assert.equal(objectiveEnd.operationId, "endObjective");
    assert.deepEqual(
      objectiveEnd.requestBody.content["application/json"].schema.properties,
      {},
    );
    assert.deepEqual(
      objectiveEnd.responses[200].content["application/json"].schema.properties
        .state.enum,
      ["ended"],
    );
    assert.ok(objectiveEnd.responses[409]);
    const objectiveProgress =
      doc.paths[`${repoRoute}/objectives/{objectiveId}/progress`];
    const detailSchema =
      doc.paths[`${repoRoute}/objectives/{objectiveId}`].get.responses[200]
        .content["application/json"].schema;
    const progressSchema =
      objectiveProgress.get.responses[200].content["application/json"].schema;
    assert.ok(progressSchema.properties.tasks.items.required.includes("title"));
    assert.doesNotMatch(JSON.stringify(progressSchema), /"reviewDetails"/u);
    assert.ok(detailSchema.required.includes("availableActions"));
    assert.deepEqual(
      detailSchema.properties.availableActions,
      progressSchema.properties.availableActions,
    );
    assert.deepEqual(detailSchema.properties.availableActions.items.enum, [
      "pause",
      "end",
      "resume",
      "rename",
      "update",
      "delete",
    ]);
    assert.equal(detailSchema.properties.availableActions.uniqueItems, true);
    assert.equal(
      Object.hasOwn(detailSchema.properties.availableActions, "maxItems"),
      false,
    );
    const taskActionSchema =
      doc.paths[`${repoRoute}/tasks/{taskId}`].get.responses[200].content[
        "application/json"
      ].schema.properties.availableActions;
    assert.deepEqual(taskActionSchema.items.enum, [
      "start",
      "rename",
      "update",
      "delete",
    ]);
    assert.equal(Object.hasOwn(taskActionSchema, "maxItems"), false);
    for (const [toolName, schema] of [
      ["crdd.get_task", taskActionSchema],
      ["crdd.get_objective", detailSchema.properties.availableActions],
      [
        "crdd.get_objective_progress",
        progressSchema.properties.availableActions,
      ],
    ] as const)
      assert.deepEqual(
        tools.find(({ name }) => name === toolName)?.outputSchema?.properties
          .availableActions,
        schema,
      );
    assert.equal(objectiveProgress.get.operationId, "getObjectiveProgress");
    assert.equal(
      objectiveProgress.head.operationId,
      "headGetObjectiveProgress",
    );
    assert.equal(doc.paths[taskAttempts].post.operationId, "startWorkAttempt");
    assert.equal(
      doc.paths[`${taskAttempts}/latest`].head.operationId,
      "headGetLatestWorkAttempt",
    );
    assert.deepEqual(
      doc.paths[`${taskAttempts}/latest`].get.responses[200].content[
        "application/json"
      ].schema.oneOf,
      attemptVariants,
    );
    const attemptReceipt = doc.paths[taskAttempts].post.responses[202];
    assert.ok(attemptReceipt.headers.Location);
    const receiptSchema = attemptReceipt.content["application/json"].schema;
    assert.equal(Object.hasOwn(receiptSchema.properties, "resumed"), false);
    const cancelAttemptSpec =
      doc.paths[`${repoRoute}/tasks/{taskId}/attempts/{attemptId}/cancel`];
    assert.deepEqual(Object.keys(cancelAttemptSpec), ["post"]);
    assert.equal(cancelAttemptSpec.post.operationId, "cancelWorkAttempt");
    const cancellationError =
      cancelAttemptSpec.post.responses[409].content["application/json"].schema;
    assert.deepEqual(cancellationError.required, ["error"]);
    assert.deepEqual(cancellationError.properties.details.required, [
      "status",
      "reason",
    ]);
    assert.ok(cancelAttemptSpec.post.responses[202].headers.Location);
    assert.equal(attemptSpec.head.responses[200].content, undefined);
    const uncertainAttempt =
      attemptSpec.get.responses[503].content["application/json"].schema
        .properties.details.oneOf[1];
    assert.deepEqual(uncertainAttempt.dependentRequired, {
      taskId: ["attemptId"],
      attemptId: ["taskId"],
    });
    assert.deepEqual(Object.keys(attemptSpec.get.responses).sort(), [
      "200",
      "400",
      "401",
      "403",
      "404",
      "503",
    ]);
    const [pendingAttempt, handedAttempt, terminalAttempt, interruption] =
      attemptSpec.get.responses[200].content["application/json"].schema.oneOf;
    assert.deepEqual(pendingAttempt.properties.state.enum, ["accepted"]);
    assert.deepEqual(pendingAttempt.properties.availableActions.items.enum, [
      "cancel",
    ]);
    assert.equal(Object.hasOwn(pendingAttempt.properties, "outcome"), false);
    assert.deepEqual(handedAttempt.properties.state.enum, [
      "paused",
      "dispatching",
    ]);
    assert.deepEqual(handedAttempt.properties.availableActions.items.enum, [
      "cancel",
    ]);
    assert.equal(Object.hasOwn(handedAttempt.properties, "outcome"), false);
    assert.deepEqual(terminalAttempt.properties.state.enum, ["terminal"]);
    assert.equal(terminalAttempt.properties.availableActions.maxItems, 0);
    assert.ok(terminalAttempt.required.includes("outcome"));
    assert.ok(terminalAttempt.properties.outcome.enum.includes("interrupted"));
    const [interruptedAttempt, linkedRecovery] = interruption.oneOf;
    assert.deepEqual(interruptedAttempt.properties.state.enum, ["dispatching"]);
    assert.deepEqual(interruptedAttempt.properties.executionObservation.enum, [
      "interrupted",
      "recovering",
      "unconfirmed",
    ]);
    assert.equal(interruptedAttempt.properties.availableActions.maxItems, 0);
    assert.equal(
      Object.hasOwn(interruptedAttempt.properties, "outcome"),
      false,
    );
    assert.equal(
      Object.hasOwn(interruptedAttempt.properties, "recoveryId"),
      false,
    );
    assert.deepEqual(linkedRecovery.properties.state.enum, ["dispatching"]);
    assert.deepEqual(linkedRecovery.properties.executionObservation.enum, [
      "unconfirmed",
    ]);
    assert.equal(linkedRecovery.properties.availableActions.maxItems, 0);
    assert.ok(linkedRecovery.required.includes("recoveryId"));
    const progressRecovery =
      progressSchema.properties.tasks.items.properties.attempt.oneOf.at(-1)
        .oneOf[1];
    assert.deepEqual(
      progressRecovery.properties.recoveryId,
      linkedRecovery.properties.recoveryId,
    );
    assert.deepEqual(progressRecovery.properties.executionObservation.enum, [
      "unconfirmed",
    ]);
    assert.ok(progressRecovery.required.includes("recoveryId"));
    const recoveryPattern = new RegExp(
      linkedRecovery.properties.recoveryId.pattern,
      "u",
    );
    assert.match("host-operation.OP-012345", recoveryPattern);
    assert.match(
      "docker-task.00000000-0000-4000-8000-000000000101",
      recoveryPattern,
    );
    assert.doesNotMatch(
      "00000000-0000-4000-8000-000000000101",
      recoveryPattern,
    );
    const merge =
      doc.paths[
        "/api/repositories/{repositoryId}/workspaces/{workspaceId}/merge"
      ].post;
    assert.equal(merge.operationId, "mergeWorkspace");
    assert.deepEqual(
      merge.requestBody.content["application/json"].schema.required.toSorted(),
      ["sourceCommit", "sourceWorkspaceId"],
    );
    const topics = doc.paths["/api/repositories/{repositoryId}/topics"];
    for (const resource of ["topics", "meetings"]) {
      const record = doc.paths[`${repoRoute}/${resource}`];
      assert.equal(
        record.get.parameters.find(
          (parameter: { name: string }) => parameter.name === "limit",
        ).schema.maximum,
        50,
      );
      const invalid = await requestRaw(
        handle.baseUrl,
        `/api/repositories/repository.example/${resource}?limit=51`,
        "GET",
      );
      assert.equal(invalid.status, 400);
    }
    assert.equal(topics.get.operationId, "listTopics");
    assert.equal(topics.post.operationId, "createTopic");
    assert.deepEqual(
      Object.keys(topics.post.responses).filter((status) =>
        status.startsWith("2"),
      ),
      ["201"],
    );
    const topic =
      doc.paths["/api/repositories/{repositoryId}/topics/{topicId}"];
    assert.deepEqual(
      topic.patch.requestBody.content["application/json"].schema.required,
      ["markdown"],
    );
    for (const [kind, id] of [
      ["topic", "deleteTopic"],
      ["meeting", "deleteMeeting"],
    ]) {
      const { delete: remove } = doc.paths[`${repoRoute}/${kind}s/{${kind}Id}`];
      assert.equal(remove.operationId, id);
      assert.equal(Object.hasOwn(remove, "requestBody"), false);
      assert.ok(remove.responses["409"]);
    }
    const outcome =
      doc.paths[
        "/api/repositories/{repositoryId}/meetings/{meetingId}/outcomes/{outcomeId}/treat"
      ].post;
    assert.equal(outcome.operationId, "treatMeetingOutcome");
    const topicCreateConflict = topics.post.responses["409"].description;
    assert.match(topicCreateConflict, /同じ識別子/u);
    assert.doesNotMatch(topicCreateConflict, /議事結果|参照されている/u);
    const meetingItem = doc.paths[`${repoRoute}/meetings/{meetingId}`];
    assert.match(
      meetingItem.delete.responses["409"].description,
      /他の記録から参照/u,
    );
    assert.match(
      outcome.responses["409"].description,
      /処置先が同じProjectに属していない/u,
    );
    assert.doesNotMatch(outcome.responses["409"].description, /同じ識別子/u);
    const recordOperations = [
      ...["topic", "meeting"].flatMap((kind) => {
        const collection = doc.paths[`${repoRoute}/${kind}s`];
        const item = doc.paths[`${repoRoute}/${kind}s/{${kind}Id}`];
        return [
          collection.get,
          collection.post,
          item.get,
          item.patch,
          item.delete,
        ];
      }),
      doc.paths[`${repoRoute}/topics/{topicId}/promote`].post,
      outcome,
    ];
    assert.equal(
      new Set(recordOperations.map((operation) => operation.operationId)).size,
      12,
    );
    for (const operation of recordOperations) {
      const tool = tools.find(
        (candidate) =>
          candidate.name === expectedMcpToolName(operation.operationId),
      );
      assert.ok(tool, operation.operationId);
      assert.equal(tool.title, operation.summary);
      assert.equal(tool.description, operation.description);
    }
    assert.match(
      doc.paths[`${repoRoute}/meetings`].get.description,
      /開催日時の降順/u,
    );
    const outcomeBody = outcome.requestBody.content["application/json"].schema;
    for (const branch of [outcomeBody, ...outcomeBody.anyOf])
      for (const pathField of ["repositoryId", "meetingId", "outcomeId"])
        assert.equal(Object.hasOwn(branch.properties, pathField), false);
    const context = doc.paths[`${repoRoute}/context`];
    for (const method of ["get", "head"]) {
      assert.deepEqual(
        context[method].responses["200"].headers["X-CRDD-Workspace-Access"]
          .schema.enum,
        ["read", "write"],
      );
    }
    const decisionCollection = `${repoRoute}/decisions`;
    assert.equal(executionHttpOperations.length, 44);
    for (const row of executionHttpOperations) {
      const pathname = row.path.replace(/:(\w+)/gu, "{$1}");
      const pathItem = doc.paths[pathname];
      const operation = pathItem[row.method];
      const name = "tool" in row ? row.tool : row.operationId;
      assert.ok(row.summary.trim(), name);
      assert.ok(row.description.trim(), name);
      assert.ok(Object.keys(row.success).length > 0, name);
      assert.ok(Object.keys(row.failures).length > 0, name);
      for (const response of Object.values(row.failures))
        assert.ok(response.description.trim(), name);
      assert.equal(operation.summary, row.summary);
      assert.equal(operation.description, row.description);
      if ("tool" in row) {
        const tool = tools.find((candidate) => candidate.name === row.tool);
        assert.ok(tool, name);
        assert.equal(tool.title, row.summary);
        assert.equal(tool.description, row.description);
      } else {
        assert.equal(operation.operationId, row.operationId);
        assert.equal(
          tools.some((tool) => tool.name === expectedMcpToolName(name)),
          false,
        );
      }
      if (row.method === "get") {
        assert.ok(pathItem.head, name);
        for (const response of Object.values<object>(pathItem.head.responses))
          assert.equal(Object.hasOwn(response, "content"), false, name);
      }
      const {
        "403": publishedAccess,
        "404": publishedNotFound,
        "503": publishedUnavailable,
        ...responses
      } = operation.responses;
      const { "403": access, "503": unavailable, ...failures } = row.failures;
      const notFound = "404" in failures ? failures["404"] : undefined;
      assert.deepEqual(responses, {
        ...row.success,
        ...Object.fromEntries(
          Object.entries(failures).filter(([status]) => status !== "404"),
        ),
      });
      if (row.method === "get") {
        assert.deepEqual(publishedNotFound, notFound, name);
      } else {
        assert.match(
          publishedNotFound.description,
          /書込み権限がない場合も404/u,
          name,
        );
        if (notFound) {
          assert.deepEqual(publishedNotFound.content, notFound.content, name);
        }
      }
      if (
        workBodyRoutes.some(
          ([resource, method]) =>
            pathname === `${repoRoute}${resource}` && row.method === method,
        )
      ) {
        const { oneOf: _bodyCapacity, ...publishedSchema } =
          publishedUnavailable.content["application/json"].schema;
        assert.deepEqual(
          publishedSchema,
          unavailable.content["application/json"].schema,
        );
        assert.deepEqual(
          publishedUnavailable.headers,
          "headers" in unavailable ? unavailable.headers : undefined,
        );
        assert.ok(
          publishedUnavailable.description.startsWith(unavailable.description),
        );
      } else {
        assert.deepEqual(publishedUnavailable, unavailable);
      }
      assert.ok(publishedAccess.description.startsWith(access.description));
      assert.match(publishedAccess.description, /git_host_link_required/u);
      assert.deepEqual(
        publishedAccess.content["application/json"].schema,
        access.content["application/json"].schema,
      );
    }
    for (const [suffix, operationId, required, success] of [
      ["", "requestDecision", ["kind", "target", "basis", "question"], "201"],
      [
        "/{decisionId}/answers",
        "answerDecision",
        ["selectedOption", "comment"],
        "200",
      ],
      ["/{decisionId}/apply", "applyDecision", [], "200"],
      ["/{decisionId}/close", "closeDecision", ["reason"], "200"],
    ] as const) {
      const { post } = doc.paths[`${decisionCollection}${suffix}`];
      assert.equal(post.operationId, operationId);
      const schema = post.requestBody.content["application/json"].schema;
      assert.equal(schema.additionalProperties, false);
      assert.deepEqual(schema.required, required);
      assert.deepEqual(Object.keys(schema.properties), [
        ...required,
        ...(operationId === "answerDecision" ? ["evidence"] : []),
      ]);
      assert.ok(post.responses[success]);
      if (success === "201")
        assert.ok(post.responses[success].headers.Location.required);
      assert.ok(
        post.responses["409"].content["application/json"].schema.properties
          .details,
      );
      assert.ok(
        post.responses["503"].content["application/json"].schema.properties
          .details,
      );
      assert.ok(
        post.parameters.some(
          ({ name, in: location }: { name: string; in: string }) =>
            name === "X-CRDD-Action-Token" && location === "header",
        ),
      );
    }
    assert.equal(
      (
        await requestRaw(
          handle.baseUrl,
          "/api/execution/decisions/submit",
          "POST",
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await requestRaw(
          handle.baseUrl,
          "/api/execution/objectives/run",
          "POST",
        )
      ).status,
      404,
    );
    assert.equal(
      (await requestRaw(handle.baseUrl, "/api/execution/state", "GET")).status,
      404,
    );
    assert.equal(
      (await requestRaw(handle.baseUrl, "/api/execution", "POST")).status,
      404,
    );
    assert.equal(
      (await requestRaw(handle.baseUrl, "/api/runtime-definition", "POST"))
        .status,
      404,
    );
    for (const legacy of [
      "/workspace/action",
      "/ai-selection/action",
      "/api/execution-definition",
      "/api/execution/definition",
    ])
      assert.equal(
        (await requestRaw(handle.baseUrl, legacy, "POST")).status,
        404,
      );
    const definitionBase = "/api/repositories/{repositoryId}";
    assert.equal(Object.hasOwn(doc.paths, "/api/execution/definition"), false);
    for (const [resource, methods] of [
      ["objectives", ["get", "head", "post"]],
      ["objectives/{objectiveId}", ["delete", "get", "head", "patch"]],
      ["tasks", ["get", "head", "post"]],
      ["tasks/{taskId}", ["delete", "get", "head", "patch"]],
    ] as const)
      assert.deepEqual(
        Object.keys(doc.paths[`${definitionBase}/${resource}`]).sort(),
        methods,
      );
    for (const [resource, operationId] of [
      ["objectives/{objectiveId}", "deleteObjective"],
      ["tasks/{taskId}", "deleteTask"],
    ]) {
      const entry = doc.paths[`${definitionBase}/${resource}`];
      assert.equal(entry.delete.operationId, operationId);
      assert.equal(Object.hasOwn(entry.delete, "requestBody"), false);
      assert.deepEqual(
        entry.delete.responses["409"].content["application/json"].schema
          .properties.details.properties.status.enum,
        ["blocked"],
      );
    }
    const page = await requestRaw(handle.baseUrl, "/docs");
    assert.equal(page.status, 200);
    assert.match(page.body.toString("utf8"), /id="swagger-ui"/u);
    assert.match(
      String(page.headers["content-security-policy"]),
      /connect-src 'self'/u,
    );
    assert.equal(page.headers["cache-control"], "no-store");
    const docsWithLocalHost = await requestTransport(
      handle.baseUrl,
      "/docs",
      "GET",
      undefined,
      { Host: `localhost:${new URL(handle.baseUrl).port}` },
    );
    assert.equal(docsWithLocalHost.status, 200);
    const initializer = await requestRaw(
      handle.baseUrl,
      "/docs/swagger-initializer.js",
    );
    assert.equal(initializer.status, 200);
    assert.match(
      initializer.body.toString("utf8"),
      /supportedSubmitMethods: \[\]/u,
    );
    assert.match(initializer.body.toString("utf8"), /validatorUrl: null/u);
    assert.match(
      initializer.body.toString("utf8"),
      /persistAuthorization: false/u,
    );
    const assets = [
      ["/docs/swagger-ui.css", /^text\/css/u],
      ["/docs/swagger-ui-bundle.js", /^text\/javascript/u],
    ] as const;
    for (const [asset, mediaType] of assets) {
      const delivered = await requestRaw(handle.baseUrl, asset);
      assert.equal(delivered.status, 200);
      assert.match(String(delivered.headers["content-type"]), mediaType);
      assert.ok(delivered.body.length > 0);
    }
    const head = await requestRaw(handle.baseUrl, "/openapi.json", "HEAD");
    assert.equal(head.status, 200);
    assert.equal(head.body.length, 0);
    assert.equal(
      (await requestRaw(handle.baseUrl, "/docs", "POST")).status,
      405,
    );
    for (const forbidden of [
      "/docs/",
      "/docs/package.json",
      "/docs/%73wagger-ui.css",
    ])
      assert.equal((await requestRaw(handle.baseUrl, forbidden)).status, 404);
    const forwarded = await fetch(`${handle.baseUrl}/docs`, {
      headers: { "x-forwarded-host": "foreign.example" },
    });
    assert.equal(forwarded.status, 403);
  } finally {
    await handle.close();
    fixture.confirmServerClosed();
  }
  await assert.rejects(requestRaw(handle.baseUrl, "/docs"));
});

/**
 * Expressの既定Routing・応答加工で既存のHTTP契約を広げない。
 * @responsibility 大小文字・末尾slash・encoded Path・Method・HEADと旧入口の拒否を公開HTTPで確認する。
 * @trace ERB-IT-021
 * @precondition 現在Repositoryを読取り、localhost Server一件だけを起動する。
 * @stimulus 固定の正常・境界・未知PathとMethodを逐次要求する。
 * @observation status、Allow、本文、容量Header、Security Headerを取得する。
 * @oracle 暗黙Route・OPTIONS応答・Express情報を追加せず、HEADは本文なし、撤去した候補操作は一般の未対応POSTとして拒否する。
 * @cleanup finallyで所有Serverをjoinし、終了後の接続拒否を確認する。
 * @boundary 実HTTPとExpress受付。外部AI・Docker・保存Effectは使用しない。
 */
test("Express受付は現行のPath・Method・HEAD・固定拒否を維持する", async () => {
  const handle = await startWorkbench({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: repositoryRoot,
  });
  try {
    const repo = "/api/repositories/repo.fixture";
    for (const [method, pathname, expectedStatus, expectedBody] of [
      ["GET", "/PROJECT", 404, "not_found\n"],
      ["GET", "/project/", 404, "not_found\n"],
      ["GET", "/%70roject", 404, "not_found\n"],
      ["GET", "/unknown", 404, "not_found\n"],
      [
        "GET",
        `${repo}/context?projectId=project.other`,
        400,
        '{"error":"invalid_request"}',
      ],
      ["GET", "/api/projects/%ZZ", 400, '{"error":"invalid_request"}'],
      ["HEAD", "/api/projects/%ZZ", 400, ""],
      ["POST", "/unknown", 404, "not_found\n"],
      ["OPTIONS", "/", 405, "method_not_allowed\n"],
      ["PUT", "/", 405, "method_not_allowed\n"],
      ["POST", "/api/unknown-write", 404, '{"error":"resource_not_found"}'],
      [
        "POST",
        "/api/projects/project.example",
        405,
        '{"error":"method_not_allowed"}',
      ],
    ] as const) {
      const response = await fetch(`${handle.baseUrl}${pathname}`, {
        method,
        redirect: "manual",
      });
      assert.equal(response.status, expectedStatus, `${method} ${pathname}`);
      assert.equal(await response.text(), expectedBody);
      assert.equal(response.headers.get("x-powered-by"), null);
      assert.equal(response.headers.get("etag"), null);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.equal(response.headers.get("x-content-type-options"), "nosniff");
      if (expectedStatus === 405)
        assert.equal(response.headers.get("allow"), "GET, HEAD");
    }
    const url = `${handle.baseUrl}/health`;
    const get = await fetch(url);
    const body = await get.text();
    const head = await fetch(url, { method: "HEAD" });
    assert.equal(get.status, 200);
    assert.deepEqual(JSON.parse(body), {
      contract: "crdd/server/health",
      status: "ready",
      mode: "repository",
    });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
    assert.equal(
      head.headers.get("content-length"),
      String(Buffer.byteLength(body)),
    );
    assert.equal(
      head.headers.get("content-type"),
      get.headers.get("content-type"),
    );
    assert.equal(head.headers.get("x-powered-by"), null);
  } finally {
    await handle.close();
  }
  await assert.rejects(fetch(handle.healthUrl));
});
