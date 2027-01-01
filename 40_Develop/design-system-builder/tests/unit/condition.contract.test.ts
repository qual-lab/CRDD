/**
 * @packageDocumentation
 * @responsibility 遷移の抽出が条件を求め・減らし・両立を見分けるとき、式の意味を変えないことを、無作為に作った式と、すべての値の組み合わせで確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope 遷移の抽出の、条件の計算
 * @boundary N/A: 純粋な計算
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { sayer } from "../../src/build/flow.ts";
import {
  and,
  choose,
  cutOff,
  lit,
  make,
  not,
  numberOf,
  or,
  possible,
  put,
  readsOf,
  reduce,
  same,
  type Term,
  tidy,
  truthOf,
} from "../../src/flow/term.ts";

/** 種を決めた乱数。失敗した式を、同じ順でもう一度作れる。 */
function dice(seed: number): (n: number) => number {
  let x = seed;
  return (n) => {
    x = (Math.imul(x, 1_103_515_245) + 12_345) >>> 0;
    return Math.floor((x / 2 ** 32) * n);
  };
}
/** 状態の名前と、取り得る値。 */
const states: Readonly<Record<string, readonly unknown[]>> = {
    a: [true, false],
    b: [undefined, "x", "y", ""],
    c: ["x", "y", "z"],
  },
  names = Object.keys(states);
function value(roll: (n: number) => number, deep: number): Term {
  const pick = roll(deep > 0 ? 4 : 2);
  if (pick === 0) return make("state", names[roll(names.length)] ?? "a");
  if (pick === 1) return lit(["x", "y", undefined, true][roll(4)]);
  return choose(
    test_(roll, deep - 1),
    value(roll, deep - 1),
    value(roll, deep - 1),
  );
}
function test_(roll: (n: number) => number, deep: number): Term {
  const next = () => test_(roll, deep - 1);
  switch (roll(deep > 0 ? 6 : 2)) {
    case 0:
      return same(value(roll, deep - 1), value(roll, deep - 1));
    case 1:
      return make("state", names[roll(names.length)] ?? "a");
    case 2:
      return not(next());
    case 3:
      return and([next(), next()]);
    case 4:
      return or([next(), next()]);
    default:
      return choose(next(), next(), next());
  }
}
/** すべての値の組み合わせ。 */
const worlds = names.reduce<ReadonlyMap<string, Term>[]>(
    (all, k) =>
      all.flatMap((w) =>
        (states[k] ?? []).map((v) => new Map([...w, [`state ${k}`, lit(v)]])),
      ),
    [new Map()],
  ),
  holds = (t: Term, w: ReadonlyMap<string, Term>): boolean => {
    const is = truthOf(put(t, w));
    assert.notEqual(is, undefined, "値がすべて決まれば、条件も決まる");
    return is === true;
  };
test("条件の並びを読みやすく減らしても、成り立つ場合は変わらない", () => {
  const roll = dice(7);
  for (let n = 0; n < 3_000; n += 1) {
    const list = Array.from({ length: 1 + roll(3) }, () => test_(roll, 3)),
      all = and(list);
    // 両立しない並びは、先に外す。
    if (!worlds.some((w) => holds(all, w))) continue;
    const made = and(tidy(list));
    for (const w of worlds) assert.equal(holds(made, w), holds(all, w), `${n}`);
  }
});
test("両立する条件を、両立しないとしない", () => {
  const roll = dice(11);
  let apart = 0;
  for (let n = 0; n < 3_000; n += 1) {
    const list = Array.from({ length: 1 + roll(3) }, () => test_(roll, 3)),
      is = possible(list);
    if (!is) apart += 1;
    if (worlds.some((w) => holds(and(list), w))) assert.ok(is, `${n}`);
  }
  assert.ok(apart > 100, `両立しないと分かった並び ${apart}`);
});
test("式を計算し直しても値は変わらず、値を入れた名前は式に残らない", () => {
  const roll = dice(13);
  for (let n = 0; n < 2_000; n += 1) {
    const t = value(roll, 3);
    for (const w of worlds) {
      const x = reduce(put(t, w));
      assert.equal(x.op, "lit", `${n}`);
      assert.equal(readsOf(x).size, 0);
      assert.equal(reduce(put(reduce(t), w)).value, x.value, `${n}`);
    }
  }
});
test("長い条件は部分に名前を付けて一度だけ書き、違う条件を同じ文にしない", () => {
  const say = sayer(
      { locales: {}, defaultLocale: "ja-JP", entries: {} } as never,
      {
        brand: "b",
        locale: "ja-JP",
      },
    ),
    long = (last: string) =>
      or(
        ["甲", "乙", "丙", "丁", "戊", last].map((x) =>
          same(make("state", "とても長い名前の状態"), lit(x)),
        ),
      ),
    [first, again, other] = [long("己"), long("己"), long("庚")].map((x) =>
      say.text(and([make("state", "a"), x])),
    ),
    read = (s = ""): string =>
      s.replace(/〔式(\d+)〕/g, (_, n: string) =>
        read(say.parts[Number(n) - 1]),
      );
  assert.match(first ?? "", /〔式1〕/);
  assert.equal(again, first);
  assert.notEqual(other, first);
  // 同じ部分は、一度だけ書く。
  assert.equal(say.parts.length, 1);
  // 部分を戻すと、違う所まで分かる。
  assert.ok(read(first).includes("己") && read(other).includes("庚"));
});
test("条件で消える項目のある並びでも、項目の番号は、実際の並びの番号になる", () => {
  const roll = dice(17);
  for (let n = 0; n < 1_500; n += 1) {
    const rows = Array.from({ length: 1 + roll(5) }, (_, i) => ({
        value: lit(`項目${i}`),
        when: roll(2) ? [test_(roll, 2)] : [],
      })),
      numbers = rows.map((_, i) => numberOf(rows, i));
    for (const w of worlds) {
      let at = 0;
      for (const [i, r] of rows.entries()) {
        if (!holds(and(r.when), w)) continue;
        const is = reduce(put(numbers[i] as Term, w));
        // 決めないことはあっても、違う番号にはしない。
        if (is.op === "lit") assert.equal(is.value, at, `${n}`);
        else assert.ok(rows.length > 3, `${n}`);
        at += 1;
      }
    }
  }
});
test("長い条件のつなぎも、短いものと同じに成り立ち、途中でやめない", () => {
  cutOff();
  const many = Array.from({ length: 5_000 }, (_, i) =>
    same(make("state", "c"), lit(`v${i}`)),
  );
  for (const [k, any] of [
    ["v4999", true],
    ["v0", true],
    ["w", false],
  ] as const) {
    const w = new Map([["state c", lit(k)]]);
    assert.equal(holds(or(many), w), any);
    assert.equal(holds(and(many.map(not)), w), !any);
  }
  assert.deepEqual(cutOff(), []);
});
