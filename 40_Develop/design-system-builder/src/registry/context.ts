/**
 * 製品の範囲ごとの入力（定義・目録・役割・図柄・値の出どころ）を、作業領域へ書き出す。
 *
 * @responsibility 定義だけから決まる共通の入力を作り、参照の名前の表を持つ。値の解決・構成・利用関係と問い合わせは、ここで作るモジュールだけを通して定義を読む。描画と見本は、有無も調べない。それらの準備は、描画を作る側（build/prepare.ts）が足す。
 * @trace ARCH-000003
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { must, slash } from "../contracts/must.ts";
import { collect, type Product, productOf } from "./collect.ts";
import { materialsIn } from "./materials.ts";
import { baseOf, sourcesOf, symbolsOf } from "./sources.ts";
import { stringsOf } from "./strings.ts";

const src = resolve(import.meta.dirname, "..");
/** 変わったときだけ書く（型検査・束の差分をむだに出さない）。 */
export function put(file: string, body: string): void {
  mkdirSync(dirname(file), { recursive: true });
  if (!existsSync(file) || readFileSync(file, "utf8") !== body)
    writeFileSync(file, body);
}
export type Context = {
  product: Product;
  work: string;
  definitions: string;
  modules: Readonly<Record<string, string>>;
};
/** 作業領域に書くモジュールの先頭の行。 */
export const head =
  "// 生成物。design-system-builder が ID ごとの定義から作る。手で変更しない。\n";
/** 作業領域のモジュールから見た、参照先の文字列。 */
export const fromWork =
  (work: string) =>
  (file: string): string =>
    JSON.stringify(
      ((p) => (p.startsWith(".") ? p : `./${p}`))(slash(relative(work, file))),
    );
/** 参照の名前 → 実体のファイル。描画に依存しないものだけを持つ。 */
function modulesOf(work: string): Record<string, string> {
  const table: Record<string, string> = {};
  for (const name of [
    "definitions",
    "catalog",
    "roles",
    "icons",
    "sources",
    "strings",
    "materials",
  ])
    table[`@product/${name}`] = join(work, `${name}.ts`);
  table["@crdd/design"] = join(work, "design.ts");
  table["@crdd/design/icons"] = join(work, "icons.ts");
  return table;
}
/** 参照の名前の解決。Node・Vite・型検査・試験は、すべて同じ表をこれで引く。 */
export function locateModule(
  modules: Readonly<Record<string, string>>,
  name: string,
): string | undefined {
  if (modules[name]) return modules[name];
  const cut = name.lastIndexOf("/"),
    wide = modules[`${name.slice(0, cut)}/*`];
  if (!wide) return;
  const base = wide.slice(0, -1) + name.slice(cut + 1);
  return [
    ...(name.endsWith(".css") ? [base] : []),
    `${base}.ts`,
    `${base}.tsx`,
  ].find((f) => existsSync(f));
}
/** 定義だけから決まる入力を書き出す。値の解決・公開契約はこの後の段で作る。 */
export function prepare(root: string, id: string, area: string): Context {
  const definitions = resolve(root),
    product = productOf(collect(definitions), id),
    work = join(area, product.ui.namespace),
    from = fromWork(work),
    parts = [...product.parts].sort((a, b) => (a.id < b.id ? -1 : 1)),
    sources = sourcesOf(product.chain),
    themes = [
      ...new Set(
        Object.values(sources.brands).flatMap((b) => Object.keys(b.themes)),
      ),
    ];
  put(
    join(work, "definitions.ts"),
    head +
      "import type {Definition} from " +
      from(join(src, "contracts/authoring.ts")) +
      "\n" +
      parts
        .map(
          (p) => `import ${p.key} from ${from(join(p.dir, "definition.ts"))}`,
        )
        .join("\n") +
      "\nexport const authored:readonly Definition[]=[" +
      parts.map((p) => p.key).join(",") +
      "]\nimport {normalize} from " +
      from(join(src, "contracts/normalize.ts")) +
      "\n/** 5概念で書いた定義を、検査と生成が使う形へ直したもの。 */\nexport const definitions=authored.map(normalize)\n",
  );
  put(
    join(work, "catalog.ts"),
    head +
      "export const catalog=[\n" +
      parts
        .map(
          (p) =>
            " " +
            JSON.stringify({
              key: p.key,
              id: p.id,
              namespace: p.namespace,
              custom: p.ui !== must(product.chain[0]).id,
            }),
        )
        .join(",\n") +
      "\n] as const\nexport type Key=typeof catalog[number]['key']\nexport type Mode=" +
      themes.map((t) => JSON.stringify(t)).join("|") +
      "\n",
  );
  const { roles, base } = baseOf(product.chain),
    symbols = symbolsOf(product.chain);
  put(
    join(work, "roles.ts"),
    head +
      "import {stepsOf,type Base,type Roles} from " +
      from(join(src, "contracts/roles.ts")) +
      "\nexport {prefix} from " +
      from(join(src, "contracts/roles.ts")) +
      "\nexport const roles:Roles=" +
      JSON.stringify(roles, null, 1) +
      "\n/** 下地・系列色の元・間隔の段階・分類・評価の組。 */\nexport const base:Base=" +
      JSON.stringify(base, null, 1) +
      "\n/** 間隔の段階 → 共通の役割の ID。 */\nexport const steps=stepsOf(base.spacing,roles)\n",
  );
  put(
    join(work, "icons.ts"),
    head +
      "import {validateIcons as check,type Glyph} from " +
      from(join(src, "contracts/icons.ts")) +
      "\nexport const symbols=" +
      JSON.stringify(symbols, null, 1) +
      " satisfies Record<string,Glyph>\nexport type IconKey=keyof typeof symbols\nexport const iconKeys=Object.keys(symbols) as IconKey[]\nexport type IconOverrides=Partial<Record<IconKey,string>>\nexport const validateIcons=(map:IconOverrides):void=>check(symbols,map)\n",
  );
  put(
    join(work, "sources.ts"),
    head +
      "import type {Sources} from " +
      from(join(src, "registry/sources.ts")) +
      "\nexport const folders:Readonly<Record<string,string>>=" +
      JSON.stringify(
        Object.fromEntries(
          product.chain.map((u) => [u.namespace, slash(u.dir)]),
        ),
        null,
        1,
      ) +
      "\nexport const sources:Sources=" +
      JSON.stringify(sources, null, 1) +
      "\n",
  );
  put(
    join(work, "materials.ts"),
    head +
      "import type {Materials} from " +
      from(join(src, "contracts/materials.ts")) +
      "\n/** 継承の範囲の、質感の登録。 */\nexport const materials:Materials=" +
      JSON.stringify(materialsIn(product.chain), null, 1) +
      "\n",
  );
  const strings = stringsOf(
    product.chain,
    product.beside.owners,
    sources.brands,
  );
  put(
    join(work, "design.ts"),
    head +
      "import {typedStr,type StrOf} from " +
      from(join(src, "contracts/strings.ts")) +
      "\nexport * from " +
      from(join(src, "contracts/index.ts")) +
      "\n/** この製品で使える意味 ID と引数。辞書だけから作り、部品の定義と描画には依存しない。 */\nexport type StringIds={\n" +
      Object.entries(strings.entries)
        .map(
          ([id, { parameters }]) =>
            ` ${JSON.stringify(id)}:{${Object.entries(parameters)
              .map(([k, p]) => `${k}:${JSON.stringify(p.type)}`)
              .join(";")}}\n`,
        )
        .join("") +
      "}\nexport const str:StrOf<StringIds>=typedStr<StringIds>()\n",
  );
  put(
    join(work, "strings.ts"),
    head +
      "import type {Strings} from " +
      from(join(src, "contracts/strings.ts")) +
      "\n/** 意味 ID の定義と、ブランド・ロケールごとの訳。 */\nexport const strings:Strings=" +
      JSON.stringify(strings, null, 1) +
      "\n",
  );
  return { product, work, definitions, modules: modulesOf(work) };
}
