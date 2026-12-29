/**
 * @packageDocumentation
 * @responsibility 値の要約による照合が、値・経路・順序・欠落・重複・環境の違いを見落とさず、種類・ID・期待値・実値を示すことを、実際の値の一件をわざと変えて確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope 試験の照合（tests/support/summary.ts）
 * @boundary N/A: 純粋な計算
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { must } from "../../src/contracts/must.ts";
import {
  type Attribute,
  compare,
  type Described,
  explain,
  flaws,
  type Summary,
  summarize,
} from "../support/summary.ts";
const key = "Tile.Primary nova/dusk narrow",
  attribute = (path: string, value: unknown): Attribute & { type: string } => ({
    id: `Semantic.Components.Tile.Primary.${path}`,
    path,
    state: "",
    type: "dimension",
    route: [`Semantic.Components.Tile.Primary.${path}`, "Semantic.Base.Size"],
    value,
  }),
  px = (value: number) => ({ value, unit: "px" }),
  made = () => ({
    inherits: [{ of: "Slab.Core" }],
    attributes: [
      attribute("Container.Height", px(36)),
      attribute("Container.Gap", px(4)),
      attribute("Container.Radius", px(4)),
    ],
  });
type Made = ReturnType<typeof made>;
const kindsOf = (change: (v: Made) => void): readonly string[] => {
  const v = made();
  change(v);
  const table = (x: Described): Record<string, Summary> => ({
    [key]: summarize(x),
  });
  return compare(table(made()), table(v)).flatMap((d) => d.kinds);
};
const told = (change: (v: Made) => void): string[] => {
  const v = made();
  change(v);
  return explain(key, made(), v);
};
const height = "Semantic.Components.Tile.Primary.Container.Height";
test("変えていない値は、同じと数え、誤りも出さない", () => {
  assert.deepEqual(
    kindsOf(() => {}),
    [],
  );
  assert.deepEqual(
    told(() => {}),
    [],
  );
  assert.deepEqual(flaws(key, made()), []);
});
test("属性の値・経路・順序・欠落・余分・重複・継承の違いを、種類ごとに見つける", () => {
  const cases: [string, (v: Made) => void, string[], RegExp][] = [
    [
      "値",
      (v) => {
        (v.attributes[0] as Attribute).value = px(37);
      },
      ["内容"],
      /Container\.Height value：期待 \{"value":36,"unit":"px"\}／実際 \{"value":37,"unit":"px"\}/,
    ],
    [
      "単位",
      (v) => {
        (v.attributes[0] as Attribute).value = { value: 36, unit: "em" };
      },
      ["内容"],
      /Container\.Height value：.*"em"/,
    ],
    [
      "経路",
      (v) => {
        (v.attributes[0] as Attribute).route = [height, "Semantic.Base.Other"];
      },
      ["内容"],
      /Container\.Height route：期待 .*Base\.Size.*／実際 .*Base\.Other/,
    ],
    [
      "順序",
      (v) => {
        v.attributes.reverse();
      },
      ["順序"],
      /1 番目の属性：期待 ".*Container\.Height"／実際 ".*Container\.Radius"/,
    ],
    [
      "欠落",
      (v) => {
        v.attributes.shift();
      },
      ["件数", "属性の顔ぶれ", "順序", "内容"],
      /Container\.Height：期待 \{"value":36,"unit":"px"\}／実際 なし/,
    ],
    [
      "余分",
      (v) => {
        v.attributes.push(attribute("Container.Width", px(1)));
      },
      ["件数", "属性の顔ぶれ", "順序", "内容"],
      /Container\.Width：期待 なし／実際 \{"value":1,"unit":"px"\}/,
    ],
    [
      "重複",
      (v) => {
        v.attributes.push(attribute("Container.Height", px(36)));
      },
      ["件数", "属性の顔ぶれ", "順序", "内容"],
      /Container\.Height 実際の側で重複/,
    ],
    [
      "件数が同じ入れ替わり",
      (v) => {
        v.attributes[0] = attribute("Container.Width", px(36));
      },
      ["属性の顔ぶれ", "順序", "内容"],
      /Container\.Width：期待 なし/,
    ],
    [
      "継承",
      (v) => {
        v.inherits = [];
      },
      ["属性以外"],
      /inherits：期待 \[\{"of":"Slab\.Core"\}\]／実際 \[\]/,
    ],
  ];
  for (const [name, change, kinds, message] of cases) {
    assert.deepEqual(kindsOf(change), kinds, name);
    const lines = told(change);
    assert.ok(
      lines.some((x) => x.startsWith(key) && message.test(x)),
      `${name}\n${lines.join("\n")}`,
    );
  }
});
test("環境・条件の組の欠落と余分を、件数が同じでも見つける", () => {
  const s = summarize(made());
  assert.deepEqual(
    compare(
      { "A nova/dawn": s, "A nova/dusk": s },
      { "A nova/dawn": s, "A nova/noon": s },
    ),
    [
      { key: "A nova/dusk", kinds: ["欠落"] },
      { key: "A nova/noon", kinds: ["余分"] },
    ],
  );
});
test("解決しなかった値・別の場所から始まる経路・重複・空の結果を、属性の ID で示す", () => {
  const v = made(),
    [a, b, c] = v.attributes.map((x): Attribute => x);
  must(a).value = null;
  must(b).value = undefined;
  must(c).route = ["Semantic.Base.Size"];
  v.attributes.push(attribute("Container.Height", px(36)));
  const found = flaws(key, v);
  for (const x of [
    /Container\.Height 値：期待 解決した値／実際 null/,
    /Container\.Gap 値：期待 解決した値／実際 なし/,
    /Container\.Radius 経路の始まり：期待 .*Radius／実際 "Semantic\.Base\.Size"/,
    /Container\.Height 重複している/,
  ])
    assert.equal(found.filter((l) => x.test(l)).length, 1, String(x));
  assert.equal(found.length, 4);
  assert.deepEqual(flaws(key, { attributes: [] }), [`${key} 属性が一つもない`]);
});
