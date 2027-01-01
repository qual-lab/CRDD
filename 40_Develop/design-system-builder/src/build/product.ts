/**
 * 一つの製品の出力。
 *
 * @responsibility 論理・値・描画の束を作り、ページ・素材・試行・画面・索引を書く。製品ごとに別のプロセスで動かし、モジュールの表を混ぜない。
 * @trace ARCH-000003
 */

import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Structure } from "../contracts/attributes.ts";
import { must, slash } from "../contracts/must.ts";
import { type Warning, warn, warnings } from "../contracts/notice.ts";
import { type Stage, stageOf } from "../contracts/policy.ts";
import { type Base, prefix } from "../contracts/roles.ts";
import { type Strings, stringState } from "../contracts/strings.ts";
import { type Asset, assetsOf, fontFaces } from "../registry/assets.ts";
import { type Context, fromWork, head, put } from "../registry/context.ts";
import { kept, withoutLead } from "../registry/document.ts";
import { register } from "../registry/hooks.ts";
import {
  type StringIndex,
  stringIndex,
  translationSheet,
} from "../registry/string-index.ts";
import { stringReport } from "../registry/string-usage.ts";
import { nameOf, type Usage, usageOf } from "../registry/usage.ts";
import { materialVariable, variable } from "../renderers/web/bindings.ts";
import type { Product as Listed } from "../viewer/common/index.ts";
import { type Article, articleOf, chapterHtml, reachOf } from "./article.ts";
import { bundle } from "./bundle.ts";
import { flowBook, type Reading } from "./flow.ts";
import { generate, lay, show } from "./generate.ts";
import { escapeHtml, page, source } from "./html.ts";
import { type Materials, materialsOf } from "./icons.ts";
import {
  type PageRecord,
  pagesOf,
  type ScreenPage,
  screensOf,
} from "./pages.ts";
import { generatedOf, prepare } from "./prepare.ts";
import { sampleFile } from "./sample-folder.ts";
import { flowPath, writeScreens } from "./screens.ts";
import { type Runtime, tokenFiles } from "./tokens.ts";
import { writeTrials } from "./trials.ts";
import { project } from "./types.ts";
import { wordsModule } from "./words.ts";

const src = resolve(import.meta.dirname, "..");
type Brand = {
  name: string;
  logo: string;
  image: string;
  reason?: string;
  defaultTheme: string;
  assets: Record<string, string>;
  themes: Record<string, { name: string; logo?: string; image?: string }>;
};
/** 面の質感を描く要素。どの部品も持たなければ、接続を組み立てずに空を返す。 */
async function cladIn({
  definitions,
}: Pick<Structure, "definitions">): Promise<
  (owner: string) => readonly string[]
> {
  if (
    !definitions.some((d) =>
      d.attributes.some((a) => a.property === "Material"),
    )
  )
    return () => [];
  const { connected } = (await import(
    "../renderers/web/compiler.ts"
  )) as typeof import("../renderers/web/compiler.ts");
  return (owner) =>
    connected.drawn.flatMap((x) =>
      x.owner === owner && x.cssProperty === materialVariable
        ? (x.target.match(/\.[\w-]+/g) ?? [])
        : [],
    );
}
/** 定義から、公開契約・描き方・型検査の設定までを作業領域へ作る。 */
export async function compose(
  root: string,
  id: string,
  area: string,
): Promise<{
  context: Context;
  logical: string;
  usage: Usage;
  index: StringIndex;
  materials: Materials;
  reading: Reading;
}> {
  const context = prepare(root, id, area);
  register(context.modules);
  const { logical: structure } = (await import(
    "../registry/logical.ts"
  )) as typeof import("../registry/logical.ts");
  const { layeredOf, movesIn, resolve } = (await import(
      "../resolver/resolve.ts"
    )) as typeof import("../resolver/resolve.ts"),
    resolved = resolve(),
    asks = {
      moves: movesIn(resolved),
      clad: await cladIn(structure),
    };
  const { strings } = (await import(
      pathToFileURL(must(context.modules["@product/strings"])).href
    )) as { strings: Strings },
    report = stringReport(strings, context.product, structure.definitions);
  put(
    join(context.work, "words.ts"),
    wordsModule(
      strings,
      fromWork(context.work)(join(src, "contracts/strings.ts")),
    ),
  );
  await generate(context, structure.definitions, asks, strings);
  await lay(context, structure.definitions, asks, strings);
  await show(context, structure.definitions, asks);
  const { symbols } = (await import(
    pathToFileURL(must(context.modules["@crdd/design/icons"])).href
  )) as { symbols: Record<string, { name: string }> };
  const usage = usageOf(context.product, structure.definitions),
    materials = materialsOf(context.product, usage, symbols);
  const index = stringIndex(strings, report, usage);
  put(
    join(context.work, "string-index.ts"),
    `${head}import type {StringIndex} from ${fromWork(context.work)(join(src, "registry/string-index.ts"))}\nexport const index:StringIndex=${JSON.stringify(index)}\n`,
  );
  const { published } = (await import(
      "../generator/appearance.ts"
    )) as typeof import("../generator/appearance.ts"),
    { appearance, logical } = published();
  put(join(context.work, "appearance.ts"), appearance);
  const { drawing, measuresOf, standardsOf } = (await import(
    "../renderers/web/table.ts"
  )) as typeof import("../renderers/web/table.ts");
  put(
    join(context.work, "drawing.ts"),
    drawing(
      undefined,
      Object.fromEntries(layeredOf(resolved)),
      standardsOf(resolved),
      measuresOf(resolved),
    ),
  );
  project(context);
  // 訳がなくても生成は止めず、件数だけを知らせる。
  for (const [brand, locales] of Object.entries(strings.locales))
    for (const locale of locales) {
      const { total, untranslated } = stringState(strings, {
        brand,
        locale,
      });
      if (untranslated.length)
        warn(
          "untranslated",
          id,
          "Strings",
          `${brand} ${locale}`,
          `${total} 件のうち ${untranslated.length} 件は、仮文言で表示する`,
        );
    }
  return {
    context,
    logical,
    usage,
    index,
    materials,
    reading: {
      product: context.product,
      definitions: structure.definitions,
      usage,
      strings,
    },
  };
}
export async function buildProduct(
  root: string,
  id: string,
  area: string,
  out: string,
): Promise<readonly Warning[]> {
  const { context, logical, usage, index, materials, reading } = await compose(
      root,
      id,
      area,
    ),
    flows = flowBook(reading),
    { product } = context,
    { ui, chain } = product,
    base = `Products/${ui.namespace}/`,
    dir = join(out, base);
  const { input } = (await import(
    pathToFileURL(must(context.modules["@product/runtime"])).href
  )) as { input: Runtime & { brands: Record<string, Brand> } };
  for (const [key, b] of Object.entries(input.brands))
    if (b.reason)
      throw Error(`ブランドが使えない ${ui.id} ${key}：${b.reason}`);
  const ids = new Map(product.parts.map((p) => [p.key, p.id])),
    noticed = warnings().map((w) => {
      const id = ids.get(must(w.owner.split(/[ .]/)[0]));
      return id ? { ...w, owner: `${id} ${w.owner}` } : w;
    }),
    pages = pagesOf(product, usage, noticed),
    screens = screensOf(product, usage),
    assets = chain.flatMap(assetsOf),
    name = nameOf(ui);
  mkdirSync(dir, { recursive: true });
  // Web の描画の束が先。閲覧画面と画面は、その公開名だけを使う。
  const runtime = `export const input=${JSON.stringify(input)}`,
    drawn = await bundle(
      context,
      runtime,
      join(src, "viewer/system/system.ts"),
      { dir, name: "system", global: "Design" },
    );
  // どの部品も固有の CSS を持たないと、束は CSS を書き出さない。ページは必ず読むので、空のファイルを置く。
  if (!existsSync(join(dir, "system.css")))
    writeFileSync(join(dir, "system.css"), "");
  // 画面の見本は、UI と全画面の描画を一つの束から使う。画面ごとに持たせると、画面の数の二乗で増える。
  const views = viewsOfApplication(context),
    application = screens.length
      ? await bundle(watched(context), runtime, applicationOf(context, views), {
          dir,
          name: "application",
          global: "Assembly",
          drawn,
          publishes: views,
        })
      : undefined;
  await bundle(context, runtime, join(src, "viewer/system/gallery.tsx"), {
    dir,
    name: "gallery",
    global: "Gallery",
    drawn,
  });
  // 一つずつ作る。同時に作っても、時間はほとんど縮まない。
  for (const s of screens)
    await bundle(context, runtime, launchOf(context, s), {
      dir: join(out, dirname(s.path)),
      name: s.id,
      global: "Screen",
      drawn,
      ...(application ? { application } : {}),
    });
  const write = (path: string, body: string) => {
    const file = join(dir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, body);
  };
  write("themes.css", fontFaces(assets, "../../Assets/") + input.css);
  // 翻訳する人へ渡す一覧。定義の辞書は書き換えない。
  for (const [brand, locales] of Object.entries(index.strings.locales))
    for (const locale of locales)
      write(
        `Brands/${brand}/Strings/${locale}.csv`,
        translationSheet(index, { brand, locale }),
      );
  // 見本台の色。閲覧画面の CSS は、部品・役割の名前を持たず、この名前だけを使う。
  const { stage } = (await import(
      pathToFileURL(must(context.modules["@product/stage"])).href
    )) as { stage: Stage },
    { base: common } = (await import(
      pathToFileURL(must(context.modules["@product/roles"])).href
    )) as { base: Base };
  write(
    "stage.css",
    ".system{" +
      Object.entries(stageOf(stage, common.canvas))
        .map(([k, id]) => `--stage-${k}:var(${variable(prefix + id)})`)
        .join(";") +
      (stage.corner
        ? `;--stage-corner:var(${variable(prefix + stage.corner)})`
        : "") +
      "}\n",
  );
  for (const f of ["catalog.css", "guidelines.css"])
    cpSync(join(src, "viewer/system", f), join(dir, f));
  for (const [f, body] of Object.entries({
    ...tokenFiles(input),
    "logical.tokens.json": logical,
  }))
    write(f, body);
  const label = (at: string) => {
    const p = product.parts.find((x) => x.id === at),
      d =
        p?.dir ??
        must(
          [
            ...chain,
            ...product.screens,
            ...product.beside.uis,
            ...product.beside.screens,
          ].find((x) => x.id === at),
        ).dir;
    return (
      slash(relative(resolve(context.definitions, "../.."), d)) +
      "/" +
      (p ? "component" : at.startsWith("UI") ? "ui" : "screen") +
      "_definition.md"
    );
  };
  const known = new Map([
      ...pages.flatMap((p) =>
        p.parent === "components"
          ? [[label(p.owner), base + p.path] as const]
          : [],
      ),
      ...screens.map((s) => [label(s.id), s.path] as const),
    ]),
    inside = new Set(pages.map((p) => p.path)),
    article: Article = (d, path, omit) =>
      articleOf(
        d,
        omit,
        reachOf({ path, file: label(d.id), base, known, pages: inside }),
      );
  for (const p of pages)
    write(
      p.path,
      pageOf(p, base, pages, usage.parts, ui.namespace, label, article, () =>
        assetsPage(assets, input.brands),
      ),
    );
  writeScreens(
    product,
    usage,
    screens,
    pages,
    name,
    label,
    article,
    materials,
    out,
    noticed,
    flows,
  );
  const trials = writeTrials(
    product,
    out,
    Object.fromEntries(
      Object.entries(input.brands).map(([k, b]) => [k, Object.keys(b.themes)]),
    ),
  );
  const listed: Listed = {
    id: ui.id,
    namespace: ui.namespace,
    name,
    base,
    defaultBrand: input.defaultBrand,
    brands: Object.fromEntries(
      Object.entries(input.brands).map(([k, b]) => [
        k,
        {
          name: b.name,
          defaultTheme: b.defaultTheme,
          ...(b.reason ? { reason: b.reason } : {}),
          logo: `Assets/${b.assets[b.image]}`,
          themes: Object.fromEntries(
            Object.entries(b.themes).map(([t, x]) => [t, { name: x.name }]),
          ),
        },
      ]),
    ),
    pages: pages.map(
      ({
        id: key,
        parent,
        name: title,
        path,
        owner,
        category,
        lead,
        relations,
        structure,
        contract,
        custom,
        notices,
      }) => ({
        id: key,
        parent,
        name: title,
        path,
        owner,
        ...(category ? { category } : {}),
        ...(lead ? { lead } : {}),
        ...(relations ? { relations } : {}),
        ...(structure ? { structure } : {}),
        ...(contract ? { contract } : {}),
        ...(custom ? { custom } : {}),
        ...(notices ? { notices } : {}),
      }),
    ),
    trials: trials
      ? [
          {
            id: ui.id,
            name: trials.name,
            path: `Trials/${ui.id}/index.html`,
          },
        ]
      : [],
    screens: usage.views.length
      ? [
          {
            id: ui.id,
            name: "構成と利用関係",
            path: `Screens/${ui.id}/index.html`,
          },
          {
            id: `${ui.id}-flow`,
            name: "画面遷移と確認・通知",
            listed: true,
            path: flowPath(ui.id),
          },
          ...screens.map((s) => ({
            id: s.id,
            name: s.name.replace(s.id, "").trim(),
            path: s.path,
          })),
        ]
      : [],
  };
  write("product.json", `${JSON.stringify(listed, null, 1)}\n`);
  return noticed;
}
/** 画面を、表示されたことを画面の ID で知らせる包みに替えた参照の表。見本のアプリケーションの束だけに使う。 */
function watched(context: Context): Context {
  const { product, work } = context,
    from = (to: string) => JSON.stringify(slash(to)),
    wrapped = new Map(
      [...product.screens, ...product.beside.screens].map((s) => {
        const real = generatedOf(work, s.id),
          { name } = s.definition,
          file = join(work, "screens", `${s.id}.seen.tsx`);
        put(
          file,
          `${head}import type {Ref} from "react"\nimport {useSeen} from ${from(join(src, "viewer/screens/seen.ts"))}\n` +
            `import {${name} as Own,type ${name}Props} from ${from(real)}\n` +
            `export * from ${from(real)}\n` +
            `export function ${name}({ref,...props}:${name}Props&{ref?:Ref<object>}){return <Own {...props} ref={useSeen(${JSON.stringify(s.id)},ref)}/>}\n`,
        );
        return [real, file];
      }),
    );
  return {
    ...context,
    modules: Object.fromEntries(
      Object.entries(context.modules).map(([k, at]) => [
        k,
        wrapped.get(at) ?? at,
      ]),
    ),
  };
}
/** ID を、束の公開名にする。 */
const keyOf = (id: string) => id.replaceAll("-", "_");
/** アプリケーションの束が公開する、UI・画面の描画。参照の名前 → 公開名。 */
const viewsOfApplication = ({ modules, work, product }: Context) => {
  const ids = [
      ...product.chain,
      ...product.beside.uis,
      ...product.screens,
      ...product.beside.screens,
    ].map((x) => x.id),
    named = new Map(ids.map((id) => [generatedOf(work, id), keyOf(id)]));
  return Object.fromEntries(
    Object.entries(modules).flatMap(([name, at]) => {
      const key = named.get(at);
      return key ? [[name, key] as const] : [];
    }),
  );
};
/** 見本を作った所有者か。共有のデータだけを持つ UI には、描く見本がない。 */
const sampled = (work: string, id: string) =>
  existsSync(join(work, "samples", `${id}.ts`));
/** 見本のアプリケーションの束の入口。UI と全画面の描画、UI の見本、起動の処理を、製品に一つだけ置く。 */
function applicationOf(
  { product, work }: Context,
  views: Readonly<Record<string, string>>,
): string {
  const file = join(work, "screens", "application.tsx"),
    from = (to: string) => JSON.stringify(slash(to));
  put(
    file,
    head +
      `export {open} from ${from(join(src, "viewer/screens/launch.tsx"))}\n` +
      `export {screenOf} from ${from(join(src, "viewer/screens/live-screen.tsx"))}\n` +
      Object.entries(views)
        .map(
          ([name, key]) => `export * as ${key} from ${JSON.stringify(name)}\n`,
        )
        .join("") +
      product.chain
        .filter((u) => sampled(work, u.id))
        .map(
          (u) =>
            `export * as ${keyOf(u.id)}_sample from ${from(join(work, "samples", `${u.id}.ts`))}\n`,
        )
        .join(""),
  );
  return file;
}
/** 画面の見本の束の入口。固有の見本だけを持ち、置く側の UI の見本はアプリケーションの束から使う。 */
function launchOf({ work }: Context, s: ScreenPage): string {
  const file = join(work, "screens", `${s.id}.tsx`),
    from = (to: string) => JSON.stringify(slash(to));
  if (!existsSync(join(s.dir, sampleFile)))
    throw Error(`画面の見本がない ${s.id}/${sampleFile}`);
  put(
    file,
    head +
      `import {made,scenes} from ${from(join(work, "samples", `${s.id}.ts`))}\n` +
      "declare const Assembly:any\n" +
      `const {open,screenOf}=Assembly,method=made.view.unsaved,\n` +
      // 未保存の有無は、対象の画面が公開する処理に尋ねる。
      `  asks=method===undefined?undefined:{id:${JSON.stringify(s.id)},method},\n` +
      "  of=(x:{made:unknown;scenes:unknown})=>screenOf(x.made,x.scenes,asks)\n" +
      `open(of({made,scenes}),[${s.launches
        .map(
          (l) =>
            `{...${JSON.stringify(l)}${sampled(work, l.from) ? `,sample:of(Assembly.${keyOf(l.from)}_sample)` : ""}}`,
        )
        .join(",")}],${JSON.stringify(s.id)})\n`,
  );
  return file;
}
function pageOf(
  p: PageRecord,
  base: string,
  pages: readonly PageRecord[],
  parts: ReturnType<typeof usageOf>["parts"],
  namespace: string,
  label: (id: string) => string,
  article: Article,
  assets: () => string,
): string {
  const at = base + p.path,
    styles = ["themes.css", "system.css"].map((f) => base + f),
    scripts = ["system.js", "gallery.js"].map((f) => base + f);
  styles.unshift(`${base}catalog.css`, `${base}stage.css`);
  if (p.parent === "components") {
    const r = must(parts.find((x) => x.part.id === p.owner)),
      { part } = r;
    const caption =
      '<p class="sample-caption">' +
      [
        `${part.id}（所属 ${part.ui}・${part.namespace}）`,
        `Components/${part.key}`,
        r.assetVersion,
        r.state,
      ]
        .map(escape)
        .join(" ／ ") +
      " ／ " +
      source(label(part.id)) +
      "</p>";
    return page(
      at,
      `${p.name}｜${namespace}`,
      {
        "data-key": `Components/${part.key}`,
        "data-version": r.assetVersion,
        "data-part": part.key,
      },
      { styles, scripts },
      "<main>\n<h1>" +
        escapeHtml(p.name) +
        '</h1>\n<p class="lead">' +
        escapeHtml(p.lead ?? "") +
        '</p>\n<div id="gallery"></div>\n' +
        article(withoutLead(r.document), at, kept)
          .filter((c) => c.html)
          .map(chapterHtml)
          .join("\n") +
        caption +
        "\n</main>",
    );
  }
  const versions = [...new Set(parts.map((x) => x.assetVersion))],
    attributes = {
      "data-version": versions.length === 1 ? must(versions[0]) : "",
      "data-part": p.part,
    };
  if (p.source) {
    const rows = pages
      .filter((x) => x.question)
      .map(
        (x) =>
          '<tr id="read-' +
          x.id +
          '"><td>' +
          escapeHtml(must(x.question)) +
          '</td><td><a href="' +
          up(p.path) +
          x.path +
          '">' +
          escapeHtml(x.name) +
          "</a></td><td>" +
          escapeHtml(x.answer ?? "") +
          "</td></tr>",
      )
      .join("\n");
    const body = readFileSync(p.source, "utf8").replace(
      "<!-- pages -->",
      () => rows,
    );
    return page(
      at,
      `${p.name}｜${namespace}`,
      attributes,
      { styles: [...styles, `${base}guidelines.css`], scripts },
      `<main>\n${body}</main>`,
    );
  }
  const extra =
    p.id === "semantic"
      ? '<p class="lead">表示範囲は標準幅・標準入力。幅・ポインターによる差は下の採寸例で確認できます。</p>'
      : "";
  return page(
    at,
    `${p.name}｜${namespace}`,
    attributes,
    { styles, scripts },
    '<main>\n<h1 id="title">' +
      escapeHtml(p.name) +
      '</h1><p class="lead">' +
      escapeHtml(p.lead ?? "") +
      "</p>\n" +
      (p.id === "assets"
        ? assets()
        : p.id === "tokens"
          ? "<ul>" +
            pages
              .filter((x) => x.parent === p.id)
              .map(
                (x) =>
                  '<li><a href="' +
                  up(p.path) +
                  x.path +
                  '">' +
                  escapeHtml(x.name) +
                  "</a></li>",
              )
              .join("") +
            "</ul>"
          : extra +
            '<div id="gallery"></div>\n' +
            (p.id === "semantic" ? '<div id="scale"></div>' : "")) +
      "\n</main>",
  );
}
const up = (path: string) => "../".repeat(path.split("/").length - 1);
/** 素材の一覧。実体の所属と、それを割り当てたブランド・テーマを分けて示す。 */
function assetsPage(
  assets: readonly Asset[],
  brands: Readonly<Record<string, Brand>>,
): string {
  const root = "../../../Assets/",
    assigned = (a: Asset) =>
      Object.values(brands).flatMap((b) => {
        const ref = `${a.namespace}/${a.kind}/${a.file}`,
          is = (f: string | undefined) =>
            f !== undefined && b.assets[f] === ref;
        return [
          ...(is(b.logo) || is(b.image) ? [b.name] : []),
          ...Object.values(b.themes)
            .filter((t) => is(t.logo) || is(t.image))
            .map((t) => `${b.name} / ${t.name}`),
        ];
      });
  const group = (kind: Asset["kind"], title: string) => {
    const list = assets.filter((a) => a.kind === kind);
    return (
      '<h2 id="' +
      kind.toLowerCase() +
      '">' +
      title +
      "</h2>\n" +
      (list.length
        ? "<table><thead><tr><th>" +
          (kind === "Fonts" ? "書体見本" : "見本") +
          "</th><th>名前</th><th>所属</th><th>" +
          (kind === "Fonts" ? "指定名" : "割り当て") +
          "</th><th>出典・権利表記</th></tr></thead><tbody>\n" +
          list
            .map((a) => {
              const at = `${root + a.namespace}/${kind}/`;
              return (
                "<tr><td>" +
                (kind === "Fonts"
                  ? "<span style=\"font:400 18px '" +
                    escapeHtml(must(a.family)) +
                    "'\">永あア亜 Aa 012</span>"
                  : '<img src="' +
                    at +
                    escapeHtml(a.file) +
                    '" alt="" width="64" height="64">') +
                "</td><td>" +
                escapeHtml(a.name) +
                "<br><code>" +
                escapeHtml(a.file) +
                "</code></td><td>" +
                escapeHtml(`${a.ui} ${a.namespace}`) +
                "</td><td>" +
                escapeHtml(
                  kind === "Fonts"
                    ? must(a.family)
                    : assigned(a).join("、") || "なし",
                ) +
                "</td><td>" +
                escapeHtml(a.source) +
                "<br>" +
                escapeHtml(a.license) +
                (a.notice
                  ? ` <a href="${at}${escapeHtml(a.notice)}">表記の全文</a>`
                  : "") +
                "</td></tr>"
              );
            })
            .join("\n") +
          "\n</tbody></table>"
        : "<p>登録なし</p>") +
      "\n"
    );
  };
  return (
    group("Logos", "Logos") +
    '<h2 id="icons">Icons</h2>\n<p><a href="../Icons/index.html">図柄の一覧</a>で用途・上書き・利用先を確認できます。</p>\n' +
    group("Images", "Images") +
    group("Fonts", "Fonts")
  );
}
