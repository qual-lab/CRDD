/**
 * @packageDocumentation
 * @responsibility 共通のキャンバスの自動配置と表示位置の計算が、何を表す図かによらず、重ならず・線が項目を横切らず・同じ入力から同じ結果になることを、作った図で確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope viewer/canvas の layout と view
 * @boundary 同じプロセスの中だけ。ファイル・ブラウザーは使わない
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { must } from "../../src/contracts/must.ts";
import {
  arrange,
  type Group,
  type Wire,
} from "../../src/viewer/canvas/layout.ts";
import {
  fitTo,
  hold,
  meets,
  type Rect,
  seen,
  zoomAt,
} from "../../src/viewer/canvas/view.ts";

/** 決まった種から、毎回同じ図を作る。大きさの違う項目・循環・戻り・まとまりを指す線を含む。 */
function graph(
  cells: number,
  wires: number,
): { groups: Group[]; links: Wire[] } {
  let seed = 7;
  const next = (n: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    },
    groups: {
      id: string;
      cells: { id: string; width: number; height: number }[];
    }[] = [];
  for (let i = 0; i < cells; i++) {
    if (!i || !next(5)) groups.push({ id: `g${groups.length}`, cells: [] });
    must(groups.at(-1)).cells.push({
      id: `c${i}`,
      width: next(2) ? 344 : 200,
      height: 84 + next(300),
    });
  }
  const end = () =>
    next(6) ? `c${next(cells)}` : must(groups[next(groups.length)]).id;
  return {
    groups,
    links: Array.from({ length: wires }, (_, i) => ({
      id: `w${i}`,
      from: end(),
      to: end(),
    })),
  };
}
const pairs = (list: readonly Rect[]) =>
  list.flatMap((a, i) => list.slice(i + 1).map((b) => [a, b] as const));

describe("自動配置", () => {
  for (const [cells, wires] of [
    [33, 60],
    [100, 220],
    [300, 700],
  ] as const)
    for (const rows of [undefined, 6])
      test(`項目 ${cells}・線 ${wires}${rows ? "・行の上限あり" : ""}：重ならず、線は項目を横切らず、同じ入力から同じ配置になる`, () => {
        const { groups, links } = graph(cells, wires),
          options = rows ? { rows } : {},
          made = arrange(groups, links, options),
          boxes = [...made.cells];
        assert.equal(boxes.length, cells);
        for (const [a, b] of pairs(boxes.map(([, r]) => r)))
          assert.ok(!meets(a, b), "項目の重なり");
        for (const [a, b] of pairs([...made.groups.values()]))
          assert.ok(!meets(a, b), "まとまりの重なり");
        for (const g of groups) {
          const box = must(made.groups.get(g.id));
          for (const c of g.cells) {
            const r = must(made.cells.get(c.id));
            assert.deepEqual([r.width, r.height], [c.width, c.height]);
            assert.ok(
              r.x > box.x &&
                r.y > box.y &&
                r.x + r.width < box.x + box.width &&
                r.y + r.height < box.y + box.height,
              "まとまりの外の項目",
            );
          }
        }
        for (const l of links) {
          const points = made.wires.get(l.id);
          assert.equal(!points, l.from === l.to, l.id);
          points?.slice(1).forEach((b, i) => {
            const a = must(points[i]);
            assert.ok(a.x === b.x || a.y === b.y, "斜めの線");
            const along = {
              x: Math.min(a.x, b.x),
              y: Math.min(a.y, b.y),
              width: Math.abs(a.x - b.x),
              height: Math.abs(a.y - b.y),
            };
            for (const [id, r] of boxes)
              assert.ok(!meets(along, r), `${l.id} が ${id} を横切る`);
          });
        }
        assert.deepEqual(arrange(groups, links, options), made);
        if (rows)
          assert.equal(
            new Set([...made.groups.values()].map((r) => r.y)).size,
            1,
            "一列に並べる",
          );
      });
  test("項目も線もない図と、線のない一覧を置ける", () => {
    assert.equal(arrange([], []).cells.size, 0);
    const made = arrange(
      [{ id: "a", cells: [{ id: "b", width: 10, height: 20 }] }],
      [{ id: "x", from: "b", to: "なし" }],
    );
    assert.equal(made.cells.size, 1);
    assert.equal(made.wires.size, 0);
  });
});
describe("表示位置", () => {
  const room = { width: 800, height: 600 },
    all = { x: 100, y: 50, width: 4000, height: 2000 };
  test("拡縮は、指した所の下にあるものを動かさない", () => {
    const view = { x: -30, y: 12, scale: 0.5 },
      at: [number, number] = [210, 333],
      under = (v: typeof view) => [
        Math.round(((at[0] - v.x) / v.scale) * 1e6),
        Math.round(((at[1] - v.y) / v.scale) * 1e6),
      ];
    for (const to of [0.1, 0.9, 3, 99, 0])
      assert.deepEqual(under(zoomAt(view, to, at)), under(view));
  });
  test("収めると全体が見え、指定より大きくしない", () => {
    const now = seen(fitTo(all, room), room);
    assert.ok(
      now.x <= all.x &&
        now.y <= all.y &&
        now.x + now.width >= all.x + all.width &&
        now.y + now.height >= all.y + all.height,
    );
    assert.equal(
      fitTo({ x: 0, y: 0, width: 10, height: 10 }, room, 1.5).scale,
      1.5,
    );
  });
  test("どれだけ動かしても、内容の一部は見える", () => {
    for (const x of [-1e6, 1e6])
      for (const y of [-1e6, 1e6])
        assert.ok(meets(seen(hold({ x, y, scale: 1 }, all, room), room), all));
  });
});
