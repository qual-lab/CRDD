/**
 * 元Snapshotによる単独回収を公開回収関数から共通DI入口へ委譲することを確認する。
 * @responsibility 対象・設定・通知を加工せず共通入口へ渡し、元Sessionを返し、不正対象は委譲前に拒否する。
 * @trace ERB-UT-023
 * @level UT
 * @scope 共通DI公開入口の代役。実Docker・外部AI・保持物は操作しない。
 * @packageDocumentation
 * @boundary 回収の通知・取消・config終了・元ID保持はDocker Isolationの試験が所有する。
 */
import assert from "node:assert/strict";
import test from "node:test";
import type {
  IsolationCallbacks,
  IsolationExecution,
  IsolationSettings,
  ResourceTarget,
} from "@qual-lab/crdd-docker-isolation";

const SETTINGS: IsolationSettings = Object.freeze({
  windowsDirectory: "C:\\Windows",
  userHomeDirectory: "C:\\Users\\test",
});

/**
 * 公開回収関数は元Snapshot・設定・通知を同じ値のまま共通入口へ渡す。
 * @responsibility 単独回収は元Snapshotを共通DIへ委譲し、返されたSessionをそのまま返す
 * @trace ERB-UT-023
 * @precondition 共通DI公開入口の回収だけを記録代役へ置き換える。
 * @stimulus 正規の元Snapshot対象と、種別・Prototype不正の対象を渡す。
 * @observation 代役が受けた引数、返却Session、委譲回数、例外。
 * @oracle 正規対象は同一参照で一回だけ委譲し同じSessionを返す。不正対象は委譲せず拒否する。
 * @cleanup t.mock.moduleを当該Caseの終了で復元する。
 * @boundary DIの技術回収は再現しない。
 */
test("単独回収は元Snapshotを共通DIへ委譲し同じSessionを返す", async (t) => {
  const calls: unknown[][] = [];
  const session: IsolationExecution = Object.freeze({
    cancel: async () =>
      Object.freeze({
        cancellationRequested: true,
        processTerminationObserved: true,
      }),
    completion: new Promise<never>(() => undefined),
  });
  const original = await import("@qual-lab/crdd-docker-isolation");
  t.mock.module("@qual-lab/crdd-docker-isolation", {
    namedExports: {
      ...original,
      cleanupIsolation: (...args: unknown[]) => {
        calls.push(args);
        return session;
      },
    },
  });
  const api: typeof import("../../../src/lifecycle/cleanup.ts") = await import(
    new URL(
      "../../../src/lifecycle/cleanup.ts?recovery=" + Math.random(),
      import.meta.url,
    ).href
  );
  const target: ResourceTarget<"snapshot"> = {
    resources: { resources: [] },
    cleanupOrder: ["container"],
    setupTimeoutMs: 10_000,
    unreceiptedAbsence: "observe",
    verifyLabelAbsence: false,
    previouslyAbsent: [],
  };
  const callbacks: IsolationCallbacks = { onCleanupCompleted: () => undefined };
  assert.equal(api.cleanupResources(target, SETTINGS, callbacks), session);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.[0], target);
  assert.equal(calls[0]?.[1], SETTINGS);
  assert.equal(calls[0]?.[2], callbacks);
  for (const invalid of [
    { ...target, kind: "unsupported" },
    Object.assign(Object.create({ inherited: true }), target),
    null,
  ])
    assert.throws(
      () =>
        api.cleanupResources(
          invalid as unknown as ResourceTarget<"snapshot">,
          SETTINGS,
        ),
      /resource_target_invalid/u,
    );
  assert.equal(calls.length, 1);
});
