/**
 * @packageDocumentation
 * @responsibility 積み上げの棒が、値の割合の位置を変えずに系列の間を空け、狭い系列も消さないことを、描いた寸法で確かめる。
 * @trace ERB-ST-052
 * @level ST
 * @scope 生成済みの Bar Chart の見本
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import {
  clean,
  repository,
} from "../../../../design-system-builder/tests/support/area.ts";
import {
  browserPath,
  shareBrowser,
} from "../../../../design-system-builder/tests/support/browser.ts";

/** 一本の棒の、帯の長さ・太さと、系列ごとの場所（値の割合）と塗りの範囲。 */
type Bar = {
  length: number;
  thick: number;
  inks: { from: number; size: number; paint: number; start: number }[];
};
const measure = (upright: boolean) => `(()=>{
 const at=(r,o)=>${upright ? "({from:o.bottom-r.bottom,size:r.height})" : "({from:r.left-o.left,size:r.width})"};
 return [...document.querySelector('.system .demo').querySelectorAll('.bar-chart-band')].map(b=>{const o=b.getBoundingClientRect();return {
  length:${upright ? "o.height" : "o.width"},thick:${upright ? "o.width" : "o.height"},
  inks:[...b.querySelectorAll('.bar-chart-ink')].map(i=>{const s=at(i.getBoundingClientRect(),o),p=at(i.querySelector('.bar-chart-paint').getBoundingClientRect(),o);return {...s,paint:p.size,start:p.from}})
 }})})()`;
const near = (a: number, b: number, what: string) =>
  assert.ok(Math.abs(a - b) < 0.1, `${what} ${a} ${b}`);

describe("積み上げの棒", {
  concurrency: 2,
  skip: browserPath() ? false : "ブラウザーがない（CRDD_BROWSER で指定できる）",
}, () => {
  const browser = shareBrowser("charts-profile");
  after(async () => {
    await browser.close();
    clean();
  });
  const drawn = async (choices: readonly string[], width = 1440) => {
    const t = await browser.tab(width, 900);
    after(() => t.close());
    await t.open(
      join(
        repository,
        "04_UI/Design_System/Products/Workbench/Components/BarChart/bar_chart.html",
      ),
      "?brand=crdd&theme=onyx",
    );
    await t.until(
      "document.querySelector('.system .demo:first-child .bar-chart-band')",
    );
    for (const x of choices)
      await t.run(
        `(()=>{const o=[...document.querySelectorAll('select option')].find(o=>o.text===${JSON.stringify(x)});o.parentElement.value=o.value;o.parentElement.dispatchEvent(new Event('change',{bubbles:true}));return new Promise(r=>setTimeout(()=>r(1),120))})()`,
      );
    const bars = await t.run<Bar[]>(measure(choices.includes("縦")));
    assert.deepEqual([t.errors, t.requests], [[], []]);
    return bars;
  };
  const values = [
    [19, 4, 2, 1, 4],
    [300, 1, 0, 1, 1],
    [0, 1, 0, 200, 0],
  ];
  for (const [name, choices, width] of [
    ["横", ["PercentStacked", "偏りが大きい"], 1440],
    ["狭い幅の横", ["PercentStacked", "偏りが大きい"], 320],
    ["縦", ["PercentStacked", "偏りが大きい", "縦"], 1440],
  ] as const)
    test(`${name}：場所は値の割合のままで、値のある系列は区切りを空けても残る`, async () => {
      const bars = await drawn(choices, width);
      assert.equal(bars.length, values.length);
      for (const [i, bar] of bars.entries()) {
        const row = values[i] ?? [],
          sum = row.reduce((a, b) => a + b, 0);
        near(bar.thick, 12, "棒の太さ");
        let from = 0;
        for (const [k, ink] of bar.inks.entries()) {
          const size = ((row[k] ?? 0) / sum) * bar.length,
            // 縦向きは、系列の始まりの端に区切りを空ける。
            beside = name === "縦" ? row.slice(0, k) : row.slice(k + 1),
            gap =
              row[k] && beside.some((v) => v > 0) ? Math.min(2, size * 0.3) : 0;
          near(ink.from, from, `${i} ${k} の始まり`);
          near(ink.size, size, `${i} ${k} の長さ`);
          near(
            ink.start,
            from + (name === "縦" ? gap : 0),
            `${i} ${k} の塗りの始まり`,
          );
          near(ink.paint, size - gap, `${i} ${k} の塗りの長さ`);
          if (row[k]) assert.ok(ink.paint > 0, `${i} ${k} が消えない`);
          from += size;
        }
        near(from, bar.length, "全体の長さ");
      }
    });
  test("すべて0の区分は、系列を塗らず、溝だけを残す", async () => {
    const bars = await drawn(["PercentStacked", "すべて0"]);
    assert.equal(bars.length, 3);
    for (const bar of bars) {
      assert.ok(bar.length > 0);
      for (const ink of bar.inks) near(ink.paint, 0, "塗り");
    }
  });
});
