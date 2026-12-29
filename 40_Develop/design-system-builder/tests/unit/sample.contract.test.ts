/**
 * @packageDocumentation
 * @responsibility 見本の応答例の前提：今の値への当てはまり、二つの例の重なり、画面の見本を置く側の名前へ直すときの引き継ぎを、架空の値で確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope 応答例の照合と引き継ぎ
 * @boundary メモリ内。ファイル・描画は使わない
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { carry, unfitted } from "../../src/build/samples.ts";
import { bind, event } from "../../src/contracts/composition.ts";
import {
  holds,
  overlaps,
  type Responses,
  type SampleFile,
} from "../../src/contracts/sample.ts";
test("前提は、書いた項目だけを入れ子の記録まで比べ、並びは全体を比べる", () => {
  const now = { shelf: { name: "甲", rows: ["一", "二"], open: false }, n: 0 };
  for (const [from, expected] of [
    [{}, true],
    [{ shelf: {} }, true],
    [{ shelf: { name: "甲" } }, true],
    [{ shelf: { name: "乙" } }, false],
    [{ shelf: { rows: ["一", "二"] } }, true],
    // 並びの一部・順番違いは、同じ前提ではない。
    [{ shelf: { rows: ["一"] } }, false],
    [{ shelf: { rows: ["二", "一"] } }, false],
    [{ shelf: { open: false }, n: 0 }, true],
    // 0・false・指定なしを区別する。
    [{ shelf: { open: 0 } }, false],
    [{ n: false }, false],
    [{ missing: 1 }, false],
    [{ shelf: { name: { of: "甲" } } }, false],
  ] as const)
    assert.equal(holds(from, now), expected, JSON.stringify(from));
});
test("同時に成り立たない前提の例は重ならず、どちらも成り立ち得る例は重なる", () => {
  const args = ["a"];
  for (const [a, b, expected] of [
    [{ args }, { args: ["b"] }, false],
    [{ args }, { args }, true],
    [{ args }, {}, true],
    [{ args, from: { n: 1 } }, { args, from: { n: 2 } }, false],
    [{ args, from: { n: 1 } }, { args, from: { n: 1 } }, true],
    // 別の項目の前提は、同時に成り立ち得る。
    [{ args, from: { n: 1 } }, { args, from: { m: 1 } }, true],
    [{ args, from: { x: { n: 1 } } }, { args, from: { x: { n: 2 } } }, false],
    // 前提のない例は、どの値にも当てはまる。
    [{ args, from: { n: 1 } }, { args }, true],
    [{ args, from: {} }, { args, from: { n: 1 } }, true],
  ] as const) {
    assert.equal(overlaps(a, b), expected, JSON.stringify([a, b]));
    assert.equal(overlaps(b, a), expected, JSON.stringify([b, a]));
  }
});
const inputs = {
    shelfRows: "text[]",
    onAsk: { type: "event", args: ["text"], returns: "boolean" },
  } as unknown as Parameters<typeof carry>[3],
  props = { rows: bind("shelfRows"), tone: "明", ask: event("onAsk") };
test("画面の応答例は、前提の名前を置く側の入力へ直し、置く側が受け取らない値を前提にした例だけを使えない例として残す", () => {
  const given: SampleFile = {
      properties: { rows: ["一"], tone: "明" },
      data: { full: { rows: ["一", "二"], tone: "明" }, one: { rows: ["一"] } },
      events: {
        ask: [
          { args: ["名前"], from: "one", returns: true, set: "full" },
          { args: ["直書き"], from: { rows: ["一", "二"] }, returns: false },
          // tone は、置く側がつないでいない。
          { args: ["色"], from: { tone: "明" }, returns: true },
          { args: ["混在"], from: "full", returns: true },
          { args: ["前提なし"], returns: true },
          { args: ["どの値でも"], from: {}, returns: true },
        ],
        lost: [{ args: ["a"], returns: true }],
      },
      cases: {
        断る: { ask: [{ from: { tone: "暗" }, returns: false }] },
        受ける: { ask: [{ from: "one", returns: true }] },
      },
    },
    { file } = carry(
      { with: ["SCR-000901"] },
      given,
      props,
      inputs,
      () => undefined,
    ),
    list = (r: Responses | undefined) =>
      r?.onAsk?.filter((x) => !(unfitted in x));
  assert.deepEqual(list(file.events), [
    {
      args: ["名前"],
      from: { shelfRows: ["一"] },
      returns: true,
      set: { shelfRows: ["一", "二"] },
    },
    { args: ["直書き"], from: { shelfRows: ["一", "二"] }, returns: false },
    { args: ["前提なし"], returns: true },
    { args: ["どの値でも"], from: {}, returns: true },
  ]);
  assert.deepEqual(Object.keys(file.events ?? {}), ["onAsk"]);
  assert.deepEqual(list(file.cases?.断る), []);
  assert.equal(file.cases?.断る?.onAsk?.length, 1);
  assert.deepEqual(list(file.cases?.受ける), [
    { from: { shelfRows: ["一"] }, returns: true },
  ]);
});
test("置く側がつないでいない値を変える候補は、並びを保ったまま、試せない候補に挙げる", () => {
  const given: SampleFile = {
      properties: { rows: ["一"], tone: "明" },
      options: {
        色: { 明: { tone: "明" }, 暗: { tone: "暗" }, 一行: { rows: ["一"] } },
        調子: "tone",
        行: "rows",
      },
    },
    choices = (name: string) => (name === "tone" ? ["明", "暗"] : undefined),
    made = carry({ with: ["SCR-000901"] }, given, props, inputs, choices);
  // 開始値と同じ値へ戻す候補は、つないでいなくても結果が変わらない。
  assert.deepEqual(made.unfit, { 色: ["暗"], 調子: ["暗"] });
  assert.deepEqual(made.file.options, {
    色: { 明: {}, 暗: {}, 一行: { shelfRows: ["一"] } },
    調子: { 明: {}, 暗: {} },
    行: "shelfRows",
  });
  // 置く側が同じ候補の値を自分で書けば、試せる。
  assert.deepEqual(
    carry(
      { with: ["SCR-000901"], options: { 色: { 暗: { shelfRows: ["二"] } } } },
      given,
      props,
      inputs,
      choices,
    ).unfit,
    { 調子: ["暗"] },
  );
});
test("画面の応答条件・最初の選択・戻す選択を引き継ぎ、反映できない値を入れ替える例と、ない名前は通さない", () => {
  const given: SampleFile = {
      properties: { rows: ["一"], tone: "明" },
      options: { 行: { 一: { rows: ["一"] }, 二: { rows: ["二"] } } },
      start: { 行: "二" },
      resets: { 行: { 応答条件: "受理" } },
      events: {
        ask: [
          { args: ["行だけ"], from: {}, returns: true, set: { rows: ["二"] } },
          // tone は、置く側がつないでいない。
          {
            args: ["調子も"],
            from: {},
            returns: true,
            set: { rows: ["二"], tone: "暗" },
          },
        ],
      },
      cases: { 受理: { ask: [{ returns: true }] } },
    },
    made = (extra: SampleFile) =>
      carry(
        { with: ["SCR-000901"], ...extra },
        given,
        props,
        inputs,
        () => undefined,
      ).file,
    own = made({ cases: { 保留: { onAsk: [{ returns: false }] } } });
  assert.deepEqual(own.start, { 行: "二" });
  assert.deepEqual(own.resets, { 行: { 応答条件: "受理" } });
  assert.deepEqual(own.cases, {
    受理: { onAsk: [{ returns: true }] },
    保留: { onAsk: [{ returns: false }] },
  });
  // 使えない例も、共通の例で代わりに答えないよう、引数を残す。
  assert.deepEqual(
    own.events?.onAsk?.map((x) => [x.args, unfitted in x]),
    [
      [["行だけ"], false],
      [["調子も"], true],
    ],
  );
  assert.throws(
    () => made({ options: { 行: { 二: "ない名前" } } }),
    /見本のデータがない ない名前/,
  );
});
