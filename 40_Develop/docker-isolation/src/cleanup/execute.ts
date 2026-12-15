/**
 * 検査済み再入場の固定Docker観測・回収を実行する。
 *
 * @responsibility CLI再照合、最小環境と閉じた資源操作を結合する。
 * @trace ARCH-000008
 */
import { spawnSync } from "node:child_process";
import {
  type IsolationSettings,
  captureIsolationSettings,
  createDockerCliEnvironment,
  dockerCliConfigPath,
  dockerCliFixedDirectory,
} from "../docker-cli/environment.ts";
import {
  type DockerCliTrustSnapshot,
  observeTrustedDockerCli,
  verifyTrustedDockerCliSnapshot,
} from "../docker-cli/trust.ts";
import { captureDockerProcessEnvironment } from "../process/environment.ts";
import { cleanupDockerResource } from "./operations.ts";
import type {
  DockerResourceExpectation,
  ResourceIdentity,
  ResourceSnapshot,
} from "./types.ts";
import {
  type DockerRecoveryCommandResult,
  discoverSubmittedDockerResource,
  observeExpectedDockerResource,
  observeIsolationIdentity,
  observeSubmittedDockerResourceAbsent,
} from "./resource.ts";

const DOCKER_CLI_EXECUTABLE =
  "C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe";
const DOCKER_ENGINE = "npipe:////./pipe/dockerDesktopLinuxEngine";

let recoveryDockerCliSnapshot: DockerCliTrustSnapshot | null = null;

/**
 * 回復要求のCLIを初回観測し、後続は同じ実体を再確認する。
 * @responsibility module共有の既存snapshot寿命と固定拒否理由を維持する。
 * @trace ARCH-000008
 * @input N/A: 要求時に固定CLIを観測する。
 * @returns N/A: 正常時だけ呼出し元へ戻る。
 * @precondition 上位が操作を明示的に許可し排他を保持している。
 * @postcondition verify失敗から再observeへfallbackしない。
 * @effect CLI実体を読取り、初回成功時だけsnapshotを保持する。
 * @failure 観測・再確認失敗はdocker_task_recovery_cli_untrusted。
 * @invariant closeや別Executor生成でsnapshotを破棄しない。
 * @boundary 固定Docker CLIの出所と要求直前確認。
 * @security 任意実行物や上位入力のCLI検証を採用しない。
 * @concurrency 同期確認でmodule内の同じsnapshotを共有する。
 */
function verifyRecoveryDockerCli() {
  try {
    if (recoveryDockerCliSnapshot === null) {
      recoveryDockerCliSnapshot = observeTrustedDockerCli();
    } else {
      verifyTrustedDockerCliSnapshot(recoveryDockerCliSnapshot);
    }
  } catch {
    throw new Error("docker_task_recovery_cli_untrusted");
  }
}

/**
 * 資源回収の確定済み所在と取消Signalへ固定CLI・最小環境を結合する。
 * @responsibility 上位にOS構成を要求せず、既存低位Executorをそのまま返す。
 * @trace ARCH-000008
 * @input input: 借用管理領域、取消Signalと担当の現在性確認。
 * @returns 既存低位factoryの元結果と元executor／close。
 * @precondition 呼出し側が処置対象を確認し、必要な排他を保持している。
 * @postcondition CLI／環境は構築時でなく各要求時だけ取得する。
 * @effect 構築時のFilesystem変更なし。要求時だけ固定Docker操作を行う。
 * @failure 環境不明はdocker_recovery_environment_unavailable。CLI不明は別理由で保持する。
 * @invariant 入力全体をspreadせず、余剰CLI／環境設定を採用しない。
 * @boundary 呼出し側の現在性とDocker技術構成。
 * @security 認証config、任意実行物、上位Stateを受け取らない。
 * @concurrency 取消・終了後は後続要求を発行しない。
 */
export function createTrustedDockerRecoveryExecutor(
  settings: IsolationSettings,
  input: Pick<DockerOperationRecoveryInput, "signal" | "isCurrent">,
) {
  settings = captureIsolationSettings(settings);
  return createDockerOperationRecoveryExecutor({
    ...(input.signal ? { signal: input.signal } : {}),
    ...(input.isCurrent && { isCurrent: input.isCurrent }),
    verifyCli: verifyRecoveryDockerCli,
    environment: () => {
      const environment = createDockerCliEnvironment(settings, {
        dockerConfig: null,
        dockerHome: null,
      });
      if (!environment)
        throw new Error("docker_recovery_environment_unavailable");
      return environment;
    },
  });
}

/**
 * 再入場用の固定CLI照合と環境を保持する。
 *
 * @responsibility 上位のLease・回復記録を持たず、技術実行直前の観測だけを受ける。
 * @trace ARCH-000008
 * @shape CLI照合と最小環境の既存Owner callback。
 * @invariant 任意Docker argv、Lock操作、上位Stateを公開入力へ含めない。
 * @boundary 上位の用途限定再入場projectionから技術実行への境界。
 * @security callbackは既存Ownerに固定し、環境fallbackを行わない。
 */
export type DockerRecoveryExecutionBinding = Readonly<{
  verifyCli: () => void;
  environment: () => Readonly<Record<string, string>>;
}>;

/**
 * 固定Executorへ最終処置前確認を結合する。
 * @responsibility CLI照合後・spawn前の最終確認を同じ同期境界へ置く。
 * @trace ARCH-000008
 * @input binding: 固定技術投影。beforeSpawn: 内部の最終確認。
 * @returns 固定三操作。
 * @precondition callbackはPackage内部の組立てだけが設定する。
 * @postcondition 最終確認の失敗ではProcessを開始しない。
 * @effect 構築のみ。各操作は固定Docker要求を発行する。
 * @failure 境界不明は例外で停止。
 * @invariant 任意argvと状態Ownerを公開しない。
 * @boundary 借用実行構成と固定Process。
 * @security callbackから新Authorityを生成しない。
 * @concurrency 最終確認とspawnを同じ同期呼出しで処置する。
 */
export function createRecoveryExecutor(
  binding: DockerRecoveryExecutionBinding,
  beforeSpawn: () => void,
): DockerResourceRecoveryOperations {
  /**
   * Package内部で組み立てた固定観測・回収要求を発行する。
   *
   * @responsibility CLIと最小環境をfresh照合して固定Engineへ接続する。
   * @trace ARCH-000008
   * @input argv: このPackageの資源操作だけが構築する固定引数。
   * @returns status、signal、出力とerrorを区別した元結果。
   * @precondition bindingの元Ownerと用途が上位で検査済みである。
   * @postcondition 例外・Signal・出力失敗を成功に変換しない。
   * @effect 固定Docker CLIをshellなしで有界実行する。
   * @failure CLI・環境不明は例外。実行失敗は元errorを保持する。
   * @invariant raw実行操作を公開APIへ返さない。
   * @boundary 固定Docker観測・回収とHost Processの境界。
   * @security 親ambient環境、任意実行物、認証configを使わない。
   * @concurrency 同期実行の結果を返す。実資源終端は別の現在観測で確認する。
   */
  function run(argv: readonly string[]): DockerRecoveryCommandResult {
    const environment = captureDockerProcessEnvironment(binding.environment());
    const workingDirectory = dockerCliFixedDirectory(environment);
    binding.verifyCli();
    beforeSpawn();
    const result = spawnSync(
      DOCKER_CLI_EXECUTABLE,
      [
        "--host",
        DOCKER_ENGINE,
        "--config",
        dockerCliConfigPath(DOCKER_CLI_EXECUTABLE),
        ...argv,
      ],
      {
        cwd: workingDirectory,
        windowsHide: true,
        shell: false,
        env: environment,
        encoding: "utf8",
        timeout: 10_000,
        maxBuffer: 1_048_576,
      },
    );
    return Object.freeze({
      status: result.status,
      signal: result.signal,
      stdout: typeof result.stdout === "string" ? result.stdout : "",
      stderr: typeof result.stderr === "string" ? result.stderr : "",
      error: result.error ?? null,
    });
  }

  return Object.freeze({
    cleanupObserved: (
      expected: DockerResourceExpectation,
      signal?: AbortSignal,
      previouslyAbsent?: boolean,
      requireConfigurationMatch?: boolean,
    ) =>
      cleanupDockerResource(
        run,
        expected,
        signal,
        previouslyAbsent,
        requireConfigurationMatch,
      ),
    inspectIdentity: (
      identity: ResourceIdentity,
      key: string,
      options?: Readonly<{
        allowAlreadyAbsent?: boolean;
        onObserved?: (snapshot: ResourceSnapshot) => void;
      }>,
    ) => observeIsolationIdentity(run, identity, key, options),
    recoverObserved: (
      expectation: DockerResourceExpectation,
      options: Readonly<{
        allowAlreadyAbsent?: boolean;
        onObserved?: (snapshot: ResourceSnapshot) => void;
      }> = Object.freeze({}),
    ) => observeExpectedDockerResource(run, expectation, options),
    discoverSubmitted: (
      expectation: Pick<
        DockerResourceExpectation,
        "kind" | "expectedName" | "ownershipLabel"
      >,
    ) => discoverSubmittedDockerResource(run, expectation),
    observeAbsent: (
      kind: "container" | "network",
      expectedName: string,
      ownershipLabel: string,
    ) =>
      observeSubmittedDockerResourceAbsent(
        run,
        kind,
        expectedName,
        ownershipLabel,
      ),
  });
}

/**
 * 固定の読取り観測と共通非同期処置の接続契約。
 * @responsibility 技術期待値とfreshな観測結果だけを搬送する。
 * @trace ARCH-000008
 * @invariant 保存・Task状態・新しい削除Authorityを所有しない。
 */
export type DockerResourceRecoveryOperations = Readonly<{
  inspectIdentity: (
    identity: ResourceIdentity,
    key: string,
    options?: Readonly<{
      allowAlreadyAbsent?: boolean;
      onObserved?: (snapshot: ResourceSnapshot) => void;
    }>,
  ) => boolean;
  cleanupObserved: (
    expectation: DockerResourceExpectation,
    signal?: AbortSignal,
    previouslyAbsent?: boolean,
    requireConfigurationMatch?: boolean,
  ) => Promise<boolean>;
  recoverObserved: (
    expectation: DockerResourceExpectation,
    options?: Readonly<{
      allowAlreadyAbsent?: boolean;
      onObserved?: (snapshot: ResourceSnapshot) => void;
    }>,
  ) => boolean;
  discoverSubmitted: (
    expectation: Pick<
      DockerResourceExpectation,
      "kind" | "expectedName" | "ownershipLabel"
    >,
  ) => string | null;
  observeAbsent: (
    kind: "container" | "network",
    expectedName: string,
    ownershipLabel: string,
  ) => boolean;
}>;

/**
 * 回復操作の取消と担当の現在性を固定Docker処置へ結合する。
 * @responsibility close・取消・担当喪失で発行を止める。
 * @trace ARCH-000008
 * @boundary 呼出し側が限定した資源回復と固定Docker構成。
 * @invariant 設定用の資源を作らず、任意の設定パスを受け取らない。
 */
type DockerOperationRecoveryInput = Readonly<{
  signal?: AbortSignal;
  isCurrent?: () => boolean;
  verifyCli: () => void;
  environment: () => Readonly<Record<string, string>>;
}>;

/** 固定Docker処置を構築する。closeは後続の発行だけを停止し、削除対象は持たない。 */
export function createDockerOperationRecoveryExecutor(
  input: DockerOperationRecoveryInput,
) {
  let closed = false;
  const assertOpen = () => {
    if (
      closed ||
      input.signal?.aborted ||
      (input.isCurrent && input.isCurrent() !== true)
    )
      throw new Error("docker_task_recovery_stopped");
  };
  try {
    assertOpen();
    const executor = createRecoveryExecutor(
      {
        environment: input.environment,
        verifyCli: () => {
          assertOpen();
          input.verifyCli();
        },
      },
      assertOpen,
    );
    return Object.freeze({
      status: "ready" as const,
      executor: Object.freeze({
        ...executor,
        close: () => {
          closed = true;
          return true;
        },
      }),
      cleanupConfirmed: true,
      reason: "docker_task_recovery_executor_ready",
    });
  } catch {
    return Object.freeze({
      status: "blocked" as const,
      executor: null,
      cleanupConfirmed: true,
      reason: "docker_task_recovery_executor_unconfirmed",
    });
  }
}
