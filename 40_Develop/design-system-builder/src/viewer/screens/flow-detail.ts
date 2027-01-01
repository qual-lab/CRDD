/**
 * キャンバスで選んだものの詳細。
 *
 * @responsibility 選んだ画面・場面・規則・線・まとまりと、何も選んでいないときの全体について、まとめた移動を一件ずつ示す。図に出していないものも、ここから確かめられるようにする。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";
import type { Grade } from "../../flow/model.ts";
import type { Drawing } from "../canvas/board.ts";
import { create } from "../common/dom.ts";
import { grades, type Index, type Item, type Passage } from "./flow-book.ts";
import { best, count, type Scope } from "./flow-drawing.ts";
import type { Details } from "./flow-entry.ts";

const gathered = (
  list: readonly Passage[],
  by: "from" | "to",
): ReadonlyMap<string, readonly Passage[]> => {
  const all = new Map<string, Passage[]>();
  for (const p of list) all.set(p[by], [...(all.get(p[by]) ?? []), p]);
  return all;
};
export function panels(index: Index, d: Details) {
  const { scenes, label, views, rules } = index;
  const tally = (parent: Element, items: readonly { grade: Grade }[]) => {
    const box = create("p", parent, { className: "flowTally" });
    for (const g of Object.keys(grades) as Grade[]) {
      const n = items.filter((m) => m.grade === g).length;
      if (!n) continue;
      d.mark(box, g);
      box.append(`${n}　`);
    }
  };
  /** 画面：出入りする移動。 */
  function screen(at: Element, id: string, s: Scope) {
    d.scene(at, id);
    const into = s.passages.filter((p) => p.to === id),
      out = s.passages.filter((p) => p.from === id),
      shared = into.filter((p) => index.shared(p.item)),
      items = (list: readonly Passage[]) => [
        ...new Set(list.map((p) => p.item)),
      ];
    d.listing(
      at,
      "この画面へ来る操作",
      items(into.filter((p) => !index.shared(p.item))),
    );
    d.listing(at, "この画面から移る操作", items(out));
    d.listing(at, "枠の共通の操作で来るもの", items(shared));
  }
  /** 共通の規則。 */
  function rule(at: Element, id: string, s: Scope) {
    const r = must(rules.get(id)),
      uses = s.uses(id);
    create("h3", at, {}, `共通の規則 ${r.name}`);
    if (r.note) create("p", at, {}, r.note);
    create("p", at, {}, `${count(uses)} 件の操作が通る`);
    const dl = create("dl", at);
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
        if (x.when.length) d.words(row, `　条件：${x.when.join("　かつ　")}`);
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
    const goes = gathered(
      s.passages.filter((p) => index.shared(p.item) && p.item.via[0] === id),
      "to",
    );
    if (goes.size) {
      create("dt", dl, {}, "この規則の入口から着く画面");
      const dd = create("dd", dl);
      for (const [to, some] of goes) {
        const one = create("span", dd, { className: "flowTo" });
        d.jump(one, to);
        d.mark(one, best(some.map((p) => p.as)));
      }
    }
    d.listing(at, "通る操作", uses);
  }
  /** 線：まとめた移動。 */
  function link(
    at: Element,
    ends: { from: string; to: string },
    drawing: Drawing,
    items: readonly Item[],
  ) {
    const name = (id: string) =>
        drawing.sections.find((s) => s.id === id)?.label ?? label(id),
      h = create("h3", at);
    for (const [i, id] of [ends.from, ends.to].entries()) {
      if (i) h.append(" → ");
      if (drawing.sections.some((s) => s.id === id)) h.append(name(id));
      else d.jump(h, id);
    }
    tally(at, items);
    d.listing(at, "この線にまとめた操作", items);
  }
  /** まとまり：中と外の関係。 */
  function section(at: Element, id: string, drawing: Drawing, s: Scope) {
    const own = must(drawing.sections.find((x) => x.id === id)),
      ids = new Set(own.items.map((x) => x.id)),
      among = (test: (p: Passage) => boolean) => [
        ...new Set(s.passages.filter(test).map((p) => p.item)),
      ];
    create("h3", at, {}, `${own.label}（${own.items.length}）`);
    if (own.note) create("p", at, {}, own.note);
    const u = create("ul", at);
    for (const x of own.items) d.jump(create("li", u), x.id);
    d.listing(
      at,
      "中の画面の間の操作",
      among((p) => ids.has(p.from) && ids.has(p.to)),
    );
    d.listing(
      at,
      "外から来る操作",
      among((p) => !ids.has(p.from) && ids.has(p.to)),
    );
    d.listing(
      at,
      "外へ移る操作",
      among((p) => ids.has(p.from) && !ids.has(p.to)),
    );
  }
  /** 何も選んでいないとき。 */
  function summary(at: Element, s: Scope) {
    create("h3", at, {}, "全体の件数");
    create(
      "p",
      at,
      {},
      `画面 ${views.length}、場面 ${scenes.size}、操作 ${count(s.moves)}、共通の規則 ${rules.size}、読み取れなかった所 ${index.book.flows.reduce((n, f) => n + f.unresolved.length, 0)}`,
    );
    tally(at, s.moves);
  }
  /** 画面の間の、すべての個別の移動。 */
  function table(at: Element, s: Scope) {
    const own = gathered(
        s.passages.filter((p) => !index.shared(p.item)),
        "from",
      ),
      all = create("details", at, { className: "flowAll" });
    create(
      "summary",
      all,
      {},
      `画面の間の、すべての個別の移動（移動元 ${own.size}）`,
    );
    const t = create("table", all),
      head = create("tr", create("thead", t));
    create("th", head, { scope: "col" }, "移動元");
    create("th", head, { scope: "col" }, "移動先（操作の数）");
    const body = create("tbody", t);
    for (const [from, list] of own) {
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
  }
  /** 条件で替わるが、場面に分けていない中身。 */
  function swaps(at: Element, view: string, s: Scope) {
    const list = must(index.book.flows.find((f) => f.id === view)).swaps.filter(
      (x) => s.fits(x),
    );
    if (!list.length) return;
    const all = create("details", at, { className: "flowAll" });
    create(
      "summary",
      all,
      {},
      `場面に分けていない、条件で替わる中身（${list.length}）`,
    );
    const rows = create("ul", all);
    for (const x of list) {
      const row = create("li", rows);
      d.words(row, `${x.on} によって替わる：${x.parts.join("、")}`);
      create("code", row, {}, `　${x.at}`);
    }
  }
  return { screen, rule, link, section, summary, table, swaps };
}
