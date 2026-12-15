/**
 * 認証試験のためにDocker Isolationの公開実行入口を有限の筋書きで置き換える試験代役。
 * @packageDocumentation
 * @responsibility 実Executorが組み立てた認証要求を受け、手順ごとの通知順・作成ID・回収観測・失敗だけを再現する。
 * @trace ERB-UT-016
 * @trace ERB-IT-017
 * @boundary tests専用。Docker Isolationの要求検査・argv生成・構成照合・config回収の実処理は再現せず、同Packageの試験が所有する。
 * @effect メモリ内の記録だけ。Docker・Process・Filesystemを操作しない。
 */

import { mock } from "node:test";
import type {
  IsolationCallbacks,
  IsolationCommandResult,
  IsolationExecution,
  IsolationExecutionResult,
  IsolationRequest,
  PreparedIsolation,
  ResourceSnapshot,
  ResourceTarget,
} from "@qual-lab/crdd-docker-isolation";

/**
 * 一回の代役コマンドの捕捉出力。
 * @responsibility 実行手順の終了値・Signal・捕捉出力・上限超過だけを表す。
 * @trace ERB-UT-016
 */
export type AuthenticationIsolationObservation = {
  status: number | null;
  signal: string | null;
  stdout: string;
  stderr: string;
  outputExceeded: boolean;
};

/**
 * 認証用Docker Isolation代役の筋書きと記録。
 * @responsibility 発行したコマンド相当の記録、存在中の資源ID、実行出力、待機の差込みと回収結果を保持する。
 * @trace ERB-UT-016
 */
export type AuthenticationIsolationDouble = {
  /** 発行したコマンド相当の識別列。作成は`create`を含む。 */
  readonly calls: string[][];
  /** 作成済みで未回収の資源ID。 */
  readonly ids: Set<string>;
  /** 準備入口が受け取った要求。 */
  readonly requests: IsolationRequest[];
  /** 実行手順へ返す出力。 */
  observation: AuthenticationIsolationObservation;
  /** 管理領域の自作configの終了確認。falseは回収未確認として返す。 */
  configCleanupConfirmed: boolean;
  /** 各コマンドの待機前に呼ぶ差込み。例外はそのコマンドの待機失敗として扱う。 */
  waitGate: ((argv: readonly string[]) => Promise<void>) | null;
  /** 次の準備だけ要求を記録して不成立を返す。 */
  captureNext: boolean;
  /** 状態を初期化し、次のCaseで使う。 */
  reset(): void;
  /** 要求から未発行の資源Snapshotを作る。 */
  plannedSnapshot(request: IsolationRequest): ResourceSnapshot;
  /** 保存Snapshotからの単独回収の代役。 */
  cleanup(
    target: ResourceTarget<"snapshot", "cleanup">,
    callbacks?: IsolationCallbacks,
  ): IsolationExecution;
};

let installed: AuthenticationIsolationDouble | null = null;

/**
 * 導入済みの代役を返す。
 * @responsibility 代役を導入したProcessだけで認証fixtureを構成させる。
 * @trace ERB-UT-016
 * @returns 導入済みの代役。未導入は例外。
 */
export function installedAuthenticationIsolationDouble(): AuthenticationIsolationDouble {
  if (!installed) throw Error("authentication_isolation_double_not_installed");
  return installed;
}

/**
 * Docker Isolationの公開入口を認証用の有限代役へ差し替える。
 * @responsibility 準備は要求を記録して予定Snapshotを返し、実行・単独回収は手順順に通知して筋書きの結果を返す。
 * @trace ERB-UT-016
 * @precondition CoordinatorとExecutorのModuleを読み込む前に一度だけ呼ぶ。
 * @returns Caseが出力・差込みを変更できる代役と記録。
 * @effect Process内のModule差し替えだけ。Docker要求を発行しない。
 * @boundary 公開入口の代役。Docker Isolationの検査・argv生成は再現しない。
 */
export async function installAuthenticationIsolationDouble(): Promise<AuthenticationIsolationDouble> {
  if (installed) return installed;
  const isolation = await import("@qual-lab/crdd-docker-isolation");
  const owners = new WeakMap<object, IsolationRequest>();
  let sequence = 0;

  /**
   * 要求から未発行の資源Snapshotを作る。
   * @responsibility 公開型の形で資源key・名前・label・構成の要約だけを写し、payload本文を含めない。
   * @trace ERB-UT-016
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
            configuration:
              resource.kind === "network"
                ? Object.freeze({
                    image: null,
                    command: null,
                    environmentNames: null,
                    mounts: null,
                    networks: null,
                    internal: resource.internal,
                  })
                : Object.freeze({
                    image: resource.image,
                    command: Object.freeze(
                      resource.argv.map(() => "<redacted>"),
                    ),
                    environmentNames: Object.freeze(
                      Object.keys(resource.environment),
                    ),
                    // 保存するのはbindだけ。覆いのtmpfsは記録の対象にしない（Docker Isolationと同じ）。
                    mounts: Object.freeze(
                      resource.mounts.flatMap((mount) =>
                        "kind" in mount ? [] : [mount],
                      ),
                    ),
                    networks: Object.freeze([
                      resource.network
                        ? (request.resources.find(
                            (item) => item.key === resource.network,
                          )?.name ?? "")
                        : "none",
                    ]),
                    internal: null,
                  }),
          }),
        ),
      ),
    });
  }

  /**
   * Snapshotの一資源の要求状態とIDを置き換える。
   * @responsibility 他の資源を変えずに新しい凍結Snapshotを返す。
   * @trace ERB-UT-016
   */
  function withResource(
    snapshot: ResourceSnapshot,
    key: string,
    request: "issued" | "unknown",
    dockerId: string | null,
  ): ResourceSnapshot {
    return Object.freeze({
      resources: Object.freeze(
        snapshot.resources.map((resource) =>
          resource.key === key
            ? Object.freeze({
                ...resource,
                request,
                identity: Object.freeze({ ...resource.identity, dockerId }),
              })
            : resource,
        ),
      ),
    });
  }

  /**
   * コマンド相当を記録し、待機の差込みを通す。
   * @responsibility 記録と待機失敗の伝搬だけを行う。
   * @trace ERB-UT-016
   */
  async function command(argv: readonly string[]) {
    double.calls.push([...argv]);
    await double.waitGate?.(argv);
  }

  /**
   * 回収順に従って発行済み資源を回収し、観測と必要通知の到達を返す。
   * @responsibility 回収通知の失敗以降を不明として止め、config終了確認を結果へ結合する。
   * @trace ERB-UT-016
   */
  async function closeResources(
    snapshot: ResourceSnapshot,
    cleanupOrder: readonly string[],
    callbacks: IsolationCallbacks,
  ) {
    const observations: Array<
      IsolationExecutionResult["cleanup"]["observations"][number]
    > = [];
    let stopped = false,
      delivered = true;
    for (const key of cleanupOrder) {
      const resource = snapshot.resources.find((item) => item.key === key);
      if (!resource) throw Error("authentication_isolation_resource_missing");
      let observation: "not_requested" | "absent" | "unknown" =
        resource.request === "not_issued" ? "not_requested" : "unknown";
      if (!stopped && resource.request !== "not_issued") {
        try {
          await callbacks.onCleanupSubmitting?.(key);
          const dockerId = resource.identity.dockerId;
          if (dockerId) {
            await command(
              resource.identity.kind === "network"
                ? ["network", "rm", dockerId]
                : ["rm", dockerId],
            );
            double.ids.delete(dockerId);
          } else
            await command([
              resource.identity.kind,
              "inspect",
              resource.identity.name,
            ]);
          observation = "absent";
          await callbacks.onCleanupCompleted?.(key);
        } catch {
          observation = "unknown";
          stopped = true;
          delivered = false;
        }
      }
      observations.push(Object.freeze({ key, observation }));
    }
    try {
      await callbacks.onResourcesClosed?.(
        snapshot,
        Object.freeze(observations),
      );
    } catch {
      delivered = false;
    }
    return {
      delivered,
      cleanup: Object.freeze({
        confirmed:
          double.configCleanupConfirmed &&
          observations.every((item) => item.observation !== "unknown"),
        configCleanupConfirmed: double.configCleanupConfirmed,
        observations: Object.freeze(observations),
      }),
    };
  }

  /**
   * 実行と回収の結果を公開型で返す。
   * @responsibility 一次停止点と回収結果を別々に保持する。
   * @trace ERB-UT-016
   */
  function executionResult(
    failure: IsolationExecutionResult["failure"],
    resources: ResourceSnapshot,
    cancelled: boolean,
    closed: Awaited<ReturnType<typeof closeResources>>,
  ): IsolationExecutionResult {
    return Object.freeze({
      failure,
      resources,
      cancellationRequested: cancelled,
      processTerminationConfirmed: true,
      notificationDeliveryConfirmed:
        closed.delivered && failure?.stage !== "notification",
      callbackRegistrationReleased: true,
      cleanup: closed.cleanup,
    });
  }

  /**
   * 準備の代役。要求を記録し、所有する準備値を返す。
   * @responsibility 捕捉指定時は要求を記録して不成立を返す。要求の検査はDocker Isolationの試験が所有する。
   * @trace ERB-UT-016
   */
  function prepareIsolation(
    request: IsolationRequest,
  ): PreparedIsolation | null {
    const captured = structuredClone(request);
    double.requests.push(captured);
    if (double.captureNext) {
      double.captureNext = false;
      return null;
    }
    const prepared = { resources: plannedSnapshot(captured) };
    owners.set(prepared, captured);
    return prepared;
  }

  /**
   * 実行の代役。手順ごとに通知し、失敗以降を止めてから回収する。
   * @responsibility 作成はIDを発行して受領通知、実行は筋書きの出力で観測・完了を通知する。
   * @trace ERB-UT-016
   */
  function executeIsolation(
    prepared: PreparedIsolation,
    callbacks: IsolationCallbacks = {},
  ): IsolationExecution {
    const request = owners.get(prepared);
    if (!request) throw Error("authentication_isolation_preparation_unknown");
    owners.delete(prepared);
    let cancelled = false;
    const completion = (async (): Promise<IsolationExecutionResult> => {
      let resources = prepared.resources;
      let failure: IsolationExecutionResult["failure"] = null;
      let stage: NonNullable<IsolationExecutionResult["failure"]>["stage"] =
        "notification";
      let current: string | null = null;
      try {
        for (const step of request.steps) {
          current = step.key;
          if (cancelled) break;
          stage = "notification";
          await callbacks.onSubmitting?.(step);
          stage = "wait";
          const resource = resources.resources.find(
            (item) => item.key === step.resource,
          );
          if (!resource)
            throw Error("authentication_isolation_resource_missing");
          if (step.action === "create") {
            resources = withResource(resources, step.resource, "unknown", null);
            await command(
              resource.identity.kind === "network"
                ? ["network", "create", resource.identity.name]
                : ["create", "--name", resource.identity.name],
            );
            sequence += 1;
            const dockerId = sequence.toString(16).padStart(64, "0");
            resources = withResource(
              resources,
              step.resource,
              "issued",
              dockerId,
            );
            double.ids.add(dockerId);
          } else if (step.action === "connect") {
            const network = resources.resources.find(
              (item) => item.key === step.network,
            );
            await command([
              "network",
              "connect",
              network?.identity.dockerId ?? "",
              resource.identity.dockerId ?? "",
            ]);
          } else await command(["start", resource.identity.dockerId ?? ""]);
          stage = "observation";
          const observation =
            step.action === "run"
              ? { ...double.observation }
              : {
                  status: 0,
                  signal: null,
                  stdout: "",
                  stderr: "",
                  outputExceeded: false,
                };
          const result: IsolationCommandResult & {
            observation: AuthenticationIsolationObservation;
          } = Object.freeze({
            observation,
            elapsedMs: 1,
            errorCode: null,
            classification: Object.freeze({
              category: observation.status === 0 ? "completed" : "nonzero_exit",
              stdoutBytes: Buffer.byteLength(observation.stdout),
              stderrBytes: Buffer.byteLength(observation.stderr),
            }),
            exitClass: observation.status === 0 ? "zero" : "one",
          }) as IsolationCommandResult & {
            observation: AuthenticationIsolationObservation;
          };
          stage = "notification";
          await callbacks.onObserved?.(step, result);
          stage = "observation";
          if (
            observation.signal !== null ||
            observation.outputExceeded ||
            !(step.action === "run" ? step.acceptedExitCodes : [0]).includes(
              observation.status ?? -1,
            )
          )
            throw Error("authentication_isolation_command_failed");
          stage = "notification";
          if (step.action === "create")
            await callbacks.onCreated?.(step, resources);
          await callbacks.onCompleted?.(step, result);
        }
      } catch (error) {
        failure = Object.freeze({
          stepKey: current,
          stage,
          reason:
            error instanceof Error
              ? error.message
              : "authentication_isolation_execution_failed",
          notification: null,
          kind: "threw" as const,
          commandHandleObtained: stage !== "notification",
          responseObserved: stage === "observation",
          exceptionCode: null,
        });
      }
      return executionResult(
        failure,
        resources,
        cancelled,
        await closeResources(resources, request.cleanupOrder, callbacks),
      );
    })();
    return Object.freeze({
      cancel: async () => {
        const first = !cancelled;
        cancelled = true;
        return Object.freeze({
          cancellationRequested: first,
          processTerminationObserved: true,
        });
      },
      completion,
    });
  }

  /**
   * 保存Snapshotからの単独回収の代役。
   * @responsibility 保存Snapshotの発行済み資源だけを回収順に通知する。
   * @trace ERB-UT-016
   */
  function cleanup(
    target: ResourceTarget<"snapshot", "cleanup">,
    callbacks: IsolationCallbacks = {},
  ): IsolationExecution {
    const completion = (async () =>
      executionResult(
        null,
        target.resources,
        false,
        await closeResources(target.resources, target.cleanupOrder, callbacks),
      ))();
    return Object.freeze({
      cancel: async () =>
        Object.freeze({
          cancellationRequested: false,
          processTerminationObserved: true,
        }),
      completion,
    });
  }

  const double: AuthenticationIsolationDouble = {
    calls: [],
    ids: new Set(),
    requests: [],
    observation: {
      status: 0,
      signal: null,
      stdout: "",
      stderr: "",
      outputExceeded: false,
    },
    configCleanupConfirmed: true,
    waitGate: null,
    captureNext: false,
    reset() {
      double.calls.length = 0;
      double.ids.clear();
      double.requests.length = 0;
      double.observation = {
        status: 0,
        signal: null,
        stdout: "",
        stderr: "",
        outputExceeded: false,
      };
      double.configCleanupConfirmed = true;
      double.waitGate = null;
      double.captureNext = false;
    },
    plannedSnapshot,
    cleanup,
  };
  mock.module(
    new URL(import.meta.resolve("@qual-lab/crdd-docker-isolation")).href,
    {
      namedExports: {
        ...isolation,
        prepareIsolation,
        executeIsolation,
        cleanupIsolation: (
          target: ResourceTarget<"snapshot", "cleanup">,
          _settings: unknown,
          callbacks?: IsolationCallbacks,
        ) => cleanup(target, callbacks),
      },
    },
  );
  installed = double;
  return double;
}
