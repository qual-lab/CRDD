/**
 * レビュー内容の完了と、Hostが所有する次試行許可を分離する。
 * @packageDocumentation
 * @responsibility 実Executorと有限Command代役で所見返却・清掃・通知の相関を検査する。
 * @trace ERB-UT-023
 * @level UT
 * @scope 合成Planとメモリ内Commandのみ。実AI・Docker・保存なし。
 * @boundary ERB-UT-023=N/A: 合成値と有限依存の検査。実AI・Docker・保存を行わない。
 */
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TaskResult } from "../../../ai-adapter/src/provider/task-result.ts";
import { prepareAttempt } from "../../src/lifecycle/attempt.ts";
import type { AttemptRequest } from "../../src/lifecycle/types.ts";
import { attemptPlan, attemptTarget } from "../fixtures/attempt-plan.ts";
import type { ExecutorTestDependencies } from "../support/executor-test.ts";
import { createExecutorTestCandidate } from "../support/executor-test.ts";
import { bindIsolationSteps } from "../support/isolation-steps.ts";

/** 全体読取りはReviewer限定で、既存の空ソースを実行コンテナにだけ渡す。 @trace ERB-UT-023 */
test("全体Reviewerだけに読取り専用のファイル・ディレクトリ保護を接続する", () => {
  const base = attemptPlan();
  const paths = { tmp: "C:/fixture/tmp", management: "C:/fixture/management" };
  const request = {
    kind: "attempt",
    purpose: "task",
    taskRole: "reviewer",
    input: "Review the workspace",
    taskWorkload: {
      allowedPathCount: 1,
      readPathCount: 1,
      acceptanceCriterionCount: 1,
      remediationFindingCount: 0,
    },
    additionalHosts: [],
    selection: base.executionSelection,
    target: {
      ...attemptTarget(base, "C:/fixture/work", paths.tmp),
      workspaceProtection: {
        gitSourcePath: "C:/fixture/git",
        internalSourcePath: "C:/fixture/internal",
      },
      reviewerMasks: [
        { relativePath: ".env", kind: "file" },
        { relativePath: "src/.env.local", kind: "directory" },
      ],
    },
  } as const satisfies AttemptRequest;
  const random = { randomBytes: (size: number) => Buffer.alloc(size, 1) };
  const plan = prepareAttempt(random, request, paths);
  assert.ok(plan);
  const provider = plan.isolationRequest.resources.find(
    (r) => r.key === "create_provider",
  );
  assert.equal(provider?.kind, "container");
  if (provider?.kind !== "container") assert.fail("provider container missing");
  assert.deepEqual(
    provider.mounts.filter(
      ({ target }) => target === "/work" || target.startsWith("/work/"),
    ),
    [
      {
        source: request.target.workspaceSourcePath,
        target: "/work",
        readOnly: true,
      },
      {
        source: request.target.workspaceProtection.gitSourcePath,
        target: "/work/.git",
        readOnly: true,
      },
      {
        source: request.target.workspaceProtection.internalSourcePath,
        target: "/work/.crdd",
        readOnly: true,
      },
      {
        source: path.join(paths.management, "reviewer-masks", "file"),
        target: "/work/.env",
        readOnly: true,
      },
      {
        source: path.join(paths.management, "reviewer-masks", "directory"),
        target: "/work/src/.env.local",
        readOnly: true,
      },
    ],
  );
  assert.equal(
    prepareAttempt(random, { ...request, taskRole: "executor" }, paths),
    null,
  );
});

/**
 * 所見返却と終端通知の故障を同じ実行と清掃へ接続する。
 * @trace ERB-UT-023
 * @precondition 外部EffectのないCommand代役を使用する。
 * @stimulus 各Host構成で一回のレビューを実行する。
 * @observation 内容、所見、callback回数と清掃後の通知順序。
 * @oracle 所見は同じ完了結果で返し、通知故障でも内容完了と清掃を変えない。
 * @cleanup メモリ内sessionのcompletionを全件待つ。
 * @boundary Executorから既存Hostへの内部通知。
 * @responsibility 所見返却と終端通知の故障を同じ実行と清掃へ接続する。

 */
test("レビュー所見は清掃後の同一完了結果で返し、Executorは是正許可を扱わない", async () => {
  for (const mode of [
    "normal",
    "rereview",
    "approved",
    "terminal_throw",
    "terminal_promise",
    "absence_promise",
    "absence_object",
  ] as const) {
    const management = {},
      recovery = {};
    const base = attemptPlan();
    const prepared = prepareAttempt(
      { randomBytes: (size) => Buffer.alloc(size, 1) },
      {
        kind: "attempt",
        purpose: "task",
        taskRole: "reviewer",
        input: "synthetic",
        additionalHosts: [],
        selection: base.executionSelection,
        target: {
          ...attemptTarget(base, "C:/synthetic/work", "C:/synthetic/tmp"),
          workspaceProtection: {
            gitSourcePath: "C:/synthetic/git",
            internalSourcePath: "C:/synthetic/internal",
          },
          reviewerMasks: [],
        },
        taskWorkload: {
          readPathCount: 1,
          allowedPathCount: 1,
          acceptanceCriterionCount: 1,
          remediationFindingCount: 0,
        },
      },
      { tmp: "C:/synthetic/tmp", management: "C:/synthetic/management" },
    );
    assert.ok(prepared);
    const plan = {
      ...prepared,
      taskAttempt: mode === "rereview" ? (1 as const) : (0 as const),
    };
    const recoveryId = `docker-task.${"d".repeat(64)}.${"e".repeat(64)}.${"f".repeat(64)}`;
    const events: string[] = [];
    const review = {
      decision: mode === "approved" ? "approved" : "changes_requested",
      summary: "Synthetic review.",
      findings:
        mode === "approved"
          ? []
          : [
              {
                severity: "medium",
                path: "source.txt",
                category: "acceptance_criterion_not_met",
                criterionNumber: 1,
                message: "Synthetic finding.",
              },
            ],
    };
    let terminalResult: unknown = null;
    let callbackCalls = 0;
    let recoveryStarts = 0;
    const dependencies: ExecutorTestDependencies = {
      verifyRevision: (m, p) =>
        m === management && p.operationId === plan.operationId,
      beginRecovery: () => {
        recoveryStarts++;
        return { status: "ready", recoveryId, recoveryCapability: recovery };
      },
      verifyRecoveryBinding: () => true,
      isolation: bindIsolationSteps({
        start: (step) => ({
          wait: async () => ({
            status: 0,
            signal: null,
            stderr: "",
            outputExceeded: false,
            stdout:
              step.key === "start_subscription_auth_probe_attached"
                ? JSON.stringify({
                    loggedIn: true,
                    authMethod: "claude.ai",
                    apiProvider: "firstParty",
                    forcedLoginMethod: "claudeai",
                    subscriptionType: "max",
                  })
                : step.key === "start_provider_attached"
                  ? JSON.stringify({
                      type: "result",
                      subtype: "success",
                      is_error: false,
                      num_turns: 1,
                      total_cost_usd: 0,
                      result: JSON.stringify(review),
                    })
                  : step.action === "create"
                    ? "a".repeat(64)
                    : "",
          }),
        }),
        cleanup: (snapshot) => {
          events.push("cleanup");
          return {
            confirmed: true,
            configCleanupConfirmed: true,
            observations: snapshot.resources.map(({ key, request }) => ({
              key,
              observation: request === "issued" ? "absent" : "not_requested",
            })),
          };
        },
      }),
      recordDockerAbsence: () =>
        (mode === "absence_promise"
          ? Promise.reject(Error("synthetic_absence"))
          : mode === "absence_object"
            ? {}
            : true) as unknown as boolean,
      completeRecovery: () => {
        events.push("recovery");
        return {
          status: "completed",
          recoveryFinalizationCapability: {},
        };
      },
      verifyHomeLeaseRelease: () => true,
      recordProviderSubmission: () => true,
      recordResourceNotIssued: () => true,
      recordTerminalObservation: (_r, result) => {
        events.push("terminal");
        callbackCalls++;
        terminalResult = result;
        if (mode === "terminal_throw") throw Error("synthetic_terminal");
        if (mode === "terminal_promise")
          return Promise.reject(Error("synthetic_terminal"));
      },
    };
    const runtime = createExecutorTestCandidate(dependencies);
    const started = runtime.start(plan, management, () => true);
    assert.equal(started.status, "started");
    const duplicate = runtime.start(plan, management, () => true);
    assert.equal(duplicate.status, "blocked");
    assert.equal(duplicate.reason, "docker_process_controller_plan_invalid");
    assert.equal(duplicate.dockerEffectStarted, false);
    assert.equal(recoveryStarts, 1);
    if (started.status !== "started") continue;
    const result = await started.completion;
    if (mode === "terminal_throw" || mode === "terminal_promise") {
      assert.equal(result.status, "blocked");
      assert.equal(result.cleanupConfirmed, true);
      assert.equal(result.homeLeaseReleased, true);
      assert.equal(result.recoveryId, started.recoveryId);
      assert.equal(result.manualRecoveryRequired, true);
      assert.equal(result.recoveryCompleted, false);
      assert.equal(result.recoveryFinalizationCapability, null);
      assert.equal(result.normalizedResult, null);
      assert.equal(result.reviewFindings, null);
      assert.equal(callbackCalls, 1);
      continue;
    }
    if (mode.startsWith("absence_")) {
      assert.equal(result.status, "completed");
      assert.equal(result.cleanupConfirmed, true);
      assert.equal(result.homeLeaseReleased, true);
      assert.equal(result.recoveryCompleted, false);
      assert.equal(result.manualRecoveryRequired, true);
      assert.equal(result.recoveryId, started.recoveryId);
      assert.equal(result.recoveryFinalizationCapability, null);
      assert.equal(terminalResult, result);
      assert.equal(events.includes("recovery"), false);
      assert.equal(callbackCalls, 1);
      continue;
    }
    assert.equal(result.status, "completed", result.reason);
    assert.equal(result.cleanupConfirmed, true);
    const content = result.normalizedResult as TaskResult;
    assert.ok("decision" in content && content.decision === review.decision);
    assert.equal(
      result.reviewFindings?.[0]?.message,
      mode === "approved" ? undefined : "Synthetic finding.",
    );
    assert.equal(result.reviewFindings === null, mode === "approved");
    assert.equal("remediationCapability" in result, false);
    assert.equal(terminalResult, result);
    assert.equal("remediationCapability" in content, false);
    assert.equal("providerTurnObservation" in content, false);
    assert.equal("providerExecutionObservation" in content, false);
    assert.equal(callbackCalls, 1);
    assert.equal(events.at(-1), "terminal");
    assert.equal("findings" in content, false);
  }
});
