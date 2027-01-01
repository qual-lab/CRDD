/**
 * 描画と見本の入力（見本・公開入口・組み立てた値）を、作業領域へ足す。
 *
 * @responsibility 定義だけから決まる入力は、共通の準備（registry/context.ts）が作ったものをそのまま使う。描画・見本・閲覧画面のモジュールの所在と有無は、ここだけが調べる。
 * @trace ARCH-000003
 */

import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { must } from "../contracts/must.ts";
import type { SampleFile } from "../contracts/sample.ts";
import { json, type Product } from "../registry/collect.ts";
import {
  type Context,
  fromWork,
  head,
  prepare as prepareCommon,
  put,
} from "../registry/context.ts";
import { pageOf } from "./pages.ts";
import { sampleFile } from "./sample-folder.ts";

const src = resolve(import.meta.dirname, "..");
/** 構成の定義から作った描画の場所。 */
export const generatedOf = (work: string, key: string): string =>
  join(work, "generated", `${key}.tsx`);
/** 定義の関数を写す場所。 */
export const rulesAt = (file: string): string =>
  file.replace(/\.tsx$/, ".rules.ts");
/** UI・画面の描画の、参照の名前。 */
export const uiModule = (namespace: string): string => `@ui/${namespace}/ui`;
export const screenModule = (namespace: string, id: string): string =>
  `@ui/${namespace}/screens/${id}`;
/** 描画・見本・閲覧画面の、参照の名前 → 実体のファイル。 */
function modulesOf(product: Product, work: string): Record<string, string> {
  const table: Record<string, string> = {};
  for (const name of [
    "reading",
    "stage",
    "samples",
    "appearance",
    "drawing",
    "runtime",
    "words",
    "string-index",
  ])
    table[`@product/${name}`] = join(work, `${name}.ts`);
  table["@crdd/design/guide"] = join(src, "contracts/guide.ts");
  table["@crdd/design/built-in"] = join(src, "renderers/web/built-in/index.ts");
  table["@crdd/design/material"] = join(
    src,
    "renderers/web/material/index.tsx",
  );
  table["@crdd/design/web"] = join(src, "renderers/web/index.ts");
  table["@crdd/design/parts"] = join(work, "parts.ts");
  table["@crdd/design/host"] = join(src, "viewer/system/system.ts");
  table["@crdd/design/opening"] = join(src, "viewer/system/opening.ts");
  table["@crdd/design/live"] = join(src, "viewer/system/live.tsx");
  table["@crdd/design/viewer"] = join(src, "viewer/system/sample.tsx");
  for (const p of product.parts)
    table[`@ui/${p.namespace}/${p.key}`] = generatedOf(work, p.key);
  const { beside } = product,
    all = new Set([...product.chain, ...beside.owners]);
  for (const ui of [...product.chain, ...beside.uis])
    if (ui.definition.view)
      table[uiModule(ui.namespace)] = generatedOf(work, ui.id);
  for (const s of [...product.screens, ...beside.screens])
    table[
      screenModule(must([...all].find((u) => u.id === s.ui)).namespace, s.id)
    ] = generatedOf(work, s.id);
  return table;
}
/** 共通の入力に、描画と見本の入力を足す。 */
export function prepare(root: string, id: string, area: string): Context {
  const context = prepareCommon(root, id, area),
    { product, work } = context,
    from = fromWork(work),
    parts = [...product.parts].sort((a, b) => (a.id < b.id ? -1 : 1)),
    own = (file: string) =>
      product.chain.filter((u) => existsSync(join(u.dir, file)));
  put(
    join(work, "reading.ts"),
    head +
      "import type {Key} from './catalog.ts'\nimport type {PartPage} from " +
      from(join(src, "build/pages.ts")) +
      "\n/** 部品のページの、名前・分類・所在・読み方。 */\nexport const reading:Record<Key,PartPage>=" +
      JSON.stringify(
        Object.fromEntries(parts.map((p) => [p.key, pageOf(p)])),
        null,
        1,
      ) +
      "\n",
  );
  // 見本台の配色。閲覧画面だけが読み、値と評価には使わない。後の UI の指定が優先する。
  const guides = own(sampleFile).flatMap((u) => {
      const { guide } = json(join(u.dir, sampleFile)) as SampleFile;
      return guide ? [{ id: u.id, data: guide }] : [];
    }),
    stages = guides.filter((g) => g.data.stage);
  put(
    join(work, "stage.ts"),
    head +
      "import {checkStage,type Stage} from " +
      from(join(src, "contracts/policy.ts")) +
      "\nimport {checkRoles,type GuideFile} from " +
      from(join(src, "contracts/guide.ts")) +
      "\nimport {base,roles} from './roles.ts'\nexport const stage:Stage=checkStage(" +
      JSON.stringify(Object.assign({}, ...stages.map((g) => g.data.stage))) +
      ",roles,base.contrasts," +
      JSON.stringify(stages.map((g) => `${g.id}/${sampleFile}`).join("・")) +
      ")\n" +
      guides
        .map(
          (g) =>
            `checkRoles(${JSON.stringify({ measures: g.data.measures, traces: g.data.traces })} as unknown as GuideFile,roles,${JSON.stringify(`${g.id}/${sampleFile}`)})\n`,
        )
        .join(""),
  );
  put(
    join(work, "runtime.ts"),
    head +
      "import {outside} from " +
      from(join(src, "build/outside.ts")) +
      "\nimport {compile} from " +
      from(join(src, "renderers/web/compiler.ts")) +
      "\n/** 既定の条件で組み立てた結果。ブラウザーの束では、解決済みの値だけに置き換える。 */\nexport const input={...compile(),outside:outside()}\n",
  );
  // 見本と案内の登録。閲覧画面だけが読む。
  put(
    join(work, "samples.ts"),
    head +
      "import type {GuideFile} from '@crdd/design/guide'\nimport type {Sample} from " +
      from(join(src, "viewer/system/sample.tsx")) +
      "\n" +
      "import {sampleOf} from " +
      from(join(src, "viewer/system/live.tsx")) +
      "\n" +
      parts
        .map(
          (p) =>
            `import {made as ${p.key}Made,scenes as ${p.key}Scenes} from './samples/${p.id}.ts'`,
        )
        .join("\n") +
      "\n" +
      guides
        .map(
          (u, i) =>
            `import {data as d${i},scenes as s${i}} from './samples/${u.id}.guide.ts'`,
        )
        .join("\n") +
      "\nexport const samples:Readonly<Record<string,Sample>>={" +
      parts
        .map(
          (p) =>
            `${p.key}:sampleOf(${p.key}Made,${p.key}Scenes,${JSON.stringify(p.key)})`,
        )
        .join(",") +
      "}\nexport const guides:readonly {data:GuideFile;scenes:Readonly<Record<string,Sample>>}[]=[" +
      guides.map((_, i) => `{data:d${i},scenes:s${i}}`).join(",") +
      "]\n",
  );
  // 部品の公開入口。
  put(
    join(work, "parts.ts"),
    head +
      [
        ...parts.map((p) => `export * from ${from(generatedOf(work, p.key))}`),
        `export * from ${from(join(src, "renderers/web/index.ts"))}`,
        "export * from './icons.ts'",
      ].join("\n") +
      "\n",
  );
  return {
    ...context,
    modules: { ...context.modules, ...modulesOf(product, work) },
  };
}
