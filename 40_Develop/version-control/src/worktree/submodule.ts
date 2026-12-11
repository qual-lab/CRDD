/**
 * 専用Worktreeのサブモジュールを固定版で用意し、同じ所有物だけを解除する。
 * @responsibility ローカルのGitオブジェクトから固定コミットを展開し、展開済みの資源を片付ける。
 * @packageDocumentation
 * @trace ARCH-000009
 * @boundary ローカルGit。公開操作と作業領域の利用調停は上位が所有する。
 */
import fs from "node:fs";
import path from "node:path";
import { executeGit } from "../git/execute.ts";
import { readCommitFile } from "../repository/files.ts";
import {
  resolveRepositoryGitLayout,
  verifySnapshot,
} from "../repository/layout.ts";
import { getRepository, type Repository } from "../repository/location.ts";
import { observeCommittedSubmodules } from "../repository/submodule.ts";

const controlName = "crdd-submodule-control";
const failure = "worktree_submodule_unavailable";
const fixedOid = /^[a-f0-9]{40}$/u;
type Module = Readonly<{ path: string; name: string; objectId: string }>;

function reject(): never {
  throw Error(failure);
}

function identity(directory: string) {
  const observed = fs.lstatSync(directory, { bigint: true });
  if (
    !observed.isDirectory() ||
    observed.isSymbolicLink() ||
    fs.realpathSync.native(directory) !== directory
  )
    return reject();
  return `${observed.dev}:${observed.ino}:${observed.birthtimeNs}`;
}

function absent(file: string) {
  try {
    fs.lstatSync(file);
    return false;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return true;
  }
}

function safeName(value: string) {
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

function childPath(root: string, relativePath: string, createParents = false) {
  if (!safeName(relativePath)) return reject();
  const segments = relativePath.split("/");
  const file = segments.pop();
  if (!file) return reject();
  identity(root);
  let directory = root;
  for (const segment of segments) {
    directory = path.join(directory, segment);
    if (createParents && absent(directory))
      fs.mkdirSync(directory, { mode: 0o700 });
    if (!createParents && absent(directory))
      return path.join(root, relativePath);
    identity(directory);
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

function localSource(root: string, name: string) {
  const directGit = path.join(root, ".git");
  const directory = childPath(directGit, `modules/${name}`);
  const original = identity(directory);
  const objects = path.join(directory, "objects");
  const originalObjects = identity(objects);
  const localObjects = () => {
    if (
      identity(directory) !== original ||
      identity(objects) !== originalObjects ||
      !absent(path.join(directory, "commondir"))
    )
      return reject();
    const info = path.join(objects, "info");
    if (!absent(info)) {
      identity(info);
      if (
        !absent(path.join(info, "alternates")) ||
        !absent(path.join(info, "http-alternates"))
      )
        return reject();
    }
    const pack = path.join(objects, "pack");
    if (!absent(pack)) {
      identity(pack);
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
  if (!safeName(name)) return reject();
  if (absent(childPath(path.join(root, ".git"), `modules/${name}`)))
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

/**
 * 共有Git設定を書き込まず、明示登録の子の取得元だけを先に固定する。
 * @trace ARCH-000009
 * @input whenMissing: 手元に無い子があるとき、"reject"は拒否し、"skip"は展開せずnullを返す。
 */
export function prepareLocalSubmodules(
  repository: Repository,
  root: string,
  commit: string,
  authorize = () => true,
  whenMissing: "reject" | "skip" = "reject",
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
  // 手元に無い子があれば、作成を止めずに未展開のまま渡せる。
  if (
    whenMissing === "skip" &&
    observation.modules.some(
      ({ name, objectId }) =>
        localSubmoduleCommit(root, name, objectId) === "missing",
    )
  )
    return null;
  const names = new Set<string>();
  const modules = observation.modules.map(
    ({ name, path: relativePath, objectId }) => {
      const key = name.toUpperCase();
      if (!safeName(name) || names.has(key)) return reject();
      for (const previous of names)
        if (key.startsWith(`${previous}/`) || previous.startsWith(`${key}/`))
          return reject();
      names.add(key);
      if (!authorize()) return reject();
      const source = localSource(root, name);
      const resolved = git(
        root,
        source.directory,
        ["rev-parse", "--verify", `${objectId}^{commit}`],
        () => authorize() && source.current(),
      )
        .toString("ascii")
        .trim();
      if (resolved !== objectId) return reject();
      return { name, path: relativePath, objectId, source };
    },
  );
  const declaration = readCommitFile(repository, {
    commit,
    path: ".gitmodules",
  });
  if (!declaration) return reject();
  return { modules, declaration: declaration.bytes };
}

function worktreeControl(root: string, authorize: () => boolean) {
  if (!authorize()) return reject();
  const layout = resolveRepositoryGitLayout(root);
  if (layout.kind !== "linked_worktree") return reject();
  const gitDirectory = layout.gitDirectory.realPath;
  const originalGitDirectory = identity(gitDirectory);
  const originalRoot = identity(root);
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
      identity(gitDirectory) !== originalGitDirectory ||
      identity(root) !== originalRoot
    )
      return false;
    for (const control of controls) if (control) verifySnapshot(control);
    return true;
  };
  return { path: path.join(gitDirectory, controlName), current };
}

/** IsolationのGit管理場所に、CRDDが展開した子の管理領域があるかを読む。 @trace ARCH-000009 */
export function hasLocalSubmoduleCheckout(worktreeGitDirectory: string) {
  return !absent(path.join(worktreeGitDirectory, controlName));
}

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
    const rootIdentity = identity(directory);
    const current = () => identity(directory) === rootIdentity;
    const result: WorkspaceSubmodule[] = [];
    for (const module of modules) {
      if (!safeName(module.name)) return null;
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
      if (absent(child)) {
        unexpanded();
        continue;
      }
      const childIdentity = identity(child);
      const marker = path.join(child, ".git");
      if (absent(marker)) {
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
      identity(admin);
      const childCurrent = () =>
        current() &&
        childPath(directory, module.path) === child &&
        identity(child) === childIdentity;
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
  module: Module,
  current: () => boolean,
) {
  const rootIdentity = identity(directory);
  const gitIdentity = identity(admin);
  const marker = path.join(directory, ".git");
  const stat = fs.lstatSync(marker, { bigint: true });
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1n)
    return reject();
  const line = fs.readFileSync(marker, "utf8");
  const childCurrent = () => {
    if (
      !current() ||
      identity(directory) !== rootIdentity ||
      identity(admin) !== gitIdentity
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
  modules: readonly Module[],
  current: () => boolean,
) {
  for (const module of modules) {
    const destination = childPath(root, module.path);
    if (absent(destination)) continue;
    identity(destination);
    if (
      absent(path.join(destination, ".git")) &&
      fs.readdirSync(destination).length !== 0
    )
      return reject();
  }
  if (!current()) return reject();
  for (const module of modules) {
    const destination = childPath(root, module.path, true);
    if (absent(destination)) fs.mkdirSync(destination, { mode: 0o700 });
    identity(destination);
  }
}

/**
 * 所有する管理用リポジトリを、固定版の宣言とgitlinkへ合わせる。
 * 既にある場合は同じ内容なら使い、途中で止まった状態なら同じ内容で作り直す。
 */
function ensureControl(
  owner: ReturnType<typeof worktreeControl>,
  prepared: NonNullable<ReturnType<typeof prepareLocalSubmodules>>,
) {
  if (!owner.current()) return reject();
  if (absent(owner.path)) fs.mkdirSync(owner.path, { mode: 0o700 });
  const originalControl = identity(owner.path);
  const current = () =>
    owner.current() && identity(owner.path) === originalControl;
  const controlGit = path.join(owner.path, ".git");
  if (absent(controlGit))
    git(owner.path, controlGit, ["init", "--quiet", "--template="], current);
  identity(controlGit);
  const description = path.join(owner.path, ".gitmodules");
  if (!absent(description)) {
    const stat = fs.lstatSync(description);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1)
      return reject();
  }
  if (!current()) return reject();
  fs.writeFileSync(description, prepared.declaration, { mode: 0o600 });
  // 前回の宣言の項目を残さず、今回の宣言とgitlinkだけから作り直す。
  git(owner.path, controlGit, ["read-tree", "--empty"], current);
  git(owner.path, controlGit, ["add", "--force", "--", ".gitmodules"], current);
  for (const module of prepared.modules) {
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
  module: Module & { source: ReturnType<typeof localSource> },
  current: () => boolean,
) {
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
  prepared: NonNullable<ReturnType<typeof prepareLocalSubmodules>>,
  authorize = () => true,
  only?: string,
) {
  const owner = worktreeControl(root, authorize);
  // 指定した子だけを展開する。管理用の宣言とgitlinkは全ての子から作る。
  const targets = prepared.modules.filter(
    ({ path }) => only === undefined || path === only,
  );
  if (only !== undefined && targets.length !== 1) return reject();
  prepareDestinations(root, targets, owner.current);
  const { controlGit, current } = ensureControl(owner, prepared);
  for (const module of targets) {
    const destination = childPath(root, module.path);
    const child = identity(destination);
    const childCurrent = () =>
      current() &&
      childPath(root, module.path) === destination &&
      identity(destination) === child;
    const admin = childPath(controlGit, `modules/${module.name}`, true);
    const marker = path.join(destination, ".git");
    if (!absent(marker)) {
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
    // `.git` を書く前に止まった管理領域は、所有物として作り直す。
    if (!absent(admin)) {
      identity(admin);
      if (!childCurrent()) return reject();
      fs.rmSync(admin, { recursive: true });
    }
    git(destination, admin, ["init", "--quiet", "--template="], childCurrent);
    const originalAdmin = identity(admin);
    const adminCurrent = () =>
      childCurrent() &&
      childPath(controlGit, `modules/${module.name}`) === admin &&
      identity(admin) === originalAdmin;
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
  const rootIdentity = identity(directory);
  const gitIdentity = identity(admin);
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
    identity(directory) === rootIdentity &&
    identity(admin) === gitIdentity &&
    fs.readFileSync(marker, "utf8") === line;
  if (configWorktree(control, admin, owned) !== worktree) return reject();
  return owned;
}

/** 同一Workspaceに属すると観測できる子だけを、標準deinitで退役させる。 @trace ARCH-000009 */
export function deinitializeLocalSubmodules(
  root: string,
  expectedHead: string,
  issued: () => void,
  authorize = () => true,
) {
  const owner = worktreeControl(root, authorize);
  if (absent(owner.path)) return;
  const originalControl = identity(owner.path);
  const current = () =>
    owner.current() && identity(owner.path) === originalControl;
  const privateGit = path.join(owner.path, ".git");
  const linked = getRepository(root);
  if (linked.status !== "completed") return reject();
  const expected = observeCommittedSubmodules(linked.capability, expectedHead);
  const recorded = absent(privateGit)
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
      if (absent(active)) continue;
      identity(active);
      if (!absent(path.join(active, ".git"))) return reject();
    }
    return;
  }
  const verified = getRepository(owner.path);
  if (verified.status !== "completed") return reject();
  const revision = recorded.stdout.toString("ascii").trim();
  const saved = observeCommittedSubmodules(verified.capability, revision);
  if (
    saved.status !== "observed" ||
    expected.status !== "observed" ||
    saved.modules.length === 0 ||
    JSON.stringify(saved.modules) !== JSON.stringify(expected.modules)
  )
    return reject();
  for (const module of saved.modules) {
    const active = childPath(root, module.path);
    const staged = childPath(owner.path, module.path);
    const admin = childPath(privateGit, `modules/${module.name}`);
    if (absent(admin)) {
      if (!absent(staged) || absent(active)) return reject();
      identity(active);
      if (fs.readdirSync(active).length !== 0) return reject();
      continue;
    }
    identity(admin);
    // `.git` を書く前に止まった子は、作業ツリー側に展開物がない。
    if (
      !absent(active) &&
      absent(staged) &&
      absent(path.join(active, ".git"))
    ) {
      identity(active);
      if (fs.readdirSync(active).length !== 0) return reject();
      continue;
    }
    // `.git` を書いた後、checkoutの前に止まった子は、所有を確かめて`.git`だけを外す。
    if (!absent(active) && absent(staged)) {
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
    if (!absent(active)) {
      if (!absent(staged)) return reject();
      // 破棄では子の版を問わず、所有する管理領域を指す子だけを退避する。
      const verify = requireOwnedChild(active, admin, owner.path, current);
      if (!verify()) return reject();
      issued();
      childPath(owner.path, module.path, true);
      if (!verify() || !absent(staged)) return reject();
      fs.renameSync(active, staged);
    }
    if (absent(staged)) return reject();
    identity(staged);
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
    if (!sameChild() || !absent(active)) return reject();
    issued();
    // 再展開の途中で管理用のIndexが空・一部だけでも、記録済みの版だけを根拠に解除する。
    git(owner.path, privateGit, ["read-tree", revision], current);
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
    identity(staged);
    if (
      !absent(active) ||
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
function childChanges(child: string, admin: string) {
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
  authorize = () => true,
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
    expandLocalSubmodules(directory, prepared, authorize, row.relativePath);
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
    if (!committed || !stat.isFile() || stat.isSymbolicLink()) return false;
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

/** 子の作業ツリーに未コミットの変更・未追跡のFileがあるかを読む。観測できない場合はtrue。 @trace ARCH-000009 */
export function workspaceSubmoduleHasChanges(
  directory: string,
  gitDirectory: string,
  row: WorkspaceSubmodule,
  linked: boolean,
) {
  // 確かめられない場合も変更ありとして扱う（安全側）。手動の展開は三値を使い分ける。
  return (
    workspaceSubmoduleChanges(directory, gitDirectory, row, linked) !== "clean"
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
