/**
 * 場面と移動。
 *
 * @responsibility 組み立てた配置を場面に分け、操作が書く状態を、各場面の見える条件へ差し込んで行き先を求める。状態の組み合わせをたどらず、製品・部品・番号の名前では分けない。
 * @trace ARCH-000003
 */

import { headOf, type Message } from "../contracts/messages.ts";
import { must } from "../contracts/must.ts";
import type { Plan, Resolved, Slot } from "../contracts/placement.ts";
import { type Cause, specOf } from "../contracts/shape.ts";
import {
  type Flow,
  type Grade,
  type Means,
  type Move,
  type MoveKind,
  type Outcome,
  type Rule,
  type Scene,
  type SceneKind,
  type Width,
  overlaid,
} from "./model.ts";
import { type Effect, type Operator, operator } from "./operate.ts";
import {
  chainOf,
  conditionsOf,
  type Instance,
  type Placed,
  type Tree,
  treeOf,
  type Unit,
  type Units,
} from "./place.ts";
import {
  prior,
  isRaised,
  referredAs,
  raisedAt,
  and,
  choose,
  cutOff,
  factsOf,
  fieldOf,
  Known,
  keysOf,
  lit,
  make,
  marked,
  member,
  not,
  or,
  possible,
  put,
  remade,
  readsOf,
  rootsOf,
  reduce,
  same,
  type Term,
  tagOf,
  tidy,
  truthOf,
  whole,
  someIn,
} from "./term.ts";

/** 値と文言を、利用者が読む文へ直す。 */
export type Say = {
  /** 操作や場面の名前。 */
  label: (t: Term) => string;
  /** 条件と、渡す値。 */
  text: (t: Term) => string;
};
/** 構成に書いた、操作を持つ配置の名前。差し込む中身と、値の中に置いた中身も含む。 */
function actingIn(plan: Plan): readonly string[] {
  const acts = (v: unknown): boolean =>
      Array.isArray(v)
        ? v.some(acts)
        : !!v &&
          typeof v === "object" &&
          (("$" in v && /^(?:event|call|sequence)$/.test(String(v.$))) ||
            // 値の中に置いた中身は、その中身の側で調べる。
            (!("$" in v && v.$ === "nodes") && Object.values(v).some(acts))),
    under = (r: Resolved): readonly string[] => [
      ...(r.id && acts((r.node as { props?: unknown }).props) ? [r.id] : []),
      ...[...r.slots.values()].flatMap((s) => slotted(s)),
    ],
    slotted = (s: Slot): readonly string[] => [
      ...s.nodes.flatMap(under),
      ...(s.items ?? []).flatMap(slotted),
    ];
  return [
    ...new Set([
      ...under(plan.root),
      ...[...plan.inner.values()].flatMap(under),
      ...[...plan.fills.values()].flatMap(slotted),
    ]),
  ];
}
/** 画面・UI で見せる Message と、その配置の名前の先頭。 */
type Shown = { message: Message; on: string; prefix: string };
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

type Values = ReadonlyMap<string, Term>;
/** 一つの幅での姿。 */
type Look = { width: Width; tree: Tree; operator: Operator };
/** 場面の、見えるようになる所の一つ。 */
type Spot = {
  look: Look;
  elem: Placed | undefined;
  /** 主表示は、選ぶ項目との一致。 */
  item?: Term;
  /** 見える条件の全部。 */
  shown: Term;
};
type Place = {
  scene: Omit<Scene, "widths">;
  widths: Set<Width>;
  spots: Spot[];
  /** 段の並びと、並びの中の順。段だけが持つ。 */
  row?: string;
  order?: number;
  /** 項目の数か値が、実行時に決まる。 */
  loose: boolean;
};
/** 一つずつ見せる領域と、見え方を決める領域。row は、互いに同時には見えない並び。 */
type Stage = { x: Placed; by: Placed; row: string };
type Operation = {
  look: Look;
  elem: Placed;
  event: string;
  effects: readonly Effect[];
  answer: string | undefined;
  /** 使える条件。 */
  known: readonly Term[];
  /** 起きるきっかけ。省いたものは、利用者が直に行う操作。 */
  cause: Cause | undefined;
  /** 起きた値で分けた場合の、その値。 */
  value: string | undefined;
};
/** 操作のいる場面。囲む場面を外側から並べる。 */
type Context = { places: readonly Place[]; known: readonly Term[] };
type Found = Omit<Outcome, "widths" | "via"> & {
  via: readonly string[];
  /** 置く側へ渡す通知と、その値。 */
  request?: { name: string; args: readonly Term[] };
  /** 分かれる条件。 */
  rest: readonly Term[];
  /** 起きた値によらない条件と、起きることの全部。操作の仕方だけが違うかを比べる。 */
  same: () => Kept;
};
/** 比べる中身。as は条件と区分、did は起きること。 */
type Kept = { as: string; did: readonly string[] };

/** 一つの場面にいるときの、操作の続き。 */
type Result = {
  scene: Place;
  /** 選んでいる項目。 */
  main: Place | undefined;
  /** 操作できる条件。bare は、項目を選んでいる条件を除いたもの。 */
  need: readonly string[];
  bare: readonly string[];
  /** 出した操作で続きが違うときは、操作ごとに分ける。 */
  list: readonly { by?: string; list: readonly Found[] }[];
};
/** 焦点を移す、領域の処理。 */
const focusing = /^(?:focus|enter)$/;
/** 書込みと通知のほかに起きることの中身。 */
const detailOf = (x: Effect, idOf: (t: Term) => number): string =>
  x.kind === "focus"
    ? `focus ${x.at.path}`
    : x.kind === "issue"
      ? `issue ${x.at.path} ${x.message}`
      : x.kind === "section"
        ? `section ${x.of} ${idOf(x.key)}`
        : x.kind === "enter"
          ? `enter ${x.view} ${x.method} ${x.args.map(idOf).join()}`
          : x.kind === "link"
            ? `link ${idOf(x.to)}`
            : x.kind;
/** 値の木を除いた、比べるための形。 */
const plainly = (list: readonly Found[]) =>
  list.map(({ request: _, rest: _rest, same: _same, ...x }) => x);
/** 起きた値（押したキーなど）を読む条件か。 */
const readsRaised = (t: Term): boolean => [...readsOf(t)].some(isRaised);
/** 起きたことが、起きた値を比べている文字。 */
function comparedWith(
  effects: readonly Effect[],
  raised: Term,
): readonly string[] {
  const found = new Set<string>(),
    seen = new Set<Term>(),
    key = `arg ${raised.name}`,
    walk = (t: Term): void => {
      if (seen.has(t) || !readsOf(t).has(key)) return;
      seen.add(t);
      const [a, b] = t.of;
      if (t.op === "binary" && t.name === "===" && a && b)
        for (const [x, y] of [
          [a, b],
          [b, a],
        ] as const)
          if (x === raised && y.op === "lit" && typeof y.value === "string")
            found.add(y.value);
      if (t.op === "index" && a?.op === "object" && b === raised)
        for (const k of keysOf(a)) if (k !== "...") found.add(k);
      for (const x of t.of) walk(x);
    };
  if (raised.op === "arg")
    for (const x of effects) {
      for (const t of x.when) walk(t);
      if (x.kind === "write") walk(x.value);
      else if (x.kind === "notice") x.args.forEach(walk);
      else if (x.kind === "section") walk(x.key);
    }
  return [...found];
}
const unique = <T>(list: Iterable<T>): readonly T[] => [...new Set(list)];
/** 流れの中に置いた浮遊面は、重ねた表示ではない。 */
const floats = (e: Placed): boolean =>
  e.role === "Dialog" || (e.role === "Popup" && e.props.anchor !== undefined);
const isHandler = (t: Term | undefined): t is Term =>
  !!t && !(reduce(t).op === "lit" && !reduce(t).value);
/** 見せ方を条件で切り替える領域か。部品は、根の領域で決まる。 */
const turns = (e: Placed): Placed | undefined =>
  e.switched
    ? e
    : e.made?.unit.kind === "part"
      ? e.inside.map(turns).find((x) => x)
      : undefined;
const viewOf = (inst: Instance): Instance => {
  let at = inst;
  while (at.unit.kind === "part" && at.at) at = at.at.inst;
  return at;
};
const wordsIn = (e: Placed): readonly Term[] => [
  ...e.words,
  ...e.inside.flatMap((x) =>
    x.role === "Tooltip" || x.props.decorative === lit(true) ? [] : wordsIn(x),
  ),
];
const outsideOf = (root: string, name: string): string => `${root}⇢${name}`;
const ruleOf = (root: string, name: string): string => `${root}⇒${name}`;
/** 値の中に、決まらないものを含むか。 */
const holds = (t: Term, op: RegExp): boolean => someIn(t, (x) => op.test(x.op));
const gradeOf = (rest: readonly Term[], loose: boolean): Grade =>
  rest.some((x) => holds(x, /^result$/))
    ? "outside"
    : loose || rest.some((x) => holds(x, /^depends$/))
      ? "candidate"
      : rest.length
        ? "conditional"
        : "certain";
const widest: readonly Width[] = ["wide", "narrow"];
/** 分かり方を、決まっているものから並べる。 */
const grades: readonly Grade[] = [
  "certain",
  "conditional",
  "candidate",
  "outside",
  "unresolved",
];

/** 置く側が、置いた画面の通知を受けた後の続きを求める。 */
type Follow = (
  view: string,
  event: string,
  args: readonly Term[],
  width: Width,
) => readonly Outcome[];
/** 式の中の、その要求の答え。 */
function answersIn(t: Term, request: string): ReadonlySet<Term> {
  const found = new Set<Term>();
  someIn(t, (x) => {
    if (x.op === "result" && x.name === request) found.add(x);
    return false;
  });
  return found;
}
/** 条件が見比べる値。「a が b」なら a、真偽だけを見るなら、その値。 */
const subjectOf = (t: Term): Term =>
  t.op === "binary" && t.name === "===" && t.of[1]?.op === "lit"
    ? must(t.of[0])
    : t;
/** 置いた画面の公開の処理を呼ぶ、一つの呼び方。 */
type Entry = {
  view: string;
  method: string;
  args: readonly Term[];
  width: Width;
};
export type Extracted = {
  id: string;
  /** 置いた画面をすべて読んだ後に受け取る。要求の続きで加わる行き先と、置いた画面の中で開くものも持つ。 */
  flow: (inside: (to: string) => readonly Outcome[] | undefined) => Flow;
  /** 置いた画面の処理へ続く行き先の、呼び方。 */
  entries: ReadonlyMap<string, Entry>;
  /** 公開の処理を呼ばれたときに、中で開くもの。 */
  enter: (x: Entry) => readonly Outcome[];
  follow: Follow;
  /** 置いた画面へ渡す値のうち、幅で変わるもの。 */
  given: (view: string) => ReadonlyMap<Width, Values>;
};

export function flowOf(
  root: Unit,
  units: Units,
  messages: readonly Shown[],
  say: Say,
  nameOf: (id: string) => string,
  /** 先に読んだ、置く側の UI。 */
  shells: readonly Extracted[] = [],
): Extracted {
  const given: ReadonlyMap<Width, Values> =
    shells.map((x) => x.given(root.id)).find((x) => x.size) ?? new Map();
  const unresolved = new Map<string, Flow["unresolved"][number]>(),
    doubt = (at: string, reason: string) =>
      unresolved.set(`${at}\n${reason}`, { at, reason });
  const looks: Look[] = [],
    entries = new Map<string, Entry>();
  let widths: readonly Width[] = [];
  for (const width of widest) {
    const tree = treeOf(root, units, width === "narrow", given.get(width));
    looks.push({ width, tree, operator: operator(tree) });
    if (tree.short)
      doubt(
        root.id,
        `画面全体を組み立てきれない：${tree.short}。ここに示すのは、それまでに分かった場面と移動だけ`,
      );
    // 幅で変わらないものは、一度だけ求める。
    widths = tree.varies ? [width] : widest;
    if (!tree.varies) break;
  }
  // どの幅でも組み立てられなかった操作は、黙って落とさない。
  const stood = new Set(
    looks.flatMap(({ tree }) =>
      tree.all.flatMap((e) => (e.inst === tree.root ? [e.id] : [])),
    ),
  );
  for (const id of actingIn(root.plan))
    if (!stood.has(id))
      doubt(
        `${root.id}/${id}`,
        "操作を持つが、見える場合を組み立てられない。この操作が起こすことは示していない",
      );
  /** 状態の名前 → 取る値のどれかである条件。決まった値だけを書く状態は、ほかの値にならない。 */
  const ranges: ReadonlyMap<string, Term> = new Map(
      Object.keys(root.subject.states ?? {}).flatMap((k) => {
        const all = root.reading.range(k);
        return all?.some((v) => typeof v !== "boolean")
          ? [
              [
                `state ${k}`,
                or(all.map((v) => same(make("state", k), lit(v)))),
              ] as const,
            ]
          : [];
      }),
    ),
    /** 状態の取る値も合わせて、条件が両立し得るか。 */
    can = (list: readonly Term[], given: readonly Term[] = []): boolean =>
      possible(ranged(list), ranged(given)),
    ranged = (list: readonly Term[]): readonly Term[] => [
      ...list,
      ...new Set(
        list.flatMap((t) =>
          [...readsOf(t)].flatMap((x) => ranges.get(x) ?? []),
        ),
      ),
    ];
  const widthsOf = (l: Look): readonly Width[] =>
    looks.length > 1 ? [l.width] : widths;

  // 名前
  const labels = new Map<Placed, string>(),
    labelOf = (e: Placed): string => {
      const known = labels.get(e);
      if (known !== undefined) return known;
      const text =
          e.props.label && isHandler(e.props.label)
            ? say.label(e.props.label)
            : unique(wordsIn(e).map(say.label))
                .filter((x) => x.trim())
                // 長い行は、始めの文字で見分ける。
                .reduce((all, x) => (all.length > 24 ? all : `${all} ${x}`), "")
                .trim(),
        made = text || e.id;
      labels.set(e, made);
      return made;
    },
    /** 並んだ領域の名前。領域を作った並びに名前があれば、それを使う。 */
    regionOf = (e: Placed): string => {
      const n = e.title?.();
      return n ? say.label(n) : labelOf(e);
    };
  const messageAt = (e: Placed): Shown | undefined => {
    for (const x of chainOf(e).toReversed())
      for (const m of messages)
        if (
          x.id === headOf(m.message, m.prefix).id &&
          viewOf(x.inst).unit.id === m.on
        )
          return m;
    return;
  };
  /** 中の文字が、すべて操作の名前か。読むための内容を持たない。 */
  const entrance = (e: Placed): boolean => {
    const reads = (x: Placed): boolean =>
      isHandler(x.props.onPress) || x.role === "Tooltip"
        ? false
        : x.words.some((w) => reduce(w).op !== "lit" || !!reduce(w).value) ||
          x.inside.some(reads);
    return !reads(e);
  };

  // 操作
  const ran = new Map<Placed, Operation[]>(),
    operations: Operation[] = [];
  for (const look of looks)
    for (const e of look.tree.all) {
      if (!e.role) continue;
      const off = e.props.disabled,
        known = [...conditionsOf(e), ...(off ? [not(off)] : [])];
      let usable: boolean | undefined;
      for (const [event, handler] of Object.entries(e.props)) {
        if (!/^on[A-Z]/.test(event) || !isHandler(handler)) continue;
        usable ??= !new Known(known).dead;
        if (!usable) break;
        const taken = e.takes?.[event],
          spec = taken ? specOf(taken) : undefined,
          given = (spec?.args ?? []).map((_, i) => raisedAt(i)),
          run = (
            args: readonly Term[],
            value: string | undefined,
            more: readonly Term[] = [],
          ): readonly Effect[] => {
            let answer: string | undefined;
            const all = [...known, ...more],
              effects = look.operator.run(handler, args, all, (x) => {
                answer = x;
              });
            if (effects.length) {
              const o: Operation = {
                look,
                elem: e,
                event,
                effects,
                answer,
                known: all,
                cause: spec?.cause,
                value,
              };
              made.push(o);
            }
            return effects;
          };
        let made: Operation[] = [];
        const values = comparedWith(
          run(given, undefined),
          must(given[0] ?? lit(0)),
        );
        if (values.length) {
          // 押したキーのように、比べる値が書いてあるものは、値ごとに確かめる。
          made = [];
          for (const v of values) run([lit(v), ...given.slice(1)], v);
          run(
            given,
            undefined,
            values.map((v) => not(same(must(given[0]), lit(v)))),
          );
        }
        operations.push(...made);
        ran.set(e, [...(ran.get(e) ?? []), ...made]);
      }
      // リンクは、押したことの受け手が移る操作を受け持たなければ、移る先を開く。
      const to = e.role === "Link" ? e.props.to : undefined,
        gone = to && not(same(to, lit(undefined)));
      if (to && gone && truthOf(gone) !== false && !new Known(known).dead)
        operations.push({
          look,
          elem: e,
          event: "to",
          effects: [
            {
              kind: "link",
              to,
              when: [
                gone,
                ...((ran.get(e) ?? []).some((o) => o.event === "onPress")
                  ? [not(make("result", "onPress", []))]
                  : []),
              ].filter((t) => truthOf(t) !== true),
              via: [],
              guarded: false,
            },
          ],
          answer: undefined,
          known,
          cause: undefined,
          value: undefined,
        });
    }

  // 重ねた表示
  type Over = {
    elem: Placed;
    folded: boolean;
    message: Shown | undefined;
    widths: Set<Width>;
    asks: Set<string>;
    /** 書き換える状態。 */
    writes: Set<string>;
  };
  const overs = new Map<string, Over>(),
    within = (e: Placed, act: (x: Placed) => void): void => {
      act(e);
      for (const x of e.inside) within(x, act);
    };
  for (const look of looks)
    for (const e of look.tree.all) {
      if (!floats(e)) continue;
      const message = messageAt(e),
        o = overs.get(e.path) ?? {
          elem: e,
          folded: !message && entrance(e),
          message,
          widths: new Set<Width>(),
          asks: new Set<string>(),
          writes: new Set<string>(),
        };
      for (const w of widthsOf(look)) o.widths.add(w);
      within(e, (x) => {
        for (const y of ran.get(x) ?? [])
          for (const z of y.effects)
            if (z.kind === "notice") o.asks.add(z.name);
            else if (z.kind === "write") o.writes.add(z.state);
      });
      overs.set(e.path, o);
    }
  // 幅ごとに置き分けた、同じ対象の表示。
  const merged: Flow["merged"][number][] = [],
    joined = new Map<string, string>(),
    plain = [...overs].filter(([, o]) => !o.folded && !o.message),
    /** 自身の中に、ほかの重ねた表示を並べる部品か。 */
    opens = (path: string, e: Placed) =>
      plain.some(([, o]) => o.elem !== e && o.elem.inst.path === path),
    /** 重ねた表示を開く側。幅ごとの表示を並べる部品なら、その部品。重ねるだけの部品なら、それを置いた部品。画面がじかに置いた表示と、別の表示の中に置いた表示は、それぞれで分かれる。 */
    holder = (e: Placed): string => {
      const { at, path, unit } = e.inst;
      if (unit.kind !== "part" || !at) return e.path;
      if (opens(path, e)) return path;
      const to = at.inst.path;
      return to === root.id || opens(to, e) ? e.path : to;
    };
  for (const at of unique(plain.map(([, o]) => holder(o.elem)))) {
    const same = plain.filter(([, o]) => holder(o.elem) === at);
    if (same.length < 2) continue;
    const apart =
        same.reduce((n, [, o]) => n + o.widths.size, 0) ===
        new Set(same.flatMap(([, o]) => [...o.widths])).size,
      // 開く側の部品の中だけで使う状態は、何を返すかに数えない。
      outside = (o: Over) =>
        [...o.writes].filter((x) => !/^[./]/.test(x.replace(at, ""))),
      answers = unique(
        same.map(([, o]) =>
          (o.asks.size ? [...o.asks] : outside(o)).sort().join(),
        ),
      ),
      paths = same.map(([k]) => k);
    if (apart && answers.length === 1 && answers[0]) {
      for (const k of paths) joined.set(k, at);
      merged.push({
        scene: at,
        at: paths,
        reason: `同じ配置が幅ごとに片方だけを開き、${same.some(([, o]) => o.asks.size) ? "同じ要求" : "外の同じ状態"}（${answers[0]}）を${same.some(([, o]) => o.asks.size) ? "返す" : "書く"}`,
      });
    } else if (apart)
      // 同じ幅で両方を開けるなら、別の表示と分かる。
      doubt(
        at,
        `同じ配置が持つ ${paths.length} つの重ねた表示を、同じ場面とする根拠が足りない（${
          answers.length === 1
            ? "返す要求も、書く外の状態もない"
            : same.every(([, o]) => !o.asks.size)
              ? "書く外の状態が違う"
              : "返す要求が違う"
        }）`,
      );
  }

  // 場面
  const places = new Map<string, Place>(),
    /** 配置 → そこが表す場面。主表示は、項目ごとに持つ。 */
    marks = new Map<Placed, { place: Place; item?: Term }[]>();
  const place = (
    id: string,
    kind: SceneKind,
    label: string,
    basis: string,
    spot: Spot | undefined,
    more: {
      at?: string;
      up?: string;
      row?: string;
      order?: number;
      loose?: boolean;
    } = {},
  ): Place => {
    const p: Place = places.get(id) ?? {
      scene: {
        id,
        kind,
        label,
        at: more.at ?? spot?.elem?.path ?? root.id,
        basis,
        ...(more.up ? { up: more.up } : {}),
      },
      widths: new Set(),
      spots: [],
      loose: more.loose ?? false,
      ...(more.row === undefined ? {} : { row: more.row }),
      ...(more.order === undefined ? {} : { order: more.order }),
    };
    places.set(id, p);
    if (spot) {
      p.spots.push(spot);
      for (const w of widthsOf(spot.look)) p.widths.add(w);
      if (spot.elem)
        marks.set(spot.elem, [
          ...(marks.get(spot.elem) ?? []),
          { place: p, ...(spot.item ? { item: spot.item } : {}) },
        ]);
    }
    return p;
  };
  const home = place(root.id, "view", nameOf(root.id), "定義", undefined);
  for (const w of widest) home.widths.add(w);
  /** 外への要求の入口 → 要求と値。 */
  const calls = new Map<string, string>();
  const swaps = new Map<string, Flow["swaps"][number]>(),
    swap = (
      at: string,
      on: string,
      ids: readonly string[],
      look: Look,
    ): void => {
      const key = `${at}\n${on}`,
        old = swaps.get(key);
      swaps.set(key, {
        at,
        on,
        parts: unique([...(old?.parts ?? []), ...ids]),
        widths: widest.filter(
          (w) => widthsOf(look).includes(w) || old?.widths.includes(w),
        ),
      });
    };
  /** 二つの条件が両立しない元になった値。一つに絞れなければ、両方が見比べる値の全部。 */
  const causeOf = (
    around: readonly Term[],
    a: readonly Term[],
    b: readonly Term[],
  ): string => {
    const each = (list: readonly Term[]): readonly Term[] =>
        list.map(reduce).flatMap((t) => (t.op === "and" ? each(t.of) : [t])),
      onlyIn = (
        list: readonly Term[],
        other: readonly Term[],
      ): readonly Term[] => {
        const theirs = new Set(each(other));
        return each(list).filter((t) => !theirs.has(t));
      },
      subjects = (list: readonly Term[]): ReadonlySet<Term> => {
        const found = new Set<Term>(),
          walk = (t: Term): void => {
            if (/^(?:and|or|not)$/.test(t.op)) t.of.forEach(walk);
            else found.add(subjectOf(t));
          };
        for (const t of list) walk(reduce(t));
        return found;
      },
      free = (t: Term, on: Term): Term =>
        /^(?:and|or|not)$/.test(t.op)
          ? remade(
              t,
              t.of.map((x) => free(x, on)),
            )
          : subjectOf(t) === on
            ? make("text", `替わった ${t.id}`)
            : t,
      theirs = subjects(b),
      both = [...subjects(a)].filter((x) => theirs.has(x)),
      // その値が別の値だったなら両立するものが、両立しない元になる。
      sole = both.filter((x) =>
        can([...around, ...a, ...b.map((t) => free(reduce(t), x))]),
      );
    // どの値を替えても両立しないのは、元がその値でないか、いくつもの値が元になるときである。
    const on = sole.length
      ? sole
      : can([
            ...around,
            ...a,
            ...b.map((t) => both.reduce<Term>(free, reduce(t))),
          ])
        ? both
        : [];
    if (on.length) return on.map(say.text).join("・");
    // 両方に同じ形である条件は、両立しない元ではない。
    const apart_ = [...onlyIn(a, b), ...onlyIn(b, a)],
      states = unique(
        apart_.flatMap((t) =>
          [...readsOf(t)].filter((y) => y.startsWith("state ")),
        ),
      );
    // 状態を読まず、外から渡る値だけで分かれるとき。
    if (!states.length) return [...subjects(apart_)].map(say.text).join("・");
    return `${states
      .map((y) => say.text(make("state", y.slice("state ".length))))
      .join("・")} から決まる条件`;
  };
  /** 一つずつ見せる領域。どの二つも同時に見えず、見え方が操作か外からの値で替わるものを、一つの並びにする。独立に開閉する領域が隣にあっても、並びは変わらない。 */
  type One = { x: Placed; by: Placed; when: readonly Term[] };
  const stagesIn = (look: Look, list: readonly Placed[]): readonly Stage[] => {
    const around = list[0]?.up ? conditionsOf(list[0].up) : [],
      all: One[] = [];
    for (const x of list) {
      const by = turns(x),
        when = by
          ? chainOf(by)
              .slice(chainOf(x).length - 1)
              .flatMap((y) => y.when)
          : [];
      if (by && when.length) all.push({ x, by, when });
    }
    const apart = new Map(
        all.map((a) => [
          a,
          new Set(
            all.filter(
              (b) => a !== b && !can([...around, ...a.when, ...b.when]),
            ),
          ),
        ]),
      ),
      apartFrom = (a: One, b: One) => !!apart.get(a)?.has(b);
    /** 段らしさ。一つの値のときだけ見えるもの、「その値でないとき」に見えるもの、ほかの条件も要る注記の順とする。 */
    const lists = all.map((a) => new Known(a.when).list),
      ranks = new Map(
        all.map((a, i) => {
          // どの領域にも要る条件は、選び方に関わらない。
          const [one, ...more] = must(lists[i]).filter(
            (t) => !lists.every((l) => l.includes(t)),
          );
          return [
            a,
            !one || more.length || /^(?:and|or)$/.test(one.op)
              ? 0
              : one.op === "not"
                ? 1
                : 2,
          ] as const;
        }),
      ),
      rankOf = (x: One): number => ranks.get(x) ?? 0;
    // 置いた順に左右されないよう、一つの値ごとに見えるものがいちばん多く、次に数の多い組から並びにする。
    const rows: One[][] = [],
      many = all.length + 1,
      score = (r: readonly One[]) =>
        r.reduce((n, x) => n + many ** rankOf(x), 0);
    for (
      let left = all.toSorted((a, b) => rankOf(b) - rankOf(a));
      left.length;
    ) {
      const made = left.map((from) => {
          const row = [from];
          for (const y of left)
            if (row.every((z) => apartFrom(y, z))) row.push(y);
          return row;
        }),
        top = Math.max(...made.map(score)),
        best = made.filter((r) => score(r) === top),
        // 同じ強さの組が重なるなら、重なりのつながる全部について、どれが段かを決めない。
        tied = new Set(must(best[0]));
      let most = [...tied];
      for (let size = 0; size < tied.size; ) {
        size = tied.size;
        for (const r of best)
          if (r.some((x) => tied.has(x))) for (const x of r) tied.add(x);
      }
      if (tied.size > most.length) most = [...tied];
      rows.push(
        ...(most.length > must(best[0]).length
          ? most.map((x) => [x])
          : [all.filter((x) => most.includes(x))]),
      );
      left = left.filter((x) => !most.includes(x));
    }
    return rows.flatMap((r) => {
      const [first] = r;
      if (!first) return [];
      if (r.length < 2) {
        // ほかの領域と入れ替わるのに、一つの並びには入らないもの。
        for (const y of apart.get(first) ?? [])
          swap(
            first.x.up?.path ?? root.id,
            causeOf(around, first.when, y.when),
            [first.x.id, y.x.id],
            look,
          );
        return [];
      }
      if (r.some(({ x }) => x.keys.at(-1) === "*")) {
        doubt(
          first.x.path,
          "並びの数が実行時に決まるため、領域ごとの場面に分けない",
        );
        return [];
      }
      return r.map(({ x, by }) => ({ x, by, row: first.x.path }));
    });
  };
  /** 段の中がそのまま次の段に分かれ、いつもその一つが見えるものは、外側だけの場面を作らない。中の段を、外側の並びの同じ位置に入れる。 */
  const unfold = (all: readonly Stage[]): readonly Stage[] => {
    const moved = new Set<Stage>(),
      inner = (of: Stage): readonly Stage[] => {
        const inside = all.filter(
          (g) => g.x !== of.x && chainOf(g.x).includes(of.x),
        );
        for (const row of unique(inside.map((g) => g.row))) {
          const list = inside.filter((g) => g.row === row);
          if (
            can([
              ...conditionsOf(of.by),
              ...list.map((g) => not(and(conditionsOf(g.by)))),
            ])
          )
            continue;
          for (const g of list) moved.add(g);
          return list.flatMap(inner).map((g) => ({ ...g, row: of.row }));
        }
        return [of];
      },
      made = all.map((g) => [g, inner(g)] as const);
    return made.flatMap(([g, list]) => (moved.has(g) ? [] : list));
  };
  for (const look of looks) {
    const { tree } = look,
      shown = (e: Placed): Term => and(conditionsOf(e)),
      tabs = new Map<string, { item: Term; label: string }[]>();
    for (const e of tree.all)
      if (e.role === "Tab" && e.props.panel && e.props.item) {
        const k = tagOf(reduce(e.props.panel));
        tabs.set(k, [
          ...(tabs.get(k) ?? []),
          { item: reduce(e.props.item), label: labelOf(e) },
        ]);
      }
    const groups = unfold([
      ...stagesIn(
        look,
        tree.all.filter((e) => !e.up),
      ),
      ...tree.all.flatMap((e) => stagesIn(look, e.inside)),
    ]);
    for (const e of tree.all) {
      const over = overs.get(e.path);
      if (over) {
        if (over.folded) continue;
        const { message } = over;
        place(
          message?.message.kind ?? joined.get(e.path) ?? e.path,
          message ? "message" : "overlay",
          labelOf(e),
          message
            ? "名前を付けた Message の構成"
            : "操作の名前のほかに、読む内容を持つ重ねた表示",
          { look, elem: e, shown: shown(e) },
        );
        continue;
      }
      if (e.made && e.made.unit.kind !== "part") {
        const { id } = e.made.unit;
        place(id, "view", nameOf(id), `${root.id} が ${e.id} に置く`, {
          look,
          elem: e,
          shown: shown(e),
        });
      }
      if (e.role === "TabPanel" && e.props.panel && e.props.item) {
        const { item } = e.props,
          name = tagOf(reduce(e.props.panel));
        for (const t of tabs.get(name) ?? []) {
          const is = same(item, t.item),
            here = and([...conditionsOf(e), is]);
          if (truthOf(here) === false || new Known([here]).dead) continue;
          place(
            `${root.id}/${name}=${tagOf(t.item)}`,
            "main",
            t.label,
            "同じ名前で結ばれた、選ぶ項目と本文の対応",
            { look, elem: e, item: is, shown: here },
            { loose: t.item.op !== "lit" },
          );
        }
      }
      const at = groups.findIndex((g) => g.x === e),
        stage = groups[at];
      if (stage)
        place(
          e.path,
          "stage",
          regionOf(e),
          "並んだ領域のうち、同時には一つだけが見え、条件で替わる",
          { look, elem: e, shown: shown(stage.by) },
          { order: at, row: stage.row },
        );
    }
  }
  // 場面に分けない切替の、残り
  const staged = (x: Placed): boolean =>
    floats(x) || marks.has(x) || (!!x.made && x.inside.some(staged));
  /** 同じ値で替わる中身。入力欄や状態の注記も含むので場面にはせず、替わることだけを示す。 */
  const swapsIn = (
    look: Look,
    up: Placed | undefined,
    list: readonly Placed[],
  ): void => {
    const by = new Map<Term, { ids: Set<string>; sides: Set<string> }>();
    for (const x of list) {
      // 部品の内側の作りと、場面として示したものは数えない。
      if (x.inst !== look.tree.root || staged(x)) continue;
      for (const t of new Known(x.when).list) {
        const inner = t.op === "not" ? must(t.of[0]) : t,
          on = subjectOf(inner),
          side = `${t.op} ${on === inner ? "" : must(inner.of[1]).id}`;
        if (
          /^(?:and|or)$/.test(on.op) ||
          ![...readsOf(on)].some((y) => y.startsWith("state "))
        )
          continue;
        const kept = by.get(on) ?? { ids: new Set(), sides: new Set() };
        by.set(on, kept);
        kept.ids.add(x.id);
        kept.sides.add(side);
      }
    }
    const shown: ReadonlySet<string>[] = [];
    for (const [on, { ids, sides }] of by) {
      if (ids.size < 2 || sides.size < 2) continue;
      shown.push(ids);
      swap(up?.path ?? root.id, say.text(on), [...ids], look);
    }
    // 条件の書き方が違っても、同じ状態で替わり、同時には見えないものを示す。
    const around = up ? conditionsOf(up) : [],
      from = (x: Placed) =>
        [...readsOf(and(x.when))].filter((y) => y.startsWith("state ")),
      rest = list.filter(
        (x) => x.inst === look.tree.root && !staged(x) && from(x).length,
      );
    for (const [i, a] of rest.entries())
      for (const b of rest.slice(i + 1)) {
        if (shown.some((ids) => ids.has(a.id) && ids.has(b.id))) continue;
        const both = from(a).filter((y) => from(b).includes(y));
        if (!both.length || can([...around, ...a.when, ...b.when])) continue;
        swap(
          up?.path ?? root.id,
          causeOf(around, a.when, b.when),
          [a.id, b.id],
          look,
        );
      }
  };
  for (const look of looks) {
    const { all } = look.tree;
    swapsIn(
      look,
      undefined,
      all.filter((e) => !e.up),
    );
    for (const e of all) swapsIn(look, e, e.inside);
  }
  /** 囲む場面。同じ所が、選ぶ項目によって違う場面になることがある。 */
  function contextsOf(
    e: Placed | undefined,
    known: readonly Term[],
  ): readonly Context[] {
    let all: Context[] = [{ places: [home], known }];
    for (const x of e ? chainOf(e) : []) {
      const here = marks.get(x);
      if (!here) continue;
      all = all.flatMap((c) =>
        here.flatMap(({ place, item }) => {
          if (item && !can([...c.known, item])) return [];
          return [
            {
              places: [...c.places, place],
              known: item ? [item, ...c.known] : c.known,
            },
          ];
        }),
      );
    }
    return all;
  }
  for (const p of places.values()) {
    const [spot] = p.spots;
    if (!spot?.elem) continue;
    const list = contextsOf(spot.elem.up, conditionsOf(spot.elem)),
      [one] = list;
    // どの項目でも見えるものは、項目を分ける前の場面に置く。
    const shared = (one?.places ?? []).filter((x) =>
      list.every((c) => c.places.includes(x)),
    );
    // 画面の中に重ねた表示を、別の重ねた表示の中には入れない。
    p.scene.up = (
      shared.findLast(
        (x) => x !== p && !(overlaid(p.scene.kind) && overlaid(x.scene.kind)),
      ) ?? home
    ).scene.id;
  }
  /** 操作できる条件から、いま見えている内側の場面まで進む。一部の場面でしかできない操作は、その場面ごとに分ける。 */
  const settledIn = (c: Context, look: Look): readonly Context[] => {
    const { scene } = must(c.places.at(-1)),
      inside = [...places.values()].flatMap((place) =>
        place.scene.up === scene.id && /^(?:main|stage)$/.test(place.scene.kind)
          ? place.spots.flatMap(({ look: on, shown }) =>
              on === look && shown.op !== "lit" ? [{ place, shown }] : [],
            )
          : [],
      ),
      sure = inside.find((x) => factsOf(c.known).truthOf(x.shown)),
      open = sure
        ? [sure]
        : // 並びが違えば同時に見え得るので、並びごとに確かめる。
          unique(inside.map((x) => x.place.row)).flatMap((row) => {
            const all = inside.filter((x) => x.place.row === row),
              some = all.filter((x) => restOf(c.known, x.shown));
            // どの場面でもできるか、どれも見えないときにもできる操作は、外側の場面の操作とする。
            return !some.length ||
              some.length === all.length ||
              restOf(c.known, and(some.map((x) => not(x.shown))))
              ? []
              : [some];
          })[0];
    if (!open) return [c];
    return open.flatMap(({ place, shown }) =>
      settledIn(
        {
          places: [...c.places, place],
          known: sure ? c.known : [...c.known, shown],
        },
        look,
      ),
    );
  };

  // 外からの値で決まる行き先
  /** 現在地の印から確かめた、要求の名前 → 要求の値で決まる外からの値。 */
  const decided = new Map<string, string | undefined>();
  const settledRequest = (request: string): boolean => {
    const input = root.subject.inputs?.[request];
    return input !== undefined && specOf(input).returns === "boolean";
  };
  const other = lit("\u0000");
  for (const o of operations) {
    const { current } = o.elem.props;
    if (!current) continue;
    for (const x of o.effects) {
      if (x.kind !== "notice" || x.args.length !== 1) continue;
      const to = reduce(must(x.args[0]));
      if (to.op !== "lit" || to.value === undefined) continue;
      const by = [...readsOf(current)].find(
        (k) =>
          k.startsWith("prop ") &&
          truthOf(put(current, new Map([[k, to]]))) === true &&
          truthOf(put(current, new Map([[k, other]]))) === false,
      );
      if (by)
        decided.set(
          x.name,
          decided.has(x.name) && decided.get(x.name) !== by ? undefined : by,
        );
    }
  }
  /** 外からの値で現れる画面。値を替えても同じに現れる画面は、その値のための画面ではない。 */
  const viewsFor = new Map<string, readonly { place: Place; spot: Spot }[]>();
  const viewsOf = (by: string, to: Term) => {
    const key = `${by}\n${to.id}`,
      known = viewsFor.get(key);
    if (known) return known;
    const list = [...places.values()].flatMap((p) =>
      p.scene.kind === "view" && p !== home
        ? p.spots.flatMap((s) =>
            readsOf(s.shown).has(by) &&
            !new Known([put(s.shown, new Map([[by, to]]))]).dead &&
            new Known([put(s.shown, new Map([[by, other]]))]).dead
              ? [{ place: p, spot: s }]
              : [],
          )
        : [],
    );
    viewsFor.set(key, list);
    return list;
  };

  // 状態の書込み
  /** 値が替わると初めへ戻る状態。 */
  const resets = new Map<
    Look,
    { key: string; from: readonly Term[]; first: Term }[]
  >();
  const instancesIn = (look: Look): readonly Instance[] => [
    look.tree.root,
    ...look.tree.all.flatMap((e) =>
      e.made?.unit.kind === "part" ? [e.made] : [],
    ),
  ];
  const keyOf = (inst: Instance, name: string): string =>
    `state ${inst.at ? `${inst.path}.` : ""}${name}`;
  const firstOf = (look: Look, inst: Instance, name: string): Term =>
    look.tree.into(inst, inst.unit.reading.initial(name));
  for (const look of looks)
    resets.set(
      look,
      instancesIn(look).flatMap((inst) =>
        Object.entries(inst.unit.subject.states ?? {}).flatMap(([name, s]) =>
          s.resets?.length
            ? [
                {
                  key: keyOf(inst, name),
                  from: s.resets.map((r) => {
                    const [head = "", ...rest] = r.split(".");
                    return rest.reduce(
                      (t, k) => member(t, k),
                      look.tree.into(
                        inst,
                        Object.hasOwn(inst.unit.subject.states ?? {}, head)
                          ? make("state", head)
                          : make("prop", head),
                      ),
                    );
                  }),
                  first: firstOf(look, inst, name),
                },
              ]
            : [],
        ),
      ),
    );
  /** 操作の後の、状態の値。 */
  function afterOf(
    look: Look,
    effects: readonly Effect[],
    /** 外が一緒に替える値。 */
    outer: Values = new Map(),
  ): Values {
    const after = new Map(outer);
    // 表示が替わった後の書込みは、書いた順によらず、ほかの書込みの後になる。
    for (const x of [...effects].sort((a, b) => +!!a.later - +!!b.later)) {
      if (x.kind !== "write") continue;
      const k = `state ${x.state}`,
        before = after.get(k) ?? make("state", x.state),
        value = put(x.value, new Map([[referredAs(prior(x.state)), before]]));
      after.set(k, choose(and(x.when), value, before));
    }
    if (after.size)
      for (const { key, from, first } of must(resets.get(look))) {
        const moved = from.flatMap((t) => {
          const next = put(t, after);
          return next === t ? [] : [not(same(t, next))];
        });
        if (moved.length)
          after.set(
            key,
            choose(
              or(moved),
              first,
              after.get(key) ?? make("state", key.slice(6)),
            ),
          );
      }
    return after;
  }
  /** 場面を新しく置くときは、その中の部品の状態が初めの値から始まる。 */
  const fresh = (s: Spot, before: Known, after: Values): Values => {
    let made: Map<string, Term> | undefined;
    for (const e of s.elem ? chainOf(s.elem) : []) {
      const names = Object.keys(
        e.made?.unit.kind === "part" ? (e.made.unit.subject.states ?? {}) : {},
      );
      if (!e.made || !names.length) continue;
      const shown = and(conditionsOf(e)),
        now = before.truthOf(shown);
      if (now === true) continue;
      made ??= new Map(after);
      for (const name of names) {
        const key = keyOf(e.made, name),
          first = firstOf(s.look, e.made, name);
        made.set(
          key,
          // 前から置かれていたかが決まらなければ、置かれていたときだけ、いまの値が続く。
          now === false
            ? first
            : choose(
                shown,
                after.get(key) ?? make("state", key.slice(6)),
                first,
              ),
        );
      }
    }
    return made ?? after;
  };
  /** 焦点の移る先。 */
  const focusOf = (effects: readonly Effect[]): readonly string[] =>
    unique(effects.flatMap((x) => (x.kind === "focus" ? [x.at.path] : [])));
  /** 操作の仕方だけが違うかを比べる中身。 */
  const sameOf = (
    known: readonly Term[],
    rest: readonly Term[],
    effects: readonly Effect[],
  ): Kept => {
    const own = rest.filter((t) => !readsRaised(t)),
      sure = factsOf([...known, ...rest]),
      idOf = (t: Term) => whole(sure.under(whole(t))).id;
    return {
      as: JSON.stringify([said(own), gradeOf(own, false)]),
      did: unique(
        effects
          .filter(
            (y) =>
              (y.kind !== "focus" || focusing.test(y.method)) &&
              restOf([...known, ...rest], and(y.when)),
          )
          .map((y) =>
            y.kind === "write"
              ? `write ${y.state} ${idOf(y.value)}`
              : y.kind === "notice"
                ? `notice ${y.name} ${y.args.map(idOf).join()}`
                : detailOf(y, idOf),
          ),
      ).toSorted(),
    };
  };
  /** 条件を足して残るもの。両立しなければ undefined。 */
  const restOf = (
    known: readonly Term[],
    more: Term,
  ): readonly Term[] | undefined => {
    const base = factsOf(known);
    if (base.dead) return undefined;
    const kept =
      rests.get(base) ?? new Map<Term, readonly Term[] | undefined>();
    rests.set(base, kept);
    if (!kept.has(more)) kept.set(more, restIn(base, more));
    return kept.get(more);
  };
  const rests = new Map<Known, Map<Term, readonly Term[] | undefined>>();
  const restIn = (base: Known, more: Term): readonly Term[] | undefined => {
    const k = base.fork(),
      from = k.list.length;
    k.add(k.under(more));
    if (k.dead) return undefined;
    // 足した条件と同じ出どころの値を使わない条件は、両立するかに関わらない。
    const rest = k.list.slice(from),
      near = new Set(rest.flatMap((t) => [...rootsOf(t)])),
      left = new Set(base.list);
    for (let n = -1; n !== left.size; ) {
      n = left.size;
      for (const t of left)
        if ([...rootsOf(t)].some((x) => near.has(x))) {
          for (const x of rootsOf(t)) near.add(x);
          left.delete(t);
        }
    }
    const beside = base.list.filter((t) => !left.has(t));
    if (!can(rest, beside)) return undefined;
    // ほかの条件から必ず成り立つと分かるものは、条件として示さない。
    return rest.reduce<readonly Term[]>((now, t) => {
      const others = now.filter((x) => x !== t);
      return can([...others, not(t)], beside) ? now : others;
    }, rest);
  };
  type Newly = {
    place: Place;
    rest: readonly Term[];
    /** この操作が書かない状態が、前から決まっていれば見える。 */
    loose: boolean;
  };
  /** 操作の後に、新しく見える場面。 */
  function newly(
    look: Look,
    after: Values,
    known: readonly Term[],
    asked: Values = new Map(),
  ): readonly Newly[] {
    const now = factsOf(known),
      found: Newly[] = [],
      seen = new Map<Term, Term>(),
      held = new Map<Term, Term>();
    for (const p of places.values()) {
      if (p === home) continue;
      for (const s of p.spots) {
        if (s.look !== look) continue;
        const values = fresh(s, now, after),
          next = put(s.shown, values, values === after ? seen : undefined);
        if (next === s.shown) continue;
        const shown = put(s.shown, asked, held),
          before = now.truthOf(shown);
        if (before === true) continue;
        const rest = restOf(
          before === undefined ? [...known, not(shown)] : known,
          next,
        );
        if (rest)
          found.push({
            place: p,
            rest,
            loose:
              isOver(p) &&
              rest.some((t) => {
                const of = [...readsOf(t)];
                return (
                  (t.op === "state" ||
                    (t.op === "binary" && t.name === "===")) &&
                  of.length > 0 &&
                  of.every(
                    (x) =>
                      x.startsWith("state ") &&
                      !after.has(x) &&
                      readsOf(s.shown).has(x),
                  )
                );
              }),
          });
      }
    }
    return found;
  }
  const upsOf = (p: Place): readonly Place[] => {
    const up = p.scene.up && places.get(p.scene.up);
    return up ? [...upsOf(up), up] : [];
  };
  const isOver = (p: Place | undefined) => overlaid(p?.scene.kind);
  const said = (list: readonly Term[]): readonly (readonly string[])[] =>
    list.length ? [unique(tidy(list).map(say.text))] : [];

  /** 起きたことを、移動の行き先へ直す。from は、操作のいる場面。 */
  function outcomesOf(
    look: Look,
    given: readonly Effect[],
    known: readonly Term[],
    from: Context | undefined,
    of: {
      event: string;
      label: string | undefined;
      elem: Placed | undefined;
      press: boolean;
    },
    /** 出した操作で決まる、待っている確認の値。 */
    asked: Values = new Map(),
  ): readonly Found[] {
    // 替わった後の表示へ送る操作は、書いた後の値で、相手が見える条件を付ける。
    const later = given.some((x) => x.later)
        ? afterOf(
            look,
            given.filter((x) => !x.later),
          )
        : undefined,
      effects = later
        ? given.map((x) =>
            x.later
              ? {
                  ...x,
                  when: [...x.when, ...x.later.map((t) => put(t, later))],
                }
              : x,
          )
        : given;
    const found: Found[] = [],
      viaOf = (list: readonly Effect[]) => unique(list.flatMap((x) => x.via)),
      focus = focusOf(effects),
      sections: Place[] = [];
    const add = (
      x: Pick<Found, "to" | "kind" | "grade"> &
        Partial<Found> & { rest?: readonly Term[] },
      by: readonly Effect[],
    ): void => {
      const { rest = [], ...more } = x;
      found.push({
        when: said(rest),
        lands: [],
        focus,
        via: viaOf(by),
        rest,
        same: () => sameOf(known, rest, effects),
        guarded: by.some((y) => y.guarded),
        ...more,
      });
    };
    for (const x of effects) {
      const rest = restOf(known, and(x.when));
      if (!rest) continue;
      if (x.kind === "lost") {
        const id = `${root.id}?`;
        place(
          id,
          "unknown",
          "続きを読めない",
          "定義の書き方を読めない",
          undefined,
        );
        doubt(
          of.elem?.path ?? root.id,
          `操作 ${of.event} を読めない：${x.reason}`,
        );
        add(
          { to: id, kind: "go", grade: "unresolved", args: [x.reason], rest },
          [x],
        );
      } else if (x.kind === "resume")
        add(
          {
            to: ruleOf(root.id, x.rule),
            kind: "resume",
            grade: gradeOf(rest, false),
            rest,
          },
          [x],
        );
      else if (x.kind === "section") {
        const id = `${x.of}#${tagOf(x.key, 120)}`,
          up = contextsOf(x.at, [])[0]?.places.at(-1) ?? home,
          own = x.at.made && x.at.made.unit.kind !== "part",
          p = place(
            id,
            "section",
            // 項目が実行時に決まるか、置いた画面の中なら、渡した名前で示す。
            own || x.key.op !== "lit" ? say.label(x.key) : labelOf(x.at),
            "公開した入口が、名前で本文の中の節へ送る",
            undefined,
            { up: up.scene.id },
          );
        for (const w of widthsOf(look)) p.widths.add(w);
        sections.push(p);
        add(
          {
            to: id,
            kind: "section",
            grade: gradeOf(rest, x.key.op !== "lit"),
            rest,
          },
          [x],
        );
      } else if (x.kind === "link") {
        const text = say.text(x.to),
          id = `${root.id}⇢リンク ${tagOf(x.to, 120)}`,
          p = place(
            id,
            "outside",
            say.label(x.to),
            "リンクの移る先",
            undefined,
            {
              at: id,
              up: root.id,
            },
          );
        for (const w of widthsOf(look)) p.widths.add(w);
        add({ to: id, kind: "go", grade: "outside", args: [text], rest }, [x]);
      } else if (x.kind === "notice") asks(x, rest);
      else if (x.kind === "enter") {
        const { view, method } = x,
          args = x.args.map((t) => marked(t, `（${nameOf(root.id)}）`)),
          to = `${view}!${JSON.stringify([method, look.width, ...args.map((t) => t.id)])}`;
        entries.set(to, { view, method, args, width: look.width });
        add({ to, kind: "go", grade: gradeOf(rest, false), rest }, [x]);
      }
    }
    function asks(
      x: Extract<Effect, { kind: "notice" }>,
      rest: readonly Term[],
    ): void {
      const to = x.args.length === 1 ? reduce(must(x.args[0])) : undefined,
        sure = to?.op === "lit" && to.value !== undefined,
        by = decided.get(x.name),
        request = { name: x.name, args: x.args },
        call = sure ? `${x.name}(${tagOf(must(to))})` : "";
      if (sure && to && by) {
        const all = viewsOf(by, to),
          now = factsOf(known),
          // 頼んだ値だけが替わり、断る理由の答えはなかったとして、同じ操作で書いた後の見え方を求める。
          next = afterOf(look, effects, new Map([[by, to]])),
          answers = effects.flatMap((y) =>
            y.when.flatMap((t) => [...answersIn(t, x.name)]),
          ),
          open = all.flatMap(({ place: p, spot }) => {
            if (spot.look !== look) return [];
            const more = restOf(
              [...known, ...rest, ...answers.map(not)],
              put(spot.shown, fresh(spot, now, next)),
            );
            return more ? [{ p, more }] : [];
          }),
          accepted = `要求 ${call} が受け入れられる`;
        for (const { p, more } of open)
          add(
            {
              to: p.scene.id,
              kind: "go",
              grade: "outside",
              when: [
                [...unique(tidy([...rest, ...more]).map(say.text)), accepted],
              ],
              args: [call],
            },
            [x],
          );
        if (open.length) return;
        const id = `${root.id}→${x.name} ${tagOf(to)}`,
          p = place(
            id,
            "entry",
            of.label ?? String(to.value),
            `要求 ${x.name} の値と現在地の印がそろう。${all.length ? "この条件では画面を置かず、ほかの条件で置く" : "置く画面は、この定義にない"}`,
            undefined,
            { at: id, up: root.id },
          );
        calls.set(id, call);
        for (const w of widthsOf(look)) p.widths.add(w);
        add(
          {
            to: id,
            kind: "ask",
            grade: "outside",
            args: [call],
            request,
            rest,
          },
          [x],
        );
        return;
      }
      if (
        sure &&
        to &&
        typeof to.value === "string" &&
        of.press &&
        !settledRequest(x.name)
      ) {
        const id = `${root.id}→${x.name} ${tagOf(to)}`,
          p = place(
            id,
            "entry",
            of.label ?? to.value,
            `要求 ${x.name} の値`,
            undefined,
            { at: id, up: root.id },
          );
        calls.set(id, call);
        for (const w of widthsOf(look)) p.widths.add(w);
        add(
          {
            to: id,
            kind: "ask",
            grade: "outside",
            args: [call],
            request,
            rest,
          },
          [x],
        );
        return;
      }
      const id = outsideOf(root.id, x.name),
        p = place(id, "outside", x.name, "外へ渡す通知（Events）", undefined, {
          at: id,
          up: root.id,
        });
      for (const w of widthsOf(look)) p.widths.add(w);
      add(
        {
          to: id,
          kind: "ask",
          grade: "outside",
          args: x.args.map(say.text),
          request,
          rest,
        },
        [x],
      );
    }
    const after = afterOf(look, effects);
    if (!after.size) return found;
    /** その場面の見え方を替えた書込み。 */
    const writersOf = (p: Place): readonly Effect[] =>
      effects.filter(
        (x) =>
          x.kind === "write" &&
          p.spots.some(
            (s) => s.look === look && readsOf(s.shown).has(`state ${x.state}`),
          ),
      );
    const covered = new Set(sections.flatMap((p) => [p, ...upsOf(p)])),
      /** 外の値を替える要求が受け入れられた後の、その値。 */
      accepted = new Map(
        effects.flatMap((x) => {
          const by = x.kind === "notice" ? decided.get(x.name) : undefined,
            to =
              by && x.kind === "notice" && x.args.length === 1
                ? reduce(must(x.args[0]))
                : undefined;
          return by && to?.op === "lit" ? [[by, to] as const] : [];
        }),
      ),
      /** 受け入れられてから書くものは、替わった後の値でも成り立つ見え方だけを残す。 */
      stands = (x: Newly): boolean =>
        !accepted.size ||
        !writersOf(x.place).every((y) =>
          y.when.some((t) => holds(t, /^result$/)),
        ) ||
        !x.rest.some((t) => truthOf(put(t, accepted)) === false),
      shown = newly(look, after, known, asked).filter(stands),
      fronts = shown.filter((x) => isOver(x.place)),
      ground = shown.filter(
        (x) =>
          !isOver(x.place) &&
          !covered.has(x.place) &&
          !upsOf(x.place).some((p) => fronts.some((y) => y.place === p)),
      ),
      inner = (x: Newly) =>
        ground.some((y) => y !== x && upsOf(x.place).includes(y.place));
    // 重ねた表示の中の切替は、重ねた表示が開くときの内側として示す。
    const landing = (p: Place): readonly string[] =>
      unique(
        shown
          .filter((x) => x.place !== p && upsOf(x.place).includes(p))
          .map((x) => x.place.scene.id),
      );
    const steps = from?.places.filter((p) => p.order !== undefined) ?? [];
    for (const x of fronts)
      add(
        {
          to: x.place.scene.id,
          kind: x.place.scene.kind === "message" ? "issue" : "open",
          grade: gradeOf(x.rest, x.loose || x.place.loose),
          rest: x.rest,
          lands: landing(x.place),
        },
        writersOf(x.place),
      );
    const over = from?.places.findLast(isOver);
    let closes = false;
    if (over) {
      const s = over.spots.find(
          (s) =>
            s.look === look &&
            of.elem &&
            chainOf(of.elem).includes(must(s.elem)),
        ),
        rest = s && restOf(known, not(put(s.shown, after)));
      closes = !!rest;
      // 別の表示を重ねる条件が付いているときは、重ねずに閉じる場合を示す。
      const ahead = fronts.filter((x) => x.place !== over),
        apart =
          rest && ahead.length
            ? restOf(
                [...known, ...rest],
                and(ahead.map((x) => not(and(x.rest)))),
              )
            : [];
      if (rest && apart) {
        const shut = [...rest, ...apart];
        const { message } = (s?.elem && overs.get(s.elem.path)) ?? {
            message: undefined,
          },
          kind: MoveKind =
            of.event === "onDismiss" ? "cancel" : message ? "answer" : "close",
          to = ground.filter((x) => !inner(x));
        if (!to.length)
          add(
            { to: "origin", kind, grade: gradeOf(shut, false), rest: shut },
            writersOf(over),
          );
        for (const x of to)
          add(
            {
              to: x.place.scene.id,
              kind,
              grade: gradeOf(x.rest, x.loose || x.place.loose),
              rest: x.rest,
              lands: landing(x.place),
            },
            writersOf(x.place),
          );
        // 行き先が条件で分かれるときは、元へ戻る場合も示す。
        if (to.length && to.every((x) => x.rest.length)) {
          const back = restOf(
            [...known, ...shut],
            and(to.map((x) => not(and(x.rest)))),
          );
          if (back)
            add(
              {
                to: "origin",
                kind,
                grade: gradeOf([...shut, ...back], false),
                rest: [...shut, ...back],
              },
              writersOf(over),
            );
        }
        return found;
      }
    }
    if (closes && !ground.length) return found;
    for (const x of ground) {
      if (inner(x)) continue;
      const old = steps.findLast(
          (p) => p.scene.up === x.place.scene.up && p.row === x.place.row,
        ),
        tab =
          !!of.elem &&
          chainOf(of.elem).some((e) => e.role === "Tab" && e.props.panel);
      if (x.place.loose)
        doubt(
          of.elem?.path ?? root.id,
          `操作 ${of.event} の行き先が、実行時の値（${x.place.scene.label}）で決まる`,
        );
      add(
        {
          to: x.place.scene.id,
          kind:
            old && x.place.order !== undefined
              ? x.place.order > must(old.order)
                ? "advance"
                : // 段の中にさらに段を並べても、いまの段を並べた部品が、戻る操作を持つ。
                  suppliedBy(of.elem, must(old.spots[0]).elem)
                  ? "back"
                  : "go"
              : x.place.scene.kind === "main" && tab
                ? "switch"
                : "go",
          grade: gradeOf(x.rest, x.loose || x.place.loose),
          rest: x.rest,
          lands: landing(x.place),
        },
        writersOf(x.place),
      );
    }
    return found;
  }
  /** 並べる部品そのものが持つ操作か。置いた側の操作と分ける。 */
  function suppliedBy(
    e: Placed | undefined,
    stage: Placed | undefined,
  ): boolean {
    for (
      let x: Instance | undefined = e?.inst;
      x && x.unit.kind === "part";
      x = x.at?.inst
    )
      if (x === stage?.inst) return true;
    return false;
  }

  // 移動
  type Made = Move & { rules: readonly string[]; same: () => Kept };
  const made = new Map<string, Made>();
  /** 幅ごとに求めたもののうち、同じものを一つにする。 */
  const acrossWidths = <T extends { widths: readonly Width[] }>(
    list: readonly T[],
  ): readonly T[] => {
    const all = new Map<string, T>();
    for (const x of list) {
      const { widths: _, ...rest } = x,
        id = JSON.stringify(rest),
        old = all.get(id);
      all.set(
        id,
        old
          ? {
              ...old,
              widths: widest.filter(
                (w) => old.widths.includes(w) || x.widths.includes(w),
              ),
            }
          : x,
      );
    }
    return [...all.values()];
  };
  const keep = (m: Made): void => {
    // 枠での続きは、続きの側が幅を持つので、移動を分ける理由にしない。
    const { widths: _, focus: _focus, relay: _relay, ...rest } = m,
      id = JSON.stringify(rest),
      old = made.get(id);
    made.set(
      id,
      old
        ? {
            ...old,
            widths: widest.filter(
              (w) => old.widths.includes(w) || m.widths.includes(w),
            ),
            focus: unique([...old.focus, ...m.focus]),
            ...(m.relay
              ? { relay: acrossWidths([...(old.relay ?? []), ...m.relay]) }
              : {}),
          }
        : m,
    );
  };
  /** 確認ごとの、出した操作と、渡した値。 */
  const issuers = new Map<
    string,
    { label: string; look: Look; value: Term }[]
  >();
  // 直に行う操作を先に数え、キーなどの別の仕方が同じ値を渡しても、その名前では呼ばない。
  for (const o of [...operations].sort((a, b) => +!!a.cause - +!!b.cause))
    for (const x of o.effects) {
      if (x.kind !== "write") continue;
      const v = reduce(x.value),
        kind = v.op === "object" ? fieldOf(v, "kind") : undefined;
      if (kind?.op !== "lit") continue;
      const k = `${x.state}\n${String(kind.value)}`,
        list = issuers.get(k) ?? [];
      issuers.set(k, list);
      const value = marked(v, "（頼んだとき）");
      if (!list.some((y) => y.value === value && y.look === o.look))
        list.push({ label: labelOf(o.elem), look: o.look, value });
    }
  const using = new Map<string, Set<string>>();
  for (const o of operations) {
    const { look, elem } = o,
      folded = chainOf(elem).findLast((x) => overs.get(x.path)?.folded),
      label = labelOf(elem);
    const contexts = contextsOf(elem, o.known).flatMap((c) =>
        settledIn(c, look),
      ),
      found = contexts.map((c) => resultsOf(o, c, label)),
      once = grouped(found);
    for (const { scene, need, list } of once)
      for (const v of list)
        for (const { request, rest: _, ...x } of v.list) {
          for (const r of x.via)
            using.set(
              r,
              (using.get(r) ?? new Set()).add(`${elem.path} ${o.event}`),
            );
          keep({
            ...x,
            from: scene.scene.id,
            by: {
              at: elem.path,
              event: o.event,
              label,
              ...(o.cause ? { cause: o.cause } : {}),
              ...(o.value === undefined ? {} : { value: o.value }),
            },
            ...(folded
              ? { through: { at: folded.path, label: labelOf(folded) } }
              : {}),
            need,
            ...(o.answer && scene.scene.kind === "message"
              ? { answer: o.answer }
              : {}),
            ...(v.by ? { asked: v.by } : {}),
            ...continuedBy(request, look),
            widths: widthsOf(look),
            rules: x.via,
          });
        }
    for (const { scene, need, ...x } of shutBy(o, contexts))
      keep({
        ...x,
        from: scene.scene.id,
        by: {
          at: elem.path,
          event: o.event,
          label,
          ...(o.cause ? { cause: o.cause } : {}),
          ...(o.value === undefined ? {} : { value: o.value }),
        },
        need,
        widths: widthsOf(look),
        rules: x.via,
      });
  }
  /** 重ねた表示の外の操作や、時間の経過で閉じる、重ねた表示。 */
  function shutBy(
    { look, elem, effects, cause }: Operation,
    contexts: readonly Context[],
  ) {
    const after = afterOf(look, effects);
    if (!after.size) return [];
    const overs = [...places.values()].filter(isOver),
      touched = new Set(
        effects.flatMap((x) =>
          x.kind === "write" ? [`state ${x.state}`] : [],
        ),
      ),
      /** 同じ操作で開く、別の表示。開くなら、閉じたのではなく置き換わる。 */
      opens = overs.flatMap((x) =>
        x.spots
          .filter(
            (y) =>
              y.look === look &&
              y.elem &&
              [...readsOf(and(y.elem.when))].some((k) => touched.has(k)),
          )
          .map((y) => and([put(y.shown, after), not(y.shown)])),
      );
    return overs.flatMap((scene) =>
      scene.spots.flatMap(({ look: on, elem: over, shown }) => {
        const own = over && and(over.when);
        if (on !== look || !over || !own) return [];
        const around = chainOf(elem).includes(over);
        const written = effects.filter(
          (x) => x.kind === "write" && readsOf(own).has(`state ${x.state}`),
        );
        // 対話が開いている間、その下を押すことも、その下へ焦点を移すこともできない。
        if (
          !written.length ||
          (chainOf(over).some(
            (x) => x.role === "Dialog" && !chainOf(elem).includes(x),
          ) &&
            !/^(?:Drawing|Time|Response)$/.test(cause ?? "") &&
            !contexts.some((c) => c.places.some(isOver)))
        )
          return [];
        return contexts.flatMap((c) => {
          // いちばん内側の表示を閉じることは、操作そのものの移動として示している。
          if (around && c.places.findLast(isOver) === scene) return [];
          const known = [...c.known, shown],
            rest =
              can(known) &&
              restOf(known, and([not(put(shown, after)), ...opens.map(not)]));
          return rest
            ? [
                {
                  scene,
                  need: unique(tidy(c.known).map(say.text)),
                  to: "origin",
                  kind: "close" as const,
                  grade: gradeOf(rest, false),
                  when: said(rest),
                  lands: [],
                  focus: focusOf(effects),
                  via: unique(written.flatMap((x) => x.via)),
                  guarded: written.some((x) => x.guarded),
                  same: () => sameOf(known, rest, effects),
                },
              ]
            : [];
        });
      }),
    );
  }
  /** どの項目を選んでいても同じ操作は、項目を分ける前の場面から一度だけ示す。 */
  function grouped(found: readonly Result[]): readonly Result[] {
    const groups = new Map<string, Result[]>();
    for (const x of found) {
      const id = JSON.stringify([
          x.scene.scene.kind === "main" ? x.scene.scene.up : x.scene.scene.id,
          x.bare,
          x.list.map((v) => [v.by, plainly(v.list)]),
        ]),
        list = groups.get(id) ?? [];
      groups.set(id, list);
      list.push(x);
    }
    return [...groups.values()].flatMap((list) => {
      const one = must(list[0]),
        mains = new Set(list.map((x) => x.main)),
        parent = one.main && places.get(one.main.scene.up ?? "");
      return list.length > 1 &&
        parent &&
        !mains.has(undefined) &&
        mains.size ===
          [...places.values()].filter(
            (p) => p.scene.up === parent.scene.id && p.scene.kind === "main",
          ).length
        ? [
            {
              ...one,
              need: one.bare,
              scene: one.scene === one.main ? parent : one.scene,
            },
          ]
        : list;
    });
  }
  /** 置いた UI での続き。 */
  function continuedBy(
    request: Found["request"],
    look: Look,
  ): Pick<Move, "relay"> {
    if (!request) return {};
    const args = request.args.map((x) => marked(x, `（${nameOf(root.id)}）`)),
      relay = shells.flatMap(({ id, follow }) =>
        widthsOf(look)
          .flatMap((w) => follow(root.id, request.name, args, w))
          .map((x) => ({ ...x, ui: id })),
      );
    // 受け取る側があれば、移動が起きなくても、受け取ることを示す。
    return shells.length ? { relay: acrossWidths(relay) } : {};
  }
  /** 操作を、一つの場面にいるときの続きへ直す。 */
  function resultsOf(o: Operation, c: Context, label: string): Result {
    const { look, elem } = o,
      scene = must(c.places.at(-1)),
      message = scene.scene.kind === "message" ? scene.scene.id : undefined;
    /** 場面にいるだけで成り立つ条件は、操作の条件に数えない。 */
    const whole = new Known(
        scene.spots
          .filter((s) => s.look === look)
          .slice(0, 1)
          .map((s) => s.shown),
      ),
      main = c.places.findLast((p) => p.scene.kind === "main"),
      chosen = new Known(
        (main?.spots ?? []).filter((s) => s.look === look).map((s) => s.shown),
      ),
      needs = new Known(c.known).list.filter((t) => whole.truthOf(t) !== true),
      worded = (list: readonly Term[]) => unique(tidy(list).map(say.text)),
      need = worded(needs),
      bare = main
        ? worded(needs.filter((t) => chosen.truthOf(t) !== true))
        : need,
      of = {
        event: o.event,
        label,
        elem,
        press: isHandler(elem.props.onPress),
      };
    /** 出した操作ごとに違う続きは、分けて示す。 */
    const asked = message
      ? [...issuers].flatMap(([k, list]) => {
          const [state = "", kind] = k.split("\n");
          return kind === message &&
            o.effects.some((x) =>
              x.when.some((t) => readsOf(t).has(`state ${state}`)),
            )
            ? list
                .filter((x) => x.look === look)
                .map((x) => ({ ...x, state: `state ${state}` }))
            : [];
        })
      : [];
    if (!asked.length)
      return {
        scene,
        main,
        need,
        bare,
        list: [{ list: outcomesOf(look, o.effects, c.known, c, of) }],
      };
    const variants = asked.map(({ label: by, value, state }) => {
      const to = new Map([[state, value]]),
        set = (t: Term) => put(t, to);
      return {
        by,
        list: outcomesOf(
          look,
          o.effects.flatMap((x): Effect[] => {
            const when = x.when.map(set).filter((t) => truthOf(t) !== true);
            if (when.some((t) => truthOf(t) === false)) return [];
            return [
              x.kind === "write"
                ? { ...x, when, value: set(x.value) }
                : x.kind === "notice"
                  ? { ...x, when, args: x.args.map(set) }
                  : { ...x, when },
            ];
          }),
          c.known.map(set).filter((t) => truthOf(t) !== true),
          c,
          of,
          to,
        ),
      };
    });
    return {
      scene,
      main,
      need,
      bare,
      list:
        new Set(variants.map((x) => JSON.stringify(plainly(x.list)))).size < 2
          ? [{ list: must(variants[0]).list }]
          : variants,
    };
  }

  const moves = sameWays([...made.values()]);
  /** 外への要求の入口へ、直に移る操作の名前。一つに決まらなければ undefined。 */
  const askedAs = (id: string): string | undefined => {
    const names = unique(
      moves.flatMap((m) =>
        m.to === id && !m.by.cause && !m.by.value ? [m.by.label ?? ""] : [],
      ),
    );
    return names.length === 1 ? names[0] : undefined;
  };
  const asked = [...calls.keys()].map(askedAs);
  /** 入口の名前。操作の名前が決まらないか、ほかの入口と同じなら、要求と値で示す。 */
  const entryName = (id: string): string | undefined => {
    const call = calls.get(id),
      name = call === undefined ? undefined : askedAs(id);
    return name && asked.filter((x) => x === name).length < 2 ? name : call;
  };
  /** 操作の仕方（キー・ポインターなど）だけが違い、結果の同じ移動を、一つにまとめる。直に行う操作どうしは、別の操作なのでまとめない。 */
  function sameWays(list: readonly Made[]): readonly (Move & {
    rules: readonly string[];
  })[] {
    const groups = new Map<string, Made[]>();
    for (const m of list) {
      const id = JSON.stringify([
          m.from,
          m.to,
          m.kind,
          m.args,
          m.need,
          m.lands,
          m.guarded,
          m.answer,
          m.asked,
          m.relay,
        ]),
        group = groups.get(id) ?? [];
      groups.set(id, group);
      group.push(m);
    }
    /** 押した要素には、焦点がそのまま残る。同じ要素へ焦点を移すキーは、結果が同じになる。 */
    const alike = (a: Made, b: Made): boolean => {
      const ofs = [a, b].map((m) => {
        const { as, did } = m.same(),
          moved = did.some((x) => x.startsWith("focus "));
        return JSON.stringify([
          as,
          unique([...did, ...(moved ? [] : [`focus ${m.by.at}`])]).toSorted(),
        ]);
      });
      return ofs[0] === ofs[1];
    };
    const joined = new Map<Made, Means[]>(),
      gone = new Set<Made>();
    for (const group of groups.values()) {
      if (group.length < 2 || group.every((m) => !m.by.cause && !m.by.value))
        continue;
      const heads: Made[] = [];
      for (const m of [...group].sort(
        (a, b) => +!!a.by.cause - +!!b.by.cause,
      )) {
        const { cause, ...by } = m.by,
          head = heads.find(
            (h) =>
              (cause || (h.by.at === by.at && h.by.event === by.event)) &&
              m.widths.every((w) => h.widths.includes(w)) &&
              alike(h, m),
          );
        if (!head) {
          heads.push(m);
          continue;
        }
        gone.add(m);
        joined.set(head, [
          ...(joined.get(head) ?? []),
          { ...by, ...(cause ? { cause } : {}), when: m.when },
        ]);
      }
    }
    return list
      .filter((m) => !gone.has(m))
      .map((one) => {
        const { same: _, ...m } = one,
          also = joined.get(one);
        return also ? { ...m, also } : m;
      });
  }

  // 共通の規則
  const through = root.subject.asking?.through,
    rules: Rule[] = [];
  for (const [name, by] of using) {
    if (by.size < 2 && name !== through?.method) continue;
    const m = root.reading.method(name);
    if (!m) continue;
    const outcomes = new Map<string, Outcome>();
    for (const look of looks) {
      const effects = look.operator.enter(
        look.tree.root,
        name,
        m.params.map((p) => make("arg", p)),
        [],
      );
      for (const x of plainly(
        outcomesOf(look, effects, [], undefined, {
          event: name,
          label: undefined,
          elem: undefined,
          press: false,
        }),
      )) {
        const id = JSON.stringify({ ...x, focus: [] }),
          old = outcomes.get(id);
        outcomes.set(id, {
          ...x,
          widths: widest.filter(
            (w) => old?.widths.includes(w) || widthsOf(look).includes(w),
          ),
        });
      }
    }
    const spec = root.subject.methods?.[name] as { note?: string } | undefined;
    rules.push({
      id: ruleOf(root.id, name),
      name,
      ...(spec?.note ? { note: spec.note } : {}),
      params: m.params,
      ...(name === through?.method
        ? { guard: { pact: through.pact, asks: asksOf() } }
        : {}),
      outcomes: [...outcomes.values()],
    });
  }
  /** 離れる前の確認に対応する、置いた画面と、確認を出す条件。 */
  function asksOf(): NonNullable<Rule["guard"]>["asks"] {
    return unique(
      looks.flatMap((l) =>
        l.tree.all.flatMap((e) =>
          e.made && e.made.unit.kind !== "part" ? [e.made.unit] : [],
        ),
      ),
    ).flatMap((u) => {
      const { guard, space } = u.subject.asking ?? {};
      return guard
        ? [
            {
              view: u.id,
              message: `${space}.${guard.ask}`,
              when: tidy([u.reading.unsaved()]).map(say.text),
            },
          ]
        : [];
    });
  }
  const named = new Set(rules.map((r) => r.name)),
    viaIn = (list: readonly string[]) =>
      list.filter((x) => named.has(x)).map((x) => ruleOf(root.id, x));
  const linked = (x: Outcome): Outcome => ({ ...x, via: viaIn(x.via) });

  // 置く側での続き
  const followed = new Map<string, readonly Outcome[]>();
  const continued: Follow = (view, event, args, width) => {
    const look = looks.find((l) => l.width === width) ?? must(looks[0]),
      key = [view, event, look.width, ...args.map((x) => x.id)].join("\n"),
      known = followed.get(key);
    if (known) return known;
    const all = new Map<string, Outcome>();
    for (const s of places.get(view)?.spots ?? []) {
      const e = s.look === look ? s.elem : undefined,
        handler = e?.props[event];
      if (!e || !isHandler(handler)) continue;
      const when = conditionsOf(e);
      for (const c of contextsOf(e, when))
        for (const x of plainly(
          outcomesOf(
            look,
            look.operator.run(handler, args, c.known),
            c.known,
            c,
            { event, label: undefined, elem: e, press: false },
          ),
        ))
          all.set(JSON.stringify(x), {
            ...linked({ ...x, widths: widthsOf(look) }),
          });
    }
    const list = [...all.values()];
    followed.set(key, list);
    return list;
  };
  /** 公開の処理を外から呼ばれたとき。どの場面にいるかは、呼ぶ側からは分からない。 */
  const enter = ({ method, args, width }: Entry): readonly Outcome[] => {
    const look = looks.find((l) => l.width === width) ?? must(looks[0]);
    return plainly(
      outcomesOf(
        look,
        look.operator.enter(look.tree.root, method, args, []),
        [],
        undefined,
        { event: method, label: undefined, elem: undefined, press: false },
      ).filter((x) => !/^(?:ask|resume|section)$/.test(x.kind)),
    ).map((x) => linked({ ...x, widths: widest }));
  };
  /** 置いた画面の処理へ続く行き先を、中で開くものへ替える。開くものがなければ、移動にしない。 */
  const opened = <T extends Outcome>(
    list: readonly T[],
    inside: (to: string) => readonly Outcome[] | undefined,
  ): readonly T[] => {
    const all = new Map<string, T>(),
      /** 同じ操作で、同じ条件で起きること。 */
      wayOf = ({
        to: _to,
        kind: _kind,
        lands: _lands,
        via: _via,
        focus: _focus,
        widths: _widths,
        ...same
      }: T): string => JSON.stringify(same),
      /** 中の場面まで開くものがある画面。 */
      deeper = new Map<string, Set<Width>>();
    for (const x of list)
      for (const y of inside(x.to) ?? [undefined]) {
        const { widths, ...made }: T = y
            ? {
                ...x,
                to: y.to,
                kind: y.kind,
                grade: must(
                  grades[
                    Math.max(grades.indexOf(x.grade), grades.indexOf(y.grade))
                  ],
                ),
                when:
                  x.when.length && y.when.length
                    ? x.when.flatMap((a) =>
                        y.when.map((b) => unique([...a, ...b])),
                      )
                    : x.when.length
                      ? x.when
                      : y.when,
                lands: y.lands,
                via: unique([...x.via, ...y.via]),
              }
            : x,
          id = JSON.stringify(made),
          old = all.get(id)?.widths ?? [];
        if (y) {
          const k = `${x.to.split("!")[0]} ${wayOf({ ...x, when: made.when, grade: made.grade })}`,
            on = deeper.get(k) ?? new Set();
          deeper.set(k, on);
          for (const w of widths) on.add(w);
        }
        // 幅ごとに呼んで同じ結果になるものは、一つにする。
        all.set(id, {
          ...made,
          widths: widest.filter((w) => old.includes(w) || widths.includes(w)),
        } as unknown as T);
      }
    // 画面へ移って、その中の場面まで開くなら、着く所だけを示す。
    return [...all.values()].filter((x) => {
      const on = x.kind === "go" && deeper.get(`${x.to} ${wayOf(x)}`);
      return !on || !x.widths.every((w) => on.has(w));
    });
  };
  /** 置いた画面への、幅で変わる値。 */
  const handed = (view: string): ReadonlyMap<Width, Values> => {
    const [wide, narrow] = widest.map((w) =>
      places
        .get(view)
        ?.spots.filter((s) => s.look.width === w)
        .at(0),
    );
    if (!wide?.elem || !narrow?.elem) return new Map();
    const pair = Object.keys(wide.elem.props).flatMap((k) => {
      const a = reduce(must(wide.elem?.props[k])),
        b = narrow.elem?.props[k] && reduce(narrow.elem.props[k]);
      return a.op === "lit" && b?.op === "lit" && a !== b
        ? [[k, a, b] as const]
        : [];
    });
    return pair.length
      ? new Map([
          ["wide", new Map(pair.map(([k, a]) => [k, a]))],
          ["narrow", new Map(pair.map(([k, , b]) => [k, b]))],
        ])
      : new Map();
  };
  // 操作から着かない公開の処理も読み、読み取れなかった書き方を残らず示す。
  for (const k of Object.keys(root.subject.methods ?? {}))
    root.reading.method(k);
  for (const u of new Set(looks.flatMap((l) => [...l.tree.units()])))
    if (u === root || u.kind === "part")
      for (const x of u.reading.unread()) doubt(u.id, x);
  for (const x of cutOff()) doubt(root.id, x);
  return {
    id: root.id,
    entries,
    enter,
    flow: (inside) => ({
      id: root.id,
      kind: root.kind === "ui" ? "ui" : "screen",
      scenes: [...places.values()].map(({ scene, widths: w }) => ({
        ...scene,
        label: entryName(scene.id) ?? scene.label,
        widths: w.size ? widest.filter((x) => w.has(x)) : widest,
      })),
      moves: opened(
        moves.map(({ rules: _, ...m }) => ({
          ...m,
          via: viaIn(m.via),
          ...(m.relay ? { relay: opened(m.relay, inside) } : {}),
        })),
        inside,
      ),
      rules: rules.map((r) => ({
        ...r,
        outcomes: opened(r.outcomes.map(linked), inside),
      })),
      folded: [...overs].flatMap(([at, o]) =>
        o.folded
          ? [
              {
                at,
                label: labelOf(o.elem),
                widths: widest.filter((w) => o.widths.has(w)),
              },
            ]
          : [],
      ),
      merged,
      swaps: [...swaps.values()],
      unresolved: [...unresolved.values()],
    }),
    follow: continued,
    given: handed,
  };
}
