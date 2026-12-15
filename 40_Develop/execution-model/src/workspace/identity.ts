/**
 * 分割保存の試行を識別する値だけを照合する。
 * @responsibility Task・Attempt・Workspace・起動世代の組が元の試行を指すかを判定する。
 * @trace ARCH-000008
 * @boundary 保存・認可・起動権限は参照しない。
 */
import {
  classifyWorkProcess,
  isWorkProcessBootInstance,
  isWorkProcessTick,
} from "../attempt/transition.ts";
import { isWorkUuid, usableRecordId } from "../store/layout.ts";
import { isRecord, isResourceId } from "../store/value.ts";

export type QueueItem = Readonly<{ taskId: string; attemptId: string }>;

export type WorkLaunchIdentity = QueueItem &
  Readonly<{ workspaceId: string; launchGeneration: string }>;

export type WorkProcessIdentity = Readonly<{
  pid: number;
  host: string;
  /** 数値形式（Windowsの起動時刻tick）または起動インスタンス形式（LinuxのUUID）。 */
  boot: string;
  /** 数値形式では絶対tick、起動インスタンス形式では起動後の相対tick。 */
  started: string;
}>;

export type WorkProcessObservation = Omit<WorkProcessIdentity, "started"> &
  Readonly<{ started: string | null }>;

/** 公開しない。起動時にServerの実際の待受と同一ホスト照合値を捕捉する。 */
export type WorkServerOwner = Readonly<{
  instanceId: string;
  hostId: string;
  address: "127.0.0.1" | "0.0.0.0";
  port: number;
}>;

export function isWorkServerOwner(value: unknown): value is WorkServerOwner {
  return (
    isRecord(value) &&
    Object.keys(value).length === 4 &&
    isResourceId(value.instanceId) &&
    isWorkUuid(value.instanceId) &&
    typeof value.hostId === "string" &&
    hostHash.test(value.hostId) &&
    (value.address === "127.0.0.1" || value.address === "0.0.0.0") &&
    typeof value.port === "number" &&
    Number.isInteger(value.port) &&
    value.port > 0 &&
    value.port <= 65_535
  );
}

export function sameWorkServerOwner(
  left: WorkServerOwner,
  right: WorkServerOwner,
) {
  return (
    left.instanceId === right.instanceId &&
    left.hostId === right.hostId &&
    left.address === right.address &&
    left.port === right.port
  );
}

/** 内部の観測用。公開したり、起動や回収の根拠にしたりしない。 */
export type WorkAttemptProcess = WorkLaunchIdentity &
  Readonly<{
    storageBinding: string;
    process: WorkProcessIdentity;
    storageIsCurrent: () => boolean;
  }>;

export type OwnedWorkLaunch = WorkLaunchIdentity &
  Readonly<{
    storageBinding: string;
    owner: WorkServerOwner;
    storageIsCurrent: () => boolean;
    recoveryStarted: boolean;
    recoveryOwner?: WorkServerOwner;
  }>;

export type CaptureWorkAttemptProcess = (process: WorkAttemptProcess) => void;

const hostHash = /^[0-9a-f]{64}$/u;

export function isWorkProcessIdentity(
  value: unknown,
): value is WorkProcessIdentity {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  const entry = value as Record<string, unknown>;
  return (
    Object.keys(entry).length === 4 &&
    typeof entry.pid === "number" &&
    Number.isSafeInteger(entry.pid) &&
    entry.pid > 0 &&
    typeof entry.host === "string" &&
    hostHash.test(entry.host) &&
    typeof entry.boot === "string" &&
    typeof entry.started === "string" &&
    isWorkProcessTick(entry.started) &&
    // 開始が起動以後であることは、同じ時刻軸の数値形式だけで確認できる。
    (isWorkProcessTick(entry.boot)
      ? BigInt(entry.started) >= BigInt(entry.boot)
      : isWorkProcessBootInstance(entry.boot))
  );
}

/** Taskファイル名の大小文字違いは同じQueue上の候補に結び付ける。 */
export function queueItemKey(item: QueueItem) {
  return `${item.taskId.toLowerCase()}\0${item.attemptId}`;
}

export function sameWorkItem(left: QueueItem, right: QueueItem) {
  return left.taskId === right.taskId && left.attemptId === right.attemptId;
}

/** 別表記の候補を不存在・元の行のどちらにも畳まない。 */
export function findQueueItemMatch(
  queue: readonly QueueItem[],
  item: QueueItem,
) {
  const taskKey = item.taskId.toLowerCase();
  const entry = queue.find(
    (candidate) =>
      candidate.attemptId === item.attemptId &&
      candidate.taskId.toLowerCase() === taskKey,
  );
  if (!entry) return { status: "missing" } as const;
  return sameWorkItem(entry, item)
    ? ({ status: "exact", entry } as const)
    : ({ status: "alias" } as const);
}

/** 起動後の回収は、Queue上の組に加えて実行先と起動世代も完全一致させる。 */
export function sameWorkLaunch(
  left: WorkLaunchIdentity,
  right: WorkLaunchIdentity,
) {
  return (
    sameWorkItem(left, right) &&
    left.workspaceId === right.workspaceId &&
    left.launchGeneration === right.launchGeneration
  );
}

/** 元の物理保存先・起動世代・プロセスに同じ観測を適用できる場合だけ一致する。 */
export function sameWorkAttemptProcess(
  before: WorkAttemptProcess,
  after: WorkAttemptProcess,
) {
  return (
    before.storageBinding === after.storageBinding &&
    sameWorkLaunch(before, after) &&
    classifyWorkProcess(before.process, after.process) === "alive"
  );
}

export function isQueueItem(value: unknown): value is QueueItem {
  return (
    isRecord(value) &&
    usableRecordId(value.taskId) &&
    isResourceId(value.attemptId)
  );
}
