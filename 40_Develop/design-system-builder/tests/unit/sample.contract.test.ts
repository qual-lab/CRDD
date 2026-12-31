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
  misfit,
  nextOf,
  overlaps,
  type Responses,
  type SampleFile,
  sameArgs,
  strayAny,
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
test("並びの前提は、番号で指した要素だけを比べ、同じ番号の違う前提とは重ならない", () => {
  const now = {
      rows: [
        { id: "a", n: 1, open: true },
        { id: "b", n: 2 },
      ],
    },
    has = (of: Record<string, unknown>) => ({
      rows: { $: "items", key: "id", has: of },
    });
  for (const [from, expected] of [
    [has({ a: { n: 1 } }), true],
    [has({ a: { n: 1 }, b: { n: 2 } }), true],
    [has({ a: { n: 2 } }), false],
    [has({ c: {} }), false],
    [has({}), true],
  ] as const)
    assert.equal(holds(from, now), expected, JSON.stringify(from));
  assert.equal(holds(has({ a: {} }), { rows: { a: 1 } }), false);
  const from = (of: Record<string, unknown>) => ({ from: has(of) as never });
  assert.equal(overlaps(from({ a: { n: 1 } }), from({ a: { n: 2 } })), false);
  assert.equal(overlaps(from({ a: { n: 1 } }), from({ b: { n: 2 } })), true);
  // ないことを前提にできる。あることを前提にしたものとは重ならない。
  const lacks = (...ids: string[]) => ({
    rows: { $: "items", key: "id", lacks: ids },
  });
  assert.equal(holds(lacks("c"), now), true);
  assert.equal(holds(lacks("c", "a"), now), false);
  assert.equal(
    overlaps({ from: lacks("a") as never }, from({ a: { n: 1 } })),
    false,
  );
  assert.equal(
    overlaps({ from: lacks("a") as never }, from({ b: { n: 2 } })),
    true,
  );
});
test("どの値でもよい引数は、その所だけを問わず、ほかの引数と項目は比べる", () => {
  const any = { $: "any" };
  assert.ok(sameArgs(["a", any], ["a", "書いた理由"]));
  assert.ok(sameArgs([{ id: "a", why: any }], [{ id: "a", why: "" }]));
  assert.ok(!sameArgs(["a", any], ["b", "書いた理由"]));
  assert.ok(!sameArgs([{ id: "a", why: any }], [{ id: "b", why: "" }]));
  assert.ok(!sameArgs([{ id: "a" }], [{ id: "a", why: "" }]));
  assert.ok(!sameArgs([["a", any]], [["a"]]));
});
test("引数のほかに残った、どの値でもよい印の場所を返す", () => {
  const any = { $: "any" };
  assert.equal(strayAny(any), "値");
  assert.equal(strayAny({ a: { rows: ["一", any] } }), "a.rows.1");
  assert.equal(strayAny({ a: { $: "raised", at: 0 }, b: null }), undefined);
});
test("値がないことを前提にした例は、値のある例と重ならない", () => {
  const none = { $: "none" },
    from = (v: unknown) => ({ from: { shelf: { name: v } } as never });
  assert.equal(holds({ shelf: { name: none } }, { shelf: {} }), true);
  assert.equal(
    holds({ shelf: { name: none } }, { shelf: { name: "" } }),
    false,
  );
  assert.equal(overlaps(from(none), from("甲")), false);
  assert.equal(overlaps(from(none), from(none)), true);
});
test("一部だけの変更は、書いた項目と番号の要素だけを替え、先の操作の結果と、元の値を変えない", () => {
  const now = {
      name: "棚",
      rows: [
        { id: "a", n: 1, note: "前の操作で書いた文" },
        { id: "b", n: 2 },
      ],
    },
    before = structuredClone(now),
    raised = (at: number, path?: string) => ({
      $: "raised",
      at,
      ...(path ? { path } : {}),
    }),
    change = (to: unknown) => ({ $: "change", to }),
    rows = (x: Record<string, unknown>) => ({
      rows: { $: "items", key: "id", ...x },
    });
  assert.deepEqual(
    nextOf(
      now,
      change(rows({ change: { b: { n: 3, note: raised(0, "why") } } })),
      [{ why: "理由" }],
    ),
    { ...now, rows: [now.rows[0], { id: "b", n: 3, note: "理由" }] },
  );
  assert.deepEqual(
    nextOf(
      now,
      change(rows({ remove: ["a"], add: [{ id: raised(0), n: 9 }] })),
      ["c"],
    ),
    { ...now, rows: [now.rows[1], { id: "c", n: 9 }] },
  );
  assert.deepEqual(
    nextOf(now, change(rows({ first: true, add: [{ id: "c", n: 9 }] })), []),
    { ...now, rows: [{ id: "c", n: 9 }, ...now.rows] },
  );
  const cleared = nextOf(
    now,
    change(rows({ change: { a: { note: { $: "none" } } } })),
    [],
  ) as typeof now;
  assert.equal(cleared.rows[0]?.note, undefined);
  assert.deepEqual(now, before);
  // 変える前の値を、別の所へ写すことと、進めることができる。
  assert.deepEqual(
    nextOf(
      { n: 4, rows: now.rows },
      change({
        n: { $: "now", path: "n", plus: 1 },
        rows: {
          $: "items",
          key: "id",
          change: { b: { n: { $: "now", path: "n" } } },
        },
      }),
      [],
    ),
    { n: 5, rows: [now.rows[0], { id: "b", n: 4 }] },
  );
  // 並びの中の要素は、番号で指して引く。ない要素は、値なしになる。
  const picked = (id: string) =>
    nextOf(now, change({ name: { $: "now", path: `rows.id=${id}.note` } }), []);
  assert.deepEqual(picked("a"), { ...now, name: "前の操作で書いた文" });
  assert.deepEqual(picked("z"), { ...now, name: undefined });
  // 別の公開Propertyの値を写す。
  assert.deepEqual(
    nextOf(
      now,
      change({ name: { $: "now", of: "box", path: "label" } }),
      [],
      undefined,
      (of) => (of === "box" ? { label: "箱" } : undefined),
    ),
    { ...now, name: "箱" },
  );
  // 変更と書かない値は、丸ごと置き換える。
  assert.deepEqual(nextOf(now, { name: raised(0) }, ["箱"]), { name: "箱" });
  // 書き間違いは、黙って通さない。
  const wrong: string[] = [];
  nextOf(now, change(rows({ change: { z: {} }, ad: [] })), [], (x) =>
    wrong.push(x),
  );
  nextOf({ rows: 1 }, change(rows({ add: [] })), [], (x) => wrong.push(x));
  nextOf(now, change({ name: { $: "now", path: "name", plus: 1 } }), [], (x) =>
    wrong.push(x),
  );
  assert.deepEqual(wrong, [
    "rows：並びの変更に書けない項目 ad",
    "rows：今の並びにない id z",
    "rows：今の値が並びではない",
    "name：進める値が数ではない",
  ]);
  // 引数が決まる前の照合では、印を型の違いとしない。
  assert.equal(
    misfit([raised(0)], { type: "text[]" }, () => undefined),
    undefined,
  );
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
