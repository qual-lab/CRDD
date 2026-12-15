/**
 * 認証の元Snapshot・Intent・Receiptの保存を有限のファイル操作で確かめる。
 * @responsibility 通知正常終了より前の保存読戻しと未要求窓の区別を確認する。
 * @trace ERB-UT-016
 * @level UT
 * @scope 本番の認証構成と実行モデルの資源記録を使い、保存だけをメモリで代用する。
 * @packageDocumentation
 * @boundary 実AI・Docker・ファイルの書換えは行わない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import * as executionModel from "@qual-lab/crdd-execution-model";
import type { AuthenticationRecoveryRecord } from "../../src/lifecycle/authentication.ts";

/**
 * 実関数へ同じ対象の合成保存を接続し、未信頼通知の下流への到達も数える。
 * @responsibility 試験外のファイルを処置せず、実行モデルの値更新をそのまま呼ぶ。
 * @trace ERB-UT-016
 */
async function fixture(t: TestContext, name: string) {
  const homeHash = "a".repeat(64);
  const suffix = homeHash.slice(0, 16);
  const expected = {
    provider: "codex",
    action: "status",
    recoveryId: `provider-auth.codex.status.${homeHash}`,
    stableLogicalHomeBindingHash: homeHash,
    suffix,
    ownershipLabel: `crdd.executor.authentication=${suffix}`,
    resources: null,
    state: "active",
    commandState: "idle",
    commandPurpose: null,
  } as const;
  const record: AuthenticationRecoveryRecord = {
    ...expected,
    recordPath: path.resolve(
      "synthetic-auth-runtime",
      `codex.${homeHash}.json`,
    ),
  };
  let saved = JSON.stringify(expected);
  let failRead = false;
  let tamper: null | ((value: Record<string, unknown>) => unknown) = null;
  const applyResourceEvent = t.mock.fn(executionModel.applyResourceEvent);
  const applyResourceCleanup = t.mock.fn(executionModel.applyResourceCleanup);
  const resources = t.mock.module("@qual-lab/crdd-execution-model", {
    namedExports: {
      ...executionModel,
      applyResourceEvent,
      applyResourceCleanup,
    },
  });
  t.after(() => resources.restore());
  const module = new URL(
    "../../src/lifecycle/authentication.ts",
    import.meta.url,
  );
  module.searchParams.set("record-test", name);
  const { createProviderAuthenticationDependencies } = (await import(
    module.href
  )) as typeof import("../../src/lifecycle/authentication.ts");
  t.mock.method(fs, "readFileSync", (file: string, encoding: string) => {
    assert.equal(file, record.recordPath);
    assert.equal(encoding, "utf8");
    if (failRead) throw Error("unavailable");
    return saved;
  });
  const write = t.mock.method(
    fs,
    "writeFileSync",
    (
      file: string,
      bytes: string,
      options: { flush: boolean; encoding: string },
    ) => {
      assert.equal(file, record.recordPath);
      assert.deepEqual(options, { encoding: "utf8", flush: true });
      saved = tamper ? JSON.stringify(tamper(JSON.parse(bytes))) : bytes;
    },
  );
  const material = {
    snapshot: {
      resources: [
        {
          key: "probe",
          request: "not_issued",
          identity: {
            kind: "container",
            name: "crdd-probe",
            dockerId: null,
            ownershipLabel: expected.ownershipLabel,
          },
          configuration: {
            image: null,
            command: null,
            environmentNames: null,
            mounts: null,
            networks: null,
            internal: null,
          },
        },
      ],
    },
    cleanup: {
      cleanupOrder: ["probe"],
      setupTimeoutMs: 1000,
      unreceiptedAbsence: "observe",
      verifyLabelAbsence: true,
    },
  };
  return {
    api: createProviderAuthenticationDependencies(null),
    material,
    record,
    state: () => JSON.parse(saved),
    writes: () => write.mock.callCount(),
    resourceCalls: () =>
      applyResourceEvent.mock.callCount() +
      applyResourceCleanup.mock.callCount(),
    tamper(value: typeof tamper) {
      tamper = value;
    },
    reset() {
      saved = JSON.stringify(expected);
      failRead = false;
      tamper = null;
      write.mock.resetCalls();
      applyResourceEvent.mock.resetCalls();
      applyResourceCleanup.mock.resetCalls();
    },
    failRead() {
      failRead = true;
    },
  };
}

/**
 * 未信頼通知の捕捉拒否を資源更新と保存より前に確認する。
 * @responsibility 共通入力捕捉の拒否を認証の既存false結果へ接続する。
 * @trace ERB-UT-016
 * @precondition 有限記録と本番認証処理を使う。
 * @stimulus Getter・Proxy・toJSON・symbolと循環入力をIntent／Receiptへ渡す。
 * @observation Writer・資源値操作・未知実行の到達数と元記録。
 * @oracle 全てfalse・到達0・元記録不変となる。
 * @cleanup 外部資源なし。
 * @boundary 論理的な記録接続。実認証やDocker成立は示さない。
 */
test("認証の不正入力は資源値操作と保存の前に拒否する", async (t) => {
  const f = await fixture(t, "invalid");
  let traps = 0;
  const getter = Object.defineProperty({}, "snapshot", {
    get() {
      traps++;
      return {};
    },
  });
  const proxy = new Proxy(
    {},
    {
      ownKeys() {
        traps++;
        return [];
      },
    },
  );
  const toJSON = {
    toJSON() {
      traps++;
      return {};
    },
  };
  const cycle: unknown[] = [];
  cycle.push(cycle);
  const hostile = [getter, proxy, toJSON, { [Symbol("field")]: 1 }, cycle];
  for (const input of hostile) {
    const before = f.state();
    assert.equal(
      f.api.setRecoveryCommandState(
        f.record,
        "in_flight",
        "create_probe",
        input,
        "probe",
      ),
      false,
    );
    assert.equal(f.writes(), 0);
    assert.equal(f.resourceCalls(), 0);
    assert.deepEqual(f.state(), before);
  }
  assert.equal(
    f.api.setRecoveryCommandState(
      f.record,
      "in_flight",
      "create_probe",
      f.material,
      "probe",
    ),
    true,
  );
  assert.equal(f.writes(), 1);
  assert.equal(f.resourceCalls(), 1);
  const beforeReceipt = f.state();
  for (const snapshot of hostile) {
    assert.equal(
      f.api.recordResource(f.record, {
        event: "receipt",
        key: "probe",
        cleanup: f.material.cleanup,
        snapshot,
      }),
      false,
    );
    assert.equal(f.writes(), 1);
    assert.equal(f.resourceCalls(), 1);
    assert.deepEqual(f.state(), beforeReceipt);
  }
  assert.equal(traps, 0);
});

/**
 * 認証は初回Intentと元Snapshotの保存読戻しが一致した時だけ通知を完了する。
 * @responsibility 認証は初回Intentと元Snapshotの保存読戻しが一致した時だけ通知を完了する
 * @trace ERB-UT-016
 * @precondition 本番関数とメモリ内の同じ保存記録を使う。
 * @stimulus 認証は初回Intentと元Snapshotの保存読戻しが一致した時だけ通知を完了するの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 認証は初回Intentと元Snapshotの保存読戻しが一致した時だけ通知を完了するという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 * @boundary 合成依存から本番判定への限定境界。実AI・Dockerの成立は主張しない。
 */
test("認証は初回Intentと元Snapshotの保存読戻しが一致した時だけ通知を完了する", async (t) => {
  const f = await fixture(t, "readback");
  for (const tamper of [
    null,
    (v: Record<string, unknown>) => ({ ...v, resources: null }),
  ]) {
    f.reset();
    f.tamper(tamper);
    const accepted = f.api.setRecoveryCommandState(
      f.record,
      "in_flight",
      "create_probe",
      f.material,
      "probe",
    );
    assert.equal(accepted, tamper === null);
    assert.equal(f.writes(), 1);
    assert.equal(f.resourceCalls(), 1);
    if (accepted)
      assert.equal(
        f.state().resources.checkpoints[0].submission,
        "intent_saved",
      );
  }
});

/**
 * 認証のReceiptは同じIntentへだけ保存し、終端結果から実IDを補完しない。
 * @responsibility 認証のReceiptは同じIntentへだけ保存し、終端結果から実IDを補完しない
 * @trace ERB-UT-016
 * @precondition 本番関数とメモリ内の同じ保存記録を使う。
 * @stimulus 認証のReceiptは同じIntentへだけ保存し、終端結果から実IDを補完しないの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 認証のReceiptは同じIntentへだけ保存し、終端結果から実IDを補完しないという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 * @boundary 合成依存から本番判定への限定境界。実AI・Dockerの成立は主張しない。
 */
test("認証のReceiptは同じIntentへだけ保存し、終端結果から実IDを補完しない", async (t) => {
  const f = await fixture(t, "receipt");
  assert.equal(
    f.api.setRecoveryCommandState(
      f.record,
      "in_flight",
      "create_probe",
      f.material,
      "probe",
    ),
    true,
  );
  const snapshot = structuredClone(f.material.snapshot);
  const resource = snapshot.resources[0];
  assert.ok(resource);
  const receiptSnapshot = {
    resources: [
      {
        ...resource,
        request: "issued",
        identity: { ...resource.identity, dockerId: "b".repeat(64) },
      },
    ],
  };
  const receipt = {
    ...f.material,
    snapshot: receiptSnapshot,
    event: "receipt",
    key: "probe",
  };
  const beforeReceipt = f.state();
  assert.equal(
    f.api.recordResource(f.record, {
      ...receipt,
      key: "other",
    }),
    false,
  );
  assert.equal(f.writes(), 1);
  assert.equal(f.resourceCalls(), 1);
  assert.deepEqual(f.state(), beforeReceipt);
  assert.equal(
    f.api.recordResource(f.record, {
      event: "cleanup",
      snapshot: receiptSnapshot,
      observations: [{ key: "probe", observation: "absent" }],
    }),
    false,
  );
  assert.equal(
    f.api.recordResource(f.record, {
      ...receipt,
    }),
    true,
  );
  assert.equal(f.resourceCalls(), 3);
  assert.equal(f.writes(), 2);
  assert.equal(f.api.setRecoveryCommandState(f.record, "idle", null), true);
  assert.equal(
    f.api.recordResource(f.record, {
      event: "cleanup",
      snapshot: receiptSnapshot,
      observations: [{ key: "probe", observation: "absent" }],
    }),
    true,
  );
  assert.equal(
    f.state().resources.checkpoints[0].receiptSource,
    "docker_create_result",
  );
});

/**
 * 正常なReceiptの書込みと、同じ受領内容の読戻し確定を分ける。
 * @responsibility 別の正規実IDを同じ記録へ混ぜても通知を成功にしない。
 * @trace ERB-UT-016
 */
test("認証のReceiptは書込み後の実ID差替えで確定しない", async (t) => {
  const f = await fixture(t, "receipt-readback");
  assert.equal(
    f.api.setRecoveryCommandState(
      f.record,
      "in_flight",
      "create_probe",
      f.material,
      "probe",
    ),
    true,
  );
  const [resource] = f.material.snapshot.resources;
  assert.ok(resource);
  const requestedId = "b".repeat(64);
  const readBackId = "c".repeat(64);
  f.tamper((value) => {
    const book = value.resources as executionModel.OperationResources;
    assert.ok(executionModel.validateResourceBook(book));
    assert.equal(book.snapshot.resources[0]?.identity.dockerId, requestedId);
    const altered = {
      ...book,
      snapshot: {
        ...book.snapshot,
        resources: book.snapshot.resources.map((resource) => ({
          ...resource,
          identity: { ...resource.identity, dockerId: readBackId },
        })),
      },
    };
    assert.ok(executionModel.validateResourceBook(altered));
    return { ...value, resources: altered };
  });
  assert.equal(
    f.api.recordResource(f.record, {
      event: "receipt",
      key: "probe",
      cleanup: f.material.cleanup,
      snapshot: {
        resources: [
          {
            ...resource,
            request: "issued",
            identity: { ...resource.identity, dockerId: requestedId },
          },
        ],
      },
    }),
    false,
  );
  assert.equal(f.writes(), 2);
  assert.equal(f.resourceCalls(), 2);
  const saved = f.state();
  assert.equal(saved.recoveryId, f.record.recoveryId);
  assert.equal(saved.commandState, "in_flight");
  assert.equal(saved.commandPurpose, "create_probe");
  assert.equal(
    saved.resources.snapshot.resources[0].identity.dockerId,
    readBackId,
  );
});

/**
 * 認証の未要求を確認した読取りと観測不能・未終了Intentを区別する。
 * @responsibility 認証の未要求を確認した読取りと観測不能・未終了Intentを区別する
 * @trace ERB-UT-016
 * @precondition 本番関数とメモリ内の同じ保存記録を使う。
 * @stimulus 認証の未要求を確認した読取りと観測不能・未終了Intentを区別するの対照入力・故障条件を与える。
 * @observation 返却値・例外と、このCaseが捕捉する要求／通知の記録。
 * @oracle 認証の未要求を確認した読取りと観測不能・未終了Intentを区別するという条件をassertionで判定する。
 * @cleanup このCaseのmock／hookで今回取得した資源を終了する。合成値だけのCaseは解放不要。
 * @boundary 合成依存から本番判定への限定境界。実AI・Dockerの成立は主張しない。
 */
test("認証の未要求を確認した読取りと観測不能・未終了Intentを区別する", async (t) => {
  const f = await fixture(t, "pending");
  const observed = f.api.readResources(f.record);
  assert.ok(observed);
  assert.equal(observed.resources, null);
  assert.equal(
    f.api.setRecoveryCommandState(
      f.record,
      "in_flight",
      "create_probe",
      f.material,
      "probe",
    ),
    true,
  );
  assert.equal(
    f.api.readResources(f.record),
    null,
    "未終了Intentを未要求窓へ変換しない",
  );
  f.reset();
  f.failRead();
  assert.equal(f.api.readResources(f.record), null);
  assert.equal(f.writes(), 0);
});
