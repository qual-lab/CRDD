/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：系列の色と印の割り当てを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  load,
  valuesOf,
  entriesOf,
} from "../../../../design-system-builder/tests/support/official.ts";
// 系列の自動配色（調整後 D3）と構文の色の回帰。承認した比較見本の固定入力と期待色で確かめる。
const { seriesColors, syntaxColors, assignSeriesColors } =
  await load("contracts/series");
const fixed = {
  default: [
    "#73dcff",
    "#091422",
    "#64AEC7 #83A485 #A877A7 #B36860 #A3A157 #9CB0CC #A77845 #44A196 #D798AE #8578BA",
    "#DB94DA #42C7EF #80CF8A #F18C81 #BAB650",
  ],
  cosmos: [
    "#95b5e1",
    "#0e1429",
    "#758CAB #499387 #9E6877 #90653F #72986C #9C96C1 #7C7437 #48899C #C18D83 #8C638C",
    "#F28EAC #85B8FE #41D3BE #E59953 #83C579",
  ],
  holographic: [
    "#41d5f4",
    "#000a1b",
    "#43A6BC #7B9B74 #A271AD #B46061 #A89B4D #92ADCA #A87142 #2EA08B #D791B2 #7A75C1",
    "#D496E2 #37C9E8 #8DCD7F #F18B8B #C3B34B",
  ],
  snow: [
    "#20578f",
    "#ffffff",
    "#567EAA #2B9580 #B5778D #A4693C #6D8F5F #8B88BC #938754 #409BAE #A1645E #89678E",
    "#953D62 #2467A9 #037966 #8B4802 #3B7020",
  ],
  sky: [
    "#005c9f",
    "#ffffff",
    "#4F84B8 #249A81 #B87690 #AC6736 #71925D #8A88C5 #978853 #1C9DB2 #AA625D #8A6893",
    "#943D64 #1D68A8 #0B7964 #8D4601 #406F1B",
  ],
  lagoon: [
    "#006571",
    "#ffffff",
    "#528992 #718F5E #9E81AD #A2676D #95854E #6E93B1 #AA7D5F #5D9C87 #956A82 #6B71A3",
    "#7A4891 #01727F #487622 #953846 #735F07",
  ],
};
// 見本との差が 8bit の1段（1チャンネル）だけ残る3色。見本の作成環境の丸めの差と見ており、この3色だけ1段の差を許す（記録：CHG-000083 の確認結果）。
const oneStep = new Set(["cosmos:5", "holographic:3", "holographic:7"]);
const channels = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
test("系列の色は固定入力の期待色と一致する（記録した3色は1段の差まで）", () => {
  for (const [theme, [key, surface, chart]] of entriesOf(fixed)) {
    const got = seriesColors(key, surface, 10),
      want = chart.split(" ");
    got.forEach((c, i) => {
      if (oneStep.has(`${theme}:${i}`)) {
        const d = channels(c).map((v, k) => Math.abs(v - channels(want[i])[k]));
        assert.ok(
          Math.max(...d) <= 1 && d.filter(Boolean).length <= 1,
          `${theme} ${i} ${c} ${want[i]}`,
        );
      } else assert.equal(c, want[i], `${theme} ${i}`);
    });
  }
});
test("構文の色は固定入力の期待色と一致する", () => {
  for (const [theme, [key, surface, , syntax]] of entriesOf(fixed))
    assert.deepEqual(
      valuesOf(syntaxColors(key, surface)),
      syntax.split(" "),
      theme,
    );
});
test("系列が増減しても前の色は変わらず、11系列以上は周回する", () => {
  for (const [key, surface] of valuesOf(fixed)) {
    const ten = seriesColors(key, surface, 10),
      four = seriesColors(key, surface, 4),
      many = seriesColors(key, surface, 13);
    assert.deepEqual(four, ten.slice(0, 4));
    assert.deepEqual(many.slice(0, 10), ten);
    assert.equal(new Set(many).size, 13);
  }
});
test("同じ ID には同じ色を割り当て、Semantic を明示した系列は上書きしない", () => {
  const [key, surface] = fixed.default,
    domain = ["a", "b", "c"];
  const all = assignSeriesColors(key, surface, domain, [
    { id: "a", label: "A" },
    { id: "b", label: "B" },
    { id: "c", label: "C", color: "var(--good)" },
  ]);
  const part = assignSeriesColors(key, surface, domain, [
    { id: "b", label: "B" },
  ]);
  assert.equal(part.b, all.b);
  assert.equal(all.c, "var(--good)");
});
