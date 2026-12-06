/**
 * 並列試験の自己所有Repositoryだけで通常のHTTP Serverを起動する。
 * @trace PRL-IT-012
 * @boundary 実Server・実保存とDocker／Providerの有限代役。外部通信はしない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mock } from "node:test";
import { installWorkAttemptBoundaryObservation } from "../../../coordinator/tests/support/work-attempt-boundary-observation.ts";
import { installWorkAttemptIsolationFixture } from "../../../coordinator/tests/support/work-attempt-isolation.ts";

const [, , directory, pauseRole, fixtureMode] = process.argv;
const editSample = fixtureMode === "edit-sample";
const beforeEffect = fixtureMode === "before-effect";
const objectiveSequence = fixtureMode === "objective-sequence";
assert.ok(
  process.send &&
    directory &&
    path.dirname(directory) ===
      path.resolve(import.meta.dirname, "../../../../.crdd/tests") &&
    /^server-work-parallel-[a-z0-9]+$/iu.test(path.basename(directory)) &&
    fs.realpathSync.native(directory) === directory &&
    process.env.LOCALAPPDATA === path.join(directory, ".crdd") &&
    fs.realpathSync.native(process.env.LOCALAPPDATA) ===
      process.env.LOCALAPPDATA &&
    (pauseRole === "editor" || pauseRole === "reviewer") &&
    (fixtureMode === undefined ||
      (editSample && pauseRole === "reviewer") ||
      (objectiveSequence && pauseRole === "reviewer") ||
      (beforeEffect && pauseRole === "editor")),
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
const stop = latch();
const stopServer = () => {
  gate.resolve();
  stop.resolve();
};
let boundary: Awaited<
  ReturnType<typeof installWorkAttemptBoundaryObservation>
> | null = null;
let boundaryCheck: Promise<void> | undefined;
let boundarySendFailure: unknown;
const receive = (message: unknown) => {
  if (message === "release") gate.resolve();
  else if (message === "stop") stopServer();
  else if (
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
    ...((editSample || objectiveSequence) && { editedPaths: ["sample.txt"] }),
    ...(beforeEffect && {
      pauseBeforeEffect: (facts) => {
        void send({ kind: "before-effect", ...facts }).catch(stopServer);
      },
    }),
    waitForStage: async (activity) => {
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
      if (activity.role !== pauseRole) return;
      const currentGate = gate;
      if (process.connected) await send({ kind: "stage", ...activity });
      await currentGate.promise;
      if (editSample) gate = latch();
    },
  });
  if (editSample) boundary = await installWorkAttemptBoundaryObservation();
  const { startWorkbench } = await import("../../src/app.ts");
  const server = await startWorkbench({ workingDirectory: directory });
  try {
    await send({ kind: "listening", address: server.baseUrl });
    await stop.promise;
  } finally {
    await server.close();
    await boundaryCheck;
  }
  if (boundarySendFailure) throw boundarySendFailure;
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
