/**
 * 実行完了を観測する。
 * @packageDocumentation
 * @responsibility 完了後に取消監視を解除し、結果をそのまま搬送する。
 * @trace PRL-IT-005
 * @level IT
 * @boundary Coordinatorの状態観測と実AbortSignal。
 */
import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import test from "node:test";
import { observeExecutionCompletion } from "../../src/lifecycle/environment.ts";

/**
 * 完了観測が成功と拒否の両方で取消監視を解除することを確認する。
 *
 * @responsibility 共通Task観測の監視残存と取消搬送回数を直接検証する。
 * @trace PRL-IT-005
 * @precondition 実AbortSignalと局所完了Promiseを使用する。
 * @stimulus Signalを二回取消し、元の完了Promiseを成功または拒否で終端する。
 * @observation 取消搬送回数、同一制御参照、監視数と元の完了値又は拒否理由を観測する。
 * @oracle 取消搬送は一度で、終端後abort監視は0件、成功と拒否はともに元の値を保持する。
 * @cleanup 元のPromiseを終端し、観測関数が登録した監視を解除する。
 * @boundary PRL-IT-005=Task完了待機と取消SignalのProcess内境界。
 */
test("完了の観測は成功・失敗のどちらでも取消監視を解除する", async () => {
  for (const isRejectCompletion of [false, true]) {
    const controller = new AbortController();
    const controlCapability = Object.freeze({});
    const calls: object[] = [];
    const completed = Object.freeze({ status: "blocked" });
    const completionError = new Error("completion_unknown");
    let resolveCompletion!: (value: typeof completed) => void;
    let rejectObservedCompletion!: (reason: Error) => void;
    const completion = new Promise<typeof completed>((resolve, reject) => {
      resolveCompletion = resolve;
      rejectObservedCompletion = reject;
    });
    const pending = observeExecutionCompletion(
      { controlCapability, completion },
      (control) => {
        calls.push(control);
        return Promise.reject(new Error("cancel_entry_failed"));
      },
      controller.signal,
    );
    assert.equal(getEventListeners(controller.signal, "abort").length, 1);
    controller.abort();
    controller.abort();
    if (isRejectCompletion) rejectObservedCompletion(completionError);
    else resolveCompletion(completed);
    const observed = await pending;
    assert.deepEqual(calls, [controlCapability]);
    assert.equal(observed.status, isRejectCompletion ? "unknown" : "observed");
    assert.equal(getEventListeners(controller.signal, "abort").length, 0);
    if (observed.status === "observed") {
      assert.equal(observed.cancellationTransferred, true);
      assert.equal(observed.rawCompletion.status, "blocked");
      assert.strictEqual(observed.rawCompletion, completed);
    } else {
      assert.strictEqual(observed.error, completionError);
    }
  }
});
