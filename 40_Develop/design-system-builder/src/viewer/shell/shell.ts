/**
 * 全製品に共通の入口（02_Visual_Design.html）。
 *
 * @responsibility 製品 → ブランド → テーマの選択を全章へ渡し、目次から選んだページを枠に開く。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";
import { trusted } from "../common/channel.ts";
import { chooseFrom } from "../common/choice.ts";
import { create, field } from "../common/dom.ts";
import {
  locate,
  nodesOf,
  type Product,
  products,
  themesOf,
  urlOf,
  usable,
} from "../common/index.ts";
import { type Notice, type Order, positionKey } from "./page.ts";
import { restore } from "./state.ts";
import { tree } from "./tree.ts";

type Open = {
  frame: HTMLIFrameElement;
  id: string;
  system: boolean;
  sent: string;
};
type Target = { product: Product; id: string; anchor: string };
export function shell(): void {
  const { body } = document,
    query = new URLSearchParams(location.search);
  if (!products.length) {
    create(
      "p",
      body,
      {},
      "表示できる製品がありません。Design System Builder で Design_System を生成してください。",
    );
    return;
  }
  const { state, persist } = restore("shell"),
    namespace = (name: string | null | undefined) =>
      products.find((p) => p.namespace === name);
  /** 画面を持つ製品から始める。 */
  let product =
    namespace(query.get("product")) ??
    namespace(state.product) ??
    products.find((p) => p.screens.length) ??
    must(products[0]);
  for (const key of ["brand", "theme"] as const)
    if (query.has(key)) state[key] = must(query.get(key));
  const hashOf = (p: Product, id: string, anchor = "") =>
    `#${p.namespace}/${id}${anchor ? `~${anchor}` : ""}`;
  const { bar, show } = tree(state, persist, (n) => hashOf(product, n.id)),
    picks = document.createElement("div");
  const mark = create("img", bar, { alt: "" });
  create("strong", bar, {}, "Visual Design");
  bar.append(picks);
  picks.className = "vd-picks";
  const axes = () => {
    const brand = chooseFrom(
      usable(product),
      state.brand,
      product.defaultBrand,
    ).value;
    return {
      brand,
      theme: chooseFrom(
        themesOf(product, brand),
        state.theme,
        product.brands[brand]?.defaultTheme,
      ).value,
    };
  };
  let current: Open | undefined,
    cursor: number = history.state?.readerStep ?? 0;
  const opened = new Map<string, Open>();
  function pickers() {
    const { brand, theme } = axes(),
      logo = product.brands[brand]?.logo;
    picks.replaceChildren();
    const p = field(
      picks,
      "product",
      "製品",
      Object.fromEntries(products.map((x) => [x.namespace, x.name])),
      product.namespace,
      () => {
        location.hash = hashOf(
          must(namespace(p.value)),
          state.page?.[p.value]?.split("~")[0] ??
            start(must(namespace(p.value))),
        );
      },
    );
    const b = field(picks, "brand", "ブランド", usable(product), brand, () =>
        choose({ brand: b.value }),
      ),
      t = field(picks, "theme", "テーマ", themesOf(product, brand), theme, () =>
        choose({ theme: t.value }),
      );
    mark.hidden = !logo;
    if (logo) mark.src = urlOf(logo);
  }
  function choose(next: { brand?: string; theme?: string }) {
    Object.assign(state, next);
    persist();
    pickers();
    order();
  }
  /** 表示中のページへ選択を渡す。同じ選択は重ねて送らない（ページの側が断った選択を繰り返さない）。 */
  function order() {
    if (!current) return;
    const set = axes(),
      key = JSON.stringify(set);
    if (current.sent === key) return;
    current.sent = key;
    current.frame.contentWindow?.postMessage(
      { reader: current.id, set } satisfies Order,
      "*",
    );
  }
  const start = (p: Product) => nodesOf(p).find((x) => x.path)?.id ?? "";
  function read(): Target | undefined {
    const [path = "", anchor = ""] = decodeURIComponent(
        location.hash.slice(1),
      ).split("~"),
      cut = path.indexOf("/"),
      named = cut < 0 ? undefined : namespace(path.slice(0, cut)),
      id = named ? path.slice(cut + 1) : path;
    const has = (p: Product) => nodesOf(p).some((x) => x.id === id && x.path),
      owner = named
        ? has(named)
          ? named
          : undefined
        : has(product)
          ? product
          : products.find(has);
    if (owner) return { product: owner, id, anchor };
    const alone = namespace(path);
    if (alone)
      return {
        product: alone,
        id: state.page?.[alone.namespace] ?? start(alone),
        anchor,
      };
    return id === "trials" || id === "screens" ? chapter(id) : undefined;
  }
  function chapter(id: string): Target | undefined {
    for (const p of [product, ...products]) {
      const node = nodesOf(p).find((x) => x.parent === id && x.path);
      if (node) return { product: p, id: node.id, anchor: "" };
    }
    return;
  }
  function route(event?: Event) {
    const target = read() ?? { product, id: start(product), anchor: "" },
      { id, anchor } = target,
      step = history.state?.readerStep;
    if (Number.isSafeInteger(step)) cursor = step;
    else {
      if (event) cursor++;
      history.replaceState(
        { ...history.state, readerStep: cursor },
        "",
        hashOf(target.product, id, anchor),
      );
    }
    product = target.product;
    const node = must(nodesOf(product).find((x) => x.id === id)),
      place = `${product.namespace}/${id}`,
      system = node.path.startsWith(product.base);
    state.product = product.namespace;
    state.page = {
      ...state.page,
      [product.namespace]: id + (anchor ? `~${anchor}` : ""),
    };
    persist();
    pickers();
    show(product, id);
    document.title = `${node.name} · ${product.name} | Visual Design`;
    if (current && opened.get(place) === current) {
      order();
      if (anchor)
        current.frame.contentWindow?.location.replace(
          anchored(current.frame.src, anchor),
        );
      return;
    }
    if (current) {
      // 試行と画面は、入力と下書きを失わないよう枠ごと残す。設計資料は開くたびに作り直す。
      if (current.system) {
        current.frame.remove();
        opened.delete([...opened].find(([, o]) => o === current)?.[0] ?? "");
      } else current.frame.hidden = true;
      current = undefined;
    }
    const kept = opened.get(place);
    if (kept) {
      current = kept;
      kept.frame.hidden = false;
      order();
      if (anchor)
        kept.frame.contentWindow?.location.replace(
          anchored(kept.frame.src, anchor),
        );
      return;
    }
    const set = axes(),
      src = new URL(urlOf(node.path));
    src.searchParams.set("embed", "1");
    for (const [k, v] of Object.entries(set)) if (v) src.searchParams.set(k, v);
    if (!event)
      for (const k of ["state", "data", "width", "height", "variant"])
        if (query.has(k)) src.searchParams.set(k, must(query.get(k)));
    src.searchParams.set(
      "position",
      String(state.y[positionKey(place, anchor)] ?? 0),
    );
    if (anchor) src.hash = anchor;
    const frame = create("iframe", body, {
      className: "vd-frame",
      title: node.name,
    });
    current = { frame, id, system, sent: JSON.stringify(set) };
    opened.set(place, current);
    frame.src = src.href;
  }
  const anchored = (src: string, anchor: string) => {
    const url = new URL(src);
    url.hash = anchor;
    return url.href;
  };
  addEventListener("message", (e) => {
    const from = [...opened].find(
        ([, o]) => o.frame.contentWindow === e.source,
      ),
      m = e.data as Notice | undefined;
    if (!from || !trusted(e.origin) || m?.reader !== from[1].id) return;
    const [place, open] = from;
    if (typeof m.y === "number" && Number.isFinite(m.y)) {
      state.y[
        positionKey(
          place,
          typeof m.tab === "string" && /^[\w-]+$/.test(m.tab) ? m.tab : "",
        )
      ] = m.y;
      persist();
    }
    if (open !== current) return;
    if (typeof m.section === "string" && /^[\w-]+$/.test(m.section)) {
      history.replaceState(
        history.state,
        "",
        hashOf(product, open.id, m.section),
      );
      state.page = {
        ...state.page,
        [product.namespace]: `${open.id}~${m.section}`,
      };
      persist();
    }
    if (typeof m.go === "string") {
      const url = new URL(m.go),
        found = locate(url);
      if (found)
        location.hash = hashOf(
          found.product,
          found.node.id,
          /^#[\w-]+$/.test(url.hash) ? url.hash.slice(1) : "",
        );
    }
    const brand =
        typeof m.brand === "string" && Object.hasOwn(usable(product), m.brand)
          ? m.brand
          : undefined,
      theme =
        typeof m.theme === "string" &&
        Object.hasOwn(themesOf(product, brand ?? axes().brand), m.theme)
          ? m.theme
          : undefined;
    if (brand || theme) {
      Object.assign(state, brand ? { brand } : {}, theme ? { theme } : {});
      open.sent = JSON.stringify(axes());
      persist();
      pickers();
    }
  });
  history.scrollRestoration = "manual";
  addEventListener("hashchange", route);
  if (!location.hash)
    history.replaceState(
      null,
      "",
      location.pathname +
        location.search +
        hashOf(product, state.page?.[product.namespace] ?? start(product)),
    );
  route();
  if (state.tree)
    must(document.querySelector(".vd-tree")).scrollTop = state.tree;
}
