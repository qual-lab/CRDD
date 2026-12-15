/**
 * 回復記録の保存名と値の存在を、試験の期待条件として判定する。
 * @packageDocumentation
 * @responsibility 公開の回復参照から試験が期待する保存名を構成し、値の存在を型付きで確かめる。
 * @trace ERB-IT-003
 * @level IT
 * @scope 管理CLIの回復試験の期待値。
 * @boundary N/A: 渡された値を同期判定するだけで、外部資源・Authorityを発行しない。
 */
import assert from "node:assert/strict";

/** 公開Work書込み参照を、試験で期待する所有範囲の保存名と区別する。 @trace ERB-IT-003 */
export function workWriteRecoveryFixtureName(
  recoveryId: string,
  ownerScope: string,
): string {
  const digest = /^work-write\.([a-f0-9]{64})$/u.exec(recoveryId)?.[1];
  assert.ok(digest, recoveryId);
  return `work-write.${ownerScope}.${digest}.json`;
}

/** 値がnull・undefinedでないことを確かめる。 @trace ERB-IT-003 */
export function assertPresent<T>(
  value: T,
  message = "expected a present value",
): asserts value is NonNullable<T> {
  assert.notEqual(value, null, message);
  assert.notEqual(value, undefined, message);
}

/** 公開Host参照と試験で既知の所有者から、保存名の期待値を構成する。 @trace ERB-IT-003 */
export function hostRecoveryFixtureName(
  recoveryId: string,
  owner: string,
): string {
  const operation = /^host-operation\.(OP-[0-9]{6,39})$/u.exec(recoveryId)?.[1];
  assert.ok(operation, recoveryId);
  return `host-operation.${owner}.${operation}.json`;
}
