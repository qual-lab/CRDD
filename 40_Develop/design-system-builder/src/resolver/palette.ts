/**
 * テーマごとの配色の集計と評価。
 *
 * @responsibility 解決結果だけから作り、手入力の一覧を持たない。画面（CSS・DOM・React）を参照しない。集計の範囲は、標準の幅・標準の入力での、部品・方式の色の属性（構成部位の色を含む）。影の色は別に数える。
 * @trace ARCH-000003
 */

import { base, prefix, roles } from "@product/roles";
import { idOf, type Node, type Role, within } from "../contracts/attributes.ts";
import {
  aliasOf,
  type Formula,
  none,
  type RGBA,
  rgb,
} from "../contracts/color.ts";
import { must } from "../contracts/must.ts";
import type { Measure } from "../contracts/policy.ts";
import {
  type Dict,
  type FillLayer,
  flatColor,
  followed,
  type Layer,
  references,
} from "../contracts/token-types.ts";
import { logical } from "../registry/logical.ts";
import type { Resolved } from "./resolve.ts";

type Theme = Pick<
  Resolved["semantic"][string][string],
  "tokens" | "usage" | "declarations" | "links" | "formulas" | "open"
>;
type Input = {
  semantic: Readonly<Record<string, Readonly<Record<string, Theme>>>>;
  differences: Resolved["differences"];
  marks: Dict;
};
/** 同じ色とみなす精度。元の値の誤差を除くため、0〜255 の成分を小数4桁、不透明度を小数6桁で比べる。8ビットの表示用の値では比べない。完全な透明は成分によらず一つ。 */
export const colorKey = (c: RGBA) =>
  c.alpha === 0
    ? "transparent"
    : [...rgb(c).map((v) => +v.toFixed(4)), +c.alpha.toFixed(6)].join(" ");
/** 表示用の丸め。集計には使わない。 */
export const hex = (c: RGBA) =>
  "#" +
  c.components
    .map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .toUpperCase();
export const percent = (n: number) => `${+(n * 100).toFixed(2)}%`;
export const show = (c: RGBA) =>
  c.alpha === 0
    ? "透明"
    : hex(c) + (c.alpha < 1 ? ` · ${percent(c.alpha)}` : "");
/** value 実色、none 塗りなし、alias 参照、formula 式。 */
export type Kind = "value" | "none" | "alias" | "formula";
export type Definition = {
  id: string;
  kind: Kind;
  color: RGBA;
  key: string;
  alias: string;
  formula?: Formula;
  /** theme はテーマかブランドのファイル、standard は共通の定義で決まった値。 */
  from: "theme" | "standard";
};
export type Cell = {
  id: string;
  owner: string;
  variant: string;
  part: string;
  property: string;
  state: string;
  role?: Role;
  graphic?: true;
  /** own はその部品が自身で持つ属性、use は構成部位の属性（使う部品の見え方）。 */
  origin: "own" | "use";
  key: string;
  /** 参照を順にたどった経路。自身から、値か式を決めた所まで。 */
  route: readonly string[];
};
export type Swatch = {
  key: string;
  color: RGBA;
  lch: Lch;
  cells: Cell[];
  /** 値か式を決めた所ごとのまとまり。一つなら同じ指定を共有し、複数なら別々の指定がたまたま同じ色になっている。 */
  sources: { id: string; kind: Kind; cells: Cell[] }[];
};
/** 層を持つ塗りの、色を置く一か所。場所で変わる途中の色は数えない。 */
export type Decor = {
  id: string;
  /** 何層目の何点目か。 */
  at: string;
  color: RGBA;
  key: string;
  /** その色を決める参照と、式の材料。 */
  from: readonly string[];
};
export type Lch = readonly [number, number, number];
const linear = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
function oklab(c: RGBA) {
  const [r, g, b] = c.components.map(linear) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ] as const;
}
/** OKLCH の明度（0〜1）・彩度・色相（度）。 */
export function lch(c: RGBA): Lch {
  const [l, a, b] = oklab(c);
  return [
    l,
    Math.hypot(a, b),
    ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360,
  ];
}
/** 前景を下地に重ねた色。sRGB の成分のまま重ねる（ブラウザーの通常の重ね方と同じ）。 */
export const over = (top: RGBA, under: RGBA): RGBA => {
  const alpha = top.alpha + under.alpha * (1 - top.alpha);
  return {
    colorSpace: "srgb",
    components: top.components.map((v, i) =>
      alpha
        ? (v * top.alpha +
            must(under.components[i]) * under.alpha * (1 - top.alpha)) /
          alpha
        : 0,
    ),
    alpha,
  };
};
/** 不透明な2色の差。OKLab の直線距離。 */
export function distance(a: RGBA, b: RGBA) {
  const x = oklab(a),
    y = oklab(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}
/** WCAG 2.2 のコントラスト比。どちらも不透明な色で渡す。 */
export function contrast(a: RGBA, b: RGBA) {
  const [x, y] = [a, b]
    .map((c) => {
      const [r, g, bl] = c.components.map(linear) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    })
    .sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}
/** 候補に挙げる基準。合否ではなく、見直しの起点を絞る値。 */
export const limits = {
  near: 0.02,
  state: 0.03,
  text: 4.5,
  graphic: 3,
  gray: 0.012,
} as const;
const order = (a: Swatch, b: Swatch) => {
  const place = ({ color, lch: [l, c, h] }: Swatch) => [
    color.alpha === 0 ? 3 : c < limits.gray ? 1 : 2,
    c < limits.gray ? 0 : Math.floor(((h + 15) % 360) / 30),
    l,
  ];
  const x = place(a),
    y = place(b);
  for (let i = 0; i < x.length; i++)
    if (x[i] !== y[i])
      return i === 2 ? must(y[i]) - must(x[i]) : must(x[i]) - must(y[i]);
  return (
    a.lch[1] - b.lch[1] ||
    b.color.alpha - a.color.alpha ||
    (a.key < b.key ? -1 : 1)
  );
};
/** 色相の区分。明度・彩度の近い色を並べるための見出しで、色の名前は値に付けない。 */
const hues = [
  "赤",
  "橙",
  "黄",
  "黄緑",
  "緑",
  "青緑",
  "水色",
  "空色",
  "青",
  "紫",
  "赤紫",
  "桃",
];
export const groupOf = ({
  color,
  lch: [, c, h],
}: Pick<Swatch, "color" | "lch">) =>
  color.alpha === 0
    ? "塗りなし"
    : c < limits.gray
      ? "無彩色"
      : must(hues[Math.floor(((h + 345) % 360) / 30)]);
export type Palette = ReturnType<typeof palette>;
/** 選んだブランド・テーマの、色の定義・使用・未参照の候補。 */
export function palette(input: Input, brand: string, theme: string) {
  const m = input.semantic[brand]?.[theme];
  if (!m) throw Error(`ブランド・テーマがない ${brand}/${theme}`);
  const changed = must(must(input.differences[brand])[theme]),
    required = (id: string) => roles[id.slice(prefix.length)]?.value === null;
  /** 一色で決まる値の色。層を持つ塗りは undefined。 */
  const colorAt = (id: string) =>
    flatColor(
      must(
        m.tokens[id] ??
          m.usage[id] ??
          (id === "brand.mark" ? input.marks[brand] : undefined),
      ).$value,
    ) as RGBA | undefined;
  const valueAt = (id: string) => must(colorAt(id));
  const kindOf = (id: string): Kind =>
    id === "brand.mark"
      ? "value"
      : m.formulas[id]
        ? "formula"
        : m.links[id]?.length
          ? "alias"
          : valueAt(id).alpha === 0
            ? "none"
            : "value";
  // 共通の色と、部品の一色の塗り。共通の塗りは色を決めず、色を使うだけなので、構成色（decor）として数える。
  const definitions: Definition[] = [
    ...Object.entries(m.tokens).filter(([, t]) => t.$type === "color"),
    ...Object.entries(m.usage).filter(
      ([id, t]) => t.$type === "fill" && colorAt(id),
    ),
  ].map(([id]) => {
    const color = valueAt(id),
      formula = m.formulas[id],
      kind = kindOf(id);
    return {
      id,
      kind,
      color,
      key: colorKey(color),
      alias: kind === "alias" ? must(must(m.links[id])[0]) : "",
      ...(formula ? { formula } : {}),
      from:
        changed[id] || (id.startsWith(prefix) && required(id))
          ? "theme"
          : "standard",
    };
  });
  const next = (id: string, alias: string) =>
    id.startsWith(prefix)
      ? followed(must(m.declarations[id]).$value)
      : changed[id]
        ? followed(changed[id].$value)
        : alias;
  const all: Cell[] = [...logical.nodes.values()].flatMap((node) =>
    [...node.slots.values()]
      .filter((s) => s.type === "fill")
      .flatMap((slot) =>
        Object.entries(slot.cells).map(([state]): Cell => {
          const id = idOf(node, slot.path, state),
            route = [id],
            cut = slot.path.lastIndexOf(".");
          for (let at = id; ; ) {
            const to = next(at, aliases().get(at) ?? "");
            if (!to) break;
            route.push(to);
            at = to;
          }
          return {
            id,
            owner: node.owner,
            variant: node.variant,
            part: slot.path.slice(0, cut),
            property: slot.property,
            state,
            ...(slot.role ? { role: slot.role } : {}),
            ...(slot.graphic ? { graphic: true as const } : {}),
            origin:
              slot.origin === "use" || within(node, slot.path) ? "use" : "own",
            route,
            key: colorKey(colorAt(must(route.at(-1))) ?? none),
          };
        }),
      ),
  );
  // 層を持つ塗りは一色で決まらないため、色ごとの使用に数えず、構成色と下地の評価で扱う。
  const flat = (c: Cell) => !!colorAt(must(c.route.at(-1))),
    cells = all.filter(flat),
    layered = all.filter((c) => !flat(c));
  const decor = (id: string): Decor[] => {
    const list: Decor[] = [],
      { $value } = must(m.open[id]);
    for (const [i, layer] of ($value as FillLayer<unknown>[]).entries())
      for (const [j, x] of ("stops" in layer
        ? layer.stops
        : [layer]
      ).entries()) {
        const made = (m.tokens[id] ?? must(m.usage[id]))
            .$value as readonly FillLayer[],
          to = must(made[i]),
          color = "stops" in to ? must(to.stops[j]).color : to.color;
        list.push({
          id,
          at: `${i + 1} 層目${"stops" in layer ? `の ${j + 1} 点目` : ""}`,
          color,
          key: colorKey(color),
          from: references("color", x.color).map((r) => r.id),
        });
      }
    return list;
  };
  const swatches = new Map<string, Swatch>();
  for (const cell of cells) {
    const end = must(cell.route.at(-1)),
      color = valueAt(end);
    let s = swatches.get(cell.key);
    if (!s)
      swatches.set(
        cell.key,
        // biome-ignore lint/suspicious/noAssignInExpressions: なければ作って、そのまま使う
        (s = { key: cell.key, color, lch: lch(color), cells: [], sources: [] }),
      );
    s.cells.push(cell);
    let source = s.sources.find((x) => x.id === end);
    if (!source)
      // biome-ignore lint/suspicious/noAssignInExpressions: なければ作って、そのまま使う
      s.sources.push((source = { id: end, kind: kindOf(end), cells: [] }));
    source.cells.push(cell);
  }
  for (const s of swatches.values())
    s.sources.sort(
      (a, b) => b.cells.length - a.cells.length || (a.id < b.id ? -1 : 1),
    );
  // 使われた定義。経路の途中と、式の材料までたどる。
  const reached = new Set<string>();
  const reach = (id: string) => {
    if (reached.has(id)) return;
    reached.add(id);
    for (const to of m.links[id] ?? []) reach(to);
  };
  for (const c of all) for (const id of c.route) reach(id);
  // 塗りの途中に、塗り全体を参照する共通の塗りも含める。層を持つものだけが構成色を持つ。
  const stacks = new Set(
    [
      ...Object.entries(m.tokens)
        .filter(([, t]) => t.$type === "fill")
        .map(([id]) => id),
      ...layered.map((c) => must(c.route.at(-1))),
    ].flatMap((id) => {
      reach(id);
      return colorAt(id) || aliasOf(must(m.declarations[id]).$value)
        ? []
        : [id];
    }),
  );
  const colors = [...swatches.values()].sort(order);
  const levels = new Map<string, Swatch[]>();
  for (const s of colors)
    if (s.color.alpha > 0)
      levels.set(hex(s.color), [...(levels.get(hex(s.color)) ?? []), s]);
  const materials = definitions.flatMap((d) =>
    d.formula
      ? [d.formula.mix[0], d.formula.mix[2]].flatMap((x) =>
          x && "color" in x ? [{ id: d.id, color: x.color }] : [],
        )
      : [],
  );
  const shadows = new Map<
    string,
    { key: string; color: RGBA; ids: string[] }
  >();
  for (const [id, t] of Object.entries(m.usage))
    if (t.$type === "shadow")
      for (const layer of t.$value as Layer[]) {
        const key = colorKey(layer.color),
          s = shadows.get(key) ?? { key, color: layer.color, ids: [] };
        if (!s.ids.includes(id)) s.ids.push(id);
        shadows.set(key, s);
      }
  // 識別色は参照先になれるが、ブランドの値なので、テーマの色の定義の件数へは入れない。
  const mark: Definition = {
    id: "brand.mark",
    kind: "value",
    color: valueAt("brand.mark"),
    key: colorKey(valueAt("brand.mark")),
    alias: "",
    from: "theme",
  };
  return {
    brand,
    theme,
    definitions,
    mark,
    cells,
    colors,
    reached,
    materials,
    /** 層を持つ塗りの使用箇所と、その構成色。 */
    layered,
    decor: [...stacks].flatMap(decor),
    /** 画面の下地が層を持ち、色が場所で変わるか。 */
    backdrop:
      base.backdrop && !colorAt(prefix + base.backdrop)
        ? prefix + base.backdrop
        : "",
    shadows: [...shadows.values()],
    /** 同じ RGB で不透明度だけが違う色のまとまり（8ビットの表示色が同じもの）。 */
    levels: [...levels.values()].filter((l) => l.length > 1),
    unused: definitions.filter(
      (d) => d.id.startsWith(prefix) && !reached.has(d.id),
    ),
  };
}
let table: Map<string, string> | undefined;
/** 差を重ねる前の、論理 ID → 直接の参照先。 */
const aliases = () =>
  (table ??= new Map(
    [...logical.nodes.values()].flatMap((n) =>
      [...n.slots.values()].flatMap((s) =>
        Object.entries(s.cells).map(
          ([state, c]) =>
            [idOf(n, s.path, state), c.alias || (c.color ?? "")] as const,
        ),
      ),
    ),
  ));
/** 一つの ID の材料を、式と参照の順に木で返す。 */
export type Trail = {
  id: string;
  color: RGBA;
  kind: Kind;
  formula?: Formula;
  next: (Trail | { color: RGBA })[];
};
export function trail(p: Palette, id: string): Trail {
  const d = find(p).get(id);
  if (!d) throw Error(`色の定義がない ${id}`);
  return {
    id,
    color: d.color,
    kind: d.kind,
    ...(d.formula ? { formula: d.formula } : {}),
    next: d.formula
      ? [d.formula.mix[0], d.formula.mix[2]].flatMap((x) =>
          !x ? [] : "ref" in x ? [trail(p, x.ref)] : [{ color: x.color }],
        )
      : d.alias
        ? [trail(p, d.alias)]
        : [],
  };
}
const indexes = new WeakMap<object, Map<string, Definition>>();
const find = (p: Palette) => {
  let map = indexes.get(p);
  if (!map)
    indexes.set(
      p,
      // biome-ignore lint/suspicious/noAssignInExpressions: なければ作って、そのまま使う
      (map = new Map([p.mark, ...p.definitions].map((d) => [d.id, d]))),
    );
  return map;
};
export const definitionOf = (p: Palette, id: string) => find(p).get(id);
/** その ID を構成色に使う、層を持つ塗り。 */
export const decorOf = (p: Palette, id: string): Decor[] => {
  const all = new Set([id, ...followersOf(p, id)]);
  return p.decor.filter((d) => d.from.some((x) => all.has(x)));
};
/** その ID の変更が届く定義。参照と式を逆にたどる。 */
export function followersOf(p: Palette, id: string): string[] {
  const out = new Set<string>([id]);
  for (let n = -1; n !== out.size; ) {
    n = out.size;
    for (const d of p.definitions)
      if (
        out.has(d.alias) ||
        (d.formula && references("color", d.formula).some((x) => out.has(x.id)))
      )
        out.add(d.id);
  }
  return [...out].filter((x) => x !== id);
}
/** 画面の下地。透ける色を比べるときに、最背面へ置く。 */
const canvasOf = (p: Palette) => must(find(p).get(prefix + base.canvas)).color;
/** 同じ色・近い色の候補。別々に直接指定した色どうしだけを、テーマの画面下地に重ねてから比べる。塗りなしは除く。 */
export function similar(p: Palette) {
  const canvas = canvasOf(p),
    list = p.definitions
      .filter((d) => d.kind === "value")
      .map((d) => ({ d, seen: over(d.color, canvas) })),
    out: { a: Definition; b: Definition; same: boolean; distance: number }[] =
      [];
  for (const [i, a] of list.entries())
    for (const b of list.slice(i + 1)) {
      const same = a.d.key === b.d.key,
        gap = distance(a.seen, b.seen);
      if (same || gap <= limits.near)
        out.push({ a: a.d, b: b.d, same, distance: gap });
    }
  return out.sort(
    (x, y) => Number(y.same) - Number(x.same) || x.distance - y.distance,
  );
}
const holds = (p: Palette) => p.cells.filter((c) => c.origin === "own");
const stateOrder = [
  "Default",
  "Hover",
  "Pressed",
  "Selected",
  "SelectedHover",
  "SelectedPressed",
  "Focus",
  "Highlighted",
  "Expanded",
  "ReadOnly",
  "Invalid",
  "Disabled",
  "SelectedDisabled",
];
/** 同じ場所の、実在する操作の状態。標準との差が小さい状態を候補にする。意味の種別（成功・注意など）は状態に含めない。 */
export function states(p: Palette) {
  const groups = new Map<string, Cell[]>();
  for (const c of holds(p))
    if (stateOrder.includes(c.state)) {
      const k = [c.owner, c.variant, c.part, c.property].join(".");
      groups.set(k, [...(groups.get(k) ?? []), c]);
    }
  const canvas = canvasOf(p);
  return [...groups]
    .filter(([, l]) => l.length > 1)
    .map(([id, list]) => {
      const cells = [...list].sort(
          (a, b) => stateOrder.indexOf(a.state) - stateOrder.indexOf(b.state),
        ),
        color = (c: Cell) => must(find(p).get(must(c.route.at(-1)))).color;
      const from = (c: Cell) =>
        cells.find(
          (x) =>
            x.state ===
            (c.state.startsWith("Selected") && c.state !== "Selected"
              ? "Selected"
              : "Default"),
        );
      return {
        id,
        cells: cells.map((cell) => {
          const start = from(cell),
            gap =
              start && start !== cell
                ? distance(
                    over(color(cell), canvas),
                    over(color(start), canvas),
                  )
                : null;
          // 参照で同じ値に決めた状態は「変えない」という指定なので、差の乏しい候補にしない。
          return {
            cell,
            color: color(cell),
            gap,
            shared:
              !!start &&
              start !== cell &&
              cell.route.at(-1) === start.route.at(-1),
            weak:
              gap !== null &&
              gap < limits.state &&
              cell.route.at(-1) !== must(start).route.at(-1),
          };
        }),
      };
    });
}
export type Pair = {
  id: string;
  front: string;
  back: string;
  /** 部品・方式の場所。共通の役割どうしの組では空。 */
  cell: string;
  place: string;
  kind: Measure;
  ratio: number | null;
  /** 下地が場所で変わるときの、一色の下地での参考値。基準を満たすかの判断には使わない。 */
  reference?: number;
  need: number;
  reason: string;
};
/** 前景が載る面を、部品の構成から決める。
 *  いちばん外側の部品の宣言から順に探し、なければ使う部品の宣言、最後に、同じ並びの Background か、根を引き受ける部位の面とする。
 *  face が空なら、部品の外で決まる（outside はその理由）。 */
function groundsOf(c: Cell): readonly {
  face: string;
  under: string;
  without?: string;
  outside?: string;
}[] {
  const outer = logical.nodes.get(`${c.owner}.${c.variant}`);
  let node = outer,
    rest = c.part,
    inside = "";
  for (;;) {
    const given = node?.grounds.get(rest),
      cut = rest.indexOf(".") + 1,
      of = cut ? node?.uses.get(rest.slice(0, cut - 1)) : undefined;
    if (given || !of) {
      if (given && "outside" in given)
        return [{ face: "", under: "", outside: given.outside }];
      const back = given?.back ?? [
        cut
          ? `${rest.slice(0, rest.lastIndexOf(".") + 1)}Background`
          : node
            ? faceOf(node)
            : "Background",
      ];
      return back.map((b) => {
        const face = inside + b;
        return {
          face,
          under: outer ? underOf(outer, face) : "",
          ...(given?.without ? { without: given.without } : {}),
        };
      });
    }
    inside += rest.slice(0, cut);
    rest = rest.slice(cut);
    node = logical.nodes.get(of);
  }
}
/** 面が透けるときに、その下にある面。外側の部品の宣言から順に、その部品から見た場所で探す。なければ空。 */
function underOf(outer: Node, face: string): string {
  let node: Node | undefined = outer,
    rest = face,
    inside = "";
  while (node) {
    const under = node.unders.get(rest),
      cut = rest.indexOf(".") + 1;
    if (under) return inside + under;
    if (!cut) break;
    const of = node.uses.get(rest.slice(0, cut - 1));
    inside += rest.slice(0, cut);
    rest = rest.slice(cut);
    node = of === undefined ? undefined : logical.nodes.get(of);
  }
  return "";
}
/** 部品の面の上に置く役割。構成部位の面に置くものも、その部品から見た場所で含める。 */
const placedIn = (node: Node, inside = ""): Node["placed"][number][] => [
  ...node.placed.map((c) => ({ ...c, back: inside + c.back })),
  ...[...node.uses].flatMap(([part, of]) =>
    placedIn(must(logical.nodes.get(of)), `${inside}${part}.`),
  ),
];
/** 部品の並びの標準の面。自身の Background、なければ根を引き受ける部位の面。 */
function faceOf(node: Node): string {
  if (node.slots.has("Background.Fill")) return "Background";
  const child = node.root && logical.nodes.get(must(node.uses.get(node.root)));
  return child ? `${node.root}.${faceOf(child)}` : "Background";
}
const notText: Readonly<Record<string, string>> = {
  Line: "枠・線：部品を見分けるのに必要かどうかが、定義から決まらない",
  Ring: "焦点と一致箇所の枠：周りの面が、置いた場所で決まる（共通の面との比は「焦点の線」で評価）",
  Surface: "面どうし：見分けるのに必要かどうかが、定義から決まらない",
};
/** 組み合わせの決まっている前景と背景。役割どうしの組と、不透明な面に載る部品の文字・図柄を評価する。下地が決まらないものは、理由を付けて未評価にする。
 *  構成部位の組が使う部品の組と同じ指定なら、使う部品の側で一度だけ数え、shared に件数を返す。 */
export function contrasts(p: Palette): { pairs: Pair[]; shared: number } {
  const canvas = canvasOf(p),
    stacked = new Set(p.layered.map((c) => c.id)),
    at = (id: string) => must(find(p).get(id)).color,
    out: Pair[] = [];
  const add = (
    front: string,
    back: string,
    place: string,
    kind: Pair["kind"],
  ) => {
    const ground = over(at(back), canvas),
      ratio = contrast(over(at(front), ground), ground),
      // 画面の下地そのものか、下地が透けて見える面では、見える色が場所で変わる。
      varied =
        !!p.backdrop && (back === prefix + base.canvas || at(back).alpha < 1);
    out.push({
      id: `${front} ${back}`,
      front,
      back,
      cell: "",
      place,
      kind,
      ratio: varied ? null : ratio,
      ...(varied ? { reference: ratio } : {}),
      need: kind === "text" ? limits.text : limits.graphic,
      reason: varied
        ? `画面の下地（${p.backdrop.slice(prefix.length)}）が層を持つ：見える色が場所で変わる`
        : "",
    });
  };
  // 共通の役割どうしの組は共通の Token の定義、部品の面の上に置く役割の組は、その部品の定義が決める。
  for (const c of base.contrasts)
    for (const back of c.back)
      for (const front of c.front)
        add(prefix + front, prefix + back, c.name, c.kind);
  const groups = new Map<string, Cell[]>(),
    key = (c: Pick<Cell, "owner" | "variant">, part: string) =>
      [c.owner, c.variant, part].join(".");
  for (const c of [...p.cells, ...p.layered]) {
    const k = key(c, c.part);
    groups.set(k, [...(groups.get(k) ?? []), c]);
  }
  /** 一覧の基準の値。標準（Default・状態なし）がなければ、意味の種別の基準（Neutral）とする。 */
  const baseOf = (list: readonly Cell[]) =>
      list.find((c) => c.state === "Default" || !c.state) ??
      list.find((c) => c.state === "Neutral"),
    exact = (list: readonly Cell[], state: string) =>
      list.find((c) => c.state === state) ??
      (state.startsWith("Selected")
        ? list.find((c) => c.state === "Selected")
        : undefined),
    // 片方にだけある状態は、もう片方の、選択中なら選択の値、なければ基準の値と組む。
    pick = (list: readonly Cell[], state: string) =>
      exact(list, state) ?? baseOf(list),
    plain = (s: string) => !s || stateOrder.includes(s),
    // 基準の書き方は一覧ごとに違う。相手の書いた名前を使い、同じ基準を別の名前でもう一度数えない。
    order = (lists: readonly (readonly Cell[])[]) => {
      const all = new Set(lists.flatMap((l) => l.map((c) => c.state))),
        neutral = lists.some((l) => baseOf(l)?.state === "Neutral"),
        both = lists.some((l) =>
          ["Default", "Neutral"].every((s) => l.some((c) => c.state === s)),
        );
      if (neutral && !both) all.delete("Default");
      if (neutral || all.has("Default")) all.delete("");
      return all;
    },
    /** 操作の状態（標準を除く）。 */
    actsOf = (lists: readonly (readonly Cell[])[]) =>
      new Set(
        lists
          .flatMap((l) => l.map((c) => c.state))
          .filter((s) => s && s !== "Default" && plain(s)),
      ),
    /** 面か下の面だけが持つ意味の種別と、操作の状態の組。同じ場所に同時に現れるが、どちらの一覧にも一つの名前では書かれていない。 */
    crossed = (
      front: readonly Cell[],
      faces: readonly (readonly Cell[])[],
    ): (readonly [string, string])[] => {
      const kinds = new Set(
        faces
          .flat()
          .map((c) => c.state)
          .filter(
            (s) =>
              !plain(s) &&
              !faces.some((l) => baseOf(l)?.state === s) &&
              !front.some((c) => c.state === s),
          ),
      );
      return [...kinds].flatMap((k) =>
        [...actsOf([front, ...faces])].map((s) => [k, s] as const),
      );
    },
    /** 種別と操作の状態が重なったときの値。操作の状態を先に、なければ種別、どちらもなければ基準の値とする。 */
    meet = (list: readonly Cell[], kind: string, act: string) =>
      (act && exact(list, act)) ||
      (list.find((c) => c.state === kind) ?? baseOf(list));
  const varied = "面の塗りが層を持つ：見える色が場所で変わる";
  /** 面と、透けるときにその下にある面。残りが透けるなら、下地は置いた場所で決まる。 */
  const groundAt = (b: Cell, lower: Cell | undefined) => {
    if (stacked.has(b.id))
      return { own: none, below: undefined, color: none, varied };
    const own = at(must(b.route.at(-1))),
      below = own.alpha < 1 ? lower : undefined;
    // 透けて見える下の面が層を持つときも、見える色は場所で変わる。
    if (below && stacked.has(below.id))
      return { own, below, color: own, varied };
    return {
      own,
      below,
      color: below ? over(own, at(must(below.route.at(-1)))) : own,
      varied: "",
    };
  };
  const clear = (alpha: number) =>
    alpha === 0
      ? "面が塗りなし：置いた場所の面で決まる"
      : "面が透けている：置いた場所の面で決まる";
  /** 同じ種別（文字・図柄）で、前景・面・（透けるときは）下の面の指定も同じか。経路のどこかで同じ場所へ着けば、同じ指定とみなす。 */
  const seen = new Set<string>(),
    mark = (kind: Measure, f: string, b: string, u: string) =>
      [kind, f, b, u].join(" "),
    known = (
      kind: Measure,
      f: readonly string[],
      b: Cell | undefined,
      u: Cell | undefined,
    ) =>
      f.some((x) =>
        (b?.route ?? [""]).some((y) =>
          (u?.route ?? [""]).some((z) => seen.has(mark(kind, x, y, z))),
        ),
      );
  // 部品の面の上に中身として置く役割。面を自身で決める部品を先に数え、同じ面を受け継いだだけの部品は数えない。
  const placed = [...logical.nodes.values()].flatMap((node) =>
    placedIn(node).flatMap((c) => {
      const under = underOf(node, c.back),
        backs = groups.get(key(node, c.back)) ?? [],
        lower = (under && groups.get(key(node, under))) || [];
      return [
        ...[...order([backs, lower])].map(
          (s) => [s, pick(backs, s), pick(lower, s)] as const,
        ),
        ...crossed([], [backs, lower]).map(
          ([k, s]) =>
            [`${k} × ${s}`, meet(backs, k, s), meet(lower, k, s)] as const,
        ),
      ]
        .filter(([s]) => !/Disabled/.test(s))
        .flatMap(([state, b, under]) =>
          b ? [{ node, c, b, state, lower: under }] : [],
        );
    }),
  );
  for (const { node, c, b, state, lower } of placed.sort(
    (x, y) =>
      x.b.route.length - y.b.route.length ||
      x.c.back.split(".").length - y.c.back.split(".").length,
  )) {
    const { color, below, varied } = groundAt(b, lower);
    if (known(c.kind, [c.role], b, below)) continue;
    seen.add(mark(c.kind, c.role, b.id, below?.id ?? ""));
    const front = at(c.role);
    out.push({
      id: `${c.role} ${b.id}`,
      front: c.role,
      back: b.id,
      cell: "",
      place: [c.name, node.owner, node.variant, state]
        .filter((x) => x && x !== "Default")
        .join(" / "),
      kind: c.kind,
      ratio:
        varied || color.alpha < 1 ? null : contrast(over(front, color), color),
      need: limits[c.kind],
      reason: varied || (color.alpha < 1 ? clear(color.alpha) : ""),
    });
  }
  let shared = 0;
  // 部品自身の組を先に数え、構成部位の組が同じ指定かどうかを確かめる。
  for (const [k, cells, ground] of [...groups]
    .filter(([, l]) => must(l[0]).role === "Text")
    .sort(
      ([, a], [, b]) =>
        Number(must(a[0]).origin === "use") -
        Number(must(b[0]).origin === "use"),
    )
    .flatMap(([k, list]) =>
      groundsOf(must(list[0])).map((g) => [k, list, g] as const),
    )) {
    const one = must(cells[0]),
      use = one.origin === "use",
      { face, under, without, outside } = ground;
    const shown = (state: string) => !without || !state.startsWith(without),
      visible = (c: Cell) => shown(c.state),
      backs = (face && groups.get(key(one, face))) || [],
      lower = (under && groups.get(key(one, under))) || [],
      // 行を作る状態は、現れるものだけから選ぶ。値は、現れない基準の状態のものでも、ほかの状態で使われる。
      front = cells.filter(visible),
      faces = [backs, lower].map((l) => l.filter(visible));
    const kind: Measure = one.graphic ? "graphic" : "text",
      need = limits[kind];
    // 意味の種別（成功・期限切れなど）だけで決まる文字は、ホバー・選択でも同じ色のまま、下の面だけが変わる。
    // 面にも同じ意味の値があるときは、標準の代わりにその面と組む。ほかの意味の面とは同時に現れない。
    // 下の面が透けるときは、その下の面だけが持つ状態も評価する。
    const alone = backs.length > 0,
      base = baseOf(cells),
      fixed = alone ? front.filter((c) => !plain(c.state) && c !== base) : [],
      rest = cells.filter((c) => !fixed.includes(c));
    type Put = [string, Cell, Cell | undefined, Cell | undefined];
    const sets: Put[] = [
      ...fixed.flatMap((f): Put[] => {
        const all = ["", ...actsOf(faces)].map(
          (s): Put => [
            f.state + (s ? ` × ${s}` : ""),
            f,
            meet(backs, f.state, s),
            meet(lower, f.state, s),
          ],
        );
        // 面が操作の状態にしかないときは、標準の行を作らない。
        const landed = all.filter(([, , b]) => b);
        return landed.length ? landed : all.slice(0, 1);
      }),
      ...(rest.length ? [...order([cells, backs, lower])] : [])
        .filter((s) => shown(s) && !fixed.some((c) => c.state === s))
        .flatMap((s): Put[] => {
          const f = pick(rest, s);
          return f ? [[s, f, pick(backs, s), pick(lower, s)]] : [];
        }),
      ...(alone ? crossed(front, faces) : []).flatMap(([k, s]): Put[] => {
        const f = meet(rest, k, s);
        return f
          ? [[`${k} × ${s}`, f, meet(backs, k, s), meet(lower, k, s)]]
          : [];
      }),
    ];
    const made = new Set<string>();
    for (const [state, f, b, u] of sets) {
      const land = b && groundAt(b, u),
        same = mark(kind, f.id, b?.id ?? "", land?.below?.id ?? "");
      // 操作の状態が付かない種別の行は、標準の操作の状態を表す。標準で現れない前景は、標準の値の面とは組まない。
      if (
        !shown("Default") &&
        !plain(state) &&
        !state.includes(" × ") &&
        actsOf(faces).size &&
        [b, land?.below].some((c) => c?.state === "Default")
      )
        continue;
      // 不透明な面では、下の面の状態は結果を変えない。
      if (made.has(same)) continue;
      made.add(same);
      if (use && known(kind, b ? f.route : f.route.slice(1), b, land?.below)) {
        shared++;
        continue;
      }
      seen.add(same);
      const place = [one.owner, one.variant, one.part, state]
        .filter(Boolean)
        .join(" / ");
      const put = (ratio: number | null, reason: string, back = b?.id ?? "") =>
        out.push({
          id: `${k} ${state}`,
          front: f.id,
          back,
          cell: f.id,
          place,
          kind,
          ratio,
          need,
          reason,
        });
      if (/Disabled/.test(state)) {
        put(null, "無効の表示：基準の対象外");
        continue;
      }
      if (stacked.has(f.id)) {
        put(null, "前景の塗りが層を持つ：見える色が場所で変わる");
        continue;
      }
      const top = at(must(f.route.at(-1))),
        ground = land?.color;
      if (top.alpha === 0) put(null, "前景が塗りなし");
      else if (!face) put(null, outside || "評価の範囲外：理由の記載がない");
      else if (!ground) put(null, "部品の中に面がない：置いた場所の面で決まる");
      else if (land.varied) put(null, land.varied);
      else if (ground.alpha < 1) put(null, clear(ground.alpha));
      else
        put(
          contrast(over(top, ground), ground),
          "",
          land?.own.alpha === 0 && land.below ? land.below.id : must(b).id,
        );
    }
  }
  for (const c of holds(p)) {
    const reason =
      c.role && c.part !== "Background" ? notText[c.role] : undefined;
    if (reason && at(must(c.route.at(-1))).alpha > 0)
      out.push({
        id: c.id,
        front: c.id,
        back: "",
        cell: c.id,
        place: [c.owner, c.variant, c.part, c.state]
          .filter(Boolean)
          .join(" / "),
        kind: "graphic",
        ratio: null,
        need: limits.graphic,
        reason,
      });
  }
  return {
    pairs: out.sort(
      (a, b) =>
        Number(a.ratio === null) - Number(b.ratio === null) ||
        (a.ratio ?? 0) / a.need - (b.ratio ?? 0) / b.need,
    ),
    shared,
  };
}
/** 別々に決めた同じ色どうしの関係。materials は二つ以上が共通して従う役割、inside は一方が他方の材料になっている組（[材料, 従う側]）。どちらも空なら、互いに独立している。 */
export function kinship(p: Palette, ids: readonly string[]) {
  const under = new Map(
    ids.map((id) => {
      const all = new Set<string>(),
        go = (t: Trail) => {
          for (const n of t.next)
            if ("id" in n) {
              all.add(n.id);
              go(n);
            }
        };
      go(trail(p, id));
      return [id, all] as const;
    }),
  );
  const inside = ids.flatMap((a) =>
      ids.filter((b) => must(under.get(b)).has(a)).map((b) => [a, b] as const),
    ),
    count = new Map<string, number>();
  for (const all of under.values())
    for (const x of all)
      if (!ids.includes(x)) count.set(x, (count.get(x) ?? 0) + 1);
  return {
    inside,
    materials: [...count].filter(([, n]) => n > 1).map(([x]) => x),
  };
}
/** 変更が届く使用箇所。same は参照だけでつながり同じ色になる所、made は途中の式を通して変わる所。 */
export function reachOf(p: Palette, id: string) {
  const all = new Set([id, ...followersOf(p, id)]),
    same = p.cells.filter((c) => c.route.includes(id));
  return {
    same,
    made: p.cells.filter(
      (c) => !c.route.includes(id) && c.route.some((x) => all.has(x)),
    ),
  };
}
/** 決め方の形。式の割合・参照先・不透明化まで比べ、式の中の具体的な色の違いは含めない。 */
export const methodOf = (d: Definition) =>
  [
    d.kind,
    d.alias,
    ...(d.formula
      ? [
          ...d.formula.mix.map((x) =>
            !x || typeof x === "number" ? x : "ref" in x ? x.ref : "色",
          ),
          !!d.formula.opaque,
        ]
      : []),
  ].join(" ");
