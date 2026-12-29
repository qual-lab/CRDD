/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：閲覧の目次と、部品・利用関係・参照経路の対応を確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { pagesOf } from "../../../src/build/pages.ts";
import { usageOf } from "../../../src/registry/usage.ts";
import {
  load,
  output,
  product,
  text,
  valuesOf,
  entriesOf,
} from "../../support/official.ts";

const { branchTree, idFor, nonconforming } = await load(
  "viewer/system/token-path",
);
const { catalog } = await load("@product/catalog");
const { reading } = await load("@product/reading");
const { logical } = await load("generator/design");
const usage = usageOf(product, logical.definitions),
  pages = pagesOf(product, usage, []);

test("部品と目次は一対一。件数・名前を閲覧側で固定しない", () => {
  const shown = JSON.parse(
    text(join(output, "Products/Workbench/product.json")),
  ).pages;
  assert.deepEqual(
    shown.map((p) => [p.id, p.parent, p.name, p.path, p.owner]),
    pages.map((p) => [p.id, p.parent, p.name, p.path, p.owner]),
  );
  for (const item of catalog) {
    const page = pages.find((x) => x.id === item.key);
    assert.equal(page.name, reading[item.key].name);
    assert.ok(page.lead, item.key);
  }
  assert.equal(
    pages.filter((p) => p.parent === "components").length,
    catalog.length,
  );
});
test("全体から選ぶ順序と方式で使う部品", () => {
  assert.deepEqual(
    pages.filter((x) => !x.parent).map((x) => x.id),
    ["guidelines", "brand", "assets", "tokens", "strings", "components"],
  );
  for (const [a, b] of [
    ["List", "ExpansionControl"],
    ["MainContent", "PageHeader"],
    ["SplitView", "Splitter"],
    ["SplitView", "Tabs"],
    ["Dialog", "Text"],
    ["CommitHistoryItem", "ListItem"],
    ["Select", "Popover"],
    ["Application", "TitleBar"],
  ])
    assert(
      pages.find((x) => x.id === a).relations.some((r) => r.id === b),
      `${a} ${b}`,
    );
  for (const item of pages)
    for (const { id: key } of item.relations ?? [])
      assert(
        pages.some((x) => x.id === key && x.parent === "components"),
        key,
      );
});
test("閲覧上の変換で定義を足さず、全テーマで末端と正本IDを一対一に保つ", () => {
  const { Semantic, $extensions: ext } = JSON.parse(
    text(join(output, "Products/Workbench/semantic.tokens.json")),
  );
  const walk = (o, k) =>
    Object.hasOwn(o, "$value")
      ? [k]
      : entriesOf(o).flatMap(([part, v]) => walk(v, `${k}.${part}`));
  const all = walk(Semantic, "Semantic");
  for (const mode of valuesOf(ext["design.modes"]))
    assert.deepEqual(new Set(walk(mode.Semantic, "Semantic")), new Set(all));
  const paths = all.map(idFor);
  assert.equal(new Set(paths).size, all.length);
  for (const area of Object.keys(Semantic)) {
    const expected = all.filter((k) => k.startsWith(`Semantic.${area}.`));
    const tree = branchTree(expected, (k) => idFor(k).split("/").slice(2));
    const flatten = (nodes) =>
      [...nodes.values()].flatMap((n) =>
        n.children.size ? flatten(n.children) : n.keys,
      );
    assert.deepEqual(flatten(tree.tree).sort(), expected.sort());
  }
  const known = new Set([
    "Button.Primary.CompactContainer",
    "Button.Secondary.CompactContainer",
    "Button.Danger.CompactContainer",
    "Button.Toggle.CompactContainer",
    "Button.Primary.CompactText",
    "Button.Secondary.CompactText",
    "Button.Danger.CompactText",
    "Button.Toggle.CompactText",
    "SplitButton.Primary.OpenBackground",
    "SplitButton.Primary.Toggle",
  ]);
  for (const e of ext["design.bindings"]) {
    // 閲覧は区切り文字だけを変え、Variant を補わない。正本の ID は命名体系に合う。
    assert.equal(idFor(e.key), e.key.replaceAll(".", "/"));
    // 人の判断待ちの命名違反は既知の一覧と一致させ、Viewer で不整合として示す。
    assert.equal(
      nonconforming(e.key, e),
      known.has(`${e.owner}.${e.variant}.${e.part}`),
      e.key,
    );
    if (e.state) assert(idFor(e.key).endsWith(`/${e.state}`));
  }
  for (const k of all) assert(!nonconforming(k), k);
  assert.equal(
    idFor("Semantic.Base.Structural.Surface.Shadow"),
    "Semantic/Base/Structural/Surface/Shadow",
  );
  const one = branchTree(["Semantic.Components.Link.Primary.Text.Fill"], (k) =>
    idFor(k).split("/").slice(2),
  );
  assert.deepEqual(one.parents, [
    "branch-Link",
    "branch-Link-Primary",
    "branch-Link-Primary-Text",
  ]);
});
