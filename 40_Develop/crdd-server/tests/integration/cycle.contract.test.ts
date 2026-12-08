/**
 * 保存整理の周期・現在性・終了を、外部処置なしで検証する。
 * @packageDocumentation
 * @responsibility Serverの巡回Ownerを検証し、削除判定そのものは実行モデルの試験に委ねる。
 * @trace PRL-IT-013
 * @level IT
 * @scope 対象選定、時刻、処置と終了の各接続。Repositoryや実行環境は開かない。
 * @boundary 本番の見回りサービスと合成の時刻・登録・整理通知。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { waitForWorkTimer } from "@qual-lab/crdd-execution-model";
import { startWorkCycle } from "../../src/service/cycle.ts";

type Retire = NonNullable<Parameters<typeof startWorkCycle>[1]["retire"]>;
type Target = Parameters<Retire>[0];

function completed(): Awaited<ReturnType<Retire>> {
  return { status: "completed", retired: 0, unresolvedLocks: [] };
}

function syntheticTarget(id: string, isCurrent = () => true): Target {
  return { directory: `synthetic-repository-${id}`, binding: id, isCurrent };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((ok) => {
    resolve = ok;
  });
  return { promise, resolve };
}

test("整理は開始時に巡回し、前回が終わってから既定の1分を待つ", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const target = syntheticTarget("first");
  const first = deferred();
  const calls: string[] = [];
  let reads = 0;
  const maintenance = startWorkCycle(
    () => {
      reads++;
      return { targets: [target], isCurrent: () => true };
    },
    {
      async retire({ binding }) {
        calls.push(binding);
        if (calls.length === 1) await first.promise;
        return completed();
      },
    },
  );
  try {
    assert.equal(reads, 0);
    t.mock.timers.tick(0);
    assert.deepEqual(calls, ["first"]);
    t.mock.timers.tick(120_000);
    await waitForWorkTimer("next_turn");
    assert.equal(reads, 1);
    assert.deepEqual(calls, ["first"]);

    first.resolve();
    await waitForWorkTimer("next_turn");
    t.mock.timers.tick(59_999);
    assert.equal(reads, 1);
    t.mock.timers.tick(1);
    assert.equal(reads, 2);
    assert.deepEqual(calls, ["first", "first"]);
  } finally {
    first.resolve();
    await maintenance.close();
  }
});

test("整理の終了は現在性を直ちに失効させ、元処置を待ち、残る対象も次回も始めない", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const pending = deferred();
  const calls: Target[] = [];
  const currentAtReturn: boolean[] = [];
  let closed = false;
  let reads = 0;
  const maintenance = startWorkCycle(
    () => {
      reads++;
      return {
        targets: [syntheticTarget("first"), syntheticTarget("second")],
        isCurrent: () => true,
      };
    },
    {
      intervalMs: 10,
      async retire(target) {
        calls.push(target);
        await pending.promise;
        currentAtReturn.push(target.isCurrent());
        return completed();
      },
    },
  );
  try {
    t.mock.timers.tick(0);
    assert.equal(calls.length, 1);
    const target = calls[0];
    assert.ok(target);
    assert.equal(target.isCurrent(), true);
    const closing = maintenance.close().then(() => {
      closed = true;
    });
    assert.equal(target.isCurrent(), false);
    t.mock.timers.tick(1_000);
    await waitForWorkTimer("next_turn");
    assert.equal(closed, false);
    assert.equal(calls.length, 1);

    pending.resolve();
    await closing;
    assert.equal(closed, true);
    assert.deepEqual(currentAtReturn, [false]);
    t.mock.timers.tick(1_000);
    await waitForWorkTimer("next_turn");
    assert.equal(reads, 1);
    assert.deepEqual(
      calls.map(({ binding }) => binding),
      ["first"],
    );
  } finally {
    pending.resolve();
    await maintenance.close();
  }
});

test("整理は巡回ごとに現在の登録を読み直し、巡回中に失効した登録を引き継がない", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const pending = deferred();
  const calls: Target[] = [];
  let revision = 0;
  let registered = true;
  let reads = 0;
  const maintenance = startWorkCycle(
    () => {
      reads++;
      const captured = revision;
      return {
        targets:
          captured === 0
            ? [
                syntheticTarget("removed", () => registered),
                syntheticTarget("stale"),
              ]
            : [
                syntheticTarget("removed", () => registered),
                syntheticTarget("new"),
              ],
        isCurrent: () => revision === captured,
      };
    },
    {
      intervalMs: 10,
      async retire(target) {
        calls.push(target);
        if (target.binding === "removed") await pending.promise;
        return completed();
      },
    },
  );
  try {
    t.mock.timers.tick(0);
    assert.equal(calls.length, 1);
    const removed = calls[0];
    assert.ok(removed);
    assert.equal(removed.isCurrent(), true);
    registered = false;
    assert.equal(removed.isCurrent(), false);
    revision++;
    pending.resolve();
    await waitForWorkTimer("next_turn");
    assert.deepEqual(
      calls.map(({ binding }) => binding),
      ["removed"],
    );
    t.mock.timers.tick(9);
    assert.equal(reads, 1);
    t.mock.timers.tick(1);
    assert.equal(reads, 2);
    assert.deepEqual(
      calls.map(({ binding }) => binding),
      ["removed", "new"],
    );
  } finally {
    pending.resolve();
    await maintenance.close();
  }
});

test("整理ロックの不明は固定の運用警告だけを出し、別のリポジトリを妨げない", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const warning = t.mock.method(process, "emitWarning", () => {});
  const calls: string[] = [];
  const maintenance = startWorkCycle(
    () => ({
      targets: [syntheticTarget("first"), syntheticTarget("second")],
      isCurrent: () => true,
    }),
    {
      async retire({ binding }) {
        calls.push(binding);
        if (binding === "second") return completed();
        return {
          status: "unconfirmed",
          retired: 0,
          unresolvedLocks: [
            {
              directory: "private-fixture-directory",
              name: "private-fixture-lock",
              identity: "private-fixture-identity",
              owner: { processId: 1, processIdentity: "fixture" },
              generation: "fixture",
              directoryIdentity: { device: "0", inode: "0" },
              fileIdentity: null,
            },
          ],
        };
      },
    },
  );
  try {
    t.mock.timers.tick(0);
    await waitForWorkTimer("next_turn");
    assert.deepEqual(calls, ["first", "second"]);
    assert.deepEqual(
      warning.mock.calls.map(({ arguments: args }) => args),
      [
        [
          "技術記録の整理に使ったロックの状態を確認できません。",
          { code: "CRDD_WORK_MAINTENANCE_LOCK_UNCONFIRMED" },
        ],
      ],
    );
  } finally {
    await maintenance.close();
  }
});

test("整理と観測の失敗は別の処置を止めず、次回も一巡だけ実行する", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const calls: string[] = [];
  let round = 0;
  const cycle = startWorkCycle(
    () => ({
      targets: [syntheticTarget("first"), syntheticTarget("second")],
      isCurrent: () => true,
    }),
    {
      intervalMs: 10,
      async retire({ binding }) {
        calls.push(`retire:${binding}`);
        if (round === 1 && binding === "first")
          throw new Error("retirement_failed");
        return completed();
      },
    },
    {
      forScope() {
        round++;
        return {
          async visit({ binding }) {
            calls.push(`observe:${binding}`);
            if (round === 1 && binding === "first")
              throw new Error("observation_failed");
          },
          publish() {
            calls.push("published");
          },
        };
      },
      invalidate() {
        calls.push("invalidated");
      },
    },
  );
  try {
    t.mock.timers.tick(0);
    await waitForWorkTimer("next_turn");
    assert.deepEqual(calls, [
      "retire:first",
      "observe:first",
      "invalidated",
      "retire:second",
    ]);
    t.mock.timers.tick(10);
    await waitForWorkTimer("next_turn");
    assert.deepEqual(calls.slice(4), [
      "retire:first",
      "observe:first",
      "retire:second",
      "observe:second",
      "published",
    ]);
  } finally {
    await cycle.close();
  }
});
