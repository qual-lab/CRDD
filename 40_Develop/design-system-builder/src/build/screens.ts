/**
 * 画面の出力。
 *
 * @responsibility 画面の定義書の本文と、見本を開く場所からページを作り、UI の構成と利用関係のページを登録から作る。
 * @trace ARCH-000003
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { must } from "../contracts/must.ts";
import { type Warning, warningText } from "../contracts/notice.ts";
import type { Product } from "../registry/collect.ts";
import type { Usage } from "../registry/usage.ts";
import type { FlowPage } from "../viewer/screens/flow.ts";
import type { Usage as Shown } from "../viewer/screens/usage.ts";
import { type Article, chapterHtml } from "./article.ts";
import type { FlowBook } from "./flow.ts";
import { data, escapeHtml, page, source, up } from "./html.ts";
import type { Materials } from "./icons.ts";
import { type PageRecord, pageOfScreen, type ScreenPage } from "./pages.ts";

/** 見本の表示の選択肢。置く側があるときは、それを含む表示を先に置き、直接のリンクの既定にする。 */
const viewsFor = (s: ScreenPage): Record<string, string> => ({
  ...Object.fromEntries(
    s.launches.map((l) => [
      l.key,
      s.launches.filter((x) => x.from === l.from).length > 1
        ? `${l.from} を含む（${l.at}）`
        : `${l.from} を含む`,
    ]),
  ),
  single: "画面だけ",
});
/** 画面遷移のページ。 */
export const flowPath = (ui: string): string => `Screens/${ui}/flow.html`;
export function writeScreens(
  { ui, placers }: Product,
  usage: Usage,
  screens: readonly ScreenPage[],
  pages: readonly PageRecord[],
  name: string,
  label: (id: string) => string,
  article: Article,
  materials: Materials,
  out: string,
  warnings: readonly Warning[],
  book: FlowBook,
): void {
  const base = `Products/${ui.namespace}/`;
  for (const s of screens) {
    const { path } = s,
      css = `${dirname(path)}/${s.id}.css`;
    mkdirSync(join(out, dirname(path)), { recursive: true });
    // ほかの製品が置いた表示は、その製品のページへ案内する。
    const placed = (s.owner === ui.id ? (placers[s.id] ?? []) : []).map(
      (id) => ({
        name: `${id} を含む表示`,
        path: `${"../".repeat(path.split("/").length - 1)}${pageOfScreen(id, s.owner, s.id)}`,
      }),
    );
    const { document: d } = s;
    writeFileSync(
      join(out, path),
      page(
        path,
        s.name,
        { "data-owner": s.owner, "data-id": s.id },
        {
          styles: [
            `${base}themes.css`,
            `${base}system.css`,
            ...[`${base}application.css`, css].filter((x) =>
              existsSync(join(out, x)),
            ),
          ],
          scripts: [
            `${base}system.js`,
            `${base}application.js`,
            `${dirname(path)}/${s.id}.js`,
          ],
        },
        // 説明（.doc）と操作（#tools）・見本の並び（#views）を閲覧画面が使い、見本だけを開くときは説明を外して main.product を表示する。
        `\n<div class="doc"><div class="top"><div><div class="eyebrow">${s.id} ／ 第${s.revision}版・${escapeHtml(s.state)}</div><h1 id="title">${escapeHtml(d.name)}</h1></div><div id="tools" class="controls"></div></div>\n` +
          `<div class="spec"><aside>\n${article(d, path, []).map(chapterHtml).join("\n")}\n` +
          `<p class="muted">${escapeHtml(s.assetVersion)} ／ ${source(label(s.id))} ／ <a href="${up(path)}Screens/${ui.id}/index.html#ref-${s.id}">直接・内包利用と版</a> ／ <a href="${up(path)}${flowPath(ui.id)}?scene=${s.id}">画面遷移</a></p></aside>` +
          '<div><div id="views"></div></div></div></div>\n' +
          `<main class="product" hidden data-id="${s.id}" data-view-choices="${escapeHtml(JSON.stringify(viewsFor(s)))}"` +
          (placed.length
            ? ` data-elsewhere="${escapeHtml(JSON.stringify(placed))}"`
            : "") +
          '><div id="screen"></div></main>\n',
      ),
    );
  }
  // 描く UI も画面も持たないとき（共通の標準）には、画面の章を作らない。
  if (!usage.views.length) return;
  const path = `Screens/${ui.id}/index.html`,
    from = (p: string) => `../../${p}`,
    paths = new Map(screens.map((s) => [s.id, s.path]));
  const shown: Shown = {
    parts: usage.parts.map(({ part, revision, assetVersion, relations }) => {
      const at = must(pages.find((p) => p.owner === part.id));
      return {
        id: part.id,
        name: at.name,
        revision,
        definition: label(part.id),
        assetVersion,
        path: from(base + at.path),
        relations,
      };
    }),
    views: usage.views.map((v) => ({
      id: v.id,
      kind: v.kind,
      name: v.name,
      ...(paths.has(v.id) ? { path: from(must(paths.get(v.id))) } : {}),
      parts: v.parts,
      views: v.views,
      routes: v.routes,
      placed: v.placed,
      structure: v.structure,
      contract: v.contract,
    })),
    materials,
    warnings: warnings.map(warningText),
  };
  const guides = pages.filter((p) => p.owner === ui.id && p.source);
  const body =
    '<div class="doc"><main data-usage-index>\n<div class="top"><div><div class="eyebrow">' +
    ui.id +
    "</div><h1>" +
    escapeHtml(name) +
    " の構成と利用関係</h1></div></div>\n" +
    '<section id="composition"><h2>UI と画面</h2><p>UI が、部品と画面を置いて一つのアプリケーションを組み立てます。画面は、置く UI を知りません。定義は ' +
    source(label(ui.id)) +
    "。</p>" +
    (guides.length
      ? "<p>UI の設計：" +
        guides
          .map(
            (p) =>
              '<a href="' +
              from(base + p.path) +
              '">' +
              escapeHtml(p.name) +
              "</a>",
          )
          .join("、") +
        "</p>"
      : "") +
    "<div data-views></div></section>\n" +
    `<p><a href="flow.html">画面遷移と確認・通知</a>で、操作ごとの行き先と、出る確認を確かめられます。</p>` +
    '<section id="usage"><h2>部品と、使う UI・画面</h2><p>直接の利用と、画面や部品を経由する利用を分けて示します。同じ UI・画面へ複数の経路で届く部品も、利用者は一つとして数えます。</p><div class="usage"></div></section>\n' +
    '<section id="structure"><h2>構成</h2><p>UI と画面の定義から作った、配置・差し込み先・条件・繰り返しと、渡した値・通知の行き先です。</p><div data-structure></div></section>\n' +
    '<section id="interface"><h2>公開Interface</h2><p>UI と画面が外へ約束するものと、差し込み先が中身に求めるものです。定義から作っています。</p><div data-contract></div></section>\n' +
    '<section id="notices"><h2>確かめたい点</h2><p>生成はできるが、使っていない候補・今は効かない値・理由の記載がないものです。</p><div data-warnings></div></section>\n' +
    '<section id="materials"><h2>図柄の利用先</h2><div data-materials></div></section>\n' +
    data("usageData", shown) +
    "</main></div>";
  mkdirSync(join(out, "Screens", ui.id), { recursive: true });
  writeFileSync(
    join(out, path),
    page(path, `${name} の構成と利用関係`, {}, {}, body),
  );
  const shownFlow: FlowPage = {
      ...book,
      names: Object.fromEntries(
        usage.views.map((v) => [
          v.id,
          v.id === ui.id ? name : v.name.replace(v.id, "").trim(),
        ]),
      ),
      pages: Object.fromEntries([
        ...screens.map((s) => [s.id, from(s.path)]),
        [ui.id, "index.html"],
      ]),
      samples: Object.fromEntries(
        screens.map((s) => [
          s.id,
          Object.entries(viewsFor(s)).map(([k, title]) => ({
            name: title,
            path: `${from(s.path)}?view=${encodeURIComponent(k)}`,
          })),
        ]),
      ),
    },
    title = `${name} の画面遷移と確認・通知`;
  writeFileSync(
    join(out, flowPath(ui.id)),
    page(
      flowPath(ui.id),
      title,
      {},
      {},
      '<div class="doc"><main data-flow>\n<div class="top"><div><div class="eyebrow">' +
        ui.id +
        "</div><h1>" +
        escapeHtml(title) +
        "</h1></div></div>\n" +
        '<section id="flow"><h2>画面遷移</h2><p>UI と画面の定義から作った図です。場面は、行き先として分かり、そこで確認や操作ができる表示の単位です。同時に見える並べ方の違いは、一つの場面として扱います。画面を開く・主表示を切り替えるなど、囲みの中へ入る移動は囲みで示し、線は引きません。場面を選ぶと、出入りする移動だけを強調し、下に条件と根拠を示します。</p>' +
        '<div class="controls" data-flow-tools></div>' +
        '<p class="flowLegend"><span class="sure">定義から確定した移動</span><span class="maybe">条件による候補</span><span class="within">閉じた画面の中の、確認・重ねた表示</span><span class="out">続きは外が決める要求</span></p>' +
        '<div class="flowBoard" data-flow-board role="group" aria-label="画面遷移の図"></div>' +
        '<div class="flowDetail" data-flow-detail aria-live="polite"></div><div data-flow-list></div></section>\n' +
        '<section id="messages"><h2>確認・通知の一覧</h2><p>UI と画面が名前を付けて書いた Message です。優先順位は Critical・High・Normal・Low の順で、同じ順位の中は数の大きいものを先に見せます。画面の中の結果・誤り・空の表示は含みません。</p><div data-flow-messages></div></section>\n' +
        '<section id="limits"><h2>定義だけでは決まらない所</h2><p>外の処理の結果と、組み込む側が決める行き先は、ここでは確定しません。「入口だけ」には、行き先の画面がまだ定義にないもの、頼んだ後の表示を組み込む側が決めるもの、この条件では画面を置かず、ほかの条件で置くものがあります。最後のものは決まっているため、下の一覧には出しません。同じ画面のまま対象だけが替わる変更は、移動として示しません。画面全体を追いきれなかったときは、その所をこの一覧に示します。業務仕様（BHV）との明示の対応がないものは、結び付けずに残しています。</p><div data-flow-limits></div></section>\n' +
        data("flowData", shownFlow) +
        "</main></div>",
    ),
  );
}
