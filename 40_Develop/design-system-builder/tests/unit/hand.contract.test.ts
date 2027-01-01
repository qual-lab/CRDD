/**
 * @packageDocumentation
 * @responsibility 広い面をつかんで動かす操作の計算が、つかんだ点を指の下に保ち、範囲の外へ出さず、ホイールの入力を移動と拡縮に一通りに読み分けることを確かめる。
 * @trace ERB-UT-054
 * @level UT
 * @scope renderers/web の hand と panzoom
 * @boundary 同じプロセスの中だけ。ファイル・ブラウザーは使わない
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { slack, wheelOf } from "../../src/renderers/web/hand.ts";
import {
  anchored,
  carried,
  inset,
  type Point,
  pinch,
} from "../../src/renderers/web/panzoom.ts";

const content = { width: 1000, height: 800 },
  room = { width: 400, height: 300 };
type At = { x: number; y: number; scale: number };
/** 表示領域の点の下にある、内容の原寸での位置。 */
const under = (v: At, p: Point, of = content, center = false) =>
  [
    (v.x + p[0] - inset(of.width * v.scale, room.width, center)) / v.scale,
    (v.y + p[1] - inset(of.height * v.scale, room.height, center)) / v.scale,
  ].map((n) => Math.round(n * 1e6) / 1e6);

describe("つかんだ点", () => {
  test("拡縮しても動かしても、つかんだ所は指の下に残る", () => {
    const view = { x: 300, y: 250, scale: 1 },
      at: Point = [120, 80];
    for (const [scale, to] of [
      [2, at],
      [1, [90, 130]],
      [1.5, [200, 60]],
    ] as [number, Point][])
      assert.deepEqual(
        under(carried(view, scale, at, to, content, room, false), to),
        under(view, at),
      );
  });
  test("内容が表示領域より小さいときは中央に置き、範囲の外へは出さない", () => {
    const small = { width: 100, height: 100 };
    const c = carried(
      { x: 0, y: 0, scale: 1 },
      2,
      [200, 150],
      [200, 150],
      small,
      room,
      true,
    );
    assert.deepEqual([c.x, c.y], [0, 0]);
    assert.deepEqual(under(c, [200, 150], small, true), [50, 50]);
    const start = { x: 0, y: 0, scale: 1 },
      to = (x: number, y: number) =>
        carried(start, 1, [0, 0], [x, y], content, room, false);
    assert.deepEqual([to(50, 50).x, to(50, 50).y], [0, 0]);
    assert.deepEqual([to(-5000, -5000).x, to(-5000, -5000).y], [600, 500]);
  });
  test("同じ点で何度拡縮しても、元の倍率へ戻せば元の位置へ戻る", () => {
    let origin = -37.5;
    for (let i = 0; i < 400; i++)
      origin = anchored(origin, 210, 210, i % 2 ? 1 / 1.07 : 1.07);
    assert.ok(Math.abs(origin + 37.5) < 1e-6);
  });
  test("二本指は、間の距離と中心で読む", () => {
    assert.deepEqual(pinch([0, 0], [30, 40]), {
      distance: 50,
      center: [15, 20],
    });
  });
});
describe("入力の読み方", () => {
  const wheel = (o: object) =>
    wheelOf(
      {
        deltaX: 0,
        deltaY: 0,
        deltaMode: 0,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
        ...o,
      },
      500,
    );
  test("ホイールは移動、Shift は横、縦横のある入力はそのままの向きに読む", () => {
    assert.deepEqual(wheel({ deltaY: 40 }), { by: [-0, -40] });
    assert.deepEqual(wheel({ deltaY: 40, shiftKey: true }), { by: [-40, 0] });
    assert.deepEqual(wheel({ deltaX: 7, deltaY: -3 }), { by: [-7, 3] });
    assert.deepEqual(wheel({ deltaX: 7, deltaY: 3, shiftKey: true }), {
      by: [-7, -3],
    });
  });
  test("行・ページの単位は、画面の距離へ直す", () => {
    assert.deepEqual(wheel({ deltaY: 3, deltaMode: 1 }), { by: [-0, -48] });
    assert.deepEqual(wheel({ deltaY: 1, deltaMode: 2 }), { by: [-0, -500] });
  });
  test("Ctrl・Cmd を伴うホイールは拡縮で、往復すると元の倍率へ戻る", () => {
    for (const key of ["ctrlKey", "metaKey"]) {
      const ratio = (deltaY: number) => {
        const r = wheel({ deltaY, [key]: true });
        assert.ok("ratio" in r);
        return r.ratio;
      };
      assert.ok(ratio(-5) > 1 && ratio(5) < 1);
      assert.ok(Math.abs(ratio(120) * ratio(-120) - 1) < 1e-12);
      // 一度に届く量が大きくても、飛びすぎない。
      assert.equal(ratio(-9999), ratio(-60));
    }
  });
  test("指は、マウスより大きくずれるまで、押したとみなす", () => {
    assert.deepEqual([slack("mouse"), slack("pen"), slack("touch")], [4, 4, 8]);
  });
});
