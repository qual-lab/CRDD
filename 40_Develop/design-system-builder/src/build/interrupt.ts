/**
 * 中止の合図。
 *
 * @responsibility 中止の合図（Ctrl+C など）を受けて伝える。後始末を終えてから止まるよう、既定の即時の終了を引き受ける。
 * @trace ARCH-000003
 */

/** 中止したときの終了値。 */
export const interrupted = 130;
export function stoppable(): { signal: AbortSignal; release: () => void } {
  const control = new AbortController(),
    names = ["SIGINT", "SIGTERM", "SIGHUP"] as const,
    stop = () => control.abort();
  for (const n of names) process.on(n, stop);
  return {
    signal: control.signal,
    release: () => {
      for (const n of names) process.off(n, stop);
    },
  };
}
