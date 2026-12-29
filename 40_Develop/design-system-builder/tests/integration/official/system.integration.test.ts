/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：テーマ・選択の状態・図柄の登録と、生成物の一致を確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { pageOf } from "../../../src/build/pages.ts";
import { sourcesOf } from "../../../src/registry/sources.ts";
import {
  load,
  output,
  product,
  text,
  valuesOf,
  entriesOf,
} from "../../support/official.ts";
const { input } = await load("@product/runtime");
const { symbols, validateIcons } = await load("@product/icons");
test("全モードの割当と配布値", () => {
  const names = Object.keys(sourcesOf(product.chain).brands.crdd.themes);
  assert.equal(input.defaultMode, "default");
  assert.equal(names.length, 6);
  assert.deepEqual(Object.keys(input.semantic.crdd).sort(), names.sort());
  // どのテーマも同じ役割の集合を持ち、参照先は必ず定義の中にある。
  for (const [id, m] of entriesOf(input.semantic.crdd)) {
    assert.deepEqual(
      Object.keys(m.tokens).sort(),
      Object.keys(input.semantic.crdd.default.tokens).sort(),
    );
    for (const list of valuesOf(m.links))
      for (const to of list)
        assert(
          to === "brand.mark" || m.tokens[to] || m.usage[to],
          `${id} ${to}`,
        );
  }
  assert(
    text(join(output, "Products/Workbench/themes.css")).endsWith(input.css),
  );
});
test("部品のページは、説明の先頭の項目を持ち、項目の番号が重ならない", () => {
  for (const p of product.parts) {
    const html = text(join(output, "Products/Workbench", pageOf(p).path)),
      keys = [...html.matchAll(/id="(K\d{3})"/g)].map((m) => m[1]);
    assert(keys.includes("K001") && keys.length === new Set(keys).size, p.id);
  }
});
test("意味キーと標準図柄", () => {
  validateIcons(
    Object.fromEntries(entriesOf(symbols).map(([key, s]) => [key, s.path])),
  );
  assert.throws(() => validateIcons({ refresh: "" }));
});
