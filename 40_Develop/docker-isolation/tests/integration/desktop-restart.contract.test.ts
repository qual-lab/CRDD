/**
 * 公式Desktop運用の受付・通知・取消・解放を実Machineで検証する。
 * @responsibility 保存拒否と技術的な完了・回収を分離する。
 * @trace ERB-IT-014
 * @level IT
 * @scope 一操作。実Docker・Native・外部AIなし。
 * @boundary 再起動入口→実Machine→有限CLI代役。
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  restartDesktopForVerification,
  type RestartInput,
  type DockerEnvironmentRestartEvent,
} from "../../src/docker-desktop/restart.ts";
import { createDockerRestartMachineForVerification } from "../../src/docker-desktop/restart-state.ts";
import type { DesktopOperations } from "../../src/docker-desktop/types.ts";

function fixture(change = "") {
  const calls: string[] = [];
  const events: DockerEnvironmentRestartEvent[] = [];
  const controller = new AbortController();
  let stopped = false,
    closed = false,
    engine: "ready" | "known_unavailable" = "ready";
  const desktop: DesktopOperations = {
    verify: () => !closed,
    async command(action) {
      calls.push(action);
      if (action === "stop") {
        stopped = true;
        engine = "known_unavailable";
      }
      if (action === "start") engine = "ready";
      return {
        issued: true,
        completed: true,
        cleanupConfirmed: true,
        status: stopped ? "stopped" : "running",
      };
    },
    async close() {
      calls.push("close");
      closed = true;
      return change !== "close";
    },
  };
  const input: RestartInput = {
    requestId: "a".repeat(64),
    signal: controller.signal,
    verifyBoundary: () => change !== "boundary",
    onRequesting() {
      calls.push("intent");
      if (change === "intent") throw Error("fixture");
    },
    onEvent(event) {
      events.push(event);
      if (change === "notification") throw Error("fixture");
    },
  };
  const dependencies: Parameters<typeof restartDesktopForVerification>[1] = {
    platform: "win32",
    async acquire() {
      calls.push("acquire");
      return {
        operations: change === "unavailable" ? null : desktop,
        cleanupConfirmed: true,
      };
    },
    createMachine(operations, boundary, signal, accepted, attempted) {
      return createDockerRestartMachineForVerification({
        desktop: operations,
        boundary,
        signal,
        ...(accepted ? { onRequestAccepted: accepted } : {}),
        ...(attempted ? { onRequestAttempted: attempted } : {}),
        observeEngine: () => engine,
        observeBackend: () => (stopped ? "stopped" : "running"),
        containersAbsent: () => true,
        now: () => 0,
        wait: async () => {},
      });
    },
    now: () => 0,
  };
  return { input, dependencies, calls, events, controller, desktop };
}

test("通知が元Requestを変更しても捕捉済みSignalをCLIへ渡す", async () => {
  const f = fixture();
  const replacement = new AbortController();
  const request = {
    ...f.input,
    onRequesting() {
      request.signal = replacement.signal;
    },
  };
  const acquire = f.dependencies.acquire;
  let received: AbortSignal | null = null;
  const result = await restartDesktopForVerification(request, {
    ...f.dependencies,
    acquire(signal) {
      received = signal;
      return acquire(signal);
    },
  });
  assert.equal(received, f.controller.signal);
  assert.equal(result.status, "completed");
});
test("不正入力はgetter・取得・保存を呼ばず拒否する", async () => {
  const f = fixture();
  let reads = 0;
  const bad = Object.defineProperty({ ...f.input }, "requestId", {
    enumerable: true,
    get() {
      reads++;
      throw Error("getter");
    },
  });
  for (const value of [
    null,
    bad,
    new Proxy(f.input, {}),
    { ...f.input, extra: true },
    { ...f.input, signal: {} },
  ]) {
    const result = await restartDesktopForVerification(
      value as RestartInput,
      f.dependencies,
    );
    assert.equal(result.reason, "docker_restart_input_invalid");
    assert.equal(result.request, "not_issued");
  }
  assert.equal(reads, 0);
  assert.deepEqual(f.calls, []);
});
test("必須intent完了後だけCLIへ進み、解放後に終端を通知する", async () => {
  const f = fixture();
  const result = await restartDesktopForVerification(f.input, f.dependencies);
  assert.equal(result.status, "completed");
  assert.equal(result.cleanupConfirmed, true);
  assert.equal(result.delivery, "confirmed");
  assert.deepEqual(f.calls.slice(0, 2), ["intent", "acquire"]);
  assert.equal(f.calls.at(-1), "close");
  assert.deepEqual(
    f.events.map((x) => x.event),
    ["request_accepted", "settled"],
  );
});
for (const change of [
  "intent",
  "boundary",
  "unavailable",
  "close",
  "notification",
]) {
  test("停止・通知・回収の失敗を混同しない: " + change, async () => {
    const f = fixture(change);
    const result = await restartDesktopForVerification(f.input, f.dependencies);
    assert.equal(result.status, "blocked");
    if (change === "intent" || change === "boundary")
      assert.equal(f.calls.includes("acquire"), false);
    if (change === "unavailable") assert.equal(f.calls.includes("stop"), false);
    if (change === "close") {
      assert.equal(result.cleanupConfirmed, false);
      assert.equal(result.restartCompleted, false);
    }
    if (change === "notification") assert.equal(result.delivery, "unknown");
  });
}
test("開始前取消はintent・取得とも発行しない", async () => {
  const f = fixture();
  f.controller.abort();
  const result = await restartDesktopForVerification(f.input, f.dependencies);
  assert.equal(result.status, "blocked");
  assert.deepEqual(f.calls, []);
});
test("取得待機中取消は遅延取得した資源を解放するまで返さない", async () => {
  const f = fixture();
  let resolve:
    | ((value: Awaited<ReturnType<typeof f.dependencies.acquire>>) => void)
    | null = null;
  const acquired = new Promise<
    Awaited<ReturnType<typeof f.dependencies.acquire>>
  >((r) => {
    resolve = r;
  });
  const output = restartDesktopForVerification(f.input, {
    ...f.dependencies,
    acquire: () => acquired,
  });
  f.controller.abort();
  const fulfill = resolve as unknown as (
    value: Awaited<ReturnType<typeof f.dependencies.acquire>>,
  ) => void;
  fulfill({ operations: f.desktop, cleanupConfirmed: true });
  const result = await output;
  assert.equal(result.restartCompleted, false);
  assert.deepEqual(f.calls, ["intent", "close"]);
});
test("不正な非同期保存通知を成功・未処理Rejectにしない", async () => {
  const f = fixture();
  const result = await restartDesktopForVerification(
    {
      ...f.input,
      onRequesting: () => Promise.reject(Error("fixture")),
    } as unknown as RestartInput,
    f.dependencies,
  );
  assert.equal(result.status, "blocked");
  assert.equal(f.calls.includes("acquire"), false);
  await new Promise((r) => setImmediate(r));
});
test("取得途中清掃不明を未取得の成功清掃に変換しない", async () => {
  const f = fixture();
  for (const operations of [null, f.desktop]) {
    const result = await restartDesktopForVerification(f.input, {
      ...f.dependencies,
      acquire: async () => ({ operations, cleanupConfirmed: false }),
    });
    assert.equal(result.cleanupConfirmed, false);
    assert.equal(result.cleanupFailure, "docker_restart_cleanup_unconfirmed");
    assert.equal(f.calls.includes("stop"), false);
  }
});

test("取得例外の清掃を未取得成功へ補完しない", async () => {
  const f = fixture();
  const result = await restartDesktopForVerification(f.input, {
    ...f.dependencies,
    acquire: async () => {
      throw Error("acquisition unknown");
    },
  });
  assert.equal(result.cleanupConfirmed, false);
  assert.equal(f.calls.includes("stop"), false);
});

/**
 * 上位の保存通知の失敗とDesktop・Machineの固定故障を、同じ公開結果と通知列で再現する。
 * @responsibility Coordinatorの組立て試験から移管した、実Machine結合時の結果field・通知・操作順を確認する。
 * @trace ERB-IT-014
 * @precondition 実driverと実Machineに、Desktop操作とEngine／WSL観測の代役を接続する。
 * @stimulus 要求前通知・受付通知・終端通知の拒否、停止未確認、停止後取消、起動前status不明、Desktop回収不明を一つずつ与える。
 * @observation 公開結果、通知列（受付・終端と要求状態）、操作順と境界確認の値。
 * @oracle 各故障の公開結果と通知列が固定値に一致する。CoordinatorのDocker再起動組立て試験は同じ固定値を代役として使う。
 * @cleanup 合成Sessionだけ。実Docker・Native・外部AIなし。
 * @boundary ERB-IT-014=Related 2 Blocks: 再起動入口→実Machine→Desktop代役。
 */
function outcomeFixture(fault: string) {
  const calls: string[] = [];
  const events: unknown[] = [];
  const controller = new AbortController();
  let running = true,
    ready = true,
    statusReads = 0,
    refused = false;
  const desktop: DesktopOperations = {
    verify: () => true,
    async command(action) {
      if (action === "status")
        return {
          issued: true,
          completed: true,
          cleanupConfirmed: true,
          status:
            fault === "start_guard" && ++statusReads === 3
              ? "unknown"
              : running
                ? "running"
                : "stopped",
        };
      calls.push(action);
      if (action === "stop") {
        if (fault === "stop_unknown")
          return {
            issued: true,
            completed: false,
            cleanupConfirmed: true,
            status: "unknown",
          };
        running = false;
        ready = false;
        if (fault === "cancel_after_stop") controller.abort();
      } else {
        running = true;
        ready = true;
      }
      return {
        issued: true,
        completed: true,
        cleanupConfirmed: true,
        status: "unknown",
      };
    },
    async close() {
      calls.push("desktop_close");
      return fault !== "cleanup_unknown";
    },
  };
  const input: RestartInput = {
    requestId: "a".repeat(64),
    signal: controller.signal,
    verifyBoundary: () => !refused,
    onRequesting() {
      calls.push("intent");
      if (fault === "intent" || fault === "intent_and_settled") {
        refused = true;
        throw Error("fixture");
      }
    },
    onEvent(event) {
      events.push(
        event.event === "request_accepted"
          ? [event.event, event.request]
          : [event.event, event.observation.request],
      );
      calls.push(event.event);
      if (
        (fault === "accepted" && event.event === "request_accepted") ||
        (["settled", "intent_and_settled"].includes(fault) &&
          event.event === "settled")
      ) {
        refused = true;
        throw Error("fixture");
      }
    },
  };
  const dependencies: Parameters<typeof restartDesktopForVerification>[1] = {
    platform: "win32",
    async acquire() {
      calls.push("acquire");
      return { operations: desktop, cleanupConfirmed: true };
    },
    createMachine(operations, boundary, signal, accepted, attempted) {
      return createDockerRestartMachineForVerification({
        desktop: operations,
        boundary,
        signal,
        ...(accepted ? { onRequestAccepted: accepted } : {}),
        ...(attempted ? { onRequestAttempted: attempted } : {}),
        observeBackend: () => (running ? "running" : "stopped"),
        observeEngine: () => (ready ? "ready" : "known_unavailable"),
        containersAbsent: () => true,
        now: () => 0,
        wait: async () => {
          throw new Error("unexpected wait");
        },
      });
    },
    now: () => 0,
  };
  return { input, dependencies, calls, events };
}

const SETTLED = Object.freeze({
  status: "completed",
  reason: "docker_restart_settled",
  request: "confirmed",
  primaryFailure: null,
  stopFailure: null,
  startFailure: null,
  cleanupFailure: null,
  cleanupConfirmed: true,
  restartCompleted: true,
  effectOutcomeUnknown: false,
  startupElapsedMs: 0,
});
const RECORD_REFUSED = Object.freeze({
  status: "blocked",
  reason: "docker_restart_record_unconfirmed",
  request: "not_issued",
  primaryFailure: "docker_restart_record_unconfirmed",
  stopFailure: null,
  startFailure: null,
  cleanupFailure: null,
  cleanupConfirmed: true,
  restartCompleted: false,
  effectOutcomeUnknown: false,
  startupElapsedMs: null,
});
const FULL_SEQUENCE = [
  "intent",
  "acquire",
  "stop",
  "request_accepted",
  "start",
  "desktop_close",
  "settled",
];
const OUTCOMES: Readonly<
  Record<
    string,
    {
      result: Record<string, unknown>;
      delivery: "confirmed" | "unknown";
      events: unknown[];
      calls: string[];
    }
  >
> = {
  normal: {
    result: SETTLED,
    delivery: "confirmed",
    events: [
      ["request_accepted", "issued"],
      ["settled", "confirmed"],
    ],
    calls: FULL_SEQUENCE,
  },
  intent: {
    result: RECORD_REFUSED,
    delivery: "confirmed",
    events: [["settled", "not_issued"]],
    calls: ["intent", "settled"],
  },
  intent_and_settled: {
    result: RECORD_REFUSED,
    delivery: "unknown",
    events: [["settled", "not_issued"]],
    calls: ["intent", "settled"],
  },
  accepted: {
    result: {
      status: "blocked",
      reason: "docker_restart_notification_unconfirmed",
      request: "issued",
      primaryFailure: null,
      stopFailure: "boundary_unconfirmed",
      startFailure: null,
      cleanupFailure: null,
      cleanupConfirmed: true,
      restartCompleted: false,
      effectOutcomeUnknown: true,
      startupElapsedMs: null,
    },
    delivery: "unknown",
    events: [["request_accepted", "issued"]],
    calls: ["intent", "acquire", "stop", "request_accepted", "desktop_close"],
  },
  settled: {
    result: SETTLED,
    delivery: "unknown",
    events: [
      ["request_accepted", "issued"],
      ["settled", "confirmed"],
    ],
    calls: FULL_SEQUENCE,
  },
  stop_unknown: {
    result: {
      status: "blocked",
      reason: "docker_restart_stop_unconfirmed",
      request: "unknown",
      primaryFailure: "docker_restart_stop_unconfirmed",
      stopFailure: "stop_request_unconfirmed",
      startFailure: null,
      cleanupFailure: null,
      cleanupConfirmed: true,
      restartCompleted: false,
      effectOutcomeUnknown: true,
      startupElapsedMs: null,
    },
    delivery: "confirmed",
    events: [["settled", "unknown"]],
    calls: ["intent", "acquire", "stop", "desktop_close", "settled"],
  },
  cleanup_unknown: {
    result: {
      ...SETTLED,
      status: "blocked",
      reason: "docker_restart_cleanup_unconfirmed",
      cleanupFailure: "docker_restart_cleanup_unconfirmed",
      cleanupConfirmed: false,
      restartCompleted: false,
    },
    delivery: "confirmed",
    events: [
      ["request_accepted", "issued"],
      ["settled", "confirmed"],
    ],
    calls: FULL_SEQUENCE,
  },
  cancel_after_stop: {
    result: {
      status: "blocked",
      reason: "docker_restart_cancelled",
      request: "issued",
      primaryFailure: "docker_restart_cancelled",
      stopFailure: "boundary_unconfirmed",
      startFailure: null,
      cleanupFailure: null,
      cleanupConfirmed: true,
      restartCompleted: false,
      effectOutcomeUnknown: true,
      startupElapsedMs: null,
    },
    delivery: "confirmed",
    events: [
      ["request_accepted", "issued"],
      ["settled", "issued"],
    ],
    calls: [
      "intent",
      "acquire",
      "stop",
      "desktop_close",
      "request_accepted",
      "settled",
    ],
  },
  start_guard: {
    result: {
      status: "blocked",
      reason: "docker_restart_start_unconfirmed",
      request: "issued",
      primaryFailure: "docker_restart_start_unconfirmed",
      stopFailure: null,
      startFailure: "desktop_status_unconfirmed",
      cleanupFailure: null,
      cleanupConfirmed: true,
      restartCompleted: false,
      effectOutcomeUnknown: false,
      startupElapsedMs: null,
    },
    delivery: "confirmed",
    events: [
      ["request_accepted", "issued"],
      ["settled", "issued"],
    ],
    calls: [
      "intent",
      "acquire",
      "stop",
      "request_accepted",
      "desktop_close",
      "settled",
    ],
  },
};

for (const [fault, expected] of Object.entries(OUTCOMES)) {
  test(`実Machine結合の公開結果と通知列を固定する: ${fault}`, async () => {
    const f = outcomeFixture(fault);
    const result = await restartDesktopForVerification(f.input, f.dependencies);
    assert.deepEqual(result, {
      requestId: "a".repeat(64),
      ...expected.result,
      delivery: expected.delivery,
    });
    assert.deepEqual(f.events, expected.events);
    assert.deepEqual(f.calls, expected.calls);
  });
}
