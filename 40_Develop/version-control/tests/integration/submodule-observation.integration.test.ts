/**
 * 固定コミットのGitlinkと宣言の対応をローカル実Gitで反証する。
 * @packageDocumentation
 * @responsibility 固定されたgitlinkの観測と、サブモジュールを展開・破棄する範囲を確認する。
 * @trace RFD-IT-029
 * @level IT
 * @boundary 合成リポジトリとVersion Control内部の読取り。
 */
import assert from "node:assert/strict";
import childProcess, { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { getRepository } from "../../src/repository/location.ts";
import { registerRepositoryLocalIgnore } from "../../src/repository/ignore.ts";
import { observeCommittedSubmodules } from "../../src/repository/submodule.ts";
import { workspaceWorktreeTarget } from "../../src/repository/worktree-target.ts";
import { createWorktree, removeWorktree } from "../../src/worktree/crud.ts";
import { observeWorkspacePlacement } from "../../src/worktree/placement.ts";

function fixture(t: TestContext) {
  const area = fileURLToPath(
    new URL("../../../../.crdd/tests/", import.meta.url),
  );
  fs.mkdirSync(area, { recursive: true });
  const root = fs.mkdtempSync(path.join(area, "vc-submodule-observation-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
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
      { encoding: "utf8", windowsHide: true },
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
  assert.equal(fs.existsSync(path.join(f.root, ".git", "modules")), false);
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
      { encoding: "utf8", windowsHide: true },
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
    registerRepositoryLocalIgnore(f.repository, ".crdd/").status,
    "registered",
  );
  const target = workspaceWorktreeTarget(workspaceId);
  const root = path.join(f.root, target.relativePath);
  const created = createWorktree(f.repository, {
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
  assert.equal(
    observeWorkspacePlacement(f.root, workspaceId, "standalone_task"),
    null,
  );
  assert.deepEqual(inventory(), before);
  const admin = gitAt(root, "rev-parse", "--absolute-git-dir");
  const discard = () =>
    removeWorktree(f.repository, {
      ...target,
      expectedHead: baseCommit,
      discardChanges: true,
    });
  const marker = path.join(installed, ".git");
  const originalMarker = fs.readFileSync(marker);
  fs.writeFileSync(marker, `gitdir: ${directDb}\n`);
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
  assert.equal(fs.existsSync(installed), false);
  assert.equal(fs.existsSync(root), true);
  assert.deepEqual(inventory(), before);

  const removed = discard();
  assert.equal(removed.status, "completed", JSON.stringify(removed));
  assert.equal(fs.existsSync(root), false);
  assert.equal(fs.existsSync(admin), false);
  assert.deepEqual(inventory(), before);
  assert.equal(
    fs.readFileSync(path.join(directChild, "pinned.txt"), "utf8"),
    "dirty direct\n",
  );
});
