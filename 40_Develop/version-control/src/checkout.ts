/**
 * 作業ツリーへの展開と片付け（作業ツリーの作成・削除、子の手元のコピーの展開・管理領域）。
 * @responsibility 検証された対象にだけ専用WorktreeとBranchの作成・明示終了を発行し、ローカルのGitオブジェクトから子（サブモジュール）を固定コミットで展開して、展開済みの同じ所有物だけを片付ける。
 * @trace ARCH-000002
 * @trace ARCH-000009
 * @boundary ローカルGit。公開操作と作業領域の利用調停は上位が所有する。
 */
import fs from "node:fs";
import path from "node:path";
import { matchesBranchCommit, observeCommittedSubmodules } from "./read.ts";
import { resolveRepositoryGitLayout, verifySnapshot } from "./layout.ts";
import { type Repository, getRepository } from "./location.ts";
import {
  observeWorktreeDirectoryPresence,
  runWorktreeOperation,
  worktreePathKey,
  type WorktreeGitContext,
} from "./worktree.ts";
import type { WorktreeCreateRequest, WorktreeRemoveRequest } from "./types.ts";
import { executeGit } from "./execute.ts";
import { readCommitFile } from "./files.ts";

/** 子の宣言名・相対パス・gitlink。 */
export type SubmoduleEntry = Readonly<{
  path: string;
  name: string;
  objectId: string;
}>;

/** 展開に使う子の宣言の集合。 */
type PreparedSubmodules = Readonly<{ modules: readonly SubmoduleEntry[] }>;

/** 作業領域の子の展開状態。gitlinkは親HEADが記録する版、headは子の現在の版。 */
export type WorkspaceSubmodule = Readonly<{
  relativePath: string;
  name: string;
  gitlink: string;
  /** unexpandedは、子がない・空・`.git`があってもHEADがない状態。作業領域の種類によらず同じに扱う。 */
  state: "matching" | "different" | "unexpanded";
  gitKind: "file" | "directory" | null;
  head: string | null;
}>;

/**
 * 展開済み・観測不能のsubmoduleと入れ子Gitを含む削除を拒否する。
 * @responsibility force削除を専用作業Treeだけへ限定する。
 * @trace ARCH-000009
 * @input context: 一要求の固定対象。
 * @returns N/A: 検証のみ。
 * @precondition 登録と実体は検証済み。
 * @postcondition gitlinkのPathは不存在または空、入れ子Gitなし。
 * @effect Filesystem／Git読取り。
 * @failure 不明は拒否。
 * @invariant 入れ子Repositoryを再帰削除しない。
 * @boundary 専用Worktree。
 * @security linkは追従しない。
 * @concurrency 上位の利用調停が必要。
 */
function rejectNestedRepositories(ctx: WorktreeGitContext) {
  const tracked = ctx.run(ctx.target, ["ls-files", "--stage", "-z"]);
  if (
    tracked.status !== 0 ||
    tracked.stderr !== "" ||
    (tracked.stdout !== "" && !tracked.stdout.endsWith("\0"))
  )
    throw new Error("worktree_nested_repository_unsupported");
  const gitlinks = tracked.stdout
    .split("\0")
    .filter((line) => line.startsWith("160000 "));
  for (const entry of gitlinks) {
    const tab = entry.indexOf("\t");
    const segments = entry.slice(tab + 1).split("/");
    if (
      tab < 0 ||
      !/^160000 (?:[0-9a-f]{40}|[0-9a-f]{64}) 0$/u.test(entry.slice(0, tab)) ||
      segments.some(
        (part) =>
          !part ||
          part === "." ||
          part === ".." ||
          part.toLowerCase() === ".git" ||
          /[\\:\u0000-\u001f\u007f]/u.test(part) ||
          /[. ]$/u.test(part),
      )
    )
      throw Error("worktree_nested_repository_unsupported");
    const target = path.join(ctx.target, ...segments);
    if (
      observeWorktreeDirectoryPresence(ctx.target, target) &&
      fs.readdirSync(target).length > 0
    )
      throw Error("worktree_nested_repository_unsupported");
  }
  const directories = [ctx.target];
  while (directories.length) {
    const current = directories.pop();
    if (!current) break;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.name.toLowerCase() === ".git") {
        if (current !== ctx.target)
          throw new Error("worktree_nested_repository_unsupported");
        continue;
      }
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) directories.push(path.join(current, entry.name));
    }
  }
}

/**
 * 固定Commitから専用Branch／Worktreeを作る。
 * @responsibility 衝突拒否、共有dirty非継承、作成後照合。
 * @trace ARCH-000009
 * @input 検証済みRoot、相対Path・Branch・full baseCommit。
 * @returns 作成結果又は同対象の部分失敗。
 * @precondition 上位が作成許可を確認する。
 * @postcondition HEAD・Branch・登録・実体を照合する。作成直後の変更有無は観測しない。
 * @effect 固定Directory、専用BranchとGit登録を作成。
 * @failure 衝突・外部filter・不明は停止。部分生成を消さない。
 * @invariant 元Tree／Branchをresetしない。
 * @boundary ローカルGitとRepository-local領域。
 * @security fixed Path／Baseのみ。
 * @concurrency Git標準排他を使用する。
 */
export function createWorktree(
  capability: Repository,
  request: WorktreeCreateRequest,
) {
  return runWorktreeOperation(
    capability,
    request,
    request.baseCommit,
    (ctx, progress) => {
      const before = ctx.inspect("before-create");
      if (before.registered || before.directoryPresent || before.branchHead)
        throw new Error("worktree_target_exists");
      if (request.observedBase !== undefined) {
        if (
          !matchesBranchCommit(
            request.observedBase,
            capability,
            request.baseCommit,
          )
        )
          throw Error("worktree_commit_invalid");
      } else {
        const base = ctx.run(ctx.root, [
          "rev-parse",
          "--verify",
          `${request.baseCommit}^{commit}`,
        ]);
        if (base.status !== 0 || base.stdout.trim() !== request.baseCommit)
          throw Error("worktree_commit_invalid");
      }
      const submodules = request.expandLocalSubmodules
        ? prepareLocalSubmodules(
            capability,
            ctx.owner,
            request.baseCommit,
            request.isCurrent,
          )
        : null;
      const parent = path.dirname(ctx.target);
      observeWorktreeDirectoryPresence(ctx.owner, parent);
      const beforeEffect = () => {
        if (!request.isCurrent()) throw Error("worktree_create_unconfirmed");
        progress.effectIssued = true;
      };
      // 上位指定の相対Pathの祖先を一階層ずつ検証する。
      let cursor = ctx.owner;
      for (const segment of path
        .relative(ctx.owner, parent)
        .split(path.sep)
        .slice(0, -1)) {
        cursor = path.join(cursor, segment);
        if (!observeWorktreeDirectoryPresence(ctx.owner, cursor)) {
          beforeEffect();
          fs.mkdirSync(cursor);
        }
        observeWorktreeDirectoryPresence(ctx.owner, cursor);
      }
      if (!observeWorktreeDirectoryPresence(ctx.owner, parent)) {
        beforeEffect();
        fs.mkdirSync(parent);
      }
      if (!observeWorktreeDirectoryPresence(ctx.owner, parent))
        throw new Error("worktree_path_invalid");
      beforeEffect();
      const added = ctx.run(ctx.owner, [
        "-c",
        "submodule.recurse=false",
        "worktree",
        "add",
        "--no-track",
        "-b",
        ctx.branch,
        "--",
        ctx.target,
        request.baseCommit,
      ]);
      if (added.status !== 0) throw new Error("worktree_create_failed");
      const after = ctx.inspect("after-create");
      if (
        !after.registered ||
        !after.directoryPresent ||
        after.head !== request.baseCommit ||
        after.branchHead !== request.baseCommit
      )
        throw new Error("worktree_create_unconfirmed");
      if (submodules) {
        // 手元に無い子があっても作成は止めず、その子だけ未展開のまま利用者の手動の展開に委ねる。
        expandLocalSubmodules(
          ctx.target,
          ctx.owner,
          submodules,
          request.isCurrent,
          undefined,
          "skip",
        );
        const confirmed = ctx.inspect("after-create");
        if (
          !confirmed.registered ||
          !confirmed.directoryPresent ||
          confirmed.head !== request.baseCommit ||
          confirmed.branchHead !== request.baseCommit
        )
          throw Error("worktree_create_unconfirmed");
        return confirmed;
      }
      return after;
    },
    "create",
    request.observedBase,
  );
}

/**
 * 明示終了した専用WorktreeとBranchを順に削除する。
 * @responsibility exact期待HEAD、破棄範囲と段階別不存在確認。
 * @trace ARCH-000009
 * @input 検証済みRoot、相対Path・Branch、期待HEAD、discardChanges（既定false）。
 * @returns 部分削除も同対象で返す。
 * @precondition 上位が採否・成果保全・非使用を処置期間中保証する。
 * @postcondition completedでは登録／Worktree／専用Ref不存在。
 * @effect 対象Worktreeと指定Branch Refだけを削除。
 * @failure dirty未許可・lock・別HEAD・入れ子Git・不明は停止。
 * @invariant Mainと指定外のWorktree／Branchは削除しない。
 * @boundary 標準Gitのworktree removeと期待値付きupdate-ref。
 * @security forceは明示破棄時一指定のみ。lock突破なし。
 * @concurrency Git Ref期待値比較と上位利用調停を併用する。
 */
export function removeWorktree(
  capability: Repository,
  request: WorktreeRemoveRequest,
) {
  return runWorktreeOperation(
    capability,
    request,
    request.expectedHead,
    (ctx, progress) => {
      if (worktreePathKey(ctx.target) === worktreePathKey(ctx.owner))
        throw new Error("worktree_main_not_removable");
      const beforeEffect = () => {
        if (!request.isCurrent()) throw Error("worktree_remove_unconfirmed");
        progress.effectIssued = true;
      };
      // 明示破棄ではdirtyの有無を判定に使わない。登録・HEAD・実体の照合は行う。
      const inspect = () =>
        ctx.inspect(
          request.discardChanges === true ? "discard-changes" : undefined,
          true,
        );
      let state = inspect();
      if (
        state.branchHead !== null &&
        state.branchHead !== request.expectedHead
      )
        throw new Error("worktree_head_changed");
      if (state.registered !== state.directoryPresent || state.prunable)
        throw new Error("worktree_target_mismatch");
      if (state.locked) throw new Error("worktree_locked");
      if (state.registered) {
        if (
          state.head !== request.expectedHead ||
          state.branchHead !== request.expectedHead
        )
          throw new Error("worktree_head_changed");
        if (state.dirty !== false && request.discardChanges !== true)
          throw new Error("worktree_changes_not_discarded");
        // 処置直前にもGit登録・HEADと実体を再観測する。
        state = inspect();
        if (
          state.head !== request.expectedHead ||
          state.branchHead !== request.expectedHead ||
          state.locked ||
          state.prunable ||
          !state.registered ||
          !state.directoryPresent
        )
          throw new Error("worktree_target_changed");
        if (state.dirty !== false && request.discardChanges !== true)
          throw new Error("worktree_changes_not_discarded");
        // gitlinkがIndexから消えていても、forceで管理情報を巻き込まない。
        const admin = resolveRepositoryGitLayout(ctx.target).gitDirectory
          .realPath;
        if (hasLocalSubmoduleCheckout(admin)) {
          if (request.discardChanges !== true)
            throw Error("worktree_changes_not_discarded");
          deinitializeLocalSubmodules(
            ctx.target,
            request.expectedHead,
            () => {
              progress.effectIssued = true;
            },
            request.isCurrent,
          );
        }
        try {
          fs.lstatSync(path.join(admin, "modules"));
          throw Error("worktree_nested_repository_unsupported");
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        }
        rejectNestedRepositories(ctx);
        beforeEffect();
        const removed = ctx.run(ctx.owner, [
          "worktree",
          "remove",
          ...(request.discardChanges === true ? ["--force"] : []),
          "--",
          ctx.target,
        ]);
        if (removed.status !== 0) throw new Error("worktree_remove_failed");
      }
      state = ctx.inspect(undefined, true);
      if (state.registered || state.directoryPresent)
        throw new Error("worktree_remove_unconfirmed");
      progress.worktreeRemoved = true;
      if (state.branchHead !== null) {
        if (state.branchHead !== request.expectedHead)
          throw new Error("worktree_head_changed");
        beforeEffect();
        const removed = ctx.run(ctx.owner, [
          "update-ref",
          "--no-deref",
          "-d",
          `refs/heads/${ctx.branch}`,
          request.expectedHead,
        ]);
        if (removed.status !== 0)
          throw new Error("worktree_branch_remove_failed");
      }
      state = ctx.inspect(undefined, true);
      if (
        state.branchHead !== null ||
        state.registered ||
        state.directoryPresent
      )
        throw new Error("worktree_branch_remove_unconfirmed");
      progress.branchRemoved = true;
      const parent = path.dirname(ctx.target);
      progress.parentDirectoryRetained = observeWorktreeDirectoryPresence(
        ctx.owner,
        parent,
      );
      return state;
    },
  );
}

/** Isolationの子を所有する管理用リポジトリの名前。 */
export const controlName = "crdd-submodule-control";

const failure = "worktree_submodule_unavailable";

const fixedOid = /^[a-f0-9]{40}$/u;

function reject(): never {
  throw Error(failure);
}

/** リンクでない正規のディレクトリの実体を識別子で返す。違えば例外。 @trace ARCH-000009 */
export function directoryIdentity(directory: string) {
  const observed = fs.lstatSync(directory, { bigint: true });
  if (
    !observed.isDirectory() ||
    observed.isSymbolicLink() ||
    fs.realpathSync.native(directory) !== directory
  )
    return reject();
  return `${observed.dev}:${observed.ino}:${observed.birthtimeNs}`;
}

/** ファイルがないことを確かめる。ENOENT以外の観測失敗は例外。 @trace ARCH-000009 */
export function isPathAbsent(file: string) {
  try {
    fs.lstatSync(file);
    return false;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return true;
  }
}

/** 子の宣言名・相対パスとして受け付ける表記か。 @trace ARCH-000009 */
export function isSafeSubmodulePath(value: string) {
  return value
    .split("/")
    .every(
      (segment) =>
        segment !== "" &&
        segment !== "." &&
        segment !== ".." &&
        !segment.startsWith("-") &&
        !/^\.(?:git|crdd)$/iu.test(segment) &&
        !/["*:<>?\\|~\p{Cc}]|[. ]$/u.test(segment) &&
        !/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(segment),
    );
}

/** 根から相対パスをたどり、途中のディレクトリがリンクでないことを確かめたパスを返す。 @trace ARCH-000009 */
export function childPath(
  root: string,
  relativePath: string,
  createParents = false,
) {
  if (!isSafeSubmodulePath(relativePath)) return reject();
  const segments = relativePath.split("/");
  const file = segments.pop();
  if (!file) return reject();
  directoryIdentity(root);
  let directory = root;
  for (const segment of segments) {
    directory = path.join(directory, segment);
    if (createParents && isPathAbsent(directory))
      fs.mkdirSync(directory, { mode: 0o700 });
    if (!createParents && isPathAbsent(directory))
      return path.join(root, relativePath);
    directoryIdentity(directory);
  }
  return path.join(directory, file);
}

function git(
  directory: string,
  gitDirectory: string,
  args: readonly string[],
  current: () => boolean,
) {
  if (!current()) return reject();
  const result = executeGit(directory, args, { gitDirectory });
  if (result.error || result.signal || result.status !== 0 || !current())
    return reject();
  return result.stdout;
}

/** Directの手元のコピー（`.git/modules/<name>`）を、外部コマンドや別の取得元を使わない形で確かめる。 @trace ARCH-000009 */
export function localSource(root: string, name: string) {
  const directGit = path.join(root, ".git");
  const directory = childPath(directGit, `modules/${name}`);
  const original = directoryIdentity(directory);
  const objects = path.join(directory, "objects");
  const originalObjects = directoryIdentity(objects);
  const localObjects = () => {
    if (
      directoryIdentity(directory) !== original ||
      directoryIdentity(objects) !== originalObjects ||
      !isPathAbsent(path.join(directory, "commondir"))
    )
      return reject();
    const info = path.join(objects, "info");
    if (!isPathAbsent(info)) {
      directoryIdentity(info);
      if (
        !isPathAbsent(path.join(info, "alternates")) ||
        !isPathAbsent(path.join(info, "http-alternates"))
      )
        return reject();
    }
    const pack = path.join(objects, "pack");
    if (!isPathAbsent(pack)) {
      directoryIdentity(pack);
      if (fs.readdirSync(pack).some((name) => name.endsWith(".promisor")))
        return reject();
    }
    return true;
  };
  const current = () =>
    childPath(directGit, `modules/${name}`) === directory && localObjects();
  const config = path.join(directory, "config");
  const stat = fs.lstatSync(config, { bigint: true });
  if (
    !stat.isFile() ||
    stat.isSymbolicLink() ||
    stat.nlink !== 1n ||
    fs.realpathSync.native(config) !== config
  )
    return reject();
  const check = () => {
    const observed = fs.lstatSync(config, { bigint: true });
    return (
      current() &&
      observed.dev === stat.dev &&
      observed.ino === stat.ino &&
      observed.birthtimeNs === stat.birthtimeNs &&
      observed.mtimeNs === stat.mtimeNs &&
      observed.ctimeNs === stat.ctimeNs
    );
  };
  const keys = git(
    root,
    directory,
    ["config", "--local", "--no-includes", "--null", "--name-only", "--list"],
    check,
  ).toString("utf8");
  if (
    keys.split("\0").some((key) =>
      // 取得・checkoutで外部コマンドを起動し得る設定は使わない。
      /^(?:include(?:if)?\.|extensions\.|uploadpack\.|remote\..*\.promisor$|filter\..*\.(?:smudge|process)$)/iu.test(
        key,
      ),
    )
  )
    return reject();
  return { directory, current: check };
}

/**
 * Directの手元のコピーに、子の指定コミットがあるかを読む。
 * @responsibility 取得元が無い・コミットが無いを、取得元の不正と区別する。
 * @trace ARCH-000009
 * @returns ある場合は"available"、手元に無い場合は"missing"。
 * @failure 取得元の設定や実体が不正な場合は例外。
 * @effect 読取りとGitの参照解決だけ。通信しない。
 */
function localSubmoduleCommit(root: string, name: string, objectId: string) {
  if (!isSafeSubmodulePath(name)) return reject();
  if (isPathAbsent(childPath(path.join(root, ".git"), `modules/${name}`)))
    return "missing" as const;
  const source = localSource(root, name);
  if (!source.current()) return reject();
  const resolved = executeGit(
    root,
    ["rev-parse", "--quiet", "--verify", `${objectId}^{commit}`],
    { gitDirectory: source.directory },
  );
  if (resolved.error || resolved.signal || !source.current()) return reject();
  return resolved.status === 0 &&
    resolved.stdout.toString("ascii").trim() === objectId
    ? ("available" as const)
    : ("missing" as const);
}

/** 子の宣言名・パスの一意性と、名前どうしの包含がないことを確かめる。 */
function validateModules(modules: readonly SubmoduleEntry[]) {
  const names = new Set<string>();
  const paths = new Set<string>();
  for (const { name, path: relativePath, objectId } of modules) {
    const key = name.toUpperCase();
    const pathKey = relativePath.toUpperCase();
    if (
      !isSafeSubmodulePath(name) ||
      !isSafeSubmodulePath(relativePath) ||
      !fixedOid.test(objectId) ||
      names.has(key) ||
      paths.has(pathKey)
    )
      return reject();
    for (const previous of names)
      if (key.startsWith(`${previous}/`) || previous.startsWith(`${key}/`))
        return reject();
    for (const previous of paths)
      if (
        pathKey.startsWith(`${previous}/`) ||
        previous.startsWith(`${pathKey}/`)
      )
        return reject();
    names.add(key);
    paths.add(pathKey);
  }
}

/**
 * 固定版の子の宣言とgitlinkを読み、名前とパスを検査する。取得元の有無は子ごとに展開の時に確かめる。
 * @trace ARCH-000009
 * @returns 子がなければnull。
 * @failure 観測できない・宣言が不正・Directの配置が通常でない場合は例外。
 */
export function prepareLocalSubmodules(
  repository: Repository,
  root: string,
  commit: string,
  authorize: () => boolean,
) {
  if (!authorize()) return reject();
  const observation = observeCommittedSubmodules(repository, commit);
  if (observation.status !== "observed") return reject();
  if (observation.modules.length === 0) return null;
  const direct = resolveRepositoryGitLayout(root);
  if (
    direct.kind !== "normal_worktree" ||
    direct.gitDirectory.realPath !== path.join(root, ".git")
  )
    return reject();
  const modules: SubmoduleEntry[] = observation.modules.map(
    ({ name, path: relativePath, objectId }) =>
      Object.freeze({ name, path: relativePath, objectId }),
  );
  validateModules(modules);
  return Object.freeze({ modules: Object.freeze(modules) });
}

/** Isolationの専用Git管理場所にある、子の管理用リポジトリの所在と再確認を返す。 @trace ARCH-000009 */
export function worktreeControl(root: string, authorize: () => boolean) {
  if (!authorize()) return reject();
  const layout = resolveRepositoryGitLayout(root);
  if (layout.kind !== "linked_worktree") return reject();
  const gitDirectory = layout.gitDirectory.realPath;
  const originalGitDirectory = directoryIdentity(gitDirectory);
  const originalRoot = directoryIdentity(root);
  const controls = [
    path.join(root, ".git"),
    path.join(gitDirectory, "commondir"),
  ].map((file) =>
    layout.structuralGraph.find(({ realPath }) => realPath === file),
  );
  if (controls.some((control) => !control)) return reject();
  const current = () => {
    if (
      !authorize() ||
      directoryIdentity(gitDirectory) !== originalGitDirectory ||
      directoryIdentity(root) !== originalRoot
    )
      return false;
    for (const control of controls) if (control) verifySnapshot(control);
    return true;
  };
  return { path: path.join(gitDirectory, controlName), current };
}

/** IsolationのGit管理場所に、CRDDが展開した子の管理領域があるかを読む。 @trace ARCH-000009 */
function hasLocalSubmoduleCheckout(worktreeGitDirectory: string) {
  return !isPathAbsent(path.join(worktreeGitDirectory, controlName));
}

/**
 * 親HEADのgitlinkごとに、作業領域の子が展開済みか、どの版かを観測する。
 * @responsibility 子の実ディレクトリと`.git`、所有する管理領域、子のHEADを照合する。
 * @trace ARCH-000009
 * @input worktree: 作業領域の検証済みRepository。directory: その作業ツリー。gitDirectory: その専用Git管理場所。head: 親の現在HEAD。linked: Isolationか。
 * @returns 子の一覧と、同じ子の状態を再観測する確認。不正・観測不能・管理領域の不一致はnull。
 * @effect 読取りとGitの参照解決だけ。展開・取得・書換えをしない。
 * @failure Link・非Directory・`.git`のない非空ディレクトリ・別の管理領域を指す`.git`はnull。
 * @security 子の`.git`は所有する管理領域を指す場合だけ使い、任意のGit管理場所を読まない。
 * @invariant 入れ子の子（孫）は観測しない。1階層だけを扱う。固定コミットのgitlinkは再読取りしない。
 */
export function observeWorkspaceSubmodules(
  worktree: Repository,
  directory: string,
  gitDirectory: string,
  head: string,
  linked: boolean,
) {
  try {
    const committed = observeCommittedSubmodules(worktree, head);
    if (committed.status !== "observed") return null;
    const read = () =>
      readWorkspaceChildren(directory, gitDirectory, committed.modules, linked);
    const submodules = read();
    if (!submodules) return null;
    return Object.freeze({
      submodules,
      // 同じ親HEADのgitlinkは変わらないため、子の状態だけを再観測する。
      current: () => sameChildren(read(), submodules),
    });
  } catch {
    return null;
  }
}

function sameChildren(
  current: readonly WorkspaceSubmodule[] | null,
  original: readonly WorkspaceSubmodule[],
) {
  return (
    current !== null &&
    current.length === original.length &&
    current.every((row, index) => {
      const before = original[index];
      return (
        before !== undefined &&
        row.relativePath === before.relativePath &&
        row.name === before.name &&
        row.gitlink === before.gitlink &&
        row.state === before.state &&
        row.gitKind === before.gitKind &&
        row.head === before.head
      );
    })
  );
}

function readWorkspaceChildren(
  directory: string,
  gitDirectory: string,
  modules: readonly Readonly<{
    path: string;
    name: string;
    objectId: string;
  }>[],
  linked: boolean,
): readonly WorkspaceSubmodule[] | null {
  try {
    const rootIdentity = directoryIdentity(directory);
    const current = () => directoryIdentity(directory) === rootIdentity;
    const result: WorkspaceSubmodule[] = [];
    for (const module of modules) {
      if (!isSafeSubmodulePath(module.name)) return null;
      const unexpanded = () =>
        result.push(
          Object.freeze({
            relativePath: module.path,
            name: module.name,
            gitlink: module.objectId,
            state: "unexpanded" as const,
            gitKind: null,
            head: null,
          }),
        );
      const child = childPath(directory, module.path);
      if (isPathAbsent(child)) {
        unexpanded();
        continue;
      }
      const childIdentity = directoryIdentity(child);
      const marker = path.join(child, ".git");
      if (isPathAbsent(marker)) {
        if (fs.readdirSync(child).length !== 0) return null;
        unexpanded();
        continue;
      }
      const stat = fs.lstatSync(marker, { bigint: true });
      let admin: string;
      let gitKind: "file" | "directory";
      if (stat.isFile() && !stat.isSymbolicLink() && stat.nlink === 1n) {
        const match = /^gitdir: ([^\r\n\0]+)\r?\n?$/u.exec(
          fs.readFileSync(marker, "utf8"),
        );
        if (!match?.[1]) return null;
        // 子の`.git`は、この作業領域が所有する管理領域だけを指してよい。
        const expected = linked
          ? path.join(gitDirectory, controlName, ".git", "modules", module.name)
          : path.join(gitDirectory, "modules", module.name);
        admin = path.resolve(child, match[1]);
        if (admin !== expected) return null;
        gitKind = "file";
      } else if (!linked && stat.isDirectory() && !stat.isSymbolicLink()) {
        // Directで人が置いた従来形式の子だけを受ける。Isolationは所有する管理領域だけを使う。
        admin = marker;
        gitKind = "directory";
      } else return null;
      directoryIdentity(admin);
      const childCurrent = () =>
        current() &&
        childPath(directory, module.path) === child &&
        directoryIdentity(child) === childIdentity;
      if (!childCurrent()) return null;
      const resolved = executeGit(
        child,
        ["rev-parse", "--quiet", "--verify", "HEAD"],
        { gitDirectory: admin },
      );
      if (resolved.error || resolved.signal || !childCurrent()) return null;
      // 子の`.git`を書いた後、checkoutの前に止まった子はHEADがまだない。
      const childHead =
        resolved.status === 0 ? resolved.stdout.toString("ascii").trim() : null;
      if (childHead !== null && childHead.length !== module.objectId.length)
        return null;

      result.push(
        Object.freeze({
          relativePath: module.path,
          name: module.name,
          gitlink: module.objectId,
          // HEADがない子はcheckoutの前に止まった展開であり、未展開として扱う。
          state:
            childHead === null
              ? ("unexpanded" as const)
              : childHead === module.objectId
                ? ("matching" as const)
                : ("different" as const),
          gitKind: childHead === null ? null : gitKind,
          head: childHead,
        }),
      );
    }
    return current() ? Object.freeze(result) : null;
  } catch {
    return null;
  }
}

/** 管理領域の`core.worktree`を読む。未設定はnull。 @trace ARCH-000009 */
function configWorktree(
  control: string,
  directory: string,
  current: () => boolean,
) {
  if (!current()) return reject();
  const observed = executeGit(
    control,
    [
      "config",
      "--local",
      "--no-includes",
      "--null",
      "--get-all",
      "core.worktree",
    ],
    { gitDirectory: directory },
  );
  if (observed.error || observed.signal || observed.stderr.length || !current())
    return reject();
  if (observed.status === 1 && observed.stdout.length === 0) return null;
  const value = observed.stdout.toString("utf8");
  if (observed.status !== 0 || !/^[^\0]+\0$/u.test(value)) return reject();
  const worktree = value.slice(0, -1);
  if (!path.isAbsolute(worktree)) return reject();
  return path.normalize(worktree);
}

function requireChild(
  directory: string,
  admin: string,
  original: string,
  control: string,
  module: SubmoduleEntry,
  current: () => boolean,
) {
  const rootIdentity = directoryIdentity(directory);
  const gitIdentity = directoryIdentity(admin);
  const marker = path.join(directory, ".git");
  const stat = fs.lstatSync(marker, { bigint: true });
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1n)
    return reject();
  const line = fs.readFileSync(marker, "utf8");
  const childCurrent = () => {
    if (
      !current() ||
      directoryIdentity(directory) !== rootIdentity ||
      directoryIdentity(admin) !== gitIdentity
    )
      return false;
    const now = fs.lstatSync(marker, { bigint: true });
    return (
      now.dev === stat.dev &&
      now.ino === stat.ino &&
      now.birthtimeNs === stat.birthtimeNs &&
      now.ctimeNs === stat.ctimeNs &&
      now.mtimeNs === stat.mtimeNs &&
      fs.readFileSync(marker, "utf8") === line
    );
  };
  const match = /^gitdir: ([^\r\n\0]+)\r?\n$/u.exec(line);
  if (
    !match?.[1] ||
    path.resolve(directory, match[1]) !== admin ||
    configWorktree(control, admin, childCurrent) !== original ||
    git(directory, admin, ["rev-parse", "--verify", "HEAD"], childCurrent)
      .toString("ascii")
      .trim() !== module.objectId
  )
    return reject();
  return childCurrent;
}

/**
 * 子の展開先を、書込みの前に一括で確かめる。
 * 展開先が無ければ空のディレクトリとして作り直す。`.git` のない非空ディレクトリは止める。
 */
function prepareDestinations(
  root: string,
  modules: readonly SubmoduleEntry[],
  current: () => boolean,
) {
  for (const module of modules) {
    const destination = childPath(root, module.path);
    if (isPathAbsent(destination)) continue;
    directoryIdentity(destination);
    if (
      isPathAbsent(path.join(destination, ".git")) &&
      fs.readdirSync(destination).length !== 0
    )
      return reject();
  }
  if (!current()) return reject();
  for (const module of modules) {
    const destination = childPath(root, module.path, true);
    if (isPathAbsent(destination)) fs.mkdirSync(destination, { mode: 0o700 });
    directoryIdentity(destination);
  }
}

/** 管理領域が記録した版（所有する子の集合）を読む。記録がなければnull。 */
export function readControlRecord(
  controlPath: string,
  controlGit: string,
  current: () => boolean,
) {
  const recorded = executeGit(
    controlPath,
    ["rev-parse", "--quiet", "--verify", "HEAD"],
    { gitDirectory: controlGit },
  );
  if (recorded.error || recorded.signal || !current()) return reject();
  if (recorded.status !== 0) return null;
  const revision = recorded.stdout.toString("ascii").trim();
  if (!fixedOid.test(revision)) return reject();
  const verified = getRepository(controlPath);
  if (verified.status !== "completed") return reject();
  const saved = observeCommittedSubmodules(verified.capability, revision);
  if (saved.status !== "observed") return reject();
  return {
    revision,
    modules: saved.modules.map(
      ({ name, path: relativePath, objectId }): SubmoduleEntry => ({
        name,
        path: relativePath,
        objectId,
      }),
    ),
  };
}

/** 管理用の宣言を、検査済みの名前とパスだけから作る。URLは使わない固定値とする。 */
function controlDeclaration(modules: readonly SubmoduleEntry[]) {
  return modules
    .map(
      ({ name, path: relativePath }) =>
        `[submodule "${name}"]\n\tpath = "${relativePath}"\n\turl = ./crdd-owned\n`,
    )
    .join("");
}

/**
 * 記録の旧パスに所有する子が残っておらず、管理領域もどの作業ツリーにも結び付いていない場合だけ、記録のパスを移してよい（R4）。
 * 旧パスの`.git`が管理領域を指す・管理領域の`core.worktree`が存在するパスを指す場合は移さない。
 */
function relocatable(
  root: string,
  controlGit: string,
  previous: SubmoduleEntry,
  current: () => boolean,
) {
  const admin = childPath(controlGit, `modules/${previous.name}`);
  const old = childPath(root, previous.path);
  if (!isPathAbsent(old)) {
    directoryIdentity(old);
    const marker = path.join(old, ".git");
    if (!isPathAbsent(marker)) {
      const stat = fs.lstatSync(marker);
      if (!stat.isFile() || stat.isSymbolicLink()) return false;
      const match = /^gitdir: ([^\r\n\0]+)\r?\n?$/u.exec(
        fs.readFileSync(marker, "utf8"),
      );
      if (!match?.[1] || path.resolve(old, match[1]) === admin) return false;
    }
  }
  if (isPathAbsent(admin)) return true;
  directoryIdentity(admin);
  const bound = configWorktree(path.dirname(controlGit), admin, current);
  return bound === null || isPathAbsent(bound);
}

/**
 * 所有する管理用リポジトリの記録（この管理領域が所有する子の集合）を、既存の記録と新しい宣言の和集合へ更新する。
 * 記録は解除するまで残し、子の`.git`を書く前に記録する。
 */
export function ensureControl(
  owner: ReturnType<typeof worktreeControl>,
  declared: readonly SubmoduleEntry[],
  remove: readonly string[] = [],
  root?: string,
) {
  if (!owner.current()) return reject();
  if (isPathAbsent(owner.path)) fs.mkdirSync(owner.path, { mode: 0o700 });
  const originalControl = directoryIdentity(owner.path);
  const current = () =>
    owner.current() && directoryIdentity(owner.path) === originalControl;
  const controlGit = path.join(owner.path, ".git");
  if (isPathAbsent(controlGit))
    git(owner.path, controlGit, ["init", "--quiet", "--template="], current);
  directoryIdentity(controlGit);
  const description = path.join(owner.path, ".gitmodules");
  if (!isPathAbsent(description)) {
    const stat = fs.lstatSync(description);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1)
      return reject();
  }
  const merged = new Map<string, SubmoduleEntry>();
  for (const module of readControlRecord(owner.path, controlGit, current)
    ?.modules ?? [])
    merged.set(module.name, module);
  for (const module of declared) {
    const previous = merged.get(module.name);
    if (
      previous &&
      previous.path !== module.path &&
      !(root && relocatable(root, controlGit, previous, current))
    )
      return reject();
    merged.set(module.name, module);
  }
  for (const name of remove) merged.delete(name);
  const modules = [...merged.values()].sort((left, right) =>
    left.name < right.name ? -1 : left.name > right.name ? 1 : 0,
  );
  validateModules(modules);
  if (!current()) return reject();
  fs.writeFileSync(description, controlDeclaration(modules), { mode: 0o600 });
  // 和集合の宣言とgitlinkから管理用のIndexを作り直す。
  git(owner.path, controlGit, ["read-tree", "--empty"], current);
  git(owner.path, controlGit, ["add", "--force", "--", ".gitmodules"], current);
  for (const module of modules) {
    git(
      owner.path,
      controlGit,
      [
        "update-index",
        "--add",
        "--cacheinfo",
        `160000,${module.objectId},${module.path}`,
      ],
      current,
    );
  }
  const tree = git(owner.path, controlGit, ["write-tree"], current)
    .toString("ascii")
    .trim();
  if (!fixedOid.test(tree)) return reject();
  const head = executeGit(
    owner.path,
    ["rev-parse", "--quiet", "--verify", "HEAD^{tree}"],
    { gitDirectory: controlGit },
  );
  if (head.error || head.signal || !current()) return reject();
  if (head.status === 0 && head.stdout.toString("ascii").trim() === tree)
    return { controlGit, current };
  const commit = git(
    owner.path,
    controlGit,
    [
      "-c",
      "user.name=CRDD",
      "-c",
      "user.email=local@crdd.invalid",
      "commit-tree",
      tree,
      "-m",
      "Owned submodule control",
    ],
    current,
  )
    .toString("ascii")
    .trim();
  if (!fixedOid.test(commit)) return reject();
  git(owner.path, controlGit, ["update-ref", "HEAD", commit], current);
  return { controlGit, current };
}

/** 子の管理領域へ、Directの手元のコピーから固定版だけを取得し、全Entryが通常Fileであることを確かめる。 */
function fetchFixedChild(
  destination: string,
  admin: string,
  module: SubmoduleEntry & { source: ReturnType<typeof localSource> },
  current: () => boolean,
) {
  // 既に同じ版がある管理領域（削除した子の再展開を含む）では取得しない。
  const present = executeGit(
    destination,
    ["rev-parse", "--quiet", "--verify", `${module.objectId}^{commit}`],
    { gitDirectory: admin },
  );
  if (present.error || present.signal || !current()) return reject();
  if (present.status !== 0)
    git(
      destination,
      admin,
      [
        "-c",
        "protocol.allow=never",
        "-c",
        "protocol.file.allow=always",
        "fetch",
        "--quiet",
        "--no-tags",
        "--no-recurse-submodules",
        "--no-write-fetch-head",
        "--no-auto-maintenance",
        "--depth=1",
        "--",
        module.source.directory,
        module.objectId,
      ],
      () => current() && module.source.current(),
    );
  const treeRows = git(
    destination,
    admin,
    ["ls-tree", "--full-tree", "-r", "-z", module.objectId, "--"],
    current,
  )
    .toString("utf8")
    .split("\0");
  if (
    treeRows.pop() !== "" ||
    treeRows.some(
      (row) => !/^100(?:644|755) blob [a-f0-9]{40}\t[^\0]+$/u.test(row),
    )
  )
    return reject();
}

/**
 * Gitlink先に、Directの固定OIDだけを取得した通常の子checkoutを作る。
 * 途中で止まった場合も、同じ呼出しで続きから同じ状態へ合わせる。gitlinkと違う版の子は、変更がない場合だけ固定版へ戻す。
 * @trace ARCH-000009
 * @failure 子に未コミットの変更・未追跡のFileがある、展開先が`.git`のない非空ディレクトリ、取得元が不正な場合は例外。
 */
export function expandLocalSubmodules(
  root: string,
  directRoot: string,
  prepared: PreparedSubmodules,
  authorize: () => boolean,
  only?: string,
  whenMissing: "reject" | "skip" = "reject",
) {
  const owner = worktreeControl(root, authorize);
  // 指定した子だけを展開する。管理用の記録は宣言の全ての子を既存の記録へ加える。
  const selected = prepared.modules.filter(
    ({ path }) => only === undefined || path === only,
  );
  if (only !== undefined && selected.length !== 1) return reject();
  // 取得元の有無は子ごとに確かめ、手元にない子は"skip"なら未展開のまま残す。
  const targets = selected.flatMap((module) => {
    if (!authorize()) return reject();
    if (
      localSubmoduleCommit(directRoot, module.name, module.objectId) ===
      "missing"
    )
      return whenMissing === "skip" ? [] : reject();
    const source = localSource(directRoot, module.name);
    return [{ ...module, source }];
  });
  if (targets.length === 0) return;
  prepareDestinations(root, targets, owner.current);
  const { controlGit, current } = ensureControl(
    owner,
    prepared.modules,
    [],
    root,
  );
  for (const module of targets) {
    const destination = childPath(root, module.path);
    const child = directoryIdentity(destination);
    const childCurrent = () =>
      current() &&
      childPath(root, module.path) === destination &&
      directoryIdentity(destination) === child;
    const admin = childPath(controlGit, `modules/${module.name}`, true);
    const marker = path.join(destination, ".git");
    if (!isPathAbsent(marker)) {
      // 展開済みの子は、所有する管理領域を指す場合だけ版を合わせる。
      const verify = requireOwnedChild(
        destination,
        admin,
        owner.path,
        childCurrent,
      );
      const resolved = executeGit(
        destination,
        ["rev-parse", "--quiet", "--verify", "HEAD"],
        { gitDirectory: admin },
      );
      if (resolved.error || resolved.signal || !verify()) return reject();
      const head =
        resolved.status === 0 ? resolved.stdout.toString("ascii").trim() : null;
      if (head === module.objectId) {
        requireChild(
          destination,
          admin,
          destination,
          owner.path,
          module,
          verify,
        );
        continue;
      }
      const changes = git(
        destination,
        admin,
        ["status", "--porcelain", "--untracked-files=all", "--ignored=no"],
        verify,
      );
      if (changes.length !== 0) return reject();
      fetchFixedChild(destination, admin, module, verify);
      git(
        destination,
        admin,
        [
          "-c",
          "submodule.recurse=false",
          "checkout",
          "--detach",
          "--quiet",
          module.objectId,
        ],
        verify,
      );
      requireChild(destination, admin, destination, owner.path, module, verify);
      continue;
    }
    if (!childCurrent() || fs.readdirSync(destination).length !== 0)
      return reject();
    // 既にある管理領域（`.git` を書く前に止まった展開、削除した子の手元のコピー）は消さずに使う。
    // 別の作業ツリーを指す管理領域は所有物と確かめられないため止める（R2）。
    if (!isPathAbsent(admin)) {
      directoryIdentity(admin);
      const bound = configWorktree(owner.path, admin, childCurrent);
      // 存在しないパスを指す結び付け（記録のパスを移した子、R4）は、下で展開先へ結び直す。
      if (bound !== null && bound !== destination && !isPathAbsent(bound))
        return reject();
    }
    git(destination, admin, ["init", "--quiet", "--template="], childCurrent);
    const originalAdmin = directoryIdentity(admin);
    const adminCurrent = () =>
      childCurrent() &&
      childPath(controlGit, `modules/${module.name}`) === admin &&
      directoryIdentity(admin) === originalAdmin;
    git(
      destination,
      admin,
      ["config", "--local", "core.worktree", destination],
      adminCurrent,
    );
    if (!adminCurrent()) return reject();
    fs.writeFileSync(marker, `gitdir: ${admin}\n`, {
      flag: "wx",
      mode: 0o600,
    });
    fetchFixedChild(destination, admin, module, adminCurrent);
    // 展開先は`.git`だけで、既にある管理領域のIndexに残る項目を新しい版で置き換える。
    git(
      destination,
      admin,
      [
        "-c",
        "submodule.recurse=false",
        "checkout",
        "--detach",
        "--force",
        "--quiet",
        module.objectId,
      ],
      adminCurrent,
    );
    requireChild(
      destination,
      admin,
      destination,
      owner.path,
      module,
      adminCurrent,
    );
  }
}

/** 子の`.git`が所有する管理領域を指し、その管理領域が子の作業ツリーを指すことを確かめる。 */
function requireOwnedChild(
  directory: string,
  admin: string,
  control: string,
  current: () => boolean,
  worktree = directory,
) {
  const rootIdentity = directoryIdentity(directory);
  const gitIdentity = directoryIdentity(admin);
  const marker = path.join(directory, ".git");
  const stat = fs.lstatSync(marker, { bigint: true });
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1n)
    return reject();
  const line = fs.readFileSync(marker, "utf8");
  const match = /^gitdir: ([^\r\n\0]+)\r?\n$/u.exec(line);
  if (!match?.[1] || path.resolve(directory, match[1]) !== admin)
    return reject();
  const owned = () =>
    current() &&
    directoryIdentity(directory) === rootIdentity &&
    directoryIdentity(admin) === gitIdentity &&
    fs.readFileSync(marker, "utf8") === line;
  if (configWorktree(control, admin, owned) !== worktree) return reject();
  return owned;
}

/** 同一Workspaceに属すると観測できる子だけを、標準deinitで退役させる。 @trace ARCH-000009 */
function deinitializeLocalSubmodules(
  root: string,
  expectedHead: string,
  issued: () => void,
  authorize: () => boolean,
) {
  const owner = worktreeControl(root, authorize);
  if (isPathAbsent(owner.path)) return;
  const originalControl = directoryIdentity(owner.path);
  const current = () =>
    owner.current() && directoryIdentity(owner.path) === originalControl;
  const privateGit = path.join(owner.path, ".git");
  const linked = getRepository(root);
  if (linked.status !== "completed") return reject();
  const expected = observeCommittedSubmodules(linked.capability, expectedHead);
  const recorded = isPathAbsent(privateGit)
    ? null
    : executeGit(owner.path, ["rev-parse", "--quiet", "--verify", "HEAD"], {
        gitDirectory: privateGit,
      });
  if (recorded && (recorded.error || recorded.signal || !current()))
    return reject();
  if (recorded?.status !== 0) {
    // 管理用の版を記録する前に止まった展開では、子の`.git`はまだ書かれていない。
    if (expected.status !== "observed") return reject();
    for (const module of expected.modules) {
      const active = childPath(root, module.path);
      if (isPathAbsent(active)) continue;
      directoryIdentity(active);
      if (!isPathAbsent(path.join(active, ".git"))) return reject();
    }
    return;
  }
  // 記録はこの管理領域が所有する子の集合（解除するまで残す）。親の宣言との完全一致は求めず、
  // 子ごとに`.git`ファイルと管理領域が互いを指すことを確かめて解除する（R1）。
  const record = readControlRecord(owner.path, privateGit, current);
  if (!record) return reject();
  const { revision } = record;
  for (const module of record.modules) {
    const active = childPath(root, module.path);
    const staged = childPath(owner.path, module.path);
    const admin = childPath(privateGit, `modules/${module.name}`);
    if (isPathAbsent(admin)) {
      if (!isPathAbsent(staged)) return reject();
      // 展開しなかった子・展開先もない子（R3）。
      if (isPathAbsent(active)) continue;
      // `.git`のない中身は利用者の内容として触らない（M1）。
      directoryIdentity(active);
      continue;
    }
    directoryIdentity(admin);
    // 削除した子（作業ツリーから外し、管理領域だけが手元のコピーとして残る）は解除済み（R4）。
    if (isPathAbsent(active) && isPathAbsent(staged)) continue;
    // `.git` を書く前に止まった子は、作業ツリー側に展開物がない。
    // `.git`のない非空ディレクトリは利用者の内容（外した後に置いたもの等）として触らない（M1）。
    if (
      !isPathAbsent(active) &&
      isPathAbsent(staged) &&
      isPathAbsent(path.join(active, ".git"))
    ) {
      directoryIdentity(active);
      continue;
    }
    // `.git` を書いた後、checkoutの前に止まった子は、所有を確かめて`.git`だけを外す。
    if (!isPathAbsent(active) && isPathAbsent(staged)) {
      const owned = requireOwnedChild(active, admin, owner.path, current);
      const head = executeGit(
        active,
        ["rev-parse", "--quiet", "--verify", "HEAD"],
        { gitDirectory: admin },
      );
      if (head.error || head.signal || !owned()) return reject();
      if (head.status !== 0) {
        const entries = fs.readdirSync(active);
        if (entries.length !== 1 || entries[0] !== ".git") return reject();
        issued();
        if (!owned()) return reject();
        fs.unlinkSync(path.join(active, ".git"));
        continue;
      }
    }
    if (!isPathAbsent(active)) {
      if (!isPathAbsent(staged)) return reject();
      // 破棄では子の版を問わず、所有する管理領域を指す子だけを退避する。
      const verify = requireOwnedChild(active, admin, owner.path, current);
      if (!verify()) return reject();
      issued();
      childPath(owner.path, module.path, true);
      if (!verify() || !isPathAbsent(staged)) return reject();
      fs.renameSync(active, staged);
    }
    if (isPathAbsent(staged)) return reject();
    directoryIdentity(staged);
    if (
      fs.readdirSync(staged).length === 0 &&
      configWorktree(owner.path, admin, current) === null
    )
      continue;
    const sameChild = requireOwnedChild(
      staged,
      admin,
      owner.path,
      current,
      active,
    );
    if (!sameChild() || !isPathAbsent(active)) return reject();
    issued();
    // 再展開の途中で管理用のIndexや宣言が空・一部だけでも、記録済みの版だけを根拠に解除する（R5）。
    git(owner.path, privateGit, ["read-tree", revision], current);
    git(
      owner.path,
      privateGit,
      ["checkout-index", "--force", "--", ".gitmodules"],
      current,
    );
    git(
      owner.path,
      privateGit,
      [
        "-c",
        "protocol.allow=never",
        "submodule",
        "deinit",
        "--force",
        "--",
        module.path,
      ],
      current,
    );
    directoryIdentity(staged);
    if (
      !isPathAbsent(active) ||
      fs.readdirSync(staged).length !== 0 ||
      configWorktree(owner.path, admin, current) !== null
    )
      return reject();
  }
}

/**
 * Directで`.git`はあるがHEADがない子の管理領域を返す。`.git`がなければfalse、所有を確かめられなければnull。
 * `.git`ファイルが所有する管理領域を指す場合だけ受ける。ディレクトリ形式はnull。
 */
function headlessChildAdmin(root: string, row: WorkspaceSubmodule) {
  if (row.state !== "unexpanded" || row.head !== null) return false;
  try {
    const child = childPath(root, row.relativePath);
    const marker = path.join(child, ".git");
    let stat: fs.Stats;
    try {
      stat = fs.lstatSync(marker);
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === "ENOENT" ? false : null;
    }
    // 従来形式（`.git`がディレクトリ）の子は版の有無を所有する管理領域で確かめられないため、
    // 変更ありと誤って案内せず、確認できないとして止める。人が子を直す。
    if (stat.isSymbolicLink() || !stat.isFile()) return null;
    const match = /^gitdir: ([^\r\n\0]+)\r?\n?$/u.exec(
      fs.readFileSync(marker, "utf8"),
    );
    const admin = match?.[1] ? path.resolve(child, match[1]) : null;
    return admin === path.join(root, ".git", "modules", row.name)
      ? { child, admin }
      : null;
  } catch {
    return null;
  }
}

/**
 * 子の作業ツリーの変更を、所有を確かめた管理領域で三値に分けて観測する。
 * "unknown"は確かめられなかったことを示し、変更ありとも変更なしとも扱わない。
 */
export function childChanges(child: string, admin: string) {
  try {
    const changes = executeGit(
      child,
      ["status", "--porcelain", "--untracked-files=all", "--ignored=no"],
      { gitDirectory: admin },
    );
    if (
      changes.error !== undefined ||
      changes.signal !== null ||
      changes.status !== 0
    )
      return "unknown" as const;
    return changes.stdout.length === 0
      ? ("clean" as const)
      : ("changed" as const);
  } catch {
    return "unknown" as const;
  }
}

/**
 * 指定した子を、手元のコピーから親HEADのgitlinkの版へ展開する（版違いの子はそろえる）。
 * @responsibility 未展開と版違いを作業領域の種類によらず同じ操作で扱い、変更のある子は動かさない。
 * @trace ARCH-000009
 * @input root: Directの所在。directory・gitDirectory: 対象の作業ツリーとその専用Git管理場所。head: その親HEAD。rows: 観測した子。linked: Isolationか。relativePath: 展開する子。
 * @returns "expanded"（gitlinkどおりになった）、"missing"（版が手元にない）、"changed"（子に未コミットの変更・未追跡のファイルがあると確かめた）、"not_found"（親HEADにない子）。
 *   変更の有無を確かめられない子（Directの従来形式の子を含む）は例外で止め、上位は確認できないとして扱う。
 * @precondition 上位が同じ作業領域のGit書込みと排他している。
 * @effect 子の作業ツリーと所有する管理領域、Directでは子の登録設定へ書き込む。通信しない。ステージ・コミットしない。
 * @failure 子の変更の有無を確かめられない（Directの従来形式の子を含む）、取得元の不正、DirectのIndexとHEADのgitlinkの不一致、途中の失敗は例外。途中で止まっても同じ呼出しで続きから行う。
 * @invariant gitlinkを変えない。指定していない子を動かさない。
 */
export function expandWorkspaceSubmodule(
  repository: Repository,
  root: string,
  directory: string,
  gitDirectory: string,
  head: string,
  rows: readonly WorkspaceSubmodule[],
  linked: boolean,
  relativePath: string,
  authorize: () => boolean,
) {
  const row = rows.find((entry) => entry.relativePath === relativePath);
  if (!row) return "not_found" as const;
  if (row.state === "matching") return "expanded" as const;
  if (localSubmoduleCommit(root, row.name, row.gitlink) === "missing")
    return "missing" as const;
  if (row.state === "different") {
    // 変更を確かめた子だけを"changed"にし、確かめられない子（従来形式を含む）は止める。
    const changes = workspaceSubmoduleChanges(
      directory,
      gitDirectory,
      row,
      linked,
    );
    if (changes === "changed") return "changed" as const;
    if (changes === "unknown") return reject();
  }
  if (!authorize()) return reject();
  if (linked) {
    const prepared = prepareLocalSubmodules(repository, root, head, authorize);
    if (!prepared) return reject();
    expandLocalSubmodules(
      directory,
      root,
      prepared,
      authorize,
      row.relativePath,
    );
    return "expanded" as const;
  }
  const direct = resolveRepositoryGitLayout(root);
  if (
    directory !== root ||
    direct.kind !== "normal_worktree" ||
    direct.gitDirectory.realPath !== path.join(root, ".git")
  )
    return reject();
  if (!workingDeclarationMatches(repository, root, head)) return reject();
  // `submodule update` はIndexのgitlinkを使うため、HEADと同じ版の子だけを扱う。
  const staged = executeGit(root, [
    "ls-files",
    "--stage",
    "-z",
    "--",
    row.relativePath,
  ]);
  if (staged.error || staged.signal || staged.status !== 0) return reject();
  const match = /^160000 ([a-f0-9]{40}) 0\t(.+)\0$/u.exec(
    staged.stdout.toString("utf8"),
  );
  if (match?.[1] !== row.gitlink || match[2] !== row.relativePath)
    return reject();
  const headless = headlessChildAdmin(root, row);
  if (headless === null) return reject();
  if (headless) {
    // 管理領域はあるがHEADがない子（孤立ブランチ等）は `submodule update` が現在の版を読めない。
    // 観測で所有を確かめた管理領域だけを使い、子の中でgitlinkの版へ切り替える。
    // 子の変更を上書きする場合はGitが拒否するため、変更が残る子は戻さずに止める。
    const { child, admin } = headless;
    const switched = executeGit(
      child,
      [
        "-c",
        "protocol.allow=never",
        "-c",
        "submodule.recurse=false",
        "checkout",
        "--detach",
        "--quiet",
        row.gitlink,
      ],
      { gitDirectory: admin },
    );
    if (!authorize()) return reject();
    if (switched.error || switched.signal || switched.status !== 0)
      return childChanges(child, admin) === "changed"
        ? ("changed" as const)
        : reject();
    return "expanded" as const;
  }
  const result = executeGit(root, [
    "-c",
    "protocol.allow=never",
    "-c",
    "protocol.file.allow=never",
    "-c",
    "submodule.recurse=false",
    "submodule",
    "update",
    "--init",
    "--no-fetch",
    // 子ごとの更新方式の設定（任意コマンドを含む）を使わず、checkoutだけを行う。
    "--checkout",
    "--",
    row.relativePath,
  ]);
  if (result.error || result.signal || result.status !== 0 || !authorize())
    return reject();
  return "expanded" as const;
}

/**
 * Directの作業ツリーの`.gitmodules`が、親HEADの宣言と同じかを読む。
 * `submodule update` は作業ツリーの宣言から名前とURLを登録するため、確認した宣言と違えば使わない。
 * @trace ARCH-000009
 */
export function workingDeclarationMatches(
  repository: Repository,
  root: string,
  head: string,
) {
  try {
    const committed = readCommitFile(repository, {
      commit: head,
      path: ".gitmodules",
    });
    const file = path.join(root, ".gitmodules");
    const stat = fs.lstatSync(file);
    if (committed.status !== "read" || !stat.isFile() || stat.isSymbolicLink())
      return false;
    // Windowsの改行の自動変換による差だけは同じ宣言とみなす。
    const normalize = (bytes: Buffer | Uint8Array) =>
      Buffer.from(bytes).toString("utf8").replace(/\r\n/gu, "\n");
    return normalize(fs.readFileSync(file)) === normalize(committed.bytes);
  } catch {
    return false;
  }
}

/** gitlinkの版が手元のコピーにない子があるかを判定する。通信しない。 @trace ARCH-000009 */
export function missingWorkspaceSubmoduleCommits(
  root: string,
  rows: readonly WorkspaceSubmodule[],
) {
  return rows.some(
    ({ state, name, gitlink }) =>
      state !== "matching" &&
      localSubmoduleCommit(root, name, gitlink) === "missing",
  );
}

/** 子の変更を三値で返す。従来形式（`.git`がディレクトリ）の子は所有する管理領域で確かめられないため"unknown"。 */
function workspaceSubmoduleChanges(
  directory: string,
  gitDirectory: string,
  row: WorkspaceSubmodule,
  linked: boolean,
) {
  try {
    if (row.gitKind !== "file") return "unknown" as const;
    const child = childPath(directory, row.relativePath);
    const admin = linked
      ? path.join(gitDirectory, controlName, ".git", "modules", row.name)
      : path.join(gitDirectory, "modules", row.name);
    return childChanges(child, admin);
  } catch {
    return "unknown" as const;
  }
}
