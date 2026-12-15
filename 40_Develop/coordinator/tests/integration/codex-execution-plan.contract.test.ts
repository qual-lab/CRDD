/**
 * coordinator:integration:codex-execution-planの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:integration:codex-execution-planが所有する、公開計画と隔離構成の結合の検証責務を実行する。計画契約・結果Schemaと固定Imageの期待値は各Owner Packageの試験が所有する。
 * @trace ERB-IT-001
 * @level IT
 * @scope codex、execution、plan
 * @boundary AI Adapterの公開計画とDocker Isolationの公開配置。実CLI・Docker・Providerは使わない。
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  getAuthenticationDefinition,
  planExecution,
} from "@qual-lab/crdd-ai-adapter";
import {
  describeDockerProviderAssets,
  describeDockerProviderExecutionLocations,
} from "../support/isolation-configuration.ts";

/**
 * 固定のCodex配布物と、Subscription認証および読取り助言の公開計画を照合する。
 * @trace ERB-IT-001
 * @oracle 固定CLI・OAuthの認証定義・標準入力・読取り専用の無ツール計画を維持する。
 * @cleanup N/A: 計画値のみ。実行・認証はしない。
 */
test("Codexの公式配布物・Subscription認証・読取り助言の計画を固定する", () => {
  const authentication = getAuthenticationDefinition("codex");
  assert.deepEqual(authentication.loginArgv, ["login", "--device-auth"]);
  assert.deepEqual(authentication.statusArgv, ["login", "status"]);
  assert.equal(authentication.offering, "chatgpt_subscription_oauth");
  assert.equal(authentication.authorityOrigin, "https://chatgpt.com");
  assert.ok(Object.isFrozen(authentication));
  assert.ok(Object.isFrozen(authentication.loginArgv));
  assert.ok(Object.isFrozen(authentication.statusArgv));

  const result = planExecution(
    {
      provider: "codex",
      purpose: "advice",
      modelSelection: {
        provider: "codex",
        modelIdentifier: "gpt-5.6-sol",
        identifierKind: "exact",
        reasoningEffort: "low",
      },
      allowedReferences: ["synthetic"],
    },
    describeDockerProviderExecutionLocations("codex", "primary"),
  );
  assert.equal(result.status, "ready");
  const plan = result.plan;
  assert.equal(
    plan.command,
    describeDockerProviderAssets("codex").identity.executablePath,
  );
  assert.equal(plan.modelIdentifier, "gpt-5.6-sol");
  assert.equal(plan.reasoningEffort, "low");
  assert.equal(plan.environment.CODEX_HOME, "/provider-home");
  assert.equal(plan.promptTransport, "stdin_only");
  assert.equal(plan.toolsAllowed, false);
  assert.equal(plan.sessionPersistenceAllowed, false);
  assert.deepEqual(plan.allowedReferences, ["synthetic"]);
  assert.ok(plan.argv.includes("--ignore-user-config"));
  assert.ok(plan.argv.includes("--ignore-rules"));
  assert.ok(plan.argv.includes("features.respect_system_proxy=true"));
  assert.ok(plan.argv.includes("features.shell_tool=false"));
  assert.equal(plan.argv.includes("danger-full-access"), false);
  assert.equal(plan.argv[plan.argv.indexOf("--sandbox") + 1], "read-only");
  assert.equal(plan.argv.at(-1), "-");
});

/**
 * CodexのTask計画を生成する前に不正なProvider・mode・effort・shapeを拒否する。
 * @trace ERB-IT-001
 * @oracle 各不正入力では固定理由を返し、候補計画を作らない。
 * @cleanup N/A: 計画値のみ。
 */
test("CodexのTask計画はProvider・mode・effort・追加項目を検査する", () => {
  const validInput = {
    provider: "codex",
    mode: "isolated_task",
    effort: "low",
    taskRole: "executor",
  };
  for (const [input, reason] of [
    [
      { ...validInput, provider: "claude" },
      "codex_task_execution_plan_provider_mismatch",
    ],
    [
      { ...validInput, mode: "run" },
      "codex_task_execution_plan_mode_not_supported",
    ],
    [
      { ...validInput, effort: "xhigh" },
      "codex_task_execution_plan_effort_invalid",
    ],
    [{ ...validInput, extra: true }, "codex_task_execution_plan_shape_invalid"],
  ] as const) {
    assert.deepEqual(
      planExecution(
        {
          provider: "codex",
          purpose: "task",
          modelSelection: {
            provider: "codex",
            modelIdentifier: "gpt-5.5",
            identifierKind: "exact",
            reasoningEffort: "low",
          },
          input,
        },
        describeDockerProviderExecutionLocations("codex", "primary"),
      ),
      { status: "blocked", plan: null, error: { provider: "codex", reason } },
    );
  }
});

/**
 * 一般Taskはroot denyとRole別workspace権限をstdin計画へ固定するを検証する。
 *
 * @responsibility 一般Taskはroot denyとRole別workspace権限をstdin計画へ固定するの合否判定を所有する。
 * @trace ERB-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 一般Taskはroot denyとRole別workspace権限をstdin計画へ固定するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-001=Direct Boundary: coordinator Test Source→対象契約
 */
test("一般Taskはroot denyとRole別workspace権限をstdin計画へ固定する", () => {
  const executor =
    planExecution(
      {
        provider: "codex",
        purpose: "task",
        modelSelection: {
          provider: "codex",
          modelIdentifier: "gpt-5.5",
          identifierKind: "exact",
          reasoningEffort: "low",
        },
        input: {
          provider: "codex",
          mode: "isolated_task",
          effort: "low",
          taskRole: "executor",
        },
      },
      describeDockerProviderExecutionLocations("codex", "primary"),
    ).plan ?? assert.fail("provider_execution_plan_not_ready");
  const reviewer =
    planExecution(
      {
        provider: "codex",
        purpose: "task",
        modelSelection: {
          provider: "codex",
          modelIdentifier: "gpt-5.5",
          identifierKind: "exact",
          reasoningEffort: "high",
        },
        input: {
          provider: "codex",
          mode: "isolated_task",
          effort: "high",
          taskRole: "reviewer",
        },
      },
      describeDockerProviderExecutionLocations("codex", "primary"),
    ).plan ?? assert.fail("provider_execution_plan_not_ready");
  assert.equal(executor.status, "candidate");
  assert.equal(executor.exactModel, "gpt-5.5");

  assert.equal(executor.approvalMode, "automatic_review_workspace_write");
  assert.equal(executor.argv.includes("--approve-for-me"), true);
  assert.equal(executor.argv.includes("--sandbox"), false);
  assert.equal(executor.argv.includes('approval_policy="never"'), false);
  assert.equal(executor.argv.includes("--json"), true);
  assert.equal(reviewer.status, "candidate");
  assert.equal(reviewer.exactModel, "gpt-5.5");

  assert.equal(reviewer.approvalMode, "never_read_only");
  assert.equal(reviewer.argv.includes("--approve-for-me"), false);
  // --sandboxは名前付き権限を上書きするため、Reviewerは読取り専用の権限名で固定する。
  assert.equal(
    reviewer.argv.includes('default_permissions="crdd-workspace-reviewer"'),
    true,
  );
  assert.equal(
    reviewer.argv.some((value) =>
      value.includes('":workspace_roots"={"."="read"}'),
    ),
    true,
  );
  assert.equal(
    reviewer.argv.some((value) => value.includes('"/provider-home"="deny"')),
    true,
  );
  assert.equal(reviewer.argv.includes('approval_policy="never"'), true);
  for (const plan of [executor, reviewer]) {
    assert.equal(plan.loginPolicy, "existing_chatgpt_subscription_oauth");
    assert.equal(plan.billingPolicy.defaultProfile, "subscription_only");
    assert.equal(plan.apiKeyAllowed, false);
    assert.equal(plan.paidApiFallbackAllowed, false);
    assert.equal(plan.additionalCreditPurchaseAllowed, false);
    assert.equal(plan.automaticPlanSwitchAllowed, false);
    assert.equal(plan.spawnAllowed, false);
    assert.equal(plan.taskPromptTransport, "stdin_only");
    assert.equal(plan.taskPromptInArgvAllowed, false);
    assert.equal(plan.commandNetworkAccessAllowed, false);
    assert.equal(plan.webSearchAllowed, false);
    assert.equal(plan.providerHomeCommandReadAllowed, false);
    assert.equal(plan.argv.at(-1), "-");
    assert.equal(plan.argv.includes("--sandbox"), false);
    assert.equal(
      plan.argv.includes("features.respect_system_proxy=true"),
      true,
    );
    assert.equal(plan.argv.includes("features.code_mode_host=false"), true);
    // ReviewerもWorkspaceを読むためにShellを使い、書込みは権限名で拒否する。
    assert.equal(plan.argv.includes("features.shell_tool=true"), true);
    assert.equal(
      plan.argv.includes(
        `features.unified_exec=${plan.taskRole === "executor" ? "true" : "false"}`,
      ),
      true,
    );
    assert.equal(
      plan.argv.some((value) => value.includes('filesystem={":root"="deny"')),
      true,
    );
    assert.equal(
      plan.argv.some((value) =>
        value.includes('"/opt/crdd/providers/codex/0.164.0/codex"="read"'),
      ),
      true,
    );
  }
});

/**
 * 固定Codex imageはbwrapとExecutor用の限定seccomp境界を固定するを検証する。
 *
 * @responsibility 固定Codex imageはbwrapとExecutor用の限定seccomp境界を固定するの合否判定を所有する。
 * @trace ERB-IT-001
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 固定Codex imageはbwrapとExecutor用の限定seccomp境界を固定するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-001=Direct Boundary: coordinator Test Source→対象契約
 */
test("固定Codex imageはbwrapとExecutor用の限定seccomp境界を固定する", () => {
  // bwrapの取得期待値・レシピ収録とSeccompの照合値はDocker Isolationの
  // tests/integration/image-recipe.contract.test.ts「固定Codex imageはbwrapとExecutor用の限定seccomp境界を固定する」で検証する。
  // ここでは固定配置へ結合した公開計画が承認・sandboxの全解除を要求しないことを確認する。
  const executor =
    planExecution(
      {
        provider: "codex",
        purpose: "task",
        modelSelection: {
          provider: "codex",
          modelIdentifier: "gpt-5.5",
          identifierKind: "exact",
          reasoningEffort: "low",
        },
        input: {
          provider: "codex",
          mode: "isolated_task",
          effort: "low",
          taskRole: "executor",
        },
      },
      describeDockerProviderExecutionLocations("codex", "primary"),
    ).plan ?? assert.fail("provider_execution_plan_not_ready");
  if (executor.status !== "candidate") assert.fail(executor.reason);
  assert.equal(
    executor.argv.includes("--dangerously-bypass-approvals-and-sandbox"),
    false,
  );
});
