/**
 * 保存済み試行の起動情報を読取り専用で観測する。
 * @responsibility 保存先ごとの起動候補を列挙し、確定記録と途中版・観測不能を区別する。
 * @trace ARCH-000008
 * @boundary 試行を変更・確定せず、現行の起動候補だけを渡す。
 */
import { opendir } from "node:fs/promises";
import path from "node:path";
import { readInterruptedWorkDockerReference } from "../recovery/docker-home.ts";
import { loadHostRecord } from "../recovery/host-record.ts";
import { absent, sameWorkFile, workFileIdentity } from "../store/codec.ts";
import { executionStorageRoot, usableRecordId } from "../store/layout.ts";
import {
  observeWorkRecords,
  observeWorkStorageArea,
  type WorkRecordLocations,
} from "../store/observation.ts";
import { findHostRecordFile } from "../store/recovery-record-name.ts";
import { loadTask } from "../task/record.ts";
import {
  type OwnedWorkLaunch,
  sameWorkLaunch,
  sameWorkServerOwner,
  type WorkAttemptProcess,
} from "../workspace/identity.ts";
import type { WorkAttempt } from "./types.ts";

/** 同じ回復参照の最終照合を、応答を組み立てる側へ渡す。 */
export type CaptureWorkRecoveryReference = (
  recoveryId: string,
  isCurrent: (atPublication?: () => boolean) => boolean,
) => void;

/** 起動元の情報は引渡し中の試行に限って観測側へ渡す。 */
export function readWorkAttemptProcess(
  store: Readonly<{ binding: string; check: () => boolean }>,
  taskId: string,
  attempt: WorkAttempt,
): WorkAttemptProcess | undefined {
  if (
    attempt.state !== "dispatching" ||
    attempt.interruption !== undefined ||
    attempt.launchOwner !== undefined ||
    !attempt.launchGeneration ||
    !attempt.launchProcess
  )
    return undefined;
  return {
    taskId,
    attemptId: attempt.id,
    workspaceId: attempt.workspaceId,
    launchGeneration: attempt.launchGeneration,
    storageBinding: store.binding,
    process: attempt.launchProcess,
    storageIsCurrent: () => {
      try {
        return store.check();
      } catch {
        return false;
      }
    },
  };
}

/** 結果の確定と、作業の外部作用の観測を区別する。持ち主と回収世代は公開しない。 */
export function projectWorkInterruption(
  attempt: WorkAttempt,
  ownerUnknown = false,
  target?: Readonly<{
    store: WorkRecordLocations;
    taskId: string;
    source: ReturnType<typeof loadTask>;
    captureReference?: CaptureWorkRecoveryReference | undefined;
  }>,
) {
  if (attempt.interruption?.phase === "settled")
    return { executionEffects: "unknown" as const };
  if (
    attempt.interruption?.phase === "unconfirmed" ||
    ownerUnknown ||
    (target &&
      attempt.launchOwner &&
      (attempt.state === "dispatching" || attempt.interruption) &&
      !absent(`${target.store.taskFile(target.taskId)}.pending`))
  ) {
    const reference =
      target && observeInterruptionRecoveryReference(attempt, target);
    if (reference) target?.captureReference?.(reference.id, reference.check);
    return {
      executionObservation: "unconfirmed" as const,
      ...(reference && { recoveryId: reference.id }),
    };
  }
  if (attempt.interruption)
    return { executionObservation: "recovering" as const };
  return {};
}

/** 認可済み読取りの起動に結び付いた実在の記録だけを案内し、回復権限は返さない。 */
function observeInterruptionRecoveryReference(
  attempt: WorkAttempt,
  {
    store,
    taskId,
    source,
  }: Readonly<{
    store: WorkRecordLocations;
    taskId: string;
    source: ReturnType<typeof loadTask>;
  }>,
) {
  const operationId = attempt.launchHostOperation;
  if (
    !operationId ||
    !attempt.launchGeneration ||
    !attempt.launchOwner ||
    !attempt.launchDockerStages
  )
    return;
  const directory = path.join(
    executionStorageRoot(store.repositoryRoot),
    "recovery",
  );
  const launch = {
    taskId,
    attemptId: attempt.id,
    workspaceId: attempt.workspaceId,
    launchGeneration: attempt.launchGeneration,
  };
  const hostId = `host-operation.${operationId}`;
  try {
    const area = observeWorkStorageArea(store.repositoryRoot, [directory]);
    if (area.binding !== store.binding || !area.check() || !store.check())
      return;
    const file = findHostRecordFile(directory, hostId);
    if (!file || !absent(`${file}.pending`)) return;
    const identity = workFileIdentity(file);
    const host = loadHostRecord(file, store.binding, hostId);
    if (!host?.attempt || !sameWorkLaunch(launch, host.attempt)) return;
    let checkDockerReference:
      | ((atPublication?: () => boolean) => boolean)
      | undefined;
    const observed = readInterruptedWorkDockerReference(
      store.repositoryRoot,
      store.binding,
      taskId,
      operationId,
      { ...launch, dockerStages: attempt.launchDockerStages },
      undefined,
      (check) => {
        checkDockerReference = check;
      },
    );
    const taskFile = store.taskFile(taskId);
    if (!absent(`${taskFile}.pending`)) return;
    const { task, bytes, identity: taskFileIdentity } = source;
    const saved = task.attempts.find(({ id }) => id === attempt.id);
    if (
      !saved ||
      saved.launchGeneration !== attempt.launchGeneration ||
      saved.workspaceId !== attempt.workspaceId ||
      !saved.launchOwner ||
      !sameWorkServerOwner(saved.launchOwner, attempt.launchOwner) ||
      saved.launchHostOperation !== operationId ||
      saved.interruption?.generation !== attempt.interruption?.generation ||
      saved.interruption?.phase !== attempt.interruption?.phase ||
      saved.state !== attempt.state ||
      saved.launchDockerStages?.length !== attempt.launchDockerStages.length ||
      saved.launchDockerStages.some(
        (id, index) => id !== attempt.launchDockerStages?.[index],
      ) ||
      observed.status === "unconfirmed"
    )
      return;
    const current = () =>
      findHostRecordFile(directory, hostId) === file &&
      absent(`${file}.pending`) &&
      absent(`${taskFile}.pending`) &&
      area.check() &&
      store.check();
    const check = (atPublication?: () => boolean) => {
      try {
        const dockerIsCurrent = checkDockerReference;
        if (!dockerIsCurrent) return false;
        return sameWorkFile(taskFile, taskFileIdentity, bytes, () =>
          sameWorkFile(
            file,
            identity,
            host.bytes,
            () => current() && dockerIsCurrent(atPublication) && current(),
          ),
        );
      } catch {
        return false;
      }
    };
    if (!check()) return;
    return {
      id: observed.status === "recorded" ? observed.recoveryId : hostId,
      check,
    };
  } catch {
    return;
  }
}

function readOwnedWorkLaunch(
  store: Readonly<{ binding: string; check: () => boolean }>,
  taskId: string,
  attempt: WorkAttempt,
): OwnedWorkLaunch | undefined {
  if (
    (attempt.state !== "dispatching" &&
      attempt.interruption?.phase !== "release_ready") ||
    !attempt.launchGeneration ||
    !attempt.launchOwner
  )
    return undefined;
  return {
    taskId,
    attemptId: attempt.id,
    workspaceId: attempt.workspaceId,
    launchGeneration: attempt.launchGeneration,
    owner: attempt.launchOwner,
    storageBinding: store.binding,
    storageIsCurrent: store.check,
    recoveryStarted: attempt.interruption !== undefined,
    ...(attempt.interruption?.resourceOwner && {
      recoveryOwner: attempt.interruption.resourceOwner,
    }),
  };
}

export function isWorkOwnerUnconfirmed(
  store: Readonly<{ binding: string; check: () => boolean }>,
  taskId: string,
  attempt: WorkAttempt,
  observe?: (owner: OwnedWorkLaunch) => boolean,
) {
  const launch = observe && readOwnedWorkLaunch(store, taskId, attempt);
  return !!launch && observe?.(launch) === true;
}

/**
 * 起動済みServerが許可された正規保存先の引渡し候補だけを、書込みなしで巡回する。
 * @trace ARCH-000008
 * @precondition directoryとbindingはServer自身が決め、HTTP・MCPの入力から作らない。
 */
type WorkObservationTarget = Readonly<{
  directory: string;
  binding: string;
  isCurrent: () => boolean;
}>;

export function scanWorkAttemptProcesses(
  source: WorkObservationTarget,
  signal: AbortSignal,
) {
  return scanWorkLaunches(source, signal, readWorkAttemptProcess);
}

/** Serverの持ち主が保存された同じ起動だけを、自動回収の候補として観測する。 @trace ARCH-000008 */
export function scanOwnedWorkLaunches(
  source: WorkObservationTarget,
  signal: AbortSignal,
) {
  // 元の確定版を候補に限って渡す。途中版を回収権限に使う処理は排他側が担う。
  return scanWorkLaunches(source, signal, readOwnedWorkLaunch, true);
}

async function* scanWorkLaunches<T extends { storageIsCurrent: () => boolean }>(
  source: WorkObservationTarget,
  signal: AbortSignal,
  project: (
    store: Readonly<{ binding: string; check: () => boolean }>,
    taskId: string,
    attempt: WorkAttempt,
  ) => T | undefined,
  includePending = false,
): AsyncGenerator<T> {
  const permitted = () => !signal.aborted && source.isCurrent();
  try {
    if (!permitted()) return;
    const store = observeWorkRecords(source.directory);
    if (store.binding !== source.binding || !store.check()) return;
    // Directoryを逐次読み、候補のないTaskが多くても同期全件走査しない。
    const entries = await opendir(store.tasks, { bufferSize: 16 });
    const current = () => permitted() && store.check();
    for await (const entry of entries) {
      if (!current()) return;
      if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
      const taskId = entry.name.slice(0, -5);
      if (!usableRecordId(taskId)) continue;
      let candidate: T | undefined;
      try {
        const file = store.taskFile(taskId);
        if (!includePending && !absent(`${file}.pending`)) continue;
        const { task } = loadTask(file, taskId, store);
        const active = task.attempts.find(
          ({ state, interruption }) =>
            state === "dispatching" || interruption?.phase === "release_ready",
        );
        if (active && (includePending || absent(`${file}.pending`))) {
          candidate = project(
            { binding: store.binding, check: current },
            task.id,
            active,
          );
        }
      } catch {
        // 対象一件の途中更新・読取り不能は中断とみなさない。
      }
      if (candidate?.storageIsCurrent()) yield candidate;
    }
  } catch {
    // 保存先の停止・置換・観測不能では候補を発行しない。
  }
}
