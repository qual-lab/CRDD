/**
 * 実行役・レビュー役の提供元の計画を公開APIから確認する。
 *
 * @packageDocumentation
 * @responsibility 提供元・用途・選定の不一致を拒否し、両提供元の役割別の計画を固定する。
 * @trace ERB-IT-004
 * @trace PRL-IT-005
 * @level IT
 * @scope provider、executor、reviewer、plan
 * @boundary 公開計画APIとDocker隔離の配置記述。実行・取消・回収や保存は別試験。
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  type ExecutionRequest,
  planExecution,
} from "@qual-lab/crdd-ai-adapter";
import { describeIsolationConfiguration } from "@qual-lab/crdd-docker-isolation";

/**
 * 共通計画入口の不正入力をEffect前に拒否する。
 * @responsibility Provider・用途・選定の不一致と入力Trapを候補へ昇格しない。
 * @trace ERB-IT-004
 * @precondition 合成入力だけを使う。
 * @stimulus 不明Provider・用途、欠落、余分field、accessor、ProxyとModel不一致を渡す。
 * @observation ready／blockedと計画の不存在。
 * @oracle 未知値をClaude又は正常計画へ暗黙配送しない。
 * @cleanup N/A: 外部資源を作らない。
 * @boundary 公開API→Provider固有計画のGate。
 */
test("共通計画APIは用途・Provider・選定の不一致と入力Trapを拒否する", () => {
  const request = {
    provider: "codex",
    purpose: "probe",
    input: { provider: "codex", mode: "read_only_probe", effort: "low" },
  };
  let trapCount = 0;
  for (const candidate of [
    null,
    {},
    { ...request, provider: "unknown" },
    { ...request, purpose: "unknown" },
    { ...request, extra: true },
    {
      ...request,
      modelSelection: {
        provider: "claude",
        exactModelId: "gpt-5.6-sol",
        reasoningEffort: "low",
      },
    },
    {
      ...request,
      modelSelection: {
        provider: "codex",
        exactModelId: "gpt-5.6-sol",
        reasoningEffort: "high",
      },
    },
    {
      ...request,
      modelSelection: {
        provider: "codex",
        exactModelId: "other-model",
        reasoningEffort: "low",
      },
    },
    Object.defineProperty({ ...request }, "provider", {
      get: () => {
        trapCount++;
        return "codex";
      },
    }),
    new Proxy(request, {
      ownKeys: () => {
        trapCount++;
        return [];
      },
    }),
  ]) {
    const result = planExecution(candidate as unknown as ExecutionRequest);
    assert.equal(result.status, "blocked");
    assert.equal(result.plan, null);
    assert.ok(result.error);
  }
  assert.equal(trapCount, 0);
  for (const provider of ["codex", "claude"] as const) {
    const probe = {
      provider,
      purpose: "probe",
      input: {
        provider,
        mode: "read_only_probe",
        ...(provider === "codex" ? { effort: "low" } : {}),
      },
    };
    for (const extra of [
      {
        modelSelection: {
          provider,
          modelIdentifier: provider === "codex" ? "gpt-5.6-sol" : "opus",
          identifierKind: provider === "codex" ? "exact" : "alias",
          reasoningEffort: "low",
        },
      },
      { resultSchema: { type: "object" } },
    ]) {
      const result = planExecution({
        ...probe,
        ...extra,
      } as unknown as ExecutionRequest);
      assert.equal(result.status, "blocked");
      assert.equal(result.plan, null);
    }
  }
  // 作業量評価の不明Provider・Role拒否はAI Adapterの所有物であり、
  // ai-adapter/tests/unit/provider/task-result.contract.test.ts「作業量評価は不明なProviderとRoleを拒否する」で検証する。
});

const PLAN_CASES = Object.freeze([
  Object.freeze({ provider: "codex", role: "executor" }),
  Object.freeze({ provider: "codex", role: "reviewer" }),
  Object.freeze({ provider: "claude", role: "executor" }),
  Object.freeze({ provider: "claude", role: "reviewer" }),
] as const);

/**
 * CodexとClaudeの実行役・レビュー役それぞれの公開計画を確認する。
 *
 * @responsibility 作業内容の入力経路、役割別の操作と提供元の認証領域を守る計画を確認する。
 * @trace PRL-IT-005
 * @precondition Docker隔離の公開APIから各提供元の配置を取得する。
 * @stimulus 合成の作業・レビュー要求を両提供元の公開計画APIに渡す。
 * @observation 計画の状態、引数、入力搬送、役割別の実行条件。
 * @oracle 作業指示を引数へ載せず、各役割の読取り・書込みと隔離の条件を満たす計画を返す。
 * @cleanup N/A: 計画の組み立てだけで外部資源を作成しない。
 * @boundary 提供元の計画とDocker隔離の固定配置の接続。実行・回収は対象外。
 */
test("Codex／ClaudeのExecutor・Reviewer計画を同じProvider境界Matrixで固定する", () => {
  assert.equal(PLAN_CASES.length, 4);
  for (const item of PLAN_CASES) {
    const plan = (
      item.provider === "codex"
        ? (planExecution(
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
                taskRole: item.role,
              },
            },
            describeIsolationConfiguration("codex").locations.primary,
          ).plan ?? assert.fail("provider_execution_plan_not_ready"))
        : (planExecution(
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
                effort: "low",
                taskRole: item.role,
                taskWorkload: {
                  readPathCount: 1,
                  allowedPathCount: 1,
                  acceptanceCriterionCount: 1,
                  remediationFindingCount: 0,
                },
              },
            },
            describeIsolationConfiguration("claude").locations.primary,
          ).plan ?? assert.fail("provider_execution_plan_not_ready"))
    ) as Readonly<Record<string, unknown>>;
    const argv = plan.argv as readonly string[];
    assert.equal(plan.status, "candidate");
    assert.equal("workspaceMountMode" in plan, false);
    assert.equal(plan.taskPromptTransport, "stdin_only");
    assert.equal(plan.taskPromptInArgvAllowed, false);
    const reviewer = item.role === "reviewer";
    assert.equal(plan.reviewerFilesystemOrShellToolAllowed, reviewer);
    assert.equal(plan.reviewerInput, "read_only_workspace");
    if (item.provider === "codex") {
      assert.equal(plan.providerHomeCommandReadAllowed, false);
      assert.equal(
        plan.explicitSandboxOption,
        reviewer
          ? "workspace_reviewer_read_only_permissions"
          : "approve_for_me_executor_reviewer_read_only",
      );
      assert.equal(argv.includes("--approve-for-me"), !reviewer);
      assert.equal(argv.includes("--sandbox"), false);
      assert.equal(argv.includes('approval_policy="never"'), reviewer);
      assert.equal(
        argv.includes('default_permissions="crdd-workspace-reviewer"'),
        reviewer,
      );
    } else {
      assert.equal(plan.providerHomeBuiltInToolAccessAllowed, false);
      const permissionMode = argv[argv.indexOf("--permission-mode") + 1];
      assert.equal(
        permissionMode,
        item.role === "executor" ? "acceptEdits" : "dontAsk",
      );
      assert.equal(
        argv[argv.indexOf("--tools") + 1],
        reviewer ? "Read,Glob,Grep" : "Read,Glob,Grep,Edit,Write,Bash",
      );
      // ExecutorのBashは事前許可せず、固定の隔離シェルを通す（D11）。
      assert.equal(argv.includes("--allowedTools"), false);
      assert.equal(
        (plan.environment as Record<string, string>).CLAUDE_CODE_SHELL_PREFIX,
        "/opt/crdd/sandbox/claude-shell",
      );
    }
  }
});
