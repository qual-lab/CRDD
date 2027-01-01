/**
 * 定義から、部品・UI・画面・図柄の利用関係を集める。
 *
 * @responsibility 関係は定義の構成から求め、手で書いた一覧を持たない。描画と見本は読まない。版・循環・参照の向きの食い違いは、ID とファイルを示して止める。
 * @trace ARCH-000003
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Definition } from "../contracts/attributes.ts";
import {
  type Interface,
  interfaceOf,
  promisesOf,
} from "../contracts/interface.ts";
import { must } from "../contracts/must.ts";
import {
  entriesOf,
  type IconUse,
  iconType,
  type Placement,
  type Plan,
  plan,
} from "../contracts/placement.ts";
import {
  acyclic,
  type Linked,
  placedRelations,
  type Relation,
  reachOf,
  relationsOf,
} from "../contracts/relations.ts";
import { type Inputs, shapeOf, specOf } from "../contracts/shape.ts";
import { valuesFrom } from "./authored.ts";
import type { Part, Product, UI } from "./collect.ts";
import { compositionsOf, placeable, viewsOf } from "./compositions.ts";
import {
  type DesignDocument,
  partDocument,
  screenDocument,
} from "./document.ts";
type PartRecord = {
  part: Part;
  revision: number;
  assetVersion: string;
  state: string;
  relations: readonly Linked[];
  /** 使う部品。同じ部品は一度だけ。 */
  components: readonly string[];
  /** 構成の配置。 */
  structure: readonly Placement[];
  /** 公開 Interface。入口の名前ごと。 */
  contract: Interface;
  /** 定義が指定する図柄。 */
  icons: readonly IconUse[];
  document: DesignDocument;
};
/** UI・画面から一つの部品へ届く経路。直接と間接（直接置くもののうち、どれを経るか）を分け、同じ利用者を二つに数えない。 */
export type Route = {
  /** その場に置く。 */
  direct: boolean;
  /** 直接置く部品・画面・UI のうち、中にこの部品を置くもの。 */
  through: readonly string[];
  /** 間に挟む画面・UI の道筋。最後の画面・UI が、この部品を直接か間接に置く。 */
  paths: readonly (readonly string[])[];
};
/** 構成を持つ UI と画面。parts は、その場に置く部品だけで、置いた画面の中の部品を含まない。 */
export type ViewRecord = {
  id: string;
  kind: "ui" | "screen";
  /** 所属する UI。 */
  owner: string;
  name: string;
  relations: readonly Linked[];
  parts: readonly string[];
  /** その場に置く画面と UI。 */
  views: readonly string[];
  routes: Readonly<Record<string, Route>>;
  /** これを置く UI・画面への経路。構成から逆引きする。 */
  placed: readonly Upward[];
  structure: readonly Placement[];
  /** 公開 Interface。 */
  contract: Interface;
  icons: readonly IconUse[];
};
/** 置く側から、この画面・UI までの経路。places は、置く側から順の、配置の名前と条件。同じ親の別の配置は、別の経路になる。 */
export type Upward = {
  from: string;
  places: readonly { in: string; at: string; when?: string; each?: string }[];
};
export type ScreenRecord = ViewRecord & {
  dir: string;
  revision: number;
  assetVersion: string;
  state: string;
  document: DesignDocument;
};
export type Usage = {
  parts: readonly PartRecord[];
  /** この UI に所属する画面と、構成が置いた、別の UI に所属する画面。 */
  screens: readonly ScreenRecord[];
  /** 範囲にある、構成を持つ UI と画面のすべて。所属する画面を含む。 */
  views: readonly ViewRecord[];
  /** 構成を持つ定義の ID → 検査を終えた配置。 */
  plans: ReadonlyMap<string, Plan>;
};
export function capture(
  source: string,
  pattern: RegExp,
  where: string,
): string {
  const found = [...source.matchAll(pattern)];
  if (found.length !== 1 || !found[0]?.[1])
    throw Error(`定義の欠落・重複 ${where} ${pattern.source}`);
  return found[0][1].trim();
}
export const nameOf = (ui: UI): string =>
  capture(
    readFileSync(join(ui.dir, "ui_definition.md"), "utf8"),
    /^# UI-\d{6} (.+)$/gm,
    `${ui.id}/ui_definition.md`,
  );
/** 公開入力の標準値で選ぶ図柄。 */
const usualIcons = (name: string, inputs: Inputs | undefined): IconUse[] =>
  Object.entries(inputs ?? {}).flatMap(([k, x]) => {
    const s = specOf(x),
      usual = s.default;
    return typeof usual === "string" &&
      shapeOf(s.type).any.some((t) => t.name === iconType)
      ? [{ key: usual, at: k, to: name, either: true }]
      : [];
  });
/** 定義書の一覧。版・状態は、部品と画面で同じ書き方をする。 */
const headOf = (md: string, where: string) => {
  const get = (p: RegExp) => capture(md, p, where);
  return {
    revision: Number(get(/^- 定義版: ([1-9]\d*)\r?$/gm)),
    assetVersion: get(/^- 対象資産版: `([\w.-]+)`\r?$/gm),
    state: get(/^- 状態: (.+)$/gm),
  };
};
const unique = <T>(list: readonly T[]): T[] => [...new Set(list)];
/** 直接置くものから、届くすべての部品への経路。viewed は、画面・UI の ID か。 */
function routesOf(
  own: readonly Relation[],
  of: (owner: string) => readonly Relation[],
  id: (key: string) => string,
  viewed: (id: string) => boolean,
): Record<string, Route> {
  const direct = unique(own.map((r) => id(r.to))),
    far = reachOf(own, of, (x) => viewed(id(x))).map((r) => ({
      ...r,
      to: id(r.to),
      via: r.via.map(id),
    }));
  return Object.fromEntries(
    unique([...direct, ...far.map((r) => r.to)])
      .filter((to) => !viewed(to))
      .map((to) => {
        const list = far.filter((r) => r.to === to);
        return [
          to,
          {
            direct: direct.includes(to),
            through: unique(list.map((r) => must(r.via[0]))),
            paths: list.flatMap((r) =>
              r.via.some(viewed) ? [r.via.filter(viewed)] : [],
            ),
          },
        ];
      }),
  );
}
/** 画面・UI を置く側を、起点までさかのぼる。循環は、先に止めてある。 */
function upwardOf(
  id: string,
  laid: ReadonlyMap<string, readonly Placement[]>,
): readonly Upward[] {
  return [...laid].flatMap(([from, list]) =>
    list.flatMap((p): Upward[] => {
      if (p.of !== id) return [];
      const at = {
        in: from,
        at: p.id,
        ...(p.when ? { when: p.when } : {}),
        ...(p.each ? { each: p.each } : {}),
      };
      return [
        { from, places: [at] },
        ...upwardOf(from, laid).map((u) => ({
          from: u.from,
          places: [...u.places, at],
        })),
      ];
    }),
  );
}
export function usageOf(
  product: Product,
  definitions: readonly Definition[],
): Usage {
  const near = entriesOf(definitions),
    entry = placeable(product, definitions),
    laidOut = viewsOf(product),
    viewIds = new Set(laidOut.map((v) => v.id)),
    idOf = new Map([
      ...product.parts.map((p) => [p.key, p.id] as const),
      ...laidOut.map((v) => [v.subject.name, v.id] as const),
    ]),
    id = (key: string) => must(idOf.get(key)),
    plans = new Map(
      compositionsOf(product, definitions).map((c) => [
        c.id,
        // 部品は、画面と UI を置けない。
        plan(c.subject, c.kind === "part" ? near : entry),
      ]),
    ),
    placements = new Map([...plans].map(([k, p]) => [k, p.placements])),
    by = new Map([
      ...definitions.map(
        (d) =>
          [
            d.owner,
            relationsOf(d, entry, placements.get(id(d.owner))),
          ] as const,
      ),
      ...laidOut.map(
        (v) =>
          [
            v.subject.name,
            placedRelations(v.id, must(placements.get(v.id)), entry),
          ] as const,
      ),
    ]),
    of = (owner: string) => must(by.get(owner)),
    used = (list: readonly Relation[]): Linked[] =>
      list.map(({ to, ...r }) => ({ id: id(to), ...r }));
  // 配置・継承のほか、型だけの取り込みでも、共通の部品は製品の部品を参照しない。
  for (const { id: from, key, dir } of product.parts) {
    if (!from.startsWith("CMP")) continue;
    const typed = valuesFrom(
        readFileSync(join(dir, "definition.ts"), "utf8"),
      ).types.flatMap((x) => /^@ui\/\w+\/(\w+)$/.exec(x)?.[1] ?? []),
      wrong = [...of(key).map((r) => r.to), ...typed].find((to) =>
        product.parts.some((p) => p.key === to && p.id.startsWith("UDC")),
      );
    if (wrong)
      throw Error(`共通の部品から製品の部品への参照 ${from} → ${id(wrong)}`);
  }
  acyclic([...by.keys()], of, id);
  const contracts = new Map(definitions.map((d) => [d.owner, promisesOf(d)]));
  const defined = new Map(definitions.map((d) => [d.owner, d]));
  const parts = product.parts.map((part): PartRecord => {
    const where = `${part.id}/component_definition.md`,
      md = readFileSync(join(part.dir, "component_definition.md"), "utf8"),
      own = must(defined.get(part.key));
    if (
      !md.startsWith(`# ${part.id} `) ||
      !md.includes(`- ${part.id.slice(0, 3)} ID: \`${part.id}\``)
    )
      throw Error(`ID の不一致 ${where}`);
    // 構成の一覧は定義から作る。定義書に手で書くと、二つの正本になる。
    const listed =
      /^- \[(?:CMP|UDC)-\d{6}\]\([^)]*component_definition\.md\) 第\d+版\r?$/m.exec(
        md,
      );
    if (listed)
      throw Error(
        `構成部品の一覧は定義から作る（定義書に書かない） ${where} ${listed[0].trim()}`,
      );
    const marked = /^- (?:素材キー|描画部品): .+$/m.exec(md);
    if (marked)
      throw Error(
        `図柄の一覧は実際の参照から作る（定義書に書かない） ${where} ${marked[0].trim()}`,
      );
    const relations = used(of(part.key));
    return {
      part,
      ...headOf(md, where),
      relations,
      components: unique(relations.map((r) => r.id)),
      contract: must(contracts.get(part.key)),
      structure: must(placements.get(part.id)),
      icons: [
        ...must(plans.get(part.id)).icons,
        ...usualIcons(part.key, own.inputs),
      ],
      document: partDocument(part.dir),
    };
  });
  const below = new Map(
      [...placements].flatMap(([k, list]) =>
        viewIds.has(k) ? [[k, list] as const] : [],
      ),
    ),
    uis = [...product.chain, ...product.beside.owners];
  const views = laidOut.map((v): ViewRecord => {
    const own = of(v.subject.name),
      all = unique(own.map((r) => id(r.to))),
      s = [...product.screens, ...product.beside.screens].find(
        (x) => x.id === v.id,
      );
    return {
      id: v.id,
      kind: s ? "screen" : "ui",
      owner: s?.ui ?? v.id,
      name: s
        ? `${v.id} ${screenDocument(v.dir).name}`
        : `${v.id} ${nameOf(must(uis.find((u) => u.id === v.id)))}`,
      relations: used(own),
      parts: all.filter((x) => !viewIds.has(x)),
      views: all.filter((x) => viewIds.has(x)),
      routes: routesOf(own, of, id, (x) => viewIds.has(x)),
      placed: upwardOf(v.id, below),
      structure: must(placements.get(v.id)),
      contract: interfaceOf(v.subject.inputs, v.subject.methods),
      icons: [
        ...must(plans.get(v.id)).icons,
        ...usualIcons(v.subject.name, v.subject.inputs),
      ],
    };
  });
  const screens = [...product.screens, ...product.beside.screens].map(
    ({ id: own, dir }): ScreenRecord => {
      const where = `${own}/screen_definition.md`,
        md = readFileSync(join(dir, "screen_definition.md"), "utf8");
      if (!md.includes(`- SCR ID: \`${own}\``))
        throw Error(`ID の不一致 ${where}`);
      return {
        ...must(views.find((v) => v.id === own)),
        dir,
        ...headOf(md, where),
        document: screenDocument(dir),
      };
    },
  );
  return {
    parts,
    screens,
    views,
    plans,
  };
}
/** 一つの定義を使う部品と画面。間に別の部品を挟むものも含む。 */
export function reaching(usage: Usage, id: string): readonly string[] {
  const found = new Set([id]);
  for (const x of found)
    for (const p of usage.parts)
      if (p.components.includes(x)) found.add(p.part.id);
  return [
    ...found,
    ...usage.views.flatMap((v) =>
      [...found].some((x) => v.routes[x]) ||
      usage.views.some(
        (x) => x.id === id && x.placed.some((u) => u.from === v.id),
      )
        ? [v.id]
        : [],
    ),
  ].filter((x) => x !== id);
}
