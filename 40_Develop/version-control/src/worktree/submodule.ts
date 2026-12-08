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
    keys
      .split("\0")
      .some((key) =>
        /^(?:include(?:if)?\.|extensions\.|uploadpack\.|remote\..*\.promisor$)/iu.test(
          key,
        ),
      )
  )
    return reject();
  return { directory, current: check };
}

/** 共有Git設定を書き込まず、明示登録の子の取得元だけを先に固定する。 @trace ARCH-000009 */
export function prepareLocalSubmodules(
  repository: Repository,
  root: string,
  commit: string,
  authorize = () => true,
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

/** 専用のGit管理場所があるIsolationは、子の供給境界が整うまで起動へ渡さない。 @trace ARCH-000009 */
export function hasLocalSubmoduleCheckout(worktreeGitDirectory: string) {
  return !absent(path.join(worktreeGitDirectory, controlName));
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

/** Gitlink先に、Directの固定OIDだけを取得した通常の子checkoutを作る。 @trace ARCH-000009 */
export function expandLocalSubmodules(
  root: string,
  prepared: NonNullable<ReturnType<typeof prepareLocalSubmodules>>,
  authorize = () => true,
) {
  const owner = worktreeControl(root, authorize);
  if (!owner.current() || !absent(owner.path)) return reject();
  fs.mkdirSync(owner.path, { mode: 0o700 });
  const originalControl = identity(owner.path);
  const current = () =>
    owner.current() && identity(owner.path) === originalControl;
  const controlGit = path.join(owner.path, ".git");
  git(owner.path, controlGit, ["init", "--quiet", "--template="], current);
  const description = path.join(owner.path, ".gitmodules");
  if (!current()) return reject();
  fs.writeFileSync(description, prepared.declaration, {
    flag: "wx",
    mode: 0o600,
  });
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

  for (const module of prepared.modules) {
    const destination = childPath(root, module.path);
    const child = identity(destination);
    const childCurrent = () =>
      current() &&
      childPath(root, module.path) === destination &&
      identity(destination) === child;
    if (!childCurrent() || fs.readdirSync(destination).length !== 0)
      return reject();
    const admin = childPath(controlGit, `modules/${module.name}`, true);
    if (!childCurrent() || !absent(admin)) return reject();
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
    fs.writeFileSync(path.join(destination, ".git"), `gitdir: ${admin}\n`, {
      flag: "wx",
      mode: 0o600,
    });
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
      () => adminCurrent() && module.source.current(),
    );
    const treeRows = git(
      destination,
      admin,
      ["ls-tree", "--full-tree", "-r", "-z", module.objectId, "--"],
      adminCurrent,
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
  const verified = getRepository(owner.path);
  const linked = getRepository(root);
  if (verified.status !== "completed" || linked.status !== "completed")
    return reject();
  const revision = git(
    owner.path,
    privateGit,
    ["rev-parse", "--verify", "HEAD"],
    current,
  )
    .toString("ascii")
    .trim();
  const saved = observeCommittedSubmodules(verified.capability, revision);
  const expected = observeCommittedSubmodules(linked.capability, expectedHead);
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
    if (!absent(active)) {
      if (!absent(staged)) return reject();
      const verify = requireChild(
        active,
        admin,
        active,
        owner.path,
        module,
        current,
      );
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
    const sameChild = requireChild(
      staged,
      admin,
      active,
      owner.path,
      module,
      current,
    );
    if (!sameChild() || !absent(active)) return reject();
    issued();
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
