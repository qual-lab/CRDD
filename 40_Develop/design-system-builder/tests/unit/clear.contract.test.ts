/**
 * @packageDocumentation
 * @responsibility 重ねる領域が、覆わせない領域の位置と大きさだけから、上げる量を決めることを確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope renderers/web/built-in/clear.ts
 * @boundary N/A: 純粋な計算
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { liftOf, within } from "../../src/renderers/web/built-in/clear.ts";
const box = (left: number, top: number, right: number, bottom: number) => ({
    left,
    top,
    right,
    bottom,
  }),
  /** 390×800 の下端に置いた、高さ60の知らせ。 */
  own = box(0, 740, 390, 800);
test("下端の行を避け、重ならない領域では動かさない", () => {
  assert.equal(liftOf(own, 50, []), 0);
  assert.equal(liftOf(own, 50, [box(0, 750, 390, 800)]), 50);
  // 横に離れている、上にある、接しているだけの領域。
  for (const c of [
    box(390, 750, 800, 800),
    box(0, 600, 390, 700),
    box(0, 700, 390, 740),
    box(0, 800, 390, 850),
  ])
    assert.equal(liftOf(own, 50, [c]), 0, JSON.stringify(c));
});
test("避けた先で重なる領域も避け、並びの順によらない", () => {
  const list = [box(0, 750, 390, 800), box(0, 700, 390, 745)];
  assert.equal(liftOf(own, 50, list), 100);
  assert.equal(liftOf(own, 50, [...list].reverse()), 100);
});
test("避けきれない高さでは、置いた場所の上端までに止める", () => {
  assert.equal(liftOf(own, 700, [box(0, 720, 390, 800)]), 40);
  assert.equal(liftOf(own, 760, [box(0, 720, 390, 800)]), 0);
});
test("切り取られて見えない領域と、大きさのない領域では動かさず、見えている部分だけを避ける", () => {
  const frame = box(0, 100, 390, 760);
  // 送れる枠の下に隠れた行。
  assert.equal(liftOf(own, 50, [within(box(0, 770, 390, 790), [frame])]), 0);
  // 途中まで見えている行。
  const part = within(box(0, 755, 390, 790), [frame]);
  assert.deepEqual(part, box(0, 755, 390, 760));
  assert.equal(liftOf(own, 50, [part]), 45);
  assert.deepEqual(within(own, []), own);
  assert.equal(liftOf(own, 50, [box(10, 770, 10, 790)]), 0);
});
