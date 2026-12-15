/**
 * 確認済みRepository Rootの内側だけを、リンクを辿らずに読む。
 *
 * @packageDocumentation
 * @responsibility Root配下の通常File・Directoryだけを観測し、途中・末尾のリンク（junctionを含む）と範囲外を拒否する。
 * @trace ARCH-000008
 * @boundary FilesystemとProcess内Domain処理の境界。Rootの検証は呼出し側（create-observer）が行う。
 */
import fs from "node:fs";
import path from "node:path";

import type {
  RepositoryDirectoryObservation,
  RepositoryFileObservation,
  RepositoryObservationPort,
} from "./types.ts";

const noFollow = "O_NOFOLLOW" in fs.constants ? fs.constants.O_NOFOLLOW : 0;

/**
 * targetがrootと同じか、その配下かを判定する。
 * @trace ARCH-000008
 * @input root・target: 同じ流儀の絶対Path。
 * @returns 配下ならtrue。Pathの文字列だけで判定し、Filesystemを観測しない。
 */
export function isContained(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return (
    relative === "" ||
    (relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative))
  );
}

/** 正規化済みの相対Path（`/`区切り、空・`.`・`..`・絶対・ドライブ指定なし）を区切りへ分ける。 */
function splitRelativePath(relativePath: string): readonly string[] | null {
  if (
    relativePath.length === 0 ||
    relativePath.includes("\\") ||
    path.posix.isAbsolute(relativePath) ||
    path.win32.isAbsolute(relativePath) ||
    /^[A-Za-z]:/u.test(relativePath)
  )
    return null;
  const segments = relativePath.split("/");
  return segments.every(
    (segment) => segment.length > 0 && segment !== "." && segment !== "..",
  )
    ? segments
    : null;
}

function entryKind(entry: fs.Dirent) {
  if (entry.isSymbolicLink()) return "symbolic-link" as const;
  if (entry.isDirectory()) return "directory" as const;
  if (entry.isFile()) return "file" as const;
  return "other" as const;
}

type Failure = Readonly<{
  status: "invalid" | "unobservable";
  repositoryRelativePath: string;
  reason: string;
}>;

/**
 * 区切りごとにlstatし、リンク・中間の非Directory・末尾の種別違いを拒否する。
 * @returns 末尾のPathとlstat結果、または失敗。
 */
function resolveSegments(
  root: string,
  repositoryRelativePath: string,
  expected: "file" | "directory",
): Readonly<{ targetPath: string; metadata: fs.Stats }> | Failure {
  const invalid = (reason: string): Failure => ({
    status: "invalid",
    repositoryRelativePath,
    reason,
  });
  const segments = splitRelativePath(repositoryRelativePath);
  if (!segments)
    return invalid("repository path must be one normalized relative path");
  let targetPath = root;
  let metadata: fs.Stats | null = null;
  for (const [index, segment] of segments.entries()) {
    targetPath = path.join(targetPath, segment);
    metadata = fs.lstatSync(targetPath);
    if (metadata.isSymbolicLink())
      return invalid("a symbolic link or junction is present in the path");
    if (index < segments.length - 1 && !metadata.isDirectory())
      return invalid("an intermediate segment is not a directory");
  }
  if (!metadata) return invalid("repository path is empty");
  if (expected === "file" && !metadata.isFile())
    return invalid("the target is not a regular file");
  if (expected === "directory" && !metadata.isDirectory())
    return invalid("the target is not a regular directory");
  return { targetPath, metadata };
}

/** 開いたFileの実体と、読取り中の変化を比べるための値。 */
function sameContentIdentity(left: fs.Stats, right: fs.Stats) {
  return (
    left.dev === right.dev &&
    left.ino === right.ino &&
    left.size === right.size &&
    left.mtimeMs === right.mtimeMs
  );
}

/**
 * 確定したlstatと同じ通常Fileを、末尾のリンクを辿らずに開いて読む。
 * @returns 読んだ本文、またはlstatと別の実体（replaced）・読取り中の変化（changed）。
 */
function readRegularFile(
  targetPath: string,
  expected: fs.Stats,
):
  | Readonly<{ status: "read"; source: string }>
  | Readonly<{ status: "replaced" | "changed" }> {
  const descriptor = fs.openSync(targetPath, fs.constants.O_RDONLY | noFollow);
  try {
    const opened = fs.fstatSync(descriptor);
    // lstatの後に差し替えられた別のFile・リンク先は読まない。
    if (
      !opened.isFile() ||
      opened.dev !== expected.dev ||
      opened.ino !== expected.ino
    )
      return { status: "replaced" };
    const source = fs.readFileSync(descriptor, "utf8");
    return sameContentIdentity(opened, fs.fstatSync(descriptor))
      ? { status: "read", source }
      : { status: "changed" };
  } finally {
    fs.closeSync(descriptor);
  }
}

/**
 * 確認済みのRepository Rootから観測操作を構築する。
 * @trace ARCH-000008
 * @input root: 呼出し側が実Path・非リンク・Directoryであることを確認した絶対Root。
 * @returns 呼出しごとにFilesystemを読む観測操作。
 * @failure 入力Pathの不正・リンク・種別違い・差替えはinvalid、読取り中の変化・読取り失敗は観測不能。例外を成功へ変えない。
 * @security Root配下の通常File・Directory以外を読まない。
 */
export function createFilesystemRepositoryObservationPortFromRoot(
  root: string,
): RepositoryObservationPort {
  return {
    observeFile(repositoryRelativePath): RepositoryFileObservation {
      try {
        const resolved = resolveSegments(root, repositoryRelativePath, "file");
        if ("status" in resolved) return resolved;
        const read = readRegularFile(resolved.targetPath, resolved.metadata);
        if (read.status === "replaced")
          return {
            status: "invalid",
            repositoryRelativePath,
            reason: "the opened file is not the observed regular file",
          };
        if (read.status !== "read")
          return {
            status: "unobservable",
            repositoryRelativePath,
            reason: "the opened file changed while it was read",
          };
        return {
          status: "resolved",
          repositoryRelativePath,
          targetPath: resolved.targetPath,
          source: read.source,
        };
      } catch {
        return {
          status: "unobservable",
          repositoryRelativePath,
          reason: "the path could not be observed as one regular file",
        };
      }
    },
    observeDirectory(repositoryRelativePath): RepositoryDirectoryObservation {
      try {
        const resolved = resolveSegments(
          root,
          repositoryRelativePath,
          "directory",
        );
        if ("status" in resolved) return resolved;
        const entries = fs
          .readdirSync(resolved.targetPath, { withFileTypes: true })
          .map((entry) => ({ name: entry.name, kind: entryKind(entry) }))
          .sort((left, right) => left.name.localeCompare(right.name, "en"));
        return {
          status: "resolved",
          repositoryRelativePath,
          targetPath: resolved.targetPath,
          entries,
        };
      } catch {
        return {
          status: "unobservable",
          repositoryRelativePath,
          reason: "the path could not be observed as one directory",
        };
      }
    },
  };
}
