/**
 * Executorの試行終端の公開照合と、Docker Isolationの実行入口を有限代役にする試験補助。
 * @packageDocumentation
 * @responsibility Coordinatorの分割保存がExecutorの終端証跡を照合する経路と、公開Executorへ渡す隔離実行を観測可能にする。
 * @trace ERB-IT-014
 * @trace ERB-IT-003
 * @boundary tests専用。終端証跡の生成・照合規則と結果の組み立てはExecutor、要求検査・argv・物理回収はDocker Isolationの試験が所有する。
 * @effect Process内のModule差し替えとメモリ内の記録だけ。Docker・Processを操作しない。
 */

import assert from "node:assert/strict";
import { mock } from "node:test";
import { types } from "node:util";
import type {
  IsolationCallbacks,
  IsolationExecution,
  IsolationExecutionResult,
  IsolationRequest,
  PreparedIsolation,
  ResourceSnapshot,
} from "@qual-lab/crdd-docker-isolation";
import type {
  AttemptTerminalObservation,
  CompletionResult,
  Executor,
  ExecutorCallbacks,
  ExecutorRequest,
} from "@qual-lab/crdd-executor";
import type { LockResult } from "@qual-lab/crdd-lock";

/**
 * 試験が明示的に解放するHomeの排他。
 * @responsibility 同期解放の結果だけを搬送する。
 * @trace ERB-IT-014
 */
type HomeRelease = Readonly<{ release: () => unknown }>;

/**
 * 試行の完了結果。
 * @responsibility Executorの公開結果型を参照する。
 * @trace ERB-IT-014
 */
type AttemptCompletion = CompletionResult<"attempt">;

/**
 * 隔離入口の差し替え。
 * @responsibility 試験中だけ準備・実行を有限代役へ向ける。
 * @trace ERB-IT-003
 */
type IsolationOverride = Readonly<{
  prepareIsolation: (request: IsolationRequest) => PreparedIsolation | null;
  executeIsolation: (
    prepared: PreparedIsolation,
    callbacks?: IsolationCallbacks,
  ) => IsolationExecution;
}>;

/**
 * 終端証跡の代役が記録する段階。Executorの観測の私有段階と同じ二種と、取出し後の空を表す。
 * @responsibility 資源終了の確認とHome解放を、元の観測と同じ参照に結び付ける。
 * @trace ERB-IT-014
 */
type CleanupPhase =
  | Readonly<{
      kind: "resources_closed";
      lease: HomeRelease;
      homeBinding: string;
    }>
  | Readonly<{
      kind: "home_released";
      before: AttemptTerminalObservation;
      homeBinding: string;
    }>;
type CompletionPhase = Readonly<{
  observation: AttemptTerminalObservation;
  reviewSummary?: string;
}>;

const ATTEMPT_PROVIDER_HOME_HASH = "a".repeat(64);
const ATTEMPT_HOME_BINDING = "d".repeat(64);
const ATTEMPT_PATHS = Object.freeze({
  tmp: "C:/synthetic/tmp",
});
const ATTEMPT_SETTINGS = Object.freeze(
  process.platform === "win32"
    ? { windowsDirectory: "C:\\Windows", userHomeDirectory: "C:\\Users\\test" }
    : { userHomeDirectory: "/synthetic/home" },
);

// 登録済み（has）は一度発行された観測を表し、取出し後も値undefinedで残す（Executorの私有fieldと同じ）。
const cleanupPhases = new WeakMap<object, CleanupPhase | undefined>();
const completionPhases = new WeakMap<object, CompletionPhase>();
let isolationOverride: IsolationOverride | null = null;
let executorModule: typeof import("@qual-lab/crdd-executor") | null = null;

/**
 * Docker IsolationとExecutorの公開入口を、既定では本物へ委ねる代役へ差し替える。
 * @responsibility 隔離入口は試験が選んだ間だけ有限代役へ向ける。Executorの終端照合は、この補助が発行した証跡を本物と同じ段階規則（資源終了→一度だけのHome解放→解放後の完了）で判定し、それ以外の値は本物の照合だけに委ねる。
 * @trace ERB-IT-014
 * @precondition CoordinatorのModuleを読み込む前に、Processで一度だけ呼ぶ。
 * @postcondition 以後に読み込むCoordinatorは差し替えた公開入口へ接続する。
 * @effect Process内のModule差し替えだけ。
 * @boundary 本物のExecutorとDocker Isolationの処理は変えない。補助の証跡に本物より緩い受理条件を与えない（発行済みの観測は解放後も再確認させない、解放の非同期値・例外を成功にしない）。
 */
export async function installAttemptExecutorDouble(): Promise<void> {
  assert.equal(executorModule, null);
  const isolation = await import("@qual-lab/crdd-docker-isolation");
  mock.module(import.meta.resolve("@qual-lab/crdd-docker-isolation"), {
    namedExports: {
      ...isolation,
      prepareIsolation: (
        ...args: Parameters<typeof isolation.prepareIsolation>
      ) =>
        isolationOverride
          ? isolationOverride.prepareIsolation(args[0])
          : isolation.prepareIsolation(...args),
      executeIsolation: (
        ...args: Parameters<typeof isolation.executeIsolation>
      ) =>
        isolationOverride
          ? isolationOverride.executeIsolation(...args)
          : isolation.executeIsolation(...args),
    },
  });
  const executor = await import("@qual-lab/crdd-executor");
  executorModule = executor;
  mock.module(import.meta.resolve("@qual-lab/crdd-executor"), {
    namedExports: {
      ...executor,
      verifyAttemptResourcesClosed: (
        before: unknown,
        operationId: string,
        recoveryId: string,
        homeBinding: string,
      ) => {
        if (issuedByDouble(before)) {
          const closed = cleanupPhases.get(before);
          const value = before as AttemptTerminalObservation;
          return (
            closed?.kind === "resources_closed" &&
            value.operationId === operationId &&
            value.recoveryId === recoveryId &&
            closed.homeBinding === homeBinding
          );
        }
        return executor.verifyAttemptResourcesClosed(
          before,
          operationId,
          recoveryId,
          homeBinding,
        );
      },
      verifyAttemptHomeRelease: (
        after: unknown,
        before: unknown,
        operationId: string,
        recoveryId: string,
        homeBinding: string,
      ) => {
        if (issuedByDouble(after)) {
          const release = cleanupPhases.get(after);
          return (
            release?.kind === "home_released" &&
            release.before === before &&
            release.before.operationId === operationId &&
            release.before.recoveryId === recoveryId &&
            release.homeBinding === homeBinding
          );
        }
        return executor.verifyAttemptHomeRelease(
          after,
          before,
          operationId,
          recoveryId,
          homeBinding,
        );
      },
      verifyReleasedAttemptCompletion: (
        result: unknown,
        observation: unknown,
      ) => {
        if (issuedByDouble(result)) {
          const completed = completionPhases.get(result);
          return (
            completed !== undefined && completed.observation === observation
          );
        }
        return executor.verifyReleasedAttemptCompletion(result, observation);
      },
      // 補助が発行した完了は失敗の理由を持たない。それ以外はExecutorの本物の照合に任せる。
      readReleasedAttemptFailureSummary: (
        result: unknown,
        observation: unknown,
      ) =>
        issuedByDouble(result)
          ? null
          : executor.readReleasedAttemptFailureSummary(result, observation),
      readReleasedAttemptReviewSummary: (
        result: unknown,
        observation: unknown,
      ) => {
        if (issuedByDouble(result)) {
          const completed = completionPhases.get(result);
          return completed && completed.observation === observation
            ? (completed.reviewSummary ?? null)
            : null;
        }
        return executor.readReleasedAttemptReviewSummary(result, observation);
      },
    },
  });
}

/**
 * この補助が発行した値かを参照だけで判定する。
 * @responsibility 発行元を一つに決め、補助の証跡は補助の規則、それ以外はExecutorの本物の照合だけで判定させる。
 * @trace ERB-IT-014
 */
function issuedByDouble(value: unknown): value is object {
  return (
    value !== null &&
    typeof value === "object" &&
    (cleanupPhases.has(value) || completionPhases.has(value))
  );
}

/**
 * 元のHome排他を一度だけ解放する。Executorの解放と同じく、非同期値と例外を成功にしない。
 * @responsibility 解放の成否を真偽値だけで返す。
 * @trace ERB-IT-014
 */
function releaseHomeLease(lease: HomeRelease): boolean {
  try {
    const released: unknown = lease.release();
    if (types.isPromise(released)) void released.catch(() => {});
    return released === true;
  } catch {
    return false;
  }
}

/**
 * 資源の終了を確認した観測と、元のHome排他を解放する処置を用意する。
 * @responsibility 資源終了の確認済み観測を一度だけ解放に使い、解放後の観測と完了結果を元の参照へ結び付ける。
 * @trace ERB-IT-014
 * @input observation: 資源の終了観測。lease: 元のHome排他。homeBinding: Homeの相関。status以下: 完了結果の内容。
 * @returns 確認済みの観測と、一度だけ有効な解放処置。
 * @effect release呼出し時に元のHome排他を解放する。
 * @failure 終了条件を満たさない観測は確認済みにしない。解放不能は未解放の観測を返す。
 * @boundary Executorの公開型の値を組み立てるだけ。実際の照合規則はExecutorの試験が所有する。
 */
export function prepareFixtureAttemptHomeRelease(
  observation: AttemptTerminalObservation,
  lease: HomeRelease,
  homeBinding: string,
  status: "completed" | "cancelled" = "cancelled",
  normalizedResult: AttemptCompletion["normalizedResult"] = null,
  reviewFindings: AttemptCompletion["reviewFindings"] = null,
  reviewSummary?: string,
) {
  let before = observation;
  if (
    observation.processTreeTerminationConfirmed &&
    observation.containersAbsent &&
    observation.networksAbsent &&
    !observation.homeLeaseReleased &&
    !cleanupPhases.has(observation)
  ) {
    before = Object.freeze({ ...observation });
    cleanupPhases.set(before, { kind: "resources_closed", lease, homeBinding });
  }
  const release = () => {
    const phase = cleanupPhases.has(before)
      ? cleanupPhases.get(before)
      : undefined;
    const closed = phase?.kind === "resources_closed" ? phase : undefined;
    if (closed) cleanupPhases.set(before, undefined);
    let after: AttemptTerminalObservation;
    if (!closed || !releaseHomeLease(closed.lease))
      after = Object.freeze({ ...before, homeLeaseReleased: false });
    else {
      after = Object.freeze({ ...before, homeLeaseReleased: true });
      cleanupPhases.set(after, {
        kind: "home_released",
        before,
        homeBinding: closed.homeBinding,
      });
    }
    const completion = attemptCompletion(after, status, {
      normalizedResult,
      reviewFindings,
    });
    if (
      cleanupPhases.get(after)?.kind === "home_released" &&
      completion.cleanupConfirmed &&
      completion.operationId === after.operationId &&
      completion.recoveryId === after.recoveryId
    )
      completionPhases.set(completion, {
        observation: after,
        ...(reviewSummary !== undefined &&
          completion.status === "completed" &&
          !completion.cancellationRequested &&
          completion.normalizedResult &&
          "decision" in completion.normalizedResult && { reviewSummary }),
      });
    return { after, completion };
  };
  return { before, release };
}

/**
 * 解放後の観測から、試行の完了結果を公開型の値として組み立てる。
 * @responsibility 回収が確認できない場合は内容を持たないblockedにする。
 * @trace ERB-IT-014
 */
function attemptCompletion(
  after: AttemptTerminalObservation,
  status: "completed" | "cancelled",
  content: Readonly<{
    normalizedResult: AttemptCompletion["normalizedResult"];
    reviewFindings: AttemptCompletion["reviewFindings"];
  }>,
): AttemptCompletion {
  const cleanupConfirmed =
    after.processTreeTerminationConfirmed &&
    after.containersAbsent &&
    after.networksAbsent &&
    after.homeLeaseReleased;
  const cancellationRequested = status === "cancelled";
  const delivered =
    cleanupConfirmed &&
    status === "completed" &&
    content.normalizedResult !== null;
  const normalizedResult = delivered ? content.normalizedResult : null;
  return Object.freeze({
    kind: "attempt" as const,
    resourceSnapshot: after.resourceSnapshot ?? null,
    status: cleanupConfirmed ? status : ("blocked" as const),
    reason: cleanupConfirmed
      ? status === "completed"
        ? ("provider_operation_completed" as const)
        : ("provider_operation_cancelled" as const)
      : ("executor_attempt_cleanup_unconfirmed" as const),
    operationId: after.operationId,
    recoveryId: after.recoveryId,
    manualRecoveryRequired: !cleanupConfirmed,
    dockerEffectStarted: true,
    providerRequestStarted: false,
    cancellationRequested,
    processTreeTerminationConfirmed: after.processTreeTerminationConfirmed,
    containersAbsent: after.containersAbsent,
    networksAbsent: after.networksAbsent,
    homeLeaseReleased: after.homeLeaseReleased,
    cleanupConfirmed,
    resultSha256: null,
    resultBytes: 0,
    normalizedResult,
    providerExecutionObservation: null,
    providerTurnObservation: null,
    providerUsageObservation: null,
    reviewFindings:
      delivered &&
      !cancellationRequested &&
      normalizedResult &&
      "decision" in normalizedResult &&
      normalizedResult.decision === "changes_requested" &&
      content.reviewFindings?.length
        ? content.reviewFindings
        : null,
    subscriptionAuthConfirmed: false,
    rawOutputReported: false,
    untrustedProviderTextReported: false,
    credentialAbsenceVerified: false,
    hostPathReported:
      after.resourceSnapshot?.resources.some(
        (resource) => (resource.configuration.mounts?.length ?? 0) > 0,
      ) ?? false,
    proxyCredentialReported: false,
  }) as AttemptCompletion;
}

/**
 * 公開Executorで一試行を開始し、Docker Isolationの実行だけを有限の筋書きにする。
 * @responsibility 作成手順は完全IDの受領として、実行手順は固定の成功出力として通知し、通知の失敗を隔離の失敗として返す。
 * @trace ERB-IT-003
 * @input operationId・ownershipLabel: Coordinatorが保存した試行の識別。
 * @returns 開始・取消・放棄の入口と、隔離実行の観測。
 * @effect 開始中だけ隔離入口を代役へ向ける。Docker・Processを操作しない。
 * @boundary 公開Executorの入口だけを使う。Executor内部の対応付けはExecutorの試験が所有する。
 */
export function createAttemptExecutionFixture(
  operationId: string,
  ownershipLabel: string,
) {
  assert.ok(executorModule, "attempt_executor_double_not_installed");
  const classification = Object.freeze({
    category: "completed" as const,
    stdoutBytes: 9,
    stderrBytes: 0,
  });
  let request: IsolationRequest | null = null;
  let initialSnapshot: ResourceSnapshot | null = null;
  let calls = 0;
  let reportNotificationFailures = false;
  const issuedSteps: string[] = [];
  const executor = executorModule.createExecutor(
    {
      kind: "attempt",
      purpose: "task",
      selection: {
        provider: "claude",
        modelIdentifier: "opus",
        identifierKind: "alias",
        reasoningEffort: "low",
        purpose: "task",
      },
      target: {
        provider: "claude",
        operationId,
        workspaceSourcePath: "C:/synthetic/work",
        temporarySourcePath: ATTEMPT_PATHS.tmp,
        providerHomeSourcePath: "C:/synthetic-not-accessed/home",
        providerHomeIdentityHash: ATTEMPT_PROVIDER_HOME_HASH,
        stableLogicalHomeBindingHash: ATTEMPT_HOME_BINDING,
        workspaceProtection: { gitKind: "directory" },
      },
      input: "synthetic task input",
      taskRole: "executor",
      additionalHosts: [],
      taskWorkload: {
        readPathCount: 1,
        allowedPathCount: 1,
        acceptanceCriterionCount: 1,
        remediationFindingCount: 0,
      },
    } satisfies ExecutorRequest<"attempt">,
    { settings: ATTEMPT_SETTINGS, paths: ATTEMPT_PATHS },
    {
      randomBytes: (size) =>
        size === 8
          ? Buffer.from(ownershipLabel.slice(-16), "hex")
          : Buffer.alloc(size, 1),
    },
  ) as Executor<"attempt"> | null;
  assert.ok(executor);
  const management = {};
  const recoveryCapability = {};

  /**
   * 要求から未発行の資源Snapshotを作る。
   * @responsibility 要求の資源key・名前・labelだけを写す。
   * @trace ERB-IT-003
   */
  function plannedSnapshot(current: IsolationRequest): ResourceSnapshot {
    return Object.freeze({
      resources: Object.freeze(
        current.resources.map((resource) =>
          Object.freeze({
            key: resource.key,
            identity: Object.freeze({
              kind: resource.kind,
              name: resource.name,
              ownershipLabel: resource.ownershipLabel,
              dockerId: null,
            }),
            request: "not_issued" as const,
            configuration: Object.freeze({
              image: null,
              command: null,
              environmentNames: null,
              mounts: null,
              networks: null,
              internal: null,
            }),
          }),
        ),
      ),
    });
  }

  /**
   * 作成済みの資源へ完全IDを与えたSnapshotを作る。
   * @responsibility 資源の並び順から固定のIDを導き、構成は要求の非秘密値だけを写す。
   * @trace ERB-IT-003
   */
  function issuedResource(current: IsolationRequest, key: string) {
    const index = current.resources.findIndex(
      (resource) => resource.key === key,
    );
    const resource = current.resources[index];
    assert.ok(resource);
    return Object.freeze({
      key: resource.key,
      identity: Object.freeze({
        kind: resource.kind,
        dockerId: String(index + 1).repeat(64),
        name: resource.name,
        ownershipLabel: resource.ownershipLabel,
      }),
      request: "issued" as const,
      configuration: Object.freeze({
        image: resource.kind === "container" ? resource.image : null,
        command: null,
        environmentNames: null,
        mounts: null,
        networks: null,
        internal: resource.kind === "network" ? resource.internal : null,
      }),
    });
  }

  /**
   * 準備の代役。要求を記録し、未発行の資源Snapshotを返す。
   * @responsibility 要求の検査はDocker Isolationの試験が所有する。
   * @trace ERB-IT-003
   */
  function prepareIsolation(input: IsolationRequest) {
    request = input;
    initialSnapshot = plannedSnapshot(input);
    return { resources: initialSnapshot } as PreparedIsolation;
  }

  /**
   * 実行の代役。手順ごとの通知を順に呼び、通知の失敗で以後の手順を止める。
   * @responsibility 通知が中断した場合は回収を未確認として返し、それ以外は全資源の不存在で閉じる。
   * @trace ERB-IT-003
   */
  function executeIsolation(
    _prepared: PreparedIsolation,
    callbacks: IsolationCallbacks = {},
  ): IsolationExecution {
    calls++;
    assert.ok(request && initialSnapshot);
    const current = request;
    let resources = initialSnapshot;
    let failure: IsolationExecutionResult["failure"] = null;
    let interrupted = false;
    const failNotification = (
      stepKey: string,
      notification: "onSubmitting" | "onCreated",
      error: unknown,
    ) => {
      if (!reportNotificationFailures) throw error;
      interrupted = true;
      failure = {
        stepKey,
        stage: "notification",
        reason: "docker_isolation_notification_failed",
        notification,
        kind: "threw",
        commandHandleObtained: notification === "onCreated",
        responseObserved: notification === "onCreated",
        exceptionCode: "unclassified_exception",
      };
    };
    const completion = (async (): Promise<IsolationExecutionResult> => {
      for (const step of current.steps) {
        try {
          await callbacks.onSubmitting?.(step);
        } catch (error) {
          failNotification(step.key, "onSubmitting", error);
          break;
        }
        issuedSteps.push(step.key);
        if (step.action === "create") {
          resources = Object.freeze({
            resources: Object.freeze(
              resources.resources.map((resource) =>
                resource.key === step.resource
                  ? issuedResource(current, resource.key)
                  : resource,
              ),
            ),
          });
          try {
            await callbacks.onCreated?.(step, resources);
          } catch (error) {
            failNotification(step.key, "onCreated", error);
            break;
          }
        } else if (step.action === "run") {
          await callbacks.onStarted?.(step);
          const observation = {
            status: 0,
            signal: null,
            stdout:
              step.key === "start_subscription_auth_probe_attached"
                ? JSON.stringify({
                    loggedIn: true,
                    authMethod: "claude.ai",
                    apiProvider: "firstParty",
                    forcedLoginMethod: "claudeai",
                    subscriptionType: "max",
                  })
                : JSON.stringify({
                    type: "result",
                    subtype: "success",
                    is_error: false,
                    num_turns: 1,
                    total_cost_usd: 0,
                    structured_output: {
                      status: "completed",
                      summary: "synthetic",
                      changedPaths: [],
                      verification: ["synthetic"],
                    },
                  }),
            stderr: "",
            outputExceeded: false,
          };
          const result = {
            observation,
            elapsedMs: 1,
            errorCode: null,
            classification,
            exitClass: "zero" as const,
          };
          await callbacks.onObserved?.(step, result);
          await callbacks.onCompleted?.(step, result);
        }
      }
      return Object.freeze({
        failure,
        resources,
        cancellationRequested: false,
        processTerminationConfirmed: true,
        notificationDeliveryConfirmed: !interrupted,
        callbackRegistrationReleased: true,
        cleanup: {
          confirmed: !interrupted,
          configCleanupConfirmed: true,
          observations: resources.resources.map((resource) => ({
            key: resource.key,
            observation: !interrupted
              ? ("absent" as const)
              : resource.request === "not_issued"
                ? ("not_requested" as const)
                : ("unknown" as const),
          })),
        },
      });
    })();
    return {
      completion,
      cancel: async () => ({
        cancellationRequested: true,
        processTerminationObserved: true,
      }),
    };
  }

  return {
    reportNotificationFailureWithUnconfirmedCleanup: () => {
      reportNotificationFailures = true;
    },
    run: async (
      callbacks: ExecutorCallbacks<"attempt">,
      acquireHomeLease: () => LockResult,
      recoveryId: string,
    ) => {
      assert.equal(isolationOverride, null);
      isolationOverride = { prepareIsolation, executeIsolation };
      try {
        const started = executor.start({
          managementCapability: management,
          reference: {
            recoveryId,
            homeBinding: ATTEMPT_HOME_BINDING,
            recoveryCapability,
          },
          acquireHomeLease: () => acquireHomeLease(),
          callbacks,
        });
        assert.equal(started.status, "started");
        if (started.status !== "started") throw Error("test_start_blocked");
        return await started.completion;
      } finally {
        isolationOverride = null;
      }
    },
    abandon: () =>
      executor.abandon({
        recoveryCapability,
        managementCapability: management,
      }),
    calls: () => calls,
    issuedSteps: () => [...issuedSteps],
  };
}
