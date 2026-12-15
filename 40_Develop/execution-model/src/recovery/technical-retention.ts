/**
 * 試行の終了が確定した時刻を、同じ世代の技術記録へ結び付ける。
 * @responsibility 終了証跡を保存し、上位が渡した保持期間を過ぎた同じ試行の技術記録と完了した修復の退避記録を整理する。
 * @trace ARCH-000008
 * @boundary 分割保存の確定済み技術記録に限る。Task結果や物理資源は変更しない。
 */
import fs from "node:fs";
import path from "node:path";
import type { Lock, LockReference } from "@qual-lab/crdd-lock";
import {
  absent,
  encodeRecord,
  finishMatchingWorkPublication,
  publish,
  readSettledWorkRecord,
  readWorkRecord,
  recordVersion,
  sameWorkFile,
  workFileIdentity,
} from "../store/codec.ts";
import { executionStorageRoot, isWorkUuid } from "../store/layout.ts";
import {
  acquireWorkLock,
  finishWorkLock,
  isWorkLockContention,
  scopeName,
  workOwnerLockName,
} from "../store/lock.ts";
import {
  observePreparedWorkStore,
  observeWorkStorageArea,
  operationTemporaryAbsent,
} from "../store/observation.ts";
import { waitForWorkTimer } from "../store/retry.ts";
import { isRecord, snapshotStateRecord } from "../store/value.ts";
import { loadTask } from "../task/record.ts";
import {
  sameWorkLaunch,
  type WorkLaunchIdentity,
} from "../workspace/identity.ts";
import {
  matchesWorkDockerIntents,
  readWorkDockerTerminal,
} from "./docker-home.ts";
import { retireExpiredDockerRepairArchives } from "./docker-repair.ts";
import { readDockerRestartAdmission } from "./docker-restart-admission.ts";
import { loadHostRecord, readWorkLaunchIdentity } from "./host-record.ts";
import {
  dockerRecordName,
  findDockerRecordFile,
  findHostRecordFile,
  hostRecordName,
} from "../store/recovery-record-name.ts";
import { parseDockerTaskRecoveryId } from "./validation.ts";
import { observeAttemptWriteRecovery } from "./work-write.ts";

const dayMilliseconds = 86_400_000;
const completionFile = /^work-completion\.(OP-[0-9]{6,39})\.json$/u;
const operationName = /^OP-[0-9]{6,39}$/u;
const sha256 = /^[a-f0-9]{64}$/u;
const completionFields = new Set([
  "binding",
  "attempt",
  "completedAt",
  "hostPayloadSha256",
  "docker",
]);
const interruptionCompletionFields = new Set([
  ...completionFields,
  "interruption",
]);
const interruptionFields = new Set(["generation", "recoveryId"]);
const dockerFields = new Set(["recoveryId", "payloadSha256", "home"]);
const dockerCompletionFields = new Set(["scope", "records"]);

type FinishedDockerRecord = Readonly<{
  recoveryId: string;
  payloadSha256: string;
}>;
type FinishedDockerRecords = Readonly<{
  scope: "attempt" | "stage" | "interruption";
  records: readonly FinishedDockerRecord[];
}>;
type InterruptedCompletion = Readonly<{
  generation: string;
  recoveryId: string;
}>;

function readInterruptedCompletion(value: unknown, operationId: string) {
  const record = snapshotStateRecord(value, interruptionFields);
  const recoveryId = record?.recoveryId;
  return record &&
    isWorkUuid(record.generation) &&
    typeof recoveryId === "string" &&
    (recoveryId === `host-operation.${operationId}` ||
      parseDockerTaskRecoveryId(recoveryId))
    ? { generation: record.generation, recoveryId }
    : null;
}

/** 元の終了証跡が識別した回収世代を読む。途中版だけでは終了とみなさない。 */
export function readWorkInterruptionCompletion(
  repositoryRoot: string,
  binding: string,
  attempt: WorkLaunchIdentity,
  operationId: string,
) {
  const unavailable = { status: "unconfirmed" } as const;
  if (!operationName.test(operationId)) return unavailable;
  try {
    const directory = path.join(
      executionStorageRoot(repositoryRoot),
      "recovery",
    );
    const area = observeWorkStorageArea(repositoryRoot, [directory]);
    const file = path.join(directory, `work-completion.${operationId}.json`);
    const pending = `${file}.pending`;
    if (area.binding !== binding || !area.check()) return unavailable;
    const missing = absent(file);
    const staged = !absent(pending);
    if (!missing && staged) return unavailable;
    if (missing && !staged)
      return area.check() && absent(file) && absent(pending)
        ? ({ status: "missing" } as const)
        : unavailable;
    const candidate = missing ? pending : file;
    const identity = workFileIdentity(candidate);
    const saved = readWorkRecord(candidate);
    const body = snapshotStateRecord(saved.value, interruptionCompletionFields);
    const original = readWorkLaunchIdentity(body?.attempt);
    const interruption = readInterruptedCompletion(
      body?.interruption,
      operationId,
    );
    if (
      body?.binding !== binding ||
      !original ||
      !sameWorkLaunch(attempt, original) ||
      !interruption ||
      !sameWorkFile(
        candidate,
        identity,
        saved.bytes,
        () => area.check() && absent(missing ? file : pending),
      )
    )
      return unavailable;
    return { status: "identified", interruption, staged } as const;
  } catch {
    return unavailable;
  }
}

/** 中断の資源回収と実行枠の解放を確認した後、元の技術記録だけを終了時刻へ結ぶ。 */
export function recordInterruptedTechnicalCompletion(
  repositoryRoot: string,
  binding: string,
  attempt: WorkLaunchIdentity,
  operationId: string,
  stages: readonly string[],
  interruption: InterruptedCompletion,
  revalidate: () => boolean,
  mode: "resume" | "observe" | "observe_pending" = "resume",
) {
  if (
    !isWorkUuid(interruption.generation) ||
    (interruption.recoveryId !== `host-operation.${operationId}` &&
      interruption.recoveryId !== stages.at(-1))
  )
    return false;
  const records: FinishedDockerRecord[] = [];
  for (const recoveryId of stages) {
    const terminal = readWorkDockerTerminal(
      { purpose: "recovery", root: { directory: repositoryRoot }, revalidate },
      recoveryId,
      "retirement_after_interruption",
    );
    if (
      terminal.status !== "confirmed" ||
      terminal.repository.repositoryBinding !== binding ||
      terminal.operationId !== operationId ||
      !sameWorkLaunch(terminal.attempt, attempt) ||
      !terminal.checkTerminal()
    )
      return false;
    records.push({ recoveryId, payloadSha256: terminal.docker.payloadSha256 });
  }
  return (
    recordTechnicalCompletion(
      repositoryRoot,
      binding,
      {
        taskId: attempt.taskId,
        attemptId: attempt.attemptId,
        workspaceId: attempt.workspaceId,
        launchGeneration: attempt.launchGeneration,
      },
      operationId,
      records.length ? { scope: "interruption", records } : null,
      revalidate,
      mode,
      interruption,
    ) === true
  );
}

/** 終了済みの元記録を上書きせず、不明な証跡は整理の根拠にしない。 */
export function recordTechnicalCompletion(
  repositoryRoot: string,
  binding: string,
  attempt: WorkLaunchIdentity,
  operationId: string,
  docker: FinishedDockerRecords | null,
  revalidate: () => boolean,
  mode: "create" | "resume" | "observe" | "observe_pending" = "create",
  interruption?: InterruptedCompletion,
) {
  if (!operationName.test(operationId)) return;
  const root = executionStorageRoot(repositoryRoot);
  const directory = path.join(root, "recovery");
  const file = path.join(directory, `work-completion.${operationId}.json`);
  try {
    if (!revalidate()) return;
    const pending = `${file}.pending`;
    const existing = !absent(file) ? file : !absent(pending) ? pending : null;
    if (
      (existing && mode === "create") ||
      (mode === "observe" && existing !== file) ||
      (mode === "observe_pending" && existing !== pending)
    )
      return;
    const area = observeWorkStorageArea(repositoryRoot, [root, directory]);
    if (area.binding !== binding || !area.check()) return;
    const hostId = `host-operation.${operationId}`;
    const hostFile = findHostRecordFile(directory, hostId);
    if (!hostFile) return;
    const hostIdentity = workFileIdentity(hostFile);
    const host = loadHostRecord(hostFile, binding, hostId);
    if (
      !host?.attempt ||
      !sameWorkLaunch(host.attempt, attempt) ||
      host.record.phase !== "terminal" ||
      host.record.cleanup !== "confirmed"
    )
      return;
    const createdAt = Date.parse(host.record.createdAt);
    const previous = existing ? readWorkRecord(existing) : null;
    const timestamp =
      previous && isRecord(previous.value)
        ? previous.value.completedAt
        : new Date().toISOString();
    if (typeof timestamp !== "string") return;
    const finished = Date.parse(timestamp);
    if (
      !Number.isFinite(createdAt) ||
      !Number.isFinite(finished) ||
      finished < createdAt ||
      new Date(finished).toISOString() !== timestamp
    )
      return;
    const files = docker?.records.map((record) => {
      const reference = parseDockerTaskRecoveryId(record.recoveryId);
      const dockerFile =
        reference && findDockerRecordFile(directory, reference.operationNonce);
      if (!reference || !dockerFile)
        throw Error("work_technical_retirement_unconfirmed");
      const saved = readSettledWorkRecord(dockerFile);
      if (
        saved.status !== "recorded" ||
        recordVersion(1, saved.bytes).payloadSha256 !== record.payloadSha256 ||
        !isRecord(saved.value) ||
        !isRecord(saved.value.operation) ||
        saved.value.operation.recoveryId !== reference.token ||
        typeof saved.value.operation.identityJson !== "string"
      )
        throw Error("work_technical_retirement_unconfirmed");
      const home = JSON.parse(
        saved.value.operation.identityJson,
      ).stableLogicalHomeBindingHash;
      if (
        typeof home !== "string" ||
        path.basename(dockerFile) !==
          dockerRecordName(attempt.taskId, reference.operationNonce, home)
      )
        throw Error("work_technical_retirement_unconfirmed");
      return {
        record: { ...record, home },
        file: dockerFile,
        bytes: saved.bytes,
        identity: workFileIdentity(dockerFile),
      };
    });
    // 不変の証跡を一度だけ出版する。正本用ロックを追加せず、書込み不明をHost回復へ波及させない。
    const completion = {
      binding,
      attempt,
      completedAt: timestamp,
      hostPayloadSha256: host.version.payloadSha256,
      docker:
        docker && files
          ? { scope: docker.scope, records: files.map((file) => file.record) }
          : null,
      ...(interruption && { interruption }),
    };
    const expectedDockerIntents = docker
      ? new Map(
          docker.records.map(({ recoveryId, payloadSha256 }) => [
            recoveryId,
            payloadSha256,
          ]),
        )
      : undefined;
    const check = () =>
      revalidate() &&
      area.check() &&
      absent(`${hostFile}.pending`) &&
      operationTemporaryAbsent(repositoryRoot, operationId) &&
      sameWorkFile(hostFile, hostIdentity, host.bytes) &&
      ((docker?.scope !== "interruption" && mode === "create") ||
        matchesWorkDockerIntents(
          repositoryRoot,
          operationId,
          binding,
          expectedDockerIntents,
        )) &&
      (files?.every(
        ({ file, bytes, identity }) =>
          absent(`${file}.pending`) && sameWorkFile(file, identity, bytes),
      ) ??
        true);
    if (previous && !previous.bytes.equals(encodeRecord(completion))) return;
    if (mode === "observe_pending")
      return (
        check() &&
        absent(file) &&
        readWorkRecord(pending).bytes.equals(encodeRecord(completion))
      );
    if (existing === file)
      return (
        check() &&
        absent(pending) &&
        readWorkRecord(file).bytes.equals(encodeRecord(completion))
      );
    if (existing === pending)
      finishMatchingWorkPublication(file, null, completion, check, () => {});
    else publish(file, null, completion, check);
    return (
      check() &&
      absent(pending) &&
      readWorkRecord(file).bytes.equals(encodeRecord(completion))
    );
  } catch {
    // 証跡がない場合は元の技術記録を保持する。Task終端を失敗へ書き換えない。
  }
}

function readCompletedDocker(value: unknown, taskId: string) {
  const body = snapshotStateRecord(value, dockerCompletionFields);
  if (
    !body ||
    (body.scope !== "attempt" &&
      body.scope !== "stage" &&
      body.scope !== "interruption") ||
    !Array.isArray(body.records) ||
    body.records.length === 0 ||
    (body.scope === "attempt" && body.records.length !== 1)
  )
    return null;
  const records = [];
  const operationIds = new Set<string>();
  for (const value of body.records) {
    const record = snapshotStateRecord(value, dockerFields);
    const recovery = record && parseDockerTaskRecoveryId(record.recoveryId);
    if (
      !recovery ||
      typeof record?.payloadSha256 !== "string" ||
      !sha256.test(record.payloadSha256) ||
      typeof record.home !== "string" ||
      !sha256.test(record.home)
    )
      return null;
    const fileName = dockerRecordName(
      taskId,
      recovery.operationNonce,
      record.home,
    );
    if (operationIds.has(recovery.operationNonce)) return null;
    operationIds.add(recovery.operationNonce);
    records.push({
      ...recovery,
      fileName,
      stableLogicalHomeBindingHash: record.home,
      payloadSha256: record.payloadSha256,
    });
  }
  return { scope: body.scope, records };
}

/** 保持日数は操作の履歴と同じ規則（正の安全な整数で、ミリ秒も安全な整数）で受け付ける。 */
function readRetentionMilliseconds(days: unknown) {
  return typeof days === "number" &&
    Number.isSafeInteger(days) &&
    days > 0 &&
    Number.isSafeInteger(days * dayMilliseconds)
    ? days * dayMilliseconds
    : null;
}

function readExpiredCompletion(
  file: string,
  binding: string,
  now: number,
  retentionMilliseconds: number,
) {
  const saved = readSettledWorkRecord(file);
  if (saved.status !== "recorded") return null;
  const normal = snapshotStateRecord(saved.value, completionFields);
  const body =
    normal ?? snapshotStateRecord(saved.value, interruptionCompletionFields);
  if (
    !body ||
    body.binding !== binding ||
    typeof body.completedAt !== "string" ||
    typeof body.hostPayloadSha256 !== "string" ||
    !sha256.test(body.hostPayloadSha256)
  )
    return null;
  const completed = Date.parse(body.completedAt);
  if (
    !Number.isFinite(completed) ||
    new Date(completed).toISOString() !== body.completedAt ||
    now - completed < retentionMilliseconds
  )
    return null;
  const attempt = readWorkLaunchIdentity(body.attempt);
  if (!attempt) return null;
  const docker = readCompletedDocker(body.docker, attempt.taskId);
  if (body.docker !== null && !docker) return null;
  const operationId = completionFile.exec(path.basename(file))?.[1];
  const interruption =
    !normal && operationId
      ? readInterruptedCompletion(body.interruption, operationId)
      : null;
  if (
    (!normal && !interruption) ||
    (interruption &&
      ((docker && docker.scope !== "interruption") ||
        (interruption.recoveryId !== `host-operation.${operationId}` &&
          interruption.recoveryId !== docker?.records.at(-1)?.token))) ||
    (!interruption && docker?.scope === "interruption")
  )
    return null;
  const identity = workFileIdentity(file);
  return {
    attempt,
    completed,
    docker,
    interruption,
    hostPayloadSha256: body.hostPayloadSha256,
    unchanged: () =>
      absent(`${file}.pending`) && sameWorkFile(file, identity, saved.bytes),
  };
}

type RetirementTarget = Readonly<{
  directory: string;
  binding: string;
  isCurrent: () => boolean;
  /** 上位が設定から読んだ保持日数。読めない場合はnullとし、何も削除しない。 */
  retentionDays: number | null;
}>;

/** Taskがまだある場合は所有側の書込みと直列化する。削除済みTaskやWorkspaceは作り直さない。 */
function observeRetirementOwner(
  root: string,
  attempt: WorkLaunchIdentity,
  interruption: InterruptedCompletion | null,
) {
  const file = path.join(root, "works", "tasks", `${attempt.taskId}.json`);
  const read = () => {
    if (!absent(`${file}.pending`)) return;
    if (absent(file)) return { absent: true, objectiveId: null } as const;
    const { task } = loadTask(file, attempt.taskId, "include_deleting");
    const saved = task.attempts.find((item) => item.id === attempt.attemptId);
    if (
      saved &&
      (saved.workspaceId !== attempt.workspaceId ||
        saved.launchGeneration !== attempt.launchGeneration ||
        saved.state !== "terminal" ||
        (interruption
          ? saved.interruption?.phase !== "settled" ||
            saved.interruption.generation !== interruption.generation
          : saved.interruption !== undefined))
    )
      return;
    return { absent: false, objectiveId: task.objectiveId } as const;
  };
  const initial = read();
  if (!initial) return null;
  return {
    name: workOwnerLockName(attempt.taskId, initial.objectiveId),
    current: () => {
      const observed = read();
      return (
        observed?.absent === initial.absent &&
        observed.objectiveId === initial.objectiveId
      );
    },
  };
}

/**
 * 日数だけで記録を削除しない。確定版と元実体を照合し、終了済み記録だけを順に退役する。
 * 試行の技術記録は終了の確定時刻から、完了した修復の退避記録は完了時刻から、同じ保持日数を数える。
 * 保持日数がnullの場合は何も削除せずskippedを返す。
 */
export async function retireCompletedWorkRecords(
  target: RetirementTarget,
  now = Date.now(),
) {
  let retired = 0;
  let unconfirmed = false;
  const unresolvedLocks: LockReference[] = [];
  let sweepLock: Lock | undefined;
  if (target.retentionDays === null)
    return { status: "skipped", retired, unresolvedLocks } as const;
  const retentionMilliseconds = readRetentionMilliseconds(target.retentionDays);
  if (!Number.isSafeInteger(now) || retentionMilliseconds === null)
    return { status: "unconfirmed", retired, unresolvedLocks } as const;
  try {
    if (!target.isCurrent()) throw Error("work_retirement_target_unconfirmed");
    const root = executionStorageRoot(target.directory);
    const records = path.join(root, "recovery");
    const lockDirectory = path.join(root, "lock");
    if (absent(records))
      return { status: "completed", retired, unresolvedLocks } as const;
    const area = observePreparedWorkStore(target.directory, [records]);
    const current = () =>
      target.isCurrent() &&
      area.binding === target.binding &&
      area.check() &&
      area.directIsCurrent() &&
      (sweepLock?.assertLive() ?? true);
    if (!current()) throw Error("work_retirement_target_unconfirmed");
    for (const name of await fs.promises.readdir(records)) {
      const operationId = completionFile.exec(name)?.[1];
      if (!operationId) continue;
      // 広い保存領域でも他の要求を待たせ続けない。記録ごとのロックを取る前に制御を返す。
      await waitForWorkTimer("next_turn");
      if (unresolvedLocks.length > 0) break;
      if (!current()) {
        unconfirmed = true;
        break;
      }
      const completion = path.join(records, name);
      const locks: Lock[] = [];
      let removedRecords: (() => boolean) | undefined;
      const live = () => current() && locks.every((lock) => lock.assertLive());
      const acquire = (scope: string) => {
        if (!live()) return false;
        const result = acquireWorkLock(
          { binding: area.binding, lockDirectory },
          scope,
        );
        if (result.status === "acquired") {
          locks.push(result.lock);
          return true;
        }
        if (!isWorkLockContention(result)) {
          unconfirmed = true;
          if (result.reference) unresolvedLocks.push(result.reference);
        }
        return false;
      };
      try {
        const proof = readExpiredCompletion(
          completion,
          target.binding,
          now,
          retentionMilliseconds,
        );
        if (!proof) continue;
        if (!sweepLock) {
          // 空や保持期限内だけの見回りは読取りで終え、他の操作にはロックを作らない。
          if (!current()) {
            unconfirmed = true;
            break;
          }
          const sweep = acquireWorkLock(
            { binding: area.binding, lockDirectory },
            scopeName("technical-retention", "repository"),
          );
          if (sweep.status !== "acquired") {
            if (!isWorkLockContention(sweep)) {
              unconfirmed = true;
              if (sweep.reference) unresolvedLocks.push(sweep.reference);
            }
            break;
          }
          sweepLock = sweep.lock;
        }
        const { attempt, docker } = proof;
        const owner = observeRetirementOwner(root, attempt, proof.interruption);
        const homes = Array.from(
          new Set(
            docker?.records.map(
              (record) => record.stableLogicalHomeBindingHash,
            ),
          ),
        ).sort();
        if (
          !owner ||
          !acquire(scopeName("dispatch", attempt.workspaceId)) ||
          !acquire(owner.name) ||
          !homes.every((home) => acquire(scopeName("docker-home", home))) ||
          !acquire(scopeName("host-record", operationId))
        )
          continue;
        const unchanged = () => live() && proof.unchanged() && owner.current();
        const authority = {
          repositoryRoot: target.directory,
          repositoryBinding: target.binding,
          revalidate: unchanged,
        };
        if (
          !unchanged() ||
          observeAttemptWriteRecovery(authority, attempt.taskId, [
            { id: attempt.attemptId, workspaceId: attempt.workspaceId },
          ]) !== "none"
        )
          continue;
        if (retireTechnicalRecords(records, operationId, proof, authority))
          removedRecords = proof.unchanged;
      } catch {
        unconfirmed = true;
      } finally {
        for (const lock of locks.reverse()) {
          const result = finishWorkLock(lock);
          if (result.status !== "released") {
            unconfirmed = true;
            unresolvedLocks.push(result.reference);
          }
        }
      }
      if (removedRecords && unresolvedLocks.length === 0) {
        if (!current() || !removedRecords())
          throw Error("work_retirement_completion_unconfirmed");
        fs.unlinkSync(completion);
        if (!current() || !absent(completion))
          throw Error("work_retirement_completion_unconfirmed");
        retired++;
      }
    }
    // 修復の退避記録は試行と結び付かない。受付と同じロックで別に整理する。
    if (!unconfirmed && unresolvedLocks.length === 0) {
      const archives = retireExpiredDockerRepairArchives({
        records,
        lockDirectory,
        binding: area.binding,
        now,
        retentionMilliseconds,
        current,
      });
      retired += archives.retired;
      unresolvedLocks.push(...archives.unresolvedLocks);
      if (archives.status !== "completed") unconfirmed = true;
    }
  } catch {
    unconfirmed = true;
  } finally {
    if (sweepLock) {
      const finished = finishWorkLock(sweepLock);
      if (finished.status !== "released") {
        unconfirmed = true;
        unresolvedLocks.push(finished.reference);
      }
    }
  }
  return {
    status: unconfirmed ? "unconfirmed" : "completed",
    retired,
    unresolvedLocks,
  } as const;
}

function retireTechnicalRecords(
  records: string,
  operationId: string,
  proof: NonNullable<ReturnType<typeof readExpiredCompletion>>,
  authority: Parameters<typeof observeAttemptWriteRecovery>[0],
) {
  const { attempt, docker } = proof;
  const { repositoryRoot, repositoryBinding, revalidate } = authority;
  const hostId = `host-operation.${operationId}`;
  const expectedHostFile = path.join(
    records,
    hostRecordName(attempt.taskId, operationId),
  );
  const foundHost = findHostRecordFile(records, hostId);
  if (foundHost && foundHost !== expectedHostFile) return false;
  const hostFile = expectedHostFile;
  const expected =
    docker?.records.map((entry, stageIndex) => ({
      ...entry,
      stageIndex: docker.scope === "stage" ? BigInt(stageIndex) : null,
      file: path.join(records, entry.fileName),
    })) ?? [];
  const noDocker = () =>
    expected.every(
      ({ file, operationNonce }) =>
        !findDockerRecordFile(records, operationNonce) &&
        absent(file) &&
        absent(`${file}.pending`),
    );
  if (!revalidate() || !operationTemporaryAbsent(repositoryRoot, operationId))
    return false;
  if (docker) {
    const admission = readDockerRestartAdmission(records, repositoryBinding);
    if (
      admission.status !== "open" &&
      expected.some((entry) => entry.token === admission.recoveryId)
    )
      return false;
  }
  const host = loadHostRecord(hostFile, repositoryBinding, hostId);
  if (!host)
    return (
      noDocker() &&
      matchesWorkDockerIntents(
        repositoryRoot,
        operationId,
        repositoryBinding,
        undefined,
      ) &&
      revalidate()
    );
  if (
    !host.attempt ||
    !sameWorkLaunch(host.attempt, attempt) ||
    host.record.phase !== "terminal" ||
    host.record.cleanup !== "confirmed" ||
    host.version.payloadSha256 !== proof.hostPayloadSha256 ||
    proof.completed < Date.parse(host.record.createdAt)
  )
    return false;
  const identity = workFileIdentity(hostFile);
  const hostCurrent = () =>
    revalidate() &&
    absent(`${hostFile}.pending`) &&
    operationTemporaryAbsent(repositoryRoot, operationId) &&
    sameWorkFile(hostFile, identity, host.bytes);
  // 同じ保存先の途中版は、内容の所属が違っても確定不在の根拠にしない。
  if (
    expected.some(({ file, operationNonce }) => {
      const found = findDockerRecordFile(records, operationNonce);
      return (
        (found !== undefined && found !== file) || !absent(`${file}.pending`)
      );
    })
  )
    return false;
  const remaining = expected.filter(({ file }) => !absent(file));
  if (
    !matchesWorkDockerIntents(
      repositoryRoot,
      operationId,
      repositoryBinding,
      new Map(remaining.map((entry) => [entry.token, entry.payloadSha256])),
    )
  )
    return false;
  const remove = [];
  for (const entry of remaining) {
    const dockerIdentity = workFileIdentity(entry.file);
    const terminal = readWorkDockerTerminal(
      {
        purpose: "recovery",
        root: { directory: repositoryRoot },
        revalidate: hostCurrent,
      },
      entry.token,
      docker?.scope === "interruption"
        ? "retirement_after_interruption"
        : "settlement",
    );
    if (
      terminal.status !== "confirmed" ||
      (docker?.scope !== "interruption" &&
        (terminal.scope !== docker?.scope ||
          terminal.stageIndex !== entry.stageIndex)) ||
      terminal.operationId !== operationId ||
      !sameWorkLaunch(terminal.attempt, attempt) ||
      terminal.host.payloadSha256 !== proof.hostPayloadSha256 ||
      terminal.docker.home !== entry.stableLogicalHomeBindingHash ||
      terminal.docker.payloadSha256 !== entry.payloadSha256
    )
      return false;
    const current = () =>
      hostCurrent() &&
      absent(`${entry.file}.pending`) &&
      workFileIdentity(entry.file) === dockerIdentity &&
      terminal.checkTerminal() &&
      workFileIdentity(entry.file) === dockerIdentity;
    if (!current()) return false;
    remove.push({ file: entry.file, current });
  }
  // 後段も含む元の一覧を確認するまで、一件も削除しない。
  for (const entry of remove) {
    if (!entry.current()) throw Error("work_technical_retirement_unconfirmed");
    fs.unlinkSync(entry.file);
    if (!absent(entry.file) || !absent(`${entry.file}.pending`))
      throw Error("work_technical_retirement_unconfirmed");
  }
  if (!noDocker() || !hostCurrent()) {
    if (remove.length) throw Error("work_technical_retirement_unconfirmed");
    return false;
  }
  fs.unlinkSync(hostFile);
  if (
    !absent(hostFile) ||
    !absent(`${hostFile}.pending`) ||
    !noDocker() ||
    !revalidate()
  )
    throw Error("work_technical_retirement_unconfirmed");
  return true;
}
