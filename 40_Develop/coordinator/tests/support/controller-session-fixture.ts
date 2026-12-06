/**
 * 未移管のCoordinator契約試験だけで使用する有限Session代役。
 * @packageDocumentation
 * @responsibility 元の故障条件とEffect・回収の観測を維持し、現行試験の入口へ混入させない。
 * @trace ERB-IT-002
 * @boundary 試験専用。実AI・Docker・既存の保持物を操作しない。
 */
import type {
  IsolationCallbacks,
  IsolationExecutionResult,
  ResourceSnapshot,
} from "@qual-lab/crdd-docker-isolation";
import type { DockerResourceCleanupObservation } from "../../../docker-isolation/tests/support/cleanup.ts";
import {
  type DockerExecutionCallbacks,
  type DockerSessionCleanup,
  type DockerSessionCommandHandle,
  startDockerCommandSessionCandidate,
} from "../../../docker-isolation/tests/support/session.ts";
import type {
  TestAttemptPlan,
  TestIsolation,
} from "../../../executor/tests/support/executor-test.ts";

/**
 * 既存の有限Session OracleをDIの型付き境界へ接続する試験専用変換。
 * @responsibility 欠測・unknownを成功へ補完せず、製品へ旧Session契約を戻さない。
 * @trace ERB-IT-004
 * @effect 試験が渡した代役だけ。実DIの実行・回収は呼ばない。
 */
export function bindControllerSessionFixture(
  plan: TestAttemptPlan,
  isolation: Readonly<{
    startCommand(
      command: TestAttemptPlan["commands"][number],
    ): DockerSessionCommandHandle;
    cleanupOwnedResources(): Promise<DockerSessionCleanup>;
    verifyCleanupOutcome?(
      result: DockerSessionCleanup,
    ): DockerSessionCleanup["resourceObservations"];
  }>,
): TestIsolation {
  const request = plan.isolationRequest;
  const identities = new Map<string, string>();
  const submitted = new Set<string>();
  const notIssued = new Set<string>();
  const snapshot = (
    observations?: readonly DockerResourceCleanupObservation[] | null,
  ): ResourceSnapshot => ({
    resources: request.resources.map((resource) => {
      const observed = observations?.find((o) => o.purpose === resource.key);
      return {
        key: resource.key,
        identity: {
          kind: resource.kind,
          name: observed?.plannedResourceName ?? resource.name,
          ownershipLabel: resource.ownershipLabel,
          dockerId: observed
            ? observed.dockerId
            : (identities.get(resource.key) ?? null),
        },
        request: (observed ? observed.dockerId : identities.get(resource.key))
          ? "issued"
          : observed?.observation === "not_requested" ||
              notIssued.has(resource.key)
            ? "not_issued"
            : observed?.observation === "unknown" || submitted.has(resource.key)
              ? "unknown"
              : "not_issued",
        configuration: {
          image: null,
          command: null,
          environmentNames: null,
          mounts: null,
          networks: null,
          internal: null,
        },
      };
    }),
  });
  const step = (purpose: string) => {
    const found = request.steps.find((s) => s.key === purpose);
    if (!found) throw Error("test_isolation_step_missing");
    return found;
  };
  return {
    prepareIsolation: () => ({ resources: snapshot() }),
    executeIsolation: (_prepared, callbacks = {}) => {
      const hooks: DockerExecutionCallbacks = {
        onFailure: (failure) => {
          if (
            failure.stage === "command_wait" &&
            failure.kind === "threw" &&
            failure.purpose
          )
            callbacks.onObserved?.(step(failure.purpose), {
              observation: null,
              elapsedMs: 0,
              errorCode: "PROCESS_FAILURE",
              classification: { category: "deadline_exceeded" },
              exitClass: "not_observed",
            });
        },
        onCommandSubmitting: async (purpose) => {
          await callbacks.onSubmitting?.(step(purpose));
          if (purpose.startsWith("create_")) submitted.add(purpose);
        },
        onCommandNotIssued: async (purpose) => {
          if (purpose.startsWith("create_")) {
            submitted.delete(purpose);
            notIssued.add(purpose);
          }
          await callbacks.onNotIssued?.(step(purpose));
        },
        // 実DIはProvider予定をonSubmittingで通知する。旧Oracleの別通知は重複させない。
        onExecutionSubmitting() {},
        onResourceCreated: (purpose, id) => {
          identities.set(purpose, id);
          return callbacks.onCreated?.(
            { ...step(purpose), resource: purpose },
            snapshot(),
          );
        },
        onExecutionStarted: () =>
          callbacks.onStarted?.(step("start_provider_attached")),
        onCommandObserved: (purpose, observation, classification) => {
          const status = observation?.status;
          const exitClass = observation?.signal
            ? "signal"
            : status === 0
              ? "zero"
              : status === 1
                ? "one"
                : status === 126
                  ? "one_two_six"
                  : status === 127
                    ? "one_two_seven"
                    : typeof status === "number"
                      ? "other_nonzero"
                      : "not_observed";
          callbacks.onObserved?.(step(purpose), {
            observation,
            classification,
            exitClass,
            elapsedMs: 0,
            errorCode: null,
          });
        },
        onCommandCompleted: (purpose, observation) => {
          callbacks.onCompleted?.(step(purpose), {
            observation,
            classification: {
              category: "completed",
              stdoutBytes: Buffer.byteLength(observation.stdout),
              stderrBytes: Buffer.byteLength(observation.stderr),
            },
            exitClass: observation.status === 0 ? "zero" : "not_observed",
            elapsedMs: 0,
            errorCode: null,
          });
        },
      };
      const session = startDockerCommandSessionCandidate(
        plan.commands.map(({ purpose }) => purpose),
        {
          startCommand: (purpose) => {
            const command = plan.commands.find(
              (item) => item.purpose === purpose,
            );
            if (!command) throw Error("test_command_missing");
            return isolation.startCommand(command);
          },
          cleanup: () => isolation.cleanupOwnedResources(),
          verifyCleanup:
            isolation.verifyCleanupOutcome ??
            ((result) => result.resourceObservations ?? null),
        },
        hooks,
      );
      return {
        cancel: session.cancel,
        completion: session.completion.then(
          (result): IsolationExecutionResult => {
            const failure = result.failure;
            const notifications: Partial<
              Record<keyof DockerExecutionCallbacks, keyof IsolationCallbacks>
            > = {
              onCommandSubmitting: "onSubmitting",
              onCommandNotIssued: "onNotIssued",
              onExecutionSubmitting: "onSubmitting",
              onResourceCreated: "onCreated",
              onExecutionStarted: "onStarted",
              onCommandObserved: "onObserved",
              onCommandCompleted: "onCompleted",
            };
            const resources = snapshot(result.resourceObservations);
            return {
              resources,
              cancellationRequested: result.cancellationRequested,
              processTerminationConfirmed:
                result.processTreeTerminationConfirmed,
              notificationDeliveryConfirmed:
                result.notificationDeliveryConfirmed,
              callbackRegistrationReleased: result.callbackRegistrationReleased,
              failure: failure
                ? {
                    stepKey: failure.purpose,
                    stage:
                      failure.stage === "gate"
                        ? "notification"
                        : failure.stage === "command_start"
                          ? "start"
                          : "wait",
                    notification: failure.gate
                      ? (notifications[failure.gate] ?? null)
                      : null,
                    kind:
                      failure.kind === "rejected" ||
                      failure.kind === "invalid_plan"
                        ? "invalid_return"
                        : failure.kind,
                    reason: "test_session_failed",
                    exceptionCode: failure.exceptionCode,
                    commandHandleObtained: failure.commandHandleObtained,
                    responseObserved: failure.responseObserved,
                  }
                : null,
              cleanup: {
                confirmed: result.cleanup.confirmed,
                configCleanupConfirmed: result.cleanup.confirmed,
                observations: resources.resources.map((resource) => ({
                  key: resource.key,
                  observation:
                    result.resourceObservations?.find(
                      (o) => o.purpose === resource.key,
                    )?.observation ?? "unknown",
                })),
              },
            };
          },
        ),
      };
    },
  };
}
