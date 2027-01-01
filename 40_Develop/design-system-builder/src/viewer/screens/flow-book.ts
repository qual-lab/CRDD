/**
 * 画面遷移のページが読む、場面と移動の索引。
 *
 * @responsibility 書き出した記録から、場面の内外・移動の起点と行き先の画面・規則を使う操作を引けるようにする。表示の状態と描画は持たない。
 * @trace ARCH-000003
 */
import type { FlowBook, Shown, ShownScene } from "../../build/flow.ts";
import { must } from "../../contracts/must.ts";
import {
  type Grade,
  type Move,
  type Outcome,
  partName,
  type Rule,
} from "../../flow/model.ts";

export type FlowPage = FlowBook & {
  names: Readonly<Record<string, string>>;
  /** 定義書のページ。 */
  pages: Readonly<Record<string, string>>;
  /** 見本を開く所。 */
  samples: Readonly<Record<string, readonly { name: string; path: string }[]>>;
};
export type Placed = ShownScene & { flow: Shown };
export type Item = Move & { flow: Shown; id: string };
/** 画面から別の画面への移動。relay は、置く側での続き。 */
export type Passage = { from: string; to: string; item: Item; as: Outcome };
export type Index = ReturnType<typeof indexOf>;

export function indexOf(book: FlowPage) {
  const scenes = new Map<string, Placed>(),
    rules = new Map<string, Rule & { flow: Shown }>();
  // 画面そのものは、置いた UI の側と画面の側の両方に出る。画面の側の記録を使う。
  for (const f of book.flows) {
    for (const s of f.scenes)
      if (!scenes.has(s.id) || (s.id === f.id && f.kind === "screen")) {
        const { up } = scenes.get(s.id) ?? s;
        scenes.set(s.id, { ...s, ...(up ? { up } : {}), flow: f });
      }
    for (const r of f.rules) rules.set(r.id, { ...r, flow: f });
  }
  const moves: readonly Item[] = book.flows.flatMap((f) =>
      f.moves.map((m, i) => ({ ...m, flow: f, id: `${f.id}-${i}` })),
    ),
    label = (id: string) =>
      id === "origin"
        ? "元の場面"
        : (book.names[id] ??
          scenes.get(id)?.label ??
          (rules.has(id) ? `規則 ${must(rules.get(id)).name}` : id)),
    parentOf = (id: string): string | undefined => {
      const up = scenes.get(id)?.up;
      return up && scenes.has(up) ? up : undefined;
    },
    trail = (id: string): readonly string[] => {
      const up = parentOf(id);
      return up ? [...trail(up), id] : [id];
    },
    /** 場面を持つ画面。 */
    viewOf = (id: string): string | undefined =>
      trail(id).findLast((x) => scenes.get(x)?.kind === "view") ??
      scenes.get(id)?.flow.id,
    views = book.flows.map((f) => f.id);
  const passages: readonly Passage[] = moves.flatMap((item) => {
    const seen = new Set<string>();
    return [item, ...(item.relay ?? [])].flatMap((as): readonly Passage[] => {
      const s = scenes.get(as.to),
        to =
          s &&
          !["outside", "entry", "unknown"].includes(s.kind) &&
          viewOf(as.to);
      if (!to || to === item.flow.id || seen.has(to)) return [];
      seen.add(to);
      return [{ from: item.flow.id, to, item, as }];
    });
  });
  const uses = new Map<string, Item[]>();
  for (const m of moves)
    for (const id of new Set([m, ...(m.relay ?? [])].flatMap((x) => x.via)))
      uses.set(id, [...(uses.get(id) ?? []), m]);
  /** 文と、その中の「〔式N〕」が指す部分。どの部分も一度だけ並べる。 */
  const spelled = (texts: readonly string[]): readonly string[] => {
    const met = new Set<string>(texts);
    for (const text of met)
      for (const [, n = ""] of text.matchAll(partName))
        met.add(book.parts[n] ?? "");
    return [...met];
  };
  return {
    book,
    spelled,
    scenes,
    rules,
    moves,
    label,
    parentOf,
    trail,
    viewOf,
    views,
    passages,
    /** 規則を通る操作。 */
    uses: (rule: string): readonly Item[] => uses.get(rule) ?? [],
    /** UI の操作のうち、共通の規則で行き先が決まるもの。 */
    shared: (m: Item): boolean => m.flow.kind === "ui" && m.via.length > 0,
  };
}
/** 分かり方の区分。色だけで分けず、名前と線の形を添える。 */
export const grades: Readonly<Record<Grade, string>> = {
  certain: "確定",
  conditional: "条件付き",
  candidate: "候補",
  outside: "外部決定",
  unresolved: "未解決",
};
/** 同じ操作で行き先が分かれるものを、一つに集める。 */
export function operations(
  items: readonly Item[],
): readonly (readonly Item[])[] {
  const by = new Map<string, Item[]>();
  for (const m of items) {
    const key = [
        m.from,
        m.by.at,
        m.by.event,
        m.by.value,
        m.by.label,
        m.through?.at,
        m.asked,
      ].join("\n"),
      list = by.get(key) ?? [];
    by.set(key, list);
    list.push(m);
  }
  return [...by.values()];
}
