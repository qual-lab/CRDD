/**
 * 構成の、ある状態での姿。
 *
 * @responsibility 検査を終えた配置をたどり、置かれるもの・見えるか・使える操作を求める。描画を読み込まず、部品の名前では分けない。
 * @trace ARCH-000003
 */
import type { Node, Source } from "../build/rules.ts";
import type { Definition } from "../contracts/attributes.ts";
import {
  type Bind,
  type Each,
  isMarker,
  type Marker,
  type PartNode,
  type SlotNode,
  setterOf,
  type Test,
  type Value,
} from "../contracts/composition.ts";
import { must } from "../contracts/must.ts";
import {
  outside,
  type Plan,
  type Resolved,
  type Slot,
  type Subject,
  type Target,
} from "../contracts/placement.ts";
import { isEventType, opened, shapeOf, specOf } from "../contracts/shape.ts";
import type { Omission } from "./omission.ts";
import type { Reuse } from "./reuse.ts";
import {
  common,
  evaluate,
  functionOf,
  invoke,
  member,
  Names,
  Thrown,
} from "./script.ts";
import {
  branches,
  Choice,
  Content,
  denied,
  derived,
  Fn,
  gathered,
  joined,
  Lent,
  lend,
  oneOf,
  type Row,
  type Run,
  Scope,
  same,
  sourcesOf,
  TooMany,
  textOf,
  titles,
  Unknown,
  type V,
} from "./value.ts";

/** 構成を持つ定義の一つ。 */
export type Unit = {
  id: string;
  /** 構成の中で置くときの名前。画面・UI は ID。 */
  key: string;
  kind: "part" | "ui" | "screen";
  subject: Subject;
  /** 自身の型と、通知の引数で借りている、ほかの所有者の型。 */
  types?: Subject["types"];
  plan: Plan;
  source: Source;
  selects?: Definition["selects"];
};
export type Units = (t: Pick<Target, "id" | "owner">) => Unit;
type Vars = Readonly<Record<string, V>>;
export type Local = {
  inst: Inst;
  vars: Vars;
  /** 囲む繰り返しのキー。 */
  keys: readonly string[];
  raised?: readonly V[];
  rows?: ReadonlySet<string>;
};
/** 置いたもの。 */
export type Elem = {
  path: string;
  id: string;
  inst: Inst;
  up: Elem | undefined;
  /** 組み込みの領域は役割、部品・画面は置いた定義。 */
  role?: string;
  unit?: Unit;
  props: Readonly<Record<string, V>>;
  /** 置くかどうかの、決まらない条件。 */
  when: readonly Unknown[];
  /** 見える条件を書いた領域が、見えるか。 */
  visible?: V;
  /** 重ねた表示の中か。 */
  over: boolean;
  /** 閉じている・隠している所の中か。 */
  hidden: boolean;
  words: V[];
  inside: Elem[];
  /** 繰り返しから作ったとき、その並びの元になった入力の名前。 */
  rows: ReadonlySet<string>;
};
type Spot = {
  keys: readonly string[];
  when: readonly Unknown[];
  elem?: Elem;
  inst?: Inst;
};
/** 差し込む中身の持ち主。姿そのものは指さず、使い回した中身から、もう使わない姿をたどれないようにする。 */
export type Owner = { readonly path: string; readonly unit: Unit };
export type Inst = {
  owner: Owner;
  path: string;
  unit: Unit;
  props: Readonly<Record<string, V>>;
  variant: V;
  /** 置いた側が決めた見た目。 */
  looks: readonly V[];
  at: Elem | undefined;
  /** 求めた値と、読んだ状態・公開入力。 */
  memo:
    | Map<
        string,
        { value: V; reads: ReadonlySet<string>; given: ReadonlySet<string> }
      >
    | undefined;
  spots: Map<string, Spot[]> | undefined;
  /** この中に、中身の組み立てを省いた配置があるか。 */
  cut: boolean;
  /** 置いた画面の中か。その画面へ中身を渡していれば、省ける所を構成だけでは見分けられない。 */
  within: "root" | "view" | "filled";
};
/** 状態・外から受ける値の宣言。 */
export type Held = {
  key: string;
  name: string;
  unit: Unit;
  type: string;
  /** 選べる値。真偽・選択肢の型だけが持つ。 */
  choices?: readonly V[];
  state: boolean;
};
/** 調べ終えた姿の、差し込む中身と処理の代わり。あることだけを示す。 */
const placed = Object.freeze({}),
  /** 差し込む中身と処理を手放した入力。 */
  leaner = (props: Readonly<Record<string, V>>) =>
    Object.fromEntries(
      Object.entries(props).map(([k, v]) => [
        k,
        v instanceof Content || v instanceof Fn ? placed : v,
      ]),
    );
const nothing: ReadonlySet<string> = new Set(),
  none: never[] = [];
/** 狭い幅かを持つ、状態の名前。 */
export const widthKey = "(幅)";
const automatic =
  /^on(?:Measure|Settled|Scroll|Content|Focus|Focused|Blur|Point|Reach|Paused|Load|Fail|Elapsed|Key|Drag|View|Zoom|Enter|Copied)$/;
const isNotice = (name: string) => /^on[A-Z]/.test(name);
/** 利用者の操作か。キーは、押す操作の別の入り方なので、分けて数えない。 */
export const isAction = (name: string): boolean =>
  isNotice(name) && !automatic.test(name);
/** 描画や時間が起こす通知と、キー。 */
export const isAutomatic = (name: string): boolean =>
  isNotice(name) && automatic.test(name);
/** 選べる値の一覧。 */
export function choicesOf(
  type: string,
  of: readonly V[] | undefined,
  types: Subject["types"],
): readonly V[] | undefined {
  const optional = type.endsWith("?") ? [undefined] : [];
  if (of) return [...of, ...optional];
  if (/^boolean\??$/.test(type)) return [false, true, ...optional];
  if (!/^[A-Za-z][\w.]*\??$/.test(type)) return undefined;
  const { choices } = opened(shapeOf(type), types ?? {});
  return choices ? [...choices, ...optional] : undefined;
}
/** 一つの形で書いた組を、名前を付けた選択肢を持つ最初の項目で分けた形。渡す値の行き先の種類などを、書いた形によらず同じに扱う。 */
const partedBy = (
  spec: unknown,
  types: Subject["types"],
): readonly Record<string, unknown>[] | undefined => {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) return;
  const one = spec as Record<string, unknown>;
  for (const [k, type] of Object.entries(one)) {
    const named =
      typeof type === "string" && !/^(?:boolean|text|number)\b/.test(type)
        ? choicesOf(type, undefined, types)
        : undefined;
    if (named) return named.map((v) => ({ ...one, [k]: [v] }));
  }
  return;
};
/** 一つの名前で形を見分ける組の、形ごとの値。見分ける名前と、名前を付けた選択肢を持つ項目だけが決まり、ほかの項目は決まらない。 */
export function formsOf(
  type: string,
  types: Subject["types"],
  key: string,
  label: string,
  parted = false,
): { by: string; values: readonly V[] } | undefined {
  const shape = shapeOf(type),
    [only] = shape.any,
    spec: unknown = only && !only.list && types?.[only.name];
  if (shape.any.length !== 1) return;
  const forms = Array.isArray(spec)
    ? (spec as readonly Record<string, unknown>[])
    : parted
      ? partedBy(spec, types)
      : undefined;
  if (!forms || forms.length < (parted ? 1 : 2)) return;
  if (forms.some((x) => !x || typeof x !== "object")) return;
  const told = (x: Record<string, unknown>, k: string): string | undefined => {
      const v = x[k];
      return Array.isArray(v) && v.length === 1 ? textOf(v[0]) : undefined;
    },
    by = Object.keys(forms[0] ?? {}).find(
      (k) =>
        forms.every((x) => told(x, k) !== undefined) &&
        new Set(forms.map((x) => told(x, k))).size === forms.length,
    );
  if (!by) return;
  const values: readonly V[] = [
    ...forms.flatMap((x) => {
      let ways: readonly Record<string, V>[] = [{}];
      for (const k of Object.keys(x)) {
        const type = x[k],
          named =
            typeof type === "string" && !/^(?:boolean|text|number)\b/.test(type)
              ? choicesOf(type, undefined, types)
              : undefined,
          each: readonly V[] =
            k === by
              ? [(type as readonly V[])[0]]
              : (named ?? [
                  new Unknown(`${key}.${k}`, {
                    label: `${label}.${k}`,
                    from: [key],
                  }),
                ]);
        ways = ways.flatMap((w) => each.map((v) => ({ ...w, [k]: v })));
      }
      for (const w of ways)
        titles.set(
          w,
          [
            told(x, by) ?? "",
            ...Object.keys(x)
              .filter((k) => k !== by && typeof w[k] === "string")
              .map((k) => textOf(w[k])),
          ].join(" "),
        );
      return ways;
    }),
    ...(shape.optional ? [undefined] : []),
  ];
  return { by, values };
}
/** 状態を替える処理の名前と、その状態。 */
const settersOf = (unit: Unit): ReadonlyMap<string, string> => {
  const known =
    setters.get(unit) ??
    new Map(
      Object.keys(unit.subject.states ?? {}).map((k) => [setterOf(k), k]),
    );
  setters.set(unit, known);
  return known;
};
const setters = new WeakMap<Unit, ReadonlyMap<string, string>>();
/** 値の中に、差し込む中身があるか。 */
const filled = (v: V): boolean =>
  v instanceof Content ||
  (v instanceof Choice
    ? filled(v.to) || filled(v.other)
    : !!v &&
      typeof v === "object" &&
      !(v instanceof Unknown || v instanceof Fn || v instanceof Scope) &&
      Object.values(v).some(filled));
/** 繰り返しを除いた配置。項目ごとに分けた後は、繰り返しをもう一度たどらない。同じ配置には同じ物を返す。 */
const bares = new WeakMap<Resolved, readonly Resolved[]>();
const bare = (r: Resolved): readonly Resolved[] => {
  const known = bares.get(r) ?? [
    { ...r, node: { ...r.node, each: undefined } as never },
  ];
  bares.set(r, known);
  return known;
};
/** 値に書いた中身の配置。どの状態でも同じ物を返し、中身を含む値も使い回せるようにする。 */
const insides = new WeakMap<object, readonly Resolved[]>();
const insideOf = <N>(
  m: { readonly nodes: readonly N[] },
  of: (n: N) => Resolved,
): readonly Resolved[] => {
  const known = insides.get(m) ?? m.nodes.map(of);
  insides.set(m, known);
  return known;
};
/** 枝をたどりきれなかった印。 */
const tooMany = Symbol("tooMany");
/** 値を条件として読んだ真偽。 */
const truth = (v: V): V => {
  if (v instanceof Choice) {
    const [a, b] = [truth(v.to), truth(v.other)];
    return a === b
      ? a
      : new Unknown(`!!${textOf(v)}`, {
          label: textOf(v, true),
          from: [v.when, a, b].flatMap((x) => [...sourcesOf(x)]),
          parts: [v.when, a, b].filter((x) => x instanceof Unknown),
        });
  }
  return v instanceof Unknown ? v : !!v;
};
/** 選ぶ値も含めて、同じ値か。 */
const equal = (a: V, b: V): V =>
  a instanceof Choice && !(b instanceof Choice)
    ? truth(new Choice(a.when, equal(a.to, b), equal(a.other, b)))
    : same(a, b);
const isEmpty = (v: V): boolean =>
  v === undefined ||
  v === null ||
  v === "" ||
  (Array.isArray(v) && !v.length) ||
  (v instanceof Content && !v.nodes.length);
/** 一つの画面を調べる間に出てきた、決まらない状態と入力。組み立てのたびに作ると、状態の数だけ残る。 */
const undecided = new WeakMap<object, Map<string, Unknown>>();
export class Tree {
  readonly root: Inst;
  readonly insts = new Map<string, Inst>();
  readonly elems: Elem[] = [];
  /** 読んだ状態のうち、選べる値へ分ける必要があるもの。 */
  readonly open = new Map<string, Held>();
  /** 状態の初めの値を決めていて、まだ決まっていない入力。初めへ戻す状態の分は入れない。 */
  readonly deciding = new Set<string>();
  /** 出てきた状態と、外から受ける値。 */
  readonly held = new Map<string, Held>();
  /** 姿を求めるために引いた状態と、その値。引いた順に並ぶ。ほかの状態が違っても、同じ姿になる。 */
  readonly used = new Map<string, { value: V } | undefined>();
  readonly #own = new Map<Owner, Inst>();
  readonly #twice = new Set<string>();
  readonly #copies = new Map<object, object>();
  readonly #units: Units;
  readonly #state: ReadonlyMap<string, V>;
  readonly #tracked: ReadonlySet<string>;
  readonly #tops: Map<Unit, Names>;
  readonly #reuse: Reuse | undefined;
  readonly #omission: Omission | undefined;
  /** 省いた配置の場所と、その持ち主・ID。 */
  readonly #omitted = new Map<string, { unit: Unit; id: string }>();
  #reads: { state: Set<string>; given: Set<string> }[] = [];
  /** 要素を手放した後に答える、状態と外からの値。手放す前は持たない。 */
  #left: ReadonlyMap<string, { value: V }> | undefined;
  /** 使い回すために記録している、求めている途中の値。 */
  readonly #making: { inst: Inst; reads: Map<string, V>; sure: boolean }[] = [];
  constructor(
    root: Unit,
    units: Units,
    state: ReadonlyMap<string, V>,
    tracked: ReadonlySet<string>,
    tops: Map<Unit, Names>,
    reuse?: Reuse,
    omission?: Omission,
  ) {
    this.#omission = omission;
    this.#reuse = reuse;
    this.#units = units;
    this.#state = state;
    this.#tracked = tracked;
    this.#tops = tops;
    this.root = this.#inst(root.id, root, this.#outer(root), undefined, []);
    this.#nodes([root.plan.root], this.#local(this.root), undefined, false);
  }
  #local(inst: Inst): Local {
    return { inst, vars: {}, keys: [] };
  }
  /** 組み立ての外から受けるもの。 */
  #outer(unit: Unit): Record<string, V> {
    const { inputs = {}, types } = unit.subject;
    return Object.fromEntries(
      Object.entries(inputs).map(([k, x]) => {
        const s = specOf(x);
        if (isEventType(s.type))
          return [
            k,
            new Fn(k, (args, run) => {
              run.act?.effects.push({
                kind: "ask",
                owner: unit.id,
                name: k,
                args,
              });
              return s.returns
                ? derived(`${k}(${textOf(args)})`, `${k} の答え`, ...args)
                : undefined;
            }),
          ];
        const key = `${unit.id}.${k}`,
          choices =
            choicesOf(s.type, s.of, types) ??
            formsOf(s.type, types, key, k)?.values;
        this.held.set(key, {
          key,
          name: k,
          unit,
          type: s.type,
          state: false,
          ...(choices ? { choices } : {}),
        });
        return [k, this.#valueOf(key, k)];
      }),
    );
  }
  /** 要素を手放して、場面を示すのに要るものだけが残っているか。 */
  get light(): boolean {
    return this.#left !== undefined;
  }
  /** 出てきた状態と、外からの値の、いまの値。持ち主が置かれていなければ undefined。 */
  heldValue(key: string): { value: V } | undefined {
    if (this.#left) return this.#left.get(key);
    const h = this.held.get(key),
      inst = this.insts.get(key.slice(0, key.lastIndexOf(".")));
    return h && inst && { value: this.read(inst, h.name) };
  }
  /** needed のほかの要素と、求め直せる値を手放す。この後は、操作の処理には使えない。 */
  lighten(needed: ReadonlySet<Elem>): void {
    this.#left = new Map(
      [...this.held.keys()].flatMap((k) => {
        const on = this.heldValue(k);
        return on ? [[k, on]] : [];
      }),
    );
    // 移動の起点になる要素は、一覧から外した後も残る。先に、すべてを軽くする。
    for (const e of this.elems) {
      if (needed.has(e)) e.inside = e.inside.filter((x) => needed.has(x));
      // 空の並びは、数が多い。一つを共有する。
      if (!e.inside.length) e.inside = none;
      if (!e.words.length) e.words = none;
      if (!e.when.length) e.when = none;
      if (!e.rows.size) e.rows = nothing;
      e.props = leaner(e.props);
    }
    const rows = new Set(this.elems.flatMap((e) => [...e.rows]));
    for (const [path, inst] of this.insts) {
      // 並びのほかの入力は、場面を示すときに読まない。
      inst.props = Object.fromEntries(
        Object.entries(inst.props).filter(([k]) => rows.has(k)),
      );
      inst.memo = undefined;
      inst.spots = undefined;
      if (!inst.at || needed.has(inst.at)) continue;
      this.insts.delete(path);
      this.#own.delete(inst.owner);
    }
    this.elems.splice(
      0,
      this.elems.length,
      ...this.elems.filter((e) => needed.has(e)),
    );
    this.#copies.clear();
  }
  /** 状態の値を引く。持たないときは undefined。 */
  #given(key: string): { value: V } | undefined {
    const on = this.#state.has(key)
      ? { value: this.#state.get(key) }
      : undefined;
    if (!this.used.has(key)) this.used.set(key, on);
    return on;
  }
  #valueOf(key: string, label: string): V {
    const own = this.#given(key);
    if (own) return own.value;
    const held = must(this.held.get(key));
    if (this.#tracked.has(key) && held.choices) this.open.set(key, held);
    const known = undecided.get(this.#tops) ?? new Map<string, Unknown>(),
      name = `${key}\n${label}`,
      value = known.get(name) ?? new Unknown(key, { label, from: [key] });
    known.set(name, value);
    undecided.set(this.#tops, known);
    return value;
  }
  #inst(
    path: string,
    unit: Unit,
    props: Readonly<Record<string, V>>,
    at: Elem | undefined,
    looks: readonly V[],
    variant?: V,
  ): Inst {
    const inst: Inst = {
      owner: { path, unit },
      path,
      unit,
      props,
      variant,
      looks,
      at,
      memo: undefined,
      spots: undefined,
      cut: false,
      within:
        !at || (unit.kind === "part" && at.inst.within === "root")
          ? "root"
          : unit.kind === "part"
            ? at.inst.within
            : at.inst.within === "filled" || Object.values(props).some(filled)
              ? "filled"
              : "view",
    };
    if (this.insts.has(path)) this.#twice.add(path);
    this.insts.set(path, inst);
    this.#own.set(inst.owner, inst);
    return inst;
  }
  /** 中身の持ち主の、いまの姿での置いたもの。 */
  #ownerOf(owner: Owner): Inst {
    const own = this.#own.get(owner);
    if (own) return own;
    // 同じ場所に二つ以上あると、どちらの中身かが場所だけでは決まらない。
    const now = this.#twice.has(owner.path)
      ? undefined
      : this.insts.get(owner.path);
    if (now?.unit !== owner.unit) throw new Lent();
    return now;
  }
  /** 定義の本文の、最上位の名前。 */
  #top(unit: Unit): Names {
    const known = this.#tops.get(unit);
    if (known) return known;
    const { source } = unit,
      busy = new Set<string>(),
      names: Names = new Names(undefined, (name) => {
        for (const s of source.top) {
          const d = (s.type === "ExportNamedDeclaration" ? s.declaration : s) as
            | Node
            | undefined;
          if (
            d?.type === "FunctionDeclaration" &&
            (d.id as Node).name === name
          ) {
            const f = functionOf(d, names, name);
            names.own.set(name, f);
            return f;
          }
          if (d?.type !== "VariableDeclaration") continue;
          for (const v of d.declarations as readonly Node[]) {
            // 後で書き換わる値は、どの時点の値かが決まらない。
            if ((v.id as Node).name === name && d.kind !== "const")
              return new Unknown(name);
            if ((v.id as Node).name !== name || !v.init) continue;
            if (busy.has(name)) return new Unknown(name);
            busy.add(name);
            let made: V;
            try {
              made = branches(
                (run) => evaluate(v.init as Node, names, run),
                1,
              )[0]?.value;
            } catch (e) {
              if (!(e instanceof Thrown || e instanceof TooMany)) throw e;
              made = new Unknown(name);
            }
            if (made instanceof Unknown) made = made.named(name);
            names.own.set(name, made);
            // 本文の最上位の値は、どの状態の姿からも同じ物として見える。
            if (this.#reuse) lend(made);
            return made;
          }
        }
        return common(name);
      });
    this.#tops.set(unit, names);
    return names;
  }
  /** 定義の中の名前の値。 */
  read(inst: Inst, name: string): V {
    const on = this.#making.at(-1);
    if (on && on.inst !== inst) on.sure = false;
    let v: V;
    try {
      v = this.#read(inst, name);
    } catch (e) {
      // 値を読めずに終わったことは、読んだ値として比べられない。
      if (on) on.sure = false;
      throw e;
    }
    // 読んだ後に書き換えられると、読んだときの値と比べられなくなる。
    if (this.#reuse) lend(v);
    if (on?.sure && !on.reads.has(name)) on.reads.set(name, v);
    return v;
  }
  /** 読む値がすべて同じなら、ほかの状態で求めた結果を使う。 */
  #reused(inst: Inst, slot: string, make: () => V): V {
    const all = this.#reuse;
    // 同じ場所に二つ以上あると、覚えた結果がどちらのものかを場所で分けられない。
    if (!all || this.#twice.has(inst.path)) return make();
    const key = `${inst.unit.id} ${inst.path}.${slot}`,
      // 比べるために読む値も、求めるときと同じように、いまの姿で読んだものとして記録する。
      on = { inst, reads: new Map<string, V>(), sure: true };
    this.#making.push(on);
    try {
      const known = all.find(key, (name) => this.read(inst, name));
      if (known) return known.result;
      const made = make();
      if (on.sure) all.keep(key, [...on.reads], made);
      return made;
    } finally {
      this.#making.pop();
    }
  }
  /** いま求めている値を、覚えない。 */
  #unsure(): void {
    const on = this.#making.at(-1);
    if (on) on.sure = false;
  }
  #read(inst: Inst, name: string): V {
    const { subject, plan, id } = inst.unit,
      key = `${inst.path}.${name}`;
    if (name === "variant" && inst.variant !== undefined) return inst.variant;
    if (Object.hasOwn(inst.props, name)) {
      const v = inst.props[name];
      this.#reads.at(-1)?.given.add(key);
      if (inst === this.root) this.#touch(key);
      // 渡された値の元も、読んだものとして数える。
      if (this.#reads.length) for (const k of sourcesOf(v)) this.#touch(k);
      return v;
    }
    const state = subject.states?.[name];
    if (state) {
      this.#touch(key);
      const choices = choicesOf(state.type, state.of, subject.types);
      this.held.set(key, {
        key,
        name,
        unit: inst.unit,
        type: state.type,
        state: true,
        ...(choices ? { choices } : {}),
      });
      const own = this.#given(key);
      if (own) return own.value;
      if (!this.#tracked.has(key)) return this.#valueOf(key, name);
      const first = this.initial(inst, name);
      // 値の決まらない並びや文字は、決まらないまま持つ。
      if (!(first instanceof Unknown || first instanceof Choice)) return first;
      if (!state.resets?.length)
        for (const k of sourcesOf(first)) {
          const h = this.held.get(k);
          if (h?.choices && !h.state) this.deciding.add(k);
        }
      return first instanceof Unknown ? this.#valueOf(key, name) : first;
    }
    const on = subject.conditions?.[name];
    if (on) {
      if (on === "Narrow") {
        this.#touch(widthKey);
        return this.#given(widthKey)?.value;
      }
      if (on === "Layer") {
        for (let e = inst.at; e; e = e.up)
          if (e.role === "Dialog" || e.role === "Popup") return true;
        return false;
      }
      // 外の対話の有無・欄の中か・押せる領域の中かは、置き方だけでは決めない。
      return new Unknown(`${key}(${on})`, { label: name });
    }
    if (subject.computed && Object.hasOwn(subject.computed, name))
      return this.#kept(inst, name, () =>
        this.#settled(inst, name, inst.unit.source.getter(name)),
      );
    if (Object.hasOwn(plan.values, name))
      return this.#kept(inst, name, () =>
        this.#reused(inst, name, () => {
          const v = this.value(plan.values[name], this.#local(inst));
          return v instanceof Unknown ? v.named(name) : v;
        }),
      );
    const method = subject.methods?.[name];
    if (method)
      return new Fn(name, (args, run) => {
        run.act?.effects.push({
          kind: "via",
          owner: id,
          name,
          args,
          at: inst.path,
        });
        const f = this.#function(inst.unit, inst.unit.source.method(name));
        return f ? f.call([this.#scope(inst), ...args], run) : undefined;
      });
    const input = subject.inputs?.[name];
    if (input !== undefined) return this.#authored(specOf(input).default);
    return new Unknown(key, { label: name });
  }
  #touch(key: string): void {
    this.#reads.at(-1)?.state.add(key);
  }
  #kept(inst: Inst, name: string, make: () => V): V {
    let known = inst.memo?.get(name);
    if (!known) {
      const state = new Set<string>(),
        given = new Set<string>();
      this.#reads.push({ state, given });
      try {
        const value = make();
        known = {
          value,
          reads: state.size ? state : nothing,
          given: given.size ? given : nothing,
        };
      } finally {
        this.#reads.pop();
      }
      inst.memo ??= new Map();
      inst.memo.set(name, known);
    }
    for (const k of known.reads) this.#touch(k);
    for (const k of known.given) this.#reads.at(-1)?.given.add(k);
    return known.value;
  }
  #function(unit: Unit, p: Node | undefined): Fn | undefined {
    const f = p && unit.source.functionOf((p.value ?? p) as Node);
    return f && /Function/.test(f.type)
      ? functionOf(f, this.#top(unit))
      : undefined;
  }
  /** 状態の初めの値。 */
  initial(inst: Inst, name: string): V {
    const spec = must(inst.unit.subject.states?.[name]);
    return spec.initial
      ? this.#settled(inst, name, inst.unit.source.initial(name), "=")
      : this.#authored(spec.default);
  }
  /** 表示に使われていない状態の、いまの初めの値。姿が読んだ状態には数えない。値を求めるのに使った元だけは、姿を使い回す条件に残る。 */
  untouched(inst: Inst, name: string): V {
    const { held, open, deciding } = this,
      before = [[...held], [...open], [...deciding]] as const;
    try {
      return this.initial(inst, name);
    } finally {
      held.clear();
      for (const [k, h] of before[0]) held.set(k, h);
      open.clear();
      for (const [k, h] of before[1]) open.set(k, h);
      deciding.clear();
      for (const k of before[2]) deciding.add(k);
    }
  }
  /** 定義に書いた既定の値。使い回さないときは、処理が書き換えても定義が変わらないように、姿ごとに一つの写しを渡す。 */
  #authored(v: V): V {
    if (this.#reuse || !v || typeof v !== "object") return v;
    const copy = this.#copies.get(v) ?? structuredClone(v);
    this.#copies.set(v, copy);
    return copy;
  }
  /** 算出値・初期値の関数の値。枝によって違う所だけを、決まらない値にする。 */
  #settled(inst: Inst, name: string, p: Node | undefined, as = ""): V {
    const v = this.#reused(inst, name + as, () => this.#worked(inst, name, p));
    // 枝をたどりきれないときは、読んだ状態のすべてに左右されるとみなす。
    return v === tooMany
      ? new Unknown(`${inst.path}.${name}`, {
          label: name,
          from: this.#reads.at(-1)?.state ?? [],
        })
      : v;
  }
  #worked(inst: Inst, name: string, p: Node | undefined): V {
    const f = this.#function(inst.unit, p),
      key = `${inst.path}.${name}`;
    if (!f) return new Unknown(key, { label: name });
    let list: readonly { value: V; asked: Run["asked"] }[];
    const failed = Symbol("failed");
    try {
      list = branches((run) => {
        try {
          return run.settle(f.call([this.#scope(inst)], run));
        } catch (e) {
          // 誤りになる枝は、起きない組み合わせとして外す。
          if (e instanceof Thrown) return failed;
          throw e;
        }
      }, 64).filter((x) => x.value !== failed);
    } catch (e) {
      if (!(e instanceof TooMany)) throw e;
      return tooMany;
    }
    if (!list.length) return new Unknown(key, { label: name });
    const from = new Set(
      list.flatMap((x) => [
        ...x.asked.flatMap((y) => [...y.of.from]),
        ...sourcesOf(x.value),
      ]),
    );
    const made = joined(
      list.map((x) => x.value),
      () => new Unknown(key, { label: name, from, rows: gathered(list) }),
    );
    return made instanceof Unknown ? made.named(name) : made;
  }
  /** 関数が受け取る値の組。 */
  #scope(inst: Inst): Scope {
    const setters = settersOf(inst.unit);
    return new Scope((name, run) => {
      const state = setters.get(name);
      if (state)
        return new Fn(name, ([v], inner) => {
          const { act } = inner;
          if (!act) return undefined;
          const key = `${inst.path}.${state}`,
            x = inner.settle(v);
          act.pending.set(
            key,
            x instanceof Fn && !this.#tracked.has(key)
              ? // 表示に関わらない状態を作る関数の、分かれ方は追わない。
                new Unknown(`${key}′`, { label: state, from: [key] })
              : x instanceof Fn
                ? x.call(
                    [
                      act.pending.has(key)
                        ? act.pending.get(key)
                        : this.read(inst, state),
                    ],
                    inner,
                  )
                : x,
          );
          return undefined;
        });
      if (name === "children" && !inst.unit.subject.inputs?.children)
        return this.#places(inst);
      if (name === "children" && run.act) return this.#places(inst);
      if (name === "supporters")
        return new Scope((pact, by) =>
          this.now.insts
            .get(inst.path)
            ?.unit.plan.supporters.get(pact)
            ?.places.flatMap((id) => this.#supporters(inst, id, by)),
        );
      if (name === "afterUpdate")
        return new Fn(name, ([f], inner) => {
          inner.act?.later.push(f);
          return undefined;
        });
      if (name === "styles")
        return new Unknown(`${inst.path}.styles`, { label: "見た目の値" });
      return this.read(inst, name);
    });
  }
  /** 今の姿。表示が確定した後の処理は、確定した後の姿で読む。 */
  now: Tree = this;
  /** 置いたものの、公開の処理。 */
  #places(inst: Inst): Scope {
    this.#unsure();
    return new Scope((id, run) => {
      const at = this.now.insts.get(inst.path),
        spots = at?.spots?.get(id) ?? [],
        place = inst.unit.plan.places.get(id),
        keyed = place?.keys.length;
      if (at?.cut && place) this.#omission?.need(inst.unit, id);
      const handle = (s: Spot | undefined): V => {
        if (!s || s.when.some((u) => !run.decide(u))) return undefined;
        return this.now.#handle(s);
      };
      return keyed
        ? new Fn(id, (keys) => {
            const want = keys.map((k) => textOf(k)).join();
            return handle(
              spots.find((s) => s.keys.join() === want) ??
                spots.find((s) => s.keys.includes("*")),
            );
          })
        : handle(spots[0]);
    });
  }
  /** 契約に対応する配置のうち、いま置いているもの。 */
  #supporters(inst: Inst, id: string, run: Run): V[] {
    const at = this.now.insts.get(inst.path);
    if (at?.cut) this.#omission?.need(inst.unit, id);
    return (at?.spots?.get(id) ?? []).flatMap((s) =>
      s.when.some((u) => !run.decide(u))
        ? []
        : [
            {
              place: [id, ...s.keys.map(encodeURIComponent)].join("/"),
              methods: this.now.#handle(s),
            },
          ],
    );
  }
  #handle(s: Spot): Scope {
    const { inst, elem } = s;
    return new Scope((name) => {
      if (inst) {
        if (!inst.unit.subject.methods?.[name]?.public) return undefined;
        // 置いた画面の中のどこへ焦点を移すかは、その画面の側で調べる。
        if (name === "focus" && inst.unit.kind !== "part")
          return new Fn(name, (args, run) => {
            run.act?.effects.push({
              kind: "focus",
              owner: inst.unit.id,
              name: inst.path,
              args,
            });
            return undefined;
          });
        return this.read(inst, name);
      }
      if (!elem) return undefined;
      // 差し込んだ中身の処理は、中身の部品が持つ。
      const own = elem.unit && this.insts.get(elem.path);
      if (own)
        return own.unit.subject.methods?.[name]?.public
          ? this.read(own, name)
          : undefined;
      return new Fn(name, (args, run) => {
        if (name === "dismiss") {
          const f = elem.props.onDismiss;
          return f === undefined ? undefined : invoke(f, args, run);
        }
        if (/^(?:focus|enter|pick|selectAll)$/.test(name))
          run.act?.effects.push({
            kind: "focus",
            owner: elem.inst.unit.id,
            name: elem.path,
            args,
          });
        else if (/^(?:scrollTo|reveal)$/.test(name))
          run.act?.effects.push({
            kind: "place",
            owner: elem.inst.unit.id,
            name: elem.path,
            args,
          });
        return new Unknown(`${elem.path}.${name}()`, {
          label: `${elem.id} の ${name}`,
        });
      });
    });
  }
  /** 条件の真偽。 */
  test(t: Test, at: Local): V {
    const several = (list: readonly Test[], stop: boolean): V => {
      const left: Unknown[] = [];
      for (const x of list) {
        const v = this.test(x, at);
        if (v instanceof Unknown) left.push(v);
        else if (v === stop) return stop;
      }
      const [one] = left;
      if (!one) return !stop;
      if (left.length === 1) return one;
      const by = stop ? " または " : " かつ ";
      return new Unknown(left.map((x) => x.key).join(stop ? "||" : "&&"), {
        label: left.map((x) => x.label).join(by),
        from: left.flatMap((x) => [...x.from]),
        parts: left.flatMap((x) => x.parts ?? [x]),
        join: { all: !stop, of: left },
      });
    };
    switch (t.$) {
      case "present": {
        const has = (v: V): V => {
          if (v instanceof Choice)
            return truth(new Choice(v.when, has(v.to), has(v.other)));
          return v instanceof Unknown
            ? new Unknown(`${v.key}!=""`, {
                label: `${v.label} がある`,
                from: v.from,
                has: { of: v.key, how: "filled" },
              })
            : !isEmpty(v);
        };
        return has(this.value(t.of, at));
      }
      case "equals": {
        const [a, b] = [this.value(t.of, at), this.value(t.to, at)];
        return equal(a, b);
      }
      case "not":
        return denied(this.test(t.of, at));
      case "all":
        return several(t.of, false);
      case "any":
        return several(t.of, true);
      case "given":
        return false;
      default:
        return truth(this.value(t, at));
    }
  }
  #path(b: Bind, at: Local): V {
    const [head = "", ...rest] = b.path.split(".");
    let v = Object.hasOwn(at.vars, head)
      ? at.vars[head]
      : this.read(at.inst, head);
    const step = (x: V, k: string): V =>
      x instanceof Choice
        ? new Choice(x.when, step(x.to, k), step(x.other, k))
        : x === undefined || x === null
          ? undefined
          : branches((run) => member(x, k, run), 1)[0]?.value;
    for (const k of rest) v = step(v, k);
    return v;
  }
  /** 構成に書いた値。 */
  value(v: Value, at: Local): V {
    if (!isMarker(v)) {
      if (Array.isArray(v)) return v.map((x) => this.value(x, at));
      return v && typeof v === "object"
        ? Object.fromEntries(
            Object.entries(v).map(([k, x]) => [k, this.value(x, at)]),
          )
        : v;
    }
    const m: Marker = v,
      { plan } = at.inst.unit;
    switch (m.$) {
      case "bind":
        return this.#path(m, at);
      case "str":
        return m.params
          ? { ...m, params: this.value(m.params as Value, at) }
          : m;
      case "event":
        return new Fn(m.path, (given, run) => {
          const f = this.#path({ $: "bind", path: m.path }, at);
          return f === undefined || f === null
            ? undefined
            : invoke(f, this.#args(m.args, given, at) ?? given, run);
        });
      case "call": {
        const [id = "", name = ""] = m.path.split(".");
        return new Fn(m.path, (given, run) => {
          const place = this.#places(at.inst).read(id, run),
            f = place instanceof Scope ? place.read(name, run) : undefined;
          return f === undefined
            ? undefined
            : invoke(f, this.#args(m.args, given, at) ?? [], run);
        });
      }
      case "sequence": {
        const list = m.events.map((e) => this.value(e, at));
        return new Fn("sequence", (given, run) => {
          for (const f of list) invoke(f, given, run);
          return undefined;
        });
      }
      case "raised":
        return at.raised ? at.raised[m.at] : new Unknown(`起きた値${m.at + 1}`);
      case "choose": {
        const when = this.test(m.when, at);
        return when instanceof Unknown
          ? new Choice(when, this.value(m.to, at), this.value(m.other, at))
          : this.value(when ? m.to : m.other, at);
      }
      case "concat": {
        const list = m.of.map((x) => this.value(x, at));
        return list.every((x) => typeof x !== "object" || x === null)
          ? list.map((x) => x ?? "").join("")
          : derived(
              list.map((x) => textOf(x)).join("+"),
              list.map((x) => textOf(x, true)).join(" ＋ "),
              ...list,
            );
      }
      case "repeat": {
        const list = this.#items(m.each, at);
        return list.whole
          ? list.items.map((x) => this.value(m.item, x.at))
          : new Unknown(`${list.key}…`, {
              label: list.key,
              from: list.from,
              ...(list.apart
                ? {
                    rows: list.items.map((x) => ({
                      value: this.value(m.item, x.at),
                      when: x.when,
                    })),
                  }
                : { item: this.value(m.item, must(list.items[0]).at) }),
            });
      }
      case "nodes": {
        const filled = plan.fills.get(m);
        return filled
          ? this.#content(filled, at)
          : this.#filled(
              insideOf(m, (n) => must(plan.inner.get(n))),
              at,
            );
      }
      case "style":
        return new Unknown(`style ${m.path}`, { label: `自身の ${m.path}` });
      default:
        return this.test(m, at);
    }
  }
  #args(
    args: readonly Value[] | undefined,
    given: readonly V[],
    at: Local,
  ): readonly V[] | undefined {
    return args?.map((x) => this.value(x, { ...at, raised: given }));
  }
  /** 繰り返しの項目。数が決まらない並びは、代表の一件だけを置く。 */
  #items(
    e: Each,
    at: Local,
  ): {
    items: readonly { at: Local; when: readonly Unknown[] }[];
    whole: boolean;
    /** 数は決まらないが、現れ得る項目は分かる。 */
    apart: boolean;
    key: string;
    from: readonly string[];
  } {
    const of = this.value(e.of, at),
      list =
        of instanceof Choice
          ? new Unknown(textOf(of), {
              label: textOf(of.when, true),
              from: sourcesOf(of),
              rows: gathered([
                { value: of.to, asked: [{ of: of.when, is: true }] },
                { value: of.other, asked: [{ of: of.when, is: false }] },
              ]),
            })
          : of,
      open = list instanceof Unknown,
      rows = open ? list.rows : undefined,
      all: readonly Row[] =
        rows ??
        (open ? [oneOf(list)] : ((list ?? []) as readonly V[])).map(
          (value) => ({ value, when: [] }),
        );
    return {
      whole: !open,
      apart: !!rows,
      key: open ? list.label : "",
      from: [...sourcesOf(list)],
      items: all.flatMap(({ value: x, when }, i) => {
        const inner: Local = {
            ...at,
            vars: {
              ...at.vars,
              [e.as]: x,
              ...(e.index ? { [e.index]: i } : {}),
            },
          },
          key = this.value(e.key, inner),
          only =
            e.only === undefined ? true : same(key, this.value(e.only, inner));
        if (only === false) return [];
        return [
          {
            at: {
              ...inner,
              keys: [...at.keys, open && !rows ? "*" : textOf(key)],
              rows: this.#rowsOf(e, at),
            },
            when: only instanceof Unknown ? [...when, only] : when,
          },
        ];
      }),
    };
  }
  /** 繰り返しの並びの元になった、公開入力の名前。 */
  #rowsOf(e: Each, at: Local): ReadonlySet<string> {
    if (!isMarker(e.of) || e.of.$ !== "bind") return new Set();
    const [head = ""] = e.of.path.split("."),
      { inst } = at;
    if (Object.hasOwn(at.vars, head)) return new Set();
    if (Object.hasOwn(inst.props, head)) return new Set([head]);
    const from = `${inst.path}.`;
    return new Set(
      [...(inst.memo?.get(head)?.given ?? [])].flatMap((k) =>
        k.startsWith(from) && !k.slice(from.length).includes(".")
          ? [k.slice(from.length)]
          : [],
      ),
    );
  }
  /** 差し込む中身。どれも条件で消えるときは、中身がない。 */
  #filled(nodes: readonly Resolved[], at: Local): V {
    const gone = nodes.every((r) => {
      const n = r.node as { when?: Test; each?: Each };
      return (
        n.when && (!n.each || outside(n)) && this.test(n.when, at) === false
      );
    });
    return gone ? undefined : new Content(nodes, at);
  }
  #content(s: Slot, at: Local): V {
    if (s.items) {
      const list = s.items.map(
        (
          x,
        ): {
          list: readonly V[];
          open?: { key: string; from: readonly string[] };
        } => {
          const [r] = x.nodes,
            n = must(r).node as { when?: Test; each?: Each };
          if (!n.each) {
            const when = n.when ? this.test(n.when, at) : true;
            return { list: when === false ? [] : [this.#content(x, at)] };
          }
          const rows = this.#items(n.each, at),
            nodes = bare(must(r));
          return {
            list: rows.items.map((y) => new Content(nodes, y.at)),
            ...(rows.whole ? {} : { open: rows }),
          };
        },
      );
      const open = list.find((x) => x.open)?.open;
      return open
        ? new Unknown(`${open.key}…`, {
            label: open.key,
            from: open.from,
            item: list.find((x) => x.open)?.list[0],
          })
        : list.flatMap((x) => x.list);
    }
    return s.asks ? new Content(s.nodes, at) : this.#filled(s.nodes, at);
  }
  /** 配置をたどって、置く。 */
  #nodes(
    list: readonly Resolved[],
    at: Local,
    up: Elem | undefined,
    hidden: boolean,
    when: readonly Unknown[] = [],
  ): void {
    for (const r of list) {
      const n = r.node as { when?: Test; each?: Each },
        before = outside(n),
        rows = (more: readonly Unknown[]) => {
          if (!n.each) this.#one(r, at, up, hidden, more, n.when);
          else
            for (const x of this.#items(n.each, at).items)
              this.#one(
                r,
                x.at,
                up,
                hidden,
                [...more, ...x.when],
                before ? undefined : n.when,
              );
        };
      if (before && n.when) {
        const v = this.test(n.when, at);
        if (v !== false) rows(v instanceof Unknown ? [...when, v] : when);
      } else rows(when);
    }
  }
  /** 値が中身なら置き、文字なら名前の手掛かりにする。 */
  #put(
    v: V,
    up: Elem | undefined,
    hidden: boolean,
    when: readonly Unknown[],
    more: Vars = {},
  ): void {
    if (v instanceof Content)
      this.#nodes(
        v.nodes,
        {
          ...v.scope,
          // ほかの状態で求めた中身でも、いまの姿の持ち主の値で置く。
          inst: this.#ownerOf(v.scope.owner),
          vars: { ...v.scope.vars, ...more },
        },
        up,
        hidden,
        when,
      );
    else if (v instanceof Choice) {
      this.#put(v.to, up, hidden, [...when, v.when], more);
      this.#put(
        v.other,
        up,
        hidden,
        [...when, denied(v.when) as Unknown],
        more,
      );
    } else if (Array.isArray(v))
      for (const x of v) this.#put(x, up, hidden, when, more);
    else if (v instanceof Unknown && v.item instanceof Content)
      this.#put(v.item, up, hidden, when, more);
    else if (v !== undefined && v !== null && typeof v !== "boolean")
      up?.words.push(v);
  }
  #one(
    r: Resolved,
    at: Local,
    up: Elem | undefined,
    hidden: boolean,
    outer: readonly Unknown[],
    test: Test | undefined,
  ): void {
    const v = test ? this.test(test, at) : true;
    if (v === false) return;
    const when = v instanceof Unknown ? [...outer, v] : outer,
      n = r.node;
    if (r.kind === "text") {
      if ("value" in n) this.#put(this.value(n.value, at), up, hidden, when);
      return;
    }
    if (r.kind === "group") {
      this.#nodes(must(r.slots.get("children")).nodes, at, up, hidden, when);
      return;
    }
    if (r.kind === "slot") {
      const { slot, id, props = {} } = n as SlotNode,
        from = this.elems.length;
      this.#put(
        this.#path({ $: "bind", path: slot }, at),
        up,
        hidden,
        when,
        Object.fromEntries(
          Object.entries(props).map(([k, x]) => [k, this.value(x, at)]),
        ),
      );
      const made = this.elems[from];
      if (made) this.#spot(at, id, { elem: made }, when);
      return;
    }
    this.#place(r, n as PartNode, at, up, hidden, when);
  }
  #spot(
    at: Local,
    id: string,
    made: Pick<Spot, "elem" | "inst">,
    when: readonly Unknown[],
  ): void {
    at.inst.spots ??= new Map();
    const { spots } = at.inst;
    if (!spots.has(id)) spots.set(id, []);
    must(spots.get(id)).push({ keys: at.keys, when, ...made });
  }
  /** 見た目の指定から、経路の値を引く。 */
  #look(looks: readonly V[], path: string): V {
    const step = (v: V, k: string): V =>
      v instanceof Choice
        ? new Choice(v.when, step(v.to, k), step(v.other, k))
        : v && typeof v === "object" && !(v instanceof Unknown)
          ? (v as Record<string, V>)[k]
          : undefined;
    for (const x of looks) {
      const v = path.split(".").reduce(step, x);
      if (
        v !== undefined &&
        !(v instanceof Choice && isEmpty(v.to) && isEmpty(v.other))
      )
        return v;
    }
    return undefined;
  }
  /** 省いた所にある場所か。あれば、そこを必要とする。 */
  omitted(path: string): boolean {
    for (const [at, { unit, id }] of this.#omitted)
      if (path === at || path.startsWith(`${at}/`)) {
        this.#omission?.need(unit, id);
        return true;
      }
    return false;
  }
  #place(
    r: Resolved,
    n: PartNode,
    at: Local,
    up: Elem | undefined,
    hidden: boolean,
    when: readonly Unknown[],
  ): void {
    const { inst } = at,
      id = r.id ?? "",
      path = `${inst.path}/${id}${at.keys.length ? `#${at.keys.join("#")}` : ""}`;
    // 置いた画面の、重ねた表示の外は、置く側の図に出ない。あることだけを残す。
    // 部品の中の枠には、画面の中身が差し込まれる。省くのは、中身まで調べられる、画面自身の配置だけにする。
    if (
      this.#omission &&
      inst.unit.kind !== "part" &&
      inst.within === "view" &&
      up &&
      !up.over &&
      up.inst.within === "view" &&
      this.#omission.quiet(inst.unit, r)
    ) {
      inst.cut = true;
      this.#omitted.set(path, { unit: inst.unit, id });
      up.inside.push({
        path,
        id,
        inst,
        up,
        props: placed,
        when,
        over: false,
        hidden,
        words: none,
        inside: none,
        rows: nothing,
      });
      return;
    }
    const given = Object.fromEntries(
        Object.entries(n.props ?? {})
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => [k, this.value(v, at)]),
      ),
      built = n.of?.startsWith("@") ?? false,
      inside = inst.unit.kind === "part",
      own = n.appearance === undefined ? [] : [this.value(n.appearance, at)],
      looks = [
        ...own,
        ...(!inside
          ? []
          : n.part
            ? inst.looks.map((x) => this.#look([x], n.part))
            : inst.looks),
      ].filter((x) => x !== undefined);
    const elem: Elem = {
      path,
      id,
      inst,
      up,
      props: given,
      when,
      over: up?.over ?? false,
      hidden,
      words: [],
      inside: [],
      rows: at.rows ?? new Set(),
    };
    this.elems.push(elem);
    up?.inside.push(elem);
    const seen = this.#look(looks, "Visibility");
    if (built) {
      if (n.of === "@Region")
        elem.role =
          typeof given.role === "string"
            ? given.role
            : given.role === undefined
              ? "None"
              : textOf(given.role, true);
      else elem.role = must(n.of).slice(1);
      if (elem.role === "Dialog") elem.over = true;
      this.#spot(at, id, { elem }, when);
      let out = hidden;
      if (seen !== undefined) {
        elem.visible = equal(seen, "Visible");
        if (elem.visible === false) out = true;
      }
      elem.hidden = out;
      const open = given.open;
      if (/^(?:Dialog|Popup|Tooltip)$/.test(elem.role) && open !== undefined) {
        const v = truth(open);
        if (v instanceof Unknown) elem.when = [...when, v];
        else if (!v) {
          elem.hidden = true;
          return;
        }
      }
      this.#nodes(r.slots.get("children")?.nodes ?? [], at, elem, out);
      return;
    }
    const target = must(r.target),
      unit = this.#units(target),
      props: Record<string, V> = {
        ...unit.selects?.[target.variant],
        ...given,
      };
    for (const [k, s] of r.slots) props[k] = this.#content(s, at);
    elem.unit = unit;
    const made = this.#inst(
      path,
      unit,
      props,
      elem,
      looks,
      n.variant === undefined
        ? target.variant || undefined
        : this.value(n.variant, at),
    );
    this.#spot(at, id, { inst: made, elem }, when);
    this.#nodes([unit.plan.root], this.#local(made), elem, hidden);
  }
  /** 名前の経路の値。 */
  path(inst: Inst, path: string): V {
    return this.#path({ $: "bind", path }, this.#local(inst));
  }
}
