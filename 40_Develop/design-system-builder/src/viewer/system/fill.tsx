/**
 * 塗りの値の見本。
 *
 * @responsibility 一色の塗りは色として、層を持つ塗りは、重ねた見本と、下から順の層・色の点で示す。描き方は製品の画面と同じ変換を使い、値は解かない。
 * @trace ARCH-000003
 */
import type { ReactNode } from "react";
import {
  type Fill,
  type FillLayer,
  flatColor,
} from "../../contracts/token-types.ts";
import { planesCSS, valueCSS } from "../../renderers/web/bindings.ts";

const length = ({ value, unit }: { value: number; unit: string }) =>
  value + unit;
const shapes = { circle: "円", ellipse: "楕円" } as const;
const repeats = {
  both: "縦横に繰り返す",
  horizontal: "横に繰り返す",
  vertical: "縦に繰り返す",
  none: "繰り返さない",
} as const;
/** 層の形・向き・大きさの説明。 */
export function formOf(layer: FillLayer<unknown>): string {
  if (layer.kind === "solid") return "単色";
  const { size, position, repeat } = layer;
  return [
    layer.kind === "linear"
      ? `線形 ${layer.angle}度`
      : `放射状の${shapes[layer.shape]}　中心 ${length(layer.center.x)}・${length(layer.center.y)}　広がり ${
          layer.radius === "auto"
            ? "自動"
            : "x" in layer.radius
              ? `${length(layer.radius.x)}・${length(layer.radius.y)}`
              : length(layer.radius)
        }`,
    size
      ? `大きさ ${length(size.width)}・${length(size.height)}`
      : "面いっぱい",
    ...(position ? [`位置 ${length(position.x)}・${length(position.y)}`] : []),
    ...(size || repeat ? [repeats[repeat ?? "both"]] : []),
  ].join("　");
}
/** 重ねた見本。値は参照を含まない。 */
export function FillSample({ value }: { value: Fill }) {
  const { image, size, position, repeat } = planesCSS(value, () => false);
  return (
    <i
      className="fill-sample"
      aria-hidden
      style={{
        backgroundColor: valueCSS("fill", value, "Fill"),
        backgroundImage: image,
        backgroundSize: size,
        backgroundPosition: position,
        backgroundRepeat: repeat,
      }}
    />
  );
}
/** 塗りの値。color は、一つの色の示し方。 */
export function FillValue({
  value,
  color,
}: {
  value: Fill;
  color: (c: unknown) => ReactNode;
}) {
  if (!value.length) return <>塗りなし</>;
  const flat = flatColor(value);
  if (flat !== undefined) return <>{color(flat)}</>;
  return (
    <div className="fill-value">
      <FillSample value={value} />
      <ol aria-label="塗りの層（下から上の順）">
        {value.map((layer, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: 並びが固定で、ほかに一意の値がない
          <li key={i}>
            {formOf(layer)}
            {layer.kind === "solid" ? (
              <div>{color(layer.color)}</div>
            ) : (
              layer.stops.map((s, j) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: 並びが固定で、ほかに一意の値がない
                <div key={j}>
                  {s.position ? length(s.position) : "位置は自動"}{" "}
                  {color(s.color)}
                </div>
              ))
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
