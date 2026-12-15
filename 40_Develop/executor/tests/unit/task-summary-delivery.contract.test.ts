/**
 * Provider実行の出力が、AI Adapterの公開解析入口へ元の形で届くことを確認する。
 * @packageDocumentation
 * @responsibility 実Executorが作業役・レビュー役と下層の助言の標準出力を同じ計画の文脈で一回だけAI Adapterの解析へ渡し、その結果を清掃後の完了結果へ使うことを検査する。
 * @trace ERB-UT-023
 * @level UT
 * @scope 公開Executor、メモリ内の隔離代役、新品の試験領域だけに取得するHome排他、実解析への観測。
 * @boundary 公開Executor→Docker隔離・AI Adapterの公開入口。実AI・Docker・試行の保存を行わない。
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import * as timers from "node:timers/promises";
import type { ExecutionPlan } from "@qual-lab/crdd-ai-adapter";
import type { ResourceSnapshot } from "@qual-lab/crdd-docker-isolation";
import type {
  AttemptDiagnosticNotice,
  AttemptTerminalObservation,
  CompletionResult,
} from "../../src/index.ts";
import { bindIsolationSteps } from "../support/isolation-steps.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

type ParserCall = Readonly<{
  provider: unknown;
  purpose: unknown;
  taskRole: unknown;
  stdout: string;
  status: unknown;
  normalizedResult: unknown;
  reviewFindings: unknown;
}>;

const workload = {
  readPathCount: 1,
  allowedPathCount: 1,
  acceptanceCriterionCount: 1,
  remediationFindingCount: 0,
} as const;

/** 試験が到着または再開を明示的に通知する。 @trace ERB-UT-023 */
function createTestGate() {
  let resolve!: () => void;
  const promise = new Promise<void>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

/**
 * 作業役・レビュー役と下層の助言の出力が、それぞれ一回だけ解析入口へ届く。
 * @trace ERB-UT-023
 * @precondition 解析を元の実装へ委譲する観測とDocker隔離の有限代役を登録してから、Executorの公開入口を読み込む。
 * @stimulus Codexの作業役、Claudeのレビュー役と下層の助言に正常・不正の応答を与える。レビューでは清掃の成立・不明を対照する。
 * @observation 計画の文脈・標準出力、解析結果、元資源の清掃、同じ回復参照でのHome解放と完了通知。重複起動と通知故障も観測する。
 * @oracle 標準出力が改変されずに一回届く。不在を確認できないときは内容を出さず、清掃・解放が済めば任意通知の故障があっても解析結果を返す。
 * @cleanup 全completionを待ち、試験領域と差し替えを片付ける。
 * @boundary Executorと既存のAI Adapter公開入口。
 */
test("Provider出力の説明文はAI Adapterの解析入口へ同じ計画の文脈で一回届く", async (t) => {
  const original = await import("@qual-lab/crdd-ai-adapter");
  const isolation = await import("@qual-lab/crdd-docker-isolation");
  const calls: ParserCall[] = [];
  t.mock.module(import.meta.resolve("@qual-lab/crdd-ai-adapter"), {
    namedExports: {
      ...original,
      parseProviderResult: (
        plan: ExecutionPlan,
        output: Readonly<{
          stdout: string;
          stderr: string;
          exitCode: number | null;
        }>,
        detail?: "with_summary",
      ) => {
        const resolved = detail
          ? original.parseProviderResult(plan, output, detail)
          : original.parseProviderResult(plan, output);
        if (plan.status === "ready") {
          const context = plan.plan.resultContext as Readonly<
            Record<string, unknown>
          >;
          if (context.purpose === "task" || context.purpose === "advice")
            calls.push({
              provider: context.provider,
              purpose: context.purpose,
              taskRole: context.taskRole,
              stdout: output.stdout,
              status: resolved.status,
              normalizedResult: resolved.normalizedResult,
              reviewFindings: resolved.reviewFindings ?? null,
            });
        }
        return resolved;
      },
    },
  });
  let activeIsolation: ReturnType<typeof bindIsolationSteps> | null = null;
  const isolationRequests: string[] = [];
  const isolationCompletions: ReturnType<
    typeof isolation.executeIsolation
  >["completion"][] = [];
  t.mock.module("@qual-lab/crdd-docker-isolation", {
    namedExports: {
      ...isolation,
      prepareIsolation: (
        ...args: Parameters<typeof isolation.prepareIsolation>
      ) => {
        isolationRequests.push("prepare");
        assert.ok(activeIsolation);
        return activeIsolation.prepareIsolation(args[0]);
      },
      executeIsolation: (
        ...args: Parameters<typeof isolation.executeIsolation>
      ) => {
        isolationRequests.push("execute");
        assert.ok(activeIsolation);
        const execution = activeIsolation.executeIsolation(...args);
        isolationCompletions.push(execution.completion);
        return execution;
      },
    },
  });
  const {
    createExecutor,
    readProviderHomeLockRequest,
    verifyAttemptResourcesClosed,
    verifyAttemptHomeRelease,
    verifyReleasedAttemptCompletion,
    readReleasedAttemptReviewSummary,
  } = await import("../../src/index.ts");
  await t.test(
    "Claudeの負の作業量は乱数取得と隔離の準備・実行より前に拒否する",
    (scope) => {
      const directory = createRepositoryTestDirectory("executor-workload-");
      scope.after(() => directory.cleanup());
      const root = directory.path;
      const paths = {
        tmp: path.join(root, "tmp"),
      };
      const home = path.join(root, "home");
      fs.mkdirSync(home);
      const randomRequests: number[] = [];
      const prepare = (readPathCount: number) =>
        createExecutor(
          {
            kind: "attempt",
            purpose: "task",
            taskRole: "reviewer",
            taskWorkload: { ...workload, readPathCount },
            input: "Review the synthetic edit.",
            additionalHosts: [],
            selection: {
              provider: "claude",
              modelIdentifier: "opus",
              identifierKind: "alias",
              reasoningEffort: "medium",
              purpose: "task",
            },
            target: {
              provider: "claude",
              operationId: "OP-123456",
              workspaceSourcePath: path.join(root, "work"),
              temporarySourcePath: paths.tmp,
              providerHomeSourcePath: home,
              providerHomeIdentityHash: "a".repeat(64),
              stableLogicalHomeBindingHash: "d".repeat(64),
              workspaceProtection: { gitKind: "directory" },
              reviewerMasks: [],
            },
          },
          {
            paths,
            settings: {
              windowsDirectory: "C:\\Windows",
              userHomeDirectory: root,
            },
          },
          {
            randomBytes(size) {
              randomRequests.push(size);
              return Buffer.alloc(size, 1);
            },
          },
        );

      assert.equal(prepare(-1), null);
      assert.deepEqual(randomRequests, []);
      assert.deepEqual(isolationRequests, []);
      assert.ok(prepare(0));
      assert.deepEqual(randomRequests, [8, 32]);
      assert.deepEqual(isolationRequests, []);
    },
  );
  const purposes = [
    "create_subscription_auth_probe",
    "start_subscription_auth_probe_attached",
    "create_internal_network",
    "create_egress_network",
    "create_proxy",
    "connect_proxy_egress",
    "create_provider",
    "start_proxy",
    "start_provider_attached",
  ];
  const resourceIds = new Map(
    purposes
      .filter((key) => key.startsWith("create_"))
      .map((key, index) => [key, String(index + 1).repeat(64)]),
  );
  const summary = "The synthetic edit was applied.";
  const codexAuthWarning =
    "WARNING: proceeding, even though we could not create PATH aliases: Read-only file system (os error 30)";
  const advice = {
    status: "completed",
    facts: [
      {
        text: "Current state is visible.",
        references: ["PROJECT_CONTEXT.md"],
      },
    ],
    sharedAnalysis: [],
    additionalInferences: [],
    nextOptions: [],
  };
  const claudeAdviceEnvelope =
    '{"type":"result","subtype":"success","is_error":false';
  const invalidAdvice = [
    ["null", "ai_adapter_advice_claude_envelope_invalid", undefined],
    ["{}", "ai_adapter_advice_claude_completion_invalid", undefined],
    [
      `${claudeAdviceEnvelope}}`,
      "ai_adapter_advice_claude_turn_count_invalid",
      { valueType: "missing", numberText: null },
    ],
    ...[
      ["null", "null", null],
      ["false", "boolean", null],
      ['"synthetic-marker-must-not-escape"', "string", null],
      ["[]", "array", null],
      ['{"text":"synthetic-marker-must-not-escape"}', "object", null],
      ["0", "number", "0"],
      ["9007199254740992", "number", "9007199254740992"],
      ["1.5", "number", "1.5"],
    ].map(
      ([value, valueType, numberText]) =>
        [
          `${claudeAdviceEnvelope},"num_turns":${value}}`,
          "ai_adapter_advice_claude_turn_count_invalid",
          { valueType, numberText },
        ] as const,
    ),
    [
      `${claudeAdviceEnvelope},"num_turns":1}`,
      "ai_adapter_advice_claude_metadata_invalid",
      undefined,
    ],
    [
      `${claudeAdviceEnvelope},"num_turns":1,"total_cost_usd":0}`,
      "ai_adapter_advice_claude_structured_output_invalid",
      undefined,
    ],
  ] as const;
  const reviewOutput = {
    type: "result",
    subtype: "success",
    is_error: false,
    num_turns: 3,
    total_cost_usd: 0.12,
    duration_api_ms: 2500,
    usage: {
      input_tokens: 10,
      output_tokens: 20,
      cache_read_input_tokens: 30,
      cache_creation_input_tokens: 40,
    },
  };
  const reviewMarker = "synthetic-rejected-review-text";
  const rejectedReviewResult = {
    decision: "approved",
    summary: reviewMarker,
    findings: [],
  };
  const invalidReviews = [
    [{ subtype: "unknown" }, "provider_task_result_envelope_status_invalid"],
    [{ num_turns: 0 }, "provider_task_result_turn_count_invalid"],
    [{ subtype: "error_max_turns" }, "provider_turn_limit_exceeded"],
    [
      { num_turns: Number.MAX_SAFE_INTEGER + 1 },
      "provider_task_result_turn_count_invalid",
    ],
    [{ total_cost_usd: -1 }, "provider_task_result_cost_metadata_invalid"],
    [{ result: undefined }, "provider_task_reviewer_result_transport_invalid"],
    ...[
      [
        { ...rejectedReviewResult, unexpected: true },
        "provider_task_reviewer_keys_invalid",
      ],
      [{ decision: "unknown" }, "provider_task_reviewer_keys_invalid"],
      [
        { ...rejectedReviewResult, decision: "unknown" },
        "provider_task_reviewer_decision_invalid",
      ],
      [
        { ...rejectedReviewResult, summary: "" },
        "provider_task_reviewer_summary_invalid",
      ],
      [
        { ...rejectedReviewResult, findings: {} },
        "provider_task_reviewer_findings_invalid",
      ],
    ].map(
      ([body, reason]) => [{ result: JSON.stringify(body) }, reason] as const,
    ),
  ] as const;
  const directory = createRepositoryTestDirectory("executor-task-summary-");
  let deletionPermitted = true;
  t.after(() => {
    assert.equal(
      deletionPermitted,
      true,
      "executor_task_summary_fixture_retained",
    );
    directory.cleanup();
  });
  for (const scenario of [
    { provider: "codex", review: null, notificationFailure: null },
    { provider: "claude", review: "approved", notificationFailure: null },
    {
      provider: "claude",
      review: "changes_requested",
      notificationFailure: "throw",
    },
    {
      provider: "claude",
      review: "changes_requested",
      notificationFailure: "reject",
    },
    {
      provider: "claude",
      review: "changes_requested",
      notificationFailure: "cleanup_unconfirmed",
    },
    {
      provider: "codex",
      review: null,
      notificationFailure: "cleanup_resource_mismatch",
    },
    {
      provider: "codex",
      review: null,
      notificationFailure: "cleanup_observation_throws",
    },
    {
      provider: "codex",
      review: null,
      notificationFailure: "resources_closed_rejected",
    },
    {
      provider: "codex",
      review: null,
      notificationFailure: "cleanup_completed_rejected",
    },
    {
      provider: "codex",
      review: null,
      notificationFailure: "codex_auth_stderr",
    },
    {
      provider: "codex",
      review: null,
      notificationFailure: "codex_auth_warning_split",
    },
    {
      provider: "codex",
      review: null,
      notificationFailure: "codex_auth_warning_crlf",
    },
    {
      provider: "codex",
      review: null,
      notificationFailure: "codex_not_logged_in",
    },
    {
      provider: "codex",
      review: null,
      notificationFailure: "codex_auth_unknown",
    },
    {
      provider: "claude",
      review: "approved",
      notificationFailure: "claude_not_max",
    },
    {
      provider: "claude",
      review: "approved",
      notificationFailure: "claude_api_key",
    },
    ...invalidReviews.flatMap(([overrides, rejection], index) =>
      ([null, "cleanup_unconfirmed"] as const).map((notificationFailure) => ({
        provider: "claude" as const,
        review: "approved" as const,
        notificationFailure,
        reviewCase: `review-rejected-${index}-${notificationFailure ?? "cleaned"}`,
        reviewRejection: rejection,
        reviewResponse: JSON.stringify({
          ...reviewOutput,
          result: JSON.stringify(rejectedReviewResult),
          ...overrides,
        }),
      })),
    ),
    ...[2, 3, 17, Number.MAX_SAFE_INTEGER].map((numTurns) => ({
      provider: "claude" as const,
      review: null,
      notificationFailure: null,
      adviceOutput: JSON.stringify({
        type: "result",
        subtype: "success",
        is_error: false,
        num_turns: numTurns,
        total_cost_usd: 0,
        structured_output: advice,
      }),
      adviceRejection: null,
      expectedDiagnostic: undefined,
      adviceCase: `accepted-${numTurns}`,
    })),
    ...invalidAdvice.map(
      ([adviceOutput, adviceRejection, expectedDiagnostic], index) => ({
        provider: "claude" as const,
        review: null,
        notificationFailure: null,
        adviceOutput,
        adviceRejection,
        expectedDiagnostic,
        adviceCase: `rejected-${index}`,
      }),
    ),
  ] as const) {
    const { provider, review, notificationFailure } = scenario;
    const adviceScenario = "adviceOutput" in scenario ? scenario : null;
    const rejectedReview = "reviewResponse" in scenario ? scenario : null;
    const cleanupMismatch = notificationFailure === "cleanup_resource_mismatch";
    const cleanupThrows = notificationFailure === "cleanup_observation_throws";
    const cleanupUnconfirmed =
      notificationFailure === "cleanup_unconfirmed" ||
      cleanupMismatch ||
      cleanupThrows;
    const cleanupNotificationRejected =
      notificationFailure === "resources_closed_rejected" ||
      notificationFailure === "cleanup_completed_rejected";
    const authenticationRefused =
      notificationFailure === "codex_not_logged_in" ||
      notificationFailure === "codex_auth_unknown" ||
      notificationFailure === "claude_not_max" ||
      notificationFailure === "claude_api_key";
    let authStdout = "Logged in using ChatGPT";
    let authStderr = "";
    switch (notificationFailure) {
      case "codex_not_logged_in":
        authStdout = "";
        authStderr = "Not logged in\n";
        break;
      case "codex_auth_stderr":
        authStdout = "";
        authStderr = "Logged in using ChatGPT\n";
        break;
      case "codex_auth_warning_split":
        authStderr = `${codexAuthWarning}\n`;
        break;
      case "codex_auth_warning_crlf":
        authStdout = "";
        authStderr = `${codexAuthWarning}\r\nLogged in using ChatGPT\r\n`;
        break;
      case "codex_auth_unknown":
        authStderr = "Synthetic unrecognized output\n";
        break;
    }
    if (provider === "claude")
      authStdout = JSON.stringify({
        loggedIn: true,
        authMethod:
          notificationFailure === "claude_api_key" ? "apiKey" : "claude.ai",
        apiProvider: "firstParty",
        forcedLoginMethod: "claudeai",
        subscriptionType:
          notificationFailure === "claude_not_max" ? "pro" : "max",
      });
    calls.length = 0;
    const role = provider === "codex" ? "executor" : "reviewer";
    const purpose = adviceScenario ? "advice" : "task";
    const management = {};
    const recoveryId = "docker-task.00000000-0000-4000-8000-dddddddddddd";
    const operationId = "OP-123456";
    const homeBinding = "d".repeat(64);
    const root = path.join(
      directory.path,
      adviceScenario
        ? `advice-${adviceScenario.adviceCase}`
        : (rejectedReview?.reviewCase ??
            `${provider}-${notificationFailure ?? "normal"}`),
    );
    const paths = {
      tmp: path.join(root, "tmp"),
    };
    const home = path.join(root, "home");
    fs.mkdirSync(home, { recursive: true });
    const lock = readProviderHomeLockRequest(homeBinding, root);
    assert.ok(lock);
    const lockFile = path.join(lock.directory, lock.name);
    const executor = createExecutor(
      {
        kind: "attempt",
        ...(adviceScenario
          ? { purpose: "advice", allowedReferences: ["PROJECT_CONTEXT.md"] }
          : { purpose: "task", taskRole: role, taskWorkload: workload }),
        input: "synthetic",
        additionalHosts: [],
        selection: {
          provider,
          modelIdentifier: provider === "codex" ? "gpt-6.1-sol" : "opus",
          identifierKind: provider === "codex" ? "exact" : "alias",
          reasoningEffort: "medium",
          purpose,
        },
        target: {
          provider,
          operationId,
          workspaceSourcePath: path.join(root, "work"),
          temporarySourcePath: paths.tmp,
          providerHomeSourcePath: home,
          providerHomeIdentityHash: "a".repeat(64),
          stableLogicalHomeBindingHash: homeBinding,
          workspaceProtection: { gitKind: "directory" },
          ...(!adviceScenario && role === "reviewer"
            ? { reviewerMasks: [] }
            : {}),
        },
      },
      {
        paths,
        settings: { windowsDirectory: "C:\\Windows", userHomeDirectory: root },
      },
      { randomBytes: (size: number) => Buffer.alloc(size, 1) },
    );
    assert.ok(executor, provider);
    const findings =
      review === "changes_requested"
        ? [
            {
              severity: "medium",
              path: "source.txt",
              category: "acceptance_criterion_not_met",
              criterionNumber: 1,
              message: "Synthetic finding.",
            },
          ]
        : [];
    const output = adviceScenario
      ? adviceScenario.adviceOutput
      : rejectedReview
        ? rejectedReview.reviewResponse
        : provider === "codex"
          ? [
              {
                type: "item.completed",
                item: {
                  type: "agent_message",
                  text: JSON.stringify({
                    status: "completed",
                    summary,
                    changedPaths: [],
                    verification: [],
                  }),
                },
              },
              { type: "turn.completed" },
            ]
              .map((value) => JSON.stringify(value))
              .join("\n")
          : JSON.stringify({
              ...reviewOutput,
              result: JSON.stringify({
                decision: review,
                summary,
                findings,
              }),
            });
    const steps: string[] = [];
    const terminalEvents: string[] = [];
    let cleanups = 0;
    let cleanedSnapshot: ResourceSnapshot | null = null;
    const closed: AttemptTerminalObservation[] = [];
    const cleanupObservations: AttemptTerminalObservation[] = [];
    const receivedSnapshots: ResourceSnapshot[] = [];
    const resourceEvents: string[] = [];
    const processNotices: unknown[] = [];
    const completed: Array<{
      result: CompletionResult<"attempt">;
      observation: AttemptTerminalObservation;
    }> = [];
    activeIsolation = bindIsolationSteps({
      start(step) {
        steps.push(step.key);
        const auth = step.key === "start_subscription_auth_probe_attached";
        return {
          wait: async () => ({
            status: 0,
            signal: null,
            stderr: auth ? authStderr : "",
            outputExceeded: false,
            stdout:
              step.key === "start_provider_attached"
                ? output
                : auth
                  ? authStdout
                  : step.action === "create"
                    ? (resourceIds.get(step.key) ?? "")
                    : "",
          }),
        };
      },
      cleanup(snapshot, terminated) {
        assert.equal(terminated, true);
        cleanups++;
        terminalEvents.push("isolation-cleanup");
        cleanedSnapshot = snapshot;
        assert.equal(snapshot.resources.length, 5);
        if (cleanupThrows)
          throw Error("synthetic_cleanup_observation_unavailable");
        return {
          confirmed: notificationFailure !== "cleanup_unconfirmed",
          configCleanupConfirmed: true,
          observations: snapshot.resources.map(({ key, request, identity }) => {
            const issued =
              !authenticationRefused ||
              key === "create_subscription_auth_probe";
            assert.equal(request, issued ? "issued" : "not_issued");
            assert.equal(
              identity.dockerId,
              issued ? resourceIds.get(key) : null,
            );
            return {
              key:
                cleanupMismatch && key === "create_provider"
                  ? "unrelated-resource"
                  : key,
              observation:
                notificationFailure === "cleanup_unconfirmed" &&
                key === "create_provider"
                  ? ("unknown" as const)
                  : issued
                    ? ("absent" as const)
                    : ("not_requested" as const),
            };
          }),
        };
      },
    });
    const reference = { recoveryId, homeBinding, recoveryCapability: {} };
    let releaseFixtureHome: (() => boolean) | undefined;
    deletionPermitted = false;
    const started = executor.start({
      managementCapability: management,
      reference,
      acquireHomeLease(acquire) {
        const result = acquire();
        if (result.status === "acquired")
          releaseFixtureHome = result.lock.release;
        return result;
      },
      callbacks: {
        onCommandSubmitting(key) {
          if (key.startsWith("create_")) resourceEvents.push(`submit:${key}`);
        },
        onResourceCreated(key, _id, resources) {
          resourceEvents.push(`receipt:${key}`);
          receivedSnapshots.push(resources.snapshot);
        },
        onStarted(observation) {
          processNotices.push(observation);
        },
        onResourcesClosed(observation) {
          // 終了通知の証拠は、同じ通知を使ってHomeを解放するまでしか有効でない。
          assert.ok(
            verifyAttemptResourcesClosed(
              observation,
              operationId,
              recoveryId,
              homeBinding,
            ),
          );
          assert.ok(fs.lstatSync(lockFile).isFile());
          terminalEvents.push("resources-closed");
          closed.push(observation);
          if (notificationFailure === "resources_closed_rejected")
            return Promise.reject(
              Error("synthetic_resources_closed_rejection"),
            );
        },
        onCleanupCompleted(observation) {
          terminalEvents.push("cleanup-completed");
          cleanupObservations.push(observation);
          if (notificationFailure === "cleanup_completed_rejected")
            return Promise.reject(
              Error("synthetic_cleanup_completed_rejection"),
            );
        },
        onCompleted(result, observation) {
          terminalEvents.push("completed");
          completed.push({ result, observation });
          if (notificationFailure === "throw")
            throw Error("synthetic_completed_throw");
          if (notificationFailure === "reject")
            return Promise.reject(Error("synthetic_completed_rejection"));
        },
      },
    });
    assert.equal(started.status, "started", JSON.stringify(started));
    let duplicateAcquisitions = 0;
    const duplicate = executor.start({
      managementCapability: management,
      reference,
      acquireHomeLease(acquire) {
        duplicateAcquisitions++;
        return acquire();
      },
    });
    const [result] = await Promise.all([
      started.completion,
      duplicate.completion,
    ]);
    assert.equal(duplicate.status, "blocked");
    assert.equal(duplicate.reason, "executor_attempt_plan_invalid");
    assert.equal(duplicate.dockerEffectStarted, false);
    assert.equal(duplicateAcquisitions, 0);
    assert.equal(result.recoveryId, recoveryId);
    if (cleanupThrows) {
      assert.equal(receivedSnapshots.length, 5);
      const lastReceived = receivedSnapshots.at(-1);
      assert.ok(lastReceived);
      assert.deepEqual(
        lastReceived.resources
          .map(({ key, request, identity }) => ({
            key,
            request,
            dockerId: identity.dockerId,
          }))
          .sort((left, right) => left.key.localeCompare(right.key)),
        [...resourceIds]
          .map(([key, dockerId]) => ({ key, request: "issued", dockerId }))
          .sort((left, right) => left.key.localeCompare(right.key)),
      );
      // 終了観測の例外でも、初期値に戻さず最後の真正な受領観測を使う。
      assert.equal(result.resourceSnapshot, lastReceived);
    } else assert.equal(result.resourceSnapshot, cleanedSnapshot);
    assert.equal(cleanups, 1);
    assert.deepEqual(
      resourceEvents,
      (authenticationRefused
        ? ["create_subscription_auth_probe"]
        : [...resourceIds.keys()]
      ).flatMap((key) => [`submit:${key}`, `receipt:${key}`]),
    );
    assert.deepEqual(
      steps,
      authenticationRefused ? purposes.slice(0, 2) : purposes,
    );
    if (!adviceScenario)
      assert.deepEqual(
        processNotices,
        authenticationRefused
          ? []
          : [
              {
                event: "coordinator_provider_process_started",
                operationId,
                provider,
                taskRole: role,
              },
            ],
      );
    const lateCancellation = await executor.cancel({
      managementCapability: management,
      controlCapability: started.controlCapability,
    });
    assert.equal(lateCancellation.status, "blocked");
    if (rejectedReview || cleanupUnconfirmed) {
      assert.equal(result.operationId, operationId);
      assert.equal(result.providerRequestStarted, true);
      assert.equal(result.resultSha256, null);
      assert.equal(result.resultBytes, 0);
      assert.equal(result.normalizedResult, null);
      assert.equal(result.reviewFindings, null);
      assert.equal(result.providerUsageObservation, null);
      assert.equal(result.providerTurnObservation, null);
      assert.equal(result.rawOutputReported, false);
      assert.equal(result.untrustedProviderTextReported, false);
      assert.equal(result.credentialAbsenceVerified, false);
      assert.equal(JSON.stringify(result).includes(reviewMarker), false);
    }
    if (rejectedReview) {
      assert.equal(calls.length, 1);
      assert.deepEqual(calls[0], {
        provider: "claude",
        purpose: "task",
        taskRole: "reviewer",
        stdout: output,
        status: "blocked",
        normalizedResult: null,
        reviewFindings: null,
      });
      assert.equal(cleanupObservations.length, 1);
      assert.equal(
        cleanupObservations[0]?.primaryFailure?.reason,
        rejectedReview.reviewRejection,
      );
      assert.equal(
        JSON.stringify(cleanupObservations).includes(reviewMarker),
        false,
      );
    }
    if (cleanupUnconfirmed) {
      assert.equal(result.status, "blocked");
      assert.equal(result.reason, "executor_attempt_cleanup_unconfirmed");
      assert.equal(result.manualRecoveryRequired, true);
      assert.equal(result.homeLeaseReleased, false);
      assert.equal(result.cleanupConfirmed, false);
      assert.deepEqual(terminalEvents, [
        "isolation-cleanup",
        "cleanup-completed",
        "completed",
      ]);
      assert.equal(closed.length, 0);
      assert.equal(cleanupObservations.length, 1);
      const [observation] = cleanupObservations;
      assert.ok(observation);
      assert.equal(observation.operationId, operationId);
      assert.equal(observation.recoveryId, recoveryId);
      assert.equal(observation.resourceSnapshot, result.resourceSnapshot);
      assert.equal(observation.homeLeaseReleased, false);
      if (cleanupMismatch) {
        assert.equal(
          observation.resources?.some(
            ({ key }) => key === "unrelated-resource",
          ),
          true,
        );
        assert.equal(result.processTreeTerminationConfirmed, true);
      }
      if (cleanupThrows) assert.equal(observation.resources, null);
      assert.equal(completed.length, 1);
      assert.equal(completed[0]?.result, result);
      assert.equal(completed[0]?.observation, observation);
      assert.equal(
        verifyReleasedAttemptCompletion(result, completed[0]?.observation),
        false,
      );
      assert.equal(
        readReleasedAttemptReviewSummary(result, completed[0]?.observation),
        null,
      );
      assert.ok(fs.lstatSync(lockFile).isFile());
      // 実資源を作らない代役の試験なので、この試験で取得した札だけを閉じる。
      assert.equal(releaseFixtureHome?.(), true);
      assert.throws(() => fs.lstatSync(lockFile), { code: "ENOENT" });
      deletionPermitted = true;
      continue;
    }
    if (authenticationRefused) {
      assert.equal(result.status, "blocked");
      assert.equal(result.reason, "provider_subscription_auth_not_confirmed");
      assert.equal(result.providerRequestStarted, false);
      assert.equal(result.subscriptionAuthConfirmed, false);
      assert.equal(result.normalizedResult, null);
      assert.equal(result.reviewFindings, null);
      assert.equal(calls.length, 0);
      assert.equal(
        JSON.stringify(result).includes("Synthetic unrecognized output"),
        false,
      );
    } else if (adviceScenario?.adviceRejection) {
      assert.equal(result.status, "blocked");
      assert.equal(result.reason, adviceScenario.adviceRejection);
      assert.equal(result.normalizedResult, null);
      assert.equal(result.reviewFindings, null);
      assert.equal(Object.hasOwn(result, "turnCountDiagnostic"), false);
      assert.equal(Object.hasOwn(result, "primaryFailure"), false);
      assert.equal(
        JSON.stringify(result).includes("synthetic-marker-must-not-escape"),
        false,
      );
    } else if (rejectedReview) {
      assert.equal(result.status, "blocked");
      assert.equal(result.reason, rejectedReview.reviewRejection);
      assert.equal(result.manualRecoveryRequired, false);
    } else if (cleanupNotificationRejected) {
      assert.equal(result.status, "blocked");
      assert.equal(result.reason, "executor_attempt_failed_closed");
      assert.equal(result.normalizedResult, null);
      assert.equal(result.providerUsageObservation, null);
    } else assert.equal(result.status, "completed", JSON.stringify(result));
    assert.equal(result.cleanupConfirmed, true);
    assert.equal(result.processTreeTerminationConfirmed, true);
    assert.equal(result.containersAbsent, true);
    assert.equal(result.networksAbsent, true);
    assert.deepEqual(terminalEvents, [
      "isolation-cleanup",
      "resources-closed",
      "cleanup-completed",
      "completed",
    ]);
    const [before] = closed;
    const [after] = cleanupObservations;
    const [notification] = completed;
    assert.ok(before && after && notification);
    assert.equal(Object.isFrozen(before), true);
    assert.equal(Object.isFrozen(after), true);
    assert.equal(before.operationId, operationId);
    assert.equal(before.recoveryId, recoveryId);
    assert.ok(before.resourceSnapshot);
    assert.deepEqual(
      before.resources,
      before.resourceSnapshot.resources.map(({ key, request }) => ({
        key,
        observation: request === "issued" ? "absent" : "not_requested",
      })),
    );
    assert.equal(before.resourceSnapshot, cleanedSnapshot);
    assert.equal(before.homeLeaseReleased, false);
    assert.equal(after.homeLeaseReleased, true);
    assert.ok(
      verifyAttemptHomeRelease(
        after,
        before,
        operationId,
        recoveryId,
        homeBinding,
      ),
    );
    assert.ok(verifyReleasedAttemptCompletion(result, after));
    assert.equal(notification.result, result);
    assert.equal(notification.observation, after);
    assert.throws(() => fs.lstatSync(lockFile), { code: "ENOENT" });
    deletionPermitted = true;
    if (authenticationRefused || cleanupNotificationRejected) continue;
    if (rejectedReview) {
      assert.equal(readReleasedAttemptReviewSummary(result, after), null);
      continue;
    }
    if (result.status === "completed") {
      assert.equal(result.subscriptionAuthConfirmed, true);
      assert.equal(result.resultBytes, Buffer.byteLength(output));
      assert.equal(
        result.resultSha256,
        createHash("sha256").update(output, "utf8").digest("hex"),
      );
    }
    if (adviceScenario) {
      assert.equal(calls.length, 1);
      assert.equal(calls[0]?.purpose, "advice");
      assert.equal(calls[0]?.stdout, output);
      if (adviceScenario.adviceRejection) {
        assert.deepEqual(
          after.primaryFailure?.turnCountDiagnostic,
          adviceScenario.expectedDiagnostic,
        );
        assert.equal(
          JSON.stringify(after).includes("synthetic-marker-must-not-escape"),
          false,
        );
      } else {
        assert.equal(after.primaryFailure, null);
        assert.deepEqual(result.normalizedResult, { ...advice, reason: null });
      }
      continue;
    }
    // 説明文を含む標準出力が、同じ計画の役割・提供元の文脈で一回だけ解析へ届く。
    assert.equal(calls.length, 1);
    const [call] = calls;
    assert.ok(call);
    assert.deepEqual(
      { ...call, normalizedResult: null, reviewFindings: null },
      {
        provider,
        purpose: "task",
        taskRole: role,
        stdout: output,
        status: "confirmed",
        normalizedResult: null,
        reviewFindings: null,
      },
    );
    assert.ok(call.stdout.includes(summary));
    // Executorは解析入口の返却をそのまま完了結果に使い、独自に読み替えない。
    assert.equal(result.normalizedResult, call.normalizedResult);
    const content = result.normalizedResult as Readonly<
      Record<string, unknown>
    > | null;
    assert.ok(content);
    if (provider === "codex") {
      assert.equal(content.status, "completed");
      assert.equal(readReleasedAttemptReviewSummary(result, after), null);
    } else {
      assert.equal(content.decision, review);
      assert.deepEqual(result.providerTurnObservation, {
        provider: "claude",
        taskRole: "reviewer",
        requestedMaximumTurns: 5,
        providerReportedTurns: 3,
      });
      assert.deepEqual(result.providerUsageObservation, {
        provider: "claude",
        source: "claude_result_envelope",
        inputTokens: 10,
        outputTokens: 20,
        cacheReadTokens: 30,
        cacheWriteTokens: 40,
        costUsd: 0.12,
        providerDurationMs: 2500,
      });
      assert.equal(result.rawOutputReported, false);
      assert.equal(result.untrustedProviderTextReported, false);
      assert.equal(result.credentialAbsenceVerified, false);
      if (review === "approved")
        assert.deepEqual(content, {
          decision: "approved",
          findingCount: 0,
          findingDiagnostics: [],
        });
      assert.deepEqual(
        result.reviewFindings,
        review === "approved" ? null : call.reviewFindings,
      );
      assert.deepEqual(result.reviewFindings ?? [], findings);
      assert.equal(readReleasedAttemptReviewSummary(result, after), summary);
      assert.equal(readReleasedAttemptReviewSummary(result, before), null);
      assert.equal("findings" in content, false);
      assert.equal("remediationCapability" in content, false);
      assert.equal("providerTurnObservation" in content, false);
      assert.equal("providerExecutionObservation" in content, false);
    }
    assert.equal("remediationCapability" in result, false);
  }

  for (const [index, mode] of [
    "create-response",
    "create-receipt-unconfirmed",
    "start-accept",
    "start-handle-unavailable",
    "start-unconfirmed",
    "start-unconfirmed-stop-throws",
    "start-throw",
    "start-reject",
    "start-reject-stop-throws",
    "start-pending",
  ].entries()) {
    await t.test(`公開startとcancelの通知境界: ${mode}`, async () => {
      const duringCreate = mode.startsWith("create-");
      const noHandle = mode === "start-handle-unavailable";
      const startUnconfirmed = mode.startsWith("start-unconfirmed");
      const startUnavailable = noHandle || startUnconfirmed;
      const stopThrows = mode.endsWith("-stop-throws");
      const unconfirmed = mode === "create-receipt-unconfirmed" || stopThrows;
      const startRejected =
        mode === "start-throw" || mode.startsWith("start-reject");
      const noticeEntered = createTestGate();
      const resume = createTestGate();
      const startChecked = createTestGate();
      const confirmStart = createTestGate();
      const providerStopped = createTestGate();
      isolationCompletions.length = 0;
      const root = path.join(directory.path, mode);
      const home = path.join(root, "home");
      const paths = {
        tmp: path.join(root, "tmp"),
      };
      const operationId = `OP-${123451 + index}`;
      const recoveryId = `docker-task.00000000-0000-4000-8000-ddddddddddd${(index + 1).toString(16)}`;
      const homeBinding = "d".repeat(64);
      const dockerId = "e".repeat(64);
      const output = [
        {
          type: "item.completed",
          item: {
            type: "agent_message",
            text: JSON.stringify({
              status: "completed",
              summary,
              changedPaths: [],
              verification: [],
            }),
          },
        },
        { type: "turn.completed" },
      ]
        .map((event) => JSON.stringify(event))
        .join("\n");
      const lock = readProviderHomeLockRequest(homeBinding, root);
      assert.ok(lock);
      const lockFile = path.join(lock.directory, lock.name);
      fs.mkdirSync(home, { recursive: true });
      const executor = createExecutor(
        {
          kind: "attempt",
          purpose: "task",
          input: "Synthetic edit",
          taskRole: "executor",
          taskWorkload: workload,
          additionalHosts: [],
          selection: {
            provider: "codex",
            modelIdentifier: "gpt-6.1-sol",
            identifierKind: "exact",
            reasoningEffort: "medium",
            purpose: "task",
          },
          target: {
            provider: "codex",
            operationId,
            workspaceSourcePath: path.join(root, "work"),
            temporarySourcePath: paths.tmp,
            providerHomeSourcePath: home,
            providerHomeIdentityHash: "a".repeat(64),
            stableLogicalHomeBindingHash: homeBinding,
            workspaceProtection: { gitKind: "directory" },
          },
        },
        {
          paths,
          settings: {
            windowsDirectory: "C:\\Windows",
            userHomeDirectory: root,
          },
        },
        { randomBytes: (size) => Buffer.alloc(size, 1) },
      );
      assert.ok(executor);
      const steps: string[] = [];
      const receipts: Array<{ id: string; snapshot: ResourceSnapshot }> = [];
      const notices: unknown[] = [];
      const diagnostics: AttemptDiagnosticNotice[] = [];
      const completed: CompletionResult<"attempt">[] = [];
      const notIssued: string[] = [];
      const providerAdmissionsAtRequest: number[] = [];
      let providerAdmissions = 0;
      let providerWaits = 0;
      let providerStops = 0;
      let releaseTestHome: (() => boolean) | undefined;
      activeIsolation = bindIsolationSteps({
        start(step) {
          steps.push(step.key);
          const provider = step.key === "start_provider_attached";
          if (provider) providerAdmissionsAtRequest.push(providerAdmissions);
          if (provider && noHandle) throw Error("synthetic_spawn_failure");
          return {
            ...(provider && {
              started: async () => {
                startChecked.resolve();
                if (mode === "start-accept") await confirmStart.promise;
                return !startUnconfirmed;
              },
            }),
            wait: async () => {
              if (provider) {
                providerWaits++;
                if (startRejected) await providerStopped.promise;
              }
              if (
                mode === "create-response" &&
                step.key === "create_provider"
              ) {
                noticeEntered.resolve();
                await resume.promise;
              }
              return {
                status: 0,
                signal: null,
                stderr: "",
                outputExceeded: false,
                stdout:
                  step.action === "create"
                    ? dockerId
                    : step.key === "start_subscription_auth_probe_attached"
                      ? "Logged in using ChatGPT"
                      : step.key === "start_provider_attached"
                        ? output
                        : "",
              };
            },
            terminateAndWait: async () => {
              if (provider) {
                providerStops++;
                providerStopped.resolve();
                if (stopThrows) throw Error("synthetic_stop_failure");
              }
              return true;
            },
          };
        },
        cleanup(snapshot, terminated) {
          assert.equal(terminated, !stopThrows);
          return {
            confirmed: !unconfirmed,
            configCleanupConfirmed: true,
            observations: snapshot.resources.map(({ key, request }) => ({
              key,
              observation:
                unconfirmed && key === "create_provider"
                  ? "unknown"
                  : request === "issued"
                    ? "absent"
                    : "not_requested",
            })),
          };
        },
      });
      const managementCapability = {};
      deletionPermitted = false;
      const started = executor.start({
        managementCapability,
        reference: { recoveryId, homeBinding, recoveryCapability: {} },
        acquireHomeLease(acquire) {
          const acquired = acquire();
          if (acquired.status === "acquired")
            releaseTestHome = acquired.lock.release;
          return acquired;
        },
        callbacks: {
          onProviderSubmitting() {
            providerAdmissions++;
          },
          onCommandNotIssued(purpose) {
            notIssued.push(purpose);
          },
          onResourceCreated(key, id, resources) {
            if (key !== "create_provider") return;
            receipts.push({ id, snapshot: resources.snapshot });
            if (mode === "create-receipt-unconfirmed") {
              noticeEntered.resolve();
              return resume.promise;
            }
          },
          onStarted(observation) {
            notices.push(observation);
            noticeEntered.resolve();
            if (mode === "start-throw") throw Error("synthetic_public_throw");
            if (mode.startsWith("start-reject"))
              return Promise.reject(Error("synthetic_public_rejection"));
            if (mode === "start-pending") return resume.promise;
          },
          onCompleted(result) {
            completed.push(result);
          },
          onDiagnostic(notice) {
            diagnostics.push(notice);
          },
        },
      });
      assert.equal(started.status, "started");
      try {
        assert.equal(started.recoveryId, recoveryId);
        if (mode === "start-accept") {
          assert.equal(
            await Promise.race([
              startChecked.promise.then(() => "checking"),
              started.completion.then(() => "completed"),
            ]),
            "checking",
          );
          assert.deepEqual(notices, []);
          assert.equal(providerWaits, 0);
          assert.equal(completed.length, 0);
          confirmStart.resolve();
        }
        if (!startUnavailable)
          assert.equal(
            await Promise.race([
              noticeEntered.promise.then(() => "entered"),
              started.completion.then(() => "completed"),
            ]),
            "entered",
          );
        if (duringCreate) {
          assert.equal(receipts.length, unconfirmed ? 1 : 0);
          const cancellation = await executor.cancel({
            managementCapability,
            controlCapability: started.controlCapability,
          });
          assert.equal(cancellation.status, "requested");
        }
        if (startRejected) {
          assert.equal(
            await Promise.race([
              providerStopped.promise.then(() => "stopped"),
              timers.setImmediate("stop-not-requested"),
            ]),
            "stopped",
          );
        }
        if (mode === "start-pending") {
          assert.equal(isolationCompletions.length, 1);
          const technical = await isolationCompletions[0];
          assert.equal(technical?.cleanup.confirmed, true);
          // 隔離側の確定後にExecutor側の完了処理も進められるよう一巡待つ。
          assert.equal(
            await Promise.race([
              started.completion.then(() => "completed"),
              timers.setImmediate("pending"),
            ]),
            "pending",
          );
          assert.equal(completed.length, 0);
          assert.ok(fs.lstatSync(lockFile).isFile());
        }
      } finally {
        confirmStart.resolve();
        resume.resolve();
        providerStopped.resolve();
        await started.completion;
      }
      const result = await started.completion;
      assert.equal(completed.length, 1);
      assert.equal(completed[0], result);
      assert.equal(result.recoveryId, recoveryId);
      assert.deepEqual(steps, duringCreate ? purposes.slice(0, 7) : purposes);
      assert.equal(providerAdmissions, duringCreate ? 0 : 1);
      assert.deepEqual(providerAdmissionsAtRequest, duringCreate ? [] : [1]);
      if (!duringCreate) assert.deepEqual(notIssued, []);
      assert.equal(receipts.length, 1);
      assert.equal(receipts[0]?.id, dockerId);
      for (const snapshot of [receipts[0]?.snapshot, result.resourceSnapshot])
        assert.equal(
          snapshot?.resources.find(({ key }) => key === "create_provider")
            ?.identity.dockerId,
          dockerId,
        );
      assert.deepEqual(
        notices,
        duringCreate || startUnavailable
          ? []
          : [
              {
                event: "coordinator_provider_process_started",
                provider: "codex",
                taskRole: "executor",
                operationId,
              },
            ],
      );
      assert.equal(
        result.status,
        unconfirmed || startRejected || startUnavailable
          ? "blocked"
          : duringCreate
            ? "cancelled"
            : "completed",
      );
      assert.equal(
        result.providerRequestStarted,
        !duringCreate && !startUnavailable,
      );
      assert.equal(providerWaits, duringCreate || startUnavailable ? 0 : 1);
      assert.equal(providerStops, startUnconfirmed || startRejected ? 1 : 0);
      if (startUnavailable || startRejected) {
        const reason = noHandle
          ? "executor_attempt_failed_closed"
          : startUnconfirmed
            ? "executor_provider_start_unconfirmed"
            : "executor_provider_start_observation_failed";
        const settled = diagnostics.find(
          ({ event }) => event === "coordinator_provider_boundary_settled",
        );
        assert.ok(settled?.event === "coordinator_provider_boundary_settled");
        assert.equal(settled.recoveryId, recoveryId);
        assert.equal(settled.providerProcessStartedObserved, !startUnavailable);
        assert.equal(settled.primaryFailure?.reason, reason);
        assert.equal(
          settled.primaryFailure?.purpose,
          "start_provider_attached",
        );
        assert.equal(settled.primaryFailure?.commandHandleObtained, !noHandle);
        assert.equal(settled.primaryFailure?.responseObserved, false);
        assert.equal(
          settled.primaryFailure?.stage,
          noHandle ? "command_start" : "provider_start_observation",
        );
        if (startUnavailable)
          assert.equal(
            settled.primaryFailure?.isolationFailure?.kind,
            noHandle ? "command_failed" : "start_unconfirmed",
          );
        assert.equal(settled.processTreeTerminationObserved, !stopThrows);
        assert.equal(result.normalizedResult, null);
        if (!unconfirmed) assert.equal(result.reason, reason);
      }
      assert.equal(result.cleanupConfirmed, !unconfirmed);
      assert.equal(result.homeLeaseReleased, !unconfirmed);
      if (unconfirmed) {
        assert.equal(result.reason, "executor_attempt_cleanup_unconfirmed");
        assert.equal(result.manualRecoveryRequired, true);
        assert.equal(result.normalizedResult, null);
        assert.ok(fs.lstatSync(lockFile).isFile());
        // 実資源を作らない試験。ここで取得した排他だけを試験担当が閉じる。
        assert.equal(releaseTestHome?.(), true);
      }
      assert.throws(() => fs.lstatSync(lockFile), { code: "ENOENT" });
      deletionPermitted = true;
    });
  }
});
