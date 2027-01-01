/**
 * 配置の組み立て。
 *
 * @responsibility 検査を終えた配置を一度だけたどり、置かれるものと、その条件・渡す値を式の木で求める。状態を決めずに組み立て、描画を読み込まず、部品の名前では分けない。
 * @trace ARCH-000003
 */
import type { Definition } from "../contracts/attributes.ts";
import { builtIn } from "../contracts/built-in.ts";
import {
  type Each,
  isMarker,
  type Marker,
  type PartNode,
  type SlotNode,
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
import { type Inputs, isEventType, specOf } from "../contracts/shape.ts";
import { literal, type Reading } from "./read.ts";
import {
  hole,
  raisedAt,
  and,
  choose,
  depends,
  Known,
  list,
  lit,
  make,
  member,
  not,
  nothing,
  object,
  open,
  or,
  placedIn,
  put,
  factsOf,
  fieldOf,
  numberOf,
  type Row,
  readsOf,
  reduce,
  rowsOf,
  same,
  type Term,
  tagOf,
  truthOf,
  valued,
  forkOf,
} from "./term.ts";

/** 構成を持つ定義の一つ。 */
export type Unit = {
  id: string;
  kind: "part" | "ui" | "screen";
  subject: Subject;
  plan: Plan;
  reading: Reading;
  selects?: Definition["selects"];
};
export type Units = (t: Pick<Target, "id" | "owner">) => Unit;
/** 置いた部品・画面。 */
export type Instance = {
  path: string;
  unit: Unit;
  props: Readonly<Record<string, Term>>;
  variant: Term | undefined;
  /** 置いた側が決めた見た目。 */
  looks: readonly Term[];
  at: Placed | undefined;
  known: Map<string, Term>;
  /** 定義の中の式 → 画面から見た式。 */
  seen: Map<Term, Term>;
  /** 配置の名前 → 置いたもの。 */
  spots: Map<string, Placed[]>;
};
/** 置いたもの。 */
export type Placed = {
  path: string;
  id: string;
  /** 置いた側。 */
  inst: Instance;
  up: Placed | undefined;
  /** 組み込みの領域は役割。 */
  role?: string;
  /** 組み込みの領域が受ける値と通知の契約。 */
  takes?: Inputs;
  /** 部品・画面は、置いたもの。 */
  made?: Instance;
  props: Readonly<Record<string, Term>>;
  keys: readonly string[];
  /** 繰り返しのキーが決まっているときの、その値。 */
  keyed?: Term;
  /** 囲むものが置かれているときに、これが見える条件。 */
  when: readonly Term[];
  /** 対応する契約。 */
  supports: readonly string[];
  /** 見せ方を条件で切り替える領域か。 */
  switched: boolean;
  /** 繰り返しで置いたとき、元の並びの一件が持つ名前。 */
  title?: () => Term | undefined;
  words: Term[];
  inside: Placed[];
};
type Local = {
  inst: Instance;
  vars: ReadonlyMap<string, Term>;
  keys: readonly string[];
  keyed?: Term;
  title?: () => Term | undefined;
};
export type Tree = {
  root: Instance;
  all: readonly Placed[];
  /** 置いたものの場所から引く。 */
  at: (inst: Instance, id: string) => readonly Placed[];
  /** 契約に対応する配置。置いた順に並ぶ。 */
  supporting: (inst: Instance, pact: string) => readonly Placed[];
  instance: (path: string) => Instance | undefined;
  /** 中を組み立てたもの。 */
  units: () => ReadonlySet<Unit>;
  /** その定義の中の式を、画面から見た式へ直す。 */
  into: (inst: Instance, t: Term) => Term;
  /** 幅によって変わり得るか。 */
  varies: boolean;
  /** 組み立てきれなかった理由。 */
  short?: string;
};
/** 一つの画面で組み立てる数の上限。循環した配置や、桁違いに大きい並びで止まらないようにする。 */
const most = 40_000;
class TooLarge extends Error {}
/** 数が決まらない並びの、代表の一件。 */
const many = "*";

/** 数が決まらない並びの、一件の形。 */
function itemOf(
  t: Term,
  site: string,
  seen: Map<Term, Term> = new Map(),
): Term {
  let made = seen.get(t);
  if (!made) {
    made = itemIn(t, site, seen);
    seen.set(t, made);
  }
  return made;
}
function itemIn(t: Term, site: string, seen: Map<Term, Term>): Term {
  const x = valued(t),
    [f, arg] = x.of,
    body = x.op === "get" ? open(x) : undefined;
  if (body) return itemOf(body, site, seen);
  if (x.op === "choose") {
    const [when, a, b] = x.of as readonly [Term, Term, Term],
      sides = [a, b].filter((y) => rowsOf(y)?.length !== 0);
    return sides.length === 1
      ? itemOf(must(sides[0]), site, seen)
      : choose(when, itemOf(a, site, seen), itemOf(b, site, seen));
  }
  const rows = rowsOf(x);
  if (rows?.length === 1) return must(rows[0]).value;
  if (x.op === "call" && f?.op === "member") {
    const from = must(f.of[0]);
    if (/^\??(?:filter|slice|toSorted|toReversed)$/.test(f.name))
      return itemOf(from, site, seen);
    if (/^\??map$/.test(f.name)) {
      const made = arg && reduce(arg).apply?.([itemOf(from, site, seen)]);
      if (made) return made;
    }
  }
  return make("item", "一件", [x], { site });
}
/** given は、置く側が決める、外からの値。 */
export function treeOf(
  root: Unit,
  units: Units,
  thin: boolean,
  given: ReadonlyMap<string, Term> = new Map(),
): Tree {
  const all: Placed[] = [],
    instances = new Map<string, Instance>(),
    contents = new Map<Term, { nodes: readonly Resolved[]; local: Local }>();
  let short: string | undefined,
    varies =
      given.size > 0 ||
      Object.values(root.subject.conditions ?? {}).includes("Narrow");
  /** 外からの値のうち、決めてあるもの。 */
  const outer = new Map(
    [
      ...given,
      ...Object.entries(root.subject.conditions ?? {}).flatMap(([k, on]) =>
        on === "Narrow" ? [[k, lit(thin)] as const] : [],
      ),
    ].map(([k, v]) => [`prop ${k}`, v]),
  );
  const instance = (
    path: string,
    unit: Unit,
    props: Instance["props"],
    at: Placed | undefined,
    looks: readonly Term[],
    variant?: Term,
  ): Instance => {
    const inst: Instance = {
      path,
      unit,
      props,
      at,
      looks,
      variant,
      known: new Map(),
      seen: new Map(),
      spots: new Map(),
    };
    instances.set(path, inst);
    return inst;
  };
  /** 定義の中の式を、画面から見た式へ直す。 */
  function into(inst: Instance, t: Term): Term {
    if (!inst.at) return put(t, outer);
    const known = inst.seen.get(t);
    if (known) return known;
    const to = new Map<string, Term>();
    for (const x of readsOf(t)) {
      const name = x.slice(x.indexOf(" ") + 1);
      if (x.startsWith("state "))
        to.set(x, make("state", `${inst.path}.${name}`));
      else if (x.startsWith("prop ") && !placedIn(make("prop", name)))
        to.set(x, read(inst, name));
    }
    const made = put(t, to);
    // 名前の値を求めている途中は、仮の値が混じる。
    if (!reading) inst.seen.set(t, made);
    return made;
  }
  let reading = 0;
  /** 定義の中の名前の値。 */
  function read(inst: Instance, name: string): Term {
    const known = inst.known.get(name);
    if (known) return known;
    // 自分を読む値は、何に依るかを示せないものとして終える。
    inst.known.set(name, depends(name, []));
    reading += 1;
    const made = found(inst, name);
    reading -= 1;
    inst.known.set(name, made);
    return made;
  }
  function found(inst: Instance, name: string): Term {
    const { subject, plan, reading } = inst.unit;
    if (name === "variant" && inst.variant) return inst.variant;
    if (Object.hasOwn(inst.props, name)) return must(inst.props[name]);
    if (Object.hasOwn(subject.states ?? {}, name))
      return make("state", inst.at ? `${inst.path}.${name}` : name);
    const on = subject.conditions?.[name];
    if (on === "Narrow") {
      varies = true;
      return lit(thin);
    }
    if (on === "Layer") {
      for (let e = inst.at; e; e = e.up)
        if (/^(?:Dialog|Popup)$/.test(e.role ?? "")) return lit(true);
      return lit(false);
    }
    if (on) return make("prop", `${name}（${on}）`);
    if (Object.hasOwn(subject.computed ?? {}, name))
      return into(inst, reading.getter(name));
    if (Object.hasOwn(plan.values, name)) {
      const local = localOf(inst),
        body = () => termOf(plan.values[name], local);
      if (inst.at) return body();
      const value = body();
      return make("get", name, [value], { site: "values", body: () => value });
    }
    if (Object.hasOwn(subject.methods ?? {}, name))
      return make("method", `${inst.path}\n${name}`);
    const input = subject.inputs?.[name];
    if (!inst.at)
      return input !== undefined && isEventType(specOf(input).type)
        ? make("method", `${inst.path}\n${name}`)
        : (given.get(name) ?? make("prop", name));
    return input === undefined ? nothing() : literal(specOf(input).default);
  }
  const localOf = (inst: Instance): Local => ({
    inst,
    vars: new Map(),
    keys: [],
  });
  const pathOf = (path: string, at: Local): Term => {
    const [head = "", ...rest] = path.split(".");
    return rest.reduce(
      (t, k) => member(t, k),
      at.vars.get(head) ?? read(at.inst, head),
    );
  };
  const testOf = (t: Test, at: Local): Term => {
    switch (t.$) {
      case "present":
        return make("present", "", [termOf(t.of, at)]);
      case "equals":
        return same(termOf(t.of, at), termOf(t.to, at));
      case "not":
        return not(testOf(t.of, at));
      case "all":
        return and(t.of.map((x) => testOf(x, at)));
      case "any":
        return or(t.of.map((x) => testOf(x, at)));
      case "given":
        return lit(false);
      default:
        return termOf(t, at);
    }
  };
  /** 操作で行うこと。渡す値を書かなければ、起きた値をそのまま渡す。 */
  const actOf = (
    name: "event" | "call",
    f: Term,
    args: readonly Value[] | undefined,
    at: Local,
  ): Term =>
    make("act", args ? `${name} args` : name, [
      f,
      ...(args ?? []).map((x) => termOf(x, at)),
    ]);
  /** 構成に書いた値。 */
  function termOf(v: Value, at: Local): Term {
    if (!isMarker(v))
      return Array.isArray(v)
        ? list(v.map((x) => termOf(x, at)))
        : v && typeof v === "object"
          ? object(Object.entries(v).map(([k, x]) => [k, termOf(x, at)]))
          : lit(v);
    const m: Marker = v,
      { plan } = at.inst.unit;
    switch (m.$) {
      case "bind":
        return pathOf(m.path, at);
      case "str":
        return make(
          "string",
          m.id,
          m.params ? [termOf(m.params as Value, at)] : [],
        );
      case "event":
        return actOf("event", pathOf(m.path, at), m.args, at);
      case "call":
        return actOf(
          "call",
          make("method", `${at.inst.path}\n${m.path}`, at.keys.map(lit)),
          m.args ?? [],
          at,
        );
      case "sequence":
        return make(
          "act",
          "sequence",
          m.events.map((x) => termOf(x, at)),
        );
      case "raised":
        return raisedAt(m.at);
      case "choose":
        return choose(
          testOf(m.when, at),
          termOf(m.to, at),
          termOf(m.other, at),
        );
      case "concat":
        return make(
          "text",
          hole.repeat(m.of.length),
          m.of.map((x) => termOf(x, at)),
        );
      case "repeat": {
        const { rows, whole } = rowsIn(m.each, at),
          made = list(rows.map((r) => termOf(m.item, r.at)));
        return whole
          ? list(
              rows.map((r, i) =>
                r.when.length
                  ? choose(and(r.when), list([must(made.of[i])]), list([]))
                  : must(made.of[i]),
              ),
              new Set(rows.flatMap((r, i) => (r.when.length ? [i] : []))),
            )
          : make("call", "", [
              member(termOf(m.each.of, at), "map"),
              make("function", "…", [must(made.of[0])], {
                apply: () => must(made.of[0]),
              }),
            ]);
      }
      case "nodes": {
        const slot = plan.fills.get(m);
        return slot
          ? contentOf(slot, at)
          : filled(
              m.nodes.map((n) => must(plan.inner.get(n as never))),
              at,
            );
      }
      case "style":
        return make("text", `自身の ${m.path}`);
      default:
        return testOf(m, at);
    }
  }
  type Rows = {
    rows: readonly { at: Local; when: readonly Term[] }[];
    /** 項目がすべて分かるか。 */
    whole: boolean;
  };
  /**
   * 並びの項目が持つ名前。項目に名前がなければ、並びを作るときに読んだ入力のうち、同じ数の並びから取る。
   * 読んでいない入力は、数が同じでも使わない。
   */
  function titleOf(each: Each, at: Local, rows: readonly Row[], i: number) {
    const { inst } = at,
      { of } = each,
      name = isMarker(of) && of.$ === "bind" ? of.path : "",
      used =
        !at.vars.has(name) &&
        Object.hasOwn(inst.unit.subject.computed ?? {}, name)
          ? [...readsOf(inst.unit.reading.getter(name))]
              .filter((x) => x.startsWith("prop "))
              .map((x) => rowsOf(read(inst, x.slice("prop ".length))))
          : [];
    for (const list of [rows, ...used]) {
      const x = list?.length === rows.length && reduce(must(list[i]).value);
      if (x && x.op === "object")
        for (const k of ["name", "label"]) {
          const found = fieldOf(x, k);
          if (found && (found.op !== "lit" || found.value)) return found;
        }
    }
    return undefined;
  }
  /** 繰り返しの項目。数が決まらない並びは、代表の一件だけを置く。 */
  function rowsIn(each: Each, at: Local): Rows {
    const of = termOf(each.of, at),
      known = rowsOf(of),
      rows: readonly Row[] = known ?? [
        { when: [], value: itemOf(of, `${at.inst.path}.${each.as}`) },
      ];
    return {
      whole: !!known,
      rows: rows.flatMap(({ value, when }, i) => {
        const vars = new Map(at.vars).set(each.as, value);
        if (each.index)
          vars.set(
            each.index,
            known ? numberOf(rows, i) : make("item", "番号", [value]),
          );
        const inner = { ...at, vars },
          key = reduce(termOf(each.key, inner)),
          only =
            each.only === undefined
              ? lit(true)
              : same(key, termOf(each.only, inner)),
          is = truthOf(only);
        return is === false
          ? []
          : [
              {
                at: {
                  ...inner,
                  title: () => titleOf(each, at, rows, i),
                  keys: [...at.keys, known ? tagOf(key) : many],
                  ...(known ? { keyed: key } : {}),
                },
                when: is ? when : [...when, only],
              },
            ];
      }),
    };
  }
  let made = 0;
  const content = (nodes: readonly Resolved[], local: Local): Term => {
    made += 1;
    const t = make("content", String(made), [], { site: root.id });
    contents.set(t, { nodes, local });
    return t;
  };
  /** 並びに一件でもあるか。数が決まらない並びは、空のこともある。 */
  const some = (each: Each, at: Local): Term => {
    const of = termOf(each.of, at),
      rows = rowsOf(of);
    return rows
      ? or(rows.map((x) => and(x.when)))
      : not(same(member(of, "length"), lit(0)));
  };
  /** 差し込んだときに、一つでも中身があるか。項目ごとの条件は、分からないものとして残す。 */
  function stands(r: Resolved, at: Local): Term {
    const n = r.node as { when?: Test; each?: Each },
      test = n.when ? testOf(n.when, at) : lit(true);
    if (n.each)
      return and([
        some(n.each, at),
        !n.when || outside(n) ? test : depends("見える項目がある", [test]),
      ]);
    return r.kind === "group"
      ? and([
          test,
          or(must(r.slots.get("children")).nodes.map((x) => stands(x, at))),
        ])
      : test;
  }
  /** 差し込んだ中身が、どれか一つでも見える条件。中身の一つずつが持つ条件から分かるので、置くときには重ねて添えない。 */
  const stood = new Map<Term, Term>();
  /** 差し込む中身。どれも消えるときは、中身がない。 */
  const filled = (nodes: readonly Resolved[], at: Local): Term => {
    if (!nodes.length) return nothing();
    const test = or(nodes.map((r) => stands(r, at))),
      made = content(nodes, at);
    stood.set(made, reduce(test));
    return choose(test, made, nothing());
  };
  function contentOf(s: Slot, at: Local): Term {
    if (!s.items) return s.asks ? content(s.nodes, at) : filled(s.nodes, at);
    // 並びの差し込み先。項目ごとの中身を、条件ごと並べる。
    const rows = s.items.flatMap((x): Row[] => {
      const [r] = x.nodes,
        n = must(r).node as { when?: Test; each?: Each };
      if (!n.each)
        return [
          {
            when: n.when ? [testOf(n.when, at)] : [],
            value: contentOf(x, at),
          },
        ];
      const bare = [{ ...must(r), node: { ...n, each: undefined } as never }];
      const { rows, whole } = rowsIn(n.each, at),
        any = whole ? [] : [some(n.each, at)];
      return rows.map((y) => ({
        when: [...any, ...y.when],
        value: content(bare, y.at),
      }));
    });
    return list(
      rows.map((r) =>
        r.when.length
          ? choose(and(r.when), list([r.value]), list([]))
          : r.value,
      ),
      new Set(rows.flatMap((r, i) => (r.when.length ? [i] : []))),
    );
  }

  function placeAll(
    nodes: readonly Resolved[],
    at: Local,
    up: Placed | undefined,
    when: readonly Term[],
  ): void {
    for (const r of nodes) {
      const n = r.node as { when?: Test; each?: Each },
        before = outside(n);
      if (!n.each) {
        placeOne(r, at, up, withTest(when, n.when, at));
        continue;
      }
      const kept = before ? withTest(when, n.when, at) : when;
      if (!kept) continue;
      // 項目があるときに必ず成り立つ条件は、項目には要らない。
      const facts = factsOf([some(n.each, at)]),
        around = kept.filter((x) => facts.truthOf(x) !== true);
      for (const x of rowsIn(n.each, at).rows)
        placeOne(
          r,
          x.at,
          up,
          withTest([...around, ...x.when], before ? undefined : n.when, x.at),
        );
    }
  }
  /** 条件を足す。成り立たないと分かれば undefined。 */
  const withTest = (
    when: readonly Term[],
    t: Test | undefined,
    at: Local,
  ): readonly Term[] | undefined => {
    if (!t) return when;
    const x = testOf(t, at),
      is = truthOf(x);
    return is === false ? undefined : is ? when : [...when, x];
  };
  /** 値が中身なら置き、文字なら名前の手掛かりにする。 */
  function show(
    v: Term,
    up: Placed | undefined,
    when: readonly Term[],
    more: ReadonlyMap<string, Term> = new Map(),
  ): void {
    const x = reduce(v),
      inner = contents.get(x);
    if (inner) {
      placeAll(
        inner.nodes,
        {
          ...inner.local,
          vars: new Map([...inner.local.vars, ...more]),
        },
        up,
        when,
      );
      return;
    }
    const fork = forkOf(x);
    if (fork) {
      const { test, yes, no } = fork;
      show(
        yes,
        up,
        stood.get(reduce(yes)) === test ? when : [...when, test],
        more,
      );
      show(no, up, [...when, not(test)], more);
      return;
    }
    if (x.op === "list")
      for (const r of rowsOf(x) ?? [])
        show(r.value, up, [...when, ...r.when], more);
    else {
      // 数が決まらない並びの中身は、代表の一件を置く。
      const one = x.op === "call" ? itemOf(x, "") : x;
      if (one !== x && one.op !== "item") show(one, up, when, more);
      else if (x.op !== "lit" || (x.value ?? true) !== true) up?.words.push(x);
    }
  }
  function placeOne(
    r: Resolved,
    at: Local,
    up: Placed | undefined,
    when: readonly Term[] | undefined,
  ): void {
    if (!when || new Known(when).dead) return;
    const n = r.node;
    if (r.kind === "text") {
      if ("value" in n) show(termOf(n.value, at), up, when);
    } else if (r.kind === "group")
      placeAll(must(r.slots.get("children")).nodes, at, up, when);
    else if (r.kind === "slot") {
      const { slot, id, props = {} } = n as SlotNode,
        from = all.length;
      show(
        pathOf(slot, at),
        up,
        when,
        new Map(Object.entries(props).map(([k, x]) => [k, termOf(x, at)])),
      );
      const first = all[from];
      if (first) spot(at.inst, id, first);
    } else place(r, n as PartNode, at, up, when);
  }
  const spot = (inst: Instance, id: string, e: Placed): void => {
    inst.spots.set(id, [...(inst.spots.get(id) ?? []), e]);
  };
  /** 見た目の指定から、経路の値を引く。手前の指定が決めていない場合は、その場合だけ次を見る。 */
  const lookAt = (looks: readonly Term[], path: string): Term =>
    looks.reduceRight<Term>((next, x) => {
      const v = reduce(path.split(".").reduce((t, k) => member(t, k), x));
      return orElse(v, next);
    }, nothing());
  function place(
    r: Resolved,
    n: PartNode,
    at: Local,
    up: Placed | undefined,
    when: readonly Term[],
  ): void {
    if (all.length >= most) throw new TooLarge();
    const { inst } = at,
      id = r.id ?? "",
      path = `${inst.path}/${id}${at.keys.length ? `#${at.keys.join("#")}` : ""}`,
      given = Object.fromEntries(
        Object.entries(n.props ?? {})
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => [k, termOf(v, at)]),
      ),
      looks = [
        ...(n.appearance === undefined ? [] : [termOf(n.appearance, at)]),
        ...(inst.unit.kind !== "part"
          ? []
          : n.part
            ? inst.looks.map((x) => lookAt([x], n.part))
            : inst.looks),
      ],
      e: Placed = {
        path,
        id,
        inst,
        up,
        props: given,
        keys: at.keys,
        ...(at.keyed ? { keyed: at.keyed } : {}),
        when,
        supports: Object.keys(n.supports ?? {}),
        switched: false,
        ...(at.title ? { title: at.title } : {}),
        words: [],
        inside: [],
      };
    all.push(e);
    up?.inside.push(e);
    spot(inst, id, e);
    if (n.of?.startsWith("@")) {
      const role = given.role && reduce(given.role);
      e.role =
        n.of === "@Region"
          ? role?.op === "lit"
            ? String(role.value ?? "None")
            : "None"
          : n.of.slice(1);
      const spec = builtIn(
        n.of,
        role?.op === "lit"
          ? [role.value === undefined ? undefined : String(role.value)]
          : role
            ? []
            : undefined,
      )?.inputs;
      if (spec) e.takes = spec;
      const seen = lookAt(looks, "Visibility"),
        // 決めていない場合は見える。
        shown = same(orElse(seen, lit("Visible")), lit("Visible")),
        opens =
          /^(?:Dialog|Popup|Tooltip)$/.test(e.role) && given.open
            ? given.open
            : lit(true),
        more = [shown, opens].filter((x) => truthOf(x) !== true);
      e.when = [...when, ...more];
      e.switched = seen.op !== "lit" || seen.value !== undefined;
      if (new Known(e.when).dead) {
        // 決して見えない領域は、置かない。
        all.pop();
        up?.inside.pop();
        inst.spots.get(id)?.pop();
        return;
      }
      placeAll(r.slots.get("children")?.nodes ?? [], at, e, []);
      return;
    }
    const target = must(r.target),
      unit = units(target),
      props: Record<string, Term> = {
        ...Object.fromEntries(
          Object.entries(unit.selects?.[target.variant] ?? {}).map(([k, v]) => [
            k,
            literal(v),
          ]),
        ),
        ...given,
      };
    for (const [k, s] of r.slots) props[k] = contentOf(s, at);
    e.made = instance(
      path,
      unit,
      props,
      e,
      looks,
      n.variant === undefined
        ? target.variant
          ? lit(target.variant)
          : undefined
        : termOf(n.variant, at),
    );
    // 置いた画面の中は、その画面の側で組み立てる。
    if (unit.kind === "part")
      placeAll([unit.plan.root], localOf(e.made), e, []);
  }
  const top = instance(root.id, root, {}, undefined, []);
  try {
    placeAll([root.plan.root], localOf(top), undefined, []);
  } catch (e) {
    if (!(e instanceof TooLarge)) throw e;
    short = `置くものが ${most} を超える`;
  }
  return {
    root: top,
    all,
    at: (inst, id) => inst.spots.get(id) ?? [],
    supporting: (inst, pact) =>
      all.filter((e) => e.inst === inst && e.supports.includes(pact)),
    instance: (path) => instances.get(path),
    units: () => new Set([...instances.values()].map((x) => x.unit)),
    into,
    varies,
    ...(short ? { short } : {}),
  };
}
/** 値のない枝だけを、次の値に替える。 */
function orElse(t: Term, next: Term, seen: Map<Term, Term> = new Map()): Term {
  if (t.op === "lit") return t.value === undefined ? next : t;
  if (t.op !== "choose") return t;
  const known = seen.get(t);
  if (known) return known;
  const [test, a, b] = t.of as readonly [Term, Term, Term],
    made = choose(test, orElse(a, next, seen), orElse(b, next, seen));
  seen.set(t, made);
  return made;
}
/** 外側から順に並べた、囲むものと自身。 */
export function chainOf(e: Placed): readonly Placed[] {
  const list: Placed[] = [];
  for (let x: Placed | undefined = e; x; x = x.up) list.unshift(x);
  return list;
}
/** 見えている条件の全部。囲むものの条件を含む。 */
export const conditionsOf = (e: Placed): readonly Term[] =>
  chainOf(e).flatMap((x) => x.when);
