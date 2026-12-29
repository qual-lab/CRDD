/**
 * 生成した索引（Design_System/index.js）。
 *
 * @packageDocumentation
 * @responsibility 製品・目次・ブランド・試行・画面の所在を、閲覧画面はここだけから知る。
 * @trace ARCH-000003
 */
import type { Interface } from "../../contracts/interface.ts";
import type { Placement } from "../../contracts/placement.ts";
import type { Linked } from "../../contracts/relations.ts";
export type Page = {
  id: string;
  parent: string;
  name: string;
  path: string;
  category?: string;
  lead?: string;
  relations?: readonly Linked[];
  structure?: readonly Placement[];
  /** 公開 Interface。入口の名前ごと。 */
  contract?: Interface;
  custom?: boolean;
  /** 生成はできるが確かめたい点。 */
  notices?: readonly string[];
  owner?: string;
};
export type Brand = {
  name: string;
  defaultTheme: string;
  reason?: string;
  logo?: string;
  themes: Record<string, { name: string }>;
};
export type Place = {
  id: string;
  name: string;
  path: string;
  /** 番号を持たない、生成した一覧。 */
  listed?: true;
};
export type Product = {
  id: string;
  namespace: string;
  name: string;
  base: string;
  defaultBrand: string;
  brands: Record<string, Brand>;
  pages: Page[];
  trials: Place[];
  screens: Place[];
};
declare global {
  interface Window {
    visualIndex?: { products: Product[] };
    installTrialSettings?: typeof import("./channel.ts").installTrialSettings;
  }
}
export const products: readonly Product[] = window.visualIndex?.products ?? [];
const script = document.querySelector<HTMLScriptElement>(
  'script[src$="Viewer/viewer.js"]',
);
/** 出力フォルダー（Design_System）の先頭。 */
export const rootUrl = new URL("../", script?.src ?? location.href);
const place = (url: URL) =>
  (location.protocol === "file:" ? "file://" : url.origin) + url.pathname;
export const urlOf = (path: string): string => new URL(path, rootUrl).href;
/** 目次の一行。path は出力フォルダーからの相対位置で、見出しだけの行は空。 */
export type Node = {
  id: string;
  parent: string;
  name: string;
  path: string;
  alias: string;
};
export function nodesOf(p: Product): Node[] {
  const nodes: Node[] = [],
    has = (id: string) => nodes.some((x) => x.id === id),
    add = (id: string, parent: string, name: string, path = "", alias = "") => {
      nodes.push({ id, parent, name, path, alias });
    };
  const split = p.pages.some((x) => x.custom);
  add("system", "", "Design System");
  for (const page of p.pages) {
    let parent = page.parent || "system";
    if (parent === "components") {
      const set = split
          ? page.custom
            ? "set-custom"
            : "set-standard"
          : "components",
        category = `category-${split ? `${set}-` : ""}${page.category}`;
      if (split && !has(set))
        add(
          set,
          "components",
          page.custom ? "Custom（UDC）" : "Standard（CMP）",
        );
      if (page.category && !has(category)) add(category, set, page.category);
      parent = page.category ? category : set;
    }
    add(page.id, parent, page.name, p.base + page.path, page.owner);
  }
  if (p.trials.length) {
    add("trials", "", "Trials");
    for (const t of p.trials)
      add(`trial-${t.id}`, "trials", `${t.id}：${t.name}`, t.path);
  }
  if (p.screens.length) {
    add("screens", "", "Screens");
    for (const s of p.screens) {
      const own = s.id === p.id;
      add(
        s.id,
        own ? "screens" : p.id,
        own ? `${s.id}：${s.name}` : s.listed ? s.name : `${s.name} · ${s.id}`,
        s.path,
      );
    }
  }
  return nodes;
}
const known = new Map(
  products.flatMap((product) =>
    nodesOf(product)
      .filter((x) => x.path)
      .map(
        (node) =>
          [place(new URL(urlOf(node.path))), { product, node }] as const,
      ),
  ),
);
export const locate = (
  url: URL,
): { product: Product; node: Node } | undefined => known.get(place(url));
/** いま開いているページ。共通の入口（02_Visual_Design.html）では未定。 */
export const here = locate(new URL(location.href));
export const usable = (p: Product): Record<string, string> =>
  Object.fromEntries(
    Object.entries(p.brands)
      .filter(([, b]) => !b.reason)
      .map(([id, b]) => [id, b.name]),
  );
export const themesOf = (p: Product, brand: string): Record<string, string> =>
  Object.fromEntries(
    Object.entries(p.brands[brand]?.themes ?? {}).map(([id, t]) => [
      id,
      t.name,
    ]),
  );
/** 外枠が選んだ製品・ブランド・テーマを受け取る出来事と、ページの側で変えたことを知らせる出来事。 */
export const axesEvent = "design-axes";
export type Axes = { brand?: string; theme?: string };
export const embedded =
  window !== parent && new URLSearchParams(location.search).has("embed");
