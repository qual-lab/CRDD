/**
 * 保存の照会の解放結果と元のロック世代を保持する。
 * @responsibility 解放不明の証拠を、同じ照会の結果と対象の組へ結び付ける。
 * @trace ARCH-000008
 * @boundary 処置許可を発行せず、詳細は同じ元結果と現在認可からだけ投影する。
 */
import type { LockReference } from "@qual-lab/crdd-lock";
import { observeWorkRecoveryRepository } from "./lock.ts";
import { unconfirmed } from "./outcome.ts";

export type WorkReadRetention = Readonly<{
  discloseReadRetention?: (access: unknown) => Readonly<{
    targetId: string;
    locks: readonly LockReference[];
  }> | null;
}>;

/** 観測不能と解放の確認状態を別に持ち、元ロックが分かる場合だけ後から付ける。 */
export function workRecoveryReadUnavailable(lockReleased = false): Readonly<{
  status: "unconfirmed";
  lockReleased: boolean;
}> &
  WorkReadRetention {
  return { status: "unconfirmed", lockReleased };
}

/** 照会時の解放不明を、照会対象の処置許可とは別に保持する。 @trace ARCH-000008 */
export function withWorkReadRetention<T extends object>(
  result: T,
  binding: string,
  targetId: string,
  locks: readonly LockReference[],
): T & WorkReadRetention {
  if (!locks.length) return result;
  const failure = unconfirmed(
    "lock_unconfirmed",
    { locks: Object.freeze([...locks]), publication: "not_issued" },
    { binding, targetId },
  );
  return Object.defineProperty(result, "discloseReadRetention", {
    value(this: unknown, access: unknown) {
      if (this !== result) return null;
      const repository = observeWorkRecoveryRepository(access);
      return repository?.repositoryBinding === failure.value.binding &&
        repository.revalidate()
        ? { targetId: failure.value.targetId, locks: failure.retained.locks }
        : null;
    },
  });
}
