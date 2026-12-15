/**
 * 現行の試行・Host・Docker発行前記録を所有する試験子。
 * @trace PRL-IT-013
 * @trace ERB-IT-004
 * @boundary 試験Rootと実ロックだけ。Docker・AI・外部通信は発行しない。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { acquireProviderHomeLock } from "@qual-lab/crdd-executor";
import { createResourceOperationFixture } from "../support/resource-operation.ts";
import { PROVIDER_HOME_ROOT_SEGMENTS } from "../../src/lifecycle/environment.ts";
import { captureExecutionProcess } from "../../src/lifecycle/execution-process.ts";
import {
  getOwnedHostRecoveryId,
  persistWorkDockerCheckpoint,
  registerWorkHostDockerIntent,
  confirmWorkDockerStartRecord,
} from "../../src/lifecycle/host.ts";
import { startFixtureTaskHost } from "../support/task-host-fixture.ts";
import {
  prepareAuthCreateRequest,
  prepareWorkAuthCreateSubmission,
} from "./docker-auth-create-closure-verifier.ts";

const [mode, root] = process.argv.slice(2);
const fixtureParent = path.resolve(
  import.meta.dirname,
  "../../../../.crdd-tmp/tests",
);
assert.ok(
  process.platform === "win32" &&
    process.send &&
    (mode === "host" ||
      mode === "docker" ||
      mode === "docker-exit" ||
      mode === "auth") &&
    root &&
    path.dirname(root) === fixtureParent &&
    /^node-host-namespace-[a-z0-9]+$/iu.test(path.basename(root)) &&
    fs.realpathSync.native(root) === root &&
    process.cwd() === root &&
    process.env.LOCALAPPDATA === path.join(root, ".crdd", "fixture-profile"),
);

const title =
  mode === "auth" ? "auth-create-verification" : "stopped-recovery-owner";
const workspaceId = "direct";
// 通常完了の処置は意図的に呼ばず、実際のProcess終了まで元所有権を残す。
const { owned, handoff } = await startFixtureTaskHost(
  root,
  title,
  [],
  {
    instruction: "試験",
    acceptanceCriteria: ["確認"],
    allowedPaths: ["result.txt"],
    readPaths: [],
  },
  workspaceId,
  captureExecutionProcess,
);
const { taskId } = handoff.item;
const hostRecoveryId = getOwnedHostRecoveryId(owned);
assert.ok(hostRecoveryId);
let dockerRecoveryId: string | undefined;
let authIntentHash: string | undefined;
let preparedAuth: object | undefined;
if (mode !== "host") {
  const identity = createResourceOperationFixture().identity;
  const homeDirectory = path.join(
    process.env.LOCALAPPDATA,
    ...PROVIDER_HOME_ROOT_SEGMENTS,
  );
  fs.mkdirSync(homeDirectory, { recursive: true });
  const home = acquireProviderHomeLock(
    identity.stableLogicalHomeBindingHash,
    homeDirectory,
  );
  assert.equal(home.status, "acquired");
  const registered = await registerWorkHostDockerIntent(
    owned,
    ({ operationId, repositoryBinding }) =>
      `${JSON.stringify({ ...identity, operationId, repositoryBinding, recoveryCorrelationId: handoff.item.attemptId })}\n`,
  );
  assert.equal(registered?.status, "saved");
  const operation = registered.record.operation;
  assert.equal(operation.resources, null);
  assert.equal(operation.execution.providerStart, "not_started");
  assert.equal(operation.execution.externalSend, "not_issued");
  assert.equal(operation.execution.sharedWrite, "not_issued");
  dockerRecoveryId = operation.recoveryId;
  if (mode === "auth") {
    assert.ok(owned.directories);
    const emptyHome = path.join(owned.directories.tmp, "empty-home");
    fs.mkdirSync(emptyHome);
    const { request } = prepareAuthCreateRequest(
      emptyHome,
      `crdd-auth-${identity.ownershipLabel.slice(-16)}`,
      identity.ownershipLabel,
    );
    const intent = persistWorkDockerCheckpoint(
      owned,
      registered,
      prepareWorkAuthCreateSubmission(request),
    );
    assert.equal(intent?.status, "saved");
    assert.equal(
      confirmWorkDockerStartRecord(owned, intent).status,
      "confirmed",
    );
    authIntentHash = intent.version.payloadSha256;
    preparedAuth = {
      event: "intent",
      pid: process.pid,
      taskId,
      attemptId: handoff.item.attemptId,
      workspaceId,
      hostRecoveryId,
      recoveryId: dockerRecoveryId,
      dispatch: handoff.launch.reference,
      processIdentity: await captureExecutionProcess(),
      stateSha256: intent.version.payloadSha256,
      startRevision: registered.version.revision,
      intentRevision: intent.version.revision,
    };
  }
  assert.equal(home.lock.assertLive(), true);
}
assert.equal(handoff.launch.assertLive(), true);
process.send({
  pid: process.pid,
  taskId,
  attemptId: handoff.item.attemptId,
  dispatch: handoff.launch.reference,
  hostRecoveryId,
  dockerRecoveryId,
  authIntentHash,
  preparedAuth,
});
// どちらも終了まで保持し、製品の解放・清掃を代行しない。
if (mode === "docker-exit") {
  process.once("message", (message) => {
    assert.equal(message, "exit-without-cleanup");
    process.exit(0);
  });
}
process.stdin.resume();
