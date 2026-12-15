/**
 * 用途固有構成の検査がExecutorへ移管されたことを確認する。
 * @packageDocumentation
 * @responsibility 固定Image・Role・Mount・Policy・Tokenの拒否を新Ownerで反証する。
 * @trace ERB-UT-023
 * @level UT
 * @scope 合成入力と有限metadata代役のみ。Docker・Process・外部AIなし。
 * @boundary 合成依存から本番判定への限定境界。実AI・Dockerの成立は主張しない。
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { resolveModelSelection } from "@qual-lab/crdd-ai-adapter";
import { describeIsolationConfiguration } from "@qual-lab/crdd-docker-isolation";
import { resolveProviderExecution } from "../../src/lifecycle/attempt.ts";
import {
  prepareFixtureAttempt,
  resolveIsolationCommandInput,
} from "../support/executor-test.ts";
import type { AttemptPlan } from "../../src/lifecycle/types.ts";
import {
  attemptPlan,
  attemptTarget,
  SYNTHETIC_TASK_WORKLOAD,
  SYNTHETIC_WORKSPACE_PROTECTION,
} from "../fixtures/attempt-plan.ts";

/**
 * 旧DI結合処理の正負条件をExecutorの本番構築で確認する。
 * @responsibility 三用途の選択と技術固定条件を分離しても拒否を欠落させない。
 * @trace ERB-UT-023
 * @precondition 固定Catalogと合成所在・Tokenを使用する。
 * @stimulus 両Provider・三用途、Role・Image・Policy・Token差を渡す。
 * @observation 初回構成と計画のTokenから再取得した構成、拒否時null。
 * @oracle 同じ構成だけ再現し、不正な用途相関と部分差替えは拒否する。
 * @cleanup N/A: 外部資源を取得しない。
 * @boundary Executorの用途構築。DIのargv生成と全argv照合はDocker Isolationの旧九操作Oracle試験が所有する。
 */
test("用途構成はExecutorで一意に結合し固定条件差を拒否する", async (t) => {
  const temporary = "C:/synthetic/tmp";
  const isolation = await import("@qual-lab/crdd-docker-isolation");
  t.mock.module(import.meta.resolve("@qual-lab/crdd-docker-isolation"), {
    namedExports: {
      ...isolation,
      describeIsolationConfiguration(provider: "claude" | "codex") {
        const value = isolation.describeIsolationConfiguration(provider);
        return {
          ...value,
          assets: { ...value.assets, fixedDigestImageRequired: false },
        };
      },
    },
  });
  const misconfigured: typeof import("../../src/lifecycle/attempt.ts") =
    await import(
      new URL(
        "../../src/lifecycle/attempt.ts?without-image-pin",
        import.meta.url,
      ).href
    );
  for (const provider of ["codex", "claude"] as const) {
    const synthetic = attemptPlan();
    const original = prepareFixtureAttempt(
      { randomBytes: (size) => Buffer.alloc(size, 1) },
      {
        kind: "attempt",
        purpose: "task",
        input: "synthetic",
        taskRole: "reviewer",
        taskWorkload: SYNTHETIC_TASK_WORKLOAD,
        additionalHosts: [],
        selection: {
          ...synthetic.executionSelection,
          provider,
          modelIdentifier: provider === "codex" ? "gpt-5.5" : "opus",
          identifierKind: provider === "codex" ? "exact" : "alias",
        },
        target: {
          ...attemptTarget(synthetic, "C:/synthetic/work", temporary),
          provider,
          workspaceProtection: SYNTHETIC_WORKSPACE_PROTECTION,
          reviewerMasks: [],
        },
      },
    );
    assert.ok(original);
    for (const purpose of ["advice", "task"] as const) {
      const catalog = describeIsolationConfiguration(provider);
      const chosen = resolveModelSelection({
        provider,
        modelIdentifier:
          provider === "codex" && purpose === "advice"
            ? "gpt-5.6-sol"
            : original.executionSelection.modelIdentifier,
        reasoningEffort: "low",
        purpose: purpose === "advice" ? "advice" : "task",
      });
      assert.equal(chosen.status, "resolved");
      if (chosen.status !== "resolved") throw Error("fixture");
      const plan: AttemptPlan = {
        ...original,
        operationMode:
          purpose === "task" ? "isolated_task" : "workbench_advice",
        executionSelection: chosen.value,
        providerImageDigest:
          purpose === "advice" && provider === "codex"
            ? describeIsolationConfiguration("codex").assets.alternateIdentity
                .fixedImageDigest
            : catalog.assets.fixedImageDigest,
        taskRole: purpose === "task" ? "reviewer" : null,
        taskWorkload: {
          readPathCount: 1,
          allowedPathCount: 1,
          acceptanceCriterionCount: 1,
          remediationFindingCount: 0,
        },
        providerInput: "synthetic",
        adviceAllowedReferences:
          purpose === "advice" ? ["synthetic-reference"] : null,
        workspaceSourcePath: purpose === "task" ? "C:/synthetic/work" : null,
        workspaceMountMode: purpose === "task" ? "read_only" : null,
      };
      const created = resolveIsolationCommandInput(
        plan,
        temporary,
        "a".repeat(64),
      );
      assert.ok(created, `${provider}/${purpose}`);
      const capturedToken = plan.isolationRequest.proxy?.token;
      assert.ok(capturedToken);
      assert.deepEqual(
        resolveIsolationCommandInput(plan, temporary),
        resolveIsolationCommandInput(plan, temporary, capturedToken),
      );
      assert.equal(
        resolveIsolationCommandInput(plan, temporary, "wrong"),
        null,
      );
      for (const change of [
        { providerImageDigest: `sha256:${"0".repeat(64)}` },
        { proxyImageDigest: `sha256:${"0".repeat(64)}` },
        { operationMode: "unsupported" },
        {
          additionalHosts: {
            provider: provider === "codex" ? "claude" : "codex",
          },
        },
        purpose === "task"
          ? { workspaceMountMode: "read_write" }
          : { workspaceSourcePath: "C:/synthetic/work" },
        purpose === "task" ? { taskRole: null } : { taskRole: "reviewer" },
      ]) {
        assert.equal(
          resolveIsolationCommandInput(
            { ...plan, ...change } as AttemptPlan,
            temporary,
            "a".repeat(64),
          ),
          null,
        );
      }
      const execution = resolveProviderExecution(plan);
      assert.ok(execution);
      assert.equal(
        resolveIsolationCommandInput(plan, temporary, "a".repeat(64), {
          ...execution,
          provider: provider === "codex" ? "claude" : "codex",
        } as typeof execution),
        null,
      );
      assert.equal(
        misconfigured.resolveIsolationCommandInput(
          plan,
          temporary,
          "a".repeat(64),
          execution,
        ),
        null,
        `${provider}/${purpose}:固定イメージが必須でない構成`,
      );
    }
  }
});

/**
 * AI Adapterの本番管理設定とDocker Isolationの模擬認証設定の互換を確認する。
 * @responsibility Bash隔離の対照試験が、本番と同じ管理設定からログイン方式の強制だけを除いた設定で動くことを両Packageの上位で固定する。
 * @trace ERB-UT-023
 * @precondition AI Adapterの公開計画と、Docker Isolationの試験用設定Fileをデータとして読む。
 * @stimulus AI AdapterのClaude管理設定Fileと模擬認証設定を読む。
 * @observation 管理設定と模擬設定の差。
 * @oracle 模擬設定は管理設定からforceLoginMethodだけを除いたものと一致する。
 * @cleanup N/A: 読取りだけ。
 * @boundary 本番Imageへ配置される設定Fileと計画値の一致はAI Adapter側の責務。Bash隔離の判定は実行しない。
 */
test("Bash隔離の模擬認証設定は本番管理設定とログイン方式の強制だけが異なる", () => {
  // 管理設定は旧Probe計画の値ではなく、Imageへ配置するAI Adapterの固定Fileを正本とする。
  const production: unknown = JSON.parse(
    readFileSync(
      new URL(
        "./claude/claude-managed-settings.json",
        import.meta.resolve("@qual-lab/crdd-ai-adapter"),
      ),
      "utf8",
    ),
  );
  assert.ok(production && typeof production === "object");
  const { forceLoginMethod, ...managed } = production as Record<
    string,
    unknown
  >;
  assert.equal(forceLoginMethod, "claudeai");
  const mock: unknown = JSON.parse(
    readFileSync(
      new URL(
        "../tests/fixtures/claude-bash-mock-auth-settings.json",
        import.meta.resolve("@qual-lab/crdd-docker-isolation"),
      ),
      "utf8",
    ),
  );
  assert.deepEqual(mock, JSON.parse(JSON.stringify(managed)));
});
