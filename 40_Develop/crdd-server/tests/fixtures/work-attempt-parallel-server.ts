/**
 * 並列試験の自己所有Repositoryだけで通常のHTTP Serverを起動する。
 * @trace PRL-IT-012
 * @boundary 実Server・実保存とDocker／Providerの有限代役。外部通信はしない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PassThrough, Writable } from "node:stream";
import { mock } from "node:test";
import { installWorkAttemptBoundaryObservation } from "../support/work-attempt-boundary-observation.ts";
import { installWorkAttemptIsolationFixture } from "../support/work-attempt-isolation.ts";
import { testWorkbenchAssets } from "../support/workbench-assets.ts";

const [, , directory, pauseRole, fixtureMode] = process.argv;
const editSample = fixtureMode === "edit-sample";
const beforeEffect = fixtureMode === "before-effect";
const recoveryOrigin = fixtureMode === "recovery-origin";
const recoveryObserver = fixtureMode === "recovery-observer";
const holdReviewCleanup = fixtureMode === "hold-review-cleanup";
const objectiveSequence = fixtureMode === "objective-sequence";
const mergeConflict = fixtureMode === "merge-conflict";
// 再起動の試験で、受付だけを行い取り出さないServer。
const admitOnly = fixtureMode === "admit-only";
// 段階で止まらず、短い間隔で見回るServer。別プロセスの終端を拾う試験に使う。
const fastSweep = fixtureMode === "fast-sweep";
assert.ok(
  process.send &&
    directory &&
    path.dirname(directory) ===
      path.resolve(import.meta.dirname, "../../../../.crdd-tmp/tests") &&
    /^server-work-parallel-[a-z0-9]+$/iu.test(path.basename(directory)) &&
    fs.realpathSync.native(directory) === directory &&
    process.env.LOCALAPPDATA === path.join(directory, ".crdd") &&
    fs.realpathSync.native(process.env.LOCALAPPDATA) ===
      process.env.LOCALAPPDATA &&
    (pauseRole === "editor" || pauseRole === "reviewer") &&
    (fixtureMode === undefined ||
      (editSample && pauseRole === "reviewer") ||
      (mergeConflict && pauseRole === "reviewer") ||
      (objectiveSequence && pauseRole === "reviewer") ||
      (recoveryOrigin && pauseRole === "reviewer") ||
      (recoveryObserver && pauseRole === "editor") ||
      (holdReviewCleanup && pauseRole === "reviewer") ||
      (beforeEffect && pauseRole === "editor") ||
      ((admitOnly || fastSweep) && pauseRole === "editor")),
);

const send = (message: object) =>
  new Promise<void>((resolve, reject) => {
    assert.ok(process.send);
    process.send(message, (error: Error | null) =>
      error ? reject(error) : resolve(),
    );
  });
function latch() {
  let resolve = () => {};
  const promise = new Promise<void>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}
let gate = latch();
const cleanupGate = latch();
let cleanupHeld = false;
let reviewStarted = false;
const stop = latch();
const stopServer = () => {
  gate.resolve();
  cleanupGate.resolve();
  stop.resolve();
};
let boundary: Awaited<
  ReturnType<typeof installWorkAttemptBoundaryObservation>
> | null = null;
let boundaryCheck: Promise<void> | undefined;
let boundarySendFailure: unknown;
let invokeMcp: ((frame: unknown) => Promise<unknown>) | undefined;
let mcpOperation: Promise<void> | undefined;
let mcpFailure: unknown;
let startMaintenance: (() => void) | undefined;
const receive = (message: unknown) => {
  if (message === "release") gate.resolve();
  else if (message === "release-cleanup" && cleanupHeld) cleanupGate.resolve();
  else if (message === "stop") stopServer();
  else if (message === "recover" && startMaintenance) {
    const start = startMaintenance;
    startMaintenance = undefined;
    start();
  } else if (
    invokeMcp &&
    message &&
    typeof message === "object" &&
    "kind" in message &&
    message.kind === "mcp" &&
    "frame" in message
  ) {
    const run = invokeMcp;
    const { frame } = message;
    mcpOperation = (mcpOperation ?? Promise.resolve())
      .then(() => run(frame))
      .then((response) => send({ kind: "mcp-result", response }))
      .catch((error: unknown) => {
        mcpFailure = error;
        stopServer();
      });
  } else if (
    boundary &&
    message &&
    typeof message === "object" &&
    "kind" in message &&
    message.kind === "observe-boundary" &&
    "operationId" in message &&
    typeof message.operationId === "string" &&
    "settlements" in message &&
    Array.isArray(message.settlements) &&
    !boundaryCheck
  ) {
    const { operationId, settlements } = message;
    boundaryCheck = send({
      kind: "boundary",
      confirmed: boundary.matches(operationId, settlements),
      reversed: boundary.matches(operationId, [...settlements].reverse()),
      partial: boundary.matches(operationId, settlements.slice(0, 1)),
    }).catch((error: unknown) => {
      boundarySendFailure = error;
      stopServer();
    });
  }
};
process.on("message", receive);
process.once("disconnect", stopServer);
mock.method(globalThis, "fetch", () => assert.fail("fixture_fetch_forbidden"));

try {
  let task = 0;
  const isolation = await installWorkAttemptIsolationFixture({
    invalidReview: () => false,
    ...((editSample || objectiveSequence || mergeConflict) && {
      editedPaths: ["sample.txt"],
    }),
    // 死んだ別プロセスの代役Docker資源を、この側から確認済みとは言えない。
    ...(recoveryObserver && { foreignResourcesUnobserved: true }),
    ...(holdReviewCleanup && {
      waitForRemoval: async (facts) => {
        if (!reviewStarted || cleanupHeld) return;
        cleanupHeld = true;
        if (process.connected) await send({ kind: "cleanup-held", ...facts });
        await cleanupGate.promise;
      },
    }),
    ...(beforeEffect && {
      pauseBeforeEffect: (facts) => {
        void send({ kind: "before-effect", ...facts }).catch(stopServer);
      },
    }),
    waitForStage: async (activity) => {
      if (mergeConflict) {
        assert.equal(activity.workspace, directory);
        const sample = path.join(directory, "sample.txt");
        const entry = fs.lstatSync(sample);
        assert.ok(
          entry.isFile() && !entry.isSymbolicLink() && entry.nlink === 1,
        );
        const text = fs.readFileSync(sample, "utf8");
        const resolved = "merge resolved by the fixture\n";
        if (activity.role === "editor") {
          assert.equal(activity.provider, "codex");
          assert.match(text, /^<<<<<<< /mu);
          fs.writeFileSync(sample, resolved);
        } else {
          assert.equal(activity.provider, "claude");
          assert.equal(text, resolved);
        }
      }
      if (objectiveSequence) {
        try {
          const workspace = path.relative(directory, activity.workspace);
          assert.ok(
            workspace === "" ||
              /^\.crdd\/workspaces\/[a-f0-9-]{36}\/worktree$/u.test(
                workspace.replaceAll("\\", "/"),
              ),
          );
          assert.equal(
            fs.realpathSync.native(activity.workspace),
            activity.workspace,
          );
          const sample = path.join(activity.workspace, "sample.txt");
          const entry = fs.lstatSync(sample);
          assert.ok(
            entry.isFile() && !entry.isSymbolicLink() && entry.nlink === 1,
          );
          if (activity.role === "editor") {
            assert.equal(activity.provider, "codex");
            assert.equal(
              fs.readFileSync(sample, "utf8"),
              task === 0 ? "human dirty\n" : `task ${task}\n`,
            );
            task++;
            fs.writeFileSync(sample, `task ${task}\n`);
          } else {
            assert.equal(activity.provider, "claude");
            assert.equal(fs.readFileSync(sample, "utf8"), `task ${task}\n`);
            if (task === 2) await send({ kind: "objective-sequence-edited" });
          }
        } catch (cause) {
          await send({
            kind: "objective-sequence-check-failed",
            message:
              cause instanceof Error ? cause.message : "stage check failed",
          });
          throw cause;
        }
        return;
      }
      if (editSample) {
        const workspace = path.relative(directory, activity.workspace);
        assert.match(
          workspace.replaceAll("\\", "/"),
          /^\.crdd\/workspaces\/[a-f0-9-]{36}\/worktree$/u,
        );
        assert.equal(
          fs.realpathSync.native(activity.workspace),
          activity.workspace,
        );
        const sample = path.join(activity.workspace, "sample.txt");
        const entry = fs.lstatSync(sample);
        assert.ok(
          entry.isFile() && !entry.isSymbolicLink() && entry.nlink === 1,
        );
        const edited = "edited by Codex fixture\n";
        if (activity.role === "editor") {
          assert.equal(activity.provider, "codex");
          assert.match(fs.readFileSync(sample, "utf8"), /^fixture\r?\n$/u);
          fs.writeFileSync(sample, edited);
        } else {
          assert.equal(activity.provider, "claude");
          assert.equal(fs.readFileSync(sample, "utf8"), edited);
        }
      }
      if (admitOnly || fastSweep) return;
      if (activity.role !== pauseRole) return;
      if (holdReviewCleanup && activity.role === "reviewer")
        reviewStarted = true;
      const currentGate = gate;
      if (process.connected) await send({ kind: "stage", ...activity });
      await currentGate.promise;
      if (editSample) gate = latch();
    },
  });
  if (editSample) boundary = await installWorkAttemptBoundaryObservation();
  if (beforeEffect || recoveryOrigin || recoveryObserver) {
    const owner = await import("../../src/service/cycle.ts");
    mock.module(import.meta.resolve("../../src/service/cycle.ts"), {
      namedExports: {
        ...owner,
        captureWorkServerHost: async () => "a".repeat(64),
      },
    });
  }
  const { startWorkbench } = await import("../../src/app.ts");
  const { createWorkAttemptRuns } = await import(
    "../../src/service/attempt.ts"
  );
  const baseRuns =
    mergeConflict || recoveryObserver || admitOnly
      ? createWorkAttemptRuns()
      : fastSweep
        ? createWorkAttemptRuns({ sweepIntervalMs: 300 })
        : undefined;
  // 受付だけのServerは、きっかけと見回りを受けても待機行列を評価しない。
  const workRuns =
    baseRuns && admitOnly
      ? { ...baseRuns, wake: () => true, startMaintenance() {} }
      : baseRuns;
  if (workRuns && mergeConflict) {
    const { createMcpServerFactory } = await import(
      "../../src/transport/mcp.ts"
    );
    const { runMcpStdio } = await import("../../src/transport/mcp-stdio.ts");
    const factory = createMcpServerFactory({
      workAttempts: {
        runs: workRuns,
        repository: { kind: "local", directory },
      },
    });
    invokeMcp = async (frame) => {
      const input = new PassThrough();
      let text = "";
      const output = new Writable({
        write(chunk, _encoding, complete) {
          text += String(chunk);
          complete();
          input.end();
        },
      });
      try {
        const result = runMcpStdio(
          factory,
          input,
          output,
          AbortSignal.timeout(15_000),
        );
        input.write(`${JSON.stringify(frame)}\n`);
        assert.equal((await result).transportCleanupConfirmed, true);
        return JSON.parse(text);
      } finally {
        input.destroy();
        output.destroy();
      }
    };
  }
  const server = await startWorkbench(
    { workbenchAssets: testWorkbenchAssets, workingDirectory: directory },
    workRuns && recoveryObserver
      ? {
          ...workRuns,
          startMaintenance(scope, options) {
            assert.ok(options.recovery);
            startMaintenance = () => workRuns.startMaintenance(scope, options);
          },
        }
      : workRuns,
  );
  try {
    await send({ kind: "listening", address: server.baseUrl });
    await stop.promise;
  } finally {
    await mcpOperation;
    await server.close();
    await boundaryCheck;
  }
  if (boundarySendFailure) throw boundarySendFailure;
  if (mcpFailure) throw mcpFailure;
  if (process.connected)
    await send({
      kind: "stopped",
      stages: isolation.stages,
      priorResourceCounts: isolation.priorResourceCounts,
      resourcesRemaining: isolation.remaining(),
    });
} finally {
  boundary?.close();
  process.removeListener("message", receive);
  process.removeListener("disconnect", stopServer);
  if (process.connected) process.disconnect?.();
}
