/**
 * 保存整理の周期・現在性・終了を、外部処置なしで検証する。
 * @packageDocumentation
 * @responsibility Serverの巡回Ownerを検証し、削除判定そのものは実行モデルの試験に委ねる。
 * @trace PRL-IT-013
 * @level IT
 * @scope 対象選定、時刻、処置と終了の各接続。起動時の中断回収の接続だけは自己生成Repositoryで起動し、実行モデルとCoordinatorの公開入口を代役にする。
 * @boundary 本番の見回りサービスと合成の時刻・登録・整理通知。
 */
import { fixtureGitEnv } from "../support/fixture-git.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { type AddressInfo, createServer } from "node:net";
import path from "node:path";
import test from "node:test";
import * as timers from "node:timers/promises";
import { waitForWorkTimer } from "@qual-lab/crdd-execution-model";
import { startWorkCycle } from "../../src/service/cycle.ts";
import { contentFixture } from "../support/access-state.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { testWorkbenchAssets } from "../support/workbench-assets.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage.ts";

type Retire = NonNullable<Parameters<typeof startWorkCycle>[1]["retire"]>;
type Target = Omit<Parameters<Retire>[0], "retentionDays">;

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

/**
 * 見回りが技術記録の保持日数を対象ごとの設定から巡回のたびに読み、整理へ渡すことを確認する。
 * @trace PRL-IT-013
 * @precondition 自己生成リポジトリの `.crdd/config/coordinator.json` を書き換える。整理は代役にする。
 * @stimulus 設定なし、指定値、変更後の値、不正な値、保持日数の欠けた設定、設定を読めない対象で巡回させる。
 * @observation 整理へ渡した対象ごとの保持日数。
 * @oracle 設定なしは14日、指定値と変更後の値はその値、不正・欠落・読めない対象はnull。起動時の値を使い回さない。
 * @cleanup 見回りを閉じ、自己生成リポジトリを回収する。
 * @boundary Serverの見回り→構成モデルの設定Reader。削除の判定は実行モデルの試験が所有する。
 */
test("整理は対象ごとの技術記録の保持日数を巡回のたびに設定から読んで渡す", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const repository = createRepositoryTestDirectory("cycle-retention-days-");
  t.after(() => repository.cleanup());
  const config = path.join(repository.path, ".crdd", "config");
  const file = path.join(config, "coordinator.json");
  const received: [string, number | null][] = [];
  const cycle = startWorkCycle(
    () => ({
      targets: [
        { directory: repository.path, binding: "local", isCurrent: () => true },
        syntheticTarget("unreadable"),
      ],
      isCurrent: () => true,
    }),
    {
      intervalMs: 10,
      async retire({ binding, retentionDays }) {
        received.push([binding, retentionDays]);
        return completed();
      },
    },
  );
  let started = false;
  const round = async (prepare: () => void) => {
    prepare();
    // 前回の巡回が終わってから次の周期を予約する。
    await waitForWorkTimer("next_turn");
    t.mock.timers.tick(started ? 10 : 0);
    started = true;
    await waitForWorkTimer("next_turn");
    return received.splice(0);
  };
  try {
    assert.deepEqual(await round(() => {}), [
      ["local", 14],
      ["unreadable", null],
    ]);
    fs.mkdirSync(config, { recursive: true });
    for (const [body, expected] of [
      [{ historyRetentionDays: 30, technicalRecordRetentionDays: 3 }, 3],
      [{ historyRetentionDays: 30, technicalRecordRetentionDays: 21 }, 21],
      [{ historyRetentionDays: 30, technicalRecordRetentionDays: 0 }, null],
      [{ historyRetentionDays: 30 }, null],
    ] as const)
      assert.deepEqual(
        (await round(() => fs.writeFileSync(file, JSON.stringify(body))))[0],
        ["local", expected],
      );
  } finally {
    await cycle.close();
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

/**
 * 起動したServerの見回りが、中断した別Serverの試行の技術資源をCoordinatorの回収入口へ渡し、その結果で確定する。
 * @trace PRL-IT-013
 * @precondition 自己生成Repositoryに空の分割保存を準備する。実行モデルの中断候補の読取り・確定とCoordinatorの回収は公開入口の代役にする。
 * @stimulus 接続拒否となる元Serverを持つ候補を一件返し、Serverを起動する。
 * @observation 代役への呼出し順と引数（同じ候補・同じ回収対象・回収結果）。
 * @oracle 起動直後の見回りが元Serverの中断を観測し、回収対象を回収入口へ一回渡し、その結果を添えて同じ候補を確定する。
 * @cleanup Serverを閉じ、差し替えを戻す。自己生成Repositoryは試験の後片付けで削除する。
 * @boundary Serverの起動・見回り→実行モデルとCoordinatorの公開入口。回収そのものの成立はCoordinatorの試験が所有する。
 */
test("起動したServerの見回りは中断した別Serverの試行をCoordinatorの回収入口へ渡して確定する", async (t) => {
  const { target } = contentFixture(t);
  const directory = target.directory;
  for (const args of [
    ["init", "--quiet", "--template="],
    ["config", "user.email", "test@example.invalid"],
  ])
    execFileSync("git", ["-C", directory, ...args], {
      env: fixtureGitEnv(directory, args),
      windowsHide: true,
    });
  const exclude = path.join(directory, ".git", "info", "exclude");
  fs.mkdirSync(path.dirname(exclude), { recursive: true });
  fs.writeFileSync(exclude, ".crdd/\n");
  assert.equal(
    prepareFixtureWorkStorage({
      root: { directory },
      revalidate: () => true,
    }).status,
    "ready",
  );
  // 元Serverの待受は閉じた番号にし、接続拒否として中断を観測させる。
  const closed = createServer();
  await new Promise<void>((resolve) =>
    closed.listen(0, "127.0.0.1", () => resolve()),
  );
  const closedPort = (closed.address() as AddressInfo).port;
  await new Promise<void>((resolve) => closed.close(() => resolve()));
  const hostId = "a".repeat(64);
  const candidate = {
    storageBinding: "fixture-binding",
    taskId: "fixture-task",
    attemptId: "fixture-attempt",
    workspaceId: "direct",
    launchGeneration: "fixture-generation",
    owner: {
      instanceId: randomUUID(),
      hostId,
      address: "127.0.0.1",
      port: closedPort,
    },
    recoveryStarted: false,
  };
  const resources = { directory, fixture: "interruption-target" };
  const evidence = { fixture: "recovery-evidence" };
  const calls: unknown[][] = [];
  let recovered = false;
  const modelUrl = import.meta.resolve("@qual-lab/crdd-execution-model");
  const model: typeof import("@qual-lab/crdd-execution-model") = await import(
    modelUrl
  );
  const coordinatorUrl = import.meta.resolve("@qual-lab/crdd-coordinator");
  const coordinator: typeof import("@qual-lab/crdd-coordinator") = await import(
    coordinatorUrl
  );
  const cycleUrl = new URL("../../src/service/cycle.ts", import.meta.url).href;
  const cycle: typeof import("../../src/service/cycle.ts") = await import(
    cycleUrl
  );
  const replacements = [
    t.mock.module(modelUrl, {
      namedExports: {
        ...model,
        async *scanOwnedWorkLaunches() {
          if (!recovered) yield candidate;
        },
        reconcileInterruptedWorkLaunch: (...args: unknown[]) => {
          calls.push(["reconcile", ...args]);
          return calls.length === 1 ? "needs_resources" : "settled";
        },
        readWorkInterruptionTarget: (...args: unknown[]) => {
          calls.push(["target", ...args]);
          return resources;
        },
      },
    }),
    t.mock.module(coordinatorUrl, {
      namedExports: {
        ...coordinator,
        recoverInterruptedWorkResources: async (...args: unknown[]) => {
          calls.push(["recover", ...args]);
          recovered = true;
          return evidence;
        },
      },
    }),
    t.mock.module(cycleUrl, {
      namedExports: { ...cycle, captureWorkServerHost: async () => hostId },
    }),
  ];
  try {
    const { startWorkbench } = await import(
      new URL("../../src/app.ts?startup-recovery", import.meta.url).href
    );
    const { createWorkAttemptRuns } = await import(
      "../../src/service/attempt.ts"
    );
    const server = await startWorkbench(
      { workbenchAssets: testWorkbenchAssets, workingDirectory: directory },
      createWorkAttemptRuns(),
    );
    try {
      for (let wait = 0; calls.length < 4 && wait < 200; wait++)
        await timers.setTimeout(25);
    } finally {
      await server.close();
    }
    assert.deepEqual(
      calls.map(([name]) => name),
      ["reconcile", "target", "recover", "reconcile"],
    );
    const [first, read, recover, settle] = calls;
    const pass = first?.[1] as Readonly<{
      directory: string;
      owner: { instanceId: string; hostId: string; port: number };
    }>;
    assert.equal(pass.directory, directory);
    assert.equal(pass.owner.hostId, hostId);
    assert.notEqual(pass.owner.instanceId, candidate.owner.instanceId);
    assert.equal(pass.owner.port, Number(new URL(server.baseUrl).port));
    // 元Serverの中断を観測したうえで、同じ候補の資源回収を求める。
    assert.deepEqual(first?.slice(2), [candidate, true, undefined, true]);
    assert.equal(read?.[1], pass);
    assert.equal(read?.[2], candidate);
    assert.equal(recover?.[1], resources);
    assert.ok(recover?.[2] && typeof recover[2] === "object");
    assert.ok(recover?.[3] instanceof AbortSignal);
    // 回収入口の結果を添えて、同じ候補を確定する。
    assert.equal(settle?.[1], pass);
    assert.deepEqual(settle?.slice(2), [candidate, false, evidence]);
  } finally {
    for (const replacement of replacements) replacement.restore();
  }
});
