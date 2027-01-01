/**
 * 表示領域の中で内容を拡大・縮小・移動する座標計算。
 *
 * @responsibility Image Viewer と Dependency が共有する。内容は「倍率 × 原寸」の大きさで描き、移動は表示領域のスクロール位置で表す（ページのスクロールとは別）。倍率は比（1 が原寸）。百分率への換算は利用側（Zoom Control）で行う。
 * @trace ARCH-000003
 */
export type Size = { width: number; height: number };
export type Point = [number, number];
/** 位置と倍率。閉じて開き直したときや、対象を切り替えて戻ったときに復元する。 */
export type PanZoomView = { x: number; y: number; scale: number; fit: boolean };
/** 全体表示の倍率。表示領域に内容全体を収め、cap（全体表示で許す最大の倍率）を超えない。 */
export function fitScale(content: Size, viewport: Size, cap: number) {
  if (
    content.width <= 0 ||
    content.height <= 0 ||
    viewport.width <= 0 ||
    viewport.height <= 0
  )
    return Math.min(1, cap);
  return Math.min(
    cap,
    viewport.width / content.width,
    viewport.height / content.height,
  );
}
/** 倍率の範囲。全体表示が下限より小さい場合（巨大な内容）は、全体表示を下限にする。 */
export function scaleRange(fit: number, min: number, max: number) {
  return { min: Math.min(min, fit), max };
}
/** 内容が表示領域より小さいときの中央寄せの余白（片側）。中央寄せしない配置では 0。 */
export function inset(scaled: number, viewport: number, center: boolean) {
  return center ? Math.max(0, (viewport - scaled) / 2) : 0;
}
/** スクロール位置の上限。 */
export function maxScroll(scaled: number, viewport: number) {
  return Math.max(0, scaled - viewport);
}
/** 点 at の下にあるものが、倍率を ratio 倍にした後に to の下へ来る、原点の位置（一方の軸）。 */
export const anchored = (
  origin: number,
  at: number,
  to: number,
  ratio: number,
): number => to - (at - origin) * ratio;
/** at の下の内容を to へ移し、倍率を scale にしたときの表示。範囲の外へは出さない。 */
export function carried(
  view: { x: number; y: number; scale: number },
  scale: number,
  at: Point,
  to: Point,
  content: Size,
  viewport: Size,
  center: boolean,
): PanZoomView {
  const along = (
    scroll: number,
    length: number,
    room: number,
    from: number,
    into: number,
  ) => {
    const now = length * scale,
      origin = anchored(
        inset(length * view.scale, room, center) - scroll,
        from,
        into,
        scale / view.scale,
      );
    return Math.min(
      maxScroll(now, room),
      Math.max(0, inset(now, room, center) - origin),
    );
  };
  return {
    x: along(view.x, content.width, viewport.width, at[0], to[0]),
    y: along(view.y, content.height, viewport.height, at[1], to[1]),
    scale,
    fit: false,
  };
}
/** 二本指の距離と中心。 */
export function pinch(a: Point, b: Point) {
  return {
    distance: Math.hypot(a[0] - b[0], a[1] - b[1]),
    center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Point,
  };
}
