/**
 * 型・属性と CSS の対応。
 *
 * @responsibility 属性の接続先として決まる CSS の性質、値から CSS への変換、列挙値と data 属性の区別を、一か所で決める。生成（Node.js）と画面の両方が同じ対応を使い、DOM・React・ファイルを読まない（React からは CSS の名前の型だけを使う）。
 * @trace ARCH-000003
 */

import type { CSSProperties } from "react";
import { type Role, roleOf, type Side } from "../../contracts/attributes.ts";
import {
  aliasOf,
  type Formula,
  isFormula,
  type Operand,
  type RGBA,
  rgb,
} from "../../contracts/color.ts";
import type { MaterialValue } from "../../contracts/materials.ts";
import { must } from "../../contracts/must.ts";
import {
  motionPart,
  phases,
  planePart,
  presencePart,
  rootPart,
} from "../../contracts/root.ts";
import { type Property, typeOf } from "../../contracts/style-properties.ts";
import {
  type Duration,
  type Fill,
  type FillLayer,
  type Layer,
  type Movable,
  movable,
  type Size,
  type TokenType,
} from "../../contracts/token-types.ts";
/** CSS の性質の名前。綴りは型が確かめる。 */
type CssName = Extract<keyof CSSProperties, string>;
/** 属性の接続先。CSS の性質か、部品の CSS が読む変数。 */
export type CssTarget = CssName | `--${string}`;
const has = <T extends object>(table: T, key: PropertyKey): key is keyof T =>
  Object.hasOwn(table, key);
export const variable = (key: string) => `--${key.replaceAll(".", "-")}`;
/** 列挙値・真偽値を、CSS の一つの値で描く属性。ここにない列挙値は data 属性で描く。 */
const words: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  Direction: { Horizontal: "row", Vertical: "column" },
  Align: {
    Start: "flex-start",
    Center: "center",
    End: "flex-end",
    Stretch: "stretch",
    Baseline: "baseline",
  },
  Justify: {
    Start: "flex-start",
    Center: "center",
    End: "flex-end",
    SpaceBetween: "space-between",
  },
  Wrap: { true: "wrap", false: "nowrap" },
  Flow: {
    Block: "flex",
    Inline: "inline-flex",
    Text: "block",
    InlineText: "inline-block",
  },
  Overflow: { Visible: "visible", Clip: "clip" },
  TextAlign: { Start: "start", Center: "center", End: "end" },
  Numeric: { Normal: "normal", Tabular: "tabular-nums" },
  Fit: { Contain: "contain", Cover: "cover" },
};
/** 9つの基準点。CSS の横・縦の順。 */
const points = {
  TopLeft: "left top",
  Top: "center top",
  TopRight: "right top",
  Left: "left center",
  Center: "center center",
  Right: "right center",
  BottomLeft: "left bottom",
  Bottom: "center bottom",
  BottomRight: "right bottom",
};
/** data 属性か部品の処理で描く列挙値。描画は変数を読まず、値の一覧・検査のために同じ意味の CSS の値を残す。 */
const marked = {
  WidthMode: { Auto: "auto", Hug: "hug", Fill: "fill", Fixed: "fixed" },
  HeightMode: { Auto: "auto", Hug: "hug", Fill: "fill", Fixed: "fixed" },
  Scroll: {
    None: "visible",
    Vertical: "hidden auto",
    Horizontal: "auto hidden",
    Both: "auto",
  },
  Scrollbar: { Auto: "auto", Always: "always", Hidden: "hidden" },
  Placement: { Inline: "inline", Below: "below" },
  Corners: { All: "all", Start: "start", End: "end" },
  Columns: { Auto: "auto", Two: "2", Three: "3", Four: "4" },
  Position: {
    Auto: "auto",
    Absolute: "absolute",
    Sticky: "sticky",
    Static: "static",
  },
  Visibility: { Visible: "visible", Hidden: "hidden", Collapsed: "collapse" },
  Anchor: points,
  TransformOrigin: points,
  Easing: {
    Linear: "linear",
    EaseIn: "ease-in",
    EaseOut: "ease-out",
    EaseInOut: "ease-in-out",
  },
} satisfies Partial<Record<Property, (typeof words)[string]>>;
/** 部品の根が共通の描き方で描く、置き方・見せ方・残りの分け方の属性（appearance.ts の root）。状態は持たない。 */
const placing = [
  "Visibility",
  "WidthWeight",
  "HeightWeight",
  "Position",
  "Anchor",
  "X",
  "Y",
  "Left",
  "Right",
  "Top",
  "Bottom",
  "TransformOrigin",
] as const satisfies readonly Property[];
/** 部品の根が共通の描き方で描く、動きの属性。 */
const moves = [
  "Target",
  "Duration",
  "Delay",
  "Easing",
] as const satisfies readonly Property[];
type Placed = (typeof placing | typeof moves)[number];
const moving = (property: Property): boolean =>
  (moves as readonly Property[]).includes(property);
const placed = (property: Property): property is Placed =>
  (placing as readonly Property[]).includes(property) || moving(property);
/** 部品の根で、どの部品でも同じ描き方をする属性か。値は、書ける状態（なければ ['']）。 */
export function common(
  part: string,
  property: Property,
): readonly string[] | undefined {
  if (part === presencePart)
    return (movable as readonly string[]).includes(property)
      ? phases
      : undefined;
  return part === (moving(property) ? motionPart : rootPart) && placed(property)
    ? [""]
    : undefined;
}
/** 部品の根に共通の描き方で描ける属性か。接続が描画先を書かないときだけ、この描き方を使う。 */
export const rootable = (part: string, property: Property): boolean =>
  part === planePart
    ? property === "Opacity"
    : part === rootPart &&
      (property === "ZIndex" ||
        !!transforms[property] ||
        /^(Width|Height)Mode$|^(Min|Max)?(Width|Height)$/.test(property));
/** 根に共通の描き方で、何も描かないのと同じ CSS の値。 */
export const restingCSS = (property: Property): string | undefined =>
  transforms[property]?.[1] ??
  (
    {
      WidthMode: "auto",
      HeightMode: "auto",
      Visibility: "visible",
      WidthWeight: "1",
      HeightWeight: "1",
      Width: "100%",
      Height: "100%",
      MinWidth: "0px",
      MinHeight: "0px",
      MaxWidth: "none",
      MaxHeight: "none",
      Position: "auto",
      Anchor: "left top",
      X: "0px",
      Y: "0px",
      Left: "auto",
      Right: "auto",
      Top: "auto",
      Bottom: "auto",
      ZIndex: "auto",
      TransformOrigin: "center center",
      Opacity: "1",
      Target: "none",
      Duration: "0ms",
      Delay: "0ms",
      Easing: "linear",
    } as Partial<Record<Property, string>>
  )[property];
/** 変形の属性 → 根の CSS の変数と、変形しない値。合成は shapeCSS が一か所で行う。 */
const shapes = {
  TranslateX: ["--translate-x", "0px"],
  TranslateY: ["--translate-y", "0px"],
  Rotate: ["--rotate", "0deg"],
  ScaleX: ["--scale-x", "1"],
  ScaleY: ["--scale-y", "1"],
} as const satisfies Partial<
  Record<Property, readonly [`--${string}`, string]>
>;
export const transforms: Partial<
  Record<Property, readonly [`--${string}`, string]>
> = shapes;
/** 出入りの差を描く変数。動かす属性の名前から決まる。 */
export const presenceVariable = (property: Movable) =>
  `--presence-${property.replace(/(?<!^)[A-Z]/g, "-$&").toLowerCase()}`;
/** 出入りの姿の変数。 */
export const phaseVariable = (phase: string, gap: string) =>
  gap.replace("--presence", `--${phase.toLowerCase()}`);
/** 動かす属性の、途中の値を描く CSS の性質。変形は、状態の値と出入りの差を別々に補い、合成は shapeCSS が行う。 */
const movementCSS = (list: readonly Movable[]) =>
  list
    .flatMap((x) => {
      const [name] = transforms[x] ?? [];
      return name ? [name, presenceVariable(x)] : ["opacity"];
    })
    .join(",") || "none";
/** 組み込みの領域が data 属性で受け取る列挙値 → 属性の名前。親子の向きの組で決まる描き方は、一つの CSS の値にならない。 */
export const markOf: Partial<Record<Property, `data-${string}`>> = {
  Direction: "data-direction",
  Scroll: "data-scroll",
  Scrollbar: "data-scrollbar",
  WidthMode: "data-width",
  HeightMode: "data-height",
  Corners: "data-corners",
  Columns: "data-columns",
  Placement: "data-placement",
};
const spoken: typeof words = { ...words, ...marked };
/** 列挙値・真偽値を CSS の値へ変える。 */
function keywordCSS(property: string, value: string | boolean) {
  const css = spoken[property]?.[String(value)];
  if (css === undefined) throw Error(`列挙値不正 ${property} ${value}`);
  return css;
}
/** 面の質感の名前と値を渡す変数。描く処理（material/）が読む。 */
export const materialVariable = "--material";
/** 描いた反射層の画像。描く処理が、面の要素へ書く。 */
export const materialLayer = "--material-layer";
/** 質感を描く面が持つ、自身の塗りと線の色。描けないときの面が、不透明な色の上へ重ねる。 */
export const materialOwn = {
  fill: "--material-fill",
  line: "--material-line",
} as const;
/** 塗りのいちばん下の層。描けないときだけ、自身の塗りを描く。 */
export const materialGround = "--material-ground";
/** CSS では別の名前を持つ属性。ほかの属性は、先頭を小文字にした名前がそのまま CSS の性質になる。 */
const renamed = {
  // 並びの間は RowGap・ColumnGap が持つ。これは、見える位置へ送ったときに、送る領域の端との間に空ける余白。
  MarginBlock: "scrollMarginBlock",
  Offset: "outlineOffset",
  Radius: "borderRadius",
  Shadow: "boxShadow",
  Blur: "backdropFilter",
  Wrap: "flexWrap",
  Justify: "justifyContent",
  Align: "alignItems",
  Direction: "flexDirection",
  Flow: "display",
  Numeric: "fontVariantNumeric",
  Fit: "objectFit",
} as const satisfies Partial<Record<Property, CssName>>;
const lowered = <T extends string>(name: T) =>
  (must(name[0]).toLowerCase() + name.slice(1)) as Uncapitalize<T>;
/** 属性と用途から決まる CSS の性質。CSS にない名前になる属性は、型の検査で止まる。 */
export function propertyOf({
  property,
  role,
  side,
}: {
  property: Property;
  role?: Role;
  side?: Side;
}): CssTarget | undefined {
  // 根が共通に描く属性と、data 属性で描く列挙値は、CSS の性質を持たない。
  if (placed(property) || has(marked, property)) return;
  if (has(shapes, property)) return shapes[property][0];
  if (property === "ItemWidth") return "--item-width";
  if (property === "WidthBasis") return "--width-basis";
  if (property === "Material") return materialVariable;
  const line = `border${side ?? ""}` as const;
  if (property === "Fill")
    return (
      {
        Text: "color",
        Surface: "background",
        Line: `${line}Color`,
        Ring: "outlineColor",
        Size: undefined,
      } as const
    )[must(role)];
  if (property === "Width")
    return (
      {
        Line: `${line}Width`,
        Ring: "outlineWidth",
        Size: "width",
        Text: undefined,
        Surface: undefined,
      } as const
    )[must(role)];
  if (property === "Style")
    return role === "Ring" ? "outlineStyle" : `${line}Style`;
  if (side)
    return property === "PaddingInline" || property === "PaddingBlock"
      ? `padding${side}`
      : property === "MarginInline" || property === "MarginBlock"
        ? `margin${side}`
        : undefined;
  return has(renamed, property) ? renamed[property] : lowered(property);
}
/** 要素の外に描くものと、浮かせる動作が読む間隔は、変数で渡す。 */
export const distances: Readonly<Record<string, CssTarget>> = {
  "Anchor.Offset": "--anchor-offset",
  "Edge.MarginInline": "--edge-margin",
  // 対話の外側に敷く暗幕。
  "Scrim.Fill": "--scrim-fill",
  // 値がない間に、入力の中へ出す記入例。
  "Hint.Fill": "--hint-fill",
  // 置いた場所の文字色で描く焦点の線に、掛ける割合。
  "FocusRing.Opacity": "--ring-opacity",
};
/** 一辺だけの線。 */
const sides = [
  "InlineStart",
  "InlineEnd",
  "BlockStart",
  "BlockEnd",
] as const satisfies readonly Side[];
/** 一つの面に重ねる論理部位と、一辺だけの線。 */
export const layers = [
  "Background",
  "Border",
  "Text",
  "FocusRing",
  ...sides,
] as const;
export const sideIn = (layer: string): Side | undefined =>
  sides.find((x) => x === layer);
/** 描く要素の種類。塗りの行き先だけが違う。 */
export type Kind = "Region" | "Text" | "Image" | "Shape" | "Mark";
/** 組み込みの要素に直に書いた属性の用途。layer は重ねる論理部位で、要素そのものの値は空。 */
export const roleIn = (
  kind: Kind,
  layer: string,
  property: Property,
): Role | undefined =>
  sideIn(layer)
    ? "Line"
    : layer || property === "Style"
      ? roleOf(layer, property)
      : property === "Fill"
        ? kind === "Text"
          ? "Text"
          : "Surface"
        : property === "Width"
          ? "Size"
          : undefined;
/** 図形では面と線を SVG の塗りと線で、印の入力では面を印の色で描く。画像と図形の影は、四角い枠ではなく、描いた形に沿わせる。 */
const special: Partial<Record<Kind, Partial<Record<string, CssTarget>>>> = {
  Shape: {
    background: "fill",
    color: "fill",
    borderColor: "stroke",
    borderWidth: "strokeWidth",
    boxShadow: "filter",
  },
  Image: { boxShadow: "filter" },
  Mark: { background: "accentColor" },
};
/** 用途から決まる、要素の種類に合わせた CSS の性質。 */
export const drawnBy = (
  kind: Kind,
  x: Parameters<typeof propertyOf>[0],
): CssTarget | undefined => {
  // 質感は、塗りと子を重ねる領域だけが描ける。
  if (x.property === "Material" && kind !== "Region") return;
  const name = propertyOf(x);
  return name ? (special[kind]?.[name] ?? name) : name;
};
/** 形に沿う影の値。広がり・内側・重ねた影は CSS が描けず、影なしになる。 */
export const contourCSS = (target: string, value: string): string =>
  target === "filter" && value !== "none" ? `drop-shadow(${value})` : value;
/** 値を CSS の一つの値へ変えられる属性か。ほかの列挙値は、data 属性（marks）で描く。 */
export const convertible = (property: Property): boolean =>
  !["keyword", "boolean"].includes(typeOf(property)) || !!words[property];
/** 部品の CSS が読む変数の名前か。 */
export const variableName = (name: string): boolean =>
  /^--[a-z][\w-]*$/.test(name);
export function cssColor(c: RGBA) {
  const values = rgb(c);
  // 小数の成分は、8ビットへ丸める古い書き方を避ける。
  if (!values.every(Number.isInteger))
    return (
      "color(srgb " +
      c.components.join(" ") +
      (c.alpha === 1 ? "" : ` / ${c.alpha}`) +
      ")"
    );
  return c.alpha === 1
    ? "#" +
        values
          .map((x) => x.toString(16).padStart(2, "0"))
          .join("")
          .toUpperCase()
    : `rgba(${values},${c.alpha})`;
}
const shadowCSS = (layers: Layer[]) =>
  layers
    .map(
      (l) =>
        (l.inset ? "inset " : "") +
        // 広がりのない影は長さを三つで書き、形に沿う影（drop-shadow）にもそのまま使う。
        [l.offsetX, l.offsetY, l.blur, ...(l.spread.value ? [l.spread] : [])]
          .map((x) => `${x.value}px`)
          .join(" ") +
        " " +
        cssColor(l.color),
    )
    .join(",") || "none";
const operandCSS = (o: Operand) =>
  "ref" in o ? `var(${variable(o.ref)})` : cssColor(o.color);
/** 色の式。参照は変数で書き、式の中だけの色は値で書く。 */
export const formulaCSS = ({ mix: [a, n, b] }: Formula): string =>
  "color-mix(in srgb," +
  operandCSS(a) +
  " " +
  n +
  "%," +
  (b ? operandCSS(b) : "transparent") +
  ")";
/** 解く前の色の CSS。参照は変数、式は CSS の式で書く。 */
function colorCSS(value: unknown): string {
  const id = aliasOf(value);
  return id
    ? `var(${variable(id)})`
    : isFormula(value)
      ? formulaCSS(value)
      : cssColor(value as RGBA);
}
/** 層を重ねて描ける性質。ほかの性質と部品の CSS が読む変数は、一色だけを描ける。 */
export const layerable = (cssProperty: string): boolean =>
  cssProperty === "background";
/** 層を持つ塗りに添える変数の末尾と、CSS の性質（background-〜）。単色だけの塗りには作らない。 */
export const planes = ["image", "size", "position", "repeat"] as const;
type Planes = Partial<Record<(typeof planes)[number], string>>;
type Extent = { value: number; unit: string };
const extentCSS = ({ value, unit }: Extent) => value + unit;
const pointCSS = ({ x, y }: { x: Extent; y: Extent }) =>
  `${extentCSS(x)} ${extentCSS(y)}`;
const repeatCSS = {
  both: "repeat",
  horizontal: "repeat-x",
  vertical: "repeat-y",
  none: "no-repeat",
} as const;
function layerCSS(layer: FillLayer<unknown>): Required<Planes> {
  if (layer.kind === "solid") {
    const c = colorCSS(layer.color);
    return {
      image: `linear-gradient(${c},${c})`,
      size: "cover",
      position: "0% 0%",
      repeat: "repeat",
    };
  }
  const { size, position, repeat } = layer,
    stops = layer.stops
      .map(
        (s) =>
          colorCSS(s.color) + (s.position ? ` ${extentCSS(s.position)}` : ""),
      )
      .join(",");
  // 補間は、色の書き方によらず sRGB に固定する。
  const reach =
    layer.kind === "linear" || layer.radius === "auto"
      ? ""
      : ` ${"x" in layer.radius ? pointCSS(layer.radius) : extentCSS(layer.radius)}`;
  return {
    image:
      layer.kind === "linear"
        ? `linear-gradient(${layer.angle}deg in srgb,${stops})`
        : `radial-gradient(${layer.shape}${reach} at ${pointCSS(layer.center)} in srgb,${stops})`,
    size: size ? pointCSS({ x: size.width, y: size.height }) : "cover",
    position: position ? pointCSS(position) : "0% 0%",
    repeat: repeatCSS[repeat ?? "both"],
  };
}
/** 塗りの最下層の色。塗りなしと、層だけの塗りは透明。 */
function groundCSS(value: unknown): string {
  const id = aliasOf(value);
  if (id) return `var(${variable(id)})`;
  const [first] = value as Fill<unknown>;
  return first?.kind === "solid" ? colorCSS(first.color) : "transparent";
}
/** 最下層の色の上に重ねる層。値は下から上の順で持ち、CSS は手前から書くため、画像・大きさ・位置・繰り返しを組のまま逆に並べる。
 *  層がないときと、参照先が層を持たないとき（layered）は、画像なしにする。 */
export function planesCSS(
  value: unknown,
  layered: (id: string) => boolean,
): Planes {
  const id = aliasOf(value);
  if (id)
    return layered(id)
      ? Object.fromEntries(planes.map((p) => [p, `var(${variable(id)}-${p})`]))
      : { image: "none" };
  const fill = value as Fill<unknown>,
    above = fill
      .slice(fill[0]?.kind === "solid" ? 1 : 0)
      .map(layerCSS)
      .reverse();
  return above.length
    ? Object.fromEntries(
        planes.map((p) => [p, above.map((l) => l[p]).join(",")]),
      )
    : { image: "none" };
}
const sizeCSS = (property: string, { value, unit }: Size) =>
  unit === "none"
    ? property.startsWith("Max")
      ? "none"
      : /^(Left|Right|Top|Bottom)$/.test(property)
        ? "auto"
        : "0px"
    : value + unit;
/** ぼかしは量ではなく、量から作った効果を描く。0 は効果なし。 */
export const blurCSS = (size: Size) =>
  size.value === 0 ? "none" : `blur(${sizeCSS("Blur", size)})`;
/** 質感の名前と、値の名前・数の並び。 */
const materialCSS = ({ kind, parameters = {} }: MaterialValue) =>
  [
    kind,
    ...Object.entries(parameters).map(([name, value]) => `${name} ${value}`),
  ].join(" ");
/** 質感の反射層を塗りのいちばん上へ、描けないときの自身の塗りをいちばん下へ置く指定。反射層は線の下まで広げ、塗りの層は元の位置に保つ。
 *  from は塗りの層の変数で、一色だけの場所では省く。depth は、塗りが持つ層の数の最大。 */
export const faceCSS = (from?: string, depth = 0): string => {
  const layer = (name: string, own: string, none: string) =>
    `background-${name}:${own}${from ? `,var(${from}-${name},${none})` : ""},${name === "image" ? `var(${materialGround},none)` : none}`;
  return [
    layer("image", `var(${materialLayer},none)`, "none"),
    layer("size", "100% 100%", "auto"),
    layer("position", "0% 0%", "0% 0%"),
    layer("repeat", "no-repeat", "repeat"),
    `background-origin:border-box${from ? ",padding-box".repeat(Math.max(1, depth)) : ""}`,
  ].join(";");
};
/** 型ごとの、値から CSS への変換。 */
const written: Readonly<
  Record<TokenType, (value: never, property: string) => string>
> = {
  color: colorCSS,
  fill: groundCSS,
  dimension: (v: Size, property) => sizeCSS(property, v),
  number: (v: number, property) =>
    property === "Rotate" ? `${v}deg` : String(v),
  order: String,
  duration: (v: Duration) => `${v.value}${v.unit}`,
  movement: movementCSS,
  fontWeight: String,
  strokeStyle: String,
  fontFamily: (v: readonly string[]) =>
    v
      .map((x) =>
        ["system-ui", "serif", "sans-serif", "monospace"].includes(x)
          ? x
          : JSON.stringify(x),
      )
      .join(","),
  shadow: shadowCSS,
  material: materialCSS,
  keyword: (v: string, property) => keywordCSS(property, v),
  boolean: (v: boolean, property) => keywordCSS(property, v),
};
/** 値の CSS。property は、値の意味が属性で変わるもの（列挙値、制約なし）を決める。 */
export const valueCSS = (
  type: TokenType,
  value: unknown,
  property: string,
): string => written[type](value as never, property);
