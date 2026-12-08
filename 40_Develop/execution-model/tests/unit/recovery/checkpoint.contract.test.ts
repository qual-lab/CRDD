/**
 * Checkpoint完成操作の依存選択と停止条件を実Sourceの局所評価で確認する。
 * @packageDocumentation
 * @responsibility Docker五用途の保存順序と拒否時の保存0、専用Host完成操作の値契約を確認する。
 * @trace ERB-UT-023
 * @trace PRL-UT-006
 * @level UT
 * @scope Source読取り・有限依存とHost候補の値検査。実保存・AI・Dockerは使用しない。
 * @boundary 実操作本文と試験内のReader／候補／Writer代役。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { validHostOperationTransition } from "../../../src/recovery/transition.ts";
import type { HostOperationRecord } from "../../../src/recovery/types.ts";
import { decodeHostOperation } from "../../../src/recovery/validation.ts";

/**
 * Host保存値の作成前Intent・実体Receipt・終端の相関を純粋値で確認する。
 * @responsibility この単体試験ではWriterへ接続せず値契約だけを検証する。
 * @trace ERB-UT-023
 * @precondition ID・実体は試験内の固定値で、実Filesystemを観測しない。
 * @stimulus 未作成、部分作成、全Receipt、回収不明、明示回収と終端を与える。
 * @observation 同じ操作の値遷移と独立捕捉。
 * @oracle 不明を完了へ補完せず、Receiptと操作IDを置換しない。
 * @cleanup N/A: メモリ値のみ。
 * @boundary 保存候補の意味検査。実作成・保存・回収の成立は対象外。
 */
test("Host保存候補は一つのIntentからReceiptと回収終端へ進む", () => {
  const intent: HostOperationRecord = {
    kind: "host_operation",
    operationId: "OP-123456",
    recoveryId: "host-operation.OP-123456",
    purpose: "task",
    resources: null,
    createdAt: "2026-11-19T00:00:00.000Z",
    phase: "preparing",
    rootIdentity: null,
    childIdentities: {},
    cleanup: "not_requested",
  };
  const identity = { dev: "1", ino: "2", birthtimeNs: "3" };
  const root = { ...intent, rootIdentity: identity };
  const partial = { ...root, childIdentities: { workspace: identity } };
  const active: HostOperationRecord = {
    ...root,
    phase: "active",
    childIdentities: {
      workspace: identity,
      providerHome: identity,
      tmp: identity,
      events: identity,
      projection: identity,
      management: identity,
    },
  };
  const pending: HostOperationRecord = { ...active, cleanup: "pending" };
  const unknown: HostOperationRecord = { ...pending, cleanup: "unknown" };
  const terminal: HostOperationRecord = {
    ...pending,
    phase: "terminal",
    cleanup: "confirmed",
  };
  for (const [before, after] of [
    [null, intent],
    [intent, root],
    [root, partial],
    [partial, active],
    [active, pending],
    [pending, unknown],
    [unknown, pending],
    [pending, terminal],
    [terminal, terminal],
  ])
    assert.equal(validHostOperationTransition(before, after), true);
  assert.equal(
    validHostOperationTransition(intent, {
      ...intent,
      phase: "terminal",
      cleanup: "confirmed",
    }),
    true,
  );
  for (const [before, after] of [
    [null, active],
    [null, terminal],
    [partial, { ...partial, phase: "active" }],
    [active, root],
    [active, { ...active, rootIdentity: null }],
    [active, { ...active, rootIdentity: { ...identity, ino: "4" } }],
    [active, { ...active, childIdentities: {} }],
    [
      active,
      {
        ...active,
        childIdentities: {
          ...active.childIdentities,
          workspace: { ...identity, ino: "4" },
        },
      },
    ],
    [pending, active],
    [terminal, pending],
    [active, { ...active, phase: "terminal" }],
    [active, { ...active, operationId: "OP-654321" }],
    [
      active,
      {
        ...active,
        operationId: "OP-654321",
        recoveryId: "host-operation.OP-654321",
      },
    ],
    [active, { ...active, purpose: "advice" }],
    [active, { ...active, createdAt: "2026-11-20T00:00:00.000Z" }],
  ])
    assert.equal(validHostOperationTransition(before, after), false);
  const captured = decodeHostOperation(active);
  assert.ok(captured);
  assert.notEqual(captured, active);
  assert.notEqual(captured.rootIdentity, identity);
  assert.notEqual(captured.childIdentities.workspace, identity);
  assert.equal(Object.isFrozen(captured), true);
  assert.equal(Object.isFrozen(captured.childIdentities.workspace), true);
  identity.ino = "9";
  assert.equal(captured.rootIdentity?.ino, "2");
});

/**
 * Host保存候補の外部値は余剰欄・実行Property・Proxyを拒否する。
 * @trace ERB-UT-023
 * @precondition すべてメモリ上の不正値。
 * @stimulus 余剰欄・欠測・不正日時・getterとProxyを渡す。
 * @observation null拒否と実行Property呼出し0。
 * @oracle 不正値を補完せず、実体不明を成功にしない。
 * @cleanup N/A: 外部Effectなし。
 * @boundary 未信頼入力から所有する保存値への捕捉。
 */
test("Host保存候補は余剰欄と不正な入力を拒否する", () => {
  const intent = {
    kind: "host_operation",
    operationId: "OP-123456",
    recoveryId: "host-operation.OP-123456",
    purpose: "advice",
    resources: null,
    createdAt: "2026-11-19T00:00:00.000Z",
    phase: "preparing",
    rootIdentity: null,
    childIdentities: {},
    cleanup: "not_requested",
  };
  let executed = 0;
  const getter = Object.defineProperty({ ...intent }, "operationId", {
    enumerable: true,
    get() {
      executed++;
      return "OP-123456";
    },
  });
  const proxy = new Proxy(intent, {
    ownKeys() {
      executed++;
      return [];
    },
  });
  const childGetter = Object.defineProperty({}, "workspace", {
    enumerable: true,
    get() {
      executed++;
      return {};
    },
  });
  const identityGetter = Object.defineProperty(
    { ino: "2", birthtimeNs: "3" },
    "dev",
    {
      enumerable: true,
      get() {
        executed++;
        return "1";
      },
    },
  );
  for (const value of [
    null,
    [],
    {},
    getter,
    proxy,
    { ...intent, childIdentities: childGetter },
    { ...intent, rootIdentity: identityGetter },
    { ...intent, rootIdentity: proxy },
    { ...intent, childIdentities: proxy },
    { ...intent, path: "/host" },
    { ...intent, operationId: undefined },
    { ...intent, purpose: {} },
    { ...intent, createdAt: "2026-11-19" },
    { ...intent, phase: "active" },
    { ...intent, phase: "terminal" },
    { ...intent, cleanup: "confirmed" },
    { ...intent, childIdentities: { unknown: {} } },
    { ...intent, rootIdentity: { dev: "1", ino: "2" } },
    { ...intent, rootIdentity: { dev: "1", ino: "-2", birthtimeNs: "3" } },
  ])
    assert.equal(decodeHostOperation(value), null);
  assert.equal(executed, 0);
});
