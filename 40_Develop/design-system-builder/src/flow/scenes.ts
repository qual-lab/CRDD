/**
 * 場面と移動の一覧。
 *
 * @responsibility たどった状態を、利用者が行き先として認識できる表示単位（場面）へまとめ、操作ごとの移動・要求・応答へ直す。まとめた根拠と、確かめられなかった所を残す。部品・製品の名前では分けない。
 * @trace ARCH-000003
 */
import { headOf, type Message } from "../contracts/messages.ts";
import {
  type Asked,
  type Explored,
  orderKey,
  type Point,
  pathTo,
  type Step,
  viewOf,
} from "./explore.ts";
import { type Elem, widthKey } from "./tree.ts";
import { textOf, Unknown, type V } from "./value.ts";

export type Width = "wide" | "narrow";
export type SceneKind =
  /** UI・画面そのもの。 */
  | "view"
  /** 項目で切り替える主表示。 */
  | "main"
  /** 一つずつ見せる領域。 */
  | "stage"
  /** 独立した内容を持つ、重ねた表示。 */
  | "overlay"
  /** 応答を待つ確認。 */
  | "message"
  /** 同じ本文の中の節。 */
  | "section"
  /** 入口だけがあり、置かれる画面をこの定義から確かめられない行き先。 */
  | "entry"
  /** 定義の外への要求。 */
  | "outside";
export type Scene = {
  id: string;
  kind: SceneKind;
  /** 含む側の場面。 */
  up?: string;
  label: string;
  /** 配置の場所。 */
  at: string;
  widths: readonly Width[];
  /** 開いた直後に見える幅。 */
  start: readonly Width[];
  /** 場面とした根拠。 */
  basis: string;
};
export type MoveKind =
  | "go"
  | "switch"
  | "advance"
  | "back"
  | "open"
  | "issue"
  | "answer"
  | "cancel"
  | "close"
  | "section"
  | "ask";
/** 静的に確認・条件付きの候補・外で決まる要求。 */
export type Grade = "confirmed" | "conditional" | "outside";
export type Move = {
  from: string;
  /** 行き先。元の場面へ戻るときは origin。 */
  to: string;
  kind: MoveKind;
  grade: Grade;
  /** 操作する要素。 */
  by: { at: string; event: string; label: string; owner: string };
  /** 経由する入口（メニュー・選択の一覧）。 */
  through?: { at: string; label: string };
  /** 操作できる条件。 */
  need: readonly string[];
  /** 行き先が分かれる条件。どれか一組が成り立つとき。 */
  when: readonly (readonly string[])[];
  /** 選んだ応答。 */
  answer?: string;
  /** 外へ渡す値。 */
  args?: readonly string[];
  /** 移った先で最初に見える、内側の場面。 */
  lands: readonly string[];
  /** 移った後の焦点。 */
  focus: readonly string[];
  widths: readonly Width[];
  /** 親の UI での続き。 */
  relay?: readonly {
    ui: string;
    to: string;
    when: readonly (readonly string[])[];
  }[];
};
/** 置いた画面の通知を受けた後の行き先。 */
export type Relay = {
  view: string;
  event: string;
  to: string;
  when: readonly (readonly string[])[];
};
export type Unresolved = { at: string; reason: string };
export type Flow = {
  id: string;
  kind: "ui" | "screen";
  scenes: readonly Scene[];
  moves: readonly Move[];
  relays: readonly Relay[];
  /** 場面の中の並べ方。同時に見せる領域の組み合わせの数。 */
  arrangements: readonly {
    scene: string;
    at: string;
    count: number;
    widths: readonly Width[];
  }[];
  /** 入口として折りたたんだ表示。 */
  folded: readonly { at: string; label: string; widths: readonly Width[] }[];
  /** 一つの場面として扱った、幅ごとの表示。 */
  merged: readonly { scene: string; at: readonly string[]; reason: string }[];
  unresolved: readonly Unresolved[];
};
/** 文言を、利用者が読む文へ直す。 */
export type Say = (v: V) => string;
/** この画面で見せる Message と、その配置の名前の先頭。 */
export type Shown = {
  message: Message;
  /** 置いた UI・画面。 */
  on: string;
  prefix: string;
};
/** 画面・UI ごとに、置かれる Message を求める。共通の位置へ出すものは、置く UI にも加える。 */
export const shownIn = (
  messages: readonly Message[],
  /** 画面が属する UI。 */
  belongs: (screen: string) => string | undefined,
): readonly Shown[] =>
  messages.flatMap((message) => {
    const on = message.spec.common ? belongs(message.owner) : undefined;
    return [
      { message, on: message.owner, prefix: message.prefix },
      ...(on
        ? [
            {
              message,
              on,
              prefix: `${message.kind.split(".").at(-2)}${message.prefix}`,
            },
          ]
        : []),
    ];
  });

type Spot = {
  id: string;
  kind: "view" | "main" | "stage" | "overlay" | "message";
  elem: Elem | undefined;
  /** 操作がこの場面の中かを決める、置いた部品の場所。 */
  holder?: string;
  order?: number;
  /** どの項目かが、実行時の値で決まる。 */
  loose?: boolean;
  label: string;
  basis: string;
};
/** 同じ意味の条件の組を減らす。片方だけが違う二組は、その条件に関わらない。 */
export function reduced<K>(
  terms: readonly ReadonlyMap<K, boolean>[],
): readonly ReadonlyMap<K, boolean>[] {
  let list = terms.map((t) => new Map(t)),
    again = true;
  const covers = (
    a: ReadonlyMap<K, boolean>,
    b: ReadonlyMap<K, boolean>,
    except?: K,
  ) => {
    if (a.size > b.size) return false;
    for (const [k, is] of a)
      if (b.get(k) !== (k === except ? !is : is)) return false;
    return true;
  };
  while (again) {
    again = false;
    // k を反対にしても、ほかの組が同じ結果を示すなら、k は要らない。
    for (const t of list)
      for (const k of [...t.keys()])
        if (list.some((x) => x !== t && x.has(k) && covers(x, t, k))) {
          t.delete(k);
          again = true;
        }
    const kept: Map<K, boolean>[] = [];
    for (const t of list)
      if (
        !list.some(
          (x) =>
            x !== t &&
            covers(x, t) &&
            (x.size < t.size || list.indexOf(x) < list.indexOf(t)),
        )
      )
        kept.push(t);
    if (kept.length < list.length) again = true;
    list = kept;
  }
  return list;
}
const wordsIn = (e: Elem): readonly V[] => [
  ...e.words,
  ...e.inside.flatMap((x) =>
    x.role === "Tooltip" || x.props.decorative === true ? [] : wordsIn(x),
  ),
];
/** 同じ対象には、一度だけ求める。たどり終えた姿は変わらない。 */
function once<K extends object, T>(make: (of: K) => T): (of: K) => T {
  const known = new Map<K, T>();
  return (of) => {
    const old = known.get(of);
    if (old !== undefined) return old;
    const v = make(of);
    known.set(of, v);
    return v;
  };
}
const unique = <T>(list: Iterable<T>): readonly T[] => [...new Set(list)];

export function flowOf(
  explored: Explored,
  messages: readonly Shown[],
  say: Say,
  name: (id: string) => string,
  /** 外から受ける値のうち、幅を表すもの。 */
  widths?: ReadonlyMap<string, ReadonlyMap<V, Width>>,
): Flow {
  const { root, points, steps } = explored,
    unresolved = new Map<string, Unresolved>(),
    doubt = (at: string, reason: string) =>
      unresolved.set(`${at}\n${reason}`, { at, reason });
  const widthOf = (p: Point): Width | undefined => {
    const own = p.state.get(widthKey);
    if (own !== undefined) return own ? "narrow" : "wide";
    for (const [k, by] of widths ?? []) {
      const w = by.get(p.state.get(k));
      if (w) return w;
    }
    return;
  };
  /** 場所から、置いたものを引く。 */
  const placedIn = once(
    (p: Point) => new Map(p.tree.elems.toReversed().map((e) => [e.path, e])),
  );
  const labelOf = once((e: Elem): string => {
      if (e.props.label !== undefined) return say(e.props.label);
      // 長い行は、始めの文字で見分ける。
      const text = unique(wordsIn(e).map(say))
        .filter((x) => x.trim())
        .reduce((all, x) => (all.length > 24 ? all : `${all} ${x}`), "")
        .trim();
      return text || e.id;
    }),
    /** 並んだ領域の名前。領域を作った並びに名前があれば、それを使う。 */
    regionOf = (e: Elem, i: number, count: number): string => {
      for (const k of e.rows) {
        const v = e.inst.props[k];
        if (Array.isArray(v) && v.length === count) {
          const x = v[i] as Record<string, V> | undefined,
            n = x && typeof x === "object" ? (x.name ?? x.label) : undefined;
          if (n !== undefined && !(n instanceof Unknown)) return say(n);
        }
      }
      return labelOf(e);
    },
    /** 値による違いだけを区別する、外からの条件。 */
    variant = (p: Point) =>
      [...explored.live]
        .map((k) => `${k}=${textOf(p.state.get(k))}`)
        .concat(`${textOf(p.state.get(widthKey))}`)
        .join();
  // 一つずつ見せる領域。どの状態でも一つだけが見え、操作で替わる。
  const sets = new Map<
    string,
    { path: string; shown: Set<string>; single: boolean; points: Point[] }
  >();
  for (const p of points)
    for (const g of p.look.groups) {
      const key = `${variant(p)}\n${g.path}`,
        s = sets.get(key) ?? {
          path: g.path,
          shown: new Set(),
          single: true,
          points: [],
        };
      sets.set(key, s);
      s.shown.add(g.shown.map((x) => x.path).join());
      if (g.shown.length !== 1) s.single = false;
      s.points.push(p);
      if (g.all.some((x) => x.path.endsWith("#*")))
        doubt(g.path, "並びの数が実行時に決まるため、領域ごとの場面に分けない");
    }
  const exclusive = (p: Point, path: string) => {
    const s = sets.get(`${variant(p)}\n${path}`);
    return !!s?.single && s.shown.size > 1;
  };
  const tabs = new Map<string, string>();
  for (const p of points)
    for (const e of p.tree.elems)
      if (e.role === "Tab" && e.props.panel !== undefined)
        tabs.set(
          `${textOf(e.props.panel)}=${textOf(e.props.item)}`,
          labelOf(e),
        );
  /** 要素を中に持つ、重ねた表示。 */
  const covering = (p: Point, e: Elem): Elem | undefined =>
    p.look.overlays.find((o) => pathTo(e).includes(o));
  /** 重ねた表示を除いた、いま見えている場面。外側から並べる。 */
  const base = once((p: Point): readonly Spot[] => {
    const inner: Spot[] = [];
    for (const e of p.look.views)
      if (e.unit && !covering(p, e))
        inner.push({
          id: e.unit.id,
          kind: "view",
          elem: e,
          label: name(e.unit.id),
          basis: `${root.id} が ${e.id} に置く`,
        });
    for (const e of p.look.panels) {
      const id = `${textOf(e.props.panel)}=${textOf(e.props.item)}`;
      inner.push({
        id: `${root.id}/${id}`,
        kind: "main",
        elem: e,
        label: tabs.get(id) ?? say(e.props.item),
        loose: e.props.item instanceof Unknown,
        basis: "同じ名前で結ばれた、選ぶ項目と本文の対応",
      });
    }
    for (const g of p.look.groups) {
      const [e] = g.shown;
      if (!e || !exclusive(p, g.path)) continue;
      inner.push({
        id: e.path,
        kind: "stage",
        elem: e,
        holder: e.inst.path,
        order: g.all.indexOf(e),
        label: regionOf(e, g.all.indexOf(e), g.all.length),
        basis: "並んだ領域のうち、どの状態でも一つだけが見え、操作で替わる",
      });
    }
    const order = new Map(p.tree.elems.map((e, i) => [e, i])),
      at = (s: Spot) => (s.elem && order.get(s.elem)) ?? -1;
    return [
      {
        id: root.id,
        kind: "view",
        elem: undefined,
        label: name(root.id),
        basis: "定義",
      },
      ...inner.sort((a, b) => at(a) - at(b)),
    ];
  });
  const messageAt = (e: Elem): Shown | undefined => {
    for (const x of [...pathTo(e)].reverse())
      for (const m of messages)
        if (
          x.id === headOf(m.message, m.prefix).id &&
          viewOf(x.inst).unit.id === m.on
        )
          return m;
    return;
  };
  /** 中の文字が、すべて操作の名前か。読むための内容を持たない。 */
  const entrance = (e: Elem): boolean => {
    const reads = (x: Elem): boolean =>
      x.props.onPress !== undefined || x.role === "Tooltip"
        ? false
        : x.words.some((w) => w !== undefined && w !== "") ||
          x.inside.some(reads);
    return !reads(e);
  };
  /** 重ねた表示を開く側の部品。 */
  const holder = (e: Elem): string => {
    const at = e.inst.at;
    return e.inst.unit.kind === "part" && at ? at.inst.path : e.path;
  };
  type Over = {
    elem: Elem;
    folded: boolean;
    message: Shown | undefined;
    widths: Set<Width>;
    asks: Set<string>;
  };
  const overs = new Map<string, Over>();
  for (const p of points)
    for (const e of p.look.overlays) {
      const o = overs.get(e.path) ?? {
          elem: e,
          folded: !messageAt(e) && entrance(e),
          message: messageAt(e),
          widths: new Set<Width>(),
          asks: new Set<string>(),
        },
        w = widthOf(p);
      if (w) o.widths.add(w);
      overs.set(e.path, o);
    }
  for (const s of steps) {
    const top = s.from.look.overlays.at(-1),
      o = top && overs.get(top.path);
    if (!o) continue;
    for (const x of s.effects)
      if (x.kind === "ask") o.asks.add(`${x.owner}.${x.name}`);
  }
  // 幅ごとに置き分けた、同じ対象の表示。
  const same = new Map<string, string>(),
    merged: Flow["merged"][number][] = [],
    open = [...overs].filter(([, o]) => !o.folded && !o.message);
  for (const at of unique(open.map(([, o]) => holder(o.elem)))) {
    const list = open.filter(([, o]) => holder(o.elem) === at);
    if (list.length < 2) continue;
    const apart =
        list.reduce((n, [, o]) => n + o.widths.size, 0) ===
        new Set(list.flatMap(([, o]) => [...o.widths])).size,
      answers = unique(list.map(([, o]) => [...o.asks].sort().join())),
      paths = list.map(([k]) => k);
    if (apart && answers.length === 1 && answers[0]) {
      for (const k of paths) same.set(k, at);
      merged.push({
        scene: at,
        at: paths,
        reason: `同じ配置が幅ごとに片方だけを開き、同じ要求（${answers[0]}）を返す`,
      });
    } else
      doubt(
        at,
        `同じ配置が持つ ${paths.length} つの重ねた表示を、同じ場面とする根拠が足りない（${
          apart ? "返す要求が違う" : "見せる幅が重なる"
        }）`,
      );
  }
  const overSpot = (e: Elem): Spot => {
    const m = messageAt(e),
      id = m ? m.message.kind : (same.get(e.path) ?? e.path);
    return {
      id,
      kind: m ? "message" : "overlay",
      elem: e,
      label: labelOf(e),
      basis: m
        ? "名前を付けた Message の構成"
        : "操作の名前のほかに、読む内容を持つ重ねた表示",
    };
  };
  const stack = (p: Point) =>
    p.look.overlays.filter((e) => !overs.get(e.path)?.folded);
  /** その状態の場面。いちばん手前の重ねた表示か、下の場面。 */
  const front = once((p: Point): readonly Spot[] => {
    const top = stack(p).at(-1);
    return top ? [...base(p), overSpot(top)] : base(p);
  });
  /** 操作する要素を含む、いちばん内側の場面。 */
  const inside = (p: Point, e: Elem): Spot => {
    const up = pathTo(e),
      list = front(p);
    for (const s of [...list].reverse()) {
      if (!s.elem) return s;
      if (up.includes(s.elem)) return s;
      if (s.holder && up.some((x) => x.inst.path === s.holder)) return s;
    }
    return list[0] as Spot;
  };
  /** 並べる部品そのものが持つ操作か。置いた側の操作と分ける。 */
  const suppliedBy = (e: Elem, at: string | undefined): boolean => {
    for (
      let x: Elem["inst"] | undefined = e.inst;
      x && x.unit.kind === "part";
      x = x.at?.inst
    )
      if (x.path === at) return true;
    return false;
  };
  const scenes = new Map<
    string,
    { scene: Scene; widths: Set<Width>; start: Set<Width> }
  >();
  for (const p of points) {
    const w = widthOf(p);
    let up: string | undefined;
    const add = (s: Spot, over?: string, first = false) => {
      const x = scenes.get(s.id) ?? {
        scene: {
          id: s.id,
          kind: s.kind,
          ...(over ? { up: over } : {}),
          label: s.label,
          at: s.elem?.path ?? root.id,
          widths: [],
          start: [],
          basis: s.basis,
        },
        widths: new Set<Width>(),
        start: new Set<Width>(),
      };
      scenes.set(s.id, x);
      if (w) x.widths.add(w);
      if (w && first) x.start.add(w);
    };
    for (const s of base(p)) {
      add(s, up, p.start);
      up = s.id;
    }
    for (const e of stack(p)) {
      const s = overSpot(e),
        chain = pathTo(e),
        over = [...base(p)]
          .reverse()
          .find((x) => !x.elem || chain.includes(x.elem));
      add(s, over?.id);
    }
  }
  const lone = (
    id: string,
    kind: "entry" | "outside" | "section",
    label: string,
    basis: string,
    up?: string,
  ) => {
    const x = scenes.get(id) ?? {
      scene: {
        id,
        kind,
        ...(up ? { up } : {}),
        label,
        at: id,
        widths: [],
        start: [],
        basis,
      },
      widths: new Set<Width>(),
      start: new Set<Width>(),
    };
    scenes.set(id, x);
    return x;
  };
  /** 外から受ける値の名前。現在地の印と比べる。 */
  const given = unique([
    ...explored.outer.keys(),
    ...points.flatMap((p) =>
      [...p.state.keys()].filter(
        (k) => k !== widthKey && k !== orderKey && !p.tree.held.get(k)?.state,
      ),
    ),
  ]);
  /** 現在地の印を持つ操作の、姿ごとの印。 */
  const marks = new Map<string, readonly { is: boolean; at: Point }[]>(),
    marksOf = (path: string) => {
      const list =
        marks.get(path) ??
        points.flatMap((at) => {
          const x = placedIn(at).get(path);
          return x && "current" in x.props
            ? [{ is: !!x.props.current, at }]
            : [];
        });
      marks.set(path, list);
      return list;
    };
  // 現在地の印が、外から受ける値とそろう操作。要求の値から、行き先の表示を確かめられる。
  const placeOf = (e: Elem, to: V, now: Point): Point[] | undefined => {
    if (to === undefined || to instanceof Unknown || typeof to === "object")
      return;
    const seen = marksOf(e.path);
    if (!seen.some((x) => x.is)) return;
    const k = given.find((k) =>
      seen.every((x) => x.is === (x.at.state.get(k) === to)),
    );
    return k === undefined
      ? undefined
      : points.filter(
          (p) =>
            p.start &&
            p.state.get(k) === to &&
            // 行き先のほかに外から受ける値は、変わらないものとして探す。
            given.every(
              (x) =>
                x === k || textOf(p.state.get(x)) === textOf(now.state.get(x)),
            ),
        );
  };

  type Raw = {
    to: string;
    kind: MoveKind;
    lands: string | undefined;
    focus: readonly string[];
    args?: readonly string[];
    answer?: string;
    /** 移るかどうかを外が決めるとき、その条件。 */
    accepted?: string;
    loose?: boolean;
    term: ReadonlyMap<string, boolean>;
    point: Point;
  };
  type Group = {
    from: Spot;
    elem: Elem;
    event: string;
    width: Width | undefined;
    through?: { at: string; label: string };
    points: Set<Point>;
    raw: Raw[];
    /** 何も移らず、何も頼まない枝。 */
    idle: { point: Point; term: ReadonlyMap<string, boolean> }[];
  };
  const groups = new Map<string, Group>(),
    labels = new Map<string, string>(),
    noted = new Set<string>();
  for (const s of steps) {
    const { group, term, held } = moveOf(s);
    if (group.raw.length === held) group.idle.push({ point: s.from, term });
  }
  function moveOf(s: Step) {
    const { from: p, to: q, elem, event } = s;
    const nested = !!elem.unit && elem.unit.kind !== "part",
      top = p.look.overlays.at(-1),
      folded = top && overs.get(top.path)?.folded ? top : undefined,
      from = inside(p, folded ?? elem),
      width = widthOf(p),
      key = [from.id, elem.path, event, width].join("\n"),
      g: Group = groups.get(key) ?? {
        from,
        elem,
        event,
        width,
        ...(folded
          ? { through: { at: folded.path, label: labelOf(folded) } }
          : {}),
        points: new Set(),
        raw: [],
        idle: [],
      };
    groups.set(key, g);
    g.points.add(p);
    const term = new Map(
        s.when.map((w: Asked) => {
          labels.set(w.key, w.label);
          if (w.noted) noted.add(w.key);
          return [w.key, w.is];
        }),
      ),
      done = { group: g, term, held: g.raw.length },
      add = (x: Omit<Raw, "term" | "point">) =>
        g.raw.push({ ...x, term, point: p });
    if (nested) {
      labels.set(elem.path, elem.id);
    }
    const focus = unique(
      s.effects.filter((x) => x.kind === "focus").map((x) => x.name),
    );
    const more = {
      lands: undefined as string | undefined,
      focus,
    };
    let placed = false;
    for (const x of s.effects)
      if (x.kind === "ask") {
        const to = x.args.length === 1 ? x.args[0] : undefined,
          args = x.args.map((a) => say(a)),
          found = placeOf(elem, to, p);
        if (found?.length) {
          for (const t of found) {
            if (widthOf(t) !== width) continue;
            const chain = base(t),
              dest = chain[1];
            // いま見えている画面は、その値で現れる行き先とは言えない。
            if (dest && !base(p).some((x) => x.id === dest.id)) {
              add({
                ...more,
                to: dest.id,
                kind: "go",
                lands: chain.at(-1)?.id,
                args: [`${x.name}(${textOf(to)})`],
                accepted: `要求 ${x.name}(${textOf(to)}) が受け入れられる`,
              });
              break;
            }
            const id = `${root.id}→${textOf(to)}`,
              e = lone(
                id,
                "entry",
                labelOf(elem),
                `要求 ${x.name} の値と現在地の印がそろう。置く画面は、この定義にない`,
              );
            if (width) e.widths.add(width);
            doubt(id, "入口だけがある。行き先に置く画面が、この定義にまだない");
            add({
              ...more,
              to: id,
              kind: "ask",
              args: [`${x.name}(${textOf(to)})`],
            });
            break;
          }
          continue;
        }
        if (
          to !== undefined &&
          !(to instanceof Unknown) &&
          typeof to !== "object" &&
          !nested &&
          elem.props.onPress !== undefined &&
          typeof to === "string"
        ) {
          const id = `${root.id}→${textOf(to)}`,
            e = lone(id, "entry", labelOf(elem), `要求 ${x.name} の値`);
          if (width) e.widths.add(width);
          doubt(
            id,
            `入口だけがある。要求 ${x.name}(${textOf(to)}) の後にどの表示になるかは、組み込む側が決める`,
          );
          add({
            ...more,
            to: id,
            kind: "ask",
            args: [`${x.name}(${textOf(to)})`],
          });
          continue;
        }
        const id = `${root.id}⇢${x.name}`;
        const e = lone(id, "outside", x.name, "外へ渡す通知（Events）");
        if (width) e.widths.add(width);
        add({ ...more, to: id, kind: "ask", args });
      } else if (x.kind === "place") {
        // 公開した入口から、名前で節を選んだときだけ、節への移動とする。
        const by = [...s.effects]
          .slice(0, s.effects.indexOf(x))
          .reverse()
          .find(
            (y) =>
              y.kind === "via" &&
              y.at !== undefined &&
              x.name.startsWith(`${y.at}/`) &&
              y.args.length === 1 &&
              (typeof y.args[0] === "string" || y.args[0] instanceof Unknown),
          );
        if (!by) continue;
        const [to] = by.args,
          id = `${by.at}#${textOf(to)}`,
          // 節は、送った後に見える場面の中にある。画面を替えて送る操作も、節への一つの移動とする。
          holds = [...base(q)]
            .reverse()
            .find((y) => !y.elem || x.name.startsWith(`${y.elem.path}/`));
        lone(
          id,
          "section",
          say(to),
          `${by.owner} の ${by.name} が、本文の中の節へ送る`,
          holds?.id ?? from.id,
        );
        add({ ...more, to: id, kind: "section" });
        placed = true;
      }
    if (nested || placed) return done;
    const before = front(p),
      after = front(q),
      a = before.at(-1) as Spot,
      b = after.at(-1) as Spot;
    const over = (x: Spot) => x.kind === "overlay" || x.kind === "message";
    // 重ねた表示を閉じて、その下に開いていた表示へ戻る。
    const under =
      over(a) &&
      over(b) &&
      b.id !== a.id &&
      stack(p).some((e) => overSpot(e).id === b.id);
    if (over(b) && b.id !== a.id && !under) {
      add({
        ...more,
        to: b.id,
        kind: b.kind === "message" ? "issue" : "open",
      });
      return done;
    }
    if (over(a) && (!over(b) || under)) {
      const m = a.elem && messageAt(a.elem)?.message;
      let answer: string | undefined;
      if (m)
        for (const x of s.effects)
          for (const v of x.args)
            if (v && typeof v === "object")
              for (const y of Object.values(v))
                if (typeof y === "string" && Object.hasOwn(m.spec.events, y))
                  answer = y;
      const back = base(p)
        .map((x) => x.id)
        .join();
      const stay =
        back ===
        base(q)
          .map((x) => x.id)
          .join();
      // 要求を出して閉じるだけのときは、要求の側で示す。
      if (stay && !m && s.effects.some((x) => x.kind === "ask")) return done;
      const kind =
        event === "onDismiss" ? "cancel" : m ? "answer" : ("close" as const);
      add({
        ...more,
        to: stay ? "origin" : ((firstNew(base(p), base(q)) ?? b).id as string),
        kind,
        lands: stay ? undefined : b.id,
        ...(answer ? { answer } : {}),
      });
      return done;
    }
    const to = firstNew(before, after);
    if (!to) return done;
    // いまの表示が実行時の値で決まり、条件からその値が行き先と同じと分かるときは、移らない。
    if (
      before.some(
        (x) =>
          x.loose &&
          s.when.some(
            (w) =>
              w.is &&
              w.same?.of === textOf(x.elem?.props.item) &&
              textOf(w.same.to) === textOf(to.elem?.props.item),
          ),
      )
    )
      return done;
    if (to.loose)
      doubt(
        elem.path,
        `操作 ${event} の行き先が、実行時の値（${to.label}）で決まる`,
      );
    const old = before.find(
        (x) => x.holder !== undefined && x.holder === to.holder,
      ),
      role = pathTo(elem).some(
        (x) => x.role === "Tab" && x.props.panel !== undefined,
      );
    add({
      ...more,
      to: to.id,
      kind: old
        ? (to.order ?? 0) > (old.order ?? 0)
          ? "advance"
          : suppliedBy(elem, old.holder)
            ? "back"
            : "go"
        : to.kind === "main" && role
          ? "switch"
          : "go",
      lands: b.id === to.id ? undefined : b.id,
      ...(to.loose ? { loose: true } : {}),
    });
    return done;
  }
  function firstNew(
    before: readonly Spot[],
    after: readonly Spot[],
  ): Spot | undefined {
    return after.find((x) => !before.some((y) => y.id === x.id));
  }
  // 状態による違い。行き先が分かれる状態の名前を、条件に加える。
  const apart = (
    g: Group,
    on: ReadonlySet<Point>,
    to: string,
  ): readonly string[] => {
    // 既に行き先にいる状態は、違いに数えない。
    const off = [...g.points].filter(
      (p) => !on.has(p) && !front(p).some((x) => x.id === to),
    );
    if (!off.length) return [];
    const yes = [...on],
      keys = unique([...g.points].flatMap((p) => [...p.tree.held.keys()])),
      value = (p: Point, k: string) => {
        const h = p.tree.held.get(k),
          inst = p.tree.insts.get(k.slice(0, k.lastIndexOf(".")));
        return h && inst ? p.tree.read(inst, h.name) : undefined;
      };
    for (const k of keys) {
      const a = unique(yes.map((p) => textOf(value(p, k)))),
        b = new Set(off.map((p) => textOf(value(p, k))));
      if (a.every((x) => !b.has(x)))
        return [
          `${k.slice(k.lastIndexOf(".") + 1)} が ${unique(
            yes.map((p) => say(value(p, k))),
          ).join("・")}`,
        ];
    }
    return ["いまの表示による"];
  };
  const said = ([k, is]: readonly [string, boolean]): string => {
    if (noted.has(k)) return is ? "既に済ませている" : "まだ済ませていない";
    const l = labels.get(k) ?? k;
    return is ? l : `「${l}」でない`;
  };
  const made = new Map<string, Move>(),
    relays = new Map<string, Relay>();
  for (const g of groups.values()) {
    const by = unique(g.raw.map((r) => `${r.to}\n${r.kind}\n${r.answer}`));
    /** どの行き先にも共通の条件。操作できる条件とみなす。 */
    const all = [
      ...g.raw,
      // 条件によって何も起きない枝も数える。移れない表示での枝は、下の apart が示す。
      ...g.idle.filter((x) => g.raw.some((r) => r.point === x.point)),
    ].map((r) => r.term);
    const need = [...(all[0] ?? [])].filter(([k, is]) =>
      all.every((t) => t.get(k) === is),
    );
    // 済んだ操作を二度使わないための条件は、行き先を分けない。移るどの枝でも「まだ済ませていない」なら、操作できる条件とする。
    const open = [...noted].filter((k) => g.raw.every((r) => !r.term.get(k))),
      whole = open.filter((k) => g.raw.every((r) => r.term.has(k)));
    // 同じ操作でも、確認の引数が違うと条件は別になる。枝ごとにどれか一つがあれば、合わせて一つとみなす。
    const guards = whole.length
      ? whole
      : g.raw.every((r) => open.some((k) => r.term.has(k)))
        ? open
        : [];
    for (const k of guards)
      if (!need.some((n) => n[0] === k)) need.push([k, false]);
    for (const key of by) {
      const list = g.raw.filter(
          (r) => `${r.to}\n${r.kind}\n${r.answer}` === key,
        ),
        [one] = list;
      if (!one) continue;
      const on = new Set(list.map((r) => r.point)),
        terms = reduced(
          list.map(
            (r) =>
              new Map(
                [...r.term].filter(([k]) => !need.some((n) => n[0] === k)),
              ),
          ),
        ).map((t) => [...t].map(said));
      const state = apart(g, on, one.to),
        own = terms.some((t) => !t.length) ? [] : terms,
        { accepted } = one,
        when = accepted
          ? own.length
            ? own.map((t) => [...t, accepted])
            : [[accepted]]
          : own;
      if (g.elem.unit) {
        const x = { view: g.elem.unit.id, event: g.event, to: one.to, when };
        relays.set(JSON.stringify(x), x);
        continue;
      }
      const move: Move = {
        from: g.from.id,
        to: one.to,
        kind: one.kind,
        grade:
          accepted ||
          scenes.get(one.to)?.scene.kind.match(/^(?:entry|outside)$/)
            ? "outside"
            : when.length || state.length || one.loose
              ? "conditional"
              : "confirmed",
        by: {
          at: g.elem.path,
          event: g.event,
          label: labelOf(g.elem),
          owner: viewOf(g.elem.inst).unit.id,
        },
        ...(g.through ? { through: g.through } : {}),
        need: [...unique(need.map(said)), ...state],
        when,
        ...(one.answer ? { answer: one.answer } : {}),
        ...(one.args
          ? { args: unique(list.flatMap((r) => r.args ?? [])) }
          : {}),
        lands: unique(list.flatMap((r) => (r.lands ? [r.lands] : []))),
        focus: unique(list.flatMap((r) => r.focus)),
        widths: g.width ? [g.width] : [],
      };
      const { widths: _, ...rest } = move,
        id = JSON.stringify({ ...rest, focus: [] }),
        old = made.get(id);
      made.set(
        id,
        old
          ? {
              ...old,
              widths: unique([...old.widths, ...move.widths]),
              focus: unique([...old.focus, ...move.focus]),
            }
          : move,
      );
    }
  }
  for (const s of explored.stuck)
    doubt(s.elem.path, `操作 ${s.event} を追いきれない：${s.reason}`);
  for (const x of explored.drifts) {
    const to = firstNew(front(x.from), front(x.to));
    if (to)
      doubt(
        x.elem.path,
        `利用者の操作でない通知 ${x.event} で「${to.label}」へ替わる。操作による移動としては示さない`,
      );
  }
  if (explored.short)
    doubt(
      root.id,
      `画面全体を追いきれない：${explored.short}。ここに示すのは、それまでに分かった場面と移動だけ`,
    );
  const order: Record<Width, number> = { wide: 0, narrow: 1 },
    sorted = (x: Iterable<Width>) => [...x].sort((a, b) => order[a] - order[b]);
  const spread = new Map<string, Flow["arrangements"][number]>();
  for (const s of sets.values()) {
    if (s.single || s.shown.size < 2) continue;
    const [p] = s.points,
      w = p && widthOf(p),
      elem = p && placedIn(p).get(s.path);
    if (!p || !elem) continue;
    const scene = inside(p, elem).id,
      id = `${s.path}\n${s.shown.size}`,
      old = spread.get(id);
    spread.set(id, {
      scene,
      at: s.path,
      count: s.shown.size,
      widths: sorted(new Set([...(old?.widths ?? []), ...(w ? [w] : [])])),
    });
  }
  return {
    id: root.id,
    kind: root.kind === "ui" ? "ui" : "screen",
    scenes: [...scenes.values()].map(({ scene, widths: w, start }) => ({
      ...scene,
      widths: sorted(w),
      start: sorted(start),
    })),
    moves: [...made.values()].map((m) => ({ ...m, widths: sorted(m.widths) })),
    relays: [...relays.values()],
    arrangements: [...spread.values()],
    folded: [...overs].flatMap(([at, o]) =>
      o.folded
        ? [{ at, label: labelOf(o.elem), widths: sorted(o.widths) }]
        : [],
    ),
    merged,
    unresolved: [...unresolved.values()],
  };
}
/** 置く UI が渡す値から、画面が受ける値のうち幅を表すものを求める。 */
export function widthsFrom(
  ui: Explored,
  id: string,
): ReadonlyMap<string, ReadonlyMap<V, Width>> {
  const found = new Map<string, Map<V, Width>>();
  const seen = new Map<string, Map<Width, Set<V>>>();
  for (const p of ui.points)
    for (const e of p.look.views) {
      if (e.unit?.id !== id) continue;
      const w: Width = p.state.get(widthKey) ? "narrow" : "wide";
      for (const [k, v] of Object.entries(e.props)) {
        if (v instanceof Unknown || (v && typeof v === "object")) continue;
        const by = seen.get(k) ?? new Map<Width, Set<V>>();
        seen.set(k, by);
        by.set(w, (by.get(w) ?? new Set()).add(v));
      }
    }
  for (const [k, by] of seen) {
    const [a, b] = [by.get("wide"), by.get("narrow")];
    if (a?.size !== 1 || b?.size !== 1) continue;
    const [x] = a,
      [y] = b;
    if (x !== y)
      found.set(
        `${id}.${k}`,
        new Map([
          [x, "wide"],
          [y, "narrow"],
        ]),
      );
  }
  return found;
}
/** 画面の要求を、置く UI での続きへつなぐ。 */
export function relayed(flow: Flow, ui: Flow): Flow {
  return {
    ...flow,
    moves: flow.moves.map((m) => {
      const ask = m.to.startsWith(`${flow.id}⇢`)
          ? m.to.slice(flow.id.length + 1)
          : undefined,
        relay = ui.relays.filter((r) => r.view === flow.id && r.event === ask);
      return relay.length
        ? {
            ...m,
            relay: relay.map(({ to, when }) => ({ ui: ui.id, to, when })),
          }
        : m;
    }),
  };
}
