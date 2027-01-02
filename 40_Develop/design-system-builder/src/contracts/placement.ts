/**
 * 構成の検査と、配置の一覧。
 *
 * @responsibility 部位・公開入力・差し込み先・操作・計算の名前と型を照合し、誤りをまとめて知らせる。描画・見本・生成物を読まずに、構造と利用先を取り出せる形にする。
 * @trace ARCH-000003
 */

import type { Definition } from "./attributes.ts";
import { builtIn, isBuiltIn, isReference } from "./built-in.ts";
import {
  type Act,
  type Bind,
  type Call,
  type Composed,
  conditionText,
  type Each,
  type Event,
  type Filled,
  isMarker,
  type Marker,
  type PartNode,
  type Placed,
  placeConditions,
  type Repeat,
  type SlotNode,
  setterOf,
  suppliedTypes,
  type Test,
  type Value,
  valueText,
} from "./composition.ts";
import {
  demandTypes,
  fieldWrong,
  fit,
  interfaceOf,
  promisesOf,
  relayed,
  slotsIn,
  unfit,
  wide as widened,
} from "./interface.ts";
import { movedText } from "./moved.ts";
import { must } from "./must.ts";
import { warn } from "./notice.ts";
import {
  basics,
  type Contract,
  callable,
  demands,
  elementOf,
  type InputSpec,
  type Inputs,
  inputShape,
  isBasic,
  isEventType,
  isSlot,
  isSlots,
  type Look,
  mismatch,
  opaque,
  ownedContract,
  ownedInput,
  ownedTypes,
  type Pact,
  passed,
  type Shape,
  shapeOf,
  specOf,
  speaks as spoken,
  type Types,
  unknown,
} from "./shape.ts";
/** 置けるものの公開入口。owner は部品の技術名か、画面・UI が生成する描画の名前。 */
export type Entry = {
  /** 画面・UI の ID。画面と UI は、名前ではなく ID で置く。Variant と見た目の指定は持たない。 */
  id?: string;
  owner: string;
  variants: readonly string[];
  inputs: Inputs | undefined;
  types: Types;
  /** 置いた側から呼べる、公開の処理。 */
  methods: Readonly<Record<string, Contract>>;
  /** 公開していない処理の名前。足りない理由の説明にだけ使う。 */
  hidden: readonly string[];
};
/** variant は、置くものが画面・UI のときは空。 */
export type Target = Entry & { variant: string };
/** 構成を持つもの。parts は部品の定義だけが持ち、部位から「部品.Variant」を返す。 */
export type Subject = Composed & {
  /** 誤りの説明に使う場所。 */
  where: string;
  name: string;
  /** 構成の外で使う値（UI の外観の適用など）。 */
  also?: Readonly<Record<string, Value>>;
  /** 部位 → 部品.Variant。部品の定義ではないとき（UI・画面）は undefined。 */
  parts?: ReadonlyMap<string, string>;
  /** 配置の名前 → 置いた部品。同じ部位に、Variant ごとに別の部品を置くときに見分ける。 */
  places?: ReadonlyMap<string, string>;
  /** 部品の Variant。 */
  variants?: readonly string[] | undefined;
  /** Variant → 選ぶ入力の値。 */
  selects?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
};
/** 処理と call から呼べる配置。 */
export type Place = {
  /** 説明に使う、置いたもの。 */
  of: string;
  methods: Readonly<Record<string, Contract & { sure?: boolean }>>;
  /** 条件や差し込み先により、置かれていないことがある。 */
  loose: boolean;
  /** 囲む繰り返しのキー。外側から順。 */
  keys: readonly Value[];
  /** 囲む配置と自身の、同じ中身とみなす範囲。外側から順。どれかが替わると、置き直しになる。 */
  whole: readonly Value[];
};
/** 契約に対応する配置。lacks は、契約の処理か通知を持つのに、対応を書いていない配置。 */
export type Supporters = {
  pact: Pact;
  places: readonly string[];
  lacks: readonly string[];
};
export type Slot = {
  /** 差し込み先が値を渡す・処理を求めるか。中身は、受け取るものを名前で読む関数になる。 */
  asks: boolean;
  /** 中身が読む、差し込み先が渡すものの名前。 */
  reads: readonly string[];
  /** 中身の部品の公開の処理を、差し込み先へ渡すか。 */
  serves: boolean;
  /** 必要な数。 */
  count?: number;
  nodes: readonly Resolved[];
  /** 並びの差し込み先の、要素ごとの中身。 */
  items?: readonly Slot[];
};
const plainSlot = (nodes: readonly Resolved[]): Slot => ({
  asks: false,
  reads: [],
  serves: false,
  nodes,
});
/** 図柄のキーを受ける入力の型。一覧は UI の Assets/Icons が持ち、registry/context.ts が型を作る。 */
export const iconType = "IconKey";
/** 図柄のキーを受ける入力へ渡した値。key がないのは、計算して選ぶとき。 */
export type IconUse = {
  key?: string;
  /** 渡す場所（配置の ID）。 */
  at: string;
  /** 受け取る公開入口の名前。 */
  to: string;
  /** 条件によって、値が替わるか、置かれない。 */
  either: boolean;
};
/** 検査を終えた配置。 */
export type Resolved = {
  kind: "part" | "text" | "group" | "slot";
  /** 文字だけ・まとまりの配置は ID を持たない。 */
  id?: string;
  node: Placed;
  target?: Target;
  slots: ReadonlyMap<string, Slot>;
  /** 差し込まれた中身の宣言。 */
  into?: InputSpec;
  /** 渡す値の中に置いた中身。 */
  inner: readonly Resolved[];
};
/** 配置の一件。depth は親子の深さ、slot は親のどこへ差し込むか。 */
export type Placement = {
  id: string;
  kind: "part" | "built" | "slot";
  part: string;
  depth: number;
  parent?: string;
  slot?: string;
  of?: string;
  owner?: string;
  variant?: string;
  /** 切り替わる Variant の候補。 */
  variants?: readonly string[];
  when?: string;
  each?: string;
  note?: string;
  /** 渡した値と、受けた通知の行き先。名前は、置いた部品・差し込み先の側の名前。 */
  connects?: Readonly<Record<string, string>>;
};
/** 配置の種類ごとに、書ける項目。 */
const common = ["id", "when", "each", "note"],
  fields: Readonly<Record<Resolved["kind"] | "again", readonly string[]>> = {
    part: [
      ...common,
      "part",
      "of",
      "props",
      "variant",
      "identity",
      "appearance",
      "slots",
      "children",
      "root",
      "initialFocus",
      "supports",
    ],
    text: [...common, "value", "newline"],
    group: [...common, "group"],
    slot: [...common, "slot", "props"],
    again: ["when", "note", "again", "of"],
  };
/** 接続した値の説明。値のない項目は、書いていないことと同じ。 */
const connected = (
  props: Readonly<Record<string, Value | undefined>> | undefined,
): Pick<Placement, "connects"> => {
  const list = Object.entries(props ?? {}).filter(([, v]) => v !== undefined);
  return list.length
    ? {
        connects: Object.fromEntries(list.map(([k, v]) => [k, valueText(v)])),
      }
    : {};
};
export type Plan = {
  root: Resolved;
  /** 構成の値の中に置いた中身。 */
  inner: ReadonlyMap<Placed, Resolved>;
  /** 値の中に置いた中身のうち、差し込み先の要求があるもの。 */
  fills: ReadonlyMap<Filled, Slot>;
  /** 自身の差し込み先を、ほかの差し込み先へ渡す接続と、両方の宣言。 */
  relays: ReadonlyMap<Bind, { from: InputSpec; to: InputSpec }>;
  /** 展開するまで数の決まらない並び。描画が、値の決まったところで数を確かめる。 */
  counts: ReadonlyMap<object, { name: string; count: number }>;
  /** 検査した、組み合わせた値と構成の外で使う値。描画は、こちらを使う。 */
  values: Readonly<Record<string, Value>>;
  also: Readonly<Record<string, Value>>;
  placements: readonly Placement[];
  icons: readonly IconUse[];
  /** 接続の途中で、省略できる値を通る位置。 */
  loose: ReadonlyMap<Bind, readonly boolean[]>;
  /** 型の上では省けるが、置いた場所の条件で値があると分かる接続。 */
  sure: ReadonlySet<Bind>;
  /** 構成が参照する、関数で求める算出値と処理の名前。 */
  called: ReadonlySet<string>;
  /** 構成が参照しない名前。算出値・処理だけが読むことがあるため、関数を読む側が確かめる。 */
  idle: readonly string[];
  /** 値があるかを調べる条件の、値の種類。open は、計算の結果など、構成からは型が決まらない値。 */
  tests: ReadonlyMap<Test, "text" | "str" | "slot" | "list" | "other" | "open">;
  /** 省略できる操作の接続。 */
  maybe: ReadonlySet<Act>;
  /** 中身が契約に対応するときだけある処理を呼ぶ接続。 */
  unsure: ReadonlySet<Act>;
  /** 引数を書かない操作の接続が受け取る値の数。 */
  wants: ReadonlyMap<Event, number>;
  /** 起きた操作が決めた数の値だけを渡す接続。受け側が省ける引数を多く持つとき、描画が余分に渡した値（ブラウザーのイベントなど）を通さない。 */
  trims: ReadonlyMap<Event | Bind, { count: number; maybe: boolean }>;
  /** 文言を含む値を、表示する文字へ解いてから渡す位置。ほかの位置では、文言のまま渡す。 */
  says: ReadonlySet<object>;
  /** 文言へ渡した引数の型。意味 ID の定義と照らす。 */
  strings: readonly {
    at: string;
    id: string;
    given: Readonly<Record<string, Shape>>;
  }[];
  /** 条件で、中身があると分かっている差し込み先の配置。 */
  filled: ReadonlySet<Placed>;
  /** 公開の処理を呼べる配置。 */
  places: ReadonlyMap<string, Place>;
  /** 契約の名前 → 対応する配置。 */
  supporters: ReadonlyMap<string, Supporters>;
  /** 構成が直に呼ぶか、置いたときに焦点を移す配置。 */
  reached: ReadonlySet<string>;
  /** ほかの配置の名前や説明になる配置 → 囲む繰り返しのキー。 */
  referred: ReadonlyMap<string, readonly Value[]>;
  /** 生成するコードで変数・引数になる名前。生成するコードの名前と重ならないことを確かめる。 */
  names: ReadonlySet<string>;
};
type Scope = ReadonlyMap<string, InputSpec>;
/** 値の中に、起きた操作の値があるか。 */
export const raises = (v: Value): number[] =>
  !v || typeof v !== "object"
    ? []
    : isMarker(v) && v.$ === "raised"
      ? [v.at]
      : isMarker(v) && v.$ === "nodes"
        ? []
        : Object.values(v as Record<string, Value>).flatMap(raises);
/** 値・条件が、指定した名前の値を読むか。 */
export const mentions = (v: unknown, names: readonly string[]): boolean =>
  !!v &&
  typeof v === "object" &&
  ((isMarker(v) &&
    (v.$ === "bind" || v.$ === "event") &&
    names.includes(must(v.path.split(".")[0]))) ||
    Object.values(v).some((x) => mentions(x, names)));
/** 繰り返しの項目を読まない条件。並びを読む前に確かめる。 */
export const outside = (n: {
  when?: Test | undefined;
  each?: Each | undefined;
}): boolean =>
  !!n.when &&
  !!n.each &&
  !mentions(n.when, [n.each.as, ...(n.each.index ? [n.each.index] : [])]);
/** 同じ接続を変数で共有した定義でも、置いた場所ごとに分けて調べられるようにする。 */
const apart = <T>(v: T): T =>
  Array.isArray(v)
    ? (v.map(apart) as T)
    : v && typeof v === "object"
      ? (Object.fromEntries(
          Object.entries(v).map(([k, x]) => [k, apart(x as unknown)]),
        ) as T)
      : v;
/** 操作の接続か、条件で選ぶ操作の接続。 */
const isAct = (v: Value): boolean =>
  isMarker(v) &&
  (v.$ === "event" ||
    v.$ === "call" ||
    v.$ === "sequence" ||
    (v.$ === "choose" && (isAct(v.to) || isAct(v.other))));
const isEvent = (s: InputSpec | undefined) => !!s && /^event\??$/.test(s.type);
export function plan(
  subject: Subject,
  entry: (of: string) => Target | undefined,
): Plan {
  const wrong: string[] = [],
    {
      inputs = {},
      types = {},
      states = {},
      conditions = {},
      methods = {},
      where,
    } = subject,
    values = apart(subject.values ?? {}),
    also = apart(subject.also ?? {}),
    root = apart(subject.composition),
    placedParts = new Set<string>(),
    ids = new Set<string>(),
    computed = subject.computed ?? {},
    typed = subject.typed ?? {},
    called = new Set<string>(),
    tests = new Map<
      Test,
      "text" | "str" | "slot" | "list" | "other" | "open"
    >(),
    maybe = new Set<Act>(),
    unsure = new Set<Act>(),
    fills = new Map<Filled, Slot>(),
    relays = new Map<Bind, { from: InputSpec; to: InputSpec }>(),
    counts = new Map<object, { name: string; count: number }>(),
    /** 接続から読んだ値の宣言。 */
    heard = new Set<InputSpec>(),
    borrowed = new Map<string, Types | undefined>(),
    places = new Map<string, Place>(),
    supporters = new Map(
      Object.entries(subject.pacts ?? {}).map(([k, pact]) => [
        k,
        { pact, places: [] as string[], lacks: [] as string[] },
      ]),
    ),
    reached = new Set<string>(),
    calls: (() => void)[] = [],
    wants = new Map<Event, number>(),
    trims = new Map<Event | Bind, { count: number; maybe: boolean }>(),
    filled = new Set<Placed>(),
    says = new Set<object>(),
    strings: {
      at: string;
      id: string;
      given: Readonly<Record<string, Shape>>;
    }[] = [],
    names = new Set<string>(),
    referred = new Map<string, readonly Value[]>(),
    rows = new Map<string, readonly Value[]>(),
    sure = new Set<Bind>(),
    placements: Placement[] = [],
    inner = new Map<Placed, Resolved>(),
    loose = new Map<Bind, readonly boolean[]>(),
    known = new Map<string, Shape>();
  const used = new Set<string>();
  let held: Resolved[] = [],
    /** 要求のある差し込み先を、値として読めない場所か。 */
    bare = false,
    /** 文言を、文字へ解かずに渡す場所か。 */
    whole = false;
  /** 文言の扱いを決めて調べる。 */
  const as = <T>(keep: boolean, run: () => T): T => {
    const was = whole;
    whole = keep;
    try {
      return run();
    } finally {
      whole = was;
    }
  };
  const fail = (at: string, why: string) => {
    wrong.push(`${at}：${why}`);
  };
  /** ほかの部品・画面・UI が持つ型。名前には、所有者の名前が付く。 */
  const lookup = (name: string): Types[string] | undefined => {
    if (Object.hasOwn(types, name)) return types[name];
    if (Object.hasOwn(suppliedTypes, name))
      return (suppliedTypes as Types)[name];
    const [owner = "", own] = name.split(".");
    if (!own) return;
    if (!borrowed.has(owner)) {
      const e = entry(owner);
      borrowed.set(owner, e && ownedTypes(owner, e.types));
    }
    return borrowed.get(owner)?.[name];
  };
  const look: Look = Object.assign((name: string) => lookup(name), {
      field: (a: InputSpec, b: InputSpec) => fieldWrong(look)(a, b),
    }),
    /** 名前付きの型まで開いた形。 */
    wide = (s: Shape): Shape => widened(s, look),
    unlike = (from: Shape, to: Shape, ..._: readonly string[]) =>
      mismatch(from, to, look);
  /** 文言を含み得る型か。 */
  const speaks = (s: Shape): boolean => spoken(s, look);
  /** 文言のまま渡した値を、文字だけを受ける操作が受け取らないこと。 */
  const muted = (from: Shape, to: Shape): string | undefined =>
    speaks(from) && !speaks(to) && to.any.length
      ? "文言を、文字だけを受ける引数へそのまま渡している（引数を書いて渡す）"
      : undefined;
  const shape = (name: string, at: string): Shape => {
    if (name === "unknown") return unknown;
    const cached = known.get(name);
    if (cached) return cached;
    let s = unknown;
    try {
      s = shapeOf(name);
    } catch (e) {
      fail(at, (e as Error).message);
    }
    for (const x of s.any)
      if (
        !x.name.includes(".") &&
        !Object.hasOwn(types, x.name) &&
        !Object.hasOwn(suppliedTypes, x.name) &&
        !([...basics, ...opaque] as readonly string[]).includes(x.name)
      )
        fail(at, `型がない ${x.name}`);
    known.set(name, s);
    return s;
  };
  const scope = new Map<string, InputSpec>();
  const declare = (
    name: string,
    spec: InputSpec,
    at: string,
    variable = true,
  ) => {
    if (!/^[a-z][A-Za-z0-9]*$/.test(name))
      fail(at, `名前の書き方が不正 ${name}`);
    if (scope.has(name)) fail(`${where} の${at}`, `同じ名前が二つある ${name}`);
    if (variable) names.add(name);
    scope.set(name, spec);
  };
  for (const [k, v] of Object.entries(inputs)) {
    const s = specOf(v);
    declare(k, s, "公開入力");
    shape(s.type, `公開入力 ${k}`);
    // 中身への要求に書いた型は、所有者の定義から読めること。中身と親を、別々に検査するため。
    for (const [name, list] of demandTypes(s))
      for (const t of list) {
        shape(t, `公開入力 ${k}.${name}`);
        for (const x of shapeOf(t).any)
          if (x.name.includes(".") && !lookup(x.name))
            fail(`公開入力 ${k}.${name}`, `型がない ${x.name}`);
      }
  }
  // 選ばれている Variant。Variant が一つの部品には、見分ける値がない。
  if ((subject.variants?.length ?? 0) > 1)
    declare(
      "variant",
      { type: "text", of: must(subject.variants) },
      "Variant",
      false,
    );
  for (const [k, v] of Object.entries(states)) {
    declare(k, specOf(v), "状態");
    shape(specOf(v).type, `状態 ${k}`);
  }
  for (const [k, on] of Object.entries(conditions))
    declare(k, { type: placeConditions[on] }, "表示条件");
  for (const [k, s] of Object.entries(states)) {
    names.add(setterOf(k));
    for (const path of s.resets ?? []) {
      const head = must(path.split(".")[0]),
        own = inputs[head];
      if (own === undefined && !Object.hasOwn(conditions, head))
        fail(`${where} の状態 ${k}`, `状態を戻す入力がない ${path}`);
      else if (own !== undefined && isEvent(specOf(own)))
        fail(`${where} の状態 ${k}`, `状態を戻す値が通知 ${path}`);
    }
    if (s.remember !== undefined) {
      const own = inputs[s.remember];
      if (own === undefined || !/^text\??$/.test(specOf(own).type))
        fail(
          `${where} の状態 ${k}`,
          `覚える名前を受け取る文字の入力がない ${s.remember}`,
        );
    }
  }
  for (const k of Object.keys(computed)) {
    declare(k, { type: typed[k] ?? "unknown" }, "算出値", false);
    if (typed[k]) shape(typed[k], `算出値 ${k}`);
  }
  for (const [k, { args, returns }] of Object.entries(methods)) {
    declare(
      k,
      {
        type: "event",
        ...(args ? { args } : {}),
        ...(returns === undefined ? {} : { returns }),
      },
      "処理",
      false,
    );
    for (const t of [
      ...(args ?? []),
      ...(returns === undefined ? [] : [returns]),
    ])
      shape(t, `処理 ${k}`);
  }
  /** 接続の先の型。見つからなければ知らせる。 */
  const reach = (
    b: Bind,
    { scope: s, given, fixed }: Told,
    at: string,
  ): InputSpec | undefined => {
    const [head = "", ...rest] = b.path.split("."),
      start = s.get(head);
    if (!start) {
      fail(at, `接続先がない ${b.path}`);
      return;
    }
    used.add(head);
    heard.add(start);
    if (s.get(head) === scope.get(head)) {
      if (Object.hasOwn(computed, head) || Object.hasOwn(methods, head))
        called.add(head);
      if (Object.hasOwn(computed, head) && !typed[head]) {
        // 型を書かない算出値の型は、関数が決める。項目の有無は、生成したコードの型検査が確かめる。
        loose.set(b, []);
        return;
      }
    }
    let spec: InputSpec | undefined = start;
    const steps: boolean[] = [];
    for (const key of rest) {
      const now: Shape = spec ? shape(spec.type, at) : unknown;
      // 条件が成り立つ場所では、値があると分かる。
      steps.push(
        now.optional &&
          !given.has([head, ...rest.slice(0, steps.length)].join(".")),
      );
      // 並びから直に読めるのは件数だけ。
      if (now.any.length && now.any.every((x) => x.list)) {
        if (key !== "length") {
          fail(at, `並びにない項目 ${b.path}`);
          return;
        }
        spec = { type: "number" };
        continue;
      }
      const names = now.any.map((x) => x.name),
        spots = names.map(lookup).filter((t) => t !== undefined);
      if (!spots.length) {
        if (
          names.length &&
          names.every((n) => /^(text|number|boolean)$/.test(n))
        )
          fail(at, `項目を持たない値 ${b.path}`);
        spec = undefined;
        continue;
      }
      const path = [head, ...rest.slice(0, steps.length - 1)].join("."),
        all = spots.flatMap((t) =>
          (Array.isArray(t) ? (t as readonly unknown[]) : [t]).filter(
            (x): x is Readonly<Record<string, unknown>> =>
              !!x && typeof x === "object",
          ),
        ),
        // 条件で種類を決めた場所では、その種類の記録だけを見る。
        kinds = all.filter((x) =>
          Object.entries(x).every(([k, list]) => {
            const only = fixed.get(`${path}.${k}`);
            return (
              only === undefined ||
              !Array.isArray(list) ||
              (list as readonly unknown[]).includes(only)
            );
          }),
        ),
        found = kinds.map((x) => x[key]),
        hits = found.filter((x) => x !== undefined),
        [hit] = hits;
      if (hit === undefined) {
        fail(
          at,
          all.some((x) => x[key] !== undefined)
            ? `この種類にない項目 ${b.path}`
            : `型にない項目 ${b.path}`,
        );
        return;
      }
      if (hits.length < found.length) {
        fail(
          at,
          `一部の種類だけが持つ項目 ${b.path}（when と equals で種類を決めた中で読む）`,
        );
        return;
      }
      spec =
        typeof hit === "string"
          ? // 種類ごとに型が違う項目は、どれかの型とする。
            {
              type: hits.every((x) => x === hit)
                ? hit
                : hits.every((x) => typeof x === "string")
                  ? `${[...new Set(hits.map((x) => String(x).replace(/\?$/, "")))].join("|")}${hits.some((x) => String(x).endsWith("?")) ? "?" : ""}`
                  : "unknown",
            }
          : Array.isArray(hit)
            ? hits.every(Array.isArray)
              ? fieldOf([...new Set(hits.flat())])
              : undefined
            : (hit as InputSpec);
    }
    loose.set(b, steps);
    return spec;
  };
  type Told = {
    scope: Scope;
    given: ReadonlySet<string>;
    /** 条件で一つに決まった値。種類を持つ記録の、どの種類かを見分ける。 */
    fixed: ReadonlyMap<string, string | number>;
    /** 囲む繰り返しのキー。 */
    keys: readonly Value[];
    /** 囲む配置の、同じ中身とみなす範囲。 */
    whole: readonly Value[];
    /** 置かれないことがあるか。 */
    loose: boolean;
    /** 起きた操作が渡す値の型。操作の引数の中だけにある。 */
    raised?: readonly string[];
  };
  /** 値の型。分からなければ undefined。 */
  function typeOf(v: Value, told: Told, at: string): Shape {
    if (v === undefined) return { any: [], optional: true };
    if (v === null) return shape("empty", at);
    if (typeof v === "string") return { ...shape("text", at), choices: [v] };
    if (typeof v === "number") return { ...shape("number", at), choices: [v] };
    if (typeof v === "boolean") return shape("boolean", at);
    if (Array.isArray(v)) {
      for (const x of v as readonly Value[]) typeOf(x, told, at);
      return unknown;
    }
    if (!isMarker(v)) {
      for (const [k, x] of Object.entries(v)) typeOf(x, told, `${at}.${k}`);
      return unknown;
    }
    const m: Marker = v;
    switch (m.$) {
      case "bind": {
        // 組み合わせた値は、型が一つに決まらなくても、条件で確かめた場所では値がある。
        if (Object.hasOwn(values, m.path) && told.given.has(m.path))
          sure.add(m);
        const spec = reach(m, told, at);
        if (!spec) return unknown;
        if (bare && isSlot(spec.type) && demands(spec))
          fail(
            at,
            `要求のある差し込み先は、値として組み合わせられない ${m.path}（slot の配置で置く）`,
          );
        const s = {
          ...wide(shape(spec.type, at)),
          ...(spec.of ? { choices: spec.of } : {}),
        };
        // 値があることを確かめた後は、空（null）でもない。
        const given = told.given.has(m.path),
          empty = s.any.some((x) => x.name === "empty" && !x.list);
        if ((s.optional || empty) && given) sure.add(m);
        if (!whole && speaks(s)) says.add(m);
        return given || spec.default !== undefined
          ? {
              ...s,
              optional: false,
              any:
                given && s.any.length > 1
                  ? s.any.filter((x) => x.name !== "empty" || x.list)
                  : s.any,
            }
          : s;
      }
      case "event":
        checkEvent(m, undefined, told, at);
        return shape("event", at);
      case "raised": {
        const t = told.raised?.[m.at];
        if (t === undefined) fail(at, "操作が渡さない値を使っている");
        if (t !== undefined && !whole && speaks(shapeOf(t))) says.add(m);
        return t === undefined ? unknown : shapeOf(t);
      }
      case "str": {
        if (!whole) says.add(m);
        strings.push({
          at,
          id: m.id,
          given: as(true, () =>
            Object.fromEntries(
              Object.entries(m.params ?? {}).map(([k, x]) => [
                k,
                argument(x, told, `${at} ${m.id}.${k}`),
              ]),
            ),
          ),
        });
        return shape(whole ? "str" : "text", at);
      }
      case "call":
        checkCall(m, undefined, told, at);
        return shape("event", at);
      case "sequence":
        for (const e of m.events) checkAct(e, undefined, told, at);
        return shape("event", at);
      case "choose": {
        test(m.when, told, at);
        const a = typeOf(m.to, narrow(m.when, told), at),
          b = typeOf(m.other, told, at);
        if (!a.any.length || (!b.any.length && m.other !== undefined))
          return unknown;
        return {
          any: [...a.any, ...b.any],
          optional: a.optional || b.optional,
          ...(a.choices && (b.choices || m.other === undefined)
            ? { choices: [...a.choices, ...(b.choices ?? [])] }
            : {}),
        };
      }
      case "concat":
        as(false, () => {
          for (const x of m.of) typeOf(x, told, at);
        });
        return shape("text", at);
      case "repeat":
        typeOf(m.item, each(m.each, told, at), at);
        return unknown;
      case "nodes":
        lay(m, told);
        return shape("slot", at);
      case "style":
        if (!subject.parts)
          fail(at, `自身の属性を持てるのは部品だけ ${m.path}`);
        return unknown;
      default:
        test(m, told, at);
        return shape("boolean", at);
    }
  }
  /** 文言へ渡す引数の型。並びは要素まで調べ、途中の値がないことがある接続は、省略できる値とする。 */
  function argument(v: Value, told: Told, at: string): Shape {
    if (Array.isArray(v) || (isMarker(v) && v.$ === "repeat")) {
      const items = Array.isArray(v)
          ? (v as readonly Value[]).map((x) => argument(x, told, at))
          : [
              argument(
                (v as Repeat).item,
                each((v as Repeat).each, told, at),
                at,
              ),
            ],
        any = items.flatMap((x) => x.any);
      if (items.some((x) => !x.any.length)) return unknown;
      return {
        any: (any.length ? any : shapeOf("text").any).map((x) => ({
          // 並びの中の並びは、文字ではない。
          name: x.list ? `${x.name}[]` : x.name,
          list: true,
        })),
        optional: items.some((x) => x.optional),
      };
    }
    if (isMarker(v) && v.$ === "choose") {
      test(v.when, told, at);
      const a = argument(v.to, narrow(v.when, told), at),
        b = argument(v.other, told, at);
      return a.any.length && (b.any.length || v.other === undefined)
        ? { any: [...a.any, ...b.any], optional: a.optional || b.optional }
        : unknown;
    }
    const s = typeOf(v, told, at);
    return isMarker(v) &&
      v.$ === "bind" &&
      !told.given.has(v.path) &&
      loose.get(v)?.some(Boolean)
      ? { ...s, optional: true }
      : s;
  }
  /** 値の中に置いた中身。 */
  function lay(m: Filled, told: Told): readonly Resolved[] {
    return m.nodes.map((n) => {
      const made = visit(n, { ...told, loose: true }, spotNow);
      inner.set(n, made);
      held.push(made);
      return made;
    });
  }
  /** 接続先が答えを求めるとき、操作が返す値を比べる。absent は、接続先がなく、答えないことがあるか。 */
  function checkReturn(
    e: Act,
    returns: string | undefined,
    to: InputSpec | undefined,
    absent: boolean,
    at: string,
  ): void {
    if (to?.returns === undefined) return;
    const why =
      returns === undefined
        ? "値を返さない"
        : unlike(
            {
              ...wide(shapeOf(returns)),
              ...(absent ? { optional: true } : {}),
            },
            wide(shapeOf(to.returns)),
          );
    if (why) fail(at, `操作の戻り値が合わない ${e.path}：${why}`);
  }
  function checkEvent(
    e: Event,
    to: InputSpec | undefined,
    told: Told,
    at: string,
  ): void {
    const spec = reach({ $: "bind", path: e.path }, told, at);
    if (!spec) return;
    if (!isEvent(spec)) {
      fail(at, `操作ではない ${e.path}`);
      return;
    }
    if (spec.type.endsWith("?") && !told.given.has(e.path)) maybe.add(e);
    if (spec.returns !== undefined) shape(spec.returns, at);
    // 省ける通知どうしは、通知そのものがないだけで、答えを省くことにはならない。
    if (maybe.has(e) && to && !to.type.endsWith("?"))
      fail(at, `省ける通知を、必ず要る接続先へ渡している ${e.path}`);
    checkReturn(e, spec.returns, to, false, at);
    const takes = spec.args;
    if (!e.args && to && (takes?.length ?? 0) > (to.args?.length ?? 0))
      trims.set(e, { count: to.args?.length ?? 0, maybe: maybe.has(e) });
    // 起きた操作が渡さない、省ける引数は求めない。
    wants.set(
      e,
      Math.min(takes?.length ?? 0, to ? (to.args?.length ?? 0) : Infinity),
    );
    if (e.args) {
      const told2 = { ...told, raised: to?.args ?? told.raised ?? [] },
        given = e.args.map((a, i) => {
          const to = takes?.[i];
          return as(!!to && speaks(shapeOf(to)), () => typeOf(a, told2, at));
        });
      if (
        takes &&
        (given.length > takes.length ||
          takes.slice(given.length).some((t) => !t.endsWith("?")))
      )
        fail(
          at,
          `操作の引数の数が違う ${e.path} ${given.length} → ${takes.length}`,
        );
      takes?.forEach((w, i) => {
        if (i >= given.length) return;
        const arg = must(e.args)[i],
          why =
            given[i] &&
            (isMarker(arg) && arg.$ === "raised" ? unlikeRaised : unlike)(
              given[i],
              wide(shape(w, at)),
              at,
              e.path,
            );
        if (why) fail(at, `操作の引数が合わない ${e.path}：${why}`);
      });
    } else if (takes?.length && to) {
      const count = to.args?.length ?? 0;
      if (takes.slice(count).some((t) => !t.endsWith("?")))
        fail(at, `操作の引数が足りない ${e.path}`);
      else
        takes.slice(0, count).forEach((w, i) => {
          const from = shapeOf(must(to.args?.[i])),
            why =
              muted(from, shape(w, at)) ??
              unlikeRaised(wide(from), wide(shape(w, at)), at, e.path);
          if (why) fail(at, `操作の引数が合わない ${e.path}：${why}`);
        });
    }
  }
  /** 起きた操作が渡す値を、受け側と比べる。汎用の部品（タブなど）は、渡した候補のどれかを文字として返す。
   *  候補が受け側の選択肢に収まるかは、部品の宣言だけでは決まらないため、誤りとは分けて知らせる。 */
  function unlikeRaised(
    from: Shape,
    to: Shape,
    at: string,
    name: string,
  ): string | undefined {
    const why = unlike(from, to),
      [one] = to.any,
      known = one && !one.list ? lookup(one.name) : undefined,
      takes =
        to.choices ??
        (Array.isArray(known) &&
        (known as readonly unknown[]).every((x) => typeof x !== "object")
          ? (known as readonly (string | number)[])
          : undefined);
    if (
      !why ||
      from.choices ||
      !takes ||
      !from.any.every((x) => isBasic(x.name))
    )
      return why;
    const left = unlike({ ...from, choices: takes }, to);
    if (!left)
      warn(
        "unsettled",
        where,
        at.startsWith(`${where} `) ? at.slice(where.length + 1) : at,
        name,
        `受ける側の選択肢（${takes.join("・")}）に収まるかは、部品の宣言からは決まらない`,
      );
    return left;
  }
  const checkAct = (
    e: Act,
    to: InputSpec | undefined,
    told: Told,
    at: string,
  ): void =>
    e.$ === "call" ? checkCall(e, to, told, at) : checkEvent(e, to, told, at);
  /** 置いた部品の公開の処理を呼ぶ接続。呼ぶ先は後ろに置いてあることもあるため、すべての配置を見た後に確かめる。 */
  function checkCall(
    e: Call,
    to: InputSpec | undefined,
    told: Told,
    at: string,
  ): void {
    const told2 = { ...told, raised: to?.args ?? told.raised ?? [] },
      given = as(false, () => (e.args ?? []).map((a) => typeOf(a, told2, at))),
      [id = "", method = "", ...rest] = e.path.split(".");
    reached.add(id);
    calls.push(() => {
      const p = places.get(id),
        no = (why: string) => fail(at, `${why} ${e.path}`);
      if (!ids.has(id)) return no("呼ぶ配置がない");
      if (!p) return no("公開の処理を持たない配置を呼んでいる");
      if (rest.length || !method) return no("呼ぶ処理は「配置.処理」で書く");
      const wanted = p.methods[method];
      if (!wanted) return no(`${p.of} が公開していない処理を呼んでいる`);
      if (p.keys.length) return no("繰り返しの配置は、どれを呼ぶか決まらない");
      if (p.loose) maybe.add(e);
      if (wanted.sure === false) unsure.add(e);
      checkReturn(e, wanted.returns, to, maybe.has(e) || unsure.has(e), at);
      const args = wanted.args ?? [];
      if (
        given.length > args.length ||
        args.slice(given.length).some((t) => !t.endsWith("?"))
      )
        return no(`引数の数が違う ${given.length} → ${args.length}`);
      given.forEach((g, i) => {
        const why = unlike(g, wide(shapeOf(must(args[i]))));
        if (why) no(`引数が合わない（${why}）`);
      });
      return;
    });
  }
  function test(t: Test, told: Told, at: string): void {
    switch (t.$) {
      case "present": {
        const was = bare;
        bare = false;
        const { any } = as(true, () => typeOf(t.of, told, at));
        bare = was;
        tests.set(
          t,
          !any.length
            ? "open"
            : any.some((x) => x.list)
              ? "list"
              : any.some((x) => x.name === "slot")
                ? // 値を受け取る中身は、呼ぶまで空かどうかが決まらない。
                  t.of &&
                  isMarker(t.of) &&
                  t.of.$ === "bind" &&
                  demands(told.scope.get(t.of.path) ?? { type: "slot" })
                  ? "other"
                  : "slot"
                : any.some((x) => x.name === "text")
                  ? "text"
                  : any.some((x) => x.name === "str")
                    ? "str"
                    : "other",
        );
        break;
      }
      case "equals": {
        const [a, b] = as(true, () => [
            typeOf(t.of, told, at),
            typeOf(t.to, told, at),
          ]) as [Shape, Shape],
          out = a.choices && b.choices?.filter((x) => !a.choices?.includes(x));
        if (speaks(a) || speaks(b))
          fail(at, "文言は比べられない（技術値で比べる）");
        if (out?.length) fail(at, `条件の値がない ${out.join("・")}`);
        // 文字・数・真偽・並びのうち重ならないものどうしは、いつも等しくない。
        const names = [a, b].map((s) =>
            s.any.map((x) => (x.list ? "並び" : x.name)),
          ),
          [left = [], right = []] = names;
        if (
          names.every(
            (list) =>
              list.length &&
              list.every((x) => /^(text|number|boolean|並び)$/.test(x)),
          ) &&
          !left.some((x) => right.includes(x))
        )
          fail(at, `条件の型が違う ${left.join("|")} と ${right.join("|")}`);
        break;
      }
      case "not":
        test(t.of, told, at);
        break;
      case "all": {
        let now = told;
        for (const x of t.of) {
          test(x, now, at);
          now = narrow(x, now);
        }
        break;
      }
      case "any":
        for (const x of t.of) test(x, told, at);
        break;
      case "given":
        if (!subject.parts)
          fail(at, `自身の属性を持てるのは部品だけ ${t.path}`);
        break;
      default:
        typeOf(t, told, at);
    }
  }
  /** 条件が成り立つ場所で、値があると分かる接続と、一つに決まる値。 */
  function narrow(t: Test | undefined, told: Told): Told {
    const found: string[] = [],
      fixed = new Map(told.fixed),
      look = (x: Test): void => {
        if (x.$ === "present" && isMarker(x.of) && x.of.$ === "bind")
          found.push(x.of.path);
        else if (x.$ === "bind") found.push(x.path);
        else if (
          x.$ === "equals" &&
          isMarker(x.of) &&
          x.of.$ === "bind" &&
          (typeof x.to === "string" || typeof x.to === "number")
        ) {
          found.push(x.of.path);
          fixed.set(x.of.path, x.to);
        } else if (x.$ === "all") x.of.forEach(look);
      };
    if (t) look(t);
    // 奥の項目があれば、手前の値もある。
    const all = found.flatMap((path) => {
      const keys = path.split(".");
      return keys.map((_, i) => keys.slice(0, i + 1).join("."));
    });
    return all.length
      ? { ...told, fixed, given: new Set([...told.given, ...all]) }
      : told;
  }
  function each(e: Each, told: Told, at: string): Told {
    const of = as(true, () => typeOf(e.of, told, at));
    if (of.any.length && !of.any.every((x) => x.list))
      fail(at, "並びではない値の繰り返し");
    if (of.any.length && of.optional)
      fail(
        at,
        "省略できる並びの繰り返し（値があることを、項目を読まない when で確かめる）",
      );
    const item =
        of.any.length === 1 && of.any[0]?.list ? of.any[0].name : undefined,
      next = new Map(told.scope),
      // 並びの差し込み先の要素は、要素一つ分の要求を引き継ぐ。
      whole =
        isMarker(e.of) && e.of.$ === "bind"
          ? told.scope.get(e.of.path)
          : undefined;
    for (const [name, type] of [
      [e.as, item],
      [e.index, "number"],
    ] as const) {
      if (!name) continue;
      if (next.has(name))
        fail(`${where} の${at}`, `同じ名前が二つある ${name}`);
      names.add(name);
      next.set(
        name,
        name === e.as && whole && isSlots(whole.type)
          ? elementOf(whole)
          : { type: type ?? "unknown" },
      );
    }
    const inside = { ...told, scope: next, keys: [...told.keys, e.key] };
    if (e.key === undefined) fail(at, "繰り返しの安定キーがない");
    else if (speaks(as(true, () => typeOf(e.key, inside, at))))
      fail(at, "繰り返しの安定キーに文言を使っている（技術値を使う）");
    if (e.only !== undefined) as(true, () => typeOf(e.only, told, at));
    return inside;
  }
  type Spot = { at: string; depth: number; parent?: string; slot?: string };
  let spotNow: Spot = { at: where, depth: 0 },
    /** 条件で選ぶ値の中か。 */
    branched = false;
  const icons: IconUse[] = [];
  /** 条件で要素がなくなり得る配置。まとまりは、中まで見る。 */
  const vanishes = (n: Placed): boolean =>
    n.when !== undefined || ("group" in n && n.group.some(vanishes));
  /** 中身の数。まとまり（group）の中も数える。文字だけの配置は、一つの要素にはならない。 */
  function checkCount(
    list: readonly Placed[],
    count: number,
    name: string,
    told: Told,
    at: string,
    omissible: boolean,
  ): void {
    const no = (why: string) =>
        fail(at, `${name} に必要な数は ${count}（${why}）`),
      flat = (n: Placed): readonly Placed[] =>
        "group" in n && count === 1 ? n.group.flatMap(flat) : [n],
      all = list.flatMap(flat);
    if (all.some((n) => (n as PartNode).each)) {
      no("繰り返しでは、数が決まらない");
      return;
    }
    // 必ず一つを受け取る差し込み先は、条件で中身が消えると描けない。
    if (count === 1 && !omissible && list.some(vanishes)) {
      no("条件で中身がなくなる。受け手の部品ごと条件で消す");
      return;
    }
    const slots = all.filter((n): n is SlotNode => "slot" in n);
    if (slots.length) {
      // 自身の差し込み先を渡すときは、同じ数を宣言した入力だけを、そのまま渡す。
      const { slot } = must(slots[0]),
        from = told.scope.get(slot);
      if (all.length > 1) no("差し込まれた中身は、ほかの配置と並べられない");
      else if (from?.count !== count) no(`渡している ${slot} の数の宣言が違う`);
      else if (from.type.endsWith("?") && !omissible && !told.given.has(slot))
        no(`渡している ${slot} は省略できる`);
      return;
    }
    if (all.length !== count) no(`配置は ${all.length}`);
    else if (count === 1 && all.some((n) => "value" in n))
      no("文字だけの配置は、一つの要素にならない");
  }
  /** 置いたものの公開の処理。型の名前には、所有者の名前を付ける。 */
  const offeredBy = (t: Target): Readonly<Record<string, Contract>> =>
    Object.fromEntries(
      Object.entries(t.methods).map(([k, m]) => [
        k,
        ownedContract(m, t.owner, t.types),
      ]),
    );
  /** 直に置いたものが、書いた契約に対応すること。差し込み先の中身と同じ検査を使う。契約にない処理は、誤りにしない。
   *  何が置かれるかが決まっているため、対応しないものへの記載と、対応するものの書き忘れも見つける。 */
  function agree(
    supports: NonNullable<PartNode["supports"]>,
    props: Readonly<Record<string, Value>>,
    target: Target,
    id: string,
    at: string,
  ): void {
    const events = Object.entries(target.inputs ?? {}).flatMap(([k, x]) => {
      const s = ownedInput(x, target.owner, target.types);
      return isEventType(s.type) ? [[k, s] as const] : [];
    });
    const content = {
        methods: offeredBy(target),
        hidden: target.hidden,
        heard: new Set(
          events.flatMap(([k]) => (props[k] === undefined ? [] : [k])),
        ),
      },
      { wrong, served } = fit({ type: "slot", supports }, content, look);
    for (const w of wrong) fail(at, `${target.owner}：${w}`);
    for (const [name, x] of supporters) {
      if (Object.hasOwn(supports, name)) {
        if (served.includes(name)) x.places.push(id);
        else
          fail(
            at,
            `${target.owner} は、supports に書いた契約 ${name} の処理も通知も持たない`,
          );
        continue;
      }
      const has = [
        ...Object.keys(x.pact.methods ?? {}).filter((k) =>
          Object.hasOwn(content.methods, k),
        ),
        ...Object.keys(x.pact.events ?? {}).filter((k) => content.heard.has(k)),
      ];
      if (has.length)
        x.lacks.push(
          `${at}：${target.owner} は契約 ${name} の ${has.join("・")} を持つのに、配置の supports に ${name} がない`,
        );
    }
    for (const [name, p] of Object.entries(supports))
      for (const [k, own] of events) {
        const wanted = p.events?.[k],
          why = wanted && unfit(wanted, own, look);
        if (why)
          fail(at, `${target.owner}：${name} の通知の型が違う ${k}：${why}`);
      }
  }
  /** 差し込み先の要求に、中身を合わせる。to の型の名前には、所有者の名前が付いている。 */
  function fill(
    list: readonly Placed[],
    to: InputSpec,
    name: string,
    told: Told,
    at: string,
    lay: (nodes: readonly Placed[], inside: Told) => readonly Resolved[],
  ): Slot {
    const put = (inside: Told) => lay(list, inside);
    if (isSlots(to.type)) {
      const one = elementOf(to),
        // 並びの長さは、繰り返しと条件で変わる。どちらも、表示のときに実際の長さを確かめる。
        varied = list.some(
          (n) => (n as PartNode).each || (n as PartNode).when !== undefined,
        ),
        given = Object.keys(passed(one)),
        items = list.map((n, i) => {
          const { each: rows, when } = n as PartNode;
          // 並びと条件は、要素を渡す前に決まる。要素へ渡す値は、まだない。
          if (mentions([rows?.of, rows?.key, when], given))
            fail(at, `${name}[${i}] の並び・条件は、中身へ渡す値を読めない`);
          return fill([n], one, `${name}[${i}]`, told, at, lay);
        }),
        made: Slot = {
          ...plainSlot(items.flatMap((x) => x.nodes)),
          items,
          ...(to.count === undefined ? {} : { count: to.count }),
        };
      if (to.count !== undefined) {
        if (varied) counts.set(made, { name, count: to.count });
        else if (list.length !== to.count)
          fail(at, `${name} に必要な数は ${to.count}（配置は ${list.length}）`);
      }
      return made;
    }
    if (to.count !== undefined)
      checkCount(list, to.count, name, told, at, to.type.endsWith("?"));
    if (!demands(to))
      return {
        ...plainSlot(put(told)),
        ...(to.count === undefined ? {} : { count: to.count }),
      };
    const next = new Map(told.scope),
      gives = passed(to);
    for (const [k, s] of Object.entries(gives)) {
      if (next.has(k))
        fail(at, `差し込み先が渡す値と同じ名前がある ${name} ${k}`);
      names.add(k);
      next.set(k, s);
    }
    const nodes = put({ ...told, scope: next }),
      [one] = nodes,
      alone =
        nodes.length === 1 &&
        one?.kind === "part" &&
        !(one.node as PartNode).each
          ? one
          : undefined,
      reads = Object.entries(gives).flatMap(([k, s]) =>
        heard.has(s) ? [k] : [],
      ),
      asks = Object.keys(callable(to)).length > 0,
      own = alone?.target && offeredBy(alone.target),
      // 自身の差し込み先を置いたときは、差し込まれる中身がその宣言に合うことだけが分かっている。
      sent = nodes.length === 1 && one?.kind === "slot" ? one : undefined;
    if (to.methods && !alone && !sent)
      fail(at, `公開の処理を求める差し込み先には、部品を一つだけ置く ${name}`);
    const cases = sent
        ? handed(sent, gives)
        : [
            {
              methods: own ?? {},
              hidden: alone?.target?.hidden ?? [],
              heard: new Set(reads),
            },
          ],
      made = cases.map((x) => fit(to, x, look));
    for (const w of new Set(made.flatMap((x) => x.wrong)))
      fail(at, `${name}：${w}`);
    return {
      asks: true,
      reads,
      serves:
        asks &&
        (!!alone || !!sent) &&
        (!!to.methods || made.some((x) => x.served.length > 0)),
      ...(to.count === undefined ? {} : { count: to.count }),
      nodes,
    };
  }
  /** 差し込まれる中身が備える処理と、必ず接続する通知。対応してもよい契約ごとに、対応しない場合と分ける。 */
  function handed(
    r: Resolved,
    gives: Inputs,
  ): readonly {
    methods: Readonly<Record<string, Contract>>;
    heard: ReadonlySet<string>;
  }[] {
    const { into } = r,
      { props = {} } = r.node as SlotNode;
    if (!into) return [];
    const sure = Object.entries(into.events ?? {}).flatMap(([k, e]) =>
        e.optional ? [] : [k],
      ),
      all = Object.keys(into.events ?? {}),
      /** 中身の通知の接続先になっている、外側の通知。 */
      through = (names: readonly string[]) =>
        new Set(
          Object.keys(gives).filter((g) =>
            names.some((n) => mentions(props[n], [g])),
          ),
        );
    return [{}, ...Object.values(into.supports ?? {})].flatMap((p) => {
      const pact = Object.entries(p.events ?? {}).flatMap(([k, e]) =>
          e.optional ? [] : [k],
        ),
        methods = { ...into.methods, ...p.methods };
      return [sure, all].map((x) => ({
        methods,
        heard: through([...x, ...pact]),
      }));
    });
  }
  /** 記録の項目。候補の一覧は、選べる値を持つ入力として読む。 */
  const fieldOf = (x: unknown): InputSpec =>
    Array.isArray(x)
      ? {
          type: typeof x[0] === "number" ? "number" : "text",
          of: x as readonly string[],
        }
      : specOf(x as InputSpec);
  /** 定義に直に書いた記録・並び。項目ごとに、受け側の型へ接続する。 */
  function descend(
    x: Value,
    to: InputSpec,
    name: string,
    inside: Told,
    at: string,
  ): void {
    const { any } = shapeOf(to.type),
      open = any.some(
        (t) =>
          (opaque as readonly string[]).includes(t.name) ||
          (t.name === "slot" && !t.list) ||
          (!isBasic(t.name) && !lookup(t.name)),
      ),
      lists = any.filter((t) => t.list);
    if (Array.isArray(x) || (isMarker(x) && x.$ === "repeat")) {
      if (!lists.length) {
        if (open) typeOf(x, inside, `${at} ${name}`);
        else fail(at, `${name}：一つの値の入力へ、並びを渡している`);
        return;
      }
      const item: InputSpec = isSlots(to.type)
        ? elementOf(to)
        : {
            type: lists.map((t) => t.name).join("|"),
            ...(to.of ? { of: to.of } : {}),
          };
      if (Array.isArray(x)) {
        for (const [i, y] of (x as readonly Value[]).entries())
          connect(y, item, `${name}[${i}]`, inside, at);
        if (to.count !== undefined && x.length !== to.count)
          fail(at, `${name} に必要な数は ${to.count}（配置は ${x.length}）`);
      } else if (isMarker(x) && x.$ === "repeat") {
        connect(
          x.item,
          item,
          `${name}[${x.each.as}]`,
          each(x.each, inside, at),
          at,
        );
        if (to.count !== undefined) counts.set(x, { name, count: to.count });
      }
      return;
    }
    const all = any
        .filter((t) => !t.list)
        .flatMap((t) => [lookup(t.name) ?? []].flat() as readonly unknown[])
        .filter(
          (r): r is Readonly<Record<string, unknown>> =>
            !!r && typeof r === "object",
        ),
      given = Object.entries(x as Readonly<Record<string, Value>>).filter(
        ([, v]) => v !== undefined,
      );
    if (!all.length) {
      if (open) typeOf(x, inside, `${at} ${name}`);
      else fail(at, `${name}：型違い 記録 → ${to.type}`);
      return;
    }
    const off = (r: Readonly<Record<string, unknown>>): readonly string[] => [
        ...given.flatMap(([k]) =>
          Object.hasOwn(r, k) ? [] : [`型にない項目 ${k}`],
        ),
        ...Object.entries(r).flatMap(([k, f]) =>
          given.some(([g]) => g === k) || fieldOf(f).type.endsWith("?")
            ? []
            : [`項目がない ${k}`],
        ),
      ],
      fits = all.filter((r) => !off(r).length),
      [first] = fits;
    if (!first) {
      const why = off(must(all[0]));
      fail(
        at,
        `${name}：${all.length === 1 ? why.join("、") : "どの型の項目にも合わない"}`,
      );
      return;
    }
    for (const [k, v] of given) {
      const list = fits.map((r) => fieldOf(r[k])),
        same = list.every((f) => JSON.stringify(f) === JSON.stringify(list[0]));
      // 項目の型が候補ごとに違う組は、どれかに合えばよい。
      if (same) connect(v, must(list[0]), `${name}.${k}`, inside, at);
      else {
        const from = as(
            list.some((f) => speaks(shapeOf(f.type))),
            () => typeOf(v, inside, `${at} ${name}.${k}`),
          ),
          why = list.map((f) => unlike(from, wide(inputShape(f, {}))));
        if (why.every(Boolean)) fail(at, `${name}.${k}：${why[0]}`);
      }
    }
  }
  /** 差し込み先へ、値として渡す中身。 */
  function insert(
    x: Value,
    to: InputSpec,
    name: string,
    inside: Told,
    at: string,
  ): void {
    if (x === undefined && to.type.endsWith("?")) return;
    if (isMarker(x) && x.$ === "nodes")
      fills.set(
        x,
        fill(x.nodes, to, name, inside, at, (n, told) =>
          lay({ ...x, nodes: n }, told),
        ),
      );
    else if (isMarker(x) && x.$ === "bind") {
      const from = reach(x, inside, at);
      if (!from) return;
      if (!isSlot(from.type)) {
        if (demands(to) || to.count !== undefined)
          fail(
            at,
            `${name}：要求のある差し込み先へ、値を直に渡している（nodes で書く）`,
          );
        else plainly(x, to, name, inside, at);
        return;
      }
      const sure = inside.given.has(x.path);
      if (sure) loosen(x);
      for (const why of relayed(
        sure ? { ...from, type: from.type.replace(/\?$/, "") } : from,
        to,
        look,
      ))
        fail(at, `${name}：${why}`);
      relays.set(x, { from, to });
    } else
      fail(
        at,
        `${name}：要求のある差し込み先へ、値を直に渡している（nodes で書く）`,
      );
  }
  /** 条件で確かめた場所では、省ける値がある。 */
  const loosen = (x: Bind) => {
    sure.add(x);
  };
  /** 図柄のキーを受ける入力へ渡した値を集める。自身の公開入力からそのまま渡す値は、使う側の指定なので数えない。 */
  function drawnIcon(x: Value, to: InputSpec, name: string): void {
    if (!shapeOf(to.type).any.some((t) => t.name === iconType)) return;
    if (x === undefined || x === null) return;
    if (
      isMarker(x) &&
      x.$ === "bind" &&
      Object.hasOwn(inputs, must(x.path.split(".")[0]))
    )
      return;
    icons.push({
      ...(typeof x === "string" ? { key: x } : {}),
      at: spotNow.parent ?? where,
      to: must(name.split(".")[0]),
      either: branched,
    });
  }
  /** 値の型を、受け側の型と比べる。 */
  function plainly(
    x: Value,
    to: InputSpec,
    name: string,
    inside: Told,
    at: string,
  ): void {
    drawnIcon(x, to, name);
    const s = wide(inputShape(to, {})),
      why = unlike(typeOf(x, inside, `${at} ${name}`), {
        ...s,
        // 標準値のある入力は、値がないときに標準値を使う。
        optional: s.optional || to.default !== undefined,
      });
    if (why) fail(at, `${name}：${why}`);
  }
  /** 答えも、通知があることも求めない接続先。続けて行う操作の一つずつを調べるときに使う。 */
  const unanswered = ({ returns: _, ...to }: InputSpec): InputSpec => ({
    ...to,
    type: "event?",
  });
  /** 入力へ渡す値・操作。to の型の名前には、所有者の名前が付いている（自身の宣言は、そのままの名前）。 */
  function connect(
    x: Value,
    to: InputSpec,
    name: string,
    inside: Told,
    at: string,
  ): void {
    as(!isSlot(to.type) && speaks(shapeOf(to.type)), () => {
      join(x, to, name, inside, at);
    });
  }
  function join(
    x: Value,
    to: InputSpec,
    name: string,
    inside: Told,
    at: string,
  ): void {
    const wanted = demands(to) || to.count !== undefined;
    if (isMarker(x) && x.$ === "choose") {
      test(x.when, inside, `${at} ${name}`);
      const outer = branched;
      branched = true;
      connect(x.to, to, name, narrow(x.when, inside), at);
      connect(x.other, to, name, inside, at);
      branched = outer;
    } else if (isMarker(x) && isAct(x)) {
      if (x.$ === "sequence" && to.returns !== undefined)
        fail(at, `${name}：続けて行う操作は、値を返さない`);
      for (const e of x.$ === "sequence" ? x.events : [x as Act])
        checkAct(
          e,
          x.$ === "sequence" ? unanswered(to) : to,
          inside,
          `${at} ${name}`,
        );
      if (!isEvent(to)) fail(at, `操作を受けない入力 ${name}`);
    } else if (isEvent(to) && isMarker(x) && x.$ === "bind") {
      plainly(x, to, name, inside, at);
      const from = reach(x, inside, at),
        why =
          from &&
          isEvent(from) &&
          (unfit(from, to, look) ??
            from.args?.reduce<string | undefined>((bad, w, i) => {
              const raised = to.args?.[i];
              return bad ?? (raised && muted(shapeOf(raised), shapeOf(w)));
            }, undefined));
      if (why) fail(at, `${name}：${why}`);
      else if (from && (from.args?.length ?? 0) > (to.args?.length ?? 0))
        trims.set(x, {
          count: to.args?.length ?? 0,
          maybe: from.type.endsWith("?") && !inside.given.has(x.path),
        });
    } else if (
      isSlot(to.type) &&
      ((isMarker(x) && x.$ === "bind") ||
        (wanted && !isSlots(to.type)) ||
        (isMarker(x) && x.$ === "nodes" && isSlots(to.type)))
    ) {
      insert(x, to, name, inside, at);
    } else if (
      x &&
      typeof x === "object" &&
      (!isMarker(x) || x.$ === "repeat")
    ) {
      descend(x, to, name, inside, at);
    } else plainly(x, to, name, inside, at);
  }
  /** 同じ構成の中の配置を、名前で指す値。候補は、すべて書いてあること。 */
  /** many は、同じ段の繰り返し全体を指す値か。 */
  function refer(v: Value, told: Told, at: string, many = false): void {
    if (v === undefined) return;
    if (isMarker(v) && v.$ === "choose") {
      test(v.when, told, at);
      refer(v.to, told, at, many);
      refer(v.other, told, at, many);
    } else if (Array.isArray(v))
      for (const x of v as readonly Value[]) refer(x, told, at, many);
    else if (typeof v !== "string") fail(at, "配置を指す値は、名前で書く");
    else
      calls.push(() => {
        const keys = rows.get(v);
        if (!keys) fail(at, `指している配置がない ${v}`);
        else if (
          keys.length > told.keys.length + (many ? 1 : 0) ||
          keys
            .slice(0, told.keys.length)
            .some((k, i) => valueText(k) !== valueText(told.keys[i]))
        )
          fail(at, `繰り返しの外から、その中の配置を指している ${v}`);
        else referred.set(v, keys);
      });
  }
  function visit(n: Placed, outer: Told, spot: Spot): Resolved {
    return as(false, () => settle(n, outer, spot));
  }
  function settle(n: Placed, outer: Told, spot: Spot): Resolved {
    const kind =
        "part" in n
          ? "part"
          : "group" in n
            ? "group"
            : "slot" in n
              ? "slot"
              : "text",
      own = n as PartNode,
      part = "part" in n ? n.part : "slot" in n ? n.slot : undefined,
      id = part === undefined ? undefined : (own.id ?? part),
      at = `${where}${id ? ` ${id}` : ` ${spot.parent ?? ""} の文字`}`;
    for (const k of Object.keys(n))
      if (!fields["again" in n ? "again" : kind].includes(k))
        fail(at, `配置にない項目 ${movedText(k)}`);
    // 項目を読まない条件は、並びより先に確かめる。
    if (outside(own)) {
      test(must(own.when), outer, at);
      outer = narrow(own.when, outer);
    }
    if (own.each) outer = each(own.each, outer, at);
    if (own.when && !outside(own)) test(own.when, outer, at);
    const told = {
        ...narrow(own.when, outer),
        ...(own.when ? { loose: true } : {}),
        ...(own.identity === undefined
          ? {}
          : { whole: [...outer.whole, own.identity] }),
      },
      slots = new Map<string, Slot>();
    let target: Target | undefined, into: InputSpec | undefined;
    const outerHeld = held,
      outerSpot = spotNow,
      outerBranch = branched;
    if (own.when) branched = true;
    held = [];
    if (id) spotNow = { at, depth: spot.depth + 1, parent: id };
    if (id !== undefined && part !== undefined) {
      if (!/^[A-Z][A-Za-z0-9]*$/.test(id)) fail(at, "配置の ID の書き方が不正");
      if (ids.has(id)) fail(at, "配置の名前が二つある（二つ目に id を書く）");
      ids.add(id);
      rows.set(id, told.keys);
    }
    // 置いた部品は、差し込んだ中身を描かないことがある。組み込みの領域は、閉じられるものと、見える所へ近づくまで待つもののほかは、いつも描く。
    const optional =
      kind === "part" &&
      !(
        isBuiltIn(own.of) &&
        own.props?.open === undefined &&
        own.props?.reserve === undefined &&
        !/^(Dialog|Popup|Tooltip)$/.test(String(own.props?.role))
      );
    const list = (nodes: readonly Placed[], slot: string, inside: Told) =>
      nodes.map((x) =>
        visit(x, optional ? { ...inside, loose: true } : inside, {
          at,
          depth: spot.depth + (id ? 1 : 0),
          ...(id ? { parent: id } : spot.parent ? { parent: spot.parent } : {}),
          ...(id ? { slot } : spot.slot ? { slot: spot.slot } : {}),
        }),
      );
    if (kind === "part") {
      const built = isBuiltIn(own.of) ? own.of : undefined;
      let of: string | undefined = built;
      if (built) placedParts.add(must(part));
      else if (subject.parts) {
        of = subject.places?.get(must(id)) ?? subject.parts.get(must(part));
        if (!of) fail(at, "存在しない部位");
        placedParts.add(must(part));
      } else {
        of = own.of;
        if (!of) fail(at, "置く部品がない（of）");
      }
      target = built
        ? settled(built, own.props?.role, told, at)
        : of === undefined
          ? undefined
          : entry(of);
      let turns: readonly string[] | undefined;
      if (own.variant !== undefined) {
        turns = typeOf(own.variant, told, `${at} variant`).choices?.map(String);
        if (subject.parts || built) fail(at, "Variant は of に書く");
        else if (!turns) fail(at, "切り替える Variant の候補が決まらない");
        else if (target)
          for (const v of turns)
            if (!target.variants.includes(v))
              fail(at, `登録のない Variant ${target.owner}.${v}`);
      }
      if (own.identity !== undefined)
        typeOf(own.identity, told, `${at} identity`);
      if (of !== undefined && !target)
        fail(at, `登録のない部品・画面・UI・Variant ${of}`);
      if (target?.id !== undefined) {
        if (of !== target.id)
          fail(at, `画面と UI は、名前ではなく ID で置く ${of} → ${target.id}`);
        if (own.appearance !== undefined)
          fail(at, `画面と UI は、見た目の指定を受けない ${of}`);
      }
      if (id !== undefined && part !== undefined)
        placements.push({
          id,
          kind: built ? "built" : kind,
          part,
          depth: spot.depth,
          ...(spot.parent ? { parent: spot.parent } : {}),
          ...(spot.slot ? { slot: spot.slot } : {}),
          ...(of ? { of } : {}),
          ...(target && !built
            ? {
                owner: target.owner,
                ...(target.variant ? { variant: target.variant } : {}),
              }
            : {}),
          ...(turns ? { variants: turns } : {}),
          ...(own.when ? { when: conditionText(own.when) } : {}),
          ...(own.each ? { each: own.each.as } : {}),
          ...(own.note ? { note: own.note } : {}),
          ...connected(own.props),
        });
      if (id !== undefined && target && Object.keys(target.methods).length) {
        places.set(id, {
          of: target.id ?? target.owner,
          methods: offeredBy(target),
          loose: told.loose,
          keys: told.keys,
          whole: told.whole,
        });
      }
      if (own.initialFocus !== undefined) {
        if (own.initialFocus !== true) test(own.initialFocus, told, at);
        const focus = target?.methods.focus;
        if (!focus || focus.args?.some((t) => !t.endsWith("?")))
          fail(at, "公開の処理 focus のない部品へ、最初の焦点を置けない");
        else reached.add(must(id));
      }
      const given = new Map<string, Value | true>(
        // 値のない項目は、書いていないことと同じに扱う。
        Object.entries(own.props ?? {}).filter(([, v]) => v !== undefined),
      );
      for (const [slot, nodes] of Object.entries({
        ...own.slots,
        ...(own.children ? { children: own.children } : {}),
      })) {
        if (given.has(slot) || (own.children && own.slots?.children))
          fail(at, `差し込み先が二重 ${slot}`);
        given.set(slot, true);
        const spec = target?.inputs?.[slot];
        if (spec !== undefined && !/\bslot\b/.test(specOf(spec).type))
          fail(at, `中身を差し込めない入力 ${slot}`);
        slots.set(
          slot,
          fill(
            nodes,
            spec === undefined || !target
              ? { type: "slot" }
              : ownedInput(spec, target.owner, target.types),
            `${target?.owner ?? ""}.${slot}`,
            told,
            at,
            (part, inside) => list(part, slot, inside),
          ),
        );
      }
      if (own.appearance !== undefined) typeOf(own.appearance, told, at);
      if (target) {
        if (!target.inputs)
          fail(at, `公開入力の宣言がない部品 ${target.owner}`);
        for (const [k, v] of given) {
          const spec = target.inputs?.[k];
          if (!spec) {
            if (target.inputs) fail(at, `公開入力にない ${target.owner}.${k}`);
            continue;
          }
          if (v === true) continue;
          if (built && isReference(k)) {
            refer(v, told, `${at} ${k}`, k === "owns");
            continue;
          }
          spotNow = { ...spotNow, slot: k };
          connect(
            v,
            ownedInput(spec, target.owner, target.types),
            `${target.owner}.${k}`,
            told,
            at,
          );
        }
        for (const [k, x] of Object.entries(target.inputs ?? {})) {
          const spec = specOf(x);
          if (
            !given.has(k) &&
            !spec.type.endsWith("?") &&
            spec.default === undefined
          ) {
            // 契約の通知は、配置の supports を書けば共通の処理がつなぐ。
            const [pact] =
              [...supporters].find(
                ([name, s]) =>
                  Object.hasOwn(s.pact.events ?? {}, k) &&
                  !Object.hasOwn(own.supports ?? {}, name),
              ) ?? [];
            fail(
              at,
              pact
                ? `${target.owner} は契約 ${pact} の ${k} を持つのに、配置の supports に ${pact} がない`
                : `必須の入力がない ${target.owner}.${k}`,
            );
          }
        }
        if (own.supports || supporters.size)
          agree(own.supports ?? {}, own.props ?? {}, target, must(id), at);
      }
    } else if (kind === "group") {
      slots.set(
        "children",
        plainSlot(list((n as { group: readonly Placed[] }).group, "", told)),
      );
    } else if (kind === "slot") {
      const { slot, props = {} } = n as SlotNode,
        // 項目が持つ差し込み先は、項目までの経路で指す。
        spec = (slot.includes(".")
          ? reach({ $: "bind", path: slot }, told, at)
          : told.scope.get(slot)) ?? { type: "empty" },
        // 並びの差し込み先の要素は、その繰り返しの中で一つずつ置く。
        element =
          !!own.each &&
          own.each.as === slot &&
          isMarker(own.each.of) &&
          own.each.of.$ === "bind" &&
          isSlots(told.scope.get(own.each.of.path)?.type ?? ""),
        wanted = passed(spec),
        offered = callable(spec);
      if (!/^slot\??$/.test(spec.type)) fail(at, `差し込む入力がない ${slot}`);
      used.add(must(slot.split(".")[0]));
      into = spec;
      if (spec.type.endsWith("?") && told.given.has(slot)) filled.add(n);
      placements.push({
        id: must(id),
        kind,
        part: slot,
        depth: spot.depth,
        ...(spot.parent ? { parent: spot.parent } : {}),
        ...(spot.slot ? { slot: spot.slot } : {}),
        ...(own.when ? { when: conditionText(own.when) } : {}),
        ...(own.note ? { note: own.note } : {}),
        ...connected(props),
      });
      // 値を受け取る中身と、項目ごとの中身は、繰り返しのたびに別のものになる。
      if (
        !slot.includes(".") &&
        !Object.keys(wanted).length &&
        told.keys.length > (element ? 1 : 0)
      )
        fail(at, "差し込まれた中身は、繰り返しの中へ置けない");
      for (const [k, v] of Object.entries(props)) {
        const to = wanted[k];
        if (to === undefined) fail(at, `差し込み先の宣言にない値 ${slot}.${k}`);
        else connect(v, to, `${slot}.${k}`, told, at);
      }
      for (const [k, t] of Object.entries(wanted))
        if (props[k] === undefined && !t.type.endsWith("?"))
          fail(at, `中身へ渡す値がない ${slot}.${k}`);
      if (Object.keys(offered).length)
        places.set(must(id), {
          of: slot,
          methods: offered,
          loose: true,
          keys: told.keys,
          whole: told.whole,
        });
    } else if ("again" in n) {
      const item = told.scope.get(n.again)?.type,
        { any, optional } = as(true, () => typeOf(n.of, told, at));
      if (!item || told.scope.get(n.again) === scope.get(n.again))
        fail(at, `囲む繰り返しの項目がない ${n.again}`);
      else if (
        optional ||
        any.length !== 1 ||
        !any[0]?.list ||
        any[0].name !== item
      )
        fail(at, `もう一度使う並びは、${item} の並びだけ`);
    } else {
      const shown = (n as { value?: Value }).value;
      if (isMarker(shown) && shown.$ === "bind") {
        const spec = told.scope.get(shown.path) ?? { type: "empty" };
        if (demands(spec) || spec.count !== undefined)
          fail(at, `値を渡す差し込み先は、slot の配置で置く ${shown.path}`);
      }
      typeOf(shown ?? null, told, at);
    }
    const inside = held;
    held = outerHeld;
    spotNow = outerSpot;
    branched = outerBranch;
    return {
      kind,
      ...(id === undefined ? {} : { id }),
      node: n,
      ...(target ? { target } : {}),
      ...(into ? { into } : {}),
      slots,
      inner: inside,
    };
  }
  /** 組み込みの要素の契約。役割が一つに決まらないときは、候補に共通の契約だけを使う。 */
  function settled(
    of: `@${string}`,
    role: Value,
    told: Told,
    at: string,
  ): Target | undefined {
    const s = role === undefined ? undefined : typeOf(role, told, at),
      list = s && [
        ...(s.choices ?? []).map(String),
        ...(s.optional ? [undefined] : []),
      ],
      found = builtIn(of, list),
      out = list?.filter((x) => x !== undefined && !found?.roles.includes(x));
    if (!found) fail(at, `登録のない組み込みの要素 ${of}`);
    if (out?.length) fail(at, `${of} にない役割 ${out.join("・")}`);
    return (
      found && {
        owner: of,
        variants: [],
        variant: "",
        inputs: found.inputs,
        types: {},
        methods: found.methods,
        hidden: [],
      }
    );
  }
  const told: Told = {
    scope,
    given: new Set(),
    fixed: new Map(),
    keys: [],
    whole: [],
    loose: false,
  };
  for (const [k, v] of Object.entries(values)) {
    bare = true;
    const s = typeOf(v, told, `${where} ${k}`),
      // 条件で変わる値も、どちらも同じ型なら、その型とする。
      kinds = s.any.filter(
        (x, i) =>
          s.any.findIndex((y) => y.name === x.name && y.list === x.list) === i,
      ),
      [one] = kinds;
    bare = false;
    declare(
      k,
      {
        type:
          kinds.length === 1 && one && !s.choices
            ? one.name + (one.list ? "[]" : "") + (s.optional ? "?" : "")
            : "unknown",
      },
      "組み合わせた値",
      false,
    );
  }
  for (const [k, v] of Object.entries(also)) typeOf(v, told, `${where} ${k}`);
  const made = visit(root, told, { at: where, depth: 0 });
  for (const check of calls) check();
  // Variant を選ぶ入力は、構成が読まなくても効く。
  for (const k of [
    "variant",
    ...Object.values(subject.selects ?? {}).flatMap((x) => Object.keys(x)),
  ])
    used.add(k);
  const functions =
      Object.keys({ ...computed, ...methods }).length > 0 ||
      Object.values(states).some((s) => s.initial),
    idle = [...scope.keys()].filter(
      (k) => !used.has(k) && !Object.hasOwn(values, k),
    );
  // 関数を持つ定義では、構成が使わない名前を関数だけが読むことがある。
  for (const k of scope.keys())
    if (!used.has(k) && !(functions && idle.includes(k))) {
      if (Object.hasOwn(inputs, k)) fail(where, unusedText(subject, k));
      else warnUnused(subject, where, k);
    }
  for (const p of subject.parts?.keys() ?? [])
    if (!placedParts.has(p)) fail(where, `置いていない部位 ${p}`);
  if (wrong.length)
    throw Error(`構成が不正\n${[...new Set(wrong)].join("\n")}`);
  return {
    root: made,
    inner,
    fills,
    relays,
    counts,
    values,
    also,
    placements,
    icons,
    loose,
    sure,
    called,
    idle,
    tests,
    maybe,
    unsure,
    wants,
    trims,
    says,
    strings,
    filled,
    places,
    supporters,
    reached,
    referred,
    names,
  };
}
/** どこからも使わない名前の知らせ方。 */
export const unusedText = (s: Subject, name: string): string =>
  Object.hasOwn(s.inputs ?? {}, name)
    ? `未接続の入力・操作 ${name}`
    : `使っていない値・処理 ${name}`;
/** 外へ出ない名前を使っていないことの注意。生成には影響しない。 */
export function warnUnused(s: Subject, owner: string, name: string): void {
  const [at, why] = Object.hasOwn(s.methods ?? {}, name)
    ? [
        "methods",
        "構成からもほかの処理からも呼ばない（外から呼ぶ処理には public: true を書く）",
      ]
    : ["properties", "構成からも処理からも読まない"];
  warn("unused", owner, at, name, why);
}
/** 部品・画面・UI の定義から、置ける入口を探す。laid は、構成を持つ画面と UI。 */
export function entriesOf(
  definitions: readonly Definition[],
  laid: readonly { id: string; subject: Subject }[] = [],
): (of: string) => Target | undefined {
  const by = new Map<string, Entry>(),
    typesOf = new Map(definitions.map((d) => [d.owner, d.types ?? {}]));
  const add = (name: string, e: Entry): void => {
    const other = by.get(name),
      said = (x: Entry) => x.id ?? x.owner;
    if (other)
      throw Error(`公開入口の名前の重複 ${name}（${said(other)}・${said(e)}）`);
    by.set(name, e);
  };
  for (const d of definitions) {
    // 中身への要求に書いた型を、所有者の定義から読めること。
    for (const [k, s] of slotsIn(d))
      for (const [name, list] of demandTypes(s))
        for (const { name: t } of list.flatMap((x) => shapeOf(x).any)) {
          const [owner = "", own] = t.split(".");
          if (
            own
              ? !Object.hasOwn(typesOf.get(owner) ?? {}, own)
              : !isBasic(t) && !Object.hasOwn(d.types ?? {}, t)
          )
            throw Error(`${d.owner} の ${k}.${name} に、型がない ${t}`);
        }
    const x = promisesOf(d);
    add(d.owner, {
      owner: d.owner,
      variants: x.appearance?.variants ?? [],
      // 公開入力の宣言がない部品は、値を渡せない部品として区別する。
      inputs: d.inputs && { ...x.properties, ...x.events },
      types: d.types ?? {},
      methods: x.methods,
      hidden: [],
    });
  }
  for (const { id, subject: s } of laid) {
    const x = interfaceOf(s.inputs, s.methods),
      e: Entry = {
        id,
        owner: s.name,
        variants: [],
        inputs: { ...x.properties, ...x.events },
        types: s.types ?? {},
        methods: x.methods,
        hidden: Object.keys(s.methods ?? {}).filter(
          (k) => !Object.hasOwn(x.methods, k),
        ),
      };
    // 名前は、生成する描画と型の所有者を示す。部品とも、ほかの画面・UI とも重ならない。
    add(s.name, e);
    by.set(id, e);
  }
  return (of) => {
    const [name = "", variant] = of.split("."),
      e = by.get(name);
    if (e?.id !== undefined)
      return variant === undefined ? { ...e, variant: "" } : undefined;
    const to = variant ?? e?.variants[0];
    return e && to !== undefined && e.variants.includes(to)
      ? {
          ...e,
          ...(e.inputs ? { inputs: inputsFor(e.inputs, to) } : {}),
          variant: to,
        }
      : undefined;
  };
}
/** その Variant が受ける公開入力。 */
const inputsFor = (inputs: Inputs, variant: string): Inputs =>
  Object.fromEntries(
    Object.entries(inputs).filter(
      ([, x]) => specOf(x).variants?.includes(variant) ?? true,
    ),
  );
/** 部品の中から見た公開入力。一部の Variant だけが受けるものは、ないことがある。 */
const insideOf = (inputs: Inputs): Inputs =>
  Object.fromEntries(
    Object.entries(inputs).map(([k, x]) => {
      const s = specOf(x);
      return [
        k,
        s.variants && !s.type.endsWith("?") ? { ...s, type: `${s.type}?` } : x,
      ];
    }),
  );
/** 部品の定義の構成。 */
export function subjectOf(d: Definition): Subject {
  const uses = d.uses ?? [];
  return {
    ...d,
    ...(d.inputs ? { inputs: insideOf(d.inputs) } : {}),
    where: d.owner,
    name: d.owner,
    parts: new Map(uses.map((u) => [u.part, u.of])),
    places: new Map(
      uses.flatMap((u) => (u.places ?? []).map((x) => [x, u.of] as const)),
    ),
  };
}
