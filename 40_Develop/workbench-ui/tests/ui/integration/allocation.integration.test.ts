/**
 * @packageDocumentation
 * @responsibility 領域の配分が、指定した比・最小・固定・中身の長さから決まり、幅や開閉による補正が覚えた希望を書き換えないことを確かめる。
 * @trace ERB-IT-053
 * @level IT
 * @scope CMP-000092 の定義が持つ配分の計算
 * @boundary 正式な定義の写しを一時領域に置き、定義の中だけで使う純粋な計算を読む
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type Free,
  internals,
} from "../../../../design-system-builder/tests/support/official.ts";

const {
  allocated: plan,
  moved,
  occupied,
  unmeasured,
}: Free = await internals("SplitView", [
  "allocated",
  "moved",
  "occupied",
  "unmeasured",
]);
const three = [
    { name: "履歴", weight: 34, min: 18 },
    { name: "ファイル", weight: 28, keep: true },
    { name: "差分", weight: 38, min: 22 },
  ],
  room = (available: number, more: object = {}) => ({
    ...unmeasured,
    available,
    least: 240,
    ...more,
  });
const sizes = (
  regions: Free,
  measured: Free,
  desired: Free = [],
  shown = occupied(regions),
): number[] =>
  plan(regions, shown, desired, measured, true).tracks.map(
    (t: Free) => Math.round(t.size * 100) / 100,
  );
test("最小の長さで補正した配分は、広い幅へ戻すと希望の配分に戻る", () => {
  assert.deepEqual(sizes(three, room(1200)), [34, 28, 38]);
  // 中央の最小 240px は、600px の 40%。
  assert.deepEqual(sizes(three, room(600)), [34, 40, 26]);
  assert.deepEqual(sizes(three, room(1200)), [34, 28, 38]);
});
test("最小を満たせない幅では、並びに要る長さを示し、満たせる幅では送らない", () => {
  const floor = (px: number) =>
    plan(three, [0, 1, 2], [], room(px), true).floor;
  // 残りの最小 18%＋22% を除いた 60% で 240px を満たす長さ。
  assert.equal(floor(1200), 400);
  assert.deepEqual(sizes(three, room(400)), [18, 60, 22]);
});
test("途中の境界は間の領域の広さを保ち、最後の領域が残りを受け取る", () => {
  const next = moved(three, [0, 1, 2], [], room(1200), 0, 40);
  assert.deepEqual(sizes(three, room(1200), next), [40, 28, 32]);
  const again = moved(three, [0, 1, 2], next, room(1200), 1, 32);
  assert.deepEqual(sizes(three, room(1200), again), [40, 32, 28]);
  // 狭い幅で見えていた補正の値は、覚えない。
  const narrow = moved(three, [0, 1, 2], [], room(600), 0, 30);
  assert(Math.abs(narrow.find((x: Free) => x.region === 1).size - 28) < 1e-9);
});
test("見せる領域が一つ以下なら境界を置かず、隠した領域は場所を残して境界を止める", () => {
  const boundaries = (regions: Free, adjustable = true) =>
    plan(regions, occupied(regions), [], room(1200), adjustable).boundaries;
  const as = (visibility: string, at: number[]) =>
    three.map((r, i) => (at.includes(i) ? { ...r, visibility } : r));
  assert.equal(boundaries(three).length, 2);
  assert.equal(boundaries(as("Collapsed", [0])).length, 1);
  assert.deepEqual(boundaries(as("Collapsed", [0, 1])), []);
  assert.deepEqual(boundaries(as("Collapsed", [0, 1, 2])), []);
  assert.deepEqual(
    boundaries(as("Hidden", [0])).map((b: Free) => b.fixed),
    [true, false],
  );
  assert.deepEqual(
    boundaries(three, false).map((b: Free) => b.fixed),
    [true, true],
  );
});
test("固定の長さは幅が変わっても px を保ち、閉じた領域は中身の長さになって希望を残す", () => {
  const regions = [
    { name: "側面", mode: "Fixed", length: 240 },
    { name: "本文", weight: 1 },
  ];
  assert.deepEqual(sizes(regions, room(1200)), [240, 80]);
  assert.deepEqual(sizes(regions, room(800)), [240, 70]);
  const next = moved(regions, [0, 1], [], room(1200), 0, 25);
  assert.equal(next.find((x: Free) => x.region === 0).size, 300);
  const kept = [
      { region: 0, size: 60 },
      { region: 1, size: 40 },
    ],
    folded = [
      { name: "上", folded: true },
      { name: "下", weight: 1 },
    ];
  const { tracks, boundaries } = plan(
    folded,
    [0, 1],
    kept,
    room(500, { lengths: [40, 0] }),
    true,
  );
  assert.deepEqual(
    tracks.map((t: Free) => [t.mode, t.size]),
    [
      ["Hug", 0],
      ["Fill", 92],
    ],
  );
  assert.deepEqual(boundaries, []);
  assert.deepEqual(
    sizes(
      folded.map((r) => ({ ...r, folded: false })),
      room(500),
      kept,
    ),
    [60, 40],
  );
});
