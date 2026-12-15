/**
 * AI履歴ReaderのCoordinator公開入口への接続を検証する。
 * @packageDocumentation
 * @responsibility AI履歴ReaderがCoordinatorの公開Rootの履歴照会を呼び、その結果だけを返すことを確認する。
 * @trace PRL-IT-012
 * @level IT
 * @scope 本番のAI履歴Readerが呼び出す公開入口と、その結果の搬送。
 * @boundary AI履歴Reader→Coordinator公開入口。公開入口は実物を呼び、呼出しだけを記録する。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { getRepository } from "@qual-lab/crdd-version-control";
import { storeFixtureAttempt } from "../support/execution-history.ts";
import { createLocalWorkbenchFixture } from "../support/workbench-repository.ts";

/**
 * AI履歴ReaderがCoordinatorの公開Rootの一覧・詳細照会を呼び、その結果を返すことを確認する。
 * @responsibility 呼出し先のOwner迂回（別の読取り経路や独自の解析）を検出する。
 * @trace PRL-IT-012
 * @precondition 新品の合成リポジトリに合成の試行を一件置く。Coordinatorの公開Rootは実物を使い、履歴照会の2関数だけ呼出しを記録する。
 * @stimulus 本番のreadAiHistoryで一覧と詳細を一回ずつ読む。
 * @observation 公開Rootの呼出し回数・条件・戻り値と、Readerの結果。
 * @oracle 一覧・詳細とも公開Rootを一回だけ呼び、Readerの結果は公開Rootの戻り値に対象リポジトリIDを添えたものと一致する。
 * @cleanup 合成リポジトリは親の終了hookが回収する。
 * @boundary AI履歴Reader→Coordinator公開入口。
 */
test("AI履歴Readerは業務Ownerへ直接接続する", async (t) => {
  const actual = await import("@qual-lab/crdd-coordinator");
  const listed: unknown[] = [];
  const read: unknown[] = [];
  const listCalls: unknown[] = [];
  const readCalls: string[] = [];
  t.mock.module(import.meta.resolve("@qual-lab/crdd-coordinator"), {
    namedExports: {
      ...actual,
      listAiHistory(...args: Parameters<typeof actual.listAiHistory>) {
        listCalls.push(args[1]);
        const value = actual.listAiHistory(...args);
        listed.push(value);
        return value;
      },
      getAiHistory(...args: Parameters<typeof actual.getAiHistory>) {
        readCalls.push(args[1]);
        const value = actual.getAiHistory(...args);
        read.push(value);
        return value;
      },
    },
  });
  // 記録の代役を登録した後に読み込み、本番の遅延読込みが同じ公開Rootを解決するようにする。
  const { readAiHistory } = await import("../../src/service/activity.ts");
  const fixture = createLocalWorkbenchFixture(t);
  const verified = getRepository(fixture.directory);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") return;
  const startedAt = new Date(Date.now() - 60_000).toISOString();
  assert.equal(
    storeFixtureAttempt(verified.capability, {
      attemptId: "attempt-source",
      taskId: "task-source",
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
  const page = await readAiHistory(
    "repository.fixture",
    { kind: "list", query: { limit: 5 } },
    source,
    signal,
  );
  assert.deepEqual(listCalls, [{ limit: 5 }]);
  assert.equal(listed.length, 1);
  assert.ok(listed[0] && typeof listed[0] === "object");
  assert.deepEqual(page, { repositoryId: "repository.fixture", ...listed[0] });
  assert.ok(page && "stages" in page);
  assert.deepEqual(
    page.stages.map((stage) => stage.stageId),
    ["attempt-source.executor.0"],
  );
  const detail = await readAiHistory(
    "repository.fixture",
    { kind: "read", attemptId: "attempt-source" },
    source,
    signal,
  );
  assert.deepEqual(readCalls, ["attempt-source"]);
  assert.equal(read.length, 1);
  assert.ok(read[0] && typeof read[0] === "object");
  assert.deepEqual(detail, { repositoryId: "repository.fixture", ...read[0] });
  assert.equal(listCalls.length, 1);
});
