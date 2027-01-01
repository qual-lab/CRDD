/**
 * 画面遷移と Message の一覧の材料。
 *
 * @responsibility 定義から求めた場面・移動に、辞書の文、定義書・見本の場所、Message の宣言を結び付ける。描画を読み込まず、製品・画面・部品の名前では分けない。
 * @trace ARCH-000003
 */
import type { Definition } from "../contracts/attributes.ts";
import { headOf, type Message } from "../contracts/messages.ts";
import { must } from "../contracts/must.ts";
import { specOf } from "../contracts/shape.ts";
import {
  fillString,
  isStr,
  resolveString,
  type StringBook,
  type Strings,
} from "../contracts/strings.ts";
import {
  type Flow,
  type Outcome,
  partName,
  type Scene,
} from "../flow/model.ts";
import { type Extracted, flowOf, type Say, shownIn } from "../flow/scenes.ts";
import {
  forget,
  hole,
  keysOf,
  placedIn,
  reduce,
  remade,
  type Term,
  textOf,
} from "../flow/term.ts";
import { unitsOf } from "../flow/units.ts";
import type { Product } from "../registry/collect.ts";
import type { Usage } from "../registry/usage.ts";

/** 一つの Message の一覧の行。 */
type MessageRow = {
  kind: string;
  owner: string;
  key: string;
  note?: string;
  /** 応答するまで、ほかの操作を止めるか。 */
  modal: boolean;
  priority: string;
  level: number;
  duration?: number;
  /** 表示に使う部品。 */
  of: string;
  /** 見せる場所。 */
  places: readonly { view: string; at: string; common: boolean }[];
  args: readonly { name: string; type: string }[];
  events: readonly { name: string; note?: string }[];
  strings: readonly { id: string; text: string }[];
};
/** 場面と、その場面にいる間ずっと要る条件。 */
export type ShownScene = Scene & { need: readonly string[] };
export type Shown = Omit<Flow, "scenes"> & { scenes: readonly ShownScene[] };
export type FlowBook = {
  flows: readonly Shown[];
  messages: readonly MessageRow[];
  /** 画面ごとの、条件に出てくる名前の意味。 */
  terms: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** 文の中の「〔式N〕」が指す文。 */
  parts: Readonly<Record<string, string>>;
  /** 画面ごとの、定義書が挙げる上流の定義。 */
  basis: Readonly<Record<string, readonly string[]>>;
};
/** 実行時に決まる値の名前。計算の途中は飛ばし、元の値の名前を使う。 */
const namings = new WeakMap<Term, string>();
function naming(t: Term): string {
  let made = namings.get(t);
  if (made === undefined) {
    made = namingOf(t);
    namings.set(t, made);
  }
  return made;
}
function namingOf(t: Term): string {
  const [from] = t.of,
    of = from ? naming(from) : "";
  switch (t.op) {
    case "get":
    case "state":
    case "prop":
    case "arg":
      return t.name.slice(t.name.lastIndexOf(".") + 1);
    case "member": {
      const name = t.name.replace(/^\?/, "");
      return of ? `${of}.${name}` : name;
    }
    case "item":
      return of ? `${of} の一件` : "一件";
    // 並びの処理（filter・slice など）は、もとの並びの名前で示す。
    case "call":
      return from?.op === "member" && from.of[0] ? naming(from.of[0]) : "";
    case "index":
      return of;
    // 場合で分かれる値は、名前の分かる最初の枝で示す。
    case "choose":
    case "fallback":
      return (
        t.of
          .slice(t.op === "choose" ? 1 : 0)
          .map(naming)
          .find(Boolean) ?? ""
      );
    default:
      return "";
  }
}
/** 途中を省いても、読む人が失うもののない式。 */
const simple = /^(?:member|index|not|and|or|fallback|choose|binary|present)$/;
/** これより長い部分は、名前を付けて一度だけ書く。 */
const long = 60;
/** 名前として見せる文の長さの上限。 */
const longest = 400;
/** 続けて並ぶ値の名前を、一つにまとめる。 */
const folded = (label: string): string =>
  label.replace(/〔[^〕]*〕(?:\s*〔[^〕]*〕)+/g, (run) => {
    const names = [...run.matchAll(/〔([^〕]*)〕/g)].map((m) => m[1]);
    return `〔${[...new Set(names)].join("・")}〕`;
  });
/** 文言と値を、利用者が読む文へ直す。 */
export function sayer(
  strings: StringBook,
  at: { brand: string; locale: string },
): Say & { parts: readonly string[] } {
  const labels = new Map<Term, string>(),
    label = (t: Term): string => {
      const x = reduce(t);
      let made = labels.get(x);
      if (made === undefined) {
        made = labelOf(x);
        if (made.length > longest) made = `${made.slice(0, longest)}…`;
        labels.set(x, made);
      }
      return made;
    },
    /** 場合で分かれる値の、場合ごとの名前。入れ子のまま文にすると、段ごとに長さが倍になる。 */
    namesIn = (t: Term): readonly string[] => {
      const all = new Set([reduce(t)]),
        names = new Set<string>();
      for (const x of all)
        if (x.op === "choose")
          for (const y of x.of.slice(1)) all.add(reduce(y));
        else if (x.op === "fallback" || x.op === "or")
          for (const y of x.of) all.add(reduce(y));
        else names.add(label(x));
      return [...names].filter(Boolean);
    },
    labelOf = (x: Term): string => {
      switch (x.op) {
        case "lit":
          return x.value === undefined ? "" : String(x.value);
        case "string": {
          const params = x.of[0] && reduce(x.of[0]);
          return fillString(
            resolveString(strings, at, x.name).text,
            params?.op === "object"
              ? Object.fromEntries(
                  keysOf(params).map((k, i) => [k, label(must(params.of[i]))]),
                )
              : {},
            at.locale,
          );
        }
        case "text":
          return x.name
            .split(hole)
            .map((part, i) => part + (x.of[i] ? label(must(x.of[i])) : ""))
            .join("");
        case "choose":
        case "fallback":
        case "or":
          return namesIn(x).join("・");
        default: {
          const name = naming(x);
          return name ? `〔${name}〕` : "〔計算した値〕";
        }
      }
    },
    named = (t: Term): string | undefined =>
      t.op === "string"
        ? `「${label(t)}」`
        : t.op === "state"
          ? naming(t)
          : placedIn(t)
            ? `「${placedIn(t)?.name}」が置かれている`
            : undefined;
  const plains = new Map<Term, Term>(),
    /** 値の取り出しと条件を、分かる所まで簡単にする。名前の付いた値と計算は、名前のまま残す。 */
    plain = (t: Term): Term => {
      const known = plains.get(t);
      if (known) return known;
      const x = simple.test(t.op) ? reduce(t) : t,
        of = x.of.map(plain),
        made = of.every((y, i) => y === x.of[i]) ? x : remade(x, of);
      plains.set(t, made);
      return made;
    };
  const texts = new Map<Term, string>(),
    parts: string[] = [],
    numbers = new Map<string, number>(),
    /** 長い部分を名前に替えた文。どの部分も省かないので、別の条件が同じ文にならない。 */
    full = (x: Term): string => {
      const made =
        texts.get(x) ??
        textOf(x, (y) => named(y) ?? (y === x ? undefined : part(y))).replace(
          /\((〔式\d+〕)\)/g,
          "$1",
        );
      texts.set(x, made);
      return made;
    },
    part = (x: Term): string => {
      const made = full(x);
      if (made.length <= long) return made;
      const n = numbers.get(made) ?? parts.push(made);
      numbers.set(made, n);
      return `〔式${n}〕`;
    };
  return { label, text: (t) => full(plain(reduce(t))), parts };
}
/** 値の中の文言。 */
function stringsIn(v: unknown, found = new Set<string>()): ReadonlySet<string> {
  if (isStr(v)) found.add(v.id);
  if (v && typeof v === "object")
    for (const x of Object.values(v)) stringsIn(x, found);
  return found;
}
/** 図に出す形。場面の中のどの操作にも付く条件は、操作ではなく場面の条件にする。 */
function presented(f: Flow): Shown {
  const shared = new Map<string, readonly string[]>();
  for (const { id } of f.scenes) {
    const from = f.moves.filter((m) => m.from === id),
      [first] = from;
    if (first && new Set(from.map((m) => m.by.at)).size > 1)
      shared.set(
        id,
        first.need.filter((x) => from.every((m) => m.need.includes(x))),
      );
  }
  const by = <T extends { label: string }>(x: T): T => ({
    ...x,
    label: folded(x.label),
  });
  return {
    ...f,
    scenes: f.scenes.map((s) => ({
      ...s,
      label: folded(s.label),
      need: shared.get(s.id) ?? [],
    })),
    moves: f.moves.map((m) => ({
      ...m,
      by: by(m.by),
      ...(m.through ? { through: by(m.through) } : {}),
      need: m.need.filter((x) => !shared.get(m.from)?.includes(x)),
    })),
  };
}
/** 遷移を求めるのに読むもの。 */
export type Reading = {
  product: Product;
  definitions: readonly Definition[];
  usage: Usage;
  strings: Strings;
};
/** 画面を一つ読み終えるたびに受け取る。かかった量の計測に使う。 */
export type Seen = (found: { flow: Flow; seconds: number }) => void;
function viewsIn({ product, definitions, usage, strings }: Reading) {
  const { units, views } = unitsOf(product, definitions, usage.plans),
    names = new Map(
      usage.views.map((v) => [v.id, v.name.replace(v.id, "").trim()]),
    ),
    all = views().filter((v) => names.has(v.id));
  return {
    units,
    all,
    uis: all.filter((v) => v.kind === "ui"),
    screens: all.filter((v) => v.kind === "screen"),
    say: sayer(strings, {
      brand: must(Object.keys(strings.locales)[0]),
      locale: strings.defaultLocale,
    }),
    name: (id: string) => names.get(id) ?? id,
    shown: shownIn(
      product.messages,
      (id) => product.screens.find((s) => s.id === id)?.ui,
    ),
  };
}
/** 枠を先に読み、置いた画面の要求を、枠での続きへ結ぶ。 */
export function flowBook(from: Reading, seen: Seen = () => {}): FlowBook {
  const { product, usage, strings } = from,
    { units, uis, screens, all, shown, say, name } = viewsIn(from),
    brand = must(Object.keys(strings.locales)[0]),
    shells: Extracted[] = [],
    seconds: number[] = [];
  let found: Flow[] = [];
  try {
    const read = [...uis, ...screens].map((v) => {
      const start = performance.now(),
        x = flowOf(v, units, shown, say, name, shells);
      if (v.kind === "ui") shells.push(x);
      seconds.push((performance.now() - start) / 1000);
      return x;
    });
    const by = new Map(read.map((x) => [x.id, x])),
      entries = new Map(read.flatMap((x) => [...x.entries])),
      opened = new Map<string, readonly Outcome[]>(),
      inside = (to: string): readonly Outcome[] | undefined => {
        const x = entries.get(to);
        if (x && !opened.has(to)) opened.set(to, must(by.get(x.view)).enter(x));
        return opened.get(to);
      };
    found = read.map((x) => x.flow(inside));
    found.forEach((flow, i) => {
      seen({ flow, seconds: must(seconds[i]) });
    });
  } finally {
    forget();
  }
  const flows = found.map(presented);
  const messages = product.messages.map((m: Message): MessageRow => {
    const { spec } = m,
      c = spec.composition,
      placed = shown.filter(
        (x) => x.message === m && (!spec.common || x.on !== m.owner),
      );
    return {
      kind: m.kind,
      owner: m.owner,
      key: spec.key,
      ...(spec.note ? { note: spec.note } : {}),
      modal: m.modal,
      priority: spec.priority,
      level: spec.level ?? 0,
      ...(spec.duration === undefined ? {} : { duration: spec.duration }),
      of: headOf(m).of,
      places: placed.map(({ on, prefix }) => ({
        view: on,
        at: headOf(m, prefix).id,
        common: !!spec.common,
      })),
      args: Object.entries(spec.args ?? {}).map(([k, t]) => ({
        name: k,
        type: typeof t === "string" ? t : JSON.stringify(t),
      })),
      events: Object.entries(spec.events).map(([k, e]) => ({
        name: k,
        ...(e.note ? { note: e.note } : {}),
      })),
      strings: [...stringsIn(c)].map((id) => ({
        id,
        text: resolveString(
          strings,
          { brand, locale: strings.defaultLocale },
          id,
        ).text,
      })),
    };
  });
  const parts: Record<string, string> = {},
    /** 文から指された式を、その中で指すものまで集める。 */
    pointed = (text: string, met = new Set<string>()): ReadonlySet<string> => {
      for (const [, n = ""] of text.matchAll(partName)) {
        if (met.has(n)) continue;
        met.add(n);
        parts[n] = must(say.parts[Number(n) - 1]);
        pointed(parts[n], met);
      }
      return met;
    };
  pointed(JSON.stringify(flows));
  const terms = Object.fromEntries(
    flows.map((f) => {
      const { subject, reading } = must(all.find((v) => v.id === f.id)),
        own = JSON.stringify([
          f.moves.map((m) => [m.need, m.when]),
          f.swaps.map((x) => x.on),
        ]),
        text = [own, ...[...pointed(own)].map((n) => parts[n])].join("\n"),
        notes = Object.entries({
          ...subject.inputs,
          ...subject.states,
          ...subject.computed,
        }).flatMap(([k, x]) => {
          const note =
            typeof x === "function"
              ? reading.noteOf(k)
              : x && typeof x === "object" && "note" in x
                ? x.note
                : specOf(x as Parameters<typeof specOf>[0]).note;
          return note && new RegExp(`(?<![\\w.])${k}(?!\\w)`).test(text)
            ? [[k, String(note)] as const]
            : [];
        });
      return [f.id, Object.fromEntries(notes)];
    }),
  );
  const basis = Object.fromEntries(
    usage.screens.map((s) => [
      s.id,
      [
        ...new Set(
          JSON.stringify(s.document.chapters).match(
            /\b(?:IA|UX|UC|JRN|BHV|SPEC)-\d{6}\b/g,
          ),
        ),
      ].sort(),
    ]),
  );
  return { flows, messages, terms, parts, basis };
}
