/**
 * UI・画面・部品の利用関係。
 *
 * @responsibility UI と画面について、使う部品と、それを置く側を分けて示す。直接の利用と、画面・部品を経由する利用も分ける。
 * @trace ARCH-000003
 */

import type { IconPoint, Materials } from "../../build/icons.ts";
import type { Linked } from "../../contracts/relations.ts";
import { relationKinds } from "../../contracts/relations.ts";
import type { ViewRecord } from "../../registry/usage.ts";
import { type ContractGroup, contractGroups } from "../common/contract.ts";
import { create, find } from "../common/dom.ts";
import {
  connectionTexts,
  kindNames,
  placementText,
  placesText,
} from "../common/structure.ts";
export type UsedPart = {
  id: string;
  name: string;
  revision: number;
  definition: string;
  assetVersion: string;
  path: string;
  relations: readonly Linked[];
};
export type UsedView = Pick<
  ViewRecord,
  | "id"
  | "kind"
  | "name"
  | "parts"
  | "views"
  | "routes"
  | "placed"
  | "structure"
  | "contract"
> & {
  /** 画面定義のページ。UI と、別の製品の画面は持たない。 */
  path?: string;
};
export type Usage = {
  parts: readonly UsedPart[];
  views: readonly UsedView[];
  materials: Materials;
  warnings: readonly string[];
};
export function usage(root: HTMLElement): void {
  const { parts, views, materials, warnings } = JSON.parse(
      find("script.usageData", root).textContent ?? "",
    ) as Usage,
    box = find(".usage", root),
    byId = new Map(parts.map((p) => [p.id, p])),
    viewOf = new Map(views.map((v) => [v.id, v]));
  const link = (row: Element, url: string, label: string) =>
      create("a", row, { href: url }, label),
    name = (id: string) => byId.get(id)?.name ?? viewOf.get(id)?.name ?? id;
  const laid = find("[data-views]", root);
  for (const v of views) {
    const row = create("div", laid, { className: "part", id: `ref-${v.id}` });
    create("strong", row, {}, v.name);
    if (v.path) link(row, v.path, "画面定義");
    const list = (title: string, ids: readonly string[], empty: string) => {
      const line = create("div", row, { className: "children" });
      create("span", line, {}, title);
      for (const id of ids) link(line, `#ref-${id}`, name(id));
      if (!ids.length) create("span", line, {}, empty);
    };
    const what = v.kind === "ui" ? "この UI " : "この画面";
    const above = create("div", row, { className: "children" });
    create("span", above, {}, `${what}を配置する UI`);
    for (const u of v.placed)
      link(
        above,
        `#ref-${u.from}`,
        u.places
          .map(
            (p) =>
              `${p.in} の ${p.at}${p.when ? `（${p.when}）` : ""}${p.each ? `（${p.each} ごと）` : ""}`,
          )
          .join(" → "),
      );
    if (!v.placed.length)
      create(
        "span",
        above,
        {},
        v.kind === "ui" ? "なし（起点の UI）" : "なし（単体で表示できる）",
      );
    if (v.views.length || v.kind === "ui")
      list(`${what}が配置する画面・UI`, v.views, "なし");
    list(`${what}が使う部品`, v.parts, "なし");
  }
  for (const part of parts) {
    const row = create("div", box, { className: "part", id: `ref-${part.id}` });
    create(
      "strong",
      row,
      {},
      `${part.id}　${part.name} · 第${part.revision}版`,
    );
    create("code", row, {}, part.definition);
    link(row, part.path, `見本 ${part.assetVersion}`);
    for (const kind of relationKinds) {
      const list = part.relations.filter((r) => r.kind === kind);
      if (!list.length) continue;
      const detail = create("div", row, { className: "children" });
      create("span", detail, {}, kindNames[kind]);
      for (const r of list)
        link(detail, `#ref-${r.id}`, name(r.id)).title = placesText(r.places);
    }
    const containers = parts.filter((p) =>
      p.relations.some((r) => r.id === part.id),
    );
    if (containers.length) {
      const used = create("div", row, { className: "via" });
      create("span", used, {}, "内包先：");
      for (const p of containers) link(used, `#ref-${p.id}`, `${p.name}　`);
    }
    const users = create("div", row, { className: "users" });
    for (const v of views) {
      // 直接と間接の経路をすべて示し、利用者は一つとして数える。
      const route = v.routes[part.id];
      if (!route) continue;
      const paths = [
          ...route.through.flatMap((id) => (viewOf.has(id) ? [] : [id])),
          ...new Set(route.paths.map((p) => p.join(" → "))),
        ],
        use = [
          ...(route.direct ? ["直接"] : []),
          ...paths.map((p) => `${p} 経由`),
        ];
      link(users, v.path ?? `#ref-${v.id}`, `${v.name}　${use.join("・")}`);
    }
    if (!users.children.length)
      users.textContent = "利用する UI・画面の登録なし";
  }
  const material = root.querySelector("[data-materials]");
  if (material) {
    const go = (row: Element, id: string, label: string) =>
        link(row, viewOf.get(id)?.path ?? `#ref-${id}`, label),
      where = (p: IconPoint) =>
        `${p.at}${p.to && p.to !== p.id ? ` → ${name(p.to)}` : ""}${p.either ? "（条件による）" : ""}`,
      row = (title: string, points: readonly IconPoint[]) => {
        const box = create("div", material, { className: "uses" });
        create("strong", box, {}, title);
        for (const id of new Set(points.map((p) => p.id)))
          go(box, id, `指定：${name(id)}`).title = [
            ...new Set(points.filter((p) => p.id === id).map(where)),
          ].join("、");
        return box;
      };
    for (const { key, name: title, direct, contained } of materials.icons) {
      const box = row(`${title}　${key}`, direct);
      box.dataset.symbol = key;
      for (const id of contained) go(box, id, `内包：${name(id)}`);
      if (!direct.length) create("span", box, {}, "名前での指定なし");
    }
    if (materials.dynamic.length)
      row(
        "動的（計算して選ぶため、図柄を特定できない）",
        materials.dynamic,
      ).dataset.symbol = "";
  }
  const drawn = root.querySelector("[data-structure]");
  if (drawn)
    for (const { name: title, structure: list } of views) {
      if (!list.length) continue;
      const all = create("details", drawn);
      create("summary", all, {}, `${title}（${list.length}）`);
      const rows = create("ol", all, { className: "structure" });
      for (const p of list) {
        const row = create("li", rows, {}, placementText(p));
        row.style.marginInlineStart = `${p.depth * 16}px`;
        for (const x of connectionTexts(p)) create("small", row, {}, `　${x}`);
      }
    }
  const promised = root.querySelector("[data-contract]");
  if (promised) {
    const groups = (box: Element, list: readonly ContractGroup[]) => {
      for (const g of list) {
        create("strong", box, {}, g.title);
        const rows = create("ul", box, { className: "contract" });
        for (const r of g.rows) {
          const row = create("li", rows);
          create("code", row, {}, r.name);
          create("span", row, {}, ` ${r.text}`);
          if (r.note) create("small", row, {}, `　${r.note}`);
          if (r.asks) groups(row, r.asks);
        }
      }
    };
    for (const v of views) {
      const all = create("details", promised);
      create("summary", all, {}, v.name);
      groups(all, contractGroups(v.contract));
    }
  }
  const noted = root.querySelector("[data-warnings]");
  if (noted)
    if (!warnings.length) noted.textContent = "ありません";
    else {
      const rows = create("ul", noted);
      for (const x of warnings) create("li", rows, {}, x);
    }
  if (location.hash)
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
