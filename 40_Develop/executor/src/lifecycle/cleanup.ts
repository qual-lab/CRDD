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
  type ResourceCleanupResult,
} from "@qual-lab/crdd-docker-isolation";
import type {
  AttemptCompletionResult,
  AttemptTerminalObservation,
  HomeLease,
} from "./types.ts";

type AttemptHome = Readonly<{
  before: AttemptTerminalObservation;
  lease: HomeLease;
  homeBinding: string;
}>;
const closedAttemptResources = new WeakMap<object, AttemptHome>();
const releasedAttemptHomes = new WeakMap<object, AttemptHome>();
const releasedAttemptCompletions = new WeakMap<
  AttemptCompletionResult,
  Readonly<{ observation: AttemptTerminalObservation; reviewSummary?: string }>
>();

/** Executorが資源の終了を確認した時点と元のHome Leaseを固定する。 @trace ARCH-000008 */
export function rememberAttemptResourcesClosed(
  before: AttemptTerminalObservation,
  lease: HomeLease,
  homeBinding: string,
) {
  if (
    before.processTreeTerminationConfirmed &&
    before.containersAbsent &&
    before.networksAbsent &&
    !before.homeLeaseReleased &&
    !closedAttemptResources.has(before)
  )
    closedAttemptResources.set(before, { before, lease, homeBinding });
}

/** 元のLeaseを解放し、成功した場合だけ元の前後観測を内部で結び付ける。 @trace ARCH-000008 */
export function settleAttemptHomeLease(
  lease: HomeLease,
  before: AttemptTerminalObservation,
  homeBinding: string,
  resourcesClosed: boolean,
) {
  const released = resourcesClosed && releaseHomeLease(lease);
  const after = Object.freeze({ ...before, homeLeaseReleased: released });
  const closed = closedAttemptResources.get(before);
  closedAttemptResources.delete(before);
  if (released && closed?.lease === lease && closed.homeBinding === homeBinding)
    releasedAttemptHomes.set(after, closed);
  return after;
}

/** 読取り専用。元のExecutor通知であることを同じ操作とHomeに照合する。 @trace ARCH-000008 */
export function verifyAttemptResourcesClosed(
  before: unknown,
  operationId: string,
  recoveryId: string,
  homeBinding: string,
) {
  const closed =
    before && typeof before === "object"
      ? closedAttemptResources.get(before)
      : undefined;
  return (
    !!closed &&
    closed.before.operationId === operationId &&
    closed.before.recoveryId === recoveryId &&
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
  const release =
    after && typeof after === "object"
      ? releasedAttemptHomes.get(after)
      : undefined;
  return (
    !!release &&
    release.before === before &&
    release.before.operationId === operationId &&
    release.before.recoveryId === recoveryId &&
    release.homeBinding === homeBinding
  );
}

/** 元のAttemptが同じHome解放の後に確定した結果だけを結び付ける。 @trace ARCH-000008 */
export function rememberReleasedAttemptCompletion(
  result: AttemptCompletionResult,
  observation: AttemptTerminalObservation,
  reviewSummary?: string,
) {
  if (
    releasedAttemptHomes.has(observation) &&
    result.cleanupConfirmed &&
    result.operationId === observation.operationId &&
    result.recoveryId === observation.recoveryId
  )
    releasedAttemptCompletions.set(result, {
      observation,
      ...(reviewSummary !== undefined &&
        result.status === "completed" &&
        !result.cancellationRequested &&
        result.normalizedResult &&
        "decision" in result.normalizedResult && { reviewSummary }),
    });
}

/** 返却された元の終了結果が、同じAttemptの解放通知に対応するかを照合する。 @trace ARCH-000008 */
export function verifyReleasedAttemptCompletion(
  result: unknown,
  observation: unknown,
) {
  return (
    result !== null &&
    typeof result === "object" &&
    observation !== null &&
    typeof observation === "object" &&
    releasedAttemptCompletions.get(result as AttemptCompletionResult)
      ?.observation === observation
  );
}

/** 元の解放済みレビューのみに属する未公開本文。永続化や公開の許可は与えない。 */
export function readReleasedAttemptReviewSummary(
  result: unknown,
  observation: unknown,
) {
  return verifyReleasedAttemptCompletion(result, observation)
    ? (releasedAttemptCompletions.get(result as AttemptCompletionResult)
        ?.reviewSummary ?? null)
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
  options?: Readonly<{ signal?: AbortSignal; stopOnUnknownAbsence?: boolean }>,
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
  options?: Readonly<{ signal?: AbortSignal; stopOnUnknownAbsence?: boolean }>,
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
