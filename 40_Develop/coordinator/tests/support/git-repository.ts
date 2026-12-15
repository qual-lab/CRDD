/**
 * 試験が自己生成したGitリポジトリを、FilesystemとGit CLIで直接観測・操作する。
 * @packageDocumentation
 * @responsibility Version Controlを使わずに、試験Repositoryの配置・改訂・固定本文・専用作業ツリーを読み書きし、Coordinatorへ渡す偽のリポジトリ環境の材料を作る。
 * @trace ARCH-000004
 * @trace ARCH-000009
 * @boundary 試験専用。Version Controlの検査規則（Link・差替え・形式の拒否）を再現しない。その保証はVersion Control自身の試験が所有する。
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type {
  RepositoryLocation,
  RepositoryPlacement,
  RepositoryRevision,
  RepositorySnapshot,
  RepositoryWorkspaceAssessment,
} from "../../src/lifecycle/types.ts";

/**
 * 試験用の検証済みリポジトリ参照。
 * @responsibility 発行時の正規Rootだけを私有の対応表へ結び付ける。
 * @trace ARCH-000004
 * @shape 中身を持たない不透明な参照。
 * @invariant 参照の保持は認可や実行Authorityを生成しない。
 * @boundary 試験の準備とCoordinatorへ渡す偽環境。
 * @security Rootを参照のPropertyとして公開しない。
 * @compatibility Version ControlのRepository資格とは互換がない。
 */
export type TestRepository = Readonly<{ readonly [testRepositoryBrand]: true }>;

declare const testRepositoryBrand: unique symbol;

/** 試験用の検証済みリポジトリの取得結果。 */
export type TestRepositoryResult =
  | Readonly<{
      status: "completed";
      reason: null;
      capability: TestRepository;
    }>
  | Readonly<{
      status: "blocked";
      reason: "repository_root_invalid";
      capability: null;
    }>;

/** 試験Repositoryの配置。Git管理先と共通管理先の正規Pathを含む。 */
type TestRepositoryLayout = Readonly<{
  root: string;
  gitDirectory: string;
  commonDirectory: string;
  linked: boolean;
  form: RepositoryRevision["repositoryForm"];
}>;

/** 専用作業ツリーの作成先。 */
export type TestWorktreeTarget = Readonly<{
  relativePath: string;
  branch: string;
}>;

const roots = new WeakMap<object, string>();
const workspacePattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
// GitはWindowsのデバイスPathを設定Fileとして開けないため、予約名`NUL`を使う。
const emptyConfig = process.platform === "win32" ? "NUL" : os.devNull;

/**
 * 指定ディレクトリがGitリポジトリのRootなら、試験用の参照を発行する。
 * @trace ARCH-000004
 * @input directory: 絶対ディレクトリ。
 * @returns 参照、又はRootでない場合のblocked。
 */
export function getTestRepository(directory: string): TestRepositoryResult {
  const layout = observeTestRepositoryLayout(directory);
  if (!layout)
    return Object.freeze({
      status: "blocked",
      reason: "repository_root_invalid",
      capability: null,
    });
  const capability = Object.freeze({}) as TestRepository;
  roots.set(capability, layout.root);
  return Object.freeze({ status: "completed", reason: null, capability });
}

/**
 * 作業ディレクトリから最寄りのGit境界を探し、そのRootの試験用参照を発行する。
 * @trace ARCH-000004
 * @input workingDirectory: 絶対ディレクトリ。
 * @returns 参照、又は境界がない・不正な場合のblocked。
 */
export function getTestRepositoryFromWorkingDirectory(
  workingDirectory: string,
): TestRepositoryResult {
  let root: string;
  try {
    root = findTestRepositoryRoot(workingDirectory);
  } catch {
    return Object.freeze({
      status: "blocked",
      reason: "repository_root_invalid",
      capability: null,
    });
  }
  return getTestRepository(root);
}

/**
 * 作業ディレクトリから最寄りのGit境界を探し、そのRootを返す。
 * @trace ARCH-000004
 * @input workingDirectory: 絶対ディレクトリ。
 * @returns 正規Root。境界がない、又は最寄りの境界が不正なら例外。
 */
export function findTestRepositoryRoot(workingDirectory: string): string {
  let current = path.resolve(workingDirectory);
  for (;;) {
    if (fs.lstatSync(path.join(current, ".git"), { throwIfNoEntry: false })) {
      const layout = observeTestRepositoryLayout(current);
      if (!layout) throw new Error("repository_boundary_invalid");
      return layout.root;
    }
    const parent = path.dirname(current);
    if (parent === current)
      throw new Error("verified_repository_root_required");
    current = parent;
  }
}

/**
 * 発行済みの参照から、現在もGitリポジトリである正規Rootを返す。
 * @trace ARCH-000004
 * @input repository: 発行済みの参照。
 * @returns 正規Root。偽造・未発行の参照、又はRootが失われた場合はnull。
 */
export function resolveTestRepositoryRoot(repository: unknown): string | null {
  const root =
    repository && typeof repository === "object"
      ? roots.get(repository)
      : undefined;
  return root !== undefined && observeTestRepositoryLayout(root)?.root === root
    ? root
    : null;
}

/**
 * ディレクトリのGit配置をFilesystemから読む。
 * @trace ARCH-000004
 * @input directory: 対象ディレクトリ。
 * @returns 配置。Rootでない、bare、SHA-256、必須Fileの欠落はnull。
 */
export function observeTestRepositoryLayout(
  directory: string,
): TestRepositoryLayout | null {
  try {
    if (!path.isAbsolute(directory)) return null;
    const root = fs.realpathSync.native(directory);
    const marker = path.join(root, ".git");
    const metadata = fs.lstatSync(marker);
    if (metadata.isSymbolicLink()) return null;
    let gitDirectory = marker;
    if (metadata.isFile()) {
      const match = /^gitdir: (.+?)\r?\n?$/u.exec(
        fs.readFileSync(marker, "utf8"),
      );
      if (!match?.[1]) return null;
      gitDirectory = fs.realpathSync.native(path.resolve(root, match[1]));
    } else if (!metadata.isDirectory()) return null;
    const commonFile = path.join(gitDirectory, "commondir");
    const linked = fs.existsSync(commonFile);
    const commonDirectory = linked
      ? fs.realpathSync.native(
          path.resolve(
            gitDirectory,
            fs.readFileSync(commonFile, "utf8").trim(),
          ),
        )
      : gitDirectory;
    const config = fs.readFileSync(
      path.join(commonDirectory, "config"),
      "utf8",
    );
    if (
      !fs.statSync(path.join(gitDirectory, "HEAD")).isFile() ||
      /^\s*bare\s*=\s*true\s*$/imu.test(config) ||
      /^\s*objectformat\s*=\s*sha256\s*$/imu.test(config)
    )
      return null;
    return Object.freeze({
      root,
      gitDirectory,
      commonDirectory,
      linked,
      form: linked ? "linked" : metadata.isFile() ? "embedded" : "primary",
    });
  } catch {
    return null;
  }
}

/**
 * 参照又はディレクトリの現在HEADの改訂を読む。
 * @trace ARCH-000004
 * @input target: 発行済みの参照、又はRootディレクトリ。
 * @returns 改訂観測。Rootでない、又はHEADが未確定ならnull。
 */
export function readTestRepositoryRevision(
  target: TestRepository | string,
): RepositoryRevision | null {
  const root =
    typeof target === "string" ? target : resolveTestRepositoryRoot(target);
  const layout = root === null ? null : observeTestRepositoryLayout(root);
  const head = layout ? readHead(layout) : null;
  if (!layout || !head) return null;
  return Object.freeze({
    repositoryIdentity: entityIdentity(layout.commonDirectory),
    repositoryInstanceIdentity: `${entityIdentity(layout.root)}/${entityIdentity(layout.gitDirectory)}`,
    repositoryForm: layout.form,
    revisionIdentity: head,
    objectFormat: "sha1",
  });
}

/**
 * 参照又はディレクトリの現在Commit・Treeを読む。
 * @trace ARCH-000004
 * @input target: 発行済みの参照、又はRootディレクトリ。
 * @returns 完成観測。読めない場合はnull。
 */
export function readTestRepositorySnapshot(
  target: TestRepository | string | null,
): RepositorySnapshot | null {
  const root =
    target === null
      ? null
      : typeof target === "string"
        ? target
        : resolveTestRepositoryRoot(target);
  const revision = root === null ? null : readTestRepositoryRevision(root);
  if (root === null || !revision) return null;
  try {
    return Object.freeze({
      status: "observed",
      revisionIdentity: revision.revisionIdentity,
      snapshotIdentity: git(root, [
        "rev-parse",
        "--verify",
        `${revision.revisionIdentity}^{tree}`,
      ]).trim(),
    });
  } catch {
    return null;
  }
}

/** 固定Commitから読んだ通常File。 @trace ARCH-000004 */
export type TestCommittedFile = Readonly<{
  mode: "100644" | "100755";
  bytes: Uint8Array;
  sha256: string;
}>;

/**
 * 固定Commitの通常Fileを作業ツリーを使わずに読む。
 * @trace ARCH-000004
 * @input root: Rootディレクトリ。revision: Commit。file: Root相対Path。
 * @returns mode・本文・SHA-256。通常Fileでない、又は読めない場合はnull。
 */
export function readTestCommittedFile(
  root: string,
  revision: string,
  file: string,
): TestCommittedFile | null {
  try {
    if (!/^[0-9a-f]{40}$/u.test(revision)) return null;
    // 製品のReaderと同じく、ファイル選択用のGit操作（ls-tree等）を使わずTreeを辿る。
    const segments = file.split("/");
    let tree = git(root, ["rev-parse", `${revision}^{tree}`]).trim();
    let entry: RegExpExecArray | null = null;
    for (const [index, segment] of segments.entries()) {
      entry = null;
      for (const line of git(root, ["cat-file", "-p", tree]).split("\n")) {
        const match = /^(\d{6}) (\w+) ([0-9a-f]{40})\t(.+)$/u.exec(line);
        if (match?.[4] === segment) entry = match;
      }
      if (!entry?.[3]) return null;
      if (index < segments.length - 1) {
        if (entry[2] !== "tree") return null;
        tree = entry[3];
      }
    }
    if (
      !entry?.[3] ||
      entry[2] !== "blob" ||
      (entry[1] !== "100644" && entry[1] !== "100755")
    )
      return null;
    const bytes = new Uint8Array(
      execFileSync("git", ["-C", root, "cat-file", "blob", entry[3]], {
        windowsHide: true,
        stdio: ["ignore", "pipe", "ignore"],
      }),
    );
    return Object.freeze({
      mode: entry[1] as TestCommittedFile["mode"],
      bytes,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    });
  } catch {
    return null;
  }
}

/**
 * ディレクトリの配置を読む。modeを指定した場合は実体IdentityとHEADを含める。
 * @trace ARCH-000004
 * @input directory: 対象ディレクトリ。mode: 実体IdentityとHEADを含める場合に指定する。
 * @returns 配置。Rootでない場合はnull。
 */
export function readTestRepositoryLocation(
  directory: string,
): RepositoryLocation | null;
export function readTestRepositoryLocation(
  directory: string,
  mode: "placement" | "placement_and_head",
): RepositoryPlacement | null;
export function readTestRepositoryLocation(
  directory: string,
  mode?: "placement" | "placement_and_head",
): RepositoryLocation | RepositoryPlacement | null {
  const layout = observeTestRepositoryLayout(directory);
  if (!layout) return null;
  const location = { directory: layout.root, linked: layout.linked };
  if (mode === undefined) return Object.freeze(location);
  try {
    return Object.freeze({
      ...location,
      instanceIdentity: entityIdentity(layout.root),
      commonIdentity: entityIdentity(layout.commonDirectory),
      gitDirectoryIdentity: entityIdentity(layout.gitDirectory),
      head: mode === "placement_and_head" ? readHead(layout) : null,
    });
  } catch {
    return null;
  }
}

/**
 * 独立作業領域の作業ツリーと専用Branchを返す。
 * @trace ARCH-000009
 * @input workspaceId: UUID。
 * @returns Root相対Pathと専用Branch。UUIDでなければ例外。
 */
export function testWorkspaceWorktreeTarget(
  workspaceId: string,
): TestWorktreeTarget {
  if (!workspacePattern.test(workspaceId)) throw Error("worktree_id_invalid");
  return Object.freeze({
    relativePath: `.crdd/workspaces/${workspaceId}/worktree`,
    branch: `crdd/workspace/${workspaceId}`,
  });
}

/**
 * Git CLIで専用作業ツリーと専用Branchを作る。
 * @trace ARCH-000009
 * @input repository: 所属Rootの参照。target: 作成先・Branch・基点Commit。expandLocalSubmodules: 子を展開する場合はtrue。
 * @returns 作成できた場合はcompleted。effectIssuedはGit CLIを起動したかどうか。
 */
export function createTestWorktree(
  repository: TestRepository,
  target: TestWorktreeTarget &
    Readonly<{ baseCommit: string; expandLocalSubmodules?: true }>,
) {
  const root = resolveTestRepositoryRoot(repository);
  if (root === null)
    return Object.freeze({
      status: "blocked",
      reason: "worktree_root_invalid",
      effectIssued: false,
    });
  const directory = path.join(root, target.relativePath);
  try {
    // 製品のGit操作と同じく、利用者の全体設定（autocrlf等）を作業ツリーへ持ち込まない。
    isolatedGit(root, [
      "worktree",
      "add",
      "--quiet",
      "-b",
      target.branch,
      directory,
      target.baseCommit,
    ]);
    if (target.expandLocalSubmodules)
      isolatedGit(directory, [
        "-c",
        "protocol.file.allow=always",
        "submodule",
        "update",
        "--init",
        "--quiet",
      ]);
    return Object.freeze({ status: "completed", effectIssued: true });
  } catch {
    // Git CLIを起動した後の失敗は、作成途中の変更が残り得るものとして扱う。
    return Object.freeze({
      status: "blocked",
      reason: "worktree_create_failed",
      effectIssued: true,
    });
  }
}

/**
 * HEADを確かめてから専用作業ツリーと専用Branchを外す。
 * @trace ARCH-000009
 * @input repository: 所属Rootの参照。target: 作成先・Branch・期待HEAD。
 * @returns 作業ツリーとBranchを外せたかどうか。
 */
export function removeTestWorktree(
  repository: TestRepository,
  target: TestWorktreeTarget &
    Readonly<{ expectedHead: string; discardChanges: true }>,
) {
  const root = resolveTestRepositoryRoot(repository);
  const directory = root === null ? null : path.join(root, target.relativePath);
  if (
    root === null ||
    directory === null ||
    readTestRepositoryRevision(directory)?.revisionIdentity !==
      target.expectedHead
  )
    return Object.freeze({
      status: "blocked",
      reason: "worktree_target_mismatch",
    });
  try {
    git(root, ["worktree", "remove", "--force", directory]);
    git(root, ["branch", "-D", "--quiet", target.branch]);
    return Object.freeze({
      status: "completed",
      worktreeRemoved: true,
      branchRemoved: true,
      relativePath: target.relativePath,
      branch: target.branch,
    });
  } catch {
    return Object.freeze({
      status: "blocked",
      reason: "worktree_remove_failed",
    });
  }
}

/**
 * 作業ツリーのFileを、基点Commitと現在HEADとともに読む。
 * @trace ARCH-000009
 * @input directory: 作業ツリー。input: 基点CommitとRoot相対Path。
 * @returns HEAD、基点、UTF-8本文。本文がUTF-8でなければbinary。
 */
export function readTestWorkingFile(
  directory: string,
  input: Readonly<{ baseCommit: string; path: string }>,
) {
  const head = readTestRepositoryRevision(directory)?.revisionIdentity ?? null;
  const bytes = fs.readFileSync(path.join(directory, ...input.path.split("/")));
  const content = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  const binary = !Buffer.from(content, "utf8").equals(bytes);
  return Object.freeze({
    head,
    baseCommit: input.baseCommit,
    binary,
    content: binary ? null : content,
  });
}

/**
 * Serverと同じく、Root直下だけに効く`/.crdd/`と`/.crdd-tmp/`を共通Git管理先のローカル除外へ登録する。
 * @trace ARCH-000004
 * @input root: Rootディレクトリ。
 * @returns 登録済み又は登録できた場合はtrue。Rootでない、又は書けない場合はfalse。
 */
export function registerTestRepositoryLocalIgnore(root: string): boolean {
  const layout = observeTestRepositoryLayout(root);
  if (!layout || layout.root !== root) return false;
  try {
    const file = path.join(layout.commonDirectory, "info", "exclude");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    let current = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    const lines = current.split(/\r?\n/u);
    const missing = ["/.crdd/", "/.crdd-tmp/"].filter(
      (entry) => !lines.includes(entry),
    );
    if (missing.length > 0) {
      current += `${current === "" || current.endsWith("\n") ? "" : "\n"}${missing.map((entry) => `${entry}\n`).join("")}`;
      fs.writeFileSync(file, current);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * 作業領域を使えるかを、Git CLIとFilesystemの観測で判定する。
 * @responsibility Coordinatorへ渡す配置・子の状態・マージ状態と、受付・起動直前の再確認を作る。
 * @trace ARCH-000009
 * @input root: 所属Root。workspaceId: directまたはUUID。purpose: 単発Taskなら競合パスを含める。
 * @returns 使える配置と再確認操作、又は使えない理由。
 */
export function assessTestWorkspace(
  root: string,
  workspaceId: string,
  purpose: "coordination" | "standalone_task",
): RepositoryWorkspaceAssessment {
  const unavailable = Object.freeze({
    status: "blocked",
    reason: "workspace_unavailable",
  } as const);
  try {
    const owner = observeTestRepositoryLayout(root);
    if (!owner || owner.root !== root || owner.linked) return unavailable;
    const target =
      workspaceId === "direct"
        ? null
        : testWorkspaceWorktreeTarget(workspaceId);
    const directory = target ? path.join(root, target.relativePath) : root;
    const directoryIdentity = entityIdentity(directory);
    const directoryIsCurrent = () => {
      try {
        return (
          fs.realpathSync.native(directory) === directory &&
          entityIdentity(directory) === directoryIdentity
        );
      } catch {
        return false;
      }
    };
    const placement = readTestRepositoryLocation(
      directory,
      "placement_and_head",
    );
    const layout = observeTestRepositoryLayout(directory);
    if (
      !placement?.head ||
      !layout ||
      placement.directory !== directory ||
      placement.linked !== (target !== null) ||
      layout.commonDirectory !== owner.commonDirectory
    )
      return unavailable;
    const head = placement.head;
    // 独立作業領域は専用Branchのまま、Gitの作業ツリーロック（`git worktree lock`）がない間だけ使う。
    const branchHead = () =>
      target
        ? fs
            .readFileSync(path.join(layout.gitDirectory, "HEAD"), "utf8")
            .trim() === `ref: refs/heads/${target.branch}` &&
          readHead(layout) === head &&
          !fs.existsSync(path.join(layout.gitDirectory, "locked"))
        : true;
    if (!branchHead()) return unavailable;
    const declarations = readDeclarationFile(directory);
    const uncommitted = () => {
      const declared = new Set(readWorkingDeclarations(directory));
      const committed = new Set(readCommittedDeclarations(directory, head));
      const indexed = new Set(readIndexGitlinks(directory));
      const linked = new Set(readCommittedGitlinks(directory, head).keys());
      return !(sameSet(declared, committed) && sameSet(indexed, linked));
    };
    if (uncommitted())
      return Object.freeze({
        status: "blocked",
        reason: "workspace_submodule_uncommitted",
      });
    const children = [...readCommittedGitlinks(directory, head)].map(
      ([relativePath, commit]) => {
        const marker = fs.lstatSync(
          path.join(directory, ...relativePath.split("/"), ".git"),
          { throwIfNoEntry: false },
        );
        const gitKind = marker?.isFile()
          ? ("file" as const)
          : marker?.isDirectory()
            ? ("directory" as const)
            : null;
        const childHead =
          gitKind === null
            ? null
            : git(path.join(directory, ...relativePath.split("/")), [
                "rev-parse",
                "HEAD",
              ]).trim();
        return { relativePath, gitKind, gitlinkMatches: childHead === commit };
      },
    );
    if (children.some(({ gitKind }) => gitKind === null))
      return Object.freeze({
        status: "blocked",
        reason: "workspace_submodule_unexpanded",
      });
    const mergeHead = readMergeHead(layout);
    if (mergeHead !== null && purpose !== "standalone_task") return unavailable;
    const conflictPaths =
      mergeHead === null
        ? null
        : git(directory, ["diff", "--name-only", "--diff-filter=U", "-z"])
            .split("\0")
            .filter((entry) => entry.length > 0);
    if (conflictPaths !== null && conflictPaths.length === 0)
      return unavailable;
    const mergeIsCurrent = () => readMergeHead(layout) === mergeHead;
    return Object.freeze({
      status: "ready",
      placement: Object.freeze({
        placement: Object.freeze({ ...placement, head }),
        directoryIsCurrent,
        mergeConflictPaths: conflictPaths ? Object.freeze(conflictPaths) : null,
        submodules: Object.freeze(
          children.flatMap(({ relativePath, gitKind, gitlinkMatches }) =>
            gitKind === null
              ? []
              : [Object.freeze({ relativePath, gitKind, gitlinkMatches })],
          ),
        ),
        canStillAdmit: () => {
          try {
            return directoryIsCurrent() && branchHead() && mergeIsCurrent();
          } catch {
            return false;
          }
        },
        canStillLaunch: () => {
          try {
            return (
              directoryIsCurrent() &&
              readDeclarationFile(directory) === declarations &&
              branchHead() &&
              !uncommitted() &&
              mergeIsCurrent()
            );
          } catch {
            return false;
          }
        },
      }),
    });
  } catch {
    return unavailable;
  }
}

/** 現在HEADのCommitを読む。未作成のBranchはnull。 */
function readHead(layout: TestRepositoryLayout): string | null {
  const head = fs
    .readFileSync(path.join(layout.gitDirectory, "HEAD"), "utf8")
    .trim();
  if (/^[0-9a-f]{40}$/u.test(head)) return head;
  const reference = /^ref: (refs\/\S+)$/u.exec(head)?.[1];
  if (!reference) return null;
  const loose = path.join(layout.commonDirectory, ...reference.split("/"));
  if (fs.existsSync(loose)) {
    const value = fs.readFileSync(loose, "utf8").trim();
    return /^[0-9a-f]{40}$/u.test(value) ? value : null;
  }
  const packed = path.join(layout.commonDirectory, "packed-refs");
  if (!fs.existsSync(packed)) return null;
  for (const line of fs.readFileSync(packed, "utf8").split(/\r?\n/u)) {
    const [value, name] = line.split(" ");
    if (name === reference && value && /^[0-9a-f]{40}$/u.test(value))
      return value;
  }
  return null;
}

/** 進行中のマージの相手Commitを読む。マージ中でなければnull。 */
function readMergeHead(layout: TestRepositoryLayout): string | null {
  const file = path.join(layout.gitDirectory, "MERGE_HEAD");
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim() : null;
}

/** ディレクトリ実体のIdentityを文字列にする。 */
function entityIdentity(directory: string): string {
  const metadata = fs.lstatSync(directory, { bigint: true });
  return `${metadata.dev}:${metadata.ino}:${metadata.birthtimeNs}`;
}

/** 作業ツリーの`.gitmodules`本文。ない場合はnull。 */
function readDeclarationFile(directory: string): string | null {
  const file = path.join(directory, ".gitmodules");
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
}

/** 作業ツリーの`.gitmodules`が宣言する子のPath。 */
function readWorkingDeclarations(directory: string): string[] {
  return readDeclarationFile(directory) === null
    ? []
    : readDeclaredPaths(directory, ["--file", ".gitmodules"]);
}

/** HEADの`.gitmodules`が宣言する子のPath。 */
function readCommittedDeclarations(directory: string, head: string): string[] {
  try {
    if (
      git(directory, [
        "ls-tree",
        "-z",
        "--full-tree",
        head,
        "--",
        ".gitmodules",
      ]).length === 0
    )
      return [];
  } catch {
    return [];
  }
  return readDeclaredPaths(directory, ["--blob", `${head}:.gitmodules`]);
}

/** `.gitmodules`の`submodule.*.path`を読む。宣言がなければ空。 */
function readDeclaredPaths(directory: string, source: string[]): string[] {
  try {
    return git(directory, [
      "config",
      ...source,
      "--get-regexp",
      "^submodule\\..*\\.path$",
    ])
      .split(/\r?\n/u)
      .flatMap((line) => {
        const value = line.slice(line.indexOf(" ") + 1);
        return line.length > 0 ? [value] : [];
      });
  } catch {
    return [];
  }
}

/** IndexのgitlinkのPath。 */
function readIndexGitlinks(directory: string): string[] {
  return git(directory, ["ls-files", "--stage", "-z"])
    .split("\0")
    .flatMap((line) =>
      line.startsWith("160000 ") ? [line.slice(line.indexOf("\t") + 1)] : [],
    );
}

/** HEADのgitlinkのPathとCommit。 */
function readCommittedGitlinks(
  directory: string,
  head: string,
): Map<string, string> {
  return new Map(
    git(directory, ["ls-tree", "-r", "-z", "--full-tree", head])
      .split("\0")
      .flatMap((line): [string, string][] => {
        const match = /^160000 commit ([0-9a-f]{40})\t(.+)$/u.exec(line);
        return match?.[1] && match[2] ? [[match[2], match[1]]] : [];
      }),
  );
}

/** 二つの集合が同じ要素だけを持つか。 */
function sameSet(left: ReadonlySet<string>, right: ReadonlySet<string>) {
  return (
    left.size === right.size && [...left].every((value) => right.has(value))
  );
}

/** Git CLIを対象ディレクトリで実行し、標準出力を返す。 */
function git(directory: string, args: readonly string[]): string {
  return execFileSync("git", ["-C", directory, ...args], {
    windowsHide: true,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
}

/** 利用者の全体・システム設定を読まずにGitを実行する。 */
function isolatedGit(directory: string, args: readonly string[]): string {
  return execFileSync("git", ["-C", directory, ...args], {
    windowsHide: true,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    env: {
      ...process.env,
      GIT_CONFIG_GLOBAL: emptyConfig,
      GIT_CONFIG_SYSTEM: emptyConfig,
    },
  });
}
