/**
 * 協調する単一Hostの利用側へwx取得・同じ世代の解放を提供する。
 * @responsibility File取得、保持中の所有照合、通常解放だけを所有する。
 * @trace ARCH-000004
 * @trace ARCH-000006
 * @trace ARCH-000008
 * @trace ARCH-000011
 * @trace ARCH-000013
 * @trace ARCH-000018
 * @boundary 最終照合後の非協調ProcessによるPath置換は原子的に防止しない。
 */
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Lock, LockReference, LockRequest, LockResult } from "./types.ts";

const RECORD_LIMIT_BYTES = 2048;
const PROCESS_IDENTITY = randomUUID();

/** 同じ通常File実体だけを照合し、Link・複数名の実体は保持の根拠にしない。 */
function matchesFile(stat: fs.BigIntStats, reference: LockReference): boolean {
  return (
    stat.isFile() &&
    !stat.isSymbolicLink() &&
    stat.nlink === 1n &&
    stat.dev.toString() === reference.fileIdentity?.device &&
    stat.ino.toString() === reference.fileIdentity?.inode
  );
}

/** 既存Directory内の固定名を検証する。Directory作成や既存Lock削除はしない。 */
function targetPath(request: LockRequest): string | null {
  try {
    if (
      !request ||
      typeof request !== "object" ||
      typeof request.directory !== "string" ||
      !path.isAbsolute(request.directory) ||
      path.resolve(request.directory) !== request.directory ||
      typeof request.name !== "string" ||
      !/^[a-zA-Z0-9.][a-zA-Z0-9._-]{0,249}\.lock$/u.test(request.name) ||
      request.name.startsWith("..") ||
      typeof request.identity !== "string" ||
      !/^[a-zA-Z0-9][a-zA-Z0-9:._-]{0,255}$/u.test(request.identity)
    )
      return null;
    return path.join(request.directory, request.name);
  } catch {
    return null;
  }
}

/** 一回の実体観測で通常Directoryとその正規Pathを確認する。観測不能は不成立。 */
function observeDirectory(directory: string): fs.BigIntStats | null {
  try {
    const stat = fs.lstatSync(directory, { bigint: true });
    return stat.isDirectory() &&
      !stat.isSymbolicLink() &&
      fs.realpathSync.native(directory) === directory
      ? stat
      : null;
  } catch {
    return null;
  }
}

const lockSchema = "crdd-lock/v1";
const writerUuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;

function encodeLockRecord(
  identity: string,
  { processId, processIdentity }: LockReference["owner"],
  generation: string,
) {
  return Buffer.from(
    `${JSON.stringify({ schema: lockSchema, identity, owner: { processId, processIdentity }, generation })}\n`,
  );
}

/** 記録の実体と世代だけを観測し、取得・回収の権限は発行しない。 */
export function observeLockGeneration(
  request: LockRequest,
  expected?: Readonly<{ generation: string; file: string; directory: string }>,
):
  | Readonly<{
      status: "present";
      generation: string;
      owner?: LockReference["owner"];
    }>
  | Readonly<{ status: "missing" | "unconfirmed" }> {
  const unknown = { status: "unconfirmed" } as const;
  const target = targetPath(request);
  if (!target) return unknown;
  const directory = observeDirectory(request.directory);
  if (
    !directory ||
    (expected && `${directory.dev}:${directory.ino}` !== expected.directory)
  )
    return unknown;
  const directoryIsCurrent = () => {
    const current = observeDirectory(request.directory);
    return current?.dev === directory.dev && current.ino === directory.ino;
  };
  try {
    let before: fs.BigIntStats;
    try {
      before = fs.lstatSync(target, { bigint: true });
    } catch (error) {
      return error instanceof Error &&
        "code" in error &&
        error.code === "ENOENT" &&
        directoryIsCurrent()
        ? { status: "missing" }
        : unknown;
    }
    const matches = (stat: fs.BigIntStats) =>
      stat.isFile() &&
      stat.nlink === 1n &&
      stat.dev === before.dev &&
      stat.ino === before.ino &&
      stat.size === before.size &&
      stat.ctimeNs === before.ctimeNs;
    if (
      !matches(before) ||
      before.size <= 0n ||
      before.size > RECORD_LIMIT_BYTES
    )
      return unknown;
    const descriptor = fs.openSync(target, "r");
    try {
      if (!matches(fs.fstatSync(descriptor, { bigint: true }))) return unknown;
      const bytes = Buffer.alloc(Number(before.size));
      for (let offset = 0; offset < bytes.length; ) {
        const count = fs.readSync(
          descriptor,
          bytes,
          offset,
          bytes.length - offset,
          offset,
        );
        if (count === 0) return unknown;
        offset += count;
      }
      const { schema, identity, owner, generation } = JSON.parse(
        new TextDecoder("utf-8", { fatal: true }).decode(bytes),
      );
      if (
        schema !== lockSchema ||
        identity !== request.identity ||
        !Number.isSafeInteger(owner?.processId) ||
        owner.processId <= 0 ||
        typeof owner.processIdentity !== "string" ||
        !writerUuid.test(owner.processIdentity) ||
        typeof generation !== "string" ||
        !writerUuid.test(generation) ||
        (expected?.generation === generation &&
          `${before.dev}:${before.ino}` !== expected.file) ||
        !bytes.equals(encodeLockRecord(identity, owner, generation)) ||
        !matches(fs.lstatSync(target, { bigint: true })) ||
        !directoryIsCurrent()
      )
        return unknown;
      return { status: "present", generation, ...(expected && { owner }) };
    } finally {
      fs.closeSync(descriptor);
    }
  } catch {
    return unknown;
  }
}

/**
 * 上位の回収Intentと短期排他の内側で、元の取得だけを除く。
 * @precondition 上位が同じ札の通常解放と回収を同じ短期排他で直列化し、元の処置を確定済みであること。
 * @trace ARCH-000008
 * @boundary 自身は生死・資源終了・回収の許可を判断しない。
 */
export function releaseRetainedLockGeneration(
  request: LockRequest,
  generation: string,
  fileIdentity: string,
  directoryIdentity: string,
  ownsRecovery: () => boolean,
): "released" | "unconfirmed" {
  const target = targetPath(request);
  if (!target) return "unconfirmed";
  const matches = () => {
    const directory = observeDirectory(request.directory);
    const file = fs.lstatSync(target, { bigint: true });
    return (
      directory &&
      `${directory.dev}:${directory.ino}` === directoryIdentity &&
      file.isFile() &&
      !file.isSymbolicLink() &&
      file.nlink === 1n &&
      `${file.dev}:${file.ino}` === fileIdentity
    );
  };
  try {
    if (!ownsRecovery() || !matches()) return "unconfirmed";
    const expected = {
      generation,
      file: fileIdentity,
      directory: directoryIdentity,
    };
    const observed = observeLockGeneration(request, expected);
    if (
      observed.status !== "present" ||
      observed.generation !== generation ||
      !ownsRecovery() ||
      !matches()
    )
      return "unconfirmed";
    fs.unlinkSync(target);
    // 解放直後に別の正当な取得が入っても、元の取得が残ったとはみなさない。
    const remaining = observeLockGeneration(request, expected);
    return ownsRecovery() &&
      (remaining.status === "missing" ||
        (remaining.status === "present" && remaining.generation !== generation))
      ? "released"
      : "unconfirmed";
  } catch {
    return "unconfirmed";
  }
}

/**
 * wxで一度取得する。EEXIST・不明は拒否し、残存を自動回復しない。
 * @effect 新しいLock Fileだけを作成し、descriptorを保持する。
 * @concurrency 全Callerと清掃・Recoveryが同じ協調プロトコルを守ることが前提。
 */
export function acquireLock(
  request: LockRequest,
  expectedDirectory?: LockReference["directoryIdentity"],
): LockResult {
  // 呼出し後に利用側が入力Objectを書き換えても同じ対象を扱う。
  request = Object.freeze({
    directory: request?.directory,
    name: request?.name,
    identity: request?.identity,
  });
  const target = targetPath(request);
  const directoryStat =
    target === null ? null : observeDirectory(request.directory);
  if (
    target === null ||
    directoryStat === null ||
    (expectedDirectory &&
      (directoryStat.dev.toString() !== expectedDirectory.device ||
        directoryStat.ino.toString() !== expectedDirectory.inode))
  )
    return Object.freeze({
      status: "blocked",
      reason: "lock_input_invalid",
      reference: null,
      cleanupConfirmed: true,
      descriptorClosed: true,
    });
  const generation = randomUUID();
  const directoryIdentity = Object.freeze({
    device: directoryStat.dev.toString(),
    inode: directoryStat.ino.toString(),
  });
  const owner = Object.freeze({
    processId: process.pid,
    processIdentity: PROCESS_IDENTITY,
  });
  const record = encodeLockRecord(request.identity, owner, generation);
  const observedRecord = Buffer.alloc(record.length);
  let descriptor: number;
  try {
    descriptor = fs.openSync(target, "wx+", 0o600);
  } catch (error) {
    return Object.freeze({
      status: "blocked",
      reason:
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "EEXIST"
          ? "lock_exists"
          : "lock_observation_unknown",
      reference: null,
      cleanupConfirmed: Boolean(
        error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === "EEXIST",
      ),
      descriptorClosed: true,
    });
  }
  let reference: LockReference = Object.freeze({
    ...request,
    owner,
    generation,
    directoryIdentity,
    fileIdentity: null,
  });
  try {
    const stat = fs.fstatSync(descriptor, { bigint: true });
    reference = Object.freeze({
      ...reference,
      fileIdentity: Object.freeze({
        device: stat.dev.toString(),
        inode: stat.ino.toString(),
      }),
    });
    if (!matchesFile(stat, reference))
      throw Error("lock_file_identity_invalid");
    fs.writeFileSync(descriptor, record);
    fs.fsyncSync(descriptor);
  } catch {
    let descriptorClosed = false;
    try {
      fs.closeSync(descriptor);
      descriptorClosed = true;
    } catch {
      /* Fileと終了不明を保全する。 */
    }
    return Object.freeze({
      status: "blocked",
      reason: "lock_initialization_failed",
      reference,
      cleanupConfirmed: false,
      descriptorClosed,
    });
  }
  let released = false;
  let descriptorOpen = true;
  const matchesRecordFile = (stat: fs.BigIntStats): boolean =>
    matchesFile(stat, reference) &&
    stat.size === BigInt(record.length) &&
    stat.size <= BigInt(RECORD_LIMIT_BYTES);
  const matchesDirectory = (): boolean => {
    const directory = observeDirectory(request.directory);
    return (
      directory !== null &&
      directory.dev.toString() === directoryIdentity.device &&
      directory.ino.toString() === directoryIdentity.inode
    );
  };
  const assertLive = (): boolean => {
    try {
      if (released || !descriptorOpen || !matchesDirectory()) return false;
      const held = fs.fstatSync(descriptor, { bigint: true });
      if (
        !matchesRecordFile(held) ||
        !matchesRecordFile(fs.lstatSync(target, { bigint: true }))
      )
        return false;
      // 同じ実体を確認した後、取得済みdescriptorで元bytesまで照合する。
      for (let offset = 0; offset < record.length; ) {
        const length = fs.readSync(
          descriptor,
          observedRecord,
          offset,
          record.length - offset,
          offset,
        );
        if (length === 0) return false;
        offset += length;
      }
      return observedRecord.equals(record);
    } catch {
      return false;
    }
  };
  const lock: Lock = Object.freeze({
    reference,
    assertLive,
    release(retainFile = false) {
      if (released) return false;
      const matched = assertLive();
      released = true;
      try {
        fs.closeSync(descriptor);
        descriptorOpen = false;
      } catch {
        return false;
      }
      try {
        // close中の変化も見落とさないように、解放直前だけPathで本文まで再照合する。
        if (
          !matched ||
          !matchesDirectory() ||
          !matchesRecordFile(fs.lstatSync(target, { bigint: true })) ||
          !fs.readFileSync(target).equals(record)
        )
          return false;
        if (retainFile) return true;
        // 正規Callerは保持中に置換しない。非協調の最終照合後置換は保証対象外。
        fs.rmSync(target);
        try {
          const current = fs.lstatSync(target, { bigint: true });
          // 解放直後の正当な次Ownerは削除せず、元Fileの残存と区別する。
          return (
            !matchesFile(current, reference) ||
            !fs.readFileSync(target).equals(record)
          );
        } catch (error) {
          return Boolean(
            error &&
              typeof error === "object" &&
              "code" in error &&
              error.code === "ENOENT",
          );
        }
      } catch {
        return false;
      }
    },
  });
  if (!assertLive()) {
    // 初期化直後の不一致でも不明なPathを削除しない。
    released = true;
    try {
      fs.closeSync(descriptor);
      descriptorOpen = false;
    } catch {
      /* 終了不明を返す。 */
    }
    return Object.freeze({
      status: "blocked",
      reason: "lock_initialization_failed",
      reference,
      cleanupConfirmed: false,
      descriptorClosed: !descriptorOpen,
    });
  }
  return Object.freeze({ status: "acquired", lock });
}
