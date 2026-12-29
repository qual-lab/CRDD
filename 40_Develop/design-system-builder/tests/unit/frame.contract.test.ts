/**
 * @packageDocumentation
 * @responsibility 置き方・変形・重なり順・透明度・動きの値が、定義と公開入力の両方で、型・単位・範囲どおりに受け入れられるか止まることを確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope 部品の枠の共通の属性の値
 * @boundary N/A: 純粋な計算
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  accepts,
  declared,
  given,
  type Property,
} from "../../src/contracts/style-properties.ts";
import { rootPart } from "../../src/contracts/root.ts";
const px = (value: number) => ({ value, unit: "px" }),
  ms = (value: number) => ({ value, unit: "ms" }),
  takes = (property: Property, value: unknown) =>
    accepts(
      property,
      rootPart,
      value,
      () => false,
      () => false,
    );
const cases: [
  property: Property,
  source: [string, unknown][],
  stops: string[],
  input: unknown[],
  refused: unknown[],
][] = [
  [
    "Position",
    [["Auto", "Auto"]],
    ["Fixed"],
    ["Auto", "Absolute"],
    ["absolute", 0],
  ],
  ["Anchor", [["TopLeft", "TopLeft"]], ["Middle"], ["BottomRight"], ["left"]],
  [
    "X",
    [
      ["0", px(0)],
      ["-8px", px(-8)],
    ],
    ["None"],
    [0, px(-8), { value: -10, unit: "%" }],
    ["None", 8, ms(8)],
  ],
  ["Left", [["None", undefined]], ["Auto"], [0, "None", px(-8)], ["Auto", 8]],
  [
    "ZIndex",
    [
      ["Auto", "auto"],
      ["-1", -1],
    ],
    ["1.5"],
    ["Auto", 0, -1, 3],
    [1.5, "None", px(1)],
  ],
  ["Rotate", [["8", 8]], ["8px"], [0, -45.5, 720], [px(8), "8deg", Number.NaN]],
  [
    "ScaleX",
    [["1.05", 1.05]],
    ["None"],
    [0, 0.5, 2],
    ["50%", Number.POSITIVE_INFINITY],
  ],
  ["Opacity", [["0.8", 0.8]], ["1.2"], [0, 1], [-0.1, 1.1, 50]],
  [
    "Target",
    [
      ["None", []],
      ["Opacity+TranslateY", ["Opacity", "TranslateY"]],
    ],
    ["opacity", "Width", "Opacity+Opacity"],
    ["None", [], ["ScaleX", "Opacity"]],
    ["Opacity", ["Width"], ["Opacity", "Opacity"], 0],
  ],
  [
    "Duration",
    [
      ["0", ms(0)],
      ["200ms", ms(200)],
    ],
    ["-1ms", "200", "2s"],
    [0, ms(200)],
    [200, ms(-1), px(200), "None"],
  ],
  [
    "Easing",
    [["EaseOut", "EaseOut"]],
    ["ease-out"],
    ["Linear", "EaseInOut"],
    ["Bounce"],
  ],
];
describe("枠の共通の属性の値", () => {
  for (const [property, sources, stops, input, refused] of cases)
    test(`${property} は、型・単位・範囲に合う値だけを受ける`, () => {
      for (const [raw, value] of sources) {
        const read = declared(property, `Value.${raw}`);
        if (value !== undefined) assert.deepEqual(read, value, raw);
      }
      for (const raw of stops)
        assert.throws(() => declared(property, `Value.${raw}`), Error, raw);
      for (const v of input) assert(takes(property, v), JSON.stringify(v));
      for (const v of refused) assert(!takes(property, v), String(v));
    });
  test("0 と未指定（None・Auto）を、別の値として渡す", () => {
    assert.deepEqual(given("Left", 0, {}), { value: px(0) });
    assert.notDeepEqual(given("Left", "None", {}), given("Left", 0, {}));
    assert.deepEqual(given("ZIndex", 0, {}), { value: 0 });
    assert.deepEqual(given("ZIndex", "Auto", {}), { value: "auto" });
    assert.deepEqual(given("Opacity", 0, {}), { value: 0 });
    assert.deepEqual(given("Duration", 0, {}), { value: ms(0) });
  });
});
