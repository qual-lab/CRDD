/**
 * crdd-server:system:stdioの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility crdd-server:system:stdioが所有する検証責務を実行する。
 * @trace EST-ST-012
 * @level ST
 * @scope mcp、project、runtime、stdio
 * @boundary EST-ST-012=System/E2E: MCP stdio入口→Application→応答stream
 */

import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PassThrough, Readable, Writable } from "node:stream";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { acquireLock } from "@qual-lab/crdd-lock";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { createLocalWorkObservationScope } from "../../src/service/scope.ts";
import { createMcpServerFactory } from "../../src/transport/mcp.ts";
import { runMcpStdioFixture } from "../support/mcp-factory.ts";
import { testWorkbenchAssetEnvironment } from "../support/workbench-assets.ts";
import { expectedMcpToolName } from "../support/workbench-wire.ts";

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
    env: testWorkbenchAssetEnvironment,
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
    const instructions = client.getInstructions();
    assert.ok(instructions);
    assert.match(
      instructions,
      /応答がなければ、自動で再送せず.*crdd\.list_tasks.*登録済みなら元のTaskを使い、未登録と確認できた場合だけ作り直して/u,
    );
    assert.match(
      listing.tools.find(({ name }) => name === "crdd.create_task")
        ?.description ?? "",
      /応答がなければ、自動で再送せずTask一覧.*登録済みなら元のTaskを使い、未登録と確認できた場合だけ作り直して/u,
    );
    // 単体のMCPも1回の呼出しで同名の上流へ送信する（H7）。送信先の確認の二段は使わない。
    assert.match(instructions, /1回の呼出しで、作業領域の上流/u);
    assert.match(instructions, /本人から送信を依頼されたときだけ/u);
    assert.doesNotMatch(
      instructions,
      /本人に送信先を確認してから|destinationIdentity/u,
    );
    assert.doesNotMatch(instructions, /登録済みの送信先へ送ります/u);
    const advisedTools: readonly string[] =
      instructions.match(/crdd\.[a-z_]+/gu) ?? [];
    assert.ok(advisedTools.includes("crdd.start_work_attempt"));
    assert.ok(advisedTools.includes("crdd.merge_workspace"));
    assert.ok(!advisedTools.includes("crdd.get_current_access"));
    for (const name of advisedTools)
      assert.ok(
        listing.tools.some((tool) => tool.name === name),
        name,
      );
    assert.ok(
      listing.tools.some((tool) => tool.name === "crdd.cancel_work_attempt"),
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
      "getServerHealth",
      "getProject",
      "getChangeDocument",
      "getOwnerArtifact",
      "readAiSelection",
      "saveAiSelection",
      "getWorkspaceStatus",
    ];
    // HEADの操作IDはGETのHTTP用補助であり、独立したMCP Toolにはしない。
    for (const operation of httpOnly)
      assert.ok(
        operations.includes(operation),
        `HTTP-only operation: ${operation}`,
      );
    // 現在版のHTTP固定経路は get_milestone(milestoneId="current") と同じ操作。
    const currentMilestoneAlias = "getCurrentMilestone";
    assert.ok(operations.includes(currentMilestoneAlias));
    assert.deepEqual(
      listing.tools.map(({ name }) => name).sort(),
      operations
        .filter(
          (name) => !httpOnly.includes(name) && name !== currentMilestoneAlias,
        )
        .map(expectedMcpToolName)
        .sort(),
    );
    const result = await client.callTool({
      name: "crdd.list_projects",
      arguments: {},
    });
    assert.notEqual(result.isError, true);
    assert.ok(result.structuredContent);
    const session = await (await fetch(`${address}/api/session`)).json();
    const { repositoryId } = session;
    assert.equal(typeof repositoryId, "string");
    const milestones = `${address}/api/repositories/${repositoryId}/milestones`;
    for (const [suffix, tool, args] of [
      ["", "crdd.list_milestones", {}],
      ["/current", "crdd.get_milestone", { milestoneId: "current" }],
      ["/v0.22.0", "crdd.get_milestone", { milestoneId: "v0.22.0" }],
    ] as const) {
      const http = await fetch(`${milestones}${suffix}`);
      assert.equal(http.status, 200, tool);
      const mcp = await client.callTool({
        name: tool,
        arguments: { repositoryId, ...args },
      });
      assert.equal(mcp.isError, false, tool);
      assert.equal(
        listing.tools.find(({ name }) => name === tool)?.annotations
          ?.readOnlyHint,
        true,
      );
      assert.deepEqual(mcp.structuredContent, await http.json(), tool);
    }
    const missing = await fetch(`${milestones}/v999.0.0`);
    assert.equal(missing.status, 404);
    await missing.body?.cancel();
    const missingTool = await client.callTool({
      name: "crdd.get_milestone",
      arguments: { repositoryId, milestoneId: "v999.0.0" },
    });
    assert.equal(missingTool.isError, true);
    assert.deepEqual(missingTool.structuredContent, {
      status: "missing",
      reason: "milestone_not_found",
    });
  } finally {
    clearTimeout(startupDeadline);
    await client.close();
  }
});

/**
 * 分割保存の試行を、別の公開stdio Processから同じ二つのIDで扱う。
 * @trace EST-ST-012
 * @boundary 公式SDK Client→配布Launcher→現在認可→実TaskとWorkspace Queue。
 */
test("公開stdioは分割試行とObjectiveの受付を別プロセスで照会・制御できる", {
  timeout: 60_000,
}, async (t) => {
  const fixture = createRepositoryTestDirectory("stdio-work-attempt-");
  let childExitUnconfirmed = false;
  t.after(() => {
    if (!childExitUnconfirmed) fixture.cleanup();
  });
  const root = fixture.path;
  const emptyGitConfig = path.join(root, ".fixture-gitconfig");
  fs.writeFileSync(emptyGitConfig, "");
  const gitEnvironment = {
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: emptyGitConfig,
  };
  const fixtureEnvironment = {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !/^git_/iu.test(name)),
    ),
    ...gitEnvironment,
  };
  for (const args of [
    ["init", "--quiet", "--template="],
    ["config", "user.name", "CRDD Test"],
    ["config", "user.email", "test@example.invalid"],
    ["commit", "--allow-empty", "--no-gpg-sign", "--quiet", "-m", "test"],
  ])
    execFileSync("git", args, {
      cwd: root,
      env: fixtureEnvironment,
      stdio: "pipe",
      windowsHide: true,
    });
  const exclude = path.join(root, ".git", "info", "exclude");
  fs.mkdirSync(path.dirname(exclude), { recursive: true });
  fs.writeFileSync(exclude, "# fixture only\n");
  const area = path.join(root, ".crdd");
  const config = path.join(area, "config");
  fs.mkdirSync(config, { recursive: true });
  const repositoryId = "repository.fixture";
  fs.writeFileSync(
    path.join(root, "PROJECT_CONTEXT.md"),
    "# Project Context\n\nProject ID: project.fixture\nRepository ID: repository.fixture\nRepository Role: development\n" +
      [
        "今どうなっているか",
        "何が危ない、または止まっているか",
        "今、人間が決めることは何か",
        "なぜこの状態・判断になったか",
        "次に何をすべきか",
      ]
        .map(
          (name, index) =>
            `\n## ${index + 1}. ${name}\n\n### 結論\n\n合成試験。\n\n| 項目 | 内容 |\n|---|---|\n| 試験 | 固定 |\n`,
        )
        .join(""),
  );
  fs.writeFileSync(
    path.join(config, "repository-manifest.json"),
    JSON.stringify({
      projectId: "project.fixture",
      repositoryId,
      repositoryRole: "development",
    }),
  );
  // AI選定は用意しない。受付と永続照会だけを検証し、Providerは起動しない。
  const entry = fileURLToPath(
    new URL("../../../../template/tools/crdd-server.ts", import.meta.url),
  );
  const withClient = async <T>(operate: (client: Client) => Promise<T>) => {
    const client = new Client(
      { name: "crdd-synthetic-test", version: "1" },
      { versionNegotiation: { mode: { pin: "2026-07-28" } } },
    );
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [entry, "--mcp-stdio", "--docs"],
      cwd: root,
      env: { ...gitEnvironment, ...testWorkbenchAssetEnvironment },
      stderr: "pipe",
    });
    const childClosed = stdioBarrier();
    transport.onclose = childClosed.resolve;
    let diagnostic = "";
    let connected = false;
    transport.stderr?.on("data", (chunk: Buffer) => {
      diagnostic += chunk.toString("utf8");
    });
    childExitUnconfirmed = true;
    try {
      await client.connect(transport);
      connected = true;
      return await operate(client);
    } catch (error) {
      if (diagnostic) t.diagnostic(diagnostic);
      throw error;
    } finally {
      const joinChild = connected || transport.pid !== null;
      let deadline: ReturnType<typeof setTimeout> | undefined;
      try {
        await client.close();
        if (joinChild)
          await Promise.race([
            childClosed.promise,
            new Promise<never>((_, reject) => {
              deadline = setTimeout(
                () =>
                  reject(
                    new Error("公開stdioの子プロセスの終了を確認できない"),
                  ),
                5000,
              );
            }),
          ]);
        childExitUnconfirmed = false;
      } finally {
        clearTimeout(deadline);
      }
    }
  };
  const call = async (
    client: Client,
    name: string,
    args: Record<string, unknown> = {},
  ) => {
    const response = await client.callTool({
      name,
      arguments: { repositoryId, ...args },
    });
    assert.notEqual(response.isError, true, JSON.stringify(response));
    assert.ok(
      response.structuredContent &&
        typeof response.structuredContent === "object",
    );
    return response.structuredContent as Record<string, unknown>;
  };
  // 合成Repositoryには実行するAIの選定がなく、引き渡した試行は起動前に失敗で閉じる。
  // 受付済みの待機を別プロセスから観測するため、試験側で同じ作業領域の実行枠を取消まで保持する。
  const holdDispatch = () => {
    const dispatchTarget = createLocalWorkObservationScope(root)()?.targets[0];
    assert.ok(dispatchTarget);
    const dispatchName = `execution-model.dispatch.${createHash("sha256").update("direct").digest("hex")}.lock`;
    const held = acquireLock({
      directory: path.join(area, "lock"),
      name: dispatchName,
      identity: `${dispatchTarget.binding}:${dispatchName}`,
    });
    assert.equal(held.status, "acquired");
    return held.lock;
  };
  let heldDispatch: ReturnType<typeof holdDispatch> | undefined;
  const { taskId, attemptId } = await withClient(async (client) => {
    const task = await call(client, "crdd.create_task", {
      title: "stdioのTask",
      objectiveId: null,
      definition: {
        instruction: "合成試験",
        acceptanceCriteria: ["受付が保存される"],
        allowedPaths: ["result.txt"],
        readPaths: [],
      },
    });
    assert.equal(typeof task.id, "string");
    const taskId = task.id;
    assert.deepEqual(
      await call(client, "crdd.get_workspace", { workspaceId: "direct" }),
      {
        workspaceId: "direct",
        name: "Direct",
      },
    );
    assert.deepEqual(
      await call(client, "crdd.update_workspace", {
        workspaceId: "direct",
        name: "stdioの作業領域",
      }),
      {
        status: "renamed",
        workspace: { workspaceId: "direct", name: "stdioの作業領域" },
      },
    );
    heldDispatch = holdDispatch();
    const queued = await call(client, "crdd.start_work_attempt", {
      taskId,
      workspaceId: "direct",
    });
    assert.equal(queued.status, "queued");
    assert.equal(queued.taskId, taskId);
    assert.ok(typeof queued.attemptId === "string");
    assert.equal(Object.hasOwn(queued, "requestId"), false);
    assert.equal(Object.hasOwn(queued, "queueId"), false);
    return { taskId, attemptId: queued.attemptId };
  });
  const target = { taskId, attemptId };
  const queue = path.join(area, "workspaces", "direct", "queue.json");
  assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), [target]);
  await withClient(async (client) => {
    assert.deepEqual(
      await call(client, "crdd.get_workspace", { workspaceId: "direct" }),
      {
        workspaceId: "direct",
        name: "stdioの作業領域",
      },
    );
    const unrelated = await client.callTool({
      name: "crdd.cancel_work_attempt",
      arguments: { repositoryId, taskId, attemptId: "different-attempt" },
    });
    assert.equal(unrelated.isError, true);
    assert.deepEqual(unrelated.structuredContent, { status: "missing" });
    assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), [target]);
    const saved = await call(client, "crdd.get_work_attempt", target);
    assert.equal(saved.attemptId, attemptId);
    assert.equal(saved.state, "accepted");
    assert.deepEqual(saved.availableActions, ["cancel"]);
    const repeated = await client.callTool({
      name: "crdd.start_work_attempt",
      arguments: { repositoryId, taskId, workspaceId: "direct" },
    });
    assert.equal(repeated.isError, true);
    assert.deepEqual(repeated.structuredContent, {
      status: "blocked",
      reason: "task_in_use",
    });
    assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), [target]);
    const taskFile = path.join(area, "works", "tasks", `${taskId}.json`);
    const accepted = fs.readFileSync(taskFile);
    const queued = fs.readFileSync(queue);
    const task = JSON.parse(accepted.toString());
    const launch = task.attempts[0];
    try {
      const dispatched = `${JSON.stringify(
        {
          ...task,
          attempts: [
            { ...launch, state: "dispatching", launchGeneration: "synthetic" },
          ],
        },
        null,
        2,
      )}\n`;
      fs.writeFileSync(taskFile, dispatched);
      fs.writeFileSync(queue, "[]\n");
      const blocked = await client.callTool({
        name: "crdd.start_work_attempt",
        arguments: { repositoryId, taskId, workspaceId: "direct" },
      });
      assert.equal(blocked.isError, true);
      assert.deepEqual(blocked.structuredContent, {
        status: "blocked",
        reason: "task_in_use",
      });
      assert.equal(fs.readFileSync(taskFile, "utf8"), dispatched);
      assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);
    } finally {
      fs.writeFileSync(taskFile, accepted);
      fs.writeFileSync(queue, queued);
    }
    const cancelled = await call(client, "crdd.cancel_work_attempt", target);
    assert.equal(cancelled.status, "cancelled");
    assert.equal(heldDispatch?.release(), true);
    const settled = await call(client, "crdd.get_work_attempt", target);
    assert.equal(settled.attemptId, attemptId);
    assert.equal(settled.state, "terminal");
    assert.equal(settled.outcome, "cancelled");
    assert.deepEqual(settled.availableActions, []);
  });
  const owner = JSON.parse(
    fs.readFileSync(
      path.join(area, "works", "tasks", `${taskId}.json`),
      "utf8",
    ),
  );
  assert.equal(owner.attempts.length, 1);
  assert.equal(owner.attempts[0]?.id, attemptId);
  assert.equal(owner.attempts[0]?.outcome, "cancelled");
  assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);

  const { objectiveId, objectiveTaskId, objectiveAttempt } = await withClient(
    async (client) => {
      const objective = await call(client, "crdd.create_objective", {
        title: "stdioのObjective",
        definition: {
          purpose: "合成試験",
          acceptanceCriteria: ["最初の試行が保存される"],
        },
      });
      assert.equal(typeof objective.id, "string");
      const objectiveId = objective.id;
      const task = await call(client, "crdd.create_task", {
        title: "stdioの所属Task",
        objectiveId,
        definition: {
          instruction: "登録済みTaskを処理する",
          acceptanceCriteria: ["同じ試行を取得できる"],
          allowedPaths: ["result.txt"],
          readPaths: [],
        },
      });
      assert.equal(typeof task.id, "string");
      const objectiveTaskId = task.id;
      heldDispatch = holdDispatch();
      const queued = await call(client, "crdd.start_objective", {
        objectiveId,
        workspaceId: "direct",
      });
      assert.equal(queued.status, "queued");
      assert.equal(queued.taskId, objectiveTaskId);
      assert.ok(typeof queued.attemptId === "string");
      return {
        objectiveId,
        objectiveTaskId,
        objectiveAttempt: {
          taskId: objectiveTaskId,
          attemptId: queued.attemptId,
        },
      };
    },
  );
  const objectiveFiles = [
    path.join(area, "works", "objectives", `${objectiveId}.json`),
    path.join(area, "works", "tasks", `${objectiveTaskId}.json`),
  ];
  const beforeReplay = objectiveFiles.map((file) => fs.readFileSync(file));
  await withClient(async (client) => {
    assert.deepEqual(
      await call(client, "crdd.get_objective_progress", { objectiveId }),
      {
        objectiveId,
        coordinationState: "waiting",
        availableActions: ["rename"],
        workspaceId: "direct",
        tasks: [
          {
            taskId: objectiveTaskId,
            title: "stdioの所属Task",
            attempt: {
              attemptId: objectiveAttempt.attemptId,
              state: "accepted",
            },
          },
        ],
      },
    );
    assert.deepEqual(
      await call(client, "crdd.start_objective", {
        objectiveId,
        workspaceId: "direct",
      }),
      { status: "queued", ...objectiveAttempt },
    );
  });
  assert.equal(heldDispatch?.release(), true);
  assert.deepEqual(
    objectiveFiles.map((file) => fs.readFileSync(file)),
    beforeReplay,
  );
  assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), [
    objectiveAttempt,
  ]);
  assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
  assert.deepEqual(fs.readdirSync(path.join(area, "recovery")), []);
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

test("stdioはEOFまたは重複IDで現行Toolを取り消し、終了を待つ", {
  timeout: 10_000,
}, async (t) => {
  for (const duplicate of [false, true])
    await t.test(duplicate ? "重複ID" : "EOF", async (scenario) => {
      const input = new PassThrough();
      scenario.after(() => input.destroy());
      const started = stdioBarrier();
      const cancelled = stdioBarrier();
      const release = stdioBarrier();
      const sink = output();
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
      let deliveries = 0;
      let closed = false;
      const running = runMcpStdioFixture(
        async (_raw, signal) => {
          deliveries++;
          await new Promise<void>((resolve) => {
            signal.addEventListener("abort", () => resolve(), { once: true });
            started.resolve();
          });
          cancelled.resolve();
          await release.promise;
          return { jsonrpc: "2.0", id: "same", result: { content: [] } };
        },
        input,
        sink.stream,
      ).finally(() => {
        closed = true;
      });
      send("crdd.list_projects");
      await started.promise;
      if (duplicate) send("crdd.get_work_attempt");
      else input.end();
      try {
        await cancelled.promise;
        assert.equal(closed, false);
        assert.equal(deliveries, 1);
      } finally {
        release.resolve();
        assert.equal(
          (await running).status,
          duplicate ? "blocked" : "completed",
        );
      }
      assert.equal(input.listenerCount("data"), 0);
      assert.equal(sink.stream.listenerCount("error"), 0);
    });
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
  const pending = runMcpStdioFixture(
    createMcpServerFactory({}),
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
    env: { ...process.env, ...testWorkbenchAssetEnvironment },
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
    outputSchema?: { type: string; oneOf: unknown[] };
  }[];
  assert.equal(tools.length, 70);
  assert.equal(new Set(tools.map(({ name }) => name)).size, tools.length);
  assert.equal(
    tools.some(({ name }) => name === "crdd.manage_workspace"),
    false,
  );
  for (const { name, annotations } of tools) {
    assert.equal(typeof annotations?.readOnlyHint, "boolean", name);
  }
  const individualOutput = tools.find(
    ({ name }) => name === "crdd.get_work_attempt",
  )?.outputSchema;
  const latestOutput = tools.find(
    ({ name }) => name === "crdd.get_latest_work_attempt",
  )?.outputSchema;
  assert.equal(individualOutput?.type, "object");
  assert.deepEqual(individualOutput, latestOutput);
  assert.match(JSON.stringify(individualOutput), /"reviewDetails"/u);
  const progressOutput = tools.find(
    ({ name }) => name === "crdd.get_objective_progress",
  )?.outputSchema;
  assert.match(JSON.stringify(progressOutput ?? {}), /"title"/u);
  assert.doesNotMatch(JSON.stringify(progressOutput ?? {}), /"reviewDetails"/u);
  for (const [name, title, readOnly] of [
    ["crdd.list_objectives", "登録済みObjectiveの一覧を取得", true],
    ["crdd.list_tasks", "登録済みTaskの一覧を取得", true],
    ["crdd.list_history", "操作の履歴を取得", true],
    ["crdd.list_decisions", "判断の一覧を取得", true],
    ["crdd.get_decision", "判断を取得", true],
    ["crdd.create_objective", "Objectiveの定義を登録", false],
    ["crdd.update_objective", "Objectiveの定義を部分更新", false],
    ["crdd.delete_objective", "Objectiveの定義を削除", false],
    ["crdd.create_task", "Taskの定義を登録", false],
    ["crdd.update_task", "Taskの定義を部分更新", false],
    ["crdd.delete_task", "Taskの定義を削除", false],
    ["crdd.start_work_attempt", "Taskの実行試行を受け付ける", false],
    ["crdd.start_objective", "Objectiveの調停開始を受け付ける", false],
    ["crdd.pause_objective", "Objectiveの調停を一時停止", false],
    ["crdd.resume_objective", "Objectiveの調停を継続", false],
    ["crdd.end_objective", "Objectiveの調停を終了", false],
    ["crdd.get_objective_progress", "Objectiveの調停と試行の進捗を取得", true],
    ["crdd.get_work_attempt", "実行試行を取得", true],
    ["crdd.list_workspaces", "作業領域の一覧を取得", true],
    ["crdd.get_workspace", "作業領域の表示名を取得", true],
    ["crdd.update_workspace", "作業領域を改名", false],
    ["crdd.create_workspace", "独立作業領域を作成", false],
    ["crdd.delete_workspace", "独立作業領域を削除", false],
    ["crdd.list_workspace_changes", "登録済み作業領域の変更を一覧", true],
    ["crdd.get_workspace_tree", "作業領域のファイルツリーを取得", true],
    ["crdd.get_workspace_file", "作業領域のファイル本文を取得", true],
    ["crdd.list_workspace_ignores", "利用者の除外パターンを一覧", true],
    ["crdd.add_workspace_ignore", "利用者の除外パターンを追加", false],
    ["crdd.remove_workspace_ignore", "利用者の除外パターンを削除", false],
    ["crdd.check_workspace_ignore", "パスの除外理由を取得", true],
    [
      "crdd.list_workspace_submodules",
      "作業領域の子（サブモジュール）を一覧",
      true,
    ],
    [
      "crdd.expand_workspace_submodule",
      "作業領域の子（サブモジュール）を展開",
      false,
    ],
    ["crdd.stage_workspace_files", "作業領域のファイルをステージ", false],
    [
      "crdd.unstage_workspace_files",
      "作業領域のファイルのステージを解除",
      false,
    ],
    ["crdd.get_workspace_diff", "登録済み作業領域のファイル差分を取得", true],
    ["crdd.get_latest_work_attempt", "最新の実行試行を取得", true],
    ["crdd.list_tasks", "登録済みTaskの一覧を取得", true],
    ["crdd.list_objectives", "登録済みObjectiveの一覧を取得", true],
    ["crdd.update_objective", "Objectiveの定義を部分更新", false],
    ["crdd.update_task", "Taskの定義を部分更新", false],
    ["crdd.create_objective", "Objectiveの定義を登録", false],
    ["crdd.create_task", "Taskの定義を登録", false],
    ["crdd.get_objective", "Objectiveの定義を取得", true],
    ["crdd.get_task", "Taskの定義を取得", true],
    [
      "crdd.merge_workspace",
      "作業領域のコミットを別の作業領域へ取り込む",
      false,
    ],
    // 単体のMCPも送信・取得・プル・子の操作を実行する（案内だけにしない）。
    ["crdd.push_workspace", "作業領域のコミットを送信", false],
    ["crdd.fetch_workspace", "作業領域の上流を取得", false],
    ["crdd.pull_workspace", "作業領域へ上流をプル", false],
    [
      "crdd.add_workspace_submodule",
      "作業領域へ子（サブモジュール）を追加",
      false,
    ],
    [
      "crdd.update_workspace_submodule",
      "作業領域の子（サブモジュール）の版を切り替え",
      false,
    ],
    [
      "crdd.delete_workspace_submodule",
      "作業領域の子（サブモジュール）を外す",
      false,
    ],
    [
      "crdd.fetch_workspace_submodule",
      "作業領域の子（サブモジュール）を取得",
      false,
    ],
    ["crdd.cancel_work_attempt", "実行試行の取消を要求", false],
  ] as const) {
    const tool = tools.find((tool) => tool.name === name);
    assert.ok(tool, name);
    assert.equal(tool.title, title);
    assert.equal(tool.annotations.readOnlyHint, readOnly, name);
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
  const source = {
    async createServer() {
      effects += 1;
      assert.fail("不正な搬送をSDK Factoryへ渡してはいけない");
    },
  };
  const trailing = await runMcpStdioFixture(
    source,
    Readable.from(["{}"]),
    output().stream,
  );
  const oversized = await runMcpStdioFixture(
    source,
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
    env: { ...process.env, ...testWorkbenchAssetEnvironment },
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
      env: { ...process.env, ...testWorkbenchAssetEnvironment },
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
  const session = await fetch(`${address}/api/session`);
  assert.equal(session.status, 200);
  assert.equal((await session.json()).mode, "single");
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

/** 最後のフレームをEOFと同時に受けても、その要求の取消結果を返す。 @trace EST-ST-012 */
test("stdioは最後のフレームとEOFを同時に受けても取消結果を搬送する", {
  timeout: 10_000,
}, async () => {
  const input = new PassThrough();
  const sink = output();
  const request = {
    jsonrpc: "2.0",
    id: "final-frame",
    method: "tools/call",
    params: {
      _meta: {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientCapabilities": {},
      },
      name: "fixture.pending",
      arguments: {},
    },
  };
  let delivered = false;
  const running = runMcpStdioFixture(
    async (_request, signal) => {
      delivered = true;
      if (!signal.aborted)
        await new Promise<void>((resolve) =>
          signal.addEventListener("abort", () => resolve(), { once: true }),
        );
      return {
        jsonrpc: "2.0",
        id: request.id,
        result: { content: [], structuredContent: { status: "cancelled" } },
      };
    },
    input,
    sink.stream,
  );
  input.end(`${JSON.stringify(request)}\n`);
  assert.equal((await running).status, "completed");
  assert.equal(delivered, true);
  const response = JSON.parse(sink.read());
  assert.equal(response.id, request.id);
  assert.equal(response.result.structuredContent.status, "cancelled");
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
  const request = {
    jsonrpc: "2.0",
    id: "objective-recovery",
    method: "tools/call",
    params: {
      _meta: {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientCapabilities": {},
      },
      name: "fixture.cleanup_status",
      arguments: {},
    },
  };
  const pending = runMcpStdioFixture(
    async () => ({
      jsonrpc: "2.0",
      id: request.id,
      result: {
        content: [],
        structuredContent: {
          cleanupConfirmed: false,
          manualRecoveryRequired: true,
        },
      },
    }),
    input,
    sink.stream,
  );
  input.write(`${JSON.stringify(request)}\n`);
  const result = await pending;
  assert.equal(result.status, "completed");
  assert.equal(result.transportCleanupConfirmed, true);
  assert.equal(result.semanticResultObserved, true);
  assert.equal(result.semanticCleanupConfirmed, false);
  assert.equal(result.cleanupConfirmed, false);
  assert.equal(result.manualRecoveryRequired, true);
});
