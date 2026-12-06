/**
 * 回復の証拠と一回限りの予約を元の値だけに結び付ける。
 * @trace PRL-UT-007
 * @level UT
 * @boundary 内部の値の保持だけ。実行・認可・保存は発行しない。
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  createWorkEvidence,
  createWorkReservation,
} from "../../../src/work/seal.ts";

test("同じ結果の証拠だけを各用途で照会し、毎回の公開判断を通す", () => {
  const evidence = createWorkEvidence<{ generation: string }>();
  const otherUse = createWorkEvidence<{ generation: string }>();
  const result = Object.freeze({ status: "unconfirmed" });
  evidence.seal(result, { generation: "first" });
  const rejectOther = () => assert.fail("該当しない証拠を公開判定した");
  assert.equal(evidence.reveal({ ...result }, rejectOther), undefined);
  assert.equal(otherUse.reveal(result, rejectOther), undefined);
  let authorized = false;
  const disclose = () =>
    evidence.reveal(result, (entry) => (authorized ? entry.generation : null));
  assert.equal(disclose(), null);
  authorized = true;
  assert.equal(disclose(), "first");
  assert.equal(disclose(), "first");
  authorized = false;
  assert.equal(disclose(), null);
  assert.deepEqual(result, { status: "unconfirmed" });
});

test("予約は複製・他用途・別操作で消費せず、元の対象でだけ一度使える", () => {
  const reservations = createWorkReservation<{ operation: string }>();
  const otherUse = createWorkReservation<{ operation: string }>();
  const reserved = { operation: "original" };
  const token = reservations.reserve(reserved);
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
});
