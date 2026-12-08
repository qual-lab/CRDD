/**
 * 一回限りの予約を元の値だけに結び付ける。
 * @responsibility 保存権限のコピー・再利用や、用途が異なる権限を拒否することを確認する。
 * @trace PRL-UT-007
 * @level UT
 * @boundary 内部の値の保持だけ。実行・認可・保存は発行しない。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createWorkReservation } from "../../../src/store/capability.ts";

test("予約は複製・他用途・別操作で消費せず、元の対象でだけ一度使える", () => {
  const reservations = createWorkReservation<{ operation: string }>();
  const otherUse = createWorkReservation<{ operation: string }>();
  const reserved = { operation: "original" };
  const token = reservations.issue(reserved);
  const exact = (value: typeof reserved) => value.operation === "original";
  assert.deepEqual(token, {});
  assert.equal(reservations.take({ ...token }, exact), undefined);
  assert.equal(otherUse.take(token, exact), undefined);
  assert.equal(
    reservations.take(token, () => false),
    undefined,
  );
  assert.equal(reservations.take(token, exact), reserved);
  assert.equal(reservations.take(token, exact), undefined);
  const reentrant = reservations.issue(reserved);
  assert.equal(
    reservations.take(reentrant, () => {
      assert.equal(reservations.take(reentrant, exact), reserved);
      return true;
    }),
    undefined,
  );
});
