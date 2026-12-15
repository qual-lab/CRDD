/**
 * 通知専用interfaceと単発実行の終了条件を反証する。
 * @packageDocumentation
 * @responsibility 通知待ち・失敗・未登録を技術実行と上位保存から区別する。
 * @trace ERB-UT-023
 * @level UT
 * @scope 合成計画、有限Handleと、新品の試験用Homeに限った実ロック。
 * @boundary 実AI・Docker・本番保存は扱わない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test, { mock } from "node:test";
import * as timers from "node:timers/promises";
import * as di from "@qual-lab/crdd-docker-isolation";
import type {
  AttemptDiagnosticNotice,
  CompletionResult,
  ExecutorCallbacks,
} from "../../src/index.ts";
import { cancel, prepareAttempt, start } from "../../src/lifecycle/attempt.ts";
import type {
  AttemptState,
  AttemptTerminalObservation,
  ResourcePreparation,
} from "../../src/lifecycle/types.ts";
import {
  attemptPlan,
  attemptTarget,
  SYNTHETIC_TASK_WORKLOAD,
  SYNTHETIC_WORKSPACE_PROTECTION,
} from "../fixtures/attempt-plan.ts";
import { bindIsolationSteps } from "../support/isolation-steps.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

const paths = {
  tmp: "C:/synthetic/tmp",
};

/**
 * 公開FactoryからPlanを往復せず、同じ一試行を実行・取消・回収する。
 * @responsibility Requestから作った内部構成と公開startの実接続を有限隔離だけで確認する。
 * @trace ERB-UT-023
 * @precondition AI AdapterとFactory／startは実装本体、Homeは専用の試験用ディレクトリ、隔離は有限代役。
 * @stimulus 正常、開始通知待ちとProvider実行中の取消、未発行・偽造・失効した取消参照、Home競合、同じExecutorへの再開始。
 * @observation 準備中の要求零、元ID、同じ結果通知、回収・解放回数。
 * @oracle 完全Plan・prepareは公開せず、一回実行と元Controlの取消を維持する。
 * @cleanup 全PromiseをjoinしModule代役を復元する。外部AI・Dockerは呼ばない。
 * @boundary 実AI・Docker・本番の保存は扱わない。
 */
test("Requestを受けるFactoryは内部計画で一回実行し同じControlで取り消す", async (t) => {
  let current = fixture();
  let acquisitions = 0;
  let releaseBusy: (() => boolean) | undefined;
  let busyLockFile: string | undefined;
  let safeToClean = true;
  let repeatedStartUnconfirmed = false;
  const directory = createRepositoryTestDirectory("executor-factory-");
  t.after(() => {
    assert.equal(safeToClean, true, "executor_factory_fixture_retained");
    assert.equal(repeatedStartUnconfirmed, false, "executor_repeat_retained");
    if (releaseBusy) {
      assert.ok(busyLockFile);
      assert.equal(releaseBusy(), true);
      const lockFile = busyLockFile;
      assert.throws(() => fs.lstatSync(lockFile), { code: "ENOENT" });
    }
    directory.cleanup();
  });
  t.mock.module(import.meta.resolve("@qual-lab/crdd-docker-isolation"), {
    namedExports: {
      ...di,
      prepareIsolation: (request: di.IsolationRequest) =>
        current.isolation.prepareIsolation(request),
      executeIsolation: (...args: Parameters<typeof di.executeIsolation>) =>
        current.isolation.executeIsolation(...args),
    },
  });
  const attempt: typeof import("../../src/lifecycle/attempt.ts") = await import(
    new URL(
      "../../src/lifecycle/attempt.ts?factory-boundary-test",
      import.meta.url,
    ).href
  );
  const attemptSubstitution = t.mock.module(
    new URL("../../src/lifecycle/attempt.ts", import.meta.url).href,
    { namedExports: attempt },
  );
  let api: typeof import("../../src/index.ts");
  try {
    api = await import(
      new URL("../../src/index.ts?factory-boundary-test", import.meta.url).href
    );
  } finally {
    attemptSubstitution.restore();
  }
  const {
    createExecutor,
    acquireProviderHomeLock,
    readProviderHomeLockRequest,
  } = api;
  for (const mode of ["normal", "cancel", "active_cancel", "busy"] as const) {
    current = fixture();
    const active = mode === "active_cancel" ? current.holdProvider() : null;
    acquisitions = 0;
    const parent = path.join(directory.path, mode);
    const home = path.join(parent, "home");
    fs.mkdirSync(home, { recursive: true });
    const binding = current.reference.homeBinding;
    const lock = readProviderHomeLockRequest(binding, parent);
    assert.ok(lock);
    const lockFile = path.join(lock.directory, lock.name);
    if (mode === "busy") {
      safeToClean = false;
      const busy = acquireProviderHomeLock(binding, parent);
      assert.equal(busy.status, "acquired");
      releaseBusy = busy.lock.release;
      busyLockFile = lockFile;
      safeToClean = true;
    }
    const executor = createExecutor(
      {
        ...current.request,
        target: { ...current.request.target, providerHomeSourcePath: home },
      },
      {
        paths,
        settings: Object.freeze({
          windowsDirectory: "C:\\Windows",
          userHomeDirectory: parent,
        }),
      },
      { randomBytes: (size: number) => Buffer.alloc(size, 1) },
    );
    assert.ok(executor);
    assert.equal("prepare" in executor, false);
    assert.equal(Object.isFrozen(executor.recordProjection), true);
    assert.equal("commands" in executor.recordProjection, false);
    assert.equal("providerInput" in executor.recordProjection, false);
    const blocked = { status: "blocked", reason: "invalid" };
    assert.deepEqual(
      await executor.cancel({
        controlCapability: {},
        managementCapability: current.owner,
      }),
      blocked,
    );
    assert.equal(acquisitions, 0);
    assert.equal(current.calls.length, 0);
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    let notified: unknown = null;
    let notifiedCleanup: number | null = null;
    let notifiedHome: "missing" | "present" | "unconfirmed" | null = null;
    safeToClean = false;
    const started = executor.start({
      managementCapability: current.owner,
      reference: current.reference,
      acquireHomeLease(acquire) {
        acquisitions++;
        return acquire();
      },
      callbacks: {
        onStarted: () => (mode === "cancel" ? pending : undefined),
        onCompleted: (result) => {
          notified = result;
          if (active) {
            notifiedCleanup = current.counts().cleanups;
            try {
              fs.lstatSync(lockFile);
              notifiedHome = "present";
            } catch (error) {
              notifiedHome =
                error instanceof Error &&
                "code" in error &&
                error.code === "ENOENT"
                  ? "missing"
                  : "unconfirmed";
            }
          }
        },
      },
    });
    const verifyStartProjection = () => {
      assert.equal(Object.hasOwn(started, "selectedModel"), false);
      assert.equal(Object.hasOwn(started, "preparationFailed"), false);
    };
    const verifyRepeatedStartBlocked = async () => {
      repeatedStartUnconfirmed = true;
      let repeatedAcquisitions = 0;
      const repeated = executor.start({
        managementCapability: current.owner,
        reference: current.reference,
        acquireHomeLease(acquire) {
          repeatedAcquisitions++;
          return acquire();
        },
      });
      if (repeated.status === "started") {
        // 元の開始通知も解放し、想定外に受け付けた試行も終了まで待つ。
        release();
        const outcome = await repeated.completion;
        assert.equal(outcome.homeLeaseReleased, true);
        assert.throws(() => fs.lstatSync(lockFile), { code: "ENOENT" });
      }
      assert.equal(repeated.status, "blocked");
      assert.equal(repeated.reason, "executor_attempt_plan_invalid");
      assert.equal(repeated.dockerEffectStarted, false);
      assert.equal(repeatedAcquisitions, 0);
      repeatedStartUnconfirmed = false;
    };
    if (started.status !== "started") {
      release();
      active?.confirmTermination();
      verifyStartProjection();
      assert.equal(mode, "busy");
      assert.equal(acquisitions, 1);
      assert.equal(started.recoveryId, current.reference.recoveryId);
      assert.equal(started.cleanupConfirmed, false);
      assert.equal(current.calls.length, 0);
      assert.ok(fs.lstatSync(lockFile).isFile());
      safeToClean = true;
      continue;
    }
    let result: CompletionResult<"attempt">;
    try {
      verifyStartProjection();
      assert.notEqual(mode, "busy");
      assert.equal(acquisitions, 1);
      assert.equal(started.recoveryId, current.reference.recoveryId);
      assert.ok(fs.lstatSync(lockFile).isFile());
      for (let turn = 0; turn < 100 && current.counts().cleanups === 0; turn++)
        await Promise.resolve();
      if (mode === "cancel") {
        await verifyRepeatedStartBlocked();
        assert.deepEqual(
          await executor.cancel({
            controlCapability: { ...started.controlCapability },
            managementCapability: current.owner,
          }),
          blocked,
        );
        assert.deepEqual(
          await executor.cancel({
            controlCapability: started.controlCapability,
            managementCapability: {},
          }),
          blocked,
        );
        assert.equal(
          (
            await executor.cancel({
              controlCapability: started.controlCapability,
              managementCapability: current.owner,
            })
          ).status,
          "requested",
        );
      }
      if (active) {
        assert.equal(
          await Promise.race([
            active.running.then(() => true),
            started.completion.then(() => false),
          ]),
          true,
        );
        const lockBeforeStop = fs.lstatSync(lockFile, { bigint: true });
        const lockRecordBeforeStop = fs.readFileSync(lockFile);
        let completionSettled = false;
        let cancellationSettled = false;
        const markCompletion = () => {
          completionSettled = true;
        };
        const markCancellation = () => {
          cancellationSettled = true;
        };
        void started.completion.then(markCompletion, markCompletion);
        const cancellation = executor.cancel({
          controlCapability: started.controlCapability,
          managementCapability: current.owner,
        });
        void cancellation.then(markCancellation, markCancellation);
        try {
          assert.equal(
            await Promise.race([
              active.stopping.then(() => true),
              cancellation.then(() => false),
            ]),
            true,
          );
          // 停止要求を受けただけでは、次のターンでも終了・清掃を始めない。
          await timers.setImmediate();
          assert.equal(cancellationSettled, false);
          assert.equal(completionSettled, false);
          assert.equal(notified, null);
          assert.equal(current.counts().cleanups, 0);
          const held = fs.lstatSync(lockFile, { bigint: true });
          assert.ok(held.isFile());
          assert.equal(held.dev, lockBeforeStop.dev);
          assert.equal(held.ino, lockBeforeStop.ino);
          assert.equal(held.birthtimeNs, lockBeforeStop.birthtimeNs);
          assert.deepEqual(fs.readFileSync(lockFile), lockRecordBeforeStop);
        } finally {
          active.confirmTermination();
          assert.deepEqual(await cancellation, {
            status: "requested",
            reason: "provider_cancellation_requested",
            cancellationRequested: true,
            processTerminationObserved: true,
          });
        }
      }
    } finally {
      release();
      active?.confirmTermination();
      result = await started.completion;
      assert.equal(result.homeLeaseReleased, true);
      assert.throws(() => fs.lstatSync(lockFile), { code: "ENOENT" });
      safeToClean = true;
    }
    const cancelled = mode === "cancel" || mode === "active_cancel";
    assert.equal(result.status, cancelled ? "cancelled" : "completed");
    if (cancelled) {
      assert.equal(result.cancellationRequested, true);
      assert.equal(result.cleanupConfirmed, true);
      assert.equal(result.normalizedResult, null);
      assert.equal(result.recoveryId, started.recoveryId);
    }
    assert.strictEqual(result, notified);
    if (active) {
      assert.equal(notifiedCleanup, 1);
      assert.equal(notifiedHome, "missing");
    }
    assert.equal(current.counts().cleanups, 1);
    assert.throws(() => fs.lstatSync(lockFile), { code: "ENOENT" });
    assert.deepEqual(
      await executor.cancel({
        controlCapability: started.controlCapability,
        managementCapability: current.owner,
      }),
      blocked,
    );
    assert.equal(current.counts().cleanups, 1);
    assert.throws(() => fs.lstatSync(lockFile), { code: "ENOENT" });
    await verifyRepeatedStartBlocked();
    assert.equal(acquisitions, 1);
  }
});

/**
 * 開始通知の保留・遅い拒否を、開始済みProcessの技術回収から分離する。
 * @responsibility 技術清掃は進め、内容受理とcompletionだけを通知join後に限定する。
 * @trace ERB-UT-023
 * @precondition 合成sessionとParser呼出し計数だけを使う。
 * @stimulus 通知resolve・reject・保留中取消の三経路。
 * @observation Parser回数、清掃回数、元ID、completionの未確定。
 * @oracle 保留中は清掃一回・Parser零、resolveだけParser一回。
 * @cleanup 各通知をsettleし、completionをjoin、module mockを復元する。
 * @boundary 実AI・Docker・Filesystem・保存の成立は主張しない。
 */
test("開始通知を待つ間も技術清掃し、通知成功後だけProvider内容を受理する", async () => {
  const ai = await import("@qual-lab/crdd-ai-adapter");
  let parses = 0;
  const mocked = mock.module(
    new URL(import.meta.resolve("@qual-lab/crdd-ai-adapter")).href,
    {
      namedExports: {
        ...ai,
        parseProviderResult: (
          ...args: Parameters<typeof ai.parseProviderResult>
        ) => {
          if (!("kind" in args[0]) || args[0].kind !== "authentication")
            parses++;
          return ai.parseProviderResult(...args);
        },
      },
    },
  );
  const resultModule = await import(
    new URL("../../src/lifecycle/attempt.ts?notification-join", import.meta.url)
      .href
  );
  const resultMock = mock.module(
    new URL("../../src/lifecycle/attempt.ts", import.meta.url).href,
    { namedExports: resultModule },
  );
  try {
    const isolated: typeof import("../../src/lifecycle/attempt.ts") =
      await import(
        new URL(
          "../../src/lifecycle/attempt.ts?notification-join",
          import.meta.url,
        ).href
      );
    const { start, cancel } = isolated;
    for (const mode of ["resolve", "reject", "cancel"] as const) {
      parses = 0;
      const f = fixture();
      let resolve!: () => void, reject!: (error: Error) => void;
      const pending = new Promise<void>((yes, no) => {
        resolve = yes;
        reject = no;
      });
      const state = {
        controls: new WeakMap(),
        ...f.isolation,
        callbacks: { onStarted: () => pending },
      };
      const started = start(state, f.plan, f.owner, f.reference);
      assert.equal(started.status, "started");
      if (started.status !== "started") continue;
      let completed = false;
      void started.completion.then(() => {
        completed = true;
      });
      for (let turns = 0; turns < 100 && f.counts().cleanups === 0; turns++)
        await Promise.resolve();
      assert.equal(f.counts().cleanups, 1);
      assert.equal(completed, false);
      assert.equal(parses, 0);
      assert.equal(f.calls.length, 9);
      if (mode === "cancel")
        await cancel(state, started.controlCapability, f.owner);
      if (mode === "reject") reject(Error("synthetic_late_rejection"));
      else resolve();
      const result = await started.completion;
      assert.equal(result.recoveryId, f.reference.recoveryId);
      assert.equal(result.cleanupConfirmed, true);
      assert.equal(result.providerRequestStarted, true);
      assert.deepEqual(f.counts(), { cleanups: 1, releases: 1 });
      assert.equal(parses, mode === "resolve" ? 1 : 0);
      assert.equal(
        result.status,
        mode === "resolve"
          ? "completed"
          : mode === "cancel"
            ? "cancelled"
            : "blocked",
      );
      assert.equal(
        result.reason,
        mode === "resolve"
          ? "provider_operation_completed"
          : mode === "cancel"
            ? "provider_operation_cancelled"
            : "executor_provider_start_observation_failed",
      );
      if (mode !== "resolve") assert.equal(result.normalizedResult, null);
    }
    const invalidResults: CompletionResult<"attempt">[] = [];
    for (const delayed of [false, true]) {
      parses = 0;
      const f = fixture(false, "{}");
      let finish!: () => void;
      const pending = new Promise<void>((resolve) => {
        finish = resolve;
      });
      const started = start(
        {
          controls: new WeakMap(),
          ...f.isolation,
          callbacks: { onStarted: () => (delayed ? pending : undefined) },
        },
        f.plan,
        f.owner,
        f.reference,
      );
      assert.equal(started.status, "started");
      if (started.status !== "started") continue;
      if (delayed) {
        for (let turns = 0; turns < 100 && f.counts().cleanups === 0; turns++)
          await Promise.resolve();
        assert.equal(f.counts().cleanups, 1);
        assert.equal(parses, 0);
        finish();
      }
      const result = await started.completion;
      assert.equal(parses, 1);
      assert.equal(result.status, "blocked");
      assert.equal(result.normalizedResult, null);
      assert.equal(result.resultSha256, null);
      assert.equal(result.resultBytes, 0);
      assert.deepEqual(f.counts(), { cleanups: 1, releases: 1 });
      invalidResults.push(result);
    }
    assert.deepEqual(invalidResults[0], invalidResults[1]);
  } finally {
    mocked.restore();
    resultMock.restore();
  }
});

/** 試験から明示的に到着または再開を通知する。 @trace ERB-UT-023 */
function createTestGate() {
  let resolve!: () => void;
  const promise = new Promise<void>((release) => {
    resolve = release;
  });
  return { promise, resolve };
}

/** 有限代役の即時処理を一巡させ、通知待ちの操作が先に完了しないことを照合する。 @trace ERB-UT-023 */
async function assertNoticeHoldsCompletion(completion: PromiseLike<unknown>) {
  assert.equal(
    await Promise.race([
      completion.then(() => "finished"),
      timers.setImmediate("waiting"),
    ]),
    "waiting",
  );
}

/**
 * 実在する隔離境界だけを有限代役にする。
 * @responsibility 元IDを清掃へ搬送し、通知を保存操作にしない。
 * @trace ERB-UT-023
 * @precondition 実資源を使用しない。
 * @stimulus 呼出し側が明示start・cancelを行う。
 * @observation 発行・清掃・Home解放と局所Receipt。
 * @oracle 各実行の元Promiseと通知を同じOwnerへ結合する。
 * @cleanup 呼出しCaseが全completionを待つ。
 * @boundary 実AI・Docker・Filesystem・保存の成立は主張しない。
 */
function fixture(
  busy = false,
  providerOutput?: string,
  operationId?: string,
  scenario: Readonly<{
    provider: "codex" | "claude";
    role: "executor" | "reviewer" | null;
  }> = { provider: "claude", role: "reviewer" },
) {
  const fields = attemptPlan();
  const request = {
    kind: "attempt" as const,
    input: "Review the synthetic candidate.",
    ...(scenario.role === null
      ? { purpose: "advice" as const, allowedReferences: ["AGENTS.md"] }
      : {
          purpose: "task" as const,
          taskRole: scenario.role,
          taskWorkload: SYNTHETIC_TASK_WORKLOAD,
        }),
    additionalHosts: [],
    selection: {
      provider: scenario.provider,
      modelIdentifier: scenario.provider === "codex" ? "gpt-6.1-sol" : "opus",
      identifierKind:
        scenario.provider === "codex" ? ("exact" as const) : ("alias" as const),
      reasoningEffort: "low" as const,
      purpose: scenario.role === null ? ("advice" as const) : ("task" as const),
    },
    target: {
      ...attemptTarget(fields, "C:/synthetic/work", paths.tmp),
      provider: scenario.provider,
      operationId: operationId ?? fields.operationId,
      workspaceProtection: SYNTHETIC_WORKSPACE_PROTECTION,
      ...(scenario.role === "reviewer" ? { reviewerMasks: [] } : {}),
    },
  };
  const plan = prepareAttempt(
    { randomBytes: (size) => Buffer.alloc(size, 1) },
    request,
    paths,
  );
  assert.ok(plan, `${scenario.provider}:${scenario.role ?? "advice"}`);
  const owner = {};
  const reference = {
    recoveryId: "docker-task.11111111-2222-4333-8444-555555555555",
    homeBinding: plan.stableLogicalHomeBindingHash,
    recoveryCapability: {},
  };
  const calls: string[] = [];
  let cleanups = 0,
    releases = 0;
  let providerGate:
    | { running: () => void; stopping: () => void; terminated: Promise<void> }
    | undefined;
  const holdProvider = () => {
    const running = createTestGate();
    const stopping = createTestGate();
    const terminated = createTestGate();
    providerGate = {
      running: running.resolve,
      stopping: stopping.resolve,
      terminated: terminated.promise,
    };
    return {
      running: running.promise,
      stopping: stopping.promise,
      confirmTermination: terminated.resolve,
    };
  };
  const isolation: Pick<
    AttemptState,
    "acquireHomeLease" | "prepareIsolation" | "executeIsolation"
  > = {
    acquireHomeLease: () =>
      busy
        ? {
            status: "blocked",
            reason: "lock_exists",
            reference: null,
            cleanupConfirmed: true,
            descriptorClosed: true,
          }
        : {
            status: "acquired",
            lock: {
              assertLive: () => true,
              release: () => {
                releases++;
                return true;
              },
            },
          },
    ...bindIsolationSteps({
      start: (step) => {
        calls.push(step.key);
        if (step.key === "start_provider_attached" && providerGate) {
          const gate = providerGate;
          return {
            wait: async () => {
              gate.running();
              await gate.terminated;
              return {
                status: null,
                signal: "SIGTERM",
                stdout: "",
                stderr: "",
                outputExceeded: false,
              };
            },
            terminateAndWait: async () => {
              gate.stopping();
              await gate.terminated;
              return true;
            },
          };
        }
        const stdout =
          step.action === "create"
            ? "a".repeat(64)
            : step.key === "start_subscription_auth_probe_attached"
              ? scenario.provider === "codex"
                ? "Logged in using ChatGPT"
                : JSON.stringify({
                    loggedIn: true,
                    authMethod: "claude.ai",
                    apiProvider: "firstParty",
                    forcedLoginMethod: "claudeai",
                    subscriptionType: "max",
                  })
              : step.key === "start_provider_attached"
                ? (providerOutput ??
                  JSON.stringify({
                    type: "result",
                    subtype: "success",
                    is_error: false,
                    num_turns: 1,
                    total_cost_usd: 0,
                    result: JSON.stringify({
                      decision: "approved",
                      summary: "Synthetic review.",
                      findings: [],
                    }),
                  }))
                : "";
        return {
          wait: async () => ({
            status: 0,
            signal: null,
            stdout,
            stderr: "",
            outputExceeded: false,
          }),
          terminateAndWait: async () => true,
        };
      },
      cleanup: (snapshot) => {
        cleanups++;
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
  };
  const state: Pick<AttemptState, "controls"> = { controls: new WeakMap() };
  const execution = {
    start: (callbacks: ExecutorCallbacks<"attempt"> = {}) =>
      start({ ...state, ...isolation, callbacks }, plan, owner, reference),
    cancel: (control: unknown) => cancel(state, control, owner),
  };
  return {
    execution,
    isolation,
    plan,
    owner,
    reference,
    request,
    calls,
    holdProvider,
    counts: () => ({ cleanups, releases }),
  };
}

/** 開始は元の呼出しに一度だけ通知し、不達なら技術回収後も成功にしない。 @trace ERB-UT-023 */
test("現行の開始通知は操作別の固定観測を一回だけ渡し、通知拒否で成功しない", async () => {
  const attempts = [
    { fixture: fixture(false, undefined, "OP-234567"), mode: "accept" },
    { fixture: fixture(false, undefined, "OP-345678"), mode: "throw" },
    { fixture: fixture(false, undefined, "OP-456789"), mode: "reject" },
    { fixture: fixture(true, undefined, "OP-567890"), mode: "busy" },
  ] as const;
  await Promise.all(
    attempts.map(async ({ fixture: f, mode }) => {
      const events: string[] = [];
      const starts: unknown[] = [];
      const started = f.execution.start({
        onDiagnostic(notice) {
          events.push(notice.event);
        },
        onStarted(observation) {
          starts.push(observation);
          events.push("started");
          if (mode === "throw") throw Error("synthetic_start_callback_throw");
          if (mode === "reject")
            return Promise.reject(Error("synthetic_start_callback_reject"));
        },
      });
      const result = await started.completion;
      if (mode === "busy") {
        assert.equal(started.status, "blocked");
        assert.equal(starts.length, 0);
        assert.deepEqual(events, []);
        assert.equal(f.calls.length, 0);
        return;
      }
      assert.equal(started.status, "started");
      assert.ok(result);
      const success = mode === "accept";
      assert.equal(result.status, success ? "completed" : "blocked");
      assert.equal(
        result.reason,
        success
          ? "provider_operation_completed"
          : "executor_provider_start_observation_failed",
      );
      assert.equal(result.providerRequestStarted, true);
      assert.equal(result.cleanupConfirmed, true);
      assert.equal(result.recoveryId, f.reference.recoveryId);
      assert.deepEqual(f.counts(), { cleanups: 1, releases: 1 });
      assert.deepEqual(events, [
        "coordinator_provider_boundary_configured",
        "started",
        "coordinator_provider_boundary_settled",
      ]);
      assert.deepEqual(starts, [
        {
          event: "coordinator_provider_process_started",
          provider: "claude",
          taskRole: "reviewer",
          operationId: f.plan.operationId,
        },
      ]);
      assert.equal(Object.isFrozen(starts[0]), true);
      if (!success) assert.equal(result.normalizedResult, null);
    }),
  );
});

/**
 * 実際の準備を通し、役割別の固定設定だけを開始時の診断へ搬送する。
 * @responsibility 編集・レビュー・助言の構成と、診断の非公開欄を全文で確認する。
 * @trace ERB-UT-023
 * @boundary 実準備と有限隔離。外部Providerには送信しない。
 */
test("編集・レビュー・助言は実際の準備と同じ構成を初回診断に出す", async () => {
  for (const [provider, role, approval, sandbox, mount] of [
    ["codex", "executor", "approve_for_me", "implicit", "read_write"],
    ["codex", "reviewer", "never", "read_only", "read_only"],
    ["codex", null, "never", "read_only", null],
    ["claude", null, "not_applicable", "not_applicable", null],
  ] as const) {
    const operationId = "OP-654321";
    const f = fixture(false, "synthetic_invalid_completion", operationId, {
      provider,
      role,
    });
    const diagnostics: AttemptDiagnosticNotice[] = [];
    const observedRequests: number[] = [];
    const started = f.execution.start({
      onDiagnostic(notice) {
        diagnostics.push(notice);
        observedRequests.push(f.calls.length);
      },
    });
    assert.equal(started.status, "started");
    const result = await started.completion;
    assert.equal(result.cleanupConfirmed, true);
    assert.equal(result.recoveryId, f.reference.recoveryId);
    assert.deepEqual(diagnostics[0], {
      event: "coordinator_provider_boundary_configured",
      taskRole: role,
      provider,
      operationId,
      approvalModeConfigured: approval,
      sandboxModeConfigured: sandbox,
      workspaceMountModeConfigured: mount,
      rootFilesystemReadOnlyConfigured: true,
      nonRootUserConfigured: true,
      workdirConfigured: true,
    });
    assert.deepEqual(observedRequests, [0, 9]);
    assert.deepEqual(f.counts(), { cleanups: 1, releases: 1 });
  }
});

/**
 * 任意通知の未登録と受動通知の拒否を完了条件へ混同しない。
 * @responsibility 保存やACKなしで技術結果を返す境界を固定する。
 * @trace ERB-UT-023
 * @precondition 有効な合成計画と元参照。
 * @stimulus 未登録、受動通知のsync throw／async reject。
 * @observation 同じ結果object、九要求、清掃・解放各一回。
 * @oracle 上位の保存fieldを生成せず技術完了を維持する。
 * @cleanup 各completionと拒否観測を待つ。
 * @boundary 実AI・Docker・Filesystem・保存の成立は主張しない。
 */
test("通知なしでも技術完了し、受動通知失敗は同じ結果を変えない", async () => {
  let completionWithoutNotifications: unknown;
  for (const mode of ["absent", "throw", "reject"]) {
    const f = fixture();
    let notified: unknown = null;
    const diagnostics: AttemptDiagnosticNotice[] = [];
    const callbacks: ExecutorCallbacks<"attempt"> =
      mode === "absent"
        ? {}
        : {
            onCompleted: (result) => {
              notified = result;
              if (mode === "throw") throw Error("synthetic");
              return Promise.reject(Error("synthetic"));
            },
            onDiagnostic: (notice) => {
              diagnostics.push(notice);
              if (mode === "throw") throw Error("synthetic");
              return Promise.reject(Error("synthetic"));
            },
          };
    const started = f.execution.start(callbacks);
    assert.equal(started.status, "started");
    if (started.status !== "started") continue;
    const result = await started.completion;
    assert.equal(result.status, "completed");
    assert.equal(result.reason, "provider_operation_completed");
    assert.equal(result.cleanupConfirmed, true);
    assert.equal(result.homeLeaseReleased, true);
    assert.equal(f.calls.length, 9);
    assert.deepEqual(f.counts(), { cleanups: 1, releases: 1 });
    assert.equal(result.recoveryId, f.reference.recoveryId);
    if (mode !== "absent") {
      assert.deepEqual(result, completionWithoutNotifications);
      assert.equal(notified, result);
      assert.deepEqual(
        diagnostics.map((notice) => notice.event),
        [
          "coordinator_provider_boundary_configured",
          "coordinator_provider_boundary_settled",
        ],
      );
      for (const notice of diagnostics) {
        assert.equal(notice.operationId, f.plan.operationId);
        assert.equal(notice.provider, f.plan.provider);
        assert.equal("commands" in notice, false);
        assert.equal("providerHomeSourcePath" in notice, false);
      }
      const configured = diagnostics[0];
      assert.ok(
        configured?.event === "coordinator_provider_boundary_configured",
      );
      assert.deepEqual(
        Object.keys(configured).sort(),
        [
          "event",
          "taskRole",
          "provider",
          "operationId",
          "approvalModeConfigured",
          "sandboxModeConfigured",
          "workspaceMountModeConfigured",
          "rootFilesystemReadOnlyConfigured",
          "nonRootUserConfigured",
          "workdirConfigured",
        ].sort(),
      );
    } else {
      completionWithoutNotifications = result;
      assert.equal(diagnostics.length, 0);
    }
    for (const name of ["recoveryCompleted", "recoveryFinalizationCapability"])
      assert.equal(name in result, false);
  }
});

/**
 * 必要通知の拒否と清掃用ID保持を独立に照合する。
 * @responsibility 通知先の失敗で次要求を発行せず、取得済みIDを失わない。
 * @trace ERB-UT-023
 * @precondition 失敗先を一つだけ選ぶ。
 * @stimulus 発行予定、Receipt、資源終了、清掃終了のthrow／reject。
 * @observation 次要求数、ID、Home解放と元参照。
 * @oracle 保存判断を受け取らず技術清掃を各一回行う。
 * @cleanup 全completionを待つ。
 * @boundary 実AI・Docker・Filesystem・保存の成立は主張しない。
 */
test("必要通知の例外・拒否は次のEffectを止め、元Receiptと解放事実を保持する", async () => {
  for (const name of [
    "onCommandSubmitting",
    "onResourceCreated",
    "onResourcesClosed",
    "onCleanupCompleted",
  ] as const)
    for (const asynchronous of [false, true]) {
      const f = fixture();
      /**
       * 必須通知の拒否を同期例外で刺激する。
       * @responsibility 必須通知の拒否を同期例外で刺激する
       * @trace ERB-UT-023
       * @precondition 合成計画・有限Handle・メモリ内観測のみ。
       * @stimulus 必須通知の拒否を同期例外で刺激する。
       * @observation 構築した候補、有限応答または検出した例外。
       * @oracle 呼出し元の対照試験へ固定入力・観測を渡し、実処理の成功を捏造しない。
       * @cleanup 実資源の所有は呼出し元Caseに残し、構築した合成値自体に解放処理はない。
       * @boundary 実AI・Docker・Filesystem・保存の成立は主張しない。
       */
      const refuse = () => {
        if (asynchronous) return Promise.reject(Error("synthetic"));
        throw Error("synthetic");
      };
      const closure: AttemptTerminalObservation[] = [];
      const started = f.execution.start({
        onResourcesClosed: (observation) => {
          closure.push(observation);
        },
        [name]: refuse,
      });
      assert.equal(started.status, "started");
      if (started.status !== "started") continue;
      const result = await started.completion;
      assert.equal(result.status, "blocked");
      assert.equal(result.homeLeaseReleased, true);
      assert.equal(result.recoveryId, f.reference.recoveryId);
      assert.deepEqual(f.counts(), { cleanups: 1, releases: 1 });
      assert.equal(
        f.calls.length,
        name === "onCommandSubmitting"
          ? 0
          : name === "onResourceCreated"
            ? 1
            : 9,
      );
      if (name === "onCommandSubmitting") {
        assert.equal(
          result.reason,
          "docker_resource_submission_record_unavailable",
        );
        assert.equal(result.providerRequestStarted, false);
        assert.equal(result.cleanupConfirmed, true);
        assert.equal(closure.length, 1);
        assert.equal(closure[0]?.recoveryId, f.reference.recoveryId);
        assert.ok(closure[0]?.resources?.length);
        assert.ok(
          closure[0].resources.every(
            ({ observation }) => observation === "not_requested",
          ),
        );
      }
      if (name === "onResourceCreated") {
        assert.equal(closure.length, 1);
        assert.equal(closure[0]?.recoveryId, f.reference.recoveryId);
        for (const snapshot of [
          closure[0]?.resourceSnapshot,
          result.resourceSnapshot,
        ]) {
          const resource = snapshot?.resources.find(
            ({ key }) => key === "create_subscription_auth_probe",
          );
          assert.equal(resource?.request, "issued");
          assert.equal(resource?.identity.dockerId, "a".repeat(64));
        }
      }
    }
});

/**
 * 通知待機中の取消とHome競合をEffectなしへ閉じる。
 * @responsibility 未開始を清掃・Home解放済みへ昇格しない。
 * @trace ERB-UT-023
 * @precondition 同じ元Control・Ownerを使う。
 * @stimulus intent通知待ち中の取消、又はHome競合。
 * @observation 要求0、未発行通知一回、exact回復ID。
 * @oracle 保留通知を待ち終えてから同じ試行を終える。
 * @cleanup 保留Promiseを解放しcompletionを待つ。
 * @boundary 実AI・Docker・Filesystem・保存の成立は主張しない。
 */
test("通知待機中の取消は未発行を通知し、Home競合は同IDの未開始結果を返す", async () => {
  let enter!: () => void, finish!: () => void;
  const entered = new Promise<void>((resolve) => {
      enter = resolve;
    }),
    release = new Promise<void>((resolve) => {
      finish = resolve;
    });
  const f = fixture();
  let notIssued = 0;
  const started = f.execution.start({
    onCommandSubmitting: async () => {
      enter();
      await release;
    },
    onCommandNotIssued: () => {
      notIssued++;
    },
  });
  assert.equal(started.status, "started");
  if (started.status !== "started") return;
  await entered;
  await f.execution.cancel(started.controlCapability);
  finish();
  const result = await started.completion;
  assert.equal(result.status, "cancelled");
  assert.equal(f.calls.length, 0);
  assert.equal(notIssued, 1);
  assert.deepEqual(f.counts(), { cleanups: 1, releases: 1 });
  const busy = fixture(true);
  const rejected = busy.execution.start();
  assert.equal(rejected.status, "blocked");
  assert.equal(rejected.recoveryId, busy.reference.recoveryId);
  if (rejected.status !== "blocked") return;
  assert.equal(rejected.cleanupConfirmed, false);
  assert.equal(rejected.manualRecoveryRequired, true);
  assert.equal(busy.calls.length, 0);
  assert.deepEqual(busy.counts(), { cleanups: 0, releases: 0 });
});

/**
 * 本体の発行を必須保存通知の完了まで待ち、失敗や取消後は発行しない。
 * @responsibility Provider要求前の順序、通知境界の分岐と元回復参照を固定する。
 * @trace ERB-UT-023
 * @boundary 現行Executorと有限隔離。書込みの耐久性はCoordinator側の検証で扱う。
 */
test("Provider要求は必須通知の完了後だけ発行する", async () => {
  const providerPurpose = "start_provider_attached";
  const beforeProvider = [
    "create_subscription_auth_probe",
    "start_subscription_auth_probe_attached",
    "create_internal_network",
    "create_egress_network",
    "create_proxy",
    "connect_proxy_egress",
    "create_provider",
    "start_proxy",
  ];
  for (const mode of ["success", "throw", "reject", "cancel"]) {
    const f = fixture();
    const entered = createTestGate();
    const saved = createTestGate();
    const events: string[] = [];
    let notIssued = 0;
    const started = f.execution.start({
      onCommandSubmitting(purpose) {
        if (purpose === providerPurpose) events.push("submit");
      },
      onProviderSubmitting() {
        events.push("save");
        if (mode === "throw") throw Error("synthetic_save_throw");
        if (mode === "reject")
          return Promise.reject(Error("synthetic_save_rejection"));
        entered.resolve();
        return saved.promise.then(() => {
          events.push("saved");
        });
      },
      onCommandNotIssued(purpose) {
        assert.equal(purpose, providerPurpose);
        notIssued++;
      },
      onStarted() {
        events.push("started");
      },
    });
    assert.equal(started.status, "started");
    if (mode === "success" || mode === "cancel") {
      let cancellation: ReturnType<typeof f.execution.cancel> | undefined;
      try {
        assert.equal(
          await Promise.race([
            entered.promise.then(() => "saving"),
            started.completion.then(() => "settled"),
            timers.setImmediate("no-notice"),
          ]),
          "saving",
        );
        await assertNoticeHoldsCompletion(started.completion);
        assert.deepEqual(f.calls, beforeProvider);
        assert.deepEqual(events, ["submit", "save"]);
        if (mode === "cancel") {
          cancellation = f.execution.cancel(started.controlCapability);
          assert.equal(
            await Promise.race([
              cancellation.then(({ status }) => status),
              timers.setImmediate("cancel-still-waiting"),
            ]),
            "requested",
          );
          await assertNoticeHoldsCompletion(started.completion);
          assert.deepEqual(f.calls, beforeProvider);
          assert.equal(notIssued, 0);
        }
      } finally {
        saved.resolve();
        await Promise.all([started.completion, cancellation]);
      }
    }
    const result = await started.completion;
    const succeeded = mode === "success";
    assert.equal(
      result.status,
      succeeded ? "completed" : mode === "cancel" ? "cancelled" : "blocked",
    );
    if (mode === "throw" || mode === "reject")
      assert.equal(
        result.reason,
        "docker_resource_submission_record_unavailable",
      );
    assert.equal(result.providerRequestStarted, succeeded);
    assert.equal(result.recoveryId, f.reference.recoveryId);
    assert.equal(result.cleanupConfirmed, true);
    assert.deepEqual(f.counts(), { cleanups: 1, releases: 1 });
    assert.equal(notIssued, mode === "cancel" ? 1 : 0);
    assert.deepEqual(
      f.calls,
      succeeded ? [...beforeProvider, providerPurpose] : beforeProvider,
    );
    assert.deepEqual(
      events,
      succeeded
        ? ["submit", "save", "saved", "started"]
        : mode === "cancel"
          ? ["submit", "save", "saved"]
          : ["submit", "save"],
    );
  }
});

/**
 * 作成予定を保存してから取り消した場合は、同じ用途・資源準備で未発行を通知する。
 * @responsibility 未発行通知の成功・例外・拒否で、元の通知相関と次要求0を確認する。
 * @trace ERB-UT-023
 * @boundary 現行Executorと有限隔離。製品の保存処置は代行しない。
 */
test("二つ目の作成予定後の取消は同じ資源準備で未発行を通知する", async () => {
  const target = "create_internal_network";
  const earlier = [
    "create_subscription_auth_probe",
    "start_subscription_auth_probe_attached",
  ];
  for (const mode of ["success", "throw", "reject"]) {
    const f = fixture();
    const entered = createTestGate();
    const resume = createTestGate();
    const submissions: ResourcePreparation[] = [];
    const notices: ResourcePreparation[] = [];
    const started = f.execution.start({
      onCommandSubmitting(purpose, resources) {
        if (purpose !== target) return;
        submissions.push(resources);
        entered.resolve();
        return resume.promise;
      },
      onCommandNotIssued(purpose, resources) {
        assert.equal(purpose, target);
        notices.push(resources);
        if (mode === "throw") throw Error("synthetic_not_issued_throw");
        if (mode === "reject")
          return Promise.reject(Error("synthetic_not_issued_rejection"));
      },
    });
    assert.equal(started.status, "started");
    let cancellation: ReturnType<typeof f.execution.cancel> | undefined;
    try {
      assert.equal(
        await Promise.race([
          entered.promise.then(() => "saving"),
          started.completion.then(() => "settled"),
          timers.setImmediate("no-notice"),
        ]),
        "saving",
      );
      await assertNoticeHoldsCompletion(started.completion);
      assert.deepEqual(f.calls, earlier);
      assert.deepEqual(notices, []);
      cancellation = f.execution.cancel(started.controlCapability);
      assert.equal(
        await Promise.race([
          cancellation.then(({ status }) => status),
          timers.setImmediate("cancel-still-waiting"),
        ]),
        "requested",
      );
      await assertNoticeHoldsCompletion(started.completion);
      assert.deepEqual(f.calls, earlier);
      assert.deepEqual(notices, []);
    } finally {
      resume.resolve();
      await Promise.all([started.completion, cancellation]);
    }
    const result = await started.completion;
    assert.equal(result.status, mode === "success" ? "cancelled" : "blocked");
    if (mode !== "success")
      assert.equal(
        result.reason,
        "docker_resource_submission_record_unavailable",
      );
    assert.equal(result.recoveryId, f.reference.recoveryId);
    assert.equal(result.cleanupConfirmed, true);
    assert.deepEqual(f.counts(), { cleanups: 1, releases: 1 });
    assert.deepEqual(f.calls, earlier);
    assert.equal(submissions.length, 1);
    assert.equal(notices.length, 1);
    const submission = submissions[0];
    assert.ok(submission);
    assert.equal(notices[0], submission);
    const unissued = submission.snapshot.resources.find(
      ({ key }) => key === target,
    );
    assert.ok(unissued);
    assert.equal(unissued.request, "not_issued");
    assert.equal(unissued.identity.dockerId, null);
    assert.equal(
      result.resourceSnapshot?.resources.find(({ key }) => key === target)
        ?.request,
      "not_issued",
    );
  }
});

/**
 * 不正な選定・参照は乱数と隔離Runtime構築より前に拒否する。
 * @responsibility 実ParserとFactoryへ接続し準備失敗のEffect零を確認する。
 * @trace ERB-UT-023
 * @precondition 隔離構築だけを有限代役へ替え、外部AI・Dockerは使わない。
 * @stimulus 未登録Model・種別差・動的項目と参照の重複・hole・Proxy、旧容量超の正常参照。
 * @observation 正例の準備成功と、負例の乱数・Runtime構築・Home取得零。
 * @oracle getter／Proxyを実行せず、Providerへ到達しない。
 * @cleanup Module代役を復元する。実資源は生成しない。
 * @boundary 実AI・Docker・Filesystem・保存の成立は主張しない。
 */
test("不正な選定・参照は乱数と隔離構築より前に拒否する", async () => {
  const ai = await import("@qual-lab/crdd-ai-adapter");
  let runtimes = 0,
    randoms = 0,
    homes = 0,
    traps = 0;
  const mocked = mock.module(
    new URL(import.meta.resolve("@qual-lab/crdd-docker-isolation")).href,
    {
      namedExports: {
        ...di,
        createDockerIsolationRuntime: () => {
          runtimes++;
          return {
            acquireHomeLease: () => {
              homes++;
              throw Error("home_forbidden");
            },
          };
        },
      },
    },
  );
  try {
    const {
      createAttemptExecutor: createExecutor,
    }: typeof import("../../src/lifecycle/attempt.ts") = await import(
      new URL(
        "../../src/lifecycle/attempt.ts?invalid-input-boundary",
        import.meta.url,
      ).href
    );
    const planned = ai.planExecution(
      {
        provider: "claude",
        purpose: "advice",
        modelSelection: {
          provider: "claude",
          modelIdentifier: "opus",
          identifierKind: "alias",
          reasoningEffort: "low",
        },
        allowedReferences: ["synthetic-reference"],
      },
      di.describeIsolationConfiguration("claude").locations.primary,
    );
    assert.ok(planned.plan);
    const plan = attemptPlan();
    const base = {
      kind: "attempt" as const,
      purpose: "advice" as const,
      input: "synthetic",
      additionalHosts: null,
      allowedReferences: ["ref-0"],
      selection: { ...plan.executionSelection, purpose: "advice" as const },
      target: {
        provider: plan.provider,
        operationId: plan.operationId,
        providerHomeSourcePath: plan.providerHomeSourcePath,
        providerHomeIdentityHash: plan.providerHomeIdentityHash,
        stableLogicalHomeBindingHash: plan.stableLogicalHomeBindingHash,
        workspaceSourcePath: "C:/synthetic/work",
        temporarySourcePath: "C:/synthetic/tmp",
      },
    };
    const options = {
      paths: {
        tmp: "C:/synthetic/tmp",
      },
    };
    const random = {
      randomBytes: (size: number) => {
        randoms++;
        return Buffer.alloc(size, 1);
      },
    };
    for (const count of [1, 257, 1024, 1025]) {
      randoms = 0;
      runtimes = 0;
      assert.ok(
        createExecutor(
          {
            ...base,
            allowedReferences: Array.from(
              { length: count },
              (_, i) => `ref-${i}-${"r".repeat(513)}`,
            ),
          },
          {
            ...options,
            settings: Object.freeze({
              windowsDirectory: "C:\\Windows",
              userHomeDirectory: "C:\\Users\\test",
            }),
          },
          random,
        ),
      );
      assert.equal(randoms, 2);
      assert.equal(runtimes, 0);
      assert.equal(homes, 0);
    }
    const dynamic = Object.defineProperty({ ...base.selection }, "provider", {
      enumerable: true,
      get() {
        traps++;
        throw Error("getter_forbidden");
      },
    });
    const proxy = new Proxy(["ref-0"], {
      getPrototypeOf() {
        traps++;
        throw Error("proxy_forbidden");
      },
    });
    const invalid: readonly unknown[] = [
      {
        ...base,
        selection: { ...base.selection, modelIdentifier: "unregistered-model" },
      },
      { ...base, selection: { ...base.selection, identifierKind: "exact" } },
      {
        ...base,
        selection: { ...base.selection, catalogIdentity: "not_input" },
      },
      { ...base, selection: dynamic },
      ...[["ref-0", "ref-0"], new Array(1), proxy].map((allowedReferences) => ({
        ...base,
        allowedReferences,
      })),
    ];
    for (const candidate of invalid) {
      randoms = 0;
      runtimes = 0;
      assert.equal(
        createExecutor(
          // @ts-expect-error 故障用unknownを公開入力境界へ搬送する。
          candidate,
          {
            ...options,
            settings: Object.freeze({
              windowsDirectory: "C:\\Windows",
              userHomeDirectory: "C:\\Users\\test",
            }),
          },
          random,
        ),
        null,
      );
      assert.equal(randoms, 0);
      assert.equal(runtimes, 0);
      assert.equal(homes, 0);
    }
    assert.equal(traps, 0);
  } finally {
    mocked.restore();
  }
});
