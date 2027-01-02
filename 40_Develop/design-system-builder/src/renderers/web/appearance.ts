/**
 * 公開入力（appearance）の Web への適用。
 *
 * @responsibility 指定を部品の根の局所変数と data 属性へ変える。検証と値の選択は契約側、描画先の対応は生成した表が持つ。
 * @trace ARCH-000003
 */

import {
  type ColorToken,
  published,
  type Solid,
  shared,
  steps,
} from "@product/appearance";
import {
  drawing,
  layered,
  measures,
  moving,
  stacks,
  standing,
} from "@product/drawing";
import { type CSSProperties, use } from "react";
import type {
  Appearance,
  Owner,
  VariantOf,
} from "../../contracts/appearance.ts";
import { environmentKey } from "../../contracts/environment.ts";
import {
  type Evaluated,
  evaluator,
  plant,
  type Table,
  type Values,
} from "../../contracts/evaluate.ts";
import { must } from "../../contracts/must.ts";
import {
  motionPart,
  phases,
  presencePart,
  rootPart,
} from "../../contracts/root.ts";
import {
  type Property,
  given as resolved,
  typeOf,
} from "../../contracts/style-properties.ts";
import { type Fill, movable, type Size } from "../../contracts/token-types.ts";
import {
  blurCSS,
  variable as nameOf,
  phaseVariable,
  planesCSS,
  presenceVariable,
  transforms,
  valueCSS,
} from "./bindings.ts";
import { EnvironmentContext } from "./environment.tsx";

export type {
  Appearance,
  Keyword,
  Styled,
  VariantOf,
} from "../../contracts/appearance.ts";

/**
 * 公開入力（appearance）を、部品の根の局所変数と data 属性へ変える。
 * 指定の検証・追従・受け渡しは contracts/evaluate.ts、描画先の対応は組み立てた @product/drawing が持ち、ここでは値も規則も持たない。
 *
 * - 指定した属性だけを置き換える。省略・undefined はその条件（テーマ・幅・入力方式）で有効な自身の Token へ戻る。0 と false は有効な値。
 * - 置き換えるのはその部品の根の局所変数だけで、兄弟・入れ子の同じ部品・継承元の値は変わらない。
 * - 構成部位（見出しの Frame など）の属性は、部位の名前の下に利用先の属性をそのまま続けて指定する。自身の Token を持つ場所だけを子の appearance へ渡し、明示した値を必ず優先する。
 * - 軸の値（PaddingInline・Gap など）を指定すると、同じ場所で辺・行・列の値が決められていなければ、それらも追従する。辺・行・列を直接指定した値は軸の値に優先する。
 * - 状態を指定すると、同じ部位・属性の中でその状態を参照する状態（定義の @状態）も追従する。参照しない状態と、他の部品は変わらない。
 */
const published_ = published as Table;
const { evaluate, carrier } = evaluator({
  published: published_,
  shared,
  steps,
});

/** 塗り（Fill）へ、共通の色を一色で渡す指定。 */
export const solid = (color: ColorToken): Solid => ({ kind: "solid", color });

/** 属性の描き方。-- で始まれば局所変数、data- で始まれば data 属性、ほかの名前は部品の根へ描く CSS の性質。なければ、部品の根の大きさ・置き方・変形。 */
const drawn = (owner: string, variant: string, path: string) =>
  (
    drawing as Readonly<
      Record<string, Readonly<Record<string, Readonly<Record<string, string>>>>>
    >
  )[owner]?.[variant]?.[path];
const variable = (key: string, filter = false) =>
  `var(${nameOf(carrier(key))}${filter ? "-filter" : ""})`;
/** 検証済みの値の CSS。ぼかしは量ではなく効果を描き、部品の Token は量から作った効果の変数を持つ。 */
export function css(
  property: Property,
  value: unknown,
  effect = false,
): string {
  const to = resolved(property, value, steps);
  if ("id" in to) return variable(to.id, effect);
  return effect
    ? blurCSS(to.value as Size)
    : valueCSS(typeOf(property), to.value, property);
}
declare const derivation: unique symbol;
/** ほかの部品の根へ重ねる、印と結び付き。dress だけが作り、利用側は作れない。 */
export type Derived = {
  readonly [derivation]: true;
  readonly className: string;
  /** 重ねる側が付ける、根の要素の ID。 */
  readonly id: string | undefined;
  /** この領域の、送りの棒の見た目。 */
  readonly bars?: CSSProperties | undefined;
};
/** 別の部品の根へ、自身の印・要素の ID・送りの棒の見た目だけを足す（土台の appearance は変えない）。部品の中だけで使う。 */
export const dress = (className: string, id?: string, bars?: CSSProperties) =>
  ({ className, id, bars }) as unknown as Derived;
/** 部品の根へ付ける属性（局所変数・寸法）。 */
export type Root = {
  style?: CSSProperties | undefined;
  [mark: `data-${string}`]: string | true | undefined;
  "data-width"?: string;
  "data-height"?: string;
  "data-visibility"?: string;
  "data-sized"?: true;
  "data-transform"?: true;
  "data-motion"?: true;
  /** 標準が一色の塗りのうち、この指定が層を決めた局所変数の名前（空白区切り）。層を描く規則の条件にする。
   *  style の中身を条件にすると、どの要素の style が変わっても、ブラウザーが中の全要素を計算し直すため、別の属性で示す。 */
  "data-layers"?: string | undefined;
  /** 置いた側が指定した分。部品の構成が根へ直に書いた値より優先する。 */
  chosen?: Omit<Root, "chosen"> | undefined;
};
type Applied = {
  /** 部品の根へ付ける局所変数。指定がなければ undefined。寸法を持つ根には root を使う。 */
  style: CSSProperties | undefined;
  /** 局所変数と、その目印だけの属性。根ではないが局所変数を持つ要素に使う。 */
  own: Root | undefined;
  /** 部品の根へ付ける属性。局所変数に加え、寸法（大きさの方式・固定寸法・上限・下限）・置き方・変形を渡す。extra は部品が計算する配置だけに使う。 */
  root: (extra?: CSSProperties) => Root;
  /** 部位の data 属性（標準値を含む）。 */
  data: (part: string) => Record<`data-${string}`, string>;
  /** 列挙値・真偽値の有効な値（標準値・テーマの差を含む）。構成部位の中の属性は、部位からの経路を part に書く（例：Region.Content.Container）。 */
  value: (part: string, property: string) => string | boolean | undefined;
  /** 属性の値。明示した値、なければ自身の Token の ID。別の構成部位へ条件付きで渡すときに使う。 */
  pick: (part: string, property: string) => unknown;
  /** 算出値と処理が読む自身の属性。寸法は px、数はそのまま。 */
  styles: (paths: readonly string[]) => never;
  /** 置いた側が、この属性を指定したか。 */
  given: (path: string) => boolean;
  /** 構成部位の appearance。自身の Token を持つ属性は ID で渡し、明示した値を優先する。along は、自身の根がその部位である部品（別の部品を包むだけの部品）が、自身の根で描く属性も一緒に渡す指定。assigned は、配置がその場で決めた値。 */
  part: (name: string, along?: "along", assigned?: object) => never;
  /** 名前のない根に置いた部品の appearance。 */
  whole: (assigned?: object) => never;
};
export function appear<O extends Owner>(
  owner: O,
  variant: VariantOf<O>,
  given: Appearance<O> | undefined,
): Applied {
  return apply(
    owner,
    variant,
    given as Values | undefined,
    environmentKey(use(EnvironmentContext)),
  );
}
/** 置き方の属性の読み方。 */
type Spot = {
  value: (name: string) => unknown;
  css: (name: string) => string | undefined;
  /** 指定があるか。 */
  set: (name: string) => boolean;
  /** 大きさの方式を持つ軸か。 */
  moded: (side: "Width" | "Height") => boolean;
};
/** 置き方を決める属性。 */
const spots = ["Anchor", "Left", "Right", "Top", "Bottom", "X", "Y"];
/** 置き方。並びから外す指定があるときだけ、軸ごとに辺か基準点で置く。 */
export function positioned(
  out: Record<string, unknown>,
  style: Record<string, string>,
  { value, css: read, set, moded }: Spot,
): void {
  const how = value("Position"),
    put = (name: string, none = "0px") => read(name) ?? none;
  if (how === "Sticky") {
    style.position = "sticky";
    for (const side of ["Left", "Right", "Top", "Bottom"])
      if (set(side)) style[side.toLowerCase()] = put(side);
    return;
  }
  if (how === "Static") style.position = "static";
  if (how !== "Absolute") return;
  const at = String(value("Anchor") ?? "TopLeft");
  style.position = "absolute";
  style.boxSizing = "border-box";
  for (const [start, end, offset, size, mode, shift] of [
    ["Left", "Right", "X", "inlineSize", "data-width", "--anchor-x"],
    ["Top", "Bottom", "Y", "blockSize", "data-height", "--anchor-y"],
  ] as const) {
    const from = start.toLowerCase(),
      to = end.toLowerCase(),
      inset = (a: string, b: string) => {
        style[from] = a;
        style[to] = b;
      };
    // 並びの中の Fill の描き方（残りを分け合う）は、外れた後では使わない。
    if (out[mode] === "Fill") style[size] = "100%";
    if (set(start)) {
      inset(put(start), "auto");
      // 両端は、始点と長さで描く。上限・下限と両立しないとき、始点が残る。大きさの方式を持たない軸（太さが別に決まる部品）は伸ばさない。
      if (set(end) && moded(offset === "X" ? "Width" : "Height")) {
        delete out[mode];
        style[size] = `calc(100% - ${put(start)} - ${put(end)})`;
      }
    } else if (set(end)) inset("auto", put(end));
    else if (at.includes(end)) inset("auto", put(offset));
    else if (at.includes(start)) inset(put(offset), "auto");
    else {
      inset(`calc(50% + ${put(offset)})`, "auto");
      // 中央から測ると使える幅が半分になるため、終わりの側へ同じだけ広げる。
      if (offset === "X") style.marginRight = `calc(-50% - ${put(offset)})`;
      style[shift] = "-50%";
      out["data-transform"] = true;
    }
  }
}
const applied = new WeakMap<Evaluated, Applied>();
/** 適用の計算。React に依存しない純粋な関数で、検査と見本も同じ計算を使う。theme は brand/theme。 */
export function apply(
  owner: string,
  variant: string,
  given: Values | undefined,
  theme: string,
): Applied {
  const e = evaluate(owner, variant, given, theme),
    ready = applied.get(e);
  if (ready) return ready;
  const { node, chosen, effective, present, stated } = e,
    defined = node.a,
    style: Record<string, string> = {},
    added = new Set<string>();
  const how = (path: string) => drawn(owner, variant, path);
  const local = (path: string) =>
    how(path)?.startsWith("--") ? how(path) : undefined;
  const mark = (path: string) =>
    how(path)?.startsWith("data-")
      ? (how(path) as `data-${string}`)
      : undefined;
  for (const [where, v] of Object.entries(chosen)) {
    const state = defined[where] ? "" : where.slice(where.lastIndexOf(".") + 1),
      path = state ? where.slice(0, -state.length - 1) : where,
      name = local(path);
    if (!name) continue;
    const property = path.slice(path.lastIndexOf(".") + 1) as Property,
      own = name + (state ? `-${state}` : "");
    if (typeOf(property) !== "fill") {
      style[own] = css(property, v, property === "Blur");
      continue;
    }
    const to = resolved(property, v, steps),
      value = "id" in to ? `{${carrier(to.id)}}` : to.value,
      deep = (id: string) => !!layered[id]?.includes(theme),
      stacked = "id" in to && deep(carrier(to.id));
    if (stacked && stacks[name] === undefined) {
      console.error(
        `${owner} / ${variant} の appearance.${where}：この場所は一色の塗りだけを描ける（${theme} の ${v} は層を持つ）。標準の値で描く`,
      );
      continue;
    }
    style[own] = valueCSS("fill", value, property);
    // 標準が層を持つ場所では、一色の指定でも層を消す。標準が一色の場所では、層を渡すときだけ、同じ属性のほかの状態の層も決める。
    if (stacked || stacks[name])
      for (const [p, layer] of Object.entries(planesCSS(value, deep)))
        style[`${own}-${p}`] = layer;
    if (!stacked || stacks[name]) continue;
    added.add(own);
    for (const s of defined[path]?.s ?? []) {
      style[`${name}-${s}-image`] ??= "none";
      added.add(`${name}-${s}`);
    }
  }
  const inline = Object.keys(style).length
      ? (style as CSSProperties)
      : undefined,
    layers = added.size ? { "data-layers": [...added].join(" ") } : undefined;
  const asked = (path: string) =>
    Object.keys(chosen).some((k) => k === path || k.startsWith(`${path}.`));
  /** 指定された分だけを作るとき。 */
  let narrowed = false;
  /** 根に共通の属性のうち、描くものがある経路。指定した属性と、標準が何かを描く属性だけが当たる。 */
  const drawable = (path: string) =>
      Object.hasOwn(chosen, path) ||
      !!standing[`${owner}.${variant}`]?.includes(path),
    shown = (path: string) => (narrowed ? asked(path) : drawable(path));
  /** 根へそのまま描く値。描くものがなければ undefined。 */
  const plain = (path: string) => {
    const v =
      local(path) || mark(path) || !shown(path) ? undefined : stated(path);
    return v === undefined
      ? undefined
      : css(path.slice(path.lastIndexOf(".") + 1) as Property, v);
  };
  const place = (out: Root, style: Record<string, string>): void =>
    positioned(out, style, {
      value: (name) =>
        !narrowed ||
        ["Position", ...spots].some((k) => asked(`${rootPart}.${k}`))
          ? effective(`${rootPart}.${name}`)
          : undefined,
      css: (name) => plain(`${rootPart}.${name}`),
      set: (name) => present(`${rootPart}.${name}`),
      moded: (side) => !!defined[`${rootPart}.${side}Mode`],
    });
  /** 変形。指定か、標準で変形する部品の根だけが合成を持つ。状態を持つ変形は、接続した変数が値を決める。 */
  function shape(out: Root, style: Record<string, string>) {
    if (!narrowed && moving.includes(`${owner}.${variant}`))
      out["data-transform"] = true;
    for (const path of Object.keys(defined)) {
      if (path.startsWith(`${presencePart}.`)) continue;
      const [name] =
        transforms[path.slice(path.lastIndexOf(".") + 1) as Property] ?? [];
      if (!name) continue;
      const v = plain(path);
      if (v !== undefined) style[name] = v;
      if (v !== undefined || asked(path)) out["data-transform"] = true;
    }
    const origin = plain(`${rootPart}.TransformOrigin`);
    if (origin !== undefined) style.transformOrigin = origin;
  }
  /** 動き。動かす属性を挙げた根だけが、動きの変数と、出入りの姿を持つ。 */
  function move(out: Root, style: Record<string, string>) {
    const target = plain(`${motionPart}.Target`);
    if (target === undefined) return;
    out["data-motion"] = true;
    style["--motion-target"] = target;
    style["--motion-easing"] = plain(`${motionPart}.Easing`) ?? "linear";
    for (const name of ["Duration", "Delay"]) {
      const v = plain(`${motionPart}.${name}`);
      if (v !== undefined) style[`--motion-${name.toLowerCase()}`] = v;
    }
    for (const property of movable)
      for (const phase of phases) {
        const path = `${presencePart}.${property}.${phase}`,
          v = shown(path) ? stated(path) : undefined;
        if (v !== undefined)
          style[phaseVariable(phase, presenceVariable(property))] = css(
            property,
            v,
          );
      }
  }
  let whole: Root | undefined;
  /** 根の属性。only は、置いた側が指定した分だけを作る。 */
  function drawnRoot(only: boolean): Omit<Root, "chosen"> {
    narrowed = only;
    try {
      // style は常に持ち、利用側が転送した style が根に残らないようにする。
      const out: Root = { style: undefined, ...(only ? undefined : layers) },
        sized: Record<string, string> = {};
      for (const [side, logical] of [
        ["Width", "InlineSize"],
        ["Height", "BlockSize"],
      ] as const) {
        const size = `${rootPart}.${side}`,
          kept = defined[`${size}Mode`] && String(effective(`${size}Mode`)),
          // 固定の寸法は、方式と寸法のどちらを指定しても、二つを組で描く。
          mode =
            !only || asked(`${size}Mode`) || (kept === "Fixed" && asked(size))
              ? kept
              : undefined;
        // 自身の CSS が固定寸法を描く部品は、方式を変えたときだけ共通の描き方へ切り替える。
        if (mode && !(local(size) ? mode === "Fixed" : mode === "Auto")) {
          out[side === "Width" ? "data-width" : "data-height"] = mode;
          if (mode === "Fixed")
            sized[side === "Width" ? "inlineSize" : "blockSize"] = must(
              css(
                side,
                drawable(size) || local(size)
                  ? stated(size)
                  : { value: 100, unit: "%" },
              ),
            );
        }
        for (const limit of ["Min", "Max"] as const) {
          const name = `${rootPart}.${limit}${side}`,
            v = local(name) || !shown(name) ? undefined : stated(name);
          if (v !== undefined)
            sized[limit.toLowerCase() + logical] = must(
              css(`${limit}${side}`, v),
            );
        }
      }
      const sizes = Object.keys(sized).length;
      // 残りを分け合う比。並びの向きは置いた枠が知るため、変数で渡して枠の CSS が使う。
      for (const side of ["Width", "Height"]) {
        const v = plain(`${rootPart}.${side}Weight`);
        if (v !== undefined) sized[`--${side.toLowerCase()}-weight`] = v;
      }
      const seen = effective(`${rootPart}.Visibility`);
      if (
        seen !== undefined &&
        (only || seen !== "Visible") &&
        (!only || asked(`${rootPart}.Visibility`))
      )
        out["data-visibility"] = String(seen);
      place(out, sized);
      shape(out, sized);
      move(out, sized);
      for (const path of Object.keys(defined)) {
        const name = local(path) || mark(path) ? undefined : how(path),
          v = name && plain(path);
        if (name && v !== undefined)
          sized[name] =
            name === "opacity"
              ? `calc(${v} * var(${presenceVariable("Opacity")}))`
              : v;
      }
      const all = { ...(only ? {} : inline), ...sized } as CSSProperties;
      if (Object.keys(all).length) out.style = all;
      if (sizes || out["data-width"] || out["data-height"])
        out["data-sized"] = true;
      return out;
    } finally {
      narrowed = false;
    }
  }
  function root(extra?: CSSProperties): Root {
    whole ??= {
      ...drawnRoot(false),
      chosen: Object.keys(chosen).length ? drawnRoot(true) : undefined,
    };
    return extra ? { ...whole, style: { ...whole.style, ...extra } } : whole;
  }
  /** 計算が読む値（数か色）。使う場所の指定をそのまま読めないときは、標準の値を使う。 */
  const measured = (path: string): number | string | undefined => {
    const property = path.slice(path.lastIndexOf(".") + 1) as Property,
      held = (id: string): number | string | undefined => {
        const x = measures[id] ?? measures[carrier(id)];
        return typeof x === "object" ? x[theme] : x;
      },
      number = (v: unknown): number | string | undefined => {
        if (v === undefined) return;
        const to = resolved(property, v, steps);
        if ("id" in to) return held(to.id);
        if (Array.isArray(to.value)) {
          const [layer] = to.value as unknown as Fill<string>;
          return !layer
            ? "None"
            : layer.kind === "solid"
              ? held(layer.color.replace(/^\{|\}$/g, ""))
              : undefined;
        }
        const size = to.value as Size | number;
        return typeof size === "number"
          ? size
          : size?.unit === "px" || size?.value === 0
            ? size.value
            : undefined;
      },
      own = number(stated(path));
    if (own !== undefined || !Object.hasOwn(chosen, path)) return own;
    console.error(
      `${owner} / ${variant} の appearance.${path}：計算に使う属性には、px の寸法・数・一色の塗り・共通の値だけを指定できる。標準の値で描く`,
    );
    return number(`Semantic.Components.${owner}.${variant}.${path}`);
  };
  /** 置いた部品が公開する属性か。 */
  const taken = (name: string, path: string): boolean => {
    const [of, to] = must(must(node.u)[name])[0].split(".") as [string, string];
    return Object.hasOwn(published_[of]?.[to]?.a ?? {}, path);
  };
  // 並びの項目ごとに同じ計算を繰り返さない。同じ指定には、同じ実体を返す。
  const marked = new Map<string, Record<`data-${string}`, string>>(),
    unassigned = {},
    placed = new WeakMap<object, Map<string, unknown>>();
  const result: Applied = {
    style: inline,
    own: inline && { style: inline, ...layers },
    root,
    data: (part) => {
      let made = marked.get(part);
      if (!made) {
        made = Object.fromEntries(
          Object.keys(defined)
            .filter((k) => k.startsWith(`${part}.`))
            .flatMap((k) => {
              const name = mark(k);
              return name ? [[name, String(effective(k))]] : [];
            }),
        );
        marked.set(part, made);
      }
      return made;
    },
    value: e.value,
    pick: e.pick,
    styles: (paths) => {
      const out: Record<string, unknown> = {};
      // その Variant にない属性も、部位までは読めるようにする。
      for (const path of paths)
        plant(out, path.split("."), defined[path] ? measured(path) : undefined);
      return out as never;
    },
    given: (path) => Object.hasOwn(chosen, path),
    part: (name, along, assigned) => {
      const key = `${name} ${!!along}`;
      const from = (assigned as object | undefined) ?? unassigned,
        ready = placed.get(from) ?? new Map<string, unknown>();
      if (ready.has(key)) return ready.get(key) as never;
      const made = e.child(
        name,
        along &&
          Object.entries(defined).flatMap(([k, { s }]) =>
            // 自身で描く属性と、計算だけが読む属性（置いた部品が公開しない）は渡さない。
            local(k) || mark(k) || !taken(name, k)
              ? []
              : (s ?? [""])
                  .map((state) => (state ? `${k}.${state}` : k))
                  .filter(shown),
          ),
        assigned as Values | undefined,
      );
      placed.set(from, ready.set(key, made));
      return made as never;
    },
    whole: (assigned) => e.whole(assigned as Values | undefined) as never,
  };
  applied.set(e, result);
  return result;
}
