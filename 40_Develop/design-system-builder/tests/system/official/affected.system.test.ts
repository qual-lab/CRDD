/**
 * @packageDocumentation
 * @responsibility 変えた定義の ID から選ぶ試験が、その定義を使う部品・画面・UI を名指すものと、全部の定義を調べるもの・定義を名指さないものを含み、関係のない定義だけを名指すものを外すことを確かめる。
 * @trace ERB-ST-052
 * @level ST
 * @scope 影響範囲での試験の選択
 * @boundary 子プロセスとリポジトリ内の一時領域。選ぶだけで、選んだ試験は動かさない
 */
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { affected } from "../../../scripts/affected.ts";
import { area, clean, run, builder } from "../../support/area.ts";

after(clean);
test("変えた画面を名指す試験と、置く側の UI を名指す試験と、全部の定義を調べる試験と、定義を名指さない試験だけを選ぶ", async () => {
  const home = area("affected"),
    put = (name: string, text: string) => {
      writeFileSync(join(home, name), text);
      return name;
    },
    own = put("own.test.ts", 'open("SCR-000043")'),
    above = put("above.test.ts", 'flow("UI-000021")'),
    every = put("every.test.ts", "for (const d of definitions) check(d)"),
    whole = put(
      "whole.test.ts",
      'for (const p of product.parts) check(p, "Badge.Dot")',
    ),
    other = put("other.test.ts", 'open("SCR-000021"); part("DiffViewer")'),
    named = put("named.test.ts", 'theme("Semantic.Components.Badge.Dot")'),
    files = [own, above, every, whole, other, named];
  assert.deepEqual((await affected(["SCR-000043"], home, files)).touched, [
    own,
    above,
    every,
    whole,
  ]);
  // 部品は、名前でも名指せる。
  const badge = await affected(["CMP-000036"], home, files);
  assert.ok(badge.touched.includes(named), badge.why);
  await assert.rejects(
    affected(["CMP-999999"], home, files),
    /どの製品にもない定義 CMP-999999/,
  );
});
test("ない区分は、使える区分を示して始めない", async () => {
  const r = await run([join(builder, "scripts/test.ts"), "viewer"]);
  assert.equal(r.code, 2);
  assert.match(r.error, /区分がない viewer。使えるのは generic:unit・/);
});
