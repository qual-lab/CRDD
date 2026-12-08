/**
 * 短期保存ロックの競合を、同じ処置の待ち直しに結び付ける。
 * @responsibility 待機と打切りを共通化し、再試行できる結果を区別する。
 * @trace ARCH-000008
 * @boundary 待つ間は保存や認可を代行しない。呼出し側が期限と停止条件を決める。
 */
import type { TimerOptions } from "node:timers";
import * as timers from "node:timers/promises";

export const STORAGE_CONTENTION = Object.freeze([25, 100, 250, 500]);

/**
 * Node.jsのタイマーで、指定時間または次のイベントループ周回まで待つ。
 * 指定した値を返す。取消によるタイマーの拒否は呼出し側へ伝播する。
 */
export function waitForWorkTimer<T = void>(
  milliseconds: number | "next_turn",
  value?: T,
  options?: TimerOptions,
): Promise<T> {
  return milliseconds === "next_turn"
    ? timers.setImmediate(value, options)
    : timers.setTimeout(milliseconds, value, options);
}

/** 書込みや解放が不明な結果を、短期ロックの競合として扱わない。 */
export function isStorageContention(
  result: Readonly<{ status: string; reason?: string }> | null,
): boolean {
  return result?.status === "blocked" && result.reason === "lock_contended";
}

/**
 * 呼出し側が各間隔で再試行できると判断したときだけ、渡された処置を実行する。
 * Signalの取消や処置のnullで新しい呼出しを止め、直前の結果を返す。
 * 実行中の処置を中断・補償しない。処置の例外・拒否と、取消以外の待機失敗は伝播する。
 */
export async function retryWhile<T>(
  first: T,
  delays: Iterable<number>,
  canRetry: (result: T, milliseconds: number) => boolean,
  run: () => T | Promise<T> | null,
  signal?: AbortSignal,
): Promise<T> {
  let result = first;
  for (const milliseconds of delays) {
    if (signal?.aborted || !canRetry(result, milliseconds)) break;
    if (milliseconds > 0) {
      try {
        await waitForWorkTimer(milliseconds, undefined, { signal });
      } catch (error) {
        if (!signal?.aborted) throw error;
        break;
      }
    }
    if (signal?.aborted) break;
    const pending = run();
    const retried = pending instanceof Promise ? await pending : pending;
    if (retried === null) break;
    result = retried;
  }
  return result;
}
