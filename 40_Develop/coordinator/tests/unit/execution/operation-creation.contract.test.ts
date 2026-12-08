/**
 * coordinator:unit:coordinator-operation-creation-internalの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility coordinator:unit:coordinator-operation-creation-internalが所有する検証責務を実行する。
 * @trace PRL-UT-014
 * @level UT
 * @scope coordinator、operation、creation、internal、cleanup、lock
 * @boundary PRL-UT-014=N/A: Coordinator Application Portは外部実行境界を持たない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { sourceDeclaration } from "../../../../execution-model/tests/support/source-declaration.ts";

import { createCapabilityKind } from "../../../src/lifecycle/capability.ts";
import { classifyOwnedOperationDirectoryCreationFailure } from "../../../src/lifecycle/host.ts";
import { loadOperationFailureFixture } from "../../support/recovery-repository.ts";

/**
 * 同期wx解放とHost回収を一つの実宣言で検証する。
 * @responsibility 削除・解放・記録整理の順と、解放不明時の保全を固定する。
 * @trace PRL-UT-014
 * @precondition 実宣言を一回だけ抽出し、各条件のMap・Owner・故障を独立に用意する。
 * @stimulus Lock未取得、解放成功、false、例外、実体削除拒否を与える。
 * @observation 呼出し順、保持Map、退役、停止と清掃結果を観測する。
 * @oracle 削除後に一回解放し、解放不明では記録整理と完了結果へ進まない。
 * @cleanup メモリのみ。Filesystem・外部Processは操作しない。
 * @boundary Host清掃と共通Lockの局所接続。
 */
test("Host清掃は同期wx解放まで同じ経路で閉じ、不明なら記録を保全する", () => {
  const source = fs.readFileSync(
    new URL("../../../src/lifecycle/host.ts", import.meta.url),
    "utf8",
  );
  assert.equal(source.includes("cleanupOwnedOperationDirectoriesAsync"), false);
  assert.equal(source.includes("revokeOwnedOperationGenerationAsync"), false);
  const declarations = [
    "operationGenerationKey",
    "revokeOwnedOperationGeneration",
    "cleanupOwnedOperationDirectories",
  ]
    .map((name) => sourceDeclaration(source, name))
    .join("\n");
  const create = new Function(
    "operationGenerationsByKey",
    "operationGenerationByRoot",
    "ownedIdentities",
    "revokeOwnedOperationContextCapabilities",
    "poisonExecutionProcessAfterCleanupUnknown",
    "ownedIdentity",
    "holdWorkHostLock",
    "removeOwnedOperationRootForCleanup",
    "createOwnedOperationCleanupOutcome",
    declarations + "\nreturn cleanupOwnedOperationDirectories;",
  );
  for (const mode of [
    "no_lock",
    "released",
    "false",
    "throw",
    "delete_rejected",
  ]) {
    const owned = Object.freeze({});
    const identity = {
      root: "fixture-root",
      operationId: "OP-123456",
    };
    const events: string[] = [];
    const state = {
      owned,
      retired: false,
      generationLock:
        mode === "no_lock"
          ? null
          : {
              release() {
                events.push("release");
                if (mode === "throw") throw Error("release_failed");
                return mode !== "false";
              },
            },
    };
    const generations = new Map([["fixture-root\0OP-123456", state]]);
    const roots = new Map([["fixture-root", state]]);
    const identities = createCapabilityKind<typeof identity>();
    identities.issue(owned, identity);
    const outcome = Object.freeze({ kind: "owned_operation_cleanup_outcome" });
    const cleanup = create(
      generations,
      roots,
      identities,
      (value: unknown) => {
        assert.equal(value, owned);
        events.push("revoke");
      },
      () => {
        events.push("poison");
      },
      () => undefined,
      () => assert.fail("Snapshot清掃から分割Hostの失敗参照を作らない"),
      (value: unknown) => {
        assert.equal(value, owned);
        events.push("remove");
        if (mode === "delete_rejected") throw Error("root_changed");
        return identity;
      },
      (status: unknown, value: unknown, observed: unknown) => {
        assert.equal(status, "completed");
        assert.equal(value, owned);
        assert.equal(observed, identity);
        events.push("outcome");
        return outcome;
      },
    );
    if (mode === "delete_rejected") {
      assert.throws(() => cleanup(owned), /root_changed/u);
      assert.deepEqual(events, ["remove"]);
    } else if (mode === "false" || mode === "throw") {
      assert.throws(
        () => cleanup(owned),
        /owned_operation_generation_release_unconfirmed/u,
      );
      assert.deepEqual(events, ["remove", "revoke", "release", "poison"]);
      assert.equal(state.retired, true);
      assert.equal(state.generationLock === null, false);
    } else {
      assert.equal(cleanup(owned), outcome);
      assert.deepEqual(
        events,
        mode === "no_lock"
          ? ["remove", "revoke", "outcome"]
          : ["remove", "revoke", "release", "outcome"],
      );
      assert.equal(generations.size, 0);
      assert.equal(roots.size, 0);
      assert.equal(identities.read(owned), undefined);
      assert.equal(state.generationLock, null);
      continue;
    }
    assert.equal(generations.get("fixture-root\0OP-123456"), state);
    assert.equal(roots.get("fixture-root"), state);
    assert.equal(identities.read(owned), identity);
    assert.equal(events.includes("outcome"), false);
  }
});

/**
 * Hostディレクトリの作成失敗から回収結果を取得する。
 *
 * @responsibility 共有classifierは内包Directory producerの全failureを保持するの合否判定を所有する。
 * @trace PRL-UT-014
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 共有classifierは内包Directory producerの全failureを保持するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-UT-014=Direct Boundary: coordinator Test Source→対象契約
 */
test("Hostディレクトリの失敗分類は作成元の記録だけを返す", async () => {
  const { operation } = await loadOperationFailureFixture();
  for (const expected of [
    Object.freeze({
      cleanupConfirmed: true,
      manualRecoveryRequired: false,
      hostRecoveryId: null,
    }),
    Object.freeze({
      cleanupConfirmed: false,
      manualRecoveryRequired: true,
      hostRecoveryId: null,
    }),
    Object.freeze({
      cleanupConfirmed: false,
      manualRecoveryRequired: true,
      hostRecoveryId: "host.fixture.directory.recovery",
    }),
  ]) {
    const original = Error("fixture_failure");
    assert.throws(
      () =>
        operation.throwOwnedOperationDirectoryCreationFailure(
          original,
          expected,
        ),
      (error) => {
        assert.ok(error instanceof Error);
        assert.equal(Object.getPrototypeOf(error), Error.prototype);
        assert.equal(error.cause, original);
        assert.equal(operation.isWorkHostObservationUnconfirmed(error), false);
        assert.deepEqual(
          operation.classifyOwnedOperationDirectoryCreationFailure(error),
          expected,
        );
        assert.equal(
          classifyOwnedOperationDirectoryCreationFailure(error),
          null,
        );
        const copy = Object.defineProperties(
          new Error(error.message),
          Object.getOwnPropertyDescriptors(error),
        );
        const wrapped = new Proxy(error, {
          get: () => assert.fail("Host作成失敗のProxyを評価しない"),
          getOwnPropertyDescriptor: () =>
            assert.fail("Host作成失敗のProxyの記述子を評価しない"),
        });
        assert.equal(
          operation.classifyOwnedOperationDirectoryCreationFailure(copy),
          null,
        );
        assert.equal(
          operation.classifyOwnedOperationDirectoryCreationFailure(wrapped),
          null,
        );
        assert.deepEqual(JSON.parse(JSON.stringify(error)), {});
        return true;
      },
    );
  }
});
