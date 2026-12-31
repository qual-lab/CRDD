/**
 * 製品の目次。
 *
 * @responsibility UI の Guidelines/pages.json と部品の Samples/sample.json の page を継承元から集め、どの製品にもあるページを足す。
 * @trace ARCH-000003
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Interface } from "../contracts/interface.ts";
import { must } from "../contracts/must.ts";
import { type Warning, warningText } from "../contracts/notice.ts";
import type { Placement } from "../contracts/placement.ts";
import type { Linked } from "../contracts/relations.ts";
import { json, type Part, type Product } from "../registry/collect.ts";
import { viewsOf } from "../registry/compositions.ts";
import { leadOf, partDocument } from "../registry/document.ts";
import { capture, type ScreenRecord, type Usage } from "../registry/usage.ts";
import { sampleFile } from "./sample-folder.ts";
import { checkStarts, type Launch, launchesOf } from "./starts.ts";
/** 閲覧の目次に使う、部品ごとの情報。名前と概要は定義書、ほかは Samples/sample.json の page が持つ。 */
export type PartPage = {
  name: string;
  /** 概要。 */
  lead: string;
  category: string;
  path: string;
  /** 見本で確かめる観点。 */
  viewpoint: string;
  /** 一覧での見せ方。 */
  format: string;
};
const written = ["category", "path", "viewpoint", "format"] as const;
export function pageOf(part: Part): PartPage {
  const file = join(part.dir, sampleFile),
    p = (json(file) as { page?: Record<string, unknown> }).page ?? {},
    wrong = [
      ...Object.keys(p).filter(
        (k) => !(written as readonly string[]).includes(k),
      ),
      ...written.filter((k) => !p[k] || typeof p[k] !== "string"),
    ],
    d = partDocument(part.dir);
  if (wrong.length)
    throw Error(
      `見本の page の項目が不正 ${part.id}/${sampleFile} ${wrong.join("・")}`,
    );
  return {
    name: d.name,
    lead: leadOf(d),
    ...(p as unknown as Omit<PartPage, "name" | "lead">),
  };
}
/** 部品のページ。定義書に書いた操作見本の所在と同じこと。 */
function samplePageOf(part: Part): PartPage {
  const page = pageOf(part),
    where = `${part.id}/component_definition.md`,
    sample = capture(
      readFileSync(join(part.dir, "component_definition.md"), "utf8"),
      /^- 操作見本: \[[^\]]+\]\((?:\.\.\/)+Design_System\/([\w/]+\.html)\)\r?$/gm,
      where,
    );
  if (sample !== `Products/${part.namespace}/${page.path}`)
    throw Error(`操作見本の所在が違う ${where} ${sample}`);
  return page;
}
/** 画面のページ。所属する製品のページが正式の場所で、ほかの製品が置いた画面は、その製品の下に作る。 */
export const pageOfScreen = (ui: string, home: string, id: string): string =>
  `Screens/${home === ui ? "" : `${ui}/`}${id}/index.html`;
export type ScreenPage = ScreenRecord & {
  /** 画面のページ（出力フォルダーからの位置）。別の UI に所属する画面は、この製品の中に別に作る。 */
  path: string;
  /** UI を起点に表示する経路。 */
  launches: readonly Launch[];
};
/** 画面ごとのページと、見本を表示する経路。 */
export function screensOf(
  product: Product,
  usage: Usage,
): readonly ScreenPage[] {
  const subjects = new Map(viewsOf(product).map((v) => [v.id, v.subject])),
    origins = product.chain.map((u) => u.id);
  const screens = usage.screens.map((s) => ({
      ...s,
      path: pageOfScreen(product.ui.id, s.owner, s.id),
      launches: launchesOf(s.placed, subjects, origins),
    })),
    launches = screens.flatMap((s) => s.launches);
  for (const u of product.chain) {
    const file = join(u.dir, sampleFile);
    if (!existsSync(file)) continue;
    const { starts = {} } = JSON.parse(readFileSync(file, "utf8")) as {
      starts?: Readonly<Record<string, unknown>>;
    };
    checkStarts(u.id, Object.keys(starts), launches);
  }
  return screens;
}
/** Guidelines/pages.json の一行。question・answer は、案内の先頭の「何を調べるか」の表に使う。 */
type Written = {
  order: number;
  id: string;
  part: string;
  name: string;
  file: string;
  path: string;
  parent: string;
  question?: string;
  answer?: string;
};
export type PageRecord = {
  id: string;
  parent: string;
  name: string;
  path: string;
  part: string;
  order: number;
  owner: string;
  category?: string;
  lead?: string;
  /** 使う部品の技術名と、関係の種類・使う場所。 */
  relations?: Linked[];
  /** 構成の配置。 */
  structure?: readonly Placement[];
  /** 公開 Interface。入口の名前ごと。 */
  contract?: Interface;
  custom?: boolean;
  /** 生成はできるが、確かめたい点。 */
  notices?: readonly string[];
  source?: string;
  question?: string;
  answer?: string;
};
const fields = [
  "order",
  "id",
  "part",
  "name",
  "file",
  "path",
  "parent",
  "question",
  "answer",
];
/** 本文を持たず、値と登録から組み立てるページ。 */
const made: readonly Omit<PageRecord, "owner">[] = [
  {
    order: 75,
    id: "assets",
    parent: "",
    name: "Assets",
    path: "Assets/index.html",
    part: "Assets",
    lead: "製品が使えるロゴ・図柄・画像・フォントを、所属と権利表記から確認できます。",
  },
  {
    order: 76,
    id: "icons",
    parent: "assets",
    name: "Icons",
    path: "Icons/index.html",
    part: "Icons",
    lead: "用途から図柄を探し、ブランド素材と一緒に確認します。",
  },
  // 定義が同じ ID の案内を持つときは、それを使う。
  {
    order: 100,
    id: "tokens",
    parent: "",
    name: "Tokens",
    path: "Tokens/index.html",
    part: "Tokens",
    lead: "配色と、値の由来・影響先を確認できます。",
  },
  {
    order: 101,
    id: "palette",
    parent: "tokens",
    name: "Color Palette",
    path: "Tokens/palette.html",
    part: "Palette",
    lead: "選んだブランドとテーマの設計結果から作る配色の一覧です。ここでは値を編集しません。",
  },
  {
    order: 102,
    id: "semantic",
    parent: "tokens",
    name: "Semantic",
    path: "Tokens/semantic.html",
    part: "Semantic",
    lead: "用途・状態とテーマを交差させ、値の由来と変更の影響先を確認します。",
  },
  {
    order: 105,
    id: "strings",
    parent: "",
    name: "Strings",
    path: "Strings/index.html",
    part: "Strings",
    lead: "画面に出る文言を、意味ごとに確認します。ブランドとロケールごとの訳、訳の出どころ、使っている場所をたどれます。",
  },
  {
    order: 110,
    id: "components",
    parent: "",
    name: "Components",
    path: "Components/index.html",
    part: "Components",
    lead: "用途から部品を探し、名前から状態や使い分けを確認できます。",
  },
];
export function pagesOf(
  product: Product,
  usage: Usage,
  warnings: readonly Warning[],
): PageRecord[] {
  const pages: PageRecord[] = [];
  for (const ui of product.chain) {
    const file = join(ui.dir, "Guidelines/pages.json");
    if (!existsSync(file)) continue;
    for (const x of json<Written[]>(file)) {
      if (
        Object.keys(x).some((k) => !fields.includes(k)) ||
        !x.id ||
        !x.part ||
        !x.name ||
        !/^[\w-]+\.html$/.test(x.file) ||
        !/^(?:[\w-]+\/)+[\w-]+\.html$/.test(x.path)
      )
        throw Error(`ページの登録が不正 ${file} ${x.id}`);
      const { file: body, ...page } = x,
        source = join(ui.dir, "Guidelines", body);
      if (!existsSync(source)) throw Error(`ページの本文がない ${source}`);
      pages.push({ ...page, owner: ui.id, source });
    }
  }
  pages.push(
    ...made
      .filter((p) => p.id !== "tokens" || !pages.some((x) => x.id === p.id))
      .map((p) => ({ ...p, owner: must(product.chain[0]).id })),
  );
  pages.sort((a, b) => a.order - b.order);
  const key = new Map(product.parts.map((p) => [p.id, p.key])),
    shown = new Map(product.parts.map((p) => [p.id, samplePageOf(p)])),
    order = [...new Set([...shown.values()].map((p) => p.category))],
    rank = (id: string) => order.indexOf(must(shown.get(id)).category);
  const parts = [...usage.parts].sort(
    (a, b) => rank(a.part.id) - rank(b.part.id),
  );
  for (const [i, { part, relations, structure, contract }] of parts.entries()) {
    const page = must(shown.get(part.id));
    pages.push({
      order: 1000 + i,
      id: part.key,
      parent: "components",
      name: page.name,
      path: page.path,
      part: part.key,
      owner: part.id,
      category: page.category,
      lead: page.lead,
      relations: relations.map((r) => ({
        id: must(key.get(r.id)),
        kind: r.kind,
        places: r.places,
      })),
      structure,
      contract,
      ...some(
        "notices",
        warnings
          .filter((w) => w.owner.split(" ")[0] === part.id)
          .map(warningText),
      ),
      custom: part.ui !== must(product.chain[0]).id,
    });
  }
  return check(pages);
}
const some = <K extends string>(
  key: K,
  list: readonly string[],
): { [P in K]?: readonly string[] } =>
  (list.length ? { [key]: list } : {}) as { [P in K]?: readonly string[] };
function check(pages: PageRecord[]): PageRecord[] {
  for (const field of ["id", "path"] as const) {
    const seen = new Map<string, string>();
    for (const p of pages) {
      const old = seen.get(p[field]);
      if (old)
        throw Error(
          "目次の重複 " +
            field +
            " " +
            p[field] +
            "：" +
            old +
            " と " +
            p.owner,
        );
      seen.set(p[field], p.owner);
    }
  }
  for (const p of pages) {
    const path = [p.id];
    for (let at = p.parent; at; ) {
      const up = pages.find((x) => x.id === at);
      if (!up) throw Error(`目次の親がない ${[...path, at].join(" → ")}`);
      if (path.includes(at))
        throw Error(`目次の循環 ${[...path, at].join(" → ")}`);
      path.push(at);
      at = up.parent;
    }
  }
  return pages;
}
