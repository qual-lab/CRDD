/**
 * 出力した一つのページの側。
 *
 * @responsibility 共通の入口の枠の中では位置と選択を知らせ、直接開いたときは目次を自分で出す。
 * @trace ARCH-000003
 */
import { trusted } from "../common/channel.ts";
import { create } from "../common/dom.ts";
import {
  axesEvent,
  embedded,
  here,
  locate,
  type Node,
  nodesOf,
  rootUrl,
  urlOf,
} from "../common/index.ts";
import { restore } from "./state.ts";
import { trailOf, tree } from "./tree.ts";
/** 枠の中のページから共通の入口への知らせ。 */
export type Notice = {
  reader: string;
  go?: string;
  section?: string;
  brand?: string;
  theme?: string;
  y?: number;
  tab?: string;
};
export type Order = { reader: string; set: { brand?: string; theme?: string } };
const { body } = document;
/** タブを持つ資料だけ閲覧位置を分離する。通常の見出しリンクはブラウザの移動を優先。 */
const tabs = body.dataset.scrollSections?.split(" ") ?? [];
const section = () =>
  tabs.includes(location.hash.slice(1)) ? location.hash.slice(1) : "";
const savePosition = () => !tabs.length || !location.hash || !!section();
export const positionKey = (id: string, tab: string | undefined) =>
  tab ? `${id}~${tab}` : id;
function crumbs(nodes: readonly Node[], own: string) {
  const container =
      document.querySelector(".trialPanel") ??
      document.querySelector(".doc") ??
      document.querySelector("main") ??
      body,
    path = trailOf(nodes, own),
    crumb = document.createElement("div");
  crumb.className = "vd-path";
  for (const x of path.slice(0, -1)) {
    const target =
      x.path || nodes.find((n) => n.parent === x.id && n.path)?.path;
    if (target) create("a", crumb, { href: urlOf(target) }, x.name);
    else create("span", crumb, {}, x.name);
    crumb.append("　/　");
  }
  create("strong", crumb, {}, path.at(-1)?.name);
  container.prepend(crumb);
  const tools = () => document.getElementById("page-tools"),
    { style } = document.documentElement;
  const measure = () => {
    style.setProperty("--crumb", `${crumb.offsetHeight}px`);
    style.setProperty("--tools", `${tools()?.offsetHeight ?? 0}px`);
  };
  const watch = new ResizeObserver(measure);
  watch.observe(crumb);
  const bar = tools();
  if (bar) watch.observe(bar);
  measure();
}
export function page(): void {
  if (!here) return;
  const { product, node } = here,
    own = node.id;
  body.classList.add("vd-content");
  const ready = () => crumbs(nodesOf(product), own);
  // 見本の描画がページの道具（#page-tools）を置いた後に、道具と見出しの高さを測る。
  if (document.readyState === "complete") ready();
  else document.addEventListener("DOMContentLoaded", ready, { once: true });
  if (embedded) {
    const send = (data: Omit<Notice, "reader">) =>
      parent.postMessage({ reader: own, ...data }, "*");
    addEventListener("message", (e) => {
      const order = e.data as Order | undefined;
      if (
        e.source === parent &&
        trusted(e.origin) &&
        order?.reader === own &&
        order.set
      )
        window.dispatchEvent(new CustomEvent(axesEvent, { detail: order.set }));
    });
    document.addEventListener("click", (e) => {
      const a = (e.target as Element).closest<HTMLAnchorElement>("a[href]");
      if (
        !a ||
        e.defaultPrevented ||
        e.ctrlKey ||
        e.shiftKey ||
        e.metaKey ||
        a.target
      )
        return;
      const link = new URL(a.href);
      if (link.pathname === location.pathname) return;
      if (locate(link)) {
        e.preventDefault();
        send({ go: link.href });
      } else a.target = "_blank";
    });
    addEventListener("hashchange", () => {
      if (location.hash) send({ section: location.hash.slice(1) });
    });
    addEventListener("sample-anchor", (e) =>
      send({ section: (e as CustomEvent<string>).detail }),
    );
    addEventListener("sample-brand", (e) =>
      send({ brand: (e as CustomEvent<string>).detail }),
    );
    addEventListener("sample-theme", (e) =>
      send({ theme: (e as CustomEvent<string>).detail }),
    );
    addEventListener(
      "scroll",
      () => {
        if (savePosition()) send({ y: scrollY, tab: section() });
      },
      { passive: true },
    );
    addEventListener("load", async () => {
      await document.fonts.ready;
      if (!location.hash || section())
        scrollTo(
          0,
          Number(new URLSearchParams(location.search).get("position")) || 0,
        );
    });
    return;
  }
  const { state, persist } = restore("page"),
    { bar, show } = tree(state, persist, (n) => urlOf(n.path));
  create("strong", bar, {}, "Visual Design");
  create("span", bar, { className: "vd-product" }, product.name);
  create(
    "a",
    bar,
    {
      href: new URL(
        `../02_Visual_Design.html#${product.namespace}/${own}`,
        rootUrl,
      ).href,
    },
    "共通の入口で開く",
  );
  show(product, own);
  const record = () => {
    if (savePosition()) {
      state.y[positionKey(`${product.namespace}/${own}`, section())] = scrollY;
      persist();
    }
  };
  addEventListener("pagehide", record);
  if (tabs.length) addEventListener("scroll", record, { passive: true });
  if (!location.hash || section())
    addEventListener("load", () =>
      scrollTo(
        0,
        state.y[positionKey(`${product.namespace}/${own}`, section())] || 0,
      ),
    );
}
