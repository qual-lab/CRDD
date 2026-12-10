/**
 * MCP Runtime活動Adapterの開始済みReader終了を検証する。
 * @packageDocumentation
 * @responsibility 開始済みReaderのjoinと、許可されたRepositoryから観測をMCPへ搬送する。
 * @trace EST-IT-014
 * @trace PRL-IT-012
 * @level IT
 * @scope Reader取消・完了、配布入口の接続、出所と観測不能の投影。
 * @boundary MCPの受付から活動Readerまで。共有の本人確認は別の検証境界とする。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { parseExecutionActivityObservation } from "@qual-lab/crdd-coordinator";
import { activityReadOperation } from "../../src/transport/catalog.ts";
import {
  invokeMcpRequest,
  isMcpInvalidArguments,
  MCP_COORDINATOR_PROTOCOL_VERSION,
  mcpToolErrorText,
} from "../fixtures/sdk-request.ts";

/** @trace EST-IT-014 活動応答は認可済みの履歴の出所を保持する。 */
test("Workbench活動応答は実行の出所と観測不能を保つ", () => {
  const view = parseExecutionActivityObservation({
    projectId: "project-a",
    sources: [{ repositoryId: "repo-a" }, { repositoryId: "repo-b" }],
    eventState: "observed",
    eventReason: "runtime_activity_events_observed",
    events: [],
    eventContinuation: null,
  });
  assert.ok(view);
  assert.deepEqual(view.sources, [
    { repositoryId: "repo-a" },
    { repositoryId: "repo-b" },
  ]);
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
    /createMcpServerFactory\(\s*await createLocalMcpDependencies\(\s*repositoryRoot,\s*workAttemptRuns,?\s*\)/u,
  );
  assert.match(
    command,
    /startWorkbench\(local, workAttemptRuns,\s*\{\s*bindListener:/u,
  );
  assert.match(
    command,
    /executionActivity:\s*\{\s*repository:\s*\{\s*scope: "local", repositoryRoot/u,
  );
  const server = fs.readFileSync(
    new URL("../../src/transport/mcp.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    server,
    /executionActivity:\s*\{\s*repository:\s*\{\s*scope: "shared", credentials: \{ root, hosted \}/u,
  );
  assert.match(
    server,
    /if \("repository" in dependencies\) \{\s*ownedObservation = await readExecutionActivity\(/u,
  );
  const activity = fs.readFileSync(
    new URL("../../src/service/activity.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    activity,
    /export async function readExecutionActivity[\s\S]*?await readActivityForTargets\(/u,
  );
  assert.match(
    activity,
    /async function readActivityForTargets[\s\S]*?const \{ queryActivity \} = await import\(\s*"@qual-lab\/crdd-coordinator"/u,
  );
});

/**
 * 実行状況Toolのページ入力と認可済み出所を検証する。
 * @responsibility 範囲外の要求によるReader実行と、別の出所からの応答を拒否する。
 * @trace EST-IT-014
 * @precondition 認可済み読取り依存と有効なMCP metadataを用意する。
 * @stimulus limitの境界を呼び出し、読取り中に元のRepository IDを書き換える。
 * @observation 指定と既定の件数、Reader呼出し数、応答の出所を観測する。
 * @oracle 範囲外ではReader零回、正しい範囲では受付時のRepository IDと結果の出所を照合する。
 * @cleanup N/A: 永続状態・外部資源を生成しない。
 * @boundary MCP公開名とCoordinator Readerの境界。
 */
test("実行状況MCPはRepositoryを入力に取り、Readerの出所を照合する", async () => {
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
   * 同じ対象に対してページの件数指定だけを変える。
   * @responsibility 受付条件を揃えてページ指定を比較する。
   * @trace EST-IT-014
   * @precondition ページの件数指定は省略できる。
   * @stimulus 固定metadataとrepositoryIdを付与する。
   * @observation 返された要求をRoutingへ渡す。
   * @oracle 件数以外の要求内容は同一である。
   * @cleanup N/A: 値だけを構築する。
   * @boundary 試験入力の構築境界。
   */
  const request = (limit?: number) => ({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: {
      name: "crdd.get_execution_activity",
      arguments: {
        repositoryId: "fixture-repository",
        ...(limit === undefined ? {} : { limit }),
      },
      _meta: {
        "io.modelcontextprotocol/protocolVersion":
          MCP_COORDINATOR_PROTOCOL_VERSION,
        "io.modelcontextprotocol/clientCapabilities": {},
      },
    },
  });
  const signal = new AbortController().signal;
  for (const badLimit of [0, 51]) {
    const rejected = await invokeMcpRequest(
      request(badLimit),
      dependencies,
      signal,
    );
    assert.ok(isMcpInvalidArguments(rejected, activityReadOperation.tool));
    assert.equal(reads, 0);
  }
  const current = await invokeMcpRequest(request(), dependencies, signal);
  assert.ok("result" in current);
  const lastPage = await invokeMcpRequest(request(50), dependencies, signal);
  assert.ok("result" in lastPage);
  assert.equal(reads, 2);
  assert.deepEqual(limits, [20, 50]);

  for (const returnedRepositoryId of [
    "fixture-repository",
    "other-repository",
  ]) {
    const input = request();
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
              eventState: "observed",
              eventReason: "runtime_activity_events_observed",
              events: [],
              eventContinuation: null,
              sources: [{ repositoryId: returnedRepositoryId }],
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
    request(),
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
      name: activityReadOperation.tool,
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
