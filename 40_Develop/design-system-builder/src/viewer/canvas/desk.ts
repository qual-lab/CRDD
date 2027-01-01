/**
 * キャンバスを置く作業面。
 *
 * @responsibility 上の切替、左の検索と一覧、中央のキャンバス、右の詳細、下の操作を並べ、左右を開閉する。一覧はキャンバスに渡した図からそのまま作る。何を表す図かは知らない。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";
import { create } from "../common/dom.ts";
import { type Board, board, type Chosen, type Drawing } from "./board.ts";

export type Desk = {
  /** 見方の切替を置く所。 */
  modes: HTMLElement;
  /** 共通の操作を置く所。 */
  tools: HTMLElement;
  /** 絞り込みを置く所。 */
  filters: HTMLElement;
  /** 選んだものの詳細。 */
  detail: HTMLElement;
  board: Board;
  search: HTMLInputElement;
  set: (drawing: Drawing) => void;
  /** 選んだものの詳細を見せる。 */
  tell: () => void;
};
const narrow = "(max-width:800px)",
  /** 左右を開いても、図を見渡せる幅。足りないときは、選ぶまで詳細を閉じておく。 */
  ample = "(min-width:1700px)";
export function desk(
  root: HTMLElement,
  told: {
    chosen: (now: Chosen | undefined) => void;
    search: () => void;
    /** 検索欄の説明。 */
    hint: string;
  },
): Desk {
  root.classList.add("cvDesk");
  const top = create("div", root, { className: "cvTop" }),
    modes = create("nav", top, { className: "cvModes" }),
    tools = create("div", top, { className: "cvTools" }),
    body = create("div", root, { className: "cvBody" }),
    left = create("aside", body, { className: "cvLeft", ariaLabel: "一覧" }),
    middle = create("div", body, { className: "cvMiddle" }),
    right = create("aside", body, { className: "cvRight", ariaLabel: "詳細" }),
    bar = create("div", root, {
      className: "cvBar",
      role: "toolbar",
      ariaLabel: "キャンバスの操作",
    }),
    search = create("input", create("label", left, {}, "検索"), {
      type: "search",
      name: "q",
      placeholder: told.hint,
      oninput: told.search,
    }),
    filters = create("div", left, { className: "cvFilters" }),
    list = create("div", left, { className: "cvList" }),
    detail = create("div", right, { className: "cvDetail", tabIndex: -1 });
  detail.setAttribute("aria-live", "polite");
  search.onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing) step(1);
  };
  let drawing: Drawing | undefined;
  const small = matchMedia(narrow),
    sides = { left, right },
    flips = new Map<Side, HTMLButtonElement>();
  type Side = keyof typeof sides;
  const flip = (side: Side, on: boolean) => {
    // 狭い幅では、一度に一つだけを開く。
    if (on && small.matches)
      for (const x of ["left", "right"] as const) if (x !== side) put(x, false);
    put(side, on);
  };
  function put(side: Side, on: boolean) {
    sides[side].hidden = !on;
    flips.get(side)?.setAttribute("aria-expanded", String(on));
  }
  const button = (parent: Element, text: string, run: () => void, title = "") =>
    create("button", parent, { type: "button", title, onclick: run }, text);
  flips.set(
    "left",
    button(bar, "一覧", () => flip("left", !!left.hidden), "検索と一覧を開閉"),
  );
  const view = create("span", bar, { className: "cvZoom" });
  button(view, "−", () => b.step(-1), "縮小（-）").ariaLabel = "縮小";
  const rate = create("output", view);
  button(view, "＋", () => b.step(1), "拡大（+）").ariaLabel = "拡大";
  button(bar, "全体", () => b.fit(), "全体が収まる倍率にする（0）");
  const near = button(
      bar,
      "選択",
      () => b.chosen && b.show(b.chosen, true),
      "選んだものが収まる倍率にする（2）",
    ),
    before = button(bar, "前", () => step(-1), "前の項目を選ぶ"),
    after = button(bar, "次", () => step(1), "次の項目を選ぶ"),
    run = button(
      bar,
      "操作する",
      () => {
        if (b.operating) b.leave();
        else if (b.chosen?.kind === "item") b.operate(b.chosen.id);
      },
      "選んだ見本を、この場で操作する",
    ),
    again = button(
      bar,
      "始めの状態に戻す",
      () => b.restart(),
      "操作中の見本を、始めの状態から開き直す",
    ),
    notice = create("span", bar, { className: "cvNotice" });
  flips.set(
    "right",
    button(bar, "詳細", () => flip("right", !!right.hidden), "詳細を開閉"),
  );
  run.className = "cvRun";
  const b = board(middle, {
    chosen: (now) => {
      mark();
      refresh();
      told.chosen(now);
    },
    moved: refresh,
  });
  const ids = () =>
    drawing?.sections.flatMap((s) =>
      s.items.filter((x) => !x.quiet).map((x) => x.id),
    ) ?? [];
  function step(by: number) {
    const all = ids();
    if (!all.length) return;
    const now = all.indexOf(b.chosen?.id ?? ""),
      to = must(
        all[
          now < 0
            ? by > 0
              ? 0
              : all.length - 1
            : (now + by + all.length) % all.length
        ],
      );
    b.choose({ kind: "item", id: to });
    b.show({ kind: "item", id: to });
  }
  function refresh() {
    const { chosen, operating, state } = b,
      on = !!operating,
      can = chosen?.kind === "item" && b.can(chosen.id);
    // 操作中は、左右を畳んで見本を広く示す。
    root.classList.toggle("operating", on);
    rate.textContent = `${Math.round(b.scale * 100)}%`;
    near.disabled = !chosen || on;
    before.disabled = after.disabled = on || !ids().length;
    run.disabled = !on && !can;
    run.textContent = on ? "操作を終える" : "操作する";
    run.setAttribute("aria-pressed", String(on));
    again.hidden = !on;
    const text = state.unnamed
      ? `名前を示していない線 ${state.unnamed}（詳細に全件）`
      : "";
    if (notice.textContent !== text) notice.textContent = text;
  }
  const mark = () => {
    for (const x of list.querySelectorAll<HTMLElement>("[data-to]"))
      if (x.dataset.to === b.chosen?.id) {
        x.setAttribute("aria-current", "true");
        x.scrollIntoView({ block: "nearest" });
      } else x.removeAttribute("aria-current");
  };
  const choice = (parent: Element, c: Chosen, label: string, note = "") => {
    const e = create("button", parent, {
      type: "button",
      onclick: () => {
        b.choose(c);
        b.show(c);
        if (small.matches) put("left", false);
      },
    });
    e.dataset.to = c.id;
    create("span", e, {}, label);
    if (note) create("small", e, {}, note);
  };
  function set(to: Drawing) {
    drawing = to;
    list.replaceChildren();
    for (const s of to.sections) {
      const listed = s.items.filter((x) => !x.quiet);
      if (!listed.length) continue;
      const e = create("section", list);
      choice(
        create("h3", e),
        { kind: "section", id: s.id },
        s.label,
        String(listed.length),
      );
      const u = create("ul", e);
      for (const x of listed)
        choice(create("li", u), { kind: "item", id: x.id }, x.label, x.note);
    }
    if (!ids().length)
      create("p", list, {}, to.empty ?? "合うものはありません。");
    b.set(to);
    mark();
    refresh();
  }
  flip("left", !small.matches);
  put("right", matchMedia(ample).matches);
  small.addEventListener("change", () => {
    put("left", !small.matches);
    put("right", !small.matches && !!b.chosen);
  });
  return {
    modes,
    tools,
    filters,
    detail,
    search,
    board: b,
    set,
    tell: () => {
      detail.scrollTo(0, 0);
      if (!small.matches) put("right", true);
    },
  };
}
