/**
 * 遷移の抽出が扱う値。
 *
 * @responsibility 実行せずに分かる値はそのまま、分からない値は元の名前と理由を持つ印で表す。条件の真偽は、同じ条件に同じ答えを使って枝ごとに読む。
 * @trace ARCH-000003
 */
import { isMarker, isStr } from "../contracts/composition.ts";
import type { Resolved } from "../contracts/placement.ts";
import type { Local, Owner } from "./tree.ts";

const none: ReadonlySet<string> = new Set();
/** 静的には決まらない値。key は同じ値かを見分ける名前、label は説明、from はこの値を左右する状態・外からの値。 */
export class Unknown {
  readonly key: string;
  readonly label: string;
  readonly from: ReadonlySet<string>;
  /** 組み合わせた条件の、決まらない部分。 */
  readonly parts: readonly Unknown[] | undefined;
  /** 「x でない」の x。 */
  readonly denied: Unknown | undefined;
  /** 「x が値と同じ」の x と値。 */
  readonly same: { of: string; to: unknown } | undefined;
  /** 「x がある」の x。null と undefined のほかの値か、空でない値か。 */
  readonly has: { of: string; how: "value" | "filled" } | undefined;
  /** 「すべて」「どれか」の、それぞれの条件。 */
  readonly join: { all: boolean; of: readonly Unknown[] } | undefined;
  /** 定義の処理が、済んだものを覚える入れ物から読む値。 */
  readonly noted: boolean;
  /** 並びのときの、件数が同じ元の並び。 */
  readonly count: string | undefined;
  /** 並びのときの、代表の項目。 */
  readonly item: V;
  /** 並びのときの、現れ得るすべての項目。条件によって入る項目が違うだけの並びが持つ。 */
  readonly rows: readonly Row[] | undefined;
  constructor(
    key: string,
    more: {
      label?: string;
      from?: Iterable<string>;
      parts?: readonly Unknown[];
      denied?: Unknown;
      same?: { of: string; to: unknown };
      has?: { of: string; how: "value" | "filled" };
      join?: { all: boolean; of: readonly Unknown[] };
      noted?: boolean;
      count?: string;
      item?: V;
      rows?: readonly Row[] | undefined;
    } = {},
  ) {
    this.key = key;
    this.label = more.label ?? key;
    // 同じ元から作る値は多い。書き換えない集合なので、複製せずに共有する。
    this.from =
      more.from instanceof Set
        ? more.from
        : more.from
          ? new Set(more.from)
          : none;
    this.parts = more.parts;
    this.denied = more.denied;
    this.same = more.same;
    this.has = more.has;
    this.join = more.join;
    this.noted = more.noted ?? false;
    this.count = more.count;
    this.item = more.item;
    this.rows = more.rows;
  }
  named(label: string): Unknown {
    return new Unknown(this.key, {
      label,
      from: this.from,
      ...(this.parts ? { parts: this.parts } : {}),
      ...(this.denied ? { denied: this.denied } : {}),
      ...(this.same ? { same: this.same } : {}),
      ...(this.has ? { has: this.has } : {}),
      ...(this.join ? { join: this.join } : {}),
      noted: this.noted,
      ...(this.count ? { count: this.count } : {}),
      item: this.item,
      rows: this.rows,
    });
  }
}
/** 処理が外側に持つ名前の範囲。 */
export abstract class Around {
  abstract readonly own: ReadonlyMap<string, V>;
  abstract readonly outer: Around | undefined;
}
/** 呼べるもの。 */
export class Fn {
  readonly call: (args: readonly V[], run: Run) => V;
  readonly name: string;
  /** 処理そのものが持つ、共通の処理（Number.isFinite など）。 */
  readonly items: Readonly<Record<string, V>> | undefined;
  /** 外の値を書き換え得るか。定義の関数だけが持つ。 */
  readonly writes: (() => boolean) | undefined;
  /** 呼ぶ間に読み書きできる、外側の名前と値。 */
  readonly held: readonly (Around | V)[];
  constructor(
    name: string,
    call: (args: readonly V[], run: Run) => V,
    items?: Readonly<Record<string, V>>,
    writes?: () => boolean,
    held: readonly (Around | V)[] = [],
  ) {
    this.name = name;
    this.call = call;
    this.items = items;
    this.writes = writes;
    this.held = held;
  }
}
/** 名前で読むもの（処理が受け取る値の組・置いた部品の入口）。 */
export class Scope {
  readonly read: (name: string, run: Run) => V;
  constructor(read: (name: string, run: Run) => V) {
    this.read = read;
  }
}
/** 条件が決まらないまま選ぶ値。 */
export class Choice {
  readonly when: Unknown;
  readonly to: V;
  readonly other: V;
  constructor(when: Unknown, to: V, other: V) {
    this.when = when;
    this.to = to;
    this.other = other;
  }
}
export type V = unknown;
/** 並びの一件と、入るために要る条件。 */
export type Row = { readonly value: V; readonly when: readonly Unknown[] };
/** 差し込む中身。 */
export class Content {
  readonly nodes: readonly Resolved[];
  readonly scope: Omit<Local, "inst"> & { owner: Owner };
  constructor(nodes: readonly Resolved[], { inst, ...scope }: Local) {
    this.nodes = nodes;
    this.scope = { ...scope, owner: inst.owner };
  }
}
/** 状態をまたいで使い回している値の入れ物。一つの画面を調べる間だけのもので、調べ始めるときに空にする。使い回さないときは、何も入らない。 */
export const lent = {
  out: new WeakSet<object>(),
  /** g・y の付いた表現の、照合を始める位置を最後に決めた枝。 */
  placed: new WeakMap<RegExp, Run>(),
};
/** 使い回した値では、状態ごとに求めたときと同じ結果になるかが分からない。使い回さずに、初めから求め直す。 */
export class Lent extends Error {}
/** 項目を並べて比べられる、並びか組か。 */
export const itemized = (v: object): boolean =>
  Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype;
const list = (a: Iterable<V>, b: Iterable<V>): boolean => {
  const [x, y] = [[...a], [...b]];
  return x.length === y.length && x.every((v, i) => alike(v, y[i]));
};
/** 名前・説明・元のすべてが同じ値か。条件の説明にも使うため、名前だけでは同じとしない。 */
export function alike(a: V, b: V): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (a instanceof Unknown)
    return (
      b instanceof Unknown &&
      a.key === b.key &&
      a.label === b.label &&
      a.noted === b.noted &&
      a.count === b.count &&
      list(a.from, b.from) &&
      alike(a.denied, b.denied) &&
      alike(a.same, b.same) &&
      alike(a.has, b.has) &&
      alike(a.join, b.join) &&
      alike(a.parts, b.parts) &&
      alike(a.item, b.item) &&
      alike(a.rows, b.rows)
    );
  if (a instanceof Choice)
    return (
      b instanceof Choice &&
      alike(a.when, b.when) &&
      alike(a.to, b.to) &&
      alike(a.other, b.other)
    );
  // 差し込む中身は、置くときに持ち主を今の姿から引き直すため、持ち主の場所で比べる。
  if (a instanceof Content) {
    if (!(b instanceof Content)) return false;
    const [x, y] = [a.scope, b.scope];
    return (
      a.nodes === b.nodes &&
      x.owner.path === y.owner.path &&
      x.owner.unit === y.owner.unit &&
      alike(x.keys, y.keys) &&
      alike(x.vars, y.vars) &&
      list(x.rows ?? [], y.rows ?? [])
    );
  }
  // 集まりや処理は、中を比べられないため、同じ物のときだけ同じとする。
  if (!itemized(a) || !itemized(b) || Array.isArray(a) !== Array.isArray(b))
    return false;
  // 空きのある並びは、項目が同じでも長さが違う。
  if (Array.isArray(a) && a.length !== (b as V[]).length) return false;
  const [x, y] = [Object.entries(a), Object.entries(b)];
  return (
    x.length === y.length &&
    x.every(([k, v], i) => k === y[i]?.[0] && alike(v, y[i]?.[1]))
  );
}
/** 状態をまたいで使い回す値の中の入れ物に、書換えと、同じ物かの比較を見つける印を付ける。 */
export function lend(v: V | Around): void {
  if (!v || typeof v !== "object" || lent.out.has(v)) return;
  lent.out.add(v);
  if (v instanceof Around) {
    // 最上位の名前は書き換えられず、値は求めたときに印を付ける。
    if (!v.outer) return;
    for (const x of v.own.values()) lend(x);
    lend(v.outer);
    return;
  }
  // 印や処理は書き換わらない。中に持つ値だけをたどる。
  if (v instanceof Unknown) for (const x of [v.item, v.rows]) lend(x);
  else if (v instanceof Choice) for (const x of [v.to, v.other]) lend(x);
  else if (v instanceof Fn) for (const x of [v.items, ...v.held]) lend(x);
  else if (v instanceof Content) lend(v.scope.vars);
  else if (v instanceof Set || v instanceof Map)
    for (const x of [...v].flat()) lend(x);
  else if (!(v instanceof Scope)) for (const x of Object.values(v)) lend(x);
}
/** g・y の付いた表現は、照合した位置を自分に覚える。使い回した表現の位置を、この枝で決めずに読むと、前の照合に左右される。 */
export function placed(of: RegExp, run: Run): void {
  if (
    (of.global || of.sticky) &&
    lent.out.has(of) &&
    lent.placed.get(of) !== run
  )
    throw new Lent();
}
/** 同じ物か。使い回した物は、状態ごとに求めれば別の物になり得るため、中身が同じでも、同じ物かは分からない。 */
export function identical(a: V, b: V): boolean {
  // 決まらない値は、物ではなく名前で見分ける。
  const named = (v: V): boolean => v instanceof Unknown || v instanceof Choice;
  if (!named(a) && !named(b)) matched(a, b);
  return a === b;
}
/** 組み込みの集まり（Set・Map）が、同じ物として一つにまとめるか。決まらない値も、物として見分ける。 */
export function matched(a: V, b: V): void {
  if (
    a &&
    b &&
    typeof a === "object" &&
    typeof b === "object" &&
    (lent.out.has(a) || lent.out.has(b)) &&
    alike(a, b)
  )
    throw new Lent();
}
/** 追うのをやめた。枝が多すぎるか、読めない書き方がある。 */
export class TooMany extends Error {}
/** 条件の組み合わせによる枝が、決めた数を超えた。 */
export class Spread extends TooMany {}
/** 同じ値について既に決めたことから、決まる答え。 */
function implied(u: Unknown, facts: Run["asked"]): boolean | undefined {
  const of = u.same?.of ?? u.has?.of ?? u.key,
    to = u.same?.to;
  if (to instanceof Unknown) return;
  const none = (v: V) => v === undefined || v === null,
    blank = (v: V) => none(v) || v === "";
  for (const { of: x, is } of facts) {
    if ((x.same?.of ?? x.has?.of ?? x.key) !== of) continue;
    if (x.same) {
      const known = x.same.to;
      if (!is || known instanceof Unknown) continue;
      // 値そのものが分かっている。
      if (u.same) return known === to;
      if (u.has)
        return u.has.how === "value"
          ? !none(known)
          : !blank(known) && !(Array.isArray(known) && !known.length);
      return !!known;
    }
    if (x.has) {
      if (is) {
        if (u.has?.how === "value") return true;
        if (u.same && (x.has.how === "filled" ? blank(to) : none(to)))
          return false;
        continue;
      }
      if (u.has?.how === "filled") return false;
      if (x.has.how === "filled") {
        if (u.same && !blank(to)) return false;
        continue;
      }
      if (u.same) {
        if (!none(to)) return false;
        continue;
      }
      if (!u.has) return false;
      continue;
    }
    // 値の真偽。
    if (is) {
      if (u.has?.how === "value") return true;
      if (u.same && !to) return false;
    } else if (u.same && to) return false;
  }
  return;
}
/** 一つの枝。決まらない条件は、記録した答えを使い、なければ真とみなして別の枝を予約する。 */
export class Run {
  readonly taken = new Map<string, boolean>();
  /** 決めたことと、そこから言えること。 */
  readonly #facts: { of: Unknown; is: boolean }[] = [];
  /** 等しいと決めた値。 */
  readonly #exact = new Map<string, V>();
  readonly asked: { of: Unknown; is: boolean }[] = [];
  readonly plan: readonly boolean[];
  /** 操作の途中で起きたことの記録。算出値を求める間は持たない。 */
  readonly act: Act | undefined;
  steps = 0;
  /** 重なった、定義の関数の呼び出しの数。 */
  depth = 0;
  /** 試しに読んでいるときの、外の値の書換え。since より後に作った名前は数えない。 */
  trial: { since: number; changes: Change[]; own: WeakSet<object> } | undefined;
  constructor(plan: readonly boolean[], act?: Act) {
    this.plan = plan;
    this.act = act;
  }
  decide(u: Unknown): boolean {
    if (u.denied) return !this.decide(u.denied);
    const known = this.taken.get(u.key);
    if (known !== undefined) return known;
    const sure = implied(u, this.#facts);
    if (sure !== undefined) return sure;
    const is = this.plan[this.asked.length] ?? true;
    this.asked.push({ of: u, is });
    this.#know(u, is);
    return is;
  }
  #know(u: Unknown, is: boolean): void {
    if (u.denied) {
      this.#know(u.denied, !is);
      return;
    }
    this.#facts.push({ of: u, is });
    // 決めた条件の中の条件は、もう一度尋ねない。
    this.taken.set(u.key, is);
    if (is && u.same && !(u.same.to instanceof Unknown))
      this.#exact.set(u.same.of, u.same.to);
    if (u.join?.all === is) for (const x of u.join.of) this.#know(x, is);
  }
  /** 値の真偽。 */
  yes(v: V): boolean {
    const x = this.settle(v);
    return x instanceof Unknown ? this.decide(x) : !!x;
  }
  /** 選ぶ値を、どちらかに決める。 */
  settle(v: V): V {
    let x = v;
    while (x instanceof Choice) x = this.decide(x.when) ? x.to : x.other;
    return x instanceof Unknown && this.#exact.has(x.key)
      ? this.#exact.get(x.key)
      : x;
  }
  /** 書き換わったかが分からなくなった回数。 */
  lost = 0;
  /** 確かめられなかったことを残して、続きを読む。操作の途中だけで使う。 */
  doubt(reason: string): void {
    this.act?.doubts.add(reason);
  }
  /** 飛ばすと結果が変わる書き方。操作では理由を残して続け、値を求めるときは、その値を決まらないものにする。 */
  unread(reason: string): void {
    if (!this.act) throw new TooMany(reason);
    this.act.doubts.add(reason);
  }
  step(): void {
    if (++this.steps > 200_000) throw new TooMany("処理が長すぎる");
  }
}
/** 値の書換え。元へ戻すことと、決まらない値へ替えることができる。 */
export type Change = { undo: () => void; lose: (run: Run) => void };
/** 外への要求・焦点の移動・通った処理。 */
export type Effect = {
  kind: "ask" | "focus" | "place" | "via";
  /** 所有者の ID。 */
  owner: string;
  name: string;
  args: readonly V[];
  /** 通った処理を持つ、置いた場所。 */
  at?: string;
};
/** 操作の途中の記録。 */
export type Act = {
  /** 替えた状態。 */
  readonly pending: Map<string, V>;
  /** 表示が確定した後の処理。 */
  later: V[];
  readonly effects: Effect[];
  /** 確かめられなかったこと。 */
  readonly doubts: Set<string>;
};
export const newAct = (pending?: ReadonlyMap<string, V>): Act => ({
  pending: new Map(pending),
  later: [],
  effects: [],
  doubts: new Set(),
});
export type Branch<T> = { value: T; asked: Run["asked"] };
/** すべての枝をたどる。 */
export function branches<T>(
  body: (run: Run) => T,
  limit: number,
  act?: () => Act,
): readonly Branch<T>[] {
  const found: Branch<T>[] = [],
    waiting: (readonly boolean[])[] = [[]];
  for (let plan = waiting.pop(); plan; plan = waiting.pop()) {
    if (found.length >= limit) throw new Spread(`枝が ${limit} を超える`);
    const run = new Run(plan, act?.()),
      value = body(run);
    found.push({ value, asked: run.asked });
    for (let i = plan.length; i < run.asked.length; i++)
      waiting.push([...run.asked.slice(0, i).map((x) => x.is), false]);
  }
  return found;
}
const plain = (v: V): v is Record<string, V> =>
  !!v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype;
/** 形を見分ける組の説明。決まらない項目を並べずに、見分ける名前だけを示す。 */
export const titles = new WeakMap<object, string>();
/** 値の名前。同じ値かの比較と、条件の説明に使う。 */
export function textOf(v: V, label = false): string {
  if (v instanceof Unknown) return label ? v.label : v.key;
  if (v instanceof Choice)
    return `(${textOf(v.when, label)}?${textOf(v.to, label)}:${textOf(v.other, label)})`;
  if (v instanceof Fn) return `${v.name}()`;
  if (isStr(v as never)) return `文言 ${(v as { id: string }).id}`;
  if (Array.isArray(v)) return `[${v.map((x) => textOf(x, label)).join(",")}]`;
  const title = label && plain(v) ? titles.get(v) : undefined;
  if (title) return title;
  if (plain(v))
    return `{${Object.entries(v)
      .map(([k, x]) => `${k}:${textOf(x, label)}`)
      .join(",")}}`;
  return v === undefined
    ? "undefined"
    : v && typeof v === "object"
      ? (v.constructor?.name ?? "object")
      : JSON.stringify(v);
}
export const sourcesOf = (v: V): ReadonlySet<string> =>
  v instanceof Unknown
    ? v.from
    : v instanceof Choice
      ? new Set([v.when, v.to, v.other].flatMap((x) => [...sourcesOf(x)]))
      : Array.isArray(v)
        ? new Set(v.flatMap((x) => [...sourcesOf(x)]))
        : plain(v)
          ? new Set(Object.values(v).flatMap((x) => [...sourcesOf(x)]))
          : none;
/** 元の値から作った、決まらない値。 */
export const derived = (key: string, label: string, ...of: readonly V[]) =>
  new Unknown(key, { label, from: of.flatMap((x) => [...sourcesOf(x)]) });
/** 枝ごとの値を一つにまとめる。どの枝でも同じ所だけが決まる。 */
export function joined(list: readonly V[], other: () => Unknown): V {
  const [first, ...rest] = list;
  if (rest.every((x) => x === first)) return first;
  if (rest.every((x) => textOf(x) === textOf(first)) && !(first instanceof Fn))
    return first;
  if (
    Array.isArray(first) &&
    rest.every((x) => Array.isArray(x) && x.length === first.length)
  )
    return first.map((_, i) =>
      joined(
        list.map((x) => (x as V[])[i]),
        () => itemOf(other(), String(i)),
      ),
    );
  if (list.every(plain) && !list.some((x) => isMarker(x))) {
    const all = list as readonly Record<string, V>[],
      keys = [...new Set(all.flatMap((x) => Object.keys(x)))];
    return Object.fromEntries(
      keys.map((k) => [
        k,
        joined(
          all.map((x) => x[k]),
          () => itemOf(other(), k),
        ),
      ]),
    );
  }
  return other();
}
/** 並びの項目。項目の決まらない並びは、読めない。 */
export const rowsOf = (v: V): readonly Row[] | undefined =>
  Array.isArray(v)
    ? v.map((value) => ({ value, when: [] }))
    : v instanceof Unknown
      ? v.rows
      : undefined;
/** 枝ごとに入る項目の違う並びを、項目ごとに、入る枝のすべてに共通の条件を付けてまとめる。 */
export function gathered(
  list: readonly Branch<V>[],
): readonly Row[] | undefined {
  const found = new Map<string, { value: V; when: Map<string, Unknown> }>();
  for (const { value, asked } of list) {
    const rows = rowsOf(value);
    if (!rows) return undefined;
    const facts = asked.map((x) => (x.is ? x.of : (denied(x.of) as Unknown)));
    // 同じ項目が二つある並びは、項目ごとに分けられない。
    if (new Set(rows.map((r) => textOf(r.value))).size < rows.length)
      return undefined;
    for (const r of rows) {
      const key = textOf(r.value),
        when = new Map([...facts, ...r.when].map((u) => [u.key, u])),
        known = found.get(key);
      if (!known) {
        found.set(key, { value: r.value, when });
        continue;
      }
      for (const k of known.when.keys()) if (!when.has(k)) known.when.delete(k);
    }
  }
  return [...found.values()].map(({ value, when }) => ({
    value,
    when: [...when.values()],
  }));
}
/** 決まらない値の項目。 */
export function itemOf(u: Unknown, k: string): Unknown {
  const known = read.get(u) ?? new Map<string, Unknown>(),
    item =
      known.get(k) ??
      new Unknown(`${u.key}.${k}`, { label: `${u.label}.${k}`, from: u.from });
  known.set(k, item);
  read.set(u, known);
  return item;
}
/** 決まらない値から読んだ項目。書き換えない値なので、読むたびには作らない。 */
const read = new WeakMap<Unknown, Map<string, Unknown>>();
/** 並びの、代表の項目。 */
export const oneOf = (u: Unknown): V =>
  u.item ??
  new Unknown(`${u.key}[]`, { label: `${u.label} の一件`, from: u.from });
export const denied = (v: V): V =>
  v instanceof Unknown
    ? (v.denied ??
      new Unknown(`!${v.key}`, {
        label: `「${v.label}」でない`,
        from: v.from,
        denied: v,
        ...(v.parts ? { parts: v.parts } : {}),
      }))
    : !v;
/** 同じ値か。 */
export function same(a: V, b: V): V {
  if (!(a instanceof Unknown) && !(b instanceof Unknown)) {
    if (a instanceof Choice || b instanceof Choice)
      return derived(
        `${textOf(a)}===${textOf(b)}`,
        `${textOf(a, true)} が ${textOf(b, true)}`,
        a,
        b,
      );
    return identical(a, b);
  }
  if (textOf(a) === textOf(b)) return true;
  const [of, to] = a instanceof Unknown ? [a, b] : [b as Unknown, a];
  return new Unknown(`${of.key}===${textOf(to)}`, {
    label: `${of.label} が ${textOf(to, true)}`,
    from: [...of.from, ...sourcesOf(to)],
    same: { of: of.key, to },
  });
}
