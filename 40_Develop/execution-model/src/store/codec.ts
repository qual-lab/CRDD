/**
 * 分割保存の形式と、確定ファイルの読取り・出版を所有する。
 * @responsibility 実体照合、正規JSON、バイト比較と原子的な置換の結果を扱う。
 * @trace ARCH-000008
 * @boundary パッケージ内部。保存先、ロック取得、認可とレコード固有の判定は呼出し側が所有する。
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import type { RecordVersion } from "../store/value.ts";
import type { PublicationState } from "./outcome.ts";

export function absent(file: string) {
  try {
    fs.lstatSync(file);
    return false;
  } catch (error) {
    if (isMissing(error)) return true;
    throw error;
  }
}

function isMissing(error: unknown) {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

function readBytes(
  file: string,
  captureIdentity?: (identity: string) => void,
  links: 1n | 2n = 1n,
) {
  const before = fs.lstatSync(file, { bigint: true });
  if (
    !before.isFile() ||
    before.nlink !== links ||
    fs.realpathSync.native(file) !== file
  )
    throw new Error("work_record_unconfirmed");
  const descriptor = fs.openSync(file, "r");
  try {
    const opened = fs.fstatSync(descriptor, { bigint: true });
    if (
      opened.dev !== before.dev ||
      opened.ino !== before.ino ||
      opened.nlink !== links ||
      !opened.isFile()
    )
      throw new Error("work_record_unconfirmed");
    const bytes = Buffer.alloc(Number(opened.size));
    let offset = 0;
    while (offset < bytes.length) {
      const count = fs.readSync(
        descriptor,
        bytes,
        offset,
        bytes.length - offset,
        offset,
      );
      if (count === 0) throw new Error("work_record_unconfirmed");
      offset += count;
    }
    const after = fs.lstatSync(file, { bigint: true });
    if (
      after.dev !== opened.dev ||
      after.ino !== opened.ino ||
      after.mtimeNs !== opened.mtimeNs ||
      after.size !== opened.size ||
      after.nlink !== links
    )
      throw new Error("work_record_unconfirmed");
    captureIdentity?.(workIdentity(opened));
    return bytes;
  } finally {
    fs.closeSync(descriptor);
  }
}

function workIdentity(value: fs.BigIntStats) {
  return `${value.dev}:${value.ino}:${value.birthtimeNs}`;
}

export function workFileIdentity(file: string, links: 1n | 2n = 1n) {
  return workIdentity(workFileStat(file, links));
}

function workFileStat(file: string, links: 1n | 2n = 1n) {
  const value = fs.lstatSync(file, { bigint: true });
  if (
    !value.isFile() ||
    value.nlink !== links ||
    fs.realpathSync.native(file) !== file
  )
    throw Error("work_record_unconfirmed");
  return value;
}

export function sameWorkFile(
  file: string,
  identity: string,
  bytes: Buffer,
  afterRead?: () => boolean,
) {
  const check = captureWorkFileCheck(file, identity, bytes);
  return !!check && (!afterRead || (afterRead() && check()));
}

/** 本文の照合を済ませ、後続の公開判断を同じ版の属性で囲めるようにする。 */
export function captureWorkFileCheck(
  file: string,
  identity: string,
  bytes: Buffer,
) {
  const before = workFileStat(file);
  if (workIdentity(before) !== identity || !readBytes(file).equals(bytes))
    return;
  // 読取りを閉じた時点で、同じ実体への同じ長さの書換えも確認する。
  const after = workFileStat(file);
  const matches = (observed: fs.BigIntStats) =>
    workIdentity(observed) === identity &&
    before.size === observed.size &&
    before.mtimeNs === observed.mtimeNs &&
    before.ctimeNs === observed.ctimeNs;
  if (matches(after)) return () => matches(workFileStat(file));
}

export function encodeRecord(value: unknown) {
  return Buffer.from(`${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function decodeRecord(bytes: Buffer): unknown {
  const value: unknown = JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(bytes),
  );
  // Writerと同じ表現だけを受け付け、重複キーを最後の値に縮約しない。
  if (!encodeRecord(value).equals(bytes))
    throw new Error("work_record_ambiguous");
  return value;
}

function observeWorkFile(file: string) {
  let identity: string | undefined;
  const bytes = readBytes(file, (value) => {
    identity = value;
  });
  if (identity === undefined) throw Error("work_record_unconfirmed");
  return { bytes, identity };
}

export function readWorkRecord(
  file: string,
  links: 1n | 2n = 1n,
  captureIdentity?: (identity: string) => void,
) {
  const bytes = readBytes(file, captureIdentity, links);
  return { bytes, value: decodeRecord(bytes) };
}

/** 後続の置換と照合する場合は、読んだ実体も同時に捕捉する。 */
export function readWorkRecordWithIdentity(file: string) {
  const observed = observeWorkFile(file);
  return { ...observed, value: decodeRecord(observed.bytes) };
}

/** 確定版のない状態と途中版を区別し、I/O異常を不存在としない。 @trace ARCH-000008 */
export function readSettledWorkRecord(
  file: string,
  confirmMissing?: () => boolean,
) {
  const pending = `${file}.pending`;
  if (!absent(pending)) return { status: "unconfirmed" } as const;
  if (absent(file))
    return (confirmMissing?.() ?? true) && absent(pending) && absent(file)
      ? ({ status: "missing" } as const)
      : ({ status: "unconfirmed" } as const);
  const record = readWorkRecord(file);
  return absent(pending)
    ? ({ status: "recorded", ...record } as const)
    : ({ status: "unconfirmed" } as const);
}

export function recordVersion(revision: number, bytes: Buffer): RecordVersion {
  return Object.freeze({
    revision,
    payloadSha256: createHash("sha256").update(bytes).digest("hex"),
  });
}

export function publish(
  file: string,
  before: Buffer | null,
  next: unknown,
  check: () => boolean,
  beforeWrite?: (bytes: Buffer) => void,
  captureIdentity?: (identity: string) => void,
) {
  const pending = `${file}.pending`;
  const bytes = encodeRecord(next);
  const matches = (capture?: (identity: string) => void) =>
    before === null ? absent(file) : readBytes(file, capture).equals(before);
  if (!check() || !matches()) throw new Error("work_publication_unconfirmed");
  beforeWrite?.(bytes);
  const descriptor = fs.openSync(pending, "wx");
  try {
    fs.writeFileSync(descriptor, bytes);
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
  const canRetry = process.platform === "win32" && before !== null;
  let currentIdentity: string | undefined;
  let pendingIdentity: string | undefined;
  if (
    !check() ||
    !matches(
      canRetry
        ? (identity) => {
            currentIdentity = identity;
          }
        : undefined,
    ) ||
    !readBytes(
      pending,
      canRetry || captureIdentity
        ? (identity) => {
            pendingIdentity = identity;
          }
        : undefined,
    ).equals(bytes)
  )
    throw new Error("work_publication_unconfirmed");
  // Windowsでは同名へのrenameで作成時刻が変わり得る。実体を開いたまま前後を照合する。
  const source = captureIdentity ? fs.openSync(pending, "r") : undefined;
  try {
    if (
      source !== undefined &&
      (workIdentity(fs.fstatSync(source, { bigint: true })) !==
        pendingIdentity ||
        workFileIdentity(pending) !== pendingIdentity ||
        !check())
    )
      throw Error("work_publication_unconfirmed");
    try {
      fs.renameSync(pending, file);
    } catch (error) {
      // Windowsでは読取り中の置換先がEPERMを返す。Effectや途中版の作成はやり直さない。
      if (
        !canRetry ||
        !(error instanceof Error) ||
        !("code" in error) ||
        error.code !== "EPERM" ||
        currentIdentity === undefined ||
        pendingIdentity === undefined ||
        !check() ||
        !sameWorkFile(file, currentIdentity, before) ||
        !sameWorkFile(pending, pendingIdentity, bytes) ||
        !check()
      )
        throw error;
      fs.renameSync(pending, file);
    }
    if (!check()) throw new Error("work_publication_unconfirmed");
    let committedIdentity: string | undefined;
    const committed = readBytes(
      file,
      captureIdentity
        ? (identity) => {
            committedIdentity = identity;
          }
        : undefined,
    );
    if (!committed.equals(bytes))
      throw new Error("work_publication_unconfirmed");
    if (source !== undefined && captureIdentity) {
      const moved = fs.fstatSync(source, { bigint: true });
      const finalIdentity = workIdentity(moved);
      if (
        !moved.isFile() ||
        moved.nlink !== 1n ||
        committedIdentity !== finalIdentity ||
        workFileIdentity(file) !== finalIdentity ||
        !check()
      )
        throw Error("work_publication_unconfirmed");
      captureIdentity(finalIdentity);
    }
    return committed;
  } finally {
    if (source !== undefined) fs.closeSync(source);
  }
}

type WorkPublicationFiles = Readonly<{
  before: string | null;
  pending: string;
}>;

/** 同じ書込みと完全に一致する途中版だけを、既存の排他内で確定する。 */
export function finishMatchingWorkPublication(
  file: string,
  before: Buffer | null,
  next: unknown,
  check: () => boolean,
  beforeRename: () => void,
  observed?: WorkPublicationFiles,
  candidate = `${file}.pending`,
) {
  const pending = candidate;
  const expected = encodeRecord(next);
  const identity = observed?.pending ?? workFileIdentity(pending);
  const matchesFile = (
    name: string,
    bytes: Buffer,
    expectedIdentity: string | null,
  ) => {
    const read = observeWorkFile(name);
    return read.identity === expectedIdentity && read.bytes.equals(bytes);
  };
  const matchesInputs = () =>
    (before === null
      ? (!observed || observed.before === null) && absent(file)
      : observed
        ? matchesFile(file, before, observed.before)
        : readBytes(file).equals(before)) &&
    (observed
      ? matchesFile(pending, expected, identity)
      : sameWorkFile(pending, identity, expected));
  if (!check() || !matchesInputs()) throw Error("work_publication_unconfirmed");

  const commit = (source?: number) => {
    if (!check() || !matchesInputs() || (observed && !check()))
      throw Error("work_publication_unconfirmed");
    beforeRename();
    fs.renameSync(pending, file);
    if (!check()) throw Error("work_publication_unconfirmed");
    if (source === undefined) {
      if (!readBytes(file).equals(expected))
        throw Error("work_publication_unconfirmed");
      return;
    }
    const committed = observeWorkFile(file);
    // Windowsのrename自身は作成時刻を変え得るため、保持中のFDの現時点値で照合する。
    const moved = fs.fstatSync(source, { bigint: true });
    if (
      !moved.isFile() ||
      moved.nlink !== 1n ||
      committed.identity !== workIdentity(moved) ||
      !committed.bytes.equals(expected) ||
      !check() ||
      workFileIdentity(file) !== committed.identity ||
      !absent(pending)
    )
      throw Error("work_publication_unconfirmed");
  };
  const descriptor = fs.openSync(pending, "r+");
  try {
    if (workIdentity(fs.fstatSync(descriptor, { bigint: true })) !== identity)
      throw Error("work_publication_unconfirmed");
    fs.fsyncSync(descriptor);
    if (observed) return commit(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
  commit();
}

/** 保存の試行を記録し、置換後の照合まで成功した場合だけ確定に進める。 @trace ARCH-000008 */
export function trackWorkPublication() {
  let state: PublicationState = "not_issued";
  return {
    get state(): PublicationState {
      return state;
    },
    write(
      file: string,
      before: Buffer | null,
      next: unknown,
      check: () => boolean,
      beforeWrite?: (bytes: Buffer) => void,
    ) {
      const committed = publish(file, before, next, check, (bytes) => {
        beforeWrite?.(bytes);
        state = "unconfirmed";
      });
      state = "confirmed";
      return committed;
    },
    finish(
      file: string,
      before: Buffer | null,
      next: unknown,
      check: () => boolean,
      options?: Readonly<{
        observed?: WorkPublicationFiles;
        beforeRename?: () => void;
      }>,
    ) {
      finishMatchingWorkPublication(
        file,
        before,
        next,
        check,
        () => {
          options?.beforeRename?.();
          state = "unconfirmed";
        },
        options?.observed,
      );
      state = "confirmed";
      return encodeRecord(next);
    },
    remove(file: string, before: Buffer, check: () => boolean) {
      let identity: string | undefined;
      const bytes = readBytes(file, (current) => {
        identity = current;
      });
      if (
        !identity ||
        !bytes.equals(before) ||
        !check() ||
        !sameWorkFile(file, identity, before)
      )
        throw Error("work_publication_unconfirmed");
      state = "unconfirmed";
      fs.unlinkSync(file);
      if (!check() || !absent(file))
        throw Error("work_publication_unconfirmed");
      state = "confirmed";
    },
  };
}
