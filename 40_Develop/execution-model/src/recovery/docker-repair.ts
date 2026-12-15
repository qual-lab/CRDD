/**
 * 分割保存のDocker修復記録と、元版からの書込み再入場を扱う。
 * @responsibility 修復の受付・確定を元の記録と排他に結び付け、同じ途中版への再入場を扱う。
 * @trace ARCH-000008
 * @boundary 保存だけを扱う。Dockerの要求や技術資源の停止を行わない。期限による削除は、完了した退避記録を上位が渡した保持期間で整理する場合に限る。
 */
import fs from "node:fs";
import path from "node:path";
import { types } from "node:util";
import type { Lock, LockReference } from "@qual-lab/crdd-lock";
import {
  absent,
  captureWorkFileCheck,
  encodeRecord,
  finishMatchingWorkPublication,
  readSettledWorkRecord,
  readWorkRecord,
  readWorkRecordWithIdentity,
  recordVersion,
  sameWorkFile,
  trackWorkPublication,
  workFileIdentity,
} from "../store/codec.ts";
import { executionStorageRoot } from "../store/layout.ts";
import {
  acquireWorkLock,
  finishWorkLock,
  isWorkLockContention,
  observeWorkRecoveryRepository,
  scopeName,
  withWorkScope,
} from "../store/lock.ts";
import {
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
  isPlainRecord,
  isSha256Hex,
  type RecordVersion,
  snapshotStateRecord,
} from "../store/value.ts";
import { readDockerRecordName } from "../store/recovery-record-name.ts";
import { readDockerRestartAdmission } from "./docker-restart-admission.ts";
import {
  prepareRepairCheckpointRecord,
  prepareRepairDisposalProgressRecord,
  prepareRepairDisposalRecord,
  prepareRepairOperationRecord,
  prepareRepairRetentionRecord,
  prepareRepairSessionRecord,
} from "./repair.ts";
import type { RepairOperationRecord, RepairSaveRequest } from "./types.ts";
import { repairEffectsSettled, validRepairOperation } from "./validation.ts";

const repairFilename = "docker-repair.json";
const repairPrefix = "docker-repair.";
const repairRecoveryId = /^docker-repair\.([a-f0-9]{64})\.[a-f0-9]{64}$/u;
const repairArchiveName = /^docker-repair\.([a-f0-9]{64})\.json$/u;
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

type ExpiredRepairArchive = Readonly<{
  nonce: string;
  file: string;
  identity: string;
  bytes: Buffer;
}>;

/**
 * 完了時刻から保持期間を過ぎた退避記録を一件読む。ロックは取らない。
 * 現行名と同じ実体を共有する途中の退避、途中版、不正な本文、期間内の記録は対象にしない。
 * 読取りの異常は例外のまま返し、不存在や対象外へ畳まない。
 */
function readExpiredRepairArchive(
  records: string,
  name: string,
  binding: string,
  now: number,
  retentionMilliseconds: number,
): ExpiredRepairArchive | null {
  const nonce = repairArchiveName.exec(name)?.[1];
  if (!nonce) return null;
  const file = path.join(records, name);
  const stat = fs.lstatSync(file, { bigint: true });
  if (!stat.isFile() || stat.nlink !== 1n || !absent(`${file}.pending`))
    return null;
  let identity: string | undefined;
  const source = readWorkRecord(file, 1n, (value) => {
    identity = value;
  });
  let archived: ReturnType<typeof inspectRepair>;
  try {
    archived = inspectRepair(source, binding);
  } catch {
    // 不正な記録は削除の根拠にせず、そのまま残す。
    return null;
  }
  const completed =
    archived.completedAt === null
      ? Number.NaN
      : Date.parse(archived.completedAt);
  if (
    identity === undefined ||
    !Number.isFinite(completed) ||
    repairRecoveryId.exec(archived.record.recoveryId)?.[1] !== nonce ||
    now - completed < retentionMilliseconds
  )
    return null;
  return { nonce, file, identity, bytes: source.bytes };
}

/**
 * 現行の修復記録（`docker-repair.json`）と途中版が持つ修復のnonceを読む。
 * どちらかの本文・リンク数・所属を照合できなければnull（所属不明）とする。
 * 退避記録の整理は、受付と同じロックの中でこの結果と照合し、同じnonceの退避を消さない。
 */
function readOccupiedRepairNonces(
  records: string,
  binding: string,
): ReadonlySet<string> | null {
  const file = path.join(records, repairFilename);
  const nonces = new Set<string>();
  try {
    for (const target of [file, `${file}.pending`]) {
      if (absent(target)) continue;
      const links = fs.lstatSync(target, { bigint: true }).nlink;
      if (links !== 1n && links !== 2n) return null;
      const nonce = repairRecoveryId.exec(
        inspectRepair(readWorkRecord(target, links === 2n ? 2n : 1n), binding)
          .record.recoveryId,
      )?.[1];
      if (!nonce) return null;
      nonces.add(nonce);
    }
    return nonces;
  } catch {
    return null;
  }
}

/**
 * 完了時刻から保持期間を過ぎた修復の退避記録を、新規受付と同じロックの中で削除する。
 * 現行の `docker-repair.json` は扱わない。期間内・途中の退避・不正な記録は残す。
 * ロック内で現行記録と途中版を照合し、同じnonceの退避（別実体の競合）と、
 * 現行記録・途中版を照合できない場合（所属不明）の退避は残してunconfirmedとする。
 * 期限切れの候補がなければロックを作らない。ロックの競合では何も消さず、次の見回りに任せる。
 * @trace ARCH-000008
 * @input records・lockDirectory: 確認済みの保存先。now: 現在時刻（ミリ秒）。retentionMilliseconds: 上位が設定から求めた保持期間。
 *   current: 保存先・対象の現在性。削除の直前ごとに確認する。
 * @effect 照合した退避記録だけを削除し、不存在を確認する。
 * @failure 観測不能・解放不明はunconfirmedとし、解放できないロックの参照を返す。
 */
export function retireExpiredDockerRepairArchives(
  input: Readonly<{
    records: string;
    lockDirectory: string;
    binding: string;
    now: number;
    retentionMilliseconds: number;
    current: () => boolean;
  }>,
) {
  const { records, lockDirectory, binding, now, retentionMilliseconds } = input;
  let retired = 0;
  let unconfirmed = false;
  const unresolvedLocks: LockReference[] = [];
  const result = () =>
    ({
      status: unconfirmed ? "unconfirmed" : "completed",
      retired,
      unresolvedLocks,
    }) as const;
  const expired: ExpiredRepairArchive[] = [];
  for (const name of fs.readdirSync(records)) {
    try {
      const archive = readExpiredRepairArchive(
        records,
        name,
        binding,
        now,
        retentionMilliseconds,
      );
      if (archive) expired.push(archive);
    } catch {
      unconfirmed = true;
    }
  }
  if (expired.length === 0) return result();
  if (!input.current()) {
    unconfirmed = true;
    return result();
  }
  const acquired = acquireWorkLock(
    { binding, lockDirectory },
    repairAdmissionLock,
  );
  if (acquired.status !== "acquired") {
    if (!isWorkLockContention(acquired)) {
      unconfirmed = true;
      if (acquired.reference) unresolvedLocks.push(acquired.reference);
    }
    return result();
  }
  const lock: Lock = acquired.lock;
  try {
    const occupied = readOccupiedRepairNonces(records, binding);
    for (const { nonce, file, identity, bytes } of expired) {
      if (!input.current() || !lock.assertLive()) {
        unconfirmed = true;
        break;
      }
      if (!occupied || occupied.has(nonce)) {
        unconfirmed = true;
        continue;
      }
      try {
        // 読んだ後に差し替わった記録や、退避を続ける別名が付いた記録は消さない。
        const unchanged = absent(file)
          ? undefined
          : captureWorkFileCheck(file, identity, bytes);
        if (
          !unchanged ||
          !absent(`${file}.pending`) ||
          !input.current() ||
          !lock.assertLive() ||
          !unchanged()
        )
          continue;
        fs.unlinkSync(file);
        if (!absent(file)) throw Error("docker_repair_archive_retirement");
        retired++;
      } catch {
        unconfirmed = true;
      }
    }
  } finally {
    const finished = finishWorkLock(lock);
    if (finished.status !== "released") {
      unconfirmed = true;
      unresolvedLocks.push(finished.reference);
    }
  }
  return result();
}

/** 完了した同じ実体に退避名を付けてから、現行名だけを外す。 */
function archiveCompletedRepair(
  file: string,
  directory: string,
  prior: RepairSlot,
  check: () => boolean,
  onPossibleMove: (identity: string) => void,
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
    onPossibleMove(identity);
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
  onPossibleMove(identity);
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
      publication?: PublicationState;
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

type RepairResult =
  | Exclude<Result, { status: "unconfirmed" }>
  | Unconfirmed<"repair_unconfirmed", boolean>;

function toPublicRepairResult(result: RepairResult): Result {
  if (result.status !== "unconfirmed") return result;
  const { publication, recoveryId } = result.retained;
  return Object.freeze({
    status: "unconfirmed",
    ...(result.value && { publication, ...(recoveryId && { recoveryId }) }),
  });
}

type RepairRecoveryBasis = Readonly<{
  id: string;
  previous: RecordVersion | null;
  candidate?: Buffer;
  archive?: string;
  archiveIdentity?: string;
}>;

/** 参照を採番値から作らず、処置の候補・元版・退避元のいずれかを照合する。 */
function identifyRepairRecovery(
  file: string,
  binding: string,
  basis: RepairRecoveryBasis,
  current: () => boolean,
): IdentifiedRecoveryRecord | undefined {
  try {
    if (!current()) return;
    const { archive, archiveIdentity, candidate, id, previous } = basis;
    if (archive && !absent(archive)) {
      const links = fs.lstatSync(archive, { bigint: true }).nlink;
      if (links !== 1n && links !== 2n) return;
      const identity = workFileIdentity(archive, links);
      if (archiveIdentity && identity !== archiveIdentity) return;
      const matchesArchiveNames = () => {
        if (archiveIdentity !== undefined) return true;
        if (links === 2n) return workFileIdentity(file, 2n) === identity;
        if (absent(file)) return true;
        // 退避が完了していれば、現行名は空か別の修復の記録になる。
        const active = observeRepairPublication(file, binding);
        return (
          active.record.recoveryId !== id &&
          sameWorkFile(file, active.identity, active.bytes)
        );
      };
      if (!matchesArchiveNames()) return;
      const moved = inspectRepair(readWorkRecord(archive, links), binding);
      return moved.record.recoveryId === id &&
        moved.completedAt &&
        sameVersion(moved.version, previous) &&
        workFileIdentity(archive, links) === identity &&
        matchesArchiveNames() &&
        current()
        ? { id, status: "confirmed" }
        : undefined;
    }
    const pending = `${file}.pending`;
    if (absent(pending)) {
      const saved = observeRepairPublication(file, binding);
      return saved.record.recoveryId === id &&
        (!archiveIdentity || saved.identity === archiveIdentity) &&
        (sameVersion(saved.version, previous) ||
          candidate?.equals(saved.bytes)) &&
        sameWorkFile(file, saved.identity, saved.bytes) &&
        absent(pending) &&
        current()
        ? { id, status: "confirmed" }
        : undefined;
    }
    if (!candidate) return;
    const staged = observeRepairPublication(pending, binding);
    if (staged.record.recoveryId !== id || !candidate.equals(staged.bytes))
      return;
    const prior = previous && observeRepairPublication(file, binding);
    const baseIsCurrent = () =>
      prior
        ? prior.record.recoveryId === id &&
          sameVersion(prior.version, previous) &&
          sameWorkFile(file, prior.identity, prior.bytes)
        : absent(file);
    return baseIsCurrent() &&
      sameWorkFile(pending, staged.identity, staged.bytes) &&
      baseIsCurrent() &&
      current()
      ? { id, status: "identified_pending" }
      : undefined;
  } catch {
    // 読めない証拠は参照にしない。保存された実体やロックは処置しない。
  }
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
    if (readDockerRecordName(name).operationNonce === nonce) return false;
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

/** 正規の途中版でも、通常の書込みでは今回の変更から作られるものに限る。 */
function matchesRepairWrite(
  prior: RepairSlot | null,
  pending: RepairSlot,
  action: Extract<SlotAction, { kind: "write" }>,
  binding: string,
) {
  if (!sameVersion(action.expected, prior?.version ?? null)) return false;
  const change = action.change;
  if (change.kind === "complete") return pending.completedAt !== null;
  if (pending.completedAt) return false;
  const next =
    change.kind === "create"
      ? !prior && prepareRepairOperationRecord(change.identityJson, binding)
      : prior && prepareUpdate(prior.record, change, binding);
  return !!next && encodeStateValue(next) === encodeStateValue(pending.record);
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
): RepairResult {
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
  let publication: PublicationState = "not_issued";
  let recoveryBasis: RepairRecoveryBasis | undefined;
  let archivedBasis: RepairRecoveryBasis | undefined;
  const run = withWorkScope(
    { ...area, lockDirectory },
    repairAdmissionLock,
    (
      assertLive,
    ): Exclude<Result, { status: "unconfirmed" }> | "unconfirmed" => {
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
          const archivedReference = {
            id: recoveryId,
            previous: archived.version,
            archive,
          };
          recoveryBasis = archivedReference;
          if (continuesArchive) {
            archiveCompletedRepair(
              file,
              records,
              archived,
              check,
              (archiveIdentity) => {
                recoveryBasis = { ...archivedReference, archiveIdentity };
                publication = "unconfirmed";
              },
            );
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
        if (action.kind === "read" && pending.record.recoveryId !== recoveryId)
          return "unconfirmed";
        if (pending.record.recoveryId !== recoveryId)
          return action.kind === "write" ? conflict : missing;
        const prior = absent(file)
          ? null
          : observeRepairPublication(file, area.binding);
        if (
          !matchesRepairPublication(prior, pending, area.binding) ||
          (action.kind === "write" &&
            !matchesRepairWrite(prior, pending, action, area.binding))
        )
          return "unconfirmed";
        recoveryBasis = {
          id: recoveryId,
          previous: pending.previous,
          candidate: pending.bytes,
        };
        if (action.kind !== "resume") return "unconfirmed";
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
      if (
        prior?.record.recoveryId === recoveryId &&
        (action.kind !== "write" || sameVersion(prior.version, action.expected))
      ) {
        recoveryBasis = { id: recoveryId, previous: prior.version };
      }
      if (action.kind !== "write") {
        if (prior?.record.recoveryId !== recoveryId) return missing;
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
          const closingId = closing.record.recoveryId;
          const closingNonce = repairRecoveryId.exec(closingId)?.[1];
          if (!closingNonce) return unavailable;
          const archiveReference = {
            id: closingId,
            previous: closing.version,
            archive: repairArchiveFile(records, closingNonce),
          };
          archivedBasis = archiveReference;
          recoveryBasis = archivedBasis;
          archiveCompletedRepair(
            file,
            records,
            closing,
            check,
            (archiveIdentity) => {
              archivedBasis = { ...archiveReference, archiveIdentity };
              recoveryBasis = archivedBasis;
              publication = "unconfirmed";
            },
          );
          prior = null;
          publication = "confirmed";
        }
      } else {
        if (
          !prior ||
          prior.record.recoveryId !== recoveryId ||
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
          (candidate) => {
            recoveryBasis = {
              id: recoveryId,
              previous: prior?.version ?? null,
              candidate,
            };
          },
        );
        return {
          status: "saved",
          operation: next,
          version: recordVersion(revision, bytes),
          completedAt,
        };
      } finally {
        if (tracker.state !== "not_issued") publication = tracker.state;
      }
    },
  );
  const lockReference =
    run.status === "unconfirmed" ? run.retained.locks[0] : undefined;
  if (action.kind === "read")
    action.captureLock?.({
      binding: area.binding,
      released: run.status === "done",
      ...(lockReference && { reference: lockReference }),
    });
  const finishUncertain = (disclose: boolean): RepairResult => {
    const current = () =>
      observesRepairOwner(action) && repository.revalidate() && area.check();
    const identify = (basis: RepairRecoveryBasis | undefined) =>
      basis
        ? identifyRepairRecovery(file, area.binding, basis, current)
        : undefined;
    const record = disclose
      ? (identify(recoveryBasis) ??
        (archivedBasis !== recoveryBasis ? identify(archivedBasis) : undefined))
      : undefined;
    const mayDisclose = disclose && current();
    return unconfirmed(
      "repair_unconfirmed",
      { publication, locks: lockReference ? [lockReference] : [] },
      mayDisclose,
      mayDisclose ? record : undefined,
    );
  };
  try {
    if (!observesRepairOwner(action) || !repository.revalidate())
      return publication === "not_issued" && !lockReference
        ? denied
        : finishUncertain(false);
    if (!area.check()) return finishUncertain(false);
    if (run.status === "done" && run.value.status === "returned")
      return run.value.value === "unconfirmed"
        ? finishUncertain(true)
        : run.value.value;
    if (run.status === "busy")
      return { status: "blocked", reason: "work_contended" };
    return finishUncertain(true);
  } catch {
    return publication === "not_issued" && !lockReference
      ? denied
      : finishUncertain(false);
  }
}

/** 現在の回復認可で、同じIDの確定版だけを読む。 */
export function readWorkDockerRepair(access: unknown, recoveryId: string) {
  return toPublicRepairResult(
    accessRepairSlot(access, recoveryId, { kind: "read" }),
  );
}

/** 認可済みの回復照会に、修復の確定した要約だけを渡す。 @trace ARCH-000008 */
export function readWorkDockerRepairRecovery(
  access: unknown,
  recoveryId: string,
) {
  const unknown = workRecoveryReadUnavailable();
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
    return withWorkReadRetention(unknown, lock.binding, recoveryId, [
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
  return workRecoveryReadUnavailable(lock.released);
}

/** 明示された同じIDの途中版だけを再入場で確定する。 */
export function resumeWorkDockerRepair(
  access: unknown,
  recoveryId: string,
  confirmOwner: () => unknown,
) {
  if (typeof confirmOwner !== "function" || types.isAsyncFunction(confirmOwner))
    return invalid;
  return toPublicRepairResult(
    accessRepairSlot(access, recoveryId, { kind: "resume", confirmOwner }),
  );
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
    ? toPublicRepairResult(
        accessRepairSlot(access, recoveryId, {
          kind: "write",
          change,
          expected,
          confirmOwner,
        }),
      )
    : invalid;
}
