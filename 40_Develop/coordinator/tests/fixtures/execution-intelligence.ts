/**
 * AI履歴の試験用に、Coordinatorが記録する形の試行と段をEI公開操作で保存する。
 * @packageDocumentation
 * @responsibility 固定の時刻・分類値で試行（Group）と段（実行）を作り、実AI観測や新しい認可を生成しない。
 * @trace PPR-IT-012
 * @level IT
 * @scope Coordinatorが所有する新品Repositoryの履歴。
 * @boundary 親試験が確定したRootへだけ保存し、その親の終了hookが資源を回収する。
 */
import assert from "node:assert/strict";
import {
  completeExecution,
  completeGroup,
  createExecution,
  createGroup,
} from "@qual-lab/crdd-execution-intelligence";
import { getExecutionIntelligenceStore } from "../../src/lifecycle/host.ts";
import type { TestRepository } from "../support/git-repository.ts";
import { testEnvironmentOf } from "../support/repository-environment.ts";

/** 合成の段。未指定の終了は開いたままの段として残す。 */
export type FixtureStage = Readonly<{
  role: "executor" | "reviewer";
  round: number;
  provider?: string;
  model?: string;
  reasoningEffort?: string;
  startedAt: string;
  end?: Readonly<{
    endedAt: string;
    elapsedMs: number;
    status: "completed" | "blocked" | "cancelled";
    failureCategory?: string;
  }>;
}>;

/** 合成の試行。未指定の終了は開いたままの試行として残す。 */
export type FixtureAttempt = Readonly<{
  projectId?: string;
  attemptId: string;
  taskId: string;
  objectiveId: string | null;
  startedAt: string;
  end?: Readonly<{
    endedAt: string;
    status: "completed" | "failed" | "cancelled";
  }>;
  stages: readonly FixtureStage[];
}>;

/**
 * 親の新品Repositoryへ試行と段を保存し、拒否をfixture失敗として返す。
 * @trace PPR-IT-012
 */
export function storeFixtureAttempt(
  repository: TestRepository,
  attempt: FixtureAttempt,
) {
  const resolved = getExecutionIntelligenceStore(
    testEnvironmentOf(repository),
    true,
  );
  assert.ok(resolved);
  // 固定日時の表示fixtureを、実行日の保持期限に依存させない。
  const store = { ...resolved, retentionDays: 36500 };
  const context = {
    projectId: attempt.projectId ?? "project-a",
    objectiveId: attempt.objectiveId,
    taskId: attempt.taskId,
    attemptId: attempt.attemptId,
  };
  const check = (result: { status: string }) =>
    assert.equal(result.status, "completed", JSON.stringify(result));
  check(
    createGroup(store, {
      groupId: attempt.attemptId,
      startedAt: attempt.startedAt,
      application: "CRDD",
      operation: "task_attempt",
      metadata: context,
    }),
  );
  for (const stage of attempt.stages) {
    const executionId = `${attempt.attemptId}.${stage.role}.${stage.round}`;
    check(
      createExecution(store, {
        executionId,
        groupId: attempt.attemptId,
        startedAt: stage.startedAt,
        application: "CRDD",
        operation: "task_stage",
        role: stage.role,
        metadata: { ...context, round: stage.round },
        configuration: {
          provider: {
            state: "observed",
            value: stage.provider ?? "codex",
            source: "execution_selection",
          },
          model: {
            state: "observed",
            value: stage.model ?? "fixture-model",
            source: "execution_selection",
          },
          reasoningEffort: {
            state: "observed",
            value: stage.reasoningEffort ?? "medium",
            source: "execution_selection",
          },
        },
      }),
    );
    if (stage.end)
      check(
        completeExecution(store, executionId, {
          endedAt: stage.end.endedAt,
          elapsedMs: {
            state: "observed",
            value: stage.end.elapsedMs,
            source: "fixture",
          },
          usage: {
            inputTokens: {
              state: "not_observed",
              reason: "provider_usage_not_reported",
            },
          },
          outcome: {
            status: stage.end.status,
            ...(stage.end.failureCategory && {
              failureCategory: stage.end.failureCategory,
            }),
          },
          retention: "standard",
        }),
      );
  }
  if (attempt.end) check(completeGroup(store, attempt.attemptId, attempt.end));
}
