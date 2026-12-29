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
/** 表示領域の点（左上からの距離）の下にある内容の座標（原寸）。 */
export function contentAt(
  view: { x: number; y: number; scale: number },
  point: Point,
  content: Size,
  viewport: Size,
  center: boolean,
): Point {
  const ix = inset(content.width * view.scale, viewport.width, center),
    iy = inset(content.height * view.scale, viewport.height, center);
  return [
    (view.x + point[0] - ix) / view.scale,
    (view.y + point[1] - iy) / view.scale,
  ];
}
/** 内容の座標 at を表示領域の点 point に置くスクロール位置。範囲の外へは出さない。 */
export function placeAt(
  at: Point,
  point: Point,
  scale: number,
  content: Size,
  viewport: Size,
  center: boolean,
): Point {
  const w = content.width * scale,
    h = content.height * scale;
  const x = inset(w, viewport.width, center) + at[0] * scale - point[0],
    y = inset(h, viewport.height, center) + at[1] * scale - point[1];
  return [
    Math.min(maxScroll(w, viewport.width), Math.max(0, x)),
    Math.min(maxScroll(h, viewport.height), Math.max(0, y)),
  ];
}
/** 基準点（ポインター・指の中心・表示の中央）の下の内容を動かさずに倍率を変える。 */
export function zoomAbout(
  view: { x: number; y: number; scale: number },
  to: number,
  point: Point,
  content: Size,
  viewport: Size,
  center: boolean,
): PanZoomView {
  const at = contentAt(view, point, content, viewport, center);
  const [x, y] = placeAt(at, point, to, content, viewport, center);
  return { x, y, scale: to, fit: false };
}
/** 二本指の距離と中心。 */
export function pinch(a: Point, b: Point) {
  return {
    distance: Math.hypot(a[0] - b[0], a[1] - b[1]),
    center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Point,
  };
}
