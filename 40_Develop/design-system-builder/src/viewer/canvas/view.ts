/**
 * 広いキャンバスの、表示位置と倍率の計算。
 *
 * @responsibility キャンバスの座標と、画面の座標の間を変える。描画と操作は持たない。
 * @trace ARCH-000003
 */
import { clampZoom } from "../../contracts/zoom.ts";
import {
  anchored,
  fitScale,
  type Point as Spot,
} from "../../renderers/web/panzoom.ts";

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Rect = Point & Size;
/** 画面の位置 ＝ キャンバスの位置 × scale ＋ (x, y)。 */
export type View = Point & { scale: number };

export const limits = { min: 0.04, max: 4 } as const;
/** 画面の位置 at の下にあるものを to（省くと同じ所）へ移し、倍率を替える。 */
export function zoomAt(view: View, by: number, at: Spot, to = at): View {
  const scale = clampZoom(by, limits.min, limits.max),
    ratio = scale / view.scale;
  return {
    scale,
    x: anchored(view.x, at[0], to[0], ratio),
    y: anchored(view.y, at[1], to[1], ratio),
  };
}
/** 範囲の全体を、表示領域の中央に収める。most を超えては大きくしない。 */
export function fitTo(of: Rect, area: Size, most = 1, margin = 28): View {
  const inner = {
      width: Math.max(1, area.width - margin * 2),
      height: Math.max(1, area.height - margin * 2),
    },
    scale = fitScale(of, inner, most);
  return {
    scale,
    x: (area.width - of.width * scale) / 2 - of.x * scale,
    y: (area.height - of.height * scale) / 2 - of.y * scale,
  };
}
/** 表示領域に見えている、キャンバスの範囲。 */
export const seen = (view: View, area: Size): Rect => ({
  x: -view.x / view.scale,
  y: -view.y / view.scale,
  width: area.width / view.scale,
  height: area.height / view.scale,
});
export const grow = (r: Rect, by: number): Rect => ({
  x: r.x - by,
  y: r.y - by,
  width: r.width + by * 2,
  height: r.height + by * 2,
});
export const meets = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;
/** すべてを含む範囲。 */
export function around(list: readonly Rect[]): Rect {
  if (!list.length) return { x: 0, y: 0, width: 1, height: 1 };
  const x = Math.min(...list.map((r) => r.x)),
    y = Math.min(...list.map((r) => r.y));
  return {
    x,
    y,
    width: Math.max(...list.map((r) => r.x + r.width)) - x,
    height: Math.max(...list.map((r) => r.y + r.height)) - y,
  };
}
/** 内容を見失わないよう、少なくとも一部が見える位置にとどめる。 */
export function hold(view: View, of: Rect, area: Size): View {
  const keep = 80,
    within = (at: number, start: number, length: number, room: number) =>
      Math.min(
        room - keep - start * view.scale,
        Math.max(keep - (start + length) * view.scale, at),
      );
  return {
    scale: view.scale,
    x: within(view.x, of.x, of.width, area.width),
    y: within(view.y, of.y, of.height, area.height),
  };
}
/** 倍率の段階。見せる情報の量を決める。 */
export type Level = "far" | "middle" | "near";
export const levelOf = (scale: number): Level =>
  scale < 0.45 ? "far" : scale <= 1 ? "middle" : "near";
