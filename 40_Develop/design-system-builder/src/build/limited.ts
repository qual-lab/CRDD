/**
 * 同時に動かす数の制限。
 *
 * @responsibility 決めた数までを同時に動かし、すべての終了を待ってから、渡した順に結果か失敗を返す。
 * @trace ARCH-000003
 */

/** 失敗しても、残りの終了を待つ。先に終わったものだけを示すと、理由が実行のたびに変わる。 */
export async function limited<T>(
  most: number,
  tasks: readonly (() => Promise<T>)[],
): Promise<T[]> {
  const results: PromiseSettledResult<T>[] = [];
  let next = 0;
  const work = async () => {
    for (let at = next++; at < tasks.length; at = next++) {
      const [r] = await Promise.allSettled([
        // 始める前の失敗も、その一件の失敗とする。
        (async () => (tasks[at] as () => Promise<T>)())(),
      ]);
      results[at] = r;
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, most) }, work));
  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length === 1) throw failed[0]?.reason;
  if (failed.length)
    throw Error(
      failed
        .map(({ reason: e }) => (e instanceof Error ? e.message : String(e)))
        .join("\n"),
      { cause: new AggregateError(failed.map((r) => r.reason)) },
    );
  return results.map((r) => (r as PromiseFulfilledResult<T>).value);
}
