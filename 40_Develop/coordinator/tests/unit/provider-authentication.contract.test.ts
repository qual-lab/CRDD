/**
 * 認証の上位保存・Home排他・再入場を実共通Lifecycleで確認する。
 * @responsibility 旧Command代役・Receipt補完を使わず、判断・保存と技術事実を接続する。
 * @trace ERB-UT-016
 * @level UT
 * @scope 実Coordinator・Executorの公開入口、Docker Isolation公開入口の有限代役とメモリ記録。実Docker・AIは使わない。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { installAuthenticationIsolationDouble } from "../support/authentication-isolation.ts";

// Docker Isolationの公開入口を、CoordinatorとExecutorを読み込む前に有限代役へ差し替える。
await installAuthenticationIsolationDouble();
const { createAuthenticationFixture } = await import(
  "../support/authentication.ts"
);
const { isExecutionProcessPoisoned } = await import(
  "../../src/lifecycle/host.ts"
);
const { runProviderHomeAuthentication, PROVIDER_AUTHENTICATION_INPUT_NOTICE } =
  await import("../../src/lifecycle/authentication.ts");
// 公開要求を受けるauthenticateProviderは、内部のrunProviderHomeAuthenticationとは別に検査する。
const { authenticateProvider: authenticateFromApi, getAuthenticationStatus } =
  await import("../../src/api.ts");
const STABLE_LOGICAL_HOME_BINDING_HASH = "a".repeat(64);

/**
 * Home観測拒否を旧Helperの終了不明へ誤変換しない。
 * @responsibility 未開始の拒否と回収未確認を分離する。
 * @trace ERB-UT-016
 * @precondition 本番の受付モジュールに有限のHome観測を接続する。
 * @stimulus 両Provider・status/loginへEffect 0、残存あり、不明の観測を渡す。
 * @observation 一次理由、清掃確認、回復分類とHome実体・排他取得・隔離設定の到達数。
 * @oracle 明示的Effect 0だけcleanとし、不明を成功へ変換しない。
 * @cleanup メモリ内代役のみ。実Home・Docker・AIへ接続しない。
 * @boundary 本番の受付と観測結果搬送。実OS観測の検証ではない。
 */
test("認証入口はHome観測の実Effectと回復分類を保持する", async (t) => {
  let processEffectIssued: boolean | undefined;
  let manualRecoveryRequired = true;
  const reason = "provider_home_node_observation_unavailable";
  const readHome = t.mock.fn(() => assert.fail("拒否後にHomeを利用しない"));
  const readIsolation = t.mock.fn(() => assert.fail("拒否後に隔離へ進まない"));
  const acquireHome = t.mock.fn(() =>
    assert.fail("拒否後にHome排他を取得しない"),
  );
  const executor = await import("@qual-lab/crdd-executor");
  const inspect = t.mock.fn((_provider: string) => ({
    status: "blocked",
    reason,
    processEffectIssued,
    manualRecoveryRequired,
    get providerHome() {
      return readHome();
    },
  }));
  const environment = t.mock.module(
    new URL("../../src/lifecycle/environment.ts", import.meta.url).href,
    {
      namedExports: {
        inspectProviderHomeCandidate: inspect,
        getIsolationSettings: readIsolation,
      },
    },
  );
  let executorMock: ReturnType<typeof t.mock.module> | undefined;
  try {
    executorMock = t.mock.module("@qual-lab/crdd-executor", {
      namedExports: { ...executor, acquireProviderHomeLock: acquireHome },
    });
    const module = new URL(
      "../../src/lifecycle/authentication.ts",
      import.meta.url,
    );
    module.searchParams.set("test", "home-observation");
    const { runProviderAuthenticationRequest } = (await import(
      module.href
    )) as typeof import("../../src/lifecycle/authentication.ts");
    for (const provider of ["codex", "claude"] as const)
      for (const action of ["status", "login"] as const)
        for (const [effect, requiresRecovery] of [
          [false, false],
          [false, true],
          [true, true],
          [undefined, true],
        ] as const) {
          processEffectIssued = effect;
          manualRecoveryRequired = requiresRecovery;
          inspect.mock.resetCalls();
          const result = await runProviderAuthenticationRequest(action, {
            provider,
          });
          assert.equal(result.reason, reason);
          assert.equal(result.provider, provider);
          assert.equal(result.action, action);
          assert.equal(result.authenticationStatus, "unknown");
          assert.equal(result.providerEffectIssued, false);
          assert.equal(
            result.cleanupConfirmed,
            effect === false && !requiresRecovery,
          );
          assert.equal(result.manualRecoveryRequired, requiresRecovery);
          assert.equal(inspect.mock.callCount(), 1);
          assert.deepEqual(inspect.mock.calls[0]?.arguments, [provider]);
          assert.equal(readHome.mock.callCount(), 0);
          assert.equal(acquireHome.mock.callCount(), 0);
          assert.equal(readIsolation.mock.callCount(), 0);
        }
  } finally {
    try {
      executorMock?.restore();
    } finally {
      environment.restore();
    }
  }
});

/**
 * 依存拒否がSUTへ捕捉されても試験Oracleの違反を失わせない。
 * @responsibility 未回収資源での完了呼出しを試験終了条件で検出する。
 * @trace ERB-UT-016
 * @precondition 共通DIの有限代役とメモリ内認証記録だけを使用する。
 * @stimulus 完了済み記録を未回収へ変異し、完了依存を直接呼ぶ。
 * @observation false返却と終了時Oracleの失敗。
 * @oracle 呼出し側がfalseを処理しても試験自体の違反が残る。
 * @cleanup 有限DIのCompletionを待つ。実Docker・AIは使用しない。
 */
test("認証fixtureは未回収での完了呼出しを終了時にも検出する", async () => {
  const checks: Array<() => void> = [];
  const f = await createAuthenticationFixture({
    after: (check) => {
      checks.push(check);
    },
  });
  assert.equal((await f.run()).status, "completed");
  const current = f.record;
  assert.ok(current?.resources);
  f.seed({
    ...current,
    state: "active",
    resources: {
      ...current.resources,
      checkpoints: current.resources.checkpoints.map((checkpoint, index) =>
        index === 0
          ? {
              ...checkpoint,
              submission: "intent_saved",
              receiptSource: null,
              observation: "unknown",
            }
          : checkpoint,
      ),
    },
  });
  assert.equal(f.dependencies.completeRecovery(current), false);
  assert.equal(checks.length, 1);
  assert.throws(() => {
    for (const check of checks) check();
  }, /completion_before_resource_settlement/u);
});

test("上位認証は両Providerのstatus/loginでIntent・Receipt・最終保存を完了する", async (t) => {
  for (const provider of ["codex", "claude"] as const)
    for (const action of ["status", "login"] as const)
      await t.test(`${provider}:${action}`, async (t) => {
        const f = await createAuthenticationFixture(t, provider, action),
          result = await f.run();
        assert.equal(result.status, "completed", JSON.stringify(result));
        assert.deepEqual(Object.keys(result).sort(), [
          "action",
          "authenticationConfirmed",
          "authenticationStatus",
          "cleanupConfirmed",
          "credentialReported",
          "effectStateUnknown",
          "hostPathReported",
          "humanInteractive",
          "manualRecoveryRequired",
          "offering",
          "provider",
          "providerEffectIssued",
          "rawProviderOutputReported",
          "reason",
          "recoveryId",
          "repositoryMounted",
          "status",
          "workspaceMounted",
        ]);
        assert.equal(result.provider, provider);
        assert.equal(result.action, action);
        assert.equal(result.authenticationStatus, "confirmed");
        assert.equal(result.recoveryId, null);
        assert.equal(result.cleanupConfirmed, true);
        assert.equal(f.f.ids.size, 0);
        assert.equal(f.record?.state, "settled");
        assert.ok(f.record?.resources);
        assert.ok(
          f.record.resources.checkpoints.every(
            (item) =>
              item.receiptSource !== null && item.observation === "absent",
          ),
        );
        assert.ok(
          f.events.indexOf("receipt") >
            f.events.findIndex((event) =>
              event.startsWith("in_flight:create_"),
            ),
        );
        assert.ok(f.events.indexOf("settle") > f.events.lastIndexOf("cleanup"));
      });
});

test("必須保存の各拒否を後続Effect又は保存成功へ変換しない", async (t) => {
  for (const phase of [
    "intent",
    "receipt",
    "idle",
    "cleanup",
    "settle",
    "release",
  ] as const)
    await t.test(phase, async (t) => {
      const f = await createAuthenticationFixture(t);
      const deps = {
        ...f.dependencies,
        setRecoveryCommandState: (
          ...args: Parameters<typeof f.dependencies.setRecoveryCommandState>
        ) =>
          (phase === "intent" && args[1] === "in_flight") ||
          (phase === "idle" && args[1] === "idle")
            ? false
            : f.dependencies.setRecoveryCommandState(...args),
        recordResource: (
          record: Parameters<typeof f.dependencies.recordResource>[0],
          event: unknown,
        ) => {
          const kind = (event as { event: string }).event;
          return (phase === "receipt" && kind === "receipt") ||
            (phase === "cleanup" && kind === "cleanup")
            ? false
            : f.dependencies.recordResource(record, event);
        },
        completeRecovery:
          phase === "settle" ? () => false : f.dependencies.completeRecovery,
      };
      if (phase === "release") f.releaseConfirmed = false;
      const result = await runProviderHomeAuthentication(
        "claude",
        "login",
        f.home,
        f.hash,
        deps,
      );
      assert.equal(result.status, "blocked", phase);
      assert.equal(result.cleanupConfirmed, false, phase);
      if (phase === "intent")
        assert.equal(
          f.f.calls.some((argv) => argv.includes("create")),
          false,
        );
      if (phase === "receipt" || phase === "idle") {
        assert.equal(f.record?.commandState, "in_flight");
        assert.equal(f.events.includes("settle"), false);
      }
    });
});

test("認証準備例外とHome競合は実行前に停止し解放不明も保持する", async (t) => {
  for (const mode of ["prepare", "release", "busy"] as const)
    await t.test(mode, async (t) => {
      const f = await createAuthenticationFixture(t);
      if (mode === "release") f.releaseConfirmed = false;
      const result = await runProviderHomeAuthentication(
        "claude",
        "login",
        f.home,
        f.hash,
        {
          ...f.dependencies,
          ...(mode === "busy"
            ? {
                acquireProviderHomeLock: () => ({
                  status: "blocked" as const,
                  reason: "lock_exists" as const,
                  reference: null,
                  cleanupConfirmed: true,
                  descriptorClosed: true,
                }),
              }
            : {
                createAuthentication: () => {
                  throw Error("synthetic_prepare_failed");
                },
              }),
        },
      );
      assert.equal(result.status, "blocked");
      assert.equal(f.f.calls.length, 0);
      assert.equal(
        f.events.filter((e) => e === "release").length,
        mode === "busy" ? 0 : 1,
      );
      if (mode === "release") assert.equal(result.cleanupConfirmed, false);
    });
});

test("認証は正規未ログイン・未知出力・回収不明を区別する", async (t) => {
  for (const provider of ["codex", "claude"] as const)
    for (const action of ["status", "login"] as const)
      for (const mode of ["not_logged_in", "unknown", "cleanup"] as const)
        await t.test(`${provider}:${action}:${mode}`, async (t) => {
          const f = await createAuthenticationFixture(t, provider, action);
          if (mode === "cleanup") f.f.configCleanupConfirmed = false;
          else
            f.f.observation = {
              status: 0,
              signal: null,
              stdout:
                provider === "claude" && mode === "not_logged_in"
                  ? '{"loggedIn":false}'
                  : "",
              stderr:
                provider === "codex" && mode === "not_logged_in"
                  ? "Not logged in"
                  : "",
              outputExceeded: false,
            };
          const result = await f.run();
          assert.equal(
            result.cleanupConfirmed,
            mode !== "cleanup",
            JSON.stringify(result),
          );
          if (mode !== "cleanup") {
            assert.ok("authenticationConfirmed" in result);
            assert.equal(result.authenticationConfirmed, false);
          }
          if (mode === "unknown" || mode === "cleanup" || action === "login")
            assert.equal(result.status, "blocked");
          else assert.equal(result.status, "completed");
        });
});

test("既存active記録は元回復参照を保持し不明読取りでfresh実行しない", async (t) => {
  for (const mode of [
    "in_flight",
    "read_unknown",
    "prior_action",
    "idle_before_intent",
  ] as const)
    await t.test(mode, async (t) => {
      const f = await createAuthenticationFixture(t);
      assert.equal((await f.run()).status, "completed");
      const previous = f.record;
      assert.ok(previous);
      f.seed({
        ...previous,
        state: "active",
        resources: mode === "idle_before_intent" ? null : previous.resources,
        commandState: mode === "in_flight" ? "in_flight" : "idle",
        commandPurpose: mode === "in_flight" ? "create_probe" : null,
        ...(mode === "prior_action"
          ? {
              action: "status" as const,
              recoveryId: `provider-auth.claude.status.${f.hash}`,
            }
          : {}),
      });
      f.resetLease();
      const calls = f.f.calls.length;
      const result = await runProviderHomeAuthentication(
        "claude",
        "login",
        f.home,
        f.hash,
        mode === "read_unknown"
          ? { ...f.dependencies, readResources: () => null }
          : f.dependencies,
      );
      if (mode === "idle_before_intent") {
        assert.equal(result.status, "completed", JSON.stringify(result));
        assert.ok(f.f.calls.length > calls);
      } else {
        assert.equal(result.status, "blocked");
        assert.equal(f.f.calls.length, calls);
        assert.ok("recoveryId" in result);
      }
    });
});

test("認証の清掃再入場はHome排他の失効・下位準備拒否を新規認証にしない", async (t) => {
  for (const mode of [
    "changed_during_read",
    "sync_refusal",
    "async_unknown",
    "changed_after_settle",
  ] as const)
    await t.test(mode, async (t) => {
      const f = await createAuthenticationFixture(t);
      assert.equal((await f.run()).status, "completed");
      const previous = f.record;
      assert.ok(previous?.resources);
      f.seed({
        ...previous,
        state: "active",
        resources: mode === "changed_after_settle" ? null : previous.resources,
      });
      f.resetLease();
      const callCount = f.f.calls.length;
      const releaseCount = f.events.filter(
        (event) => event === "release",
      ).length;
      let admissions = 0,
        dispatches = 0;
      const result = await runProviderHomeAuthentication(
        "claude",
        "login",
        f.home,
        f.hash,
        {
          ...f.dependencies,
          beginRecovery: (record) => {
            admissions++;
            return f.dependencies.beginRecovery(record);
          },
          readResources: (record) => {
            const value = f.dependencies.readResources(record);
            if (mode === "changed_during_read") f.live = false;
            return value;
          },
          cleanupAuthentication: (target, callbacks) => {
            dispatches++;
            if (mode === "sync_refusal")
              throw Error("cleanup_preparation_refused");
            if (mode === "async_unknown")
              return {
                cancel: async () => ({
                  cancellationRequested: true,
                  processTerminationObserved: false,
                }),
                completion: Promise.reject(Error("cleanup_completion_unknown")),
              };
            return f.dependencies.cleanupAuthentication(target, callbacks);
          },
          completeRecovery: (record) => {
            const complete = f.dependencies.completeRecovery(record);
            if (mode === "changed_after_settle") f.live = false;
            return complete;
          },
        },
      );
      assert.equal(result.status, "blocked");
      assert.equal(result.cleanupConfirmed, false);
      assert.ok("recoveryId" in result);
      assert.equal(result.recoveryId, previous.recoveryId);
      assert.equal(result.providerEffectIssued, false);
      assert.equal(admissions, 1);
      assert.equal(
        dispatches,
        mode === "changed_during_read" || mode === "changed_after_settle"
          ? 0
          : 1,
      );
      assert.equal(f.f.calls.length, callCount);
      assert.equal(
        f.record?.state,
        mode === "changed_after_settle" ? "settled" : "active",
      );
      assert.equal(
        f.events.filter((event) => event === "release").length - releaseCount,
        mode === "async_unknown" ? 0 : 1,
      );
    });
});

test("技術Completion直前のHome Owner喪失は最終記録・settleを発行しない", async (t) => {
  const f = await createAuthenticationFixture(t);
  let finalRecords = 0,
    settles = 0;
  const result = await runProviderHomeAuthentication(
    "claude",
    "login",
    f.home,
    f.hash,
    {
      ...f.dependencies,
      createAuthentication: (request, options) => {
        const executor = f.dependencies.createAuthentication(request, options);
        assert.ok(executor);
        return {
          ...executor,
          start(input) {
            const started = executor.start(input);
            if (started.status !== "started") return started;
            return {
              ...started,
              completion: started.completion.then((value) => {
                assert.equal(value.cleanupConfirmed, true);
                f.live = false;
                return value;
              }),
            };
          },
        };
      },
      recordResource: (record, event) => {
        if ((event as { event: string }).event === "cleanup") finalRecords++;
        return f.dependencies.recordResource(record, event);
      },
      completeRecovery: () => {
        settles++;
        return true;
      },
    },
  );
  assert.equal(result.status, "blocked");
  assert.ok("recoveryId" in result);
  assert.equal(result.recoveryId, f.record?.recoveryId);
  assert.equal(finalRecords, 0);
  assert.equal(settles, 0);
  assert.equal(f.f.ids.size, 0);
  assert.equal(f.record?.state, "active");
});

test("通知中の上位Owner喪失後はidle・settledと後続実行へ進めない", async (t) => {
  const f = await createAuthenticationFixture(t),
    deps = {
      ...f.dependencies,
      recordResource: (
        record: Parameters<typeof f.dependencies.recordResource>[0],
        event: unknown,
      ) => {
        const saved = f.dependencies.recordResource(record, event);
        if ((event as { event: string }).event === "receipt") f.live = false;
        return saved;
      },
    };
  const result = await runProviderHomeAuthentication(
    "claude",
    "login",
    f.home,
    f.hash,
    deps,
  );
  assert.equal(result.status, "blocked");
  assert.equal(result.cleanupConfirmed, false);
  assert.equal(f.record?.state, "active");
  assert.equal(f.record?.commandState, "in_flight");
  assert.equal(f.events.includes("settle"), false);
});

/**
 * 正式APIの不正要求と事前取消を実技術観測の前に拒否する。
 * @responsibility Home Path・任意引数・accessorを公開要求へ通さない。
 * @trace ERB-UT-016
 * @precondition 不正値または取消済みの要求だけを利用する。
 * @stimulus Proxy、getter、余剰Key、不正Providerと取消を与える。
 * @observation 拒否結果とgetterの実行数。
 * @oracle input_invalid又はcancelledでEffectなし、getter 0。
 * @cleanup N/A: 実認証・Docker・Home観測を発行しない。
 * @boundary ERB-UT-016=Unit: 正式認証要求の閉形式。
 */
test("正式認証APIは秘密Path・accessor・不正Providerと事前取消を拒否する", async () => {
  let hooks = 0;
  const getter = {
    get provider() {
      hooks += 1;
      return "codex";
    },
  };
  const ownSignal = new AbortController().signal;
  Object.defineProperty(ownSignal, "aborted", {
    get() {
      hooks += 1;
      return false;
    },
  });
  const invalidSignals = [
    null,
    { aborted: false },
    {
      get aborted() {
        hooks += 1;
        return false;
      },
    },
    new Proxy(new AbortController().signal, {
      get() {
        hooks += 1;
        return false;
      },
    }),
    Object.create(AbortSignal.prototype),
    ownSignal,
  ];
  for (const operation of [getAuthenticationStatus, authenticateFromApi]) {
    for (const signal of invalidSignals) {
      const result = await operation(
        { provider: "codex" },
        signal as AbortSignal,
      );
      assert.equal(result.reason, "provider_authentication_signal_invalid");
      assert.equal(result.providerEffectIssued, false);
    }
    for (const request of [
      null,
      { provider: "other" },
      { provider: "codex", home: "fixture" },
      getter,
      new Proxy(
        { provider: "codex" },
        {
          ownKeys() {
            hooks += 1;
            return ["provider"];
          },
        },
      ),
    ]) {
      const result = await operation(
        request as Parameters<typeof operation>[0],
      );
      assert.equal(result.reason, "provider_authentication_input_invalid");
      assert.equal(result.providerEffectIssued, false);
    }
    const controller = new AbortController();
    controller.abort();
    assert.equal(
      (await operation({ provider: "codex" }, controller.signal)).reason,
      "provider_authentication_cancelled",
    );
  }
  for (const signal of invalidSignals) {
    const result = await runProviderHomeAuthentication(
      "codex",
      "status",
      "C:\\fixture\\ProviderHomes\\codex",
      STABLE_LOGICAL_HOME_BINDING_HASH,
      undefined,
      signal as AbortSignal,
    );
    assert.equal(result.reason, "provider_authentication_signal_invalid");
    assert.equal(result.providerEffectIssued, false);
  }
  assert.equal(hooks, 0);
});

/**
 * 秘密code入力前の固定案内が非表示と一回入力を明示することを検証する。
 *
 * @responsibility Human-only認証の誤った重複入力を防ぐ表示契約を検証する。
 * @trace ERB-UT-016
 * @precondition 案内は秘密値を受け取らない固定文字列である。
 * @stimulus 公開された入力案内を取得する。
 * @observation 非表示、一度だけ、結果まで再入力しないという三条件を観測する。
 * @oracle 三条件が同じ案内に存在し、秘密code値やProvider出力を補間しない。
 * @cleanup N/A: 固定文字列の検査で外部資源を作らない。
 * @boundary ERB-UT-016=Direct Boundary: coordinator Test Source→対象契約
 */
test("再認証は秘密codeの非表示と一回入力を事前案内する", () => {
  assert.match(PROVIDER_AUTHENTICATION_INPUT_NOTICE, /画面に表示されません/u);
  assert.match(PROVIDER_AUTHENTICATION_INPUT_NOTICE, /一度だけ貼り付け/u);
  assert.match(
    PROVIDER_AUTHENTICATION_INPUT_NOTICE,
    /結果が出るまで再入力しない/u,
  );
});

/** 取得初期化失敗はProvider前で停止し、fd不明だけ既存Process停止へ接続する。 @trace ERB-UT-016 */
test("認証Home取得は競合・初期化残存・descriptor不明を区別する", async (t) => {
  const f = await createAuthenticationFixture(t);
  for (const mode of ["busy", "write", "close"] as const) {
    const result = await runProviderHomeAuthentication(
      "claude",
      "login",
      f.home,
      f.hash,
      {
        ...f.dependencies,
        acquireProviderHomeLock: () => ({
          status: "blocked",
          reason:
            mode === "busy" ? "lock_exists" : "lock_initialization_failed",
          reference: null,
          cleanupConfirmed: mode === "busy",
          descriptorClosed: mode !== "close",
        }),
      },
    );
    assert.equal(result.status, "blocked");
    assert.equal(f.f.calls.length, 0);
    assert.equal(result.cleanupConfirmed, mode === "busy");
    assert.equal(
      "manualRecoveryRequired" in result && result.manualRecoveryRequired,
      mode !== "busy",
    );
    assert.equal(
      "processRestartRequired" in result && result.processRestartRequired,
      mode === "close",
    );
    assert.equal(isExecutionProcessPoisoned(), mode === "close");
    assert.equal(JSON.stringify(result).includes(f.home), false);
    assert.equal(f.events.includes("begin"), false);
  }
});
