/**
 * Worktree固有IndexからのCommitを生成し、確定したHEADを確認する。
 * @responsibility Commitの技術結果。採用・Ref命名・結果保存は所有しない。
 * @trace ARCH-000009
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { WorktreeGitContext } from "../worktree/types.ts";
import { observeWorkspaceGitTarget } from "../worktree/crud.ts";
import { executeGit } from "../git/execute.ts";
import { resolveVerifiedRepositoryRoot, type Repository } from "./location.ts";
import type {
  ChangesCommitRequest,
  ChangesResult,
  CommitTemporary,
} from "./types.ts";

// 既存一時領域のexact再入場Identity。業務候補の分類ではない。
const COMMIT_TEMPORARY_PREFIX = "commit-index-";
const LEGACY_COMMIT_TEMPORARY_PREFIX = "candidate-index-";

/** 確認されたMessageで現在IndexをCommitし、Commit IDの読戻しまで結果へ含める。 */
export function commitChanges(
  repository: Repository,
  request: ChangesCommitRequest,
): ChangesResult {
  const workspace =
    request.workspaceId === undefined
      ? null
      : observeWorkspaceGitTarget(repository, request.workspaceId);
  const root =
    workspace?.directory ?? resolveVerifiedRepositoryRoot(repository);
  if (root === null) throw Error("verified_repository_root_required");
  if (
    typeof request.message !== "string" ||
    request.message.trim().length === 0 ||
    /[\u0000\u007f]/u.test(request.message)
  )
    throw Error("change_publication_message_invalid");
  const identity = request.identity;
  if (
    identity !== undefined &&
    (!identity ||
      typeof identity.name !== "string" ||
      identity.name.trim() !== identity.name ||
      identity.name.length === 0 ||
      identity.name.length > 256 ||
      /[<>\p{Cc}]|^[.,:;"']|[.,:;"']$/u.test(identity.name) ||
      typeof identity.email !== "string" ||
      identity.email.length > 254 ||
      !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+$/u.test(
        identity.email,
      ))
  )
    throw Error("change_publication_identity_invalid");
  const options = {
    configuration: "repository",
    ...(workspace && { gitDirectory: workspace.gitDirectory }),
  } as const;
  const execution = executeGit(
    root,
    [
      "commit",
      "--quiet",
      ...(identity ? [`--author=${identity.name} <${identity.email}>`] : []),
      "--message",
      request.message,
    ],
    {
      ...options,
      ...(identity && {
        commitIdentity: { name: identity.name, email: identity.email },
      }),
    },
  );
  let current = true;
  try {
    workspace?.check();
  } catch {
    current = false;
  }
  const unknown = !current || !!execution.error || !!execution.signal;
  let status: ChangesResult["status"] = unknown
    ? "unknown"
    : execution.status === 0
      ? "completed"
      : "blocked";
  let reason = unknown
    ? "revision_creation_unknown"
    : execution.status === 0
      ? "revision_created"
      : "revision_creation_rejected";
  let revisionIdentity: string | null = null;
  if (status === "completed") {
    try {
      const observed = executeGit(root, ["rev-parse", "HEAD"], options);
      const value = observed.stdout.toString("utf8").trim();
      workspace?.check();
      if (
        observed.error ||
        observed.signal ||
        observed.status !== 0 ||
        !isCommitId(value)
      )
        throw new Error("revision_identity_unknown");
      revisionIdentity = value;
    } catch {
      status = "unknown";
      reason = "revision_identity_unknown";
    }
  }
  return Object.freeze({
    status,
    reason,
    effectIssued: true,
    effectConfirmed: status === "completed",
    revisionIdentity,
    automaticRetryIssued: false,
    forcePublicationIssued: false,
  });
}

/**
 * Worktree内のFile祖先を確認し、明示的な不存在と観測失敗を分ける。
 * @responsibility 親Directoryごとの削除を扱い、Link・別Repositoryを拒否する。
 * @trace ARCH-000009
 * @input root: 検証済みWorktree、relativePath: 検査済み相対File Path。
 * @returns 全祖先が通常Directoryならtrue、最初のENOENTだけfalse。
 * @effect Filesystem読取りのみ。
 * @failure Link、非Directory、別Repository、ENOENT以外の観測失敗は例外。
 * @boundary 内部の現在File読取りと選択Commit生成。
 */
export function inspectWorktreeFileAncestors(
  root: string,
  relativePath: string,
): boolean {
  let cursor = root;
  for (const segment of relativePath.split("/").slice(0, -1)) {
    cursor = path.join(cursor, segment);
    let info: fs.Stats;
    try {
      info = fs.lstatSync(cursor);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
      throw error;
    }
    if (
      !info.isDirectory() ||
      info.isSymbolicLink() ||
      fs.existsSync(path.join(cursor, ".git"))
    )
      throw Error("commit_create_path_invalid");
  }
  return true;
}

/**
 * 一時Directoryの実体照合値を作る。
 * @responsibility 名前が同じ別実体の誤回収を避ける。
 * @trace ARCH-000009
 * @input info: lstat結果。
 * @returns 非秘密の照合Hash。
 * @precondition 自己生成Directory。
 * @postcondition Authorityは発行しない。
 * @effect N/A: 局所計算。
 * @failure 計算失敗を呼出し元へ返す。
 * @invariant Pathだけに依存しない。
 * @boundary 同一Process。
 * @security dev・ino・生成時刻を使用する。
 * @concurrency 内容更新によって変わらない識別属性だけを使う。
 */
export function temporaryIdentity(info: fs.Stats): string {
  return createHash("sha256")
    .update(JSON.stringify([info.dev, info.ino, info.birthtimeMs]))
    .digest("hex");
}

/**
 * 同じ操作の記録済み一時Indexだけを再照合して回収する。
 * @responsibility 不存在と観測不能を区別し兄弟領域を触らない。
 * @trace ARCH-000009
 * @input 検証済みGit context、上位確定の管理相対Directory、既存一時参照。
 * @returns 正常終了時だけ不存在確認済み。
 * @precondition 上位が同対象の既存操作排他を保持。
 * @postcondition Path・実体・限定内容が違えば削除しない。
 * @effect 自己所有indexとそのDirectoryの削除。
 * @failure 観測不能・不一致・削除失敗はthrow。
 * @invariant 新Registry・再帰探索なし。
 * @boundary Repository-local .crdd。
 * @security linkと未知の内容を拒否する。
 * @concurrency 非協調Hostの競合を完全原子化したとは扱わない。
 */
export function cleanCommitTemporary(
  ctx: WorktreeGitContext,
  relativeDirectory: string,
  temporary: CommitTemporary,
): void {
  // 旧名でも記録済みのexact Pathと実体でだけ再入場し、別名へ移さない。
  const matches = [
    COMMIT_TEMPORARY_PREFIX,
    LEGACY_COMMIT_TEMPORARY_PREFIX,
  ].some((name) => {
    const prefix = `${relativeDirectory}/${name}`;
    return (
      temporary.relativePath.startsWith(prefix) &&
      /^[A-Za-z0-9]{6}$/u.test(temporary.relativePath.slice(prefix.length))
    );
  });
  if (
    !matches ||
    temporary.identity === null ||
    !/^[a-f0-9]{64}$/u.test(temporary.identity)
  )
    throw new Error("commit_temporary_identity_mismatch");
  const parent = commitTemporaryParent(ctx, relativeDirectory);
  if (
    fs.realpathSync.native(parent) !== parent ||
    fs.lstatSync(parent).isSymbolicLink()
  )
    throw new Error("commit_temporary_identity_mismatch");
  const target = path.join(ctx.owner, ...temporary.relativePath.split("/"));
  if (path.dirname(target) !== parent)
    throw new Error("commit_temporary_identity_mismatch");
  let info: fs.Stats;
  try {
    info = fs.lstatSync(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
  if (
    !info.isDirectory() ||
    info.isSymbolicLink() ||
    temporaryIdentity(info) !== temporary.identity
  )
    throw new Error("commit_temporary_identity_mismatch");
  for (const name of fs.readdirSync(target)) {
    const item = fs.lstatSync(path.join(target, name));
    if (
      !["index", "index.lock"].includes(name) ||
      !item.isFile() ||
      item.isSymbolicLink() ||
      item.nlink !== 1
    )
      throw new Error("commit_temporary_contents_unknown");
  }
  fs.rmSync(target, { recursive: true });
  try {
    fs.lstatSync(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
  throw new Error("commit_temporary_cleanup_unconfirmed");
}

/** 上位確定のRepository-local一時Index親をlink非追従で確認する。 */
function commitTemporaryParent(
  ctx: WorktreeGitContext,
  relativeDirectory: string,
): string {
  if (
    typeof relativeDirectory !== "string" ||
    !relativeDirectory.startsWith(".crdd/") ||
    relativeDirectory
      .split("/")
      .some(
        (segment) =>
          !segment ||
          segment === "." ||
          segment === ".." ||
          segment.toLowerCase() === ".git" ||
          /[\\:\x00-\x1f\x7f]/u.test(segment),
      )
  )
    throw Error("commit_temporary_identity_mismatch");
  let parent = ctx.owner;
  for (const segment of relativeDirectory.split("/")) {
    parent = path.join(parent, segment);
    const info = fs.lstatSync(parent);
    if (
      !info.isDirectory() ||
      info.isSymbolicLink() ||
      fs.realpathSync.native(parent) !== parent
    )
      throw Error("commit_temporary_identity_mismatch");
  }
  return parent;
}

/** Git Object文法だけを判定し、存在・認可へ昇格しない。 */
export function isCommitId(value: unknown): value is string {
  return (
    typeof value === "string" && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(value)
  );
}

/** 固定選択で使用する相対File Pathの閉形式。 */
export function isCommitPath(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    !value
      .split("/")
      .some(
        (segment) =>
          !segment ||
          segment === "." ||
          segment === ".." ||
          segment.trim() !== segment ||
          /[. ]$/u.test(segment) ||
          /^\.(?:git|crdd)$/iu.test(segment) ||
          /[\\:\x00-\x1f\x7f*?[\]]/u.test(segment),
      )
  );
}
