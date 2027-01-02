/**
 * 公開入力（appearance）の検証・追従・受け渡しと、有効な値の選択。
 *
 * @responsibility React・CSS・生成物に依存しない純粋な計算で、対応表と環境（ブランド/テーマ）は引数で受ける。描き方（局所変数・data 属性・寸法の CSS）は renderers/web/appearance.ts が、この結果から作る。
 * @trace ARCH-000003
 */
import { must } from "./must.ts";
import { motionPart, presencePart } from "./root.ts";
import {
  accepts,
  isSolid,
  isToken,
  type Property,
} from "./style-properties.ts";
/** 直接の属性。t 型、s 状態、f 参照する状態、y 参照する属性、k 列挙値の標準（指定なしのある寸法では None か Given）、e テーマごとの k、
 *  r 標準が親の寸法いっぱい（100%。テーマで違うときは、そのテーマだけを並べる）、i 受け継ぎ元の「部品.Variant」（別の部品）、n 自身の Token を持たないときの参照先（状態があれば、持たない状態ごと） */
export type Published = {
  t: string;
  s?: readonly string[];
  f?: Readonly<Record<string, string>>;
  y?: string;
  k?: string | boolean;
  e?: Themed;
  r?: true | readonly string[];
  i?: string;
  n?: Near;
};
type Themed = Readonly<Record<string, string | boolean>>;
type Near = string | Readonly<Record<string, string>>;
/** 構成部位の中で、利用先の標準と違う値を渡す属性。s 状態、f 追従しているだけの状態（状態がなければ ['']）、k・e 列挙値、n 自身の Token を持たないときの参照先 */
type Kept = {
  s?: readonly string[];
  f?: readonly string[];
  k?: string | boolean;
  e?: Themed;
  n?: Near;
};
/** a 直接の属性、u 構成部位 → [利用先, 部位を受け継いだ元]、m 構成部位の中で利用先の標準と違う値を渡す属性、x 構成部位 → 公開しない経路、o 名前のない根に置いた部品 */
export type PublishedNode = {
  a: Readonly<Record<string, Published>>;
  u?: Readonly<Record<string, readonly [string, string?]>>;
  m?: Readonly<Record<string, Kept>>;
  x?: Readonly<Record<string, readonly string[]>>;
  o?: string;
};
export type Table = Readonly<
  Record<string, Readonly<Record<string, PublishedNode>>>
>;
/** 公開契約。生成（generator/appearance.ts の generate）の contract と同じ形で、@product/appearance にも同じ内容を書き出す。 */
export type Contract = {
  published: Table;
  shared: Readonly<Record<string, readonly string[]>>;
  /** 間隔の段階 → 値を持つ共通の役割。段階の名前は UI の方針が決める。 */
  steps: Readonly<Record<string, string>>;
};
export type Values = Readonly<Record<string, unknown>>;
/** 構成部位の利用先の appearance。 */
export type Inner = Record<string, unknown>;
export type Evaluated = {
  owner: string;
  variant: string;
  theme: string;
  node: PublishedNode;
  input: Values;
  /** 有効になった値。経路（状態があれば末尾に付く）→ 値。明示した値と、それに追従した値だけを、適用する順に持つ。 */
  chosen: Readonly<Record<string, unknown>>;
  /** 列挙値・真偽値の有効な値（標準値・テーマの差を含む）。 */
  effective: (name: string) => string | boolean | undefined;
  /** 指定なし（None）のある属性に、値があるか。 */
  present: (name: string) => boolean;
  /** 明示した値、なければ標準の Token。状態のある属性は、経路の末尾に状態を付ける。公開していない経路は undefined。 */
  stated: (name: string) => unknown;
  value: (part: string, property: string) => string | boolean | undefined;
  pick: (part: string, property: string) => unknown;
  /** 構成部位へ渡す appearance。利用先の標準と違う属性は ID で渡し、明示した値を優先する。along は、自身の根がその部位である部品が、同じ経路のまま一緒に渡す自身の属性（状態があれば末尾に付ける）。assigned は、配置がその場で決めた値。undefined の経路は利用先の標準のままにする。 */
  child: (
    name: string,
    along?: readonly string[],
    assigned?: Values,
  ) => Inner | undefined;
  /** 名前のない根に置いた部品へ渡す appearance。同じ経路のまま渡す。 */
  whole: (assigned?: Values) => Inner | undefined;
};
const none: PublishedNode = { a: {} };
/** 自身の Token を持たない状態の参照先。 */
const nearOf = (x: { n?: Near } | undefined, state: string) =>
  typeof x?.n === "string" ? x.n : x?.n?.[state];
export const dig = (value: unknown, path: readonly string[]): unknown =>
  path.reduce<unknown>(
    (v, k) =>
      typeof v === "object" && v !== null ? (v as Values)[k] : undefined,
    value,
  );
export function plant(into: Inner, path: readonly string[], value: unknown) {
  let node = into;
  for (const k of path.slice(0, -1)) {
    const old = node[k],
      next: Inner =
        typeof old === "object" && old !== null ? { ...(old as Inner) } : {};
    node[k] = next;
    node = next;
  }
  node[must(path.at(-1))] = value;
}
/** 部位・属性・状態の階層か。名前は大文字で始まり、値（寸法・塗り）の項目は小文字で始まる。 */
const isGroup = (v: unknown): v is Values =>
  typeof v === "object" &&
  v !== null &&
  !Array.isArray(v) &&
  Object.keys(v).every((k) => /^[A-Z]/.test(k));
/** 部位・属性・状態の階層を重ねる。over の undefined は、値を決めない。 */
function overlay(base: Values | undefined, over: Values): Inner | undefined {
  const out: Inner = { ...base };
  for (const [k, v] of Object.entries(over)) {
    const old = out[k],
      next = isGroup(v) ? overlay(isGroup(old) ? old : undefined, v) : v;
    if (next !== undefined) out[k] = next;
  }
  return Object.keys(out).length ? out : undefined;
}
/** report は誤った指定の知らせ方で、誤った指定は使わず標準値のままにする。hint は、正しいが今の方式では効かない指定の知らせ方で、値は保つ。 */
export function evaluator(
  { published: table, shared, steps }: Contract,
  report: (message: string) => void = (message) => console.error(message),
  hint: (message: string) => void = (message) => console.warn(message),
) {
  const own = (owner: string, variant: string) =>
    table[owner]?.[variant] ?? none;
  const at = (ref: string) => {
    const [owner, variant] = ref.split(".") as [string, string];
    return own(owner, variant);
  };
  const idOf = (owner: string, variant: string, path: string, state = "") =>
    [
      "Semantic",
      "Components",
      owner,
      variant,
      path,
      ...(state ? [state] : []),
    ].join(".");
  /** 論理 ID の場所。自身の値がない場所は参照先をたどり、値を持つ Token と、属性の契約（leaf）を返す。 */
  type Place = {
    id: string;
    leaf: Published;
    state: string;
    k?: string | boolean | undefined;
    e?: Themed | undefined;
  };
  const places = new Map<string, Place | null>();
  function place(id: string): Place | null {
    const known = places.get(id);
    if (known !== undefined) return known;
    const [, kind, owner, variant, ...rest] = id.split(".");
    const found =
      kind === "Components" && table[must(owner)]?.[must(variant)]
        ? find(`${must(owner)}.${variant}`, rest)
        : null;
    places.set(id, found);
    return found;
  }
  function find(ref: string, rest: readonly string[]): Place | null {
    const [owner, variant] = ref.split(".") as [string, string],
      node = at(ref);
    for (const state of ["", must(rest.at(-1))]) {
      const path = (state ? rest.slice(0, -1) : rest).join("."),
        leaf = node.a[path];
      if (!leaf || (leaf.s ? !leaf.s.includes(state) : state)) continue;
      const to = nearOf(leaf, state);
      if (to) return place(to);
      return {
        id: idOf(owner, variant, path, state),
        leaf,
        state,
        k: leaf.k,
        e: leaf.e,
      };
    }
    const link = node.u?.[must(rest[0])];
    if (!link || rest.length < 2) return null;
    const inside = rest.slice(1).join(".");
    if (
      node.x?.[must(rest[0])]?.some(
        (k) => inside === k || inside.startsWith(`${k}.`),
      )
    )
      return null;
    // 値をここが持つときは、型だけを利用先から受け取る。ほかの Variant は、この値を参照していることがある。
    const held = ["", must(rest.at(-1))].some((state) => {
      const own = node.m?.[(state ? rest.slice(0, -1) : rest).join(".")];
      return (
        own && !nearOf(own, state) && (own.s ? own.s.includes(state) : !state)
      );
    });
    const next =
      link[1] && !held ? find(link[1], rest) : find(link[0], rest.slice(1));
    if (!next) return null;
    const path = (next.state ? rest.slice(0, -1) : rest).join("."),
      kept = node.m?.[path];
    const to = nearOf(kept, next.state);
    if (to) return place(to);
    return kept && (!kept.s || kept.s.includes(next.state))
      ? {
          ...next,
          id: idOf(owner, variant, path, next.state),
          k: kept.k,
          e: kept.e,
        }
      : next;
  }
  /** その論理 ID と同じ値を持つ Token。 */
  const carrier = (id: string) =>
    id.startsWith("Semantic.Base.") ? id : (place(id)?.id ?? id);
  /** 列挙値の Token を、指定したブランド・テーマ（brand/theme）での実際の値まで解く。 */
  function keyword(value: unknown, theme = ""): string | boolean | undefined {
    if (!isToken(value)) return value as string | boolean | undefined;
    const p = place(value);
    return p ? (p.e?.[theme] ?? p.k) : undefined;
  }
  /** Token の id が存在し、型（列挙値は属性も）が合うか。型を通らない値（外部の記録・JSON）でも、存在しない参照を先へ流さない。 */
  function known(id: string, type: string, property: string): boolean {
    if (shared[type]?.includes(id)) return true;
    const p = place(id);
    if (!p || p.leaf.t !== type) return false;
    return (
      type !== "keyword" || id.split(".").at(p.state ? -2 : -1) === property
    );
  }
  /** 部位ごとの標準の受け渡し。明示した値がない場所は同じ物を使い回し、計算も一度で済ませる。 */
  const defaults = new Map<string, Inner>(),
    settled = new WeakMap<object, Map<string, Evaluated>>();
  /** 経路にある属性の契約と、それを持つ部品自身から見た経路。構成部位の中は、利用先をたどる。 */
  function leafOf(
    ref: string,
    path: readonly string[],
  ): { leaf: Published; own: readonly string[] } | undefined {
    const node = at(ref),
      leaf = node.a[path.join(".")],
      link = node.u?.[must(path[0])];
    if (leaf) return { leaf, own: path };
    return link && path.length > 1 ? leafOf(link[0], path.slice(1)) : undefined;
  }
  /** 受け取れる値か。部位によって受け取る値が違うため、path は属性を持つ部品自身から見た経路で渡す。 */
  const fits = (path: readonly string[], v: unknown) =>
    accepts(
      must(path.at(-1)) as Property,
      path.slice(0, -1).join("."),
      v,
      (id, type) => known(id, type, must(path.at(-1))),
      (step) => Object.hasOwn(steps, step),
    );
  /** 使えない値を知らせて除く。残すと、この部品が決めた標準を、利用先の標準へ戻してしまう。 */
  function usable(ref: string, path: readonly string[], v: unknown): unknown {
    // 部位の直接の属性は、この部品の値として確かめ終えている。
    if (v === undefined || at(ref).a[path.join(".")]) return v;
    const { leaf, own: inner = path } =
      (path.length > 1 && leafOf(ref, path)) || {};
    if (leaf) {
      if (leaf.s ? !isGroup(v) : !fits(inner, v)) {
        report(
          `${ref.replace(".", " / ")} の appearance.${path.join(".")}：${leaf.s ? `状態ごとに指定する（${leaf.s.join("・")}）` : `対応しない値 ${JSON.stringify(v)}`}`,
        );
        return;
      }
      if (!leaf.s) return v;
    }
    if (!isGroup(v)) return v;
    const list = Object.entries(v).flatMap(([k, x]) => {
      if (leaf?.s?.includes(k) && x !== undefined && !fits(inner, x)) {
        report(
          `${ref.replace(".", " / ")} の appearance.${[...path, k].join(".")}：対応しない値 ${JSON.stringify(x)}`,
        );
        return [];
      }
      const next = leaf ? x : usable(ref, [...path, k], x);
      return next === undefined ? [] : [[k, next] as const];
    });
    return list.length ? Object.fromEntries(list) : undefined;
  }
  /** 追従しているだけの値の、追従先が明示されているか。渡すと追従を止めてしまう。 */
  const moved = (
    explicit: Values,
    path: readonly string[],
    leaf: Published,
    state: string,
  ): boolean => {
    if (leaf.y && dig(explicit, [...path.slice(0, -1), leaf.y]) !== undefined)
      return true;
    for (let to = leaf.f?.[state]; to; to = leaf.f?.[to])
      if (dig(explicit, [...path, to]) !== undefined) return true;
    return false;
  };
  function relay(
    ref: string,
    name: string,
    given: unknown,
    assigned?: unknown,
  ): Inner | undefined {
    const [owner, variant] = ref.split(".") as [string, string],
      node = at(ref),
      link = node.u?.[name],
      key = `${ref}.${name}`;
    if (!link) throw Error(`構成部位がない ${key}`);
    const kept = Object.entries(node.m ?? {}).filter(([path]) =>
      path.startsWith(`${name}.`),
    );
    const build = (out: Inner, explicit?: Values) => {
      for (const [path, k] of kept) {
        const inner = path.slice(name.length + 1).split("."),
          leaf = must(
            find(
              ref,
              k.s ? [...path.split("."), must(k.s[0])] : path.split("."),
            ),
          ).leaf;
        for (const state of k.s ?? [""]) {
          const here = state ? [...inner, state] : inner;
          if (explicit) {
            if (dig(explicit, here) !== undefined) continue;
            if (k.f?.includes(state) && moved(explicit, inner, leaf, state))
              continue;
          }
          plant(out, here, idOf(owner, variant, path, state));
        }
      }
      return out;
    };
    let own = given as Values | undefined;
    // 公開しない経路（この部品が描かない部位）への指定は、黙って無視せずに知らせる。
    for (const path of own ? (node.x?.[name] ?? []) : []) {
      const way = path.split(".");
      if (dig(own, way) === undefined) continue;
      report(
        owner +
          " / " +
          variant +
          " の appearance." +
          name +
          "." +
          path +
          "：この部品が公開していない部位・属性",
      );
      const rest: Inner = { ...own };
      plant(rest, way, undefined);
      own = rest;
    }
    if (own) own = usable(ref, [name], own) as Values | undefined;
    if (assigned) own = overlay(own, assigned as Values);
    // 部位の直接の属性（名前の下の Color など）は自身の根で描く。残りが利用先への指定。
    const inner =
      own &&
      Object.fromEntries(
        Object.entries(own).filter(
          ([k, v]) => v !== undefined && !node.a[`${name}.${k}`],
        ),
      );
    if (inner && Object.keys(inner).length) return build({ ...inner }, inner);
    let base = defaults.get(key);
    if (!base) {
      base = build({});
      defaults.set(key, base);
      settled.set(base, new Map());
    }
    return base;
  }
  /** 部品が公開する部位の名前。 */
  const parts = (ref: string) => {
    const node = at(ref);
    return new Set([
      ...Object.keys(node.a).map((p) => p.slice(0, p.lastIndexOf("."))),
      ...Object.keys(node.u ?? {}),
    ]);
  };
  /** 何も指定しない場合の結果。 */
  const plainly = new Map<string, Evaluated>();
  function evaluate(
    owner: string,
    variant: string,
    given: Values | undefined,
    theme: string,
  ): Evaluated {
    const memo = given ? settled.get(given) : plainly,
      ready = memo?.get(`${owner}.${variant} ${theme}`);
    if (ready) return ready;
    const node = own(owner, variant),
      defined = node.a,
      input = given ?? {},
      chosen: Record<string, unknown> = {};
    const wrong = (name: string, reason: string) =>
        report(`${owner} / ${variant} の appearance.${name}：${reason}`),
      idle = (name: string, reason: string) =>
        hint(`${owner} / ${variant} の appearance.${name}：${reason}`);
    const set = (
      name: string,
      p: Published,
      value: unknown,
      explicit: boolean,
    ) => {
      const states = p.s,
        each: Record<string, unknown> = {};
      if (states) {
        if (typeof value !== "object" || value === null || isSolid(value)) {
          wrong(name, `状態ごとに指定する（${states.join("・")}）`);
          return;
        }
        for (const [s, v] of Object.entries(value))
          if (v !== undefined) {
            if (states.includes(s)) each[s] = v;
            else wrong(`${name}.${s}`, "この属性にない状態");
          }
        // 参照する状態の追従。直接の指定があればそれを優先し、参照の連なりは順にたどる。
        for (const s of states) {
          if (Object.hasOwn(each, s)) continue;
          for (let to = p.f?.[s]; to; to = p.f?.[to])
            if (value[to as keyof typeof value] !== undefined) {
              each[s] = value[to as keyof typeof value];
              break;
            }
        }
      } else each[""] = value;
      for (const [s, v] of Object.entries(each)) {
        const where = name + (s ? `.${s}` : "");
        if (!fits(name.split("."), v)) {
          if (explicit) wrong(where, `対応しない値 ${JSON.stringify(v)}`);
          continue;
        }
        chosen[where] = v;
      }
    };
    for (const [part, group] of Object.entries(input))
      for (const [property, value] of Object.entries(group ?? {})) {
        if (value === undefined) continue;
        const name = `${part}.${property}`,
          p = defined[name];
        // 構成部位の中の属性は、部位を描くときに利用先が確かめる。存在しない部位はここで知らせる。
        if (p) set(name, p, value, true);
        else if (!node.u?.[part] || !parts(must(node.u[part])[0]).has(property))
          wrong(name, "この Variant が公開していない属性");
      }
    // 軸の値の追従。同じ部位で、辺・行・列の値が明示されていなければ軸の値を使う。
    for (const [name, p] of Object.entries(defined))
      if (p.y && !Object.hasOwn(chosen, name)) {
        const from = name.slice(0, name.lastIndexOf(".") + 1) + p.y;
        if (Object.hasOwn(chosen, from)) set(name, p, chosen[from], false);
      }
    const effective = (name: string) => {
      if (Object.hasOwn(chosen, name)) return keyword(chosen[name], theme);
      const p = defined[name],
        to = nearOf(p, p?.s?.[0] ?? "");
      return to ? keyword(to, theme) : (p?.e?.[theme] ?? p?.k);
    };
    const present = (name: string) => {
      const v = effective(name);
      // 共通の Token には標準の印がない。指定した値として扱う。
      return v === undefined ? Object.hasOwn(chosen, name) : v !== "None";
    };
    // 組み合わせの誤り。Fixed は寸法と組で使い、寸法は Fixed のときだけ効く。置き方の指定は、並びから外したときだけ効き、辺を指定した軸では基準点とずれを使わない。スクロールバーの表示はスクロールする領域だけが持つ。
    for (const [part, group] of Object.entries(input))
      if (group) {
        for (const side of ["Width", "Height"]) {
          const mode = `${part}.${side}Mode`,
            size = `${part}.${side}`;
          if (!defined[mode] || !defined[size]) continue;
          if (
            Object.hasOwn(chosen, mode) &&
            effective(mode) === "Fixed" &&
            (defined[size].r === true || defined[size].r?.includes(theme)) &&
            !Object.hasOwn(chosen, size)
          )
            wrong(mode, `Fixed には ${size} の寸法が要る`);
          if (Object.hasOwn(chosen, size) && effective(mode) !== "Fixed")
            idle(size, `${mode} が Fixed のときだけ効く`);
        }
        const place = `${part}.Position`;
        if (defined[place])
          for (const [offset, start, end, size] of [
            ["X", "Left", "Right", "Width"],
            ["Y", "Top", "Bottom", "Height"],
          ] as const) {
            const loose = effective(place) !== "Absolute",
              given = [start, end].filter((k) => present(`${part}.${k}`));
            for (const k of [offset, start, end])
              if (loose && Object.hasOwn(chosen, `${part}.${k}`))
                idle(`${part}.${k}`, `${place} が Absolute のときだけ効く`);
            if (loose) continue;
            if (given.length && Object.hasOwn(chosen, `${part}.${offset}`))
              idle(
                `${part}.${offset}`,
                `同じ軸の辺（${given.join("・")}）を指定したため効かない`,
              );
            if (given.length === 2 && Object.hasOwn(chosen, `${part}.${size}`))
              idle(`${part}.${size}`, "両端の辺から決まるため効かない");
          }
        // 動かす属性を挙げていない動きと、挙げていない属性の出入りは効かない。
        const target = `${motionPart}.Target`,
          list = chosen[target];
        if (defined[target] && [motionPart, presencePart].includes(part))
          for (const [property, value] of Object.entries(group)) {
            const name = `${part}.${property}`;
            if (value === undefined || name === target || !defined[name])
              continue;
            if (!present(target)) idle(name, `${target} が None では効かない`);
            else if (
              part === presencePart &&
              Array.isArray(list) &&
              !list.includes(property)
            )
              idle(name, `${target} にない属性は、出入りで動かない`);
          }
        if (
          Object.hasOwn(chosen, `${part}.Scrollbar`) &&
          effective(`${part}.Scrollbar`) !== "Auto" &&
          effective(`${part}.Scroll`) === "None"
        )
          idle(`${part}.Scrollbar`, `${part}.Scroll が None では効かない`);
        if (
          Object.hasOwn(chosen, `${part}.Columns`) &&
          effective(`${part}.Columns`) !== "Auto" &&
          defined[`${part}.Scroll`] &&
          effective(`${part}.Scroll`) !== "None"
        )
          wrong(`${part}.Columns`, "横に送る領域では均等な列にできない");
      }
    const stated = (name: string): unknown => {
      if (Object.hasOwn(chosen, name)) return chosen[name];
      const cut = name.lastIndexOf("."),
        p =
          defined[name] ??
          (defined[name.slice(0, cut)]?.s?.includes(name.slice(cut + 1))
            ? defined[name.slice(0, cut)]
            : undefined);
      return p ? idOf(owner, variant, name) : undefined;
    };
    const result: Evaluated = {
      owner,
      variant,
      theme,
      node,
      input,
      chosen,
      effective,
      present,
      stated,
      value: (part, property) => {
        const name = `${part}.${property}`;
        return defined[name]
          ? effective(name)
          : keyword(
              dig(input, name.split(".")) ?? idOf(owner, variant, name),
              theme,
            );
      },
      pick: (part, property) =>
        chosen[`${part}.${property}`] ??
        idOf(owner, variant, `${part}.${property}`),
      whole: (assigned) => {
        const ref = `${owner}.${variant}`,
          key = `${ref}.`;
        if (!node.o) throw Error(`根に置いた部品がない ${ref}`);
        const known = given || assigned ? undefined : defaults.get(key);
        if (known) return known;
        const shown = at(node.o),
          out: Inner = {};
        /** 根の部品が持つ属性か（状態が付いた経路は、状態を除いて調べる）。 */
        const mine = (path: string) =>
          !!shown.a[path] || !!shown.a[path.slice(0, path.lastIndexOf("."))];
        for (const [path, k] of Object.entries(node.m ?? {}))
          if (shown.a[path])
            for (const state of k.s ?? [""])
              if (
                !assigned ||
                !k.f?.includes(state) ||
                !moved(assigned, path.split("."), must(shown.a[path]), state)
              )
                plant(
                  out,
                  [...path.split("."), ...(state ? [state] : [])],
                  idOf(owner, variant, path, state),
                );
        // 明示した値と、それに追従した値を優先する。
        for (const [path, v] of Object.entries(chosen))
          if (mine(path)) plant(out, path.split("."), v);
        for (const name of Object.keys(shown.u ?? {})) {
          // この部品が公開していない部位は、根の部品の標準のまま描く。
          if (!node.u?.[name]) continue;
          const inner = relay(ref, name, input[name], assigned?.[name]);
          if (inner && Object.keys(inner).length)
            out[name] = { ...inner, ...(out[name] as Inner | undefined) };
        }
        if (assigned) return overlay(out, assigned);
        if (!given) {
          defaults.set(key, out);
          settled.set(out, new Map());
        }
        return out;
      },
      child: (name, along, assigned) => {
        const inner = relay(`${owner}.${variant}`, name, input[name], assigned);
        const missing = (along ?? []).flatMap((path) => {
          // 状態を分けない自身の値は、状態を分ける渡し先では、ほかの状態の元になる標準の状態へ渡す。
          const rest = own(owner, variant).u?.[name]?.[0],
            split = rest && at(rest).a[path]?.s?.includes("Default"),
            way = [...path.split("."), ...(split ? ["Default"] : [])],
            value = stated(path);
          return value === undefined || dig(inner, way) !== undefined
            ? []
            : [{ way, value }];
        });
        if (!missing.length) {
          if (inner && !settled.has(inner)) settled.set(inner, new Map());
          return inner;
        }
        const out: Inner = { ...inner };
        for (const { way, value } of missing) plant(out, way, value);
        settled.set(out, new Map());
        return out;
      },
    };
    memo?.set(`${owner}.${variant} ${theme}`, result);
    return result;
  }
  return { evaluate, keyword, carrier };
}
