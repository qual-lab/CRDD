/**
 * Docker回復参照の保存境界を確認する。
 * @packageDocumentation
 * @responsibility 公開回復参照は元の操作UUIDだけを含むことを確認する。
 * @trace ERB-IT-014
 * @level IT
 * @boundary 文字列とメモリ内の結果だけ。実Host・Dockerには接続しない。
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDockerTaskRecoveryId } from "@qual-lab/crdd-execution-model";

/**
 * Docker Task回復参照の技術文法と保存受理を照合する。
 * @responsibility Probe tokenとの混同や成分の正規化を追加しない。
 * @trace ERB-IT-014
 * @precondition メモリ内の有限な文字列だけを使用する。
 * @stimulus UUIDの長短・大文字・欠測・追加・非文字列と旧形式。
 * @observation null又は元参照と操作UUID。
 * @oracle 余剰成分のない正準UUIDの参照だけを受理する。
 * @cleanup N/A: 外部Effectなし。
 * @boundary 解析成功は回復Authorityや資源存在を証明しない。
 */
test("Docker Task回復参照は元の操作UUIDだけを保持する", () => {
  const operationNonce = "00000000-0000-4000-8000-aaaaaaaaaaaa";
  const token = `docker-task.${operationNonce}`;
  const cases: unknown[] = [
    null,
    undefined,
    {},
    0,
    ` ${token}`,
    `${token}\n`,
    `${token}.extra`,
    token.replace("docker-task.", "docker."),
    `docker-task.${operationNonce.toUpperCase()}`,
    `docker-task.${operationNonce.slice(1)}`,
    `docker-task.${operationNonce}a`,
    `docker-task.${operationNonce.replace("-4000-", "-7000-")}`,
    `docker-task.${"a".repeat(64)}.${"b".repeat(64)}.${"c".repeat(64)}`,
  ];
  for (const value of cases)
    assert.equal(parseDockerTaskRecoveryId(value), null);
  assert.deepEqual(parseDockerTaskRecoveryId(token), {
    token,
    operationNonce,
  });
});
