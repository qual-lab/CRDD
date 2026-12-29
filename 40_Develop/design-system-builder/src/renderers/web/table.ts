/**
 * 公開属性の描き方（局所変数・data 属性）の対応表。
 *
 * @responsibility 公開契約（@product/appearance）とは別のファイルにし、接続だけを変えたときに公開契約が変わらないようにする。
 * @trace ARCH-000003
 */

import { prefix } from "@product/roles";
import {
  declaredAt,
  idOf,
  type Slot,
  within,
} from "../../contracts/attributes.ts";
import { isColor, type RGBA, rgb } from "../../contracts/color.ts";
import { environmentKey } from "../../contracts/environment.ts";
import { must } from "../../contracts/must.ts";
import { rootPart } from "../../contracts/root.ts";
import type { Property } from "../../contracts/style-properties.ts";
import type { Fill, Size, Token } from "../../contracts/token-types.ts";
import { conditioned, type Resolved } from "../../resolver/resolve.ts";
import {
  common,
  layerable,
  restingCSS,
  transforms,
  valueCSS,
} from "./bindings.ts";
import { connected } from "./compiler.ts";
import { stylesReadBy } from "./compose.ts";
import type { Connected } from "./connect.ts";
import { layeredLocals } from "./stylesheet.ts";

/** 部品の根へ、CSS の性質のまま描く属性か。大きさ・置き方・変形は、根の共通の処理が合わせて描く。 */
const rooted = ({ path, property }: Slot) =>
  !transforms[property] &&
  !common(path.slice(0, path.lastIndexOf(".")), property) &&
  !(
    path.startsWith(`${rootPart}.`) &&
    /^(Min|Max)?(Width|Height)(Mode)?$/.test(property)
  );
type Solved = Pick<Resolved, "semantic" | "near" | "conditions">;
/** 標準の値が、どれかのブランド・テーマ・条件で、何も描かない値と違うか。条件で変わりうる値は、違うものとして扱う。 */
function drawsBy(r: Solved) {
  const sets = Object.values(r.semantic).flatMap((t) => Object.values(t)),
    conditional = new Set(Object.values(r.conditions).flatMap(Object.keys)),
    seen = new Map<string, boolean>();
  const varies = (id: string): boolean => {
    const known = seen.get(id);
    if (known !== undefined) return known;
    seen.set(id, false);
    const yes =
      conditional.has(id) || sets.some((m) => m.links[id]?.some(varies));
    seen.set(id, yes);
    return yes;
  };
  return (id: string, property: Property): boolean =>
    varies(id) ||
    sets.some(({ usage, tokens }) => {
      const t = usage[id] ?? tokens[id];
      return (
        t && valueCSS(t.$type, t.$value, property) !== restingCSS(property)
      );
    });
}
/** 指定がなくても標準が根へ描くもの。moving は状態を持つ変形がある 部品.Variant、standing は根に共通の描き方で描く属性（状態があれば末尾に付ける）。
 *  宣言した場所の標準が何も描かない値なら、受け取った部品の根にも出さない。途中の定義やテーマが決めた値は、何も描かない値と同じでも、決めた値として出す。 */
export function standardsOf(
  r: Solved,
  web: Connected = connected,
): { moving: string[]; standing: Record<string, string[]> } {
  const s = web.structure;
  const moving: string[] = [],
    standing: Record<string, string[]> = {},
    draws = drawsBy(r);
  for (const node of s.nodes.values()) {
    const ref = `${node.owner}.${node.variant}`;
    for (const x of node.slots.values()) {
      if (within(node, x.path)) continue;
      const own = web.at(node, x),
        { path } = own,
        // 根に置いた部品が描く属性は、値をその部品へ渡して描かせる。
        { local, mark } = own.handed
          ? { local: undefined, mark: undefined }
          : own;
      if (mark || (local && !transforms[x.property])) continue;
      const shown = Object.keys(x.cells).filter((state) => {
        const id = r.near(idOf(node, x.path, state));
        return (
          (!local && id !== r.near(declaredAt(s, web.by(x), path, state))) ||
          draws(id, x.property)
        );
      });
      if (!shown.length) continue;
      if (local) {
        if (!moving.includes(ref)) moving.push(ref);
        continue;
      }
      standing[ref] = [
        ...(standing[ref] ?? []),
        ...shown.map((state) => (state ? `${x.path}.${state}` : x.path)),
      ];
    }
  }
  return { moving, standing };
}
/** 計算が読む値。寸法は px の数、一色の塗りは #RRGGBB、塗りなしは None。 */
type Amount = number | string;
const hex = (c: RGBA): string =>
  `#${rgb(c)
    .map((v) => Math.round(v).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
function flat(v: RGBA | Fill): Amount | undefined {
  if (isColor(v)) return v.alpha ? hex(v) : "None";
  const [layer] = v as Fill;
  return !layer
    ? "None"
    : v.length === 1 && layer.kind === "solid" && isColor(layer.color)
      ? flat(layer.color)
      : undefined;
}
/** 算出値と処理が読む値。論理 ID → 数（寸法は px）か色。テーマで違うときは brand/theme ごと。
 *  own は部品が読む自身の属性で、数に決まらなければ止める。共通の寸法は、置いた側の指定を数にするために持つ。 */
export function measuresOf(
  r: Resolved,
  web: Connected = connected,
): Readonly<Record<string, Amount | Readonly<Record<string, Amount>>>> {
  const own = new Set<string>(),
    named = new Set<string>();
  for (const d of web.structure.definitions)
    for (const path of stylesReadBy(d))
      for (const v of d.variants ?? ["Primary"]) {
        const node = web.structure.nodes.get(`${d.owner}.${v}`);
        if (!node?.slots.has(path)) continue;
        own.add(idOf(node, path));
        named.add(must(path.split(".").at(-1)));
      }
  if (!own.size) return {};
  const colored = named.has("Fill");
  const environments = Object.entries(r.semantic).flatMap(([brand, themes]) =>
      Object.keys(themes).map((theme) => ({ brand, theme })),
    ),
    held = environments.map((e) =>
      [{}, { narrow: true }, { coarse: true }].map((c) => conditioned(r, e, c)),
    ),
    amount = (t: Token | undefined): Amount | undefined => {
      const v = t?.$value;
      if (colored && (t?.$type === "color" || t?.$type === "fill"))
        return flat(t.$type === "color" ? (v as RGBA) : (v as Fill));
      if (t?.$type === "number") return v as number;
      const size = v as Size | undefined;
      return t?.$type === "dimension" && size?.unit === "px"
        ? size.value
        : undefined;
    },
    // 置いた側は、共通の値か、自身の同じ属性を渡す。
    shared = Object.keys(must(must(held[0])[0])).filter(
      (id) => id.startsWith(prefix) || named.has(must(id.split(".").at(-1))),
    ),
    out: Record<string, Amount | Record<string, Amount>> = {};
  for (const id of new Set([...own, ...shared])) {
    const at = r.near(id),
      list = held.map((sets) => sets.map((x) => amount(x[at])));
    if (
      list.some(([x, ...rest]) => x === undefined || rest.some((y) => y !== x))
    ) {
      if (own.has(id))
        throw Error(
          `計算で読む属性は、幅や入力方式で変わらない px の寸法・数・一色の塗りにする ${id}`,
        );
      continue;
    }
    const all = list.map(([x]) => must(x));
    out[id] = all.every((x) => x === all[0])
      ? must(all[0])
      : Object.fromEntries(
          environments.map((e, i) => [environmentKey(e), must(all[i])]),
        );
  }
  return out;
}
export function drawing(
  web: Connected = connected,
  layered: Readonly<Record<string, readonly string[]>> = {},
  { moving, standing }: ReturnType<typeof standardsOf> = {
    moving: [],
    standing: {},
  },
  measures: ReturnType<typeof measuresOf> = {},
): string {
  const s = web.structure;
  const table: Record<string, Record<string, Record<string, string>>> = {};
  for (const node of s.nodes.values()) {
    const list = [...node.slots.values()]
      .filter((x) => !within(node, x.path))
      .flatMap((x) => {
        const d = web.at(node, x);
        if (d.handed) return [];
        const name = d.mark ?? d.local ?? (rooted(x) ? d.cssProperty : "");
        return name ? [[x.path, name]] : [];
      });
    if (list.length)
      // biome-ignore lint/suspicious/noAssignInExpressions: なければ作って、そのまま使う
      (table[node.owner] ??= {})[node.variant] = Object.fromEntries(list);
  }
  // 層を描ける局所変数。1 は、標準の値が層を持つことのある場所。
  const kept = layeredLocals(web, (id) => Object.hasOwn(layered, id)),
    stacks = Object.fromEntries(
      web.drawn.flatMap((x) =>
        layerable(x.cssProperty)
          ? x.list.map((v) => {
              const name = web.local(x.owner, v, x.path, "");
              return [name, kept.has(name) ? 1 : 0] as const;
            })
          : [],
      ),
    );
  return (
    "// 生成物。定義から design-system-builder が作る。手で変更しない。\n/** 所有者 → Variant → 部位.属性 → 局所変数（--）か data 属性（data-）か、部品の根へそのまま描く CSS の性質。ここにない公開属性は、部品の根で共通に描く。 */\nexport const drawing:unknown=" +
    JSON.stringify(table) +
    "\n/** 背景として層を描ける局所変数。1 は、標準の値が層を持つことのある場所。ここにない塗りは一色だけを描く。 */\nexport const stacks:Readonly<Record<string,0|1>>=" +
    JSON.stringify(stacks) +
    "\n/** 一色で決まらない塗り → ブランド・テーマ（brand/theme）。 */\nexport const layered:Readonly<Record<string,readonly string[]>>=" +
    JSON.stringify(layered) +
    "\n/** 標準で変形する 部品.Variant。 */\nexport const moving:readonly string[]=" +
    JSON.stringify(moving) +
    "\n/** 部品.Variant → 指定がなくても標準が部品の根へ描く、根に共通の属性。ここにない属性は、指定したときだけ描く。 */\nexport const standing:Readonly<Record<string,readonly string[]>>=" +
    JSON.stringify(standing) +
    "\n/** 計算が読む値。論理 ID → 数（寸法は px）か色（#RRGGBB）。テーマで違うときは brand/theme ごと。 */\nexport const measures:Readonly<Record<string,number|string|Readonly<Record<string,number|string>>>>=" +
    JSON.stringify(measures) +
    "\n"
  );
}
