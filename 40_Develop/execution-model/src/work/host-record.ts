/**
 * Host技術記録を、作業や履歴から独立した固定Pathで読む・確定する。
 * @responsibility 既存のHost遷移、操作単位の改訂、現在認可と元回復参照を維持する。
 * @trace ARCH-000008
 * @boundary 分割保存候補のみ。Host資源の作成・処置・回復権限を発行しない。
 */
import fs from "node:fs";
import path from "node:path";
import type { LockReference } from "@qual-lab/crdd-lock";
import { validHostOperationTransition } from "../attempt/transition.ts";
import type { HostOperationRecord } from "../attempt/types.ts";
import { decodeHostOperation } from "../attempt/validation.ts";
import { isResourceId } from "../identity/validation.ts";
import type { RecordVersion } from "../record/types.ts";
import { encodeStateValue, snapshotStateRecord } from "../record/values.ts";
import {
  executionStorageRoot,
  observeHostRecordingRepository,
  observeWorkRecoveryRepository,
} from "../storage/lock.ts";
import {
  absent,
  encodeRecord,
  readSettledWorkRecord,
  readWorkRecord,
  readWorkRecordWithIdentity,
  recordVersion,
  sameWorkFile,
  trackWorkPublication,
  type WorkPublication,
} from "./codec.ts";
import { sameWorkLaunch, type WorkLaunchIdentity } from "./identity.ts";
import {
  acquireWorkLock,
  finishWorkLock,
  isWorkLockContention,
  scopeName,
} from "./lock.ts";
import { createWorkEvidence, createWorkReservation } from "./seal.ts";
import {
  isWorkspaceId,
  loadTask,
  observeWorkRecoveryDispatch,
  observeWorkStorageArea,
  observeWorkTechnicalRecoveryLayout,
  retainWorkRecoveryReadLocks,
  usableRecordId,
} from "./storage.ts";

const workHostAttemptFields = new Set([
  "taskId",
  "attemptId",
  "workspaceId",
  "launchGeneration",
]);
export function readWorkLaunchIdentity(
  input: unknown,
): WorkLaunchIdentity | null {
  const value = snapshotStateRecord(input, workHostAttemptFields);
  return value &&
    usableRecordId(value.taskId) &&
    isResourceId(value.attemptId) &&
    isWorkspaceId(value.workspaceId) &&
    isResourceId(value.launchGeneration)
    ? ({
        taskId: value.taskId,
        attemptId: value.attemptId,
        workspaceId: value.workspaceId,
        launchGeneration: value.launchGeneration,
      } as const)
    : null;
}

const settledWorkHosts =
  createWorkEvidence<
    Readonly<{
      binding: string;
      attempt: WorkLaunchIdentity;
      operationId: string;
    }>
  >();
const reservedWorkHosts =
  createWorkReservation<
    Readonly<{
      binding: string;
      operationId: string;
      attempt: WorkLaunchIdentity;
    }>
  >();

/** 引渡しが固定した一件だけを、Host開始Writerへ渡す。 */
export function reserveWorkHostStart(
  binding: string,
  operationId: string,
  attempt: WorkLaunchIdentity,
) {
  return reservedWorkHosts.reserve({
    binding,
    operationId,
    attempt: { ...attempt },
  });
}

/** 元の引渡しと、保存・短期ロック解放が確定したHost終端だけを照合する。 */
export function resolveWorkHostCleanup(
  saved: object,
  binding: string,
  attempt: WorkLaunchIdentity,
) {
  return (
    settledWorkHosts.reveal(saved, (proof) =>
      proof.binding === binding && sameWorkLaunch(proof.attempt, attempt)
        ? proof.operationId
        : null,
    ) ?? null
  );
}

type HostRecordView = Readonly<{
  record: HostOperationRecord;
  version: RecordVersion;
  attempt?: WorkLaunchIdentity;
  checkReadVersion?: () => boolean;
}>;
type HostRecordResult =
  | Readonly<{ status: "observed" | "saved" } & HostRecordView>
  | Readonly<{ status: "missing" }>
  | Readonly<{ status: "terminal_pending" }>
  | Readonly<{
      status: "blocked";
      reason:
        | "invalid_input"
        | "not_authorized"
        | "storage_unavailable"
        | "lock_contended"
        | "already_exists"
        | "revision_conflict"
        | "invalid_transition";
    }>
  | Readonly<{
      status: "unconfirmed";
      reason:
        | "publication_unconfirmed"
        | "lock_unconfirmed"
        | "authorization_changed";
      recoveryId?: string;
      lockReference?: LockReference;
    }>;

type UnconfirmedHostRecord = Extract<
  HostRecordResult,
  { status: "unconfirmed" }
>;
type HostRecordPublication = Readonly<{
  binding: string;
  operationId: string;
  recoveryId: string;
  publication: WorkPublication;
  lockReference?: LockReference;
}>;
const hostPublicationEvidence = createWorkEvidence<HostRecordPublication>();

function preserveHostUncertainty(
  reason: UnconfirmedHostRecord["reason"],
  evidence: HostRecordPublication,
): UnconfirmedHostRecord {
  const result = Object.freeze({
    status: "unconfirmed",
    reason,
    ...(reason !== "authorization_changed" && {
      recoveryId: evidence.recoveryId,
      ...(evidence.lockReference && { lockReference: evidence.lockReference }),
    }),
  } as const);
  hostPublicationEvidence.seal(result, Object.freeze(evidence));
  return result;
}

/** 現在認可された回復側は、元結果に結び付いた出版段階と参照だけを読む。 @trace ARCH-000008 */
export function observeWorkHostRecordUncertainty(
  access: unknown,
  result: object,
) {
  return (
    hostPublicationEvidence.reveal(result, (evidence) => {
      const repository = observeHostRecordingRepository(access, {
        operationId: evidence.operationId,
      });
      return repository?.repositoryBinding === evidence.binding &&
        repository.revalidate()
        ? evidence
        : null;
    }) ?? null
  );
}

/** 同じHost記録の確定版を読む。元版に結び付いた再照合では短期排他を取り直さない。 @trace ARCH-000008 */
export function loadHostRecord(
  file: string,
  binding: string,
  recoveryId: string,
) {
  const saved = readSettledWorkRecord(file);
  if (saved.status === "unconfirmed") throw new Error("host_record_pending");
  if (saved.status === "missing") return null;
  return decodeStoredHostRecord(saved, binding, recoveryId);
}

/** 正規の確定本文から変更されない所属だけを読む。途中更新の結果は公開しない。 */
export function readWorkHostRecordOwner(
  file: string,
  binding: string,
  recoveryId: string,
) {
  return decodeStoredHostRecord(readWorkRecord(file), binding, recoveryId)
    .attempt;
}

/** 同じ起動のHostが対象の確定版一件だけかを確かめる。 @trace ARCH-000008 */
export function hasOnlyWorkHostForLaunch(
  directory: string,
  binding: string,
  operationId: string,
  launch: WorkLaunchIdentity,
) {
  let found = false;
  for (const name of fs.readdirSync(directory)) {
    if (!name.toLowerCase().startsWith("host-operation.")) continue;
    const match =
      /^(host-operation\.(OP-[0-9]{6,39}))\.json(\.pending)?$/u.exec(name);
    if (!match?.[1] || !match[2]) return false;
    const attempt = readWorkHostRecordOwner(
      path.join(directory, name),
      binding,
      match[1],
    );
    if (!attempt || !sameWorkLaunch(attempt, launch)) continue;
    if (match[3] || match[2] !== operationId || found) return false;
    found = true;
  }
  return found;
}

function decodeStoredHostRecord(
  { bytes, value }: Readonly<{ bytes: Buffer; value: unknown }>,
  binding: string,
  recoveryId: string,
) {
  const body =
    snapshotStateRecord(
      value,
      new Set(["binding", "revision", "record", "attempt", "reviewFirstRound"]),
    ) ??
    snapshotStateRecord(
      value,
      new Set(["binding", "revision", "record", "attempt"]),
    ) ??
    snapshotStateRecord(value, new Set(["binding", "revision", "record"]));
  if (
    !body ||
    body.binding !== binding ||
    typeof body.revision !== "number" ||
    !Number.isSafeInteger(body.revision) ||
    body.revision < 1
  )
    throw new Error("host_record_unconfirmed");
  const record = decodeHostOperation(body.record);
  const hasAttempt = "attempt" in body;
  const attempt = hasAttempt ? readWorkLaunchIdentity(body.attempt) : null;
  const reviewFirstRound = body.reviewFirstRound;
  if (
    record?.recoveryId !== recoveryId ||
    (hasAttempt && (!attempt || record.purpose !== "task")) ||
    (Object.hasOwn(body, "reviewFirstRound") &&
      (!attempt ||
        typeof reviewFirstRound !== "number" ||
        !Number.isSafeInteger(reviewFirstRound) ||
        reviewFirstRound < 1))
  )
    throw new Error("host_record_unconfirmed");
  return {
    bytes,
    record,
    version: recordVersion(body.revision, bytes),
    ...(attempt && { attempt }),
    ...(typeof reviewFirstRound === "number" && { reviewFirstRound }),
  };
}

function hostRecordValue(
  binding: string,
  revision: number,
  record: HostOperationRecord,
  attempt: WorkLaunchIdentity | undefined,
  reviewFirstRound: number | undefined,
) {
  return {
    binding,
    revision,
    record,
    ...(attempt && { attempt }),
    ...(reviewFirstRound !== undefined && { reviewFirstRound }),
  };
}

/** 通常保存と同じ遷移の末尾だけを照合する。旧版や未知の途中版を復元しない。 */
export function readHostTerminalPublication(
  file: string,
  binding: string,
  recoveryId: string,
) {
  const before = readWorkRecordWithIdentity(file);
  const current = decodeStoredHostRecord(before, binding, recoveryId);
  const { record, attempt, reviewFirstRound } = current;
  if (
    !attempt ||
    record.purpose !== "task" ||
    record.phase === "terminal" ||
    record.cleanup !== "pending" ||
    record.resources !== null
  )
    throw Error("host_terminal_publication_unconfirmed");
  const revision = current.version.revision + 1;
  const terminal = {
    ...record,
    phase: "terminal",
    cleanup: "confirmed",
  } as const;
  if (
    !Number.isSafeInteger(revision) ||
    !validHostOperationTransition(record, terminal)
  )
    throw Error("host_terminal_publication_unconfirmed");
  const next = hostRecordValue(
    binding,
    revision,
    terminal,
    attempt,
    reviewFirstRound,
  );
  const pendingFile = `${file}.pending`;
  const pending = readWorkRecordWithIdentity(pendingFile);
  if (!pending.bytes.equals(encodeRecord(next)))
    throw Error("host_terminal_publication_unconfirmed");
  return {
    before,
    pending,
    next,
    attempt,
    terminal,
    revision,
    current,
    terminalVersion: recordVersion(revision, pending.bytes),
    // 確定処置の前後を同じ候補で照合する。Windowsではrenameが時刻を変え得る。
    checkCurrent: () =>
      absent(pendingFile)
        ? readWorkRecord(file).bytes.equals(pending.bytes) &&
          absent(pendingFile)
        : sameWorkFile(file, before.identity, before.bytes) &&
          sameWorkFile(pendingFile, pending.identity, pending.bytes),
  };
}

function accessHostRecord(
  access: unknown,
  recoveryId: string,
  change?: Readonly<{
    next: HostOperationRecord;
    expected: RecordVersion | null;
    attempt?: WorkLaunchIdentity;
    reservedBinding?: string;
  }>,
  recoveryReader?: NonNullable<
    ReturnType<typeof observeWorkRecoveryRepository>
  >,
  observation?: Readonly<{
    captureReadVersion?: boolean;
    terminal?: "observe" | (() => boolean);
  }>,
): HostRecordResult {
  const operationId =
    typeof recoveryId === "string"
      ? /^host-operation\.(OP-[0-9]{6,39})$/u.exec(recoveryId)?.[1]
      : undefined;
  if (!operationId) return { status: "blocked", reason: "invalid_input" };
  const repository =
    change || !recoveryReader
      ? observeHostRecordingRepository(access, { operationId })
      : recoveryReader;
  if (
    !repository ||
    (change?.reservedBinding !== undefined &&
      change.reservedBinding !== repository.repositoryBinding)
  )
    return { status: "blocked", reason: "not_authorized" };
  const candidate = executionStorageRoot(repository.repositoryRoot);
  const recovery = path.join(candidate, "recovery");
  const directory = path.join(candidate, "lock");
  const name = scopeName("host-record", operationId);
  const file = path.join(recovery, `${recoveryId}.json`);
  let area: ReturnType<typeof observeWorkStorageArea>;
  try {
    area = observeWorkStorageArea(repository.repositoryRoot, [
      candidate,
      recovery,
      directory,
    ]);
  } catch {
    return { status: "blocked", reason: "storage_unavailable" };
  }
  if (area.binding !== repository.repositoryBinding || !repository.revalidate())
    return { status: "blocked", reason: "not_authorized" };
  const acquired = acquireWorkLock(
    { lockDirectory: directory, binding: area.binding },
    name,
  );
  if (acquired.status !== "acquired") {
    const contended = isWorkLockContention(acquired);
    const current = repository.revalidate();
    if (contended)
      return {
        status: "blocked",
        reason: current ? "lock_contended" : "not_authorized",
      };
    return preserveHostUncertainty(
      current ? "lock_unconfirmed" : "authorization_changed",
      {
        binding: area.binding,
        operationId,
        recoveryId,
        publication: "not_issued",
        ...(acquired.reference && { lockReference: acquired.reference }),
      },
    );
  }
  const { lock } = acquired;
  const check = () =>
    repository.revalidate() && area.check() && lock.assertLive();
  const publication = trackWorkPublication();
  const resuming = typeof observation?.terminal === "function";
  let released = false;
  let result: HostRecordResult;
  try {
    if (!check()) throw new Error("host_record_unconfirmed");
    const terminal = observation?.terminal;
    if (terminal && !absent(`${file}.pending`)) {
      const candidate = readHostTerminalPublication(
        file,
        area.binding,
        recoveryId,
      );
      if (terminal === "observe") result = { status: "terminal_pending" };
      else {
        const bytes = publication.finish(
          file,
          candidate.before.bytes,
          candidate.next,
          () => check() && terminal() === true,
          {
            before: candidate.before.identity,
            pending: candidate.pending.identity,
          },
        );
        result = {
          status: "saved",
          record: candidate.terminal,
          version: recordVersion(candidate.revision, bytes),
          attempt: candidate.attempt,
        };
      }
    } else {
      const current = loadHostRecord(file, area.binding, recoveryId);
      const launch = change?.attempt
        ? readOriginalWorkLaunch(repository.repositoryRoot, change.attempt)
        : undefined;
      if (!change)
        result = current
          ? {
              status: "observed",
              record: current.record,
              version: current.version,
              ...(current.attempt && { attempt: current.attempt }),
              ...(observation?.captureReadVersion &&
                current.attempt && {
                  checkReadVersion: () =>
                    area.check() &&
                    loadHostRecord(
                      file,
                      area.binding,
                      recoveryId,
                    )?.bytes.equals(current.bytes) === true &&
                    area.check(),
                }),
            }
          : { status: "missing" };
      else if (change.expected === null && current)
        result = { status: "blocked", reason: "already_exists" };
      else if (
        change.expected !== null &&
        (!current ||
          current.version.revision !== change.expected.revision ||
          current.version.payloadSha256 !== change.expected.payloadSha256)
      )
        result = { status: "blocked", reason: "revision_conflict" };
      else if (change.attempt && !launch)
        result = { status: "blocked", reason: "invalid_transition" };
      else if (
        !validHostOperationTransition(current?.record ?? null, change.next)
      )
        result = { status: "blocked", reason: "invalid_transition" };
      else if (
        current &&
        encodeStateValue(current.record) === encodeStateValue(change.next)
      )
        result = {
          status: "saved",
          record: current.record,
          version: current.version,
          ...(current.attempt && { attempt: current.attempt }),
        };
      else {
        const revision = (current?.version.revision ?? 0) + 1;
        if (!Number.isSafeInteger(revision) || !check())
          throw new Error("host_record_unconfirmed");
        const attempt = current?.attempt ?? change.attempt;
        const committed = publication.write(
          file,
          current?.bytes ?? null,
          hostRecordValue(
            area.binding,
            revision,
            change.next,
            attempt,
            current?.reviewFirstRound ?? launch?.reviewFirstRound,
          ),
          check,
        );
        result = {
          status: "saved",
          record: change.next,
          version: recordVersion(revision, committed),
          ...(attempt && { attempt }),
        };
      }
    }
    if (!check()) throw new Error("host_record_unconfirmed");
  } catch {
    result = { status: "blocked", reason: "storage_unavailable" };
  } finally {
    released = finishWorkLock(lock).status === "released";
  }
  let publicationCurrent = true;
  if (resuming && publication.state !== "not_issued") {
    try {
      publicationCurrent = area.check();
    } catch {
      publicationCurrent = false;
    }
  }
  const current = repository.revalidate();
  if (!current && publication.state === "not_issued" && released)
    return { status: "blocked", reason: "not_authorized" };
  if (
    !current ||
    !released ||
    (publication.state !== "not_issued" &&
      (result.status !== "saved" || !publicationCurrent))
  )
    return preserveHostUncertainty(
      !current
        ? "authorization_changed"
        : !released
          ? "lock_unconfirmed"
          : "publication_unconfirmed",
      {
        binding: area.binding,
        operationId,
        recoveryId,
        publication: publication.state,
        ...(!released && { lockReference: lock.reference }),
      },
    );
  if (!change && !resuming) {
    try {
      if (!area.check() || !repository.revalidate())
        return { status: "blocked", reason: "storage_unavailable" };
    } catch {
      return { status: "blocked", reason: "storage_unavailable" };
    }
  }
  if (
    resuming &&
    result.status === "saved" &&
    publication.state === "confirmed"
  )
    hostPublicationEvidence.seal(
      result,
      Object.freeze({
        binding: area.binding,
        operationId,
        recoveryId,
        publication: publication.state,
      }),
    );
  if (
    result.status === "saved" &&
    result.attempt &&
    result.record.phase === "terminal" &&
    result.record.cleanup === "confirmed"
  ) {
    settledWorkHosts.seal(result, {
      binding: area.binding,
      attempt: { ...result.attempt },
      operationId: result.record.operationId,
    });
  }
  return result;
}

function readOriginalWorkLaunch(root: string, owner: WorkLaunchIdentity) {
  const file = path.join(
    executionStorageRoot(root),
    "works",
    "tasks",
    `${owner.taskId}.json`,
  );
  if (!absent(`${file}.pending`)) return null;
  const { task } = loadTask(file, owner.taskId);
  if (!absent(`${file}.pending`)) return null;
  const attempt = task.attempts.find(
    (attempt) =>
      attempt.id === owner.attemptId &&
      attempt.workspaceId === owner.workspaceId &&
      attempt.state === "dispatching" &&
      attempt.launchGeneration === owner.launchGeneration,
  );
  return (
    attempt && {
      reviewFirstRound: attempt.reviewResume
        ? attempt.reviewResume.wait.review.roundCount + 1
        : undefined,
    }
  );
}

/** 通常読取りだけを行う。途中記録や保存不明を不存在とみなさない。 @trace ARCH-000008 */
export function observeWorkHostRecord(access: unknown, recoveryId: string) {
  return accessHostRecord(access, recoveryId);
}

/** 明示回復が確認した物理回収を根拠に、同じ途中版だけを置換する。 @trace ARCH-000008 */
export function resumeWorkHostTerminalRecord(
  access: unknown,
  recoveryId: string,
  confirmClosure: () => boolean,
) {
  return accessHostRecord(access, recoveryId, undefined, undefined, {
    terminal: confirmClosure,
  });
}

/** Work保存が選ばれた領域のHost記録だけを回復用途で読む。 @trace ARCH-000008 */
export function readWorkHostRecovery(
  access: unknown,
  recoveryId: string,
  includeDispatch = false,
  allowTerminalResume = false,
) {
  const unknown = { status: "unconfirmed", lockReleased: false } as const;
  const authority = observeWorkRecoveryRepository(access);
  if (!authority) return unknown;
  try {
    const layout = observeWorkTechnicalRecoveryLayout(authority);
    if (layout === "uninitialized")
      return { status: "not_work_storage" } as const;
    if (layout !== "work") return unknown;
    const observed = accessHostRecord(null, recoveryId, undefined, authority, {
      captureReadVersion: includeDispatch,
      ...(allowTerminalResume && { terminal: "observe" }),
    });
    if (observed.status === "unconfirmed") {
      const lockReference = hostPublicationEvidence.reveal(
        observed,
        (evidence) => evidence.lockReference,
      );
      if (lockReference)
        return retainWorkRecoveryReadLocks(
          unknown,
          authority.repositoryBinding,
          recoveryId,
          [lockReference],
        );
    }
    if (!authority.revalidate()) return unknown;
    if (observed.status === "terminal_pending")
      return { status: "terminal_pending" } as const;
    if (observed.status === "observed") {
      const dispatch =
        observed.attempt && observed.checkReadVersion
          ? observeWorkRecoveryDispatch(
              authority,
              observed.attempt,
              observed.checkReadVersion,
            )
          : undefined;
      if (dispatch && !authority.revalidate()) return unknown;
      return {
        status: "recorded",
        record: observed.record,
        ...(observed.attempt && { attempt: observed.attempt }),
        ...(dispatch && { dispatch }),
      } as const;
    }
    if (observed.status === "missing") return { status: "missing" } as const;
    return {
      status: "unconfirmed",
      lockReleased:
        observed.status !== "unconfirmed" ||
        observed.reason === "publication_unconfirmed",
    } as const;
  } catch {
    return unknown;
  }
}

/** 初回は真正不存在、更新は同じ保存版を要求する。 @trace ARCH-000008 */
export function saveWorkHostRecord(
  access: unknown,
  input: unknown,
  expected: RecordVersion | null,
  reservation?: object,
): HostRecordResult {
  const next = decodeHostOperation(input);
  if (!next) return { status: "blocked", reason: "invalid_input" };
  const reserved =
    reservation &&
    reservedWorkHosts.take(
      reservation,
      (value) =>
        expected === null &&
        next.purpose === "task" &&
        value.operationId === next.operationId,
    );
  if (reservation !== undefined && !reserved)
    return { status: "blocked", reason: "invalid_input" };
  return accessHostRecord(access, next.recoveryId, {
    next,
    expected,
    ...(reserved && {
      attempt: reserved.attempt,
      reservedBinding: reserved.binding,
    }),
  });
}
