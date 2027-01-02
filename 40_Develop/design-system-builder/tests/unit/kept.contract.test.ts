/**
 * @packageDocumentation
 * @responsibility 並びの項目を描き直さずに済ませる比較が、同じ内容だけを同じとし、分からないものと、することの違う処理を同じとしないことを確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope 並びの項目の使い回し
 * @boundary 純粋計算
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement as h } from "react";
import { kept, same, tied } from "../../src/renderers/web/kept.ts";

const Mark = (_: { title?: unknown; onPress?: () => void }) => null,
  Other = () => null,
  act =
    (...by: unknown[]) =>
    () =>
      by;
test("作り直した値は、中身が同じなら同じとし、一つでも違えば違うとする", () => {
  const row = (added: number) => ({
    path: "a",
    lines: { added, removed: 0 },
    tags: ["x", undefined],
  });
  assert.ok(same(row(1), row(1)));
  assert.ok(!same(row(1), row(2)));
  assert.ok(same(Number.NaN, Number.NaN));
  for (const [a, b] of [
    [{ a: undefined }, { b: undefined }],
    [{}, { a: undefined }],
    [[1], [1, 2]],
    [[], {}],
    [0, false],
    [null, undefined],
    // 中身の見えない値は、比べずに違うとする。
    [new Date(0), new Date(0)],
    [new Map(), new Map()],
  ])
    assert.ok(!same(a, b) && !same(b, a));
});
test("差し込んだ中身は、種類・鍵・入力で比べる", () => {
  const made = (title: string) =>
    h(Mark, { key: 1, title: h("b", null, title) });
  assert.ok(same(made("a"), made("a")));
  assert.ok(!same(made("a"), made("b")));
  assert.ok(!same(h(Mark, { key: 1 }), h(Mark, { key: 2 })));
  assert.ok(!same(h(Mark), h(Other)));
});
test("処理は、添えた値が同じときだけ同じとし、値を添えない処理は違うとする", () => {
  const press = (...by: unknown[]) => tied(act(...by), by);
  assert.ok(same(press("choose", "a"), press("choose", "a")));
  assert.ok(!same(press("choose", "a"), press("choose", "b")));
  assert.ok(!same(press("choose", "a"), act("choose", "a")));
  assert.ok(!same(act(), act()));
  // 置いた側から受けた処理を、さらに添えて渡しても、元の値まで比べる。
  assert.ok(same(press(press("a")), press(press("a"))));
  assert.ok(!same(press(press("a")), press(press("b"))));
  assert.equal(tied(undefined, ["a"]), undefined);
  // 受け取った処理をそのまま渡しても、自分自身を比べ続けず、渡した側の値で比べる。
  const passed = (...by: unknown[]) => {
    const run = press(...by);
    return tied(run, [run]);
  };
  assert.ok(same(passed("a"), passed("a")));
  assert.ok(!same(passed("a"), passed("b")));
  const bare = () => {
    const run = act("a");
    return tied(run, [run]);
  };
  assert.ok(!same(bare(), bare()));
});
test("自分自身を含む値でも比較を終え、違うとする", () => {
  const round = () => {
    const x: Record<string, unknown> = { a: 1 };
    x.self = [x];
    return x;
  };
  assert.ok(!same(round(), round()));
});
test("読むときに初めて求める値は、比べるために求めず、違うとする", () => {
  let asked = 0;
  const late = () => ({
    a: 1,
    get rows() {
      asked++;
      return [];
    },
  });
  assert.ok(!same(late(), late()));
  assert.equal(asked, 0);
});
test("一つの部品から作る、描き直さない部品は一つだけ", () => {
  assert.equal(kept(Mark), kept(Mark));
  assert.notEqual(kept(Mark), kept(Other));
});
