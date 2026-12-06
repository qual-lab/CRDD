/**
 * Docker回復IDの文法を、技術境界と保存境界で照合する。
 * @packageDocumentation
 * @responsibility 同じ回復参照と三成分を両境界が保持することを検証する。
 * @trace ERB-IT-014
 * @level IT
 * @boundary 文字列とメモリ内の結果だけ。実Host・Dockerには接続しない。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDockerTaskRecoveryId as parseStoredDockerTaskRecoveryId } from "@qual-lab/crdd-execution-model";
import { parseDockerTaskRecoveryId } from "../../../docker-isolation/tests/support/cleanup.ts";

/**
 * Docker Task回復参照の技術文法と保存受理を照合する。
 * @responsibility Probe tokenとの混同や成分の正規化を追加しない。
 * @trace ERB-IT-014
 * @precondition メモリ内の有限な文字列だけを使用する。
 * @stimulus 各成分の長短・大文字・欠測・追加・非文字列。
 * @observation null又は元tokenとexact三成分。
 * @oracle 技術parserと保存parserが同じ入力で一致する。
 * @cleanup N/A: 外部Effectなし。
 * @boundary 解析成功は回復Authorityや資源存在を証明しない。
 */
test("Docker Task回復IDは技術境界と保存境界で同じ三成分を保持する", () => {
  const parts = ["a".repeat(64), "b".repeat(64), "c".repeat(64)];
  const token = `docker-task.${parts.join(".")}`;
  const cases: unknown[] = [
    token,
    null,
    undefined,
    {},
    0,
    ` ${token}`,
    `${token}\n`,
    `${token}.extra`,
    token.replace("docker-task.", "docker."),
    token.toUpperCase(),
  ];
  for (let index = 0; index < 3; index++)
    for (const value of [
      "",
      "A".repeat(64),
      "a".repeat(63),
      "a".repeat(65),
      "z".repeat(64),
    ]) {
      const changed = [...parts];
      changed[index] = value;
      cases.push(`docker-task.${changed.join(".")}`);
    }
  for (const value of cases)
    assert.deepEqual(
      parseDockerTaskRecoveryId(value),
      parseStoredDockerTaskRecoveryId(value),
    );
  assert.deepEqual(parseDockerTaskRecoveryId(token), {
    token,
    stableLogicalHomeBindingHash: parts[0],
    operationNonce: parts[1],
    baseHash: parts[2],
  });
});
