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

import { output, product, text } from "../../support/official.ts";

test("部品のページは、説明の先頭の項目を持ち、項目の番号が重ならない", () => {
  for (const p of product.parts) {
    const html = text(join(output, "Products/Workbench", pageOf(p).path)),
      keys = [...html.matchAll(/id="(K\d{3})"/g)].map((m) => m[1]);
    assert(keys.includes("K001") && keys.length === new Set(keys).size, p.id);
  }
});
