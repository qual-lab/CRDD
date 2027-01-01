/**
 * @packageDocumentation
 * @responsibility 一つの UI の遷移の抽出結果を flow.json に書き出す子プロセス。描画の技術（React・DOM）を読み込めば記録し、抽出が定義だけで済むことも確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の準備と観測
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import { writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";

const [definitions, ui, area] = process.argv.slice(2) as [
  string,
  string,
  string,
];
const read: string[] = [];
registerHooks({
  resolve(name, context, next) {
    const to = next(name, context);
    if (/^react(-dom)?(\/|$)/.test(name) || /renderers\/web/.test(to.url))
      read.push(name);
    return to;
  },
});
const { prepare } = await import("../../src/build/prepare.ts"),
  { register } = await import("../../src/registry/hooks.ts"),
  { must } = await import("../../src/contracts/must.ts"),
  { pathToFileURL } = await import("node:url");
const context = prepare(definitions, ui, area);
register(context.modules);
const { logical } = await import("../../src/registry/logical.ts"),
  { strings } = await import(
    pathToFileURL(must(context.modules["@product/strings"])).href
  ),
  { usageOf } = await import("../../src/registry/usage.ts"),
  { flowBook } = await import("../../src/build/flow.ts"),
  book = flowBook({
    product: context.product,
    definitions: logical.definitions,
    usage: usageOf(context.product, logical.definitions),
    strings,
  });
writeFileSync(join(area, "flow.json"), JSON.stringify({ book, read }));
