/**
 * 画面遷移の、四つの見方。
 *
 * @responsibility 全体・画面の間・共通の制御・画面の中を、それぞれの数に比例する量で示す。共通の規則は一度だけ示し、画面と画面の組み合わせへ広げない。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";
import type { Grade, Scene } from "../../flow/model.ts";
import { create } from "../common/dom.ts";
import {
  grades,
  type Index,
  type Item,
  operations,
  type Passage,
  type Placed,
} from "./flow-book.ts";
import { type Details, kinds } from "./flow-entry.ts";
import { type Line, lines } from "./flow-lines.ts";

/** いま示す範囲。 */
export type Scope = {
  /** 絞り込みに残った移動。 */
  moves: readonly Item[];
  /** 絞り込みに残った、画面の間の移動。 */
  passages: readonly Passage[];
  /** 絞り込みに残った、規則を通る操作。 */
  uses: (rule: string) => readonly Item[];
  view: string;
  scene: string | undefined;
  fits: (x: Pick<Scene, "widths">) => boolean;
  /** 重ねた表示・外への要求を示すか。 */
  kinds: (x: Pick<Scene, "kind">) => boolean;
  /** 言葉での絞り込みに合う画面か。 */
  matches: (view: string) => boolean;
  opened: Set<string>;
  /** 開いている規則。 */
  unfolded: ReadonlySet<string>;
  fold: (rule: string, on: boolean) => void;
  pick: (id: string) => void;
  redraw: () => void;
};
const over = (s: Pick<Scene, "kind">) =>
  s.kind === "overlay" || s.kind === "message";
/** 続きを置く側が決める先。画面の中に置かず、右に並べる。 */
const beyond = (s: Pick<Scene, "kind">) =>
  s.kind === "outside" || s.kind === "entry";
const count = (items: readonly Item[]) => operations(items).length;
/** いちばん確かな区分。線の形に使う。 */
const best = (list: readonly { grade: Grade }[]): Grade =>
  must(
    (Object.keys(grades) as Grade[]).find((g) =>
      list.some((x) => x.grade === g),
    ) ?? "unresolved",
  );

export function maps(index: Index, d: Details) {
  const { scenes, label, views, rules, viewOf, trail, parentOf } = index;
  const tally = (parent: Element, items: readonly Item[]) => {
    const box = create("p", parent, { className: "flowTally" });
    for (const g of Object.keys(grades) as Grade[]) {
      const n = items.filter((m) => m.grade === g).length;
      if (!n) continue;
      d.mark(box, g);
      box.append(`${n}　`);
    }
  };
  /** 画面を選ぶ札。 */
  const card = (parent: Element, id: string, s: Scope, note = "") => {
    const b = create("button", parent, {
      type: "button",
      className: "flowCard",
      onclick: () => s.pick(id),
    });
    b.dataset.pick = id;
    if (id === s.view) b.setAttribute("aria-current", "true");
    create("strong", b, {}, label(id));
    create("small", b, {}, note ? `${id}　${note}` : id);
    return b;
  };

  /** 全体：どんな画面があり、それぞれに何があるか。 */
  function whole(at: Element, s: Scope) {
    const sum = create("div", at, { className: "flowSum" });
    create(
      "p",
      sum,
      {},
      `画面 ${views.length}、場面 ${scenes.size}、操作 ${count(s.moves)}、共通の規則 ${rules.size}、読み取れなかった所 ${index.book.flows.reduce((n, f) => n + f.unresolved.length, 0)}`,
    );
    tally(sum, s.moves);
    const groups = new Map<string, string[]>();
    for (const id of views) {
      if (!s.matches(id)) continue;
      const kind = must(index.book.flows.find((f) => f.id === id)).kind,
        name =
          kind === "ui"
            ? "UI（共通の枠）"
            : trail(id).some((x) => scenes.get(x)?.kind === "overlay")
              ? "重ねて開く画面"
              : "枠の中に置く画面";
      groups.set(name, [...(groups.get(name) ?? []), id]);
    }
    for (const [name, ids] of groups) {
      create("h3", at, {}, `${name}（${ids.length}）`);
      const grid = create("div", at, { className: "flowCards" });
      for (const id of ids) {
        const mine = s.moves.filter((m) => m.flow.id === id),
          { flow } = must(scenes.get(id)),
          box = create("div", grid, { className: "flowTile" });
        card(box, id, s);
        create(
          "p",
          box,
          {},
          `場面 ${flow.scenes.filter((x) => s.fits(x) && !["outside", "view"].includes(x.kind)).length} ・ 操作 ${count(mine)}`,
        );
        tally(box, mine);
        if (flow.unresolved.length)
          create(
            "p",
            box,
            { className: "flowWarn" },
            `読み取れなかった所 ${flow.unresolved.length}`,
          );
      }
    }
    if (!groups.size) create("p", at, {}, "この言葉に合う画面はありません。");
  }

  /** 行き先・移動元ごとに、個別の操作をまとめる。 */
  const gathered = (
    list: readonly Passage[],
    by: "from" | "to",
  ): ReadonlyMap<string, readonly Passage[]> => {
    const all = new Map<string, Passage[]>();
    for (const p of list) all.set(p[by], [...(all.get(p[by]) ?? []), p]);
    return all;
  };
  /** 共通の規則で移る操作。規則ごとに一度だけ示す。 */
  const entrances = (s: Scope) => {
    const by = new Map<string, Passage[]>();
    for (const p of s.passages)
      if (index.shared(p.item)) {
        const rule = must(p.item.via[0]);
        by.set(rule, [...(by.get(rule) ?? []), p]);
      }
    return {
      by,
      own: s.passages.filter((p) => !index.shared(p.item)),
    };
  };
  /** 画面の間：個別の移動だけを線と行で示し、共通の規則は別に示す。 */
  function between(at: Element, s: Scope): readonly Item[] {
    const { by, own } = entrances(s),
      into = gathered(
        own.filter((p) => p.to === s.view),
        "from",
      ),
      out = gathered(
        own.filter((p) => p.from === s.view),
        "to",
      ),
      board = create("div", at, { className: "flowBoard" });
    board.setAttribute("role", "group");
    board.setAttribute("aria-label", `${label(s.view)} に出入りする移動`);
    const sides = create("div", board, { className: "flowSides" }),
      column = (title: string) => {
        const c = create("div", sides, { className: "flowColumn" });
        create("h3", c, {}, title);
        return c;
      },
      left = column("ここへ来る"),
      middle = column("選んだ画面"),
      right = column("ここから移る"),
      drawn: Line[] = [],
      center = card(middle, s.view, s),
      side = (
        parent: Element,
        id: string,
        list: readonly Passage[],
        inward: boolean,
      ) => {
        const n = count(list.map((p) => p.item)),
          b = card(parent, id, s, `${n} 件の操作`),
          grade = best(list.map((p) => p.as));
        drawn.push({
          from: inward ? b : center,
          to: inward ? center : b,
          grade,
        });
        d.mark(b, grade);
      };
    for (const [rule, list] of by)
      for (const inward of [true, false]) {
        const mine = list.filter((p) => p[inward ? "to" : "from"] === s.view);
        if (!mine.length) continue;
        const b = create("button", inward ? left : right, {
          type: "button",
          className: "flowCard rule",
          onclick: () => s.pick(rule),
        });
        create("strong", b, {}, `共通の規則 ${must(rules.get(rule)).name}`);
        const n = count(mine.map((p) => p.item));
        create(
          "small",
          b,
          {},
          inward
            ? `枠のどこからでも　${n} 件の入口`
            : `${n} 件の入口から　${new Set(mine.map((p) => p.to)).size} の画面へ`,
        );
        const grade = best(mine.map((p) => p.as));
        d.mark(b, grade);
        drawn.push({
          from: inward ? b : center,
          to: inward ? center : b,
          grade,
          shared: true,
        });
      }
    for (const [id, list] of into) side(left, id, list, true);
    for (const [id, list] of out) side(right, id, list, false);
    if (left.children.length < 2)
      create("p", left, {}, "この条件で示す移動はありません。");
    if (right.children.length < 2)
      create("p", right, {}, "この条件で示す移動はありません。");
    lines(board, drawn);

    const all = create("details", at, { className: "flowAll" });
    create(
      "summary",
      all,
      {},
      `画面の間の、すべての個別の移動（移動元 ${gathered(own, "from").size}）`,
    );
    const table = create("table", all),
      head = create("tr", create("thead", table));
    create("th", head, { scope: "col" }, "移動元");
    create("th", head, { scope: "col" }, "移動先（操作の数）");
    const body = create("tbody", table);
    for (const [from, list] of gathered(own, "from")) {
      const row = create("tr", body),
        cell = create("th", row, { scope: "row" });
      d.jump(cell, from);
      const to = create("td", row);
      for (const [id, some] of gathered(list, "to")) {
        const one = create("span", to, { className: "flowTo" });
        d.jump(one, id);
        one.append(`（${count(some.map((p) => p.item))}）`);
        d.mark(one, best(some.map((p) => p.as)));
      }
    }
    return [
      ...new Set([...into.values(), ...out.values()].flat().map((p) => p.item)),
    ];
  }

  /** 共通の制御：いくつもの操作が通る規則を、一度ずつ示す。 */
  function control(at: Element, s: Scope) {
    const { by } = entrances(s);
    let elsewhere = 0;
    for (const f of index.book.flows) {
      const list = f.rules.filter((r) => s.uses(r.id).length);
      if (f.kind === "screen" && f.id !== s.view) {
        elsewhere += list.length;
        continue;
      }
      if (!list.length) continue;
      create("h3", at, {}, `${label(f.id)} の規則（${list.length}）`);
      for (const r of list) {
        const uses = s.uses(r.id),
          e = create("details", at, {
            className: "flowRule",
            open: s.unfolded.has(r.id),
          });
        e.dataset.scene = r.id;
        const sum = create("summary", e);
        create("strong", sum, {}, r.name);
        if (r.note) create("span", sum, {}, r.note);
        create("small", sum, {}, `${count(uses)} 件の操作が通る`);
        const dl = create("dl", e);
        d.line(dl, "受け取る値", r.params.join("・"));
        if (r.guard) {
          create("dt", dl, {}, "離れる前の確認");
          const dd = create("dd", dl);
          create(
            "div",
            dd,
            {},
            `${r.guard.pact} に対応する画面へ、順に確かめる。どれかを取り消すと、移らずに元の対象・入力を保つ。`,
          );
          for (const x of r.guard.asks) {
            const row = create("div", dd);
            d.jump(row, x.view);
            row.append("：");
            d.jump(row, x.message);
            if (x.when.length)
              d.words(row, `　条件：${x.when.join("　かつ　")}`);
          }
        }
        create("dt", dl, {}, "行うこと");
        const does = create("dd", dl);
        for (const x of r.outcomes.filter((x) => s.fits(x))) {
          const row = create("div", does);
          d.jump(row, x.to);
          row.append("　");
          d.mark(row, x.grade);
          if (x.args?.length) d.words(row, `　渡す値：${x.args.join("、")}`);
          if (x.when.length)
            d.words(
              row,
              `　条件：${x.when.map((t) => t.join("　かつ　")).join("　または　")}`,
            );
        }
        const goes = gathered(by.get(r.id) ?? [], "to");
        if (goes.size) {
          create("dt", dl, {}, "この規則の入口から着く画面");
          const dd = create("dd", dl);
          for (const [id, some] of goes) {
            const one = create("span", dd, { className: "flowTo" });
            d.jump(one, id);
            d.mark(one, best(some.map((p) => p.as)));
          }
        }
        e.addEventListener("toggle", () => d.listing(e, "通る操作", uses), {
          once: true,
        });
        // 描き直しても、開いた規則を開いたままにする。
        e.addEventListener("toggle", () => s.fold(r.id, e.open));
      }
    }
    if (!at.childNodes.length)
      create("p", at, {}, "この条件で示す共通の規則はありません。");
    if (elsewhere)
      create(
        "p",
        at,
        { className: "flowNote" },
        `ほかの画面が中で使う規則 ${elsewhere} 件は、その画面を選ぶと示します。`,
      );
  }

  /** 画面の中：選んだ画面の場面と、その間の移動。 */
  function inside(
    at: Element,
    s: Scope,
  ): { chosen: string | undefined; items: readonly Item[] } {
    const board = create("div", at, { className: "flowBoard" });
    board.setAttribute("role", "group");
    board.setAttribute("aria-label", `${label(s.view)} の中の場面と移動`);
    const columns = create("div", board, { className: "flowColumns" }),
      shown = (x: Placed) => s.fits(x) && (x.id === s.view || s.kinds(x)),
      mine = s.moves.filter((m) => m.flow.id === s.view),
      reached = new Set(mine.map((m) => m.to)),
      ids = [...scenes.values()].filter(
        (x) => shown(x) && (viewOf(x.id) === s.view || reached.has(x.id)),
      ),
      here = new Set(ids.map((x) => x.id)),
      upOf = (id: string): string | undefined => {
        const up = parentOf(id);
        return up &&
          here.has(up) &&
          id !== s.view &&
          !beyond(must(scenes.get(id)))
          ? up
          : undefined;
      },
      path = (id: string): readonly string[] => {
        const up = upOf(id);
        return up ? [...path(up), id] : [id];
      },
      boxes = new Map<string, Element>(),
      /** 絞り込みに残っている、選んだ場面。 */
      chosen = s.scene && here.has(s.scene) ? s.scene : undefined;
    /** 閉じた場面の中は、いちばん内側の見えている場面にまとめる。 */
    const visible = (id: string): string | undefined =>
      here.has(id)
        ? (path(id)
            .slice(0, -1)
            .find((x) => !s.opened.has(x)) ?? id)
        : undefined;
    const box = (x: Placed, parent: Element): void => {
      const children = ids.filter((y) => upOf(y.id) === x.id),
        on = s.opened.has(x.id),
        e = create("div", parent, { className: `flowBox ${x.kind}` }),
        head = create("div", e, { className: "flowHead" });
      e.dataset.scene = x.id;
      boxes.set(x.id, head);
      const b = create(
        "button",
        head,
        { type: "button", onclick: () => s.pick(x.id) },
        label(x.id),
      );
      b.dataset.pick = x.id;
      if (x.id === chosen) b.setAttribute("aria-current", "true");
      create("small", head, {}, x.kind === "view" ? x.id : kinds[x.kind]);
      if (!children.length) return;
      const fold = create(
        "button",
        head,
        {
          type: "button",
          className: "flowFold",
          ariaLabel: `${label(x.id)} の中を${on ? "閉じる" : "開く"}`,
          onclick: () => {
            if (on) s.opened.delete(x.id);
            else s.opened.add(x.id);
            s.redraw();
            document
              .querySelector<HTMLElement>(
                `[data-scene="${CSS.escape(x.id)}"] .flowFold`,
              )
              ?.focus();
          },
        },
        on ? "−" : `＋ ${children.length}`,
      );
      fold.setAttribute("aria-expanded", String(on));
      if (!on) return;
      const body = create("div", e, { className: "flowBody" }),
        inner = children.filter((y) => !over(y)),
        tops = children.filter(over);
      if (inner.length) {
        const area = create("div", body, {
          className: inner.every((y) => y.kind === "stage")
            ? "flowStages"
            : "flowInner",
        });
        for (const y of inner) box(y, area);
      }
      if (tops.length) {
        const area = create("div", body, { className: "flowOver" });
        for (const y of tops) box(y, area);
      }
    };
    const group = (title: string, list: readonly Placed[]) => {
      if (!list.length) return;
      const area = create("div", columns, { className: "flowColumn" });
      create("h3", area, {}, title);
      for (const x of list) box(x, area);
    };
    const tops = ids.filter((x) => !upOf(x.id)),
      self = tops.filter((x) => x.id === s.view),
      rest = tops.filter((x) => x.id !== s.view);
    group("この画面", self);
    group(
      "移る先・開く先",
      rest.filter((x) => !beyond(x)),
    );
    group("置く側が続きを決める要求", rest.filter(beyond));
    // 同じ始点と終点の移動を、一本の線にする。
    const by = new Map<string, { from: string; to: string; items: Item[] }>();
    for (const m of mine) {
      if (m.to === "origin") continue;
      const a = visible(m.from),
        b = visible(m.to);
      // 含む側と中身の間は、囲みで分かるので引かない。
      if (!a || !b || a === b || path(b).includes(a) || path(a).includes(b))
        continue;
      const key = `${a}\n${b}`,
        one = by.get(key) ?? { from: a, to: b, items: [] };
      by.set(key, one);
      one.items.push(m);
    }
    lines(
      board,
      [...by.values()].map(({ from, to, items }) => ({
        from: must(boxes.get(from)),
        to: must(boxes.get(to)),
        grade: best(items),
        ...(chosen
          ? { on: [from, to].some((x) => path(x).includes(chosen)) }
          : {}),
      })),
    );
    const swaps = must(
      index.book.flows.find((f) => f.id === s.view),
    ).swaps.filter((x) => s.fits(x));
    if (swaps.length) {
      const all = create("details", at, { className: "flowAll" });
      create(
        "summary",
        all,
        {},
        `場面に分けていない、条件で替わる中身（${swaps.length}）`,
      );
      const rows = create("ul", all);
      for (const x of swaps) {
        const row = create("li", rows);
        d.words(row, `${x.on} によって替わる：${x.parts.join("、")}`);
        create("code", row, {}, `　${x.at}`);
      }
    }
    return {
      chosen,
      items: chosen
        ? mine.filter((m) =>
            [m.from, m.to].some((x) => path(x).includes(chosen)),
          )
        : mine,
    };
  }
  return { whole, between, control, inside };
}
