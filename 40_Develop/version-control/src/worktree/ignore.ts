/**
 * 選択Worktreeの管理された .gitignore を読む・更新する。
 * @responsibility 区画、Gitの判定、同じFileへの原子的な更新を扱う。
 * @trace ARCH-000009
 * @boundary 認可とWorkspace実行枠は上位が所有する。
 */
import fs from "node:fs";
import path from "node:path";
import { executeGit } from "../git/execute.ts";
import {
  type EntitySnapshot,
  identity,
  isEnoent,
  readStableFileBytes,
  verifyEntitySnapshot,
  verifySnapshot,
} from "../repository/layout.ts";
import {
  observeVerifiedRepositoryLayout,
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "../repository/location.ts";
import { observeWorkspaceGitTarget } from "../repository/worktree-target.ts";

const userStart = "# ---- user ----";
const userEnd = "# ---- end user ----";
const standardStart =
  "# ---- CRDD standard (managed by CRDD; do not edit) ----";
const standardEnd = "# ---- end CRDD standard ----";
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export type WorkspaceIgnoreRequest =
  | Readonly<{ kind: "list" }>
  | Readonly<{ kind: "check"; path: string }>
  | Readonly<{ kind: "add" | "remove"; pattern: string }>;

type IgnoreMatch = Readonly<{
  pattern: string;
  section: "user" | "standard" | null;
  line: number;
}>;

export type WorkspaceIgnoreResult =
  | Readonly<{ status: "available"; patterns: readonly string[] }>
  | Readonly<{
      status: "available";
      path: string;
      ignored: boolean;
      match: IgnoreMatch | null;
      blockedByParent: string | null;
    }>
  | Readonly<{ status: "completed"; changed: boolean }>
  | Readonly<{
      status: "blocked";
      reason:
        | "workspace_ignore_invalid_input"
        | "workspace_ignore_unmanaged"
        | "workspace_ignore_protected_path"
        | "workspace_ignore_secret_detected"
        | "lock_contended"
        | "workspace_ignore_not_authorized";
    }>
  | Readonly<{ status: "unknown"; reason: "workspace_ignore_unconfirmed" }>;

const unmanaged = {
  status: "blocked",
  reason: "workspace_ignore_unmanaged",
} as const;
const unknown = {
  status: "unknown",
  reason: "workspace_ignore_unconfirmed",
} as const;
const invalid = {
  status: "blocked",
  reason: "workspace_ignore_invalid_input",
} as const;
const unauthorized = {
  status: "blocked",
  reason: "workspace_ignore_not_authorized",
} as const;

function lineValue(line: string) {
  return line.replace(/\r?\n$/u, "");
}

function readSections(text: string) {
  if (/\r(?!\n)/u.test(text)) return null;
  const lines = text.split(/(?<=\n)/u);
  const values = lines.map(lineValue);
  const markers = [userStart, userEnd, standardStart, standardEnd];
  const indexes = markers.map((marker) => values.indexOf(marker));
  if (
    indexes.some(
      (index, i) =>
        index < 0 || values.lastIndexOf(markers[i] as string) !== index,
    )
  )
    return null;
  const [first = -1, last = -1, standardFirst = -1, standardLast = -1] =
    indexes;
  if (
    first >= last ||
    last >= standardFirst ||
    standardFirst >= standardLast ||
    [
      ...values.slice(0, first),
      ...values.slice(last + 1, standardFirst),
      ...values.slice(standardLast + 1),
    ].some((line) => line.trim() !== "")
  )
    return null;
  return { lines, first, last, standardFirst, standardLast };
}

function isPattern(pattern: string) {
  return (
    pattern.length <= 4096 &&
    pattern.trim() !== "" &&
    !pattern.startsWith("#") &&
    !/[\u0000-\u001f\u007f]/u.test(pattern)
  );
}

function protectsInternalPaths(pattern: string) {
  if (!pattern.startsWith("!")) return true;
  const path = pattern.slice(1);
  // 非固定の先頭要素や場所を限定しない否定行は、内部領域に当たらないと確認できない。
  const first = /^\/?([A-Za-z0-9._-]+)(?:\/|$)/u.exec(path)?.[1];
  return (
    first !== undefined &&
    (path.startsWith("/") || path.replace(/\/$/u, "").includes("/")) &&
    !/^\.(?:\.?|crdd|git)$/iu.test(first) &&
    !first.endsWith(".")
  );
}

function isIgnorePath(path: string) {
  return (
    path.length <= 4096 &&
    !/^(?:[:/]|[A-Za-z]:)/u.test(path) &&
    !/[\\\u0000-\u001f\u007f]/u.test(path) &&
    path
      .split("/")
      .every((part) => part !== "" && part !== "." && part !== "..")
  );
}

function readIgnoreFile(file: string) {
  try {
    const observed = fs.lstatSync(file);
    if (!observed.isFile() || observed.nlink !== 1) return null;
  } catch (error) {
    if (isEnoent(error)) return null;
    throw error;
  }
  const content = readStableFileBytes(file, [], true);
  if (fs.lstatSync(file).nlink !== 1) return null;
  return {
    ...content,
    sections: readSections(utf8.decode(content.value)),
  };
}

function checkPath(
  directory: string,
  gitDirectory: string,
  selectedPath: string,
  sections: NonNullable<ReturnType<typeof readSections>>,
): WorkspaceIgnoreResult {
  const segments = selectedPath.split("/");
  const paths = segments.map((_, i) => segments.slice(0, i + 1).join("/"));
  const read = executeGit(
    directory,
    [
      "check-ignore",
      "--no-index",
      "--verbose",
      "--non-matching",
      "-z",
      "--stdin",
    ],
    {
      gitDirectory,
      input: Buffer.from(`${paths.join("\0")}\0`, "utf8"),
    },
  );
  if (read.error || read.signal || (read.status !== 0 && read.status !== 1))
    return unknown;
  const output = utf8.decode(read.stdout);
  if (!output.endsWith("\0")) return unknown;
  const fields = output.slice(0, -1).split("\0");
  if (fields.length !== paths.length * 4) return unknown;
  let match: IgnoreMatch | null = null;
  let blockedByParent: string | null = null;
  for (const [i, target] of paths.entries()) {
    const [source, number, pattern, observed] = fields.slice(i * 4, i * 4 + 4);
    if (
      observed !== target ||
      source === undefined ||
      number === undefined ||
      pattern === undefined
    )
      return unknown;
    if (source === "" && number === "" && pattern === "") continue;
    const line = Number(number);
    if (
      !source ||
      !pattern ||
      !/^[1-9][0-9]*$/u.test(number) ||
      !Number.isSafeInteger(line)
    )
      return unknown;
    if (target !== selectedPath) {
      if (blockedByParent === null && !pattern.startsWith("!"))
        blockedByParent = target;
      continue;
    }
    const index = line - 1;
    const section =
      source === ".gitignore"
        ? index > sections.first && index < sections.last
          ? "user"
          : index > sections.standardFirst && index < sections.standardLast
            ? "standard"
            : null
        : null;
    match = { pattern, section, line };
  }
  return {
    status: "available",
    path: selectedPath,
    ignored:
      blockedByParent !== null ||
      (match !== null && !match.pattern.startsWith("!")),
    match,
    blockedByParent,
  };
}

/** 許可済みの利用者区画だけを編集し、既存の標準区画はバイト単位で残す。 */
export function accessWorkspaceIgnore(
  repository: Repository,
  workspaceId: string,
  request: WorkspaceIgnoreRequest,
  authorized: () => boolean,
): WorkspaceIgnoreResult {
  if (request.kind === "check" && !isIgnorePath(request.path)) return invalid;
  if (request.kind === "add" || request.kind === "remove") {
    if (!isPattern(request.pattern)) return invalid;
    if (request.kind === "add" && !protectsInternalPaths(request.pattern))
      return { status: "blocked", reason: "workspace_ignore_protected_path" };
  }
  let temporary: EntitySnapshot | undefined;
  let result: WorkspaceIgnoreResult = unknown;
  try {
    result = ((): WorkspaceIgnoreResult => {
      if (!authorized()) return unauthorized;
      const local = observeVerifiedRepositoryLayout(repository);
      if (!local) return unknown;
      const linked =
        workspaceId === "direct"
          ? null
          : observeWorkspaceGitTarget(repository, workspaceId);
      const directory = linked?.directory ?? local.root;
      const file = path.join(directory, ".gitignore");
      const confirm = () => {
        linked?.check();
        return (
          resolveVerifiedRepositoryRoot(repository) === local.root &&
          authorized()
        );
      };
      const captured = readIgnoreFile(file);
      const sections = captured?.sections;
      if (!captured || !sections) return unmanaged;
      if (request.kind === "check") {
        const outcome = checkPath(
          directory,
          linked?.gitDirectory ?? local.layout.gitDirectory.realPath,
          request.path,
          sections,
        );
        verifySnapshot(captured.snapshot);
        return confirm() ? outcome : unauthorized;
      }
      const { lines, first, last } = sections;
      const original = lines.slice(first + 1, last);
      if (request.kind === "list") {
        return confirm()
          ? {
              status: "available",
              patterns: original.map(lineValue).filter(isPattern),
            }
          : unauthorized;
      }
      const matches = original.some(
        (line) => lineValue(line) === request.pattern,
      );
      if (matches === (request.kind === "add"))
        return confirm()
          ? { status: "completed", changed: false }
          : unauthorized;
      const ending = lines[first]?.endsWith("\r\n") ? "\r\n" : "\n";
      const entries =
        request.kind === "add"
          ? [...original, `${request.pattern}${ending}`]
          : original.filter((line) => lineValue(line) !== request.pattern);
      const bytes = Buffer.from(
        [...lines.slice(0, first + 1), ...entries, ...lines.slice(last)].join(
          "",
        ),
        "utf8",
      );
      const lock = `${file}.lock`;
      let descriptor: number;
      try {
        descriptor = fs.openSync(
          lock,
          "wx",
          Number(captured.snapshot.identity.mode & 0o777n),
        );
      } catch (error) {
        if (
          error instanceof Error &&
          "code" in error &&
          error.code === "EEXIST"
        )
          return { status: "blocked", reason: "lock_contended" };
        throw error;
      }
      try {
        temporary = {
          realPath: lock,
          identity: identity(
            fs.fstatSync(descriptor, { bigint: true }),
            "file",
          ),
        };
        fs.writeFileSync(descriptor, bytes);
        fs.fsyncSync(descriptor);
      } finally {
        fs.closeSync(descriptor);
      }
      if (!confirm()) return unauthorized;
      verifySnapshot(captured.snapshot);
      verifyEntitySnapshot(temporary);
      fs.renameSync(lock, file);
      temporary = undefined;
      const after = readIgnoreFile(file);
      if (!after?.value.equals(bytes) || !confirm()) return unknown;
      return { status: "completed", changed: true };
    })();
  } catch {
    result = unknown;
  } finally {
    if (temporary) {
      try {
        verifyEntitySnapshot(temporary);
        fs.unlinkSync(temporary.realPath);
      } catch {
        result = unknown;
      }
    }
  }
  return result;
}
