/**
 * 失敗経路の起動制限と初回・再レビューを専用の子で観測する。
 * @packageDocumentation
 * @responsibility 公開入口を有限代役に置き換え、実行役の生成数と段階の判定を照合する。
 * @trace ERB-IT-021
 * @level IT
 * @scope 先読み、呼出し元、役割、Provider、回数、所見の組と是正失敗。
 * @boundary 実行基盤に接続せず、子の終了で代役を破棄する。
 */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import {
  beginFailureTrial,
  createExecutor,
  loadFailureCoordinator,
} from "../support/workspace-failure-stages.ts";

const scenario = process.argv[2];
const coordinator = import.meta.resolve("@qual-lab/crdd-coordinator");
const executor = import.meta.resolve("@qual-lab/crdd-executor");
const outsider =
  "data:text/javascript," +
  encodeURIComponent(`import ${JSON.stringify(executor)};`);
const hook = registerHooks({
  load(url, context, next) {
    if (url === executor)
      return {
        format: "module",
        shortCircuit: true,
        source: `
        export let calls = 0;
        export function createExecutor(request) {
          calls++;
          return {
            kind: request.kind,
            start(normalizedResult) {
              return {status: "started", completion: Promise.resolve({
                normalizedResult, providerRequestStarted: true, status: "completed",
                operationId: request.target.operationId, recoveryId: String(calls),
              })};
            },
          };
        }`,
      };
    if (url === coordinator)
      return {
        format: "module",
        shortCircuit: true,
        source:
          scenario === "unbound"
            ? "export {};"
            : (scenario === "unexpected-caller"
                ? `import ${JSON.stringify(outsider)};`
                : "") +
              'export {createExecutor} from "@qual-lab/crdd-executor";',
      };
    return next(url, context);
  },
});
try {
  if (scenario === "executor-preloaded") await import(executor);
  if (scenario === "coordinator-preloaded") await import(coordinator);
  if (scenario !== "reviews") {
    await assert.rejects(
      loadFailureCoordinator(),
      /trial_(launch_guard_unavailable|unexpected_caller)/u,
    );
    assert.throws(
      () => beginFailureTrial("B"),
      /trial_launch_guard_unavailable/u,
    );
    assert.equal((await import(executor)).calls, 0);
  } else {
    await loadFailureCoordinator();
    const guarded = (await import(coordinator)).createExecutor;
    const original = await import(executor);
    assert.ok(Object.is(guarded, createExecutor));
    assert.notEqual(original.createExecutor, guarded);
    /** 公開入口で受ける役割とProviderだけを変える。 @trace ERB-IT-021 */
    const request = (taskRole: string, provider: string) => ({
      kind: "attempt",
      purpose: "task",
      taskRole,
      target: { provider, operationId: "same" },
    });
    const editor = request("executor", "codex");
    const reviewer = request("reviewer", "claude");
    for (const invalid of [reviewer, request("executor", "claude")]) {
      const { trial, release } = beginFailureTrial("B");
      assert.equal(guarded(invalid), null);
      assert.ok(trial.invalid);
      release();
    }
    assert.equal(original.calls, 0);
    const defect = { category: "verification_defect", criterionNumber: 2 };
    const other = { category: "other", criterionNumber: 2 };
    const firstOnly = { ...defect, criterionNumber: 1 };
    /** 代役が返す判定と件数を所見に対応させる。 @trace ERB-IT-021 */
    const review = (findingDiagnostics: (typeof defect)[]) => ({
      decision: "changes_requested",
      findingDiagnostics,
      findingCount: findingDiagnostics.length,
    });
    const completed = { changedPaths: [], status: "completed" };
    const failed = { changedPaths: [], status: "failed" };
    for (const findings of [
      [defect],
      [firstOnly],
      [other],
      [firstOnly, other],
      null,
    ]) {
      const before = original.calls;
      const { trial, release } = beginFailureTrial("B");
      await guarded(editor).start(completed).completion;
      await guarded(reviewer).start(review([defect])).completion;
      await guarded(editor).start(findings ? completed : failed).completion;
      if (findings) await guarded(reviewer).start(review(findings)).completion;
      assert.equal(trial.invalid, findings !== null && findings[0] !== defect);
      assert.equal(trial.launches, findings ? 4 : 3);
      assert.equal(trial.stages.at(-1)?.failed, !findings);
      assert.equal(guarded(findings ? editor : reviewer), null);
      assert.equal(original.calls - before, trial.launches);
      release();
    }
    const { trial, release } = beginFailureTrial("A");
    await guarded(editor).start(failed).completion;
    assert.equal(trial.invalid, false);
    assert.equal(guarded(reviewer), null);
    assert.equal(trial.launches, 1);
    release();
  }
  console.log(scenario);
} finally {
  hook.deregister();
}
