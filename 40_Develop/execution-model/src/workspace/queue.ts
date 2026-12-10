/**
 * Workspaceの待ち行列の保存形式を読む。
 * @responsibility Queueが保持するTask・Attempt参照と、元の並びの保存値を検査する。
 * @trace ARCH-000008
 * @boundary Queue本文だけを読み、試行の書込みや引渡しは行わない。
 */
import { readWorkRecord } from "../store/codec.ts";
import { isQueueItem, queueItemKey } from "./identity.ts";

/** Queueのexact Itemと物理名の別表記を区別する。 @trace ARCH-000008 */
export function readQueue(
  file: string,
  captureIdentity?: (identity: string) => void,
) {
  const { bytes, value } = readWorkRecord(file, 1n, captureIdentity);
  if (
    !Array.isArray(value) ||
    !value.every(isQueueItem) ||
    new Set(value.map(queueItemKey)).size !== value.length
  )
    throw new Error("queue_invalid");
  return { bytes, queue: value };
}
