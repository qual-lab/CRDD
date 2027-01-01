/**
 * @packageDocumentation
 * @responsibility 選んだロケールの訳が、構成・部品の既定値・処理の結果・読み上げだけの文字のすべてへ届くこと。文言の一覧の件数・絞り込み・使う場所が、同じ解決の結果と一致することを、実際のブラウザーで確かめる。
 * @trace ERB-ST-050
 * @level ST
 * @scope 架空の製品・ブランド・ロケールの文言
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, describe, test } from "node:test";
import { area, built, clean } from "../support/area.ts";
import { browserPath, shareBrowser, type Tab } from "../support/browser.ts";
import { hall, study } from "../support/methods.ts";
import { writeDefinitions } from "../support/minimal.ts";
import { dictionaryOf, withStrings } from "../support/strings.ts";
const skip = browserPath()
  ? false
  : "ブラウザーがない（CRDD_BROWSER で指定できる）";
describe("文言の表示", { skip, concurrency: 3 }, () => {
  const browser = shareBrowser("strings-profile");
  let root: string;
  before(async () => {
    root = area("strings-view");
    writeDefinitions(root, {
      ...withStrings(),
      [dictionaryOf("UI-000901", "nova", "ja-JP")]: '{"Action.Close":"とじる"}',
      [dictionaryOf("UI-000902", "nova", "ja-JP")]: '{"Door.Leave":"退出"}',
      [dictionaryOf("UI-000901", "nova", "en-US")]: '{"Action.Close":"Close"}',
      [dictionaryOf("UI-000902", "nova", "en-US")]:
        '{"Format.Rooms":"{count} rooms: {rooms}"}',
    });
    const done = await Promise.allSettled([built(root)]);
    for (const d of done) if (d.status === "rejected") throw d.reason;
  });
  after(async () => {
    await browser.close();
    clean();
  });
  const open = async (path: string, query = "", width = 1200): Promise<Tab> => {
      const t = await browser.tab(width, 900);
      after(() => t.close());
      await t.open(join(root, "04_UI/Design_System", path), query);
      return t;
    },
    book = async (width?: number) => {
      const t = await open(
        "Products/Bazaar/Strings/index.html",
        "?brand=nova&theme=dawn",
        width,
      );
      await t.until("document.querySelector('.string-table tbody tr')");
      return t;
    },
    heads = (t: Tab) =>
      t.run<string[]>(
        "[...document.querySelectorAll('.string-table thead th')].map(e=>e.textContent)",
      ),
    ids = (t: Tab) =>
      t.run<string[]>(
        "[...document.querySelectorAll('.string-table tbody th code')].map(e=>e.textContent)",
      ),
    pick = (t: Tab, label: string, value: string) =>
      t.run(
        `(()=>{const e=[...document.querySelectorAll('.string-tools label')].find(x=>x.textContent.startsWith('${label}')).querySelector('select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'${value}');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`,
      ),
    only = (t: Tab) =>
      t.run(
        "(()=>{document.querySelector('.string-tools input[type=checkbox]').click();return true})()",
      );
  test("画面と部品の文字・読み上げの名前が、選んだロケールへ替わり、訳のない意味は仮文言で出る", async () => {
    for (const [locale, rooms, leave, close] of [
      ["ja-JP", "一、二 の 2 部屋", "退出", "とじる"],
      ["en-US", "2 rooms: 一 and 二", "部屋を出る", "Close"],
    ] as const) {
      const t = await open(
        `Screens/${study}/index.html`,
        `?mode=preview&view=single&brand=nova&theme=dawn&locale=${locale}`,
      );
      await t.until("document.querySelector('.knob')");
      assert.deepEqual(
        await t.run(
          "[...document.querySelectorAll('.knob')].slice(0,2).map(e=>[e.textContent,e.ariaLabel])",
        ),
        [
          ["単体", close],
          [rooms, close],
        ],
      );
      const s = await open(
        "Products/Bazaar/Components/Console/index.html",
        `?brand=nova&theme=dawn&locale=${locale}`,
      );
      // 条件の両側と、処理が置いた文言。
      await s.until(`document.querySelector('[aria-label="${leave}"]')`);
      await s.run(
        "(()=>{[...document.querySelectorAll('button')].find(b=>b.textContent==='開く').click();return true})()",
      );
      await s.until(`document.querySelector('[aria-label="${close}"]')`);
      await s.run(
        "(()=>{[...document.querySelectorAll('button')].find(b=>b.textContent==='畳む').click();return true})()",
      );
      await s.until(
        `[...document.querySelectorAll('.system *')].some(e=>!e.children.length&&e.textContent==='${close}')`,
      );
      assert.deepEqual([...t.errors, ...s.errors], []);
    }
  });
  test("一覧の件数・率・未翻訳だけの絞り込みが一致する", async () => {
    const t = await book();
    assert.deepEqual(await heads(t), ["意味ID", "ja-JP", "en-US", "使う場所"]);
    assert.deepEqual(
      await t.run(
        "[...document.querySelectorAll('.string-progress tbody tr')].map(r=>[...r.children].slice(1,6).map(c=>c.textContent))",
      ),
      [
        ["ja-JP", "3", "2", "1", "66.6%"],
        ["en-US", "3", "2", "1", "66.6%"],
      ],
    );
    // 翻訳用の一覧へのリンクは、ブランドとロケールごとの実在するファイルを指す。
    const sheets = (
      await t.run<string[]>(
        "[...document.querySelectorAll('.string-progress tbody a')].map(a=>a.href)",
      )
    ).map((x) => fileURLToPath(x));
    assert.deepEqual(
      sheets,
      ["ja-JP", "en-US"].map((x) =>
        join(
          root,
          `04_UI/Design_System/Products/Bazaar/Brands/nova/Strings/${x}.csv`,
        ),
      ),
    );
    assert.deepEqual(
      sheets.map((x) => existsSync(x)),
      [true, true],
    );
    await only(t);
    assert.deepEqual(await ids(t), [
      "Bazaar.Door.Leave",
      "Bazaar.Format.Rooms",
    ]);
    await pick(t, "ロケール", "ja-JP");
    assert.deepEqual(await ids(t), ["Bazaar.Format.Rooms"]);
    await pick(t, "ロケール", "en-US");
    assert.deepEqual(await ids(t), ["Bazaar.Door.Leave"]);
    assert.deepEqual(t.errors, []);
  });
  test("使う場所から逆に引け、置く側への経路をたどれる", async () => {
    const t = await book();
    await pick(t, "使う定義", study);
    assert.deepEqual(await ids(t), [
      "Acme.Action.Close",
      "Bazaar.Door.Leave",
      "Bazaar.Format.Rooms",
    ]);
    const routes = await t.run<string>(
      "[...document.querySelectorAll('.string-table tbody tr')].at(-1).textContent",
    );
    assert.match(routes, new RegExp(`${study} 書斎 → ${hall}`));
    await pick(t, "使う定義", "UDC-000903");
    assert.equal((await ids(t)).includes("Bazaar.Format.Rooms"), false);
  });
  test("狭い幅では、一つのロケールだけを並べる", async () => {
    const t = await book(390);
    await t.until(
      "document.querySelectorAll('.string-table thead th').length===3",
    );
    assert.deepEqual(await heads(t), ["意味ID", "ja-JP", "使う場所"]);
    await pick(t, "ロケール", "en-US");
    // 選んだ後の表示は、混んでいるときに遅れる。
    await t.until(
      "document.querySelectorAll('.string-table thead th')[1].textContent==='en-US'",
    );
    assert.deepEqual(await heads(t), ["意味ID", "en-US", "使う場所"]);
    assert.equal(
      await t.run("document.documentElement.scrollWidth<=innerWidth"),
      true,
    );
  });
});
