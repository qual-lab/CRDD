/**
 * 元Snapshotの明示観測・単独回収とHome技術Leaseの解放を提供する。
 * @responsibility 資源Model・Docker操作・保存判断を再構築せずDI正本へ接続する。
 * @trace ARCH-000008
 */
import { types } from "node:util";
import {
  cleanupIsolation,
  inspectIsolation,
  type IsolationCallbacks,
  type IsolationSettings,
  type IsolationExecution,
  type ResourceTarget,
  type ResourceInspection,
  type ResourceInspectionOptions,
  type ResourceCleanupResult,
} from "@qual-lab/crdd-docker-isolation";
import type {
  AttemptCompletionResult,
  AttemptTerminalObservation,
  HomeLease,
} from "./types.ts";

type CleanupPhase =
  | Readonly<{
      kind: "resources_closed";
      lease: HomeLease;
      homeBinding: string;
    }>
  | Readonly<{
      kind: "home_released";
      before: AttemptTerminalObservation;
      homeBinding: string;
    }>;

/** 通知そのものに段階を持たせ、複製した通知や別試行には解放を引き継がない。 */
class AttemptCleanupObservation {
  #phase: CleanupPhase | undefined;

  private constructor(phase: CleanupPhase) {
    this.#phase = phase;
  }

  static create(value: AttemptTerminalObservation, phase: CleanupPhase) {
    const observation = Object.assign(
      new AttemptCleanupObservation(phase),
      value,
    );
    Object.setPrototypeOf(observation, Object.prototype);
    return Object.freeze(observation);
  }

  static phase(value: unknown) {
    return value !== null && typeof value === "object" && #phase in value
      ? value.#phase
      : undefined;
  }

  static issued(value: AttemptTerminalObservation) {
    return #phase in value;
  }

  static takeResourcesClosed(value: AttemptTerminalObservation) {
    if (!(#phase in value) || value.#phase?.kind !== "resources_closed")
      return undefined;
    const phase = value.#phase;
    value.#phase = undefined;
    return phase;
  }
}

type ReleasedAttempt = Readonly<{
  observation: AttemptTerminalObservation;
  reviewSummary?: string;
  /** 実行役が失敗を報告した場合の理由の本文。未信頼で、公開可否は上位が判定する。 */
  failureSummary?: string;
}>;

/** Home解放を確認した元の完了結果にだけ内部情報を持たせる。 */
class ReleasedAttemptCompletion {
  readonly #release: ReleasedAttempt;

  private constructor(release: ReleasedAttempt) {
    this.#release = release;
  }

  static create(result: AttemptCompletionResult, release: ReleasedAttempt) {
    const value = Object.assign(new ReleasedAttemptCompletion(release), result);
    Object.setPrototypeOf(value, Object.prototype);
    return Object.freeze(value);
  }

  static read(result: unknown) {
    return result !== null && typeof result === "object" && #release in result
      ? result.#release
      : undefined;
  }
}

/** Executorが資源の終了を確認した時点と元のHome Leaseを固定する。 @trace ARCH-000008 */
export function confirmAttemptResourcesClosed(
  before: AttemptTerminalObservation,
  lease: HomeLease,
  homeBinding: string,
) {
  if (
    before.processTreeTerminationConfirmed &&
    before.containersAbsent &&
    before.networksAbsent &&
    !before.homeLeaseReleased &&
    !AttemptCleanupObservation.issued(before)
  )
    return AttemptCleanupObservation.create(before, {
      kind: "resources_closed",
      lease,
      homeBinding,
    });
  return before;
}

/** 元のLeaseを解放し、成功した場合だけ元の前後観測を内部で結び付ける。 @trace ARCH-000008 */
export function releaseAttemptHome(before: AttemptTerminalObservation) {
  const closed = AttemptCleanupObservation.takeResourcesClosed(before);
  if (!closed || !releaseHomeLease(closed.lease))
    return Object.freeze({ ...before, homeLeaseReleased: false });
  return AttemptCleanupObservation.create(
    { ...before, homeLeaseReleased: true },
    { kind: "home_released", before, homeBinding: closed.homeBinding },
  );
}

/** 読取り専用。元のExecutor通知であることを同じ操作とHomeに照合する。 @trace ARCH-000008 */
export function verifyAttemptResourcesClosed(
  before: unknown,
  operationId: string,
  recoveryId: string,
  homeBinding: string,
) {
  const closed = AttemptCleanupObservation.phase(before);
  const value = before as AttemptTerminalObservation;
  return (
    closed?.kind === "resources_closed" &&
    value.operationId === operationId &&
    value.recoveryId === recoveryId &&
    closed.homeBinding === homeBinding
  );
}

/** 同じ実行の解放成功と、その前にExecutorが渡した観測を照合する。 @trace ARCH-000008 */
export function verifyAttemptHomeRelease(
  after: unknown,
  before: unknown,
  operationId: string,
  recoveryId: string,
  homeBinding: string,
): after is AttemptTerminalObservation {
  const release = AttemptCleanupObservation.phase(after);
  return (
    release?.kind === "home_released" &&
    release.before === before &&
    release.before.operationId === operationId &&
    release.before.recoveryId === recoveryId &&
    release.homeBinding === homeBinding
  );
}

/** 元のAttemptが同じHome解放の後に確定した結果だけを結び付ける。 @trace ARCH-000008 */
export function finalizeAttemptCompletion(
  result: AttemptCompletionResult,
  observation: AttemptTerminalObservation,
  reviewSummary?: string,
  failureSummary?: string,
) {
  if (
    !ReleasedAttemptCompletion.read(result) &&
    AttemptCleanupObservation.phase(observation)?.kind === "home_released" &&
    result.cleanupConfirmed &&
    result.operationId === observation.operationId &&
    result.recoveryId === observation.recoveryId
  )
    return ReleasedAttemptCompletion.create(result, {
      observation,
      ...(reviewSummary !== undefined &&
        result.status === "completed" &&
        !result.cancellationRequested &&
        result.normalizedResult &&
        "decision" in result.normalizedResult && { reviewSummary }),
      ...(failureSummary !== undefined &&
        result.status === "completed" &&
        !result.cancellationRequested &&
        result.normalizedResult &&
        "status" in result.normalizedResult &&
        result.normalizedResult.status === "failed" && { failureSummary }),
    });
  return result;
}

/** 返却された元の終了結果が、同じAttemptの解放通知に対応するかを照合する。 @trace ARCH-000008 */
export function verifyReleasedAttemptCompletion(
  result: unknown,
  observation: unknown,
) {
  const release = ReleasedAttemptCompletion.read(result);
  return release !== undefined && release.observation === observation;
}

/** 元の解放済みレビューのみに属する未公開本文。永続化や公開の許可は与えない。 */
export function readReleasedAttemptReviewSummary(
  result: unknown,
  observation: unknown,
) {
  const release = ReleasedAttemptCompletion.read(result);
  return release && release.observation === observation
    ? (release.reviewSummary ?? null)
    : null;
}

/** 元の解放済みの実行役が報告した失敗の理由の本文。永続化や公開の許可は与えない。 */
export function readReleasedAttemptFailureSummary(
  result: unknown,
  observation: unknown,
) {
  const release = ReleasedAttemptCompletion.read(result);
  return release && release.observation === observation
    ? (release.failureSummary ?? null)
    : null;
}

/** 元Leaseの一回解放を試み、非同期値・例外を成功へ変換しない。 @trace ARCH-000008 */
export function releaseHomeLease(homeLease: HomeLease): boolean {
  try {
    const released: unknown = homeLease.release();
    if (types.isPromise(released)) void released.catch(() => {});
    return released === true;
  } catch {
    return false;
  }
}

/** 不正な用途判別によるgetter／Proxy実行をDI接続前に拒否する。 @trace ARCH-000008 */
function validateResourceTarget(target: unknown): void {
  if (!target || typeof target !== "object" || types.isProxy(target))
    throw Error("resource_target_invalid");
  const descriptor = Object.getOwnPropertyDescriptor(target, "kind");
  if (
    descriptor &&
    (!("value" in descriptor) ||
      !["container", "docker_runtime_directory"].includes(descriptor.value))
  )
    throw Error("resource_target_invalid");
  if (!descriptor) {
    const prototype = Object.getPrototypeOf(target);
    if (prototype !== Object.prototype && prototype !== null)
      throw Error("resource_target_invalid");
  }
}

/**
 * 元資源の観測だけをDIへ委譲する。
 * @responsibility Signal・unknownと元結果を維持し、診断を回収許可にしない。
 * @trace ARCH-000008
 * @effect 対象限定のDI読取りだけ。新しい構成やRecovery状態を作らない。
 */
export function inspectResources(
  target: ResourceTarget<"snapshot", "inspect">,
  settings: IsolationSettings,
  options?: ResourceInspectionOptions,
): ResourceInspection<"snapshot">;
export function inspectResources(
  target: ResourceTarget<"container">,
  settings: IsolationSettings,
): ResourceInspection<"container">;
export function inspectResources(
  target: ResourceTarget<"directory", "inspect">,
  settings: IsolationSettings,
): ResourceInspection<"directory">;
export function inspectResources(
  target: ResourceTarget,
  settings: IsolationSettings,
  options?: ResourceInspectionOptions,
): ResourceInspection {
  validateResourceTarget(target);
  return inspectIsolation(
    target as ResourceTarget<"snapshot">,
    settings,
    options,
  );
}

/**
 * 元Snapshotの回収をDIへ委譲する。取消と最終結果は元Sessionに保持する。
 * @responsibility 通常と再入場で同じ技術契約を使い、Receiptや用途から構成を再生成しない。
 * @trace ARCH-000008
 * @effect DIの照合・元ID回収・不存在確認だけ。上位の保持・保存判断は行わない。
 */
export function cleanupResources(
  target: ResourceTarget<"snapshot">,
  settings: IsolationSettings,
  callbacks?: IsolationCallbacks,
): IsolationExecution;
export function cleanupResources(
  target: ResourceTarget<"container">,
  settings: IsolationSettings,
): ResourceCleanupResult<"container">;
export function cleanupResources(
  target: ResourceTarget<"directory", "cleanup">,
  settings: IsolationSettings,
): Promise<ResourceCleanupResult<"directory">>;
export function cleanupResources(
  target: ResourceTarget,
  settings: IsolationSettings,
  callbacks: IsolationCallbacks = {},
):
  | IsolationExecution
  | ResourceCleanupResult<"container">
  | Promise<ResourceCleanupResult<"directory">> {
  validateResourceTarget(target);
  return cleanupIsolation(
    target as ResourceTarget<"snapshot">,
    settings,
    callbacks,
  );
}
