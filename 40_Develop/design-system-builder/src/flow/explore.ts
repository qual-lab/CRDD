/**
 * 状態をたどって、操作でどの表示へ移るかを求める。
 *
 * @responsibility 見える表示を左右する状態だけを選び、操作の処理を読んで次の状態を作る。画面を開かず、利用者の処理も実行しない。
 * @trace ARCH-000003
 */
import { Paths, Reuse } from "./reuse.ts";
import { Cut, Impossible, invoke, type Names, Thrown } from "./script.ts";
import {
  type Elem,
  type Held,
  type Inst,
  isAction,
  isAutomatic,
  Tree,
  type Unit,
  type Units,
  widthKey,
} from "./tree.ts";
import {
  type Act,
  alike,
  branches,
  Choice,
  denied,
  type Effect,
  Lent,
  lent,
  newAct,
  sourcesOf,
  TooMany,
  textOf,
  Unknown,
  type V,
} from "./value.ts";

export type State = ReadonlyMap<string, V>;
/** ある状態で見えているもの。 */
export type Look = {
  /** 置かれている別の画面。 */
  views: readonly Elem[];
  /** 項目と結び付いた本文。 */
  panels: readonly Elem[];
  /** 見える条件を持って並ぶ領域。shown は、見えているもの。 */
  groups: readonly {
    path: string;
    all: readonly Elem[];
    shown: readonly Elem[];
  }[];
  /** 開いている対話・浮遊面。前面のものが後ろ。 */
  overlays: readonly Elem[];
  key: string;
};
export type Point = {
  key: string;
  state: State;
  tree: Tree;
  look: Look;
  /** 開いた直後の状態か。 */
  start: boolean;
};
/** 条件の一つ。 */
export type Asked = {
  label: string;
  is: boolean;
  key: string;
  /** 済んだものを覚える入れ物に聞く条件。 */
  noted?: boolean;
  /** 「x が値と同じ」の x と値。 */
  same?: { of: string; to: unknown };
};
export type Step = {
  elem: Elem;
  /** 操作の名前（onPress など）。別の画面が起こす通知は、その名前。 */
  event: string;
  from: Point;
  to: Point;
  when: readonly Asked[];
  effects: readonly Effect[];
};
export type Stuck = { elem: Elem; event: string; from: Point; reason: string };
/** 利用者の操作でない通知で起きる、表示の変化。 */
export type Drift = { elem: Elem; event: string; from: Point; to: Point };
/** 一つの画面を調べるのにかかった量。計測に使い、結果は左右しない。 */
type Cost = {
  seconds: number;
  /** 組み立てた構成木の数。 */
  trees: number;
  /** 使い回しをやめ、初めからやり直したか。 */
  restarted: boolean;
};
export type Explored = {
  root: Unit;
  points: readonly Point[];
  steps: readonly Step[];
  stuck: readonly Stuck[];
  drifts: readonly Drift[];
  /** 画面全体を追いきれなかった理由。ここまでに分かった表示と移動だけを持つ。 */
  short?: string;
  /** 見える表示を左右する、外から受ける値と、比べた値。 */
  outer: ReadonlyMap<string, readonly V[]>;
  /** 外から受ける値のうち、開いた後も見える表示を左右するもの。最初の状態を決めるだけのものは入らない。 */
  live: ReadonlySet<string>;
  cost: Cost;
};
const most = 1500;
/** 領域が見えるか。部品は、根の領域の見え方で決まる。 */
function seenOf(e: Elem): V | undefined {
  if (e.visible !== undefined) return e.visible;
  if (e.unit?.kind !== "part") return undefined;
  const all = e.inside.map(seenOf).filter((x) => x !== undefined);
  return all.length ? (all.find((x) => x !== false) ?? false) : undefined;
}
/** 流れの中に置いた浮遊面は、重ねた表示ではない。 */
const floats = (e: Elem): boolean =>
  e.role === "Dialog" || (e.role === "Popup" && e.props.anchor !== undefined);
/** 別の画面の中か。 */
const nestedIn = (tree: Tree, e: Elem): boolean =>
  e.inst !== tree.root && viewOf(e.inst) !== tree.root;
export function viewOf(inst: Inst): Inst {
  let at = inst;
  while (at.unit.kind === "part" && at.at) at = at.at.inst;
  return at;
}
const chain = (e: Elem): readonly Elem[] => {
  const list: Elem[] = [];
  for (let x: Elem | undefined = e; x; x = x.up) list.unshift(x);
  return list;
};
export const pathTo = chain;
/** 重ねた表示を、開いた順に並べた名前。二つ以上を開いているときだけ、状態に持つ。 */
export const orderKey = "(重なり)";
/** 並びの要素と、その中の見え方。重ねた表示は、開いた順が分かればその順に、分からなければ置いた順に並べる。 */
function lookOf(tree: Tree, order?: V): Look {
  const views: Elem[] = [],
    panels: Elem[] = [],
    overlays: Elem[] = [],
    groups: Look["groups"][number][] = [];
  for (const e of tree.elems) {
    if (floats(e)) {
      if (
        !e.hidden &&
        !e.up?.hidden &&
        !chain(e).some((x) => x !== e && x.hidden)
      )
        overlays.push(e);
      continue;
    }
    if (nestedIn(tree, e)) continue;
    if (e.unit && e.unit.kind !== "part") views.push(e);
    if (e.role === "TabPanel" && !e.hidden && e.props.panel !== undefined)
      panels.push(e);
    const list = e.inside.filter((x) => seenOf(x) !== undefined);
    if (list.length > 1 && !e.hidden)
      groups.push({
        path: e.path,
        all: list,
        shown: list.filter((x) => seenOf(x) !== false),
      });
  }
  if (typeof order === "string") {
    const list = order.split("\n");
    overlays.sort((a, b) => list.indexOf(a.path) - list.indexOf(b.path));
  }
  return {
    views,
    panels,
    groups,
    overlays,
    key: [
      ...views.map((e) => `v ${e.path}`),
      ...panels.map(
        (e) => `p ${textOf(e.props.panel)} ${textOf(e.props.item)}`,
      ),
      ...groups.map((g) => `g ${g.path} ${g.shown.map((x) => x.path).join()}`),
      ...overlays.map((e) => `o ${e.path}`),
    ].join("\n"),
  };
}
/** 見える表示を左右する値。 */
function sources(tree: Tree): {
  from: Set<string>;
  same: Map<string, Set<V>>;
} {
  const from = new Set<string>(),
    equal = new Map<string, Set<V>>(),
    add = (v: V) => {
      for (const k of sourcesOf(v)) from.add(k);
      const deep = (x: V): void => {
        if (x instanceof Choice) {
          deep(x.when);
          return;
        }
        if (!(x instanceof Unknown)) return;
        if (x.same && !(x.same.to instanceof Unknown)) {
          if (!equal.has(x.same.of)) equal.set(x.same.of, new Set());
          equal.get(x.same.of)?.add(x.same.to);
        }
        if (x.denied) deep(x.denied);
        for (const y of x.parts ?? []) deep(y);
      };
      deep(v);
    };
  for (const e of tree.elems) {
    if (floats(e)) {
      for (const w of e.when) add(w);
      // 開く条件は、置いた側の配置が持つことがある。
      for (const x of chain(e)) {
        if (x.unit?.kind === "part" && x.inside.length === 1)
          for (const w of x.when) add(w);
      }
      continue;
    }
    if (nestedIn(tree, e)) continue;
    if (e.unit && e.unit.kind !== "part") for (const w of e.when) add(w);
    if (e.role === "TabPanel") {
      add(e.props.panel);
      add(e.props.item);
    }
    // 数の決まらない並びは、代表の一件だけを置いている。
    const list = e.inside.filter((x) => seenOf(x) !== undefined);
    if (list.length > 1 || list.some((x) => x.path.endsWith("#*")))
      for (const x of list) add(seenOf(x));
  }
  return { from, same: equal };
}
/** 値の中に、決まらない所があるか。 */
const loose = (v: V): boolean =>
  v instanceof Unknown ||
  v instanceof Choice ||
  (!!v && typeof v === "object" && Object.values(v).some(loose));
/** 見える表示を左右する値と、外からの値が比べられている値。 */
type Traced = { keys: ReadonlySet<string>; outer: Map<string, Set<V>> };
export function explore(root: Unit, units: Units, width: boolean): Explored {
  const from = performance.now(),
    cost: Cost = { seconds: 0, trees: 0, restarted: false },
    done = (found: Explored): Explored => {
      cost.seconds = (performance.now() - from) / 1000;
      return found;
    };
  try {
    return done(traceAll(root, units, width, cost, new Reuse()));
  } catch (e) {
    // 使い回す値を書き換える定義や、持ち主を引き直せない中身があるときは、状態ごとに初めから求める。
    if (!(e instanceof Lent)) throw e;
    cost.restarted = true;
    return done(traceAll(root, units, width, cost));
  }
}
function traceAll(
  root: Unit,
  units: Units,
  width: boolean,
  cost: Cost,
  reuse?: Reuse,
): Explored {
  let traced: Traced = { keys: new Set(), outer: new Map() };
  const tops = new Map<Unit, Names>();
  lent.out = new WeakSet();
  for (;;) {
    // 使い回さないときは、本文の最上位の値も、たどり直すたびに求める。
    const made = pass(
      root,
      units,
      width,
      traced,
      reuse ? tops : new Map(),
      cost,
      reuse,
    );
    if (!("more" in made)) return made;
    // 奥の表示が、別の状態に左右されていた。それも選んで、初めからたどり直す。
    traced = made.more;
  }
}
/** 選んだ状態だけで、一度たどる。足りない状態が見つかれば、加えたものを返す。 */
function pass(
  root: Unit,
  units: Units,
  width: boolean,
  { keys: tracked, outer }: Traced,
  tops: Map<Unit, Names>,
  cost: Cost,
  reuse: Reuse | undefined,
): Explored | { more: Traced } {
  const more: Traced & { keys: Set<string> } = {
    keys: new Set(tracked),
    outer: new Map([...outer].map(([k, v]) => [k, new Set(v)])),
  };
  let grown = false;
  const learn = (tree: Tree) => {
    const { from, same: equal } = sources(tree);
    for (const k of from)
      if (!more.keys.has(k)) {
        more.keys.add(k);
        grown = true;
      }
    for (const [k, all] of equal) {
      // 選べる値の型を持つものは、型の値へ分ける。
      const h = tree.held.get(k);
      if (!h || h.state || h.choices) continue;
      const known = more.outer.get(k) ?? new Set<V>();
      for (const v of all)
        if (!known.has(v)) {
          known.add(v);
          grown = true;
        }
      more.outer.set(k, known);
    }
  };
  const changes = new Map<Point, Map<string, State>>(),
    /** 一度調べた状態。名前へ直す前に引く。 */
    named = new Map<State, Point>(),
    /** 姿を求めるのに引いた状態から、前に作った姿を引く。 */
    trees = new Paths<Point>((a, b) => a === b),
    canonical = new Map<string, Point>(),
    make = (state: State): Point => {
      const same = named.get(state) ?? built(state);
      named.set(state, same);
      return same;
    },
    built = (state: State): Point => {
      const of = (on: { value: V } | undefined) => on && textOf(on.value),
        held = (key: string) =>
          state.has(key) ? textOf(state.get(key)) : undefined,
        // 使い回さないときは、姿も状態ごとに求める。
        known = reuse && trees.find(held);
      if (known) return known.result;
      cost.trees++;
      const tree = new Tree(root, units, state, tracked, tops, reuse),
        key = [...tree.held.values()]
          .filter((h) => tracked.has(h.key))
          .map((h) => {
            const inst = tree.insts.get(h.key.slice(0, h.key.lastIndexOf(".")));
            return `${h.key}=${inst ? textOf(tree.read(inst, h.name)) : ""}`;
          })
          .concat(
            [widthKey, orderKey].map((k) => `${k}=${textOf(state.get(k))}`),
          )
          .sort()
          .join("\n"),
        found = canonical.get(key),
        point = found ?? {
          key,
          state,
          tree,
          look: lookOf(tree, state.get(orderKey)),
          start: false,
        };
      if (!found) canonical.set(key, point);
      trees.keep(
        [
          // 幅と重なりの順は、姿が使わなくても分ける。
          [widthKey, held(widthKey)],
          [orderKey, held(orderKey)],
          ...[...tree.used]
            .filter(([k]) => k !== widthKey)
            .map(([k, on]) => [k, of(on)] as const),
        ],
        point,
      );
      if (!found) learn(tree);
      return point;
    },
    /** 選べる値が決まらない所を、それぞれの値へ分ける。 */
    split = (
      state: State,
      when: readonly Asked[],
      room = { left: 512 },
    ): readonly { point: Point; when: readonly Asked[] }[] => {
      if (--room.left < 0)
        throw new TooMany("最初に選べる値の組み合わせが 512 を超える");
      const point = make(state),
        { tree } = point;
      let held: Held | undefined, list: readonly V[] | undefined;
      for (const [k, h] of tree.open)
        if (h.choices) {
          held = h;
          list = h.choices;
          void k;
          break;
        }
      if (!held)
        for (const [k, v] of outer)
          if (!state.has(k) && tree.held.has(k)) {
            held = tree.held.get(k);
            list = [...v];
            break;
          }
      if (!held || !list) return [{ point, when }];
      const { key, name } = held;
      return list.flatMap((v) =>
        split(
          new Map([...state, [key, v]]),
          [
            ...when,
            {
              key: `${key}===${textOf(v)}`,
              label: `${name} が ${textOf(v, true)}`,
              is: true,
            },
          ],
          room,
        ),
      );
    };
  /** 元の値が変わったとき、初めへ戻す状態。画面から外れたものの状態は残さない。 */
  const settled = (before: Point, state: State): State => {
    const { tree } = make(state),
      next = new Map(state);
    for (const k of state.keys()) {
      if (k === widthKey || outer.has(k)) continue;
      const inst = tree.insts.get(k.slice(0, k.lastIndexOf(".")));
      if (!inst) next.delete(k);
    }
    for (const [path, inst] of tree.insts) {
      const old = before.tree.insts.get(path);
      if (!old) continue;
      for (const [name, s] of Object.entries(inst.unit.subject.states ?? {})) {
        const key = `${path}.${name}`;
        if (!s.resets?.length || !next.has(key)) continue;
        if (
          s.resets.some(
            (r) =>
              textOf(before.tree.path(old, r)) !== textOf(tree.path(inst, r)),
          )
        )
          next.delete(key);
      }
    }
    return next.size === state.size ? state : next;
  };
  let short: string | undefined;
  const steps: Step[] = [],
    stuck: Stuck[] = [],
    drifts: Drift[] = [],
    seen = new Set<string>(),
    waiting: Point[] = [],
    visit = (p: Point) => {
      if (seen.has(p.key)) return;
      seen.add(p.key);
      waiting.push(p);
    };
  try {
    for (const w of width ? [false, true] : [undefined])
      for (const { point } of split(
        new Map(w === undefined ? [] : [[widthKey, w]]),
        [],
      )) {
        point.start = true;
        visit(point);
      }
  } catch (e) {
    if (!(e instanceof TooMany)) throw e;
    short = e.message;
    const point = make(new Map(width ? [[widthKey, false]] : []));
    point.start = true;
    visit(point);
  }
  const points: Point[] = [];
  for (let p = waiting.shift(); p; p = waiting.shift()) {
    if (points.length >= most) {
      short = `表示の組み合わせが ${most} を超える`;
      break;
    }
    points.push(p);
    if (grown) return { more };
    const reached = new Set([p.look.key]);
    for (const op of operationsOf(p)) {
      try {
        for (const x of run(p, op)) {
          if (op.automatic) {
            // 利用者の操作でも着く表示は、その線で示す。
            if (!reached.has(x.to.look.key)) drifts.push(x);
            reached.add(x.to.look.key);
            continue;
          }
          reached.add(x.to.look.key);
          steps.push(x);
          visit(x.to);
        }
      } catch (e) {
        if (!(e instanceof TooMany)) throw e;
        stuck.push({
          elem: op.elem,
          event: op.event,
          from: p,
          reason: e.message,
        });
      }
    }
  }
  const live = new Set<string>();
  for (const p of points.filter((x) => x.start)) {
    const fixed = new Map(p.state);
    for (const h of p.tree.held.values()) {
      const inst = p.tree.insts.get(h.key.slice(0, h.key.lastIndexOf(".")));
      if (h.state && tracked.has(h.key) && inst)
        fixed.set(h.key, p.tree.read(inst, h.name));
    }
    for (const k of p.state.keys()) {
      const h = p.tree.held.get(k);
      if (!h || h.state || live.has(k)) continue;
      for (const v of outer.get(k) ?? h.choices ?? [])
        if (make(new Map([...fixed, [k, v]])).look.key !== p.look.key)
          live.add(k);
    }
  }
  if (grown) return { more };
  return {
    root,
    points,
    steps,
    stuck,
    drifts,
    ...(short ? { short } : {}),
    outer: new Map([...outer].map(([k, v]) => [k, [...v]])),
    live,
    cost,
  };

  function run(p: Point, op: Operation): readonly Step[] {
    const made: Step[] = [];
    for (const b of branches<Act | undefined>(
      (r) => {
        const act = r.act as Act;
        for (const u of op.when) if (!r.decide(u)) return undefined;
        try {
          invoke(op.call, op.args, r);
        } catch (e) {
          // 投げるまでに起きたことは残る。値がなくて続けられない枝は、起きない組み合わせとする。
          if (e instanceof Impossible) return undefined;
          if (!(e instanceof Thrown)) throw e;
          if (e instanceof Cut) stopped(act);
        }
        if (act.later.length) {
          // 表示が確定した後の処理は、新しい姿の部品へ届く。
          const { tree } = make(after(p, act));
          p.tree.now = tree;
          try {
            for (let f = act.later.shift(); f; f = act.later.shift())
              invoke(f, [], r);
          } catch (e) {
            if (!(e instanceof Thrown)) throw e;
            if (e instanceof Cut) stopped(act);
          } finally {
            p.tree.now = p.tree;
          }
        }
        return act;
      },
      400,
      newAct,
    )) {
      if (!b.value) continue;
      for (const reason of b.value.doubts)
        stuck.push({ elem: op.elem, event: op.event, from: p, reason });
      const when = b.asked.map(
        ({ of, is }): Asked => ({
          key: of.key,
          label: of.label,
          is,
          noted: (of.denied ?? of).noted,
          ...(of.same ? { same: of.same } : {}),
        }),
      );
      for (const to of split(after(p, b.value), when))
        made.push({
          elem: op.elem,
          event: op.event,
          from: p,
          to: piled(p, to.point),
          when: to.when,
          effects: b.value.effects,
        });
    }
    return made;
  }
  /** 前から開いていた表示の上に、新しく開いた表示を重ねる。 */
  function piled(p: Point, q: Point): Point {
    const now = q.look.overlays.map((e) => e.path),
      old = p.look.overlays.map((e) => e.path).filter((x) => now.includes(x)),
      order =
        now.length > 1
          ? [...old, ...now.filter((x) => !old.includes(x))].join("\n")
          : undefined;
    if (q.state.get(orderKey) === order) return q;
    const state = new Map(q.state);
    if (order === undefined) state.delete(orderKey);
    else state.set(orderKey, order);
    return make(state);
  }
  /** 処理の後の状態。同じ姿から同じ値へ替えるなら、結果も同じになる。 */
  function after(p: Point, act: Act): State {
    const known = changes.get(p) ?? new Map<string, State>(),
      key = [...act.pending]
        .filter(([k]) => tracked.has(k))
        .map(([k, v]) => `${k}=${textOf(v)}`)
        .join("\n");
    changes.set(p, known);
    let state = known.get(key);
    if (!state) {
      state = settled(p, moved(p, act));
      known.set(key, state);
    }
    return state;
  }
  /** 続きを読めなかった枝。後で上書きされるかが分からないので、それまでの変化も移動にしない。 */
  function stopped(act: Act): void {
    act.pending.clear();
    act.later.length = 0;
  }
  /** 替えた状態を反映する。見える表示に関わらない、決まらない値は持ち越さない。 */
  function moved(p: Point, act: Act): State {
    let next = new Map(p.state);
    const doubtful: string[] = [];
    for (const [k, to] of act.pending) {
      if (!tracked.has(k)) continue;
      const h = p.tree.held.get(k),
        inst = p.tree.insts.get(k.slice(0, k.lastIndexOf("."))),
        old = h && inst ? p.tree.read(inst, h.name) : undefined;
      // 前の値から作り続ける値（番号など）は、どこまで進んでも同じ「替わった後の値」とみなす。
      const v =
        to instanceof Unknown &&
        old instanceof Unknown &&
        to.key !== old.key &&
        to.key.includes(old.key)
          ? new Unknown(`${k}′`, { label: h?.name ?? k, from: [k] })
          : to;
      // 決まった初期値へ戻すことは、替えていないことと同じ。
      if (
        inst &&
        h &&
        !inst.unit.subject.states?.[h.name]?.initial &&
        alike(v, p.tree.initial(inst, h.name))
      )
        next.delete(k);
      else next.set(k, v);
      if (loose(v) && !p.tree.held.get(k)?.choices) doubtful.push(k);
    }
    for (const k of doubtful) {
      const without = new Map(next);
      if (p.state.has(k)) without.set(k, p.state.get(k));
      else without.delete(k);
      // 調べた状態は書き換えない。前に調べた姿と食い違う。
      if (make(without).look.key === make(next).look.key) next = without;
    }
    return next;
  }
}
export type Operation = {
  elem: Elem;
  event: string;
  call: V;
  args: readonly V[];
  when: readonly Unknown[];
  /** 描画・時間・キーが起こす通知か。 */
  automatic?: boolean;
};
/** いま使える操作。重ねた表示が開いている間は、その中だけ。 */
export function operationsOf({ tree, look }: Point): readonly Operation[] {
  const top = look.overlays.at(-1),
    list: Operation[] = [],
    later: Operation[] = [];
  for (const e of tree.elems) {
    if (e.hidden) continue;
    const up = chain(e);
    if (up.some((x) => x.hidden)) continue;
    if (top ? !up.includes(top) : nestedIn(tree, e)) continue;
    const when = up.flatMap((x) => [
      ...x.when,
      ...(x.visible instanceof Unknown ? [x.visible] : []),
    ]);
    if (e.unit) {
      if (e.unit.kind === "part") continue;
      // 置いた画面が起こす通知。中の操作は、その画面の側で調べる。
      for (const [k, s] of Object.entries(e.unit.subject.inputs ?? {})) {
        const type = typeof s === "string" ? s : s.type,
          args = typeof s === "string" ? [] : (s.args ?? []);
        if (!/^event\??$/.test(type) || e.props[k] === undefined) continue;
        const sets = args.reduce<readonly (readonly V[])[]>(
          (all, a, i) =>
            all.flatMap((x) =>
              a === "boolean"
                ? [
                    [...x, true],
                    [...x, false],
                  ]
                : [
                    [
                      ...x,
                      new Unknown(`${e.unit?.id}.${k}[${i}]`, {
                        label: `${k} の値`,
                      }),
                    ],
                  ],
            ),
          [[]],
        );
        for (const given of sets)
          list.push({ elem: e, event: k, call: e.props[k], args: given, when });
      }
      continue;
    }
    const off = e.props.disabled;
    if (off === true) continue;
    const can =
      off instanceof Unknown
        ? [denied(off) as Unknown]
        : off instanceof Choice
          ? [
              new Unknown(`!${textOf(off)}`, {
                label: `「${textOf(off, true)}」でない`,
                from: sourcesOf(off),
              }),
            ]
          : [];
    for (const [k, v] of Object.entries(e.props)) {
      const automatic = isAutomatic(k);
      if (!(isAction(k) || automatic) || v === undefined) continue;
      (automatic ? later : list).push({
        ...(automatic ? { automatic } : {}),
        elem: e,
        event: k,
        call: v,
        args:
          k === "onDismiss"
            ? e.role === "Dialog"
              ? []
              : ["Escape"]
            : k === "onPress"
              ? [new Unknown("press", { label: "押したときのキー" })]
              : [
                  new Unknown(`${e.path}.${k}`, { label: "入力した値" }),
                  new Unknown(`${e.path}.${k}1`, { label: "入力した値" }),
                ],
        when: [...when, ...can],
      });
    }
  }
  return [...list, ...later];
}
