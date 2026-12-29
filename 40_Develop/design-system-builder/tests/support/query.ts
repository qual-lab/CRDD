/**
 * @packageDocumentation
 * @responsibility 新しいプロセスで共通の TypeScript の関数だけを呼び、一覧・全 ID の構成と利用関係・全 Variant の値を一つの JSON に書く。ほかの描画先が同じ情報を直接読むときの、最小の利用例を兼ねる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 共通の問い合わせの利用例
 * @boundary 引数は Definitions のフォルダー・UI の ID・作業用のフォルダー・結果のファイル
 */
import { writeFileSync } from "node:fs";
import { must } from "../../src/contracts/must.ts";
import { prepare } from "../../src/registry/context.ts";
import { register } from "../../src/registry/hooks.ts";
const [definitions, ui, work, out] = process.argv.slice(2),
  root = must(definitions),
  id = must(ui),
  area = must(work);
// 定義を集めて参照先を登録する。この二つの後は、同じ定義を直接 import できる。
register(prepare(root, id, area).modules);
const { describe, logical, resolve } = (await import(
    "../../src/generator/design.ts"
  )) as typeof import("../../src/generator/design.ts"),
  design = resolve(),
  values: Record<string, unknown> = {},
  /** 画面の下地など、部品の属性ではない共通の Token。環境ごとに解決した値を持つ。 */
  tokens: Record<string, unknown> = {};
for (const [brand, themes] of Object.entries(design.semantic))
  for (const [theme, m] of Object.entries(themes))
    tokens[`${brand}/${theme}`] = m.tokens;
for (const d of logical.definitions)
  for (const variant of d.variants ?? [])
    for (const [brand, themes] of Object.entries(design.semantic))
      for (const theme of Object.keys(themes))
        for (const narrow of [false, true])
          for (const coarse of [false, true])
            values[
              [
                `${d.owner}.${variant}`,
                `${brand}/${theme}`,
                ...(narrow ? ["narrow"] : []),
                ...(coarse ? ["coarse"] : []),
              ].join(" ")
            ] = describe(
              design,
              d.owner,
              variant,
              { brand, theme },
              { narrow, coarse },
            );
// 構成・公開契約・利用関係。
const { read } = await import("../../src/build/relations.ts"),
  { describeDesign } = await import("../../src/build/describe.ts"),
  { usage } = await read(root, id, area),
  subjects: Record<string, unknown> = {};
for (const x of [
  ...usage.parts.map((p) => p.part.id),
  ...usage.views.map((v) => v.id),
])
  subjects[x] = await describeDesign(root, id, area, [x]);
writeFileSync(
  must(out),
  JSON.stringify({
    list: await describeDesign(root, id, area, []),
    subjects,
    values,
    tokens,
  }),
);
