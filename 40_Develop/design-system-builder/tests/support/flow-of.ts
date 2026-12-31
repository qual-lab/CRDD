/**
 * @packageDocumentation
 * @responsibility 一つの UI の遷移の抽出結果を書き出す子プロセス。描画の技術（React・DOM）を読み込めば止め、抽出が定義だけで済むことも確かめる。fresh を付けると、状態をまたぐ使い回しも、図に出ない配置の省略もせずに求める。付けないときは、省いた配置の数を omitted.json に、作った構成木の数を trees.json に書く。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の準備と観測
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import { writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";
const [definitions, ui, area, fresh] = process.argv.slice(2) as [
  string,
  string,
  string,
  string?,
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
  { Paths } = await import("../../src/flow/reuse.ts"),
  { Lent } = await import("../../src/flow/value.ts"),
  { Omission } = await import("../../src/flow/omission.ts"),
  usage = usageOf(context.product, logical.definitions);
const quiet = Omission.prototype.quiet,
  /** 省いた配置。 */
  omitted = new Set<unknown>();
Omission.prototype.quiet = function (owner, r) {
  const is = quiet.call(this, owner, r);
  if (is) omitted.add(r);
  return is;
};
if (fresh) {
  Omission.prototype.quiet = () => false;
  // はじめの構成木を引く所で使い回しをやめさせ、構成木も値も、状態ごとに初めから求める。
  Paths.prototype.find = () => {
    throw new Lent();
  };
}
/** 調べた状態の数。UI・画面の ID ごとに持つ。 */
const states: Record<string, number> = {},
  /** 作った構成木の数。作り直しも数える。 */
  trees: Record<string, number> = {},
  book = flowBook(
    {
      product: context.product,
      definitions: logical.definitions,
      usage,
      strings,
    },
    ({ root, points, cost }) => {
      states[root.id] = points.length;
      trees[root.id] = cost.trees;
    },
  );
writeFileSync(join(area, "trees.json"), JSON.stringify(trees));
writeFileSync(join(area, "omitted.json"), String(omitted.size));
writeFileSync(join(area, "flow.json"), JSON.stringify({ book, read, states }));
