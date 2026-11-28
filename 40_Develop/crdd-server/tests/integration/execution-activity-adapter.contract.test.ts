/**
 * MCP Runtime活動Adapterの開始済みReader終了を検証する。
 * @packageDocumentation
 * @responsibility 開始済みReaderのjoinと、実ObjectiveのWorkspace観測をMCPへ搬送する。
 * @trace EST-IT-014
 * @trace PRL-IT-012
 * @level IT
 * @scope Reader取消・完了、配布入口のSource接続、実Git／保存／Objectiveの結果投影。
 * @boundary MCPの受付から活動Readerまで。共有の本人確認は別の検証境界とする。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { resolveExecutionStorageDirectory } from "../../../coordinator/src/lifecycle/host.ts";
import { inspectCoordinatorObjectiveResult } from "@qual-lab/crdd-coordinator";
import { runTestCoordinatorObjective } from "../../../coordinator/tests/fixtures/task-persistence-fixture.ts";

import { deriveCoordinatorRepositoryBindingId } from "../../../coordinator/src/lifecycle/validation.ts";

import { taskExecutionSelections } from "../../../coordinator/tests/fixtures/ai-selection.ts";
import {
  fixture,
  git,
  readFixtureSnapshot,
} from "../../../coordinator/tests/fixtures/workspace-surface.ts";
import { initializeExecutionStore } from "@qual-lab/crdd-execution-model";
import { withCallerPlan } from "../../../execution-model/tests/fixtures/execution-plan.ts";
import { parseExecutionActivityObservation } from "@qual-lab/crdd-coordinator";
import { getExecutionActivityToolDefinitions } from "../../src/transport/mcp-server.ts";
import { EXECUTION_ACTIVITY_TOOL } from "../../src/transport/operation-catalog.ts";
import { MCP_COORDINATOR_PROTOCOL_VERSION } from "../fixtures/sdk-request.ts";
import { invokeMcpRequest, mcpToolErrorText } from "../fixtures/sdk-request.ts";

/** @trace EST-IT-014 Workbenchは認可済みの別実行を一つの投影に畳まない。 */
test("Workbench活動応答は実行の出所と観測不能を保つ", () => {
  const graphs = [
    {
      repositoryId: "repo-a",
      queueId: "queue-a",
      workspaceId: "workspace-a",
      milestoneId: "milestone-a",
      progress: {
        milestoneState: "executing",
        workProgress: "in_progress",
        nextAction: "wait_for_task",
      },
    },
    {
      repositoryId: "repo-b",
      queueId: "queue-a",
      workspaceId: "workspace-b",
      milestoneId: "milestone-a",
      progress: null,
    },
  ] as const;
  const view = parseExecutionActivityObservation({
    projectId: "project-a",
    state: "unknown",
    reason: "runtime_activity_state_unknown",
    projection: null,
    currentSourceRepositoryId: null,
    sources: [
      { repositoryId: "repo-a", revision: null },
      { repositoryId: "repo-b", revision: null },
    ],
    eventState: "observed",
    eventReason: "runtime_activity_events_observed",
    events: [],
    eventContinuation: null,
    graphs,
  });
  assert.ok(view);
  assert.deepEqual(
    view.graphs?.map((graph) => ({
      ...graph,
      progress: graph.progress && { ...graph.progress },
    })),
    graphs,
  );
  assert.equal(view.projection, null);
  assert.equal(view.eventState, "observed");
});

/**
 * 配布MCPが統合Serverを経由してCoordinatorの公開Rootへ接続することを確認する。
 * @responsibility 呼出し先のOwner迂回を検出する。
 * @trace PRL-IT-012
 * @precondition Repository内の現行Sourceが読取り可能である。
 * @stimulus 配布MCP入口、Serverの活動Tool、共通の活動照会のSourceを読み取る。
 * @observation 統合Serverへの接続、共通の活動照会の呼出し、CoordinatorのModule specifierを照合する。
 * @oracle 統合Rootへの接続を維持する。
 * @cleanup N/A: Sourceの読取りのみ。
 * @boundary 配布MCP入口→Coordinator公開入口のSource配線。
 */
test("配布MCPの活動照会は統合Server経由で業務Ownerへ接続する", () => {
  const launcher = fs.readFileSync(
    new URL("../../../../template/tools/crdd-server.ts", import.meta.url),
    "utf8",
  );
  assert.match(launcher, /crdd-server\/bin\/crdd-server\.ts/u);
  const command = fs.readFileSync(
    new URL("../../src/cli/command.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    command,
    /createMcpServerFactory\(\s*createLocalMcpDependencies\(repositoryRoot, objectiveRuns\)/u,
  );
  assert.match(
    command,
    /executionActivity:\s*\{\s*repository:\s*\{\s*scope: "local", repositoryRoot/u,
  );
  const server = fs.readFileSync(
    new URL("../../src/transport/mcp-server.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    server,
    /executionActivity:\s*\{\s*repository:\s*\{\s*scope: "shared", credentials: \{ root, hosted \}/u,
  );
  assert.match(
    server,
    /if \("repository" in dependencies\) \{\s*ownedObservation = await readRepositoryExecutionActivity\(/u,
  );
  const activity = fs.readFileSync(
    new URL("../../src/service/execution-activity.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    activity,
    /export async function readRepositoryExecutionActivity[\s\S]*?await readAuthorizedExecutionActivity\(/u,
  );
  assert.match(
    activity,
    /export async function readAuthorizedExecutionActivity[\s\S]*?const \{ queryActivity \} = await import\(\s*"@qual-lab\/crdd-coordinator"/u,
  );
});

/**
 * 実行状況Toolの現行名だけを公開・受付することを検証する。
 * @responsibility 通信名の変更と旧名でのReader非実行を確認する。
 * @trace EST-IT-014
 * @precondition 認可済み読取り依存と有効なMCP metadataを用意する。
 * @stimulus 一覧と新旧Tool名を確認し、読取り中に元のProject IDを書き換える。
 * @observation 公開名、旧名拒否、Reader呼出し数と新名の結果を観測する。
 * @oracle 旧名は-32601でReader零回、新名の結果は受付時のProject IDと照合する。
 * @cleanup N/A: 永続状態・外部資源を生成しない。
 * @boundary MCP公開名とCoordinator Readerの境界。
 */
test("実行状況MCPはRepositoryを入力に取り、Readerの出所を照合する", async () => {
  assert.equal(EXECUTION_ACTIVITY_TOOL, "crdd.get_execution_activity");
  assert.deepEqual(
    getExecutionActivityToolDefinitions().map((tool) => tool.name),
    ["crdd.get_execution_activity"],
  );
  let reads = 0;
  const limits: number[] = [];
  const dependencies = {
    projectContext: {
      readPortfolio: async () => ({
        projects: [],
        retainedAsSourceOfTruth: false as const,
      }),
    },
    executionActivity: {
      read: async ({ limit }: { limit: number }) => {
        reads += 1;
        limits.push(limit);
        return null;
      },
    },
  };
  /**
   * Tool名だけが異なる同一条件の要求を構築する。
   * @responsibility 改名以外の入力条件を固定する。
   * @trace EST-IT-014
   * @precondition Tool名を指定する。
   * @stimulus 固定metadataとrepositoryIdを付与する。
   * @observation 返された要求をRoutingへ渡す。
   * @oracle Tool名以外の要求内容は同一である。
   * @cleanup N/A: 値だけを構築する。
   * @boundary 試験入力の構築境界。
   */
  const request = (name: string) => ({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: {
      name,
      arguments: { repositoryId: "fixture-repository" },
      _meta: {
        "io.modelcontextprotocol/protocolVersion":
          MCP_COORDINATOR_PROTOCOL_VERSION,
        "io.modelcontextprotocol/clientCapabilities": {},
      },
    },
  });
  const signal = new AbortController().signal;
  for (const oldName of [
    "crdd.get_runtime_activity",
    "crdd.get_execution_status",
  ]) {
    const old = await invokeMcpRequest(request(oldName), dependencies, signal);
    assert.ok("error" in old);
    assert.equal(old.error.code, -32602);
    assert.equal(reads, 0);
  }
  const current = await invokeMcpRequest(
    request("crdd.get_execution_activity"),
    dependencies,
    signal,
  );
  assert.ok("result" in current);
  assert.equal(reads, 1);
  assert.deepEqual(limits, [20]);

  for (const returnedRepositoryId of [
    "fixture-repository",
    "other-repository",
  ]) {
    const input = request(EXECUTION_ACTIVITY_TOOL);
    let requested: string | undefined;
    const result = await invokeMcpRequest(
      input,
      {
        executionActivity: {
          read: async ({ repositoryId }) => {
            requested = repositoryId;
            input.params.arguments.repositoryId = "other-repository";
            return {
              projectId: "PRJ-MCP",
              state: "absent",
              reason: "runtime_activity_state_absent",
              projection: null,
              eventState: "observed",
              eventReason: "runtime_activity_events_observed",
              events: [],
              eventContinuation: null,
              sources: [{ repositoryId: returnedRepositoryId, revision: null }],
              currentSourceRepositoryId: null,
            };
          },
        },
      },
      signal,
    );
    assert.equal(requested, "fixture-repository");
    if (returnedRepositoryId === "fixture-repository") {
      assert.ok("result" in result);
      assert.deepEqual(
        (result.result as { structuredContent: { projectId: string } })
          .structuredContent.projectId,
        "PRJ-MCP",
      );
    } else {
      assert.equal(mcpToolErrorText(result), "Tool execution failed");
    }
  }
  const malformed = await invokeMcpRequest(
    request(EXECUTION_ACTIVITY_TOOL),
    {
      executionActivity: {
        read: async () => ({ privateDiagnostic: "fixture-internal-detail" }),
      },
    },
    signal,
  );
  assert.equal(mcpToolErrorText(malformed), "Tool execution failed");
  assert.doesNotMatch(JSON.stringify(malformed), /fixture-internal-detail/u);
});

/**
 * Runtime活動の読取り中取消をjoin後に返すことを検証する。
 *
 * @responsibility 取消応答と読取り完了を混同しないProtocol境界を確認する。
 * @trace EST-IT-014
 * @precondition 解放まで保留するReaderとAbortControllerを用意する。
 * @stimulus Tool開始後に取消し、その後Readerを解放する。
 * @observation 応答保留、Reader完了と取消結果を確認する。
 * @oracle Reader完了前に結果を返さず、完了後-32800を返す。
 * @cleanup 保留gateをfinallyで解放し、開始済みPromiseをjoinする。
 * @boundary MCP Adapterと非取消Readerの境界。
 */
test("Runtime活動MCPは開始済みReaderをjoinしてから取消を返す", async () => {
  const controller = new AbortController();
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let readStarted = false;
  let markStarted: () => void = () => {};
  const started = new Promise<void>((resolve) => {
    markStarted = resolve;
  });
  let readCompleted = false;
  let responseSettled = false;
  const request = {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: {
      name: EXECUTION_ACTIVITY_TOOL,
      arguments: {},
      _meta: {
        "io.modelcontextprotocol/protocolVersion":
          MCP_COORDINATOR_PROTOCOL_VERSION,
        "io.modelcontextprotocol/clientCapabilities": {},
      },
    },
  };
  const alreadyCancelled = new AbortController();
  alreadyCancelled.abort();
  let cancelledReadCount = 0;
  const refused = await invokeMcpRequest(
    request,
    {
      projectContext: {
        readPortfolio: async () => ({
          projects: [],
          retainedAsSourceOfTruth: false,
        }),
      },
      executionActivity: {
        read: async () => {
          cancelledReadCount += 1;
          return null;
        },
      },
    },
    alreadyCancelled.signal,
  );
  assert.ok("error" in refused);
  assert.equal(refused.error.code, -32800);
  assert.equal(cancelledReadCount, 0);
  const pending = invokeMcpRequest(
    request,
    {
      projectContext: {
        readPortfolio: async () => ({
          projects: [],
          retainedAsSourceOfTruth: false,
        }),
      },
      executionActivity: {
        read: async () => {
          readStarted = true;
          markStarted();
          await gate;
          readCompleted = true;
          return null;
        },
      },
    },
    controller.signal,
  );
  void pending.then(() => {
    responseSettled = true;
  });
  try {
    await started;
    assert.equal(readStarted, true);
    controller.abort();
    await Promise.resolve();
    assert.equal(responseSettled, false);
    assert.equal(readCompleted, false);
    release();
    const reply = await pending;
    assert.equal(readCompleted, true);
    assert.equal(mcpToolErrorText(reply), "Request cancelled");
  } finally {
    release();
    await pending;
  }
});

/**
 * 実受付・Dispatcherの変更観測をObjectiveとMCPへ引き渡す。
 * @responsibility 中間Envelopeが観測を落とす回帰を検出する。
 * @trace PRL-IT-012
 * @precondition 自己生成Gitと実Writer、Providerのみ有限代役。
 * @stimulus 新規受付からDirectの二Taskを実行する。
 * @observation Task／Attempt／Operation、変更Path、現在Queue、MCP投影。
 * @oracle 変更観測二件を保持し、Git採用・旧Bundle生成は行わない。
 * @cleanup fixtureのafterがRootを回収し不存在を確認する。
 * @boundary 実Git・受付・Writer・Dispatcher・公開結果。
 */
test("実Objective受付はWorkspace観測をMCPまで欠落なく渡す", async (t) => {
  const owner = fixture(t);
  const root = path.join(owner.root, "objective");
  fs.mkdirSync(root);
  git(root, ["init", "--initial-branch=main", "--template="]);
  fs.mkdirSync(path.join(root, ".git", "info"));
  fs.writeFileSync(path.join(root, ".git", "info", "exclude"), "");
  git(root, ["config", "user.name", "Workspace Test"]);
  git(root, ["config", "user.email", "test@example.invalid"]);
  fs.writeFileSync(path.join(root, ".gitignore"), ".crdd/\n");
  fs.writeFileSync(path.join(root, "source.txt"), "base\n");
  git(root, ["add", "."]);
  git(root, ["commit", "-m", "base"]);
  const base = git(root, ["rev-parse", "HEAD"]);
  const binding = deriveCoordinatorRepositoryBindingId(root);
  const initialized = initializeExecutionStore(
    resolveExecutionStorageDirectory(root),
    binding,
  );
  assert.equal(initialized.status, "completed", JSON.stringify(initialized));
  if (initialized.status !== "completed")
    throw new Error("fixture_init_failed");
  const f = {
    root,
    binding,
    base,
    snapshot: () => {
      const read = readFixtureSnapshot(root, binding);
      if (read.status !== "completed" || !read.value)
        throw new Error("fixture_read_failed");
      return read.value;
    },
  };
  f.snapshot();
  const state = owner.snapshot().projects[0];
  assert.ok(state);
  let calls = 0;
  const result = await runTestCoordinatorObjective(
    {
      authenticatedPrincipalId: "principal-a",
      resolveTaskSelections: () => ({
        status: "resolved" as const,
        value: taskExecutionSelections(),
        reason: null,
      }),
      verifyProjectBinding: () => ({
        status: "verified",
        repositoryBindingId: f.binding,
        repositoryRevision: f.base,
        workingDirectory: f.root,
        repositoryRoot: f.root,
      }),
      resolveTaskRecoveryCorrelations: () => null,
      recoverTaskRecovery: () => {
        throw new Error("unexpected_recovery");
      },
      observeRecoveryTransition: () => {},
      createTaskExecutions: () =>
        state.tasks.map((entry) => ({
          taskId: entry.definition.id,
          taskRequest: { synthetic: true },
          repositoryRoot: f.root,
        })),
      observeLeaseOwner: () => ({ status: "unknown" }),
      execution: {
        runSingleTaskAttempt: async (input) => {
          calls++;
          assert.equal(input.workspaceTarget?.executionTree, f.root);
          assert.equal(await input.observeStarted?.(), undefined);
          fs.writeFileSync(
            path.join(f.root, "source.txt"),
            `observed-${calls}\n`,
          );
          return {
            contract: "crdd-coordinator/single-task-adapter",
            attemptId: input.attemptId,
            operationId: input.operationId,
            authorityBindingId: input.authorityBindingId,
            repositoryRevision: input.repositoryRevision,
            status: "completed",
            reason: "synthetic_complete",
            effectState: "settled",
            cleanupConfirmed: true,
            manualRecoveryRequired: false,
            processRestartRequired: false,
            candidateId: null,
            recoveryIds: [],
            workspaceResult: {
              workspaceId: null,
              changedPaths: ["source.txt"],
              canonicalRepositoryChanged: true,
              changeAttribution: "unattributed",
              workspaceDeletionIssued: false,
            },
          };
        },
      },
    },
    withCallerPlan(
      {
        operation: "start" as const,
        requestId: "request-observation",
        projectId: "project-a",
        milestoneId: "milestone-a",
        repositoryRevision: f.base,
        objective: "synthetic direct edit",
        acceptanceCriteria: ["done"],
        allowedPaths: ["source.txt"],
        readPaths: ["source.txt"],
        maximumConcurrency: 1,
        maximumReplans: 0,
        originLane: "interactive",
        adoptResult: false,
      },
      {
        milestoneAcceptanceCriteria: state.milestone.acceptanceCriteria,
        objectives: state.objectives.map((entry) => entry.definition),
        tasks: state.tasks.map((entry) => entry.definition),
      },
    ),
    new AbortController().signal,
  );
  assert.equal(result.status, "completed", JSON.stringify(result));
  assert.equal(calls, 2);
  assert.equal(result.workspaceResults?.length, 2);
  const projected = inspectCoordinatorObjectiveResult(result);
  assert.ok(projected, JSON.stringify(result));
  assert.equal(projected.status, "blocked");
  assert.equal(projected.reason, result.reason);
  assert.equal(projected.cleanupConfirmed, true);
  assert.deepEqual(projected.workspaceResults, result.workspaceResults);
  assert.equal(git(f.root, ["rev-parse", "HEAD"]), f.base);
  assert.equal(f.snapshot().queueEntries[0]?.state, "integration_pending");

  // 配布時と同じReader構成で、Repository IDをページ条件に混ぜずに実保存を読む。
  const config = path.join(root, ".crdd", "config");
  fs.mkdirSync(config, { recursive: true });
  fs.writeFileSync(
    path.join(config, "repository-manifest.json"),
    JSON.stringify({
      schema: "crdd/repository-manifest/v2",
      projectId: "project-a",
      repositoryId: "repository-a",
      displayName: "合成",
      repositoryRole: "development",
      capabilities: ["domain-model", "mcp-server"],
      contextSurfaces: ["crdd-context"],
      externalSendPolicy: "config/external-send-policy.json",
    }),
  );
  for (const repositoryId of [undefined, "repository-a", "repository-other"]) {
    const response = await invokeMcpRequest(
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: EXECUTION_ACTIVITY_TOOL,
          arguments: {
            limit: 5,
            ...(repositoryId === undefined ? {} : { repositoryId }),
          },
          _meta: {
            "io.modelcontextprotocol/protocolVersion":
              MCP_COORDINATOR_PROTOCOL_VERSION,
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
      },
      {
        executionActivity: {
          repository: { scope: "local", repositoryRoot: root },
        },
      },
      new AbortController().signal,
    );
    assert.ok("result" in response, JSON.stringify(response));
    const payload = response.result;
    assert.ok(payload && typeof payload === "object");
    assert.ok("isError" in payload && "structuredContent" in payload);
    if (repositoryId !== "repository-other") {
      assert.notEqual(payload.isError, true);
      const activity = parseExecutionActivityObservation(
        payload.structuredContent,
      );
      assert.deepEqual(
        activity?.sources.map((source) => source.repositoryId),
        ["repository-a"],
      );
      assert.equal(activity?.projectId, "project-a");
    } else {
      assert.equal(payload.isError, true);
      assert.deepEqual(payload.structuredContent, {
        status: "unavailable",
        reason: "execution_activity_unavailable",
      });
    }
  }
});
