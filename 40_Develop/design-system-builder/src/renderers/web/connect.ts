/**
 * 共通の定義と画面（HTML・CSS）の接続。
 *
 * @responsibility 構成から作った接続（compose.ts の complete）を定義と照らし、描画の一覧へ変える。描けない属性・状態・重なりは、部品と場所を示して止める。
 * @trace ARCH-000003
 */

import {
  type Declaration,
  type Declared,
  type Node,
  type Slot,
  type Structure,
  slotAt,
  within,
} from "../../contracts/attributes.ts";
import { must } from "../../contracts/must.ts";
import { adopt } from "./adopt.ts";
import {
  type CssTarget,
  common,
  convertible,
  layerable,
  propertyOf,
  rootable,
  transforms,
  variableName,
} from "./bindings.ts";
import { hasRule } from "./states.ts";

/** Variant によらず同じなら文字列、異なれば Variant ごとに持つ。 */
type PerVariant<T extends string = string> = T | Readonly<Record<string, T>>;
/** 一つの部品の接続。
 *  - roots：各 Variant の根の要素の選択子。継承元に使う Variant も、単独で置ける根を持つ。根で自身の Token を局所変数へ渡し、描画面はその変数を読む。
 *  - parts：部位（または 部位.属性）の描画先の選択子。@root はその Variant の根。大きさ・重なり順・変形・透明度は、描画先を省くと、置き方・動きと同じく、その属性を受け取った部品の根に共通の描き方で描く。
 *  - css：部位.属性の CSS の性質。値と描く場所は実際のブラウザーの試験が確かめる。
 *  - marks：値を data 属性として描画面へ付ける列挙値。 */
export type Connection = {
  owner: string;
  roots: Readonly<Record<string, string>>;
  /** 根を組み込みの要素で描き、受け継いだ属性も自身で描くか。 */
  surface?: true;
  /** ブラウザーの送りの棒を描く部品の、Variant ごとの向き。 */
  bars?: Readonly<Record<string, string>>;
  parts?: Readonly<Record<string, PerVariant>>;
  css?: Readonly<Record<string, CssTarget>>;
  marks?: Readonly<Record<string, `data-${string}`>>;
  /** 部位.属性 → 状態 → 描画先の選択子。構成から作り、状態を示す配置と描く配置が違ってもよい。 */
  states?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** CSS では描かず、計算か、置いた部品へ渡す値だけが読む 部位.属性。 */
  read?: readonly string[];
};
/** 描画の一件。list は、同じ描画先へ描く Variant。 */
export type Drawn = Declaration & {
  target: string;
  cssProperty: CssTarget;
  on?: Readonly<Record<string, string>>;
};
/** 宣言した場所の描画。local は利用時の個別指定が置き換える局所変数、mark は data 属性、common は部品の根で共通に描く属性（標準が何も描かない値なら何も出さない）、path は宣言した部品での経路。 */
export type Draw = {
  path: string;
  target: string;
  cssProperty: CssTarget | "";
  root?: string;
  local?: string;
  mark?: string;
  common?: true;
};
export type Connected = {
  /** 描き方を数えるための構造。根を自身で描く部品が受け継いだ属性は、その部品のものとして数える。 */
  structure: Structure;
  drawn: readonly Drawn[];
  roots: ReadonlyMap<string, Readonly<Record<string, string>>>;
  /** 送りの棒を描く部品と、縦の棒を描く Variant。 */
  bars: readonly { owner: string; variant: string }[];
  local: (
    owner: string,
    variant: string,
    path: string,
    state: string,
  ) => string;
  /** 属性を実際に描く部品と Variant。受け継いだ属性の初期値だけを変えた部品が描く場所を書いていなければ、受け継いだ先が描く。 */
  by: (slot: Pick<Slot, "by" | "path">) => Declared;
  /** node が受け取った属性の描画。handed は、根に置いた部品が同じ場所へ描くため、値をその部品へ渡すこと。 */
  at: (node: Node, slot: Slot) => Draw & { handed?: true };
};
/** 定義に対する接続の過不足・型・重複を確かめ、描画の一覧を作る。誤りは、部品・Variant・部位・属性・状態を示してまとめて知らせる。 */
export function connect(
  given: Structure,
  connections: readonly Connection[],
): Connected {
  const s = adopt(
    given,
    new Set(connections.flatMap((c) => (c.surface ? [c.owner] : []))),
  );
  const wrong: string[] = [],
    by = new Map<string, Connection>();
  for (const c of connections) {
    if (by.has(c.owner)) wrong.push(`接続の重複 ${c.owner}`);
    by.set(c.owner, c);
  }
  const owners = new Map(s.definitions.map((d) => [d.owner, d]));
  for (const d of s.definitions)
    if (!by.has(d.owner) && !s.declared.some((x) => x.owner === d.owner))
      wrong.push(`描画の接続がない ${d.owner}`);
  for (const c of connections) {
    const d = must(owners.get(c.owner));
    // 名前のない根にほかの部品を置き、自身の属性を持たない部品は、描く根を持たない。
    if (d.attributes.length)
      for (const v of d.variants ?? [])
        if (!c.roots[v]) wrong.push(`根の接続がない ${c.owner} / ${v}`);
  }
  const pick = (
    value: PerVariant | undefined,
    variant: string,
  ): string | undefined =>
    typeof value === "string" ? value : value?.[variant];
  /** 受け継いだ属性の初期値だけを変え、描く場所をこの部品の接続に書いていないか。 */
  const lent = (owner: string, variant: string, path: string): Slot | false => {
    const slot = s.nodes.get(`${owner}.${variant}`)?.slots.get(path),
      c = by.get(owner),
      part = path.slice(0, path.lastIndexOf("."));
    return (
      !!slot?.initial &&
      !c?.marks?.[path] &&
      !c?.read?.includes(path) &&
      pick(c?.parts?.[path] ?? c?.parts?.[part], variant) === undefined &&
      slot
    );
  };
  /** 部品の根に共通の描き方で描くか。描画先か CSS の性質を書いた属性は、その接続で描く。 */
  const shares = (
    owner: string,
    variant: string,
    path: string,
    x: Pick<Slot, "property">,
  ) => {
    const part = path.slice(0, path.lastIndexOf(".")),
      c = by.get(owner);
    return (
      !!common(part, x.property) ||
      (rootable(part, x.property) &&
        !c?.marks?.[path] &&
        c?.css?.[path] === undefined &&
        pick(c?.parts?.[path] ?? c?.parts?.[part], variant) === undefined)
    );
  };
  /** v の宣言をそのまま使う Variant。 */
  const holding = (x: Declaration, v: string) =>
    (owners.get(x.owner)?.variants ?? []).filter((u) => {
      const by = s.nodes.get(`${x.owner}.${u}`)?.slots.get(x.path)?.by;
      return by?.owner === x.owner && by.variant === v;
    });
  const drawn: Drawn[] = [],
    taken = new Map<string, string>();
  for (const x of s.declared) {
    const c = by.get(x.owner),
      part = x.path.slice(0, x.path.lastIndexOf(".")),
      where = (v: string) =>
        x.owner +
        " / " +
        v +
        " / " +
        x.path +
        (x.states[0] ? `（${x.states.join("・")}）` : "");
    if (!c) {
      wrong.push(`描画の接続がない ${x.list.map(where).join("、")}`);
      continue;
    }
    const mine = x.list.filter((v) => !lent(x.owner, v, x.path)),
      list = mine.filter((v) => !shares(x.owner, v, x.path, x));
    if (
      list.length < mine.length &&
      (common(part, x.property) ?? [""]).join() !== x.states.join()
    )
      wrong.push(`根で共通に描く属性の状態が違う ${where(x.list.join("・"))}`);
    if (!list.length) continue;
    if (c.read?.includes(x.path)) continue;
    if (c.marks?.[x.path]) continue;
    const groups = new Map<string, Drawn>();
    for (const v of list) {
      const root = c.roots[v],
        given = pick(c.parts?.[x.path] ?? c.parts?.[part], v),
        cssProperty = c.css?.[x.path] ?? propertyOf(x);
      // 変形は、部品の根だけが合成する。
      if (transforms[x.property] && given !== undefined && given !== "@root") {
        wrong.push(`変形を描く先が部品の根ではない ${where(v)} → ${given}`);
        continue;
      }
      if (
        transforms[x.property] &&
        owners
          .get(x.owner)
          ?.uses?.some(
            (u) => u.root && [u.variant ?? "Primary"].flat().includes(v),
          )
      ) {
        wrong.push(
          `根をほかの部品と共用する部品では、変形をその部品の属性として渡す ${where(v)}`,
        );
        continue;
      }
      if (given === undefined) {
        wrong.push(`描画の接続がない ${where(v)}：描画先`);
        continue;
      }
      if (cssProperty === undefined) {
        wrong.push(
          "描画の接続がない " +
            where(v) +
            "：用途 " +
            x.role +
            " の CSS の性質",
        );
        continue;
      }
      if (given.includes("@root") && !root) {
        wrong.push(`根の接続がない ${where(v)}`);
        continue;
      }
      const own = (text: string) =>
          text
            .replaceAll("@root", root ?? "")
            .replace(/(\[data-variant=|\.[\w-]+-)@variant(\]?)/g, (_, a, b) => {
              const all = holding(x, v).map((u) => a + u + b);
              return all.length === 1 ? must(all[0]) : `:is(${all.join(",")})`;
            }),
        target = own(given);
      const refuse = (why: string) =>
        wrong.push(`${why} ${where(v)} → ${target} ${cssProperty}`);
      if (!target) refuse("描画先が空の接続");
      if (!convertible(x.property))
        refuse("CSS の値へ変えられない列挙値（data 属性で描く）");
      if (cssProperty.startsWith("--") && !variableName(cssProperty))
        refuse("CSS の変数の名前が不正");
      for (const state of x.states) {
        if (!hasRule(state) && !c.states?.[x.path]?.[state])
          wrong.push(`状態の描き方がない ${where(v)} ${state}`);
        // 同じ要素・同じ状態の同じ性質を、別の属性が同時に決めない。
        const key = [
            x.owner,
            v,
            target,
            state === "Default" ? "" : state,
            // 塗りは、背景の色と層の両方を決める。
            layerable(cssProperty) ? "backgroundColor" : cssProperty,
          ].join("|"),
          other = taken.get(key);
        if (other && other !== x.path)
          wrong.push(`描画の接続が二重 ${where(v)} と ${other}`);
        taken.set(key, x.path);
      }
      const same = `${target}|${cssProperty}`,
        group = groups.get(same);
      if (group) (group.list as string[]).push(v);
      else
        groups.set(same, {
          ...x,
          list: [v],
          target,
          cssProperty,
          ...(c.states?.[x.path]
            ? {
                on: Object.fromEntries(
                  Object.entries(must(c.states[x.path])).map(([k, t]) => [
                    k,
                    own(t),
                  ]),
                ),
              }
            : {}),
        });
    }
    drawn.push(...groups.values());
  }
  if (wrong.length) throw Error(`Web の接続が不正\n${wrong.join("\n")}`);
  const roots = new Map(connections.map((c) => [c.owner, c.roots]));
  /** 根を分けない Variant どうしは、局所変数の名前に Variant を含めて区別する。 */
  const shared = new Set(
    connections
      .filter((c) => {
        const list = Object.values(c.roots);
        return new Set(list).size !== list.length;
      })
      .map((c) => c.owner),
  );
  const local = (owner: string, variant: string, path: string, state: string) =>
    "--bind-" +
    [
      owner,
      ...(shared.has(owner) ? [variant] : []),
      ...path.split("."),
      ...(state ? [state] : []),
    ].join("-");
  const found = new Map<string, (typeof drawn)[number]>(
    drawn.flatMap((x) =>
      x.list.map((v) => [`${x.owner}.${v}.${x.path}`, x] as const),
    ),
  );
  const declared = new Set(
    s.declared.flatMap((x) => x.list.map((v) => `${x.owner}.${v}.${x.path}`)),
  );
  /** 宣言した部品での経路と、描く部品。 */
  const drawer = ({
    path,
    by: { owner, variant },
  }: Pick<Slot, "by" | "path">): Declared & { path: string } => {
    const id = (p: string) => `${owner}.${variant}.${p}`;
    // 構成部位の中の属性は、宣言した部品での経路（先頭の部位を除いた残り）で探す。
    let own = path;
    while (!declared.has(id(own))) {
      if (own.split(".").length < 3)
        throw Error(`描画の接続がない ${owner} / ${variant} / ${path}`);
      own = own.slice(own.indexOf(".") + 1);
    }
    const from = lent(owner, variant, own);
    return from
      ? drawer(slotAt(s, must(from.over)))
      : { owner, variant, path: own };
  };
  /** 描く部品の接続での描画。 */
  const declaredDraw = (slot: Slot): Draw => {
    const { owner, variant, path: own } = drawer(slot),
      id = (p: string) => `${owner}.${variant}.${p}`;
    if (shares(owner, variant, own, slot))
      return {
        path: own,
        target: "",
        cssProperty: propertyOf(slot) ?? "",
        common: true,
      };
    if (by.get(owner)?.read?.includes(own))
      return { path: own, target: "", cssProperty: "" };
    const mark = by.get(owner)?.marks?.[own];
    if (mark) return { path: own, target: "", cssProperty: "", mark };
    const x = must(found.get(id(own)));
    return {
      path: own,
      target: x.target,
      cssProperty: x.cssProperty,
      root: must(roots.get(owner))[variant] ?? "",
      local: local(owner, variant, own, ""),
    };
  };
  /** 根をほかの部品と共用する部品は、自身の根の要素を持たない。継承した属性は、その部品へ渡すか、根に共通の描き方で描く。 */
  const at: Connected["at"] = (node, slot) => {
    const own = declaredDraw(slot);
    if (!node.root || own.common || within(node, slot.path)) return own;
    const y = s.nodes.get(must(node.uses.get(node.root)))?.slots.get(slot.path),
      to = y && declaredDraw(y);
    if (to && own.local === to.local && own.mark === to.mark)
      return { ...own, handed: true };
    const part = own.path.slice(0, own.path.lastIndexOf("."));
    return drawer(slot).owner !== node.owner && rootable(part, slot.property)
      ? {
          path: own.path,
          target: "",
          cssProperty: propertyOf(slot) ?? "",
          common: true,
        }
      : own;
  };
  for (const node of s.nodes.values())
    if (node.root)
      for (const slot of node.slots.values()) {
        if (within(node, slot.path) || drawer(slot).owner === node.owner)
          continue;
        const own = at(node, slot);
        if (!own.common && !own.handed)
          wrong.push(
            `継承した属性を描く要素がない ${node.owner} / ${node.variant} / ${slot.path}（${drawer(slot).owner} の要素が描く属性。根に置いた ${node.root} の同じ属性へ渡すか、継承から外す）`,
          );
      }
  if (wrong.length) throw Error(`Web の接続が不正\n${wrong.join("\n")}`);
  const bars = connections.flatMap(({ owner, bars = {} }) =>
    Object.entries(bars).flatMap(([variant, way]) =>
      way === "vertical" ? [{ owner, variant }] : [],
    ),
  );
  return { structure: s, drawn, roots, bars, local, at, by: drawer };
}
