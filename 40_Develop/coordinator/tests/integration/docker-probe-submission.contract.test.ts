/**
 * Probeの作成前・Receipt後の必須保存を現Executor通知で確認する。
 * @packageDocumentation
 * @responsibility 保存失敗・ID欠測を後続Effectへ進めず、取消と終了待機を維持する。
 * @trace ERB-IT-004
 * @level IT
 * @scope 本番入口と実行モデルの値更新、有限Executor。実Docker・耐久保存は行わない。
 * @boundary Coordinator通知受付とExecutorの技術完了。
 */
import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import test from "node:test";
import * as timers from "node:timers/promises";
import type { CompletionResult } from "@qual-lab/crdd-executor";
import { createProbeExecutionFixture } from "../support/probe-executor.ts";

/**
 * 必須通知の失敗は有限Executorが捕捉し、それ以後の作成・実行を行わない。
 * @responsibility 旧Host二重保存を再現せず、同じDI SnapshotのIntentとReceiptを更新する。
 * @trace ERB-IT-004
 * @precondition CaseごとにBook・通知列・故障点が独立する。
 * @stimulus 作成前保存、Receipt保存、境界・ID差、未発行、開始拒否とHost失敗。
 * @observation 要求列、元回復参照、Bookと公開Effect表示。
 * @oracle 保存失敗に続くEffectは0、不明な作成を未発行へ補完しない。
 * @cleanup メモリだけ。生成completionを待機する。
 * @boundary 通知受付と有限技術結果。実作成・実回収を主張しない。
 */
test("Probe二保存は現通知のcreate前と実ID取得後をそれぞれ停止できる", async () => {
  for (const scenario of [
    "normal",
    "submission",
    "receipt",
    "purpose",
    "retention",
    "receipt_id",
    "unknown",
    "not_issued",
    "not_issued_creation_attempted",
    "not_issued_snapshot_missing",
    "not_issued_multiple_resources",
    "not_issued_wrong_resource",
    "not_issued_request_unknown",
    "not_issued_id_present",
    "not_issued_process_unknown",
    "not_issued_cleanup_unknown",
    "start_blocked",
    "factory",
    "host",
  ]) {
    const fixture = await createProbeExecutionFixture(
      scenario === "submission" || scenario === "receipt" || scenario === "host"
        ? scenario
        : null,
    );
    const id = "a".repeat(64);
    const issued = {
      resources: fixture.planned.snapshot.resources.map((resource) => ({
        ...resource,
        request: "issued" as const,
        identity: { ...resource.identity, dockerId: id },
      })),
    };
    let created = 0,
      executed = 0;
    const outcome = (
      creationAttempted: boolean,
      snapshot = fixture.planned.snapshot,
    ): CompletionResult<"isolation_probe"> => ({
      kind: "isolation_probe",
      status: "blocked",
      reason: "fixture_probe_blocked",
      creationAttempted,
      containerId: creationAttempted ? id : null,
      facts: null,
      resourceSnapshot: snapshot,
      processCompletionConfirmed: true,
      cleanupConfirmed: true,
      cancelled: false,
    });
    const result = await fixture.run(() =>
      scenario === "factory"
        ? null
        : {
            kind: "isolation_probe",
            cancel: async () => ({
              status: "requested",
              reason: "cancellation_requested",
              cancellationRequested: true,
              processTerminationObserved: false,
            }),
            start: (input) => {
              if (scenario === "start_blocked")
                return {
                  kind: "isolation_probe",
                  status: "blocked",
                  reason: "fixture_start_blocked",
                  completion: null,
                };
              let completion: CompletionResult<"isolation_probe">;
              try {
                const target = fixture.target();
                input.callbacks?.onCommandSubmitting?.(
                  scenario === "purpose" ? "foreign" : "create_isolation_probe",
                  scenario === "retention"
                    ? { ...target, unreceiptedAbsence: "observe" }
                    : target,
                );
                if (scenario.startsWith("not_issued")) {
                  const [planned] = fixture.planned.snapshot.resources;
                  assert.ok(planned);
                  const unissued = outcome(false);
                  switch (scenario) {
                    case "not_issued_creation_attempted":
                      created++;
                      completion = { ...unissued, creationAttempted: true };
                      break;
                    case "not_issued_snapshot_missing":
                      completion = { ...unissued, resourceSnapshot: null };
                      break;
                    case "not_issued_multiple_resources":
                    case "not_issued_wrong_resource": {
                      const other = {
                        ...planned,
                        key: "other",
                        identity: {
                          ...planned.identity,
                          name: "crdd-fixture-other",
                        },
                      };
                      completion = {
                        ...unissued,
                        resourceSnapshot: {
                          resources:
                            scenario === "not_issued_wrong_resource"
                              ? [other]
                              : [planned, other],
                        },
                      };
                      break;
                    }
                    case "not_issued_request_unknown":
                      completion = {
                        ...unissued,
                        resourceSnapshot: {
                          resources: [{ ...planned, request: "unknown" }],
                        },
                      };
                      break;
                    case "not_issued_id_present":
                      completion = {
                        ...unissued,
                        resourceSnapshot: {
                          resources: [
                            {
                              ...planned,
                              identity: { ...planned.identity, dockerId: id },
                            },
                          ],
                        },
                      };
                      break;
                    case "not_issued_process_unknown":
                      completion = {
                        ...unissued,
                        processCompletionConfirmed: false,
                      };
                      break;
                    case "not_issued_cleanup_unknown":
                      completion = { ...unissued, cleanupConfirmed: false };
                      break;
                    default:
                      completion = unissued;
                  }
                } else {
                  created++;
                  if (scenario === "unknown")
                    completion = {
                      ...outcome(true),
                      containerId: null,
                      resourceSnapshot: null,
                    };
                  else {
                    input.callbacks?.onResourceCreated?.(
                      scenario === "receipt_id" ? "b".repeat(64) : id,
                      fixture.target(issued),
                    );
                    executed++;
                    completion = outcome(true, issued);
                  }
                }
              } catch {
                completion = outcome(
                  created > 0,
                  created ? issued : fixture.planned.snapshot,
                );
              }
              return {
                kind: "isolation_probe",
                status: "started",
                completion: Promise.resolve(completion),
              };
            },
          },
    );
    assert.equal(
      created,
      [
        "normal",
        "receipt",
        "receipt_id",
        "unknown",
        "host",
        "not_issued_creation_attempted",
      ].includes(scenario)
        ? 1
        : 0,
      scenario,
    );
    assert.equal(
      executed,
      ["normal", "host"].includes(scenario) ? 1 : 0,
      scenario,
    );
    assert.equal(result.status, "blocked");
    const closed = [
      "normal",
      "submission",
      "purpose",
      "retention",
      "not_issued",
      "start_blocked",
      "factory",
    ].includes(scenario);
    assert.equal(result.hostCleanupCompleted, closed, scenario);
    assert.equal(
      result.recoveryId,
      closed ? null : "host-operation.OP-123456",
      scenario,
    );
    assert.equal(
      result.fakeProviderLifecycle.diagnosticDockerContainerEffectIssued,
      created > 0,
    );
    if (scenario === "submission")
      assert.deepEqual(fixture.events, ["submission", "host"]);
    if (scenario === "receipt")
      assert.deepEqual(fixture.events, ["submission", "receipt"]);
    if (scenario === "receipt_id" || scenario === "unknown")
      assert.deepEqual(fixture.events, ["submission"]);
    if (scenario === "not_issued")
      assert.deepEqual(fixture.events, ["submission", "not_issued", "host"]);
    if (scenario.startsWith("not_issued_")) {
      assert.deepEqual(fixture.events, ["submission"], scenario);
      assert.equal(result.retainOperationDirectories, true, scenario);
      assert.equal(
        fixture.book()?.checkpoints[0]?.submission,
        "intent_saved",
        scenario,
      );
    }
    if (scenario === "normal" || scenario === "host")
      assert.deepEqual(fixture.events, [
        "submission",
        "receipt",
        "cleanup",
        "host",
      ]);
  }
});

/**
 * 開始前に失敗した理由から、公開してよい固定理由だけを返す。
 * @trace ERB-IT-004
 * @oracle 継承値・getter・任意の理由を外に出さず、Hostだけを終了する。
 */
test("Probeの開始前失敗は固定理由だけを公開しgetterを評価しない", async () => {
  const known = "docker_probe_receipt_mismatch";
  const unknown = "docker_isolation_probe_failed";
  let getterCalls = 0;
  for (const [error, reason] of [
    [new Error(known), known],
    [{ message: known }, known],
    [Object.create({ message: known }), unknown],
    [
      {
        get message() {
          getterCalls++;
          return known;
        },
      },
      unknown,
    ],
    [{ message: 42 }, unknown],
    [new Error("private failure"), unknown],
  ] as const) {
    const fixture = await createProbeExecutionFixture();
    const result = await fixture.run(() => {
      throw error;
    });
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, reason);
    assert.equal(result.recoveryId, null);
    assert.equal(
      result.fakeProviderLifecycle.diagnosticDockerContainerEffectIssued,
      false,
    );
    assert.deepEqual(fixture.events, ["host"]);
  }
  assert.equal(getterCalls, 0);
});

/**
 * 取消要求を同じExecutorへ配送し、completion前にHost回収・結果返却しない。
 * @responsibility Listener解放と終了待機を要求受理とは区別する。
 * @trace ERB-IT-004
 * @precondition 各実行は独立したAbortControllerと未完了Promiseを持つ。
 * @stimulus 実行中取消、開始中の同期取消、完了後の追加Abort、開始前取消・開始拒否を与える。
 * @observation cancel回数、Promise完了、Host清掃順。
 * @oracle 完了まで待機し、終了後のAbortから取消を追加配送しない。
 * @cleanup 全Promiseを解決しListener解除を追加Abortで確認する。
 * @boundary 実共通観測と有限Executor。実Process／Dockerは使用しない。
 */
test("Probe取消は元Executorの完了を待ち終了後のListenerを解放する", async () => {
  for (const scenario of [
    "running",
    "during_start",
    "before_submission",
    "before_start",
    "start_refused",
    "cancel_throw",
    "cancel_reject",
    "rejected_signal",
    "rejected_no_signal",
  ]) {
    const fixture = await createProbeExecutionFixture();
    const controller = new AbortController();
    if (scenario === "before_start") controller.abort();
    let finish: (value: CompletionResult<"isolation_probe">) => void = () =>
      assert.fail("試験用の完了通知が初期化されていない");
    let reject: (error: unknown) => void = () =>
      assert.fail("試験用の失敗通知が初期化されていない");
    const completion = new Promise<CompletionResult<"isolation_probe">>(
      (resolve, rejectCompletion) => {
        finish = resolve;
        reject = rejectCompletion;
      },
    );
    let cancelled = 0,
      returned = false;
    const running = fixture
      .run(
        () => ({
          kind: "isolation_probe",
          cancel: () => {
            cancelled++;
            if (scenario === "cancel_throw")
              throw Error("fixture_cancel_threw");
            if (scenario === "cancel_reject")
              return Promise.reject(Error("fixture_cancel_rejected"));
            return Promise.resolve({
              status: "requested",
              reason: "cancellation_requested",
              cancellationRequested: true,
              processTerminationObserved: false,
            });
          },
          start: (input) => {
            assert.equal(Object.hasOwn(input, "signal"), false);
            if (scenario === "start_refused")
              return {
                kind: "isolation_probe",
                status: "blocked",
                reason: "fixture_start_refused",
                completion: null,
              };
            if (scenario === "before_submission") controller.abort();
            input.callbacks?.onCommandSubmitting?.(
              "create_isolation_probe",
              fixture.target(),
            );
            if (scenario === "during_start") controller.abort();
            return { kind: "isolation_probe", status: "started", completion };
          },
        }),
        scenario === "rejected_no_signal" ? undefined : controller.signal,
      )
      .then((result) => {
        returned = true;
        return result;
      });
    const started = ![
      "start_refused",
      "before_start",
      "before_submission",
    ].includes(scenario);
    const cancellationExpected = [
      "running",
      "during_start",
      "cancel_throw",
      "cancel_reject",
    ].includes(scenario);
    let deliverFailure = false;
    try {
      if (["running", "cancel_throw", "cancel_reject"].includes(scenario)) {
        assert.equal(getEventListeners(controller.signal, "abort").length, 1);
        controller.abort();
      }
      await timers.setImmediate();
      assert.equal(cancelled, cancellationExpected ? 1 : 0, scenario);
      if (started) {
        assert.equal(returned, false, scenario);
        assert.equal(fixture.events.includes("host"), false, scenario);
      }
      deliverFailure = scenario.startsWith("rejected_");
    } finally {
      if (deliverFailure) reject(Error("docker_probe_cleanup_failed"));
      else
        finish({
          kind: "isolation_probe",
          status: "cancelled",
          reason: "fixture_cancelled",
          creationAttempted: false,
          containerId: null,
          facts: null,
          resourceSnapshot: fixture.planned.snapshot,
          processCompletionConfirmed: true,
          cleanupConfirmed: true,
          cancelled: true,
        });
      await running.catch(() => undefined);
    }
    const result = await running;
    assert.equal(result.status, "blocked");
    assert.equal(
      result.hostCleanupCompleted,
      !scenario.startsWith("rejected_"),
    );
    if (scenario.startsWith("rejected_")) {
      assert.equal(result.reason, "docker_probe_cleanup_failed");
      assert.equal(result.recoveryId, "host-operation.OP-123456");
    }
    if (scenario === "before_start" || scenario === "before_submission")
      assert.deepEqual(fixture.events, ["host"]);
    controller.signal.dispatchEvent(new Event("abort"));
    assert.equal(cancelled, cancellationExpected ? 1 : 0);
    assert.equal(getEventListeners(controller.signal, "abort").length, 0);
  }
});
