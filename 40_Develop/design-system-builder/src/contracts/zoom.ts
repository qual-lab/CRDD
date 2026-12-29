/**
 * 倍率の刻みと範囲。
 *
 * @responsibility Zoom Control・Image Viewer・Dependency が同じ規則で拡大・縮小する。値は百分率（100 が原寸）。
 * @trace ARCH-000003
 */
/** 共通の刻み。利用側の許容範囲で絞る。 */
export const zoomSteps = [
  10, 25, 50, 75, 100, 125, 150, 175, 200, 300, 400, 600, 800,
] as const;
/** 範囲に収める。 */
export function clampZoom(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
/** 範囲の中の刻み。範囲の端が刻みでない場合（全体表示で得た 7% など）は端も段に含める。 */
export function zoomStops(min: number, max: number): number[] {
  const inside = zoomSteps.filter((s) => s > min && s < max);
  return [...new Set([min, ...inside, max])];
}
const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
/** 指定方向の次の段。段の間（連続操作で得た 73% など）からは、指定方向で最も近い段へ進む。端では端のまま。 */
export function nextZoom(
  current: number,
  direction: 1 | -1,
  min: number,
  max: number,
) {
  const stops = zoomStops(min, max),
    value = clampZoom(current, min, max);
  const next =
    direction > 0
      ? stops.find((s) => s > value && !near(s, value))
      : [...stops].reverse().find((s) => s < value && !near(s, value));
  return next ?? (direction > 0 ? max : min);
}
/** 倍率の選択肢。範囲の中の刻みに、現在の倍率（段の間の値）を加える。表示は整数の百分率。 */
export function zoomChoices(
  current: number,
  min: number,
  max: number,
): number[] {
  const value = Math.round(clampZoom(current, min, max));
  const list = zoomSteps.filter(
    (s) => s >= min - 0.5 && s <= max + 0.5,
  ) as number[];
  if (!list.some((s) => near(s, value))) list.push(value);
  return list.sort((a, b) => a - b);
}
/** 下限・上限に達しているか（該当する操作だけを無効にする）。 */
export function zoomBounds(current: number, min: number, max: number) {
  return { minimum: current <= min + 0.5, maximum: current >= max - 0.5 };
}
