/**
 * 試験だけが組み立てるSnapshotを実際の保存Ownerで書く。
 * @packageDocumentation
 * @responsibility 本番に試験用の書込み入口を追加せず、排他・CAS・回復を実装で検証する。
 * @trace ARCH-000004
 * @level IT
 * @boundary 試験所有の保存領域と既存Writer。
 */
import { writeSnapshotOwned } from "../../src/composition/crud.ts";
import { acquireSnapshotPilotLock, blocked } from "../../src/storage/lock.ts";
import { ExecutionStorageBlockedError } from "../../src/storage/store.ts";

export function writeSnapshot(
  workingDirectory: Parameters<typeof acquireSnapshotPilotLock>[0],
  binding: string,
  payloadJson: string,
  expectedRevision: number,
): ReturnType<typeof writeSnapshotOwned> {
  const acquired = acquireSnapshotPilotLock(workingDirectory);
  if (acquired.status !== "completed") return blocked(acquired.reason);
  const lock = acquired.value;
  let boundaryError: ExecutionStorageBlockedError | null = null;
  let outcome: ReturnType<typeof writeSnapshotOwned>;
  try {
    outcome = writeSnapshotOwned(lock, binding, payloadJson, expectedRevision);
  } catch (error) {
    if (error instanceof ExecutionStorageBlockedError) boundaryError = error;
    outcome = blocked("coordinator_snapshot_invalid_or_unconfirmed", true);
  }
  const released = lock.release();
  if (boundaryError) {
    if (!released)
      boundaryError.cause = "coordinator_snapshot_lock_release_unconfirmed";
    throw boundaryError;
  }
  if (!released)
    return blocked("coordinator_snapshot_lock_release_unconfirmed", true);
  return outcome;
}
