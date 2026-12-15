/**
 * Docker Isolationの公開入口を有限の筋書きで置き換える試験代役。
 * @packageDocumentation
 * @responsibility Executorが共通隔離入口へ渡す要求・通知と、返された技術結果の解釈だけを検査可能にする。
 * @trace ERB-UT-016
 * @boundary tests専用。Docker Isolationの検査・Docker要求・回収の成立は同Packageの試験が所有する。
 */
import type {
  IsolationCallbacks,
  IsolationExecution,
  IsolationExecutionResult,
  IsolationRequest,
  IsolationSettings,
  PreparedIsolation,
  ResourceSnapshot,
} from "@qual-lab/crdd-docker-isolation";

/**
 * 代役の筋書き。値はDocker Isolationが返す技術結果の固定値として扱う。
 * @responsibility 一次実行の出力、実行待ち、取消時の終了観測と設定終了の確認を指定する。
 * @trace ERB-UT-016
 */
export type IsolationDoubleScenario = {
  observation: Readonly<{
    status: number | null;
    stdout: string;
    stderr: string;
  }>;
  pendingRun: boolean;
  processTermination: boolean;
  configCleanup: boolean;
};

/**
 * 公開入口三操作の代役と観測記録を作る。
 * @responsibility 準備・実行・回収の呼出し、通知例外、取消を記録し、筋書きどおりの技術結果を返す。
 * @trace ERB-UT-016
 * @input scenario: 初期の筋書き。Caseは返却値のfieldを変更できる。
 * @returns 公開入口へ差し込む三操作、筋書きと記録。
 * @effect N/A: メモリ内の記録だけ。Docker・Process・Filesystemを操作しない。
 * @boundary Docker Isolationの検査・argv生成・物理回収は再現しない。
 */
export function createIsolationDouble(
  scenario: Partial<IsolationDoubleScenario> = {},
) {
  const state = {
    scenario: {
      observation: { status: 0, stdout: "", stderr: "" },
      pendingRun: false,
      processTermination: true,
      configCleanup: true,
      ...scenario,
    } as IsolationDoubleScenario,
    prepareCalls: 0,
    executeCalls: 0,
    creates: 0,
    runsStarted: 0,
    requests: [] as IsolationRequest[],
    settings: [] as IsolationSettings[],
    notificationFailures: [] as string[],
  };
  const owners = new WeakMap<object, IsolationRequest>();

  /**
   * 要求から未発行の資源Snapshotを作る。
   * @responsibility 代役の結果に要求の資源keyと名前だけを写し、payload本文を含めない。
   * @trace ERB-UT-016
   */
  function plannedSnapshot(request: IsolationRequest): ResourceSnapshot {
    return Object.freeze({
      resources: Object.freeze(
        request.resources.map((r) =>
          Object.freeze({
            key: r.key,
            identity: Object.freeze({
              kind: r.kind,
              dockerId: null,
              name: r.name,
              ownershipLabel: r.ownershipLabel,
            }),
            request: "not_issued" as const,
            configuration: Object.freeze({
              image: r.kind === "container" ? r.image : null,
              command: null,
              environmentNames: null,
              mounts: null,
              networks: null,
              internal: r.kind === "network" ? r.internal : null,
            }),
          }),
        ),
      ),
    });
  }

  /**
   * 準備の代役。要求を記録し、所有する準備値を返す。
   * @responsibility Executorが渡した要求と設定を記録する。要求の検査はDocker Isolationの試験が所有する。
   * @trace ERB-UT-016
   */
  function prepareIsolation(
    request: IsolationRequest,
    settings: IsolationSettings,
  ): PreparedIsolation | null {
    state.prepareCalls++;
    const captured = structuredClone(request);
    state.requests.push(captured);
    state.settings.push(settings);
    const prepared = { resources: plannedSnapshot(captured) };
    owners.set(prepared, captured);
    return prepared;
  }

  /**
   * 実行の代役。手順ごとの通知を順に呼び、例外では後続を発行しない。
   * @responsibility 発行済み資源だけを回収通知へ渡し、筋書きの終了・回収結果を返す。
   * @trace ERB-UT-016
   */
  function executeIsolation(
    prepared: PreparedIsolation,
    callbacks: IsolationCallbacks = {},
  ): IsolationExecution {
    state.executeCalls++;
    const request = owners.get(prepared);
    if (!request) throw Error("isolation_double_preparation_unknown");
    let cancelled = false;
    let releaseRun: () => void = () => undefined;
    const runReleased = new Promise<void>((resolve) => {
      releaseRun = resolve;
    });
    const notify = async (name: string, call: () => unknown) => {
      try {
        await call();
      } catch (error) {
        state.notificationFailures.push(name);
        throw error;
      }
    };
    const completion = (async (): Promise<IsolationExecutionResult> => {
      let resources = prepared.resources;
      let failure: IsolationExecutionResult["failure"] = null;
      try {
        for (const step of request.steps) {
          if (cancelled) break;
          await notify("onSubmitting", () => callbacks.onSubmitting?.(step));
          if (step.action === "create") {
            state.creates++;
            resources = Object.freeze({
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
            });
            const created = resources;
            await notify("onCreated", () =>
              callbacks.onCreated?.(step, created),
            );
          }
          if (step.action === "run") {
            state.runsStarted++;
            const primary = step.mode !== "detached";
            if (primary && state.scenario.pendingRun) await runReleased;
            if (cancelled) break;
            const observation = {
              status: primary ? state.scenario.observation.status : 0,
              signal: null,
              outputExceeded: false,
              stdout: primary ? state.scenario.observation.stdout : "",
              stderr: primary ? state.scenario.observation.stderr : "",
            };
            const completed = observation.status === 0;
            await notify("onCompleted", () =>
              callbacks.onCompleted?.(step, {
                observation,
                elapsedMs: 1,
                errorCode: null,
                classification: {
                  category: completed ? "completed" : "nonzero_exit",
                  stdoutBytes: Buffer.byteLength(observation.stdout),
                  stderrBytes: Buffer.byteLength(observation.stderr),
                },
                exitClass: completed ? "zero" : "one",
              }),
            );
          }
        }
      } catch {
        failure = {
          stepKey: null,
          stage: "notification",
          reason: "docker_isolation_notification_failed",
          notification: null,
          kind: "threw",
          commandHandleObtained: true,
          responseObserved: true,
          exceptionCode: null,
        };
      }
      const terminated = !cancelled || state.scenario.processTermination;
      let confirmed = terminated && state.scenario.configCleanup;
      if (terminated)
        for (const key of request.cleanupOrder) {
          if (
            resources.resources.find((r) => r.key === key)?.request ===
            "not_issued"
          )
            continue;
          try {
            await notify("onCleanupSubmitting", () =>
              callbacks.onCleanupSubmitting?.(key),
            );
            await notify("onCleanupCompleted", () =>
              callbacks.onCleanupCompleted?.(key),
            );
          } catch {
            confirmed = false;
          }
        }
      return Object.freeze({
        failure,
        resources,
        cancellationRequested: cancelled,
        processTerminationConfirmed: terminated,
        notificationDeliveryConfirmed: failure === null,
        callbackRegistrationReleased: true,
        cleanup: Object.freeze({
          confirmed,
          configCleanupConfirmed: terminated && state.scenario.configCleanup,
          observations: Object.freeze([]),
        }),
      });
    })();
    return Object.freeze({
      cancel: async () => {
        cancelled = true;
        releaseRun();
        return Object.freeze({
          cancellationRequested: true,
          processTerminationObserved: state.scenario.processTermination,
        });
      },
      completion,
    });
  }

  return Object.freeze({ state, prepareIsolation, executeIsolation });
}
