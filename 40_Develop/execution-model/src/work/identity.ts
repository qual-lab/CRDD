/**
 * 分割保存の試行を識別する値だけを照合する。
 * @trace ARCH-000008
 * @boundary 保存・認可・起動権限は参照しない。
 */
export type QueueItem = Readonly<{ taskId: string; attemptId: string }>;

export type WorkLaunchIdentity = QueueItem &
  Readonly<{ workspaceId: string; launchGeneration: string }>;

export type WorkProcessIdentity = Readonly<{
  pid: number;
  host: string;
  boot: string;
  started: string;
}>;

export type WorkProcessObservation = Omit<WorkProcessIdentity, "started"> &
  Readonly<{ started: string | null }>;

/** 内部の観測用。公開したり、起動や回収の根拠にしたりしない。 */
export type WorkAttemptProcess = WorkLaunchIdentity &
  Readonly<{
    storageBinding: string;
    process: WorkProcessIdentity;
    storageIsCurrent: () => boolean;
  }>;

export type CaptureWorkAttemptProcess = (process: WorkAttemptProcess) => void;

const hostHash = /^[0-9a-f]{64}$/u;
const positiveTicks = /^[1-9][0-9]{0,18}$/u;

export const dockerTaskRecordName =
  /^docker-task\.([a-f0-9]{64})\.([a-f0-9]{64})\.json(\.pending)?$/u;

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
    positiveTicks.test(entry.boot) &&
    typeof entry.started === "string" &&
    positiveTicks.test(entry.started) &&
    BigInt(entry.started) >= BigInt(entry.boot)
  );
}

/** 観測不能・別Hostと、同じHostでの元プロセスの消失を区別する。 */
export function classifyWorkProcess(
  expected: WorkProcessIdentity,
  observed: WorkProcessObservation | null,
) {
  if (
    !observed ||
    observed.pid !== expected.pid ||
    observed.host !== expected.host ||
    !positiveTicks.test(observed.boot) ||
    BigInt(observed.boot) < BigInt(expected.boot)
  )
    return "unconfirmed";
  if (observed.started === null) return "interrupted";
  if (
    !positiveTicks.test(observed.started) ||
    BigInt(observed.started) < BigInt(observed.boot)
  )
    return "unconfirmed";
  if (observed.started === expected.started)
    return observed.boot === expected.boot ? "alive" : "unconfirmed";
  return BigInt(observed.started) > BigInt(expected.started)
    ? "interrupted"
    : "unconfirmed";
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
