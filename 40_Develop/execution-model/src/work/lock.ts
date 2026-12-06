/**
 * 分割Workのロック名、保存領域との結び付き、取得時の競合判定を所有する。
 * @responsibility 取得・解放・保全の結果を分類し、操作全体の部分保存や再試行は判断しない。
 * @trace ARCH-000008
 * @boundary 実行モデル内部。ファイル名とidentityは既存の回復契約を維持する。
 */
import { createHash } from "node:crypto";
import {
  acquireLock,
  type Lock,
  type LockReference,
  type LockResult,
  observeLockGeneration,
} from "@qual-lab/crdd-lock";

export function scopeName(
  kind:
    | "objective"
    | "task"
    | "work-topology"
    | "queue"
    | "dispatch"
    | "workspace-admission"
    | "workspace-registration"
    | "technical-retention"
    | "host-record"
    | "docker-admission"
    | "docker-home",
  id: string,
) {
  // 大小文字だけが異なるIDでも、同じ物理ファイルに別の排他を割り当てない。
  const key = createHash("sha256").update(id.toLowerCase()).digest("hex");
  return `execution-model.${kind}.${key}.lock`;
}

/** Graphを公開する処置と、参照先を削除する処置だけで共有する。 */
export const workTopologyLock = scopeName("work-topology", "repository");

export function workOwnerLockName(taskId: string, objectiveId: string | null) {
  return objectiveId === null
    ? scopeName("task", taskId)
    : scopeName("objective", objectiveId);
}

export function workLockIdentity(binding: string, name: string) {
  return `${binding}:${name}`;
}

/** Workspace実行枠を受動観測する。元世代以外の観測値は利用側で公開しない。 @trace ARCH-000008 */
export function observeWorkDispatchGeneration(
  store: Parameters<typeof acquireWorkLock>[0],
  workspaceId: string,
) {
  const name = scopeName("dispatch", workspaceId);
  const observation = observeLockGeneration({
    directory: store.lockDirectory,
    name,
    identity: workLockIdentity(store.binding, name),
  });
  return { name, observation };
}

export function acquireWorkLock(
  store: Readonly<{ binding: string; lockDirectory: string }>,
  name: string,
) {
  return acquireLock({
    directory: store.lockDirectory,
    name,
    identity: workLockIdentity(store.binding, name),
  });
}

export function acquireWorkScopeLock(
  store: Parameters<typeof acquireWorkLock>[0],
  kind: Parameters<typeof scopeName>[0],
  id: string,
) {
  return acquireWorkLock(store, scopeName(kind, id));
}

export function isWorkLockContention(
  result: Exclude<LockResult, { status: "acquired" }>,
) {
  return (
    result.reason === "lock_exists" &&
    result.cleanupConfirmed &&
    result.descriptorClosed
  );
}

type WorkLockFinish =
  | Readonly<{ status: "released" }>
  | Readonly<{ status: "retained" | "unconfirmed"; reference: LockReference }>;

/** 元のロックを一度だけ閉じる。明示保全と解放不能を区別する。 @trace ARCH-000008 */
export function finishWorkLock(
  lock: Lock,
  mode: "release" | "retain" = "release",
): WorkLockFinish {
  try {
    const finished = mode === "retain" ? lock.release(true) : lock.release();
    if (finished)
      return mode === "retain"
        ? { status: "retained", reference: lock.reference }
        : { status: "released" };
  } catch {
    // 例外でも削除済み・保全確認済みにはしない。
  }
  return { status: "unconfirmed", reference: lock.reference };
}

type WorkScopeResult<T> =
  | Readonly<{
      acquired: false;
      contended: boolean;
      failure: Exclude<LockResult, { status: "acquired" }>;
    }>
  | Readonly<{
      acquired: true;
      result:
        | Readonly<{ status: "returned"; value: T }>
        | Readonly<{ status: "threw"; error: unknown }>;
      release: WorkLockFinish;
    }>;

/** 同期の短期処置を一回実行・解放し、処置と解放の結果を別々に返す。 @trace ARCH-000008 */
export function withWorkScope<T>(
  store: Parameters<typeof acquireWorkLock>[0],
  name: string,
  run: (assertLive: Lock["assertLive"], retainOnExit: () => void) => T,
): WorkScopeResult<T> {
  const acquired = acquireWorkLock(store, name);
  if (acquired.status !== "acquired")
    return {
      acquired: false,
      contended: isWorkLockContention(acquired),
      failure: acquired,
    };
  const { lock } = acquired;
  let retain = false;
  let result: Extract<WorkScopeResult<T>, { acquired: true }>["result"];
  try {
    result = {
      status: "returned",
      value: run(lock.assertLive, () => {
        retain = true;
      }),
    };
  } catch (error) {
    result = { status: "threw", error };
  }
  return {
    acquired: true,
    result,
    release: finishWorkLock(lock, retain ? "retain" : "release"),
  };
}
