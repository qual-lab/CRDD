/**
 * @packageDocumentation
 * @responsibility 画面が渡す値を、型の宣言だけから形ごとに分け、見分けられない型は分けないことと、条件の組を意味を変えずに減らすことを確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope 遷移の抽出の、渡す値の形の分け方と、条件の組のまとめ方
 * @boundary N/A: 純粋な計算
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { reduced } from "../../src/flow/scenes.ts";
import { formsOf } from "../../src/flow/tree.ts";
import { textOf, Unknown, type V } from "../../src/flow/value.ts";
/** 分けた形ごとの、見分ける名前の値と、決まっていない項目の名前。 */
const forms = (
  type: string,
  types: Parameters<typeof formsOf>[1],
  parted = true,
) => {
  const made = formsOf(type, types, "S.go[0]", "go の値", parted);
  return (
    made && {
      by: made.by,
      each: made.values.map((v) => {
        if (v === undefined) return undefined;
        const x = v as Record<string, V>;
        return [
          textOf(x[made.by]),
          Object.keys(x).filter((k) => x[k] instanceof Unknown),
        ];
      }),
    }
  );
};
test("形を並べた型は、形ごとに違う名前の項目で分け、ほかの項目は決めない", () => {
  const types = {
    Command: [
      { do: ["save"], text: "text" },
      { do: ["drop"], id: "text", reason: "text" },
    ],
  };
  const each = [
    [textOf("save"), ["text"]],
    [textOf("drop"), ["id", "reason"]],
  ];
  assert.deepEqual(forms("Command", types), { by: "do", each });
  assert.deepEqual(forms("Command?", types), {
    by: "do",
    each: [...each, undefined],
  });
});
test("一つの形で書いた型は、頼まれたときだけ、名前を付けた選択肢を持つ最初の項目で分ける", () => {
  const types = {
    Page: ["work", "file"],
    Side: ["left", "right"],
    Reference: { item: "text", to: "Page", side: "Side" },
  };
  assert.equal(forms("Reference", types, false), undefined);
  const made = forms("Reference", types);
  assert.equal(made?.by, "to");
  assert.deepEqual(
    new Set(made?.each.map((x) => x?.[0])),
    new Set([textOf("work"), textOf("file")]),
  );
});
test("見分ける項目のない型・並び・知らない型は、分けない", () => {
  const types = { Plain: { id: "text", open: "boolean", count: "number" } };
  for (const type of ["Plain", "Plain[]", "text", "Missing"])
    assert.equal(forms(type, types), undefined, type);
});
test("条件の組は、意味を変えずに減らし、要らない条件と重なる組を残さない", () => {
  const count = 5,
    /** 種から決まる、繰り返せる数の並び。 */
    numbers = (seed: number) => () => (seed = (seed * 48271) % 2147483647);
  for (let seed = 1; seed <= 200; seed++) {
    const next = numbers(seed),
      terms = Array.from(
        { length: 1 + (next() % 12) },
        () =>
          new Map(
            Array.from({ length: count }, (_, k) => k)
              .filter(() => next() % 3)
              .map((k) => [k, next() % 2 === 0] as const),
          ),
      ),
      holds = (list: readonly ReadonlyMap<number, boolean>[], world: number) =>
        list.some((t) =>
          [...t].every(([k, is]) => ((world >> k) & 1) === Number(is)),
        ),
      got = reduced(terms),
      worlds = Array.from({ length: 2 ** count }, (_, i) => i);
    assert.deepEqual(
      worlds.map((w) => holds(got, w)),
      worlds.map((w) => holds(terms, w)),
      `種 ${seed}`,
    );
    const texts = got.map((t) => JSON.stringify([...t].sort()));
    assert.equal(new Set(texts).size, texts.length, `種 ${seed}`);
  }
  // 片方だけが違う二組は、その条件に関わらない。32 を超える番号でも同じ。
  const wide = (last: boolean) =>
    new Map(Array.from({ length: 40 }, (_, k) => [k, k < 39 || last] as const));
  assert.deepEqual(
    reduced([wide(true), wide(false), wide(true)]).map((t) => t.size),
    [39],
  );
});
