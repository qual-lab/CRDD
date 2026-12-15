/**
 * Executorの有限DI Producerを単独試験と上位接続試験へ提供する。
 * @responsibility 元の準備・通知・取消・結果と独立したCase状態だけを所有する。
 * @trace ERB-UT-023
 * @boundary 試験限定。EM規則・耐久保存・実Process・Dockerを所有しない。
 */
import assert from "node:assert/strict";
import * as di from "@qual-lab/crdd-docker-isolation";
import type { LockResult } from "@qual-lab/crdd-lock";
import * as boundary from "../../src/lifecycle/attempt.ts";
import { PURPOSES } from "../../src/lifecycle/attempt.ts";
import {
  confirmAttemptResourcesClosed,
  finalizeAttemptCompletion,
  releaseAttemptHome,
} from "../../src/lifecycle/cleanup.ts";
import type {
  AttemptCompletionResult,
  AttemptContent,
  AttemptTerminalObservation,
  HomeLease,
} from "../../src/lifecycle/types.ts";
import {
  attemptPlan,
  SYNTHETIC_TASK_WORKLOAD,
  SYNTHETIC_WORKSPACE_PROTECTION,
} from "./attempt-plan.ts";

/** 資源の観測だけを代役にし、渡された元のHome Leaseを本番と同じ接続で解放する。 */
export function prepareFixtureAttemptHomeRelease(
  observation: AttemptTerminalObservation,
  lease: HomeLease,
  homeBinding: string,
  status: "completed" | "cancelled" = "cancelled",
  normalizedResult: AttemptContent | null = null,
  reviewFindings: AttemptCompletionResult["reviewFindings"] = null,
  reviewSummary?: string,
) {
  const before = confirmAttemptResourcesClosed(observation, lease, homeBinding);
  const release = () => {
    const after = releaseAttemptHome(before);
    const completion = boundary.createCompletionResult({
      ...after,
      status,
      reason:
        status === "completed"
          ? "provider_operation_completed"
          : "provider_operation_cancelled",
      providerRequestStarted: false,
      cancellationRequested: status === "cancelled",
      resultSha256: null,
      resultBytes: 0,
      normalizedResult,
      reviewFindings,
      subscriptionAuthConfirmed: false,
    });
    return {
      after,
      completion: finalizeAttemptCompletion(completion, after, reviewSummary),
    };
  };
  return { before, release };
}

/** 本番と同じ入力構築を実行し、共通DIだけを有限代役へ置換する。
 * @responsibility 当該Caseの入力・通知・技術結果の対応を確認する。
 * @trace ERB-UT-023
 * @precondition 当該Caseの有限代役又はRepository内の新品試験領域だけを使用する。
 * @stimulus Case名に示す正常・境界・失敗条件を同じ実装へ与える。
 * @observation 同じ呼出しの返却値・元実ID・要求順序と終了条件を観測する。
 * @oracle Case内の独立期待値と一致し、未確認を成功へ補完しない。
 * @cleanup 登録した代役を復元し、所有するPromiseと新品試験資源の終了を確認する。
 * @boundary ERB-UT-023=Direct Boundary: 明示したSource接続と有限技術境界。実AI・Dockerの成立を主張しない。
 */
export function createAttemptExecutionFixture(
  operationId?: string,
  ownershipLabel?: string,
) {
  const classification = Object.freeze({
    category: "completed" as const,
    stdoutBytes: 9,
    stderrBytes: 0,
  });
  const value = attemptPlan();
  const plan = boundary.prepareAttempt(
    {
      randomBytes: (size) =>
        ownershipLabel && size === 8
          ? Buffer.from(ownershipLabel.slice(-16), "hex")
          : Buffer.alloc(size, 1),
    },
    {
      kind: "attempt",
      purpose: "task",
      input: "Review the synthetic candidate.",
      taskRole: "reviewer",
      taskWorkload: SYNTHETIC_TASK_WORKLOAD,
      additionalHosts: [],
      selection: value.executionSelection,
      target: {
        provider: value.provider,
        operationId: operationId ?? value.operationId,
        workspaceSourcePath: "C:/synthetic/work",
        temporarySourcePath: "C:/synthetic/tmp",
        providerHomeSourcePath: value.providerHomeSourcePath,
        providerHomeIdentityHash: value.providerHomeIdentityHash,
        stableLogicalHomeBindingHash: value.stableLogicalHomeBindingHash,
        workspaceProtection: SYNTHETIC_WORKSPACE_PROTECTION,
        reviewerMasks: [],
      },
    },
    { tmp: "C:/synthetic/tmp" },
  );
  assert.ok(plan);
  let request: di.IsolationRequest | null = null;
  let calls = 0;
  let failure: di.IsolationExecutionResult["failure"] = null;
  let snapshot: di.ResourceSnapshot | null = null;
  let initialSnapshot: di.ResourceSnapshot | null = null;
  let commandFailure: {
    key: string;
    code: "PROCESS_FAILURE" | "ETIMEDOUT";
  } | null = null;
  let releases = 0;
  const events: string[] = [];
  const issuedSteps: string[] = [];
  let prepareRejected = false;
  let invocationFailure: { error: unknown } | undefined;
  let reportNotificationFailures = false;
  let beforeProviderObservation: (() => Promise<void>) | undefined;
  let subscriptionAuthObservation:
    | Readonly<{ status: 0 | 1; stdout: string }>
    | undefined;
  let beforeCleanupCompletion: (() => Promise<void>) | undefined;
  let providerExit:
    | Readonly<{ status?: 1 | 127; stdout: string; stderr: string }>
    | undefined;
  let commandWithoutExitStatus: string | undefined;
  let createTransportFailure:
    | Readonly<
        { purpose: (typeof PURPOSES)[number] } & (
          | {
              stage: "start";
              exceptionCode:
                | "docker_effect_plan_invalid"
                | "unclassified_exception";
            }
          | { stage: "wait" }
        )
      >
    | undefined;
  let observedCreate:
    | Readonly<{
        purpose: (typeof PURPOSES)[number];
        dockerId?: string;
        beforeObservation?: () => Promise<void>;
        failure?: Readonly<{
          result: di.IsolationCommandResult;
          reason:
            | "docker_isolation_receipt_missing"
            | "docker_isolation_command_failed";
          discoveredId?: string;
        }>;
      }>
    | undefined;
  let createCancellationRequested = false;
  let onCancellation: (() => void) | undefined;
  let transform = (
    value: di.IsolationExecutionResult,
  ): di.IsolationExecutionResult => value;
  const context = {
    ...di,
    ...boundary,
    Object,
    WeakMap,
    PURPOSES,
    prepareIsolation: (input: di.IsolationRequest) => {
      request = input;
      if (prepareRejected) return null;
      initialSnapshot = Object.freeze({
        resources: Object.freeze(
          input.resources.map((resource) =>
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
      return { resources: initialSnapshot };
    },
    executeIsolation: (
      _prepared: unknown,
      callbacks: di.IsolationCallbacks = {},
    ): di.IsolationExecution => {
      calls++;
      if (invocationFailure) throw invocationFailure.error;
      assert.ok(request);
      const current = request;
      snapshot = Object.freeze({
        resources: Object.freeze(
          current.resources.map((resource, index) =>
            Object.freeze({
              key: resource.key,
              identity: Object.freeze({
                kind: resource.kind,
                dockerId:
                  resource.key === observedCreate?.purpose &&
                  observedCreate?.dockerId
                    ? observedCreate.dockerId
                    : String(index + 1).repeat(64),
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
                internal:
                  resource.kind === "network" ? resource.internal : null,
              }),
            }),
          ),
        ),
      });
      const completedResources = snapshot;
      assert.ok(initialSnapshot);
      let resources = failure ? snapshot : initialSnapshot;
      snapshot = resources;
      let notificationInterrupted = false;
      const failNotification = (
        stepKey: string,
        notification: "onSubmitting" | "onCreated",
        error: unknown,
      ) => {
        if (!reportNotificationFailures) throw error;
        notificationInterrupted = true;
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
      const observeCommand = async (
        step: di.IsolationRequest["steps"][number],
        result: di.IsolationCommandResult,
      ) => {
        try {
          await callbacks.onObserved?.(step, result);
          return true;
        } catch {
          failure = {
            stepKey: step.key,
            stage: "notification",
            reason: "docker_isolation_notification_failed",
            notification: "onObserved",
            kind: "threw",
            commandHandleObtained: true,
            responseObserved: result.observation !== null,
            // この代役に渡すExecutorの通知例外はOSエラーではない。
            exceptionCode: "unclassified_exception",
          };
          return false;
        }
      };
      const completion = Promise.resolve().then(
        async (): Promise<di.IsolationExecutionResult> => {
          if (failure?.notification === "onNotIssued") {
            const step = current.steps.find(
              (step) => step.key === failure?.stepKey,
            );
            assert.ok(step);
            callbacks.onNotIssued?.(step);
          } else if (!failure) {
            for (const step of current.steps) {
              try {
                await callbacks.onSubmitting?.(step);
              } catch (error) {
                failNotification(step.key, "onSubmitting", error);
                break;
              }
              issuedSteps.push(step.key);
              if (
                step.action === "create" &&
                createTransportFailure?.purpose === step.key
              ) {
                const { stage } = createTransportFailure;
                resources = {
                  resources: resources.resources.map((resource) =>
                    resource.key === step.resource
                      ? {
                          ...resource,
                          request: stage === "start" ? "unknown" : "issued",
                        }
                      : resource,
                  ),
                };
                snapshot = resources;
                if (stage === "wait") {
                  if (
                    await observeCommand(step, {
                      observation: null,
                      classification: { category: "deadline_exceeded" },
                      exitClass: "not_observed",
                      errorCode: "PROCESS_FAILURE",
                      elapsedMs: 1,
                    })
                  ) {
                    failure = {
                      stepKey: step.key,
                      stage: "observation",
                      reason: "docker_isolation_command_failed",
                      notification: null,
                      kind: "command_failed",
                      commandHandleObtained: true,
                      responseObserved: false,
                      exceptionCode: null,
                    };
                  }
                  break;
                }
                const { exceptionCode } = createTransportFailure;
                failure = {
                  stepKey: step.key,
                  stage,
                  reason:
                    exceptionCode === "docker_effect_plan_invalid"
                      ? exceptionCode
                      : "docker_isolation_execution_failed",
                  notification: null,
                  kind: "command_failed",
                  commandHandleObtained: false,
                  responseObserved: false,
                  exceptionCode,
                };
                break;
              }
              if (step.key === commandWithoutExitStatus) {
                if (step.action === "run" && step.mode !== "detached")
                  await callbacks.onStarted?.(step);
                if (step.action === "create") {
                  resources = {
                    resources: resources.resources.map((resource) =>
                      resource.key === step.resource
                        ? { ...resource, request: "unknown" }
                        : resource,
                    ),
                  };
                  snapshot = resources;
                }
                if (
                  await observeCommand(step, {
                    observation: {
                      status: null,
                      signal: null,
                      stdout: "",
                      stderr: "",
                      outputExceeded: false,
                    },
                    // 応答は届いたが終了値が欠けた。期限切れや捕捉自体の失敗とは異なる。
                    classification: {
                      category: "nonzero_exit",
                      stdoutBytes: 0,
                      stderrBytes: 0,
                    },
                    exitClass: "not_observed",
                    errorCode: null,
                    elapsedMs: 1,
                  })
                ) {
                  failure = {
                    stepKey: step.key,
                    stage: "observation",
                    reason: "docker_isolation_command_failed",
                    notification: null,
                    kind: "command_failed",
                    commandHandleObtained: true,
                    responseObserved: true,
                    exceptionCode: null,
                  };
                }
                break;
              }
              if (step.action === "create") {
                const create =
                  observedCreate?.purpose === step.key
                    ? observedCreate
                    : undefined;
                if (create?.beforeObservation) await create.beforeObservation();
                if (create?.failure) {
                  // 発行は済んでいるが、失敗した作成応答からIDは取り込まない。
                  resources = {
                    resources: resources.resources.map((resource) =>
                      resource.key === step.resource
                        ? { ...resource, request: "issued" }
                        : resource,
                    ),
                  };
                  snapshot = resources;
                  if (await observeCommand(step, create.failure.result)) {
                    failure = {
                      stepKey: step.key,
                      stage: "observation",
                      reason: create.failure.reason,
                      notification: null,
                      kind: "command_failed",
                      commandHandleObtained: true,
                      responseObserved:
                        create.failure.result.observation !== null,
                      exceptionCode: null,
                    };
                  }
                  const found = create.failure.discoveredId;
                  if (found) {
                    resources = {
                      resources: resources.resources.map((resource) =>
                        resource.key === step.resource
                          ? {
                              ...resource,
                              identity: {
                                ...resource.identity,
                                dockerId: found,
                              },
                            }
                          : resource,
                      ),
                    };
                    snapshot = resources;
                    await callbacks.onResourceIdentified?.(
                      step.resource,
                      resources,
                    );
                  }
                  break;
                }
                resources = Object.freeze({
                  resources: Object.freeze(
                    resources.resources.map((resource) => {
                      if (resource.key !== step.resource) return resource;
                      const observed = completedResources.resources.find(
                        (completed) => completed.key === resource.key,
                      );
                      assert.ok(observed);
                      return observed;
                    }),
                  ),
                });
                snapshot = resources;
                try {
                  await callbacks.onCreated?.(step, resources);
                } catch (error) {
                  failNotification(step.key, "onCreated", error);
                  break;
                }
                if (createCancellationRequested) break;
              } else if (step.action === "run") {
                await callbacks.onStarted?.(step);
                if (
                  step.key === "start_provider_attached" &&
                  beforeProviderObservation
                )
                  await beforeProviderObservation();
                const response = {
                  status: 0 as number,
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
                          result: JSON.stringify({
                            decision: "approved",
                            summary: "Synthetic review.",
                            findings: [],
                          }),
                        }),
                  stderr: "",
                  outputExceeded: false,
                };
                const nonzero =
                  step.key === "start_provider_attached"
                    ? providerExit
                    : undefined;
                if (
                  step.key === "start_subscription_auth_probe_attached" &&
                  subscriptionAuthObservation
                ) {
                  response.status = subscriptionAuthObservation.status;
                  response.stdout = subscriptionAuthObservation.stdout;
                }
                if (nonzero) {
                  response.status = nonzero.status ?? 1;
                  response.stdout = nonzero.stdout;
                  response.stderr = nonzero.stderr;
                }
                const commandResult = {
                  observation:
                    commandFailure?.key === step.key ? null : response,
                  elapsedMs: 1,
                  errorCode:
                    commandFailure?.key === step.key
                      ? commandFailure.code
                      : null,
                  classification:
                    commandFailure?.key === step.key
                      ? { category: "deadline_exceeded" as const }
                      : response.status !== 0
                        ? {
                            category: "nonzero_exit" as const,
                            stdoutBytes: Buffer.byteLength(response.stdout),
                            stderrBytes: Buffer.byteLength(response.stderr),
                          }
                        : {
                            category: "completed" as const,
                            stdoutBytes: Buffer.byteLength(response.stdout),
                            stderrBytes: Buffer.byteLength(response.stderr),
                          },
                  exitClass:
                    response.status === 127
                      ? ("one_two_seven" as const)
                      : response.status === 1
                        ? ("one" as const)
                        : ("zero" as const),
                };
                if (!(await observeCommand(step, commandResult))) break;
                try {
                  if (commandResult.observation !== null)
                    await callbacks.onCompleted?.(step, {
                      ...commandResult,
                      observation: commandResult.observation,
                    });
                } catch {
                  failure = {
                    stepKey: step.key,
                    stage: "notification",
                    reason: "docker_isolation_notification_failed",
                    notification: "onCompleted",
                    kind: "threw",
                    commandHandleObtained: true,
                    responseObserved: commandResult.observation !== null,
                    exceptionCode: null,
                  };
                  break;
                }
              }
            }
          }
          if (beforeCleanupCompletion) await beforeCleanupCompletion();
          return transform({
            failure,
            resources,
            cancellationRequested: createCancellationRequested,
            processTerminationConfirmed: true,
            notificationDeliveryConfirmed: !notificationInterrupted,
            callbackRegistrationReleased: true,
            cleanup: {
              confirmed: !notificationInterrupted,
              configCleanupConfirmed: true,
              observations: resources.resources.map((resource) => ({
                key: resource.key,
                observation: !notificationInterrupted
                  ? "absent"
                  : resource.request === "not_issued"
                    ? "not_requested"
                    : "unknown",
              })),
            },
          });
        },
      );
      return {
        completion,
        cancel: async () => {
          if (observedCreate) createCancellationRequested = true;
          onCancellation?.();
          return {
            cancellationRequested: true,
            processTerminationObserved: true,
          };
        },
      };
    },
  };
  const management = {};
  const reference = {
    recoveryId: "docker-task.11111111-2222-4333-8444-555555555555",
    homeBinding: plan.stableLogicalHomeBindingHash,
    recoveryCapability: {},
  };
  let currentControl: unknown = null;
  const state = {
    controls: new WeakMap(),
    acquireHomeLease: () => ({
      status: "acquired" as const,
      lock: {
        assertLive: () => true,
        release: () => {
          releases++;
          events.push("home");
          return true;
        },
      },
    }),
    prepareIsolation: context.prepareIsolation as (
      request: di.IsolationRequest,
    ) => di.PreparedIsolation | null,
    executeIsolation: context.executeIsolation,
  };
  return {
    plan,
    releases: () => releases,
    commandFailure: (key: string, code: "PROCESS_FAILURE" | "ETIMEDOUT") => {
      commandFailure = { key, code };
    },
    events,
    issuedSteps: () => [...issuedSteps],
    rejectPrepare: () => {
      prepareRejected = true;
    },
    failInvocation: (
      error: unknown = Error("synthetic_invocation_failure"),
    ) => {
      invocationFailure = { error };
    },
    beforeCleanupCompletion: (observe: () => Promise<void>) => {
      beforeCleanupCompletion = observe;
    },
    beforeProviderObservation: (observe: () => Promise<void>) => {
      beforeProviderObservation = observe;
    },
    setSubscriptionAuthObservation: (
      observation: NonNullable<typeof subscriptionAuthObservation>,
    ) => {
      subscriptionAuthObservation = observation;
    },
    setProviderNonzeroExit: (output: NonNullable<typeof providerExit>) => {
      providerExit = output;
    },
    reportMissingCommandExitStatus: (purpose: (typeof PURPOSES)[number]) => {
      commandWithoutExitStatus = purpose;
    },
    observeCreate: (observation: NonNullable<typeof observedCreate>) => {
      observedCreate = observation;
    },
    reportCreateTransportFailure: (
      failure: NonNullable<typeof createTransportFailure>,
    ) => {
      createTransportFailure = failure;
    },
    onCancellation: (observe: () => void) => {
      onCancellation = observe;
    },
    reportNotificationFailureWithUnconfirmedCleanup: () => {
      reportNotificationFailures = true;
    },
    transform: (value: typeof transform) => {
      transform = value;
    },
    startWithAcquisition: (
      acquireHomeLease: () => LockResult<{
        assertLive(): boolean;
        release(): boolean;
      }>,
    ) =>
      boundary.start(
        { ...state, callbacks: {}, acquireHomeLease },
        plan,
        management,
        reference,
      ),
    run: (
      callbacks: import("../../src/lifecycle/types.ts").AttemptCallbacks = {},
      acquireHomeLease = state.acquireHomeLease,
      recoveryId = reference.recoveryId,
    ) => {
      const started = boundary.start(
        { ...state, callbacks, acquireHomeLease },
        plan,
        management,
        { ...reference, recoveryId },
      );
      assert.equal(started.status, "started");
      if (started.status !== "started") throw Error("test_start_blocked");
      currentControl = started.controlCapability;
      return started.completion;
    },
    cancel: () => boundary.cancel(state, currentControl, management),
    abandon: (
      input: {
        recoveryCapability?: object;
        managementCapability?: object;
      } = {},
    ) =>
      boundary.abandon(
        state,
        input.recoveryCapability ?? reference.recoveryCapability,
        input.managementCapability ?? management,
      ),
    request: () => request,
    snapshot: () => snapshot,
    initialSnapshot: () => initialSnapshot,
    calls: () => calls,
    classification: () => classification,
    fail: (value: NonNullable<di.IsolationExecutionResult["failure"]>) => {
      failure = value;
    },
  };
}
