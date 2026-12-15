/**
 * 合成Repositoryの片付け前に、分割保存の終端と記録の版だけを確認する。
 * @trace ARCH-000008, ARCH-000015
 * @boundary 試験専用の読取り。書込み・削除・回復・外部実行を行わない。
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { readWorkDockerTerminal } from "../../src/recovery/docker-home.ts";
import { readWorkLaunchIdentity } from "../../src/recovery/host-record.ts";
import {
  hostRecordName,
  readDockerRecordName,
} from "../../src/store/recovery-record-name.ts";
import { parseDockerTaskRecoveryId } from "../../src/recovery/validation.ts";
import {
  absent,
  readWorkRecord,
  sameWorkFile,
  workFileIdentity,
} from "../../src/store/codec.ts";
import {
  executionStorageRoot,
  operationTemporaryDirectory,
} from "../../src/store/layout.ts";
import { observeWorkRecoveryRepository } from "../../src/store/lock.ts";
import {
  observeWorkRecords,
  observeWorkStorageLayout,
} from "../../src/store/observation.ts";
import { isResourceId, snapshotStateRecord } from "../../src/store/value.ts";
import { loadTask } from "../../src/task/record.ts";
import {
  type QueueItem,
  sameWorkLaunch,
} from "../../src/workspace/identity.ts";

type TrialAttempt = QueueItem & Readonly<{ workspaceId: string }>;

const completionFields = new Set([
  "binding",
  "attempt",
  "completedAt",
  "hostPayloadSha256",
  "docker",
]);
const completionDockerFields = new Set(["recoveryId", "payloadSha256", "home"]);
const completionDockerGroupFields = new Set(["scope", "records"]);

/** 読取りだけの根拠。物理Docker・Git・試験ディレクトリの現在性は呼出し側が別途確認する。 */
export function observeClosedWorkTrialRecords(
  access: unknown,
  expected?: TrialAttempt,
): boolean {
  try {
    const authority = observeWorkRecoveryRepository(access);
    if (!authority || observeWorkStorageLayout(authority) !== "work")
      return false;
    const root = authority.repositoryRoot;
    const storage = executionStorageRoot(root);
    const recovery = path.join(storage, "recovery");
    const store = observeWorkRecords(root, [recovery]);
    const names = fs.readdirSync(recovery).sort();
    const current = () =>
      store.binding === authority.repositoryBinding &&
      authority.revalidate() &&
      store.check();
    if (!expected)
      return (
        names.length === 0 && current() && fs.readdirSync(recovery).length === 0
      );
    if (!isResourceId(expected.taskId) || !isResourceId(expected.attemptId))
      return false;

    const dockerName = names.find((name) => name.startsWith("docker-task."));
    if (!dockerName) return false;
    const match = readDockerRecordName(dockerName);
    if (match.pending || match.taskId !== expected.taskId) return false;
    const dockerFile = path.join(recovery, dockerName);
    const docker = readWorkRecord(dockerFile);
    const recoveryId = (
      docker.value as { operation?: { recoveryId?: unknown } } | null
    )?.operation?.recoveryId;
    const identity = parseDockerTaskRecoveryId(recoveryId);
    if (!identity || identity.operationNonce !== match.operationNonce)
      return false;
    const terminal = readWorkDockerTerminal(access, identity.token);
    if (
      terminal.status !== "confirmed" ||
      terminal.scope !== "attempt" ||
      terminal.outcome !== "completed" ||
      terminal.docker.payloadSha256 !==
        createHash("sha256").update(docker.bytes).digest("hex")
    )
      return false;

    const taskFile = store.taskFile(expected.taskId);
    const taskIdentity = workFileIdentity(taskFile);
    const { task, bytes } = loadTask(taskFile, expected.taskId, store);
    const [attempt] = task.attempts;
    const launch = attempt?.launchGeneration && {
      ...expected,
      launchGeneration: attempt.launchGeneration,
    };
    if (
      !attempt ||
      task.objectiveId !== null ||
      task.attempts.length !== 1 ||
      attempt.id !== expected.attemptId ||
      attempt.workspaceId !== expected.workspaceId ||
      attempt.origin !== "task" ||
      attempt.state !== "terminal" ||
      attempt.outcome !== "completed" ||
      !launch ||
      !sameWorkLaunch(launch, terminal.attempt)
    )
      return false;

    const hostName = hostRecordName(expected.taskId, terminal.operationId);
    const completionName = `work-completion.${terminal.operationId}.json`;
    const expectedNames = [dockerName, hostName];
    let completionCurrent = () => true;
    if (names.includes(completionName)) {
      expectedNames.push(completionName);
      const completionFile = path.join(recovery, completionName);
      const completionIdentity = workFileIdentity(completionFile);
      const saved = readWorkRecord(completionFile);
      const evidence = snapshotStateRecord(saved.value, completionFields);
      const launchProof = readWorkLaunchIdentity(evidence?.attempt);
      const docker = snapshotStateRecord(
        evidence?.docker,
        completionDockerGroupFields,
      );
      const dockerProof =
        docker?.scope === "attempt" &&
        Array.isArray(docker.records) &&
        docker.records.length === 1
          ? snapshotStateRecord(docker.records[0], completionDockerFields)
          : null;
      const completedAt =
        typeof evidence?.completedAt === "string"
          ? Date.parse(evidence.completedAt)
          : NaN;
      if (
        !evidence ||
        evidence.binding !== store.binding ||
        !launchProof ||
        !sameWorkLaunch(launch, launchProof) ||
        !Number.isFinite(completedAt) ||
        new Date(completedAt).toISOString() !== evidence.completedAt ||
        completedAt < Date.parse(terminal.host.createdAt) ||
        evidence.hostPayloadSha256 !== terminal.host.payloadSha256 ||
        dockerProof?.recoveryId !== identity.token ||
        dockerProof.payloadSha256 !== terminal.docker.payloadSha256
      )
        return false;
      completionCurrent = () =>
        sameWorkFile(completionFile, completionIdentity, saved.bytes);
    }
    expectedNames.sort();
    const onlyExpected = (actual: readonly string[]) =>
      actual.length === expectedNames.length &&
      actual.every((name, index) => name === expectedNames[index]);
    return (
      onlyExpected(names) &&
      current() &&
      absent(`${taskFile}.pending`) &&
      sameWorkFile(taskFile, taskIdentity, bytes) &&
      absent(operationTemporaryDirectory(root, terminal.operationId)) &&
      completionCurrent() &&
      terminal.checkTerminal() &&
      onlyExpected(fs.readdirSync(recovery).sort())
    );
  } catch {
    return false;
  }
}
