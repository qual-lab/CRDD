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
  samples: Readonly<
    Record<
      string,
      // alone は、置く側を含まない見本。
      readonly { name: string; path: string; alone?: true }[]
    >
  >;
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
        owner =
          s && !["outside", "entry", "unknown"].includes(s.kind)
            ? viewOf(as.to)
            : undefined,
        // 開いた重ねた表示の中に別の画面があれば、利用者はその画面に着く。
        to = owner && (as.lands.map(viewOf).find((x) => x !== owner) ?? owner);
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
    families: familiesOf(
      book.flows.filter((f) => f.kind === "ui").map((f) => f.id),
      views,
      passages,
    ),
    /** 規則を通る操作。 */
    uses: (rule: string): readonly Item[] => uses.get(rule) ?? [],
    /** UI の操作のうち、共通の規則で行き先が決まるもの。 */
    shared: (m: Item): boolean => m.flow.kind === "ui" && m.via.length > 0,
  };
}
/** 関わりの深い画面の集まり。root は、枠から直接移る画面か、ほかの画面から移らない画面。 */
export type Family = {
  root: string;
  /** 枠の操作から直接移れるか。 */
  direct: boolean;
  members: readonly string[];
  /** 集まりを作った移動。移動元と移動先。 */
  steps: readonly (readonly [string, string])[];
};
/** 枠の操作から直接移る画面を起点に、画面の間の移動を近い順にたどって集める。名前や ID の形では決めない。 */
function familiesOf(
  frames: readonly string[],
  views: readonly string[],
  passages: readonly Passage[],
): readonly Family[] {
  const goes = new Map<string, Set<string>>(),
    next = new Map<string, Set<string>>(),
    put = (to: Map<string, Set<string>>, k: string, v: string) =>
      to.set(k, (to.get(k) ?? new Set()).add(v));
  for (const { from, to, item } of passages)
    if (!frames.includes(from)) put(next, from, to);
    else if (item.from === from)
      put(goes, [item.by.at, item.by.value, item.through?.at].join("\n"), to);
  const placed = new Set<string>(frames),
    families: {
      root: string;
      direct: boolean;
      members: string[];
      steps: [string, string][];
    }[] = [],
    grow = (roots: readonly string[], direct: boolean) => {
      const queue = roots
        .filter((x) => !placed.has(x))
        .map((root) => {
          placed.add(root);
          const family = {
            root,
            direct,
            members: [root],
            steps: [] as [string, string][],
          };
          families.push(family);
          return { id: root, family };
        });
      for (const { id, family } of queue)
        for (const to of next.get(id) ?? [])
          if (!placed.has(to)) {
            placed.add(to);
            family.members.push(to);
            family.steps.push([id, to]);
            queue.push({ id: to, family });
          }
    },
    // 行き先が一つに決まる操作だけを、直接移る操作と見る。確認などで分かれるものは含めない。
    direct = new Set(
      [...goes.values()].flatMap((to) => (to.size === 1 ? [...to] : [])),
    );
  grow(
    views.filter((v) => direct.has(v)),
    true,
  );
  const reached = new Set([...next.values()].flatMap((to) => [...to])),
    rest = () => views.filter((v) => !placed.has(v));
  grow(
    rest().filter((v) => !reached.has(v)),
    false,
  );
  // 互いにだけ移り合う画面。
  for (let [first] = rest(); first; [first] = rest()) grow([first], false);
  return families;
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
