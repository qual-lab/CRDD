/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：参照の向き（共通から製品へ、描画から見本へ参照しない）を確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { madeFiles, product, text } from "../../support/official.ts";

// 参照の向き（D6）：共通の部品（CMP）は共通の部品と公開入口だけを使い、製品の部品（UDC）・UI・画面を使わない。
// 定義と生成した描画は、見本（Samples）・試作（Trials）・Viewer を使わない。自分の外は、公開された名前（@crdd/design・@ui/…）で参照する。
const targets = (line) =>
  [
    ...line.matchAll(
      /(?:from\s+|import\s*\(\s*|import\s+|@import\s+(?:url\()?)['"]([^'"]+)['"]/g,
    ),
  ].map((m) => m[1]);
/** 定義か、生成した描画の、使えない参照。生成した描画だけは、自身の計算の写しを読む。 */
export const violations = (custom, file, body) =>
  targets(body).filter((to) => {
    if (to.startsWith("."))
      return (
        to !==
        `./${file.replace(/^.*[\\/]/, "").replace(/\.tsx$/, ".rules.ts")}`
      );
    const ui = /^@ui\/([^/]+)/.exec(to)?.[1];
    if (ui)
      return !product.chain.some(
        (u) => u.namespace === ui && (custom || !u.inherits),
      );
    return !/^@crdd\/design(?:\/(?:web|built-in|icons|parts|material))?$|^react(?:-dom)?(?:\/|$)/.test(
      to,
    );
  });
test("部品・UI・画面の描画は、共通から製品へ、描画から見本・Viewer へ参照しない", () => {
  const common = new Set(
    product.chain.filter((u) => !u.inherits).map((u) => u.id),
  );
  let seen = 0;
  for (const x of [...product.parts, ...product.chain, ...product.screens])
    for (const f of [
      join(x.dir, "definition.ts"),
      ...madeFiles("ui" in x && "key" in x ? x.key : x.id),
    ]) {
      seen++;
      assert.deepEqual(
        violations(!common.has("ui" in x ? x.ui : x.id), f, text(f)),
        [],
        f,
      );
    }
  assert(seen > 100, String(seen));
});
test("参照の検査は、書き方の違いによらず参照を拾い、向きの誤りを見つける", () => {
  for (const line of [
    "import x from './a.ts'",
    "import './a.ts'",
    "export * from './a.ts'",
    "const x=await import('./a.ts')",
    "import(\n './a.ts')",
    "@import url('./a.ts')",
  ])
    assert.deepEqual(targets(line), ["./a.ts"], line);
  for (const bad of [
    "import '@ui/Workbench/WorkCard'",
    "import '../Samples/index.tsx'",
    "import '../UDC-000002/definition.ts'",
    "import './b.rules.ts'",
    "import '@product/runtime'",
    "import 'node:fs'",
  ])
    assert.equal(violations(false, "C:/x/a.tsx", bad).length, 1, bad);
  for (const good of [
    "import './a.rules.ts'",
    "import '@crdd/design/web'",
    "import '@ui/Standard/Button'",
  ])
    assert.deepEqual(violations(false, "C:/x/a.tsx", good), [], good);
});
