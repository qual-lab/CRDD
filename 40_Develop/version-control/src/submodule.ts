/**
 * 子の追加・版の切替え・外す・取得、宣言から外れた子の整理（D8・H1・H8）。
 * @responsibility DirectとIsolationで同じ手順を使い、違いは子の管理領域の置き場所だけとする。ステージ・コミットはしない。
 *   外す・取り込み・プル・コミットの前後のHEADで宣言が消えた子は、所有を確かめて作業ツリーの残りと手元のコピーを消す。
 * @trace ARCH-000009
 * @boundary ローカルGitとファイルシステム、および子の取得に限りGitが行う外部通信。認可と排他は上位が所有する。
 * @security URL・絶対パス・Gitの出力を応答と例外へ含めない。`git submodule add`・`git rm`は使わない。
 *   子の`.git`が消す手元のコピーを指す場合だけ子の作業ツリーを消し、他の作業領域・利用者の内容には触らない。
 */
import fs from "node:fs";
import path from "node:path";
import { executeGit } from "./execute.ts";
import {
  type GitRetrievalCredential,
  type RetrievalFailure,
  resolveDeclaredSubmoduleUrl,
  retrieveSubmoduleSource,
} from "./fetch.ts";
import {
  readCommittedDeclaration,
  readGitlinks,
  readWorkingDeclaration,
  type SubmoduleDeclaration,
} from "./read.ts";
import { resolveVerifiedRepositoryRoot, type Repository } from "./location.ts";
import { resolveWorkspaceTree } from "./placement.ts";
import {
  isPathAbsent,
  childChanges,
  childPath,
  controlName,
  ensureControl,
  expandLocalSubmodules,
  directoryIdentity,
  readControlRecord,
  isSafeSubmodulePath,
  worktreeControl,
} from "./checkout.ts";

/** 子の操作を止めた理由。取得を伴う操作では取得の理由も返る。 */
export type SubmoduleChangeBlockReason =
  | "workspace_unavailable"
  | "workspace_submodule_not_authorized"
  | "workspace_submodule_invalid_input"
  | "workspace_submodule_conflict"
  | "workspace_submodule_not_found"
  | "workspace_submodule_changed"
  | "workspace_submodule_unconfirmed"
  | "workspace_submodule_declaration_unsupported";

/** 衝突した既存の子（残骸を含む）。pathは宣言・記録にない手元のコピーだけの場合null。 */
export type SubmoduleConflictDetails = Readonly<{
  name: string;
  path: string | null;
}>;

/** 子の操作の結果。completedは観測で確かめた。unconfirmedは書込みを始めた後に結果を確かめられない。 */
export type SubmoduleChangeResult =
  | Readonly<{ status: "completed"; path: string; head: string }>
  | Readonly<{
      status: "blocked";
      reason: SubmoduleChangeBlockReason;
      /** workspace_submodule_conflictで、衝突した既存の子が分かる場合だけ。 */
      details?: SubmoduleConflictDetails;
    }>
  | RetrievalFailure
  | Readonly<{
      status: "unconfirmed";
      reason: "workspace_submodule_outcome_unknown";
    }>;

/**
 * 宣言から外れた子の処置。removedは作業ツリーの残りと手元のコピーを消した（元からなければそのまま）。
 * kept_uncommittedは子に未コミットの変更がある、kept_in_useは子のパスが追跡中・別の所有物・別の子の管理領域を含む、
 * kept_unobservableは観測できない（作業領域が現在でなくなった場合を含む）、kept_unauthorizedは消す直前に呼出し側の認可が切れた、
 * removal_unconfirmedは消し始めた後に結果を確かめられない。
 */
export type RetiredSubmoduleResult =
  | "removed"
  | "kept_uncommitted"
  | "kept_in_use"
  | "kept_unobservable"
  | "kept_unauthorized"
  | "removal_unconfirmed";

/** 宣言から外れた子と、その処置。nameは宣言名、pathは操作前の宣言のパス。 */
export type RetiredSubmodule = Readonly<{
  name: string;
  path: string;
  result: RetiredSubmoduleResult;
}>;

/** 子を扱う作業領域。gitDirectoryはその作業領域自身のGit管理場所。linkedはIsolationか。 */
type RetireTarget = Readonly<{
  directory: string;
  gitDirectory: string;
  linked: boolean;
}>;

/** 操作の前提となる作業領域。 */
type Tree = NonNullable<ReturnType<typeof resolveWorkspaceTree>>;

const unknown = Object.freeze({
  status: "unconfirmed" as const,
  reason: "workspace_submodule_outcome_unknown" as const,
});
const fixedOid = /^[0-9a-f]{40}$/u;

/** Gitの管理領域が持つ標準のディレクトリ。これ以外のディレクトリは別の子の管理領域とみなす（M2）。 */
const standardAdminDirectories = new Set([
  "branches",
  "hooks",
  "info",
  "lfs",
  "logs",
  "lost-found",
  "modules",
  "objects",
  "rebase-apply",
  "rebase-merge",
  "refs",
  "remotes",
  "rr-cache",
  "sequencer",
  "svn",
  "worktrees",
]);

const blocked = (reason: SubmoduleChangeBlockReason) =>
  Object.freeze({ status: "blocked" as const, reason });

/** 作業領域で、宣言名の子の管理領域がある場所。 */
function adminOf(tree: Tree, name: string) {
  return tree.target
    ? path.join(tree.gitDirectory, controlName, ".git", "modules", name)
    : path.join(tree.gitDirectory, "modules", name);
}

/**
 * 子の作業ツリーを観測する。emptyは子がないか空、ownedは所有する管理領域を指す`.git`ファイルを持つ子。
 * legacyは`.git`ディレクトリや別の管理領域を指す子で、所有を確かめられない。
 */
function observeChild(tree: Tree, name: string, relativePath: string) {
  const child = childPath(tree.directory, relativePath);
  if (isPathAbsent(child)) return { kind: "empty" as const, child };
  directoryIdentity(child);
  const marker = path.join(child, ".git");
  if (isPathAbsent(marker))
    return fs.readdirSync(child).length === 0
      ? { kind: "empty" as const, child }
      : { kind: "occupied" as const, child };
  const stat = fs.lstatSync(marker);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1)
    return { kind: "legacy" as const, child };
  const match = /^gitdir: ([^\r\n\0]+)\r?\n?$/u.exec(
    fs.readFileSync(marker, "utf8"),
  );
  const admin = adminOf(tree, name);
  if (
    !match?.[1] ||
    path.resolve(child, match[1]) !== admin ||
    isPathAbsent(admin)
  )
    return { kind: "legacy" as const, child };
  directoryIdentity(admin);
  const resolved = executeGit(
    child,
    ["rev-parse", "--quiet", "--verify", "HEAD^{commit}"],
    { gitDirectory: admin },
  );
  if (resolved.error || resolved.signal) throw Error("observation_failed");
  const head =
    resolved.status === 0 ? resolved.stdout.toString("ascii").trim() : null;
  if (head !== null && !fixedOid.test(head)) throw Error("observation_failed");
  return { kind: "owned" as const, child, admin, head };
}

/** 管理領域の`core.worktree`を、相対指定も解決して読む。未設定はnull。 */
function readBoundWorktree(admin: string) {
  const observed = executeGit(
    admin,
    [
      "config",
      "--local",
      "--no-includes",
      "--null",
      "--get-all",
      "core.worktree",
    ],
    { gitDirectory: admin },
  );
  if (observed.error || observed.signal) throw Error("observation_failed");
  if (observed.status === 1 && observed.stdout.length === 0) return null;
  const value = observed.stdout.toString("utf8");
  if (observed.status !== 0 || !/^[^\0]+\0$/u.test(value))
    throw Error("observation_failed");
  return path.resolve(admin, value.slice(0, -1));
}

/**
 * 作業ツリーの`.gitmodules`へ、検査済みの値だけを書く。リンク・hardlink・作業ツリー外・親ディレクトリの入替えを拒否する。
 * @returns 書込みの前に拒否した場合はfalse。書込み後の不一致は例外。
 */
function writeDeclaration(directory: string, args: readonly string[]) {
  const file = path.join(directory, ".gitmodules");
  const parent = directoryIdentity(directory);
  const inspect = () => {
    if (isPathAbsent(file)) return true;
    const stat = fs.lstatSync(file);
    return (
      stat.isFile() &&
      !stat.isSymbolicLink() &&
      stat.nlink === 1 &&
      fs.realpathSync.native(file) === file
    );
  };
  if (!inspect()) return false;
  const result = executeGit(directory, ["config", "--file", file, ...args]);
  if (directoryIdentity(directory) !== parent || !inspect())
    throw Error("declaration_changed");
  if (result.error || result.signal) throw Error("write_failed");
  return result.status;
}

/** 一方が他方の配下（`a`と`a/b`）か。大文字小文字を区別しない。 */
function nested(left: string, right: string) {
  const a = left.toUpperCase();
  const b = right.toUpperCase();
  return a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
}

/**
 * 追加する子の名前・パスと衝突する既存の子を探す（M2）。宣言（作業ツリー・HEAD）とは同名・同パス・包含を、
 * 所有記録と手元のコピーの名前とは包含だけを衝突とする（同名の手元のコピーは中断した追加の続きとして使う）。
 * @returns 衝突した既存の子。なければnull。
 */
function findConflict(
  declarations: readonly SubmoduleDeclaration[],
  owned: readonly Readonly<{ name: string; path: string | null }>[],
  name: string,
  relativePath: string,
): SubmoduleConflictDetails | null {
  for (const declaration of declarations)
    for (const [other, entry] of declaration)
      if (
        other.toUpperCase() === name.toUpperCase() ||
        nested(other, name) ||
        entry.path.toUpperCase() === relativePath.toUpperCase() ||
        nested(entry.path, relativePath)
      )
        return Object.freeze({ name: other, path: entry.path });
  for (const entry of owned)
    if (
      nested(entry.name, name) ||
      (entry.path !== null && nested(entry.path, relativePath))
    )
      return Object.freeze({ name: entry.name, path: entry.path });
  return null;
}

/** 作業領域の所有記録と手元のコピーにある子の名前（Isolationは記録のパスも）。Directの手元のコピーも含める。 */
function ownedNames(tree: Tree, root: string) {
  const owned: { name: string; path: string | null }[] = [];
  for (const name of listModuleNames(path.join(root, ".git", "modules")))
    owned.push({ name, path: null });
  if (tree.target) {
    const owner = worktreeControl(tree.directory, () => true);
    const controlGit = path.join(owner.path, ".git");
    if (!isPathAbsent(owner.path) && !isPathAbsent(controlGit)) {
      const record = readControlRecord(owner.path, controlGit, owner.current);
      for (const module of record?.modules ?? [])
        owned.push({ name: module.name, path: module.path });
      for (const name of listModuleNames(path.join(controlGit, "modules")))
        owned.push({ name, path: null });
    }
  }
  return owned;
}

/** Indexに、パス自体かその配下の項目があるか。 */
function tracked(directory: string, relativePath: string) {
  const listed = executeGit(directory, [
    "ls-files",
    "--cached",
    "-z",
    "--",
    relativePath,
  ]);
  if (listed.error || listed.signal || listed.status !== 0)
    throw Error("observation_failed");
  return listed.stdout.length > 0;
}

/** Directの子の作業ツリーを、手元のコピーを管理領域として指定の版で用意する。 */
function checkoutDirectChild(
  tree: Tree,
  name: string,
  relativePath: string,
  objectId: string,
  resolvedUrl: string,
  authorize: () => boolean,
) {
  const admin = adminOf(tree, name);
  directoryIdentity(admin);
  const destination = childPath(tree.directory, relativePath, true);
  if (isPathAbsent(destination)) fs.mkdirSync(destination, { mode: 0o700 });
  directoryIdentity(destination);
  const bound = readBoundWorktree(admin);
  if (bound !== null && bound !== destination) return false;
  if (!authorize()) return false;
  const relative = (from: string, to: string) =>
    path.relative(from, to).split(path.sep).join("/");
  const run = (args: readonly string[], cwd = destination) => {
    const result = executeGit(cwd, args, { gitDirectory: admin });
    if (result.error || result.signal || result.status !== 0)
      throw Error("write_failed");
  };
  // Gitの`submodule update`と同じ相対の結び付けにする。
  if (bound === null)
    run(
      ["config", "--local", "core.worktree", relative(admin, destination)],
      admin,
    );
  const marker = path.join(destination, ".git");
  if (isPathAbsent(marker))
    fs.writeFileSync(marker, `gitdir: ${relative(destination, admin)}\n`, {
      flag: "wx",
      mode: 0o600,
    });
  const onlyMarker =
    fs.readdirSync(destination).length === 1 &&
    observeChild(tree, name, relativePath).kind === "owned";
  if (!onlyMarker) return false;
  run([
    "-c",
    "submodule.recurse=false",
    "checkout",
    "--detach",
    "--force",
    "--quiet",
    objectId,
  ]);
  // 子の登録（`submodule update`と同じ設定）。親のIndexは変えない。
  for (const [key, value] of [
    [`submodule.${name}.url`, resolvedUrl],
    [`submodule.${name}.active`, "true"],
  ] as const) {
    const result = executeGit(tree.directory, [
      "config",
      "--local",
      key,
      value,
    ]);
    if (result.error || result.signal || result.status !== 0)
      throw Error("write_failed");
  }
  return true;
}

/** 取得の結果から、手元のコピーで確かめた版を取り出す。 */
function retrieved(
  tree: Tree,
  root: string,
  name: string,
  declaredUrl: string,
  revision: string,
  credential: GitRetrievalCredential,
  authorize: () => boolean,
) {
  const result = retrieveSubmoduleSource(
    root,
    { name, declaredUrl, revision },
    credential,
    () => authorize() && tree.directoryIsCurrent(),
  );
  return result;
}

/**
 * 作業領域へ子を追加する。Directの手元のコピーへ取得し、子を展開してから`.gitmodules`へ宣言を書く。ステージしない。
 * @responsibility 取得（必要なら通信）→子の展開→宣言の順で行い、途中で止まっても同じ呼出しで続きから行う。
 * @trace ARCH-000009
 * @input request.path: 子の相対パス。url: 宣言するURL（https・ssh・相対URL。共有は連携済みホストのhttpsと相対URL）。revision: 完全なコミットIDかリモートのブランチ名。name: 宣言名（既定はpath）。
 * @returns completed（子のHEAD）・blocked・unconfirmed。
 *   blockedの理由: workspace_unavailable・workspace_submodule_not_authorized・workspace_submodule_invalid_input・workspace_submodule_conflict（名前・パスの衝突と包含、空でない場所。衝突した既存の子はdetails）・
 *   workspace_submodule_declaration_unsupported（`.gitmodules`がリンク等）と、取得の理由。
 * @precondition 上位が作業領域とDirectの手元のコピーの書込みと排他している。
 * @effect Directの手元のコピー、子の作業ツリーと管理領域、`.gitmodules`、Directでは`.git/config`の子の登録へ書き込む。Index・HEADは変えない。
 * @failure 書込みを始めた後に結果を確かめられない場合はunconfirmed。
 */
export function addWorkspaceSubmodule(
  repository: Repository,
  request: Readonly<{
    workspaceId: string;
    path: string;
    url: string;
    revision: string;
    name?: string;
  }>,
  credential: GitRetrievalCredential,
  authorize: () => boolean,
): SubmoduleChangeResult {
  const root = resolveVerifiedRepositoryRoot(repository);
  if (root === null) return blocked("workspace_unavailable");
  const relativePath = request?.path;
  const name = request?.name ?? relativePath;
  if (
    typeof relativePath !== "string" ||
    typeof name !== "string" ||
    typeof request.url !== "string" ||
    typeof request.revision !== "string" ||
    !isSafeSubmodulePath(relativePath) ||
    !isSafeSubmodulePath(name) ||
    relativePath.toLowerCase() === ".gitmodules"
  )
    return blocked("workspace_submodule_invalid_input");
  const tree = resolveWorkspaceTree(root, request.workspaceId);
  if (!tree) return blocked("workspace_unavailable");
  let started = false;
  try {
    const working = readWorkingDeclaration(tree.directory);
    const committed = readCommittedDeclaration(
      tree.directory,
      tree.placement.head,
    );
    if (!working) return blocked("workspace_submodule_declaration_unsupported");
    if (!committed) return blocked("workspace_unavailable");
    const existing = working.get(name);
    const resuming =
      existing !== undefined &&
      existing.path === relativePath &&
      existing.url === request.url;
    if (!resuming) {
      const conflict = findConflict(
        [working, committed],
        ownedNames(tree, root),
        name,
        relativePath,
      );
      if (conflict)
        return Object.freeze({
          status: "blocked" as const,
          reason: "workspace_submodule_conflict" as const,
          details: conflict,
        });
      if (tracked(tree.directory, relativePath))
        return blocked("workspace_submodule_conflict");
    }
    if (!resolveDeclaredSubmoduleUrl(root, request.url, credential))
      return blocked("workspace_submodule_invalid_input");
    const observed = observeChild(tree, name, relativePath);
    if (observed.kind === "occupied" || observed.kind === "legacy")
      return blocked("workspace_submodule_conflict");
    if (observed.kind === "owned") {
      const changes = childChanges(observed.child, observed.admin);
      if (changes === "unknown")
        return blocked("workspace_submodule_unconfirmed");
      if (changes === "changed") return blocked("workspace_submodule_changed");
    }
    if (!authorize()) return blocked("workspace_submodule_not_authorized");
    const fetched = retrieved(
      tree,
      root,
      name,
      request.url,
      request.revision,
      credential,
      authorize,
    );
    if (fetched.status !== "fetched") return fetched;
    const objectId = fetched.revision;
    if (!authorize() || !tree.directoryIsCurrent())
      return blocked("workspace_submodule_not_authorized");
    started = true;
    const resolvedUrl = resolveDeclaredSubmoduleUrl(
      root,
      request.url,
      credential,
    );
    if (!resolvedUrl) return unknown;
    if (tree.target) {
      expandLocalSubmodules(
        tree.directory,
        root,
        { modules: [{ name, path: relativePath, objectId }] },
        () => authorize() && tree.directoryIsCurrent(),
        relativePath,
      );
    } else {
      const current = observeChild(tree, name, relativePath);
      if (current.kind === "owned" && current.head !== null) {
        if (current.head !== objectId) {
          const switched = executeGit(
            current.child,
            [
              "-c",
              "submodule.recurse=false",
              "checkout",
              "--detach",
              "--quiet",
              objectId,
            ],
            { gitDirectory: current.admin },
          );
          if (switched.error || switched.signal || switched.status !== 0)
            return unknown;
        }
      } else if (
        !checkoutDirectChild(
          tree,
          name,
          relativePath,
          objectId,
          resolvedUrl.address,
          authorize,
        )
      )
        return unknown;
    }
    if (!authorize()) return unknown;
    if (!resuming) {
      for (const [key, value] of [
        [`submodule.${name}.path`, relativePath],
        [`submodule.${name}.url`, request.url],
      ] as const) {
        // 書込みを始めた後の拒否・失敗は結果を確かめられないものとして返す（R3）。
        const status = writeDeclaration(tree.directory, [key, value]);
        if (status !== 0) return unknown;
      }
    }
    const after = observeChild(tree, name, relativePath);
    const declared = readWorkingDeclaration(tree.directory)?.get(name);
    return after.kind === "owned" &&
      after.head === objectId &&
      declared?.path === relativePath &&
      declared.url === request.url
      ? Object.freeze({
          status: "completed",
          path: relativePath,
          head: objectId,
        })
      : unknown;
  } catch {
    return started ? unknown : blocked("workspace_unavailable");
  }
}

/** 作業ツリーの宣言から、パスの子の宣言名とURLを引く。 */
function declaredAt(tree: Tree, relativePath: string) {
  const working = readWorkingDeclaration(tree.directory);
  if (!working) return null;
  const found = [...working].find(([, entry]) => entry.path === relativePath);
  return found ? { name: found[0], url: found[1].url } : undefined;
}

/**
 * 子の版を切り替える。版が手元になければDirectの手元のコピーへ取得してから、子の中で切り替える。親のIndexは変えない。
 * @trace ARCH-000009
 * @input request.path: 子の相対パス。revision: 完全なコミットIDかリモートのブランチ名（Q17）。
 * @returns completed（切り替えた子のHEAD）・blocked・unconfirmed。
 *   blockedの理由: workspace_unavailable・workspace_submodule_not_authorized・workspace_submodule_invalid_input・workspace_submodule_not_found（宣言にない・未展開）・
 *   workspace_submodule_changed（子に変更がある）・workspace_submodule_unconfirmed（従来形式の子など確かめられない）と、取得の理由。
 * @precondition 上位が作業領域とDirectの手元のコピーの書込みと排他している。
 * @effect 子の作業ツリーと管理領域、Directの手元のコピーへ書き込む。取得が要る場合だけ通信する。
 */
export function updateWorkspaceSubmodule(
  repository: Repository,
  request: Readonly<{ workspaceId: string; path: string; revision: string }>,
  credential: GitRetrievalCredential,
  authorize: () => boolean,
): SubmoduleChangeResult {
  const root = resolveVerifiedRepositoryRoot(repository);
  if (root === null) return blocked("workspace_unavailable");
  const relativePath = request?.path;
  if (
    typeof relativePath !== "string" ||
    typeof request.revision !== "string" ||
    !isSafeSubmodulePath(relativePath)
  )
    return blocked("workspace_submodule_invalid_input");
  const tree = resolveWorkspaceTree(root, request.workspaceId);
  if (!tree) return blocked("workspace_unavailable");
  let started = false;
  try {
    const declared = declaredAt(tree, relativePath);
    if (declared === null)
      return blocked("workspace_submodule_declaration_unsupported");
    if (!declared) return blocked("workspace_submodule_not_found");
    const observed = observeChild(tree, declared.name, relativePath);
    if (observed.kind === "legacy")
      return blocked("workspace_submodule_unconfirmed");
    if (observed.kind !== "owned" || observed.head === null)
      return blocked("workspace_submodule_not_found");
    const changes = childChanges(observed.child, observed.admin);
    if (changes === "unknown")
      return blocked("workspace_submodule_unconfirmed");
    if (changes === "changed") return blocked("workspace_submodule_changed");
    if (!authorize()) return blocked("workspace_submodule_not_authorized");
    const fetched = retrieved(
      tree,
      root,
      declared.name,
      declared.url,
      request.revision,
      credential,
      authorize,
    );
    if (fetched.status !== "fetched") return fetched;
    const objectId = fetched.revision;
    if (!authorize() || !tree.directoryIsCurrent())
      return blocked("workspace_submodule_not_authorized");
    started = true;
    if (tree.target) {
      expandLocalSubmodules(
        tree.directory,
        root,
        { modules: [{ name: declared.name, path: relativePath, objectId }] },
        () => authorize() && tree.directoryIsCurrent(),
        relativePath,
      );
    } else if (observed.head !== objectId) {
      const switched = executeGit(
        observed.child,
        [
          "-c",
          "submodule.recurse=false",
          "checkout",
          "--detach",
          "--quiet",
          objectId,
        ],
        { gitDirectory: observed.admin },
      );
      if (switched.error || switched.signal || switched.status !== 0)
        return unknown;
    }
    const after = observeChild(tree, declared.name, relativePath);
    return after.kind === "owned" && after.head === objectId
      ? Object.freeze({
          status: "completed",
          path: relativePath,
          head: objectId,
        })
      : unknown;
  } catch {
    return started ? unknown : blocked("workspace_unavailable");
  }
}

/**
 * 現役の子を外す。子の作業ツリー、手元のコピー（管理領域）、宣言の順に消し、Isolationでは所有記録からも外す（H1）。Indexは変えない。
 * @responsibility Q8の確認→子の作業ツリー→手元のコピー→宣言（`.gitmodules`、Directでは`.git/config`の登録）→所有記録の順で行う。
 *   宣言を最後に書き換え、途中で止まっても同じ呼出しで続きから行う（子や手元のコピーが既にない場合も成功として続ける）。
 * @trace ARCH-000009
 * @input request.path: 子の相対パス。
 * @returns completed（headは外す前の子のHEAD、未展開なら空文字）・blocked・unconfirmed。
 *   blockedの理由: workspace_unavailable・workspace_submodule_not_authorized・workspace_submodule_invalid_input・workspace_submodule_not_found・
 *   workspace_submodule_changed・workspace_submodule_unconfirmed・workspace_submodule_declaration_unsupported。
 * @precondition 上位が作業領域の書込みと排他している。Directでは手元のコピーを消すため、Directの登録の排他も保持している。
 * @effect 子の作業ツリー（無視されたファイルも消える）、手元のコピー、`.gitmodules`の節、Directでは`.git/config`の子の登録、
 *   Isolationでは所有記録を消す。Directの手元のコピーを消すと、同じ子を宣言したIsolationの取得元もなくなる。通信しない。
 * @failure 書込みを始めた後の失敗、手元のコピーの配下に別の子の管理領域がある場合はunconfirmed。
 */
export function removeWorkspaceSubmodule(
  repository: Repository,
  request: Readonly<{ workspaceId: string; path: string }>,
  authorize: () => boolean,
): SubmoduleChangeResult {
  const root = resolveVerifiedRepositoryRoot(repository);
  if (root === null) return blocked("workspace_unavailable");
  const relativePath = request?.path;
  if (typeof relativePath !== "string" || !isSafeSubmodulePath(relativePath))
    return blocked("workspace_submodule_invalid_input");
  const tree = resolveWorkspaceTree(root, request.workspaceId);
  if (!tree) return blocked("workspace_unavailable");
  let started = false;
  try {
    const declared = declaredAt(tree, relativePath);
    if (declared === null)
      return blocked("workspace_submodule_declaration_unsupported");
    if (!declared) return blocked("workspace_submodule_not_found");
    const observed = observeChild(tree, declared.name, relativePath);
    if (observed.kind === "legacy" || observed.kind === "occupied")
      return blocked("workspace_submodule_unconfirmed");
    let head = "";
    // 未コミットの変更がある子は外さない（Q8）。
    if (observed.kind === "owned") {
      const changes = childChanges(observed.child, observed.admin);
      if (changes === "unknown")
        return blocked("workspace_submodule_unconfirmed");
      if (changes === "changed") return blocked("workspace_submodule_changed");
      head = observed.head ?? "";
    }
    if (!authorize() || !tree.directoryIsCurrent())
      return blocked("workspace_submodule_not_authorized");
    started = true;
    if (observed.kind === "owned")
      fs.rmSync(observed.child, { recursive: true, force: false });
    else if (!isPathAbsent(observed.child)) fs.rmdirSync(observed.child);
    // 手元のコピーは、配下に別の子の管理領域（入れ子の宣言名）がない場合だけ消す（M2）。
    const admin = adminOf(tree, declared.name);
    if (!isPathAbsent(admin)) {
      directoryIdentity(admin);
      if (containsOtherAdmin(admin)) return unknown;
      fs.rmSync(admin, { recursive: true, force: false });
    }
    if (!authorize()) return unknown;
    if (!tree.target) removeDirectRegistration(tree.directory, declared.name);
    const status = writeDeclaration(tree.directory, [
      "--remove-section",
      `submodule.${declared.name}`,
    ]);
    if (status !== 0) return unknown;
    if (tree.target)
      removeOwnedRecord(tree.directory, declared.name, authorize);
    const after = readWorkingDeclaration(tree.directory);
    return after &&
      !after.has(declared.name) &&
      isPathAbsent(observed.child) &&
      isPathAbsent(admin)
      ? Object.freeze({ status: "completed", path: relativePath, head })
      : unknown;
  } catch {
    return started ? unknown : blocked("workspace_unavailable");
  }
}

/** 名前の一覧を、管理領域の`modules`の下から読む（入れ子の名前を含む）。 */
function listModuleNames(modules: string) {
  const names: string[] = [];
  const walk = (directory: string, prefix: string, depth: number) => {
    if (depth > 8) throw Error("observation_failed");
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      const name = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = path.join(directory, entry.name);
      if (
        !isPathAbsent(path.join(full, "HEAD")) &&
        !isPathAbsent(path.join(full, "objects"))
      )
        names.push(name);
      else walk(full, name, depth + 1);
    }
  };
  if (isPathAbsent(modules)) return names;
  directoryIdentity(modules);
  walk(modules, "", 0);
  return names.filter(isSafeSubmodulePath).sort();
}

/**
 * 子のgitlink（Indexにあればその版、なければHEADの版）を、Directの手元のコピーへ取得する。展開はしない。
 * @trace ARCH-000009
 * @input request.path: 子の相対パス。URLは作業ツリーの`.gitmodules`の宣言（N2）。
 * @returns completed（取得した版。pathは子のパス）・blocked・unconfirmed。
 *   blockedの理由: workspace_unavailable・workspace_submodule_not_authorized・workspace_submodule_invalid_input・
 *   workspace_submodule_not_found・workspace_submodule_declaration_unsupported と、取得の理由。
 * @precondition 上位がDirectの手元のコピーを変える操作どうしを排他している。
 * @effect Directの手元のコピーへ書き込む。外部と通信する（1回120秒）。作業領域の作業ツリー・Indexは変えない。
 */
export function fetchWorkspaceSubmodule(
  repository: Repository,
  request: Readonly<{ workspaceId: string; path: string }>,
  credential: GitRetrievalCredential,
  authorize: () => boolean,
): SubmoduleChangeResult {
  const root = resolveVerifiedRepositoryRoot(repository);
  if (root === null) return blocked("workspace_unavailable");
  const relativePath = request?.path;
  if (typeof relativePath !== "string" || !isSafeSubmodulePath(relativePath))
    return blocked("workspace_submodule_invalid_input");
  const tree = resolveWorkspaceTree(root, request.workspaceId);
  if (!tree) return blocked("workspace_unavailable");
  try {
    const declared = declaredAt(tree, relativePath);
    if (declared === null)
      return blocked("workspace_submodule_declaration_unsupported");
    if (!declared) return blocked("workspace_submodule_not_found");
    const staged = readGitlinks(tree.directory, [
      "ls-files",
      "--stage",
      "-z",
      "--",
      relativePath,
    ]);
    const committed = readGitlinks(tree.directory, [
      "ls-tree",
      "-z",
      "--full-tree",
      tree.placement.head,
      "--",
      relativePath,
    ]);
    if (!staged || !committed) return blocked("workspace_unavailable");
    const objectId = staged.get(relativePath) ?? committed.get(relativePath);
    if (!objectId) return blocked("workspace_submodule_not_found");
    if (!authorize()) return blocked("workspace_submodule_not_authorized");
    const fetched = retrieved(
      tree,
      root,
      declared.name,
      declared.url,
      objectId,
      credential,
      authorize,
    );
    return fetched.status === "fetched"
      ? Object.freeze({
          status: "completed",
          path: relativePath,
          head: fetched.revision,
        })
      : fetched;
  } catch {
    return blocked("workspace_unavailable");
  }
}

/** 作業領域で、宣言名の子の手元のコピー（管理領域）がある場所。 @trace ARCH-000009 */
function submoduleAdminOf(target: RetireTarget, name: string) {
  return target.linked
    ? path.join(target.gitDirectory, controlName, ".git", "modules", name)
    : path.join(target.gitDirectory, "modules", name);
}

/**
 * 手元のコピーの配下に、別の子の管理領域（入れ子の宣言名`a/b`など）があり得るか。
 * @trace ARCH-000009
 * @failure 観測できない場合は例外。
 */
function containsOtherAdmin(admin: string) {
  return fs
    .readdirSync(admin, { withFileTypes: true })
    .some(
      (entry) =>
        (entry.isDirectory() || entry.isSymbolicLink()) &&
        !standardAdminDirectories.has(entry.name),
    );
}

/** 手元のコピーの`core.worktree`を、相対指定も解決して読む。未設定はnull。観測できない場合は例外。 */
function boundWorktree(admin: string) {
  const observed = executeGit(
    admin,
    [
      "config",
      "--local",
      "--no-includes",
      "--null",
      "--get-all",
      "core.worktree",
    ],
    { gitDirectory: admin },
  );
  if (observed.error || observed.signal) throw Error("observation_failed");
  if (observed.status === 1 && observed.stdout.length === 0) return null;
  const value = observed.stdout.toString("utf8");
  if (observed.status !== 0 || !/^[^\0]+\0$/u.test(value))
    throw Error("observation_failed");
  return path.resolve(admin, value.slice(0, -1));
}

/** 子の`.git`ファイルが指す管理領域。`.git`がなければnull、ファイルでなければundefined。 */
function markerTarget(child: string) {
  const marker = path.join(child, ".git");
  if (isPathAbsent(marker)) return null;
  const stat = fs.lstatSync(marker);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1)
    return undefined;
  const match = /^gitdir: ([^\r\n\0]+)\r?\n?$/u.exec(
    fs.readFileSync(marker, "utf8"),
  );
  return match?.[1] ? path.resolve(child, match[1]) : undefined;
}

/**
 * Directの`.git/config`から、子の登録（submodule.<name>.*）を外す。登録がなければ何もしない。
 * @trace ARCH-000009
 * @failure 書込み・観測の失敗は例外。
 */
function removeDirectRegistration(directory: string, name: string) {
  const listed = executeGit(directory, [
    "config",
    "--local",
    "--no-includes",
    "--null",
    "--name-only",
    "--list",
  ]);
  if (listed.error || listed.signal || listed.status !== 0)
    throw Error("observation_failed");
  const prefix = `submodule.${name}.`;
  if (
    !listed.stdout
      .toString("utf8")
      .split("\0")
      .some((key) => key.startsWith(prefix))
  )
    return;
  const removed = executeGit(directory, [
    "config",
    "--local",
    "--remove-section",
    `submodule.${name}`,
  ]);
  if (removed.error || removed.signal || removed.status !== 0)
    throw Error("write_failed");
}

/**
 * Isolationの所有記録から子を外す。記録にない場合は何もしない。
 * @trace ARCH-000009
 * @failure 書込み・観測の失敗は例外。
 */
function removeOwnedRecord(
  directory: string,
  name: string,
  authorize: () => boolean,
) {
  const owner = worktreeControl(directory, authorize);
  const controlGit = path.join(owner.path, ".git");
  if (isPathAbsent(owner.path) || isPathAbsent(controlGit)) return;
  const record = readControlRecord(owner.path, controlGit, owner.current);
  if (record?.modules.some((module) => module.name === name))
    ensureControl(owner, [], [name], directory);
}

/** 1つの子の削除の前提を確かめる。消してよければ消す対象を返す。 */
function inspectRetired(
  target: RetireTarget,
  afterHead: string,
  name: string,
  relativePath: string,
):
  | Readonly<{ child: string | null; admin: string | null }>
  | Exclude<RetiredSubmoduleResult, "removed" | "removal_unconfirmed"> {
  if (!isSafeSubmodulePath(name) || !isSafeSubmodulePath(relativePath))
    return "kept_unobservable";
  const admin = submoduleAdminOf(target, name);
  const child = childPath(target.directory, relativePath);
  const options = { gitDirectory: target.gitDirectory };
  let removeChild: string | null = null;
  if (!isPathAbsent(child)) {
    const stat = fs.lstatSync(child);
    if (!stat.isDirectory() || stat.isSymbolicLink()) return "kept_in_use";
    directoryIdentity(child);
    // 操作後のHEADかIndexが、そのパスかその配下を追跡していれば別の内容として触らない。
    for (const args of [
      ["ls-tree", "-r", "-z", "--name-only", "--full-tree", afterHead, "--"],
      ["ls-files", "--cached", "-z", "--"],
    ]) {
      const listed = executeGit(
        target.directory,
        [...args, relativePath],
        options,
      );
      if (listed.error || listed.signal || listed.status !== 0)
        return "kept_unobservable";
      if (listed.stdout.length > 0) return "kept_in_use";
    }
    const pointed = markerTarget(child);
    if (pointed === undefined) return "kept_in_use";
    if (pointed !== null) {
      // 子の`.git`が消す手元のコピーを指す場合だけ、子の作業ツリーを消す。
      if (pointed !== admin) return "kept_in_use";
      if (isPathAbsent(admin)) return "kept_in_use";
      const changes = childChanges(child, admin);
      if (changes === "changed") return "kept_uncommitted";
      if (changes === "unknown") return "kept_unobservable";
      removeChild = child;
    }
  }
  if (isPathAbsent(admin)) return { child: removeChild, admin: null };
  directoryIdentity(admin);
  if (containsOtherAdmin(admin)) return "kept_in_use";
  const bound = boundWorktree(admin);
  if (bound !== null && bound !== child && !isPathAbsent(bound))
    return "kept_in_use";
  return { child: removeChild, admin };
}

/**
 * 操作（取り込み・プル・コミット）の前のHEADで宣言され、後のHEADと作業ツリーの宣言にない子の、作業ツリーの残りと手元のコピーを消す。
 * @responsibility 子の`.git`が消す手元のコピーを指し、そのパスがHEAD・Indexで追跡されず、子に変更がない場合だけ作業ツリーを消す。
 *   手元のコピーは、作業ツリーの削除が成立したか参照元がなく、別の子の管理領域を含まない場合だけ消す。
 * @trace ARCH-000009
 * @input target: 作業領域。beforeHead: 操作前のHEAD（ないときはnull）。afterHead: 操作後のHEAD。authorize: 書込みの直前の呼出し側の認可。isCurrent: 書込みの直前の作業領域の現在性（既定は常に現在）。
 * @returns 宣言から外れた子ごとの処置。宣言が外れた子がなければ空。操作自体の結果は変えない。
 * @precondition 上位が作業領域（Directの手元のコピーを消し得る場合はDirectの登録）の書込みと排他している。
 * @effect 子の作業ツリー、手元のコピー、Directでは`.git/config`の子の登録、Isolationでは所有記録へ書き込む。通信しない。
 * @failure 消し始めた後に結果を確かめられない子はremoval_unconfirmed。例外は投げない。
 */
export function retireUndeclaredSubmodules(
  target: RetireTarget,
  beforeHead: string | null,
  afterHead: string,
  authorize: () => boolean,
  isCurrent: () => boolean = () => true,
): readonly RetiredSubmodule[] {
  if (beforeHead === null || beforeHead === afterHead) return Object.freeze([]);
  let before: ReturnType<typeof readCommittedDeclaration>;
  let after: ReturnType<typeof readCommittedDeclaration>;
  try {
    before = readCommittedDeclaration(target.directory, beforeHead);
    after = readCommittedDeclaration(target.directory, afterHead);
  } catch {
    return Object.freeze([]);
  }
  if (!before || !after) return Object.freeze([]);
  const working = readWorkingDeclaration(target.directory);
  const retired = [...before]
    .filter(([name]) => !after.has(name) && !working?.has(name))
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
  return Object.freeze(
    retired.map(([name, { path: relativePath }]) => {
      const result = (value: RetiredSubmoduleResult) =>
        Object.freeze({ name, path: relativePath, result: value });
      if (!working) return result("kept_unobservable");
      let inspected: ReturnType<typeof inspectRetired>;
      try {
        inspected = inspectRetired(target, afterHead, name, relativePath);
      } catch {
        return result("kept_unobservable");
      }
      if (typeof inspected === "string") return result(inspected);
      // 取り消せない削除の直前に、作業領域の現在性と呼出し側の認可を区別して確かめる。
      if (!isCurrent()) return result("kept_unobservable");
      if (!authorize()) return result("kept_unauthorized");
      try {
        if (inspected.child) fs.rmSync(inspected.child, { recursive: true });
        if (inspected.admin) fs.rmSync(inspected.admin, { recursive: true });
        if (target.linked) removeOwnedRecord(target.directory, name, authorize);
        else removeDirectRegistration(target.directory, name);
        return result(
          (!inspected.child || isPathAbsent(inspected.child)) &&
            (!inspected.admin || isPathAbsent(inspected.admin))
            ? "removed"
            : "removal_unconfirmed",
        );
      } catch {
        return result("removal_unconfirmed");
      }
    }),
  );
}
