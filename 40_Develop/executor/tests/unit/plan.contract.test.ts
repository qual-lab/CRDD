/**
 * 開始時の基本検査を固定Commandの完全照合と区別する。
 * @packageDocumentation
 * @responsibility 三modeと開始拒否の基本条件を反証する。
 * @trace ERB-UT-023
 * @level UT
 * @scope 純粋な合成計画のみ。
 * @boundary Executorの基本計画検査。
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  planExecution,
  resolveModelSelection,
} from "@qual-lab/crdd-ai-adapter";
import { describeIsolationConfiguration } from "@qual-lab/crdd-docker-isolation";
import {
  isAttemptPlanValid,
  resolveProviderExecution,
} from "../../src/lifecycle/attempt.ts";
import {
  prepareFixtureAttempt,
  resolveIsolationCommandInput,
  resolveValidatedPlan,
} from "../support/executor-test.ts";
import type { AttemptPlan, AttemptRequest } from "../../src/lifecycle/types.ts";
import {
  attemptPlan,
  attemptTarget,
  SYNTHETIC_TASK_WORKLOAD,
  SYNTHETIC_WORKSPACE_PROTECTION,
} from "../fixtures/attempt-plan.ts";

/**
 * 二用途の必須条件と不正変異を照合する。
 * @responsibility 検査移管でmode・consumer・Identityを緩めない。Command順・全argvの照合はDocker Isolationの旧九操作Oracle試験が所有する。
 * @trace ERB-UT-023
 * @precondition 実Effectを持たない合成基本計画。
 * @stimulus Probe／編集／レビュー／助言と不正fieldを渡す。
 * @observation 基本検査と構成解決のbool。
 * @oracle 基本形は用途別に受理し、不正fieldは拒否。
 * @cleanup N/A: 外部資源なし。
 * @boundary ERB-UT-023=Direct Boundary: 計画検査。

 */
test("基本計画検査は用途とIdentityを維持し完全Command検査の代替にならない", () => {
  const task = attemptPlan();
  const advice: AttemptPlan = {
    ...task,
    operationMode: "workbench_advice",
    taskRole: null,
    providerInput: "synthetic",
    workspaceSourcePath: null,
    workspaceMountMode: null,
  };
  for (const plan of [
    task,
    { ...task, taskRole: "reviewer", workspaceMountMode: "read_only" },
    advice,
  ]) {
    assert.equal(isAttemptPlanValid(plan as AttemptPlan), true);
  }
  const largeInput = "x".repeat(128 * 1024 + 1);
  assert.equal(
    isAttemptPlanValid({ ...task, providerInput: largeInput }),
    true,
  );
  assert.equal(
    isAttemptPlanValid({ ...advice, providerInput: largeInput }),
    true,
  );
  assert.equal(isAttemptPlanValid({ ...task, providerInput: null }), false);
  for (const overrides of [
    { executionSelection: { ...task.executionSelection, provider: "codex" } },
    { stableLogicalHomeBindingHash: "bad" },
    {
      executionSelection: {
        ...task.executionSelection,
        configIdentity: "a".repeat(64),
      },
    },
  ])
    assert.equal(
      isAttemptPlanValid({
        ...task,
        ...overrides,
      } as unknown as AttemptPlan),
      false,
    );
  assert.equal(
    isAttemptPlanValid({ ...task, workspaceMountMode: "read_only" }),
    false,
  );
  assert.equal(isAttemptPlanValid({ ...advice, taskRole: "executor" }), false);
  assert.equal(resolveValidatedPlan(task, "C:/synthetic/tmp"), null);
});

/**
 * 共通基本検査と追加の完全照合を、現行の構成だけで確認する。
 * @responsibility 正規Builderへの用途別入力と構成前の拒否条件を維持する。
 * @trace ERB-UT-023
 * @precondition 正規Builderと固定構成だけを使う。
 * @stimulus 三用途・二役割の正例、基本形変異とbyte・Path・Hash・Command変異。
 * @observation 用途別の構成取得可否。
 * @oracle 正例だけ構成を取得できる。発行前拒否は現行の開始境界試験で観測する。
 * @cleanup N/A: ファイル書込み・Process・AI・Docker要求なし。
 * @boundary ERB-UT-023=N/A: 型・合成値・有限依存の検査。実AI・Docker・保存なし。

 */
test("共通基本検査と完全構成照合を通った計画だけが隔離構成になる", () => {
  const synthetic = attemptPlan();
  const temporary = "C:/synthetic/tmp";
  const random = { randomBytes: (size: number) => Buffer.alloc(size, 1) };
  const target = attemptTarget(synthetic, "C:/synthetic/work", temporary);
  const taskRequest = {
    kind: "attempt",
    purpose: "task",
    input: "synthetic",
    taskRole: "executor",
    taskWorkload: SYNTHETIC_TASK_WORKLOAD,
    additionalHosts: [],
  } as const;
  const protectedTarget = {
    ...target,
    workspaceProtection: SYNTHETIC_WORKSPACE_PROTECTION,
  };
  const claude = prepareFixtureAttempt(random, {
    ...taskRequest,
    selection: synthetic.executionSelection,
    target: protectedTarget,
  });
  const codex = prepareFixtureAttempt(random, {
    ...taskRequest,
    selection: {
      provider: "codex",
      modelIdentifier: "gpt-5.5",
      identifierKind: "exact",
      reasoningEffort: "low",
      purpose: "task",
    },
    target: { ...protectedTarget, provider: "codex" },
  });
  assert.ok(claude);
  assert.ok(codex);
  /**
   * 合成Attemptから製品の技術構成を解決できることを確認する。
   * @responsibility 合成Attemptが製品の構成解決を通ることを確認する。
   * @trace ERB-UT-023
   * @precondition 合成Planと固定の所在・IDを使用する。
   * @stimulus 既存の構成解決を呼ぶ。
   * @observation 構成の取得可否。
   * @oracle 構成を解決できる計画だけを後続の検査へ渡す。Docker argvの照合はDocker Isolationの試験が所有する。
   * @cleanup N/A: 計画を構築するだけで実行しない。
   * @boundary ERB-UT-023=N/A: 型・合成値・有限依存の検査。実AI・Docker・保存なし。
   */
  function withConfiguration(plan: AttemptPlan): AttemptPlan {
    const configuration = resolveIsolationCommandInput(
      plan,
      temporary,
      "1".repeat(64),
    );
    assert.ok(configuration);
    return plan;
  }
  const task = withConfiguration(codex);
  const reviewer = withConfiguration({
    ...task,
    taskRole: "reviewer",
    workspaceMountMode: "read_only",
  });
  const { workspaceProtection: _protection, ...claudeWithoutProtection } =
    claude;
  const adviceBase: AttemptPlan = {
    ...claudeWithoutProtection,
    operationMode: "workbench_advice",
    executionSelection: { ...claude.executionSelection, purpose: "advice" },
    taskRole: null,
    providerInput: "synthetic",
    adviceAllowedReferences: ["synthetic-reference"],
    workspaceSourcePath: null,
    workspaceMountMode: null,
  };
  const adviceExecution = resolveProviderExecution(adviceBase);
  assert.ok(adviceExecution);
  const advice = withConfiguration(adviceBase);
  for (const plan of [claude, task, reviewer, advice]) {
    assert.equal(isAttemptPlanValid(plan), true);
    assert.ok(resolveValidatedPlan(plan, temporary));
  }
  const basicFailures: AttemptPlan[] = [
    { ...claude, operationId: "bad" },
    { ...claude, provider: "codex" },
    { ...claude, subscriptionOffering: "chatgpt_subscription_oauth" },
    { ...claude, providerHomeIdentityHash: "bad" },
    { ...claude, stableLogicalHomeBindingHash: "bad" },
    { ...task, workspaceMountMode: "read_only" },
  ];
  for (const plan of basicFailures) {
    assert.equal(isAttemptPlanValid(plan), false);
    assert.equal(resolveValidatedPlan(plan, temporary), null);
  }
  const largeInput = withConfiguration({
    ...task,
    providerInput: "x".repeat(128 * 1024 + 1),
  });
  assert.ok(resolveValidatedPlan(largeInput, temporary));
  // 書込み可能な実行役は、Directでも`.git`・`.crdd`の保護が無ければ構成しない。
  const { workspaceProtection: _taskProtection, ...unprotectedTask } = task;
  assert.equal(isAttemptPlanValid(unprotectedTask), true);
  for (const plan of [
    unprotectedTask,
    { ...task, workspaceSourcePath: "C:/synthetic,bad" },
    { ...claude, providerHomeSourcePath: "" },
    { ...claude, providerHomeSourcePath: "C:/synthetic\nbad" },
  ]) {
    assert.equal(resolveValidatedPlan(plan, temporary), null);
  }
});

/**
 * 上位へCommandを返さず、確定入力から従来と同じ助言構成を作る。
 * @responsibility 両Providerのargv・Image・通信境界と不正選定拒否を維持する。
 * @trace ERB-UT-023
 * @precondition 両Provider・三推論強度・Policy有無の合成入力。
 * @stimulus 既存Adapterの正規仕様とExecutor内部構成を比較する。
 * @observation Provider argv、固定Digest、Policy、Workspace非共有、不正入力拒否。
 * @oracle 12構成で同じ技術条件、Commandや専用Hashは上位入力に不要。
 * @cleanup N/A: 値構築だけ。実AI・Dockerなし。
 * @boundary 確定要求→Executor内部→Adapter／DI。

 */
test("助言の内部構築は両Providerの既存技術条件を維持する", () => {
  const base = attemptPlan();
  for (const provider of ["codex", "claude"] as const)
    for (const reasoningEffort of ["low", "medium", "high"] as const) {
      const chosen = resolveModelSelection({
        provider,
        modelIdentifier: provider === "codex" ? "gpt-5.6-sol" : "opus",
        reasoningEffort,
        purpose: "advice",
      });
      assert.equal(chosen.status, "resolved");
      if (chosen.status !== "resolved") throw Error("fixture");
      const selection = {
        provider,
        modelIdentifier: chosen.value.modelIdentifier,
        identifierKind: chosen.value.identifierKind,
        reasoningEffort,
        purpose: "advice" as const,
      };
      const expected = planExecution(
        {
          provider,
          purpose: "advice",
          modelSelection: {
            provider,
            modelIdentifier: selection.modelIdentifier,
            identifierKind: selection.identifierKind,
            reasoningEffort,
          },
          allowedReferences: ["synthetic-reference"],
        },
        provider === "codex"
          ? describeIsolationConfiguration("codex").locations.alternate
          : describeIsolationConfiguration(provider).locations.primary,
      );
      assert.equal(expected.status, "ready");
      if (expected.status !== "ready") throw Error("fixture");
      for (const additionalHosts of [null, Object.freeze([] as string[])]) {
        const request: AttemptRequest = {
          kind: "attempt",
          purpose: "advice" as const,
          input: "synthetic",
          additionalHosts,
          allowedReferences: ["ref"],
          selection,
          target: {
            ...attemptTarget(base, "C:/synthetic/work", "C:/synthetic/tmp"),
            provider,
          },
        };
        const plan = prepareFixtureAttempt(
          { randomBytes: (size) => Buffer.alloc(size, 1) },
          request,
        );
        assert.ok(plan);
        assert.equal("adviceCommandHash" in plan, false);
        assert.equal(plan.workspaceSourcePath, null);
        assert.equal(plan.workspaceMountMode, null);
        assert.deepEqual(plan.additionalHosts, additionalHosts);
        const random = { randomBytes: (size: number) => Buffer.alloc(size, 1) };
        assert.equal(
          prepareFixtureAttempt(random, {
            ...request,
            command: {},
            commandHash: "a".repeat(64),
          } as unknown as AttemptRequest),
          null,
        );
        assert.equal(request.purpose, "advice");
        if (request.purpose !== "advice") assert.fail();
        const { additionalHosts: omitted, ...legacyRequest } = request;
        void omitted;
        assert.equal(
          prepareFixtureAttempt(random, legacyRequest as AttemptRequest),
          null,
        );

        if (additionalHosts) {
          const mutable = [...additionalHosts];
          const captured = prepareFixtureAttempt(random, {
            ...request,
            additionalHosts: mutable,
          });
          assert.ok(captured);
          mutable.push("later.example");
          assert.deepEqual(captured.additionalHosts, additionalHosts);
        }
        const assets = describeIsolationConfiguration(provider).assets;
        assert.equal(
          plan.providerImageDigest,
          provider === "codex"
            ? describeIsolationConfiguration("codex").assets.alternateIdentity
                .fixedImageDigest
            : assets.fixedImageDigest,
        );
        const providerResource = plan.isolationRequest.resources.find(
          (resource) => resource.key === "create_provider",
        );
        assert.ok(providerResource?.kind === "container");
        assert.deepEqual(providerResource.argv, expected.plan.argv);
        const changes: readonly Record<string, unknown>[] = [
          { purpose: "task" },
          { provider: "unsupported" },
          { modelIdentifier: "unsupported" },
          {
            identifierKind:
              chosen.value.identifierKind === "alias" ? "exact" : "alias",
          },
          { reasoningEffort: "unsupported" },
        ];
        for (const change of changes)
          assert.equal(
            prepareFixtureAttempt(
              { randomBytes: (size) => Buffer.alloc(size, 1) },
              {
                ...request,
                selection: { ...selection, ...change } as typeof selection,
              },
            ),
            null,
          );
      }
    }
});
