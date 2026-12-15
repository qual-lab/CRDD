/**
 * Host技術記録を、作業や履歴から独立した固定Pathで読む・確定する。
 * @responsibility 既存のHost遷移、操作単位の改訂、現在認可と元回復参照を維持する。
 * @trace ARCH-000008
 * @boundary 分割保存候補のみ。Host資源の作成・処置・回復権限を発行しない。
 */
import fs from "node:fs";
import path from "node:path";
import type { LockReference } from "@qual-lab/crdd-lock";
import { createWorkReservation } from "../store/capability.ts";
import {
  absent,
  encodeRecord,
  readSettledWorkRecord,
  readWorkRecord,
  readWorkRecordWithIdentity,
  recordVersion,
  sameWorkFile,
  trackWorkPublication,
} from "../store/codec.ts";
import {
  executionStorageRoot,
  workDefinitionLocations,
  isWorkspaceId,
  isWorkUuid,
} from "../store/layout.ts";
import {
  acquireWorkLock,
  finishWorkLock,
  isWorkLockContention,
  observeHostRecordingRepository,
  observeWorkRecoveryRepository,
  scopeName,
} from "../store/lock.ts";
import {
  observeWorkRecoveryDispatch,
  observeWorkStorageArea,
  observeWorkTechnicalRecoveryLayout,
} from "../store/observation.ts";
import {
  type IdentifiedRecoveryRecord,
  type PublicationState,
  type Unconfirmed,
  unconfirmed,
} from "../store/outcome.ts";
import {
  withWorkReadRetention,
  workRecoveryReadUnavailable,
} from "../store/read-retention.ts";
import {
  encodeStateValue,
  isResourceId,
  type RecordVersion,
  snapshotStateRecord,
} from "../store/value.ts";
import { loadTask } from "../task/record.ts";
import {
  sameWorkLaunch,
  type WorkLaunchIdentity,
} from "../workspace/identity.ts";
import {
  findHostRecordFile,
  hostRecordName,
  readHostRecordName,
} from "../store/recovery-record-name.ts";
import { validHostOperationTransition } from "./transition.ts";
import type { HostOperationRecord } from "./types.ts";
import { decodeHostOperation } from "./validation.ts";

/** 確定したHost終端を結ぶ保存先・元の引渡し・操作。認可は表さない。 */
type HostTerminalReceipt = Readonly<{
  binding: string;
  attempt: WorkLaunchIdentity;
  operationId: string;
}>;

const workHostAttemptFields = new Set([
  "taskId",
  "attemptId",
  "workspaceId",
  "launchGeneration",
]);
const reservedWorkHosts =
  createWorkReservation<
    Readonly<{
      binding: string;
      operationId: string;
      attempt: WorkLaunchIdentity;
    }>
  >();

export function readWorkLaunchIdentity(
  input: unknown,
): WorkLaunchIdentity | null {
  const value = snapshotStateRecord(input, workHostAttemptFields);
  return value &&
    isWorkUuid(value.taskId) &&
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

/** 確定したHost終端の元の応答だけに、引渡しとの照合情報を持たせる。 */
class SavedHostTerminal {
  readonly #receipt: HostTerminalReceipt;

  /** 保存とロック解放が確定した呼出し元から、元の照合情報を受け取る。 */
  private constructor(receipt: HostTerminalReceipt) {
    this.#receipt = receipt;
  }

  /** 応答本文や凍結の有無を変えず、照合情報を公開項目に含めない。 */
  static response<R extends object>(view: R, receipt: HostTerminalReceipt): R {
    const result = Object.assign(new SavedHostTerminal(receipt), view);
    Object.setPrototypeOf(result, Object.prototype);
    return Object.isFrozen(view) ? Object.freeze(result) : result;
  }

  /** 元の応答にだけ反応し、他の値はundefined。現在の認可は判定しない。 */
  static read(value: unknown) {
    return value !== null && typeof value === "object" && #receipt in value
      ? value.#receipt
      : undefined;
  }
}
/** 引渡しが固定した一件だけを、Host開始Writerへ渡す。 */
export function reserveWorkHostStart(
  binding: string,
  operationId: string,
  attempt: WorkLaunchIdentity,
) {
  return reservedWorkHosts.issue({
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
  const receipt = SavedHostTerminal.read(saved);
  return receipt &&
    receipt.binding === binding &&
    sameWorkLaunch(receipt.attempt, attempt)
    ? receipt.operationId
    : null;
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
type HostRecordAccessResult =
  | Exclude<HostRecordResult, UnconfirmedHostRecord>
  | Unconfirmed<UnconfirmedHostRecord["reason"], undefined>;

function toPublicHostRecord(result: HostRecordAccessResult): HostRecordResult {
  if (result.status !== "unconfirmed") return result;
  const { recoveryId, locks } = result.retained;
  return Object.freeze({
    status: "unconfirmed",
    reason: result.reason,
    ...(result.reason !== "authorization_changed" && {
      ...(recoveryId && { recoveryId }),
      ...(locks[0] && { lockReference: locks[0] }),
    }),
  });
}

function unconfirmedHostRecord(
  reason: UnconfirmedHostRecord["reason"],
  publication: PublicationState,
  lock: LockReference | undefined,
  record: IdentifiedRecoveryRecord | undefined,
) {
  return unconfirmed(
    reason,
    { publication, locks: lock ? [lock] : [] },
    undefined,
    record,
  );
}

type HostPublicationCandidate = Readonly<{
  before: Buffer | null;
  next: Buffer;
}>;

function verifyHostFileOwner(
  file: string,
  stored: ReturnType<typeof decodeStoredHostRecord>,
) {
  const name = readHostRecordName(path.basename(file));
  if (
    name.recoveryId !== stored.record.recoveryId ||
    name.taskId !== (stored.attempt?.taskId ?? null)
  )
    throw Error("host_record_name_mismatch");
  return stored;
}

/** 元操作の正規確定版か、この処置と元版の両方に結び付く途中版だけを返す。 */
function identifyHostRecoveryRecord(
  file: string,
  binding: string,
  id: string,
  current: () => boolean,
  expected: RecordVersion | null | undefined,
  candidate?: HostPublicationCandidate,
): IdentifiedRecoveryRecord | undefined {
  try {
    if ((!candidate && expected === null) || !current()) return;
    const pending = `${file}.pending`;
    if (absent(pending)) {
      const saved = readWorkRecordWithIdentity(file);
      if (
        candidate &&
        !saved.bytes.equals(candidate.next) &&
        candidate.before?.equals(saved.bytes) !== true
      )
        return;
      const { version } = verifyHostFileOwner(
        file,
        decodeStoredHostRecord(saved, binding, id),
      );
      if (
        !candidate &&
        expected &&
        (version.revision !== expected.revision ||
          version.payloadSha256 !== expected.payloadSha256)
      )
        return;
      if (
        sameWorkFile(file, saved.identity, saved.bytes) &&
        absent(pending) &&
        current()
      )
        return { id, status: "confirmed" };
      return;
    }
    if (!candidate) return;
    const staged = readWorkRecordWithIdentity(pending);
    if (!staged.bytes.equals(candidate.next)) return;
    verifyHostFileOwner(pending, decodeStoredHostRecord(staged, binding, id));
    const before = candidate.before;
    const final = before && readWorkRecordWithIdentity(file);
    const baseIsCurrent = () =>
      final
        ? before?.equals(final.bytes) === true &&
          sameWorkFile(file, final.identity, final.bytes)
        : absent(file);
    if (
      baseIsCurrent() &&
      sameWorkFile(pending, staged.identity, staged.bytes) &&
      baseIsCurrent() &&
      current()
    )
      return { id, status: "identified_pending" };
  } catch {
    // 観測不能でも元の排他・記録には触れない。
  }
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
  return verifyHostFileOwner(
    file,
    decodeStoredHostRecord(saved, binding, recoveryId),
  );
}

/** 正規の確定本文から変更されない所属だけを読む。途中更新の結果は公開しない。 */
export function readWorkHostRecordOwner(
  file: string,
  binding: string,
  recoveryId: string,
) {
  return verifyHostFileOwner(
    file,
    decodeStoredHostRecord(readWorkRecord(file), binding, recoveryId),
  ).attempt;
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
    const candidate = readHostRecordName(name);
    if (candidate.taskId !== launch.taskId) continue;
    const attempt = readWorkHostRecordOwner(
      path.join(directory, name),
      binding,
      candidate.recoveryId,
    );
    if (!attempt || !sameWorkLaunch(attempt, launch)) continue;
    if (candidate.pending || candidate.operationId !== operationId || found)
      return false;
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
  const current = verifyHostFileOwner(
    file,
    decodeStoredHostRecord(before, binding, recoveryId),
  );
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
): HostRecordAccessResult {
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
  let file: string;
  let area: ReturnType<typeof observeWorkStorageArea>;
  try {
    area = observeWorkStorageArea(repository.repositoryRoot, [
      candidate,
      recovery,
      directory,
    ]);
    const existing = findHostRecordFile(recovery, recoveryId);
    file =
      existing ??
      path.join(recovery, hostRecordName(change?.attempt?.taskId, operationId));
    if (
      change?.expected === null &&
      existing &&
      path.basename(existing) !==
        hostRecordName(change.attempt?.taskId, operationId)
    )
      return { status: "blocked", reason: "already_exists" };
  } catch {
    return { status: "blocked", reason: "storage_unavailable" };
  }
  if (area.binding !== repository.repositoryBinding || !repository.revalidate())
    return { status: "blocked", reason: "not_authorized" };
  const preserve = (
    reason: UnconfirmedHostRecord["reason"],
    publication: PublicationState,
    lock: LockReference | undefined,
    candidate?: HostPublicationCandidate,
  ) => {
    const record =
      reason === "authorization_changed"
        ? undefined
        : identifyHostRecoveryRecord(
            file,
            area.binding,
            recoveryId,
            () => repository.revalidate() && area.check(),
            change?.expected,
            candidate,
          );
    return unconfirmedHostRecord(
      reason !== "authorization_changed" && repository.revalidate()
        ? reason
        : "authorization_changed",
      publication,
      lock,
      record,
    );
  };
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
    return preserve(
      current ? "lock_unconfirmed" : "authorization_changed",
      "not_issued",
      acquired.reference ?? undefined,
    );
  }
  const { lock } = acquired;
  const check = () =>
    repository.revalidate() &&
    area.check() &&
    lock.assertLive() &&
    (findHostRecordFile(recovery, recoveryId) ?? file) === file;
  const publication = trackWorkPublication();
  let publicationCandidate: HostPublicationCandidate | undefined;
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
        publicationCandidate = {
          before: candidate.before.bytes,
          next: candidate.pending.bytes,
        };
        const bytes = publication.finish(
          file,
          candidate.before.bytes,
          candidate.next,
          () => check() && terminal() === true,
          {
            observed: {
              before: candidate.before.identity,
              pending: candidate.pending.identity,
            },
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
          (next) => {
            publicationCandidate = { before: current?.bytes ?? null, next };
          },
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
    return preserve(
      !current
        ? "authorization_changed"
        : !released
          ? "lock_unconfirmed"
          : "publication_unconfirmed",
      publication.state,
      released ? undefined : lock.reference,
      publicationCandidate,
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
    result.status === "saved" &&
    result.attempt &&
    result.record.phase === "terminal" &&
    result.record.cleanup === "confirmed"
  ) {
    return SavedHostTerminal.response(result, {
      binding: area.binding,
      attempt: { ...result.attempt },
      operationId: result.record.operationId,
    });
  }
  return result;
}

function readOriginalWorkLaunch(root: string, owner: WorkLaunchIdentity) {
  const locations = workDefinitionLocations(root);
  const file = locations.taskFile(owner.taskId);
  if (!absent(`${file}.pending`)) return null;
  const { task } = loadTask(file, owner.taskId, locations);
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
  return toPublicHostRecord(accessHostRecord(access, recoveryId));
}

/** 明示回復が確認した物理回収を根拠に、同じ途中版だけを置換する。 @trace ARCH-000008 */
export function resumeWorkHostTerminalRecord(
  access: unknown,
  recoveryId: string,
  confirmClosure: () => boolean,
) {
  return toPublicHostRecord(
    accessHostRecord(access, recoveryId, undefined, undefined, {
      terminal: confirmClosure,
    }),
  );
}

/** Work保存が選ばれた領域のHost記録だけを回復用途で読む。 @trace ARCH-000008 */
export function readWorkHostRecovery(
  access: unknown,
  recoveryId: string,
  includeDispatch = false,
  allowTerminalResume = false,
) {
  const unknown = workRecoveryReadUnavailable();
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
      const lockReference = observed.retained.locks[0];
      if (lockReference)
        return withWorkReadRetention(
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
    return workRecoveryReadUnavailable(
      observed.status !== "unconfirmed" ||
        observed.reason === "publication_unconfirmed",
    );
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
  return toPublicHostRecord(
    accessHostRecord(access, next.recoveryId, {
      next,
      expected,
      ...(reserved && {
        attempt: reserved.attempt,
        reservedBinding: reserved.binding,
      }),
    }),
  );
}
