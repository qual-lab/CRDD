/**
 * @packageDocumentation
 * @responsibility 塗り（Fill）の値の形・参照・Web への変換を、製品の定義なしで確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope contracts/token-types と renderers/web/bindings
 * @boundary 同じプロセスの中だけ。ファイル・ブラウザーは使わない
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  flatColor,
  followed,
  references,
  tokenTypes,
  wrong,
} from "../../src/contracts/token-types.ts";
import { planesCSS, valueCSS } from "../../src/renderers/web/bindings.ts";
const rgba = (r: number, g: number, b: number, alpha = 1) => ({
    colorSpace: "srgb",
    components: [r, g, b],
    alpha,
  }),
  red = rgba(1, 0, 0),
  blue = rgba(0, 0, 1),
  px = (value: number) => ({ value, unit: "px" }),
  pc = (value: number) => ({ value, unit: "%" }),
  stops = [{ color: red }, { color: blue }],
  linear = { kind: "linear", angle: 90, stops },
  radial = {
    kind: "radial",
    shape: "ellipse",
    center: { x: pc(50), y: pc(20) },
    radius: { x: pc(30), y: px(40) },
    stops,
  },
  none = () => false;
describe("塗りの形", () => {
  for (const [name, value] of [
    ["塗りなし", []],
    ["一色", [{ kind: "solid", color: red }]],
    ["線状", [linear]],
    ["放射状（楕円）", [radial]],
    ["放射状（円）", [{ ...radial, shape: "circle", radius: px(3) }]],
    ["面いっぱいの円", [{ ...radial, shape: "circle", radius: "auto" }]],
    [
      "同じ位置に置く硬い境目",
      [
        {
          ...linear,
          stops: [
            { color: red, position: px(1) },
            { color: blue, position: px(1) },
          ],
        },
      ],
    ],
    [
      "単位の違う位置",
      [
        {
          ...linear,
          stops: [
            { color: red, position: px(10) },
            { color: blue, position: pc(5) },
          ],
        },
      ],
    ],
  ] as const)
    test(`受ける：${name}`, () =>
      assert.equal(wrong("fill", value), undefined));
  for (const [name, value, reason] of [
    ["並びでない", { kind: "solid", color: red }, /並びではない/],
    ["色そのもの", red, /並びではない/],
    ["CSS の文字列", "linear-gradient(red,blue)", /並びではない/],
    ["CSS の文字列の層", ["red"], /1 層目：層の形ではない/],
    ["未知の種類", [{ kind: "conic", stops }], /層の種類は/],
    ["任意の CSS", [{ kind: "solid", color: red, css: "x" }], /ない項目 css/],
    ["色なし", [{ kind: "solid" }], /色がない/],
    [
      "色の成分不足",
      [{ kind: "solid", color: { ...red, components: [1] } }],
      /1 層目/,
    ],
    [
      "点が足りない",
      [{ ...linear, stops: [{ color: red }] }],
      /色の点は2つ以上/,
    ],
    ["有限でない角度", [{ ...linear, angle: Number.NaN }], /有限の角度/],
    [
      "有限でない位置",
      [
        {
          ...linear,
          stops: [{ color: red, position: px(Infinity) }, { color: blue }],
        },
      ],
      /1 点目：位置は/,
    ],
    [
      "単位が違う位置",
      [
        {
          ...linear,
          stops: [
            { color: red, position: { value: 1, unit: "lh" } },
            { color: blue },
          ],
        },
      ],
      /位置は px か %/,
    ],
    [
      "戻る位置",
      [
        {
          ...linear,
          stops: [
            { color: red, position: px(5) },
            { color: blue, position: px(4) },
          ],
        },
      ],
      /2 点目：位置が前の点より手前/,
    ],
    ["形", [{ ...radial, shape: "square" }], /circle か ellipse/],
    [
      "円に % の半径",
      [{ ...radial, shape: "circle", radius: pc(3) }],
      /radius は/,
    ],
    ["0 の半径", [{ ...radial, radius: { x: px(0), y: px(1) } }], /radius は/],
    ["中心なし", [{ ...radial, center: undefined }], /center は/],
    [
      "0 の大きさ",
      [{ ...linear, size: { width: px(0), height: px(1) } }],
      /size は正/,
    ],
    ["繰り返し", [{ ...linear, repeat: "round" }], /repeat は/],
    [
      "2 層目の誤り",
      [
        { kind: "solid", color: red },
        { ...linear, stops: [] },
      ],
      /2 層目：/,
    ],
  ] as [string, unknown, RegExp][])
    test(`止める：${name}`, () =>
      assert.match(wrong("fill", value) ?? "", reason));
});
describe("塗りの参照", () => {
  test("層と色の点の中の参照を、色の型と場所を示して並べる", () => {
    const value = tokenTypes.fill.authored?.(
      [
        { kind: "solid", color: "{Semantic.Base.A.Color}" },
        {
          ...linear,
          stops: [
            { color: { opacity: ["{Semantic.Base.B.Color}", 20] } },
            { color: { mix: ["{Semantic.Base.C.Color}", 50, blue] } },
          ],
        },
      ],
      "試験",
    );
    const found = references("fill", value as never);
    assert.deepEqual(
      found.map((r) => [r.id.split(".")[2], r.type]),
      [
        ["A", "color"],
        ["B", "color"],
        ["C", "color"],
      ],
    );
    assert.ok(
      found.every((r) => r.at),
      JSON.stringify(found),
    );
  });
  test("全体の参照は塗りの型、一色の塗りはその色に従い、層を持てばどの色にも従わない", () => {
    assert.deepEqual(
      references("fill", "{Semantic.Components.X.Y.Z.Fill}").map((r) => r.type),
      ["fill"],
    );
    const one = { kind: "solid", color: "{Semantic.Base.A.Color}" };
    assert.equal(followed([one]), "Semantic.Base.A.Color");
    assert.equal(followed("{Semantic.Base.A.Fill}"), "Semantic.Base.A.Fill");
    assert.equal(followed([one, linear]), "");
    assert.equal(flatColor([one, linear]), undefined);
    assert.equal((flatColor([]) as { alpha: number }).alpha, 0);
  });
});
describe("Web への変換", () => {
  const size = { width: px(4), height: px(5) },
    layers = [
      { kind: "solid", color: red },
      { ...linear, angle: 10, size, repeat: "none" },
      { ...linear, angle: 20, position: { x: pc(1), y: px(2) } },
      { ...radial, repeat: "horizontal" },
    ];
  /** 括弧の外の「,」で分ける。 */
  const list = (css = "") => {
    let depth = 0;
    return css
      .replace(/[(),]/g, (c) => {
        if (c === "(") depth++;
        if (c === ")") depth--;
        return c === "," && !depth ? "\n" : c;
      })
      .split("\n");
  };
  test("下から上の層を、手前から書く CSS へ、大きさ・位置・繰り返しを組のまま変える", () => {
    assert.equal(valueCSS("fill", layers, "Fill"), "#FF0000");
    const css = planesCSS(layers, none),
      back = Object.fromEntries(
        Object.entries(css).map(([k, v]) => [k, list(v).reverse()]),
      );
    assert.deepEqual(
      back.image?.map((x) => x.match(/^(?:linear-gradient\(\d+|radial)/)?.[0]),
      ["linear-gradient(10", "linear-gradient(20", "radial"],
    );
    assert.deepEqual(back.size, ["4px 5px", "cover", "cover"]);
    assert.deepEqual(back.position, ["0% 0%", "1% 2px", "0% 0%"]);
    assert.deepEqual(back.repeat, ["no-repeat", "repeat", "repeat-x"]);
  });
  test("層を持たない値は、画像なしだけを返す", () => {
    for (const v of [
      [],
      [{ kind: "solid", color: red }],
      "{Semantic.Base.A.Fill}",
    ])
      assert.deepEqual(planesCSS(v, none), { image: "none" });
    assert.equal(valueCSS("fill", [], "Fill"), "transparent");
    assert.equal(valueCSS("fill", [linear], "Fill"), "transparent");
  });
  test("途中の単色の層も、下の層を隠す色として描く", () => {
    const css = planesCSS([linear, { kind: "solid", color: blue }], none);
    assert.deepEqual(
      list(css.image).map((x) => x.slice(0, 24)),
      ["linear-gradient(#0000FF,", "linear-gradient(90deg in"],
    );
  });
});
