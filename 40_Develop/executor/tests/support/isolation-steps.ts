/**
 * 現行の隔離手順を、有限の子Process・清掃代役へつなぐ。
 * @packageDocumentation
 * @responsibility 試験側の元Handle、資源ID、通知、終了を同じ試行で照合できるようにする。
 * @trace ERB-UT-023
 * @boundary 試験専用。実AI・Docker・Filesystemの処置は行わない。
 */
import assert from "node:assert/strict";
import type {
  IsolationCallbacks,
  IsolationExecutionResult,
  IsolationRequest,
  PreparedIsolation,
  ResourceSnapshot,
} from "@qual-lab/crdd-docker-isolation";
import type { AttemptState } from "../../src/lifecycle/types.ts";

type Step = IsolationRequest["steps"][number];
type CommandOutput = NonNullable<
  Parameters<NonNullable<IsolationCallbacks["onCompleted"]>>[1]["observation"]
>;

type Handle = Readonly<{
  started?: () => Promise<boolean>;
  wait: () => Promise<CommandOutput>;
  terminateAndWait?: () => Promise<boolean>;
}>;

async function terminate(handle: Handle): Promise<boolean> {
  try {
    return (await handle.terminateAndWait?.()) === true;
  } catch {
    return false;
  }
}

/** 代役の個別要求を発行し、現在の通知と最終結果を返す。 @trace ERB-UT-023 */
export function bindIsolationSteps(
  options: Readonly<{
    start(step: Step): Handle;
    cleanup(
      snapshot: ResourceSnapshot,
      processTerminated: boolean,
    ):
      | Promise<IsolationExecutionResult["cleanup"]>
      | IsolationExecutionResult["cleanup"];
  }>,
): Pick<AttemptState, "prepareIsolation" | "executeIsolation"> {
  const prepared = new WeakMap<PreparedIsolation, IsolationRequest>();
  const resourcesFor = (
    request: IsolationRequest,
    ids: ReadonlyMap<string, string | null>,
  ): ResourceSnapshot => ({
    resources: request.resources.map((resource) => {
      const dockerId = ids.get(resource.key) ?? null;
      return {
        key: resource.key,
        identity: {
          kind: resource.kind,
          name: resource.name,
          ownershipLabel: resource.ownershipLabel,
          dockerId,
        },
        request: dockerId
          ? "issued"
          : ids.has(resource.key)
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
  return {
    prepareIsolation: (request) => {
      const candidate = { resources: resourcesFor(request, new Map()) };
      prepared.set(candidate, request);
      return candidate;
    },
    executeIsolation: (candidate, hooks = {}) => {
      const request = prepared.get(candidate);
      assert.ok(request && prepared.delete(candidate));
      const ids = new Map<string, string | null>();
      let cancelled = false;
      let active: Handle | null = null;
      let termination: Promise<boolean> | null = null;
      const completion = (async (): Promise<IsolationExecutionResult> => {
        let failure: IsolationExecutionResult["failure"] = null;
        for (const step of request.steps) {
          let notification: keyof IsolationCallbacks | null = "onSubmitting";
          let stage: NonNullable<IsolationExecutionResult["failure"]>["stage"] =
            "notification";
          let issued = false;
          let responseObserved = false;
          let startUnconfirmed = false;
          try {
            await hooks.onSubmitting?.(step);
            if (cancelled) {
              notification = "onNotIssued";
              await hooks.onNotIssued?.(step);
              break;
            }
            stage = "start";
            notification = null;
            if (step.action === "create") ids.set(step.resource, null);
            active = options.start(step);
            issued = true;
            if (step.key === "start_provider_attached") {
              stage = "wait";
              if ((await active.started?.()) === false) {
                startUnconfirmed = true;
                throw Error("fixture_start_unconfirmed");
              }
              stage = "notification";
              notification = "onStarted";
              hooks.onStarted?.(step);
            }
            stage = "wait";
            notification = null;
            const observation = await active.wait();
            const terminated = termination ? await termination : true;
            responseObserved = true;
            stage = "observation";
            if (cancelled && step.action !== "create") break;
            const dockerId =
              step.action === "create" &&
              observation.status === 0 &&
              !observation.signal &&
              !observation.outputExceeded &&
              /^[a-f0-9]{64}$/u.test(observation.stdout.trim())
                ? observation.stdout.trim()
                : null;
            if (step.action === "create" && dockerId)
              ids.set(step.resource, dockerId);
            if (
              !terminated ||
              observation.status !== 0 ||
              observation.signal ||
              observation.outputExceeded ||
              (step.action === "create" && dockerId === null)
            )
              throw Error("fixture_unconfirmed_command");
            const observed = {
              observation,
              classification: {
                category: "completed" as const,
                stdoutBytes: Buffer.byteLength(observation.stdout),
                stderrBytes: Buffer.byteLength(observation.stderr),
              },
              exitClass: "zero" as const,
              elapsedMs: 0,
              errorCode: null,
            };
            stage = "notification";
            notification = "onObserved";
            hooks.onObserved?.(step, observed);
            if (step.action === "create") {
              notification = "onCreated";
              await hooks.onCreated?.(step, resourcesFor(request, ids));
            }
            if (cancelled) break;
            notification = "onCompleted";
            hooks.onCompleted?.(step, observed);
          } catch {
            if (active && !responseObserved) {
              termination ??= terminate(active);
              await termination;
            }
            failure = {
              stepKey: step.key,
              stage,
              notification,
              kind: startUnconfirmed
                ? "start_unconfirmed"
                : stage === "start"
                  ? "command_failed"
                  : "threw",
              reason: "fixture_isolation_failed",
              exceptionCode: null,
              commandHandleObtained: issued,
              responseObserved,
            };
            break;
          } finally {
            active = null;
          }
        }
        const processTerminationConfirmed = termination
          ? await termination
          : true;
        const resources = resourcesFor(request, ids);
        return {
          failure,
          resources,
          cancellationRequested: cancelled,
          processTerminationConfirmed,
          notificationDeliveryConfirmed: failure?.stage !== "notification",
          callbackRegistrationReleased: true,
          cleanup: await options.cleanup(
            resources,
            processTerminationConfirmed,
          ),
        };
      })();
      return {
        cancel: async () => {
          cancelled = true;
          if (active) termination ??= terminate(active);
          return {
            cancellationRequested: true,
            processTerminationObserved: termination ? await termination : false,
          };
        },
        completion,
      };
    },
  };
}
