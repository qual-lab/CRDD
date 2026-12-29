/**
 * @packageDocumentation
 * @responsibility 試行の登録の検査：入口・案・ブランド・共通設計への参照・固定した素材の誤りを、所有者とファイルを示して止める。
 * @trace ERB-IT-053
 * @level IT
 * @scope 試行の出力
 * @boundary リポジトリ内の一時領域
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { writeTrials } from "../../src/build/trials.ts";
import type { Product } from "../../src/registry/collect.ts";
import { area, clean } from "../support/area.ts";

const id = "UI-000901",
  put = (file: string, body: string) => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, body);
  };
const plan = {
    id: "A",
    name: "A案",
    entry: "A/index.html",
    follows: "fixed",
    previews: { top: "top" },
    ...Object.fromEntries(
      [
        "intent",
        "flow",
        "returnPath",
        "tradeoff",
        "design",
        "layout",
        "hierarchy",
        "adaptation",
      ].map((k) => [k, "説明"]),
    ),
  },
  font = "書体",
  hash = createHash("sha256").update(font).digest("hex"),
  unit = {
    id,
    name: "架空",
    themes: { dusk: "Dusk" },
    screens: { top: "Top" },
    datasets: { standard: "標準" },
    plans: [plan],
    references: { states: "guide.html#states" },
    materials: [
      { as: "Assets/Fonts", from: "Acme/Fonts", files: { "a.woff2": hash } },
    ],
  };
let root = "";
const write = (change: object = {}) => {
  const dir = join(root, id),
    ui = {
      id,
      namespace: "Acme",
      dir,
      definition: { id, namespace: "Acme" },
    };
  put(join(dir, "Trials/trials.json"), JSON.stringify({ ...unit, ...change }));
  return writeTrials(
    {
      ui,
      chain: [ui],
      parts: [],
      screens: [],
      beside: { uis: [], screens: [], owners: [] },
      messages: [],
      placers: {},
    } satisfies Product,
    join(root, "out"),
    { nova: ["dusk"] },
  );
};
describe("試行の登録", () => {
  before(() => {
    root = area("trials");
    put(join(root, id, "Trials/A/index.html"), "<p>A</p>");
    put(join(root, id, "Trials/A/note.md"), "記録");
    put(join(root, id, "Assets/Fonts/a.woff2"), font);
    put(
      join(root, "out/Products/Acme/guide.html"),
      '<h2 id="states">状態</h2>',
    );
  });
  after(clean);
  test("登録のとおりに、入口・素材・一覧を出力する", () => {
    assert.equal(write()?.plans.length, 1);
    const at = (f: string) =>
      readFileSync(join(root, "out/Trials", id, f), "utf8");
    assert.equal(at("Assets/Fonts/a.woff2"), font);
    assert.equal(at("A/index.html"), "<p>A</p>");
    assert.throws(() => at("A/note.md"), /ENOENT/);
    assert.match(at("index.html"), /架空/);
  });
  test("データセットの表示名は自由で、最初に選ぶものの有無だけを確かめる", () => {
    // 以前は、standard の表示名を「標準」に固定していた。
    for (const datasets of [{ standard: "通常の一日", busy: "混雑" }, {}])
      assert.equal(write({ datasets })?.plans.length, 1);
  });
  const faults: [string, object, RegExp][] = [
    [
      "最初に選ぶデータがない",
      { datasets: { busy: "混雑" } },
      /datasets[\s\S]*standard/,
    ],
    [
      "入口がない",
      { plans: [{ ...plan, entry: "B/index.html" }] },
      /A B\/index/,
    ],
    ["案の重複", { plans: [plan, plan] }, /重複/],
    ["登録にない項目", { toolbar: "x" }, /未定義の項目 toolbar/],
    ["対象の違い", { id: "UI-000902" }, /UI-000902/],
    ["ないブランド", { plans: [{ ...plan, brands: ["none"] }] }, /none/],
    [
      "ないページへの参照",
      { references: { states: "missing.html" } },
      /参照先がない .*missing\.html/,
    ],
    [
      "ない見出しへの参照",
      { references: { states: "guide.html#none" } },
      /見出しがない .*#none/,
    ],
    [
      "素材の変化",
      {
        materials: [
          { as: "x", from: "Acme/Fonts", files: { "a.woff2": "0".repeat(64) } },
        ],
      },
      /素材が変わった/,
    ],
    [
      "素材の所属",
      { materials: [{ as: "x", from: "Other/Fonts", files: {} }] },
      /所属がない .*Other/,
    ],
  ];
  for (const [name, change, expected] of faults)
    test(`${name}は、対象を示して止まる`, () => {
      assert.throws(
        () => write(change),
        (e: Error) => expected.test(e.message) && e.message.includes(id),
      );
    });
});
