/**
 * 目次。
 *
 * @responsibility 検索・開閉・現在位置を扱い、行の行き先は使う側が決める。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";
import { create } from "../common/dom.ts";
import { type Node, nodesOf, type Product } from "../common/index.ts";
export type TreeState = { expanded?: Record<string, string[]>; tree?: number };
export type Tree = {
  open: HTMLButtonElement;
  bar: HTMLElement;
  show: (product: Product, active: string) => void;
  panel: (on: boolean) => void;
  narrow: () => boolean;
};
export const trailOf = (nodes: readonly Node[], id: string): Node[] => {
  const p = nodes.find((x) => x.id === id);
  return p ? [...trailOf(nodes, p.parent), p] : [];
};
export function tree(
  state: TreeState,
  persist: () => void,
  href: (node: Node) => string,
): Tree {
  const { body } = document,
    side = document.createElement("aside"),
    bar = document.createElement("header"),
    mobile = matchMedia("(max-width:800px)");
  body.classList.add("vd");
  body.prepend(bar, side);
  side.className = "vd-side";
  side.id = "vd-side";
  side.setAttribute("aria-label", "目次");
  bar.className = "vd-top";
  const open = create("button", bar, { type: "button" }, "☰"),
    input = create("input", side, {
      type: "search",
      placeholder: "目次を検索",
      ariaLabel: "目次を検索",
    }),
    list = create("div", side, { className: "vd-tree" });
  open.setAttribute("aria-controls", side.id);
  let nodes: Node[] = [],
    active = "",
    prior = 0,
    searching = false,
    product: Product | undefined,
    expanded = new Set<string>();
  function panel(on: boolean) {
    side.hidden = !on;
    body.classList.toggle("vd-closed", !on);
    open.setAttribute("aria-expanded", String(on));
    open.title = on ? "目次を閉じる" : "目次を開く";
    open.setAttribute("aria-label", open.title);
  }
  mobile.onchange = () => panel(!mobile.matches);
  panel(!mobile.matches);
  open.onclick = () => {
    panel(!!side.hidden);
    if (!side.hidden) input.focus();
  };
  side.onkeydown = (e) => {
    if (e.key === "Escape" && !input.value) {
      panel(false);
      open.focus();
    }
  };
  const matches = (x: Node, q: string) =>
    `${x.name} ${x.id} ${x.alias}`.toLowerCase().includes(q);
  function draw(reveal = false) {
    const q = input.value.trim().toLowerCase(),
      shown = new Set(
        nodes.filter((x) => matches(x, q)).flatMap((x) => trailOf(nodes, x.id)),
      ),
      at = list.scrollTop;
    list.replaceChildren();
    function group(id: string, depth: number) {
      for (const p of nodes.filter((x) => x.parent === id && shown.has(x))) {
        const on = !!q || expanded.has(p.id),
          row = create("div", list, { className: "vd-row" });
        const flip = () => {
          if (on) expanded.delete(p.id);
          else expanded.add(p.id);
          state.expanded = {
            ...state.expanded,
            [must(product).namespace]: [...expanded],
          };
          persist();
          draw();
          list
            .querySelector<HTMLElement>(
              `[data-node="${CSS.escape(p.id)}"] button`,
            )
            ?.focus({ preventScroll: true });
        };
        row.style.paddingLeft = `${depth * 12}px`;
        row.dataset.node = p.id;
        if (nodes.some((x) => x.parent === p.id)) {
          const b = create(
            "button",
            row,
            {
              type: "button",
              className: "vd-fold",
              onclick: flip,
              ariaLabel: `${p.name}の目次`,
            },
            on ? "▾" : "▸",
          );
          b.setAttribute("aria-expanded", String(on));
        } else create("span", row, { className: "vd-fold" });
        if (p.path) {
          const link = create(
            "a",
            row,
            {
              href: href(p),
              onclick: () => {
                if (mobile.matches) {
                  panel(false);
                  open.focus();
                }
              },
            },
            p.name,
          );
          if (p.id === active) {
            row.classList.add("current");
            link.setAttribute("aria-current", "page");
          }
        } else create("button", row, { type: "button", onclick: flip }, p.name);
        if (on) group(p.id, depth + 1);
      }
    }
    group("", 0);
    if (!list.children.length)
      create("p", list, {}, "該当するページはありません");
    list.scrollTop = at;
    if (reveal)
      list.querySelector(".current")?.scrollIntoView({ block: "nearest" });
  }
  input.oninput = () => {
    if (input.value && !searching) {
      prior = list.scrollTop;
      searching = true;
    }
    draw();
    if (!input.value) {
      searching = false;
      list.scrollTop = prior;
    }
  };
  list.onscroll = () => {
    if (!input.value) {
      state.tree = list.scrollTop;
      persist();
    }
  };
  function show(next: Product, id: string) {
    if (next !== product) {
      product = next;
      nodes = nodesOf(next);
      expanded = new Set(
        state.expanded?.[next.namespace] ?? [
          "system",
          "guidelines",
          "trials",
          "screens",
          ...next.screens.map((s) => s.id),
        ],
      );
    }
    active = id;
    const node = nodes.find((x) => x.id === id);
    if (node && !matches(node, input.value.trim().toLowerCase())) {
      input.value = "";
      searching = false;
    }
    for (const p of trailOf(nodes, id).slice(0, -1)) expanded.add(p.id);
    draw(true);
  }
  return { open, bar, show, panel, narrow: () => mobile.matches };
}
