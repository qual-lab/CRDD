/**
 * 作業領域ごとの取り出し役が、きっかけを一本にまとめ、評価結果に応じて続行・停止することを確認する。
 * @responsibility 同じ作業領域の評価を重ねず、別の作業領域を妨げず、起動した試行だけを取消先として保持する。
 * PRL-UT-016の単体試験。PRL-IT-011の合否の根拠にはしない。
 * @trace PRL-UT-016 PRL-IT-011
 * @level UT
 * @boundary 先頭の評価は代役に置き換える。保存先の実体確認だけに試験用ディレクトリを使い、Git・Provider・Dockerは使わない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { Writable } from "node:stream";
import test, { type TestContext } from "node:test";
import type { FilesystemStoreRoot } from "@qual-lab/crdd-access-management";
import type { WorkspaceEvaluation } from "@qual-lab/crdd-coordinator";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import {
  createWorkDispatcher,
  type WorkDispatchDependencies,
  type WorkDispatchTarget,
} from "../../src/service/dispatch.ts";

type Evaluate = Awaited<
  ReturnType<NonNullable<WorkDispatchDependencies["evaluate"]>>
>;

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

async function until(condition: () => boolean) {
  for (let index = 0; index < 500; index++) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  assert.fail("condition_not_reached");
}

function fixture(
  t: TestContext,
  evaluate: Evaluate,
  diagnosticOutput?: Writable,
) {
  const { path: directory, cleanup } =
    createRepositoryTestDirectory("work-dispatch-");
  t.after(cleanup);
  const loads = { count: 0 };
  const dispatcher = createWorkDispatcher({
    evaluate: async () => {
      // 読込みごとに時間待ちへ制御を返し、即時の再実行が続けば回数で失敗を観測できるようにする。
      loads.count++;
      await new Promise((resolve) => setImmediate(resolve));
      return evaluate;
    },
    // 共有の判定は代役の評価が呼ばないため、監視の生成に到達しない。
    createExecutionScope: () => assert.fail("scope_created"),
    ...(diagnosticOutput && { diagnosticOutput }),
  });
  t.after(() => dispatcher.close());
  const target = (workspaceId: string): WorkDispatchTarget => ({
    repositoryId: "repository-one",
    directory,
    workspaceId,
    source: {
      kind: "shared",
      root: Object.freeze({}) as FilesystemStoreRoot,
    },
  });
  return { dispatcher, target, directory, loads };
}

const waiting = {
  status: "waiting",
  reason: "workspace_busy",
} as unknown as WorkspaceEvaluation;
const closed = { status: "closed" } as unknown as WorkspaceEvaluation;

/** 任意の診断の出力先を取り出し役で共有し、停止で監視を手放す。 @trace PRL-UT-016 */
test("明示した試行診断の監視を共有し、取り出し役の終了で解除する", async (t) => {
  const output = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  });
  t.after(() => output.destroy());
  let calls = 0;
  const { dispatcher, target } = fixture(
    t,
    async () => {
      calls++;
      return waiting;
    },
    output,
  );
  assert.equal(output.listenerCount("error"), 0);
  assert.equal(output.listenerCount("close"), 0);
  assert.equal(dispatcher.wake(target("direct")), true);
  assert.equal(dispatcher.wake(target("second")), true);
  await until(() => calls === 2);
  assert.equal(output.listenerCount("error"), 1);
  assert.equal(output.listenerCount("close"), 1);
  await dispatcher.close();
  assert.equal(output.listenerCount("error"), 0);
  assert.equal(output.listenerCount("close"), 0);
  assert.equal(output.destroyed, false);
});

test("同じ作業領域の評価は重ねず、評価中のきっかけは一回の再評価へまとめる", async (t) => {
  const gates: ReturnType<typeof deferred<WorkspaceEvaluation>>[] = [];
  let active = 0;
  let overlapped = false;
  const { dispatcher, target } = fixture(t, (async () => {
    active++;
    if (active > 1) overlapped = true;
    const gate = deferred<WorkspaceEvaluation>();
    gates.push(gate);
    try {
      return await gate.promise;
    } finally {
      active--;
    }
  }) as unknown as Evaluate);
  assert.equal(dispatcher.wake(target("direct")), true);
  await until(() => gates.length === 1);
  for (let index = 0; index < 5; index++)
    assert.equal(dispatcher.wake(target("direct")), true);
  gates[0]?.resolve(waiting);
  await until(() => gates.length === 2);
  gates[1]?.resolve(waiting);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(gates.length, 2);
  assert.equal(overlapped, false);
});

test("別の作業領域の評価は待たずに進む", async (t) => {
  const seen: string[] = [];
  const blocked = deferred<WorkspaceEvaluation>();
  const { dispatcher, target } = fixture(t, (async (
    _reader: unknown,
    _environment: unknown,
    workspaceId: string,
  ) => {
    seen.push(workspaceId);
    return workspaceId === "direct" ? blocked.promise : waiting;
  }) as unknown as Evaluate);
  dispatcher.wake(target("direct"));
  dispatcher.wake(target("isolation-one"));
  await until(() => seen.includes("isolation-one"));
  blocked.resolve(waiting);
});

test("閉じた先頭の後は続けて評価し、待機で止まる", async (t) => {
  const results = [closed, closed, waiting];
  let calls = 0;
  const { dispatcher, target } = fixture(
    t,
    (async () => results[calls++] ?? waiting) as unknown as Evaluate,
  );
  dispatcher.wake(target("direct"));
  await until(() => calls === 3);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(calls, 3);
});

test("起動・処置が未確定・判定不能の評価の後は、同じ先頭を再評価しない", async (t) => {
  for (const result of [
    { status: "unconfirmed" },
    { status: "deferred" },
  ] as unknown as WorkspaceEvaluation[]) {
    let calls = 0;
    const { dispatcher, target } = fixture(t, (async () => {
      calls++;
      return result;
    }) as unknown as Evaluate);
    dispatcher.wake(target("direct"));
    await until(() => calls === 1);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(calls, 1);
    await dispatcher.close();
  }
});

test("続けて評価する前に、イベントループへ制御を返す", async (t) => {
  const advanced = { status: "advanced" } as unknown as WorkspaceEvaluation;
  const results = [advanced, advanced, waiting];
  const events: string[] = [];
  let calls = 0;
  const { dispatcher, target } = fixture(t, (async () => {
    events.push("evaluate");
    return results[calls++] ?? waiting;
  }) as unknown as Evaluate);
  dispatcher.wake(target("direct"));
  // 評価が同期の処理だけで続いても、先に予約した処理が評価の間に実行される。
  setImmediate(() => events.push("immediate"));
  await until(() => calls === 3);
  const immediate = events.indexOf("immediate");
  assert.ok(immediate > 0 && immediate < events.length - 1, events.join(","));
});

test("評価の例外で止まっても、次のきっかけで評価し直す", async (t) => {
  let calls = 0;
  const { dispatcher, target } = fixture(t, (async () => {
    calls++;
    if (calls === 1) throw Error("fixture_evaluation_failure");
    return waiting;
  }) as unknown as Evaluate);
  dispatcher.wake(target("direct"));
  await until(() => calls === 1);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(calls, 1);
  assert.equal(dispatcher.wake(target("direct")), true);
  await until(() => calls === 2);
});

test("評価器を読み込めない場合は再試行を繰り返さず、次のきっかけで読み込み直す", async (t) => {
  const { path: directory, cleanup } =
    createRepositoryTestDirectory("work-dispatch-");
  t.after(cleanup);
  let loads = 0;
  let calls = 0;
  const dispatcher = createWorkDispatcher({
    evaluate: async () => {
      loads++;
      // 時間待ちへ制御を返し、即時の再試行が続けば回数で失敗を観測できるようにする。
      await new Promise((resolve) => setImmediate(resolve));
      if (loads === 1) throw Error("fixture_evaluator_unavailable");
      return (async () => {
        calls++;
        return waiting;
      }) as unknown as Evaluate;
    },
    createExecutionScope: () => assert.fail("scope_created"),
  });
  t.after(() => dispatcher.close());
  const target: WorkDispatchTarget = {
    repositoryId: "repository-one",
    directory,
    workspaceId: "direct",
    source: {
      kind: "shared",
      root: Object.freeze({}) as FilesystemStoreRoot,
    },
  };
  dispatcher.wake(target);
  // 読込みの失敗が直ちに再試行されると、読込みの回数が増える。
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(loads, 1);
  assert.equal(calls, 0);
  assert.equal(dispatcher.wake(target), true);
  await until(() => calls === 1);
  assert.equal(loads, 2);
});

test("起こした後で対象の実体が変わった場合は再実行を繰り返さず、評価しない", async (t) => {
  let calls = 0;
  const { dispatcher, target, directory, loads } = fixture(t, (async () => {
    calls++;
    return waiting;
  }) as unknown as Evaluate);
  const moved = `${directory}-moved`;
  assert.equal(dispatcher.wake(target("direct")), true);
  // 評価の前に実体を入れ替える。改名に失敗した場合は試験の失敗とする。
  fs.renameSync(directory, moved);
  fs.mkdirSync(directory);
  try {
    // 即時の再実行が続くと、読込みの回数が増える。
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(calls, 0);
    assert.equal(loads.count, 1);
  } finally {
    // 試験用ディレクトリの片付けは元の実体を確かめるため、先に元へ戻す。
    fs.rmdirSync(directory);
    fs.renameSync(moved, directory);
  }
});

test("起動した試行だけを取消先として保持し、開始者本人に限らない取消は評価の合図へ届き、終了後は外す", async (t) => {
  const completion = deferred<{ status: "settled" }>();
  let launchSignal: AbortSignal | undefined;
  let calls = 0;
  const item = { taskId: "task-one", attemptId: "attempt-one" };
  const { dispatcher, target, directory } = fixture(t, (async (
    _reader: unknown,
    _environment: unknown,
    _workspaceId: string,
    signal: AbortSignal,
  ) => {
    calls++;
    if (calls > 1) return waiting;
    launchSignal = signal;
    return {
      status: "started",
      isCancellable: () => true,
      completion: completion.promise,
      target: item,
      principalId: "owner-one",
    };
  }) as unknown as Evaluate);
  assert.equal(dispatcher.capture("repository-one", item), null);
  dispatcher.wake(target("direct"));
  await until(() => dispatcher.capture("repository-one", item) !== null);
  // 取消先は要求者の本人を持たない。開始者（owner-one）以外の書込み権限者も同じ取消先へ届く。
  const owner = { repositoryId: "repository-one", directory, ...item };
  assert.equal("principalId" in owner, false);
  assert.equal(
    dispatcher.matchCancellation(
      { ...owner, repositoryId: "repository-other" },
      () => true,
    ),
    null,
  );
  assert.equal(
    dispatcher.matchCancellation(
      { ...owner, directory: `${directory}-other` },
      () => true,
    ),
    null,
  );
  assert.equal(
    dispatcher.matchCancellation(owner, () => false),
    null,
  );
  assert.equal(
    dispatcher.matchCancellation(owner, () => true, Object.freeze({})),
    null,
  );
  const reference = dispatcher.capture("repository-one", item) ?? undefined;
  const run = dispatcher.matchCancellation(owner, () => true, reference);
  assert.ok(run);
  assert.equal(launchSignal?.aborted, false);
  assert.equal(run.cancel(), true);
  assert.equal(launchSignal?.aborted, true);
  // 取消の合図を受けた試行は、もう取消先として返さない。
  assert.equal(dispatcher.capture("repository-one", item), null);
  completion.resolve({ status: "settled" });
  await until(() => calls === 2);
  assert.equal(
    dispatcher.matchCancellation(owner, () => true),
    null,
  );
});

test("終了後はきっかけを受けず、実行中の評価の終わりを待つ", async (t) => {
  const gate = deferred<WorkspaceEvaluation>();
  let calls = 0;
  let shutdownSignal: AbortSignal | undefined;
  const { dispatcher, target } = fixture(t, (async (
    _reader: unknown,
    _environment: unknown,
    _workspaceId: string,
    signal: AbortSignal,
  ) => {
    calls++;
    shutdownSignal = signal;
    return gate.promise;
  }) as unknown as Evaluate);
  dispatcher.wake(target("direct"));
  await until(() => calls === 1);
  let closedAll = false;
  const closing = dispatcher.close().then(() => {
    closedAll = true;
  });
  assert.equal(shutdownSignal?.aborted, true);
  assert.equal(dispatcher.wake(target("direct")), false);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(closedAll, false);
  gate.resolve(waiting);
  await closing;
  assert.equal(calls, 1);
});

test("終了の合図の後は、評価が前進を返しても次の先頭を評価しない", async (t) => {
  const gate = deferred<WorkspaceEvaluation>();
  let calls = 0;
  const { dispatcher, target } = fixture(t, (async () => {
    calls++;
    return gate.promise;
  }) as unknown as Evaluate);
  dispatcher.wake(target("direct"));
  await until(() => calls === 1);
  const closing = dispatcher.close();
  gate.resolve({ status: "advanced" } as unknown as WorkspaceEvaluation);
  await closing;
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(calls, 1);
});

test("保存先の実体を観測できない対象は起こさない", async (t) => {
  let calls = 0;
  const { dispatcher, target } = fixture(t, (async () => {
    calls++;
    return waiting;
  }) as unknown as Evaluate);
  assert.equal(
    dispatcher.wake({
      ...target("direct"),
      directory: `${target("direct").directory}-missing`,
    }),
    false,
  );
  assert.equal(calls, 0);
});
