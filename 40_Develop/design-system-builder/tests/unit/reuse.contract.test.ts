/**
 * @packageDocumentation
 * @responsibility 状態をまたいで使い回す結果を、読んだ値がすべて同じときだけ返し、比べられない値・書き換わる値からは返さないことを確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope 遷移の抽出の、求めた値の使い回し
 * @boundary N/A: 純粋な計算
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { Paths, Reuse, type Read } from "../../src/flow/reuse.ts";
import {
  alike,
  Choice,
  Fn,
  lent,
  Unknown,
  type V,
} from "../../src/flow/value.ts";
const from =
  (values: Record<string, V>, seen: string[] = []) =>
  (name: string) => {
    seen.push(name);
    return values[name];
  };
test("読んだ順に値を比べ、すべて同じときだけ前の結果を返し、要らない名前は読まない", () => {
  const known = new Paths<string>((a, b) => a === b);
  known.keep(
    [
      ["open", true],
      ["page", 1],
    ],
    "開いた1",
  );
  known.keep([["open", false]], "閉じた");
  const seen: string[] = [];
  assert.deepEqual(known.find(from({ open: false, page: 9 }, seen)), {
    result: "閉じた",
  });
  assert.deepEqual(seen, ["open"], "結果を左右しない名前は読まない");
  assert.equal(known.find(from({ open: true, page: 1 }))?.result, "開いた1");
  assert.equal(known.find(from({ open: true, page: 2 })), undefined);
  known.keep(
    [
      ["open", true],
      ["page", 2],
    ],
    "開いた2",
  );
  assert.equal(known.find(from({ open: true, page: 2 }))?.result, "開いた2");
});
test("何も読まない結果と、値が undefined の結果も覚える", () => {
  const known = new Paths<V>((a, b) => a === b);
  assert.equal(known.find(from({})), undefined);
  known.keep([], undefined);
  assert.deepEqual(known.find(from({})), { result: undefined });
});
test("読む順が食い違う結果は、足さない", () => {
  const known = new Paths<string>((a, b) => a === b);
  known.keep([["a", 1]], "a から");
  known.keep([["b", 1]], "b から");
  assert.equal(known.find(from({ a: 1, b: 1 }))?.result, "a から");
  assert.equal(known.find(from({ a: 2, b: 1 })), undefined);
});
test("決まらない値は、名前・説明・元・条件のすべてで比べる", () => {
  const make = (more = {}) =>
    new Unknown("x", { label: "値", from: ["S.x"], ...more });
  assert.ok(alike(make(), make()));
  for (const more of [
    { label: "別" },
    { from: ["S.y"] },
    { parts: [make()] },
    { denied: make() },
    { same: { of: "x", to: 1 } },
    { has: { of: "x", how: "value" } },
    { join: { all: true, of: [make()] } },
    { noted: true },
    { count: "x" },
    { item: 1 },
    { rows: [{ value: 1, when: [] }] },
  ])
    assert.ok(!alike(make(), make(more)), JSON.stringify(more));
  // 項目を増やしたら、比べる所にも足す。
  assert.deepEqual(Object.keys(make()).sort(), [
    "count",
    "denied",
    "from",
    "has",
    "item",
    "join",
    "key",
    "label",
    "noted",
    "parts",
    "rows",
    "same",
  ]);
  assert.ok(!alike(new Choice(make(), 1, 2), new Choice(make(), 1, 3)));
  assert.ok(!alike({ a: 1, b: 2 }, { b: 2, a: 1 }), "並びの順も値のうち");
  assert.ok(!alike([1], { 0: 1 }));
  assert.ok(!alike(new Set([1]), new Set([1])), "中を比べない物は同じとしない");
});
test("処理や、照合の位置を覚える表現を含む値は、読んだ側でも結果の側でも覚えない", () => {
  const run = new Fn("run", () => 1);
  for (const [reads, result] of [
    [[["f", run]], 1],
    [[["f", { deep: [run] }]], 1],
    [[], run],
    [[], /x/g],
    [[], new Date(0)],
  ] as [Read[], V][]) {
    const all = new Reuse();
    all.keep("k", reads, result);
    assert.equal(
      all.find("k", from(Object.fromEntries(reads))),
      undefined,
      String(result),
    );
  }
});
test("覚えた値の入れ物は、奥まで、書き換えを見つけられるようにする", () => {
  lent.out = new WeakSet();
  const inner = { n: 1 },
    read = [inner],
    made = { rows: new Set([{ m: 1 }]) },
    all = new Reuse();
  all.keep("k", [["list", read]], made);
  for (const x of [read, inner, made, made.rows, ...made.rows])
    assert.ok(lent.out.has(x));
  assert.equal(all.find("k", from({ list: [{ n: 1 }] }))?.result, made);
  assert.equal(all.find("別", from({ list: read })), undefined);
});
