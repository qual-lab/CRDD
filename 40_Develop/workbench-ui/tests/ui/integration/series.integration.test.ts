/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：構文の色が変わらないことと、正式なテーマで系列の色を読み取れることを確かめる。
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
import { flat } from "../../../../design-system-builder/tests/support/theme.ts";
const { seriesColors, syntaxColors } = await load("contracts/series");
const { compile } = await load("renderers/web/compiler");
const { contrast } = await load("resolver/palette");
const rgbOf = (hex) => ({
  colorSpace: "srgb",
  components: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
  alpha: 1,
});
// 構文の色は、グラフの配色の見直しで変えていない。承認した見本の期待色で、変わらないことを確かめる。
const syntax = {
  default: ["#73dcff", "#091422", "#DB94DA #42C7EF #80CF8A #F18C81 #BAB650"],
  cosmos: ["#95b5e1", "#0e1429", "#F28EAC #85B8FE #41D3BE #E59953 #83C579"],
  holographic: [
    "#41d5f4",
    "#000a1b",
    "#D496E2 #37C9E8 #8DCD7F #F18B8B #C3B34B",
  ],
  snow: ["#20578f", "#ffffff", "#953D62 #2467A9 #037966 #8B4802 #3B7020"],
  sky: ["#005c9f", "#ffffff", "#943D64 #1D68A8 #0B7964 #8D4601 #406F1B"],
  lagoon: ["#006571", "#ffffff", "#7A4891 #01727F #487622 #953846 #735F07"],
};
test("構文の色は固定入力の期待色と一致する", () => {
  for (const [theme, [key, surface, want]] of entriesOf(syntax))
    assert.deepEqual(
      valuesOf(syntaxColors(key, surface)),
      want.split(" "),
      theme,
    );
});
/** 正式なテーマの、グラフの元の色と、図を置く面。 */
const made = compile().semantic.crdd,
  hex = (theme, id) =>
    "#" +
    flat(made[theme].tokens[`Semantic.Base.${id}.Color`].$value)
      .components.map((v) =>
        Math.round(v * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("");
test("正式なテーマでは、線と面のどちらでも、系列の色を図を置く面から読み取れる", () => {
  for (const theme of Object.keys(made))
    for (const shape of ["Line", "Bar"]) {
      const back = hex(theme, "Structural.Canvas"),
        colors = seriesColors(hex(theme, "Data.Primary"), back, 10, shape);
      assert.equal(new Set(colors).size, 10, theme);
      for (const c of colors)
        assert.ok(
          contrast(rgbOf(c), rgbOf(back)) >= 3,
          `${theme} ${shape} ${c}`,
        );
    }
});
