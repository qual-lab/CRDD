/**
 * Docker Isolationの公開実行入口を、手順・通知・取消・回収の公開契約で再現する試験代役。
 * @packageDocumentation
 * @responsibility Coordinatorが準備したExecutorの要求を公開型のまま受け、手順ごとの通知・終了・回収の事実を観測可能にする。
 * @trace ERB-IT-004
 * @level IT
 * @boundary tests専用。Docker argvの生成・要求検査・Receipt解析の詳細・物理回収の成立はDocker Isolationの試験が所有する。
 * @effect メモリ内の記録だけ。Docker・Filesystemを操作しない。子Processは利用側が渡した場合だけ使う。
 */
import type {
  IsolationCallbacks,
  IsolationCommandResult,
  IsolationExecution,
  IsolationExecutionResult,
  IsolationRequest,
  PreparedIsolation,
  ResourceSnapshot,
} from "@qual-lab/crdd-docker-isolation";

/** 代役が返す一つの子Processの完了観測。 @trace ERB-IT-004 */
export type IsolationDoubleObservation = NonNullable<
  IsolationCommandResult["observation"]
>;

/**
 * 代役へ発行された一つの技術要求。
 * @responsibility 作成・接続・実行・回収の要求を、資源keyと元実IDで識別する。
 * @trace ERB-IT-004
 */
export type IsolationDoubleCall = Readonly<{
  action: "create" | "connect" | "run" | "remove";
  key: string;
  resource: string;
  dockerId: string | null;
  mode: "captured" | "interactive" | "detached" | null;
  stdin: string | null;
}>;

/**
 * 実行手順の子Process代役。
 * @responsibility 完了観測・終了状態・停止要求だけを公開する。
 * @trace ERB-IT-004
 */
export type IsolationDoubleProcess = Readonly<{
  closed: () => boolean;
  completion: Promise<IsolationDoubleObservation | null>;
  terminate: () => Promise<boolean>;
}>;

/**
 * 公開入口の代役と、Caseが差し替える筋書き・記録。
 * @responsibility 要求・発行・残存資源・入力本文・停止回数を保持し、手順ごとの応答を差し替え可能にする。
 * @trace ERB-IT-004
 */
export type IsolationLifecycleDouble = {
  readonly exports: Readonly<{
    prepareIsolation: (
      request: IsolationRequest,
      settings?: unknown,
    ) => PreparedIsolation | null;
    executeIsolation: (
      prepared: PreparedIsolation,
      callbacks?: IsolationCallbacks,
    ) => IsolationExecution;
    cleanupIsolation: (...args: unknown[]) => never;
    inspectIsolation: (...args: unknown[]) => never;
  }>;
  readonly requests: IsolationRequest[];
  readonly request: IsolationRequest;
  readonly calls: IsolationDoubleCall[];
  readonly ids: Set<string>;
  readonly inputBodies: (string | null)[];
  readonly closed: boolean;
  readonly terminateCount: number;
  observationFilter:
    | ((
        call: IsolationDoubleCall,
        result: IsolationDoubleObservation | null,
      ) => IsolationDoubleObservation | null)
    | null;
  waitGate: ((call: IsolationDoubleCall) => Promise<void>) | null;
  terminationFilter: ((call: IsolationDoubleCall) => boolean) | null;
  processTermination: boolean;
  startProcess:
    | ((call: IsolationDoubleCall) => IsolationDoubleProcess | null)
    | null;
  inspectionFailure: ((resource: string) => string | null) | null;
};

/**
 * 公開要求から未発行の資源Snapshotを作る。
 * @responsibility 要求の資源key・名前・label・非秘密構成だけを写し、環境値やcommand本文を含めない。
 * @trace ERB-IT-004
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
                  command: Object.freeze(resource.argv.map(() => "<redacted>")),
                  environmentNames: Object.freeze(
                    Object.keys(resource.environment),
                  ),
                  // 保存するのはbindだけ。覆いのtmpfsは記録の対象にしない（Docker Isolationと同じ）。
                  mounts: Object.freeze(
                    resource.mounts.flatMap((mount) =>
                      "kind" in mount ? [] : [Object.freeze({ ...mount })],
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
 * 終了値を公開の終了分類へ投影する。
 * @responsibility 公開型の値域だけを返し、出力本文を保持しない。
 * @trace ERB-IT-004
 */
function commandResult(
  observation: IsolationDoubleObservation | null,
): IsolationCommandResult {
  const exitClass = !observation
    ? ("not_observed" as const)
    : observation.signal !== null
      ? ("signal" as const)
      : observation.status === 0
        ? ("zero" as const)
        : observation.status === 1
          ? ("one" as const)
          : observation.status === 126
            ? ("one_two_six" as const)
            : observation.status === 127
              ? ("one_two_seven" as const)
              : observation.status === null
                ? ("not_observed" as const)
                : ("other_nonzero" as const);
  return Object.freeze({
    observation,
    elapsedMs: 1,
    errorCode: observation ? null : ("ETIMEDOUT" as const),
    classification: observation
      ? Object.freeze({
          category: observation.outputExceeded
            ? ("output_limit_exceeded" as const)
            : observation.signal !== null
              ? ("signalled" as const)
              : observation.status !== 0
                ? ("nonzero_exit" as const)
                : ("completed" as const),
          stdoutBytes: Buffer.byteLength(observation.stdout, "utf8"),
          stderrBytes: Buffer.byteLength(observation.stderr, "utf8"),
        })
      : Object.freeze({ category: "deadline_exceeded" as const }),
    exitClass,
  });
}

/**
 * 公開手順に対する既定の応答を返す。
 * @responsibility 認証確認とProvider実行の既定成功応答、その他の終了0だけを作る。
 * @trace ERB-IT-004
 */
function defaultOutput(
  call: IsolationDoubleCall,
  provider: "codex" | "claude",
): IsolationDoubleObservation {
  const stdout =
    call.action === "create"
      ? (call.dockerId ?? "")
      : call.action !== "run"
        ? ""
        : call.resource === "create_subscription_auth_probe"
          ? provider === "codex"
            ? "Logged in using ChatGPT\n"
            : JSON.stringify({
                loggedIn: true,
                authMethod: "claude.ai",
                apiProvider: "firstParty",
                forcedLoginMethod: "claudeai",
                subscriptionType: "max",
              })
          : call.resource === "create_provider" && call.mode !== "detached"
            ? provider === "codex"
              ? [
                  JSON.stringify({
                    type: "item.completed",
                    item: {
                      id: "fixture",
                      type: "agent_message",
                      text: JSON.stringify({
                        status: "completed",
                        summary: "synthetic",
                        changedPaths: ["source.txt"],
                        verification: ["synthetic"],
                      }),
                    },
                  }),
                  JSON.stringify({ type: "turn.completed" }),
                ].join("\n")
              : JSON.stringify({
                  type: "result",
                  subtype: "success",
                  is_error: false,
                  num_turns: 1,
                  total_cost_usd: 0,
                  structured_output: {
                    status: "completed",
                    summary: "synthetic",
                    changedPaths: ["source.txt"],
                    verification: ["synthetic"],
                  },
                })
            : "";
  return Object.freeze({
    status: 0,
    signal: null,
    stdout,
    stderr: "",
    outputExceeded: false,
  });
}

/**
 * Docker Isolationの公開実行入口の代役を作る。
 * @responsibility 準備は要求を記録して予定Snapshotを返し、実行は公開契約どおり手順・通知・取消・回収を一回だけ行う。
 * @trace ERB-IT-004
 * @returns mock.moduleへ渡す公開入口と、Caseが筋書きを差し替える記録。
 * @effect メモリ内の記録だけ。Docker要求を発行しない。
 * @boundary 公開入口の代役。Docker argv・Receipt解析の詳細はDocker Isolationの試験が所有する。
 */
export function createIsolationLifecycleDouble(): IsolationLifecycleDouble {
  const owners = new WeakMap<object, IsolationRequest>();
  const requests: IsolationRequest[] = [];
  const calls: IsolationDoubleCall[] = [];
  const ids = new Set<string>();
  const inputBodies: (string | null)[] = [];
  let closed = true;
  let terminateCount = 0;

  /**
   * 準備の代役。要求を記録し、所有する準備値を返す。
   * @responsibility Executorが渡した要求を記録する。要求の検査はDocker Isolationの試験が所有する。
   * @trace ERB-IT-004
   */
  function prepareIsolation(request: IsolationRequest): PreparedIsolation {
    const captured = structuredClone(request);
    requests.push(captured);
    const prepared = { resources: plannedSnapshot(captured) };
    owners.set(prepared, captured);
    return prepared;
  }

  /**
   * 公開入口にない操作の呼出しを拒否する。
   * @responsibility 代役が再現しない回収・観測へ進んだことを例外で区別する。
   * @trace ERB-IT-004
   */
  function forbidden(name: string) {
    return (): never => {
      throw Error(`isolation_double_${name}_forbidden`);
    };
  }

  /**
   * 実行の代役。公開契約の順序で手順・通知・取消・回収を一回行う。
   * @responsibility 通知失敗後に前進せず、終了不明では回収を発行せず、回収後だけ完了を返す。
   * @trace ERB-IT-004
   */
  function executeIsolation(
    prepared: PreparedIsolation,
    callbacks: IsolationCallbacks = {},
  ): IsolationExecution {
    const owned = owners.get(prepared);
    if (!owned) throw Error("isolation_double_preparation_unknown");
    owners.delete(prepared);
    const input: IsolationRequest = owned;
    const provider = input.proxy?.profile ?? "claude";
    let notices: IsolationCallbacks | null = callbacks;
    let snapshot = prepared.resources;
    let cancelled = false;
    let finished = false;
    let cleaning = false;
    let terminated = true;
    let notified = false;
    let delivered = true;
    let configStarted = false;
    let failure: IsolationExecutionResult["failure"] = null;
    let stepKey: string | null = null;
    let stage: NonNullable<IsolationExecutionResult["failure"]>["stage"] =
      "preparation";
    let notification: keyof IsolationCallbacks | null = null;
    let kind: NonNullable<IsolationExecutionResult["failure"]>["kind"] =
      "command_failed";
    let commandHandleObtained = false;
    let responseObserved = false;
    let active: IsolationDoubleProcess | null = null;
    const terminations = new Map<IsolationDoubleProcess, Promise<boolean>>();
    const created = new Map<string, string>();
    let signalCancellation: () => void = () => undefined;
    const cancellation = new Promise<null>((resolve) => {
      signalCancellation = () => resolve(null);
    });

    /**
     * 最初の停止点だけを固定する。
     * @responsibility 自由文を含めず、公開失敗の固定fieldだけを保持する。
     * @trace ERB-IT-004
     */
    function fail(reason: string): void {
      failure ??= Object.freeze({
        stepKey,
        stage,
        reason,
        notification,
        commandHandleObtained,
        responseObserved,
        exceptionCode: "unclassified_exception",
        kind,
      });
    }

    /**
     * 必要通知を呼ぶ。同期通知の誤Promise・例外は失敗として後続を止める。
     * @responsibility 通知の完了後だけ次の要求へ進める。
     * @trace ERB-IT-004
     */
    async function notice(
      name: keyof IsolationCallbacks,
      args: readonly unknown[],
      synchronous = false,
    ): Promise<void> {
      const callback = notices?.[name];
      if (!callback) return;
      notified = true;
      const previous = stage;
      stage = "notification";
      notification = name;
      kind = "threw";
      try {
        const value: unknown = Reflect.apply(callback, undefined, args);
        if (synchronous && value !== undefined) {
          kind = "invalid_return";
          void Promise.resolve(value).catch(() => {});
          throw Error("docker_isolation_notification_invalid");
        }
        if (!synchronous && (await value) !== undefined) {
          kind = "invalid_return";
          throw Error("docker_isolation_notification_invalid");
        }
        stage = previous;
        notification = null;
        kind = "command_failed";
      } catch {
        delivered = false;
        fail("docker_isolation_notification_failed");
        throw Error("docker_isolation_notification_failed");
      }
    }

    /**
     * 子Processの停止を一回だけ要求し、終了確認を返す。
     * @responsibility 停止要求の受付と終了確認を分ける。
     * @trace ERB-IT-004
     */
    function terminate(process: IsolationDoubleProcess): Promise<boolean> {
      let pending = terminations.get(process);
      if (!pending) {
        terminateCount++;
        pending = process.terminate().catch(() => false);
        terminations.set(process, pending);
      }
      return pending;
    }

    /**
     * 既定の子Process代役を作る。
     * @responsibility 待機筋書きの後に応答を返し、停止要求では応答を返さない。
     * @trace ERB-IT-004
     */
    function defaultProcess(call: IsolationDoubleCall): IsolationDoubleProcess {
      let processClosed = false;
      let release: (value: null) => void = () => undefined;
      const stopped = new Promise<null>((resolve) => {
        release = resolve;
      });
      const completion = Promise.race([
        (async () => {
          await double.waitGate?.(call);
          const base = defaultOutput(call, provider);
          const output = double.observationFilter
            ? double.observationFilter(call, base)
            : base;
          processClosed = double.terminationFilter?.(call) ?? true;
          return output;
        })(),
        stopped,
      ]);
      return Object.freeze({
        closed: () => processClosed,
        completion,
        terminate: async () => {
          processClosed = double.processTermination;
          release(null);
          return processClosed;
        },
      });
    }

    /**
     * Snapshotの一資源を更新する。
     * @responsibility 発行事実と元実IDを、通知前に保持する。
     * @trace ERB-IT-004
     */
    function update(
      key: string,
      change: (
        resource: ResourceSnapshot["resources"][number],
      ) => ResourceSnapshot["resources"][number],
    ): void {
      snapshot = Object.freeze({
        resources: Object.freeze(
          snapshot.resources.map((resource) =>
            resource.key === key ? Object.freeze(change(resource)) : resource,
          ),
        ),
      });
    }

    /**
     * 一つの技術要求を記録し、応答を得る。
     * @responsibility 取消と終了確認を応答の受付から分離する。
     * @trace ERB-IT-004
     */
    async function command(
      call: IsolationDoubleCall,
      onStarted?: () => Promise<void>,
    ): Promise<IsolationDoubleObservation | null> {
      if (!terminated)
        throw Error("docker_isolation_process_termination_unconfirmed");
      stage = "start";
      commandHandleObtained = false;
      responseObserved = false;
      calls.push(call);
      if (call.action === "run") inputBodies.push(call.stdin);
      const process =
        (call.action === "run" ? double.startProcess?.(call) : null) ??
        defaultProcess(call);
      commandHandleObtained = true;
      stage = "wait";
      active = process;
      closed = false;
      let result: IsolationDoubleObservation | null = null;
      try {
        if (onStarted) await onStarted();
        result = cleaning
          ? await process.completion
          : await Promise.race([process.completion, cancellation]);
      } finally {
        const ended = process.closed() || (await terminate(process));
        terminated &&= ended;
        closed = ended;
        if (active === process) active = null;
      }
      responseObserved = result !== null;
      return result;
    }

    /**
     * 元資源だけを回収し、終了不明・必要通知失敗では削除しない。
     * @responsibility 資源ごとの不存在・不明・未要求を区別して返す。
     * @trace ERB-IT-004
     */
    async function cleanup(): Promise<IsolationExecutionResult["cleanup"]> {
      cleaning = true;
      const observations: IsolationExecutionResult["cleanup"]["observations"][number][] =
        [];
      let stopped = false;
      for (const key of input.cleanupOrder) {
        let resource = snapshot.resources.find((item) => item.key === key);
        if (!resource) throw Error("docker_isolation_resource_missing");
        let observation: "not_requested" | "absent" | "unknown" =
          resource.request === "not_issued" ? "not_requested" : "unknown";
        if (!stopped && resource.request !== "not_issued" && terminated) {
          try {
            await notice("onCleanupSubmitting", [key]);
            const discovered = created.get(key);
            if (
              resource.identity.dockerId === null &&
              discovered &&
              ids.has(discovered)
            ) {
              update(key, (item) => ({
                ...item,
                identity: { ...item.identity, dockerId: discovered },
              }));
              if (!notices?.onResourceIdentified) {
                stage = "notification";
                notification = "onResourceIdentified";
                kind = "threw";
                fail("docker_isolation_identification_notification_required");
                throw Error(
                  "docker_isolation_identification_notification_required",
                );
              }
              await notice("onResourceIdentified", [key, snapshot]);
              resource = snapshot.resources.find((item) => item.key === key);
              if (!resource) throw Error("docker_isolation_resource_missing");
            }
            const dockerId = resource.identity.dockerId;
            if (dockerId === null) {
              if (input.unreceiptedAbsence === "observe")
                observation = "absent";
            } else if (ids.has(dockerId)) {
              const call = Object.freeze({
                action: "remove" as const,
                key,
                resource: key,
                dockerId,
                mode: null,
                stdin: null,
              });
              const result = await command(call);
              if (result?.status === 0 && result.signal === null)
                ids.delete(dockerId);
              if (!ids.has(dockerId)) observation = "absent";
            } else observation = "absent";
            await notice("onCleanupCompleted", [key]);
          } catch {
            observation = "unknown";
            stopped = true;
          }
        }
        observations.push(Object.freeze({ key, observation }));
      }
      try {
        await notice("onResourcesClosed", [
          snapshot,
          Object.freeze([...observations]),
        ]);
      } catch {
        // 必要通知の失敗は保持し、自作configの終了確認だけは続ける。
      }
      const resourcesClosed = observations.every(
        (item) => item.observation !== "unknown",
      );
      const configCleanupConfirmed =
        !configStarted || (terminated && resourcesClosed);
      return Object.freeze({
        confirmed: terminated && configCleanupConfirmed && resourcesClosed,
        configCleanupConfirmed,
        observations: Object.freeze(observations),
      });
    }

    const completion = Promise.resolve().then(
      async (): Promise<IsolationExecutionResult> => {
        try {
          if (!cancelled && input.steps.length > 0) {
            configStarted = true;
            for (const current of input.steps) {
              stepKey = current.key;
              if (cancelled) break;
              stage = "notification";
              await notice("onSubmitting", [current]);
              if (cancelled) {
                await notice("onNotIssued", [current]);
                break;
              }
              const definition = input.resources.find(
                (item) => item.key === current.resource,
              );
              if (!definition) throw Error("docker_isolation_resource_missing");
              const resource = snapshot.resources.find(
                (item) => item.key === current.resource,
              );
              const run = current.action === "run" ? current : null;
              const assigned =
                current.action === "create"
                  ? String(input.resources.indexOf(definition) + 1).repeat(64)
                  : (resource?.identity.dockerId ?? null);
              if (current.action !== "create" && !assigned)
                throw Error("docker_isolation_receipt_missing");
              const call: IsolationDoubleCall = Object.freeze({
                action: current.action,
                key: current.key,
                resource: current.resource,
                dockerId: assigned,
                mode: run?.mode ?? null,
                stdin: run?.stdin ?? null,
              });
              if (current.action === "create") {
                update(current.resource, (item) => ({
                  ...item,
                  request: "issued",
                }));
                ids.add(assigned ?? "");
                created.set(current.resource, assigned ?? "");
              }
              const result = await command(
                call,
                run && run.mode !== "detached"
                  ? () => notice("onStarted", [current], true)
                  : undefined,
              );
              stage = "observation";
              const receipt = result?.stdout.trim() ?? "";
              if (
                current.action === "create" &&
                result?.status === 0 &&
                result.signal === null &&
                /^[a-f0-9]{64}$/u.test(receipt)
              )
                update(current.resource, (item) => ({
                  ...item,
                  identity: { ...item.identity, dockerId: receipt },
                }));
              if (cancelled && current.action !== "create") break;
              const observed = commandResult(result);
              await notice("onObserved", [current, observed], true);
              if (!terminated)
                throw Error("docker_isolation_process_termination_unconfirmed");
              if (
                !result ||
                result.outputExceeded ||
                result.signal !== null ||
                !(run?.acceptedExitCodes ?? [0]).includes(result.status ?? -1)
              )
                throw Error("docker_isolation_command_failed");
              if (current.action === "create") {
                const dockerId = snapshot.resources.find(
                  (item) => item.key === current.resource,
                )?.identity.dockerId;
                if (!dockerId) throw Error("docker_isolation_receipt_missing");
                await notice("onCreated", [current, snapshot]);
                if (cancelled) break;
                const rejected = double.inspectionFailure?.(current.resource);
                if (rejected) throw Error(rejected);
              } else if (current.action === "connect") {
                const network = input.resources.find(
                  (item) => item.key === current.network,
                );
                update(current.resource, (item) => ({
                  ...item,
                  configuration: {
                    ...item.configuration,
                    networks: [
                      ...(item.configuration.networks ?? []),
                      network?.name ?? "",
                    ],
                  },
                }));
              }
              if (cancelled) break;
              await notice("onCompleted", [current, observed], true);
            }
          }
        } catch (error) {
          fail(
            error instanceof Error && /^docker_[a-z_]+$/u.test(error.message)
              ? error.message
              : "docker_isolation_execution_failed",
          );
        }
        let outcome: IsolationExecutionResult["cleanup"];
        try {
          outcome = await cleanup();
        } catch {
          outcome = Object.freeze({
            confirmed: false,
            configCleanupConfirmed: false,
            observations: Object.freeze([]),
          });
        }
        notices = null;
        finished = true;
        active = null;
        return Object.freeze({
          failure,
          resources: snapshot,
          cancellationRequested: cancelled,
          processTerminationConfirmed: terminated,
          notificationDeliveryConfirmed: notified ? delivered : null,
          callbackRegistrationReleased: true,
          cleanup: outcome,
        });
      },
    );
    return Object.freeze({
      async cancel() {
        if (finished)
          return Object.freeze({
            cancellationRequested: false,
            processTerminationObserved: terminated,
          });
        const first = !cancelled;
        cancelled = true;
        signalCancellation();
        const process = active as IsolationDoubleProcess | null;
        return Object.freeze({
          cancellationRequested: first,
          processTerminationObserved: !process
            ? terminated
            : cleaning
              ? terminated && process.closed()
              : await terminate(process),
        });
      },
      completion,
    });
  }

  const double: IsolationLifecycleDouble = {
    exports: Object.freeze({
      prepareIsolation,
      executeIsolation,
      cleanupIsolation: forbidden("cleanup"),
      inspectIsolation: forbidden("inspect"),
    }),
    requests,
    get request() {
      const last = requests.at(-1);
      if (!last) throw Error("isolation_double_request_missing");
      return last;
    },
    calls,
    ids,
    inputBodies,
    get closed() {
      return closed;
    },
    get terminateCount() {
      return terminateCount;
    },
    observationFilter: null,
    waitGate: null,
    terminationFilter: null,
    processTermination: true,
    startProcess: null,
    inspectionFailure: null,
  };
  return double;
}
