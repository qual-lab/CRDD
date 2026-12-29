/**
 * ID ごとのフォルダーから、UI・部品・画面の所有と利用を集める。
 *
 * @responsibility ID・製品名・部品の一覧は、ここにも、ほかの Builder のコードにも書かない。描画と見本の有無は調べない。
 * @trace ARCH-000003
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type {
  Definition as Authored,
  ScreenDefinition as ScreenAuthored,
  UIDefinition as UIAuthored,
} from "../contracts/authoring.ts";
import type { Message } from "../contracts/messages.ts";
import { must } from "../contracts/must.ts";
import { normalizeScreen, normalizeUI } from "../contracts/normalize.ts";
import { checkScreen, type ScreenDefinition } from "../contracts/screen.ts";
import { checkUI, type UIDefinition } from "../contracts/ui.ts";
import { checkAuthored } from "./authored.ts";
import { spread } from "./messages.ts";
export type Part = {
  id: string;
  key: string;
  ui: string;
  namespace: string;
  dir: string;
};
export type UI = {
  id: string;
  namespace: string;
  inherits?: string;
  dir: string;
  definition: UIDefinition;
};
export type Screen = {
  id: string;
  ui: string;
  dir: string;
  definition: ScreenDefinition;
};
/** 一つの製品の範囲。chain は継承元から自分への順で、parts は継承元の部品を含む。screens は、この UI に所属する画面。 */
export type Product = {
  ui: UI;
  chain: readonly UI[];
  parts: readonly Part[];
  screens: readonly Screen[];
  /** 範囲の UI と画面が書いた Message。 */
  messages: readonly Message[];
  beside: Beside;
  /** 所属する画面を置く、ほかの製品の UI。画面の ID → UI の ID。表示は、その製品のページが持つ。 */
  placers: Readonly<Record<string, readonly string[]>>;
};
/** 継承の外から、構成が ID で置いた UI と画面。所属する UI の全体は取り込まない。それらが置く部品は、製品の範囲の部品（parts）に加える。 */
export type Beside = {
  uis: readonly UI[];
  screens: readonly Screen[];
  /** それらと、加えた部品の所属先。 */
  owners: readonly UI[];
};
export type Collection = {
  root: string;
  uis: readonly UI[];
  parts: readonly Part[];
  screens: readonly Screen[];
  /** UI と画面が書いた Message のすべて。 */
  messages: readonly Message[];
  retired: Readonly<Record<string, readonly string[]>>;
};
export const json = <T = Record<string, unknown>>(file: string): T => {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch (e) {
    throw Error(`JSON を読めない ${file}：${(e as Error).message}`, {
      cause: e,
    });
  }
};
// 定義は、定義用の公開入口だけを読む。製品ごとの参照の名前は、集めた後に決まる。
const entry = pathToFileURL(
  join(import.meta.dirname, "../contracts/index.ts"),
).href;
registerHooks({
  resolve: (name, context, next) =>
    name === "@crdd/design"
      ? { url: entry, shortCircuit: true }
      : next(name, context),
});
const load = createRequire(import.meta.url);
/** 定義（definition.ts）の既定の公開。 */
export const definitionOf = (file: string): unknown => {
  try {
    return (load(file) as { default?: unknown }).default;
  } catch (e) {
    throw Error(`定義を読めない ${file}：${(e as Error).message}`, {
      cause: e,
    });
  }
};
/** 対象のリポジトリの、定義のフォルダー。 */
export function definitionsOf(root: string): string {
  const own = join(root, "04_UI/Definitions");
  if (!existsSync(own)) throw Error(`定義のフォルダーがない ${own}`);
  return own;
}
/** 対象の定義を読む。継承元の共通の UI が対象になければ、取り込んだ CRDD（対象リポジトリの 00_CRDD）の共通の UI と部品だけを足す。両方にある ID は、どちらを使うか決まらないため誤りとする。 */
export function collect(root: string): Collection {
  const own = gather(root),
    baseline = resolve(root, "../../00_CRDD/04_UI/Definitions"),
    absent = own.uis.some(
      (u) => u.inherits && !own.uis.some((x) => x.id === u.inherits),
    );
  if (!absent || !existsSync(baseline)) return check(own);
  const base = gather(baseline),
    uis = base.uis.filter((u) => u.inherits === undefined),
    parts = base.parts.filter((p) => uis.some((u) => u.id === p.ui)),
    ids = new Set([
      ...[...own.uis, ...own.parts].map((x) => x.id),
      ...Object.keys(own.retired),
    ]);
  for (const x of [...uis, ...parts])
    if (ids.has(x.id))
      throw Error(`同じ ID が対象と取り込んだ CRDD の両方にある ${x.id}`);
  return check({
    ...own,
    uis: [...own.uis, ...uis],
    parts: [...parts, ...own.parts],
  });
}
/** 一つの定義フォルダーを読む。Visual Design に参加しない UI（definition.ts がない）は対象にしない。 */
function gather(root: string): Collection {
  const uis: UI[] = [],
    parts: Part[] = [],
    screens: Screen[] = [],
    retired: Record<string, string[]> = {};
  for (const id of readdirSync(root).sort()) {
    const dir = join(root, id),
      kind = /^(UI|SCR|CMP|UDC|PAT)-\d{6}$/.exec(id)?.[1];
    if (kind && kind !== "PAT") checkAuthored(dir);
    if (kind === "UI") {
      const file = join(dir, "definition.ts");
      if (!existsSync(file)) continue;
      const definition = checkUI(
        normalizeUI(definitionOf(file) as UIAuthored, file),
        id,
        file,
      );
      uis.push({
        id,
        namespace: definition.namespace,
        dir,
        definition,
        ...(definition.inherits === undefined
          ? {}
          : { inherits: definition.inherits }),
      });
    } else if (kind === "SCR") {
      const file = join(dir, "screen_definition.md"),
        old = join(dir, "screen_definition.html");
      if (existsSync(old))
        throw Error(
          `画面の定義書は screen_definition.md に書く（閲覧の HTML は生成する） ${old}`,
        );
      if (!existsSync(file)) continue;
      const ui = /^- 所属: \[?(UI-\d{6})/m.exec(
        readFileSync(file, "utf8"),
      )?.[1];
      if (!ui) throw Error(`所属がない ${file}`);
      const at = join(dir, "definition.ts");
      if (!existsSync(at)) throw Error(`画面の定義がない ${at}`);
      screens.push({
        id,
        ui,
        dir,
        definition: checkScreen(
          normalizeScreen(definitionOf(at) as ScreenAuthored, at),
          id,
          at,
        ),
      });
    } else if (!kind) {
      if (/^(?:UI|SCR|CMP|UDC|PAT)-/.test(id))
        throw Error(`ID の書き方が不正 ${dir}`);
    } else {
      const file = ["component_definition.md", "pattern_definition.md"]
        .map((f) => join(dir, f))
        .find((f) => existsSync(f));
      if (!file) throw Error(`定義書がない ${dir}`);
      const md = readFileSync(file, "utf8");
      if (/^- 状態: 廃止・移行済み/m.test(md)) {
        retired[id] = [
          ...new Set(
            /^- 後継: (.*)$/m.exec(md)?.[1]?.match(/(?:CMP|UDC|PAT)-\d{6}/g) ??
              [],
          ),
        ];
        continue;
      }
      if (kind === "PAT") throw Error(`PAT は現役の区分ではない ${file}`);
      const key = /^- 技術キー: `Components\/([A-Z][A-Za-z0-9]*)`/m.exec(
          md,
        )?.[1],
        ui = /^- 所属: \[?(UI-\d{6})/m.exec(md)?.[1];
      if (!key) throw Error(`技術キーがない ${file}`);
      if (!ui) throw Error(`所属がない ${file}`);
      parts.push({
        id,
        key,
        ui,
        namespace: "",
        dir,
      });
    }
  }
  return { root, uis, parts, screens, messages: [], retired };
}
function check(c: Collection): Collection {
  const byId = new Map(c.uis.map((u) => [u.id, u])),
    names = new Map<string, string>();
  for (const u of c.uis) {
    if (names.has(u.namespace))
      throw Error(
        "名前空間の重複 " +
          u.namespace +
          "：" +
          names.get(u.namespace) +
          " と " +
          u.id,
      );
    names.set(u.namespace, u.id);
    chainOf(c.uis, u.id);
  }
  const parts = c.parts.map((p) => {
    const ui = byId.get(p.ui);
    if (!ui) throw Error(`所属先の UI がない ${p.id} → ${p.ui}`);
    if (p.id.startsWith("CMP") === (ui.inherits !== undefined))
      throw Error(
        "所属の区分が違う " +
          p.id +
          " → " +
          p.ui +
          "（CMP は継承元のない共通の UI、UDC は製品の UI に属する）",
      );
    return { ...p, namespace: ui.namespace };
  });
  for (const s of c.screens)
    if (!byId.has(s.ui)) throw Error(`所属先の UI がない ${s.id} → ${s.ui}`);
  for (const id of Object.keys(c.retired)) successor(c.retired, parts, [id]);
  return spread({ ...c, parts });
}
/** 後継の後継をすべてたどり、現役の部品か「なし」に着くことを確かめる。
 *  廃止の記録は生成に使わない。共通の部品が製品の部品へ移った記録では、その製品の定義がこの一式になくても、共通の標準は生成できる（綴りの誤りはリポジトリのリンク検査で見つける）。 */
function successor(
  retired: Readonly<Record<string, readonly string[]>>,
  parts: readonly Part[],
  path: readonly string[],
): void {
  for (const next of must(retired[must(path.at(-1))])) {
    const route = [...path, next];
    if (path.includes(next)) throw Error(`後継の循環 ${route.join(" → ")}`);
    if (Object.hasOwn(retired, next)) {
      successor(retired, parts, route);
      continue;
    }
    if (!next.startsWith("UDC-") && !parts.some((p) => p.id === next))
      throw Error(`後継がない ${route.join(" → ")}`);
  }
}
/** 継承元から自分への順。 */
export function chainOf(uis: readonly UI[], id: string): UI[] {
  const list: UI[] = [];
  for (let at: string | undefined = id; at; ) {
    const ui = uis.find((u) => u.id === at);
    if (!ui)
      throw Error(
        "継承元の UI がない " +
          [id, ...list.map((u) => u.id).reverse(), at].join(" → "),
      );
    if (list.includes(ui))
      throw Error(
        "UI の継承の循環 " +
          [...list.map((u) => u.id).reverse(), at].join(" → "),
      );
    list.unshift(ui);
    at = ui.inherits;
  }
  return list;
}
/** 製品の範囲を取り出す。兄弟の製品の部品・画面は入らない。 */
export function productOf(c: Collection, id: string): Product {
  const chain = chainOf(c.uis, id),
    scope = new Set(chain.map((u) => u.id)),
    parts = c.parts.filter((p) => scope.has(p.ui)),
    screens = c.screens.filter((s) => s.ui === id),
    { more, ...beside } = besideOf(c, chain, screens),
    keys = new Map<string, string>();
  // ほかの製品の画面が使う部品は、その画面の中だけに現れる。この製品の構成から、名前で直に使うことはできない。
  if (more.length) {
    const own: readonly (readonly [string, unknown])[] = [
      ...chain.map((u) => [u.id, u.definition.view?.composition] as const),
      ...screens.map((s) => [s.id, s.definition.composition] as const),
      ...parts.map(
        (p) => [p.id, definitionOf(join(p.dir, "definition.ts"))] as const,
      ),
    ];
    for (const [where, d] of own)
      for (const of of aimed(d)) {
        const far = more.find((p) => p.key === of.split(".")[0]);
        if (far)
          throw Error(
            `ほかの製品の部品は使えない ${where} → ${of}（${far.id}・所属 ${far.ui}）`,
          );
      }
  }
  parts.push(...more);
  for (const p of parts) {
    if (keys.has(p.key))
      throw Error(`技術キーの重複 ${p.key}：${keys.get(p.key)} と ${p.id}`);
    keys.set(p.key, p.id);
  }
  return {
    ui: must(chain.at(-1)),
    chain,
    parts,
    screens,
    messages: c.messages.filter((m) =>
      [...chain, ...beside.uis, ...screens, ...beside.screens].some(
        (x) => x.id === m.owner,
      ),
    ),
    beside,
    placers: placersOf(c, chain, screens),
  };
}
/** 所属する画面へ、ほかの製品の UI の構成が ID でたどり着くか。 */
function placersOf(
  c: Collection,
  chain: readonly UI[],
  own: readonly Screen[],
): Product["placers"] {
  const reached = (from: unknown, seen: Set<string>): ReadonlySet<string> => {
    for (const of of aimed(from)) {
      if (seen.has(of) || !/^(?:UI|SCR)-\d{6}$/.test(of)) continue;
      seen.add(of);
      reached(
        c.uis.find((u) => u.id === of)?.definition.view?.composition ??
          c.screens.find((s) => s.id === of)?.definition.composition,
        seen,
      );
    }
    return seen;
  };
  const others = c.uis
    .filter((u) => !chain.includes(u) && u.definition.view)
    .map((u) => ({
      id: u.id,
      all: reached(u.definition.view?.composition, new Set()),
    }));
  return Object.fromEntries(
    own.flatMap((s) => {
      const list = others.filter((o) => o.all.has(s.id)).map((o) => o.id);
      return list.length ? [[s.id, list]] : [];
    }),
  );
}
/** 定義に書いた、置く先と見た目の継承元。 */
function aimed(v: unknown): readonly string[] {
  if (!v || typeof v !== "object") return [];
  const { of, from } = v as { of?: unknown; from?: unknown };
  return [
    ...[of, from].filter((x) => typeof x === "string"),
    ...Object.values(v).flatMap(aimed),
  ];
}
/** 継承の外の UI と画面を、構成に書いた ID だけからたどる。参照できるのは、同じ共通の UI を受け継ぐ製品の UI と、その画面。 */
function besideOf(
  c: Collection,
  chain: readonly UI[],
  own: readonly Screen[],
): Beside & { more: readonly Part[] } {
  const common = must(chain[0]),
    uis: UI[] = [],
    screens: Screen[] = [],
    more: Part[] = [],
    owners = new Set<UI>(),
    ui = (id: string) => must(c.uis.find((u) => u.id === id)),
    outer = (id: string) => !chain.some((u) => u.id === id);
  /** 継承の外の定義が置く部品。所属先の範囲で名前を引く。 */
  const part = (name: string, home: UI): void => {
    const near = c.parts.filter(
        (p) =>
          outer(p.ui) && chainOf(c.uis, home.id).some((u) => u.id === p.ui),
      ),
      at = (p: Part) => definitionOf(join(p.dir, "definition.ts")) as Authored,
      found = near.find((p) => p.key === name);
    if (!found || more.includes(found)) return;
    more.push(found);
    owners.add(ui(found.ui));
    const { styles, composition } = at(found);
    for (const of of aimed([styles, composition]))
      part(must(of.split(".")[0]), home);
  };
  const walk = (where: string, home: UI, composition: unknown): void => {
    for (const of of aimed(composition)) {
      const kind = /^(UI|SCR)-\d{6}$/.exec(of)?.[1];
      if (!kind) {
        if (outer(home.id)) part(must(of.split(".")[0]), home);
        continue;
      }
      const u = c.uis.find((x) => x.id === of),
        s = c.screens.find((x) => x.id === of),
        to = kind === "UI" ? u : s && ui(s.ui);
      if (!to)
        throw Error(
          `置く${kind === "UI" ? " UI" : "画面"}がない ${where} → ${of}`,
        );
      if (home.inherits === undefined && to !== home)
        throw Error(
          `共通の UI から、製品の UI・画面は置けない ${where} → ${of}`,
        );
      if (
        chainOf(c.uis, to.id)[0] !== common ||
        (to.inherits === undefined && to !== home)
      )
        throw Error(
          `置けない UI・画面 ${where} → ${of}（同じ共通の UI を受け継ぐ製品の UI と、その画面だけを置ける）`,
        );
      if (kind === "UI" && !to.definition.view)
        throw Error(`構成のない UI は置けない ${where} → ${of}`);
      if (!outer(to.id) && (kind === "UI" || own.some((x) => x === s)))
        continue;
      owners.add(to);
      if (s && !screens.includes(s)) {
        screens.push(s);
        walk(s.id, to, s.definition.composition);
      } else if (u && !uis.includes(u)) {
        uis.push(u);
        walk(u.id, u, u.definition.view?.composition);
      }
    }
  };
  for (const u of chain) walk(u.id, u, u.definition.view?.composition);
  for (const s of own) walk(s.id, ui(s.ui), s.definition.composition);
  return { uis, screens, owners: [...owners], more };
}
