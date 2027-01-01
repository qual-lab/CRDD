/**
 * 固定コミットのGitlinkと宣言の対応をローカル実Gitで反証する。
 * @packageDocumentation
 * @responsibility 固定されたgitlinkの観測と、サブモジュールを展開・破棄する範囲を確認する。
 * @trace RFD-IT-029
 * @level IT
 * @boundary 合成リポジトリとVersion Control内部の読取り。
 */
import { fixtureGitEnv } from "../support/fixture-git.ts";
import assert from "node:assert/strict";
import childProcess, { execFileSync, spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { registerRepositoryLocalIgnore } from "../../src/ignore.ts";
import { getRepository } from "../../src/location.ts";
import { observeCommittedSubmodules } from "../../src/read.ts";
import { workspaceWorktreeTarget } from "../../src/worktree.ts";
import { createWorktree, removeWorktree } from "../../src/checkout.ts";
import { mergeWorkspaceCommit } from "../../src/merge.ts";
import {
  assessWorkspacePlacement,
  expandWorkspaceSubmoduleAt,
  listWorkspaceSubmodules,
} from "../../src/placement.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

/** 本番の入口で配置を判定し、使える場合の配置だけを取り出す。拒否はnull。 */
function readyPlacement(...input: Parameters<typeof assessWorkspacePlacement>) {
  const assessed = assessWorkspacePlacement(...input);
  return assessed.status === "ready" ? assessed.placement : null;
}

/** 旧来の「Isolationから正本へ」の取り込みを、一般化した取り込みの入力で呼ぶ。 */
function mergeIntoDirect(
  repository: Parameters<typeof mergeWorkspaceCommit>[0],
  sourceWorkspaceId: string,
  sourceCommit: string,
  authorize: () => boolean,
) {
  return mergeWorkspaceCommit(
    repository,
    {
      workspaceId: "direct",
      sourceWorkspaceId,
      sourceCommit,
      identity: { name: "Fixture", email: "fixture@example.invalid" },
    },
    authorize,
  );
}

/** 子deps/libを手元のコピーから展開する。 */
function expandChild(
  root: string,
  workspaceId: string,
  authorize: () => boolean = () => true,
) {
  const repository = getRepository(root);
  if (repository.status !== "completed")
    throw Error("fixture_repository_invalid");
  return expandWorkspaceSubmoduleAt(
    repository.capability,
    workspaceId,
    "deps/lib",
    authorize,
  );
}

/** 子の一覧の状態だけを返す。観測できなければnull。 */
function childStates(root: string, workspaceId: string) {
  return (
    listWorkspaceSubmodules(root, workspaceId)?.submodules.map(
      ({ state }) => state,
    ) ?? null
  );
}

/** 配置を使えない理由。使える場合はnull。 */
function placementRefusal(root: string, workspaceId: string) {
  const assessed = assessWorkspacePlacement(
    root,
    workspaceId,
    "standalone_task",
  );
  return assessed.status === "blocked" ? assessed.reason : null;
}

function fixture(t: TestContext) {
  const area = createRepositoryTestDirectory("vc-submodule-observation-");
  const root = area.path;
  t.after(area.cleanup);
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        root,
        "-c",
        "core.autocrlf=false",
        "-c",
        "core.hooksPath=.git/fixture-hooks-disabled",
        "-c",
        "commit.gpgSign=false",
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.invalid",
        ...args,
      ],
      {
        env: fixtureGitEnv(root, args),
        encoding: "utf8",
        windowsHide: true,
      },
    ).trim();
  git("init", "--quiet", "--object-format=sha1");
  const commit = () => {
    git("commit", "--quiet", "--allow-empty", "-m", "Submodule fixture");
    return git("rev-parse", "HEAD");
  };
  const submodule = (relativePath: string, objectId: string) =>
    git(
      "update-index",
      "--add",
      "--cacheinfo",
      `160000,${objectId},${relativePath}`,
    );
  const declare = (body: string) => {
    fs.writeFileSync(path.join(root, ".gitmodules"), body);
    git("add", "--", ".gitmodules");
  };
  const empty = commit();
  const repository = getRepository(root);
  assert.equal(repository.status, "completed");
  if (repository.status !== "completed")
    throw Error("fixture_repository_invalid");
  return {
    root,
    git,
    commit,
    submodule,
    declare,
    empty,
    repository: repository.capability,
  };
}

/** WorktreeやIndexではなく、元コミットの表記と子OIDだけを使う。 @trace RFD-IT-029 */
test("固定コミットの宣言・Gitlinkだけを同じ版から読む", (t) => {
  const f = fixture(t);
  const child = "1".repeat(40);
  const relativePath = "依存/Case File";
  f.submodule(relativePath, child);
  f.declare(
    `[submodule "Bundle.Mixed.Case"]\n\tpath = "${relativePath}"\n\turl = ../Mixed/Child.git\n\tbranch = not-used\n`,
  );
  const parent = f.commit();
  f.submodule(relativePath, "2".repeat(40));
  f.declare(
    `[submodule "Body.Other"]\n\tpath = "${relativePath}"\n\turl = ./different.git\n`,
  );
  const later = f.commit();
  fs.writeFileSync(path.join(f.root, ".gitmodules"), "broken working text\n");
  const indexPath = path.join(f.root, ".git", "index");
  const before = fs.readFileSync(indexPath);
  assert.deepEqual(observeCommittedSubmodules(f.repository, parent), {
    status: "observed",
    commit: parent,
    modules: [
      {
        name: "Bundle.Mixed.Case",
        path: relativePath,
        objectId: child,
        declaredUrl: "../Mixed/Child.git",
      },
    ],
  });
  assert.deepEqual(observeCommittedSubmodules(f.repository, f.empty), {
    status: "observed",
    commit: f.empty,
    modules: [],
  });
  assert.deepEqual(
    observeCommittedSubmodules(f.repository, f.git("rev-parse", "HEAD^{tree}")),
    {
      status: "unavailable",
    },
  );
  assert.deepEqual(fs.readFileSync(indexPath), before);
  assert.equal(f.git("rev-parse", "HEAD"), later);
  assert.equal(
    fs.readFileSync(path.join(f.root, ".gitmodules"), "utf8"),
    "broken working text\n",
  );
  assert.throws(() => fs.lstatSync(path.join(f.root, ".git", "modules")), {
    code: "ENOENT",
  });
});

/** 宣言欠落・名前とPathの重複・外部includeを、正規の空集合に補完しない。 @trace RFD-IT-029 */
test("Gitlinkと同じ表記のルート宣言を一意に確認できないときは停止する", (t) => {
  const f = fixture(t);
  f.submodule("Deps/Library", "3".repeat(40));
  const undeclared = f.commit();
  assert.deepEqual(observeCommittedSubmodules(f.repository, undeclared), {
    status: "unavailable",
  });
  for (const text of [
    '[submodule "One"]\npath = deps/Library\nurl = ../repo\n',
    '[submodule "One"]\npath = Deps/Library\nurl = ../repo\nurl = ../second\n',
    '[submodule "One"]\npath = Deps/Library\nurl = ../repo\n[submodule "Two"]\npath = Deps/Library\nurl = ../other\n',
    '[submodule "One"]\npath = Deps/Library\nurl = ../repo\n[submodule "Extra"]\npath = other\nurl = ../other\n',
    "[include]\npath = local-only-config\n",
  ]) {
    fs.writeFileSync(
      path.join(f.root, "local-only-config"),
      '[submodule "One"]\npath = Deps/Library\nurl = ../repo\n',
    );
    f.declare(text);
    assert.deepEqual(observeCommittedSubmodules(f.repository, f.commit()), {
      status: "unavailable",
    });
  }
});

/** 通常checkout・明示破棄が元のGit管理情報を変更しないことを確認する。 @trace RFD-IT-029 */
test("IsolationにDirectの固定子を取得し、Directを変更せず子から破棄する", (t) => {
  const f = fixture(t);
  const gitAt = (directory: string, ...args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        directory,
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.invalid",
        "-c",
        "commit.gpgSign=false",
        "-c",
        "core.autocrlf=false",
        ...args,
      ],
      {
        env: fixtureGitEnv(directory, args),
        encoding: "utf8",
        windowsHide: true,
      },
    ).trim();
  const upstream = path.join(f.root, "fixture-child");
  fs.mkdirSync(upstream);
  gitAt(upstream, "init", "--quiet");
  fs.writeFileSync(path.join(upstream, "pinned.txt"), "pinned\n");
  gitAt(upstream, "add", "--", "pinned.txt");
  gitAt(upstream, "commit", "--quiet", "-m", "Pinned child");
  const child = gitAt(upstream, "rev-parse", "HEAD");
  fs.writeFileSync(path.join(upstream, "pinned.txt"), "newer\n");
  gitAt(upstream, "commit", "--quiet", "-am", "Newer child");
  f.git(
    "-c",
    "protocol.file.allow=always",
    "submodule",
    "add",
    "--name",
    "Mixed.Name",
    "--",
    upstream,
    "deps/lib",
  );
  const directChild = path.join(f.root, "deps/lib");
  gitAt(directChild, "checkout", "--detach", "--quiet", child);
  f.git("add", "--", "deps/lib");
  f.declare(
    '[submodule "Mixed.Name"]\npath = deps/lib\nurl = https://never-used.invalid/child\n',
  );
  const baseCommit = f.commit();
  gitAt(
    directChild,
    "checkout",
    "--detach",
    "--quiet",
    gitAt(upstream, "rev-parse", "HEAD"),
  );
  fs.writeFileSync(path.join(directChild, "pinned.txt"), "dirty direct\n");
  const directDb = gitAt(directChild, "rev-parse", "--absolute-git-dir");
  const ownedFiles = [
    path.join(f.root, ".git/config"),
    path.join(f.root, ".git/index"),
  ];
  const childFiles = fs
    .readdirSync(directDb, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));
  ownedFiles.push(...childFiles);
  const inventory = () =>
    ownedFiles.map((file) =>
      createHash("sha256").update(fs.readFileSync(file)).digest("hex"),
    );
  const before = inventory();
  const workspaceId = randomUUID();
  assert.equal(
    registerRepositoryLocalIgnore(f.repository, ".crdd/", () => true).status,
    "registered",
  );
  const target = workspaceWorktreeTarget(workspaceId);
  const root = path.join(f.root, target.relativePath);
  const created = createWorktree(f.repository, {
    isCurrent: () => true,
    ...target,
    baseCommit,
    expandLocalSubmodules: true,
  });
  assert.equal(created.status, "completed", JSON.stringify(created));
  const installed = path.join(root, "deps/lib");
  assert.equal(gitAt(installed, "rev-parse", "HEAD"), child);
  assert.equal(gitAt(installed, "remote"), "");
  assert.equal(
    fs.readFileSync(path.join(installed, "pinned.txt"), "utf8"),
    "pinned\n",
  );
  // 展開済みの子は読取り専用で渡す対象として、起動を拒否しない。
  const isolated = readyPlacement(f.root, workspaceId, "standalone_task");
  assert.deepEqual(isolated?.submodules, [
    { relativePath: "deps/lib", gitKind: "file", gitlinkMatches: true },
  ]);
  assert.equal(isolated?.canStillLaunch(), true);
  // Directで人が動かした版は戻さず、そのまま渡す。
  assert.deepEqual(
    readyPlacement(f.root, "direct", "standalone_task")?.submodules,
    [{ relativePath: "deps/lib", gitKind: "file", gitlinkMatches: false }],
  );
  assert.deepEqual(inventory(), before);
  const admin = gitAt(root, "rev-parse", "--absolute-git-dir");
  const discard = () =>
    removeWorktree(f.repository, {
      isCurrent: () => true,
      ...target,
      expectedHead: baseCommit,
      discardChanges: true,
    });
  const marker = path.join(installed, ".git");
  const originalMarker = fs.readFileSync(marker);
  fs.writeFileSync(marker, `gitdir: ${directDb}\n`);
  // 所有しない管理領域を指す子は、起動前の確認でも渡さない。
  assert.equal(isolated?.canStillLaunch(), false);
  assert.equal(readyPlacement(f.root, workspaceId, "standalone_task"), null);
  const replaced = discard();
  assert.equal(replaced.status, "blocked", JSON.stringify(replaced));
  assert.equal(replaced.effectIssued, false);
  assert.deepEqual(inventory(), before);
  fs.writeFileSync(marker, originalMarker);

  const originalSpawn = childProcess.spawnSync;
  let intercepted = 0;
  const calls = t.mock.method(
    childProcess,
    "spawnSync",
    (...args: Parameters<typeof originalSpawn>) => {
      const argv = args[1];
      if (
        Array.isArray(argv) &&
        argv.some((part, i) => part === "submodule" && argv[i + 1] === "deinit")
      ) {
        intercepted++;
        return {
          pid: 0,
          output: [],
          stdout: Buffer.alloc(0),
          stderr: Buffer.alloc(0),
          status: 1,
          signal: null,
        };
      }
      return Reflect.apply(originalSpawn, childProcess, args) as ReturnType<
        typeof originalSpawn
      >;
    },
  );
  syncBuiltinESMExports();
  const interrupted = (() => {
    try {
      return discard();
    } finally {
      calls.mock.restore();
      syncBuiltinESMExports();
    }
  })();
  assert.equal(intercepted, 1);
  assert.equal(interrupted.status, "blocked", JSON.stringify(interrupted));
  assert.equal(interrupted.effectIssued, true);
  assert.throws(() => fs.lstatSync(installed), { code: "ENOENT" });
  assert.equal(fs.existsSync(root), true);
  assert.deepEqual(inventory(), before);

  const removed = discard();
  assert.equal(removed.status, "completed", JSON.stringify(removed));
  assert.throws(() => fs.lstatSync(root), { code: "ENOENT" });
  assert.throws(() => fs.lstatSync(admin), { code: "ENOENT" });
  assert.deepEqual(inventory(), before);
  assert.equal(
    fs.readFileSync(path.join(directChild, "pinned.txt"), "utf8"),
    "dirty direct\n",
  );
});

/**
 * DirectとIsolationで子の規則が同じことを検証する。
 * 版違いの子は戻さずに渡し、未展開の子は止め、手動の展開で手元のコピーからgitlinkの版へそろえる。
 * @trace RFD-IT-029
 */
test("版違いの子は戻さずに渡し、未展開の子は止めて手動の展開で手元からそろえる", (t) => {
  const f = fixture(t);
  const gitAt = (directory: string, ...args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        directory,
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.invalid",
        "-c",
        "commit.gpgSign=false",
        "-c",
        "core.autocrlf=false",
        ...args,
      ],
      {
        env: fixtureGitEnv(directory, args),
        encoding: "utf8",
        windowsHide: true,
      },
    ).trim();
  const upstream = path.join(f.root, "fixture-child");
  fs.mkdirSync(upstream);
  gitAt(upstream, "init", "--quiet");
  fs.writeFileSync(path.join(upstream, "pinned.txt"), "pinned\n");
  gitAt(upstream, "add", "--", "pinned.txt");
  gitAt(upstream, "commit", "--quiet", "-m", "Pinned child");
  const child = gitAt(upstream, "rev-parse", "HEAD");
  fs.writeFileSync(path.join(upstream, "pinned.txt"), "newer\n");
  gitAt(upstream, "commit", "--quiet", "-am", "Newer child");
  const newer = gitAt(upstream, "rev-parse", "HEAD");
  f.git(
    "-c",
    "protocol.file.allow=always",
    "submodule",
    "add",
    "--",
    upstream,
    "deps/lib",
  );
  const directChild = path.join(f.root, "deps/lib");
  gitAt(directChild, "checkout", "--detach", "--quiet", child);
  f.git("add", "--", "deps/lib");
  f.declare(
    '[submodule "deps/lib"]\npath = deps/lib\nurl = https://never-used.invalid/child\n',
  );
  const baseCommit = f.commit();
  assert.equal(
    registerRepositoryLocalIgnore(f.repository, ".crdd/", () => true).status,
    "registered",
  );
  assert.deepEqual(
    readyPlacement(f.root, "direct", "standalone_task")?.submodules,
    [{ relativePath: "deps/lib", gitKind: "file", gitlinkMatches: true }],
  );

  // Isolationの子がgitlinkと違う版でも、人が選んだ版として戻さずに渡す。
  const workspaceId = randomUUID();
  const target = workspaceWorktreeTarget(workspaceId);
  const root = path.join(f.root, target.relativePath);
  const created = createWorktree(f.repository, {
    isCurrent: () => true,
    ...target,
    baseCommit,
    expandLocalSubmodules: true,
  });
  assert.equal(created.status, "completed", JSON.stringify(created));
  const installed = path.join(root, "deps/lib");
  gitAt(installed, "fetch", "--quiet", upstream, newer);
  gitAt(installed, "checkout", "--detach", "--quiet", newer);
  assert.deepEqual(
    readyPlacement(f.root, workspaceId, "standalone_task")?.submodules,
    [{ relativePath: "deps/lib", gitKind: "file", gitlinkMatches: false }],
  );
  assert.deepEqual(childStates(f.root, workspaceId), ["different"]);
  // 子に未追跡のFileがあれば、手動の展開でもそろえない。
  fs.writeFileSync(path.join(installed, "local.txt"), "local\n");
  assert.equal(expandChild(f.root, workspaceId), "changed");
  assert.equal(gitAt(installed, "rev-parse", "HEAD"), newer);
  fs.rmSync(path.join(installed, "local.txt"));
  assert.equal(expandChild(f.root, workspaceId), "expanded");
  assert.equal(gitAt(installed, "rev-parse", "HEAD"), child);
  assert.deepEqual(
    readyPlacement(f.root, workspaceId, "standalone_task")?.submodules,
    [{ relativePath: "deps/lib", gitKind: "file", gitlinkMatches: true }],
  );

  // 展開が途中で止まっても、次の展開で続きから合わせ、破棄もできる。
  // 認可確認の回数で止め、止まった段階は管理領域の印で判定する（回数と段階の対応を固定しない）。
  const interrupt = (stopAfter: number) => {
    const id = randomUUID();
    const target = workspaceWorktreeTarget(id);
    assert.equal(
      createWorktree(f.repository, {
        isCurrent: () => true,
        ...target,
        baseCommit,
      }).status,
      "completed",
    );
    assert.equal(
      placementRefusal(f.root, id),
      "workspace_submodule_unexpanded",
    );
    let calls = 0;
    let completed = false;
    try {
      completed =
        expandChild(f.root, id, () => ++calls <= stopAfter) === "expanded";
    } catch {}
    const worktreeRoot = path.join(f.root, target.relativePath);
    const control = path.join(
      fs
        .readFileSync(path.join(worktreeRoot, ".git"), "utf8")
        .replace(/^gitdir: /u, "")
        .trim(),
      "crdd-submodule-control",
    );
    const admin = path.join(control, ".git/modules/deps/lib");
    const succeeds = (args: string[]) => {
      try {
        execFileSync("git", args, {
          env: fixtureGitEnv(f.root, args),
          stdio: "ignore",
          windowsHide: true,
        });
        return true;
      } catch {
        return false;
      }
    };
    const markers = {
      // 初期化前に親のHEADを拾わないよう、管理用リポジトリを明示する。
      controlHead: succeeds([
        "--git-dir",
        path.join(control, ".git"),
        "rev-parse",
        "--verify",
        "--quiet",
        "HEAD",
      ]),
      admin: fs.existsSync(admin),
      gitFile: fs.existsSync(path.join(worktreeRoot, "deps/lib/.git")),
      fetched:
        fs.existsSync(admin) &&
        succeeds(["--git-dir", admin, "cat-file", "-e", `${child}^{commit}`]),
      checkedOut: fs.existsSync(path.join(worktreeRoot, "deps/lib/pinned.txt")),
    };
    return { id, target, worktreeRoot, completed, markers };
  };
  const wanted = new Map<string, number>();
  const stageOf = ({
    controlHead,
    admin,
    gitFile,
    fetched,
    checkedOut,
  }: ReturnType<typeof interrupt>["markers"]) =>
    checkedOut
      ? null
      : fetched
        ? "fetched"
        : gitFile
          ? "git-file"
          : admin
            ? "child-admin"
            : controlHead
              ? "control"
              : null;
  let completedAt = 0;
  for (let stopAfter = 1; stopAfter < 100; stopAfter += 1) {
    const probe = interrupt(stopAfter);
    if (probe.completed) {
      completedAt = stopAfter;
      break;
    }
    const stage = stageOf(probe.markers);
    if (stage && !wanted.has(stage)) wanted.set(stage, stopAfter);
    // 各中断点の状態から、そのまま破棄できる。
    const removed = removeWorktree(f.repository, {
      isCurrent: () => true,
      ...probe.target,
      expectedHead: baseCommit,
      discardChanges: true,
    });
    assert.equal(
      removed.status,
      "completed",
      `discard stopAfter=${stopAfter} ${JSON.stringify(probe.markers)} ${JSON.stringify(removed)}`,
    );
    assert.throws(() => fs.lstatSync(probe.worktreeRoot), { code: "ENOENT" });
  }
  // 打ち切らずに展開が完了するまで、全ての中断点を試した。
  assert.notEqual(completedAt, 0);
  assert.deepEqual([...wanted.keys()].sort(), [
    "child-admin",
    "control",
    "fetched",
    "git-file",
  ]);
  for (const [stage, stopAfter] of wanted) {
    const label = `${stage} stopAfter=${stopAfter}`;
    const probe = interrupt(stopAfter);
    assert.equal(stageOf(probe.markers), stage, label);
    // checkoutの前に止まった子はHEADがなく、未展開として観測する。
    assert.equal(
      placementRefusal(f.root, probe.id),
      "workspace_submodule_unexpanded",
      label,
    );
    assert.deepEqual(childStates(f.root, probe.id), ["unexpanded"], label);
    assert.equal(expandChild(f.root, probe.id), "expanded", label);
    assert.deepEqual(
      readyPlacement(f.root, probe.id, "standalone_task")?.submodules,
      [{ relativePath: "deps/lib", gitKind: "file", gitlinkMatches: true }],
      label,
    );
  }

  // 版違いの子をそろえる途中で止まっても、全ての中断点から破棄できる。
  let reexpandCompleted = false;
  for (
    let stopAfter = 1;
    stopAfter < 100 && !reexpandCompleted;
    stopAfter += 1
  ) {
    const id = randomUUID();
    const target = workspaceWorktreeTarget(id);
    assert.equal(
      createWorktree(f.repository, {
        isCurrent: () => true,
        ...target,
        baseCommit,
        expandLocalSubmodules: true,
      }).status,
      "completed",
    );
    const installedChild = path.join(f.root, target.relativePath, "deps/lib");
    gitAt(installedChild, "fetch", "--quiet", upstream, newer);
    gitAt(installedChild, "checkout", "--detach", "--quiet", newer);
    assert.deepEqual(childStates(f.root, id), ["different"]);
    let calls = 0;
    try {
      reexpandCompleted =
        expandChild(f.root, id, () => ++calls <= stopAfter) === "expanded";
    } catch {}
    const removed = removeWorktree(f.repository, {
      isCurrent: () => true,
      ...target,
      expectedHead: baseCommit,
      discardChanges: true,
    });
    assert.equal(
      removed.status,
      "completed",
      `re-expansion discard stopAfter=${stopAfter} ${JSON.stringify(removed)}`,
    );
    assert.throws(() => fs.lstatSync(path.join(f.root, target.relativePath)), {
      code: "ENOENT",
    });
  }
  assert.equal(reexpandCompleted, true);

  // 版違いのままのIsolationも、版を戻さずに破棄できる。
  const differentId = randomUUID();
  const differentTarget = workspaceWorktreeTarget(differentId);
  assert.equal(
    createWorktree(f.repository, {
      isCurrent: () => true,
      ...differentTarget,
      baseCommit,
      expandLocalSubmodules: true,
    }).status,
    "completed",
  );
  const differentChild = path.join(
    f.root,
    differentTarget.relativePath,
    "deps/lib",
  );
  gitAt(differentChild, "fetch", "--quiet", upstream, newer);
  gitAt(differentChild, "checkout", "--detach", "--quiet", newer);
  fs.writeFileSync(path.join(differentChild, "local.txt"), "local\n");
  assert.equal(
    removeWorktree(f.repository, {
      isCurrent: () => true,
      ...differentTarget,
      expectedHead: baseCommit,
      discardChanges: true,
    }).status,
    "completed",
  );
  assert.throws(
    () => fs.lstatSync(path.join(f.root, differentTarget.relativePath)),
    { code: "ENOENT" },
  );

  // 子を展開していないIsolationは、Taskを始めず、手動の展開で手元のコピーから展開する。
  const unexpandedId = randomUUID();
  const unexpanded = createWorktree(f.repository, {
    isCurrent: () => true,
    ...workspaceWorktreeTarget(unexpandedId),
    baseCommit,
  });
  assert.equal(unexpanded.status, "completed", JSON.stringify(unexpanded));
  assert.equal(
    placementRefusal(f.root, unexpandedId),
    "workspace_submodule_unexpanded",
  );
  assert.deepEqual(childStates(f.root, unexpandedId), ["unexpanded"]);
  assert.equal(expandChild(f.root, unexpandedId), "expanded");
  const expanded = readyPlacement(f.root, unexpandedId, "standalone_task");
  assert.deepEqual(expanded?.submodules, [
    { relativePath: "deps/lib", gitKind: "file", gitlinkMatches: true },
  ]);

  // Isolationの子にディレクトリ形式の`.git`があれば、所有する管理領域ではないため渡さない。
  const foreignId = randomUUID();
  const foreignTarget = workspaceWorktreeTarget(foreignId);
  assert.equal(
    createWorktree(f.repository, {
      isCurrent: () => true,
      ...foreignTarget,
      baseCommit,
    }).status,
    "completed",
  );
  const foreignChild = path.join(
    f.root,
    foreignTarget.relativePath,
    "deps/lib",
  );
  fs.mkdirSync(foreignChild, { recursive: true });
  gitAt(foreignChild, "init", "--quiet");
  assert.equal(readyPlacement(f.root, foreignId, "standalone_task"), null);
  // 子の状態による理由でなければ、作業領域を使えないとまとめて返す。
  assert.equal(placementRefusal(f.root, foreignId), "workspace_unavailable");

  // Directの管理情報のない非空の子は止め、空の子は未展開として止めて、手動の展開で初期化する。
  const moved = `${directChild}-moved`;
  fs.renameSync(directChild, moved);
  t.after(() => {
    if (fs.existsSync(moved)) fs.rmSync(moved, { recursive: true });
  });
  fs.mkdirSync(directChild);
  fs.writeFileSync(path.join(directChild, "pinned.txt"), "copied\n");
  assert.equal(readyPlacement(f.root, "direct", "standalone_task"), null);
  fs.rmSync(path.join(directChild, "pinned.txt"));
  assert.equal(
    placementRefusal(f.root, "direct"),
    "workspace_submodule_unexpanded",
  );
  assert.deepEqual(childStates(f.root, "direct"), ["unexpanded"]);
  assert.equal(expandChild(f.root, "direct"), "expanded");
  assert.deepEqual(
    readyPlacement(f.root, "direct", "standalone_task")?.submodules,
    [{ relativePath: "deps/lib", gitKind: "file", gitlinkMatches: true }],
  );
  assert.equal(gitAt(directChild, "rev-parse", "HEAD"), child);

  // Directの版違いの子も、Isolationと同じく戻さずに渡し、手動の展開でそろえる。
  gitAt(directChild, "checkout", "--detach", "--quiet", newer);
  assert.deepEqual(
    readyPlacement(f.root, "direct", "standalone_task")?.submodules,
    [{ relativePath: "deps/lib", gitKind: "file", gitlinkMatches: false }],
  );
  assert.deepEqual(childStates(f.root, "direct"), ["different"]);
  fs.writeFileSync(path.join(directChild, "local.txt"), "local\n");
  assert.equal(expandChild(f.root, "direct"), "changed");
  assert.equal(gitAt(directChild, "rev-parse", "HEAD"), newer);
  fs.rmSync(path.join(directChild, "local.txt"));
  assert.equal(expandChild(f.root, "direct"), "expanded");
  assert.equal(gitAt(directChild, "rev-parse", "HEAD"), child);

  // DirectのIndexのgitlinkがHEADと違う未展開の子は、初期化せずに止める。
  f.git("submodule", "deinit", "--force", "--quiet", "--", "deps/lib");
  f.git("update-index", "--cacheinfo", `160000,${newer},deps/lib`);
  assert.equal(
    placementRefusal(f.root, "direct"),
    "workspace_submodule_unexpanded",
  );
  assert.throws(() => expandChild(f.root, "direct"));
  assert.deepEqual(fs.readdirSync(directChild), []);
  f.git("reset", "--quiet", "--", "deps/lib");

  // 作業ツリーの宣言がHEADと違えば、名前とURLを確かめられないため初期化しない。
  const declaration = path.join(f.root, ".gitmodules");
  const original = fs.readFileSync(declaration);
  fs.appendFileSync(declaration, '[submodule "other"]\n');
  assert.throws(() => expandChild(f.root, "direct"));
  assert.deepEqual(fs.readdirSync(directChild), []);
  fs.writeFileSync(declaration, original);
  assert.equal(expandChild(f.root, "direct"), "expanded");
  assert.equal(gitAt(directChild, "rev-parse", "HEAD"), child);

  // 改行の自動変換でCRLFになった宣言は、同じ宣言として初期化する。
  f.git("submodule", "deinit", "--force", "--quiet", "--", "deps/lib");
  fs.writeFileSync(
    declaration,
    original.toString("utf8").replace(/\n/gu, "\r\n"),
  );
  assert.equal(expandChild(f.root, "direct"), "expanded");
  assert.equal(gitAt(directChild, "rev-parse", "HEAD"), child);
  fs.writeFileSync(declaration, original);

  // Directの子で孤立ブランチへ切り替えてHEADがなくなれば、未展開として止め、手動の展開で戻す。
  gitAt(directChild, "checkout", "--quiet", "--orphan", "fixture-orphan");
  assert.equal(
    placementRefusal(f.root, "direct"),
    "workspace_submodule_unexpanded",
  );
  assert.deepEqual(childStates(f.root, "direct"), ["unexpanded"]);
  assert.equal(expandChild(f.root, "direct"), "expanded");
  assert.equal(gitAt(directChild, "rev-parse", "HEAD"), child);
  assert.equal(placementRefusal(f.root, "direct"), null);
  assert.notEqual(readyPlacement(f.root, "direct", "standalone_task"), null);

  // 従来形式（`.git`がディレクトリ）の子は、所有する管理領域で変更を確かめられない。
  // 変更ありと誤って案内せず、手動の展開は確認できないとして止め、子を変えない。
  const admin = gitAt(directChild, "rev-parse", "--absolute-git-dir");
  f.git("submodule", "deinit", "--force", "--quiet", "--", "deps/lib");
  gitAt(directChild, "init", "--quiet");
  assert.equal(fs.statSync(path.join(directChild, ".git")).isDirectory(), true);
  // HEADのない従来形式の子：一覧は未展開、展開は止まる。
  assert.deepEqual(childStates(f.root, "direct"), ["unexpanded"]);
  assert.throws(() => expandChild(f.root, "direct"));
  assert.equal(fs.statSync(path.join(directChild, ".git")).isDirectory(), true);
  assert.notEqual(
    spawnSync("git", ["rev-parse", "--verify", "--quiet", "HEAD"], {
      env: fixtureGitEnv(directChild, "rev-parse"),
      cwd: directChild,
      windowsHide: true,
    }).status,
    0,
  );
  // 版違いの従来形式の子：変更がなくても"changed"にせず、展開は止まる。
  fs.writeFileSync(
    path.join(directChild, ".git", "objects", "info", "alternates"),
    `${path.join(admin, "objects")}\n`,
  );
  gitAt(directChild, "checkout", "--detach", "--quiet", newer);
  assert.deepEqual(childStates(f.root, "direct"), ["different"]);
  assert.throws(() => expandChild(f.root, "direct"));
  assert.equal(gitAt(directChild, "rev-parse", "HEAD"), newer);
});

/** 手元に無い子の版は取得待ちとして止め、取得後に手動の展開で渡す。マージ後は一致していた子だけを追従させる。 @trace RFD-IT-029 */
test("手元に無い子の版は取得待ちで止め、マージ後はgitlinkどおりだった子だけを追従させる", (t) => {
  const f = fixture(t);
  const gitAt = (directory: string, ...args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        directory,
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.invalid",
        "-c",
        "commit.gpgSign=false",
        "-c",
        "core.autocrlf=false",
        "-c",
        "protocol.file.allow=always",
        ...args,
      ],
      {
        env: fixtureGitEnv(directory, args),
        encoding: "utf8",
        windowsHide: true,
      },
    ).trim();
  const upstream = path.join(f.root, "fixture-child");
  fs.mkdirSync(upstream);
  gitAt(upstream, "init", "--quiet");
  const childCommit = (text: string) => {
    fs.writeFileSync(path.join(upstream, "pinned.txt"), text);
    gitAt(upstream, "add", "--", "pinned.txt");
    gitAt(upstream, "commit", "--quiet", "-m", text);
    return gitAt(upstream, "rev-parse", "HEAD");
  };
  const first = childCommit("first\n");
  f.git(
    "-c",
    "protocol.file.allow=always",
    "submodule",
    "add",
    "--",
    upstream,
    "deps/lib",
  );
  f.declare(
    '[submodule "deps/lib"]\npath = deps/lib\nurl = https://never-used.invalid/child\n',
  );
  f.commit();
  assert.equal(
    registerRepositoryLocalIgnore(f.repository, ".crdd/", () => true).status,
    "registered",
  );
  const directChild = path.join(f.root, "deps/lib");

  // Directに無い子の版をgitlinkにしたIsolationは、作成できるが取得待ちとして止まる。
  const missing = childCommit("missing\n");
  f.submodule("deps/lib", missing);
  const missingBase = f.commit();
  const waitingId = randomUUID();
  const waiting = createWorktree(f.repository, {
    isCurrent: () => true,
    ...workspaceWorktreeTarget(waitingId),
    baseCommit: missingBase,
    expandLocalSubmodules: true,
  });
  assert.equal(waiting.status, "completed", JSON.stringify(waiting));
  assert.equal(readyPlacement(f.root, waitingId, "standalone_task"), null);
  assert.equal(
    placementRefusal(f.root, waitingId),
    "workspace_submodule_fetch_required",
  );
  assert.deepEqual(childStates(f.root, waitingId), ["fetch_required"]);
  assert.equal(expandChild(f.root, waitingId), "missing");
  // 権限のある人がDirectで取得した後は、未展開として止まり、手動の展開で展開できる。
  gitAt(directChild, "fetch", "--quiet", upstream, missing);
  assert.equal(
    placementRefusal(f.root, waitingId),
    "workspace_submodule_unexpanded",
  );
  assert.deepEqual(childStates(f.root, waitingId), ["unexpanded"]);
  assert.equal(expandChild(f.root, waitingId), "expanded");
  assert.deepEqual(
    readyPlacement(f.root, waitingId, "standalone_task")?.submodules,
    [{ relativePath: "deps/lib", gitKind: "file", gitlinkMatches: true }],
  );

  // Directの子をgitlinkへ合わせ、Isolationで子の版を進めてマージする。
  gitAt(directChild, "checkout", "--detach", "--quiet", missing);
  const advance = (text: string, fetchDirect = true) => {
    const next = childCommit(text);
    if (fetchDirect) gitAt(directChild, "fetch", "--quiet", upstream, next);
    const workspaceId = randomUUID();
    const target = workspaceWorktreeTarget(workspaceId);
    const created = createWorktree(f.repository, {
      isCurrent: () => true,
      ...target,
      baseCommit: f.git("rev-parse", "HEAD"),
      expandLocalSubmodules: true,
    });
    assert.equal(created.status, "completed", JSON.stringify(created));
    const isolated = path.join(f.root, target.relativePath);
    const installed = path.join(isolated, "deps/lib");
    gitAt(installed, "fetch", "--quiet", upstream, next);
    gitAt(installed, "checkout", "--detach", "--quiet", next);
    gitAt(isolated, "add", "--", "deps/lib");
    gitAt(isolated, "commit", "--quiet", "-m", text);
    return {
      next,
      workspaceId,
      sourceCommit: gitAt(isolated, "rev-parse", "HEAD"),
    };
  };
  const followed = advance("followed\n");
  const merged = mergeIntoDirect(
    f.repository,
    followed.workspaceId,
    followed.sourceCommit,
    () => true,
  );
  assert.equal(merged.status, "merged", JSON.stringify(merged));
  assert.equal("staleSubmodules" in merged, false);
  assert.equal(gitAt(directChild, "rev-parse", "HEAD"), followed.next);

  // 人が別の版へ動かした子は、マージ後も動かさず未更新として返す。
  gitAt(directChild, "checkout", "--detach", "--quiet", first);
  const kept = advance("kept\n");
  const stale = mergeIntoDirect(
    f.repository,
    kept.workspaceId,
    kept.sourceCommit,
    () => true,
  );
  assert.equal(stale.status, "merged", JSON.stringify(stale));
  assert.deepEqual(stale.status === "merged" ? stale.staleSubmodules : null, [
    "deps/lib",
  ]);
  assert.equal(gitAt(directChild, "rev-parse", "HEAD"), first);

  // gitlinkどおりの子でも、手元に新しい版が無ければ動かさず未更新として返す。
  gitAt(directChild, "checkout", "--detach", "--quiet", kept.next);
  const absentLocally = advance("absent\n", false);
  const unfetched = mergeIntoDirect(
    f.repository,
    absentLocally.workspaceId,
    absentLocally.sourceCommit,
    () => true,
  );
  assert.equal(unfetched.status, "merged", JSON.stringify(unfetched));
  assert.deepEqual(
    unfetched.status === "merged" ? unfetched.staleSubmodules : null,
    ["deps/lib"],
  );
  assert.equal(gitAt(directChild, "rev-parse", "HEAD"), kept.next);

  // 子の設定に外部コマンドを起動し得るフィルタがあれば、追従しない。
  gitAt(directChild, "fetch", "--quiet", upstream, absentLocally.next);
  gitAt(directChild, "checkout", "--detach", "--quiet", absentLocally.next);
  const filtered = advance("filtered\n");
  gitAt(directChild, "config", "filter.fixture.smudge", "false");
  const withFilter = mergeIntoDirect(
    f.repository,
    filtered.workspaceId,
    filtered.sourceCommit,
    () => true,
  );
  assert.equal(withFilter.status, "merged", JSON.stringify(withFilter));
  assert.deepEqual(
    withFilter.status === "merged" ? withFilter.staleSubmodules : null,
    ["deps/lib"],
  );
  assert.equal(gitAt(directChild, "rev-parse", "HEAD"), absentLocally.next);
  gitAt(directChild, "config", "--unset", "filter.fixture.smudge");

  // マージ前に未展開だった子は、手動の展開に委ねて未更新に含めない。
  gitAt(directChild, "fetch", "--quiet", upstream, filtered.next);
  gitAt(directChild, "checkout", "--detach", "--quiet", filtered.next);
  const deferred = advance("deferred\n");
  f.git("submodule", "deinit", "--force", "--quiet", "--", "deps/lib");
  const withUnexpanded = mergeIntoDirect(
    f.repository,
    deferred.workspaceId,
    deferred.sourceCommit,
    () => true,
  );
  assert.equal(withUnexpanded.status, "merged", JSON.stringify(withUnexpanded));
  assert.equal("staleSubmodules" in withUnexpanded, false);
  assert.deepEqual(fs.readdirSync(directChild), []);
  f.git(
    "-c",
    "protocol.file.allow=never",
    "submodule",
    "update",
    "--init",
    "--no-fetch",
    "--checkout",
    "--",
    "deps/lib",
  );

  // 作業ツリーの宣言がHEADと違えば、名前の対応を確かめられないため追従しない。
  const declared = path.join(f.root, ".gitmodules");
  const declaredBytes = fs.readFileSync(declared);
  const mismatch = advance("mismatch\n");
  const beforeMismatch = gitAt(directChild, "rev-parse", "HEAD");
  fs.appendFileSync(declared, "# local note\n");
  const withMismatch = mergeIntoDirect(
    f.repository,
    mismatch.workspaceId,
    mismatch.sourceCommit,
    () => true,
  );
  fs.writeFileSync(declared, declaredBytes);
  assert.equal(withMismatch.status, "merged", JSON.stringify(withMismatch));
  assert.deepEqual(
    withMismatch.status === "merged" ? withMismatch.staleSubmodules : null,
    ["deps/lib"],
  );
  assert.equal(gitAt(directChild, "rev-parse", "HEAD"), beforeMismatch);

  // 追従の直前に認可を確認できなければ、動かさず未更新として返す。
  gitAt(directChild, "checkout", "--detach", "--quiet", mismatch.next);
  const lapsed = advance("lapsed\n");
  // マージが確定した後に認可が失効した場合を、親HEADの変化で作る。
  const headBeforeLapse = f.git("rev-parse", "HEAD");
  const withLapse = mergeIntoDirect(
    f.repository,
    lapsed.workspaceId,
    lapsed.sourceCommit,
    () => f.git("rev-parse", "HEAD") === headBeforeLapse,
  );
  assert.equal(withLapse.status, "merged", JSON.stringify(withLapse));
  assert.deepEqual(
    withLapse.status === "merged" ? withLapse.staleSubmodules : null,
    ["deps/lib"],
  );
  assert.equal(gitAt(directChild, "rev-parse", "HEAD"), mismatch.next);
});
