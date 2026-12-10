/**
 * 共有実行の受付切断と実行中の失効を分離する。
 * @responsibility 監視が元の要求・実行・外部観測を終了まで結び付けることを確認する。
 * @trace RFD-UT-032
 * @level UT
 * @boundary 同一ProcessのSignalと有限な外部照会。実Gitホスト・Providerは使わない。
 */
import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import test from "node:test";
import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import {
  createSharedExecutionScope,
  type SharedExecutionWatch,
} from "../../src/service/attempt.ts";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

function fixture(overrides: Partial<SharedExecutionWatch> = {}) {
  const request = new AbortController();
  const cancellation = new AbortController();
  const host = new AbortController();
  let revoked = 0;
  const watch = {
    // この試験はAccess Managementの通知を購読するだけで、RootでI/Oしない。
    accessRoot: Object.freeze({}) as FilesystemStoreRoot,
    observe: () => "current" as const,
    refresh: async () => "current" as const,
    revocationSignal: host.signal,
    ...overrides,
  };
  const scope = createSharedExecutionScope(
    watch,
    request.signal,
    cancellation.signal,
    () => {
      revoked++;
    },
  );
  return {
    request,
    cancellation,
    host,
    scope,
    watch,
    revocations: () => revoked,
  };
}

test("最初のTask許可前の切断は引き継がず、監視開始や外部照会にも進まない", async () => {
  let checks = 0;
  const { request, host, scope } = fixture({
    refresh: async () => {
      checks++;
      return "current";
    },
  });
  try {
    assert.equal(scope.detachRequest(), false);
    request.abort();
    assert.equal(scope.admissionSignal?.aborted, true);
    assert.equal(scope.signal.aborted, true);
    assert.equal(scope.startWatching(), false);
    assert.equal(await scope.refresh(), "unavailable");
    assert.equal(checks, 0);
  } finally {
    await scope.close();
  }
  assert.deepEqual(getEventListeners(request.signal, "abort"), []);
  assert.deepEqual(getEventListeners(host.signal, "abort"), []);
});

test("引継ぎ後の通信切断は無視し、連携失効と明示取消だけを実行へ届ける", async () => {
  for (const stop of ["host", "cancellation"] as const) {
    const { request, host, cancellation, scope, revocations } = fixture();
    try {
      assert.equal(scope.startWatching(), true);
      assert.equal(scope.startWatching(), true);
      assert.equal(getEventListeners(host.signal, "abort").length, 1);
      assert.equal(scope.detachRequest(), true);
      request.abort();
      assert.equal(scope.admissionSignal?.aborted, false);
      assert.equal(scope.signal.aborted, false);
      (stop === "host" ? host : cancellation).abort();
      assert.equal(scope.signal.aborted, true);
      if (stop === "host") scope.stopOnRevocation("target_changed");
      assert.equal(revocations(), stop === "host" ? 1 : 0);
    } finally {
      await scope.close();
    }
    assert.deepEqual(getEventListeners(request.signal, "abort"), []);
    assert.deepEqual(getEventListeners(host.signal, "abort"), []);
  }
});

test("同じ外部照会に合流し、終了後は発行せず元の待機が終わるまで待つ", async () => {
  let finish!: (status: "unavailable") => void;
  let checks = 0;
  let observed: AbortSignal | undefined;
  const { host, scope, revocations } = fixture({
    refresh: (signal) => {
      observed = signal;
      checks++;
      return new Promise<"unavailable">((resolve) => {
        finish = resolve;
      });
    },
  });
  assert.equal(scope.startWatching(), true);
  const checking = scope.refresh();
  assert.equal(scope.refresh(), checking);
  await Promise.resolve();
  scope.stopOnRevocation("unavailable");
  assert.equal(scope.signal.aborted, false);
  const closing = scope.close();
  assert.equal(scope.close(), closing);
  assert.equal(observed?.aborted, true);
  assert.deepEqual(getEventListeners(host.signal, "abort"), []);
  let closed = false;
  const completion = closing.then(() => {
    closed = true;
  });
  assert.equal(await scope.refresh(), "unavailable");
  assert.equal(closed, false);
  assert.equal(checks, 1);
  finish("unavailable");
  await completion;
  assert.equal(closed, true);
  assert.equal(revocations(), 0);
});

test("停止時の定期権限照会は未発行と発行済み、失効と観測不能を区別する", async (t) => {
  for (const mode of [
    "current",
    "revoked",
    "unavailable",
    "unissued",
  ] as const) {
    await t.test(mode, async (child) => {
      const outcome = mode === "unissued" ? "current" : mode;
      let poll: (() => void) | undefined;
      const schedule = globalThis.setInterval;
      const timer = child.mock.method(
        globalThis,
        "setInterval",
        (callback: () => void) => {
          poll = callback;
          return schedule(callback, 60_000);
        },
      );
      const observed = deferred<AbortSignal>();
      const finish = deferred<typeof outcome>();
      let checks = 0;
      const { scope, cancellation, revocations } = fixture({
        refresh: async (signal) => {
          checks++;
          if (checks === 1) return "current";
          observed.resolve(signal);
          return finish.promise;
        },
      });
      try {
        assert.equal(scope.startWatching(), true);
        assert.equal(await scope.refresh(), "current");
        assert.ok(poll);
        poll();
        const joined = scope.refresh();
        if (mode === "unissued") {
          cancellation.abort();
          assert.equal(await joined, "unavailable");
          assert.equal(checks, 1);
          assert.equal(scope.permissionIsCurrent(), true);
          return;
        }
        const permissionSignal = await observed.promise;
        cancellation.abort();
        assert.equal(scope.signal.aborted, true);
        assert.equal(permissionSignal.aborted, false);
        assert.equal(scope.permissionIsCurrent(), true);
        poll();
        assert.equal(checks, 2);
        finish.resolve(outcome);
        assert.equal(await joined, outcome);
        assert.equal(scope.permissionIsCurrent(), outcome === "current");
        assert.equal(revocations(), outcome === "revoked" ? 1 : 0);
      } finally {
        finish.resolve(outcome);
        await scope.close();
        timer.mock.restore();
      }
    });
  }
});

test("開始後の照会先は呼出し側の入れ替えを追わず、閉鎖後には新たな照会を始めない", async () => {
  let original = 0;
  let replacement = 0;
  const { scope, host, watch } = fixture({
    refresh: async () => {
      original++;
      return "current";
    },
  });
  const otherHost = new AbortController();
  watch.revocationSignal = otherHost.signal;
  watch.refresh = async () => {
    replacement++;
    return "current";
  };
  try {
    assert.equal(scope.startWatching(), true);
    otherHost.abort();
    assert.equal(scope.signal.aborted, false);
    assert.equal(await scope.refresh(), "current");
    const queued = scope.refresh();
    const closing = scope.close();
    assert.equal(await queued, "unavailable");
    await closing;
    assert.equal(original, 1);
    assert.equal(replacement, 0);
  } finally {
    await scope.close();
  }
  assert.deepEqual(getEventListeners(host.signal, "abort"), []);
});
