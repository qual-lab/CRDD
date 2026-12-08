/**
 * Coordinatorが元の終端を保存・読み戻す方針を定める。
 * @responsibility 短期保存の共通部品を使い、終端処置の継続と読み戻しの猶予を決める。
 * @trace ARCH-000005
 */
import { retryWhile, STORAGE_CONTENTION } from "@qual-lab/crdd-execution-model";

/** 同じDocker終端の確定版だけを読み戻す短い猶予。 */
export const TERMINAL_READBACK = Object.freeze([0, 25, 100]);

const TERMINAL_SAVE = Object.freeze({
  initial: [0, ...STORAGE_CONTENTION],
  interval: 1000,
});

/** Serverは終了まで、直接実行は初回の一巡だけ、元の終端結果を保存し直す。 */
export function retryTerminalSave<T>(
  first: T,
  isContended: (result: T) => boolean,
  save: () => T | Promise<T> | null,
  stopSettlement?: AbortSignal,
): Promise<T> {
  function* delays() {
    yield* TERMINAL_SAVE.initial;
    if (stopSettlement) for (;;) yield TERMINAL_SAVE.interval;
  }
  return retryWhile(first, delays(), isContended, save, stopSettlement);
}
