/**
 * Docker Isolationの公開実行入口を有限の筋書きで置き換える試験代役。
 * @packageDocumentation
 * @responsibility Coordinatorが準備したExecutorを公開入口だけで開始し、手順・通知・回収結果を観測可能にする。
 * @trace PRL-IT-005
 * @boundary tests専用。Docker Isolationの要求検査・argv生成・物理回収は再現せず、同Packageの試験が所有する。
 * @effect メモリ内の記録だけ。Docker・Process・Filesystemを操作しない。
 */

import { mock } from "node:test";
import type {
  IsolationCallbacks,
  IsolationExecution,
  IsolationExecutionResult,
  IsolationRequest,
  PreparedIsolation,
  ResourceSnapshot,
} from "@qual-lab/crdd-docker-isolation";

/**
 * 一つの実行手順の代役出力。
 * @responsibility 手順ごとに返す終了値と捕捉出力だけを表す。
 * @trace PRL-IT-005
 */
export type IsolationDoubleOutput = Readonly<{
  status: number;
  stdout: string;
  stderr: string;
}>;

/**
 * 代役の筋書きと記録。
 * @responsibility 準備・実行の要求と、実行した手順の順序・回収した資源を保持する。
 * @trace PRL-IT-005
 */
export type IsolationDouble = {
  output: (
    step: Readonly<{ key: string; action: string }>,
  ) => IsolationDoubleOutput;
  cleanupConfirmed: boolean;
  executeThrows: boolean;
  executions: number;
  requests: IsolationRequest[];
  steps: string[];
  cleaned: string[];
};

/**
 * Docker Isolationの公開入口を有限代役へ差し替える。
 * @responsibility 準備は要求を記録して資源の予定Snapshotを返し、実行は手順順に通知して筋書きの回収結果を返す。
 * @trace PRL-IT-005
 * @precondition CoordinatorとExecutorのModuleを読み込む前に一度だけ呼ぶ。
 * @returns Caseが出力を差し替えられる代役と記録。
 * @effect Process内のModule差し替えだけ。Docker要求を発行しない。
 * @boundary 公開入口の代役。Docker Isolationの検査・argv生成は再現しない。
 */
export async function installIsolationDouble(): Promise<IsolationDouble> {
  const isolation = await import("@qual-lab/crdd-docker-isolation");
  const double: IsolationDouble = {
    output: () => ({ status: 0, stdout: "", stderr: "" }),
    cleanupConfirmed: true,
    executeThrows: false,
    executions: 0,
    requests: [],
    steps: [],
    cleaned: [],
  };
  const owners = new WeakMap<object, IsolationRequest>();

  /**
   * 要求から未発行の資源Snapshotを作る。
   * @responsibility 要求の資源key・名前・labelだけを写し、payload本文を含めない。
   * @trace PRL-IT-005
   */
  function plannedSnapshot(request: IsolationRequest): ResourceSnapshot {
    return Object.freeze({
      resources: Object.freeze(
        request.resources.map((resource) =>
          Object.freeze({
            key: resource.key,
            identity: Object.freeze({
              kind: resource.kind,
              dockerId: null,
              name: resource.name,
              ownershipLabel: resource.ownershipLabel,
            }),
            request: "not_issued" as const,
            configuration: Object.freeze({
              image: resource.kind === "container" ? resource.image : null,
              command: null,
              environmentNames: null,
              mounts: null,
              networks: null,
              internal: resource.kind === "network" ? resource.internal : null,
            }),
          }),
        ),
      ),
    });
  }

  /**
   * 準備の代役。要求を記録し、所有する準備値を返す。
   * @responsibility Executorが渡した要求を記録する。要求の検査はDocker Isolationの試験が所有する。
   * @trace PRL-IT-005
   */
  function prepareIsolation(request: IsolationRequest): PreparedIsolation {
    const captured = structuredClone(request);
    double.requests.push(captured);
    const prepared = { resources: plannedSnapshot(captured) };
    owners.set(prepared, captured);
    return prepared;
  }

  /**
   * 実行の代役。手順ごとの通知を順に呼び、全資源の不存在で回収を閉じる。
   * @responsibility 作成手順は完全IDを発行済みとして通知し、実行手順は筋書きの出力で完了を通知する。
   * @trace PRL-IT-005
   */
  function executeIsolation(
    prepared: PreparedIsolation,
    callbacks: IsolationCallbacks = {},
  ): IsolationExecution {
    const request = owners.get(prepared);
    if (!request) throw Error("isolation_double_preparation_unknown");
    double.executions += 1;
    if (double.executeThrows) throw Error("isolation_double_execute_failed");
    const completion = (async (): Promise<IsolationExecutionResult> => {
      let resources = prepared.resources;
      let failure: IsolationExecutionResult["failure"] = null;
      try {
        for (const step of request.steps) {
          double.steps.push(step.key);
          await callbacks.onSubmitting?.(step);
          if (step.action === "create") {
            const position = double.steps.length;
            resources = Object.freeze({
              resources: resources.resources.map((resource) =>
                resource.key === step.resource
                  ? {
                      ...resource,
                      request: "issued" as const,
                      identity: {
                        ...resource.identity,
                        dockerId: String(position).repeat(64),
                      },
                    }
                  : resource,
              ),
            });
            await callbacks.onCreated?.(step, resources);
          }
          if (step.action === "run") {
            const output =
              step.mode === "detached"
                ? { status: 0, stdout: "", stderr: "" }
                : double.output(step);
            if (step.key === "start_provider_attached")
              callbacks.onStarted?.(step);
            const observation = {
              status: output.status,
              signal: null,
              outputExceeded: false,
              stdout: output.stdout,
              stderr: output.stderr,
            };
            const completed = output.status === 0;
            const result = {
              observation,
              elapsedMs: 1,
              errorCode: null,
              classification: {
                category: completed ? "completed" : "nonzero_exit",
                stdoutBytes: Buffer.byteLength(observation.stdout),
                stderrBytes: Buffer.byteLength(observation.stderr),
              },
              exitClass: completed ? "zero" : "one",
            } as const;
            callbacks.onObserved?.(step, result);
            callbacks.onCompleted?.(step, result);
          }
        }
      } catch {
        failure = Object.freeze({
          stepKey: double.steps.at(-1) ?? null,
          stage: "notification" as const,
          reason: "isolation_double_notification_failed",
          notification: null,
          kind: "threw" as const,
          commandHandleObtained: true,
          responseObserved: true,
          exceptionCode: null,
        });
      }
      for (const key of request.cleanupOrder) {
        await callbacks.onCleanupSubmitting?.(key);
        double.cleaned.push(key);
        await callbacks.onCleanupCompleted?.(key);
      }
      const observations = Object.freeze(
        resources.resources.map((resource) =>
          Object.freeze({
            key: resource.key,
            observation: double.cleanupConfirmed
              ? ("absent" as const)
              : ("unknown" as const),
          }),
        ),
      );
      if (double.cleanupConfirmed)
        await callbacks.onResourcesClosed?.(resources, observations);
      return Object.freeze({
        failure,
        resources,
        cancellationRequested: false,
        processTerminationConfirmed: true,
        notificationDeliveryConfirmed: failure === null,
        callbackRegistrationReleased: true,
        cleanup: Object.freeze({
          confirmed: double.cleanupConfirmed,
          configCleanupConfirmed: double.cleanupConfirmed,
          observations,
        }),
      });
    })();
    return Object.freeze({
      cancel: async () =>
        Object.freeze({
          cancellationRequested: true,
          processTerminationObserved: true,
        }),
      completion,
    });
  }

  mock.module(
    new URL(import.meta.resolve("@qual-lab/crdd-docker-isolation")).href,
    {
      namedExports: {
        ...isolation,
        prepareIsolation,
        executeIsolation,
      },
    },
  );
  return double;
}
