/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：表示幅の既定値と、設計の表の一致を確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import {
  load,
  product,
  text,
  valuesOf,
} from "../../../../design-system-builder/tests/support/official.ts";
// 表示幅の既定値は Viewer（viewport.ts）を正本とし、レスポンシブ設計の表はその写しとして一致を確かめる。部品の見本の幅の選択肢は、同じ値を直接読む。
test("表示幅の既定値はレスポンシブ設計の表と閲覧画面で一致する", async () => {
  const { viewports, customLimit } = await load("viewer/common/viewport");
  const page = text(join(product.chain[0].dir, "Guidelines/responsive.html"));
  const table = page.slice(
    page.indexOf('<section id="presets"'),
    page.indexOf("</section>", page.indexOf('<section id="presets"')),
  );
  const rows = [
    ...table.matchAll(
      /<tr><th scope="row">([^<]+)<\/th><td>([^<]+)<\/td><td>([^<]+)<\/td><td>([^<]+)<\/td><\/tr>/g,
    ),
  ].map((m) => [m[1].replace("（既定）", ""), m[2], m[3], m[4]]);
  assert.deepEqual(
    rows.slice(0, -1),
    valuesOf(viewports).map((v) => [
      v.name,
      `${v.w} × ${v.h}`,
      v.env,
      v.purpose,
    ]),
  );
  assert.equal(rows.length, 9);
  assert.equal(rows.at(-1)[0], "Custom");
  assert.equal(
    rows.at(-1)[1],
    `幅 ${customLimit.w[0]}〜${customLimit.w[1]}・高さ ${customLimit.h[0]}〜${customLimit.h[1]}`,
  );
  assert.match(table, /Desktop（既定）/);
});
