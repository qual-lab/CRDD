/**
 * 分割試行の並行試験用の子。子ごとに有限Docker CLI代役を所有する。
 * @trace ERB-IT-004
 * @trace ARCH-000004
 * @trace ARCH-000008
 * @boundary 本番Coordinatorと実Git・実保存。Docker・Provider・外部通信は発行しない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { installWorkAttemptIsolationFixture } from "../support/work-attempt-isolation.ts";
import { createTestRepositoryEnvironment } from "../support/repository-environment.ts";

const [root, workspaceId, taskId, attemptId, pauseRole] = process.argv.slice(2);
const fixtureParent = path.resolve(
  import.meta.dirname,
  "../../../../.crdd-tmp/tests",
);
assert.ok(
  process.send &&
    root &&
    path.dirname(root) === fixtureParent &&
    /^work-parallel-[a-z0-9]+$/iu.test(path.basename(root)) &&
    fs.realpathSync.native(root) === root &&
    process.env.LOCALAPPDATA === path.join(root, ".crdd") &&
    workspaceId &&
    taskId &&
    attemptId &&
    (pauseRole === "editor" || pauseRole === "reviewer"),
);
const send = (message: object) =>
  new Promise<void>((resolve, reject) =>
    process.send?.(message, (error: Error | null) =>
      error ? reject(error) : resolve(),
    ),
  );

const controller = new AbortController();
let authorized = true;
let invalidReview = false;
let release = () => {};
const gate = new Promise<void>((resolve) => {
  release = resolve;
});
const receive = (message: unknown) => {
  assert.ok(
    message === "release" ||
      message === "cancel" ||
      message === "revoke" ||
      message === "fail",
  );
  if (message === "revoke") authorized = false;
  if (message === "revoke" || message === "cancel") controller.abort();
  if (message === "fail") invalidReview = true;
  release();
};
process.on("message", receive);
process.once("disconnect", () => {
  controller.abort();
  release();
});

try {
  const fixture = await installWorkAttemptIsolationFixture({
    waitForStage: async (activity) => {
      if (activity.role !== pauseRole) return;
      await send({ kind: "ready", ...activity });
      await gate;
    },
    invalidReview: () => invalidReview,
  });
  const { evaluateWorkspaceHead } = await import("@qual-lab/crdd-coordinator");
  const access = {
    root: { directory: root },
    principalId: "parallel-owner",
    revalidate: () => authorized,
  };
  const started = await evaluateWorkspaceHead(
    access,
    createTestRepositoryEnvironment(access.root.directory),
    workspaceId,
    controller.signal,
    () => ({ status: "allowed", access }),
  );
  const completion =
    started.status === "started" ? await started.completion : started;
  await send({
    kind: "done",
    completion,
    stages: fixture.stages,
    priorResourceCounts: fixture.priorResourceCounts,
    resourcesRemaining: fixture.remaining(),
  });
} catch (error) {
  await send({ kind: "worker_error", message: String(error) });
  process.exitCode = 2;
} finally {
  process.removeListener("message", receive);
  if (process.connected) process.disconnect?.();
}
