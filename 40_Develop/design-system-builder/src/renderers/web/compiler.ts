/**
 * 結合入口。
 *
 * @responsibility 共通の解決結果へ、画面の CSS・描画先・色の表記を足す。Viewer と画面の生成だけが使い、共通の定義・値はここを参照しない。
 * @trace ARCH-000003
 */

import { base, prefix } from "@product/roles";
import { sources } from "@product/sources";
import { type Held, idOf, within } from "../../contracts/attributes.ts";
import { isFormula, type RGBA } from "../../contracts/color.ts";
import { must } from "../../contracts/must.ts";
import { convert, type Fill, flatColor } from "../../contracts/token-types.ts";
import { logical } from "../../registry/logical.ts";
import {
  conditioned,
  situations,
  layeredOf,
  type Open,
  type Resolved,
  resolve,
  thresholds,
} from "../../resolver/resolve.ts";
import {
  cssColor,
  formulaCSS,
  layerable,
  materialVariable,
} from "./bindings.ts";
import { complete } from "./compose.ts";
import { type Connected, type Connection, connect } from "./connect.ts";
import { bindings, stylesheet } from "./stylesheet.ts";

export { resolveTokens } from "../../resolver/resolve.ts";
export { logical };
/** 値を持つ Token と、その描画。local は利用時の個別指定が置き換える局所変数、mark は data 属性、common は部品の根で共通に描く属性。構成部位（input）は利用先が描くため描画先を持たない。 */
export type Entry = Held & {
  target: string;
  cssProperty: string;
  local?: string;
  mark?: string;
  common?: true;
};
function dressed(web: Connected, entries: readonly Held[]): Entry[] {
  const s = web.structure;
  return entries.map((e) => {
    const path = `${e.part}.${e.property}`,
      node = must(s.nodes.get(`${e.owner}.${e.variant}`)),
      slot = must(node.slots.get(path));
    if (e.input || within(node, path))
      return {
        ...e,
        target: "",
        cssProperty: web.at(node, slot).cssProperty,
      };
    const {
      root: _,
      path: _path,
      handed: _handed,
      local,
      ...draw
    } = web.at(node, slot);
    return {
      ...e,
      ...draw,
      ...(local ? { local: local + (e.state ? `-${e.state}` : "") } : {}),
    };
  });
}
/** 部品自身の要素へ描く属性の一件。自身の Token を持たず、参照するだけの場所も含む。 */
export type Face = Pick<
  Entry,
  "owner" | "variant" | "part" | "state" | "origin" | "target"
>;
/** 見本の行（Variant）と列（状態）、状態を付ける要素の元になる一覧。根に共通の属性は、宣言した場所だけに数える。 */
function facesOf(web: Connected): Face[] {
  return [...web.structure.nodes.values()].flatMap((node) =>
    [...node.slots.values()].flatMap(({ path, cells, origin, ...slot }) => {
      if (origin === "use" || within(node, path)) return [];
      const { target, common } = web.at(node, {
        path,
        cells,
        origin,
        ...slot,
      });
      if (
        common &&
        (origin !== "own" || web.by({ path, ...slot }).owner !== node.owner)
      )
        return [];
      return Object.keys(cells).map((state) => ({
        owner: node.owner,
        variant: node.variant,
        part: path.slice(0, path.lastIndexOf(".")),
        state,
        origin,
        target,
      }));
    }),
  );
}
export const connected = connect(logical, complete(logical));
/** 背景のほかには層を描けない。定義とテーマの値が実際に層を渡す場所を、描けないまま残さずに示す。 */
function undrawable(
  r: Resolved,
  web: Connected,
  layered: ReadonlyMap<string, readonly string[]>,
) {
  if (!layered.size) return;
  const wrong: string[] = [];
  for (const node of web.structure.nodes.values())
    for (const slot of node.slots.values()) {
      if (slot.type !== "fill") continue;
      const { cssProperty } = web.at(node, slot);
      if (layerable(cssProperty)) continue;
      for (const state of Object.keys(slot.cells)) {
        const id = idOf(node, slot.path, state),
          on = layered.get(r.near(id));
        if (on)
          wrong.push(
            `${node.owner}.${node.variant} ${slot.path}${state && `（${state}）`} → ${cssProperty}：${on.join("・")}`,
          );
      }
    }
  if (wrong.length)
    throw Error(
      `層のある塗りを描けない場所がある（一色の塗りだけを描ける）\n${wrong.join("\n")}`,
    );
}
/** 塗りが持つ層の数の最大。 */
const deepest = (
  r: Resolved,
  layered: ReadonlyMap<string, readonly string[]>,
): number =>
  Math.max(
    0,
    ...[...layered].flatMap(([id, on]) =>
      on.flatMap((at) => {
        const [brand = "", theme = ""] = at.split("/");
        return situations.map(
          (c) =>
            (must(conditioned(r, { brand, theme }, c)[id]).$value as Fill)
              .length,
        );
      }),
    ),
  );
/** 値を決める式の CSS。層のある塗りは、層と色の点の順に並べる。 */
const expressionsOf = (open: Open): Record<string, string | string[]> =>
  Object.fromEntries(
    Object.entries(open).flatMap(([id, t]) => {
      const list: string[] = [];
      convert(
        t.$type,
        t.$value,
        (r) => `{${r.id}}`,
        (_, v) => {
          // 面との対比で割合を決める式は CSS の式で表せない。値は解決した成分で書く。
          if (isFormula(v) && !v.against) list.push(formulaCSS(v));
          return v;
        },
      );
      return list.length
        ? [[id, flatColor(t.$value) === undefined ? list : must(list[0])]]
        : [];
    }),
  );
export function compile(
  load?: Parameters<typeof resolve>[0],
  links?: readonly Connection[],
  roles?: Parameters<typeof resolve>[2],
) {
  const r = resolve(load, undefined, roles),
    web = links ? connect(logical, links) : connected;
  const layered = layeredOf(r),
    has = (id: string) => layered.has(id);
  undrawable(r, web, layered);
  const { entries, brands, semantic, ...rest } = r;
  return {
    ...rest,
    narrowWidth: thresholds.narrow.maxWidth,
    entries: dressed(web, entries),
    faces: facesOf(web),
    css: stylesheet(
      r,
      bindings(web, r.near, has, deepest(r, layered)),
      has,
      { canvas: prefix + base.canvas, styles: sources.styles },
      web.drawn.some((x) => x.cssProperty === materialVariable),
    ),
    /** 一色で決まらない塗り → ブランド・テーマ。 */
    layered: Object.fromEntries(layered),
    brands: Object.fromEntries(
      Object.entries(brands).map(
        ([
          id,
          { family, reason, files: _files, themeFiles: _themes, ...asset },
        ]) => [
          id,
          {
            ...asset,
            mark: cssColor(must(r.marks[id]).$value as RGBA),
            family,
            reason,
          },
        ],
      ),
    ),
    semantic: Object.fromEntries(
      Object.entries(semantic).map(([b, m]) => [
        b,
        Object.fromEntries(
          Object.entries(m).map(([t, { open, ...x }]) => [
            t,
            {
              ...x,
              expressions: expressionsOf(open),
              // 層と色の点ごとの参照。一色の塗りは links と formulas で足りる。
              open: Object.fromEntries(
                Object.entries(open).filter(
                  ([, v]) =>
                    v.$type === "fill" && flatColor(v.$value) === undefined,
                ),
              ),
            },
          ]),
        ),
      ]),
    ),
  };
}
