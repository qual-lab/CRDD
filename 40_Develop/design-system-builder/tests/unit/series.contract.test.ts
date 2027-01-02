/**
 * @packageDocumentation
 * @responsibility 系列の自動配色が、どのキー色と描画面でも守る性質（決まった結果・安定した割当・対比・隣との差・用途の違い）を確かめる。
 * @trace ERB-UT-057
 * @level UT
 * @scope 系列の色の計算と、系列の ID への割当
 * @boundary N/A: 純粋な計算。色は架空の組み合わせで、製品のテーマは使わない
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { must } from "../../src/contracts/must.ts";
import {
  assignSeriesColors,
  type SeriesShape,
  seriesColors,
} from "../../src/contracts/series.ts";

const keys = {
  red: "#C62828",
  blue: "#1E63C6",
  green: "#2E8B45",
  purple: "#7B3FB5",
  yellow: "#F2D21B",
  orange: "#EF7D1A",
  dull: "#7C8794",
  vivid: "#00E5FF",
  gray: "#808080",
};
const surfaces = {
  white: "#FFFFFF",
  light: "#F1EFE8",
  dark: "#14202B",
  black: "#000000",
};
const shapes: readonly SeriesShape[] = ["Line", "Bar"];
const linear = (hex: string) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
const light = (hex: string) => {
  const [r, g, b] = linear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [light(a), light(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const lab = (hex: string) => {
  const [r, g, b] = linear(hex),
    l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ] as const;
};
/** 見た目の差（OKLab の距離）。 */
const apart = (a: string, b: string) =>
  Math.hypot(...lab(a).map((v, i) => v - must(lab(b)[i])));
/** 全部のキー色・描画面・形の組。キー色に近い面も、面の一つとして試す。 */
const cases = Object.entries(keys).flatMap(([name, key]) =>
  [...Object.entries(surfaces), ["near", key] as const].flatMap(([on, back]) =>
    shapes.map((shape) => ({
      name: `${name} / ${on} / ${shape}`,
      key,
      back,
      shape,
    })),
  ),
);

test("どのキー色と描画面でも、読み取れる対比の、有効な色を返す", () => {
  for (const { name, key, back, shape } of cases)
    for (const color of seriesColors(key, back, 12, shape)) {
      assert.match(color, /^#[0-9A-F]{6}$/, name);
      assert.ok(contrast(color, back) >= 3, `${name} ${color}`);
    }
});
test("同じ入力は同じ色になり、系列が増えても前の色は変わらない", () => {
  for (const { name, key, back, shape } of cases) {
    const many = seriesColors(key, back, 23, shape);
    assert.deepEqual(seriesColors(key, back, 23, shape), many, name);
    for (const count of [0, 1, 2, 5, 10, 11])
      assert.deepEqual(
        seriesColors(key, back, count, shape),
        many.slice(0, count),
        `${name} ${count}`,
      );
  }
});
test("隣り合う系列は、並べても見分けられる差を持つ", () => {
  for (const { name, key, back, shape } of cases) {
    const colors = seriesColors(key, back, 12, shape);
    // 中間の明るさの面では、対比を保てる明るさの幅が狭いので、差も小さくなる。
    const least = back === key ? 0.05 : 0.07;
    for (const [i, color] of colors.entries())
      if (i)
        assert.ok(
          apart(color, must(colors[i - 1])) >= least,
          `${name} ${i} ${colors[i - 1]} ${color}`,
        );
  }
});
test("10系列までは、離れた系列どうしも見分けられる差を持つ", () => {
  for (const { name, key, back, shape } of cases)
    for (const [count, least] of back === key
      ? ([
          [5, 0.05],
          [10, 0.025],
        ] as const)
      : ([
          [5, 0.07],
          [10, 0.04],
        ] as const)) {
      const colors = seriesColors(key, back, count, shape);
      for (const [i, a] of colors.entries())
        for (const b of colors.slice(i + 1))
          assert.ok(apart(a, b) >= least, `${name} ${count} ${a} ${b}`);
    }
});
test("線と面は、同じキー色と描画面から、用途に合わせた別の色になる", () => {
  for (const key of Object.values(keys))
    for (const back of Object.values(surfaces))
      assert.notDeepEqual(
        seriesColors(key, back, 5, "Line"),
        seriesColors(key, back, 5, "Bar"),
      );
});
test("先頭の系列はキー色の色合いを保ち、色味のないキー色では色味を付けない", () => {
  const hue = (hex: string) => {
    const [, a, b] = lab(hex);
    return Math.atan2(b, a);
  };
  for (const [name, key] of Object.entries(keys))
    for (const back of Object.values(surfaces))
      for (const shape of shapes) {
        const first = must(seriesColors(key, back, 1, shape)[0]);
        if (name === "gray") {
          const [, a, b] = lab(first);
          assert.ok(Math.hypot(a, b) < 0.02, `${name} ${first}`);
        } else {
          const d = Math.abs(hue(first) - hue(key)),
            turn = Math.min(d, 2 * Math.PI - d);
          assert.ok(turn < 0.12, `${name} ${back} ${first} ${turn}`);
        }
      }
});
test("色は系列の ID に割り当て、並べ替え・絞り込み・後から来た系列で変えず、指定した色を優先する", () => {
  const domain = ["a", "b", "c", "d"],
    of = (ids: readonly string[], own: Record<string, `#${string}`> = {}) =>
      assignSeriesColors(
        keys.blue,
        surfaces.white,
        domain,
        ids.map((id) => ({ id, label: id, color: own[id] })),
        "Bar",
      ),
    all = of(domain);
  assert.deepEqual(of(["d", "b"]), { d: all.d, b: all.b });
  assert.deepEqual(of(["d", "c", "b", "a"]), all);
  const later = of(["z", "a"]);
  assert.equal(later.a, all.a);
  assert.ok(!Object.values(all).includes(must(later.z)));
  const own = of(domain, { b: "#123456" });
  assert.deepEqual(own, { ...all, b: "#123456" });
  assert.deepEqual(of([]), {});
  // 元の色か描画面に塗りがないときは、自動の色だけを今の文字色に任せる。
  for (const [key, back] of [
    ["None", surfaces.white],
    [keys.blue, "None"],
  ] as const)
    assert.deepEqual(
      assignSeriesColors(
        key,
        back,
        ["a"],
        [
          { id: "a", label: "a" },
          { id: "b", label: "b", color: "#123456" },
        ],
        "Bar",
      ),
      { a: "Current", b: "#123456" },
    );
});
