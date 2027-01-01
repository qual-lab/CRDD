/**
 * 組み込みの要素に書いた見た目の値の描き方。
 *
 * @responsibility 配置の appearance（部位を持たない属性）を、要素の data 属性と CSS の値へ変える。値の意味は属性が、部品の事情は定義が持つ。
 * @trace ARCH-000003
 */

import type { Solid } from "@product/appearance";
import type { CSSProperties } from "react";
import type { Color } from "../../../contracts/color.ts";
import {
  isProperty,
  type Property,
  type properties,
} from "../../../contracts/style-properties.ts";
import type { Size } from "../../../contracts/token-types.ts";
import { css, positioned, type Root } from "../appearance.ts";
import {
  contourCSS,
  drawnBy,
  type Kind,
  layers,
  markOf,
  roleIn,
  sideIn,
  transforms,
} from "../bindings.ts";

type Token = `Semantic.${string}`;
type Spec<P extends Property> = (typeof properties)[P];
/** 属性ごとに書ける値。undefined は、書いていないことと同じ。 */
type Given<P extends Property> =
  | (Spec<P> extends { choices: readonly (infer C)[] }
      ? C
      : Spec<P>["type"] extends "dimension"
        ?
            | 0
            | "None"
            | Size
            | Token
            | (P extends "Radius" | "Gap" ? "Inherit" : never)
            // 中身の幅を下限にする。はみ出した中身を、置いた枠がスクロールする。
            | (P extends "MinWidth" ? "Hug" : never)
            | (P extends "Width" ? "Indent" : never)
        : Spec<P>["type"] extends "fill"
          ? "None" | Solid | Token | Color
          : Spec<P>["type"] extends "number" | "order"
            ? number | "Auto"
            : Spec<P>["type"] extends "boolean"
              ? boolean
              : // 質感は、部品の属性だけが決める。
                Spec<P>["type"] extends "material"
                ? never
                : unknown)
  | undefined;
export type Values = { readonly [P in Property]?: Given<P> };
/** 一つの列の幅。Auto は中身と残り、Hug は中身、Fill は残り、weight は残りの比と、守る下限（Hug は、折り返さない中身の幅）。 */
export type Track =
  | "Auto"
  | "Hug"
  | "Fill"
  | Size
  | Token
  | {
      readonly weight: number;
      readonly min?: "Hug" | Size | Token | undefined;
    };
/** 縦横に並べる指定。Parent は、親の列・行をそのまま使う。Content は、表（Table）の列の幅を中身の幅の比で決め、枠いっぱいに広げる。 */
export type Grid = {
  readonly Tracks?: readonly Track[] | "Parent" | "Content" | undefined;
  readonly RowTracks?: readonly Track[] | "Parent" | undefined;
  /** 何列にまたがるか。All は最後の列まで。 */
  readonly Span?: number | "All" | undefined;
  readonly RowSpan?: number | undefined;
  /** 置く列・行。1 から数える。 */
  readonly Column?: number | undefined;
  readonly Row?: number | undefined;
};
/** 面に敷く模様。 */
export type Pattern = {
  readonly kind: "Dots" | "Checker";
  readonly size: Size | Token;
  readonly front: Solid | Token;
  readonly back?: Solid | Token | undefined;
  readonly mark?: Size | Token | undefined;
};
/** 端を矢じりの形に切り、その先へ続くことを示す。depth は切り込みの深さ。切った側の角は丸めない。 */
export type Pointed = {
  readonly start?: boolean | undefined;
  readonly end?: boolean | undefined;
  readonly depth: Size | Token;
};
export type Look = Values &
  Grid & {
    readonly [L in (typeof layers)[number]]?: Values;
  } & {
    readonly Pattern?: Pattern | undefined;
    readonly Pointed?: Pointed | undefined;
    /** 残りの幅を使う領域を、中身の幅より狭くしない。折り返す並びでは、入りきらないときに次の行へ送る。 */
    readonly KeepContent?: true | undefined;
    /** 中に置いた行の始まりを下げる幅。行の面は端まで広げ、行の側が Width の Indent で空ける。 */
    readonly Indent?: 0 | Size | Token | undefined;
    /** 横に送った後、いちばん近い子の始まりへそろえる。 */
    readonly Snap?: "Children" | undefined;
    /** 端まで送っても、外側の領域を続けて送らない。 */
    readonly Overscroll?: "Contain" | undefined;
  };
const trackCSS = (t: Track): string =>
  t === "Auto"
    ? "auto"
    : t === "Hug"
      ? "max-content"
      : t === "Fill"
        ? "minmax(0,1fr)"
        : typeof t === "object" && "weight" in t
          ? `minmax(${t.min === undefined ? 0 : t.min === "Hug" ? "max-content" : css("Width", t.min)},${t.weight}fr)`
          : css("Width", t);
function gridded(look: Grid, style: Record<string, string>): void {
  const { Tracks, RowTracks, Span, RowSpan, Column, Row } = look;
  if (Tracks === "Content") return;
  if (Tracks || RowTracks) style.display = "grid";
  if (Tracks)
    style.gridTemplateColumns =
      Tracks === "Parent" ? "subgrid" : Tracks.map(trackCSS).join(" ");
  if (RowTracks)
    style.gridTemplateRows =
      RowTracks === "Parent" ? "subgrid" : RowTracks.map(trackCSS).join(" ");
  if (Span !== undefined || Column !== undefined)
    style.gridColumn =
      Span === "All"
        ? `${Column ?? 1} / -1`
        : `${Column ?? "auto"} / span ${Span ?? 1}`;
  if (RowSpan !== undefined || Row !== undefined)
    style.gridRow = `${Row ?? "auto"} / span ${RowSpan ?? 1}`;
}
function patterned(p: Pattern, style: Record<string, string>): void {
  const size = css("Width", p.size),
    front = css("Fill", p.front),
    back = p.back === undefined ? "transparent" : css("Fill", p.back),
    mark = p.mark === undefined ? "1px" : css("Width", p.mark);
  style.backgroundImage =
    p.kind === "Dots"
      ? `radial-gradient(${front} ${mark},transparent ${mark})`
      : `conic-gradient(${front} 25%,${back} 0 50%,${front} 0 75%,${back} 0)`;
  style.backgroundSize = `${size} ${size}`;
  if (p.kind === "Checker") style.backgroundAttachment = "local";
}
function pointed(p: Pointed, style: Record<string, string>): void {
  if (!p.start && !p.end) return;
  const depth = css("Width", p.depth),
    start = p.start ? depth : "0px",
    end = p.end ? `calc(100% - ${depth})` : "100%";
  style.clipPath = `polygon(${[
    `${start} 0`,
    `${end} 0`,
    ...(p.end ? ["100% 50%"] : []),
    `${end} 100%`,
    `${start} 100%`,
    ...(p.start ? ["0 50%"] : []),
  ].join(",")})`;
  for (const [side, on] of [
    ["Start", p.start],
    ["End", p.end],
  ] as const)
    if (on)
      for (const row of ["Start", "End"])
        style[`border${row}${side}Radius`] = "0";
}
const cached = new WeakMap<Look, Partial<Record<Kind, Root>>>();
/** 同じ値の並びは、一度だけ変える（定数の指定は、生成したコードが使い回す）。 */
export function surface(look: Look | undefined, kind: Kind): Root {
  if (!look) return {};
  const known = cached.get(look)?.[kind];
  if (known) return known;
  const out: Record<string, unknown> = {},
    style: Record<string, string> = {},
    has = (p: string) => (look as Record<string, unknown>)[p] !== undefined;
  const put = (part: string, values: Values): void => {
    for (const [name, value] of Object.entries(values)) {
      // 重ねる論理部位は、下で部位ごとに描く。
      if (value === undefined || !isProperty(name)) continue;
      const property = name as Property,
        mark = markOf[property];
      if (mark) {
        out[mark] = value;
        continue;
      }
      const moved = transforms[property]?.[0],
        role = roleIn(kind, part, property),
        side = sideIn(part),
        to =
          moved ??
          drawnBy(kind, {
            property,
            ...(role ? { role } : {}),
            ...(side ? { side } : {}),
          });
      if (moved) out["data-transform"] = true;
      if (property === "ItemWidth") out["data-items"] = true;
      // 置き方は、下でまとめて描く。
      if (!to) continue;
      const text =
        value === "Current"
          ? part === "FocusRing"
            ? "color-mix(in srgb,currentColor calc(var(--ring-opacity,1)*100%),transparent)"
            : "currentColor"
          : value === "Inherit"
            ? "inherit"
            : value === "Indent"
              ? "var(--indent,0px)"
              : // 計算で作った色
                typeof value === "string" && value.startsWith("#")
                ? value
                : value === "Hug"
                  ? "max-content"
                  : css(property, value, property === "Blur");
      if (to === "background") style.background = text;
      else style[to] = contourCSS(to, text);
    }
  };
  put("", look);
  for (const l of layers) {
    const v = look[l];
    if (v) put(l, v);
  }
  gridded(look, style);
  if (look.Pattern) patterned(look.Pattern, style);
  if (look.Pointed) pointed(look.Pointed, style);
  if (look.KeepContent) style.minInlineSize = "fit-content";
  if (look.Snap) out["data-snap"] = look.Snap;
  if (look.Overscroll) style.overscrollBehavior = "contain";
  if (look.Indent !== undefined) style["--indent"] = css("Width", look.Indent);
  positioned(out, style, {
    value: (name) => (look as Record<string, unknown>)[name],
    css: (name) =>
      has(name)
        ? css(name as Property, (look as Record<string, unknown>)[name])
        : undefined,
    set: (name) =>
      has(name) && (look as Record<string, unknown>)[name] !== "None",
    moded: () => true,
  });
  if (look.Visibility !== undefined && look.Visibility !== "Visible")
    out["data-visibility"] = look.Visibility;
  for (const side of ["Width", "Height"] as const) {
    const v = look[`${side}Weight`];
    if (v !== undefined) style[`--${side.toLowerCase()}-weight`] = String(v);
  }
  const made = { ...out, style: style as CSSProperties } as Root;
  cached.set(look, { ...cached.get(look), [kind]: made });
  return made;
}
