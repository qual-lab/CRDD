/**
 * 合成診断が元のExecutor通知を照合し、実行や回収を変更しないことを確認する。
 * @responsibility 試行の終端・回復の通知と、診断失敗が取消・回収を妨げないことを確認する。
 * @trace ERB-UT-023
 * @level UT
 * @boundary メモリー内の有限通知。実Docker・実Provider・外部通信なし。
 */
import assert from "node:assert/strict";
import test from "node:test";
import type {
  AttemptDiagnosticNotice,
  Executor,
  StartInput,
} from "@qual-lab/crdd-executor";
import {
  createWorkAttemptBoundaryObservation,
  observeWorkAttemptStart,
} from "../../support/work-attempt-boundary-observation.ts";

const operationId = "OP-123456";
const stages = [
  { provider: "codex", taskRole: "executor", recoveryId: "synthetic-editor" },
  {
    provider: "claude",
    taskRole: "reviewer",
    recoveryId: "synthetic-reviewer",
  },
] as const;

function notice(stage: (typeof stages)[number]) {
  return {
    ...stage,
    event: "coordinator_provider_boundary_settled",
    operationId,
    primaryFailure: null,
    providerContainerCreatedObserved: true,
    providerProcessStartedObserved: true,
    providerProcessCompletionObserved: true,
    providerProcessExitStatusClass: "zero",
    processTreeTerminationObserved: true,
    containersAbsentObserved: true,
    networksAbsentObserved: true,
    cleanupConfirmed: true,
  } as const;
}

test("終了通知の同じ操作・段階・回復参照だけで全資源の回収を確認する", () => {
  for (const scenario of [
    "complete",
    "missing",
    "wrong_order",
    "wrong_reference",
    "wrong_role",
    "wrong_operation",
    "duplicate",
    "no_cleanup",
    "tree_unknown",
    "container_unknown",
    "network_unknown",
  ] as const) {
    const observed = createWorkAttemptBoundaryObservation();
    const edit = notice(stages[0]);
    const review = notice(stages[1]);
    if (scenario === "wrong_order") observed.observe(review);
    observed.observe(edit);
    if (scenario === "duplicate") observed.observe(edit);
    if (scenario !== "missing" && scenario !== "wrong_order")
      observed.observe({
        ...review,
        ...(scenario === "wrong_role" && { taskRole: "executor" }),
        ...(scenario === "wrong_operation" && { operationId: "OP-234567" }),
        ...(scenario === "wrong_reference" && { recoveryId: "unrelated" }),
        ...(scenario === "no_cleanup" && { cleanupConfirmed: false }),
        ...(scenario === "tree_unknown" && {
          processTreeTerminationObserved: false,
        }),
        ...(scenario === "container_unknown" && {
          containersAbsentObserved: false,
        }),
        ...(scenario === "network_unknown" && {
          networksAbsentObserved: false,
        }),
      });
    assert.equal(
      observed.matches(operationId, stages),
      scenario === "complete",
      scenario,
    );
    observed.clear();
    assert.equal(observed.matches(operationId, stages), false);
  }
});

test("観測の例外で元の起動・完了・診断通知・取消を置き換えない", () => {
  const completion = Promise.resolve(
    Object.freeze({ status: "synthetic_end" }),
  );
  const started = Object.freeze({ status: "started", completion });
  const event = notice(stages[0]);
  const reference = Object.freeze({});
  const managementCapability = Object.freeze({});
  let starts = 0;
  let received = 0;
  const cancel = () =>
    Promise.resolve({ status: "blocked", reason: "invalid" });
  const executor = {
    kind: "attempt",
    cancel,
    start(input: StartInput<"attempt">) {
      assert.equal(input.reference, reference);
      assert.equal(input.managementCapability, managementCapability);
      starts++;
      input.callbacks?.onDiagnostic?.(event);
      return started;
    },
  } as unknown as Executor<"attempt">;
  const observed = observeWorkAttemptStart(executor, () => {
    throw Error("diagnostic_fault");
  });
  const result = observed.start({
    reference: reference as StartInput<"attempt">["reference"],
    managementCapability,
    callbacks: {
      onDiagnostic(notice: AttemptDiagnosticNotice) {
        assert.equal(notice, event);
        received++;
      },
    },
  });
  assert.equal(result, started);
  assert.equal(result.completion, completion);
  assert.equal(observed.cancel, executor.cancel);
  assert.equal(starts, 1);
  assert.equal(received, 1);
});
