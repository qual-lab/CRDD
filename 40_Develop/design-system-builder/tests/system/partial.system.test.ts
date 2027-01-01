/**
 * @packageDocumentation
 * @responsibility 一つの UI だけの生成が、共通の閲覧画面をいまの版で作り直し、旧版の生成物に重ねても、全体の生成と同じ結果と動く画面になることを確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 部分の生成と、閲覧画面の版
 * @boundary 子プロセスとリポジトリ内の一時領域、実際のブラウザー。架空の製品だけを使う
 */
import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { area, built, clean, digest, generate } from "../support/area.ts";
import { browserPath, shareBrowser } from "../support/browser.ts";
import { harbor, quay, withFlow } from "../support/flow.ts";
import { minimal, writeDefinitions } from "../support/minimal.ts";
const browser = shareBrowser("partial"),
  root = area("partial");
let whole: Record<string, string> = {};
after(async () => {
  await browser.close();
  clean();
});
const viewer = (out: string, f: string) => join(out, "Viewer", f);
/** 閲覧画面だけが旧版の出力。画面遷移の図を描く処理も、いまはない余分のファイルもある。 */
async function aged(): Promise<string> {
  const out = await built(root);
  whole = digest(out);
  writeFileSync(viewer(out, "viewer.js"), "window.agedViewer=true;\n");
  writeFileSync(viewer(out, "viewer.css"), "body{color:red}\n");
  writeFileSync(viewer(out, "aged.js"), "1;\n");
  return out;
}
test("旧版の生成物に、一つの UI だけを作り直すと、閲覧画面も替わり、全体の生成と同じになる", {
  skip: browserPath() ? false : "ブラウザーがない",
}, async () => {
  writeDefinitions(root, { ...minimal(), ...withFlow() });
  const out = await aged();
  // 流れを持たない別の製品だけを作り直しても、前に作った画面遷移の図が動く。
  for (const ui of ["UI-000901", quay]) {
    writeFileSync(viewer(out, "viewer.js"), "window.agedViewer=true;\n");
    await built(root, ["--ui", ui]);
    assert.deepEqual(digest(out), whole, ui);
  }
  // CSS だけが欠けていても補う。閲覧画面のほかのファイルが今の版でも、旧版でも同じ。
  for (const old of [false, true]) {
    if (old)
      writeFileSync(viewer(out, "viewer.js"), "window.agedViewer=true;\n");
    rmSync(viewer(out, "viewer.css"));
    await built(root, ["--ui", "UI-000901"]);
    assert.deepEqual(digest(out), whole, `CSS の欠落 ${old}`);
  }
  const tab = await browser.tab();
  try {
    await tab.open(
      join(out, "Screens", quay, "flow.html"),
      `?scene=${harbor}&mode=inside`,
    );
    await tab.until("document.querySelector('.cvBoard [data-pick]')");
    const seen = (await tab.run(
      "({aged:!!window.agedViewer,words:document.querySelector('[data-flow-desk]').textContent,list:document.querySelector('[data-flow-messages]').textContent,rules:[...document.styleSheets].filter(x=>x.href?.endsWith('/viewer.css')).map(x=>x.ownerNode.sheet!==null)})",
    )) as { aged: boolean; words: string; list: string; rules: boolean[] };
    assert.equal(seen.aged, false);
    assert.deepEqual(seen.rules, [true]);
    for (const x of ["地図", "日誌"]) assert.ok(seen.words.includes(x), x);
    assert.ok(seen.list.includes("捨てますか"));
    assert.deepEqual([tab.errors, tab.requests], [[], []]);
  } finally {
    await tab.close();
  }
});
test("一つの UI だけの生成が失敗したら、旧版の生成物をそのまま残す", async () => {
  const out = await aged(),
    before = digest(out);
  rmSync(join(root, "04_UI/Definitions", harbor, "Samples"), {
    recursive: true,
  });
  const r = await generate(root, ["--ui", quay]);
  assert.notEqual(r.code, 0);
  assert.match(r.error, /前回の出力はそのまま/);
  assert.deepEqual(digest(out), before);
});
