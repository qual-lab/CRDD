/**
 * 画面遷移を、共通のキャンバスに置く図へ変える。
 *
 * @responsibility 全体・画面の間・共通の制御・画面の中の、どのまとまりに何を置き、どの移動を一本の線にまとめるかを決める。まとめた元の移動を、線ごとに返す。位置と描画は持たない。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";
import { beyond, type Grade, overlaid, type Scene } from "../../flow/model.ts";
import type {
  Drawing,
  Item as Card,
  Link,
  Mark,
  Section,
} from "../canvas/board.ts";
import type { Preview } from "../canvas/stills.ts";
import {
  grades,
  type Index,
  type Item,
  operations,
  type Passage,
} from "./flow-book.ts";
import { kinds } from "./flow-entry.ts";

/** いま示す範囲。 */
export type Scope = {
  /** 絞り込みに残った移動。 */
  moves: readonly Item[];
  /** 絞り込みに残った、画面の間の移動。 */
  passages: readonly Passage[];
  /** 絞り込みに残った、規則を通る操作。 */
  uses: (rule: string) => readonly Item[];
  view: string;
  fits: (x: Pick<Scene, "widths">) => boolean;
  /** 重ねた表示・外への要求を示すか。 */
  kinds: (x: Pick<Scene, "kind">) => boolean;
  /** 言葉での絞り込みに合う画面か。 */
  matches: (view: string) => boolean;
  /** 画面の見本。 */
  preview: (view: string) => Preview | undefined;
};
/** 図と、線ごとの元の移動。 */
export type Drawn = {
  drawing: Drawing;
  behind: ReadonlyMap<string, readonly Item[]>;
};
export const count = (items: readonly Item[]): number =>
  operations(items).length;
/** いちばん確かな区分。線の形に使う。 */
export const best = (list: readonly { grade: Grade }[]): Grade =>
  must(
    (Object.keys(grades) as Grade[]).find((g) =>
      list.some((x) => x.grade === g),
    ) ?? "unresolved",
  );
const marksOf = (list: readonly { grade: Grade }[]): readonly Mark[] =>
  (Object.keys(grades) as Grade[]).flatMap((g) => {
    const n = list.filter((x) => x.grade === g).length;
    return n ? [{ text: `${grades[g]} ${n}`, kind: g }] : [];
  });
/** 線の端と端の間に挟む字。ID には現れない。 */
const between = " → ";
export const controlOf = (owner: string): string => `control ${owner}`;

export function drawings(index: Index) {
  const { scenes, label, views, rules, viewOf, parentOf, families } = index,
    frames = index.book.flows.filter((f) => f.kind === "ui").map((f) => f.id);
  /** 同じ端の移動を、一本の線にまとめる。 */
  function wires() {
    const links: Link[] = [],
      behind = new Map<string, readonly Item[]>();
    return {
      links,
      behind,
      add(
        from: string,
        to: string,
        list: readonly { item: Item; grade: Grade }[],
        main: boolean,
        title?: string,
      ) {
        const items = [...new Set(list.map((x) => x.item))],
          names = [...new Set(items.map((m) => m.by.label))],
          when = items
            .flatMap((m) => m.when)
            .map((t) => t.join("　かつ　"))
            .filter(Boolean),
          id = `${from}${between}${to}`;
        links.push({
          id,
          from,
          to,
          main,
          kind: best(list),
          label:
            title ??
            names.slice(0, 2).join("、") +
              (names.length > 2 ? ` ほか ${names.length - 2}` : ""),
          marks: marksOf(list),
          ...(when.length
            ? {
                note: `条件：${must(when[0]).slice(0, 90)}${when.length > 1 ? " ほか" : ""}`,
              }
            : {}),
        });
        behind.set(id, items);
      },
    };
  }
  const gathered = <T>(
    list: readonly T[],
    key: (x: T) => string,
  ): ReadonlyMap<string, readonly T[]> => {
    const by = new Map<string, T[]>();
    for (const x of list) by.set(key(x), [...(by.get(key(x)) ?? []), x]);
    return by;
  };
  /** 画面の札。 */
  function screen(
    id: string,
    s: Scope,
    { note = "", seen = true }: { note?: string; seen?: boolean } = {},
  ): Card {
    const { flow } = must(scenes.get(id)),
      preview = seen && s.preview(id);
    return {
      id,
      label: label(id),
      note: note ? `${id}　${note}` : id,
      kind: "screen",
      quiet: !s.matches(id),
      marks: [
        ...(flow.unresolved.length
          ? [
              {
                text: `読み取れない所 ${flow.unresolved.length}`,
                kind: "unresolved",
              },
            ]
          : []),
        ...marksOf(s.moves.filter((m) => m.flow.id === id)),
      ],
      ...(preview ? { preview } : {}),
    };
  }
  /** 画面を、移動の近さでまとめる。全体と画面の間で、同じ位置に置く。 */
  function screens(s: Scope): readonly Section[] {
    const many = families.filter((f) => f.members.length > 1),
      alone = (direct: boolean) =>
        families
          .filter((f) => f.members.length === 1 && f.direct === direct)
          .map((f) => screen(f.root, s));
    return [
      {
        id: "frame",
        label: "共通の枠",
        items: frames.map((id) => screen(id, s)),
      },
      {
        id: "direct",
        label: "枠の操作から移る画面",
        items: alone(true),
      },
      ...many.map((f) => ({
        id: `family ${f.root}`,
        label: `${label(f.root)}と、続く画面`,
        items: f.members.map((id) => screen(id, s)),
      })),
      {
        id: "apart",
        label: "状態や案内から開く画面",
        note: "ほかの画面の操作からは移らない",
        items: alone(false),
      },
    ];
  }
  const sectionOf = (sections: readonly Section[], id: string) =>
    must(sections.find((x) => x.items.some((y) => y.id === id))).id;
  /** 枠の操作から移る画面を、まとまりへの一本にする。 */
  function entrances(
    w: ReturnType<typeof wires>,
    sections: readonly Section[],
    s: Scope,
    main: boolean,
  ) {
    const shared = s.passages.filter((p) => frames.includes(p.from));
    for (const [key, list] of gathered(
      shared,
      (p) => `${p.from}\n${sectionOf(sections, p.to)}`,
    )) {
      const [from = "", to = ""] = key.split("\n"),
        all = list.map((p) => ({ item: p.item, grade: p.as.grade }));
      if (sectionOf(sections, from) !== to)
        w.add(
          from,
          to,
          all,
          main,
          `枠の ${count(list.map((p) => p.item))} 件の操作`,
        );
    }
  }
  /** 全体：製品の構成と、主な導線。 */
  function whole(s: Scope): Drawn {
    const w = wires(),
      sections = screens(s),
      steps = families.flatMap((f) => f.steps);
    entrances(w, sections, s, true);
    for (const [from, to] of steps) {
      const list = s.passages.filter((p) => p.from === from && p.to === to);
      if (list.length)
        w.add(
          from,
          to,
          list.map((p) => ({ item: p.item, grade: p.as.grade })),
          true,
        );
    }
    return {
      drawing: {
        key: "whole",
        label: "製品の全体",
        sections,
        links: w.links,
      },
      behind: w.behind,
    };
  }
  /** 画面の間：個別の移動をすべて示し、枠の共通の操作は、選んだときに示す。 */
  function passing(s: Scope): Drawn {
    const w = wires(),
      sections = screens(s);
    for (const [, list] of gathered(
      s.passages.filter((p) => !frames.includes(p.from)),
      (p) => `${p.from}\n${p.to}`,
    )) {
      const { from, to } = must(list[0]);
      w.add(
        from,
        to,
        list.map((p) => ({ item: p.item, grade: p.as.grade })),
        true,
      );
    }
    entrances(w, sections, s, false);
    return {
      drawing: {
        key: "between",
        label: "画面の間の移動",
        sections,
        links: w.links,
      },
      behind: w.behind,
    };
  }
  /** 共通の制御：規則の順・離れる前の確認・着く画面。 */
  function control(s: Scope): Drawn {
    const w = wires(),
      // 画面が中で使う規則は、その画面を選んだときだけ示す。
      owners = index.book.flows.filter(
        (f) => f.kind === "ui" || f.id === s.view,
      ),
      own = owners.flatMap((f) =>
        f.rules.filter((r) => s.uses(r.id).length).map((r) => ({ f, r })),
      ),
      known = new Set(own.map(({ r }) => r.id)),
      asks = new Set<string>(),
      reached = new Set<string>(),
      steps = new Map<string, Item[]>();
    for (const { f, r } of own) {
      const uses = s.uses(r.id);
      for (const m of uses)
        for (const x of [m, ...(m.relay ?? [])])
          x.via.forEach((a, i) => {
            const b = x.via[i + 1];
            if (a !== r.id || !b || !known.has(b)) return;
            const key = `${a}\n${b}`;
            steps.set(key, [...(steps.get(key) ?? []), m]);
          });
      for (const x of r.guard?.asks ?? []) {
        if (!scenes.has(x.message) || !s.kinds(must(scenes.get(x.message))))
          continue;
        if (!asks.has(x.message)) asks.add(x.message);
        const list = s.moves.filter((m) => m.from === x.message);
        w.add(
          r.id,
          x.message,
          list.length
            ? list.map((item) => ({ item, grade: item.grade }))
            : uses.map((item) => ({ item, grade: "conditional" as const })),
          true,
          `${label(x.view)} に未保存の入力があるとき`,
        );
      }
      // 規則を最初に通る操作が、最後に着く画面。
      for (const [to, list] of gathered(
        s.passages.filter((p) => p.as.via[0] === r.id && p.from === f.id),
        (p) => p.to,
      )) {
        reached.add(to);
        w.add(
          r.id,
          to,
          list.map((p) => ({ item: p.item, grade: p.as.grade })),
          false,
        );
      }
    }
    for (const [key, list] of steps) {
      const [a = "", b = ""] = key.split("\n");
      w.add(
        a,
        b,
        [...new Set(list)].map((item) => ({ item, grade: item.grade })),
        true,
        `続けて ${must(rules.get(b)).name} を通る`,
      );
    }
    const sections: Section[] = [
      ...owners.map((f) => ({
        id: `rules ${f.id}`,
        label: `${label(f.id)} の規則`,
        items: own
          .filter((x) => x.f.id === f.id)
          .map(({ r }) => ({
            id: r.id,
            label: r.name,
            note: r.note ?? "",
            kind: "rule",
            marks: [
              { text: `${count(s.uses(r.id))} 件の操作が通る` },
              ...(r.guard ? [{ text: "離れる前に確認", kind: "guard" }] : []),
            ],
          })),
      })),
      {
        id: "asks",
        label: "離れる前の確認",
        // 同じ言葉の確認が並ぶので、どの画面のものかを先に示す。
        items: [...asks].map((id) => {
          const x = scene(id, s);
          return { ...x, label: `${label(must(viewOf(id)))}：${x.label}` };
        }),
      },
      {
        id: "arrive",
        label: "着く画面",
        items: views
          .filter((v) => reached.has(v))
          .map((v) =>
            // 規則を読む図なので、着く画面は名前だけを置く。
            screen(v, s, { seen: false }),
          ),
      },
    ];
    return {
      drawing: {
        key: controlOf(s.view),
        label: "共通の制御",
        sections,
        links: w.links,
        rows: 6,
        empty: "この条件で示す共通の規則はありません。",
      },
      behind: w.behind,
    };
  }
  /** 場面の札。 */
  function scene(id: string, s: Scope, note = ""): Card {
    const x = must(scenes.get(id));
    if (x.kind === "view") return screen(id, s, { note });
    const up = parentOf(id);
    return {
      id,
      label: label(id),
      kind: overlaid(x.kind) ? "over" : beyond(x.kind) ? "beyond" : "scene",
      note:
        note ||
        kinds[x.kind] +
          (up && scenes.get(up)?.kind !== "view" ? `　${label(up)} の中` : ""),
      marks: marksOf(
        s.moves.filter((m) => m.from === id && m.flow.id === s.view),
      ),
    };
  }
  /** 画面の中：選んだ画面の場面と、その間の移動。 */
  function inside(s: Scope): Drawn {
    const w = wires(),
      mine = s.moves.filter((m) => m.flow.id === s.view),
      ends = new Set(mine.map((m) => m.to)),
      shown = [...scenes.values()].filter(
        (x) =>
          (x.id === s.view || (s.fits(x) && s.kinds(x))) &&
          (viewOf(x.id) === s.view || ends.has(x.id)),
      ),
      here = new Set(shown.map((x) => x.id)),
      inner = shown.filter((x) => viewOf(x.id) === s.view),
      pick = (list: typeof shown) => list.map((x) => scene(x.id, s));
    for (const [, list] of gathered(
      mine.filter(
        (m) =>
          m.to !== "origin" &&
          m.from !== m.to &&
          here.has(m.from) &&
          here.has(m.to),
      ),
      (m) => `${m.from}\n${m.to}`,
    )) {
      const { from, to } = must(list[0]);
      w.add(
        from,
        to,
        list.map((item) => ({ item, grade: item.grade })),
        // 外への要求は多いので、選んだときに示す。
        !beyond(must(scenes.get(to)).kind),
      );
    }
    return {
      drawing: {
        key: `inside ${s.view}`,
        label: `${label(s.view)} の中の場面と移動`,
        rows: 6,
        links: w.links,
        sections: [
          {
            id: "self",
            label: "この画面",
            items: [screen(s.view, s)],
          },
          {
            id: "stages",
            label: "画面の中で替わる表示",
            items: pick(
              inner.filter(
                (x) => x.id !== s.view && !overlaid(x.kind) && !beyond(x.kind),
              ),
            ),
          },
          {
            id: "over",
            label: "確認と、重ねた表示",
            items: pick(shown.filter((x) => overlaid(x.kind))),
          },
          {
            id: "next",
            label: "移る先",
            items: pick(
              shown.filter(
                (x) =>
                  viewOf(x.id) !== s.view &&
                  !overlaid(x.kind) &&
                  !beyond(x.kind),
              ),
            ),
          },
          {
            id: "beyond",
            label: "置く側が続きを決める要求",
            items: pick(shown.filter((x) => beyond(x.kind))),
          },
        ],
      },
      behind: w.behind,
    };
  }
  return { whole, between: passing, control, inside };
}
