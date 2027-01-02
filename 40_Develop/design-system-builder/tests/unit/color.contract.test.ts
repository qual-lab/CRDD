/**
 * @packageDocumentation
 * @responsibility 面との対比で割合を決める混色が、足りるときは初期値のまま、足りないときは必要な分だけ上げ、届かないときは理由を返すことを確かめる。
 * @trace ERB-UT-057
 * @level UT
 * @scope 色の式を解く計算と、書き方の検査
 * @boundary N/A: 純粋な計算。色は架空の組み合わせで、製品のテーマは使わない
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  authored,
  contrast,
  type Formula,
  over,
  type RGBA,
  reached,
  settle,
} from "../../src/contracts/color.ts";

const color = (hex: string, alpha = 1): RGBA => ({
  colorSpace: "srgb",
  components: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
  alpha,
});
const made = (
  main: string,
  under: string,
  on: readonly RGBA[],
  share = 68,
): Formula => ({
  mix: [{ color: color(main) }, share, { color: color(under) }],
  against: { on: on.map((x) => ({ color: x })), least: 3 },
});
const no = (): never => assert.fail("参照はない");
const rounded = (c: RGBA): RGBA => ({
  ...c,
  components: c.components.map((v) => Math.round(v * 255) / 255),
});
test("対比が足りる組は、初期の割合と色をそのまま使う", () => {
  for (const [main, under, track] of [
    ["#73DCFF", "#050914", "#0D1A2C"],
    ["#1A1A80", "#FFFFFF", "#F2F2F2"],
  ] as const) {
    const f = made(main, under, [color(track)]),
      s = settle(f, no);
    assert.equal(s.share, 68);
    assert.deepEqual(s.color, settle({ mix: f.mix }, no).color);
  }
});
test("足りない組は、丸めた色で対比 3 に届く最小の割合まで上げる", () => {
  for (const [main, under, track] of [
    ["#20578F", "#FFFFFF", "#D9E0E8"],
    ["#006571", "#FFFFFF", "#C8DEDC"],
    ["#7A2E9E", "#FFF8F0", "#E6DCEB"],
    ["#9A9A9A", "#101010", "#2A2A2A"],
  ] as const) {
    const at = (share: number) =>
        contrast(
          rounded(settle({ mix: made(main, under, [], share).mix }, no).color),
          color(track),
        ),
      s = settle(made(main, under, [color(track)]), no);
    assert(at(68) < 3, `${main} は初期値では足りない例`);
    assert(s.share > 68 && !s.short, main);
    assert(at(s.share) >= 3, `${main} ${at(s.share)}`);
    assert(at(s.share - 0.5) < 3, `${main} は一つ手前では足りない`);
  }
});
test("透けた溝は、下の面と重ねた色で確かめる", () => {
  const track = color("#FFFFFF", 0.2),
    dark = settle(made("#808080", "#000000", [color("#000000"), track]), no),
    light = settle(made("#808080", "#000000", [color("#404040"), track]), no);
  assert.equal(dark.short, undefined);
  assert(light.share > dark.share);
});
test("透けた溝は、重ねた後の一色の溝と同じ割合になる", () => {
  const under = color("#000000"),
    track = color("#FFFFFF", 0.2),
    share = (on: readonly RGBA[]) =>
      settle(made("#808080", "#000000", on), no).share;
  assert.equal(share([under, track]), share([over(track, under)]));
});
test("一番下の面が透けている指定は、対比が決まらないため止まる", () => {
  const f = made("#808080", "#000000", [color("#FFFFFF", 0.1)]);
  assert.throws(() => settle(f, no), /透けない面から書く/);
});
test("丸めた後の色で判定し、丸める前だけ届く割合では止めない", () => {
  const s = settle(made("#151515", "#FFFFFF", [color("#B0B0B0")]), no);
  assert.equal(s.share, 69.5);
});
test("割合を上げるほど対比が下がる組では、最も対比の高い初期の割合を返す", () => {
  const s = settle(made("#808080", "#FFFFFF", [color("#707070")]), no);
  assert.equal(s.short, true);
  assert.equal(s.share, 68);
});
test("どの割合でも届かない組は、最も高い割合の色と理由を返し、届く組は割合と対比を返す", () => {
  const f = made("#B0B0B0", "#FFFFFF", [color("#E0E0E0")]),
    s = settle(f, no);
  assert.equal(s.short, true);
  assert(s.share > 99);
  assert.match(reached(f, s), /対比 3 に届かない.*(99\.5|100)%/);
  const good = made("#20578F", "#FFFFFF", [color("#D9E0E8")]);
  assert.match(reached(good, settle(good, no)), /対比 3 を確かめ/);
  assert.equal(reached({ mix: f.mix }, settle({ mix: f.mix }, no)), "");
});
test("面と対比の書き方の誤りは、理由を示して止まる", () => {
  const mix = [color("#20578F"), 68, color("#FFFFFF")],
    on = ["{Semantic.Base.Data.ProgressTrack.Color}"];
  assert.doesNotThrow(() => authored({ mix, against: { on, least: 3 } }, "x"));
  for (const against of [
    null,
    {},
    { on, least: 1 },
    { on, least: 22 },
    { on: [], least: 3 },
    { on, least: 3, more: 1 },
  ])
    assert.throws(() => authored({ mix, against }, "x"), /against/);
  assert.throws(
    () => authored({ opacity: [mix[0], 50], against: { on, least: 3 } }, "x"),
    /色の指定が不正/,
  );
});
