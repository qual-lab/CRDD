/**
 * coordinator:integration:claude-execution-planの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:integration:claude-execution-planが所有する、公開計画と隔離構成の結合の検証責務を実行する。計画契約の値と設定資産はAI Adapterの試験が所有する。
 * @trace ERB-IT-001
 * @level IT
 * @scope claude、execution、plan
 * @boundary AI Adapterの公開計画とDocker Isolationの公開配置。実CLI・Docker・Providerは使わない。
 */

import assert from "node:assert/strict";
import test from "node:test";
import { getBillingPolicy, planExecution } from "@qual-lab/crdd-ai-adapter";
import {
  describeDockerProviderAssets,
  describeDockerProviderExecutionLocations,
} from "../support/isolation-configuration.ts";

const taskSelection = {
  provider: "claude",
  modelIdentifier: "opus",
  identifierKind: "alias",
  reasoningEffort: "low",
} as const;

const executorInput = {
  provider: "claude",
  mode: "isolated_task",
  taskRole: "executor",
  effort: "low",
  taskWorkload: {
    readPathCount: 1,
    allowedPathCount: 1,
    acceptanceCriterionCount: 1,
    remediationFindingCount: 0,
  },
} as const;

/**
 * ClaudeのTask計画を固定配布物と隔離設定へ結び付ける。
 * @responsibility AI Adapterの公開計画とDocker Isolationの公開配置の結合を検証する。
 * @trace ERB-IT-001
 * @oracle 固定実行ファイルと設定を使い、環境を継承せず、起動や追加課金を許可しない。
 * @cleanup N/A: 計画値のみ。実行・認証はしない。
 */
test("ClaudeのTask計画は固定配布物・隔離設定・Subscriptionへ結合する", () => {
  const request = {
    provider: "claude",
    purpose: "task",
    modelSelection: taskSelection,
    input: executorInput,
  } as const;
  const neutral = planExecution(request);
  assert.equal(neutral.status, "ready");
  assert.equal(neutral.plan.command, "claude");
  assert.ok(neutral.plan.argv.includes("claude-task-settings.json"));
  const locations = describeDockerProviderExecutionLocations(
    "claude",
    "primary",
  );
  const fixed = planExecution(request, locations);
  assert.equal(fixed.status, "ready");
  const plan = fixed.plan;
  assert.equal(plan.status, "candidate");
  assert.equal(
    plan.command,
    describeDockerProviderAssets("claude").identity.executablePath,
  );
  assert.equal(
    plan.argv[plan.argv.indexOf("--settings") + 1],
    "/etc/crdd/claude-task-settings.json",
  );
  assert.deepEqual(
    plan.argv,
    neutral.plan.argv.map((argument) =>
      argument === "claude-task-settings.json"
        ? "/etc/crdd/claude-task-settings.json"
        : argument,
    ),
  );
  assert.equal(plan.environmentMode, "replace_required");
  assert.equal(plan.parentEnvironmentInherited, false);
  assert.equal(plan.environment.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC, "1");
  assert.equal(plan.loginPolicy, "existing_claude_subscription_oauth");
  assert.deepEqual(plan.billingPolicy, getBillingPolicy());
  assert.equal(plan.apiKeyAllowed, false);
  assert.equal(plan.paidApiFallbackAllowed, false);
  assert.equal(plan.additionalCreditPurchaseAllowed, false);
  assert.equal(plan.automaticPlanSwitchAllowed, false);
  assert.equal(plan.sessionPersistenceAllowed, false);
  assert.equal(plan.spawnAllowed, false);
  assert.equal(plan.operationCapabilityIssued, false);
});

/**
 * 残る読取り助言の公開計画は、固定CLIを無ツールで呼び出す形に限る。
 * @responsibility 旧probeとは別の助言の入力搬送と固定配置の接続を検証する。
 * @trace ERB-IT-001
 * @oracle 標準入力・固定Schema・ツールなしの計画だけを返す。
 * @cleanup N/A: 計画値のみ。実行・認証はしない。
 */
test("Claudeの助言は固定CLIと標準入力を使いツールを許さない", () => {
  const result = planExecution(
    {
      provider: "claude",
      purpose: "advice",
      modelSelection: taskSelection,
      allowedReferences: ["synthetic"],
    },
    describeDockerProviderExecutionLocations("claude", "primary"),
  );
  assert.equal(result.status, "ready");
  const plan = result.plan;
  assert.equal(
    plan.command,
    describeDockerProviderAssets("claude").identity.executablePath,
  );
  assert.equal(plan.promptTransport, "stdin_only");
  assert.equal(plan.toolsAllowed, false);
  assert.equal(plan.sessionPersistenceAllowed, false);
  assert.deepEqual(plan.allowedReferences, ["synthetic"]);
  assert.ok(plan.argv.includes("--safe-mode"));
  assert.ok(plan.argv.includes("--setting-sources="));
  assert.ok(plan.argv.includes("--strict-mcp-config"));
  assert.ok(plan.argv.includes("--tools="));
  const schemaOption = plan.argv.indexOf("--json-schema");
  assert.ok(schemaOption >= 0);
  assert.equal(
    JSON.parse(plan.argv[schemaOption + 1] ?? "").additionalProperties,
    false,
  );
});

/**
 * 一般TaskはRole別built-in tools、stdin、Provider Home denyへ固定するを検証する。
 *
 * @responsibility 一般TaskはRole別built-in tools、stdin、Provider Home denyへ固定するの合否判定を所有する。
 * @trace ERB-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 一般TaskはRole別built-in tools、stdin、Provider Home denyへ固定するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-001=Direct Boundary: coordinator Test Source→対象契約
 */
test("一般TaskはRole別built-in tools、stdin、Provider Home denyへ固定する", () => {
  const executor =
    planExecution(
      {
        provider: "claude",
        purpose: "task",
        modelSelection: {
          provider: "claude",
          modelIdentifier: "opus",
          identifierKind: "alias",
          reasoningEffort: "low",
        },
        input: {
          provider: "claude",
          mode: "isolated_task",
          taskRole: "executor",
          effort: "low",
          taskWorkload: {
            readPathCount: 1,
            allowedPathCount: 1,
            acceptanceCriterionCount: 1,
            remediationFindingCount: 0,
          },
        },
      },
      describeDockerProviderExecutionLocations("claude", "primary"),
    ).plan ?? assert.fail("provider_execution_plan_not_ready");
  const reviewer =
    planExecution(
      {
        provider: "claude",
        purpose: "task",
        modelSelection: {
          provider: "claude",
          modelIdentifier: "opus",
          identifierKind: "alias",
          reasoningEffort: "high",
        },
        input: {
          provider: "claude",
          mode: "isolated_task",
          taskRole: "reviewer",
          effort: "high",
          taskWorkload: {
            readPathCount: 1,
            allowedPathCount: 1,
            acceptanceCriterionCount: 1,
            remediationFindingCount: 0,
          },
        },
      },
      describeDockerProviderExecutionLocations("claude", "primary"),
    ).plan ?? assert.fail("provider_execution_plan_not_ready");
  assert.equal(executor.status, "candidate");

  assert.equal(executor.resultTransport, "claude_structured_output");
  assert.equal(executor.argv.includes("--json-schema"), true);
  assert.equal(executor.maximumTurns, 8);
  assert.equal(
    executor.maximumTurnsBasis,
    "validated_task_scope_counts_not_file_count_or_completion_prediction",
  );
  assert.equal(executor.maximumBudgetUsd, null);
  assert.equal(executor.hardMaximumTurns, 16);
  assert.equal(
    executor.hardMaximumTurnsBasis,
    "validated_task_scope_planning_cap_not_result_acceptance",
  );
  assert.equal(
    executor.argv[executor.argv.indexOf("--permission-mode") + 1],
    "acceptEdits",
  );
  assert.equal(
    executor.argv[executor.argv.indexOf("--tools") + 1],
    "Read,Glob,Grep,Edit,Write,Bash",
  );
  // Bashは事前許可しない。固定hookの検査と隔離シェルを通った場合だけ実行される。
  assert.equal(executor.argv.includes("--allowedTools"), false);
  assert.equal(
    executor.argv[executor.argv.indexOf("--disallowedTools") + 1],
    "WebFetch,WebSearch,Task,NotebookEdit,mcp__*",
  );
  assert.equal(executor.shellAllowed, true);
  assert.equal(executor.shellExecution, "crdd_isolation_shell_required");
  assert.equal(executor.unsandboxedShellAllowed, false);
  assert.equal(
    "CLAUDE_CODE_SUBPROCESS_ENV_SCRUB" in executor.environment,
    false,
  );
  // Bashツールとhookを含むすべてのシェル実行を固定の隔離シェルへ通す。
  // 指定先はImageへ収録した隔離シェルの配置と一致させる。ビルド入力側の同じ固定値は
  // Docker Isolationのtests/integration/image-recipe.contract.test.tsが確認する。
  for (const plan of [executor, reviewer]) {
    assert.equal(
      plan.environment.CLAUDE_CODE_SHELL_PREFIX,
      "/opt/crdd/sandbox/claude-shell",
    );
    // Timeout時に背景へ移さず止める。
    assert.equal(plan.environment.CLAUDE_CODE_DISABLE_BACKGROUND_TASKS, "1");
  }
  assert.equal(reviewer.status, "candidate");

  assert.equal(
    reviewer.resultTransport,
    "claude_json_envelope_result_validated_by_crdd",
  );
  assert.equal(reviewer.argv.includes("--json-schema"), false);
  assert.equal(reviewer.maximumTurns, 5);
  assert.equal(
    reviewer.maximumTurnsBasis,
    "validated_task_scope_counts_not_file_count_or_completion_prediction",
  );
  assert.equal(reviewer.maximumBudgetUsd, null);
  assert.equal(reviewer.hardMaximumTurns, 16);
  assert.equal(
    reviewer.argv[reviewer.argv.indexOf("--permission-mode") + 1],
    "dontAsk",
  );
  assert.equal(
    reviewer.argv[reviewer.argv.indexOf("--tools") + 1],
    "Read,Glob,Grep",
  );
  assert.equal(
    reviewer.argv[reviewer.argv.indexOf("--disallowedTools") + 1],
    "Bash,WebFetch,WebSearch,Task,NotebookEdit,mcp__*",
  );
  assert.equal(reviewer.shellAllowed, false);
  assert.equal(reviewer.shellExecution, "not_allowed");
  assert.equal(reviewer.reviewerFilesystemOrShellToolAllowed, true);
  assert.equal(reviewer.reviewerInput, "read_only_workspace");
  for (const plan of [executor, reviewer]) {
    assert.equal(plan.taskPromptTransport, "stdin_only");
    assert.equal(plan.taskPromptInArgvAllowed, false);
    assert.equal(plan.commandNetworkAccessAllowed, false);
    assert.equal(plan.providerHomeBuiltInToolAccessAllowed, false);
    assert.equal(plan.argv.includes("--settings"), true);
    assert.equal(
      plan.argv.includes("/etc/crdd/claude-task-settings.json"),
      true,
    );
    assert.equal(plan.argv.includes("--permission-mode"), true);
    assert.equal(plan.argv.includes("--max-budget-usd"), false);
    assert.equal(
      plan.apiEquivalentUsdBudgetDisposition,
      "not_applied_to_subscription_only_execution",
    );
    assert.deepEqual(plan.usageControls, [
      "coordinator_model_and_effort_selection",
      "maximum_turns",
      "provider_timeout",
      "output_limit",
    ]);
    assert.equal(plan.explicitSpendBudgetProfileImplemented, false);
  }
});

/**
 * Task計画の不正なProvider・mode・effort・shapeを拒否する。
 * @responsibility 公開計画の入口で入力拒否の理由と動的な入力を読まないことを確認する。
 * @trace ERB-IT-001
 * @oracle 候補計画を返さず、AccessorとProxyの処理を実行しない。
 * @cleanup N/A: 計画値のみ。
 */
test("ClaudeのTask計画はProvider・mode・effort・追加項目・Getter・Proxyを検査する", () => {
  let dynamicReads = 0;
  const accessor = {
    ...executorInput,
    get provider() {
      dynamicReads += 1;
      return "claude";
    },
  };
  const proxy = new Proxy(executorInput, {
    ownKeys() {
      dynamicReads += 1;
      throw new Error("must_not_escape");
    },
  });
  for (const [input, reason] of [
    [
      { ...executorInput, provider: "codex" },
      "claude_task_execution_plan_provider_mismatch",
    ],
    [
      { ...executorInput, mode: "run" },
      "claude_task_execution_plan_mode_not_supported",
    ],
    [
      { ...executorInput, effort: "xhigh" },
      "claude_task_execution_plan_effort_invalid",
    ],
    [
      { ...executorInput, billingProfile: "paid_api" },
      "claude_task_execution_plan_shape_invalid",
    ],
    [
      { ...executorInput, prompt: "forged" },
      "claude_task_execution_plan_shape_invalid",
    ],
    [accessor, "claude_task_execution_plan_shape_invalid"],
    [proxy, "claude_task_execution_plan_shape_invalid"],
  ] as const) {
    assert.deepEqual(
      planExecution(
        {
          provider: "claude",
          purpose: "task",
          modelSelection: taskSelection,
          input,
        },
        describeDockerProviderExecutionLocations("claude", "primary"),
      ),
      { status: "blocked", plan: null, error: { provider: "claude", reason } },
    );
  }
  assert.equal(dynamicReads, 0);
});
