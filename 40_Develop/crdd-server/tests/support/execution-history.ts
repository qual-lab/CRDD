/**
 * AI履歴の試験で使う合成の試行と段を、Coordinatorが読む実行履歴へ固定値として置く。
 * @packageDocumentation
 * @responsibility 試行（Group）と各AI段（実行）を、Coordinatorの記録と同じ形で試験入力へ結合し、実AI観測や新しい認可を生成しない。
 * @trace PPR-IT-012
 * @level IT
 * @scope Serverが所有する新品Repositoryの履歴。
 * @boundary Serverは実行履歴の記録Packageへ依存しないため、その公開操作を呼ばず、Coordinatorの履歴照会が読む日ごとのFile（`.crdd/execution-intelligence/YYYY-MM-DD.jsonl`）へ同じ形の行だけを追記する。記録の検査・保持・排他の規則はその記録Package自身の試験が所有する。親試験が確定したRootへだけ保存し、その親の終了hookが資源を回収する。
 */
import fs from "node:fs";
import path from "node:path";
import {
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "@qual-lab/crdd-version-control";

/** 合成のAI段。Coordinatorが各段を記録する値と同じ項目を受け取る。 */
export type FixtureStage = Readonly<{
  role: "executor" | "reviewer";
  round: number;
  provider: string;
  model: string;
  reasoningEffort: string;
  startedAt: string;
  end?: Readonly<{
    endedAt: string;
    elapsedMs: number;
    status: "completed" | "failed" | "blocked" | "cancelled" | "unknown";
    failureCategory?: string;
    /** Provider報告の使用量。指定した項目だけを観測値として保存する。 */
    usage?: Readonly<{
      source: string;
      inputTokens?: number;
      outputTokens?: number;
      cacheReadTokens?: number;
      cacheWriteTokens?: number;
      providerDurationMs?: number;
      costUsd?: number;
    }>;
  }>;
}>;

/** 合成の試行。 */
export type FixtureAttempt = Readonly<{
  projectId?: string;
  attemptId: string;
  taskId: string;
  objectiveId?: string | null;
  startedAt: string;
  end?: Readonly<{
    endedAt: string;
    status: "completed" | "failed" | "cancelled";
  }>;
  stages: readonly FixtureStage[];
}>;

// 実行履歴の行の契約。Coordinatorの履歴照会が読む現行版。
const NOT_REPORTED = {
  state: "not_observed",
  reason: "provider_usage_not_reported",
} as const;

/** 指定された使用量の項目を観測値に、無ければ未観測にする。 */
function observed(
  usage: NonNullable<FixtureStage["end"]>["usage"],
  key:
    | "inputTokens"
    | "outputTokens"
    | "cacheReadTokens"
    | "cacheWriteTokens"
    | "providerDurationMs",
) {
  const value = usage?.[key];
  return value === undefined || !usage
    ? NOT_REPORTED
    : { state: "observed", value, source: usage.source };
}

/**
 * 親の新品Repositoryに合成の試行と全段を追記する。同じIDを二度保存しない。
 * @trace PPR-IT-012
 * @input repository: 親試験が作成したRepository。value: 合成の試行。
 * @returns 保存した場合は`completed`。
 */
export function storeFixtureAttempt(
  repository: Repository,
  value: FixtureAttempt,
): Readonly<{ status: "completed" }> {
  const root = resolveVerifiedRepositoryRoot(repository);
  if (root === null) throw new Error("fixture_repository_invalid");
  const directory = path.join(root, ".crdd", "execution-intelligence");
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(
    directory,
    `${new Date().toISOString().slice(0, 10)}.jsonl`,
  );
  const objectiveId = value.objectiveId ?? null;
  const context = {
    application: "CRDD",
    metadata: {
      projectId: value.projectId ?? "project.fixture",
      objectiveId,
      taskId: value.taskId,
      attemptId: value.attemptId,
    },
  };
  const rows: unknown[] = [
    {
      kind: "group",
      value: {
        ...context,
        operation: "task_attempt",
        groupId: value.attemptId,
        startedAt: value.startedAt,
        state: value.end ? "closed" : "open",
        completion: value.end ?? null,
      },
    },
    ...value.stages.map((stage) => ({
      kind: "execution",
      value: {
        application: "CRDD",
        operation: "task_stage",
        role: stage.role,
        metadata: { ...context.metadata, round: stage.round },
        executionId: `${value.attemptId}.${stage.role}.${stage.round}`,
        groupId: value.attemptId,
        startedAt: stage.startedAt,
        configuration: {
          provider: {
            state: "observed",
            value: stage.provider,
            source: "execution_selection",
          },
          model: {
            state: "observed",
            value: stage.model,
            source: "execution_selection",
          },
          reasoningEffort: {
            state: "observed",
            value: stage.reasoningEffort,
            source: "execution_selection",
          },
        },
        state: stage.end ? "closed" : "open",
        completion: stage.end
          ? {
              endedAt: stage.end.endedAt,
              elapsedMs: {
                state: "observed",
                value: stage.end.elapsedMs,
                source: "coordinator_monotonic_clock",
              },
              providerDurationMs: observed(
                stage.end.usage,
                "providerDurationMs",
              ),
              usage: {
                inputTokens: observed(stage.end.usage, "inputTokens"),
                outputTokens: observed(stage.end.usage, "outputTokens"),
                cacheReadTokens: observed(stage.end.usage, "cacheReadTokens"),
                cacheWriteTokens: observed(stage.end.usage, "cacheWriteTokens"),
                cost:
                  stage.end.usage?.costUsd === undefined
                    ? NOT_REPORTED
                    : {
                        state: "observed",
                        value: {
                          amount: stage.end.usage.costUsd,
                          unit: "USD",
                          kind: "currency",
                          source: "reported",
                        },
                        source: stage.end.usage.source,
                      },
              },
              outcome: {
                status: stage.end.status,
                ...(stage.end.failureCategory === undefined
                  ? {}
                  : { failureCategory: stage.end.failureCategory }),
              },
              retention: "standard",
            }
          : null,
      },
    })),
  ];
  fs.appendFileSync(
    file,
    rows.map((row) => `${JSON.stringify(row)}\n`).join(""),
  );
  return Object.freeze({ status: "completed" });
}
