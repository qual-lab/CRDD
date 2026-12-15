/**
 * 旧固定Probeの検証専用Capabilityを保持する。
 * @packageDocumentation
 * @responsibility 固定payload・期限・所有Handle終端を集約し、上位の保存を跨いで実行を自動開始しない。
 * @trace ARCH-000008
 * @boundary Coordinatorのprofile選択と固定Docker要求。
 */

import fs from "node:fs";
import path from "node:path";
import { types } from "node:util";
import { prepareIsolation } from "../../src/execution/operations.ts";
import type { IsolationRequest } from "../../src/execution/types.ts";
import type { ResourceTarget } from "../../src/cleanup/types.ts";
import { inspectDockerContainer } from "../../src/cleanup/container.ts";
import { observeDockerDirectoryIdentity } from "../../src/docker-cli/config.ts";
import { createDockerCliEnvironment } from "../../src/docker-cli/environment.ts";
import {
  observeTrustedDockerCli,
  verifyTrustedDockerCliSnapshot,
} from "../../src/docker-cli/trust.ts";
import type { CommandExecution } from "../../src/execution/result.ts";
import { executeDockerProbeCommand } from "./probe-plan.ts";
import {
  type DockerAttachedProcess,
  startDockerProbeAttachedProcess,
} from "./probe-process.ts";
import {
  classifyDockerProbeCancellation,
  normalizeContainerCreation,
} from "./probe-result.ts";

/**
 * 固定診断の選択名。
 * @responsibility 通常診断・四故障・取消の閉集合を定義する。
 * @trace ARCH-000008
 * @shape 六つの固定文字列。
 * @invariant 任意payloadやtimeoutを入力にしない。
 * @boundary 上位の試験選択と下位技術構成。
 * @security 選択名自体は実行許可ではない。
 * @compatibility 既存の四故障名を維持する。
 */
export type DockerProbeProfile =
  | "normal"
  | "timeout"
  | "output_limit"
  | "invalid_output"
  | "nonzero_exit"
  | "cancellation";

/**
 * 固定要求が借用する既存CLI・環境の確認。
 * @responsibility Host記録・保存Ownerを受け取らない。
 * @trace ARCH-000008
 * @shape 既存固定同期要求と同じBinding。
 * @invariant 新しい管理状態を作らない。
 * @boundary 実行直前のCLIと環境。
 * @security この型からAuthorityを発行しない。
 * @compatibility 既存要求のCLI再確認を維持する。
 */
export type DockerProbeRuntimeBinding = Readonly<{
  verifyCli: () => string;
  environment: () => Readonly<Record<string, string>>;
}>;

/**
 * Probeの同操作CLIと固定環境を構成する。
 * @responsibility OS差・CLI同一性・元Directory実体の照合を下位に閉じる。
 * @trace ARCH-000008
 * @input mounts: 使用する一時領域。試験用のDocker CLI設定もこの中へ作る。
 * @returns 同じsnapshotを各要求前に検証する固定binding。
 * @precondition 上位が呼出前の所在利用許可を確認し、処置終了まで既存排他を保持する。
 * @postcondition 一時領域の元Directory実体とCLI snapshotだけを保持する。
 * @effect CLI実体を観測し、検証済みの一時領域内に試験用CLI設定の二領域を作成する。
 * @failure platform、CLI、所在、環境の順で拒否し、Directory観測例外は元の理由を維持する。
 * @invariant 新しいRegistry・Lock・回復状態・実行Authorityを生成しない。
 * @boundary 上位の所在観測と下位の固定Docker要求。
 * @security 任意CLI・環境・platform・Process primitiveを入力にしない。
 * @concurrency 同期生成し、要求ごとに同snapshotをfresh検証する。
 */
export function createDockerProbeRuntimeBinding(
  mounts: ProbeMounts,
): DockerProbeRuntimeBinding {
  if (process.platform !== "win32")
    throw new Error("docker_backend_platform_unsupported");
  let snapshot: ReturnType<typeof observeTrustedDockerCli>;
  try {
    snapshot = observeTrustedDockerCli();
  } catch {
    throw new Error("docker_cli_untrusted");
  }
  const { tmp } = captureProbeMounts(mounts);
  if (!path.isAbsolute(tmp) || path.resolve(tmp) !== tmp)
    throw new Error("owned_operation_mount_replaced");
  const directories = [tmp].map((directory) =>
    Object.freeze({
      path: directory,
      identity: observeDockerDirectoryIdentity(directory),
    }),
  );
  const dockerConfig = path.join(tmp, "docker-cli", "config");
  const dockerHome = path.join(tmp, "docker-cli", "home");
  fs.mkdirSync(dockerConfig, { recursive: true });
  fs.mkdirSync(dockerHome, { recursive: true });
  const environment = createDockerCliEnvironment(ISOLATION_SETTINGS, {
    dockerConfig,
    dockerHome,
  });
  if (!environment) throw new Error("docker_runtime_environment_unavailable");
  return Object.freeze({
    verifyCli: () => {
      for (const directory of directories)
        if (
          observeDockerDirectoryIdentity(directory.path) !== directory.identity
        )
          throw Error("owned_operation_mount_replaced");
      try {
        return verifyTrustedDockerCliSnapshot(snapshot);
      } catch {
        throw new Error("docker_cli_untrusted");
      }
    },
    environment: () => environment,
  });
}

/**
 * 利用許可が確認された一時領域のPath。
 * @responsibility 上位の保存・Host能力を含めず所在だけを搬送する。
 * @trace ARCH-000008
 * @shape 一時領域tmpの文字列。
 * @invariant 同じ実行の途中でPath集合を拡張しない。
 * @boundary 上位の現在性確認と下位の構成観測。
 * @security Path利用権限は上位が確認する。
 * @compatibility 一時領域だけを渡し、作業領域とHomeは渡さない。
 */
type ProbeMounts = Readonly<{
  tmp: string;
}>;

/**
 * 固定三Pathを独立した不変値へ捕捉する。
 * @responsibility Promise・Proxy・accessor・欠測を成功にしない。
 * @trace ARCH-000008
 * @input value: 確定した三Path。
 * @returns 凍結した三Path。
 * @precondition 呼出し前の利用権限判定は上位が実施する。
 * @postcondition 入力Objectの後発変更を採用しない。
 * @effect N/A: 値の検査だけ。
 * @failure 不正・差替えはowned_operation_mount_replaced。
 * @invariant getterを呼ばずown dataだけを読む。
 * @boundary 固定入力とinspect期待値。
 * @security Pathや例外本文を返さない。
 * @concurrency 待機後はBindingが元Directory実体を照合する。
 */
function captureProbeMounts(value: unknown): ProbeMounts {
  if (
    !value ||
    typeof value !== "object" ||
    types.isProxy(value) ||
    (Object.getPrototypeOf(value) !== Object.prototype &&
      Object.getPrototypeOf(value) !== null)
  )
    throw new Error("owned_operation_mount_replaced");
  const keys = ["tmp"] as const;
  if (Reflect.ownKeys(value).length !== keys.length)
    throw new Error("owned_operation_mount_replaced");
  const captured = Object.create(null) as Record<(typeof keys)[number], string>;
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (
      !descriptor ||
      !Object.hasOwn(descriptor, "value") ||
      typeof descriptor.value !== "string" ||
      !descriptor.value
    )
      throw new Error("owned_operation_mount_replaced");
    captured[key] = descriptor.value;
  }
  return Object.freeze(captured);
}

/**
 * 一つの所有Promiseを期限まで待ち監視Timerを必ず解除する。
 * @responsibility 期限後の通知で確定済み結果を巻き戻さない。
 * @trace ARCH-000008
 * @input promise、timeoutMs、fallback: 固定技術群が決める値。
 * @returns 期限内結果または固定代替値。
 * @precondition 対象Handleのjoin責任は呼出し元に残る。
 * @postcondition Timerを残さない。
 * @effect 有界Timerを一件登録する。
 * @failure Promise拒否は呼出し元の失敗処置へ伝播。
 * @invariant timeoutをProcess終了証明にしない。
 * @boundary ローカル待機と所有Process観測。
 * @security 新しい処置Authorityを作らない。
 * @concurrency 一回のraceとfinally解除。
 */
async function awaitProbeObservation<T>(
  promise: Promise<T>,
  timeoutMs: number,
  fallback: T,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * 固定取消の失敗を許可済み理由だけへ限定する。
 * @responsibility callbackやCLI例外の本文を公開しない。
 * @trace ARCH-000008
 * @input error: 観測した失敗。
 * @returns 既存取消理由または固定一般理由。
 * @precondition 技術群内のcatchで使う。
 * @postcondition 未知例外を成功にしない。
 * @effect N/A: 値分類だけ。
 * @failure N/A: 未知値は一般理由へ分類する。
 * @invariant candidateは例外理由として受理しない。
 * @boundary 内部失敗と閉じた診断。
 * @security 例外本文・Pathは返さない。
 * @concurrency 同期分類だけ。
 */
function probeCancellationFailure(error: unknown): string {
  const known = new Set([
    "docker_backend_platform_unsupported",
    "docker_cli_untrusted",
    "docker_container_identity_unknown",
    "docker_container_security_profile_mismatch",
    "simulated_provider_cancellation_ready_unconfirmed",
    "simulated_provider_cancellation_not_requested",
    "simulated_provider_cancellation_grace_exceeded",
    "simulated_provider_cancellation_acknowledgement_invalid",
    "simulated_provider_cancellation_termination_invalid",
    "owned_operation_mount_identity_required",
    "owned_operation_mount_capability_required",
    "owned_operation_mount_replaced",
  ]);
  const message =
    error && typeof error === "object"
      ? Object.getOwnPropertyDescriptor(error, "message")?.value
      : null;
  return typeof message === "string" && known.has(message)
    ? message
    : "simulated_provider_cancellation_verification_failed";
}

const PROBE_MARKER = "crdd-executor-isolation";
const NORMAL_SOURCE = `
import json, os, pathlib, socket, sys
result={"marker":"${PROBE_MARKER}","allowed_writes":{},"runtime_paths_absent":True,"credential_names_absent":True,"network_blocked":False,"home_isolated":False,"tmp_isolated":False}
for name in ("tmp",):
    target=pathlib.Path("/operation")/name/".coordinator-probe"
    try:
        target.write_text(name,encoding="utf-8"); result["allowed_writes"][name]=target.read_text(encoding="utf-8")==name; target.unlink()
    except Exception: result["allowed_writes"][name]=False
result["runtime_paths_absent"]=all(not pathlib.Path("/runtime",name).exists() for name in ("events","projection","management"))
credential_names={"ANTHROPIC_API_KEY","CLAUDE_CODE_OAUTH_TOKEN","CODEX_API_KEY","CODEX_ACCESS_TOKEN","GH_TOKEN","GITHUB_TOKEN","GIT_ASKPASS","OPENAI_API_KEY","SSH_AUTH_SOCK"}
result["credential_names_absent"]=credential_names.isdisjoint(os.environ)
result["home_isolated"]=os.environ.get("HOME")=="/operation/tmp"
result["tmp_isolated"]=os.environ.get("TMPDIR")=="/operation/tmp"
sock=socket.socket(socket.AF_INET,socket.SOCK_STREAM); sock.settimeout(0.5)
try: sock.connect(("1.1.1.1",443))
except OSError: result["network_blocked"]=True
finally: sock.close()
print(json.dumps(result,separators=(",",":")))
sys.exit(0 if all(result["allowed_writes"].values()) and all([result["runtime_paths_absent"],result["credential_names_absent"],result["network_blocked"],result["home_isolated"],result["tmp_isolated"]]) else 3)
`;
const CANCELLATION_SOURCE = `
import json, signal, sys, time
marker="crdd-coordinator-cancellation"
def cancelled(_signal,_frame):
    print(json.dumps({"marker":marker,"state":"cancelled"},separators=(",",":")),flush=True)
    sys.exit(42)
signal.signal(signal.SIGTERM,cancelled)
print(json.dumps({"marker":marker,"state":"ready"},separators=(",",":")),flush=True)
while True: time.sleep(0.05)
`;
const ISOLATION_SETTINGS = Object.freeze({
  windowsDirectory: "C:\\Windows",
  userHomeDirectory: "C:\\Users\\test",
});
const PROFILES = Object.freeze({
  normal: Object.freeze({ source: NORMAL_SOURCE, timeoutMs: 30_000 }),
  timeout: Object.freeze({
    source: "import time; time.sleep(2)",
    timeoutMs: 250,
  }),
  output_limit: Object.freeze({
    source: "print('x'*70000)",
    timeoutMs: 10_000,
  }),
  invalid_output: Object.freeze({
    source: "print('not-json')",
    timeoutMs: 10_000,
  }),
  nonzero_exit: Object.freeze({
    source: "import sys; sys.exit(7)",
    timeoutMs: 10_000,
  }),
  cancellation: Object.freeze({
    source: CANCELLATION_SOURCE,
    timeoutMs: 5_000,
  }),
} satisfies Record<
  DockerProbeProfile,
  Readonly<{ source: string; timeoutMs: number }>
>);

/**
 * 固定選択名だけから診断構成を得る。
 * @responsibility 継承名・未知名を要求前に拒否する。
 * @trace ARCH-000008
 * @input profile: 固定選択名。
 * @returns 凍結済み技術構成。
 * @precondition 上位が用途を選択する。
 * @postcondition payloadを入力から採用しない。
 * @effect N/A: 固定値の読取りだけ。
 * @failure 未知選択名は例外。
 * @invariant catalogを変更しない。
 * @boundary 選択名と固定構成。
 * @security prototypeのPropertyを選択しない。
 * @concurrency 同期読取りだけ。
 */
function profileSpecification(profile: DockerProbeProfile) {
  if (typeof profile !== "string" || !Object.hasOwn(PROFILES, profile))
    throw new Error("docker_probe_profile_invalid");
  return PROFILES[profile];
}

/**
 * 固定profileからinspect・回収の期待構成を投影する。
 * @responsibility 上位へPython本文の選択責任を持ち込まない。
 * @trace ARCH-000008
 * @input profile: 必須の現行profileまたは明示legacy_recovery、identity、mounts。
 * @returns 実ID・Probe相関・固定payload候補・三Path。
 * @precondition legacy_recoveryは旧record採用箇所だけが明示する。
 * @postcondition 欠測profileを候補集合へ補完しない。
 * @effect N/A: 値の固定投影だけ。
 * @failure 不正profile・三Pathは例外。
 * @invariant legacyは固定六候補だけで、任意候補を入力にしない。
 * @boundary 上位の所有相関とDIの構成照合。
 * @security 構成投影を観測成功・回収Authorityと同一視しない。
 * @concurrency Pathと候補を呼出し内で凍結する。
 */
export function describeDockerProbeConfiguration(
  profile: DockerProbeProfile | "legacy_recovery",
  identity: Readonly<{ id: string; probeId: string }>,
  mounts: ProbeMounts,
) {
  const sources =
    profile === "legacy_recovery"
      ? Object.values(PROFILES).map((item) => item.source)
      : [profileSpecification(profile).source];
  return Object.freeze({
    id: identity.id,
    name: `crdd-coordinator-probe-${identity.probeId}`,
    ownershipLabel: `crdd.executor.probe=${identity.probeId}`,
    image:
      "python@sha256:d67a7b66b989ad6b6d6b10d428dcc5e0bfc3e5f88906e67d490c4d3daac57047",
    user: "65532:65532",
    entrypoint: Object.freeze(["python"]),
    commands: Object.freeze(
      sources.map((source) => Object.freeze(["-c", source])),
    ),
    mounts: Object.freeze(
      Object.fromEntries(
        Object.entries(captureProbeMounts(mounts)).map(([key, source]) => [
          `/operation/${key}`,
          Object.freeze({ source, readWrite: true }),
        ]),
      ),
    ),
  });
}

/**
 * 診断開始前に既存version応答のLinux肯定だけを確認する。
 * @responsibility Engineの未知・非Linuxを成功へ補完しない。
 * @trace ARCH-000008
 * @input binding: 既存CLI確認と限定環境。
 * @returns 既存成功条件のboolean。
 * @precondition Host submission前に呼ぶ。
 * @postcondition Host記録・createを発行しない。
 * @effect 固定version要求一回。
 * @failure CLI例外は上位へ伝播する。
 * @invariant JSON版の別観測へ置換しない。
 * @boundary Docker応答と上位の開始判断。
 * @security 任意Engineやargvを受けない。
 * @concurrency 同期完了後だけ返す。
 */
export function observeDockerProbeEngine(
  binding: DockerProbeRuntimeBinding,
): boolean {
  const execution = executeDockerProbeCommand(
    binding,
    { purpose: "version" },
    10_000,
  );
  return (
    !execution.error &&
    execution.status === 0 &&
    execution.stdout.trim() === "linux"
  );
}

/**
 * 固定profileから診断Containerを一度だけ作成する。
 * @responsibility 作成と開始を分離し、実IDの応答だけを返す。
 * @trace ARCH-000008
 * @input binding、profile、probeId、mounts: 三つの許可済みPath。
 * @returns 完全実IDのconfirmed、または既存unknown理由。
 * @precondition 上位がID未確定の回復記録を保存済み。
 * @postcondition ID入り保存とstartを自動発行しない。
 * @effect 固定create一回、30秒以内。
 * @failure 不正入力は要求前例外。作成応答不明はblocked。
 * @invariant 名前探索・推測ID・再createを行わない。
 * @boundary 上位保存の間にあるDocker作成要求。
 * @security 任意payload・追加mountを入力から採用しない。
 * @concurrency 同期一要求だけ。
 */
export function createDockerProbeContainer(
  binding: DockerProbeRuntimeBinding,
  profile: DockerProbeProfile,
  probeId: string,
  mounts: Readonly<{ tmp: string }>,
  notifications?: Readonly<{
    onSubmitting(target: ResourceTarget<"snapshot">): unknown;
    onCreated(id: string, target: ResourceTarget<"snapshot">): unknown;
  }>,
) {
  const specification = profileSpecification(profile);
  if (notifications) {
    const configuration = describeDockerProbeConfiguration(
      profile,
      { id: "0".repeat(64), probeId },
      mounts,
    );
    const resource = {
      kind: "container" as const,
      key: "probe",
      name: configuration.name,
      ownershipLabel: configuration.ownershipLabel,
      image: configuration.image,
      argv: ["-c", specification.source],
      environment: {
        HOME: "/operation/tmp",
        TMPDIR: "/operation/tmp",
      },
      mounts: Object.entries(configuration.mounts).map(([target, mount]) => ({
        source: mount.source,
        target,
        readOnly: false,
      })),
      network: null,
      networkAlias: null,
      user: "65532:65532",
      workingDirectory: null,
      entrypoint: "python",
      tmpfsBytes: null,
      interactive: false,
      tty: false,
      init: false,
      seccomp: null,
    } as const;
    const plan: IsolationRequest = {
      resources: [resource],
      steps: [
        {
          key: "create_probe",
          action: "create",
          resource: "probe",
          timeoutMs: 30_000,
        },
      ],
      cleanupOrder: ["probe"],
      setupTimeoutMs: 10_000,
      unreceiptedAbsence: "retain",
      verifyLabelAbsence: true,
    };
    const prepared = prepareIsolation(plan, ISOLATION_SETTINGS);
    if (!prepared) throw Error("docker_probe_plan_invalid");
    const target: ResourceTarget<"snapshot"> = {
      resources: prepared.resources,
      cleanupOrder: plan.cleanupOrder,
      setupTimeoutMs: plan.setupTimeoutMs,
      unreceiptedAbsence: plan.unreceiptedAbsence,
      verifyLabelAbsence: plan.verifyLabelAbsence,
      previouslyAbsent: [],
    };
    const submitted = notifications.onSubmitting(target);
    if (types.isPromise(submitted)) {
      void submitted.catch(() => {});
      throw Error("docker_probe_notification_invalid");
    }
    const result = normalizeContainerCreation(
      executeDockerProbeCommand(
        binding,
        { purpose: "create_prepared", container: resource },
        30_000,
      ),
    );
    if (result.status === "confirmed") {
      const receipt = {
        ...target,
        resources: {
          resources: prepared.resources.resources.map((item) => ({
            ...item,
            identity: { ...item.identity, dockerId: result.id },
            request: "issued" as const,
          })),
        },
      };
      const created = notifications.onCreated(result.id, receipt);
      if (types.isPromise(created)) {
        void created.catch(() => {});
        throw Error("docker_probe_notification_invalid");
      }
    }
    return Object.freeze(result);
  }
  return Object.freeze(
    normalizeContainerCreation(
      executeDockerProbeCommand(
        binding,
        {
          purpose: "create",
          probeId,
          mounts,
          source: specification.source,
        },
        30_000,
      ),
    ),
  );
}

/**
 * 保存済み固定Probeの取消をattachから終端joinまで所有する。
 * @responsibility 三地点の元実体確認・固定要求・元失敗と終端事実を分けて返す。
 * @trace ARCH-000008
 * @input binding、identity: 実IDとProbe名、mounts: 確定した三Path。
 * @returns 生出力なしの取消候補、一次失敗、post確認、attach終端事実。
 * @precondition 上位がexact IDを保存済み。上位が所在利用許可を確認し、Bindingは元三Directory実体を保持する。
 * @postcondition 取得済みHandleは失敗後もjoinし、Host処置は呼ばない。
 * @effect 固定inspect、attach、SIGTERMと所有Handleの必要な終端。
 * @failure 元失敗を保持し、join不明は最終理由だけを上書きする。
 * @invariant 不明時の前進0と補償終端を区別する。各待機・SIGTERMは5秒。
 * @boundary Coordinatorの保存後判断とDocker技術実行。
 * @security 任意payload・argv・Writer・Host tokenを受けない。
 * @concurrency 待機後はBindingで元Directory・CLI実体を確認し、遅延通知で失敗を巻き戻さない。
 */
export async function runDockerProbeCancellation(
  binding: DockerProbeRuntimeBinding,
  identity: Readonly<{ id: string; probeId: string }>,
  mounts: ProbeMounts,
) {
  const id = identity.id,
    probeId = identity.probeId;
  let controller: DockerAttachedProcess | null = null;
  let observation = classifyDockerProbeCancellation({}, -1, false);
  let reason = "simulated_provider_cancellation_verification_failed";
  let primaryFailure: string | null = null;
  let postRunMountVerified = false;
  let attachProcessTerminationObserved = false;
  let attachProcessTerminationRequestCount = 0;
  try {
    const initial = captureProbeMounts(mounts);
    binding.verifyCli();
    const expected = describeDockerProbeConfiguration(
      "cancellation",
      { id, probeId },
      initial,
    );
    if (!inspectDockerContainer(binding, expected))
      throw new Error("docker_container_security_profile_mismatch");
    controller = startDockerProbeAttachedProcess(
      binding,
      id,
      '{"marker":"crdd-coordinator-cancellation","state":"ready"}\n',
    );
    const ready = await awaitProbeObservation(controller.ready, 5_000, false);
    if (!ready) {
      const failure = "simulated_provider_cancellation_ready_unconfirmed";
      try {
        await controller.terminateAndWait();
      } catch {
        // 一次失敗はready未確認。終端成立はfinallyで別に判定する。
      }
      throw new Error(failure);
    }
    binding.verifyCli();
    if (
      inspectDockerContainer(
        binding,
        describeDockerProbeConfiguration(
          "cancellation",
          { id, probeId },
          initial,
        ),
      )?.runningConfirmed !== true
    )
      throw new Error("simulated_provider_cancellation_ready_unconfirmed");
    const startedAt = performance.now();
    const cancellation = executeDockerProbeCommand(
      binding,
      { purpose: "terminate", containerId: id },
      5_000,
    );
    const execution = await awaitProbeObservation<
      CommandExecution & { error?: Error }
    >(controller.completion, 5_000, {
      error: Object.assign(new Error("cancellation timeout"), {
        code: "ETIMEDOUT",
      }),
      status: null,
      signal: null,
      stdout: "",
      stderr: "",
      outputExceeded: false,
    });
    if (
      Object.getOwnPropertyDescriptor(execution.error ?? {}, "code")?.value ===
        "ETIMEDOUT" ||
      execution.outputExceeded
    ) {
      try {
        await controller.terminateAndWait();
      } catch {
        // 元executionを保持し、猶予はjoin試行後まで計測する。
      }
    }
    const elapsed = Math.max(0, Math.round(performance.now() - startedAt));
    observation = classifyDockerProbeCancellation(execution, elapsed, true);
    reason = observation.reason;
    if (
      cancellation.error ||
      cancellation.status !== 0 ||
      execution.outputExceeded ||
      observation.status !== "candidate"
    )
      throw new Error(reason);
    binding.verifyCli();
    if (
      !inspectDockerContainer(
        binding,
        describeDockerProbeConfiguration(
          "cancellation",
          { id, probeId },
          initial,
        ),
      )
    )
      throw new Error("owned_operation_mount_replaced");
    postRunMountVerified = true;
  } catch (error) {
    primaryFailure = probeCancellationFailure(error);
    reason = primaryFailure;
  } finally {
    if (controller) {
      try {
        const joined = await controller.terminateAndWait();
        attachProcessTerminationObserved =
          joined !== null && controller.isClosed();
      } catch {
        attachProcessTerminationObserved = false;
      }
      try {
        attachProcessTerminationRequestCount =
          controller.getTerminationRequestCount();
      } catch {
        attachProcessTerminationObserved = false;
      }
      if (!attachProcessTerminationObserved)
        reason = "simulated_provider_attach_process_termination_unconfirmed";
    }
  }
  return Object.freeze({
    observation,
    status:
      primaryFailure === null &&
      postRunMountVerified &&
      attachProcessTerminationObserved
        ? ("candidate" as const)
        : ("blocked" as const),
    reason,
    primaryFailure,
    postRunMountVerified,
    attachProcessTerminationObserved,
    attachProcessTerminationRequestCount,
  });
}

/**
 * 固定取消Probeを回復試験用の稼働残存として開始する。
 * @responsibility 保存後のfresh構成・一回start・fresh Running肯定を閉じる。
 * @trace ARCH-000008
 * @input binding、identity: 実IDとProbe名、mounts: 確定した三Path。
 * @returns Running肯定だけ。
 * @precondition 上位が実IDを保存済み。
 * @postcondition 成功時も失敗時もremoveやHost清掃を発行しない。
 * @effect 固定inspect二回とstart一回、要求期限10秒。
 * @failure 構成不明・start失敗・Running不明は例外。
 * @invariant 不明をreadyにしない。
 * @boundary 保存済み所有対象と意図的な稼働残存。
 * @security 任意payload・対象名による探索を受けない。
 * @concurrency start前後で同じ三Pathを確認する。
 */
export function startDockerProbeResidue(
  binding: DockerProbeRuntimeBinding,
  identity: Readonly<{ id: string; probeId: string }>,
  mounts: ProbeMounts,
) {
  const id = identity.id,
    probeId = identity.probeId;
  const initial = captureProbeMounts(mounts);
  binding.verifyCli();
  const expected = describeDockerProbeConfiguration(
    "cancellation",
    { id, probeId },
    initial,
  );
  if (!inspectDockerContainer(binding, expected))
    throw new Error("docker_container_security_profile_mismatch");
  const started = executeDockerProbeCommand(
    binding,
    { purpose: "start", containerId: id },
    10_000,
  );
  if (started.error || started.status !== 0)
    throw new Error("simulated_provider_recoverable_start_failed");
  binding.verifyCli();
  if (
    inspectDockerContainer(
      binding,
      describeDockerProbeConfiguration(
        "cancellation",
        { id, probeId },
        initial,
      ),
    )?.runningConfirmed !== true
  )
    throw new Error("simulated_provider_recoverable_not_running");
  return Object.freeze({ runningConfirmed: true as const });
}
