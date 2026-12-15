/**
 * 認証の固定構成と共通DI生涯への接続を反証する。
 * @responsibility 両Provider・二操作の構成、通知停止、Snapshotと終了条件を確認する。
 * @trace ERB-UT-016
 * @level UT
 * @scope 共通DI公開入口の有限代役のみ。実Docker・実AI・認証情報・Filesystem操作はない。DIの要求検査・分類はDocker Isolationの試験が所有する。
 * @boundary 公開Executor→認証固有構成→共通技術契約。物理終了はDI試験の責務。
 * @packageDocumentation
 */
import assert from "node:assert/strict";
import test from "node:test";
import type {
  IsolationCallbacks,
  IsolationSettings,
  IsolationExecutionResult,
  IsolationRequest,
  PreparedIsolation,
  ResourceSnapshot,
  ResourceTarget,
} from "@qual-lab/crdd-docker-isolation";
import * as original from "@qual-lab/crdd-docker-isolation";

/**
 * 代役の準備値に使う未発行の資源Snapshotを作る。
 * @responsibility 要求の資源keyと名前だけを写し、payload本文を含めない。
 * @trace ERB-UT-016
 * @input request: 代役が受け取った要求の複製。
 * @returns 全資源が未発行のSnapshot。
 * @effect N/A: 純粋計算。
 * @boundary Docker Isolationの準備・検査は再現しない。
 */
function plannedSnapshot(request: IsolationRequest): ResourceSnapshot {
  return {
    resources: request.resources.map((r) => ({
      key: r.key,
      identity: {
        kind: r.kind,
        dockerId: null,
        name: r.name,
        ownershipLabel: r.ownershipLabel,
      },
      request: "not_issued" as const,
      configuration: {
        image: r.kind === "container" ? r.image : null,
        command: null,
        environmentNames: null,
        mounts: null,
        networks: null,
        internal: r.kind === "network" ? r.internal : null,
      },
    })),
  };
}

/** 同じRoot入口の全認証構成と、通知拒否・未終了の負例を確認する。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-UT-016
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-UT-023=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
test("認証は上位管理領域と共通DIを使い非秘密Snapshotを返す", async (t) => {
  const owners = new WeakMap<object, IsolationRequest>();
  let mode = "normal",
    prepareCalls = 0,
    runCalls = 0;
  const requests: IsolationRequest[] = [];
  const cleanupRequests: ResourceTarget<"snapshot">[] = [];
  const capabilityInputs: unknown[][] = [];
  t.mock.module("@qual-lab/crdd-docker-isolation", {
    namedExports: {
      ...original,
      describeIsolationConfiguration(...args: ["codex" | "claude", unknown?]) {
        capabilityInputs.push(args);
        return original.describeIsolationConfiguration(args[0]);
      },
      cleanupIsolation(
        input: ResourceTarget<"snapshot">,
        callbacks: IsolationCallbacks = {},
      ) {
        const request = structuredClone(input);
        cleanupRequests.push(request);
        return {
          cancel: async () => ({
            cancellationRequested: true,
            processTerminationObserved: true,
          }),
          completion: Promise.resolve().then(
            async (): Promise<IsolationExecutionResult> => {
              let confirmed = true;
              try {
                for (const key of request.cleanupOrder) {
                  await callbacks.onCleanupSubmitting?.(key);
                  await callbacks.onCleanupCompleted?.(key);
                }
              } catch {
                confirmed = false;
              }
              return {
                failure: null,
                resources: request.resources,
                cancellationRequested: false,
                processTerminationConfirmed: true,
                notificationDeliveryConfirmed: confirmed,
                callbackRegistrationReleased: true,
                cleanup: {
                  confirmed,
                  configCleanupConfirmed: confirmed,
                  observations: [],
                },
              };
            },
          ),
        };
      },
      prepareIsolation(
        input: IsolationRequest,
        settings: IsolationSettings,
      ): PreparedIsolation | null {
        assert.equal(settings.windowsDirectory, "C:\\Windows");
        assert.equal(settings.userHomeDirectory, "C:\\Users\\test");
        assert.ok(Object.isFrozen(settings));
        prepareCalls++;
        const request = structuredClone(input);
        requests.push(request);
        const prepared = { resources: plannedSnapshot(request) };
        owners.set(prepared, request);
        return prepared;
      },
      executeIsolation(
        prepared: PreparedIsolation,
        callbacks: IsolationCallbacks,
      ) {
        const request = owners.get(prepared);
        assert.ok(request);
        const probe = request.resources.find((r) => r.key === "probe");
        const codex =
          probe?.kind === "container" &&
          probe.image ===
            original.describeIsolationConfiguration("codex").assets
              .fixedImageDigest;
        let cancelled = false;
        return {
          cancel: async () => {
            cancelled = true;
            return {
              cancellationRequested: true,
              processTerminationObserved: mode !== "unknown",
            };
          },
          completion: Promise.resolve().then(
            async (): Promise<IsolationExecutionResult> => {
              let resources: ResourceSnapshot = prepared.resources;
              let failure: IsolationExecutionResult["failure"] = null;
              try {
                for (const step of request.steps) {
                  await callbacks.onSubmitting?.(step);
                  if (step.action === "create") {
                    resources = {
                      resources: resources.resources.map((r, i) =>
                        r.key === step.resource
                          ? {
                              ...r,
                              request: "issued" as const,
                              identity: {
                                ...r.identity,
                                dockerId: (i + 1).toString(16).repeat(64),
                              },
                            }
                          : r,
                      ),
                    };
                    await callbacks.onCreated?.(step, resources);
                  }
                  if (step.action === "run") runCalls++;
                  const observation = {
                    status:
                      step.key === "start_probe_attached" &&
                      ["unconfirmed", "contradiction"].includes(mode)
                        ? 1
                        : 0,
                    signal: null,
                    outputExceeded: false,
                    stdout: codex
                      ? ""
                      : mode === "unconfirmed"
                        ? JSON.stringify({ loggedIn: false })
                        : JSON.stringify({
                            loggedIn: true,
                            authMethod: "claude.ai",
                            apiProvider: "firstParty",
                            subscriptionType: "max",
                            forcedLoginMethod: "claudeai",
                          }),
                    stderr: !codex
                      ? ""
                      : mode === "unconfirmed"
                        ? "Not logged in"
                        : "Logged in using ChatGPT",
                  };
                  callbacks.onCompleted?.(step, {
                    observation,
                    elapsedMs: 1,
                    errorCode: null,
                    classification: {
                      category:
                        observation.status === 0 ? "completed" : "nonzero_exit",
                      stdoutBytes: Buffer.byteLength(observation.stdout),
                      stderrBytes: Buffer.byteLength(observation.stderr),
                    },
                    exitClass: observation.status === 0 ? "zero" : "one",
                  });
                }
              } catch {
                failure = {
                  stepKey: null,
                  stage: "notification",
                  reason: "docker_isolation_notification_failed",
                  notification: "onCreated",
                  kind: "threw",
                  commandHandleObtained: true,
                  responseObserved: true,
                  exceptionCode: null,
                };
              }
              if (mode !== "unknown")
                for (const key of request.cleanupOrder) {
                  if (
                    resources.resources.find((r) => r.key === key)?.request ===
                    "not_issued"
                  )
                    continue;
                  await callbacks.onCleanupSubmitting?.(key);
                  await callbacks.onCleanupCompleted?.(key);
                }
              return {
                failure,
                resources,
                cancellationRequested: cancelled,
                processTerminationConfirmed: mode !== "unknown",
                notificationDeliveryConfirmed: !failure,
                callbackRegistrationReleased: true,
                cleanup: {
                  confirmed: mode !== "unknown",
                  configCleanupConfirmed: mode !== "unknown",
                  observations: [],
                },
              };
            },
          ),
        };
      },
    },
  });
  const { createExecutor, cleanupResources } = await import(
    "../../src/index.ts"
  );
  for (const provider of ["codex", "claude"] as const)
    for (const action of ["status", "login"] as const) {
      mode = "normal";
      const before = prepareCalls;
      const request = {
        kind: "authentication" as const,
        provider,
        action,
        providerHomeSourcePath: `C:\\runtime\\ProviderHomes\\${provider}`,
        suffix: "a".repeat(16),
        proxyToken: action === "login" ? "b".repeat(64) : null,
      };
      const settings = {
        windowsDirectory: "C:\\Windows",
        userHomeDirectory: "C:\\Users\\test",
      };
      const executor = createExecutor(request, {
        settings,
      });
      settings.windowsDirectory = "Z:\\changed";
      settings.userHomeDirectory = "Z:\\changed-home";
      assert.ok(executor);
      assert.equal(
        prepareCalls,
        before,
        "管理領域取得前のFactoryはDI実体を取得しない",
      );
      const notificationFailure = action === "login";
      let notified: unknown = null;
      const start = executor.start({
        callbacks: {
          onCompleted: (value) => {
            notified = value;
            if (notificationFailure) return Promise.reject(Error("synthetic"));
            throw Error("synthetic");
          },
        },
      });
      assert.equal(start.status, "started");
      assert.ok(start.status === "started");
      const result = await start.completion;
      await Promise.resolve();
      assert.strictEqual(notified, result);
      assert.equal(
        result.status,
        "completed",
        `${provider}/${action}:${result.reason}`,
      );
      assert.equal(result.cleanupConfirmed, true);
      assert.equal(result.authenticationConfirmed, true);
      assert.ok(result.resourceSnapshot);
      assert.equal(
        JSON.stringify(result.resourceSnapshot).includes("b".repeat(64)),
        false,
      );
      assert.equal(
        result.resourceSnapshot.resources.length,
        action === "login" ? 5 : 1,
      );
      const input = requests.at(-1);
      assert.ok(input);
      assert.equal(input.unreceiptedAbsence, "observe");
      assert.ok(
        input.resources.every(
          (r) =>
            r.kind !== "container" ||
            r.mounts.every((m) => m.target === "/provider-home"),
        ),
      );
      const probe = input.resources.find((r) => r.key === "probe");
      assert.ok(probe?.kind === "container");
      assert.equal(probe.network, null);
      const [home] = probe.mounts;
      assert.ok(home && !("kind" in home));
      assert.equal(home.readOnly, true);
      if (action === "login") {
        const login = input.steps.find((s) => s.key === "start_login_attached");
        assert.ok(login?.action === "run");
        assert.equal(login.mode, "interactive");
        assert.equal(login.timeoutMs, null);
        const configuration = input.resources.find((r) => r.key === "login");
        assert.ok(configuration?.kind === "container");
        assert.equal(configuration.tty, true);
        assert.deepEqual(
          Object.keys(configuration.environment).filter((k) =>
            k.toUpperCase().includes("PROXY"),
          ),
          [],
        );
        assert.deepEqual(input.proxy?.clients, ["login"]);
        assert.equal(input.proxy?.resource, "proxy");
        assert.equal(input.proxy?.environmentMode, "https");
      }
      assert.equal(executor.start({}).status, "blocked");
      const session = cleanupResources(
        {
          resources: result.resourceSnapshot,
          cleanupOrder: input.cleanupOrder,
          setupTimeoutMs: input.setupTimeoutMs,
          unreceiptedAbsence: input.unreceiptedAbsence,
          verifyLabelAbsence: input.verifyLabelAbsence,
          previouslyAbsent: [],
        },
        Object.freeze({
          windowsDirectory: "C:\\Windows",
          userHomeDirectory: "C:\\Users\\test",
        }),
      );
      const recovery = await session.completion;
      assert.equal(recovery.cleanup.confirmed, true);
      const cleanup = cleanupRequests.at(-1);
      assert.ok(cleanup);
      assert.equal(
        JSON.stringify(cleanup.resources),
        JSON.stringify(result.resourceSnapshot),
      );
      assert.deepEqual(cleanup.cleanupOrder, input.cleanupOrder);
      assert.equal(Object.hasOwn(cleanup, "discovery"), false);
    }
  for (const provider of ["codex", "claude"] as const)
    for (mode of ["receipt", "unknown", "unconfirmed", "contradiction"]) {
      const before = runCalls;
      const executor = createExecutor(
        {
          kind: "authentication",
          provider,
          action: "status",
          providerHomeSourcePath: `C:\\runtime\\ProviderHomes\\${provider}`,
          suffix: "a".repeat(16),
          proxyToken: null,
        },
        {
          settings: Object.freeze({
            windowsDirectory: "C:\\Windows",
            userHomeDirectory: "C:\\Users\\test",
          }),
        },
      );
      assert.ok(executor);
      const start = executor.start({
        callbacks: {
          onResourceCreated: () => {
            if (mode === "receipt") throw Error("save_failed");
          },
        },
      });
      assert.ok(start.status === "started");
      const result = await start.completion;

      assert.equal(
        result.status,
        mode === "unconfirmed" ? "completed" : "blocked",
      );
      if (mode === "receipt") {
        assert.equal(runCalls, before);
        assert.equal(
          result.reason,
          "provider_authentication_resource_receipt_unconfirmed",
        );
      }
      if (mode === "unknown") {
        assert.equal(result.cleanupConfirmed, false);
        assert.equal(result.processCompletionConfirmed, false);
      }
      if (mode === "unconfirmed")
        assert.equal(result.authenticationStatus, "unconfirmed");
      if (mode === "contradiction") {
        assert.equal(result.authenticationStatus, "unknown");
        assert.equal(result.authenticationConfirmed, false);
        assert.equal(
          result.reason,
          "provider_authentication_start_probe_attached_failed",
        );
      }
      assert.ok(result.resourceSnapshot?.resources[0]?.identity.dockerId);
    }
  let effects = 0;
  const valid = {
    kind: "authentication" as const,
    provider: "codex" as const,
    action: "status" as const,
    providerHomeSourcePath: "C:\\runtime\\ProviderHomes\\codex",
    suffix: "a".repeat(16),
    proxyToken: null,
  };
  const coercion = {
    toString() {
      effects++;
      return "a".repeat(16);
    },
  };
  for (const request of [
    { ...valid, suffix: coercion },
    { ...valid, suffix: 7 },
    { ...valid, providerHomeSourcePath: coercion },
    new Proxy(valid, {}),
  ])
    assert.equal(
      createExecutor(request as never, {
        settings: Object.freeze({
          windowsDirectory: "C:\\Windows",
          userHomeDirectory: "C:\\Users\\test",
        }),
      }),
      null,
    );
  const settings = Object.freeze({
    windowsDirectory: "C:\\Windows",
    userHomeDirectory: "C:\\Users\\test",
  });
  const getter = Object.defineProperty({}, "settings", {
    get() {
      effects++;
      return settings;
    },
    enumerable: true,
  });
  for (const options of [
    getter,
    new Proxy({ settings }, {}),
    { settings: 7 },
    { settings, extra: true },
    { settings, managementDirectory: "x" },
  ])
    assert.equal(createExecutor(valid, options as never), null);
  assert.equal(effects, 0);
  assert.ok(capabilityInputs.length > 0);
  assert.ok(capabilityInputs.every((args) => args.length === 1));
});

/**
 * 認証入口の設定検査をDIの公開規則へ一本化したことを確認する。
 * @responsibility Linux形式の設定をExecutor独自の規則で誤拒否せず、Windowsの不正値は従来どおり拒否する。
 * @trace ERB-UT-023
 * @precondition 実DIの設定検査を使う。process.platformは当該Case内だけ偽装し、必ず元へ戻す。
 * @stimulus Linux偽装下のLinux形式設定、Windows下の正規値・不正値・Linux形式設定でcreateExecutorを呼ぶ。
 * @observation createExecutorの戻り値がnullかどうか。
 * @oracle Linux偽装下のLinux形式設定は構築でき、Windowsの不正値とLinux形式設定はnullになる。
 * @cleanup process.platformの元のdescriptorを復元する。構築だけでstartしないため資源は作らない。
 * @boundary LinuxのDocker操作の拒否はDIの準備段階が所有し、本Caseは構築時の設定検査だけを扱う。
 */
test("認証の構築はDIの設定規則に従いLinux形式を誤拒否しない", async () => {
  const { createExecutor } = await import("../../src/index.ts");
  const request = (providerHomeSourcePath: string) => ({
    kind: "authentication" as const,
    provider: "codex" as const,
    action: "status" as const,
    providerHomeSourcePath,
    suffix: "a".repeat(16),
    proxyToken: null,
  });
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  assert.ok(platform);
  try {
    Object.defineProperty(process, "platform", { ...platform, value: "linux" });
    assert.notEqual(
      createExecutor(request("/home/test/.crdd/codex"), {
        settings: Object.freeze({ userHomeDirectory: "/home/test" }),
      }),
      null,
    );
    assert.equal(
      createExecutor(request("/home/test/.crdd/codex"), {
        settings: Object.freeze({
          windowsDirectory: "C:\\Windows",
          userHomeDirectory: "C:\\Users\\test",
        }),
      }),
      null,
    );
  } finally {
    Object.defineProperty(process, "platform", platform);
  }
  assert.equal(process.platform, platform.value);
  if (process.platform !== "win32") return;
  const windows = (settings: object) =>
    createExecutor(request("C:\\runtime\\ProviderHomes\\codex"), {
      settings: settings as never,
    });
  assert.notEqual(
    windows({
      windowsDirectory: "C:\\Windows",
      userHomeDirectory: "C:\\Users\\test",
    }),
    null,
  );
  for (const settings of [
    { windowsDirectory: "relative", userHomeDirectory: "C:\\Users\\test" },
    {
      windowsDirectory: "C:\\Windows",
      userHomeDirectory: "C:\\Users\\test",
      extra: true,
    },
    { userHomeDirectory: "/home/test" },
  ])
    assert.equal(windows(settings), null);
});
