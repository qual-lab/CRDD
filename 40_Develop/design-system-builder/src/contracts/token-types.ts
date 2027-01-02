/**
 * Token の型。
 *
 * @responsibility 型ごとの値の形・検査・表示名・公開型名・塗りなしなどの空の値・書き方・内側に持つ型付きの値を、一か所で決める。属性ごとの使い方の差は style-properties.ts が、CSS への変換は renderers/web/bindings.ts が持つ。
 * @trace ARCH-000003
 */
import {
  aliasOf,
  authored as authoredColor,
  none as clear,
  evaluate,
  type Formula,
  formula,
  isFormula,
  type Operand,
  type RGBA,
  rgb,
} from "./color.ts";
import { type MaterialValue, wrongMaterial } from "./materials.ts";
import { isRecord } from "./must.ts";
/** 寸法の単位と、値だけでは分からない意味。 */
export const units = {
  px: "固定の寸法",
  "%": "置いた親の寸法に対する割合",
  lh: "置いた場所の一行の高さの倍数",
  em: "置いた場所の文字の大きさの倍数",
  ch: "置いた場所の数字の 0 の幅の倍数",
  dvh: "表示領域の高さの 100 分の 1",
  none: "上限（Max〜）では制限なし、辺からの距離（Left〜Bottom）では未指定。ほかの寸法では 0 と同じ",
} as const;
export type Unit = keyof typeof units;
/** 置いた場所で大きさが決まる単位。 */
export const relativeUnits = [
  "%",
  "lh",
  "em",
  "ch",
  "dvh",
] as const satisfies Unit[];
export type Size = { value: number; unit: Unit };
/** 時間。ms だけ。 */
export type Duration = { value: number; unit: "ms" };
/** 状態の間と表示の出入りで、途中の値を描ける属性。どれも部品の根に一つだけある。ほかの属性はすぐに切り替わる。 */
export const movable = [
  "Opacity",
  "TranslateX",
  "TranslateY",
  "Rotate",
  "ScaleX",
  "ScaleY",
] as const;
export type Movable = (typeof movable)[number];
/** 影の寸法。px だけ。 */
export type Dimension = { unit: "px"; value: number };
export type Layer = {
  color: RGBA;
  offsetX: Dimension;
  offsetY: Dimension;
  blur: Dimension;
  spread: Dimension;
  inset: boolean;
};
/** 塗りの中の長さ。% は塗る面か、層の大きさに対する割合。 */
type Extent = { value: number; unit: "px" | "%" };
type Point = { x: Extent; y: Extent };
/** 層を敷く大きさ・位置・繰り返し。省略すると、塗る面いっぱいの一枚を左上から敷き詰める。グラデーションの中心（center）とは別。 */
type Tile = {
  size?: { width: Extent; height: Extent };
  position?: Point;
  repeat?: (typeof repeats)[number];
};
const repeats = ["both", "horizontal", "vertical", "none"] as const;
/** 色の点。位置を省くと、前後の点の間に等しく並ぶ。 */
export type Stop<C = RGBA> = { position?: Extent; color: C };
export type Solid<C = RGBA> = { kind: "solid"; color: C };
type Linear<C = RGBA> = {
  kind: "linear";
  /** 向き。0 は上、90 は右、180 は下（度）。 */
  angle: number;
  stops: readonly Stop<C>[];
} & Tile;
type Radial<C = RGBA> = {
  kind: "radial";
  shape: "circle" | "ellipse";
  center: Point;
  /** 円は一つの長さ、楕円は横と縦。auto は、面のいちばん遠い角まで広げる。 */
  radius: "auto" | Extent | Point;
  stops: readonly Stop<C>[];
} & Tile;
export type FillLayer<C = RGBA> = Solid<C> | Linear<C> | Radial<C>;
/** 色の適用。下から上へ重ねる層の並び。空は塗りなし。 */
export type Fill<C = RGBA> = readonly FillLayer<C>[];
/** 寸法の形か。余分な項目は受けない。 */
export const isSize = (v: unknown, allowed?: readonly string[]): v is Size =>
  isRecord(v) &&
  Object.keys(v).length === 2 &&
  typeof v.unit === "string" &&
  Object.hasOwn(units, v.unit) &&
  (!allowed || allowed.includes(v.unit)) &&
  Number.isFinite(v.value);
/** 型 → 解決した値。 */
export type Values = {
  color: RGBA;
  dimension: Size;
  number: number;
  /** 重なり順。auto は、置いた場所の順に任せる。 */
  order: number | "auto";
  duration: Duration;
  /** 動かす属性の並び。空は動かさない。 */
  movement: readonly Movable[];
  fontFamily: string[];
  fontWeight: number;
  strokeStyle: "solid" | "dashed";
  shadow: readonly Layer[];
  fill: Fill;
  /** 面の質感。名前と値は、UI の登録（materials）が決める。 */
  material: MaterialValue;
  boolean: boolean;
  keyword: string;
};
export type TokenType = keyof Values;
/** 内側の型付きの値を読み替える。at は、型・層などの場所の説明。 */
type Visit = (type: TokenType, value: unknown, at: string) => unknown;
type Spec<V> = {
  /** 公開する型の名前。 */
  token: string;
  /** 画面と診断での呼び名。 */
  label: string;
  /** 値として正しくないときの理由。正しければ undefined。 */
  wrong: (v: unknown) => string | undefined;
  /** 明示的な解除（None）の値。型として空の値を持つものだけ。 */
  none?: V;
  /** 共通の役割（Semantic.Base）が持てる型。 */
  shared?: true;
  /** 定義に書いた直接値（Value. の後）。 */
  literal?: (raw: string) => V | undefined;
  /** 定義に書いた式。 */
  source?: (raw: string) => unknown;
  /** テーマ・共通の役割の JSON に書いた値。 */
  authored?: (value: unknown, where: string) => unknown;
  /** 内側に持つ型付きの値を、同じ順にたどって読み替える。参照の列挙・書き換え・解決が、すべてここを通る。 */
  inner?: (value: unknown, visit: Visit) => unknown;
  /** 内側がすべて値になった後の仕上げ（式の計算）。 */
  settle?: (value: unknown) => unknown;
};
function wrongColor(v: unknown): string | undefined {
  try {
    rgb(v as RGBA);
    return;
  } catch (e) {
    return (e as Error).message;
  }
}
const extents = ["px", "%"] as const;
const isPoint = (v: unknown, [a, b]: readonly [string, string]) =>
  isRecord(v) &&
  Object.keys(v).length === 2 &&
  isSize(v[a], extents) &&
  isSize(v[b], extents);
const positive = (...list: unknown[]) =>
  list.every((v) => (v as Extent).value > 0);
/** 層の項目。ほかの項目は受けない。 */
const layerKeys: Readonly<Record<FillLayer["kind"], readonly string[]>> = {
  solid: ["kind", "color"],
  linear: ["kind", "angle", "stops", "size", "position", "repeat"],
  radial: [
    "kind",
    "shape",
    "center",
    "radius",
    "stops",
    "size",
    "position",
    "repeat",
  ],
};
/** 層の形の誤り。色は、参照を解く前でも後でも確かめない（色の型が確かめる）。 */
function wrongLayer(layer: unknown): string | undefined {
  if (!isRecord(layer)) return "層の形ではない";
  const kind = layer.kind as FillLayer["kind"];
  if (!Object.hasOwn(layerKeys, String(kind)))
    return `層の種類は ${Object.keys(layerKeys).join("・")}`;
  const extra = Object.keys(layer).find((k) => !layerKeys[kind].includes(k));
  if (extra) return `${kind} の層にない項目 ${extra}`;
  if (kind === "solid") return "color" in layer ? undefined : "色がない";
  const { stops, size, position, repeat } = layer;
  if (kind === "linear" && !Number.isFinite(layer.angle))
    return "angle は有限の角度";
  if (kind === "radial") {
    const { shape, radius } = layer;
    if (shape !== "circle" && shape !== "ellipse")
      return "shape は circle か ellipse";
    if (!isPoint(layer.center, ["x", "y"])) return "center は x・y の位置";
    const fits =
      radius === "auto" ||
      (shape === "circle"
        ? isSize(radius, ["px"]) && positive(radius)
        : isPoint(radius, ["x", "y"]) &&
          positive(...Object.values(radius as Point)));
    if (!fits) return "radius は auto か、円では正の px、楕円では正の x・y";
  }
  if (
    size !== undefined &&
    !(
      isPoint(size, ["width", "height"]) &&
      positive(...Object.values(size as Point))
    )
  )
    return "size は正の width・height";
  if (position !== undefined && !isPoint(position, ["x", "y"]))
    return "position は x・y の位置";
  if (repeat !== undefined && !(repeats as readonly unknown[]).includes(repeat))
    return `repeat は ${repeats.join("・")}`;
  if (!Array.isArray(stops) || stops.length < 2) return "色の点は2つ以上";
  const last: Partial<Record<string, number>> = {};
  for (const [i, stop] of (stops as Stop[]).entries()) {
    const at = `${i + 1} 点目：`;
    if (!isRecord(stop) || !("color" in stop)) return `${at}色がない`;
    if (Object.keys(stop).some((k) => k !== "color" && k !== "position"))
      return `${at}対応外の項目`;
    if (stop.position === undefined) continue;
    if (!isSize(stop.position, extents)) return `${at}位置は px か %`;
    const { value, unit } = stop.position;
    // 単位が違う位置の前後は、面の大きさで決まる。同じ単位どうしだけを比べる。
    if (value < (last[unit] ?? Number.NEGATIVE_INFINITY))
      return `${at}位置が前の点より手前にある`;
    last[unit] = value;
  }
  return;
}
/** 層ごとの色を読み替える。 */
const eachColor = (
  fill: unknown,
  to: (color: unknown, at: string) => unknown,
): unknown =>
  Array.isArray(fill)
    ? fill.map((layer: unknown, i) => {
        if (!isRecord(layer)) return layer;
        const at = `${i + 1} 層目`;
        return {
          ...layer,
          ...("color" in layer ? { color: to(layer.color, at) } : {}),
          ...(Array.isArray(layer.stops)
            ? {
                stops: layer.stops.map((stop: unknown, j) =>
                  isRecord(stop)
                    ? {
                        ...stop,
                        color: to(stop.color, `${at}の ${j + 1} 点目`),
                      }
                    : stop,
                ),
              }
            : {}),
        };
      })
    : fill;
const solidSource = /^Solid\((.+)\)$/;
const amount = (raw: string) =>
  /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : undefined;
export const tokenTypes: { readonly [K in TokenType]: Spec<Values[K]> } = {
  color: {
    token: "ColorToken",
    label: "色",
    shared: true,
    none: clear,
    wrong: wrongColor,
    source: formula,
    authored: authoredColor,
    // 式の材料。参照は {ID} の形で渡し、値になった材料は色として戻す。
    inner: (v, visit) => {
      if (!isFormula(v)) return v;
      const at = (x: Operand, where: string): Operand => {
        const to = visit(
            "color",
            "ref" in x ? `{${x.ref}}` : x.color,
            `式の${where}`,
          ),
          ref = aliasOf(to);
        return ref ? { ref } : { color: to as RGBA };
      };
      const [a, n, b] = v.mix;
      return {
        ...v,
        mix: [at(a, "左"), n, b && at(b, "右")],
        ...(v.against
          ? {
              against: {
                ...v.against,
                on: v.against.on.map((x) => at(x, "面")),
              },
            }
          : {}),
      };
    },
    settle: (v) =>
      isFormula(v)
        ? evaluate(v, (id) => {
            throw Error(`解けていない参照 ${id}`);
          })
        : v,
  },
  dimension: {
    token: "DimensionToken",
    label: "寸法",
    shared: true,
    wrong: (v) =>
      isSize(v)
        ? undefined
        : `{value, unit} の形で、unit は ${Object.keys(units).join("・")}`,
    literal: (raw) =>
      /^(0|-?\d+(\.\d+)?px)$/.test(raw)
        ? { value: Number.parseFloat(raw), unit: "px" }
        : undefined,
  },
  number: {
    token: "NumberToken",
    label: "数",
    shared: true,
    wrong: (v) => (Number.isFinite(v) ? undefined : "有限の数ではない"),
    literal: amount,
  },
  order: {
    token: "OrderToken",
    label: "重なり順",
    none: "auto",
    wrong: (v) =>
      v === "auto" || Number.isInteger(v) ? undefined : "整数か auto ではない",
    literal: (raw) =>
      raw === "Auto" ? "auto" : /^-?\d+$/.test(raw) ? Number(raw) : undefined,
  },
  duration: {
    token: "DurationToken",
    label: "時間",
    shared: true,
    wrong: (v) =>
      isRecord(v) &&
      Object.keys(v).length === 2 &&
      v.unit === "ms" &&
      Number.isFinite(v.value) &&
      (v.value as number) >= 0
        ? undefined
        : "{value, unit:ms} の形の、0 以上の時間ではない",
    literal: (raw) =>
      /^(0|\d+ms)$/.test(raw)
        ? { value: Number.parseInt(raw, 10), unit: "ms" }
        : undefined,
  },
  movement: {
    token: "MovementToken",
    label: "動かす属性",
    none: [],
    wrong: (v) =>
      Array.isArray(v) &&
      v.every((x) => (movable as readonly unknown[]).includes(x)) &&
      new Set(v).size === v.length
        ? undefined
        : `${movable.join("・")} の重複しない並びではない`,
    literal: (raw) => {
      const list = raw.split("+") as Movable[];
      return new Set(list).size === list.length &&
        list.every((x) => movable.includes(x))
        ? list
        : undefined;
    },
  },
  fontFamily: {
    token: "FontFamilyToken",
    label: "書体",
    shared: true,
    wrong: (v) =>
      Array.isArray(v) &&
      v.length &&
      v.every((f) => typeof f === "string" && /^[\w \u3000-\u9fff-]+$/.test(f))
        ? undefined
        : "書体名の並びではない",
  },
  fontWeight: {
    token: "FontWeightToken",
    label: "太さ",
    shared: true,
    wrong: (v) =>
      typeof v === "number" && v >= 1 && v <= 1000
        ? undefined
        : "fontWeight 範囲外（1〜1000）",
    literal: amount,
  },
  strokeStyle: {
    token: "StrokeStyleToken",
    label: "線種",
    wrong: (v) =>
      v === "solid" || v === "dashed" ? undefined : "solid か dashed ではない",
    literal: (raw) =>
      raw === "Solid" || raw === "Dashed"
        ? (raw.toLowerCase() as "solid" | "dashed")
        : undefined,
  },
  shadow: {
    token: "ShadowToken",
    label: "影",
    shared: true,
    none: [],
    wrong: (v) => {
      if (!Array.isArray(v)) return "影の層の並びではない";
      for (const [i, l] of (v as Layer[]).entries()) {
        const color = wrongColor(l?.color);
        if (color) return `${i + 1} 層目の色：${color}`;
        if (
          typeof l.inset !== "boolean" ||
          ![l.blur, l.offsetX, l.offsetY, l.spread].every((d) =>
            isSize(d, ["px"]),
          ) ||
          l.blur.value < 0
        )
          return `${i + 1} 層目の形`;
      }
      return;
    },
    // 影の色は値で持つ。参照は受けない。
    inner: (v, visit) =>
      Array.isArray(v)
        ? v.map((l: Layer, i) => ({
            ...l,
            color: visit("color", l.color, `${i + 1} 層目の色`),
          }))
        : v,
  },
  fill: {
    token: "FillToken",
    label: "塗り",
    shared: true,
    none: [],
    wrong: (v) => {
      if (!Array.isArray(v)) return "塗りの層の並びではない";
      let why: string | undefined;
      for (const [i, layer] of v.entries()) {
        const form = wrongLayer(layer);
        if (form) return `${i + 1} 層目：${form}`;
      }
      eachColor(v, (color, at) => {
        const no = wrongColor(color);
        if (no) why ??= `${at}：${no}`;
        return color;
      });
      return why;
    },
    // 所有者は、共通の色か式を単色で塗る。グラデーションと複数の層は、共通の役割かテーマの塗りが持つ。
    source: (raw) => {
      const color = solidSource.exec(raw)?.[1];
      if (!color) return;
      const inner = readSource("color", color);
      return inner === undefined
        ? undefined
        : [{ kind: "solid", color: inner }];
    },
    authored: (v, where) =>
      eachColor(v, (color, at) => authoredColor(color, `${where} の${at}`)),
    inner: (v, visit) => eachColor(v, (color, at) => visit("color", color, at)),
  },
  material: {
    token: "MaterialToken",
    label: "質感",
    shared: true,
    none: { kind: "none" },
    wrong: wrongMaterial,
  },
  boolean: {
    token: "BooleanToken",
    label: "真偽値",
    wrong: (v) => (typeof v === "boolean" ? undefined : "真偽値ではない"),
    literal: (raw) =>
      raw === "true" ? true : raw === "false" ? false : undefined,
  },
  keyword: {
    token: "Keyword",
    label: "列挙値",
    wrong: (v) => (typeof v === "string" && v ? undefined : "文字ではない"),
  },
};
export type Value = Values[TokenType];
/** 解く前の値。参照（{ID}）・色の式と、内側に参照を持つ値を含む。 */
export type Open = Value | Formula | Fill<string | RGBA | Formula>;
export type Token = { $type: TokenType; $value: Value };
export type Dict = Record<string, Token>;
/** 解く前の Token。 */
export type Declared = { $type: TokenType; $value: Open };
const isTokenType = (type: string): type is TokenType =>
  Object.hasOwn(tokenTypes, type);
/** 部品の定義で、共通の色（Base.〜.Color）か色の式を一色で塗る指定。 */
export const solid = (color: string) => `Solid(${color})`;
/** 一色で決まる値の色。色はそのまま、塗りは塗りなしと単色一層だけが一色で決まる。決まらなければ undefined。解く前の値では、参照か式を返す。 */
export function flatColor(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  if (!value.length) return clear;
  const [layer] = value as FillLayer<unknown>[];
  return value.length === 1 && layer?.kind === "solid"
    ? layer.color
    : undefined;
}
/** 値がそのまま従う参照先。値全体の参照か、一色の塗りの色の参照で、なければ空。層を持つ塗りは、どれか一つの色には従わない。 */
export const followed = (value: unknown): string =>
  aliasOf(value) ?? aliasOf(flatColor(value)) ?? "";
/** 値として正しくない理由。正しければ undefined。 */
export const wrong = (type: TokenType, value: unknown): string | undefined =>
  isTokenType(type) ? tokenTypes[type].wrong(value) : "対応外の型";
/** 値の中の参照の一件。type は求める型、at は値の中の場所（値そのものなら空）。 */
export type Reference = { id: string; type: TokenType; at: string };
/** 値と内側の値を同じ順にたどり、参照を読み替える。done は、内側を読み替えた後の値の仕上げ。 */
export function convert(
  type: TokenType,
  value: unknown,
  reference: (r: Reference) => unknown,
  done: (type: TokenType, value: unknown) => unknown = (_, v) => v,
  at = "",
): unknown {
  const id = aliasOf(value);
  if (id) return reference({ id, type, at });
  const inner = tokenTypes[type] as Spec<unknown>;
  return done(
    type,
    inner.inner
      ? inner.inner(value, (t, v, where) =>
          convert(t, v, reference, done, at ? `${at} の${where}` : where),
        )
      : value,
  );
}
/** 値の中の参照。同じ ID は一度だけ数える。 */
export function references(type: TokenType, value: unknown): Reference[] {
  const found = new Map<string, Reference>();
  convert(type, value, (r) => {
    if (!found.has(r.id)) found.set(r.id, r);
    return `{${r.id}}`;
  });
  return [...found.values()];
}
/** 参照先の ID だけを読み替える。 */
export const redirect = (
  type: TokenType,
  value: unknown,
  to: (id: string) => string,
): unknown => convert(type, value, (r) => `{${to(r.id)}}`);
/** 参照と式を解いた値。 */
export const solve = (
  type: TokenType,
  value: unknown,
  get: (r: Reference) => unknown,
): unknown =>
  convert(type, value, get, (t, v) => {
    const { settle } = tokenTypes[t] as Spec<unknown>;
    return settle ? settle(v) : v;
  });
/** 定義に書いた参照と式（Base.〜・色の式）。直接値（Value.〜）と、この型にない書き方は undefined。 */
export const readSource = (type: TokenType, source: string): unknown =>
  source.startsWith("Base.")
    ? `{Semantic.${source}}`
    : (tokenTypes[type] as Spec<unknown>).source?.(source);
/** テーマ・ブランド・共通の役割の JSON に書いた値。 */
export const readAuthored = (
  type: TokenType,
  value: unknown,
  where: string,
): unknown => {
  const { authored } = tokenTypes[type] as Spec<unknown>;
  return authored ? authored(value, where) : value;
};
