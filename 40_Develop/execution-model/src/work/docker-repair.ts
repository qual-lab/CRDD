/**
 * 分割保存のDocker修復記録と、元版からの書込み再入場を扱う。
 * @trace ARCH-000008
 * @boundary 保存だけを扱う。Dockerの要求、技術資源の停止、期限による記録の削除を行わない。
 */
import fs from "node:fs";
import path from "node:path";
import { types } from "node:util";
import type { LockReference } from "@qual-lab/crdd-lock";
import {
  prepareRepairCheckpointRecord,
  prepareRepairDisposalProgressRecord,
  prepareRepairDisposalRecord,
  prepareRepairOperationRecord,
  prepareRepairRetentionRecord,
  prepareRepairSessionRecord,
} from "../attempt/repair.ts";
import type {
  RepairOperationRecord,
  RepairSaveRequest,
} from "../attempt/types.ts";
import {
  repairEffectsSettled,
  validRepairOperation,
} from "../attempt/validation.ts";
import type { RecordVersion } from "../record/types.ts";
import {
  encodeStateValue,
  isPlainRecord,
  isSha256Hex,
  snapshotStateRecord,
} from "../record/values.ts";
import {
  executionStorageRoot,
  observeWorkRecoveryRepository,
} from "../storage/lock.ts";
import {
  absent,
  encodeRecord,
  finishMatchingWorkPublication,
  readSettledWorkRecord,
  readWorkRecord,
  readWorkRecordWithIdentity,
  recordVersion,
  trackWorkPublication,
  type WorkPublication,
  workFileIdentity,
} from "./codec.ts";
import { readDockerRestartAdmission } from "./docker-restart-admission.ts";
import { dockerTaskRecordName } from "./identity.ts";
import { scopeName, withWorkScope } from "./lock.ts";
import { createWorkEvidence } from "./seal.ts";
import {
  observeWorkStorageArea,
  observeWorkTechnicalRecoveryLayout,
  retainWorkRecoveryReadLocks,
} from "./storage.ts";

const repairFilename = "docker-repair.json";
const repairPrefix = "docker-repair.";
const repairRecoveryId = /^docker-repair\.([a-f0-9]{64})\.[a-f0-9]{64}$/u;
const fields = new Set(["binding", "revision", "previous", "record"]);
const completedFields = new Set([...fields, "completedAt"]);
const versionFields = new Set(["revision", "payloadSha256"]);
const repairAdmissionLock = scopeName("docker-admission", "repository");

function readVersion(value: unknown): RecordVersion | null {
  const version = snapshotStateRecord(value, versionFields);
  return version &&
    typeof version.revision === "number" &&
    Number.isSafeInteger(version.revision) &&
    version.revision > 0 &&
    isSha256Hex(version.payloadSha256)
    ? { revision: version.revision, payloadSha256: version.payloadSha256 }
    : null;
}

function sameVersion(left: RecordVersion | null, right: RecordVersion | null) {
  return left === null || right === null
    ? left === right
    : left.revision === right.revision &&
        left.payloadSha256 === right.payloadSha256;
}

function storedRepair(
  binding: string,
  revision: number,
  previous: RecordVersion | null,
  value: RepairOperationRecord,
  completedAt: string | null = null,
) {
  return {
    binding,
    revision,
    previous,
    record: value,
    ...(completedAt && { completedAt }),
  };
}

function decodeRepair(file: string, binding: string) {
  return inspectRepair(readWorkRecord(file), binding);
}

function observeRepairPublication(file: string, binding: string) {
  const source = readWorkRecordWithIdentity(file);
  return { ...inspectRepair(source, binding), identity: source.identity };
}

function inspectRepair(
  { bytes, value }: ReturnType<typeof readWorkRecord>,
  binding: string,
) {
  const completed = isPlainRecord(value) && Object.hasOwn(value, "completedAt");
  const body = snapshotStateRecord(value, completed ? completedFields : fields);
  if (
    !body ||
    body.binding !== binding ||
    typeof body.revision !== "number" ||
    !Number.isSafeInteger(body.revision) ||
    body.revision < 1 ||
    !isPlainRecord(body.record)
  )
    throw Error("docker_repair_invalid");
  const previous = readVersion(body.previous);
  if (
    body.revision === 1
      ? body.previous !== null
      : previous?.revision !== body.revision - 1
  )
    throw Error("docker_repair_invalid");
  const record = body.record as RepairOperationRecord;
  const completedAt = completed ? body.completedAt : null;
  if (
    !validRepairOperation(record, binding) ||
    record.phase === "terminal" ||
    (completed &&
      (typeof completedAt !== "string" ||
        !Number.isFinite(Date.parse(completedAt)) ||
        new Date(completedAt).toISOString() !== completedAt ||
        !previous ||
        !repairEffectsSettled(record)))
  )
    throw Error("docker_repair_invalid");
  return {
    bytes,
    previous,
    record,
    version: recordVersion(body.revision, bytes),
    completedAt: typeof completedAt === "string" ? completedAt : null,
  };
}

/** Dockerの新規受付も同じ共通ロックの中で、この正本を読む。 */
export function readDockerRepairSlot(directory: string, binding: string) {
  const file = path.join(directory, repairFilename);
  const record = readSettledWorkRecord(file);
  if (record.status === "unconfirmed") throw Error("docker_repair_pending");
  return record.status === "missing" ? null : inspectRepair(record, binding);
}

type RepairSlot = NonNullable<ReturnType<typeof readDockerRepairSlot>>;

function repairArchiveFile(directory: string, nonce: string) {
  if (!isSha256Hex(nonce)) throw Error("docker_repair_nonce_invalid");
  return path.join(directory, `${repairPrefix}${nonce}.json`);
}

/** 通常の受付は完了記録の本文を読まず、同じnonceの名前だけを確認する。 */
export function hasArchivedDockerRepairNonce(directory: string, nonce: string) {
  return !absent(repairArchiveFile(directory, nonce));
}

function readArchivedRepair(directory: string, nonce: string, binding: string) {
  const archive = repairArchiveFile(directory, nonce);
  if (absent(archive)) return null;
  const retired = decodeRepair(archive, binding);
  if (
    !retired.completedAt ||
    repairRecoveryId.exec(retired.record.recoveryId)?.[1] !== nonce
  )
    throw Error("docker_repair_archive_invalid");
  return retired;
}

/** 完了した同じ実体に退避名を付けてから、現行名だけを外す。 */
function archiveCompletedRepair(
  file: string,
  directory: string,
  prior: RepairSlot,
  check: () => boolean,
  onPossibleMove: () => void,
) {
  const nonce = repairRecoveryId.exec(prior.record.recoveryId)?.[1];
  if (!nonce || !prior.completedAt)
    throw Error("docker_repair_archive_invalid");
  const archive = repairArchiveFile(directory, nonce);
  const linked = !absent(archive);
  const links = linked ? 2n : 1n;
  const identity = workFileIdentity(file, links);
  if (
    !readWorkRecord(file, links).bytes.equals(prior.bytes) ||
    !check() ||
    !absent(`${file}.pending`) ||
    workFileIdentity(file, links) !== identity
  )
    throw Error("docker_repair_archive_unconfirmed");
  if (!linked) {
    // 同じディレクトリで、既存の宛先を上書きしない。renameで代替しない。
    onPossibleMove();
    fs.linkSync(file, archive);
  }
  if (
    !check() ||
    !absent(`${file}.pending`) ||
    workFileIdentity(archive, 2n) !== identity ||
    !readWorkRecord(archive, 2n).bytes.equals(prior.bytes) ||
    workFileIdentity(file, 2n) !== identity ||
    workFileIdentity(archive, 2n) !== identity
  )
    throw Error("docker_repair_archive_unconfirmed");
  onPossibleMove();
  fs.unlinkSync(file);
  if (
    !absent(file) ||
    workFileIdentity(archive) !== identity ||
    !readWorkRecord(archive).bytes.equals(prior.bytes) ||
    !check()
  )
    throw Error("docker_repair_archive_unconfirmed");
}

type Change = RepairSaveRequest["change"] | Readonly<{ kind: "complete" }>;
type Result =
  | Readonly<{
      status: "observed" | "saved";
      operation: RepairOperationRecord;
      version: RecordVersion;
      completedAt: string | null;
    }>
  | Readonly<{ status: "missing" }>
  | Readonly<{
      status: "blocked";
      reason:
        | "not_authorized"
        | "storage_unavailable"
        | "invalid_input"
        | "work_contended"
        | "already_exists"
        | "restart_active"
        | "revision_conflict";
    }>
  | Readonly<{
      status: "unconfirmed";
      publication?: WorkPublication;
      recoveryId?: string;
    }>;

const denied = { status: "blocked", reason: "not_authorized" } as const;
const invalid = { status: "blocked", reason: "invalid_input" } as const;
const unavailable = {
  status: "blocked",
  reason: "storage_unavailable",
} as const;
const conflict = { status: "blocked", reason: "revision_conflict" } as const;
const missing = { status: "missing" } as const;

const uncertainRepairs =
  createWorkEvidence<
    Readonly<{
      binding: string;
      recoveryId?: string;
      publication: WorkPublication;
      lockReference?: LockReference;
    }>
  >();

/** 元の結果と同じリポジトリの現在の回復認可でだけ、未確定処置の詳細を得る。 */
export function observeWorkDockerRepairUncertainty(
  access: unknown,
  result: object,
) {
  return (
    uncertainRepairs.reveal(result, (evidence) => {
      const repository = observeWorkRecoveryRepository(access);
      return repository?.repositoryBinding === evidence.binding &&
        repository.revalidate()
        ? {
            ...(evidence.recoveryId && { recoveryId: evidence.recoveryId }),
            publication: evidence.publication,
            lockReference: evidence.lockReference,
          }
        : null;
    }) ?? null
  );
}

function inspectChange(input: unknown): Change | null {
  if (!isPlainRecord(input)) return null;
  const kind = Object.getOwnPropertyDescriptor(input, "kind")?.value;
  const keys = {
    create: ["kind", "identityJson"],
    checkpoint: ["kind", "update"],
    session_begin: ["kind", "checkpoint"],
    retention_handoff: ["kind", "receipt"],
    disposal_decision: ["kind", "decidedAt"],
    disposal_progress: ["kind", "purpose", "checkpoint"],
    complete: ["kind"],
  } as const;
  if (typeof kind !== "string" || !Object.hasOwn(keys, kind)) return null;
  return snapshotStateRecord(
    input,
    new Set(keys[kind as keyof typeof keys]),
  ) as Change | null;
}

function canCreateRepair(directory: string, nonce: string) {
  if (hasArchivedDockerRepairNonce(directory, nonce)) return false;
  for (const name of fs.readdirSync(directory)) {
    if (!name.toLowerCase().startsWith("docker-task.")) continue;
    const matched = dockerTaskRecordName.exec(name);
    if (!matched) throw Error("docker_record_name_invalid");
    if (matched[1] === nonce) return false;
  }
  return true;
}

function prepareUpdate(
  prior: RepairOperationRecord,
  change: Exclude<Change, { kind: "create" | "complete" }>,
  binding: string,
) {
  switch (change.kind) {
    case "checkpoint":
      return prepareRepairCheckpointRecord(prior, change.update, binding);
    case "session_begin": {
      const next = prepareRepairSessionRecord(prior, binding);
      return next &&
        encodeStateValue(next.checkpoint) ===
          encodeStateValue(change.checkpoint)
        ? next
        : null;
    }
    case "retention_handoff":
      return prepareRepairRetentionRecord(prior, change.receipt, binding);
    case "disposal_decision":
      return prepareRepairDisposalRecord(prior, change.decidedAt, binding);
    case "disposal_progress":
      return prepareRepairDisposalProgressRecord(
        prior,
        change.purpose,
        change.checkpoint,
        binding,
      );
  }
}

/** 元版から一通りに再導出できる途中版に限る。 */
function matchesRepairPublication(
  prior: RepairSlot | null,
  pending: RepairSlot,
  binding: string,
) {
  const { record, version, bytes } = pending;
  const previous = prior?.version ?? null;
  if (
    version.revision !== (previous?.revision ?? 0) + 1 ||
    !sameVersion(previous, pending.previous)
  )
    return false;
  const old = prior?.record;
  if (old && old.recoveryId !== record.recoveryId) return false;
  if (prior?.completedAt) return false;
  if (pending.completedAt)
    return (
      !!old &&
      repairEffectsSettled(old) &&
      bytes.equals(
        encodeRecord(
          storedRepair(
            binding,
            version.revision,
            previous,
            old,
            pending.completedAt,
          ),
        ),
      )
    );
  const candidates = old
    ? [
        prepareRepairCheckpointRecord(
          old,
          {
            phase: record.phase,
            checkpoint: record.checkpoint,
            disposition: record.disposition,
            primaryFailure: record.primaryFailure,
            outcome: record.outcome,
          },
          binding,
        ),
        prepareRepairSessionRecord(old, binding),
        prepareRepairRetentionRecord(old, record.retention ?? null, binding),
        prepareRepairDisposalRecord(old, record.disposal?.decidedAt, binding),
        ...(["primary", "failed", "auxiliary"] as const).map((purpose) =>
          prepareRepairDisposalProgressRecord(
            old,
            purpose,
            record.disposal?.checkpoint,
            binding,
          ),
        ),
      ]
    : [prepareRepairOperationRecord(record.identityJson, binding)];
  return (
    candidates.filter(
      (candidate) =>
        candidate &&
        (!old || encodeStateValue(candidate) !== encodeStateValue(old)) &&
        bytes.equals(
          encodeRecord(
            storedRepair(binding, version.revision, previous, candidate),
          ),
        ),
    ).length === 1
  );
}

type ReadLockObservation = Readonly<{
  binding: string;
  released: boolean;
  reference?: LockReference;
}>;

type SlotAction =
  | Readonly<{
      kind: "read";
      captureLock?: (observation: ReadLockObservation) => void;
    }>
  | Readonly<{ kind: "resume"; confirmOwner: () => unknown }>
  | Readonly<{
      kind: "write";
      expected: RecordVersion | null;
      change: Change;
      confirmOwner: () => unknown;
    }>;

function observesRepairOwner(action: SlotAction) {
  if (action.kind === "read") return true;
  try {
    const value = action.confirmOwner();
    if (types.isPromise(value))
      void Promise.prototype.then.call(
        value,
        () => undefined,
        () => undefined,
      );
    return value === true;
  } catch {
    return false;
  }
}

function accessRepairSlot(
  access: unknown,
  recoveryId: string,
  action: SlotAction,
): Result {
  const nonce =
    typeof recoveryId === "string" && repairRecoveryId.exec(recoveryId)?.[1];
  if (!nonce) return invalid;
  const repository = observeWorkRecoveryRepository(access);
  if (!repository) return denied;
  const root = executionStorageRoot(repository.repositoryRoot);
  const records = path.join(root, "recovery");
  const lockDirectory = path.join(root, "lock");
  let area: ReturnType<typeof observeWorkStorageArea>;
  try {
    area = observeWorkStorageArea(repository.repositoryRoot, [
      records,
      lockDirectory,
    ]);
    if (area.binding !== repository.repositoryBinding) return unavailable;
    if (!observesRepairOwner(action) || !repository.revalidate()) return denied;
    if (!area.check()) return unavailable;
  } catch {
    return unavailable;
  }
  const file = path.join(records, repairFilename);
  const pendingFile = `${file}.pending`;
  let publication: WorkPublication = "not_issued";
  let recognizedRecoveryId: string | undefined;
  const run = withWorkScope(
    { ...area, lockDirectory },
    repairAdmissionLock,
    (assertLive): Result => {
      const check = () =>
        observesRepairOwner(action) &&
        repository.revalidate() &&
        area.check() &&
        assertLive();
      if (!check()) return denied;
      if (action.kind !== "write") {
        const archive = repairArchiveFile(records, nonce);
        const continuesArchive =
          action.kind === "resume" &&
          !absent(archive) &&
          fs.lstatSync(archive, { bigint: true }).nlink === 2n;
        const archived = continuesArchive
          ? inspectRepair(readWorkRecord(archive, 2n), area.binding)
          : readArchivedRepair(records, nonce, area.binding);
        if (archived) {
          if (archived.record.recoveryId !== recoveryId) return missing;
          recognizedRecoveryId = recoveryId;
          if (continuesArchive) {
            archiveCompletedRepair(file, records, archived, check, () => {
              publication = "unconfirmed";
            });
            publication = "confirmed";
          }
          return {
            status: "observed",
            operation: archived.record,
            version: archived.version,
            completedAt: archived.completedAt,
          };
        }
      }
      if (!absent(pendingFile)) {
        const pending = observeRepairPublication(pendingFile, area.binding);
        if (action.kind === "read") {
          if (pending.record.recoveryId === recoveryId)
            recognizedRecoveryId = recoveryId;
          return {
            status: "unconfirmed",
            publication,
            ...(recognizedRecoveryId && { recoveryId: recognizedRecoveryId }),
          };
        }
        if (pending.record.recoveryId !== recoveryId)
          return action.kind === "write" ? conflict : missing;
        recognizedRecoveryId = recoveryId;
        if (action.kind !== "resume")
          return { status: "unconfirmed", publication, recoveryId };
        const prior = absent(file)
          ? null
          : observeRepairPublication(file, area.binding);
        if (!matchesRepairPublication(prior, pending, area.binding))
          return { status: "unconfirmed", publication, recoveryId };
        if (!prior) {
          if (
            readDockerRestartAdmission(records, area.binding).status !== "open"
          )
            return { status: "blocked", reason: "restart_active" };
          if (!canCreateRepair(records, nonce))
            return { status: "blocked", reason: "already_exists" };
        }
        finishMatchingWorkPublication(
          file,
          prior?.bytes ?? null,
          storedRepair(
            area.binding,
            pending.version.revision,
            pending.previous,
            pending.record,
            pending.completedAt,
          ),
          check,
          () => {
            publication = "unconfirmed";
          },
          { before: prior?.identity ?? null, pending: pending.identity },
        );
        publication = "confirmed";
        return {
          status: "saved",
          operation: pending.record,
          version: pending.version,
          completedAt: pending.completedAt,
        };
      }
      const startsRepair =
        action.kind === "write" && action.change.kind === "create";
      // 一つの実体に二つの名前が残る場合は、新規開始の同じ退避処置だけが再入場する。
      let prior =
        startsRepair &&
        !absent(file) &&
        fs.lstatSync(file, { bigint: true }).nlink === 2n
          ? inspectRepair(readWorkRecord(file, 2n), area.binding)
          : readDockerRepairSlot(records, area.binding);
      if (prior?.record.recoveryId === recoveryId)
        recognizedRecoveryId = recoveryId;
      if (action.kind !== "write") {
        if (!recognizedRecoveryId || !prior) return missing;
        return {
          status: "observed",
          operation: prior.record,
          version: prior.version,
          completedAt: prior.completedAt,
        };
      }
      const { change, expected } = action;
      let next: RepairOperationRecord | null;
      let completedAt: string | null = null;
      if (change.kind === "create") {
        if (expected !== null) return invalid;
        next = prepareRepairOperationRecord(change.identityJson, area.binding);
        if (next?.recoveryId !== recoveryId) return invalid;
        if (readDockerRestartAdmission(records, area.binding).status !== "open")
          return { status: "blocked", reason: "restart_active" };
        if (
          (prior &&
            (!prior.completedAt ||
              repairRecoveryId.exec(prior.record.recoveryId)?.[1] === nonce)) ||
          !canCreateRepair(records, nonce)
        )
          return { status: "blocked", reason: "already_exists" };
        if (prior) {
          const closing = prior;
          recognizedRecoveryId = closing.record.recoveryId;
          archiveCompletedRepair(file, records, closing, check, () => {
            publication = "unconfirmed";
          });
          prior = null;
          publication = "confirmed";
        }
      } else {
        if (
          !prior ||
          !recognizedRecoveryId ||
          !expected ||
          !sameVersion(expected, prior.version)
        )
          return conflict;
        if (change.kind === "complete") {
          if (!repairEffectsSettled(prior.record)) return invalid;
          next = prior.record;
          completedAt = prior.completedAt ?? new Date().toISOString();
        } else {
          if (prior.completedAt) return conflict;
          next = prepareUpdate(prior.record, change, area.binding);
        }
      }
      if (!next || next.phase === "terminal") return invalid;
      if (
        prior &&
        completedAt === prior.completedAt &&
        encodeStateValue(next) === encodeStateValue(prior.record)
      )
        return {
          status: "saved",
          operation: prior.record,
          version: prior.version,
          completedAt: prior.completedAt,
        };
      const revision = (prior?.version.revision ?? 0) + 1;
      if (!Number.isSafeInteger(revision)) return unavailable;
      const tracker = trackWorkPublication();
      try {
        const bytes = tracker.write(
          file,
          prior?.bytes ?? null,
          storedRepair(
            area.binding,
            revision,
            prior?.version ?? null,
            next,
            completedAt,
          ),
          check,
        );
        return {
          status: "saved",
          operation: next,
          version: recordVersion(revision, bytes),
          completedAt,
        };
      } finally {
        if (tracker.state !== "not_issued") {
          publication = tracker.state;
          recognizedRecoveryId = recoveryId;
        }
      }
    },
  );
  const lockReference = run.acquired
    ? run.release.status === "released"
      ? undefined
      : run.release.reference
    : run.failure.reference;
  if (action.kind === "read")
    action.captureLock?.({
      binding: area.binding,
      released: run.acquired && run.release.status === "released",
      ...(lockReference && { reference: lockReference }),
    });
  const unconfirmed = (disclose: boolean): Result => {
    const result = Object.freeze({
      status: "unconfirmed" as const,
      ...(disclose
        ? {
            publication,
            ...(recognizedRecoveryId
              ? { recoveryId: recognizedRecoveryId }
              : {}),
          }
        : {}),
    });
    if (recognizedRecoveryId || lockReference)
      uncertainRepairs.seal(result, {
        binding: area.binding,
        ...(recognizedRecoveryId ? { recoveryId: recognizedRecoveryId } : {}),
        publication,
        ...(lockReference && { lockReference }),
      });
    return result;
  };
  try {
    if (!observesRepairOwner(action) || !repository.revalidate())
      return publication === "not_issued" && !lockReference
        ? denied
        : unconfirmed(false);
    if (!area.check()) return unconfirmed(false);
    if (
      run.acquired &&
      run.release.status === "released" &&
      run.result.status === "returned"
    )
      return run.result.value;
    if (!run.acquired && run.contended)
      return { status: "blocked", reason: "work_contended" };
    return unconfirmed(true);
  } catch {
    return publication === "not_issued" && !lockReference
      ? denied
      : unconfirmed(false);
  }
}

/** 現在の回復認可で、同じIDの確定版だけを読む。 */
export function readWorkDockerRepair(access: unknown, recoveryId: string) {
  return accessRepairSlot(access, recoveryId, { kind: "read" });
}

/** 認可済みの回復照会に、修復の確定した要約だけを渡す。 @trace ARCH-000008 */
export function readWorkDockerRepairRecovery(
  access: unknown,
  recoveryId: string,
) {
  const unknown = { status: "unconfirmed", lockReleased: false } as const;
  if (typeof recoveryId !== "string" || !repairRecoveryId.test(recoveryId))
    return unknown;
  const repository = observeWorkRecoveryRepository(access);
  if (!repository) return unknown;
  const layout = observeWorkTechnicalRecoveryLayout(repository);
  if (layout === "uninitialized")
    return { status: "not_work_storage" } as const;
  if (layout !== "work") return unknown;
  const observation: { lock?: ReadLockObservation } = {};
  const observed = accessRepairSlot(access, recoveryId, {
    kind: "read",
    captureLock: (lock) => {
      observation.lock = lock;
    },
  });
  const lock = observation.lock;
  if (!lock || lock.binding !== repository.repositoryBinding) return unknown;
  // 失効後も元の結果にだけ保持する。参照を開く側で現在の認可を再確認する。
  if (lock.reference)
    return retainWorkRecoveryReadLocks(unknown, lock.binding, recoveryId, [
      lock.reference,
    ]);
  if (!repository.revalidate()) return unknown;
  if (observed.status === "observed") {
    const { kind, phase, disposition, outcome } = observed.operation;
    return {
      status: "recorded",
      record: {
        kind,
        phase: observed.completedAt === null ? phase : ("terminal" as const),
        disposition,
        outcome: outcome && {
          status: outcome.status,
          cleanupConfirmed: outcome.cleanupConfirmed,
        },
      },
    } as const;
  }
  if (observed.status === "missing") return { status: "missing" } as const;
  return { status: "unconfirmed", lockReleased: lock.released } as const;
}

/** 明示された同じIDの途中版だけを再入場で確定する。 */
export function resumeWorkDockerRepair(
  access: unknown,
  recoveryId: string,
  confirmOwner: () => unknown,
) {
  if (typeof confirmOwner !== "function" || types.isAsyncFunction(confirmOwner))
    return invalid;
  return accessRepairSlot(access, recoveryId, { kind: "resume", confirmOwner });
}

/** 固定場所の一件だけを元版と比較して変更する。途中版は再入場の入口へ残す。 */
export function saveWorkDockerRepair(
  access: unknown,
  recoveryId: string,
  request: unknown,
  confirmOwner: () => unknown,
): Result {
  if (typeof confirmOwner !== "function" || types.isAsyncFunction(confirmOwner))
    return invalid;
  const input = snapshotStateRecord(request, new Set(["expected", "change"]));
  if (!input) return invalid;
  const expected = readVersion(input.expected);
  if (input.expected !== null && !expected) return invalid;
  const change = inspectChange(input.change);
  return change
    ? accessRepairSlot(access, recoveryId, {
        kind: "write",
        change,
        expected,
        confirmOwner,
      })
    : invalid;
}
