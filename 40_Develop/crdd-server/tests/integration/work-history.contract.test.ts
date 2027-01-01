/**
 * 操作の履歴を、確定した定義操作からRESTとMCPの同じ照会へ接続する。
 * @packageDocumentation
 * @responsibility 定義・作業領域・Gitの確定操作の記録と結果の分類、新しい順・続き位置、記録の名義、読取り認可と開示範囲を両入口で確認する。
 * @trace ARCH-000008
 * @trace ARCH-000012
 * @trace PRL-IT-017
 * @level IT
 * @scope 単体のWorkbench HTTPとMCPの照会、実行モデルの実保存。
 * @boundary 実AI・Docker・外部通信は対象外。
 */
import { fixtureGitEnv } from "../support/fixture-git.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import type { CallToolResult } from "@modelcontextprotocol/server";
import { startWorkbench } from "../../src/app.ts";
import {
  classifyWorkHistoryOutcome,
  waitForWorkHistory,
} from "../../src/service/history.ts";
import {
  invokeMcpRequest,
  MCP_COORDINATOR_PROTOCOL_VERSION,
} from "../fixtures/sdk-request.ts";
import { contentFixture } from "../support/access-state.ts";
import { testWorkbenchAssets } from "../support/workbench-assets.ts";

type HistoryEntry = Readonly<{
  entryId: string;
  occurredAt: string;
  principalId: string;
  operation: string;
  outcome: string;
  target: Readonly<Record<string, string>>;
}>;

/** 確定した定義操作だけを新しい順に記録し、同じ内容をRESTとMCPから返す。 @trace ARCH-000012 */
test("確定した定義操作の履歴をRESTとMCPで新しい順に返し、本文・パスを含めない", async (t) => {
  const { target } = contentFixture(t);
  const root = target.directory;
  for (const args of [
    ["init", "--quiet", "--template="],
    ["config", "--local", "user.email", "test@example.invalid"],
  ])
    execFileSync("git", ["-C", root, ...args], {
      env: fixtureGitEnv(root, args),
      windowsHide: true,
      stdio: "pipe",
    });
  const exclude = path.join(root, ".git", "info", "exclude");
  fs.mkdirSync(path.dirname(exclude), { recursive: true });
  fs.writeFileSync(exclude, "# fixture only\n");
  const server = await startWorkbench({
    workbenchAssets: testWorkbenchAssets,
    workingDirectory: root,
    port: 0,
  });
  try {
    const origin = server.baseUrl;
    const session = await fetch(`${origin}/api/session`);
    assert.equal(session.status, 200);
    const { actionToken } = await session.json();
    const repositoryId = target.manifest.repositoryId;
    const endpoint = `${origin}/api/repositories/${repositoryId}`;
    const write = async (method: string, resource: string, input?: unknown) => {
      const response = await fetch(`${endpoint}/${resource}`, {
        method,
        headers: {
          origin,
          "content-type": "application/json",
          "x-crdd-action-token": actionToken,
        },
        ...(input !== undefined && { body: JSON.stringify(input) }),
      });
      return { status: response.status, body: await response.json() };
    };
    const instruction = "履歴へ残さない指示本文";
    const created = await write("POST", "tasks", {
      title: "履歴の対象Task",
      objectiveId: null,
      definition: {
        instruction,
        acceptanceCriteria: ["確認済み"],
        allowedPaths: ["source.txt"],
        readPaths: [],
      },
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const taskId = created.body.id as string;
    // 入力不正は操作に到達していないため記録しない。
    const rejected = await write("POST", "tasks", { title: "" });
    assert.equal(rejected.status, 400);
    const renamed = await write("PATCH", `tasks/${taskId}`, {
      title: "改名したTask",
    });
    assert.equal(renamed.status, 200, JSON.stringify(renamed.body));
    const deleted = await write("DELETE", `tasks/${taskId}`);
    assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
    const mcpTool = async (name: string, args: Record<string, unknown>) => {
      const response = await invokeMcpRequest(
        {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name,
            arguments: { repositoryId, ...args },
            _meta: {
              "io.modelcontextprotocol/protocolVersion":
                MCP_COORDINATOR_PROTOCOL_VERSION,
              "io.modelcontextprotocol/clientCapabilities": {},
            },
          },
        },
        { workAttempts: { repository: { kind: "local", directory: root } } },
      );
      return response.result as CallToolResult;
    };
    // MCPから確定した操作も、RESTと同じ履歴へ同じ名義で記録する。
    const viaMcp = await mcpTool("crdd.create_task", {
      title: "MCPの対象Task",
      objectiveId: null,
      definition: {
        instruction,
        acceptanceCriteria: ["確認済み"],
        allowedPaths: ["source.txt"],
        readPaths: [],
      },
    });
    assert.notEqual(viaMcp.isError, true, JSON.stringify(viaMcp));
    const mcpTaskId = (viaMcp.structuredContent as { id: string }).id;
    // 作業領域の登録・改名・破棄と、Directのステージ・解除を記録する。
    fs.writeFileSync(path.join(root, "source.txt"), "base\n");
    for (const args of [
      ["add", "source.txt"],
      ["commit", "--quiet", "-m", "history fixture base"],
    ])
      execFileSync("git", ["-C", root, ...args], {
        env: fixtureGitEnv(root, args),
        windowsHide: true,
        stdio: "pipe",
      });
    const git = (...args: string[]) =>
      execFileSync("git", ["-C", root, ...args], {
        env: fixtureGitEnv(root, args),
        encoding: "utf8",
        windowsHide: true,
      }).trim();
    const workspaceId = "12345678-0000-4000-8000-0000000000a1";
    const registered = await write("POST", "workspaces", {
      workspaceId,
      name: "履歴の作業領域",
      baseBranch: git("symbolic-ref", "--short", "HEAD"),
      baseCommit: git("rev-parse", "HEAD"),
      // 合成の設定ファイルは未コミットのため、作業領域へ含めないことを了承して登録する。
      acceptUncommittedChangesExcluded: true,
    });
    assert.equal(registered.status, 201, JSON.stringify(registered.body));
    const renamedWorkspace = await write("PATCH", `workspaces/${workspaceId}`, {
      name: "改名した作業領域",
    });
    assert.equal(renamedWorkspace.status, 200);
    const discarded = await write("DELETE", `workspaces/${workspaceId}`);
    assert.equal(discarded.status, 200, JSON.stringify(discarded.body));
    fs.writeFileSync(path.join(root, "source.txt"), "changed\n");
    const staged = await write("POST", "workspaces/direct/staging", {
      path: "source.txt",
    });
    assert.equal(staged.status, 200, JSON.stringify(staged.body));
    const unstaged = await fetch(
      `${endpoint}/workspaces/direct/staging?path=source.txt`,
      {
        method: "DELETE",
        headers: { origin, "x-crdd-action-token": actionToken },
      },
    );
    assert.equal(unstaged.status, 200);
    await unstaged.text();
    await waitForWorkHistory();

    const rest = async (query: string) => {
      const response = await fetch(`${endpoint}/history${query}`);
      const text = await response.text();
      return { status: response.status, text, body: JSON.parse(text) };
    };
    const first = await rest("");
    assert.equal(first.status, 200, first.text);
    const entries = first.body.entries as HistoryEntry[];
    assert.deepEqual(
      entries.map(({ operation, outcome, target }) => ({
        operation,
        outcome,
        target,
      })),
      [
        {
          operation: "git.unstage",
          outcome: "completed",
          target: { repositoryId, workspaceId: "direct" },
        },
        {
          operation: "git.stage",
          outcome: "completed",
          target: { repositoryId, workspaceId: "direct" },
        },
        {
          operation: "workspace.delete",
          outcome: "completed",
          target: { repositoryId, workspaceId },
        },
        {
          operation: "workspace.rename",
          outcome: "completed",
          target: { repositoryId, workspaceId },
        },
        {
          operation: "workspace.create",
          outcome: "completed",
          target: { repositoryId, workspaceId },
        },
        {
          operation: "task.create",
          outcome: "completed",
          target: { repositoryId, taskId: mcpTaskId },
        },
        {
          operation: "task.delete",
          outcome: "completed",
          target: { repositoryId, taskId },
        },
        {
          operation: "task.rename",
          outcome: "completed",
          target: { repositoryId, taskId },
        },
        {
          operation: "task.create",
          outcome: "completed",
          target: { repositoryId, taskId },
        },
      ],
    );
    assert.equal(first.body.continuation, null);
    // 単体の操作は、ローカルのGitメールから作った名義で記録する。
    for (const entry of entries) {
      assert.equal(entry.principalId, "local.email.test@example.invalid");
      assert.equal(Number.isNaN(Date.parse(entry.occurredAt)), false);
    }
    // 本文・表示名・パスは記録も公開もしない。
    for (const forbidden of [
      instruction,
      "改名したTask",
      "改名した作業領域",
      "source.txt",
      root,
    ])
      assert.equal(first.text.includes(forbidden), false, forbidden);

    // 続きの位置で、重複・欠落なく次の頁へ進む。
    const page = await rest("?limit=5");
    assert.equal(page.status, 200);
    assert.equal(page.body.entries.length, 5);
    assert.equal(typeof page.body.continuation, "string");
    const next = await rest(
      `?limit=5&cursor=${encodeURIComponent(page.body.continuation)}`,
    );
    assert.equal(next.status, 200);
    assert.deepEqual(
      [...page.body.entries, ...next.body.entries].map(
        ({ entryId }: HistoryEntry) => entryId,
      ),
      entries.map(({ entryId }) => entryId),
    );
    assert.equal(next.body.continuation, null);
    assert.equal((await rest("?cursor=invalid")).status, 400);
    assert.equal((await rest("?limit=51")).status, 400);

    const result = await mcpTool("crdd.list_history", { limit: 50 });
    assert.ok(result);
    assert.notEqual(result.isError, true);
    assert.deepEqual(result.structuredContent, first.body);

    // 対象外のリポジトリは、Task一覧と同じ拒否で存在も履歴も返さない。
    const other = `${origin}/api/repositories/repository.other`;
    const tasks = await fetch(`${other}/tasks`);
    await tasks.text();
    const hidden = await fetch(`${other}/history`);
    const hiddenText = await hidden.text();
    assert.notEqual(tasks.status, 200);
    assert.equal(hidden.status, tasks.status, hiddenText);
    assert.equal(hiddenText.includes(taskId), false);
  } finally {
    await server.close();
  }
});

/**
 * 公開結果を操作の履歴の分類へ写す規則を確認する。
 * 結果不明は未確認、マージの競合は拒否と区別した競合、処置前の拒否・不在は記録しない。
 * @trace ARCH-000012
 */
test("操作の結果を、完了・未確認・競合・拒否・記録しないへ分類する", () => {
  const succeeded = ["completed", "merged"];
  for (const [result, wanted] of [
    [{ status: "completed" }, "completed"],
    [{ status: "merged" }, "completed"],
    [
      { status: "unconfirmed", reason: "commit_merge_outcome_unknown" },
      "unconfirmed",
    ],
    [{ status: "unknown" }, "unconfirmed"],
    [{ status: "blocked", reason: "commit_merge_conflict" }, "conflicted"],
    [{ status: "blocked", reason: "workspace_busy" }, "rejected"],
    [{ status: "blocked", reason: "decision_basis_unavailable" }, "rejected"],
    [
      { status: "blocked", reason: "decision_content_not_permitted" },
      "rejected",
    ],
    [{ status: "blocked", reason: "storage_unavailable" }, "rejected"],
    [{ status: "blocked", reason: "not_authorized" }, null],
    [{ status: "blocked", reason: "invalid_input" }, null],
    [{ status: "blocked", reason: "attempt_dispatch_unavailable" }, null],
    [{ status: "blocked", reason: "repository_action_not_authorized" }, null],
    [{ status: "blocked", reason: "retrieval_not_authorized" }, null],
    [{ status: "missing" }, null],
    [{ status: "created" }, null],
  ] as const)
    assert.equal(
      classifyWorkHistoryOutcome(result, succeeded),
      wanted,
      JSON.stringify(result),
    );
});
