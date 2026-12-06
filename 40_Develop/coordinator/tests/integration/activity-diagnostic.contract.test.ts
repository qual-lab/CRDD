/**
 * 活動診断の出力契約を検証する。
 *
 * @packageDocumentation
 * @responsibility 活動診断の固定形式、出力の順序、異常終了と監視解除を確認する。
 * @trace PRL-IT-005
 * @level IT
 * @scope 活動診断と実Writable。試行や資源の操作は行わない。
 * @boundary Coordinatorの診断からNodeのWritableへの接続。
 */

import assert from "node:assert/strict";
import { Writable } from "node:stream";
import test from "node:test";
import {
  COORDINATOR_EXECUTION_INTELLIGENCE_PREFIX,
  createExecutionIntelligenceDiagnosticReporter,
} from "../../src/lifecycle/environment.ts";

class ControlledDiagnosticStream extends Writable {
  readonly writes: string[] = [];
  readonly callbacks: ((error?: Error | null) => void)[] = [];
  entries = 0;

  override _write(
    chunk: Buffer,
    _encoding: BufferEncoding,
    callback: (error?: Error | null) => void,
  ) {
    this.entries += 1;
    this.writes.push(chunk.toString("utf8"));
    this.callbacks.push(callback);
  }
}

/**
 * 活動診断を直列化しcallback成功だけを成功として扱うを検証する。
 *
 * @responsibility 活動診断を直列化しcallback成功だけを成功として扱うの合否判定を所有する。
 * @trace PRL-IT-005
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 活動診断を直列化しcallback成功だけを成功として扱うの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-005=Direct Boundary: orchestrator Test Source→対象契約
 */
test("活動診断を直列化しcallback成功だけを成功として扱う", async () => {
  const stream = new ControlledDiagnosticStream({ highWaterMark: 1 });
  const reporter = createExecutionIntelligenceDiagnosticReporter(stream, 200);
  const first = reporter.report({ recordId: "execution-first" });
  const second = reporter.report({ recordId: "execution-second" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(stream.entries, 1);
  assert.match(stream.writes[0] ?? "", /"recordId":"execution-first"/u);
  stream.callbacks[0]?.(null);
  assert.equal(await first, "success");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(stream.entries, 2);
  stream.callbacks[1]?.(null);
  assert.equal(await second, "success");
  reporter.dispose();
});

/** 同じ出力先でも一方の監視解除は他方へ波及しない。 @trace PRL-IT-005 */
test("活動診断は出力名を固定し、Reporterの終了を分離する", async (t) => {
  const stream = new ControlledDiagnosticStream();
  const first = createExecutionIntelligenceDiagnosticReporter(stream, 200);
  const second = createExecutionIntelligenceDiagnosticReporter(stream, 200);
  t.after(() => {
    second.dispose();
    first.dispose();
  });
  const firstResult = first.report({ recordId: "execution-first" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.match(stream.writes[0] ?? "", /"recordId":"execution-first"/u);
  first.dispose();
  assert.equal(await firstResult, "unavailable");
  assert.equal(stream.listenerCount("close"), 1);
  stream.callbacks[0]?.(null);

  const result = second.report({
    event: "untrusted_override",
    status: "blocked",
    reason: "execution_event_store_unavailable",
  });
  await new Promise((resolve) => setImmediate(resolve));
  stream.callbacks[1]?.(null);
  assert.equal(await result, "success");
  assert.ok(
    stream.writes[1]?.startsWith(COORDINATOR_EXECUTION_INTELLIGENCE_PREFIX),
  );
  assert.match(
    stream.writes[1] ?? "",
    /"event":"coordinator_execution_intelligence_publication"/u,
  );
  assert.doesNotMatch(stream.writes[1] ?? "", /untrusted_override/u);
  second.dispose();
  assert.equal(stream.listenerCount("close"), 0);
});

/**
 * 活動診断の各終端を区別し失敗後の書込みを停止するを検証する。
 *
 * @responsibility 活動診断の各終端を区別し失敗後の書込みを停止するの合否判定を所有する。
 * @trace PRL-IT-005
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 活動診断の各終端を区別し失敗後の書込みを停止するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-005=Direct Boundary: orchestrator Test Source→対象契約
 */
test("活動診断の各終端を区別し失敗後の書込みを停止する", async (t) => {
  const cases = [
    {
      expected: "callback_error",
      settle: (stream: ControlledDiagnosticStream) =>
        stream.callbacks[0]?.(new Error("callback_failure")),
    },
    {
      expected: "stream_error",
      settle: (stream: ControlledDiagnosticStream) =>
        stream.emit("error", new Error("stream_failure")),
    },
    {
      expected: "stream_close",
      settle: (stream: ControlledDiagnosticStream) => stream.emit("close"),
    },
  ] as const;
  for (const item of cases) {
    await t.test(item.expected, async () => {
      const stream = new ControlledDiagnosticStream();
      const baselineErrorListeners = stream.listenerCount("error");
      const baselineCloseListeners = stream.listenerCount("close");
      const reporter = createExecutionIntelligenceDiagnosticReporter(
        stream,
        200,
      );
      const result = reporter.report({ recordId: "execution-first" });
      await new Promise((resolve) => setImmediate(resolve));
      item.settle(stream);
      assert.equal(await result, item.expected);
      assert.equal(
        await reporter.report({ recordId: "execution-second" }),
        "unavailable",
      );
      await new Promise((resolve) => setImmediate(resolve));
      reporter.dispose();
      assert.equal(stream.listenerCount("error"), baselineErrorListeners);
      assert.equal(stream.listenerCount("close"), baselineCloseListeners);
    });
  }
});

/**
 * 活動診断timeout後の遅延callbackとerrorを二重完了にしないを検証する。
 *
 * @responsibility 活動診断timeout後の遅延callbackとerrorを二重完了にしないの合否判定を所有する。
 * @trace PRL-IT-005
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 活動診断timeout後の遅延callbackとerrorを二重完了にしないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-005=Direct Boundary: orchestrator Test Source→対象契約
 */
test("活動診断timeout後の遅延callbackとerrorを二重完了にしない", async () => {
  const stream = new ControlledDiagnosticStream();
  const reporter = createExecutionIntelligenceDiagnosticReporter(stream, 10);
  const result = reporter.report({ recordId: "execution-first" });
  assert.equal(await result, "timeout");
  stream.callbacks[0]?.(null);
  stream.emit("error", new Error("late_stream_failure"));
  assert.equal(
    await reporter.report({ recordId: "execution-second" }),
    "unavailable",
  );
  reporter.dispose();
});

/**
 * 活動診断の同期throwと明示disposeを閉じた結果へ変換するを検証する。
 *
 * @responsibility 活動診断の同期throwと明示disposeを閉じた結果へ変換するの合否判定を所有する。
 * @trace PRL-IT-005
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 活動診断の同期throwと明示disposeを閉じた結果へ変換するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary PRL-IT-005=Direct Boundary: orchestrator Test Source→対象契約
 */
test("活動診断の同期throwと明示disposeを閉じた結果へ変換する", async () => {
  class ThrowingDiagnosticStream extends Writable {
    override write(): boolean {
      throw new Error("write_failure");
    }
  }
  const throwing = new ThrowingDiagnosticStream();
  const throwingReporter = createExecutionIntelligenceDiagnosticReporter(
    throwing,
    200,
  );
  assert.equal(
    await throwingReporter.report({ recordId: "execution-first" }),
    "throw",
  );
  throwingReporter.dispose();

  const pending = new ControlledDiagnosticStream();
  const reporter = createExecutionIntelligenceDiagnosticReporter(pending, 200);
  const result = reporter.report({ recordId: "execution-first" });
  await new Promise((resolve) => setImmediate(resolve));
  reporter.dispose();
  assert.equal(await result, "unavailable");
});
