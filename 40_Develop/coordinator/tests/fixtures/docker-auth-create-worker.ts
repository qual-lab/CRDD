/**
 * 承認済みの認証作成一件を、現行の分割保存へ記録する手動試験子。
 * @packageDocumentation
 * @trace PRL-IT-013
 * @boundary 専用試験Root、親のIPC、固定の認証コンテナ一件だけ。Providerは起動しない。
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prepareIsolation } from "@qual-lab/crdd-docker-isolation";
import { resolveVerifiedRepositoryRoot } from "@qual-lab/crdd-version-control";
import { observeDockerRecoveryConfigIdentity } from "../../../docker-isolation/src/cleanup/execute.ts";
import {
  observeTrustedDockerCli,
  verifyTrustedDockerCliSnapshot,
} from "../../../docker-isolation/src/docker-cli/trust.ts";
import { containerCreation } from "../../../docker-isolation/src/execution/preparation.ts";
import { DIAGNOSTIC_IMAGE } from "../../../docker-isolation/src/image/assets.ts";
import {
  getIsolationSettings,
  PROVIDER_HOME_ROOT_SEGMENTS,
} from "../../src/lifecycle/environment.ts";
import { captureExecutionProcess } from "../../src/lifecycle/execution-process.ts";
import {
  acquireProviderHomeLock,
  borrowCoordinatorRecoveryRepository,
  getOwnedHostRecoveryId,
  persistWorkDockerCheckpoint,
  registerWorkHostDockerIntent,
  confirmWorkDockerStartRecord,
} from "../../src/lifecycle/host.ts";
import { startFixtureTaskHost } from "../support/task-host-fixture.ts";
import { executionSelection } from "./ai-selection.ts";
import {
  observeWorkAuthCreateIntent,
  prepareAuthCreateRequest,
  prepareWorkAuthCreateSubmission,
} from "./docker-auth-create-closure-verifier.ts";

assert.deepEqual(process.argv.slice(2), ["--approved-work-auth-create"]);
assert.ok(
  process.send && process.connected,
  "work_auth_create_parent_ipc_required",
);
assert.equal(process.platform, "win32");
const root = fs.realpathSync.native(process.cwd());
const distribution = fs.realpathSync.native(
  fileURLToPath(new URL("../../../..", import.meta.url)),
);
const expectedRoot = path.join(
  distribution,
  ".crdd",
  "tests",
  "auth-create-closure",
);
assert.equal(process.cwd(), expectedRoot);
assert.equal(root, expectedRoot);
assert.equal(fs.lstatSync(expectedRoot).isSymbolicLink(), false);
const profile = path.join(root, ".crdd", "fixture-profile");
assert.equal(process.env.LOCALAPPDATA, profile);

const title = "auth-create-verification";
const workspaceId = "direct";
const { owned, repository, handoff } = await startFixtureTaskHost(
  root,
  title,
  [], // 終端を代行せず、子の停止後に親が現行の回復を呼ぶ。
  undefined,
  workspaceId,
  captureExecutionProcess,
);
const { taskId } = handoff.item;
assert.equal(resolveVerifiedRepositoryRoot(repository), root);
assert.ok(owned.directories);
const directories = owned.directories;
const emptyHome = directories.providerHome;
/** マウント元は元Hostの同じ空の通常ディレクトリに限る。 @trace PRL-IT-013 */
function observeEmptyHome() {
  const identity = () => {
    const current = fs.lstatSync(emptyHome, { bigint: true });
    assert.ok(current.isDirectory() && !current.isSymbolicLink());
    assert.equal(fs.realpathSync.native(emptyHome), emptyHome);
    return [current.dev, current.ino, current.birthtimeNs];
  };
  const before = identity();
  assert.deepEqual(fs.readdirSync(emptyHome), []);
  assert.deepEqual(identity(), before);
  return before;
}
const emptyHomeIdentity = observeEmptyHome();
const access = borrowCoordinatorRecoveryRepository(repository, root);
assert.ok(access);
const hostRecoveryId = getOwnedHostRecoveryId(owned);
assert.ok(hostRecoveryId);
const suffix = randomBytes(8).toString("hex");
const homeBinding = randomBytes(32).toString("hex");
const name = "crdd-auth-" + suffix;
const label = "crdd.coordinator.runtime=" + suffix;
const homeDir = path.join(profile, ...PROVIDER_HOME_ROOT_SEGMENTS);
fs.mkdirSync(homeDir, { recursive: true });
assert.equal(fs.realpathSync.native(homeDir), homeDir);
const home = acquireProviderHomeLock(homeBinding, homeDir);
assert.equal(home.status, "acquired");

const started = await registerWorkHostDockerIntent(
  owned,
  ({ operationId, repositoryBinding }) =>
    JSON.stringify({
      schema: "crdd-coordinator/operation-identity/v6",
      operationNonce: randomUUID(),
      provider: "codex",
      consumer: "coordinator",
      operationId,
      recoveryCorrelationId: handoff.item.attemptId,
      executionSelection: executionSelection("executor", {
        provider: "codex",
        model: "gpt-5.5",
        effort: "low",
      }),
      taskAttempt: 0,
      stableLogicalHomeBindingHash: homeBinding,
      providerHomeIdentityHash: randomBytes(32).toString("hex"),
      repositoryBinding,
      ownershipLabel: label,
      operationMode: "isolated_task",
      workspaceMountMode: "read_write",
    }) + "\n",
);
assert.equal(started?.status, "saved");
assert.equal(started.version.revision, 1);
const { resource, request } = prepareAuthCreateRequest(
  directories,
  name,
  label,
);
assert.ok(prepareIsolation(request, getIsolationSettings()));
const intent = persistWorkDockerCheckpoint(
  owned,
  started,
  prepareWorkAuthCreateSubmission(request),
);
assert.equal(intent?.status, "saved");
assert.equal(
  intent.record.operation.recoveryId,
  started.record.operation.recoveryId,
);
assert.equal(intent.version.revision, started.version.revision + 1);
const authority = {
  recoveryId: intent.record.operation.recoveryId,
  hostRecoveryId,
  taskId,
  attemptId: handoff.item.attemptId,
  workspaceId,
  stateSha256: intent.version.payloadSha256,
  startRevision: started.version.revision,
  intentRevision: intent.version.revision,
};
const lock = home.lock;
const published = intent.record.operation;
const readIntent = () => observeWorkAuthCreateIntent(access, authority);

/** 発行前後の同一版と生存中の元所有権。 @trace PRL-IT-013 */
function verifyIntent() {
  assert.equal(resolveVerifiedRepositoryRoot(repository), root);
  assert.equal(handoff.launch.assertLive(), true);
  assert.equal(lock.assertLive(), true);
  assert.equal(confirmWorkDockerStartRecord(owned, intent).status, "confirmed");
  const current = readIntent();
  assert.deepEqual(current.operation, published);
  assert.equal(current.operation.execution.providerStart, "not_started");
  assert.equal(current.operation.execution.externalSend, "not_issued");
  assert.equal(current.operation.execution.sharedWrite, "not_issued");
  assert.deepEqual(observeEmptyHome(), emptyHomeIdentity);
}

verifyIntent();
const permission = once(process, "message", {
  signal: AbortSignal.timeout(30_000),
});
process.send({
  ...authority,
  event: "intent",
  pid: process.pid,
  processIdentity: await captureExecutionProcess(),
  dispatch: handoff.launch.reference,
});
assert.deepEqual(await permission, [
  {
    event: "create",
    recoveryId: authority.recoveryId,
    stateSha256: authority.stateSha256,
  },
]);
verifyIntent();

const config = path.join(directories.management, "auth-create-config");
fs.mkdirSync(config);
const configIdentity = observeDockerRecoveryConfigIdentity(config);
const trust = observeTrustedDockerCli();
const fixedExecutable =
  "C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe";
assert.equal(trust.executablePath, fixedExecutable);
const argv = containerCreation(resource, null);
assert.deepEqual(argv, [
  "create",
  "--pull=never",
  "--network",
  "none",
  "--read-only",
  "--name",
  name,
  "--label",
  label,
  "--cap-drop=ALL",
  "--security-opt=no-new-privileges",
  "--user=65532:65532",
  "--env",
  "HOME=/provider-home",
  "--mount",
  "type=bind,src=" +
    directories.providerHome +
    ",dst=/provider-home,bind-propagation=rprivate,readonly",
  DIAGNOSTIC_IMAGE,
  "python",
  "-c",
  "pass",
]);

/** 同じOwnerと一時設定だけで固定CLIを呼ぶ。 @trace PRL-IT-013 */
function runDocker(args: readonly string[]) {
  assert.equal(process.connected, true);
  assert.equal(observeDockerRecoveryConfigIdentity(config), configIdentity);
  assert.equal(verifyTrustedDockerCliSnapshot(trust), fixedExecutable);
  verifyIntent();
  const result = spawnSync(
    fixedExecutable,
    [
      "--host",
      "npipe:////./pipe/dockerDesktopLinuxEngine",
      "--config",
      config,
      ...args,
    ],
    {
      shell: false,
      windowsHide: true,
      encoding: "utf8",
      env: { SystemRoot: process.env.SystemRoot ?? "C:\\Windows" },
      timeout: 10_000,
      maxBuffer: 1_048_576,
    },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  return result;
}

const image = runDocker([
  "image",
  "inspect",
  DIAGNOSTIC_IMAGE,
  "--format",
  "{{.Id}}",
]);
assert.equal(
  image.stdout.trim(),
  DIAGNOSTIC_IMAGE.slice(DIAGNOSTIC_IMAGE.indexOf("@") + 1),
);
const created = runDocker(argv);
const dockerId = created.stdout.trim();
assert.match(dockerId, /^[a-f0-9]{64}$/u);
assert.ok(Number.isSafeInteger(created.pid) && created.pid > 0);
const values = JSON.parse(runDocker(["container", "inspect", dockerId]).stdout);
assert.equal(values.length, 1);
assert.equal(values[0].Id, dockerId);
assert.equal(values[0].Name, "/" + name);
assert.deepEqual(
  values[0].Config.Labels,
  Object.fromEntries([label.split("=")]),
);
assert.equal(values[0].State.Status, "created");
verifyIntent();
process.send({
  ...authority,
  event: "created",
  phase: "auth_create_unknown",
  pid: process.pid,
  containerName: name,
  ownershipLabel: label,
  image: DIAGNOSTIC_IMAGE,
  dockerId,
  createCli: {
    pid: created.pid,
    status: created.status,
    signal: created.signal,
    stdoutBytes: Buffer.byteLength(created.stdout),
    stderrBytes: Buffer.byteLength(created.stderr),
  },
  receiptRegistered: false,
  providerStarted: false,
});
// 成功通知はOS上の停止と別。親の明示停止まで所有権を保持する。
process.once("disconnect", () => {
  process.exitCode = 1;
  process.stdin.destroy();
});
process.stdin.resume();
