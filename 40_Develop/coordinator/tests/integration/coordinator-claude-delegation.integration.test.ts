/**
 * CodexとClaudeの現行の試行準備・実行・回収を結合する。
 *
 * @packageDocumentation
 * @responsibility 実際に発行した指示・Host・選定が下位の実行と回収へ一度だけ届くことを確かめる。
 * @trace PRL-IT-005
 * @trace EST-IT-004
 * @level IT
 * @scope CodexとClaudeの実行役・レビュー役、元の試行・指示、開始前拒否、標準入力と作業領域の遮蔽。
 * @boundary PRL-IT-005=Related 2 Blocks: Task選定→Provider準備・実行→回収
 * @boundary EST-IT-004=Related 2 Blocks: 用途・選定→指示の発行→Provider準備
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test, { mock } from "node:test";
import type { IsolationRequest } from "@qual-lab/crdd-docker-isolation";
import type { Executor, ExecutorRequest } from "@qual-lab/crdd-executor";
import { installIsolationDouble } from "../support/isolation-double.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

// Docker Isolationの公開入口を、CoordinatorとExecutorを読み込む前に有限代役へ差し替える。
const isolation = await installIsolationDouble();
const executor = await import("@qual-lab/crdd-executor");
const aiAdapter = await import("@qual-lab/crdd-ai-adapter");
const { getAuthenticationDefinition } = aiAdapter;
const upperPlanningCalls: Parameters<typeof aiAdapter.planExecution>[0][] = [];
// Executorは元の計画入口を使う。準備側からの拒否理由の照会だけを数える。
mock.module(import.meta.resolve("@qual-lab/crdd-ai-adapter"), {
  namedExports: {
    ...aiAdapter,
    planExecution(...args: Parameters<typeof aiAdapter.planExecution>) {
      upperPlanningCalls.push(args[0]);
      return aiAdapter.planExecution(...args);
    },
  },
});
const executorRequests: ExecutorRequest<"attempt">[] = [];
const executorHandles: unknown[] = [];
// Coordinatorから渡された値を記録し、準備と実行は元のExecutorへそのまま渡す。
mock.module(import.meta.resolve("@qual-lab/crdd-executor"), {
  namedExports: {
    ...executor,
    createExecutor: new Proxy(executor.createExecutor, {
      apply(target, receiver, args) {
        const [request] = args;
        assert.equal(request?.kind, "attempt");
        executorRequests.push(request);
        const handle: unknown = Reflect.apply(target, receiver, args);
        executorHandles.push(handle);
        return handle;
      },
    }),
  },
});
const { executionSelection } = await import("../fixtures/ai-selection.ts");
const hostModuleUrl = new URL("../../src/lifecycle/host.ts", import.meta.url);
const hostModule: typeof import("../../src/lifecycle/host.ts") = await import(
  hostModuleUrl.href
);
const hostMountChecks: [unknown, unknown][] = [];
mock.module(hostModuleUrl.href, {
  namedExports: {
    ...hostModule,
    verifyOwnedOperationManagementMountBinding(
      ...args: Parameters<
        typeof hostModule.verifyOwnedOperationManagementMountBinding
      >
    ) {
      hostMountChecks.push(args);
      return hostModule.verifyOwnedOperationManagementMountBinding(...args);
    },
  },
});
const {
  bindWorkRepositorySource,
  prepareReviewerWorkspace,
  verifyOwnedOperationManagementCapability,
} = hostModule;
// Host側の推移依存が先に評価した選定Moduleと区別し、発行・準備の両方を同じ監視付きModuleへ結ぶ。
const observedSelectionUrl = new URL(
  "../../src/lifecycle/selection.ts",
  import.meta.url,
);
observedSelectionUrl.searchParams.set("test", "provider-delegation");
const {
  capturePreparationInput,
  consumeProviderTaskPacket,
  issueProviderTaskPacket,
  prepareProviderAttempt,
}: typeof import("../../src/lifecycle/selection.ts") = await import(
  observedSelectionUrl.href
);
const { requireTestIsolationSettings } = await import(
  "../support/repository-environment.ts"
);
const { startFixtureTaskHost } = await import(
  "../support/task-host-fixture.ts"
);

/**
 * 試験専用の基点コミットを持つリポジトリを作る。
 * @trace PRL-IT-005
 * @effect 自己生成したリポジトリのファイル・Git記録だけを変更する。
 * @security Gitのユーザー設定・フック・署名・外部接続は使わない。
 */
function createDelegationRepository(t: test.TestContext) {
  const fixture = createRepositoryTestDirectory("provider-delegation-");
  const root = fixture.path;
  const onExit: (() => void)[] = [];
  const beforeCleanup: (() => Promise<unknown>)[] = [];
  // このファイルの単独試験プロセスで、後続の固定コミット読取りにも同じ設定境界を適用する。
  const originalGitEnvironment = Object.entries(process.env).filter(([name]) =>
    /^git_/iu.test(name),
  );
  t.after(async () => {
    try {
      for (const confirm of beforeCleanup) await confirm();
      for (const close of onExit.toReversed()) close();
      fixture.cleanup();
    } finally {
      for (const name of Object.keys(process.env).filter((key) =>
        /^git_/iu.test(key),
      ))
        delete process.env[name];
      for (const [name, value] of originalGitEnvironment)
        if (value !== undefined) process.env[name] = value;
    }
  });
  const emptyGitConfig = path.join(root, "fixture.gitconfig");
  fs.writeFileSync(emptyGitConfig, "", { flag: "wx" });
  for (const [name] of originalGitEnvironment) delete process.env[name];
  process.env.GIT_CONFIG_GLOBAL = emptyGitConfig;
  process.env.GIT_CONFIG_NOSYSTEM = "1";
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-c",
        `core.hooksPath=${path.join(root, "unused-hooks")}`,
        "-c",
        "user.name=CRDD Test",
        "-c",
        "user.email=test@example.invalid",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd: root, windowsHide: true, stdio: "pipe" },
    );
  git("init", "--quiet", "--template=");
  fs.mkdirSync(path.join(root, ".git", "info"), { recursive: true });
  git("commit", "--quiet", "--allow-empty", "-m", "fixture base");
  return { root, onExit, beforeCleanup };
}

type FixtureProvider = "codex" | "claude";

/** 同じ試験ファイル内でも、別の試行の要求を現在の観測へ含めない。 */
function resetObservations() {
  isolation.requests.length = 0;
  isolation.steps.length = 0;
  isolation.cleaned.length = 0;
  isolation.executions = 0;
  executorRequests.length = 0;
  executorHandles.length = 0;
  hostMountChecks.length = 0;
  upperPlanningCalls.length = 0;
}

/** 正規準備の乱数だけを既知値にし、別処理に代役を持ち越さない。 */
function withFixedPreparationRandom<T>(
  t: test.TestContext,
  prepare: () => T,
  expectedSizes: readonly number[] = [8, 32],
) {
  const sizes: number[] = [];
  const random = t.mock.method(crypto, "randomBytes", (size: number) => {
    sizes.push(size);
    return Buffer.alloc(size, size === 8 ? 1 : 2);
  });
  syncBuiltinESMExports();
  try {
    const result = prepare();
    assert.deepEqual(sizes, expectedSizes);
    return result;
  } finally {
    random.mock.restore();
    syncBuiltinESMExports();
  }
}

/** 乱数とHomeの入力から、投影・要求・手順それぞれの資源識別子を独立に照合する。 */
function assertIsolationResourceBinding(
  provider: FixtureProvider,
  projection: Executor<"attempt">["recordProjection"],
  request: IsolationRequest,
  homeHash: string,
) {
  const suffix = "01".repeat(8);
  const label = `crdd.executor.runtime=${suffix}`;
  const names = [
    [
      "create_subscription_auth_probe",
      "authContainerName",
      `crdd-auth-${suffix}`,
    ],
    [
      "create_internal_network",
      "internalNetworkName",
      `crdd-internal-${suffix}`,
    ],
    ["create_egress_network", "egressNetworkName", `crdd-egress-${suffix}`],
    ["create_proxy", "proxyContainerName", `crdd-proxy-${suffix}`],
    [
      "create_provider",
      "providerContainerName",
      `crdd-${provider}-${homeHash.slice(0, 16)}`,
    ],
  ] as const;
  assert.equal(projection.ownershipLabel, label);
  for (const [, key, name] of names) assert.equal(projection[key], name, key);
  assert.deepEqual(
    request.resources
      .map(({ key, name, ownershipLabel }) => [key, name, ownershipLabel])
      .sort(),
    names.map(([key, , name]) => [key, name, label]).sort(),
  );
  assert.deepEqual(
    request.steps.map((step) => [
      step.key,
      step.action,
      step.resource,
      ...(step.action === "connect" ? [step.network] : []),
    ]),
    [
      [
        "create_subscription_auth_probe",
        "create",
        "create_subscription_auth_probe",
      ],
      [
        "start_subscription_auth_probe_attached",
        "run",
        "create_subscription_auth_probe",
      ],
      ["create_internal_network", "create", "create_internal_network"],
      ["create_egress_network", "create", "create_egress_network"],
      ["create_proxy", "create", "create_proxy"],
      [
        "connect_proxy_egress",
        "connect",
        "create_proxy",
        "create_egress_network",
      ],
      ["create_provider", "create", "create_provider"],
      ["start_proxy", "run", "create_proxy"],
      ["start_provider_attached", "run", "create_provider"],
    ],
  );
  assert.equal(request.proxy?.token, "02".repeat(32));
}

/** 上位が同じExecutorを返し、下位の記録用投影へ実行指示を混ぜないことを確かめる。 */
function assertPreparationProjection(
  plan: Executor<"attempt">["recordProjection"] & {
    executor: Executor<"attempt">;
  },
) {
  assert.strictEqual(plan.executor, executorHandles.at(-1));
  assert.equal("commands" in plan, false);
  assert.equal("providerInput" in plan, false);
  assert.equal("prepare" in plan.executor, false);
  assert.equal("plan" in plan.executor, false);
  assert.equal(Object.isFrozen(plan.executor), true);
  const projection = plan.executor.recordProjection;
  assert.equal(Object.isFrozen(projection), true);
  assert.deepEqual(
    Object.keys(projection).sort(),
    [
      "authContainerName",
      "providerContainerName",
      "proxyContainerName",
      "internalNetworkName",
      "egressNetworkName",
      "ownershipLabel",
      "providerImageDigest",
      "proxyImageDigest",
      "subscriptionOffering",
      "operationMode",
      "workspaceMountMode",
    ].sort(),
  );
  for (const key of Object.keys(projection) as (keyof typeof projection)[])
    assert.equal(projection[key], plan[key], key);
}

/** 実Providerの代わりに、固定の資格観測と合成結果を同じ出力境界へ渡す。 */
function provideSyntheticResult(
  provider: FixtureProvider,
  payload: object,
  reviewer = false,
) {
  isolation.output = (step) => {
    if (step.key === "start_subscription_auth_probe_attached")
      return provider === "codex"
        ? { status: 0, stdout: "", stderr: "Logged in using ChatGPT\n" }
        : {
            status: 0,
            stdout: JSON.stringify({
              loggedIn: true,
              authMethod: "claude.ai",
              apiProvider: "firstParty",
              forcedLoginMethod: "claudeai",
              subscriptionType: "max",
            }),
            stderr: "",
          };
    if (step.key !== "start_provider_attached")
      return { status: 0, stdout: "", stderr: "" };
    const stdout =
      provider === "codex"
        ? [
            {
              type: "item.completed",
              item: { type: "agent_message", text: JSON.stringify(payload) },
            },
            { type: "turn.completed" },
          ]
            .map((line) => JSON.stringify(line))
            .join("\n")
        : JSON.stringify({
            type: "result",
            subtype: "success",
            is_error: false,
            num_turns: 2,
            total_cost_usd: 0.04699,
            ...(reviewer
              ? { result: JSON.stringify(payload) }
              : { structured_output: payload }),
          });
    return { status: 0, stdout: `${stdout}\n`, stderr: "" };
  };
}

/** 一つのExecutorを開始し、同じ完了・回復・Home解放を確認できる場合だけHostを片付ける。 */
async function executeDelegatedAttempt(
  executor: Executor<"attempt">,
  target: Readonly<{
    managementCapability: object;
    operationId: string;
    homeBinding: string;
    recoveryId: string;
    recoveryCapability: object;
  }>,
  beforeCleanup: (() => Promise<unknown>)[],
) {
  let homeLeaseReleases = 0;
  let confirmCompletion: (() => Promise<unknown>) | undefined;
  beforeCleanup.push(async () => {
    assert.ok(confirmCompletion, "fixture_executor_completion_unconfirmed");
    await confirmCompletion();
  });
  const started = executor.start({
    managementCapability: target.managementCapability,
    reference: {
      recoveryId: target.recoveryId,
      homeBinding: target.homeBinding,
      recoveryCapability: target.recoveryCapability,
    },
    acquireHomeLease: () =>
      Object.freeze({
        status: "acquired" as const,
        lock: Object.freeze({
          reference: Object.freeze({}),
          assertLive: () => true,
          release: () => {
            homeLeaseReleases++;
            return true;
          },
        }),
      }) as ReturnType<
        NonNullable<Parameters<typeof executor.start>[0]["acquireHomeLease"]>
      >,
  });
  const observeCompletion = async () => {
    assert.equal(started.status, "started");
    assert.ok(started.completion);
    const result = await started.completion;
    assert.equal(started.operationId, target.operationId);
    assert.equal(started.recoveryId, target.recoveryId);
    assert.equal(result.operationId, target.operationId);
    assert.equal(result.recoveryId, target.recoveryId);
    assert.equal(result.cleanupConfirmed, true);
    assert.equal(homeLeaseReleases, 1);
    return result;
  };
  confirmCompletion = observeCompletion;
  return observeCompletion();
}

/** 拒否した開始の結果を、外側から観測した発行回数にも結び付ける。 */
function verifyDeniedStarts(
  executor: Executor<"attempt">,
  target: Readonly<{
    managementCapability: object;
    homeBinding: string;
    recoveryId: string;
    recoveryCapability: object;
  }>,
  beforeCleanup: (() => Promise<unknown>)[],
  firstIsInvalid = false,
) {
  let confirmedUnissued = false;
  let acquisitions = 0;
  const beforeRequests = isolation.requests.length;
  const beforeExecutions = isolation.executions;
  beforeCleanup.push(async () => {
    assert.equal(confirmedUnissued, true, "fixture_rejected_start_unconfirmed");
  });
  for (const invalid of firstIsInvalid ? [true, false] : [false]) {
    const result = executor.start({
      managementCapability: target.managementCapability,
      reference: {
        recoveryId: invalid ? "invalid" : target.recoveryId,
        homeBinding: invalid ? "" : target.homeBinding,
        recoveryCapability: target.recoveryCapability,
      },
      acquireHomeLease: () => {
        acquisitions++;
        return assert.fail("rejected_start_acquired_home");
      },
    });
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, "executor_attempt_plan_invalid");
    assert.equal(result.operationId, null);
    assert.equal(result.recoveryId, invalid ? null : target.recoveryId);
    assert.equal(result.completion, null);
    assert.equal(result.dockerEffectStarted, false);
    assert.equal(result.providerRequestStarted, false);
  }
  assert.equal(acquisitions, 0);
  assert.equal(isolation.executions, beforeExecutions);
  assert.equal(isolation.requests.length, beforeRequests);
  confirmedUnissued = true;
}

/**
 * 選定済みの実行役を、現行の指示発行・準備から合成実行の結果まで接続する。
 *
 * @responsibility 保存した定義、同じ操作の使用参照、選定、下位の回収結果を照合する。
 * @trace PRL-IT-005
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 実際に発行した指示の偽造・別ID・正常・再使用を試す。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle 正規の指示だけを同じ準備に一回使用し、準備中は隔離実行なし。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-005=Direct Boundary: coordinator Test Source→対象契約
 */
for (const providerName of ["codex", "claude"] as const) {
  /**
   * 用途と発行済み指示を照合する。
   * @responsibility 用途違いでの発行拒否と実行要求の不在を確認する。
   * @trace PRL-IT-005
   * @trace EST-IT-004
   * @boundary EST-IT-004=Related 2 Blocks: 用途・選定→指示の発行→Provider準備
   */
  test(`Host Process: ${providerName}の実行指示を現行の準備・実行・回収へ結び付ける`, async (t) => {
    resetObservations();
    const { root, onExit, beforeCleanup } = createDelegationRepository(t);
    const definition = {
      instruction: "Run the bounded test task.",
      acceptanceCriteria: ["Only the fixture is in scope."],
      allowedPaths: ["fixture.txt"],
      readPaths: ["fixture.txt"],
    };
    const host = await startFixtureTaskHost(
      root,
      `${providerName}への委譲`,
      onExit,
      definition,
    );
    const { managementCapability, mountCapability } = host;
    const operation =
      verifyOwnedOperationManagementCapability(managementCapability);
    const recoveryId = "docker-task.00000000-0000-4000-8000-111111111111";
    const recoveryCapability = Object.freeze({});
    const model = providerName === "claude" ? "opus" : "gpt-5.5";
    const selected = executionSelection("executor", {
      provider: providerName,
      model,
      effort: "low",
    });
    const source = bindWorkRepositorySource(managementCapability);
    assert.ok(source);
    const taskInput = {
      objective: definition.instruction,
      acceptanceCriteria: definition.acceptanceCriteria,
      allowedPaths: definition.allowedPaths,
      readPaths: definition.readPaths,
      reviewerReadProjection: null,
    };
    const issueRequest = (
      selection: typeof selected,
      body: unknown = taskInput,
    ) =>
      issueProviderTaskPacket(
        managementCapability,
        source,
        providerName,
        "executor",
        0,
        null,
        selection,
        body,
      );
    const issue = (selection = selected) => {
      const packet = issueRequest(selection);
      assert.equal(packet?.status, "issued");
      return packet;
    };
    for (const mismatch of [
      { provider: providerName === "codex" ? "claude" : "codex" },
      { role: "independent_reviewer" },
      { purpose: "advice" },
    ] as const) {
      assert.equal(issueRequest({ ...selected, ...mismatch }), null);
    }
    assert.equal(
      issueRequest(selected, { ...taskInput, promptTransport: "argv" }),
      null,
    );
    const mutableSelection = { ...selected };
    const fixedSelectionPacket = issue(mutableSelection);
    // 発行後に呼出し側の元の値を変えても、発行済み指示の完全選定は変わらない。
    Object.assign(mutableSelection, {
      provider: providerName === "codex" ? "claude" : "codex",
      modelIdentifier: "other-model",
      identifierKind: "alias",
      reasoningEffort: "high",
      purpose: "advice",
      catalogIdentity: "f".repeat(64),
      configIdentity: "e".repeat(64),
      role: "independent_reviewer",
      workType: "other",
      source: "role_default",
    });
    const fixedPacket = consumeProviderTaskPacket(
      fixedSelectionPacket.useCapability,
      managementCapability,
    );
    assert.ok(fixedPacket && Object.isFrozen(fixedPacket.executionSelection));
    assert.deepEqual(fixedPacket.executionSelection, selected);
    assert.equal(
      fixedPacket.taskPacketHash,
      fixedSelectionPacket.taskPacketHash,
    );
    assert.equal(fixedPacket.promptTransport, "provider_stdin_only");
    assert.equal(executorRequests.length, 0);
    assert.equal(isolation.requests.length, 0);
    const packet = issue();
    const otherPacket = issue();
    const wrongAttemptPacket = issue();
    const controlPacket = issue();
    const originalPrompt = consumeProviderTaskPacket(
      controlPacket.useCapability,
      managementCapability,
    );
    assert.ok(originalPrompt);
    assert.equal(originalPrompt.taskPacketHash, packet.taskPacketHash);
    assert.ok(originalPrompt.prompt.includes(definition.instruction));
    const input = capturePreparationInput({
      purpose: "task",
      managementCapability: managementCapability,
      mountCapability: mountCapability,
      providerHome: {
        provider: providerName,
        providerHomeSourcePath: path.join(root, "synthetic-provider-home"),
        providerHomeIdentityHash: "c".repeat(64),
        stableLogicalHomeBindingHash: "1".repeat(64),
      },
      packetCapability: packet.useCapability,
      packetRef: packet.taskPacketRef,
      taskAttempt: 0,
      recoveryCorrelationId: host.handoff.item.attemptId,
      consumer: "coordinator",
    });
    assert.ok(input);
    const settings = requireTestIsolationSettings();
    for (const [candidate, reason] of [
      [
        { ...input, packetCapability: { ...packet.useCapability } },
        `${providerName}_docker_runtime_task_packet_invalid`,
      ],
      [
        { ...input, packetCapability: otherPacket.useCapability },
        `${providerName}_docker_runtime_plan_invalid`,
      ],
      [
        {
          ...input,
          packetCapability: wrongAttemptPacket.useCapability,
          packetRef: wrongAttemptPacket.taskPacketRef,
          taskAttempt: 1,
        },
        `${providerName}_docker_runtime_plan_invalid`,
      ],
    ] as const) {
      const rejected: ReturnType<typeof prepareProviderAttempt> =
        prepareProviderAttempt(providerName, candidate, settings);
      assert.equal(rejected.status, "blocked");
      assert.equal(rejected.reason, reason);
      assert.equal(rejected.plan, null);
      assert.equal(rejected.operationId, null);
      assert.equal(rejected.dockerEffectIssued, false);
      assert.equal(rejected.providerRequestIssued, false);
      assert.equal(isolation.executions, 0);
    }
    const beforeInvalidConsumer = hostMountChecks.length;
    const beforeInvalidExecutor = executorRequests.length;
    for (const consumer of [
      undefined,
      null,
      "unknown",
      "coordinator_cli",
      "workbench",
      "orchestrator",
      "transient",
      "durable",
      {},
      0,
    ]) {
      const rejected: ReturnType<typeof prepareProviderAttempt> =
        prepareProviderAttempt(
          providerName,
          {
            ...input,
            consumer,
          },
          settings,
        );
      assert.equal(rejected.status, "blocked");
      assert.equal(
        rejected.reason,
        `${providerName}_docker_runtime_consumer_invalid`,
      );
      assert.equal(rejected.plan, null);
      assert.equal(rejected.operationId, null);
    }
    assert.equal(hostMountChecks.length, beforeInvalidConsumer);
    assert.equal(executorRequests.length, beforeInvalidExecutor);
    assert.equal(isolation.requests.length, 0);
    assert.equal(isolation.executions, 0);
    for (const recoveryCorrelationId of [null, host.handoff.item.attemptId]) {
      const ticket = issue();
      const ready: ReturnType<typeof prepareProviderAttempt> =
        prepareProviderAttempt(
          providerName,
          {
            ...input,
            packetCapability: ticket.useCapability,
            packetRef: ticket.taskPacketRef,
            recoveryCorrelationId,
          },
          settings,
        );
      assert.equal(ready.status, "prepared");
      assert.equal(ready.plan.consumer, "coordinator");
      assert.equal(ready.plan.recoveryCorrelationId, recoveryCorrelationId);
      assert.equal(ready.plan.operationId, operation.operationId);
      assert.equal(isolation.requests.length, 0);
      if (recoveryCorrelationId === null)
        verifyDeniedStarts(
          ready.plan.executor,
          {
            managementCapability,
            homeBinding: ready.plan.stableLogicalHomeBindingHash,
            recoveryId,
            recoveryCapability,
          },
          beforeCleanup,
          true,
        );
    }
    for (const fault of ["short", "long", "throw"] as const)
      for (const invalidSize of [8, 32]) {
        const ticket = issue();
        const draws: number[] = [];
        const random = t.mock.method(crypto, "randomBytes", (size: number) => {
          draws.push(size);
          if (size !== invalidSize) return Buffer.alloc(size, 1);
          if (fault === "throw") throw new Error("synthetic_random_failure");
          return Buffer.alloc(size + (fault === "short" ? -1 : 1), 1);
        });
        syncBuiltinESMExports();
        try {
          const blocked: ReturnType<typeof prepareProviderAttempt> =
            prepareProviderAttempt(
              providerName,
              {
                ...input,
                packetCapability: ticket.useCapability,
                packetRef: ticket.taskPacketRef,
              },
              settings,
            );
          assert.equal(blocked.status, "blocked", `${fault}:${invalidSize}`);
          assert.equal(blocked.plan, null);
          assert.equal(blocked.operationId, null);
          assert.equal(blocked.dockerEffectIssued, false);
          assert.equal(blocked.providerRequestIssued, false);
          assert.equal(isolation.requests.length, 0);
          assert.equal(isolation.executions, 0);
          assert.deepEqual(
            draws,
            fault === "throw" && invalidSize === 8 ? [8] : [8, 32],
          );
        } finally {
          random.mock.restore();
          syncBuiltinESMExports();
        }
      }
    const beforePreparation = executorRequests.length;
    const beforeMountCheck = hostMountChecks.length;
    const prepared = withFixedPreparationRandom(t, () =>
      prepareProviderAttempt(providerName, input, settings),
    );
    assert.equal(
      prepared.status,
      "prepared",
      prepared.status === "blocked" ? prepared.reason : undefined,
    );
    assert.equal(prepared.plan.executionSelection.modelIdentifier, model);
    assertPreparationProjection(prepared.plan);
    assert.equal(prepared.plan.executionSelection.reasoningEffort, "low");
    assert.deepEqual(prepared.plan.executionSelection, selected);
    assert.equal(
      prepared.plan.subscriptionOffering,
      providerName === "claude" ? "claude_max" : "chatgpt_subscription_oauth",
    );
    assert.equal(prepared.providerRequestIssued, false);
    assert.equal(prepared.dockerEffectIssued, false);
    assert.equal("commands" in prepared.plan, false);
    assert.equal("providerAuthority" in prepared.plan, false);
    assert.equal(executorRequests.length, beforePreparation + 1);
    assert.equal(hostMountChecks.length, beforeMountCheck + 1);
    assert.strictEqual(hostMountChecks.at(-1)?.[0], managementCapability);
    assert.strictEqual(hostMountChecks.at(-1)?.[1], mountCapability);
    const executorRequest = executorRequests.at(-1);
    assert.ok(executorRequest && executorRequest.purpose === "task");
    assert.deepEqual(
      { ...executorRequest.selection },
      {
        provider: providerName,
        modelIdentifier: selected.modelIdentifier,
        identifierKind: selected.identifierKind,
        reasoningEffort: selected.reasoningEffort,
        purpose: "task",
      },
    );
    assert.equal(executorRequest.input, originalPrompt.prompt);
    assert.equal(executorRequest.target.operationId, operation.operationId);
    assert.equal(prepared.operationId, operation.operationId);
    assert.equal(prepared.plan.operationId, operation.operationId);
    assert.equal(prepared.plan.workspaceSourcePath, root);
    assert.equal(prepared.plan.workspaceMountMode, "read_write");
    assert.equal(
      prepared.plan.recoveryCorrelationId,
      host.handoff.item.attemptId,
    );
    assert.equal(prepared.plan.taskPacketRef, packet.taskPacketRef);
    assert.equal(prepared.plan.taskPacketHash, packet.taskPacketHash);
    assert.equal(prepared.plan.operationMode, "isolated_task");
    assert.equal(prepared.plan.taskRole, "executor");
    assert.equal(prepared.plan.consumer, "coordinator");
    assert.equal(Object.hasOwn(prepared, "selectedModelTier"), false);
    const { plan: _internal, ...publicPreparation } = prepared;
    const publicResult = JSON.stringify({
      ...publicPreparation,
      projection: prepared.plan.executor.recordProjection,
    });
    assert.equal(
      publicResult.includes(JSON.stringify(root).slice(1, -1)),
      false,
    );
    assert.doesNotMatch(publicResult, /CRDD_PROXY_AUTH|create_provider/u);
    assert.equal(publicResult.includes("02".repeat(32)), false);
    if (providerName === "claude" && "taskWorkload" in prepared)
      assert.deepEqual(prepared.taskWorkload, {
        allowedPathCount: 1,
        readPathCount: 1,
        acceptanceCriterionCount: 1,
        remediationFindingCount: 0,
      });
    assert.equal(
      consumeProviderTaskPacket(packet.useCapability, managementCapability),
      null,
    );
    assert.equal(isolation.requests.length, 0);

    const payload = {
      status: "completed",
      summary: "fixture complete",
      changedPaths: [],
      verification: ["fixture checked"],
    };
    provideSyntheticResult(providerName, payload);
    const result = await executeDelegatedAttempt(
      prepared.plan.executor,
      {
        managementCapability,
        operationId: operation.operationId,
        homeBinding: prepared.plan.stableLogicalHomeBindingHash,
        recoveryId,
        recoveryCapability,
      },
      beforeCleanup,
    );
    assert.equal(result.status, "completed");
    assert.equal(result.operationId, operation.operationId);
    assert.equal(result.recoveryId, recoveryId);
    assert.deepEqual(result.normalizedResult, {
      status: "completed",
      changedPaths: [],
      verificationCount: 1,
    });
    assert.equal(result.cleanupConfirmed, true);
    assert.equal(Object.hasOwn(result, "selectionRecordId"), false);
    assert.deepEqual(prepared.plan.executionSelection, selected);
    assert.equal(isolation.requests.length, 1);
    const request = isolation.requests[0];
    assert.ok(request);
    assertIsolationResourceBinding(
      providerName,
      prepared.plan.executor.recordProjection,
      request,
      input.providerHome.providerHomeIdentityHash,
    );
    const providerStart = request.steps.find(
      (step) => step.key === "start_provider_attached",
    );
    assert.equal(providerStart?.action, "run");
    assert.equal(providerStart.stdin, originalPrompt.prompt);
    const provider = request.resources.find(
      (resource) => resource.key === "create_provider",
    );
    assert.equal(provider?.kind, "container");
    assert.equal(
      provider.image,
      prepared.plan.executor.recordProjection.providerImageDigest,
    );
    const auth = request.resources.find(
      (resource) => resource.key === "create_subscription_auth_probe",
    );
    assert.ok(auth?.kind === "container");
    assert.equal(auth.network, null);
    if (providerName === "codex") {
      const authentication = getAuthenticationDefinition("codex");
      assert.ok(
        Object.isFrozen(authentication) &&
          Object.isFrozen(authentication.statusArgv),
      );
      assert.deepEqual(authentication.statusArgv, ["login", "status"]);
      assert.equal(authentication.homeEnvironmentVariable, "CODEX_HOME");
      assert.equal(authentication.homeDirectoryName, "codex");
      assert.deepEqual(auth.argv.slice(-2), authentication.statusArgv);
      assert.equal(auth.environment.CODEX_HOME, "/provider-home");
      assert.ok(provider.seccomp && provider.seccomp.bytes > 0);
    }
    assert.equal(
      [...provider.argv, ...Object.keys(provider.environment)].some((value) =>
        /^(?:OPENAI_API_KEY|ANTHROPIC_API_KEY)/u.test(value),
      ),
      false,
    );
    assert.equal(provider.interactive, true);
    assert.match(provider.seccomp?.sha256 ?? "", /^[a-f0-9]{64}$/u);
    assert.equal(provider.network, "create_internal_network");
    const network = request.resources.find(
      (resource) => resource.key === provider.network,
    );
    assert.ok(network?.kind === "network" && network.internal);
    assert.match(network.name, /^crdd-internal-/u);
    assert.equal(request.proxy?.environmentMode, "all");
    assert.deepEqual(request.proxy.clients, ["create_provider"]);
    assert.equal(request.proxy.resource, "create_proxy");
    assert.match(request.proxy.token, /^[0-9a-f]{64}$/u);
    const modelArgument = provider.argv.indexOf("--model");
    assert.notEqual(modelArgument, -1);
    assert.equal(provider.argv[modelArgument + 1], model);
    assert.equal(provider.argv.includes("--fallback-model"), false);
    if (providerName === "claude") {
      for (const [option, value] of [
        ["--effort", "low"],
        ["--permission-mode", "acceptEdits"],
        ["--tools", "Read,Glob,Grep,Edit,Write,Bash"],
        ["--disallowedTools", "WebFetch,WebSearch,Task,NotebookEdit,mcp__*"],
      ] as const) {
        const at = provider.argv.indexOf(option);
        assert.notEqual(at, -1);
        assert.equal(provider.argv[at + 1], value);
      }
      assert.equal(provider.argv.includes("--allowedTools"), false);
    } else
      assert.equal(
        provider.argv.includes('model_reasoning_effort="low"'),
        true,
      );
    for (const resource of request.resources) {
      if (resource.kind !== "container") continue;
      assert.equal(
        resource.argv.some(
          (value) =>
            value.includes(definition.instruction) ||
            value.includes(originalPrompt.prompt),
        ),
        false,
        resource.key,
      );
    }
    assert.ok(
      provider.mounts.some(
        (mount) =>
          !("kind" in mount) &&
          mount.source === root &&
          mount.target === "/work" &&
          !mount.readOnly,
      ),
    );
    assert.deepEqual(isolation.steps, [
      "create_subscription_auth_probe",
      "start_subscription_auth_probe_attached",
      "create_internal_network",
      "create_egress_network",
      "create_proxy",
      "connect_proxy_egress",
      "create_provider",
      "start_proxy",
      "start_provider_attached",
    ]);
    verifyDeniedStarts(
      prepared.plan.executor,
      {
        managementCapability,
        homeBinding: prepared.plan.stableLogicalHomeBindingHash,
        recoveryId,
        recoveryCapability,
      },
      beforeCleanup,
    );
  });
}

/** 読取り用の投影を更新し、同じHostでレビューの作業量と搬送を照合する。 @trace PRL-IT-005 */
for (const [provider, readPathCount] of [
  ["codex", 1],
  ["claude", 0],
  ["claude", 6],
  ["claude", 12],
  ["claude", 13],
] as const) {
  test(`Host Process: ${provider}のレビューは現在の投影と作業量に従う (読取り${readPathCount}件)`, async (t) => {
    resetObservations();
    const { root, onExit, beforeCleanup } = createDelegationRepository(t);
    const definition = {
      instruction: "Review the bounded fixture.",
      acceptanceCriteria: [
        "Only the fixture is visible.",
        "The protected files remain untouched.",
        "The projection is read-only.",
        "The result refers to the same review.",
      ],
      allowedPaths: ["fixture.txt"],
      readPaths: Array.from(
        { length: readPathCount },
        (_, i) => `read-${i}.txt`,
      ),
    };
    const host = await startFixtureTaskHost(
      root,
      `${provider}のレビュー`,
      onExit,
      definition,
    );
    const { managementCapability, mountCapability } = host;
    const operation =
      verifyOwnedOperationManagementCapability(managementCapability);
    const source = bindWorkRepositorySource(managementCapability);
    assert.ok(source);
    for (const file of definition.readPaths)
      fs.writeFileSync(path.join(root, file), "fixture read input\n", {
        flag: "wx",
      });
    fs.writeFileSync(path.join(root, "fixture.txt"), "fixture\n", {
      flag: "wx",
    });
    const dotenvMarker = "synthetic-dotenv-marker-not-for-review";
    const privateMarker = "synthetic-nested-marker-not-for-review";
    const newPrivateMarker = "synthetic-new-private-marker-not-for-review";
    const secretMarkers = [dotenvMarker, privateMarker, newPrivateMarker];
    fs.writeFileSync(path.join(root, ".env"), `${dotenvMarker}\n`, {
      flag: "wx",
    });
    const privateDirectory = path.join(root, "private");
    fs.mkdirSync(privateDirectory);
    fs.writeFileSync(
      path.join(privateDirectory, ".git"),
      "gitdir: fixture-no-authority\n",
      { flag: "wx" },
    );
    fs.writeFileSync(
      path.join(privateDirectory, "fixture.txt"),
      `${privateMarker}\n`,
      { flag: "wx" },
    );

    const selected = executionSelection("independent_reviewer", {
      provider,
      model: provider === "claude" ? "opus" : "gpt-5.5",
      effort: "medium",
    });
    const registerProjection = () => {
      const projection = prepareReviewerWorkspace(
        source,
        managementCapability,
        mountCapability,
      );
      assert.equal(projection?.status, "projected");
      assert.ok(projection.withheldFileCount > 0);
      assert.deepEqual(projection.files, []);
      return projection;
    };
    const reviewInput = (
      projection: ReturnType<typeof registerProjection>,
    ) => ({
      objective: definition.instruction,
      acceptanceCriteria: definition.acceptanceCriteria,
      allowedPaths: definition.allowedPaths,
      readPaths: definition.readPaths,
      reviewerReadProjection: projection,
    });
    const issueRequest = (body: unknown) =>
      issueProviderTaskPacket(
        managementCapability,
        source,
        provider,
        "reviewer",
        0,
        null,
        selected,
        body,
      );
    const issue = (projection: ReturnType<typeof registerProjection>) => {
      const packet = issueRequest(reviewInput(projection));
      assert.equal(packet?.status, "issued");
      return packet;
    };
    const firstProjection = registerProjection();
    const stale = issue(firstProjection);
    fs.writeFileSync(
      path.join(root, "new-private.txt"),
      `-----BEGIN PRIVATE KEY-----\n${newPrivateMarker}\n`,
      { flag: "wx" },
    );
    const currentProjection = registerProjection();
    assert.notEqual(
      currentProjection.candidateSnapshotId,
      firstProjection.candidateSnapshotId,
    );
    assert.equal(
      currentProjection.withheldFileCount,
      firstProjection.withheldFileCount + 1,
    );
    // The public packet does not accept caller-supplied workload, even when valid.
    for (const readPathCount of [-1, 1]) {
      assert.equal(
        issueRequest({
          ...reviewInput(currentProjection),
          taskWorkload: {
            readPathCount,
            allowedPathCount: 1,
            acceptanceCriterionCount: 4,
            remediationFindingCount: 0,
          },
        }),
        null,
      );
    }
    const current = issue(currentProjection);
    const unused = issue(currentProjection);
    const control = issue(currentProjection);
    const prompt = consumeProviderTaskPacket(
      control.useCapability,
      managementCapability,
    );
    assert.ok(prompt);
    assert.equal(prompt.promptTransport, "provider_stdin_only");
    assert.equal(
      secretMarkers.some((marker) => prompt.prompt.includes(marker)),
      false,
    );
    assert.equal(
      prompt.reviewerReadProjection?.candidateSnapshotId,
      currentProjection.candidateSnapshotId,
    );
    assert.equal(prompt.taskPacketHash, current.taskPacketHash);
    const workload = {
      readPathCount,
      allowedPathCount: 1,
      acceptanceCriterionCount: 4,
      remediationFindingCount: 0,
    };
    assert.deepEqual(prompt.taskWorkload, workload);
    const input = capturePreparationInput({
      purpose: "task",
      managementCapability,
      mountCapability,
      providerHome: {
        provider,
        providerHomeSourcePath: path.join(root, "synthetic-provider-home"),
        providerHomeIdentityHash: "c".repeat(64),
        stableLogicalHomeBindingHash: "1".repeat(64),
      },
      packetCapability: current.useCapability,
      packetRef: current.taskPacketRef,
      taskAttempt: 0,
      recoveryCorrelationId: host.handoff.item.attemptId,
      consumer: "coordinator",
    });
    assert.ok(input);
    const settings = requireTestIsolationSettings();
    const rejected = prepareProviderAttempt(
      provider,
      {
        ...input,
        packetCapability: stale.useCapability,
        packetRef: stale.taskPacketRef,
      },
      settings,
    );
    assert.equal(rejected.status, "blocked");
    assert.equal(rejected.plan, null);
    assert.equal(rejected.providerRequestIssued, false);
    assert.equal(rejected.dockerEffectIssued, false);
    assert.equal(executorRequests.length, 0);
    assert.equal(isolation.requests.length, 0);
    assert.equal(isolation.executions, 0);
    if (readPathCount === 13) {
      const diagnosticBefore = upperPlanningCalls.length;
      const blocked = withFixedPreparationRandom(
        t,
        () => prepareProviderAttempt(provider, input, settings),
        [],
      );
      assert.equal(blocked.status, "blocked");
      assert.equal(blocked.reason, "claude_task_workload_split_required");
      assert.equal(blocked.plan, null);
      assert.equal(blocked.dockerEffectIssued, false);
      assert.equal(blocked.providerRequestIssued, false);
      assert.equal(upperPlanningCalls.length, diagnosticBefore + 1);
      const diagnostic = upperPlanningCalls.at(-1);
      assert.equal(diagnostic?.purpose, "task");
      assert.ok(
        diagnostic?.input &&
          typeof diagnostic.input === "object" &&
          "taskWorkload" in diagnostic.input,
      );
      assert.deepEqual(diagnostic.input.taskWorkload, workload);
      assert.equal(isolation.requests.length, 0);
      assert.equal(isolation.executions, 0);
      return;
    }
    const recoveryId = "docker-task.00000000-0000-4000-8000-222222222222";
    const freshForDenial = prepareProviderAttempt(
      provider,
      {
        ...input,
        packetCapability: unused.useCapability,
        packetRef: unused.taskPacketRef,
      },
      settings,
    );
    assert.equal(freshForDenial.status, "prepared");
    verifyDeniedStarts(
      freshForDenial.plan.executor,
      {
        managementCapability,
        homeBinding: freshForDenial.plan.stableLogicalHomeBindingHash,
        recoveryId,
        recoveryCapability: Object.freeze({}),
      },
      beforeCleanup,
      true,
    );
    const beforePreparation = executorRequests.length;
    const beforePlanning = upperPlanningCalls.length;
    const prepared = withFixedPreparationRandom(t, () =>
      prepareProviderAttempt(provider, input, settings),
    );
    assert.equal(prepared.status, "prepared", prepared.reason);
    assert.equal(upperPlanningCalls.length, beforePlanning);
    assertPreparationProjection(prepared.plan);
    assert.equal(prepared.operationId, operation.operationId);
    assert.equal(prepared.plan.taskPacketRef, current.taskPacketRef);
    assert.equal(
      prepared.plan.recoveryCorrelationId,
      host.handoff.item.attemptId,
    );
    assert.deepEqual(prepared.plan.executionSelection, selected);
    assert.equal(prepared.plan.taskRole, "reviewer");
    assert.equal(prepared.plan.operationMode, "isolated_task");
    assert.equal(prepared.plan.workspaceSourcePath, root);
    assert.equal(prepared.plan.workspaceMountMode, "read_only");
    assert.equal(
      consumeProviderTaskPacket(current.useCapability, managementCapability),
      null,
    );
    assert.equal(executorRequests.length, beforePreparation + 1);
    const assembled = executorRequests.at(-1);
    assert.ok(assembled?.purpose === "task");
    if (provider === "claude")
      assert.deepEqual(assembled.taskWorkload, workload);
    assert.equal(assembled.taskRole, "reviewer");
    assert.equal(assembled.input, prompt.prompt);
    assert.equal(assembled.target.workspaceSourcePath, root);
    assert.deepEqual(
      [...(assembled.target.reviewerMasks ?? [])].sort((a, b) =>
        a.relativePath.localeCompare(b.relativePath),
      ),
      [
        { relativePath: ".env", kind: "file" },
        { relativePath: "new-private.txt", kind: "file" },
        { relativePath: "private", kind: "directory" },
      ],
    );
    assert.equal(isolation.requests.length, 0);
    assert.equal(isolation.executions, 0);
    provideSyntheticResult(
      provider,
      { decision: "approved", summary: "fixture reviewed", findings: [] },
      true,
    );
    const result = await executeDelegatedAttempt(
      prepared.plan.executor,
      {
        operationId: operation.operationId,
        managementCapability,
        recoveryId,
        homeBinding: prepared.plan.stableLogicalHomeBindingHash,
        recoveryCapability: Object.freeze({}),
      },
      beforeCleanup,
    );
    assert.equal(result.status, "completed");
    assert.ok(result.normalizedResult && "decision" in result.normalizedResult);
    assert.equal(result.normalizedResult.decision, "approved");
    assert.equal(isolation.executions, 1);
    assert.equal(isolation.requests.length, 1);
    const request = isolation.requests[0];
    assert.ok(request);
    assertIsolationResourceBinding(
      provider,
      prepared.plan.executor.recordProjection,
      request,
      input.providerHome.providerHomeIdentityHash,
    );
    const mainStep = request.steps.find(
      (step) => step.key === "start_provider_attached",
    );
    assert.ok(mainStep?.action === "run");
    assert.equal(mainStep.stdin, prompt.prompt);
    assert.equal(
      secretMarkers.some((marker) => mainStep.stdin?.includes(marker)),
      false,
    );
    for (const resource of request.resources)
      if (resource.kind === "container") {
        assert.equal(
          resource.argv.some(
            (arg) =>
              arg.includes(prompt.prompt) ||
              arg.includes(definition.instruction) ||
              secretMarkers.some((marker) => arg.includes(marker)),
          ),
          false,
          resource.key,
        );
      }
    const container = request.resources.find(
      (resource) => resource.key === "create_provider",
    );
    assert.ok(container?.kind === "container");
    assert.equal(container.interactive, true);
    assert.match(container.seccomp?.sha256 ?? "", /^[a-f0-9]{64}$/u);
    const workspaceMounts = container.mounts.filter(
      ({ target }) => target === "/work" || target.startsWith("/work/"),
    );
    assert.deepEqual(workspaceMounts.map(({ target }) => target).sort(), [
      "/work",
      "/work/.crdd",
      "/work/.env",
      "/work/.git",
      "/work/new-private.txt",
      "/work/private",
    ]);
    // フォルダの覆いは空の読取り専用tmpfs、ファイルの覆いは一時領域の一つの空ファイル。
    assert.equal(
      workspaceMounts.every((mount) => "kind" in mount || mount.readOnly),
      true,
    );
    const workMount = workspaceMounts.find(({ target }) => target === "/work");
    assert.ok(workMount && !("kind" in workMount));
    assert.equal(workMount.source, root);
    const directories = host.owned.directories;
    assert.ok(directories);
    for (const target of ["/work/.git", "/work/.crdd", "/work/private"])
      assert.deepEqual(
        workspaceMounts.find((mount) => mount.target === target),
        { kind: "tmpfs", target },
        target,
      );
    const fileMasks = workspaceMounts.filter(
      (mount) =>
        !("kind" in mount) &&
        (mount.target === "/work/.env" ||
          mount.target === "/work/new-private.txt"),
    );
    assert.equal(fileMasks.length, 2);
    const [fileMask] = fileMasks;
    assert.ok(fileMask && !("kind" in fileMask));
    const sourcePath = fileMask.source;
    assert.ok(
      fileMasks.every(
        (mount) => "source" in mount && mount.source === sourcePath,
      ),
    );
    assert.equal(path.dirname(sourcePath), directories.tmp);
    assert.match(
      path.basename(sourcePath),
      /^reviewer-file-mask-[0-9a-f-]{36}$/u,
    );
    const stat = fs.lstatSync(sourcePath);
    assert.ok(stat.isFile() && !stat.isSymbolicLink() && stat.nlink === 1);
    assert.equal(fs.realpathSync.native(sourcePath), sourcePath);
    assert.deepEqual(fs.readFileSync(sourcePath), Buffer.alloc(0));
    if (provider === "claude") {
      for (const [key, expected] of [
        ["--max-turns", String(readPathCount + 4)],
        ["--permission-mode", "dontAsk"],
        ["--tools", "Read,Glob,Grep"],
        [
          "--disallowedTools",
          "Bash,WebFetch,WebSearch,Task,NotebookEdit,mcp__*",
        ],
      ] as const) {
        const index = container.argv.indexOf(key);
        assert.notEqual(index, -1);
        assert.equal(container.argv[index + 1], expected);
      }
    }
  });
}
