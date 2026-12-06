/**
 * 現行の隔離代役が、初期・発行不明・未発行・Receiptを区別する。
 * @packageDocumentation
 * @responsibility 発行済み資源のIDを同じ清掃入力と終了結果まで保持する。
 * @trace ERB-UT-023
 * @level UT
 * @boundary 試験代役の契約。実Process・Docker・外部AI・保存は使用しない。
 */
import assert from "node:assert/strict";
import test from "node:test";
import type {
  IsolationRequest,
  ResourceSnapshot,
} from "@qual-lab/crdd-docker-isolation";
import { attemptPlan } from "../fixtures/attempt-plan.ts";
import { bindIsolationSteps } from "../support/isolation-steps.ts";

/** 発行可否とReceiptの対照を、同じ資源の前後で観測する。 @trace ERB-UT-023 */
test("隔離の有限代役は初期・発行不明・明示未発行・Receiptを区別する", async (t) => {
  const base = attemptPlan().isolationRequest;
  const key = "create_provider";
  const step = base.steps.find((candidate) => candidate.key === key);
  assert.ok(step?.action === "create" && step.resource === key);
  for (const mode of [
    "initial",
    "unknown_start",
    "unknown_wait",
    "not_issued",
    "receipt",
  ] as const) {
    await t.test(mode, async () => {
      const unknown = mode === "unknown_start" || mode === "unknown_wait";
      const request: IsolationRequest = {
        ...base,
        steps: mode === "initial" ? [] : [step],
      };
      const dockerId = "a".repeat(64);
      let submitted!: () => void;
      let continueAfterNotice!: () => void;
      const submission = new Promise<void>((resolve) => {
        submitted = resolve;
      });
      const noticeGate = new Promise<void>((resolve) => {
        continueAfterNotice = resolve;
      });
      const cleanupInputs: ResourceSnapshot[] = [];
      const receipts: ResourceSnapshot[] = [];
      let starts = 0;
      let notIssued = 0;
      let terminations = 0;
      const isolation = bindIsolationSteps({
        start: (actual) => {
          assert.strictEqual(actual, step);
          starts++;
          if (mode === "unknown_start") throw Error("fixture_start_unknown");
          return {
            wait: async () => {
              if (mode === "unknown_wait")
                throw Error("fixture_response_unknown");
              return {
                status: 0,
                signal: null,
                stdout: dockerId,
                stderr: "",
                outputExceeded: false,
              };
            },
            terminateAndWait: async () => {
              terminations++;
              throw Error("fixture_termination_unknown");
            },
          };
        },
        cleanup: (snapshot, terminated) => {
          cleanupInputs.push(snapshot);
          assert.equal(terminated, mode !== "unknown_wait");
          return {
            confirmed: !unknown,
            configCleanupConfirmed: true,
            observations: snapshot.resources.map(({ key, request }) => ({
              key,
              observation:
                request === "issued"
                  ? "absent"
                  : request === "unknown"
                    ? "unknown"
                    : "not_requested",
            })),
          };
        },
      });
      const prepared = isolation.prepareIsolation(request);
      assert.ok(prepared);
      assert.ok(
        prepared.resources.resources.every(
          ({ request }) => request === "not_issued",
        ),
      );
      const started = isolation.executeIsolation(prepared, {
        onSubmitting: async () => {
          if (mode !== "not_issued") return;
          submitted();
          await noticeGate;
        },
        onNotIssued: (actual) => {
          assert.strictEqual(actual, step);
          notIssued++;
        },
        onCreated: (actual, snapshot) => {
          assert.strictEqual(actual, step);
          receipts.push(snapshot);
        },
      });
      if (mode === "not_issued") {
        await submission;
        try {
          assert.equal((await started.cancel()).cancellationRequested, true);
        } finally {
          continueAfterNotice();
        }
      }
      const result = await started.completion;
      assert.equal(starts, unknown || mode === "receipt" ? 1 : 0);
      assert.equal(terminations, mode === "unknown_wait" ? 1 : 0);
      assert.equal(notIssued, mode === "not_issued" ? 1 : 0);
      assert.equal(receipts.length, mode === "receipt" ? 1 : 0);
      assert.equal(cleanupInputs.length, 1);
      if (unknown) {
        assert.equal(
          result.failure?.commandHandleObtained,
          mode === "unknown_wait",
        );
        assert.equal(result.failure?.responseObserved, false);
        assert.equal(result.cleanup.confirmed, false);
        if (mode === "unknown_wait")
          assert.equal(result.processTerminationConfirmed, false);
      } else assert.equal(result.failure, null);
      for (const snapshot of [
        ...receipts,
        ...cleanupInputs,
        result.resources,
      ]) {
        const resource = snapshot.resources.find((entry) => entry.key === key);
        assert.ok(resource);
        assert.equal(
          resource.request,
          mode === "receipt" ? "issued" : unknown ? "unknown" : "not_issued",
        );
        assert.equal(
          resource.identity.dockerId,
          mode === "receipt" ? dockerId : null,
        );
      }
    });
  }
});

/** 取消が先でも、発行済みの作成が返したReceiptは消えない。 @trace ERB-UT-023 */
test("作成中の取消でも元の資源IDを清掃へ渡し、次の要求は発行しない", async () => {
  const base = attemptPlan().isolationRequest;
  const key = "create_provider";
  const first = base.steps.find((candidate) => candidate.key === key);
  assert.ok(first?.action === "create" && first.resource === key);
  const next = { ...first, key: "create_proxy", resource: "create_proxy" };
  const expectedId = "a".repeat(64);
  let waitEntered!: () => void;
  let respond!: () => void;
  const waiting = new Promise<void>((resolve) => {
    waitEntered = resolve;
  });
  const response = new Promise<void>((resolve) => {
    respond = resolve;
  });
  const events: string[] = [];
  const assertReceipt = (snapshot: ResourceSnapshot) => {
    const item = snapshot.resources.find((entry) => entry.key === key);
    assert.equal(item?.request, "issued");
    assert.equal(item?.identity.dockerId, expectedId);
  };
  const isolation = bindIsolationSteps({
    start: (step) => {
      assert.strictEqual(step, first);
      events.push("start");
      return {
        wait: async () => {
          events.push("wait");
          waitEntered();
          await response;
          return {
            status: 0,
            signal: null,
            stdout: expectedId,
            stderr: "",
            outputExceeded: false,
          };
        },
        terminateAndWait: async () => {
          events.push("terminate");
          respond();
          return true;
        },
      };
    },
    cleanup: (snapshot, terminated) => {
      assert.equal(terminated, true);
      assertReceipt(snapshot);
      events.push("cleanup");
      return {
        confirmed: true,
        configCleanupConfirmed: true,
        observations: [{ key, observation: "absent" }],
      };
    },
  });
  const prepared = isolation.prepareIsolation({
    ...base,
    steps: [first, next],
  });
  assert.ok(prepared);
  const executing = isolation.executeIsolation(prepared, {
    onCreated: (step, snapshot) => {
      assert.strictEqual(step, first);
      assertReceipt(snapshot);
      events.push("receipt");
    },
    onCompleted: () => assert.fail("取消後に処理を進めない"),
  });
  await waiting;
  assert.deepEqual(await executing.cancel(), {
    cancellationRequested: true,
    processTerminationObserved: true,
  });
  const result = await executing.completion;
  assert.equal(result.failure, null);
  assert.equal(result.cancellationRequested, true);
  assertReceipt(result.resources);
  assert.deepEqual(events, [
    "start",
    "wait",
    "terminate",
    "receipt",
    "cleanup",
  ]);
});
