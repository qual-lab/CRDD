/**
 * @packageDocumentation
 * @responsibility I06・I08：生成物を file: で開き、架空の定義だけで閲覧・試行・画面が動くことを実際のブラウザーで確かめる。通信はすべて遮断する。
 * @trace ERB-ST-050
 * @level ST
 * @scope I06・I08 の閲覧・選択・復元
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { cpSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { area, built, clean, repository } from "../support/area.ts";
import { browserPath, launch, type Browser } from "../support/browser.ts";
import { child, minimal, writeDefinitions } from "../support/minimal.ts";
const skip = browserPath()
  ? false
  : "ブラウザーがない（CRDD_BROWSER で指定できる）";
type Page = { path: string; name: string; owner: string };
describe("架空の定義の閲覧", { skip, concurrency: 3 }, () => {
  const roots = {} as { one: string; pair: string };
  let browser: Browser;
  before(async () => {
    roots.one = area("view-minimal");
    writeDefinitions(roots.one, minimal());
    roots.pair = area("view-pair");
    writeDefinitions(roots.pair, {
      ...minimal(),
      ...child({
        id: "UI-000902",
        namespace: "Bazaar",
        udc: "UDC-000901",
        key: "Placard",
        scr: "SCR-000901",
      }),
    });
    for (const r of Object.values(roots))
      cpSync(
        join(repository, "04_UI/02_Visual_Design.html"),
        join(r, "04_UI/02_Visual_Design.html"),
      );
    const done = await Promise.allSettled([
      launch(join(area("profile"), "p")).then((b) => {
        browser = b;
      }),
      ...Object.values(roots).map((r) => built(r)),
    ]);
    for (const d of done) if (d.status === "rejected") throw d.reason;
  });
  after(async () => {
    await browser?.close();
    clean();
  });
  const entry = (r: string) => join(r, "04_UI/02_Visual_Design.html"),
    product = (r: string, ns: string) =>
      JSON.parse(
        readFileSync(
          join(r, "04_UI/Design_System/Products", ns, "product.json"),
          "utf8",
        ),
      ) as { pages: Page[] };
  const picks =
      "Object.fromEntries([...document.querySelectorAll('.vd-picks select')].map(s=>[s.name,s.value]))",
    choose = (name: string, value: string) =>
      `(()=>{const s=document.querySelector('.vd-picks [name=${name}]');s.value='${value}';s.dispatchEvent(new Event('change',{bubbles:true}))})()`;
  test("I06 既定の名前を持たないブランドでも、指定した既定テーマで開き、選択と復元が働く", async () => {
    const t = await browser.tab();
    await t.open(entry(roots.pair), "#Bazaar/Placard");
    await t.until(
      "document.querySelector('#gallery .system')",
      "Placard/index.html",
    );
    assert.deepEqual(await t.run(picks), {
      product: "Bazaar",
      brand: "nova",
      theme: "dusk",
    });
    assert.equal(
      await t.run(
        "document.querySelector('#gallery .system').dataset.mode",
        "Placard/index.html",
      ),
      "dusk",
    );
    await t.run("location.hash='trial-UI-000902'");
    await t.until(
      "document.querySelector('.trialGrid iframe')?.src.includes('theme=dusk')",
      "Trials/UI-000902/index.html",
    );
    await t.until(
      "document.querySelector('#given').textContent==='dusk'",
      "one.html",
    );
    await t.run("location.hash='SCR-000901'");
    await t.until(
      "document.querySelector('#screen .system')?.dataset.mode==='dusk'",
      "mode=preview",
    );
    await t.run(choose("theme", "dawn"));
    await t.until(
      "document.querySelector('#screen .system')?.dataset.mode==='dawn'",
      "theme=dawn",
    );
    await t.run("location.hash='trial-UI-000902'");
    await t.until(
      "document.querySelector('.trialGrid iframe')?.src.includes('theme=dawn')",
      "Trials/UI-000902/index.html",
    );
    await t.open(entry(roots.pair));
    await t.until(`${picks}.theme==='dawn'`);
    assert.deepEqual(await t.run(picks), {
      product: "Bazaar",
      brand: "nova",
      theme: "dawn",
    });
    assert.deepEqual([t.errors, t.requests], [[], []]);
    await t.close();
  });
  test("I08 画面も試行もない最小の定義を閲覧できる", async () => {
    const t = await browser.tab();
    await t.open(entry(roots.one));
    await t.until("document.querySelector('.vd-tree a')");
    const tree = await t.run<string>(
      "document.querySelector('.vd-tree').innerText",
    );
    assert.doesNotMatch(tree, /Trials|Screens/);
    assert.deepEqual([t.errors, t.requests], [[], []]);
    await t.close();
  });
  for (const [r, ns] of [
    ["one", "Acme"],
    ["pair", "Bazaar"],
  ] as const)
    test(`I08 ${ns} のすべてのページが、誤り・通信・横はみ出しなしに開く`, async () => {
      const t = await browser.tab(),
        wrong: string[] = [];
      for (const p of product(roots[r], ns).pages) {
        await t.open(
          join(roots[r], "04_UI/Design_System/Products", ns, p.path),
        );
        await t.until("document.querySelector('.vd-row.current')");
        if (/^(?:CMP|UDC)-/.test(p.owner))
          await t.until(
            "document.querySelector('#gallery .system [data-brand],#gallery .system *')",
          );
        wrong.push(
          ...t.errors.map((e) => `${p.path} ${e}`),
          ...t.requests.map((e) => `${p.path} 通信 ${e}`),
        );
        if (
          (await t.run<number>(
            "document.documentElement.scrollWidth-innerWidth",
          )) > 0
        )
          wrong.push(`${p.path} 横はみ出し`);
      }
      assert.deepEqual(wrong, []);
      await t.close();
    });
  test("I08 見本は、定義の値・テーマ・幅の条件どおりに描かれる", async () => {
    const t = await browser.tab(),
      file = join(
        roots.one,
        "04_UI/Design_System/Products/Acme/Components/Tile/index.html",
      ),
      seen = () =>
        t.run<unknown>(
          "(()=>{const e=document.querySelector('#gallery .tile'),c=getComputedStyle(e),s=getComputedStyle(e.firstElementChild);return [c.backgroundColor,c.paddingInlineStart,s.color,s.fontSize]})()",
        );
    await t.open(file);
    await t.until("document.querySelector('#gallery .tile')");
    assert.deepEqual(await seen(), [
      "color(srgb 0.1 0.1 0.3)",
      "9px",
      "color(srgb 0.95 0.95 0.95)",
      "15px",
    ]);
    await t.open(file, "?brand=nova&theme=dawn");
    await t.until("document.querySelector('#gallery .tile')");
    assert.deepEqual(await seen(), [
      "color(srgb 0.9 0.9 1)",
      "9px",
      "color(srgb 0.1 0.1 0.1)",
      "15px",
    ]);
    await t.size(480, 800);
    await t.until(
      "getComputedStyle(document.querySelector('#gallery .tile>*')).fontSize==='13px'",
    );
    assert.deepEqual(t.errors, []);
    await t.close();
  });
});
