/**
 * 分割Workの起動から保存・取消・回収・終端までを実Ownerで確認する。
 * @responsibility Docker CLIだけを有限化し、元の完了結果と排他の後条件を確認する。
 * @trace PRL-IT-005
 * @trace ERB-IT-001
 * @trace ERB-IT-002
 * @trace ERB-IT-004
 * @level IT
 * @boundary Git、Work記録、Host、Executor、DIは実実装。実Docker・実AIは使わない。
 */
import assert from "node:assert/strict";
import childProcess, { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { getEventListeners, once } from "node:events";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { Writable } from "node:stream";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { readCoordinatorConfig } from "@qual-lab/crdd-configuration-model";
import type { IsolationRequest } from "@qual-lab/crdd-docker-isolation";
import {
  admitAuthorizedWorkAttempt,
  advanceAuthorizedWorkObjective,
  createAuthorizedWorkDefinition,
  createAuthorizedWorkWorkspace,
  prepareAuthorizedWorkHandoff,
  prepareAuthorizedWorkObjectiveResume,
  readWorkAttemptState,
  readWorkAttemptDetail,
  readExecutionStorageBinding,
  readWorkInterruptionTarget,
  readWorkWriteRecovery,
  reconcileInterruptedWorkLaunch,
  registerDockerOperation,
  retireCompletedWorkRecords,
  scanOwnedWorkLaunches,
  setAuthorizedWorkObjectivePaused,
  type WorkDecisionResume,
} from "@qual-lab/crdd-execution-model";
import type { Executor } from "@qual-lab/crdd-executor";
import { acquireLock } from "@qual-lab/crdd-lock";
import {
  commitChanges,
  createWorktree,
  getRepository,
  stagePaths,
  workspaceWorktreeTarget,
} from "@qual-lab/crdd-version-control";
import { captureIsolationRequest } from "../../../docker-isolation/src/execution/preparation.ts";
import { startOwnedWindowsProcess } from "../../../docker-isolation/src/process/start.ts";
import { createIsolationFixture } from "../../../docker-isolation/tests/support/isolation.ts";
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";
import type { RecoveryResult } from "../../src/index.ts";
import {
  captureExecutionProcess,
  createExecutionProcessReader,
  observeExecutionProcess,
} from "../../src/lifecycle/execution-process.ts";
import {
  beginWorkReview,
  decideWorkReviewStep,
  extendWorkReview,
  runWorkReview,
} from "../../src/lifecycle/work-review.ts";
import { workWriteRecoveryFixtureName } from "../support/contract-assertions.ts";
import { useFixtureProviderHomeDirectory } from "../support/recovery-repository.ts";
import { observeWorkAttemptStart } from "../support/work-attempt-boundary-observation.ts";
import { driveWorkspace } from "../support/workspace-dispatch-driver.ts";
import { prepareFixtureWorkStorage } from "../support/work-storage-fixture.ts";

type ParallelWorkerEvent =
  | Readonly<{
      kind: "ready";
      role: "editor" | "reviewer";
      provider: "codex" | "claude";
      workspace: string;
      home: string;
    }>
  | Readonly<{
      kind: "done";
      completion: object;
      stages: readonly string[];
      priorResourceCounts: readonly number[];
      resourcesRemaining: number;
    }>
  | Readonly<{ kind: "worker_error"; message: string }>;

function startParallelWorkFixture(
  root: string,
  task: { workspaceId: string; taskId: string; attemptId: string },
  pause: "editor" | "reviewer",
) {
  const fixture = fileURLToPath(
    new URL("../fixtures/work-attempt-parallel-worker.ts", import.meta.url),
  );
  const child = childProcess.spawn(
    process.execPath,
    [
      "--experimental-test-module-mocks",
      fixture,
      root,
      task.workspaceId,
      task.taskId,
      task.attemptId,
      pause,
    ],
    {
      cwd: root,
      env: {
        ...Object.fromEntries(
          Object.entries(process.env).filter(([key]) =>
            /^(?:systemroot|windir|path|programfiles|programw6432|programfiles\(x86\)|comspec|temp|tmp)$/iu.test(
              key,
            ),
          ),
        ),
        LOCALAPPDATA: path.join(root, ".crdd"),
        GIT_CONFIG_GLOBAL: "NUL",
        GIT_CONFIG_SYSTEM: "NUL",
      },
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe", "ipc"],
    },
  );
  const eventGate = () => {
    let resolve: (value: ParallelWorkerEvent) => void = () => {};
    const promise = new Promise<ParallelWorkerEvent>((complete) => {
      resolve = complete;
    });
    return { promise, resolve };
  };
  const ready = eventGate();
  const done = eventGate();
  const events: ParallelWorkerEvent[] = [];
  let stderr = "";
  child.stderr?.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
  });
  child.on("message", (event) => {
    const value = event as ParallelWorkerEvent;
    events.push(value);
    ready.resolve(value);
    if (value.kind !== "ready") done.resolve(value);
  });
  const closed = new Promise<{
    code: number | null;
    signal: NodeJS.Signals | null;
  }>((resolve) => {
    child.once("close", (code, signal) => resolve({ code, signal }));
  });
  const waitFor = <Kind extends "ready" | "done">(kind: Kind) =>
    new Promise<Extract<ParallelWorkerEvent, { kind: Kind }>>(
      (resolve, reject) => {
        const timeout = setTimeout(
          () => reject(Error(`fixture ${kind} timeout: ${stderr}`)),
          50_000,
        );
        const event = kind === "ready" ? ready : done;
        void Promise.race([
          event.promise,
          closed.then(
            () => ({ kind: "worker_error", message: stderr }) as const,
          ),
        ]).then((value) => {
          clearTimeout(timeout);
          if (value.kind !== kind)
            reject(Error(`${task.taskId}: ${JSON.stringify(value)}`));
          else resolve(value as Extract<ParallelWorkerEvent, { kind: Kind }>);
        });
      },
    );
  child.on("error", (error) => {
    const value = { kind: "worker_error", message: String(error) } as const;
    ready.resolve(value);
    done.resolve(value);
  });
  return { child, closed, events, waitFor };
}

/** 次段の処置は元の回収の確定に従い、取消・不明で新しい発行を行わない。 @trace ERB-IT-004 */
test("独立レビューの段階駆動は回収確定・取消・上限を区別する", async (t) => {
  for (const example of [
    {
      name: "初回承認",
      approved: 0,
      limit: 3,
      expected: "completed",
      rounds: 0,
    },
    {
      name: "再レビュー承認",
      approved: 2,
      limit: 3,
      expected: "completed",
      rounds: 2,
    },
    {
      name: "設定上限で判断",
      approved: 3,
      limit: 1,
      expected: "paused",
      rounds: 1,
    },
    {
      name: "再レビューの取消",
      approved: 3,
      limit: 3,
      expected: "cancelled",
      rounds: 1,
    },
    {
      name: "回収未確定",
      approved: 3,
      limit: 3,
      expected: "unknown",
      rounds: 1,
    },
  ] as const) {
    await t.test(example.name, async () => {
      const signal = new AbortController();
      const seen: string[] = [];
      const last = { reference: Object.freeze({}) };
      const launch = (stage: {
        role: "executor" | "reviewer";
        round: number;
      }) => {
        seen.push(`${stage.role}-${stage.round}`);
        const reference = Object.freeze({});
        const completion = Promise.resolve().then(() => {
          last.reference = reference;
          if (stage.role === "reviewer" && stage.round === 1) {
            if (example.expected === "cancelled") signal.abort();
            if (example.expected === "unknown")
              return { status: "unconfirmed" as const, result: "unknown" };
          }
          const approved = stage.round === example.approved;
          return {
            status: "released" as const,
            reference,
            outcome: "completed" as const,
            withheldFileCount: 0,
            ...(stage.role === "reviewer" && {
              review: {
                decision: approved
                  ? ("approved" as const)
                  : ("changes_requested" as const),
                findingCount: approved ? 0 : 1,
                roundCount: stage.round,
              },
            }),
          };
        });
        return { status: "started" as const, completion };
      };
      const first = { role: "executor", round: 0 } as const;
      let settlements = 0;
      const running = runWorkReview(
        first,
        launch(first),
        { roundLimit: example.limit, stopAfterRound: example.limit },
        signal.signal,
        launch,
        (reference, outcome, roundLimit) => {
          settlements++;
          assert.strictEqual(reference, last.reference);
          assert.equal(
            roundLimit,
            outcome === "paused" ? example.limit : undefined,
          );
          return outcome;
        },
      );
      assert.equal(running.isCancellable(), true);
      assert.equal(await running.completion, example.expected);
      assert.equal(running.isCancellable(), false);
      assert.equal(settlements, example.expected === "unknown" ? 0 : 1);
      assert.deepEqual(
        seen,
        Array.from({ length: example.rounds + 1 }, (_, round) => [
          `executor-${round}`,
          `reviewer-${round}`,
        ]).flat(),
      );
    });
  }
});

/** 設定を試行の周回に適用する値契約。起動、停止、判断保存の成功とは扱わない。 @trace ERB-IT-004 */
test("独立レビューは最初を0周とし、上限時だけ判断を求めて同じ幅を追加する", (t) => {
  const directory = createRepositoryTestDirectory("work-review-rounds-");
  t.after(() => directory.cleanup());
  const initial = readCoordinatorConfig(directory.path);
  assert.equal(initial.status, "ready");
  const defaults = beginWorkReview(initial.config);
  assert.equal(defaults.stopAfterRound, 3);
  const changes = (roundCount: number, findingCount = 1) => ({
    decision: "changes_requested" as const,
    findingCount,
    roundCount,
  });
  const approved = (roundCount: number) => ({
    decision: "approved" as const,
    findingCount: 0,
    roundCount,
  });
  assert.deepEqual(decideWorkReviewStep(approved(0), 0, defaults), {
    kind: "complete",
    review: approved(0),
  });
  assert.deepEqual(decideWorkReviewStep(changes(0), 0, defaults), {
    kind: "remediate",
    round: 1,
  });
  assert.deepEqual(decideWorkReviewStep(changes(1), 0, defaults), {
    kind: "remediate",
    round: 2,
  });
  assert.deepEqual(decideWorkReviewStep(approved(2), 0, defaults), {
    kind: "complete",
    review: approved(2),
  });
  assert.deepEqual(decideWorkReviewStep(changes(3), 0, defaults), {
    kind: "request_decision",
    review: changes(3),
    allowance: defaults,
  });
  assert.equal(extendWorkReview(defaults, 2), null);
  const extended = extendWorkReview(defaults, 3);
  assert.ok(extended);
  assert.equal(extended.stopAfterRound, 6);
  assert.deepEqual(decideWorkReviewStep(changes(3), 0, extended), {
    kind: "remediate",
    round: 4,
  });
  assert.deepEqual(decideWorkReviewStep(changes(6), 0, extended), {
    kind: "request_decision",
    review: changes(6),
    allowance: extended,
  });
  for (const [review, withheld] of [
    [changes(3, 0), 0],
    [changes(3), 1],
  ] as const)
    assert.deepEqual(decideWorkReviewStep(review, withheld, defaults), {
      kind: "fail",
      review,
      reason: "independent_review_not_approved",
    });
  const config = path.join(directory.path, ".crdd", "config");
  fs.mkdirSync(config, { recursive: true });
  fs.writeFileSync(
    path.join(config, "coordinator.json"),
    JSON.stringify({
      schemaRevision: 1,
      historyRetentionDays: 30,
      independentReviewRoundLimit: 2,
    }),
  );
  const configured = readCoordinatorConfig(directory.path);
  assert.equal(configured.status, "ready");
  const two = beginWorkReview(configured.config);
  assert.equal(
    decideWorkReviewStep(changes(2), 0, two)?.kind,
    "request_decision",
  );
  assert.equal(extendWorkReview(two, 2)?.stopAfterRound, 4);
  assert.equal(
    decideWorkReviewStep(changes(2), 0, defaults)?.kind,
    "remediate",
  );
});

test("別プロセスの同時観測は2件までで、同じPIDは合流し失敗後は枠を戻す", async () => {
  const requests = new Map<
    number,
    {
      resolve: (value: null) => void;
      reject: (reason: Error) => void;
    }
  >();
  const inspect = createExecutionProcessReader(
    (pid) =>
      new Promise((resolve, reject) => {
        assert.equal(requests.has(pid), false);
        requests.set(pid, { resolve, reject });
      }),
  );
  const first = inspect(1);
  const second = inspect(2);
  assert.equal(inspect(1), first);
  assert.equal(await inspect(3), null);
  assert.deepEqual([...requests.keys()], [1, 2]);
  requests.get(1)?.resolve(null);
  assert.equal(await first, null);
  const third = inspect(3);
  requests.get(2)?.reject(Error("fixture_process_observation_failed"));
  await assert.rejects(second, /fixture_process_observation_failed/u);
  const fourth = inspect(4);
  assert.deepEqual([...requests.keys()], [1, 2, 3, 4]);
  requests.get(3)?.resolve(null);
  requests.get(4)?.resolve(null);
  assert.deepEqual(await Promise.all([third, fourth]), [null, null]);
});

test("Host Windows: 元プロセスの生成時刻と終了後の不在を区別する", {
  skip: process.platform !== "win32",
}, async () => {
  const owner = await captureExecutionProcess();
  assert.ok(owner);
  assert.equal(owner.pid, process.pid);
  assert.equal(await captureExecutionProcess(), owner);
  const child = childProcess.spawn(
    process.execPath,
    ["-e", 'setInterval(() => {}, 1000); process.send("ready");'],
    { stdio: ["ignore", "ignore", "ignore", "ipc"], windowsHide: true },
  );
  const closed = once(child, "close");
  try {
    const [ready] = await once(child, "message");
    assert.equal(ready, "ready");
    const pid = child.pid;
    assert.ok(pid);
    const previousRoot = process.env.SystemRoot;
    process.env.SystemRoot = path.join(import.meta.dirname, "not-windows");
    const active = await observeExecutionProcess(pid).finally(() => {
      if (previousRoot === undefined) delete process.env.SystemRoot;
      else process.env.SystemRoot = previousRoot;
    });
    assert.equal(active?.host, owner.host);
    assert.equal(active?.boot, owner.boot);
    assert.equal(typeof active?.started, "string");
    assert.equal(child.kill(), true);
    await closed;
    assert.deepEqual(await observeExecutionProcess(pid), {
      pid,
      host: owner.host,
      boot: owner.boot,
      started: null,
    });
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await closed;
  }
});

function signalGate() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

/** 終了した実試験子だけを停止下の明示回復に結び付ける。 */
async function captureExitedFixtureProcess() {
  const child = childProcess.spawn(
    process.execPath,
    ["-e", 'setInterval(() => {}, 1000); process.send("ready");'],
    { stdio: ["ignore", "ignore", "ignore", "ipc"], windowsHide: true },
  );
  const closed = once(child, "close");
  try {
    const [ready] = await once(child, "message");
    assert.equal(ready, "ready");
    const pid = child.pid;
    assert.ok(pid);
    const observed = await observeExecutionProcess(pid);
    assert.ok(observed?.started);
    return { ...observed, started: observed.started };
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await closed;
  }
}

/** 元のObjective終端回復を公開CLIの別Processから照会する。 @trace ERB-IT-004 */
test("回復CLIは最後のAttemptではなく元のObjectiveの終端を照会する", async (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "objective-end-recovery-",
  );
  t.after(cleanup);
  const emptyConfig = path.join(root, ".fixture-gitconfig");
  fs.writeFileSync(emptyConfig, "");
  const env = {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !/^git_/iu.test(name)),
    ),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: emptyConfig,
  };
  execFileSync("git", ["init", "--quiet", "--template="], {
    cwd: root,
    env,
    windowsHide: true,
  });
  let current = true;
  const access = {
    root: { directory: root },
    principalId: "fixture",
    revalidate: () => current,
  };
  assert.equal(prepareFixtureWorkStorage(access).status, "ready");
  const workspaceId = "direct";
  const objectiveCreated = createAuthorizedWorkDefinition(
    access,
    {
      kind: "objective",
      title: "確認するObjective",
      definition: { purpose: "確認", acceptanceCriteria: ["確認"] },
    },
    () => true,
  );
  assert.equal(objectiveCreated.status, "created");
  const objectiveId = objectiveCreated.id;
  const taskCreated = createAuthorizedWorkDefinition(
    access,
    {
      kind: "task",
      title: "確認するTask",
      objectiveId,
      definition: {
        instruction: "合成試験",
        acceptanceCriteria: ["確認"],
        allowedPaths: ["result.txt"],
        readPaths: [],
      },
    },
    () => true,
  );
  assert.equal(taskCreated.status, "created");
  const taskId = taskCreated.id;
  const admitted = admitAuthorizedWorkAttempt(
    access,
    {
      requester: { kind: "local", principalId: access.principalId },
      kind: "objective",
      objectiveId,
      workspaceId,
    },
    () => true,
  );
  assert.equal(admitted.status, "queued");
  const first = { taskId, attemptId: admitted.attemptId };
  const handoff = await prepareAuthorizedWorkHandoff(
    { ...access, confirmWorkspace: () => true },
    workspaceId,
    first,
  );
  assert.equal(handoff.status, "prepared");
  assert.equal(
    handoff.settle({ cleanup: "confirmed", outcome: "completed" }).status,
    "settled",
  );
  const area = path.join(root, ".crdd");
  const remove = fs.rmSync;
  const fault = t.mock.method(
    fs,
    "rmSync",
    (...args: Parameters<typeof remove>) => {
      remove(...args);
      if (
        typeof args[0] === "string" &&
        path.dirname(args[0]) === path.join(area, "lock") &&
        path.basename(args[0]).startsWith("execution-model.dispatch.")
      )
        current = false;
    },
  );
  try {
    assert.deepEqual(
      advanceAuthorizedWorkObjective(
        access,
        { objectiveId, workspaceId, first },
        { ...first, launchGeneration: handoff.launch.reference.generation },
      ),
      { status: "unconfirmed" },
    );
  } finally {
    fault.mock.restore();
  }
  const directory = path.join(area, "recovery");
  const files = fs.readdirSync(directory);
  assert.equal(files.length, 1);
  const [file] = files;
  assert.ok(file);
  const digest = /^work-write\.o-.*\.([a-f0-9]{64})\.json$/u.exec(file)?.[1];
  assert.ok(digest);
  const id = `work-write.${digest}`;
  const before = fs.readFileSync(path.join(directory, file));
  const cli = fileURLToPath(
    new URL("../../bin/coordinator.ts", import.meta.url),
  );
  const observation = childProcess.spawnSync(
    process.execPath,
    [cli, "recovery", "inspect", id, "--json"],
    { cwd: root, env, encoding: "utf8", windowsHide: true, timeout: 20_000 },
  );
  assert.equal(observation.status, 0, observation.stderr);
  const result = JSON.parse(observation.stdout);
  assert.equal(result.observationState, "recorded");
  assert.deepEqual(result.record, {
    kind: "work_write",
    lockCount: 0,
    gitIgnoreRecoveryRequired: false,
    objectiveControl: { objectiveId, workspaceId, intendedState: "ended" },
  });
  assert.deepEqual(fs.readFileSync(path.join(directory, file)), before);
});

/** 初回の形式識別子を、同じ既存の回復CLIで確定する。 @trace ERB-IT-004 */
test("別プロセスの回復CLIは初回の形式識別子の途中版からDirectを準備する", (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "direct-format-recovery-",
  );
  t.after(cleanup);
  execFileSync("git", ["init", "--quiet", "--template="], {
    cwd: root,
    windowsHide: true,
  });
  const authority = {
    root: { directory: root },
    principalId: "fixture",
    revalidate: () => true,
  };
  const area = path.join(root, ".crdd");
  const format = path.join(area, "works", "format.json");
  const candidate = `${format}.pending`;
  const rename = fs.renameSync;
  const failure = t.mock.method(
    fs,
    "renameSync",
    (...args: Parameters<typeof rename>) => {
      if (args[0] === candidate && args[1] === format)
        throw Error("fixture_initial_format_unconfirmed");
      return rename(...args);
    },
  );
  try {
    assert.equal(prepareFixtureWorkStorage(authority).status, "unconfirmed");
  } finally {
    failure.mock.restore();
  }
  const contents = fs.readFileSync(candidate);
  const cli = fileURLToPath(
    new URL("../../bin/coordinator.ts", import.meta.url),
  );
  const finish = () =>
    childProcess.spawnSync(
      process.execPath,
      [cli, "recovery", "finish-direct-initialization", "--json"],
      {
        cwd: root,
        encoding: "utf8",
        windowsHide: true,
        timeout: 20_000,
      },
    );
  const unknown = path.join(area, "works", "unknown");
  fs.writeFileSync(unknown, "preserve");
  assert.equal(finish().status, 2);
  assert.equal(fs.readFileSync(unknown, "utf8"), "preserve");
  assert.deepEqual(fs.readFileSync(candidate), contents);
  fs.unlinkSync(unknown);
  const recovered = finish();
  assert.equal(recovered.status, 0, recovered.stderr || recovered.stdout);
  assert.equal(JSON.parse(recovered.stdout).status, "recovered");
  assert.equal(fs.existsSync(candidate), false);
  assert.deepEqual(fs.readFileSync(format), contents);
  const queue = path.join(area, "workspaces", "direct", "queue.json");
  assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);
  assert.equal(finish().status, 2);
  assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);
});

/** 別Processで既に書かれたDirectの空Queueだけを回復する。 @trace ERB-IT-004 */
test("別プロセスの回復CLIは内容が確定したDirectの初期化だけを完了する", (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "direct-init-recovery-",
  );
  t.after(cleanup);
  execFileSync("git", ["init", "--quiet", "--template="], {
    cwd: root,
    windowsHide: true,
  });
  const area = path.join(root, ".crdd");
  const cli = fileURLToPath(
    new URL("../../bin/coordinator.ts", import.meta.url),
  );
  const finish = (cwd = root, preload: readonly string[] = []) =>
    childProcess.spawnSync(
      process.execPath,
      [...preload, cli, "recovery", "finish-direct-initialization", "--json"],
      { cwd, encoding: "utf8", windowsHide: true, timeout: 20_000 },
    );
  assert.equal(finish().status, 2);
  assert.equal(fs.existsSync(area), false);
  fs.mkdirSync(area, { recursive: true });
  assert.equal(finish().status, 2);
  assert.deepEqual(fs.readdirSync(area), []);
  const direct = path.join(area, "workspaces", "direct");
  const pending = `${direct}.pending`;
  const authority = {
    root: { directory: root },
    principalId: "fixture",
    revalidate: () => true,
  };
  const rename = fs.renameSync;
  const failure = t.mock.method(
    fs,
    "renameSync",
    (...[from, to]: Parameters<typeof rename>) => {
      if (from === pending && to === direct)
        throw Error("test_directory_publication_interrupted");
      return rename(from, to);
    },
  );
  try {
    assert.equal(prepareFixtureWorkStorage(authority).status, "unconfirmed");
  } finally {
    failure.mock.restore();
  }
  assert.notEqual(prepareFixtureWorkStorage(authority).status, "ready");
  const pendingQueue = path.join(pending, "queue.json");
  const bytes = fs.readFileSync(pendingQueue);
  const lockDirectory = path.join(area, "lock");
  const held = acquireLock({
    directory: lockDirectory,
    name: "execution-model.state.lock",
    identity: "direct-initialization-fixture",
  });
  assert.equal(held.status, "acquired");
  try {
    assert.equal(finish().status, 2);
    assert.equal(held.lock.assertLive(), true);
    assert.equal(fs.existsSync(direct), false);
    assert.deepEqual(fs.readFileSync(pendingQueue), bytes);
  } finally {
    assert.equal(held.lock.release(), true);
  }
  const extra = path.join(pending, "unknown");
  fs.writeFileSync(extra, "preserve");
  const refused = finish();
  assert.equal(refused.status, 2, refused.stderr);
  assert.equal(JSON.parse(refused.stdout).status, "blocked");
  assert.equal(fs.readFileSync(extra, "utf8"), "preserve");
  assert.equal(fs.existsSync(direct), false);
  assert.deepEqual(fs.readFileSync(pendingQueue), bytes);
  const lockFile = path.join(lockDirectory, "execution-model.state.lock");
  const refuseRelease = `import fs from "node:fs";
    const rm = fs.rmSync;
    fs.rmSync = (target, ...args) => {
      if (target === ${JSON.stringify(lockFile)}) throw Error("fixture release interruption");
      return rm(target, ...args);
    };`;
  const uncertain = finish(root, [
    "--import",
    `data:text/javascript,${encodeURIComponent(refuseRelease)}`,
  ]);
  assert.equal(uncertain.status, 2, uncertain.stderr);
  const retained = fs.readFileSync(lockFile);
  assert.deepEqual(JSON.parse(uncertain.stdout), {
    contract: "crdd-coordinator/direct-initialization-recovery/v1",
    status: "unconfirmed",
    reason: "direct_initialization_unconfirmed",
    lockGeneration: JSON.parse(retained.toString()).generation,
    cliCleanupConfirmed: true,
  });
  assert.equal(finish().status, 2);
  assert.deepEqual(fs.readFileSync(lockFile), retained);
  assert.deepEqual(fs.readFileSync(pendingQueue), bytes);
  fs.unlinkSync(lockFile);
  fs.unlinkSync(extra);

  const recovery = path.join(area, "recovery");
  fs.writeFileSync(recovery, "preserve unexpected data");
  assert.equal(finish().status, 2);
  assert.equal(fs.readFileSync(recovery, "utf8"), "preserve unexpected data");
  assert.equal(fs.existsSync(direct), false);
  fs.unlinkSync(recovery);

  for (const name of ["tasks", "objectives"]) {
    const published = path.join(area, "works", name);
    fs.mkdirSync(published);
    try {
      assert.equal(finish().status, 2);
      assert.deepEqual(fs.readdirSync(published), []);
      assert.equal(fs.existsSync(direct), false);
      assert.deepEqual(fs.readFileSync(pendingQueue), bytes);
    } finally {
      fs.rmdirSync(published);
    }
  }

  const recovered = finish();
  assert.equal(recovered.status, 0, recovered.stderr || recovered.stdout);
  assert.deepEqual(JSON.parse(recovered.stdout), {
    contract: "crdd-coordinator/direct-initialization-recovery/v1",
    status: "recovered",
    reason: "direct_initialization_recovered",
    cliCleanupConfirmed: true,
  });
  assert.equal(fs.existsSync(pending), false);
  const queue = path.join(direct, "queue.json");
  assert.deepEqual(fs.readFileSync(queue), bytes);
  assert.equal(prepareFixtureWorkStorage(authority).status, "ready");
  assert.equal(finish().status, 2);
  assert.deepEqual(fs.readFileSync(queue), bytes);

  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, windowsHide: true, stdio: "pipe" });
  git(
    "-c",
    "user.name=CRDD Test",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "--quiet",
    "--allow-empty",
    "-m",
    "linked fixture",
  );
  const linked = path.join(root, "linked");
  git("worktree", "add", "--quiet", "--detach", linked);
  const linkedArea = path.join(linked, ".crdd");
  const linkedPending = path.join(linkedArea, "workspaces", "direct.pending");
  for (const directory of [
    linkedPending,
    path.join(linkedArea, "works"),
    path.join(linkedArea, "lock"),
  ])
    fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(linkedPending, "queue.json"), bytes);
  const linkedResult = finish(linked);
  assert.equal(linkedResult.status, 2, linkedResult.stderr);
  assert.equal(JSON.parse(linkedResult.stdout).status, "blocked");
  assert.deepEqual(fs.readdirSync(path.dirname(linkedPending)), [
    "direct.pending",
  ]);
  assert.deepEqual(
    fs.readFileSync(path.join(linkedPending, "queue.json")),
    bytes,
  );
});

test("Host Windows: 分割Taskの起動・取消・回収と終端保存を確認する", {
  skip: process.platform !== "win32",
}, async (t) => {
  // 製品側の実プロセスは合成リポジトリのGitだけに限る。取消試験でだけ固定のNode試験子を一件許す。
  const assertGit = (command: string) =>
    assert.match(path.win32.basename(command), /^git(?:\.exe)?$/iu);
  const { spawn, spawnSync, execFile } = childProcess;
  const childReadyMessage = "work-attempt-cancel-fixture-ready";
  const fixtureScript = `process.stdout.write(${JSON.stringify(childReadyMessage)}); setTimeout(() => process.exit(99), 15000);`;
  let allowFixtureProcessAt: string | null = null;
  let fixtureProcessStarted = false;
  let fixtureClose: Readonly<{
    code: number | null;
    signal: string | null;
  }> | null = null;
  let fixtureKillRequests = 0;
  let removalCallsAtFixtureClose: number | null = null;
  const guardSpawn = t.mock.method(
    childProcess,
    "spawn",
    (...args: Parameters<typeof spawn>) => {
      if (args[0] === process.execPath) {
        assert.ok(allowFixtureProcessAt);
        assert.equal(fixtureProcessStarted, false);
        assert.deepEqual(args[1], ["-e", fixtureScript]);
        assert.equal(args[2]?.cwd, allowFixtureProcessAt);
        assert.equal(args[2]?.shell, false);
        assert.deepEqual(Object.keys(args[2]?.env ?? {}), ["SystemRoot"]);
        fixtureProcessStarted = true;
        const child = spawn(...args);
        const kill = child.kill.bind(child);
        child.kill = (signal) => {
          fixtureKillRequests++;
          return kill(signal);
        };
        child.once("close", (code, signal) => {
          fixtureClose = { code, signal };
          removalCallsAtFixtureClose = f.calls.filter((argv) =>
            argv.includes("rm"),
          ).length;
        });
        return child;
      }
      assertGit(args[0]);
      return spawn(...args);
    },
  );
  const guardSpawnSync = t.mock.method(
    childProcess,
    "spawnSync",
    (...args: Parameters<typeof spawnSync>) => {
      assertGit(args[0]);
      return spawnSync(...args);
    },
  );
  const guardExecFile = t.mock.method(
    childProcess,
    "execFile",
    (...args: Parameters<typeof execFile>) => {
      assertGit(args[0]);
      return execFile(...args);
    },
  );
  const processGuards = [guardSpawn, guardSpawnSync, guardExecFile] as const;
  syncBuiltinESMExports();
  t.after(() => {
    for (const guard of processGuards) guard.mock.restore();
    syncBuiltinESMExports();
  });
  const f = await createIsolationFixture(t);
  let observeIsolationInput:
    | ((request: IsolationRequest, previousResourceCount: number) => void)
    | undefined;
  let isolationObservationError: unknown;
  const di = await import("@qual-lab/crdd-docker-isolation");
  let observeEnvironmentStart: typeof di.startDockerEnvironment | undefined;
  t.mock.module("@qual-lab/crdd-docker-isolation", {
    namedExports: {
      ...di,
      startDockerEnvironment: async (
        ...args: Parameters<typeof di.startDockerEnvironment>
      ) =>
        observeEnvironmentStart?.(...args) ?? {
          status: "ready",
          reason: "docker_environment_ready",
          requestState: "not_issued",
          engineReady: true,
          cleanupConfirmed: true,
        },
      prepareIsolation: (
        request: IsolationRequest,
        settings: Parameters<typeof di.prepareIsolation>[1],
      ) => {
        const captured = captureIsolationRequest(request);
        try {
          observeIsolationInput?.(captured, f.ids.size);
        } catch (error) {
          isolationObservationError = error;
          throw error;
        }
        f.useRequest(captured, captured.proxy?.profile ?? "claude");
        return f.api.prepareIsolation(request, settings);
      },
      executeIsolation: f.api.executeIsolation,
    },
  });
  // 元の取消は実行し、Coordinatorへ返す応答だけを保留できるようにする。
  const executorModule = await import("@qual-lab/crdd-executor");
  const settlementReasons: unknown[] = [];
  let executorStarts = 0;
  let holdCancelReceipt: (() => Promise<void>) | undefined;
  t.mock.module("@qual-lab/crdd-executor", {
    namedExports: {
      ...executorModule,
      createExecutor: (...args: unknown[]) => {
        const executor: Executor<"attempt"> | null = Reflect.apply(
          executorModule.createExecutor,
          undefined,
          args,
        );
        const hold = holdCancelReceipt;
        if (!executor) return executor;
        const diagnostic = observeWorkAttemptStart(executor, (notice) => {
          if (notice.event === "coordinator_provider_boundary_settled")
            settlementReasons.push(notice.primaryFailure);
        });
        const observed = Object.freeze({
          ...diagnostic,
          start(input: Parameters<typeof diagnostic.start>[0]) {
            executorStarts++;
            return diagnostic.start(input);
          },
        });
        if (!hold) return observed;
        return Object.freeze({
          ...observed,
          cancel: async (input: Parameters<typeof executor.cancel>[0]) => {
            const [receipt] = await Promise.all([
              executor.cancel(input),
              hold(),
            ]);
            return receipt;
          },
        });
      },
    },
  });
  const { executionSelection, selectionConfig } = await import(
    "../fixtures/ai-selection.ts"
  );
  // 診断の検査はExecutorの失敗分類を参照するため、代役DIの設定後に読み込む。
  const { inspectTaskStageDiagnostic } = await import(
    "../support/task-diagnostic.ts"
  );
  const { captureWorkspaceTaskDiagnostic } = await import(
    "../support/workspace-task-diagnostic.ts"
  );
  const environment = await import("../../src/lifecycle/environment.ts");
  let startupSettingsUnavailable = false;
  /** 設定の取得に失敗する直前に呼ぶ。保存先の権限の喪失と重なる場合を作る。 */
  let beforeSettingsFailure: (() => void) | undefined;
  t.mock.module(
    new URL("../../src/lifecycle/environment.ts", import.meta.url).href,
    {
      namedExports: {
        ...environment,
        getIsolationSettings() {
          if (startupSettingsUnavailable) {
            beforeSettingsFailure?.();
            throw Error("isolation_settings_unavailable");
          }
          return environment.getIsolationSettings();
        },
      },
    },
  );
  const {
    evaluateWorkspaceHead,
    executeRepositoryWorkDecision,
    queryActivity,
  } = await import("../../src/index.ts");
  const { dispatchWorkspaceHead, prepareWorkspaceWorkAttempt } = await import(
    "../../src/lifecycle/workspace.ts"
  );
  // 単発Taskの先頭だけを起動する。取り出し役の評価と同じ起動経路を使う。
  const startWorkspaceWorkAttempt = (
    access: Parameters<typeof dispatchWorkspaceHead>[0],
    target: { taskId: string; attemptId: string; workspaceId: string },
    signal: AbortSignal,
    checks?: Parameters<typeof dispatchWorkspaceHead>[3],
  ) =>
    // 判断の適用が戻した試行の起動世代と判断IDは、製品の先頭読取りと同じく先頭に載せる。
    dispatchWorkspaceHead(
      access,
      {
        ...target,
        origin: "standalone",
        ...(checks?.previousLaunchGeneration !== undefined && {
          previousLaunchGeneration: checks.previousLaunchGeneration,
        }),
        ...(checks?.reviewDecisionId !== undefined && {
          reviewDecisionId: checks.reviewDecisionId,
        }),
      },
      signal,
      checks,
    );
  const { bindCliCancellationSignals } = await import(
    "../../src/cli/command.ts"
  );
  const { prepareExecutionStorageIgnore } = await import(
    "../../src/lifecycle/host.ts"
  );
  const {
    inspectWindowsProviderHomeCandidate,
    providerHomesDirectoryCandidate,
  } = await import("../../src/lifecycle/environment.ts");
  const { EXTERNAL_SEND_POLICY_FILE } = await import(
    "../../src/lifecycle/external-send-policy.ts"
  );
  for (const mode of [
    "cancel",
    "revoked",
    "before_host_revoked",
    "before_host_revoked_and_cancelled",
    "before_host_revoked_before_cleanup_binding",
    "host_only_revoked",
    "host_only_revoked_without_cancel",
    "host_only_revoked_work_contended",
    "host_only_work_contended_without_owner",
    "host_creation_failed_work_contended",
    "orchestrated",
    "docker_start_contention",
    "docker_checkpoint_contention",
    "docker_home_release_contention",
    "provider_nonzero",
    "review_terminal_retry",
    "review_terminal_unconfirmed",
    "merge_conflict",
    "review_provider_handoff",
    "review_secret_content",
    "review_secret_name",
    "rereview_secret_content",
    "rereview_secret_name",
    "review_cleanup_unknown",
    "review_home_replaced",
    "send_policy_unavailable",
    "review_phases",
    "review_resume",
    "review_stop",
    "docker_start_refused",
    "docker_start_refused_revoked",
    "desktop_ready",
    "desktop_started",
    "desktop_blocked",
    "desktop_observation_timeout",
    "desktop_settings_unavailable",
    "desktop_settings_unavailable_revoked",
    "desktop_cleanup_unknown",
    "desktop_request_issued",
    "desktop_request_unknown",
    "desktop_cancelled",
    "desktop_revoked",
    "desktop_principal_changed",
    "desktop_principal_unobservable",
    "desktop_authorization_signal",
    "cancel_receipt_late",
    "cancel_receipt_rejected",
    "cancel_termination_unknown",
    "cancel_cleanup_unknown",
    "handoff_recovery",
    "handoff_cancel_during_queue_retry",
    "handoff_identity_changed",
    "handoff_access_revoked",
    "handoff_principal_unobservable",
    "settlement_contention",
    "settlement_contention_shutdown",
    "settlement_contention_revoked",
    "objective_completed",
    "objective_continued",
    "objective_decision_resumed",
    "objective_failed",
    "objective_cancelled",
    "objective_aborted",
    "objective_advance_cancelled_during_record",
    "objective_advance_revoked_during_record",
    "objective_revoked",
    "start_readback_unconfirmed",
    "retry",
    "invalid_result",
    // プロセス全体の停止条件を確定するため、この組の最後に行う。
    "process_cleanup_unknown",
  ] as const) {
    await t.test(mode, { timeout: 85_000 }, async (caseContext) => {
      f.calls.length = 0;
      f.inputBodies.length = 0;
      settlementReasons.length = 0;
      const directory = createRepositoryTestDirectory("work-runtime-");
      caseContext.after(directory.cleanup);
      const root = directory.path;
      const area = path.join(root, ".crdd");
      const recoveryDirectory = path.join(area, "recovery");
      const readDockerStages = () =>
        fs
          .readdirSync(recoveryDirectory)
          .filter((name) => /^docker-task\..*\.json$/u.test(name))
          .map((name) => {
            const file = path.join(recoveryDirectory, name);
            const bytes = fs.readFileSync(file);
            const record = JSON.parse(bytes.toString("utf8"));
            const { operation } = record;
            const identity = JSON.parse(operation.identityJson);
            return {
              file,
              bytes,
              operation,
              identity,
              obligations: record.obligations,
            };
          });
      const stageFrames: string[] = [];
      const stageReleasesAtNotice: number[] = [];
      let noticeFaults = 0;
      const diagnosticStream = new Writable({
        write(_chunk, _encoding, done) {
          done();
        },
      });
      const diagnosticCollector =
        mode === "review_provider_handoff" ||
        mode === "review_phases" ||
        mode === "cancel_cleanup_unknown"
          ? captureWorkspaceTaskDiagnostic(diagnosticStream)
          : null;
      caseContext.after(() => {
        diagnosticCollector?.finish(null, []);
        diagnosticStream.destroy();
      });
      if (
        mode === "review_phases" ||
        mode === "review_terminal_retry" ||
        mode === "review_provider_handoff" ||
        mode === "cancel_receipt_late" ||
        mode === "cancel_cleanup_unknown"
      ) {
        const write = process.stderr.write;
        const prefix = "[Coordinator lifecycle] ";
        caseContext.mock.method(
          process.stderr,
          "write",
          (...args: Parameters<typeof write>) => {
            const [chunk] = args;
            if (
              typeof chunk === "string" &&
              chunk.startsWith(
                `${prefix}{"event":"coordinator_provider_boundary_`,
              )
            ) {
              if (diagnosticCollector) diagnosticStream.write(chunk);
              const callback = args.at(-1);
              if (typeof callback === "function") callback();
              return true;
            }
            if (
              typeof chunk === "string" &&
              chunk.startsWith(
                `${prefix}{"event":"coordinator_task_stage_observed"`,
              )
            ) {
              if (diagnosticCollector) diagnosticStream.write(chunk);
              stageFrames.push(chunk.slice(prefix.length));
              stageReleasesAtNotice.push(
                readDockerStages().filter(
                  ({ operation }) =>
                    operation.phase === "settling" &&
                    operation.lease === "released" &&
                    operation.execution.ownerEffect === "disabled",
                ).length,
              );
              if (
                mode === "review_terminal_retry" &&
                stageFrames.length === 1
              ) {
                noticeFaults++;
                throw Error("fixture_stage_diagnostic_write_failed");
              }
              const callback = args.at(-1);
              if (typeof callback === "function") callback();
              return true;
            }
            return Reflect.apply(write, process.stderr, args);
          },
        );
      }
      const diagnosticIdentity = ({
        identity,
        operation,
      }: ReturnType<typeof readDockerStages>[number]) => ({
        operationId: identity.operationId,
        provider: identity.executionSelection.provider,
        taskRole:
          identity.executionSelection.role === "independent_reviewer"
            ? ("reviewer" as const)
            : ("executor" as const),
        taskAttempt: identity.taskAttempt,
        recoveryCorrelationId: identity.recoveryCorrelationId,
        recoveryId: operation.recoveryId,
      });
      const assertCompletedDockerStages = (
        expected: readonly Readonly<{
          taskId: string;
          id: string;
          launchGeneration: string;
        }>[],
      ) => {
        const stages = readDockerStages();
        assert.equal(stages.length, expected.length * 2);
        const hostIds = new Set<string>();
        for (const attempt of expected) {
          const pair = stages.filter(
            ({ identity }) => identity.recoveryCorrelationId === attempt.id,
          );
          assert.deepEqual(
            pair
              .map(({ identity }) => [
                identity.executionSelection.role,
                identity.workspaceMountMode,
                identity.taskAttempt,
              ])
              .sort(),
            [
              ["executor", "read_write", 0],
              ["independent_reviewer", "read_only", 0],
            ],
          );
          assert.equal(
            new Set(pair.map(({ identity }) => identity.operationId)).size,
            1,
          );
          const operationId = pair[0]?.identity.operationId;
          assert.match(operationId, /^OP-[0-9]+$/u);
          hostIds.add(operationId);
          const host = JSON.parse(
            fs.readFileSync(
              path.join(
                recoveryDirectory,
                `host-operation.${attempt.taskId}.${operationId}.json`,
              ),
              "utf8",
            ),
          );
          assert.deepEqual(host.attempt, {
            taskId: attempt.taskId,
            attemptId: attempt.id,
            workspaceId: "direct",
            launchGeneration: attempt.launchGeneration,
          });
        }

        assert.equal(hostIds.size, expected.length);
        assert.equal(
          new Set(stages.map(({ operation }) => operation.recoveryId)).size,
          stages.length,
        );
        for (const { operation, obligations } of stages) {
          assert.equal(operation.phase, "terminal");
          assert.equal(operation.lease, "released");
          assert.equal(operation.outcome.status, "completed");
          assert.equal(operation.outcome.cleanupConfirmed, true);
          assert.deepEqual(obligations, []);
          assert.equal(operation.execution.providerStart, "unknown");
          assert.equal(operation.execution.externalSend, "unknown");
          assert.equal(operation.execution.sharedWrite, "unknown");
        }
      };
      const git = (...args: string[]) =>
        execFileSync("git", args, { cwd: root, windowsHide: true });
      git("init", "--quiet", "--template=");
      fs.mkdirSync(path.join(root, ".git", "info"), { recursive: true });
      fs.writeFileSync(
        path.join(root, ".git", "info", "exclude"),
        "# fixture\n",
      );
      const repo = getRepository(root);
      assert.equal(repo.status, "completed");
      let authorized = true;
      const cancelling = mode === "cancel" || mode === "revoked";
      const access = {
        root: { directory: root },
        principalId: "principal-a",
        revalidate: () => authorized,
      };
      assert.equal(
        prepareFixtureWorkStorage(access, () =>
          prepareExecutionStorageIgnore(repo.capability),
        ).status,
        "ready",
      );
      const file = path.join(root, EXTERNAL_SEND_POLICY_FILE);
      const example = JSON.parse(
        fs.readFileSync(
          new URL(
            "../../../../template/.crdd/config/external-send-policy.example.json",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(
        file,
        JSON.stringify({
          ...example,
          enabled: mode !== "send_policy_unavailable",
          policyId: "fixture",
          informationClassification: "public",
        }),
      );
      git("add", "-f", "--", EXTERNAL_SEND_POLICY_FILE);
      const reviewDecision = mode === "review_resume" || mode === "review_stop";
      const providerHandoff = mode === "review_provider_handoff";
      const reviewCleanupUnknown = mode === "review_cleanup_unknown";
      const reviewHomeReplaced = mode === "review_home_replaced";
      const distinctReviewProvider = reviewHomeReplaced || providerHandoff;
      const sendPolicyUnavailable = mode === "send_policy_unavailable";
      const secretContent =
        mode === "review_secret_content" || mode === "rereview_secret_content";
      const secretName =
        mode === "review_secret_name" || mode === "rereview_secret_name";
      const reviewSecret = secretContent || secretName;
      const afterCorrection =
        mode === "rereview_secret_content" || mode === "rereview_secret_name";
      const protectedFile = secretName
        ? "session_token=abcdefghijklmnopqrstuvwx"
        : "detail.txt";
      const protectedContent = "OPENAI_API_KEY=synthetic-fixture-value\n";
      const findingsInMaskedReview = 65;
      if (
        mode === "merge_conflict" ||
        distinctReviewProvider ||
        mode === "review_phases" ||
        reviewDecision ||
        reviewSecret
      ) {
        fs.writeFileSync(path.join(root, "sample.txt"), "base\n");
        git("add", "--", "sample.txt");
        git("config", "user.name", "Fixture");
        git("config", "user.email", "fixture@example.test");
      }
      git(
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.test",
        "commit",
        "-qm",
        "fixture",
      );
      if (mode === "merge_conflict") {
        git("branch", "merge-source");
        fs.writeFileSync(path.join(root, "sample.txt"), "target\n");
        git("commit", "-qam", "target");
        git("switch", "-q", "merge-source");
        fs.writeFileSync(path.join(root, "sample.txt"), "source\n");
        git("commit", "-qam", "source");
        git("switch", "-q", "-");
        assert.throws(() => git("merge", "merge-source"), { status: 1 });
      }
      const objectiveId = (() => {
        if (!mode.startsWith("objective_")) return null;
        const result = createAuthorizedWorkDefinition(
          access,
          {
            kind: "objective",
            title: "調停するObjective",
            definition: { purpose: "確認", acceptanceCriteria: ["結果"] },
          },
          () => true,
        );
        assert.equal(result.status, "created");
        return result.id;
      })();
      const definition = {
        instruction: "確認",
        acceptanceCriteria: ["結果"],
        allowedPaths: ["sample.txt"],
        readPaths: [],
      };
      const createTask = (
        title: string,
        owner: string | null,
        requires?: readonly string[],
      ) => {
        const created = createAuthorizedWorkDefinition(
          access,
          {
            kind: "task",
            title,
            objectiveId: owner,
            ...(requires && { requires }),
            definition,
          },
          () => true,
        );
        assert.equal(created.status, "created");
        return created.id;
      };
      const taskId = createTask("試行を始めるTask", objectiveId);
      const later = objectiveId
        ? createTask("後続Task", objectiveId, [taskId])
        : "";
      const admission = admitAuthorizedWorkAttempt(
        access,
        {
          requester: { kind: "local", principalId: access.principalId },
          ...(objectiveId
            ? {
                kind: "objective" as const,
                objectiveId,
                workspaceId: "direct",
              }
            : { kind: "task" as const, taskId, workspaceId: "direct" }),
        },
        () => true,
      );
      assert.equal(admission.status, "queued");
      assert.deepEqual(
        await prepareWorkspaceWorkAttempt(
          access,
          "direct",
          {
            taskId,
            attemptId: "another-attempt",
          },
          "standalone",
        ),
        { status: "blocked", reason: "attempt_not_next" },
      );
      assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
      assert.equal(f.calls.length, 0);
      const isProvider = (argv: readonly string[]) =>
        argv[0] === "start" &&
        argv.includes("--attach") &&
        argv.at(-1) ===
          String(
            f.request.resources.findIndex(
              (resource) => resource.key === "create_provider",
            ) + 1,
          ).repeat(64);
      const providerStages: string[] = [];
      let reviews = 0;
      const filter: typeof f.observationFilter = (argv, result) => {
        if (!result || !isProvider(argv)) return result;
        const reviewer = f.request.resources.some(
          (resource) =>
            resource.kind === "container" &&
            resource.key === "create_provider" &&
            resource.mounts.some(
              (mount) => mount.target === "/work" && mount.readOnly,
            ),
        );
        providerStages.push(reviewer ? "review" : "edit");
        if (mode === "provider_nonzero")
          return { ...result, status: 7, stdout: "fixture-private-output" };
        if (reviewSecret && !reviewer && (!afterCorrection || reviews === 1))
          fs.writeFileSync(path.join(root, protectedFile), protectedContent);
        if (mode === "merge_conflict" && !reviewer) {
          fs.writeFileSync(path.join(root, "sample.txt"), "resolved\n");
        }
        if (distinctReviewProvider && !reviewer) {
          assert.equal(f.request.proxy?.profile, "codex");
          // CLI境界の合成応答のみ。Executorの結果検査と実ファイル観測は製品実装を通す。
          fs.writeFileSync(path.join(root, "sample.txt"), "codex edited\n");
          return {
            ...result,
            stdout: [
              JSON.stringify({
                type: "item.completed",
                item: {
                  id: "fixture-edit",
                  type: "agent_message",
                  text: JSON.stringify({
                    status: "completed",
                    summary: "Synthetic Codex edit",
                    changedPaths: ["sample.txt"],
                    verification: [],
                  }),
                },
              }),
              JSON.stringify({ type: "turn.completed" }),
              "",
            ].join("\n"),
          };
        }
        const progress = reviewer ? ++reviews : 0;
        const structured = reviewer
          ? (mode === "review_phases" || reviewDecision || reviewSecret) &&
            progress <= 2
            ? {
                decision: "changes_requested",
                summary: `中間所見 ${progress}`,
                findings: Array.from(
                  {
                    length:
                      secretContent && (!afterCorrection || progress === 2)
                        ? findingsInMaskedReview
                        : 1,
                  },
                  (_, index) => ({
                    severity: "high",
                    path: "sample.txt",
                    category: "implementation_defect",
                    criterionNumber: 1,
                    message:
                      secretContent && (!afterCorrection || progress === 2)
                        ? `指摘 ${index + 1}`
                        : `指摘 ${progress}`,
                  }),
                ),
              }
            : { decision: "approved", summary: "最終所見だけ", findings: [] }
          : mode === "invalid_result" || mode === "objective_failed"
            ? { status: true }
            : {
                status: "completed",
                summary: "Synthetic result",
                changedPaths:
                  mode === "merge_conflict" || mode === "review_phases"
                    ? ["sample.txt"]
                    : [],
                verification: [],
              };
        return {
          ...result,
          stdout: `${JSON.stringify({ type: "result", subtype: "success", is_error: false, num_turns: 1, total_cost_usd: 0, ...(reviewer ? { result: JSON.stringify(structured) } : { structured_output: structured }) })}\n`,
        };
      };
      const retainContended =
        mode === "settlement_contention_shutdown" ||
        mode === "settlement_contention_revoked";
      const reviewTerminalFault =
        mode === "review_terminal_retry" ||
        mode === "review_terminal_unconfirmed";
      const processCleanupUnknown = mode === "process_cleanup_unknown";
      const publicCancellation =
        mode === "cancel_receipt_late" ||
        mode === "cancel_receipt_rejected" ||
        mode === "cancel_termination_unknown" ||
        mode === "cancel_cleanup_unknown";
      const refuseDockerStart =
        mode === "docker_start_refused" ||
        mode === "docker_start_refused_revoked" ||
        processCleanupUnknown;
      const dockerStorageContention =
        mode === "docker_start_contention" ||
        mode === "docker_checkpoint_contention" ||
        mode === "docker_home_release_contention";
      if (
        mode.startsWith("desktop_") ||
        mode === "orchestrated" ||
        dockerStorageContention ||
        mode === "provider_nonzero" ||
        reviewTerminalFault ||
        mode === "merge_conflict" ||
        distinctReviewProvider ||
        reviewCleanupUnknown ||
        sendPolicyUnavailable ||
        reviewSecret ||
        mode === "review_phases" ||
        reviewDecision ||
        refuseDockerStart ||
        publicCancellation ||
        mode === "handoff_recovery" ||
        mode === "handoff_cancel_during_queue_retry" ||
        mode === "handoff_identity_changed" ||
        mode === "handoff_access_revoked" ||
        mode === "handoff_principal_unobservable" ||
        mode === "settlement_contention" ||
        retainContended ||
        objectiveId
      ) {
        const config = selectionConfig();
        fs.writeFileSync(
          path.join(area, "config", "ai-selection.json"),
          JSON.stringify({
            ...config,
            ...(distinctReviewProvider
              ? {}
              : {
                  roleDefaults: {
                    ...config.roleDefaults,
                    executor: {
                      provider: "claude",
                      model: "opus",
                      effort: "low",
                    },
                  },
                }),
          }),
        );
        if (
          mode === "settlement_contention" ||
          mode === "settlement_contention_revoked" ||
          mode === "orchestrated"
        ) {
          fs.writeFileSync(
            path.join(area, "config", "repository-manifest.json"),
            JSON.stringify({
              schema: "crdd/repository-manifest/v2",
              projectId: "project.fixture",
              repositoryId: "repository.fixture",
              displayName: "Fixture repository",
              repositoryRole: "development",
              capabilities: ["domain-model", "mcp-server"],
              contextSurfaces: ["crdd-context"],
              externalSendPolicy: null,
            }),
          );
        }
        useFixtureProviderHomeDirectory(
          caseContext,
          area,
          providerHomesDirectoryCandidate,
        );
        const homes = providerHomesDirectoryCandidate();
        assert.ok(homes);
        fs.mkdirSync(path.join(homes, "claude"));
        if (reviewHomeReplaced) fs.mkdirSync(path.join(homes, "codex"));
        const handoffInputs: Array<{
          provider: "codex" | "claude";
          model: string | undefined;
          controller: string;
          workspaceReadOnly: boolean;
          providerHome: string;
          managementDirectory: string;
        }> = [];
        if (providerHandoff) {
          fs.mkdirSync(path.join(homes, "codex"));
          observeIsolationInput = (request, previousResourceCount) => {
            assert.equal(previousResourceCount, 0);
            const provider = request.proxy?.profile;
            assert.ok(provider);
            const container = request.resources.find(
              (item) =>
                item.kind === "container" && item.key === "create_provider",
            );
            assert.ok(container?.kind === "container");
            const workspace = container.mounts.find(
              ({ target }) => target === "/work",
            );
            const providerHome = container.mounts.find(
              ({ target }) => target === "/provider-home",
            );
            assert.ok(workspace && providerHome);
            const model = container.argv.indexOf("--model");
            assert.ok(model >= 0);
            if (provider === "codex") {
              assert.ok(container.argv.includes("--output-schema"));
            } else {
              const format = container.argv.indexOf("--output-format");
              const permission = container.argv.indexOf("--permission-mode");
              assert.ok(format >= 0 && permission >= 0);
              assert.equal(container.argv[format + 1], "json");
              assert.equal(container.argv[permission + 1], "dontAsk");
            }
            assert.equal(
              fs
                .readFileSync(path.join(workspace.source, "sample.txt"), "utf8")
                .trim(),
              provider === "codex" ? "base" : "codex edited",
            );
            handoffInputs.push({
              provider,
              model: container.argv[model + 1],
              controller: container.name,
              workspaceReadOnly: workspace.readOnly,
              providerHome: path.basename(providerHome.source),
              managementDirectory: request.managementDirectory,
            });
          };
          caseContext.after(() => {
            observeIsolationInput = undefined;
            f.observationFilter = null;
          });
        }
        if (
          reviewCleanupUnknown ||
          reviewHomeReplaced ||
          sendPolicyUnavailable
        ) {
          let editorBeforeReview:
            | ReturnType<typeof readDockerStages>[number]
            | undefined;
          let reviewerResource: string | undefined;
          let refusedCleanup = 0;
          let replacedHome = false;
          f.observationFilter = (argv, result) => {
            if (
              reviewCleanupUnknown &&
              reviewerResource &&
              argv[0] === "container" &&
              argv[1] === "rm" &&
              argv.at(-1) === reviewerResource &&
              result
            ) {
              f.ids.add(reviewerResource);
              refusedCleanup++;
              return { ...result, status: 1 };
            }
            if (isProvider(argv)) {
              if (providerStages.length === 1) {
                editorBeforeReview = readDockerStages().find(
                  ({ identity }) =>
                    identity.executionSelection.role === "executor",
                );
                reviewerResource = argv.at(-1);
              }
              if (reviewHomeReplaced && providerStages.length === 0) {
                const reviewerHome = path.join(homes, "claude");
                fs.renameSync(
                  reviewerHome,
                  path.join(homes, "previous-claude"),
                );
                fs.mkdirSync(reviewerHome);
                replacedHome = true;
              }
            }
            return filter(argv, result);
          };
          try {
            const started = await startWorkspaceWorkAttempt(
              access,
              { taskId, attemptId: admission.attemptId, workspaceId: "direct" },
              new AbortController().signal,
            );
            if (sendPolicyUnavailable) {
              // 送信方針を読めない試行は起動せず失敗で閉じ、閉じた結果として返す。
              assert.equal(started.status, "closed", JSON.stringify(started));
              assert.deepEqual(f.calls, []);
              assert.deepEqual(readDockerStages(), []);
              assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
              return;
            }
            assert.equal(started.status, "started", JSON.stringify(started));
            const settled = await started.completion;
            const stages = readDockerStages();
            assert.equal(stages.length, 2);
            const reviewer = stages.find(
              ({ identity }) =>
                identity.executionSelection.role === "independent_reviewer",
            );
            assert.ok(reviewer);
            assert.deepEqual(settled, {
              status: "unconfirmed",
              recoveryId: reviewer.operation.recoveryId,
            });
            if (reviewHomeReplaced) {
              assert.ok(replacedHome);
              assert.deepEqual(providerStages, ["edit"]);
              const editor = stages.find(
                ({ identity }) =>
                  identity.executionSelection.role === "executor",
              );
              assert.ok(editor);
              assert.equal(editor.operation.lease, "released");
              assert.equal(editor.operation.execution.ownerEffect, "disabled");
              assert.equal(
                reviewer.operation.execution.providerStart,
                "not_started",
              );
              assert.equal(
                reviewer.operation.execution.externalSend,
                "not_issued",
              );
              assert.equal(reviewer.operation.outcome, null);
              assert.equal(f.ids.size, 0);
              return;
            }
            assert.deepEqual(providerStages, ["edit", "review"]);
            assert.ok(
              editorBeforeReview && reviewerResource && refusedCleanup > 0,
            );
            assert.equal(editorBeforeReview.operation.phase, "settling");
            assert.equal(editorBeforeReview.operation.lease, "released");
            assert.deepEqual(
              fs.readFileSync(editorBeforeReview.file),
              editorBeforeReview.bytes,
            );
            assert.notEqual(reviewer.operation.lease, "released");
            assert.equal(f.ids.has(reviewerResource), true);
            const host = JSON.parse(
              fs.readFileSync(
                path.join(
                  recoveryDirectory,
                  `host-operation.${taskId}.${reviewer.identity.operationId}.json`,
                ),
                "utf8",
              ),
            );
            assert.notEqual(host.record.cleanup, "confirmed");
            const attempt = readWorkAttemptState(
              access,
              taskId,
              admission.attemptId,
            );
            assert.equal(attempt.status, "available");
            assert.equal(attempt.value.state, "dispatching");
            assert.ok(
              fs
                .readdirSync(path.join(area, "lock"))
                .some((name) => name.startsWith("execution-model.dispatch.")),
            );
          } finally {
            f.observationFilter = null;
          }
          return;
        }
        if (reviewSecret) {
          let masked = false;
          observeIsolationInput = (request) => {
            const container = request.resources.find(
              (resource) =>
                resource.kind === "container" &&
                resource.key === "create_provider",
            );
            assert.ok(container?.kind === "container");
            if (
              !container.mounts.some(
                (mount) => mount.target === "/work" && mount.readOnly,
              )
            )
              return;
            if (afterCorrection && reviews === 0) {
              assert.equal(
                fs.existsSync(path.join(root, protectedFile)),
                false,
              );
              return;
            }
            assert.ok(
              secretContent,
              "unsafe view must not reach provider preparation",
            );
            const mask = container.mounts.find(
              (mount) => mount.target === `/work/${protectedFile}`,
            );
            assert.ok(mask?.readOnly);
            assert.equal(fs.readFileSync(mask.source, "utf8"), "");
            const original = path.join(root, protectedFile);
            assert.ok(fs.lstatSync(original).isFile());
            assert.equal(fs.readFileSync(original, "utf8"), protectedContent);
            f.reviewerMaskTargets = new Map([[original, "file:observed"]]);
            masked = true;
          };
          f.observationFilter = filter;
          try {
            const started = await startWorkspaceWorkAttempt(
              access,
              {
                taskId,
                attemptId: admission.attemptId,
                workspaceId: "direct",
              },
              new AbortController().signal,
            );
            assert.equal(started.status, "started", JSON.stringify(started));
            const settled = await started.completion;
            if (isolationObservationError) throw isolationObservationError;
            assert.deepEqual(
              settled,
              { status: "settled" },
              JSON.stringify({
                masked,
                providerStages,
                stages: readDockerStages().map(({ operation }) => ({
                  phase: operation.phase,
                  lease: operation.lease,
                  failure: operation.primaryFailure?.reason,
                  outcome: operation.outcome?.status,
                })),
              }),
            );
            assert.equal(masked, secretContent);
            assert.deepEqual(providerStages, [
              ...(afterCorrection ? ["edit", "review"] : []),
              "edit",
              ...(masked ? ["review"] : []),
            ]);
            assert.equal(readDockerStages().length, providerStages.length);
            for (const input of f.inputBodies) {
              assert.ok(!input?.includes("synthetic-fixture-value"));
              assert.ok(!input?.includes("abcdefghijklmnopqrstuvwx"));
            }
            const saved = readWorkAttemptDetail(
              access,
              taskId,
              admission.attemptId,
            );
            assert.equal(saved.status, "available");
            assert.equal(saved.value.state, "terminal");
            assert.equal(saved.value.outcome, "failed");
            assert.equal(
              fs.readFileSync(path.join(root, protectedFile), "utf8"),
              protectedContent,
            );
            if (masked) {
              assert.equal(
                saved.value.review?.roundCount,
                afterCorrection ? 1 : 0,
              );
              assert.equal(
                saved.value.review?.findingCount,
                findingsInMaskedReview,
              );
              assert.ok(
                "reviewDetails" in saved.value && saved.value.reviewDetails,
              );
              assert.deepEqual(
                saved.value.reviewDetails.findings.map(
                  ({ message }) => message,
                ),
                Array.from(
                  { length: findingsInMaskedReview },
                  (_, index) => `指摘 ${index + 1}`,
                ),
              );
            }
            assert.equal(f.ids.size, 0);
            assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
          } finally {
            f.observationFilter = null;
            f.reviewerMaskTargets = new Map();
            observeIsolationInput = undefined;
            isolationObservationError = undefined;
          }
          return;
        }
        if (publicCancellation) {
          const controller = new AbortController();
          const providerRunning = signalGate();
          const releaseProvider = signalGate();
          const releaseReceipt = signalGate();
          const observedRejection = signalGate();
          let cancellationCalls = 0;
          let cleanupRefusals = 0;
          let providerResourceId: string | undefined;
          const closed = mode !== "cancel_termination_unknown";
          const cleanupUnknown = mode === "cancel_cleanup_unknown";
          const rejectReceipt = mode === "cancel_receipt_rejected";
          const ownedProcess: {
            handle: ReturnType<typeof startOwnedWindowsProcess> | null;
          } = { handle: null };
          holdCancelReceipt = async () => {
            cancellationCalls++;
            await releaseReceipt.promise;
            if (rejectReceipt) {
              observedRejection.release();
              throw Error("fixture_cancel_receipt_rejected");
            }
          };
          if (closed) {
            allowFixtureProcessAt = root;
            fixtureProcessStarted = false;
            fixtureClose = null;
            fixtureKillRequests = 0;
            removalCallsAtFixtureClose = null;
            let stdout = "";
            f.startFixtureProcess = (argv) => {
              if (!isProvider(argv)) return null;
              assert.equal(ownedProcess.handle, null);
              ownedProcess.handle = startOwnedWindowsProcess(
                process.execPath,
                ["-e", fixtureScript],
                { SystemRoot: process.env.SystemRoot ?? "C:\\Windows" },
                null,
                {
                  workingDirectory: root,
                  observeStdout: (chunk) => {
                    stdout += chunk.toString("utf8");
                    if (stdout === childReadyMessage) providerRunning.release();
                  },
                },
              );
              return ownedProcess.handle;
            };
          } else {
            f.waitGate = async (argv) => {
              if (!isProvider(argv)) return;
              providerRunning.release();
              await releaseProvider.promise;
            };
            f.processTermination = false;
            f.terminationFilter = (argv) => !isProvider(argv);
          }
          f.observationFilter = (argv, result) => {
            if (
              cleanupUnknown &&
              providerResourceId &&
              argv[0] === "container" &&
              argv[1] === "rm" &&
              argv.at(-1) === providerResourceId &&
              result
            ) {
              // 代役Dockerに元の資源が残った失敗応答を作る。実Boxには触れない。
              f.ids.add(providerResourceId);
              cleanupRefusals++;
              return { ...result, status: 1 };
            }
            return filter(argv, result);
          };
          const cliSignals = ["SIGINT", "SIGTERM"] as const;
          const listenerCounts = cliSignals.map((signal) =>
            process.listenerCount(signal),
          );
          const binding = bindCliCancellationSignals(async () =>
            controller.abort(),
          );
          try {
            assert.equal(binding.status, "bound");
            assert.deepEqual(
              cliSignals.map((signal) => process.listenerCount(signal)),
              listenerCounts.map((count) => count + 1),
            );
            const started = await startWorkspaceWorkAttempt(
              access,
              { taskId, attemptId: admission.attemptId, workspaceId: "direct" },
              controller.signal,
            );
            assert.equal(started.status, "started", JSON.stringify(started));
            await Promise.race([
              providerRunning.promise,
              started.completion.then((result) => {
                assert.fail(
                  `provider_did_not_start: ${JSON.stringify(result)}`,
                );
              }),
            ]);
            const [stage] = readDockerStages();
            assert.ok(stage);
            providerResourceId = f.calls.find(isProvider)?.at(-1);
            assert.ok(providerResourceId);
            const hostFile = path.join(
              recoveryDirectory,
              `host-operation.${taskId}.${stage.identity.operationId}.json`,
            );
            const readHost = () =>
              JSON.parse(fs.readFileSync(hostFile, "utf8"));
            const originalHost = readHost();
            assert.equal(originalHost.attempt.taskId, taskId);
            assert.equal(originalHost.attempt.attemptId, admission.attemptId);
            if (closed) {
              assert.equal(fixtureProcessStarted, true);
              assert.equal(ownedProcess.handle?.closed(), false);
              assert.equal(fixtureClose, null);
            }
            // CLIが登録した関数を呼ぶ。試験プロセスへOS Signalは送らない。
            binding.listener();
            binding.listener();
            assert.equal(binding.cancellation.observerCount(), 1);
            assert.equal(cancellationCalls, 1);
            if (rejectReceipt) {
              releaseReceipt.release();
              await observedRejection.promise;
            }
            releaseProvider.release();
            // 取消応答が未着・失敗でも、試行は元実行の終了・回収から確定する。
            const settled = await started.completion;
            const saved = readWorkAttemptState(
              access,
              taskId,
              admission.attemptId,
            );
            assert.equal(saved.status, "available");
            assert.equal(f.calls.filter(isProvider).length, 1);
            assert.equal(readDockerStages().length, 1);
            assert.equal(stage.identity.executionSelection.role, "executor");
            assert.equal(cancellationCalls, 1);
            if (closed) {
              assert.equal(ownedProcess.handle?.closed(), true);
              assert.deepEqual(fixtureClose, { code: null, signal: "SIGKILL" });
              assert.equal(fixtureKillRequests, 1);
              assert.equal(removalCallsAtFixtureClose, 0);
              assert.ok(f.calls.some((argv) => argv.includes("rm")));
            }
            const host = readHost();
            assert.deepEqual(host.attempt, originalHost.attempt);
            if (closed && !cleanupUnknown) {
              assert.deepEqual(settled, { status: "settled" });
              assert.equal(saved.value.state, "terminal");
              assert.equal(saved.value.outcome, "cancelled");
              if (mode === "cancel_receipt_late")
                assert.deepEqual(stageFrames, []);
              assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
              assert.equal(f.ids.size, 0);
              assert.equal(host.record.phase, "terminal");
              assert.equal(host.record.cleanup, "confirmed");
            } else {
              assert.deepEqual(settled, {
                status: "unconfirmed",
                recoveryId: stage.operation.recoveryId,
              });
              assert.equal(saved.value.state, "dispatching");
              assert.ok(fs.existsSync(stage.file));
              assert.ok(
                fs
                  .readdirSync(path.join(area, "lock"))
                  .some((name) => name.startsWith("execution-model.dispatch.")),
              );
              assert.notEqual(host.record.cleanup, "confirmed");
              if (!closed) {
                assert.equal(
                  f.calls.some(
                    (argv) =>
                      argv[0] === "container" &&
                      argv[1] === "rm" &&
                      argv.at(-1) === providerResourceId,
                  ),
                  false,
                );
                assert.equal(f.ids.has(providerResourceId), true);
              }
              if (cleanupUnknown) {
                assert.ok(cleanupRefusals > 0);
                assert.equal(f.ids.has(providerResourceId), true);
                assert.deepEqual(stageFrames, []);
                assert.ok(diagnosticCollector);
                const savedStage = readDockerStages()[0];
                assert.ok(savedStage);
                const identity = diagnosticIdentity(savedStage);
                const captured = diagnosticCollector.finish(
                  admission.attemptId,
                  [stage.operation.recoveryId],
                  [identity],
                  [],
                  false,
                  true,
                );
                assert.ok(captured.closed);
                assert.deepEqual(captured.stages.events, []);
                assert.equal(captured.boundary.captureStatus, "captured");
                assert.equal(captured.boundary.events.length, 1);
                const [boundary] = captured.boundary.events;
                assert.ok(boundary);
                assert.equal(boundary.recoveryId, identity.recoveryId);
                assert.equal(boundary.processTreeTerminationObserved, true);
                assert.equal(boundary.containersAbsentObserved, false);
                assert.equal(boundary.cleanupConfirmed, false);
                assert.equal(settlementReasons.length, 1);
                assert.deepEqual(boundary.primaryFailure, settlementReasons[0]);
              }
            }
            assert.deepEqual(getEventListeners(controller.signal, "abort"), []);
          } finally {
            releaseProvider.release();
            releaseReceipt.release();
            f.startFixtureProcess = null;
            allowFixtureProcessAt = null;
            holdCancelReceipt = undefined;
            f.waitGate = null;
            f.observationFilter = null;
            f.terminationFilter = null;
            f.processTermination = true;
            const signalRelease = binding.unbind();
            const processToClose = ownedProcess.handle;
            if (processToClose && !processToClose.closed())
              assert.equal(await processToClose.terminateAndWait(5_000), true);
            assert.equal(signalRelease.status, "released");
            assert.deepEqual(
              cliSignals.map((signal) => process.listenerCount(signal)),
              listenerCounts,
            );
          }
          return;
        }
        f.observationFilter = filter;
        const target = {
          workspaceId: "direct",
          taskId,
          attemptId: admission.attemptId,
        };
        if (mode.startsWith("desktop_")) {
          const controller = new AbortController();
          startupSettingsUnavailable =
            mode === "desktop_settings_unavailable" ||
            mode === "desktop_settings_unavailable_revoked";
          if (mode === "desktop_settings_unavailable_revoked")
            beforeSettingsFailure = () => {
              authorized = false;
            };
          const calls: string[] = [];
          const beforeHost = () => {
            assert.deepEqual(fs.readdirSync(recoveryDirectory), []);
            assert.equal(f.calls.length, 0);
          };
          let starts = 0;
          const requestState =
            mode === "desktop_started" || mode === "desktop_request_issued"
              ? "issued"
              : mode === "desktop_request_unknown"
                ? "unknown"
                : "not_issued";
          const cleanupConfirmed = mode !== "desktop_cleanup_unknown";
          observeEnvironmentStart = async ({ signal, verifyBoundary }) => {
            assert.equal(++starts, 1);
            assert.equal(signal, controller.signal);
            // 引渡しの前に一度だけ本人を確認し、Docker環境の観測はその後に行う。
            assert.deepEqual(calls, ["principal_checked"]);
            beforeHost();
            assert.equal(verifyBoundary(), true);
            calls.push("engine_observed");
            // 次のmicrotaskまでHostは作らず、同じ起動の待機を解決する。
            await Promise.resolve();
            beforeHost();
            if (
              mode === "desktop_cancelled" ||
              mode === "desktop_authorization_signal"
            )
              controller.abort();
            if (mode === "desktop_revoked") authorized = false;
            if (
              mode === "desktop_cancelled" ||
              mode === "desktop_revoked" ||
              mode === "desktop_authorization_signal"
            )
              assert.equal(verifyBoundary(), false);
            if (mode === "desktop_started") calls.push("desktop_started");
            const blocked =
              mode === "desktop_blocked" ||
              mode === "desktop_observation_timeout" ||
              !cleanupConfirmed ||
              mode === "desktop_request_issued" ||
              mode === "desktop_request_unknown";
            if (!blocked) calls.push("startup_resolved");
            return {
              status: blocked ? "blocked" : "ready",
              reason:
                mode === "desktop_observation_timeout"
                  ? "docker_environment_start_timeout"
                  : blocked
                    ? "docker_environment_start_observation_unknown"
                    : "docker_environment_ready",
              requestState,
              engineReady: !blocked,
              cleanupConfirmed,
            };
          };
          try {
            const result = await startWorkspaceWorkAttempt(
              access,
              target,
              controller.signal,
              {
                confirmPrincipal: () => {
                  beforeHost();
                  calls.push("principal_checked");
                  // Hostの作成前の二回目だけ、本人を観測できない場合を作る。
                  if (
                    mode === "desktop_principal_unobservable" &&
                    calls.filter((call) => call === "principal_checked")
                      .length === 2
                  )
                    return "unknown";
                  return mode !== "desktop_principal_changed" && authorized;
                },
                // 権限の監視だけが止めた場合を、評価全体の取消と分けて渡す。
                ...(mode === "desktop_authorization_signal" && {
                  authorizationSignal: controller.signal,
                  scopeSignal: new AbortController().signal,
                }),
              },
            );
            if (result.status === "started")
              assert.deepEqual(await result.completion, { status: "settled" });
            assert.equal(
              starts,
              startupSettingsUnavailable || mode === "desktop_principal_changed"
                ? 0
                : 1,
            );
            if (mode === "desktop_ready" || mode === "desktop_started") {
              assert.equal(result.status, "started", JSON.stringify(result));
              assert.deepEqual(calls.slice(-2), [
                "startup_resolved",
                "principal_checked",
              ]);
              assert.ok(readDockerStages().length > 0);
            } else if (mode === "desktop_principal_unobservable") {
              // 引渡し後に本人を観測できなければ、失効とは別の理由で起動せずに閉じる。
              assert.deepEqual(result, {
                status: "closed",
                failureReason: "start_authorization_unobservable",
              });
              assert.deepEqual(calls.slice(-2), [
                "startup_resolved",
                "principal_checked",
              ]);
              const saved = readWorkAttemptState(
                access,
                taskId,
                target.attemptId,
              );
              assert.equal(saved.status, "available");
              assert.equal(saved.value.state, "terminal");
              assert.equal(saved.value.outcome, "failed");
              // 返した理由だけでなく、保存した理由も同じであることを確かめる。
              assert.equal(
                (saved.value as { failureReason?: string }).failureReason,
                "start_authorization_unobservable",
              );
              assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
            } else {
              // 取消は閉じた結果にしない。保存先の権限を失った場合は記録を失敗で閉じても、
              // 失効した呼出元へは結果を返さない。それ以外は起動前の失敗終端を閉じた結果として返す。
              assert.deepEqual(
                result,
                mode === "desktop_revoked" ||
                  mode === "desktop_settings_unavailable_revoked"
                  ? { status: "blocked", reason: "not_authorized" }
                  : mode === "desktop_cancelled"
                    ? {
                        status: "blocked",
                        reason: "docker_environment_start_boundary_unconfirmed",
                        manualRecoveryRequired:
                          !cleanupConfirmed || requestState !== "not_issued",
                      }
                    : {
                        status: "closed",
                        failureReason:
                          mode === "desktop_principal_changed" ||
                          mode === "desktop_authorization_signal"
                            ? "start_authorization_lapsed"
                            : startupSettingsUnavailable
                              ? "docker_environment_start_input_invalid"
                              : mode === "desktop_observation_timeout"
                                ? "docker_environment_start_timeout"
                                : "docker_environment_start_observation_unknown",
                      },
              );
              beforeHost();
              // 本人の確認は引渡しの前の一回だけで、Hostの作成前の確認には届かない。
              assert.equal(
                calls.filter((call) => call === "principal_checked").length,
                1,
              );
              assert.equal(calls[0], "principal_checked");
              authorized = true;
              const saved = readWorkAttemptState(
                access,
                taskId,
                target.attemptId,
              );
              assert.equal(saved.status, "available");
              assert.equal(saved.value.state, "terminal");
              assert.equal(
                saved.value.outcome,
                mode === "desktop_cancelled" ? "cancelled" : "failed",
              );
              // 引渡し後に保存先の権限を再確認できない場合は、結果を返さないが失効とは区別して保存する。
              // 確定した失効（本人不一致・権限の監視の中断）だけを失効として保存する。
              assert.equal(
                (saved.value as { failureReason?: string }).failureReason,
                mode === "desktop_cancelled"
                  ? undefined
                  : mode === "desktop_revoked" ||
                      mode === "desktop_settings_unavailable_revoked"
                    ? "start_authorization_unobservable"
                    : mode === "desktop_principal_changed" ||
                        mode === "desktop_authorization_signal"
                      ? "start_authorization_lapsed"
                      : startupSettingsUnavailable
                        ? "docker_environment_start_input_invalid"
                        : mode === "desktop_observation_timeout"
                          ? "docker_environment_start_timeout"
                          : "docker_environment_start_observation_unknown",
              );
              assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
            }
          } finally {
            startupSettingsUnavailable = false;
            beforeSettingsFailure = undefined;
            authorized = true;
            observeEnvironmentStart = undefined;
          }
          return;
        }
        if (mode === "provider_nonzero") {
          try {
            const started = await startWorkspaceWorkAttempt(
              access,
              target,
              new AbortController().signal,
            );
            assert.equal(started.status, "started", JSON.stringify(started));
            assert.deepEqual(await started.completion, { status: "settled" });
            assert.equal(started.isCancellable(), false);
            const saved = readWorkAttemptState(
              access,
              taskId,
              admission.attemptId,
            );
            assert.equal(saved.status, "available");
            assert.equal(saved.value.state, "terminal");
            assert.equal(saved.value.outcome, "failed");
            assert.deepEqual(providerStages, ["edit"]);
            const stages = readDockerStages();
            assert.equal(stages.length, 1);
            const stage = stages[0];
            assert.ok(stage);
            assert.equal(
              stage.identity.recoveryCorrelationId,
              admission.attemptId,
            );
            assert.equal(stage.operation.phase, "terminal");
            assert.equal(
              stage.operation.outcome.reason,
              "provider_process_exit_nonzero",
            );
            assert.equal(stage.operation.outcome.cleanupConfirmed, true);
            assert.equal(stage.operation.lease, "released");
            assert.deepEqual(stage.obligations, []);
            const host = JSON.parse(
              fs.readFileSync(
                path.join(
                  recoveryDirectory,
                  `host-operation.${taskId}.${stage.identity.operationId}.json`,
                ),
                "utf8",
              ),
            );
            assert.equal(host.attempt.attemptId, admission.attemptId);
            assert.equal(host.record.phase, "terminal");
            assert.equal(host.record.cleanup, "confirmed");
            assert.equal(f.ids.size, 0);
            assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
            const publicResult = JSON.stringify(saved.value);
            assert.equal(
              publicResult.includes("fixture-private-output"),
              false,
            );
            assert.equal(publicResult.includes(root), false);
          } finally {
            f.observationFilter = null;
          }
          return;
        }
        if (reviewDecision) {
          const settings = path.join(area, "config", "coordinator.json");
          fs.writeFileSync(
            settings,
            JSON.stringify({
              schemaRevision: 1,
              historyRetentionDays: 30,
              independentReviewRoundLimit: 1,
            }),
          );
          const signal = new AbortController().signal;
          const first = await startWorkspaceWorkAttempt(access, target, signal);
          assert.equal(first.status, "started", JSON.stringify(first));
          assert.deepEqual(await first.completion, { status: "settled" });
          assert.deepEqual(providerStages, [
            "edit",
            "review",
            "edit",
            "review",
          ]);
          assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
          const taskFile = path.join(area, "works", "tasks", `${taskId}.json`);
          const originalAttempt = JSON.parse(fs.readFileSync(taskFile, "utf8"))
            .attempts[0];
          assert.equal(originalAttempt.state, "paused");
          assert.equal(originalAttempt.reviewWait.review.roundCount, 1);
          const id = originalAttempt.reviewWait.decisionId;
          assert.ok(
            fs.existsSync(path.join(area, "works", "decisions", `${id}.json`)),
          );
          assert.equal(
            executeRepositoryWorkDecision(access, {
              kind: "answer",
              id,
              input: {
                selectedOption: mode === "review_resume" ? "resume" : "cancel",
                comment: null,
              },
            }).status,
            "saved",
          );
          const queued: WorkDecisionResume[] = [];
          const applied = executeRepositoryWorkDecision(
            access,
            { kind: "apply", id },
            {
              canQueue: true,
              onQueued: (receipt) => queued.push(receipt),
            },
          );
          assert.equal(applied.status, "applied", JSON.stringify(applied));
          if (mode === "review_resume") {
            assert.equal(queued.length, 1);
            const receipt = queued[0];
            assert.ok(receipt);
            assert.equal(receipt.attemptId, admission.attemptId);
            assert.equal(receipt.reviewDecisionId, id);
            fs.writeFileSync(
              settings,
              JSON.stringify({
                schemaRevision: 1,
                historyRetentionDays: 30,
                independentReviewRoundLimit: 4,
              }),
            );
            const resumed = await startWorkspaceWorkAttempt(
              access,
              target,
              signal,
              {
                previousLaunchGeneration: receipt.previousLaunchGeneration,
                reviewDecisionId: receipt.reviewDecisionId,
              },
            );
            assert.equal(resumed.status, "started", JSON.stringify(resumed));
            assert.deepEqual(await resumed.completion, { status: "settled" });
            assert.deepEqual(providerStages, [
              "edit",
              "review",
              "edit",
              "review",
              "edit",
              "review",
            ]);
            assert.ok(f.inputBodies.some((body) => body?.includes("指摘 2")));
          } else {
            assert.deepEqual(queued, []);
            assert.deepEqual(providerStages, [
              "edit",
              "review",
              "edit",
              "review",
            ]);
          }
          const { attempts } = JSON.parse(fs.readFileSync(taskFile, "utf8"));
          assert.equal(attempts.length, 1);
          assert.equal(attempts[0].id, admission.attemptId);
          assert.equal(
            attempts[0].outcome,
            mode === "review_resume" ? "completed" : "failed",
          );
          assert.equal(
            attempts[0].reviewDetails.summary,
            mode === "review_resume" ? "最終所見だけ" : "中間所見 2",
          );
          assert.equal(
            readDockerStages().length,
            mode === "review_resume" ? 6 : 4,
          );
          assert.equal(
            fs
              .readdirSync(recoveryDirectory)
              .some((name) => name.startsWith("work-completion.")),
            false,
          );
          assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
          return;
        }
        if (
          providerHandoff ||
          mode === "review_phases" ||
          mode === "merge_conflict"
        ) {
          const start = await startWorkspaceWorkAttempt(
            access,
            target,
            new AbortController().signal,
          );
          assert.equal(start.status, "started", JSON.stringify(start));
          const completed = await start.completion;
          if (providerHandoff && isolationObservationError)
            throw isolationObservationError;
          const recovery = path.join(area, "recovery");
          const phases = fs
            .readdirSync(recovery)
            .filter((name) => name.startsWith("docker-task."))
            .map((name) => {
              const { operation } = JSON.parse(
                fs.readFileSync(path.join(recovery, name), "utf8"),
              );
              return {
                phase: operation.phase,
                lease: operation.lease,
                failure: operation.primaryFailure?.reason,
                outcome: operation.outcome?.status,
              };
            });
          assert.deepEqual(
            completed,
            { status: "settled" },
            JSON.stringify({
              providerStages,
              phases,
              settlementReasons,
              effects: f.calls.map((argv) => argv[0]),
            }),
          );
          assert.equal(start.isCancellable(), false);
          assert.equal(f.ids.size, 0);
          assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
          const taskFile = path.join(area, "works", "tasks", `${taskId}.json`);
          const task = JSON.parse(fs.readFileSync(taskFile, "utf8"));
          assert.equal(
            task.attempts[0].outcome,
            "completed",
            JSON.stringify({
              providerStages,
              phases,
              review: task.attempts[0].review,
            }),
          );
          assert.deepEqual(task.attempts[0].review, {
            decision: "approved",
            findingCount: 0,
            roundCount: mode === "review_phases" ? 2 : 0,
          });
          assert.deepEqual(task.attempts[0].reviewDetails, {
            summary: "最終所見だけ",
            findings: [],
          });
          assert.equal(JSON.stringify(task).includes("中間所見"), false);
          if (providerHandoff) {
            assert.deepEqual(providerStages, ["edit", "review"]);
            assert.equal(stageFrames.length, 2);
            assert.deepEqual(stageReleasesAtNotice, [1, 2]);
            const firstStage = JSON.parse(stageFrames[0] ?? "");
            const lastStage = JSON.parse(stageFrames[1] ?? "");
            assert.equal(firstStage.provider, "codex");
            assert.equal(lastStage.provider, "claude");
            assert.equal(firstStage.recoveryCorrelationId, admission.attemptId);
            assert.equal(lastStage.recoveryCorrelationId, admission.attemptId);
            const diagnostic = inspectTaskStageDiagnostic(
              firstStage.diagnostic,
            );
            assert.equal(diagnostic?.taskRole, "executor");
            assert.equal(diagnostic.result.reportedPathCount, 1);
            assert.ok(diagnostic.result.providerExecutionObservation);
            assert.deepEqual(diagnostic, firstStage.diagnostic);
            assert.deepEqual(
              inspectTaskStageDiagnostic(lastStage.diagnostic),
              lastStage.diagnostic,
            );
            const edit = executionSelection("executor");
            const review = executionSelection("independent_reviewer");
            assert.deepEqual(
              handoffInputs.map(
                ({ provider, model, workspaceReadOnly, providerHome }) => ({
                  provider,
                  model,
                  workspaceReadOnly,
                  providerHome,
                }),
              ),
              [
                {
                  provider: "codex",
                  model: edit.modelIdentifier,
                  workspaceReadOnly: false,
                  providerHome: "codex",
                },
                {
                  provider: "claude",
                  model: review.modelIdentifier,
                  workspaceReadOnly: true,
                  providerHome: "claude",
                },
              ],
            );
            assert.equal(
              new Set(handoffInputs.map(({ controller }) => controller)).size,
              2,
            );
            const attempt = task.attempts[0];
            assert.equal(task.attempts.length, 1);
            assert.equal(attempt.id, admission.attemptId);
            assertCompletedDockerStages([
              {
                taskId,
                id: attempt.id,
                launchGeneration: attempt.launchGeneration,
              },
            ]);
            const stages = readDockerStages();
            assert.deepEqual(
              stages
                .map(({ identity }) => {
                  const { role, provider, modelIdentifier } =
                    identity.executionSelection;
                  return { role, provider, modelIdentifier };
                })
                .sort((left, right) => left.role.localeCompare(right.role)),
              [
                {
                  role: edit.role,
                  provider: edit.provider,
                  modelIdentifier: edit.modelIdentifier,
                },
                {
                  role: review.role,
                  provider: review.provider,
                  modelIdentifier: review.modelIdentifier,
                },
              ],
            );
            const operationId: unknown = stages[0]?.identity.operationId;
            assert.ok(typeof operationId === "string");
            for (const { managementDirectory } of handoffInputs) {
              assert.equal(
                path
                  .relative(
                    path.join(area, "coordinator", operationId),
                    managementDirectory,
                  )
                  .startsWith(".."),
                false,
              );
              assert.equal(fs.existsSync(managementDirectory), false);
            }
            assert.equal(
              fs.existsSync(path.join(area, "coordinator", operationId)),
              false,
            );
            const detail = readWorkAttemptDetail(
              access,
              taskId,
              admission.attemptId,
            );
            assert.equal(detail.status, "available");
            assert.ok("reviewDetails" in detail.value);
            assert.deepEqual(detail.value.reviewDetails, {
              summary: "最終所見だけ",
              findings: [],
            });
            const status = readWorkAttemptState(
              access,
              taskId,
              admission.attemptId,
            );
            assert.equal(status.status, "available");
            assert.equal(Object.hasOwn(status.value, "reviewDetails"), false);
            assert.deepEqual(
              readWorkAttemptDetail(
                { ...access, revalidate: () => false },
                taskId,
                admission.attemptId,
              ),
              { status: "blocked", reason: "not_authorized" },
            );
            assert.equal(
              fs.readFileSync(path.join(root, "sample.txt"), "utf8"),
              "codex edited\n",
            );
          } else if (mode === "review_phases") {
            assert.deepEqual(providerStages, [
              "edit",
              "review",
              "edit",
              "review",
              "edit",
              "review",
            ]);
            assert.ok(f.inputBodies.some((body) => body?.includes("指摘 1")));
            assert.ok(f.inputBodies.some((body) => body?.includes("指摘 2")));
            assert.equal(stageFrames.length, 6);
            assert.deepEqual(stageReleasesAtNotice, [1, 2, 3, 4, 5, 6]);
            const stages = readDockerStages();
            for (const [index, frame] of stageFrames.entries()) {
              const round = Math.floor(index / 2);
              const reviewer = index % 2 === 1;
              const role = reviewer ? "independent_reviewer" : "executor";
              const saved = stages.find(
                ({ identity }) =>
                  identity.taskAttempt === round &&
                  identity.executionSelection.role === role,
              );
              assert.ok(saved);
              assert.deepEqual(JSON.parse(frame), {
                event: "coordinator_task_stage_observed",
                provider: saved.identity.executionSelection.provider,
                taskRole: reviewer ? "reviewer" : "executor",
                operationId: saved.identity.operationId,
                taskAttempt: round,
                recoveryCorrelationId: admission.attemptId,
                diagnostic: reviewer
                  ? {
                      taskRole: "reviewer",
                      decision: round < 2 ? "changes_requested" : "approved",
                      findingCount: round < 2 ? 1 : 0,
                      categoryCounts: [0, round < 2 ? 1 : 0, 0, 0],
                    }
                  : {
                      taskRole: "executor",
                      result: {
                        reportedPathCount: 1,
                        providerExecutionObservation: null,
                      },
                    },
              });
            }
          } else {
            assert.deepEqual(providerStages, ["edit", "review"]);
            const prompts = f.inputBodies.filter((body) =>
              body?.includes("This workspace has a Git merge in progress"),
            );
            assert.equal(prompts.length, 2);
            assert.ok(
              prompts.every((prompt) => prompt?.includes('["sample.txt"]')),
            );
            assert.match(
              prompts[0] ?? "",
              /Do not make unrelated edits, stage files, commit, or modify Git metadata/u,
            );
            assert.match(
              prompts[1] ?? "",
              /check the listed files for unresolved conflict markers/u,
            );
            assert.equal(
              fs.readFileSync(path.join(root, "sample.txt"), "utf8"),
              "resolved\n",
            );
            assert.equal(
              stagePaths(repo.capability, { paths: ["sample.txt"] }).status,
              "completed",
            );
            assert.equal(
              commitChanges(repo.capability, { message: "resolve merge" })
                .status,
              "completed",
            );
            assert.equal(
              git("show", "-s", "--format=%P").toString().trim().split(" ")
                .length,
              2,
            );
          }
          if (providerHandoff || mode === "review_phases") {
            const stageNumber = ({
              identity,
            }: ReturnType<typeof readDockerStages>[number]) =>
              2 * identity.taskAttempt +
              (identity.executionSelection.role === "independent_reviewer"
                ? 1
                : 0);
            const stages = readDockerStages().sort(
              (left, right) => stageNumber(left) - stageNumber(right),
            );
            assert.equal(stages.length, providerHandoff ? 2 : 6);
            if (diagnosticCollector) {
              const identities = stages.map(diagnosticIdentity);
              const captured = diagnosticCollector.finish(
                admission.attemptId,
                identities.map(({ recoveryId }) => recoveryId),
                identities,
                [],
                true,
                true,
              );
              assert.ok(captured.closed);
              assert.equal(captured.stages.captureStatus, "captured");
              assert.equal(captured.stages.events.length, stages.length);
              assert.equal(captured.boundary.captureStatus, "captured");
              assert.deepEqual(
                captured.boundary.events.map(({ recoveryId }) => recoveryId),
                identities.map(({ recoveryId }) => recoveryId),
              );
              assert.ok(
                captured.boundary.events.every((item) => item.cleanupConfirmed),
              );
            }
            const first = stages[0];
            const second = stages[1];
            const last = stages.at(-1);
            assert.ok(first && second && last);
            const operationId = first.identity.operationId;
            assert.match(operationId, /^OP-[0-9]+$/u);
            for (const [index, stage] of stages.entries()) {
              assert.equal(stageNumber(stage), index);
              assert.equal(
                stage.identity.executionSelection.role,
                index % 2 === 0 ? "executor" : "independent_reviewer",
              );
              assert.deepEqual(
                stage.identity.executionSelection,
                (index % 2 === 0 ? first : second).identity.executionSelection,
              );
              assert.equal(stage.identity.operationId, operationId);
              assert.equal(
                stage.identity.recoveryCorrelationId,
                admission.attemptId,
              );
              assert.equal(stage.operation.phase, "terminal");
              assert.equal(stage.operation.lease, "released");
              assert.equal(stage.operation.outcome.cleanupConfirmed, true);
              assert.match(
                stage.identity.stableLogicalHomeBindingHash,
                /^[a-f0-9]{64}$/u,
              );
            }
            const hostFile = path.join(
              recoveryDirectory,
              `host-operation.${taskId}.${operationId}.json`,
            );
            const completion = path.join(
              recoveryDirectory,
              `work-completion.${operationId}.json`,
            );
            const hostBytes = fs.readFileSync(hostFile);
            const host = JSON.parse(hostBytes.toString("utf8"));
            const proofBytes = fs.readFileSync(completion);
            const proof = JSON.parse(proofBytes.toString("utf8"));
            const attempt = {
              taskId,
              attemptId: admission.attemptId,
              workspaceId: "direct",
              launchGeneration: task.attempts[0].launchGeneration,
            };
            const sha256 = (bytes: Buffer) =>
              createHash("sha256").update(bytes).digest("hex");
            assert.deepEqual(host.attempt, attempt);
            assert.deepEqual(proof, {
              binding: host.binding,
              attempt,
              completedAt: proof.completedAt,
              hostPayloadSha256: sha256(hostBytes),
              docker: {
                scope: "stage",
                records: stages.map(({ identity, operation, bytes }) => ({
                  recoveryId: operation.recoveryId,
                  payloadSha256: sha256(bytes),
                  home: identity.stableLogicalHomeBindingHash,
                })),
              },
            });
            const expiry =
              Date.parse(proof.completedAt) + 14 * 24 * 60 * 60 * 1000;
            assert.ok(Number.isFinite(expiry));
            const queueFile = path.join(
              area,
              "workspaces",
              "direct",
              "queue.json",
            );
            const savedTask = fs.readFileSync(taskFile);
            const savedQueue = fs.readFileSync(queueFile);
            const sweep = (now: number) =>
              retireCompletedWorkRecords(
                {
                  directory: root,
                  binding: host.binding,
                  isCurrent: access.revalidate,
                },
                now,
              );
            const verifyRetained = () => {
              assert.deepEqual(fs.readFileSync(hostFile), hostBytes);
              assert.deepEqual(fs.readFileSync(completion), proofBytes);
              assert.deepEqual(fs.readFileSync(taskFile), savedTask);
              assert.deepEqual(fs.readFileSync(queueFile), savedQueue);
            };
            const encode = (value: unknown) =>
              `${JSON.stringify(value, null, 2)}\n`;
            const foreignPending = (operationNonce: string) => {
              const record = JSON.parse(last.bytes.toString("utf8"));
              assert.equal(encode(record), last.bytes.toString("utf8"));
              assert.equal(
                `${JSON.stringify(last.identity)}\n`,
                record.operation.identityJson,
              );
              const identity = {
                ...last.identity,
                operationId:
                  operationId === "OP-990001" ? "OP-990002" : "OP-990001",
                operationNonce,
              };
              const identityJson = `${JSON.stringify(identity)}\n`;
              const identitySha256 = sha256(Buffer.from(identityJson, "utf8"));
              const home = identity.stableLogicalHomeBindingHash;
              const recordFile = path.join(
                recoveryDirectory,
                `docker-task.${taskId}.${operationNonce}.${home.slice(0, 32)}.json`,
              );
              const bytes = Buffer.from(
                encode({
                  ...record,
                  operation: {
                    ...record.operation,
                    identityJson,
                    identitySha256,
                    recoveryId: `docker-task.${operationNonce}`,
                  },
                }),
                "utf8",
              );
              return { recordFile, pending: `${recordFile}.pending`, bytes };
            };
            assert.deepEqual(await sweep(expiry - 1), {
              status: "completed",
              retired: 0,
              unresolvedLocks: [],
            });
            verifyRetained();
            for (const stage of stages)
              assert.deepEqual(fs.readFileSync(stage.file), stage.bytes);
            if (mode === "review_phases") {
              // 後段の確定版だけをずらしても、照合済みの前段を消さない。
              const changed = JSON.parse(last.bytes.toString("utf8"));
              assert.equal(typeof changed.revision, "number");
              fs.writeFileSync(
                last.file,
                encode({ ...changed, revision: changed.revision + 1 }),
              );
              try {
                assert.deepEqual(await sweep(expiry), {
                  status: "completed",
                  retired: 0,
                  unresolvedLocks: [],
                });
                verifyRetained();
                for (const stage of stages.slice(0, -1))
                  assert.deepEqual(fs.readFileSync(stage.file), stage.bytes);
                assert.equal(
                  JSON.parse(fs.readFileSync(last.file, "utf8")).revision,
                  changed.revision + 1,
                );
              } finally {
                fs.writeFileSync(last.file, last.bytes);
              }
              // basenameが同じ途中版は、別Hostの正準本文でも後段の確定不在にしない。
              const foreign = foreignPending(last.identity.operationNonce);
              assert.equal(foreign.recordFile, last.file);
              const displaced = path.join(
                recoveryDirectory,
                "fixture-last-stage.saved",
              );
              fs.writeFileSync(foreign.pending, foreign.bytes, { flag: "wx" });
              try {
                fs.renameSync(last.file, displaced);
                try {
                  assert.throws(() => fs.lstatSync(last.file), {
                    code: "ENOENT",
                  });
                  assert.deepEqual(await sweep(expiry), {
                    status: "completed",
                    retired: 0,
                    unresolvedLocks: [],
                  });
                  verifyRetained();
                  for (const stage of stages.slice(0, -1))
                    assert.deepEqual(fs.readFileSync(stage.file), stage.bytes);
                  assert.throws(() => fs.lstatSync(last.file), {
                    code: "ENOENT",
                  });
                  assert.deepEqual(
                    fs.readFileSync(foreign.pending),
                    foreign.bytes,
                  );
                  assert.deepEqual(fs.readFileSync(displaced), last.bytes);
                } finally {
                  fs.renameSync(displaced, last.file);
                }
              } finally {
                fs.unlinkSync(foreign.pending);
              }
              // 二件目の除去前で一度止める。先頭の確定不存在を残して、同じ証跡から続ける。
              const unlink = fs.unlinkSync;
              const fault = caseContext.mock.method(
                fs,
                "unlinkSync",
                (file: fs.PathLike) => {
                  if (file === second.file)
                    throw Error("fixture_second_stage_unlink_failed");
                  return unlink(file);
                },
              );
              try {
                assert.deepEqual(await sweep(expiry), {
                  status: "unconfirmed",
                  retired: 0,
                  unresolvedLocks: [],
                });
              } finally {
                fault.mock.restore();
              }
              assert.equal(fs.existsSync(first.file), false);
              for (const stage of stages.slice(1))
                assert.deepEqual(fs.readFileSync(stage.file), stage.bytes);
              verifyRetained();
            }
            // 同じ方法で作った別basenameの途中版は、内容を正準として読み、別Hostなので掃除しない。
            const unrelated = providerHandoff
              ? foreignPending("00000000-0000-4000-8000-eeeeeeeeeeee")
              : null;
            if (unrelated) {
              assert.ok(
                stages.every(({ file }) => file !== unrelated.recordFile),
              );
              fs.writeFileSync(unrelated.pending, unrelated.bytes, {
                flag: "wx",
              });
            }
            try {
              assert.deepEqual(await sweep(expiry), {
                status: "completed",
                retired: 1,
                unresolvedLocks: [],
              });
              if (unrelated)
                assert.deepEqual(
                  fs.readFileSync(unrelated.pending),
                  unrelated.bytes,
                );
            } finally {
              if (unrelated) fs.unlinkSync(unrelated.pending);
            }
            for (const stage of stages)
              assert.equal(fs.existsSync(stage.file), false);
            assert.equal(fs.existsSync(hostFile), false);
            assert.equal(fs.existsSync(completion), false);
            assert.deepEqual(fs.readFileSync(taskFile), savedTask);
            assert.deepEqual(fs.readFileSync(queueFile), savedQueue);
            assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
          }
          return;
        }
        if (refuseDockerStart) {
          const other = processCleanupUnknown
            ? (() => {
                const workspaceId = randomUUID();
                const needs = workspaceWorktreeTarget(workspaceId);
                const repository = getRepository(root);
                assert.equal(repository.status, "completed");
                const baseCommit = execFileSync("git", ["rev-parse", "HEAD"], {
                  cwd: root,
                  encoding: "utf8",
                }).trim();
                const created = createAuthorizedWorkWorkspace(
                  root,
                  workspaceId,
                  "separate-workspace",
                  access.revalidate,
                  () =>
                    createWorktree(repository.capability, {
                      ...needs,
                      baseCommit,
                    }),
                );
                assert.equal(
                  created.status,
                  "completed",
                  JSON.stringify(created),
                );
                const secondaryTaskId = createTask("別WorkspaceのTask", null);
                const requested = admitAuthorizedWorkAttempt(
                  access,
                  {
                    requester: {
                      kind: "local",
                      principalId: access.principalId,
                    },
                    kind: "task",
                    taskId: secondaryTaskId,
                    workspaceId,
                  },
                  () => true,
                );
                assert.equal(requested.status, "queued");
                return {
                  taskId: secondaryTaskId,
                  attemptId: requested.attemptId,
                  workspaceId,
                };
              })()
            : undefined;
          const open = fs.openSync;
          const close = fs.closeSync;
          const fsync = fs.fsyncSync;
          let dispatchDescriptor: number | undefined;
          let homeDescriptor: number | undefined;
          let homeCloseRejected = false;
          let dispatchClosed = false;
          let homeRequests = 0;
          const openFault = caseContext.mock.method(
            fs,
            "openSync",
            (...args: Parameters<typeof open>) => {
              const name =
                typeof args[0] === "string" ? path.basename(args[0]) : "";
              if (
                name.startsWith("executor.provider-home.") &&
                args[1] === "wx+"
              ) {
                homeRequests++;
                if (processCleanupUnknown) {
                  homeDescriptor = open(...args);
                  return homeDescriptor;
                }
                if (mode === "docker_start_refused_revoked") authorized = false;
                throw Object.assign(Error("fixture_home_start_refused"), {
                  code: "EACCES",
                });
              }
              const fd = open(...args);
              if (
                name.startsWith("execution-model.dispatch.") &&
                args[1] === "wx+"
              )
                dispatchDescriptor = fd;
              return fd;
            },
          );
          const failHomeInitialization = caseContext.mock.method(
            fs,
            "fsyncSync",
            (fd: number) => {
              if (fd === homeDescriptor)
                throw Error("fixture_home_write_unknown");
              fsync(fd);
            },
          );
          const observeClose = caseContext.mock.method(
            fs,
            "closeSync",
            (fd: number) => {
              if (fd === homeDescriptor) {
                homeCloseRejected = true;
                throw Error("fixture_home_close_unknown");
              }
              close(fd);
              if (fd === dispatchDescriptor) dispatchClosed = true;
            },
          );
          try {
            const result = await startWorkspaceWorkAttempt(
              access,
              target,
              new AbortController().signal,
            );
            assert.equal(homeRequests, 1);
            assert.equal(f.calls.length, 0);
            assert.notEqual(dispatchDescriptor, undefined);
            assert.equal(dispatchClosed, true);
            const lockDirectory = path.join(area, "lock");
            const dispatch = fs
              .readdirSync(lockDirectory)
              .filter((name) => name.startsWith("execution-model.dispatch."));
            assert.equal(dispatch.length, 1);
            const [dispatchFile] = dispatch;
            assert.ok(dispatchFile);
            const generation = JSON.parse(
              fs.readFileSync(path.join(lockDirectory, dispatchFile), "utf8"),
            ).generation;
            const recovery = path.join(area, "recovery");
            const files = fs.readdirSync(recovery);
            const work = files.find((name) => name.startsWith("work-write."));
            const docker = files.find((name) =>
              name.startsWith("docker-task."),
            );
            assert.ok(work && docker);
            const dockerRecoveryId = JSON.parse(
              fs.readFileSync(path.join(recovery, docker), "utf8"),
            ).operation.recoveryId;
            assert.equal(typeof dockerRecoveryId, "string");
            const record = JSON.parse(
              fs.readFileSync(path.join(recovery, work), "utf8"),
            );
            assert.equal(typeof record.id, "string");
            assert.equal(
              work,
              workWriteRecoveryFixtureName(record.id, `t-${taskId}`),
            );
            assert.deepEqual(
              record.locks.map(
                (item: { generation: string }) => item.generation,
              ),
              [generation],
            );
            assert.deepEqual(
              readWorkWriteRecovery(
                {
                  purpose: "recovery",
                  root: access.root,
                  revalidate: () => true,
                },
                record.id,
              ),
              {
                status: "recorded",
                lockCount: 1,
                gitIgnoreRecoveryRequired: false,
                attempt: { kind: "attempt", ...target },
              },
            );
            assert.deepEqual(
              result,
              mode === "docker_start_refused_revoked"
                ? { status: "unconfirmed" }
                : {
                    status: "unconfirmed",
                    recoveryId: dockerRecoveryId,
                  },
            );
            const task = JSON.parse(
              fs.readFileSync(
                path.join(area, "works", "tasks", `${taskId}.json`),
                "utf8",
              ),
            );
            assert.equal(task.attempts[0]?.state, "dispatching");
            assert.equal(task.attempts[0]?.launchGeneration, generation);
            if (other) {
              assert.equal(homeCloseRejected, true);
              const otherTask = path.join(
                area,
                "works",
                "tasks",
                `${other.taskId}.json`,
              );
              const otherQueue = path.join(
                area,
                "workspaces",
                other.workspaceId,
                "queue.json",
              );
              const before = [otherTask, otherQueue].map((file) =>
                fs.readFileSync(file),
              );
              assert.deepEqual(
                await startWorkspaceWorkAttempt(
                  access,
                  other,
                  new AbortController().signal,
                ),
                { status: "blocked", reason: "execution_unavailable" },
              );
              assert.equal(homeRequests, 1);
              assert.equal(f.calls.length, 0);
              assert.deepEqual(fs.readdirSync(recovery).sort(), files.sort());
              assert.deepEqual(
                [otherTask, otherQueue].map((file) => fs.readFileSync(file)),
                before,
              );
              assert.equal(
                JSON.parse(fs.readFileSync(path.join(recovery, docker), "utf8"))
                  .operation.recoveryId,
                dockerRecoveryId,
              );
            }
          } finally {
            openFault.mock.restore();
            failHomeInitialization.mock.restore();
            observeClose.mock.restore();
            if (homeDescriptor !== undefined) close(homeDescriptor);
            f.observationFilter = null;
          }
          return;
        }
        if (mode === "handoff_principal_unobservable") {
          // 引渡しの前に開始者を判定できない場合は閉じず、受付済みのまま次のきっかけに任せる。
          const queueFile = path.join(
            area,
            "workspaces",
            "direct",
            "queue.json",
          );
          const queueBefore = fs.readFileSync(queueFile, "utf8");
          observeEnvironmentStart = async () =>
            assert.fail("開始者を判定できない場合はDockerを観測しない");
          try {
            const prepared = await prepareWorkspaceWorkAttempt(
              access,
              "direct",
              { taskId, attemptId: admission.attemptId },
              "standalone",
              new AbortController().signal,
              undefined,
              () => "unknown",
            );
            assert.equal(prepared.status, "blocked");
            assert.equal(
              "reason" in prepared ? prepared.reason : undefined,
              "not_authorized",
            );
            assert.equal(
              "principalUnobservable" in prepared &&
                prepared.principalUnobservable,
              true,
            );
            assert.equal(
              "principalLapsed" in prepared && prepared.principalLapsed,
              false,
            );
            // 判定の例外も同じく判定不能として扱い、閉じない。
            const started = await startWorkspaceWorkAttempt(
              access,
              target,
              new AbortController().signal,
              {
                confirmPrincipal: () => {
                  throw new Error("principal_unavailable");
                },
              },
            );
            assert.deepEqual(started, {
              status: "blocked",
              reason: "not_authorized",
            });
          } finally {
            observeEnvironmentStart = undefined;
          }
          const task = JSON.parse(
            fs.readFileSync(
              path.join(area, "works", "tasks", `${taskId}.json`),
              "utf8",
            ),
          );
          assert.equal(task.attempts[0]?.id, admission.attemptId);
          assert.equal(task.attempts[0]?.state, "accepted");
          assert.equal(task.attempts[0]?.launchGeneration, undefined);
          assert.equal(task.attempts[0]?.failureReason, undefined);
          assert.equal(fs.readFileSync(queueFile, "utf8"), queueBefore);
          assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
          const recoveryDirectory = path.join(area, "recovery");
          assert.deepEqual(
            fs.existsSync(recoveryDirectory)
              ? fs.readdirSync(recoveryDirectory)
              : [],
            [],
          );
          assert.equal(f.calls.length, 0);
          return;
        }
        if (
          mode === "handoff_recovery" ||
          mode === "handoff_cancel_during_queue_retry" ||
          mode === "handoff_identity_changed" ||
          mode === "handoff_access_revoked"
        ) {
          const lockDirectory = path.join(area, "lock");
          const queueLockName = `execution-model.queue.${createHash("sha256").update("direct").digest("hex")}.lock`;
          const queueFile = path.join(
            area,
            "workspaces",
            "direct",
            "queue.json",
          );
          const guard = acquireLock({
            directory: lockDirectory,
            name: queueLockName,
            identity: "fixture-contender",
          });
          assert.equal(guard.status, "acquired");
          let released = false;
          let releaseTaskLock: Promise<boolean> | undefined;
          const controller = new AbortController();
          let queueOpens = 0;
          let startupCalls = 0;
          if (mode === "handoff_cancel_during_queue_retry") {
            observeEnvironmentStart = async () => {
              startupCalls++;
              assert.fail("引渡し待ちの取消後はDockerを観測しない");
            };
            caseContext.after(() => {
              observeEnvironmentStart = undefined;
            });
          }
          const open = fs.openSync;
          const fault = caseContext.mock.method(
            fs,
            "openSync",
            (...args: Parameters<typeof open>) => {
              if (
                args[0] === path.join(lockDirectory, queueLockName) &&
                args[1] === "wx+"
              ) {
                queueOpens += 1;
                if (mode === "handoff_cancel_during_queue_retry") {
                  if (queueOpens === 1)
                    queueMicrotask(() => controller.abort());
                  if (queueOpens === 6) released = guard.lock.release();
                } else if (mode === "handoff_recovery" && queueOpens === 1) {
                  released = guard.lock.release();
                  fs.writeFileSync(`${queueFile}.pending`, "[]\n", {
                    flag: "wx",
                  });
                }
              }
              return open(...args);
            },
          );
          try {
            const starting = startWorkspaceWorkAttempt(
              access,
              target,
              controller.signal,
              mode === "handoff_identity_changed" ||
                mode === "handoff_access_revoked"
                ? {
                    stopSettlement: new AbortController().signal,
                    confirmPrincipal: () => {
                      const holder = acquireLock({
                        directory: path.join(area, "lock"),
                        name: `execution-model.task.${createHash("sha256").update(taskId).digest("hex")}.lock`,
                        identity: "fixture-contender",
                      });
                      if (holder.status === "acquired") {
                        releaseTaskLock = new Promise((resolve) => {
                          // 閉じる処理の待ち直しの上限（約0.4秒）より短く保持し、
                          // 排他の解放を待ってから閉じることを確かめる。
                          setTimeout(() => resolve(holder.lock.release()), 150);
                        });
                      }
                      if (mode === "handoff_access_revoked") authorized = false;
                      return false;
                    },
                  }
                : undefined,
            );
            if (
              mode === "handoff_identity_changed" ||
              mode === "handoff_access_revoked"
            ) {
              released = guard.lock.release();
              assert.equal(released, true);
            }
            const result = await starting;
            if (mode === "handoff_cancel_during_queue_retry") {
              assert.equal(startupCalls, 0);
              assert.equal(queueOpens, 6);
              assert.equal(released, true);
              assert.deepEqual(result, {
                status: "blocked",
                reason: "execution_unavailable",
              });
              assert.deepEqual(
                JSON.parse(fs.readFileSync(queueFile, "utf8")),
                [],
              );
              const { attempts } = JSON.parse(
                fs.readFileSync(
                  path.join(area, "works", "tasks", `${taskId}.json`),
                  "utf8",
                ),
              );
              assert.equal(attempts.length, 1);
              assert.equal(attempts[0].id, admission.attemptId);
              assert.equal(attempts[0].state, "terminal");
              assert.equal(attempts[0].outcome, "cancelled");
              assert.deepEqual(fs.readdirSync(lockDirectory), []);
              assert.deepEqual(fs.readdirSync(recoveryDirectory), []);
              assert.equal(f.calls.length, 0);
              return;
            }
            if (
              mode === "handoff_identity_changed" ||
              mode === "handoff_access_revoked"
            ) {
              assert.equal(await releaseTaskLock, true);
              // 本人でないと確定しただけなら、Taskの排他を待ってから失効の失敗で閉じる。
              // 保存先の権限まで失った場合は閉じる書込みもできず、受付済みのまま次の評価に任せる。
              assert.deepEqual(
                result,
                mode === "handoff_identity_changed"
                  ? {
                      status: "closed",
                      failureReason: "start_authorization_lapsed",
                    }
                  : { status: "blocked", reason: "not_authorized" },
              );
              assert.equal(f.calls.length, 0);
              assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
              const recoveryDirectory = path.join(area, "recovery");
              assert.deepEqual(
                fs.existsSync(recoveryDirectory)
                  ? fs.readdirSync(recoveryDirectory)
                  : [],
                [],
              );
              const task = JSON.parse(
                fs.readFileSync(
                  path.join(area, "works", "tasks", `${taskId}.json`),
                  "utf8",
                ),
              );
              assert.equal(task.attempts[0]?.id, admission.attemptId);
              if (mode === "handoff_access_revoked") {
                assert.equal(task.attempts[0]?.state, "accepted");
                assert.equal(task.attempts[0]?.launchGeneration, undefined);
                return;
              }
              assert.equal(task.attempts[0]?.state, "terminal");
              assert.equal(task.attempts[0]?.outcome, "failed");
              assert.equal(
                task.attempts[0]?.failureReason,
                "start_authorization_lapsed",
              );
              return;
            }
            assert.equal(result.status, "unconfirmed");
            assert.ok(result.recoveryId);
            assert.deepEqual(Object.keys(result).sort(), [
              "recoveryId",
              "status",
            ]);
            assert.deepEqual(
              readWorkWriteRecovery(
                {
                  purpose: "recovery",
                  root: access.root,
                  revalidate: () => true,
                },
                result.recoveryId,
              ),
              {
                status: "recorded",
                lockCount: 1,
                gitIgnoreRecoveryRequired: false,
                attempt: { kind: "attempt", ...target },
              },
            );
            assert.equal(f.calls.length, 0);
          } finally {
            fault.mock.restore();
            await releaseTaskLock;
            if (!released) assert.equal(guard.lock.release(), true);
            f.observationFilter = null;
          }
          return;
        }
        if (objectiveId) {
          const controller = new AbortController();
          const { signal } = controller;
          const coordination = {
            objectiveId,
            workspaceId: "direct",
            first: { taskId, attemptId: admission.attemptId },
          };
          const read = (category: string, id: string) =>
            JSON.parse(
              fs.readFileSync(
                path.join(area, "works", category, `${id}.json`),
                "utf8",
              ),
            );
          // 別プロセスの保持として観測されるよう、製品と同じ所有者の識別子で取得する。
          const hold = (scope: "objective" | "dispatch", identity: string) => {
            const name = `execution-model.${scope}.${createHash("sha256").update(identity).digest("hex")}.lock`;
            const contender = acquireLock({
              directory: path.join(area, "lock"),
              name,
              identity: `${readExecutionStorageBinding(access.root.directory)}:${name}`,
            });
            assert.equal(contender.status, "acquired");
            return contender.lock;
          };
          const withLongContention = async <T>(
            scope: "objective" | "dispatch",
            identity: string,
            run: (stop: AbortSignal) => Promise<T>,
          ) => {
            const lock = hold(scope, identity);
            const owner = new AbortController();
            let released = false;
            const timer = setTimeout(() => {
              released = lock.release();
            }, 650);
            try {
              const result = await run(owner.signal);
              assert.equal(released, true);
              return result;
            } finally {
              clearTimeout(timer);
              if (!released) assert.equal(lock.release(), true);
            }
          };
          try {
            assert.equal(read("objectives", objectiveId).state, "waiting");
            assert.deepEqual(
              await startWorkspaceWorkAttempt(access, target, signal),
              { status: "blocked", reason: "attempt_not_next" },
            );
            assert.equal(f.calls.length, 0);
            if (mode === "objective_decision_resumed") {
              const original = await prepareWorkspaceWorkAttempt(
                access,
                "direct",
                coordination.first,
              );
              assert.equal(original.status, "prepared");
              assert.equal(
                setAuthorizedWorkObjectivePaused(access, objectiveId, true)
                  .status,
                "saved",
              );
              assert.equal(
                (
                  await original.settle({
                    cleanup: "confirmed",
                    outcome: "paused",
                  })
                ).status,
                "settled",
              );
              const decision = executeRepositoryWorkDecision(access, {
                kind: "request",
                input: {
                  kind: "continuation",
                  target: { kind: "task", id: coordination.first.taskId },
                  basis: coordination.first,
                  question: "同じ停止試行を再開しますか",
                },
              });
              assert.equal(decision.status, "created");
              const id = decision.decision.id;
              assert.equal(
                executeRepositoryWorkDecision(access, {
                  kind: "answer",
                  id,
                  input: { selectedOption: "resume", comment: null },
                }).status,
                "saved",
              );
              const scheduled: WorkDecisionResume[] = [];
              const operation = { kind: "apply", id } as const;
              const owner = {
                canQueue: true,
                onQueued: (receipt: WorkDecisionResume) =>
                  scheduled.push(receipt),
              };
              const applied = executeRepositoryWorkDecision(
                access,
                operation,
                owner,
              );
              assert.equal(applied.status, "applied");
              assert.deepEqual(
                executeRepositoryWorkDecision(access, operation, owner),
                applied,
              );
              assert.equal(scheduled.length, 1);
              const [receipt] = scheduled;
              assert.ok(receipt);
              assert.deepEqual(
                { taskId: receipt.taskId, attemptId: receipt.attemptId },
                coordination.first,
              );
              // 判断の適用が待機行列へ戻した同じ試行を、保存済みの起動世代と判断IDで引き渡す。
              assert.deepEqual(
                await driveWorkspace(
                  evaluateWorkspaceHead,
                  access,
                  "direct",
                  signal,
                ),
                { status: "ended" },
              );
              const resumed = read("tasks", taskId).attempts;
              assert.equal(resumed.length, 1);
              assert.equal(resumed[0].id, receipt.attemptId);
              assert.notEqual(
                resumed[0].launchGeneration,
                receipt.previousLaunchGeneration,
              );
              assert.equal(resumed[0].outcome, "completed");
              assert.equal(
                read("tasks", later).attempts[0].outcome,
                "completed",
              );
              assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
              return;
            }
            if (mode === "objective_continued") {
              const original = await prepareWorkspaceWorkAttempt(
                access,
                "direct",
                coordination.first,
              );
              assert.equal(original.status, "prepared");
              assert.equal(
                setAuthorizedWorkObjectivePaused(access, objectiveId, true)
                  .status,
                "saved",
              );
              assert.equal(
                (
                  await original.settle({
                    cleanup: "confirmed",
                    outcome: "completed",
                  })
                ).status,
                "settled",
              );
              assert.deepEqual(
                await driveWorkspace(
                  evaluateWorkspaceHead,
                  access,
                  "direct",
                  signal,
                ),
                { status: "waiting", reason: "objective_paused" },
              );
              assert.equal(f.calls.length, 0);
              const before = read("tasks", taskId);
              assert.equal(
                setAuthorizedWorkObjectivePaused(access, objectiveId, false)
                  .status,
                "saved",
              );
              const lock = hold("objective", objectiveId);
              const owner = new AbortController();
              try {
                const pending = driveWorkspace(
                  evaluateWorkspaceHead,
                  access,
                  "direct",
                  signal,
                  { stop: owner.signal },
                );
                owner.abort();
                assert.deepEqual(await pending, {
                  status: "blocked",
                  reason: "cancelled",
                });
              } finally {
                assert.equal(lock.release(), true);
              }
              assert.equal(f.calls.length, 0);
              assert.deepEqual(read("tasks", later).attempts, []);
              assert.deepEqual(
                await withLongContention("objective", objectiveId, (stop) =>
                  driveWorkspace(
                    evaluateWorkspaceHead,
                    access,
                    "direct",
                    signal,
                    {
                      stop,
                    },
                  ),
                ),
                { status: "ended" },
              );
              assert.deepEqual(read("tasks", taskId), before);
              const following = read("tasks", later).attempts;
              assert.equal(following.length, 1);
              assert.equal(following[0].outcome, "completed");
              assert.deepEqual(following[0].predecessor, coordination.first);
              assert.deepEqual(providerStages, ["edit", "review"]);
              assertCompletedDockerStages([
                {
                  taskId: later,
                  id: following[0].id,
                  launchGeneration: following[0].launchGeneration,
                },
              ]);
              assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
              return;
            }
            const lockDirectory = path.join(area, "lock");
            const dispatchName = `execution-model.dispatch.${createHash("sha256").update("direct").digest("hex")}.lock`;
            let releaseContention: Promise<boolean> | undefined;
            const coordinationAccess = {
              ...access,
              revalidate: () => {
                if (
                  mode === "objective_revoked" &&
                  read("tasks", taskId).attempts[0]?.state === "terminal" &&
                  !fs.existsSync(path.join(lockDirectory, dispatchName))
                )
                  authorized = false;
                if (
                  mode === "objective_completed" &&
                  !releaseContention &&
                  read("tasks", later).attempts[0]?.state === "accepted" &&
                  !fs.existsSync(path.join(lockDirectory, dispatchName))
                ) {
                  // 別プロセスの実行枠として観測されるよう、製品と同じ所有者の識別子で取得する。
                  const contender = acquireLock({
                    directory: lockDirectory,
                    name: dispatchName,
                    identity: `${readExecutionStorageBinding(access.root.directory)}:${dispatchName}`,
                  });
                  assert.equal(contender.status, "acquired");
                  releaseContention = new Promise((resolve) => {
                    setTimeout(() => resolve(contender.lock.release()), 15);
                  });
                }
                return access.revalidate();
              },
            };
            const gatedTask = mode === "objective_aborted" ? taskId : later;
            const taskStarted = signalGate();
            const releaseTask = signalGate();
            const attemptMaximum = f.terminateCount;
            const controls = new Map<
              string,
              { check: () => boolean; cancel: () => boolean }
            >();
            if (
              mode === "objective_cancelled" ||
              mode === "objective_aborted"
            ) {
              f.waitGate = async (argv) => {
                if (
                  isProvider(argv) &&
                  read("tasks", gatedTask).attempts[0]?.state === "dispatching"
                ) {
                  taskStarted.release();
                  await releaseTask.promise;
                }
              };
            }
            const interruptionDuringAdvance =
              mode === "objective_advance_cancelled_during_record" ||
              mode === "objective_advance_revoked_during_record";
            const laterFile = path.join(
              area,
              "works",
              "tasks",
              `${later}.json`,
            );
            const rename = fs.renameSync;
            let advanceWriteObserved = false;
            const observeAdvance = interruptionDuringAdvance
              ? caseContext.mock.method(
                  fs,
                  "renameSync",
                  (...args: Parameters<typeof rename>) => {
                    rename(...args);
                    if (args[1] !== laterFile || advanceWriteObserved) return;
                    advanceWriteObserved = true;
                    if (mode === "objective_advance_revoked_during_record")
                      authorized = false;
                    else controller.abort();
                  },
                )
              : undefined;
            const running = driveWorkspace(
              evaluateWorkspaceHead,
              coordinationAccess,
              "direct",
              signal,
              {
                // 別プロセスが実行枠を短く保持した後は、取り出し役の次のきっかけと同じく評価し直す。
                ...(mode === "objective_completed" && {
                  stop: new AbortController().signal,
                }),
                observe: (current, check, cancel) => {
                  controls.set(current.taskId, { check, cancel });
                  return () => {
                    controls.delete(current.taskId);
                  };
                },
              },
            ).finally(() => observeAdvance?.mock.restore());
            if (
              mode === "objective_cancelled" ||
              mode === "objective_aborted"
            ) {
              try {
                await Promise.race([
                  taskStarted.promise,
                  running.then((value) => {
                    throw new Error(JSON.stringify(value));
                  }),
                ]);
                const active = controls.get(gatedTask);
                assert.ok(active);
                assert.equal(active.check(), true);
                if (mode === "objective_aborted") {
                  assert.deepEqual(read("tasks", later).attempts, []);
                  controller.abort();
                  assert.equal(active.check(), false);
                } else {
                  assert.equal(controls.has(taskId), false);
                  assert.equal(active.cancel(), true);
                  assert.equal(active.cancel(), false);
                }
                assert.equal(
                  read("tasks", gatedTask).attempts[0]?.state,
                  "dispatching",
                );
              } finally {
                releaseTask.release();
              }
            }
            const coordinated = await running;
            assert.equal(controls.size, 0);
            const first = read("tasks", taskId).attempts[0];
            const following = read("tasks", later).attempts;
            if (interruptionDuringAdvance) {
              assert.equal(advanceWriteObserved, true);
              assert.equal(first.outcome, "completed");
              assert.equal(following.length, 1);
              const [successor] = following;
              assert.equal(successor.state, "accepted");
              assert.equal(successor.launchGeneration, undefined);
              assert.deepEqual(successor.predecessor, coordination.first);
              assert.deepEqual(providerStages, ["edit", "review"]);
              assert.equal(f.ids.size, 0);
              const queue = JSON.parse(
                fs.readFileSync(
                  path.join(area, "workspaces", "direct", "queue.json"),
                  "utf8",
                ),
              );
              if (mode === "objective_advance_cancelled_during_record") {
                assert.deepEqual(coordinated, {
                  status: "blocked",
                  reason: "cancelled",
                });
                assert.deepEqual(queue, [
                  { taskId: later, attemptId: successor.id },
                ]);
                assert.deepEqual(fs.readdirSync(lockDirectory), []);
              } else {
                assert.deepEqual(coordinated, { status: "unconfirmed" });
                assert.deepEqual(queue, []);
                const record = fs
                  .readdirSync(recoveryDirectory)
                  .find((name) => name.startsWith("work-write."));
                assert.ok(record);
                const { id } = JSON.parse(
                  fs.readFileSync(path.join(recoveryDirectory, record), "utf8"),
                );
                assert.equal(typeof id, "string");
                assert.equal(
                  record,
                  workWriteRecoveryFixtureName(
                    id,
                    `t-${later}+o-${objectiveId}`,
                  ),
                );
                const recovery = readWorkWriteRecovery(
                  {
                    purpose: "recovery",
                    root: access.root,
                    revalidate: () => true,
                  },
                  id,
                );
                assert.equal(recovery.status, "recorded");
                assert.deepEqual(recovery.attempt, {
                  kind: "attempt",
                  taskId: later,
                  attemptId: successor.id,
                  workspaceId: "direct",
                });
              }
              return;
            }
            if (mode === "objective_completed") {
              assert.equal(await releaseContention, true);
              assert.deepEqual(
                coordinated,
                { status: "ended" },
                JSON.stringify({
                  first: first.state,
                  outcome: first.outcome,
                  following: following.map(
                    ({
                      state,
                      outcome,
                    }: {
                      state: string;
                      outcome?: string;
                    }) => ({ state, outcome }),
                  ),
                  externalCalls: f.calls.length,
                  recovery: fs
                    .readdirSync(path.join(area, "recovery"))
                    .filter((name) => name.endsWith(".json"))
                    .map((name) => {
                      const record = JSON.parse(
                        fs.readFileSync(
                          path.join(area, "recovery", name),
                          "utf8",
                        ),
                      );
                      return {
                        kind: record.operation ? "docker" : "host",
                        phase: record.operation?.phase ?? record.record?.phase,
                        cleanup: record.record?.cleanup,
                        outcome: record.operation?.outcome,
                        execution: record.operation?.execution,
                        obligations: record.obligations?.length,
                      };
                    }),
                }),
              );
              assert.equal(first.outcome, "completed");
              assert.equal(following.length, 1);
              assert.equal(following[0].outcome, "completed");
              assert.deepEqual(following[0].predecessor, coordination.first);
              assert.equal(read("objectives", objectiveId).state, "ended");
              assert.deepEqual(providerStages, [
                "edit",
                "review",
                "edit",
                "review",
              ]);
              assertCompletedDockerStages([
                {
                  taskId,
                  id: first.id,
                  launchGeneration: first.launchGeneration,
                },
                {
                  taskId: later,
                  id: following[0].id,
                  launchGeneration: following[0].launchGeneration,
                },
              ]);
            } else if (mode === "objective_cancelled") {
              // 取り消した末尾からは自動で前進しない。
              assert.deepEqual(coordinated, { status: "empty" });
              assert.equal(first.outcome, "completed");
              assert.equal(following.length, 1);
              assert.equal(following[0].outcome, "cancelled");
              assert.equal(read("objectives", objectiveId).state, "running");
              assert.equal(f.terminateCount - attemptMaximum, 1);
              const recovery = path.join(area, "recovery");
              const cancelledRecord = fs
                .readdirSync(recovery)
                .filter((name) => name.startsWith("docker-task."))
                .find(
                  (name) =>
                    JSON.parse(
                      fs.readFileSync(path.join(recovery, name), "utf8"),
                    ).operation.outcome.status === "cancelled",
                );
              assert.ok(cancelledRecord);
              const recordPath = path.join(recovery, cancelledRecord);
              const cancelledBeforeRetry = fs.readFileSync(recordPath, "utf8");
              const cancelledOperation =
                JSON.parse(cancelledBeforeRetry).operation;
              assert.equal(cancelledOperation.outcome.cleanupConfirmed, true);
              assert.equal(cancelledOperation.lease, "released");
              assert.equal(
                cancelledOperation.execution.externalSend,
                "unknown",
              );
              const preparedRetry = prepareAuthorizedWorkObjectiveResume(
                access,
                coordination.objectiveId,
              );
              assert.equal(preparedRetry.status, "available");
              assert.deepEqual(preparedRetry.value.previous, {
                taskId: later,
                attemptId: following[0].id,
              });
              const retry = preparedRetry.value.resume(() => true);
              assert.equal(retry.status, "queued");
              assert.notEqual(retry.attemptId, following[0].id);
              f.waitGate = null;
              const beforeWrongRetry = f.calls.length;
              const beforePrincipalChange = read("tasks", later);
              const beforePrincipalChangeQueue = fs.readFileSync(
                path.join(area, "workspaces", "direct", "queue.json"),
              );
              assert.deepEqual(
                await withLongContention("dispatch", "direct", (stop) =>
                  // 開始者の権限を判定できない間は、試行を閉じず次の評価に任せる。
                  driveWorkspace(
                    evaluateWorkspaceHead,
                    access,
                    "direct",
                    signal,
                    {
                      stop,
                      authorize: () => ({ status: "unknown" }),
                    },
                  ),
                ),
                { status: "deferred" },
              );
              assert.deepEqual(read("tasks", later), beforePrincipalChange);
              assert.deepEqual(
                fs.readFileSync(
                  path.join(area, "workspaces", "direct", "queue.json"),
                ),
                beforePrincipalChangeQueue,
              );
              assert.equal(f.calls.length, beforeWrongRetry);
              assert.deepEqual(
                await withLongContention("dispatch", "direct", (stop) =>
                  driveWorkspace(
                    evaluateWorkspaceHead,
                    access,
                    "direct",
                    signal,
                    {
                      stop,
                    },
                  ),
                ),
                { status: "ended" },
              );
              assert.deepEqual(read("tasks", taskId).attempts, [first]);
              const attempts = read("tasks", later).attempts;
              assert.equal(attempts.length, 2);
              assert.deepEqual(attempts[0], following[0]);
              assert.equal(attempts[1].id, retry.attemptId);
              assert.equal(attempts[1].outcome, "completed");
              assert.equal(
                fs.readFileSync(recordPath, "utf8"),
                cancelledBeforeRetry,
              );
            } else if (mode === "objective_aborted") {
              assert.deepEqual(coordinated, {
                status: "blocked",
                reason: "cancelled",
              });
              assert.equal(first.state, "terminal");
              assert.equal(first.outcome, "cancelled");
              assert.deepEqual(following, []);
              assert.equal(read("objectives", objectiveId).state, "running");
              assert.equal(f.terminateCount - attemptMaximum, 1);
              assert.deepEqual(
                JSON.parse(
                  fs.readFileSync(
                    path.join(area, "workspaces", "direct", "queue.json"),
                    "utf8",
                  ),
                ),
                [],
              );
              const recovery = path.join(area, "recovery");
              const files = fs
                .readdirSync(recovery)
                .filter((name) => name.startsWith("docker-task."));
              assert.equal(files.length, 1);
              const operation = JSON.parse(
                fs.readFileSync(path.join(recovery, files[0] ?? ""), "utf8"),
              ).operation;
              assert.equal(operation.outcome.status, "cancelled");
              assert.equal(operation.outcome.cleanupConfirmed, true);
              assert.equal(operation.lease, "released");
            } else if (mode === "objective_failed") {
              assert.deepEqual(coordinated, { status: "empty" });
              assert.equal(first.outcome, "failed");
              assert.deepEqual(following, []);
              assert.equal(read("objectives", objectiveId).state, "running");
            } else {
              assert.equal(authorized, false);
              assert.deepEqual(coordinated, {
                status: "blocked",
                reason: "not_authorized",
              });
              assert.equal(first.outcome, "completed");
              assert.deepEqual(following, []);
              assert.equal(read("objectives", objectiveId).state, "running");
            }
            assert.equal(f.ids.size, 0);
            assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
          } finally {
            f.waitGate = null;
            f.observationFilter = null;
          }
          return;
        }
        const originalRemove = fs.rmSync;
        const originalRename = fs.renameSync;
        const activityDirectory = path.join(area, "execution-intelligence");
        const activityHistory = path.join(activityDirectory, "history.jsonl");
        let rejectedActivityRows: readonly { value: { state: string } }[] = [];
        let activityPublicationAttempts = 0;
        let technicalPublications = 0;
        let technicalPublicationsAtTerminal: number | undefined;
        const terminalPublications = new Map<string, number>();
        const trackTechnicalPublication = caseContext.mock.method(
          fs,
          "renameSync",
          (...args: Parameters<typeof originalRename>) => {
            if (mode === "orchestrated" && args[1] === activityHistory) {
              activityPublicationAttempts++;
              rejectedActivityRows = fs
                .readFileSync(args[0], "utf8")
                .trimEnd()
                .split("\n")
                .map((line) => JSON.parse(line));
              throw Error("fixture_split_activity_publication_failed");
            }
            const result = originalRename(...args);
            const destination = args[1];
            if (
              typeof destination === "string" &&
              path.dirname(destination) === recoveryDirectory &&
              /^(?:docker-task|host-operation)\./u.test(
                path.basename(destination),
              )
            ) {
              technicalPublications++;
              if (path.basename(destination).startsWith("docker-task.")) {
                const { operation } = JSON.parse(
                  fs.readFileSync(destination, "utf8"),
                );
                if (operation.phase === "terminal")
                  terminalPublications.set(
                    operation.recoveryId,
                    (terminalPublications.get(operation.recoveryId) ?? 0) + 1,
                  );
              }
            }
            return result;
          },
        );
        let callsAtTerminal = -1;
        let observedCancellableAtTerminal: boolean | undefined;
        let isCancellable: (() => boolean) | undefined;
        let terminalFault:
          | Readonly<{ recoveryId: string; lock: string }>
          | undefined;
        let releaseContention: Promise<boolean> | undefined;
        let releaseHeldContention: (() => boolean) | undefined;
        const stopSettlement = new AbortController();
        let shutdownTimer: ReturnType<typeof setTimeout> | undefined;
        let providerHomeReleased = false;
        let hostCleanupCalls = 0;
        const fault = caseContext.mock.method(
          fs,
          "rmSync",
          (...args: Parameters<typeof originalRemove>) => {
            if (
              typeof args[0] === "string" &&
              path.dirname(args[0]) === path.join(area, "coordinator")
            )
              hostCleanupCalls++;
            if (
              mode === "docker_home_release_contention" &&
              typeof args[0] === "string" &&
              path.basename(args[0]).startsWith("executor.provider-home.")
            ) {
              const removed = originalRemove(...args);
              providerHomeReleased = true;
              return removed;
            }
            if (
              callsAtTerminal === -1 &&
              (reviewTerminalFault ||
                mode === "settlement_contention" ||
                retainContended) &&
              typeof args[0] === "string" &&
              path.basename(args[0]).startsWith("execution-model.docker-home.")
            ) {
              const stages = readDockerStages().filter(
                ({ identity }) =>
                  identity.recoveryCorrelationId === admission.attemptId,
              );
              const edit = stages.find(
                ({ identity }) =>
                  identity.executionSelection.role === "executor",
              );
              const review = stages.find(
                ({ identity }) =>
                  identity.executionSelection.role === "independent_reviewer",
              );
              const terminal = (stage: (typeof stages)[number] | undefined) =>
                stage?.operation.phase === "terminal" &&
                stage.operation.outcome?.cleanupConfirmed === true;
              const expected = reviewTerminalFault ? edit : review;
              const home = expected?.identity.stableLogicalHomeBindingHash;
              if (
                expected &&
                stages.length === 2 &&
                terminal(edit) &&
                (reviewTerminalFault ? !terminal(review) : terminal(review)) &&
                typeof home === "string" &&
                path.basename(args[0]) ===
                  `execution-model.docker-home.${createHash("sha256").update(home).digest("hex")}.lock`
              ) {
                callsAtTerminal = f.calls.length;
                technicalPublicationsAtTerminal = technicalPublications;
                observedCancellableAtTerminal = isCancellable?.();
                if (reviewTerminalFault) {
                  terminalFault = {
                    recoveryId: expected.operation.recoveryId,
                    lock: args[0],
                  };
                  if (mode === "review_terminal_retry") originalRemove(...args);
                  throw Error("fixture_review_terminal_release_unconfirmed");
                }
                originalRemove(...args);
                if (mode === "settlement_contention" || retainContended) {
                  const contender = acquireLock({
                    directory: path.join(area, "lock"),
                    name: `execution-model.task.${createHash("sha256").update(taskId).digest("hex")}.lock`,
                    identity: "fixture-contender",
                  });
                  assert.equal(contender.status, "acquired");
                  if (retainContended) {
                    releaseHeldContention = () => contender.lock.release();
                    if (mode === "settlement_contention_revoked")
                      authorized = false;
                    shutdownTimer = setTimeout(
                      () => stopSettlement.abort(),
                      1400,
                    );
                  } else {
                    releaseContention = new Promise((resolve) => {
                      setTimeout(() => resolve(contender.lock.release()), 1400);
                    });
                  }
                  return;
                }
              }
            }
            return originalRemove(...args);
          },
        );
        let storageOpens = 0;
        let acquiringContender = false;
        let releaseStorageContender: (() => boolean) | undefined;
        let callsAtStorage = 0;
        let storageHeldShortLock: boolean | undefined;
        const open = fs.openSync;
        const storageFault = dockerStorageContention
          ? caseContext.mock.method(
              fs,
              "openSync",
              (...args: Parameters<typeof open>) => {
                const [file, flags] = args;
                const lockDirectory = path.join(area, "lock");
                if (
                  !acquiringContender &&
                  storageOpens < 2 &&
                  typeof file === "string" &&
                  flags === "wx+" &&
                  path.dirname(file) === lockDirectory &&
                  path.basename(file).startsWith("execution-model.host-record.")
                ) {
                  const locks = fs.readdirSync(lockDirectory);
                  if (
                    locks.some((name) =>
                      name.startsWith("execution-model.docker-home."),
                    ) &&
                    locks.some((name) =>
                      name.startsWith("execution-model.docker-admission."),
                    ) ===
                      (mode === "docker_start_contention") &&
                    (mode !== "docker_home_release_contention" ||
                      providerHomeReleased)
                  ) {
                    storageOpens++;
                    if (storageOpens === 1) {
                      callsAtStorage = f.calls.length;
                      acquiringContender = true;
                      try {
                        const contender = acquireLock({
                          directory: lockDirectory,
                          name: path.basename(file),
                          identity: "fixture-storage-contender",
                        });
                        assert.equal(contender.status, "acquired");
                        releaseStorageContender = () =>
                          contender.lock.release();
                        queueMicrotask(() => {
                          storageHeldShortLock = fs
                            .readdirSync(lockDirectory)
                            .some(
                              (name) =>
                                name.startsWith(
                                  "execution-model.docker-home.",
                                ) ||
                                name.startsWith(
                                  "execution-model.docker-admission.",
                                ),
                            );
                        });
                      } finally {
                        acquiringContender = false;
                      }
                    } else {
                      assert.equal(f.calls.length, callsAtStorage);
                      assert.equal(releaseStorageContender?.(), true);
                      releaseStorageContender = undefined;
                    }
                  }
                }
                return open(...args);
              },
            )
          : undefined;
        try {
          const startedNotices: unknown[] = [];
          const start = await startWorkspaceWorkAttempt(
            {
              ...access,
              revalidate: () => {
                target.attemptId = "different-attempt";
                return access.revalidate();
              },
            },
            target,
            new AbortController().signal,
            {
              stopSettlement: stopSettlement.signal,
              onStarted: (value) => {
                startedNotices.push(value);
              },
            },
          );
          assert.equal(start.status, "started", JSON.stringify(start));
          assert.equal(startedNotices.length, 1);
          assert.equal(startedNotices[0], start);
          assert.deepEqual(Reflect.ownKeys(start).sort(), [
            "completion",
            "isCancellable",
            "status",
          ]);
          isCancellable = start.isCancellable;
          assert.equal(isCancellable(), true);
          const completed = await start.completion;
          if (mode === "settlement_contention")
            assert.equal(await releaseContention, true);
          const task = JSON.parse(
            fs.readFileSync(
              path.join(area, "works", "tasks", `${taskId}.json`),
              "utf8",
            ),
          );
          if (dockerStorageContention) {
            assert.equal(storageOpens, 2);
            assert.equal(storageHeldShortLock, false);
          }
          if (mode !== "orchestrated" && !dockerStorageContention) {
            assert.ok(callsAtTerminal > 0);
            assert.equal(observedCancellableAtTerminal, false);
            assert.equal(f.calls.length, callsAtTerminal);
          }
          assert.deepEqual(providerStages, ["edit", "review"]);
          assert.equal(f.ids.size, 0);
          if (mode === "settlement_contention" || retainContended) {
            assert.ok(
              technicalPublicationsAtTerminal &&
                technicalPublicationsAtTerminal > 0,
            );
            assert.equal(
              technicalPublications,
              technicalPublicationsAtTerminal,
            );
          }
          if (mode === "review_terminal_unconfirmed") {
            assert.ok(terminalFault);
            assert.deepEqual(completed, {
              status: "unconfirmed",
              recoveryId: terminalFault.recoveryId,
            });
            assert.equal(task.attempts[0].state, "dispatching");
            assert.equal(fs.existsSync(terminalFault.lock), true);
            assert.deepEqual(
              [...terminalPublications],
              [[terminalFault.recoveryId, 1]],
            );
          } else if (retainContended) {
            assert.equal(completed.status, "unconfirmed");
            assert.equal(task.attempts[0].state, "dispatching");
            assert.equal(releaseHeldContention?.(), true);
            releaseHeldContention = undefined;
            const lockDir = path.join(area, "lock");
            const recoveryDir = path.join(area, "recovery");
            const [dispatch] = fs.readdirSync(lockDir);
            assert.ok(dispatch);
            assert.ok(dispatch.startsWith("execution-model.dispatch."));
            const generation = JSON.parse(
              fs.readFileSync(path.join(lockDir, dispatch), "utf8"),
            ).generation;
            assert.equal(generation, task.attempts[0].launchGeneration);
            const name = fs
              .readdirSync(recoveryDir)
              .find((name) => name.startsWith("work-write."));
            assert.ok(name);
            const digest = /\.([a-f0-9]{64})\.json$/u.exec(name)?.[1];
            assert.ok(digest, name);
            const recoveryId = `work-write.${digest}`;
            assert.equal(
              name,
              workWriteRecoveryFixtureName(recoveryId, `t-${taskId}`),
            );
            const record = JSON.parse(
              fs.readFileSync(path.join(recoveryDir, name), "utf8"),
            );
            assert.deepEqual(
              record.locks.map(
                (lock: { generation: string }) => lock.generation,
              ),
              [generation],
            );
            assert.deepEqual(
              readWorkWriteRecovery(
                {
                  purpose: "recovery",
                  root: access.root,
                  revalidate: () => true,
                },
                recoveryId,
              ),
              {
                status: "recorded",
                lockCount: 1,
                gitIgnoreRecoveryRequired: false,
                attempt: {
                  kind: "attempt",
                  taskId,
                  attemptId: admission.attemptId,
                  workspaceId: "direct",
                },
              },
            );
            assert.deepEqual(
              completed,
              mode === "settlement_contention_revoked"
                ? { status: "unconfirmed" }
                : { status: "unconfirmed", recoveryId },
            );
          } else {
            assert.deepEqual(completed, { status: "settled" });
            assert.equal(task.attempts[0].outcome, "completed");
            assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
            if (mode === "review_terminal_retry") {
              assert.ok(terminalFault);
              assert.equal(hostCleanupCalls, 1);
              assert.equal(noticeFaults, 1);
              assert.equal(fs.existsSync(terminalFault.lock), false);
              const stages = readDockerStages();
              assert.equal(stages.length, 2);
              assert.deepEqual(stageReleasesAtNotice, [1, 2]);
              assert.deepEqual(
                stageFrames.map((frame) => {
                  const notice = JSON.parse(frame);
                  assert.equal(
                    notice.recoveryCorrelationId,
                    admission.attemptId,
                  );
                  assert.equal(
                    notice.operationId,
                    stages[0]?.identity.operationId,
                  );
                  return [notice.taskRole, notice.taskAttempt];
                }),
                [
                  ["executor", 0],
                  ["reviewer", 0],
                ],
              );
              assert.deepEqual(
                [...terminalPublications],
                stages
                  .sort((a, b) =>
                    a.identity.executionSelection.role.localeCompare(
                      b.identity.executionSelection.role,
                    ),
                  )
                  .map(({ operation }) => [operation.recoveryId, 1]),
              );
              for (const { operation, obligations } of stages) {
                assert.equal(operation.phase, "terminal");
                assert.equal(operation.outcome.cleanupConfirmed, true);
                assert.equal(operation.lease, "released");
                assert.deepEqual(obligations, []);
              }
            }
            if (mode === "orchestrated") {
              assert.deepEqual(Reflect.ownKeys(completed), ["status"]);
              assert.equal(Object.isFrozen(completed), true);
              assert.equal(activityPublicationAttempts, 1);
              assert.deepEqual(
                rejectedActivityRows.map((row) => row.value.state),
                ["closed"],
              );
              assert.deepEqual(fs.readdirSync(activityDirectory), []);
            }
            if (mode === "settlement_contention") {
              assert.equal(hostCleanupCalls, 1);
              const activity = await queryActivity({
                projectId: "project.fixture",
                repositories: [
                  {
                    projectId: "project.fixture",
                    repositoryId: "repository.fixture",
                    root: repo.capability,
                  },
                ],
                limit: 20,
              });
              assert.equal(activity.eventState, "observed");
              assert.deepEqual(
                activity.events.map(
                  ({ occurredAt: _at, eventId: _id, ...event }) => event,
                ),
                [
                  {
                    repositoryId: "repository.fixture",
                    objectiveId: null,
                    taskId,
                    attemptId: admission.attemptId,
                    status: "completed",
                    reason: "work_attempt_completed",
                    cleanupConfirmed: true,
                    manualRecoveryRequired: false,
                  },
                ],
              );
              const stages = readDockerStages();
              assert.equal(stages.length, 2);
              const recordsBefore = fs
                .readdirSync(recoveryDirectory)
                .filter((name) => name.endsWith(".json"))
                .map((name) => {
                  const file = path.join(recoveryDirectory, name);
                  return { file, contents: fs.readFileSync(file) };
                });
              const cli = fileURLToPath(
                new URL("../../bin/coordinator.ts", import.meta.url),
              );
              const invokeRecovery = (
                action: "inspect" | "resume",
                id: string,
              ) =>
                spawnSync(
                  process.execPath,
                  [cli, "recovery", action, id, "--json"],
                  {
                    cwd: root,
                    encoding: "utf8",
                    windowsHide: true,
                    timeout: 20_000,
                  },
                );
              const taskFile = path.join(
                area,
                "works",
                "tasks",
                `${taskId}.json`,
              );
              const queueFile = path.join(
                area,
                "workspaces",
                "direct",
                "queue.json",
              );
              const queueBefore = fs.readFileSync(queueFile);
              const {
                outcome: _outcome,
                review: _review,
                reviewDetails: _reviewDetails,
                ...terminal
              } = task.attempts[0];
              // 確定済みの個別段階だけで、未確定の試行全体を完了にはできない。
              const waiting = `${JSON.stringify(
                { ...task, attempts: [{ ...terminal, state: "dispatching" }] },
                null,
                2,
              )}\n`;
              fs.writeFileSync(taskFile, waiting);
              for (const { identity, operation } of stages) {
                assert.equal(
                  identity.recoveryCorrelationId,
                  admission.attemptId,
                );
                const inspected = invokeRecovery(
                  "inspect",
                  operation.recoveryId,
                );
                assert.ifError(inspected.error);
                assert.equal(inspected.signal, null);
                assert.equal(inspected.status, 0, inspected.stderr);
                const result = JSON.parse(inspected.stdout);
                assert.equal(result.observationState, "recorded");
                assert.equal(result.dockerResourcesObserved, false);
                assert.equal(result.record.phase, "terminal");
                assert.equal(result.record.hostCleanup, "confirmed");
                assert.deepEqual(result.record.attempt, {
                  taskId,
                  attemptId: admission.attemptId,
                  workspaceId: "direct",
                });
                const refused = invokeRecovery("resume", operation.recoveryId);
                assert.equal(
                  refused.status,
                  2,
                  refused.stdout || refused.stderr,
                );
                assert.equal(
                  JSON.parse(refused.stdout).reason,
                  "work_docker_stage_is_not_attempt_outcome",
                );
                assert.equal(fs.readFileSync(taskFile, "utf8"), waiting);
                for (const { file, contents } of recordsBefore)
                  assert.deepEqual(fs.readFileSync(file), contents);
              }
              assert.deepEqual(fs.readFileSync(queueFile), queueBefore);
              assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
            }
          }
        } finally {
          storageFault?.mock.restore();
          if (releaseStorageContender)
            assert.equal(releaseStorageContender(), true);
          clearTimeout(shutdownTimer);
          releaseHeldContention?.();
          await releaseContention;
          fault.mock.restore();
          trackTechnicalPublication.mock.restore();
          f.observationFilter = null;
        }
        return;
      }
      const unowned = mode === "host_only_work_contended_without_owner";
      const creationFails = mode === "host_creation_failed_work_contended";
      const beforeHostRevoked =
        mode === "before_host_revoked" ||
        mode === "before_host_revoked_and_cancelled";
      const controller = new AbortController();
      const beforeBinding =
        mode === "before_host_revoked_before_cleanup_binding";
      const rename = fs.renameSync;
      let queuePublished = false;
      const bindingFault = beforeBinding
        ? caseContext.mock.method(
            fs,
            "renameSync",
            (...args: Parameters<typeof rename>) => {
              rename(...args);
              if (
                args[1] ===
                path.join(area, "workspaces", "direct", "queue.json")
              ) {
                queuePublished = true;
                queueMicrotask(() => {
                  authorized = false;
                });
              }
            },
          )
        : undefined;
      const attempt = await prepareWorkspaceWorkAttempt(
        access,
        "direct",
        { taskId, attemptId: admission.attemptId },
        undefined,
        beforeHostRevoked ? controller.signal : undefined,
        unowned ? undefined : new AbortController().signal,
      ).finally(() => bindingFault?.mock.restore());
      assert.equal(attempt.status, "prepared");
      if (beforeBinding) {
        assert.equal(queuePublished, true);
        assert.equal(authorized, false);
        const taskFile = path.join(area, "works", "tasks", `${taskId}.json`);
        const queueFile = path.join(area, "workspaces", "direct", "queue.json");
        const taskBefore = fs.readFileSync(taskFile);
        const queueBefore = fs.readFileSync(queueFile);
        const { attempts } = JSON.parse(taskBefore.toString("utf8"));
        assert.equal(attempts.length, 1);
        assert.equal(attempts[0].id, admission.attemptId);
        assert.equal(attempts[0].state, "dispatching");
        assert.equal(
          attempts[0].launchGeneration,
          attempt.launch.reference.generation,
        );
        assert.deepEqual(JSON.parse(queueBefore.toString("utf8")), []);
        assert.deepEqual(await attempt.settle({ cleanup: "unconfirmed" }), {
          status: "unconfirmed",
        });
        assert.deepEqual(fs.readFileSync(taskFile), taskBefore);
        assert.deepEqual(fs.readFileSync(queueFile), queueBefore);
        const records = fs.readdirSync(recoveryDirectory);
        assert.equal(records.length, 1);
        const record = records[0];
        assert.ok(record);
        assert.ok(record.startsWith("work-write."));
        const { locks, source } = JSON.parse(
          fs.readFileSync(path.join(recoveryDirectory, record), "utf8"),
        );
        assert.equal(locks.length, 1);
        assert.equal(locks[0].generation, attempt.launch.reference.generation);
        assert.deepEqual(source, {
          kind: "attempt",
          taskId,
          attemptId: admission.attemptId,
          workspaceId: "direct",
        });
        assert.deepEqual(fs.readdirSync(path.join(area, "lock")), [
          attempt.launch.reference.name,
        ]);
        assert.equal(f.calls.length, 0);
        return;
      }
      if (beforeHostRevoked) {
        authorized = false;
        if (mode === "before_host_revoked_and_cancelled") controller.abort();
        assert.deepEqual(await attempt.settle({ cleanup: "unconfirmed" }), {
          status: "blocked",
          reason: "not_authorized",
        });
        const { attempts } = JSON.parse(
          fs.readFileSync(
            path.join(area, "works", "tasks", `${taskId}.json`),
            "utf8",
          ),
        );
        assert.equal(attempts[0].id, admission.attemptId);
        assert.equal(
          attempts[0].launchGeneration,
          attempt.launch.reference.generation,
        );
        assert.equal(attempts[0].state, "terminal");
        assert.equal(
          attempts[0].outcome,
          controller.signal.aborted ? "cancelled" : "failed",
        );
        assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
        assert.deepEqual(fs.readdirSync(recoveryDirectory), []);
        assert.equal(f.calls.length, 0);
        return;
      }
      if (creationFails) {
        const mkdir = fs.mkdirSync;
        const fault = caseContext.mock.method(
          fs,
          "mkdirSync",
          (...args: Parameters<typeof mkdir>) => {
            if (
              typeof args[0] === "string" &&
              path.dirname(args[0]) === path.join(area, "coordinator") &&
              path.basename(args[0]).startsWith("OP-")
            )
              throw Error("fixture_host_creation_failed");
            return mkdir(...args);
          },
        );
        try {
          assert.deepEqual(attempt.openHost(controller.signal), {
            status: "blocked",
            reason: "work_host_creation_failed",
          });
        } finally {
          fault.mock.restore();
        }
      } else assert.equal(attempt.openHost(controller.signal).status, "opened");
      if (
        mode === "host_only_revoked" ||
        mode === "host_only_revoked_without_cancel" ||
        mode === "host_only_revoked_work_contended" ||
        unowned ||
        creationFails
      ) {
        const recovery = path.join(area, "recovery");
        const hostName = fs
          .readdirSync(recovery)
          .find((name) => name.startsWith("host-operation."));
        assert.ok(hostName);
        const contender =
          mode === "host_only_revoked_work_contended" ||
          unowned ||
          creationFails
            ? acquireLock({
                directory: path.join(area, "lock"),
                name: `execution-model.task.${createHash("sha256").update(taskId).digest("hex")}.lock`,
                identity: "fixture-contender",
              })
            : undefined;
        if (contender) assert.equal(contender.status, "acquired");
        let released = false;
        const timer =
          contender?.status === "acquired" && !unowned
            ? setTimeout(() => {
                released = contender.lock.release();
              }, 1400)
            : undefined;
        authorized = creationFails || unowned;
        if (mode === "host_only_revoked") controller.abort();
        try {
          const result = await attempt.settle({
            cleanup: "confirmed",
            outcome: creationFails || unowned ? "failed" : "completed",
          });
          if (unowned) {
            assert.equal(result.status, "unconfirmed");
            assert.ok(result.recoveryId);
            assert.deepEqual(result.reference, attempt.launch.reference);
          } else if (creationFails) {
            assert.equal(result.status, "settled");
          } else {
            assert.deepEqual(result, {
              status: "blocked",
              reason: "not_authorized",
            });
          }
          if (contender && !unowned) assert.equal(released, true);
        } finally {
          clearTimeout(timer);
          if (contender?.status === "acquired" && !released)
            assert.equal(contender.lock.release(), true);
        }
        assert.equal(attempt.observeHostRecoveryId(), null);
        const hostRecord = JSON.parse(
          fs.readFileSync(path.join(recovery, hostName), "utf8"),
        ).record;
        assert.equal(hostRecord.phase, "terminal");
        assert.equal(hostRecord.cleanup, "confirmed");
        assert.equal(f.calls.length, 0);
        const task = JSON.parse(
          fs.readFileSync(
            path.join(area, "works", "tasks", `${taskId}.json`),
            "utf8",
          ),
        );
        assert.equal(
          task.attempts[0].state,
          unowned ? "dispatching" : "terminal",
        );
        if (unowned) {
          assert.ok(
            fs
              .readdirSync(path.join(area, "recovery"))
              .some((name) => name.startsWith("work-write.")),
          );
          assert.equal(fs.readdirSync(path.join(area, "lock")).length, 1);
        } else {
          assert.equal(
            task.attempts[0].outcome,
            mode === "host_only_revoked" ? "cancelled" : "failed",
          );
          assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
        }
        assert.equal(
          task.attempts[0].launchGeneration,
          attempt.launch.reference.generation,
        );
        return;
      }
      assert.equal(attempt.prepareExecutionMount().status, "prepared");
      useFixtureProviderHomeDirectory(
        caseContext,
        area,
        providerHomesDirectoryCandidate,
      );
      const homes = providerHomesDirectoryCandidate();
      assert.ok(homes);
      fs.mkdirSync(path.join(homes, "claude"));
      const observed = inspectWindowsProviderHomeCandidate("claude");
      assert.equal(observed.status, "candidate");
      assert.ok(observed.providerHome);
      const prepared = await attempt.prepareTaskDocker(
        executionSelection("executor", {
          provider: "claude",
          model: "opus",
          effort: "low",
        }),
        observed.providerHome,
      );
      assert.equal(prepared.status, "recorded");

      const recovery = path.join(area, "recovery");
      const files = fs.readdirSync(recovery);
      const dockerName = files.find((name) => name.startsWith("docker-task."));
      const hostName = files.find((name) => name.startsWith("host-operation."));
      assert.ok(dockerName);
      assert.ok(hostName);
      const readDocker = () =>
        JSON.parse(fs.readFileSync(path.join(recovery, dockerName), "utf8"))
          .operation;
      const readAttempt = () =>
        JSON.parse(
          fs.readFileSync(
            path.join(area, "works", "tasks", `${taskId}.json`),
            "utf8",
          ),
        ).attempts[0];

      if (mode === "start_readback_unconfirmed") {
        const recordFile = path.join(recovery, dockerName);
        const original = fs.readFileSync(recordFile);
        const originalAttempt = readAttempt();
        const startsBefore = executorStarts;
        const callsBefore = f.calls.length;
        const remove = fs.rmSync;
        let retainedLock: string | undefined;
        const failRelease = caseContext.mock.method(
          fs,
          "rmSync",
          (...args: Parameters<typeof remove>) => {
            const target = args[0];
            if (
              typeof target === "string" &&
              path.basename(target).startsWith("execution-model.docker-home.")
            ) {
              retainedLock = target;
              throw Error("fixture_docker_start_read_release_unconfirmed");
            }
            return remove(...args);
          },
        );
        try {
          assert.deepEqual(attempt.startTaskDocker(), {
            status: "blocked",
            reason: "work_docker_start_unavailable",
            recoveryId: prepared.recoveryId,
          });
        } finally {
          failRelease.mock.restore();
        }
        assert.equal(executorStarts, startsBefore);
        assert.equal(f.calls.length, callsBefore);
        assert.ok(retainedLock);
        const retained = attempt.discloseDockerRetention();
        assert.equal(retained?.recoveryId, prepared.recoveryId);
        assert.equal(retained?.publication, "not_issued");
        assert.equal(retained?.locks.length, 1);
        assert.equal(retained?.locks[0]?.name, path.basename(retainedLock));
        assert.equal(
          retained?.locks[0]?.generation,
          JSON.parse(fs.readFileSync(retainedLock, "utf8")).generation,
        );
        assert.equal(attempt.launch.assertLive(), true);
        assert.equal(readAttempt().state, "dispatching");
        assert.deepEqual(readAttempt(), originalAttempt);
        assert.deepEqual(fs.readFileSync(recordFile), original);
        return;
      }

      const providerStarted = signalGate();
      const letProviderReturn = signalGate();
      f.waitGate = async (argv) => {
        if (cancelling && isProvider(argv)) {
          providerStarted.release();
          await letProviderReturn.promise;
        }
      };
      f.observationFilter = filter;
      const originalRemove = fs.rmSync;
      let injected = false;
      const fault = caseContext.mock.method(
        fs,
        "rmSync",
        (...args: Parameters<typeof originalRemove>) => {
          if (
            mode === "retry" &&
            !injected &&
            typeof args[0] === "string" &&
            path.basename(args[0]).startsWith("execution-model.docker-home.") &&
            readDocker().phase === "terminal"
          ) {
            originalRemove(...args);
            injected = true;
            throw new Error("fixture_terminal_release_unconfirmed");
          }
          return originalRemove(...args);
        },
      );
      const beforeCancel = f.terminateCount;
      try {
        const started = attempt.startTaskDocker();
        assert.equal(started.status, "started", JSON.stringify(started));
        if (cancelling) {
          await Promise.race([
            providerStarted.promise,
            started.completion.then((result) => {
              throw Error(
                `terminated before running: ${JSON.stringify({ result, calls: f.calls.map((argv) => argv.slice(0, 2)), phase: readDocker().phase })}`,
              );
            }),
          ]);
          assert.equal(readAttempt().state, "dispatching");
          if (mode === "revoked") {
            authorized = false;
            assert.equal(attempt.observeHostRecoveryId(), null);
            assert.equal(attempt.observeDockerRecoveryId(), null);
            assert.equal(attempt.observeExecutionTarget(), null);
            assert.equal(attempt.startTaskDocker().status, "blocked");
            assert.equal(
              (
                await attempt.settle({
                  cleanup: "confirmed",
                  outcome: "completed",
                })
              ).status,
              "blocked",
            );
            assert.equal(readAttempt().state, "dispatching");
          }
          controller.abort();
          letProviderReturn.release();
        }
        const settled = await started.completion;
        if (mode === "retry") {
          assert.equal(
            injected,
            true,
            JSON.stringify({
              settled,
              phase: readDocker().phase,
              lease: readDocker().lease,
              host: JSON.parse(
                fs.readFileSync(path.join(recovery, hostName), "utf8"),
              ).phase,
            }),
          );
          assert.equal(settled.status, "unconfirmed");
          assert.equal(readAttempt().state, "dispatching");
          assert.equal(readDocker().phase, "terminal");
          assert.equal(attempt.launch.assertLive(), true);
          const finalRecord = path.join(recovery, dockerName);
          const terminalBytes = fs.readFileSync(finalRecord);
          const issued = f.calls.length;
          assert.equal((await started.retrySettlement())?.status, "settled");
          assert.equal(f.calls.length, issued);
          assert.deepEqual(fs.readFileSync(finalRecord), terminalBytes);
        } else {
          if (mode === "revoked")
            assert.deepEqual(settled, {
              status: "blocked",
              reason: "not_authorized",
            });
          else assert.equal(settled.status, "settled", JSON.stringify(settled));
          assert.equal(f.terminateCount - beforeCancel, cancelling ? 1 : 0);
        }
        assert.equal(started.retrySettlement(), null);
      } finally {
        letProviderReturn.release();
        fault.mock.restore();
        f.waitGate = null;
        f.observationFilter = null;
      }
      assert.equal(readDocker().recoveryId, prepared.recoveryId);
      assert.equal(readDocker().phase, "terminal");
      assert.equal(readAttempt().state, "terminal");
      assert.equal(
        readAttempt().outcome,
        cancelling ? "cancelled" : mode === "retry" ? "completed" : "failed",
      );
      if (mode === "invalid_result") {
        assert.equal(
          readDocker().outcome.reason,
          "provider_task_executor_shape_invalid",
        );
        assert.equal(
          readDocker().primaryFailure.reason,
          "provider_task_executor_shape_invalid",
        );
        assert.equal(
          Object.hasOwn(readDocker().primaryFailure, "isolationFailure"),
          false,
        );
      }
      assert.equal(f.ids.size, 0);
      assert.equal(f.closed, true);
      assert.deepEqual(getEventListeners(controller.signal, "abort"), []);
      assert.equal(attempt.launch.assertLive(), false);
      if (mode !== "revoked") {
        const hostBytes = fs.readFileSync(path.join(recovery, hostName));
        const operationId = JSON.parse(hostBytes.toString("utf8")).record
          .operationId;
        const evidence = JSON.parse(
          fs.readFileSync(
            path.join(recovery, `work-completion.${operationId}.json`),
            "utf8",
          ),
        );
        assert.deepEqual(evidence.attempt, {
          ...attempt.item,
          workspaceId: attempt.workspaceId,
          launchGeneration: attempt.launch.reference.generation,
        });
        assert.equal(
          evidence.hostPayloadSha256,
          createHash("sha256").update(hostBytes).digest("hex"),
        );
        assert.deepEqual(evidence.docker, {
          scope: "attempt",
          records: [
            {
              recoveryId: prepared.recoveryId,
              payloadSha256: createHash("sha256")
                .update(fs.readFileSync(path.join(recovery, dockerName)))
                .digest("hex"),
              home: observed.providerHome.stableLogicalHomeBindingHash,
            },
          ],
        });
      }
      assert.equal(
        fs
          .readdirSync(homes)
          .some((name) => name.startsWith("executor.provider-home.")),
        false,
      );
      assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
    });
    // 起動制限は親で維持する。検証に使わないGitの戻り値や子Processは次のケースへ保持しない。
    for (const guard of processGuards) guard.mock.resetCalls();
    f.resetFilesystemMockCalls();
  }
});

/** 別実行枠と同じHomeの排他を、二つの現行Coordinatorで区別する。 @trace ERB-IT-004 */
test("分割試行の別Workspaceは片方の取消・失効・故障・Process喪失から独立する", {
  skip: process.platform !== "win32",
  timeout: 480_000,
}, async (t) => {
  const { EXTERNAL_SEND_POLICY_FILE } = await import(
    "../../src/lifecycle/external-send-policy.ts"
  );
  const { selectionConfig } = await import("../fixtures/ai-selection.ts");
  const { prepareExecutionStorageIgnore } = await import(
    "../../src/lifecycle/host.ts"
  );
  const { providerHomesDirectoryCandidate } = await import(
    "../../src/lifecycle/environment.ts"
  );
  const { prepareWorkspaceWorkAttempt } = await import(
    "../../src/lifecycle/workspace.ts"
  );
  for (const mode of ["cancel", "revoke", "fail", "owner_loss"] as const) {
    await t.test(mode, { timeout: 115_000 }, async (testCase) => {
      const fixture = createRepositoryTestDirectory("work-parallel-");
      const root = fixture.path;
      const area = path.join(root, ".crdd");
      const ownedWorkers: ReturnType<typeof startParallelWorkFixture>[] = [];
      const closeWorkers = async () => {
        for (const { child } of ownedWorkers) {
          if (
            !child.killed &&
            child.exitCode === null &&
            child.signalCode === null
          )
            child.kill("SIGKILL");
        }
        await Promise.all(ownedWorkers.map(({ closed }) => closed));
      };
      testCase.after(async () => {
        await closeWorkers();
        fixture.cleanup();
      });
      const git = (...args: string[]) =>
        execFileSync(
          "git",
          [
            "-c",
            "user.name=Fixture",
            "-c",
            "user.email=fixture@example.test",
            "-c",
            "core.hooksPath=NUL",
            "-c",
            "commit.gpgsign=false",
            ...args,
          ],
          {
            cwd: root,
            env: {
              ...process.env,
              GIT_CONFIG_GLOBAL: "NUL",
              GIT_CONFIG_SYSTEM: "NUL",
            },
            windowsHide: true,
          },
        );
      git("init", "--quiet", "--template=");
      fs.mkdirSync(path.join(root, ".git", "info"), { recursive: true });
      fs.writeFileSync(path.join(root, ".git", "info", "exclude"), "");
      const repo = getRepository(root);
      assert.equal(repo.status, "completed");
      const authority = {
        root: { directory: root },
        principalId: "parallel-owner",
        revalidate: () => true,
      };
      assert.equal(
        prepareFixtureWorkStorage(authority, () =>
          prepareExecutionStorageIgnore(repo.capability),
        ).status,
        "ready",
      );
      const policy = JSON.parse(
        fs.readFileSync(
          new URL(
            "../../../../template/.crdd/config/external-send-policy.example.json",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      fs.mkdirSync(path.dirname(path.join(root, EXTERNAL_SEND_POLICY_FILE)), {
        recursive: true,
      });
      fs.writeFileSync(
        path.join(root, EXTERNAL_SEND_POLICY_FILE),
        JSON.stringify({
          ...policy,
          enabled: true,
          policyId: "fixture",
          informationClassification: "public",
        }),
      );
      fs.writeFileSync(path.join(root, "sample.txt"), "synthetic\n");
      git("add", "--force", "--", EXTERNAL_SEND_POLICY_FILE, "sample.txt");
      git("commit", "--quiet", "-m", "fixture");
      const base = git("rev-parse", "HEAD").toString("ascii").trim();
      const config = selectionConfig();
      const selectionFile = path.join(area, "config", "ai-selection.json");
      fs.writeFileSync(
        selectionFile,
        JSON.stringify({
          ...config,
          roleDefaults: {
            ...config.roleDefaults,
            executor: config.roleDefaults.independent_reviewer,
          },
        }),
      );
      useFixtureProviderHomeDirectory(
        testCase,
        area,
        providerHomesDirectoryCandidate,
      );
      const homes = providerHomesDirectoryCandidate();
      assert.ok(homes);
      for (const name of ["codex", "claude"])
        fs.mkdirSync(path.join(homes, name));
      const prepare = (name: string) => {
        const workspaceId = randomUUID();
        const target = workspaceWorktreeTarget(workspaceId);
        const created = createAuthorizedWorkWorkspace(
          root,
          workspaceId,
          name,
          authority.revalidate,
          () =>
            createWorktree(repo.capability, { ...target, baseCommit: base }),
        );
        assert.equal(created.status, "completed", JSON.stringify(created));
        const definition = {
          instruction: "確認",
          acceptanceCriteria: ["結果"],
          allowedPaths: ["sample.txt"],
          readPaths: [],
        };
        const taskCreated = createAuthorizedWorkDefinition(
          authority,
          {
            kind: "task",
            title: `work-${name}`,
            definition,
            objectiveId: null,
          },
          authority.revalidate,
        );
        assert.equal(taskCreated.status, "created");
        const taskId = taskCreated.id;
        const request = admitAuthorizedWorkAttempt(
          authority,
          {
            requester: { kind: "local", principalId: authority.principalId },
            kind: "task",
            taskId,
            workspaceId,
          },
          () => true,
        );
        assert.equal(request.status, "queued", JSON.stringify(request));
        return {
          taskId,
          workspaceId,
          attemptId: request.attemptId,
          tree: path.join(root, target.relativePath),
        };
      };
      const taskA = prepare("left");
      const taskB = prepare("right");
      const recovery = path.join(area, "recovery");
      const homeFiles = () =>
        fs
          .readdirSync(homes)
          .filter((name) => name.startsWith("executor.provider-home."));
      const dispatch = (id: string) =>
        path.join(
          area,
          "lock",
          `execution-model.dispatch.${createHash("sha256").update(id).digest("hex")}.lock`,
        );
      const taskRecord = (id: string) =>
        path.join(area, "works", "tasks", `${id}.json`);
      const readAttempt = (task: { taskId: string; attemptId: string }) => {
        const { attempts } = JSON.parse(
          fs.readFileSync(taskRecord(task.taskId), "utf8"),
        );
        assert.equal(attempts.length, 1);
        assert.equal(attempts[0].id, task.attemptId);
        return attempts[0];
      };
      const technical = (attemptId: string) =>
        fs
          .readdirSync(recovery)
          .filter(
            (name) =>
              name.endsWith(".json") &&
              /^(docker-task|host-operation)\./u.test(name),
          )
          .flatMap((name) => {
            const bytes = fs.readFileSync(path.join(recovery, name), "utf8");
            const saved = JSON.parse(bytes);
            const correlation =
              saved.attempt?.attemptId ??
              (saved.operation &&
                JSON.parse(saved.operation.identityJson).recoveryCorrelationId);
            return correlation === attemptId ? [{ name, bytes, saved }] : [];
          });
      const bFacts = () => ({
        task: fs.readFileSync(taskRecord(taskB.taskId), "utf8"),
        queue: fs.readFileSync(
          path.join(area, "workspaces", taskB.workspaceId, "queue.json"),
          "utf8",
        ),
        dispatch: fs.readFileSync(dispatch(taskB.workspaceId), "utf8"),
        technical: technical(taskB.attemptId).map(({ name, bytes }) => ({
          name,
          hash: createHash("sha256").update(bytes).digest("hex"),
        })),
      });
      try {
        // 別試行で同じHomeを使えるのは全段階の技術終端後。AとBは異なるHomeで重ねる。
        const a = startParallelWorkFixture(root, taskA, "reviewer");
        ownedWorkers.push(a);
        assert.deepEqual(await a.waitFor("ready"), {
          kind: "ready",
          role: "reviewer",
          provider: "claude",
          home: "claude",
          workspace: taskA.tree,
        });
        const homeA = homeFiles();
        assert.equal(homeA.length, 1);
        // 元のAは選定をすでに固定済み。新規Bだけを別Homeへ向ける。
        fs.writeFileSync(
          selectionFile,
          JSON.stringify({
            ...config,
            roleDefaults: {
              ...config.roleDefaults,
              independent_reviewer:
                mode === "owner_loss"
                  ? config.roleDefaults.independent_reviewer
                  : config.roleDefaults.executor,
            },
          }),
        );
        const b = startParallelWorkFixture(root, taskB, "editor");
        ownedWorkers.push(b);
        assert.ok(a.child.pid && b.child.pid && a.child.pid !== b.child.pid);
        assert.deepEqual(await b.waitFor("ready"), {
          kind: "ready",
          role: "editor",
          provider: "codex",
          home: "codex",
          workspace: taskB.tree,
        });
        const runningA = readAttempt(taskA);
        const runningB = readAttempt(taskB);
        assert.equal(runningA.state, "dispatching");
        assert.equal(runningB.state, "dispatching");
        assert.notEqual(runningA.launchGeneration, runningB.launchGeneration);
        assert.equal(homeFiles().length, 2);
        const homeB = homeFiles().filter((lock) => !homeA.includes(lock));
        assert.equal(homeB.length, 1);
        const beforeB = bFacts();
        assert.equal(
          JSON.parse(beforeB.dispatch).generation,
          runningB.launchGeneration,
        );
        const duplicateB = await prepareWorkspaceWorkAttempt(
          authority,
          taskB.workspaceId,
          { taskId: taskB.taskId, attemptId: taskB.attemptId },
          "standalone",
        );
        assert.deepEqual(duplicateB, {
          status: "blocked",
          reason: "workspace_busy",
        });
        assert.deepEqual(bFacts(), beforeB);

        if (mode === "owner_loss") {
          assert.equal(a.child.kill("SIGKILL"), true);
          assert.equal((await a.closed).signal, "SIGKILL");
          assert.equal(
            a.events.some(({ kind }) => kind === "done"),
            false,
          );
          assert.deepEqual(readAttempt(taskA), runningA);
          assert.equal(fs.existsSync(dispatch(taskA.workspaceId)), true);
          assert.equal(homeFiles().length, 2);
        } else {
          a.child.send(mode);
          const aDone = await a.waitFor("done");
          assert.deepEqual(
            aDone.completion,
            mode === "revoke"
              ? { status: "blocked", reason: "not_authorized" }
              : { status: "settled" },
          );
          assert.equal(aDone.resourcesRemaining, 0);
          assert.deepEqual(aDone.priorResourceCounts, [0, 0]);
          assert.equal((await a.closed).code, 0);
          const finishedA = readAttempt(taskA);
          assert.equal(finishedA.state, "terminal");
          assert.equal(
            finishedA.outcome,
            mode === "fail" ? "failed" : "cancelled",
          );
          assert.equal(finishedA.launchGeneration, runningA.launchGeneration);
          const aDocker = technical(taskA.attemptId).filter(
            ({ saved }) => saved.operation,
          );
          assert.equal(aDocker.length, 2);
          assert.ok(
            aDocker.every(
              ({ saved }) =>
                saved.operation.phase === "terminal" &&
                saved.operation.lease === "released" &&
                saved.operation.outcome.cleanupConfirmed === true,
            ),
          );
          assert.equal(fs.existsSync(dispatch(taskA.workspaceId)), false);
          assert.deepEqual(homeFiles(), homeB);
        }
        assert.deepEqual(bFacts(), beforeB);
        assert.deepEqual(readAttempt(taskB), runningB);
        b.child.send("release");
        const bDone = await b.waitFor("done");
        assert.deepEqual(bDone.completion, { status: "settled" });
        assert.equal(bDone.resourcesRemaining, 0);
        assert.equal((await b.closed).code, 0);
        const finishedB = readAttempt(taskB);
        assert.equal(finishedB.launchGeneration, runningB.launchGeneration);
        assert.equal(finishedB.state, "terminal");
        assert.equal(fs.existsSync(dispatch(taskB.workspaceId)), false);
        const bDocker = technical(taskB.attemptId).filter(
          ({ saved }) => saved.operation,
        );
        assert.ok(
          bDocker.every(
            ({ saved }) =>
              saved.operation.phase === "terminal" &&
              saved.operation.outcome.cleanupConfirmed === true &&
              saved.operation.lease === "released",
          ),
        );
        if (mode === "owner_loss") {
          // 元Claude Homeは観測不能な別実行の所有物。Bの編集は完了しても、そのHomeを奪って次段を起動しない。
          assert.deepEqual(bDone.stages, ["editor:codex"]);
          assert.deepEqual(bDone.priorResourceCounts, [0]);
          assert.equal(finishedB.outcome, "failed");
          assert.equal(bDocker.length, 1);
          assert.equal(bDocker[0]?.saved.operation.outcome.status, "completed");
          assert.deepEqual(homeFiles(), homeA);
          assert.deepEqual(readAttempt(taskA), runningA);
        } else {
          assert.deepEqual(bDone.stages, ["editor:codex", "reviewer:codex"]);
          assert.deepEqual(bDone.priorResourceCounts, [0, 0]);
          assert.equal(finishedB.outcome, "completed");
          assert.equal(bDocker.length, 2);
          assert.deepEqual(homeFiles(), []);
          assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
        }
      } finally {
        await closeWorkers();
      }
    });
  }
});

// 中断回収はCoordinatorの実モジュールを読み込み、Executor・Docker Isolationの実体をProcess内に保持する。
// 先に読み込むと、Dockerを代役へ差し替える前段の試験に差替えが効かないため、ファイルの末尾に置く。
/** 実Host資源と元の実行枠を回収し、正本を最後に確定する。 @trace ERB-IT-004 */
for (const { withHome, resumeProof } of [
  { withHome: false, resumeProof: false },
  { withHome: true, resumeProof: false },
  { withHome: false, resumeProof: true },
  { withHome: true, resumeProof: true },
])
  test(`中断回収は元の長期${withHome ? "HostとHome" : "Host"}ロックごと自動で回収してから試行を確定する${resumeProof ? "（取得証跡の再入場）" : ""}`, {
    skip: withHome && process.platform !== "win32",
  }, async (t) => {
    const { providerHomesDirectoryCandidate, recoverInterruptedWorkResources } =
      await import("../../src/lifecycle/environment.ts");
    const { createOwnedOperationDirectories } = await import(
      "../../src/lifecycle/host.ts"
    );
    const { path: root, cleanup } = createRepositoryTestDirectory(
      "work-host-interrupted-",
    );
    t.after(cleanup);
    execFileSync("git", ["init", "--quiet", "--template="], {
      cwd: root,
      windowsHide: true,
    });
    fs.mkdirSync(path.join(root, ".git", "info"), { recursive: true });
    fs.writeFileSync(path.join(root, ".git", "info", "exclude"), ".crdd/\n");
    const owner = {
      instanceId: randomUUID(),
      hostId: "a".repeat(64),
      address: "127.0.0.1",
      port: 1234,
    } as const;
    const exitedProcess =
      resumeProof && process.platform === "win32"
        ? await captureExitedFixtureProcess()
        : undefined;
    const access = {
      root: { directory: root },
      principalId: "fixture",
      revalidate: () => true,
      launchOwner: owner,
      confirmWorkspace: () => true,
    };
    const initialized = prepareFixtureWorkStorage(access);
    assert.equal(initialized.status, "ready", JSON.stringify(initialized));
    const created = createAuthorizedWorkDefinition(
      access,
      {
        kind: "task",
        title: "中断回収",
        objectiveId: null,
        definition: {
          instruction: "試験",
          acceptanceCriteria: ["試験"],
          allowedPaths: ["result.txt"],
          readPaths: [],
        },
      },
      () => true,
    );
    assert.equal(created.status, "created", JSON.stringify(created));
    assert.equal(
      admitAuthorizedWorkAttempt(
        access,
        {
          requester: { kind: "local", principalId: access.principalId },
          kind: "task",
          taskId: created.id,
          workspaceId: "direct",
        },
        () => true,
      ).status,
      "queued",
    );
    const handoff = await prepareAuthorizedWorkHandoff(access, "direct");
    assert.equal(handoff.status, "prepared");
    t.after(() => handoff.settle({ cleanup: "unconfirmed" }));
    const binding = handoff.bindCleanup(() => true);
    const location = getRepository(root);
    assert.equal(location.status, "completed");
    assert.ok(binding);
    const owned = createOwnedOperationDirectories({
      root: location.capability,
      purpose: "task",
      workAttempt: {
        ...handoff.item,
        workspaceId: "direct",
        launchGeneration: handoff.launch.reference.generation,
      },
      workDefinition: handoff.definition,
      recordingCurrent: binding.isCurrent,
      executionCurrent: handoff.launch.assertLive,
      bindWorkHostOperation: binding.bindHostOperation,
      acquireWorkHostLock: handoff.acquireTechnicalLock,
    });
    assert.ok(owned.hostRecoveryId);
    const operationId = owned.hostRecoveryId.slice("host-operation.".length);
    const hostLock = path.join(
      root,
      ".crdd",
      "lock",
      `coordinator.host-operation.${operationId}.lock`,
    );
    assert.equal(fs.existsSync(hostLock), true);
    const storage = readExecutionStorageBinding(root);
    assert.ok(storage);
    let homeLock: string | undefined;
    if (withHome) {
      useFixtureProviderHomeDirectory(t, root, providerHomesDirectoryCandidate);
      const homeDirectory = providerHomesDirectoryCandidate();
      assert.ok(homeDirectory);
      const home = "c".repeat(64);
      const identity = {
        schema: "crdd-coordinator/operation-identity/v6",
        operationNonce: randomUUID(),
        provider: "claude",
        consumer: "coordinator",
        operationId,
        recoveryCorrelationId: handoff.item.attemptId,
        executionSelection: {
          provider: "claude",
          modelIdentifier: "opus",
          identifierKind: "alias",
          reasoningEffort: "low",
          purpose: "task",
          catalogIdentity: "a".repeat(64),
          configIdentity: "b".repeat(64),
          role: "executor",
          workType: null,
          source: "explicit",
        },
        taskAttempt: 0,
        stableLogicalHomeBindingHash: home,
        providerHomeIdentityHash: "d".repeat(64),
        repositoryBinding: storage,
        ownershipLabel: "crdd.coordinator.runtime=0123456789abcdef",
        operationMode: "isolated_task",
        workspaceMountMode: "read_write",
      };
      const docker = registerDockerOperation(
        {
          observeRepository: () => ({
            root: { directory: root },
            purpose: "execution",
            operationId,
            revalidate: () => true,
          }),
        },
        `${JSON.stringify(identity)}\n`,
      );
      assert.equal(docker.status, "saved", JSON.stringify(docker));
      assert.ok(handoff.bindDockerStage(docker.record.operation.recoveryId));
      const name = `executor.provider-home.${home}.lock`;
      const acquired = handoff.acquireTechnicalLock(
        () =>
          acquireLock({
            directory: homeDirectory,
            name,
            identity: `provider-home:${home}`,
          }),
        docker.record.operation.recoveryId,
      );
      assert.equal(acquired.status, "acquired");
      homeLock = path.join(homeDirectory, name);
      assert.equal(fs.existsSync(homeLock), true);
      // 模擬クラッシュはdescriptorだけを閉じ、同じ札を残す。
      assert.equal(acquired.lock.release(true), true);
    }
    const signal = new AbortController().signal;
    const launches = scanOwnedWorkLaunches(
      { directory: root, binding: storage, isCurrent: () => true },
      signal,
    );
    const launch = (await launches.next()).value;
    await launches.return(undefined);
    assert.ok(launch);
    let pass = {
      directory: root,
      owner: { ...owner, instanceId: randomUUID() },
      isCurrent: () => true,
    };
    assert.equal(
      reconcileInterruptedWorkLaunch(pass, launch, true, undefined, true),
      "needs_resources",
    );
    let target = readWorkInterruptionTarget(pass, launch);
    assert.ok(target);
    const recordFile = path.join(
      root,
      ".crdd",
      "works",
      "tasks",
      `${created.id}.json`,
    );
    if (resumeProof) {
      const retained = withHome ? homeLock : hostLock;
      assert.ok(retained);
      fs.unlinkSync(retained);
      const pending = `${recordFile}.pending`;
      const before = fs.readFileSync(recordFile);
      const rename = fs.renameSync;
      const fault = t.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof rename>) => {
          if (args[0] === pending)
            throw Error("fixture_technical_lock_publication_interrupted");
          return rename(...args);
        },
      );
      try {
        assert.equal(
          await recoverInterruptedWorkResources(target, signal),
          null,
        );
      } finally {
        fault.mock.restore();
      }
      const lock = fs.readFileSync(retained);
      const candidate = fs.readFileSync(pending);
      assert.deepEqual(fs.readFileSync(recordFile), before);
      assert.equal(fs.existsSync(owned.root), true);
      const old = pass.owner;
      const replacement = {
        ...pass,
        owner: { ...old, instanceId: randomUUID() },
      };
      assert.equal(readWorkInterruptionTarget(replacement, launch), null);
      const nextPass = { ...replacement, previousResourceOwner: old };
      assert.equal(
        reconcileInterruptedWorkLaunch(
          nextPass,
          launch,
          false,
          undefined,
          true,
        ),
        "unconfirmed",
      );
      // 試験が生成したTask短期札を停止下の明示処置の代役として外す。
      const ownerKey = createHash("sha256").update(launch.taskId).digest("hex");
      fs.unlinkSync(
        path.join(
          root,
          ".crdd",
          "lock",
          `execution-model.task.${ownerKey}.lock`,
        ),
      );
      assert.equal(
        reconcileInterruptedWorkLaunch(
          nextPass,
          launch,
          false,
          undefined,
          true,
        ),
        "needs_resources",
      );
      const interrupted = readWorkInterruptionTarget(nextPass, launch);
      assert.ok(interrupted?.pendingTechnicalLock);
      const moved = `${retained}.fixture-original`;
      fs.renameSync(retained, moved);
      try {
        fs.writeFileSync(retained, lock);
        assert.equal(
          await recoverInterruptedWorkResources(interrupted, signal),
          null,
        );
        assert.deepEqual(fs.readFileSync(recordFile), before);
        assert.deepEqual(fs.readFileSync(pending), candidate);
        assert.equal(fs.existsSync(owned.root), true);
      } finally {
        fs.unlinkSync(retained);
        fs.renameSync(moved, retained);
      }
      assert.equal(
        await recoverInterruptedWorkResources(interrupted, signal),
        null,
      );
      assert.equal(fs.existsSync(pending), false);
      assert.deepEqual(fs.readFileSync(recordFile), candidate);
      assert.deepEqual(fs.readFileSync(retained), lock);
      assert.equal(fs.existsSync(owned.root), true);
      assert.equal(
        reconcileInterruptedWorkLaunch(
          nextPass,
          launch,
          false,
          undefined,
          true,
        ),
        "needs_resources",
      );
      pass = nextPass;
      target = readWorkInterruptionTarget(pass, launch);
      assert.ok(target && !target.pendingTechnicalLock);
    }
    // 同じHostに前担当の同期観測用configや元の実行の固定名configが残る間、
    // Rootと長期札を保全する。見回りは残存configを削除しない。
    for (const name of [
      "docker-recovery-config-prior-worker",
      "docker-cli-config",
    ]) {
      const priorCommandConfig = path.join(owned.root, "management", name);
      const beforeConfigCleared = fs.readFileSync(recordFile);
      fs.mkdirSync(priorCommandConfig);
      try {
        assert.equal(
          await recoverInterruptedWorkResources(target, signal),
          null,
        );
        assert.equal(fs.existsSync(priorCommandConfig), true, name);
        assert.equal(fs.existsSync(owned.root), true, name);
        assert.equal(fs.existsSync(hostLock), true, name);
        if (homeLock) assert.equal(fs.existsSync(homeLock), true, name);
        assert.deepEqual(fs.readFileSync(recordFile), beforeConfigCleared);
      } finally {
        fs.rmdirSync(priorCommandConfig);
      }
    }
    const evidence = await recoverInterruptedWorkResources(target, signal);
    assert.ok(evidence);
    assert.equal(fs.existsSync(owned.root), false);
    assert.equal(fs.existsSync(hostLock), false);
    if (homeLock) assert.equal(fs.existsSync(homeLock), false);
    assert.equal(
      JSON.parse(fs.readFileSync(recordFile, "utf8")).attempts[0].state,
      "dispatching",
    );
    const lookupAttempt = () =>
      readWorkAttemptDetail(
        access,
        created.id,
        handoff.item.attemptId,
        undefined,
        undefined,
        () => true,
      );
    const lookup = lookupAttempt();
    assert.equal(lookup.status, "available");
    assert.equal(lookup.value.executionObservation, "unconfirmed");
    assert.equal(
      lookup.value.recoveryId,
      target.dockerStages.at(-1) ?? owned.hostRecoveryId,
    );
    const recoveryDirectory = path.join(root, ".crdd", "recovery");
    const hostRecord = fs
      .readdirSync(recoveryDirectory)
      .find(
        (name) =>
          name.startsWith("host-operation.") &&
          name.endsWith(`.${operationId}.json`),
      );
    assert.ok(hostRecord);
    const observedName = withHome
      ? fs
          .readdirSync(recoveryDirectory)
          .find((name) => name.startsWith("docker-task."))
      : hostRecord;
    assert.ok(observedName);
    const observedFile = path.join(recoveryDirectory, observedName);
    const hostFile = path.join(recoveryDirectory, hostRecord);
    const open = fs.openSync;
    for (const difference of ["replace", "remove", "pending", "replace-task"]) {
      const changedFile =
        difference === "replace-task" ? recordFile : observedFile;
      const original = `${changedFile}.fixture-original`;
      const staged =
        !withHome && difference === "pending"
          ? path.join(
              recoveryDirectory,
              `docker-task.${created.id}.${randomUUID()}.${"a".repeat(32)}.json.pending`,
            )
          : `${changedFile}.pending`;
      let captured = false;
      let injected = false;
      const fault = t.mock.method(
        fs,
        "openSync",
        (...args: Parameters<typeof open>) => {
          if (args[0] === hostFile) captured = true;
          if (
            !injected &&
            (difference === "replace-task"
              ? args[0] === hostFile
              : args[0] === recordFile && captured)
          ) {
            injected = true;
            const bytes = fs.readFileSync(changedFile);
            if (difference === "pending") fs.writeFileSync(staged, bytes);
            else {
              fs.renameSync(changedFile, original);
              if (difference !== "remove") fs.writeFileSync(changedFile, bytes);
            }
          }
          return open(...args);
        },
      );
      try {
        const read = lookupAttempt();
        assert.equal(injected, true);
        assert.equal(read.status, "available");
        assert.equal(read.value.executionObservation, "unconfirmed");
        assert.equal(read.value.recoveryId, undefined);
      } finally {
        fault.mock.restore();
        if (difference === "pending" && fs.existsSync(staged))
          fs.unlinkSync(staged);
        else if (fs.existsSync(original)) {
          if (fs.existsSync(changedFile)) fs.unlinkSync(changedFile);
          fs.renameSync(original, changedFile);
        }
      }
    }
    const beforeRelease = fs.readFileSync(recordFile);
    let releaseReady: Buffer | undefined;
    const rename = fs.renameSync;
    const beforeFinalPublication = t.mock.method(
      fs,
      "renameSync",
      (...args: Parameters<typeof rename>) => {
        const [pending, destination] = args;
        if (
          destination === recordFile &&
          JSON.parse(fs.readFileSync(pending, "utf8")).attempts[0].interruption
            ?.phase === "settled"
        ) {
          releaseReady = fs.readFileSync(recordFile);
          if (resumeProof)
            throw Error("fixture_interrupted_terminal_publication");
        }
        return rename(...args);
      },
    );
    try {
      assert.equal(
        reconcileInterruptedWorkLaunch(pass, launch, false, evidence),
        resumeProof ? "unconfirmed" : "interrupted",
      );
    } finally {
      beforeFinalPublication.mock.restore();
    }
    const completion = path.join(
      root,
      ".crdd",
      "recovery",
      `work-completion.${operationId}.json`,
    );
    const completionBytes = fs.readFileSync(completion, "utf8");
    if (resumeProof) {
      const ownerKey = createHash("sha256").update(launch.taskId).digest("hex");
      fs.unlinkSync(
        path.join(
          root,
          ".crdd",
          "lock",
          `execution-model.task.${ownerKey}.lock`,
        ),
      );
      const pending = `${recordFile}.pending`;
      const candidate = fs.readFileSync(pending);
      const recoveryId = target.dockerStages.at(-1) ?? owned.hostRecoveryId;
      const { recoverExecution } = await import("../../src/index.ts");
      const resume = () =>
        recoverExecution(
          { recoveryId },
          { rootCapability: location.capability },
          signal,
        );
      const hostParent = path.dirname(owned.root);
      const parkedParent = `${hostParent}.fixture-original`;
      const open = fs.openSync;
      for (const withPending of [true, false]) {
        if (!withPending) fs.renameSync(pending, `${pending}.fixture-original`);
        fs.renameSync(hostParent, parkedParent);
        const lockWrites = t.mock.method(
          fs,
          "openSync",
          (...args: Parameters<typeof open>) => open(...args),
        );
        try {
          const unknownHost = await resume();
          assert.equal(
            unknownHost.status,
            "blocked",
            JSON.stringify(unknownHost),
          );
          assert.equal(
            unknownHost.reason,
            withHome
              ? "work_docker_interruption_storage_unconfirmed"
              : "work_host_attempt_unconfirmed",
          );
          assert.equal(unknownHost.recoveryId, recoveryId);
          assert.equal(
            lockWrites.mock.calls.some(
              ({ arguments: [file, flags] }) =>
                (file === hostLock || file === homeLock) &&
                (typeof flags === "string"
                  ? flags.includes("x")
                  : typeof flags === "number" &&
                    (flags & fs.constants.O_EXCL) !== 0),
            ),
            false,
          );
          assert.equal(fs.readFileSync(completion, "utf8"), completionBytes);
          assert.deepEqual(fs.readFileSync(recordFile), releaseReady);
          assert.equal(fs.existsSync(pending), withPending);
          if (withPending)
            assert.deepEqual(fs.readFileSync(pending), candidate);
        } finally {
          lockWrites.mock.restore();
          fs.renameSync(parkedParent, hostParent);
          if (!withPending)
            fs.renameSync(`${pending}.fixture-original`, pending);
        }
      }
      fs.renameSync(completion, `${completion}.fixture-original`);
      try {
        assert.equal(
          reconcileInterruptedWorkLaunch(pass, launch, false),
          "unconfirmed",
        );
        assert.deepEqual(fs.readFileSync(pending), candidate);
        assert.deepEqual(fs.readFileSync(recordFile), releaseReady);
        const noEvidence = await resume();
        assert.equal(noEvidence.status, "blocked", JSON.stringify(noEvidence));
      } finally {
        fs.renameSync(`${completion}.fixture-original`, completion);
      }
      const changed = JSON.parse(candidate.toString("utf8"));
      changed.attempts[0].interruption.generation = randomUUID();
      fs.writeFileSync(pending, `${JSON.stringify(changed, null, 2)}\n`);
      const wrongGeneration = await resume();
      assert.equal(
        wrongGeneration.status,
        "blocked",
        JSON.stringify(wrongGeneration),
      );
      assert.deepEqual(fs.readFileSync(recordFile), releaseReady);
      assert.equal(fs.readFileSync(completion, "utf8"), completionBytes);
      assert.ok(releaseReady);
      const changedSource = JSON.parse(releaseReady.toString("utf8"));
      changedSource.attempts[0].interruption.generation =
        changed.attempts[0].interruption.generation;
      const changedSourceBytes = Buffer.from(
        `${JSON.stringify(changedSource, null, 2)}\n`,
      );
      fs.writeFileSync(recordFile, changedSourceBytes);
      const wrongPair = await resume();
      assert.equal(wrongPair.status, "blocked", JSON.stringify(wrongPair));
      assert.equal(
        reconcileInterruptedWorkLaunch(pass, launch, false),
        "unconfirmed",
      );
      assert.deepEqual(fs.readFileSync(recordFile), changedSourceBytes);
      assert.equal(fs.readFileSync(completion, "utf8"), completionBytes);
      fs.writeFileSync(recordFile, releaseReady);
      fs.writeFileSync(pending, candidate);
      if (withHome) {
        const wrongReference = await recoverExecution(
          { recoveryId: owned.hostRecoveryId },
          { rootCapability: location.capability },
          signal,
        );
        assert.equal(
          wrongReference.status,
          "blocked",
          JSON.stringify(wrongReference),
        );
        assert.deepEqual(fs.readFileSync(pending), candidate);
      }
      const resumed = await resume();
      assert.equal(resumed.status, "recovered", JSON.stringify(resumed));
      assert.ok(
        "taskRecoveryCompleted" in resumed && resumed.taskRecoveryCompleted,
      );
      assert.equal(fs.existsSync(pending), false);
      assert.deepEqual(fs.readFileSync(recordFile), candidate);
      assert.equal(fs.readFileSync(completion, "utf8"), completionBytes);
    }
    const settled = JSON.parse(fs.readFileSync(recordFile, "utf8")).attempts[0];
    assert.equal(settled.outcome, "interrupted");
    assert.equal(settled.interruption.generation, target.recoveryGeneration);
    const completedAt = Date.parse(JSON.parse(completionBytes).completedAt);
    assert.ok(releaseReady);
    assert.equal(
      JSON.parse(releaseReady.toString("utf8")).attempts[0].interruption.phase,
      "release_ready",
    );
    // 元の途中版と解放義務だけが残った状態から、終了時刻を変えず同じ回収を確定する。
    fs.writeFileSync(recordFile, releaseReady);
    fs.renameSync(completion, `${completion}.pending`);
    if (resumeProof) {
      const { recoverExecution } = await import("../../src/index.ts");
      const recoveryId = target.dockerStages.at(-1) ?? owned.hostRecoveryId;
      const prior = await recoverExecution(
        { recoveryId },
        { rootCapability: location.capability },
        signal,
      );
      assert.equal(prior.status, "recovered", JSON.stringify(prior));
      assert.equal(fs.existsSync(`${completion}.pending`), false);
      assert.equal(fs.readFileSync(completion, "utf8"), completionBytes);
      fs.writeFileSync(recordFile, releaseReady);
      fs.renameSync(completion, `${completion}.pending`);
    }
    assert.equal(
      reconcileInterruptedWorkLaunch(pass, launch, false, evidence),
      "interrupted",
    );
    assert.equal(fs.existsSync(`${completion}.pending`), false);
    assert.equal(fs.readFileSync(completion, "utf8"), completionBytes);
    const beforeManualTrials = fs.readFileSync(recordFile);
    for (const firstManual of [false, true]) {
      if (!exitedProcess) break;
      const { recoverExecution } = await import("../../src/index.ts");
      const recoveryId: string =
        target.dockerStages.at(-1) ?? owned.hostRecoveryId;
      const resume = (): Promise<RecoveryResult> =>
        recoverExecution(
          { recoveryId },
          { rootCapability: location.capability },
          signal,
        );
      // 技術回復済みだが旧実行枠しか知らない版を、停止下の明示処置後の状態へ戻す。
      // 今回は見回りを通さず公開回復入口自身に終了証跡と終端途中版を書かせる。
      const original = JSON.parse(beforeRelease.toString("utf8"));
      // 引渡しが捕捉するPIDは呼出し元に限るため、試験子の終了は正本の合成入力で再構成する。
      original.attempts[0].launchProcess = exitedProcess;
      if (firstManual) delete original.attempts[0].interruption;
      const beforeManual = Buffer.from(
        `${JSON.stringify(original, null, 2)}\n`,
      );
      fs.writeFileSync(recordFile, beforeManual);
      fs.unlinkSync(completion);
      const pending = `${recordFile}.pending`;
      const fault = t.mock.method(
        fs,
        "renameSync",
        (...args: Parameters<typeof rename>) => {
          if (args[0] === pending && args[1] === recordFile)
            throw Error("fixture_manual_terminal_publication_interrupted");
          return rename(...args);
        },
      );
      try {
        const incomplete = await resume();
        assert.ok(
          !("taskRecoveryCompleted" in incomplete) ||
            !incomplete.taskRecoveryCompleted,
          JSON.stringify(incomplete),
        );
        assert.ok(fs.existsSync(pending), JSON.stringify(incomplete));
        assert.deepEqual(fs.readFileSync(recordFile), beforeManual);
      } finally {
        fault.mock.restore();
      }
      const originalMarker = fs.readFileSync(completion);
      const candidate = fs.readFileSync(pending);
      const publishedGeneration = JSON.parse(candidate.toString("utf8"))
        .attempts[0].interruption.generation;
      assert.deepEqual(
        JSON.parse(originalMarker.toString("utf8")).interruption,
        {
          generation: publishedGeneration,
          recoveryId,
        },
      );
      const ownerKey = createHash("sha256").update(launch.taskId).digest("hex");
      const lock = path.join(
        root,
        ".crdd",
        "lock",
        `execution-model.task.${ownerKey}.lock`,
      );
      if (fs.existsSync(lock)) fs.unlinkSync(lock);
      const name = `execution-model.dispatch.${createHash("sha256").update("direct").digest("hex")}.lock`;
      const independent = acquireLock({
        directory: path.dirname(lock),
        name,
        identity: `${storage}:${name}`,
      });
      assert.equal(independent.status, "acquired");
      let complete: RecoveryResult;
      try {
        // 証跡を読んで確定するだけなら別世代の枠を奪わない。
        const independentFile = path.join(path.dirname(lock), name);
        const independentBytes = fs.readFileSync(independentFile);
        complete = await resume();
        assert.deepEqual(fs.readFileSync(independentFile), independentBytes);
        assert.equal(independent.lock.assertLive(), true);
      } finally {
        assert.equal(independent.lock.release(), true);
      }
      assert.equal(complete.status, "recovered", JSON.stringify(complete));
      assert.ok(
        "taskRecoveryCompleted" in complete && complete.taskRecoveryCompleted,
        JSON.stringify({
          complete,
          pending: fs.existsSync(pending),
          sameCandidate: fs.readFileSync(recordFile).equals(candidate),
          sameMarker: fs.readFileSync(completion).equals(originalMarker),
        }),
      );
      assert.deepEqual(fs.readFileSync(recordFile), candidate);
      assert.deepEqual(fs.readFileSync(completion), originalMarker);
      assert.equal(fs.existsSync(pending), false);
      assert.equal(fs.existsSync(owned.root), false);
      assert.equal(fs.existsSync(hostLock), false);
      if (homeLock) assert.equal(fs.existsSync(homeLock), false);
      if (firstManual) {
        // 終了証跡の確定直後に止まった場合は、見回りでも同じ世代を使う。
        fs.writeFileSync(recordFile, beforeManual);
        assert.equal(
          reconcileInterruptedWorkLaunch(pass, launch, true, undefined, true),
          "interrupted",
        );
        assert.deepEqual(fs.readFileSync(recordFile), candidate);
        assert.deepEqual(fs.readFileSync(completion), originalMarker);
      }
    }
    // この下の期限試験では最初の試行と終了証跡の組を使う。
    if (exitedProcess) {
      fs.writeFileSync(recordFile, beforeManualTrials);
      fs.writeFileSync(completion, completionBytes);
    }
    const sweep = { directory: root, binding: storage, isCurrent: () => true };
    const expires = completedAt + 14 * 24 * 60 * 60 * 1000;
    await retireCompletedWorkRecords(sweep, expires - 1);
    assert.equal(fs.existsSync(completion), true);
    await retireCompletedWorkRecords(sweep, expires);
    assert.equal(fs.existsSync(completion), false);
    assert.equal(
      JSON.parse(fs.readFileSync(recordFile, "utf8")).attempts[0].outcome,
      "interrupted",
    );
  });
