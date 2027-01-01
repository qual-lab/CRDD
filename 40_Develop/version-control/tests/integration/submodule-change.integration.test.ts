/**
 * 子（サブモジュール）の追加・切替え・削除と、上流・子の取得、作業領域どうしの取り込み、宣言から外れた子の整理を実Gitで確かめる。
 * @packageDocumentation
 * @responsibility D8・D7の公開操作が、Indexを変えず、所有する子だけを扱い、取得の資格・通信条件を守ることを確認する。
 * @trace RFD-IT-029
 * @level IT
 * @boundary 合成リポジトリとローカルbare。外部通信は spawnSync の代役でローカルbareへ向け替える（実ネットワークは使わない）。
 */
import { fixtureGitEnv } from "../support/fixture-git.ts";
import assert from "node:assert/strict";
import childProcess, { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { commitChanges } from "../../src/commit.ts";
import { getRepository } from "../../src/location.ts";
import { mergeWorkspaceCommit } from "../../src/merge.ts";
import { batchSshCommand, classifyRemoteFailure } from "../../src/remote.ts";
import {
  fetchWorkspaceUpstream,
  type GitRetrievalCredential,
  resolveSubmoduleUrl,
} from "../../src/fetch.ts";
import { pullWorkspaceUpstream } from "../../src/pull.ts";
import { stagePaths } from "../../src/stage.ts";
import { workspaceWorktreeTarget } from "../../src/worktree.ts";
import { createWorktree, removeWorktree } from "../../src/checkout.ts";
import {
  assessWorkspacePlacement,
  expandWorkspaceSubmoduleAt,
  listWorkspaceSubmodules,
} from "../../src/placement.ts";
import {
  addWorkspaceSubmodule,
  fetchWorkspaceSubmodule,
  removeWorkspaceSubmodule,
  updateWorkspaceSubmodule,
} from "../../src/submodule.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

const identity = { name: "Merge Person", email: "merge@example.invalid" };
const childAddress = "https://example.invalid/owner/child.git";
const parentAddress = "https://example.invalid/owner/parent.git";
const local: GitRetrievalCredential = { kind: "local" };

function git(cwd: string, ...args: string[]) {
  return execFileSync(
    "git",
    [
      "-C",
      cwd,
      "-c",
      "core.autocrlf=false",
      "-c",
      "commit.gpgSign=false",
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      ...args,
    ],
    { env: fixtureGitEnv(cwd, args), encoding: "utf8", windowsHide: true },
  ).trim();
}

/** 親・子のbareと、親のDirectを作る。 */
function fixture(t: TestContext) {
  const directory = createRepositoryTestDirectory("vc-submodule-change-");
  const area = directory.path;
  t.after(directory.cleanup);
  const childBare = path.join(area, "child.git");
  const seed = path.join(area, "seed");
  git(area, "init", "--quiet", "--bare", "--initial-branch=main", childBare);
  git(area, "init", "--quiet", "--initial-branch=main", seed);
  fs.writeFileSync(path.join(seed, "child.txt"), "one\n");
  git(seed, "add", "child.txt");
  git(seed, "commit", "--quiet", "-m", "child one");
  const first = git(seed, "rev-parse", "HEAD");
  fs.writeFileSync(path.join(seed, "child.txt"), "two\n");
  git(seed, "commit", "--quiet", "-am", "child two");
  const second = git(seed, "rev-parse", "HEAD");
  git(seed, "push", "--quiet", childBare, "main");
  const root = path.join(area, "parent");
  git(area, "init", "--quiet", "--initial-branch=main", root);
  fs.writeFileSync(path.join(root, ".gitignore"), ".crdd/\n");
  fs.writeFileSync(path.join(root, "source.txt"), "base\n");
  git(root, "add", ".");
  git(root, "commit", "--quiet", "-m", "base");
  const base = git(root, "rev-parse", "HEAD");
  git(root, "config", "user.name", "Fixture");
  git(root, "config", "user.email", "fixture@example.invalid");
  const verified = getRepository(root);
  assert.equal(verified.status, "completed");
  if (verified.status !== "completed") throw Error("fixture_invalid");
  return {
    area,
    root,
    base,
    seed,
    childBare,
    first,
    second,
    repository: verified.capability,
  };
}

type Recorded = Readonly<{
  args: readonly string[];
  env: Readonly<Record<string, string | undefined>>;
}>;

/**
 * 確認済みの取得先（https）への通信を、ローカルbareへ向け替える代役。通信の条件を記録する。
 * 向け替えは試験だけで行い、製品の file 禁止の制約は変えない。
 */
function routeRemotes(
  t: TestContext,
  routes: Readonly<Record<string, string>>,
) {
  const recorded: Recorded[] = [];
  const original = childProcess.spawnSync;
  t.mock.method(childProcess, "spawnSync", ((
    ...args: Parameters<typeof original>
  ) => {
    const [command, argv, options] = args;
    const env = { ...(options?.env ?? {}) } as Record<
      string,
      string | undefined
    >;
    const count = Number(env.GIT_CONFIG_COUNT ?? 0);
    let routed = false;
    for (let index = 0; index < count; index++) {
      const key = env[`GIT_CONFIG_KEY_${index}`] ?? "";
      for (const [address, bare] of Object.entries(routes))
        if (key === `url.${address}.insteadOf`) {
          env[`GIT_CONFIG_KEY_${index}`] =
            `url.${bare.split(path.sep).join("/")}.insteadOf`;
          routed = true;
        }
    }
    if (routed) {
      recorded.push({ args: [...(argv ?? [])], env: { ...env } });
      env.GIT_ALLOW_PROTOCOL = "file";
      delete env.GIT_PROTOCOL_FROM_USER;
      return original(command, argv ?? [], { ...options, env });
    }
    return Reflect.apply(original, childProcess, args);
  }) as typeof original);
  syncBuiltinESMExports();
  t.after(() => syncBuiltinESMExports());
  return recorded;
}

/** 失敗も結果として返すGitの起動（終了値を確かめる）。 */
function spawnGit(cwd: string, ...args: string[]) {
  return childProcess.spawnSync("git", ["-C", cwd, ...args], {
    env: fixtureGitEnv(cwd, args),
    encoding: "utf8",
    windowsHide: true,
  });
}

function indexBytes(root: string) {
  return git(root, "ls-files", "--stage");
}

/** Directで子を追加・切替え・削除し、ステージで確定する。外すと手元のコピーも消える（H1）。 @trace RFD-IT-029 */
test("Directの子の追加・切替え・削除はIndexを変えず、ステージでgitlinkを確定し、外すと手元のコピーも消える", (t) => {
  const f = fixture(t);
  const recorded = routeRemotes(t, { [childAddress]: f.childBare });
  const indexBefore = indexBytes(f.root);
  const added = addWorkspaceSubmodule(
    f.repository,
    {
      workspaceId: "direct",
      path: "deps/lib",
      url: childAddress,
      revision: "main",
    },
    local,
    () => true,
  );
  assert.deepEqual(added, {
    status: "completed",
    path: "deps/lib",
    head: f.second,
  });
  assert.equal(indexBytes(f.root), indexBefore);
  assert.equal(
    git(path.join(f.root, "deps/lib"), "rev-parse", "HEAD"),
    f.second,
  );
  assert.match(
    fs.readFileSync(path.join(f.root, ".gitmodules"), "utf8"),
    /path = deps\/lib[\s\S]*url = https:\/\/example\.invalid\/owner\/child\.git/u,
  );
  // 通信は入力を求めない条件で、https・sshだけを許す。
  assert.ok(recorded.length > 0);
  for (const call of recorded) {
    assert.equal(call.env.GIT_ALLOW_PROTOCOL, "https:ssh");
    assert.equal(call.env.GIT_PROTOCOL_FROM_USER, "0");
    assert.equal(call.env.SSH_ASKPASS_REQUIRE, "never");
    assert.equal(call.env.GCM_INTERACTIVE, "never");
    assert.equal(call.env.GIT_TERMINAL_PROMPT, "0");
    assert.equal(call.env.LC_ALL, "C");
    assert.ok(call.env.GIT_ASKPASS);
    assert.equal(call.env.GIT_CONFIG_KEY_0, "credential.interactive");
    assert.equal(call.env.GIT_CONFIG_VALUE_0, "false");
    assert.equal(call.env.GIT_CONFIG_KEY_1, "core.sshCommand");
    assert.equal(call.env.GIT_CONFIG_VALUE_1, "ssh -o BatchMode=yes");
    assert.ok(call.args.every((argument) => !argument.includes(childAddress)));
  }
  // 子の追加が未コミットの間は、Taskを始めない（Q9）。
  assert.deepEqual(listWorkspaceSubmodules(f.root, "direct")?.uncommitted, [
    { path: "deps/lib", name: "deps/lib", change: "added" },
  ]);
  assert.deepEqual(assessWorkspacePlacement(f.root, "direct"), {
    status: "blocked",
    reason: "workspace_submodule_uncommitted",
  });

  // ステージは子の中身を読まず、子のHEADをgitlinkとして登録する。
  const inspected: number[] = [];
  const staged = stagePaths(
    f.repository,
    { paths: ["deps/lib", ".gitmodules"] },
    {
      authorize: () => true,
      containsSecret: (bytes) => {
        inspected.push(bytes.length);
        return false;
      },
    },
  );
  assert.equal(staged.status, "completed", staged.reason);
  assert.equal(inspected.length, 1);
  assert.match(
    git(f.root, "ls-files", "--stage", "--", "deps/lib"),
    new RegExp(`^160000 ${f.second} 0\tdeps/lib$`, "u"),
  );
  // コミットの発行直前に認可が切れていれば、Effectなしで止める（⑤-03）。
  const headBeforeDenied = git(f.root, "rev-parse", "HEAD");
  const denied = commitChanges(
    f.repository,
    { message: "add child" },
    () => false,
  );
  assert.equal(denied.status, "blocked");
  assert.equal(denied.reason, "repository_action_not_authorized");
  assert.equal(denied.effectIssued, false);
  assert.equal(git(f.root, "rev-parse", "HEAD"), headBeforeDenied);
  const committed = commitChanges(
    f.repository,
    { message: "add child" },
    () => true,
  );
  assert.equal(committed.status, "completed", committed.reason);
  assert.deepEqual(listWorkspaceSubmodules(f.root, "direct")?.uncommitted, []);
  assert.equal(assessWorkspacePlacement(f.root, "direct").status, "ready");

  // 版の切替えは手元のコピーにある版を通信せずに使い、親のIndexを変えない。
  const callsBefore = recorded.length;
  const indexAfterCommit = indexBytes(f.root);
  assert.deepEqual(
    updateWorkspaceSubmodule(
      f.repository,
      { workspaceId: "direct", path: "deps/lib", revision: f.first },
      local,
      () => true,
    ),
    { status: "completed", path: "deps/lib", head: f.first },
  );
  assert.equal(recorded.length, callsBefore);
  assert.equal(indexBytes(f.root), indexAfterCommit);
  assert.deepEqual(
    listWorkspaceSubmodules(f.root, "direct")?.submodules.map(
      ({ state }) => state,
    ),
    ["different"],
  );

  // 変更のある子は削除しない。
  fs.writeFileSync(path.join(f.root, "deps/lib/untracked.txt"), "keep\n");
  assert.deepEqual(
    removeWorkspaceSubmodule(
      f.repository,
      { workspaceId: "direct", path: "deps/lib" },
      () => true,
    ),
    { status: "blocked", reason: "workspace_submodule_changed" },
  );
  fs.rmSync(path.join(f.root, "deps/lib/untracked.txt"));
  const removed = removeWorkspaceSubmodule(
    f.repository,
    { workspaceId: "direct", path: "deps/lib" },
    () => true,
  );
  assert.equal(removed.status, "completed", JSON.stringify(removed));
  assert.equal(fs.existsSync(path.join(f.root, "deps/lib")), false);
  assert.equal(indexBytes(f.root), indexAfterCommit);
  // 外すと手元のコピーと`.git/config`の登録も消える（H1）。
  assert.equal(
    fs.existsSync(path.join(f.root, ".git/modules/deps/lib")),
    false,
  );
  assert.equal(
    spawnGit(f.root, "config", "--get", "submodule.deps/lib.url").status,
    1,
  );
  assert.deepEqual(listWorkspaceSubmodules(f.root, "direct")?.uncommitted, [
    { path: "deps/lib", name: "deps/lib", change: "deleted" },
  ]);
  // 削除もステージで確定する。
  const stagedRemoval = stagePaths(
    f.repository,
    {
      paths: ["deps/lib", ".gitmodules"],
    },
    { authorize: () => true, containsSecret: () => false },
  );
  assert.equal(stagedRemoval.status, "completed", stagedRemoval.reason);
  assert.equal(git(f.root, "ls-files", "--stage", "--", "deps/lib"), "");
  // コミットは宣言から外れた子を整理済みとして返す（既に何も残っていない）。
  const removalCommit = commitChanges(
    f.repository,
    {
      message: "remove child",
    },
    () => true,
  );
  assert.equal(removalCommit.status, "completed");
  assert.deepEqual(removalCommit.retiredSubmodules, [
    { name: "deps/lib", path: "deps/lib", result: "removed" },
  ]);
});

/** コミット後に認可が切れた場合、宣言から外れた子は消さずkept_unauthorizedで返す（⑤-03）。 @trace RFD-IT-029 */
test("コミット後に認可が切れると宣言から外れた子の作業ツリーと手元のコピーを残す", (t) => {
  const f = fixture(t);
  routeRemotes(t, { [childAddress]: f.childBare });
  const added = addWorkspaceSubmodule(
    f.repository,
    {
      workspaceId: "direct",
      path: "deps/lib",
      url: childAddress,
      revision: "main",
    },
    local,
    () => true,
  );
  assert.equal(added.status, "completed");
  git(f.root, "add", "--", "deps/lib", ".gitmodules");
  const first = commitChanges(
    f.repository,
    { message: "add child" },
    () => true,
  );
  assert.equal(first.status, "completed", first.reason);
  // 宣言とgitlinkだけをIndexから外し、子の作業ツリーと手元のコピーは残す。
  git(f.root, "rm", "--cached", "--quiet", "--", "deps/lib");
  git(
    f.root,
    "config",
    "-f",
    ".gitmodules",
    "--remove-section",
    "submodule.deps/lib",
  );
  git(f.root, "add", "--", ".gitmodules");
  let calls = 0;
  const removal = commitChanges(
    f.repository,
    { message: "drop child" },
    () => ++calls === 1,
  );
  assert.equal(removal.status, "completed", removal.reason);
  assert.equal(calls, 2);
  assert.deepEqual(removal.retiredSubmodules, [
    { name: "deps/lib", path: "deps/lib", result: "kept_unauthorized" },
  ]);
  assert.equal(fs.existsSync(path.join(f.root, "deps/lib/.git")), true);
  assert.equal(fs.existsSync(path.join(f.root, ".git/modules/deps/lib")), true);
});

/** Isolationでも同じ手順で子を扱い、子を変えた後のコミット後も破棄できる。 @trace RFD-IT-029 */
test("Isolationの子の追加・切替え・削除は専用の管理領域で行い、外すと専用の管理領域と所有記録から消え、作業領域を破棄できる", (t) => {
  const f = fixture(t);
  routeRemotes(t, { [childAddress]: f.childBare });
  const workspaceId = randomUUID();
  const target = workspaceWorktreeTarget(workspaceId);
  const created = createWorktree(f.repository, {
    isCurrent: () => true,
    ...target,
    baseCommit: f.base,
  });
  assert.equal(created.status, "completed", created.reason);
  const isolated = path.join(f.root, target.relativePath);
  const directIndex = indexBytes(f.root);
  const isolatedIndex = indexBytes(isolated);
  const added = addWorkspaceSubmodule(
    f.repository,
    { workspaceId, path: "deps/lib", url: childAddress, revision: f.first },
    local,
    () => true,
  );
  assert.deepEqual(added, {
    status: "completed",
    path: "deps/lib",
    head: f.first,
  });
  assert.equal(indexBytes(isolated), isolatedIndex);
  assert.equal(indexBytes(f.root), directIndex);
  // 子の管理領域はIsolationの専用管理領域にあり、Gitの`modules`には作らない。
  const linkedGit = git(isolated, "rev-parse", "--absolute-git-dir");
  assert.equal(fs.existsSync(path.join(linkedGit, "modules")), false);
  assert.ok(
    fs.existsSync(
      path.join(linkedGit, "crdd-submodule-control/.git/modules/deps/lib"),
    ),
  );
  // Directの手元のコピーへ取得し、Directの作業ツリーには展開しない。作業ツリーとは結び付けない（L7）。
  assert.ok(fs.existsSync(path.join(f.root, ".git/modules/deps/lib")));
  assert.equal(fs.existsSync(path.join(f.root, "deps")), false);
  assert.equal(
    spawnGit(
      f.root,
      `--git-dir=${path.join(f.root, ".git/modules/deps/lib")}`,
      "config",
      "--local",
      "--get",
      "core.worktree",
    ).status,
    1,
  );

  assert.deepEqual(
    updateWorkspaceSubmodule(
      f.repository,
      { workspaceId, path: "deps/lib", revision: "main" },
      local,
      () => true,
    ),
    { status: "completed", path: "deps/lib", head: f.second },
  );
  const staged = stagePaths(
    f.repository,
    {
      workspaceId,
      paths: ["deps/lib", ".gitmodules"],
    },
    { authorize: () => true, containsSecret: () => false },
  );
  assert.equal(staged.status, "completed", staged.reason);
  const committed = commitChanges(
    f.repository,
    {
      workspaceId,
      message: "add child in isolation",
    },
    () => true,
  );
  assert.equal(committed.status, "completed", committed.reason);
  // gitlinkを変えてコミットした後に子を切り替えても、作業領域を破棄できる。
  assert.equal(
    updateWorkspaceSubmodule(
      f.repository,
      { workspaceId, path: "deps/lib", revision: f.first },
      local,
      () => true,
    ).status,
    "completed",
  );
  const removed = removeWorkspaceSubmodule(
    f.repository,
    { workspaceId, path: "deps/lib" },
    () => true,
  );
  assert.equal(removed.status, "completed", JSON.stringify(removed));
  // 外すと専用の管理領域と所有記録から消える。Directの手元のコピーは消さない（他の作業領域のコピーには触らない）。
  assert.equal(
    fs.existsSync(
      path.join(linkedGit, "crdd-submodule-control/.git/modules/deps/lib"),
    ),
    false,
  );
  assert.equal(
    git(
      path.join(linkedGit, "crdd-submodule-control"),
      "ls-tree",
      "--name-only",
      "HEAD",
      "--",
      "deps/lib",
    ),
    "",
  );
  assert.ok(fs.existsSync(path.join(f.root, ".git/modules/deps/lib")));
  assert.equal(
    stagePaths(
      f.repository,
      {
        workspaceId,
        paths: ["deps/lib", ".gitmodules"],
      },
      { authorize: () => true, containsSecret: () => false },
    ).status,
    "completed",
  );
  assert.equal(
    commitChanges(
      f.repository,
      { workspaceId, message: "remove child" },
      () => true,
    ).status,
    "completed",
  );
  const head = git(isolated, "rev-parse", "HEAD");
  // 子を展開したIsolationの破棄は、既存どおり明示の破棄で行う。
  const removedTree = removeWorktree(f.repository, {
    isCurrent: () => true,
    ...target,
    expectedHead: head,
    discardChanges: true,
  });
  assert.equal(removedTree.status, "completed", removedTree.reason);
});

/** 追加したままコミットせずに破棄できる（所有記録の和集合・管理領域だけ残る子の受理）。 @trace RFD-IT-029 */
test("Isolationで追加・削除した子が残っても、記録から所有を確かめて作業領域を破棄できる", (t) => {
  const f = fixture(t);
  routeRemotes(t, { [childAddress]: f.childBare });
  const workspaceId = randomUUID();
  const target = workspaceWorktreeTarget(workspaceId);
  assert.equal(
    createWorktree(f.repository, {
      isCurrent: () => true,
      ...target,
      baseCommit: f.base,
    }).status,
    "completed",
  );
  for (const relativePath of ["deps/one", "deps/two"])
    assert.equal(
      addWorkspaceSubmodule(
        f.repository,
        {
          workspaceId,
          path: relativePath,
          url: childAddress,
          revision: f.first,
        },
        local,
        () => true,
      ).status,
      "completed",
    );
  // 片方だけを削除し、管理領域だけが残った子（R4）と展開中の子（R1）を混在させる。
  assert.equal(
    removeWorkspaceSubmodule(
      f.repository,
      { workspaceId, path: "deps/one" },
      () => true,
    ).status,
    "completed",
  );
  const removed = removeWorktree(f.repository, {
    isCurrent: () => true,
    ...target,
    expectedHead: f.base,
    discardChanges: true,
  });
  assert.equal(removed.status, "completed", removed.reason);
});

/** 宣言のない埋め込みリポジトリはステージしない。 @trace RFD-IT-029 */
test("宣言のない埋め込みリポジトリはステージで拒否し、Indexを変えない", (t) => {
  const f = fixture(t);
  const nested = path.join(f.root, "nested");
  git(f.root, "init", "--quiet", nested);
  fs.writeFileSync(path.join(nested, "file.txt"), "x\n");
  git(nested, "add", "file.txt");
  git(nested, "commit", "--quiet", "-m", "nested");
  const before = indexBytes(f.root);
  const staged = stagePaths(
    f.repository,
    { paths: ["nested"] },
    { authorize: () => true, containsSecret: () => false },
  );
  assert.equal(staged.status, "blocked");
  assert.equal(staged.reason, "prepare_rejected");
  assert.equal(indexBytes(f.root), before);
});

/** 子の取得は本人のトークンをURL限定で付け、起動引数へ出さない。 @trace RFD-IT-014 */
test("共有の子の取得は連携済みのhttpsだけを本人トークンで取得し、他ホスト・sshを拒否する", (t) => {
  const f = fixture(t);
  const recorded = routeRemotes(t, { [childAddress]: f.childBare });
  git(f.root, "remote", "add", "origin", parentAddress);
  const token = "synthetic-retrieval-token";
  const shared: GitRetrievalCredential = {
    kind: "shared",
    address: parentAddress,
    acceptsAddress: (address) => address.startsWith("https://example.invalid/"),
    readAccessToken: () => token,
  };
  // 相対URL（同じホスト・同じowner）だけを受ける。
  const added = addWorkspaceSubmodule(
    f.repository,
    {
      workspaceId: "direct",
      path: "deps/lib",
      url: "../child.git",
      revision: f.first,
    },
    shared,
    () => true,
  );
  assert.deepEqual(added, {
    status: "completed",
    path: "deps/lib",
    head: f.first,
  });
  for (const call of recorded) {
    assert.equal(call.env.GIT_ALLOW_PROTOCOL, "https");
    assert.ok(call.args.every((argument) => !argument.includes(token)));
    const settings = Array.from(
      { length: Number(call.env.GIT_CONFIG_COUNT) },
      (_, index) => [
        call.env[`GIT_CONFIG_KEY_${index}`],
        call.env[`GIT_CONFIG_VALUE_${index}`],
      ],
    );
    assert.ok(
      settings.some(
        ([key, value]) =>
          key === `http.${childAddress}.extraHeader` &&
          value?.includes("Basic "),
      ),
    );
  }
  for (const url of [
    "git@example.invalid:owner/other.git",
    "https://other.invalid/owner/other.git",
    "file:///tmp/other.git",
    "../../../other.git",
  ])
    assert.equal(
      addWorkspaceSubmodule(
        f.repository,
        { workspaceId: "direct", path: "deps/other", url, revision: f.first },
        shared,
        () => true,
      ).status,
      "blocked",
      url,
    );
  // 宣言からの取得はgitlinkの版を対象にし、既にある版なら通信しない。
  assert.equal(
    stagePaths(
      f.repository,
      { paths: ["deps/lib", ".gitmodules"] },
      { authorize: () => true, containsSecret: () => false },
    ).status,
    "completed",
  );
  const before = recorded.length;
  assert.deepEqual(
    fetchWorkspaceSubmodule(
      f.repository,
      { workspaceId: "direct", path: "deps/lib" },
      shared,
      () => true,
    ),
    { status: "completed", path: "deps/lib", head: f.first },
  );
  assert.equal(recorded.length, before);
});

/** 上流の取得とプルは同名の上流ブランチだけを扱い、取り込みは/mergeと同じ形で返す。 @trace RFD-IT-029 */
test("上流の取得とプルは明示した参照だけを取得し、見ていたHEADが違えば取り込まない", (t) => {
  const f = fixture(t);
  const parentBare = path.join(f.area, "parent.git");
  git(f.area, "clone", "--quiet", "--bare", f.root, parentBare);
  const recorded = routeRemotes(t, { [parentAddress]: parentBare });
  git(f.root, "remote", "add", "origin", parentAddress);
  git(f.root, "config", "branch.main.remote", "origin");
  git(f.root, "config", "branch.main.merge", "refs/heads/main");
  const other = path.join(f.area, "other");
  git(f.area, "clone", "--quiet", parentBare, other);
  fs.writeFileSync(path.join(other, "upstream.txt"), "upstream\n");
  git(other, "add", "upstream.txt");
  git(other, "commit", "--quiet", "-m", "upstream change");
  git(other, "push", "--quiet", "origin", "main");
  const upstream = git(other, "rev-parse", "HEAD");
  const fetched = fetchWorkspaceUpstream(
    f.repository,
    { workspaceId: "direct" },
    local,
    () => true,
  );
  assert.deepEqual(fetched, {
    status: "fetched",
    branch: "main",
    revision: upstream,
  });
  assert.equal(git(f.root, "rev-parse", "refs/remotes/origin/main"), upstream);
  assert.equal(git(f.root, "rev-parse", "HEAD"), f.base);
  assert.equal(fs.existsSync(path.join(f.root, ".git/FETCH_HEAD")), false);
  const fetchCall = recorded.find((call) => call.args.includes("fetch"));
  assert.ok(
    fetchCall?.args.includes("+refs/heads/main:refs/remotes/origin/main"),
  );
  for (const flag of [
    "--no-tags",
    "--no-recurse-submodules",
    "--no-write-fetch-head",
  ])
    assert.ok(fetchCall?.args.includes(flag), flag);
  assert.deepEqual(
    pullWorkspaceUpstream(
      f.repository,
      { workspaceId: "direct", revisionIdentity: upstream, identity },
      local,
      () => true,
    ),
    { status: "blocked", reason: "commit_merge_target_changed" },
  );
  assert.deepEqual(
    pullWorkspaceUpstream(
      f.repository,
      { workspaceId: "direct", revisionIdentity: f.base, identity },
      local,
      () => true,
    ),
    { status: "merged", head: upstream },
  );
  assert.equal(git(f.root, "rev-parse", "HEAD"), upstream);
  git(f.root, "config", "branch.main.merge", "refs/heads/other");
  assert.deepEqual(
    fetchWorkspaceUpstream(
      f.repository,
      { workspaceId: "direct" },
      local,
      () => true,
    ),
    { status: "blocked", reason: "retrieval_upstream_not_configured" },
  );
});

/** IsolationとDirectを取込先・取込元のどちらにも使い、名義と未コミットの変更による拒否を確かめる。 @trace RFD-IT-029 */
test("作業領域どうしの取り込みは取込先を問わず、名義を使い、未コミットの変更とぶつかれば何も変えない", (t) => {
  const f = fixture(t);
  const make = () => {
    const workspaceId = randomUUID();
    const target = workspaceWorktreeTarget(workspaceId);
    assert.equal(
      createWorktree(f.repository, {
        isCurrent: () => true,
        ...target,
        baseCommit: f.base,
      }).status,
      "completed",
    );
    return { workspaceId, directory: path.join(f.root, target.relativePath) };
  };
  const one = make();
  const two = make();
  fs.writeFileSync(path.join(one.directory, "one.txt"), "one\n");
  git(one.directory, "add", "one.txt");
  git(one.directory, "commit", "--quiet", "-m", "one");
  const oneHead = git(one.directory, "rev-parse", "HEAD");
  fs.writeFileSync(path.join(two.directory, "two.txt"), "two\n");
  git(two.directory, "add", "two.txt");
  git(two.directory, "commit", "--quiet", "-m", "two");
  const twoHead = git(two.directory, "rev-parse", "HEAD");
  const merge = (
    workspaceId: string,
    sourceWorkspaceId: string,
    sourceCommit: string,
  ) =>
    mergeWorkspaceCommit(
      f.repository,
      { workspaceId, sourceWorkspaceId, sourceCommit, identity },
      () => true,
    );
  assert.deepEqual(merge(one.workspaceId, one.workspaceId, oneHead), {
    status: "blocked",
    reason: "commit_merge_input_invalid",
  });
  // Isolation→Isolationは名義付きのマージコミットになる。
  const merged = merge(two.workspaceId, one.workspaceId, oneHead);
  assert.equal(merged.status, "merged", JSON.stringify(merged));
  assert.equal(
    git(two.directory, "show", "-s", "--format=%P|%an <%ae>|%cn <%ce>"),
    `${twoHead} ${oneHead}|Merge Person <merge@example.invalid>|Merge Person <merge@example.invalid>`,
  );
  assert.equal(git(f.root, "rev-parse", "HEAD"), f.base);
  // Direct→Isolation（Directの先端を取り込む）。
  fs.writeFileSync(path.join(f.root, "direct.txt"), "direct\n");
  git(f.root, "add", "direct.txt");
  git(f.root, "commit", "--quiet", "-m", "direct");
  const directHead = git(f.root, "rev-parse", "HEAD");
  // 未追跡のファイルとぶつかる取り込みは、Gitが始める前に止まり何も変えない。
  fs.writeFileSync(path.join(one.directory, "direct.txt"), "local\n");
  const beforeIndex = indexBytes(one.directory);
  assert.deepEqual(merge(one.workspaceId, "direct", directHead), {
    status: "blocked",
    reason: "commit_merge_worktree_changes",
  });
  assert.equal(git(one.directory, "rev-parse", "HEAD"), oneHead);
  assert.equal(indexBytes(one.directory), beforeIndex);
  assert.equal(
    fs.readFileSync(path.join(one.directory, "direct.txt"), "utf8"),
    "local\n",
  );
  fs.rmSync(path.join(one.directory, "direct.txt"));
  const fromDirect = merge(one.workspaceId, "direct", directHead);
  assert.equal(fromDirect.status, "merged", JSON.stringify(fromDirect));
  // 取り込み元の先端が違えば取り込まない。
  assert.deepEqual(merge(two.workspaceId, "direct", f.base), {
    status: "blocked",
    reason: "commit_merge_source_changed",
  });
  // Directの取り込みも名義を使う。
  const intoDirect = merge(
    "direct",
    two.workspaceId,
    git(two.directory, "rev-parse", "HEAD"),
  );
  assert.equal(intoDirect.status, "merged", JSON.stringify(intoDirect));
  assert.equal(
    git(f.root, "show", "-s", "--format=%an <%ae>"),
    "Merge Person <merge@example.invalid>",
  );
});

/** 相対URLの解決とsshの入力抑止、失敗の分類を確かめる。 @trace RFD-IT-014 */
test("子のURLの解決・sshの入力抑止・取得失敗の分類は既知の形だけを受ける", () => {
  const base = "https://github.com/owner/repo.git";
  assert.deepEqual(resolveSubmoduleUrl("../child.git", base, "shared"), {
    address: "https://github.com/owner/child.git",
    transport: "https",
  });
  assert.deepEqual(resolveSubmoduleUrl("../../other/child", base, "shared"), {
    address: "https://github.com/other/child",
    transport: "https",
  });
  for (const url of [
    "../../../child",
    "./child",
    "git@github.com:owner/child.git",
    "https://github.com:8443/owner/child",
    "https://user@github.com/owner/child",
    "ext::sh -c x",
    "file:///tmp/x",
    "C:/x",
    "..\\child",
    "../%2e%2e/child",
    "-u",
  ])
    assert.equal(resolveSubmoduleUrl(url, base, "shared"), null, url);
  assert.deepEqual(
    resolveSubmoduleUrl("git@github.com:owner/child.git", null, "local"),
    { address: "git@github.com:owner/child.git", transport: "ssh" },
  );
  assert.equal(resolveSubmoduleUrl("/srv/child.git", null, "local"), null);
  assert.equal(resolveSubmoduleUrl("../child", null, "local"), null);
  // sshの選択肢として渡り得る利用者名を拒否する（L8）。
  for (const url of [
    "ssh://-oProxy@example.invalid/owner/child.git",
    "ssh://-o@example.invalid/owner/child.git",
  ])
    assert.equal(resolveSubmoduleUrl(url, null, "local"), null, url);
  assert.equal(
    resolveSubmoduleUrl(
      "./child.git",
      "ssh://-oProxy@example.invalid/owner/parent",
      "local",
    ),
    null,
  );
  assert.equal(batchSshCommand(null), "ssh -o BatchMode=yes");
  // 利用者の指定より先に置き、OpenSSHの「最初の指定を使う」規則で優先させる（L4）。
  assert.equal(batchSshCommand("ssh -i key"), "ssh -o BatchMode=yes -i key");
  assert.equal(
    batchSshCommand('"C:/Program Files/OpenSSH/ssh.exe" -o BatchMode=no'),
    '"C:/Program Files/OpenSSH/ssh.exe" -o BatchMode=yes -o BatchMode=no',
  );
  assert.equal(batchSshCommand("plink -v"), "plink -batch -v");
  assert.equal(batchSshCommand("plink"), "plink -batch");
  assert.equal(batchSshCommand("ssh; rm -rf x"), "ssh; rm -rf x");
  assert.equal(
    classifyRemoteFailure(
      Buffer.from(
        "Host key verification failed.\r\nfatal: Could not read from remote repository.\n",
      ),
    ),
    "remote_host_unverified",
  );
  assert.equal(
    classifyRemoteFailure(
      Buffer.from("git@example.invalid: Permission denied (publickey).\n"),
    ),
    "remote_authentication_failed",
  );
  assert.equal(
    classifyRemoteFailure(Buffer.from("fatal: unknown failure\n")),
    null,
  );
});

/** 子を追加してステージ・コミットする（試験の準備）。 */
function commitSubmodules(
  f: ReturnType<typeof fixture>,
  workspaceId: string,
  modules: readonly Readonly<{
    path: string;
    name?: string;
    revision?: string;
  }>[],
) {
  for (const module of modules) {
    const added = addWorkspaceSubmodule(
      f.repository,
      {
        workspaceId,
        path: module.path,
        url: childAddress,
        revision: module.revision ?? f.first,
        ...(module.name && { name: module.name }),
      },
      local,
      () => true,
    );
    assert.equal(added.status, "completed", JSON.stringify(added));
  }
  const scope = workspaceId === "direct" ? {} : { workspaceId };
  const staged = stagePaths(
    f.repository,
    {
      ...scope,
      paths: [...modules.map(({ path }) => path), ".gitmodules"],
    },
    { authorize: () => true, containsSecret: () => false },
  );
  assert.equal(staged.status, "completed", staged.reason);
  const committed = commitChanges(
    f.repository,
    {
      ...scope,
      message: "add children",
    },
    () => true,
  );
  assert.equal(committed.status, "completed", committed.reason);
  return committed.revisionIdentity ?? "";
}

/** 宣言とgitlinkを、CRDDの外す操作を使わずにGitだけで外す（取り込み元・上流の変更の再現）。 */
function dropDeclarations(directory: string, names: readonly string[]) {
  for (const name of names) {
    git(directory, "update-index", "--force-remove", "--", name);
    git(
      directory,
      "config",
      "--file",
      ".gitmodules",
      "--remove-section",
      `submodule.${name}`,
    );
  }
  git(directory, "add", ".gitmodules");
}

/** 名前・パスの包含と残骸との衝突、宣言のhardlink、外すの中断と再試行を確かめる。 @trace RFD-IT-029 */
test("子の名前・パスの包含と残った手元のコピーとの衝突を拒否して衝突先を返し、外すは中断しても同じ呼出しで続ける", (t) => {
  const f = fixture(t);
  routeRemotes(t, { [childAddress]: f.childBare });
  const add = (request: Readonly<{ path: string; name?: string }>) =>
    addWorkspaceSubmodule(
      f.repository,
      {
        workspaceId: "direct",
        url: childAddress,
        revision: f.first,
        ...request,
      },
      local,
      () => true,
    );
  assert.equal(add({ path: "deps/lib" }).status, "completed");
  const conflict = {
    status: "blocked",
    reason: "workspace_submodule_conflict",
    details: { name: "deps/lib", path: "deps/lib" },
  };
  // パスの包含と、宣言名の包含（`deps`と`deps/lib`）を拒否する（M2）。
  assert.deepEqual(add({ path: "deps/lib/inner" }), conflict);
  assert.deepEqual(add({ path: "vendor/x", name: "deps" }), conflict);
  // 宣言にない手元のコピーの残骸と包含する名前も拒否し、残骸の名前を返す。
  const leftover = path.join(f.root, ".git/modules/old/inner");
  fs.mkdirSync(path.join(leftover, "objects"), { recursive: true });
  fs.writeFileSync(path.join(leftover, "HEAD"), "ref: refs/heads/main\n");
  assert.deepEqual(add({ path: "old" }), {
    status: "blocked",
    reason: "workspace_submodule_conflict",
    details: { name: "old/inner", path: null },
  });
  fs.rmSync(path.join(f.root, ".git/modules/old"), { recursive: true });
  // hardlinkの宣言は読まず、書きもしない（R3）。
  const link = path.join(f.area, "gitmodules-link");
  fs.linkSync(path.join(f.root, ".gitmodules"), link);
  assert.deepEqual(add({ path: "other" }), {
    status: "blocked",
    reason: "workspace_submodule_declaration_unsupported",
  });
  fs.rmSync(link);
  // 手元のコピーの配下に別の子の管理領域があり得る場合は消さず、結果を確かめられないとする（M2）。
  const copy = path.join(f.root, ".git/modules/deps/lib");
  fs.mkdirSync(path.join(copy, "nested"));
  const remove = () =>
    removeWorkspaceSubmodule(
      f.repository,
      { workspaceId: "direct", path: "deps/lib" },
      () => true,
    );
  assert.deepEqual(remove(), {
    status: "unconfirmed",
    reason: "workspace_submodule_outcome_unknown",
  });
  assert.equal(fs.existsSync(path.join(f.root, "deps/lib")), false);
  assert.ok(fs.existsSync(copy));
  // 同じ呼出しで続きから行い、子が既にない場合も宣言まで外す。
  fs.rmSync(path.join(copy, "nested"), { recursive: true });
  assert.deepEqual(remove(), {
    status: "completed",
    path: "deps/lib",
    head: "",
  });
  assert.equal(fs.existsSync(copy), false);
  assert.equal(
    fs.readFileSync(path.join(f.root, ".gitmodules"), "utf8").trim(),
    "",
  );
  // `.git`がディレクトリの従来形式の子は外さない。
  git(f.root, "clone", "--quiet", f.childBare, "deps/legacy");
  git(
    f.root,
    "config",
    "--file",
    ".gitmodules",
    "submodule.legacy.path",
    "deps/legacy",
  );
  git(
    f.root,
    "config",
    "--file",
    ".gitmodules",
    "submodule.legacy.url",
    childAddress,
  );
  assert.deepEqual(
    removeWorkspaceSubmodule(
      f.repository,
      { workspaceId: "direct", path: "deps/legacy" },
      () => true,
    ),
    { status: "blocked", reason: "workspace_submodule_unconfirmed" },
  );
  assert.ok(fs.existsSync(path.join(f.root, "deps/legacy/.git")));
  // 入力の拒否と認可の失効は統一した理由名で返す（H4）。
  assert.deepEqual(add({ path: "../x" }), {
    status: "blocked",
    reason: "workspace_submodule_invalid_input",
  });
  assert.deepEqual(
    addWorkspaceSubmodule(
      f.repository,
      {
        workspaceId: "direct",
        path: "deps/new",
        url: childAddress,
        revision: f.first,
      },
      local,
      () => false,
    ),
    { status: "blocked", reason: "workspace_submodule_not_authorized" },
  );
});

/** 記録の子の場所に置かれた利用者の内容は、破棄の妨げにしない（M1）。 @trace RFD-IT-029 */
test("Isolationの記録の子のパスに`.git`のない利用者の内容があっても、触らずに作業領域を破棄できる", (t) => {
  const f = fixture(t);
  routeRemotes(t, { [childAddress]: f.childBare });
  const workspaceId = randomUUID();
  const target = workspaceWorktreeTarget(workspaceId);
  assert.equal(
    createWorktree(f.repository, {
      isCurrent: () => true,
      ...target,
      baseCommit: f.base,
    }).status,
    "completed",
  );
  const isolated = path.join(f.root, target.relativePath);
  for (const relativePath of ["deps/one", "deps/two"])
    assert.equal(
      addWorkspaceSubmodule(
        f.repository,
        {
          workspaceId,
          path: relativePath,
          url: childAddress,
          revision: f.first,
        },
        local,
        () => true,
      ).status,
      "completed",
    );
  const linkedGit = git(isolated, "rev-parse", "--absolute-git-dir");
  // deps/one は管理領域が残ったまま、deps/two は管理領域もないまま、利用者の内容に置き換わった。
  fs.rmSync(
    path.join(linkedGit, "crdd-submodule-control/.git/modules/deps/two"),
    { recursive: true },
  );
  for (const relativePath of ["deps/one", "deps/two"]) {
    const child = path.join(isolated, relativePath);
    fs.rmSync(child, { recursive: true });
    fs.mkdirSync(child);
    fs.writeFileSync(path.join(child, "user.txt"), "user\n");
  }
  const removed = removeWorktree(f.repository, {
    isCurrent: () => true,
    ...target,
    expectedHead: f.base,
    discardChanges: true,
  });
  assert.equal(removed.status, "completed", removed.reason);
});

/** 宣言を読めないときのステージ、Indexのファイル名の符号化、起動直前のgitlinkの再照合を確かめる。 @trace RFD-IT-029 */
test("宣言を読めなくても子を含まないステージは続け、Q9はファイル名の符号化に左右されず、起動直前にIndexのgitlinkを確かめ直す", (t) => {
  const f = fixture(t);
  routeRemotes(t, { [childAddress]: f.childBare });
  commitSubmodules(f, "direct", [{ path: "deps/lib" }]);
  const ready = assessWorkspacePlacement(f.root, "direct");
  assert.equal(ready.status, "ready");
  if (ready.status !== "ready") return;
  assert.equal(ready.placement.canStillLaunch(), true);
  // 受付後にIndexへ子が加わったら起動しない（L6）。
  git(
    f.root,
    "update-index",
    "--add",
    "--cacheinfo",
    `160000,${f.first},deps/extra`,
  );
  assert.equal(ready.placement.canStillLaunch(), false);
  git(f.root, "update-index", "--force-remove", "deps/extra");
  // UTF-8でないファイル名がIndexにあっても、子の観測は止まらない（R2）。
  const blob = execFileSync(
    "git",
    ["-C", f.root, "hash-object", "-w", "--stdin"],
    {
      env: fixtureGitEnv(f.root, "hash-object"),
      input: "x\n",
      encoding: "utf8",
    },
  ).trim();
  const odd = Buffer.from([0x6f, 0xff, 0x2e, 0x74]);
  const indexInfo = (mode: string, oid: string) =>
    execFileSync("git", ["-C", f.root, "update-index", "--index-info"], {
      env: fixtureGitEnv(f.root, "update-index"),
      input: Buffer.concat([
        Buffer.from(`${mode} ${oid}\t`),
        odd,
        Buffer.from("\n"),
      ]),
    });
  indexInfo("100644", blob);
  assert.deepEqual(listWorkspaceSubmodules(f.root, "direct")?.uncommitted, []);
  indexInfo("0", "0".repeat(40));
  // 宣言を読めない（hardlink）場合、子を含まない選択はステージし、子か宣言を含む選択は止める（R1）。
  const link = path.join(f.area, "gitmodules-link");
  fs.linkSync(path.join(f.root, ".gitmodules"), link);
  t.after(() => fs.rmSync(link, { force: true }));
  fs.writeFileSync(path.join(f.root, "source.txt"), "changed\n");
  const plain = stagePaths(
    f.repository,
    { paths: ["source.txt"] },
    { authorize: () => true, containsSecret: () => false },
  );
  assert.equal(plain.status, "completed", plain.reason);
  for (const selected of ["deps/lib", ".gitmodules", "deps"]) {
    const refused = stagePaths(
      f.repository,
      { paths: [selected] },
      { authorize: () => true, containsSecret: () => false },
    );
    assert.equal(refused.status, "blocked", selected);
    assert.equal(refused.reason, "prepare_inspection_unavailable", selected);
  }
});

/** Isolationで宣言名を変えずにパスだけ移した子は、旧パスに所有物が残らなければ記録を移して展開する（R4）。 @trace RFD-IT-029 */
test("Isolationで子のパスを移したコミットは、旧パスに所有する子が残っていなければ所有記録のパスを移して展開できる", (t) => {
  const f = fixture(t);
  routeRemotes(t, { [childAddress]: f.childBare });
  const workspaceId = randomUUID();
  const target = workspaceWorktreeTarget(workspaceId);
  assert.equal(
    createWorktree(f.repository, {
      isCurrent: () => true,
      ...target,
      baseCommit: f.base,
    }).status,
    "completed",
  );
  const isolated = path.join(f.root, target.relativePath);
  commitSubmodules(f, workspaceId, [{ path: "deps/one", name: "lib" }]);
  // 旧パスに所有する子が残る間は記録を移さない。
  const move = () => {
    git(isolated, "rm", "--cached", "--quiet", "deps/one");
    git(
      isolated,
      "update-index",
      "--add",
      "--cacheinfo",
      `160000,${f.first},deps/two`,
    );
    git(
      isolated,
      "config",
      "--file",
      ".gitmodules",
      "submodule.lib.path",
      "deps/two",
    );
    git(isolated, "add", ".gitmodules");
    git(isolated, "commit", "--quiet", "-m", "move child");
  };
  move();
  const expand = () =>
    expandWorkspaceSubmoduleAt(
      f.repository,
      workspaceId,
      "deps/two",
      () => true,
    );
  assert.throws(expand, /worktree_submodule_unavailable/u);
  fs.rmSync(path.join(isolated, "deps/one"), { recursive: true });
  assert.equal(expand(), "expanded");
  assert.equal(
    git(path.join(isolated, "deps/two"), "rev-parse", "HEAD"),
    f.first,
  );
});

/** コミットで宣言から外れた子を、取り込み・プルと同じ条件で整理する（H8）。 @trace RFD-IT-029 */
test("コミットで宣言から外れた子は、変更のない子だけ作業ツリーの残りと手元のコピーを消し、宣言名だけの変更は触らない", (t) => {
  const f = fixture(t);
  routeRemotes(t, { [childAddress]: f.childBare });
  commitSubmodules(f, "direct", [
    { path: "deps/a" },
    { path: "deps/b" },
    { path: "deps/c", name: "c-old" },
  ]);
  fs.writeFileSync(path.join(f.root, "deps/b/untracked.txt"), "keep\n");
  dropDeclarations(f.root, ["deps/a", "deps/b"]);
  const dropped = commitChanges(
    f.repository,
    { message: "drop children" },
    () => true,
  );
  assert.equal(dropped.status, "completed", dropped.reason);
  assert.deepEqual(dropped.retiredSubmodules, [
    { name: "deps/a", path: "deps/a", result: "removed" },
    { name: "deps/b", path: "deps/b", result: "kept_uncommitted" },
  ]);
  assert.equal(fs.existsSync(path.join(f.root, "deps/a")), false);
  assert.equal(fs.existsSync(path.join(f.root, ".git/modules/deps/a")), false);
  assert.equal(
    spawnGit(f.root, "config", "--get", "submodule.deps/a.url").status,
    1,
  );
  assert.ok(fs.existsSync(path.join(f.root, "deps/b/untracked.txt")));
  assert.ok(fs.existsSync(path.join(f.root, ".git/modules/deps/b")));
  // 宣言名だけを変えた子は、パスが追跡中のため触らない。
  git(
    f.root,
    "config",
    "--file",
    ".gitmodules",
    "--rename-section",
    "submodule.c-old",
    "submodule.c-new",
  );
  git(f.root, "add", ".gitmodules");
  const renamed = commitChanges(
    f.repository,
    { message: "rename child" },
    () => true,
  );
  assert.deepEqual(renamed.retiredSubmodules, [
    { name: "c-old", path: "deps/c", result: "kept_in_use" },
  ]);
  assert.equal(git(path.join(f.root, "deps/c"), "rev-parse", "HEAD"), f.first);
  assert.ok(fs.existsSync(path.join(f.root, ".git/modules/c-old")));
  // 宣言を変えないコミットは欄を返さない。
  fs.writeFileSync(path.join(f.root, "source.txt"), "next\n");
  git(f.root, "add", "source.txt");
  assert.equal(
    "retiredSubmodules" in
      commitChanges(f.repository, { message: "plain" }, () => true),
    false,
  );
});

/** 取り込みで宣言から外れた子を、DirectとIsolationの取込先で同じ条件で整理する（H1）。 @trace RFD-IT-029 */
test("取り込みで宣言から外れた子は、Direct・Isolationのどちらの取込先でも作業ツリーの残りと自分の手元のコピーを消す", (t) => {
  const f = fixture(t);
  routeRemotes(t, { [childAddress]: f.childBare });
  const withChild = commitSubmodules(f, "direct", [{ path: "deps/a" }]);
  const make = () => {
    const workspaceId = randomUUID();
    const target = workspaceWorktreeTarget(workspaceId);
    assert.equal(
      createWorktree(f.repository, {
        isCurrent: () => true,
        ...target,
        baseCommit: withChild,
      }).status,
      "completed",
    );
    return { workspaceId, directory: path.join(f.root, target.relativePath) };
  };
  const source = make();
  const follower = make();
  assert.equal(
    expandWorkspaceSubmoduleAt(
      f.repository,
      follower.workspaceId,
      "deps/a",
      () => true,
    ),
    "expanded",
  );
  dropDeclarations(source.directory, ["deps/a"]);
  git(source.directory, "commit", "--quiet", "-m", "drop child");
  const dropped = git(source.directory, "rev-parse", "HEAD");
  const intoDirect = mergeWorkspaceCommit(
    f.repository,
    {
      workspaceId: "direct",
      sourceWorkspaceId: source.workspaceId,
      sourceCommit: dropped,
      identity,
    },
    () => true,
  );
  assert.deepEqual(intoDirect, {
    status: "merged",
    head: dropped,
    retiredSubmodules: [{ name: "deps/a", path: "deps/a", result: "removed" }],
  });
  assert.equal(fs.existsSync(path.join(f.root, "deps/a")), false);
  assert.equal(fs.existsSync(path.join(f.root, ".git/modules/deps/a")), false);
  // Isolationの取込先は、自分の専用の管理領域と所有記録から消す。
  const linkedGit = git(follower.directory, "rev-parse", "--absolute-git-dir");
  const own = path.join(
    linkedGit,
    "crdd-submodule-control/.git/modules/deps/a",
  );
  assert.ok(fs.existsSync(own));
  const intoIsolation = mergeWorkspaceCommit(
    f.repository,
    {
      workspaceId: follower.workspaceId,
      sourceWorkspaceId: "direct",
      sourceCommit: dropped,
      identity,
    },
    () => true,
  );
  assert.deepEqual(intoIsolation, {
    status: "merged",
    head: dropped,
    retiredSubmodules: [{ name: "deps/a", path: "deps/a", result: "removed" }],
  });
  assert.equal(fs.existsSync(path.join(follower.directory, "deps/a")), false);
  assert.equal(fs.existsSync(own), false);
});

/** プルで、宣言から外れた子を整理してから、gitlinkの変わった子を取得・追従する（H1・Q10）。 @trace RFD-IT-029 */
test("プルは宣言から外れた子を整理し、追従する子の手元にない版をローカルbareから取得してそろえる", (t) => {
  const f = fixture(t);
  const parentBare = path.join(f.area, "parent.git");
  routeRemotes(t, {
    [childAddress]: f.childBare,
    [parentAddress]: parentBare,
  });
  const withChildren = commitSubmodules(f, "direct", [
    { path: "deps/a" },
    { path: "deps/b" },
  ]);
  git(f.area, "clone", "--quiet", "--bare", f.root, parentBare);
  git(f.root, "remote", "add", "origin", parentAddress);
  git(f.root, "config", "branch.main.remote", "origin");
  git(f.root, "config", "branch.main.merge", "refs/heads/main");
  const other = path.join(f.area, "other");
  git(f.area, "clone", "--quiet", parentBare, other);
  git(other, "update-index", "--cacheinfo", `160000,${f.second},deps/a`);
  dropDeclarations(other, ["deps/b"]);
  git(other, "commit", "--quiet", "-m", "upstream children");
  git(other, "push", "--quiet", "origin", "main");
  const upstream = git(other, "rev-parse", "HEAD");
  const pulled = pullWorkspaceUpstream(
    f.repository,
    { workspaceId: "direct", revisionIdentity: withChildren, identity },
    local,
    () => true,
  );
  assert.deepEqual(pulled, {
    status: "merged",
    head: upstream,
    retiredSubmodules: [{ name: "deps/b", path: "deps/b", result: "removed" }],
  });
  assert.equal(fs.existsSync(path.join(f.root, "deps/b")), false);
  assert.equal(fs.existsSync(path.join(f.root, ".git/modules/deps/b")), false);
  assert.equal(git(path.join(f.root, "deps/a"), "rev-parse", "HEAD"), f.second);
});

/** 共有の取得の、手元にある版・資格の入替え・手元のコピーの不正な設定を確かめる。 @trace RFD-IT-014 */
test("共有の子の取得は手元にある版なら通信路を開かず、使用中の資格の入替えは未確定、手元のコピーの不正な設定は拒否する", (t) => {
  const f = fixture(t);
  const recorded = routeRemotes(t, { [childAddress]: f.childBare });
  git(f.root, "remote", "add", "origin", parentAddress);
  let tokens = ["first-token"];
  const shared: GitRetrievalCredential = {
    kind: "shared",
    address: parentAddress,
    acceptsAddress: (address) => address.startsWith("https://example.invalid/"),
    readAccessToken: () => tokens.shift() ?? "replaced-token",
  };
  tokens = ["first-token", "first-token", "first-token", "first-token"];
  assert.equal(
    addWorkspaceSubmodule(
      f.repository,
      {
        workspaceId: "direct",
        path: "deps/lib",
        url: "../child.git",
        revision: f.first,
      },
      shared,
      () => true,
    ).status,
    "completed",
  );
  assert.equal(
    stagePaths(
      f.repository,
      { paths: ["deps/lib", ".gitmodules"] },
      { authorize: () => true, containsSecret: () => false },
    ).status,
    "completed",
  );
  // 手元にある版は、資格がなくても通信路を開かずに確かめる（L5）。
  const before = recorded.length;
  const withoutToken: GitRetrievalCredential = {
    ...shared,
    readAccessToken: () => null,
  };
  assert.deepEqual(
    fetchWorkspaceSubmodule(
      f.repository,
      { workspaceId: "direct", path: "deps/lib" },
      withoutToken,
      () => true,
    ),
    { status: "completed", path: "deps/lib", head: f.first },
  );
  assert.equal(recorded.length, before);
  // 取得の後に資格が入れ替わっていれば、取得の結果を確かめられないとする。
  tokens = ["first-token"];
  assert.deepEqual(
    updateWorkspaceSubmodule(
      f.repository,
      { workspaceId: "direct", path: "deps/lib", revision: f.second },
      shared,
      () => true,
    ),
    { status: "unconfirmed", reason: "retrieval_outcome_unknown" },
  );
  // 外部コマンドを起動し得る設定を持つ手元のコピーからは取得しない。
  git(
    f.root,
    `--git-dir=${path.join(f.root, ".git/modules/deps/lib")}`,
    "config",
    "core.pager",
    "cat",
  );
  assert.deepEqual(
    fetchWorkspaceSubmodule(
      f.repository,
      { workspaceId: "direct", path: "deps/lib" },
      shared,
      () => true,
    ),
    { status: "blocked", reason: "retrieval_target_unavailable" },
  );
});
