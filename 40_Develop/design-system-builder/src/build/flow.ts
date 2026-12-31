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
import { type Explored, explore } from "../flow/explore.ts";
import {
  type Flow,
  flowOf,
  relayed,
  type Scene,
  shownIn,
  widthsFrom,
} from "../flow/scenes.ts";
import { unitsOf } from "../flow/units.ts";
import { textOf, type V } from "../flow/value.ts";
import type { Product } from "../registry/collect.ts";
import type { Usage } from "../registry/usage.ts";

/** 一つの Message の一覧の行。 */
export type MessageRow = {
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
  /** 画面ごとの、定義書が挙げる上流の定義。 */
  basis: Readonly<Record<string, readonly string[]>>;
};
/** 実行時の値は、値の名前を〔〕で示す。文と取り違えない。 */
function plain(part: string): string {
  const quoted = /^"(.*)"$/s.exec(part);
  if (quoted) return quoted[1] ?? "";
  if (/^[{[]/.test(part)) return part;
  const row = /([\w.]+(?:\(…\))?[\w.]*) の一件/.exec(part);
  if (row) return `〔${row[1]} の一件〕`;
  const value = /^\(?([A-Za-z_]\w*(?:\.\w+)*)(?![\w(])/.exec(part);
  return value ? `〔${value[1]}〕` : part;
}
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
): (v: V) => string {
  const of = (id: string) => resolveString(strings, at, id).text,
    say = (v: V): string => {
      if (isStr(v))
        return fillString(
          of(v.id),
          Object.fromEntries(
            Object.entries(v.params ?? {}).map(([k, x]) => [k, say(x)]),
          ),
          at.locale,
        );
      if (typeof v === "string") return v;
      const text = textOf(v, true).replace(
        /文言 ([A-Z][A-Za-z0-9]*(?:\.[A-Z][A-Za-z0-9]*)+)/g,
        (whole, id: string) =>
          Object.hasOwn(strings.entries, id) ? of(id) : whole,
      );
      return text.split(" ＋ ").map(plain).join("");
    };
  return say;
}
/** 値の中の文言。 */
function stringsIn(v: unknown, found = new Set<string>()): ReadonlySet<string> {
  if (isStr(v)) found.add(v.id);
  if (v && typeof v === "object")
    for (const x of Object.values(v)) stringsIn(x, found);
  return found;
}
const short = (x: string) => (x.length > 90 ? `${x.slice(0, 88)}…` : x);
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
      need: (shared.get(s.id) ?? []).map(short),
    })),
    moves: f.moves.map((m) => ({
      ...m,
      by: by(m.by),
      ...(m.through ? { through: by(m.through) } : {}),
      need: m.need.filter((x) => !shared.get(m.from)?.includes(x)).map(short),
      when: m.when.map((t) => t.map(short)),
      ...(m.args ? { args: m.args.map(short) } : {}),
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
/** 画面を一つ調べ終えるたびに受け取る。かかった量の計測に使う。 */
type Seen = (found: Explored) => void;
/** UI の遷移と、置いた画面へ渡す値のうち、幅を表すもの。 */
export type Shell = {
  flow: Flow;
  widths: ReadonlyMap<string, ReturnType<typeof widthsFrom>>;
};
function viewsIn({ product, definitions, usage, strings }: Reading) {
  const { units, views } = unitsOf(product, definitions),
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
/** UI の共通の枠の遷移。 */
export function shellsOf(from: Reading, seen: Seen = () => {}): Shell[] {
  const { units, uis, screens, shown, say, name } = viewsIn(from);
  return uis.map((v) => {
    const explored = explore(v, units, true);
    seen(explored);
    // たどった姿は大きい。後で使う幅だけを取り出し、姿は残さない。
    return {
      flow: flowOf(explored, shown, say, name),
      widths: new Map(screens.map((x) => [x.id, widthsFrom(explored, x.id)])),
    };
  });
}
/** 画面ごとの探索。共通の枠の結果を待たずに調べられる。 */
export function exploredScreens(
  from: Reading,
  seen: Seen = () => {},
): Explored[] {
  const { units, screens } = viewsIn(from);
  return screens.map((v) => {
    const explored = explore(v, units, false);
    seen(explored);
    return explored;
  });
}
export function flowBook(from: Reading, seen: Seen = () => {}): FlowBook {
  return bookOf(from, shellsOf(from, seen), exploredScreens(from, seen));
}
/** 枠と画面の結果を結び、図に出す形にする。 */
export function bookOf(
  from: Reading,
  shells: readonly Shell[],
  screens: readonly Explored[],
): FlowBook {
  const { product, usage, strings } = from,
    { all, shown, say, name } = viewsIn(from),
    brand = must(Object.keys(strings.locales)[0]),
    flows = [
      ...shells.map((x) => x.flow),
      ...screens.map((explored) => {
        const { id } = explored.root,
          widths = new Map(shells.flatMap((x) => [...must(x.widths.get(id))]));
        return shells.reduce(
          (f, x) => relayed(f, x.flow),
          flowOf(explored, shown, say, name, widths),
        );
      }),
    ].map(presented);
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
  const terms = Object.fromEntries(
    flows.map((f) => {
      const { subject } = must(all.find((v) => v.id === f.id)),
        text = JSON.stringify(f.moves.map((m) => [m.need, m.when])),
        notes = Object.entries({
          ...subject.inputs,
          ...subject.states,
          ...subject.computed,
        }).flatMap(([k, x]) => {
          const note =
            x && typeof x === "object" && "note" in x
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
  return { flows, messages, terms, basis };
}
