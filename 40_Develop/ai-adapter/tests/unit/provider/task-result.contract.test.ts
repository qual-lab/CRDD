/**
 * Provider共通のTask応答内容Ownerが閉形式を検査する。
 * @packageDocumentation
 * @responsibility 編集Pathとレビュー判断・所見の相関を反証する。
 * @trace ERB-UT-023
 * @trace ERB-UT-016
 * @trace ERB-UT-032
 * @trace RCM-UT-016
 * @trace ERB-IT-004
 * @level UT
 * @scope 合成値のみ。AI・Docker・保存なし。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  type ExecutionPlan,
  getAuthenticationDefinition,
  parseProviderResult,
  planExecution,
} from "../../../src/index.ts";
import {
  type ProviderEnvelopeInput,
  extractProviderResult,
  parseExecutionContent,
  parseTaskContent,
} from "../../../src/provider/result.ts";
import { inspectTaskResultContent } from "../../../src/provider/task-result.ts";
import { evaluateProviderAuthentication } from "../../../src/authentication/result.ts";
import { evaluateProviderTaskScope } from "../../../src/provider/plan.ts";

/**
 * Reviewerは役割だけで読取り専用のWorkspaceを調べる。
 * @responsibility Reviewerの読取り権限とExecutorの既存権限を検証する。
 * @trace ERB-UT-023
 * @precondition 合成のTask計画入力だけを使用する。
 * @stimulus ProviderごとにReviewerとExecutorを計画し、旧追加指定を試す。
 * @observation 生成した引数・構成分類と拒否結果。
 * @oracle Reviewerは追加指定なしで読取りだけを使い、通信と承認の境界を拡張しない。
 * @cleanup N/A: 純粋値のみ。
 * @boundary CLI計画。実Provider・Sandbox実効性は対象外。
 */
test("Reviewerは役割だけで読取りWorkspaceを調べるCLI計画を得る", () => {
  for (const provider of ["codex", "claude"] as const) {
    const taskInput = {
      provider,
      mode: "isolated_task",
      effort: "low",
      taskRole: "reviewer",
      ...(provider === "claude"
        ? {
            taskWorkload: {
              readPathCount: 0,
              allowedPathCount: 1,
              acceptanceCriterionCount: 1,
              remediationFindingCount: 0,
            },
          }
        : {}),
    };
    const request = {
      provider,
      purpose: "task" as const,
      modelSelection: {
        provider,
        modelIdentifier: provider === "codex" ? "gpt-5.5" : "opus",
        identifierKind:
          provider === "codex" ? ("exact" as const) : ("alias" as const),
        reasoningEffort: "low" as const,
      },
    };
    const review = planExecution({ ...request, input: taskInput });
    const executor = planExecution({
      ...request,
      input: { ...taskInput, taskRole: "executor" },
    });
    assert.equal(review.status, "ready");
    assert.equal(executor.status, "ready");
    const summary = "Synthetic review summary.";
    const content = { decision: "approved", summary, findings: [] };
    const output = {
      exitCode: 0,
      stderr: "",
      stdout:
        provider === "claude"
          ? JSON.stringify({
              type: "result",
              subtype: "success",
              is_error: false,
              num_turns: 1,
              total_cost_usd: 0,
              result: JSON.stringify(content),
            })
          : JSON.stringify(content),
    };
    const parsed = parseProviderResult(review, output);
    assert.equal(parsed.status, "confirmed");
    assert.equal(Object.hasOwn(parsed, "reviewSummary"), false);
    assert.equal(JSON.stringify(parsed).includes(summary), false);
    assert.equal(
      JSON.stringify(parsed.normalizedResult).includes(summary),
      false,
    );
    const retained = parseProviderResult(review, output, "with_summary");
    assert.equal(retained.status, "confirmed");
    const { reviewSummary, ...rest } = retained;
    assert.equal(reviewSummary, summary);
    assert.deepEqual(rest, parsed);
    for (const rejected of [
      parseProviderResult(executor, output, "with_summary"),
      parseProviderResult(review, { ...output, exitCode: 1 }, "with_summary"),
    ]) {
      assert.equal(rejected.status, "blocked");
      assert.equal(Object.hasOwn(rejected, "reviewSummary"), false);
      assert.equal(JSON.stringify(rejected).includes(summary), false);
    }
    assert.equal(executor.plan.reviewerFilesystemOrShellToolAllowed, false);
    assert.equal(review.plan.reviewerFilesystemOrShellToolAllowed, true);
    assert.equal(review.plan.reviewerInput, "read_only_workspace");
    assert.equal(review.plan.commandNetworkAccessAllowed, false);
    assert.equal(review.plan.mcpAllowed, false);
    const argv = review.plan.argv;
    if (review.plan.provider === "codex") {
      assert.equal(argv.includes("--sandbox"), false);
      assert.equal(argv.includes("--approve-for-me"), false);
      assert.equal(argv.includes("features.shell_tool=true"), true);
      assert.equal(argv.includes("features.unified_exec=false"), true);
      assert.equal(argv.includes('approval_policy="never"'), true);
      assert.equal(
        argv.includes('default_permissions="crdd-workspace-reviewer"'),
        true,
      );
      const filesystem = argv.find((value) =>
        value.startsWith("permissions.crdd-workspace-reviewer.filesystem="),
      );
      assert.ok(filesystem);
      assert.match(filesystem, /":root"="deny"/u);
      assert.match(filesystem, /":workspace_roots"=\{"\."="read"\}/u);
      assert.match(filesystem, /"\/provider-home"="deny"/u);
      // 操作の一時領域/tmpは、Reviewerのコマンドからも読み書きでき、TMPDIRも同じ場所にする。
      for (const plan of [review.plan, executor.plan]) {
        assert.ok(
          plan.argv.some(
            (value) =>
              value.startsWith("permissions.") &&
              value.endsWith(',"/tmp"="write"}'),
          ),
        );
        assert.equal(
          plan.argv.includes('shell_environment_policy.set={TMPDIR="/tmp"}'),
          true,
        );
      }
      assert.equal(
        argv.includes(
          "permissions.crdd-workspace-reviewer.network.enabled=false",
        ),
        true,
      );
      assert.equal(review.plan.boundary.sandboxModeConfigured, "read_only");
      assert.equal(executor.plan.argv.includes("--approve-for-me"), true);
      assert.equal(
        executor.plan.argv.includes("features.unified_exec=true"),
        true,
      );
    } else {
      assert.equal(review.plan.taskWorkload.readPathCount, 0);
      const withAdditionalRead = planExecution({
        ...request,
        input: {
          ...taskInput,
          taskWorkload: { ...review.plan.taskWorkload, readPathCount: 1 },
        },
      });
      assert.equal(withAdditionalRead.status, "ready");
      assert.equal(withAdditionalRead.plan.provider, "claude");
      assert.equal(
        withAdditionalRead.plan.maximumTurns,
        review.plan.maximumTurns + 1,
      );
      const withAdditionalBudget = [...argv];
      const budget = withAdditionalBudget.indexOf("--max-turns");
      assert.ok(budget >= 0);
      withAdditionalBudget[budget + 1] = String(
        withAdditionalRead.plan.maximumTurns,
      );
      assert.deepEqual(withAdditionalRead.plan.argv, withAdditionalBudget);
      assert.deepEqual(
        withAdditionalRead.plan.environment,
        review.plan.environment,
      );
      assert.equal(argv[argv.indexOf("--tools") + 1], "Read,Glob,Grep");
      assert.equal(argv[argv.indexOf("--permission-mode") + 1], "dontAsk");
      assert.match(
        argv[argv.indexOf("--disallowedTools") + 1] ?? "",
        /\bBash\b/u,
      );
      assert.equal(review.plan.shellAllowed, false);
      assert.equal(review.plan.shellExecution, "not_allowed");
      // 実行役のBashは事前許可せず、すべて固定の隔離シェル内で実行される。
      assert.equal(
        executor.plan.argv.includes("Read,Glob,Grep,Edit,Write,Bash"),
        true,
      );
      assert.equal(executor.plan.argv.includes("--allowedTools"), false);
      assert.ok(executor.plan.provider === "claude");
      assert.equal(executor.plan.shellAllowed, true);
      assert.equal(
        executor.plan.shellExecution,
        "crdd_isolation_shell_required",
      );
      assert.equal(
        executor.plan.environment.CLAUDE_CODE_SHELL_PREFIX,
        "/opt/crdd/sandbox/claude-shell",
      );
    }
    for (const input of [
      { ...taskInput, taskRole: "executor", workspaceReview: true },
      { ...taskInput, workspaceReview: true },
    ])
      assert.equal(planExecution({ ...request, input }).status, "blocked");
  }
});

/**
 * Claudeの入力件数と実行Turn予算を分離する。
 * @responsibility 旧件数だけの拒否を撤去し、硬いTurn上限と入力文法を維持する。
 * @trace ERB-UT-023
 * @precondition 合成作業量を使いProviderは起動しない。
 * @stimulus 16／17条件、旧64件超、負・小数・危険整数を評価する。
 * @observation 予算値とinvalid／split_requiredの区別。
 * @oracle 17条件は10Turn、実行予算超過は拒否、不正文法も拒否する。
 * @cleanup N/A: 純粋値のみ。
 * @boundary 共通Task計画の内部予算評価。
 */
test("Claudeは旧件数でなくTurn予算と安全整数で作業量を評価する", () => {
  const base = {
    readPathCount: 1,
    allowedPathCount: 1,
    acceptanceCriterionCount: 16,
    remediationFindingCount: 0,
  };
  const noReadPaths = { ...base, readPathCount: 0 };
  const editor = evaluateProviderTaskScope("claude", "executor", noReadPaths);
  assert.equal(editor.status, "candidate");
  if (editor.status === "candidate") assert.equal(editor.maximumTurns, 8);
  const review = evaluateProviderTaskScope("claude", "reviewer", noReadPaths);
  assert.equal(review.status, "candidate");
  for (const [count, turns] of [
    [16, 9],
    [17, 10],
  ] as const) {
    const result = evaluateProviderTaskScope("claude", "executor", {
      ...base,
      acceptanceCriterionCount: count,
    });
    assert.equal(result.status, "candidate");
    if (result.status === "candidate") {
      assert.equal(result.maximumTurns, turns);
      assert.equal(result.hardMaximumTurns, 16);
    }
  }
  for (const key of Object.keys(base)) {
    const large = evaluateProviderTaskScope("claude", "executor", {
      ...base,
      [key]: 65,
    });
    assert.equal(large.status, "blocked");
    if (large.status === "blocked")
      assert.equal(large.reason, "claude_task_workload_split_required");
    for (const invalid of [-1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
      const result = evaluateProviderTaskScope("claude", "executor", {
        ...base,
        [key]: invalid,
      });
      assert.equal(result.status, "blocked");
      if (result.status === "blocked")
        assert.equal(result.reason, "claude_task_workload_invalid");
    }
  }
  assert.equal(
    evaluateProviderTaskScope("claude", "executor", { ...base, extra: 1 })
      .status,
    "blocked",
  );
});

/**
 * 実行役は完了できなかったことを失敗として報告でき、理由の本文は明示した処理へだけ渡す。
 * @responsibility 実行役の失敗報告の受理、本文の分離、不正な状態の拒否を両Providerで確認する。
 * @trace ERB-UT-023
 * @precondition 合成の計画と結果だけを使う。
 * @stimulus 両Providerの実行役計画へ、失敗・完了・未知の状態の結果を渡す。
 * @observation 正規化結果、要約の有無と固定拒否。
 * @oracle 失敗はstatus failedとして受理し、理由の本文は要約の明示指定がある場合だけ返す。完了・拒否には付けない。
 * @cleanup N/A: 外部Effectなし。
 * @boundary Provider応答→共通Task内容。実AI・保存は対象外。
 */
test("実行役の失敗報告は理由の本文を通常の結果から外して受理する", () => {
  const reason = "Synthetic failure: the shell sandbox could not start.";
  for (const provider of ["codex", "claude"] as const) {
    const executor = planExecution({
      provider,
      purpose: "task",
      modelSelection: {
        provider,
        modelIdentifier: provider === "codex" ? "gpt-5.5" : "opus",
        identifierKind: provider === "codex" ? "exact" : "alias",
        reasoningEffort: "low",
      },
      input: {
        provider,
        mode: "isolated_task",
        effort: "low",
        taskRole: "executor",
        ...(provider === "claude"
          ? {
              taskWorkload: {
                readPathCount: 0,
                allowedPathCount: 1,
                acceptanceCriterionCount: 1,
                remediationFindingCount: 0,
              },
            }
          : {}),
      },
    });
    assert.equal(executor.status, "ready");
    const output = (content: object) => ({
      exitCode: 0,
      stderr: "",
      stdout:
        provider === "claude"
          ? JSON.stringify({
              type: "result",
              subtype: "success",
              is_error: false,
              num_turns: 1,
              total_cost_usd: 0,
              result: "",
              structured_output: content,
            })
          : JSON.stringify(content),
    });
    const failed = output({
      status: "failed",
      summary: reason,
      changedPaths: [],
      verification: [],
    });
    const parsed = parseProviderResult(executor, failed);
    assert.equal(parsed.status, "confirmed");
    assert.deepEqual(parsed.normalizedResult, {
      status: "failed",
      changedPaths: [],
      verificationCount: 0,
    });
    assert.equal(JSON.stringify(parsed).includes(reason), false);
    const retained = parseProviderResult(executor, failed, "with_summary");
    assert.equal(retained.status, "confirmed");
    const { failureSummary, ...rest } = retained as typeof retained & {
      failureSummary?: string;
    };
    assert.equal(failureSummary, reason);
    assert.equal(Object.hasOwn(retained, "reviewSummary"), false);
    assert.deepEqual(rest, parsed);
    const completed = parseProviderResult(
      executor,
      output({
        status: "completed",
        summary: reason,
        changedPaths: [],
        verification: [],
      }),
      "with_summary",
    );
    assert.equal(completed.status, "confirmed");
    assert.equal(Object.hasOwn(completed, "failureSummary"), false);
    assert.equal(JSON.stringify(completed).includes(reason), false);
    for (const status of ["partial", "FAILED", null]) {
      const rejected: Readonly<{ status: string }> = parseProviderResult(
        executor,
        output({ status, summary: reason, changedPaths: [], verification: [] }),
        "with_summary",
      );
      assert.equal(rejected.status, "blocked");
      assert.equal(JSON.stringify(rejected).includes(reason), false);
    }
    const blankReason = parseProviderResult(
      executor,
      output({
        status: "failed",
        summary: " ",
        changedPaths: [],
        verification: [],
      }),
      "with_summary",
    );
    assert.equal(blankReason.status, "blocked");
  }
});

/**
 * 受領済みTask内容を独自容量・件数で再拒否しない。
 * @responsibility Provider包装と共通Parserで同じ正常内容を保持する。
 * @trace ERB-UT-023
 * @precondition 大きい合成JSONと固定作業量だけを使う。
 * @stimulus 1001Path、33検証、65所見、長い本文、17番以上の基準、4097eventを与える。
 * @observation 両Provider経路の結果・Hashと不正対照の拒否。
 * @oracle 容量は拒否条件にせずSchema・Path・安全整数・判断相関を維持する。
 * @cleanup N/A: 外部Processなし。
 * @boundary Provider包装の文字列→共通Task内容。
 */
test("Task結果は旧容量と件数を超えても両Providerで内容を検査する", () => {
  const longPath = `src/${"part/".repeat(210)}file.ts`;
  const editing = {
    status: "completed",
    summary: "要約".repeat(8193),
    changedPaths: Array.from(
      { length: 1001 },
      (_, index) => `src/file-${index}.ts`,
    ).concat(longPath),
    verification: Array.from(
      { length: 33 },
      (_, index) => `${index}:${"検証".repeat(1025)}`,
    ),
  };
  const finding = {
    severity: "high",
    path: longPath,
    category: "implementation_defect",
    criterionNumber: 17,
    message: "所見".repeat(4097),
  };
  const review = {
    decision: "changes_requested",
    summary: editing.summary,
    findings: Array.from({ length: 65 }, (_, index) => ({
      ...finding,
      criterionNumber: index + 17,
    })),
  };
  const workload = {
    readPathCount: 1,
    allowedPathCount: 1,
    acceptanceCriterionCount: 1,
    remediationFindingCount: 0,
  };
  for (const [role, content] of [
    ["executor", editing],
    ["reviewer", review],
  ] as const) {
    for (const provider of ["codex", "claude"] as const) {
      const raw =
        provider === "claude"
          ? JSON.stringify({
              type: "result",
              subtype: "success",
              is_error: false,
              num_turns: 1,
              total_cost_usd: 0,
              ...(role === "executor"
                ? { structured_output: content }
                : { result: JSON.stringify(content) }),
            })
          : [
              ...Array.from({ length: 4097 }, () => ({
                type: "thread.started",
                thread_id: "synthetic",
              })),
              {
                type: "item.completed",
                item: { type: "agent_message", text: JSON.stringify(content) },
              },
              { type: "turn.completed" },
            ]
              .map((event) => JSON.stringify(event))
              .join("\n");
      assert.ok(Buffer.byteLength(raw) > 65536);
      const parsed = parseTaskContent(provider, role, "medium", raw, workload);
      assert.equal(parsed.status, "confirmed", `${provider}:${role}`);
      assert.ok(parsed.normalizedResult);
      assert.equal(
        "reviewSummary" in parsed ? parsed.reviewSummary : undefined,
        role === "reviewer" ? review.summary : undefined,
      );
      if (role === "reviewer")
        assert.equal(Object.hasOwn(parsed.normalizedResult, "summary"), false);
    }
  }
  for (const criterionNumber of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1])
    assert.equal(
      inspectTaskResultContent(
        { ...review, findings: [{ ...finding, criterionNumber }] },
        "reviewer",
      ).normalizedResult,
      null,
    );
  assert.ok(
    inspectTaskResultContent(
      {
        ...review,
        findings: [{ ...finding, criterionNumber: Number.MAX_SAFE_INTEGER }],
      },
      "reviewer",
    ).normalizedResult,
  );
  assert.equal(
    inspectTaskResultContent(
      { ...editing, changedPaths: ["../outside"] },
      "executor",
    ).normalizedResult,
    null,
  );
  assert.equal(
    inspectTaskResultContent({ ...review, decision: "approved" }, "reviewer")
      .normalizedResult,
    null,
  );
  for (const name of [
    "codex-executor-result.json",
    "codex-reviewer-result.json",
  ]) {
    const schema = JSON.parse(
      fs.readFileSync(
        new URL(`../../../src/codex/${name}`, import.meta.url),
        "utf8",
      ),
    );
    const serialized = JSON.stringify(schema);
    assert.equal(/"max(?:Items|Length)"/u.test(serialized), false);
    assert.equal(serialized.includes('"maximum":16'), false);
    assert.equal(schema.additionalProperties, false);
  }
});

/**
 * 作業量の解析条件は元計画から取得し、contextへ二重保持しない。
 * @trace ERB-UT-023
 * @precondition 合成のClaude計画と結果だけ。
 * @stimulus 元計画、JSONコピー、context差替え、作業量欠測・不正を渡す。
 * @observation 内容受理と固定拒否、計画由来のTurn診断。
 * @oracle 原本管理なしで相関を保ち、報告Turn数を実行上限で拒否しない。
 * @cleanup N/A: 外部Effectなし。
 */
test("公開解析はTaskの役割・Effortと元計画の作業量を使用する", () => {
  const plan = planExecution({
    provider: "claude",
    purpose: "task",
    modelSelection: {
      provider: "claude",
      modelIdentifier: "opus",
      identifierKind: "alias",
      reasoningEffort: "medium",
    },
    input: {
      provider: "claude",
      mode: "isolated_task",
      taskRole: "executor",
      effort: "medium",
      taskWorkload: {
        readPathCount: 1,
        allowedPathCount: 1,
        acceptanceCriterionCount: 1,
        remediationFindingCount: 0,
      },
    },
  });
  assert.equal(plan.status, "ready");
  if (plan.status !== "ready") throw Error("fixture_plan_blocked");
  const schemaIndex = plan.plan.argv.indexOf("--json-schema");
  assert.ok(schemaIndex >= 0);
  assert.equal(
    /"max(?:Items|Length)"/u.test(plan.plan.argv[schemaIndex + 1] ?? ""),
    false,
  );
  assert.equal(Object.hasOwn(plan.plan.resultContext, "taskWorkload"), false);
  const observation = {
    exitCode: 0,
    stderr: "",
    stdout: JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      num_turns: 99,
      total_cost_usd: 0,
      structured_output: {
        status: "completed",
        summary: "Synthetic.",
        changedPaths: [],
        verification: [],
      },
    }),
  };
  const result = parseProviderResult(plan, observation);
  assert.equal(result.status, "confirmed");
  assert.equal(
    result.providerTurnObservation?.requestedMaximumTurns,
    plan.plan.maximumTurns,
  );
  assert.equal(result.providerTurnObservation?.providerReportedTurns, 99);
  assert.deepEqual(
    parseProviderResult(
      JSON.parse(JSON.stringify(plan)) as ExecutionPlan<"claude", "task">,
      observation,
    ),
    result,
  );
  for (const change of [
    { taskRole: "reviewer" },
    { selectedEffort: "high" },
    { taskWorkload: plan.plan.taskWorkload },
  ]) {
    const modified = {
      ...plan,
      plan: {
        ...plan.plan,
        resultContext: { ...plan.plan.resultContext, ...change },
      },
    } as ExecutionPlan<"claude", "task">;
    assert.equal(parseProviderResult(modified, observation).status, "blocked");
  }
  for (const taskWorkload of [undefined, null, { readPathCount: 0 }]) {
    const modified = {
      ...plan,
      plan: { ...plan.plan, taskWorkload },
    } as ExecutionPlan<"claude", "task">;
    assert.equal(parseProviderResult(modified, observation).status, "blocked");
  }
});

/**
 * 公開解析は内容検査までを完了し、Provider搬送値を返さない。
 * @trace ERB-UT-023
 * @precondition 合成のCodex JSONLとClaude JSON Envelope。
 * @stimulus 編集・助言と誤った用途fieldを渡す。
 * @observation 型付き内容と拒否、外側の観測を確認する。
 * @oracle 内容に観測やAuthorityが混入しない。
 * @cleanup N/A: メモリ内の解析のみ。
 */
test("公開Provider解析は用途別内容まで検査し搬送だけの部分成功を返さない", async () => {
  const { parseExecutionContent: parseProviderResult } = await import(
    "../../../src/provider/result.ts"
  );
  const raw = JSON.stringify({
    type: "result",
    subtype: "success",
    is_error: false,
    num_turns: 1,
    total_cost_usd: 0,
    structured_output: {
      status: "completed",
      summary: "Synthetic.",
      changedPaths: [],
      verification: [],
    },
  });
  const task = parseProviderResult({
    provider: "claude",
    purpose: "task",
    taskRole: "executor",
    selectedEffort: "medium",
    taskWorkload: {
      readPathCount: 1,
      allowedPathCount: 1,
      acceptanceCriterionCount: 1,
      remediationFindingCount: 0,
    },
    raw,
  });
  assert.equal(task.status, "confirmed");
  assert.deepEqual(task.normalizedResult, {
    status: "completed",
    changedPaths: [],
    verificationCount: 0,
  });
  assert.equal(
    "providerTurnObservation" in (task.normalizedResult ?? {}),
    false,
  );
  assert.equal("remediationCapability" in (task.normalizedResult ?? {}), false);
  const advice = parseProviderResult({
    provider: "claude",
    purpose: "advice",
    allowedReferences: ["synthetic"],
    raw: JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      num_turns: 1,
      total_cost_usd: 0,
      structured_output: {
        status: "completed",
        facts: [{ text: "Synthetic.", references: ["synthetic"] }],
        sharedAnalysis: [],
        additionalInferences: [],
        nextOptions: [],
      },
    }),
  });
  assert.equal(advice.status, "confirmed");
  for (const candidate of [
    { provider: "claude", purpose: "probe", raw: "{}", allowedReferences: [] },
    { provider: "codex", purpose: "advice", raw: "{}" },
    {
      provider: "claude",
      purpose: "task",
      raw,
      taskRole: "executor",
      selectedEffort: "medium",
      allowedReferences: [],
    },
  ]) {
    const rejected = parseProviderResult(
      candidate as Parameters<typeof parseProviderResult>[0],
    );
    assert.equal(rejected.status, "blocked");
    assert.equal(rejected.normalizedResult, null);
  }
});

/**
 * 編集・レビューの内容と未知値を検査する。
 * @responsibility 正規値と拒否理由をProvider Envelopeから独立に固定する。
 * @trace ERB-UT-023
 * @precondition 合成内容とgetter反例を使用する。
 * @stimulus 不正Path・field・decision・件数と動的値を渡す。
 * @observation 内容有無、固定理由とgetter呼出し数。
 * @oracle 成功時だけ正規値を返し、未信頼動的値を評価しない。
 * @cleanup N/A: 外部資源なし。
 * @boundary 解析済み値とAI Adapterの応答内容。
 */
test("Task内容は役割別の閉形式・Path・所見相関を維持し、動的値を拒否する", () => {
  const editing = {
    status: "completed",
    summary: "Synthetic",
    changedPaths: ["source.ts"],
    verification: ["checked"],
  };
  assert.ok(inspectTaskResultContent(editing, "executor").normalizedResult);
  for (const changedPaths of [
    ["../outside"],
    ["source.ts", "SOURCE.ts"],
    new Array(1001).fill("x"),
  ])
    assert.equal(
      inspectTaskResultContent({ ...editing, changedPaths }, "executor")
        .normalizedResult,
      null,
    );
  assert.equal(
    inspectTaskResultContent({ ...editing, extra: true }, "executor")
      .normalizedResult,
    null,
  );
  const finding = {
    severity: "medium",
    path: "source.ts",
    category: "implementation_defect",
    criterionNumber: 1,
    message: "Synthetic",
  };
  const review = {
    decision: "changes_requested",
    summary: "Synthetic",
    findings: [finding],
  };
  const result = inspectTaskResultContent(review, "reviewer");
  assert.ok(result.normalizedResult);
  assert.equal("findings" in result.normalizedResult, false);
  assert.equal("remediationCapability" in result.normalizedResult, false);
  for (const candidate of [
    { ...review, decision: "approved" },
    { ...review, findings: [] },
    { ...review, findings: [{ ...finding, criterionNumber: 0 }] },
  ])
    assert.equal(
      inspectTaskResultContent(candidate, "reviewer").normalizedResult,
      null,
    );
  let calls = 0;
  const dynamic = Object.defineProperty({ ...finding }, "message", {
    get() {
      calls++;
      return "injected";
    },
  });
  assert.equal(
    inspectTaskResultContent({ ...review, findings: [dynamic] }, "reviewer")
      .normalizedResult,
    null,
  );
  assert.equal(
    inspectTaskResultContent(
      new Proxy(review, {
        ownKeys() {
          calls++;
          throw Error();
        },
      }),
      "reviewer",
    ).normalizedResult,
    null,
  );
  assert.equal(calls, 0);
});

/**
 * 公開計画で参照と固定Schemaを送信前に解決する。
 * @trace ERB-UT-023
 * @precondition 合成Model選定だけを使用する。
 * @stimulus 正規参照、空・動的参照、旧Schema入力を渡す。
 * @observation 状態・凍結配列とhook件数。
 * @oracle 不正入力は計画拒否、元配列変更は計画へ伝播しない。
 * @cleanup N/A: 値だけ。
 */
test("公開Planは許可参照を事前解決し旧Schemaと動的入力を拒否する", () => {
  const references = ["synthetic"];
  const request = {
    provider: "claude" as const,
    purpose: "advice" as const,
    modelSelection: {
      provider: "claude" as const,
      modelIdentifier: "opus",
      identifierKind: "alias" as const,
      reasoningEffort: "medium" as const,
    },
    allowedReferences: references,
  };
  const plan = planExecution(request);
  assert.equal(plan.status, "ready");
  if (plan.status !== "ready") throw Error("fixture_plan_blocked");
  references[0] = "changed";
  assert.deepEqual(plan.plan.allowedReferences, ["synthetic"]);
  assert.ok(Object.isFrozen(plan.plan.allowedReferences));
  assert.equal(
    planExecution({ ...request, allowedReferences: [] }).status,
    "blocked",
  );
  let hooks = 0;
  const dynamic = Object.defineProperty([], "0", {
    get() {
      hooks++;
      return "synthetic";
    },
    enumerable: true,
  });
  assert.equal(
    planExecution({ ...request, allowedReferences: dynamic }).status,
    "blocked",
  );
  assert.equal(
    planExecution({
      ...request,
      resultSchema: { type: "string" },
    } as unknown as import("../../../src/index.ts").ExecutionRequest).status,
    "blocked",
  );
  assert.equal(hooks, 0);
});

/**
 * 公開解析は元計画へ相関した内容だけを返す。
 * @trace ERB-UT-023
 * @trace ERB-UT-032
 * @precondition 同一Planと合成Claude出力を使用する。
 * @stimulus 正常・非0・別context・コピーPlanを渡す。
 * @observation 型付き内容と拒否理由。
 * @oracle 別用途や参照の差替えを拒否し、原本管理は追加しない。
 * @cleanup N/A: 値だけ。
 */
test("公開解析は元Planの内容と失敗を解決しcontext差替えを拒否する", () => {
  const plan = planExecution({
    provider: "claude",
    purpose: "advice",
    modelSelection: {
      provider: "claude",
      modelIdentifier: "opus",
      identifierKind: "alias",
      reasoningEffort: "medium",
    },
    allowedReferences: ["synthetic"],
  });
  assert.equal(plan.status, "ready");
  if (plan.status !== "ready") throw Error("fixture_plan_blocked");
  const observation = {
    exitCode: 0,
    stderr: "",
    stdout: JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      num_turns: 1,
      total_cost_usd: 0,
      structured_output: {
        status: "completed",
        facts: [{ text: "Synthetic.", references: ["synthetic"] }],
        sharedAnalysis: [],
        additionalInferences: [],
        nextOptions: [],
      },
    }),
  };
  assert.equal(parseProviderResult(plan, observation).status, "confirmed");
  assert.equal(
    parseProviderResult(
      JSON.parse(JSON.stringify(plan)) as ExecutionPlan,
      observation,
    ).status,
    "confirmed",
  );
  for (const change of [
    { provider: "codex" },
    { purpose: "probe" },
    { allowedReferences: ["other"] },
  ]) {
    const candidate = {
      ...plan,
      plan: {
        ...plan.plan,
        resultContext: { ...plan.plan.resultContext, ...change },
      },
    } as unknown as ExecutionPlan;
    assert.equal(parseProviderResult(candidate, observation).status, "blocked");
  }
  const failed = parseProviderResult(plan, {
    exitCode: 1,
    stderr: "",
    stdout: JSON.stringify({
      type: "result",
      subtype: "error_max_budget_usd",
      is_error: true,
    }),
  });
  assert.equal(failed.status, "blocked");
  if (failed.status === "blocked")
    assert.equal(failed.reason, "provider_operation_budget_exceeded");
  const explicitAuthenticationError = {
    stderr: "",
    stdout: JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: true,
      result: "API Error: 401 synthetic-secret",
    }),
  };
  const authenticationFailure = parseProviderResult(plan, {
    ...explicitAuthenticationError,
    exitCode: 1,
  });
  assert.equal(authenticationFailure.status, "blocked");
  if (authenticationFailure.status === "blocked")
    assert.equal(
      authenticationFailure.reason,
      "provider_authentication_expired",
    );
  assert.equal(
    JSON.stringify(authenticationFailure).includes("synthetic-secret"),
    false,
  );
  const inconsistent = parseProviderResult(plan, {
    ...explicitAuthenticationError,
    exitCode: 0,
  });
  assert.equal(inconsistent.status, "blocked");
  if (inconsistent.status === "blocked")
    assert.notEqual(inconsistent.reason, "provider_authentication_expired");
});

/**
 * 認証も同じ公開入口で終了観測を含めて解釈する。
 * @trace ERB-UT-016
 * @precondition 合成の認証JSONだけ。
 * @stimulus exit 0、null、非0、正規未ログインを渡す。
 * @observation confirmed／unknown／unconfirmed。
 * @oracle 成功文面だけでは成功としない。
 * @cleanup N/A: 値だけ。
 */
test("共通解析は認証の終了不明と正規未ログインを区別する", () => {
  const plan = getAuthenticationDefinition("claude");
  const output = {
    stdout: JSON.stringify({
      loggedIn: true,
      authMethod: "claude.ai",
      apiProvider: "firstParty",
      forcedLoginMethod: "claudeai",
      subscriptionType: "max",
    }),
    stderr: "",
    exitCode: 0,
  };
  assert.equal(parseProviderResult(plan, output).status, "confirmed");
  for (const exitCode of [null, 1, 2])
    assert.equal(
      parseProviderResult(plan, { ...output, exitCode }).status,
      "unknown",
    );
  assert.equal(
    parseProviderResult(plan, {
      stdout: JSON.stringify({ loggedIn: false }),
      stderr: "",
      exitCode: 1,
    }).status,
    "unconfirmed",
  );
});

// 以下は旧executor:unit:provider-task-structured-resultから移管した、Task応答の正規化・分類の試験。
/** Docker配置の固定値をAI Adapterの計画入力として写した試験値。配置の正本はDocker Isolationが所有する。 */
const CLAUDE_PRIMARY_EXECUTION_LOCATIONS = Object.freeze({
  commandPath: "/opt/crdd/providers/claude/2.1.332/claude",
  workingDirectory: "/work",
  providerHomeDirectory: "/provider-home",
  executorSchemaPath: "/etc/crdd/codex-executor-result-schema.json",
  reviewerSchemaPath: "/etc/crdd/codex-reviewer-result-schema.json",
  taskSettingsPath: "/etc/crdd/claude-task-settings.json",
  managedSettingsPath: "/etc/claude-code/managed-settings.json",
});

const EXECUTOR = JSON.stringify({
  status: "completed",
  summary: "Updated the isolated fixture.",
  changedPaths: ["fixture.txt"],
  verification: ["Reviewed the resulting file."],
});

const TASK_WORKLOAD = Object.freeze({
  readPathCount: 1,
  allowedPathCount: 1,
  acceptanceCriterionCount: 1,
  remediationFindingCount: 0,
});

const REVIEWER = JSON.stringify({
  decision: "changes_requested",
  summary: "One issue remains.",
  findings: [
    {
      severity: "medium",
      path: "fixture.txt",
      category: "acceptance_criterion_not_met",
      criterionNumber: 1,
      message: "Clarify the value.",
    },
  ],
});

const parseTaskExecutionContent = (
  provider: unknown,
  taskRole: unknown,
  selectedEffort: unknown,
  raw: unknown,
  taskWorkload?: unknown,
) =>
  parseExecutionContent({
    provider: provider as "codex" | "claude",
    purpose: "task",
    taskRole,
    selectedEffort,
    raw,
    taskWorkload,
  });

/**
 * normalizeFixtureTaskResultのTest準備責務を実行する。
 *
 * @responsibility normalizeFixtureTaskResultがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RCM-UT-016
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus normalizeFixtureTaskResultを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
function normalizeFixtureTaskResult(
  provider: unknown,
  role: unknown,
  effort: unknown,
  raw: unknown,
  workload: unknown = TASK_WORKLOAD,
) {
  return parseTaskExecutionContent(provider, role, effort, raw, workload);
}

/**
 * claudeのTest準備責務を実行する。
 *
 * @responsibility claudeがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RCM-UT-016
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus claudeを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
function claude(structuredOutput: unknown, overrides = {}) {
  return JSON.stringify({
    type: "result",
    subtype: "success",
    is_error: false,
    num_turns: 3,
    total_cost_usd: 0.12,
    structured_output: structuredOutput,
    ...overrides,
  });
}

/**
 * claudeReviewerのTest準備責務を実行する。
 *
 * @responsibility claudeReviewerがTest Caseへ渡す前提状態または観測値を決定論的に構築する。
 * @trace RCM-UT-016
 * @precondition 呼出し元Test Caseが必要な入力を渡す。
 * @stimulus claudeReviewerを呼び出す。
 * @observation 返却値、生成fixtureまたは観測値を取得する。
 * @oracle 呼出し元Test Caseが期待条件を判定できる形で結果を返す。
 * @cleanup 呼出し元Test Caseまたは登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
function claudeReviewer(result: unknown, overrides = {}) {
  return JSON.stringify({
    type: "result",
    subtype: "success",
    is_error: false,
    num_turns: 3,
    total_cost_usd: 0.12,
    result: typeof result === "string" ? result : JSON.stringify(result),
    ...overrides,
  });
}

/**
 * Codex ExecutorとClaude Reviewerのexact Resultを正規化するを検証する。
 *
 * @responsibility Codex ExecutorとClaude Reviewerのexact Resultを正規化するの合否判定を所有する。
 * @trace RCM-UT-016
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Codex ExecutorとClaude Reviewerのexact Resultを正規化するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
test("Codex ExecutorとClaude Reviewerのexact Resultを正規化する", () => {
  const codex = normalizeFixtureTaskResult(
    "codex",
    "executor",
    "low",
    EXECUTOR,
  );
  assert.equal(codex.status, "confirmed");
  assert.deepEqual(codex.normalizedResult, {
    status: "completed",
    changedPaths: ["fixture.txt"],
    verificationCount: 1,
  });
  const claudeResult = normalizeFixtureTaskResult(
    "claude",
    "reviewer",
    "medium",
    claudeReviewer(JSON.parse(REVIEWER)),
  );
  assert.equal(claudeResult.status, "confirmed");
  const normalized = claudeResult.normalizedResult;
  assert.ok(normalized && "decision" in normalized);
  assert.equal(normalized.decision, "changes_requested");
  assert.equal(normalized.findingCount, 1);
  assert.deepEqual(normalized.findingDiagnostics, [
    {
      severity: "medium",
      path: "fixture.txt",
      category: "acceptance_criterion_not_met",
      criterionNumber: 1,
    },
  ]);
  assert.equal("remediationCapability" in normalized, false);
  assert.deepEqual(claudeResult.providerTurnObservation, {
    provider: "claude",
    taskRole: "reviewer",
    requestedMaximumTurns: 5,
    providerReportedTurns: 3,
  });
  assert.equal(claudeResult.untrustedProviderTextReported, false);
  assert.equal(claudeResult.credentialAbsenceVerified, false);
});

/**
 * Providerが報告した使用量を、読めた項目だけ観測値として返す。
 *
 * @responsibility 使用量の読取りが受理条件を変えず、欠落・型違い・負数を未観測にすることを検証する。
 * @trace RCM-UT-016
 * @precondition Claude結果EnvelopeとCodex JSONLの合成出力だけを使う。
 * @stimulus usage・費用・所要時間の正常値、欠落、型違い、負数、非整数を含む出力を解析する。
 * @observation providerUsageObservationの有無と各項目、内容の受理結果。
 * @oracle 正しい値だけが同じ数値で入り、それ以外はnull。全項目が読めなければ観測自体がない。Codexの費用・所要時間は常にnull。
 * @cleanup N/A: 純粋値のみ。
 * @boundary 実CLIの出力形式の変化は対象外。
 */
test("Provider報告の使用量は読めた項目だけを観測値にし、受理条件を変えない", () => {
  const usageOf = (result: ReturnType<typeof normalizeFixtureTaskResult>) =>
    "providerUsageObservation" in result
      ? result.providerUsageObservation
      : undefined;
  const full = normalizeFixtureTaskResult(
    "claude",
    "executor",
    "low",
    claude(JSON.parse(EXECUTOR), {
      duration_api_ms: 4321,
      usage: {
        input_tokens: 120,
        output_tokens: 45,
        cache_read_input_tokens: 3000,
        cache_creation_input_tokens: 600,
        service_tier: "standard",
      },
    }),
  );
  assert.equal(full.status, "confirmed");
  assert.deepEqual(usageOf(full), {
    provider: "claude",
    source: "claude_result_envelope",
    inputTokens: 120,
    outputTokens: 45,
    cacheReadTokens: 3000,
    cacheWriteTokens: 600,
    costUsd: 0.12,
    providerDurationMs: 4321,
  });
  const reviewer = normalizeFixtureTaskResult(
    "claude",
    "reviewer",
    "medium",
    claudeReviewer(JSON.parse(REVIEWER), {
      usage: { input_tokens: 7, output_tokens: 8 },
    }),
  );
  assert.equal(reviewer.status, "confirmed");
  assert.deepEqual(usageOf(reviewer), {
    provider: "claude",
    source: "claude_result_envelope",
    inputTokens: 7,
    outputTokens: 8,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    costUsd: 0.12,
    providerDurationMs: null,
  });
  const invalid = normalizeFixtureTaskResult(
    "claude",
    "executor",
    "low",
    claude(JSON.parse(EXECUTOR), {
      total_cost_usd: 0,
      duration_api_ms: -1,
      usage: {
        input_tokens: "120",
        output_tokens: -1,
        cache_read_input_tokens: 1.5,
        cache_creation_input_tokens: null,
      },
    }),
  );
  assert.equal(invalid.status, "confirmed");
  assert.deepEqual(usageOf(invalid), {
    provider: "claude",
    source: "claude_result_envelope",
    inputTokens: null,
    outputTokens: null,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    costUsd: 0,
    providerDurationMs: null,
  });
  const notRecord = normalizeFixtureTaskResult(
    "claude",
    "executor",
    "low",
    claude(JSON.parse(EXECUTOR), { usage: [1, 2] }),
  );
  assert.equal(usageOf(notRecord)?.inputTokens, null);
  // 費用は既存どおり受理条件であり、使用量の読取りで緩めない。
  const missingCost = normalizeFixtureTaskResult(
    "claude",
    "executor",
    "low",
    claude(JSON.parse(EXECUTOR), {
      total_cost_usd: undefined,
      usage: { input_tokens: 1, output_tokens: 1 },
    }),
  );
  assert.equal(missingCost.status, "blocked");
  assert.equal(usageOf(missingCost), undefined);

  const codex = (turnCompleted: Record<string, unknown>) =>
    normalizeFixtureTaskResult(
      "codex",
      "executor",
      "low",
      [
        JSON.stringify({ type: "thread.started", thread_id: "thread" }),
        JSON.stringify({ type: "turn.started" }),
        JSON.stringify({
          type: "item.completed",
          item: { id: "item-1", type: "agent_message", text: EXECUTOR },
        }),
        JSON.stringify({ type: "turn.completed", ...turnCompleted }),
      ].join("\n"),
    );
  const codexFull = codex({
    usage: { input_tokens: 2400, cached_input_tokens: 2000, output_tokens: 90 },
  });
  assert.equal(codexFull.status, "confirmed");
  assert.deepEqual(usageOf(codexFull), {
    provider: "codex",
    source: "codex_turn_completed_usage",
    inputTokens: 2400,
    outputTokens: 90,
    cacheReadTokens: 2000,
    cacheWriteTokens: null,
    costUsd: null,
    providerDurationMs: null,
  });
  const codexMissing = codex({});
  assert.equal(codexMissing.status, "confirmed");
  assert.equal(usageOf(codexMissing), undefined);
  const codexInvalid = codex({
    usage: { input_tokens: -5, cached_input_tokens: "1", output_tokens: 2.5 },
  });
  assert.equal(codexInvalid.status, "confirmed");
  assert.equal(usageOf(codexInvalid), undefined);
});

/**
 * Codex JSONLは本文を公開せずTool種別と終了状態だけを投影するを検証する。
 *
 * @responsibility Codex JSONLは本文を公開せずTool種別と終了状態だけを投影するの合否判定を所有する。
 * @trace RCM-UT-016
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Codex JSONLは本文を公開せずTool種別と終了状態だけを投影するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
test("Codex JSONLは本文を公開せずTool種別と終了状態だけを投影する", () => {
  const raw = [
    JSON.stringify({ type: "thread.started", thread_id: "thread" }),
    JSON.stringify({ type: "turn.started" }),
    JSON.stringify({
      type: "item.started",
      item: { id: "item-1", type: "command_execution", status: "in_progress" },
    }),
    JSON.stringify({
      type: "item.completed",
      item: {
        id: "item-1",
        type: "command_execution",
        status: "completed",
        exit_code: 0,
      },
    }),
    JSON.stringify({
      type: "item.started",
      item: { id: "item-2", type: "file_change", status: "in_progress" },
    }),
    JSON.stringify({
      type: "item.completed",
      item: { id: "item-2", type: "file_change", status: "declined" },
    }),
    JSON.stringify({
      type: "item.completed",
      item: { id: "item-3", type: "agent_message", text: EXECUTOR },
    }),
    JSON.stringify({ type: "turn.completed" }),
  ].join("\n");
  const result = normalizeFixtureTaskResult("codex", "executor", "low", raw);
  assert.equal(result.status, "confirmed");
  assert.deepEqual(
    "providerExecutionObservation" in result
      ? result.providerExecutionObservation
      : null,
    {
      transport: "fixed_cli_jsonl_v0_164_0",
      turnCompleted: true,
      itemErrorCount: 0,
      itemErrorCodeModeCount: 0,
      itemErrorKnownWarningTextCount: 0,
      itemErrorHostMentionCount: 0,
      itemErrorSpawnMentionCount: 0,
      itemErrorProtocolMentionCount: 0,
      itemErrorConnectionMentionCount: 0,
      itemErrorToolMentionCount: 0,
      itemErrorPermissionMentionCount: 0,
      itemErrorMissingPathMentionCount: 0,
      itemErrorTimeoutMentionCount: 0,
      itemErrorUnclassifiedCount: 0,
      commandExecutionStartedCount: 1,
      commandExecutionCompletedCount: 1,
      commandExecutionFailedCount: 0,
      commandExecutionDeclinedCount: 0,
      commandExecutionExitCode0Count: 1,
      commandExecutionExitCode1Count: 0,
      commandExecutionExitCode126Count: 0,
      commandExecutionExitCode127Count: 0,
      commandExecutionOtherNonzeroExitCodeCount: 0,
      commandExecutionMissingExitCodeCount: 0,
      commandFamilyPythonCount: 0,
      commandFamilyPosixTextCount: 0,
      commandFamilyGitCount: 0,
      commandFamilyApplyPatchCount: 0,
      commandFailurePermissionCount: 0,
      commandFailureReadOnlyFilesystemCount: 0,
      commandFailureMissingPathCount: 0,
      commandFailureCommandNotFoundCount: 0,
      commandFailureSyntaxCount: 0,
      commandFailureSandboxCount: 0,
      commandFailureUnclassifiedCount: 0,
      fileChangeStartedCount: 1,
      fileChangeCompletedCount: 0,
      fileChangeFailedCount: 0,
      fileChangeDeclinedCount: 1,
      rawEventReported: false,
      commandReported: false,
      pathReported: false,
      providerTextReported: false,
    },
  );
});

/**
 * Codex JSONLのCommand終了codeは本文なしの閉じた区分へ集計するを検証する。
 *
 * @responsibility Codex JSONLのCommand終了codeは本文なしの閉じた区分へ集計するの合否判定を所有する。
 * @trace RCM-UT-016
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Codex JSONLのCommand終了codeは本文なしの閉じた区分へ集計するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
test("Codex JSONLのCommand終了codeは本文なしの閉じた区分へ集計する", () => {
  const commands = [0, 1, 126, 127, 42, null].flatMap((exitCode, index) => [
    JSON.stringify({
      type: "item.started",
      item: {
        id: `command-${index}`,
        type: "command_execution",
        status: "in_progress",
      },
    }),
    JSON.stringify({
      type: "item.completed",
      item: {
        id: `command-${index}`,
        type: "command_execution",
        status: exitCode === 0 ? "completed" : "failed",
        ...(exitCode === null ? {} : { exit_code: exitCode }),
      },
    }),
  ]);
  const raw = [
    JSON.stringify({ type: "thread.started", thread_id: "thread" }),
    JSON.stringify({ type: "turn.started" }),
    ...commands,
    JSON.stringify({
      type: "item.completed",
      item: { id: "message", type: "agent_message", text: EXECUTOR },
    }),
    JSON.stringify({ type: "turn.completed" }),
  ].join("\n");

  const result = normalizeFixtureTaskResult("codex", "executor", "low", raw);
  assert.equal(result.status, "confirmed");
  assert.deepEqual(
    "providerExecutionObservation" in result
      ? result.providerExecutionObservation
      : null,
    {
      transport: "fixed_cli_jsonl_v0_164_0",
      turnCompleted: true,
      itemErrorCount: 0,
      itemErrorCodeModeCount: 0,
      itemErrorKnownWarningTextCount: 0,
      itemErrorHostMentionCount: 0,
      itemErrorSpawnMentionCount: 0,
      itemErrorProtocolMentionCount: 0,
      itemErrorConnectionMentionCount: 0,
      itemErrorToolMentionCount: 0,
      itemErrorPermissionMentionCount: 0,
      itemErrorMissingPathMentionCount: 0,
      itemErrorTimeoutMentionCount: 0,
      itemErrorUnclassifiedCount: 0,
      commandExecutionStartedCount: 6,
      commandExecutionCompletedCount: 1,
      commandExecutionFailedCount: 5,
      commandExecutionDeclinedCount: 0,
      commandExecutionExitCode0Count: 1,
      commandExecutionExitCode1Count: 1,
      commandExecutionExitCode126Count: 1,
      commandExecutionExitCode127Count: 1,
      commandExecutionOtherNonzeroExitCodeCount: 1,
      commandExecutionMissingExitCodeCount: 1,
      commandFamilyPythonCount: 0,
      commandFamilyPosixTextCount: 0,
      commandFamilyGitCount: 0,
      commandFamilyApplyPatchCount: 0,
      commandFailurePermissionCount: 0,
      commandFailureReadOnlyFilesystemCount: 0,
      commandFailureMissingPathCount: 0,
      commandFailureCommandNotFoundCount: 0,
      commandFailureSyntaxCount: 0,
      commandFailureSandboxCount: 0,
      commandFailureUnclassifiedCount: 5,
      fileChangeStartedCount: 0,
      fileChangeCompletedCount: 0,
      fileChangeFailedCount: 0,
      fileChangeDeclinedCount: 0,
      rawEventReported: false,
      commandReported: false,
      pathReported: false,
      providerTextReported: false,
    },
  );
});

/**
 * Codex JSONLは生Commandと出力を公開せずTool系統と失敗理由だけを分類するを検証する。
 *
 * @responsibility Codex JSONLは生Commandと出力を公開せずTool系統と失敗理由だけを分類するの合否判定を所有する。
 * @trace RCM-UT-016
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Codex JSONLは生Commandと出力を公開せずTool系統と失敗理由だけを分類するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
test("Codex JSONLは生Commandと出力を公開せずTool系統と失敗理由だけを分類する", () => {
  const commands = [
    {
      id: "python",
      command: "python3 -c '<untrusted>'",
      aggregated_output: "Permission denied: <secret path>",
    },
    {
      id: "text",
      command: "sed -i '<untrusted>' <secret path>",
      aggregated_output: "Read-only file system",
    },
    {
      id: "git",
      command: "git status",
      aggregated_output: "git: command not found",
    },
    {
      id: "patch",
      command: "apply_patch < <secret path>",
      aggregated_output: "apply_patch: not found",
    },
  ].flatMap((item) => [
    JSON.stringify({
      type: "item.started",
      item: { id: item.id, type: "command_execution", status: "in_progress" },
    }),
    JSON.stringify({
      type: "item.completed",
      item: {
        ...item,
        type: "command_execution",
        status: "failed",
        exit_code: 1,
      },
    }),
  ]);
  const raw = [
    JSON.stringify({ type: "thread.started", thread_id: "thread" }),
    JSON.stringify({ type: "turn.started" }),
    ...commands,
    JSON.stringify({
      type: "item.completed",
      item: { id: "message", type: "agent_message", text: EXECUTOR },
    }),
    JSON.stringify({ type: "turn.completed" }),
  ].join("\n");

  const result = normalizeFixtureTaskResult("codex", "executor", "low", raw);
  const observation =
    "providerExecutionObservation" in result
      ? result.providerExecutionObservation
      : null;
  assert.equal(observation?.commandFamilyPythonCount, 1);
  assert.equal(observation?.commandFamilyPosixTextCount, 1);
  assert.equal(observation?.commandFamilyGitCount, 1);
  assert.equal(observation?.commandFamilyApplyPatchCount, 1);
  assert.equal(observation?.commandFailurePermissionCount, 1);
  assert.equal(observation?.commandFailureReadOnlyFilesystemCount, 1);
  assert.equal(observation?.commandFailureCommandNotFoundCount, 2);
  assert.equal(observation?.commandFailureUnclassifiedCount, 0);
  assert.equal(observation?.commandReported, false);
  assert.equal(observation?.pathReported, false);
  assert.equal(observation?.providerTextReported, false);
  assert.equal(JSON.stringify(observation).includes("<secret path>"), false);
});

/**
 * Reviewer decisionとfinding件数の矛盾、余分field、path traversalを拒否するを検証する。
 *
 * @responsibility Reviewer decisionとfinding件数の矛盾、余分field、path traversalを拒否するの合否判定を所有する。
 * @trace RCM-UT-016
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Reviewer decisionとfinding件数の矛盾、余分field、path traversalを拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
test("Reviewer decisionとfinding件数の矛盾、余分field、path traversalを拒否する", () => {
  for (const value of [
    {
      decision: "approved",
      summary: "ok",
      findings: [
        {
          severity: "low",
          path: "a",
          category: "implementation_defect",
          criterionNumber: 1,
          message: "x",
        },
      ],
    },
    { decision: "changes_requested", summary: "bad", findings: [] },
    { decision: "approved", summary: "ok", findings: [], extra: true },
    {
      decision: "changes_requested",
      summary: "bad",
      findings: [
        {
          severity: "high",
          path: "../auth.json",
          category: "security_or_authority_defect",
          criterionNumber: 1,
          message: "x",
        },
      ],
    },
    {
      decision: "changes_requested",
      summary: "bad",
      findings: [
        {
          severity: "high",
          path: "fixture.txt",
          category: "unknown",
          criterionNumber: 1,
          message: "x",
        },
      ],
    },
    {
      decision: "changes_requested",
      summary: "bad",
      findings: [
        {
          severity: "high",
          path: "fixture.txt",
          category: "acceptance_criterion_not_met",
          criterionNumber: 0,
          message: "x",
        },
      ],
    },
  ] as const) {
    const result = normalizeFixtureTaskResult(
      "codex",
      "reviewer",
      "medium",
      JSON.stringify(value),
    );
    assert.equal(result.status, "blocked");
    assert.match(
      result.reason,
      /^provider_task_reviewer_(?:shape|keys|decision|summary|findings|finding)_/u,
    );
  }
});

/**
 * Claude Reviewer本文と既知の終了EnvelopeをCRDD側で分類するを検証する。
 *
 * @responsibility Claude Reviewer本文と既知の終了EnvelopeをCRDD側で分類するの合否判定を所有する。
 * @trace RCM-UT-016
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Claude Reviewer本文と既知の終了EnvelopeをCRDD側で分類するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
test("Claude Reviewer本文と既知の終了EnvelopeをCRDD側で分類する", () => {
  const invalidDocument = normalizeFixtureTaskResult(
    "claude",
    "reviewer",
    "medium",
    claudeReviewer("```json\n{}\n```"),
  );
  assert.equal(invalidDocument.status, "blocked");
  assert.equal(invalidDocument.reason, "provider_task_result_json_invalid");

  for (const [subtype, reason] of [
    ["error_max_turns", "provider_turn_limit_exceeded"],
    [
      "error_max_structured_output_retries",
      "provider_structured_output_retry_exhausted",
    ],
  ] as const) {
    const result = normalizeFixtureTaskResult(
      "claude",
      "reviewer",
      "medium",
      JSON.stringify({ type: "result", subtype }),
    );
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, reason);
    assert.equal(result.rawOutputReported, false);
  }
});

/**
 * Claude Envelope拒否を値の非公開と受理条件を維持して分類するを検証する。
 *
 * @responsibility Claude Envelope拒否を値の非公開と受理条件を維持して分類するの合否判定を所有する。
 * @trace RCM-UT-016
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Claude Envelope拒否を値の非公開と受理条件を維持して分類するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
test("Claude Envelope拒否を値の非公開と受理条件を維持して分類する", () => {
  const cases = [
    [
      { type: "untrusted-value" },
      "provider_task_result_envelope_status_invalid",
    ],
    [{ subtype: "unknown" }, "provider_task_result_envelope_status_invalid"],
    [{ is_error: true }, "provider_task_result_envelope_status_invalid"],
    ...[undefined, null, "3", 0, -1, 1.5].map((turnCount) => [
      { num_turns: turnCount },
      "provider_task_result_turn_count_invalid",
    ]),
    [
      { num_turns: Number.MAX_SAFE_INTEGER + 1 },
      "provider_task_result_turn_count_invalid",
    ],
    ...[undefined, null, "0", -1].map((totalCostUsd) => [
      { total_cost_usd: totalCostUsd },
      "provider_task_result_cost_metadata_invalid",
    ]),
    [{ result: undefined }, "provider_task_reviewer_result_transport_invalid"],
    [{ result: {} }, "provider_task_reviewer_result_transport_invalid"],
  ] as const;
  for (const [overrides, reason] of cases) {
    const result = normalizeFixtureTaskResult(
      "claude",
      "reviewer",
      "medium",
      claudeReviewer(JSON.parse(REVIEWER), overrides),
    );
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, reason);
    assert.equal(result.normalizedResult, null);
    assert.ok("rawOutputReported" in result);
    assert.equal(result.rawOutputReported, false);
    assert.equal(JSON.stringify(result).includes("untrusted-value"), false);
  }
});

/**
 * Provider Result拒否はrawを出さず固定理由で意味分類するを検証する。
 *
 * @responsibility Provider Result拒否はrawを出さず固定理由で意味分類するの合否判定を所有する。
 * @trace RCM-UT-016
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Provider Result拒否はrawを出さず固定理由で意味分類するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
test("Provider Result拒否はrawを出さず固定理由で意味分類する", () => {
  const cases = [
    ["not-json", "provider_task_result_json_invalid"],
    [
      JSON.stringify({
        decision: "approved",
        summary: "ok",
        findings: [],
        extra: true,
      }),
      "provider_task_reviewer_keys_invalid",
    ],
    [
      JSON.stringify({
        decision: "changes_requested",
        summary: "bad",
        findings: [],
      }),
      "provider_task_reviewer_decision_inconsistent",
    ],
  ] as const;
  for (const [raw, expectedReason] of cases) {
    const result = normalizeFixtureTaskResult(
      "codex",
      "reviewer",
      "medium",
      raw,
    );
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, expectedReason);
    assert.equal(result.normalizedResult, null);
    assert.equal(result.rawOutputReported, false);
  }
});

/**
 * Codexの重複Pathを拒否し、正当な結果を旧容量・件数上限だけで拒否しない。
 *
 * @responsibility 結果の内容検証と、撤去済みの容量・件数制約を区別する。
 * @trace RCM-UT-016
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 大小文字だけ異なる重複Path、旧上限を超える要約と行・Path・指摘一覧を渡す。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
test("Codexは重複Pathを拒否し旧容量・件数上限を超える妥当な結果を受け付ける", () => {
  const duplicate = normalizeFixtureTaskResult(
    "codex",
    "executor",
    "low",
    JSON.stringify({
      status: "completed",
      summary: "ok",
      changedPaths: ["fixture.txt", "FIXTURE.TXT"],
      verification: [],
    }),
  );
  assert.equal(duplicate.status, "blocked");
  assert.equal(duplicate.reason, "provider_task_executor_shape_invalid");
  const executorCases = [
    {
      status: "completed",
      summary: "x".repeat(8_193),
      changedPaths: [],
      verification: [],
    },
    {
      status: "completed",
      summary: "ok",
      changedPaths: Array.from(
        { length: 1_001 },
        (_value, index) => `${index}.txt`,
      ),
      verification: [],
    },
    {
      status: "completed",
      summary: "ok",
      changedPaths: [],
      verification: Array.from({ length: 33 }, () => "checked"),
    },
  ];
  for (const value of executorCases) {
    const result = normalizeFixtureTaskResult(
      "codex",
      "executor",
      "low",
      JSON.stringify(value),
    );
    assert.equal(result.status, "confirmed");
    assert.deepEqual(result.normalizedResult, {
      status: value.status,
      changedPaths: value.changedPaths,
      verificationCount: value.verification.length,
    });
  }

  const reviewer = {
    decision: "changes_requested",
    summary: "issue",
    findings: Array.from({ length: 65 }, () => ({
      severity: "low",
      path: "fixture.txt",
      category: "implementation_defect",
      criterionNumber: 1,
      message: "x",
    })),
  };
  const result = normalizeFixtureTaskResult(
    "codex",
    "reviewer",
    "medium",
    JSON.stringify(reviewer),
  );
  assert.equal(result.status, "confirmed");
  const normalized = result.normalizedResult;
  assert.ok(normalized && "findingCount" in normalized);
  assert.equal(normalized.decision, reviewer.decision);
  assert.equal(normalized.findingCount, reviewer.findings.length);
  assert.equal(normalized.findingDiagnostics.length, reviewer.findings.length);
});

/**
 * Reviewerの外形拒否は本文を出さず構造条件ごとに分類するを検証する。
 *
 * @responsibility Reviewerの外形拒否は本文を出さず構造条件ごとに分類するの合否判定を所有する。
 * @trace RCM-UT-016
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Reviewerの外形拒否は本文を出さず構造条件ごとに分類するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
test("Reviewerの外形拒否は本文を出さず構造条件ごとに分類する", () => {
  const cases = [
    [
      { decision: "approved|changes_requested", summary: "ok", findings: [] },
      "provider_task_reviewer_decision_invalid",
    ],
    [
      { decision: "approved", summary: "", findings: [] },
      "provider_task_reviewer_summary_invalid",
    ],
    [
      { decision: "approved", summary: "ok", findings: "none" },
      "provider_task_reviewer_findings_invalid",
    ],
  ] as const;
  for (const [value, reason] of cases) {
    const result = normalizeFixtureTaskResult(
      "codex",
      "reviewer",
      "medium",
      JSON.stringify(value),
    );
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, reason);
    assert.equal(result.normalizedResult, null);
    assert.equal(result.rawOutputReported, false);
    assert.equal(result.untrustedProviderTextReported, false);
  }
});

/**
 * ClaudeのCLI計画上限と報告metadataを比較せず受理するを検証する。
 *
 * @responsibility ClaudeのCLI計画上限と報告metadataを比較せず受理するの合否判定を所有する。
 * @trace RCM-UT-016
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus ClaudeのCLI計画上限と報告metadataを比較せず受理するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
test("ClaudeのCLI計画上限と報告metadataを比較せず受理する", () => {
  const expectedLimits = {
    executor: { low: 8, medium: 8, high: 8 },
    reviewer: { low: 5, medium: 5, high: 5 },
  };
  for (const taskRole of ["executor", "reviewer"] as const) {
    for (const effort of ["low", "medium", "high"] as const) {
      const plan =
        planExecution(
          {
            provider: "claude",
            purpose: "task",
            modelSelection: {
              provider: "claude",
              modelIdentifier: "opus",
              identifierKind: "alias",
              reasoningEffort: effort,
            },
            input: {
              provider: "claude",
              mode: "isolated_task",
              taskRole,
              effort,
              taskWorkload: TASK_WORKLOAD,
            },
          },
          CLAUDE_PRIMARY_EXECUTION_LOCATIONS,
        ).plan ?? assert.fail("provider_execution_plan_not_ready");
      assert.equal(plan.status, "candidate");
      if (plan.status !== "candidate") throw new Error("plan_not_candidate");
      const limit = expectedLimits[taskRole][effort];
      assert.equal(plan.maximumTurns, limit);
      assert.equal(
        plan.argv[plan.argv.indexOf("--max-turns") + 1],
        String(limit),
      );
      assert.equal(plan.hardMaximumTurns, 16);
      assert.equal(
        plan.hardMaximumTurnsBasis,
        "validated_task_scope_planning_cap_not_result_acceptance",
      );
      for (const turns of [
        -1,
        0,
        1,
        1.5,
        limit - 1,
        limit,
        limit + 1,
        16,
        17,
        Number.MAX_SAFE_INTEGER,
        Number.MAX_SAFE_INTEGER + 1,
      ]) {
        const raw =
          taskRole === "executor"
            ? claude(JSON.parse(EXECUTOR), { num_turns: turns })
            : claudeReviewer(JSON.parse(REVIEWER), { num_turns: turns });
        const result = normalizeFixtureTaskResult(
          "claude",
          taskRole,
          effort,
          raw,
        );
        assert.equal(
          result.status,
          Number.isSafeInteger(turns) && turns >= 1 ? "confirmed" : "blocked",
          `${taskRole}/${effort}/${turns}`,
        );
        if (result.status === "confirmed") {
          assert.deepEqual(
            "providerTurnObservation" in result
              ? result.providerTurnObservation
              : null,
            {
              provider: "claude",
              taskRole,
              requestedMaximumTurns: limit,
              providerReportedTurns: turns,
            },
          );
        }
      }
    }
  }
});

/**
 * 作業量の有限見積りは全推論で一致し、報告回数とCLI上限を比較しないを検証する。
 *
 * @responsibility 作業量の有限見積りは全推論で一致し、報告回数とCLI上限を比較しないの合否判定を所有する。
 * @trace RCM-UT-016
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 作業量の有限見積りは全推論で一致し、報告回数とCLI上限を比較しないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
test("作業量の有限見積りは全推論で一致し、報告回数とCLI上限を比較しない", () => {
  for (const [
    readPathCount,
    allowedPathCount,
    acceptanceCriterionCount,
    remediationFindingCount,
    expected,
  ] of [
    [6, 1, 4, 0, 10],
    [12, 1, 4, 0, 16],
    [6, 1, 5, 0, 11],
    [6, 1, 4, 5, 12],
  ] as const) {
    const workload = {
      readPathCount,
      allowedPathCount,
      acceptanceCriterionCount,
      remediationFindingCount,
    };
    for (const effort of ["low", "medium", "high"] as const) {
      const plan =
        planExecution(
          {
            provider: "claude",
            purpose: "task",
            modelSelection: {
              provider: "claude",
              modelIdentifier: "opus",
              identifierKind: "alias",
              reasoningEffort: effort,
            },
            input: {
              provider: "claude",
              mode: "isolated_task",
              taskRole: "reviewer",
              effort,
              taskWorkload: workload,
            },
          },
          CLAUDE_PRIMARY_EXECUTION_LOCATIONS,
        ).plan ?? assert.fail("provider_execution_plan_not_ready");
      assert.equal(plan.status, "candidate");
      if (plan.status !== "candidate") throw new Error("plan_invalid");
      assert.equal(plan.maximumTurns, expected);
      assert.equal(
        plan.argv[plan.argv.indexOf("--max-turns") + 1],
        String(expected),
      );
      for (const turns of [expected, expected + 1, 16, 17]) {
        assert.equal(
          normalizeFixtureTaskResult(
            "claude",
            "reviewer",
            effort,
            claudeReviewer(JSON.parse(REVIEWER), { num_turns: turns }),
            workload,
          ).status,
          "confirmed",
        );
      }
    }
  }
});

/**
 * 不明または予算超過の作業量を旧固定値へfallbackしないを検証する。
 *
 * @responsibility 不明または予算超過の作業量を旧固定値へfallbackしないの合否判定を所有する。
 * @trace RCM-UT-016
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 不明または予算超過の作業量を旧固定値へfallbackしないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
test("不明または予算超過の作業量を旧固定値へfallbackしない", () => {
  for (const workload of [
    undefined,
    null,
    {},
    { ...TASK_WORKLOAD, extra: 1 },
    ...[-1, 1.5, NaN, Infinity].map((readPathCount) => ({
      ...TASK_WORKLOAD,
      readPathCount,
    })),
    { ...TASK_WORKLOAD, remediationFindingCount: -1 },
    { ...TASK_WORKLOAD, readPathCount: 65 },
  ]) {
    assert.equal(
      evaluateProviderTaskScope("claude", "reviewer", workload).status,
      "blocked",
    );
    assert.equal(
      parseTaskExecutionContent(
        "claude",
        "reviewer",
        "medium",
        claudeReviewer(JSON.parse(REVIEWER)),
        workload,
      ).status,
      "blocked",
    );
  }
  let trapCount = 0;
  for (const workload of [
    new Proxy(TASK_WORKLOAD, {
      ownKeys() {
        trapCount++;
        return [];
      },
    }),
    {
      ...TASK_WORKLOAD,
      get readPathCount() {
        trapCount++;
        return 1;
      },
    },
  ]) {
    assert.equal(
      evaluateProviderTaskScope("claude", "reviewer", workload).status,
      "blocked",
    );
  }
  assert.equal(trapCount, 0);
  for (const workload of [
    { ...TASK_WORKLOAD, readPathCount: 0 },
    { ...TASK_WORKLOAD, acceptanceCriterionCount: 17 },
    { ...TASK_WORKLOAD, readPathCount: 12 },
  ]) {
    assert.equal(
      evaluateProviderTaskScope("claude", "reviewer", workload).status,
      "candidate",
    );
    assert.equal(
      parseTaskExecutionContent(
        "claude",
        "reviewer",
        "medium",
        claudeReviewer(JSON.parse(REVIEWER)),
        workload,
      ).status,
      "confirmed",
    );
  }
  const split = evaluateProviderTaskScope("claude", "reviewer", {
    ...TASK_WORKLOAD,
    readPathCount: 13,
  });
  assert.equal(split.status, "blocked");
  if (split.status === "blocked")
    assert.equal(split.reason, "claude_task_workload_split_required");
});

/**
 * Claude不正Turn metadata、不正cost、重複JSON key、複数documentと巨大出力を拒否するを検証する。
 *
 * @responsibility Claude不正Turn metadata、不正cost、重複JSON key、複数documentと巨大出力を拒否するの合否判定を所有する。
 * @trace RCM-UT-016
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Claude不正Turn metadata、不正cost、重複JSON key、複数documentと巨大出力を拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
test("Claude不正Turn metadata、不正cost、重複JSON key、複数documentと巨大出力を拒否する", () => {
  assert.equal(
    normalizeFixtureTaskResult(
      "claude",
      "executor",
      "high",
      claude(JSON.parse(EXECUTOR), { num_turns: Number.MAX_SAFE_INTEGER + 1 }),
    ).status,
    "blocked",
  );
  for (const totalCostUsd of [-0.01, Number.POSITIVE_INFINITY, Number.NaN]) {
    assert.equal(
      normalizeFixtureTaskResult(
        "claude",
        "executor",
        "high",
        claude(JSON.parse(EXECUTOR), { total_cost_usd: totalCostUsd }),
      ).status,
      "blocked",
    );
  }
  assert.equal(
    normalizeFixtureTaskResult(
      "codex",
      "executor",
      "low",
      '{"status":"completed","status":"completed","summary":"x","changedPaths":[],"verification":[]}',
    ).status,
    "blocked",
  );
  assert.equal(
    normalizeFixtureTaskResult("codex", "executor", "low", `${EXECUTOR}\n{}`)
      .status,
    "blocked",
  );
  assert.equal(
    normalizeFixtureTaskResult("codex", "executor", "low", "x".repeat(65_537))
      .status,
    "blocked",
  );
});

/**
 * SubscriptionのAPI相当costは課金Authorityへ昇格せず有限非負なら受理するを検証する。
 *
 * @responsibility SubscriptionのAPI相当costは課金Authorityへ昇格せず有限非負なら受理するの合否判定を所有する。
 * @trace RCM-UT-016
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus SubscriptionのAPI相当costは課金Authorityへ昇格せず有限非負なら受理するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
test("SubscriptionのAPI相当costは課金Authorityへ昇格せず有限非負なら受理する", () => {
  assert.equal(
    normalizeFixtureTaskResult(
      "claude",
      "executor",
      "low",
      claude(JSON.parse(EXECUTOR), { total_cost_usd: 0.21 }),
    ).status,
    "confirmed",
  );
  assert.equal(
    normalizeFixtureTaskResult(
      "claude",
      "executor",
      "medium",
      claude(JSON.parse(EXECUTOR), { total_cost_usd: 0.36 }),
    ).status,
    "confirmed",
  );
});

/**
 * 公開契約は両Provider、両Role、上限とraw非公開を固定するを検証する。
 *
 * @responsibility 公開契約は両Provider、両Role、上限とraw非公開を固定するの合否判定を所有する。
 * @trace RCM-UT-016
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 公開契約は両Provider、両Role、上限とraw非公開を固定するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RCM-UT-016=Direct Boundary: Executor Test Source→対象契約
 */
test("公開契約は両Provider、両Role、上限とraw非公開を固定する", () => {
  for (const provider of ["codex", "claude"] as const) {
    for (const role of ["executor", "reviewer"] as const) {
      const result = parseTaskExecutionContent(
        provider,
        role,
        "medium",
        "x".repeat(65_537),
        TASK_WORKLOAD,
      );
      assert.equal(result.status, "blocked");
      assert.equal(result.normalizedResult, null);
    }
  }
  assert.equal(
    parseTaskExecutionContent(
      "codex",
      "invalid",
      "medium",
      EXECUTOR,
      TASK_WORKLOAD,
    ).status,
    "blocked",
  );
});

/**
 * 真正レビューが発行した限定是正Capabilityを同じModuleで一回だけ消費する。
 * @responsibility コピー・別object・再消費による所見再送を拒否する。
 * @trace RCM-UT-016
 * @precondition 合成Reviewer Envelopeと一件の所見。
 * @stimulus 原Capability、コピー、別object、消費済みを渡す。
 * @observation findingsとnull、元結果とHashの保全。
 * @oracle 原本一回だけ成功し、他はnull。
 * @cleanup N/A: WeakMapと合成値だけ。
 * @boundary Executorの公開正規化と私有の一回使用証拠。
 */
test("検査済み所見は内部搬送へ分離しExecutor自身は是正許可を発行しない", () => {
  const result = normalizeFixtureTaskResult(
    "claude",
    "reviewer",
    "medium",
    claudeReviewer(REVIEWER),
  );
  assert.equal(result.status, "confirmed");
  const normalized = result.normalizedResult;
  assert.ok(normalized);
  assert.equal("remediationCapability" in normalized, false);
  assert.ok("reviewFindings" in result && Array.isArray(result.reviewFindings));
  assert.equal(result.reviewFindings.length, 1);
  assert.equal(Object.isFrozen(result.reviewFindings), true);
});

// 以下はcoordinator:integration:provider-execution-boundary-matrixから移管した、AI Adapter自身の結果抽出・作業量評価の試験。

/**
 * 共通結果入口で用途と上位Schemaの判断を分け、旧容量上限を適用しない。
 * @responsibility 不正入力を拒否し、解析成功を上位Schema成立へ読み替えない。
 * @trace ERB-IT-004
 * @precondition 合成JSONだけを使う。
 * @stimulus 正常JSON、旧上限を超える妥当なTask入力、用途不一致を渡す。
 * @observation 解析結果・固定理由・生出力非公開。
 * @oracle 用途別の受理条件を緩めず、不正値から結果を生成しない。
 * @cleanup N/A: 純粋解析だけを行う。
 * @boundary 共通解析→Coordinatorの結果Schema検証。
 */
test("共通結果APIは用途と上位Schema判断を区別し旧容量上限を使わない", () => {
  let trapCount = 0;
  const input = {
    provider: "codex",
    purpose: "task",
    taskRole: "executor",
    raw: '{"status":true}',
  } as const;
  const parsed = extractProviderResult(input);
  assert.equal(parsed.status, "confirmed");
  assert.deepEqual(parsed.value, { status: true });
  assert.equal(parsed.error, null);
  assert.equal(parsed.rawOutputReported, false);
  const large = extractProviderResult({
    ...input,
    raw: " ".repeat(65_537) + input.raw,
  });
  assert.equal(large.status, "confirmed");
  assert.deepEqual(large.value, parsed.value);
  assert.equal(large.rawOutputReported, false);
  for (const candidate of [
    null,
    {},
    { ...input, provider: "unknown" },
    { ...input, purpose: "unknown" },
    { ...input, purpose: "advice" },
    { ...input, taskRole: "unknown" },
    Object.defineProperty({ ...input }, "raw", {
      get: () => {
        trapCount++;
        return input.raw;
      },
    }),
    new Proxy(input, {
      ownKeys: () => {
        trapCount++;
        return [];
      },
    }),
  ]) {
    const result = extractProviderResult(
      candidate as unknown as ProviderEnvelopeInput,
    );
    assert.equal(result.status, "blocked");
    assert.equal(result.value, null);
    assert.ok(result.error);
    assert.equal(result.rawOutputReported, false);
  }
  assert.equal(trapCount, 0);
});

/**
 * 作業量評価は不明なProviderとRoleを拒否する。
 * @responsibility Coordinator試験から移管した不明値の拒否をAI Adapterで確認する。
 * @trace ERB-IT-004
 * @precondition 合成の空作業量だけを使う。
 * @stimulus 不明Providerと不明Roleを渡す。
 * @observation 判定状態。
 * @oracle 未知値を既定Provider・Roleへ暗黙配送しない。
 * @cleanup N/A: 外部資源を作らない。
 * @boundary 作業量評価の入口。
 */
test("作業量評価は不明なProviderとRoleを拒否する", () => {
  assert.equal(
    evaluateProviderTaskScope("unknown" as "codex", "executor", {}).status,
    "blocked",
  );
  assert.equal(
    evaluateProviderTaskScope("codex", "unknown", {}).status,
    "blocked",
  );
});

// 以下はcoordinator:unit:provider-authenticationから移管した、AI Adapter自身の認証出力判定の試験。

/**
 * 分離したClaude認証判定が四つの成立条件を保持することを検証する。
 *
 * @responsibility Provider固有の出力解釈を実行・回収の成功条件と混同しない。
 * @trace ERB-UT-016
 * @precondition 入力は未信頼なProbe出力文字列である。
 * @stimulus 正常値、各Propertyの不一致、欠落および不正JSONを渡す。
 * @observation 固定四条件の一致時だけtrueとなることを観測する。
 * @oracle 部分成立、別認証方式、別Offeringおよび解析不能を受理しない。
 * @cleanup N/A: 純粋判定だけを呼び外部資源を作成しない。
 * @boundary ERB-UT-016=Direct Boundary: AI AdapterのProbe判定。
 */
test("認証Probe判定は四条件の完全一致だけを受理する", () => {
  const confirmed = {
    loggedIn: true,
    authMethod: "claude.ai",
    apiProvider: "firstParty",
    subscriptionType: "max",
  };
  assert.equal(
    evaluateProviderAuthentication(
      "claude",
      "claude_max",
      JSON.stringify(confirmed),
      "",
      "login",
    ).status,
    "confirmed",
  );
  for (const [key, value] of Object.entries(confirmed)) {
    const missing = { ...confirmed } as Record<string, unknown>;
    delete missing[key];
    assert.notEqual(
      evaluateProviderAuthentication(
        "claude",
        "claude_max",
        JSON.stringify(missing),
        "",
        "login",
      ).status,
      "confirmed",
    );
    assert.notEqual(
      evaluateProviderAuthentication(
        "claude",
        "claude_max",
        JSON.stringify({
          ...confirmed,
          [key]: typeof value === "boolean" ? false : "other",
        }),
        "",
        "login",
      ).status,
      "confirmed",
    );
  }
  for (const invalid of ["", "not-json", "null", "[]", "{}"]) {
    assert.equal(
      evaluateProviderAuthentication(
        "claude",
        "claude_max",
        invalid,
        "",
        "login",
      ).status,
      "unknown",
    );
  }
  assert.equal(
    evaluateProviderAuthentication(
      "claude",
      "claude_max",
      JSON.stringify({ loggedIn: false }),
      "",
      "login",
    ).status,
    "unconfirmed",
  );
  assert.equal(
    evaluateProviderAuthentication(
      "claude",
      "chatgpt_subscription_oauth",
      JSON.stringify(confirmed),
      "",
      "login",
    ).status,
    "unknown",
  );
  assert.equal(
    evaluateProviderAuthentication(
      "claude",
      "claude_max",
      JSON.stringify(confirmed),
      "",
      "execution",
    ).status,
    "unknown",
  );
  assert.equal(
    evaluateProviderAuthentication(
      "claude",
      "claude_max",
      JSON.stringify({ ...confirmed, forcedLoginMethod: "claudeai" }),
      "",
      "execution",
    ).status,
    "confirmed",
  );
  assert.equal(
    evaluateProviderAuthentication(
      "claude",
      "claude_max",
      '{"loggedIn":true,"loggedIn":false}',
      "",
      "login",
    ).status,
    "unknown",
  );
});

/**
 * Provider別の正規出力を同じ認証三値へ変換する。
 * @responsibility 未認証と未知出力を分け、生出力や認証方式を他Providerへ流用しない。
 * @trace ERB-UT-016
 * @precondition 合成文字列だけを使う。
 * @stimulus 正規出力、改行、既知警告、未知stderr、混在・重複・別認証方式を与える。
 * @observation 共通のstatusとreasonだけを読む。
 * @oracle 正規否定だけがunconfirmed、未知・混在出力はunknown。
 * @cleanup N/A: 純粋変換。
 * @boundary ERB-UT-016=Unit: AI Adapterの認証出力変換。
 */
test("認証出力はProvider差を共通三値へ閉じ、未知出力を未認証に丸めない", () => {
  const warning =
    "WARNING: proceeding, even though we could not create PATH aliases: Read-only file system (os error 30)";
  for (const [stdout, stderr, expected] of [
    ["", "Logged in using ChatGPT\n", "confirmed"],
    ["", "Not logged in\n", "unconfirmed"],
    ["", "Not logged in\r\n", "unconfirmed"],
    ["Not logged in\n", "", "unknown"],
    ["Not logged in\n", `${warning}\n`, "unknown"],
    ["", `${warning}\nNot logged in\n`, "unconfirmed"],
    ["", "Not logged in\nunknown warning\n", "unknown"],
    ["Not logged in", "unknown error", "unknown"],
    ["Not logged in", "Not logged in", "unknown"],
    ["", "Logged in using an API key", "unknown"],
    ["", "Error: Not logged in", "unknown"],
    ["", "Not logged in\0", "unknown"],
    ["", "Not logged in\r", "unknown"],
    ["", "Not logged in\n\n", "unknown"],
  ] as const) {
    const result = evaluateProviderAuthentication(
      "codex",
      "chatgpt_subscription_oauth",
      stdout,
      stderr,
    );
    assert.equal(result.status, expected);
    if (expected === "unconfirmed")
      assert.equal(result.reason, "subscription_auth_not_logged_in");
  }
  for (const [stdout, stderr, expected] of [
    ['{"loggedIn":false}', "", "unconfirmed"],
    ['{"loggedIn":false}', "unknown error", "unknown"],
    ['{"loggedIn":true,"loggedIn":false}', "", "unknown"],
    ["Not logged in", "", "unknown"],
  ] as const) {
    const result = evaluateProviderAuthentication(
      "claude",
      "claude_max",
      stdout,
      stderr,
    );
    assert.equal(result.status, expected);
    if (expected === "unconfirmed")
      assert.equal(result.reason, "subscription_auth_not_logged_in");
  }
  assert.equal(
    evaluateProviderAuthentication("codex", "claude_max", "", "Not logged in")
      .status,
    "unknown",
  );
});
