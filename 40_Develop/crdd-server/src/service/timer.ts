/**
 * 定期処理の開始間隔・重複防止・終了待ちを所有する。
 * @packageDocumentation
 * @responsibility 周期ごとに一件だけを起動し、停止時に同じ処置の終了を待つ。
 * @trace ARCH-000012
 * @boundary 登録した処理の対象、権限、結果や処置内容を知らない。
 */

/**
 * 最初を次のタイマーで開始し、終了後にだけ次の処理を予約する。
 * 終了時はSignalと予約取消で新たな処置を止め、開始済みの処置を待つ。強制停止はしない。
 * 処置の例外はcloseへ伝播しない。処置自身は自分の終了を待たない。
 */
export function startPeriodicTask(
  intervalMs: number,
  run: (signal: AbortSignal) => Promise<void>,
) {
  const controller = new AbortController();
  const { signal } = controller;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: Promise<void> | undefined;

  async function runPeriod(settle: () => void) {
    try {
      await run(signal);
    } catch {
      // 処理の失敗をTimerの終了や他の周期処理の失敗にしない。
    } finally {
      settle();
      if (!signal.aborted) schedule(intervalMs);
    }
  }

  function schedule(delay: number) {
    timer = setTimeout(() => {
      if (signal.aborted) return;
      let settle!: () => void;
      pending = new Promise<void>((resolve) => {
        settle = resolve;
      });
      void runPeriod(settle);
    }, delay);
    timer.unref();
  }

  schedule(0);
  return {
    signal,
    async close() {
      controller.abort();
      clearTimeout(timer);
      await pending;
    },
  };
}
