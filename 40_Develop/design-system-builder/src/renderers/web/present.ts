/**
 * 差し込まれた子要素の有無と数の判定。
 *
 * @responsibility 描く内容があるかどうかと、展開した並びが必要な数を満たすかを確かめる。数えるのは差し込んだ中身で、DOM の要素ではない。
 * @trace ARCH-000003
 */
import { Children, type ReactNode } from "react";
/** 必要な数のある差し込み先へ、繰り返しで差し込む並び。数は、値が決まった最初の境界であるここで確かめる。 */
export function counted<T>(
  where: string,
  count: number,
  list: readonly T[],
): readonly T[] {
  if (list.length !== count)
    throw Error(
      `差し込む数が合わない ${where}：${count} 必要で、${list.length} ある`,
    );
  return list;
}
/** 省ける領域に中身があるか。条件で false・null・true・空文字・空の配列になったものは、ないものとして扱う（0 は中身）。中身が空の Fragment は見分けられないため、空のときは渡さない。 */
export const present = (x: ReactNode) =>
  Children.toArray(x).some((c) => c !== "");
