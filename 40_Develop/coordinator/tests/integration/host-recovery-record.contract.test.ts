/**
 * 分割保存の診断Host作成と回復を実Filesystemで確認する。
 * @packageDocumentation
 * @responsibility 作成前記録、固定参照、実体照合、保存不明と回収再入場を検証する。
 * @trace ERB-IT-003
 * @trace PRL-IT-013
 * @trace RFD-IT-013
 * @level IT
 * @scope 自己生成Repository-local領域と検証子Process。実AI・Dockerは使用しない。
 * @boundary Coordinator Host Lifecycle→EM Writer・共通Lock・Node Filesystem。
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { readWorkHostRecovery } from "@qual-lab/crdd-execution-model";
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";
import { createDoctorIsolationOperation } from "../../src/lifecycle/environment.ts";
import {
  acquireWorkHostRecoveryGeneration,
  cleanupOwnedOperationDirectories,
  getOwnedHostRecoveryId,
} from "../../src/lifecycle/host.ts";
import { hostRecoveryFixtureName } from "../support/contract-assertions.ts";
import {
  createHostNamespaceFixture,
  prepareFixtureRecovery,
} from "../support/recovery-repository.ts";

const modules = {
  operation: new URL("../../src/lifecycle/host.ts", import.meta.url).href,
  coordinator: new URL("../../src/index.ts", import.meta.url).href,
  environment: new URL("../../src/lifecycle/environment.ts", import.meta.url)
    .href,
  executor: import.meta.resolve("@qual-lab/crdd-executor"),
  model: import.meta.resolve("@qual-lab/crdd-execution-model"),
  repository: new URL(import.meta.resolve("@qual-lab/crdd-version-control"))
    .href,
};
// 現行Probeの記録準備。生存中と終了済みのケースで同じ準備処理を通す。
const workProbeSetup = `
function probeResources() {
  const snapshot = { resources: [{ key: "probe", identity: { kind: "container", dockerId: null,
    name: "crdd-fixture-probe", ownershipLabel: "crdd.coordinator.probe=fixture" },
    request: "not_issued", configuration: { image: null, command: null, environmentNames: null, mounts: null, networks: null, internal: null } }] };
  const cleanup = { cleanupOrder: ["probe"], setupTimeoutMs: 1000, unreceiptedAbsence: "retain", verifyLabelAbsence: true };
  const receipt = { resources: snapshot.resources.map(item => ({ ...item, request: "issued",
    identity: { ...item.identity, dockerId: "a".repeat(64) } })) };
  return { snapshot, cleanup, receipt };
}
function prepareWorkProbe(input, scenario) {
  const owned = hostOperations.createOwnedOperationDirectories(input);
  const probe = hostOperations.bindOwnedIsolationProbe(owned);
  const { snapshot, cleanup, receipt } = probeResources();
  const started = applyResourceEvent(null, { event: "submission", key: "probe", snapshot, cleanup });
  assert.ok(started);
  probe.record(started);
  assert.throws(() => hostOperations.cleanupOwnedOperationDirectories(owned));
  assert.equal(fs.existsSync(owned.root), true);
  if (scenario !== "probe_reentry_missing_receipt") {
    const received = applyResourceEvent(started, { event: "receipt", key: "probe", snapshot: receipt, cleanup });
    assert.ok(received);
    probe.record(received);
  }
  return { owned, recoveryId: hostOperations.getOwnedHostRecoveryId(owned) };
}
`;
const workProbeProcess = `
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import * as hostOperations from ${JSON.stringify(modules.operation)};
import { getRepository, resolveVerifiedRepositoryRoot } from ${JSON.stringify(modules.repository)};
import { applyResourceEvent } from ${JSON.stringify(modules.model)};
${workProbeSetup}
const [root, scenario] = process.argv.slice(2);
const located = getRepository(root);
assert.equal(located.status, "completed");
const { recoveryId } = prepareWorkProbe({ root: located.capability, purpose: "isolation_probe",
  recordingCurrent: () => resolveVerifiedRepositoryRoot(located.capability) === root }, scenario);
const operationId = recoveryId.slice("host-operation.".length);
const lock = path.join(root, ".crdd", "lock", "coordinator.host-operation." + operationId + ".lock");
const bytes = fs.readFileSync(lock);
const owner = JSON.parse(bytes).owner;
assert.equal(owner.processId, process.pid);
console.log(JSON.stringify({ recoveryId, pid: process.pid, lockDigest: createHash("sha256").update(bytes).digest("hex") }));
`;
const worker = `
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { mock } from "node:test";
import { syncBuiltinESMExports } from "node:module";
import { spawnSync } from "node:child_process";
import * as hostOperations from ${JSON.stringify(modules.operation)};
import { readWorkHostRecovery, prepareWorkMaintenanceStorage, applyResourceEvent } from ${JSON.stringify(modules.model)};
import { getRepository, resolveVerifiedRepositoryRoot } from ${JSON.stringify(modules.repository)};
${workProbeSetup}
const root = process.argv[2], scenario = process.argv[3];
const absentBeforeCleanup = process.argv[4] === "absent_before_cleanup";
fs.mkdirSync(path.join(root, ".git", "refs", "heads"), { recursive: true });
fs.mkdirSync(path.join(root, ".git", "info"));
fs.writeFileSync(path.join(root, ".git", "info", "exclude"), ".crdd/\\n");
fs.writeFileSync(path.join(root, ".git", "config"), "[core]\\nrepositoryformatversion = 0\\nbare = false\\n");
fs.writeFileSync(path.join(root, ".git", "HEAD"), "ref: refs/heads/main\\n");
fs.writeFileSync(path.join(root, ".git", "refs", "heads", "main"), "1".repeat(40)+"\\n");
const located = getRepository(root);
assert.equal(located.status, "completed");
const repository = located.capability;
const input = { root: repository, purpose: "isolation_probe",
  recordingCurrent: () => resolveVerifiedRepositoryRoot(repository) === root };
const workStorage = hostOperations.recoveryStorageInput(hostOperations.borrowCoordinatorRecoveryRepository(repository));
assert.deepEqual(prepareWorkMaintenanceStorage(workStorage,
  () => hostOperations.prepareExecutionStorageIgnore(repository), input.recordingCurrent, input.recordingCurrent), { status: "ready" });
const mkdir = fs.mkdirSync.bind(fs), rename = fs.renameSync.bind(fs), readFile = fs.readFileSync.bind(fs);
const liveOwner = scenario === "probe_reentry_live_owner";
let finishedOwner;
if (!liveOwner) {
  const child = spawnSync(process.execPath, ["--input-type=module", "-", root, scenario], {
    input: ${JSON.stringify(workProbeProcess)}, encoding: "utf8", windowsHide: true, timeout: 30_000,
  });
  assert.ifError(child.error);
  assert.equal(child.signal, null);
  assert.equal(child.status, 0, child.stderr);
  finishedOwner = JSON.parse(child.stdout);
  assert.equal(finishedOwner.pid, child.pid);
  assert.match(finishedOwner.recoveryId, /^host-operation[.]OP-[0-9]+$/);
}
const workOwner = liveOwner ? prepareWorkProbe(input, scenario) : null;
const recoveryId = workOwner?.recoveryId ?? finishedOwner.recoveryId;
const operationId = recoveryId.slice("host-operation.".length);
const stateFile = path.join(root, ".crdd", "recovery", "host-operation.repository." + operationId + ".json");
const owned = workOwner?.owned ?? (() => {
  const directory = path.join(root, ".crdd", "coordinator", operationId);
  return { root: directory, directories: { management: path.join(directory, "management") } };
})();
const host = () => {
  const result = readWorkHostRecovery(workStorage, recoveryId);
  assert.equal(result.status, "recorded", JSON.stringify(result));
  return result.record;
};
assert.equal(recoveryId, host().recoveryId);
assert.equal(owned.root, path.join(root, ".crdd", "coordinator", host().operationId));
assert.equal(Object.keys(host().childIdentities).length, 6);
assert.equal(host().phase, "active");
assert.equal(fs.existsSync(path.join(owned.root, ".coordinator-owned")), false);
assert.equal("hostPaths" in host(), false);
const { receipt } = probeResources();
const executorUrl = ${JSON.stringify(modules.executor)};
let notifications = 0, savedBeforeCleanup = false, faultObserved = false;
const unexpectedOperations = [];
const rejectOperation = (name) => () => {
  unexpectedOperations.push(name);
  throw Error("unexpected_probe_operation: " + name);
};
let checkpointError;
const displaced = path.join(root, "probe-management-before-replacement");
const displacedHost = path.join(root, "probe-host-before-cleanup");
const managementPath = owned.directories.management;
const readProbeFile = () => JSON.parse(readFile(stateFile, "utf8"));
const previousBytes = readFile(stateFile);
const previous = JSON.parse(previousBytes);
const cleanupPublicationModes = new Set([
  "probe_cleanup_intent_refused",
  "probe_cleanup_intent_response_lost",
  "probe_cleanup_intent_authorization_lost",
  "probe_cleanup_identity_unknown_after_intent",
]);
const cleanupIdentityModes = new Map([
  ["probe_cleanup_root_replaced", owned.root],
  ["probe_cleanup_child_replaced", path.join(owned.root, "workspace")],
  ["probe_cleanup_unknown_child", path.join(owned.root, "unknown-child")],
]);
const publicationFault = cleanupPublicationModes.has(scenario);
const changedIdentity = cleanupIdentityModes.get(scenario);
const authorizationLost = scenario === "probe_cleanup_intent_authorization_lost";
const checkAfterIntent = scenario === "probe_cleanup_identity_unknown_after_intent";
let recoveryAuthorized = true;
let observedChangedIdentity = false;
let intentPublished = false;
let beforeCleanup;
let expectedIntent;
const checkedDirectories = new Map();
const attemptedRemovals = [];
function filesystemIdentity(directory) {
  const observed = fs.lstatSync(directory, { bigint: true });
  assert.equal(observed.isDirectory(), true);
  return [observed.dev, observed.ino, observed.birthtimeNs];
}
if (!liveOwner) {
  // 試験が生成した所有者の終了と、唯一の物理ロックを確認してから処置済みとする。
  const lockDirectory = path.join(root, ".crdd", "lock");
  const operationId = host().operationId;
  const lockName = "coordinator.host-operation." + operationId + ".lock";
  assert.deepEqual(fs.readdirSync(lockDirectory), [lockName]);
  const lock = path.join(lockDirectory, lockName);
  assert.equal(fs.lstatSync(lock).isFile(), true);
  const bytes = readFile(lock);
  const record = JSON.parse(bytes);
  assert.equal(record.identity, "host-operation:" + operationId);
  assert.equal(record.owner.processId, finishedOwner.pid);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), finishedOwner.lockDigest);
  fs.rmSync(lock);
}
if (scenario === "probe_reentry") {
  // 公開回復の前に、元の回復IDと実体を借りる境界を分割記録で照合する。
  const acquire = (id = recoveryId) =>
    hostOperations.acquireWorkHostRecoveryGeneration(repository, id, input.recordingCurrent, "isolation_probe");
  const foreign = recoveryId === "host-operation.OP-999999"
    ? "host-operation.OP-999998" : "host-operation.OP-999999";
  const borrow = hostOperations.borrowHostRecoveryManagementDirectory;
  const open = fs.openSync.bind(fs);
  let unreadableReads = 0;
  const denyRead = mock.method(fs, "openSync", (file, ...args) => {
    if (String(file) === stateFile) {
      unreadableReads++;
      throw Object.assign(Error("fixture_probe_record_unreadable"), { code: "EACCES" });
    }
    return open(file, ...args);
  });
  syncBuiltinESMExports();
  try {
    assert.equal(acquire(), null);
    assert.ok(unreadableReads > 0);
    assert.ok(fs.lstatSync(owned.root).isDirectory());
  } finally {
    denyRead.mock.restore(); syncBuiltinESMExports();
  }
  assert.equal(acquire(foreign), null);
  const first = acquire();
  assert.ok(first);
  const before = borrow(recoveryId, first);
  try {
    assert.equal(borrow(recoveryId, {}), null);
    const copied = { ...first };
    const proxy = new Proxy(first, { get() { assert.fail("foreign recovery reference invoked a getter"); } });
    assert.equal(borrow(recoveryId, copied), null);
    assert.equal(borrow(recoveryId, proxy), null);
    assert.equal(hostOperations.releaseHostOperationRecoveryGeneration(copied), false);
    assert.equal(hostOperations.releaseHostOperationRecoveryGeneration(proxy), false);
    assert.equal(borrow(foreign, first), null);
    assert.equal(hostOperations.recoverOwnedHostDirectories(foreign, first).outcome.status, "blocked");
    assert.equal(before?.directory, managementPath);
    assert.equal(before.assertCurrent(), true);
  } finally {
    assert.equal(await hostOperations.releaseHostOperationRecoveryGeneration(first), true);
  }
  assert.equal(before.assertCurrent(), false);
  assert.equal(hostOperations.releaseHostOperationRecoveryGeneration(first), false);
  const second = acquire();
  assert.ok(second);
  try {
    const current = borrow(recoveryId, second);
    assert.equal(current?.directory, managementPath);
    assert.equal(current.assertCurrent(), true);
    const initial = filesystemIdentity(managementPath);
    rename(managementPath, displaced);
    try {
      mkdir(managementPath);
      try {
        assert.equal(current.assertCurrent(), false);
        assert.equal(borrow(recoveryId, second), null);
        assert.deepEqual(filesystemIdentity(displaced).slice(0, 2), initial.slice(0, 2));
        assert.deepEqual(readFile(stateFile), previousBytes);
      } finally {
        fs.rmdirSync(managementPath);
      }
    } finally {
      rename(displaced, managementPath);
    }
    assert.equal(current.assertCurrent(), true);
  } finally {
    assert.equal(await hostOperations.releaseHostOperationRecoveryGeneration(second), true);
  }
  assert.deepEqual(readFile(stateFile), previousBytes);
  assert.equal(before.assertCurrent(), false);
}
const injected = mock.module(executorUrl, { namedExports: {
  createExecutor: rejectOperation("createExecutor"),
  inspectResources: rejectOperation("inspectResources"),
  restartDockerEnvironment: rejectOperation("restartDockerEnvironment"),
  startDockerEnvironment: rejectOperation("startDockerEnvironment"),
  cleanupResources(target, _settings, callbacks) {
    try {
      assert.equal(target?.managementDirectory, managementPath);
      assert.deepEqual(target.resources, receipt);
    } catch {
      return rejectOperation("cleanupResources")();
    }
    notifications++;
    return { cancel: async () => {}, completion: (async () => {
      callbacks.onCleanupSubmitting();
      if (scenario === "probe_reentry_replaced_management") {
        rename(managementPath, displaced); mkdir(managementPath);
        faultObserved = true;
      }
      if (scenario === "probe_reentry_changed_record") {
        // 元の回復Ownerを通さない保存物の置換を、試験専用領域にだけ注入する。
        const original = readFile(stateFile, "utf8");
        const changed = original.replaceAll("a".repeat(64), "b".repeat(64));
        assert.notEqual(changed, original);
        fs.writeFileSync(stateFile, changed, "utf8");
        assert.equal(host().resources.snapshot.resources[0].identity.dockerId, "b".repeat(64));
        faultObserved = true;
      }
      const exact = scenario === "probe_reentry_wrong_receipt" ? {
        resources: receipt.resources.map(item => ({ ...item, identity: {...item.identity, dockerId: "b".repeat(64)} })),
      } : receipt;
      try {
        callbacks.onResourcesClosed(exact, [{ key: "probe", observation: "absent" }]);
      } catch (error) {
        checkpointError = error;
        throw error;
      }
      assert.equal(host().resources.checkpoints[0].observation, "absent");
      assert.equal(host().recoveryId, recoveryId);
      assert.ok(readProbeFile().revision > previous.revision);
      assert.ok(fs.lstatSync(owned.root).isDirectory());
      savedBeforeCleanup = true;
      if (publicationFault || changedIdentity) {
        beforeCleanup = readFile(stateFile);
        assert.equal(JSON.parse(beforeCleanup).record.cleanup, "not_requested");
        if (changedIdentity) {
          if (scenario !== "probe_cleanup_unknown_child") {
            const original = path.join(root, "host-before-identity-change");
            const identityBeforeMove = filesystemIdentity(changedIdentity);
            rename(changedIdentity, original);
            assert.deepEqual(filesystemIdentity(original), identityBeforeMove);
            checkedDirectories.set(original, identityBeforeMove);
          }
          mkdir(changedIdentity);
          checkedDirectories.set(changedIdentity, filesystemIdentity(changedIdentity));
          faultObserved = true;
        }
        if (absentBeforeCleanup) {
          const originalIdentity = filesystemIdentity(owned.root);
          rename(owned.root, displacedHost);
          assert.throws(() => fs.lstatSync(owned.root), { code: "ENOENT" });
          checkedDirectories.set(displacedHost, originalIdentity);
        } else {
          checkedDirectories.set(owned.root, filesystemIdentity(owned.root));
        }
      }
      return {
        processTerminationConfirmed: scenario !== "probe_reentry_process_unknown",
        cleanup: { confirmed: scenario !== "probe_reentry_cleanup_unknown" },
      };
    })() };
  },
} });
if (scenario === "probe_reentry_save_refused") {
  mock.method(fs, "renameSync", (from, to) => {
    if (String(to) === stateFile && JSON.parse(readFile(from, "utf8")).record.resources?.checkpoints[0]?.observation === "absent") {
      faultObserved = true;
      throw Error("fixture_probe_save_refused");
    }
    return rename(from, to);
  });
  syncBuiltinESMExports();
}
if (publicationFault || changedIdentity) {
  const remove = fs.rmSync.bind(fs);
  mock.method(fs, "rmSync", (target, ...args) => {
    if (String(target) === owned.root || checkedDirectories.has(String(target))) {
      attemptedRemovals.push(String(target));
      throw Error("unexpected_host_removal");
    }
    return remove(target, ...args);
  });
  if (publicationFault) {
    mock.method(fs, "renameSync", (from, to) => {
      if (String(to) === stateFile && String(from) === stateFile + ".pending") {
        const candidate = readFile(from);
        const next = JSON.parse(candidate);
        if (next.record.cleanup === "pending") {
          assert.equal(next.record.recoveryId, recoveryId);
          assert.equal(next.record.resources.checkpoints[0].observation, "absent");
          assert.deepEqual(readFile(stateFile), beforeCleanup);
          assert.equal(faultObserved, false);
          faultObserved = true;
          expectedIntent = candidate;
          if (scenario === "probe_cleanup_intent_refused") throw Error("fixture_host_cleanup_intent_refused");
          const result = rename(from, to);
          if (checkAfterIntent) {
            intentPublished = true;
            return result;
          }
          if (authorizationLost) {
            recoveryAuthorized = false;
            return result;
          }
          throw Error("fixture_host_cleanup_intent_response_lost");
        }
      }
      return rename(from, to);
    });
  }
  if (checkAfterIntent) {
    const lstat = fs.lstatSync.bind(fs);
    mock.method(fs, "lstatSync", (target, options) => {
      const observed = lstat(target, options);
      if (intentPublished && !observedChangedIdentity &&
          String(target) === owned.root && options?.bigint === true) {
        observedChangedIdentity = true;
        return Object.assign(observed, { dev: observed.dev + 1n });
      }
      return observed;
    });
  }
  syncBuiltinESMExports();
}
try {
  const { recoverExecution } = await import(${JSON.stringify(modules.coordinator)});
  const recover = () => recoverExecution({ recoveryId }, { rootCapability: repository }, new AbortController().signal);
  const result = await (async () => {
    if (!authorizationLost) return recover();
    const { recoverDockerIsolationProbe } = await import(${JSON.stringify(modules.environment)});
    const borrowed = hostOperations.borrowCoordinatorRecoveryRepository(repository);
    assert.ok(borrowed);
    const sameRepository = Object.freeze({
      ...borrowed,
      root: borrowed.root,
      purpose: borrowed.purpose,
      revalidate: () => recoveryAuthorized && borrowed.revalidate(),
    });
    const stopped = await recoverDockerIsolationProbe(recoveryId, sameRepository);
    assert.deepEqual(readWorkHostRecovery(hostOperations.recoveryStorageInput(sameRepository), recoveryId), {
      status: "unconfirmed", lockReleased: false,
    });
    return stopped;
  })();
  const completionUnknown = ["probe_reentry_process_unknown", "probe_reentry_cleanup_unknown"].includes(scenario);
  if (publicationFault || changedIdentity) {
    assert.equal(notifications, 1);
    assert.equal(savedBeforeCleanup, true);
    assert.equal(faultObserved, true);
    assert.deepEqual(attemptedRemovals, []);
    assert.equal(result.status, "blocked", JSON.stringify(result));
    assert.equal(result.recoveryId, recoveryId);
    assert.equal(result.hostCleanupCompleted, false);
    const retained = readProbeFile().record;
    assert.equal(retained.recoveryId, recoveryId);
    assert.equal(retained.phase, "active");
    assert.equal(retained.resources.checkpoints[0].observation, "absent");
    const candidate = stateFile + ".pending";
    if (changedIdentity || scenario === "probe_cleanup_intent_refused") {
      assert.deepEqual(readFile(stateFile), beforeCleanup);
      assert.equal(retained.cleanup, "not_requested");
    } else if (checkAfterIntent) {
      assert.equal(observedChangedIdentity, true);
      assert.equal(retained.cleanup, "unknown");
      const intent = JSON.parse(expectedIntent);
      assert.equal(readProbeFile().revision, intent.revision + 1);
      assert.deepEqual(retained, { ...intent.record, cleanup: "unknown" });
    } else {
      assert.deepEqual(readFile(stateFile), expectedIntent);
      assert.equal(retained.cleanup, "pending");
    }
    if (scenario === "probe_cleanup_intent_refused") {
      assert.deepEqual(readFile(candidate), expectedIntent);
      assert.equal(readWorkHostRecovery(workStorage, recoveryId).status, "unconfirmed");
    } else {
      assert.throws(() => fs.lstatSync(candidate), { code: "ENOENT" });
    }
    for (const [directory, identity] of checkedDirectories) {
      assert.deepEqual(filesystemIdentity(directory), identity);
    }
    if (absentBeforeCleanup)
      assert.throws(() => fs.lstatSync(owned.root), { code: "ENOENT" });
  } else if (scenario === "probe_reentry") {
    assert.equal(notifications, 1);
    assert.equal(savedBeforeCleanup, true);
    assert.equal(result.status, "recovered", JSON.stringify(result));
    assert.equal(result.recoveryId, null);
    assert.equal(result.hostCleanupCompleted, true);
    assert.equal(host().phase, "terminal");
    assert.equal(host().cleanup, "confirmed");
    assert.throws(() => fs.lstatSync(owned.root), { code: "ENOENT" });
    assert.equal((await recover()).status, "recovered");
    assert.equal(notifications, 1, "終端再入場で資源回収を再送しない");
  } else if (completionUnknown) {
    assert.equal(notifications, 1);
    assert.equal(savedBeforeCleanup, true);
    assert.equal(result.status, "blocked", JSON.stringify(result));
    assert.equal(result.reason, "docker_probe_cleanup_failed");
    assert.equal(result.recoveryId, recoveryId);
    assert.equal(result.hostCleanupCompleted, false);
    const retained = host();
    assert.equal(retained.recoveryId, recoveryId);
    assert.equal(retained.resources.checkpoints[0].observation, "absent");
    assert.equal(retained.cleanup, "not_requested");
    assert.ok(fs.lstatSync(owned.root).isDirectory());
    const next = hostOperations.acquireWorkHostRecoveryGeneration(repository, recoveryId, input.recordingCurrent, "isolation_probe");
    assert.ok(next, "終端不明でも元の回復参照で再入場できる");
    assert.equal(await hostOperations.releaseHostOperationRecoveryGeneration(next), true);
  } else {
    assert.equal(notifications, ["probe_reentry_missing_receipt", "probe_reentry_live_owner"].includes(scenario) ? 0 : 1);
    assert.equal(faultObserved, ["probe_reentry_save_refused", "probe_reentry_replaced_management", "probe_reentry_changed_record"].includes(scenario));
    assert.equal(savedBeforeCleanup, false);
    assert.equal(result.status, "blocked", JSON.stringify(result));
    assert.equal(result.recoveryId, recoveryId);
    assert.equal(result.hostCleanupCompleted, false);
    const persisted = scenario === "probe_reentry_save_refused"
      ? readProbeFile().record
      : host();
    assert.ok(persisted);
    assert.equal(persisted.cleanup, "not_requested");
    assert.notEqual(persisted.resources.checkpoints[0].observation, "absent");
    if (scenario === "probe_reentry_changed_record") {
      // 現行は保存要求を組み立てる前に、借用先と元の記録の照合で拒否する。
      assert.equal(result.reason, "docker_recovery_boundary_failed");
      assert.equal(checkpointError?.message, "docker_recovery_boundary_failed");
      assert.equal(persisted.resources.snapshot.resources[0].identity.dockerId, "b".repeat(64));
      const next = hostOperations.acquireWorkHostRecoveryGeneration(repository, recoveryId, input.recordingCurrent, "isolation_probe");
      assert.ok(next, "拒否後も回復Ownerを解放する");
      assert.equal(await hostOperations.releaseHostOperationRecoveryGeneration(next), true);
    }
    if (scenario === "probe_reentry_save_refused") {
      const pending = readWorkHostRecovery(workStorage, recoveryId);
      assert.equal(pending.status, "unconfirmed");
      assert.equal(pending.lockReleased, true);
      assert.deepEqual(readFile(stateFile), previousBytes);
      const candidate = JSON.parse(readFile(stateFile + ".pending", "utf8"));
      assert.equal(candidate.record.recoveryId, recoveryId);
      assert.equal(candidate.record.resources.checkpoints[0].observation, "absent");
    }
    assert.ok(fs.lstatSync(owned.root).isDirectory());
    if (scenario === "probe_reentry_replaced_management") assert.ok(fs.lstatSync(displaced).isDirectory());
  }
  assert.deepEqual(unexpectedOperations, []);
} finally {
  if (fs.existsSync(displaced)) { fs.rmdirSync(managementPath); rename(displaced, managementPath); }
  if (fs.existsSync(displacedHost)) rename(displacedHost, owned.root);
  injected.restore();
  mock.restoreAll(); syncBuiltinESMExports();
}
process.stdout.write(JSON.stringify({ scenario, absentBeforeCleanup, complete: true }));
`;

/**
 * 分割保存のProbe回復境界を独立した子Processごとに反証する。
 * @responsibility 保存不明を成功へ変換せず、別実体・別参照を削除しないことを確認する。
 * @trace ERB-IT-003
 * @trace PRL-IT-013
 * @precondition 不変worker本文のみ共有し、Repository・Map・Owner・故障は各Caseで独立。
 * @trace RFD-IT-013
 * @stimulus 正常な回復、保存・回収不明、記録と実体の差替え、生存中のOwner。
 * @observation 実State・Root・Receipt・固定回復ID・実Lockと子の終了。
 * @oracle 不明は保持。確認済みの場合だけ同じRootを清掃・終端保存する。
 * @cleanup 全子の同期終了後、検証済み自己生成Rootだけを既存fixtureで回収する。
 * @boundary 実EM／共通Lock／Filesystem。技術資源は合成値で、Docker不存在を主張しない。
 */
const probeScenarios = [
  "probe_reentry",
  "probe_reentry_wrong_receipt",
  "probe_reentry_missing_receipt",
  "probe_reentry_live_owner",
  "probe_reentry_process_unknown",
  "probe_reentry_cleanup_unknown",
  "probe_reentry_save_refused",
  "probe_reentry_replaced_management",
  "probe_reentry_changed_record",
  "probe_cleanup_intent_refused",
  "probe_cleanup_intent_response_lost",
  "probe_cleanup_intent_authorization_lost",
  "probe_cleanup_identity_unknown_after_intent",
  "probe_cleanup_root_replaced",
  "probe_cleanup_child_replaced",
  "probe_cleanup_unknown_child",
] as const;
const absentBeforeCleanupScenarios = [
  "probe_cleanup_intent_refused",
  "probe_cleanup_intent_response_lost",
  "probe_cleanup_intent_authorization_lost",
] as const satisfies readonly (typeof probeScenarios)[number][];
for (const [scenario, absence] of [
  ...probeScenarios.map((scenario) => [scenario, false] as const),
  ...absentBeforeCleanupScenarios.map((scenario) => [scenario, true] as const),
]) {
  const label = absence ? `${scenario} (Root不在)` : scenario;
  test(`Host Windows: EM Host記録と実体の閉包: ${label}`, (sub) => {
    const directory = createRepositoryTestDirectory("host-probe-recovery-");
    let completed = false;
    sub.after(() => {
      if (completed) directory.cleanup();
    });
    const result = spawnSync(
      process.execPath,
      [
        "--experimental-test-module-mocks",
        "--input-type=module",
        "-",
        directory.path,
        scenario,
        ...(absence ? ["absent_before_cleanup"] : []),
      ],
      { input: worker, encoding: "utf8", windowsHide: true, timeout: 30_000 },
    );
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      scenario,
      absentBeforeCleanup: absence,
      complete: true,
    });
    completed = true;
  });
}

/**
 * 実Node正常系の結果契約を維持する。
 * @trace ERB-IT-003
 * @precondition 試験が作成したRepositoryだけを使用する。
 * @stimulus 本番入口を呼ぶ。診断は受動・Operationは実行なし。
 * @observation 公開結果とHost Recovery IDの相関。
 * @oracle 各Hostの作成結果と保存記録の回復参照が一致する。
 * @cleanup Hostを回収し、試験が作成した領域だけを片付ける。
 * @boundary Coordinator→既存Node Owner→Node Filesystem。
 */
test("分割Probeは作成したHostと同じ回復参照を返す", {
  timeout: 120_000,
}, (t) => {
  const { input, parent } = createHostNamespaceFixture(t);
  const seen = new Set<string>();
  for (let attempt = 0; attempt < 2; attempt++) {
    const owned = createDoctorIsolationOperation(input.root);
    try {
      const recoveryId = getOwnedHostRecoveryId(owned);
      assert.equal(owned.hostRecoveryId, recoveryId);
      const observed = readWorkHostRecovery(
        prepareFixtureRecovery(input.root),
        recoveryId,
      );
      assert.equal(observed.status, "recorded");
      assert.equal(observed.record.recoveryId, recoveryId);
      assert.equal(recoveryId, `host-operation.${observed.record.operationId}`);
      assert.match(recoveryId, /^host-operation\.OP-[0-9]+$/u);
      assert.equal(owned.root, path.join(parent, observed.record.operationId));
      assert.ok(!seen.has(recoveryId));
      seen.add(recoveryId);
    } finally {
      cleanupOwnedOperationDirectories(owned);
      assert.throws(() => fs.lstatSync(owned.root), { code: "ENOENT" });
    }
  }
});

/** 作成途中の実体と操作別の確定記録・途中版を別々に観測する。 @trace ERB-IT-003 */
test("Host Windows: 分割Hostの作成中断では元の回復参照と実体を保全する", async (t) => {
  const workerPath = fileURLToPath(
    new URL("../fixtures/host-creation-interruption.ts", import.meta.url),
  );
  for (const [mode, exit, children, confirmed, pending] of [
    ["crash_after_root", 73, 0, null, false],
    ["crash_after_child", 73, 1, 1, false],
    ["root_receipt_refused", 0, 0, null, true],
    ["child_receipt_refused", 0, 1, 0, true],
    ["root_receipt_response_lost", 0, 0, 0, false],
  ] as const) {
    await t.test(mode, (s) => {
      let finished = true;
      const { root, parent, input } = createHostNamespaceFixture(
        s,
        () => finished,
      );
      finished = false;
      const run = spawnSync(process.execPath, [workerPath, root, mode], {
        encoding: "utf8",
        windowsHide: true,
        timeout: 30_000,
      });
      assert.ifError(run.error);
      assert.equal(run.signal, null);
      assert.equal(run.status, exit, run.stderr);
      const { recoveryId } = JSON.parse(run.stdout);
      assert.match(recoveryId, /^host-operation\.OP-[0-9]{6,}$/u);
      finished = true;
      const operationId = recoveryId.slice("host-operation.".length);
      const directory = path.join(parent, operationId);
      assert.deepEqual(fs.readdirSync(parent), [operationId]);
      assert.deepEqual(
        fs.readdirSync(directory),
        children ? ["workspace"] : [],
      );
      const identity = (target: string) => {
        const { dev, ino, birthtimeNs } = fs.lstatSync(target, {
          bigint: true,
        });
        return {
          dev: String(dev),
          ino: String(ino),
          birthtimeNs: String(birthtimeNs),
        };
      };
      const rootIdentity = identity(directory);
      const childIdentity = children
        ? identity(path.join(directory, "workspace"))
        : null;
      const recovery = path.join(root, ".crdd", "recovery");
      const name = hostRecoveryFixtureName(recoveryId, "repository");
      const file = path.join(recovery, name);
      const candidate = `${file}.pending`;
      assert.deepEqual(
        fs
          .readdirSync(recovery)
          .filter((name) => name.startsWith("host-operation."))
          .sort(),
        pending ? [name, `${name}.pending`] : [name],
      );
      const stored = fs.readFileSync(file);
      const { record } = JSON.parse(stored.toString("utf8"));
      assert.equal(record.recoveryId, recoveryId);
      assert.equal(record.phase, "preparing");
      assert.equal(record.cleanup, "not_requested");
      assert.deepEqual(
        record.rootIdentity,
        confirmed === null ? null : rootIdentity,
      );
      assert.deepEqual(
        record.childIdentities,
        confirmed === 1 ? { workspace: childIdentity } : {},
      );
      const pendingBytes = pending ? fs.readFileSync(candidate) : null;
      if (pendingBytes) {
        const { record: next } = JSON.parse(pendingBytes.toString("utf8"));
        assert.equal(next.recoveryId, recoveryId);
        assert.deepEqual(next.rootIdentity, rootIdentity);
        assert.deepEqual(
          next.childIdentities,
          children ? { workspace: childIdentity } : {},
        );
      }
      const lockDirectory = path.join(root, ".crdd", "lock");
      const hostKey = createHash("sha256")
        .update(operationId.toLowerCase())
        .digest("hex");
      const recordLock = path.join(
        lockDirectory,
        `execution-model.host-record.${hostKey}.lock`,
      );
      const recordLockBytes =
        mode === "crash_after_child" ? fs.readFileSync(recordLock) : null;
      if (recordLockBytes) {
        assert.equal(
          JSON.parse(recordLockBytes.toString("utf8")).owner.processId,
          run.pid,
        );
      } else {
        assert.throws(() => fs.lstatSync(recordLock), { code: "ENOENT" });
      }
      const read = readWorkHostRecovery(
        prepareFixtureRecovery(input.root),
        recoveryId,
      );
      if (pending || recordLockBytes) {
        assert.equal(read.status, "unconfirmed");
      } else {
        assert.ok(read.status === "recorded");
        assert.equal(read.record.recoveryId, recoveryId);
        assert.equal(read.record.phase, "preparing");
      }
      if (exit === 73) {
        const lock = path.join(
          lockDirectory,
          `coordinator.host-operation.${operationId}.lock`,
        );
        const owned = fs.readFileSync(lock);
        assert.equal(
          JSON.parse(owned.toString("utf8")).owner.processId,
          run.pid,
        );
        assert.equal(
          acquireWorkHostRecoveryGeneration(
            input.root,
            recoveryId,
            input.recordingCurrent,
            "isolation_probe",
          ),
          null,
        );
        assert.deepEqual(fs.readFileSync(lock), owned);
      }
      assert.deepEqual(fs.readFileSync(file), stored);
      if (pendingBytes)
        assert.deepEqual(fs.readFileSync(candidate), pendingBytes);
      if (recordLockBytes)
        assert.deepEqual(fs.readFileSync(recordLock), recordLockBytes);
      assert.deepEqual(identity(directory), rootIdentity);
      if (children)
        assert.deepEqual(
          identity(path.join(directory, "workspace")),
          childIdentity,
        );
    });
  }
});
