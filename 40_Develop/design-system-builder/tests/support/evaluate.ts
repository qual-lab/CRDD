/**
 * @packageDocumentation
 * @responsibility 一つの UI の解決値・評価・参照の記録を書き出す子プロセス。製品ごとに名前の解決が違うため、試験の本体とはプロセスを分ける。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の準備と観測
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import { must } from "../../src/contracts/must.ts";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { compose } from "../../src/build/product.ts";
const [definitions, ui, area] = process.argv.slice(2) as [
  string,
  string,
  string,
];
const { context } = await compose(definitions, ui, area),
  load = (name: string) =>
    import(pathToFileURL(must(context.modules[name])).href);
const { input } = await load("@product/runtime"),
  { roles } = await load("@product/roles");
const [{ palette, contrasts }, { logical }, { groupOfRole }] =
  await Promise.all([
    import("../../src/resolver/palette.ts"),
    import("../../src/registry/logical.ts"),
    import("../../src/contracts/roles.ts"),
  ]);
const pairs: Record<string, unknown> = {};
for (const [brand, themes] of Object.entries(input.semantic))
  for (const theme of Object.keys(themes as object)) {
    pairs[`${brand}/${theme}`] = contrasts(palette(input, brand, theme)).pairs;
  }
const slots = Object.fromEntries(
  [...logical.nodes.values()].flatMap((n) =>
    [...n.slots.values()].map((s) => [
      `${n.owner}.${n.variant}.${s.path}`,
      {
        type: s.type,
        role: s.role,
        side: s.side,
        cells: s.cells,
        origin: s.origin,
        from: s.from,
      },
    ]),
  ),
);
writeFileSync(
  join(area, "result.json"),
  JSON.stringify({
    pairs,
    entries: input.entries,
    slots,
    semantic: input.semantic,
    css: input.css,
    groups: Object.fromEntries(
      Object.keys(roles).map((r) => [r, groupOfRole(roles, r)]),
    ),
  }),
);
