/**
 * Workbench HTTPの受付と診断配信をServerの公開入口で確認する。
 * @packageDocumentation
 * @responsibility 旧構成拒否、固定Route、開発資料、Status・Header・Listener終了を確認する。
 * @trace ERB-IT-021
 * @level IT
 * @boundary loopback HTTPとServer公開入口。実AI・Dockerは使わない。
 */
import assert from "node:assert/strict";
import type { IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import test from "node:test";
import { resolveVerifiedRepositoryRootFromWorkingDirectory } from "@qual-lab/crdd-version-control";
import { startWorkbench } from "../../src/app.ts";
import {
  RequestBodyTooLarge,
  readJsonRequestBody,
} from "../../src/transport/api-http.ts";
import { requestRaw, requestTransport } from "../support/workbench-http.ts";
import { assertManagementResponse } from "../support/workbench-wire.ts";

const repositoryRoot = resolveVerifiedRepositoryRootFromWorkingDirectory(
  import.meta.dirname,
);

/** 単体の操作トークンを同一Originのセッション応答にだけ公開する。 @trace ERB-IT-021 */
test("単体セッションは起動先・操作可否を返し、別Originにはトークンを返さない", async () => {
  const server = await startWorkbench({ workingDirectory: repositoryRoot });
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
    publication: "confirmed",
    cleanupConfirmed: true,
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
  const handle = await startWorkbench({ workingDirectory: repositoryRoot });
  const baseUrl = handle.baseUrl;
  for (const forbidden of [
    "/package.json",
    "/../package.json",
    "/04_UI/assets/brand/crdd-brand-icon-512x512.jpg",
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
test("開発用API仕様は明示localhostモードで同一Originの固定資産だけを返す", async () => {
  const handle = await startWorkbench({
    workingDirectory: repositoryRoot,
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
    const operationIds = Object.values(
      doc.paths as Record<string, Record<string, { operationId: string }>>,
    ).flatMap((operations) =>
      Object.entries(operations)
        .filter(([method]) =>
          /^(get|head|post|put|patch|delete|options|trace)$/u.test(method),
        )
        .map(([, { operationId }]) => operationId),
    );
    for (const id of operationIds) {
      assert.equal(typeof id, "string");
      assert.match(id, /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/u);
    }
    assert.equal(new Set(operationIds).size, operationIds.length);
    for (const [resource, item] of Object.entries(
      doc.paths as Record<string, Record<string, unknown>>,
    ))
      if (Object.hasOwn(item, "get")) {
        const head = doc.paths[resource].head;
        assert.ok(head, resource);
        assert.equal(
          head.operationId,
          `head_${doc.paths[resource].get.operationId}`,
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
    assert.equal(doc.paths["/api/projects"].get.operationId, "list_projects");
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
        `${repoRoute}/activity`,
        ["repositoryId", "cursor", "limit"],
        "?limit=51",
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
      "get_project",
    );
    assert.equal(
      doc.paths["/api/repositories/{repositoryId}/context"].get.operationId,
      "get_project_context",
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
    assert.equal(registration.operationId, "create_workspace");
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
    for (const [resource, operation, fields] of [
      [
        "workspaces/{workspaceId}/tree",
        "get_workspace_tree",
        ["repositoryId", "workspaceId", "directory", "cursor", "ignored"],
      ],
      [
        "workspaces/{workspaceId}/diff",
        "get_workspace_diff",
        ["repositoryId", "workspaceId", "comparison", "path"],
      ],
      [
        "workspaces/{workspaceId}/files",
        "get_workspace_file",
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
    assert.equal(staging.post.operationId, "stage_workspace_files");
    assert.equal(staging.delete.operationId, "unstage_workspace_files");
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
      "commit_workspace",
    );
    assert.equal(publication.operationId, "push_workspace");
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
      [`${repoRoute}/ai-selection`, "put", [200, 400, 403, 409, 503]],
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
      [doc.paths[`${repoRoute}/ai-selection`].put, 409, "snapshot"],
      [doc.paths[`${repoRoute}/topics`].post, 409, "filesystemEffectCount"],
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
    assert.equal(Object.hasOwn(doc.paths, "/api/records"), false);
    assert.equal(
      doc.paths["/api/repositories/{repositoryId}/activity"].get.operationId,
      "get_execution_activity",
    );
    const activity = doc.paths["/api/repositories/{repositoryId}/activity"];
    assert.ok(activity.get.responses["403"].content);
    assert.deepEqual(
      activity.get.responses["403"].content["application/json"].examples
        .gitHostLinkRequired,
      { $ref: "#/components/examples/GitHostLinkRequired" },
    );
    assert.deepEqual(doc.components.examples.GitHostLinkRequired.value, {
      error: "git_host_link_required",
    });
    assert.equal(activity.head.responses["403"].content, undefined);
    assert.deepEqual(Object.keys(activity.get.responses), [
      "200",
      "400",
      "401",
      "403",
      "404",
      "503",
    ]);
    assert.deepEqual(
      Object.keys(activity.head.responses),
      Object.keys(activity.get.responses),
    );
    for (const response of Object.values(activity.head.responses))
      assert.equal(Object.hasOwn(response as object, "content"), false);
    assert.equal(
      Object.hasOwn(doc.components?.securitySchemes ?? {}, "bearerAuth"),
      false,
    );
    assert.equal(Object.hasOwn(doc.paths, "/api/ai-selection"), false);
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
      "/api/repositories/{repositoryId}/activity",
      "/api/repositories/{repositoryId}/ai-selection",
      "/api/repositories/{repositoryId}/artifacts",
      "/api/repositories/{repositoryId}/changes/{changeId}",

      "/api/repositories/{repositoryId}/context",
      "/api/repositories/{repositoryId}/decisions",
      "/api/repositories/{repositoryId}/decisions/{decisionId}",
      "/api/repositories/{repositoryId}/decisions/{decisionId}/answers",
      "/api/repositories/{repositoryId}/decisions/{decisionId}/apply",
      "/api/repositories/{repositoryId}/decisions/{decisionId}/close",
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
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/files",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/ignore",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/ignore/check",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/merge",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/push",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/staging",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/status",
      "/api/repositories/{repositoryId}/workspaces/{workspaceId}/tree",
      "/health",
    ]);
    const attemptSpec =
      doc.paths[`${repoRoute}/tasks/{taskId}/attempts/{attemptId}`];
    assert.deepEqual(Object.keys(attemptSpec).sort(), ["get", "head"]);
    assert.equal(attemptSpec.get.operationId, "get_work_attempt");
    assert.equal(attemptSpec.head.operationId, "head_get_work_attempt");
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
    assert.equal(objectives.get.operationId, "list_objectives");
    assert.equal(objectives.head.operationId, "head_list_objectives");
    const tasks = doc.paths[`${repoRoute}/tasks`];
    assert.equal(tasks.get.operationId, "list_tasks");
    assert.equal(tasks.head.operationId, "head_list_tasks");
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
    const taskPage =
      tasks.get.responses["200"].content["application/json"].schema;
    assert.deepEqual(Object.keys(taskPage.properties), [
      "tasks",
      "continuation",
    ]);
    assert.deepEqual(Object.keys(taskPage.properties.tasks.items.properties), [
      "taskId",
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
      assert.equal(operation.head.responses[200].content, undefined);
    }
    assert.deepEqual(
      milestones.get.responses[200].content["application/json"].schema.required,
      ["repositoryId", "milestones"],
    );
    const currentMilestoneSchema =
      currentMilestone.get.responses[200].content["application/json"].schema;
    assert.deepEqual(currentMilestoneSchema.required, [
      "repositoryId",
      "milestone",
      "state",
      "plan",
    ]);
    assert.equal(currentMilestoneSchema.properties.state.const, "current");
    const [releasePlan, noReleasePlan] =
      currentMilestoneSchema.properties.plan.anyOf;
    assert.equal(releasePlan.properties.state.const, "available");
    assert.equal(noReleasePlan.type, "null");
    const milestoneVariants =
      milestone.get.responses[200].content["application/json"].schema.oneOf;
    assert.equal(milestoneVariants[1].properties.plan.type, "null");
    const objectiveBody =
      objectives.post.requestBody.content["application/json"].schema;
    const taskBody = tasks.post.requestBody.content["application/json"].schema;
    assert.deepEqual(Object.keys(objectiveBody.properties), [
      "id",
      "definition",
    ]);
    assert.deepEqual(objectiveBody.required, ["id", "definition"]);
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
    assert.equal(registrations.get.operationId, "list_workspaces");
    assert.equal(registrations.head.operationId, "head_list_workspaces");
    assert.deepEqual(
      registrations.get.parameters.map(({ name }: { name: string }) => name),
      ["repositoryId", "cursor", "limit"],
    );
    assert.deepEqual(
      registrations.head.parameters,
      registrations.get.parameters,
    );
    assert.equal(registrations.head.responses[200].content, undefined);
    assert.equal(registrations.post.operationId, "create_workspace");
    assert.ok(
      registrations.post.requestBody.content[
        "application/json"
      ].schema.required.includes("name"),
    );
    assert.ok(registrations.post.responses[201]);
    const discardRegistration =
      doc.paths[`${repoRoute}/workspaces/{workspaceId}`].delete;
    const workspaceItem = doc.paths[`${repoRoute}/workspaces/{workspaceId}`];
    assert.equal(workspaceItem.get.operationId, "get_workspace");
    assert.equal(workspaceItem.patch.operationId, "update_workspace");
    for (const [method, required] of [
      ["get", ["status", "reason"]],
      ["patch", ["status", "reason", "workspaceId"]],
    ] as const) {
      const schema =
        workspaceItem[method].responses[503].content["application/json"].schema;
      assert.deepEqual(schema.required, ["error"]);
      assert.deepEqual(schema.properties.details.required, required);
    }
    assert.equal(discardRegistration.operationId, "delete_workspace");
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
      const singular = resource.slice(0, -1);
      assert.equal(item.get.operationId, `get_${singular}`);
      assert.equal(item.head.operationId, `head_get_${singular}`);
      assert.equal(change.operationId, `update_${singular}`);
      assert.equal(item.delete.operationId, `delete_${singular}`);
      assert.equal(
        doc.paths[`${repoRoute}/${resource}`].post.operationId,
        `create_${singular}`,
      );
      const input = change.requestBody.content["application/json"].schema;
      assert.deepEqual(input.required, ["definition"]);
      assert.equal(input.properties.definition.minProperties, 1);
      assert.equal(input.properties.definition.additionalProperties, false);
      assert.ok(change.responses[200]);
      assert.ok(change.responses[409]);
    }
    const objectiveStart =
      doc.paths[`${repoRoute}/objectives/{objectiveId}/start`].post;
    assert.equal(objectiveStart.operationId, "start_objective");
    assert.ok(objectiveStart.responses[202].headers.Location);
    const objectiveResume =
      doc.paths[`${repoRoute}/objectives/{objectiveId}/resume`].post;
    assert.equal(objectiveResume.operationId, "resume_objective");
    assert.ok(objectiveResume.responses[202].headers.Location);
    const objectivePause =
      doc.paths[`${repoRoute}/objectives/{objectiveId}/pause`].post;
    assert.equal(objectivePause.operationId, "pause_objective");
    assert.ok(objectivePause.responses[200]);
    assert.ok(objectivePause.responses[409]);
    assert.deepEqual(
      objectivePause.requestBody.content["application/json"].schema.properties,
      {},
    );
    const objectiveEnd =
      doc.paths[`${repoRoute}/objectives/{objectiveId}/end`].post;
    assert.equal(objectiveEnd.operationId, "end_objective");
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
    assert.doesNotMatch(JSON.stringify(progressSchema), /"reviewDetails"/u);
    assert.ok(detailSchema.required.includes("availableActions"));
    assert.deepEqual(
      detailSchema.properties.availableActions,
      progressSchema.properties.availableActions,
    );
    assert.equal(objectiveProgress.get.operationId, "get_objective_progress");
    assert.equal(
      objectiveProgress.head.operationId,
      "head_get_objective_progress",
    );
    assert.equal(
      doc.paths[taskAttempts].post.operationId,
      "start_work_attempt",
    );
    assert.equal(
      doc.paths[`${taskAttempts}/latest`].head.operationId,
      "head_get_latest_work_attempt",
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
    assert.equal(receiptSchema.properties.resumed.const, true);
    assert.equal(receiptSchema.required.includes("resumed"), false);
    const cancelAttemptSpec =
      doc.paths[`${repoRoute}/tasks/{taskId}/attempts/{attemptId}/cancel`];
    assert.deepEqual(Object.keys(cancelAttemptSpec), ["post"]);
    assert.equal(cancelAttemptSpec.post.operationId, "cancel_work_attempt");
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
    const [pendingAttempt, handedAttempt, terminalAttempt, interruptedAttempt] =
      attemptSpec.get.responses[200].content["application/json"].schema.oneOf;
    assert.deepEqual(pendingAttempt.properties.state.enum, ["accepted"]);
    assert.deepEqual(pendingAttempt.properties.availableActions.items.enum, [
      "cancel",
      "start",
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
    assert.deepEqual(interruptedAttempt.properties.state.enum, ["dispatching"]);
    assert.deepEqual(interruptedAttempt.properties.executionObservation.enum, [
      "interrupted",
    ]);
    assert.equal(interruptedAttempt.properties.availableActions.maxItems, 0);
    assert.equal(
      Object.hasOwn(interruptedAttempt.properties, "outcome"),
      false,
    );
    const merge =
      doc.paths[
        "/api/repositories/{repositoryId}/workspaces/{workspaceId}/merge"
      ].post;
    assert.equal(merge.operationId, "merge_workspace");
    assert.deepEqual(
      merge.requestBody.content["application/json"].schema.required.toSorted(),
      ["sourceCommit"],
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
    assert.equal(topics.get.operationId, "list_topics");
    assert.equal(topics.post.operationId, "create_topic");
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
    for (const kind of ["topic", "meeting"]) {
      const { delete: remove } = doc.paths[`${repoRoute}/${kind}s/{${kind}Id}`];
      assert.equal(remove.operationId, `delete_${kind}`);
      assert.equal(Object.hasOwn(remove, "requestBody"), false);
      assert.ok(remove.responses["409"]);
    }
    const outcome =
      doc.paths[
        "/api/repositories/{repositoryId}/meetings/{meetingId}/outcomes/{outcomeId}/treat"
      ].post;
    assert.equal(outcome.operationId, "treat_meeting_outcome");
    assert.ok(
      !Object.hasOwn(
        outcome.requestBody.content["application/json"].schema.properties,
        "outcomeId",
      ),
    );
    const context = doc.paths[`${repoRoute}/context`];
    for (const method of ["get", "head"]) {
      assert.deepEqual(
        context[method].responses["200"].headers["X-CRDD-Workspace-Access"]
          .schema.enum,
        ["read", "write"],
      );
    }
    const decisionCollection = `${repoRoute}/decisions`;
    for (const [suffix, operationId, required, success] of [
      ["", "request_decision", ["kind", "target", "basis", "question"], "201"],
      [
        "/{decisionId}/answers",
        "answer_decision",
        ["selectedOption", "comment"],
        "200",
      ],
      ["/{decisionId}/apply", "apply_decision", [], "200"],
      ["/{decisionId}/close", "close_decision", ["reason"], "200"],
    ] as const) {
      const { post } = doc.paths[`${decisionCollection}${suffix}`];
      assert.equal(post.operationId, operationId);
      const schema = post.requestBody.content["application/json"].schema;
      assert.equal(schema.additionalProperties, false);
      assert.deepEqual(schema.required, required);
      for (const name of [
        "operation",
        "queueId",
        "milestoneId",
        "repositoryRevision",
        "generation",
        "decisionId",
      ])
        assert.equal(Object.hasOwn(schema.properties, name), false);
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
      ["objectives/{objectiveId}", "delete_objective"],
      ["tasks/{taskId}", "delete_task"],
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
  const handle = await startWorkbench({ workingDirectory: repositoryRoot });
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
      contract: "crdd/server/health/v1",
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
